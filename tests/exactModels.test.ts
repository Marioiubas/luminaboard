import assert from 'node:assert/strict';
import test from 'node:test';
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
    ['draw a standing wave with 4 loops', { kind: 'standing', a: 4 }],
    ['draw a parallel-plate capacitor with 12 V', { kind: 'capacitor', a: 12 }],
  ] as const) { const spec = asksExactDrawing(s) as unknown as Record<string, unknown>; for (const [k, v] of Object.entries({ type: 'model', ...want })) assert.equal(spec?.[k], v, `${s}: ${JSON.stringify(spec)}`); }
});

test('what asks for something else is not one of them', () => {
  for (const s of ['σχεδίασε ένα πρίσμα', 'σχεδίασε την καμπύλη ζήτησης', 'σχεδίασε την εκφόρτιση πυκνωτή', 'σχεδίασε κύκλωμα με πυκνωτή και αντίσταση', 'σχεδίασε το μάτι ενός εντόμου', 'σχεδίασε στάσιμο κύμα με 12 κοιλίες', 'draw a capacitor circuit',
    'σχεδίασε ένα κύτταρο μπαταρίας', 'σχεδίασε πεπτικό έλκος', 'σχεδίασε τη διαίρεση του κυττάρου', 'draw the lungs and the heart', 'σχεδίασε μια καρδιά', 'draw a heart', 'σχεδίασε το πεπτικό σύστημα της αγελάδας', 'σχεδίασε ένα φυτικό και ένα ζωικό κύτταρο', 'σχεδίασε ένα βακτηριακό κύτταρο', 'σχεδίασε το νευρικό σύστημα', 'draw a fuel cell', 'draw the circulation of money',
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
