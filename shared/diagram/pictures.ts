import type { DiagramPrim } from './types';
import { SKY, describeSky, drawSky, type SkyKind } from './sky';
import { BLUE, GREEN, GREY, ORANGE, PURPLE, RED, SLATE, line, say } from './exactKit';

/** Pictures of the biology and earth science of school, with every part named: the systems of the body, the cell, the nerve cell, a volcano. */
export const PICTURES = ['digestive', 'circulation', 'respiratory', 'neuron', 'animalcell', 'plantcell', 'volcano', ...SKY] as const;
export type PictureKind = (typeof PICTURES)[number];

type OwnKind = Exclude<PictureKind, SkyKind>;
const isSky = (kind: PictureKind): kind is SkyKind => (SKY as readonly string[]).includes(kind);

type Point = [number, number];
type Poly = Extract<DiagramPrim, { t: 'poly' }>;
export const INK = '#334155';
const BROWN = '#92400e', PINK = '#f9a8d4', ROSE = '#be185d';
export const poly = (pts: Point[], more: Partial<Poly> = {}): DiagramPrim => ({ t: 'poly', pts, w: 2.5, ...more });
export const oval = (cx: number, cy: number, rx: number, ry: number, fill: string, c: string, sw = 2): DiagramPrim => ({ t: 'ellipse', cx, cy, rx, ry, fill, c, sw });
/** A smooth line through these points. */
function through(pts: Point[], closed = false): Point[] {
  const n = pts.length, at = (i: number): Point => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]), out: Point[] = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < 8; k++) {
      const t = k / 8, f = (j: 0 | 1) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
      out.push([f(0), f(1)]);
    }
  }
  return closed ? out : [...out, pts[n - 1]];
}
export const shape = (pts: Point[], fill: string, c: string, w = 2): DiagramPrim => poly(through(pts, true), { closed: true, fill, c, w });
/** A tube: its wall, then its inside. */
export const tube = (pts: Point[], w: number, inside: string, wall: string, smooth = true): DiagramPrim[] => { const p = smooth ? through(pts) : pts; return [poly(p, { w: w + 4, c: wall }), poly(p, { w, c: inside })]; };
/** A part's name, what it does under it, and a thin line to it. */
const tag = (x: number, y: number, name: string, to: Point, side: 'left' | 'right', does = ''): DiagramPrim[] => [
  line(side === 'left' ? x - 5 : x + 5, y, to[0], to[1], { w: 1.3, c: GREY }), { t: 'dot', x: to[0], y: to[1], r: 2.6, c: SLATE },
  say(x, y, name, { size: 20, c: INK, align: side, bold: true }), ...(does ? [say(x, y + 22, does, { size: 16.5, c: SLATE, align: side })] : []),
];
const under = (y: number, text: string, c = SLATE): DiagramPrim => say(0, y, text, { size: 19, c });
const way = (pts: Point[], c: string, w = 5): DiagramPrim[] => [...(pts.length > 2 ? [poly(pts.slice(0, -1), { c, w })] : []), line(...pts[pts.length - 2], ...pts[pts.length - 1], { c, w, arrow: 'end' })];

function digestive(el: boolean): DiagramPrim[] {
  const d: DiagramPrim[] = [], skin = '#fdf2e9', edge = '#d6a77a';
  d.push(poly(through([[-22, -178], [-26, -150], [-70, -134], [-118, -112], [-128, -40], [-112, 40], [-116, 120], [-124, 200], [-60, 246], [0, 250], [60, 246], [124, 200], [116, 120], [112, 40], [128, -40], [118, -112], [70, -134], [26, -150], [22, -178]]), { closed: true, fill: skin, c: edge, w: 2 }), oval(0, -224, 47, 58, skin, edge));
  // Liver behind the stomach, the pancreas behind both.
  d.push(shape([[6, 34], [40, 24], [82, 16], [88, 28], [46, 40], [10, 46]], '#fde68a', '#ca8a04'));
  d.push(...tube([[-22, 178], [-66, 176], [-80, 150], [-80, 90], [-76, 64], [-40, 60], [40, 60], [76, 64], [82, 90], [80, 150], [60, 176], [26, 182], [6, 196], [2, 232]].slice(1) as Point[], 20, '#fdba74', '#c2410c'));
  d.push(line(-69, 172, -58, 206, { w: 7, c: '#c2410c' }));
  d.push(...tube([[4, 40], [-26, 48], [-30, 82], [10, 86], [48, 88], [50, 106], [6, 106], [-46, 108], [-48, 126], [0, 126], [46, 128], [46, 146], [2, 146], [-40, 148], [-58, 160]], 11, PINK, ROSE));
  d.push(...tube([[0, -196], [0, -120], [2, -60], [14, -34]], 9, PINK, ROSE));
  d.push(shape([[4, -36], [22, -40], [34, -58], [62, -62], [80, -38], [76, -2], [48, 24], [14, 34], [2, 40], [-2, 28], [16, 14], [34, -4], [26, -24]], '#fb7185', '#9f1239', 2.5));
  d.push(shape([[-98, -22], [-84, -56], [-46, -68], [-6, -60], [24, -46], [6, -34], [-26, -12], [-62, 14], [-94, 14]], '#b45309', '#78350f'), oval(-36, 12, 8, 14, '#4ade80', GREEN));
  d.push(oval(0, -200, 17, 7, '#9f1239', '#881337'));
  d.push(...tag(186, -226, el ? 'Στόμα' : 'Mouth', [12, -200], 'left', el ? 'μάσηση, αμυλάση στο σάλιο' : 'chewing, amylase in saliva'));
  d.push(...tag(186, -142, el ? 'Οισοφάγος' : 'Oesophagus', [2, -128], 'left', el ? 'σπρώχνει την τροφή προς τα κάτω' : 'pushes the food down'));
  d.push(...tag(186, -58, el ? 'Στομάχι' : 'Stomach', [68, -34], 'left', el ? 'πεψίνη και οξύ: πρωτεΐνες' : 'pepsin and acid: proteins'));
  d.push(...tag(186, 22, el ? 'Πάγκρεας' : 'Pancreas', [74, 24], 'left', el ? 'υγρό με πολλά ένζυμα' : 'juice with many enzymes'));
  d.push(...tag(186, 106, el ? 'Λεπτό έντερο' : 'Small intestine', [48, 97], 'left', el ? 'τέλος της πέψης, απορρόφηση' : 'digestion ends, absorption'));
  d.push(...tag(186, 206, el ? 'Πρωκτός' : 'Anus', [2, 232], 'left', el ? 'αποβολή των άχρηστων' : 'waste leaves the body'));
  d.push(...tag(-186, -58, el ? 'Συκώτι (ήπαρ)' : 'Liver', [-70, -34], 'right', el ? 'φτιάχνει τη χολή' : 'makes bile'));
  d.push(...tag(-186, 22, el ? 'Χοληδόχος κύστη' : 'Gall bladder', [-38, 14], 'right', el ? 'αποθηκεύει τη χολή' : 'stores bile'));
  d.push(...tag(-186, 106, el ? 'Παχύ έντερο' : 'Large intestine', [-82, 112], 'right', el ? 'απορρόφηση νερού και αλάτων' : 'absorbs water and salts'));
  d.push(...tag(-186, 206, el ? 'Σκωληκοειδής απόφυση' : 'Appendix', [-59, 204], 'right'));
  d.push(under(288, el ? 'Στόμα → οισοφάγος → στομάχι → λεπτό έντερο → παχύ έντερο → πρωκτός' : 'Mouth → oesophagus → stomach → small intestine → large intestine → anus', GREEN));
  return d;
}

function circulation(el: boolean): DiagramPrim[] {
  const d: DiagramPrim[] = [], blueFill = '#bfdbfe', redFill = '#fecaca';
  const box = (y: number, a: string, b: string, fill: string, c: string): DiagramPrim[] => [{ t: 'rect', x: -144, y: y - 34, w: 288, h: 68, r: 16, fill, c, sw: 2.5 }, say(0, y - 11, a, { size: 19, c: INK, bold: true }), say(0, y + 14, b, { size: 16, c: SLATE })];
  d.push(...box(-226, el ? 'Πνεύμονες' : 'Lungs', el ? 'το αίμα παίρνει O₂, αφήνει CO₂' : 'blood takes O₂, gives CO₂', '#fce7f3', ROSE), ...box(206, el ? 'Όργανα και ιστοί' : 'Organs and tissues', el ? 'το αίμα αφήνει O₂, παίρνει CO₂' : 'blood gives O₂, takes CO₂', '#fef3c7', '#b45309'));
  d.push(shape([[0, -86], [-70, -104], [-146, -82], [-160, -14], [-132, 60], [-60, 112], [0, 134], [60, 112], [132, 60], [160, -14], [146, -82], [70, -104]], '#fff1f2', '#9f1239', 3));
  const room = (x: number, y: number, w: number, h: number, name: string, fill: string, c: string): DiagramPrim[] => [{ t: 'rect', x, y, w, h, r: 14, fill, c, sw: 2.5 }, ...name.split('\n').map((l, i) => say(x + w / 2, y + h / 2 - 10 + i * 20, l, { size: 16, c: INK, bold: true }))];
  d.push(...room(-140, -78, 92, 62, el ? 'δεξιός\nκόλπος' : 'right\natrium', blueFill, BLUE), ...room(-132, 6, 122, 74, el ? 'δεξιά\nκοιλία' : 'right\nventricle', blueFill, BLUE));
  d.push(...room(48, -78, 92, 62, el ? 'αριστερός\nκόλπος' : 'left\natrium', redFill, RED), ...room(10, 6, 122, 74, el ? 'αριστερή\nκοιλία' : 'left\nventricle', redFill, RED));
  d.push(...way([[-94, -18], [-94, 6]], BLUE, 4), ...way([[94, -18], [94, 6]], RED, 4));
  d.push(...way([[-28, 6], [-28, -188]], BLUE), ...way([[94, -190], [94, -80]], RED));
  d.push(...way([[132, 42], [206, 42], [206, 206], [148, 206]], RED), ...way([[-146, 206], [-206, 206], [-206, -48], [-142, -48]], BLUE));
  d.push(say(-40, -140, el ? 'πνευμονική αρτηρία' : 'pulmonary artery', { size: 18, c: BLUE, align: 'right' }), say(106, -140, el ? 'πνευμονικές φλέβες' : 'pulmonary veins', { size: 18, c: RED, align: 'left' }));
  d.push(say(218, 118, el ? 'αορτή' : 'aorta', { size: 18, c: RED, align: 'left' }), say(-218, 118, el ? 'κοίλες φλέβες' : 'venae cavae', { size: 18, c: BLUE, align: 'right' }));
  d.push(under(272, el ? 'Μικρή κυκλοφορία: δεξιά κοιλία → πνεύμονες → αριστερός κόλπος' : 'Pulmonary circulation: right ventricle → lungs → left atrium'), under(297, el ? 'Μεγάλη κυκλοφορία: αριστερή κοιλία → σώμα → δεξιός κόλπος' : 'Systemic circulation: left ventricle → body → right atrium'));
  d.push(under(322, el ? 'Κόκκινο: αίμα πλούσιο σε O₂. Μπλε: φτωχό σε O₂' : 'Red: blood rich in O₂. Blue: poor in O₂', GREEN));
  return d;
}

function respiratory(el: boolean): DiagramPrim[] {
  const d: DiagramPrim[] = [], air = '#bae6fd', wall = '#0369a1';
  const lung = (s: 1 | -1): Point[] => ([[34, -92], [66, -116], [104, -78], [128, -4], [136, 78], [112, 104], [66, 84], [36, 72], [s > 0 ? 46 : 32, 24], [32, -24]] as Point[]).map(([x, y]) => [s * x, y]);
  d.push(shape(lung(-1), '#fbcfe8', ROSE, 2.5), shape(lung(1), '#fbcfe8', ROSE, 2.5));
  // Three lobes on the right of the body, two on the left.
  d.push(poly(through([[-32, -30], [-76, -20], [-122, -30]]), { c: ROSE, w: 1.6 }), poly(through([[-33, 34], [-80, 28], [-130, 46]]), { c: ROSE, w: 1.6 }), poly(through([[40, 10], [84, -8], [120, -40]]), { c: ROSE, w: 1.6 }));
  for (const s of [-1, 1]) {
    d.push(...tube([[0, -86], [s * 26, -62], [s * 56, -44]], 9, air, wall));
    for (const [a, b] of [[[56, -44], [82, -66]], [[56, -44], [92, -8]], [[56, -44], [64, 30]], [[92, -8], [112, 26]], [[64, 30], [92, 62]], [[64, 30], [54, 56]]] as Array<[Point, Point]>) d.push(line(s * a[0], a[1], s * b[0], b[1], { w: 4, c: wall }));
  }
  d.push(...tube([[0, -214], [0, -86]], 15, air, wall, false));
  for (let y = -172; y < -92; y += 14) d.push(line(-8, y, 8, y, { w: 2, c: wall }));
  d.push({ t: 'rect', x: -15, y: -208, w: 30, h: 26, r: 6, fill: '#e0f2fe', c: wall, sw: 2.5 });
  d.push(shape([[-6, -218], [-34, -232], [-44, -262], [-26, -282], [10, -284], [22, -262], [16, -236], [8, -218]], '#e0f2fe', wall));
  d.push(poly(through([[-160, 146], [-90, 112], [0, 100], [90, 112], [160, 146]]), { c: '#b45309', w: 7 }));
  // One bunch of air sacs, much larger.
  const [cx, cy] = [292, 26];
  d.push(oval(cx, cy, 86, 86, '#fff7ed', ORANGE, 2.5), line(114, 26, cx - 84, 14, { c: ORANGE, w: 1.6, dash: true }), { t: 'dot', x: 112, y: 26, r: 5, c: ORANGE });
  d.push(...tube([[cx, cy - 80], [cx, cy - 34]], 10, air, wall, false));
  for (const [x, y] of [[-30, -22], [30, -22], [-42, 12], [42, 12], [-22, 40], [22, 40], [0, 8]] as Point[]) d.push(oval(cx + x, cy + y, 23, 23, '#fecdd3', RED, 2));
  d.push(say(cx, -80, el ? 'Κυψελίδες' : 'Alveoli', { size: 18, c: INK, bold: true }), ...way([[cx - 14, cy + 6], [cx - 56, cy + 58]], BLUE, 3), ...way([[cx + 56, cy + 58], [cx + 14, cy + 6]], RED, 3));
  d.push(say(cx - 56, cy + 106, el ? 'O₂ στο αίμα' : 'O₂ to blood', { size: 17, c: BLUE }), say(cx + 70, cy + 106, el ? 'CO₂ στον αέρα' : 'CO₂ to air', { size: 17, c: RED }));
  d.push(...tag(-120, -262, el ? 'Ρινική κοιλότητα' : 'Nasal cavity', [-34, -260], 'right', el ? 'ζεσταίνει και καθαρίζει τον αέρα' : 'warms and cleans the air'));
  d.push(...tag(-120, -196, el ? 'Λάρυγγας' : 'Larynx', [-12, -196], 'right', el ? 'εδώ είναι οι φωνητικές χορδές' : 'holds the vocal cords'));
  d.push(...tag(-120, -134, el ? 'Τραχεία' : 'Trachea', [-6, -134], 'right'));
  d.push(...tag(96, -168, el ? 'Βρόγχος' : 'Bronchus', [28, -62], 'left'));
  d.push(...tag(-178, -40, el ? 'Δεξιός πνεύμονας' : 'Right lung', [-104, -48], 'right', el ? 'τρεις λοβοί, ο αριστερός δύο' : 'three lobes, the left has two'));
  d.push(...tag(-178, 30, el ? 'Βρογχιόλια' : 'Bronchioles', [-88, 0], 'right'));
  d.push(...tag(-178, 112, el ? 'Διάφραγμα' : 'Diaphragm', [-130, 131], 'right', el ? 'κατεβαίνει στην εισπνοή' : 'moves down to breathe in'));
  d.push(under(184, el ? 'Εισπνοή: το διάφραγμα κατεβαίνει, ο θώρακας μεγαλώνει και ο αέρας μπαίνει' : 'Breathing in: the diaphragm goes down, the chest grows and air comes in', GREEN));
  return d;
}

function neuron(el: boolean): DiagramPrim[] {
  const d: DiagramPrim[] = [], body = '#fde68a', edge = '#b45309', arms: Array<Point[]> = [[[-250, -30], [-300, -74], [-352, -92]], [[-300, -74], [-318, -120]], [[-262, 0], [-326, -4], [-372, -22]], [[-326, -4], [-366, 26]], [[-250, 30], [-292, 74], [-344, 92]], [[-292, 74], [-300, 122]], [[-222, -44], [-218, -96], [-242, -134]], [[-218, -96], [-190, -128]], [[-222, 44], [-214, 92], [-236, 130]]];
  for (const a of arms) d.push(poly(through(a), { c: edge, w: 9 }));
  for (const a of arms) d.push(poly(through(a), { c: body, w: 5 }));
  d.push(line(-190, 0, 236, 0, { c: edge, w: 12 }), line(-190, 0, 236, 0, { c: body, w: 7 }));
  for (const [x, y] of [[300, -78], [326, -28], [326, 28], [300, 78]] as Point[]) d.push(poly(through([[234, 0], [262, y * 0.45], [x, y]]), { c: edge, w: 6 }), { t: 'dot', x, y, r: 10, c: edge });
  d.push(shape([[-276, 0], [-256, -36], [-220, -48], [-184, -26], [-164, 0], [-184, 26], [-220, 48], [-256, 36]], body, edge, 2.5), oval(-222, 0, 19, 19, '#c4b5fd', PURPLE), { t: 'dot', x: -222, y: 0, r: 5, c: PURPLE });
  for (let i = 0; i < 5; i++) d.push({ t: 'rect', x: -128 + i * 70, y: -17, w: 56, h: 34, r: 15, fill: '#bfdbfe', c: BLUE, sw: 2.5 });
  const word = (x: number, y: number, text: string, to: Point, more = ''): DiagramPrim[] => [line(x, y + (to[1] > y ? (more ? 34 : 14) : -14), to[0], to[1], { w: 1.3, c: GREY }), say(x, y, text, { size: 20, c: INK, bold: true }), ...(more ? [say(x, y + 22, more, { size: 16.5, c: SLATE })] : [])];
  d.push(...word(-330, -190, el ? 'Δενδρίτες' : 'Dendrites', [-312, -110], el ? 'δέχονται τα μηνύματα' : 'receive the messages'), ...word(-120, -190, el ? 'Κυτταρικό σώμα' : 'Cell body', [-200, -36]), ...word(-120, 150, el ? 'Πυρήνας' : 'Nucleus', [-214, 14]));
  d.push(...word(-30, -112, el ? 'Έλυτρο μυελίνης' : 'Myelin sheath', [-30, -17]), ...word(140, -72, el ? 'Κόμβος Ranvier' : 'Node of Ranvier', [145, -4]), ...word(222, 110, el ? 'Νευράξονας' : 'Axon', [222, 4]), ...word(270, -190, el ? 'Τελικά κομβία' : 'Axon terminals', [300, -90], el ? 'δίνουν το μήνυμα στο επόμενο κύτταρο' : 'pass the message to the next cell'));
  d.push(line(-100, 44, 170, 44, { c: RED, w: 4, arrow: 'end' }), say(35, 68, el ? 'νευρική ώση' : 'nerve impulse', { size: 19, c: RED }));
  d.push(under(198, el ? 'Η μυελίνη μονώνει: η ώση πηδά από κόμβο σε κόμβο και φτάνει πιο γρήγορα' : 'Myelin insulates: the impulse jumps from node to node and arrives sooner', GREEN));
  return d;
}

/** The parts the two cells share. */
const mitochondrion = (x: number, y: number, tilt = 1): DiagramPrim[] => [oval(x, y, 33, 17, '#fdba74', '#c2410c'), poly([-24, -16, -8, 0, 8, 16, 24].map((k, i): Point => [x + k, y + (i % 2 ? 9 : -9) * tilt]), { c: '#c2410c', w: 2 })];
const golgi = (x: number, y: number): DiagramPrim[] => [0, 1, 2, 3].map((i) => poly(through([[x - 34 + i * 4, y - 6 + i * 10], [x, y + 6 + i * 10], [x + 34 - i * 4, y - 6 + i * 10]]), { c: '#d97706', w: 5 }));
const reticulum = (pts: Point[], rough: boolean): DiagramPrim[] => [0, 1, 2].flatMap((i) => { const p = through(pts.map(([x, y]): Point => [x + i * 13, y])); return [poly(p, { c: '#0d9488', w: 4 }), ...(rough ? p.filter((_, k) => k % 5 === 2).map(([x, y]): DiagramPrim => ({ t: 'dot', x: x + 5, y, r: 2.6, c: '#7f1d1d' })) : [])]; });
const nucleus = (x: number, y: number): DiagramPrim[] => [oval(x, y, 62, 56, '#ddd6fe', PURPLE, 3), oval(x, y, 55, 49, '#ede9fe', PURPLE, 1.2), oval(x + 12, y - 8, 15, 14, '#7c3aed', PURPLE)];

function animalcell(el: boolean): DiagramPrim[] {
  const d: DiagramPrim[] = [oval(0, 0, 212, 168, '#fef9c3', '#ca8a04', 5)];
  d.push(...nucleus(-20, -8), ...reticulum([[56, -66], [66, -34], [54, 0], [66, 34], [54, 60]], true), ...mitochondrion(-118, -84), ...mitochondrion(126, 88, -1), ...mitochondrion(-104, 84, -1), ...golgi(8, 92));
  for (const [x, y] of [[136, -66], [-158, 4], [60, -124]] as Point[]) d.push(oval(x, y, 15, 15, '#f9a8d4', ROSE));
  for (const [x, y] of [[-60, -118], [-34, -128], [-150, -40], [150, 14], [138, 38], [-60, 124], [-150, 44], [96, -112]] as Point[]) d.push({ t: 'dot', x, y, r: 3.4, c: '#7f1d1d' });
  d.push({ t: 'rect', x: 134, y: -28, w: 36, h: 13, r: 4, fill: '#a7f3d0', c: GREEN, sw: 2 }, { t: 'rect', x: 146, y: -10, w: 13, h: 32, r: 4, fill: '#a7f3d0', c: GREEN, sw: 2 });
  d.push(...tag(-250, -130, el ? 'Μιτοχόνδριο' : 'Mitochondrion', [-138, -88], 'right', el ? 'δίνει ενέργεια (ATP)' : 'gives energy (ATP)'), ...tag(-250, -50, el ? 'Λυσόσωμα' : 'Lysosome', [-160, 0], 'right', el ? 'διασπά άχρηστα υλικά' : 'breaks down waste'), ...tag(-250, 36, el ? 'Ριβοσώματα' : 'Ribosomes', [-150, 44], 'right', el ? 'φτιάχνουν πρωτεΐνες' : 'make proteins'), ...tag(-250, 128, el ? 'Κυτταρική μεμβράνη' : 'Cell membrane', [-140, 126], 'right', el ? 'ελέγχει τι μπαίνει και τι βγαίνει' : 'controls what goes in and out'));
  d.push(...tag(250, -140, el ? 'Πυρήνας' : 'Nucleus', [14, -44], 'left', el ? 'έχει το DNA' : 'holds the DNA'), ...tag(250, -66, el ? 'Ενδοπλασματικό δίκτυο' : 'Endoplasmic reticulum', [84, -52], 'left', el ? 'μεταφέρει πρωτεΐνες και λιπίδια' : 'moves proteins and lipids'), ...tag(250, 8, el ? 'Κεντροσωμάτιο' : 'Centrioles', [160, 6], 'left', el ? 'βοηθά στη διαίρεση' : 'help in division'), ...tag(250, 78, el ? 'Κυτταρόπλασμα' : 'Cytoplasm', [172, 62], 'left'), ...tag(250, 140, el ? 'Σύμπλεγμα Golgi' : 'Golgi body', [38, 100], 'left', el ? 'συσκευάζει και στέλνει' : 'packs and sends'));
  return d;
}

function plantcell(el: boolean): DiagramPrim[] {
  const d: DiagramPrim[] = [{ t: 'rect', x: -216, y: -168, w: 432, h: 336, r: 26, fill: '#bbf7d0', c: '#15803d', sw: 4 }, { t: 'rect', x: -202, y: -154, w: 404, h: 308, r: 20, fill: '#f7fee7', c: '#ca8a04', sw: 3 }];
  d.push(shape([[-34, -108], [50, -118], [118, -84], [128, 0], [112, 78], [40, 104], [-34, 92], [-56, 20], [-52, -60]], '#bae6fd', '#0284c7', 3), say(38, -8, el ? 'χυμοτόπιο' : 'vacuole', { size: 17, c: '#0369a1' }));
  d.push(...nucleus(-126, -66));
  const leaf = (x: number, y: number): DiagramPrim[] => [oval(x, y, 32, 17, '#4ade80', '#15803d', 2.5), ...[-14, 0, 14].flatMap((k) => [-5, 0, 5].map((j) => line(x + k - 5, y + j, x + k + 5, y + j, { c: '#166534', w: 2.6 })))];
  d.push(...leaf(162, -112), ...leaf(160, 52), ...leaf(-6, 128), ...leaf(110, 126), ...mitochondrion(162, -30), ...mitochondrion(-98, 126, -1), ...golgi(-150, 72), ...reticulum([[-104, 6], [-92, 26], [-102, 48], [-90, 70], [-98, 90]], true));
  for (const [x, y] of [[-20, -134], [18, -136], [-180, 14], [-182, 36], [166, 12], [168, 92], [52, 134], [-66, -130]] as Point[]) d.push({ t: 'dot', x, y, r: 3.4, c: '#7f1d1d' });
  d.push(...tag(-254, -140, el ? 'Πυρήνας' : 'Nucleus', [-150, -92], 'right', el ? 'έχει το DNA' : 'holds the DNA'), ...tag(-254, -56, el ? 'Κυτταρικό τοίχωμα' : 'Cell wall', [-209, -40], 'right', el ? 'από κυτταρίνη, δίνει σχήμα' : 'of cellulose, gives shape'), ...tag(-254, 20, el ? 'Κυτταρική μεμβράνη' : 'Cell membrane', [-202, 24], 'right'), ...tag(-254, 82, el ? 'Σύμπλεγμα Golgi' : 'Golgi body', [-170, 84], 'right'), ...tag(-254, 140, el ? 'Μιτοχόνδριο' : 'Mitochondrion', [-122, 128], 'right', el ? 'δίνει ενέργεια (ATP)' : 'gives energy (ATP)'));
  d.push(...tag(254, -130, el ? 'Χλωροπλάστης' : 'Chloroplast', [182, -114], 'left', el ? 'εδώ γίνεται η φωτοσύνθεση' : 'photosynthesis happens here'), ...tag(254, -50, el ? 'Μεγάλο χυμοτόπιο' : 'Large vacuole', [112, -58], 'left', el ? 'νερό, άλατα, σάκχαρα' : 'water, salts, sugars'), ...tag(254, 30, el ? 'Ριβοσώματα' : 'Ribosomes', [168, 14], 'left', el ? 'φτιάχνουν πρωτεΐνες' : 'make proteins'), ...tag(254, 110, el ? 'Κυτταρόπλασμα' : 'Cytoplasm', [184, 108], 'left'));
  d.push(under(204, el ? 'Μόνο στο φυτικό κύτταρο: τοίχωμα, χλωροπλάστες, μεγάλο χυμοτόπιο' : 'Only in the plant cell: wall, chloroplasts, large vacuole', GREEN));
  return d;
}

function volcano(el: boolean): DiagramPrim[] {
  const d: DiagramPrim[] = [], lava = '#ef4444', hot = '#f97316', ash = '#cbd5e1';
  const cloud = (cx: number, cy: number, rx: number, ry: number): DiagramPrim => poly(Array.from({ length: 61 }, (_, i): Point => { const a = (i * Math.PI) / 30, k = 0.86 + 0.14 * Math.abs(Math.sin(a * 4)); return [cx + rx * k * Math.cos(a), cy + ry * k * Math.sin(a)]; }), { closed: true, fill: ash, c: '#64748b', w: 2.5 });
  d.push(cloud(20, -232, 128, 46), poly([[-22, -200], [-14, -122], [14, -122], [40, -200]], { closed: true, fill: ash, c: ash, w: 1 }));
  d.push(poly([[-380, 110], [380, 110], [380, 270], [-380, 270]], { closed: true, fill: '#d6c3a5', c: BROWN, w: 2 }), poly([[-380, 170], [380, 170]], { c: '#a98b62', w: 2 }), poly([[-380, 222], [380, 222]], { c: '#a98b62', w: 2 }));
  d.push(poly([[-290, 110], [-34, -118], [-16, -104], [16, -104], [34, -118], [290, 110]], { closed: true, fill: '#a8a29e', c: '#57534e', w: 3 }));
  for (const k of [0.78, 0.56, 0.34]) for (const s of [-1, 1]) d.push(line(s * (16 + 18 * k), -104 + 60 * (1 - k), s * (290 * k + 10), 110, { c: k === 0.56 ? '#57534e' : '#78716c', w: k === 0.56 ? 5 : 3 }));
  d.push(poly([[-13, -106], [13, -106], [20, 214], [-20, 214]], { closed: true, fill: hot, c: lava, w: 2 }), poly([[8, 60], [150, -14], [157, -4], [16, 78]], { closed: true, fill: hot, c: lava, w: 2 }));
  d.push(shape([[-140, 236], [-96, 206], [0, 198], [96, 206], [140, 236], [96, 262], [0, 268], [-96, 262]], hot, lava, 3), say(0, 236, el ? 'μάγμα' : 'magma', { size: 19, c: '#ffffff', bold: true }));
  d.push(poly(through([[-14, -108], [-34, -118], [-90, -68], [-134, -22], [-172, 8]]), { c: lava, w: 11 }), poly(through([[14, -108], [34, -118], [62, -92], [92, -62]]), { c: lava, w: 11 }), poly(through([[154, -10], [180, 14], [206, 40]]), { c: lava, w: 9 }));
  for (const [x, y] of [[-60, -164], [-84, -138], [72, -160], [96, -132], [58, -130], [-46, -136]] as Point[]) d.push({ t: 'dot', x, y, r: 5, c: '#44403c' });
  d.push(line(0, 170, 0, 40, { c: '#ffffff', w: 4, arrow: 'end' }));
  d.push(...tag(196, -232, el ? 'Στάχτη και αέρια' : 'Ash and gases', [110, -228], 'left'), ...tag(196, -160, el ? 'Πέτρες (βόμβες)' : 'Rocks (bombs)', [98, -134], 'left'), ...tag(196, -92, el ? 'Δευτερεύων κρατήρας' : 'Side crater', [156, -14], 'left'), ...tag(330, 60, el ? 'Στρώματα λάβας και στάχτης' : 'Layers of lava and ash', [196, 76], 'left'));
  d.push(...tag(-150, -170, el ? 'Κρατήρας' : 'Crater', [-20, -110], 'right'), ...tag(-216, -92, el ? 'Λάβα' : 'Lava', [-118, -40], 'right', el ? 'μάγμα που βγήκε στην επιφάνεια' : 'magma that reached the surface'), ...tag(-306, 40, el ? 'Κεντρικός πόρος' : 'Main vent', [-14, 40], 'right'), ...tag(420, 236, el ? 'Μαγματικός θάλαμος' : 'Magma chamber', [132, 236], 'left'));
  d.push(under(306, el ? 'Τα αέρια του μάγματος το σπρώχνουν προς τα πάνω: όταν βγει, λέγεται λάβα' : 'Its gases push the magma up: once it is out, it is called lava', GREEN));
  return d;
}

const drawOwn: Record<OwnKind, (el: boolean) => DiagramPrim[]> = { digestive, circulation, respiratory, neuron, animalcell, plantcell, volcano };
// Organs lie one over another: their colours are solid, or the one behind shows through.
export const drawPicture = (kind: PictureKind, el: boolean): DiagramPrim[] => isSky(kind) ? drawSky(kind, el) : drawOwn[kind](el).map((p) => ('fill' in p && p.fill ? { ...p, o: 1 } : p));

/** In words, for the AI that answers questions about the slide. */
export const describePicture = (kind: PictureKind): string => isSky(kind) ? describeSky(kind) : ({
  digestive: 'mouth, oesophagus, stomach, liver, gall bladder, pancreas, small intestine, large intestine, appendix, anus, each with what it does',
  circulation: 'heart with right atrium, right ventricle (blue), left atrium, left ventricle (red); pulmonary artery to the lungs, pulmonary veins back, aorta to the body, venae cavae back',
  respiratory: 'nasal cavity, larynx, trachea, bronchi, bronchioles, right lung with three lobes, left with two, diaphragm, enlarged alveoli with O₂ to blood and CO₂ to air',
  neuron: 'dendrites, cell body with nucleus, axon with myelin sheath and nodes of Ranvier, axon terminals; the impulse goes from the cell body to the terminals',
  animalcell: 'nucleus, endoplasmic reticulum, ribosomes, Golgi body, mitochondria, lysosomes, centrioles, cytoplasm, cell membrane',
  plantcell: 'cell wall, cell membrane, nucleus, large vacuole, chloroplasts, mitochondria, Golgi body, ribosomes, cytoplasm',
  volcano: 'magma chamber, main vent, side crater, crater, lava, ash and gases, bombs, layers of lava and ash',
})[kind];
