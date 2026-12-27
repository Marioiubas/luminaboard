import { parseMath, variablesIn } from './equivalence';
import type { Lang } from './solve';

/**
 * «You first»: what the maths studio asks at each step, and whether what somebody typed is right.
 * What is wanted is kept as plain numbers; any way of writing it counts.
 */
export type Want =
  /** A formula of x, known by its values. */
  | { kind: 'curve'; xs: number[]; ys: number[] }
  /** Values of x; none means «nowhere». */
  | { kind: 'points'; at: number[] }
  /** Intervals: ends, and whether each belongs. `loose`: open or closed both count, as for monotony. */
  | { kind: 'parts'; parts: Array<[a: number, b: number, ina: boolean, inb: boolean]>; loose?: true }
  | { kind: 'value'; v: number }
  | { kind: 'choice'; id: number; options: string[] }
  /** Any one of these lines: y = mx + b, or x = the number. None means «no line». */
  | { kind: 'line'; lines: Array<{ m: number; b: number } | { x: number }> };
export interface Try { q: string; want: Want }
/** `ends`: the right interval, with an end wrongly open or closed. `more`: right so far, but some are missing. */
export type TryVerdict = 'right' | 'wrong' | 'unread' | 'ends' | 'more';

/** The values of the exercise's letters, while one answer is checked: «λ» stands for its number. */
let known: Record<string, number> = {};
const FAR = /^\s*([+\-−]?)\s*(?:∞|\\infty|oo|inf(?:inity)?|[αά]πειρο)\s*$/i;
const NONE = /^\s*(?:∅|\{\s*\}|κανένα|κανενα|καμία|καμια|πουθενά|πουθενα|δεν\s+.*|όχι|οχι|none|nowhere|never|no(?:\s.*)?)\s*[.!]?\s*$/iu;

/** The number, and how far off it may be: a rounded decimal stands for what it was rounded from. */
function number(text: string): { v: number; off: number } | null {
  const s = text.trim().replace(/^[+]/, '').replace(/^[≈=]\s*/, '').trim();
  const far = FAR.exec(text.trim());
  if (far) return { v: far[1] && far[1] !== '+' ? -Infinity : Infinity, off: 0 };
  if (!s) return null;
  const plain = /^[-−]?\s*\d+(?:[.,](\d+))?$/.exec(s);
  try {
    const n = parseMath(plain ? s.replace(',', '.') : s);
    if ([...variablesIn(n)].some((v) => !(v in known))) return null;
    const v = curve(s.replace(/(\d),(\d)/g, '$1.$2'))?.(0) ?? NaN;
    return Number.isFinite(v) ? { v, off: plain?.[1] && plain[1].length > 1 ? 0.51 * 10 ** -plain[1].length : 1e-7 * (1 + Math.abs(v)) } : null;
  } catch { return null; }
}
const is = (got: { v: number; off: number } | null, want: number) => got !== null && (got.v === want || Math.abs(got.v - want) <= got.off);

function curve(text: string): ((x: number) => number) | null {
  try {
    const n = parseMath(text);
    if ([...variablesIn(n)].some((v) => v.toLowerCase() !== 'x' && !(v in known))) return null;
    return (x) => value(n, x);
  } catch { return null; }
}
function value(n: ReturnType<typeof parseMath>, x: number): number {
  switch (n.k) {
    case 'num': return Number(n.n) / Number(n.d);
    case 'const': return n.name === 'pi' ? Math.PI : Math.E;
    case 'var': return known[n.name] ?? x;
    case 'neg': return -value(n.a, x);
    case 'fn': {
      const u = value(n.a, x);
      return n.name === 'cot' ? 1 / Math.tan(u) : n.name === 'ln' ? Math.log(u) : n.name === 'log' ? Math.log10(u) : (Math as unknown as Record<string, (v: number) => number>)[n.name](u);
    }
    default: {
      const a = value(n.a, x), b = value(n.b, x);
      return n.op === '+' ? a + b : n.op === '-' ? a - b : n.op === '*' ? a * b : n.op === '/' ? a / b : a ** b;
    }
  }
}
/** What comes after the last «=»: «f'(x) = ln x + 1» → «ln x + 1». */
const after = (s: string) => s.slice(s.lastIndexOf('=') + 1);
const near = (a: number, b: number) => (Number.isFinite(b) ? Math.abs(a - b) <= 1e-6 * (1 + Math.abs(b)) : a === b);

/** The ways a list can be cut: a comma may stand between two numbers or inside one. */
function lists(text: string): string[][] {
  const s = text.replace(/x\s*(?:_?\d)?\s*[=≈]/giu, ' ').replace(/[{}]/g, ' ');
  const words = s.split(/;|\s(?:ή|η|και|or|and)\s|,\s+/iu).map((p) => p.trim()).filter(Boolean);
  const all = s.split(/[;,]|\s(?:ή|η|και|or|and)\s/iu).map((p) => p.trim()).filter(Boolean);
  return words.length === all.length ? [words] : [words, all];
}

type Got = [{ v: number; off: number }, { v: number; off: number }, boolean, boolean];
function interval(text: string): Got | null {
  const s = text.trim();
  if (/^(?:ℝ|R|\\mathbb\s*\{?R\}?|IR)$/.test(s)) return [{ v: -Infinity, off: 0 }, { v: Infinity, off: 0 }, false, false];
  const m = /^([([])(.*)([)\]])$/su.exec(s);
  if (!m) return null;
  const cuts = m[2].includes(';') ? [m[2].split(';')] : (() => {
    const p = m[2].split(',');
    return p.length === 2 ? [p] : p.length < 2 ? [] : [m[2].split(/,\s+/), [p.slice(0, 1).join(','), p.slice(1).join(',')], [p.slice(0, 2).join(','), p.slice(2).join(',')]];
  })();
  for (const c of cuts) {
    if (c.length !== 2) continue;
    const a = number(c[0]), b = number(c[1]);
    if (a && b && a.v < b.v) return [a, b, m[1] === '[', m[3] === ']'];
  }
  return null;
}
/** «ℝ − {2}», «x > 0», or intervals joined with ∪. */
function intervals(text: string): Got[] | null {
  const s = text.trim().replace(/^.*?(?:∈|=)\s*(?=[([ℝRI\\])/u, '').replace(/\\cup/g, '∪').replace(/\s+(?:U|u|και|and|,)\s+(?=[([])/gu, ' ∪ ');
  const holes = /^(?:ℝ|IR|R)\s*(?:[-−\\∖]|\\setminus)\s*\{(.*)\}$/u.exec(s);
  if (holes) {
    const at = lists(holes[1]).map((l) => l.map(number)).find((l) => l.every(Boolean)) as Array<{ v: number; off: number }> | undefined;
    if (!at) return null;
    const ends = [{ v: -Infinity, off: 0 }, ...at.sort((a, b) => a.v - b.v), { v: Infinity, off: 0 }];
    return ends.slice(1).map((b, i) => [ends[i], b, false, false]);
  }
  const ray = /^x\s*(<=|>=|≤|≥|<|>|≠)\s*(.+)$/u.exec(s);
  if (ray) {
    const n = number(ray[2]), far = { v: Infinity, off: 0 }, low = { v: -Infinity, off: 0 };
    if (!n) return null;
    return ray[1] === '≠' ? [[low, n, false, false], [n, far, false, false]] : ray[1].startsWith('>') || ray[1] === '≥' ? [[n, far, ray[1] !== '>', false]] : [[low, n, false, ray[1] !== '<']];
  }
  const out = s.split('∪').map(interval);
  return out.every(Boolean) ? (out as Got[]) : null;
}

export function checkTry(want: Want, text: string, letters: Record<string, number> = {}): TryVerdict {
  known = letters;
  try { return check(want, text); } finally { known = {}; }
}

function check(want: Want, text: string): TryVerdict {
  const s = text.trim().slice(0, 200).replace(/−/g, '-');
  if (!s) return 'unread';
  switch (want.kind) {
    case 'choice': return Number(s) === want.id ? 'right' : 'wrong';
    case 'value': {
      const got = number(after(s));
      return got ? (is(got, want.v) ? 'right' : 'wrong') : 'unread';
    }
    case 'curve': {
      const f = curve(after(s));
      if (!f) return 'unread';
      return want.xs.every((x, i) => near(f(x), want.ys[i])) ? 'right' : 'wrong';
    }
    case 'points': {
      if (NONE.test(s)) return want.at.length ? 'wrong' : 'right';
      const ways = lists(s).map((l) => l.map(number)).filter((l) => l.length && l.every(Boolean));
      if (!ways.length) return 'unread';
      let some = false;
      for (const w of ways) {
        if (!w.every((g) => want.at.some((v) => is(g, v)))) continue;
        if (want.at.every((v) => w.some((g) => is(g, v)))) return 'right';
        some = true;
      }
      return some ? 'more' : 'wrong';
    }
    case 'parts': {
      if (NONE.test(s)) return want.parts.length ? 'wrong' : 'right';
      const got = intervals(s);
      if (!got) return 'unread';
      const same = (g: Got, p: (typeof want.parts)[number]) => is(g[0], p[0]) && is(g[1], p[1]);
      if (!got.every((g) => want.parts.some((p) => same(g, p)))) return 'wrong';
      if (!want.parts.every((p) => got.some((g) => same(g, p)))) return 'more';
      if (want.loose) return got.every((g) => (!g[2] || Number.isFinite(g[0].v)) && (!g[3] || Number.isFinite(g[1].v))) ? 'right' : 'ends';
      return want.parts.every((p) => got.some((g) => same(g, p) && g[2] === p[2] && g[3] === p[3])) ? 'right' : 'ends';
    }
    case 'line': {
      if (NONE.test(s)) return want.lines.length ? 'wrong' : 'right';
      const up = /^x\s*=\s*(.+)$/i.exec(s);
      if (up) {
        const n = number(up[1]);
        return n ? (want.lines.some((l) => 'x' in l && is(n, l.x)) ? 'right' : 'wrong') : 'unread';
      }
      if (!/^\s*y\s*=/i.test(s)) return 'unread';
      const f = curve(after(s));
      if (!f) return 'unread';
      return want.lines.some((l) => 'm' in l && [-2, 0, 1, 3].every((x) => near(f(x), l.m * x + l.b))) ? 'right' : 'wrong';
    }
  }
}

const SAY: Record<Exclude<TryVerdict, 'right'>, [string, string]> = {
  wrong: ['Δεν είναι αυτό. Δείτε τη μέθοδο ή ξαναδοκιμάστε.', 'That is not it. Look at the method or try again.'],
  unread: ['Δεν μπόρεσα να το διαβάσω. Δείτε το παράδειγμα στο κουτί.', 'I could not read that. See the example in the box.'],
  ends: ['Τα άκρα είναι σωστά. Δείτε ξανά ποια ανήκουν στο διάστημα.', 'The ends are right. Look again at which of them belong.'],
  more: ['Σωστό, αλλά λείπει κάτι ακόμη.', 'Right, but something is still missing.'],
};
export const sayTry = (v: Exclude<TryVerdict, 'right'>, lang: Lang): string => SAY[v][lang === 'el' ? 0 : 1];
/** How to write each kind of answer. */
export const SHAPE: Record<Want['kind'], string> = { curve: '2x·e^x + 1', points: '-1 ; 1/2', parts: '(-∞, 1] ∪ (2, +∞)', value: '3/2', choice: '', line: 'y = 2x - 1' };
