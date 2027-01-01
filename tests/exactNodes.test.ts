import assert from 'node:assert/strict';
import test from 'node:test';
import { inOrder, treeOf, without, type NodesSpec } from '../shared/diagram/nodes';
import { layoutDiagram, primBounds } from '../shared/diagram/layout';
import { sanitizeDiagramSpec } from '../shared/diagram/sanitize';
import { describeExact } from '../shared/diagram/exact';
import type { DiagramSpec } from '../shared/diagram/types';
import { asksExactDrawing, changedDrawing, changesExactDrawing } from '../server/ai/exactDrawing';

const nodes = (kind: 'list' | 'searchtree', data: Array<string | number>, double?: boolean) => sanitizeDiagramSpec({ type: 'nodes', kind, data, ...(double ? { double } : {}) }) as unknown as NodesSpec;
const TREE = ['50', '30', '70', '20', '40'];

test('a search tree: smaller to the left, larger to the right, in the order they were put in', () => {
  const root = treeOf(TREE)!;
  assert.deepEqual([root.value, root.left?.value, root.right?.value, root.left?.left?.value, root.left?.right?.value], TREE);
  assert.deepEqual(inOrder(treeOf(['9', '10', '-3', '2.5'])).map((n) => n.value), ['-3', '2.5', '9', '10'], 'as numbers, not as words');
  assert.deepEqual(inOrder(treeOf(['Μ', 'Δ', 'Σ', 'Α'])).map((n) => n.value), ['Α', 'Δ', 'Μ', 'Σ']);
  assert.deepEqual(nodes('searchtree', [5, 3, 5, 8]).data, ['5', '3', '8'], 'the same value is there once');
  // Every value of a tree stays in its order, whatever is taken out.
  for (const v of TREE) assert.deepEqual(inOrder(treeOf(without(TREE, v))).map((n) => n.value), TREE.filter((x) => x !== v).sort((a, b) => Number(a) - Number(b)), v);
  assert.equal(treeOf(without([...TREE, '60', '80'], '50'))!.value, '60', 'the next larger one takes the place of the root');
  assert.match(describeExact(nodes('searchtree', TREE)), /root 50; .*30: left 20, right 40.*leaves 20, 40, 70/);
});

test('both are drawn whole, in both languages, with nothing outside and no node over another', () => {
  for (const [kind, data, double] of [['list', ['5', '8', '12']], ['list', ['5']], ['list', ['Άννα', 'Βασίλης', 'Γιώργος'], true], ['list', ['1', '2', '3', '4', '5', '6', '7', '8'], true], ['searchtree', TREE], ['searchtree', ['5']],
    ['searchtree', ['50', '30', '70', '20', '40', '60', '80', '10', '25', '35', '45', '55', '65', '75', '85']], ['searchtree', ['1', '2', '3', '4', '5', '6', '7']], ['searchtree', ['Μαρία', 'Ελένη', 'Παναγιώτης']]] as Array<['list' | 'searchtree', string[], boolean?]>) for (const lang of ['el', 'en'] as const) {
    const out = layoutDiagram(nodes(kind, data, double) as unknown as DiagramSpec, { lang });
    assert.ok(!/NaN|undefined|Infinity/.test(JSON.stringify(out)), `${kind} ${data}`);
    for (const p of out.prims) { const b = primBounds(p); assert.ok(b.x1 > -4 && b.y1 > -4 && b.x2 < out.width + 4 && b.y2 < out.height + 4, `${kind} ${data} ${JSON.stringify(p)}`); }
    const rings = out.prims.filter((p) => p.t === 'ellipse') as Array<{ cx: number; cy: number; rx: number }>;
    if (kind === 'searchtree') assert.equal(rings.length, data.length);
    for (const a of rings) for (const b of rings) if (a !== b) assert.ok(Math.hypot(a.cx - b.cx, a.cy - b.cy) > a.rx * 2, `${data}`);
  }
  assert.equal(nodes('searchtree', ['1', '2', '3', '4', '5', '6', '7', '8']), null, 'too deep to be read');
  assert.equal(nodes('list', []), null);
});

test('asked for in words, with the values that were said', () => {
  for (const [s, want] of [
    ['Σχεδίασε μια συνδεδεμένη λίστα με 5, 8, 12', { kind: 'list', data: ['5', '8', '12'] }],
    ['Σχεδίασε μια απλά συνδεδεμένη λίστα με τους κόμβους 5,8,12 και 20', { kind: 'list', data: ['5', '8', '12', '20'] }],
    ['Κάνε μια διπλά συνδεδεμένη λίστα με τα στοιχεία 7, 9', { kind: 'list', data: ['7', '9'], double: true }],
    ['Σχεδίασε μια λίστα με 4 κόμβους', { kind: 'list', data: ['5', '8', '12', '20'] }],
    ['Σχεδίασε μια συνδεδεμένη λίστα με τα ονόματα Άννα, Νίκος και Ελένη', { kind: 'list', data: ['Άννα', 'Νίκος', 'Ελένη'] }],
    ['Σχεδίασε ένα δυαδικό δέντρο αναζήτησης με τις τιμές 50, 30, 70, 20, 40', { kind: 'searchtree', data: TREE }],
    ['Φτιάξε δυαδικό δένδρο αναζήτησης από τα γράμματα Μ, Δ, Σ', { kind: 'searchtree', data: ['Μ', 'Δ', 'Σ'] }],
    ['Draw a binary search tree with 8, 3, 10', { kind: 'searchtree', data: ['8', '3', '10'] }],
    ['Draw a linked list of 3, 7, 9', { kind: 'list', data: ['3', '7', '9'] }],
  ] as const) { const spec = asksExactDrawing(s) as unknown as Record<string, unknown>; for (const [k, v] of Object.entries({ type: 'nodes', ...want })) assert.deepEqual(spec?.[k], v, `${s}: ${JSON.stringify(spec)}`); }
  for (const s of ['Σχεδίασε μια λίστα με ψωμί και γάλα', 'Γράψε μια λίστα με τα στοιχεία 3, 7, 9', 'Κάνε μια λίστα με 5 πλεονεκτήματα', 'Σχεδίασε ένα δέντρο', 'Σχεδίασε ένα δυαδικό δέντρο με 5, 3, 8', 'Draw a binary tree', 'Σχεδίασε ένα δέντρο πιθανοτήτων', 'Draw a list of 3 animals', 'Draw a tree']) assert.notEqual((asksExactDrawing(s) as { type?: string } | null)?.type, 'nodes', s);
});

test('and changed in words', () => {
  const list = nodes('list', [5, 8, 12]), tree = nodes('searchtree', TREE);
  const data = (p: NodesSpec, s: string) => { assert.equal(changesExactDrawing(p, s), true, s); return (changedDrawing(p, s) as NodesSpec | null)?.data; };
  assert.deepEqual(data(list, 'πρόσθεσε το 20'), ['5', '8', '12', '20']);
  assert.deepEqual(data(list, 'βάλε τον κόμβο 10 ανάμεσα στο 8 και στο 12'), ['5', '8', '10', '12']);
  assert.deepEqual(data(list, 'κάνε εισαγωγή του 10 μετά το 8'), ['5', '8', '10', '12']);
  assert.deepEqual(data(list, 'πρόσθεσε το 3 στην αρχή'), ['3', '5', '8', '12']);
  assert.deepEqual(data(list, 'διάγραψε το 8 από τη λίστα'), ['5', '12']);
  assert.deepEqual(data(list, 'σβήσε τον κόμβο 5'), ['8', '12']);
  assert.deepEqual(data(list, 'insert 9 after 8'), ['5', '8', '9', '12']);
  assert.equal((changedDrawing(list, 'κάνε τη διπλά συνδεδεμένη') as NodesSpec).double, true);
  assert.deepEqual(data(tree, 'βάλε το 60 στο δέντρο'), [...TREE, '60']);
  assert.deepEqual(data(tree, 'εισαγωγή του 35'), [...TREE, '35']);
  assert.deepEqual(data(tree, 'διέγραψε το 30'), ['50', '40', '70', '20']);
  // Not there, no value, or something else for the slide.
  for (const s of ['διάγραψε το 99', 'βάλε το 10 ανάμεσα στο 5 και στο 12', 'βάλε τίτλο', 'πρόσθεσε τίτλο Λίστες', 'σβήσε τον τίτλο', 'διάγραψε τη λίστα', 'σβήσε το', 'γράψε 25', 'βάλε χρονόμετρο 5 λεπτά', 'βάλε 5 λεπτά', 'σβήσε τα 2 τελευταία', 'βάλε ένα βέλος']) assert.equal(changesExactDrawing(list, s), false, s);
  assert.equal(changesExactDrawing(tree, 'βάλε το 30 στο δέντρο'), false, 'it is there already');
});
