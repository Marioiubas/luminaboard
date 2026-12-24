import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ExerciseResults } from '../server/exerciseResults';
import { studentSafeMessage } from '../server/studentView';
import { exercise } from '../shared/lab/exercises';
import { labWidget, readLabLink, writeLabLink } from '../shared/lab/widget';

const KEY = 'motion-stop:3';
const start = () => {
  const w = labWidget('motion', 'p1');
  return { r: new ExerciseResults(), w, state: { ...exercise(KEY, 'motion', 'el')!.v, _hide: true, _ex: KEY } };
};

test('the server marks each answer itself and counts students, not tries', () => {
  const { r, w, state } = start();
  const say = (who: string, text: string) => r.answer('ROOM', w, state, who, 'el', { key: KEY, text });
  assert.deepEqual([say('a', '98')!.tried, r.all('ROOM')[0].right], [1, 0]);
  assert.equal(say('b', '98 m')!.slips[0].n, 2);
  assert.equal(say('a', '4900 cm')!.right, 1);
  const t = say('a', '3')!;
  assert.deepEqual([t.tried, t.right, t.slips.length], [2, 1, 1], 'once right it stays right');
  assert.deepEqual(r.all('OTHER'), []);
  r.forget('ROOM');
  assert.deepEqual(r.all('ROOM'), []);
});

test('nothing is counted for an exercise that is not on, an odd key or an unreadable answer', () => {
  const { r, w, state } = start();
  assert.equal(r.answer('ROOM', w, state, 'a', 'el', { key: 'motion-stop:4', text: '49' }), undefined);
  assert.equal(r.answer('ROOM', w, { ...state, _ex: 'nonsense' }, 'a', 'el', { key: 'nonsense', text: '49' }), undefined);
  assert.equal(r.answer('ROOM', undefined, state, 'a', 'el', { key: KEY, text: '49' }), undefined);
  assert.equal(r.answer('ROOM', w, state, 'a', 'el', { key: KEY, text: 'δεν ξέρω' }), undefined);
  assert.equal(r.answer('ROOM', w, state, 'a', 'el', { key: KEY }), undefined);
  assert.deepEqual(r.all('ROOM'), []);
});

test('an exercise about setting the experiment is marked from the student’s settings', () => {
  const { r, w } = start(), key = 'motion-brake:3', e = exercise(key, 'motion', 'el')!;
  const state = { ...e.v, _ex: key };
  assert.equal(r.answer('ROOM', w, state, 'a', 'el', { key, state: e.v })!.right, 0);
  assert.equal(r.answer('ROOM', w, state, 'a', 'el', { key, state: e.solved })!.right, 1);
  assert.equal(r.answer('ROOM', w, state, 'b', 'el', { key, state: {} })!.right, 1, 'empty settings are not right');
  assert.equal(r.answer('ROOM', w, state, 'c', 'el', { key, text: '-1' })!.right, 1, 'nor is a text');
});

test('the counts never go to a student', () => {
  assert.equal(studentSafeMessage({ type: 'exercise:tally', tally: { artifactId: 'x', key: KEY, tried: 1, right: 1, slips: [] } }, undefined, 'a'), null);
});

test('a link keeps the exercise and refuses an odd one', () => {
  assert.equal(readLabLink(writeLabLink({ a: 1, _ex: KEY }))!._ex, KEY);
  for (const odd of ['<b>', 'x'.repeat(80) + ':1', 'motion-stop', 'motion-stop:1:2']) assert.equal('_ex' in readLabLink(writeLabLink({ a: 1, _ex: odd }))!, false, odd);
});
