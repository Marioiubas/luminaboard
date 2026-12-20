import { test } from 'node:test';
import assert from 'node:assert/strict';
import { latexToUnicode, richTextToUnicode } from '../shared/latexUnicode';
import { sanitizeSketchElements, liveSketchElements, SKETCH_MAX_ELEMENTS } from '../shared/sketch';
import { diagramToSketch } from '../shared/diagram/toExcalidraw';
import { layoutDiagram } from '../shared/diagram/layout';
import { sanitizeDiagramSpec } from '../shared/diagram/sanitize';
import { DIAGRAM_PRESETS } from '../shared/diagram/presets';

test('LaTeX labels become readable Unicode', () => {
  const cases: Array<[string, string]> = [
    ['\\vec{F}', 'F\u20D7'],
    ['\\vec{B_1}', 'B\u20D7₁'],
    ['\\vec{υ}_0', 'υ\u20D7₀'],
    ['45^\\circ', '45°'],
    ['R = 10\\,\\Omega', 'R = 10 Ω'],
    ['h_{max}', 'hₘₐₓ'],
    ['x^2+1', 'x²+1'],
    ['\\frac{1}{2}mυ^2', '1/2mυ²'],
    ['\\frac{a+b}{2}', '(a+b)/2'],
    ['\\sqrt{2gh}', '√(2gh)'],
    ['\\ημ\\theta', 'ημ θ'],
    ['E_{\\kappa}', 'E_κ'],
    ['\\text{m/s}', 'm/s'],
  ];
  for (const [src, want] of cases) assert.equal(latexToUnicode(src), want, src);
  assert.equal(richTextToUnicode('Δύναμη $\\vec{F}$ και **βάρος** $\\vec{B}$'), 'Δύναμη F\u20D7 και βάρος B\u20D7');
});

test('sketch elements: only plain drawing parts, size limits, unsafe links dropped', () => {
  const ok = { id: 'a', type: 'rectangle', x: 0, y: 0, width: 10, height: 10, link: 'javascript:alert(1)' };
  const out = sanitizeSketchElements([ok, { id: 'b', type: 'image', fileId: 'x' }, { id: 'c', type: 'embeddable' }, null, 'x', { type: 'text' }]);
  assert.ok(out);
  assert.equal(out.length, 1);
  assert.equal((out[0] as { link: unknown }).link, null);
  assert.equal((sanitizeSketchElements([{ ...ok, link: 'https://el.wikipedia.org' }])![0] as { link: unknown }).link, 'https://el.wikipedia.org');
  assert.equal(sanitizeSketchElements('nope'), null);
  assert.equal(sanitizeSketchElements(Array.from({ length: SKETCH_MAX_ELEMENTS + 1 }, (_, i) => ({ id: `e${i}`, type: 'line' }))), null);
  const huge = [{ id: 'f', type: 'freedraw', points: Array.from({ length: 200_000 }, (_, i) => [i, i]) }];
  assert.equal(sanitizeSketchElements(huge), null);
  assert.equal(liveSketchElements([{ id: 'a', isDeleted: true }, { id: 'b' }]).length, 1);
});

test('every preset breaks apart into sketch parts that stay in place, both styles', () => {
  for (const preset of DIAGRAM_PRESETS) {
    for (const lang of ['el', 'en'] as const) {
      const layout = layoutDiagram(sanitizeDiagramSpec(preset.spec(lang))!, { lang });
      for (const style of ['sketch', 'clean'] as const) {
        const parts = diagramToSketch(layout, { style, x: 100, y: 50, scale: 1.5, groupId: 'g1' });
        assert.ok(parts.length >= 3, `${preset.id} has parts`);
        const labels = layout.prims.filter((p) => p.t === 'label').length;
        assert.ok(parts.filter((p) => p.type === 'text').length <= labels, `${preset.id} labels`);
        assert.ok(parts.filter((p) => p.type === 'text').length >= labels - 1, `${preset.id} keeps the labels`);
        for (const p of parts) {
          assert.deepEqual(p.groupIds, ['g1']);
          for (const v of [p.x, p.y, p.width ?? 0, p.height ?? 0]) assert.ok(Number.isFinite(v), `${preset.id} finite`);
          // Inside the scaled box, with a little room for label width estimates.
          assert.ok(p.x >= 100 - 60 && p.x <= 100 + layout.width * 1.5 + 60, `${preset.id} ${p.type} x=${p.x}`);
          assert.ok(p.y >= 50 - 40 && p.y <= 50 + layout.height * 1.5 + 40, `${preset.id} ${p.type} y=${p.y}`);
          if (p.type === 'text') {
            assert.ok(!/[$\\\u20D7]/.test(p.text!), `${preset.id} label "${p.text}" is plain`);
            assert.equal(p.fontFamily, style === 'clean' ? 6 : 5);
          }
          if (p.points) {
            assert.deepEqual(p.points[0], [0, 0]);
            assert.ok(p.points.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y)));
          }
          if (p.type !== 'text' && !(p.type === 'arrow' && p.strokeWidth === 1)) assert.equal(p.roughness, style === 'clean' ? 0 : 1);
        }
      }
    }
  }
});

test('force arrows keep their heads; incline vectors become arrows', () => {
  const incline = DIAGRAM_PRESETS.find((p) => p.id === 'incline')!;
  const parts = diagramToSketch(layoutDiagram(sanitizeDiagramSpec(incline.spec('el'))!, { lang: 'el' }));
  assert.ok(parts.filter((p) => p.type === 'arrow' && p.endArrowhead === 'arrow').length >= 3);
  // Vector letters keep a small arrow shape above them (the sketch fonts can't draw U+20D7).
  const b = parts.find((p) => p.type === 'text' && p.text === 'B');
  assert.ok(b, 'B label');
  assert.ok(parts.some((p) => p.type === 'arrow' && p.strokeWidth === 1 && Math.abs(p.y - b!.y) < 6 && p.x >= b!.x - 20 && p.x <= b!.x + 40));
  assert.ok(!parts.some((p) => p.type === 'text' && /\u20D7/.test(p.text!)));
});
