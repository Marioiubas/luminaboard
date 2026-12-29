import type { DiagramPrim } from './types';
import { BLUE, GREEN, GREY, SLATE, line, say } from './exactKit';

/** Pictures of the sky and of the earth: the solar system, the seasons, the phases of the moon, the two eclipses, the layers of the earth. */
export const SKY = ['solar', 'seasons', 'moonphases', 'suneclipse', 'mooneclipse', 'earthlayers'] as const;
export type SkyKind = (typeof SKY)[number];

type Point = [number, number];
const INK = '#334155', SUN = '#fbbf24', SUN_EDGE = '#d97706', NIGHT = '#1e293b', SEA = '#3b82f6', SEA_EDGE = '#1d4ed8', MOON = '#e2e8f0';
const disc = (cx: number, cy: number, r: number, fill: string, c: string, sw = 2): DiagramPrim => ({ t: 'ellipse', cx, cy, rx: r, ry: r, fill, c, sw });
const area = (pts: Point[], fill: string, c = fill, w = 1): DiagramPrim => ({ t: 'poly', pts, closed: true, fill, c, w });
const arc = (cx: number, cy: number, r: number, from: number, to: number): Point[] => Array.from({ length: 33 }, (_, i): Point => { const a = from + ((to - from) * i) / 32; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
type Side = 'left' | 'right' | 'center';
/** A name, a line or two of explanation under it, and a thin line to the thing itself. */
function tag(x: number, y: number, name: string, side: Side, does = '', to?: Point): DiagramPrim[] {
  const from: Point = side === 'left' ? [x - 5, y] : side === 'right' ? [x + 5, y] : [x, to && to[1] < y ? y - 13 : y + (does ? 34 : 13)];
  return [
    ...(to ? [line(...from, ...to, { w: 1.3, c: GREY })] : []),
    say(x, y, name, { size: 20, c: INK, align: side, bold: true }), ...(does ? does.split('\n').map((text, i) => say(x, y + 22 + 20 * i, text, { size: 16.5, c: SLATE, align: side })) : []),
  ];
}
const under = (y: number, text: string, c = SLATE): DiagramPrim => say(0, y, text, { size: 19, c });

/** Its name in Greek and English, distance from the Sun in astronomical units, place on the picture, size, colours. */
export const PLANETS: Array<[string, string, number, number, number, string, string]> = [
  ['Ερμής', 'Mercury', 0.39, -290, 7, '#a8a29e', '#57534e'], ['Αφροδίτη', 'Venus', 0.72, -246, 12, '#fcd34d', '#b45309'], ['Γη', 'Earth', 1, -194, 13, SEA, SEA_EDGE], ['Άρης', 'Mars', 1.52, -144, 9, '#ef4444', '#991b1b'],
  ['Δίας', 'Jupiter', 5.2, -24, 44, '#fdba74', '#c2410c'], ['Κρόνος', 'Saturn', 9.54, 118, 34, '#fde68a', '#a16207'], ['Ουρανός', 'Uranus', 19.2, 236, 23, '#a5f3fc', '#0e7490'], ['Ποσειδώνας', 'Neptune', 30.1, 338, 22, '#60a5fa', '#1e40af'],
];
function solar(el: boolean): DiagramPrim[] {
  const d: DiagramPrim[] = [], cx = -404;
  for (const [, , , x] of PLANETS) { const R = x - cx, a = Math.asin(Math.min(0.94, 104 / R)); d.push({ t: 'poly', pts: arc(cx, 0, R, -a, a), c: '#cbd5e1', w: 1.6 }); }
  // The belt of asteroids, between Mars and Jupiter.
  for (let i = 0; i < 90; i++) { const chance = (k: number) => { const v = Math.sin(i * k) * 43758.5453; return v - Math.floor(v); }, R = 288 + 20 * chance(12.9898), a = -0.35 + 0.7 * chance(78.233); d.push({ t: 'dot', x: cx + R * Math.cos(a), y: R * Math.sin(a), r: 1.2 + (i % 3) * 0.5, c: '#a8a29e' }); }
  d.push(disc(cx, 0, 66, SUN, SUN_EDGE, 3), say(cx, 0, el ? 'Ήλιος' : 'Sun', { size: 22, c: '#78350f', bold: true }));
  PLANETS.forEach(([gr, en, far, x, r, fill, c], i) => {
    const up = i % 2 === 0, au = (el ? String(far).replace('.', ',') : String(far)) + ' AU';
    // Saturn's rings: behind it, then in front.
    if (en === 'Saturn') d.push({ t: 'ellipse', cx: x, cy: 0, rx: r * 1.75, ry: 13, c: '#a16207', sw: 5 });
    d.push(disc(x, 0, r, fill, c, 2));
    if (en === 'Saturn') d.push({ t: 'poly', pts: arc(0, 0, 1, 0.12, Math.PI - 0.12).map(([u, v]): Point => [x + u * r * 1.75, v * 13]), c: '#a16207', w: 5 });
    if (en === 'Jupiter') { for (const y of [-20, -4, 14]) { const h = Math.sqrt(r * r - y * y) - 2; d.push(line(x - h, y, x + h, y, { c: '#c2410c', w: 3 })); } d.push({ t: 'ellipse', cx: x + 14, cy: 23, rx: 9, ry: 5, fill: '#b91c1c', c: '#b91c1c', sw: 1 }); }
    d.push(...tag(x, up ? -162 : 142, el ? gr : en, 'center', au, [x, up ? -r - 3 : r + 3]));
  });
  d.push(...[[-300, -134, el ? 'Βραχώδεις πλανήτες' : 'Rocky planets'], [-64, 366, el ? 'Γίγαντες πλανήτες' : 'Giant planets']].flatMap(([a, b, name]) => {
    const [x, X] = [Number(a), Number(b)];
    return [{ t: 'poly', pts: [[x, 194], [x, 204], [X, 204], [X, 194]], c: SLATE, w: 2 } as DiagramPrim, say((x + X) / 2, 224, String(name), { size: 19, c: SLATE })];
  }));
  d.push(under(290, el ? 'Ανάμεσα στον Άρη και τον Δία βρίσκεται η ζώνη των αστεροειδών' : 'Between Mars and Jupiter lies the belt of asteroids', GREEN));
  d.push(under(262, el ? '1 AU = 150 εκατομμύρια km, η απόσταση Γης – Ήλιου. Μεγέθη και αποστάσεις δεν είναι σε κλίμακα' : '1 AU = 150 million km, from the Earth to the Sun. Sizes and distances are not to scale'));
  return d;
}

/** A globe with its axis leaning 23.5° to the right, as it does all year. */
function globe(cx: number, cy: number, r: number, dark?: 'left' | 'right'): DiagramPrim[] {
  const a = (23.5 * Math.PI) / 180, u: Point = [Math.sin(a), -Math.cos(a)];
  return [
    line(cx - u[0] * r * 1.5, cy - u[1] * r * 1.5, cx + u[0] * r * 1.5, cy + u[1] * r * 1.5, { c: '#dc2626', w: 3 }),
    disc(cx, cy, r, SEA, SEA_EDGE), ...(dark ? [area(arc(cx, cy, r, dark === 'left' ? Math.PI / 2 : -Math.PI / 2, dark === 'left' ? (3 * Math.PI) / 2 : Math.PI / 2), NIGHT)] : []),
    line(cx - Math.cos(a) * r, cy - Math.sin(a) * r, cx + Math.cos(a) * r, cy + Math.sin(a) * r, { c: '#ffffff', w: 2 }),
  ];
}
function seasons(el: boolean): DiagramPrim[] {
  const d: DiagramPrim[] = [{ t: 'ellipse', cx: 0, cy: 0, rx: 220, ry: 120, c: '#94a3b8', sw: 2.5 }];
  // The way round, seen from above the north: June, September, December, March.
  for (const a of [2.36, 0.78, -0.78, -2.36]) { const p = (t: number): Point => [220 * Math.cos(t), 120 * Math.sin(t)]; d.push(line(...p(a + 0.05), ...p(a - 0.05), { c: '#475569', w: 3, arrow: 'end' })); }
  d.push(disc(0, 0, 42, SUN, SUN_EDGE, 3), say(0, 0, el ? 'Ήλιος' : 'Sun', { size: 20, c: '#78350f', bold: true }));
  d.push(...globe(-220, 0, 32, 'left'), ...globe(220, 0, 32, 'right'), ...globe(0, -120, 24), ...globe(0, 120, 32));
  d.push(...tag(-272, -22, el ? 'Θερινό ηλιοστάσιο' : 'Summer solstice', 'right', el ? '21 Ιουνίου\nαρχίζει το καλοκαίρι' : '21 June\nsummer begins'));
  d.push(...tag(272, -22, el ? 'Χειμερινό ηλιοστάσιο' : 'Winter solstice', 'left', el ? '22 Δεκεμβρίου\nαρχίζει ο χειμώνας' : '22 December\nwinter begins'));
  d.push(...tag(0, -200, el ? 'Εαρινή ισημερία' : 'Spring equinox', 'center', el ? '21 Μαρτίου: αρχίζει η άνοιξη' : '21 March: spring begins'));
  d.push(...tag(0, 190, el ? 'Φθινοπωρινή ισημερία' : 'Autumn equinox', 'center', el ? '23 Σεπτεμβρίου: αρχίζει το φθινόπωρο' : '23 September: autumn begins'));
  d.push(under(254, el ? 'Ο άξονας της Γης γέρνει 23,5° και δείχνει πάντα προς την ίδια κατεύθυνση' : "The Earth's axis leans 23.5° and always points the same way", GREEN));
  d.push(under(282, el ? 'Οι εποχές του βόρειου ημισφαιρίου: καλοκαίρι όταν γέρνει προς τον Ήλιο' : 'The seasons of the northern hemisphere: summer when it leans towards the Sun'));
  return d;
}

/** The Moon as it is seen from Greece: `turn` is how far round it has gone from new moon, in degrees. Waxing, its right side is lit. */
export function litMoon(cx: number, cy: number, r: number, turn: number): DiagramPrim[] {
  const k = Math.cos((turn * Math.PI) / 180), side = turn <= 180 ? 1 : -1, out: DiagramPrim[] = [disc(cx, cy, r, NIGHT, '#64748b')];
  if (turn % 360 === 0) return out;
  const limb = arc(0, 0, r, -Math.PI / 2, Math.PI / 2).map(([x, y]): Point => [cx + side * x, cy + y]), edge = arc(0, 0, r, Math.PI / 2, -Math.PI / 2).map(([x, y]): Point => [cx + side * k * x, cy + y]);
  return [...out, area([...limb, ...edge], '#fef9c3', '#fef9c3')];
}
const PHASES: Array<[string, string]> = [
  ['Νέα Σελήνη', 'New moon'], ['Αύξων μηνίσκος', 'Waxing crescent'], ['Πρώτο τέταρτο', 'First quarter'], ['Αύξων αμφίκυρτος', 'Waxing gibbous'],
  ['Πανσέληνος', 'Full moon'], ['Φθίνων αμφίκυρτος', 'Waning gibbous'], ['Τελευταίο τέταρτο', 'Last quarter'], ['Φθίνων μηνίσκος', 'Waning crescent'],
];
function moonphases(el: boolean): DiagramPrim[] {
  const d: DiagramPrim[] = [{ t: 'ellipse', cx: 0, cy: 0, rx: 104, ry: 104, c: '#94a3b8', sw: 2 }];
  d.push(disc(0, 0, 36, SEA, SEA_EDGE), area(arc(0, 0, 36, Math.PI / 2, (3 * Math.PI) / 2), NIGHT), say(0, 0, el ? 'Γη' : 'Earth', { size: 19, c: '#ffffff', bold: true }));
  PHASES.forEach(([gr, en], i) => {
    const a = (i * Math.PI) / 4, x = 104 * Math.cos(a), y = -104 * Math.sin(a), X = [204, 152, 0, -152, -204, -152, 0, 152][i], Y = [0, -138, -180, -138, 0, 138, 180, 138][i];
    // On its way round, the side that faces the Sun is lit; outside, what is seen from the Earth.
    d.push(disc(x, y, 13, MOON, '#64748b'), area(arc(x, y, 13, Math.PI / 2, (3 * Math.PI) / 2), NIGHT), ...litMoon(X, Y, 26, i * 45));
    const name = el ? gr : en;
    d.push(...(i % 4 === 0 ? tag(X, 44, name, 'center') : i === 2 ? tag(0, -222, name, 'center') : i === 6 ? tag(0, 222, name, 'center') : tag(X + Math.sign(X) * 36, Y, name, X > 0 ? 'left' : 'right')));
  });
  for (const y of [-70, -35, 70, 35]) d.push(line(400, y, 322, y, { c: SUN_EDGE, w: 3.5, arrow: 'end' }));
  d.push(say(362, 0, el ? 'φως του Ήλιου' : 'sunlight', { size: 18, c: SUN_EDGE, bold: true }));
  d.push(under(262, el ? 'Μέσα: η Σελήνη γύρω από τη Γη. Έξω: πώς τη βλέπουμε από την Ελλάδα' : 'Inside: the Moon going round the Earth. Outside: how it looks from the northern hemisphere'));
  d.push(under(290, el ? 'Από πανσέληνο σε πανσέληνο περνούν 29,5 ημέρες' : 'From one full moon to the next: 29.5 days', GREEN));
  return d;
}

/** Sun, a body in its light, and the two shadows behind it, from the lines that touch both: full shadow, and part shadow around it. */
function shadows(sx: number, R: number, bx: number, r: number, to: number): { full: Point[]; part: Point[]; rays: DiagramPrim[] } {
  const far = bx - sx, a = Math.asin((R - r) / far), b = Math.asin((R + r) / far);
  const outer = (s: 1 | -1): [Point, Point] => [[sx + R * Math.sin(a), s * R * Math.cos(a)], [bx + r * Math.sin(a), s * r * Math.cos(a)]];
  const inner = (s: 1 | -1): [Point, Point] => [[sx + R * Math.sin(b), -s * R * Math.cos(b)], [bx - r * Math.sin(b), s * r * Math.cos(b)]];
  const on = ([p, q]: [Point, Point], x: number): Point => [x, q[1] + ((x - q[0]) * (q[1] - p[1])) / (q[0] - p[0])];
  const ray = (l: [Point, Point], c: string) => line(...l[0], ...on(l, to), { c, w: 1.6 });
  return {
    full: [outer(-1)[1], on(outer(-1), to), on(outer(1), to), outer(1)[1]], part: [inner(-1)[1], on(inner(-1), to), on(inner(1), to), inner(1)[1]],
    rays: [ray(outer(1), SUN_EDGE), ray(outer(-1), SUN_EDGE), ray(inner(1), '#fcd34d'), ray(inner(-1), '#fcd34d')],
  };
}
const FULL = '#475569', PART = '#dbe2ea';
function suneclipse(el: boolean): DiagramPrim[] {
  const s = shadows(-330, 76, 90, 26, 262), Ex = 300, r = 80;
  const d: DiagramPrim[] = [area(s.part, PART), area(s.full, FULL), ...s.rays];
  d.push(disc(-330, 0, 76, SUN, SUN_EDGE, 3), say(-330, 0, el ? 'Ήλιος' : 'Sun', { size: 22, c: '#78350f', bold: true }));
  d.push(disc(90, 0, 26, MOON, '#64748b'), area(arc(90, 0, 26, -Math.PI / 2, Math.PI / 2), NIGHT), disc(Ex, 0, r, SEA, SEA_EDGE), area(arc(Ex, 0, r, -Math.PI / 2, Math.PI / 2), NIGHT));
  // What the two shadows reach on the Earth.
  d.push({ t: 'poly', pts: arc(Ex, 0, r, Math.PI - 0.72, Math.PI + 0.72), c: '#94a3b8', w: 8 }, { t: 'poly', pts: arc(Ex, 0, r, Math.PI - 0.17, Math.PI + 0.17), c: '#020617', w: 9 });
  d.push(...tag(90, -116, el ? 'Σελήνη' : 'Moon', 'center', '', [90, -29]), ...tag(Ex, -132, el ? 'Γη' : 'Earth', 'center', '', [Ex, -83]));
  d.push(...tag(110, 124, el ? 'Σκιά' : 'Umbra', 'right', el ? 'ολική έκλειψη' : 'total eclipse', [186, 0]), ...tag(224, 164, el ? 'Παρασκιά' : 'Penumbra', 'right', el ? 'μερική έκλειψη' : 'partial eclipse', [212, 34]));
  d.push(under(224, el ? 'Η Σελήνη περνά ανάμεσα στον Ήλιο και τη Γη: γίνεται μόνο με νέα Σελήνη' : 'The Moon passes between the Sun and the Earth: only at new moon', GREEN), under(252, el ? 'Μεγέθη και αποστάσεις δεν είναι σε κλίμακα' : 'Sizes and distances are not to scale'));
  return d;
}
function mooneclipse(el: boolean): DiagramPrim[] {
  const s = shadows(-330, 82, 60, 48, 390);
  const d: DiagramPrim[] = [area(s.part, PART), area(s.full, FULL), ...s.rays];
  d.push({ t: 'poly', pts: arc(60, 0, 220, -0.62, 0.62), c: '#94a3b8', w: 2 });
  d.push(disc(-330, 0, 82, SUN, SUN_EDGE, 3), say(-330, 0, el ? 'Ήλιος' : 'Sun', { size: 22, c: '#78350f', bold: true }));
  d.push(disc(60, 0, 48, SEA, SEA_EDGE), area(arc(60, 0, 48, -Math.PI / 2, Math.PI / 2), NIGHT), disc(280, 0, 15, '#b45309', '#7c2d12'));
  d.push(...tag(60, -120, el ? 'Γη' : 'Earth', 'center', '', [60, -51]), ...tag(280, -206, el ? 'Σελήνη' : 'Moon', 'center', el ? 'κοκκινωπή μέσα στη σκιά' : 'reddish in the shadow', [280, -18]));
  d.push(...tag(150, 176, el ? 'Σκιά' : 'Umbra', 'right', '', [196, 14]), ...tag(330, 180, el ? 'Παρασκιά' : 'Penumbra', 'center', '', [330, 82]));
  d.push(under(226, el ? 'Η Γη μπαίνει ανάμεσα στον Ήλιο και τη Σελήνη: γίνεται μόνο με πανσέληνο' : 'The Earth comes between the Sun and the Moon: only at full moon', GREEN), under(254, el ? 'Μεγέθη και αποστάσεις δεν είναι σε κλίμακα' : 'Sizes and distances are not to scale'));
  return d;
}

function earthlayers(el: boolean): DiagramPrim[] {
  // Radii as they are: 6 370 km for the whole, 5 710 to the lower mantle, 3 470 for the core, 1 220 for its inner part.
  const R = 220, k = R / 6370, x = -130, d: DiagramPrim[] = [];
  d.push(disc(x, 0, R, '#c2410c', '#78350f', 5), disc(x, 0, 5710 * k, '#f97316', '#c2410c'), disc(x, 0, 3470 * k, '#fbbf24', '#d97706'), disc(x, 0, 1220 * k, '#fef9c3', '#ca8a04'));
  const at = (r: number, a: number): Point => [x + r * k * Math.cos(a), r * k * Math.sin(a)];
  const rows: Array<[string, string, string, string, Point]> = [
    ['Φλοιός', 'Crust', 'στερεός, 5 – 70 km', 'solid, 5 – 70 km', at(6370, -0.93)], ['Ανώτερος μανδύας', 'Upper mantle', 'έως τα 660 km', 'down to 660 km', at(6040, -0.42)], ['Κατώτερος μανδύας', 'Lower mantle', 'έως τα 2.900 km', 'down to 2,900 km', at(4600, 0)],
    ['Εξωτερικός πυρήνας', 'Outer core', 'υγρός, έως τα 5.150 km', 'liquid, down to 5,150 km', at(2400, 0.5)], ['Εσωτερικός πυρήνας', 'Inner core', 'στερεός, έως το κέντρο, 6.370 km', 'solid, to the centre, 6,370 km', at(500, 1.2)],
  ];
  rows.forEach(([gr, en, does, doing, to], i) => d.push({ t: 'dot', x: to[0], y: to[1], r: 3, c: SLATE }, ...tag(150, -176 + i * 84, el ? gr : en, 'left', el ? does : doing, to)));
  d.push(under(256, el ? 'Όσο πιο βαθιά, τόσο πιο μεγάλη θερμοκρασία και πίεση: στο κέντρο πάνω από 5.000 °C' : 'The deeper, the hotter and the more pressed: over 5,000 °C at the centre', BLUE));
  return d;
}

export const drawSky = (kind: SkyKind, el: boolean): DiagramPrim[] => ({ solar, seasons, moonphases, suneclipse, mooneclipse, earthlayers })[kind](el).map((p) => ('fill' in p && p.fill ? { ...p, o: 1 } : p));

/** In words, for the AI that answers questions about the slide. */
export const describeSky = (kind: SkyKind): string => ({
  solar: `the Sun and the planets in order with their distance in AU: ${PLANETS.map(([, en, far]) => `${en} ${far}`).join(', ')}; asteroid belt between Mars and Jupiter; rocky planets up to Mars, giants after it; not to scale`,
  seasons: 'the Earth at four places of its orbit, axis leaning 23.5° the same way: 21 June summer solstice, 23 September autumn equinox, 22 December winter solstice, 21 March spring equinox, for the northern hemisphere',
  moonphases: 'the Moon at eight places round the Earth with sunlight from the right, and how each looks: new moon, waxing crescent, first quarter, waxing gibbous, full moon, waning gibbous, last quarter, waning crescent',
  suneclipse: 'Sun, Moon, Earth in a line: the umbra of the Moon gives a total eclipse on a small part of the Earth, its penumbra a partial one; only at new moon',
  mooneclipse: 'Sun, Earth, Moon in a line: the Moon in the umbra of the Earth looks reddish, the penumbra lies around it; only at full moon',
  earthlayers: 'crust 5–70 km, upper mantle to 660 km, lower mantle to 2900 km, liquid outer core to 5150 km, solid inner core to the centre at 6370 km',
})[kind];
