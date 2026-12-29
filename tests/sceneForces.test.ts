import test from 'node:test';
import assert from 'node:assert/strict';
import { layoutScene, sanitizeScene, type ScenePart } from '../shared/diagram/scene';
import { rightForces } from '../shared/diagram/sceneForces';
import { layoutDiagram, primBounds } from '../shared/diagram/layout';
import { sanitizeDiagramSpec } from '../shared/diagram/sanitize';
import { drawnNotOpened } from '../server/ai/voiceCommandEngine';

/** The pictures the live AI drew on 29 December, and what the physics says about them. */
const arrow = (x: number, y: number, x2: number, y2: number, text = '') => ({ kind: 'arrow', x, y, x2, y2, text });
const put = (request: string, caption: string, parts: unknown[]): ScenePart[] => rightForces(sanitizeScene({ panels: [{ caption, parts }] })!, request).panels[0].parts;
const at = (parts: ScenePart[], name: string) => parts.find((p) => p.text === name)!;
const seesaw = (name: string) => [
  { kind: 'box', x: 50, y: 41, w: 80, h: 4 }, { kind: 'person', x: 22, y: 31, text: 'A' }, { kind: 'person', x: 78, y: 31, text: 'B' },
  arrow(22, 23, 22, 13, name), arrow(78, 41, 78, 55, '$W_2$'),
];

test('a weight points down, from under the body, in both languages', () => {
  for (const [request, name] of [['draw a seesaw with two children of equal weight', '$W_1$'], ['σχεδίασε τα βάρη στην τραμπάλα', '$\\vec{w}_1$'], ['δείξε το βάρος', '$B_1$'], ['show the gravity', '$mg$']]) {
    const w = at(put(request, '', seesaw(name)), name);
    assert.ok(w.y2! > w.y && w.x === 22 && w.y >= 41, `${request}: ${JSON.stringify(w)}`);
  }
  const right = at(put('two weights', '', seesaw('$W_1$')), '$W_2$');
  assert.deepEqual([right.y, right.y2], [41, 55], 'one that is right stays where it was');
});

test('the same letters mean other things elsewhere', () => {
  const up = (request: string, name: string) => { const a = at(put(request, '', [{ kind: 'box', x: 50, y: 40 }, arrow(50, 33, 50, 12, name)]), name); return a.y2! < a.y; };
  assert.ok(up('the gas does work on the piston', '$W$'), 'work');
  assert.ok(up('a magnetic field and the weight of the wire', '$B$'), 'a magnetic field');
  assert.ok(up('a box on the floor with its weight', '$N$'), 'the push of the floor');
});

test('the push of a liquid points up', () => {
  const a = at(put('η αρχή του Αρχιμήδη', 'Η άνωση είναι ίση με το βάρος του υγρού.', [{ kind: 'box', x: 50, y: 40, text: 'Σώμα' }, arrow(50, 47, 50, 62, '$F_{ά}$')]), '$F_{ά}$');
  assert.ok(a.y2! < a.y && a.y <= 34, JSON.stringify(a));
});

test('friction is against the motion', () => {
  const push = put('draw a boy pushing a heavy box', 'Friction $f$ acts against the motion.', [
    { kind: 'person', x: 22, y: 46, text: 'Boy' }, { kind: 'box', x: 58, y: 45, w: 26, h: 20, text: 'Box' }, arrow(30, 45, 46, 45, '$F$'), arrow(72, 45, 90, 45, '$f$'),
  ]);
  const [F, f] = [at(push, '$F$'), at(push, '$f$')];
  assert.ok(F.x2! > F.x && f.x2! < f.x, JSON.stringify({ F, f }));
  assert.ok(f.x === 45 && f.x2! > 27, 'from the body, and not through the boy');
  assert.ok(Math.abs(f.y - F.y) >= 6, 'not on top of the push');
  const slope = at(put('ένα σώμα γλιστράει σε κεκλιμένο με τριβή', '', [{ kind: 'box', x: 46, y: 32, w: 14, h: 10 }, arrow(54, 35, 72, 44, '$\\vec{υ}$'), arrow(54, 38, 66, 44, '$T$')]), '$T$');
  assert.ok(slope.x2! < slope.x && slope.y2! < slope.y && slope.x < 46, `up the slope: ${JSON.stringify(slope)}`);
  const step = at(put('friction pushes us forward when we walk', '', [{ kind: 'person', x: 50, y: 40 }, arrow(56, 30, 74, 30, '$v$'), arrow(52, 52, 70, 52, '$f$')]), '$f$');
  assert.ok(step.x2! > step.x, 'friction that carries the body along stays');
});

test('who pulls stands in front, who pushes behind', () => {
  const sledge = [{ kind: 'person', x: 24, y: 41, text: 'Άνθρωπος' }, { kind: 'cart', x: 66, y: 50, w: 26, text: 'Έλκηθρο' }, arrow(30, 41, 56, 48, '$\\vec{F}$'), arrow(66, 59, 90, 59, '$\\vec{υ}$'), { kind: 'line', x: 4, y: 63, x2: 96, y2: 63 }];
  const pull = put('σχεδίασε έναν άνθρωπο που τραβάει ένα έλκηθρο', 'Ο άνθρωπος τραβάει το έλκηθρο.', sledge);
  const [man, cart, F, v, ground] = pull;
  assert.ok(man.x > cart.x && F.x2! > F.x && v.x2! > v.x, JSON.stringify(pull));
  assert.ok(Math.abs(F.x - (cart.x + 13)) <= 1 && F.y > F.y2! && man.x - F.x2! < 9, 'the force goes from the sledge up to the hand');
  assert.ok(Math.abs(v.x - cart.x) <= 1, 'the velocity came along with the sledge');
  assert.deepEqual([ground.x, ground.x2], [4, 96]);
  const good = put('a man pulls a sledge', '', [{ kind: 'person', x: 76, y: 41 }, { kind: 'cart', x: 34, y: 50 }, arrow(46, 48, 68, 41, '$F$')]);
  assert.deepEqual([good[0].x, good[1].x, good[2].x < good[2].x2!], [76, 34, true], 'a right one keeps its places');
  const push = put('σχεδίασε ένα παιδί που σπρώχνει ένα κιβώτιο', '', [{ kind: 'person', x: 76, y: 41 }, { kind: 'box', x: 34, y: 45 }, arrow(48, 45, 68, 45, '$F$')]);
  assert.ok(push[0].x < push[1].x && push[2].x < push[2].x2!, JSON.stringify(push));
});

test('a picture without forces is left alone', () => {
  const parts = [{ kind: 'person', x: 20, y: 40 }, { kind: 'house', x: 70, y: 45 }, arrow(30, 40, 56, 40, 'walks home')];
  assert.deepEqual(put('a child walks home', '', parts).map((p) => [p.x, p.y, p.x2]), [[20, 40, undefined], [70, 45, undefined], [30, 40, 56]]);
});

test('a small drawing stands in the middle of its panel, and water does not cross the words on a body', () => {
  const low = layoutScene(sanitizeScene({ panels: [{ parts: [{ kind: 'box', x: 20, y: 60, w: 20, h: 10 }] }] })!);
  const [frame, box] = low.filter((p) => p.t === 'rect').map(primBounds);
  assert.ok(Math.abs(box.x1 + box.x2 - frame.x1 - frame.x2) < 2 && Math.abs(box.y1 + box.y2 - frame.y1 - frame.y2) < 4, JSON.stringify({ frame, box }));
  // «Before» and «after» move together, so what moved in between still shows.
  const two = layoutScene(sanitizeScene({ panels: [{ parts: [{ kind: 'box', x: 20, y: 60 }] }, { parts: [{ kind: 'box', x: 60, y: 60 }] }] })!).filter((p) => p.t === 'rect').map(primBounds);
  assert.equal(two[3].x1 - two[1].x1 - (two[2].x1 - two[0].x1), 160);
  const float = layoutScene(sanitizeScene({ panels: [{ parts: [{ kind: 'box', x: 50, y: 37, w: 18, h: 12, text: 'Σώμα' }, { kind: 'beaker', x: 50, y: 44, w: 60, h: 40, level: 0.6 }] }] })!);
  const body = float.findIndex((p) => p.t === 'rect' && Math.round(p.w) === 72);
  assert.ok(body > 1 && float.slice(body + 1).every((p) => p.t === 'label'), 'the body is drawn after the water');
});

test('in Greek T is friction, also when no word says so', () => {
  const parts = put('σχεδίασε έναν άνθρωπο που τραβάει ένα έλκηθρο', 'Ο άνθρωπος τραβάει το έλκηθρο με δύναμη $\\vec{F}$.', [
    { kind: 'person', x: 78, y: 41 }, { kind: 'cart', x: 32, y: 45 }, arrow(45, 34, 71, 34, '$\\vec{F}$'), arrow(45, 56, 62, 56, '$\\vec{T}$'),
  ]);
  const [F, T] = [at(parts, '$\\vec{F}$'), at(parts, '$\\vec{T}$')];
  assert.ok(F.x2! > F.x && T.x2! < T.x && T.x <= 21, JSON.stringify({ F, T }));
  assert.ok(F.y >= 45 - 6, 'the pull takes hold of the sledge, not of the air above it');
  const rope = at(put('a man pulls a crate with a rope', '', [{ kind: 'person', x: 78, y: 41 }, { kind: 'box', x: 32, y: 45 }, arrow(46, 45, 71, 41, '$T$')]), '$T$');
  assert.ok(rope.x2! > rope.x, 'in English it is the tension of a rope');
});

const ring = (n: number, more: unknown[] = []) => sanitizeScene({ panels: [{ parts: [{ kind: 'cycle', steps: Array.from({ length: n }, (_, i) => ({ text: `Step ${i + 1}`, then: `w${i + 1}`, color: 'blue' })) }, ...more] }] })!;

test('a cycle is placed by the app: every step in a box, every arrow from one box to the next, all the way round', () => {
  for (let n = 3; n <= 8; n++) {
    const { parts } = ring(n).panels[0];
    const boxes = parts.filter((p) => p.kind === 'box'), arrows = parts.filter((p) => p.kind === 'arrow');
    assert.deepEqual([boxes.length, arrows.length], [n, n]);
    const off = (b: ScenePart, x: number, y: number) => Math.hypot(Math.max(0, Math.abs(x - b.x) - b.w! / 2), Math.max(0, Math.abs(y - b.y) - b.h! / 2));
    arrows.forEach((a, i) => {
      assert.ok(off(boxes[i], a.x, a.y) <= 1.5 && off(boxes[(i + 1) % n], a.x2!, a.y2!) <= 1.5, `${n} steps, arrow ${i + 1}`);
      assert.ok(Math.hypot(a.x2! - a.x, a.y2! - a.y) >= 4);
    });
    for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) assert.ok(Math.abs(a.x - b.x) >= 30 || Math.abs(a.y - b.y) >= 16, `${n} steps: boxes apart`);
    // Clockwise.
    assert.ok(boxes.reduce((s, b, i) => s + b.x * boxes[(i + 1) % n].y - boxes[(i + 1) % n].x * b.y, 0) > 0);
    const words = layoutScene(ring(n)).filter((p) => p.t === 'label').map(primBounds);
    for (const [i, a] of words.entries()) for (const b of words.slice(i + 1)) assert.ok(a.x2 <= b.x1 || b.x2 <= a.x1 || a.y2 <= b.y1 || b.y2 <= a.y1, `${n} steps: words apart`);
  }
});

test('beside a cycle only what stands in its middle stays; two steps are no cycle', () => {
  const kept = ring(4, [{ kind: 'sun', x: 50, y: 35 }, { kind: 'box', x: 20, y: 20, text: 'loose' }, arrow(10, 10, 40, 40)]).panels[0].parts;
  assert.deepEqual([kept.filter((p) => p.kind === 'sun').length, kept.length], [1, 9]);
  assert.equal(sanitizeScene({ panels: [{ parts: [{ kind: 'cycle', steps: [{ text: 'a' }, { text: 'b' }] }] }] }), null);
});

test('the word of an arrow stays with its own arrow', () => {
  const names = ['photosynthesis', 'food', 'death', 'burial', 'burning'];
  const spec = sanitizeScene({ panels: [{ parts: [{ kind: 'cycle', steps: ['CO2 in the air', 'Plants', 'Animals', 'Remains', 'Fossil fuels'].map((text, i) => ({ text, then: names[i], color: 'green' })) }] }] })!;
  const prims = layoutScene(spec);
  const lines = prims.filter((p) => p.t === 'line') as Array<{ x1: number; y1: number; x2: number; y2: number }>;
  names.forEach((name, i) => {
    const b = primBounds(prims.find((p) => p.t === 'label' && p.text === name)!);
    const gaps = lines.map((l) => Math.min(...Array.from({ length: 21 }, (_, k) => { const x = l.x1 + ((l.x2 - l.x1) * k) / 20, y = l.y1 + ((l.y2 - l.y1) * k) / 20; return Math.hypot(Math.max(0, b.x1 - x, x - b.x2), Math.max(0, b.y1 - y, y - b.y2)); })));
    assert.equal(gaps.indexOf(Math.min(...gaps)), i, `${name}: ${gaps.map(Math.round)}`);
  });
});

test('words fit their box, and an arrow does not run through them', () => {
  const inside = (parts: unknown[], word: string) => {
    const prims = layoutScene(sanitizeScene({ panels: [{ parts }] })!);
    const boxes = prims.filter((p) => p.t === 'rect').slice(1).map(primBounds);
    const label = primBounds(prims.find((p) => p.t === 'label' && p.text.includes(word))!);
    return boxes.some((b) => label.x1 >= b.x1 - 1 && label.x2 <= b.x2 + 1 && label.y1 >= b.y1 - 2 && label.y2 <= b.y2 + 2);
  };
  assert.ok(inside([{ kind: 'box', x: 70, y: 36, w: 21, h: 12, text: 'Compressor' }], 'Compressor'));
  assert.ok(inside([{ kind: 'box', x: 30, y: 30, w: 22, h: 12, text: 'Δεξιός κόλπος' }, { kind: 'box', x: 30, y: 45, w: 22, h: 10, text: 'Δεξιά κοιλία' }], 'κοιλία'));
  const ship = layoutScene(sanitizeScene({ panels: [{ parts: [{ kind: 'box', x: 50, y: 30, w: 50, h: 14, text: 'Πλοίο' }, arrow(50, 30, 50, 8, '$F_A$'), arrow(50, 30, 50, 60, '$W$')] }] })!);
  const box = primBounds(ship.filter((p) => p.t === 'rect')[1]);
  const [up, down] = ship.filter((p) => p.t === 'line') as Array<{ y1: number }>;
  assert.ok(up.y1 <= box.y1 + 1 && down.y1 >= box.y2 - 1, JSON.stringify({ box, up, down }));
});

test('a falling body has its velocity beside it, not on its weight', () => {
  const make = (motion: string) => layoutDiagram(sanitizeDiagramSpec({ type: 'forces', body: 'ball', motion, forces: [{ dir: 'up', label: '$F$' }, { dir: 'down', label: '$B$' }] })!, { lang: 'el' });
  for (const motion of ['down', 'up']) {
    const lines = make(motion).prims.filter((p) => p.t === 'line' && p.arrow) as Array<{ x1: number; x2: number }>;
    const v = lines[lines.length - 1], ball = primBounds(make(motion).prims.find((p) => p.t === 'ellipse')!);
    assert.ok(v.x1 === v.x2 && v.x1 > ball.x2 + 20, `${motion}: ${JSON.stringify({ v, ball })}`);
  }
});

test('someone doing something is drawn, also when the words name an experiment', () => {
  for (const said of ['draw a man pulling a suitcase with friction', 'σχεδίασε έναν άνθρωπο που σπρώχνει ένα κιβώτιο με τριβή']) assert.deepEqual(drawnNotOpened([{ kind: 'open_lab', lab: 'friction' }], said), [{ kind: 'visualise', text: said }]);
  const lab = [{ kind: 'open_lab' as const, lab: 'friction' }];
  assert.deepEqual(drawnNotOpened(lab, 'open the experiment where a man pulls a box'), lab);
});

test('the words of every arrow of a cycle stand beside it: on no arrow, on no box, on no other words', () => {
  const cycles = [
    [['Atmosphere', 'CO2 taken in by photosynthesis'], ['Plants', 'carbon passed to animals'], ['Animals', 'CO2 out by respiration'], ['Atmosphere again', 'dead matter to decomposers'], ['Soil', 'carbon into oceans, slowly'], ['Oceans', 'carbon locked as fossil fuel']],
    ['Citrate', 'Isocitrate', 'Ketoglutarate', 'Succinate', 'Fumarate', 'Malate', 'Oxaloacetate'].map((s) => [s, 'gives off NADH and CO2']),
    ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'].map((s) => [`Stage ${s}`, 'passes the energy on']),
    [['Evaporator (inside)', 'cold refrigerant gas'], ['Compressor', 'hot high-pressure gas'], ['Condenser (outside)', 'liquid refrigerant'], ['Expansion valve', 'cold low-pressure liquid']],
    [['Δεξιός κόλπος', 'αίμα φτωχό σε $O_2$'], ['Δεξιά κοιλία', 'προς πνεύμονες'], ['Πνεύμονες', 'αίμα πλούσιο σε $O_2$'], ['Αριστερός κόλπος', 'αίμα πλούσιο σε $O_2$']],
    [['Atmosphere', 'CO₂ taken in'], ['Plants', 'photosynthesis'], ['Animals', 'respiration gives CO₂'], ['Soil', 'decomposition'], ['Ocean', 'dissolved CO₂']],
    [['Θάλασσα και λίμνες', 'εξάτμιση'], ['Ατμόσφαιρα: νέφη', 'συμπύκνωση'], ['Βροχή και χιόνι', 'νερό στο έδαφος'], ['Έδαφος', 'διήθηση και απορροή'], ['Ποτάμια και υπόγεια νερά', 'επιστροφή'], ['Επιστροφή στη θάλασσα', 'ξανά εξάτμιση']],
  ];
  for (const steps of cycles) {
    const spec = sanitizeScene({ panels: [{ parts: [{ kind: 'cycle', steps: steps.map(([text, then]) => ({ text, then, color: 'blue' })) }] }] })!;
    assert.equal(JSON.stringify(sanitizeScene(JSON.parse(JSON.stringify(spec)))), JSON.stringify(spec), 'kept and read again, it is the same picture');
    const prims = layoutScene(spec);
    const words = prims.flatMap((p) => (p.t === 'label' ? [{ text: p.text, ...primBounds(p) }] : []));
    for (const [i, a] of words.entries()) for (const b of words.slice(i + 1)) assert.ok(Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1) < 4 || Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1) < 6, `${a.text} on ${b.text}`);
    const boxes = prims.flatMap((p) => (p.t === 'rect' ? [primBounds(p)] : [])).slice(1);
    for (const p of prims) if (p.t === 'line') for (let i = 0; i <= 30; i++) {
      const [x, y] = [p.x1 + ((p.x2 - p.x1) * i) / 30, p.y1 + ((p.y2 - p.y1) * i) / 30];
      for (const w of words) assert.ok(!(x > w.x1 + 1 && x < w.x2 - 1 && y > w.y1 + 3 && y < w.y2 - 3), `${w.text} on an arrow of ${steps[0][0]}`);
    }
    for (const [text, then] of steps) for (const piece of [text, then]) assert.ok(piece.split(' ').every((w) => words.some((l) => l.text.includes(w))), piece);
    for (const w of words) for (const b of boxes) {
      const over = Math.min(w.x2, b.x2) - Math.max(w.x1, b.x1), tall = Math.min(w.y2, b.y2) - Math.max(w.y1, b.y1);
      const mid = (w.y1 + w.y2) / 2;
      if (over > 6 && tall > 4) assert.ok(mid > b.y1 && mid < b.y2 && w.x1 > b.x1 - 6 && w.x2 < b.x2 + 6, `${w.text} across a box`);
    }
  }
});

test('a formula is never cut in two, whatever the words around it', () => {
  const caption = 'A circle with centre $C$ and radius $r = 3$ meets the axis where $(x - 1)^2 = 5$, so for $y$ zero $x = 1 \\pm \\sqrt{5}$ there.';
  for (let words = 0; words < 8; words++) {
    const spec = sanitizeScene({ panels: [{ caption: `${'so '.repeat(words)}${caption}`, parts: [{ kind: 'circle', x: 50, y: 40, w: 30, h: 30 }] }] })!;
    for (const p of layoutScene(spec, 'en')) if (p.t === 'label') assert.equal((p.text.match(/\$/g) ?? []).length % 2, 0, p.text);
  }
});
