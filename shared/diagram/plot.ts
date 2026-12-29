import { compileExpression } from './expr';
import { curveFunction, traceCurve } from './layout';
import { freeLetters, graphParamValues } from './params';
import { latexToPlain } from './presets';
import { MAX_CURVES, MAX_LINES, MAX_POINTS } from './sanitize';
import type { GraphCurve, GraphSpec } from './types';

/**
 * Drawing functions the way a graphing tool does: one graph that things are added to and taken
 * from. Pure and instant (no AI), so «draw x and y axes», «now x squared on it», «and its tangent
 * at 1» each change the same drawing: same place, same axes, same style.
 */

export interface PlotChange {
  /** «x^2», «y = 2x + 1», «f(x) = ln x», «x^2 + y^2 = 9», «x = 2», «x^2, 0 <= x <= 2», «υ = 5 + 2t». */
  functions?: string[];
  /** «A(1, 2)», «(0, 3)», or «A: x = 1» for the point of the curve there. */
  points?: string[];
  /** A tangent line where x is this: «1», «π/2». */
  tangentAt?: string;
  derivative?: boolean;
  /** Shade under the curve, or between the last two, from `start` to `end` (worked out when not given). */
  area?: boolean;
  start?: string;
  end?: string;
  /** Mark where the curves cross the x axis, turn, or meet. */
  find?: Array<'roots' | 'extrema' | 'intersections'>;
  /** What to take off: a function, or «all», «points», «tangent», «area», «derivative». */
  remove?: string[];
  xMin?: number;
  xMax?: number;
  yMin?: number;
  yMax?: number;
  color?: string;
}

export interface PlotResult {
  spec: GraphSpec;
  /** What was put on, as plain text for messages. */
  added: string[];
  removed: number;
  /** What could not be read or does not exist, each with its reason (English, translated where shown). */
  trouble: Array<{ what: string; why: string }>;
}

const PALETTE = ['#2563eb', '#dc2626', '#16a34a', '#ea580c', '#7c3aed', '#0891b2', '#be185d', '#65a30d'];
/** The drawing is 520 wide and 360 high: with this ratio one unit is as long on both axes. */
const RATIO = 520 / 360;

type Ends = { from?: number; to?: number };
export type ReadCurve = { kind: 'curve'; curve: GraphCurve; name: string; variable: 'x' | 't' } | { kind: 'line'; x: number };

/** A number written as a sum: «π/2», «-1», «2,5», «√2». */
export function constant(said: string): number | null {
  const s = said.trim().replace(/^[+](?=\S)/, '').replace(/^x\s*(?:0|₀)?\s*=\s*/i, '');
  if (!s || /[xt]/i.test(s.replace(/sqrt|exp|tan|cot/gi, ''))) return null;
  try {
    const v = compileExpression(s)(0);
    return Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

const END = '[^<>=,;\\[\\]()]*(?:\\([^()]*\\)[^<>=,;\\[\\]()]*)*';
/** «0 <= x <= 2», «x > 1», «[0, 2]», «x ∈ [0, 2]». Null when it is not about x. */
function interval(said: string): Ends | null {
  const s = said.trim().replace(/≤/g, '<=').replace(/≥/g, '>=').replace(/^(?:για|όταν|αν|με|στο|for|if|when|on|in|where)\s+/i, '').replace(/^x\s*(?:∈|in|στο)\s*/i, '');
  const value = (v: string): number | null | undefined => (/∞|oo|inf/i.test(v) ? undefined : constant(v));
  let m = new RegExp(`^[\\[(]\\s*(${END})\\s*[,;]\\s*(${END})\\s*[\\])]$`).exec(s);
  if (!m) m = new RegExp(`^(${END})\\s*<=?\\s*[xt]\\s*<=?\\s*(${END})$`).exec(s);
  if (m) {
    const [from, to] = [value(m[1]), value(m[2])];
    return from === null || to === null ? null : { from, to };
  }
  m = new RegExp(`^[xt]\\s*(<=?|>=?)\\s*(${END})$`).exec(s);
  if (!m) return null;
  const v = value(m[2]);
  return v === null ? null : m[1].startsWith('<') ? { to: v } : { from: v };
}

/** Words are not maths: in «a circle» the letters would otherwise be read as numbers to slide. */
function readsAsMaths(s: string): boolean {
  return !(s.toLowerCase().match(/[a-zα-ωάέήίόύώ]+/g) || []).some((word) => freeLetters(word).length > 1);
}

/** One function, line or curve as typed or said in symbols; null when it cannot be read for certain. */
export function readCurve(said: string): ReadCurve | null {
  let s = said.trim().replace(/^\$+|\$+$/g, '').replace(/[.;]$/, '');
  if (s.includes('\\')) s = latexToPlain(s);
  s = s.replace(/[−–]/g, '-').replace(/≤/g, '<=').replace(/≥/g, '>=').replace(/\s+/g, ' ').trim();
  if (!s || s.length > 140) return null;
  let ends: Ends = {};
  // The interval comes after a comma that is not a decimal one, or after «για», "for".
  const cut = /^(.*?[^<>=,;\s])\s*(?:[;,](?!\d)|\s(?=(?:για|όταν|αν|με|στο|for|if|when|on|in|where)\s))\s*(.+)$/i.exec(s);
  if (cut) {
    const read = interval(cut[2]);
    if (!read) return null;
    ends = read;
    s = cut[1];
  }
  if (/[<>]/.test(s)) return null;
  const sides = s.split('=').map((q) => q.trim());
  if (sides.length > 2 || sides.some((q) => !q)) return null;
  const usesT = (q: string) => /t/.test(q.toLowerCase().replace(/sqrt|tan|cot|arctan|cbrt/g, ''));
  const usesX = (q: string) => /x/.test(q.toLowerCase().replace(/exp/g, ''));
  const usesY = (q: string) => /y/i.test(q);
  // «f(x)» on the right is another function's name, not f times x.
  const unknown = (q: string) => /(?<![a-zα-ω])[fgh]['′]?\s*\(\s*[xt]\s*\)/i.test(q);
  let expr = sides[sides.length - 1];
  let name = 'y';
  if (sides.length === 2) {
    const [left, right] = sides;
    const named = /^([a-zα-ωΑ-Ω])(['′]{0,2})\s*(\(\s*[xt]\s*\))?$/iu.exec(left);
    if (/^x$/i.test(left) && !usesX(right) && !usesY(right) && !usesT(right)) {
      const x = constant(right);
      return x === null ? null : { kind: 'line', x };
    }
    if (named && !(/^x$/i.test(named[1]) && !named[3]) && !usesY(right)) name = left.replace(/\s+/g, '');
    else {
      if (!usesY(s) || unknown(s) || usesT(s) || !readsAsMaths(s)) return null;
      expr = `(${left})-(${right})`;
      const letters = Object.fromEntries(freeLetters(expr).map((l) => [l, 1]));
      try {
        const v = compileExpression(expr, { ...letters, y: 0.7 })(0.3);
        if (Number.isNaN(v) && !/sqrt|ln|log/i.test(expr)) return null;
      } catch {
        return null;
      }
      return { kind: 'curve', curve: { expr, implicit: true, label: `$${tex(left)} = ${tex(right)}$` }, name: '', variable: 'x' };
    }
  }
  if (unknown(expr) || usesY(expr) || !readsAsMaths(expr)) return null;
  // A bare number or letter is not a function said on its own; «y = 3» is.
  if (sides.length === 1 && !usesX(expr) && !usesT(expr)) return null;
  const curve: GraphCurve = { expr, ...ends };
  const f = curveFunction(curve, Object.fromEntries(freeLetters(expr).map((l) => [l, 1])));
  if (!f) return null;
  const [a, b] = [ends.from ?? -50, ends.to ?? 50];
  let seen = 0;
  for (let i = 0; i <= 400; i++) if (Number.isFinite(f(a + ((b - a) * i) / 400))) seen++;
  if (seen < 3) return null;
  const variable = usesT(expr) && !usesX(expr) ? 't' : /\(\s*t\s*\)/.test(name) ? 't' : 'x';
  return { kind: 'curve', curve: { ...curve, label: `$${name} = ${tex(expr)}$` }, name, variable };
}

/** The end of the bracket that opens at `i`. */
function closing(s: string, i: number): number {
  let depth = 0;
  for (let j = i; j < s.length; j++) {
    if (s[j] === '(') depth++;
    else if (s[j] === ')' && --depth === 0) return j;
  }
  return -1;
}
/** Rewrites every `name(…)` in a formula. */
function inside(s: string, name: string, write: (arg: string) => string): string {
  for (let i = s.indexOf(`${name}(`); i >= 0; i = s.indexOf(`${name}(`, i + 1)) {
    const open = i + name.length;
    const end = closing(s, open);
    if (end < 0) break;
    s = s.slice(0, i) + write(s.slice(open + 1, end)) + s.slice(end + 1);
  }
  return s;
}

/** A plain formula typeset for a label: «(x^2+1)/(x-1)» → \frac{x^{2}+1}{x-1}. */
export function tex(plain: string): string {
  let s = plain.replace(/⁻?[⁰¹²³⁴-⁹]+/g, (sup) => `^(${[...sup].map((c) => (c === '⁻' ? '-' : '⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c))).join('')})`).trim();
  while (s.startsWith('(') && closing(s, 0) === s.length - 1) s = s.slice(1, -1).trim();
  s = s.replace(/\*\*/g, '^').replace(/√\s*\(/g, 'sqrt(').replace(/√\s*([\d.,]+|[a-zα-ω])/gi, 'sqrt($1)').replace(/\s+/g, ' ').trim();
  // Fractions: the plainest thing on each side of the stroke, brackets kept together.
  for (let guard = 0; guard < 6; guard++) {
    const at = s.indexOf('/');
    if (at < 0) break;
    let a = at - 1;
    while (s[a] === ' ') a--;
    let start = a;
    const back = (i: number): number => {
      if (s[i] !== ')' && s[i] !== '}') {
        while (i > 0 && /[\p{L}\d.,]/u.test(s[i - 1]) && /[\p{L}\d.,]/u.test(s[i])) i--;
        return i;
      }
      const open = s[i] === ')' ? '(' : '{';
      let depth = 0;
      for (; i >= 0; i--) {
        if (s[i] === s[a] || s[i] === ')' || s[i] === '}') depth += /[)}]/.test(s[i]) ? 1 : 0;
        if (s[i] === '(' || s[i] === '{') depth--;
        if (!depth && s[i] === open) break;
      }
      while (i > 0 && /[\p{L}\\]/u.test(s[i - 1])) i--;
      return Math.max(0, i);
    };
    start = back(start);
    while (start > 0 && s[start - 1] === '^') start = back(start - 2);
    let b = at + 1;
    while (s[b] === ' ') b++;
    const forward = (i: number): number => {
      const word = /^-?(?:\d+(?:[.,]\d+)?|\\?\p{L}+)?/u.exec(s.slice(i))![0].length;
      let j = i + word;
      if (s[j] === '(' && (word === 0 || /\p{L}{2,}$/u.test(s.slice(i, j)))) j = Math.max(j, closing(s, j)) + 1;
      if (s[j] === '^') j = s[j + 1] === '(' ? closing(s, j + 1) + 1 : j + 1 + (/^-?[\p{L}\d.]+/u.exec(s.slice(j + 1))?.[0].length ?? 0);
      return j;
    };
    const end = forward(b);
    const bare = (q: string) => (q.startsWith('(') && closing(q, 0) === q.length - 1 ? q.slice(1, -1) : q).trim();
    if (end <= b) break;
    s = `${s.slice(0, start)}\\frac{${bare(s.slice(start, a + 1)).replace(/\//g, '÷')}}{${bare(s.slice(b, end)).replace(/\//g, '÷')}}${s.slice(end)}`;
  }
  s = s.replace(/÷/g, '/');
  s = inside(s, 'sqrt', (q) => `\\sqrt{${q}}`);
  s = inside(s, 'cbrt', (q) => `\\sqrt[3]{${q}}`);
  s = inside(s, 'abs', (q) => `|${q}|`);
  s = inside(s, 'exp', (q) => `e^{${q}}`);
  s = inside(s, '^', (q) => `^{${q}}`);
  return s
    .replace(/\^(-?\d[\d.]*|-\p{L})/gu, '^{$1}')
    .replace(/(\d)\s*\*\s*(?=[\p{L}(\\])/gu, '$1')
    .replace(/\s*[*·]\s*/g, ' \\cdot ')
    .replace(/(?<![\\\p{L}])(arcsin|arccos|arctan|sin|cos|tan|cot|ln|log|ημ|συν|εφ|σφ)(?![\p{L}])/gu, '\\$1 ')
    .replace(/(?<![\\\p{L}])(ημ|συν|εφ|σφ|sin|cos|tan|cot|ln)(?=[xtπ])/gu, '\\$1 ')
    .replace(/(?<![\\\p{L}])pi(?!\p{L})/gu, 'π')
    .replace(/ {2,}/g, ' ')
    .trim();
}

/** A worked-out number as a teacher writes it: a whole number, a fraction with a small denominator, else two decimals (two digits that count when it is small). */
export function neat(v: number): { tex: string; plain: string; exact: boolean } {
  const small = Math.abs(v) < 1e-7 ? 0 : v;
  for (let q = 1; q <= 12; q++) {
    const p = Math.round(small * q);
    if (Math.abs(small * q - p) < 1e-6 * Math.max(1, Math.abs(small * q)) && Math.abs(p) < 1e5) {
      return q === 1 ? { tex: String(p), plain: String(p), exact: true } : { tex: `${p < 0 ? '-' : ''}\\frac{${Math.abs(p)}}{${q}}`, plain: `${p}/${q}`, exact: true };
    }
  }
  // A small number keeps two digits that count: 0.002, never 0.
  const digits = Math.abs(small) < 0.1 ? Math.min(8, 1 - Math.floor(Math.log10(Math.abs(small)))) : 2;
  const d = small.toFixed(digits).replace(/0+$/, '');
  return { tex: d, plain: d, exact: Math.abs(Number(d) - small) < 1e-9 * Math.abs(small) };
}

/** Where a function crosses `level`, turns, …: looked for in the window, then narrowed down. */
function crossings(f: (x: number) => number, a: number, b: number): number[] {
  const out: number[] = [];
  const N = 1200;
  const X = (i: number) => a + ((b - a) * i) / N;
  const size = Math.max(...Array.from({ length: 61 }, (_, i) => Math.abs(f(a + ((b - a) * i) / 60))).filter(Number.isFinite), 1e-9);
  for (let i = 0; i <= N; i++) {
    const [p, q] = [f(X(i)), i < N ? f(X(i + 1)) : NaN];
    // e^x is almost 0 far to the left, but never crosses.
    if (Math.abs(p) < 1e-12) {
      const beside = Math.min(Math.abs(f(X(i - 1))), Math.abs(f(X(i + 1))));
      if (beside > 1e-11 + 10 * Math.abs(p)) out.push(X(i));
    }
    else if (Number.isFinite(q) && p * q < 0) {
      let [lo, hi] = [X(i), X(i + 1)];
      for (let k = 0; k < 60; k++) {
        const m = (lo + hi) / 2;
        if (f(m) * p > 0) lo = m;
        else hi = m;
      }
      // A jump from one side to the other (1/x) is not a crossing.
      if (Math.abs(f(lo)) < size * 1e-3 + 1e-6) out.push((lo + hi) / 2);
    }
  }
  return out.filter((x, i) => !i || x - out[i - 1] > (b - a) * 1e-5);
}
const slopeOf = (f: (x: number) => number) => (x: number) => {
  const h = 1e-5 * Math.max(1, Math.abs(x));
  return (f(x + h) - f(x - h)) / (2 * h);
};

const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ς/g, 'σ').replace(/\s+/g, '');
const ALL = /^(?:all|everything|ολα|ολεσ|τα παντα|καμπυλεσ|curves)$/;
const PARTS: Array<[RegExp, 'points' | 'tangent' | 'area' | 'derivative' | 'lines']> = [
  [/^(?:τα?)?(?:points?|σημει)/, 'points'],
  [/^(?:την?|τισ)?(?:tangents?|εφαπτομεν)/, 'tangent'],
  [/^(?:το|την?)?(?:area|shad|εμβαδο|σκιασ|χρωμα)/, 'area'],
  [/^(?:την?)?(?:derivative|παραγωγ)/, 'derivative'],
  [/^(?:τισ?)?(?:lines?|ευθει|asymptot|ασυμπτωτ)/, 'lines'],
];

/** The same curve, however it was typed («x^2», «y = x·x»). */
function same(a: GraphCurve, b: GraphCurve, values: Record<string, number>): boolean {
  if (Boolean(a.deriv) !== Boolean(b.deriv) || Boolean(a.implicit) !== Boolean(b.implicit) || a.from !== b.from || a.to !== b.to) return false;
  if (a.expr && b.expr && fold(a.expr) === fold(b.expr)) return true;
  if (a.implicit) return false;
  const letters = (c: GraphCurve) => freeLetters(c.expr || '').join();
  if (letters(a) !== letters(b)) return false;
  const [f, g] = [curveFunction(a, values), curveFunction(b, values)];
  if (!f || !g) return false;
  let hits = 0;
  for (const x of [-4.3, -2.1, -0.7, 0.4, 1.3, 2.9, 5.2, 11.7]) {
    const [p, q] = [f(x), g(x)];
    if (Number.isFinite(p) !== Number.isFinite(q)) return false;
    if (!Number.isFinite(p)) continue;
    if (Math.abs(p - q) > 1e-7 * Math.max(1, Math.abs(p))) return false;
    hits++;
  }
  return hits > 1;
}

function nextColor(curves: GraphCurve[]): string {
  const used = new Set(curves.map((c, i) => c.color || PALETTE[i % PALETTE.length]));
  return PALETTE.find((c) => !used.has(c)) ?? PALETTE[curves.length % PALETTE.length];
}

/** How far out a number must go on an axis: 1, 2, 2.5 or 5 times a power of ten. */
function roundOut(v: number, step: number): number {
  return v >= 0 ? Math.ceil(v / step - 1e-9) * step : Math.floor(v / step + 1e-9) * step;
}

/**
 * The window after a curve is added. It stays as it is when enough of the curve shows in it; else
 * it grows upwards or downwards just enough, so what was drawn before does not jump.
 */
function showCurve(spec: GraphSpec, curve: GraphCurve, values: Record<string, number>): void {
  if (curve.implicit) {
    const seen = (w: number, cx: number, cy: number) => {
      const [hx, hy] = [w, w / RATIO];
      const pts = traceCurve(curve.expr!, values, [cx - hx, cx + hx], [cy - hy, cy + hy]).flat();
      if (!pts.length) return null;
      const edge = pts.some(([x, y]) => Math.abs(x - cx) > hx * 0.97 || Math.abs(y - cy) > hy * 0.97);
      return { edge };
    };
    const [cx, cy] = [(spec.x.min + spec.x.max) / 2, (spec.y.min + spec.y.max) / 2];
    const now = Math.max((spec.x.max - spec.x.min) / 2, ((spec.y.max - spec.y.min) / 2) * RATIO);
    const sizes = [now, ...[6, 9, 15, 30, 60, 150, 400].filter((w) => w > now)];
    const closed = sizes.find((w) => seen(w, cx, cy)?.edge === false);
    const size = closed ?? sizes.find((w) => seen(w, cx, cy)) ?? now;
    spec.x = { ...spec.x, min: cx - size, max: cx + size };
    spec.y = { ...spec.y, min: cy - size / RATIO, max: cy + size / RATIO };
    return;
  }
  const f = curveFunction(curve, values);
  if (!f) return;
  const [a, b] = [Math.max(spec.x.min, curve.from ?? -Infinity), Math.min(spec.x.max, curve.to ?? Infinity)];
  if (!(b > a)) {
    if (curve.from !== undefined && curve.from >= spec.x.max) spec.x = { ...spec.x, max: (curve.to ?? curve.from + 4) + 1 };
    if (curve.to !== undefined && curve.to <= spec.x.min) spec.x = { ...spec.x, min: (curve.from ?? curve.to - 4) - 1 };
    if (!(Math.min(spec.x.max, curve.to ?? Infinity) > Math.max(spec.x.min, curve.from ?? -Infinity))) return;
    showCurve(spec, curve, values);
    return;
  }
  const ys: number[] = [];
  for (let i = 0; i <= 300; i++) {
    const y = f(a + ((b - a) * i) / 300);
    if (Number.isFinite(y)) ys.push(y);
  }
  if (!ys.length) return;
  const far = (y: number) => Math.max(0, y - spec.y.max, spec.y.min - y);
  const share = ys.filter((y) => far(y) === 0).length / ys.length;
  if (share >= 0.3) return;
  const need = [...ys].sort((p, q) => far(p) - far(q)).slice(0, Math.ceil(ys.length * 0.45));
  const height = spec.y.max - spec.y.min;
  // A turning point just outside is worth showing whole.
  const turns = crossings(slopeOf(f), a, b).map(f).filter((y) => Number.isFinite(y) && far(y) < height * 6);
  const lo = Math.min(spec.y.min, ...need, ...turns);
  const hi = Math.max(spec.y.max, ...need, ...turns);
  const pad = (hi - lo) * 0.06;
  const step = 10 ** Math.floor(Math.log10((hi - lo) / 4));
  spec.y = {
    ...spec.y,
    min: lo < spec.y.min ? roundOut(lo - pad, step) : spec.y.min,
    max: hi > spec.y.max ? roundOut(hi + pad, step) : spec.y.max,
  };
}

/** Axes with one unit equally long on both. */
export function emptyAxes(): GraphSpec {
  return { type: 'graph', x: { label: 'x', min: -6, max: 6 }, y: { label: 'y', min: -6 / RATIO, max: 6 / RATIO }, curves: [], ticks: true, grid: true, blank: true };
}

/** For a first curve that shows nothing special near 0: how wide to look. */
function firstWindow(spec: GraphSpec, curve: GraphCurve, values: Record<string, number>): void {
  const f = curveFunction(curve, values);
  if (!f || curve.implicit) return;
  if (curve.from !== undefined || curve.to !== undefined) {
    const [a, b] = [curve.from ?? Math.min(-6, curve.to! - 6), curve.to ?? Math.max(6, curve.from! + 6)];
    if (a >= -6 && b <= 6) return;
    const pad = (b - a) * 0.15;
    spec.x = { ...spec.x, min: Math.min(a - pad, -1), max: Math.max(b + pad, 1) };
    return;
  }
  const special = (w: number) => crossings(f, -w, w).length + crossings(slopeOf(f), -w, w).length > 0;
  if (special(6)) return;
  const w = [12, 25, 60].find(special);
  if (w) spec.x = { ...spec.x, min: -w, max: w };
}

function readPoint(said: string, f: ((x: number) => number) | null): { x: number; y: number; label?: string } | null {
  const s = said.trim().replace(/[−–]/g, '-');
  const m = /^([A-ZΑ-Ω][₀-₉\d]?['′]?)?\s*[:=]?\s*\(?\s*(.+?)\s*\)?$/u.exec(s);
  if (!m) return null;
  const name = m[1];
  const parts = m[2].includes(';') ? m[2].split(';') : m[2].split(',').length === 4 ? [m[2].split(',').slice(0, 2).join('.'), m[2].split(',').slice(2).join('.')] : m[2].split(',');
  if (parts.length === 2) {
    const [x, y] = parts.map((q) => constant(q.replace(/^\s*[xy]\s*=\s*/i, '')));
    return x === null || y === null ? null : { x, y, label: name };
  }
  const x = parts.length === 1 ? constant(parts[0]) : null;
  const y = x !== null && f ? f(x) : NaN;
  return x === null || !Number.isFinite(y) ? null : { x, y, label: name };
}

/** One graph after a change. `spec` null starts new axes; the given one is not touched. */
export function applyPlot(before: GraphSpec | null, change: PlotChange, lang: 'el' | 'en' = 'el'): PlotResult {
  const spec: GraphSpec = before ? structuredClone(before) : emptyAxes();
  const wasEmpty = !spec.curves.length && !spec.points?.length && !spec.lines?.length;
  const added: string[] = [];
  const trouble: PlotResult['trouble'] = [];
  let removed = 0;
  const greek = lang === 'el';
  const plain = (v: number) => {
    const n = neat(v).plain;
    return greek ? n.replace('.', ',') : n;
  };
  /** (2, 4), and with decimal commas (2,5; 4). */
  const pair = (x: number, y: number, space = ' ') => {
    const [a, b] = [plain(x), plain(y)];
    return `(${a}${/,/.test(a + b) ? ';' : ','}${space}${b})`;
  };
  // A graph with one curve is often titled with its formula: with a second one, the name goes to the curve.
  const nameFirst = () => {
    if (!spec.title || !/^\$.*=.*\$$/.test(spec.title)) return;
    if (spec.curves[0] && !spec.curves[0].label) spec.curves[0].label = spec.title;
    delete spec.title;
  };

  for (const what of change.remove || []) {
    const w = fold(what);
    const count = () => spec.curves.length + (spec.points?.length || 0) + (spec.lines?.length || 0) + (spec.shade ? 1 : 0);
    const had = count();
    const part = PARTS.find(([re]) => re.test(w))?.[1];
    const dropCurves = (gone: (c: GraphCurve, i: number) => boolean) => {
      const keep = spec.curves.map((c, i) => ({ c: { ...c, color: c.color || PALETTE[i % PALETTE.length] }, i })).filter(({ c, i }) => !gone(c, i));
      if (keep.length === spec.curves.length) return;
      if (spec.shade) {
        const at = keep.findIndex((k) => k.i === spec.shade!.curve);
        const other = spec.shade.and === undefined ? undefined : keep.findIndex((k) => k.i === spec.shade!.and);
        if (at < 0 || other === -1) delete spec.shade;
        else spec.shade = { ...spec.shade, curve: at, and: other };
      }
      spec.curves = keep.map((k) => k.c);
    };
    if (ALL.test(w)) {
      spec.curves = [];
      delete spec.points;
      delete spec.lines;
      delete spec.shade;
      delete spec.title;
    } else if (part === 'points') delete spec.points;
    else if (part === 'area') delete spec.shade;
    else if (part === 'lines') delete spec.lines;
    else if (part === 'tangent') dropCurves((c) => Boolean(c.tangent));
    else if (part === 'derivative') dropCurves((c) => Boolean(c.deriv));
    else {
      nameFirst();
      const read = readCurve(what);
      if (read?.kind === 'line') spec.lines = (spec.lines || []).filter((l) => l.x === undefined || Math.abs(l.x - read.x) > 1e-9);
      else if (read) dropCurves((c) => same(c, { ...read.curve }, graphParamValues(spec)) || same({ ...c, from: undefined, to: undefined }, read.curve, graphParamValues(spec)));
      else if (w.length <= 6) dropCurves((c) => fold(c.label || '').replace(/^\$/, '').startsWith(w.replace(/\(x\)$/, '') + '(') || fold(c.label || '').startsWith(`$${w}=`));
    }
    const gone = had - count();
    removed += gone;
    if (!gone) trouble.push({ what, why: 'It is not on this graph.' });
  }

  const target = (): { c: GraphCurve; i: number } | null => {
    for (let i = focus ?? spec.curves.length - 1; i >= 0; i--) {
      const c = spec.curves[i];
      if (c.expr && !c.implicit && !c.tangent && (focus === i || !c.deriv)) return { c, i };
    }
    return null;
  };
  let focus: number | undefined;
  const given: number[] = [];

  for (const said of (change.functions || []).slice(0, MAX_CURVES)) {
    const read = readCurve(said);
    if (!read) {
      trouble.push({ what: said, why: 'I could not read this as a function.' });
      continue;
    }
    if (read.kind === 'line') {
      const lines = spec.lines || [];
      if (!lines.some((l) => l.x === read.x) && lines.length < MAX_LINES) spec.lines = [...lines, { x: read.x, label: `$x = ${neat(read.x).tex}$`, dashed: true }];
      added.push(`x = ${plain(read.x)}`);
      continue;
    }
    const values = graphParamValues({ ...spec, curves: [...spec.curves, read.curve] });
    const at = spec.curves.findIndex((c) => same(c, read.curve, values));
    if (at >= 0) {
      focus = at;
      given.push(at);
      if (change.color) spec.curves[at] = { ...spec.curves[at], color: change.color };
      // Named only to say which one: what is new on the graph is told instead.
      if (change.color || !(change.find?.length || change.points?.length || change.tangentAt || change.area || change.derivative)) added.push(said.trim());
      continue;
    }
    if (spec.curves.length >= MAX_CURVES) {
      trouble.push({ what: said, why: 'This graph is full: remove a curve first.' });
      continue;
    }
    nameFirst();
    if (wasEmpty && !spec.curves.length && !spec.fixed) {
      if (read.variable === 't') {
        spec.x = { label: 't', min: read.curve.from !== undefined && read.curve.from < 0 ? read.curve.from : 0, max: read.curve.to ?? 10 };
        spec.y = { ...spec.y, label: `$${read.name.replace(/\(.*$/, '')}$`, min: 0, max: 10 };
      } else firstWindow(spec, read.curve, values);
    }
    const curve = { ...read.curve, color: change.color && !given.length ? change.color : nextColor(spec.curves) };
    spec.curves.push(curve);
    focus = spec.curves.length - 1;
    given.push(focus);
    if (!spec.fixed) showCurve(spec, curve, values);
    added.push(said.trim());
  }
  const values = graphParamValues(spec);

  if (change.derivative) {
    const of = target();
    if (!of) trouble.push({ what: greek ? 'παράγωγος' : 'derivative', why: 'There is no function on the graph for this.' });
    else {
      const name = /^\$([a-zα-ω])(\(x\))?\s*=/i.exec(of.c.label || '')?.[1] ?? 'y';
      const curve: GraphCurve = { expr: of.c.expr, from: of.c.from, to: of.c.to, deriv: true, label: name === 'y' ? "$y'$" : `$${name}'(x)$`, color: nextColor(spec.curves) };
      if (!spec.curves.some((c) => same(c, curve, values)) && spec.curves.length < MAX_CURVES) {
        nameFirst();
        spec.curves.push(curve);
        if (!spec.fixed) showCurve(spec, curve, values);
      }
      added.push(greek ? 'η παράγωγος' : 'the derivative');
    }
  }

  if (change.tangentAt) {
    const x = constant(change.tangentAt);
    const of = target();
    const f = of && curveFunction(of.c, values);
    const what = greek ? `εφαπτομένη στο ${change.tangentAt}` : `tangent at ${change.tangentAt}`;
    if (!f) trouble.push({ what, why: 'There is no function on the graph for this.' });
    else if (x === null) trouble.push({ what, why: 'I could not read where.' });
    else {
      const h = 1e-6 * Math.max(1, Math.abs(x));
      const tidy = (v: number) => (Math.abs(v) < 1e-9 * Math.max(1, Math.abs(f(x))) ? 0 : Number(v.toPrecision(10)));
      const [m, left, right] = [tidy(slopeOf(f)(x)), (f(x) - f(x - h)) / h, (f(x + h) - f(x)) / h];
      if (![m, left, right].every(Number.isFinite) || Math.abs(left - right) > 1e-2 * Math.max(1, Math.abs(m))) trouble.push({ what, why: 'The function has no tangent there.' });
      else {
        nameFirst();
        const c = tidy(f(x) - m * x);
        const [sm, sc] = [neat(m), neat(c)];
        const slope = sm.plain === '0' ? '' : sm.tex === '1' ? 'x' : sm.tex === '-1' ? '-x' : `${sm.tex}x`;
        const rest = sc.plain === '0' ? '' : `${slope && !sc.tex.startsWith('-') ? ' + ' : slope ? ' - ' : ''}${slope ? sc.tex.replace(/^-/, '') : sc.tex}`;
        const comma = (s: string) => (greek ? s.replace(/(\d)\.(\d)/g, '$1{,}$2') : s);
        const line: GraphCurve = { expr: `(${m})*x+(${c})`, tangent: true, label: `$y ${sm.exact && sc.exact ? '=' : '\\approx'} ${comma(slope + rest || '0')}$`, color: nextColor(spec.curves) };
        spec.curves = spec.curves.filter((q) => !(q.tangent && same(q, line, values)));
        if (spec.curves.length < MAX_CURVES) spec.curves.push(line);
        addPoint({ x, y: f(x), label: undefined, guides: false });
        added.push(what);
      }
    }
  }

  function addPoint(pt: NonNullable<GraphSpec['points']>[number]): void {
    const points = (spec.points || []).filter((q) => Math.abs(q.x - pt.x) > 1e-6 || Math.abs(q.y - pt.y) > 1e-6);
    if (points.length < MAX_POINTS) spec.points = [...points, pt];
    if (spec.fixed) return;
    for (const axis of ['x', 'y'] as const) {
      const v = pt[axis];
      const pad = (spec[axis].max - spec[axis].min) * 0.08;
      if (v < spec[axis].min || v > spec[axis].max) spec[axis] = { ...spec[axis], min: Math.min(spec[axis].min, v - pad), max: Math.max(spec[axis].max, v + pad) };
    }
  }
  for (const said of (change.points || []).slice(0, MAX_POINTS)) {
    const of = target();
    const pt = readPoint(said, of && curveFunction(of.c, values));
    if (!pt) {
      trouble.push({ what: said, why: 'I could not read this as a point.' });
      continue;
    }
    addPoint({ ...pt, label: pt.label || `$${pair(pt.x, pt.y, '\\ ')}$`, guides: true });
    added.push(said.trim());
  }

  const functionsHere = () => spec.curves.map((c, i) => ({ c, i, f: c.implicit ? null : curveFunction(c, values) })).filter((q): q is { c: GraphCurve; i: number; f: (x: number) => number } => Boolean(q.f));
  let hits: string[] = [];
  const mark = (x: number, y: number) => {
    const about = neat(x).exact && neat(y).exact ? '' : '\\approx ';
    if (y < spec.y.min - 1e-9 || y > spec.y.max + 1e-9) return;
    hits.push(pair(x, Math.abs(y) < 1e-9 ? 0 : y));
    addPoint({ x, y: Math.abs(y) < 1e-9 ? 0 : y, label: `$${about}${pair(x, y, '\\ ')}$`, guides: false });
  };
  for (const what of change.find || []) {
    hits = [];
    const of = target();
    const f = of && curveFunction(of.c, values);
    if (what === 'intersections') {
      const all = functionsHere();
      for (const c of spec.curves.filter((q) => q.implicit)) {
        for (const { f: g } of all) {
          const at: Record<string, number> = { ...values, y: 0 };
          const F = compileExpression(c.expr!, at);
          for (const x of crossings((q) => ((at.y = g(q)), F(q)), spec.x.min, spec.x.max).slice(0, 6)) mark(x, g(x));
        }
      }
      for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) for (const x of crossings((q) => all[i].f(q) - all[j].f(q), spec.x.min, spec.x.max).slice(0, 6)) mark(x, all[i].f(x));
    } else if (f) {
      const xs = what === 'roots' ? [...crossings(f, spec.x.min, spec.x.max), ...crossings(slopeOf(f), spec.x.min, spec.x.max).filter((x) => Math.abs(f(x)) < 1e-8)] : crossings(slopeOf(f), spec.x.min, spec.x.max).filter((x) => {
        const [l, m, r] = [f(x - 1e-3), f(x), f(x + 1e-3)];
        return (m - l) * (r - m) <= 0;
      });
      for (const x of xs.slice(0, 8)) mark(x, what === 'roots' ? 0 : f(x));
    }
    // Points that were marked before are found too: «none» would be wrong.
    if (hits.length) added.push(...new Set(hits));
    else if (!f && what !== 'intersections') trouble.push({ what, why: 'There is no function on the graph for this.' });
    else trouble.push({ what, why: 'There is none in this window.' });
  }

  if (change.area || (change.start && change.end)) {
    const of = target();
    const f = of && curveFunction(of.c, values);
    const what = greek ? 'εμβαδόν' : 'area';
    const pair = given.length >= 2 ? given.slice(-2) : null;
    const all = functionsHere().filter((q) => !q.c.tangent && !q.c.deriv);
    const between = pair ?? (change.area && !change.functions?.length && all.length === 2 ? all.map((q) => q.i) : null);
    if (!of || !f) trouble.push({ what, why: 'There is no function on the graph for this.' });
    else {
      const i = between?.[0] ?? of.i;
      const j: number | undefined = between?.[1];
      const [p, q] = [curveFunction(spec.curves[i], values)!, j === undefined ? () => 0 : curveFunction(spec.curves[j], values)!];
      const meet = change.start && change.end ? [] : crossings((x) => p(x) - q(x), spec.x.min, spec.x.max);
      const from = change.start ? constant(change.start) : meet[0] ?? null;
      const to = change.end ? constant(change.end) : meet.length > 1 ? meet[meet.length - 1] : null;
      if (from === null || to === null || from === to) trouble.push({ what, why: 'Say from which x to which x.' });
      else {
        const shade = { curve: i, and: j, from: Math.min(from, to), to: Math.max(from, to) };
        spec.shade = shade;
        if (!spec.fixed && (shade.from < spec.x.min || shade.to > spec.x.max)) spec.x = { ...spec.x, min: Math.min(spec.x.min, shade.from - 1), max: Math.max(spec.x.max, shade.to + 1) };
        const N = 2000;
        const w = (shade.to - shade.from) / N;
        let sum = 0;
        for (let k = 0; k <= N; k++) sum += Math.abs(p(shade.from + w * k) - q(shade.from + w * k)) * (k === 0 || k === N ? 1 : k % 2 ? 4 : 2);
        const E = (sum * w) / 3;
        const shown = neat(Math.round(E * 1e6) / 1e6);
        added.push(Number.isFinite(E) ? `${what} ${shown.exact ? '=' : '≈'} ${plain(Math.round(E * 1e6) / 1e6)}` : what);
      }
    }
  }

  if ([change.xMin, change.xMax, change.yMin, change.yMax].some((v) => v !== undefined)) {
    const x = { ...spec.x, min: change.xMin ?? spec.x.min, max: change.xMax ?? spec.x.max };
    const y = { ...spec.y, min: change.yMin ?? spec.y.min, max: change.yMax ?? spec.y.max };
    if (x.max > x.min && y.max > y.min) {
      spec.x = x;
      spec.y = y;
      spec.fixed = true;
      added.push(greek ? 'νέα κλίμακα στους άξονες' : 'new ranges on the axes');
    } else trouble.push({ what: greek ? 'άξονες' : 'axes', why: 'The end of an axis must be after its start.' });
  }

  for (const ln of spec.lines || []) {
    if (ln.x === undefined || spec.fixed || (ln.x >= spec.x.min && ln.x <= spec.x.max)) continue;
    spec.x = { ...spec.x, min: Math.min(spec.x.min, ln.x - 1), max: Math.max(spec.x.max, ln.x + 1) };
  }
  if (spec.curves.length || spec.points?.length || spec.lines?.length) delete spec.blank;
  else spec.blank = true;
  return { spec, added, removed, trouble };
}

/** What is on a graph, for the voice assistant: «y = x^2, its derivative; points A(1,2); x −6…6, y −4…4». */
export function describeGraph(spec: GraphSpec): string {
  const r = (v: number) => String(Math.round(v * 10) / 10);
  const curves = spec.curves.map((c) => {
    const name = (c.label || '').replace(/\$/g, '');
    return c.tangent ? `tangent line ${name}` : c.deriv ? `derivative of ${c.expr}` : c.expr && !name.includes('=') ? `${name ? `${name}: ` : ''}${c.expr}` : name || 'a line through points';
  });
  const parts = [
    curves.length ? `curves: ${curves.join(' ; ')}` : 'EMPTY AXES, nothing drawn on them yet',
    spec.points?.length ? `${spec.points.length} point${spec.points.length === 1 ? '' : 's'}` : '',
    spec.lines?.length ? `lines ${spec.lines.map((l) => (l.x !== undefined ? `x=${r(l.x)}` : `y=${r(l.y!)}`)).join(', ')}` : '',
    spec.shade ? 'a shaded area' : '',
    `${spec.x.label} from ${r(spec.x.min)} to ${r(spec.x.max)}, ${spec.y.label.replace(/\$/g, '')} from ${r(spec.y.min)} to ${r(spec.y.max)}`,
  ];
  return parts.filter(Boolean).join('; ');
}
