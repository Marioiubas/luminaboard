import { elementBox } from './ai/voiceContext';
import crypto from 'node:crypto';
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  BoardElement,
  BoardPage,
  LiveNotesDoc,
  MathElement,
  ShapeElement,
  TextElement,
} from '../shared/types';

const MARGIN_X = 56;
const COLUMN_GAP = 48;
const COLUMN_W = (BOARD_WIDTH - MARGIN_X * 2 - COLUMN_GAP) / 2;
const HEADER_Y = 34;
const CONTENT_TOP = 112;
const CONTENT_BOTTOM = BOARD_HEIGHT - 34;
const INK = '#0f172a';
const ACCENT = '#4338ca';
const MUTED = '#64748b';

export const LIVE_NOTES_PAGE_TITLE = 'Live notes';

/**
 * Wraps text to a pixel width using an average glyph width. The server has no canvas to measure
 * with, so the factor errs on the wide side (Plus Jakarta Sans averages about 0.52em).
 */
export function wrapToWidth(text: string, fontSize: number, width: number, bold = false): string[] {
  const perChar = fontSize * (bold ? 0.6 : 0.56);
  const maxChars = Math.max(10, Math.floor(width / perChar));
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    if (!line) {
      line = word;
    } else if ((line + ' ' + word).length <= maxChars) {
      line += ' ' + word;
    } else {
      lines.push(line);
      line = word;
    }
    while (line.length > maxChars) {
      lines.push(line.slice(0, maxChars - 1) + '-');
      line = line.slice(maxChars - 1);
    }
  }
  if (line) lines.push(line);
  return lines;
}

type Block =
  | { kind: 'heading'; lines: string[]; fontSize: number }
  | { kind: 'point'; lines: string[]; fontSize: number }
  | { kind: 'formula'; latex: string };

function blockHeight(b: Block): number {
  if (b.kind === 'formula') {
    return (/\\(d?frac|sqrt|sum|int|prod|binom)/.test(b.latex) ? 100 : 72) + 10;
  }
  const lineH = b.fontSize * 1.32;
  return b.lines.length * lineH + (b.kind === 'heading' ? 10 : 8);
}

function buildBlocks(doc: LiveNotesDoc, pointSize: number): Block[] {
  const headingSize = pointSize + 5;
  const blocks: Block[] = [];
  for (const section of doc.sections) {
    blocks.push({
      kind: 'heading',
      lines: wrapToWidth(section.heading, headingSize, COLUMN_W, true),
      fontSize: headingSize,
    });
    for (const point of section.points) {
      const wrapped = wrapToWidth(point, pointSize, COLUMN_W - 26);
      blocks.push({
        kind: 'point',
        lines: wrapped.map((l, i) => (i === 0 ? `•  ${l}` : `    ${l}`)),
        fontSize: pointSize,
      });
    }
    for (const latex of section.formulas) {
      blocks.push({ kind: 'formula', latex });
    }
  }
  return blocks;
}

interface Placed {
  block: Block;
  column: number; // 0,1 on page 0, 2,3 on page 1, ...
  y: number;
  /** A heading that starts a column gets space before it removed. */
}

type Area = { x: number; y: number; w: number; h: number };

/** Writing and drawings the teacher or Lumina put on a notes slide. Pen marks are left out: they mark the notes themselves. */
function addedAreas(page: BoardPage | undefined): Area[] {
  return (page?.elements || [])
    .filter((el) => !el.id.startsWith('ln-') && (el.kind === 'text' || el.kind === 'math' || el.kind === 'diagram' || el.kind === 'image'))
    .flatMap((el) => elementBox(el) ?? []);
}

function place(blocks: Block[], added: Area[][] = []): Placed[] {
  const placed: Placed[] = [];
  let column = 0;
  let y = CONTENT_TOP;
  const columnHeight = CONTENT_BOTTOM - CONTENT_TOP;
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    const gapBefore = b.kind === 'heading' && y > CONTENT_TOP ? 18 : 0;
    let h = blockHeight(b);
    // Keep a heading together with its first item.
    const next = blocks[i + 1];
    const keepWith = b.kind === 'heading' && next && next.kind !== 'heading' ? blockHeight(next) : 0;
    if (y + gapBefore + h + keepWith > CONTENT_BOTTOM && y > CONTENT_TOP) {
      column += 1;
      y = CONTENT_TOP;
    }
    // A single block taller than a column still gets placed; it is clipped visually, never lost.
    h = Math.min(h, columnHeight);
    let start = y === CONTENT_TOP ? y : y + gapBefore;
    // Never over what was put on the slide besides the notes: under it, or in the next column.
    for (let tries = 0; tries < 400; tries++) {
      const x = MARGIN_X + (column % 2) * (COLUMN_W + COLUMN_GAP);
      const need = Math.min(h + keepWith, columnHeight);
      const hit = (added[Math.floor(column / 2)] || []).find((o) => o.x < x + COLUMN_W && o.x + o.w > x && o.y < start + need && o.y + o.h > start);
      if (!hit) break;
      start = hit.y + hit.h + 14;
      if (start + need > CONTENT_BOTTOM) {
        column += 1;
        start = CONTENT_TOP;
      }
    }
    placed.push({ block: b, column, y: start });
    y = start + h;
  }
  return placed;
}

/** Picks the largest point size whose layout fits in as few pages as possible (one if it can). */
function layout(doc: LiveNotesDoc, added: Area[][] = []): { placed: Placed[]; pageCount: number } {
  let best: { placed: Placed[]; pageCount: number } | null = null;
  for (const size of [22, 20, 18]) {
    const placed = place(buildBlocks(doc, size), added);
    const columns = placed.length ? placed[placed.length - 1].column + 1 : 1;
    const pageCount = Math.max(1, Math.ceil(columns / 2));
    if (!best || pageCount < best.pageCount) best = { placed, pageCount };
    if (pageCount === 1) break;
  }
  return best!;
}

function stableId(pageId: string, index: number, kind: string): string {
  return `ln-${pageId.slice(-8)}-${kind}-${index}`;
}

/**
 * Renders the notes onto one or more board pages. Existing notes pages are reused (same ids, same
 * background) so the board updates in place; extra pages are created when the notes grow.
 */
export function renderLiveNotesPages(
  doc: LiveNotesDoc,
  existing: BoardPage[],
  opts: { lessonTitle?: string; now?: number; language?: 'en' | 'el' } = {}
): BoardPage[] {
  const greek = opts.language === 'el';
  const pageTitle = greek ? 'Ζωντανές σημειώσεις' : LIVE_NOTES_PAGE_TITLE;
  const now = opts.now ?? Date.now();
  const { placed, pageCount } = layout(doc, existing.map(addedAreas));
  const pages: BoardPage[] = [];

  for (let p = 0; p < pageCount; p++) {
    const prev = existing[p];
    const pageId = prev?.id || `page-live-${crypto.randomUUID().slice(0, 8)}`;
    const title = p === 0 ? pageTitle : `${pageTitle} (${p + 1})`;
    const elements: BoardElement[] = [];

    const heading = doc.title || opts.lessonTitle || '';
    const headerText: TextElement = {
      id: stableId(pageId, 0, 'title'),
      kind: 'text',
      x: MARGIN_X,
      y: HEADER_Y,
      text: heading ? `${title}: ${heading}` : title,
      color: INK,
      fontSize: 32,
      fontWeight: 'bold',
      createdAt: now,
    };
    const rule: ShapeElement = {
      id: stableId(pageId, 0, 'rule'),
      kind: 'shape',
      shapeType: 'line',
      x1: MARGIN_X,
      y1: HEADER_Y + 56,
      x2: BOARD_WIDTH - MARGIN_X,
      y2: HEADER_Y + 56,
      color: '#c7d2fe',
      width: 3,
      createdAt: now,
    };
    elements.push(headerText, rule);

    if (doc.sections.length === 0 && p === 0) {
      elements.push({
        id: stableId(pageId, 0, 'empty'),
        kind: 'text',
        x: MARGIN_X,
        y: CONTENT_TOP + 8,
        text: greek ? 'Οι σημειώσεις θα εμφανίζονται εδώ καθώς διδάσκετε.' : 'Notes will appear here as you teach.',
        color: MUTED,
        fontSize: 22,
        createdAt: now,
      });
    }

    placed
      .filter((item) => Math.floor(item.column / 2) === p)
      .forEach((item, i) => {
        const x = MARGIN_X + (item.column % 2) * (COLUMN_W + COLUMN_GAP);
        const b = item.block;
        if (b.kind === 'formula') {
          const math: MathElement = {
            id: stableId(pageId, i, 'f'),
            kind: 'math',
            x: x + 20,
            y: item.y,
            latex: b.latex,
            color: '#1e1b4b',
            fontSize: 26,
            createdAt: now,
          };
          elements.push(math);
          return;
        }
        const text: TextElement = {
          id: stableId(pageId, i, b.kind === 'heading' ? 'h' : 'p'),
          kind: 'text',
          x,
          y: item.y,
          text: b.lines.join('\n'),
          color: b.kind === 'heading' ? ACCENT : INK,
          fontSize: b.fontSize,
          fontWeight: b.kind === 'heading' ? 'bold' : 'normal',
          createdAt: now,
        };
        elements.push(text);
      });

    // Keep anything the teacher drew or wrote on the notes slide; only Lumina's own elements are redrawn.
    const teacherAdded = prev ? prev.elements.filter((el) => !el.id.startsWith('ln-')) : [];
    pages.push({
      id: pageId,
      title,
      background: prev?.background || 'white',
      elements: [...elements, ...teacherAdded],
      createdAt: prev?.createdAt || now,
    });
  }
  return pages;
}
