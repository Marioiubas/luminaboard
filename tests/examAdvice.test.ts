import test from 'node:test';
import assert from 'node:assert/strict';
import { adviceFrom } from '../shared/exam/advice';

const paper = (at: number, ...s: Array<[string, number, number]>) => ({ subjectId: 'C-1', at, sections: s.map(([ref, got, max]) => ({ at: ref, got, max })) });

test('advice names the papers it comes from, most marks lost first', () => {
  const a = adviceFrom([paper(1, ['a', 2, 10], ['b', 0, 4]), paper(2, ['a', 4, 10], ['c', 9, 10])]);
  assert.deepEqual(a.map((x) => [x.ref, x.got, x.max, x.thin]), [['a', 6, 20, false], ['b', 0, 4, true]]);
  assert.deepEqual(a[0].from.map((f) => f.at), [2, 1]);
});
test('a weakness that was mended goes away', () => {
  assert.equal(adviceFrom([paper(1, ['a', 0, 10]), paper(2, ['a', 9, 10])]).length, 0);
  // One lucky small question does not mend it.
  assert.equal(adviceFrom([paper(1, ['a', 0, 10]), paper(2, ['a', 2, 2])]).length, 1);
  // Only the last four papers about a section count.
  assert.equal(adviceFrom([paper(1, ['a', 0, 40]), ...[2, 3, 4, 5].map((n) => paper(n, ['a', 4, 5]))]).length, 0);
});
