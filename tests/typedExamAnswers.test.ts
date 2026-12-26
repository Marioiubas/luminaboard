/**
 * The marker of the exam papers on answers as students type them: 495 questions of ours, about 1,640 answers written
 * by an AI that had not seen the marker (no real students yet). A right answer keeps its marks, a wrong one gets none, and what cannot be
 * told is left to a person («ask»), never guessed.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { EXAM_BANKS, makePaper, markPaper, type ExamPaperMade } from '../server/exam/paper';
import { readNumbers } from '../shared/exam/answers';
import { typedFormula, typedNumber, typedNumbers, typedSet } from '../shared/exam/typed';
import type { ExamItem } from '../shared/exam/types';

const { items, rows } = JSON.parse(readFileSync(new URL('./fixtures/typed-exam-answers.json', import.meta.url), 'utf8')) as {
  items: Array<Omit<ExamItem, 'id' | 'marks' | 'at'> & { stem?: string; key: ExamPaperMade['keys'][string]['key'] }>; rows: Array<[number, string, string]>;
};
const alone = ({ key, stem, ...item }: (typeof items)[number]) => ({
  view: { seed: 1, marks: 5, questions: [{ id: '1', marks: 5, ...(stem ? { stem } : {}), items: [{ ...item, id: '1', marks: 5, at: 'x' }] }] }, keys: { 1: { key, answer: '' } },
}) as unknown as ExamPaperMade;
const VERDICT: Record<string, string> = { right: 'full', hand: 'ask', part: 'part', wrong: 'none', blank: 'none' };
const verdict = (item: (typeof items)[number], said: string) => VERDICT[markPaper(alone(item), { 1: said }).marks[0].state];
const num = (ask: string, v: number, unit?: string, more: Partial<(typeof items)[number]> = {}) => ({ ask, kind: 'number' as const, ...(unit ? { unit } : {}), key: { k: 'number' as const, v, tol: 0 }, ...more });

test('answers typed by students get the verdict a teacher gave them', () => {
  const off = rows.filter(([i, said, want]) => verdict(items[i], said) !== want).map(([i, said, want]) => `${items[i].ask.slice(-60)} <- ${said}: ${verdict(items[i], said)}, not ${want}`);
  assert.deepEqual(off, []);
});

test('a number is read in a sentence, after a calculation and in another unit', () => {
  const force = num('Να υπολογίσετε την ένταση του ρεύματος.', 5, 'A');
  for (const t of ['5', '5A', '5 Α', 'Ι = 10/2 = 5 A', 'άρα 5', 'η ένταση είναι 5', '5000 mA', '0,005 kA', '5 (δεκτή)', 'πέντε', '5E3 mA', 'x = 5 ή x = -5 απορρίπτεται']) assert.equal(verdict(force, t), 'full', t);
  for (const t of ['5 mA', '-5', '50', '5^2']) assert.equal(verdict(force, t), 'none', t);
  for (const t of ['5 V', 'όχι 5', 'πάνω από 5', 'το πολύ 5', '5, απορρίπτεται', '5 ή 6', '2 + 4 = 5', '2·2,6 = 5', 'Ι = 5 A και R = 2 Ω', '5 περισσότερα', 'η τάση είναι 5', '5 αγόρια', '5x']) assert.equal(verdict(force, t), 'ask', t);
  const cells = num('Πόσα κύτταρα υπάρχουν μετά από 3 ώρες;', 80);
  assert.equal(verdict(cells, '80 κύτταρα'), 'full');
  for (const t of ['80 ώρες', '80 cm', '80 λεπτά']) assert.equal(verdict(cells, t), 'ask', t);
  // Temperature is not a matter of a factor.
  assert.equal(verdict(num('Ποια είναι η θερμοκρασία;', 300, 'K'), '27 °C'), 'full');
  assert.equal(verdict(num('Ποια είναι η θερμοκρασία;', 300, 'K'), '300 °C'), 'none');
});

test('where the greatest value is, is not the greatest value', () => {
  const top = num('Να βρείτε το τοπικό μέγιστο της $f$.', 3);
  for (const t of ['3', 'το 3 για x = -1', '3 στο x=-1', 'τοπικό μέγιστο το 3']) assert.equal(verdict(top, t), 'full', t);
  for (const t of ['στο x = 3', 'στη θέση χ=3', 'έχει μέγιστο στη θέση x = 3', 'ελάχιστο 3']) assert.equal(verdict(top, t), 'ask', t);
});

test('-14e+13 is −14·e + 13 where that is the answer, and a power of ten where that is', () => {
  const it = num('Να υπολογίσετε το ολοκλήρωμα.', -14 * Math.E + 13);
  for (const t of ['-14e+13', '-14e + 13', '13-14e', '-14·e+13']) assert.equal(verdict(it, t), 'full', t);
  assert.equal(verdict(it, '-14e-13'), 'none');
  assert.equal(verdict(num('Να βρείτε τη συγκέντρωση.', 0.002, 'M'), '2e-3'), 'full');
});

test('several numbers: decimal commas, dashes, names and equations', () => {
  const read = (t: string, n: number, ask = '') => readNumbers(typedNumbers(t, { ask }, n));
  for (const [t, want] of [['2,5 3,5', [2.5, 3.5]], ['12 14,5', [12, 14.5]], ['(2,5, 3,5)', [2.5, 3.5]], ['8,12,10', [8, 12, 10]], ['8,12, 10', [8, 12, 10]], ['5-2-3', [5, 2, 3]], ['8 -10', [8, -10]], ['x=2 και y=5', [2, 5]],
    ['Μ(-3,-1)', [-3, -1]], ['x = -1 ή x = 3', [-1, 3]], ['±2', [-2, 2]], ['8 → 12 → 10', [8, 12, 10]]] as Array<[string, number[]]>) assert.deepEqual(read(t, want.length), want, t);
  assert.notDeepEqual(read('y = 5, x = 2', 2), [5, 2], 'whose number is whose is not guessed');
  const ask = 'Να βρείτε τους συντελεστές: $\\mathrm{N_{2}} + \\mathrm{H_{2}} \\rightarrow \\mathrm{NH_{3}}$';
  assert.deepEqual(read('N2 + 3H2 -> 2NH3', 3, ask), [1, 3, 2]);
  assert.equal(read('O2 + 3H2 -> 2NH3', 3, ask), null);
});

test('intervals in words and with what they are about', () => {
  const inc = (loose: boolean, v: Array<[number, number, boolean, boolean]>, ask = 'Πού είναι γνησίως αύξουσα η $f$;') => ({ ask, kind: 'set' as const, key: { k: 'set' as const, v, loose } });
  const up = inc(true, [[1, Infinity, true, false]]);
  for (const t of ['[1, +οο)', 'αύξουσα στο [1,+oo)', 'x μεγαλύτερο του 1', 'για x≥1', '(1, άπειρο)']) assert.equal(verdict(up, t), 'full', t);
  for (const t of ['φθίνουσα στο [1,+οο)', 'όχι στο [1,+oo)', 'φθίνουσα στο (-oo,1], αύξουσα στο [1,+oo)']) assert.equal(verdict(up, t), 'ask', t);
  assert.equal(verdict(up, '(-oo,1]'), 'none');
  const between = inc(false, [[15, 35, false, false]], 'Σε ποιο διάστημα βρίσκεται το μήκος του $M\\Gamma$;');
  assert.equal(verdict(between, '15 < ΜΓ < 35'), 'full');
  assert.equal(verdict(between, '15 < ΑΒ < 35'), 'ask');
  assert.equal(verdict(between, 'από 15 έως 35'), 'ask', 'the ends are not said');
  assert.equal(verdict(between, 'από 15 έως 35 χωρίς τα άκρα'), 'full');
  assert.equal(verdict(inc(false, [[-Infinity, -4, false, false], [4, Infinity, false, false]], 'Για ποιες τιμές του $\\lambda$;'), '|λ| > 4'), 'full');
});

test('formulas from a phone: x2, Greek letters, a line in another form', () => {
  const f = (src: string, label = 'y =') => ({ ask: 'Να βρείτε τον τύπο.', kind: 'formula' as const, label, key: { k: 'formula' as const, src } });
  for (const [src, t] of [['x^2-3x', 'χ2-3χ'], ['195-5P', '195-5Ρ'], ['e^(2x)', 'e²ˣ'], ['2x-1', '2x-y=1'], ['2x-1', 'x=(y+1)/2'], ['2x-1', '2x-1 = y'], ['2x-1', 'άρα y=2x-1'], ['(x+1)/(x-2)', '(x+1):(x-2)'], ['x^2-3x', 'x²-3x για x>0']]) assert.equal(verdict(f(src), t), 'full', t);
  for (const [src, t] of [['2x-1', '2x-y=-1'], ['x^2-3x', 'x3-3x'], ['(x+1)/(x-2)', 'x+1/x-2'], ['2x-1', 'y=2x-1+c']]) assert.equal(verdict(f(src), t), 'none', t);
  // e^2x says e²·x and nearly always means e^(2x): a person looks.
  for (const [src, t] of [['e^(2x)', 'e^2x'], ['2x-1', 'όχι 2x-1'], ['2x-1', '2x-1=0']]) assert.equal(verdict(f(src), t), 'ask', t);
});

test('our own answer is right however it is spelled, and a refused one never is', () => {
  for (const sub of Object.keys(EXAM_BANKS)) {
    const p = makePaper(sub, 17);
    if (!p) continue;
    for (const it of p.view.questions.flatMap((q) => q.items)) {
      const { key } = p.keys[it.id];
      if (key.k !== 'number' || Math.abs(key.v) > 1e6 || (key.v && Math.abs(key.v) < 1e-6)) continue;
      const v = String(Number(key.v.toPrecision(12))).replace('.', ','), state = (t: string) => markPaper(p, { [it.id]: t }).marks.find((m) => m.id === it.id)!.state;
      for (const t of [v, `άρα ${v}`, `x = ${v}`, `η απάντηση είναι ${v}`, ...(it.unit ? [`${v} ${it.unit}`, `${v}${it.unit}`] : [])]) assert.equal(state(t), 'right', `${it.ask} <- ${t}`);
      for (const t of [`όχι ${v}`, `δεν είναι ${v}`, `πάνω από ${v}`, `${v}, απορρίπτεται`, `${v}x`, `> ${v}`]) assert.notEqual(state(t), 'right', `${it.ask} <- ${t}`);
    }
  }
});

test('a page of text does not keep the server busy', () => {
  for (const p of ['5 ', 'και ', 'x=', '(', '1,', 'όχι ', 'a ', '5 m ']) {
    const t = p.repeat(6000 / p.length), at = performance.now();
    typedNumber(t, { ask: 'Πόσα', unit: 'm' }); typedNumbers(t, { ask: 'Πόσα' }, 3); typedSet(t, { ask: '' }); typedFormula(t, 'x^2', 'y =');
    assert.ok(performance.now() - at < 400, p);
  }
});
