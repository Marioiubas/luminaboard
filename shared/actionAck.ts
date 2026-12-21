/**
 * Phase 18: action-specific acknowledgements. While Lumina runs a step, every change the teacher's
 * screen sends for it carries an ack id; the server answers each one with what actually happened
 * (applied, refused, or nothing changed), so a step is only "done" once the server confirms it.
 */
export type ActionAckResult = { ok: boolean; applied: boolean; error?: string; affected?: string[] };

/**
 * Phase 20: the server's receipt for one change. It names the operation (the Lumina step) that
 * sent it, the board revision after it, and what it touched, so a step is proven by its own
 * changes only, never by a manual edit the teacher made meanwhile.
 */
export type ActionReceipt = ActionAckResult & { ackId: string; operationId?: string; revision?: number };

/** Board messages that do not change the board (no new revision). */
const NO_REVISION = new Set(['board:cursor', 'board:laser', 'board:stroke_start', 'board:stroke_point']);
export function changesBoard(type: string): boolean {
  return type.startsWith('board:') && !NO_REVISION.has(type);
}

/** Messages that never get an ack: live drawing, pointers, speech and Lumina's own traffic. */
const UNTRACKED = new Set<string>([
  'board:cursor',
  'board:laser',
  'board:stroke_start',
  'board:stroke_point',
  'room:join',
  'screen:frame',
  'screen:status',
  'live:command',
  'live:command_cancel',
  'live:command_preview',
  'live:ink_snapshot',
  // A quick test is written by the AI and arrives seconds later; its card reports the outcome.
  'live:quick_test',
]);

export function isTrackedAction(type: string): boolean {
  if (UNTRACKED.has(type)) return false;
  return !type.startsWith('listener:') && !type.startsWith('rtc:') && !type.startsWith('rt:');
}

/** How long the server waits for a late effect (an async handler) before saying nothing changed. */
export const ACK_GRACE_MS = 1500;
/** How long the screen waits for the server's answer before calling the step unconfirmed. */
export const ACK_WAIT_MS = 4000;

/**
 * What a step's acks mean. None sent: nothing to prove (null). Any refusal or missing answer:
 * failed. All answered but none changed anything: no change. Otherwise applied.
 */
export function summarizeAcks(results: Array<ActionAckResult | undefined>): null | { status: 'applied' | 'unchanged' | 'failed'; error?: string } {
  if (!results.length) return null;
  const missing = results.some((r) => !r);
  const refused = results.find((r) => r && !r.ok);
  if (refused) return { status: 'failed', error: refused.error || 'refused' };
  if (missing) return { status: 'failed', error: 'no confirmation' };
  if (results.some((r) => r!.applied)) return { status: 'applied' };
  return { status: 'unchanged' };
}

/** Phase 21: room updates that can change what Lumina sees in her summary (not pointers, audio or chatter). */
const NOT_PERCEIVED = new Set(['board:cursor', 'board:laser', 'board:stroke_start', 'board:stroke_point', 'action:ack', 'room:error']);
export function perceivedChange(type: string): boolean {
  if (NOT_PERCEIVED.has(type)) return false;
  return !type.startsWith('rt:') && !type.startsWith('rtc:') && !type.startsWith('listener:') && !type.startsWith('screen:') && !type.startsWith('live:');
}
