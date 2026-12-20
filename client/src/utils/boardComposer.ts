import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  BoardBackground,
  BoardElement,
  BoardPage,
  CopilotResponse,
  CopilotSlidePlan,
  MathElement,
  Point,
  TextElement,
} from '@shared/types';
import { STICKY_PADDING, SelectionRect, getElementBounds, wrapTextToWidth } from './canvasRenderer';
import { t } from '../i18n';

const MARGIN = 36;
const GAP = 12;

function uid(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

function intersects(a: SelectionRect, b: SelectionRect): boolean {
  return !(a.x + a.w < b.x || b.x + b.w < a.x || a.y + a.h < b.y || b.y + b.h < a.y);
}

/**
 * Finds the first open rectangle of size w×h on the slide, scanning from the right-hand side
 * (teachers usually write on the left). Full-slide imported images count as paper, not content.
 */
export function findOpenArea(elements: BoardElement[], w: number, h: number, preferred?: Point): Point {
  return (
    findOpenSpot(elements, w, h, preferred) || {
      x: Math.max(MARGIN / 2, BOARD_WIDTH - w - MARGIN),
      y: MARGIN,
    }
  );
}

/** Like findOpenArea, but returns null instead of overlapping existing work. */
export function findOpenSpot(elements: BoardElement[], w: number, h: number, preferred?: Point): Point | null {
  const obstacles = elements
    .filter((el) => !(el.kind === 'image' && el.width * el.height > BOARD_WIDTH * BOARD_HEIGHT * 0.45))
    .map((el) => {
      const b = getElementBounds(el);
      return { x: b.x - 10, y: b.y - 10, w: b.w + 20, h: b.h + 20 };
    });
  const fits = (x: number, y: number) =>
    x >= MARGIN / 2 &&
    y >= MARGIN / 2 &&
    x + w <= BOARD_WIDTH - MARGIN / 2 &&
    y + h <= BOARD_HEIGHT - MARGIN / 2 &&
    !obstacles.some((o) => intersects({ x, y, w, h }, o));

  if (preferred) {
    const px = Math.round(Math.min(BOARD_WIDTH - w - MARGIN / 2, Math.max(MARGIN / 2, preferred.x)));
    const py = Math.round(Math.min(BOARD_HEIGHT - h - MARGIN / 2, Math.max(MARGIN / 2, preferred.y)));
    if (fits(px, py)) return { x: px, y: py };
  }

  for (let x = BOARD_WIDTH - w - MARGIN; x >= MARGIN / 2; x -= 40) {
    for (let y = MARGIN; y + h <= BOARD_HEIGHT - MARGIN / 2; y += 30) {
      if (fits(x, y)) return { x, y };
    }
  }
  return null;
}

interface LaidOutItem {
  height: number;
  build: (x: number, y: number) => BoardElement;
}

function textItem(
  text: string,
  opts: { fontSize: number; bold?: boolean; color: string; maxWidth: number; sticky?: TextElement['boxColor'] }
): LaidOutItem {
  const wrapWidth = opts.sticky ? opts.maxWidth - STICKY_PADDING * 2 : opts.maxWidth;
  const wrapped = wrapTextToWidth(text, opts.fontSize, wrapWidth);
  const lines = wrapped.split('\n').length;
  const height = lines * opts.fontSize * 1.32 + (opts.sticky ? STICKY_PADDING * 2 : 0);
  return {
    height,
    build: (x, y) => ({
      id: uid(opts.sticky ? 'stk' : 'txt'),
      kind: 'text',
      x,
      y,
      text: wrapped,
      color: opts.color,
      fontSize: opts.fontSize,
      fontWeight: opts.bold ? 'bold' : 'normal',
      boxColor: opts.sticky,
      createdAt: Date.now(),
    }),
  };
}

function mathItem(latex: string, color: string): LaidOutItem {
  return {
    // Stacked notation (fractions, roots, sums) renders noticeably taller in KaTeX display mode
    height: /\\(d?frac|sqrt|sum|int|prod|binom)/.test(latex) ? 108 : 80,
    build: (x, y) =>
      ({
        id: uid('math'),
        kind: 'math',
        x,
        y,
        latex,
        color,
        fontSize: 28,
        createdAt: Date.now(),
      }) satisfies MathElement,
  };
}

function layoutResponse(response: CopilotResponse, color: string, maxWidth: number): LaidOutItem[] {
  const ink = color === '#ffffff' ? '#0f172a' : color;
  const items: LaidOutItem[] = [textItem(response.title, { fontSize: 26, bold: true, color: ink, maxWidth })];
  let stepNo = 0;
  for (const block of response.blocks) {
    if (block.type === 'heading') {
      items.push(textItem(block.content, { fontSize: 22, bold: true, color: ink, maxWidth }));
    } else if (block.type === 'math') {
      items.push(mathItem(block.content, '#1e1b4b'));
    } else if (block.type === 'step') {
      stepNo += 1;
      const label = /^hint \d+:/i.test(block.content) ? block.content : `${stepNo}. ${block.content}`;
      items.push(textItem(label, { fontSize: 18, color: '#082f49', maxWidth, sticky: 'sky' }));
    } else if (block.type === 'question') {
      items.push(textItem(`? ${block.content}`, { fontSize: 18, color: '#451a03', maxWidth, sticky: 'amber' }));
    } else if (block.type === 'bullet') {
      items.push(textItem(`• ${block.content}`, { fontSize: 18, color: '#0f172a', maxWidth }));
    } else {
      items.push(textItem(block.content, { fontSize: 18, color: '#0f172a', maxWidth }));
    }
  }
  return items;
}

interface ColumnLayout {
  colW: number;
  columns: LaidOutItem[][];
  totalW: number;
  totalH: number;
}

function layoutColumns(response: CopilotResponse, color: string, colW: number): ColumnLayout {
  const items = layoutResponse(response, color, colW);
  const maxColH = BOARD_HEIGHT - MARGIN * 2;
  const columns: LaidOutItem[][] = [[]];
  let colH = 0;
  for (const item of items) {
    const next = colH + item.height + GAP;
    if (next > maxColH && columns[columns.length - 1].length > 0) {
      columns.push([item]);
      colH = item.height + GAP;
    } else {
      columns[columns.length - 1].push(item);
      colH = next;
    }
  }
  const colHeights = columns.map((c) => c.reduce((s, it) => s + it.height + GAP, 0));
  return {
    colW,
    columns,
    totalW: columns.length * colW + (columns.length - 1) * 28,
    totalH: Math.min(maxColH, Math.max(...colHeights)),
  };
}

function buildColumns(layout: ColumnLayout, origin: Point): BoardElement[] {
  const out: BoardElement[] = [];
  layout.columns.forEach((col, ci) => {
    let y = origin.y;
    const x = Math.min(BOARD_WIDTH - layout.colW - 8, origin.x + ci * (layout.colW + 28));
    for (const item of col) {
      out.push(item.build(Math.round(x), Math.round(y)));
      y += item.height + GAP;
    }
  });
  return out;
}

/**
 * Lays a Copilot answer out as board elements and places the group in genuinely open space
 * (beside a preferred anchor such as a lasso selection when possible). Narrower layouts are
 * tried before giving up; `fits: false` means the slide is too crowded and the caller should
 * put the answer on a fresh slide instead of covering the teacher's work.
 */
export function composeResponseOnBoard(
  response: CopilotResponse,
  existing: BoardElement[],
  opts: { color: string; preferred?: Point; columnWidth?: number }
): { elements: BoardElement[]; fits: boolean } {
  const widths = opts.columnWidth ? [opts.columnWidth] : [480, 400, 340];
  let first: ColumnLayout | null = null;
  for (const w of widths) {
    const layout = layoutColumns(response, opts.color, w);
    if (!first) first = layout;
    if (layout.totalW > BOARD_WIDTH - MARGIN) continue;
    const spot = findOpenSpot(existing, layout.totalW, layout.totalH, opts.preferred);
    if (spot) return { elements: buildColumns(layout, spot), fits: true };
  }
  const fallback = first as ColumnLayout;
  return {
    elements: buildColumns(fallback, findOpenArea(existing, Math.min(BOARD_WIDTH - MARGIN, fallback.totalW), fallback.totalH)),
    fits: false,
  };
}

function slideFromPlan(plan: CopilotSlidePlan, index: number, total: number, background: BoardBackground): BoardPage {
  const elements: BoardElement[] = [];
  const now = Date.now();
  elements.push({
    id: uid('txt'),
    kind: 'text',
    x: 96,
    y: 72,
    text: wrapTextToWidth(plan.title, 44, 1300),
    color: '#1e1b4b',
    fontSize: 44,
    fontWeight: 'bold',
    createdAt: now,
  });
  let y = 180;
  for (const bullet of plan.bullets) {
    const text = wrapTextToWidth(`• ${bullet}`, 28, 1200);
    elements.push({
      id: uid('txt'),
      kind: 'text',
      x: 112,
      y,
      text,
      color: '#0f172a',
      fontSize: 28,
      fontWeight: 'normal',
      createdAt: now,
    });
    y += text.split('\n').length * 28 * 1.32 + 22;
  }
  if (plan.formula) {
    elements.push({
      id: uid('math'),
      kind: 'math',
      x: 112,
      y: Math.min(BOARD_HEIGHT - 150, y + 16),
      latex: plan.formula,
      label: t('Key formula'),
      color: '#1e1b4b',
      fontSize: 34,
      createdAt: now,
    });
  }
  elements.push({
    id: uid('txt'),
    kind: 'text',
    x: BOARD_WIDTH - 150,
    y: BOARD_HEIGHT - 56,
    text: `${index + 1} / ${total}`,
    color: '#94a3b8',
    fontSize: 18,
    fontWeight: 'normal',
    createdAt: now,
  });
  return {
    id: uid('page'),
    title: plan.title.slice(0, 48),
    background,
    elements,
    createdAt: now,
  };
}

export function buildSlidesFromPlan(plans: CopilotSlidePlan[], background: BoardBackground = 'white'): BoardPage[] {
  return plans.map((p, i) => slideFromPlan(p, i, plans.length, background));
}

/** A single fresh slide holding the whole Copilot answer (used when the current slide is full). */
export function buildSlideFromResponse(response: CopilotResponse, background: BoardBackground = 'white'): BoardPage {
  const { elements } = composeResponseOnBoard(response, [], {
    color: '#1e1b4b',
    preferred: { x: 64, y: 48 },
    columnWidth: 700,
  });
  return {
    id: uid('page'),
    title: response.title.slice(0, 48),
    background,
    elements,
    createdAt: Date.now(),
  };
}

/** Plain-text export of a Copilot answer for the clipboard. */
export function responseToPlainText(response: CopilotResponse): string {
  let step = 0;
  const lines = [response.title, ''];
  for (const b of response.blocks) {
    if (b.type === 'heading') lines.push('', b.content.toUpperCase());
    else if (b.type === 'bullet') lines.push(`• ${b.content}`);
    else if (b.type === 'step') lines.push(`${++step}. ${b.content}`);
    else if (b.type === 'question') lines.push(`? ${b.content}`);
    else if (b.type === 'math') lines.push(`  ${b.content}`);
    else lines.push(b.content);
  }
  return lines.join('\n');
}
