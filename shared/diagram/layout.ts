import { isOrganised, layoutOrganised } from './organise';
import { exactTitle, isExact, layoutExact } from './exact';
import { layoutScene } from './scene';
import { compileExpression } from './expr';
import { graphParamValues } from './params';
import { MAX_CURVES, MAX_LINES, MAX_POINTS } from './sanitize';
import type {
  CircuitPart,
  CircuitSpec,
  DiagramLayout,
  DiagramPrim,
  DiagramSpec,
  FlowchartSpec,
  ForceDirection,
  ForcesSpec,
  GeometrySpec,
  GraphSpec,
  ProjectileSpec,
} from './types';

/**
 * Turns a diagram description into drawing primitives. Pure and deterministic, so the server,
 * the teacher's screen and tests all get the same drawing.
 */

const LABEL = 22;
const SMALL = 17;
const BLUE = '#2563eb';
const RED = '#dc2626';
const GREEN = '#16a34a';
const ORANGE = '#ea580c';
const PURPLE = '#7c3aed';
const GREY = '#94a3b8';
const FORCE_COLORS = [RED, BLUE, GREEN, ORANGE, PURPLE, '#0891b2'];

const rad = (deg: number) => (deg * Math.PI) / 180;
/** Screen vector for a math angle (y up). */
const dirVec = (deg: number): [number, number] => [Math.cos(rad(deg)), -Math.sin(rad(deg))];

/** Rough label width, for layout only. */
export function labelWidth(text: string, size: number): number {
  const plain = text.replace(/\$([^$]*)\$/g, (_, m: string) => m.replace(/\\approx/g, '==').replace(/\\[a-zA-Z]+|[{}^_\\]/g, '').padEnd(1, 'x'));
  // Upright capitals of a chemical formula are wider than the rest.
  const wide = (text.match(/\\mathrm\{[^$]*\}/g) ?? []).join('').replace(/\\mathrm/g, '').match(/[A-Z]/g)?.length ?? 0;
  return Math.max(size * 0.6, (plain.length * 0.56 + wide * 0.2) * size);
}

function label(x: number, y: number, text: string, opts: Partial<Extract<DiagramPrim, { t: 'label' }>> = {}): DiagramPrim {
  return { t: 'label', x, y, text, size: LABEL, align: 'center', base: 'middle', ...opts };
}

/** Puts a label just beyond the point (x, y) in direction (dx, dy). */
function labelBeyond(x: number, y: number, dx: number, dy: number, text: string, gap = 16, opts: Partial<Extract<DiagramPrim, { t: 'label' }>> = {}): DiagramPrim {
  const size = opts.size ?? LABEL;
  const w = labelWidth(text, size);
  return label(x + dx * (gap + w * 0.45 * Math.abs(dx)), y + dy * (gap + size * 0.5 * Math.abs(dy)), text, opts);
}

// ---------------------------------------------------------------- forces

const NAMED_DIRS: Record<string, number> = { right: 0, up: 90, left: 180, down: 270 };

function forceAngle(dir: ForceDirection, slope: number): number {
  if (typeof dir === 'number' && Number.isFinite(dir)) return dir;
  switch (dir) {
    case 'normal':
      return slope + 90;
    case 'into_surface':
      return slope - 90;
    case 'along_up':
      return slope;
    case 'along_down':
      return slope + 180;
    default:
      return NAMED_DIRS[dir as string] ?? 270;
  }
}

function layoutForces(spec: ForcesSpec): DiagramPrim[] {
  const p: DiagramPrim[] = [];
  const surface = spec.surface || 'none';
  const slope = surface === 'incline' ? Math.min(60, Math.max(10, spec.angle ?? 30)) : 0;
  const body = spec.body || (surface === 'none' && !spec.hanging ? 'point' : 'box');
  const half = body === 'point' ? 0 : 42;

  // Body centre and the contact point, in screen coordinates.
  let cx = 300;
  let cy = 260;
  let contact: [number, number] = [cx, cy + half];

  if (surface === 'floor') {
    const gy = cy + half;
    p.push({ t: 'line', x1: 110, y1: gy, x2: 490, y2: gy, w: 3 });
    for (let x = 120; x < 490; x += 24) p.push({ t: 'line', x1: x, y1: gy + 2, x2: x - 14, y2: gy + 16, w: 1.5, c: GREY });
    contact = [cx, gy];
  } else if (surface === 'ceiling' || spec.hanging) {
    const top = 70;
    p.push({ t: 'line', x1: 190, y1: top, x2: 410, y2: top, w: 3 });
    for (let x = 200; x < 410; x += 24) p.push({ t: 'line', x1: x, y1: top - 2, x2: x + 14, y2: top - 16, w: 1.5, c: GREY });
    p.push({ t: 'line', x1: cx, y1: top, x2: cx, y2: cy - half, w: 2 });
    contact = [cx, cy - half];
  } else if (surface === 'wall') {
    const wx = cx - half;
    p.push({ t: 'line', x1: wx, y1: 120, x2: wx, y2: 400, w: 3 });
    for (let y = 130; y < 400; y += 24) p.push({ t: 'line', x1: wx - 2, y1: y, x2: wx - 16, y2: y + 14, w: 1.5, c: GREY });
    contact = [wx, cy];
  } else if (surface === 'incline') {
    // Rises to the right: base from A to B, vertical side at B up to C.
    const ax = 60;
    const base = 480;
    const by = 420;
    const h = Math.tan(rad(slope)) * base;
    const scale = h > 300 ? 300 / h : 1;
    const bw = base * scale;
    const hh = h * scale;
    const A: [number, number] = [ax, by];
    const B: [number, number] = [ax + bw, by];
    const C: [number, number] = [ax + bw, by - hh];
    p.push({ t: 'poly', pts: [A, B, C], closed: true, fill: '#f1f5f9', w: 2.5 });
    p.push({ t: 'arc', cx: A[0], cy: A[1], r: 56, a0: -rad(slope), a1: 0, w: 1.5 });
    p.push(label(A[0] + 78, A[1] - 16, spec.angleLabel || '$\\varphi$', { size: SMALL }));
    // Body sits at 55% along the slope.
    const t = 0.55;
    const sx = A[0] + (C[0] - A[0]) * t;
    const sy = A[1] + (C[1] - A[1]) * t;
    const [nx, ny] = dirVec(slope + 90);
    contact = [sx, sy];
    cx = sx + nx * half;
    cy = sy + ny * half;
  }

  // Body
  if (body === 'box') {
    const [ux, uy] = dirVec(slope);
    const [vx, vy] = dirVec(slope + 90);
    const corner = (a: number, b: number): [number, number] => [cx + ux * a * half + vx * b * half, cy + uy * a * half + vy * b * half];
    p.push({ t: 'poly', pts: [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)], closed: true, fill: '#e0e7ff', w: 2.5 });
  } else if (body === 'ball') {
    p.push({ t: 'ellipse', cx, cy, rx: half, ry: half, fill: '#e0e7ff', sw: 2.5 });
  } else {
    p.push({ t: 'dot', x: cx, y: cy, r: 6 });
  }

  // Axes
  if (spec.axes) {
    for (const a of [slope, slope + 90]) {
      const [dx, dy] = dirVec(a);
      p.push({ t: 'line', x1: cx - dx * 170, y1: cy - dy * 170, x2: cx + dx * 170, y2: cy + dy * 170, dash: true, w: 1.5, c: GREY, arrow: 'end' });
    }
    const [xx, xy] = dirVec(slope);
    const [yx, yy] = dirVec(slope + 90);
    p.push(label(cx + xx * 186, cy + xy * 186, 'x', { size: SMALL, c: '#64748b' }));
    p.push(label(cx + yx * 186, cy + yy * 186, 'y', { size: SMALL, c: '#64748b' }));
  }

  // Forces
  spec.forces.slice(0, 8).forEach((f, i) => {
    const angle = forceAngle(f.dir, slope);
    const [dx, dy] = dirVec(angle);
    const len = 120 * Math.min(2, Math.max(0.3, f.size ?? 1));
    const [ox, oy] = f.from === 'surface' ? contact : [cx, cy];
    const color = f.color || FORCE_COLORS[i % FORCE_COLORS.length];
    const x2 = ox + dx * len;
    const y2 = oy + dy * len;
    p.push({ t: 'line', x1: ox, y1: oy, x2, y2, arrow: 'end', w: 3.5, c: color });
    // Along the rope the usual spot is on the rope itself, so put the label beside the tip.
    if (spec.hanging && dy < -0.9) p.push(label(x2 + 14, y2 + 14, f.label, { c: color, align: 'left' }));
    else {
      // Past the tip runs the slope, the floor or an axis: the name goes beside the tip, not on that line.
      const along = (a: number) => Math.abs(Math.sin(rad(angle - a))) < 0.05;
      const onLine = (f.from === 'surface' && (surface === 'incline' || surface === 'floor') && along(slope)) || (spec.axes && (along(slope) || along(slope + 90)));
      // A short arrow ends inside the body or at its edge: the name stands past that edge.
      const at = Math.max(len, (f.from === 'surface' && !along(slope) ? 2 * half : half) + 20);
      if (onLine) p.push(labelBeyond(ox + dx * at, oy + dy * at, ...dirVec(along(slope) ? slope + 90 : slope + 180), f.label, 10, { c: color }));
      else p.push(labelBeyond(x2, y2, dx, dy, f.label, 14, { c: color }));
    }
  });

  // Motion
  if (spec.motion && spec.motion !== 'none') {
    const angle = forceAngle(spec.motion as ForceDirection, slope);
    const [dx, dy] = dirVec(angle);
    // Up or down, the velocity stands beside the body: above or under it, it would lie on the weight.
    const upright = Math.abs(Math.sin(rad(angle - slope))) > 0.7;
    const [px, py] = dirVec(upright ? slope : slope + 90);
    const off = half + (upright ? 34 : 58);
    // Above the body, starting past its edge so it clears forces drawn from the centre.
    const ahead = upright ? -40 : half + 16;
    const mx = cx + px * off + dx * ahead;
    const my = cy + py * off + dy * ahead;
    p.push({ t: 'line', x1: mx, y1: my, x2: mx + dx * 80, y2: my + dy * 80, arrow: 'end', w: 2, c: '#0f172a' });
    p.push(labelBeyond(mx + dx * 80, my + dy * 80, dx, dy, spec.motionLabel || '$\\vec{υ}$', 10, { size: SMALL }));
  }
  return p;
}

// ---------------------------------------------------------------- graph

const CURVE_COLORS = [BLUE, RED, GREEN, ORANGE, PURPLE, '#0891b2', '#be185d', '#65a30d'];

type Bounds = { x1: number; y1: number; x2: number; y2: number };
const overlap = (a: Bounds, b: Bounds) => a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2;

/** What a curve draws as a function of x: the expression or its derivative, on its interval. Null when it cannot be read. */
export function curveFunction(c: GraphSpec['curves'][number], values: Record<string, number>): ((x: number) => number) | null {
  if (!c.expr) return null;
  let f: (x: number) => number;
  try {
    f = compileExpression(c.expr, values);
  } catch {
    return null;
  }
  const slope = (x: number) => {
    const h = 1e-4 * Math.max(1, Math.abs(x));
    return (f(x + h) - f(x - h)) / (2 * h);
  };
  const g = c.deriv ? slope : f;
  if (c.from === undefined && c.to === undefined) return g;
  return (x) => (x < (c.from ?? -Infinity) - 1e-9 || x > (c.to ?? Infinity) + 1e-9 ? NaN : g(x));
}

/** The points where an expression in x and y is 0, joined into lines (marching squares). */
export function traceCurve(expr: string, values: Record<string, number>, xs: [number, number], ys: [number, number]): Array<Array<[number, number]>> {
  const at: Record<string, number> = { ...values, y: 0 };
  let f: (x: number) => number;
  try {
    f = compileExpression(expr, at);
  } catch {
    return [];
  }
  const NX = 130;
  const NY = 90;
  const X = (i: number) => xs[0] + ((xs[1] - xs[0]) * i) / NX;
  const Y = (j: number) => ys[0] + ((ys[1] - ys[0]) * j) / NY;
  const v: number[][] = [];
  for (let j = 0; j <= NY; j++) {
    at.y = Y(j);
    v.push(Array.from({ length: NX + 1 }, (_, i) => f(X(i)) || 1e-12));
  }
  // Every crossing lies on one edge of the net, so the two squares beside the edge share it.
  const point = new Map<string, [number, number]>();
  const next = new Map<string, string[]>();
  const cross = (i: number, j: number, across: boolean): string | null => {
    const a = v[j][i];
    const b = across ? v[j][i + 1] : v[j + 1][i];
    if (!Number.isFinite(a) || !Number.isFinite(b) || a > 0 === b > 0) return null;
    const k = `${i},${j},${across}`;
    const s = a / (a - b);
    if (!point.has(k)) point.set(k, across ? [X(i + s), Y(j)] : [X(i), Y(j + s)]);
    return k;
  };
  const join = (a: string, b: string) => {
    next.set(a, [...(next.get(a) || []), b]);
    next.set(b, [...(next.get(b) || []), a]);
  };
  for (let j = 0; j < NY; j++)
    for (let i = 0; i < NX; i++) {
      const hits = [cross(i, j, true), cross(i + 1, j, false), cross(i, j + 1, true), cross(i, j, false)].filter((k): k is string => !!k);
      if (hits.length >= 2) join(hits[0], hits[1]);
      if (hits.length === 4) join(hits[2], hits[3]);
    }
  const out: Array<Array<[number, number]>> = [];
  const used = new Set<string>();
  const ends = [...next.keys()].sort((a, b) => next.get(a)!.length - next.get(b)!.length);
  for (const start of ends) {
    if (used.has(start)) continue;
    const line = [start];
    used.add(start);
    for (let k: string | undefined = start; k; ) {
      const from: string[] = next.get(k)!;
      const on: string | undefined = from.find((n) => !used.has(n));
      if (!on && line.length > 2 && from.includes(start)) line.push(start);
      if (on) {
        line.push(on);
        used.add(on);
      }
      k = on;
    }
    if (line.length > 1) out.push(line.map((k) => point.get(k)!));
  }
  return out;
}

function niceStep(range: number): number {
  const raw = range / 6;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const n = raw / mag;
  return (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * mag;
}

/** Set per layoutDiagram call: Greek classes write decimals with a comma and speed as υ. */
let greek = true;

function fmt(v: number): string {
  const r = Math.round(v * 1000) / 1000;
  return greek ? String(r).replace('.', ',') : String(r);
}

/** Where a name may stand beside a point: distance across and down, and the side it grows to. */
const BESIDE: Array<[number, number, 'left' | 'right']> = [[8, -14, 'left'], [-8, -14, 'right'], [10, 18, 'left'], [-10, 18, 'right'], [16, 0, 'left'], [-16, 0, 'right']];
const FURTHER: typeof BESIDE = [[14, -30, 'left'], [-14, -30, 'right'], [14, 34, 'left'], [-14, 34, 'right'], [34, 0, 'left'], [-34, 0, 'right']];

function layoutGraph(spec: GraphSpec): DiagramPrim[] {
  const p: DiagramPrim[] = [];
  const W = 520;
  const H = 360;
  const L = 70;
  const T = 40;
  let { min: xmin, max: xmax } = spec.x;
  let { min: ymin, max: ymax } = spec.y;
  if (!(xmax > xmin)) [xmin, xmax] = [0, 10];
  if (!(ymax > ymin)) [ymin, ymax] = [0, 10];
  const sx = (x: number) => L + ((x - xmin) / (xmax - xmin)) * W;
  const sy = (y: number) => T + H - ((y - ymin) / (ymax - ymin)) * H;
  // Axes cross at 0 when 0 is in range, else at the edge.
  const ax0 = Math.min(Math.max(0, xmin), xmax);
  const ay0 = Math.min(Math.max(0, ymin), ymax);
  const X0 = sx(ax0);
  const Y0 = sy(ay0);

  // Shaded area first, under everything.
  const values = graphParamValues(spec);
  const curves = spec.curves.slice(0, MAX_CURVES).map((c) => {
    const fn = c.implicit ? null : curveFunction(c, values);
    // Point curves are straight segments between the points; used for the shaded area.
    let along = fn;
    const pts = [...(c.points || [])].sort((m, n) => m[0] - n[0]);
    if (!along && pts.length >= 2) {
      along = (x: number) => {
        if (x < pts[0][0] || x > pts[pts.length - 1][0]) return NaN;
        const k = Math.max(1, pts.findIndex((q) => q[0] >= x));
        const [x0, y0] = pts[k - 1];
        const [x1, y1] = pts[k];
        return x1 === x0 ? y1 : y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
      };
    }
    return { c, fn, along };
  });
  if (spec.shade && curves[spec.shade.curve]?.along) {
    const fn = curves[spec.shade.curve].along!;
    const a = Math.max(xmin, Math.min(spec.shade.from, spec.shade.to));
    const b = Math.min(xmax, Math.max(spec.shade.from, spec.shade.to));
    const other = spec.shade.and === undefined ? null : curves[spec.shade.and]?.along;
    const pts: Array<[number, number]> = other ? [] : [[sx(a), Y0]];
    for (let i = 0; i <= 60; i++) {
      const x = a + ((b - a) * i) / 60;
      const y = Math.min(ymax, Math.max(ymin, fn(x)));
      if (Number.isFinite(y)) pts.push([sx(x), sy(y)]);
    }
    if (!other) pts.push([sx(b), Y0]);
    else
      for (let i = 60; i >= 0; i--) {
        const x = a + ((b - a) * i) / 60;
        const y = Math.min(ymax, Math.max(ymin, other(x)));
        if (Number.isFinite(y)) pts.push([sx(x), sy(y)]);
      }
    p.push({ t: 'poly', pts, closed: true, fill: '#bfdbfe', w: 0.01, c: '#bfdbfe' });
    if (spec.shade.label) {
      const mid = (a + b) / 2;
      p.push(label(sx(mid), (Y0 + sy(Math.min(ymax, Math.max(ymin, fn(mid))))) / 2, spec.shade.label, { c: '#1e3a8a' }));
    }
  }

  if (spec.grid) {
    const across = niceStep(xmax - xmin);
    for (let v = Math.ceil(xmin / across) * across; v <= xmax + 1e-9; v += across) p.push({ t: 'line', x1: sx(v), y1: T, x2: sx(v), y2: T + H, w: 1, c: '#e2e8f0' });
    const up = niceStep(ymax - ymin);
    for (let v = Math.ceil(ymin / up) * up; v <= ymax + 1e-9; v += up) p.push({ t: 'line', x1: L, y1: sy(v), x2: L + W, y2: sy(v), w: 1, c: '#e2e8f0' });
  }

  // Axes
  p.push({ t: 'line', x1: L - 10, y1: Y0, x2: L + W + 24, y2: Y0, arrow: 'end', w: 2 });
  p.push({ t: 'line', x1: X0, y1: T + H + 10, x2: X0, y2: T - 24, arrow: 'end', w: 2 });
  p.push(label(L + W + 30, Y0 + 2, spec.x.label, { align: 'left', size: LABEL }));
  p.push(label(X0, T - 38, spec.y.label, { size: LABEL }));

  if (spec.ticks !== false) {
    const xs = niceStep(xmax - xmin);
    for (let v = Math.ceil(xmin / xs) * xs; v <= xmax + 1e-9; v += xs) {
      if (Math.abs(v - ax0) < 1e-9) continue;
      p.push({ t: 'line', x1: sx(v), y1: Y0 - 5, x2: sx(v), y2: Y0 + 5, w: 1.5 });
      p.push(label(sx(v), Y0 + 20, fmt(v), { size: 14, c: '#475569' }));
    }
    const ys = niceStep(ymax - ymin);
    for (let v = Math.ceil(ymin / ys) * ys; v <= ymax + 1e-9; v += ys) {
      if (Math.abs(v - ay0) < 1e-9) continue;
      p.push({ t: 'line', x1: X0 - 5, y1: sy(v), x2: X0 + 5, y2: sy(v), w: 1.5 });
      p.push(label(X0 - 10, sy(v), fmt(v), { size: 14, c: '#475569', align: 'right' }));
    }
    p.push(label(X0 - 10, Y0 + 18, fmt(ay0 === 0 && ax0 === 0 ? 0 : ay0), { size: 14, c: '#475569', align: 'right' }));
  }

  // Lines (asymptotes, levels)
  for (const ln of (spec.lines || []).slice(0, MAX_LINES)) {
    if (typeof ln.x === 'number' && ln.x >= xmin && ln.x <= xmax) {
      p.push({ t: 'line', x1: sx(ln.x), y1: T - 10, x2: sx(ln.x), y2: T + H, dash: ln.dashed !== false, w: 1.5, c: GREY });
      if (ln.label) p.push(label(sx(ln.x) + 6, T - 4, ln.label, { size: SMALL, align: 'left' }));
    } else if (typeof ln.y === 'number' && ln.y >= ymin && ln.y <= ymax) {
      p.push({ t: 'line', x1: L, y1: sy(ln.y), x2: L + W, y2: sy(ln.y), dash: ln.dashed !== false, w: 1.5, c: GREY });
      if (ln.label) p.push(label(L + W + 6, sy(ln.y), ln.label, { size: SMALL, align: 'left' }));
    }
  }

  /** Of the places for a name, the first with nothing under it; else the one that covers the least. */
  const clearest = (places: DiagramPrim[]): void => {
    const marks: Array<[number, number, number]> = [];
    const words: ReturnType<typeof primBounds>[] = [];
    const trace = (pts: Array<[number, number]>, weight: number) => {
      for (let k = 1; k < pts.length; k++) {
        const [[x0, y0], [x1, y1]] = [pts[k - 1], pts[k]];
        const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 5));
        for (let n = 0; n <= steps; n++) marks.push([x0 + ((x1 - x0) * n) / steps, y0 + ((y1 - y0) * n) / steps, weight]);
      }
    };
    for (const q of p) {
      if (q.t === 'label') words.push(primBounds(q));
      else if (q.t === 'poly' && (q.w ?? 2) > 1) trace(q.pts, 4);
      else if (q.t === 'line' && (q.w ?? 2) > 1) trace([[q.x1, q.y1], [q.x2, q.y2]], q.dash ? 1 : 5);
      else if (q.t === 'dot') marks.push([q.x, q.y, 20]);
    }
    let best: DiagramPrim | null = null;
    let least = Infinity;
    places.forEach((place, n) => {
      const b = primBounds(place);
      let cost = Math.min(n * 0.02, 2);
      for (const w of words) if (overlap(b, w)) cost += 80;
      for (const [x, y, weight] of marks) if (x > b.x1 - 1 && x < b.x2 + 1 && y > b.y1 + 2 && y < b.y2 - 2) cost += weight;
      if (b.y1 < T - 34 || b.y2 > T + H + 40 || b.x1 < 0) cost += 60;
      if (cost < least) [least, best] = [cost, place];
    });
    if (best) p.push(best);
  };
  /** Names are placed last, when every line is there. */
  const named: Array<() => void> = [];

  // Curves
  curves.forEach(({ c, fn }, i) => {
    const color = c.color || CURVE_COLORS[i % CURVE_COLORS.length];
    const segments: Array<Array<[number, number]>> = [];
    if (fn) {
      let seg: Array<[number, number]> = [];
      const a = Math.max(xmin, c.from ?? xmin);
      const b = Math.min(xmax, c.to ?? xmax);
      const span = ymax - ymin;
      const inside = (y: number) => Number.isFinite(y) && y <= ymax + span * 0.02 && y >= ymin - span * 0.02;
      // Where the curve leaves the drawing it is drawn right up to the edge.
      const edge = (inX: number, outX: number): [number, number] => {
        let [near, far] = [inX, outX];
        for (let j = 0; j < 24; j++) {
          const mid = (near + far) / 2;
          if (inside(fn(mid))) near = mid;
          else far = mid;
        }
        return [sx(near), sy(fn(near))];
      };
      const N = 240;
      for (let k = 0; b > a && k <= N; k++) {
        const x = a + ((b - a) * k) / N;
        const before = a + ((b - a) * (k - 1)) / N;
        if (!inside(fn(x))) {
          const end = seg.length ? edge(before, x) : null;
          if (end) seg.push(end);
          if (seg.length > 1) segments.push(seg);
          seg = [];
          continue;
        }
        const start = !seg.length && k ? edge(x, before) : null;
        if (start) seg.push(start);
        seg.push([sx(x), sy(fn(x))]);
      }
      if (seg.length > 1) segments.push(seg);
    } else if (c.implicit && c.expr) {
      for (const s of traceCurve(c.expr, values, [xmin, xmax], [ymin, ymax])) segments.push(s.map(([x, y]) => [sx(x), sy(y)] as [number, number]));
    } else if (c.points?.length) {
      const pts = c.points
        .filter((pt) => Array.isArray(pt) && Number.isFinite(pt[0]) && Number.isFinite(pt[1]))
        .slice(0, 50)
        .map(([x, y]) => [sx(Math.min(xmax, Math.max(xmin, x))), sy(Math.min(ymax, Math.max(ymin, y)))] as [number, number]);
      if (pts.length > 1) segments.push(pts);
    }
    for (const s of segments) p.push({ t: 'poly', pts: s, w: 3, c: color, dash: c.dashed });
    if (!c.label || !segments.length) return;
    // The name goes at the end of the curve when it is clear there, else beside another part of it.
    const outermost = c.implicit ? segments.flat().reduce((m, q) => (q[0] - q[1] > m[0] - m[1] ? q : m)) : null;
    const along: Array<[number, number]> = [
      ...(outermost ? [outermost] : []),
      ...[...segments].reverse().flatMap((s) => Array.from({ length: 21 }, (_, k) => s[Math.round((s.length - 1) * (1 - k / 20))])),
    ];
    named.push(() => clearest(along.flatMap(([x, y]) => BESIDE.map(([dx, dy, align]) => label(x + dx, y + dy, c.label!, { c: color, align })))));
  });

  // Points
  for (const pt of (spec.points || []).slice(0, MAX_POINTS)) {
    if (!(pt.x >= xmin && pt.x <= xmax && pt.y >= ymin && pt.y <= ymax)) continue;
    const px = sx(pt.x);
    const py = sy(pt.y);
    if (pt.guides !== false) {
      p.push({ t: 'line', x1: px, y1: py, x2: px, y2: Y0, dash: true, w: 1.2, c: GREY });
      p.push({ t: 'line', x1: px, y1: py, x2: X0, y2: py, dash: true, w: 1.2, c: GREY });
    }
    p.push({ t: 'dot', x: px, y: py, r: 5 });
    if (!pt.label) continue;
    named.unshift(() => clearest(BESIDE.concat(FURTHER).map(([dx, dy, align]) => label(px + dx, py + dy, pt.label!, { align, size: SMALL }))));
  }
  for (const place of named) place();
  return p;
}

// ---------------------------------------------------------------- projectile

/** A measured number as the class writes it: Greek decimal comma, at most one decimal. */
function fmt1(n: number): string {
  return fmt(Math.abs(n) >= 100 ? Math.round(n) : Math.round(n * 10) / 10);
}

/** Range, maximum height and flight time when the launch speed is known. */
export function projectileNumbers(spec: ProjectileSpec): { v0: number; g: number; R: number; hmax: number; height: number; time: number } | null {
  if (!(typeof spec.v0 === 'number' && spec.v0 > 0)) return null;
  const v0 = spec.v0;
  const g = spec.g && spec.g > 0 ? spec.g : 9.81;
  if (spec.launch === 'horizontal') {
    const height = spec.height && spec.height > 0 ? spec.height : 20;
    const time = Math.sqrt((2 * height) / g);
    return { v0, g, height, time, R: v0 * time, hmax: height };
  }
  const th = rad(Math.min(80, Math.max(10, spec.angle ?? 45)));
  return { v0, g, height: 0, R: (v0 * v0 * Math.sin(2 * th)) / g, hmax: (v0 * v0 * Math.sin(th) ** 2) / (2 * g), time: (2 * v0 * Math.sin(th)) / g };
}

function layoutProjectile(spec: ProjectileSpec): DiagramPrim[] {
  const p: DiagramPrim[] = [];
  const O: [number, number] = [70, 400];
  const W = 460;
  const lab = spec.labels || {};
  // Axes
  p.push({ t: 'line', x1: O[0], y1: O[1], x2: O[0] + W + 50, y2: O[1], arrow: 'end', w: 2 });
  p.push({ t: 'line', x1: O[0], y1: O[1], x2: O[0], y2: 50, arrow: 'end', w: 2 });
  p.push(label(O[0] + W + 66, O[1], lab.x || 'x', { size: SMALL }));
  p.push(label(O[0], 34, lab.y || 'y', { size: SMALL }));

  const q = projectileNumbers(spec);
  if (spec.launch === 'horizontal') {
    // To scale when the numbers are known (the tallest/widest one fits the drawing).
    const fit = q ? Math.min(280 / q.height, 420 / q.R, 280 / 20, 420 / 40) : 0;
    const h = q ? Math.max(30, q.height * fit) : 280;
    const R = q ? Math.max(30, q.R * fit) : 340;
    const top: [number, number] = [O[0], O[1] - h];
    p.push({ t: 'rect', x: O[0] - 46, y: top[1], w: 46, h, fill: '#f1f5f9', sw: 2 });
    const pts: Array<[number, number]> = [];
    for (let i = 0; i <= 40; i++) {
      const s = i / 40;
      pts.push([top[0] + R * s, top[1] + h * s * s]);
    }
    p.push({ t: 'poly', pts, w: 3, c: BLUE, dash: true });
    p.push({ t: 'dot', x: top[0], y: top[1], r: 7, c: '#0f172a' });
    p.push({ t: 'line', x1: top[0], y1: top[1], x2: top[0] + 110, y2: top[1], arrow: 'end', w: 3.5, c: RED });
    p.push(label(top[0] + 60, top[1] - 22, lab.v0 || '$\\vec{υ}_0$', { c: RED }));
    // h and R markers
    p.push({ t: 'line', x1: O[0] - 70, y1: top[1], x2: O[0] - 70, y2: O[1], arrow: 'both', w: 1.5 });
    p.push(label(O[0] - 86, O[1] - h / 2, q ? `h = ${fmt1(q.height)} m` : lab.h || 'h', { align: 'right' }));
    p.push({ t: 'line', x1: O[0], y1: O[1] + 32, x2: O[0] + R, y2: O[1] + 32, arrow: 'both', w: 1.5 });
    p.push(label(O[0] + R / 2, O[1] + 54, q ? `R = ${fmt1(q.R)} m` : lab.R || 'R'));
    if (q) p.push(label(top[0] + 120, top[1] - 22, `${fmt1(q.v0)} m/s`, { c: RED, size: SMALL, align: 'left' }));
    if (spec.showVelocity) {
      const s = 0.6;
      const x = top[0] + R * s;
      const y = top[1] + h * s * s;
      const vx = 90;
      const vy = 90 * 2 * s * (h / R) * 1.0;
      p.push({ t: 'dot', x, y, r: 6, c: '#0f172a' });
      p.push({ t: 'line', x1: x, y1: y, x2: x + vx, y2: y + vy, arrow: 'end', w: 3, c: RED });
      p.push(label(x + vx + 18, y + vy + 6, '$\\vec{υ}$', { c: RED, align: 'left' }));
      if (spec.showComponents) {
        p.push({ t: 'line', x1: x, y1: y, x2: x + vx, y2: y, arrow: 'end', w: 2, c: GREEN, dash: true });
        p.push({ t: 'line', x1: x, y1: y, x2: x, y2: y + vy, arrow: 'end', w: 2, c: GREEN, dash: true });
        p.push(label(x + vx / 2, y - 18, '$υ_x$', { c: GREEN, size: SMALL }));
        p.push(label(x - 22, y + vy / 2, '$υ_y$', { c: GREEN, size: SMALL, align: 'right' }));
      }
    }
  } else {
    const angle = Math.min(80, Math.max(10, spec.angle ?? 45));
    // To scale when the speed is known: 1 m is the same length across and up, and the drawing
    // grows with the speed until the path fills it.
    const fit = q ? Math.min(420 / Math.max(q.R, 40), 300 / Math.max(q.hmax, 1)) : 0;
    const R = q ? Math.max(24, q.R * fit) : 420;
    const hmax = q ? Math.max(8, q.hmax * fit) : Math.min(300, (R / 4) * Math.tan(rad(angle)));
    const pts: Array<[number, number]> = [];
    for (let i = 0; i <= 50; i++) {
      const s = i / 50;
      pts.push([O[0] + R * s, O[1] - 4 * hmax * s * (1 - s)]);
    }
    p.push({ t: 'poly', pts, w: 3, c: BLUE, dash: true });
    const [dx, dy] = dirVec(angle);
    p.push({ t: 'line', x1: O[0], y1: O[1], x2: O[0] + dx * 120, y2: O[1] + dy * 120, arrow: 'end', w: 3.5, c: RED });
    p.push(label(O[0] + dx * 120 + 10, O[1] + dy * 120 - 18, lab.v0 || '$\\vec{υ}_0$', { c: RED, align: 'left' }));
    p.push({ t: 'arc', cx: O[0], cy: O[1], r: 46, a0: -rad(angle), a1: 0, w: 1.5 });
    p.push(label(O[0] + 62, O[1] - 16, '$\\theta$', { size: SMALL }));
    const top: [number, number] = [O[0] + R / 2, O[1] - hmax];
    p.push({ t: 'line', x1: top[0], y1: top[1], x2: top[0], y2: O[1], dash: true, w: 1.5, c: GREY });
    p.push(label(top[0] + 12, O[1] - hmax / 2, q ? `$h_{max}$ = ${fmt1(q.hmax)} m` : lab.hmax || '$h_{max}$', { align: 'left', size: SMALL }));
    p.push({ t: 'line', x1: O[0], y1: O[1] + 32, x2: O[0] + R, y2: O[1] + 32, arrow: 'both', w: 1.5 });
    p.push(label(O[0] + R / 2, O[1] + 54, q ? `R = ${fmt1(q.R)} m` : lab.R || 'R'));
    if (q) p.push(label(O[0] + 62, O[1] - 40, `${fmt1(q.v0)} m/s, ${Math.round(angle)}°`, { c: RED, size: SMALL, align: 'left' }));
    if (spec.showVelocity) {
      p.push({ t: 'line', x1: top[0], y1: top[1], x2: top[0] + dx * 80, y2: top[1], arrow: 'end', w: 3, c: RED });
      p.push(label(top[0] + dx * 80 + 14, top[1] - 16, '$\\vec{υ}_x$', { c: RED, align: 'left', size: SMALL }));
      if (spec.showComponents) {
        p.push({ t: 'line', x1: O[0], y1: O[1], x2: O[0] + dx * 120, y2: O[1], arrow: 'end', w: 2, c: GREEN, dash: true });
        p.push({ t: 'line', x1: O[0], y1: O[1], x2: O[0], y2: O[1] + dy * 120, arrow: 'end', w: 2, c: GREEN, dash: true });
        p.push(label(O[0] + dx * 60, O[1] + 18, '$υ_{0x}$', { c: GREEN, size: SMALL }));
        p.push(label(O[0] - 14, O[1] + (dy * 120) / 2, '$υ_{0y}$', { c: GREEN, size: SMALL, align: 'right' }));
      }
    }
  }
  return p;
}

// ---------------------------------------------------------------- circuit

const PART_LEN = 64;

/** A part drawn centred at (cx, cy), along the wire (horizontal or vertical). */
function circuitPart(part: CircuitPart, cx: number, cy: number, horizontal: boolean): DiagramPrim[] {
  const p: DiagramPrim[] = [];
  // Work in a local frame: u along the wire, v across it.
  const at = (u: number, v: number): [number, number] => (horizontal ? [cx + u, cy + v] : [cx + v, cy + u]);
  const seg = (u1: number, v1: number, u2: number, v2: number, w = 2.5): DiagramPrim => {
    const [x1, y1] = at(u1, v1);
    const [x2, y2] = at(u2, v2);
    return { t: 'line', x1, y1, x2, y2, w };
  };
  const half = PART_LEN / 2;
  switch (part.kind) {
    case 'resistor': {
      const [x, y] = at(-26, -11);
      const [x2, y2] = at(26, 11);
      p.push({ t: 'rect', x: Math.min(x, x2), y: Math.min(y, y2), w: Math.abs(x2 - x), h: Math.abs(y2 - y), fill: '#ffffff', sw: 2.5 });
      p.push(seg(-half, 0, -26, 0), seg(26, 0, half, 0));
      break;
    }
    case 'lamp': {
      p.push({ t: 'ellipse', cx, cy, rx: 18, ry: 18, fill: '#fef9c3', sw: 2.5 });
      const d = 12.7;
      p.push(seg(-d, -d, d, d, 2), seg(-d, d, d, -d, 2));
      p.push(seg(-half, 0, -18, 0), seg(18, 0, half, 0));
      break;
    }
    case 'ammeter':
    case 'voltmeter': {
      p.push({ t: 'ellipse', cx, cy, rx: 18, ry: 18, fill: '#ffffff', sw: 2.5 });
      p.push({ t: 'label', x: cx, y: cy + 1, text: part.kind === 'ammeter' ? 'A' : 'V', size: 18, align: 'center', base: 'middle', bold: true });
      p.push(seg(-half, 0, -18, 0), seg(18, 0, half, 0));
      break;
    }
    case 'battery': {
      // Long thin plate (+) then short thick plate (−).
      p.push(seg(-5, -22, -5, 22, 2.5), seg(5, -11, 5, 11, 5));
      p.push(seg(-half, 0, -5, 0), seg(5, 0, half, 0));
      const [px, py] = at(-14, -26);
      p.push({ t: 'label', x: px, y: py, text: '+', size: 16, align: 'center', base: 'middle' });
      break;
    }
    case 'capacitor': {
      p.push(seg(-5, -18, -5, 18, 3), seg(5, -18, 5, 18, 3));
      p.push(seg(-half, 0, -5, 0), seg(5, 0, half, 0));
      break;
    }
    case 'switch':
    case 'switch_closed': {
      const [ax, ay] = at(-18, 0);
      const [bx, by] = at(18, 0);
      p.push({ t: 'dot', x: ax, y: ay, r: 4 }, { t: 'dot', x: bx, y: by, r: 4 });
      p.push(part.kind === 'switch' ? seg(-18, 0, 14, -18) : seg(-18, 0, 18, 0));
      p.push(seg(-half, 0, -18, 0), seg(18, 0, half, 0));
      break;
    }
    case 'coil': {
      for (let k = 0; k < 4; k++) {
        const u0 = -24 + k * 12;
        const pts: Array<[number, number]> = [];
        for (let s = 0; s <= 8; s++) {
          const a = Math.PI * (s / 8);
          pts.push(at(u0 + 6 - 6 * Math.cos(a), -9 * Math.sin(a)));
        }
        p.push({ t: 'poly', pts, w: 2.5 });
      }
      p.push(seg(-half, 0, -24, 0), seg(24, 0, half, 0));
      break;
    }
    case 'diode': {
      p.push({ t: 'poly', pts: [at(-12, -14), at(-12, 14), at(12, 0)], closed: true, fill: '#ffffff', w: 2.5 });
      p.push(seg(12, -14, 12, 14, 3));
      p.push(seg(-half, 0, -12, 0), seg(12, 0, half, 0));
      break;
    }
  }
  if (part.label) {
    const [lx, ly] = horizontal ? [cx, cy - 40] : [cx + 34, cy];
    p.push({ t: 'label', x: lx, y: ly, text: part.label, size: SMALL + 1, align: horizontal ? 'center' : 'left', base: 'middle' });
  }
  return p;
}

/** A straight wire from a to b with parts spaced evenly along it. */
function wireWithParts(a: [number, number], b: [number, number], parts: CircuitPart[]): DiagramPrim[] {
  const p: DiagramPrim[] = [];
  const horizontal = Math.abs(b[1] - a[1]) < 1;
  const len = horizontal ? b[0] - a[0] : b[1] - a[1];
  const dir = Math.sign(len) || 1;
  let cursor = 0;
  parts.forEach((part, i) => {
    const centre = (Math.abs(len) * (i + 1)) / (parts.length + 1);
    const start = centre - PART_LEN / 2;
    const p1 = horizontal ? [a[0] + dir * cursor, a[1]] : [a[0], a[1] + dir * cursor];
    const p2 = horizontal ? [a[0] + dir * start, a[1]] : [a[0], a[1] + dir * start];
    if (start > cursor) p.push({ t: 'line', x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1], w: 2.5 });
    const c = horizontal ? [a[0] + dir * centre, a[1]] : [a[0], a[1] + dir * centre];
    p.push(...circuitPart(part, c[0], c[1], horizontal));
    cursor = centre + PART_LEN / 2;
  });
  const p1 = horizontal ? [a[0] + dir * cursor, a[1]] : [a[0], a[1] + dir * cursor];
  p.push({ t: 'line', x1: p1[0], y1: p1[1], x2: b[0], y2: b[1], w: 2.5 });
  return p;
}

function layoutCircuit(spec: CircuitSpec): DiagramPrim[] {
  const p: DiagramPrim[] = [];
  const source: CircuitPart = spec.source || { kind: 'battery', label: '$E$' };
  const series = (spec.parts || []).slice(0, 8);
  const branches = (spec.branches || []).filter((b) => Array.isArray(b)).slice(0, 4).map((b) => b.slice(0, 3));
  const left = 60;
  const top = 60;
  const bottom = 360;

  if (branches.length >= 2) {
    // Source on the left, series parts on the top wire, then the branches as rungs.
    const seriesW = series.length * (PART_LEN + 40);
    const firstRung = left + 120 + seriesW;
    const gap = 150;
    const right = firstRung + gap * (branches.length - 1);
    p.push(...wireWithParts([left, bottom], [left, top], [source]));
    p.push(...wireWithParts([left, top], [firstRung, top], series));
    p.push({ t: 'line', x1: firstRung, y1: top, x2: right, y2: top, w: 2.5 });
    p.push({ t: 'line', x1: left, y1: bottom, x2: right, y2: bottom, w: 2.5 });
    branches.forEach((branch, i) => {
      const x = firstRung + gap * i;
      p.push(...wireWithParts([x, top], [x, bottom], branch));
      if (i < branches.length - 1) {
        p.push({ t: 'dot', x, y: top, r: 5 }, { t: 'dot', x, y: bottom, r: 5 });
      }
    });
    return p;
  }

  // One loop: source on the left; parts on top (up to 3), right (up to 2), bottom (rest).
  const parts = [...series, ...(branches[0] || [])];
  const topParts = parts.slice(0, 3);
  const rightParts = parts.slice(3, 5);
  const bottomParts = parts.slice(5, 8);
  const right = left + Math.max(360, 140 * Math.max(topParts.length, bottomParts.length) + 80);
  p.push(...wireWithParts([left, bottom], [left, top], [source]));
  p.push(...wireWithParts([left, top], [right, top], topParts));
  p.push(...wireWithParts([right, top], [right, bottom], rightParts));
  p.push(...wireWithParts([right, bottom], [left, bottom], bottomParts));
  return p;
}

// ---------------------------------------------------------------- geometry

function layoutGeometry(spec: GeometrySpec): DiagramPrim[] {
  const p: DiagramPrim[] = [];
  const pts = spec.points.filter((q) => q && typeof q.name === 'string' && Number.isFinite(q.x) && Number.isFinite(q.y)).slice(0, 16);
  if (!pts.length) return p;
  const xs = pts.map((q) => q.x);
  const ys = pts.map((q) => q.y);
  // Circles widen the box.
  const byName = new Map(pts.map((q) => [q.name, q]));
  const circles = (spec.circles || [])
    .map((c) => {
      const centre = byName.get(c.center);
      if (!centre) return null;
      const through = c.through ? byName.get(c.through) : undefined;
      const r = through ? Math.hypot(through.x - centre.x, through.y - centre.y) : c.radius ?? 0;
      return r > 0 ? { centre, r, label: c.label } : null;
    })
    .filter(Boolean) as Array<{ centre: { x: number; y: number }; r: number; label?: string }>;
  for (const c of circles) xs.push(c.centre.x - c.r, c.centre.x + c.r), ys.push(c.centre.y - c.r, c.centre.y + c.r);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const scale = Math.min(480 / Math.max(1e-6, maxX - minX), 380 / Math.max(1e-6, maxY - minY), 400);
  const X = (x: number) => 60 + (x - minX) * scale;
  const Y = (y: number) => 60 + (maxY - y) * scale;
  const P = (name: string): [number, number] | null => {
    const q = byName.get(name);
    return q ? [X(q.x), Y(q.y)] : null;
  };
  const visible = pts.filter((q) => !q.hidden);
  const cx = visible.reduce((s, q) => s + X(q.x), 0) / Math.max(1, visible.length);
  const cy = visible.reduce((s, q) => s + Y(q.y), 0) / Math.max(1, visible.length);

  for (const poly of (spec.polygons || []).slice(0, 4)) {
    const ring = poly.points.map(P).filter(Boolean) as Array<[number, number]>;
    if (ring.length >= 3) p.push({ t: 'poly', pts: ring, closed: true, fill: poly.fill === false ? undefined : '#eef2ff', w: 2.5 });
  }
  for (const c of circles) p.push({ t: 'ellipse', cx: X(c.centre.x), cy: Y(c.centre.y), rx: c.r * scale, ry: c.r * scale, sw: 2.5 });
  for (const s of (spec.segments || []).slice(0, 20)) {
    const a = P(s.from);
    const b = P(s.to);
    if (!a || !b) continue;
    p.push({ t: 'line', x1: a[0], y1: a[1], x2: b[0], y2: b[1], w: 2.5, dash: s.dashed });
    const mx = (a[0] + b[0]) / 2;
    const my = (a[1] + b[1]) / 2;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    let nx = -(b[1] - a[1]) / len;
    let ny = (b[0] - a[0]) / len;
    if (nx * (mx - cx) + ny * (my - cy) < 0) [nx, ny] = [-nx, -ny];
    if (s.marks) {
      const ux = (b[0] - a[0]) / len;
      const uy = (b[1] - a[1]) / len;
      for (let k = 0; k < Math.min(3, s.marks); k++) {
        const o = (k - (Math.min(3, s.marks) - 1) / 2) * 7;
        const qx = mx + ux * o;
        const qy = my + uy * o;
        p.push({ t: 'line', x1: qx - nx * 8, y1: qy - ny * 8, x2: qx + nx * 8, y2: qy + ny * 8, w: 2 });
      }
    }
    if (s.label) p.push(labelBeyond(mx, my, nx, ny, s.label, 12, { size: SMALL + 1 }));
  }
  for (const ang of (spec.angles || []).slice(0, 8)) {
    const at = P(ang.at);
    const f = P(ang.from);
    const t = P(ang.to);
    if (!at || !f || !t) continue;
    const a1 = Math.atan2(f[1] - at[1], f[0] - at[0]);
    const a2 = Math.atan2(t[1] - at[1], t[0] - at[0]);
    let start = a1;
    let sweep = a2 - a1;
    while (sweep <= -Math.PI) sweep += 2 * Math.PI;
    while (sweep > Math.PI) sweep -= 2 * Math.PI;
    if (sweep < 0) {
      start = a2;
      sweep = -sweep;
    }
    const mid = start + sweep / 2;
    if (ang.right) {
      const r = 18;
      const u: [number, number] = [Math.cos(a1), Math.sin(a1)];
      const v: [number, number] = [Math.cos(a2), Math.sin(a2)];
      p.push({
        t: 'poly',
        pts: [
          [at[0] + u[0] * r, at[1] + u[1] * r],
          [at[0] + (u[0] + v[0]) * r, at[1] + (u[1] + v[1]) * r],
          [at[0] + v[0] * r, at[1] + v[1] * r],
        ],
        w: 1.8,
      });
    } else {
      p.push({ t: 'arc', cx: at[0], cy: at[1], r: 30, a0: start, a1: start + sweep, w: 1.8, c: PURPLE });
    }
    const lr = sweep < 0.8 ? 66 : 50; // narrow angles need the label further out
    if (ang.label) p.push(label(at[0] + Math.cos(mid) * lr, at[1] + Math.sin(mid) * lr, ang.label, { size: SMALL, c: PURPLE }));
  }
  for (const c of circles) if (c.label) p.push(label(X(c.centre.x) + c.r * scale * 0.72, Y(c.centre.y) - c.r * scale * 0.72 - 12, c.label, { size: SMALL }));
  for (const q of visible) {
    const x = X(q.x);
    const y = Y(q.y);
    p.push({ t: 'dot', x, y, r: 4.5 });
    let dx = x - cx;
    let dy = y - cy;
    const d = Math.hypot(dx, dy);
    if (d < 1) [dx, dy] = [0, -1];
    else [dx, dy] = [dx / d, dy / d];
    p.push(label(x + dx * 22, y + dy * 22, q.name, { bold: true }));
  }
  return p;
}

// ---------------------------------------------------------------- flowchart

function wrapText(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  for (const w of words) {
    const last = lines[lines.length - 1];
    if (last && (last + ' ' + w).length <= maxChars) lines[lines.length - 1] = last + ' ' + w;
    else lines.push(w);
  }
  return lines.slice(0, 3);
}

function layoutFlowchart(spec: FlowchartSpec): DiagramPrim[] {
  const p: DiagramPrim[] = [];
  const nodes = spec.nodes.filter((n) => n && n.id && typeof n.text === 'string').slice(0, 14);
  const ids = new Set(nodes.map((n) => n.id));
  const edges = spec.edges.filter((e) => ids.has(e.from) && ids.has(e.to)).slice(0, 24);

  // Ranks: longest path from the roots, ignoring edges that go back up (loops).
  const rank = new Map<string, number>();
  const order = new Map(nodes.map((n, i) => [n.id, i]));
  nodes.forEach((n) => rank.set(n.id, 0));
  for (let pass = 0; pass < nodes.length; pass++) {
    let changed = false;
    for (const e of edges) {
      if ((order.get(e.to) ?? 0) <= (order.get(e.from) ?? 0)) continue; // back edge
      const r = (rank.get(e.from) ?? 0) + 1;
      if (r > (rank.get(e.to) ?? 0)) {
        rank.set(e.to, r);
        changed = true;
      }
    }
    if (!changed) break;
  }
  const rows: string[][] = [];
  for (const n of nodes) (rows[rank.get(n.id)!] ||= []).push(n.id);

  const size = new Map<string, { w: number; h: number; lines: string[] }>();
  for (const n of nodes) {
    const lines = wrapText(n.text, n.shape === 'decision' ? 16 : 22);
    const tw = Math.max(...lines.map((l) => labelWidth(l, 18)));
    const decision = n.shape === 'decision';
    size.set(n.id, { w: Math.max(decision ? 170 : 150, tw + (decision ? 90 : 40)), h: Math.max(decision ? 90 : 54, lines.length * 24 + (decision ? 50 : 24)), lines });
  }
  const rowGap = 60;
  const colGap = 50;
  const widths = rows.map((r) => (r || []).reduce((s, id) => s + size.get(id)!.w, 0) + colGap * Math.max(0, (r || []).length - 1));
  const maxW = Math.max(...widths, 200);
  const pos = new Map<string, { x: number; y: number }>();
  let y = 30;
  rows.forEach((r, i) => {
    if (!r) return;
    const rowH = Math.max(...r.map((id) => size.get(id)!.h));
    let x = 40 + (maxW - widths[i]) / 2;
    for (const id of r) {
      const s = size.get(id)!;
      pos.set(id, { x: x + s.w / 2, y: y + rowH / 2 });
      x += s.w + colGap;
    }
    y += rowH + rowGap;
  });

  for (const n of nodes) {
    const { x, y: cy } = pos.get(n.id)!;
    const s = size.get(n.id)!;
    const shape = n.shape || 'process';
    if (shape === 'decision') {
      p.push({ t: 'poly', pts: [[x, cy - s.h / 2], [x + s.w / 2, cy], [x, cy + s.h / 2], [x - s.w / 2, cy]], closed: true, fill: '#fef3c7', w: 2.5 });
    } else if (shape === 'start' || shape === 'end') {
      p.push({ t: 'rect', x: x - s.w / 2, y: cy - s.h / 2, w: s.w, h: s.h, r: s.h / 2, fill: '#dcfce7', sw: 2.5 });
    } else if (shape === 'io') {
      const k = 16;
      p.push({ t: 'poly', pts: [[x - s.w / 2 + k, cy - s.h / 2], [x + s.w / 2 + k, cy - s.h / 2], [x + s.w / 2 - k, cy + s.h / 2], [x - s.w / 2 - k, cy + s.h / 2]], closed: true, fill: '#e0f2fe', w: 2.5 });
    } else {
      p.push({ t: 'rect', x: x - s.w / 2, y: cy - s.h / 2, w: s.w, h: s.h, r: 8, fill: '#eef2ff', sw: 2.5 });
    }
    s.lines.forEach((line, i) => p.push(label(x, cy + (i - (s.lines.length - 1) / 2) * 24, line, { size: 18 })));
  }

  const rightEdge = 40 + maxW + 30;
  edges.forEach((e, i) => {
    const a = pos.get(e.from)!;
    const b = pos.get(e.to)!;
    const sa = size.get(e.from)!;
    const sb = size.get(e.to)!;
    if (b.y > a.y) {
      const x1 = a.x + Math.max(-sa.w / 4, Math.min(sa.w / 4, (b.x - a.x) / 2));
      const y1 = a.y + sa.h / 2;
      const y2 = b.y - sb.h / 2;
      if (Math.abs(x1 - b.x) < 2) p.push({ t: 'line', x1, y1, x2: b.x, y2, arrow: 'end', w: 2 });
      else p.push({ t: 'poly', pts: [[x1, y1], [x1, (y1 + y2) / 2], [b.x, (y1 + y2) / 2], [b.x, y2]], w: 2, arrow: 'end' });
      if (e.label) p.push(label(x1 + 10, y1 + 16, e.label, { size: 15, align: 'left', c: '#475569' }));
    } else {
      // Back to an earlier step: around the right-hand side.
      // Leave from the bottom and drop below the row first, so the line never crosses a box
      // standing beside the source on the same row.
      const lane = rightEdge + i * 14;
      const below = a.y + sa.h / 2 + 18 + i * 6;
      const x2 = b.x + sb.w / 2;
      p.push({ t: 'poly', pts: [[a.x, a.y + sa.h / 2], [a.x, below], [lane, below], [lane, b.y], [x2, b.y]], w: 2, arrow: 'end' });
      if (e.label) p.push(label(a.x + 10, a.y + sa.h / 2 + 10, e.label, { size: 15, align: 'left', c: '#475569' }));
    }
  });
  return p;
}

// ---------------------------------------------------------------- bounds and entry point

export function primBounds(prim: DiagramPrim): { x1: number; y1: number; x2: number; y2: number } {
  switch (prim.t) {
    case 'line':
      return { x1: Math.min(prim.x1, prim.x2), y1: Math.min(prim.y1, prim.y2), x2: Math.max(prim.x1, prim.x2), y2: Math.max(prim.y1, prim.y2) };
    case 'poly': {
      const xs = prim.pts.map((q) => q[0]);
      const ys = prim.pts.map((q) => q[1]);
      return { x1: Math.min(...xs), y1: Math.min(...ys), x2: Math.max(...xs), y2: Math.max(...ys) };
    }
    case 'rect':
      return { x1: prim.x, y1: prim.y, x2: prim.x + prim.w, y2: prim.y + prim.h };
    case 'ellipse':
      return { x1: prim.cx - prim.rx, y1: prim.cy - prim.ry, x2: prim.cx + prim.rx, y2: prim.cy + prim.ry };
    case 'arc':
      return { x1: prim.cx - prim.r, y1: prim.cy - prim.r, x2: prim.cx + prim.r, y2: prim.cy + prim.r };
    case 'dot':
      return { x1: prim.x - prim.r, y1: prim.y - prim.r, x2: prim.x + prim.r, y2: prim.y + prim.r };
    case 'label': {
      const w = labelWidth(prim.text, prim.size);
      const h = prim.size * (/\\(d?frac|sqrt)/.test(prim.text) ? 2 : 1.3);
      const x1 = prim.align === 'left' ? prim.x : prim.align === 'right' ? prim.x - w : prim.x - w / 2;
      const y1 = prim.base === 'top' ? prim.y : prim.base === 'bottom' ? prim.y - h : prim.y - h / 2;
      return { x1, y1, x2: x1 + w, y2: y1 + h };
    }
  }
}

/** Moves everything so the drawing starts at (pad, pad), with a title on top if given. */
function finish(prims: DiagramPrim[], title?: string): DiagramLayout {
  const pad = 16;
  const all = [...prims];
  let bx1 = Infinity;
  let by1 = Infinity;
  let bx2 = -Infinity;
  let by2 = -Infinity;
  for (const prim of all) {
    const b = primBounds(prim);
    bx1 = Math.min(bx1, b.x1);
    by1 = Math.min(by1, b.y1);
    bx2 = Math.max(bx2, b.x2);
    by2 = Math.max(by2, b.y2);
  }
  if (!Number.isFinite(bx1)) return { prims: [], width: 200, height: 100 };
  const titleH = title ? 44 : 0;
  // A title wider than the drawing widens the box, with the drawing centred under it.
  const titleW = title ? labelWidth(title, 24) : 0;
  const width = Math.ceil(Math.max(bx2 - bx1, titleW) + pad * 2);
  const dx = pad - bx1 + Math.max(0, (titleW - (bx2 - bx1)) / 2);
  const dy = pad + titleH - by1;
  const moved = all.map((prim) => shiftPrim(prim, dx, dy));
  const height = Math.ceil(by2 - by1 + pad * 2 + titleH);
  if (title) moved.unshift({ t: 'label', x: width / 2, y: pad + 12, text: title, size: 24, align: 'center', base: 'middle', bold: true });
  return { prims: moved.map(roundPrim), width, height };
}

export function shiftPrim(prim: DiagramPrim, dx: number, dy: number): DiagramPrim {
  switch (prim.t) {
    case 'line':
      return { ...prim, x1: prim.x1 + dx, y1: prim.y1 + dy, x2: prim.x2 + dx, y2: prim.y2 + dy };
    case 'poly':
      return { ...prim, pts: prim.pts.map(([x, y]) => [x + dx, y + dy] as [number, number]) };
    case 'rect':
    case 'label':
    case 'dot':
      return { ...prim, x: prim.x + dx, y: prim.y + dy } as DiagramPrim;
    case 'ellipse':
    case 'arc':
      return { ...prim, cx: prim.cx + dx, cy: prim.cy + dy } as DiagramPrim;
  }
}

const r1 = (v: number) => Math.round(v * 10) / 10;
function roundPrim(prim: DiagramPrim): DiagramPrim {
  const out: Record<string, unknown> = { ...prim };
  for (const k of ['x', 'y', 'x1', 'y1', 'x2', 'y2', 'w', 'h', 'cx', 'cy', 'rx', 'ry', 'r', 'sw'] as const) {
    if (typeof out[k] === 'number') out[k] = r1(out[k] as number);
  }
  if (typeof out.a0 === 'number') out.a0 = Math.round((out.a0 as number) * 1000) / 1000;
  if (typeof out.a1 === 'number') out.a1 = Math.round((out.a1 as number) * 1000) / 1000;
  if (prim.t === 'poly') out.pts = prim.pts.map(([x, y]) => [r1(x), r1(y)]);
  return out as DiagramPrim;
}

export function layoutDiagram(spec: DiagramSpec, opts: { lang?: 'el' | 'en' } = {}): DiagramLayout {
  greek = opts.lang !== 'en';
  if (isExact(spec)) {
    const drawn = layoutExact(spec, greek ? 'el' : 'en');
    if (!greek) for (const q of drawn) if (q.t === 'label') q.text = q.text.replace(/υ/g, 'v');
    return finish(drawn, exactTitle(spec, greek ? 'el' : 'en'));
  }
  let prims: DiagramPrim[];
  switch (spec.type) {
    case 'forces':
      prims = layoutForces(spec);
      break;
    case 'graph':
      prims = layoutGraph(spec);
      break;
    case 'projectile':
      prims = layoutProjectile(spec);
      break;
    case 'circuit':
      prims = layoutCircuit(spec);
      break;
    case 'geometry':
      prims = layoutGeometry(spec);
      break;
    case 'flowchart':
      prims = layoutFlowchart(spec);
      break;
    case 'scene':
      prims = layoutScene(spec);
      break;
    default:
      prims = isOrganised(spec) ? layoutOrganised(spec, greek ? 'el' : 'en') : [];
  }
  // The built-in labels use the Greek υ; an English class writes v.
  if (!greek && !isOrganised(spec)) for (const q of prims) if (q.t === 'label') q.text = q.text.replace(/υ/g, 'v');
  return finish(prims, spec.title);
}
