import type { DiagramParam, DiagramPrim } from './types';
import { BLUE, PURPLE, RED, SLATE, number, plain, say, type Lang } from './exactKit';

/** One point charge or two, with the lines of their electric field, traced from the law of Coulomb. */
export interface FieldSpec {
  type: 'field';
  title?: string;
  /** In μC; the first on the left. Without a second there is one. */
  q1: number;
  q2?: number;
}

type P = [number, number];
/** Half the distance of the two charges on the drawing. */
const HALF = 105, W = 285, H = 185;
const LINES = 12;

export const sanitizeField = (o: Record<string, unknown>, title?: string): FieldSpec => { const q1 = number(o.q1, -20, 20, 1); return { type: 'field', ...(title ? { title } : {}), q1, ...(typeof o.q2 === 'number' ? { q2: number(o.q2, -20, 20, -1) } : {}) }; };
export const fieldTitle = (s: FieldSpec, lang: Lang) => {
  const el = lang === 'el';
  if (s.q2 === undefined || !s.q1 || !s.q2) { const q = s.q2 === undefined ? s.q1 : s.q1 || s.q2; return q < 0 ? (el ? 'Πεδίο αρνητικού φορτίου' : 'Field of a negative charge') : el ? 'Πεδίο θετικού φορτίου' : 'Field of a positive charge'; }
  return s.q1 * s.q2 < 0 ? (el ? 'Πεδίο δύο ετερώνυμων φορτίων' : 'Field of two opposite charges') : el ? 'Πεδίο δύο ομώνυμων φορτίων' : 'Field of two like charges';
};
export const describeField = (s: FieldSpec) => `electric field lines of ${s.q2 === undefined ? `a charge q1 = ${s.q1} μC` : `two charges, q1 = ${s.q1} μC on the left and q2 = ${s.q2} μC on the right`}`;
const slider = (name: string, label: string, value: number): DiagramParam => { const m = Math.max(5, Math.ceil(Math.abs(value))); return { name, label, value, min: -m, max: m, step: 1, unit: 'μC', least: -20, most: 20 }; };
export const fieldParams = (s: FieldSpec): DiagramParam[] => [slider('q1', 'q₁', s.q1), ...(s.q2 === undefined ? [] : [slider('q2', 'q₂', s.q2)])];

/** The charges of the drawing, where they stand; y is down, as on the board. */
export const chargesOf = (s: FieldSpec): Array<{ q: number; x: number }> => (s.q2 === undefined ? [{ q: s.q1, x: 0 }] : [{ q: s.q1, x: -HALF }, { q: s.q2, x: HALF }]).filter((c) => c.q !== 0);

/** Which way the field points here. */
export function fieldAt(charges: Array<{ q: number; x: number }>, [x, y]: P): P {
  let [ex, ey] = [0, 0];
  for (const c of charges) { const dx = x - c.x, r = Math.hypot(dx, y) || 1e-6; ex += (c.q * dx) / r ** 3; ey += (c.q * y) / r ** 3; }
  return [ex, ey];
}

const EDGE = 15;
/** One line from a charge outwards (against the field from a negative one), to another charge or far away. */
export function trace(charges: Array<{ q: number; x: number }>, from: number, deg: number): P[] {
  const c = charges[from], sign = Math.sign(c.q);
  let p: P = [c.x + EDGE * Math.cos((deg * Math.PI) / 180), -EDGE * Math.sin((deg * Math.PI) / 180)];
  const pts: P[] = [p];
  const way = (q: P): P => { const [x, y] = fieldAt(charges, q), l = Math.hypot(x, y) || 1; return [(sign * x) / l, (sign * y) / l]; };
  for (let i = 0; i < 900; i++) {
    const near = Math.min(...charges.map((z) => Math.hypot(p[0] - z.x, p[1])));
    const h = Math.max(2.5, near * 0.06), a = way(p), b = way([p[0] + (a[0] * h) / 2, p[1] + (a[1] * h) / 2]);
    p = [p[0] + b[0] * h, p[1] + b[1] * h];
    pts.push(p);
    if (charges.some((z, k) => k !== from && Math.hypot(p[0] - z.x, p[1]) < EDGE) || Math.hypot(...p) > 9000) break;
  }
  return pts;
}

/** The pieces of a line inside the drawing. */
function inside(pts: P[]): P[][] {
  const out: P[][] = [];
  let now: P[] = [];
  const cut = (a: P, b: P): P => { let [lo, hi] = [0, 1]; for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (Math.abs(a[0] + (b[0] - a[0]) * m) <= W && Math.abs(a[1] + (b[1] - a[1]) * m) <= H) lo = m; else hi = m; } return [a[0] + (b[0] - a[0]) * lo, a[1] + (b[1] - a[1]) * lo]; };
  const ok = (p: P) => Math.abs(p[0]) <= W && Math.abs(p[1]) <= H;
  pts.forEach((p, i) => {
    const before = pts[i - 1];
    if (ok(p)) { if (before && !ok(before)) now.push(cut(p, before)); now.push(p); } else if (before && ok(before)) { now.push(cut(before, p)); out.push(now); now = []; }
  });
  if (now.length > 1) out.push(now);
  return out.filter((x) => x.length > 1);
}

/** A point for about every seven units: the curve looks the same and the drawing stays light. */
const thin = (pts: P[]) => { const out = [pts[0]]; for (const p of pts.slice(1, -1)) if (Math.hypot(p[0] - out[out.length - 1][0], p[1] - out[out.length - 1][1]) >= 7) out.push(p); return [...out, pts[pts.length - 1]]; };

export function layoutField(s: FieldSpec, lang: Lang): DiagramPrim[] {
  const el = lang === 'el', d: DiagramPrim[] = [];
  const charges = chargesOf(s);
  const most = Math.max(...charges.map((c) => Math.abs(c.q)), 0);
  const first = charges.findIndex((c) => Math.abs(c.q) === most);
  charges.forEach((c, i) => {
    // Opposite charges share their lines: they are drawn from the greater one.
    if (i !== first && charges[first].q * c.q < 0) return;
    const many = Math.max(3, Math.round((LINES * Math.abs(c.q)) / most));
    for (let k = 0; k < many; k++) {
      const all = trace(charges, i, (360 * (k + 0.5)) / many);
      for (const piece of inside(all)) {
        // From plus to minus.
        const pts = thin(c.q > 0 ? piece : [...piece].reverse());
        const long = pts.slice(1).map((p, j) => Math.hypot(p[0] - pts[j][0], p[1] - pts[j][1])), whole = long.reduce((a, b) => a + b, 0);
        let half = 0, at = 1;
        for (; at < pts.length - 1 && half + long[at - 1] < whole * 0.52; at++) half += long[at - 1];
        if (whole < 26) d.push({ t: 'poly', pts, w: 2, c: PURPLE });
        else d.push({ t: 'poly', pts: pts.slice(0, at + 1), w: 2, c: PURPLE, arrow: 'end' }, ...(at < pts.length - 1 ? [{ t: 'poly', pts: pts.slice(at), w: 2, c: PURPLE } as DiagramPrim] : []));
      }
    }
  });
  for (const c of charges) {
    const color = c.q > 0 ? RED : BLUE;
    d.push({ t: 'ellipse', cx: c.x, cy: 0, rx: 17, ry: 17, fill: c.q > 0 ? '#fee2e2' : '#dbeafe', c: color, sw: 2.5, o: 1 }, { t: 'line', x1: c.x - 8, y1: 0, x2: c.x + 8, y2: 0, w: 3, c: color });
    if (c.q > 0) d.push({ t: 'line', x1: c.x, y1: -8, x2: c.x, y2: 8, w: 3, c: color });
  }
  let y = H + 30;
  const tell = (text: string, size = 18) => { d.push(say(0, y, text, { size, c: SLATE })); y += 32; };
  const value = (q: number) => `${q > 0 ? '+' : ''}${plain(q, lang)}\\,\\mathrm{\\mu C}`;
  tell(s.q2 === undefined ? `$q_1 = ${value(s.q1)}$` : `$q_1 = ${value(s.q1)}$,  $q_2 = ${value(s.q2)}$`);
  if (!charges.length) tell(el ? 'Χωρίς φορτίο δεν υπάρχει πεδίο' : 'Without a charge there is no field');
  else if (charges.length === 1) tell(charges[0].q > 0 ? (el ? 'Οι δυναμικές γραμμές βγαίνουν από το θετικό φορτίο' : 'The field lines leave a positive charge') : el ? 'Οι δυναμικές γραμμές μπαίνουν στο αρνητικό φορτίο' : 'The field lines enter a negative charge');
  else if (charges[0].q * charges[1].q < 0) tell(el ? 'Από το θετικό φορτίο προς το αρνητικό: τα φορτία έλκονται' : 'From the positive charge to the negative one: they attract');
  else {
    // Where the two fields cancel.
    const [a, b] = [Math.sqrt(Math.abs(charges[0].q)), Math.sqrt(Math.abs(charges[1].q))], x = -HALF + (2 * HALF * a) / (a + b);
    d.push({ t: 'dot', x, y: 0, r: 5, c: SLATE }, say(x, a === b ? 20 : 22, '$E = 0$', { size: 16, c: SLATE }));
    tell(el ? 'Οι γραμμές δεν συναντιούνται: τα φορτία απωθούνται' : 'The lines never meet: the charges repel');
  }
  return d;
}
