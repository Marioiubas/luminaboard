import test from 'node:test';
import assert from 'node:assert/strict';
import { gradeWithoutAI, withProof } from '../server/ai/stepProof';
import type { StepGradeResult } from '../shared/types';

const ai = (steps: Array<[string, 'correct' | 'warning' | 'error']>): StepGradeResult => ({ summary: 'Όλα καλά', firstDivergenceStep: null, overallStatus: 'correct', nextHint: '', providerUsed: 'fake', steps: steps.map(([studentWork, status], i) => ({ stepNumber: i + 1, studentWork, status, feedback: 'από την ΤΝ' })) });

test('a mistake the AI passed over is still found', () => {
  const r = withProof(ai([['$3x+5=11$', 'correct'], ['$3x=11+5$', 'correct'], ['$x=16/3$', 'correct']]), 'el');
  assert.equal(r.firstDivergenceStep, 2);
  assert.equal(r.overallStatus, 'needs_fix');
  assert.match(r.steps[1].feedback, /αλλάζει μέλος/);
  assert.match(r.summary, /βήμα 2/);
});
test('a right step the AI called wrong becomes a question about the handwriting', () => {
  const r = withProof(ai([['3x+5=11', 'correct'], ['3x=6', 'error'], ['x=2', 'correct']]), 'el');
  assert.equal(r.firstDivergenceStep, null);
  assert.equal(r.steps[1].status, 'warning');
  assert.match(r.steps[1].feedback, /γραφικός χαρακτήρας/);
});
test('what is not algebra stays as the AI said it', () => {
  const before = ai([['Ορίζουμε θετική φορά προς τα πάνω', 'correct'], ['Η ορμή διατηρείται', 'warning']]);
  assert.deepEqual(withProof(before, 'el'), before);
});
test('without AI nothing unchecked is called right', () => {
  const words = gradeWithoutAI(['Η ορμή διατηρείται πάντα', 'Άρα το σώμα σταματά'], 'el');
  assert.equal(words.overallStatus, 'incomplete');
  assert.ok(words.steps.every((s) => s.status === 'warning'));
  assert.equal(gradeWithoutAI(['2x=4', 'x=2'], 'el').overallStatus, 'correct');
  assert.equal(gradeWithoutAI(['2x=4', 'x=8'], 'el').firstDivergenceStep, 2);
  assert.equal(gradeWithoutAI([], 'el').overallStatus, 'incomplete');
});

test('a formula with its numbers in is not blamed for the slip after it', () => {
  const r = withProof(ai([['R = V / I', 'correct'], ['R = 12 / 3', 'correct'], ['R = 6 Ω', 'error']]), 'el');
  assert.deepEqual(r.steps.map((s) => s.status), ['correct', 'correct', 'error']);
  assert.equal(r.firstDivergenceStep, 3);
});
