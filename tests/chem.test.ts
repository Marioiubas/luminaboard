/** The chemistry the laboratory and the exam questions stand on. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { REACTIONS, atomsOf, balance, equilibrium, exactPh, molarMass, phWork, quotient, type Solute } from '../shared/lab/chem';

const near = (a: number, b: number, eps = 1e-6, why = '') => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${why} ${a} ≠ ${b}`);

test('formulas and balancing', () => {
  assert.deepEqual(atomsOf('Fe2(SO4)3'), { Fe: 2, S: 3, O: 12 });
  assert.deepEqual(atomsOf('CH3CH(OH)CH3'), { C: 3, H: 8, O: 1 });
  assert.equal(molarMass('CH3CH2CH2OH'), 60);
  const B = (s: string) => { const [l, r] = s.split(' → ').map((x) => x.split(' + ')); return balance(l, r); };
  assert.deepEqual(B('CH3CH2OH + KMnO4 + H2SO4 → CH3COOH + MnSO4 + K2SO4 + H2O'), [5, 4, 6, 5, 4, 2, 11]);
  assert.deepEqual(B('CH3CH(OH)CH3 + KMnO4 + H2SO4 → CH3COCH3 + MnSO4 + K2SO4 + H2O'), [5, 2, 3, 5, 2, 1, 8]);
  assert.deepEqual(B('FeSO4 + KMnO4 + H2SO4 → Fe2(SO4)3 + MnSO4 + K2SO4 + H2O'), [10, 2, 8, 5, 2, 1, 8]);
  assert.deepEqual(B('CH3CH2OH + K2Cr2O7 + H2SO4 → CH3CHO + Cr2(SO4)3 + K2SO4 + H2O'), [3, 1, 4, 3, 1, 1, 7]);
  assert.deepEqual(B('Cu + HNO3 → Cu(NO3)2 + NO + H2O'), [3, 8, 3, 2, 4]);
  assert.deepEqual(B('NH3 + CuO → N2 + Cu + H2O'), [2, 3, 1, 3, 3]);
  assert.equal(B('H2 → O2'), null);
});

test('the equilibrium table obeys Kc, whatever the start', () => {
  for (const r of REACTIONS) for (const K of [0.01, 0.5, 4, 64]) for (const V of [1, 10]) for (const start of [[1, 1, 0], [2, 1, 0.3], [0, 0, 2], [1, 3, 1]]) {
    const n = r.left.length + r.right.length;
    const s = Array.from({ length: n }, (_, i) => (r.left.length === 1 ? [start[0] || 0, start[2], start[2]][i] : [start[0], start[1], start[2], start[2]][i]));
    if (r.left.length === 1 && !s[0] && !s[1]) continue;
    const t = equilibrium(r, s, V, K);
    if (t.end.some((x) => x < 1e-7)) continue;
    near(quotient(r, t.end, V), K, 1e-4, `${r.id} ${K} ${s}`);
    assert.equal(t.way, t.q < K ? 'right' : 'left', `${r.id} ${t.q} ${K}`);
  }
  const hi = equilibrium(REACTIONS[0], [1, 1, 0], 10, 64);
  near(hi.x, 0.8); near(hi.yield!, 0.8);
});

test('pH on paper and without approximations', () => {
  const p = (pair: 'acid' | 'base', K: number, a: [Solute, number, number], b?: [Solute, number, number]) => phWork(pair, K, { what: a[0], c: a[1], v: a[2] }, b ? { what: b[0], c: b[1], v: b[2] } : null);
  const is = (w: ReturnType<typeof p>, left: string, pH: number) => { assert.equal(w.left, left); near(w.pH, pH, 1e-6); assert.ok(w.allowed); near(w.exact, pH, 0.02); };
  is(p('acid', 1e-5, ['weak', 0.1, 1]), 'weak', 3);
  is(p('acid', 1e-5, ['weak', 0.2, 1], ['base', 0.1, 1]), 'buffer', 5);
  is(p('acid', 1e-5, ['weak', 0.2, 1], ['base', 0.2, 1]), 'salt', 9);
  is(p('acid', 1e-5, ['weak', 0.1, 1], ['base', 0.3, 1]), 'strong-base', 13);
  is(p('acid', 1e-5, ['salt', 0.2, 1], ['acid', 0.1, 1]), 'buffer', 5);
  is(p('base', 1e-5, ['weak', 0.1, 1]), 'weak', 11);
  is(p('base', 1e-5, ['weak', 0.2, 1], ['acid', 0.2, 1]), 'salt', 5);
  is(p('base', 1e-5, ['salt', 0.2, 1], ['base', 0.1, 1]), 'buffer', 9);
  is(p('acid', 1e-5, ['acid', 0.2, 1], ['base', 0.2, 3]), 'strong-base', 13);
  is(p('acid', 1e-5, ['acid', 0.1, 1], ['base', 0.1, 1]), 'neutral', 7);
  is(p('acid', 1e-5, ['acid', 0.2, 1], ['weak', 0.2, 1]), 'strong-acid', 1);
  near(p('acid', 1e-5, ['acid', 0.2, 1], ['weak', 0.2, 1]).degree!, 1e-4);
  // Not allowed: strong for its concentration, or nearly nothing in the water.
  assert.equal(p('acid', 1e-2, ['weak', 0.1, 1]).allowed, false);
  assert.equal(p('acid', 1e-5, ['acid', 1e-8, 1]).allowed, false);
  assert.ok(p('acid', 1e-5, ['acid', 1e-8, 1]).exact < 7);
  // Wherever the approximations are called allowed, they are within 0,03.
  const kinds: Solute[] = ['acid', 'base', 'weak', 'salt', 'water'];
  let n = 0;
  for (const pair of ['acid', 'base'] as const) for (const K of [1e-3, 1e-4, 2e-5, 1e-7, 1e-9]) for (const a of kinds) for (const b of kinds) for (const ca of [0.01, 0.1, 1]) for (const cb of [0.01, 0.1, 0.3]) for (const vb of [0.1, 0.5, 1, 4]) {
    const w = p(pair, K, [a, ca, 1], [b, cb, vb]);
    if (w.allowed) { n++; assert.ok(Math.abs(w.pH - w.exact) < 0.03, `${pair} ${K} ${a} ${ca} + ${b} ${cb} ${vb}: ${w.pH} ${w.exact} ${w.left}`); }
  }
  assert.ok(n > 2000, String(n));
  near(exactPh('acid', 1e-5, { acid: 0, base: 0, weak: 0, salt: 0 }), 7);
});
