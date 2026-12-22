import { lazy, type ComponentType } from 'react';

const RELOADED_KEY = 'lumina.chunk-reload';

/**
 * React.lazy for whole screens. After a deploy, a tab opened before it asks for files that no
 * longer exist; one reload gets the new version. If that doesn't help either (offline), the error
 * goes on to the error boundary, which offers a reload button.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyScreen<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) {
  return lazy(async () => {
    try {
      const mod = await load();
      try {
        sessionStorage.removeItem(RELOADED_KEY);
      } catch {
        // storage unavailable
      }
      return mod;
    } catch (err) {
      let reload = false;
      try {
        reload = !sessionStorage.getItem(RELOADED_KEY);
        if (reload) sessionStorage.setItem(RELOADED_KEY, '1');
      } catch {
        // Without storage we can't tell a second failure from the first: don't risk a reload loop.
      }
      if (!reload) throw err;
      window.location.reload();
      return new Promise<{ default: T }>(() => {});
    }
  });
}
