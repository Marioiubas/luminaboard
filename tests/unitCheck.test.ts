import test from 'node:test';
import assert from 'node:assert/strict';
import { checkSteps } from '../shared/math/steps';
import { unitDoubt } from '../shared/math/unitCheck';

const none = new Set<string>();

test('a unit that does not suit its quantity is asked about', () => {
  for (const line of ['υ = 6 N', 'p = 10 kg·m·s', 'F = 2·3 = 6 J', 'a = 4 m/s', 'K = 100 N', 't = 3 m', '\\upsilon = 5\\ \\text{kg}', 'ω = 4 m/s', 'Fολ = 12 kg', 'q = 3 \\text{ A}', 'V_1 = 2 kg', 'I = 5 V', 'υ1 = 3 m/s²', 'υmax = 4 m/s²', 'W = 40 W', 'n = 0,2 g', '[HI] = 1,6 mol', 'n(CH4) = 3,2/16 = 0,2 g', 'a = 10^12 m/s'])
    assert.ok(unitDoubt(line, '', none), line);
});

test('a unit that fits one of the meanings of the letter is not', () => {
  for (const line of ['υ = 6 m/s', 'p = 10 kg m/s', 'a = 4 m·s⁻²', 'K = 50 J', 'K = 50 N/m', 'Kc = 4 M²', 'c = 4200 J/kg·K', 'R = 0,082 L·atm/(mol·K)', 'E = 200 V/m', 'E = 200 N/C', 'B = 2 T', 'τ = 5 N·m', 'T = 300 K', 'T = 0,5 s', 'υ = 0,1 mol/(L·s)', 'k = 9·10^9 N·m²/C²', 'L = 4 kg·m²/s', 'C = 0,1 M', 'ΔH = -90 kJ', 'x = 445 kJ', '[H3O+] = 10^-3 M', 'mg = 20 N', 'p = 5 N·s'])
    assert.equal(unitDoubt(line, '', none), null, line);
});

test('letters of the exercise are not units', () => {
  assert.equal(unitDoubt('F = 5 m', '', new Set(['m', 'F'])), null);
});

test('the check asks about the unit, it does not call it wrong', () => {
  const got = checkSteps(['m = 2 kg, υ = 5 m/s', 'p = m·υ', 'p = 2·5 = 10 kg·m·s'].join('\n'));
  assert.equal(got.first, null);
  assert.equal(got.lines[2].status, 'care');
  assert.match(got.lines[2].say ?? '', /μονάδα|unit/i);
});
