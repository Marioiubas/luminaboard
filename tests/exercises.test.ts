import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BANK } from '../shared/lab/exerciseBank';
import { LABS_WITH_EXERCISES } from '../shared/lab/exerciseLabs';
import { exercise, isGoal, markAnswer, markGoal, nextKey, otherNumbers, templatesOf, type Find } from '../shared/lab/exercises';
import { LABS } from '../shared/lab/catalog';
import { ECONOMICS } from '../shared/sim/economics';
import { SIM_EXAMPLES } from '../shared/sim/examples';

const SEEDS = Array.from({ length: 60 }, (_, i) => 1 + i * 1637);
const LANGS = ['el', 'en'] as const;
const bad = /NaN|undefined|Infinity|∞|null|\[object/;

test('every experiment named has exercises, and every exercise an experiment', () => {
  assert.deepEqual([...LABS_WITH_EXERCISES].sort(), [...new Set(BANK.map((t) => t.lab))].sort());
  for (const lab of LABS_WITH_EXERCISES) assert.ok(LABS.some((l) => l.id === lab), lab);
  assert.equal(new Set(BANK.map((t) => t.id)).size, BANK.length);
});

test('texts and working are whole in both languages, for many numbers', () => {
  const wrong: string[] = [];
  for (const t of BANK) for (const lang of LANGS) for (const seed of SEEDS) {
    const e = exercise(`${t.id}:${seed}`, t.lab, lang)!;
    const all = [e.text, e.answer, ...e.how].join('\n');
    const greek = /[α-ωά-ώ]{3,}/i.test(e.text.replace(/«[^»]*»/g, ''));
    if (bad.test(all) || !e.how.length || !all.trim() || greek !== (lang === 'el') || ((e.how.join('').match(/\$/g) ?? []).length % 2)) { wrong.push(`${e.key} ${lang}: ${all}`); break; }
  }
  assert.deepEqual(wrong, []);
});

test('the answer shown is marked right, and what the usual mistakes give is told apart', () => {
  const wrong: string[] = [];
  for (const t of BANK.filter((x): x is Find => !isGoal(x))) for (const seed of SEEDS) {
    const key = `${t.id}:${seed}`, e = exercise(key, t.lab, 'el')!;
    const value = t.value(e.solved as never);
    for (const text of [e.answer, e.answer.replace(/\s.*$/, ''), String(value), String(value).replace('.', ',')]) {
      // A bare percentage or a power of ten in small figures loses its meaning without the rest.
      if (/10[⁻⁰-⁹]/.test(e.answer) && text !== e.answer && !text.startsWith(String(value).slice(0, 3))) continue;
      const v = markAnswer(key, t.lab, 'el', text);
      if (v.is !== 'right') { wrong.push(`${key}: «${text}» of ${value} → ${JSON.stringify(v)}`); break; }
    }
    const off = markAnswer(key, t.lab, 'el', String(value * 1.37 + 3));
    if (off.is !== 'wrong') wrong.push(`${key}: ${value * 1.37 + 3} for ${value} → ${off.is}`);
  }
  assert.deepEqual(wrong.slice(0, 30), []);
});

test('a goal is reached by its solution and never at the start', () => {
  const wrong: string[] = [];
  for (const t of BANK.filter(isGoal)) for (const seed of SEEDS) {
    const key = `${t.id}:${seed}`, e = exercise(key, t.lab, 'el')!;
    if (markGoal(key, t.lab, 'el', e.solved).is !== 'right') wrong.push(`${key}: not by its solution`);
    if (markGoal(key, t.lab, 'el', e.v).is !== 'wrong') wrong.push(`${key}: at the start ${markGoal(key, t.lab, 'el', e.v).is}`);
    for (const k of t.keep) if (!(k in e.solved)) wrong.push(`${key}: ${k} is not a setting`);
    for (const k of t.keep) if (typeof e.solved[k] === 'number' && markGoal(key, t.lab, 'el', { ...e.solved, [k]: Number(e.solved[k]) + 1 }).is !== 'moved') wrong.push(`${key}: ${k} may move`);
  }
  assert.deepEqual([...new Set(wrong)].slice(0, 30), []);
});

test('the numbers change from one seed to the next', () => {
  for (const t of BANK) {
    const seen = new Set(SEEDS.map((s) => exercise(`${t.id}:${s}`, t.lab, 'el')!.text + exercise(`${t.id}:${s}`, t.lab, 'el')!.answer));
    assert.ok(seen.size >= (isGoal(t) && t.id === 'system-none' ? 1 : 4), `${t.id}: ${seen.size}`);
  }
});

test('economics exercises stay inside the sliders of their simulation', () => {
  const wrong: string[] = [];
  for (const t of BANK.filter((x) => ECONOMICS[x.lab])) for (const seed of SEEDS) {
    const e = exercise(`${t.id}:${seed}`, t.lab, 'el')!;
    for (const p of ECONOMICS[t.lab].params) for (const v of [e.v, e.solved]) {
      const x = Number(v[`p_${p.id}`] ?? p.value);
      if (!(x >= p.min && x <= p.max)) wrong.push(`${t.id} ${p.id}=${x}`);
    }
    for (const k of Object.keys(e.solved)) if (k.startsWith('p_') && !ECONOMICS[t.lab].params.some((p) => `p_${p.id}` === k)) wrong.push(`${t.id} ${k}`);
  }
  assert.deepEqual([...new Set(wrong)], []);
});

test('an exercise is the same whenever its key is opened, and follows the class language', () => {
  const e = exercise('motion-stop:7', 'motion', 'el')!;
  assert.deepEqual(exercise('motion-stop:7', 'motion', 'el'), e);
  assert.deepEqual(exercise('motion-stop:7', 'motion', 'en')!.v, e.v);
  assert.equal(exercise('motion-stop:7', 'gas', 'el'), null);
  assert.equal(exercise('nothing:7', 'motion', 'el'), null);
  assert.equal(exercise('motion-stop:abc', 'motion', 'el'), null);
  assert.equal(exercise('motion-stop:12345678', 'motion', 'el'), null);
  let key = nextKey('motion', 5)!;
  const kinds = new Set<string>();
  for (let i = 0; i < templatesOf('motion').length; i++) { kinds.add(key.split(':')[0]); key = nextKey('motion', i, key)!; }
  assert.equal(kinds.size, templatesOf('motion').length);
  assert.equal(otherNumbers('motion-stop:7', 41), 'motion-stop:42');
  assert.equal(nextKey('cell', 1), null);
});

test('marking: units, signs, powers of ten and the usual mistakes', () => {
  const seed = SEEDS.find((s) => Number(exercise(`motion-stop:${s}`, 'motion', 'el')!.solved.v0) === 20)!;
  const key = `motion-stop:${seed}`, a = Number(exercise(key, 'motion', 'el')!.solved.a), d = 200 / -a;
  const say = (x: string) => markAnswer(key, 'motion', 'el', x);
  assert.deepEqual(say(`${d}`), { is: 'right' });
  assert.deepEqual(say(`${d} m`), { is: 'right' });
  assert.deepEqual(say(`${d * 100} cm`), { is: 'right' });
  assert.deepEqual(say(`${String(d / 1000).replace('.', ',')} km`), { is: 'right' });
  assert.deepEqual(say(`${d} s`), { is: 'unit' });
  assert.match(JSON.stringify(say(`${2 * d}`)), /½\|α\|t²/);
  assert.match(JSON.stringify(say(`${-d}`)), /πρόσημο/);
  assert.match(JSON.stringify(say(`${d * 10}`)), /δύναμη του 10/);
  assert.deepEqual(say(''), { is: 'unread' });
  assert.deepEqual(say('δεν ξέρω'), { is: 'unread' });
  const p = BANK.find((t) => t.id === 'cross-recessive') as Find;
  const q = SEEDS.find((s) => p.value(exercise(`${p.id}:${s}`, p.lab, 'el')!.solved) === 25)!;
  for (const x of ['25', '25%', '25 %', '1/4', '0,25']) assert.deepEqual(markAnswer(`${p.id}:${q}`, p.lab, 'el', x), { is: 'right' }, x);
});

test('a simulation somebody described gives exercises from its own formulas', () => {
  let some = 0;
  for (const spec of Object.values(SIM_EXAMPLES)) {
    const state = { spec: JSON.stringify(spec) };
    for (const t of templatesOf('studio', state)) for (const lang of LANGS) for (const seed of SEEDS.slice(0, 12)) {
      some++;
      const key = `${t.id}:${seed}`, e = exercise(key, 'studio', lang, state)!;
      assert.ok(!bad.test([e.text, e.answer, ...e.how].join('\n')), `${key}: ${[e.text, e.answer, ...e.how].join('\n')}`);
      assert.equal(e.v.spec, state.spec);
      assert.deepEqual(markAnswer(key, 'studio', lang, e.answer, state), { is: 'right' }, `${key} ${e.answer}`);
    }
  }
  assert.ok(some > 0);
  assert.deepEqual(templatesOf('studio', { spec: '{broken' }), []);
  assert.deepEqual(templatesOf('studio', {}), []);
});
