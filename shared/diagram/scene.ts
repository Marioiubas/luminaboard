import { constant } from './plot';
import { curveFunction, labelWidth, primBounds, shiftPrim } from './layout';
import type { DiagramPrim } from './types';

/**
 * Pictures of ideas: up to four small drawings side by side, each with a title, a caption and
 * parts from a box of ready-made ones (a flame, a piston, gas particles, a person, a small graph…).
 * The AI only says which part goes where; how each part looks is decided here, so every picture
 * comes out in the same clear style.
 */

/** Every panel is a canvas this size, x to the right and y down; a part's x, y is its middle. */
export const PANEL_W = 100;
export const PANEL_H = 70;
/** The tallest a panel gets: a cycle of eight steps. */
const TALLEST = 116;
const U = 4;
const GAP = 26;
const SMALL = 17;

export const SCENE_KINDS = [
  'text', 'arrow', 'line', 'box', 'circle', 'wave', 'graph', 'bars',
  'gas', 'liquid', 'solid', 'beaker', 'piston', 'flame', 'ice', 'drop', 'thermometer',
  'spring', 'weight', 'pivot', 'cart', 'gear', 'pulley', 'magnet', 'battery', 'lamp', 'charge',
  'sun', 'planet', 'cloud', 'mountain', 'plant', 'house', 'factory',
  'atom', 'molecule', 'cell', 'dna', 'heart', 'person', 'crowd', 'book', 'coin', 'clock', 'computer', 'check', 'cross',
] as const;
export type SceneKind = (typeof SCENE_KINDS)[number];

export interface ScenePart {
  kind: SceneKind;
  x: number;
  y: number;
  w?: number;
  h?: number;
  /** Where an arrow, line or wave ends (it starts at x, y). */
  x2?: number;
  y2?: number;
  /** A point that a curved arrow or line passes through: light that bends, a throw, an orbit, a cycle. */
  bendX?: number;
  bendY?: number;
  /** Words under the part (inside a box; on an arrow, beside its middle). May hold $…$. */
  text?: string;
  color?: string;
  /** How full, how hot, how fast: 0 to 1. */
  level?: number;
  /** graph: the functions, a tangent at x, the area from–to. */
  expr?: string;
  expr2?: string;
  tangentAt?: number;
  from?: number;
  to?: number;
  dashed?: boolean;
}
export interface ScenePanel {
  title?: string;
  caption?: string;
  /** Taller than usual, for a cycle of many steps: the words of its arrows need the room. */
  h?: number;
  parts: ScenePart[];
}
export interface SceneSpec {
  type: 'scene';
  title?: string;
  panels: ScenePanel[];
}

const INK = '#334155';
const COLORS: Record<string, string> = {
  black: INK, grey: '#64748b', gray: '#64748b', red: '#dc2626', blue: '#2563eb', green: '#16a34a', orange: '#ea580c',
  yellow: '#ca8a04', purple: '#7c3aed', cyan: '#0891b2', pink: '#db2777', brown: '#92400e',
};
const PALE: Record<string, string> = {
  [INK]: '#f1f5f9', '#64748b': '#f1f5f9', '#dc2626': '#fee2e2', '#2563eb': '#dbeafe', '#16a34a': '#dcfce7', '#ea580c': '#ffedd5',
  '#ca8a04': '#fef9c3', '#7c3aed': '#ede9fe', '#0891b2': '#cffafe', '#db2777': '#fce7f3', '#92400e': '#f5e6d8',
};

const text = (v: unknown, max: number): string | undefined => {
  if (typeof v !== 'string') return undefined;
  const s = v.replace(/\s+/g, ' ').trim();
  if (!s) return undefined;
  if (s.length <= max) return s;
  // Cut between words, and never inside a formula.
  let cut = s.slice(0, max).replace(/\s+\S*$/, '');
  if ((cut.match(/\$/g) || []).length % 2) cut = cut.slice(0, cut.lastIndexOf('$')).trim();
  return cut ? `${cut}…` : undefined;
};
const number = (v: unknown, lo: number, hi: number): number | undefined => {
  const n = typeof v === 'string' && v.trim() ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : undefined;
};

/**
 * A process that comes back to its start (a refrigerator, water, blood): the AI names the steps and what
 * passes from each to the next, and where they stand is worked out here. Asked to place the boxes and the
 * arrows itself, it left arrows that ended in nothing.
 */
function ring(steps: unknown): { parts: ScenePart[]; h?: number } {
  const said = (Array.isArray(steps) ? steps : []).map((s) => (s && typeof s === 'object' ? (s as Record<string, unknown>) : {}))
    .map((s) => ({ text: text(s.text, 40), then: text(s.then, 34), color: typeof s.color === 'string' && s.color in COLORS ? s.color : undefined }))
    .filter((s) => s.text).slice(0, 8);
  const n = said.length;
  if (n < 3) return { parts: [] };
  // Two columns, with one more step at the top in the middle when their number is odd; clockwise.
  const rows = Math.floor(n / 2), odd = n % 2;
  const h = rows > 2 && n > 6 ? 12 : 14;
  // Three rows or more: a panel tall enough for two or three lines of words between them.
  const tall = rows > 2 ? Math.min(TALLEST, PANEL_H + (rows - 2) * 21 + (odd ? 8 : 0)) : PANEL_H;
  const first = odd ? (rows === 1 ? 56 : h / 2 + (rows > 2 ? 19 : 27)) : rows === 2 ? 14 : h / 2 + 1;
  const last = rows === 2 && !odd ? 56 : tall - h / 2 - 1;
  const y = (row: number) => (rows === 1 ? first : first + ((last - first) * row) / (rows - 1));
  const places: Array<[number, number]> = [
    ...(odd ? [[50, h / 2 + 1] as [number, number]] : [[18, y(0)] as [number, number]]),
    ...Array.from({ length: rows }, (_, i): [number, number] => [82, y(i)]),
    ...Array.from({ length: odd ? rows : rows - 1 }, (_, i): [number, number] => [18, y(rows - 1 - i)]),
  ];
  const w = 30;
  const boxes = said.map((s, i): ScenePart => ({ kind: 'box', x: places[i][0], y: places[i][1], w, h, text: s.text, color: s.color }));
  const arrows = said.map((s, i): ScenePart => {
    const [ax, ay] = places[i], [bx, by] = places[(i + 1) % n];
    const color = s.color ?? 'grey';
    // Nearer the outer side of the boxes: the words of both columns share the room between them.
    if (ax === bx) { const d = Math.sign(by - ay), at = ax < 50 ? ax - 8 : ax + 8; return { kind: 'arrow', x: at, y: ay + d * (h / 2 + 1), x2: at, y2: by - d * (h / 2 + 1), text: s.then, color }; }
    const d = Math.sign(bx - ax);
    if (ay === by) return { kind: 'arrow', x: ax + d * (w / 2 + 1), y: ay, x2: bx - d * (w / 2 + 1), y2: by, text: s.then, color };
    // Between the step in the middle and a column: from side to top, or from top to side.
    return ay < by ? { kind: 'arrow', x: ax + d * (w / 2 + 1), y: ay + 2, x2: bx, y2: by - h / 2 - 1, text: s.then, color } : { kind: 'arrow', x: ax, y: ay - h / 2 - 1, x2: bx - d * (w / 2 + 1), y2: by + 2, text: s.then, color };
  });
  return { parts: [...boxes, ...arrows], ...(tall > PANEL_H ? { h: tall } : {}) };
}

export function sanitizeScene(o: Record<string, unknown>, title?: string): SceneSpec | null {
  const panels: ScenePanel[] = [];
  for (const raw of Array.isArray(o.panels) ? o.panels.slice(0, 4) : []) {
    const p = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const parts: ScenePart[] = [];
    const items = (Array.isArray(p.parts) ? p.parts : []).map((item) => (item && typeof item === 'object' ? item : {}) as Record<string, unknown>);
    const made: { parts: ScenePart[]; h?: number } = items.map((q) => (q.kind === 'cycle' ? ring(q.steps) : { parts: [] })).find((r) => r.parts.length) ?? { parts: [] };
    const high = 'h' in made ? made.h : number(p.h, PANEL_H + 1, TALLEST), cycle = made.parts, floor = high ?? PANEL_H;
    for (const q of items.slice(0, 16)) {
      const kind = SCENE_KINDS.find((k) => k === q.kind);
      const x = number(q.x, 0, PANEL_W);
      const y = number(q.y, 0, floor);
      if (!kind || x === undefined || y === undefined) continue;
      // Beside a cycle there is room in the middle only.
      if (cycle.length && (q.x2 !== undefined || Math.abs(x - 50) > 14 || Math.abs(y - floor / 2) > 12)) continue;
      const part: ScenePart = {
        kind, x, y,
        w: number(q.w, 4, PANEL_W), h: number(q.h, 4, PANEL_H),
        x2: number(q.x2, 0, PANEL_W), y2: number(q.y2, 0, floor),
        bendX: number(q.bendX, 0, PANEL_W), bendY: number(q.bendY, 0, floor),
        text: text(q.text, kind === 'text' || kind === 'box' ? 60 : 34),
        color: typeof q.color === 'string' && q.color in COLORS ? q.color : undefined,
        level: number(q.level, 0, 1),
        expr: text(q.expr, 60), expr2: text(q.expr2, 60),
        tangentAt: number(q.tangentAt, -50, 50) ?? (typeof q.tangentAt === 'string' ? constant(q.tangentAt) ?? undefined : undefined),
        from: number(q.from, -50, 50), to: number(q.to, -50, 50),
        dashed: q.dashed === true || undefined,
      };
      if (part.bendX === undefined || part.bendY === undefined || (kind !== 'arrow' && kind !== 'line')) delete part.bendX, delete part.bendY;
      if (kind === 'text' && !part.text) continue;
      if ((kind === 'arrow' || kind === 'line' || kind === 'wave') && (part.x2 === undefined || part.y2 === undefined || Math.hypot(part.x2 - x, part.y2 - y) < 3)) continue;
      if (kind === 'graph' && !(part.expr && curveFunction({ expr: part.expr }, {}))) continue;
      // The same path said twice (once solid, once dashed) would be drawn on top of itself.
      const same = (q: ScenePart) => (['x', 'y', 'x2', 'y2', 'bendX', 'bendY'] as const).every((k) => Math.abs((q[k] ?? -9) - (part[k] ?? -9)) <= 2);
      const twin = kind === 'arrow' || kind === 'line' ? parts.findIndex((q) => (q.kind === 'arrow' || q.kind === 'line') && same(q)) : -1;
      if (twin >= 0) {
        if (parts[twin].dashed && !part.dashed) parts[twin] = { ...part, text: part.text || parts[twin].text };
        else parts[twin].text ??= part.text;
        continue;
      }
      parts.push(part);
    }
    parts.push(...cycle);
    if (parts.length) panels.push({ title: text(p.title, 44), caption: text(p.caption, 190), ...(high ? { h: high } : {}), parts });
  }
  return panels.length ? { type: 'scene', title: title ?? text(o.title, 70), panels } : null;
}

function wrap(s: string, size: number, width: number): string[] {
  // A formula stays in one piece.
  const words = s.match(/(?:[^\s$]*\$[^$]*\$)+[^\s$]*|\S+/g) || [];
  const lines: string[] = [];
  for (const w of words) {
    const last = lines[lines.length - 1];
    if (last !== undefined && labelWidth(`${last} ${w}`, size) <= width) lines[lines.length - 1] = `${last} ${w}`;
    else lines.push(w);
  }
  return lines;
}

/** Default width and height of a part, in panel units. */
export const SIZE: Partial<Record<SceneKind, [number, number]>> = {
  box: [26, 14], circle: [14, 14], graph: [56, 46], bars: [44, 34], gas: [30, 28], liquid: [30, 28], solid: [30, 28], beaker: [22, 26], piston: [26, 40],
  flame: [10, 14], ice: [13, 11], drop: [7, 10], thermometer: [6, 32], spring: [30, 8], weight: [12, 12], pivot: [12, 11], cart: [22, 12], gear: [18, 18], pulley: [12, 12],
  magnet: [26, 9], battery: [18, 9], lamp: [10, 15], charge: [9, 9], sun: [18, 18], planet: [20, 20], cloud: [24, 13], mountain: [40, 22], plant: [14, 24],
  house: [20, 20], factory: [24, 20], atom: [24, 24], molecule: [20, 13], cell: [30, 22], dna: [12, 32], heart: [14, 13], person: [10, 24], crowd: [28, 20],
  book: [18, 13], coin: [9, 9], clock: [14, 14], computer: [20, 16], check: [10, 9], cross: [9, 9],
};
const COLOR_OF: Partial<Record<SceneKind, string>> = {
  flame: '#ea580c', ice: '#0891b2', drop: '#2563eb', liquid: '#2563eb', gas: '#2563eb', solid: '#2563eb', beaker: '#2563eb', sun: '#ca8a04', planet: '#2563eb', plant: '#16a34a',
  heart: '#dc2626', cell: '#16a34a', dna: '#7c3aed', atom: '#2563eb', lamp: '#ca8a04', coin: '#ca8a04', check: '#16a34a', cross: '#dc2626', molecule: '#dc2626', wave: '#2563eb',
  graph: '#2563eb', bars: '#2563eb', charge: '#dc2626', arrow: '#dc2626', magnet: '#dc2626',
};

/** The same scattered places every time (no randomness: every screen draws the same picture). */
const SCATTER = [[0.16, 0.2], [0.7, 0.14], [0.42, 0.36], [0.86, 0.42], [0.2, 0.6], [0.6, 0.64], [0.84, 0.8], [0.36, 0.84], [0.1, 0.86], [0.52, 0.1]];

/** One part drawn around the middle (cx, cy), w×h pixels. */
function draw(p: ScenePart, cx: number, cy: number, w: number, h: number): DiagramPrim[] {
  const c = p.color ? COLORS[p.color] : COLOR_OF[p.kind] ?? INK;
  const pale = PALE[c] ?? '#f1f5f9';
  const [L, T, R, B] = [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2];
  const X = (f: number) => L + f * w;
  const Y = (f: number) => T + f * h;
  const at = (pts: number[][]): Array<[number, number]> => pts.map(([a, b]) => [X(a), Y(b)]);
  const poly = (pts: number[][], o: Partial<Extract<DiagramPrim, { t: 'poly' }>> = {}): DiagramPrim => ({ t: 'poly', pts: at(pts), c, w: 2.5, ...o });
  const line = (a: number, b: number, d: number, e: number, o: Partial<Extract<DiagramPrim, { t: 'line' }>> = {}): DiagramPrim => ({ t: 'line', x1: X(a), y1: Y(b), x2: X(d), y2: Y(e), c, w: 2.5, ...o });
  const rect = (a: number, b: number, d: number, e: number, o: Partial<Extract<DiagramPrim, { t: 'rect' }>> = {}): DiagramPrim => ({ t: 'rect', x: X(a), y: Y(b), w: (d - a) * w, h: (e - b) * h, c, fill: pale, r: 4, sw: 2.5, ...o });
  const oval = (a: number, b: number, rx: number, ry: number, o: Partial<Extract<DiagramPrim, { t: 'ellipse' }>> = {}): DiagramPrim => ({ t: 'ellipse', cx: X(a), cy: Y(b), rx: rx * w, ry: ry * h, c, fill: pale, sw: 2.5, ...o });
  const dot = (a: number, b: number, r: number, o = {}): DiagramPrim => ({ t: 'dot', x: X(a), y: Y(b), r, c, ...o });
  const word = (a: number, b: number, s: string, size = SMALL, o: Partial<Extract<DiagramPrim, { t: 'label' }>> = {}): DiagramPrim => ({ t: 'label', x: X(a), y: Y(b), text: s, size, align: 'center', base: 'middle', c, bold: true, ...o });
  const curve = (f: (t: number) => number[], n = 28, o: Partial<Extract<DiagramPrim, { t: 'poly' }>> = {}): DiagramPrim => poly(Array.from({ length: n + 1 }, (_, i) => f(i / n)), o);
  const level = p.level;

  /** Gas particles with arrows as long as they are fast. */
  const particles = (a: number, b: number, d: number, e: number, speed: number): DiagramPrim[] =>
    SCATTER.flatMap(([fx, fy], i) => {
      const [x, y] = [X(a + (d - a) * (0.08 + fx * 0.8)), Y(b + (e - b) * (0.08 + fy * 0.8))];
      const angle = i * 2.4 + 0.5;
      const len = speed * 24;
      const out: DiagramPrim[] = [{ t: 'dot', x, y, r: 4.5, c }];
      const [x2, y2] = [x + Math.cos(angle) * len, y + Math.sin(angle) * len];
      if (len > 8 && x2 > X(a) && x2 < X(d) && y2 > Y(b) && y2 < Y(e)) out.push({ t: 'line', x1: x, y1: y, x2, y2, arrow: 'end', c, w: 1.6 });
      return out;
    });

  switch (p.kind) {
    case 'box':
      return [rect(0, 0, 1, 1, { r: 8 })];
    case 'circle':
      return [oval(0.5, 0.5, 0.5, 0.5)];
    case 'gas':
      return [rect(0, 0, 1, 1, { fill: '#ffffff', c: INK }), ...particles(0, 0, 1, 1, level ?? 0.6)];
    case 'liquid':
      return [rect(0, 0, 1, 1, { fill: '#ffffff', c: INK }), ...Array.from({ length: 18 }, (_, i): DiagramPrim => dot(0.12 + (i % 6) * 0.15 + (Math.floor(i / 6) % 2) * 0.05, 0.92 - Math.floor(i / 6) * 0.17 - (i % 3) * 0.02, 6))];
    case 'solid':
      return [rect(0, 0, 1, 1, { fill: '#ffffff', c: INK }), ...Array.from({ length: 16 }, (_, i): DiagramPrim => dot(0.2 + (i % 4) * 0.2, 0.2 + Math.floor(i / 4) * 0.2, 7))];
    case 'beaker': {
      const top = 1 - 0.85 * (level ?? 0.6);
      return [poly([[0.06, top], [0.94, top], [0.94, 0.98], [0.06, 0.98]], { closed: true, fill: pale, w: 0.5 }), poly([[0, 0], [0.05, 0.05], [0.05, 1], [0.95, 1], [0.95, 0.05], [1, 0]], { c: INK, w: 3 }), line(0.06, top, 0.94, top, { w: 2 })];
    }
    case 'piston': {
      const top = 0.72 - 0.5 * (level ?? 0.6);
      return [poly([[0, 0.05], [0, 1], [1, 1], [1, 0.05]], { c: INK, w: 3 }), rect(0.02, top - 0.09, 0.98, top, { c: INK, fill: '#cbd5e1', r: 2 }), rect(0.44, Math.max(-0.04, top - 0.35), 0.56, top - 0.09, { c: INK, fill: '#cbd5e1', r: 0 }), ...particles(0.02, top + 0.02, 0.98, 0.99, 0.6).map((q) => ({ ...q, c: p.color ? c : '#2563eb' }))];
    }
    case 'flame':
      return [poly([[0.5, 0], [0.72, 0.28], [0.95, 0.58], [0.88, 0.86], [0.5, 1], [0.12, 0.86], [0.05, 0.58], [0.26, 0.42], [0.34, 0.2]], { closed: true, fill: '#fdba74' }), poly([[0.5, 0.45], [0.68, 0.7], [0.62, 0.92], [0.38, 0.92], [0.32, 0.7]], { closed: true, fill: '#fef08a', w: 1.5 })];
    case 'ice':
      return [poly([[0, 0.25], [0.7, 0.25], [0.7, 1], [0, 1]], { closed: true, fill: pale }), poly([[0, 0.25], [0.3, 0], [1, 0], [0.7, 0.25]], { closed: true, fill: '#ecfeff' }), poly([[0.7, 0.25], [1, 0], [1, 0.72], [0.7, 1]], { closed: true, fill: '#a5f3fc' })];
    case 'drop':
      return [poly([[0.5, 0], [0.85, 0.5], [0.95, 0.72], [0.78, 0.94], [0.5, 1], [0.22, 0.94], [0.05, 0.72], [0.15, 0.5]], { closed: true, fill: pale })];
    case 'thermometer': {
      const top = 0.76 - 0.68 * (level ?? 0.5);
      const heat = p.color ? c : (level ?? 0.5) > 0.5 ? '#dc2626' : '#2563eb';
      const r = Math.min(w * 0.5, h * 0.16);
      return [{ t: 'rect', x: cx - r * 0.5, y: T, w: r, h: h * 0.82, r: r * 0.5, fill: '#ffffff', c: INK, sw: 2.2 }, { t: 'rect', x: cx - r * 0.24, y: Y(top), w: r * 0.48, h: h * 0.84 - top * h, fill: heat, c: heat, sw: 0.5 }, { t: 'ellipse', cx, cy: B - r, rx: r, ry: r, fill: heat, c: INK, sw: 2.2 }, ...[0.2, 0.35, 0.5, 0.65].map((f): DiagramPrim => ({ t: 'line', x1: cx + r * 0.6, y1: Y(f), x2: cx + r * 1.1, y2: Y(f), c: INK, w: 1.6 }))];
    }
    case 'spring':
      return [poly([[0, 0.5], [0.1, 0.5], ...Array.from({ length: 10 }, (_, i) => [0.14 + i * 0.08, i % 2 ? 1 : 0]), [0.9, 0.5], [1, 0.5]])];
    case 'weight':
      return [poly([[0.18, 0.28], [0.82, 0.28], [1, 1], [0, 1]], { closed: true, fill: pale }), oval(0.5, 0.14, 0.13, 0.13, { fill: '#ffffff' })];
    case 'pivot':
      return [poly([[0.5, 0], [1, 1], [0, 1]], { closed: true, fill: pale }), line(-0.25, 1, 1.25, 1, { c: INK })];
    case 'cart':
      return [rect(0, 0, 1, 0.68), oval(0.22, 0.84, 0.09, 0.16, { c: INK, fill: '#94a3b8' }), oval(0.78, 0.84, 0.09, 0.16, { c: INK, fill: '#94a3b8' })];
    case 'gear':
      return [curve((t) => { const a = t * 2 * Math.PI; const r = Math.sin(a * 8) > 0 ? 0.5 : 0.39; return [0.5 + r * Math.cos(a), 0.5 + r * Math.sin(a)]; }, 64, { closed: true, fill: pale }), oval(0.5, 0.5, 0.15, 0.15, { fill: '#ffffff' })];
    case 'pulley':
      return [oval(0.5, 0.5, 0.5, 0.5), dot(0.5, 0.5, 4, { c: INK })];
    case 'magnet':
      return [rect(0, 0, 0.5, 1, { c: '#dc2626', fill: '#fecaca', r: 2 }), rect(0.5, 0, 1, 1, { c: '#2563eb', fill: '#bfdbfe', r: 2 }), word(0.25, 0.5, 'N', 20, { c: '#dc2626' }), word(0.75, 0.5, 'S', 20, { c: '#2563eb' })];
    case 'battery':
      return [rect(0, 0, 0.92, 1), rect(0.92, 0.3, 1, 0.7, { fill: c }), word(0.2, 0.5, '–', 20), word(0.72, 0.5, '+', 20)];
    case 'lamp':
      return [oval(0.5, 0.36, 0.46, 0.34, { fill: (level ?? 1) > 0.3 ? '#fef08a' : '#ffffff' }), rect(0.32, 0.7, 0.68, 1, { c: INK, fill: '#cbd5e1', r: 2 }), poly([[0.38, 0.68], [0.36, 0.42], [0.5, 0.52], [0.64, 0.42], [0.62, 0.68]], { w: 1.6 })];
    case 'charge': {
      const minus = /[-−–]/.test(p.text || '') || p.color === 'blue';
      const k = minus ? '#2563eb' : '#dc2626';
      return [oval(0.5, 0.5, 0.5, 0.5, { c: k, fill: PALE[k] }), line(0.25, 0.5, 0.75, 0.5, { c: k, w: 3 }), ...(minus ? [] : [line(0.5, 0.25, 0.5, 0.75, { c: k, w: 3 })])];
    }
    case 'sun':
      return [oval(0.5, 0.5, 0.28, 0.28, { fill: '#fde047' }), ...Array.from({ length: 8 }, (_, i): DiagramPrim => { const a = (i * Math.PI) / 4; return line(0.5 + 0.35 * Math.cos(a), 0.5 + 0.35 * Math.sin(a), 0.5 + 0.5 * Math.cos(a), 0.5 + 0.5 * Math.sin(a)); })];
    case 'planet':
      return [oval(0.5, 0.5, 0.5, 0.5), poly([[0.2, 0.2], [0.42, 0.14], [0.5, 0.3], [0.36, 0.5], [0.22, 0.42]], { closed: true, c: '#16a34a', fill: '#86efac', w: 1.2 }), poly([[0.58, 0.5], [0.8, 0.46], [0.84, 0.66], [0.66, 0.84], [0.56, 0.68]], { closed: true, c: '#16a34a', fill: '#86efac', w: 1.2 })];
    case 'cloud':
      return [curve((t) => { const a = t * 2 * Math.PI; const r = 0.42 + 0.08 * Math.abs(Math.sin(a * 3.5)); return [0.5 + r * Math.cos(a), 0.5 + r * Math.sin(a)]; }, 70, { closed: true, fill: pale })];
    case 'mountain':
      return [poly([[0, 1], [0.36, 0.05], [0.56, 0.55], [0.7, 0.32], [1, 1]], { closed: true, fill: pale }), poly([[0.28, 0.27], [0.36, 0.05], [0.45, 0.27], [0.38, 0.22]], { closed: true, fill: '#ffffff', w: 1.4 })];
    case 'plant':
      return [line(0.5, 0.25, 0.5, 1, { w: 3.5 }), oval(0.26, 0.5, 0.24, 0.1, { fill: '#86efac' }), oval(0.74, 0.62, 0.24, 0.1, { fill: '#86efac' }), oval(0.5, 0.16, 0.3, 0.16, { fill: '#86efac' })];
    case 'house':
      return [rect(0.1, 0.42, 0.9, 1, { r: 0 }), poly([[0, 0.44], [0.5, 0], [1, 0.44]], { closed: true, fill: pale }), rect(0.42, 0.64, 0.6, 1, { r: 0, fill: '#ffffff' })];
    case 'factory':
      return [poly([[0, 1], [0, 0.45], [0.28, 0.62], [0.28, 0.45], [0.56, 0.62], [0.56, 0.45], [0.72, 0.55], [1, 0.55], [1, 1]], { closed: true, fill: pale }), rect(0.76, 0.12, 0.9, 0.55, { r: 0 })];
    case 'atom':
      return [...[0, 1, 2].map((k): DiagramPrim => { const g = (k * Math.PI) / 3; return curve((t) => { const a = t * 2 * Math.PI; const [ex, ey] = [0.5 * Math.cos(a), 0.18 * Math.sin(a)]; return [0.5 + ex * Math.cos(g) - ey * Math.sin(g), 0.5 + ex * Math.sin(g) + ey * Math.cos(g)]; }, 40, { closed: true, w: 1.8 }); }), dot(0.5, 0.5, 7, { c: '#dc2626' }), dot(1, 0.5, 4.5), dot(0.25, 0.07, 4.5), dot(0.25, 0.93, 4.5)];
    case 'molecule':
      return [oval(0.18, 0.72, 0.17, 0.27, { c: INK, fill: '#ffffff' }), oval(0.82, 0.72, 0.17, 0.27, { c: INK, fill: '#ffffff' }), oval(0.5, 0.4, 0.27, 0.4)];
    case 'cell':
      return [oval(0.5, 0.5, 0.5, 0.5), oval(0.56, 0.48, 0.17, 0.22, { c: '#7c3aed', fill: '#ddd6fe' }), oval(0.24, 0.42, 0.09, 0.07, { c: '#ea580c', fill: '#fed7aa', sw: 1.6 }), oval(0.36, 0.76, 0.09, 0.07, { c: '#ea580c', fill: '#fed7aa', sw: 1.6 }), oval(0.82, 0.7, 0.07, 0.06, { c: '#ea580c', fill: '#fed7aa', sw: 1.6 })];
    case 'dna':
      return [curve((t) => [0.5 + 0.5 * Math.sin(t * 9.4), t]), curve((t) => [0.5 - 0.5 * Math.sin(t * 9.4), t], 28, { c: '#0891b2' }), ...[0.08, 0.17, 0.26, 0.42, 0.5, 0.58, 0.75, 0.84, 0.92].map((t) => line(0.5 + 0.5 * Math.sin(t * 9.4), t, 0.5 - 0.5 * Math.sin(t * 9.4), t, { w: 1.5, c: '#94a3b8' }))];
    case 'heart':
      return [curve((t) => { const a = t * 2 * Math.PI; return [0.5 + 0.5 * Math.sin(a) ** 3, 0.44 - (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 30]; }, 40, { closed: true, fill: pale })];
    case 'person':
      return [{ t: 'ellipse', cx, cy: Y(0.13), rx: h * 0.12, ry: h * 0.12, c, fill: pale, sw: 2.5 }, line(0.5, 0.26, 0.5, 0.64), line(0.05, 0.44, 0.95, 0.44), line(0.5, 0.64, 0.12, 1), line(0.5, 0.64, 0.88, 1)];
    case 'crowd':
      return [0.18, 0.5, 0.82].flatMap((f, i): DiagramPrim[] => { const y = i === 1 ? 0.08 : 0.2; return [{ t: 'ellipse', cx: X(f), cy: Y(y + 0.12), rx: h * 0.13, ry: h * 0.13, c, fill: pale, sw: 2.5 }, poly([[f - 0.15, 1], [f - 0.12, y + 0.36], [f + 0.12, y + 0.36], [f + 0.15, 1]], { closed: true, fill: pale })]; });
    case 'book':
      return [poly([[0.5, 0.15], [0.25, 0], [0, 0.08], [0, 0.9], [0.25, 0.84], [0.5, 1]], { closed: true, fill: '#ffffff' }), poly([[0.5, 0.15], [0.75, 0], [1, 0.08], [1, 0.9], [0.75, 0.84], [0.5, 1]], { closed: true, fill: '#ffffff' })];
    case 'coin':
      return [oval(0.5, 0.5, 0.5, 0.5, { fill: '#fef08a' }), word(0.5, 0.52, '€', Math.min(22, h * 0.6))];
    case 'clock':
      return [oval(0.5, 0.5, 0.5, 0.5, { fill: '#ffffff' }), line(0.5, 0.5, 0.5, 0.16), line(0.5, 0.5, 0.74, 0.6)];
    case 'computer':
      return [rect(0, 0, 1, 0.72), line(0.5, 0.72, 0.5, 0.95), line(0.26, 0.98, 0.74, 0.98, { w: 3.5 })];
    case 'check':
      return [poly([[0, 0.55], [0.36, 1], [1, 0]], { w: 5 })];
    case 'cross':
      return [line(0, 0, 1, 1, { w: 5 }), line(1, 0, 0, 1, { w: 5 })];
    case 'bars': {
      const all = (p.expr || '').split(/[;\s]+/).map(Number).filter((n) => Number.isFinite(n) && n >= 0).slice(0, 6);
      const values = all.length ? all : [2, 5, 3];
      const most = Math.max(...values, 1e-9);
      return [line(0, 0, 0, 1, { c: INK }), line(0, 1, 1, 1, { c: INK }), ...values.map((v, i) => rect(0.06 + (i * 0.92) / values.length, 1 - 0.92 * (v / most), 0.06 + ((i + 0.72) * 0.92) / values.length, 1, { r: 1 }))];
    }
    case 'graph':
      return miniGraph(p, L, T, w, h, c);
    default:
      return [];
  }
}

/** A small graph inside a picture: one or two functions, a tangent, an area. */
function miniGraph(p: ScenePart, L: number, T: number, w: number, h: number, c: string): DiagramPrim[] {
  const fs = [p.expr, p.expr2].map((e) => (e ? curveFunction({ expr: e }, {}) : null)).filter((f): f is (x: number) => number => Boolean(f));
  const marks = [p.tangentAt, p.from, p.to].filter((v): v is number => v !== undefined);
  const half = Math.max(3, ...marks.map((v) => Math.abs(v) * 1.4));
  const [x0, x1] = marks.length && Math.min(...marks) >= 0 ? [-half * 0.35, half] : [-half, half];
  const ys = fs.flatMap((f) => Array.from({ length: 41 }, (_, i) => f(x0 + ((x1 - x0) * i) / 40))).filter(Number.isFinite).sort((a, b) => a - b);
  if (!ys.length) return [];
  const pick = (q: number) => ys[Math.min(ys.length - 1, Math.floor(q * ys.length))];
  const around = marks.flatMap((v) => fs.map((f) => f(v))).filter(Number.isFinite);
  let [y0, y1] = [Math.min(0, pick(0.04), ...around), Math.max(0, pick(0.82), ...around)];
  const pad = (y1 - y0) * 0.12 || 1;
  y0 -= pad;
  y1 += pad;
  const sx = (x: number) => L + ((x - x0) / (x1 - x0)) * w;
  const sy = (y: number) => T + h - ((y - y0) / (y1 - y0)) * h;
  const out: DiagramPrim[] = [];
  const f = fs[0];
  if (p.from !== undefined && p.to !== undefined && p.to > p.from) {
    const g = fs[1] ?? (() => 0);
    const pts = (fn: (x: number) => number) => Array.from({ length: 31 }, (_, i): [number, number] => { const x = p.from! + ((p.to! - p.from!) * i) / 30; return [sx(x), Math.max(T, Math.min(T + h, sy(fn(x))))]; });
    out.push({ t: 'poly', pts: [...pts(f), ...pts(g).reverse()].filter(([, y]) => Number.isFinite(y)), closed: true, fill: '#bfdbfe', c: '#93c5fd', w: 1 });
  }
  out.push({ t: 'line', x1: L, y1: sy(0), x2: L + w + 8, y2: sy(0), arrow: 'end', c: INK, w: 2 }, { t: 'line', x1: sx(0), y1: T + h, x2: sx(0), y2: T - 8, arrow: 'end', c: INK, w: 2 });
  const plot = (fn: (x: number) => number, color: string, dash = false) => {
    let run: Array<[number, number]> = [];
    const flush = () => { if (run.length > 1) out.push({ t: 'poly', pts: run, c: color, w: 3, dash }); run = []; };
    for (let i = 0; i <= 120; i++) {
      const x = x0 + ((x1 - x0) * i) / 120;
      const y = fn(x);
      if (Number.isFinite(y) && y >= y0 && y <= y1) run.push([sx(x), sy(y)]);
      else flush();
    }
    flush();
  };
  fs.forEach((fn, i) => plot(fn, i ? '#dc2626' : c));
  if (p.tangentAt !== undefined) {
    const a = p.tangentAt;
    const m = (f(a + 1e-5) - f(a - 1e-5)) / 2e-5;
    if (Number.isFinite(m)) plot((x) => f(a) + m * (x - a), '#dc2626');
    if (Number.isFinite(f(a))) out.push({ t: 'dot', x: sx(a), y: sy(f(a)), r: 5, c: INK });
  }
  return out;
}

type Box = { x1: number; y1: number; x2: number; y2: number };
const meets = (a: Box, b: Box) => a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2;

export function layoutScene(spec: SceneSpec): DiagramPrim[] {
  const out: DiagramPrim[] = [];
  const pw = PANEL_W * U;
  const columns = spec.panels.length === 4 ? 2 : spec.panels.length;
  let top = 0;
  for (let row = 0; row * columns < spec.panels.length; row++) {
    const panels = spec.panels.slice(row * columns, (row + 1) * columns);
    // A picture of one panel has its title above it already.
    const heads = panels.map((p) => (p.title && !(spec.title && spec.panels.length === 1) ? wrap(p.title, 20, pw - 24) : []));
    const headH = Math.max(...heads.map((l) => l.length)) * 26 + (heads.some((l) => l.length) ? 14 : 6);
    const feet = panels.map((p) => (p.caption ? wrap(p.caption, SMALL, pw - 28) : []));
    const footH = Math.max(...feet.map((l) => l.length)) * 23 + (feet.some((l) => l.length) ? 16 : 6);
    const ph = Math.max(...panels.map((p) => p.h ?? PANEL_H)) * U;
    const inside = panels.map((panel, i) => layoutPanel(panel, i * (pw + GAP), top + headH));
    const [dx, dy] = toMiddle(inside.map((prims, i) => within(prims, i * (pw + GAP), top + headH)), pw, ph);
    panels.forEach((panel, i) => {
      const left = i * (pw + GAP);
      out.push({ t: 'rect', x: left, y: top, w: pw, h: headH + ph + footH, r: 14, fill: '#ffffff', c: '#cbd5e1', sw: 2 });
      heads[i].forEach((l, k) => out.push({ t: 'label', x: left + pw / 2, y: top + 24 + k * 26, text: l, size: 20, align: 'center', base: 'middle', c: '#312e81', bold: true }));
      out.push(...inside[i].map((p) => shiftPrim(p, dx, dy)));
      feet[i].forEach((l, k) => out.push({ t: 'label', x: left + pw / 2, y: top + headH + ph + 16 + k * 23, text: l, size: SMALL, align: 'center', base: 'middle', c: '#1e293b' }));
    });
    top += headH + ph + footH + GAP;
  }
  return out;
}

/** What a panel's drawing takes up, from the panel's own corner. */
function within(prims: DiagramPrim[], left: number, top: number): Box {
  const all = prims.map(primBounds);
  return { x1: Math.min(...all.map((b) => b.x1)) - left, y1: Math.min(...all.map((b) => b.y1)) - top, x2: Math.max(...all.map((b) => b.x2)) - left, y2: Math.max(...all.map((b) => b.y2)) - top };
}

/** Parts huddled at one side of an empty panel come to its middle: the panels of a row all by the same step, so «before» and «after» still compare. */
function toMiddle(taken: Box[], pw: number, ph: number): [number, number] {
  const all = { x1: Math.min(...taken.map((b) => b.x1)), y1: Math.min(...taken.map((b) => b.y1)), x2: Math.max(...taken.map((b) => b.x2)), y2: Math.max(...taken.map((b) => b.y2)) };
  const step = (a: number, b: number, size: number) => { const d = (size - a - b) / 2; return Number.isFinite(d) && Math.abs(d) > 12 ? d : 0; };
  return [step(all.x1, all.x2, pw), step(all.y1, all.y2, ph)];
}

/** What other parts stand in: drawn first, so that its water does not run across the words on a body. */
const HOLDS: SceneKind[] = ['beaker', 'liquid', 'gas', 'solid', 'piston'];

const LINE = 21;
/** Width and height of a part, in pixels. */
const sizeOf = (p: ScenePart): [number, number] => {
  const [dw, dh] = SIZE[p.kind] ?? [14, 14];
  return [Math.min(PANEL_W * U - 8, (p.w ?? (p.h ? (p.h * dw) / dh : dw)) * U), Math.min(PANEL_H * U - 4, (p.h ?? (p.w ? (p.w * dh) / dw : dh)) * U)];
};
const holdsWords = (p: ScenePart) => (p.kind === 'box' || p.kind === 'circle') && !!p.text;

/** A box that is a little small for its words grows where there is room, or has them a little smaller: words under a box read as if it were empty. */
function fitWords(p: ScenePart, all: ScenePart[]): { w: number; h: number; size: number } {
  const [w, h] = sizeOf(p);
  const fits = (bw: number, bh: number, size: number) => { const l = wrap(p.text!, size, bw - 10); return Math.max(...l.map((s) => labelWidth(s, size))) <= bw - 8 && l.length * LINE <= bh; };
  const others = all.filter((q) => q !== p && q.x2 === undefined && q.kind !== 'text').map((q) => { const [a, b] = sizeOf(q); return { x1: q.x * U - a / 2, y1: q.y * U - b / 2, x2: q.x * U + a / 2, y2: q.y * U + b / 2 }; });
  const box = (bw: number, bh: number): Box => ({ x1: p.x * U - bw / 2, y1: p.y * U - bh / 2, x2: p.x * U + bw / 2, y2: p.y * U + bh / 2 });
  for (const size of [SMALL, SMALL - 2]) {
    if (fits(w, h, size)) return { w, h, size };
    const longest = Math.max(...wrap(p.text!, size, 1).map((s) => labelWidth(s, size)));
    for (const bw of [Math.max(w, longest + 12), Math.max(w, labelWidth(p.text!, size) + 12)]) {
      const bh = Math.max(h, wrap(p.text!, size, bw - 10).length * LINE + 6);
      if (bw > w * 1.6 || bh > h * 1.6 || !fits(bw, bh, size)) continue;
      if (others.every((o) => meets(box(w, h), o) || !meets(box(bw, bh), o))) return { w: bw, h: bh, size };
    }
  }
  return { w, h, size: SMALL };
}

/** An arrow that begins or ends inside a box with words does so at its edge: it does not run through them. */
function atEdges(p: ScenePart, boxes: Box[]): ScenePart {
  if (p.kind !== 'arrow' || p.bendX !== undefined) return p;
  let [x, y, x2, y2] = [p.x * U, p.y * U, p.x2! * U, p.y2! * U];
  const holds = (b: Box, a: number, c: number) => a > b.x1 + 1 && a < b.x2 - 1 && c > b.y1 + 1 && c < b.y2 - 1;
  for (const b of boxes) {
    const [from, to] = [holds(b, x, y), holds(b, x2, y2)];
    if (from === to) continue;
    const [ix, iy, ox, oy] = from ? [x, y, x2, y2] : [x2, y2, x, y];
    const t = Math.min(ox > ix ? (b.x2 - ix) / (ox - ix) : ox < ix ? (b.x1 - ix) / (ox - ix) : 1, oy > iy ? (b.y2 - iy) / (oy - iy) : oy < iy ? (b.y1 - iy) / (oy - iy) : 1);
    const edge = [ix + (ox - ix) * t, iy + (oy - iy) * t];
    if (Math.hypot(ox - edge[0], oy - edge[1]) < 22) continue;
    if (from) [x, y] = edge; else [x2, y2] = edge;
  }
  return { ...p, x: x / U, y: y / U, x2: x2 / U, y2: y2 / U };
}

function layoutPanel(panel: ScenePanel, left: number, top: number): DiagramPrim[] {
  const [pw, ph] = [PANEL_W * U, (panel.h ?? PANEL_H) * U];
  const fit = new Map(panel.parts.filter(holdsWords).map((p) => [p, fitWords(p, panel.parts)]));
  const worded = [...fit].map(([p, f]): Box => ({ x1: p.x * U - f.w / 2, y1: p.y * U - f.h / 2, x2: p.x * U + f.w / 2, y2: p.y * U + f.h / 2 }));
  const shapes: DiagramPrim[] = [];
  const arrows: DiagramPrim[] = [];
  /** Words, with the places they may go: the first one free of other words is taken. */
  const words: Array<{ lines: string[]; size: number; c: string; bold: boolean; /** What they name. */ home: [number, number]; spots: Array<[number, number]>; /** The same words in narrower lines, for where these have no free place. */ narrower?: Array<{ lines: string[]; size: number; spots: Array<[number, number]> }> }> = [];
  const pictures: Box[] = [];
  /** Boxes and circles may hold words; words across their edge cannot be read. */
  const frames: Box[] = [];
  const strokes: Array<[number, number]> = [];
  for (const part of [...panel.parts.filter((q) => HOLDS.includes(q.kind)), ...panel.parts.filter((q) => !HOLDS.includes(q.kind))]) {
    const p = atEdges(part, worded);
    const c = p.color ? COLORS[p.color] : COLOR_OF[p.kind] ?? INK;
    const [x, y] = [left + p.x * U, top + p.y * U];
    if (p.kind === 'arrow' || p.kind === 'line' || p.kind === 'wave') {
      const [x2, y2] = [left + p.x2! * U, top + p.y2! * U];
      const len = Math.hypot(x2 - x, y2 - y);
      const [nx, ny] = [-(y2 - y) / len, (x2 - x) / len];
      const bent = p.bendX !== undefined && p.bendY !== undefined ? { x: left + p.bendX * U, y: top + p.bendY * U } : null;
      const path = (t: number): [number, number] => {
        if (!bent) return [x + (x2 - x) * t, y + (y2 - y) * t];
        const [kx, ky] = [2 * bent.x - (x + x2) / 2, 2 * bent.y - (y + y2) / 2];
        const at = (a: number, k: number, b: number) => (1 - t) ** 2 * a + 2 * t * (1 - t) * k + t * t * b;
        return [Math.max(left + 3, Math.min(left + pw - 3, at(x, kx, x2))), Math.max(top, Math.min(top + ph, at(y, ky, y2)))];
      };
      for (let i = 0; i <= 48; i++) strokes.push(path(i / 48));
      if (p.kind === 'wave') {
        const n = Math.max(2, Math.round(len / 26));
        arrows.push({ t: 'poly', pts: Array.from({ length: n * 8 + 1 }, (_, i): [number, number] => { const t = i / (n * 8); const s = Math.sin(t * n * 2 * Math.PI) * 7 * (t > 0.94 ? 0 : 1); return [x + (x2 - x) * t + nx * s, y + (y2 - y) * t + ny * s]; }), c, w: 2.5, arrow: 'end' });
      } else if (bent) arrows.push({ t: 'poly', pts: Array.from({ length: 33 }, (_, i) => path(i / 32)), c, w: p.kind === 'arrow' ? 3.5 : 2.5, dash: p.dashed, arrow: p.kind === 'arrow' ? 'end' : undefined });
      else arrows.push({ t: 'line', x1: x, y1: y, x2, y2, arrow: p.kind === 'arrow' ? 'end' : undefined, dash: p.dashed, c, w: p.kind === 'arrow' ? 3.5 : 2.5 });
      if (p.text) {
        const [mx, my] = path(0.5);
        // Above the arrow, or on the outer side of a bend.
        const out = bent ? (bent.x - (x + x2) / 2) * nx + (bent.y - (y + y2) / 2) * ny : 0;
        const side = Math.abs(out) > 1 ? Math.sign(out) : ny > 0 || (ny === 0 && nx < 0) ? -1 : 1;
        const beside = (size: number, room: number) => {
          const lines = wrap(p.text!, size, room);
          const [ww, hh] = [Math.max(...lines.map((l) => labelWidth(l, size))) / 2, (lines.length * 21) / 2];
          const off = 9 + Math.abs(nx) * ww + Math.abs(ny) * hh;
          const spots: Array<[number, number]> = [[mx + nx * off * side, my + ny * off * side], [mx - nx * off * side, my - ny * off * side], [x2 + ((x2 - x) / len) * (ww + 10), y2 + ((y2 - y) / len) * (hh + 10)]];
          return { lines, size, spots };
        };
        words.push({ ...beside(SMALL, 150), c, bold: true, home: [mx, my], narrower: [beside(SMALL, 104), beside(SMALL - 2, 130), beside(SMALL - 2, 92), beside(SMALL - 3, 84)] });
      }
      continue;
    }
    if (p.kind === 'text') {
      const lines = wrap(p.text!, SMALL + 1, (p.w ? p.w * U : 200));
      words.push({ lines, size: SMALL + 1, c, bold: true, home: [x, y], spots: [[x, y]] });
      continue;
    }
    const { w, h, size } = fit.get(part) ?? { w: sizeOf(p)[0], h: sizeOf(p)[1], size: SMALL };
    const cx = Math.max(left + w / 2 + 4, Math.min(left + pw - w / 2 - 4, x));
    const cy = Math.max(top + h / 2, Math.min(top + ph - h / 2, y));
    shapes.push(...draw(p, cx, cy, w, h));
    (p.kind === 'box' || p.kind === 'circle' ? frames : pictures).push({ x1: cx - w / 2, y1: cy - h / 2, x2: cx + w / 2, y2: cy + h / 2 });
    if (!p.text || (p.kind === 'charge' && /^[+\-−–]$/.test(p.text))) continue;
    const room = p.kind === 'box' || p.kind === 'circle' ? w - 10 : Math.max(w + 40, 110);
    const lines = wrap(p.text, size, room);
    const hh = (lines.length * 21) / 2;
    const ww = Math.max(...lines.map((l) => labelWidth(l, size))) / 2;
    const under: [number, number] = [cx, cy + h / 2 + hh + 5];
    const over: [number, number] = [cx, cy - h / 2 - hh - 5];
    const fitsInside = (p.kind === 'box' || p.kind === 'circle') && hh * 2 <= h && ww * 2 <= w;
    words.push({ lines, size, c: p.color || fitsInside ? c : INK, bold: true, home: [cx, cy], spots: [...(fitsInside ? [[cx, cy] as [number, number]] : []), under, over, [cx + w / 2 + ww + 6, cy], [cx - w / 2 - ww - 6, cy]] });
  }
  const taken: Box[] = [...shapes, ...arrows].filter((q) => q.t === 'label').map(primBounds), before = taken.length;
  let placed: DiagramPrim[] = [];
  /** Words that found no free place, in the order they were tried. */
  let bad: Array<(typeof words)[number]> = [], cost = 0;
  const place = (w: (typeof words)[number], last: boolean): boolean => {
    const ww = Math.max(...w.lines.map((l) => labelWidth(l, w.size))) / 2 + 2;
    const hh = (w.lines.length * 21) / 2;
    const keep = ([x, y]: [number, number]): [number, number] => [Math.max(left + ww + 4, Math.min(left + pw - ww - 4, x)), Math.max(top + hh, Math.min(top + ph - hh, y))];
    const box = ([x, y]: [number, number]): Box => ({ x1: x - ww, y1: y - hh, x2: x + ww, y2: y + hh });
    const spots = w.spots.map(keep);
    const aside = [0, 14, -14, 28, -28].flatMap((dx) => [0, 12, -12, 24, -24].flatMap((dy) => spots.map(([x, y]): [number, number] => keep([x + dx, y + dy]))));
    const nudged = [...aside, ...[46, -46, 70, -70, 95, -95].flatMap((d) => spots.map(([x, y]): [number, number] => keep([x, y + d])))];
    const clear = (s: [number, number]) => !taken.some((o) => meets(box(s), o));
    const hides = (s: [number, number]) => pictures.some((o) => meets(box(s), { x1: o.x1 + 3, y1: o.y1 + 3, x2: o.x2 - 3, y2: o.y2 - 3 }));
    // Words of something outside a box stay out of it; words of something inside stay clear of its edge.
    const from = w.home;
    const across = (s: [number, number]) => frames.some((o) => { const b = box(s); const within = from[0] > o.x1 && from[0] < o.x2 && from[1] > o.y1 && from[1] < o.y2; return meets(b, o) && !(within && b.x1 > o.x1 && b.x2 < o.x2 && b.y1 > o.y1 && b.y2 < o.y2); });
    const struck = (s: [number, number]) => { const b = box(s); return strokes.some(([x, y]) => x > b.x1 && x < b.x2 && y > b.y1 && y < b.y2); };
    // The nearest free place first: a word that wanders off is read with the next arrow.
    const away = (s: [number, number]) => Math.hypot(Math.max(0, Math.abs(s[0] - from[0]) - ww), Math.max(0, Math.abs(s[1] - from[1]) - hh));
    const all = [...spots, ...nudged.sort((a, b) => away(a) - away(b))];
    const inside = w.spots.length > 4 || w.spots.length === 1;
    // A word put on a line by its own coordinates moves off it, a little.
    const found = (inside && clear(spots[0]) && !(w.spots.length === 1 && struck(spots[0])) ? spots[0] : undefined) ?? all.find((s) => clear(s) && !hides(s) && !across(s) && !struck(s));
    // Narrower lines beside the arrow before words that lie on it or wander off.
    if (!last && (!found || away(found) > 16)) return false;
    const at = found ?? all.find((s) => clear(s) && !hides(s) && !across(s)) ?? all.find((s) => clear(s) && !hides(s)) ?? all.find(clear) ?? spots[0], [x, y] = at;
    if (!found) cost += clear(at) ? (hides(at) || across(at) ? 2 : 1) : 5;
    taken.push(box([x, y]));
    w.lines.forEach((l, k) => placed.push({ t: 'label', x, y: y - hh + 10.5 + k * 21, text: l, size: w.size, align: 'center', base: 'middle', c: w.c, bold: w.bold }));
    return true;
  };
  const attempt = (order: typeof words) => {
    taken.length = before; placed = []; bad = []; cost = 0;
    for (const w of order) {
      const so = cost;
      if (![w, ...(w.narrower ?? []).map((n) => ({ ...w, ...n }))].some((v) => place(v, !w.narrower))) place(w, true);
      if (cost > so) bad.push(w);
    }
    return { placed, cost, bad };
  };
  // Where the first come leave no place for the rest, those without one go first.
  let best = attempt(words), order = words;
  for (let i = 0, last = best; i < 6 && best.cost && last.bad.length; i++) {
    const first = last.bad;
    order = [...first, ...order.filter((w) => !first.includes(w))];
    last = attempt(order);
    if (last.cost < best.cost) best = last;
  }
  return [...shapes, ...arrows, ...best.placed];
}
