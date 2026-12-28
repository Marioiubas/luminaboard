/**
 * The science behind the laboratory's experiments: plain functions with no drawing in them, so
 * every number a student reads on the screen can be tested (tests/lab.test.ts).
 */
const RAD = Math.PI / 180;
const R_GAS = 8.314;

/* ---------- Physics ---------- */

export interface Projectile { v0: number; angle: number; h: number; g: number }

export function projectile(p: Projectile) {
  const vx = p.v0 * Math.cos(p.angle * RAD);
  const vy = p.v0 * Math.sin(p.angle * RAD);
  const flight = (vy + Math.sqrt(vy * vy + 2 * p.g * p.h)) / p.g;
  return {
    flight,
    range: vx * flight,
    top: vy > 0 ? p.h + (vy * vy) / (2 * p.g) : p.h,
    at(t: number) {
      const s = Math.min(Math.max(t, 0), flight);
      return { x: vx * s, y: Math.max(0, p.h + vy * s - (p.g * s * s) / 2), vx, vy: vy - p.g * s };
    },
  };
}

/** A body let go, or thrown straight up (v0 > 0) or down, from a height, with no air. */
export function freeFall(h: number, v0: number, g: number, m = 1) {
  const flight = (v0 + Math.sqrt(v0 * v0 + 2 * g * h)) / g;
  return {
    flight,
    top: v0 > 0 ? h + (v0 * v0) / (2 * g) : h,
    /** How fast it is just before it touches the ground. */
    impact: Math.sqrt(v0 * v0 + 2 * g * h),
    energy: m * g * h + (m * v0 * v0) / 2,
    at(t: number) {
      const s = Math.min(Math.max(t, 0), flight);
      const y = Math.max(0, h + v0 * s - (g * s * s) / 2);
      const v = v0 - g * s;
      return { y, v, U: m * g * y, K: (m * v * v) / 2 };
    },
  };
}

/** The elliptic functions sn, cn, dn (arithmetic-geometric mean), and the quarter of their period. */
function jacobi(k: number) {
  const a = [1], c = [k];
  let b = Math.sqrt(1 - k * k);
  for (let i = 0; i < 12 && Math.abs(c[i]) > 1e-15; i++) {
    a.push((a[i] + b) / 2);
    c.push((a[i] - b) / 2);
    b = Math.sqrt(a[i] * b);
  }
  const n = a.length - 1;
  return {
    quarter: Math.PI / (2 * a[n]),
    sn(u: number) {
      let phi = 2 ** n * a[n] * u;
      for (let i = n; i > 0; i--) phi = (phi + Math.asin((c[i] / a[i]) * Math.sin(phi))) / 2;
      return Math.sin(phi);
    },
  };
}

/**
 * A simple pendulum let go at rest from an angle (degrees). Exact at every angle; `small` is the
 * period of the school formula, which holds for small ones.
 */
export function pendulum(L: number, angle: number, g: number, m = 1) {
  const start = angle * RAD;
  const k = Math.sin(start / 2);
  const w0 = Math.sqrt(g / L);
  const J = jacobi(k);
  const period = (4 * J.quarter) / w0;
  const rise = (th: number) => L * (1 - Math.cos(th));
  const fastest = Math.sqrt(2 * g * rise(start));
  return {
    period,
    small: (2 * Math.PI) / w0,
    fastest,
    energy: m * g * rise(start),
    at(t: number) {
      const th = 2 * Math.asin(k * J.sn(w0 * t + J.quarter));
      const phase = (((t / period) % 1) + 1) % 1;
      const v = Math.sqrt(Math.max(0, 2 * g * (rise(start) - rise(th)))) * (phase < 0.5 ? -1 : 1);
      return { angle: th / RAD, h: rise(th), v, U: m * g * rise(th), K: (m * v * v) / 2, tension: m * g * Math.cos(th) + (m * v * v) / L };
    },
  };
}

/** A body going round at a steady speed. `cut`: the moment the string is cut, after which it goes straight on. */
export function circular(r: number, v: number, m = 1) {
  const omega = v / r;
  const a = (v * v) / r;
  const round = (t: number) => ({ x: r * Math.cos(omega * t), y: r * Math.sin(omega * t), vx: -v * Math.sin(omega * t), vy: v * Math.cos(omega * t) });
  return {
    omega, a,
    period: (2 * Math.PI) / omega,
    frequency: omega / (2 * Math.PI),
    force: m * a,
    at(t: number, cut = Infinity) {
      if (t <= cut) return round(t);
      const q = round(cut);
      return { ...q, x: q.x + q.vx * (t - cut), y: q.y + q.vy * (t - cut) };
    },
  };
}

/** Head-on collision; e = 1 elastic, e = 0 the bodies stay together. */
export function collide(m1: number, u1: number, m2: number, u2: number, e: number) {
  const p = m1 * u1 + m2 * u2;
  const v1 = (p + m2 * e * (u2 - u1)) / (m1 + m2);
  const v2 = (p + m1 * e * (u1 - u2)) / (m1 + m2);
  const before = (m1 * u1 * u1 + m2 * u2 * u2) / 2;
  const after = (m1 * v1 * v1 + m2 * v2 * v2) / 2;
  return { v1, v2, momentum: p, before, after, lost: Math.max(0, before - after) };
}

/** A body left at rest on a slope. */
export function incline(m: number, angle: number, muStatic: number, muKinetic: number, g = 10) {
  const mk = Math.min(muKinetic, muStatic);
  const w = m * g;
  const along = w * Math.sin(angle * RAD);
  const normal = w * Math.cos(angle * RAD);
  const maxStatic = muStatic * normal;
  const slides = along > maxStatic + 1e-9;
  const friction = slides ? mk * normal : along;
  return { w, along, normal, maxStatic, friction, slides, a: slides ? (along - friction) / m : 0, critical: Math.atan(muStatic) / RAD };
}

/** Body on a spring, let go at rest from x = A. b = 0 is simple harmonic motion. */
export function oscillator(D: number, m: number, b: number, A: number) {
  const w0 = Math.sqrt(D / m);
  const L = b / (2 * m);
  const w = Math.sqrt(Math.max(1e-9, w0 * w0 - L * L));
  return {
    period: (2 * Math.PI) / w,
    omega: w,
    energy0: (D * A * A) / 2,
    at(t: number) {
      const k = Math.exp(-L * t);
      const x = A * k * (Math.cos(w * t) + (L / w) * Math.sin(w * t));
      const v = -A * k * ((w0 * w0) / w) * Math.sin(w * t);
      return { x, v, a: (-D * x - b * v) / m, U: (D * x * x) / 2, K: (m * v * v) / 2, envelope: A * k };
    },
  };
}

/** Two equal waves on a string that travel in opposite directions, and their sum. */
export function waves(A: number, f: number, wavelength: number) {
  const k = (2 * Math.PI) / wavelength;
  const w = 2 * Math.PI * f;
  return {
    speed: wavelength * f,
    right: (x: number, t: number) => A * Math.sin(w * t - k * x),
    left: (x: number, t: number) => A * Math.sin(w * t + k * x),
    standing: (x: number, t: number) => 2 * A * Math.cos(k * x) * Math.sin(w * t),
    /** Where the string never moves: x = (2N+1)λ/4. */
    nodes: (length: number) => {
      const out: number[] = [];
      for (let x = wavelength / 4; x <= length + 1e-9; x += wavelength / 2) out.push(x);
      return out;
    },
  };
}

export function refraction(n1: number, n2: number, angle: number) {
  const s = (n1 / n2) * Math.sin(angle * RAD);
  const critical = n1 > n2 ? Math.asin(n2 / n1) / RAD : null;
  return { critical, total: s > 1, out: s > 1 ? null : Math.asin(Math.min(1, s)) / RAD };
}

export function circuit(E: number, r: number, r1: number, r2: number, parallel: boolean) {
  const outer = parallel ? (r1 * r2) / (r1 + r2) : r1 + r2;
  const I = E / (outer + r);
  const V = I * outer;
  const i1 = parallel ? V / r1 : I;
  const i2 = parallel ? V / r2 : I;
  return { outer, I, V, i1, i2, v1: i1 * r1, v2: i2 * r2, p1: i1 * i1 * r1, p2: i2 * i2 * r2 };
}

/** n in mol, T in K, V in litres; p in atm. */
export function idealGas(n: number, T: number, V: number, molarMass: number) {
  return {
    p: (n * 0.082 * T) / V,
    rms: Math.sqrt((3 * R_GAS * T) / (molarMass / 1000)),
    kinetic: (3 / 2) * 1.38e-23 * T,
  };
}

/* ---------- Mathematics ---------- */

export type Fn = (x: number) => number;

/** Slope of the tangent, by central difference. NaN at a corner or a gap. */
export function slope(f: Fn, x: number): number {
  const h = 1e-5 * Math.max(1, Math.abs(x));
  const l = (f(x) - f(x - h)) / h;
  const r = (f(x + h) - f(x)) / h;
  if (!Number.isFinite(l) || !Number.isFinite(r) || Math.abs(l - r) > 1e-2 * Math.max(1, Math.abs(l), Math.abs(r))) return NaN;
  return (f(x + h) - f(x - h)) / (2 * h);
}

export type SumKind = 'left' | 'right' | 'mid';

export function riemann(f: Fn, a: number, b: number, n: number, kind: SumKind) {
  const dx = (b - a) / n;
  const bars = Array.from({ length: n }, (_, i) => {
    const x = a + i * dx;
    return { x, h: f(kind === 'left' ? x : kind === 'right' ? x + dx : x + dx / 2) };
  });
  return { dx, bars, sum: bars.reduce((s, q) => s + q.h * dx, 0) };
}

/** Definite integral (Simpson). Pieces that cancel give 0, not −1,16·10⁻¹⁶. */
export function integral(f: Fn, a: number, b: number): number {
  const n = 1000;
  const h = (b - a) / n;
  let s = f(a) + f(b), size = Math.abs(s);
  for (let i = 1; i < n; i++) { const v = f(a + i * h) * (i % 2 ? 4 : 2); s += v; size += Math.abs(v); }
  return Math.abs(s) <= size * 1e-13 ? 0 : (s * h) / 3;
}

export type ConicKind = 'circle' | 'ellipse' | 'parabola' | 'hyperbola';

/** Focal distance γ and eccentricity ε for semi-axes α, β (α ≥ β for the ellipse). */
export function conic(kind: ConicKind, a: number, b: number) {
  if (kind === 'circle') return { c: 0, e: 0 };
  if (kind === 'parabola') return { c: a / 2, e: 1 };
  const c = kind === 'ellipse' ? Math.sqrt(Math.max(0, a * a - b * b)) : Math.sqrt(a * a + b * b);
  return { c, e: c / a };
}

/* ---------- Computer science ---------- */

export type SortKind = 'bubble' | 'selection' | 'insertion';
export interface SortStep {
  a: number[];
  /** The two places being compared or swapped. */
  at: number[];
  swap: boolean;
  /** Places from … to (inclusive) already in their final order. */
  done: [number, number];
  compares: number;
  moves: number;
  /** Line of the algorithm (see SORT_CODE). */
  line: number;
}

/** The same mixed-up numbers for everyone who sees a lesson with this seed. */
export function mixedNumbers(seed: number, n: number): number[] {
  let s = seed * 7919 + 13;
  return Array.from({ length: n }, () => { s = (s * 1103515245 + 12345) % 2147483648; return 5 + (Math.floor(s / 65536) % 95); });
}

export function sortSteps(input: number[], kind: SortKind): SortStep[] {
  const a = [...input];
  const n = a.length;
  const out: SortStep[] = [];
  let compares = 0;
  let moves = 0;
  let done: [number, number] = [0, -1];
  const log = (at: number[], swap: boolean, line: number) => out.push({ a: [...a], at, swap, done, compares, moves, line });
  const swap = (i: number, j: number) => {
    [a[i], a[j]] = [a[j], a[i]];
    moves++;
  };
  log([], false, 0);
  if (kind === 'bubble') {
    // As in the school book: each pass carries the smallest to the front.
    for (let i = 1; i < n; i++) {
      for (let j = n - 1; j >= i; j--) {
        compares++;
        log([j - 1, j], false, 2);
        if (a[j - 1] > a[j]) {
          swap(j - 1, j);
          log([j - 1, j], true, 3);
        }
      }
      done = [0, i - 1];
    }
  } else if (kind === 'selection') {
    for (let i = 0; i < n - 1; i++) {
      let min = i;
      for (let j = i + 1; j < n; j++) {
        compares++;
        log([min, j], false, 3);
        if (a[j] < a[min]) min = j;
      }
      if (min !== i) swap(i, min);
      done = [0, i];
      log([i, min], true, 5);
    }
  } else {
    for (let i = 1; i < n; i++) {
      for (let j = i; j > 0; j--) {
        compares++;
        log([j - 1, j], false, 2);
        if (a[j - 1] <= a[j]) break;
        swap(j - 1, j);
        log([j - 1, j], true, 3);
      }
    }
  }
  done = [0, n - 1];
  log([], false, 0);
  return out;
}

export interface SearchStep { lo: number; hi: number; mid: number; found: boolean }

/** The places looked at. For binary search `a` must be sorted. */
export function searchSteps(a: number[], key: number, binary: boolean): SearchStep[] {
  const out: SearchStep[] = [];
  let lo = 0;
  let hi = a.length - 1;
  while (lo <= hi) {
    const mid = binary ? Math.floor((lo + hi) / 2) : lo;
    const found = a[mid] === key;
    out.push({ lo, hi, mid, found });
    if (found) break;
    if (!binary || a[mid] < key) lo = mid + 1;
    else hi = mid - 1;
  }
  return out;
}

/* ---------- Chemistry ---------- */

export interface Titration { acid: 'strong' | 'weak'; ca: number; va: number; cb: number; ka: number }

/** pH after adding vb mL of NaOH, from the charge balance (25 °C, Kw = 10⁻¹⁴). */
export function titrationPh(t: Titration, vb: number): number {
  const v = t.va + vb;
  const acid = (t.ca * t.va) / v;
  const na = (t.cb * vb) / v;
  let lo = 0;
  let hi = 14;
  for (let i = 0; i < 60; i++) {
    const pH = (lo + hi) / 2;
    const h = 10 ** -pH;
    const minus = 1e-14 / h + (t.acid === 'strong' ? acid : (acid * t.ka) / (t.ka + h));
    if (h + na > minus) lo = pH;
    else hi = pH;
  }
  return (lo + hi) / 2;
}

export const equivalenceVolume = (t: Titration): number => (t.ca * t.va) / t.cb;

/** N₂O₄ ⇌ 2NO₂, ΔH = +57.2 kJ: Kc at a temperature in K (4.6·10⁻³ at 298 K). */
export const nitrogenKc = (T: number): number => 4.6e-3 * Math.exp((-57200 / R_GAS) * (1 / T - 1 / 298));

/** Moles at equilibrium, from any starting mixture in V litres. */
export function nitrogenEquilibrium(n2o4: number, no2: number, V: number, T: number) {
  const k = nitrogenKc(T);
  // x mol of N₂O₄ react: (no2+2x)² / ((n2o4−x)·V) = K
  const total = 2 * n2o4 + no2;
  // y = moles of NO₂: y² = K·V·(total − y)/2
  const y = (-(k * V) / 2 + Math.sqrt((k * V) ** 2 / 4 + 2 * k * V * total)) / 2;
  return { no2: y, n2o4: (total - y) / 2, k };
}

export const nitrogenQ = (n2o4: number, no2: number, V: number): number => (n2o4 > 1e-12 ? (no2 / V) ** 2 / (n2o4 / V) : Infinity);

/** First-order A → B. Ea in kJ/mol; k is 0.05 s⁻¹ at 298 K and 60 kJ/mol. */
export function reactionRate(c0: number, T: number, Ea: number) {
  const k = 0.05 * Math.exp((-(Ea * 1000) / R_GAS) / T + 60000 / R_GAS / 298);
  return { k, half: Math.LN2 / k, a: (t: number) => c0 * Math.exp(-k * t), rate: (t: number) => k * c0 * Math.exp(-k * t) };
}

/** Electrons in shells K, L, M, N for the first twenty elements. */
export function shells(electrons: number): number[] {
  const out: number[] = [];
  let left = electrons;
  for (const max of [2, 8, 8, 2]) {
    if (left <= 0) break;
    out.push(Math.min(max, left));
    left -= max;
  }
  return out;
}

/** Atoms of each element in a formula such as Ca(OH)2. */
export function atomsIn(formula: string): Record<string, number> {
  const stack: Array<Record<string, number>> = [{}];
  // [element or bracket, how many]
  for (const [, el, open, close, count] of formula.matchAll(/(?:([A-Z][a-z]?)|(\()|(\)))(\d*)/g)) {
    if (open) {
      stack.push({});
      continue;
    }
    const times = Number(count || 1);
    const add = close ? stack.pop()! : { [el]: 1 };
    const top = stack[stack.length - 1];
    for (const [k, v] of Object.entries(add)) top[k] = (top[k] ?? 0) + v * times;
  }
  return stack[0];
}

export interface Reaction { left: string[]; right: string[]; answer: number[] }

export const REACTIONS: Reaction[] = [
  { left: ['H2', 'O2'], right: ['H2O'], answer: [2, 1, 2] },
  { left: ['N2', 'H2'], right: ['NH3'], answer: [1, 3, 2] },
  { left: ['Na', 'Cl2'], right: ['NaCl'], answer: [2, 1, 2] },
  { left: ['CH4', 'O2'], right: ['CO2', 'H2O'], answer: [1, 2, 1, 2] },
  { left: ['Zn', 'HCl'], right: ['ZnCl2', 'H2'], answer: [1, 2, 1, 1] },
  { left: ['Al', 'HCl'], right: ['AlCl3', 'H2'], answer: [2, 6, 2, 3] },
  { left: ['Ca(OH)2', 'HNO3'], right: ['Ca(NO3)2', 'H2O'], answer: [1, 2, 1, 2] },
  { left: ['H2SO4', 'NaOH'], right: ['Na2SO4', 'H2O'], answer: [1, 2, 1, 2] },
  { left: ['Fe', 'O2'], right: ['Fe2O3'], answer: [4, 3, 2] },
  { left: ['C3H8', 'O2'], right: ['CO2', 'H2O'], answer: [1, 5, 3, 4] },
];

export function balanceOf(r: Reaction, coeff: number[]) {
  const side = (formulas: string[], from: number) => {
    const sum: Record<string, number> = {};
    formulas.forEach((f, i) => {
      for (const [el, n] of Object.entries(atomsIn(f))) sum[el] = (sum[el] ?? 0) + n * coeff[from + i];
    });
    return sum;
  };
  const left = side(r.left, 0);
  const right = side(r.right, r.left.length);
  const balanced = Object.keys(left).every((el) => left[el] === right[el]);
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
  return { left, right, balanced, smallest: balanced && coeff.reduce(gcd) === 1 };
}

/* ---------- Biology ---------- */

const CODON_ROWS = 'FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG';
const BASES = 'UCAG';

export const AMINO: Record<string, { code: string; el: string; en: string }> = {
  F: { code: 'Phe', el: 'φαινυλαλανίνη', en: 'phenylalanine' },
  L: { code: 'Leu', el: 'λευκίνη', en: 'leucine' },
  S: { code: 'Ser', el: 'σερίνη', en: 'serine' },
  Y: { code: 'Tyr', el: 'τυροσίνη', en: 'tyrosine' },
  C: { code: 'Cys', el: 'κυστεΐνη', en: 'cysteine' },
  W: { code: 'Trp', el: 'τρυπτοφάνη', en: 'tryptophan' },
  P: { code: 'Pro', el: 'προλίνη', en: 'proline' },
  H: { code: 'His', el: 'ιστιδίνη', en: 'histidine' },
  Q: { code: 'Gln', el: 'γλουταμίνη', en: 'glutamine' },
  R: { code: 'Arg', el: 'αργινίνη', en: 'arginine' },
  I: { code: 'Ile', el: 'ισολευκίνη', en: 'isoleucine' },
  M: { code: 'Met', el: 'μεθειονίνη', en: 'methionine' },
  T: { code: 'Thr', el: 'θρεονίνη', en: 'threonine' },
  N: { code: 'Asn', el: 'ασπαραγίνη', en: 'asparagine' },
  K: { code: 'Lys', el: 'λυσίνη', en: 'lysine' },
  V: { code: 'Val', el: 'βαλίνη', en: 'valine' },
  A: { code: 'Ala', el: 'αλανίνη', en: 'alanine' },
  D: { code: 'Asp', el: 'ασπαρτικό οξύ', en: 'aspartic acid' },
  E: { code: 'Glu', el: 'γλουταμινικό οξύ', en: 'glutamic acid' },
  G: { code: 'Gly', el: 'γλυκίνη', en: 'glycine' },
  '*': { code: '■', el: 'λήξη', en: 'stop' },
};

export function aminoOf(codon: string): string {
  const [a, b, c] = [...codon].map((x) => BASES.indexOf(x));
  return CODON_ROWS[a * 16 + b * 4 + c];
}

const PAIR: Record<string, string> = { A: 'T', T: 'A', G: 'C', C: 'G' };

/** From the coding strand (5΄→3΄): the template, the mRNA and the peptide from the first AUG. */
export function express(coding: string) {
  const template = [...coding].map((b) => PAIR[b]).join('');
  const mrna = coding.replace(/T/g, 'U');
  const start = mrna.indexOf('AUG');
  const peptide: Array<{ codon: string; amino: string; at: number }> = [];
  let stopped = false;
  if (start >= 0) {
    for (let i = start; i + 3 <= mrna.length; i += 3) {
      const codon = mrna.slice(i, i + 3);
      const amino = aminoOf(codon);
      peptide.push({ codon, amino, at: i });
      if (amino === '*') {
        stopped = true;
        break;
      }
    }
  }
  return { template, mrna, start, peptide, stopped };
}

export type MutationKind = 'none' | 'silent' | 'missense' | 'nonsense' | 'longer' | 'no-start' | 'outside';

/** What one changed base does to the peptide. */
export function mutationKind(original: string, changed: string): MutationKind {
  if (original === changed) return 'none';
  const a = express(original);
  const b = express(changed);
  if (b.start !== a.start) return 'no-start';
  const pa = a.peptide.map((x) => x.amino).join('');
  const pb = b.peptide.map((x) => x.amino).join('');
  if (pa === pb) return a.mrna.slice(a.start, a.start + 3 * pa.length) === b.mrna.slice(a.start, a.start + 3 * pa.length) ? 'outside' : 'silent';
  if (pb.length < pa.length) return 'nonsense';
  // The stop codon now stands for an amino acid: translation runs on.
  return pa.endsWith('*') && pb[pa.length - 1] !== '*' ? 'longer' : 'missense';
}

export const ENZYMES = {
  amylase: { bestT: 37, bestPh: 6.8, km: 2 },
  pepsin: { bestT: 37, bestPh: 2, km: 1.5 },
  trypsin: { bestT: 37, bestPh: 8, km: 1 },
} as const;
export type EnzymeId = keyof typeof ENZYMES;

/** Speed of the reaction as a share (0–1) of the fastest this enzyme can go. */
export function enzymeRate(id: EnzymeId, T: number, pH: number, substrate: number): number {
  const e = ENZYMES[id];
  // Speeds up with heat, then collapses as the protein unfolds; 3.65° puts the top at bestT.
  const heat = (t: number) => 2 ** ((t - e.bestT) / 10) / (1 + Math.exp((t - (e.bestT + 3.65)) / 2));
  const fT = Math.min(1, heat(T) / heat(e.bestT));
  const fP = Math.exp(-((pH - e.bestPh) ** 2) / 2.2);
  return fT * fP * (substrate / (e.km + substrate));
}

export interface Culture { doubling: number; lag: number; capacity: number; start: number; continuous: boolean; suits: number }

/** Living cells in a culture at hour t: lag, exponential, stationary, then death. */
export function culture(c: Culture, t: number): number {
  if (c.suits <= 0.02) return c.start * Math.exp(-t / 12);
  const mu = (Math.LN2 / c.doubling) * c.suits;
  const lag = c.lag / Math.sqrt(c.suits);
  const s = Math.max(0, t - lag);
  const grown = c.capacity / (1 + (c.capacity / c.start - 1) * Math.exp(-mu * s));
  if (c.continuous) return grown;
  const full = lag + Math.log(99 * (c.capacity / c.start)) / mu;
  const death = full + 8;
  return t > death ? grown * Math.exp(-(t - death) / 10) : grown;
}

/** One generation with selection: share of the resistant form after survivors reproduce. */
export function select(share: number, fitResistant: number, fitOther: number): number {
  const mean = share * fitResistant + (1 - share) * fitOther;
  return mean > 0 ? (share * fitResistant) / mean : share;
}
