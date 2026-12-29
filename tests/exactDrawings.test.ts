import assert from 'node:assert/strict';
import test from 'node:test';
import { ATOMS, chainFormula, chainIsPossible, exactTitle, inPi, ionShells, moleculeName, plainTitle, sanitizeExact, shellsOf, SMALL_FORMULAS, trigValue, vectorNumbers, type ExactSpec, type VectorsSpec } from '../shared/diagram/exact';
import { layoutDiagram, primBounds } from '../shared/diagram/layout';
import { diagramParams, resolveParamName, setDiagramParam } from '../shared/diagram/params';
import { DIAGRAM_PRESETS } from '../shared/diagram/presets';
import { sanitizeDiagramSpec } from '../shared/diagram/sanitize';
import type { DiagramPrim } from '../shared/diagram/types';
import { drawDiagram } from '../server/ai/diagramEngine';
import { asksExactDrawing, changesExactDrawing, chainFrom, changedDrawing, exactDrawing } from '../server/ai/exactDrawing';
import { completeFormula, drawnNotOpened, instantAction } from '../server/ai/voiceCommandEngine';
import { setJsonAIForTests } from '../server/ai/providerRunner';

const labels = (prims: DiagramPrim[]) => prims.flatMap((p) => (p.t === 'label' ? [p] : []));
const texts = (spec: ExactSpec, lang: 'el' | 'en' = 'el') => labels(layoutDiagram(spec, { lang }).prims).map((l) => l.text);

test('the shells of the atoms: every electron, and the two exceptions of the fourth period', () => {
  ATOMS.forEach(([symbol, , , mass], i) => {
    assert.equal(shellsOf(i + 1).reduce((a, b) => a + b, 0), i + 1, symbol);
    assert.ok(mass >= i + 1, symbol);
  });
  const shells: Record<number, number[]> = { 1: [1], 2: [2], 11: [2, 8, 1], 17: [2, 8, 7], 20: [2, 8, 8, 2], 21: [2, 8, 9, 2], 24: [2, 8, 13, 1], 26: [2, 8, 14, 2], 29: [2, 8, 18, 1], 30: [2, 8, 18, 2], 35: [2, 8, 18, 7], 36: [2, 8, 18, 8] };
  for (const [z, s] of Object.entries(shells)) assert.deepEqual(shellsOf(Number(z)), s, z);
  assert.deepEqual(ionShells(11, 1), [2, 8]);
  assert.deepEqual(ionShells(17, -1), [2, 8, 8]);
  assert.deepEqual(ionShells(20, 2), [2, 8, 8]);
  assert.deepEqual(ionShells(30, 2), [2, 8, 18]);
  assert.deepEqual(ionShells(1, 1), []);
});

test('the atom draws as many electrons as it has, and its slider makes another element', () => {
  const na: ExactSpec = { type: 'atom', atoms: [{ z: 11 }] };
  const dots = (s: ExactSpec) => layoutDiagram(s, { lang: 'el' }).prims.filter((p) => p.t === 'dot').length;
  assert.equal(dots(na), 11);
  assert.equal(dots({ type: 'atom', atoms: [{ z: 11, charge: 1 }] }), 10);
  assert.ok(texts(na).some((t) => t.startsWith('Νάτριο')) && texts(na, 'en').some((t) => t.startsWith('Sodium')));
  assert.deepEqual(diagramParams(na).map((p) => [p.name, p.min, p.max]), [['z', 1, 36]]);
  const cl = setDiagramParam({ ...na, title: 'Νάτριο' }, 'z', 17)!;
  assert.equal(dots(cl as ExactSpec), 17);
  assert.ok(texts(cl as ExactSpec).some((t) => t.startsWith('Χλώριο')) && !texts(cl as ExactSpec).some((t) => t.includes('Νάτριο')), 'the old name does not stay');
  assert.equal(resolveParamName(na, 'ατομικός αριθμός'), 'z');
});

const NAMES: Array<[string, string, string]> = [
  ['μεθάνιο', 'CH4', 'Μεθάνιο'], ['αιθένιο', 'C2H4', 'Αιθένιο'], ['αιθυλένιο', 'C2H4', 'Αιθένιο'], ['ακετυλένιο', 'C2H2', 'Αιθίνιο'],
  ['2-μεθυλοβουτάνιο', 'C5H12', '2-Μεθυλοβουτάνιο'], ['μεθυλοπροπάνιο', 'C4H10', '2-Μεθυλοπροπάνιο'], ['1,3-βουταδιένιο', 'C4H6', '1,3-Βουταδιένιο'], ['βουτα-1,3-διένιο', 'C4H6', '1,3-Βουταδιένιο'],
  ['2-προπανόλη', 'C3H8O', '2-Προπανόλη'], ['προπαν-2-όλη', 'C3H8O', '2-Προπανόλη'], ['2-μεθυλο-2-προπανόλη', 'C4H10O', '2-Μεθυλο-2-προπανόλη'], ['αιθανόλη', 'C2H6O', 'Αιθανόλη'],
  ['προπανάλη', 'C3H6O', 'Προπανάλη'], ['βουτανόνη', 'C4H8O', '2-Βουτανόνη'], ['ακετόνη', 'C3H6O', '2-Προπανόνη'], ['οξικό οξύ', 'C2H4O2', 'Αιθανικό οξύ'], ['μεθανικό οξύ', 'CH2O2', 'Μεθανικό οξύ'],
  ['χλωροφόρμιο', 'CHCl3', 'Τριχλωρομεθάνιο'], ['1,2-διχλωροαιθάνιο', 'C2H4Cl2', '1,2-Διχλωροαιθάνιο'], ['3-αιθυλοπεντάνιο', 'C7H16', '3-Αιθυλοπεντάνιο'], ['2-εξένιο', 'C6H12', '2-Εξένιο'], ['οκτάνιο', 'C8H18', 'Οκτάνιο'],
];
test('a molecule from its name: the right atoms, and the name it is written under', () => {
  for (const [said, formula, name] of NAMES) {
    const spec = exactDrawing(`το ${said}`);
    assert.ok(spec?.type === 'molecule' && spec.chain, said);
    assert.equal(chainFormula(spec.chain!).replace(/[_{}]/g, ''), formula, said);
    assert.equal(moleculeName(spec.chain!, 'el'), name, said);
    // Its own name gives the same molecule again, in both languages.
    for (const lang of ['el', 'en'] as const) assert.deepEqual(exactDrawing(moleculeName(spec.chain!, lang)), spec, `${said} ${lang}`);
    assert.ok(layoutDiagram(spec, { lang: 'el' }).prims.length > 3);
  }
  for (const wrong of ['5-αιθυλομεθάνιο', '2-αιθανόνη', '4-προπανόλη', '2,2-διμεθυλο-3-αιθίνιο', '1-βουτανόνη', '2,2,2-τριμεθυλοπροπάνιο']) assert.equal(exactDrawing(`σχεδίασε το ${wrong}`), null, wrong);
});

test('with all its atoms a molecule has every hydrogen, and four bonds at every carbon', () => {
  for (const [said, formula] of NAMES) {
    const spec = exactDrawing(`το ${said} με όλα τα άτομα`);
    assert.ok(spec?.type === 'molecule' && spec.full, said);
    const drawn = labels(layoutDiagram(spec, { lang: 'el' }).prims).map((l) => /^\$\\mathrm\{(.+)\}\$$/.exec(l.text)?.[1] ?? '');
    const count = (s: string) => drawn.filter((t) => t === s).length;
    const wanted = (s: string) => { const m = new RegExp(`${s}(?![a-z])(\\d*)`).exec(formula); return m ? Number(m[1] || 1) : 0; };
    // The side chains stay CH3 and CH2.
    const side = drawn.filter((t) => /^CH_\d$/.test(t));
    assert.equal(count('C') + side.length, wanted('C'), said);
    assert.equal(count('H') + side.reduce((n, t) => n + Number(t.slice(-1)), 0), wanted('H'), said);
  }
  assert.equal(chainIsPossible({ n: 2, bonds: [3], groups: [{ at: 1, group: 'methyl' }, { at: 1, group: 'OH' }] }), false);
});

test('small molecules: the pairs of electrons complete eight around every atom but hydrogen', () => {
  for (const small of SMALL_FORMULAS) {
    const prims = layoutDiagram({ type: 'molecule', small }, { lang: 'el' }).prims;
    const lone = prims.filter((p) => p.t === 'dot').length, bonds = prims.filter((p) => p.t === 'line').length;
    const atoms = [...small.matchAll(/([A-Z][a-z]?)(\d?)/g)].flatMap((m) => Array<string>(Number(m[2] || 1)).fill(m[1]));
    const outer: Record<string, number> = { H: 1, C: 4, N: 5, O: 6, F: 7, Cl: 7 };
    assert.equal(lone + 2 * bonds, atoms.reduce((n, a) => n + outer[a], 0), `${small}: all the outer electrons`);
    assert.equal(lone + 4 * bonds, atoms.reduce((n, a) => n + (a === 'H' ? 2 : 8), 0), `${small}: full shells`);
  }
});

test('two vectors and their sum, worked out and to scale', () => {
  const v = (a: number, b: number, angle: number): VectorsSpec => ({ type: 'vectors', mode: 'sum', of: 'force', a, b, angle });
  assert.equal(vectorNumbers(v(3, 4, 90)).size, 5);
  assert.ok(Math.abs(vectorNumbers(v(3, 4, 90)).angle - 53.13) < 0.01);
  assert.equal(vectorNumbers(v(5, 5, 180)).size, 0);
  assert.ok(Math.abs(vectorNumbers(v(10, 10, 120)).size - 10) < 1e-9);
  assert.ok(texts(v(3, 4, 90)).includes('$F_{ολ} = 5\\,\\mathrm{N}$') && texts(v(3, 4, 90), 'en').includes('$F_{net} = 5\\,\\mathrm{N}$'));
  assert.ok(texts(v(5, 8, 60)).includes('$F_{ολ} \\approx 11{,}36\\,\\mathrm{N}$'), 'rounded, and it says so');
  const arrows = layoutDiagram(v(6, 8, 90), { lang: 'el' }).prims.flatMap((p) => (p.t === 'line' && p.arrow ? [Math.hypot(p.x2 - p.x1, p.y2 - p.y1)] : []));
  assert.ok(Math.abs(arrows[0] / arrows[2] - 0.6) < 1e-3 && Math.abs(arrows[1] / arrows[2] - 0.8) < 1e-3);
  assert.deepEqual(diagramParams(v(3, 4, 60)).map((p) => p.name), ['a', 'b', 'angle']);
  assert.equal(resolveParamName(v(3, 4, 60), 'γωνία'), 'angle');
  assert.equal(resolveParamName(v(3, 4, 60), 'F2'), 'b');
});

test('no words of a vector drawing lie on its arrows, at any angle', () => {
  for (const mode of ['sum', 'parts'] as const) for (const of of ['force', 'vector', 'velocity'] as const) for (const [a, b] of [[3, 4], [5, 8], [10, 4]]) for (let angle = 0; angle <= (mode === 'parts' ? 90 : 180); angle += 15) {
    const prims = layoutDiagram({ type: 'vectors', mode, of, a, b, angle }, { lang: 'en' }).prims;
    for (const l of labels(prims)) {
      // The letter of the angle stands between two arrows and may touch one that is very near.
      if (l.text === '$φ$' || l.text === '$x$' || l.text === '$y$') continue;
      const box = primBounds(l);
      for (const p of prims) {
        if (p.t !== 'line' || !p.arrow || (p.w ?? 0) < 3) continue;
        for (let i = 0; i <= 40; i++) {
          const [x, y] = [p.x1 + ((p.x2 - p.x1) * i) / 40, p.y1 + ((p.y2 - p.y1) * i) / 40];
          assert.ok(!(x > box.x1 + 4 && x < box.x2 - 4 && y > box.y1 + 4 && y < box.y2 - 4), `${mode} ${of} ${a},${b} ${angle}°: ${l.text}`);
        }
      }
    }
  }
});

test('the trigonometric circle: the exact values where school knows them', () => {
  assert.equal(trigValue('sin', 150, 'el'), '= \\frac{1}{2}');
  assert.equal(trigValue('cos', 150, 'el'), '= -\\frac{\\sqrt{3}}{2}');
  assert.equal(trigValue('tan', 135, 'el'), '= -1');
  assert.equal(trigValue('tan', 270, 'el'), '\\text{δεν ορίζεται}');
  assert.equal(trigValue('sin', 20, 'el'), '\\approx 0{,}34');
  for (let a = 0; a <= 360; a += 15) for (const of of ['sin', 'cos', 'tan'] as const) {
    const said = trigValue(of, a, 'en');
    if (said.startsWith('\\text')) { assert.ok(of === 'tan' && a % 180 === 90); continue; }
    const value = Number(new Function(`return ${said.replace(/^(?:=|\\approx) /, '').replace(/\\sqrt\{(\d)\}/g, 'Math.sqrt($1)').replace(/\\frac\{([^{}]+)\}\{(\d)\}/g, '(($1)/$2)')}`)());
    assert.ok(Math.abs(value - Math[of]((a * Math.PI) / 180)) < 0.006, `${of} ${a}: ${said}`);
  }
  assert.equal(inPi(150), '\\frac{5π}{6}');
  assert.equal(inPi(180), 'π');
  assert.equal(inPi(17), null);
});

const DRAWN: Array<[string, Partial<Record<string, unknown>>]> = [
  ['Λούμινα, σχεδίασε το άτομο του νατρίου', { type: 'atom', atoms: [{ z: 11 }] }],
  ['δείξε μου την ηλεκτρονιακή κατανομή του χλωρίου', { type: 'atom', atoms: [{ z: 17 }] }],
  ['σχεδίασε το άτομο με ατομικό αριθμό 20', { type: 'atom', atoms: [{ z: 20 }] }],
  ['σχεδίασε τα ιόντα νατρίου και χλωρίου', { type: 'atom', atoms: [{ z: 11, charge: 1 }, { z: 17, charge: -1 }] }],
  ['draw the electron shells of iron', { type: 'atom', atoms: [{ z: 26 }] }],
  ['draw a chloride ion', { type: 'atom', atoms: [{ z: 17, charge: -1 }] }],
  ['draw a water molecule', { type: 'molecule', small: 'H2O' }],
  ['σχεδίασε το μόριο της αμμωνίας', { type: 'molecule', small: 'NH3' }],
  ['γράψε τον συντακτικό τύπο της 2-προπανόλης', { type: 'molecule' }],
  ['σχεδίασε το δύο μεθυλο βουτάνιο', { type: 'molecule' }],
  ['σχεδίασε τη συνισταμένη δύο κάθετων δυνάμεων τρία και τέσσερα νιούτον', { type: 'vectors', mode: 'sum', of: 'force', a: 3, b: 4, angle: 90 }],
  ['draw the resultant of a 6 newton and an 8 newton force at right angles', { type: 'vectors', a: 6, b: 8, angle: 90 }],
  ['πρόσθεσε δύο διανύσματα με μέτρα 5 και 8 και γωνία 60 μοίρες', { type: 'vectors', of: 'vector', a: 5, b: 8, angle: 60 }],
  ['ανάλυσε μια δύναμη 10 νιούτον σε συνιστώσες με γωνία 30 μοίρες', { type: 'vectors', mode: 'parts', a: 10, angle: 30 }],
  ['σχεδίασε την ανάλυση μιας δύναμης σε δύο κάθετες συνιστώσες', { type: 'vectors', mode: 'parts', angle: 30 }],
  ['σχεδίασε τη συνισταμένη δύο δυνάμεων F1=3N και F2=4N με γωνία 90 μοίρες', { type: 'vectors', mode: 'sum', a: 3, b: 4, angle: 90 }],
  ['βρες τη συνισταμένη δύο κάθετων δυνάμεων 3 και 4 νιούτον', { type: 'vectors', a: 3, b: 4, angle: 90 }],
  ['draw two forces of 5 N and 7 N at 60 degrees and their resultant', { type: 'vectors', a: 5, b: 7, angle: 60 }],
  ['δείξε τον κανόνα του παραλληλογράμμου', { type: 'vectors', mode: 'sum' }],
  ['δείξε την ηλεκτρονιακή δομή κατά Lewis του νερού', { type: 'molecule', small: 'H2O' }],
  ['draw ethene showing all the bonds', { type: 'molecule', full: true }],
  ['σχεδίασε το προπένιο με όλους τους δεσμούς', { type: 'molecule', full: true }],
  ['σχεδίασε τον τριγωνομετρικό κύκλο με γωνία 150 μοίρες', { type: 'unitcircle', angle: 150 }],
  ['draw the unit circle at 5π/6', { type: 'unitcircle', angle: 150 }],
];
const OTHER = ['άνοιξε το πείραμα με το άτομο', 'σχεδίασε έναν άνθρωπο που πίνει νερό', 'δείξε μου τον κύκλο της ζωής του βατράχου', 'σχεδίασε ένα ποτήρι νερό', 'σχεδίασε το άτομο του ουρανίου', 'γράψε σημειώσεις για το άτομο του νατρίου', 'γράψε για το μεθάνιο', 'γράψε νερό', 'write water',
  'σχεδίασε τις δυνάμεις σε ένα κιβώτιο', 'draw the forces on a box', 'δείξε πώς καίγεται το μεθάνιο', 'σχεδίασε την καύση του προπανίου', 'draw a circle with radius 3', 'σχεδίασε ένα εξάγωνο με μέσα ένα αστέρι', 'draw a hexagon with a star inside', 'σχεδίασε τη συνισταμένη τριών δυνάμεων 3, 4 και 5 νιούτον',
  'άνοιξε τον τριγωνομετρικό κύκλο', 'τι είναι το άτομο του νατρίου', 'σχεδίασε το διάγραμμα δυνάμεων', 'show the forces and their sum on the ball', 'σχεδίασε το ημίτονο', 'δείξε το οξυγόνο', 'βρες τη συνισταμένη', 'σχεδίασε ένα παραλληλόγραμμο με μέσα ένα δέντρο', 'draw a parallelogram with a tree inside', 'draw the components of a computer'];

test('said out loud, these are drawn at once; a word that asks for something else leaves them to the AI', () => {
  const room = { pages: [{ id: 'p', elements: [] }], currentPageId: 'p', artifacts: [], students: [] } as never;
  for (const [said, spec] of DRAWN) {
    const got = asksExactDrawing(said) as Record<string, unknown> | null;
    assert.ok(got, said);
    for (const [k, v] of Object.entries(spec)) assert.deepEqual(got![k], v, `${said}: ${k}`);
    assert.equal(instantAction(said.replace(/^Λούμινα, /, ''), room).action?.kind, 'draw_diagram', said);
  }
  for (const said of OTHER) assert.equal(asksExactDrawing(said), null, said);
});

test('the diagram maker draws them without the AI, and changes them in words', async () => {
  let asked = 0;
  setJsonAIForTests(async () => { asked++; return null; });
  try {
    const made = await drawDiagram({ request: 'το άτομο του νατρίου' });
    assert.equal(made.spec?.type, 'atom');
    assert.ok(made.layout && made.layout.width > 100);
    assert.equal(made.spec?.title, 'Νάτριο ₁₁Na', 'the message reads it in plain letters');
    const next = await drawDiagram({ request: 'κάνε το χλώριο', previous: made.spec });
    assert.deepEqual((next.spec as { atoms?: unknown }).atoms, [{ z: 17 }]);
    const no = await drawDiagram({ request: 'βάλε του και ένα καπέλο', previous: made.spec });
    assert.ok(!no.spec && no.reply);
    assert.equal(asked, 0);
  } finally { setJsonAIForTests(null); }
  const atom: ExactSpec = { type: 'atom', atoms: [{ z: 11 }] };
  assert.deepEqual(changedDrawing(atom, 'κάνε το ιόν'), { type: 'atom', atoms: [{ z: 11, charge: 1 }] });
  assert.equal(changedDrawing(atom, 'color the electrons green'), null);
  const c = chainFrom('βουτανιο')!.chain;
  assert.deepEqual(changedDrawing({ type: 'molecule', chain: c }, 'δείξε όλα τα άτομα'), { type: 'molecule', chain: c, full: true });
  assert.deepEqual(changedDrawing({ type: 'unitcircle', angle: 60 }, 'κάνε τη γωνία 210 μοίρες'), { type: 'unitcircle', angle: 210 });
});

test('what comes from outside is held to what can be drawn; the examples of the window all can', () => {
  assert.equal(sanitizeDiagramSpec({ type: 'atom', atoms: [{ z: 0 }] }), null);
  assert.equal(sanitizeDiagramSpec({ type: 'atom', atoms: 'x' }), null);
  assert.equal(sanitizeDiagramSpec({ type: 'molecule', small: 'constructor' }), null);
  assert.equal(sanitizeDiagramSpec({ type: 'molecule', chain: { n: 3, bonds: [2, 3], groups: [] } }), null);
  assert.deepEqual(sanitizeExact({ type: 'vectors', a: 1e9, b: 'x', angle: -5 }), { type: 'vectors', mode: 'sum', a: 1000, b: 4, angle: 0, of: 'vector' });
  for (const p of DIAGRAM_PRESETS) for (const lang of ['el', 'en'] as const) assert.ok(sanitizeDiagramSpec(p.spec(lang)), p.id);
  assert.equal(plainTitle({ type: 'atom', atoms: [{ z: 20, charge: 2 }, { z: 17, charge: -1 }] }, 'el'), 'Ιόν Ca²⁺, Ιόν Cl⁻');
  assert.equal(exactTitle({ type: 'molecule', small: 'CO2' }, 'el'), 'Διοξείδιο του άνθρακα');
});

test('"draw a man pulling a suitcase" is a picture of him also when a diagram was planned; the forces on him stay a diagram', () => {
  const plan = [{ kind: 'draw_diagram' as const, text: 'suitcase' }];
  const said = 'draw a man pulling a suitcase with friction';
  assert.deepEqual(drawnNotOpened(plan, said), [{ kind: 'visualise', text: said }]);
  assert.deepEqual(drawnNotOpened(plan, 'draw the forces on a man in a lift'), plan);
});

test('with an exact drawing on the slide, a few words change it at once; other words do not touch it', async () => {
  const on = (spec: ExactSpec) => ({ pages: [{ id: 'p', elements: [{ id: 'd', kind: 'diagram', x: 0, y: 0, width: 9, height: 9, spec, layout: layoutDiagram(spec, { lang: 'el' }) }] }], currentPageId: 'p', artifacts: [], students: [], language: 'el' }) as never;
  const ca: ExactSpec = { type: 'atom', atoms: [{ z: 20 }] };
  const sum: ExactSpec = { type: 'vectors', mode: 'sum', of: 'force', a: 6, b: 8, angle: 90 };
  for (const [spec, said, after] of [
    [ca, 'κάνε το χλώριο', { type: 'atom', atoms: [{ z: 17 }] }], [ca, 'άλλαξέ το σε νάτριο', { type: 'atom', atoms: [{ z: 11 }] }], [ca, 'κάνε το ιόν', { type: 'atom', atoms: [{ z: 20, charge: 2 }] }],
    [ca, 'change it to iron', { type: 'atom', atoms: [{ z: 26 }] }], [sum, 'κάνε τη γωνία 120 μοίρες', { ...sum, angle: 120 }], [{ type: 'unitcircle', angle: 210 }, 'make the angle 45 degrees', { type: 'unitcircle', angle: 45 }],
  ] as Array<[ExactSpec, string, unknown]>) {
    const room = on(spec);
    const { action } = instantAction(said, room);
    assert.deepEqual([action?.kind, action?.elementId], ['draw_diagram', 'd'], said);
    const done = await completeFormula(action!, undefined, { room });
    const { title: _title, ...rest } = done.diagram!.spec as { title?: string };
    assert.deepEqual(rest, after, said);
  }
  for (const said of ['κάνε το κόκκινο', 'κάνε το μεγαλύτερο', 'σβήσε το χλώριο', 'γράψε χλώριο', 'κάνε ένα κουίζ για το χλώριο', 'σχεδίασε το άτομο του χλωρίου', 'show the periodic table', 'make a table']) {
    assert.equal(changesExactDrawing(ca, said), false, said);
    assert.notEqual(instantAction(said, on(ca)).action?.elementId, 'd', said);
  }
});

test('someone doing something is drawn as a picture whichever way the request came, never answered with an experiment', async () => {
  const room = { pages: [{ id: 'p', elements: [] }], currentPageId: 'p', artifacts: [], students: [], language: 'en' } as never;
  let prompts = '';
  setJsonAIForTests(async (r) => { prompts += r.userPrompt; return { raw: { title: 'Suitcase', panels: [{ title: '', caption: '', parts: [{ kind: 'person', x: 30, y: 40, w: 0, h: 0, text: 'Man', color: 'usual' }, { kind: 'box', x: 60, y: 46, w: 0, h: 0, text: 'Suitcase', color: 'usual' }] }], reply: '' }, providerUsed: 'anthropic' } as never; });
  try {
    const { action } = instantAction('draw a man pulling a suitcase with friction', room);
    const done = await completeFormula(action!, undefined, { room });
    assert.equal(done.diagram?.spec.type, 'scene');
    assert.match(prompts, /Show: a man pulling a suitcase with friction/);
  } finally { setJsonAIForTests(null); }
});
