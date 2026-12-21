import { AsyncLocalStorage } from 'node:async_hooks';

/**
 * The abort signal of the work in progress (one voice command, say). Every AI call made while it
 * runs, however deep (the planner, a look-up round, a hint or summary engine), picks it up, so
 * cancelling the command or reaching its deadline stops all of them, not just the first.
 */
const scope = new AsyncLocalStorage<AbortSignal>();

export function withAbortSignal<T>(signal: AbortSignal, run: () => Promise<T>): Promise<T> {
  return scope.run(signal, run);
}

export function currentAbortSignal(): AbortSignal | undefined {
  return scope.getStore();
}

/** One signal from any of these: an explicit one, the current scope, and a timeout. */
export function combineSignals(...parts: Array<AbortSignal | number | undefined>): AbortSignal | undefined {
  const signals = parts
    .map((p) => (typeof p === 'number' ? (p > 0 ? AbortSignal.timeout(p) : undefined) : p))
    .filter((s): s is AbortSignal => Boolean(s));
  if (!signals.length) return undefined;
  return signals.length === 1 ? signals[0] : AbortSignal.any(signals);
}

/** True when an error is an abort (cancelled or timed out) rather than a provider failure. */
export function isAbortError(err: unknown): boolean {
  const name = err && typeof err === 'object' ? (err as { name?: string }).name : '';
  return name === 'AbortError' || name === 'TimeoutError';
}
