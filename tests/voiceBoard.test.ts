import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import type { BoardElement, BoardPage, DiagramElement, RoomState, VoiceAction } from '../shared/types';
import { layoutDiagram } from '../shared/diagram/layout';
import { applyPlot, emptyAxes } from '../shared/diagram/plot';
import { primBounds } from '../shared/diagram/layout';
import { sanitizeDiagramSpec } from '../shared/diagram/sanitize';
import { SCENE_KINDS, layoutScene, sanitizeScene } from '../shared/diagram/scene';
import { noteSentence, writeNotes } from '../server/ai/boardWriter';
import { latexToUnicode, pointDecimals, richTextToUnicode } from '../shared/latexUnicode';
import { findScene } from '../shared/diagram/scenes';
import { blankAnswer, formulaKey, formulaLabel } from '../shared/mathText';
import { finalSigmas } from '../shared/greekText';
import { lessonSpeech } from '../shared/addressee';
import { composeNotes, findOpenSpot, formulasApart, nextLineSpot } from '../client/src/utils/boardComposer';
import { getElementBounds, mathBoxSize, wrapTextToWidth } from '../client/src/utils/canvasRenderer';
import { restyleElement } from '../client/src/utils/voiceBoardOps';
import { newInstrument } from '../client/src/utils/instruments';
import { typedIndices } from '../shared/mathText';
import { wrapTextToWidth } from '../client/src/utils/canvasRenderer';
import { columnNotes, columnSize, drawingToCome, drawnApart, graphFor, leftColumn, newNotes, onlyNamesUnit, overWhich, placeDrawing, redrawn, remarksBeside, underSpot, viewCenter, wordsFirst, writtenJustNow, writtenSize } from '../client/src/utils/voiceBoard';
import { meansExisting, plotFrom, plotRule, tangentNotGuessed, touchPoint } from '../server/ai/plotRule';
import { interpretVoiceCommand, tidySteps } from '../server/ai/voiceCommandEngine';
import { setJsonAIForTests } from '../server/ai/providerRunner';
import { applyNoteOps } from '../server/ai/liveNotesEngine';
import { renderLiveNotesPages } from '../server/liveNotesLayout';
import { elementBox } from '../server/ai/voiceContext';

const textAt = (id: string, x: number, y: number, text = 'Κάποιο κείμενο στον πίνακα', createdAt = 1): BoardElement => ({ id, kind: 'text', x, y, text, color: '#000', fontSize: 28, createdAt });
const graphOn = (id: string, functions: string[] | undefined, createdAt = 1): DiagramElement => {
  const spec = applyPlot(null, { functions }).spec;
  const layout = layoutDiagram(spec, { lang: 'el' });
  return { id, kind: 'diagram', x: 400, y: 200, width: Math.round(layout.width * 1.2), height: Math.round(layout.height * 1.2), style: 'clean', color: '#000', spec, layout, createdAt };
};
const roomWith = (elements: BoardElement[]): RoomState =>
  ({ code: 'VB1', title: 'Μάθημα', pages: [{ id: 'p1', title: 'Διαφάνεια', background: 'white', elements, createdAt: 1 }], currentPageId: 'p1', students: [], waitingStudents: [], artifacts: [], confusionPins: [], questions: [], transcript: [], qaQuestions: [], language: 'el' }) as unknown as RoomState;
const crosses = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test('a drawing goes in the middle of what the teacher sees, and beside what is there', () => {
  const layout = layoutDiagram(emptyAxes(), { lang: 'el' });
  const at = placeDrawing(layout, [], viewCenter(undefined))!;
  assert.ok(Math.abs(at.x + (layout.width * at.scale) / 2 - 800) < 3 && Math.abs(at.y + (layout.height * at.scale) / 2 - 450) < 3);
  assert.ok(at.scale > 1.2, 'large enough to read from the back');
  const left = placeDrawing(layout, [], viewCenter({ x: 0, y: 0, w: 900, h: 900 }))!;
  assert.ok(left.x < at.x);
  const work = textAt('t', 500, 420, 'Μια γραμμή που βρίσκεται ακριβώς στη μέση του πίνακα');
  const beside = placeDrawing(layout, [work], viewCenter(undefined))!;
  assert.ok(!crosses({ x: beside.x, y: beside.y, w: layout.width * beside.scale, h: layout.height * beside.scale }, elementBox(work)!));
  const full = Array.from({ length: 16 }, (_, i) => textAt(`f${i}`, (i % 2) * 800 + 20, 20 + Math.floor(i / 2) * 110, 'Γραμμή μετά από γραμμή ώσπου να γεμίσει όλος ο πίνακας'));
  assert.equal(placeDrawing(layout, full, viewCenter(undefined)), null, 'no room: the caller makes a slide');
  // Live: an inclined plane was squeezed between three formulas and their words, too small to be read.
  const line = (id: string, x: number, y: number, words: string) => ({ id, kind: 'text' as const, x, y, text: words, color: '#000', fontSize: 32, createdAt: 0 }), five = 'words of an explanation that goes on\nand on for some lines more\nas they do';
  const page = [0, 1, 2].flatMap((i) => [line(`f${i}`, 60, 110 + i * 230, 'sin²θ + cos²θ = 1'), line(`w${i}`, 760, 90 + i * 230, `${five}\n${five}`.slice(0, 160))]), small = placeDrawing({ width: 760, height: 640 }, page, viewCenter(undefined));
  assert.ok(!small || small.scale * 760 >= 460, JSON.stringify(small));
});

test('lines of writing go under one another', () => {
  const written = (el: BoardElement) => el.id.startsWith('vtx-');
  const first = nextLineSpot([], 500, 60, written)!;
  assert.ok(Math.abs(first.x + 250 - 800) < 2 && first.y < 120);
  const second = nextLineSpot([textAt('vtx-1', first.x, first.y)], 500, 60, written)!;
  assert.equal(second.x, first.x);
  assert.ok(second.y > first.y + 30);
  assert.equal(findOpenSpot([textAt('all', 0, 0)], 1700, 100), null);
});

test('a function goes on the graph that is there: same item, axes in the same place', () => {
  const axes = graphOn('g1', undefined);
  assert.equal(graphFor([axes, graphOn('g2', ['x'], 5)], {})!.id, 'g2');
  assert.equal(graphFor([axes, graphOn('g2', ['x'], 5)], { touchedId: 'g1' })!.id, 'g1');
  const plotted = applyPlot(axes.spec as never, { functions: ['y = x^2'] });
  const next = redrawn(axes, plotted.spec, 'el');
  assert.equal(next.id, 'g1');
  assert.equal((next.spec as { curves: unknown[] }).curves.length, 1);
  const origin = (el: DiagramElement) => {
    const lines = el.layout.prims.filter((p) => p.t === 'line' && p.arrow === 'end') as Array<{ x1: number; y1: number; x2: number; y2: number }>;
    const k = el.width / el.layout.width;
    return [el.x + lines.find((l) => l.x1 === l.x2)!.x1 * k, el.y + lines.find((l) => l.y1 === l.y2)!.y1 * k];
  };
  const [a, b] = [origin(axes), origin(next)];
  assert.ok(Math.abs(a[0] - b[0]) < 3 && Math.abs(a[1] - b[1]) < 3, `${a} ${b}`);
});

test('spoken plots are read at once, in both languages', () => {
  const room = roomWith([graphOn('g1', ['x^2'])]);
  const read = (s: string) => plotRule(s, room);
  assert.deepEqual(read('draw an x and y axis'), { kind: 'plot' });
  assert.deepEqual(read('σχεδίασε άξονες χι και ψι'), { kind: 'plot' });
  assert.deepEqual(read('draw the function x squared on the existing graph')?.functions, ['y = x^2']);
  assert.deepEqual(read('σχεδίασε την χι τετράγωνο στους ίδιους άξονες')?.functions, ['y = x^2']);
  assert.deepEqual(read('σχεδίασε ημίτονο χι πάνω στο γράφημα που έφτιαξες')?.functions, ['y = sin(x)']);
  assert.equal(read('draw x squared in a new graph')?.fresh, true);
  assert.deepEqual(read('σχεδίασε την χι τετράγωνο και την χι στον κύβο')?.functions, ['y = x^2', 'y = x^3']);
  assert.equal(read('σχεδίασε την εφαπτομένη στο ένα')?.at, '1');
  assert.equal(read('σχεδίασε την παράγωγό της')?.derivative, true);
  for (const other of ['σχεδίασε ένα τρίγωνο', 'draw a circle', 'βάλε χρονόμετρο 5 λεπτά', 'draw forces on a box', 'κάνε το α 3']) assert.equal(read(other), null, other);
  assert.equal(plotFrom('την παράγωγό της', false), null, 'nothing to take the derivative of');
  assert.ok(meansExisting('βάλε ένα σημείο στο ίδιο γράφημα') && !meansExisting('σχεδίασε σε νέο γράφημα το x'));
});

test('a line said with its equation goes on the graph, however it is said', () => {
  const room = roomWith([graphOn('g1', ['x^2-4*x+3'])]);
  const read = (s: string) => plotRule(s, room)?.functions?.[0].replace(/ /g, '');
  for (const [said, want] of [
    ['add the line y equals x minus 1 to the same graph', 'y=x-1'],
    ['add the graph of y equals 2x plus 1', 'y=2x+1'],
    ['add the function f of x equals x cubed to the same axes', 'y=x^3'],
    ['add y equals negative x plus 4 to it', 'y=-x+4'],
    ['draw the line x equals 2 on the same graph', 'x=2'],
    ['πρόσθεσε στο γράφημα την y ίσον 2 χ συν 1', 'y=2x+1'],
    ['σχεδίασε στους ίδιους άξονες την παραβολή ψ ίσον χ τετράγωνο', 'y=x^2'],
    ['πρόσθεσε την ευθεία χ ίσον 2', 'x=2'],
  ]) assert.equal(read(said), want, said);
  assert.equal(read('βάλε χ ίσον 2'), undefined, 'may be a place on the graph');
});

test('points that are marked already are found again, not denied', () => {
  const once = applyPlot(null, { functions: ['x^2-4x+3', 'x-1'], find: ['intersections'] }, 'en');
  assert.deepEqual(once.added.slice(-2), ['(1, 0)', '(4, 3)']);
  const twice = applyPlot(once.spec, { find: ['intersections'] }, 'en');
  assert.deepEqual([twice.added, twice.trouble, twice.spec.points?.length], [['(1, 0)', '(4, 3)'], [], 2]);
  assert.equal(applyPlot(null, { functions: ['x^2+1'], find: ['roots'] }, 'en').trouble.length, 1, 'none is still said when there is none');
});

test('«γράψε από κάτω» goes under the drawing, clear of the live panel', () => {
  const layout = layoutDiagram(applyPlot(null, { functions: ['4+2*x'] }, 'el').spec, { lang: 'el' });
  const at = placeDrawing(layout, [], { x: 800, y: 450 })!;
  const graph = { ...graphOn('g1', ['x']), x: at.x, y: at.y, width: layout.width * at.scale, height: layout.height * at.scale } as DiagramElement;
  const note = textAt('t1', 40, 40);
  assert.equal(overWhich('γράψε από κάτω πόσο είναι το διάστημα', [note, graph])?.id, 'g1');
  assert.equal(overWhich('γράψε από κάτω πόσο είναι το διάστημα', [note, graph], 't1')?.id, 't1', 'the one last touched');
  assert.equal(overWhich('write the answer below the graph', [graph, note])?.id, 'g1');
  assert.equal(overWhich('γράψε τον τύπο της ορμής', [note, graph]), undefined);
  const { w, h } = writtenSize('Διάστημα στα πρώτα 3 δευτερόλεπτα: Δx = [4t + t²]₀³ = 12 + 9 = 21 m', undefined, 66, 24);
  const spot = underSpot([note, graph], graph, w, h);
  assert.ok(spot && spot.y >= graph.y + graph.height && spot.y + h <= 900 && spot.x >= 600, JSON.stringify([spot, graph.y + graph.height, w, h]));
});

test('where it goes is not part of what is written', async () => {
  const room = roomWith([graphOn('g1', ['x'])]);
  for (const [said, want] of [
    ['γράψε από κάτω εμβαδόν ίσον 21 μέτρα', 'Εμβαδόν ίσον 21 μέτρα'],
    ['γράψε κάτω από το γράφημα η κλίση είναι σταθερή', 'Η κλίση είναι σταθερή'],
    ['write below the graph the slope is constant', 'The slope is constant'],
    ['write below zero degrees water freezes', 'Below zero degrees water freezes'],
  ]) {
    const { steps } = await interpretVoiceCommand({ text: said, room, language: /^\w/.test(said) ? 'en' : 'el' } as never);
    assert.deepEqual([steps[0].kind, steps[0].text], ['write_on_board', want], said);
  }
});

test('only the unit’s own name is not a setting that was missed', () => {
  const unit = 'για τον νόμο ταχύτητας τον μηχανισμό αντίδρασης της ενότητας 3.3';
  assert.ok(onlyNamesUnit(unit, 'βάλε και ένα πείραμα που να ταιριάζει'));
  assert.ok(!onlyNamesUnit(unit, 'βάλε ένα πείραμα για τον νόμο ταχύτητας'));
  assert.ok(!onlyNamesUnit('με μάζα 2 kg', 'άνοιξε το με αυτά τα νούμερα'), 'a value is never passed over in silence');
});

test('the engine: a plot needs no AI, and a change goes to the drawing that is there', async () => {
  const room = roomWith([graphOn('g1', undefined)]);
  const plot = await interpretVoiceCommand({ text: 'draw the function x squared on the existing graph', room });
  assert.deepEqual([plot.source, plot.steps[0].kind, plot.steps[0].functions], ['rules', 'plot', ['y = x^2']]);
  let prompt = '';
  setJsonAIForTests(async (p) => {
    prompt = p.userPrompt;
    return p.systemPrompt.includes('You are Lumina')
      ? { raw: { steps: [{ kind: 'draw_diagram', text: 'a red dot at the top of the existing diagram' }] }, providerUsed: 'test' }
      : { raw: { diagram: { type: 'geometry', points: [{ name: 'A', x: 0, y: 0 }, { name: 'B', x: 3, y: 0 }], segments: [{ from: 'A', to: 'B' }] } }, providerUsed: 'test' };
  });
  try {
    const changed = await interpretVoiceCommand({ text: 'on the existing diagram put a mark at the top and make it red', room });
    assert.equal(changed.steps[0].elementId, 'g1');
    assert.ok(prompt.includes('Current diagram'));
  } finally {
    setJsonAIForTests(null);
  }
});

test('the laws of thermodynamics are shown without AI; anything else is put together from parts', async () => {
  const room = roomWith([textAt('vtx-1', 50, 50, '1ος νόμος: Q = ΔU + W')]);
  const ready = findScene('τους τρεις πρώτους νόμους της θερμοδυναμικής', 'el')!;
  assert.equal(ready.panels.length, 3);
  assert.equal(findScene('ο δεύτερος νόμος του Νεύτωνα', 'el')!.panels.length, 1);
  assert.equal(findScene('ο νόμος της παγκόσμιας έλξης του Νεύτωνα', 'el'), null);
  assert.equal(findScene('ο νόμος του Ωμ', 'el'), null);
  let slow = 0;
  let asked = '';
  setJsonAIForTests(async (p) => {
    if (p.systemPrompt.includes('ready-made parts')) {
      asked = p.userPrompt;
      return { raw: { title: 'Ο κύκλος του νερού', panels: [{ title: 'Εξάτμιση', caption: '', parts: [{ kind: 'sun', x: 20, y: 15 }, { kind: 'cloud', x: 70, y: 15 }, { kind: 'beaker', x: 50, y: 55, level: 50 }, { kind: 'dragon', x: 1, y: 1 }] }], reply: '' }, providerUsed: 'test' };
    }
    return { raw: { steps: [{ kind: 'visualise', text: p.userPrompt.includes('οπτικοποίησέ τους') ? 'οι τρεις πρώτοι νόμοι της θερμοδυναμικής' : 'τι παθαίνει το νερό στη φύση' }] }, providerUsed: 'test' };
  });
  try {
    const them = await interpretVoiceCommand({ text: 'οπτικοποίησέ τους', room, onSlow: () => slow++ });
    assert.equal(them.steps[0].kind, 'visualise');
    assert.equal((them.steps[0].diagram!.spec as { panels: unknown[] }).panels.length, 3);
    const water = await interpretVoiceCommand({ text: 'δείξε μας παραστατικά τι παθαίνει το νερό στη φύση', room, onSlow: () => slow++ });
    const spec = water.steps[0].diagram!.spec as { type: string; panels: Array<{ parts: Array<{ kind: string; level?: number }> }> };
    assert.deepEqual([spec.type, spec.panels[0].parts.map((p) => p.kind)], ['scene', ['sun', 'cloud', 'beaker']]);
    assert.equal(spec.panels[0].parts[2].level, 0.5);
    assert.ok(asked.includes('Q = ΔU + W'), 'it sees what is on the slide');
    assert.ok(slow >= 2, 'the longer time is asked for');
  } finally {
    setJsonAIForTests(null);
  }
});

test('in a picture no two pieces of writing meet, and everything stays inside', () => {
  const kinds = SCENE_KINDS.filter((k) => !['arrow', 'line', 'wave', 'text'].includes(k));
  const crowded = sanitizeDiagramSpec({ type: 'scene', panels: [0, 1, 2, 3].map((n) => ({ title: 'Τίτλος', caption: 'Μια λεζάντα που εξηγεί την εικόνα', parts: kinds.slice(n * 11, n * 11 + 11).map((kind, i) => ({ kind, x: 12 + (i % 4) * 25, y: 12 + Math.floor(i / 4) * 22, h: 11, text: 'λέξη εδώ', expr: kind === 'graph' ? 'x^2' : undefined })) })) })!;
  for (const spec of [crowded, findScene('laws of thermodynamics', 'en')!, findScene('νόμοι του Νεύτωνα', 'el')!, findScene('οι καταστάσεις της ύλης', 'el')!]) {
    const layout = layoutDiagram(spec, { lang: 'el' });
    const labels = layout.prims.filter((p) => p.t === 'label').map((p) => ({ p, b: primBounds(p) }));
    for (const [i, a] of labels.entries()) {
      assert.ok(a.b.x1 > -2 && a.b.y1 > -2 && a.b.x2 < layout.width + 2 && a.b.y2 < layout.height + 2, JSON.stringify(a.p));
      for (const b of labels.slice(i + 1)) assert.ok(!(a.b.x1 + 1 < b.b.x2 && b.b.x1 + 1 < a.b.x2 && a.b.y1 + 3 < b.b.y2 && b.b.y1 + 3 < a.b.y2), `${JSON.stringify(a.p)} on ${JSON.stringify(b.p)}`);
    }
  }
  assert.equal(sanitizeDiagramSpec({ type: 'scene', panels: [{ parts: [{ kind: 'dragon', x: 1, y: 1 }] }] }), null);
});

test('notes: full, with real symbols, and without what is already on the slide', async () => {
  const room = roomWith([{ id: 'vmath-1', kind: 'math', x: 0, y: 0, latex: "(x^2)' = 2x", color: '#000', fontSize: 30, createdAt: 1 }]);
  setJsonAIForTests(async (p) =>
    p.systemPrompt.includes('You are Lumina')
      ? { raw: { steps: [{ kind: 'write_notes', text: 'παράγωγοι' }] }, providerUsed: 'test' }
      : { raw: { title: 'Η παράγωγοσ', blocks: [{ type: 'text', content: 'Η παράγωγοσ στο $x_0$ είναι η κλίση.' }, { type: 'math', content: "(x^2)'=2x" }, { type: 'math', content: '$(\\sin x)\' = \\cos x$' }, { type: 'bullet', content: '• Προσοχή' }], reply: '' }, providerUsed: 'test' }
  );
  try {
    const { steps } = await interpretVoiceCommand({ text: 'γράψε μου αναλυτικές σημειώσεις και μεθοδολογία για τις παραγώγους παρακαλώ πολύ', room });
    const notes = steps[0].notes!;
    assert.equal(notes.title, 'Η παράγωγος');
    assert.equal(notes.blocks[0].content, 'Η παράγωγος στο x₀ είναι η κλίση.');
    assert.equal(newNotes(notes.blocks, room.pages[0].elements).length, 3);
    assert.ok(notes.blocks[2].content.includes('\\ημ'));
    assert.equal(notes.blocks[3].content, 'Προσοχή');
  } finally {
    setJsonAIForTests(null);
  }
});

test('an exercise ends at "=", without a label that repeats it', () => {
  for (const [from, to] of [['\\int x\\,dx = ?', '\\int x\\,dx ='], ['a = \\ldots', 'a ='], ['x = 5', 'x = 5'], ['a = \\text{;}', 'a =']]) assert.equal(blankAnswer(from), to);
  assert.equal(formulaLabel('Ολοκλήρωμα ln(x) + tan(x)'), undefined);
  assert.equal(formulaLabel('Κινητική ενέργεια'), 'Κινητική ενέργεια');
  assert.equal(formulaKey('\\int \\left(x\\right)\\,dx ='), formulaKey('\\int (x) dx'));
  assert.equal(finalSigmas('παράγωγοσ και σ, σ.Δ. ο αριθμόσ.'), 'παράγωγος και σ, σ.Δ. ο αριθμός.');
});

test('the same thing said twice by the live voice is written once', () => {
  const now = 1_000_000;
  const el = { ...textAt('vtx-1', 0, 0, 'Πρώτος νόμος:\nQ = ΔU + W'), createdAt: now - 3000 };
  assert.equal(writtenJustNow([el], { text: 'Πρώτος νόμος: Q = ΔU + W' }, now)?.id, 'vtx-1');
  assert.equal(writtenJustNow([el], { text: 'Πρώτος νόμος: Q = ΔU + W' }, now + 60_000), undefined);
});

test('what was asked of Lumina is not lesson talk', () => {
  assert.equal(lessonSpeech('Γράψε τρία ολοκληρώματα για εξάσκηση.', true), '');
  assert.equal(lessonSpeech('Η παράγωγος είναι η κλίση της εφαπτομένης. Γράψε τον ορισμό στον πίνακα.', true), 'Η παράγωγος είναι η κλίση της εφαπτομένης.');
  assert.equal(lessonSpeech('Γράψε τρία ολοκληρώματα για εξάσκηση.', false), 'Γράψε τρία ολοκληρώματα για εξάσκηση.');
});

test('live notes: nothing that is on the board already, and never over it', () => {
  const doc = { title: '', sections: [{ id: 's1', heading: 'Ολοκληρώματα', points: [], formulas: [] }] };
  const { doc: next } = applyNoteOps(doc, [
    { op: 'add_formula', section: 1, latex: '\\int (\\ln x + \\tan x)\\,dx' },
    { op: 'add_formula', section: 1, latex: '\\int x dx' },
    { op: 'add_point', section: 1, text: 'Η παράγωγοσ της σταθερής είναι μηδέν' },
  ], { formulas: ['\\int \\left(\\ln x + \\εφ x\\right) dx ='], texts: [] });
  assert.deepEqual(next.sections[0].formulas, ['\\int x dx']);
  assert.deepEqual(next.sections[0].points, ['Η παράγωγος της σταθερής είναι μηδέν']);

  const long = { title: 'Μάθημα', sections: [1, 2, 3].map((n) => ({ id: `s${n}`, heading: `Ενότητα ${n}`, points: Array.from({ length: 5 }, (_, i) => `Σημείωση ${n}.${i}: μια πλήρης πρόταση που χρειάζεται δύο γραμμές για να χωρέσει στη στήλη`), formulas: [] })) };
  const mine = textAt('vtx-9', 300, 330, 'Κάτι που έγραψε η Λούμινα στη μέση');
  const page: BoardPage = { id: 'page-live-1', title: '', background: 'white', elements: [mine], createdAt: 1 };
  const pages = renderLiveNotesPages(long, [page], { language: 'el' });
  assert.ok(pages[0].elements.some((el) => el.id === 'vtx-9'));
  for (const el of pages[0].elements) if (el.id !== 'vtx-9' && el.kind === 'text') assert.ok(!crosses(elementBox(el)!, elementBox(mine)!), (el as { text: string }).text);
});

const _typed: VoiceAction['kind'][] = ['plot', 'visualise', 'write_notes'];
void _typed;

test('names on a graph stand clear of the curves and of each other', () => {
  let spec = applyPlot(null, { functions: ['x^2'] }, 'el').spec;
  for (const change of [{ derivative: true }, { tangentAt: '1' }, { find: ['intersections' as const] }]) spec = applyPlot(spec, change, 'el').spec;
  const { prims } = layoutDiagram(spec, { lang: 'el' });
  const names = prims.filter((p) => p.t === 'label' && p.size > 15).map((p) => ({ p, b: primBounds(p) }));
  const onCurve = prims.flatMap((p) => (p.t === 'poly' ? p.pts : []));
  for (const [i, { p, b }] of names.entries()) {
    assert.equal(onCurve.filter(([x, y]) => x > b.x1 && x < b.x2 && y > b.y1 + 4 && y < b.y2 - 4).length, 0, JSON.stringify(p));
    for (const o of names.slice(i + 1)) assert.ok(b.x2 <= o.b.x1 || o.b.x2 <= b.x1 || b.y2 <= o.b.y1 || o.b.y2 <= b.y1, JSON.stringify([p, o.p]));
  }
  assert.ok(prims.some((p) => p.t === 'label' && p.text.replace(/\\ | |\$/g, '') === '(2,4)'), 'whole numbers with a comma');
});

test('a sentence that holds an equation is written as a sentence', async () => {
  setJsonAIForTests(async () => ({ raw: { steps: [{ kind: 'write_on_board', text: '1ος νόμος: Q = ΔU + W' }] }, providerUsed: 'test' }));
  try {
    const { steps } = await interpretVoiceCommand({ text: 'γράψε στον πίνακα αναλυτικά τον πρώτο νόμο της θερμοδυναμικής με τον τύπο του', room: roomWith([]) });
    assert.deepEqual([steps[0].kind, steps[0].text], ['write_on_board', '1ος νόμος: Q = ΔU + W']);
  } finally {
    setJsonAIForTests(null);
  }
});

test('a line that touches the curve is its tangent, worked out by the app and not by the AI', () => {
  const said = 'βάλε στο ίδιο και μια ευθεία που να την ακουμπάει μόνο στο σημείο με x ίσο με 2';
  const room = roomWith([graphOn('g1', ['x^2'])]);
  assert.deepEqual(plotRule(said, room), { kind: 'plot', at: '2' });
  assert.equal(touchPoint('add a line that just touches it at x = -1'), '-1');
  assert.equal(touchPoint('βάλε μια ευθεία από το 1 στο 2'), null);
  const guess: VoiceAction = { kind: 'plot', functions: ['y = 2*x - 2'] };
  assert.deepEqual(tangentNotGuessed(guess, said, room), { kind: 'plot', at: '2' });
  assert.deepEqual(tangentNotGuessed(guess, said, roomWith([])), guess, 'no curve to touch');
  assert.deepEqual(tangentNotGuessed(guess, 'σχεδίασε την ψι ίσον 2 χι μείον 2 που την ακουμπάει στο 1', room), guess, 'the line was given');
  const other: VoiceAction = { kind: 'plot', functions: ['y = x^2'] };
  assert.deepEqual(tangentNotGuessed(other, said, room), other);
  // And it really touches: y = 4x - 4.
  const graph = room.pages[0].elements[0] as DiagramElement;
  const line = (applyPlot(graph.spec, { tangentAt: '2' }).spec as { curves: Array<{ tangent?: boolean; expr?: string }> }).curves.find((c) => c.tangent)!;
  const [m, c] = [...line.expr!.matchAll(/\((-?[\d.]+)\)/g)].map((q) => Number(q[1]));
  assert.ok(Math.abs(m - 4) < 1e-6 && Math.abs(c + 4) < 1e-6, line.expr);
});

test('a place nobody asked for is dropped, so that exercises go one under the other', () => {
  const steps = (['left', 'center', 'right'] as const).map((position): VoiceAction => ({ kind: 'write_formula', latex: '\\int x\\,dx=', position }));
  assert.ok(tidySteps(steps, 'γράψε τρία ολοκληρώματα για εξάσκηση').every((s) => !('position' in s)));
  assert.equal(tidySteps(steps, 'γράψε τρία ολοκληρώματα δίπλα δίπλα')[0].position, 'left');
  assert.equal(tidySteps(steps, 'write three integrals side by side')[2].position, 'right');
  const move: VoiceAction = { kind: 'move_element', elementId: 'a', position: 'left' };
  assert.deepEqual(tidySteps([move], 'βάλ’ το εκεί'), [move]);
});

test('a bent path is one curve, and words stand clear of the edges of boxes', () => {
  const scene = sanitizeScene({ panels: [
    { title: 'Φως', parts: [{ kind: 'arrow', x: 5, y: 15, bendX: 50, bendY: 20, x2: 92, y2: 55, text: 'φως' }] },
    { title: 'Αέριο', parts: [{ kind: 'box', x: 50, y: 35, w: 34, h: 26, text: 'Αέριο' }, { kind: 'arrow', x: 15, y: 35, x2: 33, y2: 35, text: 'Q = 500 J' }, { kind: 'arrow', x: 67, y: 35, x2: 86, y2: 35, text: 'W = 200 J' }] },
  ] })!;
  assert.equal(scene.panels[0].parts[0].bendX, 50);
  const prims = layoutScene(scene);
  const path = prims.find((p) => p.t === 'poly' && p.arrow === 'end');
  assert.ok(path && path.t === 'poly' && path.pts.length > 20);
  const gas = prims.find((p) => p.t === 'rect' && Boolean(p.fill) && p.w === 34 * 4);
  assert.ok(gas && gas.t === 'rect');
  for (const l of prims) {
    if (l.t !== 'label' || !/^[QW] =/.test(l.text)) continue;
    const w = l.text.length * l.size * 0.5;
    assert.ok(l.x + w / 2 <= gas.x + 4 || l.x - w / 2 >= gas.x + gas.w - 4, `${l.text} is outside the box`);
  }
  const half = sanitizeScene({ panels: [{ title: 'α', parts: [{ kind: 'arrow', x: 5, y: 15, bendX: 50, x2: 92, y2: 55 }] }] })!;
  assert.ok(!('bendX' in half.panels[0].parts[0]), 'half a point is no point');
});

test('the first three laws are the ready picture however long the request, and only the laws named are drawn', () => {
  const long = 'Οι τρεις πρώτοι νόμοι της θερμοδυναμικής: πρώτος νόμος διατήρηση της ενέργειας Q = ΔU + W, δεύτερος νόμος η θερμότητα πάει από το θερμό στο ψυχρό, τρίτος νόμος το απόλυτο μηδέν δεν φτάνεται';
  assert.equal(findScene(long, 'el')?.panels.length, 3);
  assert.equal(findScene('ένα παράδειγμα από την καθημερινή ζωή για τον δεύτερο νόμο της θερμοδυναμικής με ένα ψυγείο στην κουζίνα και το δωμάτιο γύρω του', 'el'), null);
});

test('in notes a formula with limits gets a line of its own, a short one stays in the sentence', () => {
  assert.deepEqual(noteSentence('Η παράγωγος $f\'(x)$ είναι όριο: $\\lim_{h\\to 0}\\frac{f(x+h)-f(x)}{h}$. Δείχνει τον ρυθμό μεταβολής.').map((p) => p.math), [false, true, false]);
  assert.equal(noteSentence('Η κλίση είναι $f\'(x)$ και $\\Delta x = 8$.').length, 1);
  assert.equal(noteSentence('$\\int_{t_1}^{t_2} v\\,dt$')[0].math, true);
  // The unit stays with its formula; an ordinary short word does not go with it.
  const sum = '$\\frac{1}{2} \\cdot 2 \\cdot 14^2 = \\frac{1}{2} \\cdot 392 = 196$';
  const split = noteSentence(`Then ${sum} J, so the energy is kept.`);
  assert.deepEqual([split.length, split[1].s.endsWith('= 196\\ \\text{J}'), split[2].s], [3, true, 'so the energy is kept.']);
  assert.equal(noteSentence(`${sum} a year`)[1].s, 'a year');
  assert.equal(latexToUnicode('\\Delta U'), 'ΔU');
});

test('notes: a symbol stays in its sentence, and a sentence keeps the formula it goes on from', async () => {
  assert.deepEqual(noteSentence('Η κεντρομόλος επιτάχυνση $a_\\kappa$ δείχνει προς το κέντρο.').map((p) => p.math), [false]);
  assert.deepEqual(noteSentence('Η συνισταμένη $F_{ολ}$ είναι μηδέν.').map((p) => p.math), [false]);
  assert.equal(noteSentence('Είναι $x^{ν-1}$ εδώ').length, 3);
  setJsonAIForTests(async () => ({ raw: { title: 'Κύκλος', blocks: [
    { type: 'text', content: 'Η επιτάχυνση $a_\\kappa$ και η $F_{ολ}$ δείχνουν προς το κέντρο.' },
    { type: 'math', content: 'x^{ν-1} = 2' },
    { type: 'text', content: 'Έλεγχος: η $x^{ν-1} = 2$ έχει μία λύση.' },
    { type: 'text', content: 'Ξανά: $x^{ν-1} = 2$' },
  ] } }) as never);
  try {
    const step = await writeNotes({ kind: 'write_notes', text: 'κυκλική κίνηση' }, roomWith([]));
    assert.deepEqual(step.notes!.blocks.map((b) => `${b.type}: ${b.content}`), ['text: Η επιτάχυνση aₖ και η Fολ δείχνουν προς το κέντρο.', 'math: x^{ν-1} = 2', 'text: Έλεγχος: η x^(ν-1) = 2 έχει μία λύση.', 'text: Ξανά:']);
  } finally {
    setJsonAIForTests(null);
  }
});

test('notes: a formula is written once, and the first three laws leave the zeroth out', async () => {
  let asked = '';
  setJsonAIForTests(async (p) => {
    asked = p.userPrompt;
    return { raw: { title: 'Νόμοι', blocks: [{ type: 'text', content: 'Ορισμός: $\\lim_{h\\to 0}\\frac{f(x+h)-f(x)}{h}$' }, { type: 'math', content: '\\lim_{h \\to 0} \\dfrac{f(x+h) - f(x)}{h}' }, { type: 'math', content: '(x^2)\' = 2x' }, { type: 'text', content: 'Η ορμή $\\vec{p}$ ενός σώματος.' }], reply: '' }, providerUsed: 'test' };
  });
  try {
    const step = await writeNotes({ kind: 'write_notes', text: 'οι τρεις πρώτοι νόμοι της θερμοδυναμικής' }, roomWith([]));
    assert.equal(step.notes!.blocks.filter((b) => b.type === 'math').length, 2);
    assert.equal(step.notes!.blocks.at(-1)!.content, 'Η ορμή p ενός σώματος.');
    assert.match(asked, /zeroth law out/);
    await writeNotes({ kind: 'write_notes', text: 'ο μηδενικός και οι τρεις πρώτοι νόμοι της θερμοδυναμικής' }, roomWith([]));
    assert.doesNotMatch(asked, /zeroth law out/);
  } finally {
    setJsonAIForTests(null);
  }
});

test('a picture of the laws on the slide does not stop at the second when the third is written there', () => {
  const said = 'ο μηδενικός, ο πρώτος και ο δεύτερος νόμος της θερμοδυναμικής';
  assert.equal(findScene(said, 'el')!.panels.length, 3);
  assert.equal(findScene(said, 'el', 'Οι νόμοι της θερμοδυναμικής\n• Τρίτος νόμος: η εντροπία τείνει σε σταθερή τιμή')!.panels.length, 4);
});

test('a path said twice, solid and dashed, is drawn once', () => {
  const path = { x: 5, y: 20, bendX: 40, bendY: 10, x2: 80, y2: 40 };
  const spec = sanitizeScene({ panels: [{ parts: [{ kind: 'line', ...path, dashed: true, text: 'φως' }, { kind: 'arrow', ...path, color: 'orange' }, { kind: 'line', x: 5, y: 20, x2: 95, y2: 20, dashed: true }] }] })!;
  assert.deepEqual(spec.panels[0].parts.map((p) => [p.kind, p.text]), [['arrow', 'φως'], ['line', undefined]]);
});

test('a very flat tangent keeps its slope, and round numbers come out round', () => {
  const tangent = (f: string, at: string) => (applyPlot(emptyAxes(), { functions: [f], tangentAt: at }, 'en').spec as { curves: Array<{ tangent?: boolean; expr?: string; label?: string }> }).curves.find((c) => c.tangent)!;
  assert.equal(tangent('x^2/1000', '1').label, '$y = 0.002x - 0.001$');
  assert.equal(tangent('x^2', '2').expr, '(4)*x+(-4)');
});

test('a picture of one panel says its title once', () => {
  const titles = (title: string | undefined, panels: string[]) => layoutDiagram(sanitizeDiagramSpec({ type: 'scene', title, panels: panels.map((t) => ({ title: t, parts: [{ kind: 'sun', x: 50, y: 50 }] })) })!).prims.flatMap((p) => ('text' in p && p.text ? [String(p.text)] : []));
  assert.deepEqual(titles('Ο Ήλιος', ['Ο Ήλιος']), ['Ο Ήλιος']);
  assert.deepEqual(titles('Μέρα', ['Πρωί', 'Βράδυ']), ['Μέρα', 'Πρωί', 'Βράδυ']);
});

test('what is drawn with an instrument goes beside what is there, and moves in one piece', () => {
  const ink = { color: '#000000', width: 3 };
  const middle = { x: 800, y: 450 };
  const circle = drawnApart(newInstrument('compass', middle, { size: 3 }), ink, []);
  assert.deepEqual([circle.it.x, circle.it.y], [800, 450]);
  const box = (els: BoardElement[]) => { const b = els.map(elementBox); return { x1: Math.min(...b.map((q) => q.x)), y1: Math.min(...b.map((q) => q.y)), x2: Math.max(...b.map((q) => q.x + q.w)), y2: Math.max(...b.map((q) => q.y + q.h)) }; };
  const taken = [...circle.made];
  for (const [kind, ask] of [['protractor', { angle: 60 }], ['compass', { size: 2 }], ['ruler', { size: 5 }]] as const) {
    const next = drawnApart(newInstrument(kind, middle, ask), ink, taken);
    const [a, b] = [box(next.made), box(taken)];
    assert.ok(next.made.every((el) => { const q = box([el]); return taken.every((t) => { const o = box([t]); return q.x1 >= o.x2 || o.x1 >= q.x2 || q.y1 >= o.y2 || o.y1 >= q.y2; }); }), `${kind} ${JSON.stringify([a, b])}`);
    assert.ok(a.x1 >= 0 && a.y1 >= 0 && a.x2 <= 1600 && a.y2 <= 900, kind);
    taken.push(...next.made);
  }
});

test('lines for one part of the slide are measured as one column', () => {
  const line = (text: string, position?: VoiceAction['position']): VoiceAction => ({ kind: 'write_on_board', text, position });
  const [long, short] = ['Εξάτμιση: το νερό θερμαίνεται από τον ήλιο και μετατρέπεται σε υδρατμούς', 'Βροχή'];
  const both = columnSize([line(long, 'right'), line('αλλού', 'left'), line(short, 'right')], 'right')!;
  assert.equal(both.w, writtenSize(long, undefined).w);
  assert.equal(both.h, writtenSize(long, undefined).h + writtenSize(short, undefined).h + 22);
  assert.equal(columnSize([line(long, 'right')], 'right'), null);
  assert.deepEqual(writtenSize(long, undefined).lines.length, 2);
});

test('a word put on a line of a drawing moves off it', () => {
  const parts = [{ kind: 'line', x: 10, y: 50, x2: 90, y2: 50 }, { kind: 'text', x: 50, y: 50, text: 'νερό' }];
  const prims = layoutScene(sanitizeScene({ panels: [{ parts }] })!);
  const word = prims.find((q) => q.t === 'label' && q.text === 'νερό') as { x: number; y: number };
  const line = prims.find((q) => q.t === 'line') as { x1: number; y1: number; x2: number };
  const off = Math.abs(word.y - line.y1);
  assert.ok(off > 8, `the word is ${off} from its line`);
  assert.ok(Math.hypot(off, word.x - (line.x1 + line.x2) / 2) < 90, 'only a little');
});

test('the picture of a line with a formula keeps its line height: the font comes before it', () => {
  // `font` puts line-height back to normal, and every such line stood too high on the board.
  const drawing = readFileSync(new URL('../client/src/utils/canvasRenderer.ts', import.meta.url), 'utf8');
  const styles = drawing.match(/style="[^"]*line-height:[^"]*"/g) ?? [];
  assert.ok(styles.length > 0);
  for (const s of styles) assert.ok(!/line-height:.*[;"]font:/.test(s), s);
});

test('decimals are written the way the class writes them, never as LaTeX source', () => {
  assert.equal(richTextToUnicode('g = 9{,}8 m/s² και $g = 9{,}8$'), 'g = 9,8 m/s² και g = 9,8');
  assert.equal(pointDecimals('g = 9{,}8 and h = 2,5 m, at (3,4)'), 'g = 9.8 and h = 2.5 m, at (3,4)');
  assert.equal(pointDecimals('12{,}000 J and 0{,}125'), '12,000 J and 0.125');
  assert.equal(latexToUnicode('c^2 = a^2 + b^2 - 2ab\\cos\\gamma'), 'c² = a² + b² - 2ab cos γ');
  assert.equal(latexToUnicode('\\gamma = 60^\\circ'), 'γ = 60°');
  assert.equal(latexToUnicode('\\Delta U = 2\\cdot 3 \\cdot \\cos \\theta'), 'ΔU = 2·3·cos θ');
  assert.equal(latexToUnicode('\\lambda \\cdot f'), 'λ·f');
  assert.equal(pointDecimals('the points 1,2 and 3,4'), 'the points 1,2 and 3,4');
});

test('two formulas on one line that is wider than the column stand one under the other', () => {
  // Live: the second one ran under the drawing beside the notes.
  const a = 'W_x = W\\sin\\varphi = 20\\cdot\\sin 30^\\circ = 10\\,\\text{N}', b = 'W_y = W\\cos\\varphi = 20\\cdot\\cos 30^\\circ \\approx 17.32\\,\\text{N}';
  assert.deepEqual(formulasApart(`${a}, \\quad ${b}`, 640), [a, b]); assert.deepEqual(formulasApart(`${a},\\,\\qquad ${b}`, 640), [a, b]);
  for (const one of ['x = 1, \\quad y = 2', `${a} = ${b}`, `${a} \\quad \\text{where the plane has no friction at all and the block slides}`, `\\text{${a} \\quad ${b}}`]) assert.deepEqual(formulasApart(one, 640), [one]);
  const els = composeNotes({ title: 'Forces', blocks: [{ type: 'math', content: `${a}, \\quad ${b}` }, { type: 'text', content: 'after' }] }, [], '#0f172a', 640)!;
  assert.equal(els.filter((e) => e.kind === 'math').length, 2); assert.ok(els.every((e) => getElementBounds(e).x + getElementBounds(e).w <= 700)); assert.match(JSON.stringify(els.at(-1)), /after/);
});

test('a line that ends in «:» is never left at the foot of a column without its formula', () => {
  let columns = 0;
  for (let n = 8; n <= 30; n++) {
    const blocks = Array.from({ length: n }, (_, i) => [
      { type: 'heading' as const, content: `Βήμα ${i}` },
      { type: (i % 2 ? 'bullet' : 'text') as 'bullet' | 'text', content: 'Από τον τύπο βρίσκουμε το συνημίτονο μιας γωνίας:' },
      { type: 'math' as const, content: 'x = \\frac{a}{b}' },
    ]).flat().slice(0, n);
    const els = composeNotes({ title: 'Σημειώσεις', blocks }, [], '#0f172a')!.slice(1) as Array<BoardElement & { x: number; y: number }>;
    columns = Math.max(columns, new Set(els.map((e) => e.x)).size);
    els.forEach((e, i) => {
      const next = els[i + 1];
      if (next?.kind === 'math') assert.equal(next.x, e.x, `${n} blocks: the formula is in the next column`);
    });
  }
  assert.ok(columns > 1, 'some of them have columns');
});

test('the first column of the notes stops above the live lesson’s panel', () => {
  let lowest = 0;
  let three = 0;
  for (let n = 18; n <= 40; n++) {
    // Lines of one and two rows and formulas, in other proportions each time: some of them fill the column to its end.
    const blocks = Array.from({ length: n }, (_, i) => (i % 5 === 4 ? { type: 'math' as const, content: 'E = \\frac{1}{2}mv^2 + mgh' } : { type: 'bullet' as const, content: `Point ${i + 1}: the energy stays the same${i % 3 ? '' : ' while only its weight does work, from the start to the end of the fall'}.` }));
    const els = composeNotes({ title: 'Energy', blocks }, [], '#0f172a')!;
    const bottom = (el: (typeof els)[number]) => { const b = getElementBounds(el)!; return b.y + b.h; };
    const left = Math.min(...els.map((e) => ('x' in e ? e.x : 0)));
    const first = els.filter((e) => 'x' in e && e.x === left);
    assert.ok(first.length > 3 && first.length < els.length, `${n}: more than one column`);
    // With three columns the middle one starts over the panel too.
    const behind = els.filter((e) => 'x' in e && e.x < 620);
    three += Number(behind.length > first.length);
    lowest = Math.max(lowest, ...behind.map(bottom));
  }
  assert.ok(lowest <= 780 && lowest > 740, String(lowest));
  assert.ok(three > 0, 'three columns among them');
});

test('a formula takes the room KaTeX draws it in', () => {
  // Measured in Chromium on a board 1120 px wide (fontSize 28): height, width.
  const drawn: Array<[string, number, number]> = [
    ['F = ma', 56, 129], ['\\frac{α}{\\ημ Α} = \\frac{β}{\\ημ Β} = \\frac{γ}{\\ημ Γ} = 2R', 76, 329], ['\\frac{a}{\\sin A} = \\frac{b}{\\sin B} = \\frac{c}{\\sin C} = 2R', 76, 348],
    ['R = v_0\\sqrt{\\frac{2h}{g}}', 100, 172], ['x_{1,2} = \\frac{-3\\pm\\sqrt{\\frac{1}{4}}}{\\frac{2}{3}}', 106, 218], ['\\int_0^1 \\frac{x^2+1}{\\sqrt{x}}\\,dx', 87, 183],
    ['\\begin{aligned} x &= 1 \\\\ y &= 2 \\\\ z &= \\frac{1}{2} \\end{aligned}', 148, 107], ['f(x) = \\begin{cases} x^2, & x \\ge 0 \\\\ -x, & x < 0 \\end{cases}', 99, 268], ['\\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}', 84, 128],
    ['P V = n R T', 56, 165], ['\\Delta x = \\frac{1}{2}\\cdot 9{,}8\\,\\text{m/s}^2\\cdot (3\\,\\text{s})^2 = 44{,}1\\,\\text{m}', 75, 405],
  ];
  for (const [latex, h, w] of drawn) {
    const box = mathBoxSize({ kind: 'math', id: 'm', x: 0, y: 0, latex, fontSize: 28, color: '#000', createdAt: 0 });
    assert.ok(box.h >= h - 2 && box.h <= h + 6, `${latex}: ${box.h} for ${h}`);
    assert.ok(box.w >= w - 6 && box.w <= w * 1.1 + 6, `${latex}: ${box.w} for ${w}`);
  }
  // Not a formula at all: still a box, no error.
  assert.ok(mathBoxSize({ kind: 'math', id: 'm', x: 0, y: 0, latex: '\\frac{', fontSize: 28, color: '#000', createdAt: 0 }).h > 40);
});

test('a line on the board does not break inside a short equation or between a number and its unit', () => {
  // 20 characters a line at this size.
  const lines = (s: string) => wrapTextToWidth(s, 10, 104).split('\n');
  assert.deepEqual(lines('correction when γ = 90° holds'), ['correction when', 'γ = 90° holds']);
  assert.deepEqual(lines('the speed of it is 2 m/s, then'), ['the speed of it is', '2 m/s, then']);
  assert.deepEqual(lines("οπότε η ταχύτητα υ' = 2 m/s."), ['οπότε η ταχύτητα', "υ' = 2 m/s."]);
  // A long one still breaks, and no line is wider than it was allowed to be.
  const long = lines('c² = 7² + 5² - 2·7·5·cos 60° = 49 + 25 - 35 = 39 and so on');
  assert.ok(long.length > 2 && long.every((l) => l.length <= 20), long.join(' | '));
  assert.equal(long.join(' '), 'c² = 7² + 5² - 2·7·5·cos 60° = 49 + 25 - 35 = 39 and so on');
  assert.deepEqual(lines('there were 25 students in the room'), ['there were 25', 'students in the room']);
});

test('«σχεδίασε … και εξήγησε …»: the words go first, at the left, and the drawing takes the rest of the same slide', () => {
  const draw = { kind: 'draw_diagram', text: 'το μάτι' } as VoiceAction, notes = { kind: 'write_notes', text: 'πώς βλέπει' } as VoiceAction;
  const long = { kind: 'write_on_board', text: 'Το λευκό φως αναλύεται στο πρίσμα, γιατί ο δείκτης διάθλασης του γυαλιού είναι διαφορετικός για κάθε χρώμα. '.repeat(3) } as VoiceAction;
  const short = { kind: 'write_on_board', text: 'Ανάλυση του φωτός' } as VoiceAction;
  assert.deepEqual(wordsFirst([draw, notes]), [notes, draw]);
  assert.deepEqual(wordsFirst([draw, long]), [long, draw]);
  // A title, words with a place of their own, words said for under it, and a later step about «it» keep the order.
  assert.deepEqual(wordsFirst([draw, short]), [draw, short]);
  assert.deepEqual(wordsFirst([draw, { ...long, position: 'top' }]), [draw, { ...long, position: 'top' }]);
  assert.deepEqual(wordsFirst([draw, long], 'σχεδίασε το πρίσμα και γράψε από κάτω τι κάνει'), [draw, long]);
  const about = { kind: 'edit_element', elementId: 'new', color: 'red' } as VoiceAction;
  assert.deepEqual(wordsFirst([draw, long, about]), [draw, long, about]);
  assert.equal(drawingToCome([long, draw], long), true);
  assert.equal(drawingToCome([draw, long], long), false);

  const text = (s: { lines: string[]; fontSize: number; at: { x: number; y: number } }): BoardElement => ({ id: 'vtx-a', kind: 'text', x: s.at.x, y: s.at.y, text: s.lines.join('\n'), fontSize: s.fontSize, color: '#000', fontWeight: 'normal', createdAt: 1 });
  const column = leftColumn([], long.text!, undefined)!;
  const side = getElementBounds(text(column));
  assert.ok(side.x + side.w < 760 && side.y + side.h < 780, JSON.stringify(side));
  const at = placeDrawing({ width: 640, height: 520 }, [text(column)], { x: 800, y: 450 })!;
  assert.ok(at && at.x > side.x + side.w && at.scale >= 1, JSON.stringify(at));
  assert.equal(leftColumn([], 'λέξη '.repeat(600), undefined), null);

  const blocks = Array.from({ length: 9 }, (_, i) => (i % 4 === 3 ? { type: 'math' as const, content: '\\frac{1}{f} = \\frac{1}{p} + \\frac{1}{q}' } : { type: 'bullet' as const, content: `Σημείο ${i + 1}: ο φακός του ματιού γίνεται πιο κυρτός για τα κοντινά.` }));
  const page = columnNotes({ title: 'Πώς βλέπει το μάτι', blocks }, [], '#0f172a')!;
  assert.ok(page && placeDrawing({ width: 640, height: 520 }, page, { x: 800, y: 450 }), 'room for the drawing beside the notes');
  // As one page of notes they would leave none.
  assert.equal(placeDrawing({ width: 640, height: 520 }, composeNotes({ title: 'Πώς βλέπει το μάτι', blocks: [...blocks, ...blocks] }, [], '#0f172a')!, { x: 800, y: 450 }), null);
});

test('a drawing made bigger stays on the slide and clear of the live panel', () => {
  const layout = { width: 600, height: 500, prims: [] };
  let el = { id: 'd', kind: 'diagram', x: 300, y: 300, width: 600, height: 500, layout, spec: { type: 'graph' }, style: 'clean', createdAt: 1 } as unknown as DiagramElement;
  for (let i = 0; i < 5; i++) {
    el = restyleElement(el, getElementBounds(el), { size: 'bigger' });
    assert.ok(el.x >= 24 && el.y >= 24 && el.x + el.width <= 1576 && el.y + el.height <= 777, JSON.stringify([el.x, el.y, el.width, el.height]));
    assert.ok(Math.abs(el.width / el.height - 1.2) < 0.01);
  }
  assert.ok(el.height > 730);
  const right = restyleElement({ ...el, x: 1000, y: 300, width: 400, height: 400 }, { x: 1000, y: 300, w: 400, h: 400 }, { size: 'bigger' });
  assert.ok(right.x >= 620 && right.width === 540 && right.y + right.height <= 876);
});

test('a formula with spaces in it is never cut in two', () => {
  for (const long of [12, 20, 26, 40, 46]) {
    const { lines } = writtenSize('Στο στομάχι το οξύ έχει $pH = 2$ και η εξίσωση είναι $x^2 - 5x + 6 = 0$ με δύο ρίζες.', undefined, long);
    for (const l of lines) assert.equal((l.match(/\$/g) ?? []).length % 2, 0, l);
    assert.equal(lines.join(' '), 'Στο στομάχι το οξύ έχει $pH = 2$ και η εξίσωση είναι $x^2 - 5x + 6 = 0$ με δύο ρίζες.');
  }
});

test('remarks said one by one about a drawing are one column beside it, in order', () => {
  const drawing = { id: 'd', kind: 'diagram', x: 330, y: 116, width: 940, height: 670, layout: { width: 700, height: 500, prims: [] }, spec: { type: 'model', kind: 'digestive' }, style: 'clean', color: '#000', createdAt: 1 } as unknown as Parameters<typeof remarksBeside>[0];
  const el = (id: string, text: string, y: number) => ({ id, kind: 'text', x: 200, y, text, fontSize: 32, color: '#000', fontWeight: 'normal', createdAt: 2 }) as Extract<BoardElement, { kind: 'text' }>;
  const said = ['Η πέψη ξεκινά στο στόμα με την αμυλάση.', 'Στο στομάχι το οξύ έχει $pH = 2$ και η πεψίνη διασπά πρωτεΐνες.'];
  const before = said.map((text, i) => ({ text, el: el(`r${i}`, text, i ? 820 : 20) }));
  const all = remarksBeside(drawing, before, { text: 'Στο λεπτό έντερο γίνεται η απορρόφηση.' }, [drawing, ...before.map((r) => r.el)])!;
  assert.ok(all && all.drawing.x >= 744 && all.drawing.x + all.drawing.width <= 1600);
  const boxes = [...all.before, el('n', all.next.lines.join('\n'), all.next.at.y)].map((e, i) => getElementBounds(i === 2 ? { ...e, x: all.next.at.x, fontSize: all.next.fontSize } : e));
  boxes.forEach((b, i) => { assert.ok(b.x <= 60 && b.x + b.w < 760 && b.y + b.h < 780, JSON.stringify(b)); if (i) assert.ok(b.y >= boxes[i - 1].y + boxes[i - 1].h, `${i}: ${JSON.stringify(boxes)}`); });
  assert.deepEqual(all.before.map((e) => e.text.replace(/\n/g, ' ')), said);
  // Something of the teacher's stands there: nothing is moved.
  assert.equal(remarksBeside(drawing, before, { text: 'Και κάτι ακόμη για το έντερο.' }, [drawing, ...before.map((r) => r.el), { id: 't', kind: 'text', x: 60, y: 300, text: 'Δικό μου κείμενο\nσε τρεις\nγραμμές', fontSize: 90, color: '#000', fontWeight: 'normal', createdAt: 1 } as BoardElement]), null);
});

test('a formula inside the words is as wide as it looks: the drawing still fits beside the explanation', () => {
  const formula = '$w_x = w\\cdot\\eta\\mu 30^\\circ = m\\cdot g\\cdot \\text{ημ}30^\\circ$';
  const text = `Δυνάμεις στο κεκλιμένο επίπεδο:\nΒάρος w: κατακόρυφα προς τα κάτω, το μέτρο του είναι m·g.\n${formula}\nΚάθετη δύναμη N: ισορροπεί τη συνιστώσα $w_y$.\nΤριβή T: αντιτίθεται στην κίνηση, παράλληλα στο επίπεδο.`;
  const col = leftColumn([], text, undefined)!;
  assert.ok(col && col.lines.includes(formula));
  const words = { id: 'vtx-1', kind: 'text' as const, ...col.at, text: col.lines.join('\n'), color: '#000', fontSize: col.fontSize, fontWeight: 'normal' as const, createdAt: 1 };
  const at = placeDrawing({ width: 568, height: 493 }, [words], { x: 800, y: 450 });
  assert.ok(at && at.scale > 1.1 && at.x > 600, JSON.stringify(at));
  // A formula is never cut in two lines.
  assert.ok(wrapTextToWidth('Η δύναμη στο επίπεδο είναι $F = m\\cdot a = 2\\cdot 3 = 6$ και έχει φορά προς τα κάτω', 28, 500).split('\n').every((l) => (l.match(/\$/g) ?? []).length % 2 === 0));
});

test('an index typed in a sentence is set as an index', () => {
  assert.equal(typedIndices('ισορροπεί τη w_y, άρα N = w_y.'), 'ισορροπεί τη $w_{y}$, άρα N = $w_{y}$.');
  assert.equal(typedIndices('Είναι $w_y$ και F_{ολ} = 0'), 'Είναι $w_y$ και $F_{ολ}$ = 0');
  for (const s of ['a_1 <- 5', 'my_file.txt', 'Απάντηση: ____', 'snake_case']) assert.equal(typedIndices(s), s);
});

test('a drawing under a few words does not end behind the live panel', () => {
  const words = { id: 'w', kind: 'text' as const, x: 40, y: 110, text: 'Ο φακός συγκεντρώνει τις ακτίνες.\nΤο είδωλο είναι πραγματικό.\nΚαι ανεστραμμένο.', color: '#000', fontSize: 28, fontWeight: 'normal' as const, createdAt: 1 };
  const size = { width: 620, height: 456 }, at = placeDrawing(size, [words], { x: 800, y: 450 })!;
  assert.ok(at.x >= 620 || at.y + size.height * at.scale <= 800, JSON.stringify(at));
  assert.ok(at.scale > 0.9);
});
