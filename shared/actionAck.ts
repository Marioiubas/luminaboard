/**
 * Phase 18: action-specific acknowledgements. While Lumina runs a step, every change the teacher's
 * screen sends for it carries an ack id; the server answers each one with what actually happened
 * (applied, refused, or nothing changed), so a step is only "done" once the server confirms it.
 */
export type ActionAckResult = { ok: boolean; applied: boolean; error?: string };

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
