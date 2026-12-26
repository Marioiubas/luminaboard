/**
 * What a student types in an exam paper, brought to the plain form that `answers.ts` reads: «υ = √64 = 8 m/s», «το υπόλοιπο
 * είναι −8», «54 km/h» where m/s is asked, «16 κύτταρα», «15 < ΜΓ < 35». The rules of marking stay in `answers.ts`; here
 * nothing is ever judged right. Whatever cannot be brought to one plain answer without guessing comes back as it was, and
 * then it «cannot be read», which is said before the paper is handed in.
 */
import { digitsForWords } from '../finalAnswer';
import { compareMath, parseMath, variablesIn } from '../math/equivalence';
import { parseUnit, sameDim } from '../quantities';
import { inDegrees, readNumber, readNumbers, readSet, unitsAsked } from './answers';

/** An item; `stem` is what the whole question says before it. */
interface Asked { ask: string; unit?: string; label?: string; intro?: string; stem?: string }

/** The box on the paper takes this many characters: anything longer is not one answer. */
const LONGEST = 300;
const bare = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ς/g, 'σ');
/** Half a unit of the last decimal that was written; whole numbers are not rounded, as far as anyone can tell. */
const rounded = (s: string) => { const d = /^[^\d]*\d+[.,](\d+)[^\d]*$/.exec(s)?.[1].length; return d ? 0.51 * 10 ** -d : 0; };
const near = (a: number, b: number, by: number) => Math.abs(a - b) <= by * Math.max(Math.abs(a), Math.abs(b), 1e-12);

/** LaTeX and calculator signs, letters raised on the line, and a stop at the end. */
function plain(text: string): string {
  return text.normalize('NFC').replace(/[−–—]/g, '-').replace(/\$|\\(?:left|right|,|;|!|quad|displaystyle)(?![A-Za-z])/g, '').replace(/\\ /g, ' ')
    .replace(/(\d)\{,\}(?=\d)/g, '$1,').replace(/\\(?:cdot|times)(?![A-Za-z])/g, '·').replace(/\\(?:text|mathrm)\s*\{([^{}]*)\}/g, '$1')
    .replace(/\^\s*\{?\s*\\circ\s*\}?/g, '°').replace(/\\%/g, '%').replace(/\\approx(?![a-z])/g, '≈').replace(/\\infty(?![a-z])/g, '∞')
    .replace(/\\cup(?![a-z])/g, '∪').replace(/\\in(?![a-z])/g, '∈').replace(/\\leq?(?![a-z])/g, '≤').replace(/\\geq?(?![a-z])/g, '≥').replace(/\\neq?(?![a-z])/g, '≠')
    .replace(/\\(?:mathbb)\s*\{?\s*R\s*\}?/g, 'R')
    .replace(/[⁰¹²³⁴-⁹⁻⁺]*ˣ/g, (p) => `^(${[...p].map((c) => (c === 'ˣ' ? 'x' : c === '⁻' ? '-' : c === '⁺' ? '+' : String('⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c)))).join('')})`).replace(/\s+/g, ' ').trim();
}

/** A word that says the opposite, or that this is a bound: never to be thrown away as talk. */
const TURNS = /(?<!\p{L})(?:δεν|δε|μην?|οχι|εκτοσ|χωρισ|αντι|ουτε|πλην|not|πανω|κατω|τουλαχιστον|το πολυ|το λιγοτερο|μεχρι|εωσ|μεγαλυτερ\p{L}*|μικροτερ\p{L}*|λιγοτερ\p{L}*|περισσοτερ\p{L}*|αλλιωσ|ισωσ|μαλλον)(?!\p{L})/u;
const REJECTED = /απορρι|δεν\s+(?:ειναι\s+)?δεκτ|αδυνατ|(?<!\p{L})οχι(?!\p{L})/u;
const SO = /(?:⇒|⇔|=>|→|->|\\Rightarrow|∴|(?<!\p{L})(?:[άα]ρα|επομ[έε]νως|συνεπ[ώω]ς|οπ[όο]τε|δηλαδ[ήη]|τελικ[άα])(?!\p{L}))/giu;

/** The conclusion, without the remarks: «x = 3 (δεκτή), x = −12 απορρίπτεται» → «x = 3»; «D = 9, άρα 5» → «5». Empty when everything was rejected. */
function concluded(text: string): string {
  let s = text.replace(/\(\s*(?:[^()]*(?<!\p{L})[όο]χι(?!\p{L})[^()]*|[\p{L}\s.,]*(?:δεκτ|[σς]ωστ|περ[ίι]που|απαντ|μον[άα]δ)[\p{L}\s.,]*)\)/giu, ' ');
  const last = [...s.matchAll(SO)].pop();
  if (last && s.slice(last.index! + last[0].length).trim()) s = s.slice(last.index! + last[0].length);
  if (REJECTED.test(bare(s))) {
    // «4, απορρίπτεται»: it is what stands before the comma that goes.
    s = s.replace(/\s*[,.;]\s*(?=(?:που\s+|και\s+|αλλ[άα]\s+|η\s+οπο[ίι]α\s+)?(?:απορρ[ίι]π|δεν\s+(?:ε[ίι]ναι\s+)?δεκτ)[^\d]*(?:$|[,.;]))/giu, ' ');
    const kept = s.split(/;|,\s+|\s+(?:και|ή|ενώ|ενω|αλλά|αλλα)\s+|\.\s+/iu).filter((c) => c.trim() && !REJECTED.test(bare(c)));
    // «x = 3 ή x = 5, απορρίπτεται το 5»: which one was kept is what is left when the rejected value goes.
    const gone = s.split(/;|,\s+|\s+(?:ή|και)\s+|\.\s+/iu).filter((c) => REJECTED.test(bare(c))).flatMap((c) => c.match(/-?\d+(?:[.,]\d+)?/g) ?? []);
    const left = kept.filter((c) => { const v = readNumber(c.split('=').pop()!.trim()); return v === null || !gone.some((g) => readNumber(g) === v); });
    if (left.length !== 1) return '';
    s = left[0];
  }
  return s.replace(/\bκαι\s*$/u, '').replace(/[\s,.;:!]+$/u, '').replace(/^[\s,.:]+/u, '').trim();
}

/** «λ = 3 (το −3 απορρίπτεται)», «30° γιατί …», «8 πλευρές, οκτάγωνο»: a remark after the value, which is not part of it. */
function withoutRemark(s: string): string {
  const t = s.replace(/\s+προς\s+τ\p{L}{1,2}\s+\p{L}+$/iu, '').replace(/(?<=[\p{L}\d°%π)\]])\s+(?:γιατ[ίι]|επειδ[ήη]|αφο[ύυ]|δι[όο]τι|because)\s.*$/iu, '')
    .replace(/(?<=\d[^=,;<>]{0,16}?)\s+(?:για|όταν|οταν|στο|στη\s+θ[έε]ση|στο\s+σημε[ίι]ο)\s+\p{L}\s*=\s*[-\d.,/√π]+$/iu, '')
    .replace(/(?<=[\p{L}\d°%π])\s+\((?=[^()]*(?:\p{L}{3}|=))[^()]*\)$/u, '');
  const after = /^(.*[\d°%π\p{L}])\s*,\s*([^\d=<>()[\]]*)$/u.exec(t);
  return after && /\d/.test(after[1]) && /^\p{L}{4,}/u.test(after[2]) && !/απορρ|αρνητ|αντιθετ|λαθ|περισσ|λιγοτ/.test(bare(after[2])) && !TURNS.test(bare(after[2])) ? after[1] : t;
}

/** Words before the value that say only that it is the answer. */
const LEAD = /^(?:(?:η|ο|το|τα|οι|τη|την|τον|με|σε|στο|στα|στη|στην|για|κατά|κατα|περίπου|περιπου|ακριβώς|ακριβως|σχεδόν|σχεδον|απάντηση|απαντηση|αποτέλεσμα|αποτελεσμα|είναι|ειναι|ισούται|ισουται|ίσο|ισο|ίση|ιση|ίσος|ισος|βγαίνει|βγαινει|βρίσκω|βρισκω|βρήκα|βρηκα|έχω|εχω|έχουμε|εχουμε|υπάρχουν|υπαρχουν)(?!\p{L})[\s:]*)+/iu;
const IS = /^[^=<>]*(?<!\p{L})(?:ε[ίι]ναι|ισο[ύυ]ται|[ίι]σ[οηε]ς?\s+με|βγα[ίι]νει|γ[ίι]νεται)(?!\p{L})\s*:?\s*/iu;
/** Words that turn a sentence into its opposite when the question does not say them: «φθίνουσα στο …» where it asks for «αύξουσα». */
const SIDES = [['φθινουσ', 'αυξουσ'], ['κυρτη', 'κοιλη'], ['ελαχιστ|μικροτερ', 'μεγιστ|μεγαλυτερ'], ['θετικ', 'αρνητικ'], ['αριστερ', 'δεξι'], ['πλεονασμ', 'ελλειμ'], ['αυξηθ|αυξησ', 'μειωθ|μειωσ'], ['κερδ', 'ζημι'], ['αρχικ', 'τελικ'], ['μητερ', 'πατερ'], ['εσοδ', 'εξοδ|κοστ'], ['πεθαιν', 'επιβιων|επιζ']].map((p) => p.map((w) => new RegExp(w)));
const whole = (item: Asked) => `${item.stem ?? ''} ${item.intro ?? ''} ${item.ask}`;
function otherSide(s: string, item: Asked): boolean {
  const said = bare(s), ask = bare(item.ask);
  return /αδυνατ|ταυτοτ/.test(said) || SIDES.some(([a, b]) => (a.test(said) && !a.test(ask) && b.test(ask)) || (b.test(said) && !b.test(ask) && a.test(ask)));
}
/** «μεγαλύτερο από 5» is a bound; «το μεγαλύτερο βάρος είναι 120» answers a question about the greatest weight. */
const turned = (s: string, item: Asked): boolean => { const ask = bare(item.ask); return TURNS.test(bare(s).replace(/(?<!\p{L})(μεγαλυτερ|μικροτερ|περισσοτερ|λιγοτερ)\p{L}*(?!\p{L}|\s+(?:απο|του|ισ))/gu, (m, w: string) => (ask.includes(w) || /μεγιστ|ελαχιστ/.test(ask) ? '' : m))); };
const TALK = /^(?:(?!(?:μείον|μειον|πλην|ημ|συν|εφ|σφ|ρ[ίι]ζα|ln|log|sin|cos|tan|sqrt|π)(?!\p{L}))\p{L}+[.,:]?\s+)+(?=[-+]?[\d√π]|[(\[])/iu;
/** Words that carry nothing of their own. */
const NEUTRAL = /^(?:απαντ|αποτελ|βγα|βρ[ιη]σκ|βρηκ|γινετ|ειναι|εχει|εχουμ|εχω|ζητουμ|ισουτ|ισο|κανει|λυση|μονο|περιπ|ακριβ|πρεπ|προκυπτ|σχεδ|συνολ|τελικ|τιμη|υπαρχ|υπολογ|φταν|φθαν|χρειαζ|αρα|αυτ|δηλ|τοτε|πληρω|κοστιζ|λοιπον|επομεν|θεση|θεσεισ|αριθμ)/;
/**
 * Whether these words can be left out: the question says them too, or they carry nothing. «πλεόνασμα 40» where the
 * shortage is asked is not 40: what is not understood is not thrown away, a person reads it.
 */
function idle(words: string, item: Asked): boolean {
  const ask = bare(item.ask);
  return bare(words).split(/[^\p{L}]+/u).filter((w) => w.length > 3).every((w) => NEUTRAL.test(w) || new RegExp(`(?<!\\p{L})${w.slice(0, Math.max(4, Math.min(6, w.length - 2)))}`, 'u').test(ask));
}
function withoutTalk(s: string, item: Asked): string {
  if (turned(s, item) || otherSide(s, item)) return s;
  const said = IS.exec(s);
  const rest = (said && !/\d/.test(said[0]) && idle(said[0], item) ? s.slice(said[0].length) : s).replace(LEAD, '').trim();
  // «φτάνει σε 4 δευτερόλεπτα»: a sentence with one number in it.
  return rest.replace(TALK, (words) => (idle(words, item) ? '' : words));
}

/* ---------- One number ---------- */

/** Greek capitals that stand for the letter of a unit: 120 Ν, 2700 Κ, 5 Α. «Μ» stays, it is read where M is asked. */
const UNIT_TWIN: Record<string, string> = { Ν: 'N', Κ: 'K', Α: 'A', Τ: 'T', Η: 'H', Χ: 'x', ω: 'W' };
const inUnits = (s: string) => s.replace(/(?<!\p{L})κιλοτζ[άα]?ο?[ύυ]λ(?!\p{L})/giu, 'kJ').replace(/(?<!\p{L})τζ[άα]?ο?[ύυ]λ(?!\p{L})/giu, 'J').replace(/(?<!\p{L})ατμ[όο]σφαιρ\p{L}*/giu, 'atm').replace(/(?<=\p{L})\s+αν[άα]\s+(?=(?:μολ|mol|δευτ|[ώω]ρα|λεπτ|sec|s|m|μ[έε]τρ)\p{L}*$)/giu, '/').replace(/(?<!\p{L})μολ(?!\p{L})/giu, 'mol').replace(/(?<!\p{L})(k|m)?([ΝΚΑΤΗ])(?!\p{L})/gu, (_m, p: string | undefined, c: string) => (p ?? '') + UNIT_TWIN[c]).replace(/([a-z])\/δευτ\p{L}*|\/(?:sec|δευτ\p{L}*|δ)(?!\p{L})/giu, (_m, a?: string) => `${a ?? ''}/s`).replace(/(?<=\d\s*)μ(?=\/s)/g, 'm');
/** What is counted and never a unit: «16 μονάδες», «3 φορές». */
const COUNTED = /^(?:μοναδ|φορ|λυσ|ριζ|σημει|τιμ|τροπ|στοιχει|αριθμ|θεσ|βημα|επαναληψ|ατομ|στο συνολο|συνολικα)/;
/** The words after a number name what was asked: «Πόσοι δεσμοί …;» → «8 δεσμοί». «80 ώρες» does not answer «Πόσα κύτταρα υπάρχουν μετά από 3 ώρες;». */
function namesAsked(tail: string, item: Asked): boolean {
  const words = bare(tail).split(/[^\p{L}]+/u).filter((w) => w.length > 2), ask = bare(item.ask);
  if (!/^[\p{L}\s.]+$/u.test(tail) || !words.length || words.length > 4 || parseUnit(tail, true)) return false;
  const counted = [...ask.matchAll(/(?<!\p{L})ποσ(?:οι|εσ|α|ουσ)\s+([^;.,]{3,60})/gu)].map((m) => m[1].split(/\s(?:μετα|σε|στ\p{L}{1,3}|για|οταν|αν|ωστε|με|καθε|που)\s/u)[0]).join(' ');
  const before = [...ask.matchAll(/(\p{L}{3,})\s*,\s*ποσ(?:οι|εσ|α)\s/gu)].map((m) => m[1]).join(' ');
  const within = counted ? `${counted} ${before}` : ask;
  return words.every((w) => COUNTED.test(w) || (w.length > 3 && new RegExp(`(?<!\\p{L})${w.slice(0, Math.max(4, Math.min(6, w.length - 2)))}`, 'u').test(within)));
}

export interface Plain {
  text: string;
  /** The value is in another unit of the same kind: this many of them make one that is asked. */
  scale?: number;
  /** The number was read, but its unit measures something else. */
  odd?: true;
}

/** Powers of ten as calculators write them, a number in words, «5 στα 10». */
const IN_WORDS: Record<string, number> = { μηδεν: 0, ενα: 1, μια: 1, δυο: 2, τρια: 3, τρεισ: 3, τεσσερα: 4, τεσσερισ: 4, πεντε: 5, εξι: 6, επτα: 7, εφτα: 7, οκτω: 8, οχτω: 8, εννεα: 9, εννια: 9, δεκα: 10, εντεκα: 11, ενδεκα: 11, δωδεκα: 12, εικοσι: 20, τριαντα: 30, σαραντα: 40, πενηντα: 50, εξηντα: 60, εβδομηντα: 70, ογδοντα: 80, ενενηντα: 90, εκατο: 100, εκατον: 100, διακοσια: 200, τριακοσια: 300, τετρακοσια: 400, πεντακοσια: 500, εξακοσια: 600, επτακοσια: 700, εφτακοσια: 700, οκτακοσια: 800, οχτακοσια: 800, εννιακοσια: 900, εννεακοσια: 900 };
/** «διακόσια είκοσι νιούτον» → «220 νιούτον», «μείον έξι» → «-6». Each word smaller than the one before, or it is not one number. */
function spoken(src: string): string {
  const s = src.replace(/^(?:με[ίι]ον|πλην)\s+/iu, '-');
  if (/\d/.test(s)) return s;
  const words = s.replace(/^-/, '').split(/\s+/);
  let sum = 0, last = Infinity, i = 0;
  for (; i < words.length; i++) {
    const n = IN_WORDS[bare(words[i])];
    if (n === undefined || (i > 0 && (last < 20 || String(last).replace(/^./, '').length <= String(n).replace(/^./, '').length))) break;
    sum += n; last = n;
  }
  return i > 1 || (i === 1 && s.startsWith('-')) ? `${s.startsWith('-') ? '-' : ''}${sum} ${words.slice(i).join(' ')}`.trim() : s;
}
const digits = (src: string) => digitsForWords(((s: string) => (/\d/.test(s) ? s : s.replace(/(?<!\p{L})(?:μ[ίι]α|[έε]νας|[έε]ναν)(?!\p{L})/giu, '1')))(spoken(src))).replace(/(\d)\s*[EΕ]\s*([+-]?\d{1,2})(?![\d.,])/g, '$1*10^($2)').replace(/(\d\s*[xχ×*·]\s*10)\s*(-\d{1,2})(?!\d)/gi, '$1^($2)')
  .replace(/(\d)\s*[xχ×]\s*(?=\d)/gi, '$1*').replace(/\s+(?:περίπου|περιπου|ακριβώς|ακριβως)$/iu, '')
  .replace(/\s*(?:τοις\s+(?:εκατ[όο]ν?|100)|τα\s+εκατ[όο]|percent)(?!\p{L})/giu, '%');

/** One value with what stands after it, or null. */
function value(src: string, item: Asked, units: string[]): Plain | null {
  const s = src.trim().replace(/[.;,]$/, '').trim();
  if (!s) return null;
  if (readNumber(s, units) !== null) return { text: s };
  const named = inUnits(s);
  if (readNumber(named, units) !== null) return { text: named };
  const cut = /^([^]*?[\d)π√½¼¾∞]|[^]*?(?<![\p{L}])e)\s*([\p{L}°º%€²³/·*^⁻¹\d\s().-]*)$/u;
  // The shortest number whose tail means something.
  for (let i = 1; i < named.length; i++) {
    const head = named.slice(0, i).trim(), tail = named.slice(i).trim();
    if (!/^[\p{L}°º%€]/u.test(tail) || !cut.test(named)) continue;
    if (readNumber(head) === null) continue;
    // «2 e^2» or «3 ln2» is not a number with a unit.
    if (/[=√πe\^]\s*\(?[-\d]/u.test(tail) && !/\p{L}\s*\^?\s*-?\d/u.test(tail)) continue;
    if (/^(?:°|º|μο[ίι]ρ)/iu.test(tail) && !item.unit && !units.length) return /γων[ίι]|μο[ίι]ρ|°|circ/iu.test(item.ask) ? { text: head } : null;
    if (/^(?:€|ευρ[ώω])$/iu.test(tail)) {
      if (/^χιλ/.test(item.unit ?? '')) return { text: head, scale: 1000 };
      if (!item.unit && /€|ευρώ/u.test(whole(item))) return { text: head };
    }
    if (item.unit === '%' && /^%\s*(?:κ\.?\s*[βό]\.?|w\/w|κατά μάζα|κατα μαζα)$/iu.test(tail) && /w\/w|κατά μάζα/u.test(whole(item))) return { text: head };
    if (item.unit) {
      // Degrees Celsius and kelvin differ by 273, not by a factor.
      const cold = /^(?:°|º|ο)?\s*[CΚKС]$/u.exec(tail)?.[0], asks = /^(?:K|°C)$/.exec(item.unit)?.[0];
      if (cold && asks && (/K|Κ/u.test(cold) ? 'K' : '°C') !== asks) return { text: String(Math.round((readNumber(head)! + (asks === 'K' ? 273 : -273)) * 1e6) / 1e6) };
      const said = parseUnit(tail, true) ?? parseUnit(/^(\S+)\s+(?:\p{L}{5,}|(?:[A-Z][a-z]?\d*)+)$/u.exec(tail)?.[1] ?? '-', true), want = parseUnit(item.unit, true);
      // «ΔΗ = −2222 kJ» for the equation as it is written.
      if (said && item.unit === `${tail}/mol`) return { text: head };
      if (item.unit === '%' || !said || !want) continue;
      return sameDim(said.dim, want.dim) ? { text: head, ...(near(said.factor, want.factor, 1e-9) ? {} : { scale: want.factor / said.factor }) } : { text: head, odd: true };
    }
    if (namesAsked(tail, item)) return { text: head };
    const said = parseUnit(tail, true);
    if (!said) continue;
    // A unit named in the question, in other words: «σε mol/L», «τ.μ.» for an area.
    const kinds = [...whole(item).matchAll(/σε\s+\$?\\?(?:mathrm\{)?([\p{L}°/²³^]+)/giu)].map((m) => parseUnit(m[1], true)).filter((u) => u !== null);
    const unit = kinds.find((u) => sameDim(u!.dim, said.dim) && u!.dim.some(Boolean));
    if (unit) return { text: head, ...(near(said.factor, unit.factor, 1e-9) ? {} : { scale: unit.factor / said.factor }) };
    if (/εμβαδ/iu.test(item.ask) && /^(?:τ\.?\s*μ\.?|τετραγωνικ\p{L}*\s+μον[άα]δ\p{L}*|μ²|m²|m\^?2)$/iu.test(tail)) return { text: head };
  }
  return null;
}

const NAME = /^[\p{L}][\p{L}\p{M}\d₀-₉_{}'′]{0,7}(?:\s*\(\s*[\p{L}\d.,+\s-]{1,12}\s*\)|\s+\p{L}{1,3})?$/u;

/** «3 στα 10» is a share where a share is asked, and 3 where the 10 are given. */
function outOf(s: string, item: Asked): string {
  const m = /^(.*?)(\d+)\s+(?:στα|στις|στους|από τα|απο τα|από τις|απο τις)\s+(\d+)$/iu.exec(s);
  if (!m) return s;
  if (new RegExp(`(?<!\\d)${m[3]}(?!\\d)`).test(item.ask.replace(/[$.\\,{}]/g, ''))) return `${m[1]}${m[2]}`;
  return /πιθαν|ποσοστ|κλασμα|μεροσ|συχνοτητα/.test(bare(item.ask)) && !m[1].trim() ? `${m[2]}/${m[3]}` : s;
}
/** Small numbers in the genders that are counted, and none at all. */
const SMALL: Record<string, string> = { τρεισ: '3', τεσσερισ: '4', τεσσερεισ: '4', κανενα: '0', κανενασ: '0', καμια: '0', κανεισ: '0' };
const small = (s: string, item: Asked) => (/\d/.test(s) || !/ποσ(?:οι|εσ|α)(?!\p{L})/u.test(bare(item.ask)) ? s : s.replace(/^\p{L}+/u, (w) => SMALL[bare(w)] ?? w));

/** The answer to a question with one number. */
export function typedNumber(text: string, item: Asked): Plain {
  const units = unitsAsked(item);
  if (text.length > LONGEST) return { text };
  if (readNumber(text, units) !== null) {
    // A fraction next to a printed «%» may be the share itself: 1/4 for 25 %.
    return item.unit === '%' && /^\s*\d+\s*\/\s*\d+\s*$/.test(text) && Math.abs(readNumber(text)!) < 1 ? { text, scale: 0.01, odd: true } : { text };
  }
  const as = { text };
  // «στο x = 3» says where; it is the answer only when that is asked.
  if (/^[^\d=]*(?:στο|στη|στην|για|όταν|οταν|θέση|θεση|σημείο|σημειο)\s+\p{L}\s*=/iu.test(text.trim()) && !item.label && !/για ποι|ποτε|σε ποι|τιμ(?:η|εσ) του \$?[a-zα-ω]\$?(?!\p{L})|(?<!\p{L})(?:σε ποια )?θεση/u.test(bare(item.ask)) && !/(?<!\p{L})πού(?!\p{L})/iu.test(item.ask)) return as;
  const plainly = plain(text), isThat = plainly.search(/[\s,]+(?:δηλαδ[ήη]|δηλ\.?)\s/iu);
  if (isThat > 0 && !/\d/.test(concluded(plainly))) return typedNumber(plainly.slice(0, isThat), item);
  const s = digits(small(outOf(withoutTalk(withoutRemark(concluded(plainly)), item), item), item));
  if (!s || turned(s, item)) return as;
  // «3/4 ή 0,75», «x = 3 ή x = 3,0»: one value said twice. Two different values are not one answer.
  const twice = s.split(/\s+(?:ή|η|or)\s+|;\s*|,\s+(?=\p{L}\w{0,3}\s*=)/iu).filter(Boolean);
  if (twice.length > 1) {
    const each = twice.map((t) => typedNumber(t, item)), vs = each.map((t) => readNumber(t.text, units));
    return vs.every((v, i) => v !== null && !each[i].scale && !each[i].odd && Math.abs(v - vs[0]!) <= Math.max(1e-9 * Math.abs(v), rounded(each[i].text), rounded(each[0].text))) ? each[0] : as;
  }
  const parts = s.split(/\s*(?:=|≈|≃|≅)\s*/u).filter((p, i) => p || i);
  if (parts.length === 1) return value(parts[0], item, units) ?? as;
  if (parts.slice(1).some((p) => /\s(?:και|κι|and|ή)\s|,\s/iu.test(p))) return as;
  // «5 = ω».
  if (NAME.test(parts[parts.length - 1]) && value(parts[parts.length - 1], item, units) === null) parts.pop();
  const end = value(parts[parts.length - 1], item, units);
  if (!end) return as;
  // «10·2 = 20» ends in the answer. When the sum itself is wrong, a person looks at it.
  const v = readNumber(end.text, units)!;
  for (const p of parts.slice(0, -1)) {
    const in2 = /\p{L}/u.test(p) && !NAME.test(p) ? value(p, item, units) : null;
    // «2000·20 = 4000 J = 40 kJ»: a value on the way, in its own unit.
    if (in2?.scale && !in2.odd && !end.odd) { const a = readNumber(in2.text, units)! / in2.scale, b = v / (end.scale ?? 1); if (Math.abs(a - b) > 0.006 * Math.abs(b)) return as; continue; }
    const n = readNumber(inDegrees(p) ?? p);
    if (n === null || end.odd) continue;
    const by = Math.abs(n / v);
    if (n === v || (v !== 0 && n * v > 0 && (near(by, 1, Number.isInteger(n) && Number.isInteger(v) ? 0 : 0.006) || Math.abs(n - v) <= rounded(end.text) || (item.unit !== undefined && near(Math.log10(by), Math.round(Math.log10(by)), 0.01) && Math.round(Math.log10(by)) % 1 === 0)))) continue;
    if (NAME.test(p)) continue;
    return as;
  }
  return end;
}

/* ---------- Several numbers ---------- */

const squeezed = (s: string) => s.replace(/\\(?:mathrm|text)|[\s{}_$\\]/g, '').replace(/[₀-₉]/g, (c) => String('₀₁₂₃₄₅₆₇₈₉'.indexOf(c)));

/** «5CO + 2KMnO4 → …»: the coefficients, when the substances are those of the question. */
function coefficients(text: string, item: Asked): string | null {
  const s = squeezed(text), ask = squeezed(item.ask);
  if (!/(?:->|→|⇌|=|\\rightarrow)/.test(s) || !s.includes('+')) return null;
  const out: string[] = [];
  let from = 0;
  for (const term of s.split(/->|→|⇌|=|\+/)) {
    const m = /^(\d*)([A-Z][A-Za-z0-9()]*)$/.exec(term.replace(/[Α-Ω]/g, (c) => ({ Α: 'A', Β: 'B', Ε: 'E', Ζ: 'Z', Η: 'H', Ι: 'I', Κ: 'K', Μ: 'M', Ν: 'N', Ο: 'O', Ρ: 'P', Τ: 'T', Χ: 'X' } as Record<string, string>)[c] ?? c));
    const at = m ? ask.indexOf(m[2], from) : -1;
    if (!m || at < 0) return null;
    from = at + m[2].length;
    out.push(m[1] || '1');
  }
  return out.join(' ');
}

/** The answer to a question with several numbers in order; `count` is how many are asked. */
export function typedNumbers(text: string, item: Asked, count: number): string {
  if (text.length > LONGEST) return text;
  const units = unitsAsked(item);
  const s = plain(text).replace(/^(?:\p{L}\s*=\s*)?±\s*(\S+)$/u, count === 2 ? '-($1); $1' : '$&');
  const by = coefficients(s, item);
  if (by) return by;
  // «5-2-3-5» are numbers with dashes between them, not a subtraction.
  if (count > 1 && /^\d+(?:[.,]\d+)?(?:(?:-|\s-\s)\d+(?:[.,]\d+)?)+$/.test(s)) return s.split('-').map((x) => x.trim()).join(' ');
  const got = readNumbers(text, units);
  // «8,12, 10» for three numbers: here the comma was not a decimal one.
  if (got && got.length < count && /^[-\d,;\s]+$/.test(s)) { const all = s.split(/[\s,;]+/).filter(Boolean); if (all.length === count) return all.join('; '); }
  if (got && (got.length > 1 || count === 1)) return text;
  let t = withoutTalk(concluded(s.replace(/->|→|=>|⇒/g, ' | ')), item);
  if (turned(t, item)) return text;
  // A point or a list in brackets, with its name.
  t = t.replace(/^(?:\p{L}{1,3}(?:\s*[-∩∪]\s*\p{L}'?)?\s*=?\s*)?[([{]\s*([^()[\]{}]*)\s*[)\]}]$/u, '$1');
  if (/^-?\d+(?:,-?\d+)+$/.test(t.replace(/\s/g, ''))) { const list = t.replace(/\s/g, '').split(','); if (list.length === count) return list.join('; '); }
  const pieces = t.split(/\s*\|\s*|\s*;\s*|,\s+|\s+(?:και|κι|and|ή|η|or|μετά|μετα|ύστερα|υστερα)\s+|,(?=\s*\p{L})|\s+(?=\p{L}[\p{L}\d₀-₉_]{0,3}\s*=)|(?<=\d)\s+(?=-?\d)/iu).map((p) => p.trim()).filter(Boolean);
  const names: string[] = [], out: string[] = [];
  for (const p of pieces) {
    const name = /^([\p{L}][\p{L}\d₀-₉_]{0,3})\s*=/u.exec(p)?.[1];
    if (name) names.push(name);
    const v = typedNumber(p, item);
    if (v.scale || v.odd || readNumber(v.text, units) === null) return text;
    out.push(/\s/.test(v.text) ? String(readNumber(v.text, units)).replace('.', ',') : v.text.split('=').pop()!);
  }
  // «y = 10, x = 8»: whose number is whose has to be looked at.
  if (names.length > 1 && [...names].sort((a, b) => a.localeCompare(b)).join() !== names.join()) return text;
  return out.length >= Math.min(count, 2) && readNumbers(out.join('; '), units)?.length === out.length ? out.join('; ') : text;
}

/* ---------- Intervals ---------- */

const flat = (s: string) => squeezed(s).replace(/[χΧX]/g, 'x').replace(/[ψΨYυΥ]/g, 'y').replace(/[ΑΒΓΔΕΖΗΚΛΜΝΟΡΤ]|\\Gamma|Gamma|Delta|Lambda/g, (c) => ({ Α: 'A', Β: 'B', Ε: 'E', Ζ: 'Z', Η: 'H', Κ: 'K', Μ: 'M', Ν: 'N', Ο: 'O', Ρ: 'P', Τ: 'T', Gamma: 'Γ', Delta: 'Δ', Lambda: 'Λ' } as Record<string, string>)[c] ?? c).replace(/[·*]/g, '');

/** `about`: the ends were said in words that leave open whether they belong. */
export function typedSet(text: string, item: Asked): { text: string; about?: true } {
  if (text.length > LONGEST || readSet(text)) return { text };
  const ask = flat(item.ask);
  let ends = true;
  let s = withoutRemark(concluded(plain(text)).replace(/\s*\(?\s*(?:χωρ[ίι]ς|εκτ[όο]ς)\s+(?:τα\s+)?(?:[άα]κρα|αυτ[άα]|από τα άκρα|απο τα ακρα)\s*\)?$/iu, () => { ends = false; return ''; })).replace(/^(?:για\s+)?(?:π[άα]νω|περισσ[όο]τερ\p{L}*|μεγαλ[ύυ]τερ\p{L}*)\s+απ[όο]\s+([\d.,]+)(?:\s+\p{L}+)?$/iu, 'x > $1').replace(/^(?:για\s+)?(?:κ[άα]τω|λιγ[όο]τερ\p{L}*|μικρ[όο]τερ\p{L}*)\s+απ[όο]\s+([\d.,]+)(?:\s+\p{L}+)?$/iu, 'x < $1').replace(/(?<=[-+([,;:]\s*)[oοOΟ]{2}(?=\s*(?:[)\],;]|$))/g, '∞').replace(/(?<!\p{L})(?:το\s+)?(?:άπειρ|απειρ|απείρ)\p{L}*/giu, '∞').replace(/(?:σ[υύ]ν|\+)\s*∞/giu, '+∞').replace(/(?:πλ[ηή]ν|με[ιί]ον|-)\s*∞/giu, '-∞')
    .replace(/!=|<>|\\neq?/g, '≠').replace(/(?<!\p{L})δι[άα]φορ\p{L}*\s+(?:του|απ[όο]\s*(?:το)?)(?!\p{L})/giu, '≠')
    .replace(/(?<!\p{L})(?:μεγαλ[ύυ]τερ\p{L}*\s+(?:ή\s+|η\s+)?[ίι]σ\p{L}*\s+(?:του|απ[όο]\s*(?:το)?|με))(?!\p{L})/giu, '≥').replace(/(?<!\p{L})(?:μικρ[όο]τερ\p{L}*\s+(?:ή\s+|η\s+)?[ίι]σ\p{L}*\s+(?:του|απ[όο]\s*(?:το)?|με))(?!\p{L})/giu, '≤')
    .replace(/(?<!\p{L})μεγαλ[ύυ]τερ\p{L}*\s+(?:του|απ[όο]\s*(?:το)?)(?!\p{L})/giu, '>').replace(/(?<!\p{L})μικρ[όο]τερ\p{L}*\s+(?:του|απ[όο]\s*(?:το)?)(?!\p{L})/giu, '<')
    .replace(/\s*(?:∈|(?<!\p{L})αν[ήη]κ\p{L}*(?:\s+στ[οα])?(?!\p{L})|(?<=^\p{L}\s*)[EΕϵε](?=\s*[([]))\s*/giu, '∈')
    .replace(/([)\]])\s*(?:[UuυΥ∪]|,|;|\+|και|ή|η|or|and)\s*(?=[([])/giu, '$1 ∪ ');
  if (turned(s.replace(/(?<=απ[όο]\s.*)(?<!\p{L})(?:[έε]ως|μ[έε]χρι)(?!\p{L})/giu, '-'), item)) return { text };
  s = s.replace(/^(?:(?:η|το|τα|στο|στα|σε|για|όταν|οταν|είναι|ειναι|διάστημα|διαστημα|διαστήματα|διαστηματα|λύση|λυση|πεδίο ορισμού|πεδιο ορισμου|όλο|ολο|όλοι|ολοι|οι πραγματικοί|οι πραγματικοι|απάντηση|απαντηση)(?!\p{L})[\s:]*)+/iu, '').trim();
  // A unit after the interval.
  s = s.replace(/([)\]])\s*(?:[a-zμ°]{1,4}[²³]?|μέτρα|μετρα|μοίρες|μοιρες)$/iu, '$1');
  // «(1 5)», «(1 . 5)».
  s = s.replace(/([([])\s*(-?[\d∞.,/√π]*[\d∞π])\s+([+-]?[\d∞.,/√π]+)\s*([)\]])/g, '$1$2; $3$4');
  if (!otherSide(s, item)) s = s.replace(/^[\p{L}\s.,:']+\s(?=[([])/u, '');
  if (readSet(s)) return { text: s };
  // «|λ| > 4».
  const size = /^\|\s*\p{L}\s*\|\s*(<=?|>=?|≤|≥)\s*(.+)$/u.exec(s), most = size && readNumber(size[2]);
  if (size && most) return most < 0 ? { text } : { text: /[<≤]/.test(size[1]) ? (/[≤=]/.test(size[1]) ? `[-(${size[2]}); ${size[2]}]` : `(-(${size[2]}); ${size[2]})`) : /[≥=]/.test(size[1]) ? `(-∞; -(${size[2]})] ∪ [${size[2]}; +∞)` : `(-∞; -(${size[2]})) ∪ (${size[2]}; +∞)` };
  const between = /^(?:\p{L}\s+)?απ[όο]\s+(?:το\s+)?(.+?)\s+(?:[έε]ως|μ[έε]χρι|ως|στο)\s+(?:και\s+)?(?:το\s+)?(.+)$/iu.exec(s) ?? /^(?:\p{L}\s+)?(?:αν[άα]μεσα|μεταξ[ύυ])\s+(?:στο|στα|των|του|σε)?\s*(.+?)\s+και\s+(?:στο\s+|του\s+|το\s+)?(.+)$/iu.exec(s);
  if (between && !ends) { const t = `(${between[1]}; ${between[2]})`; return readSet(t) ? { text: t } : { text }; }
  if (between) {
    const t = `[${between[1]}; ${between[2]}]`;
    return readSet(t) ? { text: t.replace(/\[-∞/, '(-∞').replace(/∞\]$/, '∞)'), about: true } : { text };
  }
  // «15 < ΜΓ < 35», «-4 < x - y < 1»: what is between the signs is what the question is about.
  const held = /^([^<>≤≥=]+)([<>≤≥]=?|=<|=>)([^<>≤≥=]*\p{L}[^<>≤≥=]*)([<>≤≥]=?|=<|=>)([^<>≤≥=]+)$/u.exec(s);
  if (held && (/^\s*\p{L}\s*$/u.test(held[3]) || ask.includes(flat(held[3])))) {
    const [, a, p, , q, b] = held, t = /[>≥]/.test(p) && /[>≥]/.test(q) ? `${b}${q.replace('>', '<').replace('≥', '≤').replace('=>', '<=')}x${p.replace('>', '<').replace('≥', '≤')}${a}` : `${a}${p}x${q}${b}`;
    if (readSet(t)) return { text: t };
  }
  // «x ≥ 2 και x ≠ 3».
  const but = /^(.*?)(?:\s*,\s*|\s+)(?:και|με)?\s*\p{L}\s*≠\s*(-?[\d.,/√π]+)$/iu.exec(s), whole = but && readSet(but[1]), hole = but && readNumber(but[2]);
  if (whole && hole !== null && hole !== undefined) {
    const n = (x: number, end: string) => (x === Infinity ? '+∞' : x === -Infinity ? '-∞' : end), out: string[] = [];
    for (const [a, b, inA, inB] of whole) {
      const l = `${inA ? '[' : '('}${n(a, String(a))}`, r = `${n(b, String(b))}${inB ? ']' : ')'}`;
      if (a < hole && hole < b) out.push(`${l}; ${hole})`, `(${hole}; ${r}`); else out.push(`${l}; ${r}`);
    }
    if (readSet(out.join(' ∪ '))) return { text: out.join(' ∪ ') };
  }
  return { text };
}

/* ---------- Formulas ---------- */

const LOOKS: string[] = ['PΡρp', 'xχXΧ', 'yυψYΥ', 'vνυ', 'aαAΑ', 'kκKΚ', 'tτTΤ', 'nνηN', 'wω', 'oοOΟ', 'BΒβ', 'EΕ', 'HΗ', 'MΜμ', 'NΝ', 'LλΛl', 'QqΘ', 'RrΡ', 'Ss', 'Vv'];
const LETTER = /(?<![\p{L}\\])\p{L}(?![\p{L}])/gu;
const FUNCTIONS = /ημ|συν|εφ|σφ|ln|log|sin|cos|tan|exp|sqrt|abs|π/gi;

/** What may be meant by a formula, the most literal first. `loose`: meant perhaps, but written wrongly: a person looks. */
export function typedFormula(text: string, want: string, label = ''): Array<{ text: string; loose?: true }> {
  if (text.length > LONGEST) return [];
  let s = concluded(plain(text)).replace(/\\(?:mathrm|operatorname)?/g, (m) => (m.length > 1 ? '' : m)).replace(/\s*(?:,|με|για|όπου|οπου)\s*\p{L}\s*(?:[<>≤≥≠∈].*|αν[ήη]κ.*)$/iu, '').replace(/^(?:(?:η|το|ο|είναι|ειναι|(?!ρ[ίι]ζα)[α-ωά-ώ]{5,})(?!\p{L})[\s:]*)+/iu, '').replace(/\s+(?:και|με)\s+[α-ωά-ώ]{4,}.*$/iu, '').replace(/[\s,.;]+$/, '').trim();
  if (!s) return [];
  s = s.replace(/\)\s*:\s*(?=[(\d\p{L}])/gu, ')/');
  let vars: string[] = [];
  try { vars = [...variablesIn(parseMath(want))]; } catch { return []; }
  // Letters that look the same: a capital Ρ for P, a Greek χ for x.
  const has = new Set(vars);
  s = s.replace(LETTER, (c) => { if (has.has(c) || c === 'e' || c === 'π') return c; const twin = vars.filter((v) => LOOKS.some((l) => l.includes(c) && l.includes(v))); return twin.length === 1 ? twin[0] : c; });
  s = s.replace(/\p{L}+/gu, (w) => { if (w.replace(FUNCTIONS, '') !== w || w.length < 2 || w.length > 4) return w; return [...w].map((c) => (has.has(c) ? c : vars.filter((v) => LOOKS.some((l) => l.includes(c) && l.includes(v)))[0] ?? c)).join(''); });
  const name = /^\s*(\p{L})['′]*\s*(?:\(|=|$)/u.exec(label.replace(/\\\w+\{?|\$/g, ''))?.[1];
  const sides = s.split('=').map((x) => x.trim()).filter(Boolean);
  const out: Array<{ text: string; loose?: true }> = [];
  const add = (t: string, loose?: true) => { if (t && !out.some((o) => o.text === t)) out.push({ text: t, ...(loose ? { loose } : {}) }); };
  const isName = (x: string) => /^\p{L}\p{M}*[\d₀-₉_'′]*(?:\s*\^?\s*\(?-1\)?)?(?:\s*\(\s*\p{L}\s*\))?$/u.test(x) && !vars.includes(x);
  let zero = false;
  if (sides.length > 1 && isName(sides[sides.length - 1])) sides.pop();
  // «x² − 14x + 40 = 0» where its first side is asked.
  if (sides.length === 2 && sides[1] === '0' && !/^\s*0\s*$/.test(want)) { sides.pop(); zero = true; }
  const last = sides[sides.length - 1];
  // «f′(x) = …» with «… = 0»: the next step of the work got mixed in.
  add(last, zero && name ? true : undefined);
  // x2 is x² where nothing else of the kind is asked.
  const raised = last.replace(/(?<![\p{L}\d_])(\p{L})([2-9])(?!\d)/gu, '$1^$2').replace(/(\))([2-9])(?![\d(\p{L}])/gu, '$1^$2');
  if (raised !== last && !/\p{L}_?\{?[1-9₁-₉]/u.test(want)) add(raised);
  // «3x + 4y = 25» for «y = …»: the same line. Solved when it is of the first degree in y.
  if (name && sides.length === 2 && !vars.includes(name)) {
    const y = [...(sides.join(' ').match(LETTER) ?? [])].find((c) => c === name || LOOKS.some((l) => l.includes(c) && l.includes(name)) && !vars.includes(c));
    if (y && !isName(sides[0])) {
      const at = (by: string) => `(${sides[0]})-(${sides[1]})`.replace(LETTER, (c) => (c === y ? `*(${by})` : c)).replace(/(^|[-+*/(^])\*/g, '$1');
      const [f0, f1, f2] = ['0', '1', '2'].map(at);
      const slope = `(${f1})-(${f0})`;
      try {
        const x = vars[0] ?? 'x';
        if (compareMath(`(${f2})-(${f1})`, slope).verdict === 'equal' && compareMath(slope, '0').verdict === 'different' && compareMath(slope, slope.replace(LETTER, (c) => (c === x ? '(3)' : c))).verdict === 'equal') return [{ text: `-(${f0})/(${slope})` }];
      } catch { /* Not a line. */ }
    }
  }
  // e^2x is read as e²·x; nearly always e^(2x) was meant. So is 1/2x.
  const wide = last.replace(/\^\s*(-?\d*(?:[.,]\d+)?\p{L})(?![\p{L}(])/gu, '^($1)');
  if (wide !== last) add(wide, true);
  return out;
}

/** «όχι 2x»: the opposite is said, whatever stands after it. */
export const refuses = (s: string): boolean => s.length <= LONGEST && /(?<!\p{L})(?:οχι|δεν|εκτοσ|απορριπτ\p{L}*)(?!\p{L})/u.test(bare(concluded(plain(s)) || 'όχι'));
/** Words we did not understand are not letters multiplied together. */
export const hasWords = (s: string): boolean => /[α-ωά-ώ]{5,}/iu.test(s);
/** Whether the marker will be able to read a formula at all; what is asked is not known here. */
export const readsAsFormula = (text: string, label = ''): boolean => [{ text: text.split('=').pop()! }, ...typedFormula(text, 'x', label)].some((t) => { try { parseMath(t.text); return !hasWords(t.text); } catch { return false; } });

/* ---------- Words ---------- */

/** «vocatus, -a, -um sim»: the three genders after the first are how the book writes it. */
export const typedLatin = (s: string): string => s.replace(/\s*[,/]?\s*\(?\s*-\s*(?:a|ae)\s*[,/]?\s*-\s*(?:um|a)(?!\p{L})\s*\)?/giu, ' ');
