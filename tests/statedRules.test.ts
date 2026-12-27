/** What a solution says in words, and how it turns the words of the exercise into equations, is checked against the exercise. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { checkSteps } from '../shared/math/steps';

/** Whole solutions written by an AI that had not seen the checker: right ones, and ones with a single mistake. */
const pages = JSON.parse(readFileSync(new URL('./fixtures/stated-rules.json', import.meta.url), 'utf8')) as { right: string[]; wrong: Array<[number, string]> };
const first = (t: string) => checkSteps(t, 'el').first;
const say = (t: string, lang: 'el' | 'en' = 'el') => checkSteps(t, lang).lines.find((l) => l.status === 'wrong')?.say ?? '';

test('a right solution is never called wrong or doubted', () => {
  assert.deepEqual(pages.right.flatMap((t) => { const c = checkSteps(t, 'el'); return c.first === null && !c.lines.some((l) => l.status === 'care') ? [] : [[c.first, t]]; }), []);
});

test('the one mistake is found on its own line', () => {
  assert.deepEqual(pages.wrong.flatMap(([n, t]) => (first(t) === n ? [] : [[n, first(t), t]])), []);
});

test('the words of the exercise become the right equation', () => {
  const field = 'Με 80 m συρματόπλεγμα θέλουμε να περιφράξουμε ορθογώνιο χωράφι δίπλα σε ευθύγραμμο ποτάμι, χωρίς φράχτη στην πλευρά του ποταμού. Να βρεθούν οι διαστάσεις με το μέγιστο εμβαδόν.\nΈστω x οι δύο πλευρές κάθετες στο ποτάμι και y η παράλληλη σε αυτό\n';
  assert.equal(first(`${field}Το συρματόπλεγμα δίνει 2x + 2y = 80, άρα y = 40 - x`), 3);
  assert.equal(first(`${field}Το συρματόπλεγμα δίνει 2x + y = 80, άρα y = 80 - 2x`), null);
  const left = 'Μια ποσότητα δίνεται από τον τύπο Q(t) = Q0·e^(-kt), t σε χρόνια. Στα 3 πρώτα χρόνια μειώθηκε κατά 20%. Να βρεθεί το k.\n';
  assert.equal(first(`${left}Q(3) = 0,2·Q0`), 2);
  assert.equal(first(`${left}Q(3) = 0,8·Q0`), null);
});

test('chances, vectors, triangles and samples are worked out from what is given', () => {
  const P = 'Έστω Α, Β ενδεχόμενα με P(A)=0,5, P(B)=0,4 και P(A∩B)=0,2. Να βρεθεί η P(A∪B).\n';
  assert.equal(first(`${P}P(A∪B)=P(A)+P(B)=0,9`), 2);
  assert.equal(first(`${P}P(A∪B)=0,5+0,4-0,2=0,7`), null);
  const T = 'Τρίγωνο ΑΒΓ με ΑΒ = 5, ΑΓ = 7, ΒΓ = 8. Να βρεθεί η γωνία Α.\n';
  assert.equal(first(`${T}συνΑ = (25 + 49 + 64)/(2·5·7)`), 2);
  assert.equal(first(`${T}συνΑ = (25 + 49 - 64)/(2·5·7) = 1/7`), null);
  const V = 'Δίνονται |α| = 2, |β| = 3 και α·β = -3√3. Να βρεθεί η γωνία θ των διανυσμάτων α, β.\nσυνθ = α·β/(|α||β|)\nσυνθ = -3√3/6 = -√3/2\n';
  assert.equal(first(`${V}άρα θ = 2π/3`), 4);
  assert.equal(first(`${V}άρα θ = 5π/6`), null);
});

test('one part of an exercise does not judge the next', () => {
  assert.equal(first('Δίνεται η f(x) = x^3 - x. α) Να βρεθεί το εμβαδόν με τον άξονα x\'x. β) Να βρεθεί το εμβαδόν με την ευθεία y = 3x.\nα) f(x) = 0 ⇔ x = -1, 0, 1\n$E=\\int_{-1}^0(x^3-x)dx+\\int_0^1(x-x^3)dx$\n$=\\frac14+\\frac14=\\frac12$\nβ) $f(x)-3x=x^3-4x=x(x-2)(x+2)$\nΗ f(x)-3x είναι περιττή, άρα $E=2\\int_0^2(4x-x^3)dx$\n$=2(8-4)=8$'), null);
});

test('the reason is given in both languages', () => {
  const t = 'Να βρεθεί το πλήθος των ριζών της x^3 - 3x + 1 = 0\nΈστω f(x) = x^3 - 3x + 1\nf(-1)·f(1) < 0, άρα η εξίσωση έχει ακριβώς μία ρίζα';
  assert.match(say(t), /κάθε/);
  assert.match(say(t, 'en'), /every/);
});

test('a final answer is put back in the exercise', () => {
  const f = 'Να βρεθεί η αντίστροφη της f(x) = 1 + √(x - 3).\n';
  assert.equal(first(`${f}Άρα f^(-1)(x) = (x - 1)^2 + 3 με πεδίο ορισμού το [3, +∞)`), 2);
  assert.equal(first(`${f}Άρα f^(-1)(x) = (x - 1)^2 + 3 με πεδίο ορισμού το [1, +∞)`), null);
  // Its values have no end at 0 and far away, though they grow slowly.
  assert.equal(first('Να βρεθεί η αντίστροφη της f(x) = ln(e^x - 1).\nΆρα f^(-1)(x) = ln(e^x + 1) με πεδίο ορισμού το ℝ'), null);
  const d = 'Να βρεθεί το πεδίο ορισμού της f(x) = √(5 - x)/ln(x - 1)\nΆρα Df = ';
  assert.equal(first(`${d}(1, 5]`), 2);
  assert.equal(first(`${d}(1, 2) ∪ (2, 5]`), null);
  const m = 'Να βρεθούν οι τιμές ξ του Θ.Μ.Τ. για την f(x) = x³ - x στο [0, 3]\n3ξ² - 1 = 8 ⇔ ξ² = 3\n';
  assert.equal(first(`${m}Οι ζητούμενες τιμές είναι ξ = √3 και ξ = -√3`), 3);
  assert.equal(first(`${m}ξ = √3 ή ξ = -√3, δεκτή μόνο η ξ = √3`), null);
});

test('least is not greatest, and a triangle is half of base times height', () => {
  const k = 'Το κόστος x κομματιών είναι K(x) = x² - 20x + 300 ευρώ, 0 <= x <= 40. Να μελετηθεί το κόστος.\nK\'(x) = 2x - 20\n';
  assert.equal(first(`${k}Άρα το μέγιστο κόστος είναι 200 €, για 10 κομμάτια`), 3);
  assert.equal(first(`${k}Άρα το ελάχιστο κόστος είναι 200 €, για 10 κομμάτια`), null);
  const t = 'Ισοσκελές τρίγωνο ΑΒΓ έχει ΑΒ = ΑΓ = 13 και ΒΓ = 10. Να βρεθεί το εμβαδόν του.\nΑΜ = √(13² - 5²) = 12\n';
  assert.equal(first(`${t}Ε = ΒΓ·ΑΜ = 10·12 = 120`), 3);
  assert.equal(first(`${t}Ε = ΒΓ·ΑΜ/2 = 10·12/2 = 60`), null);
});

test('true values do not save a theorem that does not apply', () => {
  const line = 'f(-1)·f(1) < 0, άρα από Bolzano υπάρχει ρίζα στο (-1, 1)';
  assert.equal(first(`f(x) = 1/x + x, x ≠ 0\n${line}`), 2);
  assert.equal(first(`f(x) = x^3 + x, συνεχής ως πολυωνυμική\n${line}`), null);
});

test('the roots of the discriminant are no new form of the expression', () => {
  const q = 'Να παραγοντοποιηθεί το 3x² - 7x - 6\nΔ = 49 + 72 = 121\n√Δ = 11\nx = (7 ± 11)/6\n';
  assert.equal(first(`${q}3x² - 7x - 6 = 3(x - 3)(x + 2/3)`), null);
  assert.equal(first(`${q}x1 = 18/6 = 3 και x2 = -4/6 = -3/2`), 5);
});

test('what the numbers of the exercise fix: lengths, areas of similar figures, slopes, s, the height', () => {
  const pages: Array<[string, string, string]> = [
    ['Αν |α|=3, |β|=5 και γωνία 120° να βρεθεί το |α+β|', '|α+β| = |α|+|β| = 8', '|α+β| = √(9+25-15) = √19'],
    ['Δύο όμοια τρίγωνα έχουν λόγο ομοιότητας 2/3 και το μεγάλο έχει εμβαδόν 45. Βρείτε το εμβαδόν του μικρού.', 'Ε1/Ε2 = 2/3', 'Ε1/Ε2 = 4/9'],
    ['Να βρεθεί η κάθετη στην y=2x+1 από το Α(4,3)\nλ1=2', 'λ1·λ2=-1 άρα λ2=1/2', 'λ1·λ2=-1 άρα λ2=-1/2'],
    ['Μία μεταβλητή Χ έχει x̄=10 και s=4. Αν y=3x+2 να βρεθεί η s_y', 's_y=3·4+2=14', 's_y=3·4=12'],
    ['Ορθογώνιο τρίγωνο ΑΒΓ με Α=90°, ύψος ΑΔ, ΒΔ=4 και ΔΓ=9. Υπολογίστε το ΑΔ', 'ΑΔ²=ΒΓ·ΒΔ=13·4=52', 'ΑΔ²=ΒΔ·ΔΓ=4·9=36, άρα ΑΔ=6'],
  ];
  for (const [q, bad, good] of pages) assert.deepEqual([first(`${q}\n${bad}`), first(`${q}\n${good}`)], [q.split('\n').length + 1, null], q);
});

test('two probabilities with no comma between them are two values', () => {
  const c = checkSteps('Αν P(A)=0,5 P(B)=0,4 και P(A∩B)=0,2 να βρεθεί η P(A∪B)\nP(A∪B)=0,5+0,4-0,2=0,7', 'el');
  assert.deepEqual([c.first, c.lines.map((l) => l.status)], [null, ['start', 'ok']]);
});

test('an answer that leaves a point out and then says it as an interval', () => {
  const q = 'Λύστε την ανίσωση (x+3)/(x-1) >= 2\nΠρέπει x ≠ 1. Πολλαπλασιάζω με (x-1)² > 0:\n(x-1)(5-x) >= 0\n';
  assert.equal(first(`${q}1 <= x <= 5 και x ≠ 1, άρα x ∈ (1, 5]`), null);
  assert.equal(first(`${q}άρα x ∈ [1, 5]`), 4);
});
