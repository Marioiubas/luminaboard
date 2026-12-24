/** Comes with the answer to a write. `receipt` is there while the safe copy is not. */
export interface Saved { safe: boolean; receipt?: string }
export type SavedState = 'safe' | 'waiting' | 'unknown';
