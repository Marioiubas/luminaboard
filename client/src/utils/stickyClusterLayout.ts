import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  BoardElement,
  BoardPage,
  ClusterGroup,
  ShapeElement,
  StickyColor,
  TextElement,
} from '@shared/types';
import { STICKY_PADDING, STICKY_PAPER, getElementBounds, wrapTextToWidth } from './canvasRenderer';
import { t } from '../i18n';

export const GROUP_PAPERS: StickyColor[] = ['amber', 'sky', 'emerald', 'rose', 'violet'];

/** Darker accent per paper, used for group headings and rules (WCAG AA on white). */
export const GROUP_ACCENT: Record<StickyColor, string> = {
  amber: '#b45309',
  sky: '#0369a1',
  emerald: '#047857',
  rose: '#be123c',
  violet: '#6d28d9',
};

const MARGIN = 36;
const COLUMN_GAP = 14;
const GROUP_GAP = 34;
const NOTE_GAP = 12;
const HEADING_GAP = 14;
const FONT_STEPS = [22, 20, 18, 16, 14];

export function isStickyNote(el: BoardElement): el is TextElement {
  return el.kind === 'text' && Boolean(el.boxColor) && el.text.trim().length > 0;
}

export function collectStickyNotes(elements: BoardElement[]): TextElement[] {
  return elements.filter(isStickyNote);
}

/** Paper colour each group gets when "colour by theme" is on ("Other ideas" stays neutral-ish at the end). */
export function paperForGroup(index: number): StickyColor {
  return GROUP_PAPERS[index % GROUP_PAPERS.length];
}

function makeId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

/** Collapse soft line breaks so a note can be re-wrapped to its new column; keep list lines. */
function normalizeNoteText(text: string): string {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length > 1 && lines.every((l) => /^([-•*·]|\d+[.)])\s+/.test(l))) return lines.join('\n');
  return lines.join(' ');
}

function stickyHeight(text: string, fontSize: number): number {
  const lines = text.split('\n').length;
  return lines * fontSize * 1.32 + STICKY_PADDING * 2;
}

interface PlacedNote {
  note: TextElement;
  text: string;
  col: number;
  y: number;
}

interface GroupPlan {
  cols: number;
  placed: PlacedNote[];
  height: number;
}

function planGroup(notes: TextElement[], cols: number, cellW: number, fontSize: number): GroupPlan {
  const colHeights = new Array(cols).fill(0);
  const wrapW = Math.max(fontSize * 4, (cellW - STICKY_PADDING * 2) * 0.92);
  const placed: PlacedNote[] = notes.map((note) => {
    const text = wrapTextToWidth(normalizeNoteText(note.text), fontSize, wrapW);
    let col = 0;
    for (let c = 1; c < cols; c++) if (colHeights[c] < colHeights[col]) col = c;
    const y = colHeights[col];
    colHeights[col] += stickyHeight(text, fontSize) + NOTE_GAP;
    return { note, text, col, y };
  });
  return { cols, placed, height: Math.max(0, ...colHeights) - NOTE_GAP };
}

export interface ClusterLayoutOptions {
  colorByGroup: boolean;
  /** Top of the area to arrange into (to keep a slide title or prompt visible). */
  top?: number;
}

export interface ClusterLayoutResult {
  /** The same sticky notes (same ids), moved, re-wrapped and optionally recoloured. */
  notes: TextElement[];
  /** New heading text and underline rules, one pair per group. */
  decorations: BoardElement[];
  fits: boolean;
  fontSize: number;
}

/**
 * Lays groups out as labelled columns that fill the slide. Large groups get extra sub-columns,
 * and the font steps down until everything fits below `top`.
 */
export function layoutClusters(
  groups: ClusterGroup[],
  notesById: Map<string, TextElement>,
  opts: ClusterLayoutOptions
): ClusterLayoutResult {
  const usable = groups
    .map((g) => ({ group: g, notes: g.noteIds.map((id) => notesById.get(id)).filter((n): n is TextElement => Boolean(n)) }))
    .filter((g) => g.notes.length > 0);
  const top = Math.max(MARGIN, Math.min(opts.top ?? MARGIN, BOARD_HEIGHT * 0.45));
  const usableW = BOARD_WIDTH - MARGIN * 2;
  const G = usable.length;

  let best: { plans: GroupPlan[]; cellW: number; fontSize: number; headingH: number; fits: boolean } | null = null;

  for (const fontSize of FONT_STEPS) {
    const headingSize = Math.max(16, Math.min(26, fontSize + 4));
    const headingH = headingSize * 1.32 * 2 + HEADING_GAP; // room for a two-line label
    const availH = BOARD_HEIGHT - MARGIN - top - headingH;
    const minCellW = fontSize * 7 + STICKY_PADDING * 2;
    const maxCols = Math.max(G, Math.floor((usableW - (G - 1) * (GROUP_GAP - COLUMN_GAP) + COLUMN_GAP) / (minCellW + COLUMN_GAP)));

    for (let total = G; total <= maxCols; total++) {
      const cellW = (usableW - (G - 1) * GROUP_GAP - (total - G) * COLUMN_GAP) / total;
      if (cellW < minCellW) break;
      const colsPer = usable.map(() => 1);
      let plans = usable.map((g, i) => planGroup(g.notes, colsPer[i], cellW, fontSize));
      for (let extra = total - G; extra > 0; extra--) {
        let tallest = 0;
        plans.forEach((p, i) => {
          if (p.height > plans[tallest].height) tallest = i;
        });
        colsPer[tallest] += 1;
        plans = plans.map((p, i) => (i === tallest ? planGroup(usable[i].notes, colsPer[i], cellW, fontSize) : p));
      }
      const tallestH = Math.max(...plans.map((p) => p.height));
      const fits = tallestH <= availH;
      if (fits) {
        best = { plans, cellW, fontSize, headingH, fits };
        break;
      }
      if (!best || tallestH < Math.max(...best.plans.map((p) => p.height))) {
        best = { plans, cellW, fontSize, headingH, fits: false };
      }
    }
    if (best?.fits) break;
  }

  if (!best) {
    return { notes: [], decorations: [], fits: false, fontSize: FONT_STEPS[0] };
  }

  const { plans, cellW, fontSize, headingH } = best;
  const headingSize = Math.max(16, Math.min(26, fontSize + 4));
  const now = Date.now();
  const notes: TextElement[] = [];
  const decorations: BoardElement[] = [];
  let x = MARGIN;

  plans.forEach((plan, gi) => {
    const { group } = usable[gi];
    const paper = paperForGroup(gi);
    const accent = GROUP_ACCENT[paper];
    const groupW = plan.cols * cellW + (plan.cols - 1) * COLUMN_GAP;
    const label = wrapTextToWidth(`${group.label} (${plan.placed.length})`, headingSize, groupW * 0.95)
      .split('\n')
      .slice(0, 2)
      .join('\n');

    decorations.push({
      id: makeId('cluh'),
      kind: 'text',
      x: Math.round(x),
      y: Math.round(top),
      text: label,
      color: accent,
      fontSize: headingSize,
      fontWeight: 'bold',
      createdAt: now,
    });
    const ruleY = Math.round(top + headingH - HEADING_GAP / 2);
    const rule: ShapeElement = {
      id: makeId('clur'),
      kind: 'shape',
      shapeType: 'line',
      x1: Math.round(x),
      y1: ruleY,
      x2: Math.round(x + groupW),
      y2: ruleY,
      color: accent,
      width: 3,
      createdAt: now,
    };
    decorations.push(rule);

    const bodyTop = top + headingH + 4;
    plan.placed.forEach(({ note, text, col, y }) => {
      const boxColor = opts.colorByGroup ? paper : note.boxColor;
      const wasPaperInk = Object.values(STICKY_PAPER).some((p) => p.ink === note.color);
      notes.push({
        ...note,
        x: Math.round(x + col * (cellW + COLUMN_GAP)),
        y: Math.round(bodyTop + y),
        text,
        fontSize,
        boxColor,
        color: wasPaperInk && boxColor ? STICKY_PAPER[boxColor].ink : note.color,
      });
    });
    x += groupW + GROUP_GAP;
  });

  return { notes, decorations, fits: best.fits, fontSize };
}

/**
 * Where arranged notes can start on the current slide: below a title or prompt sitting in the
 * top band, otherwise at the top margin. Also reports other content the columns would cover.
 */
export function findArrangeTop(elements: BoardElement[], stickyIds: Set<string>): { top: number; overlapsOther: boolean } {
  const others = elements.filter((el) => {
    if (stickyIds.has(el.id)) return false;
    if (el.kind === 'image' && el.width >= BOARD_WIDTH * 0.9 && el.height >= BOARD_HEIGHT * 0.9) return false;
    return true;
  });
  if (others.length === 0) return { top: MARGIN, overlapsOther: false };
  const bottoms = others.map((el) => {
    const b = getElementBounds(el);
    return b.y + b.h;
  });
  const lowest = Math.max(...bottoms);
  if (lowest <= BOARD_HEIGHT * 0.3) return { top: Math.round(lowest + 20), overlapsOther: false };
  return { top: MARGIN, overlapsOther: true };
}

/** A fresh slide holding copies of the grouped notes, leaving the original slide untouched. */
export function buildClusterSlide(
  sourceTitle: string,
  groups: ClusterGroup[],
  notesById: Map<string, TextElement>,
  opts: { colorByGroup: boolean; background: BoardPage['background'] }
): { page: BoardPage; fits: boolean } {
  const copies = new Map<string, TextElement>();
  const remapped = groups.map((g) => ({
    ...g,
    noteIds: g.noteIds
      .map((id) => {
        const original = notesById.get(id);
        if (!original) return '';
        const copy = { ...original, id: makeId('stk') };
        copies.set(copy.id, copy);
        return copy.id;
      })
      .filter(Boolean),
  }));
  const titleEl: TextElement = {
    id: makeId('txt'),
    kind: 'text',
    x: MARGIN,
    y: 26,
    text: t('Themes: {title}', { title: sourceTitle }).slice(0, 80),
    color: '#0f172a',
    fontSize: 30,
    fontWeight: 'bold',
    createdAt: Date.now(),
  };
  const layout = layoutClusters(remapped, copies, { colorByGroup: opts.colorByGroup, top: 86 });
  return {
    page: {
      id: makeId('page'),
      title: t('Themes: {title}', { title: sourceTitle }).slice(0, 60),
      background: opts.background,
      elements: [titleEl, ...layout.decorations, ...layout.notes],
      createdAt: Date.now(),
    },
    fits: layout.fits,
  };
}
