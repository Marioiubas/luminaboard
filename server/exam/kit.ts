/** What the question makers of all subjects share. */
import { createHash } from 'node:crypto';
import { seeded } from '../../shared/lab/models2';
import { sameFormula, type Span } from '../../shared/exam/answers';
import { usable, type Slip } from '../../shared/exam/slips';
import type { ExamItem, ExamReading } from '../../shared/exam/types';

export class Rand {
  private next: () => number;
  /** The paper's number, for parts that go together; 0 outside a paper. */
  paper = 0;
  constructor(seed: number) {
    this.next = seeded(seed);
    // Neighbouring numbers must not begin alike.
    for (let i = 0; i < 5; i++) this.next();
  }
  int(a: number, b: number): number { return a + Math.floor(this.next() * (b - a + 1)); }
  pick<T>(xs: readonly T[]): T { return xs[Math.floor(this.next() * xs.length)]; }
  mix<T>(xs: readonly T[]): T[] {
    const a = [...xs];
    for (let i = a.length - 1; i > 0; i--) { const j = this.int(0, i); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
}

export interface Criterion { text: string; marks: number }
export type Key =
  | { k: 'choice'; right: number; /** What to say for each option, in the order shown. */ slips?: string[] }
  | { k: 'truth'; right: boolean[]; why: string[] }
  | { k: 'match'; right: number[] }
  | { k: 'number'; v: number; tol: number; slips?: Slip<number>[] }
  | { k: 'numbers'; v: number[] }
  | { k: 'formula'; src: string; slips?: Slip<string>[] }
  | { k: 'set'; v: Span[]; loose: boolean; slips?: Slip<Span[]>[] }
  | { k: 'code' }
  /** Accepted spellings for each field. With `from` it is a sentence turned round: the order is free, and the words that had to change count. */
  | { k: 'words'; want: string[][]; from?: string; greek?: boolean; /** Chemical formulas and names. */ chem?: boolean }
  | { k: 'written'; criteria: Criterion[] };

/** An item with its answer. `answer` and `how` are shown after handing in. */
export interface Made {
  item: Omit<ExamItem, 'id'>;
  key: Key;
  answer: string;
  how?: string;
  /** The second half of the item before it: Β1α and Β1β. */
  tied?: boolean;
  /** The permanent ids of the questions of ours it was made from. Stays on the server. */
  from?: string[];
}
export interface MadeQuestion { stem?: string; code?: string; reading?: ExamReading; second?: ExamReading; items: Made[] }

/** Makes one question. The marks of its items add up to `marks`. */
export interface Maker { id: string; marks: number; at: string[]; make: (r: Rand) => MadeQuestion; /** How many questions it is worth in a list, when it has many of one kind. */ count?: number }
export interface Statement { at: string; text: string; right: boolean; why: string; /** The id of the statement of practice it says again in other words. */ same?: string }
/** Short, and another for any other words. */
export const idOf = (...parts: unknown[]) => createHash('sha256').update(JSON.stringify(parts)).digest('base64url').slice(0, 16);
/** The id of a line in a table of words, pairs or terms: these are known by what they say, as statements are. */
export const lineId = (kind: string, ...words: string[]): string => `${kind}-${idOf(...words)}`;
/** A statement is its words: other words are another statement. */
export const statementId = (s: Statement): string => idOf('s', s.at, s.text, s.right, s.why);

/* ---------- Writing numbers ---------- */

/** A number the way the books write it, with a decimal comma. */
export const n = (v: number, digits = 4): string => String(Number(v.toFixed(digits)) + 0).replace('.', ',');
/** The same inside a formula. */
export const nt = (v: number, digits = 4): string => n(v, digits).replace(',', '{,}');
export const frac = (a: number, b: number): string => {
  const g = gcd(Math.abs(a), Math.abs(b)) || 1;
  const p = (a / g) * Math.sign(b), q = Math.abs(b / g);
  return q === 1 ? `${p}` : `${p < 0 ? '-' : ''}\\frac{${Math.abs(p)}}{${q}}`;
};
export const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
/** « + 3», « - 3» or nothing. */
export const plus = (v: number): string => (v === 0 ? '' : v > 0 ? ` + ${nt(v)}` : ` - ${nt(-v)}`);
/** A coefficient before a letter: x, -x, 3x. */
export const co = (v: number, x: string): string => (v === 0 ? '' : v === 1 ? x : v === -1 ? `-${x}` : `${nt(v)}${x}`);
export const coPlus = (v: number, x: string): string => (v === 0 ? '' : v > 0 ? ` + ${co(v, x)}` : ` - ${co(-v, x)}`);
/** e^a in TeX; e^0 = 1 and e^1 = e. */
export const eTo = (a: number | string): string => (a === 0 ? '1' : a === 1 ? 'e' : `e^{${typeof a === 'number' ? nt(a) : a}}`);
export const span = (s: Span): string => `${s[2] ? '[' : '('}${s[0] === -Infinity ? '-\\infty' : nt(s[0])}, ${s[1] === Infinity ? '+\\infty' : nt(s[1])}${s[3] ? ']' : ')'}`;

/** √n with the square taken out: 3√2. */
export const root = (v: number): string => {
  let out = 1, left = v;
  for (let k = Math.floor(Math.sqrt(v)); k > 1; k--) if (left % (k * k) === 0) { out *= k; left /= k * k; }
  return left === 1 ? `${out}` : `${out === 1 ? '' : out}\\sqrt{${left}}`;
};

/* ---------- Items ---------- */

type Base = { at: string | string[]; marks: number; ask: string; /** The permanent id of the question it is, or of each thing drawn for it. */ id?: string | string[] };
const source = (b: Base): { from?: string[] } => (b.id ? { from: [b.id].flat() } : {});
const some = <T>(slips: T[] | undefined) => (slips?.length ? { slips } : {});
/** Slips unlike the right answer and unlike the ones before: with some numbers two mistakes lead to the same place. */
const apart = <T>(slips: Slip<T>[] | undefined, right: T, same: (a: T, b: T) => boolean) =>
  slips?.reduce<Slip<T>[]>((out, s) => (same(s[0], right) || out.some((o) => same(s[0], o[0])) ? out : [...out, s]), []);
const sameSrc = (a: string, b: string) => sameFormula(a, b).same === true;
const sameSpans = (a: Span[], b: Span[]) => a.length === b.length && a.every((s, i) => s.every((x, j) => x === b[i][j]));
/** `slips`: the answers usual mistakes lead to, from the same numbers, and what to say about each. One that gives the right answer this time is left out. */
export const num = (b: Base & { v: number; tex?: string; unit?: string; label?: string; tol?: number; how?: string; slips?: Slip<number>[] }): Made => ({
  item: { at: b.at, marks: b.marks, ask: b.ask, kind: 'number', ...(b.unit ? { unit: b.unit } : {}), ...(b.label ? { label: b.label } : {}) },
  key: { k: 'number', v: b.v, tol: b.tol ?? 0, ...some(usable(b.slips, b.v, b.tol)) }, answer: `$${b.tex ?? nt(b.v)}$${b.unit ? ` ${b.unit}` : ''}`, how: b.how, ...source(b),
});
/** Several numbers in a given order. */
export const list = (b: Base & { v: number[]; how?: string }): Made => ({
  item: { at: b.at, marks: b.marks, ask: b.ask, kind: 'numbers' }, key: { k: 'numbers', v: b.v }, answer: b.v.map((x) => n(x)).join(' '), how: b.how, ...source(b),
});
export const formula = (b: Base & { src: string; tex: string; label?: string; how?: string; slips?: Slip<string>[] }): Made => ({
  item: { at: b.at, marks: b.marks, ask: b.ask, kind: 'formula', ...(b.label ? { label: b.label } : {}) },
  key: { k: 'formula', src: b.src, ...some(apart(b.slips, b.src, sameSrc)) }, answer: `$${b.label ? `${b.label} ` : ''}${b.tex}$`, how: b.how, ...source(b),
});
export const set = (b: Base & { v: Span[]; tex?: string; loose?: boolean; how?: string; slips?: Slip<Span[]>[] }): Made => ({
  item: { at: b.at, marks: b.marks, ask: b.ask, kind: 'set' },
  key: { k: 'set', v: b.v, loose: b.loose ?? false, ...some(apart(b.slips, b.v, sameSpans)) }, answer: `$${b.tex ?? (b.v.map(span).join(b.loose ? '\\ \\text{και}\\ ' : ' \\cup ') || '\\varnothing')}$`, how: b.how, ...source(b),
});
export const written = (b: Base & { criteria: Array<[string, number]>; how?: string; typed?: ExamItem['typed'] }): Made => ({
  item: { at: b.at, marks: b.marks, ask: b.ask, kind: 'written', ...(b.typed ? { typed: b.typed } : {}) },
  key: { k: 'written', criteria: b.criteria.map(([text, marks]) => ({ text, marks })) }, answer: '', how: b.how, ...source(b),
});
/** The right option is written first; the order is mixed here. `slips`: what to say for each wrong option, in the order written; '' for nothing. */
export function choice(r: Rand, b: Base & { options: string[]; how?: string; keep?: boolean; slips?: string[] }): Made {
  const order = b.keep ? b.options.map((_, i) => i) : r.mix(b.options.map((_, i) => i));
  const right = order.indexOf(0);
  return { item: { at: b.at, marks: b.marks, ask: b.ask, kind: 'choice', options: order.map((i) => b.options[i]) }, key: { k: 'choice', right, ...(b.slips ? { slips: order.map((i) => (i ? b.slips![i - 1] ?? '' : '')) } : {}) }, answer: b.options[0], how: b.how, ...source(b) };
}
export function truth(r: Rand, pool: Statement[], marks: number, count = 5, ask = 'Χαρακτηρίστε τις προτάσεις που ακολουθούν ως Σωστές ή Λανθασμένες.'): Made {
  // Never all right or all wrong, and no section twice while there is another.
  let picked: Statement[] = [];
  for (let i = 0; i < 40; i++) {
    const seen = new Set<string>();
    const mixed = r.mix(pool);
    picked = [...mixed.filter((s) => !seen.has(s.at) && seen.add(s.at)), ...mixed].filter((s, j, a) => a.indexOf(s) === j).slice(0, count);
    if (picked.length < 2 || (picked.some((s) => s.right) && picked.some((s) => !s.right)) || pool.every((s) => s.right === pool[0].right)) break;
  }
  return {
    item: { at: picked.map((s) => s.at), marks, ask, kind: 'truth', statements: picked.map((s) => s.text) },
    key: { k: 'truth', right: picked.map((s) => s.right), why: picked.map((s) => s.why) }, answer: '', from: picked.map((s) => s.same ?? statementId(s)),
  };
}
export function match(r: Rand, b: Base & { pairs: Array<[string, string]>; extra?: string[]; how?: string }): Made {
  const right = r.mix([...b.pairs.map((p) => p[1]), ...(b.extra ?? [])]);
  return {
    item: { at: b.at, marks: b.marks, ask: b.ask, kind: 'match', left: b.pairs.map((p) => p[0]), right },
    key: { k: 'match', right: b.pairs.map((p) => right.indexOf(p[1])) }, answer: '', how: b.how, ...source(b),
  };
}
/** Puts the permanent id of a question on what it made, where nothing finer is known. */
const tagged = (m: Made, id: string): Made => (m.from ? m : { ...m, from: [id] });
type Making = Made | Made[] | MadeQuestion;
export const sourced = <T extends Making>(id: string, made: T): T =>
  (Array.isArray(made) ? made.map((m) => tagged(m, id)) : 'items' in made ? { ...made, items: made.items.map((m) => tagged(m, id)) } : tagged(made, id)) as T;
/** A question for practice on one section. The id is given once and never to another question: it is how the question is found again inside a whole paper. */
export interface Single { id: string; at: string; make: (r: Rand) => MadeQuestion }
/** Questions written as functions: everything they make says which of them made it. */
export const named = <M extends Making, T extends { id: string; make: (r: Rand) => M }>(all: T[]): T[] => all.map((q) => ({ ...q, make: (r: Rand) => sourced(q.id, q.make(r)) }));
export const S = (at: string, right: boolean, text: string, why: string): Statement => ({ at, text, right, why });
