import type { GeometrySpec } from './types';

/**
 * The AI gives coordinates by hand, and the foot of a height often lands a little beside its side.
 * A point joined to both ends of a side, almost on it, is meant to be on it: under a height it goes to
 * the foot of the perpendicular, between two equal halves to the middle, else to the nearest point.
 */
/** How far from the side, of the distance of the opposite corner: said to be a foot or a middle, and with nothing said. The centroid is at a third. */
const MEANT = 0.3;
const NEAR = 0.1;
const HEIGHT = /^\$?\s*(?:h|υ|v|\\upsilon|ύψος|ὕψος|height|altitude)(?:[_\s={$].*)?$/iu;

export function feetOnSides<T extends GeometrySpec>(spec: T): T {
  const at = new Map(spec.points.map((p) => [p.name, p]));
  const segments = spec.segments ?? [];
  const joined = (p: string, q: string) => segments.find((s) => (s.from === p && s.to === q) || (s.from === q && s.to === p));
  const edge = (p: string, q: string) => joined(p, q) || (spec.polygons ?? []).some((g) => g.points.some((n, i) => {
    const next = g.points[(i + 1) % g.points.length];
    return (n === p && next === q) || (n === q && next === p);
  }));
  const moved = new Map<string, { x: number; y: number }>();
  for (const d of spec.points) {
    const ends = [...new Set(segments.flatMap((s) => (s.from === d.name ? [s.to] : s.to === d.name ? [s.from] : [])))].filter((n) => at.has(n) && n !== d.name);
    if (ends.length < 3) continue;
    let best: { off: number; x: number; y: number } | null = null;
    for (const p of ends) for (const q of ends) {
      if (p >= q || !edge(p, q)) continue;
      const [P, Q] = [at.get(p)!, at.get(q)!], [ux, uy] = [Q.x - P.x, Q.y - P.y], len = Math.hypot(ux, uy);
      if (!(len > 0)) continue;
      const along = (x: number, y: number) => ((x - P.x) * ux + (y - P.y) * uy) / (len * len);
      const away = (n: { x: number; y: number }) => Math.abs((n.x - P.x) * uy - (n.y - P.y) * ux) / len;
      const here = along(d.x, d.y), far = Math.max(...ends.filter((v) => v !== p && v !== q).map((v) => away(at.get(v)!)));
      const off = far > 0 ? away(d) / far : Infinity;
      const top = ends.find((v) => v !== p && v !== q && (HEIGHT.test(joined(v, d.name)?.label ?? '') || (spec.angles ?? []).some((a) => a.right && a.at === d.name && [a.from, a.to].includes(v))));
      const [half, other] = [joined(p, d.name)?.marks, joined(q, d.name)?.marks];
      const middle = Boolean(half && half === other);
      if (off > (top || middle ? MEANT : NEAR) || here < 0.02 || here > 0.98 || (best && best.off <= off)) continue;
      const foot = top ? along(at.get(top)!.x, at.get(top)!.y) : middle ? 0.5 : here;
      if (foot > 0 && foot < 1) best = { off, x: P.x + ux * foot, y: P.y + uy * foot };
    }
    if (best) moved.set(d.name, { x: best.x, y: best.y });
  }
  return moved.size ? { ...spec, points: spec.points.map((p) => ({ ...p, ...moved.get(p.name) })) } : spec;
}
