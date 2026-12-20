/**
 * Sends browser errors to the server log (Render), so problems teachers hit are visible without
 * them having to report it. At most a handful per page load, never personal data beyond the page URL.
 */
let sent = 0;
const MAX_REPORTS = 8;
const seen = new Set<string>();

export function reportClientError(source: string, message: string, stack?: string): void {
  if (sent >= MAX_REPORTS || !message) return;
  const key = `${source}:${message}`;
  if (seen.has(key)) return;
  seen.add(key);
  sent += 1;
  try {
    void fetch('/api/client-errors', {
      method: 'POST',
      credentials: 'include',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source,
        message: message.slice(0, 300),
        stack: stack?.slice(0, 600),
        url: window.location.pathname,
      }),
    }).catch(() => undefined);
  } catch {
    // Reporting must never break the page.
  }
}

export function installErrorReporting(): void {
  window.addEventListener('error', (ev) => {
    // Script errors from other origins carry no detail; skip them.
    if (!ev.message || ev.message === 'Script error.') return;
    reportClientError('window', ev.message, ev.error instanceof Error ? ev.error.stack : undefined);
  });
  window.addEventListener('unhandledrejection', (ev) => {
    const reason = ev.reason;
    const message = reason instanceof Error ? reason.message : typeof reason === 'string' ? reason : '';
    // Network hiccups are expected and handled where they happen.
    if (!message || /Failed to fetch|NetworkError|Load failed|AbortError|aborted/i.test(message)) return;
    reportClientError('promise', message, reason instanceof Error ? reason.stack : undefined);
  });
}
