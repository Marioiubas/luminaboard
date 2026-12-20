import rough from 'roughjs';
import type { Drawable, Options } from 'roughjs/bin/core';
import type { RoughGenerator } from 'roughjs/bin/generator';
import type { DiagramElement, DiagramPrim } from '@shared/types';

/**
 * Draws a diagram element: shapes hand-drawn with roughjs ("sketch") or crisp ("clean"), labels
 * as text with $…$ LaTeX typeset by the board's rich-text renderer.
 */

/** Draws one line of rich text with its top-left at (x, y); returns false while it is still typesetting. */
export type RichLineDrawer = (
  ctx: CanvasRenderingContext2D,
  line: string,
  x: number,
  y: number,
  fontSize: number,
  color: string,
  bold: boolean,
  onLoad?: () => void
) => { w: number; h: number };

const INK = '#1e293b';
const PAPER = 'rgba(255, 255, 255, 0.96)';
const PAD = 14;

let generator: RoughGenerator | null = null;
const drawableCache = new Map<string, { key: string; items: Array<{ d: Drawable; arrowFill?: string }> }>();

function hashSeed(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return (Math.abs(h) % 2_000_000) + 1;
}

/** Scale from the layout's own units to the element's size on the board. */
export function diagramScale(el: DiagramElement): number {
  const sx = el.width / Math.max(1, el.layout.width);
  const sy = el.height / Math.max(1, el.layout.height);
  return Math.min(sx, sy);
}

function arrowHeadPts(x1: number, y1: number, x2: number, y2: number, size: number): Array<[number, number]> {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const spread = 0.42;
  return [
    [x2, y2],
    [x2 - size * Math.cos(a - spread), y2 - size * Math.sin(a - spread)],
    [x2 - size * Math.cos(a + spread), y2 - size * Math.sin(a + spread)],
  ];
}

function arcPts(cx: number, cy: number, r: number, a0: number, a1: number): Array<[number, number]> {
  const n = Math.max(6, Math.ceil((Math.abs(a1 - a0) * r) / 6));
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / n;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as [number, number];
  });
}

/** The shapes of a diagram as roughjs drawables in local, scaled coordinates (cached per element). */
function sketchDrawables(el: DiagramElement, s: number): Array<{ d: Drawable; arrowFill?: string }> {
  const key = `${el.width}|${el.height}|${el.color}|${el.layout.prims.length}|${el.spec.title || ''}|${JSON.stringify(el.spec).length}`;
  const hit = drawableCache.get(el.id);
  if (hit && hit.key === key) return hit.items;
  generator ??= rough.generator();
  const g = generator;
  const seed = hashSeed(el.id);
  const ink = el.color || INK;
  const items: Array<{ d: Drawable; arrowFill?: string }> = [];
  const base = (c: string | undefined, w: number | undefined, extra: Options = {}): Options => ({
    seed,
    stroke: c || ink,
    strokeWidth: Math.max(1, (w ?? 2) * s),
    roughness: 1.1,
    bowing: 1,
    ...extra,
  });
  const fillOpts = (fill: string | undefined): Options =>
    fill ? { fill, fillStyle: 'hachure', hachureGap: Math.max(5, 9 * s), fillWeight: Math.max(0.6, 1.1 * s) } : {};
  const P = (x: number, y: number): [number, number] => [x * s, y * s];
  const arrow = (x1: number, y1: number, x2: number, y2: number, c: string | undefined, w: number | undefined) => {
    const head = Math.max(10, (w ?? 2) * 3.4 + 4) * s;
    const pts = arrowHeadPts(x1 * s, y1 * s, x2 * s, y2 * s, head);
    items.push({ d: g.polygon(pts, { ...base(c, w), roughness: 0.5, fill: c || ink, fillStyle: 'solid' }) });
  };
  for (const p of el.layout.prims) {
    switch (p.t) {
      case 'line': {
        const dash = p.dash ? { strokeLineDash: [8 * s, 6 * s] } : {};
        items.push({ d: g.line(...P(p.x1, p.y1), ...P(p.x2, p.y2), base(p.c, p.w, dash)) });
        if (p.arrow === 'end' || p.arrow === 'both') arrow(p.x1, p.y1, p.x2, p.y2, p.c, p.w);
        if (p.arrow === 'start' || p.arrow === 'both') arrow(p.x2, p.y2, p.x1, p.y1, p.c, p.w);
        break;
      }
      case 'poly': {
        const pts = p.pts.map(([x, y]) => P(x, y));
        const dash = p.dash ? { strokeLineDash: [8 * s, 6 * s] } : {};
        items.push({ d: p.closed ? g.polygon(pts, base(p.c, p.w, { ...dash, ...fillOpts(p.fill) })) : g.linearPath(pts, base(p.c, p.w, dash)) });
        if (p.arrow && p.pts.length > 1) {
          const [a, b] = [p.pts[p.pts.length - 2], p.pts[p.pts.length - 1]];
          arrow(a[0], a[1], b[0], b[1], p.c, p.w);
        }
        break;
      }
      case 'rect':
        items.push({ d: g.rectangle(p.x * s, p.y * s, p.w * s, p.h * s, base(p.c, p.sw, fillOpts(p.fill))) });
        break;
      case 'ellipse':
        items.push({ d: g.ellipse(p.cx * s, p.cy * s, p.rx * 2 * s, p.ry * 2 * s, base(p.c, p.sw, fillOpts(p.fill))) });
        break;
      case 'arc':
        items.push({ d: g.linearPath(arcPts(p.cx * s, p.cy * s, p.r * s, p.a0, p.a1), base(p.c, p.w, { roughness: 0.6 })) });
        break;
      case 'dot':
        items.push({ d: g.circle(p.x * s, p.y * s, p.r * 2 * s, { seed, stroke: p.c || ink, fill: p.c || ink, fillStyle: 'solid', roughness: 0.3 }) });
        break;
      default:
        break;
    }
  }
  drawableCache.set(el.id, { key, items });
  return items;
}

function cleanShape(ctx: CanvasRenderingContext2D, p: DiagramPrim, s: number, ink: string): void {
  if (p.t === 'label') return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const stroke = (c: string | undefined, w: number | undefined, dash?: boolean) => {
    ctx.strokeStyle = c || ink;
    ctx.lineWidth = Math.max(1, (w ?? 2) * s);
    ctx.setLineDash(dash ? [8 * s, 6 * s] : []);
  };
  const fill = (f: string | undefined) => {
    if (!f) return;
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = f;
    ctx.fill();
    ctx.restore();
  };
  const head = (x1: number, y1: number, x2: number, y2: number, c: string | undefined, w: number | undefined) => {
    const pts = arrowHeadPts(x1 * s, y1 * s, x2 * s, y2 * s, Math.max(10, (w ?? 2) * 3.4 + 4) * s);
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(...pts[0]);
    ctx.lineTo(...pts[1]);
    ctx.lineTo(...pts[2]);
    ctx.closePath();
    ctx.fillStyle = c || ink;
    ctx.fill();
  };
  switch (p.t) {
    case 'line':
      stroke(p.c, p.w, p.dash);
      ctx.beginPath();
      ctx.moveTo(p.x1 * s, p.y1 * s);
      ctx.lineTo(p.x2 * s, p.y2 * s);
      ctx.stroke();
      if (p.arrow === 'end' || p.arrow === 'both') head(p.x1, p.y1, p.x2, p.y2, p.c, p.w);
      if (p.arrow === 'start' || p.arrow === 'both') head(p.x2, p.y2, p.x1, p.y1, p.c, p.w);
      break;
    case 'poly':
      stroke(p.c, p.w, p.dash);
      ctx.beginPath();
      p.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x * s, y * s) : ctx.moveTo(x * s, y * s)));
      if (p.closed) {
        ctx.closePath();
        fill(p.fill);
      }
      ctx.stroke();
      if (p.arrow && p.pts.length > 1) {
        const [a, b] = [p.pts[p.pts.length - 2], p.pts[p.pts.length - 1]];
        head(a[0], a[1], b[0], b[1], p.c, p.w);
      }
      break;
    case 'rect':
      stroke(p.c, p.sw);
      ctx.beginPath();
      ctx.roundRect(p.x * s, p.y * s, p.w * s, p.h * s, (p.r ?? 0) * s);
      fill(p.fill);
      ctx.stroke();
      break;
    case 'ellipse':
      stroke(p.c, p.sw);
      ctx.beginPath();
      ctx.ellipse(p.cx * s, p.cy * s, p.rx * s, p.ry * s, 0, 0, Math.PI * 2);
      fill(p.fill);
      ctx.stroke();
      break;
    case 'arc':
      stroke(p.c, p.w);
      ctx.beginPath();
      ctx.arc(p.cx * s, p.cy * s, p.r * s, p.a0, p.a1, p.a1 < p.a0);
      ctx.stroke();
      break;
    case 'dot':
      ctx.beginPath();
      ctx.arc(p.x * s, p.y * s, p.r * s, 0, Math.PI * 2);
      ctx.fillStyle = p.c || ink;
      ctx.fill();
      break;
  }
  ctx.restore();
}

/** Rough label width, matching the layout's estimate, used to align labels before they are measured. */
const labelSizes = new Map<string, { w: number; h: number }>();

export function drawDiagramElement(
  ctx: CanvasRenderingContext2D,
  el: DiagramElement,
  drawRichLine: RichLineDrawer,
  onLoad?: () => void
): void {
  const s = diagramScale(el);
  const ink = el.color || INK;
  ctx.save();
  // A sheet of paper behind the diagram keeps its colours readable on any board background.
  ctx.fillStyle = PAPER;
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(el.x - PAD, el.y - PAD, el.width + PAD * 2, el.height + PAD * 2, 14);
  ctx.fill();
  ctx.stroke();
  ctx.translate(el.x, el.y);
  if (el.style === 'sketch') {
    const rc = rough.canvas(ctx.canvas);
    // RoughCanvas draws through canvas.getContext('2d'), the same context, so our transform applies.
    for (const item of sketchDrawables(el, s)) rc.draw(item.d);
  } else {
    for (const p of el.layout.prims) cleanShape(ctx, p, s, ink);
  }
  for (const p of el.layout.prims) {
    if (p.t !== 'label') continue;
    const size = Math.max(8, p.size * s);
    const color = p.c || ink;
    const key = `${p.text}|${Math.round(size)}|${p.bold ? 1 : 0}`;
    const known = labelSizes.get(key);
    ctx.font = `${p.bold ? '700' : '500'} ${size}px "Plus Jakarta Sans", "Manrope", system-ui, sans-serif`;
    const est = known || { w: ctx.measureText(p.text.replace(/\$|\\[a-zA-Z]+|[{}^_]/g, '')).width, h: size * 1.4 };
    const x = p.x * s - (p.align === 'right' ? est.w : p.align === 'left' ? 0 : est.w / 2);
    const y = p.y * s - (p.base === 'top' ? 0 : p.base === 'bottom' ? est.h : est.h / 2);
    const drawn = drawRichLine(ctx, p.text, x, y, size, color, !!p.bold, onLoad);
    if (!known || Math.abs(known.w - drawn.w) > 0.5) labelSizes.set(key, drawn);
  }
  ctx.restore();
}

/** Bounds on the board, including the paper margin. */
export function diagramBounds(el: DiagramElement): { x: number; y: number; w: number; h: number } {
  return { x: el.x - PAD, y: el.y - PAD, w: el.width + PAD * 2, h: el.height + PAD * 2 };
}
