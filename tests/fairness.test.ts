import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkSteps } from '../shared/math/steps';

/** Three hundred whole solutions of the Λύκειο, each hundred scored once before it was opened (see docs/tutor.md). */
const { right, wrong } = JSON.parse(readFileSync(new URL('./fixtures/three-rounds.json', import.meta.url), 'utf8')) as { right: string[]; wrong: Array<[number, string]> };
const first = (t: string) => checkSteps(t, 'el').first;
const say = (t: string, lang: 'el' | 'en' = 'el') => checkSteps(t, lang).lines.find((l) => l.status === 'wrong')?.say ?? '';

test('no right solution of the three rounds is called wrong', () => {
  assert.deepEqual(right.flatMap((t) => { const n = first(t); return n === null ? [] : [[n, t]]; }), []);
});
test('the mistakes that were found stay found, on their own line', () => {
  assert.deepEqual(wrong.flatMap(([n, t]) => (first(t) === n ? [] : [[n, first(t), t]])), []);
});

test('the same solution typed another way gets the same verdict', () => {
  const plain = ['Να λυθεί η εξίσωση x² − 5x + 6 = 0', 'Δ = 25 − 24 = 1', 'x = (5 ± 1)/2', 'x = 3 ή x = 2'];
  const ways: Record<string, (l: string[]) => string[]> = {
    dashes: (l) => [l[0], ...l.slice(1).map((s) => `- ${s}`)], dots: (l) => [l[0], ...l.slice(1).map((s) => `• ${s}`)],
    accents: (l) => l.map((s) => s.normalize('NFD').replace(/\u0301/g, '').normalize('NFC')), powers: (l) => l.map((s) => s.replace(/²/g, '^2')), alone: (l) => l.slice(1), tight: (l) => l.map((s) => s.replace(/ ?([=+−±]) ?/g, '$1')),
  };
  for (const [name, f] of Object.entries(ways)) assert.equal(first(f(plain).join('\n')), null, name);
  const slip = [...plain.slice(0, 3), 'x = 3 ή x = −2'];
  for (const name of ['dashes', 'dots', 'accents', 'powers', 'tight']) assert.equal(first(ways[name](slip).join('\n')), 4, name);
});

test('a point where the curve only touches zero is a solution too', () => {
  for (const [t, n] of [
    ['x³ − 3x² + 4 ≤ 0\nx ≤ −1', 2], ['x³ − 3x² + 4 ≤ 0\nx ≤ −1 ή x = 2', null], ['x³ − 3x + 2 ≤ 0\nx ≤ −2', 2], ['x³ − 3x + 2 < 0\nx < −2', null], ['x³ − 3x + 2 ≥ 0\nx ≥ −2', null],
  ] as Array<[string, number | null]>) assert.equal(first(t), n, t);
});

test('an arrow made of two keys, and 3e − 1 written close together', () => {
  for (const t of ['x^2-2x-3=0\nΔ=4+12=16, x=(2±4)/2 -> x=3 η x=-1', '√(2x+3)=x\n2x+3=x^2 -> x^2-2x-3=0\nx=3 η x=-1\nτο -1 απορριπτεται', '∫_0^1 (2x+1)e^x dx\n=[(2x+1)e^x]_0^1-∫_0^1 2e^x dx\n=3e-1-2(e-1)\n=e+1', 'lim_{x->0} ημ5x/x\n= 5 lim_{x->0} ημ5x/(5x)\n= 5']) assert.equal(first(t), null, t);
  assert.equal(first('x^2-2x-3=0\nx=(2±4)/2 -> x=3 η x=1'), 2);
});

/** A habit that gives a wrong answer with every sum right, its line, and the same solution done well. */
const HABITS: Array<[string, number, RegExp, string]> = [
  ['Να βρείτε το πλήθος των όρων της αριθμητικής προόδου 54, 60, …, 198.\nα₁ = 54, ω = 6 και α_ν = 198\nΤο πλήθος των όρων είναι ν = (198 − 54)/6 = 24', 3, /Λείπει ένας όρος/, 'Να βρείτε το πλήθος των όρων της αριθμητικής προόδου 54, 60, …, 198.\nα₁ = 54, ω = 6 και α_ν = 198\nΤο πλήθος των όρων είναι ν = (198 − 54)/6 + 1 = 25'],
  ['Να μελετηθεί ως προς τη μονοτονία η f(x) = 1/x\nf\'(x) = −1/x² < 0\nΗ f είναι γνησίως φθίνουσα στο (−∞, 0) ∪ (0, +∞)', 3, /ένωσή/, 'Να μελετηθεί ως προς τη μονοτονία η f(x) = 1/x\nf\'(x) = −1/x² < 0\nΗ f είναι γνησίως φθίνουσα στο (−∞, 0) και στο (0, +∞)'],
  ['Να βρεθούν τα σημεία καμπής της f(x) = x⁴\nf\'\'(x) = 12x²\nf\'\'(x) = 0 ⇔ x = 0\nΣημείο καμπής το (0, 0)', 4, /δεν αρκεί/, 'Να βρεθούν τα σημεία καμπής της f(x) = x³\nf\'\'(x) = 6x\nf\'\'(x) = 0 ⇔ x = 0\nΣημείο καμπής το (0, 0)'],
  ['Να υπολογιστεί το ∫₀² x·e^(x²) dx\nΘέτω u = x², du = 2x dx\n= (1/2)∫₀² e^u du', 3, /άκρα|ίση/, 'Να υπολογιστεί το ∫₀² x·e^(x²) dx\nΘέτω u = x², du = 2x dx\n= (1/2)∫₀⁴ e^u du'],
  ['Να βρεθεί το lim_{x→0} (ημ4x + 3x)/x\nημ4x/x → 1\nάρα το όριο είναι 1 + 3 = 4', 2, /το ίδιο/, 'Να βρεθεί το lim_{x→0} (ημ4x + 3x)/x\nημ4x/x → 4\nάρα το όριο είναι 4 + 3 = 7'],
  ['Να βρείτε το α ώστε το P(x) = 4x³ + αx² − 2x + 1 να έχει παράγοντα το 2x + 1\nΠρέπει P(1/2) = 0', 2, /μηδενίζει/, 'Να βρείτε το α ώστε το P(x) = 4x³ + αx² − 2x + 1 να έχει παράγοντα το 2x + 1\nΠρέπει P(−1/2) = 0'],
  ['Να βρεθεί αν υπάρχει το lim_{x→2} (x + 1)/(x − 2)\n3/0 με 3 > 0, άρα το όριο είναι +∞', 2, /δεν υπάρχει/, 'Να βρεθεί αν υπάρχει το lim_{x→2} (x + 1)/(x − 2)²\n3/0 με θετικό παρονομαστή, άρα το όριο είναι +∞'],
];
test('habits that give a wrong answer with every sum right', () => {
  for (const [bad, line, why, good] of HABITS) {
    assert.equal(first(bad), line, bad);
    assert.match(say(bad), why, bad);
    assert.ok(say(bad, 'en') && !/\p{Script=Greek}{3,}/u.test(say(bad, 'en')), bad);
    assert.equal(first(good), null, good);
  }
});
