import { BOARD_HEIGHT, BOARD_WIDTH, type SyncedState } from '../types';

/**
 * How a teacher arranges an experiment: its own title, only its picture, sliders and results left out,
 * a copy of its own for each student. It travels with the experiment's settings, so the class sees it
 * the same way (see `splitLabState`).
 */
export interface LabLook {
  title: string;
  /** Only the picture: no sliders, no results, no tool bar. */
  bare: boolean;
  /** What is left out of the panel, by name; a result starts with `RESULT`. */
  less: string[];
  /** Each student works on a copy of their own. */
  free: boolean;
}

export const RESULT = '=';
export const TITLE_MOST = 60;
const LESS_MOST = 1500;

export const lookOf = (state: SyncedState | undefined): LabLook => ({
  title: typeof state?._name === 'string' ? state._name.trim().slice(0, TITLE_MOST) : '',
  bare: state?._bare === true,
  less: typeof state?._less === 'string' ? state._less.slice(0, LESS_MOST).split('\n').filter(Boolean) : [],
  free: state?._free === true,
});

/** The names left out, as one text; null when they are too many to keep. */
export const writeLess = (names: string[]): string | null => {
  const text = [...new Set(names.map((n) => n.replace(/\s+/g, ' ').trim()).filter(Boolean))].join('\n');
  return text.length > LESS_MOST ? null : text;
};

/** The teacher's arrangement, as a student's own copy keeps following it. */
export const LOOK_KEYS = ['_name', '_bare', '_less', '_free', '_ask', '_hide', '_goal'] as const;

export interface Slot { x: number; y: number; width: number; height: number }
/** More than four on a slide are too small to work with. */
export const MOST_COPIES = 4;
const GAP = 16;
const TOP = 72;

/** Places side by side for copies of an experiment, to compare them. */
export function slots(n: number): Slot[] {
  const width = Math.floor((BOARD_WIDTH - 3 * GAP) / 2);
  const rows = n > 2 ? 2 : 1;
  const height = Math.min(700, Math.floor((BOARD_HEIGHT - TOP - rows * GAP) / rows));
  return Array.from({ length: Math.min(n, MOST_COPIES) }, (_, i) => ({ x: GAP + (i % 2) * (width + GAP), y: TOP + Math.floor(i / 2) * (height + GAP), width, height }));
}

const LETTERS = { el: 'ΑΒΓΔ', en: 'ABCD' };
/** «Βολή Α», «Βολή Β»: names that tell copies apart. A letter already in use is not given again. */
export function copyNames(title: string, own: string[], lang: 'el' | 'en'): { first: string; next: string } {
  const letters = LETTERS[lang];
  const letterOf = (name: string) => new RegExp(` ([${letters}])$`).exec(name)?.[1];
  const base = (name: string) => (letterOf(name) ? name.slice(0, -2) : name);
  const root = base(own.find(Boolean) || title).slice(0, TITLE_MOST - 2);
  const used = new Set(own.map((n) => letterOf(n)).filter(Boolean));
  // A first one named by the teacher keeps its name; the letter it would have had is not given to another.
  if (own[0] && !letterOf(own[0])) used.add(letters[0]);
  const free = [...letters].filter((l) => !used.has(l));
  const first = own[0] || `${root} ${free.shift() ?? letters[0]}`;
  return { first, next: `${root} ${free.shift() ?? letters[letters.length - 1]}` };
}

/** The settings a copy starts with: the same experiment, standing at its beginning, without the exercise and the table. */
export function copyState(state: SyncedState, name: string): SyncedState {
  const out: SyncedState = { ...state, _name: name };
  for (const k of ['_ex', '_how', '_rows', '_axes', '_goal', '_ask', '_hide']) delete out[k];
  if ('playing' in out) out.playing = false;
  if ('t' in out) out.t = 0;
  return out;
}
