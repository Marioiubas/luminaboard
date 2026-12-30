import assert from 'node:assert/strict';
import test from 'node:test';
import { instantAction } from '../server/ai/voiceCommandEngine';
import { stressRoom } from './benchmarks/stressIntents';
import { extractJsonObject } from '../server/ai/jsonHelper';
import { bookThenLab } from '../server/ai/bookRule';
import { notOnSlide } from '../server/ai/cardRule';
import { besideACard, roomBeside, saysBeside, sharedSpace } from '../client/src/utils/sideBySide';
import { cardSized } from '../client/src/utils/boardComposer';
import { roomManager } from '../server/roomManager';
import type { BoardElement, PinnedWidget, RoomState } from '../shared/types';

/** A slide with three lines of text and these cards on it. */
function slide(cards: Array<'lab' | 'pendulum' | 'book' | 'tool'>, language: 'el' | 'en' = 'el', lines = 3): RoomState {
  const room = { ...stressRoom(), language } as RoomState, page = room.pages.find((p) => p.id === room.currentPageId)!;
  page.elements = Array.from({ length: lines }, (_, i) => ({ id: `t${i}`, kind: 'text', x: 40, y: 60 + i * 70, text: ['Βολή', 'v = 20 m/s', 'Γωνία 30'][i], color: '#111', fontSize: 28, createdAt: i }) as unknown as BoardElement);
  const kinds = { lab: ['LAB', 'lab:1', 'lab:projectile'], pendulum: ['PEN', 'lab:2', 'lab:pendulum'], book: ['BOOK', 'book:1', 'book:b-fysiki:1'], tool: ['CALC', 'toolkit:scientific_calculator', 'scientific_calculator'] };
  room.pinnedWidgets = cards.map((c, i) => ({ id: kinds[c][0], artifactId: kinds[c][1], widgetKind: kinds[c][2], pageId: page.id, x: 40 + i * 300, y: 100, width: 500, height: 500 }) as PinnedWidget);
  return room;
}
const says = (text: string, room: RoomState, touchedId?: string) => instantAction(text, room, { selectedIds: [], touchedId } as never)?.action as unknown as Record<string, unknown> | null | undefined;

test('cleaning the board, and removing what lies on it', () => {
  for (const [text, lang] of [['καθάρισε τον πίνακα', 'el'], ['σβήσε τα όλα', 'el'], ['clear the board', 'en']] as const) assert.equal(says(text, slide(['lab'], lang))?.kind, 'clear_board', text);
  for (const [text, lang, id] of [['βγάλε το πείραμα', 'el', 'LAB'], ['κλείσε το εκκρεμές', 'el', 'PEN'], ['σβήσε το βιβλίο', 'el', 'BOOK'], ['remove the experiment from the board', 'en', 'LAB'], ['take the book off the board', 'en', 'BOOK'], ['close the calculator', 'en', 'CALC']] as const) {
    const a = says(text, slide(id === 'PEN' ? ['lab', 'pendulum'] : ['lab', 'book', 'tool'], lang));
    assert.deepEqual([a?.kind, a?.elementId], ['delete_element', id], text);
  }
  // Only what is written: the experiment stays.
  assert.deepEqual(says('καθάρισε τον πίνακα εκτός από το πείραμα', slide(['lab', 'book'])), { kind: 'clear_board', elementIds: ['LAB'] });
  assert.deepEqual(says('clear the board except the experiment', slide(['lab', 'book'], 'en')), { kind: 'clear_board', elementIds: ['LAB'] });
});

test('"it" is the card touched last, or the only thing on the slide', () => {
  assert.deepEqual(says('πήγαινέ το δεξιά', slide(['lab', 'book']), 'BOOK'), { kind: 'move_element', elementId: 'BOOK', position: 'right' });
  assert.deepEqual(says('move it to the bottom left', slide(['lab'], 'en', 0)), { kind: 'move_element', elementId: 'LAB', position: 'bottom-left' });
  assert.deepEqual(says('make it smaller', slide(['lab'], 'en', 0)), { kind: 'edit_element', elementId: 'LAB', size: 'smaller' });
  assert.deepEqual(says('κλείσε τη', { ...slide(['lab', 'tool']), activeArtifactId: undefined } as RoomState, 'CALC'), { kind: 'delete_element', elementId: 'CALC' });
  // With writing beside it nobody can tell: not at once.
  assert.notEqual(says('move it to the right', slide(['lab'], 'en'))?.kind, 'move_element');
});

test('an experiment that is not on this slide is never replaced by something else', () => {
  const none = (text: string, room: RoomState) => says(text, room) as { kind: string; reply?: string } | null;
  assert.deepEqual(none('keep the notes and throw away the experiment', slide([], 'en')), { kind: 'none', reply: 'There is no experiment on this slide.' });
  assert.deepEqual(none('κράτα τις σημειώσεις και πέτα το πείραμα', slide([])), { kind: 'none', reply: 'Δεν υπάρχει πείραμα σε αυτή τη διαφάνεια.' });
  assert.equal(none('keep the notes and throw away the experiment', slide(['lab'], 'en'))?.kind, 'delete_element');
  assert.equal(none('throw the experiment away', slide(['lab'], 'en'))?.kind, 'delete_element');
  const far = slide(['lab'], 'en');
  far.pages.push({ ...far.pages[0], id: 'other', elements: [] });
  far.pinnedWidgets[0].pageId = 'other';
  assert.match(none('remove the experiment', far)!.reply!, new RegExp(`There is one on slide ${far.pages.length}\\.$`));
  // The word is written on the slide: the writing may be meant.
  const written = slide([]);
  (written.pages.find((p) => p.id === written.currentPageId)!.elements[0] as { text: string }).text = 'Πείραμα 1';
  assert.equal(notOnSlide('σβήσε το πείραμα', written), null);
  for (const text of ['πάρε το πείραμα με τις βολές', 'γράψε ότι το πείραμα τελείωσε', 'κράτα τις σημειώσεις']) assert.equal(notOnSlide(text, slide([])), null, text);
});

test('when the AI corrects itself in one reply, the correction counts', () => {
  const wrong = '{"steps":[{"kind":"delete_element","target":"#1"}],"say":"Done"}', right = '{"steps":[{"kind":"none","reply":"No {experiment} here"}]}';
  assert.deepEqual(extractJsonObject(`${wrong}\n\nWait, the experiment isn't on this slide. Let me fix that:\n\n${right}`), JSON.parse(right));
  assert.throws(() => extractJsonObject(`${wrong}\n${right}`)); // two answers and no word about which
  assert.throws(() => extractJsonObject(`${wrong} and also this one here {"note":1}`));
});

test('side by side, to another slide, back again', () => {
  assert.deepEqual(says('βάλε το πείραμα και το βιβλίο δίπλα δίπλα', slide(['lab', 'book'])), { kind: 'arrange', how: 'side_by_side', elementIds: ['LAB', 'BOOK'] });
  assert.deepEqual(says('put the experiment and the book side by side', slide(['lab', 'book'], 'en')), { kind: 'arrange', how: 'side_by_side', elementIds: ['LAB', 'BOOK'] });
  assert.deepEqual(says('πήγαινε το πείραμα σε νέα διαφάνεια', slide(['lab'])), { kind: 'move_to_slide', elementId: 'LAB', slide: 'new' });
  assert.deepEqual(says('copy the experiment to the next slide', slide(['lab'], 'en')), { kind: 'move_to_slide', elementId: 'LAB', slide: 'next', copy: true });
  assert.deepEqual(says('φέρε πίσω το πείραμα', slide([])), { kind: 'run_experiment', act: 'bring_back' });
});

test('cards and writing share the slide without lying on each other', () => {
  const w = (id: string, x: number, width = 1040, height = 660) => ({ id, x, y: 100, width, height });
  const box = (e: BoardElement) => ({ x: (e as { x: number }).x, y: (e as { y: number }).y, ...(e.kind === 'shape' ? { w: e.x2 - e.x1, h: e.y2 - e.y1, x: e.x1, y: e.y1 } : { w: 300, h: 40 }) });
  const text = [{ id: 't', kind: 'text', x: 700, y: 100 } as unknown as BoardElement];
  for (const written of [[], text]) {
    const out = sharedSpace([w('a', 0), w('b', 500, 740, 800)], written, box)!;
    const [a, b] = out.cards.map((c) => c.box);
    assert.ok(a.x + a.width <= b.x && b.x + b.width <= 1600 && a.x >= (written.length ? 324 : 0), JSON.stringify(out.cards));
    for (const c of [a, b]) assert.ok(c.y >= 0 && c.y + c.height <= 900);
  }
  assert.equal(sharedSpace([w('a', 0), w('b', 1), w('c', 2), w('d', 3)], text, box), null);
  for (const [text, yes] of [['φέρε το βιβλίο και βάλε δίπλα το πείραμα', true], ['put notes next to the experiment', true], ['άνοιξε το πείραμα', false], ['open the experiment', false]] as const) assert.equal(saysBeside(text), yes, text);
  // «Γράψε … δίπλα στο πείραμα»: the experiment gives way, and what is written stays in one column with the new line.
  const full = { id: 'lab', x: 280, y: 120, width: 1040, height: 660 };
  const first = roomBeside(full, [], 300, 60, box)!;
  assert.ok(first.at.x >= 24 && first.at.x + 300 < first.box.x && first.box.x + first.box.width <= 1600 && first.box.width >= 600, JSON.stringify(first));
  const under = roomBeside({ ...full, ...first.box }, text, 250, 60, box)!, last = Math.max(...text.map((el) => box(el).y + box(el).h));
  assert.ok(under.at.y >= last && under.at.x + 250 < under.box.x, JSON.stringify(under));
  assert.equal(roomBeside(full, [], 1000, 60, box), null);
  for (const [t, yes] of [['γράψε Άσκηση 1 δίπλα στο πείραμα', true], ['write it next to the book', true], ['γράψε Άσκηση 1 δίπλα', false], ['γράψε για το πείραμα', false]] as const) assert.equal(besideACard(t), yes, t);
  // However often it is asked, a card stays on the slide and can be read.
  let big = w('a', 300), small = w('a', 300);
  for (let i = 0; i < 8; i++) {
    big = { ...big, ...cardSized(big, 'bigger') };
    small = { ...small, ...cardSized(small, 'smaller') };
  }
  assert.ok(big.x >= 0 && big.y >= 0 && big.x + big.width <= 1600 && big.y + big.height <= 900, JSON.stringify(big));
  assert.ok(small.width >= 360 && small.height >= 260, JSON.stringify(small));
});

test('a slide that is cleared or deleted takes its cards with it, and no other slide’s', () => {
  const { room } = roomManager.createRoom({ title: 'Κάρτες', subject: 'Φυσική' }), a = room.pages[0].id, b = 'page-b';
  roomManager.addSmartSlides(room.code, [{ id: b, title: 'Β', background: 'white', elements: [], createdAt: 1 }] as never);
  const card = (id: string, pageId: string) => ({ id, artifactId: `lab:${id}`, widgetKind: 'lab:projectile', pageId, x: 0, y: 0, width: 500, height: 500 }) as PinnedWidget;
  for (const w of [card('one', a), card('two', b)]) roomManager.pinWidget(room.code, w);
  roomManager.clearPage(room.code, a);
  assert.deepEqual(roomManager.getRoom(room.code)!.pinnedWidgets.map((w) => w.id), ['two']);
  roomManager.deletePage(room.code, b);
  assert.deepEqual(roomManager.getRoom(room.code)!.pinnedWidgets, []);
});

test('the page of the book and an experiment named beside it: both, without the AI', () => {
  for (const text of ['φέρε τη σελίδα του βιβλίου της Β Λυκείου για την ορμή και βάλε δίπλα το πείραμα με τις κρούσεις', 'bring the book page about momentum and put the collisions experiment next to it']) {
    const steps = bookThenLab(text);
    assert.deepEqual(steps?.map((s) => [s.kind, s.lab ?? s.part]), [['open_book', 'page'], ['open_lab', 'collision']], text);
  }
  assert.equal(bookThenLab('φέρε τη σελίδα του βιβλίου για έργο και ενέργεια'), null);
  assert.equal(bookThenLab('φέρε το βιβλίο στην ορμή και ένα πείραμα')?.[1].lab, 'for_unit');
});
