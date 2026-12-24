/** Follows a write until its safe copy is there, see `server/receipts.ts`. The user hears of it only when something is wrong. */
import { useSyncExternalStore } from 'react';
import type { Saved, SavedState } from '@shared/saved';

const pause = (ms: number) => new Promise<void>((go) => { window.setTimeout(go, ms); });

/** Asks until it is known. The server holds each question for a few seconds, so this is not a stream of requests. */
export async function settled(receipt: string, onLate?: () => void): Promise<'safe' | 'unknown'> {
  for (let n = 0; ; n++) {
    let state: SavedState | null = null;
    try {
      const res = await fetch(`/api/saved/${encodeURIComponent(receipt)}`, { credentials: 'include' });
      if (res.ok) state = ((await res.json()) as { state: SavedState }).state;
    } catch { /* no connection, or a server that is just starting */ }
    if (state === 'safe' || state === 'unknown') return state;
    if (state || n) onLate?.();
    await pause(state ? 500 : Math.min(15_000, 1000 * 2 ** n) * (0.5 + Math.random()));
  }
}

/** late: keep the page open. check: nobody knows whether the last changes were kept. */
export type SavedShown = 'late' | 'check' | null;
let shown: SavedShown = null;
const watching = new Set<() => void>();
/** Closing the page now could lose what was written. */
const hold = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
export function showSaved(next: SavedShown): void {
  if (next === shown) return;
  shown = next;
  if (next === 'late') window.addEventListener('beforeunload', hold);
  else window.removeEventListener('beforeunload', hold);
  watching.forEach((f) => f());
}
const watch = (f: () => void) => { watching.add(f); return () => { watching.delete(f); }; };
export const useSaved = (): SavedShown => useSyncExternalStore(watch, () => shown);

/** Receipts asked for now, and whether something was written since the question left. */
const open = new Map<string, boolean>();
/** With the answer to any write of a teacher. */
export function follow(answer: Partial<Saved> | null | undefined): void {
  if (answer?.safe !== false || !answer.receipt) return;
  const { receipt } = answer;
  if (open.has(receipt)) return void open.set(receipt, true);
  void (async () => {
    let end: 'safe' | 'unknown';
    do {
      open.set(receipt, false);
      end = await settled(receipt, () => { if (shown !== 'check') showSaved('late'); });
    } while (end === 'safe' && open.get(receipt));
    open.delete(receipt);
    if (end === 'unknown') showSaved('check');
    else if (!open.size && shown === 'late') showSaved(null);
  })();
}
