import test from 'node:test';
import assert from 'node:assert/strict';
import { arrangeLines, pointsIn, rowsOf } from '../shared/textLines';
import { instantAction } from '../server/ai/voiceCommandEngine';
import { fittedText, linesBox } from '../client/src/utils/boardTools';
import { getElementBounds } from '../client/src/utils/canvasRenderer';
import type { RoomState, TextElement, VoiceAction } from '../shared/types';

const LIST = 'μήλο\nαχλάδι\nκεράσι';

test('the lines of a list: numbered, with bullets, sorted, turned round, and back', () => {
  assert.equal(arrangeLines(LIST, 'number'), '1. μήλο\n2. αχλάδι\n3. κεράσι');
  assert.equal(arrangeLines('1. μήλο\n2. αχλάδι\n3. κεράσι', 'bullets'), '• μήλο\n• αχλάδι\n• κεράσι');
  assert.equal(arrangeLines('• μήλο\n• αχλάδι', 'plain'), 'μήλο\nαχλάδι');
  assert.equal(arrangeLines('1. μήλο\n2. αχλάδι\n3. κεράσι', 'sort'), '1. αχλάδι\n2. κεράσι\n3. μήλο');
  assert.equal(arrangeLines(LIST, 'reverse'), 'κεράσι\nαχλάδι\nμήλο');
  assert.equal(arrangeLines('αχλάδι\nκεράσι\nμήλο', 'sort'), null, 'in order already');
  assert.equal(arrangeLines('item 10\nitem 9', 'sort', { lang: 'en' }), 'item 9\nitem 10');
  assert.equal(arrangeLines('μία γραμμή μόνο', 'number'), null);
  // Mixing always changes the order, and loses nothing.
  for (const c of [0, 0.3, 0.999]) { const m = arrangeLines(LIST, 'shuffle', { chance: () => c })!; assert.notEqual(m, LIST); assert.deepEqual(m.split('\n').sort(), LIST.split('\n').sort()); }
});

test('a heading keeps its place, and names in one line become a list', () => {
  assert.equal(arrangeLines('Φρούτα:\nμήλο\nαχλάδι', 'sort'), 'Φρούτα:\nαχλάδι\nμήλο');
  assert.equal(arrangeLines('Οι πλανήτες\nΕρμής, Αφροδίτη, Γη και Άρης', 'number'), 'Οι πλανήτες\n1. Ερμής\n2. Αφροδίτη\n3. Γη\n4. Άρης');
  assert.equal(arrangeLines('Colours: red, blue, and green.', 'bullets'), 'Colours:\n• red\n• blue\n• green');
  assert.equal(pointsIn('Τα σημεία (1, 2), (3, 4), (5, 6)'), 1, 'coordinates are no list');
  assert.equal(pointsIn('3,5 και 4,2'), 1);
});

test('a long line that was broken for room is still one line', () => {
  const text = 'Κάθε σώμα διατηρεί την κατάσταση της\nκίνησής του αν δεν ασκείται δύναμη.\nΗ επιτάχυνση είναι ανάλογη της\nδύναμης.\nΔράση και αντίδραση.';
  assert.deepEqual(rowsOf(text).map((r) => [r.from, r.to]), [[0, 1], [2, 3], [4, 4]]);
  assert.equal(arrangeLines(text, 'number'), '1. Κάθε σώμα διατηρεί την κατάσταση της\nκίνησής του αν δεν ασκείται δύναμη.\n2. Η επιτάχυνση είναι ανάλογη της\nδύναμης.\n3. Δράση και αντίδραση.');
  // Numbered once, its broken lines are still read as one.
  assert.deepEqual(rowsOf(arrangeLines(text, 'number')!).length, 3);
  assert.equal(arrangeLines(text, 'remove', { line: 2 }), 'Κάθε σώμα διατηρεί την κατάσταση της\nκίνησής του αν δεν ασκείται δύναμη.\nΔράση και αντίδραση.');
});

test('one line out, one more in: the numbers go on', () => {
  const list = '1. ένα\n2. δύο\n3. τρία';
  assert.equal(arrangeLines(list, 'remove', { line: 2 }), '1. ένα\n2. τρία');
  assert.equal(arrangeLines(`Αριθμοί:\n${list}`, 'remove', { line: 2 }), 'Αριθμοί:\n1. ένα\n2. τρία', 'the one with the number, not counting the heading');
  assert.equal(arrangeLines('Αριθμοί\nένα\nδύο', 'remove', { line: 2 }), 'Αριθμοί\nδύο');
  assert.equal(arrangeLines(list, 'remove', { line: -1 }), '1. ένα\n2. δύο');
  assert.equal(arrangeLines(list, 'remove', { line: 7 }), null);
  assert.equal(arrangeLines('μόνο αυτή', 'remove', { line: 1 }), null);
  assert.equal(arrangeLines(list, 'add', { text: 'τέσσερα' }), '1. ένα\n2. δύο\n3. τρία\n4. τέσσερα');
  assert.equal(arrangeLines(LIST, 'add', { text: 'σύκο' }), `${LIST}\nσύκο`);
  assert.equal(arrangeLines('όριο της $\\frac{x}{2}$', 'capitals'), 'ΟΡΙΟ ΤΗΣ $\\frac{x}{2}$');
});

const room = (elements: unknown[], language = 'el') => ({ language, code: 'T', title: '', polls: [], questions: [], currentPageId: 'p', students: [], artifacts: [], snapshots: [], pages: [{ id: 'p', title: 't', background: 'plain', elements, createdAt: 1 }] }) as unknown as RoomState;
const text = (id: string, t: string, at = 1): TextElement => ({ id, kind: 'text', x: 40, y: 80, text: t, color: '#000', fontSize: 40, createdAt: at });
const said = (s: string, elements: unknown[] = [text('a', LIST), text('b', 'μια πρόταση', 2)]) => instantAction(s, room(elements), { selectedIds: [] } as never)?.action as VoiceAction | undefined;

test('said in words, at once', () => {
  for (const [s, want] of [
    ['αρίθμησε τις γραμμές', { how: 'number' }], ['βάλε αριθμούς στις γραμμές', { how: 'number' }], ['number the lines', { how: 'number' }], ['put numbers in front of each line', { how: 'number' }], ['κάνε το αριθμημένη λίστα', { how: 'number' }],
    ['κάνε το λίστα με κουκκίδες', { how: 'bullets' }], ['βάλε κουκκίδες στις γραμμές', { how: 'bullets' }], ['make it a bullet list', { how: 'bullets' }], ['add bullets', { how: 'bullets' }], ['βγάλε τους αριθμούς', { how: 'plain' }], ['remove the bullets', { how: 'plain' }],
    ['βάλε τα σε αλφαβητική σειρά', { how: 'sort' }], ['ταξινόμησε τη λίστα αλφαβητικά', { how: 'sort' }], ['sort the lines alphabetically', { how: 'sort' }], ['put them in alphabetical order', { how: 'sort' }],
    ['ανακάτεψε τις γραμμές', { how: 'shuffle' }], ['shuffle the list', { how: 'shuffle' }], ['βάλε τις γραμμές σε τυχαία σειρά', { how: 'shuffle' }], ['αντίστρεψε τη σειρά', { how: 'reverse' }],
    ['σβήσε τη δεύτερη γραμμή', { how: 'remove', line: 2 }], ['delete the last line', { how: 'remove', line: -1 }], ['σβήσε την τελευταία γραμμή', { how: 'remove', line: -1 }], ['delete line 3', { how: 'remove', line: 3 }],
    ['κάλυψε την τρίτη γραμμή', { how: 'cover', line: 3 }], ['hide the first line', { how: 'cover', line: 1 }], ['υπογράμμισε τη δεύτερη γραμμή', { how: 'mark', line: 2, style: 'underline' }], ['circle the last line', { how: 'mark', line: -1, style: 'circle' }],
    ['πρόσθεσε μια γραμμή: Σύκο', { how: 'add', text: 'Σύκο' }], ['add another line saying Red fruit', { how: 'add', text: 'Red fruit' }],
  ] as const) assert.deepEqual(said(s), { kind: 'text_lines', elementId: 'a', ...want }, s);
  assert.deepEqual(said('κάνε το κείμενο κεφαλαία'), { kind: 'text_lines', elementId: 'b', how: 'capitals' });
  // The one that is selected comes before the newest.
  assert.equal((instantAction('αρίθμησε τις γραμμές', room([text('a', LIST), text('c', LIST, 5)]), { selectedIds: ['a'] } as never)?.action as VoiceAction).elementId, 'a');
});

test('what may be about something else stays with the AI, or with what it was', () => {
  assert.equal(said('βάλε κουκκίδες')?.kind, 'set_background');
  for (const s of ['σβήσε τη δεύτερη γραμμή', 'hide the first line']) assert.notEqual(said(s, [text('a', LIST), { id: 'd', kind: 'diagram', x: 0, y: 0, spec: { type: 'table', head: ['α'], rows: [['β']] } }])?.kind, 'text_lines', s);
  for (const s of ['αρίθμησε τις γραμμές', 'sort the lines alphabetically']) assert.notEqual(said(s, [text('b', 'μια πρόταση')])?.kind, 'text_lines', s);
  for (const s of ['ανακάτεψε τους μαθητές', 'shuffle the students', 'γράψε το με άλλα λόγια', 'σβήσε την τελευταία διαφάνεια', 'κάνε μια λίστα με τους πλανήτες', 'χώρισε τον πίνακα σε γραμμές', 'βάλε γραμμές']) assert.notEqual(said(s)?.kind, 'text_lines', s);
});

test('where one line stands on the board, and a list that grew too long', () => {
  const el = text('a', LIST), all = getElementBounds(el), rows = [0, 1, 2].map((i) => linesBox(el, i, i));
  assert.ok(Math.abs(rows[0].y - all.y) < 1 && Math.abs(rows[2].y + rows[2].h - all.y - all.h) < 1);
  for (const i of [0, 1]) assert.ok(Math.abs(rows[i].y + rows[i].h - rows[i + 1].y) < 1 && rows[i].h > 30);
  const long = fittedText({ ...el, y: 300, text: Array.from({ length: 12 }, (_, i) => `γραμμή ${i}`).join('\n') }), b = getElementBounds(long);
  assert.ok(b.y + b.h <= 884 && long.fontSize < 40 && long.fontSize >= 20);
});
