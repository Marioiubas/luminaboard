/** Quizzes written by an AI: a question whose right answer isn't known is left out, never guessed. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readChoices, readPrompt } from '../server/ai/quizItems';
import { sanitizeQuickTest } from '../server/ai/quickTestEngine';

const q = (over: Record<string, unknown>) => readChoices({ options: ['α', 'β', 'γ'], correctIndex: 1, ...over });

test('a whole question is read as it is', () => {
  assert.deepEqual(q({}), { options: ['α', 'β', 'γ'], correctIndex: 1 });
  assert.deepEqual(q({ correctIndex: '2' }), { options: ['α', 'β', 'γ'], correctIndex: 2 });
  assert.deepEqual(q({ options: [1, 2.5, '0'], correctIndex: 1 }), { options: ['1', '2.5', '0'], correctIndex: 1 });
  assert.deepEqual(readChoices({ type: 'tf', correctIndex: 1 }), { options: ['True', 'False'], correctIndex: 1 });
});

test('a right answer that is missing or is not there is not guessed', () => {
  for (const correctIndex of [undefined, null, '', 'β', 3, -1, 1.5, true, [1]]) assert.equal(q({ correctIndex }), null, JSON.stringify(correctIndex));
  assert.equal(q({ options: undefined }), null, 'no choices are made up');
  assert.equal(q({ options: ['α'], correctIndex: 0 }), null);
  assert.equal(q({ options: ['α', 'α', 'β'] }), null, 'two alike');
  assert.equal(readChoices({ type: 'tf' }), null);
  assert.equal(readPrompt({ prompt: 5 }), '');
});

test('an empty or an extra choice does not move the right answer', () => {
  assert.deepEqual(q({ options: ['', 'α', 'β'], correctIndex: 2 }), { options: ['α', 'β'], correctIndex: 1 });
  assert.equal(q({ options: ['', 'α', 'β'], correctIndex: 0 }), null, 'the right one is the empty one');
  assert.deepEqual(readChoices({ options: ['1', '2', '3', '4', '5', '6'], correctIndex: 5 }, 5), { options: ['1', '2', '3', '4', '6'], correctIndex: 4 });
  const { questions } = sanitizeQuickTest({ questions: [{ prompt: 'Π;', options: ['1', '2', '3', '4', '5', '6'], correctIndex: 5 }, { prompt: 'Π;', options: ['α', 'β'], correctIndex: null }] }, 5);
  assert.equal(questions.length, 1);
  assert.equal(questions[0].options[questions[0].correctIndex], '6');
});
