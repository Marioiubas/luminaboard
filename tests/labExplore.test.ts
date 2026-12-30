import assert from 'node:assert/strict';
import test from 'node:test';
import { nearGoal, pickGoal, readGoal, seriesValues, writeGoal, type Try } from '../shared/lab/explore';
import { columns } from '../shared/lab/measure';
import { copyState } from '../shared/lab/look';
import { labRule } from '../server/ai/labRules';
import type { LabVoice } from '../shared/lab/voice';

test('a series takes values the slider can show, with the ends that were asked', () => {
  const angle = { min: 0, max: 85, step: 1, unit: '°' };
  const v = seriesValues(angle, 10, 80);
  assert.deepEqual([v[0], v.at(-1), v.length], [10, 80, 8]);
  assert.ok(v.every((x) => Number.isInteger(x)));
  assert.deepEqual(seriesValues({ min: 1, max: 4, step: 1 }), [1, 2, 3, 4]); // no value twice
  assert.deepEqual(seriesValues(angle, 80, 10, 3), [80, 45, 10]);
  assert.equal(seriesValues(angle, 0, 500).at(-1), 85);
});

test('a target: read back, and how far a result is from it', () => {
  const goal = { name: 'Βεληνεκές', text: '40 m' };
  assert.deepEqual(readGoal(writeGoal(goal)), goal);
  for (const odd of [undefined, 3, '', 'μόνο όνομα', 'x'.repeat(400)]) assert.equal(readGoal(odd), null);
  assert.deepEqual(['40 m', '40,3 m', '41,5 m', '30 m', '55 m', '40 s', '—', undefined].map((t) => nearGoal(goal, t, true)), ['met', 'met', 'close', 'more', 'less', 'unknown', 'unknown', 'unknown']);
  assert.equal(nearGoal({ name: 'E', text: '-1,5·10⁻³ J' }, '-2·10⁻³ J', true), 'more');
});

test('a target is a result that changes, is no setting repeated and is not reached already', () => {
  const at = (range: string, height: string, words: string): Try => ({ results: [{ name: 'Ύψος', text: height }, { name: 'Τύπος', text: words }, { name: 'g', text: '10 m/s²' }, { name: 'Βεληνεκές', text: range }], settings: [height] });
  const tries = [at('10 m', '5 m', '1x + 2'), at('30 m', '7 m', '2x + 2'), at('42 m', '9 m', '3x + 2'), at('41,9 m', '12 m', '4x + 2')];
  assert.deepEqual(pickGoal(tries, true), { name: 'Βεληνεκές', text: '10 m' });
  assert.equal(pickGoal(tries, true, 'g'), null);
  assert.equal(pickGoal([at('10 m', '5 m', 'a'), at('10,05 m', '7 m', 'b'), at('10,01 m', '9 m', 'c')], true), null);
});

test('where an experiment shows no value the point is left out, not the whole graph', () => {
  const [, y] = columns({ cols: ['θ', 'T'], rows: [['10 °C', '80 λεπτά'], ['20 °C', '—'], ['30 °C', '25 λεπτά']] }, true);
  assert.deepEqual([y.numeric, y.values, y.unit], [true, [80, null, 25], 'λεπτά']);
  assert.deepEqual(copyState({ v0: 3, _goal: 'a\n1', _axes: 'a\nb', _rows: 'x' }, 'Β'), { v0: 3, _name: 'Β' });
});

test('series and targets by voice', () => {
  const lab = (el: boolean, more: Partial<LabVoice> = {}): LabVoice => ({
    title: el ? 'Βολές' : 'Projectiles', playing: false, measures: true, hidden: false, buttons: [], setups: [],
    settings: [{ kind: 'number', name: el ? 'Αρχική ταχύτητα' : 'Initial speed', value: 20, min: 1, max: 50, unit: 'm/s' }, { kind: 'number', name: el ? 'Γωνία' : 'Angle', value: 45, min: 0, max: 90, step: 1, unit: '°' }],
    results: el ? [['Βεληνεκές', '40 m'], ['Μέγιστο ύψος', '10 m']] : [['Range', '40 m'], ['Highest point', '10 m']], ...more,
  });
  const series = (param: string, option?: string, from?: number, to?: number) => ({ kind: 'run_experiment', act: 'measure_series', param, ...(option ? { option } : {}), ...(from !== undefined ? { from, to } : {}) });
  for (const [text, want] of [
    ['μέτρησε το βεληνεκές για γωνίες από 10 έως 80 μοίρες', series('Γωνία', 'Βεληνεκές', 10, 80)],
    ['πώς εξαρτάται το βεληνεκές από τη γωνία;', series('Γωνία', 'Βεληνεκές')],
    ['πώς αλλάζει το μέγιστο ύψος όταν αλλάζει η ταχύτητα', series('Αρχική ταχύτητα', 'Μέγιστο ύψος')],
    ['κάνε έναν πίνακα μετρήσεων για την ταχύτητα από 5 έως 40', series('Αρχική ταχύτητα', undefined, 5, 40)],
    ['βάλε μας μια πρόκληση', { kind: 'run_experiment', act: 'challenge' }],
    ['βάλε στόχο βεληνεκές 40 μέτρα', { kind: 'run_experiment', act: 'challenge', option: 'Βεληνεκές', value: 40 }],
    ['σταμάτα την πρόκληση', { kind: 'run_experiment', act: 'end_challenge' }],
    ['βάλε δίπλα ένα ακόμα ίδιο πείραμα', { kind: 'run_experiment', act: 'copy_beside' }],
  ] as const) assert.deepEqual(labRule(text, lab(true)), want, text);
  for (const [text, want] of [
    ['measure the range for angles from 10 to 80 degrees', series('Angle', 'Range', 10, 80)],
    ['how does the range depend on the angle?', series('Angle', 'Range')],
    ['graph the range against the angle', series('Angle', 'Range')],
    ['give us a challenge', { kind: 'run_experiment', act: 'challenge' }],
    ['set a target of 40 metres for the range', { kind: 'run_experiment', act: 'challenge', option: 'Range', value: 40 }],
  ] as const) assert.deepEqual(labRule(text, lab(false)), want, text);
  // What this experiment does not show, or cannot measure, is no series.
  for (const text of ['πώς εξαρτάται η θερμοκρασία από τη γωνία', 'ποιος είναι ο στόχος του μαθήματος']) assert.equal(labRule(text, lab(true)), null, text);
  assert.equal(labRule('βάλε μας μια πρόκληση', lab(true, { measures: false })), null);
});
