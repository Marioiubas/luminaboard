import assert from 'node:assert/strict';
import test from 'node:test';
import { getElementBounds } from '../client/src/utils/canvasRenderer';
import { partAt, splitParts, spotInPart } from '../client/src/utils/voiceBoardOps';
import { completeFormula, instantAction } from '../server/ai/voiceCommandEngine';
import { organise, reorganise } from '../shared/diagram/organise';
import type { RoomState } from '../shared/types';

const room = (language: string, classTimer: unknown = null) => ({ code: 'ABC', language, classTimer, pages: [{ id: 'p', elements: [] }], currentPageId: 'p', students: [], artifacts: [], questions: [], pinnedWidgets: [] }) as unknown as RoomState;
const said = (s: string, timer?: unknown) => instantAction(s, room(/[α-ωά-ώ]/i.test(s) ? 'el' : 'en', timer)).action;

test('the board is divided as it was said', () => {
  const cases: Array<[string, string, number, string[]?]> = [
    ['χώρισε τον πίνακα στα δύο', 'columns', 2], ['χώρισε τον πίνακα στη μέση', 'columns', 2], ['χώρισε τον πίνακα σε τέσσερα μέρη', 'grid', 4], ['χώρισε τη διαφάνεια σε τρεις στήλες', 'columns', 3],
    ['χώρισε τον πίνακα στα δύο οριζόντια', 'rows', 2], ['κάνε μια κάθετη γραμμή στη μέση', 'columns', 2], ['τράβα μια οριζόντια γραμμή στη μέση του πίνακα', 'rows', 2],
    ['χώρισε τον πίνακα στα δύο με τίτλους Θεωρία και Ασκήσεις', 'columns', 2, ['Θεωρία', 'Ασκήσεις']], ['χώρισε τον πίνακα σε τρία μέρη με τίτλους Δεδομένα, Ζητούμενα και Λύση', 'columns', 3, ['Δεδομένα', 'Ζητούμενα', 'Λύση']],
    ['split the board in two', 'columns', 2], ['split the board into 4 parts', 'grid', 4], ['divide the slide into three rows', 'rows', 3], ['split the board in half with headings Theory and Exercises', 'columns', 2, ['Theory', 'Exercises']],
  ];
  for (const [s, how, count, columns] of cases) assert.deepEqual(said(s), { kind: 'split_board', how, count, ...(columns ? { columns } : {}) }, s);
  // Students in groups are something else, and so is a line anywhere.
  for (const s of ['χώρισε την τάξη στα δύο', 'κάνε μια γραμμή', 'χώρισε το 12 στα δύο']) assert.notEqual(said(s)?.kind, 'split_board', s);
});

test('the lines stand below a title that is already there, and the headings fit their parts', () => {
  const { lines, titles } = splitParts('columns', 2, ['Θεωρία', 'Ασκήσεις'], [{ x: 500, y: 40, w: 600, h: 50 }], '#334155');
  assert.equal(lines.length, 1);
  assert.deepEqual([lines[0].x1, lines[0].x2], [800, 800]);
  assert.ok(lines[0].y1 > 90 && titles.every((x) => x.y > 90));
  assert.ok(titles[0].x > 0 && titles[0].x < 800 && titles[1].x > 800);
  assert.equal(splitParts('grid', 4, [], [], '#000').lines.length, 2);
  assert.equal(splitParts('rows', 3, [], [], '#000').lines.length, 2);
});

test('an empty table keeps its rows until something is written in it', () => {
  for (const [s, rows, cols] of [['φτιάξε πίνακα με τρεις στήλες και τέσσερις γραμμές', 4, 3], ['κάνε έναν κενό πίνακα με 5 γραμμές και 2 στήλες', 5, 2], ['make an empty table with 3 columns and 4 rows', 4, 3], ['draw a 3 by 5 table', 3, 5]] as const) {
    const a = said(s);
    assert.equal(a?.kind, 'organise', s);
    const spec = a!.diagram!.spec as { rows: string[][] };
    assert.deepEqual([spec.rows.length, spec.rows[0].length], [rows, cols], s);
  }
  const blank = organise({ layout: 'table', rows: [['', ''], ['', '']] })!;
  assert.deepEqual((reorganise(blank, { rows: ['α | β'], add: true }) as { rows: string[][] }).rows, [['α', 'β']]);
  assert.equal(organise({ layout: 'table', rows: ['', ''] }), null);
});

test('printing opens the handout; the time left is read from the timer', () => {
  for (const s of ['εκτύπωσε τον πίνακα', 'κατέβασε τον πίνακα σε pdf', 'download the board as pdf', 'print the slides']) assert.equal(said(s)?.kind, 'lesson_handout', s);
  const paused = { label: 'x', durationSeconds: 300, remainingSeconds: 121, running: false, endsAt: null };
  assert.equal(said('πόση ώρα απομένει', paused)?.reply, 'Απομένουν 2 λεπτά και 1 δευτερόλεπτο (το χρονόμετρο είναι σε παύση).');
  assert.equal(said('how much time is left', { ...paused, remainingSeconds: 60 })?.reply, '1 minute left (the timer is paused).');
  assert.equal(said('πόση ώρα απομένει'), null);
});

test('writing in a named place: the words without the place, and the place', () => {
  const cases: Array<[string, string, string]> = [
    ['γράψε στα αριστερά Θεωρία', 'left', 'Θεωρία'], ['γράψε στο αριστερό μέρος Θεωρία', 'left', 'Θεωρία'], ['γράψε πάνω δεξιά 14 Μαΐου', 'top-right', '14 Μαΐου'], ['γράψε κάτω δεξιά Σελίδα 12', 'bottom-right', 'Σελίδα 12'],
    ['γράψε στο κέντρο Προσοχή', 'center', 'Προσοχή'], ['γράψε γεια σας αριστερά', 'left', 'Γεια σας'], ['write on the right: exercise 3', 'right', 'Exercise 3'], ['write in the top right corner May 14', 'top-right', 'May 14'],
  ];
  for (const [s, position, text] of cases) { const a = said(s); assert.deepEqual([a?.kind, a?.position, a?.text], ['write_on_board', position, text], s); }
  assert.equal(said('γράψε δεξιά την προπαίδεια του 7')?.position, 'right');
  // The place belongs to what is dictated, or to another item.
  for (const s of ['γράψε το φως πηγαίνει δεξιά', 'write the ball moves to the left', 'γράψε δεξιά του κύκλου ένα Α', 'γράψε αριστερά και δεξιά']) assert.equal(said(s)?.position, undefined, s);
});

test('in a divided slide a place is that part, filled from its top down', () => {
  const grid = splitParts('columns', 2, ['Θεωρία', 'Ασκήσεις'], [], '#000'), board = [...grid.lines, ...grid.titles];
  const right = partAt(board, 'right')!;
  assert.ok(right.x > 800 && right.x + right.w < 1600);
  const boxes = board.map(getElementBounds), first = spotInPart(right, boxes, 500, 60)!;
  assert.ok(first.y > 60 && first.y < 160, `under the heading, not in the middle: ${first.y}`);
  assert.ok(spotInPart(right, [...boxes, { x: first.x, y: first.y, w: 500, h: 60 }], 500, 60)!.y >= first.y + 60);
  assert.equal(spotInPart(right, boxes, 900, 60), null);
  assert.equal(partAt([], 'left'), null);
  const four = splitParts('grid', 4, [], [], '#000').lines;
  assert.ok(partAt(four, 'bottom-right')!.y > 440 && partAt(four, 'top-left')!.x < 100);
  const three = splitParts('columns', 3, [], [], '#000').lines, mid = partAt(three, 'center')!;
  assert.ok(mid.x > 533 && mid.x + mid.w < 1067);
});

test('an equation keeps the place and the colour it was asked for with', async () => {
  const a = await completeFormula({ kind: 'write_on_board', text: 'E = mc^2', position: 'right', color: 'red' });
  assert.deepEqual([a.kind, a.position, a.color], ['write_formula', 'right', 'red']);
});
