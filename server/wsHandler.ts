import { drawingWords } from '../shared/diagram/organise';
import { UnreadableMessage, badField } from './messageShape';
import { classExams, questionGate } from './exam/store';
import type { Allowed } from './exam/allowed';
import { EXAM_BANKS } from './exam/paper';
import { giveGroups, moveStudent } from './groups';
import { actOnPlan, cleanPlan, draftPlan } from './lessonPlan';
import { lessonById, lessonQuiz, openLesson, quizIdOf } from './lessons';
import http from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { ClientWSMessage, NETWORK_FULL, OpRefusal, QuizArtifact, VoiceCommandContext, RoomState, ServerWSMessage, SketchState, UserRole, VoiceAction } from '../shared/types';
import { sanitizeSketchElements } from '../shared/sketch';
import { normalizeLessonLanguage, type LessonLanguage } from '../shared/types';
import { translateFields } from './i18n';
import { isPersonalMessage, studentSafeMessage } from './studentView';
import { handwritingFor, MAX_INK_IMAGE_CHARS, readHandwriting, writingWait } from './ai/handwritingReader';
import { inkKey } from '../shared/ink';
import { affectedBy, noteAckEffect, runWithAck } from './actionAck';
import { changesBoard, isTrackedAction, perceivedChange } from '../shared/actionAck';
import { markKnown, toPagesLite } from '../shared/pageSync';
import { cloudSync } from './db';
import { libraryForAI, libraryKey } from './library';
import { library } from './libraryStore';
import { roomManager } from './roomManager';
import { studentIdFor } from './students';
import { isJournalId, isJournaled, readJournalTag } from '../shared/opJournal';
import { createLiveNotesController } from './liveNotesController';
import { finishVoiceSteps, heardAction, interpretVoiceCommand, VOICE_COMMAND_BUDGET_MS } from './ai/voiceCommandEngine';
import { isAbortError, withAbortSignal } from './ai/abortScope';
import { MAX_VOICE_COMMAND_CHARS } from '../shared/voiceTools';
import type { VoiceQuizData } from './ai/voiceLookups';
import { generateQuickTest } from './ai/quickTestEngine';
import { getUpgradeClientIp, isOriginAllowed } from './security';
import { AIUnavailableError, runWithAIContext } from './aiContext';
import { AIKeyRejectedError } from './ai/errors';
import { aiFailure } from './ai/failure';
import { sanitizeLessonChapter } from '../shared/books';
import { sanitizeSyncState } from '../shared/lab/widget';
import { exerciseResults } from './exerciseResults';
import { GarbledReplyError } from './ai/jsonHelper';
import { getTeacherPrefs } from './schoolMemory';
import { RealtimeSession, SLOW_TOOL_KINDS, readToolResult } from './ai/liveSession';
import { readLabVoice, type LabVoice } from '../shared/lab/voice';
import { readBookTap } from './ai/bookUnit';
import { buildVoiceContext, type VoiceBoardContext } from './ai/voiceContext';
import { nextToProgram } from './ai/besideProgram';
import { askedIn, asWrittenDown, exactlySaid, inTheLanguageTaught, isNodes, leftForTheApp, notAskedFor, notIntoTheProgram, ownProgram, valuesLost } from './ai/spokenWords';
import { isInformatics } from '../shared/informatics';
import { withoutName } from '../shared/wakePhrase';
import { learningFor, runVoiceLookups } from './ai/voiceLookups';
import { describeChecks } from './exam/checks';
import { classChecks, classLearningReport, describeClassLearning } from './learningReport';
import { readVoiceLookups } from '../shared/voiceLookups';
import { chargeAICall } from './aiContext';
import { RT_MAX_AUDIO_B64 } from '../shared/realtime';
import { createHash } from 'node:crypto';

/**
 * Concurrent connections from one IP address. Schools usually put every student behind one public
 * address (NAT), so this must fit several full classes at once (Phase 25 load test found the old
 * limit of 60 refused the third class). WS_MAX_PER_IP overrides it.
 */
const MAX_WS_PER_IP = Math.max(10, Number(process.env.WS_MAX_PER_IP) || 400);
/** On top of that, for teachers only. */
const TEACHER_SEATS = Math.max(5, Math.ceil(MAX_WS_PER_IP / 20));

interface ClientMeta {
  roomCode: string;
  role: UserRole;
  clientId: string;
  name: string;
}

/** Changes a student may make on the board while drawing is open to them. */
const STUDENT_DRAWING = new Set(['board:stroke_end', 'board:element_add', 'board:element_delete']);

/** Why a journaled change cannot be made now (its sender may have drawn it long ago). */
function journalRefusal(msg: ClientWSMessage, meta: ClientMeta, room: RoomState): OpRefusal | undefined {
  if (meta.role !== 'teacher' && msg.type !== 'miniboard:update') {
    const canDraw = room.coDrawEnabled || room.chalkHolderClientId === meta.clientId;
    if (!canDraw || !STUDENT_DRAWING.has(msg.type)) return 'not_allowed';
  }
  const pageId = (msg as { pageId?: unknown }).pageId;
  if (msg.type.startsWith('board:') && typeof pageId === 'string' && !room.pages.some((p) => p.id === pageId)) {
    // Deleting a slide that is gone already is what was wanted; switching to it matters little.
    return msg.type === 'board:page_delete' || msg.type === 'board:page_switch' ? undefined : 'page_gone';
  }
  return undefined;
}

/** At most 30 voice commands per room per minute (each may call the AI). */
const voiceCommandLog = new Map<string, number[]>();
function allowVoiceCommand(roomCode: string): boolean {
  const now = Date.now();
  const recent = (voiceCommandLog.get(roomCode) || []).filter((t) => now - t < 60_000);
  if (recent.length >= 30) {
    voiceCommandLog.set(roomCode, recent);
    return false;
  }
  recent.push(now);
  voiceCommandLog.set(roomCode, recent);
  return true;
}

/** Overheard sentences have their own budget so lesson talk can't crowd out real commands. */
const overheardLog = new Map<string, number[]>();
function allowOverheard(roomCode: string): boolean {
  const now = Date.now();
  const recent = (overheardLog.get(roomCode) || []).filter((t) => now - t < 60_000);
  if (recent.length >= 20) {
    overheardLog.set(roomCode, recent);
    return false;
  }
  recent.push(now);
  overheardLog.set(roomCode, recent);
  return true;
}

/** At most 6 quick tests per room per minute (each is a larger AI call). */
const quickTestLog = new Map<string, number[]>();

/** How long a plan started from a command preview may be reused by the final words. */
const VOICE_PREVIEW_TTL_MS = 5000;
type VoicePlan = ReturnType<typeof interpretVoiceCommand>;
const voicePreviews = new WeakMap<WebSocket, Array<{ key: string; at: number; promise: VoicePlan; abort: AbortController }>>();
/** Commands still being planned for each teacher, so one can be cancelled (and its AI calls stopped). */
const voiceInFlight = new WeakMap<WebSocket, Map<string, AbortController>>();
/** Phase 18: the teacher's live voice session (Gemini Live), one per teacher socket. */
const realtimeSessions = new Map<WebSocket, RealtimeSession>();
/**
 * Phase 21: a teacher screen that dropped off (Wi-Fi blip, laptop lid) leaves its live voice
 * session parked for a short while; when the screen comes back and asks again, it takes the
 * same session (same Gemini conversation) instead of starting over.
 */
export const REALTIME_RECOVER_MS = 20_000;
const parkedRealtime = new Map<string, { session: RealtimeSession; rebind: (ws: WebSocket) => void; timer: NodeJS.Timeout }>();
const realtimeRebinds = new WeakMap<RealtimeSession, (ws: WebSocket) => void>();
const realtimeSelection = new WeakMap<WebSocket, string[]>();
/** …and the experiment open there. */
const realtimeLab = new WeakMap<WebSocket, LabVoice | undefined>();
/** …and the item Lumina last wrote or changed there. */
const realtimeTouched = new WeakMap<WebSocket, string | undefined>();
/** The server gives up on a command after this, a little before the teacher's screen does (18 s). */
export const VOICE_SERVER_DEADLINE_MS = VOICE_COMMAND_BUDGET_MS + 1500;
/** …and after this much more once it is known to hold a picture or full notes (the screen is told to wait). */
export const VOICE_SLOW_EXTRA_MS = 28_000;
/** Plans that turned out to need the longer time, by their abort signal. */
const slowPlans = new WeakMap<AbortSignal, { slow: boolean; tell?: () => void }>();
/** Same words = same plan: case, accents, punctuation and spacing don't matter. */
export function voicePreviewKey(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/ς/g, 'σ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}
function allowQuickTest(roomCode: string): boolean {
  const now = Date.now();
  const recent = (quickTestLog.get(roomCode) || []).filter((t) => now - t < 60_000);
  if (recent.length >= 6) return false;
  recent.push(now);
  quickTestLog.set(roomCode, recent);
  return true;
}

export const STILL_LOADING = 'The server is still loading saved data. Try again in a minute.';

/** Close code 1012 ("service restart"): the screen comes back by itself, to the next server. */
export function disconnectClientsForRestart(wss: WebSocketServer): void {
  wss.close();
  for (const ws of wss.clients) {
    ws.removeAllListeners('message');
    ws.close(1012, 'Server restarting');
  }
}

/** How often each connection is checked; one that missed a whole round is gone. */
const HEARTBEAT_MS = 30_000;

const filesOf = (code: string) => (query: string) => libraryForAI(library.search(libraryKey(code, roomManager.getOwnerUserId(code)), query));

/** Several servers: what the one that has a classroom asks of its connections. */
export interface ClassSockets {
  wss: WebSocketServer;
  inUse: (code: string) => boolean;
  /** Everybody in this classroom connects again, to the server that has it now. */
  sendAway: (code: string) => void;
}
/** `ours`: whether this server has the classroom. */
export function attachWebSocketServer(server: http.Server, ours: (code: string) => boolean = () => true): ClassSockets {
  const activeWsByIp = new Map<string, number>();

  const wss = new WebSocketServer({
    server,
    path: '/ws',
    maxPayload: 10 * 1024 * 1024,
    verifyClient: (info, done) => {
      if (!isOriginAllowed(info.origin, info.req.headers.host)) {
        done(false, 403, 'Origin not allowed');
        return;
      }
      done(true);
    },
  });

  // Browsers answer protocol pings by themselves. Without this, a student whose device vanished
  // would stay "online" until the network gives up, which can take many minutes.
  const alive = new WeakSet<WebSocket>();
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!alive.has(ws)) {
        ws.terminate();
        continue;
      }
      alive.delete(ws);
      ws.ping();
    }
  }, HEARTBEAT_MS);
  heartbeat.unref();
  wss.on('close', () => clearInterval(heartbeat));

  const clientMetaMap = new Map<WebSocket, ClientMeta>();
  const roomSockets = new Map<string, Set<WebSocket>>();
  /** Phase 20: a counter per room that goes up with every board change, quoted in receipts. */
  const boardRevisions = new Map<string, number>();

  /** The screen language each socket asked for (server messages to it are translated). */
  const socketLang = new WeakMap<WebSocket, LessonLanguage>();
  function languageFor(ws: WebSocket): LessonLanguage | undefined {
    const own = socketLang.get(ws);
    if (own) return own;
    const meta = clientMetaMap.get(ws);
    return meta ? roomManager.getRoom(meta.roomCode)?.language : undefined;
  }

  /**
   * Plans one voice command against the room as it is now. Shared by live:command and the
   * preview sent while the teacher is still speaking.
   */
  function planVoiceCommand(
    roomCode: string,
    text: string,
    ctx: VoiceCommandContext,
    overheard: boolean,
    followAlong: boolean,
    signal: AbortSignal
  ): ReturnType<typeof interpretVoiceCommand> | undefined {
    const current = roomManager.getRoom(roomCode);
    if (!current) return undefined;
    const shown = current.artifacts.find((a) => a.id === current.activeArtifactId);
    const page = current.pages.find((p) => p.id === current.currentPageId);
    const pace: { slow: boolean; tell?: () => void } = { slow: false };
    slowPlans.set(signal, pace);
    return runWithAIContext(roomManager.getAIContext(roomCode), () => withAbortSignal(signal, async () => interpretVoiceCommand({
      text,
      onSlow: () => {
        if (pace.slow) return;
        pace.slow = true;
        pace.tell?.();
      },
      alsoHeard: Array.isArray(ctx.alsoHeard)
        ? ctx.alsoHeard.filter((r): r is string => typeof r === 'string').slice(0, 2).map((r) => r.slice(0, MAX_VOICE_COMMAND_CHARS))
        : undefined,
      room: current,
      openArtifactTitle: typeof ctx.openArtifactTitle === 'string' ? ctx.openArtifactTitle.slice(0, 120) : undefined,
      pendingConfirmation: typeof ctx.pendingConfirmation === 'string' ? ctx.pendingConfirmation.slice(0, 120) : undefined,
      recent: Array.isArray(ctx.recent)
        ? ctx.recent.filter((r): r is string => typeof r === 'string').slice(-3).map((r) => r.slice(0, 120))
        : undefined,
      selectedIds: Array.isArray(ctx.selectedIds)
        ? ctx.selectedIds.filter((r): r is string => typeof r === 'string').slice(0, 20).map((r) => r.slice(0, 80))
        : undefined,
      touchedId: typeof ctx.touchedId === 'string' ? ctx.touchedId.slice(0, 80) : undefined,
      lab: readLabVoice(ctx.lab),
      book: readBookTap(ctx.book),
      quizSubmitters:
        shown?.kind === 'quiz'
          ? Object.values(roomManager.getQuizSubmissions(roomCode, shown.id)).map((sub) => sub.studentName)
          : undefined,
      overheard,
      followAlong,
      speech: Array.isArray(ctx.speech)
        ? ctx.speech.filter((r): r is string => typeof r === 'string').slice(-4).map((r) => r.slice(0, 300))
        : undefined,
      quiz: latestQuiz(roomCode, current),
      pollChoices: roomManager.getPollChoices(roomCode),
      slideTimes: roomManager.getSlideTimes(roomCode),
      learning: async () => [describeClassLearning(await classLearningReport(roomCode)), describeChecks(await classChecks(roomCode))].filter(Boolean).join('\n'),
      files: filesOf(roomCode),
      // A reading still being made of what was just written is waited for briefly.
      handwriting: page ? () => handwritingFor(roomCode, page.id, inkKey(page.elements), writingWait(text, page.elements, overheard)) : undefined,
    })));
  }
  /**
   * Phase 18: starts the teacher's live voice session. Lumina sees the board as the planner does
   * (same summary, same refs), and each tool call is finished on the server, then run and
   * confirmed on the teacher's screen.
   */
  function startRealtime(ws: WebSocket, roomCode: string, byName: boolean): void {
    const apiKey = process.env.GEMINI_LIVE_KEY?.trim() || process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      send(ws, { type: 'rt:status', state: 'unavailable', reason: 'Live voice needs a Gemini API key on the server.' });
      return;
    }
    // Phase 21: a session parked when this room's teacher screen dropped off is taken back as is.
    const parked = parkedRealtime.get(roomCode);
    if (parked) {
      parkedRealtime.delete(roomCode);
      clearTimeout(parked.timer);
      if (parked.session.isOpen) {
        parked.rebind(ws);
        realtimeSessions.set(ws, parked.session);
        parked.session.setByName(byName);
        parked.session.announce();
        return;
      }
    }
    realtimeSessions.get(ws)?.stop('restarted');
    // One live session per room: a second teacher screen takes it over.
    for (const sock of roomSockets.get(roomCode) || []) {
      if (sock !== ws) realtimeSessions.get(sock)?.stop('Another screen started live voice.');
    }
    let lastCtx: VoiceBoardContext | null = null;
    const aiCtx = () => roomManager.getAIContext(roomCode);
    const pointedAt = () => ({ selectedIds: realtimeSelection.get(target), touchedId: realtimeTouched.get(target), lab: realtimeLab.get(target) });
    // The screen the session talks to; it changes when a reconnected screen takes the session back.
    let target = ws;
    // What the teacher asked for, done by the app from the words themselves.
    const asSaid = async (words: string, heard: string, signal?: AbortSignal): Promise<VoiceAction[]> => {
      const room = roomManager.getRoom(roomCode);
      if (!room) return [];
      const page = room.pages.find((p) => p.id === room.currentPageId);
      const text = isInformatics(room) ? askedIn(room.language === 'en' ? words : asWrittenDown(words, heard, room), room) : words;
      const unclear = isInformatics(room) && room.language !== 'en' && heard ? valuesLost(text, heard) : null;
      if (unclear) return [{ kind: 'none', reply: unclear }];
      const own = ownProgram(words, heard, room);
      if (own) return [own];
      const run = async () => (await interpretVoiceCommand({
        text, alsoHeard: heard && heard !== words ? [withoutName(heard)] : undefined, room, ...pointedAt(), quiz: latestQuiz(roomCode, room), pollChoices: roomManager.getPollChoices(roomCode), slideTimes: roomManager.getSlideTimes(roomCode), files: filesOf(roomCode),
        handwriting: page ? () => handwritingFor(roomCode, page.id, inkKey(page.elements), writingWait(text, page.elements, false)) : undefined,
      })).steps;
      return runWithAIContext(aiCtx(), () => (signal ? withAbortSignal(signal, run) : run()));
    };
    const session = new RealtimeSession(
      {
        send: (m) => send(target, m),
        buffered: () => target.bufferedAmount,
        students: () => (roomManager.getRoom(roomCode)?.students || []).map((st) => st.name),
        boardSummary: async () => {
          const room = roomManager.getRoom(roomCode);
          if (!room) return null;
          const page = room.pages.find((p) => p.id === room.currentPageId);
          const handwriting = page ? await handwritingFor(roomCode, page.id, inkKey(page.elements), 0) : undefined;
          const ctx = buildVoiceContext(room, {
            selectedIds: realtimeSelection.get(target),
            touchedId: realtimeTouched.get(target),
            lab: realtimeLab.get(target),
            handwriting,
            slideTimes: roomManager.getSlideTimes(roomCode),
          });
          lastCtx = ctx;
          return { text: ctx.text, signature: createHash('sha1').update(ctx.text).digest('base64') };
        },
        informatics: () => { const room = roomManager.getRoom(roomCode); return Boolean(room && isInformatics(room)); },
        exactly: (words, heard) => {
          const room = roomManager.getRoom(roomCode), known = room ? exactlySaid(words, room, pointedAt()) : null;
          return known && heard && room ? asWrittenDown(known, heard, room) : known;
        },
        undone: (heard) => {
          const room = roomManager.getRoom(roomCode);
          return room ? leftForTheApp(heard, room, pointedAt()) : null;
        },
        quick: (words) => {
          const room = roomManager.getRoom(roomCode);
          const action = room ? heardAction(exactlySaid(words, room, pointedAt()) ?? words, [], room, pointedAt()).action : null;
          return Boolean(action && (!SLOW_TOOL_KINDS.has(action.kind) || (room && isNodes(action, room))));
        },
        asSaid,
        finishStep: async (picked, signal, heard = '') => {
          const room = roomManager.getRoom(roomCode);
          if (!room) return [];
          const step = inTheLanguageTaught(picked, heard, room);
          const beside = notIntoTheProgram(step, heard, room);
          if (beside) return asSaid(beside, heard, signal);
          // A drawing of her own for a stack whose values could not be made out, or a tool nothing in the sentence speaks of.
          const pile = isInformatics(room) && room.language !== 'en' && /^(?:organise|draw_diagram|visualise|open_lab)$/.test(step.kind) && !step.elementId ? /στοίβα|ουρά/i.exec(heard)?.[0] : undefined;
          const unclear = notAskedFor(step.kind, heard, room) ?? (pile ? valuesLost(`σχεδίασε μια ${pile}`, heard) : null);
          if (unclear) return [{ kind: 'none', reply: unclear }];
          const ctx = lastCtx || buildVoiceContext(room, { selectedIds: realtimeSelection.get(target), lab: realtimeLab.get(target) });
          const run = async () => nextToProgram(await
            finishVoiceSteps([step], { text: '', room, selectedIds: realtimeSelection.get(target), touchedId: realtimeTouched.get(target), quiz: latestQuiz(roomCode, room), pollChoices: roomManager.getPollChoices(roomCode), slideTimes: roomManager.getSlideTimes(roomCode) }, ctx), askedIn(heard, room), room);
          return runWithAIContext(aiCtx(), () => (signal ? withAbortSignal(signal, run) : run()));
        },
        lookUp: (raw) => {
          const room = roomManager.getRoom(roomCode);
          const looks = readVoiceLookups(raw);
          if (!room || !looks.length) return 'Nothing to look up.';
          return runWithAIContext(aiCtx(), async () =>
            runVoiceLookups(looks, { room, quiz: latestQuiz(roomCode, room), pollChoices: roomManager.getPollChoices(roomCode), slideTimes: roomManager.getSlideTimes(roomCode), learning: await learningFor(looks, async () => describeClassLearning(await classLearningReport(roomCode))), files: filesOf(roomCode) })
          );
        },
        charge: (units) => runWithAIContext(aiCtx(), () => chargeAICall(units)),
        language: () => {
          const lang = roomManager.getRoom(roomCode)?.language;
          return lang === 'en' ? 'en' : 'el';
        },
        log: (line) => console.warn(line),
      },
      { apiKey }
    );
    session.setByName(byName);
    realtimeRebinds.set(session, (next) => {
      target = next;
    });
    realtimeSessions.set(ws, session);
    session.start();
    if (!session.isOpen) realtimeSessions.delete(ws);
  }
  /** The preview plan for exactly these words, if one started in the last few seconds. */
  function takeVoicePreview(ws: WebSocket, text: string): { promise: VoicePlan; abort: AbortController } | undefined {
    const list = voicePreviews.get(ws);
    if (!list?.length) return undefined;
    const key = voicePreviewKey(text);
    const hit = list.find((p) => p.key === key && Date.now() - p.at < VOICE_PREVIEW_TTL_MS);
    voicePreviews.set(ws, list.filter((p) => p !== hit));
    return hit;
  }

  function send(ws: WebSocket, msg: ServerWSMessage): void {
    if (msg.type !== 'action:ack') noteAckEffect(msg.type === 'room:error' || msg.type === 'room:notice' ? msg.message || 'refused' : undefined);
    if (ws.readyState === WebSocket.OPEN) {
      const meta = clientMetaMap.get(ws);
      const out = meta && meta.role !== 'teacher' ? studentSafeMessage(msg, roomManager.getRoom(meta.roomCode), meta.clientId) : msg;
      if (!out) return;
      ws.send(JSON.stringify(translateFields(languageFor(ws), out)));
    }
  }

  /** The quiz shown most recently in the room and the answers handed in, for Lumina's look-ups. */
  function latestQuiz(roomCode: string, room: RoomState): VoiceQuizData | undefined {
    const quizzes = room.artifacts.filter((a): a is QuizArtifact => a.kind === 'quiz');
    const quiz = quizzes.find((a) => a.id === room.activeArtifactId) || [...quizzes].sort((a, b) => b.createdAt - a.createdAt)[0];
    if (!quiz) return undefined;
    return { artifact: quiz, submissions: Object.values(roomManager.getQuizSubmissions(roomCode, quiz.id)) };
  }

  /** Slides and what is on them that the screens in their room have been sent (see shared/pageSync.ts). */
  const known = new WeakSet<object>();
  /** Screens that understand the lighter slide updates. */
  const litePages = new WeakSet<WebSocket>();

  function broadcastToRoom(roomCode: string, msg: ServerWSMessage, excludeWs?: WebSocket): void {
    if (changesBoard(msg.type)) boardRevisions.set(roomCode, (boardRevisions.get(roomCode) || 0) + 1);
    if (perceivedChange(msg.type)) {
      for (const sock of roomSockets.get(roomCode) || []) realtimeSessions.get(sock)?.roomChanged();
    }
    noteAckEffect(undefined, affectedBy(msg as unknown as { type: string } & Record<string, unknown>));
    const sockets = roomSockets.get(roomCode);
    if (!sockets) return;
    const room = roomManager.getRoom(roomCode);
    const roomLang = room?.language;
    // Students get their own version (no unrevealed quiz answers), worked out once per broadcast.
    let studentMsg: ServerWSMessage | null | undefined;
    const personal = isPersonalMessage(msg.type);
    const lite = msg.type === 'board:page_sync' ? toPagesLite(msg.pages, msg.page.id, msg.currentPageId, known) : undefined;
    let studentLite: ServerWSMessage | undefined;
    const encoded = new Map<string, string>();
    for (const sock of sockets) {
      if (sock !== excludeWs && sock.readyState === WebSocket.OPEN) {
        const meta = clientMetaMap.get(sock);
        const isStudent = meta?.role !== 'teacher';
        let out: ServerWSMessage | null = msg;
        if (isStudent) {
          if (studentMsg === undefined || personal) studentMsg = studentSafeMessage(msg, room, meta?.clientId);
          out = studentMsg;
        }
        if (!out) continue;
        const useLite = lite !== undefined && litePages.has(sock);
        if (useLite) out = isStudent ? (studentLite ??= studentSafeMessage(lite, room)!) : lite;
        const lang = socketLang.get(sock) ?? roomLang;
        const key = `${isStudent ? 's' : 't'}:${lang === 'el' ? 'el' : ''}${useLite ? ':lite' : ''}`;
        const mine = personal && isStudent;
        let text = mine ? undefined : encoded.get(key);
        if (text === undefined) {
          text = JSON.stringify(lang === 'el' ? translateFields(lang, out) : out);
          if (!mine) encoded.set(key, text);
        }
        sock.send(text);
      }
    }
    if (msg.type === 'board:page_sync') markKnown(known, msg.pages);
    else if (msg.type === 'board:page_upsert') markKnown(known, [msg.page]);
    else if (msg.type === 'board:element_add') known.add(msg.element);
    else if (msg.type === 'board:stroke_end') known.add(msg.stroke);
  }

  /** Everything about the classroom, for a screen that joins or lost track. */
  function sendRoomState(ws: WebSocket, room: RoomState, meta: ClientMeta, journals: string[] = []): void {
    send(ws, {
      type: 'room:state',
      room: meta.role === 'teacher' ? room : { ...room, sketch: sketchForStudents(room.sketch) },
      quizResults: roomManager.getAllQuizResults(meta.roomCode),
      myQuizSubmissions: roomManager.getStudentSubmissions(meta.roomCode, meta.clientId),
      opMarks: Object.fromEntries(journals.map((id) => [id, roomManager.opMark(meta.roomCode, id)])),
    });
    markKnown(known, room.pages);
    if (meta.role === 'teacher') for (const tally of exerciseResults.all(meta.roomCode)) send(ws, { type: 'exercise:tally', tally });
  }
  const liveNotes = createLiveNotesController(broadcastToRoom);

  /** Confirmations owed to each socket, gathered while the last write is on its way. */
  const owedConfirms = new WeakMap<WebSocket, Map<string, { upTo: number; refused: Array<{ seq: number; error: OpRefusal }> }>>();
  function confirmWhenStored(ws: WebSocket, roomCode: string, journal: { id: string; seq: number }, error?: OpRefusal): void {
    let owed = owedConfirms.get(ws);
    const running = Boolean(owed);
    if (!owed) owedConfirms.set(ws, (owed = new Map()));
    const c = owed.get(journal.id) ?? { upTo: 0, refused: [] };
    c.upTo = Math.max(c.upTo, journal.seq);
    if (error) c.refused.push({ seq: journal.seq, error });
    owed.set(journal.id, c);
    if (running) return;
    void (async () => {
      while (owed.size && ws.readyState === WebSocket.OPEN) {
        const batch = [...owed];
        owed.clear();
        // Written here, then in the cloud copy: this server's own disk does not outlive a restart.
        let saved = await roomManager.whenSaved(roomCode);
        while (saved === 'failed' && ws.readyState === WebSocket.OPEN) saved = await roomManager.whenSaved(roomCode);
        if (saved !== 'saved' || !(await cloudSync.whenUploaded())) break;
        for (const [journalId, b] of batch) send(ws, { type: 'op:saved', journalId, upTo: b.upTo, ...(b.refused.length ? { refused: b.refused } : {}) });
      }
      owedConfirms.delete(ws);
    })().catch((err) => {
      owedConfirms.delete(ws);
      console.error('[ws] confirming journaled changes failed:', err instanceof Error ? err.message : err);
    });
  }

  /** What a student may see of the teacher's sketch: the drawing only while it is shared live. */
  function sketchForStudents(sketch: SketchState | null | undefined): SketchState | null {
    if (!sketch) return null;
    if (sketch.open && sketch.live) return sketch;
    return { ...sketch, elements: [] };
  }

  /** Sends the sketch to everyone else in the room: full to teachers, filtered to students. */
  function broadcastSketch(roomCode: string, sketch: SketchState | null, excludeWs?: WebSocket): void {
    noteAckEffect();
    const sockets = roomSockets.get(roomCode);
    if (!sockets) return;
    const full = JSON.stringify({ type: 'sketch:updated', sketch } satisfies ServerWSMessage);
    const forStudents = JSON.stringify({ type: 'sketch:updated', sketch: sketchForStudents(sketch) } satisfies ServerWSMessage);
    for (const sock of sockets) {
      if (sock === excludeWs || sock.readyState !== WebSocket.OPEN) continue;
      sock.send(clientMetaMap.get(sock)?.role === 'teacher' ? full : forStudents);
    }
  }


  /**
   * The network has all the connections it may have. A browser is never told why a connection was
   * refused, so it is taken and closed with a number the page knows how to explain.
   */
  const noRoom = (ws: WebSocket) => ws.close(NETWORK_FULL, 'network full');

  wss.on('connection', (ws, req) => {
    const remoteIp = getUpgradeClientIp(req);
    const together = (activeWsByIp.get(remoteIp) || 0) + 1;
    activeWsByIp.set(remoteIp, together);
    const left = () => {
      const now = (activeWsByIp.get(remoteIp) || 1) - 1;
      if (now > 0) activeWsByIp.set(remoteIp, now);
      else activeWsByIp.delete(remoteIp);
    };
    if (together > MAX_WS_PER_IP + TEACHER_SEATS) {
      ws.on('error', () => undefined);
      ws.on('close', left);
      noRoom(ws);
      return;
    }
    /** Past the limit only a teacher may still come in: a full school must not lock its own teachers out. */
    let last = together > MAX_WS_PER_IP;
    const spare = last ? setTimeout(() => last && noRoom(ws), 15_000) : undefined;
    spare?.unref?.();
    alive.add(ws);
    ws.on('pong', () => alive.add(ws));
    // One bad message must not leave the sender waiting or reach the process-wide error handler.
    ws.on('message', (raw) => {
      try {
        readMessage(raw);
      } catch (err) {
        if (err instanceof UnreadableMessage) console.warn(`[ws] refused ${err.message}`);
        else console.error('[ws] message failed:', err instanceof Error ? err.stack || err.message : err);
      }
    });
    const readMessage = (raw: { toString(): string }) => {
      alive.add(ws);
      let msg: ClientWSMessage;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        send(ws, { type: 'room:error', message: 'Malformed WebSocket JSON payload.' });
        return;
      }
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'ping') {
        send(ws, { type: 'pong' });
        return;
      }
      // Phase 18: a change Lumina made carries an ack id; answer with what it actually did.
      const ackId = (msg as { ackId?: unknown }).ackId;
      if (typeof ackId === 'string' && ackId.length <= 64 && isTrackedAction(msg.type)) {
        // Phase 20: the receipt names the operation that sent the change and the board revision after it.
        const opRaw = (msg as { operationId?: unknown }).operationId;
        const operationId = typeof opRaw === 'string' && opRaw.length <= 64 ? opRaw : undefined;
        runWithAck(
          (r) => {
            const code = clientMetaMap.get(ws)?.roomCode;
            send(ws, { type: 'action:ack', ackId, ...r, ...(operationId ? { operationId } : {}), revision: code ? boardRevisions.get(code) || 0 : 0 });
          },
          () => handleMessage(msg),
          undefined,
          async () => {
            const code = clientMetaMap.get(ws)?.roomCode;
            return !code || (await roomManager.whenSaved(code, true)) !== 'failed';
          }
        );
        return;
      }
      const journal = readJournalTag(msg);
      if (journal) takeJournaled(msg, journal);
      else handleMessage(msg);
    };

    /**
     * A board change kept in the sender's journal until it is stored for good. It is made once,
     * however often it is sent, and confirmed only when it is written.
     */
    const takeJournaled = (msg: ClientWSMessage, journal: { id: string; seq: number }) => {
      const meta = clientMetaMap.get(ws);
      const room = meta && roomManager.getRoom(meta.roomCode);
      // Not in the class (any more): the sender keeps it and sends it again after joining.
      if (!meta || !room) return;
      let error: OpRefusal | undefined;
      if (journal.seq > roomManager.opMark(meta.roomCode, journal.id)) {
        error = journalRefusal(msg, meta, room);
        if (!error) {
          try {
            handleMessage(msg);
          } catch (err) {
            error = 'failed';
            if (err instanceof UnreadableMessage) console.warn(`[ws] refused ${err.message}`);
            else console.error('[ws] journaled change failed:', err instanceof Error ? err.stack || err.message : err);
          }
        }
        roomManager.markOp(meta.roomCode, journal.id, journal.seq);
      }
      confirmWhenStored(ws, meta.roomCode, journal, error);
    };
    const handleMessage = (msg: ClientWSMessage) => {
      const bad = badField(msg);
      if (bad) {
        // Whoever joins waits for an answer.
        if (msg.type === 'room:join') send(ws, { type: 'room:error', message: 'The request could not be read.' });
        throw new UnreadableMessage(String(msg.type), bad);
      }

      if (msg.type === 'room:join') {
        const joinLang = normalizeLessonLanguage(msg.lang);
        if (joinLang) socketLang.set(ws, joinLang);
        const roomCode = String(msg.roomCode ?? '').trim().toUpperCase();
        const room = roomManager.getRoom(roomCode);
        if (!room) {
          send(ws, { type: 'room:error', message: cloudSync.restorePending ? STILL_LOADING : `Classroom "${roomCode}" not found.` });
          return;
        }
        if (!ours(roomCode)) {
          // The address did not say which classroom: a page from before an update.
          send(ws, { type: 'room:error', message: 'Reload the page to join the class.' });
          return;
        }

        if (msg.role === 'teacher') {
          if (!roomManager.verifyTeacherToken(roomCode, msg.teacherToken)) {
            send(ws, {
              type: 'room:error',
              message: 'Teacher authorization failed. Please create a room or check your session token.',
            });
            return;
          }
          last = false;
          roomManager.setTeacherConnected(roomCode, true);
        } else {
          if (last && (activeWsByIp.get(remoteIp) || 0) > MAX_WS_PER_IP) return noRoom(ws);
          last = false;
          if (!roomManager.claimSeat(roomCode, msg.clientId, msg.clientKey)) {
            send(ws, { type: 'room:error', message: 'Someone else is using this place in the class. Reload the page to join again.' });
            return;
          }
          if (room.locked && !roomManager.isStudentAdmitted(roomCode, msg.clientId)) {
            const waitingStudents = roomManager.enqueueWaitingStudent(
              roomCode,
              msg.clientId,
              msg.name
            );
            trackWaitingSocket(ws, roomCode, msg.clientId, msg.name);
            send(ws, {
              type: 'room:waiting_status',
              status: 'waiting',
            });
            if (waitingStudents) {
              broadcastToRoom(roomCode, {
                type: 'room:waiting_updated',
                waitingStudents,
              });
            }
            return;
          }
          roomManager.upsertStudent(roomCode, msg.clientId, msg.name, studentIdFor(msg.studentKey));
        }

        const prev = clientMetaMap.get(ws);
        if (prev) {
          roomSockets.get(prev.roomCode)?.delete(ws);
        }

        const meta: ClientMeta = {
          roomCode,
          role: msg.role,
          clientId: msg.clientId,
          name: msg.name.trim() || (msg.role === 'teacher' ? 'Teacher' : 'Student'),
        };
        clientMetaMap.set(ws, meta);

        let set = roomSockets.get(roomCode);
        if (!set) {
          set = new Set();
          roomSockets.set(roomCode, set);
        }
        set.add(ws);

        if (msg.litePages === true) litePages.add(ws);
        sendRoomState(ws, room, meta, (Array.isArray(msg.journals) ? msg.journals : []).filter(isJournalId).slice(0, 50));

        broadcastToRoom(roomCode, {
          type: 'presence:update',
          teacherConnected: room.teacherConnected,
          students: room.students,
          chalkHolderClientId: room.chalkHolderClientId,
        });
        return;
      }

      const meta = clientMetaMap.get(ws);
      if (!meta) {
        send(ws, { type: 'room:error', message: 'Not joined to any classroom.' });
        return;
      }

      const { roomCode, role, clientId, name } = meta;
      const room = roomManager.getRoom(roomCode);
      if (!room) {
        send(ws, { type: 'room:error', message: 'Classroom no longer exists.' });
        return;
      }

      const isTeacher = role === 'teacher';
      if (msg.type === 'room:resync') {
        sendRoomState(ws, room, meta);
        return;
      }
      const canDraw = isTeacher || room.coDrawEnabled || room.chalkHolderClientId === clientId;

      switch (msg.type) {
        case 'board:stroke_start': {
          if (!canDraw) return;
          broadcastToRoom(
            roomCode,
            { type: 'board:stroke_start', pageId: msg.pageId, stroke: msg.stroke },
            ws
          );
          break;
        }
        case 'board:stroke_point': {
          if (!canDraw) return;
          broadcastToRoom(
            roomCode,
            {
              type: 'board:stroke_point',
              pageId: msg.pageId,
              strokeId: msg.strokeId,
              points: msg.points,
            },
            ws
          );
          break;
        }
        case 'board:stroke_end': {
          if (!canDraw) return;
          roomManager.addElement(roomCode, msg.pageId, msg.stroke);
          broadcastToRoom(roomCode, {
            type: 'board:stroke_end',
            pageId: msg.pageId,
            stroke: msg.stroke,
          });
          break;
        }
        case 'board:element_add': {
          if (!canDraw) return;
          roomManager.addElement(roomCode, msg.pageId, msg.element, msg.above);
          broadcastToRoom(roomCode, {
            type: 'board:element_add',
            pageId: msg.pageId,
            element: msg.element,
            ...(msg.above === undefined ? {} : { above: msg.above }),
          });
          break;
        }
        case 'board:element_delete': {
          if (!canDraw) return;
          const page = roomManager.deleteElement(roomCode, msg.pageId, msg.elementId);
          if (page) {
            broadcastToRoom(roomCode, {
              type: 'board:page_sync',
              page,
              currentPageId: room.currentPageId,
              pages: room.pages,
            });
          }
          break;
        }
        case 'board:elements_replace_rect': {
          if (!isTeacher) return;
          const page = roomManager.replaceElementsInRect(
            roomCode,
            msg.pageId,
            msg.rect,
            msg.replacement
          );
          if (page) {
            broadcastToRoom(roomCode, {
              type: 'board:page_sync',
              page,
              currentPageId: room.currentPageId,
              pages: room.pages,
            });
          }
          break;
        }
        case 'board:import_pages': {
          if (!isTeacher) return;
          const page = roomManager.importImagePages(roomCode, msg.pages);
          if (page) {
            broadcastToRoom(roomCode, {
              type: 'board:page_sync',
              page,
              currentPageId: room.currentPageId,
              pages: room.pages,
            });
          }
          break;
        }
        case 'board:undo': {
          if (!isTeacher) return;
          const page = roomManager.undoLastElement(roomCode, msg.pageId);
          if (page) {
            broadcastToRoom(roomCode, {
              type: 'board:page_sync',
              page,
              currentPageId: room.currentPageId,
              pages: room.pages,
            });
          }
          break;
        }
        case 'board:clear': {
          if (!isTeacher) return;
          const cards = room.pinnedWidgets.length;
          const page = roomManager.clearPage(roomCode, msg.pageId);
          if (page) {
            if (room.pinnedWidgets.length !== cards) broadcastToRoom(roomCode, { type: 'widget:updated', pinnedWidgets: room.pinnedWidgets });
            broadcastToRoom(roomCode, {
              type: 'board:page_sync',
              page,
              currentPageId: room.currentPageId,
              pages: room.pages,
            });
          }
          break;
        }
        case 'board:page_rename': {
          if (!isTeacher || typeof msg.title !== 'string') return;
          const page = roomManager.renamePage(roomCode, msg.pageId, msg.title);
          if (page) {
            broadcastToRoom(roomCode, {
              type: 'board:page_sync',
              page,
              currentPageId: room.currentPageId,
              pages: room.pages,
            });
          }
          break;
        }
        case 'board:page_move': {
          if (!isTeacher) return;
          const pages = roomManager.movePage(roomCode, msg.pageId, msg.toIndex);
          if (pages) broadcastToRoom(roomCode, { type: 'board:page_sync', page: pages.current, currentPageId: pages.current.id, pages: pages.all });
          break;
        }
        case 'board:background': {
          if (!isTeacher) return;
          const page = roomManager.setBackground(roomCode, msg.pageId, msg.background);
          if (page) {
            broadcastToRoom(roomCode, {
              type: 'board:page_sync',
              page,
              currentPageId: room.currentPageId,
              pages: room.pages,
            });
          }
          break;
        }
        case 'board:page_add': {
          if (!isTeacher) return;
          const page = roomManager.addPage(roomCode, msg.title, msg.background);
          if (page) {
            broadcastToRoom(roomCode, {
              type: 'board:page_sync',
              page,
              currentPageId: room.currentPageId,
              pages: room.pages,
            });
          }
          break;
        }
        case 'board:page_switch': {
          if (!isTeacher) return;
          const page = roomManager.switchPage(roomCode, msg.pageId);
          if (page) {
            broadcastToRoom(roomCode, {
              type: 'board:page_sync',
              page,
              currentPageId: room.currentPageId,
              pages: room.pages,
            });
          }
          break;
        }
        case 'board:load_template': {
          if (!isTeacher) return;
          const page = roomManager.loadTemplate(roomCode, msg.templateId);
          if (page) {
            broadcastToRoom(roomCode, {
              type: 'board:page_sync',
              page,
              currentPageId: room.currentPageId,
              pages: room.pages,
            });
          }
          break;
        }
        case 'sketch:update': {
          if (!isTeacher) return;
          let elements: unknown[] | undefined;
          if (msg.elements !== undefined) {
            const clean = sanitizeSketchElements(msg.elements);
            if (!clean) {
              send(ws, { type: 'room:notice', message: 'The sketch is too big to share. Remove some parts and try again.' });
              return;
            }
            elements = clean;
          }
          const sketch = roomManager.setSketch(roomCode, {
            open: Boolean(msg.open),
            live: Boolean(msg.live),
            elements,
          });
          if (sketch !== undefined) broadcastSketch(roomCode, sketch, ws);
          break;
        }
        case 'board:laser': {
          if (!isTeacher) return;
          broadcastToRoom(roomCode, {
            type: 'board:laser',
            pageId: msg.pageId,
            point: msg.point,
          });
          break;
        }
        case 'screen:status': {
          if (!isTeacher) return;
          roomManager.setScreenShareStatus(roomCode, msg.active);
          broadcastToRoom(roomCode, { type: 'screen:status', active: msg.active });
          break;
        }
        case 'screen:frame': {
          if (!isTeacher) return;
          roomManager.setScreenFrame(roomCode, msg.frameDataUrl);
          broadcastToRoom(
            roomCode,
            { type: 'screen:frame', frameDataUrl: msg.frameDataUrl },
            ws
          );
          break;
        }
        case 'snapshot:create': {
          if (!isTeacher) return;
          const snap = roomManager.addSnapshot(roomCode, msg.snapshot);
          if (snap) {
            broadcastToRoom(roomCode, { type: 'snapshot:added', snapshot: snap });
          }
          break;
        }
        case 'ai:publish_artifact': {
          if (!isTeacher) return;
          const updated = roomManager.publishArtifact(roomCode, msg.artifact);
          if (updated) {
            broadcastToRoom(roomCode, {
              type: 'ai:artifact_published',
              artifact: msg.artifact,
              activeArtifactId: updated.activeArtifactId,
            });
          }
          break;
        }
        case 'ai:focus_artifact': {
          if (!isTeacher) return;
          const updated = roomManager.focusArtifact(roomCode, msg.artifactId);
          if (updated) {
            broadcastToRoom(roomCode, {
              type: 'ai:artifact_focused',
              activeArtifactId: updated.activeArtifactId,
            });
          }
          break;
        }
        case 'ai:delete_artifact': {
          if (!isTeacher) return;
          const updated = roomManager.deleteArtifact(roomCode, msg.artifactId);
          if (updated) {
            broadcastToRoom(roomCode, {
              type: 'ai:artifact_deleted',
              artifactId: msg.artifactId,
              activeArtifactId: updated.activeArtifactId,
              pinnedWidgets: updated.pinnedWidgets,
            });
          }
          break;
        }
        case 'ai:sync_mode': {
          if (!isTeacher) return;
          const updated = roomManager.setSyncMode(roomCode, msg.mode);
          if (updated) {
            broadcastToRoom(roomCode, {
              type: 'ai:sync_mode_updated',
              mode: updated.artifactSyncMode,
            });
          }
          break;
        }
        case 'ai:sync_state': {
          // Only the teacher's settings are the class's: a student who plays freely does so on their own screen.
          if (!isTeacher) return;
          const state = sanitizeSyncState(msg.state);
          const known = room.artifacts.some((a) => a.id === msg.artifactId) || room.pinnedWidgets.some((w) => w.artifactId === msg.artifactId);
          if (!state || !known) return;
          roomManager.setArtifactSyncState(roomCode, msg.artifactId, state);
          broadcastToRoom(
            roomCode,
            {
              type: 'ai:sync_state_updated',
              artifactId: msg.artifactId,
              state,
            },
            ws
          );
          break;
        }
        case 'exercise:answer': {
          if (isTeacher) return;
          const sent = msg.state ? sanitizeSyncState(msg.state) : undefined;
          if (sent === null) return;
          const tally = exerciseResults.answer(
            roomCode,
            room.pinnedWidgets.find((w) => w.artifactId === msg.artifactId),
            room.artifactSyncStates[msg.artifactId],
            clientId,
            room.language === 'en' ? 'en' : 'el',
            { key: msg.key, text: msg.text?.slice(0, 80), state: sent }
          );
          if (tally) broadcastToRoom(roomCode, { type: 'exercise:tally', tally });
          break;
        }
        case 'quiz:reveal': {
          if (!isTeacher) return;
          const art = roomManager.toggleQuizReveal(roomCode, msg.artifactId, msg.revealed);
          if (art) {
            broadcastToRoom(roomCode, {
              type: 'quiz:revealed',
              artifactId: art.id,
              revealed: art.revealed,
            });
            // Students were not sent the class's answer counts before the reveal.
            const results = art.revealed ? roomManager.getAllQuizResults(roomCode)[art.id] : undefined;
            if (results) broadcastToRoom(roomCode, { type: 'quiz:results', results });
          }
          break;
        }
        case 'quiz:submit': {
          const res = roomManager.submitQuiz(roomCode, msg.artifactId, clientId, name, msg.answers);
          if (res) {
            send(ws, {
              type: 'quiz:results',
              results: res.results,
              mySubmission: res.submission,
            });
            broadcastToRoom(
              roomCode,
              {
                type: 'quiz:results',
                results: res.results,
              },
              ws
            );
          }
          break;
        }
        case 'pulse:update': {
          if (isTeacher) return;
          const students = roomManager.updateStudentPulse(roomCode, clientId, msg.pulse);
          if (students) {
            broadcastToRoom(roomCode, {
              type: 'presence:update',
              teacherConnected: room.teacherConnected,
              students,
              chalkHolderClientId: room.chalkHolderClientId,
            });
          }
          break;
        }
        case 'poll:create': {
          if (!isTeacher) return;
          const poll = roomManager.createPoll(roomCode, msg.question, msg.options);
          broadcastToRoom(roomCode, { type: 'poll:updated', poll: poll || null });
          break;
        }
        case 'poll:vote': {
          const poll = roomManager.votePoll(roomCode, msg.pollId, msg.optionId, clientId);
          broadcastToRoom(roomCode, { type: 'poll:updated', poll: poll || null });
          break;
        }
        case 'poll:close': {
          if (!isTeacher) return;
          const poll = roomManager.closePoll(roomCode, msg.pollId);
          broadcastToRoom(roomCode, { type: 'poll:updated', poll: poll || null });
          break;
        }
        case 'qa:ask': {
          if (!msg.text.trim()) return;
          const questions = roomManager.addQuestion(
            roomCode,
            clientId,
            name,
            msg.text,
            msg.anonymous
          );
          if (questions) {
            broadcastToRoom(roomCode, { type: 'qa:updated', questions });
          }
          break;
        }
        case 'qa:upvote': {
          const questions = roomManager.upvoteQuestion(roomCode, msg.questionId, clientId);
          if (questions) {
            broadcastToRoom(roomCode, { type: 'qa:updated', questions });
          }
          break;
        }
        case 'qa:answer': {
          if (!isTeacher) return;
          const questions = roomManager.markQuestionAnswered(roomCode, msg.questionId, msg.answered);
          if (questions) {
            broadcastToRoom(roomCode, { type: 'qa:updated', questions });
            broadcastToRoom(roomCode, {
              type: 'listener:intelligence_updated',
              intelligence: room.intelligence,
            });
          }
          break;
        }
        case 'qa:pin': {
          if (!isTeacher) return;
          const questions = roomManager.pinQuestion(roomCode, msg.questionId, msg.pinned);
          if (questions) {
            broadcastToRoom(roomCode, { type: 'qa:updated', questions });
          }
          break;
        }
        case 'chalk:grant': {
          if (!isTeacher) return;
          const holder = roomManager.setChalkHolder(roomCode, msg.studentClientId);
          if (holder !== undefined) {
            broadcastToRoom(roomCode, { type: 'chalk:updated', chalkHolderClientId: holder });
          }
          break;
        }
        case 'heatmap:pin': {
          const pins = roomManager.addConfusionPin(
            roomCode,
            msg.pageId,
            clientId,
            msg.x,
            msg.y,
            msg.note,
            msg.topic
          );
          if (pins) {
            broadcastToRoom(roomCode, { type: 'heatmap:updated', confusionPins: pins });
          }
          break;
        }
        case 'heatmap:resolve': {
          if (!isTeacher) return;
          const updated = roomManager.resolveConfusionPins(roomCode, msg.pageId, {
            pinIds: msg.pinIds,
            x: msg.x,
            y: msg.y,
            radius: msg.radius,
          });
          if (updated) {
            broadcastToRoom(roomCode, {
              type: 'heatmap:updated',
              confusionPins: updated.confusionPins,
            });
            broadcastToRoom(roomCode, {
              type: 'listener:intelligence_updated',
              intelligence: updated.intelligence,
            });
          }
          break;
        }
        case 'widget:pin': {
          if (!isTeacher) return;
          const widgets = roomManager.pinWidget(roomCode, msg.widget);
          if (widgets) {
            broadcastToRoom(roomCode, { type: 'widget:updated', pinnedWidgets: widgets });
          }
          break;
        }
        case 'widget:update': {
          if (!isTeacher) return;
          const widgets = roomManager.updateWidget(roomCode, msg.widgetId, msg.patch);
          if (widgets) {
            broadcastToRoom(roomCode, { type: 'widget:updated', pinnedWidgets: widgets });
          }
          break;
        }
        case 'widget:unpin': {
          if (!isTeacher) return;
          const widgets = roomManager.unpinWidget(roomCode, msg.widgetId);
          if (widgets) {
            broadcastToRoom(roomCode, { type: 'widget:updated', pinnedWidgets: widgets });
          }
          break;
        }
        case 'listener:status': {
          if (!isTeacher) return;
          const active = roomManager.setListenerActive(roomCode, msg.active);
          if (active !== undefined) {
            broadcastToRoom(roomCode, { type: 'listener:status_updated', active });
          }
          break;
        }
        case 'listener:transcript_add': {
          if (!isTeacher) return;
          if (!msg.segment || typeof msg.segment.text !== 'string' || !msg.segment.text.trim()) return;
          const seg = roomManager.addTranscriptSegment(roomCode, {
            ...msg.segment,
            text: msg.segment.text.trim().slice(0, 1200),
            timestamp: Number(msg.segment.timestamp) || Date.now(),
          });
          if (seg) {
            broadcastToRoom(roomCode, { type: 'listener:transcript_added', segment: seg });
            if (seg.speaker === 'teacher') liveNotes.onTeacherSpeech(roomCode);
          }
          break;
        }
        case 'live:notes_toggle': {
          if (!isTeacher) return;
          liveNotes.setEnabled(roomCode, Boolean(msg.enabled));
          break;
        }
        case 'live:notes_set_doc': {
          if (!isTeacher) return;
          liveNotes.setDoc(roomCode, msg.doc);
          break;
        }
        case 'live:notes_clear': {
          if (!isTeacher) return;
          liveNotes.clear(roomCode);
          break;
        }
        case 'live:command': {
          if (!isTeacher) return;
          if (typeof msg.text !== 'string' || typeof msg.id !== 'string') return;
          const text = msg.text.trim().slice(0, MAX_VOICE_COMMAND_CHARS);
          const id = msg.id.slice(0, 64);
          const started = Date.now();
          const overheard = msg.overheard === true;
          // Overheard lesson talk over its budget is simply not looked at: nothing to tell the teacher.
          if (overheard && !allowOverheard(roomCode)) return;
          // A plan started from the preview of these same words is reused: it began while the teacher
          // was still talking, and it already counted against the command budget.
          const early = !overheard ? takeVoicePreview(ws, text) : undefined;
          const reply = (result: Omit<NonNullable<Extract<ServerWSMessage, { type: 'live:command_result' }>['result']>, 'id' | 'heard' | 'latencyMs'>) =>
            send(ws, { type: 'live:command_result', result: { id, heard: text, latencyMs: Date.now() - started, ...result } });
          if (!overheard && !early && !allowVoiceCommand(roomCode)) {
            reply({ action: { kind: 'none', reply: 'Too many commands at once. Try again in a moment.' }, source: 'rules', providerUsed: null });
            return;
          }
          const ctx = msg.context && typeof msg.context === 'object' ? msg.context : {};
          // The slide the plan is made for: a plan arriving after the teacher moved on is not run elsewhere.
          const pageId = roomManager.getRoom(roomCode)?.currentPageId;
          const abort = early?.abort || new AbortController();
          const tooLong = () => abort.abort(new DOMException('Took too long', 'TimeoutError'));
          let deadline = setTimeout(tooLong, VOICE_SERVER_DEADLINE_MS);
          const inFlight = voiceInFlight.get(ws) || new Map<string, AbortController>();
          voiceInFlight.set(ws, inFlight);
          inFlight.set(id, abort);
          const planned = early?.promise || planVoiceCommand(roomCode, text, ctx, overheard, overheard && msg.followAlong === true, abort.signal);
          if (!planned) {
            clearTimeout(deadline);
            inFlight.delete(id);
            return;
          }
          const pace = slowPlans.get(abort.signal);
          const giveTime = () => {
            clearTimeout(deadline);
            deadline = setTimeout(tooLong, VOICE_SLOW_EXTRA_MS);
            send(ws, { type: 'live:command_progress', id });
          };
          if (pace?.slow) giveTime();
          else if (pace) pace.tell = giveTime;
          planned
            .then(({ steps, say, source, providerUsed, addressee, offer, looked }) => {
              // Cancelled while the answer was on its way: the teacher already moved on.
              if (abort.signal.aborted) throw abort.signal.reason;
              reply({
                action: steps[0],
                steps: steps.length > 1 ? steps : undefined,
                say,
                source,
                providerUsed,
                addressee,
                offer,
                looked,
                pageId,
                ...(early ? { early: true } : {}),
              });
            })
            .catch((err: unknown) => {
              if (abort.signal.aborted || isAbortError(err)) {
                const cancelled = (abort.signal.reason as { name?: string } | undefined)?.name === 'AbortError';
                if (overheard) return;
                reply(
                  cancelled
                    ? { action: { kind: 'none', reply: 'Cancelled. Nothing was changed.' }, source: 'ai', providerUsed: null, cancelled: true }
                    : { action: { kind: 'none', reply: 'That took too long, so I stopped. Nothing was changed. Try again.' }, source: 'ai', providerUsed: null, error: 'Timed out' }
                );
                return;
              }
              console.warn('[voice] command failed:', err instanceof Error ? err.message : err);
              reply({
                action: {
                  kind: 'none',
                  reply:
                    err instanceof AIUnavailableError || err instanceof AIKeyRejectedError
                      ? err.message
                      : err instanceof GarbledReplyError
                        ? 'I got mixed up on that one. Please say it again.'
                        : 'Lumina could not reach the AI. Try again or use the buttons.',
                },
                source: 'ai',
                providerUsed: null,
                error: err instanceof GarbledReplyError ? 'Garbled answer' : 'AI unavailable',
              });
            })
            .finally(() => {
              if (pace) pace.tell = undefined;
              clearTimeout(deadline);
              inFlight.delete(id);
            });
          break;
        }
        case 'live:ink_snapshot': {
          // A picture of the slide a moment after the teacher stopped writing: read once, kept
          // with the ink it shows, so commands can refer to the handwriting at no extra wait.
          if (!isTeacher || typeof msg.pageId !== 'string' || typeof msg.key !== 'string' || typeof msg.image !== 'string') return;
          if (!/^data:image\/(png|jpeg|webp);base64,/.test(msg.image) || msg.image.length > MAX_INK_IMAGE_CHARS) return;
          const current = roomManager.getRoom(roomCode);
          const page = current?.pages.find((p) => p.id === msg.pageId);
          // Only a picture of the ink as it is now (one already rubbed out or added to is skipped).
          if (!page || inkKey(page.elements) !== msg.key || !msg.key) return;
          void runWithAIContext(roomManager.getAIContext(roomCode), () => readHandwriting(roomCode, page.id, msg.key, msg.image)).then((read) => {
            // The live voice is told at once what it says, not at its next look at the board.
            if (read?.items.length) for (const sock of roomSockets.get(roomCode) || []) realtimeSessions.get(sock)?.contextChanged();
          });
          break;
        }
        case 'rt:start': {
          if (!isTeacher) return;
          startRealtime(ws, roomCode, msg.byName === true);
          break;
        }
        case 'rt:stop': {
          realtimeSessions.get(ws)?.stop('stopped');
          realtimeSessions.delete(ws);
          break;
        }
        case 'rt:audio': {
          if (typeof msg.data !== 'string' || msg.data.length > RT_MAX_AUDIO_B64) return;
          realtimeSessions.get(ws)?.audio(msg.data);
          break;
        }
        case 'rt:audio_end': {
          realtimeSessions.get(ws)?.audioEnd();
          break;
        }
        case 'rt:tool_result': {
          if (typeof msg.callId !== 'string') return;
          realtimeSessions.get(ws)?.toolResult(msg.callId.slice(0, 32), readToolResult(msg.result));
          break;
        }
        case 'rt:context': {
          if (!isTeacher) return;
          realtimeSelection.set(
            ws,
            Array.isArray(msg.selectedIds) ? msg.selectedIds.filter((r): r is string => typeof r === 'string').slice(0, 20).map((r) => r.slice(0, 80)) : []
          );
          realtimeLab.set(ws, readLabVoice(msg.lab));
          realtimeTouched.set(ws, typeof msg.touchedId === 'string' ? msg.touchedId.slice(0, 80) : undefined);
          if (typeof msg.byName === 'boolean') realtimeSessions.get(ws)?.setByName(msg.byName);
          realtimeSessions.get(ws)?.contextChanged();
          break;
        }
        case 'live:command_cancel': {
          // "Cancel" on the card, the teacher's screen giving up, or «Λούμινα, άκυρο»: stop the
          // planning and every AI call it started. id "*" stops all of this teacher's commands.
          if (!isTeacher || typeof msg.id !== 'string') return;
          const inFlight = voiceInFlight.get(ws);
          if (!inFlight) return;
          for (const [cid, ctrl] of inFlight) {
            if (msg.id === '*' || cid === msg.id) ctrl.abort(new DOMException('Cancelled', 'AbortError'));
          }
          break;
        }
        case 'live:command_preview': {
          if (!isTeacher || typeof msg.text !== 'string') return;
          const text = msg.text.trim().slice(0, MAX_VOICE_COMMAND_CHARS);
          if (text.split(/\s+/).length < 2) return;
          const list = voicePreviews.get(ws) || [];
          const key = voicePreviewKey(text);
          const now = Date.now();
          if (list.some((p) => p.key === key && now - p.at < VOICE_PREVIEW_TTL_MS)) return;
          // At most a few plans per second from one teacher; previews never use the command budget twice.
          if (list.length && now - list[list.length - 1].at < 400) return;
          if (!allowVoiceCommand(roomCode)) return;
          const ctx = msg.context && typeof msg.context === 'object' ? msg.context : {};
          const abort = new AbortController();
          const promise = planVoiceCommand(roomCode, text, ctx, false, false, abort.signal);
          if (!promise) return;
          promise.catch(() => undefined); // a preview nobody claims must not crash on failure
          // A preview nobody claims stops its AI calls once it can no longer be reused.
          const entry = { key, at: now, promise, abort };
          setTimeout(() => {
            if ((voicePreviews.get(ws) || []).includes(entry)) abort.abort(new DOMException('Unused preview', 'AbortError'));
          }, VOICE_PREVIEW_TTL_MS + 100);
          const kept = list.filter((p) => now - p.at < VOICE_PREVIEW_TTL_MS).slice(-2);
          for (const p of list) if (!kept.includes(p)) p.abort.abort(new DOMException('Unused preview', 'AbortError'));
          voicePreviews.set(ws, [...kept, entry]);
          break;
        }
        case 'live:quick_test': {
          if (!isTeacher) return;
          if (typeof msg.id !== 'string') return;
          const id = msg.id.slice(0, 64);
          const delivery = msg.delivery === 'devices' ? 'devices' : 'screen';
          const started = Date.now();
          let answered = false;
          const fail = (error: string) => {
            if (answered) return;
            answered = true;
            send(ws, { type: 'live:quick_test_result', result: { id, delivery, latencyMs: Date.now() - started, error } });
          };
          // Whatever happens upstream, the teacher always hears back.
          const deadline = setTimeout(() => {
            console.warn(`[quick-test] ${roomCode} no result after 40s`);
            fail('The quick test took too long. Try again in a moment.');
          }, 40_000);
          if (!allowQuickTest(roomCode)) {
            fail('Too many quick tests at once. Wait a minute and try again.');
            return;
          }
          const current = roomManager.getRoom(roomCode);
          if (!current) return;
          const doc = current.liveNotes?.doc;
          const notes = doc
            ? doc.sections
                .map((sec) => [sec.heading, ...sec.points.map((pt) => `- ${pt}`), ...sec.formulas.map((f) => `- ${f}`)].join('\n'))
                .join('\n\n')
            : '';
          const page = current.pages.find((p) => p.id === current.currentPageId);
          const slideText =
            page && !current.liveNotes?.pageIds.includes(page.id)
              ? page.elements
                  .map((el) => (el.kind === 'text' ? el.text : el.kind === 'math' ? el.latex : el.kind === 'diagram' ? `[diagram] ${drawingWords(el.spec)}` : ''))
                  .filter(Boolean)
                  .join('\n')
                  .slice(0, 2000)
              : '';
          let transcript = current.transcript
            .filter((seg) => seg.speaker === 'teacher')
            .map((seg) => seg.text)
            .join(' ');
          if (transcript.length > 6000) transcript = transcript.slice(-6000);
          console.log(`[quick-test] ${roomCode} start: ${transcript.length} chars said, ${notes.length} chars notes, ${slideText.length} chars slide`);
          runWithAIContext(roomManager.getAIContext(roomCode), () => generateQuickTest({
            transcript,
            notes,
            slideText,
            topic: typeof msg.topic === 'string' ? msg.topic.slice(0, 160) : undefined,
            questionCount: Number(msg.questionCount) || getTeacherPrefs(roomManager.getOwnerUserId(roomCode)).quizLength,
            subject: current.subject,
            roomTitle: current.title,
          }))
            .then((artifact) => {
              if (answered) return;
              console.log(`[quick-test] ${roomCode} ready in ${Date.now() - started}ms: ${artifact.questions.length} questions (${artifact.providerUsed})`);
              artifact.liveOnStudents = delivery === 'devices';
              const updated = roomManager.publishArtifact(roomCode, artifact);
              if (!updated) return fail('The classroom closed.');
              broadcastToRoom(roomCode, {
                type: 'ai:artifact_published',
                artifact,
                activeArtifactId: updated.activeArtifactId,
              });
              answered = true;
              send(ws, {
                type: 'live:quick_test_result',
                result: {
                  id,
                  delivery,
                  artifactId: artifact.id,
                  title: artifact.title,
                  questionCount: artifact.questions.length,
                  providerUsed: artifact.providerUsed,
                  latencyMs: Date.now() - started,
                },
              });
            })
            .catch((err: unknown) => {
              console.warn('[quick-test] failed:', err instanceof Error ? err.message : err);
              fail(aiFailure(err, 'Could not make the quick test.').error);
            })
            .finally(() => clearTimeout(deadline));
          break;
        }
        case 'board:page_delete': {
          if (!isTeacher) return;
          const cards = room.pinnedWidgets.length;
          const pages = roomManager.deletePage(roomCode, msg.pageId);
          if (pages) {
            if (room.pinnedWidgets.length !== cards) broadcastToRoom(roomCode, { type: 'widget:updated', pinnedWidgets: room.pinnedWidgets });
            broadcastToRoom(roomCode, {
              type: 'board:page_sync',
              page: pages.current,
              currentPageId: pages.current.id,
              pages: pages.all,
            });
          }
          break;
        }
        case 'listener:intelligence_update': {
          if (!isTeacher) return;
          const intel = roomManager.updateIntelligence(roomCode, msg.intelligence);
          if (intel) {
            broadcastToRoom(roomCode, {
              type: 'listener:intelligence_updated',
              intelligence: intel,
            });
          }
          break;
        }
        case 'listener:dismiss_blindspot': {
          if (!isTeacher) return;
          const intel = roomManager.dismissBlindSpot(roomCode, msg.blindSpotId);
          if (intel) {
            broadcastToRoom(roomCode, {
              type: 'listener:intelligence_updated',
              intelligence: intel,
            });
          }
          break;
        }
        case 'room:set_language': {
          if (!isTeacher) return;
          const language = normalizeLessonLanguage(msg.language);
          if (!language) return;
          const updated = roomManager.setRoomLanguage(roomCode, language);
          if (updated) broadcastToRoom(roomCode, { type: 'room:language_updated', language: updated });
          break;
        }
        case 'room:set_lesson': {
          if (!isTeacher) return;
          const lesson = sanitizeLessonChapter(msg.lesson);
          if (roomManager.setLesson(roomCode, lesson)) broadcastToRoom(roomCode, { type: 'room:lesson_updated', lesson });
          break;
        }
        case 'room:lock': {
          if (!isTeacher) return;
          const locked = roomManager.setRoomLocked(roomCode, msg.locked);
          if (locked !== undefined) {
            broadcastToRoom(roomCode, { type: 'room:lock_updated', locked });
          }
          break;
        }
        case 'room:admit_student': {
          if (!isTeacher) return;
          const resolved = roomManager.resolveWaitingStudent(
            roomCode,
            msg.clientId,
            msg.admit
          );
          notifyWaitingStudent(roomCode, msg.clientId, msg.admit ? 'admitted' : 'denied');
          if (resolved) {
            broadcastToRoom(roomCode, {
              type: 'room:waiting_updated',
              waitingStudents: resolved.waitingStudents,
            });
            if (msg.admit) {
              broadcastToRoom(roomCode, {
                type: 'presence:update',
                teacherConnected: room.teacherConnected,
                students: room.students,
                chalkHolderClientId: room.chalkHolderClientId,
              });
            }
          }
          break;
        }
        case 'room:codraw_toggle': {
          if (!isTeacher) return;
          const enabled = roomManager.setCoDrawEnabled(roomCode, msg.enabled);
          if (enabled !== undefined) {
            broadcastToRoom(roomCode, { type: 'room:codraw_updated', enabled });
          }
          break;
        }
        case 'room:exam_lock': {
          if (!isTeacher) return;
          const active = roomManager.setExamLock(roomCode, msg.active);
          if (active !== undefined) {
            broadcastToRoom(roomCode, { type: 'room:exam_lock_updated', active });
          }
          break;
        }
        case 'board:cursor': {
          if (!canDraw && !isTeacher) return;
          const senderName = isTeacher
            ? 'Teacher'
            : room.students.find((s) => s.clientId === clientId)?.name || 'Student';
          const color = isTeacher ? '#38BDF8' : getCursorColor(clientId);
          broadcastExceptSender(roomCode, ws, {
            type: 'board:cursor',
            cursor: {
              clientId,
              name: senderName,
              pageId: msg.pageId,
              x: msg.x,
              y: msg.y,
              color,
              updatedAt: Date.now(),
            },
          });
          break;
        }
        case 'source:add': {
          if (!isTeacher) return;
          const sources = roomManager.addImportedSource(roomCode, msg.source);
          if (sources) {
            broadcastToRoom(roomCode, { type: 'source:updated', sources });
          }
          break;
        }
        case 'board:smart_slides_add': {
          if (!isTeacher) return;
          const result = roomManager.addSmartSlides(
            roomCode,
            msg.pages,
            msg.source,
            msg.quizArtifact
          );
          if (result) {
            broadcastToRoom(roomCode, {
              type: 'board:page_sync',
              page: result.currentPage,
              currentPageId: result.room.currentPageId,
              pages: result.room.pages,
            });
            if (msg.source) {
              broadcastToRoom(roomCode, { type: 'source:updated', sources: result.room.sources });
            }
            if (msg.quizArtifact) {
              broadcastToRoom(roomCode, {
                type: 'ai:artifact_published',
                artifact: msg.quizArtifact,
                activeArtifactId: result.room.activeArtifactId,
              });
            }
          }
          break;
        }
        case 'miniboard:assign': {
          if (!isTeacher) return;
          const updatedRoom = roomManager.assignMiniBoard(
            roomCode,
            msg.prompt,
            msg.pageSnapshotUrl
          );
          if (updatedRoom) {
            broadcastToRoom(roomCode, {
              type: 'miniboard:prompt_updated',
              miniBoardPrompt: updatedRoom.miniBoardPrompt,
              miniBoards: updatedRoom.miniBoards,
            });
          }
          break;
        }
        case 'miniboard:clear': {
          if (!isTeacher) return;
          const updatedRoom = roomManager.clearMiniBoard(roomCode);
          if (updatedRoom) {
            broadcastToRoom(roomCode, {
              type: 'miniboard:prompt_updated',
              miniBoardPrompt: updatedRoom.miniBoardPrompt,
              miniBoards: updatedRoom.miniBoards,
            });
          }
          break;
        }
        case 'miniboard:update': {
          const senderName = isTeacher
            ? 'Teacher'
            : room.students.find((s) => s.clientId === clientId)?.name || 'Student';
          const miniBoard = roomManager.updateStudentMiniBoard(roomCode, clientId, senderName, {
            thumbnailDataUrl: msg.thumbnailDataUrl,
            strokes: msg.strokes,
            noteText: msg.noteText,
            submitted: msg.submitted,
          });
          if (miniBoard) {
            broadcastToRoom(roomCode, {
              type: 'miniboard:student_updated',
              miniBoard,
            });
          }
          break;
        }
        case 'miniboard:spotlight': {
          if (!isTeacher) return;
          const page = roomManager.spotlightMiniBoard(
            roomCode,
            msg.studentClientId,
            msg.anonymous
          );
          if (page) {
            broadcastToRoom(roomCode, {
              type: 'board:page_sync',
              page,
              currentPageId: room.currentPageId,
              pages: room.pages,
            });
          }
          break;
        }
        case 'rtc:join': {
          const senderName = isTeacher
            ? 'Teacher'
            : room.students.find((s) => s.clientId === clientId)?.name || 'Student';
          const audioParticipants = roomManager.setAudioParticipant(
            roomCode,
            clientId,
            senderName,
            'join',
            false
          );
          if (audioParticipants) {
            broadcastToRoom(roomCode, { type: 'rtc:participants', audioParticipants });
          }
          break;
        }
        case 'rtc:leave': {
          const audioParticipants = roomManager.setAudioParticipant(
            roomCode,
            clientId,
            '',
            'leave'
          );
          if (audioParticipants) {
            broadcastToRoom(roomCode, { type: 'rtc:participants', audioParticipants });
          }
          break;
        }
        case 'rtc:mute': {
          const senderName = isTeacher
            ? 'Teacher'
            : room.students.find((s) => s.clientId === clientId)?.name || 'Student';
          const audioParticipants = roomManager.setAudioParticipant(
            roomCode,
            clientId,
            senderName,
            'mute',
            msg.muted
          );
          if (audioParticipants) {
            broadcastToRoom(roomCode, { type: 'rtc:participants', audioParticipants });
          }
          break;
        }
        case 'rtc:signal': {
          const senderName = isTeacher
            ? 'Teacher'
            : room.students.find((s) => s.clientId === clientId)?.name || 'Student';
          sendToClientInRoom(roomCode, msg.targetClientId, {
            type: 'rtc:signal',
            fromClientId: clientId,
            fromName: senderName,
            data: msg.data,
          });
          break;
        }
        case 'timer:set': {
          if (!isTeacher) return;
          const classTimer = roomManager.setClassTimer(
            roomCode,
            msg.label,
            msg.durationSeconds,
            msg.autoStart !== false,
            { endsAt: msg.endsAt, remainingSeconds: msg.remainingSeconds }
          );
          if (classTimer !== undefined) {
            broadcastToRoom(roomCode, { type: 'timer:updated', classTimer });
          }
          break;
        }
        case 'score:set':
        case 'score:add': {
          if (!isTeacher) return;
          const scoreboard = msg.type === 'score:set' ? roomManager.setScoreboard(roomCode, msg.teams) : roomManager.addPoints(roomCode, msg.team, msg.points);
          if (scoreboard !== undefined) broadcastToRoom(roomCode, { type: 'score:updated', scoreboard });
          break;
        }
        case 'timer:adjust': {
          if (!isTeacher) return;
          const classTimer = roomManager.adjustClassTimer(roomCode, msg.seconds, msg.exact === true);
          if (classTimer) broadcastToRoom(roomCode, { type: 'timer:updated', classTimer });
          break;
        }
        case 'timer:toggle': {
          if (!isTeacher) return;
          const classTimer = roomManager.toggleClassTimer(roomCode, msg.running);
          if (classTimer !== undefined) {
            broadcastToRoom(roomCode, { type: 'timer:updated', classTimer });
          }
          break;
        }
        case 'timer:clear': {
          if (!isTeacher) return;
          if (roomManager.clearClassTimer(roomCode)) {
            broadcastToRoom(roomCode, { type: 'timer:updated', classTimer: null });
          }
          break;
        }
        case 'plan:make':
        case 'plan:set':
        case 'plan:act': {
          const room = roomManager.getRoom(roomCode);
          if (!isTeacher || !room) return;
          if (msg.type === 'plan:make') {
            if (room.lessonPlan?.run) return;
            void draftPlan(room, { topic: typeof msg.topic === 'string' ? msg.topic.slice(0, 160) : undefined, minutes: typeof msg.minutes === 'number' ? msg.minutes : undefined }).then((plan) => {
              // It may have begun meanwhile.
              if (roomManager.getRoom(roomCode)?.lessonPlan?.run) return;
              roomManager.setLessonPlan(roomCode, plan);
              broadcastToRoom(roomCode, { type: 'plan:updated', plan });
            }).catch((err: unknown) => { console.warn('[lesson] plan:', err instanceof Error ? err.message : err); send(ws, { type: 'room:notice', message: 'Could not make the plan. Try again.' }); });
            break;
          }
          const plan = msg.type === 'plan:act' ? actOnPlan(room.lessonPlan, msg) : room.lessonPlan?.run ? undefined : cleanPlan(msg.plan) ?? undefined;
          if (plan === undefined) return;
          const was = room.lessonPlan?.run?.at;
          roomManager.setLessonPlan(roomCode, plan);
          broadcastToRoom(roomCode, { type: 'plan:updated', plan });
          // Questions of the part before no longer cover the students' board. They stay among the activities.
          if (plan?.ready && plan.run?.at !== was && room.activeArtifactId?.startsWith('lesson-') && roomManager.focusArtifact(roomCode, null)) broadcastToRoom(roomCode, { type: 'ai:artifact_focused', activeArtifactId: null });
          // The board follows the lesson to the slide of the part that begins.
          const slide = plan?.run && plan.run.at !== was ? plan.parts[plan.run.at]?.page : undefined;
          const page = slide && slide !== room.currentPageId ? roomManager.switchPage(roomCode, slide) : undefined;
          if (page) broadcastToRoom(roomCode, { type: 'board:page_sync', page, currentPageId: page.id, pages: room.pages });
          break;
        }
        case 'lesson:open': {
          const room = roomManager.getRoom(roomCode), lesson = lessonById(msg.id);
          if (!isTeacher || !room || !lesson || room.lessonPlan?.run) return;
          const { pages, plan } = openLesson(lesson, crypto.randomUUID(), room.lessonPlan, room.pages);
          const added = roomManager.addSmartSlides(roomCode, pages);
          if (added) broadcastToRoom(roomCode, { type: 'board:page_sync', page: added.currentPage, currentPageId: room.currentPageId, pages: room.pages });
          roomManager.setLessonPlan(roomCode, plan);
          broadcastToRoom(roomCode, { type: 'plan:updated', plan });
          break;
        }
        case 'lesson:quiz': {
          const room = roomManager.getRoom(roomCode), plan = room?.lessonPlan;
          const key = plan?.parts.find((p) => p.id === msg.part)?.ready;
          if (!isTeacher || !room || !plan?.source || !key) return;
          void (async () => {
            const given = room.artifacts.find((a) => a.id === quizIdOf(plan.id, key));
            const quiz = given ?? lessonQuiz(plan, key, await questionGate.given(plan.source!.subjectId));
            if (!quiz) return send(ws, { type: 'room:notice', message: 'The questions of this part are being corrected, so they are not given now.' });
            // Pressed twice, or given again after another quiz: the answers so far stay.
            quiz.liveOnStudents = true;
            const updated = roomManager.publishArtifact(roomCode, quiz);
            if (updated) broadcastToRoom(roomCode, { type: 'ai:artifact_published', artifact: quiz, activeArtifactId: updated.activeArtifactId });
          })().catch((err: unknown) => { console.warn('[lesson] quiz:', err instanceof Error ? err.message : err); send(ws, { type: 'room:notice', message: 'Could not give the questions. Try again.' }); });
          break;
        }
        case 'groups:give': {
          const room = roomManager.getRoom(roomCode);
          if (!isTeacher || !room) return;
          const wanted = Array.isArray(msg.groups) ? (msg.groups as Array<{ work?: { subjectId?: unknown } } | null>).slice(0, 20).map((g) => g?.work?.subjectId) : [];
          void (async () => {
            const allowed = new Map<string, Allowed | null>();
            for (const id of new Set(wanted)) if (typeof id === 'string' && Object.hasOwn(EXAM_BANKS, id)) allowed.set(id, await questionGate.given(id));
            const now = roomManager.getRoom(roomCode);
            const given = now && await giveGroups(now, msg.groups, classExams, undefined, allowed);
            if (!given) return;
            roomManager.setGroups(roomCode, given);
            broadcastToRoom(roomCode, { type: 'groups:updated', groups: given });
          })().catch((err) => console.error('[ws] groups failed:', err instanceof Error ? err.message : err));
          break;
        }
        case 'groups:move': {
          const room = roomManager.getRoom(roomCode);
          const groups = isTeacher && room ? moveStudent(room, String(msg.clientId), Number.isInteger(msg.no) ? msg.no : null) : null;
          if (!groups) return;
          roomManager.setGroups(roomCode, groups);
          broadcastToRoom(roomCode, { type: 'groups:updated', groups });
          break;
        }
        case 'groups:end': {
          if (!isTeacher) return;
          roomManager.setGroups(roomCode, null);
          broadcastToRoom(roomCode, { type: 'groups:updated', groups: null });
          break;
        }
        case 'class:announce': {
          if (!isTeacher) return;
          const text = typeof msg.text === 'string' ? msg.text.replace(/\s+/g, ' ').trim().slice(0, 160) : '';
          if (!text) return;
          broadcastToRoom(roomCode, { type: 'class:announcement', text, at: Date.now() });
          break;
        }
        case 'class:message_student': {
          if (!isTeacher) return;
          const text = typeof msg.text === 'string' ? msg.text.replace(/\s+/g, ' ').trim().slice(0, 160) : '';
          const target = typeof msg.clientId === 'string' ? room.students.find((s) => s.clientId === msg.clientId) : undefined;
          if (!text || !target) return;
          sendToClientInRoom(roomCode, target.clientId, { type: 'class:announcement', text, at: Date.now(), private: true });
          break;
        }
        case 'hand:raise':
        case 'hand:lower':
        case 'hand:restore': {
          if (isTeacher === (msg.type === 'hand:raise')) return;
          const students = msg.type === 'hand:raise' ? roomManager.raiseHand(roomCode, clientId, msg.up) : msg.type === 'hand:lower' ? roomManager.lowerHands(roomCode, msg.clientId ?? null) : roomManager.restoreHands(roomCode, msg.hands);
          if (!students) return;
          broadcastToRoom(roomCode, { type: 'presence:update', teacherConnected: room.teacherConnected, students, chalkHolderClientId: room.chalkHolderClientId });
          if (msg.type === 'hand:lower' && msg.call && msg.clientId) sendToClientInRoom(roomCode, msg.clientId, { type: 'class:announcement', text: room.language === 'en' ? 'Your turn to speak!' : 'Η σειρά σας! Έχετε τον λόγο.', at: Date.now(), private: true });
          break;
        }
        case 'pulse:reset': {
          if (!isTeacher) return;
          const res = roomManager.resetPulses(roomCode);
          if (res) {
            broadcastToRoom(roomCode, {
              type: 'presence:update',
              teacherConnected: room.teacherConnected,
              students: res.students,
              chalkHolderClientId: room.chalkHolderClientId,
            });
          }
          break;
        }
      }
    };

    ws.on('close', () => {
      const rt = realtimeSessions.get(ws);
      realtimeSessions.delete(ws);
      const rtMeta = clientMetaMap.get(ws);
      const rebind = rt && realtimeRebinds.get(rt);
      if (rt?.isOpen && rebind && rtMeta?.role === 'teacher') {
        // Park it: the screen may be back in a moment (it asks again with rt:start).
        const old = parkedRealtime.get(rtMeta.roomCode);
        if (old && old.session !== rt) old.session.stop('disconnected');
        const timer = setTimeout(() => {
          if (parkedRealtime.get(rtMeta.roomCode)?.session === rt) parkedRealtime.delete(rtMeta.roomCode);
          rt.stop('disconnected');
        }, REALTIME_RECOVER_MS);
        timer.unref?.();
        parkedRealtime.set(rtMeta.roomCode, { session: rt, rebind, timer });
      } else rt?.stop('disconnected');
      voicePreviews.get(ws)?.forEach((p) => p.abort.abort(new DOMException('Disconnected', 'AbortError')));
      voicePreviews.delete(ws);
      voiceInFlight.get(ws)?.forEach((c) => c.abort(new DOMException('Disconnected', 'AbortError')));
      voiceInFlight.delete(ws);
      clearTimeout(spare);
      left();
      cleanupWaitingSocket(ws);
      const meta = clientMetaMap.get(ws);
      if (!meta) return;
      clientMetaMap.delete(ws);

      const set = roomSockets.get(meta.roomCode);
      set?.delete(ws);

      const room = roomManager.getRoom(meta.roomCode);
      if (!room) return;

      if (meta.role === 'teacher') {
        const anotherTeacher = Array.from(set || []).some(
          (sock) => clientMetaMap.get(sock)?.role === 'teacher'
        );
        if (!anotherTeacher) {
          roomManager.setTeacherConnected(meta.roomCode, false);
          roomManager.setAudioParticipant(meta.roomCode, meta.clientId, '', 'leave');
        }
      } else {
        const anotherSameStudent = Array.from(set || []).some(
          (sock) => clientMetaMap.get(sock)?.clientId === meta.clientId
        );
        if (!anotherSameStudent) {
          roomManager.markStudentOffline(meta.roomCode, meta.clientId);
          roomManager.setAudioParticipant(meta.roomCode, meta.clientId, '', 'leave');
        }
      }

      broadcastToRoom(meta.roomCode, {
        type: 'rtc:participants',
        audioParticipants: room.audioParticipants,
      });
      broadcastToRoom(meta.roomCode, {
        type: 'presence:update',
        teacherConnected: room.teacherConnected,
        students: room.students,
        chalkHolderClientId: room.chalkHolderClientId,
      });
    });
  });

  const waitingByKey = new Map<string, Set<WebSocket>>();
  const waitingMeta = new Map<WebSocket, { roomCode: string; clientId: string; name: string }>();

  function getCursorColor(clientId: string): string {
    const palette = ['#10B981', '#F59E0B', '#EC4899', '#8B5CF6', '#06B6D4', '#EF4444'];
    let hash = 0;
    for (let i = 0; i < clientId.length; i += 1) {
      hash = (hash * 31 + clientId.charCodeAt(i)) >>> 0;
    }
    return palette[hash % palette.length];
  }

  function trackWaitingSocket(ws: WebSocket, roomCode: string, clientId: string, name: string) {
    const key = `${roomCode}:${clientId}`;
    if (!waitingByKey.has(key)) waitingByKey.set(key, new Set());
    waitingByKey.get(key)!.add(ws);
    waitingMeta.set(ws, { roomCode, clientId, name });
  }

  function cleanupWaitingSocket(ws: WebSocket) {
    const info = waitingMeta.get(ws);
    if (!info) return;
    waitingMeta.delete(ws);
    const key = `${info.roomCode}:${info.clientId}`;
    const bucket = waitingByKey.get(key);
    bucket?.delete(ws);
    if (bucket && bucket.size === 0) {
      waitingByKey.delete(key);
    }
  }

  function notifyWaitingStudent(
    roomCode: string,
    clientId: string,
    status: 'admitted' | 'denied'
  ) {
    const key = `${roomCode}:${clientId}`;
    const bucket = waitingByKey.get(key);
    if (!bucket) return;
    for (const sock of bucket) {
      if (sock.readyState === WebSocket.OPEN) {
        send(sock, { type: 'room:waiting_status', status });
      }
    }
    if (status === 'denied') {
      waitingByKey.delete(key);
    }
  }

  function broadcastExceptSender(roomCode: string, sender: WebSocket, payload: ServerWSMessage) {
    noteAckEffect();
    const set = roomSockets.get(roomCode);
    if (!set) return;
    const raw = JSON.stringify(payload);
    for (const client of set) {
      if (client !== sender && client.readyState === WebSocket.OPEN) {
        client.send(raw);
      }
    }
  }

  function sendToClientInRoom(roomCode: string, targetClientId: string, payload: ServerWSMessage) {
    noteAckEffect();
    const set = roomSockets.get(roomCode);
    if (!set) return;
    const raw = JSON.stringify(payload);
    for (const sock of set) {
      const m = clientMetaMap.get(sock);
      if (m?.clientId === targetClientId && sock.readyState === WebSocket.OPEN) {
        sock.send(raw);
      }
    }
  }

  return {
    wss,
    inUse: (code) => Boolean(roomSockets.get(code)?.size || parkedRealtime.has(code) || [...waitingMeta.values()].some((w) => w.roomCode === code)),
    sendAway: (code) => {
      const parked = parkedRealtime.get(code);
      if (parked) clearTimeout(parked.timer);
      parked?.session.stop('disconnected');
      parkedRealtime.delete(code);
      const waiting = [...waitingMeta].filter(([, w]) => w.roomCode === code).map(([ws]) => ws);
      for (const ws of [...(roomSockets.get(code) ?? []), ...waiting]) {
        realtimeSessions.get(ws)?.stop('disconnected');
        realtimeSessions.delete(ws);
        // Nothing they still say, nor their leaving, changes the classroom here.
        ws.removeAllListeners('message');
        clientMetaMap.delete(ws);
        cleanupWaitingSocket(ws);
        ws.close(1012, 'Server restarting');
      }
      roomSockets.delete(code);
      boardRevisions.delete(code);
    },
  };
}
