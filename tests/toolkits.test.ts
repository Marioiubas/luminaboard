import assert from 'node:assert/strict';
import test from 'node:test';
import { ELEMENTS, parseFormula } from '../client/src/utils/chemistryData';
import { configurationOf, familyOf, nameOf, placeOf, shellsOf, subshellsOf } from '../client/src/utils/periodicTable';

const written = (z: number) => { const c = configurationOf(z); return `${c.core ? `[${c.core}] ` : ''}${c.rest.map((s) => nameOf(s) + s.electrons).join(' ')}`; };

test('every element has all its electrons and its own place', () => {
  assert.equal(ELEMENTS.length, 118);
  const places = new Set<string>();
  for (const { z, symbol } of ELEMENTS) {
    assert.equal(subshellsOf(z).reduce((s, x) => s + x.electrons, 0), z, symbol);
    assert.equal(shellsOf(z).reduce((a, b) => a + b, 0), z, symbol);
    const p = placeOf(z);
    assert.ok(p.column >= 1 && p.column <= 18, symbol);
    places.add(`${p.row}:${p.column}`);
  }
  assert.equal(places.size, 118);
});

test('configurations, with the atoms that break the rule', () => {
  for (const [z, want] of [
    [1, '1s1'], [11, '1s2 2s2 2p6 3s1'], [24, '1s2 2s2 2p6 3s2 3p6 3d5 4s1'], [26, '1s2 2s2 2p6 3s2 3p6 3d6 4s2'], [29, '1s2 2s2 2p6 3s2 3p6 3d10 4s1'],
    [35, '1s2 2s2 2p6 3s2 3p6 3d10 4s2 4p5'], [46, '[Kr] 4d10'], [47, '[Kr] 4d10 5s1'], [53, '[Kr] 4d10 5s2 5p5'], [56, '[Xe] 6s2'], [57, '[Xe] 5d1 6s2'],
    [79, '[Xe] 4f14 5d10 6s1'], [82, '[Xe] 4f14 5d10 6s2 6p2'], [92, '[Rn] 5f3 6d1 7s2'], [103, '[Rn] 5f14 7s2 7p1'],
  ] as const) assert.equal(written(z), want);
  assert.deepEqual(shellsOf(20), [2, 8, 8, 2]);
});

test('places and families', () => {
  for (const [z, row, column, family] of [
    [1, 1, 1, 'nonmetal'], [2, 1, 18, 'noble'], [4, 2, 2, 'alkaline'], [5, 2, 13, 'metalloid'], [13, 3, 13, 'post'], [17, 3, 17, 'halogen'], [21, 4, 3, 'transition'],
    [30, 4, 12, 'transition'], [55, 6, 1, 'alkali'], [60, 9, 6, 'lanthanide'], [72, 6, 4, 'transition'], [82, 6, 14, 'post'], [92, 10, 6, 'actinide'], [118, 7, 18, 'noble'],
  ] as const) {
    assert.deepEqual(placeOf(z), { row, column }, String(z));
    assert.equal(familyOf(z), family, String(z));
  }
});

test('a formula typed on a Greek keyboard', () => {
  assert.equal(parseFormula('Η2Ο').molarMass, parseFormula('H2O').molarMass);
  assert.equal(parseFormula('ΝaΟΗ').molarMass, parseFormula('NaOH').molarMass);
  assert.throws(() => parseFormula('Λ2'));
});
