/** The laws of physics and chemistry, and what the numbers of such an exercise fix, held against each line of a solution. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { outcome, unfinished } from '../shared/math/evidence';
import { checkSteps } from '../shared/math/steps';

/** Whole solutions written by an AI that had not seen the checker: right ones, and ones with a single mistake. */
const pages = JSON.parse(readFileSync(new URL('./fixtures/science-rules.json', import.meta.url), 'utf8')) as { right: string[]; wrong: Array<[number, string]> };
const first = (...t: string[]) => checkSteps(t.join('\n'), 'el').first;
const clean = (...t: string[]) => checkSteps(t.join('\n'), 'el').lines.filter((l) => /^(?:wrong|care)$/.test(l.status)).map((l) => [l.line, l.say]);

for (let part = 0; part < 4; part++) test(`a right solution is never called wrong or doubted (${part + 1} of 4)`, () => {
  assert.deepEqual(pages.right.filter((_, i) => i % 4 === part).flatMap((t) => (clean(t).length ? [[clean(t), t]] : [])), []);
});

test('the one mistake is found on its own line', () => {
  assert.deepEqual(pages.wrong.flatMap(([n, t]) => (first(t) === n ? [] : [[n, first(t), t]])), []);
});

test('the beginning of a right solution is not marked either', () => {
  assert.deepEqual(clean('Να λυθεί η εξίσωση 2^x = 8', '2^x = 2^3'), []);
  assert.deepEqual(clean('Να λυθεί η ανίσωση log(x-1) < 1', 'Πρέπει x - 1 > 0, δηλαδή x > 1'), []);
  assert.deepEqual(clean('Να λυθεί η εξίσωση x² - 3x = 10', 'x² - 3x = 10', 'x² - 3x - 10 = 0'), []);
});

test('a law is held against its letters', () => {
  const m = 'Σώμα μάζας 2 kg έχει ταχύτητα 3 m/s. Να βρεθεί η κινητική του ενέργεια.';
  assert.equal(first(m, 'K = mυ² = 18 J'), 2);
  assert.deepEqual(clean(m, 'K = ½mυ² = 9 J'), []);
  assert.deepEqual(clean(m, 'υ² = 9', 'K = ½·2·9 = 9 J'), []);
  // DA² is D times A², and after the law the same energy may be written with A₀.
  assert.deepEqual(clean('Σε φθίνουσα ταλάντωση A = A0/8. Τι μέρος της αρχικής ενέργειας μένει;', 'E = ½DA² = ½D·A0²/64', 'E/E0 = 1/64'), []);
});

test('a square root that was forgotten', () => {
  const q = 'Σώμα 2 kg πέφτει από ύψος 5 m. Να βρείτε την ταχύτητα στο έδαφος. g=10';
  assert.equal(first(q, 'υ² = 2gh = 100', 'υ = 100 m/s'), 3);
  assert.deepEqual(clean(q, 'υ² = 2gh = 100', 'υ = 10 m/s'), []);
  assert.deepEqual(clean('Να βρεθεί η ακτίνα του κύκλου x² + y² = 1', 'ρ² = 1', 'ρ = 1'), []);
});

test('a negative value keeps its sign when it is put in', () => {
  const q = 'Ιδανικό αέριο απορροφά Q = 500 J και W = -200 J. Να βρείτε τη ΔU.';
  assert.equal(first(q, 'ΔU = Q - W = 500 - 200 = 300 J'), 2);
  assert.deepEqual(clean(q, 'ΔU = Q - W = 500 - (-200) = 700 J'), []);
  // A deceleration given as −4 and used as 4 with a minus is right.
  assert.deepEqual(clean('Σώμα με αρχική ταχύτητα υ0 = 20 m/s, α = -4 m/s², t = 2 s. Ταχύτητα;', 'υ = υ0 - αt = 20 - 8 = 12 m/s'), []);
  // One of two candidate values is not a value yet.
  assert.deepEqual(clean('Για ποια τιμή του λ το Q(x) = (λ²-4)x³ + (λ²-2λ)x + λ - 2 είναι το μηδενικό πολυώνυμο;', 'λ² - 4 = 0 ⇔ λ = 2 ή λ = -2', 'λ² - 2λ = 0 ⇔ λ = 0 ή λ = 2', 'λ - 2 = 0 ⇔ λ = 2'), []);
});

test('water that evaporates makes a solution stronger', () => {
  const q = 'Από 400 mL διαλύματος NaCl 0,3 M εξατμίζονται 100 mL νερού. Ποια η νέα συγκέντρωση;';
  assert.deepEqual(clean(q, 'V2 = 400 - 100 = 300 mL', 'C2 = 0,3·400/300 = 0,4 M'), []);
  assert.equal(first('Σε 100 mL διαλύματος KOH 0,8 M προσθέτουμε 300 mL νερού. Να υπολογίσετε τη νέα συγκέντρωση.', '0,8·100 = C2·300'), 2);
});

test('a mistake is found where it is first written, in letters or in numbers', () => {
  for (const [q, bad, good] of [
    ['Αέριο σταθερού όγκου, 2 atm στους 27°C. Πίεση στους 127°C;', '2/27 = p2/127', '2/300 = p2/400'],
    ['Οριζόντιος σωλήνας A1 = 20 cm², A2 = 5 cm², υ1 = 2 m/s. Βρείτε υ2.', 'υ2 = υ1·A2/A1 = 0,5 m/s', 'υ2 = υ1·A1/A2 = 8 m/s'],
    ['Ομογενής ράβδος 6 m, βάρους 200 N, στηρίζεται με άρθρωση στο ένα άκρο και νήμα στο άλλο. Τάση;', 'T·6 = 200·6', 'T·6 = 200·3'],
    ['Σώμα 4 kg δέχεται F = 30 N και τριβή 10 N για 5 m. Να βρεθεί το συνολικό έργο.', 'WF + WT = 30·5 + 10·5 = 200 J', 'WF + WT = 30·5 - 10·5 = 100 J'],
    ['Κύλινδρος (I=½MR²) αφήνεται από ύψος 1,8 m και κυλίεται χωρίς ολίσθηση. Να βρεθεί η ταχύτητα στη βάση. g=10 m/s²', 'Mgh = ½Mυ²', 'Mgh = ½Mυ² + ½Iω²'],
    ['Πόσο νερό πρέπει να προσθέσουμε σε 100 mL διαλύματος NaCl 1 M για να γίνει 0,2 M;', 'Προσθέτουμε 500 mL νερό', 'Προσθέτουμε 400 mL νερό'],
    ['Διάλυμα NH3 0,1 M με Kb = 10⁻⁵. Να βρεθεί το pH.', '[OH⁻] = 10⁻³ M και pH = 3', '[OH⁻] = 10⁻³ M και pH = 11'],
    ['Αντιδρούν 3 mol H2 με 2 mol O2. Πόσα mol νερού παράγονται από την 2H2 + O2 → 2H2O;', 'Το O2 είναι το ελλειμματικό', 'Το H2 είναι το ελλειμματικό'],
  ]) assert.deepEqual([first(q, bad), clean(q, good)], [2, []], q);
});

test('a number of the second question is not the total of the first', () => {
  const q = 'Ένα θέατρο έχει 20 σειρές. Η πρώτη έχει 18 θέσεις και κάθε επόμενη 4 περισσότερες, σε αριθμητική πρόοδο. Πόσες θέσεις έχει συνολικά και ποια σειρά έχει 62 θέσεις;';
  assert.deepEqual([clean(q, 'α_ν = 62\n18 + (ν-1)*4 = 62'), clean(q, 'αν = 62\n18 + (ν-1)*4 = 62')], [[], []]);
});

test('what holds for numbers is not ticked for vectors, nor what holds for positive numbers for all', () => {
  const ticked = (q: string, line: string) => checkSteps(`${q}\n${line}`, 'el').lines.some((l) => l.line === 2 && l.status === 'ok');
  const arrows = 'Διανύσματα με |α|=1, |β|=2', real = 'Δίνονται πραγματικοί x, y με x+y = 3';
  for (const line of ['|α-2β|²=|α|²-4|α||β|+4|β|²', '(α·β)²=α²·β²', '|α·β|=|α|·|β|', '(α·β)·γ=α·(β·γ)', '(α+β)³=α³+3α²β+3αβ²+β³']) assert.equal(ticked(arrows, line), false, line);
  for (const line of ['|x||y|=xy', '√(x²y²)=xy', '|x-y|²=|x|²-2|x||y|+|y|²', 'x|y|=y|x|']) assert.equal(ticked(real, line), false, line);
  assert.equal(ticked('Για μιγαδικούς z, w', '|z-w|²=z²-2zw+w²'), false);
  assert.ok(ticked(arrows, '(α-2β)·(α+β)=α²-αβ-2β²'));
});

test('Bolzano turned round is found with the value written out too', () => {
  const line = 'f(1)*f(5) = 4 > 0, άρα η f δεν έχει ρίζα στο (1,5)';
  assert.equal(first('Πόσες ρίζες έχει η f(x) = x^2 - 6x + 7 στο (1, 5);', line), 2);
  assert.equal(first('Πόσες ρίζες έχει η f(x) = x^2 + 3 στο (1, 5);', 'f(1)*f(5) = 112 > 0, άρα η f δεν έχει ρίζα στο (1,5)'), null);
});

test('what the reader of photographs writes in LaTeX is read the same', () => {
  const q = 'Διάλυμα HCl. Να βρεθεί το pH αν [H3O+] = 10^-3 M.';
  assert.deepEqual(clean(q, '[H_3O^+] = 10^{-3}\\ M \\Rightarrow pH = 3'), []);
  // The logarithm of a concentration is no concentration.
  assert.deepEqual(clean('[H3O+] = 10^-2 M', 'pH = -log[H3O+] = 2'), []);
});

test('1/e is not 1', () => {
  const q = ['Να βρείτε το ελάχιστο της f(x) = x·lnx', "f'(x) = lnx + 1"];
  assert.deepEqual(clean(...q, "f'(x) = 0 => x = 1/e"), []);
  // Where ln x is not defined the sign has nothing to say.
  assert.deepEqual(clean(...q, "f'(x) = 0 => x = 1/e", "Για x<1/e είναι f'<0 και για x>1/e f'>0, άρα ελάχιστο"), []);
  assert.notDeepEqual(clean(...q, "f'(x) = 0 => x = 1"), []);
});

test('a prime in physics is another value and not a rate', () => {
  assert.deepEqual(clean('Φωτόνιο με λ = 2 pm σκεδάζεται κατά 90°. Να βρεθεί το λ\' αν h/mc = 2,4 pm.', "λ' - λ = 2,4(1 - συν90°) = 2,4 pm", "λ' = 2 + 2,4 = 4,4 pm"), []);
});

test('chances found with numbers alone from the union', () => {
  assert.deepEqual(clean('Για τα ενδεχόμενα Α, Β ισχύει P(A)=0,5, P(B)=0,4, P(A∪B)=0,7. Να βρεθεί η P(A∩B).', 'P(A∪B) = P(A) + P(B) - P(A∩B)', 'P(A∩B) = 0,5 + 0,4 - 0,7 = 0,2'), []);
});

test('a right solution whose end cannot be recognised is not called unfinished', () => {
  const law = checkSteps('Σώμα μάζας 2 kg έχει ταχύτητα 3 m/s. Να βρεθεί η κινητική του ενέργεια.\nK = ½mυ² = 9 J', 'el');
  assert.equal(unfinished(law), false);
  assert.notEqual(outcome(law).is, 'going');
  const begun = checkSteps('2x + 3 = 11\n2x = 8', 'el');
  assert.equal(unfinished(begun), true);
  assert.equal(outcome(begun).is, 'going');
});

test('the reason is given in both languages', () => {
  const say = (lang: 'el' | 'en') => checkSteps('Σώμα 2 kg πέφτει από ύψος 5 m. Να βρείτε την ταχύτητα στο έδαφος. g=10\nυ² = 2gh = 100\nυ = 100 m/s', lang).lines.find((l) => l.status === 'wrong')?.say ?? '';
  assert.match(say('el'), /ρίζα/);
  assert.match(say('en'), /square root/);
});
