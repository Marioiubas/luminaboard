/**
 * Chemistry the app works out by itself: balancing, the equilibrium table of a gas reaction and the pH of a
 * solution or of two mixed ones. Each table is what a student writes; next to the school's approximations
 * stands the exact result, so that the page can say when an approximation is not allowed.
 */

/* ---------- Formulas ---------- */

/** «Fe2(SO4)3» → { Fe: 2, S: 3, O: 12 }. */
export function atomsOf(formula: string): Record<string, number> {
  const s = formula.replace(/[-–=≡]/g, '');
  let i = 0;
  const group = (): Record<string, number> => {
    const out: Record<string, number> = {};
    while (i < s.length && s[i] !== ')') {
      let part: Record<string, number>;
      if (s[i] === '(') { i++; part = group(); if (s[i++] !== ')') throw new Error(formula); }
      else {
        const m = /^[A-Z][a-z]?/.exec(s.slice(i));
        if (!m) throw new Error(formula);
        i += m[0].length;
        part = { [m[0]]: 1 };
      }
      const n = /^\d+/.exec(s.slice(i))?.[0] ?? '';
      i += n.length;
      for (const [el, k] of Object.entries(part)) out[el] = (out[el] ?? 0) + k * Number(n || 1);
    }
    return out;
  };
  const out = group();
  if (i !== s.length) throw new Error(formula);
  return out;
}

const MASS: Record<string, number> = { H: 1, C: 12, N: 14, O: 16, Na: 23, Mg: 24, Al: 27, S: 32, Cl: 35.5, K: 39, Ca: 40, Cr: 52, Mn: 55, Fe: 56, Cu: 63.5, I: 127 };
/** With the rounded atomic masses the exam papers give. */
export const molarMass = (formula: string): number => Object.entries(atomsOf(formula)).reduce((m, [el, k]) => m + MASS[el] * k, 0);

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));

/** The smallest whole coefficients, left then right. Null when there are none, or more than one way. */
export function balance(left: string[], right: string[]): number[] | null {
  const all = [...left, ...right].map(atomsOf);
  const els = [...new Set(all.flatMap((a) => Object.keys(a)))];
  // Whole numbers all the way: rows are multiplied, never divided.
  const m = els.map((el) => all.map((a, j) => (a[el] ?? 0) * (j < left.length ? 1 : -1)));
  const lead: number[] = [];
  for (let c = 0, r = 0; c < all.length && r < m.length; c++) {
    const p = m.findIndex((row, i) => i >= r && row[c] !== 0);
    if (p < 0) continue;
    [m[r], m[p]] = [m[p], m[r]];
    for (let i = 0; i < m.length; i++) {
      if (i === r || !m[i][c]) continue;
      const a = m[r][c], b = m[i][c];
      m[i] = m[i].map((x, j) => x * a - m[r][j] * b);
      const g = m[i].reduce(gcd, 0) || 1;
      m[i] = m[i].map((x) => x / g);
    }
    lead.push(c);
    r++;
  }
  const free = all.map((_, j) => j).filter((j) => !lead.includes(j));
  if (free.length !== 1) return null;
  const f = free[0];
  let k = 1;
  for (const [r, c] of lead.entries()) k = Math.abs((k * m[r][c]) / gcd(k * m[r][f], m[r][c]) || k);
  const out = all.map((_, j) => (j === f ? k : (-m[lead.indexOf(j)][f] * k) / m[lead.indexOf(j)][j]));
  const g = out.reduce(gcd, 0);
  const whole = out.map((x) => x / g);
  return whole.every((x) => Number.isInteger(x) && x > 0) ? whole : null;
}

/* ---------- Gas equilibrium ---------- */

export interface Reaction { id: string; left: Array<[coef: number, formula: string]>; right: Array<[coef: number, formula: string]> }
/** All gases. */
export const REACTIONS: Reaction[] = [
  { id: 'hi', left: [[1, 'H2'], [1, 'I2']], right: [[2, 'HI']] },
  { id: 'nh3', left: [[1, 'N2'], [3, 'H2']], right: [[2, 'NH3']] },
  { id: 'no2', left: [[1, 'N2O4']], right: [[2, 'NO2']] },
  { id: 'pcl5', left: [[1, 'PCl5']], right: [[1, 'PCl3'], [1, 'Cl2']] },
  { id: 'so3', left: [[2, 'SO2'], [1, 'O2']], right: [[2, 'SO3']] },
  { id: 'co', left: [[1, 'CO'], [1, 'H2O']], right: [[1, 'CO2'], [1, 'H2']] },
];

/** The constants its slider goes through: small, large, and squares that give whole answers. */
export const KS = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 4, 9, 16, 25, 36, 49, 64, 100];

export interface EqTable {
  /** Moles, one for each substance, left then right. */
  start: number[]; change: number[]; end: number[];
  /** Follows the first substance: a·x of it reacts. Negative when the reaction goes left. */
  x: number;
  q: number;
  way: 'right' | 'left' | 'still';
  /** Of the substance that would run out: how much of what could be made was made. */
  yield: number | null;
}

/** The reaction quotient. Infinite when a substance on the left is missing. */
export function quotient(r: Reaction, moles: number[], V: number): number {
  let up = 1, down = 1;
  r.right.forEach(([k], i) => (up *= (moles[r.left.length + i] / V) ** k));
  r.left.forEach(([k], i) => (down *= (moles[i] / V) ** k));
  return up === 0 && down === 0 ? NaN : up / down;
}

export function equilibrium(r: Reaction, start: number[], V: number, K: number): EqTable {
  const sign = [...r.left.map(([k]) => -k), ...r.right.map(([k]) => k)];
  const at = (x: number) => start.map((n, i) => Math.max(0, n + sign[i] * x));
  let lo = -Math.min(...r.right.map(([k], i) => start[r.left.length + i] / k)), hi = Math.min(...r.left.map(([k], i) => start[i] / k));
  const most = hi;
  const q = quotient(r, start, V);
  // Q grows with x all the way, so halving finds the one place where Q = K.
  for (let i = 0; i < 200 && hi > lo; i++) { const m = (lo + hi) / 2; if (quotient(r, at(m), V) < K) lo = m; else hi = m; }
  const x = Math.abs((lo + hi) / 2) < 1e-12 ? 0 : (lo + hi) / 2;
  return { start, change: sign.map((s) => s * x), end: at(x), x, q, way: Math.abs(x) < 1e-9 * Math.max(1, ...start) ? 'still' : x > 0 ? 'right' : 'left', yield: x > 0 && most > 0 ? x / most : null };
}

/* ---------- pH ---------- */

export const KW = 1e-14;
/** What a bottle holds. `weak` is HA or B, `salt` the other half of its pair: NaA or BHCl. */
export type Solute = 'acid' | 'base' | 'weak' | 'salt' | 'water';
export interface Solution { what: Solute; c: number; v: number }
export type Pair = 'acid' | 'base';

/** From the balance of charges alone, with no approximation. Concentrations in mol/L. */
export function exactPh(pair: Pair, K: number, m: { acid: number; base: number; weak: number; salt: number }): number {
  const Ka = pair === 'acid' ? K : KW / K;
  const all = m.weak + m.salt;
  // Ions that never react: Cl⁻ with HCl and BHCl, Na⁺ with NaOH and NaA.
  const plus = m.base + (pair === 'acid' ? m.salt : 0), minus = m.acid + (pair === 'base' ? m.salt : 0);
  const charge = (pH: number) => {
    const h = 10 ** -pH;
    const low = (all * Ka) / (Ka + h); // A⁻ or B
    return h - KW / h + plus - minus + (pair === 'acid' ? -low : all - low);
  };
  let lo = -2, hi = 16;
  for (let i = 0; i < 100; i++) { const x = (lo + hi) / 2; if (charge(x) > 0) lo = x; else hi = x; }
  return (lo + hi) / 2;
}

export type Leftover = 'strong-acid' | 'strong-base' | 'weak' | 'salt' | 'buffer' | 'neutral';
export interface PhWork {
  V: number;
  /** The reaction of what was mixed, in moles; null when nothing reacts. */
  reaction: null | { of: 'strong' | 'weak-base' | 'salt-acid' | 'weak-acid' | 'salt-base'; start: [number, number, number]; end: [number, number, number]; x: number };
  /** Concentrations before anything ionises. */
  c: { acid: number; base: number; weak: number; salt: number };
  left: Leftover;
  /** Constant used for the ionisation, and how the school finds H₃O⁺ or OH⁻ with it. */
  k: number | null;
  /** [H₃O⁺] when `ion` is H, [OH⁻] when it is OH. */
  ion: 'H' | 'OH';
  conc: number;
  pH: number;
  degree: number | null;
  exact: number;
  /** The usual approximations hold: K/c below 0,01 and the water gives nothing that counts. */
  allowed: boolean;
}

/** Works the pH out the way it is done on paper: moles after the reaction, then the ionisation. */
export function phWork(pair: Pair, K: number, one: Solution, two: Solution | null): PhWork {
  const V = one.v + (two?.v ?? 0);
  const n = { acid: 0, base: 0, weak: 0, salt: 0 };
  for (const s of [one, two]) if (s && s.what !== 'water') n[s.what] += s.c * s.v;
  const was = { ...n };
  let reaction: PhWork['reaction'] = null;
  const react = (of: NonNullable<PhWork['reaction']>['of'], a: 'acid' | 'base', b: keyof typeof n, to: keyof typeof n | null) => {
    if (!(n[a] > 0 && n[b] > 0)) return;
    const start: [number, number, number] = [n[b], n[a], to ? n[to] : 0];
    const x = Math.min(n[a], n[b]);
    n[a] -= x; n[b] -= x;
    if (to) n[to] += x;
    reaction = { of, start, end: [n[b], n[a], to ? n[to] : x], x };
  };
  react('strong', 'acid', 'base', null);
  if (pair === 'acid') { react('weak-base', 'base', 'weak', 'salt'); react('salt-acid', 'acid', 'salt', 'weak'); }
  else { react('weak-acid', 'acid', 'weak', 'salt'); react('salt-base', 'base', 'salt', 'weak'); }
  const tiny = 1e-12 * Math.max(1e-6, was.acid + was.base + was.weak + was.salt);
  for (const k of Object.keys(n) as Array<keyof typeof n>) if (n[k] < tiny) n[k] = 0;
  const c = { acid: n.acid / V, base: n.base / V, weak: n.weak / V, salt: n.salt / V };
  const left: Leftover = c.acid ? 'strong-acid' : c.base ? 'strong-base' : c.weak && c.salt ? 'buffer' : c.weak ? 'weak' : c.salt ? 'salt' : 'neutral';
  const other = KW / K;
  let ion: 'H' | 'OH' = pair === 'acid' ? 'H' : 'OH', conc = 1e-7, k: number | null = null, degree: number | null = null, allowed = true;
  if (left === 'strong-acid' || left === 'strong-base') {
    ion = left === 'strong-acid' ? 'H' : 'OH';
    conc = ion === 'H' ? c.acid : c.base;
    allowed = conc > 5e-7;
    // The weak one hardly ionises next to it (common ion).
    if (c.weak && (left === 'strong-acid') === (pair === 'acid')) { k = K; degree = K / conc; allowed &&= degree < 0.01 && degree * c.weak < 0.02 * conc; }
    if (c.salt && (left === 'strong-acid') !== (pair === 'acid')) { k = other; allowed &&= other / conc < 0.01 && (other / conc) * c.salt < 0.02 * conc; }
  } else if (left === 'weak') { k = K; conc = Math.sqrt(K * c.weak); degree = conc / c.weak; allowed = K / c.weak <= 0.01 + 1e-12 && conc > 5e-7; }
  else if (left === 'salt') { k = other; ion = pair === 'acid' ? 'OH' : 'H'; conc = Math.sqrt(other * c.salt); degree = conc / c.salt; allowed = other / c.salt <= 0.01 + 1e-12 && conc > 5e-7; }
  else if (left === 'buffer') { k = K; conc = (K * c.weak) / c.salt; allowed = conc < 0.05 * Math.min(c.weak, c.salt) && KW / conc < 0.05 * Math.min(c.weak, c.salt); }
  const pH = ion === 'H' ? -Math.log10(conc) : 14 + Math.log10(conc);
  return { V, reaction, c, left, k, ion, conc, pH, degree, exact: exactPh(pair, K, { acid: was.acid / V, base: was.base / V, weak: was.weak / V, salt: was.salt / V }), allowed };
}
