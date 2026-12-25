/**
 * Does the unit suit the quantity? υ = 6 N does not, and p = 10 kg·m·s does not.
 *
 * One letter means many things (T is a tension, a period, a temperature and a magnetic field), so every letter
 * keeps all it can be in the books of the Λύκειο, and only a unit that fits none of them is asked about. A unit
 * that cannot be read in full, or that may be a letter of the exercise (F = 5 m), says nothing.
 */

/** Powers of kg, m, s, A, K, mol. */
type Dim = readonly [number, number, number, number, number, number];
const D = (kg = 0, m = 0, s = 0, A = 0, K = 0, mol = 0): Dim => [kg, m, s, A, K, mol];
const mix = (a: Dim, b: Dim, k: number): Dim => a.map((x, i) => x + k * b[i]) as unknown as Dim;
const same = (a: Dim, b: Dim) => a.every((x, i) => x === b[i]);

const ONE = D(), KG = D(1), M = D(0, 1), S = D(0, 0, 1), AMP = D(0, 0, 0, 1), KEL = D(0, 0, 0, 0, 1), MOL = D(0, 0, 0, 0, 0, 1);
const N = D(1, 1, -2), J = D(1, 2, -2), W = D(1, 2, -3), PA = D(1, -1, -2), HZ = D(0, 0, -1), C = D(0, 0, 1, 1), V = D(1, 2, -3, -1), OHM = D(1, 2, -3, -2);
const TES = D(1, 0, -2, -1), WB = D(1, 2, -2, -1), HEN = D(1, 2, -2, -2), FAR = D(-1, -2, 4, 2), LIT = D(0, 3), CONC = D(0, -3, 0, 0, 0, 1);

const UNITS: Record<string, Dim> = {
  kg: KG, g: KG, mg: KG, t: KG, m: M, km: M, cm: M, dm: M, mm: M, μm: M, nm: M, s: S, ms: S, μs: S, min: S, h: S, A: AMP, mA: AMP, μA: AMP, K: KEL, mol: MOL, mmol: MOL,
  N: N, kN: N, J: J, kJ: J, MJ: J, cal: J, kcal: J, eV: J, keV: J, MeV: J, Wh: J, kWh: J, W: W, kW: W, MW: W, mW: W, Pa: PA, kPa: PA, atm: PA, bar: PA, Hz: HZ, kHz: HZ, MHz: HZ,
  C: C, mC: C, μC: C, nC: C, V: V, mV: V, kV: V, Ω: OHM, kΩ: OHM, MΩ: OHM, T: TES, mT: TES, μT: TES, Wb: WB, mWb: WB, H: HEN, mH: HEN, F: FAR, mF: FAR, μF: FAR, nF: FAR, pF: FAR,
  L: LIT, mL: LIT, ml: LIT, M: CONC, rad: ONE, r: ONE,
  // Written without a dot between them.
  Nm: J, kgm: D(1, 1), Ns: D(1, 1, -1), Vs: WB, As: C, Ah: C, mAh: C, Ωm: mix(OHM, M, 1),
};

const per = (a: Dim, ...b: Dim[]) => b.reduce((x, y) => mix(x, y, -1), a), by = (a: Dim, ...b: Dim[]) => b.reduce((x, y) => mix(x, y, 1), a);
const SPEED = per(M, S), ACC = per(M, S, S), AREA = by(M, M), MOMENTUM = by(KG, SPEED), INERTIA = by(KG, AREA), SPIN = by(MOMENTUM, M), FIELD = per(N, C), DENSITY = per(KG, LIT), HEAT = per(J, KG, KEL), MOLAR = per(J, MOL, KEL), RATES = [per(CONC, S), per(MOL, S), per(KG, S)];
/** What a letter can be, with the unit that is shown when it can be only one thing. */
const CAN: Record<string, { is: Dim[]; unit?: string }> = {
  υ: { is: [SPEED, HZ, ...RATES], unit: 'm/s' }, v: { is: [SPEED, HZ, ...RATES], unit: 'm/s' }, u: { is: [SPEED, HZ, ...RATES, V], unit: 'm/s' },
  a: { is: [ACC, per(HZ, S), ONE, M, per(ONE, M), HZ], unit: 'm/s²' }, α: { is: [ACC, per(HZ, S), ONE, M, per(ONE, M), HZ], unit: 'm/s²' }, g: { is: [ACC, KG], unit: 'm/s²' },
  F: { is: [N, per(C, MOL)], unit: 'N' }, B: { is: [TES, N, KG] }, w: { is: [N, J, HZ, ONE] }, W: { is: [J, N, per(J, MOL)] }, m: { is: [KG, ONE, M, MOL, per(KG, MOL)], unit: 'kg' },
  T: { is: [N, S, KEL, TES] }, N: { is: [N, ONE, MOL, HZ] }, Q: { is: [J, C, per(LIT, S), per(J, MOL), KG] }, q: { is: [C, J, per(J, KG)], unit: 'C' }, I: { is: [AMP, INERTIA, per(W, AREA), by(N, S)] }, i: { is: [AMP], unit: 'A' },
  R: { is: [OHM, M, MOLAR, N] }, r: { is: [OHM, M] }, P: { is: [W, PA, MOMENTUM, N] }, p: { is: [PA, MOMENTUM, W] }, V: { is: [V, LIT, SPEED, per(LIT, MOL)] }, E: { is: [J, V, FIELD, per(J, MOL), PA, AREA] }, U: { is: [J, V] },
  L: { is: [SPIN, HEN, M, per(J, KG)] }, l: { is: [M], unit: 'm' }, d: { is: [M, DENSITY], unit: 'm' }, x: { is: [M, MOL, CONC, KG, LIT, S, ONE, J] }, h: { is: [M, by(J, S)], unit: 'm' }, H: { is: [M, J, per(J, MOL), per(AMP, M)] }, S: { is: [AREA, M, per(J, KEL), per(J, MOL, KEL)] }, A: { is: [M, AREA, KG, N, ONE, HZ, ...RATES] },
  f: { is: [HZ, M, N, ONE], unit: 'Hz' }, ω: { is: [HZ], unit: 'rad/s' }, λ: { is: [M, HZ, per(KG, M), per(J, KG)], unit: 'm' }, ρ: { is: [DENSITY, by(OHM, M)] }, t: { is: [S, KEL], unit: 's' }, Φ: { is: [WB, W, J, by(FIELD, AREA)] }, τ: { is: [by(N, M), S], unit: 'N·m' },
  '[]': { is: [CONC], unit: 'M' }, K: { is: [J, per(N, M), ONE] }, k: { is: [per(N, M), ONE, per(by(N, AREA), C, C), per(per(CONC, S), CONC), per(J, KEL)] }, D: { is: [per(N, M), M] },
  Π: { is: [per(LIT, S), PA, ONE] }, n: { is: [MOL, ONE, per(ONE, LIT), HZ, per(ONE, M)], unit: 'mol' }, C: { is: [FAR, per(J, KEL), MOLAR, HEAT, CONC, DENSITY] }, c: { is: [CONC, HEAT, MOLAR, SPEED, DENSITY, per(J, KEL)] },
};
const TWIN: Record<string, string> = { Τ: 'T', Ρ: 'P', Ε: 'E', Ν: 'N', Β: 'B', Ι: 'I', Μ: 'M', Η: 'H', Α: 'A', ν: 'f' };

/** m/s², kg·m/s, J/(kg·K): what it can mean. J/kg·K is also written for J/(kg·K). Null when a part of it is no unit. */
export function unitOf(text: string): Dim[] | null {
  const s = text.replace(/⁻/g, '-').replace(/[²³¹]/g, (c) => `^${c.normalize('NFKC')}`).replace(/\^\s*[{(]\s*(-?\d)\s*[})]/g, '^$1').replace(/\s*(?:\\cdot|[*·⋅])\s*/g, '*').replace(/\s*\/\s*/g, '/').replace(/µ/g, 'μ').replace(/\u2126/g, 'Ω').trim();
  if (!s) return null;
  const parts = [...s.matchAll(/([*/ ]?)\s*(\()?\s*([A-Za-zμΩ]+)(?:\^?(-?\d))?\s*(\))?/gy)];
  if (parts.map((m) => m[0]).join('') !== s || (s.match(/\(/g)?.length ?? 0) !== (s.match(/\)/g)?.length ?? 0)) return null;
  const read = (stay: boolean): Dim | null => {
    let out: Dim = ONE, open = false, down = false;
    for (const [i, m] of parts.entries()) {
      const u = Object.hasOwn(UNITS, m[3]) ? UNITS[m[3]] : null;
      if (!u || (m[2] && open)) return null;
      const under = m[1] === '/' || (open && down) || (stay && down && i > 0);
      if (m[1] === '/') down = true;
      out = mix(out, u, Number(m[4] ?? 1) * (under ? -1 : 1));
      if (m[2]) open = true;
      if (m[5]) { open = false; down = stay; }
      if (!open && !stay) down = false;
    }
    return out;
  };
  const all = [read(false), read(true)];
  return all.every((d): d is Dim => Boolean(d)) ? all : null;
}

const flat = (s: string) => s.replace(/\\[dt]?frac\s*\{\s*\\(?:text|mathrm|rm)\s*\{([^{}]*)\}\s*\}\s*\{\s*\\(?:text|mathrm|rm)\s*\{([^{}]*)\}\s*\}/g, '¦$1/($2)¦').replace(/\\(?:text|mathrm|rm|textrm)\s*\{\s*([^{}]*?)\s*\}/g, '¦$1¦').replace(/\\[,;:! ]|~/g, ' ').replace(/\\Omega(?![a-z])/g, 'Ω').replace(/\\mu(?![a-z])/g, 'μ').replace(/\\upsilon(?![a-z])/g, 'υ').replace(/\\omega(?![a-z])/g, 'ω').replace(/\\alpha(?![a-z])/g, 'α').replace(/\\lambda(?![a-z])/g, 'λ').replace(/\\rho(?![a-z])/g, 'ρ').replace(/\\tau(?![a-z])/g, 'τ').replace(/\\Phi(?![a-z])/g, 'Φ').replace(/\\Delta(?![a-z])\s*/g, 'Δ').replace(/\\Sigma(?![a-z])\s*/g, 'Σ').replace(/\\(?:left|right|quad|qquad)(?![a-z])/g, '');
const NUMBER = '10\\s*\\^\\s*(?:\\{\\s*[-−]?\\d+\\s*\\}|[-−]?\\d+)|\\d+(?:[.,]\\d+)?(?:\\s*(?:\\\\cdot|\\\\times|[*·⋅×])\\s*10\\s*\\^?\\s*(?:\\{\\s*[-−]?\\d+\\s*\\}|\\(\\s*[-−]?\\d+\\s*\\)|[-−]?\\d+|[⁻⁰¹²³⁴-⁹]+))?';
const VALUE = new RegExp(`^[-−+≈]?\\s*(?:${NUMBER})\\s*(\\D.*)$`, 'u');

/** The quantity named on the left: υ, Δυ, υ_1, Fολ, v_{max}. Null for a product or a word. */
const letterOf = (s: string): string | null => {
  // [HI] is a concentration, n(HI) an amount.
  if (/^\s*Δ?\s*\[[^\][]+\]\s*(?:_?\{?[\p{L}\d]+\}?)?\s*$/u.test(s)) return '[]';
  if (/^\s*Δ?n\s*(?:_\{?[\p{L}\d]+\}?)?\s*\(\s*[A-Z][^()]*(?:\([^()]*\)[^()]*)*\)\s*[\p{L}]*\s*$/u.test(s)) return 'n';
  const m = /^\s*[|∣]?\s*[ΔΣ]?(\p{L})(?:_?\{?¦?[\p{L}\d,.΄' ]*¦?\}?|\d+)'?\s*[|∣]?\s*$/u.exec(s);
  if (!m) return null;
  const rest = s.replace(/^[\s|∣]*[ΔΣ]?\p{L}/u, '').replace(/[\s|∣']+$/u, '');
  // mg, FL and Vm are products or have a meaning of their own; Fολ and υ1 are one letter.
  return !rest || /^_/.test(rest) || /^\d+$/.test(rest) || /^[α-ωά-ώ]{1,8}$/u.test(rest) && !/^[α-ω]$/u.test(rest) || /^[ABΑΒΓπ]$/u.test(rest) || /^[υvu]$/.test(m[1]) && /^(?:max|min|o|x|y)$/.test(rest) ? TWIN[m[1]] ?? m[1] : null;
};

export interface UnitDoubt { name: string; unit: string; right?: string }
/** The first unit of the line that does not suit its quantity. `letters`: what stands for a quantity in this solution. */
export function unitDoubt(line: string, head: string, letters: ReadonlySet<string>): UnitDoubt | null {
  for (const claim of flat(line).split(/\s*;\s*|,\s+(?=\S)|\s+(?:και|and|ή|or|άρα|οπότε|so)\s+/u)) {
    const bits = claim.split(/[=≈]/);
    if (bits.length < 2) continue;
    const left = (bits[0].trim() || flat(head)).replace(/^.*[:⇒⇔→]\s*/u, '').replace(/^\s*(?:(?:\p{L}{3,}|[Ωω]ς|[Αα]πό)[\s,]+)+/u, '').trim();
    const name = letterOf(left), can = name && Object.hasOwn(CAN, name) ? CAN[name] : null;
    if (!can) continue;
    for (const [i, b] of bits.slice(1).entries()) {
      const m = VALUE.exec(b.trim());
      if (!m) continue;
      const raw = m[1].replace(/[.;]\s*$/, '').replace(/\s*\([^()]*\p{L}{4,}[^()]*\)\s*$/u, '').trim(), text = raw.replace(/¦/g, '').trim();
      const is = unitOf(text);
      if (!is || is.some((d) => can.is.some((c) => same(c, d)))) continue;
      // An equilibrium constant, and the constant of a law of speed: (mol/L) to some power.
      if (/^[Kk]$/.test(name!) && is.some((d) => !d[0] && !d[3] && !d[4] && (name === 'k' || !d[2]))) continue;
      // F = 5 m: five times the mass.
      const sums = bits.slice(1, i + 1).some((q) => /\d/.test(q) && !/\p{L}/u.test(q.replace(/\\(?:cdot|times|[dt]?frac|sqrt)/g, '')));
      if (!raw.startsWith('¦') && !sums && [...text.matchAll(/\p{L}+/gu)].every((t) => [...t[0]].every((c) => letters.has(c)))) continue;
      return { name: left.replace(/¦([^¦]*)¦/g, '\\text{$1}'), unit: text, ...(can.unit ? { right: can.unit } : {}) };
    }
  }
  return null;
}
