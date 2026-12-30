import type { DiagramPrim } from './types';
import { BLUE, GREEN, GREY, ORANGE, RED, SLATE, line, say, type Lang } from './exactKit';
import { INK, oval, poly, shape, tube } from './pictures';

/** Who eats whom on land, from the plant to the top hunter, and how much of the energy is left at each step. */
export const FOOD = ['foodchain', 'energypyramid'] as const;
export type FoodKind = (typeof FOOD)[number];
export const LINKS: Array<{ el: string; en: string; role: [string, string]; roles: [string, string] }> = [
  { el: 'γρασίδι', en: 'grass', role: ['παραγωγός', 'producer'], roles: ['Παραγωγοί', 'Producers'] },
  { el: 'ακρίδα', en: 'grasshopper', role: ['καταναλωτής\n1ης τάξης', 'primary\nconsumer'], roles: ['Καταναλωτές 1ης τάξης', 'Primary consumers'] },
  { el: 'βάτραχος', en: 'frog', role: ['καταναλωτής\n2ης τάξης', 'secondary\nconsumer'], roles: ['Καταναλωτές 2ης τάξης', 'Secondary consumers'] },
  { el: 'φίδι', en: 'snake', role: ['καταναλωτής\n3ης τάξης', 'tertiary\nconsumer'], roles: ['Καταναλωτές 3ης τάξης', 'Tertiary consumers'] },
  { el: 'αετός', en: 'eagle', role: ['καταναλωτής\n4ης τάξης', 'quaternary\nconsumer'], roles: ['Καταναλωτές 4ης τάξης', 'Quaternary consumers'] },
];
/** About a tenth goes on to the next level. */
export const energyAt = (first: number, level: number): number => first / 10 ** level;
const amount = (n: number, lang: Lang) => { const [whole, part] = String(Math.round(n * 1000) / 1000).split('.'); return `${whole.replace(/\B(?=(\d{3})+$)/g, lang === 'el' ? '.' : ',')}${part ? `${lang === 'el' ? ',' : '.'}${part}` : ''} kJ`; };

type Point = [number, number];
/** Each one in a square of about 120, its middle at (x, y). */
const icons: Array<(x: number, y: number) => DiagramPrim[]> = [
  (x, y) => [
    ...([[-40, -62, -30], [-24, -18, -48], [-6, 8, -56], [10, 26, -44], [26, 58, -28], [2, -34, -12], [14, 42, -4]] as const).map(([foot, tip, top], i) => poly([[x + foot - 7, y + 48], [x + (foot + tip) / 2 - 4, y + (48 + top) / 2 - 8], [x + tip, y + top], [x + (foot + tip) / 2 + 5, y + (48 + top) / 2 - 4], [x + foot + 7, y + 48]], { closed: true, fill: i % 2 ? '#4ade80' : '#22c55e', c: '#15803d', w: 1.8 })),
    line(x - 58, y + 49, x + 58, y + 49, { w: 5, c: '#92400e' }),
  ],
  (x, y) => [
    line(x + 42, y - 14, x + 64, y - 46, { w: 2, c: '#3f6212' }), line(x + 36, y - 16, x + 46, y - 52, { w: 2, c: '#3f6212' }),
    line(x + 22, y + 14, x + 34, y + 42, { w: 3.5, c: '#3f6212' }), line(x + 2, y + 16, x + 4, y + 42, { w: 3.5, c: '#3f6212' }),
    shape([[x + 34, y - 10], [x + 6, y - 16], [x - 34, y - 8], [x - 62, y + 10], [x - 30, y + 18], [x + 8, y + 18], [x + 32, y + 12]], '#a3e635', '#3f6212'),
    shape([[x + 14, y - 14], [x - 28, y - 16], [x - 66, y + 2], [x - 28, y + 2]], '#d9f99d', '#4d7c0f', 1.8),
    oval(x + 42, y - 4, 15, 18, '#84cc16', '#3f6212'), { t: 'dot', x: x + 47, y: y - 9, r: 3.5, c: '#1c1917' },
    poly([[x - 6, y + 10], [x - 34, y - 38], [x - 54, y + 42], [x - 40, y + 43]], { w: 5.5, c: '#4d7c0f' }),
  ],
  (x, y) => [
    oval(x - 42, y + 28, 22, 16, '#22c55e', '#166534'), oval(x + 42, y + 28, 22, 16, '#22c55e', '#166534'),
    oval(x, y + 14, 42, 32, '#4ade80', '#166534'), oval(x, y + 22, 27, 21, '#dcfce7', '#86efac', 1),
    oval(x, y - 14, 44, 25, '#4ade80', '#166534'), oval(x - 24, y - 38, 14, 14, '#4ade80', '#166534'), oval(x + 24, y - 38, 14, 14, '#4ade80', '#166534'),
    oval(x - 24, y - 39, 8, 8, '#ffffff', '#166534', 1.2), oval(x + 24, y - 39, 8, 8, '#ffffff', '#166534', 1.2), { t: 'dot', x: x - 24, y: y - 39, r: 4, c: '#1c1917' }, { t: 'dot', x: x + 24, y: y - 39, r: 4, c: '#1c1917' },
    poly([[x - 28, y - 10], [x - 14, y - 3], [x, y - 1], [x + 14, y - 3], [x + 28, y - 10]], { w: 2.5, c: '#166534' }),
    line(x - 24, y + 47, x - 44, y + 47, { w: 5, c: '#166534' }), line(x + 24, y + 47, x + 44, y + 47, { w: 5, c: '#166534' }),
  ],
  (x, y) => [
    ...tube([[x - 60, y + 44], [x - 34, y + 46], [x - 4, y + 38], [x + 22, y + 30], [x + 26, y + 10], [x - 2, y + 2], [x - 30, y - 6], [x - 34, y - 28], [x - 8, y - 40], [x + 22, y - 38]] as Point[], 13, '#fbbf24', '#92400e'),
    line(x + 46, y - 38, x + 62, y - 36, { w: 2.2, c: RED }), line(x + 62, y - 36, x + 69, y - 42, { w: 2, c: RED }), line(x + 62, y - 36, x + 69, y - 31, { w: 2, c: RED }),
    oval(x + 31, y - 39, 18, 12.5, '#fbbf24', '#92400e'), { t: 'dot', x: x + 36, y: y - 43, r: 3.2, c: '#1c1917' },
  ],
  (x, y) => [
    shape([[x - 8, y - 14], [x - 34, y - 40], [x - 70, y - 48], [x - 66, y - 24], [x - 56, y - 4], [x - 40, y + 10], [x - 12, y + 18]], '#92400e', '#451a03'),
    shape([[x + 8, y - 14], [x + 34, y - 40], [x + 70, y - 48], [x + 66, y - 24], [x + 56, y - 4], [x + 40, y + 10], [x + 12, y + 18]], '#92400e', '#451a03'),
    poly([[x - 9, y + 26], [x - 21, y + 54], [x, y + 48], [x + 21, y + 54], [x + 9, y + 26]], { closed: true, fill: '#ffffff', c: '#451a03', w: 2 }),
    oval(x, y + 6, 18, 28, '#78350f', '#451a03'), oval(x, y - 28, 14, 15, '#ffffff', '#451a03'),
    { t: 'dot', x: x - 5.5, y: y - 31, r: 2.6, c: '#1c1917' }, { t: 'dot', x: x + 5.5, y: y - 31, r: 2.6, c: '#1c1917' },
    poly([[x - 5, y - 26], [x + 5, y - 26], [x, y - 14]], { closed: true, fill: '#facc15', c: '#a16207', w: 1.5 }),
  ],
];

function chain(n: number, el: boolean): DiagramPrim[] {
  const d: DiagramPrim[] = [], step = 196, sx = -178, i = el ? 0 : 1;
  for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4; d.push(line(sx + 41 * Math.cos(a), 41 * Math.sin(a), sx + 56 * Math.cos(a), 56 * Math.sin(a), { w: 4, c: '#f59e0b' })); }
  d.push(oval(sx, 0, 33, 33, '#fde047', '#f59e0b', 3), say(sx, 76, el ? 'Ήλιος' : 'Sun', { size: 21, c: INK, bold: true }), say(sx, 101, el ? 'ενέργεια' : 'energy', { size: 17, c: SLATE }));
  for (let k = 0; k < n; k++) {
    const x = k * step, name = el ? LINKS[k].el : LINKS[k].en;
    d.push(...icons[k](x, 0), line(x - step + (k ? 76 : 80), 0, x - 76, 0, { w: 4.5, c: k ? GREEN : ORANGE, arrow: 'end' }));
    d.push(say(x, 76, name[0].toUpperCase() + name.slice(1), { size: 21, c: INK, bold: true }), ...LINKS[k].role[i].split('\n').map((l, j) => say(x, 101 + j * 21, l, { size: 17, c: SLATE })));
  }
  const mid = (sx + (n - 1) * step) / 2;
  d.push(say(mid, 166, el ? 'Κάθε βέλος δείχνει πού πηγαίνει η ενέργεια: από την τροφή σε αυτόν που την τρώει' : 'Each arrow shows where the energy goes: from the food to the one that eats it', { size: 18, c: GREEN }));
  d.push(say(mid, 194, el ? 'Βακτήρια και μύκητες (αποικοδομητές) διασπούν ό,τι νεκρό μένει από όλους' : 'Bacteria and fungi (decomposers) break down what is left of them all', { size: 18, c: SLATE }));
  return d;
}

function pyramid(n: number, first: number, el: boolean, lang: Lang): DiagramPrim[] {
  const d: DiagramPrim[] = [], H = 78, wide = (k: number) => 560 - (k * 400) / Math.max(1, n), i = el ? 0 : 1;
  const fill = ['#bbf7d0', '#d9f99d', '#fef08a', '#fed7aa', '#fecaca'], edge = [GREEN, '#65a30d', '#ca8a04', ORANGE, RED];
  for (let k = 0; k < n; k++) {
    const y = -k * H, a = wide(k) / 2, b = a - 26, middle = y - H / 2;
    d.push(poly([[-a, y], [a, y], [b, y - H + 5], [-b, y - H + 5]], { closed: true, fill: fill[k], c: edge[k], w: 2.5 }));
    const words = LINKS[k].roles[i], fits = words.length * 10 < 2 * b - 10;
    const lines = fits ? [words] : [words.replace(/ (?=\S+ \S+$)| (?=consumers$)/, '\n').split('\n')].flat();
    lines.forEach((l, j) => d.push(say(0, middle - (lines.length * 20) / 2 + j * 20, l, { size: 18, c: INK, bold: true })));
    d.push(say(0, middle + (lines.length * 20) / 2, el ? LINKS[k].el : LINKS[k].en, { size: 17, c: SLATE }));
    d.push(line(a - 8, middle, 312, middle, { w: 1.3, c: GREY }), say(320, middle, amount(energyAt(first, k), lang), { size: 21, c: edge[k], align: 'left', bold: true }));
    if (k) d.push(line(-318, y + H / 2 - 12, -318, y - H / 2 + 12, { w: 4, c: BLUE, arrow: 'end' }), say(-332, y, '10%', { size: 20, c: BLUE, align: 'right', bold: true }));
  }
  d.push(say(0, 30, el ? 'Σε κάθε επίπεδο περνάει περίπου το 10% της ενέργειας του προηγούμενου' : 'About 10% of the energy of each level goes on to the next', { size: 18, c: BLUE }));
  d.push(say(0, 58, el ? 'Το υπόλοιπο 90%: κυτταρική αναπνοή, θερμότητα, ό,τι δεν τρώγεται ή αποβάλλεται' : 'The other 90%: respiration, heat, what is not eaten or is passed out', { size: 18, c: SLATE }));
  d.push(say(0, 84, el ? 'Τα πλάτη δεν είναι σε κλίμακα' : 'The widths are not to scale', { size: 16, c: SLATE }));
  return d;
}

export const drawFood = (s: { kind: string; a?: number; b?: number }, el: boolean, lang: Lang): DiagramPrim[] => (s.kind === 'foodchain' ? chain(s.a!, el) : pyramid(s.a!, s.b!, el, lang)).map((p) => ('fill' in p && p.fill ? { ...p, o: 1 } : p));
export const describeFood = (s: { kind: string; a?: number; b?: number }): string =>
  s.kind === 'foodchain' ? `sun, ${LINKS.slice(0, s.a).map((l) => `${l.en} (${l.role[1].replace('\n', ' ')})`).join(' → ')}; arrows show the flow of energy; decomposers are bacteria and fungi`
    : `${LINKS.slice(0, s.a).map((l, k) => `${l.roles[1]} (${l.en}) ${amount(energyAt(s.b!, k), 'en')}`).join(', ')}; about 10% goes on to the next level, 90% is lost (respiration, heat, waste)`;
