import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { worded } from '../shared/math/evidence';
import { checkSteps } from '../shared/math/steps';

/** Whole solutions about quantities with a formula of their own: values at a moment, motion, tangents, greatest and least values. The sealed sets were scored once before they were opened (docs/roadmap-lykeio.md, phase 49). */
interface Item { id: string; topic: string; kind: 'right' | 'wrong'; line: number | null; note: string; text: string }
const ALL: Item[] = JSON.parse(readFileSync(new URL('./fixtures/moments.json', import.meta.url), 'utf8'));
const marks = (text: string) => { const c = checkSteps(text); return { ...c, all: [...new Set(c.lines.map((l) => l.line))].map((n) => c.lines.find((l) => l.line === n)!.status) }; };
const wrong = (text: string) => { const c = checkSteps(text), l = c.lines.find((q) => q.status === 'wrong'); return [c.first, l?.say ?? '']; };

for (const part of [0, 1, 2]) test(`moments: no right solution of the ${ALL.length} is called wrong, most mistakes are found (${part + 1}/3)`, () => {
  const read = ALL.filter((_, i) => i % 3 === part).map((q) => ({ q, c: checkSteps(q.text) }));
  assert.deepEqual(read.filter(({ q, c }) => q.kind === 'right' && c.first !== null).map(({ q }) => q.id), []);
  const bad = read.filter(({ q }) => q.kind === 'wrong'), found = bad.filter(({ q, c }) => c.first === q.line);
  assert.ok(found.length >= 0.75 * bad.length, `${found.length} of ${bad.length}`);
});

test('a value at a moment is worked out from the formula above', () => {
  assert.deepEqual(marks("E(x) = x(20 - x), 0 < x < 20\nE'(x) = 20 - 2x\nE'(3) = 20 - 6 = 14").all, ['start', 'ok', 'ok']);
  assert.deepEqual(wrong("E(x) = x(20 - x), 0 < x < 20\nE'(x) = 20 - 2x\nE'(3) = 20 - 3 = 17")[0], 3);
});

test('the rate asked for is the derivative, at the moment that was found', () => {
  const [line, say] = wrong("Ο όγκος είναι V(t) = t² + 4t. Με ποιο ρυθμό αυξάνεται όταν ο όγκος είναι 21;\nt² + 4t = 21 ⇔ t = 3 (t > 0)\nV'(t) = 2t + 4\nV'(21) = 46");
  assert.ok(line === 4 && /όχι η στιγμή/.test(say), say);
});

test('motion: velocity, stops, turning points and the whole distance', () => {
  const s = 'Κινητό έχει θέση x(t) = t³ - 6t² + 9t. Να βρείτε το ολικό διάστημα από t = 0 έως t = 4.\n';
  assert.equal(marks(`${s}υ(t) = 3t² - 12t + 9\nυ(t) = 0 ⇔ t = 1 ή t = 3\nx(0) = 0, x(1) = 4, x(3) = 0, x(4) = 4\nS = 4 + 4 + 4 = 12`).first, null);
  assert.equal(wrong(`${s}υ(t) = 3t² - 12t + 9\nυ(t) = 0 ⇔ t = 1 ή t = 3\nS = |x(4) - x(0)| = 4`)[0], 4);
  assert.match(wrong('Κινητό έχει θέση x(t) = t³ - 6t² + 15t.\nυ(t) = 3t² - 12t + 15, α(t) = 6t - 12\nΣταματά όταν α(t) = 0 ⇔ t = 2')[1], /επιτάχυνση/);
  assert.match(wrong("Μπάλα από μπαλκόνι: το ύψος της από το έδαφος είναι h(t) = 25 + 20t - 5t²\nυ(t) = h'(t) = 20 - 10t\nΣτο έδαφος φτάνει όταν υ(t) = 0 ⇔ t = 2")[1], /ύψος/);
});

test('tangents: the slope is the derivative, and perpendicular is not parallel', () => {
  const q = 'Βρείτε το σημείο της f(x) = x² - 3x όπου η εφαπτομένη είναι κάθετη στην ευθεία y = 2x + 1.\n';
  assert.equal(wrong(`${q}Η εφαπτομένη έχει συντελεστή διεύθυνσης 1/2\nf'(x) = 2x - 3`)[0], 2);
  assert.equal(marks(`${q}Η εφαπτομένη έχει συντελεστή διεύθυνσης -1/2\nf'(x) = 2x - 3\n2x - 3 = -1/2 ⇔ x = 5/4`).first, null);
  assert.equal(wrong("Να βρείτε πού η εφαπτομένη της f(x) = x² - 4x + 3 είναι παράλληλη στον x'x.\nΠρέπει f(x₀) = 0, αφού είναι παράλληλη στον x'x")[0], 2);
});

test('the greatest value is looked for in the domain, its ends too', () => {
  const q = 'Κέρδος K(x) = x³ - 6x² + 9x + 2, 0 ≤ x ≤ 5. Να βρείτε το μέγιστο κέρδος.\nK\'(x) = 3x² - 12x + 9\nK\'(x) = 0 ⇔ x = 1 ή x = 3\n';
  assert.equal(wrong(`${q}Άρα μέγιστο κέρδος K(1) = 6`)[0], 4);
  assert.equal(marks(`${q}Το μέγιστο είναι σε κάποιο από αυτά: K(1) = 6, K(5) = 22\nΜέγιστο K(5) = 22`).first, null);
});

test('one unit to another: multiplied where it should be divided', () => {
  for (const t of ['72 km/h = 72·3,6 = 259,2 m/s', '15 λεπτά = 0,15 h', '3 L/min = 3/60 = 0,05 L/h', '1 m³ = 100 L']) assert.equal(checkSteps(t).first, 1, t);
  for (const t of ['72 km/h = 20 m/s', '15 λεπτά = 1/4 h', '3 L/min = 180 L/h', '1.000 L = 1 m³', '50 km/h ≈ 13,9 m/s', '100 cm² = 0,01 m²', 'x = 3 m, y = 4 m', 'υ = 20 m/s = 72 km/h']) assert.equal(checkSteps(t).first, null, t);
});

test('a double root in factors is a root', () => {
  assert.equal(checkSteps("y' = -2/x³\ny = -2x + 3\n2x³ - 3x² + 1 = 0\n(x - 1)(2x² - x - 1) = 0").first, null);
});

test('what unseen pages were wrongly called mistakes for', () => {
  const right = (t: string) => assert.equal(checkSteps(t).first, null, t);
  // A comparison at the end of a chain, a root outside the domain, two parts on one line.
  right("f(x) = x³ + x² + 2x\nf'(x) = 3x² + 2x + 2\nΔ = 4 - 24 = -20 < 0, άρα f'(x) > 0");
  right("Φ(x) = 2x + 1800/x\nΦ'(x) = 2 - 1800/x² , Φ' = 0 ⇔ x² = 900 ⇔ x = 30 (x > 0, το -30 απορρίπτεται)");
  right('Η ταχύτητα είναι υ(t) = 30(1 - e^(-0,2t)) m/s. α) Ποια είναι η αρχική επιτάχυνση; β) Πότε είναι 3;\nα(t) = υ\'(t) = 30·0,2e^(-0,2t) = 6e^(-0,2t)\nα) α(0) = 6 m/s²');
  // The unit belongs to V', not to the moment before it.
  assert.notEqual(marks("V = (t + 2)³\nV' = 3(t + 2)²\nt = 1: V' = 3·9 = 27 cm³/s").all[2], 'care');
});

test('one value of an angle is asked about; of any other unknown it is a lost solution', () => {
  assert.deepEqual(marks('εφω = 1\nω = π/4').all, ['start', 'care']);
  assert.deepEqual(marks('ημx = 1/2\nx = π/6').all, ['start', 'wrong']);
  assert.deepEqual(marks('ημθ = 1/2\nθ = π/3').all, ['start', 'wrong']);
});

test('an exercise told in words is known as one', () => {
  assert.equal(worded(checkSteps('Ένα χωνί έχει σχήμα κώνου με ύψος 10 cm και ακτίνα 5 cm και ρίχνουμε μέσα νερό με σταθερό ρυθμό.\nr = 2h\nr\' = 2h\'')), true);
  assert.equal(worded(checkSteps('Να λυθεί η εξίσωση x² - 5x + 6 = 0\nx = 2 ή x = 3')), false);
});
