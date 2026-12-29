import type { DiagramParam, DiagramPrim } from './types';
import { BLUE, GREEN, GREY, ORANGE, PURPLE, SLATE, line, plain, say, type Lang } from './exactKit';

/** A box plot or a histogram of numbers that were said: the app sorts them, counts them and finds the quartiles. */
export interface StatsSpec {
  type: 'stats';
  title?: string;
  kind: 'box' | 'histogram';
  data: number[];
  /** Histogram: how wide each class is. */
  c?: number;
}
export const MOST_DATA = 60;
const BAR = '#257de0';
const tidy = (n: number) => Math.round(n * 1e6) / 1e6;

/** The round number that is not less than this one: 1, 2, 5, 10… (and 2.5 where the data are not whole). */
function roundUp(n: number, whole: boolean): number {
  if (whole && n <= 1) return 1;
  const ten = 10 ** Math.floor(Math.log10(n) + 1e-9);
  return tidy(([1, 2, ...(whole && ten < 10 ? [] : [2.5]), 5, 10].find((k) => k * ten >= n - 1e-9) ?? 10) * ten);
}
/** The round number closest to it, as a ratio: twelve marks from 8 to 19 get classes of 2, not of 5. */
function nearest(n: number, whole: boolean): number {
  const ten = 10 ** Math.floor(Math.log10(n) + 1e-9), all = [1, 2, ...(whole && ten < 10 ? [3, 4] : [2.5]), 5, 10].map((k) => tidy(k * ten)).filter((c) => !whole || c >= 1);
  return all.reduce((best, c) => (Math.abs(Math.log(c / n)) < Math.abs(Math.log(best / n)) ? c : best), all[0] ?? 1);
}
const spread = (data: number[]) => { const lo = Math.min(...data), hi = Math.max(...data), whole = data.every(Number.isInteger); return { lo, hi, R: hi - lo, whole }; };
/** The narrowest and the widest class that still tell something, and the one to begin with: about 1 + 3.32 log ν classes. */
export function classWidths(data: number[]): { least: number; most: number; or: number; step: number } {
  const { R, whole } = spread(data);
  if (!R) return { least: 1, most: 1, or: 1, step: 1 };
  const least = roundUp(R / 15, whole), most = Math.max(least, roundUp(R, whole)), k = Math.max(3, Math.ceil(1 + 3.32 * Math.log10(data.length)));
  return { least, most, or: Math.min(most, Math.max(least, nearest(R / k, whole))), step: whole ? 1 : least };
}
/** Classes [from, to), the last one closed. */
export function classesOf(s: StatsSpec): Array<{ from: number; to: number; n: number }> {
  const { lo, hi } = spread(s.data), c = s.c ?? classWidths(s.data).or, start = tidy(Math.floor(lo / c + 1e-9) * c), k = Math.max(1, Math.ceil((hi - start) / c - 1e-9));
  return Array.from({ length: k }, (_, i) => {
    const from = tidy(start + i * c), to = tidy(start + (i + 1) * c);
    return { from, to, n: s.data.filter((x) => x >= from - 1e-9 && (i === k - 1 ? x <= to + 1e-9 : x < to - 1e-9)).length };
  });
}
/** Median, and the quartiles as the medians of the two halves; with an odd count the middle value belongs to neither. */
export function fiveNumbers(data: number[]): { min: number; q1: number; median: number; q3: number; max: number; mean: number } {
  const v = [...data].sort((a, b) => a - b), n = v.length, mid = (xs: number[]) => tidy((xs[Math.ceil(xs.length / 2) - 1] + xs[Math.floor(xs.length / 2)]) / 2);
  const half = Math.floor(n / 2), low = half ? v.slice(0, half) : v, high = half ? v.slice(n - half) : v;
  return { min: v[0], q1: mid(low), median: mid(v), q3: mid(high), max: v[n - 1], mean: v.reduce((a, b) => a + b, 0) / n };
}

export function sanitizeStats(o: Record<string, unknown>, title?: string): StatsSpec | null {
  if (o.kind !== 'box' && o.kind !== 'histogram') return null;
  const data = (Array.isArray(o.data) ? o.data : []).filter((x): x is number => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= 1e7).slice(0, MOST_DATA);
  if (data.length < 3) return null;
  const s: StatsSpec = { type: 'stats', ...(title ? { title } : {}), kind: o.kind, data };
  if (o.kind === 'histogram') { const w = classWidths(data); s.c = typeof o.c === 'number' && o.c > 0 ? Math.min(w.most, Math.max(w.least, tidy(o.c))) : w.or; }
  return s;
}
export const statsTitle = (s: StatsSpec, lang: Lang) => (s.kind === 'box' ? (lang === 'el' ? 'Θηκόγραμμα' : 'Box plot') : lang === 'el' ? 'Ιστόγραμμα συχνοτήτων' : 'Histogram');
export function statsParams(s: StatsSpec): DiagramParam[] {
  if (s.kind === 'box') return [];
  const w = classWidths(s.data);
  return w.least === w.most ? [] : [{ name: 'c', label: 'c', value: s.c!, min: w.least, max: w.most, step: w.step }];
}
export const statsParamNamed = (s: StatsSpec, said: string): 'c' | null =>
  s.kind === 'histogram' && /^(?:(?:το|the) )?(?:πλατοσ(?: (?:τησ |των |κλασησ|κλασεων)+)?|(?:class |bin )?width|c)$/.test(said.replace(/ς/g, 'σ')) ? 'c' : null;
export const setStatsParam = (s: StatsSpec, name: string, value: number): StatsSpec | null => (name === 'c' && s.kind === 'histogram' ? sanitizeStats({ ...s, c: value }, s.title) : null);
export function describeStats(s: StatsSpec): string {
  const r = (v: number) => String(Math.round(v * 100) / 100), f = fiveNumbers(s.data), all = `${s.data.length} values: ${s.data.slice(0, 20).map(r).join(', ')}${s.data.length > 20 ? '…' : ''}`;
  const five = `min ${r(f.min)}, Q1 ${r(f.q1)}, median ${r(f.median)}, Q3 ${r(f.q3)}, max ${r(f.max)}, mean ${r(f.mean)}`;
  return s.kind === 'box' ? `${five}; ${all}` : `classes ${classesOf(s).map((k) => `${r(k.from)}–${r(k.to)}: ${k.n}`).join(', ')}; ${five}; ${all}`;
}

const W = 560;
export function layoutStats(s: StatsSpec, lang: Lang): DiagramPrim[] {
  return s.kind === 'box' ? box(s, lang) : histogram(s, lang);
}

function histogram(s: StatsSpec, lang: Lang): DiagramPrim[] {
  const d: DiagramPrim[] = [], el = lang === 'el', of = classesOf(s), H = 270, bw = Math.min(110, W / of.length), top = Math.max(...of.map((k) => k.n)), right = of.length * bw;
  const step = roundUp(top / 6, true), high = Math.ceil(top / step) * step, Y = (n: number) => -(n / high) * H;
  for (let n = step; n <= high; n += step) d.push(line(-26, Y(n), right + 14, Y(n), { w: 1, c: '#e2e8f0' }));
  for (let n = 0; n <= high; n += step) d.push(say(-36, Y(n), String(n), { size: 16, c: SLATE, align: 'right' }));
  of.forEach((k, i) => {
    if (!k.n) return;
    d.push({ t: 'rect', x: i * bw + 1, y: Y(k.n), w: bw - 2, h: -Y(k.n), fill: BAR, c: BAR, sw: 0.5, o: 1 });
    d.push(say(i * bw + bw / 2, Y(k.n) - 14, String(k.n), { size: 17 }));
  });
  d.push(line(-26, 0, right + 36, 0, { w: 2.5, c: SLATE, arrow: 'end' }), line(-26, 0, -26, -H - 34, { w: 2.5, c: SLATE, arrow: 'end' }));
  const edges = [...of.map((k) => k.from), of[of.length - 1].to], wide = Math.max(...edges.map((e) => plain(e, lang).length)) * 9 + 8, each = Math.max(1, Math.ceil(wide / bw));
  edges.forEach((e, i) => { d.push(line(i * bw, 0, i * bw, 6, { w: 1.6, c: SLATE })); if (i % each === 0) d.push(say(i * bw, 20, `$${plain(e, lang)}$`, { size: 16 })); });
  d.push(say(-26, -H - 50, el ? 'Συχνότητα $\\nu_i$' : 'Frequency', { size: 17, c: SLATE }), say(right / 2, 48, el ? 'Τιμές' : 'Values', { size: 17, c: SLATE }));
  const f = fiveNumbers(s.data), n = el ? '\\nu' : 'n';
  d.push(say(right / 2, 82, `${el ? 'Πλάτος κλάσης' : 'Class width'} $c = ${plain(s.c!, lang)}$,  $${n} = ${s.data.length}$,  $\\bar{x} ${Math.abs(f.mean * 100 - Math.round(f.mean * 100)) < 1e-6 ? '=' : '\\approx'} ${plain(f.mean, lang)}$`, { size: 18, c: SLATE }));
  d.push(say(right / 2, 110, el ? 'Κάθε κλάση έχει το αριστερό της άκρο, η τελευταία και τα δύο' : 'Each class holds its left end, the last one both', { size: 15, c: SLATE }));
  return d;
}

function box(s: StatsSpec, lang: Lang): DiagramPrim[] {
  const d: DiagramPrim[] = [], el = lang === 'el', f = fiveNumbers(s.data), R = f.max - f.min || 1, whole = s.data.every(Number.isInteger), step = roundUp(R / 8, whole);
  const from = tidy(Math.floor(f.min / step + 1e-9) * step), to = tidy(Math.max(from + step, Math.ceil(f.max / step - 1e-9) * step)), X = (v: number) => ((v - from) / (to - from)) * W;
  const h = 46;
  // The axis, and every value as a dot over it.
  d.push(line(-22, 150, W + 30, 150, { w: 2.2, c: SLATE, arrow: 'end' }));
  const ticks = Math.round((to - from) / step);
  for (let i = 0; i <= ticks; i++) { const v = tidy(from + i * step); d.push(line(X(v), 145, X(v), 155, { w: 1.8, c: SLATE }), say(X(v), 172, `$${plain(v, lang)}$`, { size: 16 })); }
  const seen = new Map<number, number>(), pile = Math.max(...s.data.map((x) => s.data.filter((y) => y === x).length)), up = Math.min(11, 60 / pile);
  for (const v of s.data) { const k = seen.get(v) ?? 0; seen.set(v, k + 1); d.push({ t: 'dot', x: X(v), y: 138 - k * up, r: 4.2, c: GREY }); }
  // Whiskers, box, median.
  d.push(line(X(f.min), 0, X(f.q1), 0, { w: 2.5, c: BLUE }), line(X(f.q3), 0, X(f.max), 0, { w: 2.5, c: BLUE }), line(X(f.min), -20, X(f.min), 20, { w: 2.5, c: BLUE }), line(X(f.max), -20, X(f.max), 20, { w: 2.5, c: BLUE }));
  d.push({ t: 'rect', x: X(f.q1), y: -h, w: Math.max(1, X(f.q3) - X(f.q1)), h: 2 * h, fill: '#dbeafe', c: BLUE, sw: 2.5, o: 1 }, line(X(f.median), -h, X(f.median), h, { w: 4, c: ORANGE }));
  // The five names over it, each pair a row higher than the last and written outwards: no line to the box goes through a name.
  const names: Array<[number, string, string, number, 'left' | 'right' | undefined]> = [[f.min, 'x_{min}', BLUE, 0, 'right'], [f.q1, 'Q_1', PURPLE, 1, 'right'], [f.median, el ? '\\delta' : 'M', ORANGE, 2, undefined], [f.q3, 'Q_3', PURPLE, 1, 'left'], [f.max, 'x_{max}', BLUE, 0, 'left']];
  for (const [v, name, c, row, align] of names) {
    const y = -h - 24 - row * 28;
    d.push(line(X(v), y + 13, X(v), (row ? -h : -20) - 3, { w: 1, c: GREY, dash: true }), say(X(v), y, `$${name} = ${plain(v, lang)}$`, { size: 18, c, ...(align ? { align } : {}) }));
  }
  d.push(say(W / 2, 208, `${el ? 'Εύρος' : 'Range'} $R = ${plain(f.max - f.min, lang)}$,  ${el ? 'ενδοτεταρτημοριακό εύρος' : 'interquartile range'} $Q_3 - Q_1 = ${plain(f.q3 - f.q1, lang)}$`, { size: 18, c: SLATE }));
  d.push(say(W / 2, 236, el ? 'Μέσα στο κουτί είναι περίπου οι μισές τιμές, οι μεσαίες' : 'The box holds about half of the values, the middle ones', { size: 16, c: GREEN }));
  return d;
}
