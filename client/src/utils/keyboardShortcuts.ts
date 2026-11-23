export const TOUR_STORAGE_PREFIX = 'luminaboard:tour-seen:';

export function isTypingTarget(target: EventTarget | null): boolean {
  if (!target || !(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('[contenteditable="true"]'));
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
