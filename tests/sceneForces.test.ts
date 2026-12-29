import test from 'node:test';
import assert from 'node:assert/strict';
import { layoutScene, sanitizeScene, type ScenePart } from '../shared/diagram/scene';
import { rightForces } from '../shared/diagram/sceneForces';
import { primBounds } from '../shared/diagram/layout';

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
