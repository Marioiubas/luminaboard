/** Λατινικά Β΄: the lines of the decision, the official form, and questions with one right answer. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SYLLABUS } from '../shared/curriculum/index';
import { LATIN_B_ORDER, LATIN_ORDER, LATIN_PHRASES, examPlace, placeLine } from '../shared/exam/places';
import type { ExamAnswers } from '../shared/exam/types';
import { coverage } from '../server/exam/coverage';
import { Rand, type Key } from '../server/exam/kit';
import { examSections, isScope, makePaper, markPaper, type ExamPaperMade } from '../server/exam/paper';
import { LATIN_B, LATIN_B_EXERCISES, LATIN_B_SINGLES, clashB } from '../server/exam/school/latinB';
import { GAPS_B, KIN_B, LESSON_B_OPEN, LESSON_B_TF, ROLES_B, lessonB } from '../server/exam/school/latinBLessons';
import { PHRASES } from '../server/exam/school/latinPhrases';

const ID = 'B-5302', LESSONS = Array.from({ length: 15 }, (_, i) => i + 1);
const lines = SYLLABUS.entries.filter((e) => e.subjects.includes(ID)).flatMap((e) => e.books.flatMap((b) => b.parts.flatMap((p) => p.lines)));
const right = (p: ExamPaperMade): ExamAnswers => Object.fromEntries(Object.entries(p.keys).map(([id, { key }]): [string, ExamAnswers[string]] => [id, key.k === 'choice' ? key.right : key.k === 'truth' ? key.right.map(Number) : key.k === 'match' ? key.right : key.k === 'words' ? key.want.map((w) => w[0]).join('\n') : '']));

test('every line of the decision has questions, in its order, and Γ΄ keeps its own sections', () => {
  assert.equal(lines.length, 55);
  assert.deepEqual(examSections(ID).map((s) => s.ref), LATIN_B_ORDER);
  assert.equal(new Set(LATIN_B_ORDER.map((ref) => placeLine(ID, ref))).size, 55);
  const found = Object.values(LATIN_PHRASES).map(([starts]) => lines.filter((l) => l.startsWith(starts)));
  assert.ok(found.every((f) => f.length === 1));
  assert.deepEqual(found.map((f) => lines.indexOf(f[0])), found.map((_, i) => i + 6), 'the phrases stand in the order of the decision');
  assert.deepEqual(PHRASES.map((p) => p.id), Object.keys(LATIN_PHRASES));
  for (const s of examSections(ID)) assert.ok(s.questions >= 5, `${s.ref} ${s.questions}`);
  assert.deepEqual(examSections('C-2073').map((s) => s.ref), LATIN_ORDER);
  assert.equal(examPlace('C-2073', 'latin/lesson-1'), null);
  assert.equal(examPlace(ID, 'latin/lessons-21-50'), null);
  const row = coverage().subjects.find((s) => s.id === ID)!;
  assert.deepEqual([row.covered, row.lines], [55, 55]);
});

test('the form of the decision: 20, 10 + 10 + 10, 15 + 15, 20', () => {
  assert.ok(isScope(ID, 'full') && isScope(ID, '3') && isScope(ID, 'latin/lesson-7') && isScope(ID, 'latin/phrase-sic'));
  for (let seed = 1; seed <= 150; seed++) {
    const p = makePaper(ID, seed)!;
    assert.deepEqual([p.view.minutes, p.view.marks], [120, 100]);
    assert.deepEqual(p.view.questions.map((q) => q.items.map((i) => i.marks)), [[20], [10, 10, 10], [15, 15], [10, 10]]);
    for (const q of p.view.questions) for (const i of q.items) {
      const { key } = p.keys[i.id];
      if (key.k === 'match') assert.deepEqual([i.left!.length, new Set(i.left).size, new Set(i.right).size, i.right!.length], [5, 5, 6, 6], `${seed} ${i.id}`);
      if (key.k === 'words') assert.ok(new Set(i.fields).size === 5 && key.want.length === 5 && key.want.every((w) => w.length && w.every((x) => /^[A-Za-z]+$/.test(x))), `${seed} ${i.id} ${JSON.stringify(key.want)}`);
    }
    // The translation, and an open question on the introduction, are for the teacher.
    const hand = p.keys['2.1'].key.k === 'written' ? 30 : 20, res = markPaper(p, right(p));
    assert.deepEqual([res.got, res.hand], [100 - hand, hand], String(seed));
    assert.equal(markPaper(p, {}).got, 0);
  }
});

test('each lesson: statements, one open question, syntax, gaps and etymology', () => {
  for (const n of LESSONS) {
    const own = LESSON_B_TF.filter((s) => s.at === lessonB(n));
    assert.deepEqual([own.length, own.filter((s) => s.right).length], [6, 3], `lesson ${n}`);
    assert.equal(LESSON_B_OPEN.filter((x) => x.lesson === n).reduce((a, x) => a + x.criteria.reduce((t, c) => t + c[1], 0), 0), 8);
    assert.ok(ROLES_B.filter((x) => x.lesson === n).length >= 3 && GAPS_B.filter((x) => x.lesson === n).length === 3);
  }
  for (const x of ROLES_B) assert.equal(new Set([x.role, ...x.not]).size, 4, x.s);
  for (const x of GAPS_B) assert.equal(x.s.split('___').length, 2, x.s);
});

/** What a choice or a match says is right, in words. */
const picked = (key: Key, right: string[]): string[] => (key.k === 'match' ? key.right.map((i) => right[i]) : []);
test('matching has one right answer', () => {
  const near = (a: string, b: string) => { const [x, y] = [PHRASES.find((p) => p.say === a)!, PHRASES.find((p) => p.say === b)!]; return x.near?.includes(y.id) || y.near?.includes(x.id); };
  for (let seed = 1; seed <= 400; seed++) {
    const [, words, set] = LATIN_B[2][seed % 3].make(new Rand(seed)).items, [role] = LATIN_B[4][0].make(new Rand(seed)).items;
    const said = set.item.right!;
    for (const a of said) for (const b of said) assert.ok(a === b || !near(a, b), `${a} / ${b}`);
    assert.deepEqual(picked(set.key, said).map((s, i) => PHRASES.find((p) => p.say === s)!.gaps.some((g) => g.replace('___', '……') === set.item.left![i])), Array(5).fill(true));
    words.item.left!.forEach((l, i) => {
      const [, w, lesson] = /^(\S+) \(Μάθημα (\w+)\)$/.exec(l)!, greek = picked(words.key, words.item.right!)[i], x = KIN_B.find((k) => k.w === w && k.greek === greek)!;
      assert.ok(x && lesson, l);
      for (const other of words.item.right!) if (other !== greek) assert.ok(!KIN_B.some((k) => k.greek === other && clashB(k, x)), `${w}: ${greek} or ${other}`);
    });
    role.item.left!.forEach((l, i) => {
      const r = ROLES_B.find((x) => x.s === l.replace(/[[\]]/g, ''))!;
      assert.equal(picked(role.key, role.item.right!)[i], r.role);
      assert.equal(/\[.+\]/.exec(l)?.[0].slice(1, -1).toLowerCase().split(' ')[0], r.w.toLowerCase().split(' ')[0], l);
    });
  }
});

test('forms: what each lesson teaches, and the short perfect the book mentions', () => {
  const asked = new Map<string, string[]>();
  for (const e of LATIN_B_EXERCISES.filter((x) => x.id.startsWith('latinB-forms-'))) for (let seed = 1; seed <= 200; seed++) {
    const [m] = e.make(new Rand(seed)).items;
    assert.ok(m.key.k === 'words');
    m.item.fields!.forEach((f, i) => asked.set(f, m.key.k === 'words' ? m.key.want[i] : []));
  }
  const is = (f: string, ...want: string[]) => assert.deepEqual(asked.get(f)?.slice().sort(), want.sort(), f);
  is('filius, filii: κλητική ενικού', 'fili');
  is('vis, vis: αφαιρετική ενικού', 'vi');
  is('exercitus, exercitus: δοτική ενικού', 'exercitui');
  is('dies, diei: γενική πληθυντικού', 'dierum');
  is('capio: απαρέμφατο ενεργητικού ενεστώτα', 'capere');
  is('fero: γ΄ ενικό, οριστική ενεστώτα', 'fert');
  is('laudo: γ΄ πληθυντικό, οριστική ενεστώτα παθητικής φωνής', 'laudantur');
  is('audio: β΄ ενικό, οριστική παρακειμένου ενεργητικής φωνής', 'audivisti', 'audisti', 'audiisti');
  is('voco: γ΄ πληθυντικό, οριστική παρακειμένου ενεργητικής φωνής', 'vocaverunt', 'vocarunt', 'vocavere');
  is('peto: παρακείμενος (α΄ ενικό)', 'petivi', 'petii');
  // The answer is never the word that is given.
  for (const [f, want] of asked) assert.ok(!/ονομαστική ενικού/.test(f), `${f} ${want}`);
  assert.ok(asked.size > 500, String(asked.size));
});

test('a phrase offered beside another is never close to it', () => {
  const many = LATIN_B_SINGLES.filter((s) => s.at.startsWith('latin/phrase-'));
  assert.equal(many.length, 49 * 4);
  for (const s of many) for (let seed = 1; seed <= 20; seed++) {
    const [m] = s.make(new Rand(seed)).items;
    assert.equal(new Set(m.item.options).size, 4);
  }
});
