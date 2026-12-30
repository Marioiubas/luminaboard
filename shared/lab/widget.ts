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

/** Where an experiment fits beside what is written on the slide, at its own size. Null: no room, it goes to the next slide. */
export function labSpot(taken: Array<{ x: number; y: number; w: number; h: number }>): { x: number; y: number } | null {
  const { width: w, height: h } = LAB_SIZE;
  const free = (x: number, y: number) => !taken.some((o) => o.x < x + w && x < o.x + o.w && o.y < y + h && y < o.y + o.h);
  for (const x of [BOARD_WIDTH - w - 48, BOARD_WIDTH - w - 16, 48, 16]) for (const y of [84, BOARD_HEIGHT - h - 16, 120, 48, 16]) if (free(x, y)) return { x, y };
  return null;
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

/** Settings the tool bar keeps next to the experiment's own: `_ask`, `_hide`, `_rate`, `_rows`,
 * the exercise that is on (`_ex`) with whether its solution is shown (`_how`), and how the teacher
 * arranged it, with the target the class is after (`_goal`, see explore.ts), the axes of its graph (`_axes`) (`_name`, `_bare`, `_less`, `_free`: see look.ts). */
export const splitLabState = (state: SyncedState | undefined): { own: SyncedState; bench: SyncedState } => {
  const own: SyncedState = {}, bench: SyncedState = {};
  for (const [k, v] of Object.entries(state ?? {})) (k.startsWith('_') ? bench : own)[k] = v;
  return { own, bench };
};

const MAX_LINK = 6000;

/** An experiment's settings as part of its address. Null when they are too long for one. */
export function writeLabLink(state: SyncedState): string | null {
  const { own, bench } = splitLabState(state);
  const keep = { ...own, ...(bench._ask ? { _ask: bench._ask } : {}), ...(bench._hide ? { _hide: true } : {}), ...(bench._ex ? { _ex: bench._ex } : {}), ...(bench._name ? { _name: bench._name } : {}), ...(bench._less ? { _less: bench._less } : {}), ...(bench._bare ? { _bare: true } : {}) };
  if ('playing' in keep) keep.playing = false;
  const bytes = new TextEncoder().encode(JSON.stringify(keep));
  let raw = '';
  for (const b of bytes) raw += String.fromCharCode(b);
  const text = btoa(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return text.length > MAX_LINK ? null : text;
}

/** The same settings from an address somebody opened. Anything odd is ignored. */
export function readLabLink(text: string | null | undefined): SyncedState | undefined {
  if (!text || text.length > MAX_LINK) return undefined;
  try {
    const raw = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
    const state = sanitizeSyncState(JSON.parse(new TextDecoder().decode(Uint8Array.from(raw, (c) => c.charCodeAt(0)))));
    if (state && typeof state._ask === 'string') state._ask = state._ask.slice(0, 300);
    if (state && !(typeof state._ex === 'string' && /^[\w-]{1,48}:\d{1,6}(~[\w=,.%!~*'()-]{1,640})?$/.test(state._ex))) delete state._ex;
    return state ?? undefined;
  } catch {
    return undefined;
  }
}
