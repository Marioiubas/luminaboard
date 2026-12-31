import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import type { BoardElement, DiagramElement, MathElement, RoomState, ShapeElement, StrokeElement, VoiceAction } from '../shared/types';
import { layoutDiagram, primBounds } from '../shared/diagram/layout';
import { drawingWords, organise, plainForm, readInterval, readNumber, reorganise, sanitizeOrganised, splitRow, type OrganisedSpec, type PlainForm } from '../shared/diagram/organise';
import { sanitizeDiagramSpec } from '../shared/diagram/sanitize';
import { exactFrom, exactRule } from '../server/ai/exactRule';
import { organiseStep, wantsOrganised } from '../server/ai/organiseStep';
import { buildVoiceContext, resolveVoiceStep } from '../server/ai/voiceContext';
import { slideWords } from '../server/ai/boardWriter';
import { translate } from '../server/i18n';
import { getElementBounds } from '../client/src/utils/canvasRenderer';
import { clearOf, resized, copiesOf, coverAfterFirstLine, coverFor, coversToShow, isCover, partOfSlide, sideBySide, standOut, throwIt } from '../client/src/utils/boardTools';
import { highlightFor, moveToRegion, restyleElement } from '../client/src/utils/voiceBoardOps';
import { cardSized } from '../client/src/utils/boardComposer';
import { greekFigures } from '../shared/mathText';
import { readingOrder } from '../shared/readingOrder';

const text = (id: string, x: number, y: number, words = 'Κείμενο', fontSize = 28): BoardElement => ({ id, kind: 'text', x, y, text: words, color: '#000', fontSize, createdAt: 1 });
const rect = (id: string, x: number, y: number, w: number, h: number): ShapeElement => ({ id, kind: 'shape', shapeType: 'rect', x1: x, y1: y, x2: x + w, y2: y + h, color: '#000', width: 3, createdAt: 1 });
const drawn = (id: string, spec: OrganisedSpec): DiagramElement => {
  const layout = layoutDiagram(spec, { lang: 'el' });
  return { id, kind: 'diagram', x: 300, y: 200, width: layout.width, height: layout.height, style: 'clean', color: '#000', spec, layout, createdAt: 1 };
};
const roomWith = (elements: BoardElement[]): RoomState =>
  ({ code: 'OR1', title: 'Μάθημα', pages: [{ id: 'p1', title: 'Διαφάνεια', background: 'white', elements, createdAt: 1 }], currentPageId: 'p1', students: [], waitingStudents: [], artifacts: [], confusionPins: [], questions: [], transcript: [], qaQuestions: [], pinnedWidgets: [], language: 'el' }) as unknown as RoomState;
const overlap = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

const SAMPLES: PlainForm[] = [
  { layout: 'table', title: 'Μίτωση και μείωση', columns: ['', 'Μίτωση', 'Μείωση'], rows: [['Διαιρέσεις', '1', '2'], ['Κύτταρα', '2 διπλοειδή', '4 απλοειδή'], ['Πού', 'σωματικά κύτταρα', 'γεννητικά όργανα']] },
  { layout: 'bar_chart', title: 'Πληθυσμός', columns: ['Πόλη', 'εκατ.'], rows: [['Αθήνα', '3,1'], ['Θεσσαλονίκη', '1,0'], ['Πάτρα', '0,2']] },
  { layout: 'line_chart', title: 'Θερμοκρασία', columns: ['Μήνας', 'Αθήνα', 'Λάρισα'], rows: [['Ιαν', '9', '5'], ['Απρ', '16', '14'], ['Ιουλ', '29', '27']], unit: '°C' },
  { layout: 'pie_chart', title: 'Αέρας', columns: [], rows: [['Άζωτο', '78'], ['Οξυγόνο', '21'], ['Άλλα', '1']], unit: '%' },
  { layout: 'number_line', title: '', columns: [], rows: [['(-2, 3]', 'A'], ['x > 5'], ['4']] },
  { layout: 'timeline', title: 'Επανάσταση', columns: [], rows: [['1821', 'Αρχίζει η Επανάσταση'], ['1827', 'Ναυμαχία του Ναυαρίνου'], ['1830', 'Ανεξαρτησία']] },
  { layout: 'concept_map', title: 'Ενέργεια', columns: [], rows: [['Κινητική', 'ταχύτητα', 'μάζα'], ['Δυναμική', 'ύψος'], ['Θερμότητα']] },
  { layout: 'venn', title: '', columns: [], rows: [['Α', '2, 4, 6, 8'], ['Β', '3, 6, 9']] },
];

test('every layout: no words on top of words, and it can be taken apart and put together again', () => {
  for (const form of SAMPLES) {
    const spec = organise(form);
    assert.ok(spec, form.layout);
    const layout = layoutDiagram(spec!, { lang: 'el' });
    assert.ok(layout.width > 60 && layout.width < 1500 && layout.height < 860, `${form.layout} ${layout.width}×${layout.height}`);
    const labels = layout.prims.filter((p) => p.t === 'label').map((p) => ({ p, b: primBounds(p) }));
    for (const [i, a] of labels.entries())
      for (const b of labels.slice(i + 1)) {
        const [m, n] = [a.b, b.b].map((r) => ({ x: r.minX + 1, y: r.minY + 2, w: r.maxX - r.minX - 2, h: r.maxY - r.minY - 4 }));
        assert.ok(!overlap(m, n), `${form.layout}: ${JSON.stringify(a.p)} on ${JSON.stringify(b.p)}`);
      }
    assert.deepEqual(organise(plainForm(spec!)), spec, form.layout);
    assert.ok(sanitizeDiagramSpec(JSON.parse(JSON.stringify(spec))), `${form.layout} comes back from the network`);
  }
});

test('numbers and intervals as they are written in Greek schools', () => {
  assert.equal(readNumber('3,5'), 3.5);
  assert.equal(readNumber('1.000.000'), 1000000);
  assert.equal(readNumber('45%'), 45);
  assert.equal(readNumber('−1/2'), -0.5);
  assert.equal(readNumber('πολλοί'), null);
  const open = readInterval('(−2, 3]')!;
  assert.ok(open.from?.at === -2 && open.to?.at === 3 && open.openFrom && !open.openTo);
  assert.ok(readInterval('x > 2') && !readInterval('το x'));
  assert.deepEqual(splitRow('α | β |γ').map((c) => c.trim()), ['α', 'β', 'γ']);
});

test('two things compared: their names stand over their own columns', () => {
  const spec = organise({ layout: 'table', columns: ['Μίτωση', 'Μείωση'], rows: ['Διαιρέσεις | 1 | 2', 'Κύτταρα | 2 | 4'] });
  assert.ok(spec?.type === 'table');
  assert.deepEqual(spec.type === 'table' && spec.head, ['', 'Μίτωση', 'Μείωση']);
});

test('what cannot be drawn honestly is refused', () => {
  assert.equal(organise({ layout: 'bar_chart', rows: [['Αθήνα', 'πολύ']] }), null);
  assert.equal(organise({ layout: 'table', rows: [] }), null);
  assert.equal(sanitizeOrganised({ type: 'chart', kind: 'bar', labels: ['a'], series: 'x' }, undefined), null);
});

test('one that is there gets rows, loses rows, and becomes another chart', () => {
  const table = organise(SAMPLES[0])!;
  const more = reorganise(table, { add: true, rows: ['Σκοπός | ανάπτυξη | αναπαραγωγή'] })!;
  assert.equal(plainForm(more).rows.length, 4);
  assert.equal(plainForm(reorganise(more, { remove: ['Κύτταρα'] })!).rows.length, 3);
  assert.equal(plainForm(reorganise(organise(SAMPLES[1])!, { layout: 'pie_chart' })!).layout, 'pie_chart');
});

test('a sentence that names a layout is not taken for a graph or a table of values', () => {
  for (const yes of ['κάνε ένα ραβδόγραμμα με τους βαθμούς', 'φτιάξε μια χρονογραμμή της επανάστασης', 'βάλε το διάστημα στον άξονα των πραγματικών αριθμών', 'κάνε έναν πίνακα που να συγκρίνει τη μίτωση με τη μείωση', 'draw a venn diagram', 'make a pie chart']) assert.ok(wantsOrganised(yes), yes);
  for (const no of ['κάνε πίνακα τιμών για την x²', 'πίνακα προσήμων της f', 'άνοιξε τον περιοδικό πίνακα', 'σβήσε τον πίνακα', 'σχεδίασε την x²']) assert.ok(!wantsOrganised(no), no);
});

test('Lumina: a new table, more rows in the one on the slide, and a clear word when it cannot', () => {
  const made = organiseStep({ kind: 'organise', layout: 'table', columns: ['Δεδομένα', 'Ζητούμενα'], rows: ['m = 2 kg | a', 'F = 10 N | '] }, roomWith([]));
  assert.ok(made.diagram?.spec.type === 'table' && !made.elementId);
  const room = roomWith([drawn('t1', organise(SAMPLES[0])!)]);
  const added = organiseStep({ kind: 'organise', add: true, rows: ['Σκοπός | ανάπτυξη | αναπαραγωγή'] }, room);
  assert.equal(added.elementId, 't1');
  assert.match(JSON.stringify(added.diagram?.spec), /Διαιρέσεις.*Σκοπός/);
  assert.equal(organiseStep({ kind: 'organise', layout: 'bar_chart', rows: ['Αθήνα | πολλοί'] }, roomWith([])).kind, 'none');
});

test('what a table says is seen by everything that reads the slide', () => {
  const spec = organise(SAMPLES[0])!;
  assert.match(slideWords(roomWith([drawn('t1', spec)])), /γεννητικά όργανα/);
  assert.equal(drawingWords({ type: 'forces' }, 'δυνάμεις σε κιβώτιο'), 'δυνάμεις σε κιβώτιο');
});

test('refs: what the step before made, and several items at once', () => {
  const room = roomWith([text('a', 100, 100, 'Τίτλος'), text('b', 100, 300, 'x = 2')]);
  const ctx = buildVoiceContext(room);
  const refs = [...ctx.elementRefs.entries()];
  const refOf = (id: string) => refs.find(([, v]) => v === id)![0];
  assert.equal(resolveVoiceStep({ kind: 'highlight_element', target: 'new', style: 'underline' } as VoiceAction, room, ctx).elementId, 'new');
  assert.deepEqual(resolveVoiceStep({ kind: 'clear_board', keep: [refOf('b')] } as VoiceAction, room, ctx).elementIds, ['b']);
  assert.equal(resolveVoiceStep({ kind: 'clear_board', keep: [refOf('b'), '#99'] } as VoiceAction, room, ctx).kind, 'none', 'one unknown ref: nothing is wiped');
  assert.equal(resolveVoiceStep({ kind: 'copy_element' } as VoiceAction, room, ctx).kind, 'none');
  assert.equal(resolveVoiceStep({ kind: 'cover', position: 'left' } as VoiceAction, room, ctx).kind, 'cover');
});

test('covers hide an item or part of the slide, and come off one by one', () => {
  const title = text('a', 100, 60);
  const one = coverFor(getElementBounds(title));
  const b = getElementBounds(title);
  assert.ok(isCover(one) && one.x1 < b.x && one.x2 > b.x + b.w && one.y2 > b.y + b.h);
  const two = coverFor(partOfSlide('bottom-right'), 0);
  assert.deepEqual([two.x1, two.y1, two.x2, two.y2], [800, 450, 1600, 900]);
  assert.deepEqual(partOfSlide('left'), { x: 0, y: 0, w: 800, h: 900 });
  const all = [two, title, one];
  assert.deepEqual(coversToShow(all, { which: 'next' }), [one]);
  assert.equal(coversToShow(all, { which: 'all' }).length, 2);
  assert.deepEqual(coversToShow(all, { id: 'a', box: b }), [one]);
  assert.deepEqual(coversToShow([title], {}), []);
});

test('a frame and a ring go round the item, a line goes under it or through it', () => {
  const box = { x: 200, y: 200, w: 300, h: 60 };
  const [frame, ring, under, through] = (['box', 'circle', 'underline', 'strike'] as const).map((s) => standOut(box, s, undefined) as ShapeElement);
  assert.ok(frame.shapeType === 'rect' && frame.x1 < 200 && frame.y2 > 260 && !frame.fillColor);
  // The corner of the box is inside the ellipse.
  const [rx, ry] = [(ring.x2 - ring.x1) / 2, (ring.y2 - ring.y1) / 2];
  assert.ok((150 / rx) ** 2 + (30 / ry) ** 2 < 1.35, 'close round it');
  assert.ok(under.y1 >= 260 && under.y1 === under.y2);
  assert.ok(through.y1 > 200 && through.y1 < 260);
});

test('a ring round a formula in notes stays between the lines over and under it', () => {
  const formula: BoardElement = { id: 'm', kind: 'math', x: 555, y: 233, latex: 'E = \\frac{V}{d}', color: '#000', fontSize: 24, createdAt: 1 };
  const box = getElementBounds(formula);
  const others = [{ x: 555, y: box.y - 72, w: 400, h: 62 }, { x: 555, y: box.y + box.h + 10, w: 400, h: 26 }, { x: 29, y: box.y - 5, w: 400, h: 60 }];
  const ring = standOut(box, 'circle', 'red', formula, others) as ShapeElement;
  assert.ok(ring.y1 >= box.y - 10 && ring.y2 <= box.y + box.h + 10, JSON.stringify([ring.y1, ring.y2, box]));
  // The formula itself, ten inside its card, is still in the ring.
  const [rx, ry] = [(ring.x2 - ring.x1) / 2, (ring.y2 - ring.y1) / 2];
  assert.ok(((box.w / 2 - 10) / rx) ** 2 + ((box.h / 2 - 10) / ry) ** 2 <= 1.02);
  // With room around it the ring is as wide as before.
  const edge = standOut({ x: 30, y: 200, w: 180, h: 60 }, 'circle', 'red', formula, []) as ShapeElement;
  assert.ok(Math.min(edge.x1, edge.x2) >= 0, 'a ring near the edge is whole');
  assert.deepEqual({ ...standOut(box, 'circle', 'red', formula, []), id: '', createdAt: 0 }, { ...standOut(box, 'circle', 'red', formula), id: '', createdAt: 0 });
});

test('copies stand beside the first, with the words inside a shape', () => {
  const box = rect('r', 200, 300, 160, 120);
  const inside = text('t', 240, 345, 'm');
  const far = text('f', 900, 100, 'Άλλο');
  const copies = copiesOf(box, [box, inside, far], 2, getElementBounds);
  assert.equal(copies.length, 4);
  assert.equal(new Set([...copies.map((c) => c.id), 'r', 't', 'f']).size, 7);
  const boxes = [box, ...copies.filter((c) => c.kind === 'shape')].map(getElementBounds);
  for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) assert.ok(!overlap(a, b));
});

test('something moved or made larger does not land on something else', () => {
  const title = text('t', 60, 60, 'Νόμος του Νεύτωνα');
  const middle = { ...text('m', 600, 420, 'Ήδη στη μέση του πίνακα') };
  const b = getElementBounds(title);
  const centred = { ...title, x: 800 - b.w / 2, y: 450 - b.h / 2 } as BoardElement;
  const at = clearOf(centred, title, [title, middle], getElementBounds);
  assert.ok(at.kind === 'text' && at.y === 60 && Math.abs(at.x + b.w / 2 - 800) < 1, 'across the middle, at its own height');
  assert.equal(clearOf(centred, title, [title], getElementBounds), centred, 'free: exactly where it was sent');
});

test('something made larger or moved does not go under the live panel, nor over the title', () => {
  const inSight = (el: BoardElement): boolean => { const b = getElementBounds(el); return !(b.x < 596 && b.y + b.h > 804) && b.x >= 0 && b.x + b.w <= 1600 && b.y >= 0 && b.y + b.h <= 900; };
  const drawing = { id: 'd', kind: 'diagram', x: 440, y: 130, width: 720, height: 640, spec: { type: 'geometry', points: [], segments: [] }, layout: { w: 720, h: 640, prims: [] }, createdAt: 1 } as unknown as BoardElement & { width: number };
  const title = text('t', 716, 39, 'Άσκηση 1');
  const bigger = (el: BoardElement, all: BoardElement[]) => resized(el, restyleElement(el, getElementBounds(el), { size: 'bigger' }), all, getElementBounds) as typeof drawing;
  const once = bigger(drawing, [drawing, title]);
  assert.ok(once.width > drawing.width && inSight(once) && !overlap(getElementBounds(once), getElementBounds(title)), JSON.stringify([once.x, once.y, once.width]));
  // Little room: it grows as much as there is, and says when there is none.
  const beside = text('b', 1200, 300, 'Μία μεγάλη εξήγηση δίπλα'), full = [text('u', 1180, 60, 'Πάνω δεξιά στη διαφάνεια'), beside, text('l', 1180, 700, 'Κάτω δεξιά στη διαφάνεια'), text('m', 1180, 500, 'Στη μέση δεξιά')];
  let at: BoardElement = drawing;
  for (let i = 0; i < 6; i++) {
    const next = bigger(at, [at, title, ...full]);
    assert.ok(inSight(next) && [title, ...full].every((o) => !overlap(getElementBounds(next), getElementBounds(o))));
    if (next === at) break;
    at = next;
    assert.ok(i < 5, 'it ends');
  }
  const low = clearOf(moveToRegion(title, getElementBounds(title), 'bottom-left'), title, [title], getElementBounds);
  assert.ok(inSight(low), 'bottom left: above the panel or beside it');
  const lab = { x: 540, y: 60, width: 1040, height: 660 }, large = cardSized(lab, 'bigger');
  assert.ok(large.width > lab.width && large.y + large.height <= 780, JSON.stringify(large));
  assert.ok(cardSized(large, 'bigger').width > large.width, 'said again: over the whole slide');
});

test('dice, coins, draws: a few are written, many become a chart', () => {
  const words = { dice: 'Ζάρι', heads: 'Κορώνα', tails: 'Γράμματα', sum: 'Άθροισμα', frequency: 'Συχνότητα', result: 'Αποτέλεσμα', throws: (n: number) => `${n} ρίψεις` };
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) % 100000) / 100000;
  const two = throwIt({ chance: 'dice', count: 2 }, words, random)!;
  assert.match(two.text!, /^[⚀-⚅] [⚀-⚅]\n[1-6] \+ [1-6] = \d+$/);
  const many = throwIt({ chance: 'dice', times: 600 }, words, random)!;
  assert.ok(many.spec?.type === 'chart');
  assert.equal(plainForm(many.spec as OrganisedSpec).rows.reduce((n, r) => n + Number(r[1]), 0), 600);
  assert.equal(throwIt({ chance: 'dice', count: 100 }, words, random)!.spec?.type, 'chart', '«ένα ζάρι εκατό φορές» heard as a hundred dice');
  assert.equal(plainForm(throwIt({ chance: 'dice', count: 2, times: 100 }, words, random)!.spec as OrganisedSpec).rows.length, 11);
  assert.match(throwIt({ chance: 'coin' }, words, random)!.text!, /^(Κορώνα|Γράμματα)$/);
  const draw = throwIt({ chance: 'number', from: 1, to: 5, count: 5 }, words, random)!.text!.split(', ');
  assert.equal(new Set(draw).size, 5, 'a draw gives each number once');
  assert.equal(throwIt({ chance: 'choice', options: ['Α', 'Β'] }, words, random)!.text!.length, 1);
  assert.equal(throwIt({ chance: 'choice' }, words, random), null);
});

test('every fixed reply of Lumina is said in Greek too', () => {
  const files = ['shared/voiceTools.ts', ...['voiceContext', 'voiceCommandEngine', 'organiseStep', 'boardWriter', 'diagramEngine', 'voiceToolEngines', 'voiceRulesEl', 'formulaEngine', 'plotRule'].map((f) => `server/ai/${f}.ts`)];
  const missing: string[] = [];
  for (const f of files)
    for (const m of readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').matchAll(/(?:reply|missing): '((?:[^'\\]|\\.)*)'|\|\| '((?:[^'\\]|\\.)*[.?])'/g)) {
      const said = (m[1] ?? m[2]).replace(/\\'/g, "'");
      if (/^[A-Z]/.test(said) && translate('el', said) === said) missing.push(`${f}: ${said}`);
    }
  assert.deepEqual(missing, []);
});

test('a formula keeps its place when it is changed', () => {
  const el: MathElement = { id: 'm', kind: 'math', x: 100, y: 100, latex: 'E=mc^2', color: '#000', fontSize: 40, createdAt: 1 } as MathElement;
  assert.ok(getElementBounds({ ...el, latex: 'E=\\frac{mc^2}{\\sqrt{1-v^2}}' }).h > getElementBounds(el).h);
});

test('sets of numbers with a rule are worked out; other sets stay as written', () => {
  const parts = (title: string, rows: string[][]) => { const v = organise({ layout: 'venn', title, rows }); assert.ok(v?.type === 'venn'); return v.parts; };
  // 12 and 18 were left out of the even numbers by whoever wrote the rows.
  const wrong = [['A', '2, 4, 6, 8, 10, 14, 16, 20'], ['B', '3, 6, 9, 12, 15, 18']];
  assert.deepEqual(parts('Even numbers and multiples of three up to 20', wrong)['01'], ['6', '12', '18']);
  assert.deepEqual(parts('', [['Άρτιοι έως το 10', '2, 4'], ['Πολλαπλάσια του 3', '3, 6, 9']]), { 0: ['2', '4', '8', '10'], '01': ['6'], 1: ['3', '9'] });
  assert.deepEqual(parts('', [['Διαιρέτες του 12', '1, 2, 3, 4, 6, 12'], ['Διαιρέτες του 8', '1, 2, 4']])['01'], ['1', '2', '4']);
  assert.deepEqual(parts('', wrong)['01'], ['6'], 'no rule named: nothing is added');
  assert.deepEqual(parts('Even numbers and multiples of three', [['A', '2, 5'], ['B', '3']])['0'], ['2', '5'], 'a set that breaks the rule is left alone');
});

test('a number line marks what was asked for, not every whole number', () => {
  const line = organise({ layout: 'number_line', rows: [...Array.from({ length: 11 }, (_, i) => [String(i - 5)]), ['A', '-2'], ['B', '3']] });
  assert.ok(line?.type === 'numberline');
  assert.deepEqual([line.points.map((p) => p.at), line.min, line.max], [[-2, 3], -5, 5]);
  const four = organise({ layout: 'number_line', rows: [['1'], ['2'], ['3'], ['4']] });
  assert.equal(four?.type === 'numberline' && four.points.length, 4);
});

test('hiding a solution leaves the question, and nothing of the solution shows', () => {
  const math = { id: 'm', kind: 'math', x: 653, y: 84, latex: '\\begin{aligned} x^2 - 5x + 6 &= 0 \\\\ (x-2)(x-3) &= 0 \\\\ x &= 2 \\quad \\text{ή} \\quad x = 3 \\end{aligned}', label: 'Εξίσωση δευτέρου βαθμού', color: '#000000', fontSize: 34, createdAt: 1 } as BoardElement;
  const b = getElementBounds(math);
  const cover = coverAfterFirstLine(math, b)!;
  assert.ok(cover.y1 > b.y + b.h * 0.35 && cover.y1 < b.y + b.h * 0.6, `${cover.y1} in ${b.y}+${b.h}`);
  assert.ok(cover.y2 >= b.y + b.h && cover.x2 >= b.x + b.w);
  // Two columns: the widest left side and the widest right side.
  assert.ok(b.w > 380, String(b.w));
  assert.equal(coverAfterFirstLine({ ...math, latex: 'x=2' } as BoardElement, b), null);
  // The lines are not equally tall: a plain question over a solution with fractions, and the other way round.
  const from = (latex: string) => { const el = { ...math, label: undefined, latex } as BoardElement; const box = getElementBounds(el); return (coverAfterFirstLine(el, box)!.y1 - box.y) / box.h; };
  assert.ok(from('2x = 1 \\\\ x = \\frac{\\frac{1}{2}}{\\frac{3}{4}}') < 0.42);
  assert.ok(from('x = \\frac{\\frac{1}{2}}{\\frac{3}{4}} \\\\ x = 1') > 0.62);
});

test('a formula with a name or fractions is gone over with the marker, several lines are framed', () => {
  const math = (latex: string, label?: string) => ({ id: 'm', kind: 'math', x: 300, y: 200, latex, label, color: '#000000', fontSize: 36, createdAt: 1 }) as BoardElement;
  const how = (el: BoardElement) => standOut(getElementBounds(el), 'marker', 'green', el).kind;
  assert.equal(how(math("f'(x) = 2x", 'Παράγωγος')), 'stroke');
  assert.equal(how(math('R = v_0\\sqrt{\\frac{2h}{g}}')), 'stroke');
  assert.equal(how(math('\\begin{aligned} x &= 1 \\\\ y &= 2 \\\\ z &= 3 \\end{aligned}')), 'shape');
});

test('a copy of something wide: the first moves over and the two stand side by side', () => {
  const wide = rect('r', 440, 130, 720, 640);
  const pair = sideBySide(wide, [wide], getElementBounds)!;
  assert.equal(pair.moved[0].id, 'r');
  const [a, c] = [...pair.moved, ...pair.copies].map(getElementBounds);
  assert.ok(!overlap(a, c) && a.x >= 0 && c.x + c.w <= 1600);
  assert.equal(sideBySide(rect('r', 100, 100, 900, 300), [], getElementBounds), null);
  // With a title and a note on the slide: both drawings smaller, on nothing else, above the live panel.
  const figure = { ...drawn('g', organise(SAMPLES[0])!), x: 440, y: 130, width: 720, height: 600 }, there = [text('t', 716, 39, 'Άσκηση 1'), text('n', 60, 60, 'Προσοχή')];
  const two = sideBySide(figure, [figure, ...there], getElementBounds)!, all = [...two.moved, ...two.copies, ...there].map(getElementBounds);
  for (const [i, x] of all.entries()) for (const y of all.slice(i + 1)) assert.ok(!overlap(x, y));
  assert.ok(two.moved[0].id === 'g' && all.slice(0, 2).every((b) => b.x >= 0 && b.x + b.w <= 1600 && (b.x > 620 || b.y + b.h <= 780)));
  // A slide full of other things has room for no copy.
  assert.equal(sideBySide(figure, [figure, ...[0, 1, 2, 3].map((i) => rect(`w${i}`, 20, 20 + i * 220, 1560, 200))], getElementBounds), null);
  // A drawing wider than half the slide becomes smaller, in proportion.
  const drawing = { ...drawn('d', organise(SAMPLES[0])!), x: 378, y: 130, width: 844, height: 640 };
  const smaller = sideBySide(drawing, [drawing], getElementBounds)!;
  const [d, e] = [...smaller.moved, ...smaller.copies].map(getElementBounds);
  assert.ok(!overlap(d, e) && d.x >= 0 && e.x + e.w <= 1600 && Math.abs(d.w / d.h - 844 / 640) < 0.02);
});

test('numbers on the number line, circles, angles and segments are drawn without the AI', () => {
  const room = roomWith([]);
  const points = (said: string, r = room) => { const s = exactRule(said, r)?.diagram?.spec; return s?.type === 'numberline' ? s.points.map((p) => p.at) : null; };
  assert.deepEqual(points('βάλε στον άξονα των αριθμών το μείον δύο και το τρία'), [-2, 3]);
  assert.deepEqual(points('σημείωσε στον άξονα των πραγματικών αριθμών τα σημεία -1, 0 και 2,5'), [-1, 0, 2.5]);
  assert.deepEqual(points('put minus two and three on the number line'), [-2, 3]);
  // One is there already: the new number goes on it; a new one is made only when asked.
  const with14 = roomWith([drawn('n1', organise({ layout: 'number_line', rows: [['1'], ['4']] })!)]);
  assert.deepEqual(points('βάλε και το πέντε στον άξονα των αριθμών', with14), [1, 4, 5]);
  assert.equal(exactRule('βάλε και το πέντε στον άξονα των αριθμών', with14)?.elementId, 'n1');
  assert.deepEqual(points('φτιάξε μια αριθμογραμμή με το 2', with14), [2]);
  const drawnBy = (said: string) => { const a = exactRule(said, room); return a && [a.tool, a.units ?? a.degrees, a.draw]; };
  assert.deepEqual(drawnBy('σχεδίασε έναν κύκλο με ακτίνα 3'), ['compass', 3, true]);
  assert.deepEqual(drawnBy('draw a circle with radius three and a half'), ['compass', 3.5, true]);
  assert.deepEqual(drawnBy('κάνε μια γωνία εξήντα μοιρών'), ['protractor', 60, true]);
  assert.deepEqual(drawnBy('σχεδίασε ευθύγραμμο τμήμα μήκους πέντε'), ['ruler', 5, true]);
  assert.equal(exactFrom('κύκλος με ακτίνα 3', room)?.units, 3);
  for (const more of ['σχεδίασε έναν κύκλο με κέντρο Ο και ακτίνα 3', 'σχεδίασε έναν κύκλο με ακτίνα 3 και μια χορδή', 'σχεδίασε έναν κύκλο με ακτίνα 30', 'ο κύκλος με ακτίνα 3 έχει εμβαδόν 9π', 'βάλε στον άξονα των αριθμών το διάστημα από μείον δύο έως τρία', 'βάλε στον άξονα των αριθμών το χ μεγαλύτερο του 2']) assert.equal(exactRule(more, room), null, more);
});

test('a marker covers the line and a little more, its round ends too', () => {
  for (const [w, h, one] of [[420, 92, true], [420, 40, false], [60, 92, true], [20, 60, false]] as const) {
    const m = highlightFor({ x: 100, y: 100, w, h }, 'yellow', 'm', one) as StrokeElement;
    const [a, b] = m.points, end = (m.width ?? 0) / 2;
    assert.ok(a.x <= b.x, `${w}`);
    assert.ok(a.x - end <= 100 && b.x + end >= 100 + w, `${w}x${h} covered`);
    if (w >= m.width!) assert.ok(a.x - end >= 90 && b.x + end <= 110 + w, `${w}x${h}: ${a.x - end} to ${b.x + end}`);
  }
});

test('Latin letters of a figure become the Greek ones, everywhere in the notes', () => {
  const b = (type: string, content: string) => ({ type, content });
  const out = greekFigures([b('text', 'Τρίγωνο ABC έχει πλευρές BC = α και γωνία C.'), b('math', '\\frac{BC}{\\sin A} = \\overline{AC} \\text{ στο ABC}'), b('text', 'Το D λείπει.')]);
  assert.deepEqual(out.map((x) => x.content), ['Τρίγωνο ΑΒΓ έχει πλευρές ΒΓ = α και γωνία Γ.', '\\frac{ΒΓ}{\\sin Α} = \\overline{ΑΓ} \\text{ στο ΑΒΓ}', 'Το D λείπει.']);
  const same = [b('text', 'Η χωρητικότητα C και το AC ρεύμα'), b('math', 'C = \\frac{Q}{V}')];
  assert.deepEqual(greekFigures(same), same);
});

test('the sides of a Greek triangle are α, β, γ', () => {
  const b = (type: string, content: string) => ({ type, content });
  const out = greekFigures([b('text', 'Σε κάθε τρίγωνο ΑΒΓ, όπου a, b, c οι πλευρές.'), b('math', 'a^2 = b^2 + c^2 - 2bc\\,\\operatorname{συν}A'), b('math', '\\operatorname{συν}A = \\frac{b^2 + c^2 - a^2}{2bc}'), b('text', 'Δίνονται b = 6 m, c = 8 m: a² = 52')]);
  assert.deepEqual(out.map((x) => x.content), ['Σε κάθε τρίγωνο ΑΒΓ, όπου α, β, γ οι πλευρές.', 'α^2 = β^2 + γ^2 - 2βγ\\,\\operatorname{συν}A', '\\operatorname{συν}A = \\frac{β^2 + γ^2 - α^2}{2βγ}', 'Δίνονται β = 6 m, γ = 8 m: α² = 52']);
  // An equation's coefficients, and notes where α is already an angle, stay as they are.
  const equation = [b('text', 'Η εξίσωση β΄ βαθμού'), b('math', 'ax^2 + bx + c = 0')];
  assert.deepEqual(greekFigures(equation), equation);
  const angle = [b('text', 'Τρίγωνο ΑΒΓ με γωνία α'), b('math', 'a + b > c')];
  assert.deepEqual(greekFigures(angle), angle);
});

test('a slide in columns is read column by column, a table or loose items by rows', () => {
  const at = (id: string, x: number, y: number, kind = 'text') => ({ el: { kind, id }, box: { x, y, w: 300, h: 40 } });
  const ids = (list: Array<{ el: { id: string } }>) => list.map((x) => x.el.id).join('');
  // The title stands over the first column, and the second column starts higher than the first formula.
  assert.equal(ids(readingOrder([at('d', 555, 85, 'math'), at('a', 29, 36), at('c', 29, 605, 'math'), at('b', 29, 127), at('e', 555, 167), at('p', 1100, 90, 'image'), at('f', 1080, 85), at('g', 1080, 200)])), 'abcdefpg');
  assert.equal(ids(readingOrder([at('a', 40, 100), at('b', 500, 100), at('c', 40, 200), at('d', 500, 200), at('e', 40, 300), at('f', 500, 302)])), 'abcdef');
  assert.equal(ids(readingOrder([at('b', 700, 110), at('a', 40, 100), at('c', 300, 400)])), 'abc');
});
