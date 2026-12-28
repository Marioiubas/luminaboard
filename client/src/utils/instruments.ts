import { BOARD_HEIGHT, BOARD_WIDTH, type BoardElement, type Point, type ShapeElement, type StrokeElement, type TextElement } from '@shared/types';
import type { InstrumentKind } from '@shared/voiceTools';
import type { Box } from './voiceBoardOps';

/**
 * Ruler, protractor and compass. They lie on top of the teacher's board and are not part of the slide;
 * what is drawn with them is. One unit is one square of the grid paper.
 */
export const UNIT = 40;

export interface Instrument {
  kind: InstrumentKind;
  /** Ruler: the zero mark. Protractor: the vertex. Compass: the point. In board coordinates. */
  x: number;
  y: number;
  /** Degrees, turning left from "to the right". */
  angle: number;
  /** Length of the ruler, radius of the compass, in units. */
  size: number;
  /** Protractor: the angle its arm shows. */
  arm: number;
}

export const PROTRACTOR_RADIUS = 200;
/** How near the ruler's edge the pen must start to follow it. */
export const EDGE_REACH = 22;

const uid = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
const rad = (deg: number) => (deg * Math.PI) / 180;
const round = (n: number, to = 1) => Math.round(n * to) / to;
/** 370 → 10, −20 → 340. */
export const turn = (deg: number) => ((deg % 360) + 360) % 360;

/** The point some way from another, in a direction (y grows downwards on the board). */
export function along(from: Point, angle: number, distance: number): Point {
  return { x: from.x + Math.cos(rad(angle)) * distance, y: from.y - Math.sin(rad(angle)) * distance };
}
export const angleTo = (from: Point, to: Point) => turn((Math.atan2(from.y - to.y, to.x - from.x) * 180) / Math.PI);

/** Whole degrees, and the usual angles when close to one. */
export function snapAngle(deg: number): number {
  const nice = Math.round(deg / 15) * 15;
  return turn(Math.abs(deg - nice) < 2 ? nice : Math.round(deg));
}
/** Tenths of a unit, and halves when close to one. */
export function snapSize(units: number): number {
  const half = Math.round(units * 2) / 2;
  return Math.abs(units - half) < 0.12 ? half : round(units, 10);
}

/** A new instrument in the middle of what the teacher sees. */
export function newInstrument(kind: InstrumentKind, middle: Point, ask: { angle?: number; size?: number } = {}): Instrument {
  const size = Math.max(0.5, Math.min(kind === 'ruler' ? 36 : 10, ask.size ?? (kind === 'ruler' ? 14 : 4)));
  const angle = kind === 'protractor' ? 0 : turn(ask.angle ?? 0);
  const it: Instrument = { kind, x: middle.x, y: middle.y, angle, size, arm: kind === 'protractor' ? Math.max(0, Math.min(180, ask.angle ?? 60)) : 0 };
  if (kind === 'ruler') return keepOn({ ...it, ...along(middle, angle + 180, (size * UNIT) / 2) });
  if (kind === 'protractor') return keepOn({ ...it, y: middle.y + PROTRACTOR_RADIUS / 2 });
  return keepOn(it);
}

/** Set by voice: what is not said stays as it is. */
export function withSettings(it: Instrument, ask: { angle?: number; size?: number }): Instrument {
  const next = { ...it };
  if (ask.angle !== undefined) {
    if (it.kind === 'protractor') next.arm = Math.max(0, Math.min(180, Math.round(ask.angle)));
    else next.angle = turn(ask.angle);
  }
  if (ask.size !== undefined && it.kind !== 'protractor') next.size = Math.max(0.5, Math.min(it.kind === 'ruler' ? 36 : 10, ask.size));
  return keepOn(next);
}

/** Never lost outside the slide. */
export function keepOn(it: Instrument): Instrument {
  return { ...it, x: Math.round(Math.max(10, Math.min(BOARD_WIDTH - 10, it.x))), y: Math.round(Math.max(10, Math.min(BOARD_HEIGHT - 10, it.y))) };
}

/** Laid on an item: the ruler along a line, the compass on the middle of a circle or a box. */
export function laidOn(it: Instrument, el: BoardElement, box: Box): { it: Instrument; length?: number } {
  const straight = el.kind === 'shape' && ['line', 'arrow', 'double_arrow'].includes(el.shapeType)
    ? [{ x: el.x1, y: el.y1 }, { x: el.x2, y: el.y2 }]
    : el.kind === 'stroke' && el.points.length > 1
      ? [el.points[0], el.points[el.points.length - 1]]
      : null;
  if (it.kind === 'ruler') {
    let [a, b] = straight ?? [{ x: box.x, y: box.y + box.h }, { x: box.x + box.w, y: box.y + box.h }];
    if (b.x < a.x) [a, b] = [b, a];
    const length = round(Math.hypot(b.x - a.x, b.y - a.y) / UNIT, 10);
    return { it: { ...it, x: a.x, y: a.y, angle: angleTo(a, b), size: Math.max(it.size, Math.ceil(length + 1)) }, length };
  }
  if (it.kind === 'protractor' && straight) return { it: { ...it, ...straight[0], angle: angleTo(straight[0], straight[1]) } };
  return { it: { ...it, x: box.x + box.w / 2, y: box.y + box.h / 2 } };
}

/** The pen by the ruler: the nearest point of its edge, or null when the pen is elsewhere. */
export function onEdge(it: Instrument | null | undefined, p: Point, held = false): Point | null {
  if (it?.kind !== 'ruler') return null;
  const [dx, dy] = [Math.cos(rad(it.angle)), -Math.sin(rad(it.angle))];
  const t = (p.x - it.x) * dx + (p.y - it.y) * dy;
  const off = Math.abs((p.x - it.x) * dy - (p.y - it.y) * dx);
  const length = it.size * UNIT;
  if (!held && (off > EDGE_REACH || t < -EDGE_REACH || t > length + EDGE_REACH)) return null;
  const on = Math.max(0, Math.min(length, t));
  return { x: round(it.x + dx * on, 10), y: round(it.y + dy * on, 10) };
}

const lineShape = (a: Point, b: Point, color: string, width: number): ShapeElement => ({
  id: uid('shp'), kind: 'shape', shapeType: 'line', color, width, createdAt: Date.now(),
  x1: Math.round(a.x), y1: Math.round(a.y), x2: Math.round(b.x), y2: Math.round(b.y),
});
const arcStroke = (c: Point, r: number, from: number, to: number, color: string, width: number): StrokeElement => {
  const n = Math.max(8, Math.ceil((Math.abs(to - from) / 360) * 90));
  return {
    id: uid('str'), kind: 'stroke', tool: 'pen', color, width, opacity: 1, createdAt: Date.now(),
    points: Array.from({ length: n + 1 }, (_, i) => {
      const p = along(c, from + ((to - from) * i) / n, r);
      return { x: round(p.x, 10), y: round(p.y, 10) };
    }),
  };
};

/** What the instrument draws: a line as long as the ruler, a circle or an arc, an angle with its size. */
export function drawnWith(it: Instrument, ink: { color: string; width: number }, what?: 'arc'): BoardElement[] {
  const c = { x: it.x, y: it.y };
  if (it.kind === 'ruler') return [lineShape(c, along(c, it.angle, it.size * UNIT), ink.color, ink.width)];
  if (it.kind === 'compass') {
    const r = it.size * UNIT;
    if (what === 'arc') return [arcStroke(c, r, it.angle - 30, it.angle + 30, ink.color, ink.width)];
    const dot: ShapeElement = { ...lineShape({ x: c.x - 4, y: c.y - 4 }, { x: c.x + 4, y: c.y + 4 }, ink.color, 2), shapeType: 'ellipse', fillColor: ink.color };
    return [{ ...lineShape({ x: c.x - r, y: c.y - r }, { x: c.x + r, y: c.y + r }, ink.color, ink.width), shapeType: 'ellipse' }, dot];
  }
  const side = PROTRACTOR_RADIUS + 30;
  const at = along(c, it.angle + it.arm / 2, it.arm < 25 ? 150 : 84);
  const label: TextElement = {
    id: uid('txt'), kind: 'text', text: `${it.arm}°`, color: ink.color, fontSize: 26, fontWeight: 'bold', createdAt: Date.now(),
    x: Math.round(at.x - 22), y: Math.round(at.y - 16),
  };
  return [
    lineShape(c, along(c, it.angle, side), ink.color, ink.width),
    lineShape(c, along(c, it.angle + it.arm, side), ink.color, ink.width),
    ...(it.arm > 0 ? [arcStroke(c, 52, it.angle, it.angle + it.arm, ink.color, Math.max(2, ink.width - 1))] : []),
    label,
  ];
}
