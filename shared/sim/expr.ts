import { parseUnit } from '../quantities';

/**
 * The formulas of a simulation: read into a tree, never run as code. Names are written in full
 * ("m*g*h", not "mgh"), so a formula has one reading. The tree also tells the units of its result,
 * which is how a formula that cannot be right is caught before anybody sees it move.
 */
export type Node =
  | { k: 'num'; v: number }
  | { k: 'name'; v: string }
  | { k: 'neg'; a: Node }
  | { k: 'op'; op: '+' | '-' | '*' | '/' | '^' | '<' | '>' | '<=' | '>='; a: Node; b: Node }
  | { k: 'call'; f: string; args: Node[] };

export class SimError extends Error {}

const FN: Record<string, { n: number; run: (...v: number[]) => number }> = {
  sin: { n: 1, run: Math.sin }, cos: { n: 1, run: Math.cos }, tan: { n: 1, run: Math.tan },
  asin: { n: 1, run: Math.asin }, acos: { n: 1, run: Math.acos }, atan: { n: 1, run: Math.atan }, atan2: { n: 2, run: Math.atan2 },
  sqrt: { n: 1, run: Math.sqrt }, abs: { n: 1, run: Math.abs }, exp: { n: 1, run: Math.exp }, ln: { n: 1, run: Math.log }, log: { n: 1, run: Math.log10 },
  min: { n: 2, run: Math.min }, max: { n: 2, run: Math.max }, floor: { n: 1, run: Math.floor }, sign: { n: 1, run: Math.sign },
  if: { n: 3, run: (c, a, b) => (c ? a : b) },
};
const GREEK_FN: Record<string, string> = { ημ: 'sin', συν: 'cos', εφ: 'tan', αν: 'if' };
/** Only the names listed here: "constructor" and the like belong to every object. */
const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
export const SIM_FUNCTIONS = Object.keys(FN);
const CONST: Record<string, number> = { pi: Math.PI, π: Math.PI };
export const isTaken = (id: string) => has(FN, id) || has(GREEK_FN, id) || has(CONST, id) || id in {};
export const ID = /^[A-Za-zΑ-Ωα-ω_][A-Za-zΑ-Ωα-ω0-9_]{0,19}$/;

export function parse(src: string): Node {
  if (typeof src !== 'string' || !src.trim()) throw new SimError('empty formula');
  if (src.length > 240) throw new SimError('formula too long');
  const s = src.replace(/[·×]/g, '*').replace(/[−–]/g, '-').replace(/≤/g, '<=').replace(/≥/g, '>=').replace(/²/g, '^2').replace(/³/g, '^3').replace(/\*\*/g, '^');
  const toks: string[] = [];
  const re = /\s*(?:(\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+)|([A-Za-zΑ-Ωα-ω_][A-Za-zΑ-Ωα-ω0-9_]*)|(<=|>=|[-+*/^(),<>]))/y;
  let at = 0;
  while (s.slice(at).trim()) {
    re.lastIndex = at;
    const m = re.exec(s);
    if (!m) throw new SimError(`cannot read "${s.slice(at).trim().slice(0, 12)}"`);
    toks.push(m[1] ?? m[2] ?? m[3]);
    at = re.lastIndex;
  }
  let i = 0;
  let depth = 0;
  const take = (t: string) => {
    if (toks[i] !== t) throw new SimError(toks[i] ? `expected "${t}" before "${toks[i]}"` : `missing "${t}"`);
    i++;
  };
  const compare = (): Node => {
    let a = sum();
    if (['<', '>', '<=', '>='].includes(toks[i])) a = { k: 'op', op: toks[i++] as '<', a, b: sum() };
    return a;
  };
  const sum = (): Node => {
    let a = product();
    while (toks[i] === '+' || toks[i] === '-') a = { k: 'op', op: toks[i++] as '+', a, b: product() };
    return a;
  };
  const product = (): Node => {
    let a = signed();
    while (toks[i] === '*' || toks[i] === '/') a = { k: 'op', op: toks[i++] as '*', a, b: signed() };
    return a;
  };
  const signed = (): Node => {
    if (toks[i] === '-') return i++, { k: 'neg', a: signed() };
    if (toks[i] === '+') i++;
    return power();
  };
  const power = (): Node => {
    const a = atom();
    return toks[i] === '^' ? (i++, { k: 'op', op: '^', a, b: signed() }) : a;
  };
  const atom = (): Node => {
    if (++depth > 400) throw new SimError('formula too deep');
    const t = toks[i++];
    if (t === undefined) throw new SimError('the formula stops too early');
    if (/^[\d.]/.test(t)) return { k: 'num', v: Number(t) };
    if (t === '(') {
      const a = compare();
      take(')');
      return a;
    }
    if (!/^[\p{L}_]/u.test(t)) throw new SimError(`unexpected "${t}"`);
    if (has(CONST, t)) return { k: 'num', v: CONST[t] };
    const f = has(GREEK_FN, t) ? GREEK_FN[t] : t;
    if (has(FN, f)) {
      take('(');
      const args = [compare()];
      while (toks[i] === ',') i++, args.push(compare());
      take(')');
      if (args.length !== FN[f].n) throw new SimError(`${t} takes ${FN[f].n} value${FN[f].n > 1 ? 's' : ''}`);
      return { k: 'call', f, args };
    }
    if (toks[i] === '(') throw new SimError(`${t} is not a function`);
    return { k: 'name', v: t };
  };
  const out = compare();
  if (i < toks.length) throw new SimError(`unexpected "${toks[i]}" (write every multiplication with *)`);
  return out;
}

export function namesIn(n: Node, out = new Set<string>()): Set<string> {
  if (n.k === 'name') out.add(n.v);
  else if (n.k === 'neg') namesIn(n.a, out);
  else if (n.k === 'op') namesIn(n.a, out), namesIn(n.b, out);
  else if (n.k === 'call') n.args.forEach((a) => namesIn(a, out));
  return out;
}

/** The formula as a function of an array of values, where `slot` says where each name's value is. */
export function compile(n: Node, slot: Map<string, number>): (v: Float64Array) => number {
  switch (n.k) {
    case 'num': { const c = n.v; return () => c; }
    case 'name': {
      const s = slot.get(n.v);
      if (s === undefined) throw new SimError(`unknown name "${n.v}"`);
      return (v) => v[s];
    }
    case 'neg': { const a = compile(n.a, slot); return (v) => -a(v); }
    case 'op': {
      const a = compile(n.a, slot), b = compile(n.b, slot);
      switch (n.op) {
        case '+': return (v) => a(v) + b(v);
        case '-': return (v) => a(v) - b(v);
        case '*': return (v) => a(v) * b(v);
        case '/': return (v) => a(v) / b(v);
        case '^': return (v) => a(v) ** b(v);
        case '<': return (v) => (a(v) < b(v) ? 1 : 0);
        case '>': return (v) => (a(v) > b(v) ? 1 : 0);
        case '<=': return (v) => (a(v) <= b(v) ? 1 : 0);
        default: return (v) => (a(v) >= b(v) ? 1 : 0);
      }
    }
    case 'call': {
      const { run } = FN[n.f];
      const [a, b, c] = n.args.map((x) => compile(x, slot));
      if (n.f === 'if') return (v) => (a(v) ? b(v) : c(v));
      return b ? (v) => run(a(v), b(v)) : (v) => run(a(v));
    }
  }
}

/* ---------- Units ---------- */

/** Exponent of each base unit. Words that are not physical units (τεμ., €) are bases of their own. */
export type Dims = Record<string, number>;
export interface SimUnit { factor: number; dims: Dims }
const SI = ['m', 'kg', 's', 'A', 'K', 'mol'];
const clean = (d: Dims): Dims => Object.fromEntries(Object.entries(d).filter(([, p]) => Math.abs(p) > 1e-9));

/** A base of its own: 20 °C is not 20 K, so a law that needs kelvin does not take it. */
const CELSIUS = '°C';

export function readUnit(raw: string | undefined): SimUnit {
  const text = (raw ?? '').trim().replace(/°\s*C|^oC$/g, CELSIUS);
  if (!text) return { factor: 1, dims: {} };
  const dims: Dims = {};
  let factor = 1;
  const parts = text.replace(/\(([^()]*)\)/g, (_m, inner: string) => inner.replace(/\s+/g, '·')).split('/');
  if (parts.length > 3) throw new SimError(`cannot read the unit "${text}"`);
  parts.forEach((part, pi) => {
    for (const w of part.split(/[\s·⋅*]+/).filter(Boolean)) {
      if (w === '1') continue;
      const m = /^(.*?)(?:\^?(-?\d+)|([²³])|⁻¹)?$/.exec(w)!;
      const name = w.endsWith('⁻¹') ? w.slice(0, -2) : m[1];
      const p = (m[2] ? Number(m[2]) : m[3] ? (m[3] === '²' ? 2 : 3) : w.endsWith('⁻¹') ? -1 : 1) * (pi ? -1 : 1);
      if (!name) throw new SimError(`cannot read the unit "${text}"`);
      const known = name === CELSIUS ? null : parseUnit(name);
      if (known) {
        factor *= known.factor ** p;
        known.dim.forEach((e, k) => { if (e) dims[SI[k]] = (dims[SI[k]] ?? 0) + e * p; });
      } else dims[name] = (dims[name] ?? 0) + p;
    }
  });
  return { factor, dims: clean(dims) };
}

export const sameDims = (a: Dims, b: Dims): boolean => [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => Math.abs((a[k] ?? 0) - (b[k] ?? 0)) < 1e-9);
export const showDims = (d: Dims): string => Object.entries(d).map(([k, p]) => (p === 1 ? k : `${k}^${p}`)).join('·') || 'no unit';
const times = (a: Dims, b: Dims, s = 1): Dims => {
  const out = { ...a };
  for (const [k, p] of Object.entries(b)) out[k] = (out[k] ?? 0) + s * p;
  return clean(out);
};

/** The units of a formula's result. `null` is the number 0, which has any unit. Throws when the formula mixes units.
 *  With `free`, plain numbers take the unit of what they stand next to (positions in a drawing). */
export function dimsOf(n: Node, of: (name: string) => Dims, free = false): Dims | null {
  const at = (x: Node) => (free && constant(x) !== null ? null : dimsOf(x, of, free));
  const both = (a: Dims | null, b: Dims | null, what: string): Dims | null => {
    if (a && b && !sameDims(a, b)) {
      // Said so that whoever wrote it can mend it: «100 - 2*P» for pieces sold is the usual slip.
      const bare = !Object.keys(a).length || !Object.keys(b).length;
      throw new SimError(`${what} ${showDims(a)} and ${showDims(b)}${bare ? ' (give the plain number or coefficient its own unit, as a const or a param)' : ''}`);
    }
    return a ?? b;
  };
  switch (n.k) {
    case 'num': return n.v === 0 ? null : {};
    case 'name': return of(n.v);
    case 'neg': return dimsOf(n.a, of, free);
    case 'op': {
      if (n.op === '+' || n.op === '-') return both(at(n.a), at(n.b), 'adds');
      const a = dimsOf(n.a, of, free), b = dimsOf(n.b, of, free);
      if (n.op === '*') return a && b ? times(a, b) : null;
      if (n.op === '/') return a && b ? times(a, b, -1) : a ? {} : null;
      if (n.op === '^') {
        if (b && !sameDims(b, {})) throw new SimError(`a power with unit ${showDims(b)}`);
        if (!a || sameDims(a, {})) return a ?? {};
        const e = constant(n.b);
        if (e === null) throw new SimError(`${showDims(a)} to a power that changes`);
        return clean(Object.fromEntries(Object.entries(a).map(([k, p]) => [k, p * e])));
      }
      both(at(n.a), at(n.b), 'compares');
      return {};
    }
    case 'call': {
      const d = n.args.map((x) => (['if', 'min', 'max'].includes(n.f) ? at(x) : dimsOf(x, of, free)));
      if (n.f === 'if') return both(d[1], d[2], 'chooses between');
      if (n.f === 'min' || n.f === 'max') return both(d[0], d[1], 'compares');
      if (n.f === 'atan2') return both(d[0], d[1], 'compares'), {};
      if (n.f === 'abs' || n.f === 'floor') return d[0];
      if (n.f === 'sign') return {};
      if (n.f === 'sqrt') return d[0] && clean(Object.fromEntries(Object.entries(d[0]).map(([k, p]) => [k, p / 2])));
      if (d[0] && !sameDims(d[0], {})) throw new SimError(`${n.f} of something with unit ${showDims(d[0])}`);
      return {};
    }
  }
}

/** The value of a formula that is only a number, else null. */
export function constant(n: Node): number | null {
  if (n.k === 'num') return n.v;
  if (n.k === 'neg') { const a = constant(n.a); return a === null ? null : -a; }
  if (n.k === 'op' && n.op === '/') { const a = constant(n.a), b = constant(n.b); return a === null || b === null ? null : a / b; }
  return null;
}

/** Plain numbers a formula multiplies or divides by (`100*x`, `x/100`). */
export function scalesIn(n: Node, out: number[] = []): number[] {
  if (n.k === 'neg') scalesIn(n.a, out);
  else if (n.k === 'call') n.args.forEach((a) => scalesIn(a, out));
  else if (n.k === 'op') {
    if (n.op === '*' || n.op === '/') for (const side of [n.a, n.b]) { const v = constant(side); if (v) out.push(Math.abs(v)); }
    scalesIn(n.a, out);
    scalesIn(n.b, out);
  }
  return out;
}
