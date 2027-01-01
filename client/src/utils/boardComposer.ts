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
import { STICKY_PADDING, SelectionRect, codeSize, getElementBounds, mathBoxSize, wrapTextToWidth } from './canvasRenderer';
import { t } from '../i18n';

const MARGIN = 36;
const GAP = 12;

function uid(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

function intersects(a: SelectionRect, b: SelectionRect): boolean {
  return !(a.x + a.w < b.x || b.x + b.w < a.x || a.y + a.h < b.y || b.y + b.h < a.y);
}

const PAPER = (el: BoardElement) => el.kind === 'image' && el.width * el.height > BOARD_WIDTH * BOARD_HEIGHT * 0.45;

/** What is on the slide, with a little air around each item. Full-slide imported images count as paper, not content. */
export function takenSpace(elements: BoardElement[]): SelectionRect[] {
  return elements.filter((el) => !PAPER(el)).map((el) => {
    const b = getElementBounds(el);
    return { x: b.x - 10, y: b.y - 10, w: b.w + 20, h: b.h + 20 };
  });
}

/** Cards pinned on a slide (experiments, timers) as plain rectangles, so nothing is written under them. */
export function cardsOnSlide(widgets: Array<{ id: string; pageId?: string; x: number; y: number; width: number; height: number }> | undefined, pageId: string): BoardElement[] {
  return (widgets || [])
    .filter((w) => w.pageId === pageId)
    .map((w) => ({ id: w.id, kind: 'shape', shapeType: 'rect', x1: w.x, y1: w.y, x2: w.x + w.width, y2: w.y + w.height, color: '', width: 0, createdAt: 0 }));
}

/** The place of a card, from the box that stood for it. */
export const cardBox = (el: BoardElement): { x: number; y: number; width: number; height: number } => {
  const b = getElementBounds(el);
  return { x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.w), height: Math.round(b.h) };
};
/** A card made bigger or smaller about its middle: never past the slide, never too small to use. */
export function cardSized(w: { x: number; y: number; width: number; height: number }, size: 'small' | 'normal' | 'large' | 'bigger' | 'smaller'): { x: number; y: number; width: number; height: number } {
  const want = { bigger: 1.25, smaller: 0.8, large: 1520 / w.width, normal: 1040 / w.width, small: 620 / w.width }[size];
  const least = Math.max(360 / w.width, 260 / w.height), most = Math.min((BOARD_WIDTH - 40) / w.width, (BOARD_HEIGHT - 30) / w.height);
  const f = size === 'smaller' || size === 'small' ? Math.min(1, Math.max(want, least)) : Math.max(Math.min(1, most), Math.min(want, most));
  // «Πιο μεγάλο»: first as large as fits above the live panel; said again, over all of the slide.
  const seen = (UNDER_PANEL.y - 8) / w.height;
  if (size === 'bigger' && f > seen && seen > 1.03) {
    const [width, height] = [Math.round(w.width * seen), Math.round(w.height * seen)];
    if (width <= BOARD_WIDTH - 40) return { x: Math.round(Math.max(0, Math.min(BOARD_WIDTH - width, w.x + (w.width - width) / 2))), y: 4, width, height };
  }
  const [width, height] = [Math.round(w.width * f), Math.round(w.height * f)];
  const within = (at: number, length: number, all: number) => Math.round(Math.max(0, Math.min(all - length, at)));
  const x = within(w.x + (w.width - width) / 2, width, BOARD_WIDTH), y = within(w.y + (w.height - height) / 2, height, BOARD_HEIGHT);
  const hides = f > 1 && x < PANEL_RIGHT && w.y + w.height <= UNDER_PANEL.y && height <= UNDER_PANEL.y - 8;
  return { x, y: hides ? Math.min(y, UNDER_PANEL.y - 4 - height) : y, width, height };
}

/** A card made larger, clear of what it did not cover before: moved a little, or grown as much as there is room for. */
export function cardGrown(card: { x: number; y: number; width: number; height: number }, big: { x: number; y: number; width: number; height: number }, others: BoardElement[]): { x: number; y: number; width: number; height: number } {
  const touches = (b: { x: number; y: number; width: number; height: number }, o: SelectionRect) => b.x < o.x + o.w && o.x < b.x + b.width && b.y < o.y + o.h && o.y < b.y + b.height;
  const beside = others.filter((el) => !touches(card, getElementBounds(el)));
  if (big.width <= card.width || !beside.some((el) => touches(big, getElementBounds(el)))) return big;
  for (const part of [1, 0.75, 0.5, 0.3]) {
    const f = 1 + (big.width / card.width - 1) * part, [width, height] = [Math.round(card.width * f), Math.round(card.height * f)];
    const at = f > 1.03 ? findOpenSpot(beside, width, height, { x: card.x + (card.width - width) / 2, y: card.y + (card.height - height) / 2 }) : null;
    if (at) return { ...at, width, height };
  }
  return big;
}

const inBoard = (w: number, h: number, at: Point): Point => ({
  x: Math.round(Math.max(MARGIN / 2, Math.min(BOARD_WIDTH - w - MARGIN / 2, at.x))),
  y: Math.round(Math.max(MARGIN / 2, Math.min(BOARD_HEIGHT - h - MARGIN / 2, at.y))),
});
const middle = (w: number, h: number): Point => ({ x: (BOARD_WIDTH - w) / 2, y: (BOARD_HEIGHT - h) / 2 });

/**
 * A place of size w×h on the slide, as near as possible to `preferred` (its top left corner; the
 * middle of the slide when not given). When there is no room it is the spot that covers the least.
 */
export function findOpenArea(elements: BoardElement[], w: number, h: number, preferred?: Point): Point {
  const free = findOpenSpot(elements, w, h, preferred);
  if (free) return free;
  const taken = takenSpace(elements);
  let best = inBoard(w, h, preferred ?? middle(w, h));
  let least = Infinity;
  for (let x = MARGIN / 2; x + w <= BOARD_WIDTH - MARGIN / 2; x += 40) {
    for (let y = MARGIN / 2; y + h <= BOARD_HEIGHT - MARGIN / 2; y += 30) {
      const covered = taken.reduce((sum, o) => sum + Math.max(0, Math.min(x + w, o.x + o.w) - Math.max(x, o.x)) * Math.max(0, Math.min(y + h, o.y + o.h) - Math.max(y, o.y)), 0);
      if (covered < least) {
        least = covered;
        best = { x: Math.round(x), y: Math.round(y) };
      }
    }
  }
  return best;
}

/** Like findOpenArea, but returns null instead of overlapping existing work. */
export function findOpenSpot(elements: BoardElement[], w: number, h: number, preferred?: Point, seen = false, avoid: Array<{ x: number; y: number; w: number; h: number }> = []): Point | null {
  if (w > BOARD_WIDTH - MARGIN || h > BOARD_HEIGHT - MARGIN) return null;
  const taken = [...takenSpace(elements), ...(seen ? [UNDER_PANEL] : []), ...avoid];
  const free = (x: number, y: number) => !taken.some((o) => intersects({ x, y, w, h }, o));
  const goal = inBoard(w, h, preferred ?? middle(w, h));
  if (free(goal.x, goal.y)) return goal;
  // Besides a grid, the places right beside what is there: a tight gap is found exactly.
  const xs = new Set<number>([goal.x]);
  const ys = new Set<number>([goal.y]);
  for (let x = MARGIN / 2; x <= BOARD_WIDTH - w - MARGIN / 2; x += 25) xs.add(Math.round(x));
  for (let y = MARGIN / 2; y <= BOARD_HEIGHT - h - MARGIN / 2; y += 25) ys.add(Math.round(y));
  if (taken.length <= 60) {
    for (const o of taken) {
      for (const x of [Math.ceil(o.x + o.w + 1), Math.floor(o.x - w - 1)]) if (x >= MARGIN / 2 && x <= BOARD_WIDTH - w - MARGIN / 2) xs.add(x);
      for (const y of [Math.ceil(o.y + o.h + 1), Math.floor(o.y - h - 1)]) if (y >= MARGIN / 2 && y <= BOARD_HEIGHT - h - MARGIN / 2) ys.add(y);
    }
  }
  let best: Point | null = null;
  let nearest = Infinity;
  for (const x of xs) {
    for (const y of ys) {
      const d = (x - goal.x) ** 2 + (y - goal.y) ** 2;
      if (d < nearest && free(x, y)) {
        nearest = d;
        best = { x, y };
      }
    }
  }
  return best;
}

/**
 * Where the next line goes: under the last thing written, in line with it, like a teacher writes.
 * The first one goes near the top, in the middle. Null when the slide has no room.
 */
export function nextLineSpot(elements: BoardElement[], w: number, h: number, isWritten: (el: BoardElement) => boolean): Point | null {
  const last = elements.filter((el) => (el.kind === 'text' || el.kind === 'math') && isWritten(el)).reduce<BoardElement | null>((m, el) => (!m || el.createdAt >= m.createdAt ? el : m), null);
  if (!last) {
    const first = findOpenSpot(elements, w, h, { x: (BOARD_WIDTH - w) / 2, y: 84 }, true);
    // Notes fill the top already: under their last line, not squeezed in at the edge above them.
    return (first?.y !== 84 && elements.some((el) => el.kind === 'text' || el.kind === 'math') && nextLineSpot(elements, w, h, () => true)) || first;
  }
  const b = getElementBounds(last);
  const under = { x: b.x, y: b.y + b.h + 22 };
  // Never back above it: the answer would stand over its question. Beside it is a new column.
  const above = [{ x: 0, y: 0, w: b.x + b.w, h: b.y }];
  // The column is full: the next one starts at the top again, beside it.
  const hidden = under.y + h > UNDER_PANEL.y && under.x < PANEL_RIGHT;
  if (hidden || under.y + h > BOARD_HEIGHT - MARGIN / 2) return findOpenSpot(elements, w, h, { x: b.x + b.w + 48, y: 84 }, true, above);
  return findOpenSpot(elements, w, h, under, true, above);
}

interface LaidOutItem {
  height: number;
  /** A heading, or a line that says what the formula after it is: stays with what comes after it. */
  keep?: boolean;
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
 * Lays a Copilot answer out as board elements and places the group in genuinely open space, as near
 * the middle as it can (or a preferred anchor such as a lasso selection). Narrower layouts are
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

/** The live lesson's panel stands over the bottom left corner: a column that starts there stops above it. */
const UNDER_THE_PANEL = 92;
export const PANEL_RIGHT = 620;
/** The corner behind that panel: words put there cannot be read (`findOpenSpot` with `seen` keeps off it). */
export const UNDER_PANEL = { x: 0, y: 780, w: PANEL_RIGHT, h: BOARD_HEIGHT - 780 };
/** On a large screen the panel, which keeps its own size, stands higher on the slide: where it is drawn right now. */
export function seePanel(top: number | null): void {
  UNDER_PANEL.y = top === null ? 780 : Math.round(Math.max(640, Math.min(780, top)));
  UNDER_PANEL.h = BOARD_HEIGHT - UNDER_PANEL.y;
}

/** Several formulas on one line («a = b, \quad c = d») that do not fit the column stand one under the other. */
export function formulasApart(latex: string, colW: number): string[] {
  const wide = (s: string) => mathBoxSize({ id: '', kind: 'math', x: 0, y: 0, latex: s, color: '', fontSize: 24, createdAt: 0 }).w > colW;
  if (!wide(latex) || /\\begin|\\left/.test(latex)) return [latex];
  const parts: string[] = [''];
  let depth = 0;
  for (const bit of latex.split(/(\\q?quad(?![A-Za-z])|[{}])/)) {
    if (/^\\q?quad$/.test(bit) && !depth) { parts.push(''); continue; }
    depth += bit === '{' ? 1 : bit === '}' ? -1 : 0;
    parts[parts.length - 1] += bit;
  }
  const said = parts.map((p) => p.replace(/^(?:\\[,;:!]|[\s,;])+|(?:\\[,;:!]|[\s,;])+$/g, '')).filter(Boolean);
  return said.length > 1 && said.every((p) => p.includes('=')) ? said : [latex];
}

/**
 * Notes for the whole class to read: as large as fits, in up to three columns, with real formula
 * sizes. Null when the slide has no room for them at a size that reads well.
 * `column`: one column of this width, beside a page of the book.
 */
export function composeNotes(notes: { title: string; blocks: CopilotResponse['blocks'] }, existing: BoardElement[], color: string, column?: number, largest = 24): BoardElement[] | null {
  const ink = color === '#ffffff' ? '#0f172a' : color;
  const sizes: Array<[number, number, number]> = column ? [24, 22, 20, 18, 16, 15].filter((size) => size <= largest).map((size) => [size, column, 1]) : existing.length ? [[22, 700, 2], [20, 640, 2], [18, 560, 2], [18, 460, 3]] : [[26, 740, 2], [24, 740, 2], [22, 740, 2], [20, 740, 2], [19, 490, 3], [17, 490, 3], [15, 490, 3]];
  // Clear of the panel at any size first; under it only when nothing else fits.
  for (const [size, colW, most, under] of [UNDER_THE_PANEL, 0].flatMap((u) => sizes.map((s) => [...s, u] as const))) {
    const blocks = notes.blocks.flatMap((b) => (b.type === 'math' ? formulasApart(b.content, colW).map((content) => ({ ...b, content })) : [b]));
    const items: LaidOutItem[] = blocks.map((block, i) => {
      if (block.type === 'math') {
        const el: MathElement = { id: uid('math'), kind: 'math', x: 0, y: 0, latex: block.content, color: '#1e1b4b', fontSize: Math.max(24, Math.round(size * 1.3)), createdAt: Date.now() }; // below 24 the page draws it larger than its measured box
        while (mathBoxSize(el).w > colW && el.fontSize > 14) el.fontSize -= 2;
        return { height: mathBoxSize(el).h, build: (x, y) => ({ ...el, x, y }) };
      }
      if (block.code) {
        let px = size;
        while (codeSize(block.content, px).w > colW && px > 12) px -= 1;
        return { height: codeSize(block.content, px).h, build: (x, y) => ({ id: uid('txt'), kind: 'text', x, y, text: block.content, color: ink, fontSize: px, code: block.code, createdAt: Date.now() }) };
      }
      if (block.type === 'heading') return { ...textItem(block.content, { fontSize: size + 4, bold: true, color: '#4338ca', maxWidth: colW }), keep: true };
      const keep = (blocks[i + 1]?.type === 'math' || !!blocks[i + 1]?.code) && (/:\s*$/.test(block.content) || (block.type === 'text' && block.content.length < 160));
      return { ...textItem(block.type === 'bullet' ? `• ${block.content}` : block.content, { fontSize: size, color: ink, maxWidth: colW }), keep };
    });
    const titleSize = size + 10;
    // The columns start under the title, so on an empty slide it may go past its own column.
    const title = textItem(notes.title, { fontSize: titleSize, bold: true, color: ink, maxWidth: column || existing.length ? colW : (BOARD_WIDTH + colW) / 2 - MARGIN });
    const gap = Math.round(size * 0.6);
    const roomH = BOARD_HEIGHT - MARGIN * 2 - title.height - gap;
    const columns: LaidOutItem[][] = [[]];
    let h: number = under;
    items.forEach((item, i) => {
      let with_ = item.height;
      for (let j = i; items[j].keep && items[j + 1]; j++) with_ += items[j + 1].height + gap;
      if (h + with_ > roomH && columns[columns.length - 1].length) {
        columns.push([]);
        const x = (BOARD_WIDTH - most * (colW + 36) + 36) / 2 + (columns.length - 1) * (colW + 36);
        h = x < PANEL_RIGHT ? under : 0;
      }
      columns[columns.length - 1].push(item);
      h += item.height + gap;
    });
    if (columns.length > most) continue;
    const totalH = title.height + gap + Math.max(...columns.map((c) => c.reduce((sum, it) => sum + it.height + gap, 0)));
    const totalW = columns.length * colW + (columns.length - 1) * 36;
    const spot = findOpenSpot(existing, totalW, Math.min(totalH, BOARD_HEIGHT - MARGIN * 2), { x: column ? MARGIN : (BOARD_WIDTH - totalW) / 2, y: MARGIN });
    if (!spot) continue;
    const out = [title.build(spot.x, spot.y)];
    columns.forEach((col, c) => {
      let y = spot.y + title.height + gap;
      for (const item of col) {
        out.push(item.build(Math.round(spot.x + c * (colW + 36)), Math.round(y)));
        y += item.height + gap;
      }
    });
    return out;
  }
  return null;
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
