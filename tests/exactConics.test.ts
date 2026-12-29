import assert from 'node:assert/strict';
import test from 'node:test';
import { branches, type ChanceTreeSpec } from '../shared/diagram/chanceTree';
import { conicEquation, conicNumbers, conicPlain, type ConicSpec } from '../shared/diagram/conics';
import { compileExpression } from '../shared/diagram/expr';
import { layoutDiagram, primBounds } from '../shared/diagram/layout';
import { lensImage, type LensSpec } from '../shared/diagram/lens';
import { diagramParams, resolveParamName, setDiagramParam } from '../shared/diagram/params';
import { sanitizeDiagramSpec } from '../shared/diagram/sanitize';
import type { DiagramPrim, DiagramSpec } from '../shared/diagram/types';
import { asksExactDrawing, changedDrawing, changesExactDrawing } from '../server/ai/exactDrawing';
import { exactRule } from '../server/ai/exactRule';
import type { RoomState } from '../shared/types';

const labels = (prims: DiagramPrim[]) => prims.flatMap((p) => (p.t === 'label' ? [p] : []));
const words = (spec: DiagramSpec, lang: 'el' | 'en' = 'el') => labels(layoutDiagram(spec, { lang }).prims).map((l) => l.text);
const conic = (kind: ConicSpec['kind'], a: number, b = 0, more: Partial<ConicSpec> = {}): ConicSpec => ({ type: 'conic', kind, a, b, x: 0, y: 0, ...more });

test('conics are read from what is said, typed or spoken, in Greek and English', () => {
  const said: Array<[string, ConicSpec]> = [
    ['σχεδίασε έναν κύκλο με κέντρο 1,2 και ακτίνα 3', conic('circle', 3, 0, { x: 1, y: 2 })],
    ['σχεδίασε κύκλο με κέντρο το σημείο Κ(1,-2) και ακτίνα ρ=3', conic('circle', 3, 0, { x: 1, y: -2 })],
    ['σχεδίασε κύκλο με κέντρο μείον ένα και δύο και ακτίνα τέσσερα', conic('circle', 4, 0, { x: -1, y: 2 })],
    ['σχεδίασε κύκλο με κέντρο την αρχή των αξόνων και ακτίνα 5', conic('circle', 5)],
    ['draw a circle centered at (2, -1) with radius 4', conic('circle', 4, 0, { x: 2, y: -1 })],
    ['σχεδίασε τον κύκλο x^2+y^2-2x-4y=4', conic('circle', 3, 0, { x: 1, y: 2 })],
    ['σχεδίασε την έλλειψη x τετράγωνο προς 9 συν y τετράγωνο προς 4 ίσον 1', conic('ellipse', 3, 2)],
    ['σχεδίασε την έλλειψη χι τετράγωνο δια 9 συν ψι τετράγωνο δια 25 ίσον 1', conic('ellipse', 5, 3, { vertical: true })],
    ['σχεδίασε την έλλειψη 4x²+9y²=36', conic('ellipse', 3, 2)],
    ['draw an ellipse with axes 10 and 6', conic('ellipse', 5, 3)],
    ['draw the hyperbola x squared over 9 minus y squared over 16 equals 1', conic('hyperbola', 3, 4)],
    ['σχεδίασε την υπερβολή y²/4 - x²/9 = 1', conic('hyperbola', 2, 3, { vertical: true })],
    ['σχεδίασε την παραβολή ψι τετράγωνο ίσον μείον 8 χι', conic('parabola', -4)],
    ['σχεδίασε την παραβολή x²=6y', conic('parabola', 3, 0, { vertical: true })],
    ['σχεδίασε παραβολή με εστία (2,0)', conic('parabola', 4)],
    ['σχεδίασε την παραβολή με διευθετούσα x=-3', conic('parabola', 6)],
    ['θέλω έναν κύκλο στο σημείο 1 2 με ακτίνα 3', conic('circle', 3, 0, { x: 1, y: 2 })],
    ['σχεδίασε τον κύκλο με κέντρο το κ ένα κόμμα δύο και ακτίνα τρία', conic('circle', 3, 0, { x: 1, y: 2 })],
    ['ζωγράφισε κύκλο κέντρου 0,5 και ακτίνας 2', conic('circle', 2, 0, { y: 5 })],
    ['draw a circle with centre one, two and radius three', conic('circle', 3, 0, { x: 1, y: 2 })],
    ['σχεδίασε έλλειψη με μεγάλο άξονα 10 και μικρό άξονα 6', conic('ellipse', 5, 3)],
    ['φτιάξε την έλλειψη με εστίες στον άξονα χ και α ίσον 5 β ίσον 4', conic('ellipse', 5, 4)],
    ['σχεδίασε υπερβολή με εστίες (5,0) και (-5,0)', conic('hyperbola', 3, 4)],
    ['draw a hyperbola with its asymptotes', conic('hyperbola', 3, 2)],
    ['σχεδίασε μια παραβολή με την εστία και τη διευθετούσα της', conic('parabola', 2)],
  ];
  for (const [text, spec] of said) assert.deepEqual(asksExactDrawing(text), spec, text);
});

test('one word more, or another kind of thing, is not read as one of these', () => {
  for (const text of [
    'σχεδίασε έναν κύκλο', 'σχεδίασε κύκλο με ακτίνα 3', 'draw a circle around the title', 'βάλε έναν κύκλο στο κέντρο της διαφάνειας με ακτίνα 3', 'σχεδίασε μια παραβολή', 'σχεδίασε την παραβολή με κορυφή (2,2)', 'σχεδίασε παραβολή με εστία και κορυφή (2,2)', 'σχεδίασε την παραβολή y=x²', 'σχεδίασε την υπερβολή y=1/x', 'σχεδίασε τον κύκλο του νερού', 'draw the carbon cycle',
    'σχεδίασε την έλλειψη με εστία τον ήλιο', 'σχεδίασε έναν κύκλο με κέντρο 1,2 και ακτίνα 3 και μια ευθεία', 'σχεδίασε κύκλο εγγεγραμμένο σε τετράγωνο', 'σχεδίασε τον κύκλο x²+y²=-4',
    'γράψε την εξίσωση του κύκλου με κέντρο 1,2 και ακτίνα 3', 'σχεδίασε φακό επαφής', 'σχεδίασε έναν άνθρωπο με φακό', 'σχεδίασε ένα δέντρο', 'draw a family tree', 'σχεδίασε το δέντρο της ζωής', 'σχεδίασε ένα δυαδικό δέντρο',
    'draw a tree with 3 red and 2 green apples', 'σχεδίασε ένα δέντρο με 3 κόκκινες και 2 πράσινες μπάλες', 'σχεδίασε δέντρο πιθανοτήτων για δύο ζάρια',
  ]) assert.equal(asksExactDrawing(text), null, text);
});

test('the equation that is written is the one of the curve that is drawn', () => {
  const all = [conic('circle', 3, 0, { x: 1, y: -2 }), conic('ellipse', 5, 3), conic('ellipse', 5, 3, { vertical: true }), conic('hyperbola', 3, 4), conic('hyperbola', 2, 3, { vertical: true }), conic('parabola', 2), conic('parabola', -4), conic('parabola', 3, 0, { vertical: true })];
  for (const s of all) {
    const [l, r] = conicPlain(s).split('=');
    const at = { y: 0 };
    const f = compileExpression(`(${l})-(${r})`, at);
    const layout = layoutDiagram(s, { lang: 'el' });
    // From the drawing back to numbers: two vertical grid lines tell the scale, the axes the origin.
    const axis = layout.prims.filter((p) => p.t === 'line' && p.arrow === 'end') as Array<Extract<DiagramPrim, { t: 'line' }>>;
    const [ox, oy] = [axis[1].x1, axis[0].y1];
    const ticks = labels(layout.prims).filter((q) => q.size === 15 && Math.abs(q.y - oy - 15) < 1).map((q) => [Number(q.text.replace(/[${}]/g, '').replace(',', '.')), q.x] as const);
    const far = ticks.reduce((m, q) => (Math.abs(q[0]) > Math.abs(m[0]) ? q : m));
    const k = layout.prims.filter((p) => p.t === 'line' && p.c === '#e2e8f0' && p.x1 === p.x2).map((p) => (p as { x1: number }).x1 - ox).reduce((m, d) => (Math.abs(d - (far[1] - ox)) < Math.abs(m - (far[1] - ox)) ? d : m)) / far[0];
    let points = 0;
    for (const p of layout.prims) if (p.t === 'poly') for (const [x, y] of p.pts) { at.y = (oy - y) / k; assert.ok(Math.abs(f((x - ox) / k)) < (s.kind === 'ellipse' || s.kind === 'hyperbola' ? 0.012 : 0.05 * Math.abs(s.a)), `${conicPlain(s)} at ${(x - ox) / k}, ${at.y}`); points += 1; }
    assert.ok(points > 90);
  }
});

test('foci, eccentricity and exact roots', () => {
  assert.deepEqual(conicNumbers(conic('ellipse', 5, 3)), { c: 4, e: 0.8 });
  assert.deepEqual(conicNumbers(conic('hyperbola', 3, 4)), { c: 5, e: 5 / 3 });
  assert.ok(words(conic('ellipse', 3, 2)).some((t) => t.includes('\\sqrt{5}')));
  assert.ok(words(conic('hyperbola', 3, 3)).some((t) => t.includes('3\\sqrt{2}')));
  assert.ok(words(conic('hyperbola', 3, 4)).some((t) => t.includes('\\frac{4}{3}x')));
  assert.ok(words(conic('hyperbola', 2, 3, { vertical: true })).some((t) => t.includes('\\frac{2}{3}x')), 'turned, the slope is the other way up');
  assert.ok(words(conic('parabola', 2)).some((t) => t.includes('x = -1')) && conicEquation(conic('parabola', 2), 'el') === 'y^2 = 4x');
  assert.ok(words(conic('ellipse', 3, 3)).some((t) => t.includes('κύκλος')));
  assert.ok(words(conic('ellipse', 5, 3), 'en').some((t) => t.includes('Foci')) && !words(conic('ellipse', 5, 3), 'en').some((t) => /[α-ωά-ώ]/.test(t)), 'no Greek letter in English');
});

test('the lens: where the image forms, and what it is like', () => {
  const lens = (f: number, p: number, kind: LensSpec['kind'] = 'converging'): LensSpec => ({ type: 'lens', kind, f, p });
  const near = (s: LensSpec, q: number, m: number) => { const i = lensImage(s)!; assert.ok(Math.abs(i.q - q) < 1e-9 && Math.abs(i.m - m) < 1e-9, JSON.stringify([s, i])); };
  near(lens(10, 15), 30, -2);
  near(lens(10, 30), 15, -0.5);
  near(lens(10, 6), -15, 2.5);
  near(lens(10, 15, 'diverging'), -6, 0.4);
  assert.equal(lensImage(lens(10, 10)), null);
  assert.ok(words(lens(10, 10)).some((t) => t.includes('Δεν σχηματίζεται')));
  assert.ok(words(lens(10, 6)).some((t) => t.includes('φανταστικό, όρθιο')) && words(lens(10, 20)).some((t) => t.includes('ανεστραμμένο, ίσο')));
  assert.deepEqual(asksExactDrawing('σχεδίασε έναν συγκλίνοντα φακό με εστιακή απόσταση 10 cm και αντικείμενο στα 30 cm'), lens(10, 30));
  assert.deepEqual(asksExactDrawing('draw a lens forming an image'), lens(10, 15));
  assert.deepEqual(asksExactDrawing('σχεδίασε έναν φακό με το αντικείμενο πιο κοντά από την εστία'), lens(10, 6));
  assert.deepEqual(asksExactDrawing('σχεδίασε την πορεία των ακτίνων σε αποκλίνοντα φακό'), lens(10, 15, 'diverging'));
});

test('the tree: every way it can go, and the probabilities add up to one', () => {
  const read = (s: string) => asksExactDrawing(s) as ChanceTreeSpec;
  const coin = read('σχεδίασε το δέντρο πιθανοτήτων για τρεις ρίψεις νομίσματος');
  assert.equal(branches(coin).length, 8);
  const balls = read('draw a probability tree for a bag with 3 red and 2 blue marbles, picking 2 without replacement');
  assert.deepEqual(branches(balls).map((b) => b.p), [[3, 10], [3, 10], [3, 10], [1, 10]]);
  const back = read('σχεδίασε δεντροδιάγραμμα: κάλπη με 4 άσπρες και 6 μαύρες μπάλες, τραβάμε δύο με επανάθεση');
  assert.deepEqual(branches(back).map((b) => b.p), [[4, 25], [6, 25], [6, 25], [9, 25]]);
  const one = read('σχεδίασε δέντρο πιθανοτήτων για κουτί με μια κόκκινη και 2 μπλε μπάλες χωρίς επανατοποθέτηση');
  assert.equal(branches(one).length, 3, 'the only red ball is not drawn twice');
  for (const s of [coin, balls, back, one]) assert.ok(Math.abs(branches(s).reduce((n, b) => n + b.p[0] / b.p[1], 0) - 1) < 1e-12);
  assert.equal(read('draw a tree diagram for picking two balls from a bag with 4 red and 3 blue balls').draws, 2);
  assert.equal(read('κάνε δέντρο πιθανοτήτων για οικογένεια με τρία παιδιά').of, 'child');
});

test('a few words change the drawing that is there; its sliders stay in their limits', () => {
  const circle = conic('circle', 3, 0, { x: 1, y: 2 }), ellipse = conic('ellipse', 5, 3);
  const lens: LensSpec = { type: 'lens', kind: 'converging', f: 10, p: 15 };
  const balls: ChanceTreeSpec = { type: 'tree', of: 'balls', things: [{ name: 'red', n: 3 }, { name: 'blue', n: 2 }], draws: 2 };
  const to = (s: Parameters<typeof changedDrawing>[0], said: string) => { assert.ok(changesExactDrawing(s, said), said); return changedDrawing(s, said) as unknown as Record<string, unknown>; };
  assert.equal(to(circle, 'κάνε την ακτίνα 5').a, 5);
  assert.deepEqual([to(circle, 'move the centre to (-1,3)').x, to(circle, 'move the centre to (-1,3)').y], [-1, 3]);
  assert.equal(to(ellipse, 'κάνε το β 4').b, 4);
  assert.equal(to(lens, 'βάλε το αντικείμενο στην εστία').p, 10);
  assert.equal(to(lens, 'move the object to 30 cm').p, 30);
  assert.equal(to(lens, 'κάνε τον αποκλίνοντα').kind, 'diverging');
  assert.equal(to(balls, 'κάνε το με επανατοποθέτηση').back, true);
  for (const [s, said] of [[circle, 'κάνε το κόκκινο'], [circle, 'κάνε το μεγαλύτερο'], [ellipse, 'κάνε το β 8'], [lens, 'κάνε το μπλε'], [balls, 'κάνε το πράσινο']] as const) assert.ok(!changesExactDrawing(s, said), said);
  assert.equal((setDiagramParam(ellipse, 'b', 9) as ConicSpec).b, 5, 'β never passes α');
  assert.equal(resolveParamName(circle, 'ακτίνα'), 'a');
  assert.equal(resolveParamName(lens, 'εστιακή απόσταση'), 'f');
  assert.equal(resolveParamName(balls, 'κόκκινες'), 'n1');
});

test('no name is written on another, on a curve or on a ray, for any slider value', () => {
  const at = (l: Extract<DiagramPrim, { t: 'label' }>) => {
    const w = l.text.replace(/\\(?:sqrt|frac|approx|mathrm|pm|cdot|,)/g, '').replace(/[{}$^_ ]/g, '').length * l.size * 0.42, h = l.size * 0.62;
    const x = l.align === 'left' ? l.x : l.align === 'right' ? l.x - w : l.x - w / 2;
    return [x, l.y - h / 2, x + w, l.y + h / 2] as const;
  };
  const start: DiagramSpec[] = [conic('circle', 3, 0, { x: 1, y: 2 }), conic('ellipse', 5, 3), conic('ellipse', 5, 3, { vertical: true }), conic('hyperbola', 3, 4), conic('hyperbola', 3, 2, { vertical: true }), conic('parabola', 2), conic('parabola', 2, 0, { vertical: true }),
    { type: 'lens', kind: 'converging', f: 10, p: 15 }, { type: 'lens', kind: 'diverging', f: 10, p: 15 }];
  for (const s0 of start) for (const p of diagramParams(s0)) for (let i = 0; i <= 12; i++) {
    const s = setDiagramParam(s0, p.name, p.min + ((p.max - p.min) * i) / 12)!;
    assert.deepEqual(sanitizeDiagramSpec(JSON.parse(JSON.stringify(s))), s);
    const layout = layoutDiagram(s, { lang: 'el' });
    assert.ok(layout.prims.every((q) => Object.values(primBounds(q)).every(Number.isFinite)) && layout.width < 1100 && layout.height < 800, JSON.stringify([s, layout.width, layout.height]));
    const names = labels(layout.prims);
    names.forEach((a, k) => names.slice(k + 1).forEach((b) => {
      const [p1, p2] = [at(a), at(b)];
      assert.ok(!(p1[0] < p2[2] && p1[2] > p2[0] && p1[1] < p2[3] && p1[3] > p2[1]), `«${a.text}» on «${b.text}» in ${JSON.stringify(s)}`);
    }));
    if (s.type !== 'conic') continue;
    for (const l of names.filter((q) => q.size === 15)) for (const q of layout.prims) if (q.t === 'poly') {
      const r = at(l);
      assert.ok(!q.pts.some(([x, y]) => x > r[0] && x < r[2] && y > r[1] && y < r[3]), `${l.text} on the curve of ${JSON.stringify(s)}`);
    }
  }
});

test('an empty number line, from one number to another', () => {
  const room = { language: 'el', pages: [{ id: 'p', elements: [] }], currentPageId: 'p' } as unknown as RoomState;
  const line = (s: string) => { const a = exactRule(s, room); return a?.kind === 'organise' && a.diagram?.spec.type === 'numberline' ? a.diagram.spec : null; };
  for (const [s, min, max] of [['φτιάξε έναν άξονα αριθμών από το μείον 5 μέχρι το 5', -5, 5], ['draw a number line from -10 to 10', -10, 10], ['σχεδίασε έναν άξονα αριθμών', -5, 5], ['σχεδίασε άξονα αριθμών από το 0 έως το 20', 0, 20], ['φτιάξε έναν άξονα από το μείον 3 ως το 3', -3, 3]] as const) {
    const spec = line(s);
    assert.ok(spec && spec.min === min && spec.max === max && !spec.points.length, `${s}: ${JSON.stringify(spec)}`);
  }
  assert.equal(line('βάλε στον άξονα των αριθμών το μείον δύο και το τρία')?.points.length, 2, 'points as before');
  assert.equal(line('σχεδίασε έναν άξονα αριθμών για τα κλάσματα'), null);
  assert.equal(line('σχεδίασε έναν άξονα x και y από το -5 ως το 5'), null);
});
