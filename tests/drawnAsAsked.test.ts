import assert from 'node:assert/strict';
import test from 'node:test';
import type { BoardElement, RoomState } from '../shared/types';
import { runWithAIContext } from '../server/aiContext';
import { visualise } from '../server/ai/boardWriter';
import { asksBeside, besideSpot, columnBeside } from '../client/src/utils/voiceBoard';
import { drawnAsSaid } from '../server/ai/voiceCommandEngine';
import { layoutDiagram } from '../shared/diagram/layout';
import { askedPoints, drawDiagram } from '../server/ai/diagramEngine';
import { plotRule } from '../server/ai/plotRule';
import { setJsonAIForTests } from '../server/ai/providerRunner';
import { nextLineSpot } from '../client/src/utils/boardComposer';

const room = (language: 'el' | 'en') => ({ language, pages: [{ id: 'p1', elements: [] }], currentPageId: 'p1' }) as unknown as RoomState;
const house = { title: 'A house with a tree', panels: [{ title: '', caption: '', parts: [{ kind: 'house', x: 35, y: 40 }, { kind: 'plant', x: 65, y: 40 }] }], reply: '' };
const empty = { title: '', panels: [], reply: '' };

test('a drawing that comes back empty is asked for once more; a question is passed on', async () => {
  const answers: Array<Record<string, unknown>> = [];
  let asked = 0;
  setJsonAIForTests(async () => ({ raw: answers[Math.min(asked++, answers.length - 1)], providerUsed: 'test' }));
  const draw = async (...of: Array<Record<string, unknown>>) => {
    asked = 0;
    answers.splice(0, answers.length, ...of);
    return visualise({ kind: 'visualise', text: 'a house with a tree next to it' }, room('en'));
  };
  try {
    assert.equal((await draw(empty, house)).kind, 'visualise');
    assert.equal(asked, 2);
    assert.equal((await draw(house)).kind, 'visualise');
    assert.equal(asked, 1, 'a good answer is not asked for again');
    const why = await draw({ ...empty, reply: 'Which house?' }, house);
    assert.deepEqual([why.kind, why.reply, asked], ['none', 'Which house?', 1]);
    assert.deepEqual([(await draw(empty)).reply, asked], ['I couldn’t tell what to draw.', 2]);
    // One picture without the list of panels around it, as an example of the prompt showed it.
    assert.deepEqual([(await draw({ title: house.title, caption: '', parts: house.panels[0].parts })).kind, asked], ['visualise', 1]);
  } finally {
    setJsonAIForTests(null);
  }
});

test('the AI is told the language of the class for a diagram', async () => {
  let prompt = '';
  setJsonAIForTests(async (p) => {
    prompt = p.userPrompt;
    return { raw: { picture: true }, providerUsed: 'test' };
  });
  try {
    await runWithAIContext({ language: 'en' } as never, () => drawDiagram({ request: 'draw a boy pushing a heavy box' }));
    assert.match(prompt, /Class language: English/);
    await runWithAIContext({ language: 'el' } as never, () => drawDiagram({ request: 'ένα παιδί σπρώχνει ένα κουτί' }));
    assert.match(prompt, /Class language: Greek/);
  } finally {
    setJsonAIForTests(null);
  }
});

test('two functions in one sentence are plotted at once', () => {
  const plot = (say: string) => plotRule(say, room('en'))?.functions;
  assert.deepEqual(plot('plot x squared minus 4x plus 3 and x minus 1'), ['y = x^2-4x+3', 'y = x-1']);
  assert.deepEqual(plot('σχεδίασε την χ στο τετράγωνο και την 2χ'), ['y = x^2', 'y = 2x']);
  assert.deepEqual(plot('plot x cubed, x squared and x'), ['y = x^3', 'y = x^2', 'y = x']);
  // Not surely two curves: left to the AI.
  for (const say of ['plot 2x and 3', 'plot x squared and its derivative', 'plot supply and demand', 'plot x squared and colour it red', 'σχεδίασε την χ στο τετράγωνο και βρες τις ρίζες']) assert.equal(plot(say), undefined, say);
});

test('a graph shows only the points that were asked for', () => {
  const graph = (over = {}) => ({ diagram: { type: 'graph', x: { label: 'x' }, curves: [{ expr: 'x^2-4*x+3' }, { expr: 'x-1' }], points: [{ x: 2, y: 1, label: '(2, 1)' }], ...over } });
  const kept = (raw: Record<string, unknown>, say: string) => 'points' in (askedPoints(raw, say).diagram as object);
  assert.equal(kept(graph(), 'plot x squared minus 4x plus 3 and x minus 1 in red'), false);
  assert.equal(kept(graph(), 'η γραφική παράσταση της τετραγωνική ρίζα χ'), false);
  for (const say of ['x squared with its vertex', 'x² και τα σημεία τομής', 'the tangent of x^2 at 1', 'x squared and its minimum']) assert.equal(kept(graph(), say), true, say);
  assert.equal(kept(graph({ x: { label: 't (s)' } }), 'speed against time'), true, 'the data of a υ–t graph');
  assert.equal(kept(graph({ curves: [{ points: [[0, 0], [4, 20]] }] }), 'speeds up then stays constant'), true);
});

test('the next line never goes back above the last one', () => {
  const line = (id: string, y: number, createdAt: number): BoardElement => ({ id, kind: 'text', x: 421, y, text: 'Το σώμα έχει ταχύτητα υ(t) = 4 + 2t', color: '#000', fontSize: 32, createdAt });
  const graph: BoardElement = { id: 'g', kind: 'shape', shapeType: 'rect', x1: 500, y1: 330, x2: 1110, y2: 850, color: '#000', width: 3, createdAt: 3 };
  // The slide of the live test: lines from 84 down to the graph, and only a strip of 60 above them.
  const slide = [line('vtx-1', 84, 1), line('vtx-2', 148, 2), line('vtx-3', 254, 3), graph];
  const written = (el: BoardElement) => el.id.startsWith('vtx-');
  const narrow = nextLineSpot(slide, 400, 90, written)!;
  assert.ok(narrow.y >= 254 || narrow.x > 1000, JSON.stringify(narrow));
  assert.equal(nextLineSpot(slide, 1000, 55, written), null, 'too wide for what is left: a slide of its own');
});

test('no room under a drawing: the answer goes beside it, not beside what is above it', () => {
  const sum: BoardElement = { id: 'vmath-1', kind: 'math', x: 634, y: 84, latex: 's = 12 + 9', color: '#000', fontSize: 36, createdAt: 1 };
  const graph = { id: 'g1', kind: 'shape', shapeType: 'rect', x1: 500, y1: 435, x2: 1125, y2: 880, color: '#000', width: 3, createdAt: 2 } as BoardElement;
  const at = besideSpot([sum, graph], graph, 380, 80);
  assert.ok(at && at.x >= 1125 && at.y >= 435 && at.y + 80 <= 880, JSON.stringify(at));
  assert.equal(besideSpot([sum, graph], graph, 480, 80), null, 'it would leave the board');
  assert.equal(besideSpot([sum, graph], sum, 200, 40), null, 'only for a drawing');
});

test('the name of a force is not written on the slope or on an axis', () => {
  for (const axes of [true, false]) {
    const { prims } = layoutDiagram({ type: 'forces', surface: 'incline', angle: 30, body: 'box', axes, forces: [{ label: 'N', dir: 'normal', from: 'surface' }, { label: 'f', dir: 'along_up', from: 'surface', size: 0.45 }, { label: 'W', dir: 'down' }] }, { lang: 'en' });
    const lines = prims.flatMap((q) => (q.t === 'line' && q.dash ? [[q.x1, q.y1, q.x2, q.y2]] : q.t === 'poly' && q.closed && q.pts.length === 3 ? [[...q.pts[0], ...q.pts[2]]] : []));
    assert.equal(lines.length, axes ? 3 : 1);
    for (const name of ['N', 'f', 'W']) {
      const l = prims.find((q) => q.t === 'label' && q.text === name) as { x: number; y: number };
      for (const [x1, y1, x2, y2] of lines) {
        const far = Math.abs((x2 - x1) * (y1 - l.y) - (x1 - l.x) * (y2 - y1)) / Math.hypot(x2 - x1, y2 - y1);
        assert.ok(far > 12, `${name}: ${far.toFixed(1)} from a line`);
      }
    }
  }
});

test('formulas asked for beside a drawing form a column at its side', () => {
  for (const said of ['γράψε δίπλα τους τύπους', 'σχεδίασε έναν κύκλο και γράψε δίπλα το εμβαδόν', 'write the formula next to it', 'put the law beside the drawing']) assert.ok(asksBeside(said), said);
  for (const said of ['γράψε τους τύπους', 'γράψε τη διπλάσια γωνία', 'go to the next slide']) assert.ok(!asksBeside(said), said);
  const at = (x: number, y: number, width: number, height: number) => ({ id: 'd', kind: 'image', x, y, width, height, src: '', createdAt: 1 }) as never;
  assert.deepEqual(columnBeside([at(500, 200, 500, 400)], 300, 100), { x: 1040, y: 200 });
  // No room at the right: the left side. None on either: nothing, and the usual place is used.
  assert.deepEqual(columnBeside([at(900, 200, 600, 400)], 300, 100), { x: 560, y: 200 });
  assert.equal(columnBeside([at(100, 200, 1400, 400)], 300, 100), null);
  assert.equal(columnBeside([], 300, 100), null);
});

test('one drawing with formulas: the words that were said, when the app draws exactly that', () => {
  const heard = 'σχεδίασε την ομαλή κυκλική κίνηση και γράψε δίπλα τους τύπους';
  const steps = [{ kind: 'draw_diagram' as const, text: 'σώμα σε κυκλική τροχιά με κεντρομόλο δύναμη προς το κέντρο και βέλος ταχύτητας' }, { kind: 'write_formula' as const, latex: 'v' }];
  assert.equal(drawnAsSaid(steps, heard)[0].text, 'σχεδίασε την ομαλή κυκλική κίνηση');
  assert.deepEqual(drawnAsSaid(steps, 'σχεδίασε ένα κάστρο και γράψε δίπλα τους τύπους'), steps);
  assert.deepEqual(drawnAsSaid(steps.slice(0, 1), heard), steps.slice(0, 1));
  assert.deepEqual(drawnAsSaid([steps[0], steps[0], steps[1]], heard), [steps[0], steps[0], steps[1]]);
});
