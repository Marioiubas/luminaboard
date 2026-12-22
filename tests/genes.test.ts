/** Crosses and family trees, checked against counting everything. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MODES, SHAPES, bornFamily, chance, children, genosFor, judgeFamily, nextChild, plant, type Geno, type Mode, type Pair, type Person } from '../shared/lab/genes';

const near = (a: number, b: number, why = '') => assert.ok(Math.abs(a - b) < 1e-9, `${why} ${a} ≠ ${b}`);

test('crosses give the known ratios', () => {
  const Aa: Pair = ['A', 'a'], Bb: Pair = ['B', 'b'];
  const di = children([Aa, Bb], [Aa, Bb]);
  near(di.reduce((s, c) => s + c.p, 0), 1);
  near(chance(di, ([a, b]) => a.includes('A') && b.includes('B')), 9 / 16);
  near(chance(di, ([a, b]) => !a.includes('A') && !b.includes('B')), 1 / 16);
  const hem = children([['H', 'h']], [['H', 'Y']]);
  near(chance(hem, ([g]) => g[0] === 'h' && g[1] === 'Y'), 1 / 4);
  near(chance(hem, ([g]) => g[1] !== 'Y' && !g.includes('H')), 0);
  // Two X-linked genes of the father and one autosomal: the Y goes with both.
  const two = children([['H', 'h'], ['D', 'd'], Aa], [['H', 'Y'], ['d', 'Y'], Aa]);
  assert.ok(two.every((c) => (c.genes[0][1] === 'Y') === (c.genes[1][1] === 'Y')));
  near(chance(two, (g) => g[0][1] === 'Y'), 1 / 2);
  const lethal = children([['K', 'k']], [['K', 'k']], ([g]) => g[0] === 'K' && g[1] === 'K');
  near(chance(lethal, ([g]) => g.includes('K')), 2 / 3);
});

/** Every way of giving genotypes to the whole family, tried one by one. */
function brute(family: Person[], mode: Mode): Map<string, Set<Geno>> | null {
  const out = new Map(family.map((p) => [p.id, new Set<Geno>()]));
  const lists = family.map((p) => genosFor(mode, p));
  let any = false;
  const at = new Map(family.map((p, i) => [p.id, i]));
  const go = (i: number, now: Geno[]) => {
    if (i === family.length) {
      for (const [k, p] of family.entries()) {
        if (!p.mother) continue;
        const m = now[at.get(p.mother)!], f = now[at.get(p.father!)!];
        const kids = children([[m[0], m[1]]], [[f[0], f[1]]]).map((c) => (c.genes[0][1] === 'Y' ? c.genes[0].join('') : [...c.genes[0]].sort().join('')));
        if (!kids.includes(now[k])) return;
      }
      any = true;
      now.forEach((g, k) => out.get(family[k].id)!.add(g));
      return;
    }
    for (const g of lists[i]) go(i + 1, [...now, g]);
  };
  go(0, []);
  return any ? out : null;
}

test('a family tree allows exactly the ways of inheritance and the genotypes that counting finds', () => {
  let seed = 7;
  const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const kinds = new Set<string>();
  for (let n = 0; n < 150; n++) {
    const mode = MODES[n % 4], shape = ['a', 'b', 'c'][n % 3];
    const family = bornFamily(shape, mode, next);
    // Half of them with somebody changed, so that some are impossible.
    if (n % 2) { const p = family[Math.floor(next() * family.length)]; p.ill = !p.ill; }
    for (const m of MODES) {
      const v = judgeFamily(family, m), b = brute(family, m);
      assert.equal(v.possible, Boolean(b), `${n} ${m} ${JSON.stringify(family)}`);
      if (b) for (const p of family) assert.deepEqual(v.genos[p.id], genosFor(m, p).filter((g) => b.get(p.id)!.has(g)), `${n} ${m} ${p.id}`);
      else assert.ok(v.why, 'an impossible way always has a family that shows it');
      kinds.add(v.why?.rule ?? 'possible');
    }
    if (n % 2 === 0) assert.ok(judgeFamily(family, mode).possible, 'the way it was made is always possible');
  }
  assert.equal(kinds.size, 7);
});

test('the next child, and nobody stands on anybody', () => {
  const couple = (mum: boolean, dad: boolean, kids: Array<['m' | 'f', boolean]>): Person[] => [{ id: 'd', sex: 'm', ill: dad }, { id: 'm', sex: 'f', ill: mum }, ...kids.map(([sex, ill], i) => ({ id: `k${i}`, sex, ill, mother: 'm', father: 'd' }))];
  near(nextChild(judgeFamily(couple(false, false, [['f', true]]), 'AR'), 'm', 'd')!.ill, 1 / 4);
  assert.equal(nextChild(judgeFamily(couple(false, false, [['f', false]]), 'AR'), 'm', 'd'), null, 'not known whether they carry it');
  assert.equal(judgeFamily(couple(false, false, [['f', true]]), 'XR').why!.rule, 'daughter-father');
  const hem = nextChild(judgeFamily(couple(false, false, [['m', true]]), 'XR'), 'm', 'd')!;
  near(hem.ill, 1 / 4); near(hem.sons, 1 / 2); near(hem.daughters, 0);
  for (const shape of Object.keys(SHAPES)) {
    const t = plant(bornFamily(shape, 'AR', () => 0.4));
    assert.equal(t.people.length, SHAPES[shape].length);
    const spots = t.people.map((p) => `${p.x} ${p.y}`);
    assert.equal(new Set(spots).size, spots.length, shape);
    for (const a of t.people) for (const b of t.people) if (a !== b && a.y === b.y) assert.ok(Math.abs(a.x - b.x) >= 0.99, `${shape} ${a.name} ${b.name}`);
    assert.ok(t.people.every((p) => p.x >= 0 && p.x <= t.w - 1 && p.name));
  }
});
