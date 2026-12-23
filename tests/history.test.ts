/** Ιστορία Προσανατολισμού: whole papers in the official form, and questions that have one answer. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { examPaperOf } from '../shared/curriculum/index';
import { HISTORY_ORDER, examPlace } from '../shared/exam/places';
import { HISTORY_TF, TOPICS, sourcesOf, split } from '../server/exam/history';
import { SOURCES } from '../server/exam/historySources';
import { examSections, makePaper, makeWork, markPaper } from '../server/exam/paper';

const ID = 'C-2069';
const refs = (at: string | string[]) => [at].flat();

test('the 19 lines of the decision, in its order, each with questions', () => {
  assert.equal(TOPICS.length, 19);
  assert.deepEqual(TOPICS.map((t) => `history/${t.slug}`), HISTORY_ORDER);
  assert.deepEqual(examSections(ID).map((s) => s.ref), HISTORY_ORDER);
  for (const t of TOPICS) {
    assert.ok(t.tf.length >= 5 && t.open.length, t.slug);
    assert.ok(t.tf.some((x) => x[0]) && t.tf.some((x) => !x[0]), `${t.slug}: both right and wrong statements`);
    assert.ok(examPlace(ID, `history/${t.slug}`));
  }
  assert.equal(examPlace(ID, 'history/constructor'), null);
});

test('a paper has the official form, and its parts do not repeat each other', () => {
  const form = examPaperOf(ID)!.parts.map((p) => p.marks);
  const kinds = new Set<string>();
  for (let seed = 1; seed <= 400; seed++) {
    const p = makePaper(ID, seed)!;
    assert.deepEqual(p.view.questions.map((q) => q.marks), form, `paper ${seed}`);
    const [a, b, c, d] = p.view.questions;
    assert.deepEqual([a, b, c, d].map((q) => q.items.map((i) => i.marks)), [[15, 10], [15, 10], [13, 12], [13, 12]]);
    kinds.add(a.items[1].kind);
    const [one, two] = sourcesOf(seed);
    assert.ok(!one.at.some((x) => two.at.includes(x)), `paper ${seed}: ${one.id}, ${two.id}`);
    const asked = [...c.items, ...d.items].flatMap((i) => refs(i.at));
    assert.ok(b.items.every((i) => !asked.includes(refs(i.at)[0])), `paper ${seed}: Β asks what Γ or Δ asks`);
    assert.notDeepEqual(b.items[0].at, b.items[1].at);
    for (const i of p.view.questions.flatMap((q) => q.items)) {
      if (i.kind === 'written') assert.ok(i.typed, 'it can be typed');
      const key = p.keys[i.id].key;
      if (key.k === 'written') { assert.equal(key.criteria.reduce((s, x) => s + x.marks, 0), i.marks, i.ask); assert.ok(key.criteria.every((x) => x.marks >= 1)); }
      if (i.kind === 'match') { assert.equal(new Set(i.right).size, i.right!.length, i.ask); assert.equal(i.right!.length, i.left!.length + 1); }
    }
  }
  assert.deepEqual([...kinds].sort(), ['match', 'truth']);
});

test('every source comes up, with where it is from', () => {
  const seen = new Set<string>();
  for (let n = 1; n <= SOURCES.length; n++) sourcesOf(n).forEach((s) => seen.add(s.id));
  assert.equal(seen.size, SOURCES.length);
  for (const s of SOURCES) {
    assert.ok(!!s.text !== !!s.table, s.id);
    assert.ok((s.text ?? s.table)!.source.length > 15, s.id);
    if (s.table) assert.ok(s.table.rows.every((r) => r.length === s.table!.rows[0].length) && new Set(s.table.rows[0]).size === s.table.rows[0].length, s.id);
    for (const at of s.at) assert.ok(TOPICS.some((t) => t.slug === at), at);
    for (const [ask, own, known] of s.asks) { assert.ok(/^να /.test(ask) && !/[.;]$/.test(ask), ask); assert.ok(own.length && known.length, s.id); }
  }
});

test('terms, dates and pairs have one right answer', () => {
  for (const t of TOPICS) {
    for (const [term, points] of t.terms) assert.ok(points.length >= 2 && points.length <= 5, term);
    for (const [ask, points] of t.open) assert.ok(points.length >= 3 && points.length <= 6, ask);
    assert.equal(new Set(t.dates.map((d) => d[1])).size, t.dates.length, `${t.slug}: two events in one year`);
    for (const [event, year] of t.dates) assert.ok(year >= 1770 && year <= 1940 && !event.includes(String(year)), event);
    for (const [ask, pairs, extra] of t.pairs ?? []) assert.equal(new Set([...pairs.map((p) => p[1]), extra]).size, pairs.length + 1, ask);
  }
  assert.equal(new Set(HISTORY_TF.map((s) => s.text)).size, HISTORY_TF.length, 'no statement twice');
  assert.deepEqual(split(5, ['α', 'β', 'γ']).map((x) => x[1]), [2, 2, 1]);
});

test('the app marks the closed question and leaves the rest to a person', () => {
  const p = makePaper(ID, 5)!;
  const key = p.keys['Α2'].key;
  const right = key.k === 'truth' ? key.right.map(Number) : key.k === 'match' ? key.right : [];
  const r = markPaper(p, { Α2: right, Β1: 'Μια απάντηση.' });
  assert.deepEqual([r.got, r.hand, r.max], [10, 90, 100]);
  assert.equal(r.marks.find((m) => m.id === 'Β1')!.state, 'hand');
});

test('every line gives work for a group at each level that the app can mark', () => {
  for (const ref of HISTORY_ORDER) for (const level of ['base', 'middle', 'hard'] as const) {
    const w = makeWork(ID, 3, ref, level);
    assert.ok(w && w.view.questions.length && w.view.questions.every((q) => q.items.every((i) => i.kind !== 'written')), `${ref} ${level}`);
  }
});
