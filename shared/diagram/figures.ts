import type { DiagramParam, DiagramPrim } from './types';
import { BLUE, GREEN, GREY, ORANGE, PURPLE, RED, SLATE, beside, equals, line, plain, rad, say, valued, type Lang } from './exactKit';

/** The figures of school geometry with their measures: solids, quadrilaterals, regular polygons, two circles, parts of a circle, parallel lines. */
export const FIGURES = ['cylinder', 'cone', 'sphere', 'cube', 'box', 'pyramid', 'square', 'rectangle', 'parallelogram', 'rhombus', 'trapezium', 'polygon', 'circles', 'sector', 'chord', 'inscribed', 'parallels'] as const;
export type FigureKind = (typeof FIGURES)[number];
type Key = 'a' | 'b' | 'c' | 'angle' | 'n';
export interface FigureSpec {
  type: 'figure';
  title?: string;
  kind: FigureKind;
  /** What each one is depends on the figure: see MEASURES. */
  a?: number;
  b?: number;
  c?: number;
  angle?: number;
  n?: number;
  diagonals?: boolean;
}

interface Measure { key: Key; label: string; or: number; min: number; max: number; step: number; least: number; most: number; unit?: string; called: RegExp }
const length = (key: Key, label: string, or: number, called: RegExp, max = 10): Measure => ({ key, label, or, min: 0.5, max, step: 0.5, least: 0.1, most: 1000, called });
const degrees = (label: string, or: number, min: number, max: number, called: RegExp): Measure => ({ key: 'angle', label, or, min, max, step: 1, least: min, most: max, unit: '°', called });
const RADIUS = /^(?:ακτινασ?|radius|ρ|r)$/, HEIGHT = /^(?:υψο[σς]|υψουσ|height|υ|h)$/, SIDE = /^(?:πλευρασ?|ακμη[σς]?|sides?|edges?|α|a)$/, ANGLE = /^(?:γωνιασ?|angle|θ|φ|ω|μ)$/;

export const MEASURES: Record<FigureKind, { el: string; en: string; of: Measure[] }> = {
  cylinder: { el: 'Κύλινδρος', en: 'Cylinder', of: [length('a', 'ρ', 3, RADIUS), length('b', 'υ', 5, HEIGHT)] },
  cone: { el: 'Κώνος', en: 'Cone', of: [length('a', 'ρ', 3, RADIUS), length('b', 'υ', 4, HEIGHT)] },
  sphere: { el: 'Σφαίρα', en: 'Sphere', of: [length('a', 'ρ', 3, RADIUS)] },
  cube: { el: 'Κύβος', en: 'Cube', of: [length('a', 'α', 4, SIDE)] },
  box: { el: 'Ορθογώνιο παραλληλεπίπεδο', en: 'Rectangular box', of: [length('a', 'α', 5, /^(?:μηκο[σς]|length|α|a)$/), length('b', 'β', 3, /^(?:πλατο[σς]|βαθο[σς]|width|depth|β|b)$/), length('c', 'γ', 4, /^(?:υψο[σς]|height|γ|c|υ|h)$/)] },
  pyramid: { el: 'Κανονική τετραγωνική πυραμίδα', en: 'Square pyramid', of: [length('a', 'α', 6, /^(?:πλευρα(?: (?:τησ )?βαση[σς])?|βαση|ακμη(?: (?:τησ )?βαση[σς])?|side|base|α|a)$/), length('b', 'υ', 4, HEIGHT)] },
  square: { el: 'Τετράγωνο', en: 'Square', of: [length('a', 'α', 4, SIDE)] },
  rectangle: { el: 'Ορθογώνιο παραλληλόγραμμο', en: 'Rectangle', of: [length('a', 'α', 6, /^(?:μηκο[σς]|βαση|length|base|α|a)$/), length('b', 'β', 4, /^(?:πλατο[σς]|υψο[σς]|width|height|β|b)$/)] },
  parallelogram: { el: 'Παραλληλόγραμμο', en: 'Parallelogram', of: [length('a', 'α', 6, /^(?:βαση|base|α|a)$/), length('b', 'β', 4, /^(?:πλαγια(?: πλευρα)?|slanted side|β|b)$/), degrees('ω', 60, 20, 160, ANGLE)] },
  rhombus: { el: 'Ρόμβος', en: 'Rhombus', of: [length('a', 'α', 5, SIDE), degrees('ω', 60, 20, 160, ANGLE)] },
  trapezium: { el: 'Ισοσκελές τραπέζιο', en: 'Isosceles trapezium', of: [length('a', 'Β', 8, /^(?:(?:μεγαλη )?βαση|(?:long |larger? )?base|b)$/), length('b', 'β', 4, /^(?:μικρη βαση|(?:short|small)(?:er)? base)$/), length('c', 'υ', 4, HEIGHT)] },
  polygon: { el: 'Κανονικό πολύγωνο', en: 'Regular polygon', of: [{ key: 'n', label: 'ν', or: 6, min: 3, max: 12, step: 1, least: 3, most: 20, called: /^(?:(?:πληθο[σς] )?πλευρων|πλευρε[σς]|sides|number of sides|ν|n)$/ }, length('a', 'R', 4, /^(?:ακτινασ?|radius|r|ρ)$/)] },
  circles: { el: 'Δύο κύκλοι', en: 'Two circles', of: [length('a', 'R', 4, /^(?:(?:μεγαλη|πρωτη) ακτινα|(?:large|first|bigger) radius|r)$/), length('b', 'ρ', 3, /^(?:(?:μικρη|δευτερη) ακτινα|(?:small|second|smaller) radius|ρ)$/), { ...length('c', 'δ', 5, /^(?:διακεντρο[σς]?|αποσταση(?: των)?(?: κεντρων)?|distance|κυκλοι|κυκλουσ|circles|δ|d)$/, 20), min: 0, least: 0 }] },
  sector: { el: 'Κυκλικός τομέας', en: 'Circular sector', of: [length('a', 'R', 6, /^(?:ακτινασ?|radius|r|ρ)$/), degrees('μ', 60, 5, 355, ANGLE)] },
  chord: { el: 'Χορδή και απόστημα', en: 'Chord of a circle', of: [length('a', 'R', 5, /^(?:ακτινασ?|radius|r|ρ)$/), length('b', 'ΑΒ', 8, /^(?:χορδη[σς]?|chord|αβ|ab|λ)$/, 20)] },
  inscribed: { el: 'Εγγεγραμμένη και επίκεντρη γωνία', en: 'Inscribed and central angle', of: [degrees('φ', 40, 10, 90, /^(?:(?:εγγεγραμμενη )?γωνια|(?:inscribed )?angle|φ)$/)] },
  parallels: { el: 'Παράλληλες ευθείες και τέμνουσα', en: 'Parallel lines cut by a transversal', of: [degrees('ω', 60, 25, 155, ANGLE)] },
};
/** Of these the diagonals can be asked for. */
export const HAS_DIAGONALS = new Set<FigureKind>(['square', 'rectangle', 'parallelogram', 'rhombus', 'trapezium', 'box', 'cube']);

export function sanitizeFigure(o: Record<string, unknown>, title?: string): FigureSpec | null {
  if (!FIGURES.includes(o.kind as FigureKind)) return null;
  const kind = o.kind as FigureKind, s: FigureSpec = { type: 'figure', ...(title ? { title } : {}), kind };
  for (const m of MEASURES[kind].of) {
    const v = o[m.key], n = typeof v === 'number' && Number.isFinite(v) ? Math.min(m.most, Math.max(m.least, v)) : m.or;
    s[m.key] = m.key === 'n' ? Math.round(n) : n;
  }
  if (HAS_DIAGONALS.has(kind) && o.diagonals === true) s.diagonals = true;
  // A chord is never longer than the diameter, and the long base of a trapezium is the long one.
  if (kind === 'chord') s.b = Math.min(s.b!, 2 * s.a!);
  if (kind === 'trapezium' && s.b! > s.a!) [s.a, s.b] = [s.b, s.a];
  return s;
}

const POLYGONS: Record<number, [string, string]> = { 3: ['Ισόπλευρο τρίγωνο σε κύκλο', 'Equilateral triangle in a circle'], 4: ['Τετράγωνο σε κύκλο', 'Square in a circle'], 5: ['Κανονικό πεντάγωνο', 'Regular pentagon'], 6: ['Κανονικό εξάγωνο', 'Regular hexagon'], 7: ['Κανονικό επτάγωνο', 'Regular heptagon'], 8: ['Κανονικό οκτάγωνο', 'Regular octagon'], 9: ['Κανονικό εννεάγωνο', 'Regular nonagon'], 10: ['Κανονικό δεκάγωνο', 'Regular decagon'], 12: ['Κανονικό δωδεκάγωνο', 'Regular dodecagon'] };
export function figureTitle(s: FigureSpec, lang: Lang): string {
  const i = lang === 'el' ? 0 : 1;
  if (s.kind === 'polygon') return POLYGONS[s.n!]?.[i] ?? (i ? `Regular polygon with ${s.n} sides` : `Κανονικό πολύγωνο με ${s.n} πλευρές`);
  if (s.kind === 'chord' && isDiameter(s)) return i ? 'Diameter of a circle' : 'Διάμετρος κύκλου';
  return MEASURES[s.kind][lang];
}
const isDiameter = (s: FigureSpec) => Math.abs(s.b! - 2 * s.a!) < 1e-9;

export const figureParams = (s: FigureSpec): DiagramParam[] => MEASURES[s.kind].of.map((m) => {
  const value = s[m.key]!;
  // A radius of 25 gets a slider that reaches past it.
  const max = m.unit || m.key === 'n' ? m.max : Math.max(m.max, Math.ceil((value * 1.5) / 5) * 5);
  return { name: m.key, label: m.label, value, min: Math.min(m.min, value), max: s.kind === 'chord' && m.key === 'b' ? 2 * s.a! : Math.max(max, value), step: max > 60 && !m.unit ? 1 : m.step, ...(m.unit ? { unit: m.unit } : {}), least: m.least, most: s.kind === 'chord' && m.key === 'b' ? 2 * s.a! : m.most };
});
/** «ακτίνα», «ύψος», «πλευρές»: which measure of this figure it is. */
export const figureParamNamed = (s: FigureSpec, said: string): Key | null => {
  const t = said.replace(/ς/g, 'σ').replace(/^(?:(?:η|ο|το|τη|την|τον|τισ|the) )+/, '');
  return MEASURES[s.kind].of.find((m) => m.called.test(t))?.key ?? null;
};
export function setFigureParam(s: FigureSpec, name: string, value: number): FigureSpec | null {
  const m = MEASURES[s.kind].of.find((x) => x.key === name);
  if (!m) return null;
  const next = { ...s, [m.key]: m.key === 'n' ? Math.round(value) : value };
  // The two bases do not change places under the finger.
  if (s.kind === 'trapezium' && next.b! > next.a!) next[name === 'a' ? 'a' : 'b'] = name === 'a' ? s.b : s.a;
  if (s.kind === 'chord') next.b = Math.min(next.b!, 2 * next.a!);
  return next;
}

export type CirclesMeet = 'same' | 'inside' | 'touch-in' | 'cut' | 'touch-out' | 'apart';
export function circlesMeet(s: Pick<FigureSpec, 'a' | 'b' | 'c'>): CirclesMeet {
  const R = Math.max(s.a!, s.b!), r = Math.min(s.a!, s.b!), d = s.c!, same = (x: number, y: number) => Math.abs(x - y) < 1e-9;
  if (d < 1e-9) return 'same';
  return same(d, R + r) ? 'touch-out' : same(d, R - r) ? 'touch-in' : d > R + r ? 'apart' : d < R - r ? 'inside' : 'cut';
}

/** What is worked out of the measures, for the drawing and for whoever asks about it. */
export function figureNumbers(s: FigureSpec): Record<string, number> {
  const { a = 0, b = 0, c = 0, angle = 0, n = 0 } = s, sin = Math.sin(rad(angle));
  switch (s.kind) {
    case 'cylinder': return { side: 2 * Math.PI * a * b, area: 2 * Math.PI * a * (a + b), volume: Math.PI * a * a * b };
    case 'cone': { const l = Math.hypot(a, b); return { slant: l, side: Math.PI * a * l, area: Math.PI * a * (l + a), volume: (Math.PI * a * a * b) / 3 }; }
    case 'sphere': return { area: 4 * Math.PI * a * a, volume: (4 / 3) * Math.PI * a ** 3 };
    case 'cube': return { area: 6 * a * a, volume: a ** 3, diagonal: a * Math.sqrt(3) };
    case 'box': return { area: 2 * (a * b + b * c + c * a), volume: a * b * c, diagonal: Math.hypot(a, b, c) };
    case 'pyramid': { const h = Math.hypot(a / 2, b); return { slant: h, side: 2 * a * h, area: 2 * a * h + a * a, volume: (a * a * b) / 3 }; }
    case 'square': return { perimeter: 4 * a, area: a * a, diagonal: a * Math.SQRT2 };
    case 'rectangle': return { perimeter: 2 * (a + b), area: a * b, diagonal: Math.hypot(a, b) };
    case 'parallelogram': return { height: b * sin, perimeter: 2 * (a + b), area: a * b * sin };
    case 'rhombus': return { height: a * sin, perimeter: 4 * a, area: a * a * sin, long: 2 * a * Math.cos(rad(Math.min(angle, 180 - angle)) / 2), short: 2 * a * Math.sin(rad(Math.min(angle, 180 - angle)) / 2) };
    case 'trapezium': return { middle: (a + b) / 2, leg: Math.hypot((a - b) / 2, c), area: ((a + b) * c) / 2 };
    case 'polygon': { const half = Math.PI / n; return { central: 360 / n, inner: 180 - 360 / n, side: 2 * a * Math.sin(half), apothem: a * Math.cos(half), area: n * a * a * Math.sin(half) * Math.cos(half) }; }
    case 'circles': { const x = c ? (c * c + a * a - b * b) / (2 * c) : 0; return circlesMeet(s) === 'cut' ? { chord: 2 * Math.sqrt(a * a - x * x) } : {}; }
    case 'sector': return { arc: (Math.PI * a * angle) / 180, area: (Math.PI * a * a * angle) / 360 };
    case 'chord': return { apothem: Math.sqrt(Math.max(0, a * a - (b * b) / 4)) };
    case 'inscribed': return { central: 2 * angle };
    case 'parallels': return { other: 180 - angle };
  }
}
export const describeFigure = (s: FigureSpec): string => {
  const r = (v: number) => String(Math.round(v * 100) / 100);
  return [figureTitle(s, 'en'), ...MEASURES[s.kind].of.map((m) => `${m.label} = ${r(s[m.key]!)}${m.unit ?? ''}`), ...(s.kind === 'circles' ? [`they ${{ same: 'have the same centre', inside: 'lie one inside the other', 'touch-in': 'touch from inside', cut: 'cross at two points', 'touch-out': 'touch from outside', apart: 'lie apart' }[circlesMeet(s)]}`] : []), ...Object.entries(figureNumbers(s)).map(([k, v]) => `${k} ${r(v)}`)].join(', ');
};

// ---------------------------------------------------------------- the drawing

type Point = [number, number];
const VEIL = '#dbeafe';
const poly = (pts: Point[], more: Partial<Extract<DiagramPrim, { t: 'poly' }>> = {}): DiagramPrim => ({ t: 'poly', pts, w: 2.5, ...more });
const fill = (pts: Point[], c = VEIL): DiagramPrim => ({ t: 'poly', pts, closed: true, fill: c, c, w: 0.5, o: 0.6 });
const dot = (p: Point, c?: string): DiagramPrim => ({ t: 'dot', x: p[0], y: p[1], r: 4, ...(c ? { c } : {}) });
const seg = (p: Point, q: Point, more: Parameters<typeof line>[4] = {}) => line(p[0], p[1], q[0], q[1], more);
const mid = (p: Point, q: Point): Point => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
/** A piece of an ellipse, in degrees with 90 up. */
const bow = (cx: number, cy: number, rx: number, ry: number, from: number, to: number): Point[] => Array.from({ length: 41 }, (_, i) => { const a = rad(from + ((to - from) * i) / 40); return [cx + rx * Math.cos(a), cy - ry * Math.sin(a)]; });
/** An arc on the board, in degrees with 90 up, against the clock. */
const arc = (p: Point, r: number, from: number, to: number, c: string): DiagramPrim => ({ t: 'arc', cx: p[0], cy: p[1], r, a0: rad(-to), a1: rad(-from), c, w: 2.2 });
/** The little square of a right angle at p, between two directions in degrees. */
const square = (p: Point, one: number, two: number, k = 11): DiagramPrim => { const at = (deg: number): Point => [k * Math.cos(rad(deg)), -k * Math.sin(rad(deg))], u = at(one), v = at(two); return poly([[p[0] + u[0], p[1] + u[1]], [p[0] + u[0] + v[0], p[1] + u[1] + v[1]], [p[0] + v[0], p[1] + v[1]]], { w: 1.6, c: SLATE }); };
const HIDDEN = { dash: true, w: 1.8, c: GREY } as const;

export function layoutFigure(s: FigureSpec, lang: Lang): DiagramPrim[] {
  const el = lang === 'el', d: DiagramPrim[] = [], N = figureNumbers(s), tr = (g: string, e: string) => (el ? g : e);
  const { a = 0, b = 0, c = 0, angle = 0, n = 0 } = s;
  // [letter, value]: «ρ = 3».
  const name = (letter: string, v: number) => `$${letter} = ${plain(v, lang)}$`;
  // The space after each keeps «\\alpha» apart from a letter that follows it.
  const rho = tr('\\rho ', 'r'), ups = tr('\\upsilon ', 'h'), alpha = tr('\\alpha ', 'a'), beta = tr('\\beta ', 'b'), gamma = tr('\\gamma ', 'c');
  /** «= 45π ≈ 141,37»; the π only where its number is a plain one. */
  const withPi = (v: number) => { const k = v / Math.PI, short = Math.abs(k * 100 - Math.round(k * 100)) < 1e-6; return `${short ? `= ${Math.abs(k - 1) < 1e-9 ? '' : plain(k, lang)}\\pi ` : ''}${equals(v, lang)}`; };
  const facts: string[] = [];
  // With one length only the shape never changes, so the drawing itself grows with it.
  const grown = 0.6 + 0.4 * Math.min(1, a / 10);
  const corners = (pts: Point[], letters = tr('ΑΒΓΔ', 'ABCD')) => {
    const [mx, my] = [pts.reduce((x, p) => x + p[0], 0) / pts.length, pts.reduce((y, p) => y + p[1], 0) / pts.length];
    pts.forEach((p, i) => beside(d, p[0], p[1], letters[i], (Math.atan2(my - p[1], p[0] - mx) * 180) / Math.PI, { size: 20 }, 5));
  };

  switch (s.kind) {
    case 'cylinder': {
      const k = Math.min(110 / a, 210 / b), rx = a * k, h = b * k, ry = rx * 0.27;
      d.push(fill([...bow(0, 0, rx, ry, 180, 360), ...bow(0, -h, rx, ry, 0, 180)]));
      d.push(poly(bow(0, 0, rx, ry, 0, 180), HIDDEN), poly(bow(0, 0, rx, ry, 180, 360)), poly(bow(0, -h, rx, ry, 0, 360), { closed: true }), line(-rx, 0, -rx, -h), line(rx, 0, rx, -h));
      d.push(line(0, 0, 0, -h, { ...HIDDEN, c: RED }), line(0, -h, rx, -h, { c: BLUE }), dot([0, 0]), dot([0, -h]));
      beside(d, rx, -h / 2, name(ups, b), 0, { c: RED }, 10);
      beside(d, rx / 2, -h, name(rho, a), 90, { c: BLUE }, 8);
      facts.push(`$${tr('E_\\pi = 2\\pi\\rho\\upsilon', 'S = 2\\pi rh')} ${withPi(N.side)}$`, `$${tr('E_{o\\lambda} = 2\\pi\\rho(\\upsilon+\\rho)', 'A = 2\\pi r(h+r)')} ${withPi(N.area)}$`, `$V = \\pi ${rho}^2${ups} ${withPi(N.volume)}$`);
      break;
    }
    case 'cone': {
      const k = Math.min(120 / a, 220 / b), rx = a * k, h = b * k, ry = Math.min(rx * 0.27, h * 0.6);
      // Where the two edges touch the base.
      const y = -(ry * ry) / h, x = rx * Math.sqrt(1 - (ry / h) ** 2), t = (Math.asin(ry / h) * 180) / Math.PI, top: Point = [0, -h];
      d.push(fill([top, ...bow(0, 0, rx, ry, 180 - t, 360 + t)]));
      d.push(poly(bow(0, 0, rx, ry, t, 180 - t), HIDDEN), poly(bow(0, 0, rx, ry, 180 - t, 360 + t)), seg(top, [-x, y]), seg(top, [x, y], { c: GREEN, w: 3 }));
      d.push(line(0, 0, 0, -h, { ...HIDDEN, c: RED }), line(0, 0, rx, 0, { c: BLUE }), square([0, 0], 0, 90), dot([0, 0]), dot(top));
      beside(d, 0, -h * 0.42, name(ups, b), 180, { c: RED }, 6);
      beside(d, rx * 0.55, 0, name(rho, a), -90, { c: BLUE }, 5);
      beside(d, x / 2, (y - h) / 2, `$${tr('\\lambda', 'l')} ${valued(N.slant, lang)}$`, 30, { c: GREEN }, 8);
      facts.push(`$${tr('\\lambda^2 = \\upsilon^2 + \\rho^2', 'l^2 = h^2 + r^2')}$,  $${tr('E_\\pi = \\pi\\rho\\lambda', 'S = \\pi rl')} ${withPi(N.side)}$`, `$${tr('E_{o\\lambda} = \\pi\\rho(\\lambda+\\rho)', 'A = \\pi r(l+r)')} ${withPi(N.area)}$`, `$V = \\frac{1}{3}\\pi ${rho}^2${ups} ${withPi(N.volume)}$`);
      break;
    }
    case 'sphere': {
      const R = 150 * grown;
      d.push({ t: 'ellipse', cx: 0, cy: 0, rx: R, ry: R, fill: VEIL, sw: 2.5, o: 0.6 }, poly(bow(0, 0, R, R * 0.27, 0, 180), HIDDEN), poly(bow(0, 0, R, R * 0.27, 180, 360), { w: 1.8, c: SLATE }));
      d.push(line(0, 0, R, 0, { c: BLUE }), dot([0, 0]));
      beside(d, 0, 0, tr('Κ', 'O'), 180, {}, 6);
      beside(d, R / 2, 0, name(rho, a), 90, { c: BLUE }, 6);
      facts.push(`$${tr('E', 'A')} = 4\\pi ${rho}^2 ${withPi(N.area)}$`, `$V = \\frac{4}{3}\\pi ${rho}^3 ${withPi(N.volume)}$`);
      break;
    }
    case 'cube': case 'box': {
      const [x, z, y] = s.kind === 'cube' ? [a, a, a] : [a, b, c], k = Math.min(260 / (x + z * 0.4), 230 / (y + z * 0.3)) * (s.kind === 'cube' ? 1.2 * grown : 1), [w, h] = [x * k, y * k], [ox, oy] = [z * k * 0.4, -z * k * 0.3];
      const A: Point = [0, 0], B: Point = [w, 0], C: Point = [w, -h], D: Point = [0, -h], back = (p: Point): Point => [p[0] + ox, p[1] + oy];
      d.push(fill([A, B, back(B), back(C), back(D), D]));
      d.push(seg(back(A), A, HIDDEN), seg(back(A), back(B), HIDDEN), seg(back(A), back(D), HIDDEN));
      d.push(poly([A, B, C, D], { closed: true }), seg(B, back(B)), seg(C, back(C)), seg(D, back(D)), seg(back(B), back(C)), seg(back(C), back(D)));
      if (s.diagonals) d.push(seg(A, back(C), { c: RED, w: 3 }), seg(A, back(B), { ...HIDDEN, c: ORANGE }));
      const letters = s.kind === 'cube' ? [alpha, alpha, alpha] : [alpha, beta, gamma];
      beside(d, w / 2, 0, name(letters[0], x), -90, { c: BLUE }, 8);
      if (s.kind === 'box') { beside(d, w + ox / 2, oy / 2, name(letters[1], z), -40, { c: GREEN }, 8); beside(d, 0, -h / 2, name(letters[2], y), 180, { c: PURPLE }, 8); }
      const diagonal = tr('\\delta', 'd');
      facts.push(...(s.kind === 'cube' ? [`$${tr('E_{o\\lambda}', 'A')} = 6${alpha}^2 ${equals(N.area, lang)}$,  $V = ${alpha}^3 ${equals(N.volume, lang)}$`, `$${diagonal} = ${alpha}\\sqrt{3} ${equals(N.diagonal, lang)}$`]
        : [`$${tr('E_{o\\lambda} = 2(\\alpha\\beta+\\beta\\gamma+\\gamma\\alpha)', 'A = 2(ab+bc+ca)')} ${equals(N.area, lang)}$`, `$V = ${alpha}${beta}${gamma} ${equals(N.volume, lang)}$,  $${diagonal} = \\sqrt{${alpha}^2+${beta}^2+${gamma}^2} ${equals(N.diagonal, lang)}$`]));
      break;
    }
    case 'pyramid': {
      const k = Math.min(210 / a, 210 / b), w = a * k, h = b * k, [ox, oy] = [w * 0.4, -w * 0.26];
      const A: Point = [0, 0], B: Point = [w, 0], C: Point = [w + ox, oy], D: Point = [ox, oy], O: Point = [(w + ox) / 2, oy / 2], top: Point = [O[0], O[1] - h], M = mid(A, B);
      d.push(fill([A, B, C, top]));
      d.push(seg(A, D, HIDDEN), seg(D, C, HIDDEN), seg(top, D, HIDDEN), seg(O, M, HIDDEN), seg(top, O, { ...HIDDEN, c: RED, w: 2.4 }), seg(A, B), seg(B, C), seg(top, A), seg(top, B), seg(top, C), seg(top, M, { c: GREEN }));
      d.push(dot(O), dot(top), dot(M));
      beside(d, top[0], top[1], 'K', 90, {}, 5);
      beside(d, w * 0.72, 0, name(alpha, a), -90, { c: BLUE }, 8);
      beside(d, C[0], (C[1] + top[1]) / 2 - 10, name(ups, b), 0, { c: RED }, 0);
      beside(d, (A[0] + top[0]) / 2, (A[1] + top[1]) / 2, `$${tr('h', 's')} ${valued(N.slant, lang)}$`, 150, { c: GREEN }, 10);
      const slant = tr('h', 's');
      facts.push(`$${slant}^2 = ${ups}^2 + (\\frac{${alpha}}{2})^2$,  $${tr('E_\\pi', 'S')} = 2${alpha}${slant} ${equals(N.side, lang)}$`, `$${tr('E_{o\\lambda}', 'A')} = 2${alpha}${slant} + ${alpha}^2 ${equals(N.area, lang)}$`, `$V = \\frac{1}{3}${alpha}^2${ups} ${equals(N.volume, lang)}$`);
      break;
    }
    case 'square': case 'rectangle': case 'parallelogram': case 'rhombus': case 'trapezium': {
      const [high, low, up, shift] = s.kind === 'square' ? [a, a, a, 0] : s.kind === 'rectangle' ? [b, a, a, 0] : s.kind === 'trapezium' ? [c, a, b, (a - b) / 2] : [N.height, a, a, (s.kind === 'rhombus' ? a : b) * Math.cos(rad(angle))];
      const wide = Math.max(low, shift + up) - Math.min(0, shift), k = Math.min(300 / wide, 200 / high) * (s.kind === 'square' ? 1.2 * grown : 1);
      const A: Point = [shift * k, -high * k], B: Point = [0, 0], C: Point = [low * k, 0], D: Point = [(shift + up) * k, -high * k];
      d.push(fill([A, B, C, D]), poly([A, B, C, D], { closed: true, w: 3 }));
      const right = s.kind === 'square' || s.kind === 'rectangle';
      if (right) d.push(square(A, 0, 270), square(B, 0, 90), square(C, 90, 180), square(D, 180, 270));
      if (s.diagonals) {
        d.push(seg(A, C, { c: ORANGE }), seg(B, D, { c: ORANGE }));
        if (s.kind !== 'trapezium') { const O = mid(A, C); d.push(dot(O)); if (s.kind === 'square' || s.kind === 'rhombus') { const at = (Math.atan2(B[1] - D[1], D[0] - B[0]) * 180) / Math.PI; d.push(square(O, at, at + 90, 9)); } beside(d, O[0], O[1], 'O', 0, {}, 8); }
      }
      // The height falls inside when it can, from whichever corner is over the base.
      if (!right) {
        const from = A[0] >= 0 ? A : D, foot: Point = [from[0], 0];
        if (foot[0] > C[0]) d.push(seg(C, foot, HIDDEN));
        d.push(seg(from, foot, { dash: true, c: RED, w: 2.2 }), square(foot, foot[0] > C[0] - 14 ? 180 : 0, 90));
        beside(d, foot[0], from[1] / 2, `$${ups} ${valued(s.kind === 'trapezium' ? c : N.height, lang)}$`, 0, { c: RED }, 6);
        if (s.kind !== 'trapezium' && Math.abs(angle - 90) > 0.5) { d.push(arc(B, 30, 0, angle, PURPLE)); beside(d, 34 * Math.cos(rad(angle / 2)), -34 * Math.sin(rad(angle / 2)), `$${plain(angle, lang)}^\\circ$`, angle / 2, { size: 17, c: PURPLE }, 3); }
      }
      corners([A, B, C, D]);
      beside(d, (low * k) / 2, 0, name(s.kind === 'trapezium' ? tr('\\mathrm{B}', 'B') : alpha, a), -90, { c: BLUE }, 8);
      if (s.kind === 'rectangle') beside(d, C[0], (C[1] + D[1]) / 2, name(beta, b), 0, { c: GREEN }, 8);
      if (s.kind === 'parallelogram') beside(d, (C[0] + D[0]) / 2, (C[1] + D[1]) / 2, name(beta, b), 0, { c: GREEN }, 8);
      if (s.kind === 'trapezium') beside(d, (A[0] + D[0]) / 2, A[1], name(beta, b), 90, { c: GREEN }, 8);
      const E = tr('E', 'A'), P = tr('\\Pi', 'P');
      if (s.kind === 'square') facts.push(`$${E} = ${alpha}^2 ${equals(N.area, lang)}$,  $${P} = 4${alpha} ${equals(N.perimeter, lang)}$`, ...(s.diagonals ? [`$${tr('\\delta', 'd')} = ${alpha}\\sqrt{2} ${equals(N.diagonal, lang)}$`, tr('Διαγώνιοι ίσες, κάθετες, διχοτομούνται', 'Diagonals: equal, perpendicular, they bisect each other')] : []));
      if (s.kind === 'rectangle') facts.push(`$${E} = ${alpha}${beta} ${equals(N.area, lang)}$,  $${P} = 2(${alpha}+${beta}) ${equals(N.perimeter, lang)}$`, ...(s.diagonals ? [`$${tr('\\delta', 'd')} = \\sqrt{${alpha}^2+${beta}^2} ${equals(N.diagonal, lang)}$`, tr('Διαγώνιοι ίσες, διχοτομούνται', 'Diagonals: equal, they bisect each other')] : []));
      if (s.kind === 'parallelogram') facts.push(`$${E} = ${alpha}${ups} ${equals(N.area, lang)}$,  $${P} = 2(${alpha}+${beta}) ${equals(N.perimeter, lang)}$`, ...(s.diagonals ? [tr('Οι διαγώνιοι διχοτομούνται', 'The diagonals bisect each other')] : []));
      if (s.kind === 'rhombus') facts.push(`$${E} = ${alpha}${ups} ${equals(N.area, lang)}$,  $${P} = 4${alpha} ${equals(N.perimeter, lang)}$`, ...(s.diagonals ? [`$${E} = \\frac{1}{2}${tr('\\delta', 'd')}_1${tr('\\delta', 'd')}_2$,  $${tr('\\delta', 'd')}_1 ${equals(N.long, lang)}$,  $${tr('\\delta', 'd')}_2 ${equals(N.short, lang)}$`, tr('Διαγώνιοι κάθετες, διχοτομούν τις γωνίες', 'Diagonals: perpendicular, they bisect the angles')] : []));
      if (s.kind === 'trapezium') facts.push(`$${E} = \\frac{(${tr('\\mathrm{B}', 'B')}+${beta})${ups}}{2} ${equals(N.area, lang)}$`, tr(`Διάμεσος: $\\frac{\\mathrm{B}+\\beta}{2} ${equals(N.middle, lang)}$`, `Midline: $\\frac{B+b}{2} ${equals(N.middle, lang)}$`));
      break;
    }
    case 'polygon': {
      const R = 160 * grown, step = 360 / n, at = (i: number): Point => { const t = rad(270 - step / 2 + i * step); return [R * Math.cos(t), -R * Math.sin(t)]; };
      const pts = Array.from({ length: n }, (_, i) => at(i)), M = mid(pts[0], pts[1]);
      d.push({ t: 'ellipse', cx: 0, cy: 0, rx: R, ry: R, sw: 1.6, c: GREY }, fill(pts), poly(pts, { closed: true, w: 3 }));
      d.push(line(0, 0, ...pts[0], { c: BLUE }), line(0, 0, ...pts[1], { c: BLUE }), line(0, 0, ...M, { c: RED, dash: true }), square(M, 90, 180, 9), dot([0, 0]), ...pts.map((p) => dot(p)));
      d.push(arc([0, 0], 26, 270 - step / 2, 270 + step / 2, PURPLE));
      beside(d, 0, 0, 'O', 90, {}, 6);
      beside(d, pts[0][0] / 2, pts[0][1] / 2, name('R', a), 180, { c: BLUE, size: 18 }, 6);
      beside(d, M[0], R, `$\\lambda_{${n}} ${valued(N.side, lang)}$`, -90, { size: 18 }, 10);
      facts.push(`$\\omega_{${n}} = \\frac{360^\\circ}{${n}} ${equals(N.central, lang)}^\\circ$,  $\\varphi_{${n}} ${equals(N.inner, lang)}^\\circ$`, `$\\alpha_{${n}} ${valued(N.apothem, lang)}$,  $${tr('E', 'A')} = \\frac{1}{2}P_{${n}}\\alpha_{${n}} ${equals(N.area, lang)}$`);
      break;
    }
    case 'circles': {
      const left = Math.min(-a, c - b), right = Math.max(a, c + b), k = Math.min(400 / (right - left), 250 / (2 * Math.max(a, b))), O: Point = [0, 0], L: Point = [c * k, 0], meet = circlesMeet(s);
      d.push({ t: 'ellipse', cx: 0, cy: 0, rx: a * k, ry: a * k, sw: 3, c: BLUE }, { t: 'ellipse', cx: L[0], cy: 0, rx: b * k, ry: b * k, sw: 3, c: ORANGE });
      if (c > 0) d.push(seg(O, L, { c: RED }));
      const up = 118, down = 60, R1: Point = [a * k * Math.cos(rad(up)), -a * k * Math.sin(rad(up))], R2: Point = [L[0] + b * k * Math.cos(rad(down)), -b * k * Math.sin(rad(down))];
      d.push(seg(O, R1, { c: BLUE, w: 2, dash: true }), seg(L, R2, { c: ORANGE, w: 2, dash: true }), dot(O), ...(c > 0 ? [dot(L)] : []));
      const x = c ? ((c * c + a * a - b * b) / (2 * c)) * k : 0;
      if (meet === 'cut') { const y = Math.sqrt((a * k) ** 2 - x * x); d.push(line(x, -y, x, y, { ...HIDDEN, c: GREEN }), dot([x, -y], GREEN), dot([x, y], GREEN)); beside(d, x, -y, tr('Α', 'A'), 90, { c: GREEN }, 7); beside(d, x, y, tr('Β', 'B'), -90, { c: GREEN }, 7); }
      if (meet === 'touch-in' || meet === 'touch-out') { const at = meet === 'touch-in' && b > a ? -a * k : a * k; d.push(dot([at, 0], GREEN)); beside(d, at, 0, tr('Α', 'A'), 60, { c: GREEN }, 7); }
      beside(d, 0, 0, tr('Κ', 'K'), 225, {}, 6);
      if (c > 0) beside(d, L[0], 0, tr('Λ', 'L'), 315, {}, 6);
      beside(d, R1[0] / 2, R1[1] / 2, name('R', a), 180, { c: BLUE, size: 18 }, 5);
      beside(d, (L[0] + R2[0]) / 2, R2[1] / 2, name(rho, b), 0, { c: ORANGE, size: 18 }, 5);
      const del = tr('\\delta', 'd'), diff = Math.abs(a - b), P = (v: number) => plain(v, lang);
      facts.push(c > 0 ? `$${tr('\\mathrm{K\\Lambda}', 'KL')} = ${del} = ${P(c)}$,  $R+${rho} = ${P(a + b)}$,  $|R-${rho}| = ${P(diff)}$` : `$${del} = 0$`);
      facts.push({
        same: diff < 1e-9 ? tr('Ίσοι κύκλοι με το ίδιο κέντρο: συμπίπτουν', 'Equal circles with one centre: they are the same') : tr('Ομόκεντροι κύκλοι', 'Concentric circles'),
        inside: `${tr('Ο ένας μέσα στον άλλον', 'One inside the other')}: $${del} < |R-${rho}|$`, 'touch-in': `${tr('Εφάπτονται εσωτερικά', 'They touch from inside')}: $${del} = |R-${rho}|$`,
        cut: `${tr('Τέμνονται σε δύο σημεία', 'They cross at two points')}: $|R-${rho}| < ${del} < R+${rho}$`, 'touch-out': `${tr('Εφάπτονται εξωτερικά', 'They touch from outside')}: $${del} = R+${rho}$`, apart: `${tr('Ο ένας έξω από τον άλλον', 'Apart')}: $${del} > R+${rho}$`,
      }[meet]);
      break;
    }
    case 'sector': {
      const R = 155 * grown, O: Point = [0, 0], to: Point = [R * Math.cos(rad(angle)), -R * Math.sin(rad(angle))];
      d.push({ t: 'ellipse', cx: 0, cy: 0, rx: R, ry: R, sw: 1.6, c: GREY }, fill([O, ...bow(0, 0, R, R, 0, angle)], '#fed7aa'));
      d.push(line(0, 0, R, 0, { c: BLUE, w: 3 }), line(0, 0, ...to, { c: BLUE, w: 3 }), poly(bow(0, 0, R, R, 0, angle), { w: 4.5, c: ORANGE }), arc(O, 28, 0, angle, PURPLE), dot(O), dot([R, 0]), dot(to));
      beside(d, 0, 0, 'O', 180 + angle / 2, {}, 6);
      beside(d, R, 0, tr('Α', 'A'), 0, {}, 6);
      beside(d, ...to, tr('Β', 'B'), angle, {}, 6);
      beside(d, R / 2, 0, name('R', a), -90, { c: BLUE, size: 18 }, 6);
      beside(d, 30 * Math.cos(rad(angle / 2)), -30 * Math.sin(rad(angle / 2)), `$${plain(angle, lang)}^\\circ$`, angle / 2, { c: PURPLE, size: 18 }, 4);
      facts.push(`$${tr('\\ell', 'l')} = \\frac{\\pi R\\mu}{180} ${withPi(N.arc)}$`, `$${tr('E', 'A')} = \\frac{\\pi R^2\\mu}{360} ${withPi(N.area)}$`);
      break;
    }
    case 'chord': {
      const R = 135, k = R / a, half = (b * k) / 2, y = N.apothem * k, A: Point = [-half, y], B: Point = [half, y], M: Point = [0, y], O: Point = [0, 0], whole = isDiameter(s);
      d.push({ t: 'ellipse', cx: 0, cy: 0, rx: R, ry: R, sw: 3 });
      if (!whole) d.push(seg(O, A, { c: BLUE }), seg(O, B, { c: BLUE, dash: true, w: 1.8 }), seg(O, M, { c: RED }), square(M, 90, 0, 10));
      d.push(seg(A, B, { c: GREEN, w: 3.5 }), dot(O), dot(A), dot(B), ...(whole ? [] : [dot(M)]));
      beside(d, 0, 0, 'O', 90, {}, 6);
      beside(d, ...A, tr('Α', 'A'), 200, {}, 6);
      beside(d, ...B, tr('Β', 'B'), 340, {}, 6);
      if (!whole) { beside(d, 0, y, tr('Μ', 'M'), -90, {}, 6); beside(d, -half / 2, y / 2, name('R', a), 135, { c: BLUE, size: 18 }, 5); beside(d, 0, y / 2, `$${tr('\\alpha', 'd')} ${valued(N.apothem, lang)}$`, 0, { c: RED, size: 18 }, 6); }
      facts.push(...(whole ? [`$${tr('\\mathrm{AB}', 'AB')} = 2R = ${plain(b, lang)}$`, tr('Η μεγαλύτερη χορδή του κύκλου', 'The longest chord of the circle')]
        : [`$${tr('\\mathrm{AB}', 'AB')} = ${plain(b, lang)}$,  $${tr('\\alpha', 'd')}^2 = R^2 - (\\frac{${tr('\\mathrm{AB}', 'AB')}}{2})^2$`, tr('Το απόστημα περνά από το μέσο της χορδής', 'The perpendicular from the centre bisects the chord')]));
      break;
    }
    case 'inscribed': {
      const R = 135, on = (deg: number): Point => [R * Math.cos(rad(deg)), -R * Math.sin(rad(deg))], A = on(270 - angle), B = on(270 + angle), G = on(102), O: Point = [0, 0], toward = (p: Point, q: Point) => (Math.atan2(p[1] - q[1], q[0] - p[0]) * 180) / Math.PI;
      const from = toward(G, A), to = toward(G, B);
      d.push({ t: 'ellipse', cx: 0, cy: 0, rx: R, ry: R, sw: 2.5 }, poly(bow(0, 0, R, R, 270 - angle, 270 + angle), { w: 5, c: ORANGE }));
      d.push(seg(O, A, { c: BLUE }), seg(O, B, { c: BLUE }), seg(G, A, { c: RED }), seg(G, B, { c: RED }), arc(O, 24, 270 - angle, 270 + angle, BLUE), arc(G, 38, from, to < from ? to + 360 : to, RED), dot(O), dot(A), dot(B), dot(G));
      beside(d, ...G, tr('Γ', 'C'), 102, {}, 6);
      beside(d, ...A, tr('Α', 'A'), 270 - angle, {}, 6);
      beside(d, ...B, tr('Β', 'B'), 270 + angle, {}, 6);
      beside(d, 0, 0, 'O', 90, {}, 6);
      const middle = rad((from + (to < from ? to + 360 : to)) / 2);
      beside(d, G[0] + 42 * Math.cos(middle), G[1] - 42 * Math.sin(middle), `$${plain(angle, lang)}^\\circ$`, 270, { c: RED, size: 18 }, 3);
      beside(d, 0, 26, `$${plain(2 * angle, lang)}^\\circ$`, 270, { c: BLUE, size: 18 }, 3);
      const hat = (x: string) => (el ? `\\hat{\\mathrm{${x}}}` : `\\hat{${x}}`);
      facts.push(`$${hat(tr('AO B', 'AOB').replace(' ', ''))} = 2\\cdot${hat(tr('A\\Gamma B', 'ACB'))} = ${plain(2 * angle, lang)}^\\circ$`, angle === 90 ? tr('Εγγεγραμμένη σε ημικύκλιο: ορθή', 'In a semicircle: a right angle') : tr('Η εγγεγραμμένη είναι το μισό της επίκεντρης', 'The inscribed angle is half the central one'));
      break;
    }
    case 'parallels': {
      const H = 62, W = 215, x = H / Math.tan(rad(angle)), P: Point = [x, -H], Q: Point = [-x, H], reach = 62 / Math.sin(rad(angle)), dx = reach * Math.cos(rad(angle)), dy = reach * Math.sin(rad(angle));
      d.push(line(-W, -H, W, -H, { w: 3 }), line(-W, H, W, H, { w: 3 }), line(Q[0] - dx, Q[1] + dy, P[0] + dx, P[1] - dy, { w: 3, c: SLATE }), dot(P), dot(Q));
      const right = Math.abs(angle - 90) < 1e-9;
      for (const p of [P, Q]) {
        for (const [from, to, c, letter] of [[0, angle, RED, '\\omega'], [angle, 180, BLUE, '\\varphi'], [180, 180 + angle, RED, '\\omega'], [180 + angle, 360, BLUE, '\\varphi']] as const) {
          if (right) { d.push(square(p, from, to)); continue; }
          const half = rad((to - from) / 2), far = Math.max(42, 15 / Math.sin(half)), m = rad((from + to) / 2);
          d.push(arc(p, c === RED ? 24 : 19, from, to, c), say(p[0] + far * Math.cos(m), p[1] - far * Math.sin(m), `$${letter}$`, { size: 19, c }));
        }
      }
      d.push(say(W + 8, -H, '$\\varepsilon_1$', { align: 'left' }), say(W + 8, H, '$\\varepsilon_2$', { align: 'left' }));
      facts.push(right ? '$\\omega = \\varphi = 90^\\circ$' : `$\\omega = ${plain(angle, lang)}^\\circ$,  $\\varphi = 180^\\circ - \\omega = ${plain(N.other, lang)}^\\circ$`, tr('Εντός εναλλάξ ίσες, εντός εκτός επί τα αυτά ίσες', 'Alternate angles equal, corresponding angles equal'), tr('Εντός επί τα αυτά: παραπληρωματικές', 'Interior angles on one side add up to 180°'));
      break;
    }
  }
  // The board reads «$x $» as money, not as a formula.
  return told(d, facts).map((p) => (p.t === 'label' ? { ...p, text: p.text.replace(/\$([^$]*)\$/g, (_, m: string) => `$${m.trim()}$`) } : p));
}

/** The formulas under the drawing, in the middle of it. */
function told(d: DiagramPrim[], facts: string[]): DiagramPrim[] {
  const xs: number[] = [], ys: number[] = [];
  for (const p of d) {
    if (p.t === 'line') { xs.push(p.x1, p.x2); ys.push(p.y1, p.y2); }
    else if (p.t === 'poly') for (const [x, y] of p.pts) { xs.push(x); ys.push(y); }
    else if (p.t === 'ellipse') { xs.push(p.cx - p.rx, p.cx + p.rx); ys.push(p.cy + p.ry); }
    else if (p.t === 'label') ys.push(p.y + p.size * 0.8);
  }
  const x = (Math.min(...xs) + Math.max(...xs)) / 2;
  let y = Math.max(...ys) + 34;
  for (const text of facts) { d.push(say(x, y, text, { size: 18, c: SLATE })); y += /\\frac/.test(text) ? 44 : 34; }
  return d;
}
