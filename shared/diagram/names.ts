import { foldText } from '../addressee';
import { primBounds } from './bounds';
import type { DiagramLayout, DiagramPrim, DiagramSpec } from './types';

/**
 * The parts a drawing names, found in the drawing itself: the organs of the digestive system, the
 * forces on a body, the stages of the water cycle. The teacher can hide the names, so that each
 * becomes a numbered blank, ask the class, and show them one by one; or point at a part.
 */

type Label = Extract<DiagramPrim, { t: 'label' }>;
type Box = { x1: number; y1: number; x2: number; y2: number };

export interface DrawingPart {
  /** Its number, down the left side and then down the right. */
  n: number;
  /** Its name in plain letters: «Λεπτό έντερο», «B», «R_1». */
  name: string;
  /** Which prims are its name (and the line of explanation under it). */
  labels: number[];
  box: Box;
  /** Where on the drawing its thin line leads, when it has one. */
  at?: [number, number];
}

/** Kept on the drawing: the names that are hidden, and the part being pointed at. */
export interface NamesState {
  hidden: string[];
  lit?: string;
}

/** Its names are the forces, as in a drawing of forces. */
const isSlope = (spec: DiagramSpec) => spec.type === 'model' && spec.kind === 'slope';
/** Symbols are names in these; in the others only words are. */
const SYMBOLS = new Set<DiagramSpec['type']>(['forces', 'circuit']);
const WORDS = new Set<DiagramSpec['type']>(['model', 'scene']);
/** A curve or a set of numbers has nothing to name. */
const NOT_THESE = new Set(['standing', 'market', 'capacitor']);

export const plainName = (text: string): string =>
  text
    .replace(/\$/g, '')
    .replace(/\\(?:vec|hat|mathrm|text|overline)(?![a-zA-Z])/g, '')
    .replace(/\\(varphi|phi)(?![a-zA-Z])/g, 'φ')
    .replace(/\\(upsilon)(?![a-zA-Z])/g, 'υ')
    .replace(/\\(alpha|theta|mu)(?![a-zA-Z])/g, (_, n: string) => ({ alpha: 'α', theta: 'θ', mu: 'μ' })[n]!)
    .replace(/\\([a-zA-Z]+) ?/g, '$1')
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Words of three letters or more, folded, without the small ones. */
const wordsOf = (text: string) => (foldText(text).match(/\p{L}+/gu) ?? []).filter((w) => w.length > 2 && !/^(?:και|την|τον|στο|στη|στην|στον|των|τησ|του|the|and|από|απο|για|with|from)$/.test(w));

/** The same word in another case or number: «πυρήνα» and «πυρήνας», "lung" and "lungs". */
function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  let k = 0;
  while (k < a.length && k < b.length && a[k] === b[k]) k++;
  return k >= Math.max(3, Math.min(a.length, b.length) - 2) && Math.max(a.length, b.length) - k <= 3;
}

const union = (a: Box, b: Box): Box => ({ x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1), x2: Math.max(a.x2, b.x2), y2: Math.max(a.y2, b.y2) });

export function partsOf(spec: DiagramSpec, layout: DiagramLayout): DrawingPart[] {
  const symbols = SYMBOLS.has(spec.type) || isSlope(spec);
  if (!symbols && !WORDS.has(spec.type)) return [];
  if (spec.type === 'model' && NOT_THESE.has(spec.kind)) return [];
  const prims = layout.prims;
  const all = prims.flatMap((p, i) => (p.t === 'label' ? [{ p, i }] : []));
  const top = Math.min(...all.map(({ p }) => p.y));
  const labels = all.filter(({ p }) => !(p.size >= 24 && p.y === top));
  // Lines written one under the other belong together: a name of two lines, or a name and what the part does.
  const groups: Array<Array<{ p: Label; i: number }>> = [];
  for (const l of labels) {
    const g = groups.find((o) => {
      const last = o[o.length - 1].p, gap = l.p.y - last.y;
      return (last.align ?? 'center') === (l.p.align ?? 'center') && Math.abs(last.x - l.p.x) < 1 && gap > 0 && gap <= Math.max(last.size, l.p.size) * 1.5;
    });
    if (g) g.push(l);
    else groups.push([l]);
  }
  const middle = layout.width / 2;
  const found = groups.flatMap((g): Array<Omit<DrawingPart, 'n'>> => {
    const first = g[0].p;
    const lines = g.filter(({ p }, k) => k === 0 || (p.size === first.size && Boolean(p.bold) === Boolean(first.bold) && (p.c ?? '') === (first.c ?? ''))).map(({ p }) => p.text);
    const name = plainName(lines.join(' '));
    if (symbols ? !name || /^[xy+−-]$/.test(name) || /[=≈]/.test(name) || (name === 'm' && isSlope(spec)) || name.length > 30 : lines.some((t) => /[$=→]/.test(t)) || name.length > 34 || !/\p{L}{3}/u.test(name)) return [];
    const box = g.map(({ p }) => primBounds(p)).reduce(union);
    const near = (x: number, y: number) => x > box.x1 - 14 && x < box.x2 + 14 && y > box.y1 - 14 && y < box.y2 + 14;
    const lead = prims.find((p) => p.t === 'line' && !p.arrow && (p.w ?? 2) < 2 && near(p.x1, p.y1) && !near(p.x2, p.y2)) as Extract<DiagramPrim, { t: 'line' }> | undefined;
    return [{ name, labels: g.map(({ i }) => i), box, ...(lead ? { at: [lead.x2, lead.y2] as [number, number] } : {}) }];
  });
  // The same name twice (two arrows «T») is one question for each; «χυμοτόπιο» beside «Μεγάλο χυμοτόπιο» is no question of its own.
  const seen = new Map<string, number>();
  return found
    .filter((p) => p.at || !found.some((o) => { const mine = wordsOf(p.name), other = wordsOf(o.name); return o !== p && o.at && mine.length > 0 && mine.length < other.length && mine.every((w) => other.includes(w)); }))
    .sort((a, b) => {
      const left = (o: Box) => (o.x1 + o.x2) / 2 < middle;
      return left(a.box) === left(b.box) ? a.box.y1 - b.box.y1 || a.box.x1 - b.box.x1 : left(a.box) ? -1 : 1;
    })
    .map((p, k) => {
      const times = (seen.get(p.name) ?? 0) + 1;
      seen.set(p.name, times);
      return { ...p, name: times > 1 ? `${p.name} (${times})` : p.name, n: k + 1 };
    });
}

/** The part these words mean: its number, or its name in any case. Null when none or two fit equally well. */
export function findPart(parts: DrawingPart[], said: string): DrawingPart | null {
  const t = foldText(said).replace(/[.,!;?«»"“”·]+/g, ' ').replace(/\s+/g, ' ').trim();
  const no = /^(?:(?:το|τον|την|τη|ο|η|the|νουμερο|αριθμοσ?|αριθμο|number|no|#) ?)*(\d{1,2})$/.exec(t);
  if (no) return parts.find((p) => p.n === Number(no[1])) ?? null;
  const exact = parts.filter((p) => foldText(p.name) === t.replace(/^(?:το|τον|την|τη|ο|η|τα|οι|τουσ|τισ|the|an?) /, ''));
  if (exact.length === 1) return exact[0];
  const words = wordsOf(t);
  if (!words.length || words.length > 5) return null;
  const fits = parts
    .map((p) => ({ p, names: wordsOf(p.name) }))
    .filter(({ names }) => names.length > 0 && words.every((w) => names.some((n) => sameWord(w, n))))
    .map(({ p, names }) => ({ p, extra: names.length - words.length, exact: words.filter((w) => names.includes(w)).length }))
    .sort((a, b) => a.extra - b.extra || b.exact - a.exact);
  if (!fits.length || (fits[1] && fits[1].extra === fits[0].extra && fits[1].exact === fits[0].exact)) return null;
  return fits[0].p;
}

const CHIP = '#4f46e5', PAPER = '#eef2ff', GLOW = '#facc15';
/** Where the number of a hidden name goes: at the end of its line. */
export function chipOf(part: DrawingPart, layout: DiagramLayout): { x: number; y: number; r: number } {
  const first = layout.prims[part.labels[0]] as Label;
  const r = Math.max(13, first.size * 0.78), b = primBounds(first);
  const x = first.align === 'left' ? b.x1 + r : first.align === 'right' ? b.x2 - r : first.x;
  return { x, y: first.align === 'left' || first.align === 'right' || part.labels.length < 2 ? (b.y1 + b.y2) / 2 : (part.box.y1 + part.box.y2) / 2, r };
}

/** The drawing as the class sees it: hidden names as numbers, the part pointed at with a ring round it. */
export function shownPrims(el: { spec: DiagramSpec; layout: DiagramLayout; names?: NamesState }): DiagramPrim[] {
  const { layout, names } = el;
  if (!names || (!names.hidden.length && !names.lit)) return layout.prims;
  const parts = partsOf(el.spec, layout), hidden = parts.filter((p) => names.hidden.includes(p.name)), lit = parts.find((p) => p.name === names.lit);
  if (!hidden.length && !lit) return layout.prims;
  const gone = new Set(hidden.flatMap((p) => p.labels)), kept = new Set(parts.flatMap((p) => p.labels));
  const secret = hidden.flatMap((p) => wordsOf(p.name)), titles = Math.min(...layout.prims.flatMap((p) => (p.t === 'label' ? [p.y] : [])));
  // A sentence under the drawing, or a name written a second time, would give the answer away.
  layout.prims.forEach((p, i) => {
    // The lines of numbers under the plane have the colour of each force.
    if (hidden.length && isSlope(el.spec) && p.t === 'label' && /=/.test(p.text) && !/^\$\\varphi = /.test(p.text)) gone.add(i);
    if (p.t === 'label' && !kept.has(i) && !(p.size >= 24 && p.y === titles) && wordsOf(p.text).some((w) => secret.some((s) => sameWord(w, s)))) gone.add(i);
  });
  const out: DiagramPrim[] = [];
  if (lit) {
    const b = lit.box;
    if (!gone.has(lit.labels[0])) out.push({ t: 'rect', x: b.x1 - 7, y: b.y1 - 4, w: b.x2 - b.x1 + 14, h: b.y2 - b.y1 + 8, r: 8, fill: '#fef08a', c: GLOW, sw: 2, o: 1 });
  }
  const covered = layout.prims.filter((_, i) => !gone.has(i));
  out.push(...(lit && !gone.has(lit.labels[0]) ? [...covered.filter((p) => p.t !== 'label'), ...out.splice(0), ...covered.filter((p) => p.t === 'label')] : covered));
  for (const p of hidden) {
    const c = chipOf(p, layout);
    out.push({ t: 'ellipse', cx: c.x, cy: c.y, rx: c.r, ry: c.r, fill: PAPER, c: CHIP, sw: 2, o: 1 }, { t: 'label', x: c.x, y: c.y, text: String(p.n), size: c.r * 1.2, align: 'center', base: 'middle', c: CHIP, bold: true });
  }
  if (lit?.at) out.push({ t: 'ellipse', cx: lit.at[0], cy: lit.at[1], rx: 19, ry: 19, c: '#dc2626', sw: 4 }, { t: 'ellipse', cx: lit.at[0], cy: lit.at[1], rx: 25, ry: 25, c: GLOW, sw: 3 });
  return out;
}

export const NAME_ACTS = ['hide', 'reveal', 'next', 'all', 'point', 'check'] as const;
export type NamesAct = (typeof NAME_ACTS)[number];
type Named = { spec: DiagramSpec; layout: DiagramLayout; names?: NamesState };
export type NamesResult =
  | { ok: true; names: NamesState | undefined; part?: DrawingPart; left: number }
  | { ok: false; why: 'no_names' | 'which' | 'nothing_hidden' | 'wrong' | 'same'; part?: DrawingPart };

/** What one act does to the names of a drawing. The teacher's buttons, the numbers on the board and Lumina all come here. */
export function changeNames(el: Named, act: NamesAct, said = '', answer = ''): NamesResult {
  const parts = partsOf(el.spec, el.layout);
  if (!parts.length) return { ok: false, why: 'no_names' };
  const known = new Set(parts.map((p) => p.name)), hidden = (el.names?.hidden ?? []).filter((n) => known.has(n));
  const keep = (next: string[], more: { lit?: string; part?: DrawingPart } = {}): NamesResult => ({
    ok: true, names: next.length || more.lit ? { hidden: next, ...(more.lit ? { lit: more.lit } : {}) } : undefined, left: next.length, ...(more.part ? { part: more.part } : {}),
  });
  if (act === 'hide' && !said.trim()) return hidden.length === parts.length ? { ok: false, why: 'same' } : keep(parts.map((p) => p.name));
  if (act === 'all') return hidden.length || el.names?.lit ? keep([]) : { ok: false, why: 'nothing_hidden' };
  if (act === 'next') {
    const part = parts.find((p) => hidden.includes(p.name));
    return part ? keep(hidden.filter((n) => n !== part.name), { part, lit: part.name }) : { ok: false, why: 'nothing_hidden' };
  }
  const part = findPart(parts, said);
  if (!part) return { ok: false, why: 'which' };
  if (act === 'hide') return hidden.includes(part.name) ? { ok: false, why: 'same', part } : keep([...hidden, part.name], { part });
  // Pointed at with its name still hidden: the ring shows where, the number stays.
  if (act === 'point') return el.names?.lit === part.name ? { ok: false, why: 'same', part } : keep(hidden, { part, lit: part.name });
  if (!hidden.includes(part.name)) return { ok: false, why: 'nothing_hidden', part };
  if (act === 'check' && findPart(parts, answer)?.name.replace(/ \(\d+\)$/, '') !== part.name.replace(/ \(\d+\)$/, '')) return { ok: false, why: 'wrong', part };
  return keep(hidden.filter((n) => n !== part.name), { part, lit: part.name });
}

/** The number of a hidden name at this point of the drawing (in its own coordinates), for a tap on it. */
export function chipAt(el: Named, x: number, y: number): DrawingPart | null {
  if (!el.names?.hidden.length) return null;
  return partsOf(el.spec, el.layout).find((p) => { const c = chipOf(p, el.layout); return el.names!.hidden.includes(p.name) && Math.hypot(c.x - x, c.y - y) <= c.r * 1.35; }) ?? null;
}
