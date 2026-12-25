/** What can go wrong between us and an AI provider, and what a person is told about it. */

/** The provider refused the key or the account: trying again does not help, somebody has to act. The message is for people. */
export class AIKeyRejectedError extends Error {}

/** What the provider wrote about a failure. For the log only: English, technical, sometimes with details of the account. */
export class AIProviderError extends Error {
  constructor(message: string, readonly status = 0) {
    super(message);
    this.name = 'AIProviderError';
  }
}

/** Whether the same request may well be answered a moment later: a lost connection, or trouble on their side. */
export const passing = (err: unknown): boolean => err instanceof AIProviderError && (err.status === LOST || (err.status >= 500 && err.status !== 501));

/** No whole answer came: the connection failed, was cut, or something else than the provider replied. */
const LOST = 599;
const why = (err: unknown): string => {
  const cause = (err as { cause?: { code?: string; message?: string } }).cause;
  return cause?.code || cause?.message || (err instanceof Error ? err.message : String(err));
};

/** Asks a provider for JSON. What goes wrong on the way is an AIProviderError too; a cancelled request stays cancelled. */
export async function askProvider<T>(url: string, init: RequestInit): Promise<{ status: number; ok: boolean; data: T }> {
  let status = LOST;
  try {
    const res = await fetch(url, init);
    const text = await res.text();
    if (!res.ok) status = res.status;
    let data: unknown;
    try { data = JSON.parse(text); } catch { if (res.ok) throw new AIProviderError('cut, or not JSON'); }
    return { status: res.status, ok: res.ok, data: (data && typeof data === 'object' ? data : {}) as T };
  } catch (err) {
    if (init.signal?.aborted) throw err;
    throw new AIProviderError(`No answer from ${new URL(url).host}: ${why(err)}`, status);
  }
}

/** A refused request, as the right one of the two. */
export function refused(status: number, message: string, ofSite: boolean): Error {
  if (status === 401 || /api.key not valid|invalid.*api.key/i.test(message)) {
    return new AIKeyRejectedError(ofSite ? 'The AI key of this site is not accepted, so Lumina can’t answer. Tell the person who runs the site.' : 'Your AI key is not accepted. Check it in the AI settings.');
  }
  if (status === 402 || /credit balance is too low/i.test(message)) {
    return new AIKeyRejectedError(ofSite ? 'The AI account of this site has run out of credit, so Lumina can’t answer. Tell the person who runs the site.' : 'Your AI account has run out of credit, so Lumina can’t answer.');
  }
  return new AIProviderError(message, status);
}

/** The AI answered, but with nothing that can be shown. The message is for people. */
export class NothingUsable extends Error {}
