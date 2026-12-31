/** Live messages: what the screens send passes, what would break a class for everyone does not. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { badField } from '../server/messageShape';
import { TEMPLATE_CATALOG, buildTemplatePage } from '../server/templates';
import type { ClientWSMessage } from '../shared/types';

const bad = (m: unknown) => badField(m as ClientWSMessage);
const text = { id: 't1', kind: 'text', x: 1, y: 2, text: 'Γεια', color: '#000', fontSize: 20, createdAt: 1 };
const stroke = { id: 's1', kind: 'stroke', tool: 'pen', points: [{ x: 0, y: 0 }], color: '#000', width: 2, opacity: 1, createdAt: 1 };

test('what the screens send is read', () => {
  assert.equal(bad({ type: 'board:element_add', pageId: 'p', element: text }), null);
  assert.equal(bad({ type: 'board:element_add', pageId: 'p', element: text, above: '' }), null);
  assert.equal(bad({ type: 'board:element_add', pageId: 'p', element: text, above: 3 }), 'above');
  assert.equal(bad({ type: 'board:stroke_end', pageId: 'p', stroke }), null);
  assert.equal(bad({ type: 'board:laser', pageId: 'p', point: null }), null);
  assert.equal(bad({ type: 'quiz:submit', artifactId: 'a', answers: [1, null, 0] }), null, 'a question left out');
  assert.equal(bad({ type: 'chalk:grant', studentClientId: null }), null);
  assert.equal(bad({ type: 'rt:start' }), null, 'a type without a rule is for its own handler');
  // A field from a newer screen is no reason to refuse.
  assert.equal(bad({ type: 'board:element_add', pageId: 'p', element: { ...text, glow: { x: 1 } }, extra: [] }), null);
  for (const { id } of TEMPLATE_CATALOG) {
    const p = buildTemplatePage(id);
    for (const element of p.elements) assert.equal(bad({ type: 'board:element_add', pageId: p.id, element }), null, element.kind);
  }
});

test('what would break the class is not', () => {
  const add = (element: unknown) => bad({ type: 'board:element_add', pageId: 'p', element });
  for (const e of [null, undefined, 7, 'x', [], {}, [text], { ...text, id: undefined }, { ...text, id: '' }, { ...text, id: 'x'.repeat(201) }, { ...text, x: null }, { ...text, x: Number.NaN }, { ...text, text: 5 }, { ...text, kind: 'toString' }, { ...text, kind: 'hologram' }, { ...stroke, points: null }, { ...stroke, points: [null] }]) assert.equal(add(e), 'element', JSON.stringify(e));
  assert.equal(bad({ type: 'board:smart_slides_add', pages: [{ id: 'p', title: 'x', background: 'dots', elements: [null] }] }), 'pages');
  assert.equal(bad({ type: 'room:join', roomCode: 'A', role: 'student', clientId: 'c' }), 'name');
  assert.equal(bad({ type: 'room:join', roomCode: 'A', role: 'admin', clientId: 'c', name: 'x' }), 'role');
  assert.equal(bad({ type: 'quiz:submit', artifactId: 'a', answers: 'x' }), 'answers');
  assert.equal(bad({ type: 'poll:create', question: 'x', options: { 0: 'a' } }), 'options');
  assert.equal(bad({ type: 7 }), 'type');
});
