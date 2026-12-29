import assert from 'node:assert/strict';
import test from 'node:test';
import { FIGURES, HAS_DIAGONALS, MEASURES, circlesMeet, figureNumbers, type FigureKind, type FigureSpec } from '../shared/diagram/figures';
import { layoutDiagram, primBounds } from '../shared/diagram/layout';
import { diagramParams, resolveParamName, setDiagramParam } from '../shared/diagram/params';
import { sanitizeDiagramSpec } from '../shared/diagram/sanitize';
import type { DiagramPrim, DiagramSpec } from '../shared/diagram/types';
import { asksExactDrawing, changedDrawing, changesExactDrawing } from '../server/ai/exactDrawing';
import { drawDiagram } from '../server/ai/diagramEngine';

const figure = (kind: FigureKind, more: Partial<FigureSpec> = {}) => sanitizeDiagramSpec({ type: 'figure', kind, ...more }) as FigureSpec;
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.006, `${a} is not ${b}`);

test('the measures are those of the school formulas', () => {
  const n = (kind: FigureKind, more: Partial<FigureSpec>) => figureNumbers(figure(kind, more));
  near(n('cylinder', { a: 3, b: 5 }).volume, 141.37); near(n('cylinder', { a: 3, b: 5 }).area, 150.8);
  near(n('cone', { a: 3, b: 4 }).slant, 5); near(n('cone', { a: 3, b: 4 }).volume, 37.7); near(n('cone', { a: 3, b: 4 }).area, 75.4);
  near(n('sphere', { a: 3 }).volume, 113.1); near(n('sphere', { a: 3 }).area, 113.1);
  near(n('box', { a: 1, b: 2, c: 2 }).diagonal, 3); near(n('box', { a: 5, b: 3, c: 4 }).area, 94);
  near(n('pyramid', { a: 6, b: 4 }).slant, 5); near(n('pyramid', { a: 6, b: 4 }).area, 96); near(n('pyramid', { a: 6, b: 4 }).volume, 48);
  near(n('rhombus', { a: 5, angle: 60 }).long, 8.66); near(n('rhombus', { a: 5, angle: 60 }).short, 5);
  near((n('rhombus', { a: 5, angle: 110 }).long * n('rhombus', { a: 5, angle: 110 }).short) / 2, n('rhombus', { a: 5, angle: 110 }).area);
  near(n('trapezium', { a: 8, b: 4, c: 4 }).area, 24);
  near(n('polygon', { n: 6, a: 4 }).side, 4); near(n('polygon', { n: 6, a: 4 }).apothem, 3.4641); near(n('polygon', { n: 4, a: 4 }).area, 32);
  near(n('sector', { a: 6, angle: 60 }).arc, 6.28); near(n('sector', { a: 6, angle: 60 }).area, 18.85);
  near(n('chord', { a: 5, b: 8 }).apothem, 3);
  near(n('circles', { a: 5, b: 5, c: 6 }).chord, 8);
});

test('two circles: every position by the distance of the centres', () => {
  const at = (a: number, b: number, c: number) => circlesMeet({ a, b, c });
  assert.deepEqual([0, 1, 2, 4, 6, 7].map((c) => at(4, 2, c)), ['same', 'inside', 'touch-in', 'cut', 'touch-out', 'apart']);
  assert.deepEqual([0, 1, 2, 4, 6, 7].map((c) => at(2, 4, c)), ['same', 'inside', 'touch-in', 'cut', 'touch-out', 'apart']);
  assert.equal(at(0.1, 0.2, 0.3), 'touch-out');
});

test('no label lies on another or outside, and no formula is broken, whatever the sliders say', () => {
  for (const kind of FIGURES) {
    const ends = MEASURES[kind].of.map((m) => [m.min, m.or, (m.min + m.max) / 2, m.max]);
    const all = ends.reduce<number[][]>((sets, values) => sets.flatMap((s) => values.map((v) => [...s, v])), [[]]);
    for (const values of all) for (const diagonals of HAS_DIAGONALS.has(kind) ? [false, true] : [false]) for (const lang of ['el', 'en'] as const) {
      const spec = figure(kind, { ...Object.fromEntries(MEASURES[kind].of.map((m, i) => [m.key, values[i]])), diagonals });
      const out = layoutDiagram(spec, { lang }), text = JSON.stringify(out.prims), what = `${JSON.stringify(spec)} ${lang}`;
      assert.ok(!/NaN|null|undefined/.test(text), what);
      const said = out.prims.filter((p): p is Extract<DiagramPrim, { t: 'label' }> => p.t === 'label').map((l) => ({ text: l.text, ...primBounds(l) }));
      for (const l of said) {
        assert.ok(l.x1 > -1 && l.y1 > -1 && l.x2 < out.width + 1 && l.y2 < out.height + 1, `${what}: «${l.text}» outside`);
        for (const [, inside] of l.text.matchAll(/\$([^$]*)\$/g)) assert.equal(inside, inside.trim(), `${what}: the board would show «${l.text}» as it is written`);
        // «\pir», «\alphah»: a letter grown onto the name of another.
        for (const [, name] of l.text.matchAll(/\\([a-zA-Z]+)/g)) assert.ok(/^(?:rho|upsilon|alpha|beta|gamma|delta|lambda|omega|varphi|mu|pi|ell|Pi|Gamma|Lambda|varepsilon|frac|sqrt|mathrm|hat|circ|cdot|approx|tfrac)$/.test(name), `${what}: ${l.text}`);
      }
      said.forEach((p, i) => said.slice(i + 1).forEach((q) => assert.ok(Math.min(p.x2, q.x2) - Math.max(p.x1, q.x1) < 3 || Math.min(p.y2, q.y2) - Math.max(p.y1, q.y1) < 3, `${what}: «${p.text}» on «${q.text}»`)));
    }
  }
});

test('they are read from what is said, in Greek and English', () => {
  const said: Array<[string, FigureSpec]> = [
    ['σχεδίασε έναν κύλινδρο με ακτίνα 3 και ύψος 5', figure('cylinder', { a: 3, b: 5 })],
    ['φτιάξε έναν κώνο με ακτίνα 3 και γενέτειρα 5', figure('cone', { a: 3, b: 4 })],
    ['σχεδίασε μια σφαίρα διαμέτρου 10', figure('sphere', { a: 5 })],
    ['σχεδίασε έναν κύβο με ακμή 5', figure('cube', { a: 5 })],
    ['σχεδίασε ένα ορθογώνιο παραλληλεπίπεδο 3 επί 4 επί 5', figure('box', { a: 3, b: 4, c: 5 })],
    ['σχεδίασε κανονική τετραγωνική πυραμίδα με πλευρά βάσης 8 και ύψος 3', figure('pyramid', { a: 8, b: 3 })],
    ['σχεδίασε ένα παραλληλόγραμμο με τις διαγωνίους του', figure('parallelogram', { diagonals: true })],
    ['σχεδίασε παραλληλόγραμμο με πλευρές 5 και 3 και γωνία 45 μοίρες', figure('parallelogram', { a: 5, b: 3, angle: 45 })],
    ['σχεδίασε ρόμβο με πλευρά 6 και γωνία 50 μοιρών', figure('rhombus', { a: 6, angle: 50 })],
    ['σχεδίασε ισοσκελές τραπέζιο με βάσεις 10 και 6 και ύψος 3', figure('trapezium', { a: 10, b: 6, c: 3 })],
    ['σχεδίασε ένα τετράγωνο με πλευρά 5', figure('square', { a: 5 })],
    ['σχεδίασε ένα ορθογώνιο με μήκος 8 και πλάτος 3', figure('rectangle', { a: 8, b: 3 })],
    ['σχεδίασε εξάγωνο με πλευρά 5', figure('polygon', { n: 6, a: 5 })],
    ['σχεδίασε κανονικό οκτάγωνο εγγεγραμμένο σε κύκλο ακτίνας 5', figure('polygon', { n: 8, a: 5 })],
    ['σχεδίασε ένα τετράγωνο εγγεγραμμένο σε κύκλο', figure('polygon', { n: 4 })],
    ['σχεδίασε δύο κύκλους που τέμνονται', figure('circles', { a: 4, b: 3, c: 4 })],
    ['σχεδίασε δύο κύκλους με ακτίνες 5 και 3 που εφάπτονται εσωτερικά', figure('circles', { a: 5, b: 3, c: 2 })],
    ['σχεδίασε δύο ομόκεντρους κύκλους', figure('circles', { a: 4, b: 2, c: 0 })],
    ['σχεδίασε κυκλικό τομέα 120 μοιρών με ακτίνα 6', figure('sector', { a: 6, angle: 120 })],
    ['σχεδίασε κύκλο ακτίνας 5 με χορδή 6', figure('chord', { a: 5, b: 6 })],
    ['σχεδίασε εγγεγραμμένη γωνία 35 μοιρών', figure('inscribed', { angle: 35 })],
    ['σχεδίασε δύο παράλληλες ευθείες που τέμνονται από τρίτη', figure('parallels')],
    ['draw a cylinder with radius 2 and height 7', figure('cylinder', { a: 2, b: 7 })],
    ['draw a rectangular box 2 by 3 by 4', figure('box', { a: 2, b: 3, c: 4 })],
    ['draw a regular polygon with 7 sides', figure('polygon', { n: 7 })],
    ['draw two circles with radii 4 and 2 that touch externally', figure('circles', { a: 4, b: 2, c: 6 })],
    ['draw two parallel lines cut by a transversal', figure('parallels')],
    ['draw an inscribed angle of 30 degrees', figure('inscribed', { angle: 30 })],
  ];
  for (const [text, spec] of said) assert.deepEqual(asksExactDrawing(text), spec, text);
  // Something else, something more, or a plain shape to put anywhere.
  for (const text of ['σχεδίασε έναν κύκλο', 'σχεδίασε ένα τετράγωνο', 'draw a square', 'σχεδίασε δύο κύκλους', 'σχεδίασε την τροφική πυραμίδα', 'σχεδίασε έναν κύλινδρο με έμβολο', 'σχεδίασε έναν κύλινδρο που κυλάει', 'σχεδίασε έναν κύλινδρο μέσα σε σφαίρα', 'σχεδίασε έναν κόκκινο κύβο', 'σχεδίασε κύκλο με χορδή 12 και ακτίνα 5', 'σχεδίασε το εξάγωνο του βενζολίου', 'σχεδίασε έναν τομέα της οικονομίας', 'σχεδίασε κώνο με ακτίνα 5 και γενέτειρα 3', 'draw a pyramid of energy'])
    assert.equal(asksExactDrawing(text), null, text);
});

test('without an AI key the request box draws them too', async () => {
  const { title, ...spec } = (await drawDiagram({ request: 'κύλινδρος με ακτίνα 2 και ύψος 6' })).spec as DiagramSpec;
  assert.equal(title, 'Κύλινδρος');
  assert.deepEqual(spec, figure('cylinder', { a: 2, b: 6 }));
});

test('the figure that is there is changed in words, and keeps the rest', () => {
  const changes: Array<[FigureSpec, string, FigureSpec | null]> = [
    [figure('cylinder', { a: 4, b: 9 }), 'κάνε την ακτίνα 5', figure('cylinder', { a: 5, b: 9 })],
    [figure('cylinder', { a: 4, b: 9 }), 'κάνε την ακτίνα 3', figure('cylinder', { a: 3, b: 9 })],
    [figure('parallelogram', { a: 7 }), 'δείξε τις διαγωνίους', figure('parallelogram', { a: 7, diagonals: true })],
    [figure('circles', { a: 5, b: 3, c: 6 }), 'κάνε τους κύκλους να εφάπτονται', figure('circles', { a: 5, b: 3, c: 8 })],
    [figure('circles', { a: 5, b: 3, c: 6 }), 'κάνε τους ομόκεντρους', figure('circles', { a: 5, b: 3, c: 0 })],
    [figure('polygon', { n: 6, a: 7 }), 'κάνε το με 8 πλευρές', figure('polygon', { n: 8, a: 7 })],
    [figure('chord', { a: 5, b: 6 }), 'κάνε την ακτίνα 8', figure('chord', { a: 8, b: 6 })],
    [figure('polygon', { n: 6, a: 7 }), 'κάνε την πλευρά 4', figure('polygon', { n: 6, a: 4 })],
    [figure('polygon'), 'κάνε το κόκκινο', null], [figure('cube'), 'κάνε το μεγαλύτερο', null], [figure('sphere'), 'σβήσε το', null],
  ];
  for (const [from, text, to] of changes) assert.deepEqual(changesExactDrawing(from, text) ? changedDrawing(from, text) : null, to, text);
});

test('sliders: names to say, and values that keep the figure possible', () => {
  assert.equal(resolveParamName(figure('cylinder'), 'ακτίνα'), 'a');
  assert.equal(resolveParamName(figure('cylinder'), 'ύψος'), 'b');
  assert.equal(resolveParamName(figure('polygon'), 'πλευρές'), 'n');
  assert.equal(resolveParamName(figure('circles'), 'διάκεντρος'), 'c');
  assert.equal(resolveParamName(figure('sphere'), 'ύψος'), null);
  const chord = figure('chord', { a: 5, b: 8 });
  assert.equal((setDiagramParam(chord, 'b', 30) as FigureSpec).b, 10);
  assert.equal((setDiagramParam(chord, 'a', 2) as FigureSpec).b, 4);
  assert.deepEqual(setDiagramParam(figure('trapezium', { a: 8, b: 4 }), 'b', 20), figure('trapezium', { a: 8, b: 8 }));
  assert.equal((setDiagramParam(figure('polygon'), 'n', 7.4) as FigureSpec).n, 7);
  assert.ok(diagramParams(figure('cylinder', { a: 40 }))[0].max >= 40);
  assert.equal(sanitizeDiagramSpec({ type: 'figure', kind: 'torus' }), null);
  assert.deepEqual(sanitizeDiagramSpec({ type: 'figure', kind: 'cone', a: -3, b: 'x' }), figure('cone', { a: 0.1, b: 4 }));
});
