import assert from 'node:assert/strict';
import test from 'node:test';
import { dateAnswer, easter, todayAthens } from '../server/ai/exactDates';
import { setJsonAIForTests } from '../server/ai/providerRunner';
import { instantAction } from '../server/ai/voiceCommandEngine';
import { solveSteps } from '../server/ai/voiceToolEngines';
import { runWithAIContext } from '../server/aiContext';
import { latexToUnicode } from '../shared/latexUnicode';
import type { RoomState, VoiceAction } from '../shared/types';
import { foldGreek } from '../server/ai/voiceRulesEl';

const lang = (s: string) => (/[α-ωά-ώ]/i.test(s) ? 'el' : 'en');
const room = (language: string) => ({ code: 'ABC', language, pages: [{ id: 'p', elements: [] }], currentPageId: 'p', students: [], artifacts: [], questions: [], pinnedWidgets: [] }) as unknown as RoomState;
const said = (s: string) => instantAction(s, room(lang(s))).action;
const text = (a: VoiceAction | null) => a?.reply ?? (a?.latex ? latexToUnicode(a.latex) : a?.text ?? '');
const all = (cases: ReadonlyArray<readonly [string, string]>) => { for (const [s, want] of cases) assert.ok(text(said(s)).endsWith(want), `${s}: ${text(said(s))}`); };

test('decimals, fractions and percentages turn into one another exactly', () => all([
  ['το 0,75 σε κλάσμα', '= 3/4'], ['what is 0.121212... as a fraction', '= 4/33'], ['0,3 περιοδικό σε κλάσμα', '= 1/3'], ['το 0,1666... σε κλάσμα', '= 1/6'], ['κάνε το 3/8 δεκαδικό', '= 0,375'],
  ['2/3 as a decimal', '≈ 0.6667'], ['το 3/4 σε ποσοστό', '= 75%'], ['12,5% σε δεκαδικό', '= 0,125'], ['απλοποίησε το 18/24', '= 3/4'], ['18/24 in simplest form', '= 3/4'],
]));

test('percentages of things: what share, a discount, a rise', () => all([
  ['τι ποσοστό είναι το 18 από το 24', '= 75%'], ['7 out of 30 as a percentage', '≈ 23.33%'], ['80 ευρώ με έκπτωση 20%', '= 64 €'], ['what is 20% off 80 euros', '= 64 €'], ['πόσο κάνει 80 ευρώ με ΦΠΑ 24%', '= 99,2 €'], ['decrease 200 by 15 percent', '= 170'],
]));

test('fractions are worked out as fractions, a division upside down and not from left to right', () => all([
  ['πόσο κάνει 1/3 + 1/4', '= 4/12 + 3/12 = 7/12'], ['2/3 δια 4/5', '= 5/6'], ['what is 2/3 divided by 4/5', '= 5/6'], ['what is 2/3 times 3/5', '= 2/5'], ['πόσο κάνει 5/6 - 1/2 + 1/3', '= 2/3'],
]));

test('a rounded result is «≈», an exact one «=»', () => all([['πόσο κάνει 10 δια 3', '10/3 ≈ 3,33333'], ['πόσο κάνει 10 δια 4', '10/4 = 2,5'], ['ρίζα του 2', '√2 ≈ 1,41421'], ['ρίζα του 9', '= 3'], ['γράψε πόσο κάνει 10 δια 3', '≈ 3,33333']]));

test('comparing, putting in order, dividing with a remainder', () => all([
  ['ποιο είναι μεγαλύτερο το 3/4 ή το 5/7', '3/4 = 21/28 > 20/28 = 5/7'], ['ποιο είναι μεγαλύτερο το 0,45 ή το 0,5', '0,45 < 0,5'], ['order these from largest to smallest: 2/3, 3/4, 0.7', '3/4 > 0.7 > 2/3'],
  ['βάλε σε αύξουσα σειρά τους αριθμούς 3, -1, 1/2, 0,7', '< 3'], ['υπόλοιπο της διαίρεσης 145 δια 12', '145 = 12·12 + 1'],
]));

test('angles: exact values, degrees and radians, and no value where there is none', () => {
  all([['πόσο είναι το ημίτονο των 30 μοιρών', '= 1/2'], ['what is cos 120', '= -1/2'], ['πόσο κάνει εφ 225', '= 1'], ['συν π/3', '= 1/2'], ['πόσες μοίρες είναι π/3', '= 60°'], ['how many degrees is 3π/4', '= 135°']]);
  assert.match(text(said('tan 90 degrees')), /not defined/); assert.equal(said('συν 30'), null);
});

test('«…, γράψ᾽ το στον πίνακα» is written, not spoken, and never guessed', () => {
  for (const s of ["πόσο κάνει 12 επί 15, γράψ' το στον πίνακα", 'what is 12 times 15, and write it on the board', 'γράψε στον πίνακα πόσο κάνει 1/3 + 1/4', 'λύσε την x^2-5x+6=0 και γράψε το στον πίνακα']) assert.equal(said(s)?.kind, 'write_formula', s);
  for (const s of ["ποια είναι η πρωτεύουσα της Γαλλίας, γράψ' το στον πίνακα", 'γράψε την απόδειξη αναλυτικά', 'γράψε Σωστό ή Λάθος με πέντε ερωτήσεις']) assert.equal(said(s), null, s);
  assert.equal(said('γράψε 1/3 + 1/4')?.kind, 'write_on_board');
});

test('days and weeks until a date, and what day it is', () => {
  const now = new Date('2026-12-29T10:00:00Z');
  const day = (s: string) => { const h = { t: foldGreek(s), raw: s, write: false, el: lang(s) === 'el' } as never; return text(dateAnswer(h, h, now)); };
  assert.equal(new Date(easter(2027)).toISOString().slice(0, 10), '2027-05-02'); assert.equal(new Date(easter(2026)).toISOString().slice(0, 10), '2026-04-12'); assert.equal(new Date(easter(2024)).toISOString().slice(0, 10), '2024-05-05');
  // An hour before midnight in London it is already tomorrow in Athens.
  assert.equal(new Date(todayAthens(new Date('2026-12-29T23:00:00Z'))).toISOString().slice(0, 10), '2026-12-30');
  assert.match(day('ποσεσ μερεσ μενουν μεχρι τα χριστουγεννα'), /361 ημέρες/); assert.match(day('how many days until june 1'), /^154 days/); assert.match(day('ποσεσ εβδομαδεσ μενουν μεχρι το πασχα'), /17 εβδομάδες και 5 ημέρες/);
  assert.match(day('τι μερα πεφτει η 25η μαρτιου'), /Πέμπτη 25 Μαρτίου 2027/); assert.match(day('ποσεσ μερεσ μενουν μεχρι τισ πανελληνιεσ'), /Δεν ξέρω την ημερομηνία/);
});

test('the AI is told the language of the class before the problem', async () => {
  const asked: string[] = [];
  setJsonAIForTests(async (p) => { asked.push(String((p as { userPrompt?: string }).userPrompt)); return null; });
  try {
    for (const language of ['en', 'el']) await runWithAIContext({ language } as never, () => solveSteps({ kind: 'solve_steps', text: 'why does ice float on water' }));
    assert.deepEqual(asked.map((p) => p.split('\n')[0]), ['Class language: English', 'Class language: Greek']);
  } finally { setJsonAIForTests(null); }
});
