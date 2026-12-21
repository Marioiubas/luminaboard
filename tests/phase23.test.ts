import assert from 'node:assert/strict';
import test from 'node:test';
import { compileExpression } from '../shared/diagram/expr';
import { layoutDiagram, projectileNumbers } from '../shared/diagram/layout';
import { diagramParams, formatParam, freeLetters, resolveParamName, setDiagramParam } from '../shared/diagram/params';
import { graphFromFormula, graphFromLatex, latexToPlain } from '../shared/diagram/presets';
import { sanitizeDiagramSpec } from '../shared/diagram/sanitize';
import type { GraphSpec, ProjectileSpec } from '../shared/diagram/types';
import { VOICE_TOOL_BY_KIND } from '../shared/voiceTools';
import { describeElement, resolveVoiceStep } from '../server/ai/voiceContext';
import type { DiagramElement, RoomState } from '../shared/types';

test('expressions take named parameters besides x', () => {
  assert.equal(compileExpression('a*x^2 + b', { a: 2, b: 1 })(3), 19);
  assert.equal(compileExpression('A sin(ωx)', { a: 2, ω: 1 })(Math.PI / 2), 2);
  assert.throws(() => compileExpression('a*x'));
  assert.deepEqual(freeLetters('a*x^2 + b*sin(k x) + e^x'), ['a', 'b', 'k']);
});

test('a graph from a formula with letters gets a slider per letter', () => {
  const g = graphFromFormula('y = a x^2 + b') as GraphSpec;
  assert.deepEqual(g.params?.map((p) => p.name), ['a', 'b']);
  assert.equal(diagramParams(g).length, 2);
  const g2 = setDiagramParam(g, 'a', 99) as GraphSpec;
  assert.equal(g2.params?.find((p) => p.name === 'a')?.value, 5, 'clamped to its range');
  const before = JSON.stringify(layoutDiagram(g).prims.find((p) => p.t === 'poly'));
  const after = JSON.stringify(layoutDiagram(g2).prims.find((p) => p.t === 'poly'));
  assert.notEqual(before, after, 'the curve is redrawn');
  assert.equal(graphFromFormula('y = sin(x)')?.type, 'graph');
  assert.equal((graphFromFormula('y = sin(x)') as GraphSpec).params, undefined);
});

test('board LaTeX becomes a plottable formula', () => {
  assert.equal(latexToPlain('y = \\frac{1}{2} a x^{2}'), 'y = ((1)/(2)) a x^(2)');
  const g = graphFromLatex('f(x) = \\sqrt{x} + k') as GraphSpec;
  assert.equal(g.type, 'graph');
  assert.deepEqual(g.params?.map((p) => p.name), ['k']);
  assert.equal(graphFromLatex('E = mc^2'), null);
});

test('projectile: numbers make it quantitative and to scale', () => {
  const p: ProjectileSpec = { type: 'projectile', launch: 'angled', angle: 45 };
  assert.equal(projectileNumbers(p), null);
  const q = setDiagramParam(p, 'v0', 20) as ProjectileSpec;
  const n = projectileNumbers(q)!;
  assert.ok(Math.abs(n.R - 40.77) < 0.05, `R ${n.R}`);
  assert.ok(Math.abs(n.hmax - 10.19) < 0.05, `hmax ${n.hmax}`);
  const labels = layoutDiagram(q, { lang: 'el' }).prims.filter((x) => x.t === 'label').map((x) => (x as { text: string }).text);
  assert.ok(labels.includes('R = 40,8 m'), labels.join(' | '));
  const moon = projectileNumbers(setDiagramParam(q, 'g', 1.62) as ProjectileSpec)!;
  assert.ok(moon.R > n.R * 6);
  const h: ProjectileSpec = { type: 'projectile', launch: 'horizontal', v0: 10, height: 45 };
  const hn = projectileNumbers(h)!;
  assert.ok(Math.abs(hn.time - 3.03) < 0.01 && Math.abs(hn.R - 30.3) < 0.1);
});

test('parameters are found by what the teacher calls them', () => {
  const p: ProjectileSpec = { type: 'projectile', launch: 'angled', angle: 30, v0: 15 };
  assert.equal(resolveParamName(p, 'γωνία'), 'angle');
  assert.equal(resolveParamName(p, 'θ'), 'angle');
  assert.equal(resolveParamName(p, 'αρχική ταχύτητα'), 'v0');
  assert.equal(resolveParamName(p, 'βαρύτητα'), 'g');
  const g = graphFromFormula('y = a x + b') as GraphSpec;
  assert.equal(resolveParamName(g, 'a'), 'a');
  assert.equal(resolveParamName(g, 'z'), null);
  assert.equal(formatParam({ name: 'a', value: 2.5, min: -5, max: 5, step: 0.1 }, 'el'), 'a = 2,5');
});

test('AI diagram params are sanitised', () => {
  const s = sanitizeDiagramSpec({
    type: 'graph',
    x: { min: -5, max: 5 },
    y: { min: -5, max: 5 },
    curves: [{ expr: 'k*x' }],
    params: [{ name: 'k', value: 99, min: -2, max: 2 }, { name: 'x', value: 1 }, { name: 'κάτι' }],
  }) as GraphSpec;
  assert.deepEqual(s.params?.map((p) => [p.name, p.value]), [['k', 2]]);
  const pr = sanitizeDiagramSpec({ type: 'projectile', launch: 'angled', v0: 9999, g: -3 }) as ProjectileSpec;
  assert.equal(pr.v0, 200);
  assert.equal(pr.g, 0.5);
});

test('voice: the board list shows settable numbers, and the tools resolve', () => {
  const spec = graphFromFormula('y = a x^2') as GraphSpec;
  const el: DiagramElement = { id: 'd1', kind: 'diagram', x: 0, y: 0, width: 400, height: 300, style: 'clean', color: '#000', spec, layout: layoutDiagram(spec), createdAt: 1 };
  assert.match(describeElement(el), /settable: a=1/);
  assert.ok(VOICE_TOOL_BY_KIND.get('set_parameter'));
  assert.ok(VOICE_TOOL_BY_KIND.get('animate_parameter'));
  const room = { pages: [{ id: 'p', elements: [el] }] } as unknown as RoomState;
  const noTarget = resolveVoiceStep({ kind: 'set_parameter', param: 'a', value: 3 }, room, { elementRefs: new Map(), questionRefs: new Map() } as never);
  assert.equal(noTarget.kind, 'set_parameter', 'with no item named, the client picks the live diagram');
  const withRef = resolveVoiceStep({ kind: 'set_parameter', target: '#1', param: 'a', value: 3 }, room, { elementRefs: new Map([['#1', 'd1']]), questionRefs: new Map() } as never);
  assert.equal(withRef.elementId, 'd1');
});
