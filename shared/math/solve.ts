import {
  Beyond, ONE, X, ZERO, add, asQ, at as putIn, atomEl, atomOf, byAtom, contentOf, cos, diff, div, divideExactly, exp, freeProduct, hasX, isZero, ln, mul, neg, num, onlyNumber, PI,
  pAtoms, pConst, pGcd, pow, poly, q, qAdd, qInv, qMul, qNum, same, sin, sqrt, sub, valueOf, type El, type Poly, type Q,
} from './exact';
import { leads, near, polyTex, tex } from './print';

/**
 * Zeros, signs and limits, exactly. Every answer is reached by a rule a student may write down and is
 * then compared with numbers. When no rule reaches it, `Cannot` is thrown: never a guess.
 */
export class Cannot extends Error {}

/** A point of the line. `el` is null when it is only known approximately. */
export interface Pt { v: number; el: El | null; tex: string }
export interface Edge { v: number; pt: Pt | null; in: boolean }
export interface Part { a: Edge; b: Edge }
export interface Cell { part: Part; sign: 1 | -1 }
export interface Signs { zeros: Pt[]; cells: Cell[] }
export type Lang = 'el' | 'en';

export class Work {
  notes: string[] = [];
  constructor(readonly lang: Lang) {}
  say(el: string, en: string) { const s = this.lang === 'el' ? el : en; if (!this.notes.includes(s)) this.notes.push(s); }
  pick(el: string, en: string) { return this.lang === 'el' ? el : en; }
  /** Notes taken only if the work inside succeeds. */
  try<T>(f: () => T): T | null {
    const had = this.notes.length;
    try { return f(); } catch (e) {
      if (!(e instanceof Cannot) && !(e instanceof Beyond)) throw e;
      this.notes.length = had;
      return null;
    }
  }
}

export const ptOf = (el: El): Pt => ({ v: valueOf(el, 0), el, tex: tex(el) });
export const about = (v: number, w: Work, name?: string): Pt => ({ v, el: null, tex: name ?? `${near(v, w.lang === 'el', 3)}` });
export const open = (pt: Pt): Edge => ({ v: pt.v, pt, in: false });
export const shut = (pt: Pt): Edge => ({ v: pt.v, pt, in: true });
export const FAR: Edge = { v: Infinity, pt: null, in: false };
export const FARL: Edge = { v: -Infinity, pt: null, in: false };
export const LINE: Part[] = [{ a: FARL, b: FAR }];
const EPS = 1e-9;
export const close = (a: number, b: number) => a === b || Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= EPS * Math.max(1, Math.abs(a), Math.abs(b));
export const within = (v: number, p: Part): boolean => (v > p.a.v || (p.a.in && close(v, p.a.v))) && (v < p.b.v || (p.b.in && close(v, p.b.v))) && !(close(v, p.a.v) && !p.a.in) && !(close(v, p.b.v) && !p.b.in);

/* ---------- Factoring ---------- */

export interface Factor { p: Poly; k: number }

/** Polynomials of one atom with rational coefficients: rational roots, then what is left. */
function splitRational(p: Poly, id: string): Factor[] {
  const out: Factor[] = [];
  let rest = onlyNumber(p);
  const push = (f: Poly) => { const had = out.find((o) => polyTex(o.p) === polyTex(f)); if (had) had.k++; else out.push({ p: f, k: 1 }); };
  for (;;) {
    const cs = byAtom(rest, id);
    const n = Math.max(...cs.keys());
    if (n < 1) break;
    if (n === 1) { push(rest); rest = poly(new Map()).num; break; }
    const c = (k: number) => { const v = cs.get(k); return v ? pConst(v)! : q(0); };
    const first = c(0).n < 0n ? -c(0).n : c(0).n, last = c(n).n < 0n ? -c(n).n : c(n).n;
    if (first > 10n ** 9n || last > 10n ** 6n) break;
    const divisors = (m: bigint) => { const d: bigint[] = []; for (let i = 1n; i * i <= m; i++) if (m % i === 0n) d.push(i, m / i); return d; };
    let root: Q | null = null;
    for (const a of divisors(first)) for (const b of divisors(last)) for (const s of [1n, -1n]) {
      if (root) break;
      const r = q(s * a, b);
      let v = q(0);
      for (let k = n; k >= 0; k--) v = qAdd(qMul(v, r), c(k));
      if (v.n === 0n) root = r;
    }
    if (!root) break;
    const linear = sub(mul(num(root.d), atomEl(id)), num(root.n)).num;
    push(linear);
    rest = divideExactly(rest, linear)!;
  }
  if (rest.size && !pConst(rest)) {
    // Repeated quadratics: (x²+1)².
    const d = diffIn(rest, id);
    const g = pGcd(rest, d);
    if (!pConst(g)) { const core = divideExactly(rest, g)!; const twice = divideExactly(rest, freeProduct(core, core)); if (twice && pConst(twice)) out.push({ p: onlyNumber(core), k: 2 }); else out.push({ p: rest, k: 1 }); }
    else out.push({ p: rest, k: 1 });
  }
  return out;
}
const diffIn = (p: Poly, id: string): Poly => {
  let out: El = ZERO;
  for (const [k, c] of byAtom(p, id)) if (k) out = add(out, mul(mul(num(k), poly(c)), pow(atomEl(id), k - 1)));
  return out.num;
};

/** p = unit · Π factors^k, as far as it goes. Powers of e are separate factors. */
export function factor(p: Poly): { unit: Q; factors: Factor[] } {
  if (!p.size) return { unit: q(0), factors: [] };
  let unit = contentOf(p);
  let rest = onlyNumber(p);
  const factors: Factor[] = [];
  for (const id of pAtoms(rest)) {
    const es = [...rest.values()].map((t) => t.m.find(([a]) => a === id)?.[1] ?? q(0));
    const low = es.reduce((a, b) => (qNum(b) < qNum(a) ? b : a));
    if (low.n === 0n) continue;
    if (low.d === 1n && low.n > 0n && atomOf(id).kind !== 'exp') factors.push({ p: atomEl(id).num, k: Number(low.n) });
    else factors.push({ p: atomEl(id, low).num, k: 1 });
    rest = freeProduct(rest, atomEl(id, q(-low.n, low.d)).num);
  }
  // What the coefficients share, as polynomials of x.
  const moving = pAtoms(rest).filter((id) => atomOf(id).x && id !== 'x');
  if (moving.length && pAtoms(rest).includes('x')) {
    const groups = new Map<string, Poly>();
    for (const [key, t] of rest) {
      const k = t.m.filter(([id]) => moving.includes(id)).map(([id, e]) => `${id}${e.n}/${e.d}`).join();
      const g = groups.get(k) ?? new Map();
      const m = t.m.filter(([id]) => !moving.includes(id));
      g.set(key, { c: t.c, m });
      groups.set(k, g);
    }
    const clean = [...groups.values()].map((g) => [...g.values()].reduce((s, t) => add(s, poly(new Map([['t', t]].map(([, v]) => { const el = (v as typeof t).m.reduce((e, [id, n]) => mul(e, atomEl(id, n)), num((v as typeof t).c)); return [...el.num][0]; })))), ZERO).num);
    const g = clean.reduce((a, b) => pGcd(a, b), new Map() as Poly);
    if (!pConst(g)) { factors.push(...splitRational(g, 'x').filter((f) => f.p.size)); rest = divideExactly(rest, onlyNumber(g))!; unit = qMul(unit, contentOf(rest)); rest = onlyNumber(rest); }
  }
  const ids = pAtoms(rest);
  if (ids.length === 1 && (ids[0] === 'x' || atomOf(ids[0]).x) && whole(rest)) factors.push(...splitRational(rest, ids[0]));
  else if (!pConst(rest)) factors.push({ p: rest, k: 1 });
  // The number in front, checked by multiplying back.
  const back = factors.reduce((e, f) => freeProduct(e, powFree(f.p, f.k)), num(1).num);
  const ratio = divideExactly(p, back);
  const u = ratio && pConst(ratio);
  if (!u) return { unit: contentOf(p), factors: [{ p: onlyNumber(p), k: 1 }] };
  // x − 1 and e^x − x − 1, never 1 − x and −e^x + x + 1.
  let k = 1n;
  const turnedRight = factors.map((f) => { if (leads(f.p) > 0) return f; if (f.k % 2) k = -k; return { p: neg(poly(f.p)).num, k: f.k }; });
  return { unit: qMul(u, q(k)), factors: turnedRight };
}
const powFree = (p: Poly, k: number): Poly => { let o = num(1).num; for (let i = 0; i < k; i++) o = freeProduct(o, p); return o; };
const whole = (p: Poly) => [...p.values()].every((t) => t.m.every(([, e]) => e.d === 1n && e.n >= 0n));

/* ---------- Zeros ---------- */

const ZERO_TRIES = 3;
/** Numbers a school exercise likes. */
const niceNumbers = (): El[] => [num(0), num(1), num(-1), num(2), num(-2), num(1, 2), num(-1, 2), num(3), num(-3), exp(num(1)), exp(num(-1)), exp(num(2)), exp(num(1, 2)), exp(num(-1, 2)), exp(num(-2)), ln(num(2)), neg(ln(num(2))), num(4), num(-4), num(3, 2), PI(), neg(PI()), div(PI(), num(2)), neg(div(PI(), num(2)))];

function dedupe(pts: Pt[]): Pt[] {
  const out: Pt[] = [];
  for (const p of [...pts].sort((a, b) => a.v - b.v)) {
    const last = out[out.length - 1];
    if (last && close(last.v, p.v)) { if (!last.el && p.el) out[out.length - 1] = p; } else out.push(p);
  }
  return out;
}
export const list = (pts: Pt[], w: Work) => pts.map((p) => `x ${p.el || /sqrt/.test(p.tex) ? '=' : '\\approx'} ${p.tex}`).join(`\\ ${w.pick('\\text{ή}', '\\text{or}')}\\ `);

/** Every zero of h in D. Says how in the notes. */
export function zerosOf(h: El, D: Part[], w: Work, depth = 0): Pt[] {
  if (isZero(h)) throw new Cannot('zero everywhere');
  const { factors } = factor(h.num);
  const all: Pt[] = [];
  for (const f of factors) {
    const e = poly(f.p);
    if (!hasX(e)) continue;
    const found = zerosOfFactor(e, D, w, depth).filter((p) => D.some((d) => within(p.v, d)));
    all.push(...found);
  }
  // A zero of the top where the bottom is zero too is not a zero.
  const out = dedupe(all);
  for (const p of out) if (p.el && h.den.size && isZero(putIn(poly(h.den), p.el))) throw new Cannot('0/0');
  return out;
}

function quadratic(a: El, b: El, c: El): El[] {
  const D = sub(mul(b, b), mul(num(4), mul(a, c)));
  if (isZero(D)) return [div(neg(b), mul(num(2), a))];
  if (valueOf(D, 0) < 0) return [];
  const r = sqrt(D);
  return [div(sub(neg(b), r), mul(num(2), a)), div(add(neg(b), r), mul(num(2), a))];
}

/** Zeros of a polynomial whose coefficients are numbers (exact), any degree. */
function polyZeros(e: El, w: Work): Pt[] {
  const cs = byAtom(e.num, 'x');
  const n = Math.max(...cs.keys());
  const c = (k: number) => poly(cs.get(k) ?? new Map());
  if (n === 1) return [ptOf(div(neg(c(0)), c(1)))];
  if (n === 2) {
    const pts = quadratic(c(2), c(1), c(0)).map(ptOf);
    if (!pts.length) w.say(`$${tex(e)}=0$: $\\Delta<0$, καμία πραγματική ρίζα`, `$${tex(e)}=0$: $\\Delta<0$, no real root`);
    return pts;
  }
  const ks = [...cs.keys()].filter((k) => k > 0);
  const g = ks.reduce((a, b) => { while (b) [a, b] = [b, a % b]; return a; });
  if (g > 1 && n / g <= 2) {
    // A polynomial of x²: y = x².
    const ys = n / g === 1 ? [div(neg(c(0)), c(n))] : quadratic(c(n), c(g), c(0));
    const out: Pt[] = [];
    for (const y of ys) {
      const v = valueOf(y, 0);
      if (g % 2 === 0) {
        if (v < 0) continue;
        if (g === 2) { const r = sqrt(y); out.push(ptOf(r)); if (!isZero(r)) out.push(ptOf(neg(r))); }
        else if (g === 4) { const r = w.try(() => sqrt(sqrt(y))); const m = v ** 0.25; if (r) out.push(ptOf(r), ptOf(neg(r))); else out.push({ v: m, el: null, tex: `\\sqrt[4]{${tex(y)}}` }, { v: -m, el: null, tex: `-\\sqrt[4]{${tex(y)}}` }); }
        else throw new Cannot('high power');
      } else out.push({ v: Math.cbrt(v) === undefined || g !== 3 ? Math.sign(v) * Math.abs(v) ** (1 / g) : Math.cbrt(v), el: null, tex: `${v < 0 ? '-' : ''}\\sqrt[${g}]{${tex(v < 0 ? neg(y) : y)}}` });
    }
    return out;
  }
  // No formula at school: count the roots by monotony, find them with decimals.
  const roots = realRoots(range(n).map((k) => valueOf(c(k), 0)));
  w.say(`Η $${tex(e)}=0$ δεν λύνεται με ακριβή τύπο του σχολείου· οι ρίζες δίνονται κατά προσέγγιση (Bolzano σε κάθε διάστημα μονοτονίας)`, `$${tex(e)}=0$ has no exact school formula; roots are approximate (Bolzano on each monotone interval)`);
  return roots.map((r) => about(r, w));
}
const range = (n: number) => Array.from({ length: n + 1 }, (_, i) => i);
/** All real roots of a polynomial, low coefficient first: between the zeros of its derivative it is monotone. */
export function realRoots(c: number[]): number[] {
  const n = c.length - 1;
  if (n === 1) return [-c[0] / c[1]];
  const f = (x: number) => c.reduceRight((s, k) => s * x + k, 0);
  const bound = 1 + Math.max(...c.slice(0, -1).map((k) => Math.abs(k / c[n])));
  const turns = [-bound, ...realRoots(c.slice(1).map((k, i) => k * (i + 1))), bound];
  const scale = (x: number) => c.reduce((s, k, i) => s + Math.abs(k * x ** i), 0);
  const out: number[] = [];
  for (let i = 0; i + 1 < turns.length; i++) {
    let [a, b] = [turns[i], turns[i + 1]];
    if (i && Math.abs(f(a)) < 1e-12 * scale(a)) { out.push(a); continue; }
    if (Math.sign(f(a)) * Math.sign(f(b)) >= 0) continue;
    const s = Math.sign(f(a));
    for (let k = 0; k < 200; k++) { const m = (a + b) / 2; if (Math.sign(f(m)) === s) a = m; else b = m; }
    out.push((a + b) / 2);
  }
  return out.filter((r, i) => !i || !close(r, out[i - 1]));
}

function zerosOfFactor(e: El, D: Part[], w: Work, depth: number): Pt[] {
  const ids = pAtoms(e.num);
  const moving = ids.filter((id) => atomOf(id).x);
  // A power of e, or a root alone.
  if (e.num.size === 1) {
    const a = atomOf(moving[0]);
    if (a.kind === 'x') return [ptOf(ZERO)];
    if (a.kind === 'exp') return [];
    if (a.kind === 'sqrt') return zerosOf(a.u!, D, w, depth);
    if (a.kind === 'ln') return tell(e, zerosOf(sub(a.u!, ONE), D, w, depth), w, `${tex(a.u!)} = 1`);
    return angleZeros(a.u!, a.kind as 'sin' | 'cos', ZERO, D, w);
  }
  if (moving.length === 1 && moving[0] === 'x') { const pts = polyZeros(e, w); return Math.max(...byAtom(e.num, 'x').keys()) === 1 ? pts : tell(e, pts, w); }
  if (moving.length === 1) {
    const id = moving[0], a = atomOf(id);
    // A polynomial of one function: put y = e^x.
    const scale = [...e.num.values()].reduce((s, t) => { const d = t.m.find(([i]) => i === id)?.[1].d ?? 1n; return d > s ? d : s; }, 1n);
    let target = e, unitU = a.u!;
    if (scale > 1n) {
      const base = exp(div(a.u!, num(scale)));
      const inner = pAtoms(base.num)[0];
      if (inner !== id) throw new Cannot('powers of e');
      target = poly(new Map([...e.num].map(([k, t]) => [k, { c: t.c, m: t.m.map(([i, p]) => [i, i === id ? q(p.n * scale, p.d) : p] as [string, Q]) }])));
      target = { num: rekey(target.num), den: ONE.num };
      unitU = div(a.u!, num(scale));
    }
    const cs = byAtom(target.num, id);
    const n = Math.max(...cs.keys());
    const c = (k: number) => poly(cs.get(k) ?? new Map());
    if (n > 2) throw new Cannot('high power of a function');
    const ys = n === 1 ? [div(neg(c(0)), c(1))] : quadratic(c(2), c(1), c(0));
    const out: Pt[] = [];
    for (const y of ys) {
      const v = valueOf(y, 0);
      if (a.kind === 'exp') {
        if (v <= 0) { w.say(`$${tex(exp(unitU))}>0$ για κάθε $x$, άρα $${tex(exp(unitU))} = ${tex(y)}$ αδύνατη`, `$${tex(exp(unitU))}>0$ for every $x$, so $${tex(exp(unitU))} = ${tex(y)}$ is impossible`); continue; }
        out.push(...tell(sub(exp(unitU), y), zerosOf(sub(unitU, ln(y)), D, w, depth), w, `${tex(unitU)} = ${tex(ln(y))}`));
      } else if (a.kind === 'ln') out.push(...tell(sub(atomEl(id), y), zerosOf(sub(a.u!, exp(y)), D, w, depth), w, `${tex(a.u!)} = ${tex(exp(y))}`));
      else if (a.kind === 'sqrt') { if (v >= 0) out.push(...tell(sub(atomEl(id), y), zerosOf(sub(a.u!, mul(y, y)), D, w, depth), w, `${tex(a.u!)} = ${tex(mul(y, y))}`)); }
      else out.push(...angleZeros(a.u!, a.kind as 'sin' | 'cos', y, D, w));
    }
    return out;
  }
  // A(x) + B(x)·√u: square, then keep what fits.
  const root = moving.find((id) => atomOf(id).kind === 'sqrt');
  if (root && moving.every((id) => id === 'x' || id === root)) {
    const cs = byAtom(e.num, root), A = poly(cs.get(0) ?? new Map()), B = poly(cs.get(1) ?? new Map());
    const squared = sub(mul(A, A), mul(mul(B, B), atomOf(root).u!));
    if (isZero(squared)) throw new Cannot('squares');
    const got = zerosOf(squared, D, w, depth).filter((p) => (p.el ? isZero(putIn(e, p.el)) : Math.abs(valueOf(e, p.v)) < 1e-7 * (1 + Math.abs(valueOf(A, p.v)))));
    return tell(e, got, w, `${tex(mul(A, A))} = ${tex(mul(mul(B, B), atomOf(root).u!))}`);
  }
  // a·ημu + b·συνu = 0 ⇔ εφu = −b/a.
  const s = moving.find((id) => atomOf(id).kind === 'sin'), k = moving.find((id) => atomOf(id).kind === 'cos');
  if (s && k && moving.length === 2 && same(atomOf(s).u!, atomOf(k).u!)) {
    // 2συν²x − 3συνx + 1, kept as −2ημ²x − 3συνx + 3: with ημ² = 1 − συν² it is a polynomial of συνx.
    const ss = byAtom(e.num, s);
    if ([...ss.keys()].every((n) => n === 0 || n === 2) && !hasX(poly(ss.get(2) ?? new Map()))) {
      const c = [0, 1].map((n) => poly(byAtom(ss.get(0) ?? new Map(), k).get(n) ?? new Map())), a2 = poly(ss.get(2)!);
      const u = atomOf(s).u!;
      return tell(e, quadratic(neg(a2), c[1], add(c[0], a2)).flatMap((y) => angleZeros(u, 'cos', y, D, w)), w);
    }
    const a = byAtom(e.num, s).get(1), b = byAtom(e.num, k).get(1);
    if (a && b && e.num.size === 2 && !hasX(poly(a)) && !hasX(poly(b))) {
      const t = div(neg(poly(b)), poly(a));
      for (const [n, d] of [[1, 4], [1, 3], [1, 6], [-1, 4], [-1, 3], [-1, 6]]) {
        const th = mul(num(n, d), PI());
        if (same(div(sin(th), cos(th)), t)) return tell(e, turns(atomOf(s).u!, [th], num(1), D), w, `\\tan ${brace(atomOf(s).u!)} = ${tex(t)}`);
      }
    }
  }
  return byMonotony(e, D, w, depth);
}
const brace = (u: El) => (/^[a-z]$/.test(tex(u)) ? tex(u) : `\\left(${tex(u)}\\right)`);
const rekey = (p: Poly): Poly => { let s = ZERO; for (const t of p.values()) s = add(s, t.m.reduce((e, [id, n]) => mul(e, atomEl(id, n)), num(t.c))); return s.num; };

function tell(e: El, pts: Pt[], w: Work, middle?: string): Pt[] {
  if (pts.length) w.say(`$${tex(e)} = 0 \\Leftrightarrow ${middle && !middle.startsWith('x =') ? `${middle} \\Leftrightarrow ` : ''}${list(dedupe(pts), w)}$`, `$${tex(e)} = 0 \\Leftrightarrow ${middle && !middle.startsWith('x =') ? `${middle} \\Leftrightarrow ` : ''}${list(dedupe(pts), w)}$`);
  return pts;
}

/** ημu = r, συνu = r inside a bounded interval. */
function angleZeros(u: El, f: 'sin' | 'cos', r: El, D: Part[], w: Work): Pt[] {
  const v = valueOf(r, 0);
  const e = sub(f === 'sin' ? sin(u) : cos(u), r);
  if (Math.abs(v) > 1 + 1e-12) { w.say(`$\\left|\\${f} ${brace(u)}\\right| \\le 1$, άρα $\\${f} ${brace(u)} = ${tex(r)}$ αδύνατη`, `$\\left|\\${f} ${brace(u)}\\right| \\le 1$, so $\\${f} ${brace(u)} = ${tex(r)}$ is impossible`); return []; }
  for (const [n, d] of [[0, 1], [1, 6], [1, 4], [1, 3], [1, 2], [-1, 6], [-1, 4], [-1, 3], [-1, 2], [2, 3], [3, 4], [5, 6], [1, 1]]) {
    const th = mul(num(n, d), PI());
    if (!same(f === 'sin' ? sin(th) : cos(th), r)) continue;
    return tell(e, turns(u, f === 'sin' ? [th, sub(PI(), th)] : [th, neg(th)], num(2), D), w);
  }
  throw new Cannot('angle');
}
/** x with u(x) = θ + k·(period·π), inside D. */
function turns(u: El, thetas: El[], period: El, D: Part[]): Pt[] {
  const cs = byAtom(u.num, 'x');
  if (u.den.size !== 1 || Math.max(...cs.keys()) !== 1 || pAtoms(u.num).some((id) => id !== 'x' && atomOf(id).x)) throw new Cannot('angle');
  if (D.some((d) => !Number.isFinite(d.a.v) || !Number.isFinite(d.b.v))) throw new Cannot('interval');
  const a = poly(cs.get(1)!), b = poly(cs.get(0) ?? new Map());
  const out: Pt[] = [];
  const lo = Math.min(...D.map((d) => d.a.v)), hi = Math.max(...D.map((d) => d.b.v));
  const slope = valueOf(a, 0), step = valueOf(period, 0) * Math.PI;
  for (const th of thetas) {
    const ends = [lo, hi].map((x) => (slope * x + valueOf(b, 0) - valueOf(th, 0)) / step).sort((p, r) => p - r);
    if (ends[1] - ends[0] > 40) throw new Cannot('interval');
    for (let k = Math.floor(ends[0]); k <= Math.ceil(ends[1]); k++) out.push(ptOf(div(sub(add(th, mul(mul(num(k), period), PI())), b), a)));
  }
  return dedupe(out).filter((p) => D.some((d) => within(p.v, d)));
}

/** g has at most one zero where it is monotone: the way e^x − x − 1 = 0 is solved in class. */
function byMonotony(e: El, D: Part[], w: Work, depth: number): Pt[] {
  if (depth >= ZERO_TRIES) throw new Cannot('zeros');
  const tries: El[] = [e];
  // ln x + B/A is easier than A ln x + B.
  for (const id of pAtoms(e.num)) {
    if (!atomOf(id).x || id === 'x') continue;
    const cs = byAtom2(e.num, id);
    const top = cs && poly(cs.get(Math.max(...cs.keys()))!);
    if (top && hasX(top)) tries.push(div(e, top));
    if (atomOf(id).kind === 'exp') tries.push(div(e, atomEl(id)));
  }
  for (const g of tries) {
    const got = w.try(() => {
      let parts = D;
      const extra: Pt[] = [];
      if (g !== e) {
        // Where what we divided by is zero.
        const by = div(e, g);
        const holes = zerosOf(by, D, w, depth + 1);
        for (const p of holes) { if (p.el ? isZero(putIn(e, p.el)) : false) extra.push(p); else if (!p.el) throw new Cannot('zeros'); }
        parts = cut(D, holes);
      }
      return dedupe([...extra, ...monotone(g, parts, w, depth, e)]);
    });
    if (got) return got;
  }
  throw new Cannot('zeros');
}
const byAtom2 = (p: Poly, id: string) => { try { return byAtom(p, id); } catch { return null; } };

export function cut(D: Part[], at: Pt[]): Part[] {
  const out: Part[] = [];
  for (const d of D) {
    let a = d.a;
    for (const p of at.filter((x) => x.v > d.a.v && x.v < d.b.v && !close(x.v, d.a.v) && !close(x.v, d.b.v))) { out.push({ a, b: open(p) }); a = open(p); }
    const first = at.find((x) => close(x.v, a.v)), last = at.find((x) => close(x.v, d.b.v));
    out.push({ a: first ? { ...a, in: false } : a, b: last ? { ...d.b, in: false } : d.b });
  }
  return out;
}

const G = 'g';
function monotone(g: El, D: Part[], w: Work, depth: number, original: El): Pt[] {
  const d = diff(g);
  if (isZero(d)) return [];
  const inner = new Work(w.lang);
  const s = signs(d, D, inner, depth + 1);
  const out: Pt[] = [];
  const nice = niceNumbers();
  const story: string[] = [];
  for (const c of s.cells) {
    const end = (e: Edge, side: 1 | -1): number => {
      if (e.pt?.el && !isPole(g, e.pt.el)) { const v = putIn(g, e.pt.el); return isZero(v) ? 0 : valueOf(v, 0); }
      if (e.pt && !e.pt.el) return valueOf(g, e.v);
      const l = limit(g, e.pt?.el ?? (e.v as number), side, inner, depth + 1);
      return l.k === 'inf' ? l.s * Infinity : isZero(l.el) ? 0 : valueOf(l.el, 0);
    };
    const [va, vb] = [end(c.part.a, 1), end(c.part.b, -1)];
    if (va === 0 && c.part.a.pt && c.part.a.v > -Infinity) { const p = c.part.a.pt; if (D.some((x) => within(p.v, x))) out.push(p); }
    if (vb === 0 && c.part.b.pt) { const p = c.part.b.pt; if (D.some((x) => within(p.v, x))) out.push(p); }
    if (va === 0 || vb === 0 || Math.sign(va) === Math.sign(vb)) continue;
    const hit = nice.map(ptOf).find((p) => p.v > c.part.a.v && p.v < c.part.b.v && isZeroAt(g, p.el!));
    if (hit) { out.push(hit); story.push(w.pick(`προφανής ρίζα $x=${hit.tex}$, μοναδική στο $${partTex(c.part)}$ λόγω μονοτονίας`, `obvious root $x=${hit.tex}$, the only one in $${partTex(c.part)}$ because of monotony`)); continue; }
    const v = bisect((x) => valueOf(g, x), c.part);
    const p = about(v, w);
    out.push(p);
    story.push(w.pick(`μοναδική ρίζα στο $${partTex(c.part)}$ (Bolzano και μονοτονία), $x \\approx ${p.tex}$`, `one root in $${partTex(c.part)}$ (Bolzano and monotony), $x \\approx ${p.tex}$`));
  }
  const found = dedupe(out);
  w.say(`Για τις ρίζες της $${tex(original)}$ θέτουμε $${G}(x)=${tex(g)}$, με $${G}'(x)=${tex(d)}$.`, `For the zeros of $${tex(original)}$ let $${G}(x)=${tex(g)}$, with $${G}'(x)=${tex(d)}$.`);
  const arrows = s.cells.map((c) => `${G}\\ ${c.sign > 0 ? '\\nearrow' : '\\searrow'}\\ ${w.pick('\\text{στο}', '\\text{on}')}\\ ${partTex(c.part)}`).join(',\\ ');
  w.say(`$${arrows}$`, `$${arrows}$`);
  for (const t of story) w.notes.push(t[0].toUpperCase() + t.slice(1));
  for (const p of found) if (!story.some((t) => t.includes(p.tex))) w.say(`$${G}(${p.tex})=0$`, `$${G}(${p.tex})=0$`);
  if (!found.length) w.say(`Η $${G}$ δεν μηδενίζεται.`, `$${G}$ is never zero.`);
  return found;
}
const isZeroAt = (g: El, x: El) => { try { return isZero(putIn(g, x)); } catch (e) { if (e instanceof Beyond) return false; throw e; } };
function isPole(g: El, x: El): boolean {
  try { return !Number.isFinite(valueOf(putIn(g, x), 0)); } catch (e) { if (e instanceof Beyond) return true; throw e; }
}
function bisect(f: (x: number) => number, p: Part): number {
  let a = Number.isFinite(p.a.v) ? p.a.v : -1, b = Number.isFinite(p.b.v) ? p.b.v : 1;
  if (!Number.isFinite(p.a.v)) { a = Math.min(b, 0) - 1; }
  if (!Number.isFinite(p.b.v)) { b = Math.max(a, 0) + 1; }
  const inner = (x: number) => { const v = f(x); return Number.isNaN(v) ? 0 : Math.sign(v); };
  const step = (from: number, dir: number, want: number) => { let x = from, h = 1; for (let i = 0; i < 60; i++) { if (inner(x) === want) return x; x += dir * h; h *= 1.6; } throw new Cannot('zeros'); };
  const eps = (b - a) * 1e-9;
  let lo = Number.isFinite(p.a.v) ? p.a.v + eps : a, hi = Number.isFinite(p.b.v) ? p.b.v - eps : b;
  const sl = inner(lo), sh = inner(hi);
  if (!Number.isFinite(p.b.v) && sh === sl) hi = step(hi, 1, -sl);
  else if (!Number.isFinite(p.a.v) && sh === sl) lo = step(lo, -1, -sh);
  const s = inner(lo);
  if (!s || inner(hi) === s) throw new Cannot('zeros');
  for (let i = 0; i < 200; i++) { const m = (lo + hi) / 2; if (inner(m) === s) lo = m; else hi = m; }
  return (lo + hi) / 2;
}

/* ---------- Signs ---------- */

/** Points well inside a part, to look at the sign. */
export function samples(p: Part): number[] {
  const { v: a } = p.a, { v: b } = p.b;
  if (Number.isFinite(a) && Number.isFinite(b)) return [0.03, 0.1, 0.25, 0.4, 0.5, 0.63, 0.77, 0.9, 0.97].map((k) => a + k * (b - a));
  const steps = [0.02, 0.1, 0.4, 1, 2.3, 5, 11, 30];
  if (Number.isFinite(a)) return steps.map((s) => a + s);
  if (Number.isFinite(b)) return steps.map((s) => b - s);
  return [-30, -11, -4, -1.3, -0.2, 0.3, 1.2, 5, 12, 31];
}

export function signs(h: El, D: Part[], w: Work, depth = 0): Signs {
  if (!hasX(h)) {
    const s = valueOf(h, 0);
    if (isZero(h)) throw new Cannot('zero everywhere');
    return { zeros: [], cells: D.map((part) => ({ part, sign: s > 0 ? 1 : -1 })) };
  }
  const zeros = zerosOf(h, D, w, depth);
  const cells: Cell[] = [];
  for (const d of D) {
    const inside = zeros.filter((z) => within(z.v, d));
    let a = d.a;
    const parts: Part[] = [];
    for (const z of inside) {
      if (close(z.v, d.a.v)) { a = { ...d.a, in: true }; continue; }
      if (close(z.v, d.b.v)) continue;
      parts.push({ a, b: shut(z) });
      a = shut(z);
    }
    parts.push({ a, b: d.b });
    for (const part of parts) {
      const vs = samples(part).map((x) => valueOf(h, x)).filter((v) => Number.isFinite(v) && Math.abs(v) > 1e-280);
      const up = vs.filter((v) => v > 0).length, down = vs.length - up;
      if (!vs.length) throw new Cannot('sign');
      // All zeros are known, so the sign cannot change inside: numbers that disagree mean a zero was missed.
      if (up && down) {
        const big = Math.max(...vs.map(Math.abs));
        const real = vs.filter((v) => Math.abs(v) > big * 1e-12);
        if (real.some((v) => v > 0) && real.some((v) => v < 0)) throw new Cannot('sign');
        cells.push({ part, sign: real[0] > 0 ? 1 : -1 });
      } else cells.push({ part, sign: up ? 1 : -1 });
    }
  }
  return { zeros, cells };
}

/** Where h > 0 (or ≥ 0) within D. Neighbours joined at zeros that belong. */
export function where(h: El, D: Part[], want: '>' | '>=' | '<' | '<=', w: Work): Part[] {
  const s = signs(h, D, w);
  const k = want[0] === '>' ? 1 : -1, touch = want.length === 2;
  const out: Part[] = [];
  const isZ = (e: Edge) => Boolean(e.pt && s.zeros.some((z) => close(z.v, e.v)));
  for (const c of s.cells) {
    if (c.sign !== k) continue;
    const p = { a: isZ(c.part.a) ? { ...c.part.a, in: touch } : c.part.a, b: isZ(c.part.b) ? { ...c.part.b, in: touch } : c.part.b };
    const last = out[out.length - 1];
    if (last && last.b.in && p.a.in && close(last.b.v, p.a.v)) last.b = p.b;
    else out.push({ ...p });
  }
  // Single points where it is zero, on their own.
  if (touch) for (const z of s.zeros) if (!out.some((p) => within(z.v, p))) out.push({ a: shut(z), b: shut(z) });
  return out.sort((a, b) => a.a.v - b.a.v);
}

/* ---------- Limits ---------- */

export type Lim = { k: 'num'; el: El } | { k: 'inf'; s: 1 | -1 };
export const limTex = (l: Lim) => (l.k === 'inf' ? (l.s > 0 ? '+\\infty' : '-\\infty') : tex(l.el));
export const limNum = (l: Lim) => (l.k === 'inf' ? l.s * Infinity : valueOf(l.el, 0));
type Any = Lim | { k: 'bounded' };

/** lim f as x → a from one side. `at` is a number or ±Infinity. Checked against values close by. */
export function limit(f: El, at: El | number, side: 1 | -1, w: Work, depth = 0): Lim {
  const l = lim(f, at, side, w, depth);
  if (l.k === 'bounded') throw new Cannot('limit');
  if (depth === 0) { confirm(f, at, side, l); w.notes = [...new Set(w.notes)]; }
  return l;
}

function confirm(f: El, at: El | number, side: 1 | -1, l: Lim) {
  const a = typeof at === 'number' ? 0 : valueOf(at, 0);
  const xs = typeof at === 'number' ? [4, 12, 40, 120, 400].map((k) => Math.sign(at) * k) : [3e-2, 3e-3, 3e-4, 3e-5].map((h) => a + side * h);
  const vs = xs.map((x) => valueOf(f, x)).filter(Number.isFinite);
  if (vs.length < 2) return;
  const [first, last] = [vs[0], vs[vs.length - 1]];
  const ok = l.k === 'inf' ? Math.sign(last) === l.s && l.s * last > l.s * first - 1e-9 : Math.abs(last - limNum(l)) <= Math.max(1e-4, 0.75 * Math.abs(first - limNum(l)));
  if (!ok) throw new Cannot('limit does not agree with the numbers');
}

function lim(f: El, at: El | number, side: 1 | -1, w: Work, depth: number): Any {
  if (depth > 9) throw new Cannot('limit');
  if (!hasX(f)) return { k: 'num', el: f };
  if (typeof at !== 'number') {
    const direct = w.try(() => { const v = putIn(f, at); return Number.isFinite(valueOf(v, 0)) ? v : null; });
    if (direct) return { k: 'num', el: direct };
  } else if ([...pAtoms(f.num), ...pAtoms(f.den)].some((id) => atomOf(id).kind === 'sqrt' && atomOf(id).x && atomOf(id).u!.num.size + atomOf(id).u!.den.size > 2)) {
    const g = turned(f, at > 0 ? 1 : -1);
    if (g) { w.say(`Θέτουμε $x = ${at > 0 ? '' : '-'}\\frac{1}{y}$ με $y \\to 0^+$ (εδώ γράφεται πάλι $x$).`, `Put $x = ${at > 0 ? '' : '-'}\\frac{1}{y}$ with $y \\to 0^+$ (written $x$ again below).`); return lim(g, ZERO, 1, w, depth + 1); }
  }
  // √x/x is 1/√x: a root above the line and its square below.
  let [top, bottom] = [f.num, f.den];
  for (const id of pAtoms(top)) {
    if (atomOf(id).kind !== 'sqrt' || !atomOf(id).x || [...top.values()].some((t) => !t.m.some(([a]) => a === id))) continue;
    const u = atomOf(id).u!, rest = u.den.size === 1 && u.den.has('') ? divideExactly(bottom, u.num) : null;
    if (rest) { top = divideExactly(top, atomEl(id).num)!; bottom = freeProduct(rest, atomEl(id).num); }
  }
  const n = limPoly(top, at, side, w, depth), d = limPoly(bottom, at, side, w, depth);
  const nz = n.k === 'num' && isZero(n.el), dz = d.k === 'num' && isZero(d.el);
  if (n.k === 'bounded' || d.k === 'bounded') {
    if (n.k === 'bounded' && d.k === 'inf') return { k: 'num', el: ZERO };
    throw new Cannot('limit');
  }
  if ((nz && dz) || (n.k === 'inf' && d.k === 'inf')) {
    // (√x − x)/x = 1/√x − 1: over one term, each piece by itself.
    if (bottom.size === 1 && top.size > 1 && typeof at === 'number') {
      const each = w.try(() => [...top.values()].map((t) => lim(div(poly(new Map([[termKey(t.m), t]])), poly(bottom)), at, side, new Work(w.lang), depth + 2)));
      if (each?.every((l) => l.k === 'num')) return { k: 'num', el: each.reduce((s, l) => add(s, (l as { el: El }).el), ZERO) };
    }
    const [dn, dd] = [diff(poly(top)), diff(poly(bottom))];
    if (isZero(dd)) throw new Cannot('limit');
    const next = div(dn, dd);
    const x = `x \\to ${toTex(at, side)}`;
    const said = `$\\lim_{${x}} ${tex(f)}$ ${nz ? '$\\left(\\frac{0}{0}\\right)$' : '$\\left(\\frac{\\infty}{\\infty}\\right)$'} $\\overset{\\text{DLH}}{=} \\lim_{${x}} ${tex(next)}$`;
    const l = lim(next, at, side, w, depth + 1);
    if (depth < 3) w.notes.unshift(said);
    return l;
  }
  if (dz) return { k: 'inf', s: (signNear(poly(bottom), at, side) * (n.k === 'inf' ? n.s : Math.sign(limNum(n)))) as 1 | -1 };
  if (d.k === 'inf') return n.k === 'num' ? { k: 'num', el: ZERO } : n;
  if (n.k === 'inf') return { k: 'inf', s: (n.s * Math.sign(limNum(d))) as 1 | -1 };
  return { k: 'num', el: div(n.el, d.el) };
}
export const toTex = (at: El | number, side: 1 | -1 | 0) => (typeof at === 'number' ? (at > 0 ? '+\\infty' : '-\\infty') : `${tex(at)}${side ? `^{${side > 0 ? '+' : '-'}}` : ''}`);

/** x = ±1/y with y → 0⁺, where √(1 + 1/y²) is √(y²+1)/y without absolute values. */
function turned(f: El, s: 1 | -1): El | null {
  const y = X();
  const inv = div(num(s), y);
  const of = (e: El): El => {
    const side = (p: Poly) => {
      let sum = ZERO;
      for (const t of p.values()) {
        let v = num(t.c);
        for (const [id, k] of t.m) {
          const a = atomOf(id);
          const g = a.kind === 'x' ? inv : !a.x ? atomEl(id) : a.kind === 'sqrt' ? rootFlip(of(a.u!)) : a.kind === 'exp' ? null : a.kind === 'ln' ? ln(of(a.u!)) : null;
          if (a.kind === 'exp' && a.x) v = mul(v, exp(mul(num(k), of(a.u!))));
          else if (!g) throw new Cannot('limit');
          else v = mul(v, a.kind === 'exp' ? atomEl(id, k) : pow(g, Number(k.n)));
        }
        sum = add(sum, v);
      }
      return sum;
    };
    return div(side(e.num), side(e.den));
  };
  const rootFlip = (u: El): El => {
    // u = n/d with d a power of y: y > 0 comes out of the root.
    const ds = [...u.den.values()];
    if (ds.length !== 1) return sqrt(u);
    const k = Number(ds[0].m.find(([id]) => id === 'x')?.[1].n ?? 0n);
    const top = mul(poly(u.num), num(qInv(ds[0].c)));
    return k % 2 ? div(sqrt(mul(top, y)), pow(y, (k + 1) / 2)) : div(sqrt(top), pow(y, k / 2));
  };
  try { return of(f); } catch (e) { if (e instanceof Beyond || e instanceof Cannot) return null; throw e; }
}

function signNear(e: El, at: El | number, side: 1 | -1): number {
  const a = typeof at === 'number' ? 0 : valueOf(at, 0);
  const xs = typeof at === 'number' ? [50, 100, 200].map((k) => Math.sign(at) * k) : [1e-3, 1e-4, 1e-5].map((h) => a + side * h * Math.max(1, Math.abs(a)));
  const ss = xs.map((x) => Math.sign(valueOf(e, x)));
  if (!ss[0] || ss.some((s) => s !== ss[0])) throw new Cannot('limit');
  return ss[0];
}

function limAtom(id: string, at: El | number, side: 1 | -1, w: Work, depth: number): Any {
  const a = atomOf(id);
  if (!a.x) return { k: 'num', el: atomEl(id) };
  if (a.kind === 'x') return typeof at === 'number' ? { k: 'inf', s: at > 0 ? 1 : -1 } : { k: 'num', el: at };
  const u = lim(a.u!, at, side, w, depth + 1);
  if (a.kind === 'sin' || a.kind === 'cos') return u.k === 'num' ? { k: 'num', el: a.kind === 'sin' ? sin(u.el) : cos(u.el) } : { k: 'bounded' };
  if (u.k === 'bounded') throw new Cannot('limit');
  if (a.kind === 'exp') return u.k === 'num' ? { k: 'num', el: exp(u.el) } : u.s > 0 ? { k: 'inf', s: 1 } : { k: 'num', el: ZERO };
  if (u.k === 'inf') { if (u.s < 0) throw new Cannot('limit'); return u; }
  if (a.kind === 'ln') return isZero(u.el) ? { k: 'inf', s: -1 } : { k: 'num', el: ln(u.el) };
  return { k: 'num', el: sqrt(u.el) };
}

function limPoly(p: Poly, at: El | number, side: 1 | -1, w: Work, depth: number): Any {
  const terms = [...p.values()].map((t) => ({ e: poly(new Map([[termKey(t.m), t]])), t }));
  const ls = terms.map(({ t }) => limTerm(t.c, t.m, at, side, w, depth));
  if (ls.length === 1) return ls[0];
  const infs = ls.filter((l) => l.k === 'inf') as Array<{ k: 'inf'; s: 1 | -1 }>;
  if (ls.some((l) => l.k === 'bounded')) {
    if (!infs.length) return { k: 'bounded' };
    if (infs.every((l) => l.s === infs[0].s)) return infs[0];
    throw new Cannot('limit');
  }
  if (!infs.length) return { k: 'num', el: ls.reduce((s, l) => add(s, (l as { el: El }).el), ZERO) };
  if (infs.every((l) => l.s === infs[0].s)) return infs[0];
  // +∞ − ∞: the term that grows fastest decides.
  const big = terms.filter((_, i) => ls[i].k === 'inf');
  let lead = big[0];
  for (const t of big.slice(1)) { const r = lim(div(t.e, lead.e), at, side, w, depth + 1); if (r.k === 'inf') lead = t; }
  let s = ZERO;
  for (const t of terms) { const r = lim(div(t.e, lead.e), at, side, w, depth + 1); if (r.k !== 'num') throw new Cannot('limit'); s = add(s, r.el); }
  if (isZero(s)) {
    // Equal growth: multiply by the conjugate, √(x²+1) − x = 1/(√(x²+1) + x).
    const id = pAtoms(p).find((i) => atomOf(i).kind === 'sqrt' && atomOf(i).x);
    if (!id) {
      // ln A − ln B = ln(A/B).
      const logs = terms.filter(({ t }) => t.m.some(([a]) => atomOf(a).kind === 'ln' && atomOf(a).x));
      const plus = logs.filter(({ t }) => t.c.n > 0n), minus = logs.filter(({ t }) => t.c.n < 0n);
      if (plus.length !== 1 || minus.length !== 1 || [plus[0], minus[0]].some(({ t }) => t.m.length !== 1 || t.m[0][1].n !== 1n) || plus[0].t.c.n !== -minus[0].t.c.n || plus[0].t.c.d !== minus[0].t.c.d) throw new Cannot('limit');
      const joined = mul(num(plus[0].t.c), ln(div(atomOf(plus[0].t.m[0][0]).u!, atomOf(minus[0].t.m[0][0]).u!)));
      const rest = terms.filter((t) => !logs.includes(t)).reduce((s2, t) => add(s2, t.e), ZERO);
      w.say(`$${tex(poly(p))} = ${tex(add(rest, joined))}$`, `$${tex(poly(p))} = ${tex(add(rest, joined))}$`);
      return lim(add(rest, joined), at, side, w, depth + 1);
    }
    const cs = byAtom(p, id), A = poly(cs.get(0) ?? new Map()), B = poly(cs.get(1) ?? new Map());
    const other = sub(mul(B, atomEl(id)), A);
    return lim(div(sub(mul(mul(B, B), atomOf(id).u!), mul(A, A)), other), at, side, w, depth + 1);
  }
  const l = ls[terms.indexOf(lead)] as { k: 'inf'; s: 1 | -1 };
  const rel = Math.sign(valueOf(s, 0));
  return { k: 'inf', s: (l.s * rel) as 1 | -1 };
}
const termKey = (m: Array<[string, Q]>) => m.map(([id, e]) => `${id}^${e.n}/${e.d}`).join('·');

function limTerm(c: Q, m: Array<[string, Q]>, at: El | number, side: 1 | -1, w: Work, depth: number): Any {
  let value: El = num(c), s = 1, inf = false, bounded = false;
  const zero: El[] = [], big: El[] = [];
  for (const [id, k] of m) {
    const l = limAtom(id, at, side, w, depth);
    const e = atomEl(id, k);
    if (l.k === 'bounded') { bounded = true; continue; }
    if (l.k === 'inf') { inf = true; big.push(e); if (l.s < 0 && k.n % 2n) s = -s; continue; }
    if (isZero(l.el)) { zero.push(e); continue; }
    value = mul(value, atomOf(id).kind === 'exp' ? (k.n === k.d ? l.el : exp(mul(num(k), ln(l.el)))) : pow(l.el, Number(k.n)));
  }
  if (inf && zero.length) {
    if (bounded) throw new Cannot('limit');
    const N = big.reduce(mul), Z = zero.reduce(mul);
    // x·ln(1 + 1/x): the logarithm that goes to 0 stays on top.
    const l = zero.some((e) => pAtoms(e.num).some((id) => ['ln', 'sin'].includes(atomOf(id).kind))) ? limRatio(Z, div(ONE, N), at, side, w, depth) : limRatio(N, div(ONE, Z), at, side, w, depth);
    if (l.k === 'num') return { k: 'num', el: mul(value, l.el) };
    return { k: 'inf', s: (l.s * Math.sign(valueOf(value, 0))) as 1 | -1 };
  }
  if (bounded) { if (zero.length) return { k: 'num', el: ZERO }; if (inf) throw new Cannot('limit'); return { k: 'bounded' }; }
  if (inf) return { k: 'inf', s: (s * Math.sign(valueOf(value, 0))) as 1 | -1 };
  return { k: 'num', el: zero.length ? ZERO : value };
}
/** N/D of the form ∞/∞ that must stay a fraction: x·ln x = ln x / (1/x). */
function limRatio(N: El, D: El, at: El | number, side: 1 | -1, w: Work, depth: number): Lim {
  const next = div(diff(N), diff(D));
  const x = `x \\to ${toTex(at, side)}`;
  const l = lim(next, at, side, w, depth + 1);
  if (l.k === 'bounded') throw new Cannot('limit');
  if (depth < 3) w.notes.unshift(`$\\lim_{${x}} ${tex(mul(N, div(ONE, D)))} = \\lim_{${x}} \\frac{${tex(N)}}{${tex(D)}} \\overset{\\text{DLH}}{=} \\lim_{${x}} ${tex(next)}$`);
  return l;
}

/* ---------- Intervals in print ---------- */

export const partTex = (p: Part): string => {
  if (p.a.in && p.b.in && close(p.a.v, p.b.v)) return `\\{${p.a.pt!.tex}\\}`;
  const l = p.a.pt ? p.a.pt.tex : '-\\infty', r = p.b.pt ? p.b.pt.tex : '+\\infty';
  return `${p.a.in ? '\\left[' : '\\left('}${l},\\ ${r}${p.b.in ? '\\right]' : '\\right)'}`;
};
export function partsTex(D: Part[]): string {
  if (!D.length) return '\\varnothing';
  if (D.length === 1 && D[0].a.v === -Infinity && D[0].b.v === Infinity) return '\\mathbb{R}';
  // ℝ without some points.
  if (D[0].a.v === -Infinity && D[D.length - 1].b.v === Infinity && D.every((d, i) => !i || (close(d.a.v, D[i - 1].b.v) && !d.a.in && !D[i - 1].b.in))) return `\\mathbb{R} \\setminus \\{${D.slice(1).map((d) => d.a.pt!.tex).join(',\\ ')}\\}`;
  return D.map(partTex).join(' \\cup ');
}
