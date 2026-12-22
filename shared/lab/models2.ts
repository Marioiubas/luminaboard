/**
 * The science behind the second set of experiments. Like models.ts: plain functions, no drawing,
 * so every number on the screen can be tested (tests/lab2.test.ts).
 */
const RAD = Math.PI / 180;

/* ---------- Physics ---------- */

/** Straight-line motion with constant acceleration. */
export function motion(x0: number, v0: number, a: number) {
  return {
    x: (t: number) => x0 + v0 * t + (a * t * t) / 2,
    v: (t: number) => v0 + a * t,
    /** When it stops for a moment, if it does. */
    turn: a !== 0 && -v0 / a > 0 ? -v0 / a : null,
    /** Road covered, which is not the displacement when it turns back. */
    path(t: number) {
      const s = (q: number) => v0 * q + (a * q * q) / 2;
      const at = a !== 0 ? -v0 / a : -1;
      return at > 0 && at < t ? Math.abs(s(at)) + Math.abs(s(t) - s(at)) : Math.abs(s(t));
    },
  };
}

export const EARTH = { GM: 3.986e14, R: 6.371e6 };

/** A body thrown sideways from height h (km) with speed v (km/s), round a planet without air. */
export function orbit(hKm: number, vKms: number, GM = EARTH.GM, R = EARTH.R) {
  const r0 = R + hKm * 1000;
  const v0 = vKms * 1000;
  const circular = Math.sqrt(GM / r0);
  const escape = Math.sqrt((2 * GM) / r0);
  const energy = (v0 * v0) / 2 - GM / r0;
  const L = r0 * v0;
  const e = Math.sqrt(Math.max(0, 1 + (2 * energy * L * L) / (GM * GM)));
  const a = energy < 0 ? -GM / (2 * energy) : Infinity;
  const other = energy < 0 ? 2 * a - r0 : Infinity;
  const kind: 'falls' | 'circle' | 'ellipse' | 'escapes' = energy >= 0 ? 'escapes' : Math.min(r0, other) < R ? 'falls' : e < 0.005 ? 'circle' : 'ellipse';
  return { r0, circular: circular / 1000, escape: escape / 1000, e, a, kind, period: energy < 0 ? 2 * Math.PI * Math.sqrt(a ** 3 / GM) : Infinity, far: other };
}

/** Its path, in planet radii, as points equally spaced in time. Ends on the ground or far away. */
export function orbitPath(hKm: number, vKms: number, steps = 900): { pts: Array<[number, number]>; dt: number; closed: boolean } {
  const o = orbit(hKm, vKms);
  const { GM, R } = EARTH;
  const span = Number.isFinite(o.period) ? Math.min(o.period, 4e5) : 40000;
  const n = 12;
  const dt = span / steps;
  let x = 0, y = o.r0, vx = vKms * 1000, vy = 0;
  const pts: Array<[number, number]> = [[0, o.r0 / R]];
  const acc = (px: number, py: number) => {
    const r3 = Math.hypot(px, py) ** 3;
    return [(-GM * px) / r3, (-GM * py) / r3];
  };
  let [ax, ay] = acc(x, y);
  const h = dt / n;
  for (let i = 0; i < steps; i++) {
    for (let k = 0; k < n; k++) {
      x += vx * h + (ax * h * h) / 2;
      y += vy * h + (ay * h * h) / 2;
      const [bx, by] = acc(x, y);
      vx += ((ax + bx) * h) / 2;
      vy += ((ay + by) * h) / 2;
      ax = bx;
      ay = by;
      if (Math.hypot(x, y) < R) {
        pts.push([x / R, y / R]);
        return { pts, dt, closed: false };
      }
    }
    pts.push([x / R, y / R]);
    if (Math.hypot(x, y) > R * 14) break;
  }
  return { pts, dt, closed: Number.isFinite(o.period) };
}

export interface Charge { x: number; y: number; q: number }

/** Field and potential of point charges. x, y in cm, q in μC; E in N/C, V in volts. */
export function field(charges: Charge[], x: number, y: number) {
  let ex = 0, ey = 0, V = 0;
  for (const c of charges) {
    const dx = (x - c.x) / 100, dy = (y - c.y) / 100;
    const r = Math.max(1e-3, Math.hypot(dx, dy));
    const k = 9e9 * c.q * 1e-6;
    ex += (k * dx) / r ** 3;
    ey += (k * dy) / r ** 3;
    V += k / r;
  }
  return { ex, ey, E: Math.hypot(ex, ey), V };
}

/** Lines of force: they leave positive charges and end on negative ones (or at the edge). */
export function fieldLines(charges: Charge[], w: number, h: number, perCharge = 12): Array<Array<[number, number]>> {
  const out: Array<Array<[number, number]>> = [];
  const total = charges.reduce((s, c) => s + c.q, 0);
  // Start from the sign that has more charge, so every line is drawn once.
  const from = total >= 0 ? 1 : -1;
  const biggest = Math.max(...charges.map((c) => Math.abs(c.q)), 1e-9);
  for (const c of charges) {
    if (Math.sign(c.q) !== from) continue;
    const n = Math.max(4, Math.round((perCharge * Math.abs(c.q)) / biggest));
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * 2 * Math.PI;
      let x = c.x + 1.2 * Math.cos(a), y = c.y + 1.2 * Math.sin(a);
      const line: Array<[number, number]> = [[x, y]];
      for (let s = 0; s < 900; s++) {
        const f = field(charges, x, y);
        if (f.E < 1e-6) break;
        x += (from * f.ex * 0.35) / f.E;
        y += (from * f.ey * 0.35) / f.E;
        line.push([x, y]);
        if (x < -20 || x > w + 20 || y < -20 || y > h + 20) break;
        if (charges.some((o) => o !== c && Math.sign(o.q) === -from && Math.hypot(o.x - x, o.y - y) < 1)) break;
      }
      out.push(from > 0 ? line : line.reverse());
    }
  }
  return out;
}

/** Charge q (μC) and mass m (μg) entering a uniform field B (T) at right angles, or at an angle φ to it. */
export function inMagneticField(q: number, mUg: number, v: number, B: number, phi = 90) {
  const Q = Math.abs(q) * 1e-6, m = mUg * 1e-9;
  const across = v * Math.sin(phi * RAD), along = v * Math.cos(phi * RAD);
  const none = Q * B === 0;
  return {
    radius: none ? Infinity : (m * across) / (Q * B),
    period: none ? Infinity : (2 * Math.PI * m) / (Q * B),
    force: Q * across * B,
    pitch: none ? Infinity : along * ((2 * Math.PI * m) / (Q * B)),
  };
}

/** Coil turning steadily in a uniform field: flux and voltage. A in cm². */
export function generator(N: number, B: number, Acm2: number, f: number, R: number) {
  const w = 2 * Math.PI * f;
  const flux = B * Acm2 * 1e-4;
  const V = N * w * flux;
  return { w, flux, V, Vrms: V / Math.SQRT2, Irms: V / Math.SQRT2 / R, P: V ** 2 / 2 / R, phi: (t: number) => flux * Math.cos(w * t), v: (t: number) => V * Math.sin(w * t) };
}

/** Moment of inertia factors: I = k·m·R². */
export const SOLIDS = { ring: 1, disc: 0.5, sphere: 0.4 } as const;
export type SolidId = keyof typeof SOLIDS;

/** A body that rolls without slipping down a slope, from rest. */
export function rolling(k: number, angle: number, length: number, g = 10) {
  const a = (g * Math.sin(angle * RAD)) / (1 + k);
  return { a, time: Math.sqrt((2 * length) / a), speed: Math.sqrt(2 * a * length), minFriction: (Math.tan(angle * RAD) * k) / (1 + k), turningShare: k / (1 + k) };
}

export const METALS = [
  { id: 'cs', symbol: 'Cs', work: 2.1 },
  { id: 'na', symbol: 'Na', work: 2.3 },
  { id: 'zn', symbol: 'Zn', work: 4.3 },
  { id: 'pt', symbol: 'Pt', work: 5.6 },
] as const;

/** Light of wavelength λ (nm) on a metal: hc = 1240 eV·nm. */
export function photoelectric(lambda: number, work: number) {
  const photon = 1240 / lambda;
  const K = photon - work;
  return { photon, K: Math.max(0, K), out: K > 0, stop: Math.max(0, K), limit: 1240 / work };
}

/** Frequency heard on the line between source and observer; speeds > 0 towards each other. */
export function doppler(f: number, vSource: number, vObserver: number, c = 340): number {
  return (f * (c + vObserver)) / (c - vSource);
}

/** Carnot engine: n mol of ideal gas, T in K, V in litres. */
export function carnot(n: number, Th: number, Tc: number, Va: number, ratio: number, gamma = 5 / 3) {
  const R = 8.314;
  const Vb = Va * ratio;
  const k = (Th / Tc) ** (1 / (gamma - 1));
  const Vc = Vb * k, Vd = Va * k;
  const Qh = n * R * Th * Math.log(ratio);
  const Qc = n * R * Tc * Math.log(ratio);
  const p = (T: number, V: number) => (n * R * T) / (V * 1e-3) / 1e5;
  return { Vb, Vc, Vd, Qh, Qc, W: Qh - Qc, e: 1 - Tc / Th, p, adiabat: (V: number, V0: number, T0: number) => p(T0 * (V0 / V) ** (gamma - 1), V) };
}

/* ---------- Circuits the class builds ---------- */

export type PartKind = 'wire' | 'battery' | 'resistor' | 'lamp' | 'switch' | 'ammeter' | 'voltmeter';
/** A part between two points of the grid ("x,y"). For a battery `a` is the − pole and `b` the +. */
export interface Part { id: number; kind: PartKind; a: string; b: string; value: number; r?: number; open?: boolean }

export interface Solved { current: Record<number, number>; volts: Record<string, number>; problem?: 'short' }

const WIRE_R = 1e-6;

/** Currents and voltages by Kirchhoff's rules (node analysis). A positive current runs a → b. */
export function solveCircuit(parts: Part[]): Solved {
  const nodes = [...new Set(parts.flatMap((p) => [p.a, p.b]))];
  const index = new Map(nodes.map((n, i) => [n, i]));
  const live = parts.filter((p) => !(p.kind === 'switch' && p.open) && p.a !== p.b);
  const n = nodes.length;
  const G = Array.from({ length: n }, () => new Array<number>(n + 1).fill(0));
  const ohms = (p: Part) => (p.kind === 'battery' ? Math.max(p.r ?? 0, 1e-3) : p.kind === 'voltmeter' ? 1e9 : p.kind === 'resistor' || p.kind === 'lamp' ? Math.max(p.value, 1e-3) : WIRE_R);
  for (const p of live) {
    const a = index.get(p.a)!, b = index.get(p.b)!;
    const g = 1 / ohms(p);
    G[a][a] += g; G[b][b] += g; G[a][b] -= g; G[b][a] -= g;
    if (p.kind === 'battery') { G[b][n] += p.value * g; G[a][n] -= p.value * g; }
  }
  // A tiny leak to the ground keeps separate pieces of the circuit solvable.
  for (let i = 0; i < n; i++) G[i][i] += 1e-10;
  for (let c = 0; c < n; c++) {
    let best = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(G[r][c]) > Math.abs(G[best][c])) best = r;
    [G[c], G[best]] = [G[best], G[c]];
    if (Math.abs(G[c][c]) < 1e-30) continue;
    for (let r = 0; r < n; r++) {
      if (r === c || !G[r][c]) continue;
      const f = G[r][c] / G[c][c];
      for (let k = c; k <= n; k++) G[r][k] -= f * G[c][k];
    }
  }
  const V = nodes.map((_, i) => (Math.abs(G[i][i]) < 1e-30 ? 0 : G[i][n] / G[i][i]));
  const current: Record<number, number> = {};
  for (const p of parts) {
    if (!live.includes(p)) { current[p.id] = 0; continue; }
    const drop = V[index.get(p.a)!] - V[index.get(p.b)!] + (p.kind === 'battery' ? p.value : 0);
    const i = drop / ohms(p);
    current[p.id] = Math.abs(i) < 1e-7 ? 0 : i;
  }
  // Ammeters and wires are near-perfect: their current is found from a very small voltage, so take
  // it from the points around them when only one other part meets there.
  for (const p of live) {
    if (ohms(p) !== WIRE_R) continue;
    for (const [node, sign] of [[p.a, 1], [p.b, -1]] as const) {
      const others = live.filter((o) => o !== p && (o.a === node || o.b === node));
      if (others.length !== 1 || ohms(others[0]) === WIRE_R) continue;
      const o = others[0];
      current[p.id] = sign * (o.b === node ? current[o.id] : -current[o.id]);
      break;
    }
  }
  const short = live.some((p) => p.kind === 'battery' && Math.abs(current[p.id]) > 200);
  return { current, volts: Object.fromEntries(nodes.map((k, i) => [k, V[i]])), ...(short ? { problem: 'short' as const } : {}) };
}

const PART_CODES: Record<PartKind, string> = { wire: 'w', battery: 'b', resistor: 'r', lamp: 'l', switch: 's', ammeter: 'a', voltmeter: 'v' };
const PART_KINDS = Object.fromEntries(Object.entries(PART_CODES).map(([k, c]) => [c, k])) as Record<string, PartKind>;

/** Kept with the lesson as text: "b 1,3 1,1 12 0.5;r 1,1 3,1 6". */
export const writeCircuit = (parts: Part[]): string =>
  parts.map((p) => [PART_CODES[p.kind], p.a, p.b, p.value, ...(p.kind === 'battery' ? [p.r ?? 0] : p.kind === 'switch' ? [p.open ? 1 : 0] : [])].join(' ')).join(';');

export function readCircuit(text: string): Part[] {
  const out: Part[] = [];
  for (const row of text.split(';').slice(0, 60)) {
    const [code, a, b, value, extra] = row.trim().split(' ');
    const kind = PART_KINDS[code];
    if (!kind || !/^\d{1,2},\d{1,2}$/.test(a ?? '') || !/^\d{1,2},\d{1,2}$/.test(b ?? '') || a === b) continue;
    const n = Number(value);
    out.push({ id: out.length, kind, a, b, value: Number.isFinite(n) ? n : 0, ...(kind === 'battery' ? { r: Math.max(0, Number(extra) || 0) } : kind === 'switch' ? { open: extra === '1' } : {}) });
  }
  return out;
}

/* ---------- Mathematics ---------- */

export function quadratic(a: number, b: number, c: number) {
  const D = b * b - 4 * a * c;
  const roots = a === 0 ? (b === 0 ? [] : [-c / b]) : D < -1e-12 ? [] : D < 1e-12 ? [-b / (2 * a)] : [(-b - Math.sqrt(D)) / (2 * a), (-b + Math.sqrt(D)) / (2 * a)].sort((p, q) => p - q);
  return { D, roots, vertex: a === 0 ? null : ([-b / (2 * a), -D / (4 * a)] as [number, number]) };
}

export function vectors(ax: number, ay: number, bx: number, by: number) {
  const A = Math.hypot(ax, ay), B = Math.hypot(bx, by);
  const dot = ax * bx + ay * by, det = ax * by - ay * bx;
  return { A, B, dot, det, angle: A && B ? Math.acos(Math.min(1, Math.max(-1, dot / (A * B)))) / RAD : null, proj: A ? ([(dot / (A * A)) * ax, (dot / (A * A)) * ay] as [number, number]) : null };
}

/** a₁x + b₁y = c₁, a₂x + b₂y = c₂. */
export function linearSystem(a1: number, b1: number, c1: number, a2: number, b2: number, c2: number) {
  const D = a1 * b2 - a2 * b1, Dx = c1 * b2 - c2 * b1, Dy = a1 * c2 - a2 * c1;
  if (Math.abs(D) > 1e-9) return { D, Dx, Dy, kind: 'one' as const, x: Dx / D, y: Dy / D };
  const empty = (a: number, b: number, c: number) => a === 0 && b === 0 && c !== 0;
  const none = empty(a1, b1, c1) || empty(a2, b2, c2) || Math.abs(Dx) > 1e-9 || Math.abs(Dy) > 1e-9;
  return { D, Dx, Dy, kind: none ? ('none' as const) : ('many' as const) };
}

export function progression(kind: 'arithmetic' | 'geometric', a1: number, step: number, n: number) {
  const terms = Array.from({ length: n }, (_, i) => (kind === 'arithmetic' ? a1 + i * step : a1 * step ** i));
  let s = 0;
  const sums = terms.map((x) => (s += x));
  return { terms, sums, limit: kind === 'geometric' && Math.abs(step) < 1 ? a1 / (1 - step) : null };
}

/** Numbers as people type them: "12, 14; 15,5 9" with a decimal comma or point. */
export function readNumbers(text: string, most = 200): number[] {
  const parts = /;|\n|\t/.test(text) || /\d\s+[-\d]/.test(text) ? text.split(/[;\s]+|,\s+/) : text.split(/,\s*/);
  return parts.map((p) => p.trim().replace(/,$/, '').replace(',', '.')).filter(Boolean).map(Number).filter((n) => Number.isFinite(n) && Math.abs(n) < 1e9).slice(0, most);
}

export function statistics(xs: number[]) {
  const n = xs.length;
  const s = [...xs].sort((a, b) => a - b);
  const mean = xs.reduce((a, b) => a + b, 0) / n;
  const q = (k: number[]) => (k.length ? (k.length % 2 ? k[(k.length - 1) / 2] : (k[k.length / 2 - 1] + k[k.length / 2]) / 2) : NaN);
  const variance = xs.reduce((a, x) => a + (x - mean) ** 2, 0) / n;
  const half = Math.floor(n / 2);
  const count = new Map<number, number>();
  for (const x of s) count.set(x, (count.get(x) ?? 0) + 1);
  const top = Math.max(0, ...count.values());
  return { n, sorted: s, mean, median: q(s), q1: q(s.slice(0, half)), q3: q(s.slice(n - half)), variance, sd: Math.sqrt(variance), cv: mean ? Math.sqrt(variance) / Math.abs(mean) : NaN, range: s[n - 1] - s[0], modes: top > 1 ? [...count].filter(([, c]) => c === top).map(([x]) => x) : [], count };
}

/** Classes of equal width; the last one keeps its upper end. */
export function histogram(xs: number[], classes: number) {
  const lo = Math.min(...xs), hi = Math.max(...xs);
  const width = hi > lo ? (hi - lo) / classes : 1;
  const bins = new Array<number>(hi > lo ? classes : 1).fill(0);
  for (const x of xs) bins[Math.min(bins.length - 1, Math.floor((x - lo) / width + 1e-9))]++;
  return { lo, width, bins };
}

/** The same "random" numbers for everybody who looks at the same lesson. */
export function seeded(seed: number): () => number {
  let s = (Math.imul(seed + 1, 0x9e3779b1) ^ 0x5bd1e995) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let z = Math.imul(s ^ (s >>> 15), 1 | s);
    z = (z + Math.imul(z ^ (z >>> 7), 61 | z)) ^ z;
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
}

export type ChanceKind = 'coin' | 'die' | 'two-dice' | 'own';
/** Outcomes of an experiment of chance with their probabilities. `p` is the "own" chance of success. */
export function chances(kind: ChanceKind, p = 0.3): Array<{ value: number; p: number }> {
  if (kind === 'die') return [1, 2, 3, 4, 5, 6].map((value) => ({ value, p: 1 / 6 }));
  if (kind === 'two-dice') return Array.from({ length: 11 }, (_, i) => ({ value: i + 2, p: (6 - Math.abs(5 - i)) / 36 }));
  const s = kind === 'coin' ? 0.5 : p;
  return [{ value: 1, p: s }, { value: 0, p: 1 - s }];
}

export function throwOnce(kind: ChanceKind, rand: () => number, p = 0.3): number {
  const die = () => 1 + Math.floor(rand() * 6);
  return kind === 'die' ? die() : kind === 'two-dice' ? die() + die() : rand() < (kind === 'coin' ? 0.5 : p) ? 1 : 0;
}

/* ---------- Chemistry ---------- */

/** V in mL, c in mol/L. */
export function dilute(c1: number, v1: number, water: number) {
  const v2 = v1 + water;
  return { v2, n: (c1 * v1) / 1000, c2: (c1 * v1) / v2 };
}
export function mix(c1: number, v1: number, c2: number, v2: number) {
  return { v: v1 + v2, n: (c1 * v1 + c2 * v2) / 1000, c: (c1 * v1 + c2 * v2) / (v1 + v2) };
}

export type Family = 'alkane' | 'alkene' | 'alkyne' | 'alcohol' | 'aldehyde' | 'acid';
const STEMS_EL = ['μεθ', 'αιθ', 'προπ', 'βουτ', 'πεντ', 'εξ', 'επτ', 'οκτ'];
const STEMS_EN = ['meth', 'eth', 'prop', 'but', 'pent', 'hex', 'hept', 'oct'];
export const FAMILIES: Record<Family, { min: number; bond: [string, string]; end: [string, string]; h: (n: number) => number; o: number; general: string }> = {
  alkane: { min: 1, bond: ['αν', 'an'], end: ['ιο', 'e'], h: (n) => 2 * n + 2, o: 0, general: 'CnH2n+2' },
  alkene: { min: 2, bond: ['εν', 'en'], end: ['ιο', 'e'], h: (n) => 2 * n, o: 0, general: 'CnH2n' },
  alkyne: { min: 2, bond: ['ιν', 'yn'], end: ['ιο', 'e'], h: (n) => 2 * n - 2, o: 0, general: 'CnH2n-2' },
  alcohol: { min: 1, bond: ['αν', 'an'], end: ['όλη', 'ol'], h: (n) => 2 * n + 2, o: 1, general: 'CnH2n+1OH' },
  aldehyde: { min: 1, bond: ['αν', 'an'], end: ['άλη', 'al'], h: (n) => 2 * n, o: 1, general: 'CnH2nO' },
  acid: { min: 1, bond: ['αν', 'an'], end: ['ικό οξύ', 'oic acid'], h: (n) => 2 * n, o: 2, general: 'CnH2nO2' },
};

/** Names as the school book writes them; the stressed syllable changes with the ending. */
export function organicName(f: Family, n: number, lang: 'el' | 'en'): string {
  const F = FAMILIES[f];
  // The double or triple bond, or the OH, sits on the first carbon; from here on that has to be said.
  const at = ((f === 'alkene' || f === 'alkyne') && n > 3) || (f === 'alcohol' && n > 2) ? '1-' : '';
  if (lang === 'en') return `${at}${STEMS_EN[n - 1]}${F.bond[1]}${F.end[1]}`;
  const accent: Record<string, string> = { αν: 'άν', εν: 'έν', ιν: 'ίν' };
  const hydrocarbon = F.end[0] === 'ιο';
  return `${at}${STEMS_EL[n - 1]}${hydrocarbon ? accent[F.bond[0]] : F.bond[0]}${F.end[0]}`;
}

export function organic(f: Family, n: number) {
  const F = FAMILIES[f];
  const h = F.h(n), o = F.o;
  const count = (el: string, k: number) => (k === 0 ? '' : k === 1 ? el : `${el}${k}`);
  // CₙHₕOₒ + x O₂ → n CO₂ + h/2 H₂O
  let x = n + h / 4 - o / 2;
  let co = [1, x, n, h / 2];
  while (co.some((k) => Math.abs(k - Math.round(k)) > 1e-9)) co = co.map((k) => k * 2);
  x = co[1];
  return { h, o, formula: count('C', n) + count('H', h) + count('O', o), mass: 12 * n + h + 16 * o, burn: co.map(Math.round) };
}

/** Solids dissolving in water in a cup that keeps its heat. ΔH in kJ/mol, 4.18 J/(g·K). */
export const SOLUTES = [
  { id: 'naoh', formula: 'NaOH', M: 40, dH: -44.5 },
  { id: 'cacl2', formula: 'CaCl2', M: 111, dH: -81.3 },
  { id: 'nh4no3', formula: 'NH4NO3', M: 80, dH: 25.7 },
  { id: 'kno3', formula: 'KNO3', M: 101, dH: 34.9 },
] as const;
export function calorimeter(dH: number, M: number, grams: number, water: number, T0: number) {
  const n = grams / M;
  const q = -n * dH * 1000;
  const dT = q / ((water + grams) * 4.18);
  return { n, q: q / 1000, dT, T: T0 + dT };
}

/** Acetate buffer: moles of acid and salt in V litres, then strong acid (−) or base (+) in mol. */
export function buffer(acid: number, salt: number, V: number, added: number, pKa = 4.76) {
  let a = acid - added, b = salt + added;
  const Kw = 1e-14, Ka = 10 ** -pKa;
  const h = (pH: number) => 10 ** -pH;
  // Charge balance: strong ions + [H⁺] = [A⁻] + [OH⁻], with whatever is left over.
  const total = acid + salt, strong = salt + added;
  let lo = -1, hi = 15;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    const H = h(mid);
    if (strong / V + H - (total / V) * (Ka / (Ka + H)) - Kw / H > 0) lo = mid;
    else hi = mid;
  }
  a = Math.max(0, a);
  b = Math.max(0, b);
  const plain = Math.abs(added) < 1e-12 ? 7 : added > 0 ? 14 + Math.log10(Math.max(1e-7, added / V)) : -Math.log10(Math.max(1e-7, -added / V));
  return { pH: (lo + hi) / 2, acid: a, salt: b, water: plain, holds: acid - added > 0 && salt + added > 0 };
}

/* ---------- Biology ---------- */

/** Gametes of a genotype such as "Aa" or "AaBb": every one letter per pair. */
export function gametes(genotype: string): string[] {
  const pairs = genotype.match(/../g) ?? [];
  return pairs.reduce<string[]>((acc, p) => acc.flatMap((g) => [g + p[0], g + p[1]]), ['']);
}

const orderPair = (a: string, b: string) => (a.toLowerCase() === a && b.toLowerCase() !== b ? b + a : a + b);

export function cross(mother: string, father: string) {
  const m = gametes(mother), f = gametes(father);
  const grid = m.map((g) => f.map((k) => [...g].map((ch, i) => orderPair(ch, k[i])).join('')));
  const genotypes = new Map<string, number>();
  const looks = new Map<string, number>();
  for (const child of grid.flat()) {
    genotypes.set(child, (genotypes.get(child) ?? 0) + 1);
    // Shown as "A_" / "aa": what is seen when the capital letter dominates.
    const look = (child.match(/../g) ?? []).map((p) => (p[0] !== p[0].toLowerCase() ? `${p[0]}_` : p)).join('');
    looks.set(look, (looks.get(look) ?? 0) + 1);
  }
  return { mothers: m, fathers: f, grid, genotypes, looks, total: m.length * f.length };
}

/** Prey and predators (Lotka–Volterra), as points per 0.1 of a time unit. */
export function ecosystem(o: { prey: number; hunters: number; birth: number; hunt: number; death: number; food: number; room: number }, until: number): Array<[number, number, number]> {
  let x = o.prey, y = o.hunters;
  const out: Array<[number, number, number]> = [[0, x, y]];
  const d = (p: number, q: number): [number, number] => [o.birth * p * (1 - p / o.room) - o.hunt * p * q, o.food * o.hunt * p * q - o.death * q];
  const h = 0.02;
  for (let i = 1; i <= until / h; i++) {
    const [a1, b1] = d(x, y);
    const [a2, b2] = d(x + (h * a1) / 2, y + (h * b1) / 2);
    const [a3, b3] = d(x + (h * a2) / 2, y + (h * b2) / 2);
    const [a4, b4] = d(x + h * a3, y + h * b3);
    x = Math.max(0, x + (h * (a1 + 2 * a2 + 2 * a3 + a4)) / 6);
    y = Math.max(0, y + (h * (b1 + 2 * b2 + 2 * b3 + b4)) / 6);
    // Fewer than half an animal is none.
    if (x < 0.5) x = 0;
    if (y < 0.5) y = 0;
    if (i % 5 === 0) out.push([i * h, x, y]);
  }
  return out;
}

/** Antibodies in the blood (relative units) after a first and a second contact; vaccine = first contact. Serum gives ready ones. */
export function antibodies(day: number, o: { second: number; serum: boolean }): number {
  const rise = (t: number, lag: number, peak: number, top: number, half: number) => (t <= lag ? 0 : t < peak ? top * ((t - lag) / (peak - lag)) ** 2 * (3 - (2 * (t - lag)) / (peak - lag)) : top * 2 ** (-(t - peak) / half));
  if (o.serum) return 30 * 2 ** (-day / 7);
  return rise(day, 5, 14, 10, 14) + (day > o.second ? rise(day - o.second, 1.5, 7, 100, 45) : 0);
}

/** A cell in a salt solution: its volume relative to the start (Boyle–van 't Hoff), given time. Cell = 300 mOsm. */
export function cellVolume(outside: number, t: number): number {
  const solids = 0.4;
  const end = solids + (1 - solids) * (300 / Math.max(20, outside));
  return end + (1 - end) * Math.exp(-t / 2.5);
}

/* ---------- Informatics ---------- */

type Logic = (v: Record<string, boolean>) => boolean;
const WORDS: Record<string, string> = { ΚΑΙ: '&', AND: '&', Η: '|', OR: '|', ΟΧΙ: '!', NOT: '!', XOR: '^' };

/** "A ΚΑΙ ΟΧΙ (B Ή Γ)" → its variables and what it gives. Throws when it can't be read. */
export function readLogic(text: string): { names: string[]; run: Logic } {
  const toks = text.toUpperCase().normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC').match(/[A-ZΑ-Ω]+|[()&|!^∧∨¬⊕·+]/g) ?? [];
  if (text.replace(/[A-Za-zΑ-Ωα-ωΆ-Ώά-ώ()&|!^∧∨¬⊕·+\s]/g, '')) throw new Error('sign');
  const norm = toks.map((t) => WORDS[t] ?? ({ '∧': '&', '·': '&', '∨': '|', '+': '|', '¬': '!', '⊕': '^' }[t] ?? t));
  // «Α» typed in Greek and "A" typed in Latin are the same letter to whoever reads them.
  const alike: Record<string, string> = Object.fromEntries([...'ABEZHIKMNOPTYX'].map((c, k) => [c, 'ΑΒΕΖΗΙΚΜΝΟΡΤΥΧ'[k]]));
  const greek = norm.some((t) => /^[Α-Ω]$/.test(t));
  const names: string[] = [];
  let i = 0;
  const atom = (): Logic => {
    const got = norm[i++];
    const t = (greek && alike[got]) || got;
    if (t === '!') { const f = atom(); return (v) => !f(v); }
    if (t === '(') {
      const f = or();
      if (norm[i++] !== ')') throw new Error('bracket');
      return f;
    }
    if (!t || t.length !== 1 || '&|^)'.includes(t)) throw new Error('name');
    if (!names.includes(t)) names.push(t);
    return (v) => v[t];
  };
  const and = (): Logic => {
    let f = atom();
    while (norm[i] === '&') { i++; const a = f, b = atom(); f = (v) => a(v) && b(v); }
    return f;
  };
  const xor = (): Logic => {
    let f = and();
    while (norm[i] === '^') { i++; const a = f, b = and(); f = (v) => a(v) !== b(v); }
    return f;
  };
  const or = (): Logic => {
    let f = xor();
    while (norm[i] === '|') { i++; const a = f, b = xor(); f = (v) => a(v) || b(v); }
    return f;
  };
  const run = or();
  if (i < norm.length || names.length > 4) throw new Error('end');
  names.sort((a, b) => a.localeCompare(b, 'el'));
  return { names, run };
}

export function truthTable(text: string): { names: string[]; rows: Array<{ in: boolean[]; out: boolean }> } {
  const { names, run } = readLogic(text);
  const n = names.length;
  return {
    names,
    rows: Array.from({ length: 2 ** n }, (_, k) => {
      const ins = names.map((_, i) => Boolean((k >> (n - 1 - i)) & 1));
      return { in: ins, out: run(Object.fromEntries(names.map((x, i) => [x, ins[i]]))) };
    }),
  };
}

/** Repeated division: how a number is written in another base, step by step. */
export function toBase(n: number, base: number): { digits: string; steps: Array<{ from: number; quotient: number; rest: number }> } {
  const steps: Array<{ from: number; quotient: number; rest: number }> = [];
  let x = n;
  do {
    steps.push({ from: x, quotient: Math.floor(x / base), rest: x % base });
    x = Math.floor(x / base);
  } while (x > 0);
  return { digits: steps.map((s) => '0123456789ABCDEF'[s.rest]).reverse().join(''), steps };
}

export interface TreeNode { key: number; left?: TreeNode; right?: TreeNode; x: number; depth: number }

/** Binary search tree made by inserting the numbers in order (one already there is skipped). */
export function searchTree(keys: number[]): { root?: TreeNode; size: number; height: number } {
  let root: TreeNode | undefined;
  let size = 0;
  for (const key of keys) {
    const node: TreeNode = { key, x: 0, depth: 0 };
    if (!root) { root = node; size++; continue; }
    let at: TreeNode = root;
    for (;;) {
      if (key === at.key) break;
      const side = key < at.key ? 'left' : 'right';
      const next = at[side];
      if (!next) { at[side] = node; size++; break; }
      at = next;
    }
  }
  let i = 0, height = 0;
  const place = (n: TreeNode | undefined, depth: number) => {
    if (!n) return;
    place(n.left, depth + 1);
    n.x = i++;
    n.depth = depth;
    height = Math.max(height, depth + 1);
    place(n.right, depth + 1);
  };
  place(root, 0);
  return { root, size, height };
}

export type Walk = 'in' | 'pre' | 'post';
export function walkTree(root: TreeNode | undefined, kind: Walk): number[] {
  if (!root) return [];
  const l = walkTree(root.left, kind), r = walkTree(root.right, kind);
  return kind === 'in' ? [...l, root.key, ...r] : kind === 'pre' ? [root.key, ...l, ...r] : [...l, ...r, root.key];
}
/** The keys compared on the way to `key`. */
export function treePath(root: TreeNode | undefined, key: number): number[] {
  const out: number[] = [];
  for (let n = root; n; n = key < n.key ? n.left : n.right) {
    out.push(n.key);
    if (n.key === key) break;
  }
  return out;
}
