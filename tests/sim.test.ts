import { SIM_EXAMPLES } from '../shared/sim/examples';
import assert from 'node:assert/strict';
import test from 'node:test';
import { compile, dimsOf, parse, readUnit, sameDims } from '../shared/sim/expr';
import { ECONOMICS } from '../shared/sim/economics';
import { buildSim, type SimModel } from '../shared/sim/model';
import { parseUnit } from '../shared/quantities';
import type { SimSpec } from '../shared/sim/spec';

const value = (src: string, names: Record<string, number> = {}) => {
  const keys = Object.keys(names);
  return compile(parse(src), new Map(keys.map((k, i) => [k, i])))(Float64Array.from(keys.map((k) => names[k])));
};

const damped = (over: Partial<SimSpec> = {}): SimSpec => ({
  title: 'Φθίνουσα ταλάντωση',
  params: [
    { id: 'm', name: 'Μάζα', unit: 'kg', value: 1, min: 0.5, max: 4 },
    { id: 'k', name: 'Σταθερά ελατηρίου', unit: 'N/m', value: 100, min: 20, max: 200 },
    { id: 'b', name: 'Σταθερά απόσβεσης', unit: 'kg/s', value: 0.5, min: 0, max: 3 },
    { id: 'A', name: 'Πλάτος', unit: 'cm', value: 10, min: 1, max: 20 },
  ],
  time: { max: 5 },
  state: [
    { id: 'x', name: 'x', unit: 'cm', start: 'A', rate: 'v' },
    { id: 'v', name: 'υ', unit: 'm/s', start: '0', rate: '-(k*x + b*v)/m' },
  ],
  outputs: [
    { id: 'E', name: 'Ενέργεια', unit: 'J', expr: 'k*x^2/2 + m*v^2/2' },
    { id: 'T', name: 'Περίοδος χωρίς απόσβεση', unit: 's', expr: '2*pi*sqrt(m/k)' },
  ],
  views: [{ kind: 'time', y: { name: 'x', unit: 'cm' }, curves: [{ expr: 'x' }] }],
  ...over,
});
const model = (spec: unknown): SimModel => {
  const b = buildSim(spec);
  assert.ok(b.ok, b.ok ? '' : b.problems.join(' | '));
  return b.model;
};
const problems = (spec: unknown): string => {
  const b = buildSim(spec);
  assert.ok(!b.ok, 'should be refused');
  return b.problems.join(' | ');
};

test('formulas: one reading, the usual order, no code', () => {
  assert.equal(value('2 + 3*4^2/8 - -1'), 9);
  assert.equal(value('-2^2'), -4);
  assert.equal(value('2^3^2'), 512);
  assert.equal(value('if(a > 2, a, 0) + max(1, b)', { a: 3, b: 5 }), 8);
  assert.ok(Math.abs(value('ημ(π/6)') - 0.5) < 1e-12);
  for (const bad of ['', '2x', 'a b', 'sin 3', '(1+2', '1+', 'foo(2)', 'max(1)', 'a.b', 'a[0]', '`1`', 'x => 1', '1;2', "'a'"]) {
    assert.throws(() => value(bad, { a: 1, b: 1, x: 1 }), bad);
  }
  for (const word of ['constructor', '__proto__', 'toString', 'globalThis']) assert.throws(() => value(word), word);
  for (const word of ['constructor(1)', 'toString(1)', 'hasOwnProperty(1)']) assert.throws(() => value(word), word);
});

test('units: what a formula gives', () => {
  const of = (n: string) => readUnit({ m: 'kg', v: 'km/h', F: 'N', x: 'cm', P: '€/τεμ.', Q: 'τεμ.', a: '°' }[n]).dims;
  const gives = (src: string, unit: string) => sameDims(dimsOf(parse(src), of) ?? {}, readUnit(unit).dims);
  assert.ok(gives('m*v^2/2', 'J') && gives('F*x', 'kWh'.replace('kWh', 'J')) && gives('sqrt(F*x/m)', 'm/s') && gives('P*Q', '€') && gives('sin(a)', ''));
  assert.equal(readUnit('km/h').factor, 1000 / 3600);
  assert.equal(readUnit('m³').factor, 1);
  assert.equal(readUnit('cm²').factor, 1e-4);
  assert.throws(() => dimsOf(parse('F + m'), of), /adds/);
  // A plain number next to a unit is the usual slip of a written law: the refusal says how to mend it.
  assert.throws(() => dimsOf(parse('100 - 2*m'), of), /its own unit, as a const or a param/);
  assert.throws(() => dimsOf(parse('F + m'), of), (e: Error) => !/its own unit/.test(e.message));
  assert.throws(() => dimsOf(parse('sin(m)'), of), /sin/);
  assert.throws(() => dimsOf(parse('P + Q'), of));
  assert.notDeepEqual(readUnit('°C').dims, readUnit('K').dims, 'a law in kelvin does not take degrees Celsius');
  assert.deepEqual(readUnit('J/(kg·°C)').dims, { m: 2, s: -2, '°C': -1 });
});

test('the solver agrees with the exact solution', () => {
  const m = model(damped());
  const run = m.run();
  assert.ok(run.error < 1e-4);
  const [M, k, b, A] = [1, 100, 0.5, 0.1];
  const g = b / (2 * M), w = Math.sqrt(k / M - g * g);
  for (const t of [0.1, 0.77, 2.3, 4.99]) {
    const exact = A * Math.exp(-g * t) * (Math.cos(w * t) + (g / w) * Math.sin(w * t));
    const got = m.number('x', m.valuesAt(run, t));
    assert.ok(Math.abs(got - exact) < A * 2e-3, `t=${t}: ${got} ${exact}`);
  }
  const [E, T] = m.results(m.valuesAt(run, 0), 'el');
  assert.ok(Math.abs(E.value - 0.5) < 1e-9 && E.unit === 'J');
  assert.ok(Math.abs(T.value - 0.6283) < 1e-3);
});

test('sliders are kept inside their limits, whatever is asked', () => {
  const m = model(damped());
  const far = m.run({ m: 1e9, k: NaN, b: -5 });
  assert.equal(m.number('m', far.at[0]), 4);
  assert.equal(m.number('k', far.at[0]), 100);
  assert.equal(m.number('b', far.at[0]), 0);
});

test('a wrong model is refused, with the reason', () => {
  // A classic slip: the damping force without dividing by the mass.
  assert.match(problems(damped({ state: [{ id: 'x', name: 'x', unit: 'cm', start: 'A', rate: 'v' }, { id: 'v', name: 'v', unit: 'm/s', start: '0', rate: '-(k*x)/m - b*v' }] })), /adds/);
  assert.match(problems(damped({ outputs: [{ id: 'E', name: 'E', unit: 'J', expr: 'k*x/2' }] })), /gives/);
  assert.match(problems(damped({ outputs: [{ id: 'E', name: 'E', unit: 'J', expr: 'k*z^2' }] })), /"z"/);
  // Right units, wrong physics: the model's own check catches it.
  assert.match(problems(damped({ checks: [{ name: 'Ενέργεια', expr: 'E' }] })), /check/);
  // Not a number at one end of a slider.
  assert.match(problems(damped({ outputs: [{ id: 'q', name: 'q', unit: 's', expr: 'm/b' }] })), /b = 0/);
  // Too stiff for the time shown.
  assert.match(problems(damped({ time: { max: 100000 } })), /too fast|not a number/);
  assert.match(problems(damped({ params: [{ id: 'sin', name: 's', value: 1, min: 0, max: 2 }] })), /taken/);
  assert.match(problems({ title: 'x' }), /view/);
  for (const junk of [null, 3, 'x', [], { title: 'x', params: 'y' }, { title: 'x', params: [null] }]) problems(junk);
});

test('every unit the prompt offers is a real one, and fits its law', () => {
  // «H» was offered but unknown, so a right L/R was refused twice in the live check.
  const coil = damped({ params: [{ id: 'L', name: 'L', unit: 'H', value: 2, min: 1, max: 5 }, { id: 'R', name: 'R', unit: 'Ω', value: 4, min: 1, max: 9 }], consts: [], time: undefined, state: [], outputs: [{ id: 'tau', name: 'τ', unit: 's', expr: 'L/R' }], views: [{ kind: 'sweep', over: { id: 'r', name: 'R', unit: 'Ω', from: '1', to: '9' }, y: { name: 'τ', unit: 's', from: '0', to: '5' }, curves: [{ expr: 'L/r' }] }], checks: [] });
  const built = buildSim(coil);
  assert.ok(built.ok, built.ok ? '' : built.problems.join('; '));
  assert.equal(parseUnit('yr')!.factor / parseUnit('d')!.factor, 365.25);
  for (const u of ['Ω', 'H', 'Wb', 'F', 'T', 'd', 'yr', 'h', 'min']) assert.ok(parseUnit(u), u);
});

test('units turned by hand are refused: slips the live AI really made', () => {
  const fine = (spec: unknown) => { const b = buildSim(spec); assert.ok(b.ok, b.ok ? '' : b.problems.join('; ')); };
  // Units fit and the laws hold in all of these, yet the numbers are a hundred times off.
  const share = (expr: string) => damped({ outputs: [{ id: 'E', name: 'E', unit: '%', expr }] });
  assert.match(problems(share('100*x/A')), /by hand with 100/);
  fine(share('x/A'));
  const drawn = (y: string) => damped({ views: [{ kind: 'scene', x: ['-1', '1'], y: ['-1', '1'], items: [{ kind: 'box', x: '0', y, w: '0.2', h: '0.1' }] }] });
  assert.match(problems(drawn('A/100')), /A by hand/);
  fine(drawn('A/2'));
  const decay = (start: string, total: string) => ({
    title: 'Διάσπαση', params: [{ id: 'T', name: 'T', unit: 's', value: 2, min: 1, max: 6 }], time: { max: 12 },
    state: [{ id: 'N', name: 'N', unit: '%', start, rate: '-ln(2)/T*N' }, { id: 'M', name: 'M', unit: '%', start: '0', rate: 'ln(2)/T*N' }],
    outputs: [{ id: 'n', name: 'n', unit: '%', expr: 'N' }], views: [{ kind: 'time', y: { name: 'N', unit: '%' }, curves: [{ expr: 'N' }] }],
    checks: [{ name: 'σύνολο', expr: 'N + M', equals: total }],
  });
  assert.match(problems(decay('100', '100')), /10000 %/);
  fine(decay('1', '1'));
  const slow = (start: string) => ({
    title: 'Εκτόξευση', params: [{ id: 'f', name: 'f', unit: '%', value: 100, min: 50, max: 150 }], consts: [{ id: 'u', name: 'u', unit: 'm/s^2', value: 9 }, { id: 'vc', name: 'vc', unit: 'm/s', value: 7 }], time: { max: 1 },
    state: [{ id: 'v', name: 'v', unit: 'm/s', start, rate: '-u' }], outputs: [{ id: 'V', name: 'V', unit: 'm/s', expr: 'v' }], views: [{ kind: 'time', y: { name: 'v', unit: 'm/s' }, curves: [{ expr: 'v' }] }],
  });
  assert.match(problems(slow('(f/100)*vc')), /f by hand/);
  fine(slow('f*vc'));
  const built = buildSim(slow('f*vc'));
  assert.equal(built.ok && built.model.spec.consts![0].unit, 'm/s²', 'units are shown as in the books');
});

test('without damping the energy check holds', () => {
  const s = damped({ checks: [{ name: 'Διατήρηση ενέργειας', expr: 'E' }] });
  s.params[2] = { id: 'b', name: 'b', unit: 'kg/s', value: 0, min: 0, max: 1e-9 };
  const m = model(s);
  const [c] = m.checks(m.run(), 'el');
  assert.ok(c.ok && c.off < 1e-3);
});

test('running stays quick', () => {
  const m = model(damped());
  const t0 = performance.now();
  for (let i = 0; i < 20; i++) m.run({ k: 20 + i });
  const each = (performance.now() - t0) / 20;
  assert.ok(each < 60, `${each.toFixed(1)} ms`);
});

test('every economics experiment passes the same checks as one from the AI', () => {
  for (const [id, spec] of Object.entries(ECONOMICS)) {
    const b = buildSim(spec);
    assert.ok(b.ok, `${id}: ${b.ok ? '' : b.problems.join(' | ')}`);
    for (const c of b.model.checks(b.model.run(), 'el')) assert.ok(c.ok, `${id}: ${c.name}`);
  }
});

const economics = (id: string, settings: Record<string, number> = {}) => {
  const m = model(ECONOMICS[id]);
  const run = m.run(settings);
  return Object.fromEntries(m.results(run.at[0], 'el').map((r) => [r.id, r.value]));
};
const near = (a: number, b: number, what = '') => assert.ok(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), `${what} ${a} ≠ ${b}`);

test('economics: the numbers of worked exercises', () => {
  // Q_D = 120 − 4P, Q_S = 20 + 6P: P = 10, Q = 80. Demand up by 20%: 144 − 4,8P = 20 + 6P.
  let r = economics('market');
  near(r.P0, 10); near(r.Q0, 80); near(r.short, 0);
  r = economics('market', { sD: 20 });
  near(r.Pe, 124 / 10.8); near(r.Qe, 20 + (6 * 124) / 10.8); near(r.short, 16);
  r = economics('market', { P: 15 });
  near(r.extra, 110 - 60); near(r.short, 0);
  // Q = 100 − 5P from 4 to 6: 80 and 70; at the point −0,25; over the arc −5·10/150.
  r = economics('elasticity');
  near(r.E1, -0.25); near(r.Ea, -1 / 3); near(r.S1, 320); near(r.S2, 420); near(r.Pm, 10);
  r = economics('costs', { Q: 10, FC: 100, c1: 30, P: 30 });
  near(r.VC, 150); near(r.TC, 250); near(r.AVC, 15); near(r.ATC, 25); near(r.MC, 15); near(r.Pv, 15); near(r.Qs, 40 / 3);
  assert.equal(economics('costs', { P: 14 }).Qs, 0, 'below the least AVC nothing is supplied');
  r = economics('gdp');
  near(r.N1, 2000); near(r.N2, 2640); near(r.R2, 2300); near(r.gR, 15); near(r.gN, 32);
  r = economics('labour');
  near(r.u, (500 / 4500) * 100); near(r.inf, 5);
  r = economics('demand', { s: 20 });
  near(r.Q1, 60); near(r.Q3, 72);
  r = economics('ppf', { n: 1, Xm: 100, Ym: 80, X: 50, dX: 10 });
  near(r.most, 40); near(r.cost, 0.8);
});

test('the ready simulations of the studio pass their own checks', () => {
  for (const [id, spec] of Object.entries(SIM_EXAMPLES)) {
    const built = buildSim(spec);
    assert.ok(built.ok, `${id}: ${built.ok ? '' : built.problems.join('; ')}`);
    assert.ok(JSON.stringify(spec).length < 4000, `${id} fits in a lesson's settings`);
  }
});
