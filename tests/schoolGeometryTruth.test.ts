/**
 * Are the answers of the banks «Γεωμετρία Α΄» and «Γεωμετρία Β΄» true? Each figure is built again from the numbers of the
 * question, as points of the plane, and everything asked is measured on it. A figure that cannot exist with the numbers
 * given makes the test fail. Areas come from the corners or from counting small strips.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GEOMETRY_A } from '../server/exam/school/geometryA';
import { GEOMETRY_B } from '../server/exam/school/geometryB';
import { ev, math, near, nums, scan, solveAgain, type Checker, type F } from './secondWay';

type P = [number, number];
const D = Math.PI / 180;
const add = (a: P, b: P): P => [a[0] + b[0], a[1] + b[1]], sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1]], mul = (a: P, k: number): P => [a[0] * k, a[1] * k];
const dist = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const mid = (a: P, b: P) => mul(add(a, b), 0.5);
const dot = (a: P, b: P) => a[0] * b[0] + a[1] * b[1], cross = (a: P, b: P) => a[0] * b[1] - a[1] * b[0];
/** The angle ABΓ in degrees. */
const ang = (a: P, b: P, c: P) => Math.abs(Math.atan2(cross(sub(a, b), sub(c, b)), dot(sub(a, b), sub(c, b)))) / D;
const polar = (r: number, deg: number): P => [r * Math.cos(deg * D), r * Math.sin(deg * D)];
/** Where the line AB meets the line ΓΔ. */
const meet = (a: P, b: P, c: P, d: P): P => { const u = sub(b, a), v = sub(d, c), k = cross(sub(c, a), v) / cross(u, v); assert.ok(Number.isFinite(k), 'the lines are parallel'); return add(a, mul(u, k)); };
const foot = (p: P, a: P, b: P): P => meet(p, add(p, [a[1] - b[1], b[0] - a[0]]), a, b);
const area = (...ps: P[]) => Math.abs(ps.reduce((s, p, i) => s + cross(p, ps[(i + 1) % ps.length]), 0)) / 2;
/** A, B, Γ from AB, AΓ and BΓ; fails when there is no such triangle. */
const sss = (c: number, b: number, a: number): [P, P, P] => { assert.ok(a < b + c && b < a + c && c < a + b, `no triangle with sides ${a}, ${b}, ${c}`); const x = (b * b + c * c - a * a) / (2 * c); return [[0, 0], [c, 0], [x, Math.sqrt(b * b - x * x)]]; };
/** A, B, Γ from AB, AΓ and the angle at A. */
const sas = (c: number, b: number, A: number): [P, P, P] => [[0, 0], [c, 0], polar(b, A)];
/** A, B, Γ from the angles, with AB = 1. */
const byAngles = (A: number, B: number): [P, P, P] => { assert.ok(A > 0 && B > 0 && A + B < 180, `no triangle with ${A}°, ${B}°`); const a: P = [0, 0], b: P = [1, 0]; return [a, b, meet(a, polar(1, A), b, add(b, polar(1, 180 - B)))]; };
const inner = (a: P, b: P, c: P): P => { const [x, y, z] = [dist(b, c), dist(a, c), dist(a, b)]; return mul(add(add(mul(a, x), mul(b, y)), mul(c, z)), 1 / (x + y + z)); };
const outer = (a: P, b: P, c: P): P => { const m = mid(a, b), n = mid(b, c), t = (p: P, q: P): P => [q[1] - p[1], p[0] - q[0]]; return meet(m, add(m, t(a, b)), n, add(n, t(b, c))); };
const toLine = (p: P, a: P, b: P) => Math.abs(cross(sub(b, a), sub(p, a))) / dist(a, b);
/** Area of a shape inside a box, by strips: exact enough for 6 digits with the length of each strip given. */
const strips = (len: F, a: number, b: number, n = 4000) => { let s = 0; const h = (b - a) / n; for (let i = 0; i < n; i++) for (const t of [-0.8611363115940526, -0.3399810435848563, 0.3399810435848563, 0.8611363115940526]) s += len(a + (i + 0.5 + t / 2) * h) * (Math.abs(t) > 0.5 ? 0.3478548451374538 : 0.6521451548625461) * h / 2; return s; };
/** The number after «name = » in a text. */
const val = (s: string, name: string): number => { const m = math(s).map((x) => x.split(' = ')).find((x) => x[0] === name && x.length === 2); assert.ok(m, `${name} in ${s}`); return ev(m![1].replace(/\^\\circ/, '')); };
const T = String.raw;
/** The items marked by criteria: a proof has steps that add up to its marks. */
const proofs = (c: Checker) => c.q.item.forEach((it, i) => { const k = c.q.key[i]; if (k.k !== 'written') return; assert.equal(k.criteria.reduce((s, x) => s + x.marks, 0), it.marks, c.why(i)); c.done.add(i); });
/** x where two expressions of the question are equal. */
const same = (a: string, b: string) => { const f: F = (x) => ev(a, { x }) - ev(b, { x }), r = scan(f, -50, 50); assert.equal(r.length, 1, `${a} = ${b}`); return r[0]; };
const twoOf = (s: string) => { const m = math(s).map((x) => x.split(' = ')).filter((x) => x.length === 2).map((x) => x[1]).slice(0, 2); assert.equal(m.length, 2, s); return m as [string, string]; };
const degrees = (s: string) => [...s.matchAll(/\$\(([^)]*)\)\^\\circ\$/g)].map((m) => m[1]);
const has = (part: string) => (o: string) => o.includes(part);
const order = (o: string, values: Record<string, number>) => { const p = o.replace(/\$/g, '').split(' < ').map((x) => values[x]); assert.ok(p.every((x) => x !== undefined), o); return p.every((x, i) => i === 0 || p[i - 1] < x); };
/** Common points of two circles. */
const common = (R: number, r: number, d: number) => { const eps = 1e-9; return d > R + r + eps || d < Math.abs(R - r) - eps ? 0 : Math.abs(d - R - r) < eps || Math.abs(d - Math.abs(R - r)) < eps ? 1 : 2; };

const A: Record<string, (c: Checker) => void> = {
  'geA-2-angles'(c) {
    const words: Record<string, number> = { διπλάσια: 2, τριπλάσια: 3, τετραπλάσια: 4, πενταπλάσια: 5, οκταπλάσια: 8 }, k = words[/είναι (\S+πλάσια)/.exec(c.q.ask[0])![1]], d = nums(c.q.ask[1])[0], [a, b] = degrees(c.q.ask[2]);
    c.num(0, scan((x) => x - k * (180 - x), 0, 180)[0]);
    c.num(1, scan((x) => 90 - x - x - d, 0, 90)[0]);
    const x = same(a, b), v = ev(a, { x });
    assert.ok(v > 0 && v < 180, c.why(2)); c.num(2, x); c.num(3, v);
  },
  'geA-2-parts'(c) {
    const [a, b, g] = [val(c.q.stem, T`B\Gamma`), val(c.q.stem, T`A\Gamma`), val(c.q.stem, 'AB')], [A1, B, C] = sss(g, b, a), n = new Set([a, b, g]).size;
    c.choice(0, (o) => o === ['', 'Ισόπλευρο', 'Ισοσκελές και όχι ισόπλευρο', 'Σκαληνό'][n]);
    c.num(1, dist(B, mid(B, C))); c.num(2, ang(C, foot(C, A1, B), B)); c.num(3, 2 * nums(c.q.ask[3])[0]);
  },
  'geA-2-sas'(c) {
    proofs(c);
    const b = val(c.q.stem, T`\hat{B}`), [A1, B, C] = byAngles(180 - 2 * b, b), u = mul(sub(C, B), 0.7), dl = sub(B, u), e = add(C, u);
    near(dist(A1, B), dist(A1, C), 'isosceles'); near(dist(A1, dl), dist(A1, e), 'equal');
    c.num(0, ang(A1, B, dl)); const [p, q] = twoOf(c.q.ask[2]); c.num(2, same(p, q));
  },
  'geA-2-asa'(c) {
    proofs(c);
    const [p, q] = twoOf(c.q.ask[1]), x = same(p, q), oa = ev(p, { x }), ma = val(c.q.ask[2], 'MA');
    assert.ok(oa > ma, c.why(1)); c.num(1, oa);
    const h = Math.sqrt(oa * oa - ma * ma), a: P = [h, ma], b: P = [h, -ma]; near(dist([0, 0], b), oa, 'OB'); c.num(2, dist(a, b));
  },
  'geA-2-sss'(c) {
    proofs(c);
    const [a, b] = nums(c.q.stem), w = nums(c.q.stem)[2], x = scan((t) => dist([t, 0], polar(a, w)) - b, a * Math.cos(w * D), 60)[0], B = polar(a, w), Dl = polar(a, -w), G: P = [x, 0];
    near(dist(G, Dl), b, 'ΓΔ'); assert.ok(B[0] > 0 && B[0] < x, 'convex');
    c.num(1, ang(B, [0, 0], Dl)); near(ang(B, meet([0, 0], G, B, Dl), G), 90, 'right angle'); c.choice(2, has('μεσοκάθετ'));
  },
  'geA-2-right'(c) {
    proofs(c);
    const o = nums(/O\\Lambda = \d+/.exec(c.q.stem)![0])[0], k = val(c.q.stem, 'AK'), R = Math.hypot(o, k);
    c.num(1, 2 * scan((x) => Math.hypot(o, x) - R, 0, 40)[0]); c.choice(2, (s) => s === 'Μία μόνο');
  },
  'geA-2-locus'(c) {
    const it = c.q.item[0], k = c.q.key[0] as { k: string; right: number[] }, want = ['ακτίνα', 'Μεσοκάθετος', 'Διχοτόμος'];
    assert.equal(k.k, 'match'); it.left!.forEach((l, i) => assert.ok(it.right![k.right[i]].includes(want[i]), `${l}: ${it.right![k.right[i]]}`)); c.done.add(0);
    const [p, q] = twoOf(c.q.ask[1]); c.num(1, ev(p, { x: same(p, q) })); c.num(2, nums(c.q.ask[2])[0]);
  },
  'geA-2-order'(c) {
    const [a, b, g] = nums(c.q.ask[0]); assert.equal(a + b + g, 180);
    const [A1, B, C] = byAngles(a, b); c.choice(0, (o) => order(o, { 'B\\Gamma': dist(B, C), 'A\\Gamma': dist(A1, C), AB: dist(A1, B) }));
    const [x, y, z] = nums(c.q.ask[1]), [P1, Q, R] = sss(z, y, x); c.choice(1, (o) => order(o, { '\\hat{A}': ang(Q, P1, R), '\\hat{B}': ang(P1, Q, R), '\\hat{\\Gamma}': ang(P1, R, Q) }));
    const e = nums(c.q.ask[2])[0]; c.choice(2, (o) => nums(o)[0] + (180 - e) >= 180);
  },
  'geA-2-inequality'(c) {
    const [a, b] = nums(c.q.ask[0]), ok = (x: number, y: number, z: number) => x > 0 && y > 0 && z > 0 && x < y + z && y < x + z && z < x + y;
    c.set(0, (x) => ok(a, b, x)); c.choice(1, (o) => { const [x, y, z] = nums(o); return ok(x, y, z); });
    const [p, q] = nums(c.q.ask[2]), good = [[p, p, q], [q, q, p]].filter((t) => ok(t[0], t[1], t[2])); assert.equal(good.length, 1); c.num(2, good[0][0] + good[0][1] + good[0][2]);
  },
  'geA-2-tangent'(c) {
    const w = nums(c.q.stem)[0], [R, d] = nums(c.q.ask[0]);
    c.choice(0, (o) => o.startsWith(d < R ? 'Τέμνει' : d === R ? 'Εφάπτεται' : 'Δεν'));
    const O: P = [0, 0], a = polar(1, 90 - w / 2), pt: P = [1 / Math.cos((90 - w / 2) * D), 0], b: P = [a[0], -a[1]];
    near(ang(a, pt, b), w, 'angle'); c.num(1, ang(O, a, pt)); const [p, q] = twoOf(c.q.ask[2]), v = ev(p, { x: same(p, q) }); assert.ok(v > 0); c.num(2, v); c.num(3, ang(a, pt, O));
  },
  'geA-2-circles'(c) {
    const R = val(c.q.stem, 'R'), p = val(c.q.stem, T`\rho`), d = val(c.q.ask[0], T`K\Lambda`), n = common(R, p, d);
    c.choice(0, (o) => o === (n === 2 ? 'Τέμνονται' : n === 1 ? (d > R ? 'Εφάπτονται εξωτερικά' : 'Εφάπτονται εσωτερικά') : d > R ? 'Ο ένας βρίσκεται στο εξωτερικό του άλλου' : 'Ο μικρός βρίσκεται στο εσωτερικό του μεγάλου'));
    c.num(1, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].find((x) => common(R, p, x) === 1)!); c.set(2, (x) => x > 0 && common(R, p, x) === 2, 0.5, 30); c.choice(3, (o) => o === 'Είναι μεσοκάθετός της');
  },
  'geA-2-compass'(c) { proofs(c); const a = nums(c.q.ask[1])[0]; c.choice(1, (o) => common(nums(o)[0], nums(o)[0], a) === 2); c.choice(2, has('μεσοκάθετο του')); },
  'geA-2-build'(c) {
    const a = val(c.q.ask[0], T`B\Gamma`), [, r1, r2] = nums(c.q.ask[0]), yes = common(r1, r2, a) === 2;
    c.choice(0, (o) => o === (yes ? 'Ναι, γιατί οι δύο κύκλοι τέμνονται' : 'Όχι, γιατί οι δύο κύκλοι δεν τέμνονται'));
    c.choice(1, (o) => { const [p, q] = nums(o); return p + q >= 180; }); c.choice(2, has('τρεις γωνίες'));
  },
  'geA-2-parallel'(c) {
    const f = nums(c.q.stem.split('είναι').at(-1)!)[0], a: P = [0, 0], b = polar(2, f), right: P = [1, 0];
    c.num(0, ang(a, b, sub(b, right))); c.num(1, ang(a, b, add(b, right)));
    const [p, q] = degrees(c.q.ask[2]), x = scan((t) => ev(p, { x: t }) + ev(q, { x: t }) - 180, 0, 50)[0]; assert.ok(ev(p, { x }) > 0 && ev(q, { x }) > 0); c.num(2, x); c.choice(3, has('παράλληλη'));
  },
  'geA-2-sides'(c) {
    c.num(0, 180 - nums(c.q.ask[0])[0]); const t = nums(c.q.ask[1])[0]; assert.ok(t > 90); c.num(1, t);
    const [p, q] = degrees(c.q.ask[2]), x = same(p, q); assert.ok(ev(p, { x }) > 0 && ev(p, { x }) < 90); c.num(2, x); c.num(3, scan((v) => v + 2 * v - 180, 0, 90)[0]);
  },
  'geA-2-centres'(c) {
    const a = nums(c.q.stem)[0], [A1, B, C] = byAngles(a, (180 - a) * 0.41); c.num(0, ang(B, inner(A1, B, C), C));
    const O = outer(A1, B, C); near(dist(O, A1), dist(O, C), 'περίκεντρο'); const [p, q] = twoOf(c.q.ask[1]); c.num(1, ev(p, { x: same(p, q) })); c.choice(2, has(c.q.ask[2].includes('κορυφές') ? 'μεσοκαθέτων' : 'διχοτόμων'));
  },
  'geA-2-sum'(c) {
    const [p, q, s] = nums(c.q.ask[0]), k = scan((t) => (p + q + s) * t - 180, 0, 100)[0]; c.list(0, [p * k, q * k, s * k]);
    const a = nums(c.q.ask[1])[0], [A1, B, C] = sas(1, 1, a); c.num(1, ang(A1, B, C)); const [e, u] = nums(c.q.ask[2]); assert.ok(e > u); c.num(2, 180 - u - (180 - e));
  },
  'geA-2-polygon'(c) {
    const total = (n: number) => { const p = Array.from({ length: n }, (_, i) => polar(1, (360 * i) / n)); return p.reduce((s, x, i) => s + ang(p[(i + n - 1) % n], x, p[(i + 1) % n]), 0); };
    c.num(0, total(nums(c.q.ask[0])[0])); const S = nums(c.q.ask[1])[0]; c.num(1, [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16].find((n) => Math.abs(total(n) - S) < 1e-6)!);
    const [a, b, g] = nums(c.q.ask[2]), last = total(4) - a - b - g; assert.ok(last > 0 && last < 180); c.num(2, last); const e = nums(c.q.ask[3])[0]; c.num(3, [...Array(40).keys()].slice(3).find((n) => Math.abs(180 - total(n) / n - e) < 1e-6)!);
  },
  'geA-2-parallelogram'(c) {
    const [P1, d] = nums(c.q.stem), a = val(c.q.stem, T`\hat{A}`), x = scan((t) => 2 * (t + t - d) - P1, d, 99)[0], [A1, B, Dl] = sas(x, x - d, a), C = add(B, Dl);
    c.num(0, dist(A1, B)); c.list(1, [ang(A1, B, C), ang(B, C, Dl)]); const [p, q] = twoOf(c.q.ask[2]); c.num(2, 2 * ev(p, { x: same(p, q) })); c.choice(3, (o) => o === 'Τραπέζιο');
  },
  'geA-2-special'(c) {
    c.num(0, 2 * nums(c.q.ask[0])[0]); const w = nums(c.q.ask[1])[0], a: P = [0, 0], b = polar(1, w), d = polar(1, -w); near(dist(a, add(b, d)) > 0 ? 1 : 0, 1, 'ρόμβος');
    c.num(1, ang(a, b, d)); c.num(2, ang(b, a, d)); c.choice(3, (o) => o === 'Τετράγωνο');
  },
  'geA-2-middle'(c) {
    proofs(c);
    const [A1, B, C] = sss(val(c.q.stem, 'AB'), val(c.q.stem, T`A\Gamma`), val(c.q.stem, T`B\Gamma`)), [d, e, z] = [mid(A1, B), mid(A1, C), mid(B, C)];
    c.num(0, dist(d, e)); c.num(1, dist(d, e) + dist(e, z) + dist(z, d)); near(dist(mid(d, z), mid(e, B)), 0, 'parallelogram'); c.num(3, nums(c.q.ask[3])[1] / 2);
  },
  'geA-2-centroid'(c) {
    const m = nums(c.q.stem.split(T`A\Delta = `)[1])[0], te = nums(c.q.stem.split(T`\Theta E = `)[1])[0];
    // Θ at the origin, A at a distance u on one side and Δ on the other; the medians fix the rest.
    const u = scan((x) => { const A1: P = [x, 0], B: P = [-0.3 * x - 1, 2], C = mul(add(A1, B), -1); return dist(A1, mid(B, C)) - m; }, 0.1, 60)[0]; c.num(0, u); c.num(1, m - u);
    const y = scan((x) => { const B: P = [0, x], E: P = mul(B, -0.5); return dist([0, 0], E) - te; }, 0.1, 60)[0]; c.num(2, y + te);
    c.choice(3, (o) => o.startsWith(c.q.ask[3].includes('οξυγώνιο') ? 'Στο εσωτερικό' : c.q.ask[3].includes('αμβλυγώνιο') ? 'Στο εξωτερικό' : 'Στην κορυφή'));
  },
  'geA-2-median'(c) {
    const a = val(c.q.stem, T`B\Gamma`), g = val(c.q.stem, T`\hat{\Gamma}`), A1: P = [0, 0], B: P = [a * Math.sin(g * D), 0], C: P = [0, a * Math.cos(g * D)], M = mid(B, C);
    c.num(0, dist(A1, M)); c.num(1, ang(A1, M, B)); const b = nums(c.q.ask[2]).at(-1)!, h = scan((x) => x * Math.sin(30 * D) - b, 0, 90)[0]; c.num(2, dist(A1, mid([b, 0], [0, h * Math.cos(30 * D)])));
  },
  'geA-2-trapezium'(c) {
    const b = val(c.q.stem, 'AB'), B1 = val(c.q.stem, T`\Gamma\Delta`), g = val(c.q.stem, T`\hat{\Delta}`), k = (B1 - b) / 2, h = k * Math.tan(g * D), Dl: P = [0, 0], C: P = [B1, 0], A1: P = [k, h], B: P = [k + b, h];
    c.num(0, dist(mid(A1, Dl), mid(B, C))); c.num(1, dist(mid(A1, C), mid(B, Dl))); c.num(2, ang(B, C, Dl)); c.num(3, ang(Dl, A1, B));
  },
  'geA-3-heights'(c) {
    proofs(c);
    const [A1, B, C] = sas(1, 1, nums(c.q.stem)[0]), d = foot(B, A1, C), e = foot(C, A1, B), H = meet(B, d, C, e); near(dist(B, d), dist(C, e), 'heights'); near(dist(H, B), dist(H, C), 'isosceles');
    assert.ok(Math.max(ang(A1, B, C), ang(B, A1, C)) < 90, 'acute'); c.num(1, ang(B, H, C)); c.num(3, ang(A1, meet(A1, H, B, C), B));
  },
  'geA-3-incentre'(c) {
    proofs(c);
    const g = val(c.q.stem, 'AB'), b = val(c.q.stem, T`A\Gamma`), w = val(c.q.stem, T`\hat{B}`), x = scan((t) => dist(polar(g, w), [t, 0]) - b, 0.01, 60)[0], B: P = [0, 0], C: P = [x, 0], A1 = polar(g, w), I = inner(A1, B, C), d = meet(A1, B, I, add(I, [1, 0])), e = meet(A1, C, I, add(I, [1, 0]));
    c.num(0, ang(d, I, B)); near(dist(d, e), dist(B, d) + dist(C, e), 'ΔΕ'); c.num(2, dist(A1, d) + dist(d, e) + dist(e, A1)); near(toLine(I, A1, B), toLine(I, B, C), 'distances'); c.num(3, nums(c.q.ask[3])[0]);
  },
  'geA-3-trisect'(c) {
    proofs(c);
    const ag = val(c.q.stem, T`A\Gamma`), dm = val(c.q.stem, T`\Delta M`), A1: P = [0, 0], C: P = [ag, 0], K: P = [ag / 3, 0];
    // K cuts ΔM in 2 : 1; any slope will do.
    const M = add(K, polar(dm / 3, 70)), Dl = sub(K, polar((2 * dm) / 3, 70)), B = mul(M, 2), N = mid(C, Dl); near(dist(add(B, Dl), C), 0, 'parallelogram'); near(dist(Dl, M), dm, 'ΔΜ');
    const k = meet(Dl, M, A1, C), l = meet(N, B, A1, C); c.num(1, dist(N, B)); near(dist(A1, k), dist(l, C), 'equal'); c.num(3, dist(k, l));
  },
  'geA-3-middles'(c) {
    const p = val(c.q.stem, T`A\Gamma`), q = val(c.q.stem, T`B\Delta`), build = (p: number, q: number, w: number) => { const A1: P = [0, 0], C: P = [p, 0], X: P = [0.4 * p, 0], B = add(X, polar(0.45 * q, w)), d = add(X, polar(0.55 * q, w + 180)); return [mid(A1, B), mid(B, C), mid(C, d), mid(d, A1)]; };
    const [e, z, h, t] = build(p, q, 65); c.num(0, dist(e, z)); c.num(1, dist(e, z) + dist(z, h) + dist(h, t) + dist(t, e));
    for (const i of [2, 3, 4]) {
      const right = c.q.ask[i].includes('perp'), eq = c.q.ask[i].includes(T`$A\Gamma = B\Delta$`), [E, Z, H] = build(5, eq ? 5 : 7, right ? 90 : 65), rhomb = Math.abs(dist(E, Z) - dist(Z, H)) < 1e-9, rect = Math.abs(ang(E, Z, H) - 90) < 1e-9;
      c.choice(i, (o) => o === (rhomb && rect ? 'Τετράγωνο' : rhomb ? 'Ρόμβος, αλλά όχι τετράγωνο' : 'Ορθογώνιο, αλλά όχι τετράγωνο'));
    }
  },
  'geA-3-thirty'(c) {
    proofs(c);
    const a = val(c.q.stem, T`B\Gamma`), A1: P = [0, 0], B: P = [a * Math.cos(30 * D), 0], C: P = [0, a * Math.sin(30 * D)], M = mid(B, C), d = foot(A1, B, C); near(dist(A1, M), dist(A1, C), 'equilateral');
    c.num(0, dist(A1, C)); c.num(1, dist(d, C)); c.num(2, ang(d, A1, M));
  },
  'geA-3-sixty'(c) {
    proofs(c);
    const b = val(c.q.stem, 'AB'), l = nums(/A\\Delta = B\\Gamma = \d+/.exec(c.q.stem)![0])[0], Dl: P = [0, 0], A1 = polar(l, 60), B = add(A1, [b, 0]), C = add(B, polar(l, -60)); near(C[1], 0, 'on the base');
    c.num(0, dist(Dl, foot(A1, Dl, C))); c.num(1, dist(Dl, C)); c.num(2, dist(mid(A1, Dl), mid(B, C)));
  },
  'geA-3-tangents'(c) {
    proofs(c);
    const [R, w] = nums(c.q.stem), O: P = [0, 0], x = scan((t) => 2 * Math.asin(R / t) - w * D, R * 1.01, 90)[0], pt: P = [x, 0], a = polar(R, Math.acos(R / x) / D), b: P = [a[0], -a[1]]; near(ang(O, a, pt), 90, 'tangent');
    c.num(0, ang(a, O, b)); c.num(1, dist(pt, O)); near(dist(a, b), dist(pt, a), 'equilateral'); c.num(3, dist(a, mid(pt, O)));
  },
  'geA-3-touching'(c) {
    proofs(c);
    const [R, p] = nums(c.q.stem), K: P = [0, R], x = scan((t) => dist(K, [t, p]) - R - p, 0.1, 90)[0], L: P = [x, p], a = add(K, mul(sub(L, K), R / (R + p))), B: P = [0, 0], G: P = [x, 0], M = meet(a, add(a, [L[1] - K[1], K[0] - L[0]]), B, G);
    c.num(0, dist(K, L)); near(dist(M, a), val(c.q.ask[2], 'AM'), 'AM of the figure'); c.num(2, dist(B, G)); near(dist(M, B), dist(M, G), 'middle'); c.num(3, ang(B, a, G));
  },
  'geA-4-river'(c) {
    proofs(c);
    const [a, w] = nums(c.q.stem), M: P = [a, 0], G: P = [2 * a, -w], t = meet(G, M, [0, 0], [0, 1]); c.num(1, dist(t, [0, 0])); c.set(2, (x) => x > w - a && x < w + a, 0, 80); assert.ok(dist(M, G) > w - a && dist(M, G) < w + a);
  },
  'geA-4-well'(c) {
    proofs(c);
    const [p, q, s] = nums(c.q.stem), [A1, B, C] = sss(p, q, s); near(ang(B, A1, C), 90, 'right'); const O = outer(A1, B, C); near(dist(O, mid(B, C)), 0, 'middle'); c.choice(0, has('μεσοκαθέτων')); c.num(2, dist(O, A1));
    const t = nums(c.q.ask[3])[0]; c.choice(3, (o) => o === 'Δύο'); assert.ok(t > 0);
  },
  'geA-4-tiles'(c) {
    const n = nums(c.q.ask[0])[0], p = Array.from({ length: 3 }, (_, i) => polar(1, (360 * i) / n)), w = ang(p[0], p[1], p[2]); c.num(0, w); assert.ok(Math.abs(360 / w - Math.round(360 / w)) > 1e-6, 'does not tile'); c.choice(1, has('δεν διαιρείται')); c.num(2, 360 / (c.q.ask[2].includes('εξάγωνα') ? 120 : 90)); c.num(3, (360 - 2 * 90) / 60);
  },
  'geA-4-inside'(c) {
    proofs(c);
    const s = nums(c.q.stem)[0], out = c.q.stem.includes('εξωτερικό'), A1: P = [0, 0], B: P = [s, 0], C: P = [s, s], d: P = [0, s], e: P = [s / 2, (out ? -1 : 1) * s * Math.sin(60 * D)];
    c.num(0, ang(d, A1, e)); c.num(1, ang(A1, d, e)); near(dist(e, d), dist(e, C), 'equal'); near(dist(e, B), s, 'equilateral'); c.num(3, ang(d, e, C));
  },
  'geA-4-mirrors'(c) {
    const [t, a] = nums(c.q.stem), O: P = [0, 0], A1: P = [1, 0], B = meet(A1, add(A1, polar(1, 180 - a)), O, polar(1, t)); assert.ok(dot(B, polar(1, t)) > 0); c.num(0, ang(A1, B, O)); c.num(1, ang(add(A1, polar(1, a)), A1, B));
    // The last ray against the first, for any angle of the mirrors: parallel only when they are perpendicular.
    const turn = (w: number) => { const mirror = (v: P, d: number): P => { const u = polar(1, d); return sub(mul(u, 2 * dot(u, v)), v); }; return cross(polar(1, 180 + 40), mirror(mirror(polar(1, 180 + 40), 0), w)); }; c.num(2, scan(turn, 45, 135)[0]);
  },
  'geA-4-ladder'(c) {
    const l = nums(c.q.stem)[0], at = (w: number) => { const a: P = [0, l * Math.sin(w * D)], b: P = [l * Math.cos(w * D), 0]; return { a, b, m: mid(a, b) }; }; for (const w of [20, 50, 75]) c.num(0, dist(at(w).m, [0, 0])); c.choice(1, has('κέντρο το $O$'));
    const w = nums(c.q.ask[2])[0], q = at(w); c.num(2, c.q.ask[2].includes('$OB$') ? q.b[0] : q.a[1]); const g = at(nums(c.q.ask[3])[0]); c.num(3, ang(g.b, [0, 0], g.m));
  },
  'geA-4-beams'(c) { proofs(c); const [a, b] = nums(c.q.stem), at = (k: number) => a + ((b - a) * k) / 4; c.num(1, at(2)); c.list(2, [at(1), at(3)]); c.num(3, at(1) + at(2) + at(3)); },
  'geA-4-bisectors'(c) {
    proofs(c);
    const [A1, B, d] = sas(val(c.q.stem, 'AB'), val(c.q.stem, T`A\Delta`), val(c.q.stem, T`\hat{A}`)), C = add(B, d), w = ang(B, A1, d), e = meet(A1, polar(1, w / 2), d, C); near(dist(d, e), dist(d, A1), 'isosceles'); c.num(1, dist(e, C)); c.num(2, ang(A1, e, B)); c.choice(3, (o) => o === 'Ορθογώνιο');
  },
};

const S3 = Math.sqrt(3);
const kind = (a: number, b: number, c: number) => { const [A1, B, C] = sss(c, b, a), m = Math.max(ang(B, A1, C), ang(A1, B, C), ang(A1, C, B)); return Math.abs(m - 90) < 1e-9 ? 'Ορθογώνιο' : m > 90 ? 'Αμβλυγώνιο' : 'Οξυγώνιο'; };
const greek = (s: string, l: string) => val(s, `\\${l}`);
const half = (R: number): F => (x) => Math.sqrt(Math.max(0, R * R - x * x));
const B: Record<string, (c: Checker) => void> = {
  'geB-2-measure'(c) { const [a, b, u] = nums(c.q.stem); c.num(0, a / u); c.num(1, a / b); c.num(2, a / (u * (c.q.ask[2].includes('τετραπλάσιο') ? 4 : 2))); c.choice(3, (o) => /βάρος|θερμοκρασία|διάρκεια/.test(o)); },
  'geB-2-proportion'(c) { const [a, b, g] = nums(c.q.ask[0]); c.num(0, scan((x) => a * x - b * g, 0.1, 200)[0]); const [u, v] = nums(c.q.ask[1]); c.num(1, scan((x) => x * x - u * v, 0, 100)[0]); const [t, p, q] = nums(c.q.ask[2]), x = scan((y) => y * q - p * (t - y), 0, 200)[0]; assert.ok(x < t - x); c.list(2, [x, t - x]); },
  'geB-2-divide'(c) { const L = nums(c.q.stem)[0], lam = ev(math(c.q.stem).find((x) => x.includes('MA'))!.split(' = ').at(-1)!), m = scan((x) => x - lam * (L - x), 0, L)[0], n = scan((x) => x - lam * (x - L), L, 900, )[0]; assert.ok(lam > 1); c.num(0, m); c.num(1, n - L); c.num(2, n - m); },
  'geB-2-thales'(c) {
    const ad = val(c.q.stem, T`A\Delta`), db = val(c.q.stem, T`\Delta B`), ae = val(c.q.stem, 'AE'), a = val(c.q.stem, T`B\Gamma`), ag = scan((x) => ae / x - ad / (ad + db), 0.5, 60)[0], [A1, B1, C] = sss(ad + db, ag, a), d = mul(B1, ad / (ad + db)), e = meet(d, add(d, sub(C, B1)), A1, C);
    near(dist(A1, e), ae, 'AE'); c.num(0, dist(e, C)); c.num(1, dist(d, e)); const z = mul(B1, val(c.q.ask[2], 'AZ') / dist(A1, B1)), h = mul(C, val(c.q.ask[2], 'AH') / ag), par = Math.abs(cross(sub(z, h), sub(B1, C))) < 1e-9; c.choice(2, (o) => o === (par ? 'Ναι, γιατί χωρίζουν τις δύο πλευρές σε μέρη ανάλογα' : 'Όχι, γιατί οι λόγοι δεν είναι ίσοι'));
  },
  'geB-2-similar'(c) {
    const s = [val(c.q.stem, 'AB'), val(c.q.stem, T`B\Gamma`), val(c.q.stem, T`\Gamma\Delta`), val(c.q.stem, T`\Delta A`)], k = val(c.q.stem, "A'B'") / s[0], w = val(c.q.stem, T`\hat{B}`), B1: P = [0, 0], A1: P = [s[0], 0], C = polar(s[1], w); sss(dist(A1, C), s[3], s[2]);
    c.num(0, k); c.num(1, s[2] * k); c.num(2, (dist(A1, B1) + s[1] + s[2] + s[3]) * k); c.num(3, w);
  },
  'geB-2-criteria'(c) {
    const s = c.q.stem, ab = val(s, 'AB'), ag = val(s, T`A\Gamma`), bg = val(s, T`B\Gamma`), de = val(s, T`\Delta E`), dz = val(s, T`\Delta Z`), byAngle = s.includes('hat'), k = de / ab, [A1, B1, C] = sss(ab, ag, bg); near(dz / ag, k, 'ratio'); if (byAngle) near(ang(B1, A1, C), val(s, T`\hat{A}`), 'angle'); else near(val(s, 'EZ') / bg, k, 'ratio');
    const [p, q, r] = sss(de, dz, k * bg); c.choice(0, (o) => o === (byAngle ? 'Έχουν δύο πλευρές ανάλογες και τις περιεχόμενες γωνίες ίσες.' : 'Έχουν τις πλευρές τους ανάλογες μία προς μία.')); c.num(1, k); c.num(2, dist(p, q) + dist(q, r) + dist(r, p)); c.num(3, toLine(p, q, r) / toLine(A1, B1, C));
  },
  'geB-2-shadow'(c) { const [h, s, S1] = nums(c.q.stem), sun = Math.atan2(h, s); c.choice(0, has('ακτίνες του ήλιου')); c.num(1, S1 * Math.tan(sun)); c.num(2, nums(c.q.ask[2])[0] / Math.tan(sun)); },
  'geB-2-project'(c) { const g = val(c.q.stem, 'AB'), a = val(c.q.stem, T`B\Gamma`), A1: P = [0, 0], B1: P = [g, 0], C: P = [0, Math.sqrt(a * a - g * g)], d = foot(A1, B1, C); c.num(0, dist(B1, d)); c.num(1, dist(C, d)); c.num(2, dist(A1, d)); near(dist(foot(C, A1, B1), A1), 0, 'projection'); c.choice(3, (o) => o === 'Το σημείο $A$'); },
  'geB-2-pythagoras'(c) { const a = val(c.q.stem, 'AB'), b = val(c.q.stem, T`B\Gamma`), e = val(c.q.stem, T`\Gamma E`), f = val(c.q.stem, 'AE'), A1: P = [0, 0], B1: P = [a, 0], C: P = [a, b], [p, q, r] = sss(dist(A1, C), f, e), right = Math.abs(ang(p, q, r) - 90) < 1e-6; c.num(0, dist(A1, C)); c.num(1, dist(A1, foot(B1, A1, C))); c.choice(2, (o) => o.includes('AE^2') && o.startsWith(right ? 'Ναι' : 'Όχι')); },
  'geB-2-construct'(c) { const [a, b] = nums(c.q.stem), t = c.q.ask[0].includes('alpha^2'); c.choice(0, (o) => o.startsWith(t ? 'Ορθογώνιο τρίγωνο με υποτείνουσα' : 'Ορθογώνιο τρίγωνο όπου')); c.num(1, dist([a, 0], [0, b])); c.num(2, scan((x) => Math.hypot(x, b) - a, 0, 40)[0]); c.num(3, half((a + b) / 2)((a - b) / 2)); },
  'geB-2-kind'(c) { const g = val(c.q.stem, 'AB'), b = val(c.q.stem, T`A\Gamma`), a = val(c.q.stem, T`B\Gamma`), [A1, B1, C] = sss(g, b, a), d = foot(B1, A1, C); c.choice(0, (o) => o === kind(a, b, g)); c.num(1, dist(A1, d)); c.num(2, dist(B1, d)); },
  'geB-2-cosine'(c) { const b = greek(c.q.stem, 'beta'), g = greek(c.q.stem, 'gamma'), [A1, B1, C] = sas(g, b, val(c.q.stem, T`\hat{A}`)), a = dist(B1, C); c.num(0, a); c.num(1, Math.cos(ang(A1, B1, C) * D)); c.choice(2, (o) => o === kind(a, b, g)); },
  'geB-2-pieces'(c) { c.num(0, nums(c.q.ask[0])[0] - 2); c.num(1, nums(c.q.ask[1]).reduce((s, x) => s + x, 0)); const [a, b] = nums(c.q.ask[2]); c.num(2, scan((x) => x * x - a * b, 0, 60)[0]); const k = nums(c.q.ask[3])[0]; c.num(3, area([0, 0], [k, 0], [k, k], [0, k])); },
  'geB-2-area'(c) {
    const [G, g, h] = nums(c.q.ask[0]); c.num(0, area([0, 0], [G, 0], [g + 1, h], [1, h])); const n = nums(c.q.ask[1]), [p, q, , hq] = n; assert.ok(hq < p, 'the height is shorter than the side'); const B1: P = [q, 0], d: P = [Math.sqrt(p * p - hq * hq), hq]; c.num(1, toLine(B1, [0, 0], d));
    const [E, d1] = nums(c.q.ask[2]); c.num(2, scan((x) => area([d1 / 2, 0], [0, x / 2], [-d1 / 2, 0], [0, -x / 2]) - E, 0.1, 90)[0]); const s = nums(c.q.ask[3])[0]; c.num(3, area(...sss(s, s, s)));
  },
  'geB-2-heron'(c) { const a = greek(c.q.stem, 'alpha'), b = greek(c.q.stem, 'beta'), g = greek(c.q.stem, 'gamma'), t = sss(g, b, a); c.num(0, area(...t)); c.num(1, toLine(inner(...t), t[0], t[1])); c.num(2, dist(outer(...t), t[0])); c.num(3, toLine(t[1], t[0], t[2])); },
  'geB-2-compare'(c) {
    const [p, q, E] = nums(c.q.ask[0]), tri = (k: number) => area([0, 0], [3 * k, 0], [k, 2 * k]); c.num(0, E * (tri(q) / tri(p))); assert.ok(p < q);
    const m = nums(c.q.ask[1])[0], e1 = nums(c.q.ask[1])[1], top: P = [0.3, 1]; c.num(1, (e1 * area(top, [1, 0], [1 + m, 0])) / area(top, [0, 0], [1, 0]));
    const [, b, g, b2, g2] = nums(c.q.ask[2]); c.num(2, area(...sas(b, g, 70)) / area(...sas(b2, g2, 110)));
  },
  'geB-2-regular'(c) { const [w, l] = nums(c.q.stem), n = [...Array(40).keys()].slice(3).find((k) => Math.abs(ang(polar(1, 0), polar(1, 360 / k), polar(1, 720 / k)) - w) < 1e-6)!; c.num(0, n); const R = l / dist(polar(1, 0), polar(1, 360 / n)); c.num(1, ang(polar(R, 0), [0, 0], polar(R, 360 / n))); c.num(2, n * l); c.num(3, dist(polar(R * nums(c.q.ask[3])[0], 0), polar(R * nums(c.q.ask[3])[0], 360 / n))); },
  'geB-2-arc'(c) { const R = nums(c.q.stem)[0], len = (deg: number) => { let s = 0; for (let i = 0; i < 20000; i++) s += dist(polar(R, (deg * i) / 20000), polar(R, (deg * (i + 1)) / 20000)); return s; }; c.num(0, len(360)); const m = nums(c.q.ask[1])[0]; c.num(1, len(m)); c.num(2, len(m) / R); c.num(3, (ev(math(c.q.ask[3])[0]) / len(1))); },
  'geB-2-sector'(c) {
    const [R, m] = nums(c.q.stem), h = R * Math.cos((m / 2) * D), y = R * Math.sin((m / 2) * D); c.num(0, 4 * strips((t) => half(R)(R * Math.sin(t)) * R * Math.cos(t), 0, Math.PI / 2));
    const seg = strips((v) => half(R)(v) - h, -y, y); c.num(2, seg); c.num(1, seg + area([0, 0], [h, y], [h, -y]));
  },
  'geB-3-trapezium'(c) { proofs(c); const b = val(c.q.stem, T`A\Delta`), G = val(c.q.stem, T`B\Gamma`), h = nums(c.q.stem)[2], B1: P = [0, 0], C: P = [G, 0], A1: P = [1.3, h], d: P = [1.3 + b, h], O = meet(A1, C, B1, d); c.num(1, dist(O, A1) / dist(O, C)); c.num(2, area(A1, B1, C, d)); c.num(3, area(O, A1, d) / area(O, B1, C)); c.num(4, area(O, B1, C)); },
  'geB-3-heights'(c) { proofs(c); const g = val(c.q.stem, 'AB'), b = val(c.q.stem, T`A\Gamma`), ad = val(c.q.stem, T`A\Delta`), [A1, B1, C] = sas(g, b, Math.acos(ad / g) / D), d = foot(B1, A1, C), e = foot(C, A1, B1); assert.ok(kind(dist(B1, C), b, g) === 'Οξυγώνιο', 'acute'); near(dist(A1, d), ad, 'ΑΔ'); c.num(1, dist(A1, e)); near(ang(A1, d, e), ang(A1, B1, C), 'similar'); c.num(3, area(A1, d, e) / area(A1, B1, C)); },
  'geB-3-right'(c) { proofs(c); const p = val(c.q.stem, T`B\Delta`), q = val(c.q.stem, T`\Delta\Gamma`), h = scan((x) => ang([-p, 0], [0, x], [q, 0]) - 90, 0.5, 900)[0], B1: P = [-p, 0], C: P = [q, 0], A1: P = [0, h]; c.num(0, h); c.list(1, [dist(A1, B1), dist(A1, C)]); c.num(2, area(A1, B1, C)); c.num(3, toLine(inner(A1, B1, C), B1, C)); },
  'geB-3-cut'(c) { const E = nums(c.q.stem)[0], a = val(c.q.stem, T`B\Gamma`), lam = val(c.q.stem, T`\frac{A\Delta}{\Delta B}`), B1: P = [0, 0], C: P = [a, 0], A1: P = [0.4 * a, (2 * E) / a], d = add(A1, mul(sub(B1, A1), lam / (1 + lam))), e = meet(d, add(d, [1, 0]), A1, C); c.num(0, dist(d, e)); c.num(1, area(A1, d, e)); c.num(2, area(d, B1, C, e)); c.num(3, area(d, B1, e)); },
  'geB-3-hexagon'(c) { const R = nums(c.q.stem)[0], h = [0, 1, 2, 3, 4, 5].map((i) => polar(R, 60 * i)); c.num(0, dist(h[0], h[1])); c.num(1, toLine([0, 0], h[0], h[1])); c.num(2, area(...h)); c.num(3, 6 * strips((v) => half(R)(v) - R * Math.cos(30 * D), -R / 2, R / 2)); },
  'geB-3-rhombus'(c) { const x = val(c.q.stem, T`A\Gamma`) / 2, y = val(c.q.stem, T`B\Delta`) / 2, A1: P = [-x, 0], B1: P = [0, y], C: P = [x, 0], d: P = [0, -y]; c.num(0, dist(A1, B1)); c.num(1, area(A1, B1, C, d)); c.num(2, toLine(C, A1, B1)); c.num(3, dist(A1, foot([0, 0], A1, B1))); },
  'geB-3-cosine'(c) { const t = sas(greek(c.q.stem, 'gamma'), greek(c.q.stem, 'beta'), val(c.q.stem, T`\hat{A}`)); c.num(0, dist(t[1], t[2])); c.num(1, area(...t)); c.num(2, dist(outer(...t), t[0])); c.num(3, toLine(inner(...t), t[0], t[1])); },
  'geB-3-tangent'(c) { proofs(c); const [R, p] = nums(c.q.stem), K: P = [0, R], x = scan((t) => dist(K, [t, p]) - R - p, 0.1, 90)[0]; c.num(1, x); near(x * x, 4 * R * p, 'the proof'); c.num(2, area(K, [0, 0], [x, 0], [x, p])); c.num(3, dist(K, [x, 0])); },
  'geB-3-quarter'(c) {
    const a = nums(c.q.stem)[0], arc = strips(() => a, 0, Math.PI / 2, 10), out = strips((t) => (a - a * Math.cos(t)) * a * Math.cos(t), 0, Math.PI / 2); c.num(0, arc); c.num(1, out); c.num(2, 2 * a + arc);
    // The lens: between the two arcs, along the diagonal BΔ.
    const l = a / Math.SQRT2; c.num(3, 2 * strips((v) => half(a)(v) - l, -l, l));
  },
  'geB-3-scale'(c) { const [p, q, S1] = nums(c.q.stem), k = p / q; c.num(0, k); c.num(1, area([0, 0], [k, 0], [k, k], [0, k])); const y = scan((x) => x + k * k * x - S1, 0, 900)[0]; c.list(2, [S1 - y, y]); const l = nums(c.q.ask[3])[0]; assert.ok(l < p / 2, 'a side is less than half the perimeter'); c.num(3, l / k); },
  'geB-4-stadium'(c) {
    const [L, d] = nums(c.q.stem), round = (w: number) => 2 * L + strips(() => d / 2 + w, 0, 2 * Math.PI, 10); c.num(0, round(0)); c.num(1, L * d + 2 * strips((t) => (d / 2) ** 2 * 2 * Math.cos(t) ** 2, 0, Math.PI / 2)); c.num(2, round(nums(c.q.ask[2])[0]) - round(0)); const more = ev(math(c.q.ask[3])[0]); c.num(3, scan((w) => round(w) - round(0) - more, 0, 60, 600)[0]);
  },
  'geB-4-belt'(c) { const R = nums(c.q.stem)[0], t = sss(2 * R, 2 * R, 2 * R); c.num(0, area(...t)); c.num(1, area(...t) - 3 * strips((v) => R * R / 2 + 0 * v, 0, 60 * D, 10)); c.num(2, 3 * dist(t[0], t[1]) + 3 * strips(() => R, 0, 120 * D, 10)); assert.ok(area(...t) > R * R * S3 - 1e-6); },
  'geB-4-goat'(c) {
    const [a, b] = nums(c.q.stem), l = nums(c.q.ask[0])[0], R = nums(c.q.ask[1])[0]; assert.ok(l < Math.min(a, b) && R < b && R - a < b, 'the rope');
    // Polar strips round the corner: 270° free, then what is left of the rope round the next corners.
    const reach = (r: number) => [a, b].reduce((s, w) => s + (r > w ? strips(() => (r - w) ** 2 / 2, 0, Math.PI / 2, 10) : 0), strips(() => r * r / 2, 0, 1.5 * Math.PI, 10)), walk = (r: number) => [a, b].reduce((s, w) => s + (r > w ? strips(() => r - w, 0, Math.PI / 2, 10) : 0), strips(() => r, 0, 1.5 * Math.PI, 10));
    c.num(0, reach(l)); c.num(1, reach(R)); c.num(2, walk(R));
  },
  'geB-4-fold'(c) { const a = val(c.q.stem, 'AB'), b = val(c.q.stem, T`B\Gamma`), B1: P = [0, 0], A1: P = [0, a], C: P = [b, 0], d: P = [b, a], O = mid(A1, C), n: P = [-(C[1] - A1[1]), C[0] - A1[0]], e = meet(O, add(O, n), B1, C), z = meet(O, add(O, n), A1, d); assert.ok(e[0] > 0 && e[0] < b); c.num(0, dist(A1, e)); c.num(1, area(A1, B1, e)); c.num(2, dist(e, z)); },
  'geB-4-tower'(c) { const [p, m, Dd, m2] = nums(c.q.stem), x = scan((t) => p * (t + m) / m - p * (t + Dd + m2) / m2, 0.1, 900)[0], H = p * (x + m) / m; c.num(0, H / p); c.num(1, H); c.num(2, x); const y = nums(c.q.ask[3])[0]; c.num(3, scan((t) => p * (y + t) / t - H, 0.05, 90)[0]); },
  'geB-4-field'(c) { const a = val(c.q.stem, T`B\Gamma`), b = val(c.q.stem, T`A\Gamma`), g = val(c.q.stem, 'AB'), pct = Number(/\$(\d+)\\%\$/.exec(c.q.stem)![1]) / 100, [A1, B1, C] = sss(g, b, a), at = (k: number): [P, P] => [mul(B1, k), mul(C, k)], k = scan((t) => area(A1, ...at(t)) - pct * area(A1, B1, C), 0, 1)[0]; c.num(0, area(A1, B1, C)); c.num(1, dist(A1, at(k)[0])); c.num(2, dist(...at(k))); c.num(3, area(A1, B1, C) - area(A1, ...at(k))); },
  'geB-4-ring'(c) { const ab = nums(c.q.stem)[0], R = nums(c.q.ask[1])[0], d = half(R)(ab / 2), m = nums(c.q.ask[2])[0], ring = (deg: number) => strips(() => (R * R - d * d) / 2, 0, deg * D, 10); c.num(0, ring(360)); c.num(1, d); c.num(2, ring(m)); },
};

for (const [name, bank, checks] of [['Γεωμετρία Α΄', GEOMETRY_A, A], ['Γεωμετρία Β΄', GEOMETRY_B, B]] as const)
  for (const m of [...bank['2'], ...bank['3'], ...bank['4']]) test(`${name}: ${m.id}, measured on the figure`, () => solveAgain({ 2: [m], 3: [], 4: [] }, checks));
