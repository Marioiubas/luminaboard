export const TOUR_STORAGE_PREFIX = 'luminaboard:tour-seen:';

export function isTypingTarget(target: EventTarget | null): boolean {
  if (!target || !(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('[contenteditable="true"]'));
}

/**
 * The letter of a shortcut, whatever language the keyboard is set to: with Greek on, Ctrl+Z comes as «ζ» and P as «π».
 * Other keys come as they are.
 */
export function shortcutKey(ev: { key: string; code: string }): string {
  const key = ev.key.toLowerCase();
  const letter = /^Key([A-Z])$/.exec(ev.code);
  return letter && /^\p{L}$/u.test(key) && !/^[a-z]$/.test(key) ? letter[1].toLowerCase() : key;
}

export function hasSeenTour(context: string): boolean {
  try {
    return localStorage.getItem(`${TOUR_STORAGE_PREFIX}${context}`) === '1';
  } catch {
    return false;
  }
}

export function markTourSeen(context: string): void {
  try {
    localStorage.setItem(`${TOUR_STORAGE_PREFIX}${context}`, '1');
  } catch {
    // ignore storage quota errors
  }
}
