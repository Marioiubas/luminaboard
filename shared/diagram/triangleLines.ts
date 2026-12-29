import type { DiagramParam, DiagramPrim, GeometrySpec } from './types';
import { BLUE, GREEN, GREY, ORANGE, PURPLE, RED, SLATE, beside, line, number, plain, say, valued, type Lang } from './exactKit';

/** A triangle by its three sides, to scale, with the circles and lines school draws in it. */
export const TRIANGLE_LINES = ['incircle', 'circumcircle', 'medians', 'altitudes', 'bisectors', 'perpendiculars', 'median', 'altitude', 'bisector'] as const;
export type TriangleLines = (typeof TRIANGLE_LINES)[number];
export interface TriangleSpec {
  type: 'triangle';
  title?: string;
  /** BC, CA and AB. */
  a: number;
  b: number;
  c: number;
  show: TriangleLines[];
}

/** A triangle flatter than this is a line on the board. */
const FLAT = 0.94;
export const closes = (a: number, b: number, c: number) => { const m = Math.max(a, b, c); return Math.min(a, b, c) > 0 && m <= (a + b + c - m) * FLAT + 1e-9; };

export function sanitizeTriangle(o: Record<string, unknown>, title?: string): TriangleSpec | null {
  const [a, b, c] = [o.a, o.b, o.c].map((v) => number(v, 0, 1000, 0));
  const show = TRIANGLE_LINES.filter((s) => Array.isArray(o.show) && o.show.includes(s)).slice(0, 4);
  return closes(a, b, c) ? { type: 'triangle', ...(title ? { title } : {}), a, b, c, show } : null;
}

export interface TriangleNumbers { area: number; half: number; r: number; R: number; A: Point; B: Point; C: Point; I: Point; O: Point; G: Point; H: Point }
type Point = [number, number];

/** B at the start, C along the axis, A above: every centre with the formulas of school. */
export function triangleNumbers({ a, b, c }: Pick<TriangleSpec, 'a' | 'b' | 'c'>): TriangleNumbers {
  const half = (a + b + c) / 2, area = Math.sqrt(half * (half - a) * (half - b) * (half - c));
  const x = (a * a + c * c - b * b) / (2 * a), y = (2 * area) / a;
  const oy = (x * x + y * y - a * x) / (2 * y);
  return {
    area, half, r: area / half, R: (a * b * c) / (4 * area),
    A: [x, y], B: [0, 0], C: [a, 0],
    I: [half - b, area / half], O: [a / 2, oy], G: [(x + a) / 3, y / 3], H: [x, (x * (a - x)) / y],
  };
}

const NAMES: Record<TriangleLines, [string, string]> = {
  incircle: ['Εγγεγραμμένος κύκλος τριγώνου', 'Inscribed circle of a triangle'], circumcircle: ['Περιγεγραμμένος κύκλος τριγώνου', 'Circumscribed circle of a triangle'],
  medians: ['Οι διάμεσοι τριγώνου', 'Medians of a triangle'], altitudes: ['Τα ύψη τριγώνου', 'Altitudes of a triangle'], bisectors: ['Οι διχοτόμοι τριγώνου', 'Angle bisectors of a triangle'],
  perpendiculars: ['Οι μεσοκάθετοι τριγώνου', 'Perpendicular bisectors of a triangle'],
  median: ['Διάμεσος τριγώνου', 'Median of a triangle'], altitude: ['Ύψος τριγώνου', 'Altitude of a triangle'], bisector: ['Διχοτόμος τριγώνου', 'Angle bisector of a triangle'],
};
export const triangleTitle = (s: TriangleSpec, lang: Lang) => (s.show.length === 1 ? NAMES[s.show[0]][lang === 'el' ? 0 : 1] : lang === 'el' ? 'Τρίγωνο' : 'Triangle');

export const describeTriangle = (s: TriangleSpec): string => {
  const n = triangleNumbers(s), r = (v: number) => String(Math.round(v * 100) / 100);
  return `triangle with sides BC = ${r(s.a)}, CA = ${r(s.b)}, AB = ${r(s.c)}, area ${r(n.area)}, inradius ${r(n.r)}, circumradius ${r(n.R)}${s.show.length ? `, showing ${s.show.join(', ')}` : ''}`;
};

export function triangleParams(s: TriangleSpec): DiagramParam[] {
  const step = Math.max(s.a, s.b, s.c) > 40 ? 1 : 0.5;
  const one = (name: 'a' | 'b' | 'c', label: string): DiagramParam => {
    const [p, q] = (['a', 'b', 'c'] as const).filter((k) => k !== name).map((k) => s[k]);
    const most = (p + q) * FLAT, least = Math.max(p / FLAT - q, q / FLAT - p, step);
    return { name, label, value: s[name], min: Math.min(s[name], Math.ceil(least / step) * step), max: Math.max(s[name], Math.floor(most / step) * step), step };
  };
  return [one('a', 'α'), one('b', 'β'), one('c', 'γ')];
}

export const setTriangleParam = (s: TriangleSpec, name: string, value: number): TriangleSpec | null => {
  if (name !== 'a' && name !== 'b' && name !== 'c') return null;
  const next = { ...s, [name]: value };
  return closes(next.a, next.b, next.c) ? next : null;
};

/** The sides of a plain drawn triangle, so that lines can be added to it; null when the figure is more than a triangle. */
export function sidesOf(g: GeometrySpec): [number, number, number] | null {
  if (g.points.length !== 3 || g.circles?.length || (g.segments?.length ?? 0) > 3) return null;
  const [A, B, C] = g.points, far = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.round(Math.hypot(p.x - q.x, p.y - q.y) * 100) / 100;
  const sides: [number, number, number] = [far(B, C), far(C, A), far(A, B)];
  return closes(...sides) ? sides : null;
}

export function layoutTriangle(s: TriangleSpec, lang: Lang): DiagramPrim[] {
  const el = lang === 'el';
  const n = triangleNumbers(s);
  const has = (w: TriangleLines) => s.show.includes(w);
  const d: DiagramPrim[] = [];
  // What must fit: the triangle, its circle and a centre that lies outside.
  const pts: Point[] = [n.A, n.B, n.C];
  if (has('circumcircle')) pts.push([n.O[0] - n.R, n.O[1] - n.R], [n.O[0] + n.R, n.O[1] + n.R]);
  if (has('perpendiculars')) pts.push(n.O);
  if (has('altitudes')) pts.push(n.H);
  const w = Math.max(...pts.map((p) => p[0])) - Math.min(...pts.map((p) => p[0])), h = Math.max(...pts.map((p) => p[1])) - Math.min(...pts.map((p) => p[1]));
  const k = Math.min(460 / w, 360 / h);
  const at = ([x, y]: Point): Point => [x * k, -y * k];
  const [A, B, C] = [at(n.A), at(n.B), at(n.C)];
  const seg = (p: Point, q: Point, more = {}) => line(p[0], p[1], q[0], q[1], more);
  const names: string[] = el ? ['Α', 'Β', 'Γ'] : ['A', 'B', 'C'];
  const corners: Point[] = [A, B, C];
  const mid = (p: Point, q: Point): Point => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  const deg = (dx: number, dy: number) => (Math.atan2(-dy, dx) * 180) / Math.PI;
  const centre = mid(mid(B, C), A);
  const later: Array<() => void> = [];
  const mark = (p: Point, text: string, toward: number, c: string) => { d.push({ t: 'dot', x: p[0], y: p[1], r: 5, c }); later.push(() => beside(d, p[0], p[1], text, toward, { size: 19, c, bold: true })); };
  /** The little square of a right angle at p, between the directions to q and to r. */
  const square = (p: Point, q: Point, r: Point, c: string) => {
    const u = (z: Point): Point => { const l = Math.hypot(z[0] - p[0], z[1] - p[1]) || 1; return [((z[0] - p[0]) / l) * 13, ((z[1] - p[1]) / l) * 13]; };
    const [e, f] = [u(q), u(r)];
    d.push({ t: 'poly', pts: [[p[0] + e[0], p[1] + e[1]], [p[0] + e[0] + f[0], p[1] + e[1] + f[1]], [p[0] + f[0], p[1] + f[1]]], w: 1.6, c });
  };
  const foot = (p: Point, q: Point, r: Point): Point => { const [ux, uy] = [r[0] - q[0], r[1] - q[1]], t = ((p[0] - q[0]) * ux + (p[1] - q[1]) * uy) / (ux * ux + uy * uy); return [q[0] + ux * t, q[1] + uy * t]; };
  /** One stroke or two across the middle of a piece: pieces with the same strokes are equal. */
  const strokes = (p: Point, q: Point, many: number, c: string) => {
    const m = mid(p, q), l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, u: Point = [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
    for (let i = 0; i < many; i++) { const o = (i - (many - 1) / 2) * 6, x = m[0] + u[0] * o, y = m[1] + u[1] * o; d.push(line(x - u[1] * 7, y + u[0] * 7, x + u[1] * 7, y - u[0] * 7, { w: 1.8, c })); }
  };
  const opposite: Array<[Point, Point, Point, number]> = [[A, B, C, s.a], [B, C, A, s.b], [C, A, B, s.c]];

  d.push({ t: 'poly', pts: [A, B, C], closed: true, fill: '#eff6ff', c: BLUE, w: 3 });
  // Which points get a name of their own: the feet, when only one kind of line is drawn.
  const kinds = s.show.filter((x) => x !== 'incircle' && x !== 'circumcircle');
  const feet = kinds.length === 1 ? (el ? ['Δ', 'Ε', 'Ζ'] : ['D', 'E', 'F']) : null;
  const cevians = (many: number, to: (p: Point, q: Point, r: Point) => Point, c: string, extra: (i: number, p: Point, f: Point) => void) => opposite.slice(0, many).forEach(([p, q, r], i) => {
    const f = to(p, q, r);
    d.push(seg(p, f, { w: 2.3, c }));
    extra(i, p, f);
    const outward = deg(f[0] - centre[0], f[1] - centre[1]);
    // A foot on a corner (at a right angle) has the corner's name.
    if (corners.some((z) => Math.hypot(z[0] - f[0], z[1] - f[1]) < 6)) return;
    if (feet) mark(f, feet[i], outward, c); else d.push({ t: 'dot', x: f[0], y: f[1], r: 4, c });
  });
  if (has('medians') || has('median')) cevians(has('medians') ? 3 : 1, (_, q, r) => mid(q, r), GREEN, (i, _p, f) => { const [, q, r] = opposite[i]; strokes(q, f, i + 1, GREEN); strokes(f, r, i + 1, GREEN); });
  if (has('bisectors') || has('bisector')) {
    cevians(has('bisectors') ? 3 : 1, (p, q, r) => { const [l1, l2] = [Math.hypot(q[0] - p[0], q[1] - p[1]), Math.hypot(r[0] - p[0], r[1] - p[1])], t = l1 / (l1 + l2); return [q[0] + (r[0] - q[0]) * t, q[1] + (r[1] - q[1]) * t]; }, PURPLE, (i, p, f) => {
      const [, q, r] = opposite[i], turn = (z: Point) => Math.atan2(z[1] - p[1], z[0] - p[0]);
      // The two equal angles, one after the other.
      const m = turn(f);
      for (const [z, size] of [[q, 26], [r, 31]] as const) { let a = turn(z) - m; if (a > Math.PI) a -= 2 * Math.PI; if (a < -Math.PI) a += 2 * Math.PI; d.push({ t: 'arc', cx: p[0], cy: p[1], r: size, a0: Math.min(m, m + a), a1: Math.max(m, m + a), c: PURPLE, w: 2 }); }
    });
  }
  if (has('altitudes') || has('altitude')) cevians(has('altitudes') ? 3 : 1, foot, ORANGE, (i, p, f) => {
    const [, q, r] = opposite[i];
    const l = Math.hypot(r[0] - q[0], r[1] - q[1]), t = ((f[0] - q[0]) * (r[0] - q[0]) + (f[1] - q[1]) * (r[1] - q[1])) / (l * l);
    // A foot outside the side: the side goes on, dashed, to meet it.
    if (t < -1e-6) d.push(seg(q, f, { w: 1.6, c: GREY, dash: true })); else if (t > 1 + 1e-6) d.push(seg(r, f, { w: 1.6, c: GREY, dash: true }));
    if (Math.hypot(p[0] - f[0], p[1] - f[1]) > 20) square(f, p, Math.abs(t) > 0.5 ? q : r, ORANGE);
    if (has('altitudes') && Math.hypot(at(n.H)[0] - f[0], at(n.H)[1] - f[1]) > 1 && !inside(at(n.H), p, f)) d.push(seg(Math.hypot(at(n.H)[0] - p[0], at(n.H)[1] - p[1]) < Math.hypot(at(n.H)[0] - f[0], at(n.H)[1] - f[1]) ? p : f, at(n.H), { w: 1.6, c: ORANGE, dash: true }));
  });
  if (has('perpendiculars')) opposite.forEach(([p, q, r], i) => {
    const m = mid(q, r), O = at(n.O), l = Math.hypot(r[0] - q[0], r[1] - q[1]);
    // From a little outside the side to a little past the point where they meet.
    let u: Point = [(r[1] - q[1]) / l, -(r[0] - q[0]) / l];
    if (u[0] * (p[0] - m[0]) + u[1] * (p[1] - m[1]) < 0) u = [-u[0], -u[1]];
    const reach = (O[0] - m[0]) * u[0] + (O[1] - m[1]) * u[1];
    const [from, to] = [Math.min(-24, reach - 24), Math.max(24, reach + 24)];
    d.push(line(m[0] + u[0] * from, m[1] + u[1] * from, m[0] + u[0] * to, m[1] + u[1] * to, { w: 2.2, c: GREEN }));
    square(m, r, [m[0] + u[0] * 50, m[1] + u[1] * 50], GREEN);
    strokes(q, m, i + 1, GREEN); strokes(m, r, i + 1, GREEN);
  });
  const I = at(n.I), O = at(n.O), G = at(n.G), H = at(n.H);
  if (has('incircle')) {
    d.push({ t: 'ellipse', cx: I[0], cy: I[1], rx: n.r * k, ry: n.r * k, sw: 3, c: RED });
    // The points where it touches the sides, with the radius to one of them.
    for (const [, q, r] of opposite) { const f = foot(I, q, r); d.push({ t: 'dot', x: f[0], y: f[1], r: 4, c: RED }); }
    const f = foot(I, B, C);
    d.push(seg(I, f, { w: 2, c: RED, dash: true }));
    if (n.r * k > 34) square(f, I, C, RED);
    later.push(() => beside(d, (I[0] + f[0]) / 2, (I[1] + f[1]) / 2, el ? '$\\rho$' : '$r$', 180, { size: 20, c: RED }));
  }
  if (has('circumcircle')) {
    d.push({ t: 'ellipse', cx: O[0], cy: O[1], rx: n.R * k, ry: n.R * k, sw: 3, c: RED });
    d.push(seg(O, C, { w: 2, c: RED, dash: true }));
    later.push(() => beside(d, (O[0] + C[0]) / 2, (O[1] + C[1]) / 2, '$R$', 60, { size: 20, c: RED }));
  }
  if (has('incircle') || has('bisectors')) mark(I, el ? 'Ι' : 'I', 60, has('incircle') ? RED : PURPLE);
  if (has('circumcircle') || has('perpendiculars')) mark(O, el ? 'Ο' : 'O', 60, has('circumcircle') ? RED : GREEN);
  if (has('medians')) mark(G, el ? 'Θ' : 'G', 60, GREEN);
  // At a right angle the altitudes meet at the corner, which has its name already.
  if (has('altitudes') && !corners.some((p) => Math.hypot(p[0] - H[0], p[1] - H[1]) < 6)) mark(H, el ? 'Η' : 'H', 60, ORANGE);
  // A right angle of the triangle itself.
  const right = opposite.findIndex(([, , , side], i) => { const o = opposite.filter((_, j) => j !== i).map((z) => z[3]); return Math.abs(o[0] ** 2 + o[1] ** 2 - side ** 2) < 1e-3 * side ** 2; });
  if (right >= 0 && !has('altitudes')) square(corners[right], opposite[right][1], opposite[right][2], BLUE);

  corners.forEach((p, i) => { d.push({ t: 'dot', x: p[0], y: p[1], r: 5, c: SLATE }); beside(d, p[0], p[1], names[i], deg(p[0] - centre[0], p[1] - centre[1]), { size: 21, bold: true, c: SLATE }); });
  opposite.forEach(([p, q, r, side]) => {
    // On the outside of its side, a third of the way when a point stands in the middle.
    const t = s.show.some((x) => x === 'medians' || x === 'median' || x === 'perpendiculars') ? 0.3 : 0.5;
    const m: Point = [q[0] + (r[0] - q[0]) * t, q[1] + (r[1] - q[1]) * t];
    const f = foot(p, q, r);
    beside(d, m[0], m[1], `$${plain(side, lang)}$`, deg(f[0] - p[0], f[1] - p[1]), { size: 18, c: BLUE });
  });
  for (const f of later) f();

  // What the drawing says, under it.
  const all = d.map((p) => (p.t === 'line' ? [p.y1, p.y2] : p.t === 'ellipse' ? [p.cy + p.ry] : p.t === 'label' ? [p.y + p.size * 0.65] : p.t === 'dot' ? [p.y + p.r] : p.t === 'poly' ? p.pts.map((q) => q[1]) : [0]));
  let y = Math.max(...all.flat()) + 34;
  const mx = (Math.min(B[0], C[0], A[0]) + Math.max(B[0], C[0], A[0])) / 2;
  const tell = (text: string) => { d.push(say(mx, y, text, { size: 18, c: SLATE })); y += /\\frac/.test(text) ? 42 : 30; };
  const E = el ? 'E' : 'A';
  if (has('incircle')) { tell(el ? 'Έγκεντρο Ι: εκεί τέμνονται οι διχοτόμοι' : 'Incentre I: where the angle bisectors meet'); tell(`$${el ? '\\rho' : 'r'} = \\frac{${E}}{${el ? '\\tau' : 's'}} ${valued(n.r, lang)}$`); }
  if (has('circumcircle') || has('perpendiculars')) tell(right >= 0 ? (el ? 'Περίκεντρο Ο: στο μέσο της υποτείνουσας' : 'Circumcentre O: the middle of the hypotenuse') : el ? 'Περίκεντρο Ο: εκεί τέμνονται οι μεσοκάθετοι' : 'Circumcentre O: where the perpendicular bisectors meet');
  if (has('circumcircle')) tell(`$R = \\frac{${el ? '\\alpha\\beta\\gamma' : 'abc'}}{4${E}} ${valued(n.R, lang)}$`);
  if (has('medians')) tell(el ? `Βαρύκεντρο Θ:  ${feet ? 'ΑΘ' : 'απόσταση από κορυφή'} = $\\frac{2}{3}$ ${feet ? 'ΑΔ' : 'της διαμέσου'}` : `Centroid G:  ${feet ? 'AG' : 'distance from a corner'} = $\\frac{2}{3}$ ${feet ? 'AD' : 'of the median'}`);
  if (has('altitudes')) tell(right >= 0 ? (el ? 'Ορθόκεντρο: η κορυφή της ορθής γωνίας' : 'Orthocentre: the corner of the right angle') : el ? 'Ορθόκεντρο Η: εκεί τέμνονται τα ύψη' : 'Orthocentre H: where the altitudes meet');
  if (has('bisectors') && !has('incircle')) tell(el ? 'Έγκεντρο Ι: ίσες αποστάσεις από τις πλευρές' : 'Incentre I: the same distance from every side');
  const one = (sym: string, value: number, how: string) => tell(`$${sym} = ${how} ${valued(value, lang)}$`);
  const [la, lb, lc] = el ? ['\\alpha', '\\beta', '\\gamma'] : ['a', 'b', 'c'];
  if (has('median')) one(el ? '\\mu_\\alpha' : 'm_a', Math.sqrt(2 * s.b ** 2 + 2 * s.c ** 2 - s.a ** 2) / 2, `\\frac{1}{2}\\sqrt{2${lb}^2 + 2${lc}^2 - ${la}^2}`);
  if (has('altitude')) one(el ? '\\upsilon_\\alpha' : 'h_a', (2 * n.area) / s.a, `\\frac{2${E}}{${la}}`);
  if (has('bisector') && feet) tell(`${el ? 'ΒΔ : ΔΓ' : 'BD : DC'} = $${lc} : ${lb}$ = $${plain(s.c, lang)} : ${plain(s.b, lang)}$`);
  return d;
}

const inside = (p: Point, a: Point, b: Point) => Math.abs(Math.hypot(p[0] - a[0], p[1] - a[1]) + Math.hypot(p[0] - b[0], p[1] - b[1]) - Math.hypot(a[0] - b[0], a[1] - b[1])) < 0.5;
