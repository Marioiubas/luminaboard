import { STUDY_START } from '../shared/math/ask';
import test from 'node:test';
import assert from 'node:assert/strict';
import { circular, freeFall, pendulum } from '../shared/lab/models';
import { readFileSync } from 'node:fs';
import * as M from '../shared/lab/models2';
import { LABS } from '../shared/lab/catalog';
import { ECONOMICS } from '../shared/sim/economics';
import { SETUPS } from '../shared/lab/setups';
import { MAX_ROWS, addRow, columns, fitLine, readQuantity, readTable, toCsv, writeTable, type Table } from '../shared/lab/measure';
import { readLabLink, writeLabLink } from '../shared/lab/widget';
import { freeLetters, readParams, writeParams } from '../shared/lab/custom';

const near = (a: number, b: number, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} ≈ ${b}`);

test('physics models of the second set', () => {
  const m = M.motion(0, 10, -2);
  near(m.x(10), 0);
  near(m.path(10), 50);
  near(m.turn!, 5);
  // Low orbit: 7.67 km/s at 400 km, about 92 minutes; escape is √2 times that.
  const o = M.orbit(400, 7.6726);
  near(o.circular, 7.6726, 0.01);
  near(o.escape / o.circular, Math.SQRT2);
  near(o.period / 60, 92.4, 0.5);
  assert.equal(o.kind, 'circle');
  assert.deepEqual([5, 9, 11.5].map((v) => M.orbit(400, v).kind), ['falls', 'ellipse', 'escapes']);
  const p = M.orbitPath(400, 9);
  near(Math.hypot(...p.pts.at(-1)!), p.pts[0][1], 0.02);
  near(Math.max(...p.pts.map((q) => Math.hypot(...q))), M.orbit(400, 9).far / M.EARTH.R, 0.01);
  assert.equal(M.orbitPath(400, 4).closed, false);
  // 1 μC at 30 cm: 10⁵ N/C, 3·10⁴ V. Halfway between equal charges the field is zero.
  near(M.field([{ x: 0, y: 0, q: 1 }], 30, 0).E, 1e5, 1);
  near(M.field([{ x: 0, y: 0, q: 1 }], 30, 0).V, 3e4, 1);
  near(M.field([{ x: 0, y: 0, q: 2 }, { x: 20, y: 0, q: 2 }], 10, 0).E, 0, 1e-3);
  const lines = M.fieldLines([{ x: 20, y: 20, q: 1 }, { x: 40, y: 20, q: -1 }], 60, 40, 8);
  assert.equal(lines.length, 8);
  assert.ok(lines.filter((l) => Math.hypot(l.at(-1)![0] - 40, l.at(-1)![1] - 20) < 1.5).length >= 5, 'most lines end on the negative charge');
  const b = M.inMagneticField(2, 4, 100, 0.5);
  near(b.radius, 0.4);
  near(b.force, 1e-4);
  near(b.period, (2 * Math.PI * b.radius) / 100);
  const g = M.generator(100, 0.5, 200, 50, 10);
  near(g.V, 100 * 0.5 * 0.02 * 100 * Math.PI, 1e-9);
  near(g.v(0.005), g.V, 1e-9);
  near(g.P, g.Irms ** 2 * 10, 1e-9);
  // Sphere beats disc beats ring; energy is kept.
  const [ring, disc, sphere] = (['ring', 'disc', 'sphere'] as const).map((s) => M.rolling(M.SOLIDS[s], 30, 2));
  assert.ok(sphere.time < disc.time && disc.time < ring.time);
  near((disc.speed ** 2 / 2) * 1.5, 10 * 2 * 0.5);
  near(M.photoelectric(310, 2.3).K, 1.7);
  assert.equal(M.photoelectric(620, 2.3).out, false);
  near(M.doppler(680, 34, 0), 680 / 0.9, 1e-9);
  near(M.doppler(680, 0, -34), 612, 1e-9);
  const c = M.carnot(1, 600, 300, 5, 2);
  near(c.e, 0.5);
  near(c.W / c.Qh, 0.5);
  near(c.adiabat(c.Vc, c.Vb, 600), c.p(300, c.Vc), 1e-9);
});

test('circuits the class builds: Kirchhoff’s rules hold', () => {
  const amps = (text: string, id: number) => M.solveCircuit(M.readCircuit(text)).current[id];
  // 12 V, r = 1 Ω with 2 Ω + 3 Ω in series: 2 A.
  near(amps('b 0,2 0,0 12 1;r 0,0 2,0 2;r 2,0 2,2 3;w 2,2 0,2 0', 1), 2, 1e-5);
  // With an ammeter and a voltmeter across the 3 Ω resistor.
  const text = 'b 0,2 0,0 12 1;r 0,0 2,0 2;r 2,0 2,2 3;a 2,2 0,2 0;v 2,0 2,2 0';
  const s = M.solveCircuit(M.readCircuit(text));
  near(s.current[3], 2, 1e-4);
  near(s.volts['2,0'] - s.volts['2,2'], 6, 1e-4);
  // 6 Ω and 3 Ω in parallel on an ideal 12 V source: 2 A and 4 A.
  const p = M.solveCircuit(M.readCircuit('b 0,2 0,0 12 0;w 0,0 2,0 0;r 2,0 2,2 6;w 2,0 4,0 0;r 4,0 4,2 3;w 4,2 2,2 0;w 2,2 0,2 0'));
  near(p.current[2], 2, 1e-2);
  near(p.current[4], 4, 1e-2);
  near(Math.abs(p.current[1]), 6, 1e-2);
  near(Math.abs(p.current[6]), 6, 1e-2);
  assert.equal(amps('b 0,2 0,0 12 1;s 0,0 2,0 0 1;r 2,0 0,2 5', 2), 0);
  near(amps('b 0,2 0,0 12 1;s 0,0 2,0 0 0;r 2,0 0,2 5', 2), 2, 1e-4);
  assert.equal(M.solveCircuit(M.readCircuit('b 0,2 0,0 12 0;w 0,0 0,2 0')).problem, 'short');
  assert.equal(M.writeCircuit(M.readCircuit(text)), text);
  assert.deepEqual(M.readCircuit('x 1,1 2,2 3;r 1,1 1,1 3;r a,b 1,1 2;<script>'), []);
  // Two sources against each other.
  near(amps('b 0,2 0,0 12 1;b 2,2 2,0 6 1;r 0,0 2,0 4;w 0,2 2,2 0', 2), 1, 1e-4);
});

test('maths models of the second set', () => {
  assert.deepEqual(M.quadratic(1, -5, 6).roots, [2, 3]);
  assert.deepEqual(M.quadratic(1, 2, 5).roots, []);
  assert.deepEqual(M.quadratic(1, -4, 4).roots, [2]);
  assert.deepEqual(M.quadratic(1, -4, 4).vertex, [2, -0]);
  const v = M.vectors(3, 0, 2, 2);
  near(v.angle!, 45);
  assert.deepEqual([v.dot, v.det, v.proj], [6, 6, [2, 0]]);
  assert.equal(M.linearSystem(1, 1, 5, 1, -1, 1).x, 3);
  assert.equal(M.linearSystem(1, 1, 5, 2, 2, 10).kind, 'many');
  assert.equal(M.linearSystem(1, 1, 5, 2, 2, 9).kind, 'none');
  assert.equal(M.progression('arithmetic', 3, 2, 10).sums.at(-1), 120);
  near(M.progression('geometric', 8, 0.5, 5).limit!, 16);
  assert.deepEqual(M.readNumbers('12, 14; 15,5 9'), [12, 14, 15.5, 9]);
  assert.deepEqual(M.readNumbers('12,5 14 15'), [12.5, 14, 15]);
  assert.deepEqual(M.readNumbers('12,14,15'), [12, 14, 15]);
  assert.deepEqual(M.readNumbers('-3; 4\n5'), [-3, 4, 5]);
  const s = M.statistics([2, 4, 4, 4, 5, 5, 7, 9]);
  assert.deepEqual([s.mean, s.sd, s.median, s.modes, s.range], [5, 2, 4.5, [4], 7]);
  assert.deepEqual(M.histogram([0, 1, 2, 3, 4], 2).bins, [2, 3]);
  for (const k of ['coin', 'die', 'two-dice', 'own'] as const) near(M.chances(k).reduce((a, c) => a + c.p, 0), 1);
  const rand = M.seeded(4), again = M.seeded(4);
  const throws = Array.from({ length: 20000 }, () => M.throwOnce('die', rand));
  assert.equal(throws[0], M.throwOnce('die', again));
  for (let f = 1; f <= 6; f++) near(throws.filter((x) => x === f).length / 20000, 1 / 6, 0.012);
});

test('chemistry models of the second set', () => {
  near(M.dilute(2, 100, 300).c2, 0.5);
  near(M.mix(1, 100, 3, 100).c, 2);
  assert.equal(M.organicName('alkane', 1, 'el'), 'μεθάνιο');
  assert.equal(M.organicName('alkene', 2, 'el'), 'αιθένιο');
  assert.equal(M.organicName('alkyne', 3, 'el'), 'προπίνιο');
  assert.equal(M.organicName('alcohol', 2, 'el'), 'αιθανόλη');
  assert.equal(M.organicName('aldehyde', 2, 'el'), 'αιθανάλη');
  assert.equal(M.organicName('acid', 2, 'el'), 'αιθανικό οξύ');
  assert.equal(M.organicName('alkene', 4, 'el'), '1-βουτένιο');
  assert.equal(M.organicName('alcohol', 3, 'en'), '1-propanol');
  assert.equal(M.organicName('acid', 2, 'en'), 'ethanoic acid');
  assert.equal(M.organicName('alkane', 1, 'en'), 'methane');
  assert.equal(M.organic('alcohol', 2).formula, 'C2H6O');
  assert.deepEqual(M.organic('alkane', 3).burn, [1, 5, 3, 4]);
  assert.deepEqual(M.organic('alkane', 2).burn, [2, 7, 4, 6]);
  assert.equal(M.organic('acid', 2).mass, 60);
  for (const f of Object.keys(M.FAMILIES) as M.Family[]) for (let n = M.FAMILIES[f].min; n <= 8; n++) {
    const { burn: [k, o2, co2, w], h, o } = M.organic(f, n);
    assert.deepEqual([k * n, k * h, k * o + 2 * o2], [co2, 2 * w, 2 * co2 + w], `${f} ${n}`);
  }
  const hot = M.calorimeter(-44.5, 40, 4, 100, 20);
  near(hot.q, 4.45);
  near(hot.T, 20 + 4450 / (104 * 4.18));
  assert.ok(M.calorimeter(25.7, 80, 8, 100, 20).dT < 0);
  near(M.buffer(0.1, 0.1, 1, 0).pH, 4.76, 0.01);
  near(M.buffer(0.1, 0.1, 1, 0.01).pH, 4.76 + Math.log10(0.11 / 0.09), 0.01);
  near(M.buffer(0.1, 0.1, 1, -0.05).pH, 4.76 + Math.log10(0.05 / 0.15), 0.01);
  near(M.buffer(0.1, 0.1, 1, 0.01).water, 12);
  near(M.buffer(0.1, 0.1, 1, 0.2).pH, 13, 0.02);
  near(M.buffer(0.1, 0.1, 1, -0.2).pH, 1, 0.02);
  assert.equal(M.buffer(0.1, 0.1, 1, 0.2).holds, false);
});

test('biology models of the second set', () => {
  const x = M.cross('Aa', 'Aa');
  assert.deepEqual(Object.fromEntries(x.genotypes), { AA: 1, Aa: 2, aa: 1 });
  assert.deepEqual(Object.fromEntries(x.looks), { A_: 3, aa: 1 });
  assert.deepEqual([...M.cross('AaBb', 'AaBb').looks.values()].sort((a, b) => b - a), [9, 3, 3, 1]);
  assert.deepEqual(Object.fromEntries(M.cross('AaBb', 'aabb').looks), { 'A_B_': 4, 'A_bb': 4, 'aaB_': 4, aabb: 4 });
  const e = M.ecosystem({ prey: 200, hunters: 20, birth: 0.8, hunt: 0.02, death: 0.5, food: 0.2, room: 1e9 }, 40);
  const top = Math.max(...e.map((p) => p[1]));
  assert.ok(top > 210 && e.at(-1)![1] > 0, 'the numbers rise and fall');
  assert.equal(M.ecosystem({ prey: 200, hunters: 0, birth: 0.8, hunt: 0.02, death: 0.5, food: 0.2, room: 1000 }, 40).at(-1)![1] > 990, true);
  assert.equal(M.antibodies(3, { second: 40, serum: false }), 0);
  near(M.antibodies(14, { second: 40, serum: false }), 10);
  assert.ok(M.antibodies(47, { second: 40, serum: false }) > 100);
  assert.ok(M.antibodies(30, { second: 40, serum: true }) < 2);
  near(M.cellVolume(300, 50), 1);
  assert.ok(M.cellVolume(150, 50) > 1.5 && M.cellVolume(600, 50) < 0.75);
});

test('informatics models of the second set', () => {
  const t = M.truthTable('A ΚΑΙ ΟΧΙ (B Ή Γ)');
  assert.deepEqual(t.names, ['Α', 'Β', 'Γ']);
  assert.equal(M.truthTable('Α ΚΑΙ A').names.length, 1, 'a Greek and a Latin A are one letter');
  assert.deepEqual(t.rows.filter((r) => r.out).map((r) => r.in), [[true, false, false]]);
  assert.deepEqual(M.truthTable('a xor b').rows.map((r) => r.out), [false, true, true, false]);
  assert.deepEqual(M.truthTable('όχι α ή β').rows.map((r) => r.out), [true, true, false, true]);
  for (const bad of ['', 'A ΚΑΙ', '(A', 'A B', 'A;alert(1)', 'AB', 'A&B&C&D&E']) assert.throws(() => M.truthTable(bad), bad);
  assert.equal(M.toBase(13, 2).digits, '1101');
  assert.equal(M.toBase(255, 16).digits, 'FF');
  assert.equal(M.toBase(0, 2).digits, '0');
  const tree = M.searchTree([8, 3, 10, 1, 6, 14, 3]);
  assert.deepEqual([tree.size, tree.height], [6, 3]);
  assert.deepEqual(M.walkTree(tree.root, 'in'), [1, 3, 6, 8, 10, 14]);
  assert.deepEqual(M.walkTree(tree.root, 'pre'), [8, 3, 1, 6, 10, 14]);
  assert.deepEqual(M.walkTree(tree.root, 'post'), [1, 6, 3, 14, 10, 8]);
  assert.deepEqual(M.treePath(tree.root, 6), [8, 3, 6]);
  assert.deepEqual(M.treePath(tree.root, 7), [8, 3, 6]);
});

const DIR = new URL('../client/src/components/lab/', import.meta.url);
/** What each experiment starts with, read from its own source. */
function defaultsOf(): Record<string, Record<string, string>> {
  const index = readFileSync(new URL('index.tsx', DIR), 'utf8');
  const out: Record<string, Record<string, string>> = {};
  for (const [, id, file, screen] of index.matchAll(/^ {2}'?([\w-]+)'?: one\((\w+), \(m\) => m\.(\w+)\)/gm)) {
    const src = readFileSync(new URL(`${file}.tsx`, DIR), 'utf8');
    // Written as data: its sliders are in the description.
    if (src.includes(`export const ${screen} = simLab(ECONOMICS.${id})`)) {
      out[id] = Object.fromEntries(ECONOMICS[id].params.map((p) => [`p_${p.id}`, String(p.value)]));
      continue;
    }
    // Its settings are shared with the server.
    if (src.slice(src.indexOf(`export const ${screen}:`)).includes('useLab(props, STUDY_START);')) {
      out[id] = Object.fromEntries(Object.entries(STUDY_START).map(([k, v]) => [k, typeof v === 'string' ? `'${v}'` : String(v)]));
      continue;
    }
    const body = src.slice(src.indexOf(`export const ${screen}:`)).match(/useLab\(props, \{(.+)\}\);/)![1];
    out[id] = Object.fromEntries([...body.matchAll(/(?:^\s*|, )(\w+): (.+?)(?=, \w+: |\s*$)/g)].map((m) => [m[1], m[2]]));
  }
  return out;
}

test('ready set-ups only use settings the experiment has, of the right kind', () => {
  const defaults = defaultsOf();
  assert.deepEqual(Object.keys(defaults).sort(), LABS.map((l) => l.id).sort(), 'every experiment has a screen');
  assert.deepEqual(Object.keys(SETUPS).sort(), LABS.map((l) => l.id).sort());
  for (const [id, list] of Object.entries(SETUPS)) for (const one of list) for (const [k, v] of Object.entries(one.v)) {
    const d = defaults[id][k];
    assert.ok(d !== undefined, `${id} has no setting ${k}`);
    const kind = /^(true|false)$/.test(d) ? 'boolean' : /^-?[\d.]+$/.test(d) ? 'number' : 'string';
    assert.equal(typeof v, kind, `${id}.${k}`);
  }
  for (const s of SETUPS['circuit-builder'].slice(0, 3)) {
    const parts = M.readCircuit(s.v.parts as string);
    assert.equal(M.writeCircuit(parts), s.v.parts);
    assert.ok(Math.abs(M.solveCircuit(parts).current[0]) > 0.5, s.en);
  }
  for (const s of SETUPS.logic) for (const k of ['a', 'b']) M.truthTable(s.v[k] as string);
});

test('the measurement table: numbers as they are shown, a line through them, a spreadsheet', () => {
  assert.deepEqual(readQuantity('1.234,5 m', true), { value: 1234.5, unit: 'm' });
  assert.deepEqual(readQuantity('1,234.5 m', false), { value: 1234.5, unit: 'm' });
  assert.deepEqual(readQuantity('−2,5·10⁻³ mol', true), { value: -0.0025, unit: 'mol' });
  for (const words of ['2 ; 3', '1,75x² + 2x', '2 + 2 = 4', '1010₂', '1 ; 1 ; 1…']) assert.equal(readQuantity(words, true), null, words);
  assert.deepEqual(readQuantity('63,8%', true), { value: 63.8, unit: '%' });
  assert.equal(readQuantity('ναι', true), null);
  let t: Table = { cols: [], rows: [] };
  for (const x of [1, 2, 4]) t = addRow(t, [['v', `${x},5 m/s`], ['m', '2 kg'], ['K', `${2 * x} J`], ['kind', x > 1 ? 'a;b' : '=1+1']])!;
  const [v, m, K, kind] = columns(t, true);
  assert.deepEqual([v.unit, v.values, v.same], ['m/s', [1.5, 2.5, 4.5], false]);
  assert.ok(m.same && K.numeric && !kind.numeric);
  assert.deepEqual(readTable(writeTable(t)), t);
  for (const bad of ['', '{', '[]', '{"c":1,"r":2}', null, 5]) assert.deepEqual(readTable(bad), { cols: [], rows: [] });
  const line = fitLine([[1, 3], [2, 5], [3, 7]])!;
  near(line.slope, 2);
  near(line.at0, 1);
  near(line.r2, 1);
  assert.equal(fitLine([[1, 1], [1, 2]]), null);
  const csv = toCsv(t, true);
  assert.match(csv, /^\ufeffv \(m\/s\);m \(kg\);K \(J\);kind\r\n1,5;2;2;'=1\+1\r\n/);
  assert.match(csv, /"a;b"/);
  assert.match(toCsv(t, false), /^\ufeffv/);
  let full: Table | null = { cols: [], rows: [] }, n = 0;
  while ((full = addRow(full, [['x', String(n)]]))) n++;
  assert.equal(n, MAX_ROWS);
});

test('a link keeps an experiment’s settings and nothing else gets in', () => {
  const state = { a: 1.5, f: 'ημ(x) + 2', on: true, playing: true, _ask: 'Τι θα γίνει;', _hide: true, _rows: 'long', _rate: 0.5 };
  assert.deepEqual(readLabLink(writeLabLink(state)), { a: 1.5, f: 'ημ(x) + 2', on: true, playing: false, _ask: 'Τι θα γίνει;', _hide: true });
  assert.equal(writeLabLink({ f: 'x'.repeat(8000) }), null);
  for (const bad of ['', '%%%', 'bnVsbA', 'W10', 'x'.repeat(9000), null]) assert.ok([undefined, {}].some((e) => JSON.stringify(e) === JSON.stringify(readLabLink(bad))), String(bad));
});

test('your own experiment: which letters become sliders', () => {
  assert.deepEqual(freeLetters('a*exp(-b*t)*cos(w*t)'), ['a', 'b', 'w']);
  assert.deepEqual(freeLetters('α·ημ(ωx + φ)'), ['α', 'ω', 'φ']);
  assert.deepEqual(freeLetters('2x^2 - 3x + sqrt(x) + e^x + π'), []);
  const p = readParams('a,2,0,5;b,9,0,5;xx,1,0,2;c,1,3,2;d,a,0,1');
  assert.deepEqual(p, [{ name: 'a', value: 2, min: 0, max: 5 }, { name: 'b', value: 5, min: 0, max: 5 }]);
  assert.deepEqual(readParams(writeParams(p)), p);
});

test('uniform circular motion: known values, and straight on along the tangent once the string is cut', () => {
  const p = circular(4, 8, 2);
  assert.deepEqual([p.omega, p.a, p.force], [2, 16, 32]);
  near(p.period, Math.PI);
  near(p.period * p.frequency, 1);
  for (const t of [0, 0.3, 1.7, 9]) {
    const q = p.at(t);
    near(Math.hypot(q.x, q.y), 4);
    near(Math.hypot(q.vx, q.vy), 8);
    near(q.x * q.vx + q.y * q.vy, 0);
  }
  const cut = p.at(0.3), later = p.at(1.3, 0.3);
  near(later.x - cut.x, cut.vx);
  near(later.y - cut.y, cut.vy);
  assert.ok(Math.hypot(later.x, later.y) > 8.9);
});

test('free fall and the pendulum: known values, energy kept, the exact period', () => {
  const f = freeFall(45, 0, 10);
  assert.deepEqual([f.flight, f.impact, f.at(1).y, f.at(9).y], [3, 30, 40, 0]);
  const up = freeFall(25, 20, 10, 2);
  assert.deepEqual([up.flight, up.top, up.impact], [5, 45, 30]);
  assert.deepEqual([freeFall(0, 0, 10).flight, freeFall(0, 20, 10).flight], [0, 4]);
  for (const t of [0, 0.7, 3.1, 4.9]) assert.ok(Math.abs(up.at(t).U + up.at(t).K - up.energy) < 1e-9);
  for (const a of [2, 30, 80]) {
    const p = pendulum(1.5, a, 3.7, 2);
    // The motion followed in small steps, to the bottom: a quarter of the period.
    let th = (a * Math.PI) / 180, w = 0, t = 0;
    for (const dt = 1e-4; th > 0; t += dt) { w -= (3.7 / 1.5) * Math.sin(th) * dt; th += w * dt; }
    assert.ok(Math.abs(4 * t - p.period) < 0.002, `${a}: ${4 * t} ${p.period}`);
    assert.ok(Math.abs(p.at(0).angle - a) < 1e-6 && Math.abs(p.at(p.period / 2).angle + a) < 1e-6 && Math.abs(Math.abs(p.at(p.period / 4).v) - p.fastest) < 1e-6);
    for (let i = 0; i < 40; i++) { const s = p.at(i * 0.31); assert.ok(Math.abs(s.U + s.K - p.energy) < 1e-9); }
  }
  assert.ok(pendulum(1, 2, 10).period / pendulum(1, 2, 10).small < 1.0001 && pendulum(1, 80, 10).period / pendulum(1, 80, 10).small > 1.13);
});
