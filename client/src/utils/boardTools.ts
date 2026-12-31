import { BOARD_HEIGHT, BOARD_WIDTH, type BoardElement, type Point, type ShapeElement, type StickyColor, type TextElement, type VoiceAction } from '@shared/types';
import { VOICE_COLOR_HEX } from '@shared/voiceTools';
import { organise } from '@shared/diagram/organise';
import type { DiagramSpec } from '@shared/diagram/types';
import { firstRowShare, rowsOf } from './formulaSize';
import { highlightFor, lineHeight, retextElement, translateElement, type Box } from './voiceBoardOps';
import { findOpenArea, findOpenSpot, UNDER_PANEL } from './boardComposer';
import { STICKY_PAPER, getElementBounds } from './canvasRenderer';
import { brokenAt, headingOf, inColumns, pointsOf, rowsToCover } from '@shared/textLines';

/** Covers, frames, copies and chance: what the teacher's tools and Lumina both use. Pure functions. */

const uid = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 9)}`;

// ---------------------------------------------------------------- covers

export const COVER_FILL = '#e2e8f0';
const COVER_EDGE = '#94a3b8';
export const isCover = (el: BoardElement): el is ShapeElement => el.kind === 'shape' && el.cover === true;

/** A cover over a box, a little larger than what it hides. */
export function coverFor(box: Box, pad = 12): ShapeElement {
  return {
    id: uid('cover'),
    kind: 'shape',
    shapeType: 'rect',
    x1: Math.round(Math.max(0, box.x - pad)),
    y1: Math.round(Math.max(0, box.y - pad)),
    x2: Math.round(Math.min(BOARD_WIDTH, box.x + box.w + pad)),
    y2: Math.round(Math.min(BOARD_HEIGHT, box.y + box.h + pad)),
    color: COVER_EDGE,
    width: 2,
    fillColor: COVER_FILL,
    cover: true,
    createdAt: Date.now(),
  };
}

/** The question and its solution in one item: only the lines after the first are hidden. Null when it has one line. */
export function coverAfterFirstLine(el: BoardElement, box: Box): ShapeElement | null {
  if (el.kind !== 'math' && el.kind !== 'text') return null;
  const rows = el.kind === 'math' ? rowsOf(el.latex).length : el.text.split('\n').length;
  if (rows < 2) return null;
  // A formula has its name above the first line, room around the lines, and lines of different heights.
  const [head, foot] = el.kind === 'math' ? [13 + (el.label ? 26 : 0), 13] : [0, 0];
  const top = head + (box.h - head - foot) * (el.kind === 'math' ? firstRowShare(el.latex) : 1 / rows);
  const cover = coverFor({ ...box, y: box.y + top, h: box.h - top });
  return { ...cover, y1: Math.round(box.y + top + 3) };
}

/** The half or the corner of the slide a place names; without one, all of it. */
export function partOfSlide(position?: VoiceAction['position']): Box {
  const [W, H] = [BOARD_WIDTH, BOARD_HEIGHT];
  if (position === 'center') return { x: W / 4, y: H / 4, w: W / 2, h: H / 2 };
  const has = (side: string) => Boolean(position?.split('-').includes(side));
  const w = has('left') || has('right') ? W / 2 : W;
  const h = has('top') || has('bottom') ? H / 2 : H;
  return { x: has('right') ? W / 2 : 0, y: has('bottom') ? H / 2 : 0, w, h };
}

const boxOf = (s: ShapeElement): Box => ({ x: Math.min(s.x1, s.x2), y: Math.min(s.y1, s.y2), w: Math.abs(s.x2 - s.x1), h: Math.abs(s.y2 - s.y1) });

/** Covers to take away: the one named (or the ones over the item named), the next in reading order, or all. */
export function coversToShow(elements: BoardElement[], ask: { id?: string; box?: Box; which?: 'next' | 'all' }): ShapeElement[] {
  const covers = elements.filter(isCover).sort((a, b) => {
    const [p, q] = [boxOf(a), boxOf(b)];
    // Two lines of small letters are nearer than 40: they are still two lines.
    return Math.abs(p.y - q.y) < Math.min(40, 0.6 * Math.min(p.h, q.h)) ? p.x - q.x : p.y - q.y;
  });
  const named = covers.find((c) => c.id === ask.id);
  if (named) return [named];
  if (ask.box) {
    const { x, y, w, h } = ask.box;
    return covers.filter((c) => {
      const b = boxOf(c);
      return b.x < x + w && x < b.x + b.w && b.y < y + h && y < b.y + b.h;
    });
  }
  return ask.which === 'next' ? covers.slice(0, 1) : covers;
}

// ---------------------------------------------------------------- making something stand out

/** Marker, frame, ring, underline or a line through it. */
export function standOut(box: Box, style: VoiceAction['style'], colorName: string | undefined, of?: BoardElement, others: Box[] = []): BoardElement {
  const oneFormula = of?.kind === 'math' && rowsOf(of.latex).length < 2;
  if (!style || style === 'marker') return highlightFor(box, colorName, uid('vhl'), oneFormula);
  const color = (colorName && VOICE_COLOR_HEX[colorName as keyof typeof VOICE_COLOR_HEX]) || '#dc2626';
  const line = (x1: number, y1: number, x2: number, y2: number, shapeType: ShapeElement['shapeType']): ShapeElement => ({
    id: uid('vhl'), kind: 'shape', shapeType, color, width: 4, createdAt: Date.now(),
    x1: Math.round(x1), y1: Math.round(y1), x2: Math.round(x2), y2: Math.round(y2),
  });
  const { x, y, w, h } = box;
  if (style === 'underline') return line(x, Math.min(BOARD_HEIGHT - 4, y + h + 4), x + w, Math.min(BOARD_HEIGHT - 4, y + h + 4), 'line');
  if (style === 'strike') return h > lineHeight(oneFormula) ? line(x, y + h, x + w, y, 'line') : line(x - 6, y + h / 2, x + w + 6, y + h / 2, 'line');
  if (style === 'circle') {
    // An ellipse that goes round the corners of the box, not through them.
    let [dx, dy] = [Math.min(90, w * 0.12) + 14, Math.min(60, h * 0.2) + 12];
    // A formula among lines of notes: the ring stays between the lines. The formula stands a little inside its card.
    const free = Math.min(...others.filter((o) => o.x < x + w && o.x + o.w > x).map((o) => (o.y >= y + h ? o.y - y - h : o.y + o.h <= y ? y - o.y - o.h : Infinity)));
    if ((of?.kind === 'math' || of?.kind === 'text') && free < dy + 3) {
      const inset = of.kind === 'math' ? 10 : 5;
      dy = Math.max(2, free - 3);
      dx = Math.max(dx, (w / 2 - inset) / Math.sqrt(1 - (Math.max(0, h / 2 - inset) / (h / 2 + dy)) ** 2) - w / 2);
    }
    return line(Math.max(4, x - dx), y - dy, Math.min(BOARD_WIDTH - 4, x + w + dx), y + h + dy, 'ellipse');
  }
  return line(x - 12, y - 10, x + w + 12, y + h + 10, 'rect');
}

/** The same for one word of a line: it stays off the words beside it and the lines over and under it. */
export function markWord(box: Box, style: VoiceAction['style'], colorName: string | undefined): BoardElement {
  const mark = standOut(box, style, colorName);
  if (mark.kind !== 'shape' || (style !== 'box' && style !== 'circle')) return mark;
  const { x, y, w, h } = box, [dx, dy] = style === 'box' ? [5, 2] : [Math.min(10, 5 + w * 0.04), h * 0.24];
  return { ...mark, width: 3, x1: Math.round(Math.max(3, x - dx)), y1: Math.round(y - dy), x2: Math.round(Math.min(BOARD_WIDTH - 3, x + w + dx)), y2: Math.round(y + h + dy) };
}

/** Where some lines of a text stand: from the end of the ones before them to the end of the last of them. */
export function linesBox(el: TextElement, from: number, to: number): Box {
  const lines = el.text.split('\n'), all = getElementBounds(el), upTo = (n: number) => (n > 0 ? getElementBounds({ ...el, text: lines.slice(0, n).join('\n') }).h : 0);
  const top = upTo(from), own = getElementBounds({ ...el, text: lines.slice(from, to + 1).join('\n') });
  return { x: all.x, y: all.y + top, w: own.w, h: upTo(to + 1) - top };
}

/** A cover over each of the lines: all the points of a list, or some of them. They are as wide as the widest, so that none gives itself away. */
export function coversOfLines(el: TextElement, line?: number, count?: number): ShapeElement[] {
  const boxes = rowsToCover(el.text, line, count).map((r) => linesBox(el, r.from, r.to)), w = Math.max(...boxes.map((b) => b.w));
  return boxes.map((b) => coverFor({ ...b, y: b.y + 1, h: b.h - 2, w }, 0));
}

/** A list in two columns: the text with its first half, and a new one with the rest beside it. A string says why not. */
export function asColumns(el: TextElement, others: BoardElement[]): [TextElement, TextElement] | 'short' | 'full' {
  if (!inColumns(el.text)) return 'short';
  const gap = 56, half = Math.floor((BOARD_WIDTH - 48 - gap) / 2), taken = others.filter((o) => o.id !== el.id && !isCover(o)).map(getElementBounds);
  // As the lines are, else broken again to share the slide; the heading stands over both and counts for neither.
  for (const chars of [undefined, Math.floor(half / (el.fontSize * 0.56)), Math.floor(half / (el.fontSize * 0.66))]) { const two = columnsOf(el, chars, gap, taken); if (two) return two; }
  return 'full';
}
function columnsOf(el: TextElement, chars: number | undefined, gap: number, taken: Box[]): [TextElement, TextElement] | null {
  const parts = inColumns(el.text, chars)!;
  const left = { ...el, text: parts.left }, l = chars ? linesBox(left, parts.head, left.text.split('\n').length - 1) : getElementBounds(left), top = parts.head ? linesBox(left, 0, parts.head - 1).h : 0;
  const right: TextElement = { ...el, id: uid('vtx'), text: parts.right, createdAt: Date.now() }, r = getElementBounds(right), all = l.w + gap + r.w;
  if (all > BOARD_WIDTH - 48) return null;
  const shift = Math.min(0, BOARD_WIDTH - 24 - (el.x + all)), two: [TextElement, TextElement] = [{ ...left, x: el.x + shift }, { ...right, x: el.x + shift + l.w + gap, y: el.y + top }];
  return two.some((t) => { const b = getElementBounds(t); return b.y + b.h > BOARD_HEIGHT - 8 || taken.some((o) => b.x < o.x + o.w && o.x < b.x + b.w && b.y < o.y + o.h && o.y < b.y + b.h); }) ? null : two;
}

/** The covers that lie on a text: they go when its lines go somewhere else. */
export function coversOn(el: BoardElement, all: BoardElement[]): BoardElement[] {
  const b = getElementBounds(el);
  return all.filter((o) => { if (!isCover(o)) return false; const c = getElementBounds(o), mid = { x: c.x + c.w / 2, y: c.y + c.h / 2 }; return mid.x > b.x - 40 && mid.x < b.x + b.w + 40 && mid.y > b.y - 4 && mid.y < b.y + b.h + 4; });
}

/** The words of a sticky note, broken to the width of one. A formula is never cut in two. */
export const stickyText = (text: string, chars = 25): string => text.split('\n').flatMap((part) => brokenAt(part, chars)).join('\n');

/** The covers that hide what a sticky note says: the middle of the cover is on the note. */
export const lidsOf = (note: TextElement, all: BoardElement[]): ShapeElement[] => {
  const b = getElementBounds(note);
  return all.filter(isCover).filter((o) => { const x = (o.x1 + o.x2) / 2, y = (o.y1 + o.y2) / 2; return x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h; });
};
/** The same covers over the notes where they stand now. */
export const lidsMoved = (before: TextElement[], after: TextElement[], all: BoardElement[]): ShapeElement[] =>
  after.flatMap((n) => { const old = before.find((o) => o.id === n.id); return old ? lidsOf(old, all).map((lid) => { const at = coverFor(getElementBounds(n), 4); return { ...lid, x1: at.x1, y1: at.y1, x2: at.x2, y2: at.y2 }; }) : []; });

export const notesOn = (all: BoardElement[]): TextElement[] => all.filter((el): el is TextElement => el.kind === 'text' && Boolean(el.boxColor)).map((el) => ({ el, b: getElementBounds(el) })).sort((a, b) => (Math.abs(a.b.y - b.b.y) > 40 ? a.b.y - b.b.y : a.b.x - b.b.x)).map((x) => x.el);

/** All the sticky notes in even rows, in the order given, clear of everything else. Null: too many to fit. */
export function notesInRows(notes: TextElement[], others: BoardElement[]): TextElement[] | null {
  const sizes = notes.map(getElementBounds), w = Math.max(...sizes.map((s) => s.w)), rest = others.filter((o) => !notes.some((n) => n.id === o.id)), taken = rest.map(getElementBounds);
  const most = Math.max(1, Math.floor((BOARD_WIDTH - 80 + 24) / (w + 24))), wanted = notes.length <= 4 ? notes.length : Math.ceil(notes.length / (notes.length > 10 ? 3 : 2));
  for (const across of [...new Set([Math.min(most, wanted), most])]) {
    const rows = Array.from({ length: Math.ceil(notes.length / across) }, (_, r) => sizes.slice(r * across, (r + 1) * across)), tall = rows.map((r) => Math.max(...r.map((s) => s.h))), all = tall.reduce((a, b) => a + b + 24, -24), wide = across * (w + 24) - 24;
    // A heading stays over them.
    const from = Math.max(60, ...taken.filter((o) => o.y < 180 && o.h < 90).map((o) => Math.round(o.y + o.h + 24)));
    for (let y = from; y + all <= BOARD_HEIGHT - 20; y += 20) {
      const x = Math.round((BOARD_WIDTH - wide) / 2);
      if (taken.some((o) => x < o.x + o.w && o.x < x + wide && y - 8 < o.y + o.h && o.y < y + all)) continue;
      const tops = tall.map((_, i) => y + tall.slice(0, i).reduce((a, b) => a + b + 24, 0));
      return notes.map((n, i) => ({ ...n, x: x + (i % across) * (w + 24), y: Math.round(tops[Math.floor(i / across)]) }));
    }
  }
  return null;
}

/** Every point of a list on a sticky note of its own, in rows under the heading. */
export function asStickies(el: TextElement, others: BoardElement[], paper: StickyColor): { head: TextElement | null; notes: TextElement[] } {
  const points = pointsOf(el.text), across = points.length <= 4 ? points.length : Math.min(5, Math.ceil(points.length / (points.length > 10 ? 3 : 2))), widest = Math.max(...points.map((p) => p.length));
  // Single words in large letters, sentences in smaller ones; all the notes as far apart as the widest needs.
  const fontSize = widest <= 16 ? 32 : 22, w = Math.min(300, Math.floor((BOARD_WIDTH - 120) / across) - 24, Math.max(130, Math.ceil(widest * fontSize * 0.62) + 40));
  const heading = headingOf(el.text), head = heading ? { ...el, text: heading } : null, here = [...others.filter((o) => o.id !== el.id && !isCover(o)), ...(head ? [head] : [])], notes: TextElement[] = [];
  const chars = Math.floor((w - 32) / (fontSize * 0.56)), lines = points.map((p) => p.split(' ').reduce<string[]>((a, word) => { const last = a[a.length - 1]; if (last !== undefined && last.length + 1 + word.length <= chars) a[a.length - 1] = `${last} ${word}`; else a.push(word); return a; }, []));
  const h = Math.max(...lines.map((l) => l.length)) * fontSize * 1.36 + 40, left = Math.round((BOARD_WIDTH - across * (w + 24) + 24) / 2), top = head ? getElementBounds(head).y + getElementBounds(head).h + 28 : Math.max(60, Math.min(el.y, 220));
  lines.forEach((l, i) => {
    const at = findOpenArea([...here, ...notes], w, h, { x: left + (i % across) * (w + 24), y: top + Math.floor(i / across) * (h + 24) });
    notes.push({ id: uid('vstk'), kind: 'text', x: at.x, y: at.y, text: l.join('\n'), color: STICKY_PAPER[paper].ink, fontSize, fontWeight: 'normal', boxColor: paper, createdAt: Date.now() + i });
  });
  return { head, notes };
}

/** A text that grew past the bottom of the slide, in smaller letters. */
export function fittedText(el: TextElement): TextElement {
  let next = el;
  while (next.fontSize > 20 && getElementBounds(next).y + getElementBounds(next).h > BOARD_HEIGHT - 16) next = { ...next, fontSize: next.fontSize - 2 };
  return next;
}

// ---------------------------------------------------------------- copies, and moving without covering others

/** A mark that knows what it was put on. */
export const markedOn = (mark: BoardElement, id: string, style: VoiceAction['style'], word?: string): BoardElement =>
  mark.kind === 'shape' || mark.kind === 'stroke' ? { ...mark, markOf: { id, style: !style || style === 'none' ? 'marker' : style, ...(word ? { word } : {}) } } : mark;

/** The marks Lumina put on the slide; older lessons have them without what they are on. */
const isMarkOn = (el: BoardElement, id: string) => (el.kind === 'shape' || el.kind === 'stroke') && el.markOf?.id === id;
export const isMark = (el: BoardElement) => (el.kind === 'shape' || el.kind === 'stroke') && (Boolean(el.markOf) || el.id.startsWith('vhl'));

/**
 * After a change on the slide: the underline of a word goes where the word went, and is taken off when the word is gone. Only marks whose
 * item changed since `before` are touched, so a mark the teacher moved by hand stays where it was put.
 */
export function marksThatFollow(before: BoardElement[], now: BoardElement[], bounds: (el: BoardElement) => Box, words: (el: BoardElement, word: string) => Box[]): { put: BoardElement[]; remove: string[] } {
  const [was, is] = [new Map(before.map((el) => [el.id, el])), new Map(now.map((el) => [el.id, el]))], out = { put: [] as BoardElement[], remove: [] as string[] };
  for (const mark of now) {
    if ((mark.kind !== 'shape' && mark.kind !== 'stroke') || !mark.markOf) continue;
    const { id, style, word } = mark.markOf, [old, on] = [was.get(id), is.get(id)];
    // Not on this slide before either (a copied slide): nothing is known about it.
    if (!old || old === on || (on && JSON.stringify(old) === JSON.stringify(on))) continue;
    // The word stands twice in the line: the one that was marked, by its order.
    const nth = on && word ? nearest(words(old, word), mark, bounds) : 0, box = on && (word ? words(on, word)[nth] ?? words(on, word)[0] : bounds(on));
    if (!on || !box) { out.remove.push(mark.id); continue; }
    const fresh = word ? markWord(box, style, undefined) : standOut(box, style, undefined, on, now.filter((x) => x.id !== id && (x.kind === 'text' || x.kind === 'math')).map(bounds));
    const next = mark.kind === 'shape' && fresh.kind === 'shape' ? { ...mark, x1: fresh.x1, y1: fresh.y1, x2: fresh.x2, y2: fresh.y2 } : mark.kind === 'stroke' && fresh.kind === 'stroke' ? { ...mark, points: fresh.points, width: fresh.width } : mark;
    if (JSON.stringify(next) !== JSON.stringify(mark)) out.put.push(next);
  }
  return out;
}
const nearest = (boxes: Box[], mark: BoardElement, bounds: (el: BoardElement) => Box): number => {
  const m = bounds(mark), far = (b: Box) => Math.abs(b.x + b.w / 2 - m.x - m.w / 2) + 2 * Math.abs(b.y + b.h / 2 - m.y - m.h / 2);
  return boxes.length < 2 ? 0 : boxes.map(far).reduce((best, d, i, all) => (d < all[best] ? i : best), 0);
};

/** The ticks and crosses beside an item: they say something about it, so they go where it goes. */
export function ticksBeside(el: BoardElement, elements: BoardElement[], bounds: (el: BoardElement) => Box): BoardElement[] {
  const b = bounds(el);
  return elements.filter((o) => {
    if (o.id === el.id || o.kind !== 'text' || o.boxColor || !/^[✓✔✗✘★?]$/u.test(o.text.trim())) return false;
    // The box of a single letter is wider than the letter: at the left of an item it would reach over it.
    const box = bounds(o), m = { ...box, w: Math.min(box.w, o.fontSize * 0.7) }, mid = m.y + m.h / 2, gap = Math.max(m.x - b.x - b.w, b.x - m.x - m.w);
    // Another item may be nearer to it.
    return mid > b.y - 12 && mid < b.y + b.h + 12 && gap > -20 && gap < 48;
  });
}

/** What is written under a heading, line after line from where the heading begins. */
export function listUnder(head: BoardElement, elements: BoardElement[], bounds: (el: BoardElement) => Box): BoardElement[] {
  if (head.kind !== 'text' || head.boxColor) return [];
  const b = bounds(head), list: BoardElement[] = [];
  let end = b.y + b.h;
  const below = elements.filter((o) => o.id !== head.id && ((o.kind === 'text' && !o.boxColor) || o.kind === 'math')).map((o) => ({ o, at: bounds(o) })).filter(({ at }) => Math.abs(at.x - b.x) < 30 && at.y >= b.y + b.h - 6).sort((p, q) => p.at.y - q.at.y);
  for (const { o, at } of below) {
    if (at.y - end > 70) break;
    list.push(o, ...ticksBeside(o, elements, bounds));
    end = at.y + at.h;
  }
  return list;
}

/** An item with the words written inside it: a shape's label goes where the shape goes. */
export function withLabel(el: BoardElement, elements: BoardElement[], bounds: (el: BoardElement) => Box): BoardElement[] {
  if (el.kind !== 'shape' || el.cover) return [el];
  const b = bounds(el);
  const inside = (o: BoardElement) => {
    if (o.kind !== 'text' || o.boxColor) return false;
    const t = bounds(o);
    const [cx, cy] = [t.x + t.w / 2, t.y + t.h / 2];
    return cx > b.x && cx < b.x + b.w && cy > b.y && cy < b.y + b.h && t.w <= b.w * 1.1;
  };
  return [el, ...elements.filter((o) => o.id !== el.id && inside(o))];
}

export const hull = (boxes: Box[]): Box => {
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y };
};

/** Copies of an item (and its label), each beside the one before or where the teacher said. */
export function copiesOf(el: BoardElement, elements: BoardElement[], count: number, bounds: (el: BoardElement) => Box, at?: (w: number, h: number) => Point): BoardElement[] {
  const group = withLabel(el, elements, bounds);
  const out: BoardElement[] = [];
  let from = hull(group.map(bounds));
  for (let i = 0; i < count; i++) {
    const goal = at && !i ? at(from.w, from.h) : { x: from.x + from.w + 30, y: from.y };
    const spot = findOpenSpot([...elements, ...out], from.w, from.h, goal, true) ?? findOpenArea([...elements, ...out], from.w, from.h, goal);
    const first = hull(group.map(bounds));
    out.push(...group.map((g, k) => ({ ...translateElement(g, spot.x - first.x, spot.y - first.y), id: uid('copy'), createdAt: Date.now() + k })));
    from = { ...from, x: spot.x, y: spot.y };
  }
  return out;
}

/**
 * One copy of something wide has no room beside it while the first stands in the middle: the first
 * then moves over (same id) and the two stand side by side, clear of the title and whatever else is there.
 */
export function sideBySide(el: BoardElement, elements: BoardElement[], bounds: (el: BoardElement) => Box): { moved: BoardElement[]; copies: BoardElement[] } | null {
  const group = withLabel(el, elements, bounds);
  const box = hull(group.map(bounds));
  const gap = 30;
  const others = elements.filter((o) => !group.includes(o));
  if (others.length) {
    const drawing = group.length === 1 && (el.kind === 'diagram' || el.kind === 'image') ? el : null;
    for (const f of drawing ? [1, 0.9, 0.8, 0.7, 0.6, 0.5] : [1]) {
      const first = drawing ? { ...drawing, width: Math.round(drawing.width * f), height: Math.round(drawing.height * f) } : null;
      const b = first ? bounds(first) : box, w = 2 * b.w + gap;
      const spot = findOpenSpot(others, w, b.h, { x: (BOARD_WIDTH - w) / 2, y: box.y }, true);
      if (!spot) continue;
      const moved = (first ? [first] : group).map((g) => translateElement(g, spot.x - b.x, spot.y - b.y));
      return { moved, copies: moved.map((g, k) => ({ ...translateElement(g, b.w + gap, 0), id: uid('copy'), createdAt: Date.now() + k })) };
    }
    return null;
  }
  // Two of a very wide drawing fit only smaller.
  const k = Math.min(1, (BOARD_WIDTH - 40 - gap) / (2 * box.w));
  if (k < 1) {
    if (group.length > 1 || (el.kind !== 'diagram' && el.kind !== 'image')) return null;
    group[0] = { ...el, width: Math.floor(el.width * k), height: Math.floor(el.height * k) };
    Object.assign(box, hull(group.map(bounds)));
  }
  const x = Math.round((BOARD_WIDTH - 2 * box.w - gap) / 2);
  const moved = group.map((g) => translateElement(g, x - box.x, 0));
  return { moved, copies: moved.map((g, k) => ({ ...translateElement(g, box.w + gap, 0), id: uid('copy'), createdAt: Date.now() + k })) };
}

const hits = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** A frame that touches the panel's edge is not behind it. */
const wellUnder = (): Box => ({ x: 0, y: UNDER_PANEL.y + 24, w: UNDER_PANEL.w - 24, h: UNDER_PANEL.h - 24 });

/** The nearest place to where an item was put that does not lie on something it did not lie on before. */
export function clearOf(moved: BoardElement, before: BoardElement, elements: BoardElement[], bounds: (el: BoardElement) => Box): BoardElement {
  const others = elements.filter((o) => o.id !== moved.id && o.kind !== 'stroke' && !isCover(o) && !isMark(o));
  const [now, was] = [bounds(moved), bounds(before)];
  // What the live panel covers nobody sees: it is in the way like any other item.
  const inWay = [...others.map(bounds).filter((b) => !hits(was, b)), ...(hits(was, wellUnder()) ? [] : [wellUnder()])];
  if (!inWay.some((b) => hits(now, b))) return moved;
  // A line of writing sent to the middle: across the middle, at the height it has.
  const level = { ...now, y: was.y };
  if (!inWay.some((b) => hits(level, b))) return translateElement(moved, 0, was.y - now.y);
  const spot = findOpenSpot(others, now.w, now.h, { x: now.x, y: now.y }, true) ?? findOpenSpot(others, now.w, now.h, { x: now.x, y: now.y });
  return spot ? translateElement(moved, spot.x - now.x, spot.y - now.y) : moved;
}

/**
 * An item in another size, clear of what is around it and of the live panel. A drawing that has no room for all of it
 * grows as much as there is room for; the same item back = none.
 */
export function resized(el: BoardElement, sized: BoardElement, elements: BoardElement[], bounds: (el: BoardElement) => Box): BoardElement {
  const others = elements.filter((o) => o.id !== el.id && o.kind !== 'stroke' && !isCover(o) && !isMark(o)), was = bounds(el);
  const at = clearOf(sized, el, elements, bounds);
  if ((el.kind !== 'diagram' && el.kind !== 'image') || sized.kind !== el.kind || sized.width <= el.width) return at;
  const around = [...others.map(bounds), wellUnder()];
  // It lay on something before: that was wanted.
  if (around.some((b) => hits(was, b)) || !around.some((b) => hits(bounds(at), b))) return at;
  for (const part of [0.75, 0.5, 0.25, 0.12]) {
    const f = 1 + (sized.width / el.width - 1) * part, [width, height] = [Math.round(el.width * f), Math.round(el.height * f)];
    const next = { ...sized, width, height, x: Math.round(el.x + (el.width - width) / 2), y: Math.round(el.y + (el.height - height) / 2) }, b = bounds(next);
    const spot = findOpenSpot(others, b.w, b.h, { x: b.x, y: b.y }, true);
    if (spot) return translateElement(next, spot.x - b.x, spot.y - b.y);
  }
  return el;
}

/**
 * A line made bigger in a column of lines: the ones under it go down as much as it grew, each with what covers it. Null:
 * nothing under it is in the way, or there is no room for that.
 */
export function pushedDown(el: BoardElement, sized: BoardElement, elements: BoardElement[], own: (el: BoardElement) => Box): BoardElement[] | null {
  // With the frame that is around it.
  const bounds = (o: BoardElement): Box => (o === el || o === sized ? own(o) : hull([o, ...elements.filter((m) => m.kind === 'shape' && isMarkOn(m, o.id))].map(own)));
  const others = elements.filter((o) => o.id !== el.id && o.kind !== 'stroke' && !isCover(o) && !isMark(o)), [was, now] = [bounds(el), bounds(sized)], dy = Math.round(now.y + now.h - was.y - was.h);
  if (dy <= 0 || now.x + now.w > BOARD_WIDTH - 16) return null;
  const down = new Set(others.filter((o) => hits(now, bounds(o)) && !hits(was, bounds(o))));
  if (!down.size) return null;
  const to = (o: BoardElement) => { const b = bounds(o); return { ...b, y: b.y + dy }; };
  // Each may lie on the next one now.
  for (const o of down) for (const p of others) if (!down.has(p) && hits(to(o), bounds(p)) && !hits(bounds(o), bounds(p))) down.add(p);
  for (const o of down) if (bounds(o).y < was.y + was.h - 8 || to(o).y + to(o).h > BOARD_HEIGHT - 12 || (hits(to(o), wellUnder()) && !hits(bounds(o), wellUnder()))) return null;
  return [...new Map([...down].flatMap((o) => [o, ...coversOn(o, elements)]).map((o) => [o.id, translateElement(o, 0, dy)])).values()];
}

/**
 * A text that grew over what is under it, with no room to push that down (live, a fifth cause was written over the explanation of
 * the second): in longer lines, then in smaller letters, until it fits. Null: it fits as it is, or it never does.
 */
export function madeToFit(el: BoardElement, now: BoardElement, text: string, elements: BoardElement[], bounds: (el: BoardElement) => Box): { next: BoardElement; down: BoardElement[] } | null {
  if (now.kind !== 'text' || now.boxColor) return null;
  const others = elements.filter((o) => o.id !== el.id && o.kind !== 'stroke' && !isCover(o) && !isMark(o)).map(bounds).filter((b) => !hits(bounds(el), b));
  const over = (e: BoardElement) => { const b = bounds(e); return others.some((o) => hits(b, o)) || hits(b, wellUnder()) || b.x + b.w > BOARD_WIDTH - 16 || b.y + b.h > BOARD_HEIGHT - 12; };
  if (!over(now)) return null;
  const least = Math.max(46, ...now.text.split('\n').map((l) => l.length));
  for (const f of [1, 0.9, 0.8, 0.7]) {
    const fontSize = Math.max(18, Math.round(now.fontSize * f));
    for (const wide of [least, least + 14, least + 28, least + 42]) {
      const next = retextElement({ ...now, fontSize }, text, wide);
      if (!next) return null;
      if (!over(next)) return { next, down: [] };
      const down = pushedDown(el, next, elements, bounds);
      if (down) return { next, down };
    }
  }
  return null;
}

// ---------------------------------------------------------------- chance

const FACES = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
/** Throws shown one by one; more become a chart of how often each came. */
const SHOWN = 12;

export interface Thrown {
  /** What goes on the board as words… */
  text?: string;
  /** …or as a chart. */
  spec?: DiagramSpec;
  said: string;
}

/** Dice, coins, a number or a choice. `random` gives a number from 0 up to 1. */
export function throwIt(
  a: Pick<VoiceAction, 'chance' | 'count' | 'times' | 'from' | 'to' | 'options'>,
  words: { dice: string; heads: string; tails: string; sum: string; frequency: string; result: string; throws: (n: number) => string },
  random: () => number = Math.random
): Thrown | null {
  const pick = (n: number) => Math.min(n - 1, Math.floor(random() * n));
  const times = Math.max(1, Math.min(10000, a.times ?? 1));
  const chart = (title: string, labels: string[], counts: number[], n: number): Thrown | null => {
    const spec = organise({ layout: 'bar_chart', title: `${title}: ${words.throws(n)}`, columns: [words.result, words.frequency], rows: labels.map((l, i) => [l, String(counts[i])]) });
    return spec && { spec, said: labels.map((l, i) => `${l}: ${counts[i]}`).join(' · ') };
  };
  if (a.chance === 'dice') {
    let dice = Math.max(1, a.count ?? 1);
    let n = times;
    // «ρίξε ένα ζάρι εκατό φορές», heard as a hundred dice.
    if (dice > 6) [dice, n] = [1, Math.min(10000, dice * times)];
    if (n === 1 || (dice === 1 && n <= SHOWN)) {
      const got = Array.from({ length: dice * n }, () => pick(6) + 1);
      const sum = got.reduce((s, v) => s + v, 0);
      const said = got.length > 1 ? `${got.join(' + ')} = ${sum}` : String(got[0]);
      return { text: `${got.map((v) => FACES[v - 1]).join(' ')}\n${n > 1 ? got.join(', ') : said}`, said: n > 1 ? got.join(', ') : said };
    }
    const counts = new Array(5 * dice + 1).fill(0) as number[];
    for (let i = 0; i < n; i++) {
      let sum = 0;
      for (let d = 0; d < dice; d++) sum += pick(6);
      counts[sum]++;
    }
    // More sums than a chart has room for: that many dice are thrown a few at a time.
    if (counts.length > 14) return throwIt({ ...a, count: 2, times: n }, words, random);
    return chart(dice > 1 ? words.sum : words.dice, counts.map((_, i) => String(i + dice)), counts, n);
  }
  if (a.chance === 'coin') {
    const n = Math.min(10000, Math.max(1, a.count ?? 1) * times);
    const got = Array.from({ length: n }, () => pick(2));
    const heads = got.filter((v) => !v).length;
    if (n > SHOWN) return chart(words.heads + ' / ' + words.tails, [words.heads, words.tails], [heads, n - heads], n);
    const names = got.map((v) => (v ? words.tails : words.heads));
    return { text: names.join(', ') + (n > 2 ? `\n${words.heads}: ${heads} · ${words.tails}: ${n - heads}` : ''), said: names.join(', ') };
  }
  if (a.chance === 'number') {
    const low = Math.min(a.from ?? 1, a.to ?? 10);
    const high = Math.max(a.from ?? 1, a.to ?? 10);
    const size = high - low + 1;
    const n = Math.min(SHOWN, a.count ?? 1);
    const got: number[] = [];
    // Different numbers when there are enough of them, as in a draw.
    while (got.length < n) {
      const v = low + pick(size);
      if (size < n || !got.includes(v)) got.push(v);
    }
    return { text: got.join(', '), said: got.join(', ') };
  }
  const from = [...new Set((a.options ?? []).filter(Boolean))];
  if (!from.length) return null;
  const got = Array.from({ length: Math.min(from.length, a.count ?? 1) }, () => from.splice(pick(from.length), 1)[0]);
  return { text: got.join(', '), said: got.join(', ') };
}
