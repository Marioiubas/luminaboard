import { BOARD_HEIGHT, BOARD_WIDTH } from '@shared/types';
import type { BoardElement, Point, ShapeElement, ShapeType, VoiceAction } from '@shared/types';
import { VOICE_COLOR_HEX } from '@shared/voiceTools';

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
    const w = Math.round(next.width * f);
    const h = Math.round(next.height * f);
    next = { ...next, width: w, height: h, x: Math.round(cx - w / 2), y: Math.round(cy - h / 2) };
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
