/** A textbook rule remembered wrongly, with right sums after it, is found on its own line; the same rule used well is left alone. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { checkSteps } from '../shared/math/steps';

const { right, wrong } = JSON.parse(readFileSync(new URL('./fixtures/quoted-rules.json', import.meta.url), 'utf8')) as { right: string[]; wrong: Array<[number, string]> };
/** Almost four hundred solutions written by an AI that had not seen the checker, some of them with one rule misused. */
const pages = JSON.parse(readFileSync(new URL('./fixtures/rule-slips.json', import.meta.url), 'utf8')) as { right: string[]; wrong: Array<[number, string]> };
const say = (t: string, lang: 'el' | 'en' = 'el') => checkSteps(t, lang).lines.find((l) => l.status === 'wrong')?.say ?? '';

test('a rule used well is never called wrong', () => {
  assert.deepEqual(right.flatMap((t) => { const c = checkSteps(t, 'el'); return c.first === null ? [] : [[c.first, t]]; }), []);
});

test('a rule remembered wrongly is found where it is written', () => {
  assert.deepEqual(wrong.flatMap(([n, t]) => { const c = checkSteps(t, 'el'); return c.first === n || c.lines.some((l) => l.line === n && l.status === 'care') ? [] : [[n, c.first, t]]; }), []);
});

test('the student is told which rule, in their language', () => {
  const nth = 'Αριθμητική πρόοδος με α₁ = 7 και ω = -2. Να βρεθεί ο 15ος όρος\nα₁₅ = 7 + 15·(-2)\nα₁₅ = -23';
  assert.match(say(nth), /ν − 1 φορές/);
  assert.match(say(nth, 'en'), /n − 1 times/);
  assert.match(say('Δίνεται η παραβολή x² = 8y. Να βρείτε εστία και διευθετούσα.\nΕ(2,0)\nδιευθετούσα: x = -2'), /x\^2=2py/);
  assert.match(say('Να βρείτε το υπόλοιπο της διαίρεσης του P(x) = x³ - 2x + 5 με το x + 1\nυπόλοιπο = P(1) = 4'), /μηδενίζει/);
  assert.match(say('Να λυθεί η εξίσωση συνx = 1/2\nx = 2κπ + π/3 ή x = 2κπ + 2π/3'), /2κπ±θ/);
});

test('what follows from the first mistake is not a second one', () => {
  const c = checkSteps('Να βρείτε το άθροισμα 5 + 9 + 13 + ... + 41\nα₁ = 5, ω = 4\nν = (41-5)/4 = 9\nS₉ = 9/2(5+41) = 207', 'el');
  assert.equal(c.first, 3);
  assert.equal(c.lines.filter((l) => l.status === 'wrong').length, 1);
});

test('two hundred whole solutions: no right one is called wrong, and the misused rule is found on its line', () => {
  assert.deepEqual(pages.right.flatMap((t) => { const c = checkSteps(t, 'el'); return c.first === null ? [] : [[c.first, t]]; }), []);
  assert.deepEqual(pages.wrong.flatMap(([n, t]) => { const c = checkSteps(t, 'el'); return c.first === n ? [] : [[n, c.first, t]]; }), []);
});

test('the sign is asked for before an inequality is multiplied, and only then', () => {
  assert.match(say('Να λυθεί η ανίσωση 3/(x-1) > 1\nΠολλαπλασιάζω με x-1 και έχω 3 > x-1\nx < 4'), /πρόσημό/);
  assert.equal(say('Να λυθεί η ανίσωση 3/(x-1) > 1\nΑν x > 1, πολλαπλασιάζω με x-1 > 0: 3 > x-1, άρα 1 < x < 4\nΑν x < 1 είναι 3 < x-1, αδύνατο'), '');
  assert.equal(say('Να λυθεί η ανίσωση -2x > 6\nx < -3'), '');
});
