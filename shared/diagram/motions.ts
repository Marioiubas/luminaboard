import type { DiagramParam, DiagramPrim } from './types';
import { BLUE, GREEN, GREY, ORANGE, PURPLE, RED, SLATE, arrowAt, beside, equals, line, number, plain, rad, say, type Lang } from './exactKit';

/** A body going round at a steady speed: its velocity along the tangent, and what turns it towards the centre. */
export interface CircularSpec {
  type: 'circular';
  title?: string;
  /** Radius in m, speed in m/s, and mass in kg when the force is asked for. */
  r: number;
  v: number;
  m?: number;
}

/** Two bodies joined by a rope over a pulley: both hanging, or the first on a smooth table. */
export interface PulleySpec {
  type: 'pulley';
  title?: string;
  kind: 'hanging' | 'table';
  /** In kg. */
  m1: number;
  m2: number;
}

const G = 10;

export const sanitizeCircular = (o: Record<string, unknown>, title?: string): CircularSpec => ({ type: 'circular', ...(title ? { title } : {}), r: number(o.r, 0.1, 1000, 2), v: number(o.v, 0.1, 1000, 4), ...(typeof o.m === 'number' ? { m: number(o.m, 0.1, 1000, 1) } : {}) });
export const sanitizePulley = (o: Record<string, unknown>, title?: string): PulleySpec => ({ type: 'pulley', ...(title ? { title } : {}), kind: o.kind === 'table' ? 'table' : 'hanging', m1: number(o.m1, 0.1, 100, 3), m2: number(o.m2, 0.1, 100, 2) });

export const circularTitle = (_: CircularSpec, lang: Lang) => (lang === 'el' ? 'Ομαλή κυκλική κίνηση' : 'Uniform circular motion');
export const pulleyTitle = (s: PulleySpec, lang: Lang) => (s.kind === 'table' ? (lang === 'el' ? 'Σώμα σε λείο τραπέζι και σώμα που κρέμεται' : 'A body on a smooth table and one hanging') : lang === 'el' ? 'Δύο σώματα σε τροχαλία' : 'Two bodies on a pulley');

export const circularNumbers = (s: CircularSpec) => ({ a: (s.v * s.v) / s.r, omega: s.v / s.r, T: (2 * Math.PI * s.r) / s.v, F: ((s.m ?? 0) * s.v * s.v) / s.r });
/** The acceleration is above 0 when the second body goes up and the first down (on the table: when the first is pulled along). */
export const pulleyNumbers = (s: PulleySpec) => {
  const all = s.m1 + s.m2;
  return s.kind === 'table' ? { a: (s.m2 * G) / all, T: (s.m1 * s.m2 * G) / all, w1: s.m1 * G, w2: s.m2 * G } : { a: ((s.m1 - s.m2) * G) / all, T: (2 * s.m1 * s.m2 * G) / all, w1: s.m1 * G, w2: s.m2 * G };
};

const r2 = (n: number) => String(Math.round(n * 100) / 100);
export const describeCircular = (s: CircularSpec) => { const n = circularNumbers(s); return `uniform circular motion, r = ${r2(s.r)} m, v = ${r2(s.v)} m/s, centripetal acceleration ${r2(n.a)} m/s², period ${r2(n.T)} s${s.m ? `, m = ${r2(s.m)} kg, centripetal force ${r2(n.F)} N` : ''}`; };
export const describePulley = (s: PulleySpec) => { const n = pulleyNumbers(s); return `${s.kind === 'table' ? 'body 1 on a smooth table, body 2 hanging' : 'two hanging bodies'} over a pulley, m1 = ${r2(s.m1)} kg, m2 = ${r2(s.m2)} kg, acceleration ${r2(Math.abs(n.a))} m/s², tension ${r2(n.T)} N, g = ${G}`; };

const slider = (name: string, label: string, value: number, unit: string, most = 1000): DiagramParam => { const max = value <= 10 ? 10 : value <= 50 ? 50 : value <= 100 ? 100 : 1000; return { name, label, value, min: value < 0.5 ? value : 0.5, max, step: max <= 10 ? 0.5 : 1, unit, least: 0.1, most }; };
export const circularParams = (s: CircularSpec): DiagramParam[] => [slider('r', 'r', s.r, 'm'), slider('v', 'υ', s.v, 'm/s'), ...(s.m ? [slider('m', 'm', s.m, 'kg')] : [])];
export const pulleyParams = (s: PulleySpec): DiagramParam[] => [slider('m1', 'm₁', s.m1, 'kg', 100), slider('m2', 'm₂', s.m2, 'kg', 100)];

export function layoutCircular(s: CircularSpec, lang: Lang): DiagramPrim[] {
  const el = lang === 'el';
  const d: DiagramPrim[] = [];
  const n = circularNumbers(s), R = 150;
  const [V, A, F, W] = el ? ['\\vec{\\upsilon}', '\\vec{\\alpha}_\\kappa', '\\vec{F}_\\kappa', '\\omega'] : ['\\vec{v}', '\\vec{a}_c', '\\vec{F}_c', '\\omega'];
  // Longer for more, never past the centre nor off the drawing.
  const long = 46 + (74 * s.v) / (s.v + 5), inward = 40 + (76 * n.a) / (n.a + 10);
  d.push({ t: 'ellipse', cx: 0, cy: 0, rx: R, ry: R, sw: 2.5, c: GREY });
  const at = (deg: number) => [R * Math.cos(rad(deg)), -R * Math.sin(rad(deg))] as const;
  const [ex, ey] = at(-70);
  d.push(line(0, 0, ex, ey, { w: 2, c: SLATE, dash: true }), { t: 'dot', x: 0, y: 0, r: 5, c: SLATE });
  const tips: Array<[number, number, string, number, string]> = [];
  for (const deg of [35, 160]) {
    const [x, y] = at(deg);
    const v = arrowAt(x, y, deg + 90, long, { c: RED });
    const inwards = arrowAt(x, y, deg + 180, inward, { c: s.m ? PURPLE : GREEN });
    d.push(v, inwards);
    tips.push([v.x2, v.y2, V, deg + 70, RED], [inwards.x2, inwards.y2, s.m ? F : A, deg + 230, s.m ? PURPLE : GREEN]);
    d.push({ t: 'dot', x, y, r: 10, c: BLUE });
  }
  beside(d, 0, 0, el ? 'Κ' : 'O', -160, { size: 19, c: SLATE, bold: true });
  beside(d, ex / 2, ey / 2, '$r$', 0, { size: 20, c: SLATE });
  for (const [x, y, text, toward, c] of tips) beside(d, x, y, `$${text}$`, toward, { size: 21, c }, 4);
  let y = R + 62;
  const tell = (text: string, gap = 46) => { d.push(say(0, y, text, { size: 18, c: SLATE })); y += gap; };
  const [v, a] = el ? ['\\upsilon', '\\alpha_\\kappa'] : ['v', 'a_c'];
  tell(`$r = ${plain(s.r, lang)}\\,\\mathrm{m}$,  $${v} = ${plain(s.v, lang)}\\,\\mathrm{m/s}$${s.m ? `,  $m = ${plain(s.m, lang)}\\,\\mathrm{kg}$` : ''}`, 40);
  tell(`$${a} = \\frac{${v}^2}{r} ${equals(n.a, lang)}\\,\\mathrm{m/s^2}$${s.m ? `,  $${el ? 'F_\\kappa' : 'F_c'} = \\frac{m${v}^2}{r} ${equals(n.F, lang)}\\,\\mathrm{N}$` : ''}`);
  tell(`$${W} = \\frac{${v}}{r} ${equals(n.omega, lang)}\\,\\mathrm{rad/s}$,  $T = \\frac{2\\pi r}{${v}} ${equals(n.T, lang)}\\,\\mathrm{s}$`, 44);
  tell(el ? 'Η ταχύτητα κρατά το μέτρο της, αλλάζει διεύθυνση' : 'The velocity keeps its size and changes direction');
  return d;
}

export function layoutPulley(s: PulleySpec, lang: Lang): DiagramPrim[] {
  const el = lang === 'el';
  const d: DiagramPrim[] = [];
  const n = pulleyNumbers(s);
  const wheel = 44;
  const [T, W, N, ACC] = ['\\vec{T}', el ? '\\vec{w}' : '\\vec{W}', '\\vec{N}', el ? '\\vec{\\alpha}' : '\\vec{a}'];
  // One scale for every force, so that the class can compare them.
  const k = 96 / Math.max(n.w1, n.w2, n.T);
  const force = (f: number) => Math.max(18, f * k);
  const most = Math.max(s.m1, s.m2);
  const side = (m: number) => 40 + 24 * Math.cbrt(m / most);
  const notes: Array<[number, number, string, number, string]> = [];
  const hatch = (x1: number, x2: number, y: number) => { d.push(line(x1, y, x2, y, { w: 3, c: SLATE })); for (let x = x1 + 8; x < x2; x += 16) d.push(line(x, y, x + 10, y - 10, { w: 1.4, c: GREY })); };
  const block = (x: number, y: number, m: number) => { const b = side(m); d.push({ t: 'rect', x: x - b / 2, y: y - b / 2, w: b, h: b, r: 4, fill: '#dbeafe', c: BLUE, sw: 2.5, o: 1 }); return b; };
  const pull = (x: number, y: number, deg: number, f: number, name: string, c: string, toward: number) => { const a = arrowAt(x, y, deg, force(f), { c }); d.push(a); notes.push([a.x2, a.y2, name, toward, c]); };
  const drum = () => d.push({ t: 'ellipse', cx: 0, cy: 0, rx: wheel, ry: wheel, fill: '#f1f5f9', c: SLATE, sw: 3, o: 1 }, { t: 'dot', x: 0, y: 0, r: 5, c: SLATE });
  const moves = (x: number, y: number, deg: number, toward: number) => { const a = arrowAt(x, y, deg, 46, { w: 2.5, c: ORANGE }); d.push(a); notes.push([(a.x1 + a.x2) / 2, (a.y1 + a.y2) / 2, ACC, toward, ORANGE]); };
  const named = (x: number, y: number, name: string) => d.push(say(x, y, `$${name}$`, { size: 19, c: SLATE }));
  let low = 0;
  const down = n.a > 0;
  const still = Math.abs(n.a) < 1e-9;
  if (s.kind === 'hanging') {
    hatch(-90, 90, -92);
    d.push(line(0, -92, 0, 0, { w: 4, c: SLATE }));
    drum();
    for (const [i, m, w] of [[1, s.m1, n.w1], [2, s.m2, n.w2]] as const) {
      const x = i === 1 ? -wheel : wheel, out = i === 1 ? 180 : 0, b = side(m), y = 158 + b / 2;
      d.push(line(x, 0, x, y - b / 2, { w: 2.5, c: SLATE }));
      block(x, y, m);
      pull(x, y - b / 2, 90, n.T, T, RED, out);
      pull(x, y + b / 2, -90, w, `${W}_${i}`, GREEN, out);
      named(x, y, `m_${i}`);
      if (!still) moves(x + (i === 1 ? -1 : 1) * (b / 2 + 26), y + ((i === 1) === down ? -23 : 23), (i === 1) === down ? -90 : 90, out);
      low = Math.max(low, y + b / 2 + force(w));
    }
  } else {
    const b1 = side(s.m1), b2 = side(s.m2), top = -wheel + b1 / 2, x1 = -250;
    // The table: its top holds the first body so that the rope runs level to the wheel.
    d.push({ t: 'rect', x: -340, y: top, w: 290, h: 12, r: 2, fill: '#e2e8f0', c: SLATE, sw: 2, o: 1 }, line(-322, top + 12, -322, 236, { w: 4, c: SLATE }), line(-96, top + 12, -96, 236, { w: 4, c: SLATE }));
    d.push(line(-52, top + 6, 0, 0, { w: 4, c: SLATE }));
    drum();
    d.push(line(x1 + b1 / 2, -wheel, 0, -wheel, { w: 2.5, c: SLATE }));
    const y2 = 150 + b2 / 2;
    d.push(line(wheel, 0, wheel, y2 - b2 / 2, { w: 2.5, c: SLATE }));
    block(x1, -wheel, s.m1); block(wheel, y2, s.m2);
    pull(x1 + b1 / 2, -wheel, 0, n.T, T, RED, 90);
    pull(x1, -wheel - b1 / 2, 90, n.w1, N, PURPLE, 180);
    pull(x1, top, -90, n.w1, `${W}_1`, GREEN, 180);
    pull(wheel, y2 - b2 / 2, 90, n.T, T, RED, 0);
    pull(wheel, y2 + b2 / 2, -90, n.w2, `${W}_2`, GREEN, 0);
    named(x1, -wheel, 'm_1'); named(wheel, y2, 'm_2');
    moves(x1 + b1 / 2 + 14, -wheel - 62, 0, 90);
    moves(wheel + b2 / 2 + 24, y2 - 23, -90, 0);
    low = Math.max(236, y2 + b2 / 2 + force(n.w2));
  }
  for (const [x, y, text, toward, c] of notes) beside(d, x, y, `$${text}$`, toward, { size: 20, c }, 5);
  low = Math.max(low, ...d.map((p) => (p.t === 'label' ? p.y + 14 : 0)));
  let y = low + 36;
  const mid = s.kind === 'table' ? -110 : 0;
  const tell = (text: string, gap = 44) => { d.push(say(mid, y, text, { size: 18, c: SLATE })); y += gap; };
  const kg = (v: number) => `${plain(v, lang)}\\,\\mathrm{kg}`;
  const acc = el ? '\\alpha' : 'a', w = el ? 'w' : 'W';
  tell(`$m_1 = ${kg(s.m1)}$,  $m_2 = ${kg(s.m2)}$,  $g = ${G}\\,\\mathrm{m/s^2}$`, 30);
  tell(`$${w}_1 ${equals(n.w1, lang)}\\,\\mathrm{N}$,  $${w}_2 ${equals(n.w2, lang)}\\,\\mathrm{N}$`, 40);
  const [big, small] = s.m2 > s.m1 ? ['m_2', 'm_1'] : ['m_1', 'm_2'];
  tell(`$${acc} = \\frac{${s.kind === 'table' ? 'm_2' : `(${big} - ${small})`}g}{m_1 + m_2} ${equals(Math.abs(n.a), lang)}\\,\\mathrm{m/s^2}$`, 48);
  tell(`$T = \\frac{${s.kind === 'table' ? '' : '2'}m_1 m_2 g}{m_1 + m_2} ${equals(n.T, lang)}\\,\\mathrm{N}$`, 42);
  tell(still ? (el ? 'Ίσες μάζες: ισορροπία' : 'Equal masses: balance')
    : s.kind === 'table' ? (el ? 'Τα δύο σώματα έχουν την ίδια επιτάχυνση' : 'Both bodies have the same acceleration')
      : el ? `Κατεβαίνει το σώμα ${down ? 1 : 2}, ανεβαίνει το σώμα ${down ? 2 : 1}` : `Body ${down ? 1 : 2} goes down, body ${down ? 2 : 1} goes up`);
  return d;
}
