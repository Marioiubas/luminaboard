import assert from 'node:assert/strict';
import test from 'node:test';
import { solveExactly } from '../server/ai/exactSolve';
import { quickAnswer, solveProblem, todaySaid } from '../server/ai/quickAnswers';
import { chartSaid } from '../server/ai/chartSaid';
import { drawnNotOpened, instantAction, needsPlanner } from '../server/ai/voiceCommandEngine';
import { sanitizeDiagramSpec } from '../shared/diagram/sanitize';
import type { RoomState, VoiceAction } from '../shared/types';

const room = (language: string, elements: unknown[] = []) => ({ code: 'ABC', language, pages: [{ id: 'p', elements }], currentPageId: 'p', students: [], artifacts: [], questions: [], pinnedWidgets: [] }) as unknown as RoomState;
const lang = (s: string) => (/[α-ωά-ώ]/i.test(s) ? 'el' : 'en');
const said = (s: string) => instantAction(s, room(lang(s))).action;
const text = (a: VoiceAction | null) => a?.reply ?? a?.latex ?? a?.text ?? '';

test('everyday questions are worked out at once, and right', () => {
  for (const [s, want] of [
    ['μετέτρεψε 72 χιλιόμετρα την ώρα σε μέτρα το δευτερόλεπτο', '72 km/h = 20 m/s'],
    ['πόσα λίτρα είναι 250 ml', '250 mL = 0,25 L'],
    ['μετέτρεψε 25 βαθμούς κελσίου σε κέλβιν', '25 °C = 298,15 K'],
    ['βρες τον μέσο όρο των 12, 15, 18 και 7', '= 13'],
    ['βρες τη διάμεσο των 3, 9, 4, 1, 7', '1, 3, 4, 7, 9'],
    ['βρες τον μέγιστο κοινό διαιρέτη του 24 και του 36', '= 12'],
    ['ανάλυσε το 360 σε πρώτους παράγοντες', '2^{3} \\cdot 3^{2} \\cdot 5'],
    ['είναι πρώτος αριθμός το 97', 'Ναι'],
    ['ποια είναι η μοριακή μάζα του νερού', '= 18'],
    ['γράψε το Mr του Ca(OH)2', '= 74'],
    ['πόσα ηλεκτρόνια σθένους έχει το χλώριο', '7 ηλεκτρόνια σθένους'],
    ['ισοστάθμισε C3H8 + O2 → CO2 + H2O', '5\\mathrm{O_{2}}'],
    ['is 91 prime', '7·13'],
    ['convert 90 km/h to m/s', '25 m/s'],
  ] as const) assert.ok(text(said(s)).includes(want), `${s}: ${text(said(s))}`);
  assert.equal(said('ρίξε δύο ζάρια')?.kind, 'chance');
  assert.equal(said('δείξε τον περιοδικό πίνακα')?.kind, 'open_tool');
  assert.equal(said('βάλε μοιρογνωμόνιο')?.kind, 'instrument');
});

test('a question is answered; what is to be written goes on the board', () => {
  assert.equal(said('πόσα μέτρα είναι 3,5 χιλιόμετρα')?.kind, 'answer');
  assert.match(said('γράψε πόσα μέτρα είναι 3,5 χιλιόμετρα')?.kind ?? '', /^write_/);
  assert.equal(said('τι ημερομηνία έχουμε σήμερα')?.kind, 'answer');
  assert.equal(said('γράψε την ημερομηνία')?.kind, 'write_on_board');
  assert.equal(said('γράψε τη σημερινή ημερομηνία πάνω δεξιά')?.position, 'top-right');
  // One o'clock at night in Athens is the next day already.
  assert.match(todaySaid(true, new Date('2026-12-29T23:30:00Z')), /30 Δεκεμβρίου 2026/);
});

test('equations, systems, derivatives and integrals with their steps', () => {
  const s = (task: Parameters<typeof solveExactly>[0], parts: string[], ends?: [string, string]) => solveExactly(task, parts, true, ends)?.latex ?? '';
  assert.match(s('equation', ['x^2-5x+6=0']), /Delta[\s\S]*x_1 = 3|x_1 = 2|= 3/);
  assert.match(s('equation', ['x^2+x+1=0']), /-3/);
  assert.match(s('equation', ['x^2+x+1=0']), /αδύνατη|πραγματικ/);
  assert.match(s('equation', ['x+1=x']), /αδύνατη/);
  assert.match(s('system', ['x+y=5', 'x-y=1']), /x &= \\frac\{D_x\}\{D\}[\s\S]*= 3[\s\S]*= 2/);
  assert.match(s('derivative', ['x^3+2x']), /3 x\^\{2\} \+ 2/);
  assert.match(s('integral', ['2x'], ['0', '3']), /= 9/);
  assert.match(s('integral', ['1/x']), /\\ln\s*\\left\|x/);
  // Through a point where it has no value, and one with no elementary answer: not ours.
  assert.equal(s('integral', ['1/x'], ['-1', '1']), '');
  assert.equal(s('integral', ['e^(x^2)']), '');
  assert.equal(s('factor', ['x^2+1']), '');
  assert.match(s('simplify', ['(x^2-1)/(x-1)']), /x \\ne 1/);
});

test('the same, said out loud', () => {
  for (const [q, want] of [
    ['λύσε την εξίσωση δύο χι συν τρία ίσον έντεκα', /= 4/],
    ['λύσε το σύστημα χι συν ψι ίσον πέντε και χι μείον ψι ίσον ένα', /cases/],
    ['βρες την παράγωγο του χι στον κύβο', /3 x\^\{2\}/],
    ['υπολόγισε το ολοκλήρωμα του 2x από 0 έως 3', /= 9/],
    ['παραγοντοποίησε το χι τετράγωνο μείον πέντε χι συν έξι', /x - 2|x - 3/],
    ['ανέπτυξε το (x+2)²', /4 x \+ 4/],
    ['ανέπτυξε το χι συν δύο στο τετράγωνο', /4 x \+ 4/],
    ['solve x^2 = 9', /-3/],
  ] as const) assert.match(solveProblem(q, true)?.latex ?? '', want, q);
  // x + 2 squared: the sum or the 2? Only «expand» tells.
  assert.equal(solveProblem('βρες την παράγωγο του χι συν δύο στο τετράγωνο', true), null);
});

test('what only sounds like one of these is left alone', () => {
  for (const s of [
    'γράψε την εξίσωση x² = 4', 'λύσε την εξίσωση', 'λύσε την άσκηση 3', 'λύσε την x² + κx + 1 = 0', 'βρες την παράγωγο στο σημείο 2', 'γράψε ο μέσος όρος της τάξης ήταν 15 και 16',
    'γράψε στον πίνακα ότι το 7 είναι πρώτος αριθμός', 'τι είναι ο μέσος όρος', 'βρες τον μέσο όρο της τάξης', 'σχεδίασε την ηλεκτρονιακή δομή του νατρίου', 'γράψε την ημερομηνία του διαγωνίσματος',
    'γράψε την ηλεκτρονιακή δομή του ιόντος του νατρίου', 'βάλε χρονόμετρο 5 λεπτά', 'πέταξε το ζάρι στα σκουπίδια', 'ανέπτυξε την έννοια της δημοκρατίας', 'απλοποίησε το κείμενο', 'γράψε 25 μέτρα σε 5 δευτερόλεπτα',
    'κάνε κουίζ με 5 ερωτήσεις για τον μέσο όρο 3 και 4 μαθητών', 'what is the average speed of a car that goes 100 km in 2 hours', 'write the date of the battle', 'roll the credits', 'solve the exercise',
  ]) assert.equal(quickAnswer(s, room(lang(s))), null, s);
});

test('a chart whose names all have their number', () => {
  const chart = (s: string) => chartSaid(s, room(lang(s)))?.diagram?.spec as unknown as { kind: string; title?: string; labels: string[]; series: Array<{ values: number[] }>; unit?: string } | undefined;
  const bars = chart('κάνε ένα ραβδόγραμμα με 5 κόκκινα, 8 μπλε και 3 πράσινα');
  assert.deepEqual([bars?.kind, bars?.labels, bars?.series[0].values], ['bar', ['Κόκκινα', 'Μπλε', 'Πράσινα'], [5, 8, 3]]);
  assert.equal(chart('κάνε μια πίτα με 40% νερό, 35% λίπος και 25% πρωτεΐνη')?.unit, '%');
  const sales = chart('φτιάξε ραβδόγραμμα για τις πωλήσεις: Αθήνα 120, Πάτρα 80, Βόλος 45,5');
  assert.deepEqual([sales?.title, sales?.labels[0], sales?.series[0].values], ['Πωλήσεις', 'Αθήνα', [120, 80, 45.5]]);
  for (const s of ['κάνε ένα ραβδόγραμμα με τους βαθμούς της τάξης', 'κάνε ένα ραβδόγραμμα με τον πληθυσμό 5 χωρών', 'draw a histogram of 3, 5, 7', 'κάνε μια πίτα με 70% νερό και 60% λίπος']) assert.equal(chart(s), undefined, s);
});

test('«draw … and explain» stays two steps; the measure of a figure is on it already', () => {
  assert.ok(needsPlanner('σχεδίασε την καρδιά και εξήγησε την κυκλοφορία του αίματος'));
  assert.ok(needsPlanner('draw the heart and explain how it works'));
  assert.ok(!needsPlanner('γράψε διαβάστε και λύσε τις ασκήσεις'));
  assert.deepEqual(said('σχεδίασε έναν κώνο με ακτίνα 3 και ύψος 5 και υπολόγισε τον όγκο του'), { kind: 'draw_diagram', text: 'σχεδίασε έναν κώνο με ακτίνα 3 και ύψος 5' });
  assert.equal(said('σχεδίασε έναν κύλινδρο και γράψε τον τύπο του όγκου'), null);
  assert.equal(said('σχεδίασε τις εφαπτόμενες από σημείο σε κύκλο και γράψε δίπλα το μήκος τους')?.text, 'σχεδίασε τις εφαπτόμενες από σημείο σε κύκλο');
  // Live, «εστιάζει» opened the conic sections, for their foci.
  assert.deepEqual(drawnNotOpened([{ kind: 'open_lab', lab: 'conics' }], 'σχεδίασε το ανθρώπινο μάτι και εξήγησε πώς εστιάζει').map((s) => s.kind), ['draw_diagram']);
});

test('«delete the last one» takes what came last, whatever is selected', () => {
  const r = room('el', [{ id: 'e1', kind: 'text', text: 'α' }, { id: 'e2', kind: 'text', text: 'β' }]);
  assert.deepEqual(instantAction('σβήσε το τελευταίο', r, { touchedId: 'e1' }).action, { kind: 'delete_element', elementId: 'e2' });
  assert.equal(instantAction('σβήσε την τελευταία διαφάνεια', r).action?.kind === 'delete_element', false);
});

test('«show the complement of A» colours the sets that are there', () => {
  const sets = { id: 'd1', kind: 'diagram', spec: sanitizeDiagramSpec({ type: 'figure', kind: 'sets', a: 0.5, b: 0.4, c: 0.2 }) };
  for (const s of ['show the complement of A', 'δείξε την τομή']) assert.equal(instantAction(s, room(lang(s), [sets]), { touchedId: 'd1' }).action?.elementId, 'd1', s);
  assert.equal(instantAction('σχεδίασε την ένωση δύο συνόλων', room('el', [sets]), { touchedId: 'd1' }).action?.elementId, undefined);
});
