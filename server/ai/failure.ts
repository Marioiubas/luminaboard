/** One place that decides what a person reads when the AI fails. The details go to the log. */
import type { Response } from 'express';
import { AIBudgetExceededError, AIUnavailableError } from '../aiContext';
import { AIKeyRejectedError, AIProviderError, NothingUsable } from './errors';
import { CannotUse } from '../requestErrors';
import { GarbledReplyError } from './jsonHelper';

export const NO_ANSWER = 'Lumina didn’t answer. Try again in a while.';

/** Never written for people: programming errors, a broken connection, the database. */
const technical = (err: Error): boolean => err.name !== 'Error' || 'code' in err || 'cause' in err;

export function aiFailure(err: unknown, fallback = NO_ANSWER): { status: number; error: string } {
  if (err instanceof CannotUse) return { status: 400, error: err.message };
  if (err instanceof AIBudgetExceededError) return { status: 429, error: err.message };
  if (err instanceof AIUnavailableError || err instanceof AIKeyRejectedError) return { status: 503, error: err.message };
  if (err instanceof AIProviderError) return err.status === 429 || err.status === 529 ? { status: 503, error: 'Lumina has too much work right now. Try again in a minute.' } : { status: 502, error: NO_ANSWER };
  if (err instanceof NothingUsable) return { status: 502, error: err.message };
  if (err instanceof GarbledReplyError) return { status: 502, error: NO_ANSWER };
  if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) return { status: 504, error: 'That took too long, so I stopped. Nothing was changed. Try again.' };
  // Our own words, such as "Teach for a bit, then ask for a quick test."
  if (err instanceof Error && err.message && !technical(err)) return { status: 500, error: err.message };
  return { status: 500, error: fallback };
}

export function failAI(res: Response, what: string, err: unknown, fallback?: string): void {
  const { status, error } = aiFailure(err, fallback);
  console.warn(`[ai] ${what} failed (${status}):`, err instanceof Error ? err.message : err);
  if (!res.headersSent) res.status(status).json({ error });
}
