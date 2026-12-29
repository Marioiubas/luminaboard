/**
 * The order a slide is read in: rows from the top, left to right. When the writing stands in columns
 * (notes), each column to its end first. «Ο πρώτος τύπος» is then the first one of the first column,
 * not whatever stands highest.
 */
interface Placed {
  el: { kind: string };
  box: { x: number; y: number; w: number; h: number };
}

const SAME_EDGE = 8;

export function readingOrder<T extends Placed>(items: T[]): T[] {
  const edges = columnEdges(items);
  if (edges.length < 2) return [...items].sort((a, b) => (Math.abs(a.box.y - b.box.y) < 40 ? a.box.x - b.box.x : a.box.y - b.box.y));
  const column = (x: T) => Math.max(0, edges.filter((e) => x.box.x >= e - SAME_EDGE).length - 1);
  return [...items].sort((a, b) => column(a) - column(b) || a.box.y - b.box.y || a.box.x - b.box.x);
}

/** The left edges of the columns of writing, or none when it does not stand in columns. */
function columnEdges(items: Placed[]): number[] {
  const words = items.filter((x) => x.el.kind === 'text' || x.el.kind === 'math').sort((a, b) => a.box.x - b.box.x);
  const groups: Placed[][] = [];
  for (const x of words) {
    const last = groups[groups.length - 1];
    if (last && x.box.x - last[0].box.x <= SAME_EDGE) last.push(x);
    else groups.push([x]);
  }
  const main = groups.findIndex((g) => g.length >= 3);
  if (main < 0) return [];
  const left = groups[main];
  const right = groups.slice(main + 1).filter((g) => g.length >= 2);
  if (!right.length) return [];
  // The same heights on both sides are the rows of a table.
  const beside = right.flat();
  if (beside.filter((x) => left.some((l) => Math.abs(l.box.y - x.box.y) < SAME_EDGE)).length > beside.length / 2) return [];
  return [left, ...right].map((g) => g[0].box.x);
}
