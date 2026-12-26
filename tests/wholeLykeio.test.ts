import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { outcome } from '../shared/math/evidence';
import { checkSteps } from '../shared/math/steps';

/** 360 whole solutions from every chapter of the Λύκειο, as students type them. Each batch was scored once before it was opened (docs/roadmap-lykeio.md, phase 49). */
interface Item { id: string; topic: string; kind: 'right' | 'wrong'; line: number | null; note: string; text: string }
const ALL: Item[] = JSON.parse(readFileSync(new URL('./fixtures/whole-lykeio.json', import.meta.url), 'utf8'));
const first = (text: string) => checkSteps(text).first;
const last = (text: string) => { const l = checkSteps(text).lines; return l[l.length - 1].status; };
const says = (text: string) => checkSteps(text).lines.find((l) => l.status === 'wrong')?.say ?? '';

for (const part of [0, 1, 2]) test(`no right solution of the ${ALL.length} is called wrong, most mistakes are found on their line (${part + 1}/3)`, () => {
  const read = ALL.filter((_, i) => i % 3 === part).map((q) => ({ q, c: checkSteps(q.text) }));
  assert.deepEqual(read.filter(({ q, c }) => q.kind === 'right' && c.first !== null).map(({ q }) => q.id), []);
  const bad = read.filter(({ q }) => q.kind === 'wrong'), found = bad.filter(({ q, c }) => c.first === q.line);
  assert.ok(found.length >= 0.55 * bad.length, `${found.length} of ${bad.length}`);
});

test('a condition after a comma holds together with the equation', () => {
  for (const c of [', x > 0', ' (x > 0)', ', με x > 0']) {
    assert.equal(first(`x² = 4${c}\nx = 2`), null, c);
    assert.equal(first(`x² = 4${c}\nx = -2`), 2, c);
  }
  assert.equal(first('2ln x = 4, x > 0\nln x = 2\nx = e²'), null);
  // The student's own condition is asked about; without one a solution is lost.
  assert.equal(last('x² = 9\nx = 3 (x > 0)'), 'care');
  assert.equal(first('x² = 9\nx = 4 (x > 0)'), 2);
  assert.equal(first('x² = 9\nx = 3'), 2);
});

test('\\frac without braces is a fraction', () => {
  for (const right of ['\\frac12x=3\nx=6', '\\frac6x=2\nx=3', '\\frac{x}2=3\nx=6']) assert.equal(first(right), null, right);
  assert.equal(first('\\frac12x=3\nx=3'), 2);
});

test('one case at a time, on one line or after a change of unknown', () => {
  const start = '4·4^x - 9·2^x + 2 = 0\n2^x = ω ⇒ 4ω² - 9ω + 2 = 0 ⇒ ω = 2 ή ω = 1/4\n';
  assert.equal(first(`${start}2^x = 2 ⇒ x = 1, 2^x = 2^(-2) ⇒ x = -2`), null);
  assert.equal(first(`${start}2^x = 2 ⇒ x = 1, 2^x = 2^(-2) ⇒ x = 2`), 3);
});

test('a number put into an equation with two letters', () => {
  const circle = '(x+1)² + (y-3)² = 13\n';
  assert.equal(first(`${circle}για x = 0: 1 + (y-3)² = 13`), null);
  assert.notEqual(last(`${circle}για x = 0: 2 + (y-3)² = 13`), 'ok');
});

test('the limit that was asked may follow a line without lim', () => {
  const start = 'Να υπολογιστεί το lim(x→3) (√(x+1) - 2)/(x - 3)\n(√(x+1) - 2)/(x-3) = (x-3)/((x-3)(√(x+1)+2)) = 1/(√(x+1)+2)\n';
  assert.equal(first(`${start}Άρα το όριο είναι 1/(2+2) = 1/4`), null);
  assert.equal(first(`${start}Άρα το όριο είναι 1/(2+1) = 1/3`), 3);
  // Two limits: the answer may be of either.
  assert.equal(first('Να βρεθούν: α) lim(x→2) (x² - 4)/(x - 2)\nβ) lim(x→3) (x² - 9)/(x - 3)\nτο όριο είναι 3+3 = 6'), null);
});

test('formulas for sums of angles, given values and factors', () => {
  assert.equal(first('Να βρεθεί το συν15°\nσυν(45°-30°) = συν45°·συν30° + ημ45°·ημ30°'), null);
  assert.match(says('Να βρεθεί το συν15°\nσυν(45°-30°) = συν45°·συν30° - ημ45°·ημ30°'), /τριγωνομετρικό τύπο/);
  const f = "Για την f ισχύουν f'(x) = 6x² - 4 για κάθε x∈ℝ και f(1) = 3. Να βρεθεί το f(2).\n";
  assert.equal(first(`${f}f(x) = 2x³ - 4x + 5`), null);
  assert.match(says(`${f}f(x) = 2x³ - 4x`), /f\(1\)=3/);
  assert.equal(first('Να λυθεί η εξίσωση x³ - 64 = 0\nx³ - 4³ = (x-4)(x²+4x+16)\nx = 4'), null);
  assert.match(says('Να λυθεί η εξίσωση x³ - 64 = 0\nx³ - 4³ = (x-4)(x²-4x+16)\nx = 4'), /παραγοντοποίηση/);
});

test('an inequality that nobody judged is not praised', () => {
  const c = checkSteps('\\left(\\frac13\\right)^{x-1}<\\left(\\frac13\\right)^{5-x}\nίσες βάσεις, συγκρίνω εκθέτες\nx-1<5-x\nx<3');
  assert.notEqual(outcome(c).is, 'done');
});
