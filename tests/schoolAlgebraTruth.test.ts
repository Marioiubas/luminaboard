/**
 * Are the answers of the two in-school algebra banks true? As in examTruth.test.ts, the question is read as a
 * student reads it and solved again another way: the formula on the page is evaluated here, roots are found by
 * a scan, inequalities by trying numbers, sums by adding.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ExamItem } from '../shared/exam/types';
import { Rand, type Key, type Maker } from '../server/exam/kit';
import { ALGEBRA_A } from '../server/exam/school/algebraA';
import { ALGEBRA_B } from '../server/exam/school/algebraB';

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
type Vars = Record<string, number>;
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
function ev(tex: string, vars: Vars = {}): number {
  let f = known.get(tex);
  if (!f) known.set(tex, f = compile(tex));
  return f(vars);
}

/* ---------- Solving again ---------- */

type F = (x: number) => number;
const math = (s: string) => [...s.matchAll(/\$([^$]+)\$/g)].map((m) => m[1]);
/** Every number of a text; « - 3» is −3. */
const nums = (s: string) => (s.replace(/\{,\}/g, '.').replace(/ - (?=\d)/g, ' -').replace(/\^\\circ/g, '').match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
/** The right side of `f(x) = …` in a text. */
const def = (s: string, name: string) => { const m = math(s).find((x) => x.startsWith(`${name} = `)); assert.ok(m, `${name} in ${s}`); return m!.slice(name.length + 3); };
const near = (got: number, want: number, why: string) => assert.ok(Math.abs(got - want) <= 1e-6 * Math.max(1, Math.abs(want)), `${why}: ours ${got}, checked ${want}`);
function scan(g: F, a = -30, b = 30, n = 6000): number[] {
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
class Checker {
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
const sides = (tex: string, vars: string, sign: RegExp = /=/): [F, F] => { const p = tex.split(sign); assert.equal(p.length, 2, tex); return [0, 1].map((j) => (x: number) => ev(p[j], { [vars]: x })) as [F, F]; };
const gap = (tex: string, letter = 'x', sign?: RegExp): F => { const [l, r] = sides(tex, letter, sign); return (x) => l(x) - r(x); };
const between = (f: F, a: number, b: number, n = 4000) => Array.from({ length: n + 1 }, (_, i) => f(a + ((b - a) * i) / n));
const T2 = 2 * Math.PI;

const CHECKS: Record<string, (c: Checker) => void> = {
  /* ----- Α΄ ----- */
  'algA-2-sets': (c) => {
    const m = /\\dots, (\d+)\\}/.exec(c.q.stem)!, k = Number(/πολλαπλάσιο του } (\d+)/.exec(c.q.stem)![1]), [, lo, hi] = /(\d+) < x < (\d+)/.exec(c.q.stem)!.map(Number);
    const all = Array.from({ length: Number(m[1]) }, (_, i) => i + 1), A = (x: number) => x % k === 0, B = (x: number) => x > lo && x < hi;
    c.list(0, all.filter(A)); c.list(1, all.filter((x) => A(x) && B(x))); c.list(2, all.filter((x) => A(x) || B(x))); c.list(3, all.filter((x) => !A(x) && !B(x))); c.num(4, all.filter((x) => A(x) && !B(x)).length);
  },
  'algA-2-identities': (c) => {
    const [s, p] = nums(c.q.stem), a = (s + Math.sqrt(s * s - 4 * p)) / 2, b = s - a;
    [a * a + b * b, (a - b) ** 2, a ** 3 + b ** 3, 1 / a + 1 / b].forEach((v, i) => c.num(i, v));
  },
  'algA-2-order': (c) => {
    const [a, b, p, q] = nums(c.q.stem);
    ([(x, y) => x + y, (x, y) => x - y, (x) => 2 * x - 3, (x, y) => x * y] as Array<(x: number, y: number) => number>).forEach((f, i) => {
      const at = [a, b].flatMap((x) => [p, q].map((y) => f(x, y)));
      c.set(i, (v) => v > Math.min(...at) && v < Math.max(...at));
    });
  },
  'algA-2-abs': (c) => {
    const A = def(c.q.stem, 'A'), f: F = (x) => ev(A, { x }), [a, b] = nums(c.q.ask[0]);
    c.num(0, f((a + b) / 2)); near(f(a + 0.1), f(b - 0.1), 'constant');
    c.formula(1, 'x', f, [b + 1, b + 2.5, b + 7]);
    const g = gap(math(c.q.ask[2])[0]), r = scan(g);
    assert.equal(r.length, 2); c.num(2, r[0]); c.num(3, r[1]);
    const [p, d] = nums(c.q.ask[4]); c.set(4, (x) => Math.abs(x - p) <= d);
  },
  'algA-2-roots': (c) => {
    const e = math(c.q.ask[0]); c.num(0, ev(e[0]) / Math.sqrt(nums(e[1])[0]));
    c.num(1, ev(math(c.q.ask[1])[0]));
    const [p, q] = [...c.q.ask[2].matchAll(/sqrt\[(\d)\]/g)].map((m) => Number(m[1])); c.num(2, Math.log(7 ** (1 / p) * 7 ** (1 / q)) / Math.log(7));
    c.num(3, ev(math(c.q.ask[3])[0]));
  },
  'algA-2-parameter': (c) => {
    const [l, r] = math(c.q.stem)[0].split(' = '), A: F = (v) => ev(l.replace('x', ''), { λ: v }), B: F = (v) => ev(r, { λ: v }), v0 = nums(c.q.ask[0])[0];
    c.num(0, B(v0) / A(v0));
    const zero = scan(A); assert.equal(zero.length, 2);
    c.num(1, zero.find((v) => Math.abs(B(v)) > 0.1)!); c.num(2, zero.find((v) => Math.abs(B(v)) < 1e-6)!);
    c.formula(3, 'λ', (v) => B(v) / A(v), [0.37, 1.9, 7.1]);
  },
  'algA-2-powers': (c) => { [0, 1, 2].forEach((i) => { const r = scan(gap(math(c.q.ask[i])[0])); if (i === 1) c.list(i, r); else { assert.equal(r.length, 1); c.num(i, r[0]); } }); c.list(3, scan(gap(math(c.q.ask[3])[0]))); },
  'algA-2-vieta': (c) => {
    const g = gap(math(c.q.stem)[0]), r = scan(g), k = nums(c.q.ask[4]).find((v) => v === 2 || v === 3)!; assert.equal(r.length, 2);
    c.num(0, (r[1] - r[0]) ** 2); c.num(1, r[0]); c.num(2, r[1]); c.num(3, r[0] ** 2 * r[1] + r[0] * r[1] ** 2);
    const m = Number(/αριθμούς \$(\d)x_1/.exec(c.q.ask[4])![1]); assert.ok(k); c.formula(4, 'x', (x) => (x - m * r[0]) * (x - m * r[1]));
  },
  'algA-2-inequalities': (c) => {
    const [one, two] = math(c.q.stem), g = gap(one, 'x', />/), h = gap(two, 'x', /\\le/);
    c.set(0, (x) => g(x) > 1e-9); c.list(1, scan(h)); c.set(2, (x) => h(x) <= 1e-9); c.set(3, (x) => g(x) > 1e-9 && h(x) <= 1e-9);
  },
  'algA-2-sequence': (c) => {
    const f = def(c.q.stem, T`\alpha_{\nu}`), a: F = (v) => ev(f, { ν: v });
    c.list(0, [1, 2, 3].map(a));
    const want = nums(c.q.ask[1])[0]; c.num(1, Array.from({ length: 60 }, (_, i) => i + 1).find((i) => a(i) === want)!);
    const first = nums(/\\beta_1 = (\d+)/.exec(c.q.stem)![1])[0], minus = Number(/2\\beta_{\\nu} - (\d+)/.exec(c.q.stem)![1]), seq = [first]; for (let i = 0; i < 3; i++) seq.push(2 * seq[i] - minus);
    c.list(2, seq.slice(1)); c.num(3, a(10) - a(9));
  },
  'algA-2-arithmetic': (c) => {
    const [i, p, j, q] = nums(c.q.stem.replace(/[{}]/g, ' ')), w = (q - p) / (j - i), t: F = (v) => p + (v - i) * w;
    c.num(0, w); c.num(1, t(1)); c.formula(2, 'ν', t); const want = nums(c.q.ask[3])[0]; c.num(3, Array.from({ length: 200 }, (_, v) => v + 1).find((v) => Math.abs(t(v) - want) < 1e-9)!);
    c.num(4, Array.from({ length: 20 }, (_, v) => t(v + 1)).reduce((s, x) => s + x, 0));
  },
  'algA-2-geometric': (c) => {
    const [i, p, j, q] = nums(c.q.stem.replace(/[{}]/g, ' ')), l = Math.cbrt(q / p), t: F = (v) => p * l ** (v - i); assert.equal(j - i, 3);
    c.num(0, l); c.num(1, t(1)); const want = nums(c.q.ask[2])[0]; c.num(2, Array.from({ length: 20 }, (_, v) => v + 1).find((v) => Math.abs(t(v) - want) < 1e-6)!);
    c.num(3, [1, 2, 3, 4, 5, 6].map(t).reduce((s, x) => s + x, 0));
  },
  'algA-2-domain': (c) => {
    const f = def(c.q.stem, 'f(x)'), g: F = (x) => ev(f, { x }), bad = nums(f).at(-1)!;
    c.set(0, (x) => Number.isFinite(g(x)) && Math.abs(x + bad) > 1e-9); c.formula(1, 'x', g, [0.31, 9.7, -8.1]); c.num(2, g(nums(c.q.ask[2])[0]));
    c.num(3, scan((x) => g(x) - 10)[0]);
  },
  'algA-2-points': (c) => {
    const [a, b, p, q] = nums(c.q.stem); c.num(0, Math.hypot(p - a, q - b)); c.num(1, -b); c.num(2, Math.hypot(0, b + b)); c.num(3, scan((k) => a * a + k - b)[0]);
  },
  'algA-2-line': (c) => {
    const [a, b, p, q] = nums(c.q.stem), y: F = (x) => b + ((q - b) * (x - a)) / (p - a), x0 = scan(y)[0];
    c.num(0, y(1) - y(0)); c.formula(1, 'x', y); c.num(2, x0); c.num(3, Math.abs(x0 * y(0)) / 2);
  },
  'algA-3-family': (c) => {
    const p = math(c.q.stem)[0].replace(' = 0', ''), root = (l: number) => scan((x) => ev(p, { x, λ: l }), -20.03, 20, 401);
    c.num(0, (root(1.3)[1] - root(1.3)[0]) ** 2); c.formula(1, 'λ', (l) => root(l)[1]);
    const N = nums(c.q.ask[2]).at(-1)!; c.list(2, scan((l) => { const r = root(l); return r[0] ** 2 + r[1] ** 2 - N; }, -8, 8, 90));
    c.set(3, (l) => ev(p, { x: 0, λ: l }) < -1e-9);
  },
  'algA-3-always': (c) => {
    const f = def(c.q.stem, 'f(x)'), y = (x: number, l: number) => ev(f, { x, λ: l });
    const A = (l: number) => (y(1, l) + y(-1, l)) / 2 - y(0, l), B = (l: number) => (y(1, l) - y(-1, l)) / 2, D = (l: number) => B(l) ** 2 - 4 * A(l) * y(0, l);
    c.formula(0, 'λ', D); c.list(1, scan(D)); c.set(2, (l) => Math.min(...between((x) => y(x, l), -15, 15, 300), y(-B(l) / (2 * A(l)), l)) > 1e-9);
    const l = nums(c.q.ask[3])[0], r = scan((x) => y(x, l)); c.num(3, 1 / r[0] + 1 / r[1]);
  },
  'algA-3-function': (c) => {
    const f = def(c.q.stem, 'f(x)'), g: F = (x) => ev(f, { x }), in2 = math(c.q.ask[0])[0];
    c.list(0, scan((x) => ev(in2, { x }))); c.set(1, (x) => ev(in2, { x }) >= -1e-9); const x0 = nums(c.q.ask[2])[0]; c.num(2, g(x0));
    const h = ev(math(c.q.ask[3])[2].replace('y = ', '')); near(h, g(x0), 'height'); c.list(3, scan((x) => ev(in2, { x }) - h * h));
  },
  'algA-3-mean': (c) => {
    const [d, e] = [...c.q.stem.matchAll(/x \+ (\d+)/g)].map((m) => Number(m[1])), m = /y\^2,\\ (\d+)y,\\ (\d+)/.exec(c.q.stem)!.map(Number);
    const r = scan((x) => (x + d) ** 2 - x * (x + e)); assert.equal(r.length, 1); c.num(0, r[0]); c.num(1, (r[0] + d) / r[0]);
    const y = scan((v) => v * v + m[2] - 2 * m[1] * v); c.list(2, y); c.num(3, m[1] * y[1] - y[1] ** 2);
  },
  'algA-3-distance': (c) => {
    const [l, r] = math(c.q.stem).at(-1)!.split(' < '), f: F = (x) => ev(l, { x }), k = Number(r), A = /A = (.+?)\$/.exec(c.q.ask[1])![1], mid = scan((x) => x + (f(0) === 0 ? 0 : f(1) - f(0) > 0 ? f(0) : -f(0)))[0];
    c.set(0, (x) => f(x) < k - 1e-9); c.num(1, ev(A, { x: mid + 0.3 })); near(ev(A, { x: mid + 0.3 }), ev(A, { x: mid - 0.7 }), 'constant');
    c.formula(2, 'x', (x) => (x - mid) ** 2 - k * k); c.list(3, [mid - (k - 1), mid + (k - 1)]);
  },
  'algA-3-surds': (c) => {
    const [a, b] = math(c.q.stem).map((x) => ev(x.split(' = ')[1])); [a * b, a * a + b * b, a ** 3 - b ** 3, 1 / a + 1 / b].forEach((v, i) => c.num(i, v));
  },
  'algA-3-chord': (c) => {
    const f = def(c.q.stem, 'f(x)'), g: F = (x) => ev(f, { x }), [p, q] = nums(c.q.stem.split('τετμημένες')[1]), line: F = (x) => g(p) + ((g(q) - g(p)) * (x - p)) / (q - p);
    c.formula(0, 'x', line); c.num(1, Math.hypot(q - p, g(q) - g(p))); c.set(2, (x) => g(x) < line(x) - 1e-9); const h = nums(c.q.ask[3])[0] ?? 0; c.list(3, scan((x) => g(x) - h));
  },
  'algA-4-seats': (c) => {
    const [rows, a, w] = nums(c.q.stem), t: F = (v) => { let s = a; for (let i = 1; i < v; i++) s += w; return s; }, total = (v: number) => Array.from({ length: v }, (_, i) => t(i + 1)).reduce((s, x) => s + x, 0), all = Array.from({ length: rows }, (_, i) => i + 1);
    c.formula(0, 'ν', t, [1, 2, 7]); c.num(1, total(rows)); const line = nums(c.q.ask[2])[0]; c.num(2, all.find((v) => t(v) > line)!); const sold = nums(c.q.ask[3])[0]; c.num(3, all.find((v) => total(v) === sold)!);
  },
  'algA-4-fence': (c) => {
    const wire = nums(c.q.stem)[0], E: F = (x) => x * ((wire - 2 * x) / 2); c.formula(0, 'x', E); c.set(1, (x) => x > 0 && wire - 2 * x > 1e-9);
    const area = nums(c.q.ask[2])[0]; c.set(2, (x) => E(x) >= area - 1e-9); const best = Math.max(...between(E, 0, wire / 2, 2 * wire)); c.num(3, best); const said = /E\(x\) = (.+?)\$/.exec(c.q.ask[3])![1]; near(ev(said, { x: 3.3 }), E(3.3), 'the form given');
  },
  'algA-4-offers': (c) => {
    const [a, p, b, q] = nums(c.q.stem), A: F = (x) => a + p * x, B: F = (x) => b + q * x; c.formula(0, 'x', A); c.num(1, B(nums(c.q.ask[1])[0])); c.num(2, scan((x) => A(x) - B(x), 0, 400)[0]); c.set(3, (x) => B(x) < A(x) - 1e-9, 0, 400);
  },
  'algA-4-ball': (c) => {
    const top = nums(c.q.stem)[0], h: F = (v) => { let x = top; for (let i = 0; i < v; i++) x /= 2; return x; }; c.num(0, h(3)); c.formula(1, 'ν', h, [1, 2, 5]); const want = nums(c.q.ask[2])[0]; c.num(2, [1, 2, 3, 4, 5, 6, 7].find((v) => h(v) === want)!);
    const hits = nums(c.q.ask[3])[0]; let path = top; for (let v = 1; v < hits; v++) path += 2 * h(v); c.num(3, path);
  },
  'algA-4-pool': (c) => {
    const [a, b] = nums(c.q.stem), E: F = (x) => (a + 2 * x) * (b + 2 * x) - a * b; c.formula(0, 'x', E); c.num(1, E(0.5)); const v = nums(c.q.ask[2])[0]; c.num(2, scan((x) => E(x) - v, 0, 30)[0]); assert.equal(nums(c.q.ask[3])[0], v); c.set(3, (x) => x > 0 && E(x) <= v + 1e-9);
  },
  'algA-4-price': (c) => {
    const [n0, p, , k] = nums(c.q.stem), E: F = (x) => (p - x) * (n0 + k * x); c.formula(0, 'x', E); c.num(1, scan((x) => E(x) - E(0), 0.01, p)[0]); c.set(2, (x) => x >= 0 && x < p && E(x) > E(0) + 1e-9); c.num(3, Math.max(...between(E, 0, p, 2 * p))); near(ev(/E\(x\) = (.+?)\$/.exec(c.q.ask[3])![1], { x: 1.3 }), E(1.3), 'the form given');
  },
  'algA-4-wages': (c) => {
    const [weeks, a, w, b] = nums(c.q.stem), A = [a], B = [b]; for (let i = 1; i < weeks; i++) { A.push(A[i - 1] + w); B.push(2 * B[i - 1]); }
    const add = (x: number[]) => x.reduce((s, v) => s + v, 0); c.num(0, A[9]); c.num(1, add(A)); c.num(2, add(B)); c.num(3, A.findIndex((v, i) => B[i] > v) + 1);
  },
  /* ----- Β΄ ----- */
  'algB-2-system': (c) => {
    const eq = (s: string) => /begin\{cases\} (.+?) \\\\ (.+?) \\end/.exec(s)!.slice(1), lin = (e: string, v: Record<string, number> = {}) => { const [l, r] = e.split(' = '), f = (x: number, y: number) => ev(l, { x, y, ...v }); return [f(1, 0), f(0, 1), ev(r)]; };
    const [[a, b, p], [d, e, q]] = eq(c.q.stem).map((s) => lin(s)), D = a * e - b * d, x = (p * e - b * q) / D, y = (a * q - p * d) / D; c.num(0, x); c.num(1, y);
    c.num(2, ev(/ευθεία \$(.+?) = /.exec(c.q.ask[2])![1], { x, y }));
    const [one, two] = eq(c.q.ask[3]), u = lin(one), zero = scan((l) => { const w = lin(two, { λ: l }); return u[0] * w[1] - u[1] * w[0]; }, -30, 30, 500); assert.equal(zero.length, 1); c.num(3, zero[0]); assert.notEqual(u[2] * lin(two, { λ: 0 })[0], lin(two, { λ: 0 })[2] * u[0]);
  },
  'algB-2-monotone': (c) => {
    const f = def(c.q.stem, 'f(x)'), g = def(c.q.stem, 'g(x)'), G: F = (x) => ev(g, { x }); c.num(0, Math.min(...between((x) => ev(f, { x }), -10, 10, 200)));
    assert.ok([1, 2.3].every((x) => Math.abs(G(-x) + G(x)) < 1e-9)); c.choice(1, (o) => o === 'Είναι περιττή.');
    c.num(2, [...c.q.ask[2].matchAll(/g\((-?\d+)\)/g)].reduce((s, m) => s + G(Number(m[1])), 0));
    const [, l, r] = /g\((.+?)\) < g\((.+?)\)/.exec(c.q.ask[3])!; c.set(3, (x) => G(ev(l, { x })) < G(ev(r, { x })) - 1e-9);
  },
  'algB-2-shift': (c) => {
    const m = [...c.q.stem.matchAll(/κατά (\d+) μονάδ\S+ προς τα (\S+?)[ .]/g)].map((x) => [Number(x[1]), x[2]] as const), h = m[0][1] === 'δεξιά' ? m[0][0] : -m[0][0], v = m[1][1] === 'πάνω' ? m[1][0] : -m[1][0], f: F = (x) => 2 * (x - h) ** 2 + v;
    c.formula(0, 'x', f); c.num(1, Math.min(...between(f, -10, 10, 200))); c.num(2, h); c.num(3, f(nums(c.q.ask[3])[0]));
  },
  'algB-2-angles': (c) => {
    const [, p, q] = nums(c.q.stem.replace('AB\\Gamma', '')), B = Math.atan2(p, q); c.num(0, Math.sin(B)); c.num(1, Math.tan(Math.PI / 2 - B)); c.num(2, (nums(c.q.ask[2])[0] * Math.PI) / 180); c.num(3, ev(math(c.q.ask[3])[0]));
  },
  'algB-2-identity': (c) => {
    const s = ev(/\\eta\\mu\\omega = (.+?)\$/.exec(c.q.stem)![1]), [lo, hi] = [...c.q.stem.matchAll(/(\d+)\^\\circ/g)].map((m) => (Number(m[1]) * Math.PI) / 180), w = scan((x) => Math.sin(x) - s, lo, hi); assert.equal(w.length, 1);
    [Math.cos(w[0]), Math.tan(w[0]), 1 / Math.tan(w[0]), (Math.sin(w[0]) + Math.cos(w[0])) ** 2 - 1].forEach((v, i) => c.num(i, v));
  },
  'algB-2-reduce': (c) => {
    c.num(0, ev(math(c.q.ask[0])[0])); c.num(1, ev(math(c.q.ask[1])[0])); c.num(2, Math.sin(Math.PI - 0.7) ** 2 + Math.sin(Math.PI / 2 - 0.7) ** 2);
    const e = math(c.q.ask[3])[0]; c.choice(3, (o) => [0.4, 1.9].every((x) => Math.abs(ev(math(o)[0], { x }) - ev(e, { x })) < 1e-9));
  },
  'algB-2-wave': (c) => {
    const f = def(c.q.stem, 'f(x)'), g = def(c.q.stem, 'g(x)').replace(', με', ''), F1: F = (x) => ev(f, { x }), G: F = (x) => ev(g, { x }); c.num(0, Math.max(...between(F1, 0, T2, 2400)));
    const zeros = scan(F1, 0.01, 7, 4000); c.num(1, zeros[1]); c.num(2, Math.min(...between(G, 0, T2, 2400)));
    c.choice(3, (o) => { const [a, b] = math(o)[0].replace(/^\\left/, '').replace(/^\[|\\right\]$|\]$/g, '').split(', ').map((x) => ev(x)); const v = between(G, a, b, 200); return v.every((y, i) => !i || y < v[i - 1]); });
  },
  'algB-2-equation': (c) => {
    [[0, 1], [2, 3]].forEach(([i, j]) => { const r = scan(gap(math(c.q.ask[i])[0]), -1e-4, T2 - 1e-4); assert.equal(r.length, 2); c.num(i, r[0]); c.num(j, r[1]); });
    const t = ev(math(c.q.ask[4])[0].split(' = ')[1]); c.choice(4, (o) => { const m = math(o)[0], all = [0, 1, 2, 3].flatMap((k) => (m.includes('\\pm') ? ['+', '-'] : ['']).map((s) => ev(m.replace('x = ', '').replace(T`\kappa`, `(${k})`).replace('\\pm', s)))); const want = scan((x) => Math.sin(x) - t * Math.cos(x), -0.01, 9.5); return all.every((x) => Math.abs(Math.tan(x) - t) < 1e-9) && want.every((x) => all.some((y) => Math.abs(x - y) < 1e-6)); });
  },
  'algB-2-polynomial': (c) => {
    const P = def(c.q.stem, 'P(x)').replace(T` με \lambda`, ''), Q1 = def(c.q.stem, 'Q(x)').replace(T`\mu`, 'm'), co3 = (l: number) => { const y = (x: number) => ev(P, { x, λ: l }); return { d2: (y(1) + y(-1)) / 2 - y(0), d3: (y(1) - y(-1)) / 2 }; };
    const r = [-6, -5, -4, -3, -2, 2, 3, 4, 5, 6]; c.num(0, r.find((l) => { const k = co3(l); return !k.d2 && !k.d3; })!); c.num(1, r.find((l) => { const k = co3(l); return k.d2 && !k.d3; })!);
    const rho = nums(c.q.ask[2])[0], m = scan((v) => ev(Q1, { x: rho, m: v }), -60, 60)[0]; c.num(2, m); c.num(3, ev(Q1, { x: nums(c.q.ask[3])[0], m }));
  },
  'algB-2-division': (c) => {
    const P = def(c.q.stem, 'P(x)'), y: F = (x) => ev(P, { x }), rho = scan((x) => ev(/: \((.+?)\)\$/.exec(c.q.ask[0])![1], { x }))[0]; c.formula(0, 'x', (x) => (y(x) - y(Math.round(rho))) / (x - rho), [0.31, 5.7, -6.2]); c.num(1, y(rho)); c.num(2, y(rho)); c.num(3, y(0));
  },
  'algB-2-cubic': (c) => {
    const P = def(c.q.stem, 'P(x)'), y: F = (x) => ev(P, { x }); c.num(0, y(nums(c.q.ask[0])[0])); const f = /P\(x\) = \((.+?)\) \\cdot/.exec(c.q.ask[1])![1]; c.formula(1, 'x', (x) => y(x) / ev(f, { x }), [0.31, 5.7, -6.2]); c.list(2, scan(y)); c.set(3, (x) => y(x) > 1e-9);
  },
  'algB-2-reduced': (c) => { const r = scan(gap(math(c.q.ask[0])[0])); assert.equal(r.length, 1); c.num(0, r[0]); c.list(1, scan(gap(math(c.q.ask[1])[0]))); const [l] = math(c.q.ask[2])[0].split(' \\le '); const m = -nums(l)[1]; c.set(2, (x) => Math.abs(x - m) > 1e-9 && ev(l, { x }) <= 1e-9); },
  'algB-2-exponential': (c) => {
    c.num(0, scan(gap(math(c.q.ask[0])[0]), -10, 10)[0]); const g = gap(math(c.q.ask[1])[0], 'x', />/); c.set(1, (x) => g(x) > 1e-12, -5, 10); c.list(2, scan(gap(math(c.q.ask[2])[0]), -5, 6)); const [x, y] = nums(math(c.q.ask[3]).at(-2)!); c.num(3, scan((a) => a ** x - y, 0.01, 20)[0]);
  },
  'algB-2-logarithm': (c) => {
    c.num(0, ev(math(c.q.ask[0])[0])); const [, b, v] = /log_\{(\d+)\} (\d+)/.exec(c.q.ask[1])!.map(Number); c.num(1, Math.log(v) / Math.log(b)); c.num(2, ev(math(c.q.ask[2])[0])); c.num(3, 10 ** ev(math(c.q.ask[3])[1].split(' = ')[1]));
  },
  'algB-2-logfunction': (c) => {
    const f = def(c.q.stem, 'f(x)'), g: F = (x) => ev(f, { x }); c.set(0, (x) => Number.isFinite(g(x))); c.num(1, scan((x) => g(x) - nums(c.q.ask[1])[0], 0, 120)[0]); c.set(2, (x) => Number.isFinite(g(x)) && g(x) < -1e-12); const r = scan(gap(math(c.q.ask[3])[0])); assert.equal(r.length, 1); c.num(3, r[0]);
  },
  'algB-3-parameters': (c) => {
    const P = def(c.q.stem, 'P(x)').replace(/ με .*/, ''), rest = c.q.stem.split('υπόλοιπο')[1], v = scan((x) => ev(math(rest)[0], { x }))[0], u = nums(math(rest)[1])[0], at = (x: number, α: number, β: number) => ev(P, { x, α, β });
    // P(1) = 0 gives β from α; then one unknown is left.
    const b = (a: number) => -at(1, a, 0), a = scan((s) => at(v, s, b(s)) - u, -40, 40, 400); assert.equal(a.length, 1); c.num(0, a[0]); c.num(1, b(a[0]));
    const y: F = (x) => at(x, Math.round(a[0]), Math.round(b(a[0]))); c.list(2, scan(y)); c.set(3, (x) => y(x) < -1e-9);
  },
  'algB-3-trig': (c) => {
    const A = def(c.q.stem, 'A(x)').replace(/, με.*/, ''), y: F = (x) => ev(A, { x }); c.choice(0, (o) => [0.4, 1.9, 4].every((x) => Math.abs(ev(math(o)[0], { x }) - y(x)) < 1e-9));
    // Where the curve only touches the axis there is no change of sign: every twelfth of π is tried too.
    const r = [...new Set([...scan(y, -1e-4, T2 - 1e-4), ...Array.from({ length: 24 }, (_, i) => (i * Math.PI) / 12).filter((x) => Math.abs(y(x)) < 1e-9)].map((x) => x.toFixed(6)))].map(Number).sort((p, q) => p - q);
    c.num(1, r.length); assert.ok(Math.abs((c.q.key[2] as { v: number }).v - r[0]) < 1e-5 && Math.abs((c.q.key[3] as { v: number }).v - r.at(-1)!) < 1e-5, c.why(2)); c.done.add(2).add(3);
    c.num(4, y(ev(/A\\left\((.+?)\\right\)/.exec(c.q.ask[4])![1])));
  },
  'algB-3-base': (c) => {
    const f = def(c.q.stem, 'f(x)'), y = (x: number, l: number) => ev(f, { x, λ: l }), base = (l: number) => y(1, l); c.set(0, (l) => base(l) > 0 && y(2, l) > base(l) + 1e-9); c.set(1, (l) => base(l) > 1e-9 && y(2, l) < base(l) - 1e-9);
    const l = Number(/λ|\\lambda = (\d+)/.exec(c.q.ask[2])![1]), sum = nums(c.q.ask[2]).at(-1)!; c.num(2, scan((x) => y(x, l) + y(x + 1, l) - sum, -3, 8)[0]); const b = -nums(c.q.ask[3].split('frac')[1])[0]; c.set(3, (x) => (y(x, l) - b) / (y(x, l) + 1) <= 1e-9, -10, 10);
  },
  'algB-3-ln': (c) => {
    const f = def(c.q.stem, 'f(x)'), y: F = (x) => ev(f, { x }), a = Math.log(-nums(f)[0]); c.set(0, (x) => x > a, -5, 5); c.num(1, scan((x) => y(x) - ev(math(c.q.ask[1])[0].split(' = ')[1]), 0, 5)[0]); c.num(2, y(ev(/f\((.+)\)/.exec(math(c.q.ask[2])[0])![1]))); assert.ok(y(a + 1) < y(a + 2)); c.choice(3, (o) => o.includes('αύξουσα'));
  },
  'algB-3-parabola': (c) => {
    const [p, q, r, s] = nums(c.q.stem.split('σημεία')[1]), b = (q - p * p - s + r * r) / (p - r), k = q - p * p - b * p, y: F = (x) => x * x + b * x + k; c.num(0, b); c.num(1, k); const low = Math.min(...between(y, -10, 10, 400)); c.num(2, low);
    c.choice(3, (o) => { const m = /(\d+) \S+ (\S+) και (\d+) \S+ (\S+)/.exec(o)!, h = m[2] === 'δεξιά' ? Number(m[1]) : -Number(m[1]), v = m[4] === 'πάνω' ? Number(m[3]) : -Number(m[3]); return Math.abs((0.7 - h) ** 2 + v - y(0.7)) < 1e-9 && Math.abs((3 - h) ** 2 + v - y(3)) < 1e-9; });
  },
  'algB-3-wave': (c) => {
    const [top, low] = nums(c.q.stem.split('μέγιστη')[1]), T1 = ev(math(c.q.stem).at(-1)!), a = (c.q.key[0] as { v: number }).v, b = (c.q.key[1] as { v: number }).v, w = (c.q.key[2] as { v: number }).v, y: F = (x) => a * Math.sin(w * x) + b;
    // Found by us; put back in, the curve has what the question says.
    const v = between(y, 0, T1, 2400); near(Math.max(...v), top, c.why(0)); near(Math.min(...v), low, c.why(1)); near(scan((x) => Math.sin(w * x), 0.01, T1 + 0.1)[1], T1, c.why(2)); assert.ok(a > 0 && w > 0); c.done.add(0).add(1).add(2);
    c.num(3, scan((x) => y(x) - ev(math(c.q.ask[3])[0].split(' = ')[1]), 1e-3, 4)[0]);
  },
  'algB-4-tide': (c) => {
    const h = def(c.q.stem, 'h(t)'), y: F = (t) => ev(h, { t }); c.num(0, Math.max(...between(y, 0, 24, 480))); const mid = scan((t) => y(t) - y(0), 0.01, 24.1); c.num(1, mid[1]); const v = between(y, 0, 24, 480), low = Math.min(...v); c.num(2, v.findIndex((x) => x < low + 1e-9) / 20);
    const need = nums(c.q.ask[3])[0]; c.set(3, (t) => y(t) >= need - 1e-9, 0, 12);
  },
  'algB-4-box': (c) => {
    const a = nums(c.q.stem)[0], V: F = (x) => x * (a - 2 * x) ** 2; c.formula(0, 'x', V); c.set(1, (x) => x > 0 && a - 2 * x > 1e-9); const v = nums(c.q.ask[2])[0], whole = Array.from({ length: 30 }, (_, i) => i + 1).filter((x) => 2 * x < a && V(x) === v); assert.equal(whole.length, 1, c.why(2)); c.num(2, whole[0]);
    c.formula(3, 'x', (x) => (V(x) - v) / (4 * (x - whole[0])), [0.31, 5.7, 9.2]);
  },
  'algB-4-bacteria': (c) => {
    const [q, d] = nums(c.q.stem), N: F = (t) => q * Math.exp((Math.LN2 * t) / d); c.formula(0, 't', N); c.num(1, N(nums(c.q.ask[1])[0])); c.num(2, scan((t) => N(t) - nums(c.q.ask[2])[0], 0, 40)[0]); c.num(3, scan((t) => N(t) / q - nums(c.q.ask[3])[0], 0, 40)[0]);
  },
  'algB-4-quake': (c) => {
    const R = (i: number) => Math.log(i) / Math.log(10), k = Number(/10\^\{(\d+)\}/.exec(c.q.ask[0])![1]); c.num(0, R(10 ** k)); const d = nums(c.q.ask[1])[0]; c.num(1, 10 ** (2 + d) / 10 ** 2); const [m, by] = nums(c.q.ask[2]); c.num(2, R(by * 10 ** m)); c.choice(3, (o) => R(3) < R(4) && o.includes('αύξουσα'));
  },
  'algB-4-tickets': (c) => {
    const [all, a, b, sum] = nums(c.q.stem), x = Array.from({ length: all }, (_, i) => i).filter((i) => a * i + b * (all - i) === sum); assert.equal(x.length, 1); c.num(0, x[0]); c.num(1, all - x[0]);
    const E = /E\(x\) = (.+?)\$/.exec(c.q.ask[2])![1], y: F = (p) => ev(E, { x: p }), v = between(y, 0, 40, 400), best = v.indexOf(Math.max(...v)) / 10; c.num(2, best); c.num(3, scan((p) => y(p) - y(a), a + 0.1, 40)[0]);
  },
  'algB-4-cooling': (c) => {
    const y: F = (t) => ev(def(c.q.stem, 'θ(t)'.replace('θ', T`\theta`)), { t }); near(y(0), nums(c.q.stem)[0], 'at the start'); c.num(0, y(nums(c.q.ask[0])[0])); c.num(1, scan((t) => y(t) - nums(c.q.ask[1])[0], 0, 60)[0]); assert.ok(y(100) > nums(c.q.stem)[1]); c.choice(2, (o) => o.startsWith('Όχι') && o.includes('> 0')); c.num(3, scan((t) => y(t) - nums(c.q.ask[3])[0], 0, 60)[0]);
  },
  'algB-4-arch': (c) => {
    const f = def(c.q.stem, 'f(x)'), y: F = (x) => ev(f, { x }), v = between(y, 0, 20, 200), z = scan(y, -1, 20); c.num(0, Math.max(...v)); c.num(1, z[1] - z[0]); const s = nums(c.q.ask[2])[0]; c.formula(2, 'x', (x) => y(x + s)); const h = nums(c.q.ask[3])[0], w = scan((x) => y(x) - h, -1, 20); c.num(3, w[1] - w[0]);
  },
};
function T(s: TemplateStringsArray, ...v: unknown[]) { return String.raw(s, ...v); }

for (const [name, bank] of [['Α΄', ALGEBRA_A], ['Β΄', ALGEBRA_B]] as Array<[string, Record<string, Maker[]>]>) {
  test(`every exercise of algebra ${name}, solved a second way`, () => {
    for (const m of [...bank['2'], ...bank['3'], ...bank['4']]) {
      const check = CHECKS[m.id];
      assert.ok(check, `${m.id} has no second solution`);
      for (let seed = 1; seed <= 25; seed++) {
        const made = m.make(new Rand(seed * 37)), c = new Checker({ why: `${m.id} ${seed}`, stem: made.stem ?? '', ask: made.items.map((i) => i.item.ask), key: made.items.map((i) => i.key), item: made.items.map((i) => i.item) });
        try { check(c); } catch (e) { throw e instanceof assert.AssertionError ? e : new Error(`${m.id} ${seed}: ${(e as Error).message}\n${c.q.stem}\n${c.q.ask.join('\n')}`, { cause: e }); }
        assert.equal(c.done.size, made.items.length, `${m.id}: not every item was checked`);
      }
    }
  });
}
