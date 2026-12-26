import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { checkSteps } from '../shared/math/steps';

/** Whole solutions on linked rates of change; the sealed sets were measured once before they were opened (docs/roadmap-lykeio.md, phase 49). */
interface Item { id: string; kind: 'right' | 'wrong'; line: number | null; note: string; text: string }
const ALL: Item[] = JSON.parse(readFileSync(new URL('./fixtures/linked-rates.json', import.meta.url), 'utf8'));
const marks = (text: string) => { const c = checkSteps(text); return { ...c, all: [...new Set(c.lines.map((l) => l.line))].map((n) => c.lines.find((l) => l.line === n)!.status) }; };

for (const part of [0, 1]) test(`linked rates: no right solution of the ${ALL.length} is called wrong, most mistakes are found (${part + 1}/2)`, () => {
  const mine = ALL.filter((_, i) => i % 2 === part), read = mine.map((q) => ({ q, c: checkSteps(q.text) }));
  assert.deepEqual(read.filter(({ q, c }) => q.kind === 'right' && c.first !== null).map(({ q }) => q.id), []);
  const wrong = read.filter(({ q }) => q.kind === 'wrong'), found = wrong.filter(({ q, c }) => c.first === q.line);
  assert.ok(found.length >= 0.85 * wrong.length, `${found.length} of ${wrong.length}`);
});

test('the ladder: every line follows from the relation and its derivative', () => {
  const c = marks("x²(t) + y²(t) = 25\n2x(t)x'(t) + 2y(t)y'(t) = 0\nx(t₀) = 3, x'(t₀) = 2\ny(t₀) = 4\n12 + 8y'(t₀) = 0\ny'(t₀) = -3/2");
  assert.deepEqual([c.first, c.end, ...c.all], [null, 'done', 'start', 'ok', 'start', 'ok', 'ok', 'ok']);
});

test("a forgotten x'(t) and a value put in too early are named", () => {
  const lost = checkSteps("E(t) = x²(t)\nE'(t) = 2x(t)\nx'(t) = 3");
  assert.ok(lost.first === 2 && /x'\(t\)/.test(lost.lines.find((l) => l.line === 2)?.slip ?? ''), JSON.stringify(lost.lines));
  const early = checkSteps("E(t) = x²(t)\nx'(t) = 5\nE(t₀) = 6² = 36\nE'(t₀) = (36)' = 0");
  assert.ok(early.first === 4 && /Πρώτα παραγωγίζουμε/.test(early.lines.find((l) => l.line === 4)?.say ?? ''), JSON.stringify(early.lines));
});

test('a rate the words call falling is wrong or asked about, and so is the volume of a named solid', () => {
  const rest = "\nE(t) = πr²(t)\nE'(t) = 2πr(t)r'(t)\nr(t₀) = 5";
  assert.equal(marks(`Η ακτίνα r(t) ενός κύκλου μειώνεται με ρυθμό 2 cm/s\nr'(t) = 2${rest}`).all[1], 'wrong');
  // The words do not say which letter it is.
  assert.equal(marks(`Ένας κύκλος μικραίνει: η ακτίνα του μειώνεται με ρυθμό 2 cm/s\nr'(t) = 2${rest}`).all[1], 'care');
  assert.equal(marks(`Η ακτίνα r(t) ενός κύκλου μειώνεται με ρυθμό 2 cm/s\nr'(t) = -2${rest}`).all[1], 'ok');
  // The same number for something that grows, and a verb that belongs to something else.
  assert.equal(marks("Το μήκος x(t) μειώνεται με ρυθμό 2 cm/s και το πλάτος y(t) αυξάνεται με ρυθμό 2 cm/s\nE(t) = x(t)y(t)\nx'(t) = -2, y'(t) = 2\nE'(t) = x'(t)y(t) + x(t)y'(t)").all[2], 'ok');
  assert.equal(marks("Πόσο γρήγορα κατεβαίνει η κορυφή όταν η βάση απομακρύνεται με 2 m/s;\nx²(t) + y²(t) = 25\nx'(t) = 2\n2x(t)x'(t) + 2y(t)y'(t) = 0").all[2], 'start');
  assert.equal(marks("Κώνος με ύψος h(t) και ακτίνα r(t)\nV(t) = πr²(t)h(t)\nV'(t) = 2πr(t)r'(t)h(t) + πr²(t)h'(t)").all[1], 'care');
});

test('a prime that means «after» is not a rate', () => {
  for (const t of ["2·6 = 2υ₁' + 4υ₂'\n6 = υ₁' + 2υ₂'", "PV = P'V'\n2·3 = P'·6\nP' = 1", "P(A) = 0,3 και P(B) = 0,4\nP(A') = 1 - 0,3 = 0,7\nP(B') = 1 - 0,4 = 0,6", "mυ = mυ' + MV'\n1·6 = υ' + 2V'\n6 = υ' + V'·2\nV' = 4\nυ' = -2"])
    assert.equal(checkSteps(t).first, null, t);
});
