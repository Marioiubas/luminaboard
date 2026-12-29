import type { DiagramParam, DiagramPrim } from './types';
import { BLUE, GREEN, GREY, ORANGE, PURPLE, RED, SLATE, equals, line, number, plain, say, type Lang } from './exactKit';

/** A thin lens with an object in front of it: where the rays that pass through it really meet. */
export interface LensSpec {
  type: 'lens';
  title?: string;
  kind: 'converging' | 'diverging';
  /** Focal length and distance of the object, both above 0, in cm. */
  f: number;
  p: number;
}

export function sanitizeLens(o: Record<string, unknown>, title?: string): LensSpec {
  return { type: 'lens', ...(title ? { title } : {}), kind: o.kind === 'diverging' ? 'diverging' : 'converging', f: number(o.f, 1, 100, 10), p: number(o.p, 1, 200, 15) };
}

export const lensTitle = (s: LensSpec, lang: Lang) => (s.kind === 'converging' ? (lang === 'el' ? 'Συγκλίνων φακός' : 'Converging lens') : lang === 'el' ? 'Αποκλίνων φακός' : 'Diverging lens');

/** Distance of the image (below 0: on the side of the object, seen but not caught) and its size over the object's (below 0: upside down). */
export function lensImage(s: LensSpec): { q: number; m: number } | null {
  const f = s.kind === 'converging' ? s.f : -s.f;
  if (Math.abs(s.p - f) < 1e-9) return null;
  const q = (s.p * f) / (s.p - f);
  return { q, m: -q / s.p };
}

export const describeLens = (s: LensSpec): string => {
  const i = lensImage(s), r = (n: number) => String(Math.round(n * 100) / 100);
  return `${s.kind} lens, f = ${r(s.f)} cm, object at ${r(s.p)} cm, ${i ? `image at ${r(i.q)} cm, ${i.q > 0 ? 'real, upside down' : 'virtual, upright'}, ${r(Math.abs(i.m))} times the object` : 'no image (rays come out parallel)'}`;
};

export const lensParams = (s: LensSpec): DiagramParam[] => {
  const top = s.p <= 60 && s.f <= 30 ? [30, 60] : [100, 200];
  return [{ name: 'f', label: 'f', value: s.f, min: 1, max: top[0], step: 1, unit: 'cm', most: 100 }, { name: 'p', label: 'p', value: s.p, min: 1, max: top[1], step: 1, unit: 'cm', most: 200 }];
};

export function layoutLens(s: LensSpec, lang: Lang): DiagramPrim[] {
  const d: DiagramPrim[] = [];
  const el = lang === 'el';
  const image = lensImage(s);
  const converging = s.kind === 'converging';
  const near = Math.max(s.p, s.f * 1.35);
  // An image very far off would shrink the rest to a dot: it is told in words, and the rays leave the drawing.
  const far = !image || Math.abs(image.q) > near * 3.2;
  const real = !!image && image.q > 0;
  const left = Math.max(near, image && !real && !far ? -image.q : 0) * 1.12;
  const right = Math.max(s.f * 1.35, image && real && !far ? image.q : 0, far && real ? near * 1.6 : 0, near * 0.7) * 1.12;
  const k = 560 / (left + right);
  const [L, R] = [-left * k, right * k];
  const big = image && !far ? Math.abs(image.m) : 1;
  const h = Math.max(16, Math.min(78, 150 / big));
  const tall = Math.max(h, image && !far ? h * big : 0, 60) + 34;
  const X = (v: number) => v * k;
  const ray = (x1: number, y1: number, x2: number, y2: number, color: string, more: Partial<Extract<DiagramPrim, { t: 'line' }>> = {}) => d.push(line(x1, y1, x2, y2, { w: 2.2, c: color, ...more }));
  /** From (0, y) with a slope to the edge of the drawing, or to its top and bottom. */
  const out = (y: number, slope: number, to: number, color: string, more = {}) => {
    let x = to, end = y + slope * to;
    const lim = tall + 26;
    if (Math.abs(end) > lim) { end = Math.sign(end) * lim; x = (end - y) / slope; }
    ray(0, y, x, end, color, more);
  };

  d.push(line(L, 0, R, 0, { w: 1.5, c: GREY }));
  // The thin lens: a line whose ends point outwards when it brings the light together.
  d.push(line(0, -tall, 0, tall, { w: 3.5, c: SLATE }));
  for (const y of [-tall, tall]) { const dy = (y < 0 ? 1 : -1) * (converging ? 12 : -12); d.push({ t: 'poly', pts: [[-10, y + dy], [0, y], [10, y + dy]], w: 3.5, c: SLATE }); }
  for (const [v, name] of [[-s.f, converging ? 'F' : "F'"], [s.f, converging ? "F'" : 'F']] as const) d.push({ t: 'dot', x: X(v), y: 0, r: 4.5, c: PURPLE }, say(X(v) + (v > 0 ? 15 : 0), v > 0 ? -15 : 18, `$${name}$`, { size: 17, c: PURPLE }));

  const ox = X(-s.p);
  const f = X(s.f), end = R;
  // Parallel to the axis, then through the far focus (or as if from the near one).
  const s1 = (converging ? h : -h) / f;
  // Straight through the middle.
  const s2 = h / X(s.p);
  const stop = real && !far ? Math.min(R, X(image!.q) + 26) : end;
  ray(ox, -h, 0, -h, RED);
  d.push(line(ox, -h, ox * 0.45, -h, { w: 2.2, c: RED, arrow: 'end' }));
  out(-h, s1, stop, RED);
  ray(ox, -h, 0, 0, ORANGE);
  out(0, s2, stop, ORANGE);
  if (image && !real && !far) {
    const ix = X(image.q);
    ray(0, -h, ix, -h + s1 * ix, RED, { dash: true, w: 1.6 });
    if (converging) ray(ox, -h, ix, s2 * ix, ORANGE, { dash: true, w: 1.6 });
    else ray(ix, -h + s1 * ix, X(-s.f), 0, RED, { dash: true, w: 1.6 });
  }
  d.push(line(ox, 0, ox, -h, { w: 5, c: BLUE, arrow: 'end' }), say(ox, converging && image && !real && !far ? 38 : -h - 15, el ? 'αντικείμενο' : 'object', { size: 15, c: BLUE }));
  if (image && !far) {
    const [ix, iy] = [X(image.q), -h * image.m];
    d.push(line(ix, 0, ix, iy, { w: 5, c: GREEN, arrow: 'end', ...(real ? {} : { dash: true }) }));
    // Where no ray passes: under the tip and to its left, over the tip, or (between two rays) under the axis.
    const name = el ? 'είδωλο' : 'image';
    d.push(real ? say(ix + 4, iy + 17, name, { size: 15, c: GREEN, align: 'right' }) : say(ix, converging ? iy - 17 : 38, name, { size: 15, c: GREEN }));
  }
  // The distances, under the drawing.
  let y = tall + 34;
  const measure = (a: number, b: number, text: string, color: string) => { d.push(line(a, y, b, y, { arrow: 'both', w: 1.6, c: color }), say((a + b) / 2, y + 17, text, { size: 17, c: color })); };
  measure(ox, 0, `$p = ${plain(s.p, lang)}\\,\\mathrm{cm}$`, BLUE);
  if (image && !far) { if (!real) y += 42; measure(Math.min(0, X(image.q)), Math.max(0, X(image.q)), `$${real ? 'q' : '|q|'} ${equals(Math.abs(image.q), lang)}\\,\\mathrm{cm}$`, GREEN); }
  y += 56;
  const mid = (L + R) / 2;
  if (!image) {
    d.push(say(mid, y, el ? 'Αντικείμενο στην εστία: οι ακτίνες βγαίνουν παράλληλες' : 'Object at the focus: the rays come out parallel', { size: 17, c: SLATE }));
    d.push(say(mid, y + 28, el ? 'Δεν σχηματίζεται είδωλο' : 'No image forms', { size: 17, c: SLATE }));
  } else {
    d.push(say(mid, y, `$\\frac{1}{p} + \\frac{1}{q} = \\frac{1}{f}$,  $q ${equals(image.q, lang)}\\,\\mathrm{cm}$,  $m = -\\frac{q}{p} ${equals(image.m, lang)}$`, { size: 18, c: SLATE }));
    const size = Math.abs(image.m), same = Math.abs(size - 1) < 1e-9;
    d.push(say(mid, y + 36, el
      ? `Είδωλο ${real ? 'πραγματικό, ανεστραμμένο' : 'φανταστικό, όρθιο'}, ${same ? 'ίσο με το αντικείμενο' : size > 1 ? 'μεγαλύτερο' : 'μικρότερο'}${far ? ' και πολύ μακριά' : ''}`
      : `Image ${real ? 'real, upside down' : 'virtual, upright'}, ${same ? 'as big as the object' : size > 1 ? 'larger' : 'smaller'}${far ? ' and very far away' : ''}`, { size: 17, c: SLATE }));
  }
  return d;
}
