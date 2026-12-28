import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { readExercise } from '../server/ai/readExercise';
import { badField } from '../server/messageShape';
import { setJsonAIForTests } from '../server/ai/providerRunner';
import { LYKEIO } from '../shared/books';
import { bookPlaces } from '../shared/lab/bookLinks';
import { exercise } from '../shared/lab/exercises';
import { fillIn, formsOf, numbersFrom } from '../shared/lab/ownNumbers';
import { STUDY_EXERCISES, startStudy, studySolution, studyText } from '../shared/lab/studyBank';
import { STUDY_START, askOf } from '../shared/math/ask';
import { asTyped } from '../shared/math/asTyped';
import { solveMaths } from '../shared/math/study';

const bad = /NaN|undefined|null|\[object/;
afterEach(() => setJsonAIForTests(null));

test('every exercise of the function study is worked out to its end, in words, in both languages', () => {
  assert.ok(STUDY_EXERCISES.length >= 39);
  for (const lang of ['el', 'en'] as const)
    for (const e of STUDY_EXERCISES) {
      const v = startStudy(e), ask = askOf(v);
      assert.ok(typeof ask !== 'string', `${e.id}: ${ask}`);
      const answer = solveMaths(ask, lang), said = studyText(v, lang, answer), solution = studySolution(answer);
      assert.ok(!answer.trouble && answer.blocks.length, `${e.id}: ${answer.trouble}`);
      assert.ok(said.length && solution.length, e.id);
      for (const l of [...said, ...studyText(v, lang), ...solution]) {
        assert.doesNotMatch(l, bad, `${e.id}: ${l}`);
        assert.equal((l.match(/\$/g) ?? []).length % 2, 0, `${e.id}: ${l}`);
      }
      if (lang === 'en') assert.doesNotMatch(said.join(' '), /[α-ωά-ώ]{3,}/i, e.id);
    }
});

test('a function stands in the exercise as the teacher wrote it, with nothing cancelled', () => {
  assert.match(asTyped('(x^2-4)/(x-2)'), /frac\{x\^\{?2\}?\s*-\s*4\}\{x\s*-\s*2\}/);
  assert.match(asTyped('λx+1'), /\\lambda/);
  assert.match(studyText({ ...STUDY_START, mine: true, task: true, mode: 'limit', f: '(x^2-4)/(x-2)', at: '2' }, 'el').join(' '), /frac/);
});

test('an experiment’s place in the books comes with the book’s own exercises and the official solutions', () => {
  const waves = bookPlaces('waves')[0];
  assert.deepEqual(waves.exercises.map((e) => e.title), ['Ερωτήσεις', 'Ασκήσεις', 'Προβλήματα']);
  assert.match(waves.solutions!.title, /ΛΥΣΕΙΣ/);
  const studio = bookPlaces('maths-studio');
  assert.ok(studio.every((p) => p.solutions) && studio.some((p) => p.grade === 'C' && p.exercises.length));
  // The official solutions of volume Β΄ are not offered beside volume Γ΄.
  for (const lab of ['gas', 'collision', 'waves', 'charges'])
    for (const p of bookPlaces(lab)) if (p.grade === 'C') assert.match(p.solutions!.title, lab === 'gas' || lab === 'charges' ? /Β'/ : /Γ'/, `${lab}: ${p.title}`);
  for (const p of [...studio, waves]) for (const u of [p.url, p.solutions!.url, ...p.exercises.map((e) => e.url)]) assert.ok(u.startsWith('https://ebooks.edu.gr/'), u);
  assert.ok(Object.values(LYKEIO.books).length);
});

test('every exercise is a form with its numbers and its switches', () => {
  const stop = formsOf('motion', 'el').find((f) => f.id === 'motion-stop')!;
  assert.match(stop.text, /\{v0=\d+\}.*\{a=/);
  assert.deepEqual(formsOf('circuit', 'el')[0].choices, { parallel: ['true', 'false'] });
});

test('a pasted exercise gives its numbers to one of ours, and says which it did not find', () => {
  const words = 'Αυτοκίνητο κινείται με 20 m/s και φρενάρει με επιβράδυνση 5 m/s². Πόσο διάστημα διανύει μέχρι να σταματήσει;';
  const r = fillIn('motion-stop', 'motion', 'el', { v0: '20', a: '5' }, words);
  assert.ok('key' in r && !r.check.length, JSON.stringify(r));
  assert.match(exercise(r.key, 'motion', 'el')!.answer, /^40 /);
  const half = fillIn('motion-stop', 'motion', 'el', { v0: '20' }, words);
  assert.ok('key' in half && half.check.length === 1, JSON.stringify(half));
  const far = fillIn('motion-stop', 'motion', 'el', { v0: '5000', a: '5' }, words);
  assert.ok('say' in far && far.say.startsWith('5000: '), 'it says which number is too large');
  const parallel = fillIn('circuit-current', 'circuit', 'el', { E: '12', r: '0', r1: '6', r2: '3', parallel: 'true' }, 'Αντιστάτες 6 Ω και 3 Ω συνδέονται παράλληλα σε πηγή 12 V.');
  assert.ok('key' in parallel && !parallel.check.length, JSON.stringify(parallel));
  assert.match(exercise(parallel.key, 'circuit', 'el')!.text, /αμελητέα εσωτερική αντίσταση/);
  assert.match(exercise(parallel.key, 'circuit', 'el')!.answer, /^6 /);
  // The other body comes the opposite way: it must not turn into one at rest.
  const towards = fillIn('crash-lost', 'collision', 'el', { m1: '2', u1: '6', m2: '4', u2: '3' }, '2 kg 6 m/s 4 kg 3 m/s');
  assert.ok('key' in towards && !towards.check.length, JSON.stringify(towards));
  assert.match(exercise(towards.key, 'collision', 'el')!.text, /έρχεται αντίθετα με 3 m\/s/);
  const crash = fillIn('crash-together', 'collision', 'el', { m1: '2', u1: '6', m2: '4', u2: '0' }, 'Σώμα 2 kg με 6 m/s συγκρούεται πλαστικά με ακίνητο σώμα 4 kg.');
  assert.ok('key' in crash, JSON.stringify(crash));
  assert.match(exercise(crash.key, 'collision', 'el')!.answer, /^2 /);
  assert.ok('say' in fillIn('nothing', 'motion', 'el', {}, words));
  const both = fillIn('circuit-current', 'circuit', 'el', { E: '9', r: '1', r1: '3', r2: '6', parallel: 'true', extra: '4' }, '9 V 1 Ω 3 Ω 6 Ω παράλληλα');
  assert.ok('key' in both && !both.check.length, JSON.stringify(both));
  assert.match(exercise(both.key, 'circuit', 'el')!.answer, /^3 /);
  // Only what a switch may be.
  const odd = fillIn('circuit-current', 'circuit', 'el', { E: '9', parallel: 'maybe' }, '9 V');
  assert.ok('key' in odd && !/parallel=maybe/.test(odd.key), JSON.stringify(odd));
});

test('the numbers of the experiment go to an exercise that can have them', () => {
  // It speeds up: it never stops, but how far it goes can be asked.
  const r = numbersFrom({ x0: 0, v0: 7, a: 0.5, T: 7, t: 0 }, 'motion-stop:3', 'motion', 'el');
  assert.ok('key' in r && r.key.startsWith('motion-move:'), JSON.stringify(r));
  assert.match(exercise(r.key, 'motion', 'el')!.text, /7 m\/s.*0,5 m\/s²/);
});

test('an answer to an exercise with many numbers of its own is still a message the server reads', () => {
  const m = (n: number) => badField({ type: 'exercise:answer', artifactId: 'lab:motion:x', key: 'k'.repeat(n), text: '4' });
  assert.equal(m(650), null);
  assert.ok(m(800));
});

test('the AI only matches a pasted exercise: what it cannot match, or makes up, starts nothing', async () => {
  const o = { lab: 'motion', text: 'Αυτοκίνητο κινείται με 20 m/s και φρενάρει με 5 m/s². Σε πόσα μέτρα σταματά;', state: {}, lang: 'el' as const };
  const reply = (raw: Record<string, unknown> | null) => setJsonAIForTests(async () => (raw ? { raw, providerUsed: 'anthropic' } : null) as never);
  let asked = '';
  setJsonAIForTests(async (r: { userPrompt: string }) => { asked = r.userPrompt; return { raw: { id: 'motion-stop', values: [{ k: 'v0', v: '20' }, { k: 'a', v: '5' }] }, providerUsed: 'anthropic' } as never; });
  const r = await readExercise(o);
  assert.ok('key' in r && !r.check.length, JSON.stringify(r));
  assert.match(asked, /\[motion-stop\]/);
  reply({ id: 'none', values: [] });
  assert.deepEqual(await readExercise(o), { problem: 'none' });
  reply({ id: 'circuit-current', values: [] });
  assert.deepEqual(await readExercise(o), { problem: 'none' });
  reply({ id: 'motion-stop', values: 'x' });
  assert.ok('key' in (await readExercise(o)));
  reply(null);
  assert.deepEqual(await readExercise(o), { problem: 'ai' });
  assert.deepEqual(await readExercise({ ...o, lab: 'no-such-lab' }), { problem: 'none' });

  const study = { ...o, lab: 'maths-studio' };
  const none = { g: '', from: '', to: '', how: 'at', at: '', slope: '', px: '', py: '' };
  reply({ ...none, task: 'tangent', f: 'x^2', how: 'slope', slope: '4' });
  const s = await readExercise(study);
  assert.ok('settings' in s && s.settings.mode === 'tangent' && s.settings.task && s.settings.mine, JSON.stringify(s));
  reply({ ...none, task: 'none', f: '' });
  assert.deepEqual(await readExercise(study), { problem: 'none' });
  reply({ ...none, task: 'study', f: 'process.exit()' });
  assert.ok(!('settings' in (await readExercise(study))));
  reply({ ...none, task: 'study', f: '|x|' });
  assert.ok(!('settings' in (await readExercise(study))), 'what the studio does not solve is not started');
});
