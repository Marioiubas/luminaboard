import type { BoardElement } from './types';

/**
 * A short fingerprint of the handwriting on a slide. The teacher's screen and the server work
 * it out the same way, so a reading of the handwriting can be matched to the strokes it was
 * made from (and known to be out of date once more is written or something is rubbed out).
 */
export function inkKey(elements: BoardElement[]): string {
  let n = 0;
  let h = 2166136261;
  for (const el of elements) {
    if (el.kind !== 'stroke') continue;
    n++;
    for (let i = 0; i < el.id.length; i++) h = Math.imul(h ^ el.id.charCodeAt(i), 16777619);
  }
  return n ? `${n}:${(h >>> 0).toString(36)}` : '';
}
