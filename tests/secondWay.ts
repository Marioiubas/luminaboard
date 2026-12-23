/**
 * For the tests that solve a bank a second way: the question is read as a student reads it, apart from the
 * app's own reader, and each answer is compared with what the test worked out.
 */
import assert from 'node:assert/strict';
import type { ExamItem } from '../shared/exam/types';
import { Rand, type Key, type Maker } from '../server/exam/kit';

/* ---------- Reading a formula, apart from the app's own reader ---------- */

const FN: Record<string, (x: number) => number> = { sin: Math.sin, cos: Math.cos, tan: Math.tan, sqrt: Math.sqrt, cbrt: Math.cbrt, log: Math.log10, ln: Math.log, abs: Math.abs };
function plain(tex: string): string {
  let s = tex.replace(/\{,\}/g, '.').replace(/\\left|\\right|\\,|\\ /g, '').replace(/\\cdot/g, '*')
    .replace(/\\eta\\mu/g, ' sin ').replace(/\\sigma\\upsilon\\nu/g, ' cos ').replace(/\\varepsilon\\varphi/g, ' tan ').replace(/\\log/g, ' log ').replace(/\\ln/g, ' ln ')
    .replace(/\\pi/g, ' π ').replace(/\\lambda/g, 'λ').replace(/\\nu/g, 'ν').replace(/\\omega/g, 'ω').replace(/\\alpha/g, 'α').replace(/\\beta/g, 'β').replace(/(\d+)\^\\circ/g, '($1*π/180)');
  for (let old = ''; old !== s;) {
    old = s;
    s = s.replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, '(($1)/($2))').replace(/\\sqrt\[3\]\{([^{}]*)\}/g, ' cbrt ($1)').replace(/\\sqrt\{([^{}]*)\}/g, ' sqrt ($1)').replace(/\^\{([^{}]*)\}/g, '^($1)');
  }
  return s.replace(/\|([^|]*)\|/g, ' abs ($1)');
}
export type Vars = Record<string, number>;
type Node = (v: Vars) => number;
const LETTER = /^[a-dg-zα-ωθ]$/;
const known = new Map<string, Node>();
/** Read once, then worked out for as many numbers as a scan needs. */
function compile(tex: string): Node {
  const ts = plain(tex).match(/\d+(?:\.\d+)?|sin|cos|tan|sqrt|cbrt|log|ln|abs|[^\s]/g) ?? [];
  let i = 0;
  const atom = (): Node => {
    const t = ts[i++];
    if (t === '(') { const v = sum(); assert.equal(ts[i++], ')', tex); return v; }
    if (t in FN) {
      const e: Node = ts[i] === '^' ? (i++, atom()) : () => 1;
      let x: Node;
      if (ts[i] === '(') x = atom();
      else { x = power(); while (i < ts.length && (/^[\dπ]/.test(ts[i]) || LETTER.test(ts[i]))) { const l = x, r = power(); x = (v) => l(v) * r(v); } }
      const f = FN[t];
      return (v) => f(x(v)) ** e(v);
    }
    if (/^\d/.test(t)) { const k = Number(t); return () => k; }
    if (t === 'e') return () => Math.E;
    if (t === 'π') return () => Math.PI;
    if (LETTER.test(t)) return (v) => { if (!(t in v)) throw new Error(`no value for ${t} in ${tex}`); return v[t]; };
    throw new Error(`«${t}» in ${tex}`);
  };
  const power = (): Node => { const b = atom(); if (ts[i] !== '^') return b; i++; const e = unary(); return (v) => b(v) ** e(v); };
  const unary = (): Node => { if (ts[i] !== '-') return power(); i++; const u = unary(); return (v) => -u(v); };
  const term = (): Node => {
    let l = unary();
    for (;;) {
      const t = ts[i], a = l;
      if (t === '/') { i++; const r = unary(); l = (v) => a(v) / r(v); } else if (t === '*') { i++; const r = unary(); l = (v) => a(v) * r(v); } else if (t !== undefined && !/^[-+)]$/.test(t)) { const r = power(); l = (v) => a(v) * r(v); } else return l;
    }
  };
  const sum = (): Node => { let l = term(); while (ts[i] === '+' || ts[i] === '-') { const s = ts[i++] === '+' ? 1 : -1, a = l, r = term(); l = (v) => a(v) + s * r(v); } return l; };
  const f = sum();
  assert.equal(i, ts.length, `not read to its end: ${tex}`);
  return f;
}
export function ev(tex: string, vars: Vars = {}): number {
  let f = known.get(tex);
  if (!f) known.set(tex, f = compile(tex));
  return f(vars);
}

/* ---------- Solving again ---------- */

export type F = (x: number) => number;
export const math = (s: string) => [...s.matchAll(/\$([^$]+)\$/g)].map((m) => m[1]);
/** Every number of a text; « - 3» is −3. */
export const nums = (s: string) => (s.replace(/\{,\}/g, '.').replace(/ - (?=\d)/g, ' -').replace(/\^\\circ/g, '').match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
/** The right side of `f(x) = …` in a text. */
export const def = (s: string, name: string) => { const m = math(s).find((x) => x.startsWith(`${name} = `)); assert.ok(m, `${name} in ${s}`); return m!.slice(name.length + 3); };
export const near = (got: number, want: number, why: string) => assert.ok(Math.abs(got - want) <= 1e-6 * Math.max(1, Math.abs(want)), `${why}: ours ${got}, checked ${want}`);
export function scan(g: F, a = -30, b = 30, n = 6000): number[] {
  const out: number[] = [], h = (b - a) / n;
  for (let i = 0; i < n; i++) {
    let lo = a + i * h + 1.37e-6, hi = lo + h;
    const u = g(lo), v = g(hi);
    if (!Number.isFinite(u) || !Number.isFinite(v) || u * v >= 0) continue;
    for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if (g(m) * u > 0) lo = m; else hi = m; }
    if (Math.abs(g((lo + hi) / 2)) < 1) out.push((lo + hi) / 2);
  }
  return out;
}
interface Q { why: string; stem: string; ask: string[]; key: Key[]; item: Array<Omit<ExamItem, 'id'>> }
export class Checker {
  constructor(readonly q: Q) {}
  readonly done = new Set<number>();
  private k(i: number) { this.done.add(i); return this.q.key[i]; }
  why(i: number) { return `${this.q.why} [${i}] ${this.q.stem} — ${this.q.ask[i]}`; }
  num(i: number, want: number) { const k = this.k(i); assert.equal(k.k, 'number'); near((k as { v: number }).v, want, this.why(i)); }
  list(i: number, want: number[]) { const k = this.k(i) as { k: string; v: number[] }; assert.equal(k.k, 'numbers'); assert.equal(k.v.length, want.length, `${this.why(i)}: ${k.v} / ${want}`); k.v.forEach((v, j) => near(v, want[j], this.why(i))); }
  formula(i: number, letter: string, want: F, at: number[] = [0.3, 1.7, 2.9, 5.2]) { const k = this.k(i) as { k: string; src: string }; assert.equal(k.k, 'formula'); for (const x of at) near(ev(k.src, { [letter]: x }), want(x), this.why(i)); }
  /** Tries numbers: in our set exactly when the condition holds. */
  set(i: number, holds: (x: number) => boolean, from = -30, to = 30) {
    const k = this.k(i) as { k: string; v: Array<[number, number, boolean, boolean]> };
    assert.equal(k.k, 'set');
    const inside = (x: number) => k.v.some(([a, b, c, d]) => (x > a || (c && x === a)) && (x < b || (d && x === b)));
    const tries = [...Array.from({ length: 601 }, (_, j) => from + ((to - from) * j) / 600), ...k.v.flatMap(([a, b]) => [a, b, a + 1e-4, a - 1e-4, b + 1e-4, b - 1e-4])].filter((x) => Number.isFinite(x));
    // Written π, √2 or ln 2 an end is not exact; there only its two sides are tried.
    for (const x of tries) if (Math.abs(x * 12 - Math.round(x * 12)) < 1e-9 || !k.v.flat().includes(x)) assert.equal(inside(x), holds(x), `${this.why(i)} at ${x}`);
  }
  choice(i: number, right: (option: string) => boolean) {
    const k = this.k(i) as { k: string; right: number };
    assert.equal(k.k, 'choice');
    this.q.item[i].options!.forEach((o, j) => assert.equal(right(o), j === k.right, `${this.why(i)}: ${o}`));
  }
}
/** Sides of an equation or inequality. */
export const sides = (tex: string, vars: string, sign: RegExp = /=/): [F, F] => { const p = tex.split(sign); assert.equal(p.length, 2, tex); return [0, 1].map((j) => (x: number) => ev(p[j], { [vars]: x })) as [F, F]; };
export const gap = (tex: string, letter = 'x', sign?: RegExp): F => { const [l, r] = sides(tex, letter, sign); return (x) => l(x) - r(x); };
export const between = (f: F, a: number, b: number, n = 4000) => Array.from({ length: n + 1 }, (_, i) => f(a + ((b - a) * i) / n));
export const T2 = 2 * Math.PI;

/** Every exercise of parts 2 to 4, with 25 different sets of numbers. */
export function solveAgain(bank: Record<string, Maker[]>, checks: Record<string, (c: Checker) => void>) {
  for (const m of [...bank['2'], ...bank['3'], ...bank['4']]) {
    const check = checks[m.id];
    assert.ok(check, `${m.id} has no second solution`);
    for (let seed = 1; seed <= 25; seed++) {
      const made = m.make(new Rand(seed * 37)), c = new Checker({ why: `${m.id} ${seed}`, stem: made.stem ?? '', ask: made.items.map((i) => i.item.ask), key: made.items.map((i) => i.key), item: made.items.map((i) => i.item) });
      try { check(c); } catch (e) { throw e instanceof assert.AssertionError ? e : new Error(`${m.id} ${seed}: ${(e as Error).message}\n${c.q.stem}\n${c.q.ask.join('\n')}`, { cause: e }); }
      assert.equal(c.done.size, made.items.length, `${m.id}: not every item was checked`);
    }
  }
}
