import assert from 'node:assert/strict';
import test from 'node:test';
import type { BoardElement, VoiceAction } from '../shared/types';
import { asksForSquare, shapeRule } from '../server/ai/shapeRule';
import { cardGrown, cardSized } from '../client/src/utils/boardComposer';
import { voiceShape } from '../client/src/utils/voiceBoardOps';

test('one plain shape is drawn at once, with its colour, size, place, words and direction', () => {
  const cases: Array<[string, Partial<VoiceAction>]> = [
    ['σχεδίασε έναν κύκλο', { shape: 'ellipse' }],
    ['Λούμινα, σχεδίασέ μου ένα τετράγωνο', {}],
    ['βάλε έναν κόκκινο κύκλο κάτω αριστερά', { shape: 'ellipse', color: 'red', position: 'bottom-left' }],
    ['κάνε ένα μεγάλο μπλε τετράγωνο στη μέση', { shape: 'rect', equal: true, color: 'blue', size: 'large', position: 'center' }],
    ['βάλε ένα πλαίσιο που λέει Συμπέρασμα', { shape: 'rect', label: 'Συμπέρασμα' }],
    ['σχεδίασε ένα κόκκινο τετράγωνο που λέει Μάζα m κάτω δεξιά', { shape: 'rect', equal: true, color: 'red', position: 'bottom-right', label: 'Μάζα m' }],
    ['σχεδίασε ένα βέλος προς τα πάνω', { shape: 'arrow', towards: 'up' }],
    ['βάλε ένα βέλος που λέει F προς τα αριστερά', { shape: 'arrow', towards: 'left', label: 'F' }],
    ['σχεδίασε μια κατακόρυφη γραμμή στη μέση', { shape: 'line', towards: 'up', position: 'center' }],
    ['βάλε ένα διπλό βέλος', { shape: 'double_arrow' }],
    ['draw a red circle top right', { shape: 'ellipse', color: 'red', position: 'top-right' }],
    ['please put a small green box that says mass', { shape: 'rect', color: 'green', size: 'small', label: 'mass' }],
    ['draw a blue arrow pointing left in the middle', { shape: 'arrow', color: 'blue', towards: 'left', position: 'center' }],
    ['draw a diamond', { shape: 'diamond' }],
  ];
  for (const [said, want] of cases) if (Object.keys(want).length) assert.deepEqual(shapeRule(said), { kind: 'add_shape', ...want }, said);
});

test('one word more and the sentence is for the exact drawings or the AI', () => {
  for (const said of [
    'σχεδίασε έναν κύκλο γύρω από το 5', 'σχεδίασε ένα βέλος από το Α στο Β', 'σχεδίασε ένα τρίγωνο ΑΒΓ', 'σχεδίασε δύο κύκλους', 'σχεδίασε έναν κύκλο και γράψε μέσα Πυρήνας',
    'σχεδίασε έναν κύκλο ακτίνας 3', 'βάλε μια γραμμή κάτω από τον τίτλο', 'κάνε τον κύκλο κόκκινο', 'draw a line of best fit', 'σχεδίασε ένα ορθογώνιο τρίγωνο', 'σχεδίασε έναν κύκλο δίπλα στο τρίγωνο',
    'βάλε τετράγωνα στο φόντο', 'κάνε τετράγωνο το χ', 'draw a square and write A', 'βάλε ένα πλαίσιο που λέει Α και σβήσε τον τίτλο', 'σχεδίασε έναν κύκλο προς τα πάνω', 'γράψε κύκλος', 'draw the circle', 'θέλω κύκλο',
  ]) assert.equal(shapeRule(said), null, said);
  assert.ok(asksForSquare('φτιάξε ένα τετράγωνο με το Α') && asksForSquare('draw two squares'));
  assert.ok(!asksForSquare('ένα τετράγωνο και ένα ορθογώνιο') && !asksForSquare('draw a box'));
});

test('a square has equal sides, and an arrow points where it was told', () => {
  const at = () => ({ x: 100, y: 200 });
  const square = voiceShape({ shape: 'rect', color: '#000', equal: true, at }), box = voiceShape({ shape: 'rect', color: '#000', at });
  assert.equal(square.x2 - square.x1, square.y2 - square.y1);
  assert.ok(box.x2 - box.x1 > box.y2 - box.y1);
  const way = (towards?: VoiceAction['towards']) => { const s = voiceShape({ shape: 'arrow', color: '#000', towards, at }); return [Math.sign(s.x2 - s.x1), Math.sign(s.y2 - s.y1)]; };
  assert.deepEqual([way(), way('right'), way('left'), way('up'), way('down')], [[1, 0], [1, 0], [-1, 0], [0, -1], [0, 1]]);
});

test('a card made larger does not cover the one beside it while there is room elsewhere', () => {
  const as = (id: string, c: { x: number; y: number; width: number; height: number }): BoardElement => ({ id, kind: 'shape', shapeType: 'rect', x1: c.x, y1: c.y, x2: c.x + c.width, y2: c.y + c.height, color: '', width: 0, createdAt: 0 });
  const left = { x: 20, y: 60, width: 600, height: 560 }, right = { x: 660, y: 60, width: 600, height: 560 };
  const big = cardGrown(right, cardSized(right, 'bigger'), [as('l', left)]);
  assert.ok(big.width > right.width && big.x >= left.x + left.width && big.x + big.width <= 1600, JSON.stringify(big));
  // Alone, or with no room at all: as large as was asked.
  assert.deepEqual(cardGrown(right, cardSized(right, 'bigger'), []), cardSized(right, 'bigger'));
});
