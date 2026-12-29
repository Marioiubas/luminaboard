import type { DiagramParam, DiagramPrim } from './types';
import { BLUE, GREEN, GREY, ORANGE, PURPLE, RED, SLATE, beside, equals, line, number, plain, say, touches, type Lang } from './exactKit';
import { primBounds } from './bounds';

/** A plane, concave or convex mirror with an object in front of it, and where its image is. */
export interface MirrorSpec {
  type: 'mirror';
  title?: string;
  kind: 'plane' | 'concave' | 'convex';
  /** Focal length (nothing for a plane mirror) and distance of the object, in cm. */
  f: number;
  p: number;
}

export function sanitizeMirror(o: Record<string, unknown>, title?: string): MirrorSpec {
  return { type: 'mirror', ...(title ? { title } : {}), kind: o.kind === 'concave' || o.kind === 'convex' ? o.kind : 'plane', f: number(o.f, 1, 100, 10), p: number(o.p, 1, 200, o.kind === 'concave' || o.kind === 'convex' ? 30 : 20) };
}

const NAMES = { plane: ['Επίπεδο κάτοπτρο', 'Plane mirror'], concave: ['Κοίλο κάτοπτρο', 'Concave mirror'], convex: ['Κυρτό κάτοπτρο', 'Convex mirror'] } as const;
export const mirrorTitle = (s: MirrorSpec, lang: Lang): string => NAMES[s.kind][lang === 'el' ? 0 : 1];

/** Distance of the image (above 0: in front of the mirror, where the light really goes) and its size over the object's (below 0: upside down). */
export function mirrorImage(s: MirrorSpec): { q: number; m: number } | null {
  if (s.kind === 'plane') return { q: -s.p, m: 1 };
  const f = s.kind === 'concave' ? s.f : -s.f;
  if (Math.abs(s.p - f) < 1e-9) return null;
  const q = (s.p * f) / (s.p - f);
  return { q, m: -q / s.p };
}

export const describeMirror = (s: MirrorSpec): string => {
  const i = mirrorImage(s), r = (n: number) => String(Math.round(n * 100) / 100);
  return `${s.kind} mirror, ${s.kind === 'plane' ? '' : `f = ${r(s.f)} cm, `}object at ${r(s.p)} cm, ${i ? `image at ${r(Math.abs(i.q))} cm ${i.q > 0 ? 'in front, real, upside down' : 'behind the mirror, virtual, upright'}, ${r(Math.abs(i.m))} times the object` : 'no image (rays come back parallel)'}`;
};

export const mirrorParams = (s: MirrorSpec): DiagramParam[] => [
  ...(s.kind === 'plane' ? [] : [{ name: 'f', label: 'f', value: s.f, min: 1, max: s.f <= 30 ? 30 : 100, step: 1, unit: 'cm', most: 100 }]),
  { name: 'p', label: 'p', value: s.p, min: 1, max: s.p <= 60 ? 60 : 200, step: 1, unit: 'cm', most: 200 },
];

export function layoutMirror(s: MirrorSpec, lang: Lang): DiagramPrim[] {
  const d: DiagramPrim[] = [];
  const el = lang === 'el';
  const plane = s.kind === 'plane', concave = s.kind === 'concave';
  const image = mirrorImage(s);
  // A plane mirror keeps one scale over a stretch of distances, so that the slider is seen to move the object.
  const near = plane ? [30, 60, 200].find((x) => s.p <= x)! : Math.max(s.p, s.f * (concave ? 2.2 : 0.9));
  // An image very far off would shrink the rest to a dot: it is told in words, and the rays leave the drawing.
  const far = !image || Math.abs(image.q) > near * 3;
  const real = !!image && image.q > 0;
  const left = Math.max(near, real && !far ? image!.q : 0) * 1.1;
  const right = Math.max(image && !real && !far ? -image.q : 0, concave ? 0 : plane ? near : s.f * 2.1, near * 0.22) * 1.12;
  const k = 580 / (left + right);
  const [L, R] = [-left * k, right * k];
  const big = image && !far ? Math.abs(image.m) : 1;
  const h = Math.max(16, Math.min(80, 150 / big));
  const tall = Math.max(h, real && !far ? h * big : 0, 62) + 34;
  const ray = (x1: number, y1: number, x2: number, y2: number, c: string, more = {}) => d.push(line(x1, y1, x2, y2, { w: 2.2, c, ...more }));
  /** An arrow head a part of the way, to show which way the light goes. */
  const goes = (x1: number, y1: number, x2: number, y2: number, c: string, part: number) => d.push(line(x1, y1, x1 + (x2 - x1) * part, y1 + (y2 - y1) * part, { w: 2.2, c, arrow: 'end' }));
  /** The light that comes back from (0, y) to the left, up to the edge of the drawing. */
  const back = (y: number, slope: number, to: number, c: string) => {
    let x = to, end = y + slope * to;
    const lim = tall + 24;
    if (Math.abs(end) > lim) { end = Math.sign(end) * lim; x = (end - y) / slope; }
    ray(0, y, x, end, c);
    goes(0, y, x, end, c, 0.4);
  };

  d.push(line(L, 0, R, 0, { w: 1.5, c: GREY }));
  // The mirror, with the back that does not shine; a curved one bends towards its centre.
  const bend = (y: number) => (plane ? 0 : (concave ? -1 : 1) * 18 * (y / tall) ** 6);
  const face: Array<[number, number]> = Array.from({ length: 25 }, (_, i) => { const y = -tall + (2 * tall * i) / 24; return [bend(y), y]; });
  for (let i = 0; i < 24; i += 1) { const [x, y] = face[i]; d.push(line(x + 1, y + 9, x + 11, y, { w: 1.4, c: GREY })); }
  d.push({ t: 'poly', pts: face, w: 4, c: SLATE });

  const ox = -s.p * k;
  const [r1, r2] = [plane ? -h * 0.55 : -h, 0];
  // The first ray: parallel to the axis and back through the focus; at a plane mirror, any ray above the axis.
  const fx = (concave ? -1 : 1) * s.f * k;
  const s1 = plane ? -(r1 + h) / s.p / k : h / fx;
  const s2 = -h / (s.p * k);
  const stop = plane ? Math.min(ox * 0.9, -90) : real && !far ? Math.max(L, -image!.q * k - 26) : L;
  ray(ox, -h, 0, r1, RED); goes(ox, -h, 0, r1, RED, 0.5);
  back(r1, s1, stop, RED);
  ray(ox, -h, 0, r2, ORANGE); goes(ox, -h, 0, r2, ORANGE, 0.5);
  back(r2, s2, stop, ORANGE);
  if (image && !real && !far) {
    const ix = -image.q * k, iy = -h * image.m;
    ray(0, r1, ix, iy, RED, { dash: true, w: 1.6 });
    ray(0, r2, ix, iy, ORANGE, { dash: true, w: 1.6 });
    if (s.kind === 'convex') ray(ix, iy, fx, 0, RED, { dash: true, w: 1.6 });
  }
  // In and out at the same angle to the axis.
  const turn = Math.atan2(h, s.p * k);
  const away = Math.max(62, 15 / Math.sin(turn / 2)), room = turn > 0.12 && away < s.p * k * 0.8;
  d.push(line(ox, 0, ox, -h, { w: 5, c: BLUE, arrow: 'end' }));
  if (image && !far) d.push(line(-image.q * k, 0, -image.q * k, -h * image.m, { w: 5, c: GREEN, arrow: 'end', ...(real ? {} : { dash: true }) }));
  if (!plane) for (const [x, name] of [[fx, 'F'], [2 * fx, el ? 'K' : 'C']] as const) if (x > L && x < R) d.push({ t: 'dot', x, y: 0, r: 4.5, c: PURPLE });
  if (!plane) for (const [x, name] of [[fx, 'F'], [2 * fx, el ? 'K' : 'C']] as const) if (x > L && x < R) beside(d, x, 0, `$${name}$`, -90, { size: 17, c: PURPLE }, 6);
  if (room) {
    const theta = [-1, 1].map((sign) => say(-away * Math.cos(turn / 2), sign * away * Math.sin(turn / 2), '$\\theta$', { size: 16, c: ORANGE }));
    if (!theta.some((l) => { const b = primBounds(l); return d.some((p) => touches(b, p)); })) {
      d.push(...theta);
      for (const a0 of [Math.PI, Math.PI - turn]) d.push({ t: 'arc', cx: 0, cy: 0, r: away - 16, a0, a1: a0 + turn, c: ORANGE, w: 2 });
    }
  }
  beside(d, ox, -h, el ? 'αντικείμενο' : 'object', 90, { size: 15, c: BLUE });
  if (image && !far) beside(d, -image.q * k, -h * image.m, el ? 'είδωλο' : 'image', real ? -90 : 90, { size: 15, c: GREEN });

  let y = tall + 34;
  const measure = (a: number, b: number, text: string, c: string) => { d.push(line(a, y, b, y, { arrow: 'both', w: 1.6, c }), say((a + b) / 2, y + 17, text, { size: 17, c })); };
  measure(ox, 0, `$p = ${plain(s.p, lang)}\\,\\mathrm{cm}$`, BLUE);
  const narrow = Math.min(s.p, Math.abs(image?.q ?? 0)) * k < 110;
  if (image && !far) { if (real || narrow) y += 42; measure(Math.min(0, -image.q * k), Math.max(0, -image.q * k), `$${real ? 'q' : '|q|'} ${equals(Math.abs(image.q), lang)}\\,\\mathrm{cm}$`, GREEN); }
  y += 56;
  const mid = (L + R) / 2;
  if (!image) {
    d.push(say(mid, y, el ? 'Αντικείμενο στην εστία: οι ακτίνες γυρίζουν παράλληλες' : 'Object at the focus: the rays come back parallel', { size: 17, c: SLATE }));
    d.push(say(mid, y + 28, el ? 'Δεν σχηματίζεται είδωλο' : 'No image forms', { size: 17, c: SLATE }));
    return d;
  }
  if (!plane) { d.push(say(mid, y, `$\\frac{1}{p} + \\frac{1}{q} = \\frac{1}{f}$,  $q ${equals(image.q, lang)}\\,\\mathrm{cm}$,  $m = -\\frac{q}{p} ${equals(image.m, lang)}$`, { size: 18, c: SLATE })); y += 36; }
  const size = Math.abs(image.m), same = Math.abs(size - 1) < 1e-9;
  d.push(say(mid, y, el
    ? `Είδωλο ${real ? 'πραγματικό, ανεστραμμένο' : 'φανταστικό, όρθιο'}, ${same ? 'ίσο με το αντικείμενο' : size > 1 ? 'μεγαλύτερο' : 'μικρότερο'}${far ? ' και πολύ μακριά' : ''}`
    : `Image ${real ? 'real, upside down' : 'virtual, upright'}, ${same ? 'as big as the object' : size > 1 ? 'larger' : 'smaller'}${far ? ' and very far away' : ''}`, { size: 17, c: SLATE }));
  if (plane) d.push(say(mid, y + 28, el ? 'Όσο απέχει το αντικείμενο από το κάτοπτρο, τόσο απέχει και το είδωλο' : 'The image is as far behind the mirror as the object is in front', { size: 17, c: SLATE }));
  return d;
}
