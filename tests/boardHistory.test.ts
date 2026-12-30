import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { BoardElement, ShapeElement, StrokeElement, TextElement } from '../shared/types';
import { BoardHistory, type HistoryOps } from '../client/src/utils/boardHistory';
import { arrangeItems, insideFrame } from '../client/src/utils/arrange';
import { drawnWith, laidOn, newInstrument, onEdge, snapAngle, snapSize, UNIT, withSettings } from '../client/src/utils/instruments';

const box = (id: string, x: number, y: number, w = 100, h = 60): ShapeElement => ({ id, kind: 'shape', shapeType: 'rect', x1: x, y1: y, x2: x + w, y2: y + h, color: '#000000', width: 2, createdAt: 1 });
const stroke = (id: string): StrokeElement => ({ id, kind: 'stroke', tool: 'pen', points: [{ x: 1, y: 1 }], color: '#000000', width: 2, opacity: 1, createdAt: 1 });
const bounds = (el: BoardElement) => {
  if (el.kind === 'shape') return { x: Math.min(el.x1, el.x2), y: Math.min(el.y1, el.y2), w: Math.abs(el.x2 - el.x1), h: Math.abs(el.y2 - el.y1) };
  if (el.kind === 'text') return { x: el.x, y: el.y, w: 40, h: 20 };
  return { x: 0, y: 0, w: 10, h: 10 };
};

/** A slide that answers like the server: one message, one look. */
class Slide {
  items: BoardElement[] = [];
  now = 1000;
  h = new BoardHistory();
  constructor(items: BoardElement[] = []) {
    this.items = items;
    this.look();
  }
  look() {
    // The server sends fresh copies: the history must not see them as changes.
    this.items = structuredClone(this.items);
    this.h.see('p', this.items, this.now);
  }
  put(el: BoardElement, wait = 1000) {
    this.now += wait;
    this.items = this.items.some((x) => x.id === el.id) ? this.items.map((x) => (x.id === el.id ? el : x)) : [...this.items, el];
    this.look();
  }
  remove(id: string, wait = 1000) {
    this.now += wait;
    this.items = this.items.filter((x) => x.id !== id);
    this.look();
  }
  apply(ops: HistoryOps | null) {
    assert.ok(ops);
    ops.remove.forEach((id) => this.remove(id, 5));
    ops.put.forEach((el) => this.put(el, 5));
  }
  ids() {
    return this.items.map((x) => x.id).sort().join(',');
  }
}

test('undo takes back a move, a removal and an addition; redo does them again', () => {
  const s = new Slide([box('a', 0, 0)]);
  assert.equal(s.h.canUndo('p'), false);
  s.put(box('a', 300, 0));
  s.put(box('b', 0, 200));
  s.remove('a');
  s.apply(s.h.undo('p'));
  assert.equal(s.ids(), 'a,b');
  s.apply(s.h.undo('p'));
  assert.equal(s.ids(), 'a');
  s.apply(s.h.undo('p'));
  assert.equal((s.items[0] as ShapeElement).x1, 0);
  assert.equal(s.h.undo('p'), null);
  s.apply(s.h.redo('p'));
  assert.equal((s.items[0] as ShapeElement).x1, 300);
  s.apply(s.h.redo('p'));
  s.apply(s.h.redo('p'));
  assert.equal(s.ids(), 'b');
  assert.equal(s.h.redo('p'), null);
});

test('something new after an undo ends the redo', () => {
  const s = new Slide();
  s.put(box('a', 0, 0));
  s.apply(s.h.undo('p'));
  assert.equal(s.h.canRedo('p'), true);
  s.put(box('b', 0, 0));
  assert.equal(s.h.canRedo('p'), false);
});

test('items moved together are one step, quick pen strokes are one each', () => {
  const s = new Slide([box('a', 0, 0), box('b', 0, 200)]);
  s.h.batch(['a', 'b']);
  s.put(box('a', 50, 0), 5);
  s.put(box('b', 50, 200), 900);
  s.apply(s.h.undo('p'));
  assert.deepEqual(s.items.map((x) => (x as ShapeElement).x1), [0, 0]);
  assert.equal(s.h.canUndo('p'), false);
  s.put(stroke('s1'));
  s.put(stroke('s2'), 90);
  s.apply(s.h.undo('p'));
  assert.equal(s.ids(), 'a,b,s1');
});

test('the same group dragged twice: two steps', () => {
  const s = new Slide([box('a', 0, 0), box('b', 0, 200)]);
  for (const x of [50, 90]) {
    s.h.batch(['a', 'b']);
    s.put(box('a', x, 0));
    s.put(box('b', x, 200), 5);
  }
  s.apply(s.h.undo('p'));
  assert.deepEqual(s.items.map((x) => (x as ShapeElement).x1), [50, 50]);
});

test('two undos before the board has answered', () => {
  const s = new Slide([box('a', 0, 0)]);
  s.put(box('a', 10, 0));
  s.put(box('a', 20, 0));
  const [one, two] = [s.h.undo('p'), s.h.undo('p')];
  s.apply(one);
  s.apply(two);
  assert.equal((s.items[0] as ShapeElement).x1, 0);
  assert.equal(s.h.canUndo('p'), false);
  s.apply(s.h.redo('p'));
  assert.equal((s.items[0] as ShapeElement).x1, 10);
});

test('what Lumina takes back herself can be done again', () => {
  const s = new Slide();
  s.put(box('a', 0, 0));
  s.h.undoing(s.now);
  s.remove('a', 50);
  assert.equal(s.h.canUndo('p'), false);
  s.apply(s.h.redo('p'));
  assert.equal(s.ids(), 'a');
});

test('a slow computer: an experiment that gives way to a drawing is one step, there and back', () => {
  const card = (x: number) => box('lab', x, 100, 900, 600);
  const s = new Slide([card(100)]), at = (id: string) => bounds(s.items.find((x) => x.id === id)!).x;
  s.h.batch(['lab', 'circle']);
  s.put(card(600), 700);
  s.put(box('circle', 20, 100), 700);
  s.h.batch(['lab', 'line', 'circle']);
  s.put(card(650), 700);
  s.put(box('circle', 40, 100), 700);
  s.put(box('line', 40, 300), 700);
  // Lumina takes the line back, one item at a time; the next undo takes the drawing and nothing but it.
  s.h.undoing(s.now);
  s.put(card(600), 700);
  s.put(box('circle', 20, 100), 700);
  s.remove('line', 700);
  s.apply(s.h.undo('p'));
  assert.deepEqual([s.ids(), bounds(s.items[0]).x, s.h.canUndo('p')], ['lab', 100, false]);
  s.apply(s.h.redo('p'));
  assert.deepEqual([...s.items.map((x) => x.id)].sort(), ['circle', 'lab']);
  s.apply(s.h.redo('p'));
  assert.deepEqual([s.items.length, at('lab'), at('circle')], [3, 650, 40]);
  // Dragged much later, an item of that change is a step of its own.
  s.h.batch(['lab', 'circle']);
  s.put(card(700), 700);
  s.put(card(800), 9000);
  s.apply(s.h.undo('p'));
  assert.equal(at('lab'), 700);
});

test('what is done right after a spoken undo is a step of its own', () => {
  const s = new Slide();
  s.put(box('a', 0, 0));
  s.put(box('b', 200, 0), 1000);
  // Lumina takes b back; a moment later the teacher drags a, then draws something.
  s.h.undoing(s.now);
  s.remove('b', 50);
  s.h.batch(['a']);
  s.put(box('a', 60, 0), 400);
  s.apply(s.h.undo('p'));
  assert.equal((s.items[0] as ShapeElement).x1, 0);
  assert.equal(s.ids(), 'a');
  s.h.undoing(s.now);
  s.put(box('c', 500, 0), 100);
  s.apply(s.h.undo('p'));
  assert.equal(s.ids(), 'a', 'a new item is not an undo');
});

test('lining up: edges, even spaces, nothing on top of something else, words go along', () => {
  const word: TextElement = { id: 't', kind: 'text', x: 130, y: 120, text: 'A', color: '#000000', fontSize: 20, fontWeight: 'normal', createdAt: 1 };
  const [a, b, c] = [box('a', 100, 100), box('b', 300, 110), box('c', 700, 400)];
  const all = [a, b, c, word];
  const after = (how: Parameters<typeof arrangeItems>[2], chosen: BoardElement[] = [a, b, c]) => {
    const moved = arrangeItems(chosen, all, how, bounds);
    return all.map((el) => moved.find((m) => m.id === el.id) ?? el);
  };
  const left = after('left').slice(0, 3).map(bounds);
  assert.ok(left.every((q) => q.x === 100));
  assert.ok(left[1].y >= left[0].y + left[0].h, 'one under the other');
  const row = after('row');
  const boxes = row.slice(0, 3).map(bounds);
  assert.equal(new Set(boxes.map((q) => q.y)).size, 1);
  assert.equal(boxes[1].x - (boxes[0].x + 100), boxes[2].x - (boxes[1].x + 100));
  assert.equal(bounds(row[3]).y - boxes[0].y, 20, 'the word stays in its box');
  // The word chosen with its box is not lined up on its own.
  assert.equal(arrangeItems([a, word], all, 'left', bounds).length, 0);
  const many = Array.from({ length: 12 }, (_, i) => box(`m${i}`, 1400, i * 20, 110, 50));
  const rowed = arrangeItems(many, many, 'row', bounds).map(bounds);
  assert.ok(rowed.every((q) => q.x >= 0 && q.x + q.w <= 1600));
});

test('a frame picks what it touches, a picture as large as the slide only whole', () => {
  const all = [box('back', 0, 0, 1600, 900), box('a', 100, 100), box('b', 900, 600)];
  assert.deepEqual(insideFrame(all, { x: 90, y: 90, w: 30, h: 30 }, bounds), ['a']);
  assert.deepEqual(insideFrame(all, { x: 0, y: 0, w: 1600, h: 900 }, bounds), ['back', 'a', 'b']);
});

test('instruments: what they draw has the size asked for', () => {
  const mid = { x: 800, y: 450 };
  const ink = { color: '#112233', width: 3 };
  const circle = drawnWith(newInstrument('compass', mid, { size: 3 }), ink)[0] as ShapeElement;
  assert.deepEqual([circle.shapeType, circle.x2 - circle.x1, circle.y2 - circle.y1], ['ellipse', 6 * UNIT, 6 * UNIT]);
  const line = drawnWith(newInstrument('ruler', mid, { size: 5, angle: 30 }), ink)[0] as ShapeElement;
  assert.ok(Math.abs(Math.hypot(line.x2 - line.x1, line.y2 - line.y1) - 5 * UNIT) < 1.5);
  assert.ok(line.y2 < line.y1, 'turned to the left goes up');
  const angle = drawnWith(newInstrument('protractor', mid, { angle: 40 }), ink);
  assert.ok(angle.some((el) => el.kind === 'text' && el.text === '40°'));
});

test('the pen follows the ruler only near its edge', () => {
  const ruler = { kind: 'ruler' as const, x: 100, y: 300, angle: 0, size: 10, arm: 0 };
  assert.deepEqual(onEdge(ruler, { x: 200, y: 290 }), { x: 200, y: 300 });
  assert.equal(onEdge(ruler, { x: 200, y: 200 }), null);
  assert.deepEqual(onEdge(ruler, { x: 900, y: 100 }, true), { x: 500, y: 300 });
  assert.equal(onEdge({ ...ruler, kind: 'compass' }, { x: 200, y: 300 }), null);
});

test('the ruler laid on a line tells its length; settings and snapping', () => {
  const line: ShapeElement = { ...box('l', 0, 0), shapeType: 'line', x1: 500, y1: 400, x2: 260, y2: 400 };
  const { it, length } = laidOn(newInstrument('ruler', { x: 0, y: 0 }), line, bounds(line));
  assert.equal(length, 6);
  assert.deepEqual([it.x, it.y, it.angle], [260, 400, 0]);
  assert.equal(withSettings(newInstrument('protractor', { x: 500, y: 500 }), { angle: 200 }).arm, 180);
  assert.equal(snapAngle(44.1), 45);
  assert.equal(snapAngle(-20), 340);
  assert.equal(snapSize(2.93), 3);
  assert.equal(snapSize(3.24), 3.2);
});

test('after an undo that changed no item, new work is work: it can be undone', () => {
  const s = new Slide([box('a', 0, 0)]);
  s.h.undoing(s.now);
  s.put(box('b', 200, 0), 400);
  s.put(box('b', 300, 0), 400);
  s.apply(s.h.undo('p'));
  assert.equal(bounds(s.items.find((x) => x.id === 'b')!).x, 200);
});
