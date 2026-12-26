import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hand } from '../shared/math/hand';
import { checkSteps } from '../shared/math/steps';

/** Three more sets of whole solutions, each scored once before it was opened (see docs/tutor.md). */
const { right, cautious, wrong } = JSON.parse(readFileSync(new URL('./fixtures/cautions.json', import.meta.url), 'utf8')) as { right: string[]; cautious: string[]; wrong: Array<[number, string]> };
const first = (t: string) => checkSteps(t, 'el').first;
const look = (t: string) => { const c = checkSteps(t, 'el'); return { first: c.first, cares: c.lines.filter((l) => l.status === 'care').length }; };

test('a right solution gets no red mark and no yellow one', () => {
  assert.deepEqual(right.flatMap((t) => { const l = look(t); return l.first === null && !l.cares ? [] : [[l, t]]; }), []);
});
test('a condition of a theorem that is not mentioned is still asked for, without calling the solution wrong', () => {
  for (const t of cautious) { const l = look(t); assert.equal(l.first, null, t); assert.ok(l.cares, t); }
});
test('the mistakes that were found stay found, on their own line', () => {
  assert.deepEqual(wrong.flatMap(([n, t]) => (first(t) === n ? [] : [[n, first(t), t]])), []);
});

test('what one solution holds does not change the verdict of the next', () => {
  // The page and the server keep running: after this one, a wrong limit in the next was not seen any more.
  const before = right.find((t) => t.startsWith('f(x)=ημ(ax)/x για x<0'))!, next = wrong.find(([, t]) => t.includes('[2 + x·ημ(1/x)]'))!;
  checkSteps(before, 'el'); assert.equal(first(next[1]), next[0]);
});

test('ways of writing by hand are read as what they mean', () => {
  for (const [t, n] of [
    ['Να λυθεί η εξίσωση x² − 5x + 6 = 0\nD = 25 − 24 = 1\nx1 = 3 x2 = 2', null], ['Να λυθεί η εξίσωση x² − 5x + 6 = 0\nD = 25 − 24 = 1\nx1 = 3 x2 = −2', 3],
    ['Να λυθεί η εξίσωση (1/3)²ˣ⁻¹ = 1/27\n(1/3)²ˣ⁻¹ = (1/3)³\n2x − 1 = 3\nx = 2', null], ['Να λυθεί η εξίσωση x² − 9 = 0\nx = ±3', null],
  ] as Array<[string, number | null]>) assert.equal(first(t), n, t);
});
test('rules that are easy to overlook', () => {
  for (const [t, n] of [
    ['Να λυθεί η εξίσωση ημ2x = 1\n2x = 2κπ + π/2, κ∈ℤ\nx = 2κπ + π/4, κ∈ℤ', 3], ['Να λυθεί η εξίσωση ημ2x = 1\n2x = 2κπ + π/2, κ∈ℤ\nx = κπ + π/4, κ∈ℤ', null],
    ['Να λυθεί η εξίσωση ln x² = 4\n2ln x = 4\nln x = 2\nx = e²', 2], ['Να λυθεί η ανίσωση 7 − x ≥ 0\nx ≥ 7', 2], ['Να λυθεί η ανίσωση 7 − x ≥ 0\nx ≤ 7', null],
    ['Δίνονται |α| = 3, |β| = 4 και α·β = 6. Να βρεθεί το |α+β|\n|α+β|² = |α|² + |β|²\n|α+β|² = 9 + 16 = 25\n|α+β| = 5', 2],
  ] as Array<[string, number | null]>) assert.equal(first(t), n, t);
});

/** Patterns that try every way to match can take minutes on a repeated phrase, and the page would stand still. */
test('awkward text is read in a moment, line for line', () => {
  const bits = ['Θέλουμε ', 'να ', 'λύσεις είναι ', '1 , 2 ', '\\frac{a}{b}\\', '(((', 'x∈A ', '- ', 'αφού x<5 είναι |', '          ', 'διαιρούμε με ', 'ολοκλήρωμα από '];
  for (const a of bits) for (const b of bits) {
    const t = `να λυθεί x^2=1\n${(a + b).repeat(20)}\nx=1`, from = performance.now(), out = hand(t);
    assert.equal(out.split('\n').length, 3, a + b); assert.ok(performance.now() - from < 1000, a + b);
  }
  const from = performance.now(); checkSteps(`να λυθεί x^2=1\n${'Θέλουμε να λύσεις είναι 1 , 2 '.repeat(12)}\nx=1`); assert.ok(performance.now() - from < 10_000);
});
