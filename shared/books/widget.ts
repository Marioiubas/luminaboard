import { BOARD_HEIGHT, type PinnedWidget } from '../types';

/** A page of the school book on the board: `book:<key>`, where the key names a place in the official catalogue (see find.ts). */
export const BOOK_SIZE = { width: 740, height: 800 };
export const bookKeyOf = (kind: string | undefined): string | null => (kind?.startsWith('book:') ? kind.slice(5) : null);

export function bookWidget(key: string, pageId: string, at?: { x: number; y: number; width?: number; height?: number }): PinnedWidget {
  const rnd = Math.random().toString(36).slice(2, 9);
  return { id: `wid-${rnd}`, pageId, artifactId: `book:${rnd}`, widgetKind: `book:${key}`, ...BOOK_SIZE, x: 1600 - BOOK_SIZE.width - 24, y: Math.round((BOARD_HEIGHT - BOOK_SIZE.height) / 2), ...at };
}
