/** Νεοελληνική Β΄: the eight themes, the form of the decision (35, 30, 20, 15 in three hours), and that what is quoted stands in the text. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SYLLABUS } from '../shared/curriculum/index';
import { LANGUAGE_B_ORDER, examPlace, placeLine } from '../shared/exam/places';
import { coverage } from '../server/exam/coverage';
import { examSections, isScope, makePaper, markPaper } from '../server/exam/paper';
import { LITERARY_B } from '../server/exam/school/languageBLiterary';
import { THEMES_B } from '../server/exam/school/languageBTexts';

const ID = 'B-2053';
const lines = SYLLABUS.entries.filter((e) => e.subjects.includes(ID)).flatMap((e) => e.books.flatMap((b) => b.parts.flatMap((p) => p.lines)));
const sum = (xs: Array<[string, number]>) => xs.reduce((a, x) => a + x[1], 0);
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ς/g, 'σ').replace(/[^\p{L}\d]+/gu, ' ').trim();
/** Words in «…», cut at «…» dots and at the slash between two lines. */
const quoted = (s: string) => [...s.matchAll(/«([^«»]+)»/g)].flatMap((m) => m[1].split(/…|\//)).map(plain).filter(Boolean);

test('every theme of the decision has its own text and a literary one, and at least five questions', () => {
  assert.deepEqual(LANGUAGE_B_ORDER.map((ref) => placeLine(ID, ref)), lines);
  assert.deepEqual(THEMES_B.map((t) => `languageB/${t.id}`), LANGUAGE_B_ORDER);
  assert.deepEqual(LITERARY_B.map((l) => l.theme), THEMES_B.map((t) => t.id));
  assert.deepEqual(examSections(ID).map((s) => [s.ref, s.questions]), LANGUAGE_B_ORDER.map((ref) => [ref, 6]));
  const row = coverage().subjects.find((s) => s.id === ID)!;
  assert.deepEqual([row.covered, row.lines, row.papers], [8, 8, ['1', '2', '3', '4']]);
  assert.equal(examPlace('C-2074', 'languageB/work'), null);
  assert.equal(examPlace('B-2048', 'languageB/work')?.title, 'Εργασία');
});

test('a paper: 1 and 2 on one text, 3 and 4 on another, and every pair comes up', () => {
  const seen = new Set<string>();
  for (let seed = 1; seed <= 128; seed++) {
    const p = makePaper(ID, seed)!, [a, b, c, d] = p.view.questions;
    assert.deepEqual([p.view.minutes, p.view.marks], [180, 100]);
    assert.deepEqual(p.view.questions.map((q) => q.items.map((i) => [i.id, i.marks])), [[['1.1', 10], ['1.2', 10], ['1.3', 15]], [['2', 30]], [['3', 20]], [['4', 15]]]);
    assert.deepEqual(a.reading, b.reading);
    assert.deepEqual(c.reading, d.reading);
    assert.ok(c.reading!.note);
    assert.deepEqual(b.items[0].typed, { min: 350, max: 400 });
    // The two texts of the decision take two pages at most.
    assert.ok(`${a.reading!.text} ${c.reading!.text}`.split(/\s+/).length < 850, `${seed}`);
    seen.add(`${a.reading!.title} ${c.reading!.title}`);
    const key = p.keys['1.1'].key;
    assert.ok(key.k === 'truth' && key.right.length === 5);
    const res = markPaper(p, { '1.1': key.k === 'truth' ? key.right.map(Number) : [] });
    assert.deepEqual([res.got, res.hand], [10, 90]);
  }
  assert.equal(seen.size, THEMES_B.length * LITERARY_B.length);
  assert.ok(isScope(ID, 'full') && isScope(ID, '3') && isScope(ID, 'languageB/press') && !isScope(ID, 'Α'));
});

test('our texts: marks add up, half the statements are true, and every quotation stands in the paragraph named', () => {
  for (const t of THEMES_B) {
    assert.equal(t.paras.length, 4, t.id);
    assert.deepEqual([sum(t.structure.points), sum(t.form.points)], [10, 15], t.id);
    assert.deepEqual([t.claims.length, t.claims.filter((c) => c[0]).length], [6, 3], t.id);
    for (const [, says, why] of t.claims) {
      const [, n, said] = /^§(\d): «([\s\S]+)»\.$/.exec(why)!;
      for (const part of said.split('…')) assert.ok(plain(t.paras[Number(n) - 1]).includes(plain(part)), `${t.id} ${why}`);
      assert.ok(!plain(t.paras.join(' ')).includes(plain(says)), `${t.id}: the statement is copied: ${says}`);
    }
    const all = plain(`${t.title} ${t.paras.join(' ')}`);
    for (const q of [...quoted(t.structure.ask), ...quoted(t.form.ask)]) assert.ok(all.includes(q), `${t.id} «${q}»`);
    assert.match(t.essay.ask, /350-400 λέξεων/);
  }
});

test('the literary texts: marks add up, and what the questions and the marking quote is in the text', () => {
  for (const l of LITERARY_B) {
    assert.equal(sum(l.language.points), 20, l.id);
    const all = plain(`${l.title} ${l.text}`);
    for (const q of [...quoted(l.language.ask), ...l.language.points.flatMap((p) => quoted(p[0])), ...quoted(l.signs), ...quoted(l.ask)]) {
      // Words a passage does not have, and says so.
      if (q === 'σκεφτηκε οτι') continue;
      assert.ok(all.includes(q), `${l.id} «${q}»`);
    }
    // A note gives words and facts, not a reading of the text.
    assert.doesNotMatch(l.note, /ειρων|συμβολ|θέμα|δείχνει/);
  }
});
