import { t } from '../i18n';

/**
 * What a person reads after a failure: our own words when there are some, otherwise the words of the
 * screen. Never those of the browser ("Failed to fetch", "Unexpected token '<'"), which are English and technical.
 */
export function said(err: unknown, fallback: string): string {
  if (err instanceof TypeError && /fetch|network|load failed/i.test(err.message)) return t('No connection to the server. Try again.');
  const technical = [TypeError, SyntaxError, RangeError, ReferenceError, DOMException].some((x) => err instanceof x);
  return err instanceof Error && !technical && !/Exception$/.test(err.name) && err.message ? err.message : fallback;
}

/** Trouble on the way or a busy server, not an answer: it may well pass if we try again. */
export const passing = (status: number): boolean => status === 0 || status === 429 || status >= 500;

/** For a reply that is not ok. "Not found", or "check your password", is said only when the server said no. */
export const notOk = (status: number, refused: string): string => (passing(status) ? t('The server can’t answer right now. Try again in a minute.') : refused);
