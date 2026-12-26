import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkAnswer, markAnswer } from '../shared/answerCheck';
import { checkSteps } from '../shared/math/steps';

/** The right answer, what a student typed, and what a fair teacher would give («full/ask»: either). */
const typed = JSON.parse(readFileSync(new URL('./fixtures/typed-answers.json', import.meta.url), 'utf8')) as Array<[ref: string, said: string, want: string]>;

test('typed answers: right ones get their marks however they are written, wrong ones do not', () => {
  const off = typed.flatMap(([ref, said, want]) => {
    const m = checkAnswer(said, ref, 10), got = m.review ? 'ask' : m.verdict;
    return want.split('/').includes(got) ? [] : [`${ref} <- ${said}: ${got}, not ${want}`];
  });
  assert.deepEqual(off, []);
});

test('a year or a binary number has to be that number, a measurement may be rounded', () => {
  assert.equal(checkAnswer('1822', '1821').verdict, 'none');
  assert.equal(checkAnswer('100110', '100101').verdict, 'none');
  assert.equal(checkAnswer('9,8 m/s²', '9,81 m/s²').verdict, 'full');
});

test('a short word is marked, and never taken for an empty answer', () => {
  assert.equal(markAnswer('Ναι', { answer: 'ναι', sampleAnswer: 'Ναι, επειδή η ορμή διατηρείται στο σύστημα.' }).verdict, 'full');
  const m = checkAnswer('RNA', 'DNA');
  assert.ok(m.review && m.points === 0);
});

const say = (lines: string[]) => checkSteps(lines.join('\n')).lines.map((l) => l.status);
test('step checker: a line is not ticked when only its first equation is right', () => {
  assert.deepEqual(say(['f(x)=x²-4x', "f'(x)=2x-4", "f''(x)=3"]), ['start', 'ok', 'wrong']);
  assert.notEqual(say(['f(x)=x²-4x', "f'(x)=2x-4 και f''(x)=3"])[1], 'ok');
  assert.notEqual(say(['f(x)=x³-3x', "f'(x)=3x²-3 και f''(x)=6"])[1], 'ok');
  assert.equal(say(['y = x/2 και y = -x/2', 'x-2y=0 και x+3y=0'])[1], 'care');
});
test('step checker: and is ticked when both are right', () => {
  assert.equal(say(['f(x)=x²-4x', "f'(x)=2x-4 και f''(x)=2"])[1], 'ok');
  assert.equal(say(['f(x)=x³-3x', "f'(x)=3x²-3 και f''(x)=6x"])[1], 'ok');
  assert.equal(say(['y = x/2 και y = -x/2', 'x-2y=0 και x+2y=0'])[1], 'ok');
});
