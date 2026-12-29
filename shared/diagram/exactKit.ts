import type { DiagramPrim } from './types';
import { primBounds } from './bounds';

/** What every exact drawing is made with: colours, a label, a line, and a number as school writes it. */

export type Lang = 'el' | 'en';
export const BLUE = '#2563eb', RED = '#dc2626', GREEN = '#16a34a', ORANGE = '#ea580c', PURPLE = '#7c3aed', GREY = '#94a3b8', SLATE = '#475569';
export const rad = (deg: number) => (deg * Math.PI) / 180;
export const short = (n: number) => String(Math.round(n * 100) / 100 || 0);
export const number = (v: unknown, min: number, max: number, or: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : or);

export type Label = Extract<DiagramPrim, { t: 'label' }>;
export const say = (x: number, y: number, text: string, more: Partial<Label> = {}): DiagramPrim => ({ t: 'label', x, y, text, size: 20, align: 'center', base: 'middle', ...more });
export const line = (x1: number, y1: number, x2: number, y2: number, more: Partial<Extract<DiagramPrim, { t: 'line' }>> = {}): DiagramPrim => ({ t: 'line', x1, y1, x2, y2, w: 2.5, ...more });
/** About how wide a formula comes out, so that nothing is written over an arrow. */
export const texWidth = (tex: string, size: number) => tex.replace(/\\(?:mathrm|vec|,)|[{}$^_ ]/g, '').replace(/\\approx|=/g, '====').replace(/\\/g, '').length * size * 0.57 + 10;

/** The number with at most two decimals, and = or ≈ in front of it, as it is. */
export const equals = (n: number, lang: Lang, digits = 2): string => {
  const k = 10 ** digits, r = Math.round(n * k) / k || 0;
  return `${Math.abs(n - r) < 1e-9 ? '=' : '\\approx'} ${String(r).replace('.', lang === 'el' ? '{,}' : '.')}`;
};
export const plain = (n: number, lang: Lang) => String(Math.round(n * 100) / 100 || 0).replace('.', lang === 'el' ? '{,}' : '.');

/** 4 → «4», √7 → «\sqrt{7}», √12 → «2\sqrt{3}»; null for what has no such form. */
export function rootOf(n: number, lang: Lang): string | null {
  if (Math.abs(n * 100 - Math.round(n * 100)) < 1e-7) return plain(n, lang);
  const sq = Math.round(n * n);
  if (Math.abs(n * n - sq) > 1e-7 || sq > 2000) return null;
  let out = 1, inside = sq;
  for (let k = 2; k * k <= inside; k++) while (inside % (k * k) === 0) { inside /= k * k; out *= k; }
  return `${n < 0 ? '-' : ''}${out > 1 ? out : ''}\\sqrt{${inside}}`;
}
/** «= 2\sqrt{3}» or «\approx 3{,}46». */
export const valued = (n: number, lang: Lang): string => { const r = rootOf(n, lang); return r ? `= ${r}` : equals(n, lang); };

// ---------------------------------------------------------------- a free place for a label

type Box = { x1: number; y1: number; x2: number; y2: number };

const crosses = (b: Box, x1: number, y1: number, x2: number, y2: number): boolean => {
  let lo = 0, hi = 1;
  for (const [p, q] of [[x1 - x2, x1 - b.x1], [x2 - x1, b.x2 - x1], [y1 - y2, y1 - b.y1], [y2 - y1, b.y2 - y1]]) {
    if (Math.abs(p) < 1e-9) { if (q < 0) return false; continue; }
    const t = q / p;
    if (p < 0) lo = Math.max(lo, t); else hi = Math.min(hi, t);
  }
  return lo <= hi;
};

/** Does a label's box touch this? A filled shape is touched at its outline only. */
export function touches(b: Box, p: DiagramPrim): boolean {
  switch (p.t) {
    case 'line': {
      if (crosses(b, p.x1, p.y1, p.x2, p.y2)) return true;
      // The head of an arrow is wider than its line.
      const head = (p.w ?? 2.5) * 2.4, near = (x: number, y: number) => x + head > b.x1 && x - head < b.x2 && y + head > b.y1 && y - head < b.y2;
      return ((p.arrow === 'end' || p.arrow === 'both') && near(p.x2, p.y2)) || ((p.arrow === 'start' || p.arrow === 'both') && near(p.x1, p.y1));
    }
    case 'poly': return p.pts.some(([x, y], i) => { const n = p.pts[i + 1] ?? (p.closed ? p.pts[0] : null); return n !== null && crosses(b, x, y, n[0], n[1]); });
    case 'rect': return ([[p.x, p.y, p.x + p.w, p.y], [p.x, p.y + p.h, p.x + p.w, p.y + p.h], [p.x, p.y, p.x, p.y + p.h], [p.x + p.w, p.y, p.x + p.w, p.y + p.h]] as const).some(([x1, y1, x2, y2]) => crosses(b, x1, y1, x2, y2));
    case 'ellipse': case 'arc': {
      const [rx, ry, from, to] = p.t === 'arc' ? [p.r, p.r, p.a0, p.a1] : [p.rx, p.ry, 0, 2 * Math.PI];
      const at = (i: number) => { const a = from + ((to - from) * i) / 72; return [p.cx + rx * Math.cos(a), p.cy + ry * Math.sin(a)] as const; };
      for (let i = 0; i < 72; i++) if (crosses(b, ...at(i), ...at(i + 1))) return true;
      return false;
    }
    case 'dot': return p.x + p.r > b.x1 && p.x - p.r < b.x2 && p.y + p.r > b.y1 && p.y - p.r < b.y2;
    case 'label': { const o = primBounds(p); return o.x2 > b.x1 && o.x1 < b.x2 && o.y2 > b.y1 && o.y1 < b.y2; }
  }
}

/** Writes a label beside a point where nothing is drawn yet: first in the direction asked for (degrees, 90 is up), near before far. */
export function beside(d: DiagramPrim[], x: number, y: number, text: string, toward: number, more: Partial<Label> = {}, gap = 9): void {
  let best: DiagramPrim | null = null, fewest = Infinity;
  for (const far of [0, 8, 18, 30, 44, 60]) {
    for (const turn of [0, 25, -25, 50, -50, 75, -75, 105, -105, 135, -135, 180]) {
      const a = rad(toward + turn), dx = Math.cos(a), dy = -Math.sin(a);
      const b = primBounds(say(0, 0, text, more)), wide = (b.x2 - b.x1) / 2, high = (b.y2 - b.y1) / 2;
      const label = say(x + dx * (gap + far + wide), y + dy * (gap + far + high), text, more);
      const at = primBounds(label), m = text.includes('$') ? 4 : 2;
      const hit = d.filter((p) => touches({ x1: at.x1 - m, y1: at.y1 - m, x2: at.x2 + m, y2: at.y2 + m }, p)).length;
      if (hit < fewest) { best = label; fewest = hit; }
      if (!hit) { d.push(label); return; }
    }
  }
  d.push(best!);
}

/** An arrow of this length from a point, in degrees (90 is up). */
export const arrowAt = (x: number, y: number, deg: number, length: number, more: Partial<Extract<DiagramPrim, { t: 'line' }>> = {}): Extract<DiagramPrim, { t: 'line' }> =>
  ({ t: 'line', x1: x, y1: y, x2: x + length * Math.cos(rad(deg)), y2: y - length * Math.sin(rad(deg)), w: 3.5, arrow: 'end', ...more });
