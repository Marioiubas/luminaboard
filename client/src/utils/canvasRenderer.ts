import { shownPrims } from '@shared/diagram/names';
import { wordPlaces } from '@shared/boardWords';
import { piecesOf, type ProgramLang } from '@shared/lab/program';
import { seenLength } from '@shared/diagram/bounds';
import { diagramBounds, drawDiagramElement, type RichLineDrawer } from './diagramRenderer';
import { formulaEms } from './formulaSize';
import { escapeHtml, latexToHtml, richTextToPlain, splitRichText } from './latex';
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  BoardBackground,
  BoardElement,
  ImageElement,
  MathElement,
  Point,
  ShapeElement,
  StickyColor,
  StrokeElement,
  TextElement,
} from '@shared/types';

export interface SelectionRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

// Shared image cache so ImageElement renders synchronously in canvas loops
const imageCache = new Map<string, HTMLImageElement>();

export function getCachedImage(dataUrl: string, onLoad?: () => void): HTMLImageElement | null {
  const existing = imageCache.get(dataUrl);
  if (existing) {
    return existing.complete && existing.naturalWidth > 0 ? existing : null;
  }
  const img = new Image();
  img.onload = () => {
    onLoad?.();
  };
  img.src = dataUrl;
  imageCache.set(dataUrl, img);
  return null;
}

export function drawBoardBackground(ctx: CanvasRenderingContext2D, bg: BoardBackground): void {
  if (bg === 'chalkboard') {
    ctx.fillStyle = '#0f2922';
    ctx.fillRect(0, 0, BOARD_WIDTH, BOARD_HEIGHT);
  } else {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, BOARD_WIDTH, BOARD_HEIGHT);
  }

  if (bg === 'dots') {
    ctx.fillStyle = '#cbd5e1';
    for (let x = 40; x < BOARD_WIDTH; x += 40) {
      for (let y = 40; y < BOARD_HEIGHT; y += 40) {
        ctx.beginPath();
        ctx.arc(x, y, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (bg === 'grid') {
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= BOARD_WIDTH; x += 40) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, BOARD_HEIGHT);
    }
    for (let y = 0; y <= BOARD_HEIGHT; y += 40) {
      ctx.moveTo(0, y);
      ctx.lineTo(BOARD_WIDTH, y);
    }
    ctx.stroke();

    ctx.strokeStyle = '#cbd5e1';
    ctx.beginPath();
    for (let x = 0; x <= BOARD_WIDTH; x += 200) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, BOARD_HEIGHT);
    }
    for (let y = 0; y <= BOARD_HEIGHT; y += 200) {
      ctx.moveTo(0, y);
      ctx.lineTo(BOARD_WIDTH, y);
    }
    ctx.stroke();
  } else if (bg === 'lined') {
    ctx.strokeStyle = '#dbeafe';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    for (let y = 80; y < BOARD_HEIGHT; y += 48) {
      ctx.moveTo(0, y);
      ctx.lineTo(BOARD_WIDTH, y);
    }
    ctx.stroke();
    ctx.strokeStyle = '#fda4af';
    ctx.beginPath();
    ctx.moveTo(120, 0);
    ctx.lineTo(120, BOARD_HEIGHT);
    ctx.stroke();
  } else if (bg === 'cornell') {
    // Title band (y = 115) & Summary band (y = 710)
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let y = 160; y <= 700; y += 44) {
      ctx.moveTo(360, y);
      ctx.lineTo(BOARD_WIDTH - 32, y);
    }
    ctx.stroke();

    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.75;
    ctx.beginPath();
    ctx.moveTo(0, 115);
    ctx.lineTo(BOARD_WIDTH, 115);
    ctx.moveTo(0, 710);
    ctx.lineTo(BOARD_WIDTH, 710);
    ctx.stroke();

    ctx.strokeStyle = '#fda4af';
    ctx.lineWidth = 1.75;
    ctx.beginPath();
    ctx.moveTo(360, 115);
    ctx.lineTo(360, 710);
    ctx.stroke();

    ctx.save();
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 11px Inter, system-ui, sans-serif';
    ctx.fillText('CUES & QUESTIONS', 28, 138);
    ctx.fillText('NOTES & DIAGRAMS', 384, 138);
    ctx.fillText('SUMMARY / TAKEAWAY', 28, 732);
    ctx.restore();
  } else if (bg === 'split') {
    const midX = BOARD_WIDTH / 2;
    ctx.fillStyle = '#cbd5e1';
    for (let x = 40; x < midX; x += 40) {
      for (let y = 120; y < BOARD_HEIGHT; y += 40) {
        ctx.beginPath();
        ctx.arc(x, y, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.strokeStyle = '#eef2ff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = midX + 40; x < BOARD_WIDTH; x += 40) {
      ctx.moveTo(x, 95);
      ctx.lineTo(x, BOARD_HEIGHT);
    }
    for (let y = 135; y < BOARD_HEIGHT; y += 40) {
      ctx.moveTo(midX, y);
      ctx.lineTo(BOARD_WIDTH, y);
    }
    ctx.stroke();

    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 95);
    ctx.lineTo(BOARD_WIDTH, 95);
    ctx.moveTo(midX, 95);
    ctx.lineTo(midX, BOARD_HEIGHT);
    ctx.stroke();
  }
}

export function drawMediaUnderlay(
  ctx: CanvasRenderingContext2D,
  media: HTMLVideoElement | HTMLImageElement | null
): void {
  if (!media) return;
  const mw = media instanceof HTMLVideoElement ? media.videoWidth : media.naturalWidth;
  const mh = media instanceof HTMLVideoElement ? media.videoHeight : media.naturalHeight;
  if (!mw || !mh) return;

  const scale = Math.min(BOARD_WIDTH / mw, BOARD_HEIGHT / mh);
  const dw = mw * scale;
  const dh = mh * scale;
  const dx = (BOARD_WIDTH - dw) / 2;
  const dy = (BOARD_HEIGHT - dh) / 2;

  ctx.save();
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, BOARD_WIDTH, BOARD_HEIGHT);
  ctx.drawImage(media, dx, dy, dw, dh);
  ctx.restore();
}

function drawStroke(ctx: CanvasRenderingContext2D, stroke: StrokeElement): void {
  if (stroke.points.length === 0) return;
  ctx.save();
  ctx.globalAlpha = stroke.opacity;
  ctx.strokeStyle = stroke.color;
  ctx.fillStyle = stroke.color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (stroke.points.length === 1) {
    const p = stroke.points[0];
    const pFactor = stroke.pressures?.[0] ? 0.5 + stroke.pressures[0] : 1;
    ctx.beginPath();
    ctx.arc(p.x, p.y, (stroke.width * pFactor) / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  // Variable-width path when stylus pressure varies noticeably
  const hasPressure =
    stroke.tool === 'pen' &&
    stroke.pressures &&
    stroke.pressures.length === stroke.points.length &&
    stroke.pressures.some((p) => Math.abs(p - 0.5) > 0.08);

  if (hasPressure && stroke.pressures) {
    for (let i = 1; i < stroke.points.length; i++) {
      const p0 = stroke.points[i - 1];
      const p1 = stroke.points[i];
      const pr = stroke.pressures[i] ?? 0.5;
      ctx.lineWidth = Math.max(1.5, stroke.width * (0.45 + pr * 1.15));
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  ctx.lineWidth = stroke.width;
  ctx.beginPath();
  ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
  for (let i = 1; i < stroke.points.length - 1; i++) {
    const midX = (stroke.points[i].x + stroke.points[i + 1].x) / 2;
    const midY = (stroke.points[i].y + stroke.points[i + 1].y) / 2;
    ctx.quadraticCurveTo(stroke.points[i].x, stroke.points[i].y, midX, midY);
  }
  const last = stroke.points[stroke.points.length - 1];
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
  ctx.restore();
}

function drawShape(ctx: CanvasRenderingContext2D, shape: ShapeElement): void {
  ctx.save();
  ctx.strokeStyle = shape.color;
  ctx.fillStyle = shape.fillColor || 'transparent';
  ctx.lineWidth = shape.width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (shape.shapeType === 'line' || shape.shapeType === 'arrow') {
    ctx.beginPath();
    ctx.moveTo(shape.x1, shape.y1);
    ctx.lineTo(shape.x2, shape.y2);
    ctx.stroke();

    if (shape.shapeType === 'arrow') {
      const ang = Math.atan2(shape.y2 - shape.y1, shape.x2 - shape.x1);
      const headLen = Math.max(14, shape.width * 3.8);
      ctx.fillStyle = shape.color;
      ctx.beginPath();
      ctx.moveTo(shape.x2, shape.y2);
      ctx.lineTo(
        shape.x2 - headLen * Math.cos(ang - Math.PI / 7),
        shape.y2 - headLen * Math.sin(ang - Math.PI / 7)
      );
      ctx.lineTo(
        shape.x2 - headLen * Math.cos(ang + Math.PI / 7),
        shape.y2 - headLen * Math.sin(ang + Math.PI / 7)
      );
      ctx.closePath();
      ctx.fill();
    }
  } else if (shape.shapeType === 'rect') {
    const x = Math.min(shape.x1, shape.x2);
    const y = Math.min(shape.y1, shape.y2);
    const w = Math.abs(shape.x2 - shape.x1);
    const h = Math.abs(shape.y2 - shape.y1);
    if (shape.fillColor) {
      ctx.fillRect(x, y, w, h);
    }
    ctx.strokeRect(x, y, w, h);
  } else if (shape.shapeType === 'ellipse') {
    const cx = (shape.x1 + shape.x2) / 2;
    const cy = (shape.y1 + shape.y2) / 2;
    const rx = Math.abs(shape.x2 - shape.x1) / 2;
    const ry = Math.abs(shape.y2 - shape.y1) / 2;
    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2);
    if (shape.fillColor) ctx.fill();
    ctx.stroke();
  } else if (shape.shapeType === 'double_arrow') {
    ctx.beginPath();
    ctx.moveTo(shape.x1, shape.y1);
    ctx.lineTo(shape.x2, shape.y2);
    ctx.stroke();
    drawArrowHead(ctx, shape.x1, shape.y1, shape.x2, shape.y2, shape.width, shape.color);
    drawArrowHead(ctx, shape.x2, shape.y2, shape.x1, shape.y1, shape.width, shape.color);
  } else if (shape.shapeType === 'triangle' || shape.shapeType === 'diamond') {
    const x = Math.min(shape.x1, shape.x2);
    const y = Math.min(shape.y1, shape.y2);
    const w = Math.abs(shape.x2 - shape.x1);
    const h = Math.abs(shape.y2 - shape.y1);
    ctx.beginPath();
    if (shape.shapeType === 'triangle') {
      // Apex follows the drag direction so teachers can draw upside-down triangles too
      const apexAtTop = shape.y2 >= shape.y1;
      ctx.moveTo(x + w / 2, apexAtTop ? y : y + h);
      ctx.lineTo(x + w, apexAtTop ? y + h : y);
      ctx.lineTo(x, apexAtTop ? y + h : y);
    } else {
      ctx.moveTo(x + w / 2, y);
      ctx.lineTo(x + w, y + h / 2);
      ctx.lineTo(x + w / 2, y + h);
      ctx.lineTo(x, y + h / 2);
    }
    ctx.closePath();
    if (shape.fillColor) ctx.fill();
    ctx.stroke();
  } else if (shape.shapeType === 'axes') {
    drawAxes(ctx, shape);
  }

  ctx.restore();
}

function drawArrowHead(
  ctx: CanvasRenderingContext2D,
  fromX: number,
  fromY: number,
  tipX: number,
  tipY: number,
  width: number,
  color: string
): void {
  const ang = Math.atan2(tipY - fromY, tipX - fromX);
  const headLen = Math.max(14, width * 3.8);
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(tipX, tipY);
  ctx.lineTo(tipX - headLen * Math.cos(ang - Math.PI / 7), tipY - headLen * Math.sin(ang - Math.PI / 7));
  ctx.lineTo(tipX - headLen * Math.cos(ang + Math.PI / 7), tipY - headLen * Math.sin(ang + Math.PI / 7));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Cartesian axes filling the dragged box, origin at the box centre, with ticks every ~40px. */
function drawAxes(ctx: CanvasRenderingContext2D, shape: ShapeElement): void {
  const x = Math.min(shape.x1, shape.x2);
  const y = Math.min(shape.y1, shape.y2);
  const w = Math.abs(shape.x2 - shape.x1);
  const h = Math.abs(shape.y2 - shape.y1);
  if (w < 8 || h < 8) return;
  const ox = x + w / 2;
  const oy = y + h / 2;
  const lw = Math.max(1.5, shape.width * 0.6);

  // Light grid inside the box
  ctx.save();
  ctx.globalAlpha = 0.18;
  ctx.lineWidth = 1;
  ctx.beginPath();
  const step = 40;
  for (let gx = ox + step; gx < x + w - 4; gx += step) {
    ctx.moveTo(gx, y);
    ctx.lineTo(gx, y + h);
  }
  for (let gx = ox - step; gx > x + 4; gx -= step) {
    ctx.moveTo(gx, y);
    ctx.lineTo(gx, y + h);
  }
  for (let gy = oy + step; gy < y + h - 4; gy += step) {
    ctx.moveTo(x, gy);
    ctx.lineTo(x + w, gy);
  }
  for (let gy = oy - step; gy > y + 4; gy -= step) {
    ctx.moveTo(x, gy);
    ctx.lineTo(x + w, gy);
  }
  ctx.stroke();
  ctx.restore();

  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.moveTo(x, oy);
  ctx.lineTo(x + w, oy);
  ctx.moveTo(ox, y + h);
  ctx.lineTo(ox, y);
  ctx.stroke();
  drawArrowHead(ctx, x, oy, x + w, oy, lw, shape.color);
  drawArrowHead(ctx, ox, y + h, ox, y, lw, shape.color);

  // Tick marks
  ctx.beginPath();
  for (let tx = ox + step; tx < x + w - 18; tx += step) {
    ctx.moveTo(tx, oy - 5);
    ctx.lineTo(tx, oy + 5);
  }
  for (let tx = ox - step; tx > x + 6; tx -= step) {
    ctx.moveTo(tx, oy - 5);
    ctx.lineTo(tx, oy + 5);
  }
  for (let ty = oy - step; ty > y + 18; ty -= step) {
    ctx.moveTo(ox - 5, ty);
    ctx.lineTo(ox + 5, ty);
  }
  for (let ty = oy + step; ty < y + h - 6; ty += step) {
    ctx.moveTo(ox - 5, ty);
    ctx.lineTo(ox + 5, ty);
  }
  ctx.stroke();

  ctx.fillStyle = shape.color;
  ctx.font = 'italic 600 18px "Plus Jakarta Sans", "Manrope", system-ui, sans-serif';
  ctx.textBaseline = 'top';
  ctx.fillText('x', x + w - 14, oy + 10);
  ctx.textBaseline = 'middle';
  ctx.fillText('y', ox + 12, y + 10);
  ctx.font = '500 13px "JetBrains Mono", monospace';
  ctx.textBaseline = 'top';
  ctx.fillText('0', ox - 14, oy + 6);
}

export const STICKY_PAPER: Record<StickyColor, { fill: string; border: string; ink: string }> = {
  amber: { fill: '#fef3c7', border: '#f59e0b', ink: '#451a03' },
  sky: { fill: '#e0f2fe', border: '#38bdf8', ink: '#082f49' },
  emerald: { fill: '#d1fae5', border: '#34d399', ink: '#022c22' },
  rose: { fill: '#ffe4e6', border: '#fb7185', ink: '#4c0519' },
  violet: { fill: '#ede9fe', border: '#a78bfa', ink: '#2e1065' },
};

export const STICKY_PADDING = 16;

/** Room at the right of a typeset line, for letters that lean out of their box. */
const RICH_MARGIN = 4;
/** The $…$ formulas of a text line are drawn as typeset images, cached per line and style. */
interface RichFormula { img: HTMLImageElement; w: number; h: number; base: number }
const richLines = new Map<string, { formulas: RichFormula[]; h: number } | 'loading' | 'failed'>();

function lineHasMath(line: string): boolean {
  return line.includes('$') || line.includes('\\(') ? splitRichText(line).some((seg) => seg.kind === 'math') : false;
}

function richLineSize(ctx: CanvasRenderingContext2D, line: string, fontSize: number): { w: number; h: number } {
  let w = 0;
  let tall = false;
  for (const seg of splitRichText(line)) {
    if (seg.kind === 'math') {
      w += Math.max(1, seg.latex.replace(/\\[a-zA-Z]+|[{}^_]/g, '').length) * fontSize * 0.62 + fontSize * 0.4;
      if (/\\(d?frac|sqrt|sum|int)/.test(seg.latex)) tall = true;
    } else {
      w += ctx.measureText(seg.text).width;
    }
  }
  return { w: Math.ceil(w + fontSize), h: Math.ceil(fontSize * (tall ? 2.1 : 1.5)) };
}

function drawRichLine(
  ctx: CanvasRenderingContext2D,
  line: string,
  x: number,
  y: number,
  item: TextElement,
  color: string,
  onLoad?: () => void
): void {
  const cached = richLines.get(richLineKey(line, item, color));
  if (cached && typeof cached === 'object') {
    setRichLine(ctx, line, cached.formulas, x, y);
    return;
  }
  ctx.fillText(richTextToPlain(line), x, y);
  if (!cached && typeof document !== 'undefined') void loadRichLine(ctx, line, item, color, onLoad);
}

/**
 * The words in the board's own letters and only the formulas as pictures, all on one baseline: a whole line as a picture came
 * out in another typeface, heavier than the lines around it. Sets it at x, y in the canvas's present font; null y only measures.
 */
function setRichLine(ctx: CanvasRenderingContext2D, line: string, formulas: RichFormula[], x: number, y: number | null): number {
  const font = ctx.font, from = ctx.textBaseline;
  const up = ctx.measureText('x').fontBoundingBoxAscent;
  ctx.textBaseline = 'alphabetic';
  // How far the line's baseline lies below the y that the present setting means.
  const base = (y ?? 0) + ctx.measureText('x').fontBoundingBoxAscent - up;
  let at = x, k = 0;
  for (const seg of splitRichText(line)) {
    if (seg.kind === 'math') {
      const f = formulas[k++];
      if (y !== null) ctx.drawImage(f.img, at, base - f.base, f.w, f.h);
      at += f.w - RICH_MARGIN;
      continue;
    }
    if (seg.kind === 'bold') ctx.font = font.replace(/^(?:(?:\d+|bold|normal)\s+)?/, '700 ');
    if (y !== null) ctx.fillText(seg.text, at, base);
    at += ctx.measureText(seg.text).width;
    ctx.font = font;
  }
  ctx.textBaseline = from;
  return at - x;
}

function richLineKey(line: string, item: TextElement, color: string): string {
  return `${line}\u0000${item.fontSize}\u0000${item.fontWeight || ''}\u0000${color}`;
}

/** How wide the browser really sets a formula, and where its baseline is: the estimate leaves a gap, and labels end up off centre. */
function setSize(html: string, font: string, height: number): { w: number; base: number } {
  const probe = document.createElement('div');
  probe.style.cssText = `position:absolute;visibility:hidden;left:0;top:0;width:max-content;white-space:pre;font:${font};line-height:${height}px`;
  probe.innerHTML = `${html}<span style="display:inline-block;width:0;height:0"></span>`;
  // The page's stylesheet sets formulas a fifth larger; the picture does not have it.
  probe.querySelectorAll<HTMLElement>('.katex').forEach((el) => { el.style.font = 'inherit'; });
  document.body.append(probe);
  const box = probe.getBoundingClientRect();
  const base = probe.lastElementChild!.getBoundingClientRect().bottom - box.top;
  probe.remove();
  return { w: box.width, base };
}

async function setFormula(seg: { latex: string; display: boolean }, font: string, fontSize: number, h: number, color: string): Promise<RichFormula> {
  const html = latexToHtml(seg.latex, { display: seg.display, output: 'mathml' }), real = setSize(html, font, h);
  const w = (real.w > 0 ? Math.ceil(real.w) : seg.latex.length * fontSize * 0.6) + RICH_MARGIN;
  // `font` sets the line's height back to its own: it comes before it, or the formula sits at the top of the picture.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><foreignObject width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml" style="height:${h}px;font:${font};line-height:${h}px;white-space:pre;color:${escapeHtml(color)}">${html}</div></foreignObject></svg>`;
  return { img: await loadSvg(svg), w, h, base: real.base };
}

function loadRichLine(ctx: CanvasRenderingContext2D, line: string, item: TextElement, color: string, onLoad?: () => void): Promise<void> {
  const key = richLineKey(line, item, color);
  if (richLines.has(key)) return Promise.resolve();
  ctx.save();
  ctx.font = `${item.fontWeight === 'bold' ? '700' : '500'} ${item.fontSize}px "Plus Jakarta Sans", "Manrope", system-ui, sans-serif`;
  const size = richLineSize(ctx, line, item.fontSize);
  ctx.restore();
  richLines.set(key, 'loading');
  return canExportMathImages()
    .then(async (ok) => {
      if (!ok) throw new Error('unsupported');
      // A picture made from SVG cannot use the page's web fonts, so it is measured in the letters it will be set in.
      const font = `${item.fontWeight === 'bold' ? 700 : 500} ${item.fontSize}px system-ui,sans-serif`;
      const formulas = await Promise.all(splitRichText(line).flatMap((seg) => (seg.kind === 'math' ? [setFormula(seg, font, item.fontSize, size.h, color)] : [])));
      richLines.set(key, { formulas, h: size.h });
      onLoad?.();
    })
    .catch(() => {
      richLines.set(key, 'failed');
    });
}

/** One diagram label: plain text, or text with $…$ typeset (falls back to plain until it is ready). */
const diagramRichLine: RichLineDrawer = (ctx, line, place, fontSize, color, bold, onLoad) => {
  ctx.font = `${bold ? '700' : '500'} ${fontSize}px "Plus Jakarta Sans", "Manrope", system-ui, sans-serif`;
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  let plain = line;
  if (lineHasMath(line)) {
    const item = { fontSize, fontWeight: bold ? 'bold' : undefined } as TextElement;
    const cached = richLines.get(richLineKey(line, item, color));
    if (cached && typeof cached === 'object') {
      const at = place(setRichLine(ctx, line, cached.formulas, 0, null), cached.h);
      setRichLine(ctx, line, cached.formulas, at.x, at.y + cached.h / 2);
      return;
    }
    if (!cached && typeof document !== 'undefined') void loadRichLine(ctx, line, item, color, onLoad);
    plain = richTextToPlain(line);
  }
  const at = place(ctx.measureText(plain).width, fontSize * 1.4);
  ctx.fillText(plain, at.x, at.y + fontSize * 0.7);
};

/** A program: letters of one width, so that its lines stand under each other as they were set in. */
const CODE_FONT = '"JetBrains Mono", ui-monospace, "DejaVu Sans Mono", Menlo, Consolas, monospace';
/** How wide one of its letters is, for a letter height of 1. */
export const CODE_EM = 0.6;
const codeFont = (px: number, bold = false) => `${bold ? 600 : 500} ${px}px ${CODE_FONT}`;
export const codeSize = (text: string, px: number): { w: number; h: number } => {
  const lines = text.split('\n');
  return { w: Math.max(...lines.map((l) => l.length), 4) * px * CODE_EM, h: lines.length * px * 1.32 };
};

let codeLetters: Promise<unknown> | true | null = null;
/** The canvas does not wait for a font by itself: once it is here, the board is drawn again. */
function whenCodeLetters(onLoad?: () => void): void {
  if (codeLetters === true || typeof document === 'undefined' || !document.fonts) return;
  codeLetters ??= Promise.all([500, 600].map((w) => document.fonts.load(`${w} 24px "JetBrains Mono"`, 'Αλγόριθμος abc 123'))).catch(() => undefined).then(() => { codeLetters = true; });
  if (onLoad) void codeLetters.then(onLoad);
}

const lightOf = (hex: string): number | null => { const m = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex); return m ? (0.3 * parseInt(m[1], 16) + 0.59 * parseInt(m[2], 16) + 0.11 * parseInt(m[3], 16)) / 255 : null; };
const isGrey = (hex: string): boolean => { const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return Math.max(...v) - Math.min(...v) < 48; };
/** In plain ink its words have their own colours, on white paper and on a dark board; in a colour that was asked for, all of it has that one. */
function codeColours(ink: string): { key: string; text: string; note: string } {
  const light = lightOf(ink);
  if (light !== null && isGrey(ink) && light < 0.35) return { key: '#1d4ed8', text: '#15803d', note: '#64748b' };
  if (light !== null && isGrey(ink) && light > 0.8) return { key: '#93c5fd', text: '#86efac', note: '#cbd5e1' };
  return { key: ink, text: ink, note: ink };
}

function drawCode(ctx: CanvasRenderingContext2D, item: TextElement, lang: ProgramLang, onLoad?: () => void): void {
  whenCodeLetters(onLoad);
  const px = item.fontSize, cell = px * CODE_EM, colours = codeColours(item.color);
  ctx.textBaseline = 'top';
  item.text.split('\n').forEach((line, row) => {
    let col = 0;
    for (const piece of piecesOf(line, lang)) {
      ctx.fillStyle = piece.as ? colours[piece.as] : item.color;
      ctx.font = codeFont(px, piece.as === 'key' || item.fontWeight === 'bold');
      // Signs the font may lack (←, ≤) come from another one, with another width: each starts at its own place.
      for (const part of piece.s.split(/([^\p{L}\p{N}\p{M} -~]+)/u)) {
        // «>=» stays the two signs that are typed: these letters would draw them as one.
        const signs = /[^\p{L}\p{N}\p{M}\s]{2}/u.test(part) ? [...part] : [part];
        for (const s of signs) {
          if (s.trim()) ctx.fillText(s, item.x + col * cell, item.y + row * px * 1.32);
          col += s.length;
        }
      }
    }
  });
}

function drawText(ctx: CanvasRenderingContext2D, item: TextElement, onLoad?: () => void): void {
  ctx.save();
  if (item.code) {
    drawCode(ctx, item, item.code, onLoad);
    ctx.restore();
    return;
  }
  ctx.font = `${item.fontWeight === 'bold' ? '700' : '500'} ${item.fontSize}px "Plus Jakarta Sans", "Manrope", system-ui, sans-serif`;
  ctx.textBaseline = 'top';
  const lines = item.text.split('\n');
  const lineHeight = item.fontSize * 1.32;

  if (item.boxColor) {
    const paper = STICKY_PAPER[item.boxColor] || STICKY_PAPER.amber;
    const textW = Math.max(...lines.map((l) => (lineHasMath(l) ? richLineSize(ctx, l, item.fontSize).w : ctx.measureText(l).width)), item.fontSize * 4);
    const boxW = textW + STICKY_PADDING * 2;
    const boxH = lines.length * lineHeight + STICKY_PADDING * 2 - (lineHeight - item.fontSize);
    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 42, 0.14)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = paper.fill;
    ctx.beginPath();
    ctx.roundRect(item.x, item.y, boxW, boxH, 12);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = paper.border;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(item.x, item.y, boxW, boxH, 12);
    ctx.stroke();
    // Accent tab along the top edge
    ctx.fillStyle = paper.border;
    ctx.beginPath();
    ctx.roundRect(item.x + 14, item.y - 3, Math.min(56, boxW - 28), 6, 3);
    ctx.fill();
    const ink = item.color && item.color !== '#ffffff' ? item.color : paper.ink;
    ctx.fillStyle = ink;
    lines.forEach((line, idx) => {
      const ly = item.y + STICKY_PADDING + idx * lineHeight;
      if (lineHasMath(line)) drawRichLine(ctx, line, item.x + STICKY_PADDING, ly, item, ink, onLoad);
      else ctx.fillText(line, item.x + STICKY_PADDING, ly);
    });
    ctx.restore();
    return;
  }

  ctx.fillStyle = item.color;
  lines.forEach((line, idx) => {
    if (lineHasMath(line)) drawRichLine(ctx, line, item.x, item.y + idx * lineHeight, item, item.color, onLoad);
    else ctx.fillText(line, item.x, item.y + idx * lineHeight);
  });
  ctx.restore();
}

function drawImageElement(
  ctx: CanvasRenderingContext2D,
  item: ImageElement,
  onImageLoad?: () => void
): void {
  const img = getCachedImage(item.dataUrl, onImageLoad);
  ctx.save();
  if (img) {
    ctx.drawImage(img, item.x, item.y, item.width, item.height);
  } else {
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(item.x, item.y, item.width, item.height);
    ctx.strokeStyle = '#cbd5e1';
    ctx.strokeRect(item.x, item.y, item.width, item.height);
  }
  ctx.restore();
}

/**
 * Formulas are drawn as typeset images (MathML inside an SVG), so snapshots, handouts and
 * exports show the formula rather than its LaTeX source. Browsers that won't let such an image
 * into an exportable canvas keep the plain-text fallback.
 */
type MathImage = { img: HTMLImageElement; w: number; h: number };
const mathImages = new Map<string, MathImage | 'loading' | 'failed'>();
let mathImagesOk: boolean | null = null;

function mathKey(el: MathElement): string {
  return `${el.latex}\u0000${el.label || ''}\u0000${el.color}\u0000${el.fontSize}`;
}

function mathSvg(el: MathElement, w: number, h: number): string {
  const size = Math.max(14, Math.round(el.fontSize * 0.9));
  const label = el.label
    ? `<div style="font:700 12px system-ui,sans-serif;letter-spacing:.02em;color:#4f46e5;margin-bottom:2px">${escapeHtml(el.label)}</div>`
    : '';
  const body = latexToHtml(el.latex, { display: false, output: 'mathml' });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><foreignObject width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml" style="box-sizing:border-box;width:${w}px;height:${h}px;padding:8px 14px;display:flex;flex-direction:column;justify-content:center;color:${escapeHtml(el.color || '#1e1b4b')};font-size:${size}px;font-family:'Latin Modern Math','STIX Two Math','Cambria Math',serif">${label}<div>${body}</div></div></foreignObject></svg>`;
}

function loadSvg(svg: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('math image failed'));
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  });
}

/** Once per page load: can an SVG-with-MathML image go into a canvas that we later export? */
async function canExportMathImages(): Promise<boolean> {
  if (mathImagesOk !== null) return mathImagesOk;
  try {
    const img = await loadSvg(
      '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><foreignObject width="20" height="20"><div xmlns="http://www.w3.org/1999/xhtml">x</div></foreignObject></svg>'
    );
    const c = document.createElement('canvas');
    c.width = 20;
    c.height = 20;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    ctx.getImageData(0, 0, 1, 1);
    mathImagesOk = true;
  } catch {
    mathImagesOk = false;
  }
  return mathImagesOk;
}

function requestMathImage(el: MathElement, onLoad?: () => void): Promise<void> {
  const key = mathKey(el);
  if (mathImages.has(key)) return Promise.resolve();
  mathImages.set(key, 'loading');
  return canExportMathImages()
    .then(async (ok) => {
      if (!ok) throw new Error('unsupported');
      const b = getElementBounds(el);
      const img = await loadSvg(mathSvg(el, Math.round(b.w), Math.round(b.h)));
      mathImages.set(key, { img, w: b.w, h: b.h });
      onLoad?.();
    })
    .catch(() => {
      mathImages.set(key, 'failed');
    });
}

/** Typesets the formulas on a slide before an off-screen render (handouts, exports). */
export async function preloadMathImages(elements: BoardElement[]): Promise<void> {
  const jobs: Promise<void>[] = [];
  const ctx = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null;
  for (const el of elements) {
    if (el.kind === 'math') jobs.push(requestMathImage(el));
    if (el.kind === 'diagram' && ctx) {
      const sc = Math.min(el.width / Math.max(1, el.layout.width), el.height / Math.max(1, el.layout.height));
      for (const p of el.layout.prims) {
        if (p.t !== 'label' || !lineHasMath(p.text)) continue;
        const item = { fontSize: Math.max(8, p.size * sc), fontWeight: p.bold ? 'bold' : undefined } as TextElement;
        jobs.push(loadRichLine(ctx, p.text, item, p.c || el.color || '#1e293b'));
      }
    }
    if (el.kind === 'text' && el.code) {
      whenCodeLetters();
      if (codeLetters && codeLetters !== true) jobs.push(codeLetters.then(() => undefined));
    } else if (el.kind === 'text' && ctx) {
      const color = el.boxColor ? (el.color && el.color !== '#ffffff' ? el.color : (STICKY_PAPER[el.boxColor] || STICKY_PAPER.amber).ink) : el.color;
      for (const line of el.text.split('\n')) if (lineHasMath(line)) jobs.push(loadRichLine(ctx, line, el, color));
    }
  }
  await Promise.all(jobs);
}

function drawMath(ctx: CanvasRenderingContext2D, item: MathElement, onLoad?: () => void): void {
  const cached = mathImages.get(mathKey(item));
  if (cached && typeof cached === 'object') {
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.strokeStyle = '#c7d2fe';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(item.x, item.y, cached.w, cached.h, 12);
    ctx.fill();
    ctx.stroke();
    ctx.drawImage(cached.img, item.x, item.y, cached.w, cached.h);
    ctx.restore();
    return;
  }
  if (!cached && typeof document !== 'undefined') void requestMathImage(item, onLoad);
  drawMathFallback(ctx, item);
}

function drawMathFallback(ctx: CanvasRenderingContext2D, item: MathElement): void {
  ctx.save();
  const boxW = Math.min(700, Math.max(220, item.latex.length * 10 + 48));
  const boxH = 62;
  ctx.fillStyle = 'rgba(238, 242, 255, 0.92)';
  ctx.strokeStyle = '#818cf8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(item.x, item.y, boxW, boxH, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = item.color || '#1e1b4b';
  ctx.font = `600 ${Math.min(24, item.fontSize)}px "JetBrains Mono", monospace`;
  ctx.textBaseline = 'middle';
  ctx.fillText(item.latex, item.x + 16, item.y + boxH / 2, boxW - 32);
  ctx.restore();
}

export function drawBoardElement(
  ctx: CanvasRenderingContext2D,
  el: BoardElement,
  opts?: { onImageLoad?: () => void; skipMathCanvasText?: boolean }
): void {
  if (el.kind === 'stroke') {
    drawStroke(ctx, el);
  } else if (el.kind === 'shape') {
    drawShape(ctx, el);
  } else if (el.kind === 'text') {
    drawText(ctx, el, opts?.onImageLoad);
  } else if (el.kind === 'image') {
    drawImageElement(ctx, el, opts?.onImageLoad);
  } else if (el.kind === 'math' && !opts?.skipMathCanvasText) {
    drawMath(ctx, el, opts?.onImageLoad);
  } else if (el.kind === 'diagram') {
    drawDiagramElement(ctx, el, diagramRichLine, opts?.onImageLoad);
  }
}

export function hitTestElement(el: BoardElement, pt: Point, radius = 18): boolean {
  if (el.kind === 'stroke') {
    const r = radius + el.width / 2;
    return el.points.some((p) => Math.hypot(p.x - pt.x, p.y - pt.y) <= r);
  }
  if (el.kind === 'shape') {
    const minX = Math.min(el.x1, el.x2) - radius;
    const maxX = Math.max(el.x1, el.x2) + radius;
    const minY = Math.min(el.y1, el.y2) - radius;
    const maxY = Math.max(el.y1, el.y2) + radius;
    if (pt.x < minX || pt.x > maxX || pt.y < minY || pt.y > maxY) return false;
    if (el.shapeType === 'line' || el.shapeType === 'arrow') {
      const lenSq = (el.x2 - el.x1) ** 2 + (el.y2 - el.y1) ** 2;
      if (lenSq === 0) return Math.hypot(pt.x - el.x1, pt.y - el.y1) <= radius;
      const t = Math.max(
        0,
        Math.min(1, ((pt.x - el.x1) * (el.x2 - el.x1) + (pt.y - el.y1) * (el.y2 - el.y1)) / lenSq)
      );
      const projX = el.x1 + t * (el.x2 - el.x1);
      const projY = el.y1 + t * (el.y2 - el.y1);
      return Math.hypot(pt.x - projX, pt.y - projY) <= radius;
    }
    return true;
  }
  if (el.kind === 'image') {
    return (
      pt.x >= el.x &&
      pt.x <= el.x + el.width &&
      pt.y >= el.y &&
      pt.y <= el.y + el.height
    );
  }
  const b = getElementBounds(el);
  return pt.x >= b.x - 10 && pt.x <= b.x + b.w + 10 && pt.y >= b.y - 10 && pt.y <= b.y + b.h + 10;
}

/** Approximate axis-aligned bounds in board coordinates (used by Select, snapping & layout). */
/**
 * Board size of a typeset formula, as the overlay draws it: KaTeX at 0.72 × fontSize (× 1.21 em),
 * plus the padding and the label, which keep their size on the screen (so they take more of a small board).
 */
/** The name over a formula as wide as its letters are, on a board at its usual size. */
function labelWidth(label: string): number {
  const ctx = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
  if (!ctx) return label.length * 10;
  ctx.font = '600 15.7px "Plus Jakarta Sans", "Manrope", system-ui, sans-serif';
  return ctx.measureText(label).width * 1.05 + 4;
}
const labelWidths = new Map<string, number>();
export function mathBoxSize(el: MathElement): { w: number; h: number } {
  const em = (el.fontSize || 28) * 0.72 * 1.21;
  const size = formulaEms(el.latex);
  let label = el.label ? labelWidths.get(el.label) : 0;
  if (label === undefined) {
    label = labelWidth(el.label!);
    // Before the letters have arrived they are measured with others.
    if (typeof document === 'undefined' || document.fonts?.status === 'loaded') labelWidths.set(el.label!, label);
  }
  label = Math.min(label, 700);
  const w = Math.min(1100, Math.max(70, size.w * em * 1.03 + 42, label + 42));
  const h = size.h * em + 27 + (el.label ? 26 : 0);
  return { w: Math.round(w), h: Math.round(h) };
}

/** Where one word of a text really is, measured in the letters it is drawn with. */
export function wordBoxes(el: TextElement, said: string): SelectionRect[] {
  const ctx = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
  if (el.code) return wordPlaces(el.text, said).map((p) => ({ x: el.x + p.start * el.fontSize * CODE_EM, y: el.y + p.line * el.fontSize * 1.32, w: (p.end - p.start) * el.fontSize * CODE_EM, h: el.fontSize * 1.1 }));
  if (!ctx) return [];
  ctx.font = `${el.fontWeight === 'bold' ? '700' : '500'} ${el.fontSize}px "Plus Jakarta Sans", "Manrope", system-ui, sans-serif`;
  const lines = el.text.split('\n'), pad = el.boxColor ? STICKY_PADDING : 0, step = el.fontSize * 1.32;
  const wide = (s: string) => (lineHasMath(s) ? richLineSize(ctx, s, el.fontSize).w - el.fontSize : ctx.measureText(s).width);
  return wordPlaces(el.text, said).map((p) => {
    const x = wide(lines[p.line].slice(0, p.start));
    return { x: el.x + pad + x, y: el.y + pad + p.line * step, w: wide(lines[p.line].slice(0, p.end)) - x, h: el.fontSize * 1.1 };
  });
}

/** The same as getElementBounds, but as wide as the letters really are: for a frame or a line drawn close around them. */
export function drawnBounds(el: BoardElement): SelectionRect {
  const b = getElementBounds(el), ctx = el.kind !== 'text' || el.boxColor || el.code || typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
  if (!ctx || el.kind !== 'text' || el.text.split('\n').some(lineHasMath)) return b;
  ctx.font = `${el.fontWeight === 'bold' ? '700' : '500'} ${el.fontSize}px "Plus Jakarta Sans", "Manrope", system-ui, sans-serif`;
  return { ...b, w: Math.max(...el.text.split('\n').map((l) => ctx.measureText(l).width)) };
}

export function getElementBounds(el: BoardElement): SelectionRect {
  if (el.kind === 'stroke') {
    if (el.points.length === 0) return { x: 0, y: 0, w: 0, h: 0 };
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of el.points) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    const pad = el.width / 2;
    return { x: minX - pad, y: minY - pad, w: maxX - minX + pad * 2, h: maxY - minY + pad * 2 };
  }
  if (el.kind === 'shape') {
    const pad = el.shapeType === 'arrow' || el.shapeType === 'double_arrow' ? Math.max(8, el.width * 2) : el.width / 2;
    const x = Math.min(el.x1, el.x2) - pad;
    const y = Math.min(el.y1, el.y2) - pad;
    return { x, y, w: Math.abs(el.x2 - el.x1) + pad * 2, h: Math.abs(el.y2 - el.y1) + pad * 2 };
  }
  if (el.kind === 'image') {
    return { x: el.x, y: el.y, w: el.width, h: el.height };
  }
  if (el.kind === 'math') return { x: el.x, y: el.y, ...mathBoxSize(el) };
  if (el.kind === 'diagram') return diagramBounds(el);
  if (el.code) return { x: el.x, y: el.y, ...codeSize(el.text, el.fontSize) };
  const lines = el.text.split('\n');
  const maxLen = Math.max(...lines.map(seenLength), 4);
  const textW = maxLen * el.fontSize * 0.56;
  const textH = lines.length * el.fontSize * 1.32;
  if (el.boxColor) {
    // The paper of a short word is drawn no narrower than this.
    return { x: el.x, y: el.y, w: Math.max(textW, el.fontSize * 4) + STICKY_PADDING * 2, h: textH + STICKY_PADDING * 2 };
  }
  return { x: el.x, y: el.y, w: textW, h: textH };
}

/** Returns a copy of the element shifted by (dx, dy) board pixels. */
export function translateElement<T extends BoardElement>(el: T, dx: number, dy: number): T {
  if (el.kind === 'stroke') {
    return { ...el, points: el.points.map((p) => ({ x: p.x + dx, y: p.y + dy })) } as T;
  }
  if (el.kind === 'shape') {
    return { ...el, x1: el.x1 + dx, y1: el.y1 + dy, x2: el.x2 + dx, y2: el.y2 + dy } as T;
  }
  return { ...el, x: el.x + dx, y: el.y + dy } as T;
}

const RELATION = /^[=≈<>≤≥≠]$/u;
const NUMBER = /^[(=≈-]?\d+(?:[.,]\d+)?$/u;
const UNIT = /^(?:[kmMcμn]?(?:m|g|s|N|J|W|V|A|Pa|Hz|C|T|F|L|mol)|Ω|K|rad|atm|bar|°C|€|h|min)(?:[²³]|[/·](?:s|m|kg|mol|L|h|C|K)[²³]?)*[.,;:)]*$/u;

/** The pieces a line may break between: «γ = 90°» and «2 m/s» stay whole when they are short. */
function unbroken(words: string[], most: number): string[] {
  const out: string[] = [];
  let last = '';
  for (const word of words) {
    const goesOn = !!last && (RELATION.test(word) || RELATION.test(last) || (NUMBER.test(last) && UNIT.test(word)));
    if (goesOn && out[out.length - 1].length + 1 + word.length <= most) out[out.length - 1] += ' ' + word;
    else out.push(word);
    last = word;
  }
  return out;
}

/** Approximate per-character width used to wrap AI text onto the board. */
export function wrapTextToWidth(text: string, fontSize: number, maxWidth: number): string {
  const maxChars = Math.max(8, Math.floor(maxWidth / (fontSize * 0.52)));
  const out: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of unbroken(para.match(/(?:\$(?!\s)[^$\n]*?(?<!\s)\$(?!\d)|\S)+/g) ?? [], Math.min(18, Math.floor(maxChars * 0.6)))) {
      if (!line) {
        line = word;
      } else if (seenLength(line + ' ' + word) <= maxChars) {
        line += ' ' + word;
      } else {
        out.push(line);
        line = word;
      }
    }
    out.push(line);
  }
  return out.join('\n');
}

export function extractTextInRect(elements: BoardElement[], rect?: SelectionRect): string {
  const texts: Array<{ x: number; y: number; text: string; approxW: number; approxH: number }> = [];
  for (const el of elements) {
    if (el.kind === 'text') {
      const lines = el.text.split('\n');
      texts.push({
        x: el.x,
        y: el.y,
        text: el.text,
        approxW: el.code ? codeSize(el.text, el.fontSize).w : Math.max(...lines.map(seenLength), 4) * el.fontSize * 0.56,
        approxH: lines.length * el.fontSize * 1.32,
      });
    } else if (el.kind === 'diagram') {
      const b = diagramBounds(el);
      const words = shownPrims(el).flatMap((p) => (p.t === 'label' ? [richTextToPlain(p.text)] : []));
      texts.push({ x: b.x, y: b.y, text: words.join(' · '), approxW: b.w, approxH: b.h });
    } else if (el.kind === 'math') {
      texts.push({
        x: el.x,
        y: el.y,
        text: el.label ? `${el.label}: ${el.latex}` : el.latex,
        approxW: 480,
        approxH: 70,
      });
    }
  }

  const matching = rect
    ? texts.filter(
        (t) =>
          !(
            t.x + t.approxW < rect.x ||
            t.x > rect.x + rect.w ||
            t.y + t.approxH < rect.y ||
            t.y > rect.y + rect.h
          )
      )
    : texts;
  // As it is read, from the top, and not in the order in which it was written.
  const row = (t: { y: number }) => Math.round(t.y / 24);
  return [...matching].sort((a, b) => row(a) - row(b) || a.x - b.x).map((t) => t.text).join('\n');
}
