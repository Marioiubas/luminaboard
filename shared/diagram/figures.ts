import type { DiagramParam, DiagramPrim } from './types';
import { BLUE, GREEN, GREY, ORANGE, PURPLE, RED, SLATE, beside, equals, line, plain, rad, say, valued, type Lang } from './exactKit';

/** The figures of school geometry with their measures: solids, quadrilaterals, regular polygons, two circles, parts of a circle, lines and their angles, tangents, similar triangles, two sets. */
export const FIGURES = ['cylinder', 'cone', 'sphere', 'cube', 'box', 'pyramid', 'square', 'rectangle', 'parallelogram', 'rhombus', 'trapezium', 'polygon', 'circles', 'disc', 'sector', 'chord', 'inscribed', 'parallels', 'lines', 'strip', 'angle', 'line-circle', 'tangents', 'thales', 'similar', 'sets'] as const;
export type FigureKind = (typeof FIGURES)[number];
type Key = 'a' | 'b' | 'c' | 'angle' | 'n' | 'k';
/** What is coloured of two sets: A∪B, A∩B, A−B, B−A, their symmetric difference, A′, (A∪B)′. */
export const SET_PARTS = ['union', 'both', 'first', 'second', 'one', 'not', 'neither'] as const;
export type SetPart = (typeof SET_PARTS)[number];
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
  k?: number;
  diagonals?: boolean;
  /** Two sets: what is coloured. Their numbers are probabilities, and only there when they were asked for. */
  part?: SetPart;
}

interface Measure { key: Key; label: string; or: number; min: number; max: number; step: number; least: number; most: number; unit?: string; called: RegExp }
const length = (key: Key, label: string, or: number, called: RegExp, max = 10): Measure => ({ key, label, or, min: 0.5, max, step: 0.5, least: 0.1, most: 1000, called });
const degrees = (label: string, or: number, min: number, max: number, called: RegExp): Measure => ({ key: 'angle', label, or, min, max, step: 1, least: min, most: max, unit: '°', called });
const chance = (key: Key, label: string, or: number, called: RegExp): Measure => ({ key, label, or, min: 0, max: 1, step: 0.05, least: 0, most: 1, called });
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
  disc: { el: 'Κύκλος', en: 'Circle', of: [length('a', 'R', 4, /^(?:ακτινασ?|radius|r|ρ)$/)] },
  sector: { el: 'Κυκλικός τομέας', en: 'Circular sector', of: [length('a', 'R', 6, /^(?:ακτινασ?|radius|r|ρ)$/), degrees('μ', 60, 5, 355, ANGLE)] },
  chord: { el: 'Χορδή και απόστημα', en: 'Chord of a circle', of: [length('a', 'R', 5, /^(?:ακτινασ?|radius|r|ρ)$/), length('b', 'ΑΒ', 8, /^(?:χορδη[σς]?|chord|αβ|ab|λ)$/, 20)] },
  inscribed: { el: 'Εγγεγραμμένη και επίκεντρη γωνία', en: 'Inscribed and central angle', of: [degrees('φ', 40, 10, 90, /^(?:(?:εγγεγραμμενη )?γωνια|(?:inscribed )?angle|φ)$/)] },
  parallels: { el: 'Παράλληλες ευθείες και τέμνουσα', en: 'Parallel lines cut by a transversal', of: [degrees('ω', 60, 25, 155, ANGLE)] },
  lines: { el: 'Τεμνόμενες ευθείες', en: 'Two crossing lines', of: [degrees('ω', 60, 15, 165, ANGLE)] },
  strip: { el: 'Παράλληλες ευθείες', en: 'Parallel lines', of: [length('a', 'δ', 4, /^(?:αποσταση|distance|δ|d)$/)] },
  angle: { el: 'Διχοτόμος γωνίας', en: 'Bisector of an angle', of: [degrees('ω', 60, 10, 175, ANGLE)] },
  'line-circle': { el: 'Ευθεία και κύκλος', en: 'A line and a circle', of: [length('a', 'R', 4, /^(?:ακτινασ?|radius|r|ρ)$/), { ...length('b', 'δ', 4, /^(?:αποσταση|distance|δ|d)$/), min: 0, least: 0 }] },
  tangents: { el: 'Εφαπτόμενα τμήματα', en: 'Tangents from a point', of: [length('a', 'R', 3, /^(?:ακτινασ?|radius|r|ρ)$/), length('b', 'ΟΡ', 5, /^(?:αποσταση|distance|δ|d|ορ|op)$/)] },
  thales: { el: 'Θεώρημα του Θαλή', en: 'Theorem of Thales', of: [length('a', 'ΑΒ', 4, /^(?:αβ|ab)$/), length('b', 'ΒΓ', 6, /^(?:βγ|bc)$/), length('c', 'ΔΕ', 5, /^(?:δε|de)$/)] },
  similar: { el: 'Όμοια τρίγωνα', en: 'Similar triangles', of: [length('a', 'α', 5, /^(?:α|a)$/), length('b', 'β', 4, /^(?:β|b)$/), length('c', 'γ', 3, /^(?:γ|c)$/), { key: 'k', label: 'λ', or: 1.5, min: 0.5, max: 3, step: 0.1, least: 0.2, most: 5, called: /^(?:λογο[σς](?: ομοιοτητα[σς])?|ratio|λ|k)$/ }] },
  sets: { el: 'Δύο σύνολα', en: 'Two sets', of: [chance('a', 'P(A)', 0.5, /^(?:α|a|p a|p α)$/), chance('b', 'P(B)', 0.4, /^(?:β|b|p b|p β)$/), chance('c', 'P(A∩B)', 0.2, /^(?:τομη[σς]?|intersection|α τομη β|a and b)$/)] },
};
/** The measures of this very figure: two sets have none until their probabilities are asked for. */
const measuresOf = (s: Pick<FigureSpec, 'kind' | 'a'>) => (s.kind === 'sets' && s.a === undefined ? [] : MEASURES[s.kind].of);
/** How far a measure can go while the others stay as they are: a chord fits in its circle, three sides close. */
function limits(s: FigureSpec, key: Key): [number, number] | null {
  const { a = 0, b = 0, c = 0 } = s, tidy = (v: number) => Math.round(v * 1000) / 1000;
  if (s.kind === 'chord' && key === 'b') return [0.1, 2 * a];
  if (s.kind === 'tangents' && key === 'b') return [tidy(a * 1.15), Math.max(1000, a * 2)];
  // Past one to five the lines would lie on one another.
  if (s.kind === 'thales' && key !== 'c') { const other = key === 'a' ? b : a; return [tidy(other / 5), other * 5]; }
  if (s.kind === 'similar' && key !== 'k') { const [p, q] = key === 'a' ? [b, c] : key === 'b' ? [a, c] : [a, b]; return [tidy(Math.max(0.1, Math.abs(p - q) + 0.06 * (p + q))), tidy((p + q) * 0.96)]; }
  if (s.kind === 'sets') return key === 'c' ? [tidy(Math.max(0, a + b - 1)), Math.min(a, b)] : [c, tidy(Math.min(1, 1 + c - (key === 'a' ? b : a)))];
  return null;
}
const within = (v: number, at: [number, number] | null) => (at ? Math.min(at[1], Math.max(at[0], v)) : v);
/** Of these the diagonals can be asked for. */
export const HAS_DIAGONALS = new Set<FigureKind>(['square', 'rectangle', 'parallelogram', 'rhombus', 'trapezium', 'box', 'cube']);

export function sanitizeFigure(o: Record<string, unknown>, title?: string): FigureSpec | null {
  if (!FIGURES.includes(o.kind as FigureKind)) return null;
  const kind = o.kind as FigureKind, s: FigureSpec = { type: 'figure', ...(title ? { title } : {}), kind };
  const bare = kind === 'sets' && !MEASURES.sets.of.some((m) => typeof o[m.key] === 'number');
  for (const m of bare ? [] : MEASURES[kind].of) {
    const v = o[m.key], n = typeof v === 'number' && Number.isFinite(v) ? Math.min(m.most, Math.max(m.least, v)) : m.or;
    s[m.key] = m.key === 'n' ? Math.round(n) : n;
  }
  if (HAS_DIAGONALS.has(kind) && o.diagonals === true) s.diagonals = true;
  // A chord is never longer than the diameter, and the long base of a trapezium is the long one.
  if (kind === 'chord' || kind === 'tangents' || kind === 'thales') s.b = within(s.b!, limits(s, 'b'));
  if (kind === 'similar') s.c = within(s.c!, limits(s, 'c'));
  if (kind === 'sets') { if (!bare) s.c = within(s.c!, limits(s, 'c')); if (SET_PARTS.includes(o.part as SetPart)) s.part = o.part as SetPart; }
  if (kind === 'trapezium' && s.b! > s.a!) [s.a, s.b] = [s.b, s.a];
  return s;
}

const POLYGONS: Record<number, [string, string]> = { 3: ['Ισόπλευρο τρίγωνο σε κύκλο', 'Equilateral triangle in a circle'], 4: ['Τετράγωνο σε κύκλο', 'Square in a circle'], 5: ['Κανονικό πεντάγωνο', 'Regular pentagon'], 6: ['Κανονικό εξάγωνο', 'Regular hexagon'], 7: ['Κανονικό επτάγωνο', 'Regular heptagon'], 8: ['Κανονικό οκτάγωνο', 'Regular octagon'], 9: ['Κανονικό εννεάγωνο', 'Regular nonagon'], 10: ['Κανονικό δεκάγωνο', 'Regular decagon'], 12: ['Κανονικό δωδεκάγωνο', 'Regular dodecagon'] };
export function figureTitle(s: FigureSpec, lang: Lang): string {
  const i = lang === 'el' ? 0 : 1;
  if (s.kind === 'polygon') return POLYGONS[s.n!]?.[i] ?? (i ? `Regular polygon with ${s.n} sides` : `Κανονικό πολύγωνο με ${s.n} πλευρές`);
  if (s.kind === 'chord' && isDiameter(s)) return i ? 'Diameter of a circle' : 'Διάμετρος κύκλου';
  if (s.kind === 'lines' && isRight(s)) return i ? 'Perpendicular lines' : 'Κάθετες ευθείες';
  if (s.kind === 'line-circle') { const at = lineMeets(s); return at === 'touch' ? (i ? 'Tangent to a circle' : 'Εφαπτομένη κύκλου') : at === 'cut' ? (i ? 'Line that cuts a circle' : 'Τέμνουσα κύκλου') : MEASURES[s.kind][lang]; }
  if (s.kind === 'sets' && s.part) return ({ union: ['Ένωση συνόλων', 'Union of two sets'], both: ['Τομή συνόλων', 'Intersection of two sets'], first: ['Διαφορά συνόλων', 'Difference of two sets'], second: ['Διαφορά συνόλων', 'Difference of two sets'], one: ['Μόνο στο ένα από τα δύο', 'In exactly one of the two'], not: ['Συμπλήρωμα συνόλου', 'Complement of a set'], neither: ['Σε κανένα από τα δύο', 'In neither of the two'] } as const)[s.part][i];
  return MEASURES[s.kind][lang];
}
const isRight = (s: FigureSpec) => Math.abs(s.angle! - 90) < 1e-9;
export const lineMeets = (s: Pick<FigureSpec, 'a' | 'b'>): 'cut' | 'touch' | 'apart' => (Math.abs(s.b! - s.a!) < 1e-9 ? 'touch' : s.b! < s.a! ? 'cut' : 'apart');
const isDiameter = (s: FigureSpec) => Math.abs(s.b! - 2 * s.a!) < 1e-9;

export const figureParams = (s: FigureSpec): DiagramParam[] => measuresOf(s).map((m) => {
  const value = s[m.key]!, at = limits(s, m.key);
  // A radius of 25 gets a slider that reaches past it.
  const max = m.unit || m.key === 'n' || m.key === 'k' || s.kind === 'sets' ? m.max : Math.max(m.max, Math.ceil((value * 1.5) / 5) * 5);
  return { name: m.key, label: m.label, value, min: at ? Math.max(m.min, at[0]) : Math.min(m.min, value), max: at ? Math.min(at[1], Math.max(max, value)) : Math.max(max, value), step: max > 60 && !m.unit ? 1 : m.step, ...(m.unit ? { unit: m.unit } : {}), least: at ? at[0] : m.least, most: at ? Math.min(at[1], m.most) : m.most };
});
/** «ακτίνα», «ύψος», «πλευρές»: which measure of this figure it is. */
export const figureParamNamed = (s: FigureSpec, said: string): Key | null => {
  const t = said.replace(/ς/g, 'σ').replace(/^(?:(?:η|ο|το|τη|την|τον|τισ|the) )+/, '');
  return measuresOf(s).find((m) => m.called.test(t))?.key ?? null;
};
export function setFigureParam(s: FigureSpec, name: string, value: number): FigureSpec | null {
  const m = measuresOf(s).find((x) => x.key === name);
  if (!m) return null;
  const next = { ...s, [m.key]: m.key === 'n' ? Math.round(value) : within(value, limits(s, m.key)) };
  // The two bases do not change places under the finger.
  if (s.kind === 'trapezium' && next.b! > next.a!) next[name === 'a' ? 'a' : 'b'] = name === 'a' ? s.b : s.a;
  if (s.kind === 'chord' || s.kind === 'tangents') next.b = within(next.b!, limits(next, 'b'));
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
    case 'disc': return { around: 2 * Math.PI * a, area: Math.PI * a * a };
    case 'sector': return { arc: (Math.PI * a * angle) / 180, area: (Math.PI * a * a * angle) / 360 };
    case 'chord': return { apothem: Math.sqrt(Math.max(0, a * a - (b * b) / 4)) };
    case 'inscribed': return { central: 2 * angle };
    case 'parallels': case 'lines': return { other: 180 - angle };
    case 'strip': return {};
    case 'angle': return { half: angle / 2 };
    case 'line-circle': return b < a ? { chord: 2 * Math.sqrt(a * a - b * b) } : {};
    case 'tangents': return { tangent: Math.sqrt(b * b - a * a), angle: (2 * Math.asin(a / b) * 180) / Math.PI };
    case 'thales': return { ef: (c * b) / a, ratio: a / b };
    case 'similar': { const k = s.k!; return { a: a * k, b: b * k, c: c * k, areas: k * k }; }
    case 'sets': return s.a === undefined ? {} : { union: a + b - c, both: c, first: a - c, second: b - c, one: a + b - 2 * c, not: 1 - a, neither: 1 - (a + b - c) };
  }
}
export const describeFigure = (s: FigureSpec): string => {
  const r = (v: number) => String(Math.round(v * 100) / 100);
  return [figureTitle(s, 'en'), ...measuresOf(s).map((m) => `${m.label} = ${r(s[m.key]!)}${m.unit ?? ''}`), ...(s.part ? [`coloured: ${SET_TEX[s.part].replace(/\\(\w+) ?/g, (_, x: string) => (({ cup: '∪', cap: '∩', setminus: '−' }) as Record<string, string>)[x] ?? x)}`] : []), ...(s.kind === 'circles' ? [`they ${{ same: 'have the same centre', inside: 'lie one inside the other', 'touch-in': 'touch from inside', cut: 'cross at two points', 'touch-out': 'touch from outside', apart: 'lie apart' }[circlesMeet(s)]}`] : []), ...Object.entries(figureNumbers(s)).map(([k, v]) => `${k} ${r(v)}`)].join(', ');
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
/** The names of the parts of two sets, as formulas. */
export const SET_TEX: Record<SetPart, string> = { union: 'A\\cup B', both: 'A\\cap B', first: 'A - B', second: 'B - A', one: '(A - B)\\cup (B - A)', not: "A'", neither: "(A\\cup B)'" };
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
    case 'disc': {
      const R = 150 * grown;
      d.push({ t: 'ellipse', cx: 0, cy: 0, rx: R, ry: R, sw: 3.5, c: ORANGE, fill: VEIL }, line(-R, 0, 0, 0, { dash: true, c: GREY, w: 2 }), line(0, 0, R, 0, { c: BLUE, w: 3 }), dot([0, 0]), dot([R, 0]));
      beside(d, 0, 0, 'O', 90, {}, 6);
      beside(d, R / 2, 0, name('R', a), 90, { c: BLUE, size: 18 }, 6);
      beside(d, -R / 2, 0, `$${tr('\\delta', 'd')} = ${plain(2 * a, lang)}$`, -90, { c: SLATE, size: 17 }, 6);
      facts.push(`$${tr('L', 'C')} = 2\\pi R ${withPi(N.around)}$${tr(' (μήκος του κύκλου)', ' (circumference)')}`, `$${tr('E', 'A')} = \\pi R^2 ${withPi(N.area)}$${tr(' (εμβαδόν)', ' (area)')}`);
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
    case 'lines': {
      const W = 190, H = 140, dx = Math.min(W, H / Math.tan(rad(Math.min(angle, 180 - angle)))) * (angle > 90 ? -1 : 1), dy = Math.abs(dx * Math.tan(rad(angle))), right = isRight(s), top: Point = right ? [0, -H] : [dx, -dy];
      d.push(line(-W, 0, W, 0, { w: 3 }), line(-top[0], -top[1], ...top, { w: 3, c: SLATE }), dot([0, 0]));
      if (right) d.push(square([0, 0], 0, 90, 16));
      else for (const [from, to, c, r, letter] of [[0, angle, RED, 30, '\\omega'], [180, 180 + angle, RED, 30, '\\omega'], [angle, 180, BLUE, 23, '\\varphi'], [180 + angle, 360, BLUE, 23, '\\varphi']] as const) {
        const m = rad((from + to) / 2), far = Math.max(r + 16, 15 / Math.sin(rad((to - from) / 2)));
        d.push(arc([0, 0], r, from, to, c), say(far * Math.cos(m), -far * Math.sin(m), `$${letter}$`, { size: 20, c }));
      }
      d.push(say(W + 8, 0, '$\\varepsilon_1$', { align: 'left' }));
      beside(d, ...top, '$\\varepsilon_2$', (Math.atan2(-top[1], top[0]) * 180) / Math.PI, {}, 6);
      facts.push(right ? '$\\varepsilon_1\\perp\\varepsilon_2$' : `$\\omega = ${plain(angle, lang)}^\\circ$,  $\\varphi = 180^\\circ - \\omega = ${plain(N.other, lang)}^\\circ$`, right ? tr('Σχηματίζουν τέσσερις ορθές γωνίες', 'They make four right angles') : tr('Οι κατακορυφήν γωνίες είναι ίσες', 'Vertically opposite angles are equal'));
      break;
    }
    case 'strip': {
      const W = 200, h = 150 * grown;
      d.push(line(-W, -h / 2, W, -h / 2, { w: 3 }), line(-W, h / 2, W, h / 2, { w: 3 }), line(-40, -h / 2, -40, h / 2, { c: RED }), square([-40, h / 2], 90, 0, 10), square([-40, -h / 2], 270, 0, 10));
      d.push(say(W + 8, -h / 2, '$\\varepsilon_1$', { align: 'left' }), say(W + 8, h / 2, '$\\varepsilon_2$', { align: 'left' }));
      beside(d, -40, 0, name(tr('\\delta ', 'd'), a), 0, { c: RED }, 8);
      facts.push(`$\\varepsilon_1 \\parallel \\varepsilon_2$`, tr('Η απόστασή τους είναι παντού η ίδια', 'They are everywhere the same distance apart'));
      break;
    }
    case 'angle': {
      const L = 220, at = (deg: number, r: number): Point => [r * Math.cos(rad(deg)), -r * Math.sin(rad(deg))], half = angle / 2;
      d.push(line(0, 0, L, 0, { w: 3 }), line(0, 0, ...at(angle, L), { w: 3 }), line(0, 0, ...at(half, L * 0.95), { c: RED, dash: true }), arc([0, 0], 46, 0, half, BLUE), arc([0, 0], 54, half, angle, BLUE), dot([0, 0]));
      beside(d, 0, 0, 'O', 180 + half, {}, 6);
      beside(d, L, 0, '$x$', 0, {}, 6);
      beside(d, ...at(angle, L), '$y$', angle, {}, 6);
      beside(d, ...at(half, L * 0.95), '$z$', half, { c: RED }, 6);
      const far = Math.max(82, 22 / Math.sin(rad(half / 2)));
      // In a very thin angle there is no room: the line under it says it.
      if (far < 190) for (const m of [half / 2, half * 1.5]) d.push(say(...at(m, far), `$${plain(N.half, lang)}^\\circ$`, { size: 18, c: BLUE }));
      const hat = (x: string) => `\\hat{${x}}`;
      facts.push(`$x${hat('O')}y = ${plain(angle, lang)}^\\circ$,  $x${hat('O')}z = z${hat('O')}y = ${plain(N.half, lang)}^\\circ$`, tr('Κάθε σημείο της απέχει το ίδιο από τις δύο πλευρές', 'Each point of it is at the same distance from the two sides'));
      break;
    }
    case 'line-circle': {
      const at = lineMeets(s), k = Math.min(125 / a, 230 / (a + b)), R = a * k, y = b * k, W = Math.max(190, R + 50), O: Point = [0, 0], M: Point = [0, y], del = tr('\\delta', 'd');
      d.push({ t: 'ellipse', cx: 0, cy: 0, rx: R, ry: R, sw: 3 }, line(-W, y, W, y, { w: 3, c: GREEN }), dot(O));
      if (b > 0) d.push(seg(O, M, { c: RED }), square(M, 90, 0, 10), dot(M));
      if (at !== 'touch') { const p: Point = [R * Math.cos(rad(145)), -R * Math.sin(rad(145))]; d.push(seg(O, p, { c: BLUE, dash: true, w: 2 })); beside(d, p[0] / 2, p[1] / 2, name('R', a), 235, { c: BLUE, size: 18 }, 5); }
      if (at === 'cut') { const h = (N.chord * k) / 2; d.push(dot([-h, y]), dot([h, y])); beside(d, -h, y, tr('Α', 'A'), 235, {}, 6); beside(d, h, y, tr('Β', 'B'), 305, {}, 6); }
      if (b > 0) beside(d, 0, y / 2, at === 'touch' ? name('R', a) : name(`${del} `, b), 0, { c: RED, size: 18 }, 6);
      beside(d, 0, 0, 'O', 90, {}, 6);
      if (at === 'touch') beside(d, 0, y, tr('Α', 'A'), 270, {}, 6);
      d.push(say(W + 8, y, '$\\varepsilon$', { align: 'left' }));
      facts.push(...({
        cut: [`$${del} < R$: ${tr('τέμνουσα, δύο κοινά σημεία', 'it cuts the circle at two points')}`, `$${tr('\\mathrm{AB}', 'AB')} = 2\\sqrt{R^2-${del}^2} ${valued(N.chord, lang)}$`],
        touch: [`$${del} = R$: ${tr('εφαπτομένη, ένα κοινό σημείο', 'tangent, one common point')}`, tr('Η ακτίνα στο σημείο επαφής είναι κάθετη στην εφαπτομένη', 'The radius to the point of contact is perpendicular to the tangent')],
        apart: [`$${del} > R$: ${tr('κανένα κοινό σημείο', 'no common point')}`],
      }[at]));
      break;
    }
    case 'tangents': {
      const k = Math.min(400 / (a + b), 125 / a), R = a * k, P: Point = [b * k, 0], O: Point = [0, 0], deg = (Math.acos(a / b) * 180) / Math.PI, on = (t: number): Point => [R * Math.cos(rad(t)), -R * Math.sin(rad(t))], A = on(deg), B = on(-deg), p = tr('Ρ', 'P');
      d.push({ t: 'ellipse', cx: 0, cy: 0, rx: R, ry: R, sw: 3 }, seg(O, P, { ...HIDDEN }), seg(O, A, { c: BLUE }), seg(O, B, { c: BLUE }), seg(P, A, { c: RED, w: 3 }), seg(P, B, { c: RED, w: 3 }), square(A, deg + 180, deg - 90, 10), square(B, 180 - deg, 90 - deg, 10), dot(O), dot(P), dot(A), dot(B));
      beside(d, 0, 0, 'O', 180, {}, 6);
      beside(d, ...P, p, 0, {}, 6);
      beside(d, ...A, tr('Α', 'A'), deg + 20, {}, 6);
      beside(d, ...B, tr('Β', 'B'), -deg - 20, {}, 6);
      beside(d, ...mid(O, A), name('R', a), deg + 90, { c: BLUE, size: 18 }, 5);
      beside(d, ...mid(P, A), `$${valued(N.tangent, lang).replace(/^(?:=|\\approx) /, '')}$`, deg, { c: RED, size: 18 }, 5);
      beside(d, ...mid(P, B), `$${valued(N.tangent, lang).replace(/^(?:=|\\approx) /, '')}$`, -deg, { c: RED, size: 18 }, 5);
      const [pa, pb, op] = el ? ['\\mathrm{PA}', '\\mathrm{PB}', '\\mathrm{OP}'] : ['PA', 'PB', 'OP'];
      facts.push(`$${op} = ${plain(b, lang)}$,  $${pa} = ${pb} = \\sqrt{${op}^2 - R^2} ${valued(N.tangent, lang)}$`, tr('Η διακεντρική ευθεία ΟΡ διχοτομεί τη γωνία των εφαπτομένων', 'OP bisects the angle between the tangents'));
      break;
    }
    case 'thales': {
      const H = 230, W = 215, y1 = -H / 2, y2 = y1 + (H * a) / (a + b), y3 = H / 2, one = (y: number): Point => [-70 - ((y - y1) / H) * 60, y], two = (y: number): Point => [60 + ((y - y1) / H) * 90, y];
      [y1, y2, y3].forEach((y, i) => d.push(line(-W, y, W, y, { w: 2.5, c: SLATE }), say(W + 8, y, `$\\varepsilon_${i + 1}$`, { align: 'left' })));
      const out = (f: (y: number) => Point): [Point, Point] => [f(y1 - 28), f(y3 + 28)];
      d.push(seg(...out(one), { c: BLUE, w: 3 }), seg(...out(two), { c: ORANGE, w: 3 }));
      const names = [tr('ΑΒΓ', 'ABC'), tr('ΔΕΖ', 'DEF')];
      [one, two].forEach((f, j) => [y1, y2, y3].forEach((y, i) => { d.push(dot(f(y))); beside(d, ...f(y), names[j][i], j ? 35 : 145, {}, 6); }));
      [[one, y1, y2, a, BLUE, 180], [one, y2, y3, b, BLUE, 180], [two, y1, y2, c, ORANGE, 0], [two, y2, y3, N.ef, ORANGE, 0]].forEach(([f, p, q, v, colour, side]) => beside(d, ...(f as typeof one)(((p as number) + (q as number)) / 2), `$${plain(v as number, lang)}$`, side as number, { c: colour as string, size: 19 }, 7));
      const t = (g: string, e: string) => (el ? `\\mathrm{${g}}` : e);
      facts.push(`$\\frac{${t('AB', 'AB')}}{${t('B\\Gamma', 'BC')}} = \\frac{${t('\\Delta E', 'DE')}}{${t('EZ', 'EF')}} ${equals(N.ratio, lang)}$`, `$${t('EZ', 'EF')} = \\frac{${t('\\Delta E', 'DE')}\\cdot ${t('B\\Gamma', 'BC')}}{${t('AB', 'AB')}} ${equals(N.ef, lang)}$`);
      break;
    }
    case 'similar': {
      const r = s.k!, k = Math.min(330 / (a * (1 + r)), 190 / (Math.max(b, c) * Math.max(1, r))), x = (a * a + c * c - b * b) / (2 * a), h = Math.sqrt(Math.max(0, c * c - x * x));
      const at = (x0: number, m: number): Point[] => [[x0 + x * k * m, -h * k * m], [x0, 0], [x0 + a * k * m, 0]], one = at(0, 1), over = Math.max(0, -x * k * r), two = at(a * k + Math.max(0, x - a) * k + over + 70, r);
      for (const [pts, colour] of [[one, BLUE], [two, ORANGE]] as const) d.push(fill(pts, colour === BLUE ? VEIL : '#fed7aa'), poly(pts, { closed: true, c: colour, w: 3 }));
      const turn = (p: Point, q: Point) => (Math.atan2(p[1] - q[1], q[0] - p[0]) * 180) / Math.PI;
      for (const pts of [one, two]) pts.forEach((p, i) => { const f = turn(p, pts[(i + 1) % 3]), g = turn(p, pts[(i + 2) % 3]), from = ((g - f + 360) % 360) < 180 ? f : g, to = from + Math.min((g - f + 360) % 360, (f - g + 360) % 360); for (let j = 0; j <= i; j++) d.push({ ...(arc(p, 15 + j * 4, from, to, GREY) as Extract<DiagramPrim, { t: 'arc' }>), w: 1.6 }); });
      const mark = (pts: Point[], letters: string) => { const [mx, my] = [(pts[0][0] + pts[1][0] + pts[2][0]) / 3, (pts[0][1] + pts[1][1] + pts[2][1]) / 3]; pts.forEach((p, i) => beside(d, ...p, letters[i], (Math.atan2(my - p[1], p[0] - mx) * 180) / Math.PI, {}, 5)); };
      mark(one, tr('ΑΒΓ', 'ABC')); mark(two, tr('ΔΕΖ', 'DEF'));
      for (const [pts, m] of [[one, 1], [two, r]] as const) { beside(d, ...mid(pts[1], pts[2]), `$${plain(a * m, lang)}$`, 270, { size: 18, c: SLATE }, 5); beside(d, ...mid(pts[0], pts[2]), `$${plain(b * m, lang)}$`, 40, { size: 18, c: SLATE }, 5); beside(d, ...mid(pts[0], pts[1]), `$${plain(c * m, lang)}$`, 140, { size: 18, c: SLATE }, 5); }
      const t = (g: string, e: string) => (el ? `\\mathrm{${g}}` : e);
      facts.push(`$\\frac{${t('\\Delta E', 'DE')}}{${t('AB', 'AB')}} = \\frac{${t('EZ', 'EF')}}{${t('B\\Gamma', 'BC')}} = \\frac{${t('\\Delta Z', 'DF')}}{${t('A\\Gamma', 'AC')}} = ${tr('\\lambda', 'k')} = ${plain(r, lang)}$`, `${tr('Λόγος εμβαδών', 'Ratio of the areas')}: $${tr('\\lambda', 'k')}^2 = ${plain(N.areas, lang)}$`);
      break;
    }
    case 'sets': {
      const r = 92, m = 54, y = Math.sqrt(r * r - m * m), up = (Math.acos(m / r) * 180) / Math.PI, W = 215, H = 135, tint = '#93c5fd';
      const box: Point[] = [[-W, -H], [W, -H], [W, H], [-W, H]];
      // The way round each circle that lies inside or outside the other one.
      const leftOut = bow(-m, 0, r, r, up, 360 - up), rightOut = bow(m, 0, r, r, 180 - up, up - 180), leftIn = bow(-m, 0, r, r, -up, up), rightIn = bow(m, 0, r, r, 180 - up, 180 + up);
      const around = (hole: Point[]): Point[] => { const far = hole.reduce((best, p) => (p[0] < best[0] ? p : best)), i = hole.indexOf(far), ring = [...hole.slice(i), ...hole.slice(0, i), far]; return [[-W, far[1]], [-W, -H], [W, -H], [W, H], [-W, H], [-W, far[1]], ...ring]; };
      const parts: Record<SetPart, Point[][]> = {
        union: [[...leftOut, ...bow(m, 0, r, r, up - 180, 180 - up)]], both: [[...leftIn, ...rightIn]], first: [[...leftOut, ...bow(m, 0, r, r, 180 + up, 180 - up)]], second: [[...rightOut, ...bow(-m, 0, r, r, -up, up)]],
        one: [[...leftOut, ...bow(m, 0, r, r, 180 + up, 180 - up)], [...rightOut, ...bow(-m, 0, r, r, -up, up)]], not: [around(bow(-m, 0, r, r, 0, 360))], neither: [around([...leftOut, ...bow(m, 0, r, r, up - 180, 180 - up)])],
      };
      if (s.part) for (const pts of parts[s.part]) d.push({ t: 'poly', pts, closed: true, fill: tint, c: 'transparent', w: 0.5, o: 0.75 });
      d.push(poly(box, { closed: true, c: SLATE, w: 2.5 }), { t: 'ellipse', cx: -m, cy: 0, rx: r, ry: r, sw: 3, c: BLUE }, { t: 'ellipse', cx: m, cy: 0, rx: r, ry: r, sw: 3, c: ORANGE });
      d.push(say(-m - r * 0.84, -r * 0.92, '$A$', { size: 24, c: BLUE }), say(m + r * 0.84, -r * 0.92, '$B$', { size: 24, c: ORANGE }), say(W - 20, -H + 20, '$\\Omega$', { size: 24 }));
      if (s.a !== undefined) {
        const p = (v: number) => `$${plain(v, lang)}$`;
        d.push(say(-m - 40, 0, p(N.first)), say(0, 0, p(N.both)), say(m + 40, 0, p(N.second)), say(-W + 30, H - 20, p(N.neither)));
        facts.push(`$P(A) = ${plain(a, lang)}$,  $P(B) = ${plain(b, lang)}$,  $P(A\\cap B) = ${plain(c, lang)}$`);
        if (!s.part || s.part === 'union') facts.push(`$P(A\\cup B) = P(A) + P(B) - P(A\\cap B) = ${plain(N.union, lang)}$`);
        else facts.push({ both: '', first: `$P(A-B) = P(A) - P(A\\cap B) = ${plain(N.first, lang)}$`, second: `$P(B-A) = P(B) - P(A\\cap B) = ${plain(N.second, lang)}$`, one: `$P(A) + P(B) - 2P(A\\cap B) = ${plain(N.one, lang)}$`, not: `$P(A') = 1 - P(A) = ${plain(N.not, lang)}$`, neither: `$P((A\\cup B)') = 1 - P(A\\cup B) = ${plain(N.neither, lang)}$` }[s.part]);
      } else if (s.part) facts.push(`$${SET_TEX[s.part]}$: ${{ union: tr('στο Α ή στο Β', 'in A or in B'), both: tr('και στο Α και στο Β', 'in both A and B'), first: tr('στο Α και όχι στο Β', 'in A and not in B'), second: tr('στο Β και όχι στο Α', 'in B and not in A'), one: tr('μόνο στο ένα από τα δύο', 'in exactly one of the two'), not: tr('όχι στο Α', 'not in A'), neither: tr('ούτε στο Α ούτε στο Β', 'neither in A nor in B') }[s.part]}`);
      break;
    }
  }
  // The board reads «$x $» as money, not as a formula.
  return told(d, facts.filter(Boolean)).map((p) => (p.t === 'label' ? { ...p, text: p.text.replace(/\$([^$]*)\$/g, (_, m: string) => `$${m.trim()}$`) } : p));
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
