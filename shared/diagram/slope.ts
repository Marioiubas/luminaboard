import type { DiagramPrim } from './types';
import { BLUE, GREEN, GREY, ORANGE, PURPLE, RED, SLATE, arrowAt, beside, equals, line, plain, rad, say, type Lang } from './exactKit';

/** A body on an inclined plane: angle a in degrees, mass b in kg, coefficient of friction c (0 for a smooth one). */
export interface Slope { a?: number; b?: number; c?: number }
const G = 10;

/** The forces in N and what the body does. Let go from rest, with the same coefficient for staying and for sliding. */
export function slopeNumbers(s: Slope) {
  const w = s.b! * G, along = w * Math.sin(rad(s.a!)), into = w * Math.cos(rad(s.a!)), most = s.c! * into, slides = along > most + 1e-9;
  return { w, along, into, most, slides, T: slides ? most : along, a: slides ? (along - most) / s.b! : 0 };
}
export const describeSlope = (s: Slope): string => {
  const n = slopeNumbers(s), r = (v: number) => String(Math.round(v * 100) / 100);
  return `weight ${r(n.w)} N, along the plane ${r(n.along)} N, into it ${r(n.into)} N, normal force ${r(n.into)} N, ${s.c! > 0 ? `friction ${r(n.T)} N` : 'no friction'}, ${n.slides ? `slides down with ${r(n.a)} m/s²` : 'stays at rest'}, g = 10 m/s²`;
};

export function drawSlope(s: Slope, el: boolean, lang: Lang): DiagramPrim[] {
  const d: DiagramPrim[] = [], n = slopeNumbers(s), up = s.a!, rough = s.c! > 0;
  // A steep one is kept short enough for the slide.
  const sin = Math.sin(rad(up)), cos = Math.cos(rad(up)), L = Math.min(520, 370 / sin), less = 1 - L / 520, W = 150 - 110 * less, base = L * cos, high = L * sin;
  const [B, T] = el ? ['B', 'T'] : ['W', 'f'];
  d.push({ t: 'poly', pts: [[0, 0], [base, 0], [base, -high]], closed: true, fill: '#f1f5f9', c: SLATE, w: 3 });
  // Small strokes under a rough surface.
  if (rough) for (let q = 16; q < L - 8; q += 18) d.push(line(q * cos, -q * sin, q * cos + 9 * Math.cos(rad(up - 125)), -q * sin - 9 * Math.sin(rad(up - 125)), { w: 1.4, c: GREY }));
  const arc = Math.min(66, base * 0.3);
  d.push({ t: 'arc', cx: 0, cy: 0, r: arc, a0: -rad(up), a1: 0, c: PURPLE, w: 2.2 });
  // The body: (0, 0) of `corner` is its middle, x goes up the plane.
  const wide = 84, tall = 58, at = L * (0.56 + 0.45 * less), ox = at * cos - (tall / 2) * sin, oy = -at * sin - (tall / 2) * cos;
  const corner = (x: number, y: number): [number, number] => [ox + x * cos - y * sin, oy - x * sin - y * cos];
  d.push({ t: 'poly', pts: [corner(-wide / 2, -tall / 2), corner(wide / 2, -tall / 2), corner(wide / 2, tall / 2), corner(-wide / 2, tall / 2)], closed: true, fill: '#dbeafe', c: BLUE, w: 2.5, o: 1 });
  const notes: Array<[number, number, string, number, string]> = [];
  // One scale for every force, so that the class can compare them.
  const k = W / n.w;
  const arrow = (x: number, y: number, deg: number, f: number, name: string, c: string, toward: number, w = 3.5) => {
    const p = arrowAt(x, y, deg, f * k, { c, w });
    d.push(p);
    notes.push([p.x2, p.y2, name, toward, c]);
  };
  // The rectangle of the two components.
  for (const [x, y] of [[ox - n.along * k * cos, oy + n.along * k * sin], [ox + n.into * k * sin, oy + n.into * k * cos]]) d.push(line(x, y, ox, oy + W, { w: 1.6, c: GREY, dash: true }));
  arrow(ox, oy, up + 90, n.into, '\\vec{N}', BLUE, up + 90);
  // The friction acts where the body touches the plane.
  if (rough && n.T * k > 6) { const [x, y] = corner(wide / 2, 7 - tall / 2); arrow(x, y, up, n.T, `\\vec{${T}}`, PURPLE, up + 90); }
  arrow(ox, oy, up + 180, n.along, `\\vec{${B}}_x`, GREEN, up + 150);
  arrow(ox, oy, up - 90, n.into, `\\vec{${B}}_y`, ORANGE, up - 60);
  arrow(ox, oy, -90, n.w, `\\vec{${B}}`, RED, -120, 4);
  d.push({ t: 'dot', x: ox, y: oy, r: 4.5, c: SLATE });
  if (up >= 8) d.push({ t: 'arc', cx: ox, cy: oy, r: 44, a0: rad(90 - up), a1: rad(90), c: PURPLE, w: 2 });
  if (n.slides) {
    const [x, y] = corner(-wide / 2 - 8, tall / 2 + 34), p = arrowAt(x, y, up + 180, 62, { c: SLATE, w: 2.6 });
    d.push(p);
    notes.push([(p.x1 + p.x2) / 2, (p.y1 + p.y2) / 2, el ? '\\vec{\\alpha}' : '\\vec{a}', up + 90, SLATE]);
  }
  for (const [x, y, text, toward, c] of notes) beside(d, x, y, `$${text}$`, toward, { size: 22, c }, 5);
  beside(d, (arc + 6) * Math.cos(rad(up / 2)), -(arc + 6) * Math.sin(rad(up / 2)), `$\\varphi = ${plain(up, lang)}^\\circ$`, up / 2, { size: 19, c: PURPLE }, 2);
  d.push(say(...corner(-wide * 0.3, tall * 0.26), '$m$', { size: 18, c: SLATE }));

  let y = Math.max(0, oy + W, ...d.map((p) => (p.t === 'label' ? p.y + 12 : 0))) + 34;
  const [si, co] = el ? ['ημ', 'συν'] : ['\\sin', '\\cos'], mu = `$\\mu = ${plain(s.c!, lang)}$`, N = (v: number) => `${equals(v, lang)}\\,\\mathrm{N}`;
  const tell = (text: string, c = SLATE) => { d.push(say(base / 2, y, text, { size: 19, c })); y += 33; };
  tell(`$m = ${plain(s.b!, lang)}\\,\\mathrm{kg}$,  $${B} = m\\,g ${N(n.w)}$  ($g = 10\\,\\mathrm{m/s^2}$)`, RED);
  tell(`$${B}_x = ${B}\\,${si}\\varphi ${N(n.along)}$,  $${B}_y = ${B}\\,${co}\\varphi ${N(n.into)}$`, GREEN);
  tell(`$N = ${B}_y ${N(n.into)}$${!rough ? (el ? ',  λείο επίπεδο: καμία τριβή' : ',  smooth plane: no friction') : n.slides ? `,  $${T} = \\mu\\,N ${N(n.T)}$  (${mu})` : ''}`, BLUE);
  if (n.slides) {
    y += 4;
    tell(`${el ? 'Γλιστρά προς τα κάτω' : 'It slides down'}: $${el ? '\\alpha' : 'a'} = ${rough ? `\\frac{${B}_x - ${T}}{m}` : `g\\,${si}\\varphi`} ${equals(n.a, lang)}\\,\\mathrm{m/s^2}$`);
  } else {
    tell(`${el ? 'Μένει ακίνητο: η στατική τριβή είναι' : 'It stays at rest: the static friction is'} $${T} = ${B}_x ${N(n.T)}$`);
    tell(`${el ? 'και μπορεί να φτάσει ως' : 'and it can reach'} $\\mu\\,N ${N(n.most)}$  (${mu})`);
  }
  return d;
}
