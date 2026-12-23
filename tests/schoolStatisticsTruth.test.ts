/**
 * Are the answers of the bank «Μαθηματικά (Ανθρωπιστικών Σπουδών)» true? Every probability is found again by
 * writing down all the cases, and every measure from the table or the list as the student sees it.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STATISTICS_C } from '../server/exam/school/statisticsC';
import { near, nums, scan, solveAgain, type Checker, type F } from './secondWay';

const table = (c: Checker) => c.q.item[0].table!;
const cells = (row: string[]) => row.slice(1).map((x) => Number(x.replace(',', '.')));
/** The list of numbers in a text: «12, 15, 9». */
const values = (s: string) => /\d+(?:, \d+){4,}/.exec(s)![0].split(', ').map(Number);
const mean = (v: number[]) => { let s = 0; for (const x of v) s += x; return s / v.length; };
const variance = (v: number[]) => mean(v.map((x) => x * x)) - mean(v) ** 2;
const sorted = (v: number[]) => v.slice().sort((a, b) => a - b);
/** The middle, by taking away the smallest and the largest again and again. */
const median = (v: number[]): number => { const s = sorted(v); while (s.length > 2) { s.pop(); s.shift(); } return mean(s); };
const halves = (v: number[]) => { const s = sorted(v), h = Math.floor(s.length / 2); return [median(s.slice(0, h)), median(s.slice(s.length - h))]; };
const most = (v: number[]) => { const k = (x: number) => v.filter((y) => y === x).length, top = Math.max(...v.map(k)), all = new Set(v.filter((x) => k(x) === top)); assert.equal(all.size, 1, 'one most common value'); return [...all][0]; };
/** Every choice of k things out of a list, the order not counting. */
const choose = <X>(v: X[], k: number): X[][] => (k === 0 ? [[]] : v.flatMap((x, i) => choose(v.slice(i + 1), k - 1).map((rest) => [x, ...rest])));
/** Every way to put k different things in a row. */
const rows = <X>(v: X[], k: number): number => (k === 0 ? 1 : v.reduce((s, _, i) => s + rows(v.filter((__, j) => j !== i), k - 1), 0));
const upTo = (k: number) => Array.from({ length: k }, (_, i) => i + 1);
const part = <X>(all: X[], f: (x: X) => boolean) => all.filter(f).length / all.length;
/** The share of the normal curve the book gives, between a and b standard deviations; a whole side is 50%. */
const curve = (a: number, b: number) => { const side = [0, 34, 47.5, 49.85], w = (x: number) => (Math.abs(x) === Infinity ? 50 : side[Math.abs(x)]) * Math.sign(x); return w(b) - w(a); };

const CHECKS: Record<string, (c: Checker) => void> = {
  'stC-2-space': (c) => {
    const [N, , , k, m] = nums(c.q.stem), all = upTo(N), A = new Set<number>(), B = new Set(all.slice(m)); for (let x = k; x <= N; x += k) A.add(x);
    c.list(0, [...A]); c.list(1, [...A].filter((x) => B.has(x))); c.list(2, [...A].filter((x) => !B.has(x))); c.num(3, new Set([...A, ...B]).size);
  },
  'stC-2-dice': (c) => {
    const all = upTo(6).flatMap((a) => upTo(6).map((b) => [a, b])), last = (i: number) => nums(c.q.ask[i]).pop()!;
    c.num(0, part(all, ([a, b]) => a + b === last(0))); c.num(1, part(all, ([a, b]) => a + b >= last(1))); c.num(2, part(all, ([a, b]) => a === b)); c.num(3, 1 - (part(all, ([a]) => a !== last(3))) ** 2);
  },
  'stC-2-rules': (c) => {
    const [a, b, u] = nums(c.q.stem).map((x) => Math.round(x * 100)), all = upTo(100), A = (x: number) => x <= a, B = (x: number) => x > u - b && x <= u; assert.equal(all.filter((x) => A(x) || B(x)).length, u);
    c.num(0, part(all, (x) => !A(x))); c.num(1, part(all, (x) => A(x) && B(x))); c.num(2, part(all, (x) => A(x) && !B(x))); c.num(3, part(all, (x) => !A(x) && !B(x)));
  },
  'stC-2-club': (c) => {
    const people = upTo(nums(c.q.stem)[0]); c.num(0, rows(people, people.length)); c.num(1, rows(people, 3)); c.num(2, choose(people, nums(c.q.ask[2])[0]).length); c.num(3, Number('9'.repeat(nums(c.q.ask[3])[0])) + 1);
  },
  'stC-2-survey': (c) => {
    const [N, s] = nums(c.q.stem), k = c.q.key[0] as { k: string; right: number[] }, right = c.q.item[0].right!; c.done.add(0); assert.equal(k.k, 'match');
    c.q.item[0].left!.forEach((x, i) => assert.equal(right[k.right[i]], /^πόσ(α|ες) /.test(x) ? 'Ποσοτική διακριτή' : /^(το ύψος|το βάρος|πόσο χρόνο)/.test(x) ? 'Ποσοτική συνεχής' : 'Ποιοτική', x));
    c.choice(1, (o) => o.endsWith('του λυκείου')); c.num(2, (s / N) * 100); c.choice(3, (o) => o.includes('αντιπροσωπεύει'));
  },
  'stC-2-table': (c) => {
    const t = table(c).slice(1), N = Number(t.pop()![1]), v = t.map((r) => (r[1] === ';' ? NaN : Number(r[1]))), hole = v.findIndex(Number.isNaN), rest = v.filter((x) => !Number.isNaN(x)).reduce((a, b) => a + b); v[hole] = N - rest;
    const everyone = v.flatMap((k, i) => Array<number>(k).fill(i)); assert.equal(everyone.length, nums(c.q.stem)[0]); const i = nums(c.q.ask[1])[0];
    c.num(0, v[hole]); c.num(1, 100 * part(everyone, (x) => x === i)); assert.equal(nums(c.q.ask[2])[0], i); c.num(2, 360 * part(everyone, (x) => x === i)); c.num(3, 100 * part(everyone, (x) => x >= 2));
  },
  'stC-2-measures': (c) => { const v = values(c.q.stem); assert.equal(v.length, nums(c.q.stem)[0]); c.num(0, mean(v)); c.num(1, median(v)); c.list(2, halves(v)); c.num(3, most(v)); },
  'stC-2-spread': (c) => { const v = values(c.q.stem), s = Math.sqrt(variance(v)); assert.equal(v.length, nums(c.q.stem)[0]); assert.ok(v.every((x) => x > 0)); c.num(0, mean(v)); c.num(1, variance(v)); c.num(2, s); c.num(3, (100 * s) / mean(v)); },
  'stC-2-normal': (c) => {
    const [m, s] = nums(c.q.stem), z = (x: number) => (x - m) / s, ask = (i: number) => nums(c.q.ask[i]).map(z);
    c.num(0, curve(...(ask(0) as [number, number]))); c.num(1, curve(ask(1)[0], Infinity)); c.num(2, curve(...(ask(2) as [number, number]))); const [N, x] = nums(c.q.ask[3]); c.num(3, (N * curve(-Infinity, z(x))) / 100);
  },
  'stC-2-crosstab': (c) => {
    const [b, g] = table(c).slice(1).map(cells), p = part([...Array(b[0]).fill(1), ...Array(b[1]).fill(0)], Boolean), q = part([...Array(g[0]).fill(1), ...Array(g[1]).fill(0)], Boolean);
    c.num(0, b[0] + b[1] + g[0] + g[1]); c.num(1, 100 * p); c.num(2, 100 * q); assert.notEqual(p, q); c.choice(3, (o) => o.startsWith(p > q ? 'Τα αγόρια' : 'Τα κορίτσια'));
  },
  'stC-2-boxes': (c) => {
    const [x, y] = table(c).slice(1).map(cells); for (const v of [x, y]) assert.deepEqual(sorted(v), v);
    c.num(0, x[3] - x[1]); c.num(1, Math.max(...y) - Math.min(...y)); assert.notEqual(x[2], y[2]); c.choice(2, (o) => o.startsWith(x[2] > y[2] ? 'Το Α΄' : 'Το Β΄')); const w = (x[3] - x[1]) - (y[3] - y[1]); assert.ok(w); c.choice(3, (o) => o.startsWith(w > 0 ? 'Το Α΄' : 'Το Β΄'));
  },
  'stC-2-scatter': (c) => {
    const [xs, ys] = [cells(table(c)[0]), cells(table(c)[1])], [p, yp, q, yq] = nums(c.q.stem.slice(c.q.stem.indexOf('$'))), y: F = (x) => yp + ((yq - yp) * (x - p)) / (q - p), r = pearson(xs, ys); assert.ok(Math.abs(r) < 0.9999 && Math.abs(r) > 0.9, String(r));
    xs.forEach((x, i) => assert.ok(Math.abs(y(x) - ys[i]) <= 0.5 + 1e-9, 'close to the line')); c.choice(0, (o) => o === (r > 0 ? 'Θετική' : 'Αρνητική') + ' γραμμική συσχέτιση'); c.num(1, y(1) - y(0)); c.num(2, y(0)); c.num(3, y(nums(c.q.ask[3])[0]));
  },
  'stC-3-class': (c) => {
    const [N, a, b, both] = nums(c.q.stem), kids = upTo(N), A = (x: number) => x <= a, B = (x: number) => x > a - both && x <= a - both + b;
    c.num(0, part(kids, A)); c.num(1, part(kids, (x) => A(x) || B(x))); c.num(2, part(kids, (x) => !A(x) && !B(x))); c.num(3, part(kids, (x) => A(x) !== B(x)));
  },
  'stC-3-committee': (c) => {
    const [g, b] = nums(c.q.stem), all = choose([...upTo(g).map(() => 'κ'), ...upTo(b).map(() => 'α')], 3), boys = (v: string[]) => v.filter((x) => x === 'α').length;
    c.num(0, all.length); c.num(1, part(all, (v) => boys(v) === 0)); c.num(2, part(all, (v) => boys(v) > 0)); c.num(3, part(all, (v) => boys(v) === 1));
  },
  'stC-3-missing': (c) => {
    const v = table(c).slice(1).map((r) => (r[1] === ';' ? -1 : Number(r[1]))), hole = v.indexOf(-1), m = nums(c.q.stem)[0], all = (k: number) => v.flatMap((x, i) => Array<number>(i === hole ? k : x).fill(i)), fits = upTo(60).filter((k) => Math.abs(mean(all(k)) - m) < 1e-9);
    assert.equal(fits.length, 1); const w = all(fits[0]); c.num(0, fits[0]); c.num(1, w.length); c.num(2, median(w)); c.num(3, 100 * part(w, (x) => x > 0));
  },
  'stC-3-change': (c) => {
    // Two prices with this mean and this standard deviation: m − s and m + s.
    const [m, s] = nums(c.q.stem), v = [m - s, m + s], cv = (w: number[]) => (100 * Math.sqrt(variance(w))) / mean(w), more = v.map((x) => x + nums(c.q.ask[1])[0]), up = v.map((x) => x * (1 + nums(c.q.ask[3])[0] / 100));
    near(Math.sqrt(variance(v)), s, 's'); c.num(0, cv(v)); c.num(1, Math.sqrt(variance(more))); c.num(2, cv(more)); c.num(3, cv(up));
  },
  'stC-3-normal': (c) => {
    const [low, a, high, b] = nums(c.q.stem.replace(/\\%/g, '')); near(curve(-Infinity, -1), low, '16%'); near(curve(2, Infinity), high, '2.5%'); const s = scan((x) => a + 3 * x - b, 0, 60)[0], m = scan((x) => (x - a) * 2 - (b - x), 0, 300)[0];
    c.num(0, s); c.num(1, m); c.num(2, (100 * s) / m); c.num(3, (nums(c.q.ask[3])[0] * curve(-1, 2)) / 100);
  },
  'stC-3-crosstab': (c) => {
    const t = table(c), b1 = Number(t[1][1]), B = Number(t[1][3]), g2 = Number(t[2][2]), yes = Number(t[3][1]), N = Number(t[3][3]), kids = [...Array(b1).fill('αΝ'), ...Array(B - b1).fill('αΟ'), ...Array(yes - b1).fill('κΝ'), ...Array(g2).fill('κΟ')] as string[]; assert.equal(kids.length, N, 'the table agrees with itself');
    const some = (f: string) => kids.filter((x) => x.includes(f)); c.num(0, some('κΝ').length); c.num(1, 100 * part(some('κ'), (x) => x.endsWith('Ν'))); c.num(2, part(kids, (x) => x === 'αΟ')); c.num(3, part(some('Ν'), (x) => x[0] === 'κ'));
  },
  'stC-3-outlier': (c) => {
    const v = values(c.q.stem), [a, b] = halves(v), top = b + 1.5 * (b - a), low = a - 1.5 * (b - a), out = v.filter((x) => x > top || x < low); assert.equal(v.length, 11); assert.equal(out.length, 1);
    c.list(0, [a, b]); c.num(1, top); c.num(2, out[0]); const other = nums(c.q.ask[3])[0], m = median(v); assert.notEqual(other, m); c.choice(3, (o) => o === (other < m ? 'Το Β' : 'Το Α'));
  },
  'stC-3-pearson': (c) => {
    const [x, y] = table(c).map(cells), r = pearson(x, y); near(variance(x), 2, 's_X'); near(Math.sqrt(variance(y) / 2), Number(/s_Y = (\d?)/.exec(c.q.stem)![1] || 1), 's_Y');
    c.list(0, [mean(x), mean(y)]); c.num(1, x.reduce((s, t, i) => s + t * y[i], 0)); c.num(2, r); c.choice(3, (o) => o.startsWith(r > 0.5 ? 'Ισχυρή θετική' : r < -0.5 ? 'Ισχυρή αρνητική' : 'Καμία'));
  },
  'stC-4-raffle': (c) => {
    const [N, w] = nums(c.q.stem), all = choose(upTo(N), 2), win = (v: number[]) => v.filter((x) => x <= w).length, sure = upTo(N).find((k) => N - k < w)!;
    c.num(0, all.length); c.num(1, part(all, (v) => win(v) === 0)); c.num(2, part(all, (v) => win(v) > 0)); c.num(3, sure);
  },
  'stC-4-bag': (c) => {
    const white = nums(c.q.stem)[0], [red, blue] = [...c.q.stem.matchAll(/\\frac\{(\d+)\}\{(\d+)\}/g)].map((m) => Number(m[1]) / Number(m[2])), N = upTo(200).filter((n) => Math.abs(n * (1 - red - blue) - white) < 1e-9); assert.equal(N.length, 1);
    const R = N[0] * red, want = Number(/\\frac\{1\}\{(\d)\}/.exec(c.q.ask[3])![1]); near(R, Math.round(R), 'whole'); c.num(0, white / N[0]); c.num(1, N[0]); c.num(2, R); c.num(3, upTo(200).find((k) => Math.abs((N[0] + k) / R - want) < 1e-9)!);
  },
  'stC-4-bottles': (c) => {
    const [m, s, L, N] = nums(c.q.stem), under = curve(-Infinity, (L - m) / s), newer = [1, 2, 3].map((z) => L + z * s).find((x) => Math.abs(curve(-Infinity, (L - x) / s) - 0.15) < 1e-9)!;
    c.num(0, under); c.num(1, (N * under) / 100); c.num(2, newer); c.num(3, (N * newer - N * m) / 1000);
  },
  'stC-4-poll': (c) => {
    const [N, p, q, t] = nums(c.q.stem), G = (N * p) / 100, kids = [...upTo(G).map((i) => ['κ', i <= (G * q) / 100] as const), ...upTo(N - G).map((i) => ['α', i <= ((N - G) * t) / 100] as const)], yes = kids.filter((k) => k[1]), girls = yes.filter((k) => k[0] === 'κ'); for (const x of [G, (G * q) / 100, ((N - G) * t) / 100]) near(x, Math.round(x), 'whole');
    c.num(0, girls.length); c.num(1, yes.length); c.num(2, girls.length / yes.length); assert.notEqual(q, t); c.choice(3, (o) => o === `Τα ${q > t ? 'κορίτσια' : 'αγόρια'} ακούν ραδιόφωνο σε μεγαλύτερο ποσοστό.`);
  },
  'stC-4-wages': (c) => {
    const v = values(c.q.stem), boss = Number(/διευθυντής (\d+)/.exec(c.q.stem)![1]), s = Number(/απόκλιση (\d+)/.exec(c.q.stem)![1]), goal = Number(/ (\d+)%/.exec(c.q.ask[3])![1]); assert.equal(v.length, 8); near(Math.sqrt(variance(v)), s, 's');
    c.num(0, mean([...v, boss])); c.num(1, median([...v, boss])); c.choice(2, (o) => o.startsWith('Η διάμεσος')); c.num(3, scan((x) => { const w = v.map((y) => y + x); return ((100 * Math.sqrt(variance(w))) / mean(w) - goal) / 100; }, 0, 2000)[0]);
  },
  'stC-4-advert': (c) => {
    const [p, yp, q, yq] = nums(c.q.stem).slice(-4), y: F = (x) => yp + ((yq - yp) * (x - p)) / (q - p); c.formula(0, 'x', y); c.num(1, y(nums(c.q.ask[1])[0])); c.num(2, scan((x) => y(x) - nums(c.q.ask[2])[0], 0, 60)[0]); c.choice(3, (o) => o.startsWith('Όχι με ασφάλεια'));
  },
  'stC-4-pie': (c) => {
    const [deg, bus, foot] = nums(c.q.stem), N = upTo(400).filter((n) => Math.abs((bus / n) * 360 - deg) < 1e-9); assert.equal(N.length, 1); const walk = (N[0] * foot) / 100, bike = upTo(N[0]).find((k) => bus + walk + 3 * k === N[0])!;
    c.num(0, N[0]); c.num(1, walk); c.num(2, bike); c.num(3, (360 * 2 * bike) / N[0]);
  },
};
/** From the sums of products of deviations: not the formula the question gives. */
function pearson(x: number[], y: number[]) { const [a, b] = [mean(x), mean(y)], dot = (u: number[], v: number[]) => u.reduce((s, t, i) => s + t * v[i], 0), dx = x.map((t) => t - a), dy = y.map((t) => t - b); return dot(dx, dy) / Math.sqrt(dot(dx, dx) * dot(dy, dy)); }

test('every exercise of probability and statistics for the humanities, solved a second way', () => solveAgain(STATISTICS_C, CHECKS));
