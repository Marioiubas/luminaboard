import assert from 'node:assert/strict';
import test from 'node:test';
import { layoutDiagram, primBounds } from '../shared/diagram/layout';
import { sanitizeDiagramSpec } from '../shared/diagram/sanitize';
import type { DiagramPrim, GeometrySpec } from '../shared/diagram/types';

type Raw = { points: unknown[]; segments: unknown[]; angles?: unknown[]; polygons?: unknown[] };
const corners = [{ name: 'A', x: 0, y: 0 }, { name: 'B', x: 3, y: 0 }, { name: 'C', x: 0, y: 4 }];
const draw = (D: [number, number], down: object, more: Partial<Raw> = {}, halves: object = {}) => {
  const spec = sanitizeDiagramSpec({
    type: 'geometry', points: [...corners, { name: 'D', x: D[0], y: D[1] }],
    segments: [{ from: 'A', to: 'B' }, { from: 'B', to: 'C' }, { from: 'C', to: 'A' }, { from: 'A', to: 'D', ...down }, { from: 'D', to: 'B', ...halves }, { from: 'D', to: 'C', ...halves }], ...more,
  }) as GeometrySpec;
  const d = spec.points[3];
  return [Math.round(d.x * 1000) / 1000, Math.round(d.y * 1000) / 1000];
};

test('the foot of a height the AI placed beside the side goes to the foot of the perpendicular', () => {
  assert.deepEqual(draw([0.8, 2], { label: 'h', dashed: true }), [1.92, 1.44]);
  assert.deepEqual(draw([1.5, 1.7], { label: '$υ$' }), [1.92, 1.44]);
  assert.deepEqual(draw([1.5, 1.7], {}, { angles: [{ at: 'D', from: 'A', to: 'B', right: true }] }), [1.92, 1.44]);
  // The side may be known only from the shape that is filled.
  assert.deepEqual(draw([1.5, 1.7], { label: 'h' }, { polygons: [{ points: ['A', 'B', 'C'] }], segments: [{ from: 'A', to: 'D', label: 'h' }, { from: 'D', to: 'B' }, { from: 'D', to: 'C' }] }), [1.92, 1.44]);
});

test('a median ends in the middle, another line at the nearest point, and a point inside stays inside', () => {
  assert.deepEqual(draw([1.3, 1.9], {}, {}, { marks: 1 }), [1.5, 2]);
  const [x, y] = draw([1.2, 2.2], { label: 'δ' });
  assert.ok(Math.abs(4 * x + 3 * y - 12) < 0.02, `${x}, ${y} is on BC`);
  assert.deepEqual(draw([1, 1.333], {}), [1, 1.333], 'the centroid');
  assert.deepEqual(draw([1, 1], {}), [1, 1], 'the incentre');
  assert.deepEqual(draw([4, 4], { label: 'h' }), [4, 4], 'a point outside');
});

test('the name of a curve keeps clear of the numbers of the axes', () => {
  const { prims } = layoutDiagram({ type: 'graph', x: { label: 't (s)', min: 0, max: 12 }, y: { label: 'υ (m/s)', min: 0, max: 25 }, curves: [{ points: [[0, 0], [4, 20], [8, 20], [12, 0]], label: 'υ(t)' }] } as never, { lang: 'el' });
  const labels = prims.filter((p): p is Extract<DiagramPrim, { t: 'label' }> => p.t === 'label');
  const name = primBounds(labels.find((l) => l.text === 'υ(t)')!);
  const near = labels.filter((l) => /^\d+$/.test(l.text)).filter((l) => { const b = primBounds(l); return b.x1 < name.x2 + 6 && b.x2 > name.x1 - 6 && b.y1 < name.y2 - 4 && b.y2 > name.y1 + 4; });
  assert.deepEqual(near.map((l) => l.text), []);
});
