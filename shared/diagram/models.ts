import type { DiagramParam, DiagramPrim } from './types';
import { CYCLES, describeCycle, drawCycle, type CycleKind } from './cycles';
import { FOOD, describeFood, drawFood } from './food';
import { describeSlope, drawSlope } from './slope';
import { PICTURES, describePicture, drawPicture, type PictureKind } from './pictures';
import { BLUE, GREEN, GREY, ORANGE, PURPLE, RED, SLATE, equals, line, plain, rad, say, type Lang } from './exactKit';

/** Pictures of the school book that numbers stand behind: the eye, a prism with white light, a standing wave, supply and demand, a capacitor, the double helix, a body on an inclined plane, a food chain and its pyramid of energy, the cycles of water, carbon and nitrogen. */
export const MODELS = ['eye', 'prism', 'standing', 'market', 'capacitor', 'dna', 'slope', ...FOOD, ...CYCLES, ...PICTURES] as const;
export type ModelKind = (typeof MODELS)[number];
type Key = 'a' | 'b' | 'c';
export interface ModelSpec {
  type: 'model';
  title?: string;
  kind: ModelKind;
  /** What each one is depends on the picture: see KNOBS. */
  a?: number;
  b?: number;
  c?: number;
}
interface Knob { key: Key; label: string; or: number; least: number; most: number; step: number; unit?: string; called: RegExp }
/** From this distance on the light arrives parallel, as far as an eye can tell. */
export const FAR = 600;
export const KNOBS: Record<ModelKind, { el: string; en: string; of: Knob[] }> = {
  eye: { el: 'Το ανθρώπινο μάτι', en: 'The human eye', of: [
    { key: 'a', label: 'd', or: FAR, least: 10, most: FAR, step: 5, unit: 'cm', called: /^(?:αποσταση|αντικειμενο|distance|object|d)$/ },
    { key: 'b', label: 'L', or: 17, least: 15.5, most: 19, step: 0.1, unit: 'mm', called: /^(?:μηκοσ(?: του (?:ματιου|βολβου))?|ματι|βολβοσ|length(?: of the eye)?|eyeball|l)$/ },
  ] },
  prism: { el: 'Ανάλυση του λευκού φωτός', en: 'White light through a prism', of: [{ key: 'a', label: 'θ', or: 60, least: 52, most: 80, step: 1, unit: '°', called: /^(?:γωνια(?: (?:προσπτωσησ))?|προσπτωση|angle(?: of incidence)?|θ)$/ }] },
  standing: { el: 'Στάσιμο κύμα σε χορδή', en: 'Standing wave on a string', of: [
    { key: 'a', label: 'n', or: 3, least: 1, most: 8, step: 1, called: /^(?:κοιλιεσ|κοιλια|αρμονικη|ατρακτοι|αριθμοσ(?: κοιλιων)?|loops|harmonic|antinodes|n|ν)$/ },
    { key: 'b', label: 'L', or: 1.2, least: 0.2, most: 10, step: 0.1, unit: 'm', called: /^(?:μηκοσ(?: (?:τησ )?χορδησ)?|χορδη|length|string|l)$/ },
    { key: 'c', label: 'ωt', or: 90, least: 0, most: 360, step: 5, unit: '°', called: /^(?:φαση|χρονοσ|στιγμη|phase|time|t|ωt)$/ },
  ] },
  market: { el: 'Ζήτηση και προσφορά', en: 'Supply and demand', of: [
    { key: 'a', label: 'D', or: 100, least: 60, most: 140, step: 5, called: /^(?:ζητηση|demand|d)$/ },
    { key: 'b', label: 'S', or: 20, least: -20, most: 60, step: 5, called: /^(?:προσφορα|supply|s)$/ },
  ] },
  capacitor: { el: 'Επίπεδος πυκνωτής', en: 'Parallel-plate capacitor', of: [
    { key: 'a', label: 'V', or: 20, least: 1, most: 100, step: 1, unit: 'V', called: /^(?:ταση|διαφορα δυναμικου|voltage|v)$/ },
    { key: 'b', label: 'ℓ', or: 4, least: 1, most: 10, step: 0.5, unit: 'mm', called: /^(?:αποσταση(?: (?:των )?(?:οπλισμων|πλακων))?|distance|gap|l|ℓ)$/ },
    { key: 'c', label: 'A', or: 100, least: 20, most: 200, step: 10, unit: 'cm²', called: /^(?:εμβαδον?(?: (?:των )?(?:οπλισμων|πλακων))?|επιφανεια|area|a|α)$/ },
  ] },
  dna: { el: 'Η διπλή έλικα του DNA', en: 'The DNA double helix', of: [{ key: 'a', label: 'bp', or: 12, least: 6, most: 20, step: 1, called: /^(?:ζευγη(?: (?:των )?βασεων)?|βασεισ|αριθμοσ(?: ζευγων)?|(?:base )?pairs|bases|bp)$/ }] },
  slope: { el: 'Σώμα σε κεκλιμένο επίπεδο', en: 'A body on an inclined plane', of: [
    { key: 'a', label: 'φ', or: 30, least: 5, most: 60, step: 1, unit: '°', called: /^(?:γωνια(?: κλισησ)?|κλιση|angle|slope|incline|φ|θ)$/ },
    { key: 'b', label: 'm', or: 2, least: 0.5, most: 20, step: 0.5, unit: 'kg', called: /^(?:μαζα(?: (?:του )?σωματοσ)?|mass|m)$/ },
    { key: 'c', label: 'μ', or: 0, least: 0, most: 1, step: 0.05, called: /^(?:(?:συντελεστησ )?τριβη(?:σ)?|συντελεστησ|(?:coefficient of )?friction|coefficient|mu|μ)$/ },
  ] },
  foodchain: { el: 'Τροφική αλυσίδα', en: 'Food chain', of: [{ key: 'a', label: 'n', or: 4, least: 3, most: 5, step: 1, called: /^(?:οργανισμοι|κρικοι|επιπεδα|αριθμοσ(?: οργανισμων)?|organisms|links|levels|n|ν)$/ }] },
  energypyramid: { el: 'Πυραμίδα ενέργειας', en: 'Pyramid of energy', of: [
    { key: 'a', label: 'n', or: 4, least: 3, most: 5, step: 1, called: /^(?:(?:τροφικα )?επιπεδα|αριθμοσ(?: επιπεδων)?|(?:trophic )?levels|n|ν)$/ },
    { key: 'b', label: 'E', or: 10000, least: 1000, most: 100000, step: 1000, unit: 'kJ', called: /^(?:ενεργεια(?: των παραγωγων)?|παραγωγοι|energy|producers|e|ε)$/ },
  ] },
  water: { el: 'Ο κύκλος του νερού', en: 'The water cycle', of: [] },
  carbon: { el: 'Ο κύκλος του άνθρακα', en: 'The carbon cycle', of: [] },
  nitrogen: { el: 'Ο κύκλος του αζώτου', en: 'The nitrogen cycle', of: [] },
  digestive: { el: 'Το πεπτικό σύστημα', en: 'The digestive system', of: [] },
  circulation: { el: 'Η καρδιά και η κυκλοφορία του αίματος', en: 'The heart and the circulation of the blood', of: [] },
  respiratory: { el: 'Το αναπνευστικό σύστημα', en: 'The respiratory system', of: [] },
  neuron: { el: 'Ο νευρώνας', en: 'The nerve cell', of: [] },
  animalcell: { el: 'Το ζωικό κύτταρο', en: 'The animal cell', of: [] },
  plantcell: { el: 'Το φυτικό κύτταρο', en: 'The plant cell', of: [] },
  volcano: { el: 'Πώς λειτουργεί ένα ηφαίστειο', en: 'How a volcano works', of: [] },
  solar: { el: 'Το ηλιακό σύστημα', en: 'The solar system', of: [] },
  seasons: { el: 'Οι εποχές του χρόνου', en: 'The seasons of the year', of: [] },
  moonphases: { el: 'Οι φάσεις της Σελήνης', en: 'The phases of the Moon', of: [] },
  suneclipse: { el: 'Έκλειψη Ηλίου', en: 'Eclipse of the Sun', of: [] },
  mooneclipse: { el: 'Έκλειψη Σελήνης', en: 'Eclipse of the Moon', of: [] },
  earthlayers: { el: 'Το εσωτερικό της Γης', en: 'Inside the Earth', of: [] },
};

const isCycle = (kind: ModelKind): kind is CycleKind => (CYCLES as readonly string[]).includes(kind);
const isPicture = (kind: ModelKind): kind is PictureKind => (PICTURES as readonly string[]).includes(kind);
export function sanitizeModel(o: Record<string, unknown>, title?: string): ModelSpec | null {
  if (!MODELS.includes(o.kind as ModelKind)) return null;
  const kind = o.kind as ModelKind, s: ModelSpec = { type: 'model', ...(title ? { title } : {}), kind };
  for (const k of KNOBS[kind].of) {
    const v = o[k.key], n = typeof v === 'number' && Number.isFinite(v) ? Math.min(k.most, Math.max(k.least, v)) : k.or;
    s[k.key] = (kind === 'standing' || kind === 'dna' || kind === 'foodchain' || kind === 'energypyramid') && k.key === 'a' ? Math.round(n) : n;
  }
  return s;
}
export const modelTitle = (s: ModelSpec, lang: Lang): string => {
  if (s.kind === 'eye') { if (s.b! > 17.05) return lang === 'el' ? 'Μάτι με μυωπία' : 'A short-sighted eye'; if (s.b! < 16.95) return lang === 'el' ? 'Μάτι με υπερμετρωπία' : 'A long-sighted eye'; }
  return KNOBS[s.kind][lang];
};
export const modelParams = (s: ModelSpec): DiagramParam[] => KNOBS[s.kind].of.map((k) => ({ name: k.key, label: k.label, value: s[k.key]!, min: k.least, max: k.most, step: k.step, ...(k.unit ? { unit: k.unit } : {}), least: k.least, most: k.most }));
export const modelParamNamed = (s: ModelSpec, said: string): Key | null => {
  const t = said.replace(/ς/g, 'σ').replace(/^(?:(?:η|ο|το|τη|την|τον|τισ|οι|the) )+/, '');
  return KNOBS[s.kind].of.find((k) => k.called.test(t))?.key ?? null;
};
export const setModelParam = (s: ModelSpec, name: string, value: number): ModelSpec | null => (KNOBS[s.kind].of.some((k) => k.key === name) ? sanitizeModel({ ...s, [name]: value }, s.title) : null);

// ---------------------------------------------------------------- what follows from the numbers

/** The eye as one lens before its retina: at rest it sees far away sharply when it is 17 mm long, and it can add 4 dioptres. */
export const REST = 1000 / 17, REACH = 4;
export function eyeSees(s: ModelSpec): { power: number; focus: number; meets: 'on' | 'front' | 'behind'; glasses: number } {
  const near = s.a! >= FAR ? 0 : 100 / s.a!, need = near + 1000 / s.b!, power = Math.min(REST + REACH, Math.max(REST, need));
  return { power, focus: 1000 / (power - near), meets: Math.abs(power - need) < 1e-6 ? 'on' : need < power ? 'front' : 'behind', glasses: 1000 / s.b! - REST };
}
/** Refractive index of dense flint glass (SF10) for seven colours. */
export const COLOURS: Array<[string, number]> = [['#dc2626', 1.7209], ['#f97316', 1.7244], ['#eab308', 1.7283], ['#16a34a', 1.7343], ['#0ea5e9', 1.7465], ['#4338ca', 1.7617], ['#7c3aed', 1.7762]];
/** Angles inside a prism of 60°, and how far the ray is turned in all. */
export function throughPrism(theta: number, n: number): { r1: number; r2: number; out: number; turned: number } | null {
  const deg = (x: number) => (Math.asin(x) * 180) / Math.PI, r1 = deg(Math.sin(rad(theta)) / n), r2 = 60 - r1, sin = n * Math.sin(rad(r2));
  return sin > 1 ? null : { r1, r2, out: deg(sin), turned: theta + deg(sin) - 60 };
}
/** Q_D = a − 2P and Q_S = c + 2P. */
export const balancePoint = (s: ModelSpec) => ({ P: (s.a! - s.b!) / 4, Q: (s.a! + s.b!) / 2 });
export const capacitorNumbers = (s: ModelSpec) => { const C = (8.854e-12 * s.c! * 1e-4) / (s.b! * 1e-3); return { E: s.a! / (s.b! * 1e-3), C, Q: C * s.a! }; };

export function describeModel(s: ModelSpec): string {
  if (isPicture(s.kind)) return `${KNOBS[s.kind].en}: ${describePicture(s.kind)}`;
  const r = (v: number) => String(Math.round(v * 100) / 100), head = `${KNOBS[s.kind].en}: ${KNOBS[s.kind].of.map((k) => `${k.label} = ${r(s[k.key]!)}${k.unit ? ` ${k.unit}` : ''}`).join(', ')}`;
  switch (s.kind) {
    case 'eye': { const e = eyeSees(s); return `${head}; ${r(e.power)} dioptres, image ${e.meets === 'on' ? 'on the retina' : e.meets === 'front' ? 'in front of the retina' : 'behind the retina'}`; }
    case 'prism': return `${head}; red turned by ${r(throughPrism(s.a!, COLOURS[0][1])!.turned)}°, violet by ${r(throughPrism(s.a!, COLOURS[6][1])?.turned ?? 0)}°`;
    case 'standing': return `${head}; wavelength ${r((2 * s.b!) / s.a!)} m, ${s.a! + 1} nodes`;
    case 'market': {
      const e = balancePoint(s), way = (d: number) => (d > 0 ? 'rose' : 'fell'), moved = [s.a !== 100 && `demand ${way(s.a! - 100)}`, s.b !== 20 && `supply ${way(s.b! - 20)}`].filter(Boolean).join(' and ');
      return `${KNOBS.market.en}: demand Q = ${r(s.a!)} - 2P, supply Q = ${r(s.b!)} + 2P; balance at price ${r(e.P)}, quantity ${r(e.Q)}${moved ? `. What happened: ${moved}, so the price went from 20 to ${r(e.P)} and the quantity from 60 to ${r(e.Q)}` : ''}`;
    }
    case 'dna': return `${s.a} base pairs, ${hydrogenBonds(s.a!)} hydrogen bonds, one turn every 10 pairs (3.4 nm); strands antiparallel, A with T, G with C`;
    case 'foodchain': case 'energypyramid': return `${KNOBS[s.kind].en}: ${describeFood(s)}`;
    case 'slope': return `${head}; ${describeSlope(s)}`;
    case 'water': case 'carbon': case 'nitrogen': return `${KNOBS[s.kind].en}: ${describeCycle(s.kind)}`;
    default: { const n = capacitorNumbers(s); return `${head}; E = ${r(n.E)} V/m, C = ${r(n.C * 1e12)} pF`; }
  }
}

// ---------------------------------------------------------------- the drawings

/** A name with a thin line to what it names. */
const names = (d: DiagramPrim[], x: number, y: number, text: string, to: [number, number], align: 'left' | 'right' | 'center' = 'center') => {
  const from: [number, number] = align === 'left' ? [x - 4, y] : align === 'right' ? [x + 4, y] : [x, y + (to[1] > y ? 12 : -12)];
  d.push(line(from[0], from[1], to[0], to[1], { w: 1.2, c: GREY }), say(x, y, text, { size: 16, c: SLATE, align }));
};

function eye(s: ModelSpec, el: boolean, lang: Lang): DiagramPrim[] {
  const d: DiagramPrim[] = [], K = 15, back = s.b! * K, front = -34, mid = (back + front) / 2, rx = (back - front) / 2, ry = 122;
  const e = eyeSees(s), focus = e.focus * K;
  const edge = (deg: number): [number, number] => [mid + rx * Math.cos(rad(deg)), -ry * Math.sin(rad(deg))];
  const arc = (a: number, b: number): Array<[number, number]> => Array.from({ length: 41 }, (_, i) => edge(a + ((b - a) * i) / 40));
  // The nerve leaves below the axis, under everything else.
  const [nx, ny] = edge(-24);
  d.push(line(nx - 6, ny - 2, nx + 62, ny + 30, { w: 17, c: '#fbbf24' }));
  d.push({ t: 'ellipse', cx: mid, cy: 0, rx, ry, fill: '#f8fafc', c: SLATE, sw: 3 });
  // The cornea bulges out in front.
  const [cx, cy] = edge(162), bulge = Array.from({ length: 21 }, (_, i): [number, number] => { const u = -1 + i / 10; return [cx - 27 * Math.sqrt(Math.max(0, 1 - u * u)), cy * -u]; });
  d.push({ t: 'poly', pts: bulge, w: 3, c: BLUE });
  d.push({ t: 'poly', pts: arc(-118, 118).map(([x, y]): [number, number] => [mid + (x - mid) * 0.965, y * 0.955]), w: 5, c: ORANGE });
  const iris = (sign: number) => d.push(line(-12, sign * 21, -20, sign * 66, { w: 8, c: '#92400e' }));
  iris(1); iris(-1);
  // Rounder when it looks at something near.
  const thick = 9 + 7 * ((e.power - REST) / REACH);
  d.push({ t: 'ellipse', cx: 0, cy: 0, rx: thick, ry: 37, fill: '#bae6fd', c: BLUE, sw: 2.5 });
  const far = s.a! >= FAR, src = -70 - 90 - 230 * (Math.log(s.a! / 10) / Math.log(FAR / 10)), H = 18;
  for (const y of [-H, H]) {
    const slope = -y / focus, end = Math.min(back - 6, 1e9);
    d.push(line(far ? -400 : src, far ? y : 0, 0, y, { w: 2.2, c: RED }));
    const m = far ? -260 : (src - 60) / 2, my = far ? y : (y * (m - src)) / -src;
    d.push(line(m - 1, my - (far ? 0 : y / -src), m, my, { w: 2.2, c: RED, arrow: 'end' }));
    d.push(line(0, y, end, y + slope * end, { w: 2.2, c: RED }));
    if (e.meets === 'behind') d.push(line(end, y + slope * end, focus, 0, { w: 1.6, c: RED, dash: true }));
  }
  if (!far) d.push({ t: 'dot', x: src, y: 0, r: 6, c: RED }, say(src, -22, el ? 'αντικείμενο' : 'object', { size: 15, c: RED }));
  d.push({ t: 'dot', x: focus, y: 0, r: 5, c: e.meets === 'on' ? GREEN : RED });
  names(d, -112, -92, el ? 'κερατοειδής' : 'cornea', [bulge[13][0], bulge[13][1]]);
  names(d, -72, -146, el ? 'ίριδα' : 'iris', [-19, -56]);
  names(d, 26, -160, el ? 'φακός' : 'lens', [2, -37]);
  names(d, -96, 104, el ? 'κόρη' : 'pupil', [-13, 14]);
  const [rx1, ry1] = edge(42);
  names(d, rx1 + 34, ry1 - 38, el ? 'αμφιβληστροειδής' : 'retina', [rx1 - 6, ry1 + 4], 'left');
  names(d, back + 34, e.meets === 'behind' ? -30 : -6, el ? 'ωχρά κηλίδα' : 'macula', [back - 4, -4], 'left');
  d.push(say(nx + 76, ny + 34, el ? 'οπτικό νεύρο' : 'optic nerve', { size: 16, c: SLATE, align: 'left' }));
  d.push(say(mid + 14, 76, el ? 'υαλώδες σώμα' : 'vitreous body', { size: 15, c: GREY }));
  const x = 0;
  let y = ry + 40;
  const tell = (text: string, c = SLATE) => { d.push(say(x, y, text, { size: 18, c })); y += 31; };
  tell(`${far ? (el ? 'Μακρινό αντικείμενο' : 'Distant object') : `$d ${equals(s.a!, lang)}\\,\\mathrm{cm}$`},  ${el ? 'ισχύς' : 'power'} $${equals(e.power, lang, 1).replace(/^= /, '')}\\,\\mathrm{D}$`);
  if (e.meets === 'on') tell(el ? 'Οι ακτίνες συναντιούνται πάνω στον αμφιβληστροειδή: βλέπει καθαρά' : 'The rays meet on the retina: it sees sharply', GREEN);
  else tell(e.meets === 'front' ? (el ? 'Συναντιούνται μπροστά από τον αμφιβληστροειδή: βλέπει θολά' : 'They meet in front of the retina: it sees a blur') : el ? 'Θα συναντιόνταν πίσω από τον αμφιβληστροειδή: βλέπει θολά' : 'They would meet behind the retina: it sees a blur', RED);
  if (Math.abs(e.glasses) > 0.15) tell(e.glasses < 0 ? (el ? `Μυωπία: διορθώνεται με αποκλίνοντα φακό, περίπου $${plain(Math.round(e.glasses * 10) / 10, lang)}\\,\\mathrm{D}$` : `Short sight: corrected with a diverging lens of about $${plain(Math.round(e.glasses * 10) / 10, lang)}\\,\\mathrm{D}$`) : el ? `Υπερμετρωπία: διορθώνεται με συγκλίνοντα φακό, περίπου $+${plain(Math.round(e.glasses * 10) / 10, lang)}\\,\\mathrm{D}$` : `Long sight: corrected with a converging lens of about $+${plain(Math.round(e.glasses * 10) / 10, lang)}\\,\\mathrm{D}$`);
  else tell(e.meets === 'behind' ? (el ? 'Πολύ κοντά: ο φακός δεν μπορεί να κυρτώσει άλλο' : 'Too near: the lens cannot get any rounder') : far ? (el ? 'Ο φακός είναι χαλαρός και πιο λεπτός' : 'The lens is relaxed and thinner') : el ? 'Για κοντινό αντικείμενο ο φακός κυρτώνει (προσαρμογή)' : 'For something near the lens gets rounder (accommodation)');
  return d;
}

function prism(s: ModelSpec, el: boolean, lang: Lang): DiagramPrim[] {
  const d: DiagramPrim[] = [], side = 270, h = (side * Math.sqrt(3)) / 2;
  // Apex up, y downwards; the middle of the triangle at 0.
  const A: [number, number] = [0, (-2 * h) / 3], B: [number, number] = [-side / 2, h / 3], C: [number, number] = [side / 2, h / 3];
  d.push({ t: 'poly', pts: [A, B, C], closed: true, fill: '#e0f2fe', w: 3, c: SLATE });
  const at = (p: [number, number], q: [number, number], u: number): [number, number] => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u];
  const go = (p: [number, number], deg: number, l: number): [number, number] => [p[0] + l * Math.cos(rad(deg)), p[1] - l * Math.sin(rad(deg))];
  const IN = at(A, B, 0.56), theta = s.a!, start = go(IN, theta - 30 + 180, 210);
  d.push(line(start[0], start[1], IN[0], IN[1], { w: 7, c: SLATE }), line(start[0], start[1], IN[0], IN[1], { w: 4, c: '#ffffff' }));
  const arrow = go(IN, theta - 30 + 180, 96), before = go(IN, theta - 30 + 180, 98);
  d.push(line(before[0], before[1], arrow[0], arrow[1], { w: 3.5, c: SLATE, arrow: 'end' }));
  const nOut = go(IN, 150, 84), nIn = go(IN, -30, 52);
  d.push(line(nOut[0], nOut[1], nIn[0], nIn[1], { w: 1.5, c: GREY, dash: true }));
  d.push({ t: 'arc', cx: IN[0], cy: IN[1], r: 46, a0: rad(210 - 0), a1: rad(210 + theta), c: RED, w: 2 });
  const mark = go(IN, 150 + theta / 2, 68);
  d[d.length - 1] = { t: 'arc', cx: IN[0], cy: IN[1], r: 46, a0: rad(-(150 + theta)), a1: rad(-150), c: RED, w: 2 };
  d.push(say(mark[0], mark[1], '$\\theta$', { size: 18, c: RED }));
  const ends: Array<[number, number]> = [];
  for (const [c, n] of COLOURS) {
    const r = throughPrism(theta, n);
    if (!r) continue;
    const dir = r.r1 - 30;
    // Where the ray meets the right face, x = side/2 · u, y = A.y + h · u.
    const [dx, dy] = [Math.cos(rad(dir)), -Math.sin(rad(dir))], u = ((IN[1] - A[1]) * dx - IN[0] * dy) / (h * dx - (side / 2) * dy), out = at(A, C, u), far = go(out, 30 - r.out, 300);
    d.push(line(IN[0], IN[1], out[0], out[1], { w: 1.8, c }), line(out[0], out[1], far[0], far[1], { w: 3.4, c }));
    ends.push(far);
  }
  const red = ends[0], violet = ends[ends.length - 1];
  d.push(say(start[0], start[1] + 24, el ? 'λευκό φως' : 'white light', { size: 18, c: SLATE }));
  d.push(say(red[0] + 12, red[1] - 8, el ? 'κόκκινο' : 'red', { size: 17, c: COLOURS[0][0], align: 'left' }), say(violet[0] + 8, violet[1] + 14, el ? 'ιώδες' : 'violet', { size: 17, c: COLOURS[6][0], align: 'left' }));
  const x = 20;
  let y = Math.max(violet[1], h / 3, start[1]) + 52;
  const tell = (text: string, c = SLATE) => { d.push(say(x, y, text, { size: 18, c })); y += 31; };
  const R = throughPrism(theta, COLOURS[0][1])!, V = throughPrism(theta, COLOURS[6][1]);
  tell(`$\\theta = ${plain(theta, lang)}^\\circ$,  ${el ? 'εκτροπή' : 'deviation'}: ${el ? 'κόκκινο' : 'red'} $${plain(Math.round(R.turned * 10) / 10, lang)}^\\circ$${V ? `, ${el ? 'ιώδες' : 'violet'} $${plain(Math.round(V.turned * 10) / 10, lang)}^\\circ$` : ''}`);
  tell(el ? 'Το ιώδες έχει μεγαλύτερο δείκτη διάθλασης και εκτρέπεται περισσότερο' : 'Violet has the larger refractive index and is turned the most');
  return d;
}

function standing(s: ModelSpec, el: boolean, lang: Lang): DiagramPrim[] {
  const d: DiagramPrim[] = [], n = s.a!, W = 600, A = 74, loop = W / n, now = Math.sin(rad(s.c!));
  const curve = (k: number): Array<[number, number]> => Array.from({ length: 40 * n + 1 }, (_, i) => { const x = (W * i) / (40 * n); return [x, -A * k * Math.sin((Math.PI * x) / loop)]; });
  for (const x of [0, W]) { d.push(line(x, -44, x, 44, { w: 4, c: SLATE })); for (let y = -40; y <= 36; y += 15) d.push(line(x, y + 8, x + (x ? 11 : -11), y, { w: 1.4, c: SLATE })); }
  d.push(line(0, 0, W, 0, { w: 1.2, c: GREY, dash: true }));
  for (const k of [1, -1]) d.push({ t: 'poly', pts: curve(k), w: 1.8, c: GREY, dash: true });
  d.push({ t: 'poly', pts: curve(now), w: 4, c: BLUE });
  for (let i = 0; i <= n; i++) d.push({ t: 'dot', x: i * loop, y: 0, r: 6, c: RED }, say(i * loop, 60 + (i % n ? 0 : 6), el ? 'Δ' : 'N', { size: 17, c: RED }));
  for (let i = 0; i < n; i++) d.push(say((i + 0.5) * loop, -A - 16, el ? 'Κ' : 'A', { size: 17, c: GREEN }));
  // The half wavelength is the distance from one node to the next.
  let y = A + 34;
  const across = (a: number, b: number, text: string, c: string) => d.push(line(a, y, b, y, { w: 1.6, c, arrow: 'both' }), say((a + b) / 2, y + 17, text, { size: 17, c }));
  across(0, loop, '$\\frac{\\lambda}{2}$', PURPLE);
  if (n > 1) { y += 46; across(0, W, `$L ${equals(s.b!, lang)}\\,\\mathrm{m}$`, SLATE); }
  y += 56;
  const tell = (text: string) => { d.push(say(W / 2, y, text, { size: 18, c: SLATE })); y += 32; };
  tell(`$L = ${n > 1 ? `${n}\\,` : ''}\\frac{\\lambda}{2}$,  $\\lambda = ${n > 1 ? `\\frac{2L}{${n}}` : '2L'} ${equals((2 * s.b!) / n, lang)}\\,\\mathrm{m}$`);
  tell(el ? `Δ: ${n + 1} δεσμοί, μένουν ακίνητοι  ·  Κ: ${n} ${n === 1 ? 'κοιλία' : 'κοιλίες'}, πλάτος $2A$` : `N: ${n + 1} nodes, always at rest  ·  A: ${n} antinode${n === 1 ? '' : 's'}, amplitude $2A$`);
  return d;
}

function market(s: ModelSpec, el: boolean, lang: Lang): DiagramPrim[] {
  const d: DiagramPrim[] = [], X = (q: number) => q * 3.1, Y = (p: number) => -p * 4.6, [Q0, P0] = [148, 74], e = balancePoint(s);
  d.push(line(0, 0, X(Q0), 0, { w: 2.5, c: SLATE, arrow: 'end' }), line(0, 0, 0, Y(P0), { w: 2.5, c: SLATE, arrow: 'end' }), say(X(Q0) + 6, 22, '$Q$', { size: 19 }), say(-20, Y(P0) + 4, '$P$', { size: 19 }));
  /** Q = k + m·P, inside the axes. */
  const run = (k: number, m: number): [number, number, number, number] => {
    const top = m > 0 ? Math.min(66, (Q0 - 8 - k) / m) : Math.min(70, -k / m), low = Math.max(0, m > 0 ? -k / m : 0);
    return [X(k + m * low), Y(low), X(k + m * top), Y(top)];
  };
  const moved: Array<[number, number, number]> = [[s.a!, 100, -2], [s.b!, 20, 2]];
  for (const [k, was, m] of moved) if (k !== was) { const [x1, y1, x2, y2] = run(was, m); d.push(line(x1, y1, x2, y2, { w: 1.8, c: GREY, dash: true })); }
  if (moved.some(([k, was]) => k !== was)) d.push({ t: 'dot', x: X(60), y: Y(20), r: 4.5, c: GREY });
  const D = run(s.a!, -2), S = run(s.b!, 2);
  d.push(line(...D, { w: 3.5, c: BLUE }), line(...S, { w: 3.5, c: ORANGE }));
  d.push(say(D[2] + (D[2] < 40 ? 24 : 0), D[3] - (D[2] < 40 ? 6 : 14), '$D$', { size: 20, c: BLUE }), say(S[2] + 16, S[3] - 4, '$S$', { size: 20, c: ORANGE }));
  d.push(line(0, Y(e.P), X(e.Q), Y(e.P), { w: 1.6, c: GREEN, dash: true }), line(X(e.Q), Y(e.P), X(e.Q), 0, { w: 1.6, c: GREEN, dash: true }), { t: 'dot', x: X(e.Q), y: Y(e.P), r: 6.5, c: GREEN });
  d.push(say(X(e.Q) + 24, Y(e.P), '$E$', { size: 19, c: GREEN }), say(-8, Y(e.P), `$${plain(e.P, lang)}$`, { size: 17, c: GREEN, align: 'right' }), say(X(e.Q), 18, `$${plain(e.Q, lang)}$`, { size: 17, c: GREEN }));
  const x = X(Q0) / 2;
  let y = 56;
  const tell = (text: string, c = SLATE) => { d.push(say(x, y, text, { size: 18, c })); y += 31; };
  tell(`$Q_D = ${plain(s.a!, lang)} - 2P$,  $Q_S = ${s.b! ? `${plain(s.b!, lang)} + ` : ''}2P$`);
  tell(`${el ? 'Ισορροπία' : 'Equilibrium'}: $P_E = ${plain(e.P, lang)}$,  $Q_E = ${plain(e.Q, lang)}$`, GREEN);
  const [dd, ds] = [Math.sign(s.a! - 100), Math.sign(s.b! - 20)];
  if (dd || ds) {
    const p = e.P - 20, q = e.Q - 60, way = (v: number, up: string, down: string, same: string) => (v > 1e-9 ? up : v < -1e-9 ? down : same);
    const what = [dd ? (el ? `η ζήτηση ${dd > 0 ? 'αυξάνεται' : 'μειώνεται'}` : `demand ${dd > 0 ? 'rises' : 'falls'}`) : '', ds ? (el ? `η προσφορά ${ds > 0 ? 'αυξάνεται' : 'μειώνεται'}` : `supply ${ds > 0 ? 'rises' : 'falls'}`) : ''].filter(Boolean).join(el ? ' και ' : ' and ');
    tell(el ? `Όταν ${what}: η τιμή ${way(p, 'ανεβαίνει', 'πέφτει', 'μένει ίδια')}, η ποσότητα ${way(q, 'αυξάνεται', 'μειώνεται', 'μένει ίδια')}` : `When ${what}: the price ${way(p, 'goes up', 'goes down', 'stays')}, the quantity ${way(q, 'rises', 'falls', 'stays')}`);
  }
  return d;
}

function capacitor(s: ModelSpec, el: boolean, lang: Lang): DiagramPrim[] {
  const d: DiagramPrim[] = [], N = capacitorNumbers(s), gap = 70 + s.b! * 19, H = 60 + Math.sqrt(s.c!) * 8.5, x = gap / 2;
  d.push({ t: 'rect', x: -x - 14, y: -H, w: 14, h: 2 * H, fill: '#fecaca', c: RED, sw: 2.5 }, { t: 'rect', x, y: -H, w: 14, h: 2 * H, fill: '#bfdbfe', c: BLUE, sw: 2.5 });
  const signs = Math.max(3, Math.min(9, Math.round(H / 22)));
  for (let i = 0; i < signs; i++) { const y = -H + ((2 * H - 26) * (i + 0.5)) / signs; d.push(say(-x - 28, y, '+', { size: 20, c: RED, bold: true }), say(x + 29, y, '−', { size: 20, c: BLUE, bold: true })); }
  // The stronger the field, the closer its lines.
  const many = Math.max(3, Math.min(13, Math.round((H / 20) * Math.min(1.7, 0.55 + N.E / 9000))));
  const middle = many % 2 ? (many - 1) / 2 : -1;
  for (let i = 0; i < many; i++) {
    const y = -H + (2 * H * (i + 0.5)) / many, m = x * 0.12;
    if (i === middle) continue;
    d.push(line(-x + 2, y, m, y, { w: 2.2, c: ORANGE, arrow: 'end' }), line(m, y, x - 2, y, { w: 2.2, c: ORANGE }));
  }
  d.push(say(0, middle < 0 ? -H - 18 : 0, '$\\vec{E}$', { size: 21, c: ORANGE }));
  // The wires to the source.
  for (const side of [-1, 1]) d.push({ t: 'poly', pts: [[side * (x + 14), H - 10], [side * (x + 74), H - 10], [side * (x + 74), H + 64], [side * 9, H + 64]], w: 2.5, c: SLATE });
  d.push(line(-9, H + 42, -9, H + 86, { w: 3, c: RED }), line(9, H + 52, 9, H + 76, { w: 5, c: BLUE }), say(0, H + 102, `$V = ${plain(s.a!, lang)}\\,\\mathrm{V}$`, { size: 18 }));
  d.push(line(-x, H + 16, x, H + 16, { w: 1.6, c: PURPLE, arrow: 'both' }), say(0, H + 31, `$\\ell = ${plain(s.b!, lang)}\\,\\mathrm{mm}$`, { size: 16, c: PURPLE }));
  let y = H + 142;
  const tell = (text: string) => { d.push(say(0, y, text, { size: 18, c: SLATE })); y += 36; };
  tell(`$E = \\frac{V}{\\ell} ${equals(N.E, lang, 0)}\\,\\mathrm{V/m}$${el ? ', ίδιο παντού ανάμεσα' : ', the same everywhere between'}`);
  tell(`$C = \\varepsilon_0\\frac{A}{\\ell} ${equals(N.C * 1e12, lang, 1)}\\,\\mathrm{pF}$,  $Q = C\\,V ${equals(N.Q * 1e12, lang, 0)}\\,\\mathrm{pC}$`);
  return d;
}

/** One strand, read 5′ to 3′; the other follows from it. */
const STRAND = 'ATGCCGTAACGGTCATTGCA', PAIR: Record<string, string> = { A: 'T', T: 'A', G: 'C', C: 'G' }, BASE: Record<string, string> = { A: '#15803d', T: '#b91c1c', G: '#b45309', C: '#1d4ed8' };
export const hydrogenBonds = (pairs: number): number => [...STRAND.slice(0, pairs)].reduce((n, x) => n + (x === 'A' || x === 'T' ? 2 : 3), 0);
function dna(s: ModelSpec, el: boolean, lang: Lang): DiagramPrim[] {
  const d: DiagramPrim[] = [], n = s.a!, P = 45, A = 104, from = -0.6, to = n - 0.4, turn = (i: number) => (i * Math.PI) / 5;
  const top = '#1e40af', low = '#7c3aed';
  /** The part of a strand between two half turns; `up` = 1 for the first one, −1 for the other. */
  const piece = (a: number, b: number, up: number): Array<[number, number]> => { const k = Math.max(2, Math.ceil((b - a) * 8)); return Array.from({ length: k + 1 }, (_, j): [number, number] => { const i = a + ((b - a) * j) / k; return [i * P, -up * A * Math.cos(turn(i))]; }); };
  const cuts = [from, ...Array.from({ length: 5 }, (_, j) => j * 5).filter((i) => i > from && i < to), to], front: DiagramPrim[] = [];
  for (let j = 0; j + 1 < cuts.length; j++) for (const [up, c] of [[1, top], [-1, low]] as const) {
    const pts = piece(cuts[j], cuts[j + 1], up), near = Math.sin(turn((cuts[j] + cuts[j + 1]) / 2)) * up > 0;
    if (!near) { d.push({ t: 'poly', pts, w: 7, c }); continue; }
    // A gap in the strand behind, only where the two cross.
    const cross = Math.floor(cuts[j] / 5 + 1e-9) * 5 + 2.5;
    if (cross > cuts[j] && cross < cuts[j + 1]) front.push({ t: 'poly', pts: piece(cross - 0.22, cross + 0.22, up), w: 15, c: '#ffffff' });
    front.push({ t: 'poly', pts, w: 7, c });
  }
  for (let i = 0; i < n; i++) {
    const x = i * P, y = -A * Math.cos(turn(i)), side = Math.sign(y), base = STRAND[i], other = PAIR[base], bonds = base === 'A' || base === 'T' ? [-3.5, 3.5] : [-5.5, 0, 5.5];
    for (const [b, end] of [[base, y], [other, -y]] as const) {
      const start = Math.sign(end) * 7;
      d.push(line(x, end, x, start, { w: 17, c: BASE[b] }), say(x, start + Math.sign(end) * 12, b, { size: 14, c: '#ffffff', bold: true }));
    }
    for (const dx of bonds) d.push(line(x + dx, -6 * side, x + dx, 6 * side, { w: 1.5, c: SLATE }));
  }
  d.push(...front);
  const ends = (i: number, up: number): [number, number] => [i * P, -up * A * Math.cos(turn(i))];
  for (const [i, up, text, c] of [[from, 1, '5′', top], [to, 1, '3′', top], [from, -1, '3′', low], [to, -1, '5′', low]] as const) { const [x, y] = ends(i, up); d.push(say(x + (i === from ? -20 : 20), y, text, { size: 19, c, bold: true })); }
  names(d, 2.5 * P, -A - 40, el ? 'σκελετός: δεοξυριβόζη και φωσφορικές ομάδες' : 'backbone: deoxyribose and phosphate groups', [0.4 * P, -A - 3]);
  names(d, 5.7 * P, A + 40, el ? 'δεσμοί υδρογόνου' : 'hydrogen bonds', [5 * P + 9, 4]);
  const mid = ((n - 1) * P) / 2;
  let y = A + 76;
  if (n > 10) { d.push(line(0, y, 10 * P, y, { w: 1.6, c: PURPLE, arrow: 'both' }), say(5 * P, y + 17, el ? 'μία στροφή: 10 ζεύγη, $3{,}4\\,\\mathrm{nm}$' : 'one turn: 10 pairs, $3.4\\,\\mathrm{nm}$', { size: 16, c: PURPLE })); y += 50; }
  const tell = (text: string, c = SLATE) => { d.push(say(mid, y, text, { size: 18, c })); y += 29; };
  tell(el ? `${n} ζεύγη βάσεων, μήκος $${equals(0.34 * n, lang).replace(/^(?:=|\\approx) ?/, '')}\\,\\mathrm{nm}$, ${hydrogenBonds(n)} δεσμοί υδρογόνου` : `${n} base pairs, length $${equals(0.34 * n, lang).replace(/^(?:=|\\approx) ?/, '')}\\,\\mathrm{nm}$, ${hydrogenBonds(n)} hydrogen bonds`);
  tell(el ? 'A με T: 2 δεσμοί υδρογόνου, G με C: 3' : 'A with T: 2 hydrogen bonds, G with C: 3', GREEN);
  tell(el ? 'Οι δύο αλυσίδες είναι συμπληρωματικές και αντιπαράλληλες' : 'The two strands are complementary and antiparallel');
  return d;
}

export function layoutModel(s: ModelSpec, lang: Lang): DiagramPrim[] {
  if (isCycle(s.kind)) return drawCycle(s.kind, lang === 'el');
  if (isPicture(s.kind)) return drawPicture(s.kind, lang === 'el');
  return { eye, prism, standing, market, capacitor, dna, slope: drawSlope, foodchain: drawFood, energypyramid: drawFood }[s.kind](s, lang === 'el', lang);
}
