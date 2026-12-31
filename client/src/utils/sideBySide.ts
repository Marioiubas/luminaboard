import { BOARD_HEIGHT, BOARD_WIDTH, type BoardElement, type PinnedWidget } from '@shared/types';
import { translateElement } from './canvasRenderer';
import { justBeside, saysBeside } from '@shared/boardWords';
import { UNDER_PANEL } from './boardComposer';
export { besideOrAboutIt, saysBeside } from '@shared/boardWords';

/** The box around several items. */
export function around(items: BoardElement[], bounds: (el: BoardElement) => Box): Box {
  const b = items.map(bounds), x = Math.min(...b.map((i) => i.x)), y = Math.min(...b.map((i) => i.y));
  return { x, y, w: Math.max(...b.map((i) => i.x + i.w)) - x, h: Math.max(...b.map((i) => i.y + i.h)) - y };
}
interface Box { x: number; y: number; w: number; h: number }
type Placed = Pick<PinnedWidget, 'id' | 'width' | 'height' | 'x' | 'y'>;
const EDGE = 24, GAP = 20, LEAST = 420;

/**
 * Open cards (an experiment, a book page, a tool) and what is written, each with its own part of the slide:
 * the writing keeps its size at the left, the cards share the rest in the order they lie. Null: too narrow.
 */
export function sharedSpace(cards: Placed[], written: BoardElement[], bounds: (el: BoardElement) => Box): { moved: BoardElement[]; cards: Array<{ id: string; box: { x: number; y: number; width: number; height: number } }> } | null {
  const boxes = written.map(bounds), x0 = Math.min(...boxes.map((b) => b.x)), y0 = Math.min(...boxes.map((b) => b.y));
  const w = boxes.length ? Math.max(...boxes.map((b) => b.x + b.w)) - x0 : 0, h = boxes.length ? Math.max(...boxes.map((b) => b.y + b.h)) - y0 : 0;
  const left = boxes.length ? EDGE + w + GAP * 1.5 : EDGE, room = BOARD_WIDTH - EDGE - left - GAP * (cards.length - 1);
  if (!cards.length || room / cards.length < LEAST) return null;
  // Each gets width by its own shape: a wide experiment more than a tall page.
  const shape = cards.map((c) => c.width / c.height), all = shape.reduce((a, b) => a + b, 0);
  const wide = shape.map((s) => Math.max(LEAST, (room * s) / all)), over = wide.reduce((a, b) => a + b, 0) / room;
  const order = [...cards.keys()].sort((a, b) => cards[a].x - cards[b].x);
  let x = left;
  const laid = order.map((i) => {
    const width = Math.floor(wide[i] / over), height = Math.round(Math.min(BOARD_HEIGHT - 2 * EDGE, Math.max(300, Math.max(width / shape[i], Math.min(cards[i].height, 640)))));
    const box = { x: Math.round(x), y: Math.round((BOARD_HEIGHT - height) / 2), width, height };
    x += width + GAP;
    return { id: cards[i].id, box };
  });
  const dx = Math.round(EDGE - x0), dy = y0 < 0 ? Math.round(EDGE - y0) : y0 + h > BOARD_HEIGHT && h < BOARD_HEIGHT ? Math.round(BOARD_HEIGHT - EDGE - h - y0) : 0;
  return { moved: boxes.length && (dx || dy) ? written.map((el) => translateElement(el, dx, dy)) : [], cards: laid };
}

/** «… δίπλα στο πείραμα», "next to the book": beside the card that lies on the slide. */
export const besideACard = (said: string): boolean => justBeside(said) || saysBeside(said) && /πε[ιί]ρ[αά]μα|προσομο[ιί]ωσ|βιβλ[ιί]|σελ[ιί]δα|\b(?:experiment|simulation|book|textbook|page)\b/iu.test(said);
/** «Γράψε μια άσκηση για το πείραμα», "the conclusion of the experiment": what is written about it belongs beside it too, unless a place was said. */
export const aboutTheCard = (said: string): boolean => besideACard(said) || /συμπ[εέ]ρασμα|\bconclusions?\b|(?:του|για|από|απο)\s+(?:αυτό\s+|αυτο\s+|αυτού\s+|αυτου\s+)?(?:το\s+|του\s+)?πε[ιί]ρ[αά]μα|\b(?:of|for|about|behind|from)\s+(?:the|this)\s+experiment\b/iu.test(said);
/** Narrower than this a card is no longer worked with. */
const CARD_LEAST = 600;
/** The live panel covers the left of the board from here down. */
const panelTop = () => UNDER_PANEL.y;

/** What is written at the left of the card is one column: the next item goes under it, in line with it. False: there is no such column. Null: it is full. */
export function underColumn(card: Placed, written: BoardElement[], w: number, h: number, bounds: (el: BoardElement) => Box): { x: number; y: number } | null | false {
  const boxes = written.map(bounds);
  if (!boxes.length || boxes.some((b) => b.x + b.w > card.x)) return false;
  const x = Math.round(Math.min(...boxes.map((b) => b.x))), y = Math.round(Math.max(...boxes.map((b) => b.y + b.h)) + GAP);
  return x + w <= card.x - 8 && y + h <= panelTop() ? { x, y } : null;
}

/**
 * Room for one more item at the left of a card that fills the slide: the card gives way, what is written stays with the new
 * item in one column. Null: not without making something too small.
 */
export function roomBeside(card: Placed, written: BoardElement[], w: number, h: number, bounds: (el: BoardElement) => Box): { at: { x: number; y: number }; moved: BoardElement[]; box: { x: number; y: number; width: number; height: number } } | null {
  const first = written.map(bounds), low = first.length ? Math.max(...first.map((b) => b.y + b.h)) + GAP : 0, over = first.length ? low + h - panelTop() : 0;
  // What is written began half way down: it goes up as much as is needed.
  const up = over > 0 && Math.min(...first.map((b) => b.y)) - over >= 36 ? Math.ceil(over) : 0;
  if (up) written = written.map((el) => translateElement(el, 0, -up));
  const boxes = written.map(bounds), bottom = low - up;
  const x = boxes.length ? Math.min(...boxes.map((b) => b.x)) : EDGE, y = boxes.length ? bottom : Math.max(60, Math.min(card.y, panelTop() - h));
  if (y + h > panelTop()) return null;
  const item = { id: 'item', kind: 'shape', shapeType: 'rect', x1: x, y1: y, x2: x + w, y2: y + h, color: '', width: 0, createdAt: 0 } as BoardElement;
  const shared = sharedSpace([card], [...written, item], bounds);
  if (!shared || shared.cards[0].box.width < Math.min(CARD_LEAST, card.width)) return null;
  const own = bounds(shared.moved.find((el) => el.id === 'item') ?? item);
  const moved = shared.moved.length ? shared.moved : up ? written : [];
  return { at: { x: Math.round(own.x), y: Math.round(own.y) }, moved: moved.filter((el) => el.id !== 'item'), box: shared.cards[0].box };
}
