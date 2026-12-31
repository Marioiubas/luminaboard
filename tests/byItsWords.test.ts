import assert from 'node:assert/strict';
import test from 'node:test';
import { instantAction, oneByOne } from '../server/ai/voiceCommandEngine';
import type { VoiceAction } from '../shared/types';
import { stressRoom } from './benchmarks/stressIntents';

/** «Υπέρ» at the left, «Κατά» at the right (Pros and Cons in an English class), and a triangle. */
function said(text: string, touched?: string, more: object[] = []): string {
  const r = stressRoom(), el = /[α-ω]/i.test(text), p = r.pages.find((x) => x.id === r.currentPageId)!, own = { kind: 'text', y: 60, fontSize: 28, color: '#000' };
  r.language = el ? 'el' : 'en';
  r.pinnedWidgets = [];
  p.elements = [{ ...own, id: 'PRO', x: 120, text: el ? 'Υπέρ' : 'Pros', createdAt: 0 }, { ...own, id: 'CON', x: 880, text: el ? 'Κατά' : 'Cons', createdAt: 1 }, { id: 'TRI', kind: 'shape', shapeType: 'triangle', x1: 600, y1: 400, x2: 800, y2: 600, color: '#000', width: 3, createdAt: 2 }, ...more] as never;
  const one = instantAction(text, r, { touchedId: touched }).action, all: VoiceAction[] | null = one ? [one] : oneByOne(text, r);
  return all?.map((a) => [a.kind, a.elementId, a.toElementId, a.style, a.text, a.color, a.size, a.position, a.near, a.side].filter(Boolean).join(' ')).join(' | ') ?? 'AI';
}
const all = (pairs: string[][], touched?: string) => pairs.forEach(([text, want]) => assert.equal(said(text, touched), want, text));

test('a text of the slide is called by its own words', () => all([
  ['κύκλωσε το Υπέρ', 'highlight_element PRO circle Υπέρ'], ['underline Cons', 'highlight_element CON underline Cons'], ['βάλε το Υπέρ σε πλαίσιο', 'highlight_element PRO box'], ['put Pros in a circle', 'highlight_element PRO circle'],
  ['κάνε το Κατά κόκκινο', 'edit_element CON red'], ['μεγάλωσε το υπέρ', 'edit_element PRO bigger'], ['change Pros to Advantages', 'edit_element PRO Advantages'], ['μετονόμασε το Κατά σε Μειονεκτήματα', 'edit_element CON Μειονεκτήματα'],
  ['σβήσε το Υπέρ', 'delete_element PRO'], ['σβήσε τη λέξη Υπέρ', 'delete_element PRO'], ['copy Pros', 'copy_element PRO'], ['hide Pros', 'cover Pros'], ['μετακίνησε το Υπέρ πάνω', 'move_element PRO top'],
  ['βάλε ένα βέλος από το Υπέρ στο Κατά', 'connect_elements PRO CON'], ['connect Pros and Cons', 'connect_elements PRO CON'], ['draw an arrow from the triangle to Pros', 'connect_elements TRI PRO'],
]));

test('what is written goes next to it or under it, without its name', () => all([
  // "Cheap under Pros" was written, all of it.
  ['write cheap under Pros', 'write_on_board Cheap PRO under'], ['γράψε κάτω από το Κατά ακριβό και αργό', 'write_on_board Ακριβό και αργό CON under'], ['βάλε ένα αυτοκόλλητο δίπλα στο Υπέρ που λέει προσοχή', 'add_sticky Προσοχή PRO beside'],
  ['write cheap under Pros and expensive under Cons', 'write_on_board Cheap PRO under | write_on_board Expensive CON under'], ['γράψε κάτω από το Υπέρ φθηνό και κάτω από το Κατά ακριβό', 'write_on_board Φθηνό PRO under | write_on_board Ακριβό CON under'],
  ['write it under Pros', 'AI'], ['γράψε το κάτω από το Υπέρ', 'AI'], ['write two examples under Pros', 'AI'], ['γράψε έναν ορισμό κάτω από το Υπέρ', 'AI'],
]));

test('two items in one sentence', () => all([
  ['κάνε το Υπέρ πράσινο και το Κατά κόκκινο', 'edit_element PRO green | edit_element CON red'], ['delete Pros and Cons', 'delete_element PRO | delete_element CON'], ['σβήσε το τρίγωνο και το Υπέρ', 'delete_element TRI | delete_element PRO'],
  ['circle Pros and underline Cons', 'highlight_element PRO circle Pros | highlight_element CON underline Cons'], ['κάνε το Υπέρ κόκκινο και υπογράμμισέ το', 'edit_element PRO red | highlight_element PRO underline'],
  ['κάνε όλα τα κείμενα μπλε', 'edit_element PRO blue | edit_element CON blue'],
]));

test('"it" can be marked and said otherwise', () => {
  all([['κύκλωσέ το', 'highlight_element PRO circle'], ['cross it out', 'highlight_element PRO strike'], ['άλλαξέ το σε Πλεονεκτήματα', 'edit_element PRO Πλεονεκτήματα'], ['change it to red', 'AI'], ['change it to a circle', 'AI'], ['change it to Greek', 'AI'], ['άλλαξέ το σε κάτι άλλο', 'AI']], 'PRO');
  assert.equal(said('change it to Advantages', 'TRI'), 'AI', 'a triangle has no words');
});

test('only when one thing can be meant', () => {
  assert.equal(said('delete Pros', undefined, [{ id: 'P2', kind: 'text', x: 40, y: 700, text: 'Pros', fontSize: 28, color: '#000', createdAt: 5 }]), 'AI', 'two of them');
  assert.equal(said('σβήσε το Υπέρ', undefined, [{ id: 'D', kind: 'diagram', x: 40, y: 500, width: 300, height: 200, spec: { type: 'flow', title: 'Υπέρ και κατά' }, createdAt: 5 }]), 'AI', 'a drawing of that name');
  all([['εξήγησε το Υπέρ', 'AI'], ['draw a line from Pros to Cons', 'AI'], ['connect the points A and B', 'AI'], ['write three pros and three cons', 'AI'], ['γράψε τα υπέρ και τα κατά της πυρηνικής ενέργειας', 'AI'], ['γράψε τρία υπέρ και δύο κατά', 'AI']]);
});

test('a title is written as one', () => all([
  ['βάλε τίτλο Κύματα', 'write_on_board Κύματα large top'], ["add the title Ohm's law", "write_on_board Ohm's law large top"], ['βάλε έναν τίτλο που λέει Κύματα', 'write_on_board Κύματα large top'],
  ['βάλε τίτλο', 'AI'], ['βάλε τίτλο στο γράφημα', 'AI'], ['add a title to the graph', 'AI'], ['add a title slide', 'AI'], ['βάλε έναν τίτλο για τα κύματα', 'AI'], ['βάλε τίτλο Κύματα και σχεδίασε ένα ημίτονο', 'AI'],
]));
