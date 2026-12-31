import { clean } from './derived';
import { parseMath, variablesIn, type Node } from './equivalence';
import { bare } from './fair';
import { near } from './facts';
import { fill } from './numbers';
import { B, D, N, ev } from './params';
import type { StepCheck, StepLine } from './steps';
import { attempt } from './truth';

/**
 * Linked rates of change: x²(t) + y²(t) = 25, x'(t₀) = 2, and the question is y'(t₀). The quantities and their rates are
 * letters that satisfy the relations on the page and the derivatives of those relations, worked out here. A line holds when
 * it is true at every point that satisfies them, and it is «wrong» only when it is true at none.
 */
type Lang = 'el' | 'en';
type Point = Record<string, number>;
type Said = [string, string];
type Mark = 'ok' | 'given' | 'care' | 'wrong' | null;
/** Marks a letter that was written at the moment t₀. */
const THEN = '\uE000';

/** dθ/dt as θ'(t), without the article of «η ταχύτητα» and without a remark or an equation in brackets. */
const plainer = (t: string) => t
  .replace(/\\?d?frac\s*\{\s*d\s*(\p{L}\d?)\s*\}\s*\{\s*d\s*t\s*\}|(?<!\p{L})d(\p{L}[\d₀-₉]?)\s*\/\s*dt(?!\p{L})/gu, (_z, a, b) => `${a ?? b}'(t)`)
  .replace(/([a-zA-Z])(?=(?:ημ|συν|εφ|σφ)(?!\p{L}{3}))/gu, '$1 ')
  .replace(/(?<![\p{L}\d)])[ηοΗΟή]\s+(?=(?!(?:ημ|συν|εφ|σφ|ln)(?!\p{L}{3}))\p{L}{3})/gu, ' ')
  .replace(/\((?=[^()]*(?<!\p{L})(?!ημ|συν|εφ|σφ|sqrt)\p{L}{4})[^()=]*\)/gu, ' ').replace(/\(([^()=]*(?:\([^()]*\)[^()=]*)*=[^()=]*)\)/g, ' : $1 : ');

const MATHS = /(?:ημ|συν|εφ|σφ|ln|log|sin|cos|tan|cot|exp|sqrt)$/;
/** The moment: t, t₀, t₁, or a number when the page has x(t) too. */
const T = String.raw`t\d?|t_0|t_\{0\}`;
/** Words after which a line says what is given or wanted, not what follows. */
const GIVEN = /(?<!\p{L})(?:για|αν|εάν|όταν|έστω|με|θέτω|δίνεται|δίνονται|δεδομένα|όπου|στιγμή|ισχύει|θέλω|θέλουμε|ζητ\p{L}*|πρέπει|τότε που|if|when|let|for|with|where|given|want|need|at)(?!\p{L})/iu;
const SO = /(?<!\p{L})(?:άρα|οπότε|επομένως|συνεπώς|δηλαδή|so|hence|thus|therefore)(?!\p{L})|[⇒⇔]/iu;
const ASKS = /[;?]\s*$|(?<!\p{L})(?:να\s+(?:βρ|υπολογ|δείξ|αποδείξ)\p{L}*|βρείτε|υπολογίστε|find|show that|how fast)(?!\p{L})/iu;
const UNIT = String.raw`(?:k|c|d|m)?m[²³]?(?:\^\d)?|rad|μονάδ\p{L}*|μον\.?|τ\.?\s?μ\.?|lt|L|€|ευρώ|χιλ\.?\s*ευρώ|μέτρα|μοίρες|°|μ\.?|k?Pa|atm|bar|m?A|k?V|Ω|k?W|N|k?J|kg|g|°?C|mol`;
export const UNITS = new RegExp(String.raw`(?<=[\d)}πe²³])\s*(?:${UNIT})?\s*(?:/|ανά|per)\s*(?:s(?:²|\^2)?|sec|min|h|hr|λεπτ\p{L}*|δευτ\p{L}*|ώρα|μήνα|η?μέρα|έτος|χρόνο|εβδομάδα|μονάδα|κομμάτι)(?![\p{L}(])(?:\.)?|(?<=[\d)}π])\s+(?:${UNIT})(?![\p{L}('])`, 'gu');
/** The same where s is a quantity of the page: then 10/s is a fraction. */
const UNITS_S = new RegExp(String.raw`(?<=[\d)πe²³])\s*(?:${UNIT})\s*(?:/|ανά|per)\s*(?:s(?:²|\^2)?|sec|min|h|hr|λεπτ\p{L}*|δευτ\p{L}*|ώρα|μήνα|η?μέρα|έτος|χρόνο|εβδομάδα|μονάδα|κομμάτι)(?![\p{L}(])(?:\.)?|(?<=[\d)π])\s+(?:${UNIT})(?![\p{L}('])`, 'gu');

interface Claim { sides: Node[]; row: number; words: string; so: boolean; text: string; rough: boolean; instant: boolean; early: boolean }

/** «μειώνεται με ρυθμό 2 cm/s»: the number after a verb that says less, with nothing else happening in between. */
const LESS = /(?:μειών|ελαττών|κατεβαίν|κατέρχ|πέφτ|πλησιάζ|αδειάζ|λιών|συρρικν|ξεφουσκών|decreas|approach|falling|falls|descend|shrink|melts)\p{L}*((?:(?!αυξ|απομακρ|μεγαλ|ανεβ|ανέρχ|φουσκ|όταν|ενώ|increas|grow|while|when)[^\d=.;·:]){0,80}?)(\d+(?:[.,]\d+)?)\s*(π?)\s*([^\s\d,.;]*\/|(?:\p{L}+\s+){0,2}(?:ανά|το|την|τον|κάθε|per|every)(?!\p{L}))?/giu;
const SOLIDS: Array<[RegExp, string, string, Said]> = [
  [/κών(?!\p{L}*\s*τομ)|(?<!\p{L})cone/iu, 'V', 'π*r^2*h/3', ['Ο όγκος του κώνου είναι $\\frac{1}{3}πr^2h$.', 'The volume of a cone is $\\frac{1}{3}πr^2h$.']],
  [/κύλινδρ|κυλινδρ|cylind/iu, 'V', 'π*r^2*h', ['Ο όγκος του κυλίνδρου είναι $πr^2h$.', 'The volume of a cylinder is $πr^2h$.']],
  [/σφαίρ|σφαιρ|sphere|spheric/iu, 'V', '4*π*r^3/3', ['Ο όγκος της σφαίρας είναι $\\frac{4}{3}πr^3$.', 'The volume of a sphere is $\\frac{4}{3}πr^3$.']],
  [/σφαίρ|σφαιρ|sphere|spheric/iu, 'E', '4*π*r^2', ['Το εμβαδόν της επιφάνειας της σφαίρας είναι $4πr^2$.', 'The surface area of a sphere is $4πr^2$.']],
];
const SOLID = [/κών|κωνικ|(?<!\p{L})cone/iu, /κύλινδρ|κυλινδρ|cylind/iu, /σφαίρ|σφαιρ|sphere|spheric/iu, /κύβ|πυραμίδ|πρίσμ|cube|pyramid|prism/iu];

/** Letters are called by the words beside them: «έστω x το μήκος», «ύψος h». */
const flatWord = (w: string) => w.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ς/g, 'σ').slice(0, 5);
const QUANTITY = 'μήκο|πλάτο|ύψο|υψο|βάση|βάσε|πλευρ|ακτίν|ακμή|ακμ|διάμετρ|διαγών|απόστασ|αποστάσ|στάθμ|σκιά|κορυφ|κάθετ|γωνί|όγκ|εμβαδ|περίμετρ|υποτείν|τετμημέν|τεταγμέν|length|width|height|radius|base|side|edge|distance|depth|βάθο';
const SHORT: Record<string, string[]> = { υψοσ: ['h', 'υ'], ακτιν: ['r', 'ρ', 'R'], τετμη: ['x'], τεταγ: ['y'], ογκοσ: ['V'], ογκου: ['V'], εμβαδ: ['E', 'Ε'], heigh: ['h'], radiu: ['r'] };
interface Told { letter: string; rate: boolean; n: number; sure: boolean }
/** «το ύψος αυξάνεται με 2 cm/s ενώ η βάση μειώνεται με 3 cm/s, όταν το ύψος είναι 10 cm»: what the exercise says of each letter. */
export function toldOf(typed: string[], letters: Set<string>): Told[] {
  const asked = typed.filter((t, i) => i === 0 || i < 3 && (ASKS.test(t) || !/=|⇔/.test(t)) && (t.match(/(?<!\p{L})\p{L}{3,}/gu) ?? []).length > 4).map((t) => t.replace(/\$/g, '').replace(/[−–]/g, '-')).join('\n'), page = typed.join('\n').replace(/\$/g, '');
  const names = new Map<string, string | null>(), sure = new Set<string>(), has = (v: string) => letters.has(v);
  const call = (w: string, v: string) => { const k = flatWord(w); if (!has(v)) return; if (names.has(k) && names.get(k) !== v) names.set(k, null); else { names.set(k, v); sure.add(k); } };
  for (const m of page.matchAll(new RegExp(`(?<!\\p{L})((?:${QUANTITY})\\p{L}*)\\s+(?:του\\s+|της\\s+|είναι\\s+|έστω\\s+)?(\\p{L}\\d?)(?![\\p{L}'’΄])(?!\\s+(?:το|η|την|the)\\s+(?:${QUANTITY}))`, 'giu'))) if (!/^[ηοΗΟ]$/.test(m[2])) call(m[1], m[2]);
  for (const m of page.matchAll(new RegExp(`(?<![\\p{L}'])(\\p{L}\\d?)(?:\\s*\\(\\s*t\\s*\\))?\\s*(?:είναι|:|=)?\\s*(?:το|η|την|τη|οι|the)\\s+((?:${QUANTITY})\\p{L}*)`, 'giu'))) call(m[2], m[1]);
  for (const m of page.matchAll(new RegExp(`(?<![\\p{L}'])(\\p{L}\\d?)\\s*[:=]\\s*((?:${QUANTITY})\\p{L}*)`, 'giu'))) call(m[2], m[1]);
  for (const [k, vs] of Object.entries(SHORT)) if (!names.has(k)) { const v = vs.filter(has); if (v.length === 1 && ![...names.values()].includes(v[0])) names.set(k, v[0]); }
  /** The last quantity named before this place, in the same part of the sentence. */
  const who = (before: string, verb: boolean): { v: string; sure: boolean } | null => {
    const part = before.split(/[.;·\n]|(?<!\p{L})(?:ενώ|όταν|while|when)(?!\p{L})/u).pop()!;
    const all = [...part.matchAll(new RegExp(`(?<!\\p{L})(?:((?:${QUANTITY})\\p{L}*)|(\\p{L}\\d?)(?=\\s*(?:\\(\\s*t\\s*\\)\\s*)?(?:$|(?:του|της|να|που|αυξ|μει|ελατ|μεγαλ|είναι|γίν|=)))(?!\\p{L}))`, 'giu'))];
    const m = all.pop();
    if (!m || m[2] && !has(m[2])) return null;
    // «… και η παραγωγή αυξάνεται»: something else came in between.
    const gap = part.slice(m.index + m[0].length);
    if (/(?<!\p{L})(?:η|ο|οι|το|τα|the)\s+\p{L}{3}|(?<!\p{L})(?:στιγμή|moment|instant)/iu.test(gap) || verb && /[=<>]/.test(gap) || (gap.match(/\p{L}{2,}/gu) ?? []).length > 4) return null;
    if (m[2]) return { v: m[2], sure: true };
    // «μήκος x»: the letter follows.
    const k = flatWord(m[1]), v = names.get(k);
    return v ? { v, sure: sure.has(k) } : null;
  };
  const out: Told[] = [], num = (t: string) => Number(t.replace(',', '.'));
  for (const m of asked.matchAll(/(αυξάν|αυξαν|μεγαλών|μεγαλώσ|μειών|ελαττών|μικραίν|συρρικν|increas|grow|decreas|shrink)\p{L}*((?:\s+\p{L}+){0,6}?)\s+(\d+(?:[.,]\d+)?)\s*(π(?!\p{L}))?\s*(?:[^\s\d,.;]*\s*(?:\/|ανά|per)|(?:\p{L}+\s+)?(?:το|την|τη|κάθε)\s+(?:δευτ|λεπτ|ώρα|sec))/giu)) {
    if (/(?<!\p{L})(?:όταν|ενώ|που|while|when)(?!\p{L})/iu.test(m[2]) || /ονται/.test(m[0])) continue;
    const w = who(asked.slice(0, m.index), true);
    if (w) out.push({ letter: w.v, rate: true, n: (/^(?:αυξ|μεγ|inc|gro)/i.test(m[1]) ? 1 : -1) * num(m[3]) * (m[4] ? Math.PI : 1), sure: w.sure });
  }
  const from = asked.search(/(?<!\p{L})(?:όταν|στιγμή|when|instant|moment)/iu);
  if (from >= 0) for (const m of asked.slice(from).matchAll(/(?<!\p{L})(?:είναι|γίνει|γίνεται|ίσ[οηα]\s+με|is|=)\s+(\d+(?:[.,]\d+)?)\s*(?:cm|dm|km|m|μ\.?|εκ\.?|μέτρα)?(?=\s*(?:$|[,.;\n]|και|ενώ|and|είναι))/giu)) {
    const w = who(asked.slice(0, from + m.index), false);
    if (w) out.push({ letter: w.v, rate: false, n: num(m[1]), sure: w.sure });
  }
  // «… και το πλάτος 6 cm».
  if (from >= 0) for (const m of asked.slice(from).matchAll(new RegExp(`(?<!\\p{L})(?:${QUANTITY})\\p{L}*\\s+(?:(?:του|της|its)\\s+)?(\\d+(?:[.,]\\d+)?)\\s*(?:cm|dm|km|m)(?![\\p{L}/²³^])`, 'giu'))) { const v = names.get(flatWord(m[0])); if (v) out.push({ letter: v, rate: false, n: num(m[1]), sure: sure.has(flatWord(m[0])) }); }
  // «η διάμετρος αυξάνεται με 4 cm/s», where the letter is the radius: half of it.
  if (!names.get('διαμε')) { const v = names.get('ακτιν') ?? names.get('radiu'), m = /διάμετρ\p{L}*[^.;,\n]{0,40}?(αυξάν|μεγαλών|μειών|ελαττών|μικραίν)\p{L}*\s+(?:\p{L}+\s+){0,3}(\d+(?:[.,]\d+)?)\s*(?:cm|dm|km|mm|m)\s*\/\s*(?:s|sec|min|h)(?!\p{L})/iu.exec(asked); if (v && m && !/ακτίν\p{L}*[^.;\n]{0,30}(?:αυξάν|μεγαλών|μειών|ελαττών|μικραίν)/iu.test(asked)) out.push({ letter: v, rate: true, n: (/^(?:αυξ|μεγ)/i.test(m[1]) ? 0.5 : -0.5) * num(m[2]), sure: true }); }
  // Said twice of one letter: it cannot be told which is meant.
  return out.filter((q) => out.filter((z) => z.letter === q.letter && z.rate === q.rate && !near(z.n, q.n, 1e-9)).length === 0);
}

export function rates(c: StepCheck, text: string, lang: Lang): StepCheck {
  const now = moving(c, text, lang);
  // λ′ of the scattered ray, E′ after the collision: another value, and no rate, in an exercise that has no rates.
  const says = now.lines.find((l) => l.line === now.first && l.status === 'wrong')?.say ?? '';
  return now !== c && now.first !== c.first && says && (/(?<!\p{L})(\p{L})['’′]\s*=\s*(?:\d+\s*[·*]?\s*)?\1(?![\p{L}'’′])/u.test(text) || /(?:\p{L}{4,}.*){3}/u.test(text.trim().split('\n')[0]) && !/ρυθμ|παροχ|[xyhrθφ]['’′]\s*(?:=|[·*]|\()|παραγωγ|παράγωγ|γρήγορ|γρηγορ|\(\s*t|d\s*t(?!\p{L})/iu.test(text)) ? c : now;
}
function moving(c: StepCheck, text: string, lang: Lang): StepCheck {
  // x_A, the abscissa of A: a letter of its own.
  const low = [...new Set([...text.matchAll(/(?<!\p{L})([xyE])_\{?([A-ZΑ-Ω])\}?(?!\p{L})/gu)].map((m) => m[0]))], spare = [...'ξζχψqwp'].filter((q) => !new RegExp(`(?<!\\p{L})${q}(?!\\p{L}{2})`, 'u').test(text));
  if (low.length && low.length <= spare.length) {
    const by = new Map(low.map((q, i) => [q, spare[i]])), plain = [...by].reduce((t, [q, v]) => t.split(q).join(v), text);
    const got = whole(c, plain, lang), back = (t?: string) => t && [...by].reduce((z, [q, v]) => z.replace(new RegExp(`(?<=\\$[^$]*)${v}(?=[^$]*\\$)`, 'gu'), q), t), shown = text.split('\n');
    return got === c ? c : { ...got, lines: got.lines.map((l) => ({ ...l, text: (shown[l.line - 1] ?? l.text).trim(), ...(l.say ? { say: back(l.say) } : {}), ...(l.slip ? { slip: back(l.slip) } : {}) })) };
  }
  return whole(c, text, lang);
}
function whole(c: StepCheck, text: string, lang: Lang): StepCheck {
  const state = { stuck: false, used: false };
  const one = linked(c, text, lang, true, state);
  // What was understood from the words does not fit the rest: without it.
  return state.used && state.stuck ? linked(c, text, lang, false, state) : one;
}
function linked(c: StepCheck, text: string, lang: Lang, listen: boolean, state: { stuck: boolean; used: boolean }): StepCheck {
  const typed = text.split('\n').slice(0, 40), rows = typed.map((t) => clean(plainer(t.slice(0, 400))).replace(/≈|≃/g, '≅').replace(/(\d+(?:[.,]\d+)?)\s*(?:°|μοίρες|\^\\circ|\^\{\\circ\})/g, '($1π/180)')
    // «α) x = 1: …  β) x = e: …» on one line.
    .replace(/(?<=\S)\s+[α-δa-d]\)\s*(?=\p{L}\d?\s*=[^=:]*:)/gu, ', '));
  const page = rows.join('\n');
  if (!/'/.test(page) || /∫|\\int|lim|\\begin/.test(page)) return c;
  /** The letters that change: x(t), x'(t₀), and x' alone when the page speaks of time or of rates. */
  const timed = new Set([...page.matchAll(new RegExp(String.raw`(\p{L}\d?)(?:['²³]|\^\d)*\s*\(\s*(?:${T})\s*\)`, 'gu'))].filter((m) => !MATHS.test(page.slice(0, m.index) + m[1])).map((m) => m[1]));
  const primed = new Set([...page.matchAll(/(\p{L}\d?)\s*'+(?!\s*\(\s*(?!t)[^()]*\))/gu)].map((m) => m[1]));
  if (!timed.size && (primed.size < 2 || /(?<!\p{L})(?:[fg]|h(?=\s*'\s*\(\s*x))\s*'/u.test(page))) return c;
  // Without x(t), a prime may also mean «after» (υ₁' in a collision, P'V' of a gas), the complement of an event, or another point.
  if (!timed.size && (![...primed].some((v) => /\p{Ll}/u.test(v)) && !/\p{L}\s*\/\s*(?:s|sec|min|h)(?!\p{L})/u.test(page) || !/ρυθμ|(?<!\p{L})rate/iu.test(page) && /'[ \t]*[²³^]/.test(page) || /\p{L}(?:\d|[₀-₉]|_\S+)\s*'|(?<!\p{L})P\s*\(\s*[A-ZΑ-Ω]\s*'|κρούσ|συγκρού|collision|(?<!\p{L})(?:μετά|after)(?!\p{L})/iu.test(page) || /\p{Lu}'[ \t]*[·*]?[ \t]*\p{Lu}[ \t]*'/u.test(page))) return c;
  const moving = new Set([...timed, ...primed].filter((v) => v !== 't'));
  if (moving.size < 2 || /''/.test(page)) return c;
  // x(t), υ(t) = x'(t), α(t) = υ'(t): one motion, not linked quantities. Its derivatives were already compared.
  if ([...moving].every((v) => /^[xsyυvuαa]$/u.test(v)) && [...moving].some((v) => /^[υvu]$/u.test(v)) && [...moving].filter((v) => /^[xsy]$/.test(v)).length === 1 && new RegExp(`(?<!\\p{L})[υvu]\\s*\\(\\s*t\\s*\\)\\s*=\\s*[xsy]\\s*'\\s*\\(\\s*t\\s*\\)`, 'u').test(page)) return c;

  const of = new Set<string>();
  // E(x) = 90x − x² with x(t): what depends on x changes too.
  for (const m of page.matchAll(/(?<!\p{L})([A-ZΑ-Ωλ])\s*\(\s*([a-zα-ω])\s*\)\s*=/gu)) if (moving.has(m[2]) && m[2] !== 't') { moving.add(m[1]); of.add(`${m[1]}${m[2]}`); }
  const own = moving.has('s') || /(?<![\p{L}/]|\/\s)s\s*[=²]/u.test(page);

  /** x²(t), (x(t))², x'(t₀), E(x) as one letter each. */
  const flat = (s: string) => s
    .replace(new RegExp(String.raw`(\p{L}\d?)((?:['²³]|\^\d)*)\s*\(\s*(?:${T})\s*\)`, 'gu'), (z, f, k, at, all) => (!moving.has(f) || MATHS.test(all.slice(0, at) + f) ? z : ` (${f}${k.replace(/[^']/g, '')}${/\d|₀/.test(z.slice(z.lastIndexOf('('))) ? THEN : ''})${k.replace(/'/g, '')}`))
    .replace(/(\p{L}\d?)\s*\(\s*(\p{L}\d?)\s*\)(\s*=)?/gu, (z, f, x, is, at: number, all: string) => ((is || of.has(f + x)) && f !== x && moving.has(f) && moving.has(x) && !MATHS.test(all.slice(0, at) + f) ? f + (is ?? '') : z));
  const L = (a: string, b: string) => (lang === 'el' ? a : b);

  /* ---------- Reading ---------- */
  /** x'(t) > 0, y > 0. */
  const seen = rows.map(flat).join('\n').replace(new RegExp(THEN, 'g'), '');
  const limits = [...seen.matchAll(/(?<![\p{L}\d)·*+-]\s*)\(?(\p{L}\d?'?)\)?\s*([<>])\s*0(?!\d|[.,]\d)/gu)].map((m): [string, number] => [m[1], m[2] === '>' ? 1 : -1]);
  const never = new Set([...seen.matchAll(/(?<![\p{L}\d)])\s*\(?(\p{L}\d?'?)\)?\s*≠\s*0(?!\d|[.,]\d)/gu)].map((m) => m[1]));
  /** (x² + 9)' and (36)': worked out once it is known what changes. */
  const inner = new Map<string, Node>();
  const claims: Claim[] = [], dead = new Set<number>(), numbers = new Map<number, number>();
  const read = (from: string): Node | null => {
    let bad = false;
    const s = from.split(THEN).join('').replace(/\(((?:[^()]|\([^()]*\))*)\)\s*'/g, (z, e) => {
      if (/^\s*\p{L}\d?\s*$/u.test(e)) return z;
      const n = attempt(() => parseMath(e)), name = `Ж${inner.size}`;
      if (!n) { bad = true; return z; }
      inner.set(name, n);
      return `(${name})`;
    });
    if (bad) return null;
    if (/[\p{L}]\s*'\s*\(\s*[^t)]/u.test(s)) return null;
    const n = attempt(() => parseMath(s.replace(/^[\s:.,]+|[\s:.,;]+$/g, '')));
    return n && ![...variablesIn(n)].some((v) => v.length > 2 && !/^\p{L}\d'$|^Ж/u.test(v)) ? n : null;
  };
  rows.forEach((t, i) => {
    const s = flat(t.replace(own ? UNITS_S : UNITS, ' ').replace(/≠\s*0(?!\d|[.,]\d)/g, ' ')).replace(/(\p{L})_0(?!\d)/gu, '$10');
    let from = 0, words = '', so = false;
    const push = (to: number) => {
      const piece = s.slice(from, to);
      if (!/=|≅/.test(piece)) { words += ` ${piece}`; if (/[<>≤≥≠∈]/.test(piece)) numbers.set(i, 1); return; }
      if (/[<>≤≥≠∈±]/.test(piece)) { dead.add(i); return; }
      const parts = piece.split(/=|≅/), sides = parts.map(read);
      if (sides.some((n) => !n)) { dead.add(i); return; }
      claims.push({ sides: sides as Node[], row: i, words, so, text: piece.split(THEN).join(''), rough: /≅/.test(piece), instant: piece.includes(THEN), early: /\([\s\d.,πe√²³·*/+-]*\d[\s\d.,πe√²³·*/+-]*\)\s*'/.test(piece) });
      words = ''; so = false;
    };
    for (const m of s.matchAll(/⇔|⇒|;|:(?=\s)|,(?!\d)|\.\s+(?=\p{L})|(?<![\p{L}'])(?!(?:ημ|συν|εφ|σφ|ln|log|sin|cos|tan|cot|exp|sqrt|pi)(?!\p{Ll}{3}))\p{L}{2,}/gu)) {
      const w = m[0];
      if (/^\p{L}/u.test(w) && ![...w].some((q) => /[άέήίόύώΐΰ]/u.test(q)) && [...w].every((q) => moving.has(q) || /[πe]/.test(q) || new RegExp(`(?<!\\p{L})${q}(?!\\p{L})`, 'u').test(page))) continue;
      if (/^\p{L}/u.test(w) && /^(?:ημ|συν|εφ|σφ|ln)\p{L}$/u.test(w)) continue;
      push(m.index);
      from = m.index + w.length;
      if (/^\p{L}/u.test(w)) words += ` ${w}`;
      if (SO.test(w)) so = true;
    }
    push(s.length);
  });
  // The x and y of a tangent, where the points that move have letters of their own.
  if (/εφαπτ|tangent/iu.test(page) && !moving.has('x') && !moving.has('y')) for (let k = claims.length; k--; ) if (claims[k].sides.some((n) => variablesIn(n).has('x') || variablesIn(n).has('y'))) claims.splice(k, 1);
  // «εφω = y' = x»: here y' is the slope of the tangent, a derivative in x and no rate.
  if (/εφαπτομ|tangent/iu.test(page)) for (const q of claims) if (q.sides.length > 2 && !/\(\s*t\s*\)/.test(q.text) && /^\s*(?:εφ|tan|λ)/u.test(q.text)) { const rest = q.sides.filter((n) => !(n.k === 'var' && n.name === "y'")); if (rest.length === q.sides.length - 1 && ![...rest].some((n) => [...variablesIn(n)].some((v) => v.includes("'")))) q.sides = rest; }
  if (!claims.length) return c;
  /** Numbers told in words, which this file does not read. */
  const told = rows.some((t) => /\d/.test(t) && (t.match(/(?<!\p{L})\p{L}{3,}/gu) ?? []).length > 4);

  const inWords = rows.filter((t) => (t.match(/(?<!\p{L})\p{L}{3,}/gu) ?? []).length > 3).flatMap((t) => [...t.matchAll(/(\d+(?:[.,]\d+)?)\s*(π?)/g)].map((m) => Number(m[1].replace(',', '.')) * (m[2] ? Math.PI : 1)));

  // εφα = 3/x: the angle changes with x.
  for (const q of claims) for (let m = 1; m < q.sides.length; m++) {
    const v = [...new Set([...variablesIn(q.sides[m - 1]), ...variablesIn(q.sides[m])])], angle = v.filter((w) => /^[αβγθφω]$/.test(w) && !moving.has(w) && new RegExp(`(?:ημ|συν|εφ|σφ|sin|cos|tan)[²³]?\\s*\\(?\\s*${w}`, 'u').test(q.text));
    if (angle.length === 1 && v.length === 2 && v.some((w) => moving.has(w)) && !/σταθερ|constant|fixed/iu.test(page)) moving.add(angle[0]);
  }
  // r = h/2 beside h'(t): r changes too, and so does the angle in ημθ = y/5.
  for (let k = 0; k < 3; k++) for (const q of claims) q.sides.forEach((n, m) => { const o = q.sides[m ? 0 : 1]; if (n.k === 'var' && !/['tcCkκλLR]/.test(n.name) && [...variablesIn(o)].some((v) => moving.has(v))) moving.add(n.name); });
  // y = √x where only x' is written: y cannot stand still while x moves.
  if (!/σταθερ|constant|fixed/iu.test(page)) for (let k = 0; k < 2; k++) for (const q of claims) for (let m = 1; m < q.sides.length; m++) {
    const v = [...new Set([...variablesIn(q.sides[m - 1]), ...variablesIn(q.sides[m])])], still = v.filter((w) => !w.includes("'") && !moving.has(w));
    if (still.length === 1 && /^[xyzsdhr]$/.test(still[0]) && !v.some((w) => w.includes("'")) && v.filter((w) => moving.has(w)).length === 1) moving.add(still[0]);
  }
  // In ημ(ωt + φ) they are constants: time is written there itself.
  if (!/(?<![\p{L}(])t(?![\p{L}\d_₀])|(?<=ω)t/u.test(page.replace(new RegExp(String.raw`\(\s*(?:${T})\s*\)`, 'gu'), ' '))) for (const v of ['θ', 'φ', 'ω']) if (claims.some((q) => q.sides.some((n) => variablesIn(n).has(v))) && new RegExp(`(?:ημ|συν|εφ|σφ|sin|cos|tan)[²³]?\\s*\\(?${v}`, 'u').test(page)) moving.add(v);

  /* ---------- Points that satisfy everything known ---------- */
  const names = new Set<string>();
  for (const q of claims) for (const n of q.sides) for (const v of variablesIn(n)) names.add(v);
  const rate = (v: string) => `${v}'`;
  const changes = (v: string) => moving.has(v) || v === 't';
  const swap = (n: Node, a: string, b: string): Node => fill(n, new Map([[a, { k: 'var', name: b } as Node]]));
  /** d/dt of a relation: every letter that changes brings its own rate. */
  const along = (n: Node): Node | null => attempt(() => {
    let sum: Node = N(0);
    for (const v of variablesIn(n)) if (changes(v)) {
      const d = v === 'x' ? D(n) : swap(swap(D(swap(swap(n, 'x', '_x'), v, 'x')), 'x', v), '_x', 'x');
      sum = B('+', sum, v === 't' ? d : B('*', d, { k: 'var', name: rate(v) }));
    }
    return sum;
  });
  for (const q of claims) q.sides = q.sides.map((n) => {
    const of = [...variablesIn(n)].filter((v) => v.startsWith('Ж'));
    if (!of.length) return n;
    const to = of.map((v): [string, Node | null] => [v, along(inner.get(v)!)]);
    if (to.some(([, d]) => !d)) { dead.add(q.row); return { k: 'var', name: 'Ж' } as Node; }
    return fill(n, new Map(to as Array<[string, Node]>));
  });
  for (let k = claims.length; k--; ) if (claims[k].sides.some((n) => variablesIn(n).has('Ж'))) claims.splice(k, 1);
  names.forEach((v) => { if (v.startsWith('Ж')) names.delete(v); });
  for (const n of inner.values()) for (const v of variablesIn(n)) names.add(v);
  const all = [...new Set([...names].map((v) => v.replace("'", '')))];
  const letters = [...all.filter((v) => v !== 't' || names.has('t')), ...all.filter((v) => moving.has(v)).map(rate)];
  const signs = new Map(limits);
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const partials = new WeakMap<Node, Map<string, Node | null>>();
  const partial = (n: Node, v: string) => {
    let of = partials.get(n);
    if (!of) partials.set(n, of = new Map());
    if (!of.has(v)) of.set(v, !variablesIn(n).has(v) ? null : attempt(() => (v === 'x' ? D(n) : swap(swap(D(swap(swap(n, 'x', '_x'), v, 'x')), 'x', v), '_x', 'x'))));
    return of.get(v)!;
  };
  const size = (n: Node, p: Point): number => (n.k === 'bin' && (n.op === '+' || n.op === '-') ? size(n.a, p) + size(n.b, p) : n.k === 'neg' ? size(n.a, p) : Math.abs(ev(n, p)));
  const sole = (n: Node) => (n.k === 'var' ? n.name : null), plain = (n: Node) => variablesIn(n).size === 0;
  /** From a random start to the nearest point where every equation is 0 (Gauss–Newton, least change). */
  const reach = (eqs: Node[], positive: boolean): Point | null => {
    const p: Point = {}, set = new Map<string, number>();
    for (const q of eqs) if (q.k === 'bin' && q.op === '-') { const v = sole(q.a) ?? sole(q.b), n = sole(q.a) ? q.b : q.a; if (v && plain(n)) set.set(v, ev(n, {})); }
    for (const v of letters) p[v] = v.includes("'") ? (random() * 6 - 3) : (0.4 + random() * 5) * (signs.get(v) ?? (positive || random() < 0.6 ? 1 : -1));
    for (const [v, n] of set) p[v] = n;
    for (let round = 0; round < 60; round++) {
      const f = eqs.map((q) => ev(q, p));
      if (!f.every(Number.isFinite)) return null;
      if (f.every((v, k) => Math.abs(v) < 1e-10 * Math.max(1, size(eqs[k], p)))) return p;
      const J = eqs.map((q) => letters.map((v) => { const d = partial(q, v); return d ? ev(d, p) : 0; }));
      if (!J.every((r) => r.every(Number.isFinite))) return null;
      // (J Jᵀ + ε) y = f, step = Jᵀ y.
      const m = eqs.length, A = J.map((r, a) => [...J.map((q, b) => r.reduce((z, v, k) => z + v * q[k], 0) + (a === b ? 1e-10 : 0)), f[a]]);
      for (let a = 0; a < m; a++) {
        let best = a;
        for (let b = a + 1; b < m; b++) if (Math.abs(A[b][a]) > Math.abs(A[best][a])) best = b;
        [A[a], A[best]] = [A[best], A[a]];
        if (Math.abs(A[a][a]) < 1e-14) return null;
        for (let b = 0; b < m; b++) if (b !== a) { const k = A[b][a] / A[a][a]; if (k) for (let z = a; z <= m; z++) A[b][z] -= k * A[a][z]; }
      }
      const y = A.map((r, a) => r[m] / r[a]);
      const step = letters.map((_, k) => J.reduce((z, r, a) => z + r[k] * y[a], 0)), slow = Math.min(1, ...step.map((s, k) => (4 + 2 * Math.abs(p[letters[k]])) / Math.max(1e-9, Math.abs(s))));
      letters.forEach((v, k) => { p[v] -= step[k] * slow; });
    }
    return null;
  };
  const points = (eqs: Node[], want = 10): Point[] => {
    const out: Point[] = [], few = never.size > 0;
    for (let k = 0; out.length < want && k < want * (few && out.length < 4 ? 40 : few ? 10 : 5); k++) { const p = reach(eqs, k % 5 !== 4); if (p && Object.values(p).every((v) => Math.abs(v) < 1e7) && limits.every(([v, g]) => p[v] === undefined || p[v] * g > 1e-4) && [...never].every((v) => p[v] === undefined || Math.abs(p[v]) > 1e-4)) out.push(p); }
    const some = out.filter((p) => letters.every((v) => Math.abs(p[v]) > 1e-6));
    return some.length > 2 ? some : out;
  };

  /* ---------- Line by line ---------- */
  const relations: Node[] = [], always: Node[] = [], now: Node[] = [];
  // «από το (1, −2)», «Α(3, 4)».
  if (moving.has('x') && moving.has('y')) for (const m of page.matchAll(/(?:σημείο|από το|θέση|στο|point|through)\s*\p{Lu}?\s*\(\s*(-?\d+(?:[.,]\d+)?)\s*[,;]\s*(-?\d+(?:[.,]\d+)?)\s*\)/gu)) { if (now.length) { now.length = 0; break; } if (/=/.test(page.slice(0, m.index).split('\n').pop()!) && !/^(?:από το|στο|θέση|through)/u.test(m[0])) continue; for (const [v, n] of [['x', m[1]], ['y', m[2]]]) now.push(B('-', { k: 'var', name: v }, N(Number(n.replace(',', '.'))))); }
  let general: Point[] = [], here: Point[] = [], stale = true, loose = false;
  const fresh = () => { if (!stale) return; stale = false; general = points([...relations, ...always]); here = now.length ? points([...relations, ...always, ...now]) : general; if (relations.length && here.length < 3) state.stuck = true; };
  const told_ = new Map<string, Told>();
  if (listen) for (const q of toldOf(typed, new Set([...moving].filter((v) => all.includes(v))))) {
    const v = q.rate ? rate(q.letter) : q.letter;
    if (q.rate && !letters.includes(v)) continue;
    (q.rate ? always : now).push(B('-', { k: 'var', name: v }, N(q.n)));
    told_.set(v, q); state.used = true;
  }
  const places = (s: string) => Math.max(0, ...[...s.matchAll(/\d[.,](\d+)/g)].map((m) => m[1].length));
  const agree = (a: Node, b: Node, p: Point, text: string, rough: boolean) => {
    const [u, v] = [ev(a, p), ev(b, p)], w = Math.abs(u - v), big = Math.max(0.01, size(a, p) + size(b, p)), dp = places(text);
    if (!Number.isFinite(w)) return null;
    return w < 1e-6 * big || dp > 1 && w <= 0.6 * 10 ** -dp || rough && w <= Math.max(0.6 * 10 ** -dp, 0.01 * Math.abs(u));
  };
  const share = (a: Node, b: Node, ps: Point[], q: Claim): 'all' | 'some' | 'none' | null => {
    const v = ps.map((p) => agree(a, b, p, q.text, q.rough)).filter((z) => z !== null);
    return v.length < Math.min(4, ps.length) || !v.length ? null : v.every(Boolean) ? 'all' : v.some(Boolean) ? 'some' : 'none';
  };
  /** How many different values it takes: few when what is known settles it. */
  const spread = (n: Node, ps: Point[]) => { const seen: number[] = []; for (const p of ps) { const v = ev(n, p); if (!seen.some((z) => near(z, v, 1e-5) || Math.abs(z - v) < 1e-7)) seen.push(v); } return seen; };
  const settled = (n: Node, ps: Point[]) => ps.length > 3 && spread(n, ps).length <= Math.min(3, ps.length / 2);
  const covered = (d: Node) => [...variablesIn(d)].every((v) => !v.includes("'") || relations.some((r) => variablesIn(r).has(v.replace("'", '')) && ![...variablesIn(r)].some((w) => w.includes("'"))) || always.concat(now).some((r) => variablesIn(r).has(v)));
  const out = new Map<number, { v: Mark; say?: Said; slip?: Said }>();
  let failed = false;

  const RATE: Said = ['Αυτό δεν προκύπτει όταν παραγωγίζουμε τη σχέση ως προς τον χρόνο $t$.', 'This is not what we get when we differentiate the relation with respect to time $t$.'];
  const EARLY: Said = ['Πρώτα παραγωγίζουμε και μετά βάζουμε τιμές: μόλις μπει ο αριθμός, η παράγωγος βγαίνει πάντα 0.', 'Differentiate first and put numbers in afterwards: once the number is in, the derivative always comes out 0.'];
  const VALUE: Said = ['Η τιμή αυτή δεν προκύπτει από όσα ισχύουν εκείνη τη στιγμή.', 'This value does not follow from what holds at that moment.'];
  const EQUAL: Said = ['Η ισότητα αυτή δεν ισχύει με όσα δίνονται.', 'This equality does not hold with what is given.'];
  const why = (a: Node, b: Node, q: Claim): Said | undefined => {
    const d = B('-', a, b);
    for (const v of moving) {
      const without = relations.filter((r) => ![...variablesIn(r)].some((w) => w.includes("'"))).map((r) => along(r)).filter(Boolean).map((r) => fill(r!, new Map([[rate(v), N(1)]])));
      if (!relations.some((r) => variablesIn(r).has(v))) continue;
      const one = points([...relations.filter((r) => ![...variablesIn(r)].some((w) => w.includes("'"))), ...without], 6);
      if (one.length > 3 && !variablesIn(d).has(rate(v)) && one.every((p) => agree(a, b, p, q.text, false))) return [`Το $${v}$ αλλάζει με τον χρόνο: η παράγωγός του φέρνει και τον παράγοντα $${v}'(t)$.`, `$${v}$ changes with time: its derivative also brings the factor $${v}'(t)$.`];
    }
    return undefined;
  };

  // Grain that falls on a heap at 10 m³/h makes it grow.
  const less = [...rows.join('\n').matchAll(LESS)].filter((m) => !(/^πέφτ/iu.test(m[0]) && /³|\^3|^\s*(?:L|lt)/u.test(m[4] ?? '')) && (/ρυθμ|ταχύτητα|rate|speed/i.test(m[1]) || m[4] && /(?<!\p{L})(?:με|κατά|by|at)(?!\p{L})/iu.test(m[1]))).map((m) => Number(m[2].replace(',', '.')) * (m[3] ? Math.PI : 1))
    // The same number for something that grows: it cannot be told which one is meant.
    .filter((z) => inWords.filter((w) => near(z, w, 1e-9)).length === 1);
  const SIGN: Said = ['Η άσκηση λέει ότι κάτι μειώνεται με αυτόν τον ρυθμό. Τότε η παράγωγός του είναι αρνητική: δείτε ξανά το πρόσημο.', 'The exercise says that something decreases at this rate. Its derivative is then negative: look at the sign again.'];
  /** V = πr²h for a cone: the one solid the exercise names. */
  const formula = (a: Node, b: Node): Said | null => {
    const v = sole(a)?.replace('Ε', 'E'), named = SOLID.filter((z) => z.test(typed.join('\n')));
    if (!v || named.length !== 1 || /ημισφαίρ|hemisphere|κόλουρ|παράπλευρ|lateral/iu.test(typed.join('\n'))) return null;
    for (const [is, of, right, say] of SOLIDS) if (of === v && is.test(typed.join('\n'))) {
      const n = parseMath(right), w = [...variablesIn(n)];
      if (w.length !== variablesIn(b).size || !w.every((z) => variablesIn(b).has(z))) continue;
      const p = { r: 1.7, h: 2.9 };
      return near(ev(n, p), ev(b, p), 1e-6) ? null : say;
    }
    return null;
  };
  /** The rates told in words: 0,5 m/s. */
  const perTime = rows.slice(0, 2).filter((_t, i) => i === 0 || ASKS.test(rows[i])).flatMap((t) => [...t.matchAll(/(\d+(?:[.,]\d+)?)\s*(π?)\s*(?:[^\s\d,.;]*\s*\/\s*(?:s|sec|min|h|λεπτ|δευτ|ώρα)|\p{L}+\s+(?:ανά|το|την|κάθε)\s+(?:δευτ|λεπτ|ώρα))/gu)].map((m) => Number(m[1].replace(',', '.')) * (m[2] ? Math.PI : 1)));
  const moving_ = () => letters.filter((v) => v.includes("'"));
  const add = (d: Node, at: boolean) => { (at ? now : always).push(d); stale = true; };
  const relate = (d: Node) => { relations.push(d); const r = along(d); if (r && [...variablesIn(r)].some((v) => v.includes("'"))) relations.push(r); stale = true; };

  /** Nothing of the exercise is here: no question, and no sentence to begin with. */
  const alone_ = bare(rows);
  const twice = new Set<string>();
  let reached: number | null = null;
  for (const q of claims) {
    const asked = ASKS.test(rows[q.row]) || ASKS.test(q.words);
    const put = (v: Mark, say?: Said, slip?: Said) => {
      const old = out.get(q.row);
      if (old?.v === 'wrong') return;
      // What the exercise says is never the mistake.
      if (v === 'wrong' && (q.row === 0 || asked && q.row < 3)) { v = null; say = slip = undefined; }
      out.set(q.row, v === 'wrong' ? { v, say, slip } : { v: !old ? v : v === 'care' || old.v === 'care' ? 'care' : old.v === null || v === null ? null : v === 'ok' || old.v === 'ok' ? 'ok' : 'given', say: say ?? old?.say });
      if (v === 'wrong') failed = true;
      if (v === null) loose = true;
    };
    if (failed) { put(null); continue; }
    const instant = q.instant;
    // «… όταν x = 1 και όταν x = e»: two moments, and neither holds for the whole page.
    const alone = q.sides.length === 2 ? sole(q.sides[0]) : null, still = [...new Set(q.sides.flatMap((n) => [...variablesIn(n)]))];
    if (still.length === 1 && still[0] === 't') { if (!out.has(q.row)) out.set(q.row, { v: null }); continue; }
    if (alone && q.row === 0 && plain(q.sides[1])) { if (twice.has(alone)) continue; const old = now.findIndex((e) => variablesIn(e).size === 1 && variablesIn(e).has(alone)); if (old >= 0 && Math.abs(ev(now[old], { [alone]: ev(q.sides[1], {}) })) > 1e-9) { now.splice(old, 1); twice.add(alone); stale = true; continue; } }
    // «Στις 45°: συν²θ = 1/2», after a rate was found for θ = 0: another moment.
    if (reached !== null && still.length === 1 && !still[0].includes("'") && !q.so && (GIVEN.test(q.words) || /^[^=]*:/.test(rows[q.row]) || new RegExp(`${still[0]}\\s*=[^:=]*:`, 'u').test(rows[q.row])) && now.length) { fresh(); const d = B('-', q.sides[0], q.sides[1]); if (here.length && here.every((p) => Math.abs(ev(d, p)) > 1e-6)) { now.length = 0; stale = true; reached = null; } }
    if (still.length === 1 && still[0].includes("'") && now.length && q.sides.some(plain)) reached = q.row;
    for (let k = 1; k < q.sides.length; k++) {
      if (failed) break;
      const [a, b] = [q.sides[k - 1], q.sides[k]], d = B('-', a, b), vs = [...variablesIn(d)], rateIn = vs.some((v) => v.includes("'"));
      const known = GIVEN.test(q.words) && !q.so || asked;
      fresh();
      if (!vs.length) { const [u, v] = [ev(a, {}), ev(b, {})]; const ok = agree(a, b, {}, q.text, q.rough); if (ok) put('ok'); else if (Number.isFinite(u) && Number.isFinite(v)) put('wrong', ['Οι δύο αριθμοί δεν είναι ίσοι: ελέγξτε τις πράξεις.', 'The two numbers are not equal: check the arithmetic.']); else put(null); continue; }
      const g = relations.length ? share(a, b, general, q) : null;
      // The tangent y − α² = 2α(x − α): its x and y are not the x and y of the curve.
      if (g !== 'all' && !rateIn && vs.length > 2 && vs.includes('x') && vs.includes('y') && /εφαπτομέν|ευθεί|κάθετ|tangent|(?<!\p{L})line(?!\p{L})/iu.test(rows[q.row] + (page.match(/εφαπτομέν|tangent/iu)?.[0] ?? '')) && (relations.some((r) => variablesIn(r).has('x') && variablesIn(r).has('y')) || /y\)?\s*-[^=]*=[^=]*\(\s*\(?x\)?\s*-/.test(q.text))) return c;
      const shape = k === 1 ? formula(a, b) : null;
      if (shape) { if (![...relations].some((w) => variablesIn(w).has(sole(a)!))) relate(d); put('care', shape); continue; }
      if (g === 'all') { put(k === 1 && !rateIn && relations.length < 3 && q.row === 0 ? 'given' : 'ok'); continue; }
      const h = here.length ? share(a, b, here, q) : null, one = vs.length === 1 && (sole(a) && plain(b) || sole(b) && plain(a) && k === 1);
      if (h === 'all' && g === 'none' && rateIn && !instant && /\(\s*t\s*\)/.test(typed[q.row]) && !plain(a) && !plain(b)) {
        // E'(t) = 12x(t), where x'(t) was forgotten and happens to be 1.
        const slip = why(a, b, q);
        if (slip) { put('wrong', RATE, slip); continue; }
      }
      // True for the values already given, and still the relation the rest is about.
      if (h === 'all' && !rateIn && !instant && vs.length > 1 && vs.some(changes) && !(k === 1 && sole(a) && relations.some((r) => r.k === 'bin' && sole(r.a) === sole(a))) && !relations.some((r) => vs.every((v) => variablesIn(r).has(v)))) { relate(d); put('ok'); continue; }
      if (h === 'all') { put('ok'); if (one && !settled(sole(a) ? a : b, general)) add(d, true); continue; }
      const free = here.length > 3 && vs.some((v) => !settled({ k: 'var', name: v }, here));
      if (q.early && k === 1 && sole(a) && covered(d) && free) { put('wrong', EARLY); continue; }
      if (one) {
        const v = vs[0], n = sole(a) ? a : b;
        // y' = −4·0,5/3, where 0,5 is the rate that was told: then the other rate has to come out 0,5.
        if (k === 1 && sole(a) && v.includes("'") && !known && !loose && here.length > 3 && perTime.length && /[·*/]/.test(q.text.split(/=|≅/)[1]) && (q.text.split(/=|≅/)[1].match(/\d+(?:[.,]\d+)?/g) ?? []).length > 1 && perTime.some((z) => (q.text.split(/=|≅/)[1].match(/\d+(?:[.,]\d+)?/g) ?? []).some((w) => near(Number(w.replace(',', '.')), z, 1e-9))) && !settled(a, here)) {
          const others = moving_().filter((w) => w !== v), ps = points([...relations, ...always, ...now, d], 6);
          if (ps.length > 3 && others.length === 1 && settled({ k: 'var', name: others[0] }, ps) && !settled({ k: 'var', name: others[0] }, here) && ps.every((p) => !perTime.some((z) => near(Math.abs(p[others[0]]), z, 1e-4)))) { put('wrong', VALUE); continue; }
        }
        if (settled(n, here)) {
          if (h === 'some') { put('ok'); add(d, true); continue; }
          if (h === 'none' && !loose) {
            const q_ = told_.get(v), is = ev(sole(a) ? b : a, {});
            if (q_ && !q_.sure) { put(near(q_.n, -is, 1e-9) ? 'care' : null, near(q_.n, -is, 1e-9) ? SIGN : undefined); if (failed) break; loose = true; continue; }
            put('wrong', q.early ? EARLY : q_ && near(q_.n, -is, 1e-9) ? SIGN : VALUE); continue;
          }
          put(null); continue;
        }
        // θ = π/4 from εφθ = 1: one of many, and it satisfies everything.
        const at = ev(sole(a) ? b : a, {}), eqs = [...relations, ...always, ...now].filter((e) => variablesIn(e).has(v));
        if (/^[θφω]$/.test(v) && eqs.length && here.length > 3 && eqs.every((e) => here.every((p) => Math.abs(ev(e, { ...p, [v]: at })) < 1e-6 * Math.max(1, size(e, p))))) { put('ok'); add(d, true); continue; }
        if (k > 1) { put(null); continue; }
        const size1 = Math.abs(ev(sole(a) ? b : a, {}));
        if (q.so && !known && !(v.includes("'") && inWords.some((z) => near(z, size1, 1e-9)))) { put(null); add(d, true); continue; }
        // x'(t) = 2 holds all the time; x(t₀) = 3 only then.
        const down = v.includes("'") && less.some((z) => near(z, ev(sole(a) ? b : a, {}), 1e-9));
        add(d, !(v.includes("'") && !instant)); put(down ? 'care' : 'given', down ? SIGN : undefined);
        continue;
      }
      // i(t) = q'(t): a new quantity, defined by a rate.
      const fresher = k === 1 ? sole(a) : null;
      if (rateIn && fresher && !fresher.includes("'") && changes(fresher) && !variablesIn(b).has(fresher) && ![...relations, ...always, ...now].some((r) => variablesIn(r).has(fresher))) { relations.push(d); stale = true; put('given'); continue; }
      // ημφ = 0,8 from συνφ = 0,6: the sign is a choice.
      if (h === 'some' && here.length > 3 && vs.every((v) => settled({ k: 'var', name: v }, here))) { put('ok'); add(d, true); continue; }
      if (!rateIn && h === 'none' && !loose && !known && here.length > 3 && (vs.every((v) => settled({ k: 'var', name: v }, here)) || settled(a, here) && settled(b, here))) { put('wrong', EQUAL); continue; }
      if (!rateIn) {
        // A relation between the quantities: the first of its kind is given, and the same one again has to agree.
        const inside = relations.some((r) => { const w = [...variablesIn(r)]; return w.length === vs.length && vs.every((v) => w.includes(v)); });
        // d = √(x² + y²) = √(0,09 + 0,16) = 0,5: the numbers belong to one moment.
        const lead = sole(q.sides[0]);
        if (k > 1 && plain(b) && !plain(a) && lead && moving.has(lead) && primed.has(lead)) { add(d, true); put(known ? 'given' : null); continue; }
        if (vs.some((v) => changes(v)) && (!inside || known)) {
          if (instant && (known || vs.length === 1) || here.length && now.length && instant) { add(d, true); put(known || vs.length === 1 ? 'given' : null); } else { relate(d); put(q.so && relations.length > 2 ? null : 'given'); }
          continue;
        }
        if (h === 'none' && inside && !loose) { put('wrong', EQUAL); continue; }
        if (vs.some(changes)) put(null); else if (!out.has(q.row)) out.set(q.row, { v: null });
        continue;
      }
      if (vs.every((v) => v.includes("'"))) {
        // x'(t₀) = y'(t₀): a condition.
        if (!covered(d) || known || k === 1 && ss(d) && free) { add(d, true); put('given'); continue; }
      }
      // «αν V'(t) = k»: a condition with a letter of its own.
      if (known && k === 1 && vs.some((v) => !v.includes("'") && !changes(v) && ![...relations, ...always].some((r) => variablesIn(r).has(v)))) { add(d, instant); put('given'); continue; }
      if (known && instant) { add(d, true); put('given'); continue; }
      if (!covered(d) || !relations.length) { put(null); continue; }
      // «απομακρύνεται με 2 m/s» and then 2·3·2 + 2·4·y' = 0: a rate that was only told in words.
      if (h === 'none' && inWords.length && free) {
        const open = moving_().filter((v) => (!vs.includes(v) || vs.length === 1 && plain(b)) && !settled({ k: 'var', name: v }, here)).sort((v, w) => Number(vs.includes(v)) - Number(vs.includes(w)));
        const hit = open.flatMap((v) => inWords.filter((z) => z !== 0 && z !== 1).slice(0, 8).flatMap((z) => [z, -z]).map((z) => B('-', { k: 'var', name: v } as Node, N(z)))).slice(0, 40)
          .find((e) => { const ps = points([...relations, ...always, ...now, e], 4); return ps.length > 2 && share(a, b, ps, q) === 'all'; });
        if (hit) { const down = less.some((z) => hit.k === 'bin' && near(ev(hit.b, {}), z, 1e-9)); add(hit, false); put(down ? 'care' : 'ok', down ? SIGN : undefined); continue; }
      }
      // «γεμίζει με 3 m³/min» and then 3 = 4πh': the number of the exercise in the place of a rate.
      const from = plain(a) ? a : plain(b) ? b : null, amount = from ? Math.abs(ev(from, {})) : NaN;
      if (told && from && h === 'none' && free && inWords.some((z) => near(z, amount, 1e-9))) { add(d, true); put('given'); continue; }
      if (told && !(vs.filter((v) => v.includes("'")).length > 1 && !plain(a) && !plain(b)) && (q.text.match(/\d+/g) ?? []).length > 1 && relations.some((w) => { const z = [...variablesIn(w)]; return z.some((v) => v.includes("'") && vs.includes(v)) && z.some((v) => !vs.includes(v) && !settled({ k: 'var', name: v }, here)); })) { put(null); continue; }
      // «όταν το Α απέχει 0,3 km και το Β 0,4 km», and then 0,5·d' = 0,3·(−60) + …: values that were only told in words.
      if (h === 'none' && !loose && vs.every((v) => v.includes("'")) && fits(d)) { put('ok'); add(d, true); continue; }
      // 2xx' + 2yy' = 0, and nowhere before it a relation with both x and y: it was differentiated in the head.
      if (h === 'none' && !loose && k === 1 && vs.filter((v) => v.includes("'")).length > 1 && !relations.some((r) => { const w = variablesIn(r); return vs.filter((v) => v.includes("'")).every((v) => w.has(v) || w.has(v.replace(/'/g, ''))); })) { add(d, false); put(null); continue; }
      // A solution without its exercise: «2·3·2 + 2·4·y' = 0», whose 3 and 2 were given where we cannot see them.
      if (h === 'none' && !loose && alone_ && /\d/.test(q.text) && vs.every((v) => v.includes("'") || !changes(v)) && !why(a, b, q)) {
        const gone = (n: Set<string>, m: Set<string>) => [...n].some((v) => !m.has(v) && !settled({ k: 'var', name: v }, here));
        if (k > 1 ? gone(variablesIn(a), variablesIn(b)) : relations.some((r) => { const w = variablesIn(r); return vs.filter((v) => v.includes("'")).every((v) => w.has(v)) && [...w].some((v) => v.includes("'")) && gone(w, new Set(vs)); })) {
          if (points([...relations, ...always, ...now, d], 4).length > 2) { add(d, true); put(null); continue; }
        }
      }
      if (h === 'none' && !loose) { put('wrong', free || !instant && vs.some((v) => !v.includes("'")) ? RATE : EQUAL, why(a, b, q)); continue; }
      put(null);
    }
  }
  function fits(d: Node): boolean {
    const open = all.filter((v) => !v.includes("'") && moving.has(v) && !variablesIn(d).has(v) && ![...always, ...now].some((e) => variablesIn(e).size === 1 && variablesIn(e).has(v)) && !settled({ k: 'var', name: v }, here)), ns = [...new Set(inWords.filter((z) => z > 0))].slice(0, 7);
    if (!open.length || open.length > 2 || ns.length < open.length) return false;
    const picks = open.length === 1 ? ns.map((z) => [z]) : ns.flatMap((z) => ns.map((w) => [z, w]));
    return picks.some((pick) => {
      const at = pick.map((z, k) => B('-', { k: 'var', name: open[k] } as Node, N(z)));
      const ps = points([...relations, ...always, ...now, ...at], 3);
      return ps.length > 1 && ps.every((p) => agree(d, N(0), p, '', false));
    });
  }
  function ss(d: Node) { return [...variablesIn(d)].length === 2; }

  /* ---------- Beside what is already known ---------- */
  if (![...out.values()].some((o) => o.v === 'ok' || o.v === 'wrong' || o.v === 'care')) return c;
  const unsure = L('Δεν μπορώ να ελέγξω αυτή τη γραμμή με βεβαιότητα.', 'I cannot check this line with certainty.');
  const bad = [...out].filter(([, o]) => o.v === 'wrong').map(([i]) => i + 1)[0] ?? null;
  const merged = new Map<number, StepLine>();
  for (const l of c.lines) { const o = merged.get(l.line); if (!o || o.status !== 'wrong') merged.set(l.line, o && l.status !== 'wrong' ? { ...l, text: (typed[l.line - 1] ?? l.text).trim() } : l); }
  const lines = [...merged.values()].map((l): StepLine => {
    const o = dead.has(l.line - 1) ? { v: null } as { v: Mark; say?: Said; slip?: Said } : out.get(l.line - 1), base = { line: l.line, text: (typed[l.line - 1] ?? l.text).trim() };
    if (bad !== null && l.line === bad && out.get(bad - 1)?.v === 'wrong') { const w = out.get(bad - 1)!; return { ...base, status: 'wrong', say: L(...w.say!), ...(w.slip ? { slip: L(...w.slip) } : {}) }; }
    if (bad !== null && l.line > bad) return /[=]/.test(l.text) ? { ...base, status: 'follows' } : l;
    if (o?.v === 'ok') return { ...base, status: 'ok' };
    if (o?.v === 'care') return { ...base, status: 'care', say: L(...o.say!) };
    if (o?.v === 'given') return { ...base, status: 'start' };
    return /^(?:wrong|follows|care)$/.test(l.status) ? { ...base, status: 'unsure', say: unsure } : l;
  });
  const left = lines.some((l) => l.status === 'unsure');
  return { ...c, lines, first: bad, end: bad !== null ? 'wrong' : left ? 'unknown' : 'done' };
}
