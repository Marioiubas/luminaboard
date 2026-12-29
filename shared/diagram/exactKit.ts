import type { DiagramPrim } from './types';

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
