import assert from 'node:assert/strict';
import test from 'node:test';
import { instantAction } from '../server/ai/voiceCommandEngine';
import { solveSteps } from '../server/ai/voiceToolEngines';
import { runWithAIContext } from '../server/aiContext';
import { setJsonAIForTests } from '../server/ai/providerRunner';
import { latexToUnicode } from '../shared/latexUnicode';
import type { RoomState, VoiceAction } from '../shared/types';

const lang = (s: string) => (/[α-ωά-ώ]/i.test(s) ? 'el' : 'en');
const room = (language: string) => ({ code: 'ABC', language, pages: [{ id: 'p', elements: [] }], currentPageId: 'p', students: [], artifacts: [], questions: [], pinnedWidgets: [] }) as unknown as RoomState;
const said = (s: string) => instantAction(s, room(lang(s))).action;
const text = (a: VoiceAction | null) => a?.reply ?? (a?.latex ? latexToUnicode(a.latex) : a?.rows ? a.rows.join(' / ') : a?.text ?? '');
const all = (cases: ReadonlyArray<readonly [string, string]>) => { for (const [s, want] of cases) assert.ok(text(said(s)).endsWith(want), `${s}: ${text(said(s))}`); };

test('a number in another base, by the powers of the base', () => {
  all([
    ['μετάτρεψε το 25 στο δυαδικό', '2⁴ + 2³ + 2⁰ = 11001₍₂₎'], ['πόσο είναι το 1011 στο δεκαδικό', '= 11₍₁₀₎'], ['μετάτρεψε το 255 στο δεκαεξαδικό', '= FF₍₁₆₎'],
    ['γράψε το 2F από το δεκαεξαδικό στο δεκαδικό σύστημα', '= 47₍₁₀₎'], ['convert 11111111 from binary to hex', '= FF₍₁₆₎'], ['what is 1011 in decimal', '= 11₍₁₀₎'],
  ]);
  // 25 is no binary number; the sentence says nothing about where it comes from.
  for (const s of ['πόσο είναι το 25 στο δεκαδικό', 'μετάτρεψε το 129 από το δυαδικό στο δεκαδικό', 'ο Γιώργος έχει 25 στο διαγώνισμα']) assert.equal(said(s), null, s);
});

test('scientific notation and rounding keep every digit, in both ways of writing numbers', () => {
  all([
    ['γράψε το 0,00045 σε επιστημονική μορφή', '= 4,5·10⁻⁴'], ['γράψε το 1.500.000 σε επιστημονική μορφή', '= 1,5·10⁶'], ['write 300,000,000 in standard form', '= 3·10⁸'],
    ['στρογγυλοποίησε το 3,14159 σε δύο δεκαδικά', '≈ 3,14'], ['στρογγυλοποίησε το 2,675 στο εκατοστό', '≈ 2,68'], ['στρογγυλοποίησε το 47,6 στον πλησιέστερο ακέραιο', '≈ 48'],
    ['round 1987 to the nearest hundred', '≈ 2000'], ['round 2.996 to two decimals', '≈ 3.00'],
  ]);
});

test('a truth table is worked out line by line, with its parts', () => {
  const t = said('φτιάξε πίνακα αληθείας για όχι (p ή q)')!;
  assert.equal(t.kind, 'organise');
  assert.deepEqual(t.columns, ['p', 'q', 'p ∨ q', '¬(p ∨ q)']);
  assert.deepEqual(t.rows, ['Α | Α | Α | Ψ', 'Α | Ψ | Α | Ψ', 'Ψ | Α | Α | Ψ', 'Ψ | Ψ | Ψ | Α']);
  // «Not» binds first, then «and», then «or».
  assert.deepEqual(said('make a truth table for not p or q')!.rows!.map((r) => r.slice(-1)), ['T', 'F', 'T', 'T']);
  assert.equal(said('make a truth table for p or q and r')!.columns!.at(-1), 'p ∨ (q ∧ r)');
  assert.deepEqual(said('κάνε τον πίνακα αληθείας του p → q')!.rows!.map((r) => r.slice(-1)), ['Α', 'Ψ', 'Α', 'Α']);
  assert.equal(said('φτιάξε πίνακα αληθείας για το και')!.rows!.length, 4);
});

test('the first terms of a sequence are written, not the words that ask for them', () => {
  all([
    ['write the first ten squares', '64, 81, 100, …'], ['write the fibonacci sequence', '34, 55, 89, 144, …'], ['γράψε τους πρώτους 10 όρους της ακολουθίας 2ν+1', '17, 19, 21, …'],
    ['γράψε τους 6 πρώτους όρους της ακολουθίας 1/ν', '1/4, 1/5, 1/6, …'], ['γράψε τους πρώτους 10 πρώτους αριθμούς', '19, 23, 29, …'],
    ['γράψε μια αριθμητική πρόοδο με πρώτο όρο 3 και διαφορά 4', 'α_ν = 3 + (ν - 1)·4 = 4ν - 1'],
  ]);
  assert.match(text(said('δείξε την προπαίδεια του 7')), /7·10 = 70/);
  // What the app has no list for is for the AI: never the words themselves on the board.
  for (const s of ['write the first ten elements', 'write the lucas sequence', 'write the first law of thermodynamics']) assert.equal(said(s), null, s);
});

test('two points: distance, midpoint, slope and line, exactly', () => {
  all([
    ['πόση είναι η απόσταση των σημείων (1,2) και (4,6)', '= √25 = 5'], ['βρες την απόσταση των Α(1,1) και Β(3,3)', '= √8 = 2√2'], ['βρες την απόσταση των (1,5;2) και (3;4)', '= 2,5'],
    ['βρες το μέσο του τμήματος με άκρα (1,2) και (3,8)', '= (2, 5)'], ['midpoint of (1,2) and (4,8)', '= (2.5, 5)'], ['slope of the line through (0,0) and (2,-6)', '= -3'],
    ['βρες την εξίσωση της ευθείας που περνά από τα (1,2) και (3,6)', '⇒ y = 2x'], ['βρες την ευθεία που περνά από το (1,2) και έχει κλίση 3', '⇒ y = 3x - 1'], ['equation of the line through (2,1) and (2,7)', 'x = 2'],
  ]);
  assert.equal(said('σχεδίασε την ευθεία που περνά από τα (1,2) και (3,6)')?.kind, 'draw_diagram');
  assert.equal(said('βάλε τα σημεία (1,2) και (3,4)'), null);
});

test('chemistry: moles, pH of strong electrolytes, oxidation numbers, burning and neutralising', () => {
  all([
    ['πόσα mol είναι 36 γραμμάρια νερού', '= 36/18 = 2 mol (H₂O)'], ['how many grams are 0.5 mol of NaOH', '= 20 g (NaOH)'],
    ['ποιο είναι το pH διαλύματος HCl 0,01 M', '= 2'], ['βρες το pH του Ca(OH)2 0,05 M', '= 13'], ['pH of 0.02 M HNO3', '≈ 1.7'],
    ['ποιος είναι ο αριθμός οξείδωσης του Mn στο KMnO4', 'x = +7'], ['βρες τον αριθμό οξείδωσης του S στο SO4^2-', 'x = +6'], ['βρες τον αριθμό οξείδωσης του O στο H2O2', 'x = -1'], ['βρες τον αριθμό οξείδωσης του Fe στο Fe2(SO4)3', 'x = +3'],
    ['γράψε την καύση του προπανίου', 'C₃H₈ + 5O₂ → 3CO₂ + 4H₂O'], ['γράψε την εξουδετέρωση HNO3 με Ca(OH)2', '2HNO₃ + Ca(OH)₂ → Ca(NO₃)₂ + 2H₂O'],
  ]);
  // A weak acid needs its constant; the iron of Fe₃O₄ and the carbons of ethanol have no one number.
  for (const s of ['ποιο είναι το pH διαλύματος CH3COOH 0,1 M', 'βρες τον αριθμό οξείδωσης του Fe στο Fe3O4', 'βρες τον αριθμό οξείδωσης του C στο C2H6O']) assert.equal(said(s), null, s);
});

test('mechanics: the formula with the numbers in it, in SI units', () => {
  all([['πόση είναι η κινητική ενέργεια σώματος 2 κιλών με ταχύτητα 3 m/s', '= 9 J'], ['βρες την ορμή σώματος μάζας 2 kg με ταχύτητα 72 km/h', '= 2·20 = 40 kg·m/s'], ['kinetic energy of 2 kg at 3 m/s', '= 9 J']]);
  for (const s of ['βρες την ορμή', 'πόσο βάρος έχει', 'η ορμή είναι σημαντική']) assert.equal(said(s), null, s);
});

test('the same work is done when the AI hands the problem over, without asking it again', async () => {
  setJsonAIForTests(async () => { throw new Error('asked the AI'); });
  try {
    const solve = (problem: string, language: 'el' | 'en') => runWithAIContext({ language } as never, () => solveSteps({ kind: 'solve_steps', text: problem }));
    assert.match(text(await solve('distance between (1,2) and (4,6)', 'en')), /= 5$/);
    assert.match(text(await solve('το 25 στο δυαδικό', 'el')), /11001/);
    assert.equal((await solve('πίνακας αληθείας για p και q', 'el')).kind, 'organise');
  } finally { setJsonAIForTests(null); }
});
