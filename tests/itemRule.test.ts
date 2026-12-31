/** «Σβήσε το γράφημα», "make the triangle bigger": an item of the slide by its name, at once when only one can be meant. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { instantAction, oneByOne } from '../server/ai/voiceCommandEngine';
import type { BoardElement } from '../shared/types';
import { stressRoom } from './benchmarks/stressIntents';

const at = { x: 0, y: 0, createdAt: 1 };
const graph = { ...at, id: 'graph', kind: 'diagram', width: 800, height: 600, spec: { type: 'graph', title: 'y = x²', curves: [{ expr: 'x^2' }] } };
const figure = (id: string, title: string) => ({ ...at, id, kind: 'diagram', width: 400, height: 300, spec: { type: 'geometry', title, points: [], segments: [] } });
const circle = (id = 'circle') => ({ ...at, id, kind: 'shape', shapeType: 'ellipse', x1: 0, y1: 0, x2: 200, y2: 200 });
const text = (id: string, words: string, fontSize = 26, more = {}) => ({ ...at, id, kind: 'text', text: words, fontSize, color: '#000', ...more });
const formula = { ...at, id: 'math', kind: 'math', latex: 'p = mv', fontSize: 36 };

function does(said: string, elements: unknown[], cards: unknown[] = []): unknown {
  const room = stressRoom();
  room.pages.find((p) => p.id === room.currentPageId)!.elements = elements as BoardElement[];
  room.pinnedWidgets = cards as never;
  room.language = /[α-ω]/i.test(said) ? 'el' : 'en';
  const a = instantAction(said, room, { touchedId: (elements as BoardElement[]).at(-1)?.id }).action;
  if (!a) return null;
  return [a.kind.replace('_element', ''), a.elementId, a.size, a.color, a.position ?? a.slide].filter(Boolean).join(' ');
}
const all = (elements: unknown[], pairs: Array<[string, unknown]>) => { for (const [said, want] of pairs) assert.equal(does(said, elements), want, said); };

test('the one item of that name is deleted, sized, coloured, moved, copied', () => {
  all([graph, circle(), text('title', 'Κρούσεις', 48), text('line', 'Η ορμή διατηρείται'), formula], [
    ['σβήσε το γράφημα', 'delete graph'], ['delete the graph', 'delete graph'], ['κάνε το γράφημα πιο μικρό', 'edit graph smaller'], ['enlarge the graph', 'edit graph bigger'],
    ['πήγαινε το γράφημα αριστερά', 'move graph left'], ['αντέγραψε το γράφημα', 'copy graph'], ['copy the circle', 'copy circle'], ['στείλε τον κύκλο στην επόμενη διαφάνεια', 'move_to_slide circle next'],
    ['κάνε τον τύπο κόκκινο', 'edit math red'], ['make the title blue', 'edit title blue'], ['κάνε τον τίτλο κόκκινο και πιο μεγάλο', 'edit title bigger red'], ['make the title bigger and blue', 'edit title bigger blue'], ['κάνε το κόκκινο και μεγαλύτερο', 'edit math bigger red'], ['βγάλε τον τίτλο', 'delete title'], ['σβήσε τον κύκλο από τον πίνακα', 'delete circle'],
    // "It" is the item used last.
    ['αντέγραψέ το', 'copy math'], ['make a copy', 'copy math'],
  ]);
});

test('two of that name, none, or something else in the sentence: the AI sees the slide', () => {
  all([graph, circle(), circle('second'), text('title', 'Κρούσεις', 48)], [['σβήσε τον κύκλο', null], ['σβήσε το σχήμα', null], ['make the drawing bigger', null], ['σβήσε το τρίγωνο', null], ['κάνε το γράφημα κόκκινο', null], ['σβήσε το γράφημα και γράψε Τέλος', null], ['βάλε τον τίτλο Ορμή', null], ['κάνε τον κύκλο με ακτίνα 5', null]]);
  // A triangle with its inscribed circle is no circle to delete.
  all([figure('both', 'Τρίγωνο με εγγεγραμμένο κύκλο')], [['σβήσε τον κύκλο', null], ['σβήσε το σχήμα', 'delete both']]);
  all([figure('tri', 'Ορθογώνιο τρίγωνο')], [['σβήσε το τρίγωνο', 'delete tri'], ['κάνε το τρίγωνο ισόπλευρο', null]]);
  assert.notEqual(does('σβήσε το γράφημα', [graph], [{ id: 'w', artifactId: 'lab:projectile', widgetKind: 'lab:projectile', pageId: stressRoom().currentPageId, x: 0, y: 0, width: 900, height: 600 }]), 'delete graph', 'the experiment has a graph too');
});

test('a sticky note by its colour or its words', () => {
  const note = (id: string, paper: string) => text(id, id, 24, { boxColor: paper });
  all([note('Μάζα', 'amber'), note('Βάρος', 'rose'), note('Force', 'rose'), note('x+1 (?', 'sky')], [
    ['σβήσε το κίτρινο αυτοκόλλητο', 'delete Μάζα'], ['σβήσε το ροζ αυτοκόλλητο', null], ['σβήσε το αυτοκόλλητο', null], ['σβήσε το αυτοκόλλητο που λέει Βάρος', 'delete Βάρος'],
    ['κάνε το αυτοκόλλητο Μάζα πιο μεγάλο', 'edit Μάζα bigger'], ['delete the Force note', 'delete Force'], ['copy the yellow sticky note', 'copy Μάζα'],
  ]);
});

test('two such requests in one sentence, the second about the same item', () => {
  const room = stressRoom();
  room.pages.find((p) => p.id === room.currentPageId)!.elements = [graph, text('title', 'Κρούσεις', 48)] as unknown as BoardElement[];
  room.pinnedWidgets = [];
  const steps = (said: string) => oneByOne(said, room)?.map((a) => [a.kind, a.elementId, a.size ?? a.position ?? a.color ?? a.text].filter(Boolean).join(' ')) ?? null;
  assert.deepEqual(steps('κάνε το γράφημα πιο μικρό και πήγαινέ το αριστερά'), ['edit_element graph smaller', 'move_element graph left']);
  assert.deepEqual(steps('delete the graph and make the title red'), ['delete_element graph', 'edit_element title red']);
  assert.deepEqual(steps('σβήσε το γράφημα και γράψε Τέλος'), ['delete_element graph', 'write_on_board Τέλος']);
  // "It" after a removal is nothing, and an explanation needs the AI.
  assert.equal(steps('σβήσε το γράφημα και σβήσε το'), null);
  assert.equal(steps('move the graph to the left and explain it'), null);
});
