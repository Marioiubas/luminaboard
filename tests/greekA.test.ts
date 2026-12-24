/** Αρχαία Α΄: the lines of the decision, the official form, one passage per paper, and forms with a right answer. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SYLLABUS } from '../shared/curriculum/index';
import { GREEK_A_ORDER, GREEK_ORDER, examPlace, placeLine, placeWithin } from '../shared/exam/places';
import type { ExamAnswers } from '../shared/exam/types';
import { coverage } from '../server/exam/coverage';
import { Rand } from '../server/exam/kit';
import { examSections, isScope, makePaper, markPaper, type ExamPaperMade } from '../server/exam/paper';
import { FORMS_A, GREEK_A_EXERCISES, GREEK_A_SINGLES, askA, formLine } from '../server/exam/school/greekA';
import { BESIDE, EXTRACTS, INTRO_A_TF, TEXT_A_TF } from '../server/exam/school/greekAClaims';
import { PASSAGES_A } from '../server/exam/school/greekATexts';

const ID = 'A-2019';
const parts = SYLLABUS.entries.filter((e) => e.subjects.includes(ID)).flatMap((e) => e.books.flatMap((b) => b.parts));
const right = (p: ExamPaperMade): ExamAnswers => Object.fromEntries(Object.entries(p.keys).map(([id, { key }]): [string, ExamAnswers[string]] => [id, key.k === 'choice' ? key.right : key.k === 'truth' ? key.right.map(Number) : key.k === 'match' ? key.right : key.k === 'words' ? key.want.map((w) => w[0]).join('\n') : null]));
const sum = (xs: Array<[string, number]>) => xs.reduce((a, x) => a + x[1], 0);

test('every line of the decision has questions, in its order, and Γ΄ keeps its own sections', () => {
  const lines = parts.flatMap((p) => p.lines);
  assert.equal(lines.length, 42);
  assert.deepEqual(GREEK_A_ORDER.map((ref) => placeLine(ID, ref)), lines);
  assert.deepEqual(examSections(ID).map((s) => s.ref), GREEK_A_ORDER);
  for (const s of examSections(ID)) assert.ok(s.questions >= 5, `${s.ref} ${s.questions}`);
  assert.deepEqual(examSections('C-2062').map((s) => s.ref), GREEK_ORDER);
  assert.equal(examPlace('C-2062', 'greekA/t71'), null);
  assert.equal(examPlace(ID, 'greek/t1'), null);
});

test('the lives of the two historians are one line of words and two places', () => {
  assert.equal(placeLine(ID, 'greekA/thuc-life'), placeLine(ID, 'greekA/xen-life'));
  assert.notEqual(placeWithin(ID, 'greekA/thuc-life'), placeWithin(ID, 'greekA/xen-life'));
  const row = coverage().subjects.find((s) => s.id === ID)!;
  assert.deepEqual([row.covered, row.lines], [42, 42]);
  const lives = row.parts.filter((p) => p.heading.startsWith('1. Εισαγωγή')).map((p) => p.rows[0]);
  assert.deepEqual(lives.map((r) => r.refs), [['greekA/thuc-life'], ['greekA/xen-life']]);
});

test('the form of the decision: 30, 10 + 10 + 10, 5 + 5 + 10 + 10, 10, all on one passage', () => {
  assert.ok(isScope(ID, 'full') && isScope(ID, '3') && isScope(ID, 'greekA/t82') && isScope(ID, 'greekA/s-linking'));
  const seen = new Set<string>();
  for (let seed = 1; seed <= 150; seed++) {
    const p = makePaper(ID, seed)!, q = p.view.questions;
    assert.deepEqual([p.view.minutes, p.view.marks], [120, 100]);
    assert.deepEqual(q.map((x) => x.items.map((i) => i.marks)), [[30], [10, 10, 10], [5, 5, 10, 2, 2, 2, 2, 2], [10]]);
    assert.equal(new Set(q.slice(0, 3).map((x) => x.reading!.text)).size, 1, 'one passage');
    seen.add(q[0].reading!.text);
    assert.ok(q[1].second!.source.includes('απόδοση δική μας'));
    const author = q[0].reading!.source.startsWith('Θουκυδίδης') ? 'thuc' : 'xen';
    assert.ok([q[3].items[0].at].flat().every((a) => a.startsWith(`greekA/${author}-`)), 'the closed question is on the author of the passage');
    for (const i of q[2].items) {
      const { key } = p.keys[i.id];
      if (key.k === 'match') assert.deepEqual([i.left!.length, new Set(i.left).size, new Set(i.right).size, i.right!.length], [5, 5, 6, 6], `${seed} ${i.id}`);
      if (key.k === 'words') assert.ok(new Set(i.fields).size === 5 && key.greek && key.want.length === 5 && key.want.every((w) => w.length), `${seed} ${i.id}`);
    }
    // The translation and the three open questions are for the teacher.
    const res = markPaper(p, right(p));
    assert.deepEqual([res.got, res.hand], [40, 60], String(seed));
    assert.equal(markPaper(p, {}).got, 0);
  }
  assert.equal(seen.size, PASSAGES_A.length);
});

test('each passage: marks that add up, forms of the decision only, words that are in the text', () => {
  const flat = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[’'᾽]/g, '');
  for (const p of PASSAGES_A) {
    assert.equal(p.translation.reduce((a, x) => a + x[2], 0), 30, p.id);
    for (const o of [...p.open, BESIDE[p.id]]) assert.equal(sum(o.points), 10, `${p.id} ${o.ask}`);
    assert.equal(p.open.length, 2);
    assert.ok(EXTRACTS.some((x) => x.id === BESIDE[p.id].extract), p.id);
    const text = flat(p.text);
    for (const [greek] of p.translation) for (const bit of greek.split(' … ')) assert.ok(text.includes(flat(bit)), `${p.id} ${bit}`);
    for (const f of p.forms) {
      assert.ok(formLine(f), `${p.id} ${JSON.stringify(f)}`);
      const x = askA(f);
      assert.ok(x.want.length && text.includes(flat(f.w)), `${p.id} ${x.ask}`);
      assert.ok(!x.want.includes(f.w), `${p.id}: the text already shows ${x.ask}`);
    }
    assert.ok(new Set(p.forms.map((f) => f.w)).size >= 5);
    for (const x of p.roles) assert.equal(new Set([x.role, ...x.not]).size, 4, `${p.id} ${x.w}`);
    assert.ok(new Set(p.roles.map((x) => x.at)).size >= 5, p.id);
  }
  for (const x of EXTRACTS) assert.equal(sum(x.points), 10, x.id);
});

test('statements: right and wrong ones on each passage and each historian', () => {
  for (const at of GREEK_A_ORDER.slice(0, 18)) {
    const own = [...INTRO_A_TF, ...TEXT_A_TF].filter((s) => s.at === at), yes = own.filter((s) => s.right).length;
    assert.ok(own.length >= 6 && yes >= 2 && own.length - yes >= 2, `${at} ${own.length} ${yes}`);
  }
});

test('forms: five different ones each time, and the ones every class learns', () => {
  for (const e of GREEK_A_EXERCISES.filter((x) => x.id.startsWith('greekA-forms-'))) for (let seed = 1; seed <= 120; seed++) {
    const m = e.make(new Rand(seed)).items[0];
    assert.ok(m.key.k === 'words' && m.key.want.length === 5 && m.key.want.every((w) => w.length), `${e.id} ${seed}`);
    assert.ok([m.item.at].flat().every((a) => a === e.at[0]), `${e.id} ${seed} ${m.item.at}`);
  }
  assert.equal(Object.keys(FORMS_A).length, 13);
  assert.deepEqual(askA({ w: 'νομίζω', verb: 'νομίζω', mood: 'ind', t: 'fut', v: 'act', p: 3 }).want, ['νομιοῦμεν']);
  assert.deepEqual(askA({ w: 'γυνή', noun: 'γυνή', n: 1, c: 2 }).want.map((w) => w.replace('(ν)', '')), ['γυναιξί']);
  assert.equal(formLine({ w: 'ἵστημι', verb: 'ἵστημι', mood: 'ind', t: 'pres', v: 'act', p: 0 }), null, 'the verbs in -μι are not in this year');
  assert.equal(formLine({ w: 'σοφός', adj: 'σοφός', g: 'm', n: 0, c: 0, degree: 'comp' }), null, 'only the irregular degrees are');
  assert.ok(GREEK_A_SINGLES.every((s) => s.make(new Rand(3)).items.every((m) => m.item.at === s.at)));
});
