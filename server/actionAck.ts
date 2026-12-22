import { AsyncLocalStorage } from 'node:async_hooks';
import { ACK_GRACE_MS, type ActionAckResult } from '../shared/actionAck';

/**
 * Tracks what one tagged message caused. Every room update the server sends while handling it
 * (also later, from async work it started) counts as an effect; a room:error back to the sender
 * means it was refused. The answer goes out once, as soon as it is known.
 */
interface AckTrack {
  effects: number;
  /** What the message changed: element and slide ids, or the kind of class state. */
  affected: Set<string>;
  error?: string;
  answered: boolean;
  /** The handler has returned; effects from now on come from async work it started. */
  returned?: boolean;
  answer: (r: ActionAckResult) => void;
}

/** The change reached the class but not the database. */
export const NOT_SAVED = 'not_saved';

const scope = new AsyncLocalStorage<AckTrack>();

/** Called by every room-visible send. `error` marks a refusal sent back to the sender. */
export function noteAckEffect(error?: string, affected?: string[]): void {
  const t = scope.getStore();
  if (!t) return;
  if (affected) for (const a of affected) if (t.affected.size < 20) t.affected.add(a);
  if (error) {
    if (!t.error) t.error = error;
    if (!t.answered) {
      t.answered = true;
      t.answer({ ok: false, applied: false, error });
    }
    return;
  }
  t.effects++;
  // A late effect (after the handler returned) answers right away.
  if (t.answered) return;
  if (t.returned) {
    t.answered = true;
    t.answer(withAffected({ ok: true, applied: true }, t));
  }
}

/**
 * Runs a message handler and answers with what it did. A broadcast proves only that the class was
 * told: with `saved`, "applied" goes out once the change is also written to the database, and a
 * change that could not be written is reported as not saved.
 */
export function runWithAck(send: (r: ActionAckResult) => void, handler: () => void, graceMs = ACK_GRACE_MS, saved?: () => Promise<boolean>): void {
  const answer = (r: ActionAckResult) => {
    if (!saved || !r.ok || !r.applied) return send(r);
    void saved().then(
      (ok) => send(ok ? r : { ...r, ok: false, error: NOT_SAVED }),
      () => send({ ...r, ok: false, error: NOT_SAVED })
    );
  };
  const track: AckTrack = { effects: 0, affected: new Set(), answered: false, answer };
  try {
    scope.run(track, handler);
  } catch (err) {
    if (!track.answered) {
      track.answered = true;
      answer({ ok: false, applied: false, error: err instanceof Error ? err.message : 'error' });
    }
    throw err;
  }
  track.returned = true;
  if (track.answered) return;
  if (track.effects > 0) {
    track.answered = true;
    answer(withAffected({ ok: true, applied: true }, track));
    return;
  }
  // Nothing yet: give async work a moment, then say honestly that nothing changed.
  const timer = setTimeout(() => {
    if (track.answered) return;
    track.answered = true;
    answer({ ok: true, applied: false });
  }, graceMs);
  timer.unref?.();
}

function withAffected(r: ActionAckResult, t: AckTrack): ActionAckResult {
  return t.affected.size ? { ...r, affected: [...t.affected] } : r;
}

/**
 * Phase 20: what a room update changed, for the receipt. Elements and slides by id; any other
 * class state by its kind (poll, timer, …), so the screen can tell its own step's effects apart.
 */
export function affectedBy(msg: { type: string } & Record<string, unknown>): string[] {
  const el = msg.element as { id?: string } | undefined;
  const stroke = msg.stroke as { id?: string } | undefined;
  const page = msg.page as { id?: string } | undefined;
  switch (msg.type) {
    case 'board:element_add':
      return el?.id ? [`element:${el.id}`] : [];
    case 'board:stroke_end':
      return stroke?.id ? [`element:${stroke.id}`] : [];
    case 'board:page_upsert':
    case 'board:page_sync':
      return page?.id ? [`page:${page.id}`] : [];
    case 'room:state':
      return ['room'];
    default: {
      const kind = msg.type.split(':')[0];
      return kind && kind !== 'action' ? [kind] : [];
    }
  }
}
