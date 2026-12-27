/** Physics and chemistry: values the exercise fixes, units, moles and ions, and the habits of a class. Found, and right solutions left alone. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { checkSteps } from '../shared/math/steps';

/** Whole solutions written by an AI that had not seen the checker, and right ones that come close to each rule. */
const pages = JSON.parse(readFileSync(new URL('./fixtures/science.json', import.meta.url), 'utf8')) as { right: string[]; wrong: Array<[number, string]> };
const first = (t: string) => checkSteps(t, 'el').first;

test('a right solution is never called wrong or doubted', () => {
  assert.ok(pages.right.length > 180);
  assert.deepEqual(pages.right.flatMap((t) => { const bad = checkSteps(t, 'el').lines.filter((l) => /^(?:wrong|care)$/.test(l.status)); return bad.length ? [[bad.map((l) => [l.line, l.say]), t]] : []; }), []);
});

test('the one mistake is found on its own line', () => {
  assert.ok(pages.wrong.length > 150);
  assert.deepEqual(pages.wrong.flatMap(([n, t]) => (first(t) === n ? [] : [[n, first(t), t]])), []);
});

test('every remark is said in both languages', () => {
  for (const [n, t] of pages.wrong.filter((_, i) => i % 6 === 0)) {
    const [el, en] = (['el', 'en'] as const).map((lang) => checkSteps(t, lang).lines.find((l) => l.line === n && l.status === 'wrong')?.say ?? '');
    assert.ok(el && en && el !== en, t);
    assert.doesNotMatch(en.replace(/\$[^$]*\$|«[^»]*»/g, ''), /[α-ωά-ώ]{3,}/u, en);
  }
});
