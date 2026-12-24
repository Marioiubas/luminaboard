/** Ιστορία in the exams inside the school: the official form, its rule about sections, and questions that have one answer. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { examPaperOf } from '../shared/curriculum/index';
import { HISTORY_A_ORDER, HISTORY_B_ORDER, HISTORY_C_ORDER, examPlace, placeLine, placeWithin } from '../shared/exam/places';
import type { SourceTask } from '../server/exam/historySources';
import type { Topic } from '../server/exam/historyKit';
import { examSections, makePaper, makeWork, markPaper } from '../server/exam/paper';
import { HISTORY_A_TF, TOPICS_A, planOfHistoryA } from '../server/exam/school/historyA';
import { SOURCES_A } from '../server/exam/school/historyASources';
import { HISTORY_B_TF, TOPICS_B, planOfHistoryB } from '../server/exam/school/historyB';
import { SOURCES_B } from '../server/exam/school/historyBSources';
import { HISTORY_C_TF, TOPICS_C, planOfHistoryC } from '../server/exam/school/historyC';
import { SOURCES_C } from '../server/exam/school/historyCSources';

interface Subject { id: string; name: string; prefix: string; lines: number; order: string[]; topics: Topic[]; sources: SourceTask[]; tf: typeof HISTORY_A_TF; planOf: typeof planOfHistoryA; years: [number, number] }
const ALL: Subject[] = [
  { id: 'A-2024', name: 'Ιστορία Α΄', prefix: 'historyA', lines: 19, order: HISTORY_A_ORDER, topics: TOPICS_A, sources: SOURCES_A, tf: HISTORY_A_TF, planOf: planOfHistoryA, years: [-3200, 1952] },
  { id: 'B-2044', name: 'Ιστορία Β΄', prefix: 'historyB', lines: 35, order: HISTORY_B_ORDER, topics: TOPICS_B, sources: SOURCES_B, tf: HISTORY_B_TF, planOf: planOfHistoryB, years: [613, 1823] },
  { id: 'C-2068', name: 'Ιστορία Γενικής Γ΄', prefix: 'historyC', lines: 32, order: HISTORY_C_ORDER, topics: TOPICS_C, sources: SOURCES_C, tf: HISTORY_C_TF, planOf: planOfHistoryC, years: [1669, 1992] },
];
const refs = (at: string | string[]) => [at].flat();
const words = (s: string) => s.split(/\s+/).length;

for (const s of ALL) {
  test(`${s.name}: every line of the decision, in its order, each with questions`, () => {
    assert.equal(s.topics.length, s.lines);
    assert.deepEqual(s.topics.map((t) => `${s.prefix}/${t.slug}`), s.order);
    assert.deepEqual(examSections(s.id).map((x) => x.ref), s.order);
    assert.equal(new Set(s.order.map((ref) => `${placeWithin(s.id, ref) ?? ''} ${placeLine(s.id, ref)}`)).size, s.lines, 'no two places on one line');
    for (const t of s.topics) {
      assert.ok(t.terms.length && t.tf.length >= 5 && t.open.length >= 2, t.slug);
      assert.ok(t.tf.some((x) => x[0]) && t.tf.some((x) => !x[0]), `${t.slug}: both right and wrong statements`);
    }
    assert.equal(examPlace(s.id, `${s.prefix}/constructor`), null);
  });

  test(`${s.name}: a paper has the official form, with 2 and 4 on other sections than the terms and 3`, () => {
    const kinds = new Set<string>();
    assert.deepEqual(examPaperOf(s.id)!.parts.map((p) => p.marks), [25, 25, 25, 25]);
    for (let seed = 1; seed <= 400; seed++) {
      const p = makePaper(s.id, seed)!;
      const [one, two, three, four] = p.view.questions;
      const at = `paper ${seed}`;
      assert.deepEqual([one, two, three, four].map((q) => q.items.map((i) => i.marks)), [[10, 15], [13, 12], [13, 12], [13, 12]], at);
      kinds.add(one.items[0].kind);
      const places = (q: typeof one) => q.items.flatMap((i) => refs(i.at));
      const terms = refs(one.items[1].at), plan = s.planOf(seed);
      assert.equal(new Set(terms).size, 3, at);
      assert.deepEqual(terms, plan.terms.map((t) => `${s.prefix}/${t.slug}`), at);
      const first = [...terms, ...places(three)];
      for (const q of [two, four]) assert.ok(places(q).every((x) => !first.includes(x)), `${at}: 2 or 4 on a section of 1β or 3`);
      assert.ok(places(two).every((x) => !places(four).includes(x)), at);
      assert.equal(new Set(places(two)).size, 2, at);
      for (const i of p.view.questions.flatMap((q) => q.items)) {
        if (i.kind === 'written') assert.ok(i.typed, 'it can be typed');
        const key = p.keys[i.id].key;
        if (key.k === 'written') { assert.equal(key.criteria.reduce((a, x) => a + x.marks, 0), i.marks, i.ask); assert.ok(key.criteria.every((x) => x.marks >= 1)); }
        if (i.kind === 'match') { assert.equal(new Set(i.right).size, i.right!.length, i.ask); assert.deepEqual([i.left!.length, i.right!.length], [5, 6]); }
      }
    }
    assert.deepEqual([...kinds].sort(), ['match', 'truth']);
  });

  test(`${s.name}: every source comes up, long enough and with where it is from`, () => {
    const seen = new Set<string>();
    for (let n = 1; n <= s.sources.length; n++) { const p = s.planOf(n); seen.add(p.three.id); seen.add(p.four.id); }
    assert.equal(seen.size, s.sources.length);
    for (const x of s.sources) {
      assert.ok(!!x.text !== !!x.table, x.id);
      if (x.text) assert.ok(words(x.text.text) >= 55 && words(x.text.text) <= 190, `${x.id}: ${words(x.text.text)} words`);
      if (x.table) assert.ok(x.table.rows.every((r) => r.length === x.table!.rows[0].length) && new Set(x.table.rows[0]).size === x.table.rows[0].length, x.id);
      for (const at of x.at) assert.ok(s.topics.some((t) => t.slug === at), at);
      for (const [ask, own, known] of x.asks) { assert.ok(/^να /.test(ask) && !/[.;]$/.test(ask), ask); assert.ok(own.length && known.length, x.id); assert.ok(own.length + known.length <= 12); }
    }
  });

  test(`${s.name}: terms, dates and pairs have one right answer`, () => {
    for (const t of s.topics) {
      for (const [term, points] of t.terms) assert.ok(points.length >= 2 && points.length <= 5, term);
      for (const [ask, points] of t.open) { assert.ok(points.length >= 3 && points.length <= 6, ask); assert.ok(/[.;]$/.test(ask), ask); }
      assert.equal(new Set(t.dates.map((d) => d[1])).size, t.dates.length, `${t.slug}: two events in one year`);
      for (const [event, year] of t.dates) assert.ok(year >= s.years[0] && year <= s.years[1] && !event.includes(String(Math.abs(year))), event);
      for (const [ask, pairs, extra] of t.pairs ?? []) {
        assert.equal(new Set([...pairs.map((p) => p[1]), extra]).size, pairs.length + 1, ask);
        assert.equal(new Set(pairs.map((p) => p[0])).size, pairs.length, ask);
      }
    }
    for (const list of [s.topics.flatMap((t) => t.terms.map((x) => x[0])), s.topics.flatMap((t) => t.open.map((x) => x[0])), s.tf.map((x) => x.text)]) assert.equal(new Set(list).size, list.length, 'nothing twice');
    const share = s.tf.filter((x) => x.right).length / s.tf.length;
    assert.ok(share > 0.4 && share < 0.6, `right statements: ${share.toFixed(2)}`);
  });

  test(`${s.name}: the app marks the closed question and leaves the rest to a person`, () => {
    const p = makePaper(s.id, 5)!;
    const [closed, term] = p.view.questions[0].items;
    const key = p.keys[closed.id].key;
    const right = key.k === 'truth' ? key.right.map(Number) : key.k === 'match' ? key.right : [];
    const r = markPaper(p, { [closed.id]: right, [term.id]: 'Μια απάντηση.' });
    assert.deepEqual([r.got, r.hand, r.max], [10, 90, 100]);
  });

  test(`${s.name}: every line gives work for a group at each level that the app can mark`, () => {
    for (const ref of s.order) for (const level of ['base', 'middle', 'hard'] as const) {
      const w = makeWork(s.id, 3, ref, level);
      assert.ok(w && w.view.questions.length && w.view.questions.every((q) => q.items.every((i) => i.kind !== 'written')), `${ref} ${level}`);
    }
  });
}
