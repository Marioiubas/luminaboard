import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkSteps } from '../shared/math/steps';

/** Whole solutions of physics and chemistry exercises, all of them right. */
const RIGHT = readFileSync(new URL('./fixtures/solutions.txt', import.meta.url), 'utf8').split(/^# /m).slice(1).map((b) => { const [name, ...lines] = b.trim().split('\n'); return { name, lines }; });
const of = (...lines: string[]) => checkSteps(lines.join('\n')).lines.map((l) => l.status).join(' ');

test('a right solution of physics or chemistry has no wrong line', () => {
  let sure = 0, all = 0;
  for (const { name, lines } of RIGHT) {
    const got = checkSteps(lines.join('\n'));
    assert.equal(got.first, null, `${name}: ${JSON.stringify(got.lines.find((l) => l.status === 'wrong'))}`);
    all += got.lines.length;
    sure += got.lines.filter((l) => l.status !== 'unsure').length;
  }
  assert.ok(RIGHT.length > 260 && sure / all > 0.94, `${sure} of ${all} lines read with certainty`);
});

test('the one mistake of a solution is found on its line, and no other line is called wrong', () => {
  const blocks = readFileSync(new URL('./fixtures/mistakes.txt', import.meta.url), 'utf8').split(/^# /m).slice(1);
  let wrong = 0, asked = 0;
  for (const b of blocks) {
    const [head, ...lines] = b.trim().split('\n'), [name, n] = head.split('|').map((s) => s.trim());
    const got = checkSteps(lines.join('\n'));
    assert.ok(got.first === null || got.first === Number(n), `${name}: line ${got.first} was called wrong, the mistake is on line ${n}`);
    if (got.first !== null) wrong++;
    else if (got.lines.some((l) => l.line === Number(n) && l.status === 'care')) asked++;
  }
  // A value carried over wrongly may also be one the exercise gives, so it is asked about, not called wrong.
  assert.ok(blocks.length === 100 && wrong >= 70 && wrong + asked >= 88, `${wrong} called wrong, ${asked} asked about, of ${blocks.length}`);
});

test('broken text never stops the check', () => {
  let seed = 7;
  const r = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  const bits = ['=', '(', ')', '^', '/', '·', '[', ']', '{', '}', '\\frac', '_', '²', ' ', '≈', '%', ',', '-', 'm/s', '√', "'"];
  for (let k = 0; k < 400; k++) {
    const b = [...RIGHT[r(RIGHT.length)].lines];
    for (let j = 0; j < 1 + r(3); j++) { const i = r(b.length), l = b[i], p = r(l.length + 1); b[i] = r(2) ? l.slice(0, p) + bits[r(bits.length)] + l.slice(p) : l.slice(0, p) + l.slice(p + 1 + r(3)); }
    assert.doesNotThrow(() => checkSteps(b.join('\n')), b.join(' | '));
  }
});

test('a unit on both sides, the sine of an angle, a value carried over', () => {
  assert.match(of('P = 1500*20 = 30000 W = 3 kW'), /wrong$/);
  assert.doesNotMatch(of('P = 1500*20 = 30000 W = 30 kW'), /wrong|unsure/);
  assert.equal(of('n1*ημθ1 = n2*ημθ2', 'ημθ2 = n2*ημθ1/n1'), 'start wrong');
  assert.equal(of('n1*ημθ1 = n2*ημθ2', 'ημθ2 = n1*ημθ1/n2'), 'start ok');
  assert.doesNotMatch(of('Π = A·υ = 2·10^-4·4 = 8·10^-4 m³/s = 0,8 L/s'), /wrong/);
  const carried = checkSteps('I = 220/22 = 10 A\nQ = I²·R·t = 12²·22·60 = 190080 J').lines[1];
  assert.equal(carried.status, 'care');
  assert.match(carried.say ?? '', /\$I=10\$/);
});

test('a number that changes on the way is found on its own line', () => {
  let tried = 0, found = 0;
  const missed: string[] = [];
  for (const { name, lines } of RIGHT) for (const l of checkSteps(lines.join('\n')).lines) {
    // V = 4 m/s: the only number of a line that was found right.
    const m = l.status === 'ok' ? /^([^=]+= )(\d+(?:,\d+)?)(?![\d,]*\s*(?:\*|\\cdot|\/|√|π|\\|\^))(.*)$/.exec(lines[l.line - 1]) : null;
    if (!m || m[2] === '0' || /[=\d]/.test(m[3].replace(/s\^2|m\^2/g, ''))) continue;
    const bad = `${m[1]}${String(Number(m[2].replace(',', '.')) * 1.37).slice(0, 6).replace('.', ',')}${m[3]}`;
    const at = checkSteps([...lines.slice(0, l.line - 1), bad, ...lines.slice(l.line)].join('\n')).lines.find((x) => x.line === l.line)!;
    tried++;
    if (at.status === 'wrong') found++; else missed.push(`${name}: ${bad} (${at.status})`);
  }
  assert.ok(tried > 50 && found / tried > 0.95, `${found} of ${tried}: ${missed.join(' | ')}`);
});

test('mistakes in the letters of a formula', () => {
  for (const [text, want] of [
    [['P*V = n*R*T', 'n = R*T/(P*V)'], 'start wrong'],
    [['1/2*m*v^2 = m*g*h', 'v = 2*g*h'], 'start wrong'],
    [['F = k*q1*q2/r^2', 'r = k*q1*q2/F'], 'start wrong'],
    [['F - T = m*a', 'F = m*a - T'], 'start wrong'],
    [['K_{max} = hf - \\varphi', '\\varphi = hf + K_{max}'], 'start wrong'],
    [['E = K + U', 'K = E + U'], 'start wrong'],
    // A mistake far from the formula it breaks.
    [['Rολ = R1 + R2', 'I = V/Rολ', 'Rολ = I/V'], 'start note wrong'],
  ] as Array<[string[], string]>) assert.equal(of(...text), want, text.join(' | '));
});

test('formulas side by side: each line is checked with the one it comes from', () => {
  for (const [text, want] of [
    [['E = B*v*L', 'I = E/(R+r)', 'F = B*I*L', 'F = B^2*L^2*v/(R+r)'], 'start note note ok'],
    [['T - m1*g = m1*a', 'm2*g - T = m2*a', 'm2*g - m1*g = (m1+m2)*a'], 'start note ok'],
    [['Vπ = E - I*r', 'Vπ = 12 - 2*1', 'Vπ = 9 V'], 'start note wrong'],
    [['pH = -log[H3O+]', 'pH = -log(10^-3)', 'pH = 3'], 'start note ok'],
    [['P*V = n*R*T', 'n = PV/RT'], 'start ok'],
    // Two solutions, one under the other.
    [['s = v0*t + 1/2*a*t^2', '24 = 2*t + 1/2*2*t^2', 't^2 + 2*t - 24 = 0', 't = 4 s', 't = -6 s'], 'start note ok care ok'],
    [['Z = 20', 'N = 40 - 20', 'N = 20'], 'start note ok'],
    // The same letter for a second body.
    [['K = 1/2*m*v^2', 'K = 1/2*2*3^2', 'K = 9 J', 'U = m*g*h', 'U = 2*10*5', 'U = 100 J'], 'start note ok note note ok'],
    // After a mistake, what follows from it is not a second one.
    [['V = I*R', 'V = 2*5', 'V = 12', 'V = 12 V'], 'start note wrong follows'],
  ] as Array<[string[], string]>) assert.equal(of(...text), want, text.join(' | '));
});

test('what is right only under a condition asks for the reason', () => {
  assert.equal(of('Ka = x^2/(c-x)', 'Ka = x^2/c'), 'start care');
  assert.equal(of('v^2 = 2*g*h', 'v^2 = 100', 'v = 10'), 'start unsure care');
  assert.equal(of('m1*v1 + m2*v2 = (m1+m2)*V', 'm1*v1 - m2*v2 = (m1+m2)*V'), 'start care');
});

test('units: a thousand is forgiven only when a unit explains it', () => {
  assert.equal(of('m = n*Mr', 'm = 0,2*44', 'm = 8,8 g'), 'start note ok');
  assert.equal(of('m = n*Mr', 'm = 0,2*44', 'm = 9,8 g'), 'start note wrong');
  assert.equal(of('v = 90 km/h = 25 m/s', 'v = 25 m/s'), 'start ok');
  assert.equal(of('v = 90 km/h = 20 m/s', 'v = 20 m/s').split(' ')[0], 'wrong');
});

test('a very long solution ends in time', () => {
  const t0 = Date.now();
  checkSteps(Array.from({ length: 60 }, (_, i) => `a*b+c*d-e1*f1 = (a+b+c)^${(i % 4) + 1}/(d+e1)-f1*a^${i % 5}`).join('\n'));
  assert.ok(Date.now() - t0 < 9000, `${Date.now() - t0} ms`);
});
