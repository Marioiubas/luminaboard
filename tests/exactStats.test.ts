import assert from 'node:assert/strict';
import test from 'node:test';
import katex from 'katex';
import { classWidths, classesOf, fiveNumbers, statsTitle, type StatsSpec } from '../shared/diagram/stats';
import { hydrogenBonds, type ModelSpec } from '../shared/diagram/models';
import { layoutDiagram, primBounds } from '../shared/diagram/layout';
import { diagramParams, resolveParamName, setDiagramParam } from '../shared/diagram/params';
import { sanitizeDiagramSpec } from '../shared/diagram/sanitize';
import type { DiagramSpec } from '../shared/diagram/types';
import type { RoomState } from '../shared/types';
import { asksExactDrawing, changedDrawing, changesExactDrawing } from '../server/ai/exactDrawing';
import { SHEETS, TOPICS, sheetNamed, sheetSaid } from '../server/ai/formulaSheets';
import { quickAnswer } from '../server/ai/quickAnswers';
import { drawnNotOpened } from '../server/ai/voiceCommandEngine';


const MARKS = [8, 10, 11, 12, 13, 14, 14, 15, 15, 16, 17, 19];
const stats = (kind: 'box' | 'histogram', data: number[], c?: number) => sanitizeDiagramSpec({ type: 'stats', kind, data, ...(c ? { c } : {}) }) as unknown as StatsSpec;

test('the five numbers of a box plot', () => {
  assert.deepEqual(fiveNumbers([12, 3, 8, 5, 7]), { min: 3, q1: 4, median: 7, q3: 10, max: 12, mean: 7 });
  const f = fiveNumbers(MARKS);
  assert.deepEqual([f.q1, f.median, f.q3], [11.5, 14, 15.5]);
  assert.deepEqual([fiveNumbers([1, 2, 3]).q1, fiveNumbers([1, 2, 3]).q3], [1, 3]);
});

test('the classes of a histogram hold every value once, whatever their width', () => {
  assert.deepEqual(classesOf(stats('histogram', MARKS, 5)).map((k) => [k.from, k.to, k.n]), [[5, 10, 1], [10, 15, 6], [15, 20, 5]]);
  assert.equal(stats('histogram', MARKS).c, 2, 'twelve marks from 8 to 19: classes of 2');
  for (const data of [MARKS, [1.62, 1.7, 1.71, 1.75, 1.8, 1.82], [100, 250, 300, 1200], [-5, -2, 0, 3, 3], [0.1, 0.2, 0.3], [7, 7, 7], [3, 4, 5]]) {
    const w = classWidths(data);
    for (const c of [w.least, w.or, w.most]) {
      const of = classesOf(stats('histogram', data, c));
      assert.equal(of.reduce((n, k) => n + k.n, 0), data.length, `${data} by ${c}`);
      assert.ok(of.length <= 17, `${data} by ${c}: ${of.length} classes`);
    }
  }
});

test('both are drawn whole, in both languages, with nothing outside', () => {
  for (const kind of ['box', 'histogram'] as const) for (const data of [MARKS, [3, 5, 7], [1, 2, 2, 3, 3, 3, 4, 50], [7, 7, 7], [1200, 15000, 98000], [-3.5, 0, 2.25]]) for (const lang of ['el', 'en'] as const) {
    const out = layoutDiagram(stats(kind, data) as unknown as DiagramSpec, { lang });
    assert.ok(!/NaN|undefined|Infinity/.test(JSON.stringify(out)), `${kind} ${data}`);
    for (const p of out.prims) { const b = primBounds(p); assert.ok(b.x1 > -4 && b.y1 > -4 && b.x2 < out.width + 4 && b.y2 < out.height + 4, `${kind} ${data} ${JSON.stringify(p)}`); }
    if (lang === 'en') assert.ok(!/[α-ωΑ-Ω]{3}/.test(JSON.stringify(out.prims)));
  }
  assert.equal(sanitizeDiagramSpec({ type: 'stats', kind: 'box', data: [1, 'x'] }), null);
  assert.equal(statsTitle(stats('box', MARKS), 'el'), 'Θηκόγραμμα');
});

test('asked for in words, with exactly the numbers that were said', () => {
  for (const [s, want] of [
    ['Κάνε θηκόγραμμα για τους αριθμούς 3, 5, 7, 8, 12', { kind: 'box', data: [3, 5, 7, 8, 12] }],
    ['Σχεδίασε ιστόγραμμα με τους βαθμούς 12, 15, 15, 18 και 20', { kind: 'histogram', data: [12, 15, 15, 18, 20] }],
    ['Φτιάξε ιστόγραμμα των τιμών 1,62 1,70 1,75 1,80 με πλάτος 0,05', { kind: 'histogram', data: [1.62, 1.7, 1.75, 1.8], c: 0.05 }],
    ['Σχεδίασε ιστόγραμμα για 12, 15, 15, 18, 20 σε 4 κλάσεις', { kind: 'histogram', data: [12, 15, 15, 18, 20], c: 2 }],
    ['Draw a box and whisker plot of the ages 12, 13, 13, 15, 20', { kind: 'box', data: [12, 13, 13, 15, 20] }],
  ] as const) { const spec = asksExactDrawing(s) as unknown as Record<string, unknown>; for (const [k, v] of Object.entries({ type: 'stats', ...want })) assert.deepEqual(spec?.[k], v, `${s}: ${JSON.stringify(spec)}`); }
  // Something it does not know in the sentence, or no numbers: not guessed.
  for (const s of ['Κάνε ιστόγραμμα', 'Κάνε ιστόγραμμα με τις πωλήσεις Ιανουάριος 10 Φεβρουάριος 20 Μάρτιος 30', 'Γράψε θηκόγραμμα']) assert.equal(asksExactDrawing(s), null, s);
});

test('and changed in words', () => {
  const box = stats('box', [3, 5, 7, 8, 12]), his = stats('histogram', MARKS);
  const data = (p: StatsSpec, s: string) => (changedDrawing(p, s) as StatsSpec | null)?.data;
  assert.deepEqual(data(box, 'πρόσθεσε το 25'), [3, 5, 7, 8, 12, 25]);
  assert.deepEqual(data(box, 'remove 12'), [3, 5, 7, 8]);
  assert.equal(changedDrawing(box, 'βγάλε το 99'), null);
  assert.equal((changedDrawing(his, 'κάν’ το πλάτος 4') as StatsSpec).c, 4);
  assert.deepEqual(changedDrawing(box, 'κάν’ το ιστόγραμμα'), { type: 'stats', kind: 'histogram', data: [3, 5, 7, 8, 12], c: 2 });
  assert.equal(changesExactDrawing(box, 'βγάλε το 12'), true);
  assert.equal(changesExactDrawing(box, 'γράψε 25'), false);
  assert.equal(changesExactDrawing(box, 'πρόσθεσε τίτλο'), false);
  const spec = his as unknown as DiagramSpec;
  assert.equal(resolveParamName(spec, 'πλάτος κλάσης'), 'c');
  assert.equal((setDiagramParam(spec, 'c', 3) as unknown as StatsSpec).c, 3);
  assert.equal(diagramParams(spec).length, 1);
});

test('the double helix: complementary bases and their bonds; asked to label it, it is drawn and not opened as an experiment', () => {
  assert.equal(hydrogenBonds(2), 4); assert.equal(hydrogenBonds(3), 7);
  const dna = asksExactDrawing('Draw a DNA double helix and label the bases') as unknown as ModelSpec;
  assert.deepEqual([dna.type, dna.kind, dna.a], ['model', 'dna', 12]);
  assert.equal((asksExactDrawing('Σχεδίασε το DNA με 8 ζεύγη βάσεων') as unknown as ModelSpec).a, 8);
  for (const s of ['Σχεδίασε την αντιγραφή του DNA', 'Σχεδίασε τη μεταγραφή του DNA σε RNA']) assert.equal(asksExactDrawing(s), null, s);
  assert.equal(drawnNotOpened([{ kind: 'open_lab', lab: 'dna' }], 'draw a dna double helix and label the bases')[0].kind, 'draw_diagram');
  assert.equal(drawnNotOpened([{ kind: 'open_lab', lab: 'dna' }], 'άνοιξε το πείραμα του DNA')[0].kind, 'open_lab');
});

test('a frequency table is counted by the app', () => {
  const step = quickAnswer('Φτιάξε πίνακα συχνοτήτων για 12, 15, 15, 18, 20', { language: 'el' } as RoomState);
  assert.equal(step?.kind, 'organise');
  assert.deepEqual((step?.diagram?.spec as unknown as { rows: string[][] }).rows, [['12', '1', '20', '1'], ['15', '2', '40', '3'], ['18', '1', '20', '4'], ['20', '1', '20', '5'], ['Σύνολο', '5', '100', '–']]);
  assert.equal(quickAnswer('Φτιάξε πίνακα συχνοτήτων για τα ζώα του δάσους 1, 2, 3', { language: 'el' } as RoomState), null);
});

// ---------------------------------------------------------------- the lists of formulas

/** Every «left = right» of a list worked out at some numbers: a slip in a sign or a power shows. */
type Env = Record<string, number>;
const js = (latex: string): string => {
  let s = latex.replace(/\\,|\\left|\\right|\\big/g, '').replace(/\\cdot/g, '*').replace(/\\tfrac/g, '\\frac').replace(/\\nu/g, 'n');
  const arg = '\\([^)]*\\)|2a|\\\\frac\\{a\\}\\{b\\}|[a-z]\\^[a-z]|[a-z]|1';
  s = s.replace(/\|x\|/g, 'x').replace(new RegExp(`\\\\(sin|cos|tan|cot|ln)(\\^2)?\\s*(${arg})`, 'g'), (_m, f: string, two: string | undefined, x: string) => `(${f}(${x}))${two ?? ''}`);
  for (let i = 0; i < 4; i++) s = s.replace(/\\frac\{((?:[^{}]|\{[^{}]*\})*)\}\{((?:[^{}]|\{[^{}]*\})*)\}/g, '(($1)/($2))').replace(/\\sqrt\{([^{}]*)\}/g, 'sqrt($1)').replace(/\^\{([^{}]*)\}/g, '^($1)');
  // Written side by side is multiplied, except a function and its brackets.
  const parts = s.replace(/\[/g, '(').replace(/\]/g, ')').match(/sqrt|sin|cos|tan|cot|ln|\d+|[a-z]|[-+*/^()]/g) ?? [], f = /^(?:sqrt|sin|cos|tan|cot|ln)$/;
  return parts.map((x, k) => (k && /^[\w(]/.test(x) && /[\w)]$/.test(parts[k - 1]) && !f.test(parts[k - 1]) ? `*${x}` : x)).join('').replace(/\^/g, '**').replace(/(^|\()-(\w+(?:\([^()]*\))?)\*\*/g, '$1-1*$2**');
};
const value = (latex: string, env: Env): number => {
  const names = { ...env, sin: Math.sin, cos: Math.cos, tan: Math.tan, cot: (x: number) => 1 / Math.tan(x), ln: Math.log, sqrt: Math.sqrt, e: Math.E };
  return Number(new Function(...Object.keys(names), `return ${js(latex)};`)(...Object.values(names)));
};
const lines = (id: string) => (SHEETS.find((s) => s.id === id)!.linesEn ?? SHEETS.find((s) => s.id === id)!.lines).flatMap((l) => l.split(/,(?:\\quad|\s*&)/)).map((l) => l.replace(/&/g, '').trim());

test('the identities, the angles, the logarithms and the powers hold when worked out', () => {
  let tried = 0;
  for (const id of ['identities', 'trig', 'double', 'logs', 'powers']) {
    let left = '';
    for (const line of lines(id)) {
      if (/\\ne|>/.test(line)) continue;
      const parts = line.split('='); if (parts[0].trim()) left = parts[0];
      for (const right of parts.slice(1)) for (const env of [{ a: 0.7, b: 0.4, x: 1.1, k: 3, m: 2, n: 3 }, { a: 0.35, b: 0.25, x: 0.6, k: 2, m: 3, n: 2 }]) {
        const [l, r] = [value(left, env), value(right, env)];
        assert.ok(Number.isFinite(l) && Math.abs(l - r) < 1e-9, `${id}: ${left} = ${right}: ${l}, ${r}`);
        tried++;
      }
    }
  }
  assert.ok(tried > 40, String(tried));
});

test('the sums of angles hold with both signs', () => {
  for (const line of lines('sums')) for (const [pm, mp] of [['+', '-'], ['-', '+']]) {
    const [l, r] = line.replace(/\\pm/g, pm).replace(/\\mp/g, mp).split('=');
    const env = { a: 0.9, b: 0.3 };
    assert.ok(Math.abs(value(l, env) - value(r, env)) < 1e-9, line);
  }
});

test('the derivatives and the integrals are right by differences', () => {
  const env = { a: 2, c: 5, n: 3 }, at = 0.8, h = 1e-5, slope = (f: string) => (value(f, { ...env, x: at + h }) - value(f, { ...env, x: at - h })) / (2 * h);
  let tried = 0;
  for (const line of lines('derivatives')) {
    const m = /^(?:\\left)?\((.+?)(?:\\right)?\)'\s*=\s*(.+)$/.exec(line);
    assert.ok(m, line);
    assert.ok(Math.abs(slope(m![1]) - value(m![2], { ...env, x: at })) < 1e-6, line); tried++;
  }
  for (const line of lines('integrals')) {
    if (/\\ne/.test(line)) continue;
    const m = /^\\int (.+?)\\,dx\s*=\s*(.+)$/.exec(line);
    assert.ok(m, line);
    assert.ok(Math.abs(slope(m![2]) - value(m![1], { ...env, x: at })) < 1e-6, line); tried++;
  }
  assert.ok(tried >= 18, String(tried));
});

test('every list is typeset without an error in both languages, and found by its name', () => {
  for (const s of SHEETS) for (const el of [true, false]) {
    const { latex, label } = sheetNamed(el ? NAMES[s.id][0] : NAMES[s.id][1], el) ?? assert.fail(`${s.id} is not found by its name`);
    katex.renderToString(latex, { throwOnError: true, strict: false });
    assert.equal(label, el ? s.el : s.en);
  }
  assert.ok(sheetSaid('Γράψε μου τις αξιοσημείωτες ταυτότητες στον πίνακα', true)!.latex.includes('\\alpha'));
  assert.ok(sheetSaid('write the trig identities on the board', false));
  for (const s of ['Γράψε ταυτότητες για εξάσκηση', 'Δείξε τις ταυτότητες των μαθητών', 'Γράψε τους κανόνες της τάξης', 'write the rules of the game']) assert.equal(sheetSaid(s, /[α-ω]/.test(s)), null, s);
});
const NAMES: Record<string, [string, string]> = {
  identities: ['αξιοσημείωτες ταυτότητες', 'algebraic identities'], trig: ['τριγωνομετρικές ταυτότητες', 'trigonometric identities'], double: ['τύπους διπλασίου τόξου', 'double angle formulas'],
  sums: ['τύπους αθροίσματος και διαφοράς γωνιών', 'sum and difference formulas'], rules: ['κανόνες παραγώγισης', 'rules of differentiation'], derivatives: ['παραγώγους βασικών συναρτήσεων', 'basic derivatives'],
  integrals: ['βασικά ολοκληρώματα', 'basic integrals'], logs: ['ιδιότητες των λογαρίθμων', 'laws of logarithms'], powers: ['ιδιότητες των δυνάμεων', 'laws of exponents'], arithmetic: ['τύπους της αριθμητικής προόδου', 'arithmetic sequence formulas'],
  geometric: ['τύπους της γεωμετρικής προόδου', 'geometric sequence formulas'], motion: ['εξισώσεις της ομαλά επιταχυνόμενης κίνησης', 'equations of motion'],
};

test('«τους τύπους της οριζόντιας βολής» are all of them, each topic in both languages', () => {
  const names: Array<[string, string]> = [['της οριζόντιας βολής', 'horizontal projectile motion'], ['για την πλάγια βολή', 'projectile motion'], ['της ελεύθερης πτώσης', 'free fall'], ['της ομαλής κυκλικής κίνησης', 'circular motion'], ['της απλής αρμονικής ταλάντωσης', 'simple harmonic motion'], ['του εκκρεμούς', 'a pendulum'], ['των κυμάτων', 'waves'], ['της ορμής', 'momentum'], ['της μηχανικής ενέργειας', 'mechanical energy'], ['των αερίων', 'ideal gases'], ['του πυκνωτή', 'a capacitor'], ['του ηλεκτρικού κυκλώματος', 'electric circuits'], ['του ηλεκτρικού πεδίου', 'the electric field'], ['του φωτοηλεκτρικού φαινομένου', 'the photoelectric effect'], ['του τριωνύμου', 'quadratic equations']];
  assert.equal(names.length, TOPICS.length);
  names.forEach(([el, en], i) => {
    for (const [said, isEl, label] of [[`Γράψε τους τύπους ${el}`, true, TOPICS[i].el], [`Γράψε μας όλους τους τύπους ${el} στον πίνακα`, true, TOPICS[i].el], [`write the formulas of ${en}`, false, TOPICS[i].en]] as Array<[string, boolean, string]>) {
      const got = sheetSaid(said, isEl);
      assert.equal(got?.label, label, said);
      katex.renderToString(got!.latex.replace(/\\(ημ|συν|εφ|σφ)/g, '\\operatorname{$1}'), { throwOnError: true, strict: false });
      assert.ok(got!.latex.split('\\\\').length > 1, said);
      if (!isEl) assert.doesNotMatch(got!.latex, /[α-ωά-ώ]/i);
    }
  });
  assert.equal(sheetSaid('Γράψε τον τύπο της οριζόντιας βολής', true), null, 'one formula is one formula');
  assert.equal(sheetSaid('Γράψε τους τύπους της ορμής και του έργου', true), null);
});
