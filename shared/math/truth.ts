import { fromNode } from './exact';
import { fill, plainNumber } from './numbers';
import { Work, limNum, limit } from './solve';
import { parseMath, variablesIn, type Node } from './equivalence';
import { curveOf, numberOf } from './study';

/**
 * Where a relation holds, by plain numbers: for the equations the exact algebra does not solve (ημx = 1/2,
 * |x − 1| ≤ 4, logx + log(x − 3) = 1), systems, limits and definite integrals. Two lines are compared at every
 * point where either changes, so a difference that is found is real.
 */

export const attempt = <T,>(work: () => T): T | null => { try { return work(); } catch (e) { if (e instanceof TypeError) throw e; return null; } };
export type Rel = '=' | '<' | '<=' | '>' | '>=';
export interface Claim { sides: string[]; rels: Rel[] }
/** `edges`: where the answer may change. */
export interface Where { at: (x: number) => boolean; edges: number[]; wavy: boolean }

const TRIG = /ημ|συν|εφ|σφ|sin|cos|tan|cot/;
export const SPAN = 8 * Math.PI;
const num = (v: number): Node => (v < 0 ? { k: 'neg', a: num(-v) } : { k: 'num', n: BigInt(Math.round(v * 1e12)), d: 1000000000000n });
export const put = (n: Node, name: string, by: Node): Node => fill(n, new Map([[name, by]]));
const near = (a: number, b: number, by = 1e-6) => a === b || Number.isFinite(a - b) && Math.abs(a - b) <= by * Math.max(1, Math.abs(a), Math.abs(b));

/** A tree back as text the reader understands. */
export const write = (n: Node): string => {
  switch (n.k) {
    case 'num': return n.d === 1n ? `${n.n}` : `(${n.n}/${n.d})`;
    case 'const': return n.name;
    case 'var': return n.name;
    case 'neg': return `(-${write(n.a)})`;
    case 'fn': return `${({ asin: 'arcsin', acos: 'arccos', atan: 'arctan' } as Record<string, string>)[n.name] ?? n.name}(${write(n.a)})`;
    default: return `(${write(n.a)}${n.op}${write(n.b)})`;
  }
};

/** Zeros of h, also those it only touches, and those at the end of its domain; `ends`: where it stops being defined or jumps. */
export function scan(h: (x: number) => number, wavy: boolean): { zeros: number[]; ends: number[]; runs: boolean } {
  const at: number[] = [], zeros: number[] = [], ends: number[] = [];
  // Zero along a whole stretch (an identity, |x| = x): only the ends of the stretch are kept.
  let runs = false;
  for (let i = 0, n = Math.ceil((2 * SPAN + 2) * 40); i <= n; i++) at.push(-SPAN - 1 + i / 40 + 0.00317);
  if (!wavy) for (let k = 0; k <= 240; k++) { const v = (SPAN + 1.1) * 10 ** (k / 40); at.push(v); at.unshift(-v); }
  const add = (l: number[], v: number) => { const r = Math.round(v * 5040) / 5040, w = near(r, v, 1e-9) ? r : v; if (!l.some((q) => near(q, w, 1e-7))) l.push(w); };
  const hs = at.map(h);
  for (let i = 0; i + 1 < at.length; i++) {
    let [p, q] = [at[i], at[i + 1]];
    const [u, v] = [hs[i], hs[i + 1]];
    if (Number.isFinite(u) !== Number.isFinite(v)) {
      const left = Number.isFinite(u);
      for (let j = 0; j < 70; j++) { const m = (p + q) / 2; if (Number.isFinite(h(m)) === left) p = m; else q = m; }
      const e = left ? p : q;
      add(ends, e);
      // √(x − 2) is 0 at its end; x·lnx only comes close to 0 there, and is not defined.
      const r = Math.round(e * 5040) / 5040;
      if (Math.abs(h(e)) < 1e-6 && !(near(r, e, 1e-9) && !Number.isFinite(h(r)))) add(zeros, e);
      continue;
    }
    if (!Number.isFinite(u)) continue;
    if (u === 0 && v === 0) { runs = true; if (i > 0 && Number.isFinite(hs[i - 1]) && hs[i - 1] !== 0) { let [a, b] = [at[i - 1], p]; for (let j = 0; j < 50; j++) { const m = (a + b) / 2; if (h(m) === 0) b = m; else a = m; } add(zeros, b); } continue; }
    if (u === 0 && runs && i > 0 && hs[i - 1] === 0) { let [a, b] = [p, q]; for (let j = 0; j < 50; j++) { const m = (a + b) / 2; if (h(m) === 0) a = m; else b = m; } add(zeros, a); continue; }
    if (u === 0) add(zeros, p);
    if (u * v < 0) {
      let a = u;
      for (let j = 0; j < 70; j++) { const m = (p + q) / 2, w = h(m); if (a * w <= 0) q = m; else { p = m; a = w; } }
      if (Math.min(Math.abs(h(p)), Math.abs(h(q))) <= 1e-7 * Math.max(1, Math.abs(u), Math.abs(v))) add(zeros, Math.abs(h(p)) < Math.abs(h(q)) ? p : q); else add(ends, p);
    } else if (i > 0 && Number.isFinite(hs[i - 1]) && Math.abs(u) <= Math.abs(hs[i - 1]) && Math.abs(u) <= Math.abs(v)) {
      let [a, b] = [at[i - 1], at[i + 1]];
      for (let j = 0; j < 90; j++) { const [c, d] = [a + (b - a) * 0.382, a + (b - a) * 0.618]; if (Math.abs(h(c)) <= Math.abs(h(d))) b = d; else a = c; }
      // Where a curve only touches, it is flat: x = 2 is found as 1.99999999.
      const z = (a + b) / 2, r = Math.round(z * 5040) / 5040;
      if (Math.abs(h(z)) < 1e-12 * Math.max(1, Math.abs(u) * 1e3)) add(zeros, Math.abs(r - z) < 1e-6 && Math.abs(h(r)) <= 1e-15 * Math.max(1, Math.abs(u) * 1e3) + Math.abs(h(z)) / 4 ? r : z);
    }
  }
  return { zeros, ends, runs };
}

/** What may not be 0 in n: its denominators, and the cosine of a tangent. (x² − 1)/(x − 1) has a value near 1 and none at 1, so no sampling sees it. */
export function below(n: Node, out: Node[] = []): Node[] {
  if (n.k === 'neg' || n.k === 'fn') below(n.a, out);
  if (n.k === 'bin') { below(n.a, out); below(n.b, out); }
  const no = n.k === 'bin' && n.op === '/' ? n.b : n.k === 'bin' && n.op === '^' && plainNumber(n.b) && numberOf(n.b, 0) < 0 ? n.a
    : n.k === 'fn' && n.name === 'tan' ? { ...n, name: 'cos' } : n.k === 'fn' && n.name === 'cot' ? { ...n, name: 'sin' } : null;
  if (no && variablesIn(no).size) out.push(no);
  return out;
}

const places = (s: string) => { const m = /^\s*[-−]?\d+[.,](\d+)\s*$/.exec(s); return m ? 0.51 * 10 ** -m[1].length : 0; };
/** x = 2κπ ± π/3: the letter that counts the turns. */
const TURN = /^(?:κ|k|ν|n|λ|ρ|μ|m)$/;
export const turnOf = (n: Node): string | null => { const vs = [...variablesIn(n)]; return vs.length === 1 && TURN.test(vs[0]) ? vs[0] : null; };

interface Each { rel: string; f: (x: number) => number; zeros: number[]; ends: number[]; holes: number[]; runs: boolean; always: boolean | null; gone?: (x: number) => boolean }
/** Every term of a sum is nearly 0 there: 2·4^x − 5·6^x + 3·9^x at −30. */
const tiny = (n: Node, x: number): boolean => (n.k === 'bin' && (n.op === '+' || n.op === '-') ? tiny(n.a, x) && tiny(n.b, x) : n.k === 'neg' ? tiny(n.a, x) : Math.abs(numberOf(n, x)) < 1e-6);
/**
 * Every relation of a chain. Null when it is not about this letter alone. One exercise asks the same thing many times,
 * and 6^x = 54 takes 15 ms to work out: the last answers are kept. They depend on nothing but what is asked.
 */
export function whereOf(any: Claim[], letter: string, snap: number[] = []): Where | null {
  const key = JSON.stringify([letter, snap, any.map((c) => [c.sides, c.rels])]);
  let got = asked.get(key);
  if (got === undefined) {
    got = findWhere(any, letter, snap);
    if (asked.size >= 400) asked.delete(asked.keys().next().value!);
    asked.set(key, got);
  }
  return got && { ...got, edges: [...got.edges] };
}
const asked = new Map<string, Where | null>();
function findWhere(any: Claim[], letter: string, snap: number[]): Where | null {
  const parts = any.map((c): Where | null => {
    const ns = c.sides.map((s) => attempt(() => parseMath(s)));
    if (!ns.every((n): n is Node => Boolean(n)) || ns.length < 2) return null;
    const wavy = c.sides.some((s) => TRIG.test(s));
    // x = 2κπ + π/6, and 2x = 2κπ + π/3.
    if (c.rels.every((r) => r === '=')) {
      const last = ns[ns.length - 1], turn = turnOf(last);
      if (turn && turn !== letter) {
        const all: number[] = [];
        for (let k = -40; k <= 40; k++) { const v = numberOf(put(last, turn, num(k)), 0); const r = attempt(() => oneRoot(ns[0], letter, v)); if (r === null) return null; all.push(...r); }
        return { at: (x) => all.some((v) => near(v, x)), edges: all.filter((v) => Math.abs(v) <= SPAN + 1), wavy: true };
      }
    }
    if (ns.some((n) => [...variablesIn(n)].some((v) => v !== letter))) return null;
    const each = c.rels.map((rel, i): Each => {
      const l = put(ns[i], letter, { k: 'var', name: 'x' }), r = put(ns[i + 1], letter, { k: 'var', name: 'x' });
      const left = curveOf(l), right = curveOf(r);
      const f = (x: number) => { const p = left(x), q = right(x), d = p - q; return Number.isFinite(d) && Math.abs(d) <= 1e-13 * (Math.abs(p) + Math.abs(q)) ? 0 : d; };
      // Sums at the end of the line: x = (7 + 5)/6 = 2.
      if (plainNumber(l) && plainNumber(r)) { const d = numberOf(l, 0) - numberOf(r, 0), same = near(numberOf(l, 0), numberOf(r, 0)) || Math.abs(d) <= (rel === '=' ? places(c.sides[i + 1]) : 0), ok = same ? rel.includes('=') : rel !== '=' && (rel[0] === '<' ? d < 0 : d > 0); return { rel, f, zeros: [], ends: [], holes: [], runs: false, always: ok }; }
      const slack = rel === '=' && l.k === 'var' && plainNumber(r) ? places(c.sides[i + 1]) : 0;
      const got = slack ? { zeros: [numberOf(r, 0)].map((v) => snap.find((s) => Math.abs(s - v) <= slack) ?? v), ends: [], runs: false } : l.k === 'var' && plainNumber(r) && Number.isFinite(numberOf(r, 0)) ? { zeros: [numberOf(r, 0)], ends: [], runs: false } : scan(f, wavy);
      // Far out 3^x and 2^x are both nearly 0: that is no solution.
      const gone = (z: number) => Math.abs(z) > SPAN && Math.abs(numberOf(l, z)) < 1e-6 && Math.abs(numberOf(r, z)) < 1e-6 && (!(plainNumber(l) || plainNumber(r)) || tiny(l, z) && tiny(r, z)) && f(0.7) !== 0;
      if (!wavy) got.zeros = got.zeros.filter((z) => !gone(z));
      // Where a curve only touches, the crossing is found to six digits: 2κπ is written exactly.
      else got.zeros = got.zeros.map((z) => { const q = Math.round(z / (Math.PI / 60)) * (Math.PI / 60); return Math.abs(q - z) < 1e-5 && Math.abs(f(q)) < 1e-11 ? q : z; });
      const holes = [...below(l), ...below(r)].flatMap((n) => curveOf(n)).flatMap((g) => scan((x) => { const v = g(x); return Math.abs(v) <= 1e-13 ? 0 : v; }, wavy).zeros
        // eˣ is very small far to the left, and is never zero.
        .filter((h) => Math.abs(h) < 20 || Math.max(Math.abs(g(h - 1)), Math.abs(g(h + 1))) > 1e-10));
      got.zeros = got.zeros.filter((z) => !holes.some((h) => near(h, z)));
      return { rel, f, ...got, ends: [...got.ends, ...holes], holes, always: null, gone: wavy ? undefined : gone };
    });
    const at = (x: number) => each.every(({ rel, f, zeros, ends, holes, runs, always, gone }: Each) => {
      if (always !== null) return always;
      if (holes.some((z) => near(z, x))) return false;
      if (zeros.some((z) => near(z, x)) || (runs && f(x) === 0 && !gone?.(x))) return rel.includes('=');
      if (rel === '=') return false;
      if (ends.some((z) => near(z, x)) && !Number.isFinite(f(x))) return false;
      const v = f(x);
      return rel[0] === '<' ? v < 0 : v > 0;
    });
    return { at, edges: each.flatMap((e) => [...e.zeros, ...e.ends]), wavy };
  });
  if (!parts.length || parts.some((p) => !p)) return null;
  const ok = parts as Where[];
  return { at: (x) => ok.some((p) => p.at(x)), edges: ok.flatMap((p) => p.edges), wavy: ok.some((p) => p.wavy) };
}
/** n(x) = v, for n = αx + β. */
function oneRoot(n: Node, letter: string, v: number): number[] {
  const m = put(n, letter, { k: 'var', name: 'x' }), [a, b, c] = [0, 1, 2.5].map((x) => numberOf(m, x));
  if (!near(a + 2.5 * (b - a), c, 1e-9) || near(a, b)) throw new Error('not a line');
  return [(v - a) / (b - a)];
}
export const inside = (w: Where, within: (x: number) => boolean): Where => ({ ...w, at: (x) => w.at(x) && within(x) });
/** What one has and the other does not; one value of each. */
export function differ(a: Where, b: Where): { lost: number | null; extra: number | null } {
  const far = a.wavy || b.wavy ? SPAN - 0.5 : Infinity;
  const es = [...a.edges, ...b.edges].filter((e) => Number.isFinite(e) && Math.abs(e) <= far).sort((p, q) => p - q);
  const at = [...es, ...es.slice(1).map((e, i) => (e + es[i]) / 2).filter((m) => !es.some((e) => near(e, m)))];
  if (es.length) at.push(...(far === Infinity ? [es[0] - 1, es[es.length - 1] + 1] : [])); else at.push(0.37, -2.9, 5.3);
  let lost: number | null = null, extra: number | null = null;
  for (const x of at) { const [p, q] = [a.at(x), b.at(x)]; if (p && !q) lost ??= x; if (q && !p) extra ??= x; }
  return { lost, extra };
}
export const empty = (w: Where) => differ(w, { at: () => false, edges: [], wavy: false }).lost === null;

/* ---------- Systems ---------- */

export type Point = Record<string, number>;
export const at = (n: Node, p: Point): number => (Object.values(p).some((v) => !Number.isFinite(v)) ? NaN : numberOf(fill(n, new Map(Object.entries(p).map(([k, v]) => [k, num(v)]))), 0));
export const gauss = (m: number[][]): number[] | null => {
  const n = m.length;
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(m[r][i]) > Math.abs(m[p][i])) p = r;
    if (Math.abs(m[p][i]) < 1e-9) return null;
    [m[i], m[p]] = [m[p], m[i]];
    for (let r = 0; r < n; r++) if (r !== i) { const k = m[r][i] / m[i][i]; for (let c = i; c <= n; c++) m[r][c] -= k * m[i][c]; }
  }
  return m.map((r, i) => r[n] / r[i]);
};
/** The solutions of as many equations as unknowns; null when there are none, or too many to be separate points. */
export function solveAll(eqs: Array<[Node, Node]>, names: string[]): Point[] | null {
  if (eqs.length !== names.length) return null;
  const f = (p: number[]) => { const o = Object.fromEntries(names.map((v, i) => [v, p[i]])); return eqs.map(([l, r]) => at(l, o) - at(r, o)); };
  const found: number[][] = [];
  const starts: number[][] = [];
  const grid = [0.3, -0.7, 1.9, -3.1, 6.3, -9.7, 31];
  for (const a of grid) for (const b of grid) starts.push(names.map((_, i) => (i % 2 ? b : a) + i * 0.13));
  for (const s of starts) {
    let p = s;
    for (let i = 0; i < 40; i++) {
      const v = f(p);
      if (!v.every(Number.isFinite)) break;
      const rows = v.map((x) => [x]);
      for (let j = 0; j < p.length; j++) { const d = 1e-5 * Math.max(1, Math.abs(p[j])), up = f(p.map((x, k) => (k === j ? x + d : x))), down = f(p.map((x, k) => (k === j ? x - d : x))); rows.forEach((r, k) => r.splice(j, 0, (up[k] - down[k]) / (2 * d))); }
      const step = gauss(rows);
      if (!step) break;
      p = p.map((x, k) => x - step[k]);
      if (step.every((d, k) => Math.abs(d) < 1e-11 * Math.max(1, Math.abs(p[k])))) break;
    }
    if (p.every(Number.isFinite) && f(p).every((x) => Math.abs(x) < 1e-8 * Math.max(1, ...p.map(Math.abs))) && !found.some((q) => q.every((x, i) => near(x, p[i])))) found.push(p.map((x) => { const r = Math.round(x * 5040) / 5040; return near(r, x, 1e-8) ? r : x; }));
    if (found.length > 12) return null;
  }
  return found.length ? found.map((p) => Object.fromEntries(names.map((v, i) => [v, p[i]]))) : null;
}

/* ---------- Limits and areas ---------- */

/** Where to: a number, or ±∞. Null when it cannot be worked out, or the two sides differ. */
export function limitOf(f: Node, to: number, toNode: Node | null, side: 1 | -1 | 0): number | null {
  const one = (s: 1 | -1) => attempt(() => limNum(limit(fromNode(f), toNode ? fromNode(toNode) : to, s, new Work('el'))));
  if (!Number.isFinite(to)) return one(to > 0 ? 1 : -1);
  if (side) return one(side);
  const [a, b] = [one(1), one(-1)];
  return a !== null && b !== null && (a === b || near(a, b, 1e-9)) ? a : null;
}
const GAUSS = [[0.1488743389816312, 0.2955242247147529], [0.4333953941292472, 0.2692667193099963], [0.6794095682990244, 0.219086362515982], [0.8650633666889845, 0.1494513491505806], [0.9739065285171717, 0.0666713443086881]];
/** The integral of f from a to b. Null when f is not defined all the way. */
export function areaOf(f: Node, a: number, b: number): number | null {
  const by = (n: number) => { let s = 0; const h = (b - a) / n; for (let i = 0; i < n; i++) for (const [x, w] of GAUSS) for (const q of [x, -x]) s += (w * h / 2) * numberOf(f, a + h * (i + 0.5) + (h / 2) * q); return s; };
  const [p, q] = [by(40), by(56)];
  return Number.isFinite(p) && Number.isFinite(q) && near(p, q, 1e-8) ? q : null;
}
