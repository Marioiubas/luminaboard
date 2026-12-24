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
