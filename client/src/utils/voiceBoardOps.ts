import { BOARD_HEIGHT, BOARD_WIDTH } from '@shared/types';
import type { BoardElement, Point, ShapeElement, ShapeType, TextElement, VoiceAction } from '@shared/types';
import { readingOrder } from '@shared/readingOrder';
import { VOICE_COLOR_HEX } from '@shared/voiceTools';
import { seenLength } from '@shared/diagram/bounds';
import { brokenAt } from '@shared/textLines';
import { tidyProgram } from '@shared/lab/program';
import { PANEL_RIGHT, UNDER_PANEL } from './boardComposer';
import { paragraphs, writtenSize } from './voiceBoard';

/**
 * Board edits Lumina makes by voice: where "top right" is, and how to move, recolour, resize or
 * reword an item. Pure functions, so they are easy to test and to undo (the old item is kept).
 */

export type Box = { x: number; y: number; w: number; h: number };

const MARGIN = 48;

/** The ink a spoken colour becomes, or undefined for an unknown name. */
export function voiceColor(name: string | undefined): string | undefined {
  return name && name in VOICE_COLOR_HEX ? VOICE_COLOR_HEX[name as keyof typeof VOICE_COLOR_HEX] : undefined;
}

/** Top-left corner that puts a w×h box in the named part of the slide. */
export function regionPoint(position: NonNullable<VoiceAction['position']>, w: number, h: number): Point {
  const [row, col] = position === 'center' ? ['', ''] : position.includes('-') ? position.split('-') : ['top', 'bottom'].includes(position) ? [position, ''] : ['', position];
  const x = col === 'left' ? MARGIN : col === 'right' ? BOARD_WIDTH - w - MARGIN : (BOARD_WIDTH - w) / 2;
  const y = row === 'top' ? MARGIN : row === 'bottom' ? BOARD_HEIGHT - h - MARGIN : (BOARD_HEIGHT - h) / 2;
  return { x: Math.max(8, Math.round(x)), y: Math.max(8, Math.round(y)) };
}

/** Moves any item by dx, dy. */
export function translateElement<T extends BoardElement>(el: T, dx: number, dy: number): T {
  const r = (n: number) => Math.round(n);
  switch (el.kind) {
    case 'stroke':
      return { ...el, points: el.points.map((p) => ({ x: r(p.x + dx), y: r(p.y + dy) })) };
    case 'shape':
      return { ...el, x1: r(el.x1 + dx), y1: r(el.y1 + dy), x2: r(el.x2 + dx), y2: r(el.y2 + dy) };
    default:
      return { ...el, x: r((el as { x: number }).x + dx), y: r((el as { y: number }).y + dy) } as T;
  }
}

/** Moves an item so its box lands in the named part of the slide. */
export function moveToRegion<T extends BoardElement>(el: T, box: Box, position: NonNullable<VoiceAction['position']>): T {
  const at = regionPoint(position, box.w, box.h);
  return translateElement(el, at.x - box.x, at.y - box.y);
}

/** A little that way: two squares, or as much as there is room for. Null: none. */
export function nudged(box: Box, way: NonNullable<VoiceAction['nudge']>, others: Box[]): Point | null {
  const [dx, dy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[way];
  const over = (b: Box, o: Box) => b.x < o.x + o.w && b.x + b.w > o.x && b.y < o.y + o.h && b.y + b.h > o.y;
  for (const step of [80, 60, 40, 20]) {
    const next = { ...box, x: box.x + dx * step, y: box.y + dy * step };
    if (next.x < 8 || next.y < 8 || next.x + next.w > BOARD_WIDTH - 8 || next.y + next.h > BOARD_HEIGHT - 8) continue;
    if (!others.some((o) => over(next, o) && !over(box, o))) return { x: next.x, y: next.y };
  }
  return null;
}

/** Where the live panel begins, at the left of the slide. */
const LOWEST = () => UNDER_PANEL.y - 4;

const SIZE_FACTOR: Record<NonNullable<VoiceAction['size']>, number> = {
  bigger: 1.35,
  smaller: 1 / 1.35,
  large: 1.6,
  small: 0.7,
  normal: 1,
};

/**
 * Recolours and/or resizes an item, keeping its centre where it was. "large"/"small"/"normal" are
 * relative to the usual size (32 px text), "bigger"/"smaller" to the current one.
 */
export function restyleElement<T extends BoardElement>(el: T, box: Box, opts: { color?: string; size?: VoiceAction['size'] }): T {
  let next: BoardElement = { ...el };
  if (opts.color && 'color' in next) (next as { color: string }).color = opts.color;
  if (!opts.size) return next as T;
  const relative = opts.size === 'bigger' || opts.size === 'smaller';
  if (next.kind === 'text' || next.kind === 'math') {
    const base = relative ? next.fontSize : next.kind === 'math' ? 36 : 32;
    next = { ...next, fontSize: Math.max(12, Math.min(140, Math.round(base * SIZE_FACTOR[opts.size]))) };
    return next as T;
  }
  const f = relative ? SIZE_FACTOR[opts.size] : SIZE_FACTOR[opts.size];
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  const scaleAround = (x: number, y: number): Point => ({ x: Math.round(cx + (x - cx) * f), y: Math.round(cy + (y - cy) * f) });
  if (next.kind === 'shape') {
    const a = scaleAround(next.x1, next.y1);
    const b = scaleAround(next.x2, next.y2);
    next = { ...next, x1: a.x, y1: a.y, x2: b.x, y2: b.y };
  } else if (next.kind === 'image' || next.kind === 'diagram') {
    // Never larger than the slide, nor with its last lines behind the live panel at the bottom left.
    const most = Math.max(1, Math.min((BOARD_WIDTH - 60) / next.width, (LOWEST() - 24) / next.height));
    const w = Math.round(next.width * Math.min(f, most));
    const h = Math.round(next.height * Math.min(f, most));
    const x = Math.round(Math.max(24, Math.min(BOARD_WIDTH - 24 - w, cx - w / 2)));
    const lowest = x < PANEL_RIGHT ? (f > 1 ? LOWEST() : Math.max(LOWEST(), box.y + box.h)) : BOARD_HEIGHT - 24;
    next = { ...next, width: w, height: h, x, y: Math.round(Math.max(24, Math.min(lowest - h, cy - h / 2))) };
  } else if (next.kind === 'stroke') {
    next = { ...next, points: next.points.map((p) => scaleAround(p.x, p.y)), width: Math.max(1, next.width * f) };
  }
  return next as T;
}

/** New words for a text or sticky note (other items keep theirs), in lines about as long as the old ones and never past the edge of the board. Returns null when it can't. */
export function retextElement<T extends BoardElement>(el: T, text: string, wide?: number): T | null {
  if (el.kind !== 'text') return null;
  // A program keeps its lines, however long.
  if (el.code) return { ...el, text: tidyProgram(text, el.code) } as T;
  // A list told in one breath: each point on a line of its own, as it was.
  if (!text.includes('\n')) text = text.replace(/\s+(?=[•▪‣]\s)/g, '\n').split('\n').flatMap(paragraphs).join('\n') || text;
  const longest = (t: string) => Math.max(...t.split('\n').map(seenLength)), was = longest(el.text), now = longest(text);
  if (el.boxColor) return { ...el, text: now > Math.max(25, was) ? text.split('\n').flatMap((l) => brokenAt(l, Math.max(25, was))).join('\n') : text } as T;
  const long = Math.min(wide ?? Math.max(46, was + 4), Math.max(24, Math.floor((BOARD_WIDTH - 24 - el.x) / (el.fontSize * 0.56))));
  return { ...el, text: now > long ? writtenSize(text, undefined, long).lines.join('\n') : text } as T;
}

const SHAPE_SIZE: Record<'small' | 'normal' | 'large', number> = { small: 130, normal: 210, large: 340 };

/** A plain shape for "draw a red circle top right". Lines and arrows are wide and flat. */
/** Several things asked for at once («τρία αυτοκόλλητα που λένε …»): side by side in the order said, in more rows when one is too long. Null: no room for them together. */
export function inARow(sizes: Array<{ w: number; h: number }>, spot: (w: number, h: number) => Point | null, gap = 24): Point[] | null {
  for (let rows = 1; rows <= Math.min(3, sizes.length); rows++) {
    const each = Math.ceil(sizes.length / rows), lines = Array.from({ length: Math.ceil(sizes.length / each) }, (_, i) => sizes.slice(i * each, (i + 1) * each));
    const long = lines.map((l) => l.reduce((n, s) => n + s.w + gap, -gap)), tall = lines.map((l) => Math.max(...l.map((s) => s.h)));
    const w = Math.max(...long), at = spot(w, tall.reduce((n, h) => n + h + gap, -gap));
    if (!at) continue;
    let y = at.y;
    return lines.flatMap((l, i) => {
      let x = at.x + (w - long[i]) / 2;
      const line = l.map((s) => { const p = { x: Math.round(x), y: Math.round(y + (tall[i] - s.h) / 2) }; x += s.w + gap; return p; });
      y += tall[i] + gap;
      return line;
    });
  }
  return null;
}

export function voiceShape(opts: {
  shape: ShapeType;
  color: string;
  size?: VoiceAction['size'];
  /** Which way a line or arrow goes. */
  towards?: VoiceAction['towards'];
  /** A square, not a rectangle. */
  equal?: boolean;
  at: (w: number, h: number) => Point;
}): ShapeElement {
  const s = SHAPE_SIZE[opts.size === 'small' || opts.size === 'large' ? opts.size : 'normal'];
  const flat = opts.shape === 'line' || opts.shape === 'arrow' || opts.shape === 'double_arrow';
  const w = flat ? Math.round(s * 1.5) : (opts.shape === 'rect' && !opts.equal) || opts.shape === 'axes' ? Math.round(s * 1.3) : s;
  const h = flat ? 0 : s;
  const p = opts.at(w, Math.max(h, 24));
  const y = flat ? p.y + 12 : p.y;
  const upright = flat && (opts.towards === 'up' || opts.towards === 'down');
  if (upright) {
    const at = opts.at(24, w), [from, to] = opts.towards === 'up' ? [at.y + w, at.y] : [at.y, at.y + w];
    return { id: `vsh-${Math.random().toString(36).slice(2, 9)}`, kind: 'shape', shapeType: opts.shape, x1: at.x + 12, y1: from, x2: at.x + 12, y2: to, color: opts.color, width: 4, createdAt: Date.now() };
  }
  const back = flat && opts.towards === 'left';
  return {
    id: `vsh-${Math.random().toString(36).slice(2, 9)}`,
    kind: 'shape',
    shapeType: opts.shape,
    x1: back ? p.x + w : p.x,
    y1: opts.shape === 'axes' ? y + h : y,
    x2: back ? p.x : p.x + w,
    y2: opts.shape === 'axes' ? y : y + h,
    color: opts.color,
    width: 4,
    createdAt: Date.now(),
  };
}

/** Lines that divide the slide into equal parts, and the parts themselves. What stands at the top, across a line, stays above it. */
export function splitParts(how: string | undefined, count: number, headings: string[], taken: Array<{ x: number; y: number; w: number; h: number }>, color: string): { lines: ShapeElement[]; titles: TextElement[] } {
  const [n, M] = [how === 'grid' ? 4 : Math.min(4, Math.max(2, count)), 36], [cols, rows] = how === 'grid' ? [2, 2] : how === 'rows' ? [1, n] : [n, 1];
  const cut = Array.from({ length: cols - 1 }, (_, i) => (BOARD_WIDTH * (i + 1)) / cols);
  // A slide title over the whole width is not cut in two.
  const title = taken.filter((b) => b.y < 90 && b.h < 130 && (headings.length || cut.some((x) => b.x < x && b.x + b.w > x)));
  const top = Math.min(200, Math.max(M, ...title.map((b) => b.y + b.h + 16))), bottom = BOARD_HEIGHT - M, high = (bottom - top) / rows;
  const stamp = () => Math.random().toString(36).slice(2, 9);
  const line = (x1: number, y1: number, x2: number, y2: number): ShapeElement => ({ id: `vsh-${stamp()}`, kind: 'shape', shapeType: 'line', x1: Math.round(x1), y1: Math.round(y1), x2: Math.round(x2), y2: Math.round(y2), color, width: 3, createdAt: Date.now() });
  const lines = [...cut.map((x) => line(x, top, x, bottom)), ...Array.from({ length: rows - 1 }, (_, i) => line(M, top + high * (i + 1), BOARD_WIDTH - M, top + high * (i + 1)))];
  const titles = headings.slice(0, n).map((text, i): TextElement => {
    const [c, r, wide] = [i % cols, Math.floor(i / cols), BOARD_WIDTH / cols], size = Math.min(32, Math.floor((wide - 60) / (text.length * 0.58)));
    return { id: `vtx-${stamp()}`, kind: 'text', x: Math.round(wide * c + (wide - text.length * size * 0.56) / 2), y: Math.round(top + high * r + (r ? 14 : 4)), text, color, fontSize: size, fontWeight: 'bold', createdAt: Date.now() };
  });
  return { lines, titles };
}

/** The part of a divided slide that a place names («αριστερά», "top right"): its box, inside its lines. Null: no line divides it that way. */
export function partAt(elements: BoardElement[], position: NonNullable<VoiceAction['position']>): Box | null {
  const lines = elements.filter((el): el is ShapeElement => el.kind === 'shape' && el.shapeType === 'line' && !el.cover);
  const xs = lines.filter((l) => Math.abs(l.x1 - l.x2) < 6 && Math.abs(l.y1 - l.y2) > 500).map((l) => l.x1).sort((a, b) => a - b);
  const ys = lines.filter((l) => Math.abs(l.y1 - l.y2) < 6 && Math.abs(l.x1 - l.x2) > 1000).map((l) => l.y1).sort((a, b) => a - b);
  const [across, down] = [/left/.test(position) ? 0 : /right/.test(position) ? 2 : 1, /top/.test(position) ? 0 : /bottom/.test(position) ? 2 : 1];
  if (!(xs.length && across !== 1) && !(ys.length && down !== 1) && !(position === 'center' && (xs.length === 2 || ys.length === 2))) return null;
  const cut = (at: number[], which: number, end: number): [number, number] => {
    const all = [0, ...at, end], i = which === 0 ? 0 : which === 2 ? all.length - 2 : at.length === 2 ? 1 : -1;
    // A side alone, in four parts: the upper one.
    return i >= 0 ? [all[i], all[i + 1]] : at.length ? [0, all[1]] : [0, end];
  };
  const [x1, x2] = cut(xs, across, BOARD_WIDTH), [y1, y2] = cut(ys, down, BOARD_HEIGHT);
  return { x: x1 + 32, y: y1 + 28, w: x2 - x1 - 56, h: y2 - y1 - 48 };
}

/** Where the next line goes in that part: under what is in it already. Null when it has no room left. */
export function spotInPart(part: Box, taken: Box[], w: number, h: number): Point | null {
  const inside = taken.filter((b) => b.h < BOARD_HEIGHT * 0.7 && b.w < BOARD_WIDTH * 0.95 && b.x < part.x + part.w && b.x + b.w > part.x && b.y < part.y + part.h && b.y + b.h > part.y);
  // The left foot of the slide is under the lesson panel.
  const end = part.x < PANEL_RIGHT ? Math.min(part.y + part.h, UNDER_PANEL.y - 10) : part.y + part.h, y = Math.max(part.y, ...inside.map((b) => b.y + b.h + 18));
  return w <= part.w && y + h <= end ? { x: Math.round(part.x), y: Math.round(y) } : null;
}

// ---------- Phase 13 board tools ----------

const MARKER: Record<string, string> = {
  red: '#fca5a5',
  blue: '#93c5fd',
  green: '#86efac',
  orange: '#fdba74',
  purple: '#c4b5fd',
  black: '#fde047',
  gray: '#cbd5e1',
  brown: '#fcd34d',
  white: '#fde047',
};

/** Up to here an item is one line, to be gone over with one stroke. */
export const lineHeight = (oneFormula: boolean): number => (oneFormula ? 150 : 90);

/**
 * A highlight for an item: a marker stroke through a line of text or a formula, or a frame around
 * anything taller (a diagram, a paragraph). One formula is one line, also with fractions or a name over it.
 */
export function highlightFor(box: Box, colorName: string | undefined, id: string, oneFormula = false, now = Date.now()): BoardElement {
  const marker = (colorName && MARKER[colorName]) || '#fde047';
  if (box.h <= lineHeight(oneFormula)) {
    const y = Math.round(box.y + box.h / 2);
    const width = Math.round(Math.min(oneFormula ? 120 : 80, box.h + 10));
    // The marker's ends are round and reach half its width further: drawn shorter, it covers the line and no more.
    const inset = Math.min(width / 2, box.w / 2 + 7) - 8;
    return {
      id,
      kind: 'stroke',
      tool: 'highlighter',
      points: [
        { x: Math.round(box.x + inset), y },
        { x: Math.round(box.x + box.w - inset), y },
      ],
      color: marker,
      width,
      opacity: 0.4,
      createdAt: now,
    };
  }
  const pad = 14;
  return {
    id,
    kind: 'shape',
    shapeType: 'rect',
    x1: Math.round(box.x - pad),
    y1: Math.round(box.y - pad),
    x2: Math.round(box.x + box.w + pad),
    y2: Math.round(box.y + box.h + pad),
    color: (colorName && VOICE_COLOR_HEX[colorName as keyof typeof VOICE_COLOR_HEX]) || '#eab308',
    width: 5,
    createdAt: now,
  };
}

/** Where the line from a box's centre towards a point leaves the box, plus a small gap. */
function edgePoint(box: Box, toward: Point, gap = 10): Point {
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  const dx = toward.x - cx;
  const dy = toward.y - cy;
  if (!dx && !dy) return { x: cx, y: cy };
  const tx = dx ? (box.w / 2 + gap) / Math.abs(dx) : Infinity;
  const ty = dy ? (box.h / 2 + gap) / Math.abs(dy) : Infinity;
  const t = Math.min(tx, ty, 1);
  return { x: Math.round(cx + dx * t), y: Math.round(cy + dy * t) };
}

/** An arrow from one item to another, starting and ending at their edges. */
export function connectArrow(from: Box, to: Box, color: string, id: string, now = Date.now()): ShapeElement {
  const fc = { x: from.x + from.w / 2, y: from.y + from.h / 2 };
  const tc = { x: to.x + to.w / 2, y: to.y + to.h / 2 };
  const a = edgePoint(from, tc);
  const b = edgePoint(to, fc);
  return { id, kind: 'shape', shapeType: 'arrow', x1: a.x, y1: a.y, x2: b.x, y2: b.y, color, width: 4, createdAt: now };
}

/**
 * Tidies a slide: items in reading order, stacked in columns from the top left with even gaps.
 * Handwriting stays where it is. Returns only the items that moved.
 */
/** `taken`: cards that lie on the slide and stay where they are. Null: beside them it does not fit. */
export function tidyLayout(items: Array<{ el: BoardElement; box: Box }>): BoardElement[];
export function tidyLayout(items: Array<{ el: BoardElement; box: Box }>, taken: Box[]): BoardElement[] | null;
export function tidyLayout(items: Array<{ el: BoardElement; box: Box }>, taken: Box[] = []): BoardElement[] | null {
  const sorted = readingOrder(items.filter((x) => x.el.kind !== 'stroke'));
  const gap = 28;
  let x = MARGIN;
  let y = MARGIN;
  let colWidth = 0;
  const moved: BoardElement[] = [];
  for (const { el, box } of sorted) {
    if (y > MARGIN && y + box.h > BOARD_HEIGHT - MARGIN) {
      x += colWidth + 64;
      y = MARGIN;
      colWidth = 0;
    }
    for (let tries = 0; taken.length && tries < 40; tries++) {
      const over = taken.find((c) => x < c.x + c.w + 16 && x + box.w + 16 > c.x && y < c.y + c.h + 16 && y + box.h + 16 > c.y);
      if (!over) break;
      y = over.y + over.h + gap;
      if (y + box.h > BOARD_HEIGHT - MARGIN) [x, y, colWidth] = [colWidth ? x + colWidth + 64 : over.x + over.w + gap, MARGIN, 0];
    }
    if (taken.length && x + box.w > BOARD_WIDTH) return null;
    const dx = Math.round(x - box.x);
    const dy = Math.round(y - box.y);
    if (dx || dy) moved.push(translateElement(el, dx, dy));
    y += box.h + gap;
    colWidth = Math.max(colWidth, box.w);
  }
  return moved;
}

/** A memory note's kind, from its words. */
export function memoryKindFor(text: string): 'preference' | 'misconception' | 'curriculum' {
  const t = text.toLowerCase();
  if (/δυσκολ|λάθ|λαθ|μπερδ|δεν καταλαβ|σύγχυσ|συγχυσ|struggl|mistak|confus|wrong|hard for/.test(t)) return 'misconception';
  if (/προτιμ|θέλω|θελω|πάντα|παντα|ποτέ|ποτε|prefer|always|never|i like|i want/.test(t)) return 'preference';
  return 'curriculum';
}
