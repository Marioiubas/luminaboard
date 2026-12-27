import { parseMath, variablesIn } from './equivalence';
import { ev } from './params';
import type { StepCheck, StepLine } from './steps';
import { attempt } from './truth';

/**
 * «72 km/h = 20 m/s», «15 λεπτά = 0,25 h», «3 L/min = 3·60 = 180 L/h»: the same quantity in two units. Only the first
 * and the last side count, and only when each is a number with a unit of the same kind.
 */
type Size = { by: number; dim: string };
const BASE: Array<[RegExp, number, string]> = [
  [/^(?:km|χλμ|χιλιόμετρ\p{L}*)$/u, 1000, 'l'], [/^(?:m|μέτρ\p{L}*|metres?|meters?)$/u, 1, 'l'], [/^dm$/, 0.1, 'l'], [/^(?:cm|εκατοστ\p{L}*)$/u, 0.01, 'l'], [/^(?:mm|χιλιοστ\p{L}*)$/u, 0.001, 'l'],
  [/^(?:h|hr|ώρ\p{L}*|hours?)$/u, 3600, 't'], [/^(?:min|λεπτ\p{L}*|minutes?)$/u, 60, 't'], [/^(?:s|sec|δευτερόλεπτ\p{L}*|δευτ|seconds?)$/u, 1, 't'], [/^(?:μέρ\p{L}*|ημέρ\p{L}*|days?)$/u, 86400, 't'],
  [/^(?:L|l|lt|λίτρ\p{L}*|lit\p{L}*)$/u, 1e-3, 'lll'], [/^(?:mL|ml)$/, 1e-6, 'lll'],
  [/^(?:kg|κιλ\p{L}*)$/u, 1000, 'm'], [/^(?:g|gr|γραμμάρι\p{L}*)$/u, 1, 'm'], [/^(?:t|τόν\p{L}*|tonnes?)$/u, 1e6, 'm'],
];
const one = (u: string): Size | null => {
  const m = /^(.*?)(?:([²³])|\^\{?([23])\}?)?$/u.exec(u.trim()), k = m?.[2] === '²' || m?.[3] === '2' ? 2 : m?.[2] || m?.[3] ? 3 : 1;
  const b = m && BASE.find(([re]) => re.test(m[1].trim()));
  return b ? { by: b[1] ** k, dim: b[2].repeat(k) } : null;
};
const unit = (u: string): Size | null => {
  const [a, b, ...more] = u.split(/\/|(?<!\p{L})(?:ανά|την|το|τον|per)(?!\p{L})/u);
  if (more.length || !a?.trim()) return null;
  const p = one(a), q = b === undefined ? { by: 1, dim: '' } : one(b);
  return p && q ? { by: p.by / q.by, dim: `${p.dim}/${q.dim}` } : null;
};
const NUM = String.raw`-?\d+(?:[.,]\d+)?(?:\s*/\s*\d+(?:[.,]\d+)?)?`;
/** A number and its unit, with words before it at most. */
const measure = (s: string, words: boolean): { n: number[]; u: Size; places: number } | null => {
  const m = new RegExp(`^${words ? '(?:[^\\d=]*(?<![\\p{L}\\d·*/+^(]\\s*))?' : '\\s*'}(${NUM})\\s*(\\p{L}[^\\d=·*+]*(?:[²³]|\\^\\{?[23]\\}?)?(?:\\/[^\\d=·*+]+(?:[²³]|\\^\\{?[23]\\}?)?)?)\\s*[.)]*\\s*$`, 'u').exec(s);
  const u = m && unit(m[2]), n = m && attempt(() => parseMath(m[1].replace(/\s/g, '')));
  if (!m || !u || !n || variablesIn(n).size) return null;
  const at = [ev(n, {})];
  // 1.200 L.
  if (/^-?\d{1,3}\.\d{3}$/.test(m[1])) at.push(at[0] * 1000);
  return { n: at, u, places: /[.,](\d+)/.exec(m[1])?.[1].length ?? 0 };
};
const judge = (row: string): boolean | null => {
  let said: boolean | null = null;
  for (const part of row.replace(/\$/g, '').replace(/\\,|\\;|~/g, ' ').replace(/\\(?:text|mathrm)\s*\{([^{}]*)\}/g, ' $1 ').replace(/\\cdot|\\times/g, '·').split(/[;⇒⇔]|=>|,(?!\d)|\.\s|(?<!\p{L})(?:άρα|δηλαδή|οπότε|και|so|and|hence)(?!\p{L})/u)) {
    const sides = part.split(/[=≈≃≅]/);
    if (sides.length < 2 || /[<>≤≥]/.test(part)) continue;
    const k = sides.length > 2 && /^\s*\p{L}(?:_?\p{L})?\s*$/u.test(sides[0]) ? 1 : 0, [a, b] = [measure(sides[k], !k), measure(sides[sides.length - 1], false)];
    if (!a || !b || a.u.dim !== b.u.dim || a.u.by === b.u.by) continue;
    const fits = a.n.some((p) => b.n.some((q) => { const [x, y] = [p * a.u.by / b.u.by, q]; return Math.abs(x - y) <= Math.max(1e-9 * Math.abs(x), 0.6 * 10 ** -b.places * (b.places ? 1 : 0), /[≈≃≅]/.test(part) || b.places ? 0.02 * Math.abs(x) : 0); }));
    if (!fits) return false;
    said = true;
  }
  return said;
};

export function convert(c: StepCheck, text: string, lang: 'el' | 'en'): StepCheck {
  if (!/\d/.test(text)) return c;
  const typed = text.split('\n').slice(0, 40), says = typed.map((t) => (/[=≈≃≅]/.test(t) ? judge(t.slice(0, 300)) : null));
  const bad = says.findIndex((q) => q === false) + 1;
  if (!says.some((q) => q !== null)) return c;
  if (!bad || c.first !== null && c.first <= bad) {
    if (c.first !== null) return c;
    // A line that only changes the unit, and does it well.
    const lines = c.lines.map((l): StepLine => (says[l.line - 1] && /^(?:note|start|unsure)$/.test(l.status) && c.lines.filter((q) => q.line === l.line).length === 1 && measure(typed[l.line - 1].split(/[=≈]/)[0], true) ? { line: l.line, text: l.text, status: 'ok' } : l));
    return { ...c, lines, end: c.end === 'unknown' && !lines.some((l) => l.status === 'unsure') ? 'done' : c.end };
  }
  const seen = new Set<number>(), say = lang === 'el' ? 'Η μετατροπή της μονάδας δεν βγαίνει έτσι: δείτε αν χρειάζεται πολλαπλασιασμός ή διαίρεση.' : 'The unit is not converted like this: see whether to multiply or to divide.';
  const lines = c.lines.filter((l) => l.line !== bad || !seen.has(bad) && seen.add(bad)).map((l): StepLine => (l.line === bad ? { line: bad, text: typed[bad - 1].trim(), status: 'wrong', say } : l.line > bad && /[=<>≤≥]/.test(l.text) ? { line: l.line, text: l.text, status: 'follows' } : l));
  return { ...c, lines, first: bad, end: 'wrong' };
}
