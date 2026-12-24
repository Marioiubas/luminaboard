/** Αρχαία Προσανατολισμού Β΄: the twelve lines, two parts of 50 as in the decision, and an unseen passage with the grammar of Α΄ only. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SYLLABUS } from '../shared/curriculum/index';
import { GREEK_B_ORDER, examPlace, placeLine } from '../shared/exam/places';
import type { ExamAnswers } from '../shared/exam/types';
import { coverage } from '../server/exam/coverage';
import { PASSAGES } from '../server/exam/greekTexts';
import { examSections, isScope, makePaper, makeWork, markPaper, type ExamPaperMade } from '../server/exam/paper';
import { formLine } from '../server/exam/school/greekA';
import { GREEK_B_EXERCISES, UNSEEN_B, UNSEEN_FORMS_B, extentB } from '../server/exam/school/greekB';
import { INTRO_B_OPEN, INTRO_B_TF } from '../server/exam/school/greekBClaims';
import { PASSAGES_B } from '../server/exam/school/greekBTexts';

const ID = 'B-2039';
const parts = SYLLABUS.entries.filter((e) => e.subjects.includes(ID)).flatMap((e) => e.books.flatMap((b) => b.parts));
const right = (p: ExamPaperMade): ExamAnswers => Object.fromEntries(Object.entries(p.keys).map(([id, { key }]): [string, ExamAnswers[string]] => [id, key.k === 'choice' ? key.right : key.k === 'truth' ? key.right.map(Number) : key.k === 'match' ? key.right : key.k === 'words' ? key.want.map((w) => w[0]).join('\n') : null]));
const sum = (xs: Array<[string, number]>) => xs.reduce((a, x) => a + x[1], 0);
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ς/g, 'σ').replace(/[^\p{L}]+/gu, ' ').trim();

test('every line of the decision has questions, the introduction named by its heading too', () => {
  assert.deepEqual(GREEK_B_ORDER.map((ref) => placeLine(ID, ref)), parts.flatMap((p) => (p.lines.length ? p.lines : [p.heading])));
  assert.deepEqual(examSections(ID).map((s) => s.ref), GREEK_B_ORDER);
  for (const s of examSections(ID)) assert.ok(s.questions >= 5, `${s.ref} ${s.questions}`);
  const row = coverage().subjects.find((s) => s.id === ID)!;
  assert.deepEqual([row.covered, row.lines, row.papers], [12, 12, ['1', '2']]);
  assert.equal(examPlace('A-2019', 'greekB/life'), null);
  assert.equal(examPlace(ID, 'greekA/t71'), null);
});

test('the form of the decision: 1i–1iv and 2i–2iv, ten marks each and twenty for the translation', () => {
  assert.ok(isScope(ID, 'full') && isScope(ID, '1') && isScope(ID, '2') && !isScope(ID, '3') && isScope(ID, 'greekB/rules'));
  const seen = new Set<string>();
  for (let seed = 1; seed <= 150; seed++) {
    const p = makePaper(ID, seed)!, [a, b] = p.view.questions;
    assert.deepEqual([p.view.minutes, p.view.marks, a.marks, b.marks], [120, 100, 50, 50]);
    assert.deepEqual(a.items.map((i) => [i.id, i.marks]), [['1.1α', 5], ['1.1β', 5], ['1.2', 10], ['1.3', 10], ['1.4', 10], ['1.5α', 5], ['1.5β', 5]]);
    assert.deepEqual(b.items.map((i) => i.marks), [20, 10, 10, 2, 2, 2, 2, 2]);
    assert.ok(a.reading!.source.startsWith('Λυσίας, Ὑπὲρ Μαντιθέου §§') && a.second!.source.includes('απόδοση δική μας') && b.stem!.startsWith('Αδίδακτο κείμενο.'));
    seen.add(`${a.reading!.source} ${b.reading!.source}`);
    for (const i of p.view.questions.flatMap((q) => q.items)) {
      const { key } = p.keys[i.id];
      if (key.k === 'match') assert.deepEqual([i.left!.length, new Set(i.left).size, new Set(i.right).size, i.right!.length], [5, 5, 6, 6], `${seed} ${i.id}`);
      if (key.k === 'words') assert.ok(new Set(i.fields).size === 5 && key.greek && key.want.length === 5 && key.want.every((w) => w.length), `${seed} ${i.id}`);
      if (key.k === 'choice') assert.equal(new Set(i.options).size, 4);
    }
    // 1iii may be closed; the rest is the same in every paper.
    const res = markPaper(p, right(p)), closed = p.keys['1.4'].key.k === 'truth';
    assert.deepEqual([res.got, res.hand], closed ? [45, 55] : [35, 65], String(seed));
    assert.equal(markPaper(p, {}).got, 0);
  }
  assert.equal(seen.size, PASSAGES_B.length * UNSEEN_B.length, 'every pair of texts comes up');
});

test('the speech: twelve to twenty lines, without §§ 14–17, and what is quoted stands in it', () => {
  assert.deepEqual(PASSAGES_B.map((p) => p.place), ['§§ 1–3', '§§ 4–5', '§§ 6–7', '§§ 8–9', '§§ 10–11', '§§ 12–13', '§§ 18–19', '§§ 20–21']);
  for (const p of PASSAGES_B) {
    const text = plain(p.text);
    assert.ok(p.text.length > 500 && p.text.length < 1250, `${p.id} ${p.text.length}`);
    assert.equal(sum(p.find.points), 5, p.id);
    for (const o of [...p.open, p.beside]) assert.equal(sum(o.points), 10, `${p.id} ${o.ask}`);
    assert.ok(p.facts.filter((f) => f[0]).length >= 2 && p.facts.filter((f) => !f[0]).length >= 2 && p.facts.length >= 6, p.id);
    for (const [pairs, no] of [[p.kin, p.kinNo], [p.sense, p.senseNo]] as const) {
      assert.ok(pairs.length >= 6 && new Set(pairs.map((x) => x[1])).size === pairs.length && !pairs.some((x) => x[1] === no), p.id);
      for (const [w] of pairs) assert.ok(text.includes(plain(w.replace(/ \(ἄν\)$/, ''))), `${p.id} ${w}`);
    }
    const said = [...p.facts.map((f) => f[2]), ...[p.find, ...p.open].flatMap((o) => o.points.map((x) => x[0]))];
    for (const s of said) for (const m of s.matchAll(/«([^»]+)»/g)) for (const piece of m[1].split(/…|–/)) if (/[\u1f00-\u1fff]/.test(piece)) assert.ok(text.includes(plain(piece)), `${p.id}: ${piece}`);
  }
});

test('the unseen passages: not the taught speech, long enough, and only the forms and syntax of Α΄', () => {
  assert.equal(UNSEEN_B.length, PASSAGES.length - 1);
  assert.ok(!UNSEEN_B.some((p) => p.id === 'lysias-16'));
  for (const p of UNSEEN_B) {
    const text = plain(p.text), [from, to] = extentB(p).map((x) => text.indexOf(plain(x)));
    assert.ok(p.text.length >= 550, `${p.id} ${p.text.length}`);
    assert.ok(from >= 0 && to > from, p.id);
    assert.equal(p.translation.reduce((a, x) => a + x[2], 0), 20, p.id);
    assert.equal(p.meaning.flatMap((m) => m.points).reduce((a, x) => a + x[1], 0), 10, p.id);
    assert.ok(new Set(p.forms.map((f) => f.w)).size >= 6, `${p.id} has too few words to ask forms of`);
    // «ἐκτήσατ’ ἂν»: the last vowel may be cut off in the text.
    for (const f of p.forms) assert.ok(formLine(f) && text.includes(plain(f.w).slice(0, -1)), `${p.id} ${f.w}`);
    assert.ok(p.roles.length >= 6 && p.roles.every((x) => x.s && text.includes(plain(x.s)) && !/ποιητικού αιτίου|δοτική προσωπική/.test(x.role)), p.id);
  }
  for (const f of UNSEEN_FORMS_B) assert.ok(f.field.want.length, `${f.id} ${f.field.ask}`);
});

test('the introduction: true and false for each part of it, and an open question', () => {
  const lines = GREEK_B_ORDER.slice(0, 9);
  assert.deepEqual(INTRO_B_OPEN.map((x) => x.at), lines);
  for (const at of lines) {
    const here = INTRO_B_TF.filter((x) => x.at === at);
    assert.ok(here.length >= 8 && here.filter((x) => !x.right).length >= 2, `${at} ${here.length}`);
  }
  for (const x of INTRO_B_OPEN) assert.equal(sum(x.points), 10, x.at);
  for (const m of GREEK_B_EXERCISES) assert.ok(m.at.every((ref) => GREEK_B_ORDER.includes(ref)), m.id);
  // A group gets work the app marks by itself wherever there is some.
  for (const at of [...lines, 'greekB/speech', 'greekB/rules']) assert.ok(makeWork(ID, 5, at, 'base'), at);
});
