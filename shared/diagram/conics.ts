import type { DiagramParam, DiagramPrim } from './types';
import { BLUE, GREEN, GREY, ORANGE, PURPLE, RED, SLATE, line, number, plain, rootOf, say, valued, type Lang } from './exactKit';

/** Circle, ellipse, parabola and hyperbola on axes, with their foci, from their equation or their numbers. */
export interface ConicSpec {
  type: 'conic';
  title?: string;
  kind: 'circle' | 'ellipse' | 'parabola' | 'hyperbola';
  /** The foci stand on y'y, not on x'x. */
  vertical?: boolean;
  /** The radius; half the long axis (ellipse); half the distance of the tops (hyperbola); p of y² = 2px, also below 0. */
  a: number;
  /** The other half axis of an ellipse (never longer than `a`) or a hyperbola; 0 for the rest. */
  b: number;
  /** The centre of the circle. */
  x: number;
  y: number;
}

const KINDS = ['circle', 'ellipse', 'parabola', 'hyperbola'];

export function sanitizeConic(o: Record<string, unknown>, title?: string): ConicSpec | null {
  if (typeof o.kind !== 'string' || !KINDS.includes(o.kind)) return null;
  const kind = o.kind as ConicSpec['kind'];
  let a = number(o.a, kind === 'parabola' ? -50 : 0.1, 50, 3);
  if (Math.abs(a) < 0.05) a = 0.5;
  const b = kind === 'ellipse' ? number(o.b, 0.1, a, a) : kind === 'hyperbola' ? number(o.b, 0.1, 50, 2) : 0;
  const circle = kind === 'circle';
  return { type: 'conic', ...(title ? { title } : {}), kind, ...(!circle && o.vertical === true ? { vertical: true } : {}), a, b, x: circle ? number(o.x, -50, 50, 0) : 0, y: circle ? number(o.y, -50, 50, 0) : 0 };
}

/** Distance of the foci from the middle, and how stretched the curve is. */
export function conicNumbers(s: ConicSpec): { c: number; e: number } {
  if (s.kind === 'ellipse') { const c = Math.sqrt(Math.max(0, s.a ** 2 - s.b ** 2)); return { c, e: c / s.a }; }
  if (s.kind === 'hyperbola') { const c = Math.hypot(s.a, s.b); return { c, e: c / s.a }; }
  return s.kind === 'parabola' ? { c: s.a / 2, e: 1 } : { c: 0, e: 0 };
}

const NAME = { circle: ['Κύκλος', 'Circle'], ellipse: ['Έλλειψη', 'Ellipse'], parabola: ['Παραβολή', 'Parabola'], hyperbola: ['Υπερβολή', 'Hyperbola'] } as const;
export const conicTitle = (s: ConicSpec, lang: Lang) => NAME[s.kind][lang === 'el' ? 0 : 1];

/** The equation as the book writes it, in LaTeX. */
export function conicEquation(s: ConicSpec, lang: Lang): string {
  const n = (v: number) => plain(v, lang);
  if (s.kind === 'circle') {
    const side = (v: string, at: number) => (at ? `(${v} ${at > 0 ? '-' : '+'} ${n(Math.abs(at))})^2` : `${v}^2`);
    return `${side('x', s.x)} + ${side('y', s.y)} = ${n(s.a ** 2)}`;
  }
  const over = (v: string, d: number) => (Math.abs(d - 1) < 1e-9 ? `${v}^2` : `\\frac{${v}^2}{${n(d)}}`);
  const [u, w] = s.vertical ? ['y', 'x'] : ['x', 'y'];
  if (s.kind === 'parabola') { const k = 2 * s.a; return `${w}^2 = ${Math.abs(Math.abs(k) - 1) < 1e-9 ? (k < 0 ? '-' : '') : n(k)}${u}`; }
  if (s.kind === 'hyperbola') return `${over(u, s.a ** 2)} - ${over(w, s.b ** 2)} = 1`;
  return `${over('x', (s.vertical ? s.b : s.a) ** 2)} + ${over('y', (s.vertical ? s.a : s.b) ** 2)} = 1`;
}

/** The same for the graphing tool, which reads plain text: «(x-1)^2+(y-2)^2=9». */
export const conicPlain = (s: ConicSpec): string => conicEquation(s, 'en').replace(/\\frac\{(\w\^2)\}\{([\d.]+)\}/g, '$1/$2').replace(/\s+/g, '');

export const describeConic = (s: ConicSpec): string => {
  const { c, e } = conicNumbers(s), r = (n: number) => String(Math.round(n * 100) / 100);
  const facts = s.kind === 'circle' ? `centre (${r(s.x)}, ${r(s.y)}), radius ${r(s.a)}` : s.kind === 'parabola' ? `p = ${r(s.a)}, focus at ${r(c)} on ${s.vertical ? 'y' : 'x'}` : `a = ${r(s.a)}, b = ${r(s.b)}, foci at ±${r(c)} on ${s.vertical ? 'y' : 'x'}, e = ${r(e)}`;
  return `${s.kind} ${conicPlain(s)}, ${facts}`;
};

export function conicParams(s: ConicSpec): DiagramParam[] {
  const top = Math.abs(s.a) <= 10 && s.b <= 10 && Math.abs(s.x) <= 10 && Math.abs(s.y) <= 10 ? 10 : 50;
  const one = (name: string, label: string, value: number, min: number, max: number): DiagramParam => ({ name, label, value, min, max, step: 0.5 });
  switch (s.kind) {
    case 'circle': return [one('x', 'x₀', s.x, -top, top), one('y', 'y₀', s.y, -top, top), one('a', 'ρ', s.a, 0.5, top)];
    case 'parabola': return [one('a', 'p', s.a, -top, top)];
    // The long axis stays the long one: at α = β it is a circle.
    case 'ellipse': return [one('a', 'α', s.a, s.b, top), one('b', 'β', s.b, Math.min(0.5, s.b), s.a)];
    case 'hyperbola': return [one('a', 'α', s.a, 0.5, top), one('b', 'β', s.b, 0.5, top)];
  }
}

export function setConicParam(s: ConicSpec, name: string, value: number): ConicSpec | null {
  if (name === 'a') return { ...s, a: s.kind === 'parabola' && Math.abs(value) < 0.25 ? 0.5 : value };
  if (name === 'b' && s.b) return { ...s, b: value };
  return (name === 'x' || name === 'y') && s.kind === 'circle' ? { ...s, [name]: value } : null;
}

const stepFor = (range: number, most: number) => { const raw = range / most, p = 10 ** Math.floor(Math.log10(raw)); return [1, 2, 5, 10].map((m) => m * p).find((q) => q >= raw * 0.999)!; };

export function layoutConic(s: ConicSpec, lang: Lang): DiagramPrim[] {
  const p: DiagramPrim[] = [];
  const el = lang === 'el';
  const { c, e } = conicNumbers(s);
  // Along the axis of the foci (u) and across it (w); turned at the end when that axis is y'y.
  let u0: number, u1: number, w0: number, w1: number;
  if (s.kind === 'circle') { const pad = Math.max(0.8, s.a * 0.3); [u0, u1, w0, w1] = [Math.min(0, s.x - s.a) - pad, Math.max(0, s.x + s.a) + pad, Math.min(0, s.y - s.a) - pad, Math.max(0, s.y + s.a) + pad]; }
  else if (s.kind === 'ellipse') { const pad = Math.max(0.4, s.a * 0.28); [u0, u1, w0, w1] = [-s.a - pad, s.a + pad, -s.b - pad, s.b + pad]; }
  else if (s.kind === 'parabola') { const q = Math.abs(s.a); [u0, u1, w0, w1] = s.a > 0 ? [-1.3 * q, 4 * q, -2.95 * q, 2.95 * q] : [-4 * q, 1.3 * q, -2.95 * q, 2.95 * q]; }
  else { const U = Math.max(s.a * 2.3, c * 1.35), W = Math.min(Math.max((s.b / s.a) * U, U * 0.6), U * 1.05); [u0, u1, w0, w1] = [-U, U, -W, W]; }
  const turn = (u: number, w: number): [number, number] => (s.vertical ? [w, u] : [u, w]);
  const [[x0, y0], [x1, y1]] = [turn(u0, w0), turn(u1, w1)];
  const k = Math.min(440 / (x1 - x0), 360 / (y1 - y0));
  const at = (x: number, y: number): [number, number] => [x * k, -y * k];
  const on = (u: number, w: number) => at(...turn(u, w));

  // Squares and numbers.
  const step = stepFor(Math.max(x1 - x0, y1 - y0), 14);
  // As many numbers as fit beside each other, with the longest one of them.
  const widest = Math.max(...[x0, x1].map((v) => String(Math.trunc(v / step) * step).slice(0, 5).length)) * 9 + 11;
  const each = [1, 2, 4, 5, 10].find((n) => n * step * k >= widest) ?? 10;
  for (let i = Math.ceil(x0 / step); i * step <= x1; i++) {
    const [x] = at(i * step, 0);
    p.push(line(x, -y0 * k, x, -y1 * k, { w: 0.8, c: '#e2e8f0' }));
  }
  for (let i = Math.ceil(y0 / step); i * step <= y1; i++) {
    const y = -i * step * k;
    p.push(line(x0 * k, y, x1 * k, y, { w: 0.8, c: '#e2e8f0' }));
  }
  p.push(line(x0 * k, 0, x1 * k + 14, 0, { arrow: 'end', w: 1.6, c: SLATE }), line(0, -y0 * k, 0, -y1 * k - 14, { arrow: 'end', w: 1.6, c: SLATE }));
  p.push(say(x1 * k + 25, 1, '$x$', { size: 17, c: SLATE }), say(0, -y1 * k - 26, '$y$', { size: 17, c: SLATE }));

  const curve = (pts: Array<[number, number]>, closed = false) => p.push({ t: 'poly', pts, w: 3, c: BLUE, ...(closed ? { closed: true } : {}) });
  const dot = (q: [number, number], color: string) => p.push({ t: 'dot', x: q[0], y: q[1], r: 5, c: color });
  const T = Array.from({ length: 97 }, (_, i) => i / 96);
  const facts: string[] = [];
  const n = (v: number) => rootOf(v, lang) ?? plain(v, lang);
  const focus = (v: number) => (s.vertical ? `(0,\\ ${n(v)})` : `(${n(v)},\\ 0)`);
  const F = el ? 'Ε' : 'F';
  /** Named beside the point, on the side where the numbers of the axis are not. */
  const name = (v: number, text: string) => { const [x, y] = on(v, 0); p.push(s.vertical ? say(x + 12, y - 2, text, { size: 18, c: RED, align: 'left' }) : say(x, y - 17, text, { size: 18, c: RED })); };
  if (s.kind === 'circle') {
    curve(T.slice(0, -1).map((t) => at(s.x + s.a * Math.cos(2 * Math.PI * t), s.y + s.a * Math.sin(2 * Math.PI * t))), true);
    const [cx, cy] = at(s.x, s.y), [rx, ry] = at(s.x + s.a * Math.cos(0.6), s.y + s.a * Math.sin(0.6));
    p.push(line(cx, cy, rx, ry, { w: 2.2, c: RED }), say((cx + rx) / 2 - 9, (cy + ry) / 2 - 13, el ? '$ρ$' : '$r$', { size: 18, c: RED }));
    dot([cx, cy], RED);
    p.push(say(cx - 14, cy + (s.y ? 15 : -15), el ? '$K$' : '$C$', { size: 18, c: RED }));
    facts.push(`${el ? 'Κέντρο $K' : 'Centre $C'}(${n(s.x)},\\ ${n(s.y)})$,  ${el ? 'ακτίνα $ρ' : 'radius $r'} ${valued(s.a, lang)}$`);
  } else if (s.kind === 'ellipse') {
    curve(T.slice(0, -1).map((t) => on(s.a * Math.cos(2 * Math.PI * t), s.b * Math.sin(2 * Math.PI * t))), true);
    for (const [v, t] of c * k < 14 ? [] : ([[-c, `$${F}'$`], [c, `$${F}$`]] as const)) { dot(on(v, 0), RED); name(v, t); }
    if (c < 1e-9) facts.push(el ? 'Με $α = β$ οι εστίες συμπίπτουν: κύκλος' : 'With $a = b$ the foci meet: a circle');
    else facts.push(`${el ? 'Εστίες' : 'Foci'} $${F}'${focus(-c)}$, $${F}${focus(c)}$`);
    facts.push(el ? `$γ = \\sqrt{α^2 - β^2} ${valued(c, lang)}$,  $ε = \\frac{γ}{α} ${valued(e, lang)}$` : `$c = \\sqrt{a^2 - b^2} ${valued(c, lang)}$,  $e = \\frac{c}{a} ${valued(e, lang)}$`);
  } else if (s.kind === 'parabola') {
    // Even steps across the axis: w runs, u = w² / 2p follows, as far as the drawing reaches.
    const W = Math.min(w1, Math.sqrt(2 * Math.abs(s.a) * Math.max(Math.abs(u0), Math.abs(u1))));
    curve(T.map((t) => { const w = W * (2 * t - 1); return on((w * w) / (2 * s.a), w); }));
    const [d0, d1] = [on(-c, w0), on(-c, w1)];
    p.push(line(...d0, ...d1, { w: 2.2, c: GREEN, dash: true }));
    p.push(s.vertical ? say(d1[0] - 8, d1[1] + (s.a > 0 ? 14 : -14), '$δ$', { size: 18, c: GREEN }) : say(d1[0] + (s.a > 0 ? -12 : 12), d1[1] + 10, '$δ$', { size: 18, c: GREEN }));
    dot(on(c, 0), RED);
    name(c, `$${F}$`);
    facts.push(`${el ? 'Εστία' : 'Focus'} $${F}${focus(c)}$,  ${el ? 'διευθετούσα' : 'directrix'} $δ: ${s.vertical ? 'y' : 'x'} = ${n(-c)}$`);
  } else {
    const slope = s.b / s.a;
    const A = Math.min(u1, w1 / slope);
    for (const d of [1, -1]) p.push(line(...on(-A, -d * A * slope), ...on(A, d * A * slope), { w: 1.8, c: ORANGE, dash: true }));
    const W = Math.min(w1, s.b * Math.sqrt(Math.max(0, (u1 / s.a) ** 2 - 1)));
    for (const d of [1, -1]) curve(T.map((t) => { const w = W * (2 * t - 1); return on(d * s.a * Math.sqrt(1 + (w / s.b) ** 2), w); }));
    for (const [v, t] of [[-c, `$${F}'$`], [c, `$${F}$`]] as const) { dot(on(v, 0), RED); name(v, t); }
    facts.push(`${el ? 'Εστίες' : 'Foci'} $${F}'${focus(-c)}$, $${F}${focus(c)}$`);
    facts.push(el ? `$γ = \\sqrt{α^2 + β^2} ${valued(c, lang)}$,  $ε = \\frac{γ}{α} ${valued(e, lang)}$` : `$c = \\sqrt{a^2 + b^2} ${valued(c, lang)}$,  $e = \\frac{c}{a} ${valued(e, lang)}$`);
    const m = s.vertical ? s.a / s.b : slope;
    const by = Math.abs(m - 1) < 1e-9 ? '' : tidy(s.vertical ? s.a : s.b, s.vertical ? s.b : s.a, lang);
    facts.push(`${el ? 'Ασύμπτωτες' : 'Asymptotes'} $y = \\pm ${by}x$`);
  }
  numberAxes(p, { x0, x1, y0, y1, k, step, each }, lang);
  const mid = ((x0 + x1) / 2) * k;
  let y = -y0 * k + 38;
  p.push(say(mid, y, `$${conicEquation(s, lang)}$`, { size: 22, c: s.kind === 'circle' ? BLUE : PURPLE }));
  y += 42;
  for (const f of facts) { p.push(say(mid, y, f, { size: 17, c: SLATE })); y += /frac|sqrt/.test(f) ? 36 : 30; }
  return p;
}

/** The numbers of the axes, each moved a little when a line of the drawing would run through it, and left out when it still would. */
function numberAxes(p: DiagramPrim[], v: { x0: number; x1: number; y0: number; y1: number; k: number; step: number; each: number }, lang: Lang) {
  const marks: Array<[number, number, number, number]> = [];
  const boxes: Array<[number, number, number, number]> = [];
  for (const q of p) {
    if (q.t === 'poly') q.pts.forEach((a, i) => { const b = q.pts[i + 1] ?? (q.closed ? q.pts[0] : null); if (b) marks.push([a[0], a[1], b[0], b[1]]); });
    else if (q.t === 'line' && q.c !== '#e2e8f0' && q.c !== SLATE) marks.push([q.x1, q.y1, q.x2, q.y2]);
    else if (q.t === 'label') { const w = q.text.replace(/[$']/g, '').length * 6 + 6, cx = q.align === 'left' ? q.x + w : q.x; boxes.push([cx - w, q.y - 11, cx + w, q.y + 11]); }
    else if (q.t === 'dot') boxes.push([q.x - 5, q.y - 5, q.x + 5, q.y + 5]);
  }
  const free = (cx: number, cy: number, w: number) => {
    const [l, t, r, b] = [cx - w / 2 - 2, cy - 9, cx + w / 2 + 2, cy + 9];
    return !boxes.some(([a, c, d, e]) => a < r && d > l && c < b && e > t) && !marks.some(([ax, ay, bx, by]) => {
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 3));
      for (let i = 0; i <= n; i++) { const [x, y] = [ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n]; if (x > l && x < r && y > t && y < b) return true; }
      return false;
    });
  };
  const wide = (value: number) => plain(value, lang).replace(/[{}]/g, '').length * 8.6;
  const put = (value: number, at: Array<[number, number]>) => {
    const w = wide(value), spot = at.find(([x, y]) => free(x, y, w));
    if (!spot) return;
    p.push(say(spot[0], spot[1], `$${plain(value, lang)}$`, { size: 15, c: GREY }));
    boxes.push([spot[0] - w / 2, spot[1] - 8, spot[0] + w / 2, spot[1] + 8]);
  };
  const { step, each, k } = v;
  // Never so far that it reads as the number of the next line.
  const reach = (step * each * k) / 2;
  for (let i = Math.ceil(v.x0 / step); i * step < v.x1 - 0.5 * step; i++) {
    const x = i * step * k;
    if (i && i % each === 0) put(i * step, [[x, 15], ...([9, -9, 13, -13].filter((d) => Math.abs(d) <= reach).map((d): [number, number] => [x + d, 15])), [x, -15]]);
  }
  for (let i = Math.ceil(v.y0 / step); i * step < v.y1 - 0.5 * step; i++) {
    const y = -i * step * k, w = wide(i * step) / 2 + 7;
    if (i && i % each === 0) put(i * step, [[-w, y], ...([-9, 9, -12, 12].filter((d) => Math.abs(d) <= reach).map((d): [number, number] => [-w, y + d])), [w, y]]);
  }
}

/** 4 over 3 as a fraction, 1 over 2 of decimals as a number. */
function tidy(a: number, b: number, lang: Lang): string {
  const gcd = (x: number, y: number): number => (y ? gcd(y, x % y) : x);
  const [p, q] = [Math.round(a * 100), Math.round(b * 100)];
  if (Math.abs(p - a * 100) > 1e-6 || Math.abs(q - b * 100) > 1e-6) return plain(a / b, lang);
  const g = gcd(p, q);
  return q === g ? String(p / g) : `\\frac{${p / g}}{${q / g}}`;
}
