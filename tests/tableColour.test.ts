import assert from 'node:assert/strict';
import test from 'node:test';
import type { BoardElement, DiagramElement, RoomState, VoiceAction } from '../shared/types';
import { layoutDiagram } from '../shared/diagram/layout';
import { CELL_TINTS, organise, plainForm, reorganise, tintTable, tintWithout, type TableSpec } from '../shared/diagram/organise';
import { applyPlot } from '../shared/diagram/plot';
import { sanitizeDiagramSpec } from '../shared/diagram/sanitize';
import { findLab } from '../shared/lab/catalog';
import { organiseStep } from '../server/ai/organiseStep';
import { tintRule } from '../server/ai/tintRule';
import { drawnNotOpened, instantAction, withResult } from '../server/ai/voiceCommandEngine';
import { standOut } from '../client/src/utils/boardTools';

const table = organise({ layout: 'table', title: 'Οξέα και βάσεις', columns: ['', 'Οξέα', 'Βάσεις'], rows: [['pH', '< 7', '> 7'], ['Γεύση', 'ξινή', 'πικρή']] }) as TableSpec;
const drawn = (id: string, spec: TableSpec): DiagramElement => {
  const layout = layoutDiagram(spec, { lang: 'el' });
  return { id, kind: 'diagram', x: 300, y: 200, width: layout.width, height: layout.height, style: 'clean', color: '#000', spec, layout, createdAt: 1 };
};
const roomWith = (elements: BoardElement[]): RoomState =>
  ({ code: 'TC1', title: 'Μάθημα', pages: [{ id: 'p1', title: 'Διαφάνεια', background: 'white', elements, createdAt: 1 }], currentPageId: 'p1', students: [], waitingStudents: [], artifacts: [], confusionPins: [], questions: [], transcript: [], qaQuestions: [], pinnedWidgets: [], language: 'el' }) as unknown as RoomState;
const tintOf = (a: VoiceAction | null) => (a?.diagram?.spec as TableSpec | undefined)?.tint;

test('one row or column of a table takes a colour, by its number, its place or its name', () => {
  const room = roomWith([drawn('t1', table)]);
  const SAID: Array<[string, unknown]> = [
    ['χρωμάτισε πράσινη την πρώτη στήλη', { col: 0, color: 'green' }],
    ['Λουμίνα, κάνε τη στήλη Βάσεις κόκκινη', { col: 2, color: 'red' }],
    ['βάψε την τελευταία γραμμή μπλε', { row: 2, color: 'blue' }],
    ['τόνισε τη δεύτερη γραμμή', { row: 1, color: 'yellow' }],
    ['color the second column of the table orange', { col: 1, color: 'orange' }],
    ['highlight the last row', { row: 2, color: 'yellow' }],
    ['make the first column green', { col: 0, color: 'green' }],
  ];
  for (const [say, want] of SAID) {
    const { action } = instantAction(say, room);
    assert.equal(action?.kind, 'organise', say);
    assert.equal(action?.elementId, 't1', say);
    assert.deepEqual(tintOf(action), [want], say);
  }
  // No table, no such column, or more than a colour in the sentence: not for this rule.
  assert.equal(tintRule('χρωμάτισε πράσινη την πρώτη στήλη', roomWith([])), null);
  for (const say of ['χρωμάτισε κόκκινη την πέμπτη στήλη', 'κάνε την πρώτη στήλη', 'κάνε κόκκινη την πρώτη γραμμή και τη δεύτερη στήλη', 'σβήσε την πρώτη γραμμή', 'χρωμάτισε κόκκινο τον τίτλο']) assert.equal(tintRule(say, room), null, say);
});

test('the colour is drawn over the whole column, stays through changes and can be taken off', () => {
  const green = tintTable(table, 'column 1', 'green')!;
  const area = (spec: TableSpec, color: string) => layoutDiagram(spec, { lang: 'el' }).prims.filter((p) => p.t === 'rect' && p.fill === CELL_TINTS[color]);
  assert.equal(area(table, 'green').length, 0);
  const [cell] = area(green, 'green');
  const all = layoutDiagram(green, { lang: 'el' }).prims.filter((p) => p.t === 'rect').at(-1);
  assert.ok(cell?.t === 'rect' && all?.t === 'rect' && cell.h === all.h && cell.w < all.w, JSON.stringify([cell, all]));
  assert.deepEqual(sanitizeDiagramSpec(JSON.parse(JSON.stringify(green))), green);
  assert.deepEqual(organise(plainForm(green)), green);
  assert.deepEqual((reorganise(green, { rows: [['Χρώμα', 'κόκκινο', 'μπλε']], add: true }) as TableSpec).tint, green.tint);
  // The rows moved: a coloured row may be another one now.
  const row = tintTable(table, 'row last', 'red')!;
  assert.equal((reorganise(row, { remove: ['pH'] }) as TableSpec).tint, undefined);
  assert.equal(tintTable(green, 'column 1', 'white')!.tint, undefined);
  assert.deepEqual(tintTable(green, 'column 1', 'red')!.tint, [{ col: 0, color: 'red' }]);
  assert.equal(tintTable(table, 'column 9', 'red'), null);
  assert.deepEqual(tintWithout([{ col: 2, color: 'red' }, { row: 2, color: 'blue' }, { col: 1, color: 'green' }], 'col', 1), [{ col: 1, color: 'red' }, { row: 2, color: 'blue' }]);
  const room = roomWith([drawn('t1', table)]);
  assert.equal(organiseStep({ kind: 'organise', cells: 'column 9', color: 'red' }, room).reply, 'Which row or column should I colour?');
  assert.deepEqual(tintOf(instantAction('βγάλε το χρώμα από την πρώτη στήλη', roomWith([drawn('t1', green)])).action), undefined);
});

test('an indirect question is answered by the AI, not copied', () => {
  const room = roomWith([]);
  for (const say of ['write below the graph what the two meeting points are', 'write why the sky is blue', 'γράψε από κάτω ποια είναι τα σημεία τομής', 'γράψε τι είναι η ορμή']) {
    assert.notEqual(instantAction(say, room).action?.kind, 'write_on_board', say);
  }
});

test('a sum asked for in writing ends with its result', () => {
  const calc: VoiceAction = { kind: 'calculate', expr: '4*3+9' };
  const answer: VoiceAction = { kind: 'answer', reply: '4·3+9 = 21' };
  const line = (text: string): VoiceAction => ({ kind: 'write_on_board', text });
  const after = (text: string) => withResult([answer, line(text)], [calc, line(text)]).map((s) => s.text);
  assert.deepEqual(after('Δx = ∫₀³ (4 + 2t) dt'), ['Δx = ∫₀³ (4 + 2t) dt = 21']);
  assert.deepEqual(after('Διάστημα:'), ['Διάστημα: 21']);
  assert.deepEqual(after('Δx = 21 m'), [undefined, 'Δx = 21 m']);
  // A line left open on purpose, or one that is not about the sum, keeps its words.
  for (const text of ['4·3 + 9 = ...', 'Πόσο κάνει 4·3 + 9 = ;', 'Εργασία για αύριο']) assert.deepEqual(after(text), [undefined, text]);
});

test('"draw a lever in balance" opens no experiment about equations', () => {
  const said = 'draw a lever with a 20 newton load and a 5 newton effort in balance';
  assert.deepEqual(drawnNotOpened([{ kind: 'open_lab', lab: 'balance' }], said), [{ kind: 'draw_diagram', text: said }]);
  assert.equal(findLab(said), null);
  for (const say of ['balancing chemical equations', 'balance the equation', 'ισοστάθμιση αντίδρασης', 'συντελεστές χημικής εξίσωσης']) assert.equal(findLab(say)?.id, 'balance', say);
  const asked: VoiceAction[] = [{ kind: 'open_lab', lab: 'pendulum' }];
  for (const say of ['draw the pendulum', 'σχεδίασε το πείραμα με το εκκρεμές', 'δείξε πώς κινείται']) assert.deepEqual(drawnNotOpened(asked, say), asked, say);
});

test('a ring round a line of words stays clear of the heading under it', () => {
  const title: BoardElement = { id: 't', kind: 'text', x: 60, y: 40, text: 'Νόμοι του Νεύτωνα', color: '#000', fontSize: 38, createdAt: 1 };
  const box = { x: 60, y: 40, w: 340, h: 50 };
  const under = { x: 60, y: 100, w: 300, h: 40 };
  const ring = standOut(box, 'circle', 'red', title, [under]);
  assert.ok(ring.kind === 'shape' && Math.max(ring.y1, ring.y2) <= under.y, JSON.stringify(ring));
});

test('"where do they meet" names the points, not the functions already there', () => {
  const both = applyPlot(null, { functions: ['x^2-4*x+3', 'x-1'] }, 'en');
  const met = applyPlot(both.spec, { functions: ['x^2-4*x+3', 'x-1'], find: ['intersections'] }, 'en');
  assert.ok(met.added.length && met.added.every((a) => /^\(/.test(a)), JSON.stringify(met.added));
  assert.ok(applyPlot(both.spec, { functions: ['x-1'] }, 'en').added.length, 'said on its own, it is still reported');
});

