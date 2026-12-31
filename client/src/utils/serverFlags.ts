import { useEffect, useState } from 'react';
import type { SystemReadinessStatus } from '@shared/types';

let cached: Promise<{ demoContent: boolean }> | null = null;

/** Server settings the UI adapts to. Fetched once per page load. */
function loadServerFlags(): Promise<{ demoContent: boolean }> {
  if (!cached) {
    cached = fetch('/api/health', { credentials: 'include' })
      .then((r) => (r.ok ? (r.json() as Promise<SystemReadinessStatus>) : null))
      .then((s) => ({ demoContent: Boolean(s?.ai?.demoContent) }))
      .catch(() => ({ demoContent: false }));
  }
  return cached;
}

/** Settles when the server has answered for the first time on this page (or could not be reached). */
export const serverAnswered = (): Promise<unknown> => loadServerFlags();

/**
 * Whether sample content (demo lecture clip, the offline demo engine) may be offered: in a
 * "Try a demo" classroom, or when the server runs in development. Never in a real production lesson.
 */
export function useDemoAllowed(roomIsDemo?: boolean): boolean {
  const [serverAllows, setServerAllows] = useState(false);
  useEffect(() => {
    let alive = true;
    void loadServerFlags().then((f) => {
      if (alive) setServerAllows(f.demoContent);
    });
    return () => {
      alive = false;
    };
  }, []);
  return Boolean(roomIsDemo) || serverAllows;
}
