import { parseMath, variablesIn, type Node } from './equivalence';
import { numberOf } from './study';
import { attempt, below, limitOf, scan } from './truth';
import { plainNumber } from './numbers';

/**
 * What is true of the functions a solution gives, by numbers: where they have no value, where they jump, how they rise,
 * what values they take. «Wrong» rests on a point that can be shown; what the numbers do not settle is null.
 */
/** One function: a formula, or one formula on each piece. */
export interface Fn { at: (x: number) => number; node: Node | null; joins: number[]; pieces: Array<{ node: Node; on: (x: number) => boolean }> }
export interface Span { a: number; b: number; ina: boolean; inb: boolean }

export const plainWords = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ς/g, 'σ');
export const near = (a: number, b: number, by = 1e-7) => a === b || Number.isFinite(a - b) && Math.abs(a - b) <= by * Math.max(1, Math.abs(a), Math.abs(b));
export const NUM = String.raw`(?:[-−+]?\s*(?:\d+(?:[.,]\d+)?(?:π|e)?|\d*√\(?\d+\)?|e|π|∞|ln\s?\d+)(?:\s*[/*]\s*(?:\d+|π|e))?)`;
export const numOf = (s: string): number | null => {
  const t = s.replace(/−/g, '-').replace(/\s+/g, '').replace(/^\+/, '');
  if (/∞/.test(t)) return t.startsWith('-') ? -Infinity : Infinity;
  const v = attempt(() => { const n = parseMath(t); return plainNumber(n) ? numberOf(n, 0) : NaN; });
  return v !== null && Number.isFinite(v) ? v : null;
};
/** A number as a book writes it. */
export const show = (v: number): string => {
  if (v === Infinity) return '+\\infty';
  if (v === -Infinity) return '-\\infty';
  for (const d of [1, 2, 3, 4, 5, 6, 8, 9, 10, 12]) if (near(v * d, Math.round(v * d), 1e-9)) return d === 1 ? `${Math.round(v)}` : `${v < 0 ? '-' : ''}\\frac{${Math.abs(Math.round(v * d))}}{${d}}`;
  for (const d of [1, 2, 3, 4, 6]) { const k = (v * d) / Math.PI; if (near(k, Math.round(k), 1e-9)) { const n = Math.abs(Math.round(k)), top = `${n === 1 ? '' : n}\\pi`; return `${v < 0 ? '-' : ''}${d === 1 ? top : `\\frac{${top}}{${d}}`}`; } }
  return `${Math.round(v * 1000) / 1000}`.replace('.', '{,}');
};

/* ---------- The functions of the solution ---------- */

const DEF = /(?<![\p{L}'’′])([fghφ])\s*\(\s*x\s*\)\s*=\s*(.+)$/u;
/** The longest beginning that is a formula in x. */
export function formula(s: string, more: string[] = []): Node | null {
  const bits = s.split(/(\s+|(?=[;,]\s)|(?==))/);
  for (let k = bits.length; k > 0; k--) {
    const t = bits.slice(0, k).join('').replace(/[\s,.;:]+$/, '');
    if (!t || /=/.test(t)) continue;
    const n = attempt(() => parseMath(t));
    if (n && [...variablesIn(n)].every((v) => v === 'x' || more.includes(v))) return /^\s*[-+*/·^]/.test(bits.slice(k).join('')) ? null : n;
  }
  return null;
}
const REL_ = String.raw`(?:<=|>=|[<>≤≥=≠])`;
/** «x < 1», «0 ≤ x < 2», «x ≠ 0» as a test of a number. */
export function test(s: string): { on: (x: number) => boolean; ends: number[] } | null {
  const m = new RegExp(String.raw`^\s*(?:(${NUM})\s*(<=|<|≤)\s*)?x\s*(?:(${REL_})\s*(${NUM}))?\s*$`, 'u').exec(s);
  if (!m || (!m[1] && !m[3])) return null;
  const parts: Array<(x: number) => boolean> = [], ends: number[] = [];
  const add = (rel: string, v: number | null) => {
    if (v === null) return false;
    ends.push(v);
    parts.push({ '<': (x: number) => x < v, '<=': (x: number) => x <= v, '≤': (x: number) => x <= v, '>': (x: number) => x > v, '>=': (x: number) => x >= v, '≥': (x: number) => x >= v, '=': (x: number) => x === v, '≠': (x: number) => x !== v }[rel]!);
    return true;
  };
  if (m[1] && !add({ '<': '>', '<=': '>=', '≤': '≥' }[m[2]]!, numOf(m[1]))) return null;
  if (m[3] && !add(m[3], numOf(m[4]))) return null;
  return { on: (x) => parts.every((p) => p(x)), ends };
}
/** f(x) = { x² + 1, x < 1 ; 2x, x ≥ 1 }, however its pieces are set apart. */
export function pieces(s: string, more: string[] = []): Fn | null {
  const cond = new RegExp(String.raw`(?:\s*[,:]\s*|\s+)(?:(?:αν|για|οταν|όταν|με|if|for|when)\s+)?((?:${NUM}\s*(?:<=|<|≤)\s*)?x\s*${REL_}\s*${NUM})(?=\s*(?:$|[;,.}|\n]|και\s|ενώ\s|ή\s|and\s|-?\s*[\d√(x]))`, 'gu');
  const body = s.replace(/^\s*\{|\}\s*$/g, '').replace(/\n/g, ' ; ').replace(/([;,]|και|ενώ|and)\s*[fghφ]\s*\(\s*x\s*\)\s*=/gu, '$1 ');
  const found: Fn['pieces'] = [], joins = new Set<number>();
  let from = 0;
  for (const m of body.matchAll(cond)) {
    const text = body.slice(from, m.index).replace(/^\s*(?:[;,{|]|και\s|ενώ\s|ή\s|and\s)+\s*/u, '').trim(), c = test(m[1]);
    const n = attempt(() => parseMath(text));
    if (!c || !n || [...variablesIn(n)].some((v) => v !== 'x' && !more.includes(v))) return null;
    found.push({ node: n, on: c.on });
    for (const e of c.ends) if (Number.isFinite(e)) joins.add(e);
    from = m.index + m[0].length;
  }
  if (found.length < 2 || !/^\s*(?:[;,}.]\s*)*(?:$|\p{L}{2,}|η\s)/u.test(body.slice(from))) return null;
  return { node: null, pieces: found, joins: [...joins], at: (x) => { const p = found.find((q) => q.on(x)); return p ? numberOf(p.node, x) : NaN; } };
}
export const plainFn = (n: Node): Fn => ({ node: n, joins: [], pieces: [{ node: n, on: () => true }], at: (x) => numberOf(n, x) });

/* ---------- What is true of a function, by numbers ---------- */

const wavy = (n: Node): boolean => (n.k === 'fn' ? /sin|cos|tan|cot/.test(n.name) || wavy(n.a) : n.k === 'neg' ? wavy(n.a) : n.k === 'bin' ? wavy(n.a) || wavy(n.b) : false);
/** A number as the exact reader takes it: a fraction, or a fraction of π. */
const exact = (v: number): Node | null => {
  const whole = (k: number): Node => (k < 0 ? { k: 'neg', a: whole(-k) } : { k: 'num', n: BigInt(k), d: 1n });
  for (const [unit, name] of [[1, null], [Math.PI, 'pi'], [Math.E, 'e']] as const) for (let d = 1; d <= 24; d++) {
    const k = (v / unit) * d;
    if (!near(k, Math.round(k), 1e-9) || Math.abs(k) > 1e6) continue;
    const top: Node = name ? { k: 'bin', op: '*', a: whole(Math.round(k)), b: { k: 'const', name } as Node } : whole(Math.round(k));
    return d === 1 ? top : { k: 'bin', op: '/', a: top, b: whole(d) };
  }
  return null;
};
export /** A limit by numbers alone, for what the exact reader leaves (|x|, bounded waves). */
const trend = (n: Node, to: number, side: 1 | -1): number | null => {
  const v = (Number.isFinite(to) ? [1e-2, 1e-3, 1e-4, 1e-5].map((h) => to + side * h) : [1e2, 1e3, 1e4, 1e5].map((h) => Math.sign(to) * h)).map((x) => numberOf(n, x));
  if (!v.every(Number.isFinite)) return null;
  const d = [1, 2, 3].map((i) => Math.abs(v[i] - v[i - 1]));
  if (d[2] <= 2e-3 * Math.max(1, Math.abs(v[3])) && d[2] <= 0.5 * d[1] + 1e-9) return Math.abs(v[3] - Math.round(v[3])) < 2e-3 ? Math.round(v[3]) : v[3];
  if (v.every((q) => Math.sign(q) === Math.sign(v[3])) && [1, 2, 3].every((i) => Math.abs(v[i]) > 2 * Math.abs(v[i - 1])) && Math.abs(v[3]) > 1e3) return v[3] > 0 ? Infinity : -Infinity;
  return null;
};
/** The limit, from one side, or from both when they agree. */
export const goes = (n: Node, to: number, side: 1 | -1 | 0): number | null => {
  if (!side && Number.isFinite(to)) { const [l, r] = [goes(n, to, -1), goes(n, to, 1)]; return l !== null && r !== null && near(l, r, 1e-6) ? l : null; }
  const at = Number.isFinite(to) ? exact(to) : null, s = side || (to > 0 ? 1 : -1);
  return (Number.isFinite(to) && !at ? null : limitOf(n, to, at, s)) ?? trend(n, to, s);
};
export const inside = (x: number, s: Span) => (x > s.a || (s.ina && x === s.a)) && (x < s.b || (s.inb && x === s.b));
/** A point of the span where f has no value. */
export function gap(f: Fn, s: Span): number | null {
  const at = [...(s.ina ? [s.a] : []), ...(s.inb ? [s.b] : [])].filter(Number.isFinite);
  for (const p of f.pieces) {
    for (const n of below(p.node)) at.push(...scan((x) => { const v = numberOf(n, x); return Math.abs(v) <= 1e-13 ? 0 : v; }, wavy(n)).zeros);
  }
  at.push(...f.joins);
  const [a, b] = [Math.max(s.a, -40), Math.min(s.b, 40)];
  for (let i = 1; i < 400; i++) at.push(a + ((b - a) * i) / 400);
  for (const x of at) {
    if (!inside(x, s)) { if (!(near(x, s.a) && s.ina) && !(near(x, s.b) && s.inb)) continue; }
    const p = f.pieces.find((q) => q.on(x));
    // A hole is found a hair away from where it is.
    const hole = p && below(p.node).some((n) => Math.abs(numberOf(n, x)) < 1e-9);
    if (hole || !Number.isFinite(f.at(x))) return x;
  }
  return null;
}
/** f just beside x0. Null when it does not settle. */
export function beside(f: Fn, x0: number, side: 1 | -1): number | null {
  const p = f.pieces.find((q) => q.on(x0 + side * 1e-9)) ?? null;
  return p ? goes(p.node, x0, side) : null;
}
/** A point of the span where f jumps. */
export const jump = (f: Fn, s: Span): number | null => f.joins.find((x) => {
  if (!(x >= s.a && x <= s.b)) return false;
  const v = f.at(x), [l, r] = [x > s.a ? beside(f, x, -1) : v, x < s.b ? beside(f, x, 1) : v];
  return l !== null && r !== null && Number.isFinite(v) && (!near(l, v, 1e-6) || !near(r, v, 1e-6));
}) ?? null;
/** A point strictly inside where the graph has a corner or an upright tangent. */
export const corner = (f: Fn, s: Span): number | null => corners(f, s)[0] ?? null;
export function corners(f: Fn, s: Span): number[] {
  const at = [...f.joins];
  const roots = (n: Node): Node[] => (n.k === 'bin' ? [...roots(n.a), ...roots(n.b), ...(n.op === '^' && plainNumber(n.b) && !Number.isInteger(numberOf(n.b, 0)) ? [n.a] : [])] : n.k === 'neg' ? roots(n.a) : n.k === 'fn' ? [...(n.name === 'abs' || n.name === 'sqrt' ? [n.a] : []), ...roots(n.a)] : []);
  for (const p of f.pieces) for (const n of roots(p.node)) at.push(...scan((x) => numberOf(n, x), false).zeros);
  return at.filter((x) => {
    if (!(x > s.a + 1e-9 && x < s.b - 1e-9)) return false;
    const v = f.at(x), slope = (h: number) => (f.at(x + h) - v) / h;
    const [l1, l2, r1, r2] = [slope(-1e-4), slope(-1e-6), slope(1e-4), slope(1e-6)];
    if (![l1, l2, r1, r2].every(Number.isFinite)) return false;
    return Math.abs(l2 - r2) > 0.02 && Math.abs(l1 - l2) < 0.005 && Math.abs(r1 - r2) < 0.005 || Math.abs(l2) > 5 * Math.abs(l1) && Math.abs(l2) > 50 || Math.abs(r2) > 5 * Math.abs(r1) && Math.abs(r2) > 50;
  });
}
export const points = (s: Span, n = 160): number[] => {
  const [a, b] = [Math.max(s.a, s.b < -20 ? s.b - 40 : -20), Math.min(s.b, s.a > 20 ? s.a + 40 : 20)], w = b - a;
  return [...(s.ina && Number.isFinite(s.a) ? [s.a] : []), ...Array.from({ length: n }, (_, i) => a + (w * (i + 0.5)) / n), ...(s.inb && Number.isFinite(s.b) ? [s.b] : [])];
};
/** Two points that go the wrong way for a function that is said to rise (dir 1) or fall (dir −1). */
export function against(f: Fn, dir: 1 | -1, first: Span, second: Span = first): [number, number] | null {
  const [p, q] = [points(first), points(second)];
  const bad = (x: number, y: number) => { const [u, v] = [f.at(x), f.at(y)]; return Number.isFinite(u) && Number.isFinite(v) && dir * (v - u) < -1e-9 * Math.max(1, Math.abs(u), Math.abs(v)); };
  if (first === second) { for (let i = 0; i + 1 < p.length; i++) if (bad(p[i], p[i + 1])) return [p[i], p[i + 1]]; return null; }
  for (let i = p.length - 1; i >= 0; i -= 5) for (let j = 0; j < q.length; j += 5) if (p[i] < q[j] && bad(p[i], q[j])) return [p[i], q[j]];
  return null;
}
/** Is x0 a place where f turns? 1 a least value, −1 a greatest, 0 neither; null when the numbers do not say. */
export function turns(f: Fn, x0: number, left: boolean, right: boolean): 1 | -1 | 0 | null {
  const v = f.at(x0);
  if (!Number.isFinite(v)) return null;
  const sign = (s: 1 | -1) => { const d = [0.03, 0.01, 0.003, 0.001].map((h) => f.at(x0 + s * h) - v); if (d.some((z) => !Number.isFinite(z) || Math.abs(z) <= 1e-14 * Math.max(1, Math.abs(v)))) return null; return d.every((z) => z > 0) ? 1 as const : d.every((z) => z < 0) ? -1 as const : null; };
  const [l, r] = [left ? sign(-1) : null, right ? sign(1) : null];
  if ((left && l === null) || (right && r === null) || (!left && !right)) return null;
  return !left ? r : !right ? l : l === r ? l : 0;
}
/** How f bends just beside x0: 1 up, −1 down. */
export function bend(f: Fn, x0: number, side: 1 | -1): 1 | -1 | null {
  const all = [0.08, 0.04, 0.02].map((h) => { const c = x0 + side * h * 1.5, d = f.at(c - h) + f.at(c + h) - 2 * f.at(c); return Math.abs(d) <= 1e-13 * Math.max(1, Math.abs(f.at(c))) || !Number.isFinite(d) ? 0 : Math.sign(d); });
  return all.every((z) => z === 1) ? 1 : all.every((z) => z === -1) ? -1 : null;
}

/* ---------- What a line says, tried on numbers ---------- */

const SPAN_ = new RegExp(String.raw`([[(])\s*(${NUM})\s*[,;]\s*(${NUM})\s*([\])])`, 'gu');
export interface Seen { s: Span; at: number; end: number }
export const spansIn = (t: string): Seen[] => [...t.matchAll(SPAN_)].flatMap((m) => {
  const [a, b] = [numOf(m[2]), numOf(m[3])];
  return a !== null && b !== null && a < b ? [{ s: { a, b, ina: m[1] === '[' && Number.isFinite(a), inb: m[4] === ']' && Number.isFinite(b) }, at: m.index, end: m.index + m[0].length }] : [];
});
/** Every function a line gives a formula for: «f(x) = x², g(x) = x». */
const attempt_ = (s: string, more: string[]): Node | null => { const n = formula(s, more); if (n || !/=/.test(s) || !/^[^=]*(?<!\p{L})[fghφFGHE]\s*\(\s*x\s*\)/u.test(s)) return n; return attempt_(s.slice(s.indexOf('=') + 1), more); };
/** `more`: the letters that stand for a fixed number, in an exercise with a parameter. */
export function functionsIn(t: string, next: string[], more: string[] = []): Array<[string, Fn]> {
  const at = [...t.matchAll(more.length ? /(?<![\p{L}'’′])([fghφFGHPQ])\s*\(\s*x\s*\)\s*=(?!=)/gu : /(?<![\p{L}'’′])([fghφFGHE])\s*\(\s*x\s*\)\s*=(?!=)/gu)].filter((m) => !/[-+*/·]\s*$/.test(t.slice(0, m.index))), out: Array<[string, Fn]> = [];
  const first = at[0];
  if (!first) return out;
  const tail = t.slice(first.index + first[0].length);
  const many = at.every((m) => m[1] === first[1]) ? attempt(() => pieces([tail, ...(/^\s*\{?\s*$|[{,;]\s*$/.test(tail) || /^\s*\{/.test(tail) ? next : [])].join('\n'), more)) : null;
  if (many) return [[first[1], many]];
  at.forEach((m, k) => {
    if (out.some(([n]) => n === m[1])) return;
    // h(x) = f(x) − g(x) = e^x + x − 3: the side that can be read.
    const n = attempt_(t.slice(m.index + m[0].length, at[k + 1]?.index ?? t.length).replace(/(?:\s*(?:,|;|και|and|with|με))+\s*(?:C_?[fg]\s*)?$/u, ''), more);
    if (n) out.push([m[1], plainFn(n)]);
  });
  return out;
}

export type Test = (x: number) => boolean;
const never: Test = () => false;
/** «x < −1 ή x > 2», «0 ≤ x < 2», «x ∈ (−∞, 0) ∪ [2, +∞)», «(x + 1)/(x − 2) > 3»: the x for which it holds. */
export function setOf(text: string): Test | null {
  const t = text.trim().replace(/^\(\s*(.*[<>≤≥].*)\s*\)$/, '$1').replace(/[.,;:]+$/, '').trim();
  if (/^(?:ειναι\s+)?(?:αδυνατ|impossible|no solution|x\s*∈\s*∅)/u.test(plainWords(t))) return never;
  const or = t.split(/\s+(?:ή|η|or)\s+/u);
  if (or.length > 1) { const all = or.map(setOf); return all.every(Boolean) ? (x) => all.some((f) => f!(x)) : null; }
  const and = t.split(/\s+(?:και|and|με|with)\s+|\s*,\s+(?=[^,]*[<>≤≥≠∈=])/u);
  if (and.length > 1 && and.every((q) => /^x\s*=/.test(q))) { const all = and.map(setOf); return all.every(Boolean) ? (x) => all.some((f) => f!(x)) : null; }
  if (and.length > 1) { const all = and.map(setOf); return all.every(Boolean) ? (x) => all.every((f) => f!(x)) : null; }
  const m = /^x\s*∈\s*(.+)$/u.exec(t);
  if (m) {
    const spans = spansIn(m[1]);
    return spans.length && !spans.reduceRight((q, z) => q.slice(0, z.at) + q.slice(z.end), m[1]).replace(/[∪U\s]/g, '') ? (x) => spans.some((z) => inside(x, z.s)) : null;
  }
  const bits = t.split(/(<=|>=|[<>≤≥≠=])/).map((q) => q.trim());
  if (bits.length < 3 || bits.length % 2 === 0) return null;
  const sides = bits.filter((_, i) => i % 2 === 0).map((q) => attempt(() => parseMath(q))), rels = bits.filter((_, i) => i % 2 === 1);
  if (!sides.every((n): n is Node => n !== null && [...variablesIn(n)].every((v) => v === 'x')) || !sides.some((n) => variablesIn(n).size)) return null;
  // (1/3)^(x²−1) and (1/3)^(2x+2) are both nearly 0 far out, and still not equal.
  const power = (n: Node): boolean => (n.k === 'bin' ? n.op === '^' && variablesIn(n.b).size > 0 || power(n.a) || power(n.b) : (n.k === 'neg' || n.k === 'fn') && power(n.a)), tiny = sides.map(power);
  /** The logarithm of such a power, which does not vanish. */
  const size = (n: Node, x: number) => (n.k === 'bin' && n.op === '^' && !variablesIn(n.a).size ? numberOf(n.b, x) * Math.log(numberOf(n.a, 0)) : NaN);
  return (x) => {
    const v = sides.map((n) => numberOf(n, x));
    return v.every(Number.isFinite) && rels.every((r, i) => {
      let [a, b] = [v[i], v[i + 1]];
      if (tiny[i] && tiny[i + 1]) { const [p, q] = [size(sides[i], x), size(sides[i + 1], x)]; if (Number.isFinite(p) && Number.isFinite(q)) [a, b] = [p, q]; }
      const same = near(a, b, 1e-10); return r === '=' ? same : r === '≠' ? !same : /[<≤]/.test(r) ? (r === '<' ? a < b && !same : a < b || same) : r === '>' ? a > b && !same : a > b || same; });
  };
}
/** The first part of a sentence that says something of x. */
export function claimIn(t: string): { on: Test; text: string } | null {
  const words = t.replace(/[.;]\s+\p{L}.*$/u, '').split(/\s+/);
  for (let i = 0; i < Math.min(words.length, 14); i++) { const s = words.slice(i).join(' '), on = /[<>≤≥∈]/.test(s) ? setOf(s) : null; if (on) return { on, text: s }; }
  return null;
}
/** Points to try, with the numbers that the solution itself names. */
export const tries = (text: string): number[] => {
  const named = [...text.matchAll(/-?\s*\d+(?:[.,]\d+)?(?:\s*\/\s*\d+)?/g)].map((m) => numOf(m[0])).filter((v): v is number => v !== null && Math.abs(v) < 1e4);
  return [...new Set([...named, ...named.map((v) => -v), 0]), ...Array.from({ length: 1700 }, (_, i) => -14.703 + i * 0.01731), -97.3, -41.9, 38.7, 103.1];
};
export const agree = (a: Test, b: Test, at: number[], where: Test = () => true): boolean => at.every((x) => !where(x) || a(x) === b(x));

/** The values f takes on a span, and whether each end is one of them. Null when the numbers do not settle it. */
export function values(f: Fn, s: Span): { a: number; b: number; ina: boolean; inb: boolean } | null {
  if (gap(f, s) !== null || jump(f, s) !== null) return null;
  const [l, r] = [Math.max(s.a, Math.min(-60, s.b - 60)), Math.min(s.b, Math.max(60, s.a + 60))], n = 6000;
  const xs = [...(s.ina ? [s.a] : []), ...Array.from({ length: n }, (_, i) => l + ((r - l) * (i + 0.5)) / n), ...(s.inb ? [s.b] : []), ...f.joins.filter((x) => inside(x, s))], ys = xs.map(f.at);
  if (!ys.every(Number.isFinite)) return null;
  const ends = [s.ina ? null : { x: s.a, v: beside(f, s.a, Number.isFinite(s.a) ? 1 : -1) }, s.inb ? null : { x: s.b, v: beside(f, s.b, Number.isFinite(s.b) ? -1 : 1) }];
  if (ends.some((e) => e && e.v === null)) return null;
  const best = (dir: 1 | -1) => {
    let k = 0;
    ys.forEach((y, i) => { if (dir * y > dir * ys[k]) k = i; });
    // Closer to the turning point.
    let [p, q] = [Math.max(l, xs[k] - (r - l) / n), Math.min(r, xs[k] + (r - l) / n)], v = ys[k];
    for (let i = 0; i < 60; i++) { const [m1, m2] = [p + (q - p) / 3, q - (q - p) / 3]; if (dir * f.at(m1) > dir * f.at(m2)) q = m2; else p = m1; const w = f.at((p + q) / 2); if (inside((p + q) / 2, s) && dir * w > dir * v) v = w; }
    const lim = ends.flatMap((e) => (e ? [e.v!] : [])).reduce((z, w) => (dir * w > dir * z ? w : z), -dir * Infinity);
    if (!Number.isFinite(lim) && lim === dir * Infinity) return { v: lim, in: false };
    if (dir * lim > dir * v + 1e-12 * Math.max(1, Math.abs(v))) return { v: lim, in: false };
    return near(lim, v, 1e-7) ? null : { v, in: true };
  };
  const [hi, lo] = [best(1), best(-1)];
  return hi && lo ? { a: lo.v, b: hi.v, ina: lo.in, inb: hi.in } : null;
}

const JOIN = /\s*(?:⇔|⇒|=>|→(?=\s*[fghFG]))\s*|\s*[,;·]\s+|\s+(?:και|ενώ|αφού|άρα|οπότε|επειδή|γιατί|διότι|δηλαδή|and|while|since|so|because)\s+/u;
/** A line that says only things that hold: f(0) = 0² = 0, f([2, 5]) = [−4, 5]. True statements are no mistake, whatever stands above them. */
export function holds(t: string, fns: Map<string, Fn>): boolean {
  let seen = 0, any = false;
  for (const part of t.replace(/[.;]\s*$/, '').split(JOIN)) {
    if (!/[=<>≤≥≈]/.test(part)) { if (/[∈→]/.test(part)) return false; continue; }
    const own = /^(.*?)(?<!\p{L})([fghφFG])\s*\(\s*([[(].*[\])])\s*\)\s*=\s*([[(].*[\])])$/u.exec(part);
    if (own) {
      const f = fns.get(own[2]), [d, v] = [spansIn(own[3])[0], spansIn(own[4])[0]], got = f && d && v && values(f, d.s);
      if (!got || !near(got.a, v.s.a, 1e-6) || !near(got.b, v.s.b, 1e-6) || got.ina !== v.s.ina || got.inb !== v.s.inb) return false;
      seen++; continue;
    }
    let bad = false, used = false;
    const s = part.replace(/^(?:[\p{L}.΄'’]{3,}\s+|[Ηη]\s+)+(?=\S)/u, '').replace(/(?<!\p{L})([fghφFG])\s*\(\s*([^()x]*)\s*\)/gu, (_m, name: string, arg: string) => { const f = fns.get(name), x = numOf(arg), v = f && x !== null ? f.at(x) : NaN; if (!Number.isFinite(v)) bad = true; used = true; return `(${v < 0 ? '-' : ''}${Math.abs(v).toFixed(12)})`; });
    if (bad) return false;
    const bits = s.split(/(<=|>=|[=<>≤≥≈])/).map((q) => q.trim()), v = bits.filter((_, i) => i % 2 === 0).map((q) => attempt(() => { const n = parseMath(q); return plainNumber(n) ? numberOf(n, 0) : NaN; }) ?? NaN);
    if (v.length < 2 || !v.every(Number.isFinite)) return false;
    if (!bits.filter((_, i) => i % 2 === 1).every((r, i) => { const [a, b] = [v[i], v[i + 1]], same = near(a, b, 1e-9); return r === '=' ? same : r === '≈' ? near(a, b, 6e-3) : /[<≤]/.test(r) ? (r === '<' ? a < b && !same : a < b || same) : r === '>' ? a > b && !same : a > b || same; })) return false;
    if (used) seen++;
    any = true;
  }
  return any && seen > 0;
}
