import test from 'node:test';
import assert from 'node:assert/strict';
import { gradeSteps, gradeWithoutAI, type ReadStep } from '../server/ai/stepProof';

const ai = (steps: Array<[string, ReadStep['says']]>, more = {}) => gradeSteps({ steps: steps.map(([text, says]) => ({ text, says, feedback: 'από την ΤΝ' })), finished: true, nextHint: '', gap: 'εξισώσεις', providerUsed: 'fake', ...more }, 'el');
const kinds = (r: ReturnType<typeof ai>) => r.steps.map((s) => (s.doubt ? 'doubt' : s.verdict));

test('a mistake the AI passed over is still found', () => {
  const r = ai([['$3x+5=11$', 'correct'], ['$3x=11+5$', 'correct'], ['$x=16/3$', 'correct']]);
  assert.deepEqual(kinds(r), ['given', 'wrong', 'follows']);
  assert.equal(r.firstWrongStep, 2);
  assert.equal(r.verdict, 'wrong');
  assert.match(r.steps[1].feedback, /αλλάζει μέλος/);
  assert.match(r.summary, /βήμα 2/);
  assert.equal(r.detectedGapTopic, 'εξισώσεις');
});
test('proven is said only when every step is proven', () => {
  const r = ai([['3x+5=11', 'correct'], ['3x=6', 'correct'], ['x=2', 'correct']]);
  assert.deepEqual(kinds(r), ['given', 'proven', 'proven']);
  assert.deepEqual([r.verdict, r.finished, r.detectedGapTopic], ['proven', true, undefined]);
  assert.equal(ai([['3x+5=11', 'correct'], ['3x=6', 'correct'], ['Άρα το μήκος είναι δύο μέτρα', 'correct']]).verdict, 'likely');
});
test('a right step the AI called wrong becomes a question about the handwriting', () => {
  const r = ai([['3x+5=11', 'correct'], ['3x=6', 'error'], ['x=2', 'correct']]);
  assert.equal(r.firstWrongStep, null);
  assert.deepEqual(kinds(r), ['given', 'doubt', 'proven']);
  assert.deepEqual([r.verdict, r.firstDoubtStep], ['unknown', 2]);
  assert.match(r.steps[1].feedback, /γραφικός χαρακτήρας/);
});
test('what no algebra can judge is never called right or wrong on the word of the AI', () => {
  const r = ai([['Ορίζουμε θετική φορά προς τα πάνω', 'correct'], ['Η ορμή διατηρείται', 'correct']]);
  assert.deepEqual(kinds(r), ['likely', 'likely']);
  assert.equal(r.verdict, 'likely');
  assert.match(r.summary, /Δεν έχει όμως αποδειχθεί/);
  const w = ai([['Ορίζουμε θετική φορά προς τα πάνω', 'correct'], ['Η ορμή δεν διατηρείται', 'error'], ['Άρα σταματά', 'warning']]);
  assert.deepEqual(kinds(w), ['likely', 'doubt', 'doubt']);
  assert.deepEqual([w.verdict, w.firstWrongStep, w.firstDoubtStep], ['unknown', null, 2]);
  assert.match(w.summary, /ίσως θέλει διόρθωση/);
});
test('an AI that says nothing about a step has not found it right', () => {
  assert.deepEqual(kinds(ai([['Η ορμή διατηρείται', null]])), ['unknown']);
});
test('the first line is the exercise, but a formula there is a choice of the student', () => {
  assert.deepEqual(kinds(ai([['R = V / I', 'correct'], ['R = 12 / 3', 'correct'], ['R = 4 Ω', 'correct']]))[0], 'likely');
  assert.notEqual(ai([['R = V / I', 'correct'], ['R = 12 / 3', 'correct'], ['R = 4 Ω', 'correct']]).verdict, 'proven');
  assert.equal(kinds(ai([['3x+5=11', 'error'], ['3x=6', 'correct']]))[0], 'doubt');
});
test('right so far is not finished', () => {
  const r = ai([['3x+5=11', 'correct'], ['3x=6', 'correct']]);
  assert.deepEqual([r.verdict, r.finished], ['proven', false]);
  assert.equal(ai([['3x=6', 'correct'], ['x=2', 'correct']], { finished: false }).finished, false);
});
test('without AI nothing unchecked is called right', () => {
  const words = gradeWithoutAI(['Η ορμή διατηρείται πάντα', 'Άρα το σώμα σταματά'], 'el');
  assert.deepEqual([words.verdict, words.finished], ['unknown', false]);
  assert.ok(words.steps.every((s) => s.verdict === 'unknown' && !s.doubt));
  const right = gradeWithoutAI(['2x=4', 'x=2'], 'el');
  assert.deepEqual([right.verdict, right.finished], ['proven', true]);
  assert.equal(gradeWithoutAI(['2x=4', 'x=8'], 'el').firstWrongStep, 2);
  assert.deepEqual([gradeWithoutAI([], 'el').verdict, gradeWithoutAI([], 'el').finished], ['unknown', false]);
  assert.equal(gradeWithoutAI(['2x=4'], 'el').verdict, 'unknown');
});
test('a formula with its numbers in is not blamed for the slip after it', () => {
  const r = ai([['R = V / I', 'correct'], ['R = 12 / 3', 'correct'], ['R = 6 Ω', 'error']]);
  assert.deepEqual([r.verdict, r.firstWrongStep], ['wrong', 3]);
});
