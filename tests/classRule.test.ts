import assert from 'node:assert/strict';
import test from 'node:test';
import { instantAction } from '../server/ai/voiceCommandEngine';
import type { RoomState } from '../shared/types';

const room = (names: string[] = ['Άννα', 'Βασίλης', 'Γιώργος', 'Δανάη', 'Ελένη', 'Ζωή']): RoomState =>
  ({ pages: [{ id: 'p', elements: [] }], currentPageId: 'p', artifacts: [], questions: [], pinnedWidgets: [], students: names.map((name, i) => ({ clientId: String(i), name, online: true })), language: 'el' }) as unknown as RoomState;
const at = (said: string, r = room()) => instantAction(said, r).action;

test('a table of values is worked out and written at once', () => {
  const table = at('φτιάξε πίνακα τιμών για την y = x² από -3 ως 3')!;
  assert.equal(table.kind, 'write_formula');
  assert.match(table.latex!, /x & -3 & -2 & -1 & 0 & 1 & 2 & 3 .*f\(x\) & 9 & 4 & 1 & 0 & 1 & 4 & 9/);
  assert.equal(table.label, 'Πίνακας τιμών: f(x) = x²');
  assert.match(at('κάνε πίνακα τιμών της x³ από 0 ως 2 με βήμα 0,5')!.latex!, /x & 0 & 0\{,\}5 & 1 & 1\{,\}5 & 2 /);
  assert.match(at('πίνακα τιμών για το χι στο τετράγωνο από μείον δύο ως δύο')!.latex!, /x & -2 & -1 & 0 & 1 & 2 /);
  assert.match(at('make a table of values for sin x from 0 to 3')!.latex!, /x & 0 & 1 & 2 & 3 /);
  assert.equal(at('make a table of values for x^2 - 1')!.label!.slice(-4), 'x²-1');
  for (const said of ['φτιάξε πίνακα τιμών για τη θερμοκρασία της εβδομάδας', 'make a table of values for the population of Greece']) assert.equal(at(said), null, said);
});

test('timers said in hours, quarters and halves', () => {
  for (const [said, seconds] of [['βάλε χρονόμετρο μισή ώρα', 1800], ['βάλε χρονόμετρο ένα τέταρτο', 900], ['βάλε χρονόμετρο δύο και μισό λεπτά', 150], ['βάλε χρονόμετρο μία ώρα', 3600], ['βάλε χρονόμετρο πέντε λεπτά', 300], ['set a timer for half an hour', 1800], ['set a timer for an hour and a half', 5400], ['start a timer for 2 and a half minutes', 150]] as const)
    assert.deepEqual(at(said), { kind: 'start_timer', seconds }, said);
  assert.equal(at('έχουμε ακόμα μισή ώρα'), null);
});

test('someone to answer, groups, a copy of the slide', () => {
  assert.equal(at('διάλεξε έναν μαθητή στην τύχη')!.names!.length, 1);
  assert.equal(at('διάλεξε δύο μαθητές')!.names!.length, 2);
  assert.equal(at('pick a random student')!.names!.length, 1);
  assert.equal(at('χώρισε την τάξη σε 3 ομάδες')!.groups!.length, 3);
  assert.deepEqual(at('χώρισε την τάξη σε ομάδες των τριών')!.groups!.map((g) => g.length), [3, 3]);
  assert.deepEqual(at('split the class into pairs')!.groups!.map((g) => g.length), [2, 2, 2]);
  assert.equal(at('διάλεξε έναν μαθητή', room([]))!.reply, 'No students are connected.');
  for (const said of ['αντίγραψε αυτή τη διαφάνεια', 'κάνε αντίγραφο της διαφάνειας', 'duplicate this slide']) assert.deepEqual(at(said), { kind: 'duplicate_slide' }, said);
  // Who, or how, is said: that is the AI's, which knows the quiz and the class.
  for (const said of ['διάλεξε έναν μαθητή που δεν απάντησε', "pick someone who hasn't answered", 'χώρισε την τάξη σε 3 ομάδες ανάλογα με το επίπεδο', 'copy the formula to the next slide', 'διάλεξε έναν μαθητή και βάλε χρονόμετρο 2 λεπτά']) assert.equal(at(said), null, said);
});

test('inequalities and studies said in English go straight to the studio', () => {
  assert.deepEqual(at('solve x^2 - 9 > 0'), { kind: 'study_function', task: 'signs', expr: 'x^2-9>0' });
  assert.deepEqual(at('study x^3 - 3x'), { kind: 'study_function', task: 'study', expr: 'x^3-3x' });
  assert.deepEqual(at('find the domain of sqrt(x-2)'), { kind: 'study_function', task: 'study', expr: 'sqrt(x-2)' });
  assert.deepEqual(at('βρες το πεδίο ορισμού της ln x'), { kind: 'study_function', task: 'study', expr: 'ln(x)' });
  assert.equal(at('study the French revolution'), null);
  // An equation is no study: its solution is written, worked out by the app itself.
  assert.equal((at('solve x^2 - 9 = 0') as { kind: string } | null)?.kind, 'write_formula');
});
