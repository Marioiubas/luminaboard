import type { Node } from './equivalence';

/**
 * Exact algebra for functions of one variable: fractions of polynomials in x and in "atoms" (√2, e^x,
 * ln x, συνx, π …) with BigInt coefficients. Nothing here is rounded, so "is this zero?" has an answer.
 *
 * Atoms keep the relations a Λύκειο exercise needs: e^a·e^b = e^(a+b), (√u)² = u, ln(ab) for numbers,
 * ημ² + συν² = 1. What it cannot hold (absolute values, cube roots) throws `Beyond`.
 */
export class Beyond extends Error {}

export interface Q { n: bigint; d: bigint }
const babs = (x: bigint) => (x < 0n ? -x : x);
const SAFE = 2n ** 53n, HUGE = 10n ** 60n;
/** This runs hundreds of thousands of times for one solution: numbers that fit are worked as plain whole numbers, which is just as exact. */
const bgcd = (a: bigint, b: bigint): bigint => {
  if (a < 0n) a = -a;
  if (b < 0n) b = -b;
  while (b >= SAFE || a >= SAFE && b) { const t = a % b; a = b; b = t; }
  if (a >= SAFE) return a;
  let u = Number(a), v = Number(b);
  while (v) { const t = u % v; u = v; v = t; }
  return BigInt(u);
};
export function q(n: bigint | number, d: bigint | number = 1n): Q {
  let a = BigInt(n), b = BigInt(d);
  if (b === 0n) throw new Beyond('division by zero');
  if (b < 0n) { a = -a; b = -b; }
  if (b !== 1n) { const g = bgcd(a, b); if (g > 1n) { a /= g; b /= g; } }
  if (a > HUGE || b > HUGE) throw new Beyond('numbers too large');
  return { n: a, d: b };
}
export const qAdd = (a: Q, b: Q) => q(a.n * b.d + b.n * a.d, a.d * b.d);
export const qMul = (a: Q, b: Q) => q(a.n * b.n, a.d * b.d);
export const qInv = (a: Q) => q(a.d, a.n);
export const qNeg = (a: Q): Q => ({ n: -a.n, d: a.d });
export const qNum = (a: Q) => Number(a.n) / Number(a.d);
const qZero = (a: Q) => a.n === 0n;
const qIs = (a: Q, v: number) => a.d === 1n && a.n === BigInt(v);

/* ---------- Atoms ---------- */

export type AtomKind = 'x' | 'pi' | 'exp' | 'ln' | 'sqrt' | 'sin' | 'cos';
export interface Atom { id: string; kind: AtomKind; u?: El; /** Has the variable in it. */ x: boolean; order: number }
/** Atoms of the exercise being worked. Emptied between exercises. */
let atoms = new Map<string, Atom>();
/** An exercise that would keep the page waiting is given up. */
let until = Infinity;
/**
 * What comes out after the time is over is not trusted: some step inside may have been cut short and
 * taken for "no" (no such root, not equal). `partly`: the caller looks at late() itself and keeps what was ready.
 */
export function fresh<T>(work: () => T, ms = 4000, partly = false): T {
  const had = [atoms, until] as const;
  atoms = new Map();
  until = Date.now() + ms;
  try {
    const out = work();
    if (!partly && late()) throw new Beyond('time');
    return out;
  } finally { [atoms, until] = had; }
}
/**
 * The same emptying, with no clock of its own. What one solution left in the table changed what was found in the
 * next one on the server, which keeps running (the page starts a new worker for every check).
 */
export function apart<T>(work: () => T): T {
  const had = atoms;
  atoms = new Map();
  try { return work(); } finally { atoms = had; }
}
/** The time for this exercise is over: nothing more can be worked out. */
export const late = () => over(until);
let stops = 0;
/** Whether that moment has passed. Counted: see `stopped`. */
export function over(when: number): boolean { const is = Date.now() > when; if (is) stops++; return is; }
/** How many times something had to stop before it was done. What is said after that rests on half the work. */
export const stopped = () => stops;
export const atomOf = (id: string): Atom => atoms.get(id)!;
const ORDER: Record<AtomKind, number> = { pi: 0, sqrt: 1, ln: 2, x: 3, sin: 4, cos: 5, exp: 6 };
function atom(kind: AtomKind, u?: El): string {
  const id = u ? `${kind}(${keyOf(u)})` : kind;
  if (!atoms.has(id)) {
    if (atoms.size > 120) throw new Beyond('too many different functions');
    atoms.set(id, { id, kind, u, x: kind === 'x' || Boolean(u && hasX(u)), order: ORDER[kind] });
  }
  return id;
}

/* ---------- Polynomials in the atoms ---------- */

/** Powers of a term, by atom. e^… may have fractional powers; everything else whole ones. */
export type Powers = Array<[string, Q]>;
export interface Term { c: Q; m: Powers }
export type Poly = Map<string, Term>;
/** num/den, with no common factor and the first coefficient of den equal to 1. */
export interface El { num: Poly; den: Poly }

const monoKey = (m: Powers) => m.map(([id, e]) => `${id}^${e.n}/${e.d}`).join('·');
const sortMono = (m: Powers) => m.filter(([, e]) => !qZero(e)).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
const term = (c: Q, m: Powers = []): Poly => (qZero(c) ? new Map() : new Map([[monoKey(m), { c, m }]]));
const MAX_TERMS = 160;

function put(p: Poly, c: Q, m: Powers) {
  const k = monoKey(m);
  const had = p.get(k);
  const next = had ? qAdd(had.c, c) : c;
  if (qZero(next)) p.delete(k);
  else p.set(k, { c: next, m });
  if (p.size > MAX_TERMS) throw new Beyond('the expression grows too large');
}
function mulMono(a: Powers, b: Powers): Powers {
  const by = new Map(a.map(([id, e]) => [id, e] as const));
  for (const [id, e] of b) by.set(id, by.has(id) ? qAdd(by.get(id)!, e) : e);
  return sortMono([...by]);
}
export const pAdd = (a: Poly, b: Poly, k: Q = q(1)): Poly => {
  const out: Poly = new Map(a);
  for (const t of b.values()) put(out, qMul(t.c, k), t.m);
  return out;
};
const pScale = (a: Poly, k: Q): Poly => (qZero(k) ? new Map() : new Map([...a].map(([key, t]) => [key, { c: qMul(t.c, k), m: t.m }])));
/** Without the relations (√u)² = u and συν² = 1 − ημ²: what the greatest common divisor needs. */
function pMulFree(a: Poly, b: Poly): Poly {
  const out: Poly = new Map();
  for (const s of a.values()) for (const t of b.values()) put(out, qMul(s.c, t.c), mulMono(s.m, t.m));
  return out;
}
const pOne = () => term(q(1));
const pIsOne = (p: Poly) => p.size === 1 && p.has('') && qIs(p.get('')!.c, 1);
export const pConst = (p: Poly): Q | null => (p.size === 0 ? q(0) : p.size === 1 && p.has('') ? p.get('')!.c : null);
export const pAtoms = (p: Poly): string[] => [...new Set([...p.values()].flatMap((t) => t.m.map(([id]) => id)))];

/** As a polynomial of one atom: power → coefficient. */
export function byAtom(p: Poly, id: string): Map<number, Poly> {
  const out = new Map<number, Poly>();
  for (const t of p.values()) {
    const e = t.m.find(([a]) => a === id)?.[1] ?? q(0);
    if (e.d !== 1n) throw new Beyond('fractional power');
    const k = Number(e.n);
    if (!out.has(k)) out.set(k, new Map());
    put(out.get(k)!, t.c, t.m.filter(([a]) => a !== id));
  }
  return out;
}
const degree = (p: Map<number, Poly>) => Math.max(...p.keys());
const powerOf = (id: string, k: number): Poly => term(q(1), k ? [[id, q(k)]] : []);

/** a/b when it leaves nothing. */
function pDivide(a: Poly, b: Poly): Poly | null {
  if (!a.size) return new Map();
  const c = pConst(b);
  if (c) return pScale(a, qInv(c));
  const id = pAtoms(b)[0];
  const db = byAtom(b, id), n = degree(db), lead = db.get(n)!;
  let rest = a;
  const out: Poly = new Map();
  for (let i = 0; i < 60 && rest.size; i++) {
    const da = byAtom(rest, id), m = degree(da);
    if (m < n) return null;
    const part = pDivide(da.get(m)!, lead);
    if (!part) return null;
    const step = pMulFree(part, powerOf(id, m - n));
    for (const t of step.values()) put(out, t.c, t.m);
    rest = pAdd(rest, pMulFree(step, b), q(-1));
  }
  return rest.size ? null : out;
}

/** Rational content, with the sign of a fixed term. */
function numberContent(p: Poly): Q {
  let n = 0n, d = 1n;
  for (const t of p.values()) { n = bgcd(n, t.c.n); d = (d / bgcd(d, t.c.d)) * t.c.d; }
  const first = [...p.keys()].sort()[p.size - 1];
  return q(p.get(first)!.c.n < 0n ? -n : n, d);
}
const primitive = (p: Poly) => (p.size ? pScale(p, qInv(numberContent(p))) : p);

export function pGcd(a: Poly, b: Poly, depth = 0): Poly {
  if (!a.size) return primitive(b);
  if (!b.size) return primitive(a);
  if (pConst(a) || pConst(b)) return pOne();
  if (depth > 12) throw new Beyond('the expression grows too large');
  const inB = new Set(pAtoms(b));
  const all = pAtoms(a);
  const id = all.find((x) => inB.has(x));
  // An atom only one of them has cannot be in the divisor: look at its coefficients.
  const alone = all.find((x) => !inB.has(x));
  if (alone) return [...byAtom(a, alone).values()].reduce((g, c) => pGcd(g, c, depth + 1), b);
  const only = pAtoms(b).find((x) => !all.includes(x));
  if (only) return [...byAtom(b, only).values()].reduce((g, c) => pGcd(g, c, depth + 1), a);
  if (!id) return pOne();
  const content = (p: Poly) => [...byAtom(p, id).values()].reduce((g, c) => pGcd(g, c, depth + 1), new Map() as Poly);
  const [ca, cb] = [content(a), content(b)];
  let u = pDivide(primitive(a), ca)!, v = pDivide(primitive(b), cb)!;
  if (degree(byAtom(u, id)) < degree(byAtom(v, id))) [u, v] = [v, u];
  for (let i = 0; i < 40; i++) {
    let r = u;
    const dv = byAtom(v, id), n = degree(dv), lead = dv.get(n)!;
    if (n === 0) { u = pOne(); break; }
    while (r.size) {
      const dr = byAtom(r, id), m = degree(dr);
      if (m < n) break;
      r = pAdd(pMulFree(r, lead), pMulFree(pMulFree(dr.get(m)!, powerOf(id, m - n)), v), q(-1));
    }
    if (!r.size) { u = v; break; }
    const c = content(r);
    [u, v] = [v, primitive(pDivide(r, c)!)];
  }
  return primitive(pMulFree(pDivide(primitive(u), content(u))!, pGcd(ca, cb, depth + 1)));
}

/* ---------- Elements ---------- */

export const ZERO: El = { num: new Map(), den: pOne() };
export const num = (n: number | bigint | Q, d: number | bigint = 1): El => ({ num: term(typeof n === 'object' ? n : q(n, d)), den: pOne() });
export const ONE = num(1);
export const keyOf = (e: El): string => {
  const show = (p: Poly) => [...p].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, t]) => `${t.c.n}/${t.c.d}${k && `*${k}`}`).join('+') || '0';
  return pIsOne(e.den) ? show(e.num) : `(${show(e.num)})/(${show(e.den)})`;
};
export const isZero = (e: El) => e.num.size === 0;
export const same = (a: El, b: El) => isZero(sub(a, b));
export const hasX = (e: El) => [...pAtoms(e.num), ...pAtoms(e.den)].some((id) => id === 'x' || atomOf(id).x);
export const asQ = (e: El): Q | null => (pIsOne(e.den) ? pConst(e.num) : null);
const gen = (id: string, e: Q = q(1)): El => ({ num: term(q(1), [[id, e]]), den: pOne() });
export const X = (): El => gen(atom('x'));
export const PI = (): El => gen(atom('pi'));

/** (√u)² = u and συν²u = 1 − ημ²u. */
function relate(p: Poly): El {
  for (const t of p.values()) for (const [id, e] of t.m) {
    const a = atomOf(id);
    if ((a.kind !== 'sqrt' && a.kind !== 'cos') || (e.n < 2n && e.n > -2n)) continue;
    // One atom at a time: p = Σ c_k·a^k.
    const square = a.kind === 'sqrt' ? a.u! : sub(ONE, pow(gen(atom('sin', a.u)), 2));
    let out = ZERO;
    for (const [k, c] of byAtom(p, id)) {
      const half = Math.floor(k / 2);
      out = add(out, mul(mul(relate(c), pow(square, half)), k - 2 * half ? gen(id) : ONE));
    }
    return out;
  }
  return { num: p, den: pOne() };
}

/** Brings num/den to its one form. */
function tidy(n: Poly, d: Poly): El {
  if (late()) throw new Beyond('time');
  if (!d.size) throw new Beyond('division by zero');
  if (!n.size) return ZERO;
  // Fractional and negative powers of e: scale the powers, clear, divide, scale back.
  const scale = new Map<string, bigint>(), low = new Map<string, Q>();
  for (const p of [n, d]) for (const t of p.values()) for (const [id, e] of t.m) if (e.d !== 1n) scale.set(id, ((scale.get(id) ?? 1n) / bgcd(scale.get(id) ?? 1n, e.d)) * e.d);
  for (const id of new Set([...pAtoms(n), ...pAtoms(d)])) {
    for (const p of [n, d]) for (const t of p.values()) {
      const e = t.m.find(([a]) => a === id)?.[1] ?? q(0);
      const had = low.get(id);
      if (!had || e.n * had.d < had.n * e.d) low.set(id, e);
    }
  }
  const move = (p: Poly, up: boolean): Poly => {
    const out: Poly = new Map();
    for (const t of p.values()) {
      const by = new Map(t.m);
      if (up) for (const [id, e] of low) by.set(id, qAdd(by.get(id) ?? q(0), qNeg(e)));
      put(out, t.c, sortMono([...by].map(([id, e]) => [id, qMul(e, up ? q(scale.get(id) ?? 1n) : q(1n, scale.get(id) ?? 1n))])));
    }
    return out;
  };
  n = move(n, true);
  d = move(d, true);
  const g = pGcd(n, d);
  if (!pConst(g)) { n = pDivide(n, g)!; d = pDivide(d, g)!; }
  n = move(n, false);
  d = move(d, false);
  // No roots below the line, when that brings no new excluded point: numbers, or a root alone.
  for (const id of pAtoms(d)) {
    const a = atomOf(id);
    if (a.kind !== 'sqrt') continue;
    const parts = byAtom(d, id);
    const alone = parts.size === 1;
    if (!alone && pAtoms(d).some((k) => atomOf(k).x)) continue;
    const other = alone ? gen(id).num : pAdd(parts.get(0) ?? new Map(), pMulFree(parts.get(1)!, gen(id).num), q(-1));
    const [top, bottom] = [relate(pMulFree(n, other)), relate(pMulFree(d, other))];
    return div(top, bottom);
  }
  const c = numberContent(d);
  return { num: pScale(n, qInv(c)), den: pScale(d, qInv(c)) };
}

export const neg = (a: El): El => ({ num: pScale(a.num, q(-1)), den: a.den });
export function add(a: El, b: El): El {
  if (isZero(a)) return b;
  if (isZero(b)) return a;
  if (pIsOne(a.den) && pIsOne(b.den)) return { num: pAdd(a.num, b.num), den: a.den };
  return tidy(pAdd(pMulFree(a.num, b.den), pMulFree(b.num, a.den)), pMulFree(a.den, b.den));
}
export const sub = (a: El, b: El): El => add(a, neg(b));
export function mul(a: El, b: El): El {
  if (isZero(a) || isZero(b)) return ZERO;
  const [n, d] = [pMulFree(a.num, b.num), pMulFree(a.den, b.den)];
  const [rn, rd] = [relate(n), relate(d)];
  if (pIsOne(rn.den) && pIsOne(rd.den)) return tidy(rn.num, rd.num);
  return tidy(pMulFree(rn.num, rd.den), pMulFree(rn.den, rd.num));
}
export function div(a: El, b: El): El {
  if (isZero(b)) throw new Beyond('division by zero');
  return mul(a, tidy(b.den, b.num));
}
export function pow(a: El, k: number): El {
  if (!Number.isInteger(k) || Math.abs(k) > 24) throw new Beyond('power too large');
  if (k < 0) return pow(div(ONE, a), -k);
  let out = ONE;
  for (let i = 0; i < k; i++) out = mul(out, a);
  return out;
}

/* ---------- Functions ---------- */

function primes(n: bigint): Array<[bigint, number]> {
  const out: Array<[bigint, number]> = [];
  for (let p = 2n; p * p <= n; p++) {
    let k = 0;
    while (n % p === 0n) { n /= p; k++; }
    if (k) out.push([p, k]);
    if (p > 4000n) throw new Beyond('numbers too large');
  }
  if (n > 1n) out.push([n, 1]);
  return out;
}

export function exp(u: El): El {
  if (!pIsOne(u.den)) return isZero(u) ? ONE : gen(atom('exp', u));
  let out = ONE;
  for (const t of u.num.values()) {
    // e^(k·ln v) = v^k for a whole k and a number v.
    const only = t.m.length === 1 && t.m[0][1].n === 1n && t.m[0][1].d === 1n ? atomOf(t.m[0][0]) : null;
    if (only?.kind === 'ln' && t.c.d === 1n && babs(t.c.n) <= 24n) out = mul(out, pow(only.u!, Number(t.c.n)));
    else if (only?.kind === 'ln' && t.c.d === 2n && !only.x) out = mul(out, pow(sqrt(only.u!), Number(t.c.n)));
    else out = mul(out, tidy(term(q(1), [[atom('exp', { num: term(q(1), t.m), den: pOne() }), t.c]]), pOne()));
  }
  return out;
}

export function ln(u: El): El {
  const v = hasX(u) ? 1 : valueOf(u, 0);
  if (isZero(u) || v < 0) throw new Beyond('logarithm of a number that is not positive');
  let out = ZERO;
  const number = (n: bigint, k: number) => { for (const [p, e] of primes(n)) out = add(out, mul(num(k * e), gen(atom('ln', num(p))))); };
  const c = numberContent(u.num);
  let rest: El = { num: pScale(u.num, qInv(c)), den: u.den };
  if (c.n > 0n) { number(c.n, 1); number(c.d, -1); } else rest = u;
  // Powers of e come out.
  for (const [p, sign] of [[rest.num, 1], [rest.den, -1]] as Array<[Poly, number]>) {
    if (p.size !== 1) continue;
    for (const [id, e] of [...p.values()][0].m) {
      if (atomOf(id).kind !== 'exp') continue;
      out = add(out, mul(num(q(BigInt(sign) * e.n, e.d)), atomOf(id).u!));
      const back = tidy(term(q(1), [[id, qNeg(qMul(e, q(sign)))]]), pOne());
      rest = mul(rest, back);
    }
  }
  if (same(rest, ONE)) return out;
  // ln(1/v) = −ln v; ln √v = ½ ln v.
  if (pConst(rest.num) && qIs(pConst(rest.num)!, 1)) return sub(out, ln({ num: rest.den, den: pOne() }));
  if (pIsOne(rest.den) && rest.num.size === 1) {
    const { m, c: k } = [...rest.num.values()][0];
    if (qIs(k, 1) && m.length === 1 && atomOf(m[0][0]).kind === 'sqrt' && qIs(m[0][1], 1)) return add(out, mul(num(1, 2), ln(atomOf(m[0][0]).u!)));
  }
  return add(out, gen(atom('ln', rest)));
}

export function sqrt(u: El): El {
  if (isZero(u)) return ZERO;
  if (!hasX(u) && valueOf(u, 0) < 0) throw new Beyond('root of a negative number');
  if (!pIsOne(u.den)) {
    // √(a/b) = √(ab)/b needs b > 0: for numbers it can be arranged, for functions it stays as it is.
    if (hasX(u)) return gen(atom('sqrt', u));
    const s = valueOf({ num: u.den, den: pOne() }, 0) < 0 ? -1 : 1;
    const d: El = { num: pScale(u.den, q(s)), den: pOne() };
    return div(sqrt(mul({ num: pScale(u.num, q(s)), den: pOne() }, d)), d);
  }
  const c = numberContent(u.num);
  const size = q(babs(c.n), c.d);
  let out = 1n, left: El = ONE;
  for (const [p, k] of primes(size.n * size.d)) {
    out *= p ** BigInt(Math.floor(k / 2));
    if (k % 2) left = mul(left, gen(atom('sqrt', num(p))));
  }
  let rest: Poly = pScale(u.num, qInv(size));
  let front = mul(num(q(out, size.d)), left);
  // Even powers of positive things come out: √(e^(2x)) = e^x, √(π²) = π.
  if (rest.size === 1) {
    const { m, c: k } = [...rest.values()][0];
    if (k.n < 0n) throw new Beyond('root of a negative number');
    const keep: Powers = [];
    for (const [id, e] of m) {
      const a = atomOf(id);
      if (a.kind === 'exp') front = mul(front, tidy(term(q(1), [[id, qMul(e, q(1, 2))]]), pOne()));
      else if (!a.x && e.n % 2n === 0n) { const g = gen(id, q(e.n / 2n)); front = mul(front, valueOf(gen(id), 0) < 0 && (e.n / 2n) % 2n ? neg(g) : g); }
      else if (a.x && e.n >= 2n) throw new Beyond('absolute value');
      else keep.push([id, e]);
    }
    rest = term(q(1), keep);
  } else if (hasX(u) && squareOf(rest)) throw new Beyond('absolute value');
  else if (!hasX(u)) {
    // √(3 + 2√2) = 1 + √2 and the like.
    const nice = nested(rest);
    if (nice) return mul(front, nice);
  }
  return pIsOne(rest) ? front : mul(front, gen(atom('sqrt', { num: rest, den: pOne() })));
}
/** A polynomial that is a perfect square of another: its root would be an absolute value. */
function squareOf(p: Poly): boolean {
  if (pAtoms(p).length !== 1 || p.size < 3) return false;
  const id = pAtoms(p)[0];
  const d: Poly = new Map();
  for (const [k, c] of byAtom(p, id)) if (k) for (const t of pMulFree(pScale(c, q(k)), powerOf(id, k - 1)).values()) put(d, t.c, t.m);
  const g = pGcd(p, d);
  if (pConst(g)) return false;
  const rest = pDivide(p, pMulFree(g, g));
  return Boolean(rest && pConst(rest));
}
/** √(a + b√c) as √m ± √n with rational m, n. */
function nested(p: Poly): El | null {
  const ids = pAtoms(p);
  if (p.size !== 2 || !p.has('')) return null;
  const a = p.get('')!.c, other = [...p.entries()].find(([k]) => k)![1];
  if (ids.some((id) => atomOf(id).kind !== 'sqrt')) return null;
  const irr: El = { num: term(other.c, other.m), den: pOne() };
  const square = asQ(mul(irr, irr));
  if (!square) return null;
  const root = asQ(sqrtQ(qAdd(qMul(a, a), qNeg(square))) ?? X());
  if (!root) return null;
  const [m, n] = [qMul(qAdd(a, root), q(1, 2)), qMul(qAdd(a, qNeg(root)), q(1, 2))];
  if (m.n < 0n || n.n < 0n) return null;
  return other.c.n < 0n ? sub(sqrt(num(m)), sqrt(num(n))) : add(sqrt(num(m)), sqrt(num(n)));
}
const sqrtQ = (v: Q): El | null => {
  if (v.n < 0n) return null;
  const r = (n: bigint) => { const s = BigInt(Math.round(Math.sqrt(Number(n)))); return s * s === n ? s : null; };
  const [n, d] = [r(v.n), r(v.d)];
  return n === null || d === null ? null : num(q(n, d));
};

/** The argument as k·π, when it is. */
function piTimes(u: El): Q | null {
  if (isZero(u)) return q(0);
  return asQ(div(u, PI()));
}
export function sin(u: El): El { return angle(u, 'sin'); }
export function cos(u: El): El { return angle(u, 'cos'); }
function angle(u: El, f: 'sin' | 'cos'): El {
  const k = hasX(u) ? null : piTimes(u);
  if (k) {
    const at = q(((k.n % (2n * k.d)) + 2n * k.d) % (2n * k.d), k.d);
    const v = qNum(f === 'sin' ? at : qAdd(at, q(1, 2)));
    const t = v % 2, s = t > 1 ? -1 : 1, first = t > 1 ? t - 1 : t;
    const r = first > 0.5 ? 1 - first : first;
    const table: Array<[number, () => El]> = [[0, () => ZERO], [1 / 6, () => num(1, 2)], [1 / 4, () => div(sqrt(num(2)), num(2))], [1 / 3, () => div(sqrt(num(3)), num(2))], [1 / 2, () => ONE]];
    const hit = table.find(([a]) => Math.abs(a - r) < 1e-12);
    if (hit) return s < 0 ? neg(hit[1]()) : hit[1]();
  }
  // One sign for an angle: ημ(−u) = −ημu.
  const first = u.num.get([...u.num.keys()].sort()[u.num.size - 1])!;
  if (first.c.n < 0n) return f === 'sin' ? neg(gen(atom('sin', neg(u)))) : gen(atom('cos', neg(u)));
  return gen(atom(f, u));
}

/* ---------- From what was typed ---------- */

export function fromNode(n: Node, at: El = X()): El {
  switch (n.k) {
    case 'num': return num(q(n.n, n.d));
    case 'const': return n.name === 'pi' ? PI() : exp(ONE);
    case 'var':
      if (n.name.toLowerCase() !== 'x') throw new Beyond(`letter ${n.name}`);
      return at;
    case 'neg': return neg(fromNode(n.a, at));
    case 'fn': {
      const u = fromNode(n.a, at);
      switch (n.name) {
        case 'sqrt': return sqrt(u);
        case 'ln': return ln(u);
        case 'log': return div(ln(u), ln(num(10)));
        case 'exp': return exp(u);
        case 'sin': return sin(u);
        case 'cos': return cos(u);
        case 'tan': return div(sin(u), cos(u));
        case 'cot': return div(cos(u), sin(u));
        default: throw new Beyond(n.name === 'abs' ? 'absolute value' : n.name);
      }
    }
    case 'bin': {
      const a = fromNode(n.a, at), b = fromNode(n.b, at);
      if (n.op === '+') return add(a, b);
      if (n.op === '-') return sub(a, b);
      if (n.op === '*') return mul(a, b);
      if (n.op === '/') return div(a, b);
      const k = asQ(b);
      if (k?.d === 1n) return pow(a, Number(k.n));
      if (k?.d === 2n) return pow(sqrt(a), Number(k.n));
      if (k) throw new Beyond('cube roots');
      if (n.a.k === 'const' && n.a.name === 'e') return exp(b);
      if (isZero(a) || (!hasX(a) && valueOf(a, 0) < 0)) throw new Beyond('power of a negative number');
      return exp(mul(b, ln(a)));
    }
  }
}

/* ---------- Values, derivative, putting a number in ---------- */

export function atomValue(a: Atom, x: number): number {
  switch (a.kind) {
    case 'x': return x;
    case 'pi': return Math.PI;
    case 'exp': return Math.exp(valueOf(a.u!, x));
    case 'ln': return Math.log(valueOf(a.u!, x));
    case 'sqrt': return Math.sqrt(valueOf(a.u!, x));
    case 'sin': return Math.sin(valueOf(a.u!, x));
    default: return Math.cos(valueOf(a.u!, x));
  }
}
export function valueOf(e: El, x: number): number {
  const seen = new Map<string, number>();
  const side = (p: Poly) => {
    let s = 0;
    for (const t of p.values()) {
      let v = qNum(t.c);
      for (const [id, k] of t.m) {
        if (!seen.has(id)) seen.set(id, atomValue(atomOf(id), x));
        v *= seen.get(id)! ** qNum(k);
      }
      s += v;
    }
    return s;
  };
  return side(e.num) / side(e.den);
}

function atomSlope(a: Atom): El {
  if (a.kind === 'x') return ONE;
  if (!a.x) return ZERO;
  const du = diff(a.u!);
  switch (a.kind) {
    case 'exp': return mul(du, gen(a.id));
    case 'ln': return div(du, a.u!);
    case 'sqrt': return div(du, mul(num(2), gen(a.id)));
    case 'sin': return mul(du, gen(atom('cos', a.u)));
    default: return neg(mul(du, gen(atom('sin', a.u))));
  }
}
function pDiff(p: Poly): El {
  let out = ZERO;
  for (const t of p.values()) for (const [id, k] of t.m) {
    const slope = atomSlope(atomOf(id));
    if (isZero(slope)) continue;
    const rest = tidy(term(qMul(t.c, k), sortMono(t.m.map(([a, e]) => [a, a === id ? qAdd(e, q(-1)) : e]))), pOne());
    out = add(out, mul(rest, slope));
  }
  return out;
}
export function diff(e: El): El {
  const n: El = { num: e.num, den: pOne() }, d: El = { num: e.den, den: pOne() };
  if (pIsOne(e.den)) return pDiff(e.num);
  return div(sub(mul(pDiff(e.num), d), mul(n, pDiff(e.den))), mul(d, d));
}

/** The exact value where x is `at` (a number, or another expression). */
export function put_(e: El, at: El): El {
  const seen = new Map<string, El>();
  const of = (id: string): El => {
    if (!seen.has(id)) {
      const a = atomOf(id);
      seen.set(id, a.kind === 'x' ? at : !a.x ? gen(id) : a.kind === 'exp' ? exp(put_(a.u!, at)) : a.kind === 'ln' ? ln(put_(a.u!, at)) : a.kind === 'sqrt' ? sqrt(put_(a.u!, at)) : a.kind === 'sin' ? sin(put_(a.u!, at)) : cos(put_(a.u!, at)));
    }
    return seen.get(id)!;
  };
  const side = (p: Poly) => {
    let s = ZERO;
    for (const t of p.values()) {
      let v = num(t.c);
      for (const [id, k] of t.m) {
        const a = atomOf(id);
        // e^… keeps its power inside: (e^x)^(1/2) at x = 3 is e^(3/2).
        v = mul(v, a.kind === 'exp' ? exp(mul(num(k), a.x ? put_(a.u!, at) : a.u!)) : pow(of(id), Number(k.n)));
      }
      s = add(s, v);
    }
    return s;
  };
  return div(side(e.num), side(e.den));
}
/** a/b exactly, where powers of e may be fractions: e^(x/2) is counted in halves meanwhile. */
export function divideExactly(a: Poly, b: Poly): Poly | null {
  const scale = new Map<string, bigint>();
  for (const p of [a, b]) for (const t of p.values()) for (const [id, e] of t.m) if (e.d !== 1n) scale.set(id, (scale.get(id) ?? 1n) * (e.d / bgcd(scale.get(id) ?? 1n, e.d)));
  if (!scale.size) return pDivide(a, b);
  const by = (p: Poly, up: boolean): Poly => {
    const out: Poly = new Map();
    for (const t of p.values()) put(out, t.c, t.m.map(([id, e]) => { const k = scale.get(id) ?? 1n; return [id, qMul(e, up ? q(k) : q(1n, k))] as [string, Q]; }));
    return out;
  };
  const r = pDivide(by(a, true), by(b, true));
  return r && by(r, false);
}
export { put_ as at };
export const atomEl = gen;
export const poly = (p: Poly): El => ({ num: p, den: pOne() });
export const freeProduct = pMulFree;
export const onlyNumber = primitive;
export const contentOf = numberContent;
