import { BOARD_HEIGHT, BOARD_WIDTH } from '@shared/types';
import type { BoardElement, Point, ShapeElement, ShapeType, VoiceAction } from '@shared/types';
import { readingOrder } from '@shared/readingOrder';
import { VOICE_COLOR_HEX } from '@shared/voiceTools';
import { PANEL_RIGHT } from './boardComposer';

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

/** Where the live panel begins, at the left of the slide. */
const LOWEST = 776;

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
    const most = Math.max(1, Math.min((BOARD_WIDTH - 60) / next.width, (LOWEST - 24) / next.height));
    const w = Math.round(next.width * Math.min(f, most));
    const h = Math.round(next.height * Math.min(f, most));
    const x = Math.round(Math.max(24, Math.min(BOARD_WIDTH - 24 - w, cx - w / 2)));
    const lowest = x < PANEL_RIGHT ? (f > 1 ? LOWEST : Math.max(LOWEST, box.y + box.h)) : BOARD_HEIGHT - 24;
    next = { ...next, width: w, height: h, x, y: Math.round(Math.max(24, Math.min(lowest - h, cy - h / 2))) };
  } else if (next.kind === 'stroke') {
    next = { ...next, points: next.points.map((p) => scaleAround(p.x, p.y)), width: Math.max(1, next.width * f) };
  }
  return next as T;
}

/** New words for a text or sticky note (other items keep theirs). Returns null when it can't. */
export function retextElement<T extends BoardElement>(el: T, text: string): T | null {
  if (el.kind !== 'text') return null;
  return { ...el, text } as T;
}

const SHAPE_SIZE: Record<'small' | 'normal' | 'large', number> = { small: 130, normal: 210, large: 340 };

/** A plain shape for "draw a red circle top right". Lines and arrows are wide and flat. */
export function voiceShape(opts: {
  shape: ShapeType;
  color: string;
  size?: VoiceAction['size'];
  at: (w: number, h: number) => Point;
}): ShapeElement {
  const s = SHAPE_SIZE[opts.size === 'small' || opts.size === 'large' ? opts.size : 'normal'];
  const flat = opts.shape === 'line' || opts.shape === 'arrow' || opts.shape === 'double_arrow';
  const w = flat ? Math.round(s * 1.5) : opts.shape === 'rect' || opts.shape === 'axes' ? Math.round(s * 1.3) : s;
  const h = flat ? 0 : s;
  const p = opts.at(w, Math.max(h, 24));
  const y = flat ? p.y + 12 : p.y;
  return {
    id: `vsh-${Math.random().toString(36).slice(2, 9)}`,
    kind: 'shape',
    shapeType: opts.shape,
    x1: p.x,
    y1: opts.shape === 'axes' ? y + h : y,
    x2: p.x + w,
    y2: opts.shape === 'axes' ? y : y + h,
    color: opts.color,
    width: 4,
    createdAt: Date.now(),
  };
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
export function tidyLayout(items: Array<{ el: BoardElement; box: Box }>): BoardElement[] {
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
