import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { checkSteps } from '../shared/math/steps';

/** Whole solutions with a parameter, right and wrong; each set was measured once before it was opened (docs/roadmap-lykeio.md, phase 49). */
interface Item { id: string; kind: 'right' | 'wrong'; line: number | null; note: string; text: string }
const ALL: Item[] = JSON.parse(readFileSync(new URL('./fixtures/parameter-solutions.json', import.meta.url), 'utf8'));
for (const part of [0, 1, 2, 3]) test(`parameters: no right solution of the ${ALL.length} is called wrong, half of the mistakes are found (${part + 1}/4)`, () => {
  const mine = ALL.filter((_, i) => i % 4 === part), read = mine.map((q) => ({ q, c: checkSteps(q.text) }));
  assert.deepEqual(read.filter(({ q, c }) => q.kind === 'right' && c.first !== null).map(({ q }) => q.id), []);
  const wrong = read.filter(({ q }) => q.kind === 'wrong'), found = wrong.filter(({ c }) => c.first !== null);
  assert.ok(found.length >= 0.5 * wrong.length, `${found.length} of ${wrong.length}`);
});
