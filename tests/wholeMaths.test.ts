import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkSteps } from '../shared/math/steps';
import { outcome } from '../shared/math/evidence';
import { typed } from '../shared/math/typed';
import { compareMath } from '../shared/math/equivalence';

const read = (name: string) => readFileSync(new URL(`./fixtures/${name}.txt`, import.meta.url), 'utf8').split(/^# /m).slice(1).map((b) => { const [head, ...lines] = b.trim().split('\n'); return { head, lines }; });
const RIGHT = read('maths-solutions');
const of = (...lines: string[]) => checkSteps(lines.join('\n')).lines.map((l) => l.status).join(' ');

test('a right solution of maths has no wrong line', () => {
  let sure = 0, all = 0;
  const read: number[] = [];
  for (const { head, lines } of RIGHT) {
    const got = checkSteps(lines.join('\n'));
    assert.equal(got.first, null, `${head}: ${JSON.stringify(got.lines.find((l) => l.status === 'wrong'))}`);
    all += got.lines.length;
    sure += got.lines.filter((l) => l.status !== 'unsure').length;
    read.push(sure / all);
  }
  // The last two batches hold more areas, vectors and limits, where more lines stay unsure.
  assert.ok(read[209] > 0.94, `${read[209]} of the first four batches`);
  assert.ok(RIGHT.length >= 350 && sure / all > 0.92, `${sure} of ${all} lines read with certainty`);
});

test('the one mistake of a maths solution is found on its line', () => {
  const blocks = read('maths-mistakes');
  let found = 0, early = 0;
  for (const { head, lines } of blocks) {
    const [, n] = head.split('|').map((s) => s.trim()), got = checkSteps(lines.join('\n'));
    if (got.first === Number(n) || (got.first === null && got.lines.some((l) => l.line === Number(n) && l.status === 'care'))) found++;
    else if (got.first !== null) early++;
  }
  assert.ok(blocks.length >= 195 && found / blocks.length >= 0.88 && early <= 4, `${found} found, ${early} on another line, of ${blocks.length}`);
});

test('two equations on two lines are one system', () => {
  assert.doesNotMatch(of('x + y = 0,5', '32x + 46y = 19,5', 'x = 0,5 - y', '16 - 32y + 46y = 19,5', '14y = 3,5', 'y = 0,25 mol', 'x = 0,25 mol'), /wrong/);
  assert.match(of('x + y = 5', 'x - y = 1', '2x = 6', 'x = 3', 'y = 1'), /wrong$/);
});

test('the end of a domain is a root only where the function has a value', () => {
  assert.doesNotMatch(of('x^2ln(x)-x^2=0', 'x^2(ln(x)-1)=0', 'ln(x)=1', 'x=e'), /wrong/);
});

test('broken maths never stops the check, and it ends in time', () => {
  let seed = 11;
  const r = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  const bits = ['=', '(', ')', '^', '/', '·', '[', ']', '{', '}', '\\frac', '_', '²', ' ', '≤', '|', ',', '-', '∞', '√', "'", '\\int', '\\lim', 'ή', 'x', '0'];
  for (let k = 0; k < 250; k++) {
    const b = [...RIGHT[r(RIGHT.length)].lines], i = r(b.length), at = r(b[i].length + 1);
    b[i] = b[i].slice(0, at) + bits[r(bits.length)] + b[i].slice(at + r(3));
    if (r(4) === 0) b.splice(r(b.length), 1);
    if (r(5) === 0) b.push(...RIGHT[r(RIGHT.length)].lines.slice(0, 3));
    const t = Date.now(), got = checkSteps(b.join('\n'));
    assert.ok(Array.isArray(got.lines), b.join('\n'));
    assert.ok(Date.now() - t < 9000, `${Date.now() - t} ms: ${b.join(' | ')}`);
  }
});

test('a new beginning is not a mistake: a second line, a case, a tangent', () => {
  for (const s of [
    ['λ = (-3-3)/(4-1) = -2', 'y = -2x + 5', 'η κάθετη από το Ο έχει κλίση 1/2', 'άρα y = x/2'],
    ['(x - 3)² + (y + 2)² = 25', 'Η εφαπτομένη είναι κάθετη στην ΚΑ', 'άρα λ = -3/4', 'y - 2 = -(3/4)(x - 6)'],
    ['y² = 12x', 'Εφαπτομένη στο Μ: y*6 = 6(x + 3)', 'y = x + 3'],
  ]) assert.doesNotMatch(of(...s), /wrong/, s.join(' | '));
});

test('and a line that goes on from the one above is still judged', () => {
  assert.match(of('(1/3)^(2x-1) > (1/3)^(x+4)', 'Οι βάσεις είναι ίδιες', '2x - 1 > x + 4', 'x > 5'), /^start note wrong/);
  assert.match(of('3^{2x-1} = 27^{x-2}', '27 = 3^3', '3^{2x-1} = 3^{3x-2}'), /wrong$/);
  assert.match(of('2x + 3 = 9', 'μεταφέρω το 3', '2x = 12', 'x = 6'), /^start note wrong/);
});

test('restrictions first, then the inequality', () => {
  assert.equal(of('ln(2x - 4) < ln(x + 1)', 'Περιορισμοί: 2x - 4 > 0 και x + 1 > 0', 'x > 2', '2x - 4 < x + 1', 'x < 5', '2 < x < 5').includes('wrong'), false);
  assert.match(of('ln(2x - 4) < ln(x + 1)', 'Περιορισμοί: 2x - 4 > 0 και x + 1 > 0', 'x > 2', '2x - 4 < x + 1', 'x < 6'), /wrong$/);
});

test('a number in front of an integral counts', () => {
  assert.equal(of('3∫1⁴ x² dx', '= 63'), 'start ok');
  assert.equal(of('(1/2)∫1⁴ √u du', '= (1/2)·(2/3)·[u√u]1⁴', '= 7/3'), 'start ok ok');
  assert.match(of('3∫1⁴ x² dx', '= 21'), /wrong$/);
});

test('roots, an angle and two events are judged from what is given', () => {
  assert.doesNotMatch(of('x² - 5x + 3 = 0 με ρίζες x1, x2', 'S = x1 + x2 = 5 και P = x1x2 = 3', 'x1² + x2² = S² - 2P = 25 - 6 = 19'), /wrong|unsure/);
  assert.match(of('x² - 5x + 3 = 0 με ρίζες x1, x2', 'S = x1 + x2 = 5 και P = x1x2 = 3', 'x1² + x2² = S² + 2P = 25 + 6 = 31'), /wrong/);
  assert.equal(of('P(A) = 0,45, P(B) = 0,35 και P(A∩B) = 0,15', 'P(A∪B) = 0,45 + 0,35 - 0,15 = 0,65'), 'start ok');
  // Not always false, so it is asked about.
  assert.match(of('P(A) = 0,45, P(B) = 0,35 και P(A∩B) = 0,15. Ποια η πιθανότητα της ένωσης;', 'P(A∪B) = P(A) + P(B) = 0,45 + 0,35 = 0,8'), /(care|wrong)$/);
});

test('the numbers of equations are not factors', () => {
  assert.doesNotMatch(of('x + y + z = 6 (1)', '2x - y + z = 3 (2)', 'x + 2y - z = 2 (3)', '(1)+(3): 2x + 3y = 8', '(2)+(3): 3x + y = 5', 'x = 1', 'Από (5) y = 2', 'Από (1) z = 3'), /wrong/);
});

test('ΑΔ is one side of a figure', () => {
  assert.match(of('ΑΔ² = ΒΔ·ΔΓ = 4·9 = 36', 'ΑΔ = 6'), /^start (?:ok|care)$/);
});

test('a line that says nothing on one side is no crash', () => {
  assert.doesNotThrow(() => of('2x - 1 > 0 και x + 4- 0, δηλαδή x > 1/2', '2x - x =< + 1', 'x = 5'));
});

test('the same letter of two equations, or one case of several, is no mismatch', () => {
  assert.doesNotMatch(of('P(x) = x^3 + ax^2 + bx - 6 , έχει παράγοντα το x-1', 'P(1) = 0', '1 + a + b - 6 = 0', 'a + b = 5', 'P(-2) = -36', '-8 + 4a - 2b - 6 = -36', '2a - b = -11'), /wrong/);
  assert.doesNotMatch(of('Να λυθεί |x-3| + |x+1| = 6', 'Αν x < -1: (3-x) + (-x-1) = 6', '-2x + 2 = 6', 'x = -2 δεκτή', 'Αν x > 3: (x-3) + (x+1) = 6', '2x = 8', 'x = 4 δεκτή'), /wrong/);
  assert.doesNotMatch(of('Θέτω ημx = ω: 2ω² - 3ω + 1 = 0', 'Δ = 9 - 8 = 1, ω = 1 ή ω = 1/2', 'ημx = 1', 'x = π/2', 'ημx = 1/2'), /wrong/);
});

test('where two powers are both nearly 0 is no solution', () => {
  assert.equal(of('3^x = 2^(x+1)', '(3/2)^x = 2', 'x ln(3/2) = ln2'), 'start ok ok');
});

test('a mistake is not called right', () => {
  // Divided by ημx, which can be 0.
  assert.match(of('Να λυθεί στο [0,2π) η εξίσωση ημ2x = ημx', '2ημx·συνx = ημx', '2συνx = 1'), /(care|wrong)$/);
  assert.match(of('f(x) = x²·lnx, x > 0', "f'(x) = (x²)'·(lnx)' = 2x·(1/x) = 2"), /wrong$/);
  assert.doesNotMatch(of('f(x) = x² - 3x', 'f(3) = 9 - 9 = 0', 'f(3+h) - f(3) = (3+h)² - 3(3+h)', '= 9 + 6h + h² - 9 + 3h'), /ok$/);
});

test('a pair that satisfies x + y = 5 is one of its solutions', () => {
  assert.equal(of('x+y=5', 'x=2 και y=3'), 'start ok');
  assert.equal(of('2x+y=7', 'x=0, y=7', 'x=1, y=5'), 'start ok ok');
  assert.equal(of('x+y=5', 'x=2 και y=4'), 'start wrong');
});

test('«every step follows» is said only when every line was judged', () => {
  const said = (...s: string[]) => outcome(checkSteps(s.join('\n')));
  assert.deepEqual(said('x^2-5x+6=0', 'Δ=25-24=1', 'x=(5±1)/2', 'x=3 ή x=2'), { is: 'done' });
  // From the left it is −1.
  assert.deepEqual(said('f(x)=|x|/x', 'lim_{x→0} f(x) = 1'), { is: 'wrong', line: 2 });
  assert.deepEqual(said('Τιμές 1, 2, 3 με συχνότητες 4, 1, 5. Να βρεθεί η μέση τιμή', 'ν=4+1+5=10', 'x̄=(1+2+3)/3', 'x̄=6/3=2'), { is: 'open' });
  assert.deepEqual(said('5-(2x-3)=4', '5-2x-3=4'), { is: 'wrong', line: 2 });
  for (const f of ['maths-mistakes', 'mistakes']) for (const { head, lines } of read(f)) assert.notEqual(outcome(checkSteps(lines.join('\n'))).is, 'done', head);
});

test('an impossible equation ends in 1 = 3, an identity in 4 = 4', () => {
  assert.equal(of('x+1=x+3', '1=3', 'αδύνατη'), 'start ok ok');
  assert.equal(of('2x+4=2(x+2)', '4=4', 'ταυτότητα'), 'start ok ok');
  assert.equal(of('x^2=-4', '0=4'), 'start ok');
  assert.equal(of('2x=6', '3=4'), 'start wrong');
  assert.equal(of('2x=6', '3=3'), 'start note');
  // The ready example of the laboratory: one mistake, not two.
  assert.equal(of('(x+3)^2 = x^2+15', 'x^2+9 = x^2+15', '9 = 15', 'αδύνατη'), 'start wrong follows follows');
});

test('hurried typing is read, and shown back as it was typed', () => {
  const read = (t: string) => typed(t).text;
  assert.equal(read('2χ+3=9'), '2x+3=9');
  assert.equal(read('X^2-4=0'), 'x^2-4=0');
  assert.equal(read('χ+υ=5\nχ-υ=1'), 'x+y=5\nx-y=1');
  assert.equal(read('t^2-5t+6=0\nt=2 ή t=3'), 'x^2-5x+6=0\nx=2 ή x=3');
  assert.equal(read('x^2=9\nαρα x=3 η x=-3'), 'x^2=9\nάρα x=3 ή x=-3');
  assert.equal(read('1) 2x=6\n2) x=3'), '2x=6\nx=3');
  // Speed times time stays what it is.
  assert.match(read('χ = υ·t\nχ = 20·3'), /υ·t/);
  const lines = checkSteps('1) ω²-5ω+6=0\n2) ω=2 η ω=4').lines;
  assert.equal(lines[1].status, 'wrong');
  assert.match(lines[1].text, /^2\) ω ?= ?2/);
  assert.match(checkSteps('2χ+3=9\n2χ=12').lines[1].text, /χ/);
});

test('the base of a logarithm', () => {
  assert.equal(compareMath('log_2(8)', '3').verdict, 'equal');
  assert.equal(compareMath('log_2(x)', 'log_3(x)').verdict, 'different');
  assert.doesNotMatch(of('log₂x + log₂(x-2) = 3', 'x > 2', 'log₂(x(x-2)) = 3', 'x(x-2) = 8', 'x²-2x-8 = 0', 'x = 4 ή x = -2', 'x = 4'), /wrong/);
});

test('conditions at the top, and a value they rule out', () => {
  assert.doesNotMatch(of('Πρέπει x > 2', 'log(x) + log(x-2) = log3', 'x² - 2x - 3 = 0', 'x = 3 ή x = -1', 'x = -1 απορρίπτεται', 'x = 3'), /wrong/);
  // Without any condition half of the solutions are still missing.
  assert.match(of('x² = 4', 'x = 2'), /wrong$/);
});

test('a line that is wrong whatever stands above it', () => {
  assert.match(of('Να βρείτε τα τοπικά ακρότατα της f(x) = 2x³ - 3x² - 12x + 1', "f'(x) = 6x²-6x-12", 'Τ.Ε. στο x=2: f(2) = 16-12-24+1 = -21'), /wrong$/);
  assert.match(of('Δίνονται |α|=3, |β|=4 και γωνία (α,β)=120°', 'α·β = 3·4·συν120° = -6', '|2α+β|² = 2|α|²+4α·β+|β|²'), /wrong$/);
  assert.doesNotMatch(of('Δίνονται |α|=3, |β|=4 και γωνία (α,β)=120°', 'α·β = 3·4·συν120° = -6', '|2α+β|² = 4|α|²+4α·β+|β|²'), /wrong/);
  // True when the vectors are perpendicular, and then it is said.
  assert.doesNotMatch(of('Τα α, β είναι κάθετα με |α|=3, |β|=4', '|α+β|² = |α|²+|β|²', '= 9+16 = 25'), /wrong/);
  assert.match(of('Να βρείτε το κέντρο του κύκλου x² + y² + 6x - 8y = 0', '(x²+6x) + (y²-8y) = 0', '(x²+6x+9) + (y²-8y+16) = 9'), /wrong$/);
  // Rounded is not wrong.
  assert.doesNotMatch(of('S = 10/3 = 3,33'), /wrong/);
});

test('an integral between brackets, and the root of Δ in words', () => {
  assert.equal(of('Να υπολογιστεί το ∫[1,2] (3x^2 - 2x + 1/x) dx', '=[x^3-x^2+lnx] από 1 έως 2', '=(8-4+ln2)-(1-1+ln1)', '=4+ln2').includes('wrong'), false);
  assert.match(of('Να υπολογιστεί το ∫[-1,2] (x² - 4x + 2) dx', '= [x³/3 - 2x² + 2x]', '= (8/3 - 8 + 4) - (-1/3 - 2 - 2)', '= -8/3 + 13/3'), /ok wrong$/);
  assert.doesNotMatch(of('2x^2 - 7x + 3 = 0', 'Δ=49-24=25', 'ρίζα Δ = 5', 'x=3 ή x=1/2'), /wrong/);
});

test('the same solutions, typed in other ways', () => {
  const ways: [string, (s: string) => string][] = [
    ['χ', (s) => s.replace(/(?<![\p{L}\\])x(?!\p{L})|(?<=\d)x(?!\p{L})/gu, 'χ')],
    ['numbered', (s) => s],
    ['no spaces', (s) => s.replace(/ *([=<>≤≥+\-]) */g, '$1')],
  ];
  const some = RIGHT.filter((_, i) => i % 6 === 0);
  for (const [name, f] of ways) {
    let bad = 0, n = 0;
    for (const { lines } of some) {
      const all = lines.join('\n');
      if (name === 'χ' && /χ|\\|υ/.test(all.replace(/[α-ωά-ώ]{2,}/giu, ''))) continue;
      n++;
      if (checkSteps(lines.map((l, i) => (name === 'numbered' ? `${i + 1}) ${l}` : f(l))).join('\n')).first !== null) bad++;
    }
    assert.ok(n > 25 && bad <= 1, `${name}: ${bad} of ${n}`);
  }
});
