import { aiFailure } from './ai/failure';
import { BoardPage, LiveNotesDoc, ServerWSMessage } from '../shared/types';
import { applyNoteOps, generateNoteOps, NoteOp, sanitizeLiveNotesDoc } from './ai/liveNotesEngine';
import { renderLiveNotesPages } from './liveNotesLayout';
import { roomManager } from './roomManager';
import { runWithAIContext } from './aiContext';
import { getTeacherPrefs } from './schoolMemory';
import { translate } from './i18n';

type Broadcast = (roomCode: string, msg: ServerWSMessage) => void;

/** Most speech sent to the model in one update; anything beyond waits for the next round. */
const MAX_SPEECH_CHARS = 1400;
const EARLIER_CONTEXT_CHARS = 320;
/** Short pause to batch sentences that arrive together before calling the model. */
const BATCH_DELAY_MS = 250;

/**
 * Turns the teacher's speech into notes, one room at a time. At most one model call runs per room;
 * speech that arrives meanwhile is picked up as soon as that call finishes, so notes never fall
 * behind by more than one round.
 */
export function createLiveNotesController(broadcast: Broadcast) {
  const inFlight = new Set<string>();
  const timers = new Map<string, NodeJS.Timeout>();
  /** Server time when the oldest not-yet-noted sentence arrived, for the latency readout. */
  const waitingSince = new Map<string, number>();
  /** Same, for speech that arrived while a model call was already running. */
  const queuedSince = new Map<string, number>();

  function key(code: string): string {
    return code.trim().toUpperCase();
  }

  function sendState(code: string): void {
    const liveNotes = roomManager.getLiveNotes(code);
    if (liveNotes) broadcast(code, { type: 'live:notes_updated', liveNotes });
  }

  function notesPages(code: string): BoardPage[] {
    const room = roomManager.getRoom(code);
    const ln = roomManager.getLiveNotes(code);
    if (!room || !ln) return [];
    return ln.pageIds
      .map((id) => room.pages.find((p) => p.id === id))
      .filter((p): p is BoardPage => Boolean(p));
  }

  /** Draws the notes onto their board pages and sends the changed pages to everyone. */
  function publishPages(code: string, doc: LiveNotesDoc): void {
    const room = roomManager.getRoom(code);
    if (!room) return;
    const existing = notesPages(code);
    const pages = renderLiveNotesPages(doc, existing, { lessonTitle: room.title, language: room.language });
    const keepIds = new Set(pages.map((p) => p.id));
    const stale = existing.filter((p) => !keepIds.has(p.id));

    roomManager.upsertPages(code, pages);
    roomManager.updateLiveNotes(code, { pageIds: pages.map((p) => p.id) });

    if (stale.length > 0) {
      // Notes got shorter (teacher cleared or deleted some): remove the extra pages for everyone.
      const staleIds = new Set(stale.map((p) => p.id));
      room.pages = room.pages.filter((p) => !staleIds.has(p.id));
      if (staleIds.has(room.currentPageId)) room.currentPageId = pages[0].id;
      broadcast(code, {
        type: 'board:page_sync',
        page: pages[0],
        currentPageId: room.currentPageId,
        pages: room.pages,
      });
      return;
    }
    for (const page of pages) broadcast(code, { type: 'board:page_upsert', page });
  }

  function schedule(code: string, delay = BATCH_DELAY_MS): void {
    const k = key(code);
    if (timers.has(k)) return;
    timers.set(
      k,
      setTimeout(() => {
        timers.delete(k);
        void run(code);
      }, delay)
    );
  }

  /**
   * The model answered about the doc as it was when the request started. If the teacher edited the
   * notes meanwhile, re-point section numbers by section id so edits land in the right place.
   */
  function translateOps(ops: NoteOp[], sentIds: string[], doc: LiveNotesDoc): NoteOp[] {
    const sameShape =
      sentIds.length === doc.sections.length && sentIds.every((id, i) => doc.sections[i].id === id);
    if (sameShape) return ops;
    const out: NoteOp[] = [];
    for (const op of ops) {
      if (op.op === 'set_title' || op.op === 'add_section') {
        out.push(op);
        continue;
      }
      let section: number;
      if (op.section <= sentIds.length) {
        const idx = doc.sections.findIndex((s) => s.id === sentIds[op.section - 1]);
        if (idx < 0) continue; // the teacher deleted that section
        section = idx + 1;
      } else {
        section = doc.sections.length + (op.section - sentIds.length);
      }
      if (op.op === 'edit_point') continue; // point numbers may have moved; skip rather than overwrite
      out.push({ ...op, section });
    }
    return out;
  }

  async function run(code: string): Promise<void> {
    const k = key(code);
    if (inFlight.has(k)) return;
    const room = roomManager.getRoom(code);
    const ln = roomManager.getLiveNotes(code);
    if (!room || !ln || !ln.enabled) return;

    const teacherSegs = room.transcript.filter((t) => t.speaker === 'teacher');
    const pending = teacherSegs.filter((t) => t.timestamp > ln.processedUntil);
    if (pending.length === 0) return;

    let speech = '';
    let until = ln.processedUntil;
    for (const seg of pending) {
      const text = seg.text.trim().slice(0, 600);
      if (speech && speech.length + text.length > MAX_SPEECH_CHARS) break;
      speech = speech ? `${speech} ${text}` : text;
      until = seg.timestamp;
    }
    const earlier = teacherSegs
      .filter((t) => t.timestamp <= ln.processedUntil)
      .slice(-3)
      .map((t) => t.text)
      .join(' ')
      .slice(-EARLIER_CONTEXT_CHARS);
    const currentPage = room.pages.find((p) => p.id === room.currentPageId);
    // Written by hand, by voice or by a tool on the open slide: already there for the class.
    const shown = (currentPage?.elements || []).filter((el) => !el.id.startsWith('ln-'));
    const onBoard = {
      texts: shown.flatMap((el) => (el.kind === 'text' ? [el.text.replace(/\s+/g, ' ').trim()] : [])).filter(Boolean).slice(-12),
      formulas: shown.flatMap((el) => (el.kind === 'math' ? [el.latex] : [])).slice(-12),
    };
    const slideTitle = currentPage && !ln.pageIds.includes(currentPage.id) ? currentPage.title : '';

    inFlight.add(k);
    const startedAt = waitingSince.get(k) ?? Date.now();
    roomManager.updateLiveNotes(code, { writing: true }, false);
    sendState(code);

    const sentDoc = ln.doc;
    const sentIds = sentDoc.sections.map((s) => s.id);
    try {
      const result = await runWithAIContext(roomManager.getAIContext(code), () =>
        generateNoteOps({
          doc: sentDoc,
          newSpeech: speech,
          earlierSpeech: earlier,
          slideTitle,
          onBoard,
          subject: room.subject,
          roomTitle: room.title,
          style: getTeacherPrefs(roomManager.getOwnerUserId(code)).noteStyle,
        })
      );
      const latest = roomManager.getLiveNotes(code);
      if (!latest) return;
      const ops = translateOps(result.ops, sentIds, latest.doc);
      const { doc, changed } = applyNoteOps(latest.doc, ops, onBoard);
      roomManager.updateLiveNotes(code, {
        doc,
        processedUntil: Math.max(latest.processedUntil, until),
        providerUsed: result.providerUsed,
        lastError: null,
        lastLatencyMs: Date.now() - startedAt,
        updatedAt: changed ? Date.now() : latest.updatedAt,
      });
      if (changed) publishPages(code, doc);
    } catch (err) {
      // Keep the speech for the next round unless it keeps failing; never drop notes already written.
      console.warn('[live-notes] failed:', err instanceof Error ? err.message : err);
      const message = aiFailure(err).error;
      const latest = roomManager.getLiveNotes(code);
      roomManager.updateLiveNotes(code, {
        lastError: translate(roomManager.getRoom(code)?.language, message).slice(0, 200),
        processedUntil: latest?.lastError ? Math.max(latest.processedUntil, until) : latest?.processedUntil ?? 0,
      });
    } finally {
      inFlight.delete(k);
      waitingSince.delete(k);
      const queued = queuedSince.get(k);
      queuedSince.delete(k);
      if (queued !== undefined) waitingSince.set(k, queued);
      roomManager.updateLiveNotes(code, { writing: false }, false);
      sendState(code);
      const after = roomManager.getLiveNotes(code);
      const roomAfter = roomManager.getRoom(code);
      if (
        after?.enabled &&
        roomAfter?.transcript.some((t) => t.speaker === 'teacher' && t.timestamp > after.processedUntil)
      ) {
        if (!waitingSince.has(k)) waitingSince.set(k, Date.now());
        schedule(code, after.lastError ? 3000 : 0);
      }
    }
  }

  return {
    /** Call after a teacher transcript segment has been stored. */
    onTeacherSpeech(code: string): void {
      const ln = roomManager.getLiveNotes(code);
      if (!ln?.enabled) return;
      const k = key(code);
      if (inFlight.has(k)) {
        if (!queuedSince.has(k)) queuedSince.set(k, Date.now());
        return; // picked up when the running call finishes
      }
      if (!waitingSince.has(k)) waitingSince.set(k, Date.now());
      schedule(code);
    },

    setEnabled(code: string, enabled: boolean): void {
      const room = roomManager.getRoom(code);
      const ln = roomManager.getLiveNotes(code);
      if (!room || !ln) return;
      // Speech from before this switch-on is not turned into notes.
      const latestTs = room.transcript.reduce((m, t) => Math.max(m, t.timestamp), 0);
      roomManager.updateLiveNotes(code, {
        enabled,
        lastError: null,
        processedUntil: enabled ? Math.max(ln.processedUntil, latestTs) : ln.processedUntil,
      });
      const active = roomManager.setListenerActive(code, enabled);
      if (active !== undefined) broadcast(code, { type: 'listener:status_updated', active });
      if (enabled && notesPages(code).length === 0) {
        publishPages(code, roomManager.getLiveNotes(code)!.doc);
      }
      sendState(code);
    },

    setDoc(code: string, rawDoc: unknown): void {
      const doc = sanitizeLiveNotesDoc(rawDoc);
      if (!roomManager.updateLiveNotes(code, { doc, updatedAt: Date.now() })) return;
      publishPages(code, doc);
      sendState(code);
    },

    clear(code: string): void {
      const doc: LiveNotesDoc = { title: '', sections: [] };
      if (!roomManager.updateLiveNotes(code, { doc, updatedAt: Date.now(), lastError: null })) return;
      if (notesPages(code).length > 0) publishPages(code, doc);
      sendState(code);
    },
  };
}
