import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  BoardBackground,
  BoardElement,
  ImageElement,
  MathElement,
  Point,
  ShapeElement,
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
  }

  ctx.restore();
}

function drawText(ctx: CanvasRenderingContext2D, item: TextElement): void {
  ctx.save();
  ctx.fillStyle = item.color;
  ctx.font = `${item.fontWeight === 'bold' ? '700' : '500'} ${item.fontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
  ctx.textBaseline = 'top';
  const lines = item.text.split('\n');
  const lineHeight = item.fontSize * 1.32;
  lines.forEach((line, idx) => {
    ctx.fillText(line, item.x, item.y + idx * lineHeight);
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
    drawText(ctx, el);
  } else if (el.kind === 'image') {
    drawImageElement(ctx, el, opts?.onImageLoad);
  } else if (el.kind === 'math' && !opts?.skipMathCanvasText) {
    drawMathFallback(ctx, el);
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
  if (el.kind === 'math') {
    return (
      pt.x >= el.x - 10 &&
      pt.x <= el.x + 560 &&
      pt.y >= el.y - 10 &&
      pt.y <= el.y + 85
    );
  }
  const lines = el.text.split('\n');
  const maxLen = Math.max(...lines.map((l) => l.length), 4);
  const approxW = maxLen * el.fontSize * 0.56;
  const approxH = lines.length * el.fontSize * 1.32;
  return (
    pt.x >= el.x - 10 &&
    pt.x <= el.x + approxW + 10 &&
    pt.y >= el.y - 10 &&
    pt.y <= el.y + approxH + 10
  );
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
        approxW: Math.max(...lines.map((l) => l.length), 4) * el.fontSize * 0.56,
        approxH: lines.length * el.fontSize * 1.32,
      });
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
  return matching.map((t) => t.text).join('\n');
}
