import { BOARD_HEIGHT, BOARD_WIDTH, type BoardElement, type CopilotBlock, type DiagramElement, TextElement, type Point, type VoiceAction } from '@shared/types';
import { layoutDiagram } from '@shared/diagram/layout';
import type { PlotChange } from '@shared/diagram/plot';
import type { DiagramLayout, DiagramSpec, GraphSpec } from '@shared/diagram/types';
import { formulaKey } from '@shared/mathText';
import { seenLength } from '@shared/diagram/bounds';
import { composeNotes, findOpenSpot, PANEL_RIGHT, UNDER_PANEL } from './boardComposer';
import { getElementBounds } from './canvasRenderer';
import { drawnWith, type Instrument } from './instruments';

/**
 * Where Lumina puts what she makes, and how a graph on the board is added to. Pure functions: the
 * teacher's screen only sends what comes out of them.
 */

/** The largest a drawing is made, and how far it may shrink before it gets a slide of its own. */
const MOST = { w: 1240, h: 640, scale: 1.35 };
const LEAST = 0.55;

export interface Placed {
  x: number;
  y: number;
  scale: number;
}

/** A flowchart has many words in it: from the top of the board to its foot. */
export const FLOWCHART_MOST = { scale: 1.1, w: 1480, h: 840 };

/** A drawing as large as reads well, as near as possible to the middle of what is shown. Null: no room for it. */
export function placeDrawing(layout: { width: number; height: number }, taken: BoardElement[], center: Point, most: typeof MOST = MOST): Placed | null {
  const full = Math.min(most.scale, most.w / Math.max(1, layout.width), most.h / Math.max(1, layout.height));
  let behind: Placed | null = null;
  const written = taken.filter((el) => el.kind === 'text' || el.kind === 'math').length > 3;
  for (const f of [1, 0.9, 0.8, 0.7, 0.6, 0.5]) {
    const scale = full * f;
    // Squeezed between many lines it is too small to be read: a slide of its own is better.
    if ((scale < LEAST && f < 1) || (written && f < 0.7 && layout.width * scale < 460)) break;
    const [w, h] = [layout.width * scale + 24, layout.height * scale + 24];
    const goal = { x: center.x - w / 2, y: center.y - h / 2 };
    const at = findOpenSpot(taken, w, h, goal);
    if (!at) continue;
    // Its last line would stand behind the live panel: beside the panel, or a little smaller above it.
    const clear = at.x < PANEL_RIGHT && at.y + h > UNDER_PANEL.y + 20 ? findOpenSpot(taken, w, h, goal, true) : at;
    if (clear) return { x: clear.x + 12, y: clear.y + 12, scale };
    behind ??= { x: at.x + 12, y: at.y + 12, scale };
    if (f <= 0.8) break;
  }
  return behind;
}

/** A line of writing broken to fit the board, and the room it takes. */

const wordsOf = (text: string): string[] => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/[\p{L}\d]+/gu) || [];
/** Details of an experiment that only name the unit of the book: no value in them, and no word of what was said (compared by its start, for the endings of Greek). */
export function onlyNamesUnit(details: string, heard: string): boolean {
  if (!heard.trim()) return false;
  const rest = wordsOf(details.replace(/(?:ενότητ|κεφάλαι|παράγραφ|section|unit|chapter|§)\S*\s*[\d.]+/giu, ' '));
  const heardWords = wordsOf(heard).filter((h) => h.length >= 4);
  return !rest.some((w) => /\d/.test(w) || (w.length >= 4 && heardWords.some((h) => h.slice(0, 5) === w.slice(0, 5))));
}

/** «Γράψε από κάτω», "write it below the graph": the item it goes under. */
export function overWhich(heard: string, elements: BoardElement[], touchedId?: string): BoardElement | undefined {
  const t = heard.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const last = (kind?: string) => elements.filter((el) => !kind || el.kind === kind).pop();
  if (/(?:κατω απο|below|beneath|underneath|under) (?:το |την |τη |αυτο |the |this |that )*(?:γραφημα|διαγραμμα|σχημα|σχεδιο|γραφικη|graph|diagram|drawing|plot|figure)/u.test(t)) return last('diagram');
  if (!/(?:απο κατω|αποκατω)(?! απο)|κατω απο αυτο|(?:below|beneath|underneath)(?: it| this| that)?(?=[.!?,]?$| (?:write|how|what|the answer))|under (?:it|this|that)(?!\p{L})/u.test(t)) return undefined;
  return elements.find((el) => el.id === touchedId) ?? last();
}

/** Right under an item. Low on the board it keeps clear of the live panel, which stands at the left. */
export function underSpot(elements: BoardElement[], over: BoardElement, w: number, h: number): Point | null {
  let b = getElementBounds(over);
  // Under a heading: under what was written below it so far, each line where the one before it begins.
  if (over.kind === 'text' || over.kind === 'math') {
    for (let more = true; more; ) {
      const next = elements.find((el) => (el.kind === 'text' || el.kind === 'math') && el.id !== over.id && ((n) => Math.abs(n.x - b.x) < 24 && n.y >= b.y + b.h - 4 && n.y < b.y + b.h + 34)(getElementBounds(el)));
      more = Boolean(next);
      if (next) { const n = getElementBounds(next); b = { ...n, x: b.x }; }
    }
  }
  const y = b.y + b.h + 14;
  const x = over.kind === 'text' || over.kind === 'math' ? b.x : b.x + (b.w - w) / 2;
  if (y + h > UNDER_PANEL.y && w > BOARD_WIDTH - 24 - PANEL_RIGHT) return null;
  const clear = y + h > UNDER_PANEL.y ? Math.max(x, PANEL_RIGHT) : x;
  const at = findOpenSpot(elements, w, h, { x: Math.max(24, Math.min(BOARD_WIDTH - 24 - w, clear)), y }, true);
  return at && at.y >= b.y + b.h && at.y < y + 60 ? at : null;
}

/** No room under a drawing: right beside it, where it still reads as belonging to it. */
export function besideSpot(elements: BoardElement[], over: BoardElement, w: number, h: number): Point | null {
  if (over.kind === 'text' || over.kind === 'math') return null;
  const b = getElementBounds(over);
  if (h > b.h) return null;
  // At its right, else at its left.
  for (const x of [b.x + b.w + 24, b.x - w - 24]) {
    if (x < 24 || x + w > BOARD_WIDTH - 24) continue;
    const at = findOpenSpot(elements, w, h, { x, y: b.y + (b.h - h) / 2 }, true);
    if (at && Math.abs(at.x - x) < 60 && (at.x >= b.x + b.w || at.x + w <= b.x) && at.y >= b.y && at.y + h <= b.y + b.h) return at;
  }
  return null;
}

/** The text in lines as long as the room at the right and at the left of the item, the largest letters first. */
export function sideWays(item: BoardElement, text: string, size: VoiceAction['size']): Array<ReturnType<typeof writtenSize>> {
  const b = getElementBounds(item), rooms = [...new Set([BOARD_WIDTH - 24 - (b.x + b.w + 24), b.x - 48].map(Math.floor))].sort((x, y) => y - x);
  return [30, 26, 24, 22].flatMap((px) => rooms.map((w) => Math.floor((w - 24) / (px * 0.56))).filter((long) => long >= 14).map((long) => writtenSize(text, size, Math.min(46, long), px)));
}

/** Where a formula stands beside an item when its explanation comes next: the two as one column, level with the item's middle. Null: no side has room for both. */
export function withItsWords(elements: BoardElement[], item: BoardElement, w: number, h: number, text: string, size: VoiceAction['size']): Point | null {
  const b = getElementBounds(item);
  for (const right of [true, false]) for (const px of [30, 26, 24]) {
    const room = Math.floor(right ? BOARD_WIDTH - 24 - (b.x + b.w + 24) : b.x - 48), long = Math.floor((room - 24) / (px * 0.56));
    if (long < 14 || w > room) continue;
    const made = writtenSize(text, size, Math.min(46, long), px), all = h + 6 + made.h, wide = Math.max(w, made.w);
    if (all > BOARD_HEIGHT - 48) continue;
    const x = right ? b.x + b.w + 24 : b.x - 24 - wide, y = Math.max(24, Math.min(b.y + (b.h - all) / 2, BOARD_HEIGHT - 24 - all)), at = findOpenSpot(elements, wide, all, { x, y }, true);
    if (at && Math.abs(at.x - x) < 20 && at.y < b.y + b.h && at.y + all > b.y) return at;
  }
  return null;
}

/** The explanation of a formula written beside an item in the same breath: under it, at the same side. Null: no room there. */
export function underItsFormula(elements: BoardElement[], item: BoardElement, formula: BoardElement, text: string, size: VoiceAction['size']): (ReturnType<typeof writtenSize> & { at: Point }) | null {
  const b = getElementBounds(item), f = getElementBounds(formula), right = f.x >= b.x + b.w - 1, room = Math.floor(right ? BOARD_WIDTH - 24 - f.x : b.x - 24 - f.x);
  if (!right && f.x + f.w > b.x + 1) return null;
  for (const px of [30, 26, 24]) {
    const long = Math.floor((room - 24) / (px * 0.56));
    if (long < 14) continue;
    const made = writtenSize(text, size, Math.min(46, long), px), goal = { x: f.x, y: f.y + f.h + 6 }, at = findOpenSpot(elements, made.w, made.h, goal, true);
    if (at && Math.abs(at.x - goal.x) < 20 && at.y >= goal.y - 6 && at.y < goal.y + 40) return { ...made, at };
  }
  return null;
}

/** «Δίπλα στον κύκλο», "under the picture": at that side of that very item. Null: no room there. */
export function nearSpot(elements: BoardElement[], item: BoardElement, side: VoiceAction['side'], w: number, h: number): Point | null {
  const b = getElementBounds(item);
  if (side === 'under') return underSpot(elements, item, w, h);
  if (side === 'over' && item.kind === 'shape' && /line|arrow/.test(item.shapeType)) {
    // Along the line, not above the highest end of a slanted one: over its middle, or at the side of a steep one.
    const dx = Math.abs(item.x2 - item.x1), dy = Math.abs(item.y2 - item.y1), mx = (item.x1 + item.x2) / 2, my = (item.y1 + item.y2) / 2, steep = dy > dx;
    const x = steep ? mx + (h / 2) * (dx / dy) + 14 : mx - w / 2, y = steep ? my - h / 2 : my - (w / 2) * (dy / Math.max(dx, 1)) - h - 10;
    const at = x < 12 || y < 12 ? null : findOpenSpot(elements.filter((e) => e.id !== item.id), w, h, { x: Math.round(x), y: Math.round(y) }, true);
    return at && Math.abs(at.x - x) < 24 && Math.abs(at.y - y) < 24 ? at : null;
  }
  if (side === 'over') {
    const x = Math.max(24, Math.min(BOARD_WIDTH - 24 - w, item.kind === 'text' || item.kind === 'math' ? b.x : b.x + (b.w - w) / 2)), y = b.y - h - 14;
    const at = y < 12 ? null : findOpenSpot(elements, w, h, { x, y }, true);
    return at && at.y + h <= b.y && at.y > y - 60 && Math.abs(at.x - x) < 120 ? at : null;
  }
  // Level with its middle, or with its top when the text is the taller one. At its right, else at its left.
  for (const x of [b.x + b.w + 24, b.x - w - 24]) {
    if (x < 24 || x + w > BOARD_WIDTH - 24) continue;
    const y = h > b.h + 40 ? b.y : b.y + (b.h - h) / 2, at = findOpenSpot(elements, w, h, { x, y: Math.max(24, y) }, true);
    if (at && Math.abs(at.x - x) < 60 && (at.x >= b.x + b.w || at.x + w <= b.x) && at.y < b.y + b.h && at.y + h > b.y) return at;
  }
  return null;
}

/** «Γράψε δίπλα τους τύπους», "write the formula next to it". */
export const asksBeside = (heard: string): boolean =>
  /(?<!\p{L})(?:διπλα|στο πλαι)(?!\p{L})|\b(?:beside|next to|alongside)\b/u.test(heard.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase());

/** The first of the lines that go with a drawing: at its side, level with its top, the others under it. Null: no drawing, or no room there. */
export function columnBeside(elements: BoardElement[], w: number, h: number): Point | null {
  const drawing = elements.filter((el) => el.kind === 'diagram' || el.kind === 'image').pop();
  if (!drawing) return null;
  const b = getElementBounds(drawing), y = Math.max(40, b.y);
  for (const x of [b.x + b.w + 40, b.x - 40 - w]) {
    if (x < 24 || x + w > BOARD_WIDTH - 24) continue;
    const at = findOpenSpot(elements, w, h, { x, y }, true);
    if (at && Math.abs(at.x - x) < 80 && at.y >= y - 1 && at.y < b.y + b.h) return at;
  }
  return null;
}

/** The lines the words come in: their own, and «1) … 2) …» each on a line of its own. */
export function paragraphs(text: string): string[] {
  const own = text.trim().split(/\s*\n\s*/).filter(Boolean);
  if (own.length > 1) return own;
  const marks = [...(own[0] ?? '').matchAll(/(?<=^|[^=+*/^<>≈−-]\s)(\d{1,2})[).](?=\s+\p{L})/gu)];
  if (marks.length < 2 || marks.some((m, i) => Number(m[1]) !== i + 1)) return own;
  const cuts = [0, ...marks.map((m) => m.index!).filter((i) => i > 0), own[0].length];
  return cuts.slice(0, -1).map((c, i) => own[0].slice(c, cuts[i + 1]).trim());
}
/** A word; a formula with spaces in it is one, or its two halves stand on two lines with their dollar signs. */
const WORD = /(?:\$[^$\n]*\$|[\S\u00a0])+/g;
/** «2 N», «10 m/s²»: a number and its unit. */
const UNIT = /(?<=\d) (?=(?:[kKmcMμnG]?(?:N|J|W|V|A|K|Ω|Hz|Pa|g|m|s|L|l|mol|M|C|T|F|H|eV)|°C|h|min|%|€)[²³]?(?:[/·][kmc]?(?:g|m|s|L|mol|K|C|h|A|N)[²³]?)*(?![\p{L}\d]))/gu;
/** «2x − 2», «½ · 6 · 8»: between two short terms. */
const SIGN = /(?<=(?:^|[\s(])(?:[\d.,²³√½⁄/₀-₉()']|\p{L}(?!\p{L}{2})){1,6}) ([−+·×÷]) (?=(?:[\d.,²³√½⁄/₀-₉()']|\p{L}(?!\p{L}{2})){1,6}[:;]?(?:\s|$))/gu;
/** What is held together must still fit in a line: cut before its signs of equality, then anywhere. */
const LONGEST = 18;
const held = (long: number) => (chunk: string) => {
  const most = Math.min(LONGEST, long);
  if (chunk.length <= most) return chunk;
  // «E = (√3/4) · 4²» | «= 4√3 cm²»: as much as fits before each cut, so that no letter is left alone at the end of a line.
  const parts = chunk.split(/\u00a0(?=[=≈<>≤≥⇒])/).reduce<string[]>((out, p) => (out.length && out[out.length - 1].length + 1 + p.length <= most ? [...out.slice(0, -1), `${out[out.length - 1]}\u00a0${p}`] : [...out, p]), []);
  return parts.map((c) => (c.length <= most ? c : c.replace(/\u00a0/g, ' '))).join(' ');
};
/** «φ = 30°», «[2, +∞)»: their spaces are not where a line may end. */
const together = (part: string, long: number) => part.split(/(\$[^$\n]*\$)/).map((p, i) => (i % 2 ? p : p
  .replace(/[([][^()[\]\s]{1,8}, [^()[\]\s]{1,8}[)\]]/g, (pair) => pair.replace(' ', '\u00a0'))
  .replace(/(?<=(?:^|\s)\S{1,9}) ([=≈<>≤≥]) (?=\S{1,9}(?:\s|$))/g, '\u00a0$1\u00a0')
  .replace(UNIT, '\u00a0').replace(SIGN, '\u00a0$1\u00a0').replace(/\S*\u00a0[\S\u00a0]*/g, held(long)))).join('');
export function writtenSize(text: string, size: VoiceAction['size'], long = 46, small?: number): { lines: string[]; fontSize: number; w: number; h: number } {
  const parts = paragraphs(text);
  // A list whose points end in one word alone on a line: a little wider lines, when that ends it.
  if (long === 46 && small === undefined && parts.length > 2) for (const wider of [46, 50, 54, 58]) {
    const now = linesOf(parts, wider);
    if (!now.some((own) => own.length > 1 && !own[own.length - 1].includes(' '))) { long = wider; break; }
  }
  const lines = linesOf(parts, long).flat();
  lines.forEach((l, i) => { lines[i] = l.replace(/\u00a0/g, ' '); });
  const fontSize = small ?? (size === 'large' ? 48 : size === 'small' ? 22 : lines.length > 4 ? 26 : 32);
  return { lines, fontSize, w: Math.min(1500, Math.max(...lines.map(seenLength)) * fontSize * 0.56 + 24), h: lines.length * fontSize * 1.3 + 24 };
}
/** Each paragraph in lines of its own. */
const linesOf = (parts: string[], long: number): string[][] => parts.map((part) => {
  const lines: string[] = [];
  (together(part, long).match(WORD) ?? ['']).forEach((word, i) => {
    const last = lines[lines.length - 1];
    if (i && seenLength(last + ' ' + word) <= long) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  });
  return lines;
});

/** Under a heading: lines that end before the edge of the board and before the next column, so the text can begin where the heading does. */
export function underWays(elements: BoardElement[], over: BoardElement, text: string, size: VoiceAction['size']): Array<ReturnType<typeof writtenSize>> {
  if (over.kind !== 'text' && over.kind !== 'math') return [];
  const b = getElementBounds(over);
  const next = elements.filter((e) => e.id !== over.id && (e.kind === 'text' || e.kind === 'math')).map(getElementBounds).filter((n) => n.x > b.x + b.w && n.y + n.h > b.y);
  const room = Math.min(BOARD_WIDTH - 8, ...next.map((n) => n.x)) - 16 - b.x;
  // Many lines would reach down to the live panel and stand to its right: longer lines keep them under the heading.
  const low = (s: { h: number }) => b.x < PANEL_RIGHT && b.y + b.h + 14 + s.h > UNDER_PANEL.y, usual = writtenSize(text, size);
  if (!size && low(usual)) {
    const wide = [[60, 26], [70, 26], [80, 24]].map(([long, px]) => writtenSize(text, size, long, px)).filter((s) => s.w <= room && !low(s)).slice(0, 1);
    if (wide.length) return wide;
  }
  return usual.w <= room ? [] : [30, 26, 24].map((px) => ({ px, long: Math.floor((room - 24) / (px * 0.56)) })).filter((s) => s.long >= 16).map((s) => writtenSize(text, size, Math.min(46, s.long), size === 'large' ? undefined : s.px));
}

/** A formula and what it says, several times over: where each stands. */
export interface Rows { formulas: Map<VoiceAction, Point & { fontSize?: number }>; words: Map<VoiceAction, { at: Point; lines: string[]; fontSize: number }> }
/**
 * «Γράψε τρεις τύπους και εξήγησε τον καθένα»: the formulas one under the other at the left, each with its words beside it,
 * like the rows of a table. Null when the plan writes something else too, or when they do not fit like this.
 */
export function formulaRows(steps: VoiceAction[], sizeOf: (s: VoiceAction) => { w: number; h: number }): Rows | null {
  const plain = (s?: VoiceAction) => Boolean(s && !s.failed && !s.elementId && !s.position), formula = (s?: VoiceAction) => plain(s) && s!.kind === 'write_formula' && Boolean(s!.latex), words = (s?: VoiceAction) => plain(s) && !s!.code && s!.kind === 'write_on_board' && Boolean(s!.text?.trim());
  const from = steps.findIndex(formula), pairs: Array<[VoiceAction, VoiceAction]> = [];
  let i = from;
  for (; i >= 0 && formula(steps[i]) && words(steps[i + 1]); i += 2) pairs.push([steps[i], steps[i + 1]]);
  const head = words(steps[from - 1]) ? steps[from - 1] : undefined, others = steps.filter((s) => s !== head && !pairs.some((p) => p.includes(s)));
  if (pairs.length < 2 || others.some((s) => isDrawing(s) || /^(?:write_|add_|make_table|open_lab|open_book)/.test(s.kind)) || (head && head.text!.length > 90)) return null;
  const sizes = pairs.map(([f]) => sizeOf(f)), left = 60, x = left + Math.max(...sizes.map((s) => s.w)) + 44, room = BOARD_WIDTH - 40 - x;
  if (room < 480) return null;
  for (const px of [32, 28, 24]) {
    const told = pairs.map(([, s]) => writtenSize(s.text!, s.size, Math.min(64, Math.floor((room - 24) / (px * 0.56))), px)), title = head ? writtenSize(head.text!, 'large', 54, 40) : null;
    const tall = told.map((s, n) => Math.max(s.h, sizes[n].h)), all = tall.reduce((a, b) => a + b, 0), top = title ? 48 + title.h + 12 : 72, gap = Math.min(44, (770 - top - all) / (pairs.length - 1));
    if (gap < 16) continue;
    const rows: Rows = { formulas: new Map(), words: new Map() };
    if (head && title) rows.words.set(head, { at: { x: left, y: 48 }, lines: title.lines, fontSize: title.fontSize });
    let y = top;
    pairs.forEach(([f, s], n) => {
      rows.formulas.set(f, { x: left, y: Math.round(y + (tall[n] - sizes[n].h) / 2) });
      rows.words.set(s, { at: { x, y: Math.round(y + (tall[n] - told[n].h) / 2 + 12) }, lines: told[n].lines, fontSize: px });
      y += tall[n] + gap;
    });
    return rows;
  }
  return null;
}

/** A plan that only writes: an exercise with its solution, a law with its formula. Its texts and formulas belong together. */
export function writesOnly(steps: VoiceAction[]): boolean {
  return steps.length > 1 && steps.every((s) => !s.failed && !s.code && !s.elementId && !s.position && ((s.kind === 'write_on_board' && Boolean(s.text?.trim())) || (s.kind === 'write_formula' && Boolean(s.latex?.trim()))));
}
/**
 * All that such a plan writes as one column, from larger letters to smaller, for a place where it fits whole. Written one
 * by one, the last formula of a solution went to a slide of its own.
 */
export function asOneColumn(steps: VoiceAction[], sizeOf: (s: VoiceAction, px: number) => { w: number; h: number }): Array<{ w: number; h: number; at: (p: Point) => Rows }> {
  return ([[30, 30, 34], [40, 26, 30], [46, 24, 28], [52, 22, 26], [58, 20, 24], [66, 18, 22]] as const).map(([long, px, formula]) => {
    let y = 0, w = 0;
    const rows = steps.map((s) => {
      const text = s.kind === 'write_on_board' ? writtenSize(s.text!.trim(), s.size, long, px) : null, size = text ?? sizeOf(s, formula), top = y;
      y += size.h + (text ? 2 : 12);
      w = Math.max(w, size.w);
      return { s, text, top };
    });
    return {
      w, h: y,
      at: (p) => {
        const out: Rows = { formulas: new Map(), words: new Map() };
        for (const { s, text, top } of rows) {
          const at = { x: Math.round(p.x), y: Math.round(p.y + top) };
          if (text) out.words.set(s, { at, lines: text.lines, fontSize: text.fontSize });
          else out.formulas.set(s, { ...at, fontSize: formula });
        }
        return out;
      },
    };
  });
}

/** Words long enough to need a side of the slide of their own. */
const LONG = 90;
const isDrawing = (s: VoiceAction): boolean => /^(?:draw_diagram|visualise|organise|plot)$/.test(s.kind) && !s.failed && !s.elementId && !s.position;
const isTelling = (s: VoiceAction): boolean => !s.failed && !s.code && !s.elementId && !s.position && (s.kind === 'write_notes' || (s.kind === 'write_on_board' && (s.text ?? '').trim().length > LONG));

/**
 * «Σχεδίασε το μάτι και εξήγησε πώς βλέπει»: a drawing takes the middle of the slide and leaves no room for the words. They
 * are written first, in a column at the left, and the drawing takes the rest, so that both are on the same slide.
 */
export function wordsFirst(steps: VoiceAction[], heard = ''): VoiceAction[] {
  if (/(?:κατω|below|beneath|under)/u.test(heard.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()) || steps.some((s) => s.elementId === 'new')) return steps;
  // «… και γράψε δίπλα …» with no other place said: beside it is this column, wherever the AI put the words.
  if (asksBeside(heard) && !/(?:πανω|αριστερ|δεξι|κεντρο)|\b(?:above|left|right|top|bottom|cent(?:er|re))\b/u.test(heard.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase())) steps = steps.map((s) => (s.position && !s.elementId ? { ...s, position: undefined } : s));
  const at = steps.findIndex((s, i) => isDrawing(s) && steps[i + 1] && isTelling(steps[i + 1]));
  return at < 0 ? steps : [...steps.slice(0, at), steps[at + 1], steps[at], ...steps.slice(at + 2)];
}
/** Whether the drawing these words go with is the next step. */
export const drawingToCome = (steps: VoiceAction[], step: VoiceAction): boolean => { const i = steps.indexOf(step); return i >= 0 && isTelling(step) && Boolean(steps[i + 1] && isDrawing(steps[i + 1])); };

/** Words in a column at the left of the slide, clear of the live panel. Null: too many of them, or no room there. */
export function leftColumn(elements: BoardElement[], text: string, size: VoiceAction['size']): { lines: string[]; fontSize: number; at: Point } | null {
  for (const s of [writtenSize(text, size, 40, 30), writtenSize(text, size, 46, 26), writtenSize(text, size, 54, 22)]) {
    const at = s.h <= 690 ? findOpenSpot(elements, s.w, s.h, { x: 40, y: Math.max(60, 400 - s.h / 2) }, true) : null;
    if (at && at.x <= 60) return { lines: s.lines, fontSize: s.fontSize, at };
  }
  return null;
}
/** The same for a page of notes: one column, never in letters too small for the last desk. */
export const COLUMN = 640;
export function columnNotes(notes: Parameters<typeof composeNotes>[0], existing: BoardElement[], color: string, width = COLUMN, largest?: number): BoardElement[] | null {
  const made = composeNotes(notes, existing, color, width, largest);
  return made && made.every((el) => el.kind !== 'text' || (el.fontSize >= 18 && el.x <= 60)) ? made : null;
}

/** Where the drawing begins when words have the left of the slide. */
const RIGHT_SIDE = 744;
/** The same drawing moved to the right, a little smaller if it must be, to leave the left of the slide for words about it. Null: it would get too small, or something else is there. */
export function setAside(el: DiagramElement, elements: BoardElement[]): DiagramElement | null {
  const room = BOARD_WIDTH - 24 - RIGHT_SIDE, f = Math.min(1, room / el.width, 800 / el.height);
  if (f < 0.6 && el.layout.width * LEAST > room) return null;
  const [width, height] = [Math.round(el.width * f), Math.round(el.height * f)];
  const y = Math.round(Math.max(24, Math.min(BOARD_HEIGHT - 24 - height, el.y + (el.height - height) / 2)));
  const at = findOpenSpot(elements.filter((o) => o.id !== el.id), width, height, { x: RIGHT_SIDE + (room - width) / 2, y });
  return at && at.x >= RIGHT_SIDE ? { ...el, width, height, x: Math.round(at.x), y: Math.round(at.y) } : null;
}

const LINE_GAP = 22;

/** A remark as it was said: on the board it is cut into lines, which a narrower column cuts elsewhere. */
export interface Remark { text: string; size?: VoiceAction['size'] }
/**
 * Remarks said one by one about a drawing made a moment ago: together they are one column at its left, in the order they were
 * said. Each on its own, they took what was free over and under the drawing, and the third went to another slide. Null: no room.
 */
export function remarksBeside(drawing: DiagramElement, before: Array<Remark & { el: TextElement }>, next: Remark, elements: BoardElement[]): { drawing: DiagramElement; before: TextElement[]; next: { lines: string[]; fontSize: number; at: Point } } | null {
  const mine = new Set(before.map((r) => r.el.id)), others = elements.filter((o) => o.id !== drawing.id && !mine.has(o.id));
  const moved = setAside(drawing, [...others, drawing]);
  if (!moved) return null;
  for (const [long, small] of [[40, 30], [46, 26], [54, 22]]) {
    const made = [...before, next].map((r) => writtenSize(r.text, r.size, long, r.size === 'large' ? Math.min(40, small + 8) : small));
    const w = Math.max(...made.map((m) => m.w)), h = made.reduce((sum, m) => sum + m.h, 0) + LINE_GAP * (made.length - 1);
    const at = h <= 690 && w <= RIGHT_SIDE - 50 ? findOpenSpot([...others, moved], w, h, { x: 40, y: Math.max(60, 400 - h / 2) }, true) : null;
    if (!at || at.x > 60) continue;
    let y = at.y;
    const placed = made.map((m) => { const spot = { lines: m.lines, fontSize: m.fontSize, at: { x: at.x, y: Math.round(y) } }; y += m.h + LINE_GAP; return spot; });
    return { drawing: moved, before: before.map((r, i) => ({ ...r.el, text: placed[i].lines.join('\n'), fontSize: placed[i].fontSize, x: placed[i].at.x, y: placed[i].at.y })), next: placed[placed.length - 1] };
  }
  return null;
}

/** The room that lines written to the same part of the slide in one go take together, as one column. */
export function columnSize(steps: VoiceAction[], position: VoiceAction['position']): { w: number; h: number } | null {
  const lines = steps.filter((s) => s.kind === 'write_on_board' && !s.code && s.position === position && s.text?.trim()).map((s) => writtenSize(s.text!, s.size));
  if (lines.length < 2) return null;
  return { w: Math.max(...lines.map((l) => l.w)), h: lines.reduce((sum, l) => sum + l.h, 0) + LINE_GAP * (lines.length - 1) };
}

/** What an instrument draws, beside what is on the slide already; where it stands when there is no room. */
export function drawnApart(it: Instrument, ink: { color: string; width: number }, taken: BoardElement[]): { it: Instrument; made: BoardElement[] } {
  const made = drawnWith(it, ink);
  const boxes = made.map(getElementBounds);
  const [x, y] = [Math.min(...boxes.map((b) => b.x)) - 12, Math.min(...boxes.map((b) => b.y)) - 12];
  const [w, h] = [Math.max(...boxes.map((b) => b.x + b.w)) + 12 - x, Math.max(...boxes.map((b) => b.y + b.h)) + 12 - y];
  const at = findOpenSpot(taken, w, h, { x, y });
  if (!at || (Math.abs(at.x - x) < 1 && Math.abs(at.y - y) < 1)) return { it, made };
  const moved = { ...it, x: Math.round(it.x + at.x - x), y: Math.round(it.y + at.y - y) };
  return { it: moved, made: drawnWith(moved, ink) };
}

/** The middle of the part of the board the teacher sees. */
export function viewCenter(view: { x: number; y: number; w: number; h: number } | undefined): Point {
  if (!view) return { x: BOARD_WIDTH / 2, y: BOARD_HEIGHT / 2 };
  const middle = (from: number, size: number, most: number) => {
    const [a, b] = [Math.max(0, from), Math.min(most, from + size)];
    return b > a ? (a + b) / 2 : most / 2;
  };
  return { x: middle(view.x, view.w, BOARD_WIDTH), y: middle(view.y, view.h, BOARD_HEIGHT) };
}

export type GraphElement = DiagramElement & { spec: GraphSpec };

/** The graph a plot goes on: the one named, else the selected one, the one last worked on, the newest. */
export function graphFor(elements: BoardElement[], pointed: { id?: string; selectedId?: string | null; touchedId?: string }): GraphElement | null {
  const graphs = elements.filter((el): el is GraphElement => el.kind === 'diagram' && el.spec.type === 'graph');
  return (
    [pointed.id, pointed.selectedId, pointed.touchedId].map((id) => (id ? graphs.find((g) => g.id === id) : undefined)).find(Boolean) ??
    graphs.reduce<GraphElement | null>((m, g) => (!m || g.createdAt >= m.createdAt ? g : m), null)
  );
}

/** What was asked, in the words of the plotting tool. */
export function plotChange(a: VoiceAction, color?: string): PlotChange {
  return {
    functions: a.functions,
    points: a.points,
    tangentAt: a.at,
    derivative: a.derivative,
    area: a.area,
    start: a.start,
    end: a.end,
    find: (['roots', 'extrema', 'intersections'] as const).filter((w) => a.find?.some((f) => f.toLowerCase().includes(w.slice(0, 6)))),
    remove: a.remove,
    xMin: a.xMin,
    xMax: a.xMax,
    yMin: a.yMin,
    yMax: a.yMax,
    color,
  };
}

/** Where the axes are in a drawing: the first arrows laid down. */
function axesAt(layout: DiagramLayout): Point | null {
  const arrows = layout.prims.filter((p) => p.t === 'line' && p.arrow === 'end') as Array<{ x1: number; y1: number; x2: number; y2: number }>;
  const x = arrows.find((l) => Math.abs(l.y1 - l.y2) < 0.5);
  const y = arrows.find((l) => Math.abs(l.x1 - l.x2) < 0.5);
  return x && y ? { x: x.x1, y: x.y1 } : null;
}

/** The same drawing with something changed: same item, size and style, and for a graph the axes stay where they were. */
export function redrawn(el: DiagramElement, spec: DiagramSpec, lang: 'el' | 'en', request?: string): DiagramElement {
  const layout = layoutDiagram(spec, { lang });
  const scale = Math.min(el.width / Math.max(1, el.layout.width), BOARD_WIDTH / Math.max(1, layout.width), BOARD_HEIGHT / Math.max(1, layout.height));
  const [before, after] = [axesAt(el.layout), axesAt(layout)];
  const [width, height] = [Math.round(layout.width * scale), Math.round(layout.height * scale)];
  const graph = spec.type === 'graph' && before && after;
  const x = graph ? el.x + (before.x - after.x) * scale : el.x + (el.width - width) / 2;
  const y = graph ? el.y + (before.y - after.y) * scale : el.y + (el.height - height) / 2;
  return {
    ...el,
    x: Math.round(Math.max(0, Math.min(BOARD_WIDTH - width, x))),
    y: Math.round(Math.max(0, Math.min(BOARD_HEIGHT - height, y))),
    width,
    height,
    spec,
    layout,
    request: request ?? el.request,
  };
}

const wordsKey = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ς/g, 'σ').replace(/[^\p{L}\p{N}]+/gu, '');

/** The same words or formula, written by Lumina a moment ago: said twice by the voice session, not wanted twice. */
export function writtenJustNow(elements: BoardElement[], what: { text?: string; latex?: string }, now = Date.now(), within = 25_000): BoardElement | undefined {
  return elements.find(
    (el) =>
      now - el.createdAt < within &&
      /^v(?:tx|math)-/.test(el.id) &&
      ((what.text && el.kind === 'text' && wordsKey(el.text) === wordsKey(what.text)) || (what.latex && el.kind === 'math' && formulaKey(el.latex) === formulaKey(what.latex)))
  );
}

/** Notes without the blocks that are already on the slide. */
export function newNotes(blocks: CopilotBlock[], elements: BoardElement[]): CopilotBlock[] {
  const texts = new Set(elements.flatMap((el) => (el.kind === 'text' ? [wordsKey(el.text)] : [])));
  const formulas = new Set(elements.flatMap((el) => (el.kind === 'math' ? [formulaKey(el.latex)] : [])));
  return blocks.filter((b) => (b.type === 'math' ? !formulas.has(formulaKey(b.content)) : !texts.has(wordsKey(b.content))));
}
