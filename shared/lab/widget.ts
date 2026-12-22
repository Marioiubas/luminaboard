import { BOARD_HEIGHT, BOARD_WIDTH, type PinnedWidget, type SyncedState } from '../types';
import { labById } from './catalog';

/** Size of an experiment on the board, in board pixels. */
export const LAB_SIZE = { width: 1040, height: 660 };

export const labIdOf = (kind: string | undefined): string | null => (kind?.startsWith('lab:') ? kind.slice(4) : null);

/** An experiment placed on a slide. Each has its own `artifactId`, so two of the same kind keep their own settings. */
export function labWidget(labId: string, pageId: string, others = 0): PinnedWidget {
  const rnd = Math.random().toString(36).slice(2, 9);
  const shift = (others % 4) * 36;
  return {
    id: `wid-${rnd}`,
    pageId,
    artifactId: `lab:${labId}:${rnd}`,
    widgetKind: `lab:${labId}`,
    x: Math.max(24, BOARD_WIDTH - LAB_SIZE.width - 48 - shift),
    y: Math.min(BOARD_HEIGHT - LAB_SIZE.height - 24, 84 + shift),
    ...LAB_SIZE,
  };
}

export const isLab = (id: unknown): id is string => typeof id === 'string' && Boolean(labById(id));

/**
 * Settings sent by a browser, before they are kept with the lesson and passed on to the class.
 * Null when they are not a small flat set of numbers, yes/no values and short texts.
 */
export function sanitizeSyncState(raw: unknown): SyncedState | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const entries = Object.entries(raw as Record<string, unknown>);
  if (entries.length > 80) return null;
  const out: SyncedState = {};
  let chars = 0;
  for (const [k, v] of entries) {
    if (k.length > 80 || k === '__proto__') return null;
    if (typeof v === 'number') {
      if (Number.isFinite(v)) out[k] = v;
    } else if (typeof v === 'boolean') out[k] = v;
    else if (typeof v === 'string') {
      chars += v.length;
      if (chars > 8000) return null;
      out[k] = v;
    }
  }
  return out;
}
