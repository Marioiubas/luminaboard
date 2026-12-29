import { balance } from '../../shared/lab/chem';
import { ATOMS } from '../../shared/diagram/exact';
import { parseMath } from '../../shared/math/equivalence';
import { asQ, fresh, fromNode, num, q, qAdd, qInv, qMul, qNeg, type Q } from '../../shared/math/exact';
import { AR, atoms } from '../../shared/math/moles';
import type { RoomState, VoiceAction } from '../../shared/types';
import { elementIn } from './exactDrawing';
import { leaves } from './exactWords';
import { organiseStep } from './organiseStep';
import { compoundIn, give, type Heard } from './quickAnswers';
import { spokenFormula } from './spokenFormula';
import { foldGreek } from './voiceRulesEl';

/**
 * More questions with one right answer, worked out by the app: number bases, scientific notation, rounding, truth tables,
 * the first terms of a sequence, two points of the plane, moles, pH, oxidation numbers, burning and neutralising, and the
 * formulas of mechanics with their numbers put in. What is not read for certain is null, and goes to the AI.
 */
const w = (s: string) => new RegExp(`(?<![\\p{L}\\d])(?:${s})(?![\\p{L}\\d])`, 'gu');
const DO = '(?:(?:γραψε|μετατρεψε|μετετρεψε|μετατρεψτε|κανε|γυρισε|βαλε|φτιαξε|δειξε|βρεσ|υπολογισε|δωσε|στρογγυλοποιησε|στρογγυλοποιηστε|write|convert|change|turn|put|make|show|find|give|create|draw|round|list|express)(?: (?:μου|μασ|τουσ|me|us))? )?';
const THIS = '(?:τον αριθμο |τον |το |the number |number )?';
const comma = (s: string, el: boolean) => (el ? s.replace('.', '{,}') : s);
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));

/** The one number of the sentence as it was typed: «1.500.000» and «0,00045» in Greek, 1,500,000 and 0.00045 in English. */
function numberIn(raw: string, el: boolean, first = true): string | null {
  const all = raw.match(/(?<![\p{L}\d])[-−]?\d[\d.,]*(?<![.,])/gu) ?? [], one = first ? all[0] : all[all.length - 1];
  if (!one) return null;
  const [point, group] = el ? [',', '.'] : ['.', ','], s = one.replace('−', '-');
  const grouped = new RegExp(`^-?\\d{1,3}(?:\\${group}\\d{3})+(?:\\${point}\\d+)?$`).test(s) && !/^-?0/.test(s);
  const plain = grouped ? s.split(group).join('') : s;
  const v = plain.replace(/,/g, '.');
  return /^-?\d+(?:\.\d+)?$/.test(v) && v.length <= 30 ? v : null;
}

// ---------------------------------------------------------------- numbers

const BASES: Array<[number, string]> = [
  [16, 'δεκαεξαδικ(?:ο|η)|hex(?:adecimal)?|base 16'], [2, 'δυαδικ(?:ο|η)|binary|base 2'], [8, 'οκταδικ(?:ο|η)|octal|base 8'], [10, 'δεκαδικ(?:ο|η)|decimal|denary|base 10'],
];
const BASE = BASES.map(([, s]) => s).join('|'), baseOf = (said: string) => BASES.find(([, s]) => new RegExp(`^(?:${s})$`).test(said))?.[0];
const SYSTEM = '(?: (?:συστημα(?: αριθμησησ)?|μορφη|αριθμο|system|form|notation|number))?';
const IN_BASE = new RegExp(`^${DO}${THIS}([0-9a-f]{1,32})(?: (?:απο|from) (?:το |the )?(${BASE})${SYSTEM})? (?:σε|στο|στη|στην|to|into|in|as) (?:το |the )?(${BASE})${SYSTEM}$`);
function bases(h: Heard): VoiceAction | null {
  const m = IN_BASE.exec(h.t);
  if (!m) return null;
  const to = baseOf(m[3])!, digits = m[1].toUpperCase();
  const from = m[2] ? baseOf(m[2])! : to !== 10 ? 10 : /^[01]{2,}$/.test(digits) ? 2 : /[A-F]/.test(digits) && /\d|^[A-F]{2}$/.test(digits) ? 16 : null;
  if (!from || from === to || ![...digits].every((c) => parseInt(c, 16) < from)) return null;
  const v = parseInt(digits, from);
  if (!Number.isSafeInteger(v) || v > 2 ** 40) return null;
  const out = v.toString(to).toUpperCase(), sub = (s: string, b: number) => `${/[A-F]/.test(s) ? `\\mathrm{${s}}` : s}_{(${b})}`;
  // By the powers of the base: how it is taught, both ways.
  const s = from === 10 ? out : digits, b = from === 10 ? to : from, n = s.length;
  const parts = [...s].map((c, i) => [parseInt(c, 16), n - 1 - i] as const).filter(([d]) => d > 0);
  const how = (from !== 10 && to !== 10) || n > 10 || !parts.length || n === 1 ? '' : `${parts.map(([d, e]) => (b === 2 ? `2^{${e}}` : `${d} \\cdot ${b}^{${e}}`)).join(' + ')} = `;
  return give(h, `${sub(digits, from)} = ${how}${sub(out, to)}`);
}

const SCIENCE = new RegExp(`^${DO}(?:${THIS})?\\S+ (?:σε|με|στην|in|into|to|using) (?:την |the )?(?:(?:επιστημονικη|εκθετικη|τυποποιημενη) (?:μορφη|γραφη)|(?:επιστημονικο) συμβολισμο|scientific notation|standard form|scientific form)$`);
function scientific(h: Heard): VoiceAction | null {
  if (!SCIENCE.test(h.t)) return null;
  const v = numberIn(h.raw, h.el);
  if (!v || !Number(v)) return null;
  const minus = v.startsWith('-') ? '-' : '', [whole, part = ''] = v.replace('-', '').split('.'), all = whole + part, at = /[1-9]/.exec(all)!.index;
  const mantissa = all.slice(at).replace(/0+$/, ''), e = whole.length - 1 - at;
  return give(h, `${minus}${comma(part ? `${whole}.${part}` : whole, h.el)} = ${minus}${comma(mantissa.length > 1 ? `${mantissa[0]}.${mantissa.slice(1)}` : mantissa, h.el)} \\cdot 10^{${e}}`);
}

const PLACES: Array<[string, number]> = [
  ['ακεραι(?:ο|α|η)|μοναδα|integer|whole number|unit|one', 0], ['δεκατ(?:ο|α)|tenth', 1], ['εκατοστ(?:ο|α)|hundredth', 2], ['χιλιοστ(?:ο|α)|thousandth', 3], ['δεκαδα|ten', -1], ['εκατονταδα|hundred', -2], ['χιλιαδα|thousand', -3],
];
const ROUND = new RegExp(`^(?:στρογγυλοποιησ(?:ε|τε)|κανε στρογγυλοποιηση|round)(?: (?:μου|μασ|off))? (?:στο |του )?${THIS}\\S+ (?:σε|στον?|στη|στην|στα|με|to)(?: (?:το|τα|τη|την|the))?(?: (?:πλησιεστερ(?:ο|η)|κοντινοτερ(?:ο|η)|nearest))? (?:(\\d|ενα|one) (?:δεκαδικ(?:α|ο)(?: ψηφι(?:α|ο))?|decimal places?|decimals?|dp)|(\\p{L}+(?: number)?))$`, 'u');
function rounded(h: Heard): VoiceAction | null {
  const m = ROUND.exec(h.t);
  if (!m) return null;
  const places = m[1] ? (/\d/.test(m[1]) ? Number(m[1]) : 1) : PLACES.find(([s]) => new RegExp(`^(?:${s})$`).test(m[2]))?.[1];
  const v = numberIn(h.raw, h.el);
  if (!v || places === undefined) return null;
  const [whole, part = ''] = v.replace('-', '').split('.');
  if (places > 0 && part.length <= places) return null;
  // Half goes up, on the digits themselves: 2.675 to two places is 2.68.
  const cut = 10n ** BigInt(Math.max(0, part.length - places)), up = (BigInt(whole + part) + cut / 2n) / cut;
  const s = places > 0 ? String(up).padStart(places + 1, '0') : String(up * 10n ** BigInt(-places));
  return give(h, `${comma(v, h.el)} \\approx ${v.startsWith('-') && /[1-9]/.test(s) ? '-' : ''}${places > 0 ? comma(`${s.slice(0, -places)}.${s.slice(-places)}`, h.el) : s}`);
}

// ---------------------------------------------------------------- truth tables

type Logic = { op: 'var'; name: string } | { op: 'not'; a: Logic } | { op: '∧' | '∨' | '⊕' | '→' | '↔'; a: Logic; b: Logic };
const SIGNS: Array<[RegExp, string]> = [
  [/↔|⇔|<->|<=>|(?<!\p{L})(?:ισοδυναμει με|αν και μονο αν|iff|if and only if)(?!\p{L})/gu, ' ↔ '], [/→|⇒|->|=>|(?<!\p{L})(?:συνεπαγεται|implies)(?: το| οτι)?(?!\p{L})/gu, ' → '],
  [/⊕|(?<!\p{L})(?:xor|αποκλειστικο η|ειτε)(?!\p{L})/gu, ' ⊕ '], [/∧|&+|(?<!\p{L})(?:και|and)(?!\p{L})/gu, ' ∧ '], [/∨|\|+|(?<!\p{L})(?:η|or)(?!\p{L})/gu, ' ∨ '], [/¬|~|!|(?<!\p{L})(?:οχι|not)(?!\p{L})/gu, ' ¬ '],
];
function logicOf(said: string): Logic | null {
  let s = said;
  for (const [re, sign] of SIGNS) s = s.replace(re, sign);
  const ts = s.replace(/(?<!\p{L})(?:το|την|τη|τον|τισ|τα|τησ|του|the|προταση(?:σ)?|προτασεισ|εκφραση(?:σ)?|statement|expression|πυλη|gate|πραξη|λογικη)(?!\p{L})/gu, ' ').replace(/([()])/g, ' $1 ').trim().split(/\s+/);
  let i = 0;
  // «Για το και», "for or": the operation alone.
  if (ts.length === 1 && /^[∧∨⊕→↔]$/.test(ts[0])) return { op: ts[0] as '∧', a: { op: 'var', name: 'p' }, b: { op: 'var', name: 'q' } };
  if (ts.length === 1 && ts[0] === '¬') return { op: 'not', a: { op: 'var', name: 'p' } };
  const LEVELS = ['↔', '→', '⊕', '∨', '∧'] as const;
  const level = (k: number): Logic | null => {
    if (k === LEVELS.length) return unit();
    let a = level(k + 1);
    while (a && ts[i] === LEVELS[k]) {
      i++;
      const b: Logic | null = LEVELS[k] === '→' ? level(k) : level(k + 1);
      if (!b) return null;
      a = { op: LEVELS[k], a, b };
    }
    return a;
  };
  const unit = (): Logic | null => {
    const t = ts[i++];
    if (t === '¬') { const a = unit(); return a && { op: 'not', a }; }
    if (t === '(') { const a = level(0); return ts[i++] === ')' ? a : null; }
    return t && /^\p{L}$/u.test(t) ? { op: 'var', name: t } : null;
  };
  const all = level(0);
  return all && i === ts.length ? all : null;
}
const isTrue = (e: Logic, at: Record<string, boolean>): boolean => {
  if (e.op === 'var') return at[e.name];
  if (e.op === 'not') return !isTrue(e.a, at);
  const [a, b] = [isTrue(e.a, at), isTrue(e.b, at)];
  return e.op === '∧' ? a && b : e.op === '∨' ? a || b : e.op === '⊕' ? a !== b : e.op === '→' ? !a || b : a === b;
};
const logicSaid = (e: Logic, inside = false): string => (e.op === 'var' ? e.name : e.op === 'not' ? `¬${logicSaid(e.a, true)}` : `${inside ? '(' : ''}${logicSaid(e.a, true)} ${e.op} ${logicSaid(e.b, true)}${inside ? ')' : ''}`);
function truthTable(h: Heard, room: Pick<RoomState, 'language'>): VoiceAction | null {
  // The brackets are read from the sentence as typed.
  const m = /(?:πινακα(?:σ)?|πινακακι) (?:των )?(?:αληθειασ|αληθοτιμων|τιμων αληθειασ)(?: (?:για|του|τησ|των))? (.+)$/.exec(foldGreek(h.raw)) ?? /truth table (?:for|of) (.+)$/.exec(foldGreek(h.raw));
  const e = m && logicOf(m[1].replace(/ (?:στον πινακα|on the board|παρακαλω|please)$/, '').replace(/[.;?«»"“”,]+/g, ' ')), { el } = h;
  if (!e || e.op === 'var') return null;
  const parts: Logic[] = [], names: string[] = [];
  const walk = (x: Logic) => { if (x.op === 'var') { if (!names.includes(x.name)) names.push(x.name); return; } walk(x.a); if (x.op !== 'not') walk(x.b); if (!parts.some((y) => logicSaid(y) === logicSaid(x))) parts.push(x); };
  walk(e);
  if (names.length > 3 || parts.length > 5) return null;
  const n = names.length, columns = [...names, ...parts.map((x) => logicSaid(x))], [T, F] = el ? ['Α', 'Ψ'] : ['T', 'F'];
  const rows = Array.from({ length: 2 ** n }, (_, r) => {
    const at = Object.fromEntries(names.map((name, i) => [name, !((r >> (n - 1 - i)) & 1)]));
    return [...names.map((name) => at[name]), ...parts.map((x) => isTrue(x, at))].map((v) => (v ? T : F)).join(' | ');
  });
  const step = organiseStep({ kind: 'organise', layout: 'table', title: `${el ? 'Πίνακας αληθείας' : 'Truth table'}: ${logicSaid(e)}`, columns, rows }, { ...room, pages: [] } as unknown as RoomState);
  return step.kind === 'organise' ? step : null;
}

// ---------------------------------------------------------------- sequences

const shownQ = (v: Q) => (v.d === 1n ? String(v.n) : `${v.n < 0n ? '-' : ''}\\frac{${v.n < 0n ? -v.n : v.n}}{${v.d}}`);
const isPrime = (n: number) => { for (let p = 2; p * p <= n; p++) if (n % p === 0) return false; return n > 1; };
const upTo = (n: number, f: (k: number) => number | bigint) => Array.from({ length: n }, (_, i) => String(f(i + 1)));
const THINGS: Array<[RegExp, (n: number, m: RegExpExecArray) => string[], [string, string]]> = [
  [/^(?:τετραγωνα(?: των (?:φυσικων|ακεραιων)(?: αριθμων)?)?|τετραγωνουσ αριθμουσ|τελεια τετραγωνα|(?:perfect )?squares|square numbers)$/, (n) => upTo(n, (k) => k * k), ['Τετράγωνα', 'Square numbers']],
  [/^(?:κυβουσ(?: των (?:φυσικων|ακεραιων)(?: αριθμων)?)?|(?:perfect )?cubes|cube numbers)$/, (n) => upTo(n, (k) => k ** 3), ['Κύβοι', 'Cube numbers']],
  [/^(?:πρωτουσ(?: αριθμουσ)?|primes|prime numbers)$/, (n) => { const out: string[] = []; for (let k = 2; out.length < n; k++) if (isPrime(k)) out.push(String(k)); return out; }, ['Πρώτοι αριθμοί', 'Prime numbers']],
  [/^(?:αρτιουσ(?: αριθμουσ)?|ζυγουσ(?: αριθμουσ)?|even numbers)$/, (n) => upTo(n, (k) => 2 * k), ['Άρτιοι αριθμοί', 'Even numbers']],
  [/^(?:περιττουσ(?: αριθμουσ)?|μονουσ(?: αριθμουσ)?|odd numbers)$/, (n) => upTo(n, (k) => 2 * k - 1), ['Περιττοί αριθμοί', 'Odd numbers']],
  [/^(?:τριγωνικουσ(?: αριθμουσ)?|triangular numbers|triangle numbers)$/, (n) => upTo(n, (k) => (k * (k + 1)) / 2), ['Τριγωνικοί αριθμοί', 'Triangular numbers']],
  [/^(?:(?:ορουσ|αριθμουσ) (?:τησ ακολουθιασ )?(?:του )?(?:fibonacci|φιμπονατσι|φιμπονατσι)|(?:terms of the )?fibonacci(?: numbers| sequence| terms)?)$/, (n) => { const f = [1, 1]; while (f.length < n) f.push(f[f.length - 1] + f[f.length - 2]); return f.slice(0, n).map(String); }, ['Ακολουθία Fibonacci', 'Fibonacci sequence']],
  [/^(?:πολλαπλασια (?:του )?|multiples of )(\d{1,4})$/, (n, m) => upTo(n, (k) => k * Number(m[1])), ['Πολλαπλάσια', 'Multiples']],
  [/^(?:δυναμεισ (?:του )?|powers of )(\d{1,2})$/, (n, m) => upTo(n, (k) => BigInt(m[1]) ** BigInt(k)), ['Δυνάμεις', 'Powers']],
  [/^(?:παραγοντικα|factorials)$/, (n) => upTo(n, (k) => { let v = 1n; for (let i = 2n; i <= BigInt(k); i++) v *= i; return v; }), ['Παραγοντικά', 'Factorials']],
];
const FIRST = new RegExp(`^${DO}(?:τα |τουσ |τισ |the )?(?:πρωτ(?:α|ουσ|εσ) (\\d{1,2})|(\\d{1,2}) πρωτ(?:α|ουσ|εσ)|first (\\d{1,2})) (.+)$`);
const FIBONACCI = new RegExp(`^${DO}(?:την |τη |the )?(?:ακολουθια (?:του )?(?:fibonacci|φιμπονατσι)|fibonacci (?:sequence|numbers))$`);
const TERMS = /^(?:ορουσ|terms)(?: (?:τησ ακολουθιασ|of the sequence|τησ|of))? (?:με (?:γενικο )?(?:τυπο|ορο) |with (?:general )?term )?(?:(?:α|a|u)_?(?:ν|n)? ?(?:=|ισον|ισο με) ?)?(.+)$/;
const PROGRESSION = new RegExp(`^${DO}(?:την |τη |μια |an? |the )?(?:(αριθμητικη|arithmetic)|(?:γεωμετρικη|geometric)) (?:προοδο|ακολουθια|progression|sequence|series) (?:με|with) (?:πρωτο ορο|first term)(?: ισο με| ισον| το)? (-?\\d+) (?:και|and)?(?: με| with)? ?(?:(διαφορα|(?:common )?difference)|(?:λογο|(?:common )?ratio))(?: ισο με| ισον| το| of)? (-?\\d+)$`);
const PAIRS = (s: string, row: number) => [...s].reduce<string[][]>((rows, c, i) => { if (i % row) rows[rows.length - 1].push(c); else rows.push([c]); return rows; }, []).map((r) => r.map((c) => `${c} ${c === 'Σ' ? 'σ/ς' : c.toLowerCase()}`).join(' · ')).join('\n');
const LISTS: Array<[RegExp, (el: boolean) => string]> = [
  [/^(?:το )?(?:ελληνικο )?αλφαβητο$|^(?:τα )?γραμματα του (?:ελληνικου )?αλφαβητου$|^(?:the )?greek alphabet$/, () => PAIRS('ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩ', 6)],
  [/^(?:το )?(?:αγγλικο|λατινικο) αλφαβητο$|^(?:the )?(?:english |latin )?alphabet$|^(?:the )?letters of the (?:english )?alphabet$/, () => PAIRS('ABCDEFGHIJKLMNOPQRSTUVWXYZ', 7)],
  [/^(?:τισ )?(?:μερεσ|ημερεσ) τησ (?:ε)?βδομαδασ$|^(?:the )?days of the week$/, (el) => (el ? 'Δευτέρα, Τρίτη, Τετάρτη, Πέμπτη, Παρασκευή, Σάββατο, Κυριακή' : 'Monday, Tuesday, Wednesday, Thursday, Friday, Saturday, Sunday')],
  [/^(?:τουσ )?μηνεσ(?: του (?:χρονου|ετουσ))?$|^(?:the )?months(?: of the year)?$/, (el) => (el ? 'Ιανουάριος, Φεβρουάριος, Μάρτιος, Απρίλιος, Μάιος, Ιούνιος, Ιούλιος, Αύγουστος, Σεπτέμβριος, Οκτώβριος, Νοέμβριος, Δεκέμβριος' : 'January, February, March, April, May, June, July, August, September, October, November, December')],
  [/^(?:τουσ )?πλανητεσ(?: του ηλιακου(?: μασ)? συστηματοσ)?(?: (?:με τη|στη|σε) σειρα(?: (?:τουσ|απο τον ηλιο))?)?$|^(?:the )?planets(?: (?:of|in) (?:the|our) solar system)?(?: in order(?: from the sun)?)?$/, (el) => (el ? 'Ερμής, Αφροδίτη, Γη, Άρης, Δίας, Κρόνος, Ουρανός, Ποσειδώνας' : 'Mercury, Venus, Earth, Mars, Jupiter, Saturn, Uranus, Neptune')],
  [/^(?:τισ )?(?:τεσσερισ |4 )?εποχεσ(?: του (?:χρονου|ετουσ))?$|^(?:the )?(?:four |4 )?seasons(?: of the year)?$/, (el) => (el ? 'Άνοιξη, Καλοκαίρι, Φθινόπωρο, Χειμώνας' : 'Spring, Summer, Autumn, Winter')],
  [/^(?:τα )?φωνηεντα(?: (?:του (?:ελληνικου )?αλφαβητου|τησ ελληνικησ(?: γλωσσασ)?))?$/, () => PAIRS('ΑΕΗΙΟΥΩ', 7)], [/^(?:τα )?συμφωνα του (?:ελληνικου )?αλφαβητου$/, () => PAIRS('ΒΓΔΖΘΚΛΜΝΞΠΡΣΤΦΧΨ', 6)],
  [/^(?:the )?(?:english )?vowels(?: of the (?:english )?alphabet)?$/, () => PAIRS('AEIOU', 5)], [/^(?:the )?(?:english )?consonants(?: of the (?:english )?alphabet)?$/, () => PAIRS('BCDFGHJKLMNPQRSTVWXYZ', 7)],
  [/^(?:τα )?ευγενη αερια$|^(?:the )?noble gas(?:es)?$/, (el) => (el ? 'Ήλιο (He), Νέο (Ne), Αργό (Ar), Κρυπτό (Kr), Ξένο (Xe), Ραδόνιο (Rn)' : 'Helium (He), Neon (Ne), Argon (Ar), Krypton (Kr), Xenon (Xe), Radon (Rn)')],
  [/^(?:τα )?αλογονα$|^(?:the )?halogens$/, (el) => (el ? 'Φθόριο (F), Χλώριο (Cl), Βρώμιο (Br), Ιώδιο (I), Άστατο (At)' : 'Fluorine (F), Chlorine (Cl), Bromine (Br), Iodine (I), Astatine (At)')],
  [/^(?:τα )?αλκαλια$|^(?:the )?alkali metals$/, (el) => (el ? 'Λίθιο (Li), Νάτριο (Na), Κάλιο (K), Ρουβίδιο (Rb), Καίσιο (Cs), Φράγκιο (Fr)' : 'Lithium (Li), Sodium (Na), Potassium (K), Rubidium (Rb), Caesium (Cs), Francium (Fr)')],
  [/^(?:τισ )?αλκαλικεσ γαιεσ$|^(?:the )?alkaline earth metals$/, (el) => (el ? 'Βηρύλλιο (Be), Μαγνήσιο (Mg), Ασβέστιο (Ca), Στρόντιο (Sr), Βάριο (Ba), Ράδιο (Ra)' : 'Beryllium (Be), Magnesium (Mg), Calcium (Ca), Strontium (Sr), Barium (Ba), Radium (Ra)')],
];
const COUNTING = /^(?:τουσ |the )?(?:(αρτιουσ|ζυγουσ|even)|(περιττουσ|μονουσ|odd))? ?(?:φυσικουσ |ακεραιουσ |natural |whole )?(?:αριθμουσ|numbers)? ?(?:απο|from) (?:το )?(-?\d{1,4}) (?:μεχρι|εωσ|ωσ|στο|to|up to)(?: και)?(?: το)? (-?\d{1,4})$/;
/** «Γράψε το αλφάβητο», «τους αριθμούς από το 1 μέχρι το 10»: the thing itself, not its name. */
function lists(h: Heard): VoiceAction | null {
  const said = /^(?:γραψε|γραψτε|write|list)(?: (?:μου|μασ|τουσ|me|us))? (.+?)(?: (?:στον πινακα|on the board))?$/.exec(h.t)?.[1];
  if (!said) return null;
  for (const [re, of] of LISTS) if (re.test(said)) return { kind: 'write_on_board', text: of(h.el) };
  const m = COUNTING.exec(said);
  if (!m || !/αριθμουσ|numbers|αρτιουσ|ζυγουσ|περιττουσ|μονουσ|even|odd/.test(said)) return null;
  const [a, b] = [Number(m[3]), Number(m[4])];
  if (a >= b || b - a > 100) return null;
  const xs = Array.from({ length: b - a + 1 }, (_, i) => a + i).filter((n) => (m[1] ? n % 2 === 0 : m[2] ? n % 2 !== 0 : true));
  return xs.length < 2 || xs.length > 50 ? null : { kind: 'write_on_board', text: xs.join(', ') };
}
function sequences(h: Heard): VoiceAction | null {
  const { el } = h, line = (xs: string[], label: string) => (xs.join('').length > 160 ? null : give({ ...h, write: true }, `${xs.join(',\\ ')},\\ \\ldots`, label));
  if (FIBONACCI.test(h.t)) return line(THINGS.find(([, , [, en]]) => en.startsWith('Fib'))![1](12, null!), el ? 'Ακολουθία Fibonacci' : 'Fibonacci sequence');
  let m = new RegExp(`^${DO}(?:την |τη |τον |the )?(?:(?:προπαιδεια|πινακα(?:σ)? πολλαπλασιασμου) (?:του |για το )?(\\d{1,2})|(\\d{1,2}) times table|(?:times|multiplication) table (?:of|for) (\\d{1,2}))$`).exec(h.t);
  if (m) {
    const n = Number(m[1] ?? m[2] ?? m[3]), one = (k: number) => `${n} \\cdot ${k} &= ${n * k}`;
    return n ? give({ ...h, write: true }, `\\begin{aligned} ${[1, 2, 3, 4, 5].map((k) => `${one(k)} &\\quad ${one(k + 5)}`).join(' \\\\ ')} \\end{aligned}`, el ? `Προπαίδεια του ${n}` : `${n} times table`) : null;
  }
  m = PROGRESSION.exec(h.t);
  if (m) {
    const arithmetic = Boolean(m[1]), a = BigInt(m[2]), d = BigInt(m[4]);
    if (arithmetic !== Boolean(m[3]) || (!arithmetic && (d === 0n || a === 0n))) return null;
    const xs = upTo(8, (k) => (arithmetic ? a + BigInt(k - 1) * d : a * d ** BigInt(k - 1))), v = el ? '\\nu' : 'n', name = el ? '\\alpha' : 'a', c = a - d;
    const br = (x: bigint) => (x < 0n ? `(${x})` : String(x)), k = d === 1n ? v : d === -1n ? `-${v}` : `${d}${v}`;
    const general = arithmetic ? (d === 0n ? `${name}_{${v}} = ${a}` : `${name}_{${v}} = ${a} + (${v} - 1) \\cdot ${br(d)} = ${k}${c === 0n ? '' : c > 0n ? ` + ${c}` : ` - ${-c}`}`) : `${name}_{${v}} = ${a} \\cdot ${br(d)}^{${v} - 1}`;
    return give({ ...h, write: true }, `\\begin{gathered} ${xs.join(',\\ ')},\\ \\ldots \\\\ ${general} \\end{gathered}`, el ? (arithmetic ? 'Αριθμητική πρόοδος' : 'Γεωμετρική πρόοδος') : arithmetic ? 'Arithmetic sequence' : 'Geometric sequence');
  }
  m = FIRST.exec(h.t);
  const n = m ? Number(m[1] ?? m[2] ?? m[3]) : 0;
  if (!m || n < 2 || n > 25) return null;
  for (const [re, of, [gr, en]] of THINGS) { const hit = re.exec(m[4]); if (hit) return line(of(n, hit), `${el ? gr : en}${hit[1] ? (el ? ` του ${hit[1]}` : ` of ${hit[1]}`) : ''}`); }
  const own = TERMS.exec(m[4]);
  if (!own) return null;
  // 2ν+1: the letter of the sequence is read as x.
  const f = spokenFormula(own[1].replace(/(?<!\p{L})(?:νι|νυ|ν|n)(?!\p{L})/gu, 'x'));
  if (!f || !/x/.test(f) || /[<>=]/.test(f)) return null;
  try {
    const xs = fresh(() => Array.from({ length: n }, (_, i) => asQ(fromNode(parseMath(f), num(i + 1)))), 1000);
    if (!xs.every((v): v is Q => v !== null)) return null;
    return line(xs.map(shownQ), `${el ? 'Οι πρώτοι' : 'The first'} ${n} ${el ? 'όροι της' : 'terms of'} ${f.replace(/x/g, el ? 'ν' : 'n').replace(/\*/g, '·').replace(/\^2(?!\d)/g, '²').replace(/\^3(?!\d)/g, '³').replace(/(?<=\S)([+-])/g, ' $1 ')}`);
  } catch { return null; }
}

// ---------------------------------------------------------------- points of the plane

const COORD = String.raw`[-−]?\d+(?:[.,]\d+)?`, POINT = new RegExp(String.raw`(?:(?<!\p{L})\p{L} ?)?\(\s*(?:(${COORD})\s*;\s*(${COORD})|([-−]?\d+(?:\.\d+)?)\s*,\s*([-−]?\d+(?:\.\d+)?))\s*\)`, 'gu');
const asRatio = (s: string): Q => { const v = s.replace('−', '-').replace(',', '.'), k = v.split('.')[1]?.length ?? 0; return q(BigInt(v.replace('.', '')), 10n ** BigInt(k)); };
/** A decimal that ends, or a fraction. */
const coord = (v: Q, el: boolean): string => { const x = Number(v.n) / Number(v.d), s = String(x); return v.d !== 1n && /^-?\d+\.\d{1,2}$/.test(s) ? comma(s, el) : shownQ(v); };
/** √72 = 6√2. */
const rootOf = (n: number): string => { let out = 1, inside = n; for (let k = Math.floor(Math.sqrt(n)); k > 1; k--) if (inside % (k * k) === 0) { out = k; inside /= k * k; break; } return inside === 1 ? String(out) : `${out > 1 ? out : ''}\\sqrt{${inside}}`; };
function points(h: Heard): VoiceAction | null {
  const ps = [...h.raw.matchAll(POINT)].map((m) => [asRatio(m[1] ?? m[3]), asRatio(m[2] ?? m[4])] as [Q, Q]), { el } = h;
  if (!ps.length || ps.length > 2) return null;
  const words = ` ${foldGreek(h.raw.replace(POINT, ' • '))} `.replace(/[.;?!,:«»"“”=]+(?!\d)/g, ' ').replace(/\s+/g, ' ');
  if (/σχεδιασ|ζωγραφ|τοποθετ|σημειωσ|γραφικη|draw|plot|sketch|mark/.test(words)) return null;
  const known = w('βρεσ|βρειτε|υπολογισε|γραψε|δωσε|πεσ|δειξε|ποσο|ποση|ποια|ποιο|ειναι|απεχουν|απεχει|αναμεσα|μεταξυ|μεχρι|σημει(?:ο|α|ων|ου)|τμηματοσ|ευθυγραμμου|ακρα|αυτα|γραψτε|μου|μασ|που|περνα(?:ει)?|διερχεται|οριζουν|αυτων|εχει|find|calculate|write|what|is|are|between|points?|segment|through|passing|passes|that|joining|joins|from|far|how|apart|line|me|us|ends?|coordinates|συντεταγμενεσ|give|tell|show|ab|αβ');
  const only = (...res: RegExp[]) => !leaves(words.replace(/•/g, ' '), known, ...res).length;
  const f = (v: Q) => coord(v, el), br = (v: Q) => (v.n < 0n ? `(${f(v)})` : f(v)), minus = (a: Q, b: Q) => `${f(a)} - ${br(b)}`;
  const at = (m: Q, x: Q) => (m.n === m.d ? `x - ${br(x)}` : `${m.n === -m.d ? '-' : br(m)}(x - ${br(x)})`);
  const LINE = w('εξισωση(?:σ)?|ευθεια(?:σ)?|equation'), SLOPE = w('κλιση(?:σ)?|συντελεστη(?:σ)?|διευθυνσησ|slope|gradient');
  const lineAt = (m: Q, [x, y]: [Q, Q]) => { const b = qAdd(y, qNeg(qMul(m, x))), one = m.n === m.d ? 'x' : m.n === -m.d ? '-x' : `${shownQ(m)}x`; return m.n === 0n ? `y = ${shownQ(b)}` : `y = ${one}${b.n === 0n ? '' : b.n > 0n ? ` + ${shownQ(b)}` : ` - ${shownQ(qNeg(b))}`}`; };
  if (ps.length === 1) {
    // «… που περνά από το (1,2) και έχει κλίση 3».
    const s = /(?:κλιση|συντελεστη διευθυνσησ|slope|gradient)(?: ισο με| ισον| ιση με| λ| m| of)* (-?\d+(?:[.,]\d+)?)(?!\S)/.exec(words);
    if (!s || !LINE.test(words) || !only(LINE, SLOPE, w('-?\\d+(?:[.,]\\d+)?|λ|m|ισο|ιση|with|line'))) return null;
    const m = asRatio(s[1]);
    return give({ ...h, write: true }, `y - ${br(ps[0][1])} = ${at(m, ps[0][0])} \\Rightarrow ${lineAt(m, ps[0])}`, el ? 'Εξίσωση ευθείας' : 'Equation of the line');
  }
  const [[x1, y1], [x2, y2]] = ps, dx = qAdd(x2, qNeg(x1)), dy = qAdd(y2, qNeg(y1));
  if (dx.n === 0n && dy.n === 0n) return null;
  LINE.lastIndex = 0;
  const DISTANCE = w('αποσταση|μηκοσ|distance|length|απεχουν|απεχει|far|apart'), MIDDLE = w('μεσο(?:ν)?|midpoint|middle');
  const is = (re: RegExp) => { re.lastIndex = 0; const hit = re.test(words); re.lastIndex = 0; return hit; };
  if (is(DISTANCE)) {
    if (!only(DISTANCE)) return null;
    const sum = qAdd(qMul(dx, dx), qMul(dy, dy)), n = Number(sum.n);
    const end = sum.d === 1n ? (n < 1e9 ? `\\sqrt{${sum.n}}${rootOf(n) === `\\sqrt{${n}}` ? '' : ` = ${rootOf(n)}`}` : null) : `\\sqrt{${f(sum)}} ${equals(Math.sqrt(n / Number(sum.d)), el)}`;
    return end === null ? null : give(h, `d = \\sqrt{(${minus(x2, x1)})^2 + (${minus(y2, y1)})^2} = ${end}`, el ? 'Απόσταση' : 'Distance');
  }
  if (is(MIDDLE)) {
    if (!only(MIDDLE)) return null;
    const half = (a: Q, b: Q) => qMul(qAdd(a, b), q(1, 2)), sep = el ? ';\\ ' : ',\\ ', [mx, my] = [half(x1, x2), half(y1, y2)], comma_ = [mx, my].some((v) => v.d !== 1n) ? sep : ',\\ ';
    return give(h, `M\\left(\\frac{${f(x1)} + ${br(x2)}}{2},\\ \\frac{${f(y1)} + ${br(y2)}}{2}\\right) = (${f(mx)}${comma_}${f(my)})`, el ? 'Μέσο του τμήματος' : 'Midpoint');
  }
  const wantsLine = is(LINE) || /(?<!\p{L})line(?!\p{L})/u.test(words);
  if (!wantsLine && !is(SLOPE)) return null;
  if (!only(LINE, SLOPE)) return null;
  if (dx.n === 0n) return give({ ...h, write: h.write || is(LINE) }, `x = ${f(x1)}`, el ? 'Κατακόρυφη ευθεία (δεν ορίζεται κλίση)' : 'Vertical line (no slope)');
  const m = qMul(dy, qInv(dx)), slope = `${el ? '\\lambda' : 'm'} = \\frac{${minus(y2, y1)}}{${minus(x2, x1)}} = ${shownQ(m)}`;
  if (is(SLOPE) && !wantsLine) return give(h, slope, el ? 'Συντελεστής διεύθυνσης' : 'Slope');
  SLOPE.lastIndex = 0;
  if (is(SLOPE) && !/εξισωση|equation/.test(words)) return give(h, slope, el ? 'Συντελεστής διεύθυνσης' : 'Slope');
  return give({ ...h, write: true }, `\\begin{gathered} ${slope} \\\\ y - ${br(y1)} = ${at(m, x1)} \\Rightarrow ${lineAt(m, [x1, y1])} \\end{gathered}`, el ? 'Εξίσωση ευθείας' : 'Equation of the line');
}

// ---------------------------------------------------------------- chemistry

const rm = (f: string) => `\\mathrm{${f.replace(/(\d+)/g, '_{$1}')}}`;
const mass = (f: string) => Object.entries(atoms(f)!).reduce((s, [e, k]) => s + AR[e] * k, 0);
const shown = (n: number, el: boolean) => comma(String(Number(n.toPrecision(6))), el);
/** = when it comes out with at most three decimals, ≈ otherwise. */
const equals = (n: number, el: boolean) => { const r = Math.round(n * 1000) / 1000; return Math.abs(n - r) < 1e-9 * Math.max(1, Math.abs(n)) ? `= ${shown(r, el)}` : `\\approx ${shown(Math.abs(n) < 0.1 ? Number(n.toPrecision(3)) : Math.round(n * 100) / 100, el)}`; };
const GRAMS = '(?:g|gr|γρ|γραμμαρια|γραμμαριο|γραμμαριων|grams?)', MOLS = '(?:mol|mols|moles?|μολ|γραμμομορια)', NUM = '(\\d+(?:\\.\\d+)?)';
function amounts(h: Heard): VoiceAction | null {
  const { el } = h, t = h.t.replace(/^(?:ποσα|ποσο|how many|υπολογισε τα|βρεσ τα|τα) /, '').replace(/(\d)(?=(?:g|gr|mol) )/g, '$1 ');
  let m = new RegExp(`^${MOLS} (?:ειναι |εχουν |εχουμε σε |υπαρχουν σε |περιεχονται σε |περιεχουν |αντιστοιχουν σε |are |are in |are there in |in |σε )(?:τα )?${NUM} ?${GRAMS} (.+)$`).exec(t) ?? new RegExp(`^${NUM} ?${GRAMS} (.+) (?:ειναι ποσα|ποσα) ${MOLS}(?: ειναι| εχουν)?$`).exec(t);
  if (m) {
    const f = compoundIn(h, m[2]), g = Number(m[1]);
    return f && atoms(f) && g > 0 ? give(h, `n = \\frac{m}{M_r} = \\frac{${comma(m[1], el)}}{${shown(mass(f), el)}} ${equals(g / mass(f), el)}\\ \\mathrm{mol}\\ (${rm(f)})`) : null;
  }
  m = new RegExp(`^(?:(?:γραμμαρια|grams?) (?:ειναι |ζυγιζουν |are |are in |are there in |in |weigh )|(?:τη |την |the )?(?:μαζα|mass) (?:των |of |εχουν )?|ζυγιζουν |much (?:do|does) )(?:τα )?${NUM} ?${MOLS} (.+?)(?: weigh)?$`).exec(t);
  if (!m) return null;
  const f = compoundIn(h, m[2]), n = Number(m[1]);
  return f && atoms(f) && n > 0 ? give(h, `m = n \\cdot M_r = ${comma(m[1], el)} \\cdot ${shown(mass(f), el)} ${equals(n * mass(f), el)}\\ \\mathrm{g}\\ (${rm(f)})`) : null;
}

const STRONG: Record<string, [acid: boolean, ions: number]> = { HCl: [true, 1], HBr: [true, 1], HI: [true, 1], HNO3: [true, 1], HClO4: [true, 1], NaOH: [false, 1], KOH: [false, 1], LiOH: [false, 1], 'Ca(OH)2': [false, 2], 'Ba(OH)2': [false, 2] };
function acidity(h: Heard): VoiceAction | null {
  const { el } = h, m = /^(?:το |the )?(?:ph|πε χα)(?= )(?: ειναι| εχει| has| is)?(?: το| ενα| a| the| of| του| ενοσ| ενα)* (?:(?:υδατικο(?:υ)? )?διαλυμα(?:τοσ)? |solution of |aqueous )?(.+)$/.exec(h.t);
  if (!m) return null;
  const c = /(?<![\p{L}\d.])(\d+(?:\.\d+)?|10 ?\^ ?-\d) ?(?:m|μ|mol\/l|mol l|molar)(?![\p{L}\d])/u.exec(m[1]);
  if (!c) return null;
  const f = compoundIn(h, m[1].replace(c[0], ' ').replace(/(?<!\p{L})(?:διαλυμα(?:τοσ)?|υδατικο(?:υ)?|solution|συγκεντρωσησ?|συγκεντρωση|concentration|aqueous|strong|ισχυρου|οξεοσ|acid)(?!\p{L})/gu, ' '));
  const s = f ? STRONG[f] : undefined, C = Number(c[1].replace(/^10 ?\^ ?/, '1e'));
  if (!f || !Object.hasOwn(STRONG, f) || !s || C < 1e-6 || C > 1) return null;
  const [acid, ions] = s, x = Number((C * ions).toPrecision(12)), p = -Math.log10(x), e = Math.round(p), ten = Math.abs(p - e) < 1e-9, val = ten ? String(Math.abs(e)) : comma((Math.round(p * 10) / 10).toFixed(1), el);
  const ion = acid ? '[\\mathrm{H_3O^+}]' : '[\\mathrm{OH^-}]', conc = ten ? `10^{${-e}}` : comma(String(x), el), sign = ten ? '=' : '\\approx';
  const first = `${ion} = ${ions > 1 ? `${ions} \\cdot ${comma(String(C), el)} = ` : ''}${conc}\\ \\mathrm{M}`;
  const last = acid ? `\\mathrm{pH} = -\\log ${ten ? conc : conc} ${sign} ${val}` : `\\mathrm{pOH} ${sign} ${val} \\Rightarrow \\mathrm{pH} = 14 - ${val} ${sign} ${ten ? 14 - e : comma((14 - Math.round(p * 10) / 10).toFixed(1), el)}`;
  return h.write ? give(h, `\\begin{gathered} ${first} \\\\ ${last} \\end{gathered}`, `pH (${el ? 'ισχυρός ηλεκτρολύτης, 25 °C' : 'strong electrolyte, 25 °C'})`) : give(h, `${first},\\ ${last}`, `${el ? 'Ισχυρός ηλεκτρολύτης, 25 °C' : 'Strong electrolyte, 25 °C'}`);
}

/** What an element always has in its compounds; hydrogen, oxygen and the halogens have their exceptions below. */
const ALWAYS: Record<string, number> = { F: -1, Li: 1, Na: 1, K: 1, Ag: 1, Mg: 2, Ca: 2, Ba: 2, Zn: 2, Al: 3 };
const METALS = ['Li', 'Na', 'K', 'Mg', 'Ca', 'Ba', 'Al'];
const GROUPS: Array<[RegExp, string, number]> = [[/SO4/, 'S', 6], [/NO3/, 'N', 5], [/CO3/, 'C', 4], [/PO4/, 'P', 5]];
function oxidation(h: Heard): VoiceAction | null {
  const m = /^(?:τον |ο |the )?(?:αριθμο(?:σ|ν)? οξειδωσησ|α ?ο|oxidation (?:number|state)) (?:του |τησ |of )?(.+?) (?:στο|στη|στην|στον|στα|σε|μεσα στο|in|on)(?: ιον| the)? (.+)$/.exec(h.t);
  // «… και έναν κύκλο»: one more thing is asked.
  if (m && / (?:και|and) /.test(` ${m[2]} `)) return null;
  if (!m) return null;
  const typedAs = [...h.raw.replace(/[₀-₉]/g, (c) => c.normalize('NFKC')).matchAll(/(?<![\p{L}\d])((?:[A-Z][a-z]?\d*|\((?:[A-Z][a-z]?\d*)+\)\d*)+)(?:\^?\(?(\d?)([+\-−⁺⁻])\)?)?(?![\p{L}\d])/gu)].filter((x) => atoms(x[1]));
  const last = typedAs[typedAs.length - 1], named = last && (typedAs.length > 1 || !/^[A-Z][a-z]?$/.test(last[1])) ? last : null;
  // An ion typed as SO4 2- or MnO4^-: the superscripts are read as they were typed.
  const ion = /([⁰¹²³⁴-⁹]?)([⁺⁻])/.exec(h.raw), charge = named?.[3] ? (Number(named[2] || 1)) * (/[+⁺]/.test(named[3]) ? 1 : -1) : ion ? Number((ion[1] || '1').normalize('NFKC')) * (ion[2] === '⁺' ? 1 : -1) : 0;
  const f = named?.[1] ?? compoundIn(h, m[2]), a = f && atoms(f);
  if (!f || !a || (/ιον|ion/.test(m[2]) && !charge)) return null;
  const symbol = typedAs.length > 1 && /^[A-Z][a-z]?$/.test(typedAs[0][1]) ? typedAs[0][1] : (() => { const s = /^([a-z]{1,2})$/.exec(m[1]); if (s) return Object.keys(a).find((e) => e.toLowerCase() === s[1]) ?? null; const one = elementIn(m[1]); return one && !leaves(one.rest).length ? ATOMS[one.z - 1][0] : null; })();
  if (!symbol || !(symbol in a)) return null;
  const all = Object.keys(a), state: Record<string, number> = {};
  if (all.length === 1) return charge ? null : give(h, '0', h.el ? `${symbol} στο στοιχείο ${f}` : `${symbol} in the element ${f}`);
  for (const e of all) if (e in ALWAYS) state[e] = ALWAYS[e];
  if ('H' in a) state.H = all.every((e) => e === 'H' || METALS.includes(e)) ? -1 : 1;
  if ('O' in a) { if ('F' in a) return null; state.O = /^(?:H2O2|Na2O2|K2O2|BaO2|Li2O2|CaO2|MgO2)$/.test(f) ? -1 : f === 'KO2' ? NaN : -2; }
  if (Number.isNaN(state.O)) return null;
  for (const e of ['Cl', 'Br', 'I']) if (e in a && !('O' in a) && all.filter((x) => ['F', 'Cl', 'Br', 'I'].includes(x)).length === 1) state[e] = -1;
  let open = all.filter((e) => !(e in state));
  if (open.length === 2) for (const [re, e, v] of GROUPS) if (re.test(f) && open.includes(e)) { state[e] = v; open = open.filter((x) => x !== e); }
  const atomsOut = open.includes(symbol) || !open.length;
  if (open.length > 1 || !atomsOut) return null;
  // The one asked for comes out of the sum, also when its number is known: that is what is being taught.
  const rest = all.filter((e) => e !== symbol), sum = rest.reduce((s, e) => s + a[e] * state[e], 0), x = (charge - sum) / a[symbol];
  // Two atoms of carbon in one molecule may differ: the average is no answer. Fe₃O₄ too.
  if (!Number.isInteger(x) || Math.abs(x) > 8 || (symbol in state && state[symbol] !== x) || (symbol === 'C' && a.C > 1) || (symbol === 'N' && a.N > 1 && 'H' in a && 'O' in a) || (symbol === 'S' && a.S > 1 && !/^\w+\(SO4\)\d$/.test(f) && f !== 'H2S2O7')) return null;
  const signed = (n: number) => (n > 0 ? `+${n}` : String(n)), way = all.map((e) => `${a[e] > 1 ? `${a[e]}` : ''}${e === symbol ? 'x' : a[e] > 1 ? `(${signed(state[e])})` : `(${signed(state[e])})`}`).join(' + ');
  const shownIon = charge ? `^{${Math.abs(charge) > 1 ? Math.abs(charge) : ''}${charge > 0 ? '+' : '-'}}` : '';
  return give(h, `${rm(f)}${shownIon}:\\ ${way} = ${charge > 0 ? '+' : ''}${charge} \\Rightarrow x = ${signed(x)}`, h.el ? `Αριθμός οξείδωσης του ${symbol}` : `Oxidation number of ${symbol}`);
}

const ACIDS: Record<string, [ion: string, protons: number]> = { HCl: ['Cl', 1], HBr: ['Br', 1], HI: ['I', 1], HNO3: ['NO3', 1], H2SO4: ['SO4', 2], H2CO3: ['CO3', 2], H3PO4: ['PO4', 3] };
const ALKALIS: Record<string, [ion: string, hydroxides: number]> = { NaOH: ['Na', 1], KOH: ['K', 1], LiOH: ['Li', 1], 'Ca(OH)2': ['Ca', 2], 'Mg(OH)2': ['Mg', 2], 'Ba(OH)2': ['Ba', 2], 'Al(OH)3': ['Al', 3] };
const equation = (left: string[], right: string[]): string | null => {
  const k = left.concat(right).every((x) => atoms(x)) ? balance(left, right) : null;
  if (!k || k.some((n) => n < 1)) return null;
  const line = (xs: string[], from: number) => xs.map((x, i) => `${k[from + i] > 1 ? k[from + i] : ''}${rm(x)}`).join(' + ');
  return `${line(left, 0)} \\rightarrow ${line(right, left.length)}`;
};
const REACTION = '(?:την |τη |the )?(?:χημικη )?(?:(?:εξισωση|αντιδραση|equation|reaction) )?(?:τησ |για την |of |for )?(?:the )?';
function reactions(h: Heard): VoiceAction | null {
  const { el } = h, verb = '(?:γραψε|δειξε|βαλε|ισοσταθμισε|δωσε|write|show|balance|give)(?: (?:μου|μασ|me|us|the equation for))? ';
  let m = new RegExp(`^(?:${verb})?${REACTION}(?:πληρη(?:σ)? |τελεια |complete )?(?:καυση(?:σ)?|combustion|burning) (?:του |τησ |of )(.+)$`).exec(h.t);
  if (m && (h.write || /^(?:δειξε|ισοσταθμισε|δωσε|show|balance|give)/.test(h.t) || /εξισωση|αντιδραση|equation|reaction/.test(h.t))) {
    const f = compoundIn(h, m[1]), a = f && atoms(f);
    if (!f || !a) return null;
    const all = Object.keys(a), out = all.every((e) => ['C', 'H', 'O'].includes(e)) && ('H' in a || f === 'CO' || f === 'C') && !['H2O', 'CO2', 'H2O2', 'H2CO3', 'O2'].includes(f) ? [...('C' in a ? ['CO2'] : []), ...('H' in a ? ['H2O'] : [])] : f === 'Mg' ? ['MgO'] : f === 'S' ? ['SO2'] : null;
    const line = out && equation([f, 'O2'], out);
    return line ? give({ ...h, write: true }, line, el ? 'Πλήρης καύση' : 'Complete combustion') : null;
  }
  m = new RegExp(`^(?:${verb})?${REACTION}(?:εξουδετερωση(?:σ)?|neutrali[sz]ation) (?:του |τησ |of |between |μεταξυ )?(.+?) (?:με|απο|και|with|by|and)(?: το| την)? (.+)$`).exec(h.t);
  if (!m) return null;
  // Each side is read on its own, also from the typed formulas.
  const side = (said: string) => { const raw = h.raw.split(/\s+/).find((x) => { const y = x.replace(/[^A-Za-z0-9()₀-₉]/g, '').replace(/[₀-₉]/g, (c) => c.normalize('NFKC')); return /[A-Z]/.test(y) && atoms(y) && y.toLowerCase().replace(/[()]/g, '') === said.replace(/[\s()]/g, ''); }); return raw ? raw.replace(/[^A-Za-z0-9()₀-₉]/g, '').replace(/[₀-₉]/g, (c) => c.normalize('NFKC')) : compoundIn({ ...h, raw: '' }, said); };
  const two = [side(m[1]), side(m[2])], acid = two.find((x) => x && Object.hasOwn(ACIDS, x)), base = two.find((x) => x && Object.hasOwn(ALKALIS, x));
  if (!acid || !base) return null;
  const [an, p] = ACIDS[acid], [cat, k] = ALKALIS[base], g = gcd(p, k), [nc, na] = [p / g, k / g], group = /\d/.test(an) && na > 1 ? `(${an})` : an;
  const line = equation([acid, base], [`${cat}${nc > 1 ? nc : ''}${group}${na > 1 ? na : ''}`, 'H2O']);
  return line ? give({ ...h, write: true }, line, el ? 'Εξουδετέρωση' : 'Neutralisation') : null;
}

// ---------------------------------------------------------------- mechanics

const UNIT: Array<[string, 'm' | 'v' | 'h', number]> = [
  ['m ?\\/ ?s|μετρα (?:το|ανα|στο) δευτερολεπτο|met(?:re|er)s per second', 'v', 1], ['km ?\\/ ?h|χιλιομετρα (?:την|ανα) ωρα|kilomet(?:re|er)s per hour', 'v', 1 / 3.6],
  ['kg|κιλ(?:α|ων|ο|ου)|χιλιογραμμ(?:α|ων|ο)|kilograms?|kilos?', 'm', 1], ['g|gr|γραμμαρι(?:α|ων)|grams?', 'm', 0.001], ['m|μετρ(?:α|ων|ο)|met(?:re|er)s?', 'h', 1],
];
const LAWS: Array<[string, Array<'m' | 'v' | 'h'>, (x: Record<string, string>, el: boolean) => string, (x: Record<string, number>) => number, string, [string, string]]> = [
  ['κινητικη(?:σ)? ενεργεια(?:σ)?|kinetic energy', ['m', 'v'], (x, el) => `K = \\frac{1}{2}m${el ? '\\upsilon' : 'v'}^2 = \\frac{1}{2} \\cdot ${x.m} \\cdot ${x.v}^2`, (x) => 0.5 * x.m * x.v * x.v, 'J', ['Κινητική ενέργεια', 'Kinetic energy']],
  ['(?:βαρυτικη(?:σ)? )?δυναμικη(?:σ)? ενεργεια(?:σ)?|(?:gravitational )?potential energy', ['m', 'h'], (x) => `U = mgh = ${x.m} \\cdot 10 \\cdot ${x.h}`, (x) => 10 * x.m * x.h, 'J', ['Δυναμική ενέργεια (g = 10 m/s²)', 'Potential energy (g = 10 m/s²)']],
  ['ορμη(?:σ)?|momentum', ['m', 'v'], (x, el) => `p = m${el ? '\\upsilon' : 'v'} = ${x.m} \\cdot ${x.v}`, (x) => x.m * x.v, 'kg \\cdot m/s', ['Ορμή', 'Momentum']],
  ['βαροσ|weight', ['m'], (x, el) => `${el ? 'B' : 'W'} = mg = ${x.m} \\cdot 10`, (x) => 10 * x.m, 'N', ['Βάρος (g = 10 m/s²)', 'Weight (g = 10 m/s²)']],
];
function mechanics(h: Heard): VoiceAction | null {
  const law = LAWS.filter(([name]) => new RegExp(`^(?:την |τη |το |η |the )?(?:${name}) `).test(h.t));
  if (law.length !== 1) return null;
  const [name, needs, way, of, unit, [gr, en]] = law[0], { el } = h, found: Record<string, number> = {};
  let rest = h.t.replace(new RegExp(name), ' ');
  for (const [u, what, k] of UNIT) {
    const re = new RegExp(`(?<![\\p{L}\\d.])(\\d+(?:\\.\\d+)?) ?(?:${u})(?![\\p{L}\\d/])`, 'u'), m = re.exec(rest);
    if (!m) continue;
    if (what in found) return null;
    found[what] = Number(m[1]) * k;
    rest = rest.replace(re, ' ');
  }
  if (Object.keys(found).length !== needs.length || !needs.every((x) => x in found) || leaves(rest, w('εχει|ειναι|σωματ(?:οσ|α|ιου)|αντικειμενου|μπαλασ|αυτοκινητου|μαζα(?:σ)?|ταχυτητα(?:σ)?|υψοσ|υψουσ|κινειται|βρισκεται|που|οταν|body|object|ball|car|mass|speed|velocity|height|moving|travelling|traveling|is|has|high|m|h|υ|v|=|ισο|does|have')).length) return null;
  if (Object.values(found).some((v) => Math.abs(v * 100 - Math.round(v * 100)) > 1e-6 && v > 0.01)) return null;
  const x = Object.fromEntries(needs.map((n) => [n, shown(found[n], el)]));
  return give(h, `${way(x, el)} ${equals(of(found), el)}\\ \\mathrm{${unit}}`, el ? gr : en);
}

/** The words after «βρες», «ποιο είναι» (h), and the whole sentence (all). */
export function schoolAnswer(h: Heard, all: Heard, room: Pick<RoomState, 'language'>): VoiceAction | null {
  return bases(h) ?? bases(all) ?? scientific(all) ?? scientific(h) ?? rounded(all) ?? truthTable(all, room) ?? lists(all) ?? sequences(all) ?? points(h) ?? amounts(all) ?? amounts(h) ?? acidity(h) ?? oxidation(h) ?? reactions(all) ?? mechanics(h);
}
