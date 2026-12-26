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
  ['μοίρες', ['°', 'º']], ['ακτίνια', ['rad']], ['χιλιόμετρα', ['km', 'χμ', 'χλμ']], ['εκατοστά', ['cm', 'εκ']], ['μέτρα', ['m', 'μ']],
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

const TRIG = /(?:ημ|συν|σφ|εφ|sin|cos|tan|cot)/i;
const VULGAR: Record<string, string> = { '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4', '⅕': '1/5', '⅛': '1/8' };
/** What is written by hand and means something else to a parser: «1 1/2», «½», «ρίζα 3», «∛8», «ημ30°», «40%», «3:4», «≈ 2,5». */
function byHand(text: string): string {
  let s = text.replace(/^(?:≈|≃|~|περίπου\s|περιπου\s)\s*(?=[-+]?[\d√(])/i, '').replace(/ρίζα|ριζα/gi, '√').replace(/√\s+/g, '√');
  s = s.replace(/^([+-]?)(\d+)\s*([½⅓⅔¼¾⅕⅛])$/, (_m, sign: string, whole: string, part: string) => `${sign}(${whole}+${VULGAR[part]})`).replace(/[½⅓⅔¼¾⅕⅛]/g, (c) => `(${VULGAR[c]})`);
  // One and a half, not one times a half.
  s = s.replace(/^([+-]?)(\d+)\s+(\d+)\/(\d+)$/, (m, sign: string, whole: string, a: string, b: string) => (Number(a) < Number(b) ? `${sign}(${whole}+${a}/${b})` : m));
  s = s.replace(/([∛∜])\s*(\d+(?:[.,]\d+)?|\([^()]*\))/g, (_m, r: string, x: string) => `(${x})^(1/${r === '∛' ? 3 : 4})`);
  if (TRIG.test(s)) s = s.replace(/(\d+(?:[.,]\d+)?)\s*(?:[°º]|[oο](?!\p{L}))/gu, '($1*π/180)');
  const share = /^([+-]?\d+(?:[.,]\d+)?)\s*%$/.exec(s);
  if (share) return `(${share[1]})/100`;
  const ratio = /^(\d+)\s*:\s*(\d+)$/.exec(s);
  return ratio ? `${ratio[1]}/${ratio[2]}` : s;
}
/** «ημ30» with no sign for degrees: what was meant, or null when there is nothing like it. */
export const inDegrees = (text: string): string | null => {
  const s = tidy(text).replace(new RegExp(`(${TRIG.source}[²³]?\\s*\\(?\\s*)(\\d+)(?![\\d.,/°ºoοπ·*])`, 'giu'), '$1$2°');
  return s === tidy(text) ? null : s;
};

/** «3/2», «√3/2», «ln2», «2π», «0,75», «x = 3» or «12 m/s» when the unit is known. Null when it is not one number. */
export function readNumber(text: string, units: string[] = []): number | null {
  let s = byHand(bareNumber(text, units));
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
export function sameNumber(text: string, want: number, tol = 0, units: string[] = [], mistakes: number[] = []): boolean | null {
  const got = readNumber(text, units);
  if (got === null) return null;
  if (got === want) return true;
  // Nothing is near infinity: a gap measured against it would let every number pass.
  if (!Number.isFinite(got) || !Number.isFinite(want)) return false;
  // «ημ30» is a sine of 30 radians to a calculator, and ημ30° to everybody in the class.
  const degrees = inDegrees(text);
  if (degrees && sameNumber(degrees, want, tol, units)) return true;
  // «40.000» is forty to a computer and forty thousand in a Greek book: right when either is the answer.
  const thousands = /^([+-]?[1-9]\d{0,2})\.(\d{3})$/.exec(bareNumber(text, units).replace(/\s/g, ''));
  if (thousands && Math.abs(want) >= 1000 && sameNumber(thousands[1] + thousands[2], want, tol)) return true;
  const gap = Math.abs(got - want);
  if (gap <= 1e-9 * Math.max(1, Math.abs(want)) || gap <= tol * Math.abs(want)) return true;
  const digits = /^[^\d]*\d+[.,](\d+)[^\d]*$/.exec(tidy(text))?.[1].length ?? 0;
  // Rounding to two decimals is fine for 2,72 but not for 0,00001, nor when it is exactly what a usual mistake gives.
  return !mistakes.some((m) => Math.abs(got - m) <= 1e-9 * Math.max(1, Math.abs(m))) && digits >= 2 && gap <= 0.51 * 10 ** -digits && gap <= 0.05 * Math.abs(want);
}

/** An interval: ends and whether they belong. */
export type Span = [from: number, to: number, inFrom: boolean, inTo: boolean];

function cut(inside: string): [string, string] | null {
  const by = inside.includes(';') ? inside.split(';') : inside.split(/,\s+/).length === 2 ? inside.split(/,\s+/) : inside.split(',');
  return by.length === 2 ? [by[0], by[1]] : null;
}

const ALL: Span = [-Infinity, Infinity, false, false];
/** Everything but some points. */
const without = (pts: number[]): Span[] => {
  const ends = [-Infinity, ...new Set([...pts].sort((a, b) => a - b)), Infinity];
  return ends.slice(1).map((b, i) => [ends[i], b, false, false] as Span);
};
/** «1», «±2», «1 και 3», «1, 3»: the points left out. */
function points(text: string): number[] | null {
  const out: number[] = [];
  const by = text.includes(';') ? /;|\s+και\s+/ : /,\s/.test(text) ? /,\s+|\s+και\s+/ : /,|\s+και\s+/;
  for (const x of text.split(by).map((p) => p.trim().replace(/^\p{L}\s*≠\s*/u, '')).filter(Boolean)) {
    const v = readNumber(x.replace(/^±\s*/, ''));
    if (v === null || !Number.isFinite(v)) return null;
    out.push(v, ...(x.startsWith('±') ? [-v] : []));
  }
  return out.length ? out : null;
}
const both = (a: Span, b: Span): Span | null => {
  const from = Math.max(a[0], b[0]), to = Math.min(a[1], b[1]);
  const has = (s: Span, i: 0 | 1, at: number) => s[i] !== at || s[i + 2] === true;
  return from < to ? [from, to, has(a, 0, from) && has(b, 0, from), has(a, 1, to) && has(b, 1, to)] : null;
};
/** One inequality or a double one. */
function inequality(text: string): Span | null {
  const q = text.replace(/≤|=</g, '<=').replace(/≥|=>/g, '>=').trim();
  const two = /^(.+?)(<=?)\s*\p{L}\s*(<=?)(.+)$/iu.exec(q);
  if (two) {
    const a = readNumber(two[1]), b = readNumber(two[4]);
    return a === null || b === null || a >= b ? null : [a, b, two[2] === '<=' && Number.isFinite(a), two[3] === '<=' && Number.isFinite(b)];
  }
  // «2 < x» is «x > 2».
  const turned = /^([^<>=\p{L}]+)([<>]=?)\s*(\p{L})$/u.exec(q);
  if (turned) return inequality(`${turned[3]} ${turned[2].replace(/[<>]/, (c) => (c === '<' ? '>' : '<'))} ${turned[1]}`);
  const one = /^\p{L}\s*([<>]=?)(.+)$/iu.exec(q);
  const v = one && readNumber(one[2]);
  if (!one || v === null) return null;
  return one[1][0] === '<' ? [-Infinity, v, false, one[1] === '<='] : [v, Infinity, one[1] === '>=', false];
}
const NOTHING = /^(?:∅|\{\s*\}|κεν[όο](?: σ[ύυ]νολο)?|αδ[ύυ]νατη|καν[έε]να|καμ[ίι]α(?: λ[ύυ]ση| τιμ[ήη])?|πουθεν[άαa])$/i;
const EVERYTHING = /^(?:R|ℝ|ΙR|IR|\(\s*-∞\s*[,;]\s*\+?∞\s*\)|(?:για )?κ[άα]θε (?:\p{L}|πραγματικ[όο](?: αριθμ[όο])?|τιμ[ήη] του \p{L})(?:\s*∈\s*(?:R|ℝ|IR))?)$/iu;

/**
 * «(-∞, 1) ∪ (2, +∞)», «(-∞,1] και [3,+∞)», «R», «R*», «x > 2», «1 < x < 3», «x > 1 και x < 3», «x ≠ 1»,
 * «κενό». Null when it cannot be read. `odd` gets what is understood but not written so at school.
 */
export function readSet(text: string, odd?: Set<'infinity' | 'and'>): Span[] | null {
  const s = tidy(text).replace(/^(?:D[a-z_]*|\p{L})\s*(?:∈|\bin\b|=)\s*/iu, '').replace(/^στ[οα]\s+/i, '').replace(/[.;]$/, '').trim();
  if (!s) return null;
  if (EVERYTHING.test(s)) return [ALL];
  if (NOTHING.test(s)) return [];
  if (/^(?:R|ℝ|ΙR|IR)\s*\*$/i.test(s)) return without([0]);
  const holes = /^(?:R|ℝ|ΙR|IR)\s*(?:\\|-)\s*\{([^}]*)\}$/i.exec(s) ?? /^\p{L}\s*≠\s*(.+)$/iu.exec(s);
  if (holes) { const pts = points(holes[1]); return pts && without(pts); }
  const out: Span[] = [];
  for (const piece of s.split(/\s*(?:∪|\bU\b|\s+ή\s+|\s+η\s+|\s+or\s+)\s*/i).filter(Boolean)) {
    const parts = piece.split(/\s+και\s+/i).map((p) => p.replace(/[,.]$/, '').trim());
    if (parts.every((p) => /^[([]/.test(p))) {
      for (const p of parts) {
        const m = /^([([])(.+)([)\]])$/.exec(p);
        const ends = m && cut(m[2]);
        const a = ends && readNumber(ends[0]), b = ends && readNumber(ends[1]);
        if (!m || a === null || b === null || a >= b) return null;
        if ((m[1] === '[' && a === -Infinity) || (m[3] === ']' && b === Infinity)) odd?.add('infinity');
        out.push([a, b, m[1] === '[' && Number.isFinite(a), m[3] === ']' && Number.isFinite(b)]);
      }
      continue;
    }
    // «x > 1 και x < 3» is what holds for both.
    const each = parts.flatMap((p) => p.split(/;|,\s*(?=\p{L}\s*[<>≤≥=])/iu)).map(inequality);
    if (each.some((x) => !x)) return null;
    const all = (each as Span[]).reduce<Span | null>((a, x) => a && both(a, x), ALL);
    if (all) { out.push(all); continue; }
    // «x < 1 και x > 2»: no number does both, so «ή» was meant.
    odd?.add('and');
    out.push(...(each as Span[]));
  }
  return out.sort((a, b) => a[0] - b[0]);
}

/** (1, 2) ∪ [2, 3) is (1, 3). */
export const joined = (set: Span[]): Span[] => set.reduce<Span[]>((out, s) => {
  const last = out[out.length - 1];
  if (last && last[1] === s[0] && (last[3] || s[2])) out[out.length - 1] = [last[0], s[1], last[2], s[3]];
  else out.push(s);
  return out;
}, []);
// A stored paper has null where it had an infinity: JSON knows no other way.
export const wholeSet = (want: Span[]): Span[] => want.map((w) => [w[0] ?? -Infinity, w[1] ?? Infinity, w[2], w[3]]);
export const nearEnd = (a: number, b: number) => a === b || (Number.isFinite(b) && Math.abs(a - b) <= 6e-3 * Math.max(1, Math.abs(b)));

/** `loose`: the ends do not matter, as for where a continuous function increases. */
export function sameSet(text: string, want: Span[], loose: boolean): boolean | null {
  const read = readSet(text);
  if (!read) return null;
  const got = loose ? read : joined(read), w = wholeSet(want);
  return got.length === w.length && got.every((g, i) => nearEnd(g[0], w[i][0]) && nearEnd(g[1], w[i][1]) && (loose || (g[2] === w[i][2] && g[3] === w[i][3])));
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
  // «2,5 3,5» has decimal commas; «8,12,10» has commas between the numbers.
  const s = tidy(text), parts = s.split(/\d,?\s+[-+\d√]|;/.test(s) ? /[\s;]+|,\s+/ : /[\s;]+|,\s+|,(?=-?\d+(?:,|$))/).filter((x) => x && !bare.has(bareUnit(x))).map((x) => readNumber(x, units));
  return parts.length && parts.every((p) => p !== null) ? (parts as number[]) : null;
}
