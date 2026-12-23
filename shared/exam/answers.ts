/** Reading what a student typed: numbers, intervals and formulas, with the decimal comma. */
import { compareMath, parseMath, variablesIn } from '../math/equivalence';
import { numberOf } from '../math/study';

const FAR = /^[+]?(?:∞|oo|inf|απειρο)$/i;
const FARL = /^-(?:∞|oo|inf|απειρο)$/i;
const tidy = (s: string) => s.normalize('NFC').replace(/[−–—]/g, '-').replace(/ά/g, 'α').trim();

/** A unit without what is typed in different ways: accents, capitals, «m2» or «m^2» for m², «kg m/s» or «kg.m/s» for kg·m/s, «ευρώ» for €. */
const bareUnit = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f\s^·⋅.*]/g, '').toLowerCase().replace(/ευρω/g, '€');
function withoutUnit(s: string, units: string[]): string {
  const want = new Set(units.map(bareUnit));
  for (let i = 1; i < s.length; i++) if (want.has(bareUnit(s.slice(i)))) return s.slice(0, i).replace(/[\s·⋅*]+$/, '');
  return s;
}

/** Units a question can ask for in words, and how a student writes them after the number. */
const NAMED: Array<[words: string, written: string[]]> = [
  ['τετραγωνικά χιλιόμετρα', ['km²', 'χμ²']], ['τετραγωνικά εκατοστά', ['cm²', 'εκ²', 'τ.εκ']], ['τετραγωνικά μέτρα', ['m²', 'μ²', 'τ.μ']], ['κυβικά εκατοστά', ['cm³', 'εκ³']], ['κυβικά μέτρα', ['m³', 'μ³']],
  ['μοίρες', ['°', 'º']], ['ακτίνια', ['rad']], ['χιλιόμετρα', ['km', 'χμ']], ['εκατοστά', ['cm', 'εκ']], ['μέτρα', ['m', 'μ']],
  ['δευτερόλεπτα', ['s', 'sec', 'δευτ']], ['λεπτά', ['min']], ['ώρες', ['h']], ['ευρώ', ['€']],
];
/** The same unit in other words: 0,5 M is 0,5 mol/L. */
const SAME: Record<string, string[]> = { M: ['Μ', 'mol/L'], L: ['λίτρα', 'lt'], mL: ['cm³'], g: ['γραμμάρια', 'gr', 'γρ'], '°C': ['C', 'βαθμοί Κελσίου'] };
/** «Πόσες μοίρες είναι …» → «90», «90°» and «90 μοίρες» all say it. Only the unit that is asked: metres do not answer «πόσα εκατοστά». */
export function unitsAsked(item: { ask: string; unit?: string }): string[] {
  const named = NAMED.filter(([words]) => new RegExp(`(?:^|[^\\p{L}])(?:πόσ(?:α|ες)|σε) ${words}(?!\\p{L})`, 'iu').test(item.ask)).flatMap(([words, written]) => [words, ...written]);
  // «… (% w/v);» → «20 % w/v» too, and not «20 % w/w».
  const kind = item.unit === '%' ? /% ?[wv]\/[wv]/.exec(item.ask)?.[0] : undefined;
  return item.unit ? [item.unit, ...(SAME[item.unit] ?? []), ...(kind ? [kind] : []), ...named] : named;
}

/** What is left without a name in front, a full stop and the unit. */
function bareNumber(text: string, units: string[]): string {
  const s = tidy(text).replace(/^[\p{L}₀-₉_0-9']{1,6}\s*=\s*/u, '').replace(/[.;]$/, '').trim();
  return units.length ? withoutUnit(s, units) : s;
}
/** Thousands the Greek way, where it can be nothing else: 1.000.000 and 40.000,5. */
const GROUPED = /^[+-]?[1-9]\d{0,2}(?:(?:\.\d{3}){2,}(?:,\d+)?|\.\d{3},\d+)$/;

/** «3/2», «√3/2», «ln2», «2π», «0,75», «x = 3» or «12 m/s» when the unit is known. Null when it is not one number. */
export function readNumber(text: string, units: string[] = []): number | null {
  let s = bareNumber(text, units);
  // 2x10^-5 and 2 χ 10^(-5), the way powers of ten are written by hand.
  s = s.replace(/(\d)\s*[xχ×]\s*(?=10\s*[\^⁻⁰¹²³⁴⁵⁶⁷⁸⁹])/gi, '$1*');
  if (!s) return null;
  if (FAR.test(s)) return Infinity;
  if (FARL.test(s)) return -Infinity;
  const plain = s.replace(/\s/g, '');
  if (GROUPED.test(plain)) return Number(plain.replaceAll('.', '').replace(',', '.'));
  if (/^[+-]?\d+(?:[.,]\d+)?$/.test(plain)) return Number(plain.replace(',', '.'));
  try {
    const n = parseMath(s);
    if ([...variablesIn(n)].length) return null;
    const v = numberOf(n, 0);
    return Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

/** Equal, or the same number rounded to at least two decimals (or whole, when it is large), or within `tol` where the subject rounds. */
export function sameNumber(text: string, want: number, tol = 0, units: string[] = []): boolean | null {
  const got = readNumber(text, units);
  if (got === null) return null;
  if (got === want) return true;
  // «40.000» is forty to a computer and forty thousand in a Greek book: right when either is the answer.
  const thousands = /^([+-]?[1-9]\d{0,2})\.(\d{3})$/.exec(bareNumber(text, units).replace(/\s/g, ''));
  if (thousands && Math.abs(want) >= 1000 && sameNumber(thousands[1] + thousands[2], want, tol)) return true;
  const gap = Math.abs(got - want);
  if (gap <= 1e-9 * Math.max(1, Math.abs(want)) || gap <= tol * Math.abs(want)) return true;
  const digits = /^[^\d]*\d+[.,](\d+)[^\d]*$/.exec(tidy(text))?.[1].length ?? 0;
  // Rounding to two decimals is fine for 2,72 but not for 0,00001.
  return digits >= 2 && gap <= 0.51 * 10 ** -digits && gap <= 0.05 * Math.abs(want);
}

/** An interval: ends and whether they belong. */
export type Span = [from: number, to: number, inFrom: boolean, inTo: boolean];

function cut(inside: string): [string, string] | null {
  const by = inside.includes(';') ? inside.split(';') : inside.split(/,\s+/).length === 2 ? inside.split(/,\s+/) : inside.split(',');
  return by.length === 2 ? [by[0], by[1]] : null;
}

/** «(-∞, 1) ∪ (2, +∞)», «(-∞,1] και [3,+∞)», «R», «x > 2», «1 < x < 3», «κανένα». Null when it cannot be read. */
export function readSet(text: string): Span[] | null {
  const s = tidy(text).replace(/^(?:D[a-z_]*|\p{L})\s*(?:∈|=)\s*/iu, '').replace(/^στ[οα]\s+/i, '').trim();
  if (!s) return null;
  if (/^(?:R|ℝ|ΙR|IR|\(-∞\s*[,;]\s*\+?∞\))$/i.test(s)) return [[-Infinity, Infinity, false, false]];
  if (/^(?:∅|κανένα|κανενα|πουθενά|πουθενα)$/i.test(s)) return [];
  const without = /^(?:R|ℝ)\s*(?:\\|-)\s*\{([^}]*)\}$/i.exec(s);
  if (without) {
    const pts = without[1].split(/[;]|,\s+|,(?=[^,]*$)/).map((x) => readNumber(x));
    if (pts.some((p) => p === null || !Number.isFinite(p))) return null;
    const ends = [-Infinity, ...(pts as number[]).sort((a, b) => a - b), Infinity];
    return ends.slice(1).map((b, i) => [ends[i], b, false, false] as Span);
  }
  const out: Span[] = [];
  for (const piece of s.split(/\s*(?:∪|\bU\b|\s+και\s+|\s+ή\s+|\s+η\s+)\s*/i).filter(Boolean)) {
    const m = /^([([])(.+)([)\]])$/.exec(piece.replace(/[,.]$/, '').trim());
    if (m) {
      const ends = cut(m[2]);
      const a = ends && readNumber(ends[0]), b = ends && readNumber(ends[1]);
      if (a === null || b === null || a >= b) return null;
      out.push([a, b, m[1] === '[' && Number.isFinite(a), m[3] === ']' && Number.isFinite(b)]);
      continue;
    }
    const q = piece.replace(/≤|=</g, '<=').replace(/≥|=>/g, '>=');
    const two = /^(.+?)(<=?)\s*\p{L}\s*(<=?)(.+)$/iu.exec(q);
    const one = /^\p{L}\s*([<>]=?)(.+)$/iu.exec(q);
    if (two) {
      const a = readNumber(two[1]), b = readNumber(two[4]);
      if (a === null || b === null || a >= b) return null;
      out.push([a, b, two[2] === '<=', two[3] === '<=']);
    } else if (one) {
      const v = readNumber(one[2]);
      if (v === null) return null;
      out.push(one[1][0] === '<' ? [-Infinity, v, false, one[1] === '<='] : [v, Infinity, one[1] === '>=', false]);
    } else return null;
  }
  return out.sort((a, b) => a[0] - b[0]);
}

/** `loose`: the ends do not matter, as for where a continuous function increases. */
export function sameSet(text: string, want: Span[], loose: boolean): boolean | null {
  const got = readSet(text);
  if (!got) return null;
  const near = (a: number, b: number) => a === b || Math.abs(a - b) <= 6e-3 * Math.max(1, Math.abs(b));
  // A stored paper has null where it had an infinity: JSON knows no other way.
  return got.length === want.length && got.every((g, i) => near(g[0], want[i][0] ?? -Infinity) && near(g[1], want[i][1] ?? Infinity) && (loose || (g[2] === want[i][2] && g[3] === want[i][3])));
}

/**
 * The right side of what was written («f(x) = …», «y = …») against ours. Null when nobody can tell.
 * `sampled`: no algebra showed that they are the same; they agree at every value tried.
 */
export function sameFormula(text: string, want: string): { same: boolean | null; sampled?: boolean } {
  let said = tidy(text).split('=').pop()!.trim();
  if (!said) return { same: null };
  // On a Greek keyboard x comes out as χ, and ν is often written v.
  for (const [typed, meant] of [['χ', 'x'], ['v', 'ν']]) if (want.includes(meant) && !want.includes(typed)) said = said.replaceAll(typed, meant).replaceAll(typed.toUpperCase(), meant);
  const { verdict, proof } = compareMath(said, want);
  return verdict === 'equal' ? { same: true, ...(proof === 'sampled' ? { sampled: true } : {}) } : { same: verdict === 'different' ? false : null };
}

/** Numbers one after the other, as a program writes them. */
export function readNumbers(text: string, units: string[] = []): number[] | null {
  const bare = new Set(units.map(bareUnit));
  const parts = tidy(text).split(/[\s;]+|,\s+|,(?=-?\d+(?:,|$))/).filter((x) => x && !bare.has(bareUnit(x))).map((x) => readNumber(x, units));
  return parts.length && parts.every((p) => p !== null) ? (parts as number[]) : null;
}
