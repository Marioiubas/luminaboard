/**
 * Are the answers of the bank «Μαθηματικά Προσανατολισμού Β΄» true? Each exercise is solved again another way:
 * distances by walking along the line, foci from the definition of the curve, tangents from the slope of the curve,
 * areas from the three sides.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ORIENTATION_B } from '../server/exam/school/orientationB';
import { between, def, ev, math, near, nums, scan, solveAgain, type Checker, type F } from './secondWay';

type P = [number, number];
type Curve = (x: number, y: number) => number;
const T = String.raw;
const LETTERS = T`(?:[A-Z]'?|\\Gamma|\\Delta|\\Phi)`;
/** The points of a text, by name. */
const points = (s: string): Record<string, P> => Object.fromEntries([...s.matchAll(new RegExp(T`(${LETTERS})\((-?\d+), (-?\d+)\)`, 'g'))].map((m) => [m[1], [Number(m[2]), Number(m[3])]]));
const pair = (s: string): P => { const n = nums(s); assert.equal(n.length, 2, s); return [n[0], n[1]]; };
const vector = (s: string, name: string): P => { const m = new RegExp(T`\\vec\{\\${name}\} = \((-?\d+), (-?\d+)\)`).exec(s); assert.ok(m, `${name} in ${s}`); return [Number(m![1]), Number(m![2])]; };
/** An equation as a function that is zero on the line or curve. */
const curve = (tex: string): Curve => { const [l, r] = tex.split(' = '); return (x, y) => ev(l, { x, y }) - ev(r, { x, y }); };
const equation = (s: string, sign = '= 0') => { const m = math(s).map((x) => x.replace(/^[^:]*: /, '')).find((x) => x.includes(sign)); assert.ok(m, s); return curve(m!); };
const dist = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1]];
const angle = (a: P, b: P) => { const d = Math.abs(Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0])); return d > Math.PI ? 2 * Math.PI - d : d; };
const dot = (a: P, b: P) => Math.hypot(...a) * Math.hypot(...b) * Math.cos(angle(a, b));
const area = (a: P, b: P, c: P) => { const [u, v, w] = [dist(a, b), dist(b, c), dist(c, a)], s = (u + v + w) / 2; return Math.sqrt(s * (s - u) * (s - v) * (s - w)); };
/** Where a function of one number is smallest. */
const lowest = (f: F, a = -200, b = 200) => { for (let i = 0; i < 200; i++) { const p = a + (b - a) / 3, q = b - (b - a) / 3; if (f(p) < f(q)) b = q; else a = p; } return (a + b) / 2; };
const onLine = (g: Curve, x: number): P => [x, -g(x, 0) / (g(x, 1) - g(x, 0))];
const foot = (p: P, g: Curve) => onLine(g, lowest((x) => dist(p, onLine(g, x)) ** 2));
const slope = (g: Curve, [x, y]: P) => -(g(x + 0.5, y) - g(x - 0.5, y)) / (g(x, y + 0.5) - g(x, y - 0.5));
const through = ([x, y]: P, m: number): F => (t) => y + m * (t - x);
const across = (p: P, d: P): F => (t) => p[1] - (d[0] * (t - p[0])) / d[1];
const middle = (a: P, b: P): P => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
/** The centre and the square of the radius of x² + y² + … = 0. */
const circle = (g: Curve) => { const s = (f: F) => -(f(1) - f(-1)) / 4, c: P = [s((x) => g(x, 0)), s((y) => g(0, y))]; return { c, r2: -g(...c) }; };
const squares = (s: string) => { const m = /\\frac\{x\^2\}\{(\d+)\} [-+] \\frac\{y\^2\}\{(\d+)\}/.exec(s)!; return [Math.sqrt(Number(m[1])), Math.sqrt(Number(m[2]))]; };
/** Foci at (±c, 0): the sum, or the difference, of the distances is the same for two points of the curve. */
const focus = (p: P, q: P, by: 1 | -1, to: number) => { const all = (c: number, m: P) => Math.abs(dist(m, [-c, 0]) + by * dist(m, [c, 0])); return scan((c) => all(c, p) - all(c, q), to < 0 ? -to : 0.01, to < 0 ? 60 : to - 0.001)[0]; };
const focusOfParabola = (w: number) => scan((f) => Math.hypot(9 / w - f, 3) - (9 / w + f), 0.01, 60)[0];
const place = (k: number) => (o: string) => o.startsWith(k < 0 ? 'Είναι στο εσωτερικό' : k > 0 ? 'Είναι στο εξωτερικό' : 'Είναι σημείο');

const CHECKS: Record<string, (c: Checker) => void> = {
  'orB-2-rectangle': (c) => {
    const [a, b] = nums(c.q.stem), at: Record<string, P> = { A: [0, 0], B: [a, 0], Γ: [a, b], Δ: [0, b], M: [a, b / 2] };
    const arrows = (s: string): P => {
      const all = [...s.replace(/\\Gamma/g, 'Γ').replace(/\\Delta/g, 'Δ').matchAll(/(-|\+)? ?(\\frac\{1\}\{2\})?\\overrightarrow\{(.) ?(.)\}/g)];
      assert.ok(all.length, s);
      return all.reduce<P>((v, m) => { const k = (m[1] === '-' ? -1 : 1) * (m[2] ? 0.5 : 1), d = sub(at[m[4]], at[m[3]]); return [v[0] + k * d[0], v[1] + k * d[1]]; }, [0, 0]);
    };
    const [p, q] = math(c.q.ask[1]).map(arrows);
    c.num(0, dist(at.B, at.Δ)); c.num(1, (angle(p, q) * 180) / Math.PI);
    for (const i of [2, 3]) { const want = arrows(math(c.q.ask[i])[0]); c.choice(i, (o) => dist(arrows(o), want) < 1e-9); }
  },
  'orB-2-combination': (c) => {
    const [a, b, g] = math(c.q.stem).filter((s) => s.startsWith(T`\overrightarrow`)).map((s) => s.split(' = ')[1].replace(/\\vec\{\\alpha\}/g, 'x').replace(/\\vec\{\\beta\}/g, 'y'));
    const parts = (s: string): P => [ev(s, { x: 1, y: 0 }), ev(s, { x: 0, y: 1 })], real = (s: string): P => { const [x, y] = parts(s); return [2 * x - y, x + 3 * y]; };
    c.list(0, sub(parts(b), parts(a))); c.list(1, sub(parts(g), parts(a)));
    const [A, B, G] = [a, b, g].map(real), [ab, ag, bg] = [dist(A, B), dist(A, G), dist(B, G)], same = (u: number, v: number) => Math.abs(u - v) < 1e-9;
    c.num(2, (ag / ab) * (same(ab + ag, bg) ? -1 : 1));
    c.choice(3, (o) => o.startsWith(same(ab + bg, ag) ? 'Το $B$' : same(ab + ag, bg) ? 'Το $A$' : same(ag + bg, ab) ? T`Το $\Gamma$` : 'Δεν'));
  },
  'orB-2-coordinates': (c) => {
    const p = points(c.q.stem), G = p[T`\Gamma`], M = middle(p.A, G);
    c.list(0, sub(p.B, p.A)); c.num(1, Math.sqrt(dist(p.A, p.B) ** 2)); c.list(2, M); c.list(3, [2 * M[0] - p.B[0], 2 * M[1] - p.B[1]]);
  },
  'orB-2-dot': (c) => {
    const a = vector(c.q.stem, 'alpha'), b = vector(c.q.stem, 'beta'), y = Number(/\\kappa, (-?\d+)/.exec(c.q.stem)![1]), w = angle(a, b);
    c.num(0, dot(a, b)); c.num(1, Math.cos(w)); c.choice(2, (o) => o === (Math.abs(w - Math.PI / 2) < 1e-9 ? 'Ορθή' : w < Math.PI / 2 ? 'Οξεία' : 'Αμβλεία')); c.num(3, scan((k) => a[0] * k + a[1] * y, -60, 60)[0]);
  },
  'orB-2-norms': (c) => {
    const [a, b, w] = nums(c.q.stem), A: P = [a, 0], B: P = [b * Math.cos((w * Math.PI) / 180), b * Math.sin((w * Math.PI) / 180)];
    c.num(0, A[0] * B[0]); c.num(1, (A[0] + B[0]) ** 2 + B[1] ** 2); c.num(2, dist([2 * a, 0], B)); c.num(3, scan((k) => (k * A[0] + B[0]) * A[0], -20, 20)[0]);
  },
  'orB-2-line': (c) => {
    const { A, B } = points(c.q.stem), d = sub(B, A), y = through(A, d[1] / d[0]); near(y(B[0]), B[1], 'B');
    c.num(0, d[1] / d[0]); c.formula(1, 'x', y); c.formula(2, 'x', across(A, d)); c.num(3, scan(y)[0]);
  },
  'orB-2-general': (c) => {
    const g = equation(c.q.stem), [p, q] = [onLine(g, 0), onLine(g, 1)], d = sub(q, p);
    c.num(0, d[1]); c.choice(1, (o) => { const v = pair(o); return Math.abs(g(p[0] + v[0], p[1] + v[1])) < 1e-9; }); c.choice(2, (o) => { const v = pair(o); return Math.abs(v[0] * d[0] + v[1] * d[1]) < 1e-9; }); c.num(3, scan((x) => g(x, 0))[0]);
  },
  'orB-2-distance': (c) => {
    const g = equation(c.q.stem), p = points(c.q.stem), other = equation(c.q.ask[2]), from = onLine(g, 0);
    c.num(0, dist(p.A, foot(p.A, g))); c.num(1, area(p.A, p.B, p[T`\Gamma`])); c.num(2, dist(from, foot(from, other)));
  },
  'orB-2-circle': (c) => {
    const g = equation(c.q.stem), { c: k, r2 } = circle(g), at = pair(/\((-?\d+, -?\d+)\)/.exec(c.q.ask[3])![1]), other = curve('x^2 + y^2 = 25'); near(other(...at), 0, 'on the circle');
    c.list(0, k); c.num(1, Math.sqrt(r2)); c.choice(2, place(g(...points(c.q.ask[2]).M))); c.formula(3, 'x', through(at, slope(other, at)));
  },
  'orB-2-parabola': (c) => {
    const g = equation(c.q.stem, 'y^2'), f = focusOfParabola(-g(1, 0)), x = nums(c.q.ask[2])[0], y = scan((t) => g(x, t), 0.01, 60)[0];
    c.num(0, f); c.num(1, -f); c.num(2, y); c.formula(3, 'x', through([x, y], slope(g, [x, y])));
  },
  'orB-2-ellipse': (c) => {
    const [a, b] = squares(c.q.stem), f = focus([a, 0], [0, b], 1, a), m: P = [a * Math.cos(1.1), b * Math.sin(1.1)];
    c.num(0, f); c.num(1, 2 * Math.max(...between((t) => a * Math.cos(t), 0, 1, 10))); c.num(2, f / a); c.num(3, dist(m, [f, 0]) + dist(m, [-f, 0]) + 2 * f);
  },
  'orB-2-hyperbola': (c) => {
    const [a, b] = squares(c.q.stem), m: P = [a * Math.cosh(1), b * Math.sinh(1)], f = focus([a, 0], m, -1, -(a + 0.01));
    c.num(0, f); c.num(1, f / a); c.formula(2, 'x', (x) => ((b * Math.sinh(20)) / (a * Math.cosh(20))) * x); c.num(3, dist(m, [-f, 0]) - dist(m, [f, 0]));
  },
  'orB-2-meeting': (c) => {
    const g = equation(c.q.stem, 'x^2'), meet = (i: number) => { const y = def(c.q.ask[i], 'y'); return scan((x) => g(x, ev(y, { x }))); };
    c.list(0, meet(0)); c.choice(1, (o) => o === ['Κανένα', 'Ένα', 'Δύο'][meet(1).length]);
    c.num(2, scan((k) => Math.min(g(-k / 2, k / 2)), 0.01, 30)[0]);
    const q = equation(c.q.ask[3], 'x'), A = (q(1, 0) + q(-1, 0)) / 2 - q(0, 0), B = (q(0, 1) + q(0, -1)) / 2 - q(0, 0);
    if (A * B) assert.ok(q(0, 0) * (A > 0 ? 1 : B) < 0, 'it has points');
    c.choice(3, (o) => o === (A * B === 0 ? 'παραβολή' : A * B < 0 ? 'υπερβολή' : A === B ? 'κύκλο' : 'έλλειψη'));
  },
  'orB-3-triangle': (c) => {
    const p = points(c.q.stem), G = p[T`\Gamma`], M = middle(p.B, G), d = sub(G, p.B), side: Curve = (x, y) => y - through(p.B, d[1] / d[0])(x);
    c.formula(0, 'x', through(M, (p.A[1] - M[1]) / (p.A[0] - M[0]))); c.formula(1, 'x', across(p.A, d)); c.num(2, area(p.A, p.B, G)); c.num(3, dist(p.A, foot(p.A, side)));
  },
  'orB-3-family': (c) => {
    const l = math(c.q.stem)[0].split(' = ')[0], g = (k: number): Curve => (x, y) => ev(l, { x, y, λ: k }), u = g(5), v = g(-7);
    c.num(0, scan((k) => g(k)(1, 0) - g(k)(0, 0))[0]); c.num(1, scan((k) => g(k)(0, 1) - g(k)(0, 0))[0]);
    const x = scan((t) => onLine(u, t)[1] - onLine(v, t)[1])[0], at = onLine(u, x); for (const k of [-3.3, 0.4, 11]) assert.ok(Math.abs(g(k)(...at)) < 1e-6, 'every line passes there');
    c.list(2, at); c.num(3, scan((k) => g(k)(0, 0), -90, 90)[0]);
  },
  'orB-3-vectors': (c) => {
    const [, bx, by] = /\\vec\{\\beta\} = \(([^,]+), (-?\d+)\)/.exec(c.q.stem)!, b = (x: number): P => [ev(bx, { x }), Number(by)];
    c.list(0, scan((x) => x * b(x)[0] + b(x)[1])); c.num(1, scan((x) => x * b(x)[1] - b(x)[0])[0]);
    const x = nums(c.q.ask[2])[0]; near(nums(c.q.ask[3])[0], x, 'same x'); c.num(2, dist([x, 1], [0, 0])); c.num(3, (x + b(x)[0]) ** 2 + (1 + b(x)[1]) ** 2);
  },
  'orB-3-diameter': (c) => {
    const { A, B } = points(c.q.stem), k = middle(A, B);
    // From a point inside the circle the diameter is seen under an obtuse angle, from a point outside under an acute one.
    c.list(0, k); c.num(1, dist(A, B) / 2); c.formula(2, 'x', across(B, sub(B, A))); c.choice(3, place(A[0] * B[0] + A[1] * B[1]));
  },
  'orB-3-circles': (c) => {
    const l = math(c.q.stem)[0].split(' = ')[0], of = (k: number) => circle((x, y) => ev(l, { x, y, λ: k })), R = nums(c.q.ask[1])[0], k = scan((t) => of(t).r2 - R * R, 0, 60)[0];
    c.set(0, (t) => of(t).r2 > 1e-9); c.num(1, k); c.list(2, of(k).c); c.num(3, of(20).c[1]);
  },
  'orB-3-tangent': (c) => {
    const g = equation(c.q.stem, 'y^2'), m = 1 / Number(/\\frac\{1\}\{(\d)\}/.exec(c.q.stem)![1]), w = -g(1, 0), f = focusOfParabola(w), y = scan((t) => slope(g, [(t * t) / w, t]) - m, 0.01, 90)[0], at: P = [(y * y) / w, y];
    c.list(0, at); c.formula(1, 'x', through(at, m)); c.num(2, through(at, m)(-f)); c.num(3, dist(at, [f, 0]));
  },
  'orB-3-ellipse': (c) => {
    const p = points(c.q.stem), a = (dist(p.B, p.E) + dist(p.B, p["E'"])) / 2, f = p.E[0], y = scan((t) => dist([f, t], p.E) + dist([f, t], p["E'"]) - 2 * a, 0.01, 40)[0];
    c.num(0, a); c.num(1, f / a); c.num(2, y); c.num(3, slope((x, t) => (x / a) ** 2 + (t / p.B[1]) ** 2 - 1, [f, y]));
  },
  'orB-3-hyperbola': (c) => {
    const p = points(c.q.stem), m = ev(def(c.q.stem, 'y'), { x: 1 }), f = p.E[0], a = scan((t) => Math.hypot(t, m * t) - f, 0.01, 40)[0], x = nums(c.q.ask[3])[0];
    c.num(0, a); c.num(1, m * a); c.num(2, f / a); c.num(3, scan((y) => dist([x, y], p["E'"]) - dist([x, y], p.E) - 2 * a, 0.01, 90)[0]);
  },
  'orB-4-ship': (c) => {
    const p = points(c.q.stem), v = vector(c.q.stem, 'upsilon'), at = (t: number): P => [p.A[0] + v[0] * t, p.A[1] + v[1] * t], t = lowest((s) => dist(at(s), p[T`\Phi`]) ** 2, 0, 40), hours = nums(c.q.ask[0])[0];
    c.list(0, at(hours)); c.formula(1, 'x', (x) => at((x - p.A[0]) / v[0])[1]); c.num(2, dist(at(t), p[T`\Phi`])); c.num(3, t);
  },
  'orB-4-dish': (c) => {
    const [wide, deep] = nums(c.q.stem).slice(-2), w = scan((k) => Math.sqrt(k * deep) - wide / 2, 0.1, 200)[0], f = focusOfParabola(w);
    c.num(0, w / 2); c.num(1, f); c.num(2, 2 * Math.sqrt(w * nums(c.q.ask[2])[0])); c.num(3, scan((x) => 2 * Math.sqrt(w * x) - nums(c.q.ask[3])[0], 0.001, 60)[0]);
  },
  'orB-4-gallery': (c) => {
    const [a, b] = nums(c.q.stem).map((x) => x / 2), f = focus([a, 0], [0, b], 1, a), m: P = [a * Math.cos(0.7), b * Math.sin(0.7)], x = nums(c.q.ask[3])[0];
    c.num(0, 2 * f); c.num(1, dist(m, [f, 0]) + dist(m, [-f, 0])); c.num(2, Math.min(...between((t) => dist([a * Math.cos(t), b * Math.sin(t)], [f, 0]), 0, Math.PI, 400)));
    c.num(3, 2 * scan((y) => dist([x, y], [f, 0]) + dist([x, y], [-f, 0]) - 2 * a, 0.01, 60)[0]);
  },
  'orB-4-radar': (c) => {
    const { K } = points(c.q.stem), R = Number(/πολύ \$(\d+)\$/.exec(c.q.stem)![1]), g = equation(c.q.stem), at = foot(K, g);
    c.choice(0, (o) => { const q = curve(math(o)[0]); return [[R, 0], [0, R], [-R, 0]].every(([x, y]) => Math.abs(q(K[0] + x, K[1] + y)) < 1e-9); });
    c.num(1, dist(K, at)); c.list(2, at); const ends = scan((x) => dist(K, onLine(g, x)) - R, -80, 80).map((x) => onLine(g, x)); assert.equal(ends.length, 2); c.num(3, dist(ends[0], ends[1]));
  },
  'orB-4-locus': (c) => {
    const { A, B } = points(c.q.stem), f = (x: number, y: number) => { const m: P = [x, y], u = sub(A, m), v = sub(B, m); return u[0] * v[0] + u[1] * v[1]; }, k = Number(/= (-?\d+)\$/.exec(c.q.ask[1])![1]), r = scan((y) => f(0, y) - k, 0.01, 30)[0], low = f(0, 0);
    c.num(0, f(...points(c.q.ask[0] + c.q.ask[0].replace(/\$\(/, '$M(')).M)); c.num(1, r); c.set(2, (t) => t > low); c.num(3, Math.max(...between((w) => dist(A, [r * Math.cos(w), r * Math.sin(w)]), 0, Math.PI, 100)));
  },
  'orB-4-stations': (c) => {
    const p = points(c.q.stem), more = Number(/\$(\d+)\$ χιλιόμετρα περισσότερο/.exec(c.q.stem)![1]), f = p.E[0], a = more / 2, on = (x: number, to: number) => scan((y) => dist([x, y], p["E'"]) - dist([x, y], p.E) - more, 0.01, to)[0], y = on(f, 90);
    c.num(0, y / Math.sqrt((f / a) ** 2 - 1)); c.num(1, nums(c.q.ask[1])[0] + more); c.num(2, y); const far = on(1e5, 6e5) / 1e5; c.formula(3, 'x', (x) => far * x);
  },
};

test('every exercise of the orientation maths of year Β΄, solved a second way', () => solveAgain(ORIENTATION_B, CHECKS));
