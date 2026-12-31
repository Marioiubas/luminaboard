import assert from 'node:assert/strict';
import test from 'node:test';
import { instantAction, oneByOne } from '../server/ai/voiceCommandEngine';
import { resolveVoiceStep, buildVoiceContext } from '../server/ai/voiceContext';
import { nudged } from '../client/src/utils/voiceBoardOps';
import type { VoiceAction } from '../shared/types';
import { stressRoom } from './benchmarks/stressIntents';

const line = (id: string, text: string, x: number, y: number, more: object = {}) => ({ id, kind: 'text', text, x, y, fontSize: 28, color: '#000', createdAt: y, ...more });
const TRI = { id: 'TRI', kind: 'shape', shapeType: 'triangle', x1: 600, y1: 400, x2: 800, y2: 600, color: '#000', width: 3, createdAt: 2 };
function on(el: boolean, more: object[] = []) {
  const r = stressRoom(), p = r.pages.find((x) => x.id === r.currentPageId)!;
  r.language = el ? 'el' : 'en';
  r.pinnedWidgets = [];
  p.elements = [line('PRO', el ? 'Υπέρ' : 'Pros', 120, 120), line('CON', el ? 'Κατά' : 'Cons', 880, 120), TRI, ...more] as never;
  return r;
}
function said(text: string, touched?: string, more: object[] = []): string {
  const r = on(/[α-ω]/i.test(text), more), one = instantAction(text, r, { touchedId: touched }).action, all: VoiceAction[] | null = one ? [one] : oneByOne(text, r);
  return all?.map((a) => [a.kind.replace(/_elements?/, ''), a.elementId, a.toElementId, a.near, a.side, a.swap && 'swap', a.nudge, a.shape, a.mark, a.how, a.style, a.text, a.label, a.color, a.position, a.elementIds?.join('+')].filter(Boolean).join(' ')).join(' | ') ?? 'AI';
}
const all = (pairs: string[][], touched?: string, more?: object[]) => pairs.forEach(([text, want]) => assert.equal(said(text, touched, more), want, text));

test('an item goes next to another one', () => all([
  ['βάλε το Υπέρ κάτω από το Κατά', 'move PRO CON under'], ['move Pros next to the triangle', 'move PRO TRI beside'], ['βάλε το τρίγωνο πάνω από το Υπέρ', 'move TRI PRO over'],
  // Not on the slide: something new to draw or to write.
  ['put a circle next to the triangle', said('put a circle next to the triangle')], ['move Pros under the picture', 'AI'], ['move Pros under Pros', 'AI'],
]));

test('a little, not to the edge of the slide', () => {
  all([
    ['move Pros a bit down', 'move PRO down'], ['κατέβασε λίγο το Υπέρ', 'move PRO down'], ['πήγαινε το Κατά πιο δεξιά', 'move CON right'], ['move the triangle slightly to the left', 'move TRI left'], ['raise Pros', 'move PRO up'],
    ['move Pros to the right', 'move PRO right'], ['μετακίνησε το Υπέρ πάνω', 'move PRO top'], ['ανέβασε την ταχύτητα', said('ανέβασε την ταχύτητα')],
  ]);
  all([['πήγαινέ το λίγο πιο κάτω', 'move PRO down'], ['move it a bit to the left', 'move PRO left'], ['move it to the left', 'move PRO left']], 'PRO');
  assert.equal(instantAction('move Pros to the right', on(false), {}).action?.nudge, undefined, 'the right of the slide');
  assert.deepEqual(nudged({ x: 100, y: 100, w: 50, h: 40 }, 'down', []), { x: 100, y: 180 });
  assert.deepEqual(nudged({ x: 100, y: 100, w: 50, h: 40 }, 'down', [{ x: 90, y: 190, w: 90, h: 40 }]), { x: 100, y: 140 }, 'as far as there is room');
  assert.equal(nudged({ x: 100, y: 10, w: 50, h: 40 }, 'up', []), null, 'at the edge');
});

test('two change places', () => all([['αντιμετάθεσε το Υπέρ και το Κατά', 'move PRO CON swap'], ['άλλαξε θέση στο Υπέρ και στο Κατά', 'move PRO CON swap'], ['swap Pros and the triangle', 'move PRO TRI swap'], ['άλλαξε το Υπέρ και το Κατά', 'AI']]));

test('arrows and lines from one to the other', () => all([
  ['draw a red arrow from Pros to Cons', 'connect PRO CON red'], ['βάλε ένα διπλό βέλος ανάμεσα στο Υπέρ και στο Κατά', 'connect PRO CON double_arrow'], ['βάλε ένα πράσινο διπλό βέλος από το Υπέρ στο Κατά', 'connect PRO CON double_arrow green'],
  ['draw a line from Pros to the triangle', 'connect PRO TRI line'], ['ένωσε το Υπέρ με το Κατά με μια μπλε γραμμή', 'connect PRO CON line blue'], ['βάλε ένα βέλος από το Υπέρ στο Κατά που λέει αντίθετα', 'connect PRO CON αντίθετα'],
  // It may be the line that divides the slide.
  ['draw a line between Pros and Cons', 'AI'], ['connect the points A and B', 'AI'],
]));

test('a tick, a cross, a question mark beside it', () => all([
  ['βάλε ένα τικ δίπλα στο Υπέρ', 'mark PRO tick'], ['put an X next to Cons', 'mark CON cross'], ['βάλε ένα ερωτηματικό δίπλα στο Κατά', 'mark CON question'], ['βάλε ένα θαυμαστικό δίπλα στο Υπέρ', 'write_on_board PRO beside !'], ['put a blue star next to Pros', 'write_on_board PRO beside ★ blue'],
  ['write x next to Pros', said('write x next to Pros')],
]));

test('a large tick is not the title', () => {
  assert.equal(said('κάνε τον τίτλο κόκκινο', undefined, [line('BIG', 'Ενέργεια', 500, 20, { fontSize: 40 }), line('TICK', '✓', 700, 10, { fontSize: 60 })]), 'edit BIG red');
});

test('capitals, marks taken off, only one kept', () => {
  all([['γράψε το Υπέρ με κεφαλαία', 'text_lines PRO capitals'], ['make Pros uppercase', 'text_lines PRO capitals'], ['γράψε Κύματα με κεφαλαία', 'write_on_board ΚΥΜΑΤΑ'], ['σβήσε όλα εκτός από το Υπέρ', 'clear_board PRO'], ['keep only Pros and Cons', 'clear_board PRO+CON'], ['remove the circle from Pros', 'AI']]);
  all([['remove the circle from Pros', 'highlight PRO none'], ['βγάλε τον κύκλο από το Υπέρ', 'highlight PRO none']], undefined, [{ id: 'RING', kind: 'shape', shapeType: 'ellipse', x1: 100, y1: 100, x2: 200, y2: 170, color: '#f00', width: 3, createdAt: 9, markOf: { id: 'PRO' } }]);
});

test('what is covered is shown by its words', () => {
  assert.equal(said('δείξε το Κατά', undefined, [{ id: 'COV', kind: 'shape', shapeType: 'rect', cover: true, x1: 870, y1: 110, x2: 990, y2: 160, color: '#ccc', width: 1, createdAt: 9 }]), 'uncover CON');
});

test('lines that are a text each get their numbers', () => {
  const list = [line('A', 'Φθηνό', 124, 170), line('B', 'Γρήγορο', 120, 220)];
  assert.equal(said('αρίθμησε τις γραμμές', undefined, list), 'AI', 'two columns: which lines?');
  const r = on(true), p = r.pages.find((x) => x.id === r.currentPageId)!;
  p.elements = [line('T', 'Υπέρ', 120, 110, { fontSize: 40 }), ...list] as never;
  assert.deepEqual(oneByOne('αρίθμησε τις γραμμές', r)?.map((a) => a.text), ['1. Φθηνό', '2. Γρήγορο']);
  assert.deepEqual(oneByOne('βάλε κουκκίδες στις γραμμές', r)?.map((a) => a.text), ['• Φθηνό', '• Γρήγορο']);
});

test('what the AI asks for finds both items', () => {
  const r = on(false), ctx = buildVoiceContext(r), ref = (id: string) => [...ctx.elementRefs].find(([, v]) => v === id)![0];
  const step = (more: object) => resolveVoiceStep({ kind: 'move_element', target: ref('PRO'), ...more } as VoiceAction, r, ctx);
  assert.deepEqual([step({ toTarget: ref('CON') }).near, step({ toTarget: ref('CON') }).side], ['CON', 'beside']);
  assert.equal(step({ toTarget: ref('CON'), swap: true }).swap, true);
  assert.equal(step({ nudge: 'up' }).nudge, 'up');
  assert.deepEqual([step({}).kind, step({ toTarget: '#99' }).kind, step({ toTarget: ref('PRO') }).kind], ['none', 'none', 'none']);
});
