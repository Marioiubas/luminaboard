/** Marks per section come from the marks that count: they add up to the mark of the paper, whoever gave it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addScores, sectionScores, totals } from '../shared/exam/scores';
import type { ExamAnswer, ExamAnswers, ExamQuestion, ItemMark } from '../shared/exam/types';
import { EXAM_BANKS, examParts, examSections, makePaper, markPaper } from '../server/exam/paper';

const item = (at: string | string[], marks: number): ExamQuestion[] => [{ id: 'Α', marks, items: [{ id: 'Α1', marks, at, ask: '', kind: 'truth' }] }];
const mark = (m: Partial<ItemMark>): ItemMark[] => [{ id: 'Α1', max: 8, got: 0, state: 'part', answer: '', ...m }];

test('a changed mark reaches every section of the question', () => {
  const q = item(['a', 'b', 'c', 'd'], 8);
  const all = mark({ got: 8, state: 'right', lines: [true, true, true, true] });
  assert.deepEqual(sectionScores(q, all).map((s) => s.got), [2, 2, 2, 2]);
  assert.deepEqual(sectionScores(q, all, { Α1: 6 }).map((s) => s.got), [1.5, 1.5, 1.5, 1.5]);
  // Lowered: from what was earned. Raised: to what was not.
  const half = mark({ got: 4, lines: [true, true, false, false] });
  const by = (hand: number) => Object.fromEntries(sectionScores(q, half, { Α1: hand }).map((s) => [s.at, s.got]));
  assert.deepEqual(by(2), { a: 1, b: 1, c: 0, d: 0 });
  assert.deepEqual(by(6), { a: 2, b: 2, c: 1, d: 1 });
  assert.deepEqual(by(0), { a: 0, b: 0, c: 0, d: 0 });
  assert.deepEqual(by(8), { a: 2, b: 2, c: 2, d: 2 });
});

test('a section says when its marks are an estimate', () => {
  const q = item(['a', 'b'], 8), counted = mark({ got: 4, lines: [true, false] });
  const guess = (m: ItemMark[], hand?: number, at: ExamQuestion[] = q) => sectionScores(at, m, hand === undefined ? {} : { Α1: hand }).map((s) => s.estimated);
  assert.deepEqual(guess(counted), [undefined, undefined], 'counted line by line');
  assert.deepEqual(guess(counted, 4), [undefined, undefined], 'the teacher agrees with the count');
  assert.deepEqual(guess(counted, 3), [true, true]);
  assert.deepEqual(guess(counted, 0), [undefined, undefined], 'nothing is nothing in each');
  assert.deepEqual(guess(counted, 8), [undefined, undefined], 'and all is all');
  assert.deepEqual(guess(counted, 3, item(['a', 'a'], 8)), [undefined], 'one section takes the whole mark');
  assert.deepEqual(guess(mark({ state: 'hand' }), 5), [true, true]);
  // Over many sheets one estimate is enough for the sum to be one.
  assert.deepEqual(addScores([sectionScores(q, counted), sectionScores(q, counted, { Α1: 3 })]).map((s) => s.estimated), [true, true]);
});

test('half marks for wrong accents count in the section too', () => {
  const m = mark({ got: 6, lines: [true, false], accents: [false, true] });
  assert.deepEqual(sectionScores(item(['a', 'b'], 8), m), [{ at: 'b', got: 2, max: 4 }, { at: 'a', got: 4, max: 4 }]);
});

test('what a person marks: left out until marked, then shared', () => {
  const q = item(['a', 'b'], 8), m = mark({ state: 'hand' });
  assert.deepEqual(sectionScores(q, m), []);
  assert.deepEqual(totals(m), { got: 0, max: 8, open: 8 });
  assert.deepEqual(sectionScores(q, m, { Α1: 5 }).map((s) => s.got), [2.5, 2.5]);
});

test('on papers of every subject the sections add up to the total, with and without marks a person gave', () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const int = (n: number) => Math.floor(rnd() * n);
  let shared = 0, changed = 0;
  for (const id of Object.keys(EXAM_BANKS)) {
    const scopes = [...examParts(id), ...examSections(id).filter((_, i) => i % 6 === 0).map((s) => s.ref)];
    for (const scope of scopes) for (const n of [3, 41]) {
      const p = makePaper(id, n, scope);
      if (!p) continue;
      const answers: ExamAnswers = {};
      const items = p.view.questions.flatMap((q) => q.items);
      for (const i of items) {
        const k = p.keys[i.id].key;
        let v: ExamAnswer | undefined;
        if (k.k === 'truth') v = k.right.map((x) => (int(3) ? Number(x) : 1 - Number(x)));
        else if (k.k === 'match') v = k.right.map((x) => (int(3) ? x : null));
        else if (k.k === 'choice') v = int(4);
        else if (k.k === 'words') v = k.want.map((w) => (int(3) ? (int(2) ? w[0] : w[0].normalize('NFD').replace(/\p{M}/gu, '')) : 'χ')).join('\n');
        if (v !== undefined && int(8)) answers[i.id] = v;
      }
      const { marks } = markPaper(p, answers);
      const hand: Record<string, number> = {};
      for (const m of marks) if (int(2)) hand[m.id] = int(4 * m.max + 1) / 4;
      for (const h of [{}, hand]) {
        const t = totals(marks, h), s = sectionScores(p.view.questions, marks, h);
        // Each section is rounded to the cent of a mark.
        const near = (a: number, b: number) => Math.abs(a - b) <= 0.006 * (s.length + 1);
        assert.ok(near(s.reduce((a, x) => a + x.got, 0), t.got), `${id} ${scope} ${n}: ${JSON.stringify(s)} is not ${t.got}`);
        assert.ok(near(s.reduce((a, x) => a + x.max, 0), t.max - t.open), `${id} ${scope} ${n}: out of ${t.max - t.open}`);
        assert.ok(s.every((x) => x.got >= 0 && x.got <= x.max + 0.01));
      }
      shared += items.filter((i) => Array.isArray(i.at)).length;
      changed += items.filter((i) => Array.isArray(i.at) && i.id in hand).length;
    }
  }
  assert.ok(shared > 100 && changed > 40, `${shared} shared, ${changed} changed`);
});
