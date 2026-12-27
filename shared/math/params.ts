import { bare } from './lines';
import { parseMath, variablesIn, type Node } from './equivalence';
import { beside, functionsIn, goes, near, NUM, numOf, plainWords, show, turns, type Fn } from './facts';
import { fill } from './numbers';
import type { StepCheck, StepLine } from './steps';
import { attempt, scan } from './truth';
import { over } from './exact';

/**
 * Exercises with a parameter: for which values of λ does what the exercise asks for really hold? That is worked out by
 * trying values, and each line is held against it. «Wrong» rests on one value of the parameter that can be named;
 * a question this file does not recognise is left alone.
 */
type Lang = 'el' | 'en';
type Pair = [string, string];
type P = Record<string, number>;
type Bool = boolean | null;
type Prop = (p: P) => Bool;
interface Verdict { status: 'ok' | 'care' | 'wrong'; say?: Pair }

/* ---------- Numbers ---------- */

/** So many formulas may be worked out, and then nothing is said: counted, so that a busy computer gives the same answer. The clock is only for what never ends. */
const WORK = 1_000_000;
let left = Infinity, stop = Infinity;
const late = () => left < 0 || over(stop);
/** A limit, or a root of the equation: a number for each value of the parameter, by a name of its own. */
const worth = new Map<string, (p: P) => number>();
type Made = (p: P) => number;
const made = new WeakMap<Node, Made>();
/** Built once for each formula: the same one is worked out thousands of times. */
const make = (n: Node): Made => {
  switch (n.k) {
    case 'num': { const v = Number(n.n) / Number(n.d); return () => v; }
    case 'const': { const v = n.name === 'pi' ? Math.PI : Math.E; return () => v; }
    case 'var': { const k = n.name; return k[0] === '#' ? (p) => p[k] ?? worth.get(k)?.(p) ?? NaN : (p) => p[k] ?? NaN; }
    case 'neg': { const a = make(n.a); return (p) => -a(p); }
    case 'fn': {
      const a = make(n.a), f = (Math as unknown as Record<string, (v: number) => number>)[n.name];
      return n.name === 'cot' ? (p) => 1 / Math.tan(a(p)) : n.name === 'ln' ? (p) => Math.log(a(p)) : n.name === 'log' ? (p) => Math.log10(a(p)) : (p) => f(a(p));
    }
    default: {
      const a = make(n.a), b = make(n.b);
      switch (n.op) {
        case '+': return (p) => a(p) + b(p);
        case '-': return (p) => a(p) - b(p);
        case '*': return (p) => a(p) * b(p);
        case '/': return (p) => { const d = b(p); return d === 0 ? NaN : a(p) / d; };
        default: return (p) => a(p) ** b(p);
      }
    }
  }
};
export const ev = (n: Node, p: P): number => { left--; let f = made.get(n); if (!f) made.set(n, f = make(n)); return f(p); };
/** The limit from one side by numbers alone, when they settle; otherwise null. */
const edge = (n: Node, p: P, x: number, side: 1 | -1): number | null => {
  let row = [0, 1, 2, 3, 4, 5].map((i) => ev(n, { ...p, x: x + (side * 2 ** -i) / 64 }));
  if (!row.every(Number.isFinite)) return null;
  let last = NaN;
  for (let k = 1; row.length > 1; k++) { last = row[row.length - 1]; row = row.slice(1).map((v, i) => v + (v - row[i]) / (2 ** k - 1)); }
  return near(row[0], last, 1e-9) || Math.abs(row[0] - last) < 1e-9 ? row[0] : null;
};
export const N = (v: number): Node => {
  if (v < 0) return { k: 'neg', a: N(-v) };
  for (let d = 1; d <= 60; d++) if (near(v * d, Math.round(v * d), 1e-11)) return { k: 'num', n: BigInt(Math.round(v * d)), d: BigInt(d) };
  return { k: 'num', n: BigInt(Math.round(v * 1e12)), d: 1000000000000n };
};
export const B = (op: '+' | '-' | '*' | '/' | '^', a: Node, b: Node): Node => ({ k: 'bin', op, a, b });
const F = (name: string, a: Node): Node => ({ k: 'fn', name, a });
const is0 = (n: Node) => n.k === 'num' && n.n === 0n, is1 = (n: Node) => n.k === 'num' && n.n === n.d;
const mul = (a: Node, b: Node): Node => (is0(a) || is0(b) ? N(0) : is1(a) ? b : is1(b) ? a : B('*', a, b));
const add = (a: Node, b: Node, op: '+' | '-' = '+'): Node => (is0(b) ? a : is0(a) ? (op === '+' ? b : { k: 'neg', a: b }) : B(op, a, b));
/** a^(b − 1). From x² comes 2x and not 2x^(2 − 1): the second derivative is then the number 2, and no formula of x. */
const less = (a: Node, b: Node): Node => {
  if (b.k !== 'num') return B('^', a, add(b, N(1), '-'));
  const n = b.n - b.d;
  return n === 0n ? N(1) : n === b.d ? a : B('^', a, n < 0n ? { k: 'neg', a: { k: 'num', n: -n, d: b.d } } : { k: 'num', n, d: b.d });
};
/** The derivative in x; every other letter is a fixed number. */
export const D = (n: Node): Node => {
  if (!variablesIn(n).has('x')) return N(0);
  switch (n.k) {
    case 'var': return N(1);
    case 'neg': return { k: 'neg', a: D(n.a) };
    case 'fn': {
      const u = n.a, d = D(u);
      switch (n.name) {
        case 'sin': return mul(F('cos', u), d);
        case 'cos': return { k: 'neg', a: mul(F('sin', u), d) };
        case 'tan': return B('/', d, B('^', F('cos', u), N(2)));
        case 'cot': return { k: 'neg', a: B('/', d, B('^', F('sin', u), N(2))) };
        case 'ln': return B('/', d, u);
        case 'log': return B('/', d, B('*', u, F('ln', N(10))));
        case 'exp': return mul(n, d);
        case 'sqrt': return B('/', d, B('*', N(2), n));
        case 'abs': return mul(B('/', u, n), d);
        default: throw new RangeError('no derivative');
      }
    }
    case 'bin': {
      const { a, b } = n;
      if (n.op === '+' || n.op === '-') return add(D(a), D(b), n.op);
      if (n.op === '*') return add(mul(D(a), b), mul(a, D(b)));
      if (n.op === '/') return variablesIn(b).has('x') ? B('/', add(mul(D(a), b), mul(a, D(b)), '-'), B('^', b, N(2))) : B('/', D(a), b);
      if (!variablesIn(b).has('x')) return mul(mul(b, less(a, b)), D(a));
      const up = mul(mul(n, a.k === 'const' && a.name === 'e' ? N(1) : F('ln', a)), D(b));
      // x^x: the letter is below and above.
      return variablesIn(a).has('x') ? add(up, mul(mul(b, less(a, b)), D(a))) : up;
    }
    default: return N(0);
  }
};
const zero = (v: number, by = 1) => Math.abs(v) <= 1e-9 * Math.max(1, by);
const compare = (a: number, rel: string, b: number): Bool => {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  const same = near(a, b, 1e-9);
  return rel === '=' ? same : rel === '≠' ? !same : rel === '<' ? a < b && !same : rel === '>' ? a > b && !same : /≤|<=/.test(rel) ? a < b || same : a > b || same;
};
const all = (v: Bool[]): Bool => (v.includes(false) ? false : v.includes(null) ? null : true);
const some = (v: Bool[]): Bool => (v.includes(true) ? true : v.includes(null) ? null : false);

/* ---------- A function or an equation, once the parameter has a value ---------- */

/** a, b, c of a second-degree expression in x; null for anything else. */
const quad = (n: Node, p: P): [number, number, number] | null => {
  const h = (x: number) => ev(n, { ...p, x }), c = h(0), u = h(1), v = h(-1), a = (u + v) / 2 - c, b = (u - v) / 2;
  if (![a, b, c].every(Number.isFinite)) return null;
  const size = Math.abs(a) + Math.abs(b) + Math.abs(c) + 1;
  for (const x of [2.3, -3.7, 0.41, 5.9]) if (!(Math.abs(h(x) - (a * x + b) * x - c) <= 1e-8 * size * (1 + x * x))) return null;
  return [zero(a, size) ? 0 : a, zero(b, size) ? 0 : b, zero(c, size) ? 0 : c];
};
interface Roots { n: number; /** null when only the graph was looked at. */ double: boolean | null; first: boolean; at: number[] }
/** «έχει ρίζα στο (0, 2)»: only the roots in there count. */
let within_: Zone | null = null;
const rootsIn = (n: Node, p: P): Roots | null => {
  const r = roots(n, p), z = within_;
  if (!r || !z || r.n === Infinity) return r;
  const at = r.at.filter((x) => (x > z.a + 1e-9 || z.ina && x > z.a - 1e-9) && (x < z.b - 1e-9 || z.inb && x < z.b + 1e-9));
  return { ...r, at, n: at.length };
};
const roots = (n: Node, p: P): Roots | null => {
  if (late()) throw new RangeError('time');
  const q = quad(n, p);
  if (!q) {
    const z = scan((x) => ev(n, { ...p, x }), false);
    return z.runs ? null : { n: z.zeros.length, double: null, first: false, at: z.zeros };
  }
  const [a, b, c] = q;
  if (!a) return !b ? { n: c ? 0 : Infinity, double: false, first: true, at: [] } : { n: 1, double: false, first: true, at: [-c / b] };
  const d = b * b - 4 * a * c;
  if (zero(d, b * b + Math.abs(4 * a * c))) return { n: 1, double: true, first: false, at: [-b / (2 * a)] };
  return d < 0 ? { n: 0, double: false, first: false, at: [] } : { n: 2, double: false, first: false, at: [(-b - Math.sqrt(d)) / (2 * a), (-b + Math.sqrt(d)) / (2 * a)] };
};
interface Zone { a: number; b: number; ina: boolean; inb: boolean }
const R: Zone = { a: -Infinity, b: Infinity, ina: false, inb: false };
/** Does «n rel 0» hold for every x of the zone? */
const always = (n: Node, rel: string, p: P, z: Zone = R): Bool => {
  if (!(z.a < z.b)) return null;
  if (late()) throw new RangeError('time');
  const s = /[<≤]/.test(rel) ? -1 : 1, strict = rel === '<' || rel === '>', h = (x: number) => s * ev(n, { ...p, x });
  const q = z === R || !Number.isFinite(z.a) && !Number.isFinite(z.b) ? quad(n, p) : null;
  if (q) {
    const [a, b, c] = q.map((v) => s * v), d = b * b - 4 * a * c, none = zero(d, b * b + Math.abs(4 * a * c));
    return !a ? !b && (strict ? c > 0 : c >= 0) : a > 0 && (none ? !strict : d < 0);
  }
  const [a, b] = [Math.max(z.a, z.b < -30 ? z.b - 60 : -30), Math.min(z.b, z.a > 30 ? z.a + 60 : 30)], w = b - a, xs: number[] = [];
  for (let k = 1; k < 7; k++) xs.push(a + w * 10 ** -k * 0.3, b - w * 10 ** -k * 0.3);
  for (let i = 0; i < 180; i++) xs.push(a + (w * (i + 0.5)) / 180);
  if (z.ina) xs.push(a);
  if (z.inb) xs.push(b);
  xs.sort((u, v) => u - v);
  const v = xs.map(h);
  if (v.some((u) => Number.isNaN(u))) return null;
  let low = Infinity, touch = false;
  v.forEach((u, i) => {
    if (u < low) { low = u; touch = i === 0 ? z.ina : i === v.length - 1 && z.inb; }
    if (i > 0 && i + 1 < v.length && u <= v[i - 1] && u <= v[i + 1]) {
      let [l, r] = [xs[i - 1], xs[i + 1]];
      for (let j = 0; j < 60; j++) { const [m, k] = [l + (r - l) * 0.382, l + (r - l) * 0.618]; if (h(m) <= h(k)) r = k; else l = m; }
      const m = h((l + r) / 2);
      if (m <= low) { low = m; touch = true; }
    }
  });
  return low < -1e-8 ? false : low <= 1e-8 && touch ? !strict : true;
};
const bound = (n: Node, p: P): Node => fill(n, new Map(Object.entries(p).map(([k, v]) => [k, N(v)])));
const put = (n: Node, x: Node): Node => fill(n, new Map([['x', x]]));

/* ---------- Reading ---------- */

const FUN = /ημ|συν|εφ|σφ|ln|log|sin|cos|tan|√/gu;
const LETTERS = 'αβγκλμabkm';
/** The letters of the exercise that stand for a number that is not given. */
function lettersOf(t: string): string[] {
  const seen = new Set<string>();
  const plain = t.replace(/^\s*(?:[α-ωa-z]|\d+)\s*[).]\s+/u, '').replace(/(?<!\p{L})(?:\p{L}\s*['’′]?\s*\(\s*x\s*\)|lim[^ ]*)/gu, ' 1 ');
  for (const m of plain.matchAll(/\p{L}+/gu)) {
    const left = plain.slice(0, m.index).trimEnd().slice(-1), right = plain.slice(m.index + m[0].length).trimStart().slice(0, 1);
    const w = m[0].replace(FUN, ' ').trim();
    if (!w || w.length > 4 || ![...w].every((c) => LETTERS.includes(c) || /[xye ]/.test(c))) continue;
    if (w === m[0] && w.length === 1 && !/[-+*/=(<>≤≥·,|∈[\d²³^]/.test(left) && !/[-+*/=<>≤≥·|∈²³^≠(]/.test(right)) continue;
    // A vector, a point or a function of that name.
    if (w.length === 1 && right === '=' && /^\s*=\s*\(\s*[^()]*,[^()]*\)/.test(plain.slice(m.index + 1))) continue;
    for (const c of w) if (LETTERS.includes(c)) seen.add(c);
  }
  return [...seen];
}
interface Interval { a: Node | number; b: Node | number; ina: boolean; inb: boolean }
interface Claim { sides: Node[]; texts: string[]; rels: string[]; at: number; end: number; test: Prop; vars: Set<string>; from: boolean; /** What stands before it, with the values by name. */ pre: string; post: string }
interface Seg { text: string; words: string; link: '' | '⇔' | '⇒'; claims: Claim[]; joins: boolean[]; broken: boolean; spans: Array<{ z: Interval; at: number }> }

/** f(1), f'(x), Δ, S, P: what the solution gives a name to. */
interface World { span: Zone | null; names: string[]; fns: Map<string, Fn>; quads: Node[]; use: number; det: Record<string, Node> | null; eq: Node | null }

const deriv = (f: Fn, k: number, x: number | null): Node | null => {
  const piece = f.pieces.length === 1 ? f.pieces[0] : x === null || k && f.joins.some((j) => near(j, x)) ? null : f.pieces.find((q) => q.on(x));
  return piece ? attempt(() => { let n = piece.node; for (let i = 0; i < k; i++) n = D(n); return n; }) : null;
};
const POOL = 'ABCGHJKLMNQTUVZIOR';
const LIMIT = new RegExp(String.raw`(?:\\)?lim\s*_?\s*[({]?\s*x\s*(?:→|->|\\to)\s*(${NUM})\s*(\^?\s*[-+⁻⁺])?\s*[)}]?`, 'u');
class Reader {
  constructor(readonly w: World) {}
  /** The names replaced by letters of their own, and what each stands for. */
  private named(t: string): { t: string; by: Map<string, Node> } {
    const by = new Map<string, Node>();
    let k = 0;
    const give = (n: Node | null) => { if (!n || k >= POOL.length) return ' ¿ '; const c = POOL[k++]; by.set(c, n); return ` ${c} `; };
    const coef = (node: Node): Record<string, Node> => { const c = put(node, N(0)), u = put(node, N(1)), v = put(node, N(-1)), a = B('-', B('/', B('+', u, v), N(2)), c), b = B('/', B('-', u, v), N(2)); return { Δ: B('-', B('^', b, N(2)), B('*', N(4), B('*', a, c))), S: { k: 'neg', a: B('/', b, a) }, P: B('/', c, a) }; };
    const own = (f0: (p: P) => number) => { const f = ({ x: _x, ...p }: P) => f0(p); const id = `#${worth.size}`, seen = new Map<P, number>(); worth.set(id, (p) => { let v = seen.get(p); if (v === undefined) { v = attempt(() => f(p)) ?? NaN; seen.set(p, v); } return v; }); return give({ k: 'var', name: id }); };
    for (let turn = 0; turn < 8; turn++) {
      const m = LIMIT.exec(t);
      if (!m) break;
      const to = numOf(m[1]), side = /[⁻-]/.test(m[2] ?? '') ? -1 : /[⁺+]/.test(m[2] ?? '') ? 1 : 0, from = m.index + m[0].length, rest = /^(?:(?!\s\p{L}{3}|,\s|[=<>≤≥;:→]|lim).)*/u.exec(t.slice(from))![0].trimEnd();
      let n: Node | null = null, end = from;
      const f = /^\s*([fghφ])\s*\(\s*x\s*\)\s*$/u.exec(rest), fn = f && this.w.fns.get(f[1]);
      if (fn) { const q = fn.pieces.length === 1 ? fn.pieces[0] : side && to !== null ? fn.pieces.find((z) => z.on(to + side * 1e-9)) : null; n = q?.node ?? null; end = from + rest.length; }
      else { const bits = rest.split(/(\s+)/); for (let k = bits.length; k > 0 && !n; k--) { const q = bits.slice(0, k).join('').replace(/(?<!\p{L})([fghφ])\s*\(\s*x\s*\)/gu, (z, g: string) => { const h = this.w.fns.get(g); return h?.pieces.length === 1 ? ' W ' : z; }), h = [...this.w.fns.values()][0]; const y = q.trim() ? attempt(() => parseMath(q)) : null; if (y) { const z = h && h.pieces.length === 1 ? fill(y, new Map([['W', h.pieces[0].node]])) : y; if ([...variablesIn(z)].every((v) => v === 'x' || this.w.names.includes(v))) { n = z; end = from + bits.slice(0, k).join('').length; } } } }
      const c = to === null || !n ? ' ¿ ' : own((p) => {
        const plain = Number.isFinite(to) ? ev(n!, { ...p, x: to }) : NaN;
        if (Number.isFinite(plain)) return plain;
        const v = goes(bound(n!, p), to, side);
        return v ?? NaN;
      });
      t = `${t.slice(0, m.index)}${c}${t.slice(end)}`;
    }
    if (this.w.eq && /x_?[12]/.test(t) && !/x_?[12]\s*=|x_?1\s*,\s*x_?2\s*=/.test(t)) for (const k of [1, 2]) if (new RegExp(`x_?${k}(?!\\d)`).test(t)) { const c = own((p) => { const z = roots(this.w.eq!, p); return z && !z.first && z.n && Number.isFinite(z.n) ? z.at[k === 1 ? 0 : z.at.length - 1] : NaN; }); t = t.replace(new RegExp(`x_?${k}(?!\\d)`, 'g'), c); }
    t = t.replace(/(?<!\p{L})([fghφFGHPQ])\s*((?:['’′]\s*)*)\(\s*([^()]*(?:\([^()]*\)[^()]*)*)\s*\)/gu, (_m, f: string, d: string, x: string, _o: number) => {
      const fn = this.w.fns.get(f), arg = fn ? attempt(() => parseMath(x)) : null;
      if (!fn || !arg || [...variablesIn(arg)].some((v) => v !== 'x' && !this.w.names.includes(v))) return ' ¿ ';
      const h = fn.pieces.length > 1 && variablesIn(arg).size ? [...t.slice(0, _o).matchAll(/x\s*(<|>|≤|≥|<=|>=)\s*(-?[\d./]+)/g)].pop() : null, hv = h ? numOf(h[2]) : null;
      const at = variablesIn(arg).size ? (hv === null || !h ? null : hv + (h[1][0] === '<' || h[1] === '≤' ? -1e-7 : 1e-7)) : ev(arg, {}), n = deriv(fn, d.replace(/\s/g, '').length, at);
      return give(n && attempt(() => put(n, arg)));
    });
    // E(α) is the area for that α, not e·α.
    t = t.replace(/(?<![\p{L}\\])([A-Z])\s*\(\s*(\p{L})\s*\)/gu, (m, _f: string, x: string) => (this.w.names.includes(x) ? ' ¿ ' : m));
    const q = this.w.quads[this.w.use];
    if (q) {
      if (!this.w.fns.has('P')) t = t.replace(/(?<!\p{L})(P)(S)(?!\p{L})|(?<!\p{L})(S)(P)(?![\p{L}(])/gu, (_m, a?: string, b?: string, d?: string, e?: string) => `${a ?? d}·${b ?? e}`);
      const c = coef(q);
      t = t.replace(/(?<!\p{L})Δ(?![\p{L}'’′])/gu, () => give(c.Δ)).replace(/(?<!\p{L})S(?!\p{L})/gu, () => give(c.S));
      if (!this.w.fns.has('P')) t = t.replace(/(?<!\p{L})P(?![\p{L}(])/gu, () => give(c.P));
    }
    if (this.w.det) t = t.replace(/(?<!\p{L})D(?:_?\{?([xy])\}?)?(?!\p{L})/gu, (_m, v?: string) => give(this.w.det![`D${v ?? ''}`]));
    return { t, by };
  }
  private node(t: string, by: Map<string, Node>): Node | null {
    const s = t.trim();
    const n = attempt(() => parseMath(s));
    if (!n || [...variablesIn(n)].some((v) => !by.has(v) && v !== 'x' && v !== 'y' && !this.w.names.includes(v))) return null;
    return fill(n, by);
  }
  intervals(t: string, by = new Map<string, Node>()): Array<{ z: Interval; at: number; end: number }> {
    const out: Array<{ z: Interval; at: number; end: number }> = [];
    for (let i = 0; i < t.length; i++) {
      if (!/[[(]/.test(t[i]) || !/(?:∈|∪|στο|στα|σε|διάστημα|διαστήματα|και|\bin|on|=)\s*(?:R\s*)?$/iu.test(t.slice(0, i))) continue;
      let depth = 0, cut = -1, tight = -1, j = i + 1;
      for (; j < t.length; j++) { const c = t[j]; if (/[([]/.test(c)) depth++; else if (/[)\]]/.test(c)) { if (!depth) break; depth--; } else if (/[,;]/.test(c) && !depth && !(c === ',' && /\d/.test(t[j - 1]) && /\d/.test(t[j + 1] ?? ''))) cut = cut < 0 ? j : -2; else if (c === ',' && !depth) tight = tight < 0 ? j : -2; }
      if (cut === -1) cut = tight;
      if (cut < 0 || j >= t.length) continue;
      const end = (s: string): Node | number | null => numOf(s) ?? this.node(s, by);
      const [a, b] = [end(t.slice(i + 1, cut)), end(t.slice(cut + 1, j))];
      if (a === null || b === null) continue;
      out.push({ z: { a, b, ina: t[i] === '[', inb: t[j] === ']' }, at: i, end: j + 1 });
      i = j;
    }
    return out;
  }
  segments(line: string): Seg[] {
    // x² + y² = α (α > 0): what stands in brackets is said beside it.
    let t = line.replace(/\(([^()=]*[<>≤≥≠∈][^()=]*)\)/g, ',$1,').replace(new RegExp(String.raw`((?<!\p{L})[${this.w.names.join('')}]\s*)=\s*±\s*(\S+?)(?=[\s,.;:)]|$)`, 'gu'), '$1= $2 ή $1= -$2');
    t = t.replace(new RegExp(String.raw`((?<!\p{L})[${this.w.names.join('')}]\s*)≠\s*±\s*(\S+?)(?=[\s,.;:)]|$)`, 'gu'), '$1≠ $2 και $1≠ -$2');
    t = t.replace(new RegExp(String.raw`((?<!\p{L})[${this.w.names.join('')}]\s*)=\s*(\([^()±]*±[^()±]*\)\s*/\s*\(?-?[\d.]+\)?)`, 'gu'), (_m, l: string, e: string) => `${l}= ${e.replace('±', '+')} ή ${l}= ${e.replace('±', '-')}`);
    t = t.replace(/\s\(\s*\d\s*\)(?=\s|$|[.,;:])/g, ' ').replace(/(?:για κάθε|∀)\s*[α-ωa-z](?:\s*,\s*[α-ωa-z])?\s*∈\s*R(?!\p{L})/giu, (m) => (/x/.test(m) ? 'για κάθε x' : 'για κάθε τιμή'));
    const cut = t.split(/(⇔|⇒|=>|<=>|(?<!\p{L})(?:(?:εάν|αν) και μόνο (?:εάν|αν|όταν)|μόνο (?:όταν|αν|εάν)|ακριβώς όταν|if and only if|only (?:if|when)|άρα|οπότε|επομένως|συνεπώς|δηλαδή|δηλ\.?|τότε|so|hence|then)(?!\p{L}))/iu), out: Seg[] = [];
    for (let i = 0; i < cut.length; i += 2) {
      const sep = i ? cut[i - 1] : '', body = cut[i];
      if (!body.trim()) continue;
      out.push({ ...this.seg(body), link: !i ? '' : /⇔|<=>|μόνο|ακριβώς|only/iu.test(sep) ? '⇔' : '⇒' });
    }
    return out;
  }
  seg(body: string): Omit<Seg, 'link'> {
    const { t: named, by } = this.named(body);
    const spans = this.intervals(named, by), claims: Claim[] = [];
    let t = named, broken = false;
    for (const s of [...spans].reverse()) t = `${t.slice(0, s.at)}§${'§'.repeat(s.end - s.at - 1)}${t.slice(s.end)}`;
    const inside = (x: number, z: Interval, p: P): Bool => {
      const [a, b] = [z.a, z.b].map((e) => (typeof e === 'number' ? e : ev(e, p)));
      if (Number.isNaN(a) || Number.isNaN(b)) return null;
      return (x > a && !near(x, a, 1e-9) || z.ina && near(x, a, 1e-9)) && (x < b && !near(x, b, 1e-9) || z.inb && near(x, b, 1e-9));
    };
    for (const v of this.w.names) for (const m of t.matchAll(new RegExp(String.raw`(?<!\p{L})${v}\s*∈\s*(?:R\s*[-\\]\s*\{([^}]*)\}|\{([^}]*)\}|(§+(?:\s*(?:∪|ή)\s*§+)*))`, 'gu'))) {
      const list = (m[1] ?? m[2])?.split(/[,;]\s+|;/).map(numOf), at = m.index, end = at + m[0].length;
      const zs = spans.filter((s) => s.at >= at && s.at < end).map((s) => s.z);
      if (list?.some((q) => q === null)) { broken = true; continue; }
      claims.push({ sides: [], texts: [], rels: ['∈'], at, end, from: false, pre: named.slice(0, at), post: named.slice(end), vars: new Set([v]), test: list ? (p) => list.some((q) => near(q!, p[v], 1e-9)) === Boolean(m[2] !== undefined) : (p) => some(zs.map((z) => inside(p[v], z, p))) });
    }
    for (const c of [...claims].reverse()) t = `${t.slice(0, c.at)}${'§'.repeat(c.end - c.at)}${t.slice(c.end)}`;
    // Runs of symbols, between words.
    const letters = new Set(['x', 'y', 'e', 'π', ...this.w.names, ...by.keys()]);
    const isMath = (w: string) => { const s = w.replace(FUN, ''); return s.length <= 4 && [...s].every((c) => letters.has(c)) && (w.length > s.length || s.length > 0); };
    const runs: Array<{ at: number; text: string }> = [];
    let run: { at: number; text: string } | null = null;
    for (const m of t.matchAll(/(\p{L}+)|(\d+(?:[.,]\d+)?)|(<=|>=|[<>≤≥≠=])|([-+*/^·()|√²³⁰¹⁴-⁹∞{}[\]])|(\s+)|(.)/gu)) {
      const fine = m[1] ? isMath(m[1]) : !m[6];
      if (!fine) { run = null; continue; }
      if (!run) { if (m[5]) continue; run = { at: m.index, text: '' }; runs.push(run); }
      run.text += m[0];
    }
    for (const r of runs) {
      let s = r.text.trimEnd(), at = r.at;
      if (!/[<>≤≥≠=]/.test(s)) continue;
      const depth = (q: string) => [...q].reduce((d, c) => d + (c === '(' ? 1 : c === ')' ? -1 : 0), 0);
      while (depth(s) > 0 && s.startsWith('(')) { s = s.slice(1); at++; }
      while (depth(s) < 0 && s.endsWith(')')) s = s.slice(0, -1).trimEnd();
      const bits = s.split(/(<=|>=|[<>≤≥≠=])/), texts = bits.filter((_, i) => i % 2 === 0).map((q) => q.trim()), rels = bits.filter((_, i) => i % 2 === 1).map((q) => (q === '<=' ? '≤' : q === '>=' ? '≥' : q));
      const from = texts[0] === '';
      if (from) texts.shift();
      const sides = texts.map((q) => this.node(q, by));
      if (from) rels.shift();
      if (sides.some((n) => !n) || !from && sides.length < 2 || !sides.length) {
        // One side with words in it does not spoil the two beside it.
        broken = true;
        if (sides.length < 3 || sides.filter((n) => !n).length > 1 || sides[0] === null) continue;
        const k = sides.indexOf(null); sides.splice(k, 1); texts.splice(k, 1); if (rels[k - 1] !== '=') continue; rels.splice(k - 1, 1); broken = false;
      }
      const ns = sides as Node[], vars = new Set<string>(); ns.forEach((n) => variablesIn(n, vars));
      claims.push({ sides: ns, texts, rels, at, end: at + s.length, from, pre: named.slice(0, at), post: named.slice(at + s.length), vars, test: (p) => all(rels.map((r2, i) => compare(ev(ns[i], p), r2, ev(ns[i + 1], p)))) });
    }
    claims.sort((a, b) => a.at - b.at);
    const joins = claims.slice(1).map((c, i) => /(?:^|[\s,])(?:ή|or)(?:\s|$)/u.test(t.slice(claims[i].end, c.at)) || /^\s*(?:,|και|and)\s*(?:(?:και|and)\s+)?(?:για\s*|όταν\s*|αν\s*|for\s*|when\s*|if\s*)?$/u.test(t.slice(claims[i].end, c.at)) && [c, claims[i]].every((q) => q.rels.length === 1 && q.rels[0] === '=' && q.texts[0] === c.texts[0] && /^\p{L}$/u.test(c.texts[0])));
    let words = t;
    for (const c of [...claims].reverse()) words = `${words.slice(0, c.at)}¤${words.slice(c.end)}`;
    return { text: body, words: plainWords(words), claims, joins, broken: broken || /¿/.test(t), spans: spans.map((s) => ({ z: s.z, at: s.at })) };
  }
}
const onlyParams = (c: Claim, names: string[]) => c.vars.size > 0 && [...c.vars].every((v) => names.includes(v) || v[0] === '#');
/** Claims put together with «ή» and «και». */
const joined = (cs: Claim[], joins: boolean[]): Prop => {
  const groups: Claim[][] = [];
  cs.forEach((c, i) => { if (i && !joins[i - 1]) groups.push([c]); else if (!groups.length) groups.push([c]); else groups[groups.length - 1].push(c); });
  return (p) => all(groups.map((g) => some(g.map((c) => c.test(p)))));
};

/* ---------- What the exercise asks for ---------- */

interface Goal {
  /** Does what is asked for hold with this value? */
  holds: Prop;
  /** What has to be 0, when the values are separate points. */
  zeros?: Array<(p: P) => number>;
  points?: P[];
  why?: (p: P, holds: boolean) => Pair | null;
}
const REAL = String.raw`(?:πραγματικ\p{L}*\s+)?`;
/** «έχει δύο άνισες ρίζες» as a test of the equation. */
function count(w: string): ((r: Roots) => Bool) | null {
  const re = (s: string) => new RegExp(s, 'u').test(w);
  const sign = re('ετεροσημ') && !re('ομοσημ') ? (r: Roots) => r.n === 2 && r.at[0] * r.at[1] < 0 : re(String.raw`θετικ\p{L}* (?:και ανισ\p{L}* )?(?:ριζ|λυσ)`) ? (r: Roots) => r.at.every((x) => x > 1e-9) : re(String.raw`αρνητικ\p{L}* (?:και ανισ\p{L}* )?(?:ριζ|λυσ)`) ? (r: Roots) => r.at.every((x) => x < -1e-9) : re(String.raw`(?:ριζ|λυσ)\p{L}*(?: \p{L}+){0,3} θετικ`) ? (r: Roots) => r.at.every((x) => x > 1e-9) : re(String.raw`(?:ριζ|λυσ)\p{L}*(?: \p{L}+){0,3} αρνητικ`) ? (r: Roots) => r.at.every((x) => x < -1e-9) : re('θετικ|αρνητικ|ομοσημ|positive|negative|opposite|αντιθετεσ|αντιστροφ|μεγαλυτερ|μικροτερ|ακεραι|ρητ|κοιν') ? null : undefined;
  if (sign === null) return null;
  const and = (f: (r: Roots) => Bool) => (r: Roots) => { const v = f(r); return v && sign ? sign(r) : v; };
  if (re('τουλαχιστον (?:μια|δυο)|το πολυ|at (?:least|most)')) return re('τουλαχιστον μια') ? and((r) => (r.first ? null : r.n >= 1)) : null;
  if (re(String.raw`αδυνατ|(?:δεν|μην) (?:εχει|εχουν|υπαρχουν) (?:καμια )?${REAL}(?:ριζ|λυσ)|(?:καμια|καμμια) ${REAL}(?:ριζα|λυση)|no (?:real )?(?:root|solution)`)) return (r) => r.n === 0;
  if (/(?<!\p{L})(?:δεν|μην?|not)(?!\p{L})/u.test(w)) return null;
  if (re('διπλη|(?<!\\p{L})ισεσ (?:πραγματικεσ )?(?:ριζ|λυσ)|double root|equal roots')) return and((r) => r.double);
  const many = /(?<!\p{L})(?:(τεσσερ\p{L}*|4|four)|(τρεισ|3|three)|(πεντε|5|five))(?: \p{L}+){0,3} (?:ριζ|λυσ|root|solution)/u.exec(w);
  if (many) return and((r) => r.n === (many[1] ? 4 : many[2] ? 3 : 5));
  if (re(String.raw`(?:δυο|2) (?:\p{L}+ )*?(?:ανισ|διαφορετικ|διακεκριμεν)|(?:ανισ|διαφορετικ|διακεκριμεν)\p{L}* (?:\p{L}+ )?(?:ριζ|λυσ)|two (?:distinct|different|unequal)`)) return and((r) => r.n === 2);
  if (re('τρεισ|three')) return (r) => r.n === 3;
  if (re('ετεροσημ')) return and((r) => r.n === 2);
  if (re(String.raw`(?:δυο|2) ${REAL}(?:\p{L}+ )?(?:ριζ|λυσ)|two (?:real )?(?:root|solution)`)) return and((r) => (r.double ? null : r.n === 2));
  if (re(String.raw`(?:ακριβωσ|μονο)? ?(?:μια|μοναδικη|1)(?: (?:και μοναδικη|μονο|ακριβωσ|μοναδικη|απλη))* ${REAL}(?:μοναδικη )?(?:ριζα|λυση)|μοναδικη λυση|(?:exactly )?one (?:root|solution)|unique`)) return and((r) => r.n === 1);
  if (re('ταυτοτητα|αοριστ|απειρεσ|(?:ισχυει|αληθευει) για καθε x|καθε x|identity|infinitely')) return (r) => r.n === Infinity;
  if (re(String.raw`(?:εχει|εχουν|εχω|εχουμε) ${REAL}(?:ριζεσ|λυσεισ|λυση|ριζα)|πραγματικεσ ριζεσ|real roots`)) return and((r) => (r.first ? null : r.n >= 1));
  return null;
}
const zoneOf = (t: string, reader: Reader): Zone => {
  const after = /(?:για (?:κάθε|όλα τα)|∀|for (?:all|every)|,|με|στο|with)\s*x?\s*([^]*)$/iu.exec(t)?.[1] ?? t;
  const s = reader.intervals(t).find((q) => typeof q.z.a === 'number' && typeof q.z.b === 'number' && /x\s*∈\s*$/.test(t.slice(0, q.at)));
  if (s) return { ...s.z, a: s.z.a as number, b: s.z.b as number, ina: s.z.ina && Number.isFinite(s.z.a as number), inb: s.z.inb && Number.isFinite(s.z.b as number) };
  const m = /^\s*(>=|[>≥])\s*(-?[\d.,/]+)(?=$|[\s.,;:)])/u.exec(after) ?? /x\s*(>=|[>≥])\s*(-?[\d.,/]+)\s*(?:[.,;:)]|$)/u.exec(t), v = m && numOf(m[2].replace(/[.,]$/, ''));
  return m && v !== null ? { a: v, b: Infinity, ina: m[1] !== '>', inb: false } : R;
};

/** Really 0 there, and not only small: e^(−20) is no zero. */
const crosses = (f: (p: P) => number, p: P, names: string[]) => { const v = Math.abs(f(p)); return v < 1e-6 && v <= 1e-2 * Math.max(...names.flatMap((k) => [-0.01, 0.01].map((h) => Math.abs(f({ ...p, [k]: p[k] + h })))).filter(Number.isFinite), 0); };
/** Newton from many starts: the points where all are 0. */
function solve(fs: Array<(p: P) => number>, names: string[], grid: number[]): P[] {
  const out: P[] = [], keep = (v: number[]) => {
    const p = Object.fromEntries(names.map((k, i) => { const r = Math.round(v[i] * 5040) / 5040; return [k, near(r, v[i], 1e-7) ? r : v[i]]; }));
    if (fs.every((f) => crosses(f, p, names)) && names.every((k) => Math.abs(p[k]) < 500) && !out.some((q) => names.every((k) => near(q[k], p[k], 1e-6)))) out.push(p);
  };
  if (names.length === 1) {
    const k = names[0], z = scan((v) => { try { return fs[0]({ [k]: v }); } catch { return NaN; } }, false);
    for (const v of [...z.zeros, ...grid]) keep([v]);
    return out;
  }
  if (fs.length < 2) return [];
  const starts = [0.3, -1.7, 4.1, -9.3];
  for (const a of starts) for (const b of starts) {
    let v = [a, b];
    for (let i = 0; i < 30; i++) {
      const at = (u: number[]) => fs.slice(0, 2).map((f) => f({ [names[0]]: u[0], [names[1]]: u[1] })), f0 = at(v), h = 1e-5;
      const [da, db] = [at([v[0] + h, v[1]]), at([v[0], v[1] + h])].map((q) => q.map((y, j) => (y - f0[j]) / h)), det = da[0] * db[1] - db[0] * da[1];
      if (!Number.isFinite(det) || Math.abs(det) < 1e-9) break;
      const s = [(f0[0] * db[1] - db[0] * f0[1]) / det, (da[0] * f0[1] - f0[0] * da[1]) / det];
      v = [v[0] - s[0], v[1] - s[1]];
      if (Math.abs(s[0]) + Math.abs(s[1]) < 1e-12) break;
    }
    if (v.every(Number.isFinite)) keep(v);
  }
  return out;
}

const ASK = /(?<!\p{L})να (?:\p{L}+ )?(?:βρ|προσδιορ|υπολογ|λυθ|λυσ|εξετ|μελετ|αποδ|δει|καθορ|διερευν)|για ποι|ποι[αεο]\p{L}* (?:τιμ|πρεπει|ειναι)|(?<!\p{L})(?:βρειτε|βρεσ|λυστε|δειξτε|αποδειξτε|νδο|ν\.?δ\.?ο|προσδιοριστε|υπολογιστε|εξεταστε|μελετηστε|find|solve|show|prove|determine|for wh)(?!\p{L})/u;

function goalOf(t: string, w: string, reader: Reader, eq: Node | null, given: Prop): Goal | null {
  const { fns, names } = reader.w, main = [...fns.entries()][0], f = main?.[1], seg = reader.seg(t), one = names.length === 1;
  const x0s = (() => { const m = /(?:στ[οα]|για|σημει[οα]|θεση|θεσεισ|τετμημενη|at)\s+(?:(?:το|τα|σημει[οα]|με τετμημενη|θεσεισ|τιμεσ)\s+)*((?:x_?\d?\s*=\s*)?-?[\d.,/]*\d(?:\s*(?:,|και|and)\s*(?:το\s+)?(?:x_?\d?\s*=\s*)?-?\d[\d/]*)*)(?!\s*[<>≤≥\d])/u.exec(w); return m ? m[1].split(/\s*(?:,\s+|και|and)\s*/u).map((q) => numOf(q.replace(/^.*=\s*/, '').replace(/[.,]$/, ''))).filter((v): v is number => v !== null) : []; })();
  const zs: Array<(p: P) => number> = [], also: Prop[] = [];
  let why: Goal['why'];
  const spans = (q: string): Zone[] => reader.intervals(q).filter((y) => typeof y.z.a === 'number' && typeof y.z.b === 'number').map(({ z }) => ({ a: z.a as number, b: z.b as number, ina: z.ina && Number.isFinite(z.a as number), inb: z.inb && Number.isFinite(z.b as number) }));
  /* f(2) = 4 as something given. */
  for (const c of seg.claims) if (onlyParams(c, names) && c.rels.length === 1 && c.rels[0] === '=' && /[fghφPQ]\s*['’′]*\s*\(/.test(t) && !names.includes(c.texts[0]) && !names.includes(c.texts[1])) zs.push((p) => ev(c.sides[0], p) - ev(c.sides[1], p));
  const node = f?.pieces.length === 1 ? f.pieces[0].node : null, d1 = node && attempt(() => D(node));
  if (f && f.pieces.length > 1 && /συνεχ|παραγωγισ|παρ\/μη|continuous|differentiab/.test(w)) {
    const smooth = /παραγωγισ|παρ\/μη|differentiab/.test(w), at = f.joins.filter((x) => f.pieces.some((q) => q.on(x)));
    const near_ = (p: P): Fn => ({ ...f, pieces: f.pieces.map((q) => ({ ...q, node: bound(q.node, p) })), at: (x) => { const q = f.pieces.find((z) => z.on(x)); return q ? ev(q.node, { ...p, x }) : NaN; } });
    for (const x of at) {
      for (const s of [-1, 1] as const) {
        const q = f.pieces.find((z) => z.on(x + s * 1e-9));
        if (!q) return null;
        const v = ev(q.node, { x, ...Object.fromEntries(names.map((k) => [k, 0.7])) });
        if (q.on(x) && Number.isFinite(v)) { /* The value is this side's own. */ } else zs.push(Number.isFinite(v) ? (p) => ev(q.node, { ...p, x }) - near_(p).at(x) : (p) => (edge(q.node, p, x, s) ?? beside(near_(p), x, s) ?? NaN) - near_(p).at(x));
      }
      if (smooth) { const ds = [-1, 1].map((s) => attempt(() => D(f.pieces.find((z) => z.on(x + s * 1e-9))!.node))); if (ds.some((n) => !n)) return null; zs.push((p) => ev(ds[0]!, { ...p, x }) - ev(ds[1]!, { ...p, x })); }
    }
    if (!zs.length) return null;
  } else if (node && d1 && /ακροτατ|(?:μεγιστ|ελαχιστ)\p{L}*|καμπη|κρισιμ|extrem|maximum|minimum|inflection/u.test(w) && x0s.length && !/διαφορεσ τιμεσ|μελετ|να βρειτε το (?:ελαχιστο|μεγιστο)/.test(w)) {
    const bendy = /καμπη|inflection/.test(w), d = bendy ? attempt(() => D(d1)) : d1;
    if (!d) return null;
    for (const x of x0s) zs.push((p) => ev(d, { ...p, x }));
    const v = /(?:ισο με|ιση με|(?:το|τιμη|ειναι|equal to|value))\s+(-?[\d.,/]*\d)(?!\s*[<>=\d])\s*(?:[.,;]|$|\s)/u.exec(w.replace(/x_?\d?\s*=\s*-?[\d.,/]*\d/gu, '')), y = v && x0s.length === 1 ? numOf(v[1]) : null;
    if (y !== null && y !== undefined && !(x0s.includes(y) && !/ισο|ιση|τιμη/.test(w))) zs.push((p) => ev(node, { ...p, x: x0s[0] }) - y);
    const kind = x0s.length > 1 ? 0 : /μεγιστ|maximum/.test(w) ? -1 : /ελαχιστ|minimum/.test(w) ? 1 : 0;
    if (!bendy) for (const x of x0s) also.push((p) => { const s = turns({ pieces: [{ node, on: () => true }], joins: [], node, at: (u) => ev(node, { ...p, x: u }) }, x, true, true); return s === null ? null : kind ? s === kind : s !== 0; });
    why = (p, ok) => (ok ? null : [`Τότε στο $x=${show(x0s[0])}$ δεν υπάρχει το ακρότατο που ζητείται.`, `Then there is no such extremum at $x=${show(x0s[0])}$.`]);
  } else if (node && d1 && /εφαπτ|tangent/.test(w) && x0s.length === 1) {
    const l = /y\s*=\s*(.+?)(?=\s*(?:$|[;]|\.\s|,\s|στο|να|για|και|at|\p{L}{3}))/u.exec(t), m = l && attempt(() => parseMath(l[1])), x = x0s[0];
    const slope = /(?:κλιση|συντελεστη διευθυνσησ|slope)\s+(?:ισο με |ιση με |το |τον |of )?(-?[\d/.,]*\d)/u.exec(w);
    const turn = /γωνια\s+(?:\p{L}+ )*?(?:\p{L}\s*=\s*)?(\d+)\s*(?:°|ο(?!\p{L})|μοιρ)/u.exec(w);
    if (m) { zs.push((p) => ev(d1, { ...p, x }) - (ev(m, { ...p, x: 1 }) - ev(m, { ...p, x: 0 }))); if (!/παραλληλ|καθετ|parallel|perpendicular/.test(w)) zs.push((p) => ev(node, { ...p, x }) - ev(m, { ...p, x })); if (/καθετ|perpendicular/.test(w)) { zs.pop(); const k = ev(m, { x: 1 }) - ev(m, { x: 0 }); if (!Number.isFinite(k) || !k) return null; zs.push((p) => ev(d1, { ...p, x }) * k + 1); } }
    else if (turn && Number(turn[1]) % 90) zs.push((p) => ev(d1, { ...p, x }) - Math.tan((Number(turn[1]) * Math.PI) / 180));
    else if (slope && numOf(slope[1]) !== null) zs.push((p) => ev(d1, { ...p, x }) - numOf(slope[1])!);
    else if (/παραλληλ\p{L}* (?:στον|με τον|προσ τον) (?:αξονα )?(?:των )?x|οριζοντια/u.test(w)) zs.push((p) => ev(d1, { ...p, x }));
    else return null;
  } else if (node && /πολυων|ριζα τ|παραγοντα|διαιρ|υπολοιπο|divi|remainder|factor|διερχεται|passes/u.test(w) && !/εξισωση/.test(w)) {
    for (const part of t.split(/,\s|\.\s|\sκαι\s(?=(?:(?:το|η|όταν|αν|με|αφήνει|δίνει|διαιρ\p{L}*)\s)|υπόλοιπο)|\sενώ\s/u)) {
      const facts = /παράγοντ|διαιρ|διαίρ|factor|divi|υπόλοιπο|remainder/iu.test(part) ? [...part.matchAll(/(?<![\p{L}\d²³^])(?<![-+*/^]\s?)\(?\s*(x\s*[-+]\s*\d+(?:\/\d+)?)\s*\)?(?!\s*[-+=]\s*[\dx])/gu)] : [];
      const wide = facts.length ? null : /(?:παράγοντα|διαιρείται με|διαιρεί|factor)\s+(?:το\s+|την\s+)?(?:πολυώνυμο\s+)?\(?\s*(x(?:²|\^2)[^,;.=]*?)\s*\)?(?=\s*(?:[,;.]|$|να|και|\p{L}{3}))/iu.exec(part), g = wide && attempt(() => roots(parseMath(wide[1]), {}));
      if (g && g.n === 2) for (const x of g.at) zs.push((p) => ev(node, { ...p, x }));
      const rest = /υπόλοιπο|remainder/iu.test(part), v = rest ? /(?:υπόλοιπο|είναι|ίσο με|remainder|is|=)\s*(?:είναι\s+|ίσο με\s+|το\s+|υ\s*=\s*|of\s+)?(-?\d+)(?!\s*[x²³\d])/iu.exec(part.replace(/x\s*[-+]\s*\d+/g, 'x'))?.[1] : '0';
      if (facts.length && v === undefined) return null;
      for (const m of facts) { const x = roots(parseMath(m[1]), {})!.at[0]; zs.push((p) => ev(node, { ...p, x }) - Number(v)); }
    }
    const m = /ριζα\s+(?:του\s+)?(?:το\s+|τον\s+|τον αριθμο\s+|x\s*=\s*|the number\s+)*(-?\d+(?:\/\d+)?)(?![\p{L}\d\/]|\s*[=xα-ω]\s*[-+=])/u.exec(w) ?? /(?:^|\s)(?:το|τον αριθμο|ο αριθμοσ)\s+(-?\d+(?:\/\d+)?)\s+(?:ειναι |ωσ |για )?(?:ειναι )?ριζα/u.exec(w), v = m && numOf(m[1]);
    if (m && v !== null) zs.push((p) => ev(node, { ...p, x: v }));
    for (const q of t.matchAll(/(?:σημείο|από το|point)\s*\p{Lu}?\s*\(\s*(-?[\d./]+)\s*[,;]\s*(-?[\d./]+)\s*\)/gu)) { const [a, b] = [numOf(q[1]), numOf(q[2])]; if (a !== null && b !== null) zs.push((p) => ev(node, { ...p, x: a }) - b); }
    if (!zs.length) return null;
  } else if (!zs.length && node && d1 && /(\d)\s*(?:ου|oυ|ησ|η)?\s*βαθμου/.test(w) && /P|πολυων/.test(t + w) && !/εξισωση|ανισωση/.test(w)) {
    const k = Number(/(\d)\s*(?:ου|oυ|ησ|η)?\s*βαθμου/.exec(w)![1]), ds = [node]; for (let i = 0; i <= k; i++) ds.push(D(ds[i]));
    const nil = (n: Node, p: P) => [0.4, -1.3, 2.2].every((x) => zero(ev(n, { ...p, x })));
    return { holds: (p) => nil(ds[k + 1], p) && !nil(ds[k], p), why: (p, ok) => (ok ? null : ['Τότε το πολυώνυμο δεν έχει αυτόν τον βαθμό.', 'Then the polynomial is not of this degree.']) };
  } else if (!zs.length && node && /(?:εφαρμοζεται|ισχυει|ικανοποι|πληρ)/.test(w) && /bolzano|μπολζανο/.test(w)) {
    const z = reader.intervals(t).map((q) => q.z).find((q) => typeof q.a === 'number' && typeof q.b === 'number');
    return z ? { holds: (p) => compare(ev(node, { ...p, x: z.a as number }) * ev(node, { ...p, x: z.b as number }), '<', 0), why: (p, ok) => (ok ? null : ['Τότε οι τιμές στα άκρα δεν είναι ετερόσημες.', 'Then the values at the ends do not have opposite signs.']) } : null;
  } else if (!zs.length && node && d1 && /(?:γνησ|γν\.?)\s*\p{L}*\.?\s*(?:αυξουσ|φθινουσ|αυξ|φθιν)|↑|↓|strictly (?:in|de)creasing/u.test(w) && (/στο r(?!\p{L})|σε ολο το|για καθε x|on r(?!\p{L})/u.test(w) || spans(t).length === 1)) {
    const z = spans(t)[0] ?? R, rel = /φθιν|↓|decreas/.test(w) ? '≤' : '≥';
    return { holds: (p) => { const v = always(d1, rel, p, z); return v && [0.31, -1.7, 2.9].every((x) => zero(ev(d1, { ...p, x }))) ? false : v; }, why: (p, ok) => (ok ? ['Η παράγωγος μπορεί να μηδενίζεται σε μεμονωμένα σημεία και η $f$ να είναι και πάλι γνησίως μονότονη.', 'The derivative may be 0 at single points and $f$ still be strictly monotonic.'] : ['Τότε η παράγωγος αλλάζει πρόσημο.', 'Then the derivative changes sign.']) };
  } else if (!zs.length && node && d1 && /(?:δεν|μην) (?:εχει|παρουσιαζει) (?:\p{L}+ )?ακροτατ|no extrem/u.test(w)) {
    return { holds: (p) => some([always(d1, '≥', p), always(d1, '≤', p)]) };
  } else if (!zs.length && node && /πεδιο ορισμου|οριζεται (?:για καθε|σε ολο|στο r)|domain/.test(w) && /ολο το r|το r(?!\p{L})|για καθε x|σε ολο/u.test(w)) {
    const need: Array<[Node, string]> = [], go = (n: Node): void => { if (n.k === 'fn') { if (n.name === 'ln' || n.name === 'log') need.push([n.a, '>']); if (n.name === 'sqrt') need.push([n.a, '≥']); } if (n.k === 'bin') { if (n.op === '/' && variablesIn(n.b).has('x')) need.push([n.b, '≠']); go(n.a); go(n.b); } else if (n.k === 'neg' || n.k === 'fn') go(n.a); };
    go(node);
    if (need.length !== 1) return null;
    const [u, rel] = need[0];
    return { holds: (p) => (rel === '≠' ? some([always(u, '>', p), always(u, '<', p)]) : always(u, rel, p)) };
  } else if (!zs.length) {
    /* An inequality for every x. */
    const c = seg.claims.find((q) => q.vars.has('x') && [...q.vars].some((v) => names.includes(v)) && !q.vars.has('y') && q.rels.every((r) => /[<>≤≥]/.test(r)));
    if (c && /για (?:καθε|ολα τα|ολουσ τουσ) (?:\p{L}+ )*x|∀\s*x|για καθε (?:πραγματικ|τιμη του x)|for (?:all|every)/u.test(w)) {
      const z = zoneOf(t, reader);
      return { holds: (p) => all(c.rels.map((r, i) => always(B('-', c.sides[i], c.sides[i + 1]), r, p, z))), why: (p) => { const q = quad(B('-', c.sides[0], c.sides[1]), p); return q && !q[0] ? ['Τότε δεν μένει δευτέρου βαθμού: κοιτάξτε τι γίνεται σε αυτή την τιμή.', 'Then it is no longer of the second degree: see what happens at this value.'] : null; } };
    }
    const lim = /lim\s*_?\s*[{(]?\s*x\s*→\s*([^})\s]+)\s*[})]?\s*(.+?)\s*=\s*(-?[\d./]+)(?=\s*(?:$|[.;,]))/u.exec(t);
    if (lim) {
      const n = attempt(() => parseMath(lim[2])) ?? (f && /^\(?\s*[fgh]\s*\(\s*x\s*\)/.test(lim[2]) ? node : null), to = numOf(lim[1]), v = numOf(lim[3]);
      return n && to !== null && v !== null && [...variablesIn(n)].every((q) => q === 'x' || names.includes(q)) ? { holds: (p) => { const l = goes(bound(n, p), to, 0); return l === null ? (Number.isFinite(to) ? null : false) : near(l, v, 1e-5); } } : null;
    }
    /* x² + y² − 4x + 2y + μ = 0: a circle, or one with a given radius. */
    const round = /κυκλ|circle/.test(w) ? seg.claims.find((q) => q.rels.join() === '=' && q.vars.has('x') && q.vars.has('y')) : null;
    if (round) {
      const F = (p: P, x: number, y: number) => ev(round.sides[0], { ...p, x, y }) - ev(round.sides[1], { ...p, x, y });
      const square = (p: P) => { const f0 = F(p, 0, 0), [a, b, c, d] = [F(p, 1, 0), F(p, -1, 0), F(p, 0, 1), F(p, 0, -1)], k = (a + b) / 2 - f0, l = (c + d) / 2 - f0; return near(k, l, 1e-9) && !zero(k) && near(F(p, 1, 1), a + c - f0, 1e-9) ? (((a - b) / 2 / k) ** 2 + ((c - d) / 2 / k) ** 2) / 4 - f0 / k : NaN; };
      const m = /ακτινα\w*\s+(?:\p{L}\s*=\s*|ιση με\s+|ισο με\s+)?(\d+)(?![\d\p{L}√/.,]\d)/u.exec(w) ?? /radius\s+(\d+)/.exec(w);
      if (/εφαπτ|τεμν|σημει|ευθει|κεντρο|διερχ|tangent|cent/.test(w)) return null;
      if (m) zs.push((p) => square(p) - Number(m[1]) ** 2);
      else return /παριστ|ειναι (?:εξισωση )?κυκλ|represent/.test(w) && !/ακτιν|radius/.test(w) ? { holds: (p) => compare(square(p), '>', 0) } : null;
    }
    if (!round && !eq) return null;
    if (eq && !round) {
    const pair = /(?:x_?1|x₁)/.test(t) ? /(?<![\p{L}\d])((?:[\d(/+*·-]|\s)*x_?1.*?=\s*-?[\d./]+)/u.exec(t.replace(/(?:ρίζ\p{L}*|λύσ\p{L}*|roots)\s*(?:τις\s+)?x_?1\s*(?:,|και|and)\s*x_?2/giu, ' ')) : null;
    if (pair) {
      const [l, r] = pair[1].replace(/x_?1/g, 'U').replace(/x_?2/g, 'V').replace(/^\s*(?:και|με)\s/u, '').split('=').map((q) => attempt(() => parseMath(q)));
      if (!l || !r || [...variablesIn(l)].some((v) => v !== 'U' && v !== 'V')) return null;
      const at = (p: P): Bool => { const q = roots(eq, p); return !q ? null : q.first || q.n === 0 ? false : compare(ev(l, { U: q.at[0], V: q.at[q.at.length - 1] }), '=', ev(r, {})); };
      return { holds: (p) => (/ανισ|διαφορετικ/.test(w) && roots(eq, p)?.n !== 2 ? false : at(p)), why: (p, ok) => (!ok && roots(eq, p)?.n === 0 ? ['Τότε η εξίσωση δεν έχει πραγματικές ρίζες.', 'Then the equation has no real roots.'] : null) };
    }
    const r = /ριζα\s+(?:τησ\s+)?(?:το\s+|τον\s+|τον αριθμο\s+|x\s*=\s*)+(-?\d+(?:\/\d+)?)(?![\p{L}\d\/]|\s*[=xα-ω]\s*[-+=])/u.exec(w) ?? /(?:^|\s)(?:το|τον αριθμο|ο αριθμοσ)\s+(-?\d+(?:\/\d+)?)\s+(?:ειναι |ωσ |για )?(?:ειναι )?ριζα/u.exec(w), v = r && numOf(r[1]);
    if (r && v !== null) zs.push((p) => ev(eq, { ...p, x: v }));
    else {
      if (/(?:δειξ|δειχθ)/.test(w) && !/αν και μονο/.test(w)) return null;
      const n = count(w) ?? (/εφαπτ|tangent/.test(w) ? (z: Roots) => z.double : /(?:δυο|2) (?:\p{L}+ )*σημεια|τεμν/u.test(w) ? (z: Roots) => z.n === 2 : /(?:δεν|κανενα|χωρισ) (?:\p{L}+ )*(?:κοιν|σημει)/u.test(w) ? (z: Roots) => z.n === 0 : within_ && /εχει (?:\p{L}+ )?(?:ριζα|λυση)|has a (?:root|solution)/u.test(w) ? (z: Roots) => z.n > 0 : null);
      if (!n) return null;
      return { holds: (p) => { const q = rootsIn(eq, p); return q && n(q); }, why: (p) => { const q = roots(eq, p); return q?.first ? ['Τότε μηδενίζεται ο συντελεστής του $x^2$ και η εξίσωση δεν είναι δευτέρου βαθμού.', 'Then the coefficient of $x^2$ is 0 and the equation is not of the second degree.'] : q ? (q.n === 0 ? ['Τότε η εξίσωση δεν έχει πραγματικές ρίζες.', 'Then the equation has no real roots.'] : q.double ? ['Τότε η εξίσωση έχει διπλή ρίζα.', 'Then the equation has a double root.'] : q.n === 2 ? ['Τότε η εξίσωση έχει δύο άνισες ρίζες.', 'Then the equation has two unequal roots.'] : null) : null; } };
    }
    }
  }
  if (!zs.length || !one && zs.length < names.length) return null;
  const grid = Array.from({ length: 41 }, (_, i) => i - 20), points = solve(zs, names, one ? grid : []).filter((p) => given(p) !== false);
  if (points.length > 8) return null;
  return { zeros: zs, points, why, holds: (p) => { const v = zs.map((z) => z(p)); return v.some((q) => Number.isNaN(q)) ? null : v.every((q, i) => Math.abs(q) < 1e-12 || Math.abs(q) < 1e-6 && crosses(zs[i], p, names)) ? all(also.map((q) => q(p))) : false; } };
}

/* ---------- Was the whole sentence understood? ---------- */

/** The words of a sentence, without the one- and two-letter ones and the names of functions. */
const wordsOf = (t: string) => (t.match(/(?<![\p{L}\d'’′])\p{L}{3,}(?![\p{L}'’′(])/gu) ?? []).filter((w) => !/^(?:lim|sin|cos|tan|log|exp|sqrt|συν|εφ|ημ|det)$/.test(w) && !/^(?:ln|log|e)?[α-ω]*x[α-ω]*$/.test(w));
const only = (stems: string) => new RegExp(`^(?:${stems})$`, 'u');
/** Words that join, and words any sentence about values may have. */
const PLAIN = 'και|ειτε|στον|στην|στισ|στουσ|στο|στη|στα|τον|την|τησ|των|τισ|τουσ|του|για|απο|προσ|οταν|οποτε|αρα|επομενωσ|συνεπωσ|δηλαδη|δηλ|τοτε|αφου|επειδη|γιατι|διοτι|ειναι|ηταν|εχει|εχουν|εχουμε|εχω|εχοντασ|ενα|ενασ|μια|μιασ|δυο|μονο|μονη|μοναδικ\\p{L}*|ακριβωσ|πρεπει|θελ(?:ω|ουμε)|ισχυ\\p{L}*|δεν|μην|καθε|ολα|ολοι|ολεσ|ετσι|λοιπον|τελικα|συνολικα|απαντηση|συμπερασμα|ζητουμεν\\p{L}*|ζηταμε|τιμη|τιμεσ|τιμων|δεκτ\\p{L}*|που|θα|ωστε|αυτο|αυτη|αυτεσ|αυτα|συμβαινει|εαν|επισησ|επιπλεον|μαζι|προκυπτει|βρισκ\\p{L}*|παιρν\\p{L}*|γινεται|γραφεται|δινει|περιπτωση|περ|οι|εξισωσ\\p{L}*|πραγματικ\\p{L}*|αριθμ\\p{L}*|the|and|for|all|every|when|only|then|therefore|hence|thus|must|need|not|has|have|this|value|values|equation|real|answer|are|that|with|which|case|finally|holds|true';
/** What else may stand there, by what is judged. */
const SAYS = {
  count: only(`${PLAIN}|ριζ\\p{L}*|λυσ\\p{L}*|ανισ\\p{L}*|ισεσ|διαφορετικ\\p{L}*|διπλ\\p{L}*|τρεισ|τεσσερ\\p{L}*|καμια|καμμια|κανενα|αδυνατ\\p{L}*|αοριστ\\p{L}*|ταυτοτητα|απειρ\\p{L}*|two|one|three|roots?|solutions?|distinct|different|double|equal|unequal|exactly|impossible|identity`),
  every: only(`${PLAIN}|γνησιωσ|αυξουσ\\p{L}*|φθινουσ\\p{L}*|προσημο|παραγωγοσ|θετικ\\p{L}*|αρνητικ\\p{L}*|συναρτηση|function|positive|negative|derivative`),
  solutions: only(`${PLAIN}|λυσ\\p{L}*|ανισωσ\\p{L}*|ανισοτητα|αληθευει|διαιρ\\p{L}*|φορα|αλλαζει|μελη|αδυνατ\\p{L}*|solutions?|inequality|divid\\p{L}*`),
  divided: only(`${PLAIN}|ριζ\\p{L}*|λυσ\\p{L}*|διαιρ\\p{L}*|διωχν\\p{L}*|απλοποι\\p{L}*|μελ[ηο]\\p{L}*|αδυνατ\\p{L}*|συστημα|divid\\p{L}*|sides?|cancel\\p{L}*|solutions?|roots?|unique`),
  monotonic: only(`${PLAIN}|γνησιωσ|αυξουσ\\p{L}*|φθινουσ\\p{L}*|μονοτον\\p{L}*|συναρτηση|function|strictly|increasing|decreasing|monotonic`),
  asked: only(`${PLAIN}|ριζ\\p{L}*|λυσ\\p{L}*|ανισ\\p{L}*|διπλ\\p{L}*|ισεσ|διαφορετικ\\p{L}*|ανισωσ\\p{L}*|γνησιωσ|αυξουσ\\p{L}*|φθινουσ\\p{L}*|συναρτηση|θεωρημα|fermat|bolzano|rolle|μπολζανο|ακροτατ\\p{L}*|τοπικ\\p{L}*|μεγιστ\\p{L}*|ελαχιστ\\p{L}*|συνεχησ|παραγωγισιμη|συντελεστη\\p{L}*|ακτινα|κεντρο|παραγοντα\\p{L}*|βαθμου|μεχρι|απλοποιω|roots?|solutions?|distinct|different|two`),
};
/** The words of a question whose meaning the goals above cover. One more word may be one more condition. */
const ASKED = only(`${PLAIN}|βρ\\p{L}*|προσδιορ\\p{L}*|υπολογ\\p{L}*|λυθ\\p{L}*|λυσ\\p{L}*|λυστε|εξετα\\p{L}*|εξετασ\\p{L}*|μελετ\\p{L}*|διερευν\\p{L}*|δειξ\\p{L}*|αποδειξ\\p{L}*|αποδειχθ\\p{L}*|δειχθει|ποι\\p{L}*|ποσ\\p{L}*|οποι\\p{L}*|οτι|εστω|διν\\p{L}*|υπαρχ\\p{L}*|μετα|οπου|διαφορεσ|δυνατ\\p{L}*|πληθοσ|ριζ\\p{L}*|ανισ\\p{L}*|ισεσ|ισο|ιση|διαφορετικ\\p{L}*|διπλη|δυο|τρεισ|ακριβωσ|τουλαχιστον|συναρτησ\\p{L}*|συνεχησ|παραγωγισιμη|παραγωγιζεται|παραγωγοσ|ακροτατ\\p{L}*|μεγιστ\\p{L}*|ελαχιστ\\p{L}*|τοπικ\\p{L}*|παρουσιαζει|γνησιωσ|αυξουσα|φθινουσα|ανισωσ\\p{L}*|ανισοτητα|αληθευει|πολυων\\p{L}*|παραγοντα\\p{L}*|υπολοιπο|διαιρ\\p{L}*|αφηνει|εφαπτομεν\\p{L}*|εφαπτ\\p{L}*|παραλληλ\\p{L}*|καθετ\\p{L}*|ευθεια\\p{L}*|κλιση|γωνια|σχηματιζει|σημει\\p{L}*|κυκλ\\p{L}*|κεντρο|ακτινα|παριστανει|τεμν\\p{L}*|κοινα?|κοινο|γραφικη\\p{L}*|παραστασ\\p{L}*|παραβολ\\p{L}*|αξονα|βαθμ\\p{L}*|οριο|πεδιο|ορισμου|οριζεται|ολο|ολοκληρο|αδυνατη|θεωρημα|bolzano|μπολζανο|rolle|fermat|εφαρμοζεται|συστημα|μονοτονια|παραμετρ\\p{L}*|παρασταση|διερχεται|περναει|εξισωση|κρισιμ\\p{L}*|διανυσμα\\p{L}*|θετικ\\p{L}*|αρνητικ\\p{L}*|find|solve|show|determine|does|function|roots?|solutions?|distinct|different|two|double|various|tangent|line|parallel|circle|represent\\p{L}*|local|extrem\\p{L}*|maximum|minimum|polynomial|divid\\p{L}*|remainder|factor|inequality|continuous|differentiable|strictly|increasing|decreasing|what|given|let|such|point|parameter`);

/* ---------- The solution, line by line ---------- */

const LABEL = /^\s*(?:(?:\d\s*η\s+)?(?:περ[ίι]πτωση|περ\.|case)\s*[\p{L}\d]{0,3}\s*[:.)]?\s*|[•·▪►◦*●○‣■✓✔➢→]\s*|[-–—]\s+|(?:[α-ωa-hj-w]|i{1,3}|iv|\d)\s*\)\s*)(?=\S)/iu;
const CASE = /^(?:(?:και|αντιστροφα|επαληθευση|πραγματι|ομοια|ενω|τωρα|οταν)\s*[,:]?\s+)?(?:για|αν|εαν|οταν|εστω|if|for|when)(?!\p{L})(?!\s*(?:ναδειξ|να ))/u;
const MUST = /(?<!\p{L})(?:πρεπει|θελ(?:ω|ουμε)|ζηταμε|αν και μονο|μονο (?:οταν|αν|για)|ακριβωσ οταν|αρκει και|must|need|if and only|only (?:if|when))(?!\p{L})/u;
const NOT = /(?<!\p{L})(?:δεν|οχι|not|μην)(?!\p{L})/u;
const ENDS = /(?<!\p{L})(?:αρα|οποτε|επομενωσ|συνεπωσ|τελικα|ωστε|λοιπον|συμπερασμα|απαντηση|ζητουμεν|συνολικα|δεκτ|so|hence|therefore|finally|answer)(?!\p{L}{4})/u;
const SUM = /(?<!\p{L})(?:τελικα|συνεπωσ|επομενωσ|συνολικα|συμπερασμα|απαντηση|ζητουμεν|συναληθ|αρα|finally|therefore)/u;

export function parameters(c: StepCheck, text: string, lang: Lang, first_: StepCheck = c): StepCheck {
  left = WORK; stop = Date.now() + 4000;
  worth.clear();
  within_ = null;
  const raw = text.split('\n').slice(0, 60).map((t) => t.slice(0, 400).replace(/(=\s*-?\d[\d.,/]*)\s*(?:->|→)\s*(?=[^=\n]*=)/g, '$1 ⇔ ').replace(/[−–](?=\s*[\d\p{L}(√|∞])/gu, '-').replace(/\$/g, '').replace(/[₀-₉]/g, (q) => q.normalize('NFKC')).replace(/ℝ/g, 'R').replace(/\\cup/g, '∪').replace(/\\infty|άπειρο/g, '∞').replace(/([-+])\s+∞/g, '$1∞').replace(/⟺|\\iff|\\Leftrightarrow/g, '⇔').replace(/\\Rightarrow|⟹/g, '⇒').replace(/(?<!\p{L})([αβγκλμabkm])\s*,\s*([αβγκλμabkm])\s*(>=|<=|[<>≤≥≠])\s*(-?\d+(?:[.,/]\d+)?)/gu, '$1 $3 $4, $2 $3 $4'));
  if (raw.length < 2) return c;
  const asks = (t: string) => ASK.test(plainWords(t)) || /[;?]\s*$/.test(t);
  // The question may take two lines.
  let q = 0;
  if (!asks(raw[0]) && raw[1] && asks(raw[1])) q = 1;
  const stated = raw.slice(0, q + 1).join(' ').replace(/\(([^()=]*[<>≤≥≠][^()=]*)\)/g, ',$1,');
  if (!asks(stated)) return c;
  const names = lettersOf(stated);
  if (!names.length || names.length > 2 || !/x/.test(stated) && !/διανυσμα|vector/.test(plainWords(stated))) return c;
  const w = plainWords(stated);

  /* What is known: the functions, the equation, what the parameter may be. */
  const world: World = { span: null, names, fns: new Map(), quads: [], use: 0, det: null, eq: null }, reader = new Reader(world);
  const single = (t: string) => (/(?:αν|για|if|when)\s+x\s*[<>≤≥≠=]/.test(t) || (t.match(/(?<!\p{L})[fgh]\s*\(\s*x\s*\)\s*=/gu) ?? []).length > 1 ? t.replace(/(?<!\p{L})([fgh])\s*\(\s*(-?\d+(?:\/\d+)?)\s*\)\s*=\s*([^,;=]+?)(?=\s*(?:,|;|και\s|\.|$))/gu, '$1(x) = $3 αν x = $2') : t);
  raw.forEach((t, i) => { if (i <= q || i < 5) for (const [n, f] of functionsIn(i <= q ? single(t) : t, raw.slice(i + 1, i + 3), names)) if (!world.fns.has(n) && !(i > q && [...world.fns.values()].some((g) => g.pieces.length > 1))) world.fns.set(n, f); });
  // «Να βρείτε το α ώστε η f, όπου f(x) = … αν x < 0 και f(x) = …»: one function, spread over the sentence.
  const said = reader.seg(stated);
  const eqs = said.claims.filter((k) => k.rels.length === 1 && k.rels[0] === '=' && !k.from && k.vars.has('x'));
  const own = eqs.find((k) => !k.vars.has('y') && !/[\p{L})]$/u.test(k.pre) && !/(?:[)\dx]\s*[fgh]\s*\(\s*x\s*\)|[fgh]\s*\(\s*x\s*\)\s*[-+*·])[^=]*=/u.test(stated) && [-1.3, 0.7, 2.1].some((x) => !zero(ev(k.sides[0], { x, [names[0]]: 1.37, [names[1] ?? '_']: -0.83 }) - ev(k.sides[1], { x, [names[0]]: 1.37, [names[1] ?? '_']: -0.83 }))));
  let eq: Node | null = own ? B('-', own.sides[0], own.sides[1]) : null;
  const flat = eqs.filter((k) => k.vars.has('y')).map((k) => B('-', k.sides[0], k.sides[1]));
  if (!eq && flat.length === 2) {
    const part = (n: Node, x: number, y: number) => fill(n, new Map([['x', N(x)], ['y', N(y)]])), co = flat.map((n) => { const k = part(n, 0, 0); return [B('-', part(n, 1, 0), k), B('-', part(n, 0, 1), k), { k: 'neg', a: k } as Node]; });
    const straight = flat.every((n) => { const p = { [names[0]]: 1.3, [names[1] ?? '_']: 0.4 }, h = (x: number, y: number) => ev(n, { ...p, x, y }); return near(h(3, 5) - h(0, 0), 3 * (h(1, 0) - h(0, 0)) + 5 * (h(0, 1) - h(0, 0)), 1e-8); });
    const cross = (a: Node, b: Node, u: Node, v: Node) => B('-', B('*', a, v), B('*', b, u));
    if (straight) world.det = { D: cross(co[0][0], co[0][1], co[1][0], co[1][1]), Dx: cross(co[0][2], co[0][1], co[1][2], co[1][1]), Dy: cross(co[0][0], co[0][2], co[1][0], co[1][2]) };
    else {
      // A line and a circle: the line's y in the circle.
      const line = eqs.find((k) => k.vars.has('y') && /^\s*y\s*$/.test(k.texts[0])), round = flat.find((_, i) => eqs.filter((k) => k.vars.has('y'))[i] !== line);
      if (line && round && /εφαπτ|tangent|τεμν|κοιν/.test(w)) eq = fill(round, new Map([['y', line.sides[1]]]));
    }
  }
  const second = (n: Node | null) => { if (!n) return false; const qd = attempt(() => quad(n, { [names[0]]: 1.37, [names[1] ?? '_']: -0.83 })); return Boolean(qd && qd[0]); };
  const above = said.claims.find((k) => k.vars.has('x') && !k.vars.has('y') && k.rels.length === 1 && /[<>≤≥]/.test(k.rels[0]));
  const inner = [...world.fns.values()].flatMap((f) => (f.pieces.length === 1 ? [f.pieces[0].node] : [])).flatMap((n) => { const args: Node[] = [], go = (m: Node): void => { if (m.k === 'fn') { args.push(m.a); go(m.a); } else if (m.k === 'neg') go(m.a); else if (m.k === 'bin') { if (m.op === '/') args.push(m.b); go(m.a); go(m.b); } }; go(n); return [n, attempt(() => D(n)), ...args]; });
  for (const n of [eq, above ? B('-', above.sides[0], above.sides[1]) : null, ...inner]) if (n && second(n) && !world.quads.includes(n)) world.quads.push(n);
  const free = said.claims.filter((k, i) => onlyParams(k, names) && (k.rels[0] === '∈' || !k.rels.includes('=')) && !/(?:οτι|that)\s*¤?$/u.test(said.words.split('¤').slice(0, i + 1).join('¤')));
  const later = raw.slice(q + 1).flatMap((t) => (/(?<!\p{L})(?:με|with|εστω)(?!\p{L})/u.test(plainWords(t)) && /[fgh]\s*\(\s*x\s*\)\s*=/.test(t) ? reader.seg(t).claims.filter((k) => onlyParams(k, names) && !k.rels.includes('=')) : []));
  const given: Prop = (p) => all([...free, ...later].map((k) => k.test(p)));
  const parts = /(?:^|\s)(?:β|b|ii)\s*[).]\s|(?:^|\s)1\s*\).*\s2\s*\)\s|και (?:μετα |επειτα |στη συνεχεια |υστερα )?να (?!ε)|(?:στη συνεχεια|επειτα|υστερα),? να |για (?:αυτη|αυτεσ|την τιμη)/u.test(w);
  const shapes = !eq && /παραλληλ|καθετ|parallel|perpendicular/.test(w) ? [...stated.matchAll(/\(\s*([^(),;]+)\s*[,;]\s*([^(),;]+)\s*\)/g)].map((m) => [m[1], m[2]].map((s) => attempt(() => parseMath(s)))) : [];
  world.eq = eq;
  if (eq && /(?:ριζ|λυσ)\p{L}* (?:\p{L}+ )*?(?:στο|μεσα στο|in)(?!\p{L})|(?:root|solution)s? in/u.test(w)) { const z = reader.intervals(stated).find((y) => typeof y.z.a === 'number' && typeof y.z.b === 'number' && !new RegExp(`(?:${names.join('|')})\\s*∈\\s*$`).test(stated.slice(0, y.at)))?.z; if (z) world.span = z as Zone; }
  within_ = world.span;
  let goal = attempt(() => goalOf(stated, w, reader, eq, given));
  if (!goal && shapes.length === 2 && shapes.flat().every((n) => n && [...variablesIn(n)].every((v) => names.includes(v))) && names.length === 1) {
    const [[a, b], [u, v]] = shapes as Node[][], z = /καθετ|perpendicular/.test(w) ? B('+', B('*', a, u), B('*', b, v)) : B('-', B('*', a, v), B('*', b, u)), f = (p: P) => ev(z, p), opposed = /ομορροπ|αντιρροπ/.test(w);
    if (!opposed) goal = { zeros: [f], points: solve([f], names, []), holds: (p) => zero(f(p), 1e3) };
  }

  /* Values to try. */
  const nums = [...text.replace(/−/g, '-').matchAll(/\d*√\d+(?:\s*\/\s*\d+)?|\d+(?:[.,]\d+)?(?:\s*\/\s*\d+)?/g)].map((m) => numOf(m[0])).filter((v): v is number => v !== null && Math.abs(v) < 1e3);
  if (names.length === 1) for (const t of raw.slice(q + 1)) for (const k of attempt(() => reader.seg(t).claims) ?? []) if (onlyParams(k, names)) for (const n of k.sides) if (!variablesIn(n).size) { const v = ev(n, {}); if (Math.abs(v) < 1e3 && !nums.some((y) => near(y, v, 1e-9))) nums.push(v); }
  const far = Math.max(1, ...nums);
  const special = [...new Set([...(goal?.points ?? []).map((p) => p[names[0]]), 0, ...nums.flatMap((v) => [v, -v]), ...Array.from({ length: 12 }, (_, i) => [i + 1, -i - 1]).flat(), 0.5, -0.5, 1.5, -1.5, 2.5, 0.25, -0.25, far + 1, -far - 1, 1.5 * far + 2.3, -1.5 * far - 2.3])];
  const single_ = names.length === 1;
  const probes: P[] = single_ ? [...special, ...Array.from({ length: 121 }, (_, i) => -15.03 + i * 0.2517)].map((v) => ({ [names[0]]: v })) : [...(goal?.points ?? []), ...Array.from({ length: 90 }, (_, i) => ({ [names[0]]: ((i * 7.31) % 12) - 6 + 0.013, [names[1]]: ((i * 4.77) % 11) - 5.5 + 0.007 }))];
  const allowed = probes.filter((p) => given(p) !== false);
  const known = new Map<P, Bool>(), T: Prop = (p) => { if (!goal) return null; if (!known.has(p)) { if (late()) throw new RangeError('time'); known.set(p, attempt(() => goal!.holds(p))); } return known.get(p)!; };
  const domain: Zone = (() => { const f = [...world.fns.values()][0]; if (!f || f.pieces.length !== 1) return R; const t = raw.slice(0, q + 3).join(' '), z = zoneOf(t, reader); return z !== R ? z : /(?<!\p{L})(?:ln|log)/u.test(raw.slice(0, q + 2).join(' ')) ? { a: 0, b: Infinity, ina: false, inb: false } : R; })();
  const name = (p: P) => `$${names.map((k) => `${k}=${show(p[k])}`).join(',\\ ')}$`;

  // The limit the exercise asks about.
  const toward = (() => {
    const m = LIMIT.exec(stated), to = m && numOf(m[1]);
    if (!m || to === null || /=\s*-?[\d./]+\s*[.;,]?\s*$/.test(stated)) return null;
    const side = /[⁻-]/.test(m[2] ?? '') ? -1 as const : /[⁺+]/.test(m[2] ?? '') ? 1 as const : 0 as const, rest = stated.slice(m.index + m[0].length), bits = rest.split(/(\s+)/), f = /^\s*([fghφ])\s*\(\s*x\s*\)/u.exec(rest), g = f && world.fns.get(f[1]);
    if (g) return g.pieces.length === 1 ? { n: g.pieces[0].node, to, side } : null;
    for (let k = bits.length; k > 0; k--) { const n = attempt(() => parseMath(bits.slice(0, k).join('').replace(/[.,;]\s*$/, ''))); if (n && variablesIn(n).has('x') && [...variablesIn(n)].every((v) => v === 'x' || names.includes(v))) return { n, to, side }; }
    return null;
  })();
  const s0 = (l: Seg[]) => l.map((s) => s.text).join(' ');

  /* Lines. */
  interface Row { n: number; more: boolean; i: number; segs: Seg[]; region: Prop | null; opens: boolean; w: string; own: Claim[]; lost: boolean }
  // «Αν κ > 1 το όριο είναι +∞ και αν κ < 1 …»: each case is read by itself.
  const some_ = String.raw`(?:-?[\d.,/√]+\s*[<≤]\s*)?(?:${names.join('|')})\s*(?:[<>≤≥≠=∈])`, cutter = new RegExp(String.raw`(?:(?<=[.,;·])\s+|\s+(?=(?:και|ενώ|κι)\s))(?=(?:και\s+|ενώ\s+|κι\s+)?(?:(?:αν|εάν|για|όταν|if|for|when)\s+${some_}|${some_}[^:,;]{1,24}:))`, 'giu');
  const split = (t: string, i: number) => { if (i <= q) return [t]; const label = LABEL.exec(t)?.[0] ?? '', body = t.slice(label.length); if (!new RegExp(`^\\s*${some_}[^:,;]{1,24}:`, 'u').test(body) && !CASE.test(plainWords(body).replace(/^\s*(?:αρα|οποτε|επομενωσ|συνεπωσ|τελικα|so|hence),?\s+/, ''))) return [t]; const bits = body.split(cutter); return bits.map((b, k) => (k ? b : label + b)); };
  const rows: Row[] = raw.flatMap((t, i) => split(t, i).map((b, k, l) => ({ t: b, i, more: l.length > 1 }))).map(({ t, i, more }, n) => {
    if (i <= q) return { n, more, i, segs: [], region: null, opens: false, w: '', own: [], lost: false };
    const label = LABEL.exec(t), body = label ? t.slice(label[0].length) : t, segs = reader.segments(body), first = segs[0];
    const words = plainWords(body);
    const opener = Boolean(first) && (CASE.test(first.words.trim()) || Boolean(label && /περ|case/i.test(plainWords(label[0]))) || Boolean(label) && /^[^:]*[:]\s*\S/.test(body) || /^\s*¤(?:\s*(?:και|,|η|and|or)\s*¤)*\s*:\s*\S/.test(first.words));
    // «Αν λ ≠ 2, …», «λ = 2: …»: the claims before the comma or the colon.
    const gaps = first ? first.words.split('¤').slice(1) : [];
    let before = first?.claims.length ? 1 : 0;
    while (before && before < first.claims.length && /^\s*(?:,|και|ή|η|με|or|and)?\s*$/u.test(gaps[before - 1]) && onlyParams(first.claims[before], names)) before++;
    const lead = first ? first.claims.slice(0, before) : [];
    let use = opener && lead.length && lead.every((k) => onlyParams(k, names)) ? joined(lead, first.joins.slice(0, before - 1)) : null;
    // «• Δ > 0 ⇔ λ < 2: δύο άνισες»: the case is all that comes before the colon.
    if (use && segs.length > 1 && !CASE.test(first.words.trim()) || !use && label) { const till = segs.findIndex((s) => /¤\s*[:,]/.test(s.words)), part = till >= 0 ? segs.slice(0, till + 1) : []; if (part.length && part.every((s) => s.claims.length && s.claims.every((k) => onlyParams(k, names)))) use = (p) => all(part.map((s) => joined(s.claims, s.joins)(p))); }
    return { n, more, i, segs, region: use, opens: Boolean(use), w: words, own: lead, lost: opener && !use && !(lead.length && lead[0].vars.has('x')) };
  });
  const cases = rows.filter((r) => r.region).map((r) => r.region!);
  let me: Row | null = null;
  // What a line says of one value it names itself is not excused by another line.
  const alone = (p: P) => Boolean(me?.region) && me!.region!(p) === true && allowed.filter((z) => me!.region!(z)).length <= 3;
  const met = (p: P) => !alone(p) && (rows.some((r) => r !== me && r.region && r.region(p) === true && allowed.filter((z) => r.region!(z)).length <= 3) || rows.some((r) => r !== me && r.segs.some((s) => s.claims.some((k) => k.rels.length === 1 && /[=≠]/.test(k.rels[0]) && k.texts[0] === names[0] && single_ && zero(ev(k.sides[1], p) - p[names[0]]) && (k.rels[0] === '≠' || r.opens || SUM.test(r.w))))));

  const out = new Map<number, Verdict>(), good = new Map<number, Set<Seg>>(), values: P[] = [];
  /** Words that are not known may change what the question asks for. */
  const strange = wordsOf(w).filter((q) => !ASKED.test(q));
  /** A sentence is held to what it says only when each of its words is known; `about`: what is judged, `asked`: with the question in mind. */
  const set = (i: number, v: Verdict, about?: keyof typeof SAYS, asked = Boolean(about)) => {
    if (v.status === 'wrong' && about) { const odd = rows.filter((r) => r.i === i).flatMap((r) => wordsOf(r.w)).filter((q) => !SAYS[about].test(q)); if (odd.length) return; if (asked && strange.length) v = { ...v, status: 'care' }; }
    if (v.status === 'wrong' && rows.some((r) => r.i === i && r.segs.some((s) => s.broken))) v = { ...v, status: 'care' }; const was = out.get(i); if (!was || was.status !== 'wrong' && v.status === 'wrong') out.set(i, v); };
  const fine = (i: number, s: Seg) => { if (!good.has(i)) good.set(i, new Set()); good.get(i)!.add(s); };
  const proved = new Set<number>();
  const accepted: Prop[] = [];
  let reached = false;
  let prior: { i: number; prop: Prop } | null = null;
  // β = −2α − 4, found on the way: from there on the two letters are tied.
  const tied = (n: number): ((p: P) => P) | null => { for (const g of rows.slice(0, n + 1).reverse()) for (const s of g.segs) for (const z of s.claims) if (z.rels[z.rels.length - 1] === '=' && names.includes(z.texts[z.texts.length - 2]) && names.length === 2) { const e = z.sides[z.sides.length - 1], k = z.texts[z.texts.length - 2]; if (variablesIn(e).size && !variablesIn(e).has(k)) return (p) => ({ ...p, [k]: ev(e, p) }); } return null; };
  const relation = (n: number) => names.length === 2 && rows.slice(0, n + 1).some((g) => g.segs.some((s) => s.claims.some((z) => onlyParams(z, names) && z.rels.includes('='))));
  let region: Prop | null = null, last: { w: string; i: number; s: Seg; prop: Prop; region: Prop | null } | null = null, lead: Node | null = null;
  try {
    /** Something was found for the parameter in the line itself. */
    const told_ = (r: Row) => r.segs.some((s) => s.claims.some((z) => onlyParams(z, names)));
    for (const r of rows) {
      if (late()) throw new RangeError('work');
      me = r;
      if (!r.opens && rows[r.n - 1]?.more && rows[r.n - 1].i !== r.i) region = null;
      if (r.opens) region = r.region; else if (SUM.test(r.w) && region && r.i > 0) { /* What is concluded in the end is about every case. */ region = /τελικ|συνολικ|συμπερ|απαντ|σε καθε περιπτωση|finally/.test(r.w) ? null : region; }
      // A case that could not be read: nothing under it is held against the others.
      if (r.lost) region = () => null;
      const here = region, inHere = allowed.filter((p) => !here || here(p) === true), at = inHere.length ? inHere : allowed;
      r.segs.forEach((s, k) => {
        const own = r.opens && k === 0;
        const only = s.claims.length > 0 && !s.broken && s.claims.every((z) => onlyParams(z, names)), every = /για (?:καθε|ολα τα) (?:\p{L}+ )?x|για καθε ¤|∀\s*x|παντα/u.test(s.words);
        /* 1. Two ways to write one thing: f'(x) = 3x² + α, Δ = 16 − 4(λ − 2) = 24 − 4λ. */
        let failed = false;
        // «Για x > 2: …» is about those x only.
        const sidesIn = (t: string) => [...t.matchAll(/(?<![\p{L}\d²^)*·+−-]|[\d²)*·+−-]\s)x\s*(<=|>=|[<>≤≥])\s*(-?\d+(?:[.,/]\d+)?)(?![\d\p{L}])/gu)].map((m) => [m[1], numOf(m[2])!] as [string, number]);
        const row = sidesIn(rows.filter((y) => y.i === r.i).map((y) => y.segs.map((g) => g.text).join(' ')).join(' '));
        const passed = () => { if (!failed) fine(r.i, s); };
        for (const z of s.claims) {
          const sides = z.from && lead ? [lead, ...z.sides] : z.sides, texts = z.from && lead ? ['', ...z.texts] : z.texts, rels = z.from && lead ? ['=', ...z.rels] : z.rels;
          // «= 4λ + 1» goes on from the line above only at the start of a line.
          if (z.from && (!lead || z.pre.trim())) continue;
          // «η f(x) = κ έχει μία λύση»: an equation, not something that holds.
          if (/^\s*(?:δεν\s+)?(?:έχει|έχουν|has|have)(?!\p{L})/u.test(z.post)) continue;
          const named = z.from || /^\s*[A-Z]\s*(?:[*·]?\s*[A-Z]\s*)*$/.test(texts[0]) || /[A-Z]/.test(texts[0]);
          // (x² + 1)/(x + 1) − αx − β = … = …: written another way, more than once.
          const chain = /lim|ορι/.test(w) && z.sides.length > 2 && rels.every((q2) => q2 === '=') && sides.every((q2) => variablesIn(q2).has('x')) && !/→/.test(s.text);
          if (!named && !chain) continue;
          // «f(x) = α + 2 για x > 0 ενώ f(x) = 2 − α για x < 0»: the x may come before what is said, or after.
          const just = sidesIn(s.claims[0].pre).length || !row.length ? sidesIn(z.pre).slice(-1) : sidesIn(z.post).slice(0, 1), sideOf = just.length ? just : row;
          let okay = 0, judged = 0;
          for (let j = 0; j + 1 < sides.length; j++) {
            if (rels[j] !== '=') break;
            const [a, b] = [sides[j], sides[j + 1]], vb = variablesIn(b), size = [...vb].filter((v) => v !== 'y').length;
            const text_ = texts[j + 1], rough = [...variablesIn(a), ...vb].some((v) => v[0] === '#') ? 1e-4 : 1e-7;
            const xs_ = [0.37, 1.9, 3.3, -0.83, -2.6, 7.4, -8.2].filter((x) => sideOf.every((g) => compare(x, g[0], g[1]) !== false));
            const same = (p: P) => xs_.map((x) => { const [u, v] = [ev(a, { ...p, x }), ev(b, { ...p, x })]; return Number.isFinite(u) && Number.isFinite(v) ? near(u, v, rough) || Math.abs(u - v) < 1e-9 : null; });
            const tryAll = (ps: P[]): Bool => { const v = ps.slice(0, 40).flatMap(same).filter((q2) => q2 !== null); return v.length ? v.every(Boolean) : null; };
            const v = tryAll(at.filter((_, i) => i % 3 === 0));
            if (v) { okay++; judged++; continue; }
            // A condition, f'(1) = 0, and no formula; or the formula after the parameter got its value.
            if (!size || /[A-Z]/.test(text_) || v === null) { if (size) judged++; continue; }
            // −10 = 6 + λ: a number on one side makes it an equation, not another way to write the same thing.
            if (!variablesIn(a).size) continue;
            judged++;
            if ([...values, ...(goal?.points ?? [])].some((p) => names.every((n) => n in p) && tryAll([p])) || here && at.length <= 3 && tryAll(at.slice(0, 1))) { okay++; continue; }
            if (names.some((n) => variablesIn(a).has(n)) && !names.some((n) => vb.has(n)) && (values.length || r.opens)) continue;
            const tie = tied(r.n);
            if (tie && tryAll(at.map(tie))) { okay++; continue; }
            if (!tie && relation(r.n)) continue;
            // Another trinomial of the same solution.
            const was = world.use, other = /Δ|(?<!\p{L})[SP](?!\p{L})/u.test(s.text) ? world.quads.findIndex((_, m) => { world.use = m; const y = reader.seg(s.text).claims.find((l) => l.texts.length === z.texts.length && l.at === z.at); const g = y && y.sides[j]; return Boolean(g) && at.slice(0, 20).every((p) => near(ev(g!, p), ev(y!.sides[j + 1], p), 1e-7)); }) : -1;
            world.use = other >= 0 ? other : was;
            if (other >= 0) { okay++; continue; }
            if (j === 0 && z.texts.length === 2 && /^\s*[-(]*\s*[α-ωa-z]\s*\/\s*[α-ωa-z]\s*\)*$|^β\^?2|^β²/u.test(text_)) continue;
            const x = at.find((p) => same(p).includes(false))!;
            if ((sideOf.length > 1 || /x\s*[→≠∈]/.test(s.text)) && size && vb.has('x')) continue;
            const prime = j === 0 && /['’′]\s*\(\s*x\s*\)\s*=/.test(s.text), disc = j === 0 && /Δ/.test(s.text);
            set(r.i, { status: 'wrong', say: prime ? [`Η παράγωγος δεν βγαίνει έτσι. Παραγωγίζουμε ως προς $x$: ${names.map((n) => `το $${n}$`).join(' και ')} είναι σταθερός αριθμός.`, `This is not the derivative. We differentiate in $x$: ${names.map((n) => `$${n}$`).join(' and ')} ${names.length > 1 ? 'are fixed numbers' : 'is a fixed number'}.`] : disc ? ['Η διακρίνουσα δεν βγαίνει έτσι: βάλτε ξανά τα $α$, $β$, $γ$ του τριωνύμου στον τύπο.', 'This is not the discriminant: put the three coefficients into the formula again.'] : [`Τα δύο μέλη δεν είναι ίσα: δοκιμάστε ${name(x)}.`, `The two sides are not equal: try ${name(x)}.`] });
          }
          if (okay && okay === judged && rels.every((q2, j) => q2 === '=' || j === rels.length - 1)) {
            if (rels[rels.length - 1] === '=' && okay === rels.length) passed();
            else if (rels[rels.length - 1] !== '=' && okay === rels.length - 1 && !only) passed();
          } else if (okay < judged) { failed = true; good.get(r.i)?.delete(s); }
          lead = sides[sides.length - 1];
          if (rels[rels.length - 1] !== '=' || !variablesIn(lead).size) lead = sides.length > 1 && rels[rels.length - 1] !== '=' ? sides[sides.length - 2] : lead;
        }
        if (!s.claims.length || s.broken) lead = null;
      });

      /* 2. What each part says of the parameter. */
      const pieces = new Map<Prop, Prop[]>();
      const props: Array<Prop | null> = r.segs.map((s, k) => {
        if (s.broken || !s.claims.length) return null;
        let cs = s.claims, js = s.joins;
        if (/(?<!\p{L})(?:μαζι|επιπλεον|επισησ|together)(?!\p{L})/u.test(s.words) && cs.length > 1) { cs = cs.slice(-1); js = []; }
        if (r.opens && k === 0) { if (cs.length <= r.own.length) return null; cs = cs.slice(r.own.length); js = js.slice(r.own.length); }
        const each: Array<Prop | null> = cs.map((z) => {
          // Δ = 4λ² − 4λ < 0 says that 4λ² − 4λ < 0.
          if (onlyParams(z, names)) {
            const cond = z.rels[z.rels.length - 1], n = z.sides.length;
            if (z.rels[0] === '∈') return z.test;
            // Δ = 1 + 24 = 25: the discriminant of the equation in λ, not of the one in x.
            if (/^\s*[A-Z]\s*$/.test(z.texts[0]) && /Δ/.test(s.text) && z.rels.every((q2) => q2 === '=') && z.sides.slice(1).every((y) => !variablesIn(y).size) && z.sides.slice(2).every((y, i) => near(ev(y, {}), ev(z.sides[i + 1], {}), 1e-9)) && allowed.every((p) => z.test(p) !== true)) return cs.length > 1 ? () => true : null;
            if (z.rels.length > 1 && z.rels.every((q2) => q2 === '=') && (names.includes(z.texts[0]) || z.sides.slice(1).every((y) => !variablesIn(y).size))) return z.test;
            if (z.rels.length > 1 && cond !== '=' || cond === '=' && z.rels.length > 1 && !variablesIn(z.sides[n - 1]).size) return z.rels.slice(0, -1).every((q2) => q2 === '=') ? (p) => compare(ev(z.sides[n - 2], p), cond, ev(z.sides[n - 1], p)) : z.test;
            if (cond === '=' && ([...z.vars].some((v) => v[0] === '#') || z.sides.every((q2) => variablesIn(q2).size)) && allowed.slice(0, 30).every((p) => z.test(p) !== false)) return null;
            return z.from ? null : z.test;
          }
          return null;
        });
        const xs = cs.filter((z) => z.vars.has('x') && !z.vars.has('y') && z.rels.length === 1 && /[<>≤≥]/.test(z.rels[0]));
        if (xs.length === 1 && cs.length === 1 && !NOT.test(s.words) && /για (?:καθε|ολα τα) (?:\p{L}+ )?x|∀\s*x/u.test(s.words)) { const z = xs[0], on = zoneOf(s.text, reader), n = B('-', z.sides[0], z.sides[1]); return (p) => always(n, z.rels[0], p, on); }
        if (each.some((e) => !e)) return each.length > 1 && each.filter(Boolean).length === 1 && cs.every((z, i) => each[i] || z.rels.every((q2) => q2 === '=') && onlyParams(z, names)) ? each.find(Boolean)! : null;
        const groups: Prop[][] = []; each.forEach((e, i) => { if (i && js[i - 1]) groups[groups.length - 1].push(e!); else groups.push([e!]); });
        const ands = groups.map((g): Prop => (p) => some(g.map((e) => e(p)))), whole: Prop = (p) => all(ands.map((g) => g(p)));
        pieces.set(whole, ands);
        return whole;
      });
      const compareSets = (a: Prop, b: Prop, ps: P[]) => { let lost: P | null = null, extra: P | null = null, both = 0; for (const p of ps) { const [u, v] = [a(p), b(p)]; if (u === null || v === null) continue; if (u && !v) lost ??= p; if (v && !u) extra ??= p; if (u && v) both++; } return { lost, extra, both }; };
      const before = r.segs[0]?.link && !r.opens && prior && prior.i === r.i - 1 ? prior : null;
      for (let k = before ? 0 : 1; k < r.segs.length; k++) {
        const [a, b] = [k ? props[k - 1] : before!.prop, props[k]], s = r.segs[k];
        if (!a || !b || !single_ && s.link !== '⇔') continue;
        const { lost, extra, both } = compareSets(a, b, at);
        if (!lost && !extra && (both || single_)) { if (k) fine(r.i, r.segs[k - 1]); fine(r.i, s); continue; }
        // «λ − 2 ≠ 0 ⇔ λ ≠ 2 και Δ > 0»: the first is solved, and another condition is put beside it.
        const [l, m] = [pieces.get(a) ?? [a], pieces.get(b) ?? [b]], cut = (ps: Prop[], from: number, to: number): Prop => (p) => all(ps.slice(from, to).map((g) => g(p)));
        if (l.length + m.length > 2 && l.some((_, u) => m.some((_g, v) => { const z = compareSets(cut(l, u, l.length), cut(m, 0, v + 1), at), y = compareSets(cut(l, 0, u + 1), cut(m, 0, v + 1), at); return [z, y].some((g) => !g.lost && !g.extra && g.both); }))) { fine(r.i, s); continue; }
        if (!single_ || !both && !extra && !lost) continue;
        if (s.link === '⇔' && !/δεκτ|απορρ/.test(s.words)) {
          const p = lost ?? extra!, helped = rows.slice(0, r.n).some((z) => z.segs.some((y) => y.claims.some((g) => onlyParams(g, names) && g.test(p) === false)));
          if (extra || !helped) set(r.i, { status: 'wrong', say: lost ? [`Η ισοδυναμία δεν ισχύει: το ${name(p)} επαληθεύει την πρώτη σχέση και όχι τη δεύτερη.`, `The two are not equivalent: ${name(p)} satisfies the first and not the second.`] : [`Η ισοδυναμία δεν ισχύει: το ${name(p)} επαληθεύει τη δεύτερη σχέση και όχι την πρώτη.`, `The two are not equivalent: ${name(p)} satisfies the second and not the first.`] });
        } else if (!lost && both) fine(r.i, s);
        else if (lost && s.link === '⇒' && !rows.slice(0, r.n).some((z) => z.segs.some((y) => y.claims.some((g) => onlyParams(g, names) && g.test(lost) === false))) && !(goal && allowed.every((p) => T(p) !== true || b(p) !== false))) set(r.i, { status: 'wrong', say: [`Δεν προκύπτει: το ${name(lost)} επαληθεύει την πρώτη σχέση και όχι τη δεύτερη.`, `It does not follow: ${name(lost)} satisfies the first and not the second.`] });
        else if (s.link === '⇒' && !lost) fine(r.i, s);
      }

      const end_ = props[props.length - 1];
      prior = end_ ? { i: r.i, prop: end_ } : null;

      /* 3. «Αν α > 0, τότε f'(x) > 0 για κάθε x», «Αν λ = 3, είναι αδύνατη». */
      const factors = rows.some((y) => y.n < r.n && y.segs.some((z) => z.joins.includes(true) && z.claims.filter((v) => v.vars.has('x') && v.rels[0] === '=').length > 1));
      const about = eq && !factors && !/(?:διακρινουσα|ριζα τ|θετ(?:ω|ουμε|οντασ)|(?<!\p{L})(?:η|οι|τη|την|τησ|τισ|των) (?:διπλη|δυο|μια|πρωτη|δευτερη|αλλη|μοναδικη|τελευταια|\p{L}* ?ριζ))/u.test(r.w) ? r.segs.findIndex((s) => count(s.words.replace(/πραγματικ\p{L}* αριθμ/gu, ''))) : -1, n = about >= 0 ? count(r.segs[about].words.replace(/πραγματικ\p{L}* αριθμ/gu, '')) : null;
      const told = r.segs.slice(0, about + 1).flatMap((s) => (s.claims.length && !s.broken && s.claims.every((z) => onlyParams(z, names)) ? [joined(s.claims, s.joins)] : []));
      const zone: Prop | null = r.lost ? null : told.length ? (p) => all([...told.map((t) => t(p)), ...(r.opens || !here ? [] : [here(p)])]) : here;
      if (n && eq && zone && !MUST.test(r.w) && r.segs[about + 1]?.link !== '⇔' && !(r.segs[about].link === '⇔' && !told.length && !r.opens) && r.segs.every((s) => !s.broken) && !/(?<!\p{L})(?:για να|αρκει|ωστε να|αν και μονο)(?!\p{L})/u.test(r.w) && !asks(raw[r.i])) {
        const ps = allowed.filter((p) => zone(p) === true), seen = ps.map((p) => [p, attempt(() => rootsIn(eq!, p))] as const).filter((z) => z[1]), bad = seen.find(([, v]) => n(v!) === false);
        if (bad && !met(bad[0]) && ps.length) { const why = goal?.why?.(bad[0], false) ?? null; set(r.i, { status: 'wrong', say: [`Δεν ισχύει για ${name(bad[0])}.${why ? ` ${why[0]}` : ''}`, `It does not hold for ${name(bad[0])}.${why ? ` ${why[1]}` : ''}`] }, 'count'); }
        else if (!bad && seen.some(([, v]) => n(v!) === true)) for (const s of r.segs) fine(r.i, s);
      }
      r.segs.forEach((s, k) => {
        const cs = s.claims.slice(r.opens && k === 0 ? r.own.length : 0), xs = cs.filter((z) => z.vars.has('x') && !z.vars.has('y') && z.rels.length === 1 && /[<>≤≥]/.test(z.rels[0]));
        if (s.broken || !xs.length || xs.length !== cs.length) return;
        const every = /για (?:καθε|ολα τα) (?:\p{L}+ )?x|∀\s*x|παντα/u.test(s.words);
        // «Δηλαδή f(x) < 0 για κάθε x»: what is wanted, said in another way.
        if (every && !r.opens && !here && !told_(r)) return;
        // f'(x) < 0 στο (0, α): the intervals in the order of the claims.
        const zs = xs.map((_, j) => s.spans.filter((z) => z.at > xs[j].at && (j + 1 >= xs.length || z.at < xs[j + 1].at)).map((z) => z.z));
        if (!every && zs.some((z) => !z.length)) return;
        if (props[k] && (MUST.test(r.w) || goal && !r.opens)) return;
        let bad: P | null = null, none: P | null = null, seen = 0;
        for (const p of at.filter((_, i) => i % 2 === 0 || i < 30).slice(0, 60)) xs.forEach((z, j) => {
          const d = B('-', z.sides[0], z.sides[1]), on: Zone[] = zs[j].length ? zs[j].map((y): Zone => ({ ...y, a: typeof y.a === 'number' ? y.a : ev(y.a, p), b: typeof y.b === 'number' ? y.b : ev(y.b, p) })) : [(() => { const y = zoneOf(s.text, reader); return y === R ? domain : y; })()];
          for (const y of on) { if (Number.isNaN(y.a) || Number.isNaN(y.b) || y.a >= y.b) { none ??= p; continue; } const v = attempt(() => always(d, z.rels[0], p, { ...y, ina: y.ina && Number.isFinite(y.a), inb: y.inb && Number.isFinite(y.b) })); if (v === false) bad ??= p; if (v) seen++; }
        });
        if (NOT.test(s.words)) { if (bad && !seen) fine(r.i, s); return; }
        if (bad) { if (!met(bad)) set(r.i, { status: 'wrong', say: [`Δεν ισχύει για ${name(bad)}: δοκιμάστε το.`, `It does not hold for ${name(bad)}: try it.`] }, 'every'); }
        else if (none && seen && !here && !cases.length) set(r.i, { status: 'wrong', say: [`Λείπει περίπτωση: για ${name(none)} το διάστημα που γράψατε δεν υπάρχει.`, `A case is missing: for ${name(none)} the interval you wrote does not exist.`] }, 'every');
        else if (seen && !none) fine(r.i, s);
      });

      if (free.length && !goal && !cases.length && single_ && !here && /δειξ|δειχθ|show|prove/.test(w) && !/(?<!\p{L})(?:αν|εστω|υποθετ\p{L}*|για να|αρκει|θα δειξ\p{L}*)(?!\p{L})/u.test(r.w)) for (const s of r.segs) {
        const cs = s.claims.filter((z) => onlyParams(z, names) && z.rels.length > 0 && z.sides.length > 1 && /[<>]/.test(z.rels[z.rels.length - 1]) && /^\s*[A-Z]\b/.test(z.texts[0]));
        for (const z of cs) { const n_ = z.sides.length, bad = allowed.find((p) => compare(ev(z.sides[n_ - 2], p), z.rels[n_ - 2], ev(z.sides[n_ - 1], p)) === false); if (bad) set(r.i, { status: 'wrong', say: [`Για ${name(bad)}, που επιτρέπεται, αυτό δεν ισχύει: θέλει δική του περίπτωση.`, `For ${name(bad)}, which is allowed, this does not hold: it needs a case of its own.`] }); }
        if (cs.length && cs.length === s.claims.length && !s.broken && !out.has(r.i)) fine(r.i, s);
      }

      /* An equation of the solution next to the one that was given: a value for which they do not agree was divided out. */
      if (eq && single_ && !r.lost && !/δοκιμ|επαληθ|εστω|θετ/.test(r.w)) for (const s of r.segs) for (const z of s.claims) {
        if (z.rels.length !== 1 || z.rels[0] !== '=' || z.from || !z.vars.has('x') || z.vars.has('y') || s.claims.length > 1 || s.broken || ![...z.vars].every((v) => v === 'x' || names.includes(v))) continue;
        const own_ = B('-', z.sides[0], z.sides[1]), seen = (zone ? allowed.filter((p) => zone(p) === true) : at).map((p) => { const [u, v] = [roots(eq!, p), roots(own_, p)]; return { p, same: !u || !v ? null : u.n === v.n && u.at.length === v.at.length && u.at.every((x, j) => near(x, v.at[j], 1e-6)) }; }).filter((k) => k.same !== null);
        const off = seen.filter((k) => !k.same);
        if (seen.length > 20 && off.length && off.length <= 2 && !met(off[0].p)) set(r.i, { status: 'wrong', say: [`Για ${name(off[0].p)} διαιρέσατε με το μηδέν: η εξίσωση αυτή δεν έχει τότε τις ίδιες λύσεις με την αρχική. Θέλει δική της περίπτωση.`, `For ${name(off[0].p)} you divided by zero: this equation does not then have the solutions of the original. It needs a case of its own.`] }, 'divided');
        else if (seen.length && !off.length) fine(r.i, s);
      }
      /* (λ − 3)x > λ² − 9: the solutions, case by case. */
      const zone_ = zone ?? (() => true);
      if (above && !eq && !goal && single_ && !r.lost && /ανισωσ|(?<!\p{L})(?:επι|να )?λυ(?:σ|θ|ν)|αληθευ|inequal|solve/u.test(w)) for (const s of r.segs) {
        const zs = s.claims.filter((z) => z.vars.has('x')), js = s.joins.slice(s.claims.length - zs.length);
        const none = /αδυνατ|καμια λυση|δεν εχει λυσ|no solution/.test(s.words), any = !none && /για καθε x|καθε πραγματικ|ταυτοτητα/.test(s.words) && !/(?<!\p{L})(?:δεν|not)(?!\p{L})/u.test(s.words) && !MUST.test(s.words);
        const plain = !none && !any && zs.length > 0 && !s.broken && zs.every((z) => !z.from && !z.vars.has('y') && z.sides.filter((n) => variablesIn(n).has('x')).length === 1 && z.texts.some((y) => y === 'x')) && !/(?<!\p{L})(?:ριζ\p{L}*|πρεπει)(?!\p{L})/u.test(s.words);
        if (!plain && !none && !any) continue;
        const test: Prop = plain ? joined(zs, js) : () => any, ps = allowed.filter((p) => zone_(p) === true), xs = [-61.3, -9.7, -3.21, -0.83, 0.37, 1.61, 4.43, 11.9, 57.7];
        const off = ps.find((p) => { const es = zs.flatMap((z) => z.sides).filter((n) => !variablesIn(n).has('x')).map((n) => ev(n, p)).filter(Number.isFinite); return [...xs, ...es.flatMap((e) => [e - 0.01, e + 0.01, e])].some((x) => { const [u, v] = [above.test({ ...p, x }), test({ ...p, x })]; return u !== null && v !== null && u !== v; }); });
        if (off) { if (!met(off)) set(r.i, { status: 'wrong', say: [`Για ${name(off)} οι λύσεις δεν είναι αυτές. Προσέξτε τη φορά της ανίσωσης: εξαρτάται από την παράμετρο.`, `For ${name(off)} these are not the solutions. Mind the direction of the inequality: it depends on the parameter.`] }, 'solutions'); }
        else if (ps.length) fine(r.i, s);
      }
      /* A system: D, Dx, Dy. */
      if (world.det && single_ && !r.lost && !MUST.test(r.w)) {
        const { D: d, Dx, Dy } = world.det, ps = allowed.filter((p) => zone_(p) === true), kind = (p: P) => (!zero(ev(d, p)) ? 'one' : zero(ev(Dx, p)) && zero(ev(Dy, p)) ? 'many' : 'none');
        const said_ = /αδυνατ|καμια λυση|no solution|inconsistent/.test(r.w) ? 'none' : /απειρ|αοριστ|infinitely/.test(r.w) ? 'many' : /μοναδικη λυση|unique/.test(r.w) ? 'one' : null;
        const named_ = r.segs.flatMap((s) => s.claims.filter((z) => z.rels.every((q2) => q2 === '=') && /^[xy]$/.test(z.texts[0]) && !['x', 'y'].some((v) => variablesIn(z.sides[z.sides.length - 1]).has(v)) && [...variablesIn(z.sides[z.sides.length - 1])].length > 0));
        const off = said_ && !/(?<!\p{L})(?:δεν|αν και μονο|για να)(?!\p{L})/u.test(r.w) ? ps.find((p) => kind(p) !== said_) : undefined, zeroed = named_.length ? ps.find((p) => zero(ev(d, p))) : undefined;
        const amiss = named_.length ? ps.find((p) => !zero(ev(d, p)) && named_.some((z) => { const v = ev(z.sides[z.sides.length - 1], p); return Number.isFinite(v) && !near(v, ev(z.texts[0] === 'x' ? Dx : Dy, p) / ev(d, p), 1e-7) && !zero(v - ev(z.texts[0] === 'x' ? Dx : Dy, p) / ev(d, p)); })) : undefined;
        if (zeroed && !met(zeroed)) set(r.i, { status: 'wrong', say: [`Για ${name(zeroed)} διαιρείτε με το μηδέν ($D=0$): αυτή η τιμή θέλει δική της περίπτωση.`, `For ${name(zeroed)} you divide by zero ($D=0$): this value needs a case of its own.`] });
        else if (amiss) set(r.i, { status: 'wrong', say: [`Δεν επαληθεύει το σύστημα: δοκιμάστε ${name(amiss)}.`, `It does not satisfy the system: try ${name(amiss)}.`] });
        else if (off && !met(off)) set(r.i, { status: 'wrong', say: [`Δεν ισχύει για ${name(off)}: κοιτάξτε ξανά τα $D$, $D_x$, $D_y$.`, `It does not hold for ${name(off)}: look at $D$, $D_x$, $D_y$ again.`] });
        else if (ps.length && (said_ && !off || named_.length && !zeroed)) for (const s of r.segs) fine(r.i, s);
      }
      /* «Αν κ > 1 το όριο είναι +∞». */
      if (toward && single_ && !r.lost && zone && !MUST.test(r.w) && /οριο|limit|lim/.test(r.w + s0(r.segs))) {
        const m = new RegExp(String.raw`(?:όριο|ορίου|limit)[^=]*?(?:είναι|ίσο με|ισούται με|is|=)\s*(?:το\s+|ίσο με\s+)?(${NUM})(?=\s*(?:$|[.,;·)]|\p{L}))`, 'iu').exec(r.segs.map((s) => s.text).join(' ')), v = m && numOf(m[1]);
        if (m && v !== null) {
          const ps = allowed.filter((p) => zone(p) === true), few = ps.length > 14 ? ps.filter((_, i) => i < 8 || i % Math.ceil(ps.length / 6) === 0) : ps;
          const seen = few.map((p) => [p, attempt(() => goes(bound(toward.n, p), toward.to, toward.side))] as const).filter((z) => z[1] !== null && z[1] !== undefined), bad = seen.find(([, l]) => (Number.isFinite(v) && Number.isFinite(l!) ? !near(l!, v, 1e-5) && Math.abs(l! - v) > 1e-5 : l !== v));
          if (bad && !met(bad[0])) set(r.i, { status: 'wrong', say: [`Για ${name(bad[0])} το όριο δεν είναι αυτό: δείτε ποιος όρος υπερισχύει και τι πρόσημο έχει.`, `For ${name(bad[0])} this is not the limit: see which term decides, and its sign.`] });
          else if (!bad && seen.length) for (const s of r.segs) fine(r.i, s);
        }
      }
      /* x² − 5x + 6 = (x − 3)(x + 2), in an exercise that has no equation in x. */
      if (!eq && !above && !world.det && single_ && /lim|πολυων|P\s*\(/.test(stated)) for (const s of r.segs) for (const z of s.claims) {
        if (z.rels.length !== 1 || z.rels[0] !== '=' || z.from || z.vars.has('y') || !z.sides.every((n) => variablesIn(n).has('x')) || !/\([^()]*x[^()]*\)\s*[·*]?\s*\(/.test(z.texts[1]) || /[A-Z]/.test(z.texts.join())) continue;
        const ps = (zone ? allowed.filter((p) => zone(p) === true) : at).slice(0, 12), off = ps.find((p) => [0.37, 2.9, -1.7].some((x) => !near(ev(z.sides[0], { ...p, x }), ev(z.sides[1], { ...p, x }), 1e-7)));
        if (!off && ps.length) fine(r.i, s); else if (off && z.vars.size === 1) set(r.i, { status: 'wrong', say: ['Η παραγοντοποίηση δεν είναι σωστή: κάντε τον πολλαπλασιασμό και συγκρίνετε.', 'The factors are not right: multiply them out and compare.'] });
      }

      const main = [...world.fns.values()][0], body = main?.pieces.length === 1 ? main.pieces[0].node : null, slope = body && attempt(() => D(body));
      const range = domain;
      if (slope && !r.lost && !MUST.test(r.w)) for (const s of r.segs) {
        if (s.claims.length || asks(s.text)) continue;
        const said_ = [...s.words.matchAll(/(δεν ειναι )?(?:(?:γνησιωσ|γν\.?)\s*)?(?:(αυξουσα|↑)|(φθινουσα|↓))/gu)];
        if (!said_.length || /(?<!\p{L})(?:αν|για να|ωστε)(?!\p{L})/u.test(s.words)) continue;
        let okay = true, bad: P | null = null, none: P | null = null, vague = false;
        said_.forEach((m, j) => {
          const till = said_[j + 1]?.index ?? Infinity, on = s.spans.filter((z) => z.at > m.index && z.at < till).map((z) => z.z), whole = /στο r(?!\p{L})|σε ολο/u.test(s.words.slice(m.index, till));
          if (!on.length && !whole) { vague = true; if (said_.length > 1 || /εκει|there|στο/.test(s.words)) { okay = false; return; } }
          for (const p of at.slice(0, 40)) for (const z of on.length ? on : [range]) {
            const y: Zone = { a: typeof z.a === 'number' ? z.a : ev(z.a, p), b: typeof z.b === 'number' ? z.b : ev(z.b, p), ina: false, inb: false };
            if (Number.isNaN(y.a) || Number.isNaN(y.b) || y.a >= y.b) { none ??= p; continue; }
            const v = attempt(() => always(slope, m[2] ? '≥' : '≤', p, y.a === -Infinity && y.b === Infinity ? R : y));
            if (v === null) okay = false; else if (v === Boolean(m[1])) bad ??= p;
          }
        });
        if (bad && !vague && !met(bad)) set(r.i, { status: 'wrong', say: [`Η μονοτονία αυτή δεν ισχύει για ${name(bad)}: δείτε το πρόσημο της παραγώγου.`, `The function is not monotonic in this way for ${name(bad)}: look at the sign of the derivative.`] }, 'monotonic');
        else if (none && !here && !cases.length) set(r.i, { status: 'wrong', say: [`Λείπει περίπτωση: για ${name(none)} το διάστημα που γράψατε δεν υπάρχει.`, `A case is missing: for ${name(none)} the interval you wrote does not exist.`] }, 'monotonic');
        else if (okay && !bad && !none) fine(r.i, s);
      }
      if (/bolzano|μπολζανο/.test(r.w) && body && variablesIn(body).size > 1 && !r.lost) {
        const on = [...raw.slice(q + 1, r.i + 1)].reverse().flatMap((t) => reader.intervals(t).reverse()).map((z) => z.z).find((z) => typeof z.a === 'number' && typeof z.b === 'number' && Number.isFinite(z.a) && Number.isFinite(z.b));
        if (on) {
          const g = (p: P) => ev(body, { ...p, x: on.a as number }) * ev(body, { ...p, x: on.b as number }), bad = at.find((p) => g(p) >= -1e-12);
          if (bad && !met(bad)) set(r.i, { status: 'wrong', say: [`Για ${name(bad)} οι τιμές στα άκρα δεν είναι ετερόσημες, οπότε το Θ. Bolzano δεν εφαρμόζεται: αυτή η τιμή θέλει δική της περίπτωση.`, `For ${name(bad)} the values at the ends do not have opposite signs, so Bolzano’s theorem does not apply: this value needs a case of its own.`] });
          else if (!bad && /συνεχ|πολυων|continuous/.test(raw.slice(0, r.i + 1).map(plainWords).join(' '))) for (const s of r.segs) fine(r.i, s);
        }
      }

      /* 4. x = λ + 3: does it satisfy the equation, and for which λ? */
      if (eq) for (const s of r.segs) for (const z of s.claims) {
        if (z.sides.length < 2 || z.rels.some((q2) => q2 !== '=') || !/^x$/.test(z.texts[0]) || !names.some((k) => variablesIn(z.sides[1]).has(k)) || s.claims.filter((y) => /^x/.test(y.texts[0])).length > 1) continue;
        const ends = z.sides[z.sides.length - 1], here_ = zone ? allowed.filter((p) => zone(p) === true) : at;
        const off = here_.find((p) => { const v = ev(ends, p); const u = ev(eq!, { ...p, x: v }); return Number.isFinite(v) && Number.isFinite(u) && !zero(u, 1e3 * (1 + v * v)); });
        if (off) { if (second(eq) || /ριζ|διπλ/.test(r.w)) continue; set(r.i, { status: 'wrong', say: [`Δεν επαληθεύει την εξίσωση: δοκιμάστε ${name(off)}.`, `It does not satisfy the equation: try ${name(off)}.`] }); continue; }
        const gone = here_.find((p) => { const v = roots(eq!, p); return v && (v.n === Infinity || v.n === 0 && !Number.isFinite(ev(ends, p))) && !met(p); });
        if (gone) set(r.i, { status: 'wrong', say: [`Για ${name(gone)} διαιρείτε με το μηδέν: αυτή η τιμή θέλει δική της περίπτωση.`, `For ${name(gone)} you divide by zero: this value needs a case of its own.`] }, 'divided');
        else if (!second(eq)) for (const y of r.segs) fine(r.i, y);
      }

      /* 5. Against what the exercise asks for. */
      r.segs.forEach((s, k) => {
        const prop = props[k];
        if (!prop) return;
        const eqn = s.claims.every((z) => z.rels[z.rels.length - 1] === '=');
        if (single_ || eqn) for (const z of s.claims) if (z.rels[z.rels.length - 1] === '=' && names.includes(z.texts[0]) && !variablesIn(z.sides[z.sides.length - 1]).size) { const v = ev(z.sides[z.sides.length - 1], {}), nm = z.texts[0]; const old = values.find((p) => !(nm in p)); if (old && !single_) old[nm] = v; else values.push({ [nm]: v }); }
        if (!goal || parts && !goal.points) { return; }
        // f(1) = 0 whatever α is: true, and no answer.
        if (single_ && !goal.points && allowed.every((p) => prop(p) !== false) && allowed.some((p) => T(p) === false)) { if (allowed.every((p) => prop(p) === true)) fine(r.i, s); return; }
        if (single_ && goal.points && allowed.every((p) => prop(p) === true)) { fine(r.i, s); return; }
        const pts = (goal.points ?? []).filter((p) => !here || here(p) === true);
        if (goal.points && eqn && pts.length) {
          const v = pts.map(prop);
          const gone = pts.find((_, j) => v[j] === false);
          // 12(κ − 1) = 3(κ − 1)(κ + 1), then 12 = 3(κ + 1): one of the values went out with the division.
          if (single_ && gone && v.includes(true) && !r.opens && !parts && !s.claims.some((z) => names.includes(z.texts[0]) || z.rels.length > 1) && !met(gone) && !/(?<!\p{L})(?:ή|η|ειτε|αν|για|or)(?!\p{L})/u.test(s.words) && rows.slice(r.n + 1).every((y) => !y.segs.some((g) => g.claims.some((z) => onlyParams(z, names) && z.rels.includes('=') && z.test(gone) === true)))) set(r.i, { status: 'wrong', say: [`Χάνεται η τιμή ${name(gone)}: διαιρέσατε με παράσταση που εκεί μηδενίζεται.`, `The value ${name(gone)} is lost: you divided by something that is 0 there.`] }, 'divided');
          else if (v.every((u) => u === true) || v.includes(true) && !v.includes(null)) fine(r.i, s);
          else if (!v.includes(null) && !parts && !r.opens && !/(?<!\p{L})(?:αν|για|εστω|οταν|απορρ\p{L}*)(?!\p{L})/u.test(s.words)) set(r.i, { status: 'wrong', say: names.length === 1 && names.includes(s.claims[0].texts[0]) ? [`Η τιμή αυτή δεν δίνει αυτό που ζητά η άσκηση: αντικαταστήστε και δείτε.`, 'This value does not give what the exercise asks for: put it in and see.'] : ['Αυτή η σχέση δεν ταιριάζει με όσα δίνει η άσκηση: ελέγξτε την αντικατάσταση και τις πράξεις.', 'This does not agree with what the exercise gives: check the substitution and the sums.'] }, 'asked');
          if (single_ && (!r.opens || k > 0)) last = { w: r.w, i: r.i, s, prop, region: here };
          return;
        }
        if (!single_) return;
        if (MUST.test(r.w) && props.findIndex(Boolean) === k && !/βαθμου|τριωνυμο|οριζ|αρκει(?! και)/.test(r.w)) {
          const lost = at.find((p) => T(p) === true && prop(p) === false);
          if (lost && !met(lost)) { const why = goal.why?.(lost, true); set(r.i, { status: 'wrong', say: [`Χάνεται η τιμή ${name(lost)}: κι εκεί ισχύει αυτό που ζητείται.${why ? ` ${why[0]}` : ''}`, `The value ${name(lost)} is lost: what is asked for holds there too.${why ? ` ${why[1]}` : ''}`] }, 'asked'); }
          else if (!lost && at.some((p) => T(p) === true)) fine(r.i, s);
        }
        // The same values as what was accepted before, or as what is asked for.
        const equal = (b: Prop) => { let both = 0; for (const p of at) { const [u, v] = [prop(p), b(p)]; if (u === null || v === null) continue; if (u !== v) return false; if (u) both++; } return both > 0; };
        if (!good.get(r.i)?.has(s) && (accepted.some(equal) || equal(T))) fine(r.i, s);
        if (good.get(r.i)?.has(s)) accepted.push(prop);
        if (equal(T) && !here) reached = true;
        if (reached && !here && eqn && at.every((p) => prop(p) !== true || T(p) === true)) return;
        if (!r.opens || k > 0) last = { w: r.w, i: r.i, s, prop, region: here };
      });
      if (goal && single_ && !goal.points) r.segs.forEach((s, k) => { const prop = props[k]; if (prop && s.claims.every((z) => z.vars.has('x')) && !r.opens && /(?<!\p{L})(?:θα|ισχυει|εχουμε|ειναι|πρεπει)(?!\p{L})/u.test(r.w) && !/αρκει/.test(r.w)) { const lost = at.find((p) => T(p) === true && prop(p) === false); if (lost && !met(lost)) { const why = goal!.why?.(lost, true); set(r.i, { status: 'wrong', say: [`Δεν είναι απαραίτητο: για ${name(lost)} ισχύει αυτό που δίνεται, και αυτό που γράψατε όχι.${why ? ` ${why[0]}` : ''}`, `It is not necessary: for ${name(lost)} what is given holds, and what you wrote does not.${why ? ` ${why[1]}` : ''}`] }, 'every'); } else if (!lost) fine(r.i, s); } });
    }

    /* 6. The answer. */
    me = null;
    const region_ = (y: Row) => y.opens;
    const fin = last as { w: string; i: number; s: Seg; prop: Prop; region: Prop | null } | null;
    let solved = false;
    if (goal && single_ && fin && !(parts && !goal.points)) {
      const test = (ps: P[]) => { let lost: P | null = null, extra: P | null = null, both = 0, open = 0; for (const p of ps) { const [u, v] = [T(p), fin.prop(p)]; if (u === null || v === null) { open++; continue; } if (u && !v) lost ??= p; if (v && !u) extra ??= p; if (u && v) both++; } return { lost, extra, both, open }; };
      const whole = test(allowed), part = fin.region ? test(allowed.filter((p) => fin.region!(p) === true)) : null;
      // «−1 ≤ k ≤ 2 και τότε k + 2 > 0»: the answer, and a remark about it.
      const plain_ = rows.filter((y) => y.i >= fin.i).flatMap((y) => y.segs.flatMap((z) => z.claims.map((v, i) => ({ y, z, v, i })))).filter(({ y, v }) => !y.lost && onlyParams(v, names));
      const said_ = whole.lost || whole.extra ? plain_.find(({ z, v, i }) => { if (z.joins[i - 1] || z.joins[i]) return false; const t = allowed.map((p) => [T(p), v.test(p)]).filter(([a, b]) => a !== null && b !== null); return t.some(([a]) => a) && t.every(([a, b]) => a === b); }) : undefined;
      if (said_ && !region_(said_.y)) { solved = true; proved.add(said_.y.i); fine(said_.y.i, said_.z); }
      else if (!whole.lost && !whole.extra && whole.both) { solved = true; proved.add(fin.i); fine(fin.i, fin.s); }
      else if (part && !part.lost && !part.extra && part.both) fine(fin.i, fin.s);
      else if (!parts && !(part && !part.extra && !part.lost)) {
        const use = part ?? whole, w_ = fin.w, end = ENDS.test(w_) || SUM.test(w_) || fin.i === raw.length - 1 && new RegExp(String.raw`^\s*(?:⇔\s*)?(?:[-\d.,/√\s]+[<≤]\s*)?${names[0]}\s*[<>≤≥=∈]`, 'u').test(raw[fin.i]) || /∈/.test(raw[fin.i]);
        const p = use.extra ?? use.lost;
        // A later line that could not be read may hold the answer.
        const unread = !end && rows.some((r) => r.i > fin.i && r.segs.some((y) => y.broken && y.text.includes(names[0])));
        // «για λ = ±2 οι ρίζες είναι μόνο δύο»: why the ends stay out, and not the answer.
        if (p && !unread && !/στα ακρα|δεν τ[αο] (?:παιρν|κρατ|δεχ)|^\s*\(\s*για\s/.test(bare(fin.w)) && !(use.lost && !use.extra && met(use.lost)) && !(goal.points && !goal.points.length && !use.extra)) {
          const why = goal.why?.(p, !use.extra);
          // Nothing in common, and no mistake found above: the question may be another one than what was read here.
          const sure = use.both > 0 || eq && /εξισωσ|equation/.test(w) && !world.fns.size && second(eq) || goal.points && /[fghPQ]\s*\(\s*x\s*\)\s*=/.test(stated);
          set(fin.i, { status: end && sure ? 'wrong' : 'care', say: use.extra ? [`Για ${name(p)} δεν ισχύει αυτό που ζητείται.${why ? ` ${why[0]}` : ' Δοκιμάστε την τιμή στην αρχική.'}`, `For ${name(p)} what is asked for does not hold.${why ? ` ${why[1]}` : ' Try the value in the original.'}`] : [`Λείπει τιμή: και για ${name(p)} ισχύει αυτό που ζητείται.${why ? ` ${why[0]}` : ''}`, `A value is missing: what is asked for holds for ${name(p)} too.${why ? ` ${why[1]}` : ''}`] }, 'asked');
        }
      }
    } else if (goal?.points?.length === 1 && names.length === 2) {
      const [p] = goal.points; solved = names.every((k) => values.some((v) => k in v && near(v[k], p[k], 1e-6)));
    }
    /* 7. Every value of the parameter needs its case. */
    if (eq && single_ && /διαφορεσ τιμεσ|για καθε τιμη|για τισ τιμεσ|πληθοσ|various|every value/.test(w) && cases.length > 1 && ![...out.values()].some((v) => v.status === 'wrong')) {
      const miss = allowed.find((p) => cases.every((k) => k(p) === false));
      const tail = rows.filter((r) => r.opens).pop()!;
      if (miss && !rows.slice(tail.n + 1).some((r) => r.segs.some((s) => s.claims.some((k) => onlyParams(k, names) && k.test(miss) === true)))) set(tail.i, { status: 'care', say: [`Λείπει περίπτωση: τι γίνεται για ${name(miss)};`, `A case is missing: what happens for ${name(miss)}?`] });
      else if (!miss) solved = true;
    }
    if (late()) throw new RangeError('work');
    return merge(goal || c.end !== 'done' ? c : { ...c, end: 'unknown' }, first_, proved, raw, text, out, good, rows, solved, lang, names, q + 1, allowed);
  } catch (e) {
    if (e instanceof TypeError) throw e;
    // Too much work: nothing new is said, and what a parameter spoils is still taken back.
    left = WORK / 4; stop = Date.now() + 500;
    try { return merge(c, first_, new Set(), raw, text, new Map(), new Map(), rows, false, lang, names, q + 1, allowed); } catch { return c; }
  } finally { left = stop = Infinity; }
}

function merge(c: StepCheck, first_: StepCheck, proved: Set<number>, raw: string[], text: string, out: Map<number, Verdict>, good: Map<number, Set<Seg>>, rows: Array<{ i: number; segs: Seg[]; opens: boolean }>, solved: boolean, lang: Lang, names: string[], from_: number, allowed: P[]): StepCheck {
  /** A case of the parameter and what x is there, in one line. */
  const mixed = (i: number) => { const cs = rows.filter((r) => r.i === i).flatMap((r) => r.segs.flatMap((s) => s.claims)); return cs.some((z) => onlyParams(z, names)) && cs.some((z) => z.vars.has('x')); };
  /** α² − α = 12, α² − α − 12 = 0: one after the other, the same thing. */
  const same_ = (i: number) => { const cs = rows.filter((r) => r.i === i).flatMap((r) => r.segs.flatMap((s) => s.claims)); return cs.length > 1 && cs.every((z) => onlyParams(z, names)) && allowed.every((p) => new Set(cs.map((z) => z.test(p)).filter((v) => v !== null)).size < 2); };
  /** «λ = 3 ή λ = −3» is not a value to be compared with the line above. */
  const values_ = (l: StepLine) => {
    const mine = rows.filter((r) => r.i === l.line - 1).flatMap((r) => r.segs), own = (z: Claim) => onlyParams(z, names) && z.vars.size > 0;
    if (/δεν είναι ίση με την προηγούμενη|is not equal to the one before/.test(l.say ?? '') && mine.some((s) => s.joins.includes(true) && s.claims.slice(-2).every(own))) return true;
    return /δεν είναι ίση με την προηγούμενη|is not equal to the one before|Αυτός ο τύπος δεν προκύπτει|This formula does not follow/.test(l.say ?? '') && mine.length > 0 && mine.every((s) => !s.broken && s.claims.length > 0 && s.claims.every(own));
  };
  const typed = text.split('\n'), side = lang === 'el' ? 0 : 1, lastOf = new Map<number, number>();
  c.lines.forEach((l, i) => lastOf.set(l.line, i));
  const full = (i: number) => { const g = good.get(i); return Boolean(g) && rows.filter((r) => r.i === i).every((r) => r.segs.some((s) => g!.has(s)) && r.segs.every((s, k) => g!.has(s) || !s.claims.length && !s.broken || r.opens && k === 0 && !s.broken)); };
  let lines = c.lines.map((l, i): StepLine => {
    const v = out.get(l.line - 1);
    if (v?.status === 'wrong') return l.status === 'wrong' || lastOf.get(l.line) !== i ? l : { line: l.line, text: (typed[l.line - 1] ?? l.text).trim(), status: 'wrong', say: v.say![side] };
    if (v?.status === 'care') return l.status === 'wrong' || l.status === 'care' || lastOf.get(l.line) !== i ? l : { line: l.line, text: (typed[l.line - 1] ?? l.text).trim(), status: 'care', say: v.say![side] };
    // «λ = 1 → x = 0 και λ > 1 → x = ±√(lnλ)» is not one equation, nor is the question a step.
    if (l.status === 'wrong' && c.lines[i] === l && (l.line <= from_ || values_(l) || mixed(l.line - 1) || same_(l.line - 1) || /^(?:Οι πράξεις μέσα|The sums inside)/.test(l.say ?? '') && /αδυνατ|ατοπο|ψευδ|δεν ισχυει|impossible|contradict|false/.test(plainWords(typed[l.line - 1] ?? '')))) return { line: l.line, text: l.text, status: 'note' };
    if (proved.has(l.line - 1) && l.status === 'wrong') return { line: l.line, text: l.text, status: 'ok' };
    if (full(l.line - 1) && (/^(?:note|unsure|wrong)$/.test(l.status) || l.status === 'care' && first_.lines[i]?.status === 'care' && first_.lines[i].say === l.say)) return { line: l.line, text: l.text, status: 'ok' };
    return l;
  });
  const at = lines.findIndex((l) => l.status === 'wrong');
  if (at >= 0) lines = lines.map((l, i) => (i > at && (l.status === 'ok' || l.status === 'wrong' || l.status === 'care' && out.has(l.line - 1)) ? { line: l.line, text: l.text, status: 'follows' } : l));
  else lines = lines.map((l) => (l.status === 'follows' ? (full(l.line - 1) ? { ...l, status: 'ok' } : { line: l.line, text: l.text, status: 'unsure', say: lang === 'el' ? 'Δεν μπορώ να ελέγξω αυτή τη γραμμή με βεβαιότητα.' : 'I cannot check this line with certainty.' }) : l));
  if (at >= 0) return { ...c, lines, first: lines[at].line, end: 'wrong' };
  const open = lines.some((l) => l.status === 'unsure');
  return { ...c, lines, first: null, end: open ? 'unknown' : solved ? 'done' : c.end === 'wrong' || c.end === 'unknown' && first_.end !== 'done' ? 'going' : c.end };
}
