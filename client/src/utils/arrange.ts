import { BOARD_HEIGHT, BOARD_WIDTH, type BoardElement } from '@shared/types';
import type { ArrangeHow } from '@shared/voiceTools';
import { withLabel } from './boardTools';
import { translateElement, type Box } from './voiceBoardOps';

/** Lining items up: the select tool's buttons and Lumina use the same rules. */

const EDGE = 20;
const GAP = 24;
const ALONG_X = new Set<ArrangeHow>(['top', 'middle', 'bottom', 'row']);

interface Unit {
  members: BoardElement[];
  box: Box;
}

function around(boxes: Box[]): Box {
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y };
}

/** Where each unit goes along one direction: as they are, unless two would lie on each other. */
function spread(units: Array<{ at: number; size: number }>, even: boolean, limit: number): number[] {
  const total = units.reduce((s, u) => s + u.size, 0);
  const room = limit - 2 * EDGE - total;
  const n = units.length - 1;
  const crowded = units.some((u, i) => i > 0 && u.at < units[i - 1].at + units[i - 1].size + 4);
  if (!even && !crowded) return units.map((u) => u.at);
  const first = units[0].at;
  const last = units[units.length - 1];
  const wanted = even && !crowded ? (last.at + last.size - first - total) / n : GAP;
  const gap = Math.max(4, Math.min(wanted, room / n));
  let at = Math.max(EDGE, Math.min(first, limit - EDGE - total - gap * n));
  return units.map((u) => {
    const here = at;
    at += u.size + gap;
    return here;
  });
}

/**
 * The items as they should be (only those that move). A shape takes the words written in it along.
 * left/center/right line up in a column of edges, top/middle/bottom in a row; row and column also share out the space.
 */
export function arrangeItems(chosen: BoardElement[], elements: BoardElement[], how: ArrangeHow, bounds: (el: BoardElement) => Box): BoardElement[] {
  const inside = new Set(chosen.flatMap((el) => withLabel(el, elements, bounds).slice(1).map((o) => o.id)));
  const units: Unit[] = chosen
    .filter((el) => !inside.has(el.id))
    .map((el) => {
      const members = withLabel(el, elements, bounds);
      return { members, box: bounds(el) };
    });
  if (units.length < 2) return [];
  const all = around(units.map((u) => u.box));
  const flat = ALONG_X.has(how);
  units.sort((a, b) => (flat ? a.box.x - b.box.x : a.box.y - b.box.y));
  const even = how === 'row' || how === 'column';
  const main = spread(units.map((u) => (flat ? { at: u.box.x, size: u.box.w } : { at: u.box.y, size: u.box.h })), even, flat ? BOARD_WIDTH : BOARD_HEIGHT);
  return units.flatMap((u, i) => {
    let [x, y] = flat ? [main[i], u.box.y] : [u.box.x, main[i]];
    if (how === 'left') x = all.x;
    else if (how === 'right') x = all.x + all.w - u.box.w;
    else if (how === 'center' || how === 'column') x = all.x + (all.w - u.box.w) / 2;
    else if (how === 'top') y = all.y;
    else if (how === 'bottom') y = all.y + all.h - u.box.h;
    else y = all.y + (all.h - u.box.h) / 2;
    const [dx, dy] = [Math.round(x - u.box.x), Math.round(y - u.box.y)];
    return dx || dy ? u.members.map((m) => translateElement(m, dx, dy)) : [];
  });
}

/** What a drawn frame picks: what it touches; a picture that fills the slide only when all of it is inside. */
export function insideFrame(elements: BoardElement[], frame: Box, bounds: (el: BoardElement) => Box): string[] {
  return elements
    .filter((el) => {
      const b = bounds(el);
      const touches = b.x < frame.x + frame.w && frame.x < b.x + b.w && b.y < frame.y + frame.h && frame.y < b.y + b.h;
      const within = b.x >= frame.x && b.y >= frame.y && b.x + b.w <= frame.x + frame.w && b.y + b.h <= frame.y + frame.h;
      const backdrop = b.w * b.h > BOARD_WIDTH * BOARD_HEIGHT * 0.7;
      return backdrop ? within : touches;
    })
    .map((el) => el.id);
}
