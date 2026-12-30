import { BOARD_HEIGHT, BOARD_WIDTH, type BoardElement, type PinnedWidget } from '@shared/types';
import { translateElement } from './canvasRenderer';

/** «… και βάλε δίπλα το πείραμα», "notes next to it": both are wanted on the same slide. */
export const saysBeside = (said: string): boolean => /(?<!\p{L})(?:δίπλα|διπλα|πλάι|πλαι)(?!\p{L})|\b(?:beside|next to|alongside|side by side)\b/iu.test(said);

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
