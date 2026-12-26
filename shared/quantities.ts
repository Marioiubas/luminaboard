/**
 * Numbers with units: «72 km/h», «9,81 m/s²», «3·10⁸ m/s», «20 μέτρα ανά δευτερόλεπτο», brought to SI
 * so they can be compared, with their dimensions so a wrong kind of unit is noticed.
 */
/** Dimension exponents: length, mass, time, current, temperature, amount, money. */
export type Dim = [number, number, number, number, number, number, number];
interface Unit {
  factor: number;
  dim: Dim;
}
const D = (l = 0, m = 0, t = 0, i = 0, k = 0, n = 0, c = 0): Dim => [l, m, t, i, k, n, c];

const BASE: Record<string, Unit> = {
  m: { factor: 1, dim: D(1) },
  g: { factor: 1e-3, dim: D(0, 1) },
  s: { factor: 1, dim: D(0, 0, 1) },
  A: { factor: 1, dim: D(0, 0, 0, 1) },
  K: { factor: 1, dim: D(0, 0, 0, 0, 1) },
  mol: { factor: 1, dim: D(0, 0, 0, 0, 0, 1) },
  N: { factor: 1, dim: D(1, 1, -2) },
  J: { factor: 1, dim: D(2, 1, -2) },
  W: { factor: 1, dim: D(2, 1, -3) },
  Pa: { factor: 1, dim: D(-1, 1, -2) },
  C: { factor: 1, dim: D(0, 0, 1, 1) },
  V: { factor: 1, dim: D(2, 1, -3, -1) },
  Ω: { factor: 1, dim: D(2, 1, -3, -2) },
  ohm: { factor: 1, dim: D(2, 1, -3, -2) },
  Hz: { factor: 1, dim: D(0, 0, -1) },
  F: { factor: 1, dim: D(-2, -1, 4, 2) },
  T: { factor: 1, dim: D(0, 1, -2, -1) },
  H: { factor: 1, dim: D(2, 1, -2, -2) },
  Wb: { factor: 1, dim: D(2, 1, -2, -1) },
  L: { factor: 1e-3, dim: D(3) },
  l: { factor: 1e-3, dim: D(3) },
  h: { factor: 3600, dim: D(0, 0, 1) },
  min: { factor: 60, dim: D(0, 0, 1) },
  d: { factor: 86400, dim: D(0, 0, 1) },
  yr: { factor: 31557600, dim: D(0, 0, 1) },
  eV: { factor: 1.602176634e-19, dim: D(2, 1, -2) },
  cal: { factor: 4.184, dim: D(2, 1, -2) },
  atm: { factor: 101325, dim: D(-1, 1, -2) },
  bar: { factor: 1e5, dim: D(-1, 1, -2) },
  '%': { factor: 0.01, dim: D() },
  rad: { factor: 1, dim: D() },
  dm: { factor: 0.1, dim: D(1) },
  dL: { factor: 1e-4, dim: D(3) },
  '°': { factor: Math.PI / 180, dim: D() },
};
/** Only after a number that was typed: in a formula, M is a name. */
const TYPED: Record<string, Unit> = {
  M: { factor: 1000, dim: D(-3, 0, 0, 0, 0, 1) },
  '€': { factor: 1, dim: D(0, 0, 0, 0, 0, 0, 1) },
  'τ.μ': { factor: 1, dim: D(2) },
  'τ.εκ': { factor: 1e-4, dim: D(2) },
  'τ.χλμ': { factor: 1e6, dim: D(2) },
  'κ.μ': { factor: 1, dim: D(3) },
  'κ.εκ': { factor: 1e-6, dim: D(3) },
};
/** Greek spellings seen in Λύκειο answers. */
const ALIASES: Record<string, string> = {
  μ: 'm', // a lone «μ» in a unit slot is used for metres in some notes; prefix μ is handled below
  χλμ: 'km',
  εκ: 'cm',
  χιλ: 'mm',
  δ: 's',
  sec: 's',
  ώρα: 'h',
  kgr: 'kg',
  κιλά: 'kg',
  γρ: 'g',
  ohms: 'ohm',
  όμ: 'ohm',
  μέτρα: 'm',
  μέτρο: 'm',
  μέτρων: 'm',
  χιλιόμετρα: 'km',
  δευτερόλεπτα: 's',
  δευτερόλεπτο: 's',
  δευτερολέπτου: 's',
  δευτ: 's',
  ημέρες: 'd',
  ημέρα: 'd',
  days: 'd',
  day: 'd',
  έτη: 'yr',
  έτος: 'yr',
  χρόνια: 'yr',
  years: 'yr',
  year: 'yr',
  λεπτά: 'min',
  λεπτό: 'min',
  ώρες: 'h',
  γραμμάρια: 'g',
  κιλό: 'kg',
  Νιούτον: 'N',
  νιούτον: 'N',
  Τζάουλ: 'J',
  τζάουλ: 'J',
  βατ: 'W',
  βολτ: 'V',
  αμπέρ: 'A',
  μοίρες: '°',
  metres: 'm',
  meters: 'm',
  metre: 'm',
  meter: 'm',
  seconds: 's',
  second: 's',
  minutes: 'min',
  hours: 'h',
  hour: 'h',
  newtons: 'N',
  newton: 'N',
  joules: 'J',
  joule: 'J',
  watts: 'W',
  watt: 'W',
  volts: 'V',
  volt: 'V',
  degrees: '°',
  '°C': 'K', // differences only: a temperature change in °C equals the same change in K
  oC: 'K',
  εκατοστά: 'cm',
  εκατοστόμετρα: 'cm',
  χιλιοστά: 'mm',
  χιλιόμετρο: 'km',
  χμ: 'km',
  χιλιόγραμμα: 'kg',
  χιλιόγραμμο: 'kg',
  χλγρ: 'kg',
  χλγ: 'kg',
  γραμμάριο: 'g',
  gr: 'g',
  λίτρα: 'L',
  λίτρο: 'L',
  λίτρων: 'L',
  lt: 'L',
  liters: 'L',
  litres: 'L',
  mlt: 'mL',
  ευρώ: '€',
  euro: '€',
  euros: '€',
  EUR: '€',
  πασκάλ: 'Pa',
  pascal: 'Pa',
  κουλόμπ: 'C',
  coulomb: 'C',
  Cb: 'C',
  ampere: 'A',
  amperes: 'A',
  βάτ: 'W',
  ωμ: 'ohm',
  τέσλα: 'T',
  tesla: 'T',
  βέμπερ: 'Wb',
  weber: 'Wb',
  χερτζ: 'Hz',
  hertz: 'Hz',
  κέλβιν: 'K',
  kelvin: 'K',
  μολ: 'mol',
  moles: 'mol',
  mole: 'mol',
  ακτίνια: 'rad',
  μοίρα: '°',
  μοιρών: '°',
  º: '°',
  λεπτών: 'min',
  ωρών: 'h',
  δευτερολέπτων: 's',
  χιλιομέτρων: 'km',
};
const plainWord = (w: string) => w.normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase();
/** The same words without accents, in capitals or small letters. */
const SPELLED = new Map(Object.entries(ALIASES).filter(([w]) => w.length > 2).map(([w, u]) => [plainWord(w), u]));
SPELLED.set('ohm', 'ohm');
/** «νανόμετρα», «μιλιαμπέρ», «μικροκουλόμπ». */
const SPOKEN: Record<string, string> = { νανο: 'n', μικρο: 'μ', μιλι: 'm', χιλιοστο: 'm', κιλο: 'k', χιλιο: 'k', μεγα: 'M', πικο: 'p' };
/** Greek capitals that look like Latin ones: «20 Ν». */
const LOOKS: Record<string, string> = { Α: 'A', Κ: 'K', Μ: 'M', Ν: 'N', Τ: 'T', Η: 'H', κ: 'k' };
const PREFIX: Record<string, number> = { G: 1e9, M: 1e6, k: 1e3, h: 1e2, c: 1e-2, m: 1e-3, μ: 1e-6, u: 1e-6, n: 1e-9, p: 1e-12 };

function lookupUnit(sym: string, typed: boolean): Unit | null {
  const s = ALIASES[sym] ?? (sym.length > 2 ? SPELLED.get(plainWord(sym)) : undefined) ?? sym.replace(/[ΑΚΜΝΤΗκ]/g, (c) => LOOKS[c]);
  if (BASE[s]) return BASE[s];
  if (typed) { const t = TYPED[sym.replace(/\.$/, '')] ?? TYPED[s] ?? (s === 'mM' ? { factor: 1, dim: TYPED.M.dim } : undefined); if (t) return t;
    const w = plainWord(s), k = Object.keys(SPOKEN).find((p) => w.startsWith(p) && w.length > p.length + 1);
    if (k) { const u = lookupUnit(w.slice(k.length), false); if (u) return { factor: u.factor * PREFIX[SPOKEN[k]], dim: u.dim }; }
    // «1,5 KW», «2 Kg» (a K alone is kelvin).
    if (/^K./.test(s)) { const u = lookupUnit(`k${s.slice(1)}`, false); if (u) return u; } }
  // A prefix only on a real unit symbol: "km", "mA", "μF", "kWh" is handled as kW·h by the parser.
  for (const [p, f] of Object.entries(PREFIX)) {
    if (s.startsWith(p) && s.length > p.length && BASE[s.slice(p.length)]) {
      const u = BASE[s.slice(p.length)];
      return { factor: u.factor * f, dim: u.dim };
    }
  }
  return null;
}

/** "km/h", "m/s^2", "kg·m/s²", "N m", "m s^-1", "J/(kg·K)". null when it isn't a unit. */
export function parseUnit(raw: string, typed = false): Unit | null {
  let s = raw.trim().replace(/\s+(?:ανά|ανα|per|το|στο)\s+/giu, '/').replace(/²/g, '^2').replace(/³/g, '^3').replace(/⁻¹/g, '^-1').replace(/[·⋅*×]/g, ' ').replace(/\s*\^\s*/g, '^');
  if (!s) return { factor: 1, dim: D() };
  if (s.length > 40) return null;
  s = s.replace(/\(([^()]*)\)/g, (_m, inner: string) => inner.replace(/\s+/g, '~')); // J/(kg K): keep the group under the slash
  let factor = 1;
  const dim = D();
  const parts = s.split('/');
  for (let pi = 0; pi < parts.length; pi++) {
    const sign = pi === 0 ? 1 : -1;
    const words = parts[pi].split(/[\s~]+/).filter(Boolean);
    if (!words.length && pi > 0) return null;
    for (const w of words) {
      const m = /^([^\^\d-]+)(?:\^?(-?\d+))?$/.exec(w);
      if (!m) return null;
      const whole = lookupUnit(m[1], typed);
      // «10 kgm2», «5 Ns»: two units with nothing between them, and the power is of the last.
      const two = !whole && typed ? /^(kg|N|J|W|kW|A|mA|C|V|T|Pa)(m|s|h|K|A)$/.exec(m[1]) : null;
      if (!whole && !two) return null;
      for (const [u, n] of two ? [[lookupUnit(two[1], typed)!, 1], [lookupUnit(two[2], typed)!, Number(m[2] ?? 1)]] as const : [[whole!, Number(m[2] ?? 1)]] as const) {
        const p = n * sign;
        factor *= Math.pow(u.factor, p);
        for (let k = 0; k < 7; k++) dim[k] += u.dim[k] * p;
      }
    }
  }
  return { factor, dim };
}

export const sameDim = (a: Dim, b: Dim) => a.every((v, i) => v === b[i]);

export interface Quantity {
  value: number;
  unit: string;
  si: number;
  dim: Dim;
}

/** "9,81 m/s²", "3·10^8 m/s", "1.5e-3 A", "−4", "2,5 χλμ". null when it isn't a number (with a unit). */
export function parseQuantity(raw: string): Quantity | null {
  const s = raw
    .trim()
    .replace(/[−–]/g, '-')
    .replace(/(\d)[\s.](?=\d{3}(?!\d))/g, (m, d: string, off: number, all: string) => (/,\d/.test(all) ? d : m)) // 1.000,5 → 1000,5
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/\s*[x×·*]\s*10\s*\^\s*\(?\s*(-?\d+)\s*\)?/g, 'e$1')
    .replace(/\s*[x×·*]\s*10([⁻]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+)/g, (_m, sup: string) => `e${supToNum(sup)}`)
    .replace(/[=≈]\s*/g, '')
    .replace(/\.$/, '');
  const m = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\s*(.*)$/i.exec(s);
  if (!m) return null;
  const value = Number(m[1]);
  if (!Number.isFinite(value)) return null;
  const unitText = m[2].trim();
  const u = parseUnit(unitText, true);
  if (!u) return null;
  return { value, unit: unitText, si: value * u.factor, dim: u.dim };
}

function supToNum(sup: string): string {
  const map: Record<string, string> = { '⁻': '-', '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9' };
  return [...sup].map((c) => map[c] ?? '').join('');
}

