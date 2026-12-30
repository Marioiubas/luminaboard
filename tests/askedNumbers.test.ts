import assert from 'node:assert/strict';
import test from 'node:test';
import { layoutDiagram, primBounds } from '../shared/diagram/layout';
import { sanitizeDiagramSpec } from '../shared/diagram/sanitize';
import type { DiagramSpec } from '../shared/diagram/types';
import type { StatsSpec } from '../shared/diagram/stats';
import { sanitizeVoiceStep } from '../shared/voiceTools';
import type { RoomState } from '../shared/types';
import { askedNumbers, explainStats, numbersIn } from '../server/ai/askedNumbers';
import { asksExactDrawing, drawnWithItsMeasure } from '../server/ai/exactDrawing';
import { quickAnswer } from '../server/ai/quickAnswers';
import { finishVoiceSteps, instantAction } from '../server/ai/voiceCommandEngine';
import { buildVoiceContext } from '../server/ai/voiceContext';
import { stressRoom } from './benchmarks/stressIntents';
import { calculate } from '../server/ai/voiceToolEngines';
import { paragraphs, wordsFirst, writtenSize } from '../client/src/utils/voiceBoard';

type Lang = 'el' | 'en';
const room = (language: Lang, ...specs: unknown[]) => ({ language, currentPageId: 'p', students: [], artifacts: [], pages: [{ id: 'p', title: '', elements: specs.map((spec, i) => ({ id: `d${i}`, kind: 'diagram', spec, x: 0, y: 0, width: 400, height: 300, layout: { width: 400, height: 300, prims: [] }, createdAt: i })) }] }) as unknown as RoomState;
const said = (r: RoomState, text: string, touched?: string) => { const a = askedNumbers(text, r, touched); return a && (a.reply ?? a.latex ?? a.text ?? ''); };
const HIST = { type: 'stats', kind: 'histogram', data: [8, 10, 11, 12, 13, 14, 14, 15, 15, 16, 17, 19], c: 2 };
const BOX = { type: 'stats', kind: 'box', data: [1, 2, 2, 3, 3, 3, 4, 50] };
/** The table the app itself makes of these numbers. */
const table = (language: Lang) => (quickAnswer(language === 'el' ? 'κάνε πίνακα συχνοτήτων για 2, 3, 3, 5, 5, 5, 7' : 'make a frequency table for 2, 3, 3, 5, 5, 5, 7', { language }) as { diagram: { spec: DiagramSpec } }).diagram.spec;

test('a frequency table on the slide: the most common value is counted, not guessed', () => {
  for (const [lang, q, want] of [
    ['en', 'which value is the most common', '5'], ['en', 'what is the median?', 'M = 5'], ['en', 'how many are above 3', '4 out of 7'], ['en', 'what percentage is at least 5?', '57.1%'],
    ['el', 'ποια τιμή είναι η πιο συχνή;', '5'], ['el', 'ποια τιμή εμφανίζεται πιο συχνά', '5'], ['el', 'πόσες είναι συνολικά οι τιμές', '7'], ['el', 'ποιος είναι ο μέσος όρος', '4,29'],
  ] as Array<[Lang, string, string]>) assert.ok(said(room(lang, table(lang)), q)?.includes(want), `${q}: ${said(room(lang, table(lang)), q)}`);
  assert.match(said(room('en', table('en')), 'which value is the most common')!, /= 5$/);
  assert.deepEqual((numbersIn(table('el')) as { data: number[] }).data, [2, 3, 3, 5, 5, 5, 7]);
  assert.equal(numbersIn({ type: 'table', head: ['Μέταλλο', 'Συχνότητα'], rows: [['χαλκός', '3']] } as DiagramSpec), null);
});

test('questions about a histogram, a box plot and a chart', () => {
  const h = room('el', HIST), b = room('en', BOX);
  assert.match(said(h, 'πόσοι έγραψαν πάνω από 14;')!, /5 από 12 \(41,7%\)/);
  assert.match(said(h, 'πόσοι μαθητές πήραν τουλάχιστον 14')!, /7 από 12/);
  assert.match(said(h, 'ποια είναι η μεγαλύτερη τιμή')!, /19/);
  assert.equal(askedNumbers('γράψε στον πίνακα τη μέση τιμή', h)?.kind, 'write_formula');
  assert.match(said(b, 'what is the interquartile range')!, /1\.5$/);
  const c = room('el', { type: 'chart', kind: 'bar', title: 'Πληθυσμός χωρών', labels: ['Ελλάδα', 'Ιταλία', 'Κύπρος'], series: [{ name: 'Πληθυσμός', values: [10.4, 59, 1.3] }], unit: 'εκατ.' });
  assert.equal(said(c, 'ποια χώρα έχει τον μεγαλύτερο πληθυσμό'), 'Ιταλία: 59 εκατ.');
  assert.equal(said(c, 'ποιο είναι το μικρότερο'), 'Κύπρος: 1,3 εκατ.');
  assert.equal(said(c, 'ποια χώρα έχει τη μεγαλύτερη έκταση'), null, 'the chart says nothing of area');
});

test('between, exactly, the best and the worst, the fullest class, one name of a chart, two at once', () => {
  const h = room('el', HIST), en = room('en', HIST);
  for (const [r, q, want] of [
    [h, 'πόσες τιμές είναι ανάμεσα στο 12 και το 15', /6 από 12/], [h, 'πόσοι έγραψαν ακριβώς 15', /2 από 12/], [h, 'πόσοι έχουν κάτω από τη βάση', /1 από 12/], [h, 'ποιος είναι ο καλύτερος βαθμός', /19$/],
    [h, 'ποια κλάση έχει τους περισσότερους', /^14–16: 4/], [h, 'ποια είναι η διάμεσος και η μέση τιμή', /δ = .*14 · Μέση τιμή.*13,67/], [en, 'how many got exactly 15', /2 out of 12/], [en, 'which class has the most students', /^14–16/],
  ] as Array<[RoomState, string, RegExp]>) assert.match(said(r, q) ?? '', want, q);
  assert.equal(askedNumbers('γράψε δίπλα τη μέση τιμή', h)?.kind, 'write_formula');
  const c = room('el', { type: 'chart', kind: 'pie', title: 'Σύσταση', labels: ['Άζωτο', 'Οξυγόνο', 'Άλλα'], series: [{ name: 'Αέρια', values: [39, 10.5, 0.5] }] });
  assert.equal(said(c, 'πόσο είναι το οξυγόνο'), 'Οξυγόνο: 10,5');
  assert.equal(said(c, 'τι ποσοστό είναι το άζωτο'), 'Άζωτο: 39 (78% του συνόλου)');
  assert.equal(said(c, 'πόσο είναι το ήλιο'), null);
});

test('the drawing touched last is the one meant, and what is not about the numbers is left alone', () => {
  const two = room('en', HIST, BOX);
  assert.match(said(two, 'what is the median')!, /3$/);
  assert.match(said(two, 'what is the median', 'd0')!, /14$/);
  for (const q of ['why is the mean smaller', 'explain why the mean is bigger', 'what is the area of the circle', 'what is the largest river in Greece', 'add 20', 'draw a histogram of 1, 2, 3', 'what is the mean of 3, 5, 7']) assert.equal(askedNumbers(q, two), null, q);
  assert.equal(askedNumbers('what is the median', room('en')), null);
  assert.equal(instantAction('ποιος είναι ο μέσος όρος των 3, 5, 7', room('el', HIST)).action?.reply?.endsWith('= 5'), true, 'numbers that are said are the ones meant');
});

test('what is said about a histogram or a box plot comes from its numbers', async () => {
  const el = explainStats(HIST as unknown as StatsSpec, true), en = explainStats(BOX as unknown as StatsSpec, false);
  assert.match(el, /12 τιμές πάνε από 8 έως 19, σε 6 κλάσεις/);
  assert.match(el, /\(4\) είναι στην κλάση 14 έως 16/);
  assert.match(en, /Outlier: 50/);
  assert.match(en, /above the median/);
  assert.match(explainStats({ type: 'stats', kind: 'histogram', data: [1, 2, 3, 4], c: 1 } as StatsSpec, true), /κλάσεις 3 έως 4|Όλες|Οι περισσότερες/);
  // In a plan, the AI's own words about it give way to these.
  const r = stressRoom(), text = 'κάνε ιστόγραμμα των 8, 10, 11, 12, 13, 14, 14, 15, 15, 16, 17, 19 και σχολίασέ το';
  const done = await finishVoiceSteps([{ kind: 'draw_diagram', text: 'ιστόγραμμα των 8, 10, 11, 12, 13, 14, 14, 15, 15, 16, 17, 19' }, { kind: 'write_on_board', text: 'Οι περισσότερες τιμές είναι ανάμεσα στο 9 και το 12, άρα η κατανομή γέρνει αριστερά.' }], { text, room: r }, buildVoiceContext(r, {}));
  assert.deepEqual(done.map((s) => s.kind), ['draw_diagram', 'write_on_board']);
  assert.match(done[1].text!, /στην κλάση 14 έως 16/);
  // Metres nobody spoke of are not written.
  const area = async (said: string) => (await finishVoiceSteps([{ kind: 'calculate', expr: 'pi*4^2', unit: 'm²', onBoard: true }], { text: said, room: r }, buildVoiceContext(r, {})))[0].latex!;
  assert.ok(!(await area('βρες το εμβαδόν κύκλου ακτίνας 4 και γράψε το')).includes('mathrm'));
  assert.ok((await area('βρες το εμβαδόν κύκλου ακτίνας 4 μέτρων και γράψε το')).includes('mathrm'));
});

test('a circle with its measures is the disc; a circle alone stays the compass', () => {
  const spec = (t: string) => { const first = drawnWithItsMeasure(t); return first && asksExactDrawing(first) as unknown as { kind: string; a: number }; };
  for (const [t, a] of [['σχεδίασε έναν κύκλο ακτίνας 4 και βρες το εμβαδόν του', 4], ['σχεδίασε έναν κύκλο ακτίνας 3 με το εμβαδόν του', 3], ['draw a circle of radius 5 with its area', 5], ['draw a circle of radius 2 and its circumference', 2], ['σχεδίασε κύκλο με ακτίνα 3 και γράψε το μήκος και το εμβαδόν του', 3], ['draw a circle of radius 2.5 and find its circumference', 2.5], ['σχεδίασε έναν κύκλο ακτίνας 6 και υπολόγισε την περίμετρο', 6]] as Array<[string, number]>) assert.deepEqual([spec(t) && (spec(t) as { kind: string }).kind, (spec(t) as { a: number }).a], ['disc', a], t);
  assert.equal(drawnWithItsMeasure('σχεδίασε έναν κύκλο ακτίνας 4 και βρες τον όγκο του'), null);
  assert.equal(instantAction('σχεδίασε έναν κύκλο ακτίνας 4', room('el')).action?.kind, 'instrument');
  assert.ok(drawnWithItsMeasure('σχεδίασε έναν κύλινδρο με ακτίνα 3 και ύψος 5 και γράψε τον όγκο του'));
  const out = calculate({ kind: 'calculate', expr: 'pi*4^2', onBoard: true }, room('el'));
  assert.ok(out.latex?.startsWith('π') && !/[a-z]*pi/.test(out.latex), out.latex);
});

test('the cycles of nature: asked for in both languages, every name inside the drawing and none on another', () => {
  for (const [t, kind] of [['σχεδίασε τον κύκλο του νερού', 'water'], ['δείξε μου τον κύκλο του άνθρακα', 'carbon'], ['ζωγράφισε τον κύκλο του αζώτου στη φύση', 'nitrogen'], ['draw the water cycle with labels', 'water'], ['draw the hydrological cycle', 'water'], ['show me the nitrogen cycle', 'nitrogen']] as const) assert.equal((asksExactDrawing(t) as { kind?: string } | null)?.kind, kind, t);
  for (const t of ['σχεδίασε τον κύκλο του Κάλβιν', 'σχεδίασε έναν κύκλο', 'draw the cell cycle', 'γράψε τον κύκλο του νερού']) assert.equal(asksExactDrawing(t), null, t);
  for (const kind of ['water', 'carbon', 'nitrogen']) for (const lang of ['el', 'en'] as const) {
    const layout = layoutDiagram(sanitizeDiagramSpec({ type: 'model', kind })!, { lang }), labels = layout.prims.filter((p) => p.t === 'label').map((p) => ({ text: (p as { text: string }).text, b: primBounds(p) }));
    for (const { text, b } of labels) assert.ok(b.x1 >= -1 && b.y1 >= -1 && b.x2 <= layout.width + 1 && b.y2 <= layout.height + 1, `${kind} ${lang}: «${text}» leaves the drawing`);
    labels.forEach((p, i) => labels.slice(i + 1).forEach((q) => { const dx = Math.min(p.b.x2, q.b.x2) - Math.max(p.b.x1, q.b.x1), dy = Math.min(p.b.y2, q.b.y2) - Math.max(p.b.y1, q.b.y1); assert.ok(dx <= 2 || dy <= 4, `${kind} ${lang}: «${p.text}» on «${q.text}»`); }));
  }
});

test('words keep their lines, numbered steps get one each, and nothing is cut in a word', () => {
  assert.deepEqual(paragraphs('1) Evaporation: water rises. 2) Condensation: clouds form. 3) Rain falls.'), ['1) Evaporation: water rises.', '2) Condensation: clouds form.', '3) Rain falls.']);
  assert.deepEqual(paragraphs('Στάδια: 1. εξάτμιση 2. συμπύκνωση'), ['Στάδια:', '1. εξάτμιση', '2. συμπύκνωση']);
  assert.deepEqual(paragraphs('ένα\n\n δύο'), ['ένα', 'δύο']);
  for (const t of ['Το 1821) η Επανάσταση', 'Άσκηση 2) λύσε', 'x = 1. y = 2. z = 3.']) assert.equal(paragraphs(t).length, 1, t);
  assert.deepEqual(writtenSize('α\nβ γ', undefined).lines, ['α', 'β γ']);
  const long = 'Το νερό εξατμίζεται από τη θάλασσα και ανεβαίνει. '.repeat(20), cut = sanitizeVoiceStep({ kind: 'write_on_board', text: long }).text!;
  assert.ok(cut.length <= 700 && cut.length > 500 && cut.endsWith('.'), cut.slice(-30));
});

test('«… και γράψε δίπλα …»: beside the drawing, wherever the AI put the words', () => {
  const draw = { kind: 'draw_diagram', text: 'DNA' } as const, words = { kind: 'write_on_board', text: 'α '.repeat(60), position: 'bottom' } as const;
  assert.deepEqual(wordsFirst([draw, words], 'σχεδίασε το DNA και γράψε δίπλα τους κανόνες').map((s) => [s.kind, s.position]), [['write_on_board', undefined], ['draw_diagram', undefined]]);
  assert.deepEqual(wordsFirst([draw, words], 'σχεδίασε το DNA και γράψε δίπλα, δεξιά, τους κανόνες'), [draw, words]);
  assert.deepEqual(wordsFirst([draw, words], 'σχεδίασε το DNA και γράψε τους κανόνες'), [draw, words]);
});

test('a crowded picture finds a free place for every word when there is one', () => {
  const arrow = (x: number, y: number, x2: number, y2: number, text: string) => ({ kind: 'arrow', x, y, x2, y2, text });
  const scene = { type: 'scene', title: 'cycle', panels: [{ parts: [{ kind: 'sun', x: 12, y: 12, text: 'Ήλιος' }, { kind: 'cloud', x: 60, y: 15, text: 'Σύννεφα' }, arrow(25, 75, 50, 25, 'Εξάτμιση από τη θάλασσα'), arrow(35, 75, 55, 25, 'Διαπνοή από τα φυτά'), arrow(70, 25, 80, 70, 'Βροχή και χιόνι'), arrow(80, 75, 40, 85, 'Απορροή στα ποτάμια')] }] };
  const spec = sanitizeDiagramSpec(scene);
  assert.ok(spec, 'the picture is read');
  const labels = layoutDiagram(spec!, { lang: 'el' }).prims.filter((p) => p.t === 'label').map((p) => ({ t: (p as { text: string }).text, ...primBounds(p) }));
  labels.forEach((p, i) => labels.slice(i + 1).forEach((q) => assert.ok(Math.min(p.x2, q.x2) - Math.max(p.x1, q.x1) <= 2 || Math.min(p.y2, q.y2) - Math.max(p.y1, q.y1) <= 5, `«${p.t}» on «${q.t}»`)));
});
