import type { DiagramPrim } from './types';

/** How much room each part of a drawing takes. On its own, so that the drawings and the layout can both use it. */

const asSeen = (text: string): string => text.replace(/\$([^$]*)\$/g, (_, m: string) => m.replace(/\\approx/g, '==').replace(/\\(?:mathrm|text|frac|vec|hat|overline|left|right|circ)(?![a-zA-Z])|\\[,;!: ]/g, '').replace(/\\[a-zA-Z]+ ?/g, 'x').replace(/[{}^_\\]/g, '').padEnd(1, 'x'));

/** How many letters wide a line looks: a formula counts as it is drawn, not as it is typed. */
export const seenLength = (line: string): number => (line.includes('$') ? asSeen(line).length : line.length);

/** Rough label width, for layout only. */
export function labelWidth(text: string, size: number): number {
  const plain = asSeen(text);
  // Upright capitals of a chemical formula are wider than the rest.
  const wide = (text.match(/\\mathrm\{[^$]*\}/g) ?? []).join('').replace(/\\mathrm/g, '').match(/[A-Z]/g)?.length ?? 0;
  return Math.max(size * 0.6, (plain.length * 0.56 + wide * 0.2) * size);
}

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
