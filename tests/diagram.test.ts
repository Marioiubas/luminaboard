import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compileExpression } from '../shared/diagram/expr';
import { layoutDiagram, primBounds } from '../shared/diagram/layout';
import { sanitizeDiagramSpec } from '../shared/diagram/sanitize';
import { DIAGRAM_PRESETS, findDiagramPreset, graphFromFormula, presetCovers } from '../shared/diagram/presets';
import { matchVoiceRule } from '../server/ai/voiceCommandEngine';

test('expression evaluator: school notation, no eval', () => {
  const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);
  near(compileExpression('2x+1')(3), 7);
  near(compileExpression('x^2 - 4')(-3), 5);
  near(compileExpression('ημ(x)')(Math.PI / 2), 1);
  near(compileExpression('2,5·x')(2), 5);
  near(compileExpression('√x')(9), 3);
  near(compileExpression('x²')(4), 16);
  for (const bad of ['process.exit()', 'x)', 'alert(1)', 'constructor', '2**']) {
    assert.throws(() => compileExpression(bad), bad);
  }
});

test('every preset lays out inside its own box, Greek and English', () => {
  for (const preset of DIAGRAM_PRESETS) {
    for (const lang of ['el', 'en'] as const) {
      const spec = sanitizeDiagramSpec(preset.spec(lang));
      assert.ok(spec, `${preset.id} sanitizes`);
      const layout = layoutDiagram(spec, { lang });
      assert.ok(layout.prims.length > 3, `${preset.id} draws`);
      for (const p of layout.prims) {
        const b = primBounds(p);
        assert.ok(b.x1 >= -1 && b.y1 >= -1 && b.x2 <= layout.width + 1 && b.y2 <= layout.height + 1, `${preset.id} ${p.t} inside`);
      }
      const labels = layout.prims.flatMap((p) => (p.t === 'label' ? [p.text] : []));
      if (lang === 'en') assert.ok(!labels.some((l) => l.includes('υ')), `${preset.id}: English uses v`);
    }
  }
});

test('sanitizer drops junk and keeps what is drawable', () => {
  assert.equal(sanitizeDiagramSpec({ type: 'forces', forces: [] }), null);
  assert.equal(sanitizeDiagramSpec({ type: 'script' }), null);
  const s = sanitizeDiagramSpec({ diagram: { type: 'forces', forces: [{ label: 'B', dir: 'down' }, { label: 'X', dir: 'sideways' }, { dir: 'up' }], color: 'red' } });
  assert.equal(s?.type, 'forces');
  assert.equal(s?.type === 'forces' && s.forces.length, 1);
  const g = sanitizeDiagramSpec({ type: 'graph', x: { min: 5, max: 1 }, y: {}, curves: [{ expr: 'x', color: 'javascript:1' }] });
  assert.ok(g?.type === 'graph' && g.x.max > g.x.min && g.curves[0].color === undefined);
  const f = sanitizeDiagramSpec({ type: 'flowchart', nodes: [{ id: 'a', text: 'A' }], edges: [{ from: 'a', to: 'missing' }] });
  assert.ok(f?.type === 'flowchart' && f.edges.length === 0);
});

test('every diagram kind lays out from an AI-style spec', () => {
  const specs = [
    { type: 'graph', x: { label: 't', min: 0, max: 10 }, y: { label: 'x', min: -5, max: 5 }, curves: [{ points: [[0, 0], [4, 4], [8, -2]] }, { expr: '1/(x-5)' }] },
    { type: 'projectile', launch: 'angled', angle: 60 },
    { type: 'circuit', parts: [{ kind: 'capacitor' }, { kind: 'coil' }, { kind: 'diode' }] },
    { type: 'geometry', points: [{ name: 'A', x: 0, y: 0 }, { name: 'B', x: 2, y: 0 }], segments: [{ from: 'A', to: 'B', marks: 2 }] },
  ];
  for (const raw of specs) {
    const spec = sanitizeDiagramSpec(raw);
    assert.ok(spec, raw.type);
    const L = layoutDiagram(spec);
    assert.ok(L.prims.length > 2 && L.width > 100 && L.height > 40, raw.type);
    assert.ok(L.prims.every((p) => Object.values(p).every((v) => typeof v !== 'number' || Number.isFinite(v))), `${raw.type}: finite numbers`);
  }
});

test('ready-made diagrams and formula plots match what teachers say', () => {
  assert.equal(findDiagramPreset('σώμα σε κεκλιμένο επίπεδο')?.id, 'incline');
  assert.equal(findDiagramPreset('ένα κύκλωμα με δύο αντιστάτες παράλληλα')?.id, 'parallel');
  assert.equal(findDiagramPreset('οριζόντια βολή')?.id, 'horizontal-launch');
  assert.equal(findDiagramPreset('διάγραμμα ροής')?.id, 'flow-sign');
  assert.equal(findDiagramPreset('τροχαλία με δύο μάζες και νήμα'), null);
  // Another graph of the same motion must not get the υ–t one (production probe, Dec 2026).
  assert.equal(findDiagramPreset('Γραφική παράσταση θέσης-χρόνου για ομαλά επιταχυνόμενη κίνηση')?.id, 'x-t');
  assert.equal(findDiagramPreset('position-time graph for accelerated motion')?.id, 'x-t');
  assert.equal(findDiagramPreset('διάγραμμα x-t ομαλά επιταχυνόμενης')?.id, 'x-t');
  assert.equal(findDiagramPreset('διάγραμμα θέσης-χρόνου για ομαλή κίνηση'), null);
  assert.equal(findDiagramPreset('διάγραμμα α-t για ομαλά επιταχυνόμενη κίνηση'), null);
  assert.equal(findDiagramPreset('διάγραμμα επιτάχυνσης-χρόνου'), null);
  assert.equal(findDiagramPreset('ομαλά επιταχυνόμενη κίνηση')?.id, 'v-t');
  assert.equal(findDiagramPreset('διάγραμμα ταχύτητας-χρόνου')?.id, 'v-t');
  assert.equal(findDiagramPreset('a velocity-time graph')?.id, 'v-t');
  assert.equal(findDiagramPreset('υ-t')?.id, 'v-t');
  // Lone stems that belong to other topics.
  assert.equal(findDiagramPreset('απλό κύκλωμα με λάμπα και μπαταρία'), null);
  assert.equal(findDiagramPreset('δύο παράλληλες ευθείες και μια τέμνουσα'), null);
  assert.equal(findDiagramPreset('ομαλή κυκλική κίνηση'), null);
  assert.equal(findDiagramPreset('κύκλος με κέντρο Ο')?.id, 'circle');
  assert.equal(findDiagramPreset('αντιστάτες σε σειρά')?.id, 'series');
  assert.equal(findDiagramPreset('parallel circuit')?.id, 'parallel');
  const g = graphFromFormula('τη γραφική παράσταση της y = x² - 4');
  assert.ok(g?.type === 'graph' && g.y.min <= -4 && g.y.max >= 21);
  assert.equal(graphFromFormula('a pulley'), null);
});

test('voice: draw commands in Greek and English', () => {
  assert.deepEqual(matchVoiceRule('σχεδίασε ένα ορθογώνιο τρίγωνο'), { kind: 'draw_diagram', text: 'ένα ορθογώνιο τρίγωνο' });
  assert.equal(matchVoiceRule('κάνε τη γραφική παράσταση της y = x²')?.kind, 'draw_diagram');
  assert.equal(matchVoiceRule('draw the forces on a box on an incline')?.kind, 'draw_diagram');
  assert.equal(matchVoiceRule('κάνε ένα κουίζ')?.kind, 'make_quiz');
  assert.equal(matchVoiceRule('δείξε τον τύπο της ορμής')?.kind, 'write_formula');
});

test('production fixes: {x,y} points, shading under point curves, loops clear the boxes', () => {
  const vt = sanitizeDiagramSpec({ type: 'graph', x: { min: 0, max: 12 }, y: { min: 0, max: 25 }, curves: [{ points: [{ x: 0, y: 0 }, { x: 4, y: 20 }, { x: 10, y: 20 }] }], shade: { curve: 0, from: 0, to: 4 } });
  assert.ok(vt?.type === 'graph' && vt.curves[0].points?.length === 3, '{x,y} points kept');
  const shaded = layoutDiagram(vt!).prims.some((p) => p.t === 'poly' && p.closed && p.fill === '#bfdbfe');
  assert.ok(shaded, 'area under a point curve is shaded');
  assert.equal(sanitizeDiagramSpec({ type: 'graph', x: {}, y: {}, curves: [] }), null, 'empty axes are not a diagram');

  const flow = sanitizeDiagramSpec({
    type: 'flowchart',
    nodes: [
      { id: 's', text: 'Αρχή', shape: 'start' }, { id: 'd', text: 'i ≤ 100;', shape: 'decision' },
      { id: 'a', text: 'S ← S + i' }, { id: 'o', text: 'Εμφάνισε S', shape: 'io' },
      { id: 'b', text: 'i ← i + 1' }, { id: 'e', text: 'Τέλος', shape: 'end' },
    ],
    edges: [{ from: 's', to: 'd' }, { from: 'd', to: 'a', label: 'ναι' }, { from: 'd', to: 'o', label: 'όχι' }, { from: 'a', to: 'b' }, { from: 'o', to: 'e' }, { from: 'b', to: 'd' }],
  })!;
  const L = layoutDiagram(flow);
  const boxes = L.prims.filter((p): p is Extract<typeof p, { t: 'rect' }> => p.t === 'rect');
  const loop = L.prims.find((p) => p.t === 'poly' && !p.closed && p.arrow && p.pts.length === 5);
  assert.ok(loop && loop.t === 'poly', 'loop edge found');
  for (let k = 1; k < loop.pts.length; k++) {
    const [[x1, y1], [x2, y2]] = [loop.pts[k - 1], loop.pts[k]];
    if (y1 !== y2) continue; // horizontal runs are the ones that could cut through a box
    for (const r of boxes) {
      const crosses = y1 > r.y + 2 && y1 < r.y + r.h - 2 && Math.max(x1, x2) > r.x + 2 && Math.min(x1, x2) < r.x + r.w - 2;
      assert.ok(!crosses || k === loop.pts.length - 1, `loop crosses a box at y=${y1}`);
    }
  }
});

test('a triangle with given sides is drawn to scale without AI', async () => {
  const { drawDiagram } = await import('../server/ai/diagramEngine');
  const { translate } = await import('../server/i18n');
  const sides: Array<[string, number[], boolean]> = [
    ['ένα τρίγωνο με πλευρές τρία τέσσερα πέντε', [3, 4, 5], true],
    ['τρίγωνο με πλευρές 3,4,5', [3, 4, 5], true],
    ['a 3-4-5 triangle', [3, 4, 5], true],
    ['ένα τρίγωνο με πλευρές 5, 6 και 7', [5, 6, 7], false],
    ['τρίγωνο με πλευρές 2,5 και 3,5 και 4', [2.5, 3.5, 4], false],
    ['a triangle with sides 10, 2 and 11', [2, 10, 11], false],
  ];
  for (const [request, want, right] of sides) {
    const out = await drawDiagram({ request });
    assert.equal(out.source, 'preset', request);
    assert.ok(out.spec?.type === 'geometry' && out.layout, request);
    assert.equal(Boolean(out.spec.angles?.some((a) => a.right)), right, request);
    // What is really drawn, not only what was asked for.
    const drawn = out.layout.prims.flatMap((p) => (p.t === 'line' ? [Math.hypot(p.x2 - p.x1, p.y2 - p.y1)] : [])).sort((a, b) => a - b);
    assert.equal(drawn.length, 3, request);
    drawn.forEach((d, i) => assert.ok(Math.abs(d / drawn[2] - want[i] / want[2]) < 0.01, `${request}: ${drawn}`));
  }
  const none = await drawDiagram({ request: 'τρίγωνο με πλευρές 1, 2 και 5' });
  assert.equal(none.spec, null);
  assert.match(translate('el', none.reply || ''), /^Δεν υπάρχει τρίγωνο με πλευρές 1, 2, 5/);
});

test('a triangle request that says more is not answered with a plain one', async () => {
  const { triangleSides } = await import('../shared/diagram/triangles');
  for (const t of ['τριγωνο με γωνιεσ 30 60 90', 'τριγωνο με πλευρεσ 3 4 5 και τον εγγεγραμμενο κυκλο', 'ισοπλευρο τριγωνο με πλευρα 5 και το υψος του', 'τετραγωνο με πλευρα 4', 'triangle with sides 3 and 4 and angle 60']) assert.equal(triangleSides(t), null, t);
});

test('a ready-made drawing answers only when it shows everything asked for', () => {
  const ready = (request: string) => { const p = findDiagramPreset(request); return p && presetCovers(p, request) ? p.id : null; };
  for (const [request, id] of [
    ['έναν κύκλο με κέντρο Ο και μια εφαπτομένη', 'tangent'], ['a circle with a tangent', 'tangent'], ['επίκεντρη γωνία', 'central-angle'],
    ['έναν κύκλο', 'circle'], ['σώμα σε κεκλιμένο επίπεδο με τριβή', 'incline'], ['ένα κύκλωμα με μπαταρία και δύο αντιστάσεις παράλληλα', 'parallel'],
    ['Γραφική παράσταση θέσης-χρόνου για ομαλά επιταχυνόμενη κίνηση', 'x-t'], ['the forces on a box on an incline', 'incline'],
  ]) assert.equal(ready(request), id, request);
  for (const request of ['έναν κύκλο με μια χορδή', 'δύο κύκλους που τέμνονται', 'κύκλο εγγεγραμμένο σε τετράγωνο', 'σώμα σε κεκλιμένο επίπεδο με τροχαλία', 'ορθογώνιο τρίγωνο με τη διάμεσο', 'κύκλωμα σε σειρά με λάμπα', 'σώμα κρεμασμένο από ελατήριο', 'διάγραμμα ροής για μέσο όρο', 'a circle with two chords'])
    assert.equal(ready(request), null, request);
});
