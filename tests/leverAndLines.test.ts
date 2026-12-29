import assert from 'node:assert/strict';
import test from 'node:test';
import type { BoardElement, RoomState } from '../shared/types';
import { findScene } from '../shared/diagram/scenes';
import { joinedIn } from '../server/ai/diagramEngine';
import { calculate } from '../server/ai/voiceToolEngines';
import { findOpenSpot, nextLineSpot, PANEL_RIGHT } from '../client/src/utils/boardComposer';
import { underSpot } from '../client/src/utils/voiceBoard';

const text = (id: string, x: number, y: number, words = 'Μια γραμμή στον πίνακα', createdAt = 1): BoardElement => ({ id, kind: 'text', x, y, text: words, color: '#000', fontSize: 32, createdAt });
const box = (id: string, x: number, y: number, w: number, h: number): BoardElement => ({ id, kind: 'shape', shapeType: 'rect', x1: x, y1: y, x2: x + w, y2: y + h, color: '#000', width: 3, createdAt: 1 });
const room = (language: 'el' | 'en') => ({ language }) as unknown as RoomState;

test('a lever in balance is drawn to scale, on a pivot', () => {
  const SAID: Array<[string, number]> = [
    ['draw a lever with a 20 newton load and a 5 newton effort in balance', 4],
    ['a lever in balance with an effort of 5 N and a load of 20 N', 4],
    ['σχεδίασε έναν μοχλό σε ισορροπία με φορτίο 30 νιούτον και δύναμη 10 νιούτον', 3],
    ['draw a lever in balance, load 4 N, effort 8 N', 0.5],
  ];
  for (const [say, ratio] of SAID) {
    const parts = findScene(say, 'en')?.panels[0].parts;
    assert.ok(parts, say);
    const [load, effort] = parts.filter((p) => p.kind === 'arrow');
    const pivot = parts.find((p) => p.kind === 'pivot')!;
    assert.ok(Math.abs((effort.x - pivot.x) / (pivot.x - load.x) - ratio) < 0.01, `${say}: the arms ${pivot.x - load.x} and ${effort.x - pivot.x}`);
    assert.equal(Math.sign(load.y2! - load.y - (effort.y2! - effort.y)), Math.sign(ratio - 1), `${say}: the larger force has the longer arrow`);
  }
  assert.match(findScene('draw a lever with a 20 newton load and a 5 newton effort in balance', 'en')!.panels[0].caption!, /20 \\cdot d = 5 \\cdot 4\\,d/);
  assert.ok(findScene('σχεδίασε έναν μοχλό', 'el'), 'without numbers, with F₁ and F₂');
  // Lengths, one force, no balance, or another meaning: left to the AI.
  for (const say of ['draw a lever with a 20 N load 2 metres from the pivot', 'a lever with a 20 N load and a 5 N effort, which way does it turn', 'types of levers', 'the lever of the human arm', 'leverage in finance']) assert.equal(findScene(say, 'en'), null, say);
});

test('no line is written behind the live panel', () => {
  const hidden = (at: { x: number; y: number }, h: number) => at.x < PANEL_RIGHT && at.y + h > 780;
  // The slide of the live test: lines at the top, a graph down to the bottom edge.
  const slide = [text('vtx-1', 528, 84), text('vtx-2', 528, 148, undefined, 2), box('g', 792, 366, 716, 520)];
  assert.ok(hidden(findOpenSpot(slide, 616, 55, { x: 150, y: 797 })!, 55), 'where it went before');
  assert.equal(underSpot(slide, slide[2], 616, 55), null);
  const low = [...slide, text('vtx-3', 151, 720, undefined, 3)];
  for (const items of [slide, low]) {
    const at = nextLineSpot(items, 616, 55, (el) => el.id.startsWith('vtx-'));
    assert.ok(at && !hidden(at, 55), JSON.stringify(at));
  }
});

test('the sum on the board: its symbol in front, its unit behind', () => {
  const on = (over: object, lang: 'el' | 'en' = 'el') => calculate({ kind: 'calculate', expr: '4*3+3^2', onBoard: true, ...over }, room(lang));
  assert.deepEqual([on({ label: 'S', unit: 'm' }).latex, on({ label: 'S', unit: 'm' }).label], ['S = 4·3+3^2 = 21\\,\\mathrm{m}', undefined]);
  assert.match(on({ label: 'Διάστημα' }).latex!, /^4·3/);
  assert.equal(on({ label: 'Διάστημα' }).label, 'Διάστημα');
  assert.match(on({ unit: 'm/s^2' }).latex!, /\\mathrm\{m\/s\^\{2\}\}$/);
  assert.match(on({ unit: '} \\input{x}' }).latex!, /= 21\\,\\mathrm\{inputx\}$/, 'only letters of a unit get through');
  assert.equal(calculate({ kind: 'calculate', expr: '4*3+3^2', unit: 'm/s^2' }, room('en')).reply, '4 · 3+3² = 21 m/s²');
});

test('a title says "and" in the language of the class', () => {
  assert.equal(joinedIn('$f(x)=x^2$ και $g(x)=x-1$', 'en'), '$f(x)=x^2$ and $g(x)=x-1$');
  assert.equal(joinedIn('$f(x)=x^2$ and $g(x)=x-1$', 'el'), '$f(x)=x^2$ και $g(x)=x-1$');
  for (const [title, lang] of [['Ημίτονο και συνημίτονο', 'en'], ['Supply and demand', 'el'], ['Και τα δύο', 'el'], ['Sand', 'el']] as const) assert.equal(joinedIn(title, lang), title);
});
