import { parseQuantity, sameDim, type Quantity } from './quantities';

/**
 * What does the student conclude? A numeric answer often comes with its working: given data, an
 * intermediate result, a value that was tried and rejected. Finding the right number somewhere in
 * the text is not enough; the number that is offered as the answer has to be right.
 *
 *  - «άρα», «τελικά», "therefore", "final answer", "⇒"…: what follows is the conclusion;
 *  - «δεν είναι 20 m/s», "not 20", «όχι 20»: rejected, not claimed;
 *  - numbers inside a calculation (5·4 = 20) are steps, the end of the chain is the claim;
 *  - values of another kind (kg, s when m/s is asked) are data, not competing answers;
 *  - two different values for the same thing and no conclusion: contradictory, so nobody guesses.
 */

export interface Claim {
  text: string;
  q: Quantity;
  /** The quantity it is given for: «v0» in «v0 = 5 m/s». */
  label: string;
  /** After a word that announces a conclusion. */
  concluded: boolean;
  /** «20 ή 25 N»: the unit comes after the last of them. */
  shared?: true;
}

export type FinalAnswer =
  /** One conclusion. */
  | { kind: 'final'; claim: Claim; how: 'only' | 'concluded' | 'last' }
  /** Several different answers, with nothing that says which one is meant. */
  | { kind: 'contradictory'; claims: Claim[] }
  /** No number offered. */
  | { kind: 'none' };

const NUMBER = /[-+−]?(?:\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?|[.,]\d+)(?:\s*[x×·*]\s*10\s*(?:\^\s*\(?\s*[-−+]?\d+\s*\)?|[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+)|e[-+]?\d+|E[-+]\d+)?/gu;

// Written without accents and in small letters, as the text is before these are looked for.
const CUES = [
  'αρα', 'τελικα', 'τελικη απαντηση', 'η σωστη απαντηση', 'απαντηση', 'επομενως', 'συνεπως', 'οποτε', 'ωστε', 'αποτελεσμα', 'καταληγουμε', 'καταληγω', 'δηλαδη',
  'therefore', 'thus', 'hence', 'finally', 'final answer', 'correct answer', 'answer', 'result', 'in conclusion', 'so', '∴', '⇒', '=>', '→',
];
/** These settle it: a later «so» inside an explanation does not outrank them. */
const STRONG = new Set(['τελικα', 'τελικη απαντηση', 'η σωστη απαντηση', 'απαντηση', 'finally', 'final answer', 'correct answer', 'answer', 'in conclusion', '∴']);
const REJECTED_BEFORE = /(?:^|[^\p{L}])(?:δεν ειναι|δεν εινε|οχι|και οχι|αντι για|is not|isn'?t|isn’t|not|instead of|rather than)\s*(?:πια\s+|η\s+|το\s+|τα\s+|the\s+|=\s*|equal to\s+|ιση? με\s+)*$/u;
const REJECTED_AFTER = /^\s*(?:\(\s*)?(?:ειναι λαθος|λαθος|δεν ισχυει|ειναι αδυνατ|απορριπτ|is wrong|wrong|is incorrect|incorrect|is impossible|rejected)/u;

/** Same length as the text, so places found in it are places in the text. */
function plain(text: string): string {
  return [...text]
    .map((ch) => {
      const base = ch.normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase();
      return base.length === ch.length ? base : ch.length === 1 && base.length ? base[0] : ch;
    })
    .join('');
}

/** The unit right after a number: the longest reading that is a unit, but not the name of the next quantity («F = …»). */
function unitAfter(rest: string): string {
  const tight = rest.replace(/^(\s*)/, '');
  const lead = rest.length - tight.length;
  const words = tight.split(/(\s+)/);
  let best = '';
  let run = '';
  for (let i = 0; i < Math.min(words.length, 9); i++) {
    run += words[i];
    if (i % 2) continue;
    const trial = run.replace(/[.,;:!?)»"”]+$/u, '').replace(/^\($/, '');
    if (!trial) break;
    const after = tight.slice(run.length);
    // «5 F = 10 N»: the F is the next quantity, not farads.
    if (/^\s*=/.test(after) || trial.includes('=')) break;
    const joined = i > 0;
    if (joined && !/[/^·⋅*²³⁻]|\s(?:ανα|per|το|στο)\s/u.test(plain(trial))) {
      if (/^(?:ανα|per|το|στο)$/u.test(plain(words[i]))) continue;
      break;
    }
    if (parseQuantity(`1 ${trial}`)?.unit) best = trial;
  }
  return best ? rest.slice(0, lead) + best : '';
}

/** «v = s/t = 100/5 = » → v: the name at the start of the chain that ends here. */
function labelBefore(before: string): string {
  const parts = before.split(/[=≈≃]/);
  if (parts.length < 2 || parts[parts.length - 1].trim()) return '';
  for (let i = parts.length - 2; i >= 0; i--) {
    const m = /^(.*?)(\p{L}[\p{L}\p{N}_'′]{0,7})\s*$/su.exec(parts[i]);
    if (!m || /[\p{L}\p{N}_]$/u.test(m[1])) continue;
    if (!/[+\-−*/·×÷^(√]\s*$/u.test(m[1])) return m[2].replace('_', '');
  }
  return '';
}

/** Whole numbers written as words, for answers without a single digit. */
const WORDS: Record<string, string> = { μηδεν: '0', ενα: '1', δυο: '2', τρια: '3', τεσσερα: '4', πεντε: '5', εξι: '6', επτα: '7', εφτα: '7', οκτω: '8', οχτω: '8', εννεα: '9', εννια: '9', δεκα: '10', εντεκα: '11', ενδεκα: '11', δωδεκα: '12', δεκατρια: '13', δεκατεσσερα: '14', δεκαπεντε: '15', δεκαεξι: '16', δεκαεπτα: '17', δεκαοκτω: '18', δεκαεννεα: '19', εικοσι: '20', τριαντα: '30', σαραντα: '40', πενηντα: '50', εκατο: '100', zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10', twenty: '20' };
export function digitsForWords(text: string): string {
  return /\d/.test(text) ? text : text.replace(/\p{L}+/gu, (w) => WORDS[plain(w)] ?? w);
}

/** Every number the text claims (not the ones it calculates with or rejects). */
export function numericClaims(text: string): Claim[] {
  const low = plain(text);
  const cueAt: Array<{ at: number; strong: boolean }> = [];
  for (const cue of CUES) {
    const wordy = /\p{L}/u.test(cue);
    for (let i = low.indexOf(cue); i >= 0; i = low.indexOf(cue, i + 1)) {
      if (wordy && (/\p{L}/u.test(low[i - 1] || '') || /\p{L}/u.test(low[i + cue.length] || ''))) continue;
      cueAt.push({ at: i + cue.length, strong: STRONG.has(cue) });
    }
  }
  const strongest = cueAt.filter((c) => c.strong);
  const from = Math.max(-1, ...(strongest.length ? strongest : cueAt).map((c) => c.at));

  const out: Claim[] = [];
  let usedUpTo = 0;
  for (const m of text.matchAll(NUMBER)) {
    let at = m.index!;
    let raw = m[0];
    if (at < usedUpTo) continue;
    const before = text[at - 1] || '';
    // Part of a name (v0, H2O, x1) or an exponent.
    if (/[\p{L}_^]/u.test(before)) continue;
    // «7-5»: a minus between two numbers is a subtraction.
    if (/^[-+−]/.test(raw) && /[\d)\p{L}]\s*$/u.test(text.slice(0, at))) {
      at += 1;
      raw = raw.slice(1);
    }
    const end = at + raw.length;
    const unit = unitAfter(text.slice(end));
    const stop = end + unit.length;
    usedUpTo = stop;
    const next = text.slice(stop).replace(/^\s+/, '');
    const prev = text.slice(0, at).replace(/\s+$/, '');
    if (/^:\s*\d/.test(next)) continue;
    // A step of a calculation: an operator or a bracket on either side, or the chain goes on.
    if (/^(?:[+\-−*/·×÷^(]|=\s*[\d(\p{L}√-])/u.test(next) && !/^=\s*-?[\d.,]+\s*\p{L}[^=+*·×]*$/u.test(next)) {
      if (!/^=>/.test(next)) continue;
    }
    if (/[+*/·×÷√]$/u.test(prev) || /\d\s*:$/.test(prev) || (/[-−]$/.test(prev) && /[\d)\p{L}]\s*[-−]$/u.test(prev))) continue;
    if (/^\s*(?:ερωτημα|θεμα)/u.test(plain(next)) || /(?:ερωτηση|ερωτημα|θεμα|question|part|σελ|βημα|step)\s*$/u.test(low.slice(0, at))) continue;
    // «1) 20 m/s», «2. …» at the start of a line numbers the answers.
    if (/(?:^|\n)\s*$/.test(text.slice(0, at)) && /^[).]\s/.test(text.slice(end))) continue;
    if (REJECTED_BEFORE.test(low.slice(0, at)) || REJECTED_AFTER.test(low.slice(stop))) continue;
    const q = parseQuantity(`${raw}${unit}`);
    if (!q) continue;
    out.push({ text: `${raw}${unit}`.trim(), q, label: labelBefore(text.slice(0, at)), concluded: from >= 0 && at >= from, ...(!unit && /^(?:ή|η|και|or|and)\s+[-+−]?\d/iu.test(next) ? { shared: true as const } : {}) });
  }
  for (let i = out.length - 2; i >= 0; i--) {
    const u = out[i].shared && out[i + 1].q.unit, q = u ? parseQuantity(`${out[i].text} ${u}`) : null;
    if (q) out[i] = { ...out[i], text: `${out[i].text} ${u}`, q };
  }
  return out;
}

/**
 * The answer meant, for a question whose answer is of the kind of `expected`. `close` says whether
 * two values count as the same (rounding).
 */
export function finalAnswer(text: string, expected: Quantity, close: (a: number, b: number) => boolean): FinalAnswer {
  // «20 ± 1 m/s»: the value is 20.
  const claims = numericClaims(digitsForWords(text).replace(/(\d)\s*±\s*\d+(?:[.,]\d+)?/g, '$1'));
  if (!claims.length) return { kind: 'none' };
  const withUnit = expected.unit !== '';
  const kindred = claims.filter((c) => (withUnit ? c.q.unit !== '' && sameDim(c.q.dim, expected.dim) : c.q.unit === ''));
  // None of the right kind: a bare number (unit forgotten), then a value in a wrong unit.
  const bare = withUnit ? claims.filter((c) => c.q.unit === '') : [];
  const pool = kindred.length ? kindred : bare.length ? bare : claims;

  const same = (a: Claim, b: Claim) => sameDim(a.q.dim, b.q.dim) && close(a.q.si, b.q.si);
  const last = pool[pool.length - 1];
  const concluded = pool.filter((c) => c.concluded);
  if (concluded.length) {
    const end = concluded[concluded.length - 1];
    const rivals = concluded.filter((c) => !same(c, end) && (!c.label || !end.label || c.label === end.label));
    return rivals.length ? { kind: 'contradictory', claims: concluded } : { kind: 'final', claim: end, how: 'concluded' };
  }
  const others = pool.filter((c) => !same(c, last));
  if (!others.length) return { kind: 'final', claim: last, how: 'only' };
  // Different values under different names are data and a result; under one name, or none, a contradiction.
  const rivals = others.filter((c) => !c.label || !last.label || c.label === last.label);
  return rivals.length ? { kind: 'contradictory', claims: pool } : { kind: 'final', claim: last, how: 'last' };
}
