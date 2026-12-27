/** Beliefs that are not so, formulas put in wrongly, steps whose value the exercise fixes: found, and right lines like them left alone. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { checkSteps } from '../shared/math/steps';

/** Whole solutions written by an AI that had not seen the checker, and right ones that come close to each rule. */
const pages = JSON.parse(readFileSync(new URL('./fixtures/believed.json', import.meta.url), 'utf8')) as { right: string[]; wrong: Array<[number, string]> };
const first = (t: string) => checkSteps(t, 'el').first;

test('a right solution is never called wrong or doubted', () => {
  assert.ok(pages.right.length > 90);
  assert.deepEqual(pages.right.flatMap((t) => { const bad = checkSteps(t, 'el').lines.filter((l) => /^(?:wrong|care)$/.test(l.status)); return bad.length ? [[bad.map((l) => [l.line, l.say]), t]] : []; }), []);
});

test('the one mistake is found on its own line', () => {
  assert.ok(pages.wrong.length > 170);
  assert.deepEqual(pages.wrong.flatMap(([n, t]) => (first(t) === n ? [] : [[n, first(t), t]])), []);
});

test('every remark is said in both languages', () => {
  for (const [n, t] of pages.wrong.filter((_, i) => i % 6 === 0)) {
    const [el, en] = (['el', 'en'] as const).map((lang) => checkSteps(t, lang).lines.find((l) => l.line === n && l.status === 'wrong')?.say ?? '');
    assert.ok(el && en && el !== en, t);
    assert.doesNotMatch(en.replace(/\$[^$]*\$|«[^»]*»/g, ''), /[α-ωά-ώ]{3,}/u, en);
  }
});
