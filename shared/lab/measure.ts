/**
 * The measurement table of the laboratory: what was read from the screen, kept with the lesson as
 * one short text so that the class sees the teacher's table too.
 */
export interface Table { cols: string[]; rows: string[][] }

export const MAX_ROWS = 30;
const MAX_CHARS = 5000;

export function readTable(text: unknown): Table {
  const none: Table = { cols: [], rows: [] };
  if (typeof text !== 'string' || !text || text.length > MAX_CHARS + 200) return none;
  try {
    const raw = JSON.parse(text) as { c?: unknown; r?: unknown };
    if (!Array.isArray(raw.c) || !Array.isArray(raw.r)) return none;
    const cols = raw.c.slice(0, 24).map((c) => String(c).slice(0, 80));
    const rows = raw.r.slice(0, MAX_ROWS).filter(Array.isArray).map((r) => cols.map((_, i) => String((r as unknown[])[i] ?? '').slice(0, 60)));
    return { cols, rows };
  } catch {
    return none;
  }
}

/** One more row. Null when the table is full. */
export function addRow(t: Table, row: Array<[string, string]>): Table | null {
  if (t.rows.length >= MAX_ROWS) return null;
  const cols = [...t.cols];
  for (const [name] of row) if (!cols.includes(name)) cols.push(name);
  const values = new Map(row);
  const next = { cols, rows: [...t.rows.map((r) => cols.map((_, i) => r[i] ?? '')), cols.map((c) => values.get(c) ?? '')] };
  return writeTable(next).length > MAX_CHARS ? null : next;
}

export const writeTable = (t: Table): string => (t.rows.length ? JSON.stringify({ c: t.cols, r: t.rows }) : '');

const SUPER = '⁰¹²³⁴⁵⁶⁷⁸⁹';

/** «1,5·10⁻³ mol» → 0.0015 and its unit; null when it is words. `comma`: the decimal sign is a comma. */
export function readQuantity(text: string, comma: boolean): { value: number; unit: string } | null {
  const m = text.trim().match(/^([-−]?\d[\d.,\u00a0\u202f]*)(?:·10([⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+))?\s*(.*)$/u);
  if (!m) return null;
  // «1,75x² + 2», «3 ; 4», «2 + 2 = 4», «1000₂» start with a number and are not one.
  const glued = /^\p{L}/u.test(m[3]) && !/\s$/.test(text.trim().slice(0, -m[3].length));
  if (glued || /[;=+…<>≈₀-₉\d]/.test(m[3])) return null;
  const digits = m[1].replace(/[\u00a0\u202f]/g, '').replace('−', '-');
  const plain = comma ? digits.replace(/\./g, '').replace(',', '.') : digits.replace(/,/g, '');
  const power = m[2] ? Number([...m[2]].map((ch) => (ch === '⁻' ? '-' : String(SUPER.indexOf(ch)))).join('')) : 0;
  const value = Number(plain) * 10 ** power;
  return Number.isFinite(value) ? { value, unit: m[3].trim() } : null;
}

/** What an experiment shows where there is no value: the point is left out of the graph. */
const NOTHING = /^[^\p{L}\d]{1,3}$/u;

export interface Column { name: string; unit: string; values: Array<number | null>; texts: string[]; numeric: boolean; same: boolean }

export function columns(t: Table, comma: boolean): Column[] {
  return t.cols.map((name, i) => {
    const texts = t.rows.map((r) => r[i] ?? '');
    const read = texts.map((x) => (x ? readQuantity(x, comma) : null));
    const units = new Set(read.filter(Boolean).map((q) => q!.unit));
    const numeric = read.some(Boolean) && texts.every((x, k) => !x || read[k] || NOTHING.test(x)) && units.size === 1;
    return { name, unit: numeric ? [...units][0] : '', values: read.map((q) => (numeric && q ? q.value : null)), texts, numeric, same: texts.every((x) => x === texts[0]) };
  });
}

/** Least squares line through the points, with how well it fits (r²). */
export function fitLine(points: Array<[number, number]>): { slope: number; at0: number; r2: number } | null {
  const n = points.length;
  if (n < 2) return null;
  const mx = points.reduce((s, p) => s + p[0], 0) / n, my = points.reduce((s, p) => s + p[1], 0) / n;
  const sxx = points.reduce((s, p) => s + (p[0] - mx) ** 2, 0);
  const sxy = points.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0);
  const syy = points.reduce((s, p) => s + (p[1] - my) ** 2, 0);
  if (sxx < 1e-300) return null;
  const slope = sxy / sxx;
  const at0 = my - slope * mx;
  // What rounding leaves behind is not a result.
  const tiny = 1e-9 * Math.max(...points.map((p) => Math.abs(p[1])));
  return { slope: Math.abs(slope) * Math.sqrt(sxx) < tiny ? 0 : slope, at0: Math.abs(at0) < tiny ? 0 : at0, r2: syy < 1e-300 ? 1 : (sxy * sxy) / (sxx * syy) };
}

/** For a spreadsheet: Greek ones read a decimal comma and columns split by «;». */
export function toCsv(t: Table, comma: boolean): string {
  const sep = comma ? ';' : ',';
  const cols = columns(t, comma);
  const cell = (s: string) => {
    // A text that starts like a formula would be run by the spreadsheet.
    const safe = /^[=+@]/.test(s) ? `'${s}` : s;
    return /["\n;,]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const number = (v: number) => (comma ? String(v).replace('.', ',') : String(v));
  const lines = [cols.map((c) => cell(c.unit ? `${c.name} (${c.unit})` : c.name)).join(sep)];
  t.rows.forEach((_, i) => lines.push(cols.map((c) => (c.values[i] !== null ? (comma ? number(c.values[i]!) : cell(number(c.values[i]!))) : cell(c.texts[i]))).join(sep)));
  return `\ufeff${lines.join('\r\n')}\r\n`;
}
