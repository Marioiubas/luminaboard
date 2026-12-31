import { ATOMS, shellsOf } from '../../shared/diagram/exact';
import { latexToUnicode } from '../../shared/latexUnicode';
import { balance } from '../../shared/lab/chem';
import { AR, atoms, typed } from '../../shared/math/moles';
import type { RoomState, VoiceAction } from '../../shared/types';
import { currentAIContext } from '../aiContext';
import { elementIn } from './exactDrawing';
import { solveBare, solveExactly, type Solved, type SolveTask } from './exactSolve';
import { clean, leaves, numbersOf } from './exactWords';
import { sheetSaid } from './formulaSheets';
import { schoolAnswer } from './exactSchool';
import { dateAnswer } from './exactDates';
import { everydayAnswer, fractionSum } from './exactEveryday';
import { organiseStep } from './organiseStep';
import { spokenFormula, spokenPoint } from './spokenFormula';
import { foldedWithDigits } from './spokenNumbers';
import { convertUnits, findUnit } from './units';
import { convertUnitsStep, formatNumber } from './voiceToolEngines';

/**
 * Questions of every lesson with one right answer, that the app works out itself and at once: units, averages, divisors,
 * molar masses, electrons, today's date, a throw of the dice, and the exercises of exactSolve. A question is answered in
 * words; «γράψε …» puts it on the board. What is not read for certain is null, and goes to the AI.
 */
type Room = Pick<RoomState, 'language'>;
const PLEASE = /^(?:(?:lumina|λουμινα|παρακαλω|please|μπορεισ να|can you|could you|για|ελα|hey) )+/;
const WRITE = /^(?:γραψ(?:ε|εισ|τε)|βαλε|σημειωσε|write|put|note)(?: (?:μου|μασ|τουσ|me|us))? /;
const ASK = /^(?:βρεσ|βρειτε|υπολογισε|υπολογισ(?:εισ|τε)|πεσ|πειτε|δωσε|δειξε|εξηγησε|ποι(?:οσ|α|ο|οι|εσ)(?: ειναι)?|ποσ(?:ο|η|οσ)(?: ειναι| κανει)?|τι ειναι|find|calculate|work out|compute|tell|give|show|what(?:'s| is| are)?|what)(?: (?:μου|μασ|me|us))? /;
const BOARD = /(?: (?:στον|στο) πινακα| στη διαφανεια| on (?:the )?board| on the slide)$/;
const w = (s: string) => new RegExp(`(?<![\\p{L}\\d])(?:${s})(?![\\p{L}\\d])`, 'gu');
const THE = '(?:(?:ο|η|το|τον|την|τη|τησ|του|των|τα|τισ|οι|the|a|an) )?';

export interface Heard { t: string; raw: string; write: boolean; el: boolean }
/** «Μέσος όρος: … = 13» said, or the same line typeset. */
export const give = (h: Heard, latex: string, label?: string, after = ''): VoiceAction =>
  h.write ? { kind: 'write_formula', text: h.raw.slice(0, 200), latex, ...(label ? { label } : {}) } : { kind: 'answer', reply: `${label ? `${label}: ` : ''}${latexToUnicode(latex)}${after}` };
const shown = (n: number, el: boolean) => formatNumber(n, el).latex;

// ---------------------------------------------------------------- units

const VALUE = '(-?\\d+(?:\\.\\d+)?|ενα|μια|εναν|one|an?)';
const UNITS: Array<[RegExp, (m: RegExpExecArray) => [string, string, string]]> = [
  [new RegExp(`^(?:(?:μετατρεψ|μετετρεψ|κανε|γυρισε|convert|change|turn)\\S*(?: μου| μασ)? )?(?:τα |τουσ |τισ |το |the )?${VALUE} ?(.+?) (?:σε|to|into|in) (.+)$`), (m) => [m[1], m[2], m[3]]],
  [new RegExp(`^(?:ποσ(?:α|οι|εσ|ουσ|ο)|how many|how much) (.+?) (?:ειναι|κανουν|εχουν|εχει|κανει|are|is|make)(?: there| they)?(?: in)? (?:τα |οι |το |η |σε )?${VALUE} ?(.+)$`), (m) => [m[2], m[3], m[1]]],
];
function units(h: Heard, room: Room): VoiceAction | null {
  const t = h.t.replace(/^(?:ποσο (?:ειναι|κανουν|κανει)|how much is|what is|what's) /, '').replace(/(?<!\p{L})(?:μειον|πλην|minus) (?=\d)/gu, '-');
  for (const [re, of] of UNITS) {
    const m = re.exec(t);
    if (!m) continue;
    const [value, from, to] = of(m), v = /\d/.test(value) ? Number(value) : 1;
    if (!findUnit(from) || !findUnit(to) || 'error' in convertUnits(v, from, to)) continue;
    const step = convertUnitsStep({ kind: 'convert_units', value: v, fromUnit: from, toUnit: to, onBoard: h.write }, room as RoomState);
    return step.kind === 'none' ? null : step;
  }
  return null;
}

// ---------------------------------------------------------------- statistics

export type Stat = 'mean' | 'median' | 'mode' | 'range' | 'sd' | 'variance' | 'sum' | 'sort';
const STATS: Array<[Stat, RegExp]> = [
  ['mean', w('μεσο(?:σ|υ)? ορο(?:σ|υ)?|μεση(?:σ)? τιμη(?:σ)?|αριθμητικο(?:σ)? μεσο(?:σ)?|mean|average')],
  ['median', w('διαμεσο(?:σ|υ)?|median')],
  ['mode', w('επικρατουσα(?:σ)? τιμη|mode')],
  ['range', w('ευροσ|range')],
  ['sd', w('τυπικη(?:σ)? αποκλιση(?:σ)?|standard deviation')],
  ['variance', w('διακυμανση(?:σ)?|διασπορα(?:σ)?|variance')],
  ['sum', w('αθροισμα|sum')],
];
function statistics(h: Heard): VoiceAction | null {
  const what = STATS.filter(([, re]) => { re.lastIndex = 0; return re.test(h.t); });
  if (what.length !== 1) return null;
  const [stat, re] = what[0], { list, rest } = numbersOf(h.raw);
  if (list.length < (stat === 'sum' ? 3 : 2) || list.length > 40) return null;
  const known = w('αριθμ(?:ων|ουσ|οι)|τιμ(?:ων|εσ)|βαθμ(?:ων|ουσ|οι)|παρατηρησ(?:εων|εισ)|δεδομεν(?:ων|α)|numbers?|values?|marks|grades|data|set|ειναι|ποια|ποιοσ|ποιο|what|is|s|τι|write|find|βρεσ|υπολογισε|calculate|work|out|γραψε|πεσ|give|tell|show|δωσε|δειξε|μου|μασ|me|us|lumina|λουμινα|board|παρακαλω|please');
  if (leaves(rest, re, known).length) return null;
  return statFor(h, stat, list);
}
/** One statistic of these numbers, with how it comes out. */
export function statFor(h: Heard, stat: Stat, list: number[]): VoiceAction | null {
  const { el } = h, n = list.length, f = (x: number) => shown(x, el), sum = list.reduce((a, b) => a + b, 0), mean = sum / n;
  // Too many to write one by one: their sum.
  const many = n > 12;
  const plus = (xs: string[]) => xs.join(' + '), signed = (x: number) => (x < 0 ? `(${f(x)})` : f(x));
  const sorted = [...list].sort((a, b) => a - b), row = sorted.map(f).join(',\\ ');
  const about = (x: number) => (Math.abs(x * 100 - Math.round(x * 100)) < 1e-9 ? `= ${f(x)}` : `\\approx ${f(Math.round(x * 100) / 100)}`);
  switch (stat) {
    case 'sum': return give(h, many ? `\\Sigma = ${f(sum)}` : `${plus(list.map(signed))} = ${f(sum)}`, el ? 'Άθροισμα' : 'Sum');
    case 'mean': return give(h, `\\bar{x} = \\frac{${many ? f(sum) : plus(list.map(signed))}}{${n}} ${about(mean)}`.replace(/^\\bar\{x\}/, h.write ? '\\bar{x}' : 'x̄'), el ? 'Μέση τιμή' : 'Mean');
    case 'range': return give(h, `R = ${signed(sorted[n - 1])} - ${signed(sorted[0])} = ${f(sorted[n - 1] - sorted[0])}`, el ? 'Εύρος' : 'Range');
    case 'median': {
      const [a, b] = [sorted[Math.ceil(n / 2) - 1], sorted[Math.floor(n / 2)]], m = (a + b) / 2;
      return give(h, `${many ? '' : `${row}${h.write ? '\\quad ' : ';\\ '}`}\\delta = ${n % 2 ? f(m) : `\\frac{${f(a)} + ${signed(b)}}{2} = ${f(m)}`}`.replace('\\delta', el ? '\\delta' : 'M'), el ? 'Διάμεσος' : 'Median');
    }
    case 'mode': {
      const times = new Map<number, number>();
      for (const x of list) times.set(x, (times.get(x) ?? 0) + 1);
      const most = Math.max(...times.values()), top = [...times].filter(([, k]) => k === most).map(([x]) => x).sort((a, b) => a - b);
      if (most === 1) return { kind: 'answer', reply: el ? 'Δεν υπάρχει επικρατούσα τιμή: κάθε τιμή εμφανίζεται μία φορά.' : 'There is no mode: every value appears once.' };
      return give(h, `M_0 = ${top.map(f).join(',\\ ')}`, el ? 'Επικρατούσα τιμή' : 'Mode');
    }
    default: {
      // As the school book has it: the squares are divided by ν, not by ν − 1.
      const v = list.reduce((s, x) => s + (x - mean) ** 2, 0) / n, whole = Math.abs(mean * 100 - Math.round(mean * 100)) < 1e-9;
      const sq = whole && n <= 8 ? `s^2 = \\frac{${plus(list.map((x) => `(${f(x)} - ${signed(mean)})^2`))}}{${n}} ${about(v)}` : `s^2 ${about(v)}`;
      const label = stat === 'sd' ? (el ? 'Τυπική απόκλιση' : 'Standard deviation') : el ? 'Διακύμανση' : 'Variance';
      const how = el ? ' (με διαίρεση διά ν)' : ' (divided by n)';
      if (stat === 'variance') return h.write ? give(h, sq, label) : { kind: 'answer', reply: `${label}: s² ${latexToUnicode(about(v))}${how}` };
      return h.write ? give(h, `\\begin{aligned} ${sq.replace('=', '&=').replace(/^s\^2 \\approx/, 's^2 &\\approx')} \\\\ s &= \\sqrt{s^2} ${about(Math.sqrt(v))} \\end{aligned}`, label) : { kind: 'answer', reply: `${label}: s ${latexToUnicode(about(Math.sqrt(v)))}${how}` };
    }
  }
}

/** The words of a sentence, and whether they are to be written. */
export function heard(raw: string, room: Room): Heard {
  const el = (currentAIContext()?.language ?? room.language) !== 'en', all = clean(raw).replace(PLEASE, ''), bare = all.replace(BOARD, '');
  return { t: bare, raw: raw.trim(), write: BOARD.test(all) || WRITE.test(bare), el };
}

const FREQUENCIES = /^(?:κανε|φτιαξε|γραψε|δειξε|βαλε|βρεσ|σχεδιασε|make|write|show|draw|create)(?: (?:μου|μασ|me|us))? (?:εναν? |τον |a |the )?(?:πινακα (?:των )?(?:κατανομησ )?συχνοτητων|frequency (?:distribution )?table)(?= |$)/;
/** «Κάνε πίνακα συχνοτήτων για 12, 15, 15, 18, 20»: values, frequencies, relative and cumulative ones. */
function frequencies(raw: string, room: Room, el: boolean): VoiceAction | null {
  const said = clean(raw).replace(PLEASE, ''), m = FREQUENCIES.exec(said);
  if (!m) return null;
  const { list, rest } = numbersOf(raw), known = w('αριθμ(?:ων|ουσ)|μαθητ(?:ων|εσ)|ταξησ|τμηματοσ|students|class|τιμ(?:ων|εσ)|βαθμ(?:ων|ουσ|οι)|παρατηρησ(?:εων|εισ)|δεδομεν(?:ων|α)|numbers?|values?|marks|grades|data|κανε|φτιαξε|γραψε|δειξε|βρεσ|σχεδιασε|make|write|draw|create|lumina|λουμινα|πινακα|των|κατανομησ|συχνοτητων|frequency|distribution|table');
  if (list.length < 3 || list.length > 60 || leaves(rest, known).length) return null;
  const values = [...new Set(list)].sort((a, b) => a - b), n = list.length, f = (x: number) => String(Math.round(x * 100) / 100).replace('.', el ? ',' : '.');
  if (values.length > 12) return null;
  let sum = 0;
  const rows = values.map((v) => { const k = list.filter((x) => x === v).length; sum += k; return `${f(v)} | ${k} | ${f((100 * k) / n)} | ${sum}`; });
  const step = organiseStep({ kind: 'organise', layout: 'table', title: el ? 'Πίνακας συχνοτήτων' : 'Frequency table', columns: el ? ['Τιμή xᵢ', 'Συχνότητα νᵢ', 'Σχετική fᵢ %', 'Αθροιστική Νᵢ'] : ['Value x', 'Frequency', 'Relative %', 'Cumulative'], rows: [...rows, `${el ? 'Σύνολο' : 'Total'} | ${n} | 100 | –`] }, room as RoomState);
  return step.kind === 'organise' ? step : null;
}

// ---------------------------------------------------------------- whole numbers

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
function primesOf(n: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let p = 2; p * p <= n; p += p === 2 ? 1 : 2) { let k = 0; while (n % p === 0) { n /= p; k++; } if (k) out.push([p, k]); }
  if (n > 1) out.push([n, 1]);
  return out;
}
const product = (ps: Array<[number, number]>) => ps.map(([p, k]) => (k > 1 ? `${p}^{${k}}` : String(p))).join(' \\cdot ');
const GCD = 'μ ?κ ?δ|μεγιστο(?:σ|υ)? κοινο(?:σ|υ)? διαιρετη(?:σ)?|gcd|hcf|gcf|(?:greatest|highest) common (?:divisor|factor)', LCM = 'ε ?κ ?π|ελαχιστο(?:υ)? κοινο(?:υ)? πολλαπλασιο(?:υ)?|lcm|(?:least|lowest) common multiple';
const PRIMES = '(?:γινομενο )?πρωτ(?:ουσ|ων) παραγοντ(?:εσ|ων)|prime factors?|primes|(?:a )?product of primes|prime factori[sz]ation';
function whole(h: Heard): VoiceAction | null {
  const { el, t } = h;
  let m = new RegExp(`^${THE}(${GCD}|${LCM}) (?:του |των |τησ |of |αναμεσα στο |between )?(?:αριθμων |numbers )?(.+)$`, 'u').exec(t);
  if (m) {
    const { list, rest } = numbersOf(m[2]);
    if (list.length < 2 || list.length > 6 || leaves(rest).length || !list.every((n) => Number.isInteger(n) && n > 0 && n < 1e6)) return null;
    const least = new RegExp(`^(?:${LCM})$`, 'u').test(m[1]), v = list.reduce((a, b) => (least ? (a / gcd(a, b)) * b : gcd(a, b)));
    if (v > 1e12) return null;
    const name = el ? (least ? 'ΕΚΠ' : 'ΜΚΔ') : least ? 'LCM' : 'GCD', head = `\\text{${name}}(${list.join(',\\ ')}) = ${v}`;
    return h.write ? { kind: 'write_formula', text: h.raw, latex: `\\begin{aligned} ${list.map((n) => `${n} &= ${n === 1 ? '1' : product(primesOf(n))}`).join(' \\\\ ')} \\\\ ${head.replace(' = ', ' &= ')} \\end{aligned}` } : { kind: 'answer', reply: latexToUnicode(head) };
  }
  m = new RegExp(`^(?:αναλυσ(?:ε|τε)(?: μου| μασ)?|factor(?:i[sz]e)?|break|write|γραψε) (?:το |τον αριθμο |τον |the number )?(\\d{1,12}) (?:σε|ωσ|into|in|as|to) (?:${PRIMES})$`, 'u').exec(t) ??
    new RegExp(`^${THE}(?:αναλυση του |αναλυση σε )?(?:${PRIMES})(?: (?:αναλυση))? (?:του|of) (\\d{1,12})$`, 'u').exec(t) ?? /^(?:factor(?:i[sz]e)?|παραγοντοποιησε) (?:το |the number )?(\d{1,12})$/.exec(t);
  if (m) {
    const n = Number(m[1]);
    if (n < 2) return null;
    const ps = primesOf(n);
    if (ps.length === 1 && ps[0][1] === 1) return { kind: 'answer', reply: el ? `Ο ${n} είναι πρώτος: διαιρείται μόνο με το 1 και τον εαυτό του.` : `${n} is prime: only 1 and itself divide it.` };
    return { kind: 'write_formula', text: h.raw, latex: `${n} = ${product(ps)}`, label: el ? 'Πρώτοι παράγοντες' : 'Prime factors' };
  }
  m = /^(?:ειναι )?(?:ο |το )?(?:αριθμοσ )?(\d{1,12}) (?:ειναι )?(?:ενασ )?πρωτοσ(?: αριθμοσ)?$/.exec(t) ?? /^ειναι πρωτοσ(?: αριθμοσ)?(?: ο| το)?(?: αριθμοσ)? (\d{1,12})$/.exec(t) ?? /^is (?:the number )?(\d{1,12}) (?:a )?prime(?: number)?$/.exec(t);
  if (m) {
    const n = Number(m[1]), ps = primesOf(n), prime = ps.length === 1 && ps[0][1] === 1;
    if (n < 2) return { kind: 'answer', reply: el ? `Όχι, ο ${n} δεν είναι πρώτος: οι πρώτοι αρχίζουν από το 2.` : `No, ${n} is not prime: the primes start at 2.` };
    return { kind: 'answer', reply: prime ? (el ? `Ναι, ο ${n} είναι πρώτος.` : `Yes, ${n} is prime.`) : `${el ? `Όχι, ο ${n} δεν είναι πρώτος` : `No, ${n} is not prime`}: ${n} = ${latexToUnicode(product(ps))}.` };
  }
  m = /^(?:ολουσ |all )?(?:τουσ |οι |the )?(?:διαιρετεσ|divisors|factors) (?:του|of) (\d{1,7})$/.exec(t);
  if (!m) return null;
  const n = Number(m[1]), all: number[] = [];
  for (let k = 1; k * k <= n; k++) if (n % k === 0) { all.push(k); if (k * k !== n) all.push(n / k); }
  if (!n || all.length > 40) return null;
  return give(h, `${n}:\\ ${all.sort((a, b) => a - b).join(',\\ ')}`, el ? 'Διαιρέτες' : 'Divisors');
}

// ---------------------------------------------------------------- chemistry

/** Compounds a lesson calls by name; organic ones are read by moles.ts. */
const COMPOUNDS: Array<[string, string]> = [
  ['νερ(?:ο|ου)|water', 'H2O'], ['διοξειδι(?:ο|ου) του ανθρακα|carbon dioxide', 'CO2'], ['μονοξειδι(?:ο|ου) του ανθρακα|carbon monoxide', 'CO'], ['θειικ(?:ο|ου) οξ(?:υ|εοσ)|sulph?uric acid|sulfuric acid', 'H2SO4'],
  ['νιτρικ(?:ο|ου) οξ(?:υ|εοσ)|nitric acid', 'HNO3'], ['υδροχλωρικ(?:ο|ου) οξ(?:υ|εοσ)|υδροχλωρι(?:ο|ου)|hydrochloric acid|hydrogen chloride', 'HCl'], ['φωσφορικ(?:ο|ου) οξ(?:υ|εοσ)|phosphoric acid', 'H3PO4'],
  ['οξικ(?:ο|ου) οξ(?:υ|εοσ)|αιθανικ(?:ο|ου) οξ(?:υ|εοσ)|acetic acid', 'CH3COOH'], ['ανθρακικ(?:ο|ου) οξ(?:υ|εοσ)|carbonic acid', 'H2CO3'], ['υδροξειδι(?:ο|ου) του νατριου|καυστικ(?:ο|ου) νατρι(?:ο|ου)|sodium hydroxide', 'NaOH'],
  ['υδροξειδι(?:ο|ου) του καλιου|potassium hydroxide', 'KOH'], ['υδροξειδι(?:ο|ου) του ασβεστιου|calcium hydroxide', 'Ca(OH)2'], ['χλωριουχ(?:ο|ου) νατρι(?:ο|ου)|αλατι(?:ου)?|sodium chloride|(?:table )?salt', 'NaCl'],
  ['χλωριουχ(?:ο|ου) καλι(?:ο|ου)|potassium chloride', 'KCl'], ['ανθρακικ(?:ο|ου) ασβεστι(?:ο|ου)|calcium carbonate', 'CaCO3'], ['ανθρακικ(?:ο|ου) νατρι(?:ο|ου)|sodium carbonate', 'Na2CO3'], ['οξειδι(?:ο|ου) του ασβεστιου|calcium oxide', 'CaO'],
  ['οξειδι(?:ο|ου) του μαγνησιου|magnesium oxide', 'MgO'], ['θειικ(?:οσ|ου) χαλκ(?:οσ|ου)|copper sul(?:f|ph)ate', 'CuSO4'], ['υπερμαγγανικ(?:ο|ου) καλι(?:ο|ου)|potassium permanganate', 'KMnO4'], ['αμμωνι(?:α|ασ)|ammonia', 'NH3'],
  ['ethane', 'C2H6'], ['propane', 'C3H8'], ['butane', 'C4H10'], ['ethene|ethylene', 'C2H4'], ['propene', 'C3H6'], ['ethyne|acetylene', 'C2H2'], ['methanol', 'CH3OH'], ['benzene', 'C6H6'], ['octane', 'C8H18'],
  ['μεθανι(?:ο|ου)|methane', 'CH4'], ['γλυκοζη(?:σ)?|glucose', 'C6H12O6'], ['αιθανολη(?:σ)?|ethanol', 'C2H5OH'], ['υπεροξειδι(?:ο|ου) του υδρογονου|οξυζενε|hydrogen peroxide', 'H2O2'], ['διοξειδι(?:ο|ου) του θειου|sul(?:f|ph)ur dioxide', 'SO2'], ['οζοντοσ|οζον|ozone', 'O3'],
];
const PAIRS: Record<number, string> = { 1: 'H2', 7: 'N2', 8: 'O2', 9: 'F2', 17: 'Cl2', 35: 'Br2' };
const mathrm = (f: string) => `\\mathrm{${f.replace(/(\d+)/g, '_{$1}')}}`;
const FORMULA = /(?<![\p{L}\d])(?:[A-Z][a-z]?\d*|\((?:[A-Z][a-z]?\d*)+\)\d*)+(?![\p{L}\d])/u;
export function compoundIn(h: Heard, said: string): string | null {
  const typedHere = [...h.raw.replace(/[₀-₉]/g, (c) => c.normalize('NFKC')).matchAll(new RegExp(FORMULA.source, 'gu'))].filter((m) => atoms(m[0]));
  for (const f of typedHere.slice(-1)) {
    // The brackets of Ca(OH)₂ are gone from the folded words.
    const word = new RegExp(`(?<![\\p{L}\\d])${f[0].toLowerCase().replace(/[()]+/g, ' ').trim().split(/\s+/).join('\\s*')}(?![\\p{L}\\d])`, 'u'), low2 = said.replace(/[₀-₉]/g, (c) => c.normalize('NFKC'));
    if (word.test(low2)) return leaves(low2.replace(word, ' ')).length ? null : f[0];
  }
  for (const [source, formula] of COMPOUNDS) if (w(source).test(said)) return leaves(said, w(source)).length ? null : formula;
  const one = elementIn(said);
  if (one) return leaves(one.rest, w('μορι(?:ο|ου)|molecule|gas|αερι(?:ο|ου)')).length ? null : PAIRS[one.z] ?? null;
  const organic = typed(said).trim().replace(/^(?:του|τησ|of) /, '');
  return /^[A-Z][A-Za-z\d()]*$/.test(organic) && atoms(organic) ? organic : null;
}
const FILL: Array<[string, number]> = [['1s', 2], ['2s', 2], ['2p', 6], ['3s', 2], ['3p', 6], ['4s', 2], ['3d', 10], ['4p', 6]];
/** 1s² 2s² 2p⁶ …, with 3d before 4s as the book writes it; chromium and copper keep one electron in 4s. */
export function subshells(z: number): string {
  const has: Record<string, number> = {};
  let left = z;
  for (const [name, most] of FILL) { const k = Math.min(left, most); if (k > 0) has[name] = k; left -= k; }
  if (z === 24 || z === 29) { has['4s'] = 1; has['3d'] = z === 24 ? 5 : 10; }
  return ['1s', '2s', '2p', '3s', '3p', '3d', '4s', '4p'].filter((s) => has[s]).map((s) => `${s}^{${has[s]}}`).join('\\,');
}
function chemistry(h: Heard): VoiceAction | null {
  const { el, t } = h;
  let m = /^(?:την |η |το |τη |the )?(?:σχετικη )?(?:(?:γραμμο)?μοριακη(?:σ)? μαζα|μοριακο βαροσ|γραμμομοριακη μαζα|mr|molar mass|(?:relative )?(?:molecular|formula) (?:mass|weight))(?: mr)? (?:του |τησ |of )?(.+)$/.exec(t);
  if (m) {
    const f = compoundIn(h, m[1]), a = f && atoms(f);
    if (!f || !a) return null;
    const parts = Object.entries(a), total = parts.reduce((s, [e, k]) => s + AR[e] * k, 0), molar = /γραμμο|molar/.test(t);
    const sum = parts.length === 1 && parts[0][1] === 1 ? '' : `${parts.map(([e, k]) => `${k > 1 ? `${k} \\cdot ` : ''}${shown(AR[e], el)}`).join(' + ')} = `;
    return give(h, `M_r(${mathrm(f)}) = ${sum}${shown(total, el)}${molar ? `,\\quad M = ${shown(total, el)}\\ \\mathrm{g/mol}` : ''}`);
  }
  m = /^(?:την |η |τη |the )?(?:σχετικη )?(?:ατομικη(?:σ)? μαζα|ατομικο βαροσ|ar|(?:relative )?atomic (?:mass|weight))(?: ar)? (?:του |τησ |of )?(.+)$/.exec(t);
  const atom = (said: string) => { const one = elementIn(said); return one && !leaves(one.rest, w('ατομο(?:υ)?|στοιχειο(?:υ)?|atom|element|ουδετερο(?:υ)?|neutral')).length ? one.z : null; };
  if (m) {
    const z = atom(m[1]), s = z && ATOMS[z - 1][0];
    return s && s in AR ? give(h, `A_r(\\mathrm{${s}}) ${Number.isInteger(AR[s]) ? '\\approx' : '='} ${shown(AR[s], el)}`, ATOMS[z! - 1][el ? 1 : 2]) : null;
  }
  m = /^(?:τον |ο |the )?(?:ατομικο(?:σ|ν)? αριθμο(?:σ|ν)?|atomic number) (?:του |τησ |of )?(.+)$/.exec(t);
  if (m) { const z = atom(m[1]); return z ? give(h, `Z = ${z}\\ (\\mathrm{${ATOMS[z - 1][0]}})`, ATOMS[z - 1][el ? 1 : 2]) : null; }
  m = /^(?:ποσα |τα |how many |number of |the number of )?(?:ηλεκτρονια σθενουσ|εξωτερικα ηλεκτρονια|valence electrons|outer electrons) (?:εχει |του |τησ |στο |does |in |of |has )?(.+?)(?: have| εχει)?$/.exec(t);
  if (m) {
    const z = atom(m[1]);
    // Between scandium and zinc the word means different things in different books.
    if (!z || (z > 20 && z < 31)) return null;
    const s = shellsOf(z), k = s[s.length - 1];
    const row = s.map((n, i) => `\\mathrm{${'KLMN'[i]}}(${n})`).join('\\ ');
    return h.write ? give(h, `{}_{${z}}\\mathrm{${ATOMS[z - 1][0]}}:\\ ${row}`, el ? 'Ηλεκτρόνια σθένους' : 'Valence electrons') : { kind: 'answer', reply: el ? `${ATOMS[z - 1][1]} (Z = ${z}): ${latexToUnicode(row)}, άρα ${k} ${k === 1 ? 'ηλεκτρόνιο' : 'ηλεκτρόνια'} σθένους` : `${ATOMS[z - 1][2]} (Z = ${z}): ${latexToUnicode(row)}, so ${k} valence electron${k === 1 ? '' : 's'}` };
  }
  // «Δείξε την ηλεκτρονιακή κατανομή» is the drawing with the shells.
  m = /^(?:την |η |τη |the )?(?:ηλεκτρονιακη(?:σ)? (?:κατανομη|δομη|διαμορφωση)|κατανομη(?: των)? ηλεκτρονιων|electron(?:ic)? (?:configuration|arrangement|structure)|electron shells)(?: (?:σε στιβαδεσ|σε υποστιβαδεσ))? (?:του |τησ |για το |of |for )?(.+)$/.exec(/^(?:δειξε|show)(?!\p{L})/u.test(clean(h.raw).replace(PLEASE, '')) ? '' : t);
  if (m) {
    const z = atom(m[1]);
    if (!z) return null;
    const row = shellsOf(z).map((n, i) => `\\mathrm{${'KLMN'[i]}}(${n})`).join('\\ ');
    return give(h, `{}_{${z}}\\mathrm{${ATOMS[z - 1][0]}}:\\ ${subshells(z)}\\quad ${row}`, h.write ? (el ? 'Ηλεκτρονιακή κατανομή' : 'Electron configuration') : undefined);
  }
  return reaction(h);
}
/** «ισοστάθμισε H2 + O2 -> H2O», as typed: the smallest whole numbers. */
function reaction(h: Heard): VoiceAction | null {
  const m = /^\s*(?:(?:lumina|λούμινα|λουμινα)[,\s]+)?(?:ισοστ[αά]θμισ\S*|(?:συμπλ[ηή]ρωσε|βρες) τους συντελεστ[εέ]ς|balance)\s+(?:(?:την|της|τη|στην|the)\s+)?(?:(?:χημικ[ηή]\s+)?(?:αντ[ιί]δραση|εξ[ιί]σωση)|(?:chemical\s+)?(?:reaction|equation))?\s*:?\s*(.+)$/iu.exec(h.raw);
  if (!m) return null;
  const [l, r, more] = m[1].replace(/[₀-₉]/g, (c) => c.normalize('NFKC')).replace(/[.;!?]+$/, '').split(/\s*(?:→|⟶|->|-->|=>|=|⇌|<->|δίνει|gives)\s*/);
  if (!l || !r || more !== undefined) return null;
  const side = (s: string) => s.split(/\s*\+\s*/).map((x) => x.trim().replace(/^\d+\s*(?=[A-Z(])/, '')), [a, b] = [side(l), side(r)];
  if (![...a, ...b].every((x) => new RegExp(`^${FORMULA.source}$`, 'u').test(x) && atoms(x))) return null;
  const k = balance(a, b);
  if (!k || k.some((n) => n < 1)) return null;
  const line = (xs: string[], from: number) => xs.map((x, i) => `${k[from + i] > 1 ? k[from + i] : ''}${mathrm(x)}`).join(' + ');
  return { kind: 'write_formula', text: h.raw, latex: `${line(a, 0)} \\rightarrow ${line(b, a.length)}`, label: h.el ? 'Ισοσταθμισμένη αντίδραση' : 'Balanced equation' };
}

// ---------------------------------------------------------------- the date, dice, the board's own tools

/** Render's clock is UTC; the school is in Greece. */
export const todaySaid = (el: boolean, now = new Date()): string =>
  now.toLocaleDateString(el ? 'el-GR' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Athens' });
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const CORNER = /^(.+?) (?:(?:πανω|κατω) (?:δεξια|αριστερα)|(?:in|at) the (?:top|bottom) (?:left|right)(?: corner)?)$/;
const DATE = /^(?:την |τη |τι |ποια ειναι η |the |what is |what's )?(?:(?:σημερινη |today's |todays )?(?:ημερομηνια|date)(?: (?:σημερα|εχουμε|εχουμε σημερα|today|is it|is it today|of today))?|(?:μερα|ημερα|day) (?:ειναι |εχουμε |is it )?(?:σημερα|today))$/;
const N = '(\\d+|ενα|εναν|μια|το|τα|δυο|a|an|one|the|two)', count = (s?: string) => (s && /^\d+$/.test(s) ? Number(s) : /^(?:δυο|two|τα)$/.test(s ?? '') ? 2 : 1);
const THROW = '(?:ριξ(?:ε|εισ|τε)|πεταξ(?:ε|τε)|στριψ(?:ε|τε)|κορωνα|roll|throw|toss|flip)(?: (?:μου|μασ|me|us))?';
const DICE = new RegExp(`^${THROW} ${N} (?:ζαρι(?:α)?|dice|die)(?: (\\d+) (?:φορεσ|times))?$`), COIN = new RegExp(`^${THROW} ${N} (?:νομισμα(?:τα)?|κερμα(?:τα)?|coins?)(?: (\\d+) (?:φορεσ|times))?$`);
const PICK = /^(?:(?:κληρωσε|τραβηξε|draw|διαλεξε|επιλεξε|πεσ|δωσε|βγαλε|pick|choose|give|tell|generate)(?: (?:μου|μασ|me|us))? )?(?:εναν? |a |an )?(?:τυχαιο |random )?(?:αριθμο|number) (?:απο|αναμεσα στο|μεταξυ|from|between)(?: το)? (-?\d+) (?:μεχρι|εωσ|ωσ|στο|και|to|and|up to)(?: και)?(?: το)? (-?\d+)$/;
const OPEN = '(?:ανοιξε|δειξε|βαλε|φερε|εμφανισε|θελω|open|show|put|bring|get)(?: (?:μου|μασ|me|us))?', SHUT = '(?:κλεισε|βγαλε|μαζεψε|κρυψε|παρε|close|remove|hide|put away)(?: (?:μου|μασ))?';
const ART = '(?:τον |την |τη |το |εναν? |μια |ενα |the |a |an )?', ON = '(?: (?:στον πινακα|εδω|on the board|here|up))?';
const CARDS: Array<[string, NonNullable<VoiceAction['tool']>]> = [
  ['περιοδικο(?:σ)? πινακα(?:σ)?|periodic table', 'periodic_table'], ['(?:επιστημονικη )?αριθμομηχανη|κομπιουτερακι|(?:scientific )?calculator', 'scientific_calculator'], ['μετατροπεα(?:σ)?(?: μοναδων)?|unit converter', 'unit_converter'],
];
/** The tool card some words name («αριθμομηχανή», "the periodic table"), without its article. */
export const toolSaid = (words: string): NonNullable<VoiceAction['tool']> | null => CARDS.find(([name]) => new RegExp(`^(?:${name})$`).test(words))?.[1] ?? null;
const LAID: Array<[string, NonNullable<VoiceAction['tool']>]> = [['χαρακα(?:κι)?|κανονα|ruler', 'ruler'], ['μοιρογνωμονιο|protractor', 'protractor'], ['διαβητη|(?:pair of )?compass(?:es)?', 'compass']];
const BACK: Array<[string, NonNullable<VoiceAction['background']>]> = [
  ['τετραγωνακια|τετραγωνισμενο(?: φοντο| χαρτι)?|πλεγμα|(?:a )?grid', 'grid'], ['γραμμεσ τετραδιου|ριγεσ|lined paper', 'lined'], ['(?:εναν? )?(?:μαυροπινακα|(?:μαυρο|πρασινο|σκουρο) (?:φοντο|πινακα))|chalkboard|blackboard|(?:a )?(?:black|dark) background', 'chalkboard'], ['κουκκιδεσ|κουκιδεσ|dots', 'dots'], ['(?:λευκο|ασπρο|κενο) φοντο|(?:a )?(?:white|plain|blank) background', 'white'],
];
const PAINT = /^(?:κανε|βαψε|γυρισε|αλλαξε|βαλε|make|turn|change|set) (?:τον πινακα|το φοντο|τη διαφανεια|the (?:board|background|slide)) (?:σε |to |into )?(μαυροπινακα|μαυρο|μαυρη|μαυρα|ασπρο|ασπρη|λευκο|λευκη|(?:με )?τετραγωνακια|κουκ?κιδεσ|γραμμεσ|ριγεσ|κενο|κενη|καθαρο|black|white|(?:a )?grid|squares|graph paper|dots|dotted|lines|lined|lined paper|blank|plain|empty)$/;
function tools(h: Heard): VoiceAction | null {
  const { t } = h;
  let m = DICE.exec(t);
  if (m) { const [n, k] = [count(m[1]), count(m[2])]; return n >= 1 && n <= 12 && k <= 10000 ? { kind: 'chance', chance: 'dice', count: n, ...(m[2] ? { times: k } : {}) } : null; }
  m = COIN.exec(t);
  if (m) { const n = count(m[1]) * count(m[2]); return n >= 1 && n <= 10000 ? { kind: 'chance', chance: 'coin', count: n } : null; }
  m = PICK.exec(t);
  if (m) { const [a, b] = [Number(m[1]), Number(m[2])]; return a < b && b <= 1e6 && a >= -1e6 ? { kind: 'chance', chance: 'number', from: a, to: b } : null; }
  if (/^(?:draw|sketch|σχεδιασε|ζωγραφισε|φτιαξε)(?: (?:μου|μασ|me|us))? (?:the |τον )?(?:periodic table(?: of (?:the )?elements)?|περιοδικο πινακα(?: των (?:χημικων )?στοιχειων)?)$/.test(t)) return { kind: 'open_tool', tool: 'periodic_table' };
  m = PAINT.exec(t);
  if (m) return { kind: 'set_background', background: /μαυρ|black/.test(m[1]) ? 'chalkboard' : /τετραγ|grid|squares|graph/.test(m[1]) ? 'grid' : /κουκ|dot/.test(m[1]) ? 'dots' : /γραμμ|ριγ|line/.test(m[1]) ? 'lined' : 'white' };
  for (const [list, kind] of [[CARDS, 'open_tool'], [LAID, 'instrument']] as const) for (const [name, tool] of list) {
    if (new RegExp(`^${OPEN} ${ART}(?:${name})${ON}$`).test(t)) return { kind, tool } as VoiceAction;
    if (new RegExp(`^${SHUT} ${ART}(?:${name})(?: απο τον πινακα| from the board)?$`).test(t)) return { kind, tool, show: false } as VoiceAction;
  }
  for (const [name, background] of BACK) if (new RegExp(`^${OPEN} ${ART}(?:${name})(?: (?:στο φοντο|στον πινακα|στη διαφανεια|on the board|in the background))?$`).test(t)) return { kind: 'set_background', background };
  return null;
}

// ---------------------------------------------------------------- exercises

const OF = '(?:τησ συναρτησησ |τησ παραστασησ |τησ |του |την |τη |το |of the function |of )?', DO = '(?:βρεσ|βρειτε|υπολογισε|υπολογιστε|ποι(?:α|ο) ειναι|find|calculate|work out|what is|what\'s)(?: (?:μου|μασ|me|us))? ';
const TASKS: Array<[RegExp, SolveTask]> = [
  [/^(?:λυσε|λυστε|solve)(?: (?:μου|μασ))? (?:το |the )?(?:συστημα|system)(?: (?:των )?εξισωσεων| of equations)? (.+)$/, 'system'],
  [new RegExp(`^(?:λυσε|λυστε|λυσεισ|solve)(?: (?:μου|μασ|for me))? (?:(?:την |τη |the )?(?:(?:δευτεροβαθμια |πρωτοβαθμια |quadratic |linear )?(?:εξισωση|equation)) |την |το |the )?(.+)$`), 'equation'],
  [new RegExp(`^${DO}(?:τισ |τη |την |τα |το |the )?(?:ριζεσ|ριζα|λυσεισ|λυση|roots?|solutions?) (?:τησ εξισωσησ |τησ |of the equation |of )(.+)$`), 'equation'],
  [new RegExp(`^(?:παραγωγισε|παραγωγιστε|differentiate|derive) ${OF}(.+)$`), 'derivative'],
  [new RegExp(`^${DO}(?:την |η |τη |the )?(?:πρωτη |first )?(?:παραγωγο(?:σ)?|derivative) ${OF}(.+)$`), 'derivative'],
  [new RegExp(`^(?:ολοκληρωσε|integrate) ${OF}(.+)$`), 'integral'],
  [new RegExp(`^${DO}(?:το |the )?(?:αοριστο |ορισμενο |(?:in)?definite )?(?:ολοκληρωμα|integral) ${OF}(.+)$`), 'integral'],
  [new RegExp(`^(?:παραγοντοποιησε|παραγοντοποιηστε|factor(?:i[sz]e)?)(?: (?:μου|μασ))? (?:την παρασταση |το πολυωνυμο |the (?:expression|polynomial) )?${OF}(.+)$`), 'factor'],
  [new RegExp(`^(?:αν[αε]πτυξε|αναπτυξτε|αναπτυξετε|expand|multiply out)(?: (?:μου|μασ))? (?:την παρασταση |την ταυτοτητα |the expression )?${OF}(.+)$`), 'expand'],
  [new RegExp(`^(?:απλοποιησε|απλοποιηστε|simplify)(?: (?:μου|μασ))? (?:την παρασταση |το κλασμα |the (?:expression|fraction) )?${OF}(.+)$`), 'simplify'],
];
/** «λύσε την x² − 5x + 6 = 0», «βρες την παράγωγο του χι στον κύβο»: read, worked out and proven, or null. */
export function solveSaid(raw: string, el: boolean): Solved | null {
  const t = foldedWithDigits(raw).replace(/[«»"“”]/g, ' ').replace(/[;!?.,\s]+$/, '').replace(/\s+/g, ' ').trim().replace(/^(?:lumina|λουμινα),? /, '').replace(PLEASE, '').replace(BOARD, '').replace(/ (?:βημα(?: προσ)? βημα|αναλυτικα|step by step)$/, '');
  for (const [re, task] of TASKS) {
    const m = re.exec(t);
    if (!m) continue;
    let said = m[1].replace(/(?<!\p{L})(?:ψι|ψ)(?!\p{L})/gu, 'y').replace(/:/g, ' ');
    if (task === 'equation' || task === 'system') {
      const parts = said.split(/\s*[,;]\s+|\s+(?:και|and)\s+(?=[^=]*(?:=|ισον|equals|ισουται))/).filter(Boolean);
      if (parts.length > 2 || (task === 'system' && parts.length !== 2)) return null;
      const read = parts.map((p) => { const own = /^\s*y\s*(?:=|ισον|equals)\s*(.+)$/.exec(p), f = spokenFormula(own ? own[1] : p); return f && (own ? `y=${f}` : f); });
      return read.every((f): f is string => Boolean(f)) ? solveExactly(parts.length === 2 ? 'system' : 'equation', read, el) : null;
    }
    let ends: [string, string] | null = null;
    if (task === 'integral') {
      const from = /^(.+?) (?:απο|from)(?: το)? (.+?) (?:εωσ|μεχρι|ωσ|στο|to|up to)(?: το)? (.+)$/.exec(said) ?? (() => { const b = /^(?:απο|from)(?: το)? (.+?) (?:εωσ|μεχρι|ωσ|στο|to)(?: το)? (\S+) (?:του |τησ |of )(.+)$/.exec(said); return b && [b[0], b[3], b[1], b[2]]; })();
      if (from) { const [a, b] = [spokenPoint(from[2]), spokenPoint(from[3])]; if (!a || !b) return null; ends = [a, b]; said = from[1]; }
      said = said.replace(/\s*(?<![\p{L}])(?:d ?x|ντε ?(?:x|χι))\s*$/u, '');
    }
    // «χι συν δύο στο τετράγωνο»: to be expanded it is the whole sum that is squared; anywhere else it can be read in two ways.
    const all = task === 'expand' ? /^(.+?) (?:(?:ολο |all )?(?:(στο τετραγωνο|τετραγωνο|squared)|στον κυβο|cubed))$/.exec(said) : null, inner = all && spokenFormula(all[1]);
    const f = inner && !/\^/.test(inner) ? `(${inner})^${all![2] ? 2 : 3}` : spokenFormula(said);
    if (f && !/[\^²³]/.test(said) && /[+-]\d+(?:\.\d+)?\^/.test(f)) return null;
    return f && !/[<>=]/.test(f) ? solveExactly(task, [f], el, ends) : null;
  }
  return null;
}

/** For the solving tool of the plan: the problem as the AI wrote it down, when it is one of these. */
export const solveProblem = (problem: string, el: boolean): Solved | null => solveBare(problem, el) ?? solveSaid(problem, el);

/** «Πόσο κάνει 1/3 + 1/4», «2/3 δια 4/5»: a fraction, before it is worked out as a number. */
export function fractionsSaid(raw: string, room: Room): VoiceAction | null {
  if (raw.length > 120) return null;
  const all = clean(raw).replace(PLEASE, ''), onBoard = BOARD.test(all), bare = all.replace(BOARD, ''), write = onBoard || WRITE.test(bare), t = bare.replace(WRITE, '').replace(ASK, '');
  return fractionSum({ t, raw: raw.trim(), write, el: (currentAIContext()?.language ?? room.language) !== 'en' }, !WRITE.test(bare) || ASK.test(bare.replace(WRITE, '')));
}

export function quickAnswer(raw: string, room: Room): VoiceAction | null {
  if (raw.length > 240) return null;
  const el = (currentAIContext()?.language ?? room.language) !== 'en';
  const all = clean(raw).replace(PLEASE, ''), onBoard = BOARD.test(all), bare = all.replace(BOARD, '');
  const write = onBoard || WRITE.test(bare), t = bare.replace(WRITE, '').replace(ASK, '').replace(/^ειναι (?=ο |η |το )/, '');
  const h: Heard = { t, raw: raw.trim(), write, el }, whole_: Heard = { ...h, t: bare };
  const corner = CORNER.exec(t);
  if (corner && DATE.test(corner[1])) return { kind: 'write_on_board', text: capital(todaySaid(el)), position: `${/πανω|top/.test(t) ? 'top' : 'bottom'}-${/δεξ|right/.test(t) ? 'right' : 'left'}` as VoiceAction['position'] };
  if (DATE.test(t)) { const D = capital(todaySaid(el)); return write ? { kind: 'write_on_board', text: D } : { kind: 'answer', reply: D }; }
  const tool = tools(whole_);
  if (tool) return tool;
  const everyday = dateAnswer(h, whole_) ?? everydayAnswer(h, whole_, ASK.test(`${bare.replace(WRITE, '')} `));
  if (everyday) return everyday;
  const found = units(whole_, room) ?? units(h, room) ?? statistics(h) ?? whole(whole_) ?? whole(h) ?? chemistry(h) ?? schoolAnswer(h, whole_, room);
  if (found) return found;
  const table = frequencies(raw, room, el);
  if (table) return table;
  const sheet = sheetSaid(raw, el);
  if (sheet) return { kind: 'write_formula', text: raw.trim().slice(0, 200), ...sheet };
  const solved = solveSaid(raw, el);
  return solved ? { kind: 'write_formula', text: raw.trim().slice(0, 200), latex: solved.latex, label: solved.label } : null;
}
