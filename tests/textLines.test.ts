import test from 'node:test';
import assert from 'node:assert/strict';
import { arrangeLines, pointsIn, rowsOf } from '../shared/textLines';
import { instantAction } from '../server/ai/voiceCommandEngine';
import { coverFor, lidsMoved, lidsOf, asColumns, asStickies, coversOfLines, coversOn, notesInRows, notesOn, stickyText, coversToShow, fittedText, linesBox } from '../client/src/utils/boardTools';
import { getElementBounds } from '../client/src/utils/canvasRenderer';
import { formulaRows } from '../client/src/utils/voiceBoard';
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

test('the points of a list are covered one by one, and shown again in order', () => {
  const list = text('a', 'Φρούτα:\nμήλο\nαχλάδι που είναι πιο μακρύ\nκεράσι'), covers = coversOfLines(list), lid = { id: 'c', kind: 'shape', cover: true, x1: 0, y1: 0, x2: 9, y2: 9 };
  assert.equal(covers.length, 3, 'the heading stays'); assert.equal(new Set(covers.map((c) => c.x2 - c.x1)).size, 1, 'all as wide');
  for (const i of [0, 1]) assert.ok(covers[i].y2 <= covers[i + 1].y1);
  assert.deepEqual(coversOfLines(list, -2, 2).map((c) => c.y1), covers.slice(1).map((c) => c.y1)); assert.equal(coversOfLines(list, 9).length, 0);
  // Small letters: still from the top down, whatever order they came in.
  const small = coversOfLines({ ...list, fontSize: 22 }); assert.deepEqual(coversToShow([small[2], small[0], small[1]], { which: 'next' }), [small[0]]);
  for (const [s, want] of [['κάλυψε τις γραμμές μία μία', {}], ['cover the lines one by one', {}], ['κάλυψε όλες τις γραμμές', {}], ['κρύψε τις δύο τελευταίες γραμμές', { line: -2, count: 2 }], ['hide the first 2 lines', { line: 1, count: 2 }]] as const) assert.deepEqual(said(s), { kind: 'text_lines', elementId: 'a', how: 'cover', ...want }, s);
  assert.deepEqual(said('κρύψε τις λέξεις μήλο και κεράσι'), { kind: 'cover', text: 'μήλο, κεράσι' }); assert.deepEqual(said('hide the word αχλάδι'), { kind: 'cover', text: 'αχλάδι' }); assert.notEqual(said('κρύψε τη λέξη ολοκλήρωμα')?.kind, 'cover');
  for (const [s, which] of [['δείξε το επόμενο', 'next'], ['show the next one', 'next'], ['δείξε την επόμενη γραμμή', 'next'], ['next line', 'next'], ['δείξε όλες τις γραμμές', 'all'], ['show them all', 'all']]) assert.deepEqual(said(s, [list, lid]), { kind: 'uncover', which }, s);
  for (const s of ['show the next one', 'draw the next one', 'draw the exit']) assert.notEqual(said(s)?.kind, 'plot', s);
  assert.deepEqual(said('δείξε τη δεύτερη γραμμή', [list, lid]), { kind: 'text_lines', elementId: 'a', how: 'show', line: 2 }); assert.notEqual(said('δείξε τη δεύτερη γραμμή', [list])?.kind, 'text_lines');
  for (const s of ['διάλεξε μια γραμμή στην τύχη', 'pick a random line', 'choose one item from the list at random']) assert.deepEqual(said(s, [list]), { kind: 'chance', chance: 'choice', options: ['μήλο', 'αχλάδι που είναι πιο μακρύ', 'κεράσι'] }, s);
  assert.equal(said('επόμενη διαφάνεια', [list, lid])?.kind, 'next_slide');
  assert.deepEqual(said('plot e to the x')?.functions, ['y = e^x']); assert.deepEqual(said('plot a x plus b')?.functions, ['y = ax+b']);
});

test('lines change places, stand in two columns, and become sticky notes', () => {
  const list = 'Φρούτα:\nμήλο\nαχλάδι\nκεράσι\nσύκο', numbered = 'Βήματα:\n1. α\n2. β\n3. γ';
  assert.equal(arrangeLines(numbered, 'move', { line: -1, to: 1 }), 'Βήματα:\n1. γ\n2. α\n3. β'); assert.equal(arrangeLines(numbered, 'swap', { line: 1, to: 3 }), 'Βήματα:\n1. γ\n2. β\n3. α');
  assert.equal(arrangeLines(list, 'move', { line: -1, to: 1 }), 'Φρούτα:\nσύκο\nμήλο\nαχλάδι\nκεράσι', 'to the top is under the heading');
  assert.equal(arrangeLines(list, 'swap', { line: 1, to: 2 }), 'Φρούτα:\nαχλάδι\nμήλο\nκεράσι\nσύκο', 'the heading is not a line to swap');
  for (const [line, to] of [[9, 1], [1, 9], [2, 2]]) assert.equal(arrangeLines(numbered, 'move', { line, to }), null);
  const two = asColumns({ ...text('a', 'Βήματα:\n1. α\n2. β\n3. γ\n4. δ\n5. ε'), x: 1400 }, []);
  assert.ok(Array.isArray(two)); assert.deepEqual(two.map((c) => c.text), ['Βήματα:\n1. α\n2. β\n3. γ', '4. δ\n5. ε']);
  const [l, r] = two.map(getElementBounds); assert.ok(r.x > l.x + l.w && r.x + r.w <= 1600 && r.y > l.y, 'side by side, inside the slide, under the heading');
  assert.equal(asColumns(text('a', 'α\nβ\nγ'), []), 'short'); assert.equal(asColumns(text('a', 'α\nβ\nγ\nδ'), [text('b', 'εδώ γράφει κάτι άλλο')]), 'full');
  for (const n of [2, 5, 9, 15]) {
    const { head, notes } = asStickies(text('a', `Τίτλος:\n${Array.from({ length: n }, (_, i) => `${i + 1}. σημείο με λίγα λόγια ${i}`).join('\n')}`), [], 'sky'), at = notes.map(getElementBounds);
    assert.equal(notes.length, n); assert.equal(head?.text, 'Τίτλος:'); assert.ok(notes.every((s) => s.boxColor === 'sky' && s.text.startsWith('σημείο')));
    at.forEach((a, i) => { assert.ok(a.x >= 0 && a.x + a.w <= 1600 && a.y + a.h <= 900, `${n}: inside`); at.slice(i + 1).forEach((b) => assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${n}: apart`)); });
  }
  for (const [s, want] of [['βάλε την τρίτη γραμμή πρώτη', { how: 'move', line: 3, to: 1 }], ['move the last line to the top', { how: 'move', line: -1, to: 1 }], ['move line 3 up', { how: 'move', line: 3, to: 2 }], ['put the second line last', { how: 'move', line: 2, to: -1 }], ['αντάλλαξε την πρώτη και την τρίτη γραμμή', { how: 'swap', line: 1, to: 3 }], ['swap lines 1 and 3', { how: 'swap', line: 1, to: 3 }], ['χώρισε τη λίστα σε δύο στήλες', { how: 'columns' }], ['put the list in two columns', { how: 'columns' }], ['κάνε κάθε γραμμή αυτοκόλλητο', { how: 'stickies' }], ['turn each line into a sticky note', { how: 'stickies' }]] as const) assert.deepEqual(said(s, [text('a', list)]), { kind: 'text_lines', elementId: 'a', ...want }, s);
  assert.equal(said('χώρισε τον πίνακα σε δύο στήλες', [text('a', list)])?.kind, 'split_board'); assert.equal(said('swap slides 1 and 2', [text('a', list)])?.how, undefined);
});

test('a sticky note gets the words that were said, and never its own name', () => {
  for (const [s, want] of [['γράψε σε αυτοκόλλητο Καλημέρα', { text: 'Καλημέρα' }], ['πρόσθεσε ένα κίτρινο αυτοκόλλητο που λέει Άσκηση 3', { text: 'Άσκηση 3', stickyColor: 'amber' }], ['γράψε προσοχή σε ένα αυτοκόλλητο', { text: 'Προσοχή' }], ['add a sticky note saying Homework page 12', { text: 'Homework page 12' }], ['write Remember units on a pink sticky note', { text: 'Remember units', stickyColor: 'rose' }]] as const) assert.deepEqual(said(s, []), { kind: 'add_sticky', ...want }, s);
  // What to write has to be found first, or no words were said.
  for (const s of ['βάλε ένα αυτοκόλλητο με τον ορισμό της ορμής', 'write three examples of verbs on a sticky note', 'βάλε ένα αυτοκόλλητο', 'γράψε με αυτοκόλλητα τις ιδέες', 'γράψε το σε ένα αυτοκόλλητο']) assert.equal(said(s, []), null, s);
});

test('«Βήμα 1:» is a number like «1.»', () => {
  const steps = 'Step 1: Write it in\nstandard form.\nStep 2: Find the two values, one with + and one with −.\nStep 3: Check.';
  assert.deepEqual(rowsOf(steps).map((r) => r.marker), ['Step 1:', 'Step 2:', 'Step 3:']); assert.equal(pointsIn(steps), 3);
  assert.equal(arrangeLines(steps, 'swap', { line: 1, to: 3 })!.split('\n')[0], '1. Check.');
  assert.equal(arrangeLines('Βήμα 1: άλφα\nΒήμα 2: βήτα', 'reverse'), '1. βήτα\n2. άλφα');
  assert.equal(pointsIn('Step 4: Calculate the two values of x, one with + and one with −.'), 1, 'one step is not a list of names');
});

test('sticky notes are covered, counted, and their covers go with them', () => {
  const some = [text('a', 'μήλο')], how = (s: string) => { const a = said(s, some); return a?.kind === 'sticky_notes' ? a.how : a?.kind ?? null; };
  for (const [s, want] of [['κάλυψε τα αυτοκόλλητα', 'cover'], ['κρύψε όλα τα αυτοκόλλητα', 'cover'], ['cover the sticky notes', 'cover'], ['hide the sticky notes one by one', 'cover'], ['δείξε τα αυτοκόλλητα', 'show'], ['uncover all the sticky notes', 'show'],
    ['πόσα αυτοκόλλητα έχουμε;', 'count'], ['πόσα αυτοκόλλητα υπάρχουν στον πίνακα', 'count'], ['how many sticky notes are there on the board?', 'count'], ['count the sticky notes', 'count']] as const) assert.equal(how(s), want, s);
  for (const s of ['πόσα αυτοκόλλητα έχουν λάθος', 'κρύψε το αυτοκόλλητο με το μήλο', 'show the sticky notes with a mistake']) assert.ok(!['cover', 'show', 'count'].includes(String(how(s))), s);
  assert.equal(getElementBounds({ ...text('s', 'ω'), boxColor: 'amber', fontSize: 22 }).w, 22 * 4 + 32, 'as wide as its paper is drawn');
  const notes = ['ένα', 'δύο\nγραμμές', 'τρία'].map((s, i) => ({ ...text(`n${i}`, s), boxColor: 'amber' as const, fontSize: 22, x: 100 + i * 300, y: 300 }));
  const lids = notes.slice(0, 2).map((n) => coverFor(getElementBounds(n), 4)), all = [...notes, ...lids], next = notesInRows([notes[2], notes[1], notes[0]], [])!;
  assert.deepEqual(notes.map((n) => lidsOf(n, all).length), [1, 1, 0]);
  const moved = lidsMoved(notes, next, all); assert.equal(moved.length, 2);
  for (const [i, lid] of lids.entries()) { const m = moved.find((l) => l.id === lid.id)!, b = getElementBounds(next.find((n) => n.id === `n${i}`)!); assert.ok(m.x1 <= b.x && m.y1 <= b.y && m.x2 >= b.x + b.w && m.y2 >= b.y + b.h); }
});

test('all the sticky notes of a slide together', () => {
  const some = [text('a', 'μήλο')];
  for (const [s, want] of [['ανακάτεψε τα αυτοκόλλητα', { how: 'shuffle' }], ['shuffle the sticky notes', { how: 'shuffle' }], ['τακτοποίησε τα αυτοκόλλητα', { how: 'tidy' }], ['line up the sticky notes', { how: 'tidy' }], ['βάλε τα αυτοκόλλητα σε αλφαβητική σειρά', { how: 'sort' }], ['κάνε τα αυτοκόλλητα πράσινα', { how: 'color', stickyColor: 'emerald' }], ['make the sticky notes pink', { how: 'color', stickyColor: 'rose' }], ['κάνε τα αυτοκόλλητα λίστα', { how: 'list' }], ['turn the sticky notes into a list', { how: 'list' }], ['διάλεξε ένα αυτοκόλλητο στην τύχη', { how: 'pick' }], ['σβήσε όλα τα αυτοκόλλητα', { how: 'remove' }], ['delete all sticky notes', { how: 'remove' }]] as const) assert.deepEqual(said(s, some), { kind: 'sticky_notes', ...want }, s);
  assert.equal(said('ομαδοποίησε τα αυτοκόλλητα', some)?.kind, 'group_stickies');
  for (const s of ['σβήσε το αυτοκόλλητο με το μήλο', 'κάνε τη λίστα αυτοκόλλητα', 'σβήσε τα αυτοκόλλητα με λάθη']) assert.notEqual(said(s, some)?.kind, 'sticky_notes', s);
  const notes = Array.from({ length: 9 }, (_, i) => ({ ...text(`n${i}`, i % 2 ? 'ένα\nδύο\nτρία' : `σημείο ${i}`), boxColor: 'amber' as const, fontSize: 22, x: 60 + i * 11, y: 300 })), head = { ...text('h', 'Τίτλος'), x: 100, y: 60 };
  const rows = notesInRows(notes, [head, ...notes])!, at = rows.map(getElementBounds), h = getElementBounds(head);
  assert.deepEqual(rows.map((n) => n.id), notes.map((n) => n.id)); assert.deepEqual(notesOn([head, ...rows].reverse()).map((n) => n.id), notes.map((n) => n.id), 'read row by row');
  at.forEach((a, i) => { assert.ok(a.x >= 0 && a.x + a.w <= 1600 && a.y + a.h <= 900 && a.y > h.y + h.h); at.slice(i + 1).forEach((b) => assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y)); });
  assert.equal(stickyText('Ορμή: το γινόμενο της μάζας επί την ταχύτητα, $\\vec{p} = m \\cdot \\vec{v}$. Μονάδα: kg·m/s').split('\n').filter((l) => (l.match(/\$/g) ?? []).length % 2).length, 0, 'no formula is cut'); assert.ok(stickyText('Ορμή: το γινόμενο της μάζας ενός σώματος επί την ταχύτητά του').split('\n').every((l) => l.length <= 25));
});

test('wide points are broken again to stand in two columns, and the covers of a text are known', () => {
  const wide = { ...text('a', `Steps:\n${Array.from({ length: 5 }, (_, i) => `${i + 1}. Observe a phenomenon carefully and ask one good question about it`).join('\n')}`), x: 60, y: 60, fontSize: 32 }, two = asColumns(wide, [wide]);
  assert.ok(Array.isArray(two)); const [l, r] = two.map(getElementBounds); assert.ok(l.x + l.w <= r.x && r.x + r.w <= 1600 && l.y + l.h <= 900); assert.match(two[1].text, /^4\. /);
  const lids = coversOfLines(wide); assert.equal(coversOn(wide, [wide, ...lids, { ...lids[0], id: 'far', y1: 700, y2: 740 }]).length, 5);
});

test('formulas with their words stand in rows', () => {
  const f = (latex: string): VoiceAction => ({ kind: 'write_formula', latex }), w = (t: string): VoiceAction => ({ kind: 'write_on_board', text: t }), size = () => ({ w: 260, h: 90 }), long = 'Η εφαπτομένη μιας γωνίας είναι ο λόγος του ημιτόνου προς το συνημίτονό της. '.repeat(2);
  const steps = [{ kind: 'new_slide' } as VoiceAction, w('Τύποι'), f('a'), w(long), f('b'), w('Λίγα λόγια.'), f('c'), w(long)], rows = formulaRows(steps, size);
  assert.ok(rows); assert.equal(rows.formulas.size, 3); assert.equal(rows.words.size, 4);
  const at = [2, 4, 6].map((i) => [rows.formulas.get(steps[i])!, rows.words.get(steps[i + 1])!] as const);
  for (const [i, [m, t]] of at.entries()) { assert.ok(t.at.x > m.x + 260); if (i) assert.ok(m.y > at[i - 1][0].y + 90 && t.at.y > at[i - 1][1].at.y + at[i - 1][1].lines.length * at[i - 1][1].fontSize * 1.3); assert.ok(m.y + 90 <= 780); }
  assert.equal(formulaRows([f('a'), w('x')], size), null, 'one is no table'); assert.equal(formulaRows([...steps, { kind: 'draw_diagram', text: 'x' }], size), null); assert.equal(formulaRows([f('a'), f('b'), w('x')], size), null);
  assert.equal(formulaRows([f('a'), w(long.repeat(6)), f('b'), w(long.repeat(6))], size), null, 'too much for one slide');
});

test('where one line stands on the board, and a list that grew too long', () => {
  const el = text('a', LIST), all = getElementBounds(el), rows = [0, 1, 2].map((i) => linesBox(el, i, i));
  assert.ok(Math.abs(rows[0].y - all.y) < 1 && Math.abs(rows[2].y + rows[2].h - all.y - all.h) < 1);
  for (const i of [0, 1]) assert.ok(Math.abs(rows[i].y + rows[i].h - rows[i + 1].y) < 1 && rows[i].h > 30);
  const long = fittedText({ ...el, y: 300, text: Array.from({ length: 12 }, (_, i) => `γραμμή ${i}`).join('\n') }), b = getElementBounds(long);
  assert.ok(b.y + b.h <= 884 && long.fontSize < 40 && long.fontSize >= 20);
});
