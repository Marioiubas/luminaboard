import assert from 'node:assert/strict';
import test from 'node:test';
import { litMoon, PLANETS } from '../shared/diagram/sky';
import { slopeNumbers } from '../shared/diagram/slope';
import { changeNames, partsOf, shownPrims } from '../shared/diagram/names';
import { FAR, KNOBS, MODELS, balancePoint, capacitorNumbers, eyeSees, throughPrism, type ModelKind, type ModelSpec } from '../shared/diagram/models';
import { layoutDiagram, primBounds } from '../shared/diagram/layout';
import { diagramParams, resolveParamName, setDiagramParam } from '../shared/diagram/params';
import { sanitizeDiagramSpec } from '../shared/diagram/sanitize';
import type { DiagramSpec } from '../shared/diagram/types';
import { asksExactDrawing, changedDrawing, changesExactDrawing } from '../server/ai/exactDrawing';

const model = (kind: ModelKind, more: Partial<ModelSpec> = {}) => sanitizeDiagramSpec({ type: 'model', kind, ...more }) as unknown as ModelSpec;
const near = (a: number, b: number, by = 0.01) => assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`);
const words = (s: ModelSpec, lang: 'el' | 'en' = 'el') => JSON.stringify(layoutDiagram(s as unknown as DiagramSpec, { lang }).prims);

test('what follows from the numbers', () => {
  // A sound eye: sharp from far away to its near point at 25 cm, and no nearer.
  assert.equal(eyeSees(model('eye')).meets, 'on'); assert.equal(eyeSees(model('eye', { a: 25 })).meets, 'on'); assert.equal(eyeSees(model('eye', { a: 15 })).meets, 'behind');
  assert.equal(eyeSees(model('eye', { b: 18 })).meets, 'front'); assert.ok(eyeSees(model('eye', { b: 18 })).glasses < 0); assert.ok(eyeSees(model('eye', { b: 16 })).glasses > 0);
  // Short sight: something near enough is still seen sharply.
  assert.equal(eyeSees(model('eye', { b: 18, a: 25 })).meets, 'on');
  const red = throughPrism(60, 1.7209)!, violet = throughPrism(60, 1.7762)!;
  near(red.r1 + red.r2, 60); near(Math.sin((60 * Math.PI) / 180), 1.7209 * Math.sin((red.r1 * Math.PI) / 180), 1e-9); assert.ok(violet.turned > red.turned);
  assert.deepEqual(balancePoint(model('market')), { P: 20, Q: 60 });
  near(capacitorNumbers(model('capacitor', { a: 20, b: 4 })).E, 5000); near(capacitorNumbers(model('capacitor')).C * 1e12, 22.135);
});

test('every one is drawn over the whole range of its sliders, with nothing broken or outside', () => {
  for (const kind of MODELS) for (const k of KNOBS[kind].of) for (const v of [k.least, k.or, k.most]) for (const lang of ['el', 'en'] as const) {
    const out = layoutDiagram(model(kind, { [k.key]: v }) as unknown as DiagramSpec, { lang });
    assert.ok(!/NaN|undefined|Infinity/.test(JSON.stringify(out)), `${kind} ${k.key}=${v}`);
    for (const p of out.prims) { const b = primBounds(p); assert.ok(b.x1 > -4 && b.y1 > -4 && b.x2 < out.width + 4 && b.y2 < out.height + 4, `${kind} ${k.key}=${v} ${JSON.stringify(p)}`); }
    if (lang === 'en') assert.ok(!/[α-ωΑ-Ω]{3}/.test(JSON.stringify(out.prims)), `${kind}: Greek in an English drawing`);
  }
});

test('numbers outside what can be shown are held at its ends, and an unknown picture is none', () => {
  assert.equal(model('standing', { a: 2.6 }).a, 3); assert.equal(model('standing', { a: 40 }).a, 8);
  assert.equal(sanitizeDiagramSpec({ type: 'model', kind: 'ear' }), null);
});

test('asked for in words', () => {
  for (const [s, want] of [
    ['σχεδίασε το ανθρώπινο μάτι', { kind: 'eye', a: FAR, b: 17 }],
    ['δείξε μου τη δομή του ματιού', { kind: 'eye' }],
    ['ζωγράφισε το μάτι και ονόμασε τα μέρη του', { kind: 'eye' }],
    ['σχεδίασε ένα μάτι με μυωπία', { kind: 'eye', b: 18 }],
    ['σχεδίασε ένα υπερμετρωπικό μάτι με αντικείμενο στα 40 εκατοστά', { kind: 'eye', a: 40, b: 16 }],
    ['σχεδίασε την ανάλυση του λευκού φωτός από πρίσμα', { kind: 'prism' }],
    ['σχεδίασε πώς περνάει το λευκό φως μέσα από γυάλινο πρίσμα με γωνία 55 μοίρες', { kind: 'prism', a: 55 }],
    ['σχεδίασε στάσιμο κύμα με τρεις κοιλίες', { kind: 'standing', a: 3 }],
    ['σχεδίασε στάσιμο κύμα με 5 δεσμούς σε χορδή μήκους 2 μέτρων', { kind: 'standing', a: 4, b: 2 }],
    ['σχεδίασε τις καμπύλες ζήτησης και προσφοράς', { kind: 'market', a: 100, b: 20 }],
    ['σχεδίασε την αύξηση της ζήτησης', { kind: 'market', a: 120, b: 20 }],
    ['σχεδίασε τι γίνεται όταν αυξάνεται η ζήτηση και μειώνεται η προσφορά', { kind: 'market', a: 120, b: 0 }],
    ['σχεδίασε πυκνωτή με τάση 12 βολτ και απόσταση 2 χιλιοστά', { kind: 'capacitor', a: 12, b: 2 }],
    ['σχεδίασε το πεπτικό σύστημα του ανθρώπου με ονόματα', { kind: 'digestive' }],
    ['σχεδίασε την ανθρώπινη καρδιά', { kind: 'circulation' }], ['σχεδίασε την καρδιά', { kind: 'circulation' }], ['σχεδίασε τη μεγάλη και τη μικρή κυκλοφορία', { kind: 'circulation' }],
    ['δείξε μου το αναπνευστικό σύστημα', { kind: 'respiratory' }], ['ζωγράφισε ένα νευρικό κύτταρο', { kind: 'neuron' }],
    ['σχεδίασε ένα ζωικό κύτταρο', { kind: 'animalcell' }], ['σχεδίασε ένα φυτικό κύτταρο με όλα τα οργανίδια', { kind: 'plantcell' }], ['σχεδίασε πώς λειτουργεί ένα ηφαίστειο', { kind: 'volcano' }],
    ['draw the heart and label the chambers', { kind: 'circulation' }], ['draw a labelled plant cell', { kind: 'plantcell' }], ['draw how a volcano works with labels', { kind: 'volcano' }],
    ['ζωγράφισε τα πνευμόνια', { kind: 'respiratory' }], ['σχεδίασε και τους πνεύμονες δίπλα', { kind: 'respiratory' }], ['σχεδίασε το πεπτικό', { kind: 'digestive' }],
    ['σχεδίασε το κύτταρο', { kind: 'animalcell' }], ['σχεδίασε ένα ηφαίστειο που εκρήγνυται', { kind: 'volcano' }], ['draw blood circulation', { kind: 'circulation' }],
    ['draw a short-sighted eye', { kind: 'eye', b: 18 }],
    ['σχεδίασε το ηλιακό σύστημα', { kind: 'solar' }], ['σχεδίασε τους 8 πλανήτες με τη σειρά', { kind: 'solar' }], ['draw the planets around the sun', { kind: 'solar' }], ['σχεδίασε τις τέσσερις εποχές', { kind: 'seasons' }], ['draw why we have seasons', { kind: 'seasons' }],
    ['ζωγράφισε τις φάσεις του φεγγαριού', { kind: 'moonphases' }], ['draw the 8 phases of the moon', { kind: 'moonphases' }], ['σχεδίασε την ηλιακή έκλειψη', { kind: 'suneclipse' }], ['draw an eclipse of the moon', { kind: 'mooneclipse' }], ['σχεδίασε πώς γίνεται η έκλειψη σελήνης', { kind: 'mooneclipse' }],
    ['σχεδίασε τα στρώματα της γης', { kind: 'earthlayers' }], ["draw the earth's layers", { kind: 'earthlayers' }],
    ['draw a standing wave with 4 loops', { kind: 'standing', a: 4 }],
    ['σχεδίασε μια τροφική αλυσίδα με πέντε οργανισμούς', { kind: 'foodchain', a: 5 }], ['draw a food chain', { kind: 'foodchain', a: 4 }],
    ['σχεδίασε πυραμίδα ενέργειας με 20.000 kJ', { kind: 'energypyramid', a: 4, b: 20000 }], ['draw an energy pyramid with 5 levels', { kind: 'energypyramid', a: 5 }], ['σχεδίασε την τροφική πυραμίδα', { kind: 'energypyramid' }],
    ['draw a parallel-plate capacitor with 12 V', { kind: 'capacitor', a: 12 }],
  ] as const) { const spec = asksExactDrawing(s) as unknown as Record<string, unknown>; for (const [k, v] of Object.entries({ type: 'model', ...want })) assert.equal(spec?.[k], v, `${s}: ${JSON.stringify(spec)}`); }
});

test('what asks for something else is not one of them', () => {
  for (const s of ['σχεδίασε ένα πρίσμα', 'σχεδίασε την καμπύλη ζήτησης', 'σχεδίασε την εκφόρτιση πυκνωτή', 'σχεδίασε κύκλωμα με πυκνωτή και αντίσταση', 'σχεδίασε το μάτι ενός εντόμου', 'σχεδίασε στάσιμο κύμα με 12 κοιλίες', 'draw a capacitor circuit',
    'σχεδίασε ένα κύτταρο μπαταρίας', 'σχεδίασε μια τροφική αλυσίδα στη θάλασσα', 'σχεδίασε τροφική αλυσίδα με 8 οργανισμούς', 'draw a food pyramid', 'σχεδίασε τη διατροφική πυραμίδα', 'σχεδίασε πεπτικό έλκος', 'σχεδίασε μια έκλειψη', 'σχεδίασε τις φάσεις της μίτωσης', 'draw the phases of mitosis', 'σχεδίασε τα στρώματα της ατμόσφαιρας', 'σχεδίασε έναν πλανήτη', 'draw the sun', 'σχεδίασε τη δύναμη ανάμεσα στη γη και τη σελήνη', 'σχεδίασε τη διαίρεση του κυττάρου', 'draw the lungs and the heart', 'σχεδίασε μια καρδιά', 'draw a heart', 'σχεδίασε το πεπτικό σύστημα της αγελάδας', 'σχεδίασε ένα φυτικό και ένα ζωικό κύτταρο', 'σχεδίασε ένα βακτηριακό κύτταρο', 'σχεδίασε το νευρικό σύστημα', 'draw a fuel cell', 'draw the circulation of money',
    // The laboratory has an experiment of each.
    'δείξε το στάσιμο κύμα', 'δείξε τη ζήτηση και την προσφορά', 'γράψε ζήτηση και προσφορά']) assert.notEqual((asksExactDrawing(s) as { type?: string } | null)?.type, 'model', s);
});

test('one on the slide is changed in words and with its sliders', () => {
  const change = (kind: ModelKind, s: string) => { const old = model(kind) as never; assert.ok(changesExactDrawing(old, s), s); return changedDrawing(old, s) as unknown as ModelSpec; };
  assert.equal(change('eye', 'βάλε το αντικείμενο στα 30 εκατοστά').a, 30); assert.equal(change('eye', 'κάνε το μυωπικό').b, 18);
  assert.equal(change('prism', 'κάνε τη γωνία 70').a, 70); assert.equal(change('standing', 'κάνε 5 κοιλίες').a, 5);
  assert.deepEqual([change('market', 'αύξησε τη ζήτηση').a, change('market', 'μείωσε την προσφορά').b], [120, 0]);
  // «Απόσταση» holds the letters of «τάση».
  assert.deepEqual([change('capacitor', 'βάλε απόσταση 8 χιλιοστά').a, change('capacitor', 'βάλε απόσταση 8 χιλιοστά').b], [20, 8]);
  for (const [kind, s] of [['eye', 'κάνε το κόκκινο'], ['market', 'αύξησε το μέγεθος'], ['capacitor', 'κάνε το μεγαλύτερο']] as const) assert.ok(!changesExactDrawing(model(kind) as never, s), s);
  const eye = model('eye') as unknown as DiagramSpec;
  assert.equal(resolveParamName(eye, 'απόσταση'), 'a'); assert.equal(diagramParams(eye).length, 2);
  assert.match(words(setDiagramParam(eye, 'a', 25) as unknown as ModelSpec), /βλέπει καθαρά/);
  assert.match(words(model('eye', { b: 18.5 })), /Μυωπία[^"]*αποκλίνοντα/);
  assert.match(words(model('market', { a: 120 })), /η τιμή ανεβαίνει, η ποσότητα αυξάνεται/);
});

test('a body on an inclined plane: its numbers, what is said of it, its hidden names', () => {
  const free = slopeNumbers({ a: 30, b: 2, c: 0 });
  near(free.along, 10); near(free.into, 17.3205); near(free.a, 5); assert.equal(free.T, 0);
  // Friction that holds is only as large as it has to be.
  const held = slopeNumbers({ a: 30, b: 2, c: 0.7 });
  assert.equal(held.slides, false); near(held.T, 10); near(held.most, 12.1244); assert.equal(held.a, 0);
  const rubbed = slopeNumbers({ a: 30, b: 2, c: 0.2 });
  near(rubbed.T, 3.4641); near(rubbed.a, 3.2679);
  for (const [s, want] of [
    ['σχεδίασε σώμα σε κεκλιμένο επίπεδο', { a: 30, b: 2, c: 0 }], ['σχεδίασε ένα κιβώτιο 5 κιλών σε κεκλιμένο επίπεδο 37 μοιρών με συντελεστή τριβής 0,2', { a: 37, b: 5, c: 0.2 }],
    ['σχεδίασε κεκλιμένο επίπεδο με τριβή και ανάλυσε το βάρος σε συνιστώσες', { c: 0.2 }], ['ζωγράφισε τις δυνάμεις σε σώμα πάνω σε λείο κεκλιμένο επίπεδο', { c: 0 }],
    ['draw a 3 kg block on a 25 degree incline with friction', { a: 25, b: 3, c: 0.2 }], ['draw a box on a frictionless ramp at 40 degrees', { a: 40, c: 0 }],
  ] as const) { const spec = asksExactDrawing(s) as unknown as Record<string, unknown>; for (const [k, v] of Object.entries({ type: 'model', kind: 'slope', ...want })) assert.equal(spec?.[k], v, `${s}: ${JSON.stringify(spec)}`); }
  // More than this drawing has, or the experiment.
  for (const s of ['σχεδίασε κεκλιμένο επίπεδο με ελατήριο', 'σχεδίασε δύο σώματα σε κεκλιμένο επίπεδο', 'draw a block pulled up an inclined plane by a rope', 'δείξε το κεκλιμένο επίπεδο', 'draw a ramp for wheelchairs']) assert.equal(asksExactDrawing(s), null, s);
  const change = (more: Partial<ModelSpec>, s: string) => { const old = model('slope', more) as never; assert.ok(changesExactDrawing(old, s), s); return changedDrawing(old, s) as unknown as ModelSpec; };
  assert.deepEqual([change({}, 'πρόσθεσε τριβή').c, change({}, 'βάλε τριβή 0,4').c, change({ c: 0.3 }, 'βγάλε την τριβή').c, change({ c: 0.3 }, 'make it smooth').c, change({}, 'κάνε τη γωνία 45').a, change({}, 'άλλαξε τη μάζα σε 5 κιλά').b], [0.2, 0.4, 0, 0, 45, 5]);
  assert.equal(changesExactDrawing(model('slope') as never, 'πρόσθεσε μια δύναμη F'), false);
  // The forces are its names; hidden, the lines of numbers go too.
  const spec = model('slope', { c: 0.2 }) as unknown as DiagramSpec, layout = layoutDiagram(spec, { lang: 'el' });
  assert.deepEqual(partsOf(spec, layout).map((p) => p.name).filter((n) => n !== 'α').sort(), ['B', 'B_x', 'B_y', 'N', 'T']);
  const hidden = changeNames({ spec, layout }, 'hide');
  assert.ok(hidden.ok && hidden.names);
  const words = shownPrims({ spec, layout, names: hidden.ok ? hidden.names : undefined }).flatMap((p) => (p.t === 'label' ? [p.text] : []));
  assert.ok(!words.some((w) => /B|N|T/.test(w)), String(words)); assert.ok(words.some((w) => w.includes('30^')));
});

test('on an inclined plane no two labels meet, at any angle, mass and friction', () => {
  for (const lang of ['el', 'en'] as const) for (let a = 5; a <= 60; a += 1) for (const c of [0, 0.05, 0.2, 0.5, 1]) for (const b of [0.5, 20]) {
    const labels = layoutDiagram(model('slope', { a, b, c }) as unknown as DiagramSpec, { lang }).prims.filter((p) => p.t === 'label').map((p) => ({ p, box: primBounds(p) }));
    labels.forEach(({ p, box }, i) => labels.slice(i + 1).forEach((o) => assert.ok(box.x2 <= o.box.x1 - 8 || o.box.x2 <= box.x1 - 8 || box.y2 <= o.box.y1 + 3 || o.box.y2 <= box.y1 + 3, `${lang} φ=${a} μ=${c} m=${b}: ${(p as { text: string }).text} on ${(o.p as { text: string }).text}`)));
  }
});

test('the sky: planets in order from the sun, and the lit side of the moon is the right one', () => {
  assert.equal(PLANETS.length, 8);
  for (const [i, p] of PLANETS.entries()) if (i) assert.ok(p[2] > PLANETS[i - 1][2] && p[3] - p[4] > PLANETS[i - 1][3] + PLANETS[i - 1][4], p[1]);
  // Its lit area grows from nothing to a full disc and back; waxing, it is on the right.
  const lit = (turn: number) => {
    const p = litMoon(0, 0, 10, turn)[1] as { pts: Array<[number, number]> } | undefined;
    if (!p) return { share: 0, x: 0 };
    let a = 0, x = 0;
    p.pts.forEach(([x1, y1], i) => { const [x2, y2] = p.pts[(i + 1) % p.pts.length], c = x1 * y2 - x2 * y1; a += c / 2; x += ((x1 + x2) * c) / 6; });
    return { share: Math.abs(a) / (Math.PI * 100), x: x / a };
  };
  for (const [turn, share] of [[0, 0], [45, 0.146], [90, 0.5], [135, 0.854], [180, 1], [225, 0.854], [270, 0.5], [315, 0.146]]) assert.ok(Math.abs(lit(turn).share - share) < 0.01, `${turn}: ${lit(turn).share}`);
  assert.ok(lit(45).x > 5 && lit(135).x > 0.5 && lit(225).x < -0.5 && lit(315).x < -5);
});
