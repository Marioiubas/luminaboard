/** Right solutions stay unmarked however they are typed, and the mistakes beside them are still found. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { checkSteps } from '../shared/math/steps';

/** Whole solutions written by an AI that had not seen the checker. */
const pages = JSON.parse(readFileSync(new URL('./fixtures/calm.json', import.meta.url), 'utf8')) as { right: string[]; wrong: Array<[number, string]> };
const first = (...t: string[]) => checkSteps(t.join('\n'), 'el').first;
const clean = (...t: string[]) => checkSteps(t.join('\n'), 'el').lines.filter((l) => /^(?:wrong|care)$/.test(l.status)).map((l) => [l.line, l.say]);

for (let part = 0; part < 4; part++) test(`a right solution is never called wrong or doubted (${part + 1} of 4)`, () => {
  assert.deepEqual(pages.right.filter((_, i) => i % 4 === part).flatMap((t) => (clean(t).length ? [[clean(t), t]] : [])), []);
});

test('the one mistake is found on its own line', () => {
  assert.deepEqual(pages.wrong.flatMap(([n, t]) => (first(t) === n ? [] : [[n, first(t), t]])), []);
});

test('numbers, dashes and full stops around the lines change nothing', () => {
  const some = pages.right.filter((t, i) => i % 9 === 0 && t.split('\n').length > 3 && !/^\s*(?:\d|[-–•])/m.test(t.split('\n').slice(1).join('\n')));
  assert.ok(some.length > 20);
  const lined = (t: string, f: (z: string, k: number) => string) => t.split('\n').map((z, k) => (k ? f(z, k) : z)).join('\n');
  assert.deepEqual(some.filter((t) => first(lined(t, (z, k) => `${k}) ${z}`)) !== null), []);
  assert.deepEqual(some.filter((t) => first(lined(t, (z) => `- ${z}`)) !== null), []);
  assert.deepEqual(first('Λύστε την 2x + 6 = 10', '1) 2x = 10 − 6', '2) 2x = 16', '3) x = 8'), 3);
  assert.deepEqual(first('Λύστε την 3(x − 1) = 12', '- x − 1 = 4', '- x = 3'), 3);
  assert.deepEqual(first('Σώμα m = 2 kg με F = 10 N. Βρείτε την επιτάχυνση.', 'F = m·a.', 'a = 10/2.', 'a = 20 m/s².'), 4);
});

test('a line the student takes back is not marked, and what replaces it is checked', () => {
  const q = 'Λύστε την 2x + 6 = 10', f = 'Βρείτε την παράγωγο της f(x) = x³ − 3x + 2';
  assert.deepEqual(clean(q, '2x = 16 ... όχι, λάθος', '2x = 4', 'x = 2'), []);
  assert.equal(first(q, '2x = 16 ... όχι, λάθος', '2x = 6', 'x = 3'), 3);
  assert.equal(first(q, '2x = 16 ... όχι, λάθος', '2x = 4', 'x = 4'), 4);
  assert.deepEqual(clean(f, "f'(x) = 3x²", "Λάθος, ξέχασα το −3x. Το σωστό είναι f'(x) = 3x² − 3"), []);
  assert.equal(first(f, "f'(x) = 3x²", "Λάθος, ξέχασα το −3x. Το σωστό είναι f'(x) = 3x² + 3"), 3);
  // The lines come back as they were typed.
  assert.equal(checkSteps([q, '1) 2x = 4', '2) x = 2', '3) x = 2'].join('\n'), 'el').lines.at(-1)!.line, 4);
});

test('the inverse of f is not 1/f, and an equation with it is no statement of what it is', () => {
  const q = 'Έστω f(x) = x³ + x. Λύστε την f⁻¹(x) = x';
  assert.deepEqual(clean(q, 'f⁻¹(x) = x ⇔ x = f(x) ⇔ x = x³ + x ⇔ x³ = 0 ⇔ x = 0'), []);
  assert.equal(first('Έστω f(x) = 2x + 4. Βρείτε την αντίστροφη', 'f⁻¹(x) = 1/(2x + 4)'), 2);
});

test('e to the −x is defined everywhere', () => {
  const t = ['f(x) = x·e^(−x). Μονοτονία', "f'(x) = (1 − x)e^(−x)", "f'(x) > 0 για x < 1, f'(x) < 0 για x > 1", "f''(x) = (x − 2)e^(−x)", "f''(x) < 0 για x < 2, f''(x) > 0 για x > 2"];
  assert.deepEqual(clean(...t), []);
  assert.equal(first(t[0], t[1], "f'(x) > 0 για x > 1, f'(x) < 0 για x < 1"), 3);
});

test('without the exercise, nothing has to follow from a restriction or a remark', () => {
  assert.deepEqual(clean('Περιορισμός: x ≠ 3', '2x = (x − 3) + 6 ⇔ 2x = x + 3 ⇔ x = 3', 'Όμως x ≠ 3, άρα η εξίσωση είναι αδύνατη.'), []);
  assert.equal(first('Περιορισμός: x ≠ 3', '2x = x + 5', 'x = 4'), 3);
  assert.equal(first('x² − 4 = (x − 2)(x + 2)', 'x² − 9 = (x − 3)(x − 3)'), 2);
  assert.equal(first('Για το κύμα ισχύει υ=λf', 'λ=f/υ=680/340=2m'), 2);
});

test('a remark on the way does not start the work afresh', () => {
  assert.equal(first('2x + 3 = 9', 'μεταφέρω το 3', '2x = 12', 'x = 6'), 3);
  assert.equal(first('\\frac{x+1}{x-2} \\geq 2', 'Πρέπει x \\neq 2', 'x + 1 \\geq 2(x - 2)'), 3);
  assert.equal(first('Q = ΔU + W', 'ΔU = Q + W'), 2);
  assert.equal(first('q = (1000·4,2 + 800)·4 = 20000 J', 'δηλαδή q = 27,4 kJ'), 2);
});

test('a letter with a dash is a rate only where something changes with time', () => {
  assert.equal(first('Πόσες φορές μεγαλώνει το διάστημα φρεναρίσματος αν τριπλασιαστεί η αρχική ταχύτητα; Η μάζα είναι m και η τριβή T.', 'd = mυ²/(2T)', "Για υ' = 3υ: d' = m(3υ)²/(2T) = 9·mυ²/(2T)"), null);
  assert.equal(first("Σημείο Μ(x, y) με x=4, y=3, x'=1, y'=2 και θ η γωνία της ΟΜ με τον άξονα x'x", 'εφθ=y/x', "θ'/συν²θ=(y'x+yx')/x²"), 3);
});

test('letters that are not units, and signs that are in the letter', () => {
  const v = 'Σφαίρα 2 kg με 6 m/s συγκρούεται πλαστικά με σφαίρα 1 kg που έρχεται αντίθετα με 3 m/s. Βρείτε την κοινή ταχύτητα.';
  assert.equal(first(v, 'ΑΔΟ: 2·6 + 1·(−3) = (2+1)V → 9 = 3V → V = 3 m/s'), null);
  assert.equal(first('Αυτοκίνητο με 20 m/s φρενάρει και σταματά σε 5 s. Βρείτε α και s.', 'α = (0 − 20)/5 = −4 m/s²', 's = υ0·t + ½·α·t² = 20·5 − ½·4·5² = 50 m'), null);
  assert.equal(first('Αυτοκίνητο με υ0 = 20 m/s φρενάρει με επιβράδυνση α = 4 m/s² για t = 5 s. Βρείτε το s.', 's = υ0·t + ½·α·t² = 20·5 + ½·4·5² = 150 m'), 2);
  assert.equal(first('Κύμα με υ = 340 m/s και f = 680 Hz. Βρείτε το λ.', 'υ = λ·f', 'λ = f/υ = 680/340 = 2 m'), 3);
});

test('the rate of a reaction is that of a substance over its number in the equation', () => {
  const q = 'Για την 2A(g) + B(g) → 3Γ(g) η [A] πέφτει κατά 0,4 M σε 20 s. Ποια είναι η μέση ταχύτητα;';
  assert.equal(first(q, 'υ(A) = 0,4/20 = 0,02 M/s', 'υ = ½·υ(A) = 0,01 M/s'), null);
  assert.equal(first(q, 'υ(A) = 0,4/20 = 0,02 M/s', 'υ = 2·υ(A) = 0,04 M/s'), 3);
});

test('a check of plain numbers and one case of a family are not doubted', () => {
  const q = 'Λύστε |2x − 3| = |x + 6|', a = ['2x − 3 = x + 6 ή 2x − 3 = −(x + 6)', 'x = 9 ή x = −1'];
  assert.deepEqual(clean(q, ...a, 'Επαλήθευση: για x = 9 |15| = |15|, για x = −1 |−5| = |5| οκ'), []);
  assert.notDeepEqual(clean(q, ...a, 'Επαλήθευση: για x = 9 |15| = |14|'), []);
  const f = ['Λύστε την εφx = √3 στο [0, 2π]', 'x = κπ + π/3, κ ακέραιος', 'κ = 0: x = π/3'];
  assert.deepEqual(clean(...f, 'κ = 1: x = 4π/3'), []);
  assert.notDeepEqual(clean(...f, 'κ = 1: x = 5π/3'), []);
});
