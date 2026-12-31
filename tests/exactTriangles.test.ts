import assert from 'node:assert/strict';
import test from 'node:test';
import { layoutDiagram, primBounds } from '../shared/diagram/layout';
import { mirrorImage, type MirrorSpec } from '../shared/diagram/mirror';
import { circularNumbers, pulleyNumbers, type CircularSpec, type PulleySpec } from '../shared/diagram/motions';
import { diagramParams, resolveParamName, setDiagramParam } from '../shared/diagram/params';
import { sanitizeDiagramSpec } from '../shared/diagram/sanitize';
import { TRIANGLE_LINES, sidesOf, triangleNumbers, type TriangleLines, type TriangleSpec } from '../shared/diagram/triangleLines';
import { triangleSides, triangleSpec } from '../shared/diagram/triangles';
import { runWithAIContext } from '../server/aiContext';
import type { DiagramPrim, DiagramSpec } from '../shared/diagram/types';
import { richTextToUnicode } from '../shared/latexUnicode';
import type { RoomState } from '../shared/types';
import { drawDiagram } from '../server/ai/diagramEngine';
import { asksExactDrawing, changedDrawing, changesExactDrawing } from '../server/ai/exactDrawing';
import { addsToTriangle } from '../server/ai/exactTriangle';
import { instantAction } from '../server/ai/voiceCommandEngine';

const triangle = (a: number, b: number, c: number, ...show: TriangleLines[]): TriangleSpec => ({ type: 'triangle', a, b, c, show });
const mirror = (kind: MirrorSpec['kind'], p: number, f = 10): MirrorSpec => ({ type: 'mirror', kind, f, p });
const turning = (r: number, v: number, m?: number): CircularSpec => ({ type: 'circular', r, v, ...(m ? { m } : {}) });
const pulley = (kind: PulleySpec['kind'], m1: number, m2: number): PulleySpec => ({ type: 'pulley', kind, m1, m2 });
const labels = (prims: DiagramPrim[]) => prims.flatMap((p) => (p.t === 'label' ? [p] : []));
const words = (spec: DiagramSpec, lang: 'el' | 'en' = 'el') => labels(layoutDiagram(spec, { lang }).prims).map((l) => l.text).join('\n');
const near = (a: number, b: number, off = 1e-6) => assert.ok(Math.abs(a - b) <= off, `${a} is not ${b}`);

test('the centres of a triangle are where geometry puts them', () => {
  for (const [a, b, c] of [[14, 15, 13], [5, 4, 3], [5, 9, 6], [6, 6, 6], [7, 5, 6]]) {
    const n = triangleNumbers({ a, b, c });
    const far = (p: number[], q: number[]) => Math.hypot(p[0] - q[0], p[1] - q[1]);
    const toLine = (p: number[], q: number[], r: number[]) => Math.abs((r[0] - q[0]) * (q[1] - p[1]) - (q[0] - p[0]) * (r[1] - q[1])) / far(q, r);
    near(far(n.B, n.C), a); near(far(n.C, n.A), b); near(far(n.A, n.B), c);
    for (const p of [n.A, n.B, n.C]) near(far(n.O, p), n.R);
    near(toLine(n.I, n.B, n.C), n.r); near(toLine(n.I, n.C, n.A), n.r); near(toLine(n.I, n.A, n.B), n.r);
    near(n.G[0], (n.A[0] + n.B[0] + n.C[0]) / 3); near(n.G[1], (n.A[1] + n.B[1] + n.C[1]) / 3);
    // The orthocentre: BH is at right angles to CA.
    near((n.H[0] - n.B[0]) * (n.C[0] - n.A[0]) + (n.H[1] - n.B[1]) * (n.C[1] - n.A[1]), 0);
  }
  assert.deepEqual([triangleNumbers({ a: 14, b: 15, c: 13 }).r, triangleNumbers({ a: 14, b: 15, c: 13 }).area], [4, 84]);
});

test('the drawn circle touches the drawn sides, and the other goes through the corners', () => {
  const l = layoutDiagram(triangle(14, 15, 13, 'incircle', 'circumcircle'), { lang: 'el' });
  const round = l.prims.flatMap((p) => (p.t === 'ellipse' ? [p] : []));
  const face = l.prims.find((p) => p.t === 'poly' && p.pts.length === 3);
  assert.ok(round.length === 2 && face?.t === 'poly');
  const [small, big] = [...round].sort((p, q) => p.rx - q.rx), corners = face.pts;
  for (const [x, y] of corners) near(Math.hypot(x - big.cx, y - big.cy), big.rx, 0.4);
  corners.forEach(([x1, y1], i) => {
    const [x2, y2] = corners[(i + 1) % 3];
    near(Math.abs((x2 - x1) * (y1 - small.cy) - (x1 - small.cx) * (y2 - y1)) / Math.hypot(x2 - x1, y2 - y1), small.rx, 0.4);
  });
});

test('mirrors follow the formula, and pulleys and circular motion Newton', () => {
  assert.deepEqual(mirrorImage(mirror('concave', 30)), { q: 15, m: -0.5 });
  assert.equal(mirrorImage(mirror('concave', 10)), null);
  near(mirrorImage(mirror('concave', 6))!.q, -15); near(mirrorImage(mirror('concave', 6))!.m, 2.5);
  near(mirrorImage(mirror('convex', 20))!.q, -20 / 3); near(mirrorImage(mirror('convex', 20))!.m, 1 / 3);
  assert.deepEqual(mirrorImage(mirror('plane', 20)), { q: -20, m: 1 });
  const hang = pulleyNumbers(pulley('hanging', 3, 2));
  near(hang.a, 2); near(hang.T, 24);
  // Each body on its own: the weight and the string give it the acceleration.
  near(hang.w1 - hang.T, 3 * hang.a); near(hang.T - hang.w2, 2 * hang.a);
  const table = pulleyNumbers(pulley('table', 3, 2));
  near(table.a, 4); near(table.T, 12); near(table.w2 - table.T, 2 * table.a);
  const n = circularNumbers(turning(2, 4, 3));
  near(n.a, 8); near(n.F, 24); near(n.omega, 2); near(n.T, Math.PI);
  assert.match(words(pulley('hanging', 2, 2)), /ισορροπ|ακίνητ|ομαλά/);
});

test('no label lies on another or outside, whatever the sliders say', () => {
  const all: DiagramSpec[] = [
    ...TRIANGLE_LINES.flatMap((s) => [[14, 15, 13], [5, 4, 3], [5, 9, 6], [6, 6, 6], [6.5, 9, 4], [10, 6, 6]].map(([a, b, c]) => triangle(a, b, c, s))),
    triangle(14, 15, 13, 'incircle', 'circumcircle'), triangle(14, 15, 13, 'medians', 'altitudes'),
    ...(['plane', 'concave', 'convex'] as const).flatMap((k) => [2, 5, 8, 10, 11, 15, 20, 30, 45, 90, 200].map((p) => mirror(k, p))),
    ...[[2, 4], [0.5, 20], [100, 1], [1, 9]].flatMap(([r, v]) => [turning(r, v), turning(r, v, 3)]),
    ...(['hanging', 'table'] as const).flatMap((k) => [[3, 2], [1, 10], [10, 1], [2, 2], [0.1, 100], [100, 0.1]].map(([a, b]) => pulley(k, a, b))),
  ];
  for (const spec of all) for (const lang of ['el', 'en'] as const) {
    const said = labels(layoutDiagram(spec, { lang }).prims).map((l) => ({ text: l.text, ...primBounds(l) }));
    assert.ok(said.length > 2, JSON.stringify(spec));
    said.forEach((p, i) => said.slice(i + 1).forEach((q) => assert.ok(Math.min(p.x2, q.x2) - Math.max(p.x1, q.x1) < 3 || Math.min(p.y2, q.y2) - Math.max(p.y1, q.y1) < 3, `${JSON.stringify(spec)} ${lang}: «${p.text}» on «${q.text}»`)));
  }
});

test('they are read from what is said, in Greek and English', () => {
  const said: Array<[string, DiagramSpec]> = [
    ['σχεδίασε τον εγγεγραμμένο κύκλο ενός τριγώνου', triangle(14, 15, 13, 'incircle')],
    ['σχεδίασε ένα τρίγωνο εγγεγραμμένο σε κύκλο', triangle(14, 15, 13, 'circumcircle')],
    ['σχεδίασε τρίγωνο ΑΒΓ περιγεγραμμένο σε κύκλο', triangle(14, 15, 13, 'incircle')],
    ['φτιάξε ένα τρίγωνο με εγγεγραμμένο και περιγεγραμμένο κύκλο', triangle(14, 15, 13, 'incircle', 'circumcircle')],
    ['σχεδίασε τρίγωνο με πλευρές πέντε έξι και εφτά και τα ύψη του', triangle(7, 5, 6, 'altitudes')],
    ['σχεδίασε ένα ορθογώνιο τρίγωνο με κάθετες πλευρές 6 και 8 και τον περιγεγραμμένο κύκλο', triangle(10, 6, 8, 'circumcircle')],
    ['σχεδίασε ισόπλευρο τρίγωνο πλευράς 4 με τον εγγεγραμμένο κύκλο', triangle(4, 4, 4, 'incircle')],
    ['δείξε μου τις διαμέσους ενός τριγώνου και το βαρύκεντρο', triangle(14, 15, 13, 'medians')],
    ['draw a triangle inscribed in a circle', triangle(14, 15, 13, 'circumcircle')],
    ['draw a circle inscribed in a triangle', triangle(14, 15, 13, 'incircle')],
    ['draw a right triangle with its altitude', triangle(5, 4, 3, 'altitude')],
    ['σχεδίασε ένα κερί μπροστά σε επίπεδο καθρέφτη', mirror('plane', 20)],
    ['σχεδίασε κυρτό κάτοπτρο με εστιακή απόσταση 12 και αντικείμενο σε απόσταση 20 εκατοστών από το κάτοπτρο', mirror('convex', 20, 12)],
    ['σχεδίασε κοίλο κάτοπτρο με το αντικείμενο στην εστία', mirror('concave', 10)],
    ['σχεδίασε κοίλο κάτοπτρο με ακτίνα καμπυλότητας 40 εκατοστά', mirror('concave', 60, 20)],
    ['draw a plane mirror with an object in front of it', mirror('plane', 20)],
    ['draw the image formed by a concave mirror', mirror('concave', 30)],
    ['σχεδίασε ομαλή κυκλική κίνηση με ακτίνα 2 μέτρα και ταχύτητα 6 μέτρα ανά δευτερόλεπτο', turning(2, 6)],
    ['σχεδίασε την κεντρομόλο δύναμη σε ομαλή κυκλική κίνηση', turning(2, 4, 1)],
    ['draw circular motion with radius 2 m and speed 5 m/s', turning(2, 5)],
    ['σχεδίασε μια τροχαλία με δύο διαφορετικές μάζες', pulley('hanging', 3, 2)],
    ['σχεδίασε τροχαλία με m1 = 3 kg και m2 = 5 kg', pulley('hanging', 3, 5)],
    ['σχεδίασε ένα σώμα 4 κιλών σε λείο τραπέζι δεμένο με σώμα ενός κιλού που κρέμεται', pulley('table', 4, 1)],
    ['draw a pulley with two equal masses', pulley('hanging', 2, 2)],
    ['draw a block on a table connected to a hanging mass over a pulley', pulley('table', 3, 2)],
  ];
  for (const [text, spec] of said) assert.deepEqual(asksExactDrawing(text), spec, text);
});

test('a word that asks for something else sends the sentence on', () => {
  for (const text of [
    'σχεδίασε ένα τρίγωνο', 'σχεδίασε το ύψος του κυλίνδρου', 'σχεδίασε έναν κύκλο εγγεγραμμένο σε τετράγωνο', 'σχεδίασε δύο όμοια τρίγωνα με τα ύψη τους', 'σχεδίασε τρίγωνο με τη διάμεσο από την κορυφή Β',
    'σχεδίασε ένα ισόπλευρο τρίγωνο με πλευρές 3, 4, 5 και ύψος', 'τι είναι το βαρύκεντρο του τριγώνου', 'σχεδίασε έναν καθρέφτη στον τοίχο', 'σχεδίασε σφαιρικό κάτοπτρο', 'draw a rearview mirror of a car',
    'δείξε την ομαλή κυκλική κίνηση', 'σχεδίασε τη γραφική παράσταση της κυκλικής κίνησης', 'γράψε τον τύπο της κεντρομόλου δύναμης', 'σχεδίασε μια τροχαλία', 'σχεδίασε τροχαλία με τριβή και μάζες 3 και 5', 'σχεδίασε μια τροχαλία με ένα σώμα 5 κιλών', 'σχεδίασε σώμα σε κεκλιμένο επίπεδο με τροχαλία', 'draw a table with three rows',
  ]) assert.equal(asksExactDrawing(text), null, text);
});

test('the drawing that is there is changed in words, and keeps the rest', () => {
  const T = triangle(14, 15, 13, 'medians'), M = mirror('concave', 30), C = turning(2, 4), P = pulley('hanging', 3, 2);
  const said: Array<[TriangleSpec | MirrorSpec | CircularSpec | PulleySpec, string, DiagramSpec]> = [
    [T, 'δείξε και τα ύψη', triangle(14, 15, 13, 'medians', 'altitudes')], [T, 'δείξε μόνο τα ύψη', triangle(14, 15, 13, 'altitudes')], [T, 'κάνε το ισόπλευρο', triangle(6, 6, 6, 'medians')], [T, 'κάνε την πλευρά α 8', triangle(8, 15, 13, 'medians')], [T, 'make it a right triangle', triangle(5, 4, 3, 'medians')],
    [M, 'κάνε το κυρτό', mirror('convex', 30)], [M, 'βάλε το αντικείμενο στην εστία', mirror('concave', 10)], [M, 'φέρε το κερί στα 15 εκατοστά', mirror('concave', 15)], [M, 'κάνε την εστιακή απόσταση 20', mirror('concave', 30, 20)],
    [C, 'κάνε την ταχύτητα 6', turning(2, 6)], [C, 'δείξε και τη δύναμη', turning(2, 4, 1)], [C, 'make the radius 5', turning(5, 4)],
    [P, 'κάνε τη μάζα 1 5 κιλά', pulley('hanging', 5, 2)], [P, 'κάνε τις μάζες ίσες', pulley('hanging', 3, 3)], [P, 'make the second mass 7 kg', pulley('hanging', 3, 7)], [P, 'βάλε το ένα σώμα σε τραπέζι', pulley('table', 3, 2)],
  ];
  for (const [before, text, after] of said) { assert.deepEqual(changedDrawing(before, text), after, text); assert.ok(changesExactDrawing(before, text), text); }
  for (const [before, text] of [[T, 'κάνε την πλευρά α 80'], [T, 'κάνε το κόκκινο'], [M, 'κάνε το μεγαλύτερο'], [P, 'κάνε την τριβή 2']] as const) assert.equal(changedDrawing(before, text), null, text);
});

test('lines asked for «του τριγώνου» go in the triangle on the slide, also a plain one', async () => {
  const plain = triangleSpec([5, 6, 7], 'el');
  assert.deepEqual(sidesOf(plain), [7, 5, 6]);
  assert.deepEqual(addsToTriangle(plain, 'σχεδίασε τα ύψη του τριγώνου'), triangle(7, 5, 6, 'altitudes'));
  assert.equal(addsToTriangle(plain, 'σχεδίασε τα ύψη ενός τριγώνου'), null);
  assert.equal(addsToTriangle(plain, 'σχεδίασε τρίγωνο με τα ύψη του'), null);
  assert.equal(addsToTriangle(plain, 'το ύψος του κτιρίου', true), null);
  const room = { currentPageId: 'p', artifacts: [], pages: [{ id: 'p', elements: [{ id: 'd1', kind: 'diagram', x: 0, y: 0, spec: plain, layout: layoutDiagram(plain) }] }] } as unknown as RoomState;
  assert.equal((instantAction('σχεδίασε τα ύψη του τριγώνου', room).action as { elementId?: string } | null)?.elementId, 'd1');
  assert.equal((instantAction('σχεδίασε τα ύψη ενός τριγώνου', room).action as { elementId?: string } | null)?.elementId, undefined);
  const made = await drawDiagram({ request: 'σχεδίασε τα ύψη του τριγώνου', previous: plain });
  assert.ok(made.spec?.type === 'triangle' && made.spec.a === 7 && made.providerUsed === null);
  const never = await drawDiagram({ request: 'σχεδίασε τρίγωνο με πλευρές 1, 2, 9 και τις διαμέσους του' });
  assert.match(never.reply ?? '', /No triangle has sides/);
});

test('sliders: each has a range that keeps the drawing possible, and a name to say', () => {
  for (const spec of [triangle(14, 15, 13, 'incircle'), triangle(5, 9, 6, 'altitudes'), mirror('concave', 30), mirror('plane', 20), turning(2, 4, 1), pulley('table', 3, 2)] as DiagramSpec[]) {
    assert.deepEqual(sanitizeDiagramSpec(spec), spec);
    for (const p of diagramParams(spec)) for (const v of [p.min, p.max]) {
      const next = setDiagramParam(spec, p.name, v);
      assert.ok(next && layoutDiagram(next, { lang: 'el' }).prims.length > 5, `${spec.type} ${p.name} ${v}`);
    }
  }
  assert.equal(resolveParamName(triangle(14, 15, 13), 'πλευρά ΒΓ'), 'a');
  assert.equal(resolveParamName(turning(2, 4), 'ταχύτητα'), 'v');
  assert.equal(resolveParamName(pulley('hanging', 3, 2), 'δεύτερη μάζα'), 'm2');
  assert.equal(resolveParamName(mirror('concave', 30), 'εστιακή απόσταση'), 'f');
});

test('a message names a formula the way it is written', () => {
  assert.equal(richTextToUnicode('Atwood: $m_1 > m_2$'), 'Atwood: m₁ > m₂');
});

test('the height to the hypotenuse, in the words teachers use', () => {
  for (const said of ['σχεδίασε ορθογώνιο τρίγωνο με το ύψος του προς την υποτείνουσα', 'σχεδίασε ορθογώνιο τρίγωνο ΑΒΓ με ορθή γωνία στο Α και ύψος ΑΔ', 'draw a right triangle with the altitude to the hypotenuse', 'draw a right triangle ABC with the right angle at A and altitude AD to the hypotenuse', 'draw a right-angled triangle with height drawn from the right angle to the hypotenuse'])
    assert.deepEqual(asksExactDrawing(said), { type: 'triangle', a: 5, b: 4, c: 3, show: ['altitude'] }, said);
  // Other letters than the drawing's own would not match its labels.
  for (const said of ['draw a right triangle with legs a and b, hypotenuse c and the height h', 'draw a right triangle with the right angle at C and its height']) assert.equal(asksExactDrawing(said), null, said);
});

test('a right triangle from its legs or its hypotenuse, an equilateral one from its side: no AI', async () => {
  const cases: Array<[string, 'el' | 'en', string, string]> = [
    ['σχεδίασε ένα ορθογώνιο τρίγωνο με κάθετες 6 και 8', 'el', 'Ορθογώνιο τρίγωνο', '8 6 10'],
    ['draw a right triangle with legs 5 and 12', 'en', 'Right triangle', '12 5 13'],
    ['draw a right triangle with hypotenuse 13 and one leg 5', 'en', 'Right triangle', '12 5 13'],
    ['σχεδίασε ένα ορθογώνιο τρίγωνο με κάθετες πλευρές 2 και 3', 'el', 'Ορθογώνιο τρίγωνο', '3 2 $\\sqrt{13}$'],
    ['σχεδίασε ένα ορθογώνιο τρίγωνο με κάθετες 3 και 3', 'el', 'Ορθογώνιο τρίγωνο', '3 3 $3\\sqrt{2}$'],
    ['σχεδίασε ένα ισόπλευρο τρίγωνο με πλευρά 4', 'el', 'Ισόπλευρο τρίγωνο', '4 4 4'],
  ];
  for (const [said, language, title, sides] of cases) {
    const { spec, source } = await runWithAIContext({ language }, () => drawDiagram({ request: said }));
    assert.equal(source, 'preset', said);
    assert.ok(spec?.type === 'geometry');
    assert.equal(spec.title, title, said);
    assert.equal(spec.segments!.map((s) => s.label).join(' '), sides, said);
  }
  // Anything more than that is not this drawing; a triangle that cannot be is not drawn as another.
  for (const said of ['ορθογωνιο τριγωνο με καθετες 6 και 8 και γωνια 30 μοιρες', 'ορθογωνιο τριγωνο αβγ με καθετες 3 και 4', 'ορθογωνιο τριγωνο με πλευρες 3, 4, 6', 'right triangle with hypotenuse 5 and one leg 7']) assert.equal(triangleSides(said), null, said);
});
