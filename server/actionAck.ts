import { AsyncLocalStorage } from 'node:async_hooks';
import { ACK_GRACE_MS, type ActionAckResult } from '../shared/actionAck';

/**
 * Tracks what one tagged message caused. Every room update the server sends while handling it
 * (also later, from async work it started) counts as an effect; a room:error back to the sender
 * means it was refused. The answer goes out once, as soon as it is known.
 */
interface AckTrack {
  effects: number;
  error?: string;
  answered: boolean;
  /** The handler has returned; effects from now on come from async work it started. */
  returned?: boolean;
  answer: (r: ActionAckResult) => void;
}

const scope = new AsyncLocalStorage<AckTrack>();

/** Called by every room-visible send. `error` marks a refusal sent back to the sender. */
export function noteAckEffect(error?: string): void {
  const t = scope.getStore();
  if (!t) return;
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
    t.answer({ ok: true, applied: true });
  }
}

/** Runs a message handler and answers with what it did. */
export function runWithAck(answer: (r: ActionAckResult) => void, handler: () => void, graceMs = ACK_GRACE_MS): void {
  const track: AckTrack = { effects: 0, answered: false, answer };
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
    answer({ ok: true, applied: true });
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
