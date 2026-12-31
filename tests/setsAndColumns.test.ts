import test from 'node:test';
import assert from 'node:assert/strict';
import { blankAnswer, setBraces } from '../shared/mathText';
import { latexToHtml } from '../client/src/utils/latex';
import { nearSpot } from '../client/src/utils/voiceBoard';
import { listUnder, ticksBeside } from '../client/src/utils/boardTools';
import { getElementBounds } from '../client/src/utils/canvasRenderer';
import { twoLists } from '../server/ai/notWords';
import { instantAction } from '../server/ai/voiceCommandEngine';
import { stressRoom } from './benchmarks/stressIntents';
import type { BoardElement } from '../shared/types';

test('a set keeps its braces', () => {
  for (const [from, to] of [
    ['A = {1, 2, 3}', 'A = \\{1, 2, 3\\}'],
    ['Α={1,2,3}', 'Α=\\{1, 2, 3\\}'],
    ['A = {5}', 'A = \\{5\\}'],
    ['{x \\in \\mathbb{R} : x > 2}', '\\{x \\in \\mathbb{R} : x > 2\\}'],
    ['A \\cup {1, 2} = {1, 2, 3}', 'A \\cup \\{1, 2\\} = \\{1, 2, 3\\}'],
    ['A = \\{1, 2\\}', 'A = \\{1, 2\\}'],
  ]) assert.equal(setBraces(from), to);
  assert.equal(blankAnswer('A = {1, 2} = ?'), 'A = \\{1, 2\\} =');
  assert.match(latexToHtml('A = {1, 2, 3}'), />\{<[\s\S]*>\}</);
});

test('braces that only group stay as they are', () => {
  for (const s of ['g = 9{,}8', '3{,}14', '\\frac{a, b}{c}', 'x^{1, 2}', 'a_{i,j}', '\\sqrt{x}', '\\text{α, β}', 'x = {2}^{3}', '\\pi \\approx 3{,}14', '\\vec{F} = {m}\\vec{a}', 'f(x) = \\begin{cases} x, & x > 0 \\\\ 1, & x \\le 0 \\end{cases}', 'P = {,}5'])
    assert.equal(setBraces(s), s);
});

const text = (id: string, t: string, x: number, y: number, fontSize = 32): BoardElement => ({ id, kind: 'text', text: t, x, y, color: '#000', fontSize, fontWeight: 'normal', createdAt: 0 }) as BoardElement;
test('a heading knows its list and an item its tick', () => {
  const all = [text('p', 'Pros', 120, 120), text('c', 'Cons', 880, 120), text('c1', 'Dangerous waste', 880, 176), text('c2', 'High cost\nand risk', 880, 236), text('t', '✓', 225, 113, 40), text('far', 'Far below', 880, 700)];
  assert.deepEqual(listUnder(all[1], all, getElementBounds).map((e) => e.id), ['c1', 'c2']);
  assert.deepEqual(listUnder(all[0], all, getElementBounds), []);
  assert.deepEqual(ticksBeside(all[0], all, getElementBounds).map((e) => e.id), ['t']);
  assert.deepEqual(ticksBeside(all[1], all, getElementBounds), []);
});

test('two lists go side by side also when their headings have no colon', () => {
  const at = (t: string) => twoLists([{ kind: 'write_on_board', text: t }], true).map((s) => s.position);
  assert.deepEqual(at('Pros of solar panels\n1. Free\n2. Clean\n3. Quiet\nCons of solar panels\n1. Dear\n2. No sun, no power\n3. Space'), ['left', 'right']);
  assert.deepEqual(at('Υπέρ:\n• Φθηνό\n• Καθαρό\nΚατά:\n• Ακριβό\n• Αργό'), ['left', 'right']);
  const lines = (...all: string[]) => twoLists(all.map((t) => ({ kind: 'write_on_board' as const, text: t })), true).map((s) => `${s.position ?? '-'}:${s.text!.split('\n').length}`);
  assert.deepEqual(lines('Pros of electric cars', '1. Clean', '2. Cheap to run', '3. Quiet', 'Cons of electric cars', '1. Dear', '2. Short range', '3. Batteries'), ['left:4', 'right:4']);
  assert.deepEqual(lines('Υπέρ', 'Φθηνή', 'Καθαρή', 'Κατά', 'Απόβλητα', 'Κόστος'), ['left:3', 'right:3']);
  assert.deepEqual(lines('Pros of nuclear energy', '1. Low carbon\n2. Large amounts\n3. Day and night', 'Cons of nuclear energy', '1. Waste\n2. Accidents\n3. Cost'), ['left:4', 'right:4']);
  assert.deepEqual(lines('Υπέρ της πυρηνικής ενέργειας:\n• Μικρές εκπομπές\n• Σταθερή παραγωγή', 'Κατά της πυρηνικής ενέργειας:\n• Απόβλητα\n• Κόστος'), ['left:3', 'right:3']);
  assert.deepEqual(lines('Newton', 'First law', 'Second law', 'Third law'), ['-:1', '-:1', '-:1', '-:1']);
  assert.deepEqual(at('Three laws\n1. First\n2. Second\n3. Third'), [undefined]);
  assert.deepEqual(at('Pros\n1. Free\nCons\n1. Dear\nMore\n1. Other'), [undefined]);
});

test('words on a line are along it, and a mark at the left of an item is its own', () => {
  const line = (x1: number, y1: number, x2: number, y2: number) => ({ id: 'l', kind: 'shape', shapeType: 'line', x1, y1, x2, y2, color: '#000', width: 4, createdAt: 0 }) as BoardElement;
  assert.deepEqual(nearSpot([line(200, 100, 1000, 300)], line(200, 100, 1000, 300), 'over', 100, 40), { x: 550, y: 138 });
  assert.deepEqual(nearSpot([line(400, 100, 400, 700)], line(400, 100, 400, 700), 'over', 100, 40), { x: 414, y: 380 });
  const all = [text('k', 'Κατά', 1480, 429), text('c', '✗', 1428, 424, 40)];
  assert.deepEqual(ticksBeside(all[0], all, getElementBounds).map((e) => e.id), ['c']);
});

test('a line or an arrow of the slide by its name and its colour', () => {
  const room = stressRoom(), page = room.pages.find((p) => p.id === room.currentPageId)!;
  room.pinnedWidgets = [];
  const shape = (id: string, shapeType: 'line' | 'arrow', color: string): BoardElement => ({ id, kind: 'shape', shapeType, x1: 200, y1: 80, x2: 800, y2: 80, color, width: 4, createdAt: 0 }) as BoardElement;
  const said = (text: string) => { room.language = /[α-ω]/.test(text) ? 'el' : 'en'; const a = instantAction(text, room).action; return a ? [a.kind, a.elementId ?? a.near, a.color ?? a.side].filter(Boolean).join(' ') : null; };
  page.elements = [text('p', 'Pros', 48, 60), shape('b', 'line', '#2563eb'), shape('r', 'line', '#dc2626'), shape('a', 'arrow', '#16a34a')];
  assert.equal(said('σβήσε τη μπλε γραμμή'), 'delete_element b');
  assert.equal(said('delete the red line'), 'delete_element r');
  assert.equal(said('σβήσε τη γραμμή'), null, 'two lines: the AI asks or decides');
  assert.equal(said('delete the purple line'), null);
  assert.equal(said('make the arrow blue'), 'edit_element a blue');
  for (const t of ['write leads to on the arrow', 'write on the arrow leads to', 'γράψε πάνω στο βέλος εξουδετέρωση', 'γράψε εξουδετέρωση πάνω στο βέλος', 'γράψε εξουδετέρωση στο βέλος'])
    assert.equal(said(t), 'write_on_board a over', t);
  page.elements = [text('p', 'Pros', 48, 60)];
  assert.equal(said('σβήσε τη γραμμή'), null, 'no line there: a line of writing may be meant');
});
