import assert from 'node:assert/strict';
import test from 'node:test';
import { chargesOf, fieldAt, trace, type FieldSpec } from '../shared/diagram/fieldLines';
import { layoutDiagram, primBounds } from '../shared/diagram/layout';
import { diagramParams, resolveParamName, setDiagramParam } from '../shared/diagram/params';
import { refractionAngles, type RefractionSpec } from '../shared/diagram/refraction';
import { sanitizeDiagramSpec } from '../shared/diagram/sanitize';
import type { DiagramPrim, DiagramSpec } from '../shared/diagram/types';
import { drawDiagram } from '../server/ai/diagramEngine';
import { asksExactDrawing, changedDrawing, changesExactDrawing, exactDrawing } from '../server/ai/exactDrawing';

const light = (n1: number, n2: number, angle: number): RefractionSpec => ({ type: 'refraction', n1, n2, angle });
const field = (q1: number, q2?: number): FieldSpec => ({ type: 'field', q1, ...(q2 === undefined ? {} : { q2 }) });
const near = (a: number, b: number, by = 0.05) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);
type Line = Extract<DiagramPrim, { t: 'line' }>;

test('light follows the law of Snell, and goes back past the critical angle', () => {
  near(refractionAngles(light(1, 1.33, 45)).out!, 32.1);
  near(refractionAngles(light(1.5, 1, 30)).out!, 48.6);
  near(refractionAngles(light(1.5, 1, 30)).critical!, 41.8);
  assert.equal(refractionAngles(light(1, 1.5, 80)).critical, null);
  assert.equal(refractionAngles(light(1.33, 1, 48.7)).out === null, false);
  assert.equal(refractionAngles(light(1.33, 1, 48.8)).out, null);
});

test('the drawn rays make those angles with the normal', () => {
  const slope = (l: Line) => (Math.atan2(Math.abs(l.x2 - l.x1), Math.abs(l.y2 - l.y1)) * 180) / Math.PI;
  for (const s of [light(1, 1.33, 45), light(1.5, 1, 30), light(1, 2.42, 70), light(1.33, 1, 70)]) {
    const lines = layoutDiagram(s, { lang: 'el' }).prims.filter((p): p is Line => p.t === 'line');
    const blue = lines.filter((l) => l.c === '#2563eb'), red = lines.filter((l) => l.c === '#dc2626');
    const out = refractionAngles(s).out;
    assert.equal(blue.length > 0, out !== null, 'no refracted ray in total reflection');
    red.forEach((l) => near(slope(l), s.angle, 1));
    blue.forEach((l) => near(slope(l), out!, 1));
  }
});

test('field lines follow the field, leave a positive charge and end at a negative one', () => {
  // On the axis between +1 and −1 the field points from the first to the second; halfway between equals it is zero.
  const pair = chargesOf(field(1, -1));
  assert.ok(fieldAt(pair, [0, 0])[0] > 0 && Math.abs(fieldAt(pair, [0, 0])[1]) < 1e-12);
  assert.ok(Math.hypot(...fieldAt(chargesOf(field(2, 2)), [0, 0])) < 1e-12);
  // Every line towards the other charge gets there, mirrored above and below.
  const [up, down] = [trace(pair, 0, 45), trace(pair, 0, -45)].map((l) => l[l.length - 1]);
  near(Math.hypot(up[0] - pair[1].x, up[1]), 13, 5);
  near(up[1], -down[1], 0.01);
  // Every step goes along the field.
  const pts = trace(pair, 0, 75);
  for (let i = 1; i < pts.length; i++) {
    const m: [number, number] = [(pts[i][0] + pts[i - 1][0]) / 2, (pts[i][1] + pts[i - 1][1]) / 2], [ex, ey] = fieldAt(pair, m);
    const [dx, dy] = [pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]];
    assert.ok((dx * ex + dy * ey) / (Math.hypot(dx, dy) * Math.hypot(ex, ey)) > 0.995, `step ${i}`);
  }
  // Arrows: out of plus, into minus.
  for (const q of [1, -1]) {
    const arrows = layoutDiagram(field(q), { lang: 'en' }).prims.filter((p): p is Extract<DiagramPrim, { t: 'poly' }> => p.t === 'poly' && p.arrow === 'end');
    assert.equal(arrows.length, 12);
    const c = layoutDiagram(field(q), { lang: 'en' }).prims.find((p): p is Extract<DiagramPrim, { t: 'ellipse' }> => p.t === 'ellipse')!;
    for (const { pts: [a, ...rest] } of arrows) { const b = rest[rest.length - 1], far = (p: [number, number]) => Math.hypot(p[0] - c.cx, p[1] - c.cy); assert.equal(far(b) > far(a), q > 0); }
  }
});

test('no label lies on another or outside, whatever the sliders say, and the drawing stays light', () => {
  const all: DiagramSpec[] = [
    ...[[1, 1.33], [1.33, 1], [1.5, 1], [1, 2.42], [2.5, 1], [1.2, 1.2], [1.47, 1.5]].flatMap(([a, b]) => [0, 5, 12, 20, 30, 41, 48, 60, 75, 85].map((x) => light(a, b, x))),
    ...[[1], [-5], [0], [1, -1], [1, 1], [-2, -2], [5, -1], [1, -5], [3, 5], [0, 2], [0, 0], [20, -1]].map(([a, b]) => field(a, b)),
  ];
  for (const spec of all) for (const lang of ['el', 'en'] as const) {
    const out = layoutDiagram(spec, { lang });
    const said = out.prims.filter((p) => p.t === 'label').map((l) => ({ text: (l as { text: string }).text, ...primBounds(l) }));
    assert.ok(said.length > 2, JSON.stringify(spec));
    said.forEach((p, i) => said.slice(i + 1).forEach((q) => assert.ok(Math.min(p.x2, q.x2) - Math.max(p.x1, q.x1) < 3 || Math.min(p.y2, q.y2) - Math.max(p.y1, q.y1) < 3, `${JSON.stringify(spec)} ${lang}: «${p.text}» on «${q.text}»`)));
    assert.ok(JSON.stringify(out.prims).length < 60_000, `${JSON.stringify(spec)}: ${JSON.stringify(out.prims).length}`);
  }
});

test('they are read from what is said, in Greek and English', () => {
  const said: Array<[string, DiagramSpec]> = [
    ['δείξε τη διάθλαση του φωτός από τον αέρα στο νερό', light(1, 1.33, 45)],
    ['δείξε μου πώς διαθλάται το φως όταν πηγαίνει από το νερό στον αέρα', light(1.33, 1, 30)],
    ['σχεδίασε διάθλαση από αέρα σε γυαλί με γωνία πρόσπτωσης 60 μοίρες', light(1, 1.5, 60)],
    ['σχεδίασε διάθλαση με n1 = 1 και n2 = 1,6', light(1, 1.6, 45)],
    ['σχεδίασε την ολική ανάκλαση', light(1.33, 1, 60)],
    ['show total internal reflection in glass', light(1.5, 1, 60)],
    ['draw a light ray refracting from air into glass with angle of incidence 50 degrees', light(1, 1.5, 50)],
    ['σχεδίασε τις δυναμικές γραμμές ανάμεσα σε δύο αντίθετα φορτία', field(1, -1)],
    ['δείξε το ηλεκτρικό πεδίο ενός αρνητικού σημειακού φορτίου', field(-1)],
    ['σχεδίασε το ηλεκτρικό πεδίο δύο φορτίων +2 μC και -3 μC', field(2, -3)],
    ['σχεδίασε τις δυναμικές γραμμές για φορτία 4 και μείον 2 μC', field(4, -2)],
    ['draw the electric field of a dipole', field(1, -1)],
    ['draw the electric field of two like charges', field(1, 1)],
  ];
  for (const [text, spec] of said) { assert.ok(asksExactDrawing(text), `not asked: ${text}`); assert.deepEqual(exactDrawing(text), spec, text); }
  for (const text of ['τι είναι η διάθλαση', 'γράψε τον νόμο του Snell', 'δείξε τη διάθλαση', 'σχεδίασε διάθλαση σε πρίσμα', 'σχεδίασε τη διάθλαση σε φακό', 'σχεδίασε την ανάκλαση του φωτός', 'σχεδίασε τις δυναμικές γραμμές ενός μαγνήτη', 'σχεδίασε το ηλεκτρικό πεδίο δύο φορτίων',
    'σχεδίασε το ηλεκτρικό πεδίο τριών φορτίων', 'draw the electric field between two parallel plates', 'draw refraction through a prism', 'φέρε το πείραμα της διάθλασης', 'σχεδίασε την ένταση του ηλεκτρικού πεδίου σε σημείο Α από δύο θετικά φορτία'])
    assert.ok(!asksExactDrawing(text), text);
});

test('without an AI key the request box draws them too', async () => {
  const drawn = async (request: string) => { const { title, ...spec } = (await drawDiagram({ request })).spec as DiagramSpec; assert.ok(title, request); return spec; };
  assert.deepEqual(await drawn('διάθλαση από αέρα σε γυαλί'), light(1, 1.5, 45));
  assert.deepEqual(await drawn('electric field lines of two opposite charges'), field(1, -1));
});

test('the drawing that is there is changed in words, and keeps the rest', () => {
  const changes: Array<[RefractionSpec | FieldSpec, string, DiagramSpec | null]> = [
    [light(1, 1.33, 45), 'κάνε τη γωνία 60 μοίρες', light(1, 1.33, 60)],
    [light(1, 1.33, 20), 'βάλε γυαλί αντί για νερό', light(1, 1.5, 20)],
    [light(1.33, 1, 30), 'put glass instead of water', light(1.5, 1, 30)],
    [light(1, 1.33, 20), 'κάνε το από το νερό στον αέρα', light(1.33, 1, 20)],
    [field(1, -1), 'κάνε τα ομώνυμα', field(1, 1)],
    [field(1, -1), 'κάνε και τα δύο θετικά', field(1, 1)],
    [field(2, -1), 'κάνε το δεύτερο φορτίο -3', field(2, -3)],
    [field(1, -1), 'κάνε το δεξί φορτίο θετικό', field(1, 1)],
    [field(2), 'make it negative', field(-2)],
    ...['κάνε το κόκκινο', 'κάνε το μεγαλύτερο', 'σβήσε το', 'γράψε νερό', 'βάλε χρονόμετρο 5 λεπτά', 'βάλε ένα ποτήρι νερό'].map((t): [RefractionSpec, string, null] => [light(1, 1.33, 45), t, null]),
  ];
  for (const [from, text, to] of changes) assert.deepEqual(changesExactDrawing(from, text) ? changedDrawing(from, text) : null, to, text);
});

test('sliders: names to say, and values kept in range', () => {
  assert.equal(resolveParamName(light(1, 1.33, 45), 'η γωνία πρόσπτωσης'.replace('η ', '')), 'angle');
  assert.equal(resolveParamName(field(1, -1), 'το δεύτερο φορτίο'), 'q2');
  assert.equal(resolveParamName(field(1), 'q2'), null);
  assert.deepEqual(setDiagramParam(light(1, 1.33, 45), 'angle', 200), light(1, 1.33, 85));
  assert.deepEqual(diagramParams(field(1, -1)).map((p) => p.name), ['q1', 'q2']);
  assert.deepEqual(sanitizeDiagramSpec({ type: 'refraction', n1: 0, n2: 'x', angle: 500 }), light(1, 1.33, 89));
  assert.deepEqual(sanitizeDiagramSpec({ type: 'field', q1: 99, q2: -3 }), field(20, -3));
});
