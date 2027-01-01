import { compileExpression } from './expr';
import type { DiagramPrim } from './types';

/**
 * Tables, charts, number lines, timelines, concept maps and Venn diagrams. The words and the numbers
 * come from the teacher or from Lumina; where everything goes is worked out here, so nothing overlaps
 * and nothing is out of scale. One plain form (columns and rows of cells) describes all of them: it is
 * what Lumina writes, what the editor on the teacher's screen shows and what the board summary reads.
 */

/** One row or column of a table in a colour. Rows are counted as they are seen: 0 is the top one, names of the columns included. */
/** A whole row, a whole column, or with both the one cell where they meet; `ring`: it is circled, not filled. */
export interface Tint { row?: number; col?: number; color: string; ring?: boolean }
export interface TableSpec { type: 'table'; title?: string; head: string[]; rows: string[][]; tint?: Tint[] }
/** Light enough for dark words to read well on them. */
export const CELL_TINTS: Record<string, string> = { red: '#fecaca', blue: '#bfdbfe', green: '#bbf7d0', orange: '#fed7aa', purple: '#ddd6fe', brown: '#ecd9c0', gray: '#e2e8f0', black: '#cbd5e1', yellow: '#fef08a' };
const RINGS: Record<string, string> = { red: '#dc2626', blue: '#2563eb', green: '#16a34a', orange: '#ea580c', purple: '#7c3aed', brown: '#92400e', gray: '#64748b', black: '#0f172a', yellow: '#ca8a04' };
export interface ChartSpec {
  type: 'chart';
  title?: string;
  kind: 'bar' | 'line' | 'pie';
  labels: string[];
  series: Array<{ name: string; values: Array<number | null> }>;
  /** Written after each number, e.g. "%" or "°C". */
  unit?: string;
}
/** An end of an interval or a point: its place, and how it is written (√2, π/2). */
export interface Mark { at: number; text: string }
export interface NumberLineSpec {
  type: 'numberline';
  title?: string;
  min: number;
  max: number;
  step: number;
  points: Array<{ at: number; text: string; name?: string; open?: boolean }>;
  /** `from` or `to` left out: it goes on for ever that way. */
  intervals: Array<{ from?: Mark; to?: Mark; openFrom?: boolean; openTo?: boolean; name?: string }>;
}
export interface TimelineSpec { type: 'timeline'; title?: string; events: Array<{ when: string; what: string }> }
export interface MindMapSpec { type: 'mindmap'; title?: string; centre: string; branches: Array<{ text: string; leaves: string[] }> }
export interface VennSpec {
  type: 'venn';
  title?: string;
  /** Two or three sets. */
  sets: string[];
  /** What is inside each part, by which sets it belongs to: "0", "1", "01", "" (none of them). */
  parts: Record<string, string[]>;
  /** The set everything is taken from, drawn as a frame. */
  all?: string;
}
export type OrganisedSpec = TableSpec | ChartSpec | NumberLineSpec | TimelineSpec | MindMapSpec | VennSpec;

export const LAYOUTS = ['table', 'bar_chart', 'line_chart', 'pie_chart', 'number_line', 'timeline', 'concept_map', 'venn'] as const;
export type LayoutName = (typeof LAYOUTS)[number];
const TYPES: ReadonlySet<string> = new Set(['table', 'chart', 'numberline', 'timeline', 'mindmap', 'venn']);
export const isOrganised = (spec: { type: string }): spec is OrganisedSpec => TYPES.has(spec.type);

export const MOST_ROWS = 14;
export const MOST_COLUMNS = 8;
const CELL = 140;

/** What the plain form holds: a table's cells, a chart's numbers, a line's intervals… */
export interface PlainForm { layout: LayoutName; title?: string; columns: string[]; rows: string[][]; unit?: string; tint?: Tint[] }

// ---------------------------------------------------------------- reading the plain form

/** One space between words; a wide one (U+2002) is there on purpose: «i = 1 j = 2» as a program prints it. */
const clean = (s: unknown, max = CELL) => (typeof s === 'string' || typeof s === 'number' ? String(s).replace(/[^\S\u2002]+/g, ' ').trim().slice(0, max) : '');

/** "a | b | c" as cells. A bar inside $…$ (an absolute value) does not divide. */
export function splitRow(row: string): string[] {
  const cells: string[] = [''];
  let math = false;
  for (const ch of row) {
    if (ch === '$') math = !math;
    if (ch === '|' && !math) cells.push('');
    else cells[cells.length - 1] += ch;
  }
  while (cells.length > 1 && !cells[cells.length - 1].trim()) cells.pop();
  if (cells.length > 1 && !cells[0].trim() && /^\s*\|/.test(row) && /\|\s*$/.test(row)) cells.shift();
  return cells.map((c) => clean(c));
}

/** A number as a person writes it: 3,5 · 1.200 · 45% · 3/4 · √2 · π/2 · 5 €. Null when it is not one. */
export function readNumber(raw: string): number | null {
  if (/^[+-]?\d{1,3}(?:,\d{3}){2,}$/.test(raw.trim())) return Number(raw.replace(/,/g, ''));
  let s = raw.replace(/\$/g, '').trim().replace(/[−–]/g, '-').replace(/\\sqrt\s*\{([^{}]*)\}/g, 'sqrt($1)').replace(/\\d?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '(($1)/($2))').replace(/\\pi/g, 'pi').replace(/\\cdot|·/g, '*');
  const plain = /^([+-]?)(\d{1,3}(?:[.\s\u00a0]\d{3})+|\d+)(?:,(\d+))?(?=\s*(?:[%°€$a-zA-Zα-ωΑ-Ω/²³]*\s*)$)/.exec(s);
  // "1.200" is one thousand two hundred only when every group has three digits and it does not start with 0.
  if (plain && !/^[+-]?0\./.test(s)) {
    const whole = plain[2].replace(/[.\s\u00a0]/g, '');
    if (!/^[+-]?\d+\.\d{3}$/.test(s.replace(/[^\d.+-].*$/, '')) || plain[3]) return Number(`${plain[1]}${whole}.${plain[3] ?? 0}`);
  }
  const point = /^[+-]?\d+(?:[.,]\d+)?(?=\s*(?:%|°[CK]?|€|[a-zA-Zα-ωΑ-Ω]{1,6}(?:\/[a-zA-Zα-ωΑ-Ω²³\d]{1,5})?)?\s*$)/.exec(s);
  if (point && !/^[+-]?\d+(?:[.,]\d+)?\s*(?:pi|e)\s*$/i.test(s)) return Number(point[0].replace(',', '.'));
  s = s.replace(/√\s*\(?([\d.,]+)\)?/g, 'sqrt($1)').replace(/π/g, 'pi').replace(/(\d),(\d)/g, '$1.$2').replace(/(\d)\s*(pi|sqrt)/g, '$1*$2');
  if (!/^[\d.\s+\-*/^()a-z]+$/i.test(s) || /x/.test(s.replace(/exp/g, ''))) return null;
  try {
    const v = compileExpression(s)?.(0);
    return typeof v === 'number' && Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

const FOREVER = /^([+-]?)\s*(?:∞|\\infty|inf(?:inity)?|άπειρο|απειρο)$/i;

/** "(−2, 3]", "[1, +∞)", "x > 2", "x ≤ −1", "−1 < x ≤ 4" as an interval. */
export function readInterval(raw: string): NumberLineSpec['intervals'][number] | null {
  const s = raw.replace(/\$/g, '').replace(/\\left|\\right/g, '').replace(/\\leq?|<=/g, '≤').replace(/\\geq?|>=/g, '≥').replace(/\\infty/g, '∞').replace(/[−–]/g, '-').trim();
  const end = (t: string): Mark | null | undefined => {
    const v = t.trim();
    if (FOREVER.test(v)) return undefined;
    const at = readNumber(v);
    return at === null ? null : { at, text: v };
  };
  const made = (from: Mark | null | undefined, to: Mark | null | undefined, openFrom: boolean, openTo: boolean) => {
    if (from === null || to === null) return null;
    if (from && to && from.at > to.at) return null;
    return { ...(from ? { from, ...(openFrom ? { openFrom } : {}) } : {}), ...(to ? { to, ...(openTo ? { openTo } : {}) } : {}) };
  };
  const br = /^([([\]])\s*([^;[\]]+?)\s*(;|,(?!\d)|,(?=\s)|,)\s*([^;[\]]+?)\s*([)\][])$/.exec(s);
  if (br) {
    // "(1,5, 3)" would be two readings; the comma followed by a space divides.
    const inner = s.slice(1, -1);
    const parts = inner.includes(';') ? inner.split(';') : /,\s/.test(inner) ? inner.split(/,\s+/) : inner.split(',');
    if (parts.length !== 2) return null;
    return made(end(parts[0]), end(parts[1]), s[0] === '(' || s[0] === ']', s[s.length - 1] === ')' || s[s.length - 1] === '[');
  }
  const two = /^(.+?)\s*([<≤])\s*[a-zα-ω]\s*([<≤])\s*(.+)$/i.exec(s);
  if (two) return made(end(two[1]), end(two[4]), two[2] === '<', two[3] === '<');
  const one = /^[a-zα-ω]\s*([<>≤≥])\s*(.+)$/i.exec(s);
  if (one) return /[<≤]/.test(one[1]) ? made(undefined, end(one[2]), false, one[1] === '<') : made(end(one[2]), undefined, one[1] === '>', false);
  return null;
}

/** Steps people count in: 1, 2, 5 and their tens. */
function stepFor(range: number, most: number): number {
  const raw = range / most;
  const p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map((m) => m * p).find((s) => s >= raw * 0.999)!;
}

function numberLine(title: string | undefined, form: { columns: string[]; rows: string[][] }): NumberLineSpec | null {
  const points: NumberLineSpec['points'] = [];
  const intervals: NumberLineSpec['intervals'] = [];
  for (const row of form.rows) {
    const cells = row.filter(Boolean);
    const at = cells.findIndex((c) => readInterval(c));
    if (at >= 0) {
      const name = cells.filter((_, i) => i !== at).join(' ');
      intervals.push({ ...readInterval(cells[at])!, ...(name ? { name } : {}) });
      continue;
    }
    // A point: "2", "Α | 2", "x₀ = 2", "2 | open".
    const open = cells.some((c) => /^(?:open|hollow|ανοιχτ|ανοικτ|κενό|κενο)/i.test(c));
    const words = cells.filter((c) => !/^(?:open|closed|hollow|filled|ανοιχτ|ανοικτ|κλειστ|κενό|κενο|γεμάτ|γεματ)/i.test(c));
    let i = words.findIndex((c) => readNumber(c) !== null);
    let text = i >= 0 ? words[i] : '';
    if (i < 0) {
      i = words.findIndex((c) => /=/.test(c) && readNumber(c.split('=').pop()!) !== null);
      if (i < 0) continue;
      text = words[i].split('=').pop()!.trim();
      words.push(words[i].slice(0, words[i].lastIndexOf('=')).trim());
    }
    const name = words.filter((_, k) => k !== i).filter(Boolean).join(' ');
    points.push({ at: readNumber(text)!, text, ...(name ? { name } : {}), ...(open ? { open } : {}) });
  }
  const ends = form.columns.map(readNumber).filter((v): v is number => v !== null);
  // Every whole number listed beside the few that were asked for: those are the scale, not points.
  const bare = points.filter((p) => !p.name && !p.open);
  const places = [...new Set(points.map((p) => p.at))].sort((a, b) => a - b);
  if (bare.length >= 4 && bare.length < points.length && places.every((v, i) => !i || Math.abs(v - places[i - 1] - (places[1] - places[0])) < 1e-9)) {
    points.splice(0, points.length, ...points.filter((p) => !bare.includes(p)));
    if (ends.length < 2) ends.splice(0, ends.length, places[0], places[places.length - 1]);
  }
  const marks = [...points.map((p) => p.at), ...intervals.flatMap((v) => [v.from?.at, v.to?.at])].filter((v): v is number => v !== undefined);
  if (!marks.length && ends.length < 2) {
    if (form.rows.length) return null;
    marks.push(-5, 5);
  }
  let min = ends.length >= 2 ? Math.min(...ends) : Math.min(...marks, ...(marks.some((m) => Math.abs(m) < 12) ? [0] : []));
  let max = ends.length >= 2 ? Math.max(...ends) : Math.max(...marks, ...(marks.some((m) => Math.abs(m) < 12) ? [0] : []));
  // What is on the line is always on the drawing.
  if (marks.length) [min, max] = [Math.min(min, ...marks), Math.max(max, ...marks)];
  let step = stepFor(Math.max(max - min, marks.every(Number.isInteger) ? 4 : 1e-6), 14);
  if (marks.every(Number.isInteger) && step < 1) step = 1;
  if (ends.length < 2) {
    min = Math.floor(min / step) * step - 2 * step;
    max = Math.ceil(max / step) * step + 2 * step;
  }
  if (!(max > min)) [min, max] = [min - 5, max + 5];
  step = stepFor(max - min, 16);
  if (marks.every(Number.isInteger) && step < 1) step = 1;
  return { type: 'numberline', title, min, max, step, points: points.slice(0, 12), intervals: intervals.slice(0, 5) };
}

const flat = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const SMALL: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, δυο: 2, τρια: 3, τεσσερα: 4, πεντε: 5, εξι: 6, επτα: 7, εφτα: 7, οκτω: 8, οχτω: 8, εννεα: 9, εννια: 9, δεκα: 10 };
const count = (w: string) => SMALL[w] ?? Number(w);

/** The rule a set of whole numbers is named by ("πολλαπλάσια του 3", "even numbers"). */
function ruleOf(name: string): ((n: number) => boolean) | null {
  const s = flat(name);
  const many = /(?:πολλαπλασι\S*(?: του| των)?|multiples? of) (\S+)/.exec(s);
  const div = /(?:διαιρετ\S*(?: του)?|divisors? of|factors? of) (\S+)/.exec(s);
  const rules: Array<(n: number) => boolean> = [];
  if (many && count(many[1]) > 0) rules.push((n) => n % count(many[1]) === 0);
  if (div && count(div[1]) > 0) rules.push((n) => n > 0 && count(div[1]) % n === 0);
  if (/αρτι|ζυγ|\beven\b/.test(s)) rules.push((n) => n % 2 === 0);
  if (/περιττ|μονο[ιυύ]|\bodd\b/.test(s)) rules.push((n) => n % 2 === 1);
  if (/πρωτ(?:οι|ων|ους) αριθμ|πρωτοι$|\bprimes?\b/.test(s)) rules.push((n) => n > 1 && Array.from({ length: Math.floor(Math.sqrt(n)) - 1 }, (_, i) => i + 2).every((d) => n % d));
  return rules.length === 1 ? rules[0] : null;
}

/** Sets of numbers with a known rule are worked out, not trusted to whoever listed them. */
function exactSets(title: string | undefined, names: string[], lists: string[][]): string[][] {
  const numbers = lists.map((l) => l.map(Number));
  if (!numbers.every((l) => l.length && l.every((n) => Number.isInteger(n) && n >= 0))) return lists;
  const parts = (title ?? '').split(/\s(?:και|and|&)\s|,/i);
  const own = names.map(ruleOf);
  const rules = own.some(Boolean) ? own : parts.length === names.length ? parts.map(ruleOf) : own;
  const top = Number(/(?:up to|until|εως|ως|μεχρι)(?: και)?(?: το| τον)? (\d+)/.exec(flat([title, ...names].join(' ')))?.[1] ?? Math.max(...numbers.flat()));
  if (top > 200) return lists;
  const from = numbers.some((l) => l.includes(0)) ? 0 : 1;
  return lists.map((l, i) => {
    const rule = rules[i];
    if (!rule || !numbers[i].every((n) => n === 0 || rule(n))) return l;
    return Array.from({ length: top - from + 1 }, (_, k) => k + from).filter(rule).map(String);
  });
}

const EVERYTHING = /^(?:Ω|U|E|all|universe|σύμπαν|βασικό σύνολο|δειγματικός χώρος)$/i;

function venn(title: string | undefined, rows: string[][]): VennSpec | null {
  const items = (cells: string[]) => cells.slice(1).flatMap((c) => c.replace(/^\{|\}$/g, '').split(/;|,(?!\d)|,(?=\s)|,(?=\d)/)).map((v) => v.trim()).filter(Boolean);
  const plain = rows.filter((r) => r[0] && !/[∩∪]/.test(r[0]) && !/\bκαι τα δύο\b|\bboth\b/i.test(r[0]));
  const all = plain.find((r) => EVERYTHING.test(r[0]));
  const sets = plain.filter((r) => r !== all).slice(0, 3);
  if (sets.length < 2) return null;
  const names = sets.map((r) => r[0]);
  const parts: Record<string, string[]> = {};
  const put = (key: string, v: string) => { if (!(parts[key] ??= []).includes(v)) parts[key].push(v); };
  const key = (v: string) => v.toLowerCase().replace(/\s+/g, ' ');
  // What two sets share is found here, not trusted to whoever wrote the rows.
  const seen = new Map<string, { text: string; inSets: Set<number> }>();
  exactSets(title, names, sets.map(items)).forEach((list, i) => list.forEach((v) => {
    const at = seen.get(key(v)) ?? { text: v, inSets: new Set<number>() };
    at.inSets.add(i);
    seen.set(key(v), at);
  }));
  for (const r of rows.filter((x) => /[∩]|\bκαι τα δύο\b|\bboth\b/i.test(x[0] ?? ''))) {
    const named = names.map((n, i) => (r[0].split('∩').some((q) => key(q.trim()) === key(n)) ? i : -1)).filter((i) => i >= 0);
    const where = named.length >= 2 ? named : names.map((_, i) => i);
    items(r).forEach((v) => {
      const at = seen.get(key(v)) ?? { text: v, inSets: new Set<number>() };
      where.forEach((i) => at.inSets.add(i));
      seen.set(key(v), at);
    });
  }
  for (const { text, inSets } of seen.values()) put([...inSets].sort().join(''), text);
  if (all) items(all).forEach((v) => { if (!seen.has(key(v))) put('', v); });
  for (const k of Object.keys(parts)) parts[k] = [...parts[k].slice(0, parts[k].length > 12 ? 11 : 12), ...(parts[k].length > 12 ? ['…'] : [])].map((v) => v.slice(0, 40));
  return { type: 'venn', title, sets: names.map((n) => n.slice(0, 40)), parts, ...(all ? { all: all[0].slice(0, 20) } : {}) };
}

/** The spec for what was written in the plain form, or null when there is nothing to draw. */
export function organise(form: { layout: LayoutName; title?: string; columns?: string[]; rows?: Array<string | string[]>; unit?: string; tint?: Tint[] }): OrganisedSpec | null {
  const title = clean(form.title, 70) || undefined;
  const named = (form.columns ?? []).map((c) => clean(c, 60)).slice(0, MOST_COLUMNS + 1);
  const all = (form.rows ?? []).map((r) => (Array.isArray(r) ? r.map((c) => clean(c)) : splitRow(r)));
  // A table to be filled in by hand has empty rows on purpose; once something is in it, those without a word go.
  const blank = form.layout === 'table' && all.length > 0 && all.every((r) => r.length > 1 && !r.some(Boolean));
  const rows = (blank ? all : all.filter((r) => r.some(Boolean))).slice(0, 40);
  // One name fewer than the cells: the names are of what is compared, and the first column has none.
  const columns = form.layout === 'table' && named.length > 1 && rows.length && rows.every((r) => r.length === named.length + 1) ? ['', ...named] : named;
  switch (form.layout) {
    case 'table': {
      const cut = rows.slice(0, MOST_ROWS);
      const width = Math.min(MOST_COLUMNS, Math.max(columns.length, ...cut.map((r) => r.length), 0));
      if (!width || (!cut.length && !columns.length)) return null;
      const wide = (r: string[]) => Array.from({ length: width }, (_, i) => r[i] ?? '');
      const tint = (form.tint ?? []).filter((q) => q.color in CELL_TINTS && (q.row === undefined || q.row < cut.length + (columns.length ? 1 : 0)) && (q.col === undefined || q.col < width)).slice(-12);
      return { type: 'table', title, head: columns.length ? wide(columns) : [], rows: cut.map(wide), ...(tint.length ? { tint } : {}) };
    }
    case 'bar_chart':
    case 'line_chart':
    case 'pie_chart': {
      const kind = form.layout === 'bar_chart' ? 'bar' : form.layout === 'line_chart' ? 'line' : 'pie';
      // A single value after a label, or one value per series; the first column may be named too.
      const read = rows.map((r) => {
        const cells = r.length > 1 ? r : /^(.*\S)\s*[:=]\s*(\S.*)$/.exec(r[0])?.slice(1) ?? r;
        return { label: cells[0], values: cells.slice(1, 5).map(readNumber) };
      }).filter((r) => r.values.some((v) => v !== null)).slice(0, kind === 'pie' ? 40 : 24);
      if (!read.length) return null;
      const n = kind === 'pie' ? 1 : Math.max(...read.map((r) => r.values.length));
      const names = columns.length > n ? columns.slice(columns.length - n) : columns;
      const unit = clean(form.unit, 12) || (rows.some((r) => r.length > 1) && rows.every((r) => /%\s*$/.test(r[1] ?? '%')) && rows.some((r) => /%/.test(r[1] ?? '')) ? '%' : undefined);
      const series = Array.from({ length: n }, (_, i) => ({ name: names[i] ?? '', values: read.map((r) => r.values[i] ?? null) }));
      if (kind === 'pie' && series[0].values.every((v) => !v || v <= 0)) return null;
      return { type: 'chart', title, kind, labels: read.map((r) => r.label), series, ...(unit ? { unit } : {}) };
    }
    case 'number_line':
      return numberLine(title, { columns, rows });
    case 'timeline': {
      const events = rows.map((r) => (r.length > 1 ? { when: r[0], what: r.slice(1).filter(Boolean).join(': ') } : { when: '', what: r[0] })).filter((e) => e.what || e.when).slice(0, 12);
      return events.length ? { type: 'timeline', title, events } : null;
    }
    case 'concept_map': {
      const branches = rows.map((r) => ({ text: r[0], leaves: r.slice(1).flatMap((c) => (r.length === 2 ? c.split(/;\s*/) : [c])).filter(Boolean).slice(0, 6) })).filter((b) => b.text).slice(0, 8);
      const centre = columns[0] || title;
      return branches.length && centre ? { type: 'mindmap', ...(title && title !== centre ? { title } : {}), centre, branches } : null;
    }
    case 'venn':
      return venn(title, rows);
  }
}

const markText = (v: NumberLineSpec['intervals'][number]) =>
  `${v.from ? (v.openFrom ? '(' : '[') : '('}${v.from?.text ?? '-∞'}; ${v.to?.text ?? '+∞'}${v.to ? (v.openTo ? ')' : ']') : ')'}`;

/** The same thing back in the plain form: for the editor, for the board summary and for adding to it. */
export function plainForm(spec: OrganisedSpec): PlainForm {
  const title = spec.title;
  switch (spec.type) {
    case 'table':
      return { layout: 'table', title, columns: spec.head, rows: spec.rows, ...(spec.tint ? { tint: spec.tint } : {}) };
    case 'chart':
      return {
        layout: spec.kind === 'bar' ? 'bar_chart' : spec.kind === 'line' ? 'line_chart' : 'pie_chart',
        title,
        columns: spec.series.some((s) => s.name) ? ['', ...spec.series.map((s) => s.name)] : [],
        rows: spec.labels.map((l, i) => [l, ...spec.series.map((s) => (s.values[i] === null ? '' : String(s.values[i])))]),
        ...(spec.unit ? { unit: spec.unit } : {}),
      };
    case 'numberline':
      return {
        layout: 'number_line',
        title,
        columns: [String(spec.min), String(spec.max)],
        rows: [...spec.intervals.map((v) => (v.name ? [v.name, markText(v)] : [markText(v)])), ...spec.points.map((p) => [...(p.name ? [p.name] : []), p.text, ...(p.open ? ['open'] : [])])],
      };
    case 'timeline':
      return { layout: 'timeline', title, columns: [], rows: spec.events.map((e) => [e.when, e.what]) };
    case 'mindmap':
      return { layout: 'concept_map', title, columns: [spec.centre], rows: spec.branches.map((b) => [b.text, ...b.leaves]) };
    case 'venn':
      return {
        layout: 'venn',
        title,
        columns: [],
        rows: [
          ...spec.sets.map((n, i) => [n, Object.entries(spec.parts).filter(([k]) => k.includes(String(i))).flatMap(([, v]) => v).join('; ')]),
          ...(spec.all ? [[spec.all, (spec.parts[''] ?? []).join('; ')]] : []),
        ],
      };
  }
}

/** Rows added to, or taken out of, what is on the board already. */
export function reorganise(spec: OrganisedSpec, change: { title?: string; columns?: string[]; rows?: Array<string | string[]>; add?: boolean; remove?: string[]; layout?: LayoutName; unit?: string }): OrganisedSpec | null {
  const now = plainForm(spec);
  const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ς/g, 'σ').replace(/[^\p{L}\p{N}]+/gu, '');
  const gone = (change.remove ?? []).map(fold).filter(Boolean);
  const kept = now.rows.filter((r, i) => !gone.some((g) => fold(r[0] ?? '') === g || g === String(i + 1) || r.some((c) => fold(c) === g)));
  const fresh = (change.rows ?? []).map((r) => (Array.isArray(r) ? r : splitRow(r)));
  // A row that is there already, by its first cell, is changed and not written twice.
  const named = (r: string[]) => fold(r[0] ?? '');
  const twoUp = now.layout !== 'number_line';
  const rows = change.add || !change.rows
    ? [...kept.map((r) => (twoUp && fresh.find((f) => named(f) && named(f) === named(r))) || r), ...fresh.filter((f) => !twoUp || !named(f) || !kept.some((r) => named(r) === named(f)))]
    : fresh;
  const grown = now.layout === 'number_line' && change.add && !change.columns ? [] : now.columns;
  return organise({ layout: change.layout ?? now.layout, title: change.title ?? now.title, columns: change.columns ?? grown,
    rows, unit: change.unit ?? now.unit,
    // A colour stays where it was put; when rows go or all of them are new, only those of columns still fit.
    tint: change.columns ? undefined : now.tint?.filter((q) => (q.col !== undefined && q.row === undefined) || (!gone.length && (change.add || !change.rows))) });
}

/** The colours after one row (counted from the top one) or column is taken out: those past it move up with their cells. */
export const tintWithout = (tint: Tint[] | undefined, side: 'row' | 'col', gone: number): Tint[] | undefined =>
  tint?.flatMap((q) => { const at = q[side]; return at === gone ? [] : [at !== undefined && at > gone ? { ...q, [side]: at - 1 } : q]; });

/** «column 2», «row last», «column Βάσεις»: that part of the table in a colour, or plain again (white). Null when there is no such part. */
export function tintTable(spec: TableSpec, cells: string, color: string): TableSpec | null {
  const m = /^\s*(col(?:umn)?|row|στήλη|στηλη|γραμμή|γραμμη)\s+(.+?)\s*$/iu.exec(cells);
  if (!m) return null;
  const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ς/g, 'σ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const col = /^(?:col|στ)/i.test(m[1]);
  const all = [...(spec.head.length ? [spec.head] : []), ...spec.rows];
  const names = (col ? all[0] ?? [] : all.map((r) => r[0] ?? '')).map(fold);
  const said = fold(m[2]);
  let at = said === 'last' ? names.length - 1 : names.indexOf(said);
  if (at < 0 && /^\d+$/.test(said)) at = Number(said) - 1;
  if (at < 0 && said.length > 3) {
    // «τη στήλη των βάσεων» for «Βάσεις»: by how the word starts, when only one does.
    const like = names.flatMap((n, i) => (n.split(' ').some((w) => w.length > 3 && w.slice(0, 4) === said.replace(/^.* /, '').slice(0, 4)) ? [i] : []));
    if (like.length === 1) at = like[0];
  }
  if (at < 0 || at >= names.length) return null;
  const { tint = [], ...rest } = spec;
  const next = [...tint.filter((q) => (q.row !== undefined && q.col !== undefined) || (col ? q.col : q.row) !== at), ...(color in CELL_TINTS ? [col ? { col: at, color } : { row: at, color }] : [])];
  return { ...rest, ...(next.length ? { tint: next } : {}) };
}

/** One line for Lumina's summary of the board. */
export function describeOrganised(spec: OrganisedSpec): string {
  const f = plainForm(spec);
  const head = f.columns.some(Boolean) ? `columns: ${f.columns.join(' | ')}; ` : '';
  return `${f.layout.replace(/_/g, ' ')}; ${head}rows: ${f.rows.map((r) => r.join(' | ')).join(' // ')}`;
}

/** What a drawing says, for whatever reads the board: all of a table, only the name of a picture. */
export const drawingWords = (spec: { type: string; title?: string }, request?: string): string =>
  isOrganised(spec) ? `${spec.title ? `${spec.title}: ` : ''}${describeOrganised(spec)}` : spec.title || request || spec.type;

// ---------------------------------------------------------------- checking one that arrives

const isMark = (v: unknown): v is Mark => Boolean(v) && Number.isFinite((v as Mark).at) && typeof (v as Mark).text === 'string';
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const words = (v: unknown, most: number, max = CELL) => list(v).slice(0, most).map((c) => clean(c, max));

/** A description sent by a client: the same limits as the ones made here. */
export function sanitizeOrganised(o: Record<string, unknown>, title: string | undefined): OrganisedSpec | null {
  switch (o.type) {
    case 'table':
      return organise({ layout: 'table', title, columns: words(o.head, MOST_COLUMNS, 60), rows: list(o.rows).slice(0, MOST_ROWS).map((r) => words(r, MOST_COLUMNS)),
        tint: list(o.tint).slice(0, 12).flatMap((q): Tint[] => {
          const { row, col, color, ring } = (q && typeof q === 'object' ? q : {}) as Record<string, unknown>;
          const index = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;
          return typeof color !== 'string' ? [] : index(col) && index(row) ? [{ row, col, color, ...(ring === true ? { ring: true } : {}) }] : index(col) ? [{ col, color }] : index(row) ? [{ row, color }] : [];
        }) });
    case 'chart': {
      const kind = o.kind === 'line' || o.kind === 'pie' ? o.kind : 'bar';
      const labels = words(o.labels, 40);
      const series = list(o.series).slice(0, 4).map((s) => {
        const q = (s && typeof s === 'object' ? s : {}) as { name?: unknown; values?: unknown };
        const values = list(q.values);
        return { name: clean(q.name, 60), values: labels.map((_, i) => (typeof values[i] === 'number' && Number.isFinite(values[i]) ? (values[i] as number) : null)) };
      });
      if (!labels.length || !series.some((s) => s.values.some((v) => v !== null))) return null;
      return { type: 'chart', title, kind, labels, series, ...(clean(o.unit, 12) ? { unit: clean(o.unit, 12) } : {}) };
    }
    case 'numberline': {
      const [min, max, step] = [Number(o.min), Number(o.max), Number(o.step)];
      if (![min, max, step].every(Number.isFinite) || !(max > min) || !(step > 0) || (max - min) / step > 60) return null;
      return {
        type: 'numberline', title, min, max, step,
        points: list(o.points).slice(0, 12).filter(isMark).map((p) => {
          const q = p as NumberLineSpec['points'][number];
          return { at: q.at, text: clean(q.text, 30), ...(q.name ? { name: clean(q.name, 40) } : {}), ...(q.open ? { open: true } : {}) };
        }),
        intervals: list(o.intervals).slice(0, 5).map((v) => {
          const q = (v && typeof v === 'object' ? v : {}) as NumberLineSpec['intervals'][number];
          return {
            ...(isMark(q.from) ? { from: { at: q.from.at, text: clean(q.from.text, 30) } } : {}),
            ...(isMark(q.to) ? { to: { at: q.to.at, text: clean(q.to.text, 30) } } : {}),
            ...(q.openFrom ? { openFrom: true } : {}), ...(q.openTo ? { openTo: true } : {}), ...(q.name ? { name: clean(q.name, 40) } : {}),
          };
        }),
      };
    }
    case 'timeline':
      return organise({ layout: 'timeline', title, rows: list(o.events).slice(0, 12).map((e) => [clean((e as { when?: unknown })?.when), clean((e as { what?: unknown })?.what)]) });
    case 'mindmap':
      return organise({ layout: 'concept_map', title, columns: [clean(o.centre, 60)], rows: list(o.branches).slice(0, 8).map((b) => [clean((b as { text?: unknown })?.text), ...words((b as { leaves?: unknown })?.leaves, 6)]) });
    case 'venn': {
      const sets = words(o.sets, 3, 40).filter(Boolean);
      if (sets.length < 2) return null;
      const given = (o.parts && typeof o.parts === 'object' ? o.parts : {}) as Record<string, unknown>;
      const parts: Record<string, string[]> = {};
      for (const k of ['', '0', '1', '2', '01', '02', '12', '012']) if (Array.isArray(given[k])) parts[k] = words(given[k], 12, 40).filter(Boolean);
      return { type: 'venn', title, sets, parts, ...(clean(o.all, 20) ? { all: clean(o.all, 20) } : {}) };
    }
    default:
      return null;
  }
}

// ---------------------------------------------------------------- drawing

type Label = Extract<DiagramPrim, { t: 'label' }>;
const INK = '#1e293b';
const SOFT = '#64748b';
const LINE = '#cbd5e1';
/** In this order, never mixed: neighbours stay apart for colour-blind eyes too. */
export const SERIES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
const TINTS = ['#dbeafe', '#ffedd5', '#d1fae5', '#fef3c7', '#fce7f3', '#dcfce7', '#ede9fe', '#fee2e2'];

const width = (text: string, size: number) => {
  const plain = text.replace(/\$([^$]*)\$/g, (_, m: string) => m.replace(/\\d?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, (_f, a: string, b: string) => (a.length > b.length ? a : b)).replace(/\\[a-zA-Z]+/g, 'x').replace(/[{}^_\\]/g, ''));
  // Capitals are wider than small letters.
  const wide = (plain.match(/[A-ZΑ-ΩΆΈΉΊΌΎΏmwωφψ]/g) || []).length;
  return Math.max(size * 0.6, (plain.length + wide * 0.22) * size * 0.54);
};

/** Words into lines no wider than `most`; a formula is never cut. */
function wrap(text: string, size: number, most: number, lines = 5): string[] {
  const pieces = text.match(/\$[^$]*\$[.,;:·)]*|(?:[^\s$]|\u2002)+/g) ?? [];
  const out: string[] = [];
  for (const piece of pieces) {
    const last = out[out.length - 1];
    if (last !== undefined && width(`${last} ${piece}`, size) <= most) out[out.length - 1] = `${last} ${piece}`;
    else if (width(piece, size) > most * 1.15 && !piece.includes('$') && piece.length > 14) {
      const n = Math.max(6, Math.floor(most / (size * 0.56)) - 1);
      for (let i = 0; i < piece.length; i += n) out.push(piece.slice(i, i + n) + (i + n < piece.length ? '-' : ''));
    } else out.push(piece);
  }
  if (out.length <= lines) return out.length ? out : [''];
  return [...out.slice(0, lines - 1), `${out[lines - 1]}…`];
}

const tall = (line: string, size: number) => size * (/\\d?frac/.test(line) ? 2.1 : /\\sqrt/.test(line) ? 1.6 : 1.32);
const heightOf = (lines: string[], size: number) => lines.reduce((h, l) => h + tall(l, size), 0);

/** Lines of text one under the other, their middle at y. */
function block(lines: string[], x: number, y: number, size: number, o: Partial<Label> = {}): DiagramPrim[] {
  let at = y - heightOf(lines, size) / 2;
  return lines.map((text) => {
    const h = tall(text, size);
    const p: DiagramPrim = { t: 'label', x, y: at + h / 2, text, size, align: 'center', base: 'middle', c: INK, ...o };
    at += h;
    return p;
  });
}

let comma = true;
const said = (v: number, unit?: string) => {
  const s = String(Math.abs(v) >= 1000 ? Math.round(v * 10) / 10 : Math.round(v * 100) / 100).replace('-', '−');
  const [whole, part] = s.split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, whole.replace('−', '').length > 4 ? (comma ? '.' : ',') : '');
  return `${grouped}${part ? `${comma ? ',' : '.'}${part}` : ''}${unit ? (/^[%°]/.test(unit) ? unit : ` ${unit}`) : ''}`;
};

function drawTable(spec: TableSpec): DiagramPrim[] {
  const p: DiagramPrim[] = [];
  const n = Math.max(spec.head.length, ...spec.rows.map((r) => r.length));
  const size = spec.rows.length > 9 || n > 6 ? 18 : 21;
  const all = [...(spec.head.length ? [spec.head] : []), ...spec.rows];
  const PAD = 14;
  // Two or three empty columns to fill in by hand are given room to write.
  const roomy = spec.rows.every((r) => r.every((c) => !c));
  const natural = Array.from({ length: n }, (_, i) => Math.max(roomy && spec.rows.length ? Math.min(210, 1120 / n) : 70, ...all.map((r) => width(r[i] ?? '', size) * (r === spec.head ? 1.08 : 1) + PAD * 2)));
  // Wide columns give way first, down to what fits on the board.
  const most = 1160;
  let cap = Math.max(...natural);
  while (natural.reduce((s, w) => s + Math.min(w, cap), 0) > most && cap > 90) cap -= 10;
  cap = Math.min(cap, Math.max(340, most / n));
  const widths = natural.map((w) => Math.min(w, cap));
  const xs = widths.reduce<number[]>((a, w) => [...a, a[a.length - 1] + w], [0]);
  const cells = all.map((r) => Array.from({ length: n }, (_, i) => wrap(r[i] ?? '', size, widths[i] - PAD * 2 + 4)));
  const heights = cells.map((r) => Math.max(roomy ? 64 : 40, Math.max(...r.map((c) => heightOf(c, size))) + 16));
  const ys = heights.reduce<number[]>((a, h) => [...a, a[a.length - 1] + h], [0]);
  const [W, H] = [xs[n], ys[all.length]];
  if (spec.head.length) p.push({ t: 'rect', x: 0, y: 0, w: W, h: heights[0], fill: '#dbeafe', c: '#dbeafe', sw: 1, o: 1 });
  for (const q of spec.tint ?? []) {
    const c = CELL_TINTS[q.color];
    if (!c || q.ring) continue;
    if (q.col !== undefined && q.row !== undefined) { if (q.col < n && q.row < all.length) p.push({ t: 'rect', x: xs[q.col], y: ys[q.row], w: widths[q.col], h: heights[q.row], fill: c, c, sw: 1, o: 1 }); }
    else if (q.col !== undefined && q.col < n) p.push({ t: 'rect', x: xs[q.col], y: 0, w: widths[q.col], h: H, fill: c, c, sw: 1, o: 1 });
    else if (q.row !== undefined && q.row < all.length) p.push({ t: 'rect', x: 0, y: ys[q.row], w: W, h: heights[q.row], fill: c, c, sw: 1, o: 1 });
  }
  for (let i = 1; i < all.length; i++) p.push({ t: 'line', x1: 0, y1: ys[i], x2: W, y2: ys[i], w: i === 1 && spec.head.length ? 2.5 : 1.5, c: i === 1 && spec.head.length ? '#257de0' : LINE });
  for (let i = 1; i < n; i++) p.push({ t: 'line', x1: xs[i], y1: 0, x2: xs[i], y2: H, w: 1.5, c: LINE });
  p.push({ t: 'rect', x: 0, y: 0, w: W, h: H, c: SOFT, sw: 2 });
  // Long words read better from the left; numbers and short words in the middle.
  const left = widths.map((_, i) => spec.rows.some((r) => (r[i] ?? '').replace(/\$[^$]*\$/g, 'xxx').length > 16));
  cells.forEach((r, ri) => {
    const head = Boolean(spec.head.length) && ri === 0;
    r.forEach((lines, i) => {
      if (!lines.join('')) return;
      const l = left[i] && !head;
      p.push(...block(lines, l ? xs[i] + PAD : (xs[i] + xs[i + 1]) / 2, ys[ri] + heights[ri] / 2, size, { align: l ? 'left' : 'center', bold: head }));
    });
  });
  for (const q of spec.tint ?? []) if (q.ring && q.col !== undefined && q.row !== undefined && q.col < n && q.row < all.length) p.push({ t: 'ellipse', cx: (xs[q.col] + xs[q.col + 1]) / 2, cy: ys[q.row] + heights[q.row] / 2, rx: Math.min(widths[q.col] / 2 - 4, Math.max(20, ...cells[q.row][q.col].map((l) => width(l, size) / 2 + 12))), ry: heights[q.row] / 2 - 3, c: RINGS[q.color] ?? RINGS.red, sw: 3.5 });
  return p;
}

function legend(names: string[], x: number, y: number): DiagramPrim[] {
  const p: DiagramPrim[] = [];
  let at = x;
  names.forEach((name, i) => {
    p.push({ t: 'rect', x: at, y: y - 8, w: 16, h: 16, r: 3, fill: SERIES[i], c: SERIES[i], sw: 1, o: 1 });
    p.push({ t: 'label', x: at + 24, y, text: name, size: 18, align: 'left', base: 'middle', c: INK });
    at += 24 + width(name, 18) + 28;
  });
  return p;
}

function drawChart(spec: ChartSpec, lang: 'el' | 'en'): DiagramPrim[] {
  if (spec.kind === 'pie') return drawPie(spec, lang);
  const p: DiagramPrim[] = [];
  const series = spec.series.slice(0, 4);
  const n = spec.labels.length;
  const values = series.flatMap((s) => s.values).filter((v): v is number => v !== null);
  const several = series.length > 1;
  const names = series.map((s, i) => s.name || `${lang === 'el' ? 'Σειρά' : 'Series'} ${i + 1}`);
  const [lo, hi] = [Math.min(...values), Math.max(...values)];
  // Bars always start from 0, or their lengths would lie. A line may start higher.
  const fromZero = spec.kind === 'bar' || lo >= 0 && lo < (hi - lo) * 1.2 || lo < 0;
  const low = fromZero ? Math.min(0, lo) : lo;
  const high = fromZero ? Math.max(0, hi) : hi;
  const step = stepFor(Math.max(high - low, 1e-9), 6);
  const bottom = Math.floor(low / step + 1e-9) * step;
  let top = Math.ceil(high / step - 1e-9) * step;
  if (top <= bottom) top = bottom + step;
  const longest = Math.max(...spec.labels.map((l) => width(l, 18)));

  // Long names, or many of them: bars that lie down, names on the left.
  if (spec.kind === 'bar' && bottom >= 0 && !several && (longest > 170 || n > 12)) {
    const [H, W, bar] = [n > 12 ? 34 : 46, 620, n > 12 ? 20 : 26];
    spec.labels.forEach((l, i) => {
      const y = i * H + H / 2;
      const v = series[0].values[i];
      p.push(...block(wrap(l, 18, 330, 2), -12, y, n > 12 ? 16 : 18, { align: 'right' }));
      if (v === null) return;
      p.push({ t: 'rect', x: 0, y: y - bar / 2, w: Math.max(1, (v / top) * W), h: bar, r: 3, fill: SERIES[0], c: SERIES[0], sw: 1, o: 1 });
      p.push({ t: 'label', x: (v / top) * W + 10, y, text: said(v, spec.unit), size: 18, align: 'left', base: 'middle', c: INK });
    });
    p.push({ t: 'line', x1: 0, y1: 0, x2: 0, y2: n * H, w: 2, c: SOFT });
    return p;
  }

  const H = 340;
  const bar = Math.min(48, several ? 30 : 48);
  const slot = Math.max(spec.kind === 'bar' ? bar * series.length + 34 : 64, Math.min(170, longest + 18), 560 / n);
  const W = slot * n;
  const y = (v: number) => H - ((v - bottom) / (top - bottom)) * H;
  const labelled = values.length <= 16;
  const ticks: number[] = [];
  for (let v = bottom; v <= top + step / 2; v += step) ticks.push(Math.round(v / step) * step);
  // With the number on every bar the axis has nothing to add.
  const axis = !(spec.kind === 'bar' && labelled && !several);
  if (axis) for (const v of ticks) {
    p.push({ t: 'line', x1: 0, y1: y(v), x2: W, y2: y(v), w: 1, c: '#e2e8f0' });
    p.push({ t: 'label', x: -12, y: y(v), text: said(v, spec.unit), size: 16, align: 'right', base: 'middle', c: SOFT });
  }
  const base = bottom <= 0 && top >= 0 ? y(0) : H;
  if (spec.kind === 'bar') {
    series.forEach((s, k) => s.values.forEach((v, i) => {
      if (v === null) return;
      const x = slot * (i + 0.5) - (bar * series.length + 3 * (series.length - 1)) / 2 + k * (bar + 3);
      const [a, b] = [Math.min(base, y(v)), Math.max(base, y(v))];
      p.push({ t: 'rect', x, y: a, w: bar, h: Math.max(1, b - a), r: 3, fill: SERIES[k], c: SERIES[k], sw: 1, o: 1 });
      if (labelled) p.push({ t: 'label', x: x + bar / 2, y: v < 0 ? b + 14 : a - 14, text: said(v, several ? undefined : spec.unit), size: several ? 15 : 18, align: 'center', base: 'middle', c: INK });
    }));
  } else {
    // Numbers under the line keep their distances: 2010, 2012, 2020.
    const at = spec.labels.map((l) => readNumber(l));
    const even = at.some((v) => v === null) || at.some((v, i) => i > 0 && v! <= at[i - 1]!) || n < 2;
    const X = (i: number) => (even ? slot * (i + 0.5) : slot * 0.5 + ((at[i]! - at[0]!) / (at[n - 1]! - at[0]!)) * (W - slot));
    series.forEach((s, k) => {
      const pts = s.values.flatMap((v, i) => (v === null ? [] : [[X(i), y(v)] as [number, number]]));
      if (pts.length > 1) p.push({ t: 'poly', pts, w: 3, c: SERIES[k] });
      pts.forEach(([x, py]) => p.push({ t: 'dot', x, y: py, r: 7, c: '#ffffff' }, { t: 'dot', x, y: py, r: 5, c: SERIES[k] }));
      if (!several && labelled) s.values.forEach((v, i) => {
        if (v === null) return;
        const dip = i > 0 && i < n - 1 && (s.values[i - 1] ?? v) > v && (s.values[i + 1] ?? v) > v;
        p.push({ t: 'label', x: X(i), y: y(v) + (dip ? 20 : -20), text: said(v), size: 17, align: 'center', base: 'middle', c: INK });
      });
    });
    spec.labels.forEach((l, i) => p.push(...block(wrap(l, 18, slot - 10, 3), X(i), H + 14 + heightOf(wrap(l, 18, slot - 10, 3), 18) / 2, 18)));
  }
  p.push({ t: 'line', x1: 0, y1: base, x2: W, y2: base, w: 2, c: SOFT });
  if (spec.kind === 'bar') {
    const under = bottom < 0 ? H + 30 : H + 12;
    spec.labels.forEach((l, i) => {
      const lines = wrap(l, 18, slot - 10, 3);
      p.push(...block(lines, slot * (i + 0.5), under + heightOf(lines, 18) / 2, 18));
    });
  }
  if (several) p.push(...legend(names, 0, -44));
  else if (series[0].name) p.push({ t: 'label', x: 0, y: -44, text: spec.unit && !axis ? series[0].name : `${series[0].name}${spec.unit && !/%/.test(spec.unit) ? ` (${spec.unit})` : ''}`, size: 17, align: 'left', base: 'middle', c: SOFT });
  return p;
}

function drawPie(spec: ChartSpec, lang: 'el' | 'en'): DiagramPrim[] {
  let parts = spec.labels.map((name, i) => ({ name, v: Math.max(0, spec.series[0].values[i] ?? 0) })).filter((q) => q.v > 0);
  // More than eight slices cannot be told apart: the smallest become one.
  if (parts.length > 8) {
    const big = [...parts].sort((a, b) => b.v - a.v).slice(0, 7);
    parts = [...parts.filter((q) => big.includes(q)), { name: lang === 'el' ? 'Άλλα' : 'Other', v: parts.filter((q) => !big.includes(q)).reduce((s, q) => s + q.v, 0) }];
  }
  const total = parts.reduce((s, q) => s + q.v, 0);
  const R = 170;
  const p: DiagramPrim[] = [];
  const sides: Record<'left' | 'right', Array<{ y: number; text: string[]; from: [number, number] }>> = { left: [], right: [] };
  let a = -Math.PI / 2;
  parts.forEach((q, i) => {
    const b = a + (q.v / total) * Math.PI * 2;
    const steps = Math.max(2, Math.ceil(((b - a) * R) / 5));
    const arc = Array.from({ length: steps + 1 }, (_, k) => [R * Math.cos(a + ((b - a) * k) / steps), R * Math.sin(a + ((b - a) * k) / steps)] as [number, number]);
    if (parts.length === 1) p.push({ t: 'ellipse', cx: 0, cy: 0, rx: R, ry: R, fill: SERIES[i], c: SERIES[i], sw: 1, o: 1 });
    else p.push({ t: 'poly', pts: [[0, 0], ...arc], closed: true, fill: SERIES[i], c: '#ffffff', w: 3, o: 1 });
    const mid = (a + b) / 2;
    const share = said(Math.round((q.v / total) * 1000) / 10, '%');
    const exact = spec.unit === '%' && Math.abs(total - 100) < 0.6;
    const text = [...wrap(q.name, 19, 260, 2), exact ? said(q.v, '%') : `${said(q.v, spec.unit)} (${share})`];
    sides[Math.cos(mid) < -1e-9 ? 'left' : 'right'].push({ y: (R + 26) * Math.sin(mid), text, from: [R * 1.02 * Math.cos(mid), R * 1.02 * Math.sin(mid)] });
    a = b;
  });
  for (const side of ['left', 'right'] as const) {
    const items = sides[side].sort((x, y) => x.y - y.y);
    const h = (it: (typeof items)[number]) => heightOf(it.text, 19) + 10;
    // Pushed down where they would touch, then the whole column back up by what it overran.
    for (let i = 1; i < items.length; i++) items[i].y = Math.max(items[i].y, items[i - 1].y + (h(items[i - 1]) + h(items[i])) / 2);
    const over = items.length ? Math.max(0, items[items.length - 1].y - (R + 40)) : 0;
    if (over) {
      items[items.length - 1].y -= over;
      for (let i = items.length - 2; i >= 0; i--) items[i].y = Math.min(items[i].y, items[i + 1].y - (h(items[i]) + h(items[i + 1])) / 2);
    }
    const s = side === 'left' ? -1 : 1;
    for (const it of items) {
      p.push({ t: 'poly', pts: [it.from, [s * (R + 26), it.y], [s * (R + 38), it.y]], w: 1.5, c: SOFT });
      it.text.forEach((_, k) => {
        const part = block(it.text, s * (R + 46), it.y, 19, { align: side === 'left' ? 'right' : 'left' })[k] as Label;
        p.push(k === it.text.length - 1 ? { ...part, c: SOFT } : { ...part, bold: true });
      });
    }
  }
  return p;
}

function drawNumberLine(spec: NumberLineSpec): DiagramPrim[] {
  const p: DiagramPrim[] = [];
  const W = 920;
  const X = (v: number) => ((v - spec.min) / (spec.max - spec.min)) * W;
  const [L, R] = [-34, W + 34];
  const spans = spec.intervals.map((v) => ({ ...v, a: v.from ? X(v.from.at) : L + 6, b: v.to ? X(v.to.at) : R - 12 }));
  // Intervals that share a part of the line are drawn one above the other, with what they share shaded.
  const cross = spans.some((s, i) => spans.some((q, k) => k > i && s.a < q.b - 0.5 && q.a < s.b - 0.5));
  const lift = (i: number) => (cross ? -34 - i * 36 : 0);
  if (cross) {
    const [a, b] = [Math.max(...spans.map((s) => s.a)), Math.min(...spans.map((s) => s.b))];
    if (b > a) p.push({ t: 'rect', x: a, y: lift(spans.length - 1), w: b - a, h: -lift(spans.length - 1), fill: '#fde68a', c: '#fde68a', sw: 1, o: 0.7 });
  }
  p.push({ t: 'line', x1: L, y1: 0, x2: R, y2: 0, w: 2.5, c: INK, arrow: 'end' });
  // Numbers written by the teacher come first; the counting numbers go where there is room.
  const named = [...spec.points.map((q) => ({ x: X(q.at), text: q.text })), ...spec.intervals.flatMap((v) => [v.from, v.to]).filter((m): m is Mark => Boolean(m)).map((m) => ({ x: X(m.at), text: m.text }))]
    .filter((m, i, all) => all.findIndex((q) => Math.abs(q.x - m.x) < 0.5) === i);
  const show = (t: string) => (comma ? t.replace(/(\d)\.(\d)/g, '$1,$2') : t).replace(/-/g, '−');
  for (let v = Math.ceil(spec.min / spec.step - 1e-9) * spec.step; v <= spec.max + spec.step * 1e-6; v += spec.step) {
    const at = Math.round(v / spec.step) * spec.step;
    p.push({ t: 'line', x1: X(at), y1: -7, x2: X(at), y2: 7, w: 2, c: INK });
    const text = said(Math.round(at * 1e6) / 1e6);
    if (!named.some((m) => Math.abs(m.x - X(at)) < (width(m.text, 20) + width(text, 18)) / 2 + 6)) p.push({ t: 'label', x: X(at), y: 26, text, size: 18, align: 'center', base: 'middle', c: SOFT });
  }
  const placed: Array<{ x: number; w: number; row: number }> = [];
  for (const m of [...named].sort((a, b) => a.x - b.x)) {
    const w = width(m.text, 20);
    let row = 0;
    while (placed.some((q) => q.row === row && Math.abs(q.x - m.x) < (q.w + w) / 2 + 6)) row++;
    placed.push({ x: m.x, w, row });
    p.push({ t: 'label', x: m.x, y: 27 + row * 26, text: show(m.text), size: 20, align: 'center', base: 'middle', c: INK, bold: true });
  }
  const end = (x: number, y: number, open: boolean | undefined, c: string) =>
    open ? p.push({ t: 'ellipse', cx: x, cy: y, rx: 8, ry: 8, fill: '#ffffff', c, sw: 3, o: 1 }) : p.push({ t: 'dot', x, y, r: 9, c });
  spans.forEach((s, i) => {
    const [y, c] = [lift(i), SERIES[i % SERIES.length]];
    if (cross) for (const x of [...(s.from ? [s.a] : []), ...(s.to ? [s.b] : [])]) p.push({ t: 'line', x1: x, y1: y, x2: x, y2: 0, w: 1.5, dash: true, c });
    p.push({ t: 'line', x1: s.a, y1: y, x2: s.b, y2: y, w: cross ? 4 : 7, c, ...(!s.to && cross ? { arrow: s.from ? ('end' as const) : ('both' as const) } : !s.from && cross ? { arrow: 'start' as const } : {}) });
    if (s.from) end(s.a, y, s.openFrom, c);
    if (s.to) end(s.b, y, s.openTo, c);
    if (s.name) p.push(cross ? { t: 'label', x: R + 14, y, text: s.name, size: 18, align: 'left', base: 'middle', c: INK } : { t: 'label', x: (s.a + s.b) / 2, y: -26, text: s.name, size: 18, align: 'center', base: 'middle', c: INK });
  });
  spec.points.forEach((q) => {
    end(X(q.at), 0, q.open, SERIES[1]);
    if (q.name) p.push({ t: 'label', x: X(q.at), y: -28, text: q.name, size: 21, align: 'center', base: 'middle', c: INK, bold: true });
  });
  return p;
}

function drawTimeline(spec: TimelineSpec): DiagramPrim[] {
  const p: DiagramPrim[] = [];
  const n = spec.events.length;
  const long = Math.max(...spec.events.map((e) => width(e.what, 18)));
  // Few of them along a line, above and below in turn; many, or long ones, down the slide.
  if (n > 7 || (n > 4 && long > 560)) {
    const wide = Math.max(60, ...spec.events.map((e) => Math.min(190, width(e.when, 20) * 1.08)));
    let y = 0;
    const dots: number[] = [];
    for (const e of spec.events) {
      const what = wrap(e.what, 18, 760, 3);
      const when = wrap(e.when, 20, 190, 2);
      const h = Math.max(heightOf(what, 18), heightOf(when, 20), 30) + 16;
      y += h / 2;
      if (e.when) p.push(...block(when, -22, y, 20, { align: 'right', bold: true }));
      p.push(...block(what, 26, y, 18, { align: 'left' }));
      dots.push(y);
      p.push({ t: 'dot', x: 0, y, r: 8, c: SERIES[0] });
      y += h / 2;
    }
    p.unshift({ t: 'line', x1: 0, y1: dots[0] - 16, x2: 0, y2: dots[n - 1] + 22, w: 3, c: LINE });
    p.unshift({ t: 'rect', x: -wide - 24, y: 0, w: 1, h: 1, c: '#ffffff', sw: 1 });
    return p;
  }
  const gap = Math.max(130, Math.min(230, 1120 / Math.max(1, n)));
  const room = n > 1 ? gap * 2 - 26 : 460;
  p.push({ t: 'line', x1: -gap * 0.45, y1: 0, x2: gap * (n - 1) + gap * 0.55, y2: 0, w: 4, c: SOFT, arrow: 'end' });
  spec.events.forEach((e, i) => {
    const x = i * gap;
    const up = i % 2 === 0 ? -1 : 1;
    const most = i === 0 || i === n - 1 ? Math.min(room, gap * 1.75) : room;
    const what = wrap(e.what, 18, most - 24, 5);
    const w = Math.min(most, Math.max(width(e.when, 21) * 1.08, ...what.map((l) => width(l, 18))) + 28);
    const h = heightOf(what, 18) + (e.when ? 30 : 0) + 18;
    const y0 = up < 0 ? -30 - h : 30;
    p.push({ t: 'line', x1: x, y1: 0, x2: x, y2: up * 30, w: 2, c: SERIES[0] });
    p.push({ t: 'rect', x: x - w / 2, y: y0, w, h, r: 10, fill: '#eff6ff', c: '#93c5fd', sw: 1.5, o: 1 });
    p.push({ t: 'dot', x, y: 0, r: 8, c: SERIES[0] });
    if (e.when) p.push({ t: 'label', x, y: y0 + 23, text: e.when, size: 21, align: 'center', base: 'middle', c: INK, bold: true });
    p.push(...block(what, x, y0 + (e.when ? 34 : 9) + heightOf(what, 18) / 2, 18));
  });
  return p;
}

function drawMindMap(spec: MindMapSpec): DiagramPrim[] {
  const lines: DiagramPrim[] = [];
  const p: DiagramPrim[] = [];
  const centre = wrap(spec.centre, 24, 210, 4);
  const [cw, ch] = [Math.max(...centre.map((l) => width(l, 24))) * 1.08 + 56, heightOf(centre, 24) + 44];
  const made = spec.branches.map((b, i) => {
    const text = wrap(b.text, 21, 210, 3);
    const leaves = b.leaves.map((l) => wrap(l, 19, 270, 3));
    const w = Math.max(...text.map((l) => width(l, 21))) * 1.06 + 28;
    const h = heightOf(text, 21) + 20;
    const under = leaves.reduce((s, l) => s + heightOf(l, 19) + 12, 0);
    return { i, text, leaves, w, h, tall: Math.max(h, under) + 30 };
  });
  // Shared out so that both sides are about as tall; one branch or two stay on their own sides.
  const right: typeof made = [];
  const left: typeof made = [];
  const sum = (s: typeof made) => s.reduce((t, b) => t + b.tall, 0);
  const half = sum(made) / 2;
  for (const b of made) (sum(right) + b.tall / 2 <= half || !right.length ? right : left).push(b);
  for (const [side, s] of [[right, 1], [left, -1]] as const) {
    let y = -sum(side) / 2;
    const bw = Math.max(0, ...side.map((b) => b.w));
    for (const b of side) {
      const mid = y + b.tall / 2;
      const near = s * (cw / 2 + 78);
      const far = near + s * bw;
      const c = SERIES[b.i];
      const start = Math.max(-ch / 2 + 14, Math.min(ch / 2 - 14, mid * 0.25));
      lines.push({ t: 'poly', pts: curve([s * (cw / 2 - 10), start], [near, mid]), w: 3, c });
      p.push({ t: 'rect', x: Math.min(near, far), y: mid - b.h / 2, w: bw, h: b.h, r: 10, fill: TINTS[b.i], c, sw: 2, o: 1 });
      p.push(...block(b.text, (near + far) / 2, mid, 21, { bold: true }));
      const total = b.leaves.reduce((t, l) => t + heightOf(l, 19) + 12, 0);
      let at = mid - total / 2;
      for (const l of b.leaves) {
        const h = heightOf(l, 19) + 12;
        const ly = at + h / 2;
        lines.push({ t: 'poly', pts: curve([far, mid], [far + s * 38, ly]), w: 1.5, c });
        p.push(...block(l, far + s * 46, ly, 19, { align: s > 0 ? 'left' : 'right' }));
        at += h;
      }
      y += b.tall;
    }
  }
  p.push({ t: 'ellipse', cx: 0, cy: 0, rx: cw / 2, ry: ch / 2, fill: '#ffffff', c: INK, sw: 3, o: 1 });
  p.push(...block(centre, 0, 0, 24, { bold: true }));
  return [...lines, ...p];
}

/** A soft bend from one point to another, level at both ends. */
function curve(a: [number, number], b: [number, number]): Array<[number, number]> {
  const mx = (a[0] + b[0]) / 2;
  return Array.from({ length: 13 }, (_, i) => {
    const t = i / 12;
    const u = 1 - t;
    return [u ** 3 * a[0] + 3 * u * u * t * mx + 3 * u * t * t * mx + t ** 3 * b[0], u ** 3 * a[1] + 3 * u * u * t * a[1] + 3 * u * t * t * b[1] + t ** 3 * b[1]];
  });
}

function drawVenn(spec: VennSpec): DiagramPrim[] {
  const p: DiagramPrim[] = [];
  const three = spec.sets.length === 3;
  const most = Math.max(1, ...Object.values(spec.parts).map((v) => v.reduce((s, t) => s + Math.ceil(width(t, 19) / 120), 0)));
  const R = three ? 185 : Math.min(230, 165 + Math.max(0, most - 4) * 12);
  const d = R * (three ? 0.62 : 0.6);
  const centres: Array<[number, number]> = three ? [[-d, -d * 0.62], [d, -d * 0.62], [0, d * 1.08]] : [[-d, 0], [d, 0]];
  centres.forEach(([cx, cy], i) => p.push({ t: 'ellipse', cx, cy, rx: R, ry: R, fill: TINTS[i], c: SERIES[i], sw: 3, o: 0.55 }));
  // Where each part's words go, and how wide the part is there.
  const place: Record<string, [number, number, number]> = three
    ? {
        '0': [-d - R * 0.42, -d * 0.62 - R * 0.2, R * 0.8], '1': [d + R * 0.42, -d * 0.62 - R * 0.2, R * 0.8], '2': [0, d * 1.08 + R * 0.46, R * 1.05],
        '01': [0, -d * 0.62 - R * 0.36, R * 0.62], '02': [-d * 0.92, d * 0.52, R * 0.5], '12': [d * 0.92, d * 0.52, R * 0.5], '012': [0, -d * 0.03, R * 0.6],
      }
    : { '0': [-d - R * 0.36, 0, R * 1.02], '1': [d + R * 0.36, 0, R * 1.02], '01': [0, 0, R * 0.74] };
  for (const [k, items] of Object.entries(spec.parts)) {
    if (!items.length || !k) continue;
    const at = place[k];
    if (!at) continue;
    // One word or phrase to a line; short ones (numbers, letters) share lines.
    const short = items.every((t) => width(t, 20) < 46);
    let size = 20;
    let lines: string[] = [];
    for (; size >= 13; size--) {
      lines = short ? wrap(items.join(',  ').replace(/, {2}/g, ', '), size, at[2] * 0.86, 9) : items.flatMap((t) => wrap(t, size, at[2] * 0.94, 3));
      if (heightOf(lines, size) < R * (k.length > 1 ? 0.95 : 1.25) / (three && k.length > 1 ? 1.5 : 1)) break;
    }
    p.push(...block(lines, at[0], at[1], Math.max(13, size)));
  }
  const names: Array<[number, number, 'left' | 'right' | 'center']> = three
    ? [[-d - R * 0.72, -d * 0.62 - R * 0.86, 'right'], [d + R * 0.72, -d * 0.62 - R * 0.86, 'left'], [0, d * 1.08 + R + 20, 'center']]
    : [[-d - R * 0.45, -R - 14, 'center'], [d + R * 0.45, -R - 14, 'center']];
  spec.sets.forEach((name, i) => p.push({ t: 'label', x: names[i][0], y: names[i][1], text: name, size: 23, align: names[i][2], base: 'middle', c: INK, bold: true }));
  if (spec.all) {
    const [x0, x1] = [-d - R - 70, d + R + 70];
    const [y0, y1] = three ? [-d * 0.62 - R - 60, d * 1.08 + R + 60] : [-R - 56, R + 60];
    p.unshift({ t: 'rect', x: x0, y: y0, w: x1 - x0, h: y1 - y0, r: 6, c: SOFT, sw: 2 });
    p.push({ t: 'label', x: x1 - 18, y: y0 + 24, text: spec.all, size: 24, align: 'right', base: 'middle', c: INK, bold: true });
    if (spec.parts['']?.length) p.push({ t: 'label', x: x0 + 18, y: y1 - 22, text: spec.parts[''].join(', '), size: 18, align: 'left', base: 'middle', c: INK });
  }
  return p;
}

export function layoutOrganised(spec: OrganisedSpec, lang: 'el' | 'en'): DiagramPrim[] {
  comma = lang === 'el';
  switch (spec.type) {
    case 'table': return drawTable(spec);
    case 'chart': return drawChart(spec, lang);
    case 'numberline': return drawNumberLine(spec);
    case 'timeline': return drawTimeline(spec);
    case 'mindmap': return drawMindMap(spec);
    case 'venn': return drawVenn(spec);
  }
}
