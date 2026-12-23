/**
 * Are the answers of the banks «Φυσική Α΄» and «Φυσική Προσανατολισμού Β΄» true? The numbers are read from the question and
 * the event is played again: motion step by step from the forces, equilibrium with vectors, gases by walking along their
 * path in small steps. For the questions with a choice, every option is worked out and only the right one may agree.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Rand } from '../server/exam/kit';
import { PHYSICS_A, PHYSICS_A_REASONS } from '../server/exam/school/physicsA';
import { PHYSICS_B, PHYSICS_B_REASONS } from '../server/exam/school/physicsB';
import type { Reason } from '../server/exam/school/science';
import { ev, math, nums, scan, solveAgain, type Checker } from './secondWay';

const g = 10;
type V2 = [number, number];
/** x, υ, t. */
type St = [number, number, number];
/** Motion on a line under an acceleration, until `stop` turns positive. The last step is cut to size. */
function go(acc: (x: number, v: number, t: number) => number, from: St, stop: (x: number, v: number, t: number) => number, h = 1e-3): St {
  const step = ([x, v, t]: St, d: number): St => {
    const a1 = acc(x, v, t), v2 = v + (a1 * d) / 2, a2 = acc(x + (v * d) / 2, v2, t + d / 2), v3 = v + (a2 * d) / 2, a3 = acc(x + (v2 * d) / 2, v3, t + d / 2), v4 = v + a3 * d, a4 = acc(x + v3 * d, v4, t + d);
    return [x + (d * (v + 2 * v2 + 2 * v3 + v4)) / 6, v + (d * (a1 + 2 * a2 + 2 * a3 + a4)) / 6, t + d];
  };
  let s = from;
  for (let i = 0; i < 400000; i++) {
    const n = step(s, h);
    if (stop(...n) < 0) { s = n; continue; }
    let lo = 0, hi = h;
    for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if (stop(...step(s, m)) < 0) lo = m; else hi = m; }
    return step(s, hi);
  }
  throw new Error('the motion does not end');
}
const still: St = [0, 0, 0];
const until = (t: number) => (_x: number, _v: number, now: number) => now - t;
const stops = (_x: number, v: number) => -v;
const kin = (m: number, v: number) => (m * v * v) / 2;
/** The two forces along two directions that balance a third. */
const split = (d1: V2, d2: V2, f: V2): V2 => { const k = d1[0] * d2[1] - d1[1] * d2[0]; return [(f[0] * d2[1] - f[1] * d2[0]) / k, (d1[0] * f[1] - d1[1] * f[0]) / k]; };
/** How strongly a body turns on a circle: the second difference of its place. */
const bend = (R: number, w: number) => { const d = 1e-4 / w, at = (t: number): V2 => [R * Math.cos(w * t), R * Math.sin(w * t)], [a, b, c] = [at(-d), at(0), at(d)]; return Math.hypot(a[0] + c[0] - 2 * b[0], a[1] + c[1] - 2 * b[1]) / (d * d); };
const sum = (f: (x: number) => number, a: number, b: number, n = 2000) => { const h = (b - a) / n; let s = 0; for (let i = 0; i < n; i++) s += f(a + (i + 0.5) * h); return s * h; };
/** Common speed after they stick: the momentum before and after differ by nothing. */
const stick = (m: number, v: number, M: number) => scan((V) => m * v - (m + M) * V, -1, v + 1)[0];
/** Falls from h with horizontal speed v: time, horizontal distance, vertical speed. */
const fly = (h: number, v: number) => { const [, vy, t] = go(() => g, still, (y) => y - h); return { t, x: go(() => 0, [0, v, 0], until(t))[0], vy }; };
const val = (s: string, name: string) => { const m = new RegExp(`${name} = (-?[\\d{},]+)`).exec(s); assert.ok(m, `${name} in ${s}`); return Number(m![1].replace('{,}', '.')); };

/* ---------- Gases ---------- */

/** pV of U = 3/2 pV. Walks from one state to the next in small steps; heat and work of each part. */
type Gas = { p: number; V: number };
function walk(from: Gas, to: Gas, n = 2000) {
  let W = 0;
  for (let i = 0; i < n; i++) W += (from.p + ((to.p - from.p) * (i + 0.5)) / n) * ((to.V - from.V) / n);
  const dU = 1.5 * (to.p * to.V - from.p * from.V);
  return { W, dU, Q: W + dU };
}
/** Expands without heat: 3/2 d(pV) + p dV = 0, until the pressure falls to `end`. */
function noHeat(from: Gas, end: number): Gas & { W: number } {
  const slope = (V: number, p: number) => (-5 * p) / (3 * V);
  let { p, V } = from, W = 0;
  for (let h = from.V / 2000; ;) {
    const k1 = slope(V, p), k2 = slope(V + h / 2, p + (h * k1) / 2), k3 = slope(V + h / 2, p + (h * k2) / 2), k4 = slope(V + h, p + h * k3), q = p + (h * (k1 + 2 * k2 + 2 * k3 + k4)) / 6;
    if (q < end) { if (h < 1e-13) return { p, V, W }; h /= 2; continue; }
    W += (h * (p + 4 * (p + (h * (k1 + k2)) / 4) + q)) / 6; V += h; p = q;
  }
}
const fives = (s: string) => { const m = /(?:(\d+)\\cdot )?10\^5/.exec(s); assert.ok(m, s); return Number(m![1] ?? 1) * 1e5; };
const milli = (s: string) => Number(/\$(\d+)\\cdot 10\^\{-3\}\$ m³/.exec(s)![1]) / 1000;

/* ---------- Φυσική Α΄, parts 3 and 4 ---------- */

const A: Record<string, (c: Checker) => void> = {
  'phA-3-trip'(c) {
    const [t1, a, t2, t3] = nums(c.q.stem), one = go(() => a, still, until(t1)), two = go(() => 0, one, until(t1 + t2));
    const dec = scan((d) => go(() => -d, two, until(t1 + t2 + t3), 0.05)[1], 0.01, 20, 40)[0], end = go(() => -dec, two, until(t1 + t2 + t3));
    c.num(0, one[1]); c.num(1, dec); c.num(2, two[0] - one[0]); c.num(3, end[0] / end[2]);
  },
  'phA-3-pull'(c) { const [m, , F, mu] = nums(c.q.stem), t = nums(c.q.ask[2])[0], f = mu * m * g, s = go(() => (F - f) / m, still, until(t)); assert.ok(F > f); assert.equal(nums(c.q.ask[3])[0], t); c.num(0, f); c.num(1, s[1] / t); c.num(2, s[0]); c.num(3, kin(m, s[1]) + f * s[0]); },
  'phA-3-crew'(c) {
    const m = nums(c.q.stem)[0], [f1, f2, f3] = ['F_1', 'F_2', 'F_3'].map((n) => val(c.q.stem, n)), [, t2] = nums(c.q.ask[3]), t1 = nums(c.q.ask[2])[0], s = go(() => (f1 + f2 - f3) / m, still, until(t1));
    c.num(0, (m * s[1]) / t1); c.num(1, s[1] / t1); c.num(2, s[1]); c.num(3, go(() => 0, s, until(t1 + t2))[0] - s[0]);
  },
  'phA-3-fall'(c) { const [h, B] = nums(c.q.stem), m = B / g, end = go(() => g, still, (x) => x - h); c.num(0, m); c.num(1, end[2]); c.num(2, kin(m, end[1])); c.num(3, h - go(() => g, still, (_x, v) => v - end[1] / 2)[0]); },
  'phA-3-lamp'(c) { const [m, s, k] = nums(c.q.stem), B = m * g, [t1, t2] = split([-s, k], [k, s], [0, B]); assert.ok(Math.abs(s * s + k * k - 1) < 1e-9); c.num(0, B); c.num(1, t1); c.num(2, t2); c.num(3, Math.hypot(-s * t1 + k * t2, k * t1 + s * t2)); },
  'phA-3-suitcase'(c) { const [m, F, s, k, mu] = nums(c.q.stem), N = scan((n) => n + F * s - m * g, 0, 900)[0], a = go(() => (F * k - mu * N) / m, still, until(1))[1]; assert.ok(N > 0 && a > 0); c.num(0, F * k); c.num(1, N); c.num(2, mu * N); c.num(3, a); },
  'phA-3-slide'(c) { const [m, L, s, k] = nums(c.q.stem), [along] = split([k, -s], [s, k], [0, -m * g]), e = go(() => along / m, still, (x) => x - L); c.num(0, along); c.num(1, along / m); c.num(2, e[1]); c.num(3, e[2]); },
  'phA-3-crane'(c) { const [m, h, t] = nums(c.q.stem), F = scan((f) => f - m * g, 0, 9000)[0]; c.num(0, F); c.num(1, sum(() => F, 0, h) / 1000); c.num(2, sum(() => m * g, 0, h) / 1000); c.num(3, (F * h) / t / 1000); },
  'phA-3-skid'(c) { const [m, v, mu] = nums(c.q.stem), e = go(() => -mu * g, [0, v, 0], stops); c.num(0, mu * m * g); c.num(1, v / e[2]); c.num(2, e[0]); c.num(3, (mu * m * g * e[0]) / 1000); },
  'phA-3-compass'(c) { const m = nums(c.q.stem)[0], [f1, f2, f3] = ['F_1', 'F_2', 'F_3'].map((n) => val(c.q.stem, n)), x = f1 - f2, F = Math.hypot(x, f3); c.num(0, F); c.num(1, Math.tan(Math.atan2(f3, x))); c.num(2, F / m); c.num(3, F); },
  'phA-4-chase'(c) {
    const [v, , a] = nums(c.q.stem), lead = go(() => -a, [0, v, 0], (x, _v, t) => (t > 0.01 ? -x : -1)), t = lead[2];
    c.num(0, t); c.num(1, go(() => 0, [0, v, 0], until(t))[0]); c.num(2, go(() => a, still, until(t))[1]); c.num(3, go(() => -a, [0, v, 0], stops)[0]);
  },
  'phA-4-fading'(c) {
    const [m, , F, , x, mu] = nums(c.q.stem), force = (s: number) => F * (1 - s / x), e = go((s) => force(s) / m, still, (s) => s - x);
    c.num(0, force(nums(c.q.ask[0])[0]) / m); c.num(1, sum(force, 0, x)); c.num(2, e[1]); c.num(3, go(() => -mu * g, [0, e[1], 0], stops)[0]);
  },
  'phA-4-bucket'(c) { const [m, t1, a, t2] = nums(c.q.stem), one = go(() => a, still, until(t1)), two = go(() => 0, one, until(t1 + t2)); c.num(0, scan((f) => (f - m * g) / m - a, 0, 2000)[0]); c.num(1, m * g); c.num(2, two[0]); c.num(3, (m * g * (two[0] - one[0])) / t2); },
  'phA-4-ramp'(c) {
    const [m, h, mu] = nums(c.q.stem);
    // A hollow of the slide: its slope changes from place to place.
    const dy = (x: number) => 2 * h * (1 - x), W = sum((x) => m * g * dy(x), 0, 1), v = Math.sqrt((2 * W) / m), e = go(() => -mu * g, [0, v, 0], stops);
    c.num(0, W); c.num(1, go(() => g * 0.6, still, (x) => x - h / 0.6)[1]); c.num(2, e[0]); c.num(3, go(() => -mu * g, [0, v, 0], (_x, now) => v / 2 - now)[0]);
  },
  'phA-4-windy'(c) { const [m, v, R] = nums(c.q.stem), top = go((_x, now) => -g - (now > 0 ? R / m : 0), [0, v, 0], stops); c.num(0, go(() => -g, [0, v, 0], stops)[0]); c.num(1, top[0]); c.num(2, kin(m, v) - m * g * top[0]); c.num(3, go(() => g - R / m, still, (x) => x - top[0])[1]); },
  'phA-4-boxes'(c) { const [a, b, F, mu] = nums(c.q.stem), N = scan((n) => (F - mu * a * g - n) / a - (n - mu * b * g) / b, 0, 900)[0]; c.num(0, mu * b * g); c.num(1, (N - mu * b * g) / b); c.num(2, N); c.num(3, N); },
  'phA-4-wardrobe'(c) {
    const [m, start, mu] = nums(c.q.stem), small = nums(c.q.ask[0])[0], t = nums(c.q.ask[2])[0], e = go(() => start / m - mu * g, still, until(t)); assert.ok(small < start && start > mu * m * g); assert.equal(nums(c.q.ask[1])[0], start);
    c.num(0, small); c.num(1, e[1] / t); c.num(2, e[1]); c.num(3, go(() => -mu * g, [0, e[1], 0], stops)[2]);
  },
  'phA-4-deer'(c) { const [v, far, wait, a] = nums(c.q.stem), s1 = go(() => 0, [0, v, 0], until(wait))[0], e = go(() => -a, [0, v, 0], stops); assert.notEqual(far, s1 + e[0]); c.num(0, s1); c.num(1, e[0]); c.choice(2, (o) => o.startsWith('σταματά') === s1 + e[0] < far); c.num(3, e[0] / e[2]); },
};

/* ---------- Φυσική Β΄, parts 3 and 4 ---------- */

const K = 9e9;
/** Field at distance r from the centre of a planet, and the speed with which a body just gets away from there. */
const field = (g0: number, R: number, r: number) => (g0 * R * R) / (r * r);
const away = (g0: number, R: number, r: number) => Math.sqrt(2 * sum((u) => field(g0, R, 1 / u) / (u * u), 0, 1 / r));
const PI314 = 3.14 / Math.PI;
const B: Record<string, (c: Checker) => void> = {
  'phB-3-throw'(c) { const [h, v] = nums(c.q.stem), f = fly(h, v); c.num(0, f.t); c.num(1, f.x); c.num(2, Math.hypot(v, f.vy)); c.num(3, f.vy / v); },
  'phB-3-table'(c) {
    const [m, R, v] = nums(c.q.stem), max = nums(c.q.ask[3])[0], w = scan((x) => x * R - v, 0, 90)[0], F = m * bend(R, w);
    c.num(0, w); c.num(1, ((2 * Math.PI * R) / v) * PI314); c.num(2, Math.round(F * 1e4) / 1e4); c.num(3, Math.round(scan((x) => m * bend(R, x / R) - max, 0.5, 60, 500)[0] * 1e4) / 1e4);
  },
  'phB-3-wagons'(c) { const m = val(c.q.stem, 'm_1'), M = val(c.q.stem, 'm_2'), [, , v] = nums(c.q.stem), dt = nums(c.q.stem).at(-1)!, V = stick(m, v, M); c.num(0, m * v); c.num(1, V); c.num(2, kin(m, v) - kin(m, V) - kin(M, V)); c.num(3, (m * (v - V)) / dt); },
  'phB-3-release'(c) { const m = val(c.q.stem, 'm_1'), M = val(c.q.stem, 'm_2'), [, , , , v, dt] = nums(c.q.stem), V = scan((x) => M * x - m * v, 0, 90)[0]; c.num(0, m * v); c.num(1, V); c.num(2, kin(m, v) + kin(M, V)); c.num(3, (M * V) / dt); },
  'phB-3-corners'(c) {
    const q = ['q_1', 'q_2', 'q_3'].map((n) => val(c.q.stem, n) * 1e-6), a = Number(/πλευρά \$([\d{},]+)\$/.exec(c.q.stem)![1].replace('{,}', '.')), P: V2[] = [[0, 0], [a, 0], [a / 2, (a * Math.sqrt(3)) / 2]];
    const U = (use: number[]) => { let s = 0; for (const i of use) for (const j of use) if (i < j) s += (K * q[i] * q[j]) / Math.hypot(P[i][0] - P[j][0], P[i][1] - P[j][1]); return s * 1000; };
    // The work of the field while q3 goes away: the force of each charge added up over 1/r.
    c.num(0, U([0, 1])); c.num(1, U([0, 1, 2])); c.num(2, 1000 * [0, 1].reduce((s, i) => s + sum(() => K * q[i] * q[2], 0, 1 / a), 0));
  },
  'phB-3-gun'(c) { const [cm, V, m, , , q] = nums(c.q.stem), d = cm / 100, a = ((V / d) * q) / m, e = go(() => a, still, (x) => x - d, 1e-4); c.num(0, V / d); c.num(1, a); c.num(2, e[1]); c.num(3, e[2] * 1000); },
  'phB-3-planet'(c) { const [R, g0, m, h] = nums(c.q.stem), f = field(g0, R, R + h); c.num(0, f); c.num(1, m * f); c.num(2, away(g0, R * 1000, R * 1000) / 1000); c.num(3, away(g0, R * 1000, (R + h) * 1000) / 1000); },
  'phB-3-piston'(c) {
    const nR = Number(/\\frac\{(\d+)\}\{R\}/.exec(c.q.stem)![1]), p = fives(c.q.stem), [t1, k, j] = nums(c.q.stem).slice(-3), a = { p, V: (nR * t1) / p }, b = { p, V: a.V * k }, e = { p: p / j, V: b.V };
    c.num(0, a.V * 1000); c.num(1, (e.p * e.V) / nR); c.num(2, walk(a, b).W + walk(b, e).W); c.num(3, (b.p * b.V) / nR / t1);
  },
  'phB-3-heater'(c) { const p = fives(c.q.stem), [v1, v2] = [...c.q.stem.matchAll(/\$(\d+)\$ L\b/g)].map((m) => Number(m[1]) / 1000).filter((_, i) => i < 2), s = walk({ p, V: v1 }, { p, V: v2 }); c.num(0, s.W); c.num(1, s.dU); c.num(2, s.Q); c.num(3, s.Q); },
  'phB-3-engine'(c) { const [h, l, Q, W, f] = nums(c.q.stem), best = 1 - l / h; assert.ok(W / Q < best, 'better than Carnot'); c.num(0, W / Q); c.num(1, Q - W); c.num(2, (W * f) / 1000); c.num(3, scan((w) => (Q - w) / Q - l / h, 0, Q)[0]); },
  'phB-4-ledge'(c) { const [M, h, m, v] = nums(c.q.stem), V = stick(m, v, M), f = fly(h, V); c.num(0, V); c.num(1, kin(m, v) - kin(m + M, V)); c.num(2, f.x); c.num(3, kin(m + M, Math.hypot(V, f.vy))); },
  'phB-4-swing'(c) {
    const [M, L, m, v] = nums(c.q.stem), V = stick(m, v, M), top = go((th) => (-g / L) * Math.sin(th), [0, V / L, 0], stops); assert.ok(top[0] < Math.PI / 2, 'the string stays stretched');
    c.num(0, V); c.num(1, kin(m, v) - kin(m + M, V)); c.num(2, Math.round((m + M) * (g + bend(L, V / L)) * 1e4) / 1e4); c.num(3, L * (1 - Math.cos(top[0])));
  },
  'phB-4-skate'(c) { const [M, m, h, v] = nums(c.q.stem), V = scan((x) => M * x - m * v, 0, 90)[0], f = fly(h, v); c.num(0, V); c.num(1, kin(m, v) + kin(M, V)); c.num(2, f.x); c.num(3, f.x + go(() => 0, [0, V, 0], until(f.t))[0]); },
  'phB-4-deflect'(c) {
    const [L, d, V, m, , , q, , , v0] = nums(c.q.stem), a = ((V / d) * q) / m, t = go(() => 0, [0, v0, 0], (x) => x - L, 1e-4)[2], e = go(() => a, still, until(t), 1e-4); assert.ok(e[0] <= d / 2 + 1e-9, 'it hits the plate');
    c.num(0, V / d); c.num(1, a); c.num(2, e[0] * 100); c.num(3, Math.hypot(v0, e[1]));
  },
  'phB-4-repel'(c) { const [gr, , , uq, , , v] = nums(c.q.stem), m = gr / 1000, q = uq * 1e-6, both = stick(m, v, m), U = kin(m, v) - 2 * kin(m, both); c.num(0, both); c.num(1, U * 1000); c.num(2, scan((r) => (K * q * q) / r - U, 0.01, 90, 20000)[0]); },
  'phB-4-satellite'(c) {
    const [h, R, g0] = nums(c.q.stem), r = (R + h) * 1000, f = field(g0, R * 1000, r), v = Math.sqrt(sum(() => f, 0, r));
    // One turn under the pull alone: it comes back on the same circle.
    let p: V2 = [r, 0], u: V2 = [0, v], t = 0; const pull = (x: V2): V2 => { const k = -field(g0, R * 1000, Math.hypot(...x)) / Math.hypot(...x); return [x[0] * k, x[1] * k]; }, dt = r / v / 20000;
    for (let was = 0; !(was < 0 && p[1] >= 0);) { was = p[1]; const a = pull(p); p = [p[0] + u[0] * dt + (a[0] * dt * dt) / 2, p[1] + u[1] * dt + (a[1] * dt * dt) / 2]; const b = pull(p); u = [u[0] + ((a[0] + b[0]) * dt) / 2, u[1] + ((a[1] + b[1]) * dt) / 2]; t += dt; assert.ok(Math.abs(Math.hypot(...p) / r - 1) < 1e-6, 'not a circle'); }
    const T = t - p[1] / v; assert.ok(Math.abs((T * v) / (2 * Math.PI * r) - 1) < 1e-6);
    c.num(0, f); c.num(1, v / 1000); c.num(2, ((2 * Math.PI * r) / v) * PI314); c.num(3, away(g0, R * 1000, r) / 1000);
  },
  'phB-4-loop'(c) {
    const p = fives(c.q.stem), V = milli(c.q.stem), T = Number(/θερμοκρασία \$(\d+)\$/.exec(c.q.stem)![1]), [x, y] = [...c.q.stem.matchAll(/γίνει \$(\d+)\$ φορές/g)].map((m) => Number(m[1]));
    const s: Gas[] = [{ p, V }, { p: x * p, V }, { p: x * p, V: y * V }, { p, V: y * V }, { p, V }], w = [0, 1, 2, 3].map((i) => walk(s[i], s[i + 1])), W = w.reduce((a, b) => a + b.W, 0), Q = w.reduce((a, b) => a + Math.max(0, b.Q), 0);
    c.num(0, Math.max(...s.map((z) => (z.p * z.V * T) / (p * V)))); c.num(1, W); c.num(2, Q); c.num(3, W / Q);
  },
  'phB-4-sudden'(c) {
    const V = milli(c.q.stem), a = { p: 1e5, V }, b = { p: 32e5, V }, e = noHeat(b, 1e5); assert.ok(c.q.stem.includes(String.raw`32\cdot 10^5`) && Math.abs(e.V / V - 8) < 1e-5, 'the volume after the expansion');
    const ab = walk(a, b), ea = walk({ p: 1e5, V: 8 * V }, a), W = Math.round(e.W * 1000) / 1000; c.num(0, ab.Q); c.num(1, W); c.num(2, ab.W + W + ea.W); c.num(3, (W + ea.W) / ab.Q);
  },
};

/* ---------- Part 2: a choice with a reason ---------- */

/** An option as a number; what it is measured with counts as 1. */
const worth = (o: string) => {
  const f = math(o)[0];
  if (!f) return Number(o.replace(',', '.').split(' ')[0]);
  return ev(f.replace(/\\(upsilon|rho|alpha)/g, 'x').replace(/[A-Zmshgtxp]/g, (l, i: number, s: string) => (s[i - 1] === '\\' || /\\[a-z]*$/.test(s.slice(0, i)) ? l : 'x')), { x: 1 });
};
type Ans = number | ((o: string) => boolean);
const says = (w: string) => (o: string) => o.startsWith(w);
const equal = (vars: Record<string, number>) => (o: string) => { const [l, r] = math(o)[0].replace(/\\upsilon_A/g, 'a').replace(/\\upsilon_B/g, 'b').replace(/W_1/g, 'a').replace(/W_2/g, 'b').split(' = '); return Math.abs(ev(l, vars) - ev(r, vars)) < 1e-9; };
const times = (s: string, unit: string) => { const m = new RegExp(`\\$(\\d*)${unit}\\$`).exec(s); assert.ok(m, `${unit} in ${s}`); return Number(m![1] || 1); };
const REASONS: Record<string, (ask: string, n: number[]) => Ans> = {
  'two-cars': (_a, [k, m]) => 1 / (k / m),
  'half-way': (_a, [u, v]) => 200 / (100 / u + 100 / v),
  tunnel: (_a, [d, , t]) => { assert.ok((d / t) * 60 > 80); return says('είναι λανθασμένος'); },
  'who-accelerates': (_a, [u, u2, t, w, w2, s]) => { assert.ok((u2 - u) / t > (w2 - w) / s); return says('το Α'); },
  'from-rest': (_a, [k]) => go(() => 2, still, until(k))[0] / go(() => 2, still, until(1))[0],
  brakes: (_a, [k]) => go(() => -5, [0, 4 * k, 0], stops)[0] / go(() => -5, [0, 4, 0], stops)[0],
  spring: (_a, [w, x, y]) => scan((b) => b / y - w / x, 0, 200)[0],
  'reverse-one': (_a, [k]) => (1 + k) / (k - 1),
  'steady-push': () => (o) => o === '$T = F$',
  'force-and-mass': (_a, [k, j]) => k / (1 / j),
  'other-planet': (_a, [k, j]) => j * (1 / k),
  'moon-push': () => says('ίση'),
  'two-heights': (_a, [k]) => fly(2 * k, 1).t / fly(2, 1).t,
  skaters: (_a, [a, b]) => (60 / a) / (60 / b),
  'thrown-ball': () => says('μόνο το βάρος'),
  'right-angle': (_a, [a, b]) => Math.hypot(a, b),
  components: (a) => { const k = /F_y = (.*?)F_x/.exec(a)![1]; return Math.atan2(k ? ev(k) : 1, 1); },
  'three-forces': (a) => { const [x, y, z] = [...a.matchAll(/\$(\d*)F\$ προς/g)].map((m) => Number(m[1] || 1)); return Math.hypot(x - y, z); },
  'pulled-aside': (_a, [d]) => { const s = (d * Math.PI) / 180; return split([Math.sin(s), Math.cos(s)], [1, 0], [0, 1])[0]; },
  'same-stop': (_a, [k]) => go(() => (-0.3 * k * g) / k, [0, 6, 0], stops)[0] / go(() => -0.3 * g, [0, 6, 0], stops)[0],
  'push-or-pull': (_a, [d]) => { const s = (d * Math.PI) / 180, acc = (up: number) => (8 * Math.cos(s) - 0.2 * (20 - up * 8 * Math.sin(s))) / 2; assert.ok(acc(1) > acc(-1)); return says('την πρώτη'); },
  'fading-force': (_a, [F, , x]) => sum((s) => F * (1 - s / x), 0, x),
  'second-stage': (_a, [k]) => (kin(1, k) - kin(1, 1)) / kin(1, 1),
  'two-shelves': (_a, [k, j]) => k / j,
  'where-k-is-u': (_a, [n]) => scan((h) => (1 - h) - n * h, 0, 1)[0],
  'two-paths': () => says('το ίδιο'),
  'two-lifts': (_a, [m, k]) => m / k,
  'with-air': (_a, [, k]) => 1 - kin(1, 1 / k) / kin(1, 1),

  'two-throws': (_a, [k]) => fly(2 * k, 3).x / fly(2, 3).x,
  'disc-points': (_a, [k]) => equal({ a: 1, b: 1 / k }),
  'faster-turn': (_a, [k]) => Math.round((bend(1, k) / bend(1, 1)) * 1e4) / 1e4,
  magnets: () => (o) => o === 'είναι μονωμένο',
  crash: (_a, [k]) => says(`${k} φορές μεγαλύτερο`),
  'same-momentum': (_a, [k]) => kin(1, 6) / kin(k, 6 / k),
  bounce: (_a, [k]) => Math.abs(-1 / k - 1),
  stick: (_a, [k]) => stick(1, 1, k),
  'lost-energy': (_a, [k]) => 1 - kin(1 + k, stick(1, 1, k)) / kin(1, 1),
  'spring-carts': (a) => { const m = /m_1 = (\d*)m\$/.exec(a)![1], x = Number(m || 1), y = Number(/m_2 = (\d+)m/.exec(a)![1]); return kin(x, 1 / x) / kin(y, 1 / y); },
  triangle: (_a, [n]) => 3 / n / 3,
  'plates-apart': (_a, [k]) => 1 / k,
  'two-particles': (a) => { const q = times(a.split('το δεύτερο')[1], 'q'), m = times(a.split('το δεύτερο')[1], 'm'); return go(() => 3, still, (x) => x - 1)[1] / go(() => (3 * q) / m, still, (x) => x - 1)[1]; },
  pull: (a) => (times(a, 'm_1(?=\\$ και \\$\\dm_2)') * times(a, 'm_2(?=\\$ που απέχουν \\$\\d)')) / Number(/\$(\d)r\$/.exec(a)![1]) ** 2,
  'weaker-field': (a) => { const k = Number(/\\frac\{g_0\}\{(\d+)\}/.exec(a)![1]); return scan((h) => field(1, 1, 1 + h) - 1 / k, 0, 20)[0]; },
  escape: (a) => away(1, 1, 1 + Number(/h = (\d+)R/.exec(a)![1])) / away(1, 1, 1),
  'both-forces': () => says('μένει ίδιος'),
  'two-steps': (_a, [x, y]) => y / (1 / x),
  'hot-air': (_a, [s, t]) => (s + 273) / (t + 273),
  'wall-hit': () => Math.abs(-1 - 1),
  'mean-energy': (_a, [s, t]) => says(`${(t + 273) / (s + 273)} φορές`),
  'two-roads': (a) => { const k = times(a.replace('(', ''), 'p'), s = { p: k, V: 1 }, e = { p: 1, V: k }; return equal({ a: walk(s, { p: k, V: k }).W + walk({ p: k, V: k }, e).W, b: walk(s, { p: 1, V: 1 }).W + walk({ p: 1, V: 1 }, e).W }); },
  'inner-energy': (_a, [, , x, y]) => x / y,
  'other-road': (_a, [q, w, w2]) => q - w + w2,
  'share-of-heat': (a) => { const s = walk({ p: 2, V: 1 }, { p: 2, V: 3 }); return (a.includes('γίνεται έργο') ? s.W : s.dU) / s.Q; },
  waste: (_a, [, k]) => k - 1,
  'too-good': () => says('παραβιάζει τον δεύτερο'),
  'carnot-limit': (_a, [h, l, e]) => says(e > 100 * (1 - l / h) ? 'είναι σίγουρα ψευδής' : 'μπορεί να είναι αληθινή'),
};
const checkReason = (q: Reason) => {
  const solve = REASONS[q.id];
  assert.ok(solve, `${q.id} has no second solution`);
  for (let seed = 1; seed <= 25; seed++) {
    const w = q.make(new Rand(seed * 53)), want = solve(w.ask, nums(w.ask)), why = `${q.id} ${seed}: ${w.ask}`;
    const agree = w.options.map((o) => (typeof want === 'number' ? Math.abs(worth(o) - want) < 1e-6 * Math.max(1, Math.abs(want)) : want(o)));
    assert.deepEqual(agree, w.options.map((_, i) => i === 0), `${why} — ${typeof want === 'number' ? want : ''} ${w.options.join(' | ')}`);
    assert.equal(w.criteria.reduce((s, c) => s + c[1], 0), 8, why);
  }
};

for (const [name, bank, checks, reasons] of [['Φυσική Α΄', PHYSICS_A, A, PHYSICS_A_REASONS], ['Φυσική Β΄', PHYSICS_B, B, PHYSICS_B_REASONS]] as const) {
  for (const m of [...bank['3'], ...bank['4']]) test(`${name}: ${m.id}, played again from the forces`, () => solveAgain({ 2: [m], 3: [], 4: [] }, checks));
  for (const q of reasons) test(`${name}: ${q.id}, every option worked out`, () => checkReason(q));
}
