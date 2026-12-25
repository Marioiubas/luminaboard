import test from 'node:test';
import assert from 'node:assert/strict';
import { checkSteps } from '../shared/math/steps';

/** A second opinion that shares nothing with the checker: plain numbers, a fine grid and bisection. */
const js = (s: string) => new Function('x', `return ${s
  .replace(/ln\(/g, 'Math.log(').replace(/√\(/g, 'Math.sqrt(').replace(/(\d)\s*(?=[x(])/g, '$1*').replace(/x\s*(?=\()/g, 'x*').replace(/\)\s*(?=[\d(x])/g, ')*').replace(/\^/g, '**').replace(/^-/, '0-').replace(/\(-/g, '(0-').replace(/([=<>])-/g, '$10-')}`) as (x: number) => number;
function roots(line: string): number[] {
  const out: number[] = [];
  for (const one of line.split(' ή ')) {
    const [l, r] = one.split('=').map(js);
    const h = (x: number) => l(x) - r(x);
    const put = (v: number) => { if (!out.some((o) => Math.abs(o - v) < 1e-5)) out.push(v); };
    const step = 1 / 64;
    for (let x = -40 - step / 3; x < 40; x += step) {
      let a = x, b = x + step, u = h(a);
      const v = h(b);
      if (!Number.isFinite(u) || !Number.isFinite(v)) continue;
      if (u * v < 0) { for (let i = 0; i < 60; i++) { const m = (a + b) / 2, w = h(m); if (u * w <= 0) b = m; else { a = m; u = w; } } if (Math.abs(h((a + b) / 2)) < 1e-4) put((a + b) / 2); continue; }
      // A root that only touches.
      const m = h(x + step / 2);
      if (Math.abs(m) < 1e-2) { let p = a, q = b; for (let i = 0; i < 70; i++) { const c = p + (q - p) / 3, d = q - (q - p) / 3; if (Math.abs(h(c)) < Math.abs(h(d))) q = d; else p = c; } if (Math.abs(h((p + q) / 2)) < 1e-10) put(Number(((p + q) / 2).toFixed(7))); }
    }
  }
  return out.sort((a, b) => a - b);
}
const alike = (a: number[], b: number[]) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 2e-5);

let state = 1;
const rand = (a: number, b: number) => { state = (state * 48271) % 2147483647; return a + (state % (b - a + 1)); };
const nz = (a: number, b: number) => { for (;;) { const v = rand(a, b); if (v) return v; } };
const plus = (v: number) => (v < 0 ? `-${-v}` : `+${v}`);
const frac = (p: number, q: number) => `(${p})/(${q})`;

/** Solutions worked by hand once and filled with random numbers. */
const EXERCISES: Array<() => string[]> = [
  () => { const a = nz(2, 6), b = nz(-9, 9), c = nz(-9, 9), d = nz(-9, 9); return [`${a}(x${plus(b)})${plus(c)}=${d}`, `${a}x${plus(a * b)}${plus(c)}=${d}`, `${a}x=${d}${plus(-a * b)}${plus(-c)}`, `${a}x=${d - a * b - c}`, `x=${frac(d - a * b - c, a)}`]; },
  () => { const p = nz(-7, 7), q = nz(-7, 7); return p === q ? [`x^2${plus(-2 * p)}x${plus(p * p)}=0`, `(x${plus(-p)})^2=0`, `x=${p}`] : [`x^2${plus(-(p + q) || 1)}x${plus(p * q)}${p + q ? '' : '-1x'}=0`, `(x${plus(-p)})(x${plus(-q)})=0`, `x${plus(-p)}=0 ή x${plus(-q)}=0`, `x=${p} ή x=${q}`]; },
  () => { const a = nz(2, 5), b = nz(1, 9), c = nz(1, 9), k = nz(1, 6); return [`(x${plus(b)})^2-(x${plus(-c)})^2=${k}`, `x^2+${2 * b}x+${b * b}-x^2+${2 * c}x-${c * c}=${k}`, `${2 * b + 2 * c}x=${k - b * b + c * c}`, `x=${frac(k - b * b + c * c, 2 * b + 2 * c)}`].map((s) => s.replace('zz', String(a))); },
  () => { const r = rand(1, 6), a = rand(1, 5), b = (r + a) ** 0.5; void b; const s = rand(1, 4); return [`√(x+${a})=x-${s}`, `x+${a}=(x-${s})^2`, `x+${a}=x^2-${2 * s}x+${s * s}`, `x^2-${2 * s + 1}x${plus(s * s - a || 0)}=0`]; },
  () => { const a = nz(1, 6), b = nz(2, 9); return [`ln(x)+ln(x+${a})=ln(${b * (a + b)})`, `ln(x(x+${a}))=ln(${b * (a + b)})`, `x^2+${a}x-${b * (a + b)}=0`, `x=${b} ή x=${-a - b}`, `x=${b}`]; },
  () => { const a = nz(1, 6), b = nz(1, 6), k = nz(2, 5); return [`(x+${a})/(x-${b})=${k}`, `x+${a}=${k}(x-${b})`, `x+${a}=${k}x-${k * b}`, `${k - 1}x=${a + k * b}`, `x=${frac(a + k * b, k - 1)}`]; },
];
const fix = (s: string) => s.replace(/\+0(?=[=])/g, '').replace(/(^|[^\d.)])1x/g, '$1x').replace(/\+-/g, '-');

test('right solutions are never called wrong', () => {
  state = 7;
  for (let i = 0; i < 300; i++) {
    const lines = EXERCISES[i % EXERCISES.length]().map(fix);
    const r = checkSteps(lines.join('\n'));
    assert.equal(r.first, null, `${lines.join(' | ')} → line ${r.first}: ${r.lines.find((l) => l.status === 'wrong')?.say}`);
    assert.ok(!r.lines.some((l) => l.status === 'unsure'), `unsure: ${lines.join(' | ')}`);
  }
});

test('one unknown beyond the exact algebra: a gained root is a warning, a lost one a mistake', () => {
  const of = (...lines: string[]) => at(lines.join('\n')).lines.map((l) => l.status).join(' ');
  assert.equal(of('√|x|=x-2', '|x|=(x-2)^2', 'x=1 ή x=4', 'x=4'), 'start care ok ok');
  assert.equal(of('√(|x|+4)=x-2', '|x|+4=x^2-4x+4'), 'start care');
  assert.equal(of('√|x|=x-2', '|x|=(x+2)^2'), 'start wrong');
  assert.equal(of('√|x|=x-2', '|x|=(x-2)^2', 'x=1'), 'start care wrong');
  assert.equal(of('x^(1/3)=2', 'x=8'), 'start ok');
  assert.equal(of('x^(1/3)=2', 'x=6'), 'start wrong');
  assert.equal(of('|2x-1|=3', '2x-1=3'), 'start wrong');
  assert.equal(of('|2x-1|=3', '2x-1=3 ή 2x-1=-3', 'x=2 ή x=-1'), 'start ok ok');
});

test('right solutions are never called wrong on a slow device either', (t) => {
  const real = Date.now;
  t.after(() => { Date.now = real; });
  const others = [['x^2-4+(x-2)=(x-2)(x+3)=x^2+x-6'], ['x^2ln(x)-x^2=0', 'x^2(ln(x)-1)=0', 'ln(x)=1', 'x=e'], ['(x+1)^2=x^2+2x+1']];
  state = 7;
  let runs = 0, unsure = 0;
  for (const lines of [...EXERCISES.map((make) => make().map(fix)), ...others]) {
    const text = lines.join('\n'), t0 = real();
    let looks = 0;
    Date.now = () => { looks++; return t0; };
    const whole = checkSteps(text);
    if (whole.first !== null) { Date.now = real; assert.fail(`${text}: ${JSON.stringify(whole)}`); }
    const all = looks;
    // One line's working takes too long, at each place in turn; or the whole does.
    for (let k = 0; k < 24; k++) for (const jump of [4500, 60_000]) {
      const from = Math.floor((all * k) / 24);
      looks = 0;
      Date.now = () => (++looks > from ? t0 + jump : t0);
      const r = checkSteps(text);
      Date.now = real;
      runs++;
      assert.equal(r.first, null, `${lines.join(' | ')} (${from}/${all}, ${jump}) → line ${r.first}: ${r.lines.find((l) => l.status === 'wrong')?.say}`);
      assert.notEqual(r.end, 'wrong');
      if (r.lines.some((l) => l.status === 'unsure')) unsure++;
    }
  }
  assert.ok(runs > 400 && unsure > 20, `${runs} runs, ${unsure} with something unsure`);
});

test('a planted mistake is found on its own line, as a second solver sees it', () => {
  state = 99;
  let planted = 0, named = 0;
  for (let i = 0; i < 600; i++) {
    const lines = EXERCISES[i % EXERCISES.length]().map(fix);
    const at = rand(1, lines.length - 1);
    // One number on that line becomes another one, or one sign turns.
    const spots = [...lines[at].matchAll(/(?<![\d^])\d+(?!\d)/g)];
    const signs = [...lines[at].matchAll(/(?<=[\dx)])[+-]/g)];
    const useSign = rand(0, 1) === 1 && signs.length;
    const m = useSign ? signs[rand(0, signs.length - 1)] : spots[rand(0, spots.length - 1)];
    if (!m) continue;
    const now = useSign ? (m[0] === '+' ? '-' : '+') : String(Number(m[0]) + nz(1, 3));
    const bad = lines[at].slice(0, m.index) + now + lines[at].slice(m.index! + m[0].length);
    const truth = roots(lines[0]), before = roots(lines[at - 1]), after = roots(bad);
    // Only when the second solver is sure the line lost a solution the exercise really has.
    if (truth.some((t) => Math.abs(t) > 38) || truth.every((t) => after.some((v) => Math.abs(v - t) < 2e-5)) || alike(before, after)) continue;
    planted++;
    const r = checkSteps([...lines.slice(0, at), bad, ...lines.slice(at + 1)].join('\n'));
    assert.equal(r.first, at + 1, `${lines.slice(0, at).join(' | ')} | >>${bad}<< → ${r.first} (${r.lines.map((l) => l.status).join(',')})`);
    assert.equal(r.end, 'wrong');
    if (r.lines.find((l) => l.status === 'wrong')!.slip) named++;
  }
  assert.ok(planted > 350, `only ${planted} planted`);
  assert.ok(named > planted * 0.4, `named ${named} of ${planted}`);
});

const at = (text: string, lang: 'el' | 'en' = 'el') => checkSteps(text, lang);
const slip = (text: string) => at(text).lines.find((l) => l.status === 'wrong')?.slip ?? '';

test('well-known slips are named', () => {
  for (const [text, line, name] of [
    ['(x+3)^2=16+x\nx^2+9=16+x', 2, /2αβ/],
    ['5-(2x-3)=4\n5-2x-3=4', 2, /όλους/],
    ['3x+5=11\n3x=11+5', 2, /αλλάζει μέλος/],
    ['x^2=4x\nx=4', 2, /κοινό παράγοντα/],
    ['x^2=9\nx=3', 2, /δύο/],
    ['-2x>6\nx>-3', 2, /αρνητικό/],
    ['x/2+x/3=5\n2x/5=5', 2, /παρονομαστές δεν προστίθενται/],
    ['ln x + ln(x-2) = ln 3\nln(2x-2)=ln 3', 2, /\\ln\(αβ\)/],
    ['f(x)=x^2 e^x\nf\'(x)=2x e^x', 2, /γινομένου/],
    ['f(x)=ln(3x+1)\nf\'(x)=1/(3x+1)', 2, /Σύνθετη/],
    ['f(x)=x^3\nf\'(x)=x^2', 2, /εκθέτης μπροστά/],
    ['f(x)=συν(x)\nf\'(x)=ημ(x)', 2, /μείον/],
    ['f(x)=(x+1)/(x-2)\nf\'(x)=((x-2)+(x+1))/(x-2)^2', 2, /μείον/],
    ['4x=2\nx=2', 2, /ανάποδα/],
    ['3(x+2)=9\n3x+2=9', 2, /κάθε/],
    ['(2x)^2=16\n2x^2=16', 2, /παράγοντες/],
  ] as Array<[string, number, RegExp]>) {
    assert.equal(at(text).first, line, text);
    assert.match(slip(text), name, text);
  }
});

test('extra solutions are allowed on the way and must go at the end', () => {
  const head = '√(x+3)=x-3\nx+3=(x-3)^2\nx^2-7x+6=0\n';
  assert.equal(at(`${head}x=1 ή x=6\nx=6`).end, 'done');
  assert.equal(at(`${head}x=1 απορρίπτεται ή x=6 δεκτή`).end, 'done');
  assert.equal(at(`${head}x=1 ή x=6\nx=1 απορρίπτεται`).end, 'done');
  const kept = at(`${head}x=1 ή x=6`);
  // Squaring is allowed; the mistake is on the line that keeps the value.
  assert.equal(kept.first, 4);
  assert.match(kept.lines[3].say!, /απορριφθεί/);
  assert.equal(at(`${head}x=1 ή x=6\nx=6 απορρίπτεται`).end, 'wrong');
});

test('ways of writing a solution', () => {
  for (const text of [
    '2x+3=7 ⇔ 2x=4 ⇔ x=2', '2x+3=7 <=> 2x=4 <=> x=2', 'x^2-5x+6=0\nΔ=25-24=1\nx=(5±1)/2\nx1=3, x2=2', 'x^2-5x+6=0\nx=2 και x=3', '3x=2\nx=0,67', '3x=2\nx≈0.67',
    'x^2+4=0\nx^2=-4\nαδύνατη', 'x^2+4=0\nη εξίσωση δεν έχει πραγματικές λύσεις', '2(x+1)=2x+2\n0x=0\nισχύει για κάθε x', '(x-2)(x+5)=0\nx-2=0\nx=2\nx+5=0\nx=-5',
    'x^2-4>0\nx∈(-∞,-2)∪(2,+∞)', 'x^2-4<=0\nx∈[-2,2]', '-3<2x+1<5\n-4<2x<4\n-2<x<2', 'x^2-4<0\nx>-2 και x<2', 't^2=16\nt=4 ή t=-4', '\\frac{x}{2}=3\nx=6', 'άρα 2x=4\nοπότε x=2', 'e^x=5\nx=ln5',
    'x^4-5x^2+4=0\nx^2=1 ή x^2=4\nx=±1 ή x=±2',
  ]) assert.equal(at(text).end, 'done', `${text} → ${JSON.stringify(at(text).lines.at(-1))}`);
});

test('functions, values, integrals and formulas', () => {
  const f = at('f(x)=x^2 e^x\nf\'(x)=2x e^x+x^2 e^x\n=x e^x (x+2)\nf\'(x)=0\nx=0 ή x=-2\nf(0)=0\nf(-2)=4/e^2');
  assert.equal(f.first, null); assert.equal(f.end, 'done');
  assert.equal(at('f(x)=x^2-3x\nf(2)=2').first, 2);
  assert.equal(at('f(x)=x^3\nf\'(x)=3x^2\nf\'\'(x)=6x').end, 'done');
  assert.equal(at('∫(2x+συνx)dx = x^2+ημx+c').end, 'done');
  assert.equal(at('∫(2x+συνx)dx = x^2-ημx+c').first, 1);
  assert.match(at('∫ x^2 dx = x^3/3').lines[1].say!, /\+c/);
  assert.equal(at('v=v0+a t\nt=(v-v0)/a').first, null);
  assert.equal(at('v=v0+a t\nt=v-v0/a').first, 2);
  assert.equal(at('(2x-1)^2-(x+1)(x-1)\n=4x^2-4x+1-x^2+1\n=3x^2-4x+2').end, 'done');
});

test('after the first mistake the right steps are recognised', () => {
  assert.deepEqual(at('3x+5=11\n3x=11+5\n3x=16\nx=16/3').lines.map((l) => l.status), ['start', 'wrong', 'follows', 'follows']);
});

test('what cannot be judged is never called wrong', () => {
  for (const text of ['2ημx=1\nx=2κπ+π/6 ή x=2κπ+5π/6', 'Έστω ένα τρίγωνο ΑΒΓ\nΑΒ=5', '|x-2|=3\nx-2=3 ή x-2=-3', 'x+y=5\nx-y=1\nx=3', 'hello', '', '((((', 'x^3-3x+1=0\nx=0,347 ή x=1,532 ή x=-1,879', '√(x^2)=3\nx=3 ή x=-3', 'x^2-3x+λ=0\nΔ=9-4λ'])
    assert.equal(at(text).first, null, `${text} → ${JSON.stringify(at(text).lines)}`);
  // Long or strange input ends quickly.
  const t0 = Date.now();
  at(Array.from({ length: 60 }, (_, i) => `(x+${i})^9=ln(x+${i})^7+e^(x^3)`).join('\n'));
  assert.ok(Date.now() - t0 < 9000, `${Date.now() - t0} ms`);
});

test('English', () => {
  assert.match(at('3x+5=11\n3x=11+5', 'en').lines[1].slip!, /changes side/);
});

/** The whole solution: the formula, the numbers in it, the result. */
const PHYSICS: Array<(a: number, b: number, c: number) => [string, string, number]> = [
  (a, b) => ['R = V / I', `R = ${a} / ${b}`, a / b],
  (a, b) => ['F = m*a', `F = ${a}*${b}`, a * b],
  (a, b) => ['K = 1/2*m*v^2', `K = 1/2*${a}*${b}^2`, a * b * b / 2],
  (a, b, c) => ['v = v0 + a*t', `v = ${a} + ${b}*${c}`, a + b * c],
  (a, b, c) => ['T1 = T2*V1/V2', `T1 = ${a}*${b}/${c}`, a * b / c],
  (a, b) => ['T = 2*π*√(m/k)', `T = 2*π*√(${a}/${b})`, 2 * Math.PI * Math.sqrt(a / b)],
  (a, b) => ['R = \\frac{V}{I}', `R = \\frac{${a}\\,\\text{V}}{${b}\\,\\text{A}}`, a / b],
];
test('numbers in the place of letters are no mistake, and the sum after them is checked', () => {
  state = 11;
  for (let i = 0; i < 280; i++) {
    const [formula, put, v] = PHYSICS[i % PHYSICS.length](rand(2, 40), rand(2, 9), rand(2, 9));
    const result = (x: number) => `${formula.split('=')[0]}= ${Number.isInteger(x) ? x : x.toFixed(3)}`;
    const good = at([formula, put, result(v)].join('\n'));
    assert.deepEqual(good.lines.map((l) => l.status), ['start', 'note', 'ok'], `${put} → ${result(v)}: ${JSON.stringify(good.lines.at(-1))}`);
    assert.equal(at([formula, put, result(v + nz(1, 4))].join('\n')).first, 3, `${put} → ${result(v)} and more`);
  }
});

test('formulas with units, powers of ten and an unknown on the other side', () => {
  const of = (...lines: string[]) => at(lines.join('\n')).lines.map((l) => l.status).join(' ');
  for (const [text, want] of [
    [['R = V/I', 'R = 12V/3A', 'R = 4Ω'], 'start note ok'],
    [['F = m*a', 'F = 2 kg * 5 m/s^2', 'F = 10 N'], 'start note ok'],
    [['F = m*a', 'F = 2 kg * 5 m/s^2', 'F = 7 N'], 'start note wrong'],
    [['F = m*a', 'F = 5 N', 'F = 10 N'], 'start unsure wrong'],
    // Five times the mass, not five metres.
    [['F = m*a', 'F = 5 m', 'F = 10'], 'start note unsure'],
    [['V = I*R', '12 V = 3 A * R', 'R = 4 Ω'], 'start note ok'],
    [['V = I*R', '12 = 3*R', 'R = 6'], 'start note wrong'],
    [['I = V/R', 'R = V/I', 'R = 12/3', 'R = 6'], 'start ok note wrong'],
    [['v^2 = 2*g*h', 'v^2 = 2*10*5', 'v^2 = 100', 'v = 10'], 'start note ok care'],
    [['E = h*c/λ', 'E = 6.63*10^-34*3*10^8/(5*10^-7)', 'E = 3.98*10^-19'], 'start note ok'],
    [['E = h*c/λ', 'E = 6.63*10^-34*3*10^8/(5*10^-7)', 'E = 3.98*10^-18'], 'start note wrong'],
    [['c = n/V', 'c = 0,5/0,25', 'c = 2 M'], 'start note ok'],
    [['R = V/I = 12/3 = 4'], 'start note ok'],
    // 3 mA is not 3 A.
    [['R = V/I', 'R = 12 V / 3 mA', 'R = 4000 Ω'], 'start note ok'],
    [['R = V/I', 'R = 12 V / 3 mA', 'R = 4 kΩ'], 'start note ok'],
    [['R = V/I', 'R = 12 V / 3 mA', 'R = 4 Ω'], 'start note unsure'],
    [['R = V/I', 'R = 12 V / 3 mA', 'R = 5 kΩ'], 'start note wrong'],
    [['V = I*R', '12 V = 3 mA * R', 'R = 4000'], 'start note ok'],
    // v² may have become 9 in the head.
    [['K = 1/2*m*v^2', 'K = 0.5*2*9', 'K = 9'], 'start unsure ok'],
  ] as Array<[string[], string]>) assert.equal(of(...text), want, text.join(' | '));
});

test('mistakes in algebra with letters are still mistakes', () => {
  for (const text of ['A = (a+b)^2\nA = a^2 + b^2', 'A = (a^2-b^2)/(a-b)\nA = a - b', 'A = a*(b+c) - a*b - a*c\nA = 1', 'A = (x+1)^2 - x^2 - 2*x\nA = 2', 'V = I*R\nI = V*R', 'V = I*R\nR = I/V'])
    assert.equal(at(text).first, 2, text);
});
