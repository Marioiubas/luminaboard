import { exactNumber, exactReference, inLettersOf, namesFunction, plainAnswer, sameInfinity, samePoint, sameRange, sameTurns, sameValues, sameWords, shortWords, wholeAngle, withPowers } from './answerReading';
import { sameKind } from './answerWords';
import { sameNumber } from './exam/answers';
import { finalAnswer } from './finalAnswer';
import { compareMath } from './math/equivalence';
import { parseQuantity, parseUnit, sameDim, type Quantity } from './quantities';
import type { AnswerFeedback, RubricCriterion } from './types';
import { gradeShortAnswer, normalizeForMatch, type ShortAnswerMark } from './textGrading';

/**
 * Phase 22: educational verification. Marks an answer by what it means, not how it is spelled:
 *
 * - numbers with units: "72 km/h" equals "20 m/s"; "9,81 m/s²" equals "9.81 m/s^2"; a right number
 *   with a wrong kind of unit (m instead of m/s) is caught and named;
 *   and the number has to be the one the student concludes with (see finalAnswer);
 * - algebra: "2(x+1)" equals "2x+2", "y = 1 + 2x" equals "y=2x+1", √(x²) is |x| and not x
 *   (exact algebra, then the whole real line, domains included: see math/equivalence);
 * - what neither can settle goes to the teacher as `review`, without marks either way;
 * - written answers: a rubric of criteria, each with ways of saying it (Greek or English, accents
 *   ignored); without one, the Phase 19 key-word marking.
 */

// ---------- Numbers with units ----------

export { parseQuantity, parseUnit, type Quantity };

export type NumericVerdict = 'correct' | 'wrong_value' | 'wrong_unit' | 'missing_unit' | 'unparsed';

/** Compares a numeric answer with the reference, converting units. Tolerance is relative (2 % by default). */
export function compareQuantities(answer: string, reference: string, relTol = 0.02): { verdict: NumericVerdict; expected?: Quantity; got?: Quantity } {
  const expected = parseQuantity(reference);
  const got = parseQuantity(answer);
  if (!expected) return { verdict: 'unparsed' };
  if (!got) return { verdict: 'unparsed', expected };
  const close = (a: number, b: number) => Math.abs(a - b) <= Math.max(relTol * Math.abs(b), 1e-12);
  // «1.000 m» is a thousand metres in Greek writing and one metre in English: either reading may be meant.
  const wanted = /^\s*[-+−]?[1-9]\d{0,2}(?:\.\d{3})+(?![\d,.])/.exec(reference);
  if (wanted && !close(got.si, expected.si)) {
    const other = compareQuantities(answer, wanted[0].replace(/\./g, '') + reference.slice(wanted[0].length), relTol);
    if (other.verdict === 'correct') return other;
  }
  const grouped = /^\s*[-+−]?\d{1,3}(?:\.\d{3})+(?![\d,.])/.exec(answer);
  if (grouped && !close(got.si, expected.si)) {
    const other = compareQuantities(grouped[0].replace(/\./g, '') + answer.slice(grouped[0].length), reference, relTol);
    if (other.verdict === 'correct') return other;
  }
  // 27 °C is 300 K: a temperature, not a change of temperature.
  const C = /^(?:°\s*C|oC)$/;
  if (C.test(expected.unit) !== C.test(got.unit) && sameDim(expected.dim, got.dim) && got.dim[4] === 1 && got.dim.every((d, i) => i === 4 || !d)) {
    if (Math.abs(got.value + (C.test(got.unit) ? 273 : -273) - expected.value) <= 0.6) return { verdict: 'correct', expected, got };
  }
  // A share: 0,5 is 50 %.
  if (sameDim(expected.dim, got.dim) && !got.unit && close(got.si, expected.si)) return { verdict: 'correct', expected, got };
  const refHasUnit = expected.unit !== '';
  const gotHasUnit = got.unit !== '';
  if (refHasUnit && !gotHasUnit) return { verdict: close(got.value, expected.value) ? 'missing_unit' : 'wrong_value', expected, got };
  if (refHasUnit && !sameDim(got.dim, expected.dim)) return { verdict: 'wrong_unit', expected, got };
  return { verdict: close(got.si, expected.si) ? 'correct' : 'wrong_value', expected, got };
}

// ---------- Symbolic equivalence ----------

/** Looks like algebra (has an operator or a variable), not a sentence. */
export function looksSymbolic(s: string): boolean {
  const t = s.trim();
  if (!t || t.length > 120) return false;
  if (/[A-Za-zΑ-Ωα-ωά-ώ]{4,}/.test(t.replace(/\\[a-z]+|sqrt|sin|cos|tan|exp|log|συν/gi, ''))) return false;
  return /[=+\-*/^()²³√∛∜·×⋅∙]/.test(t) || /\d[a-zα-ω]/i.test(t) || /\\(?:[dt]?frac|sqrt|ln|log|pi)(?![a-z])/.test(t);
}

/**
 * Whether two expressions (or two equations) mean the same thing: true only when they agree and
 * exist in the same places (single points apart), null when that could not be established.
 */
export function equivalentExpressions(a: string, b: string): boolean | null {
  const r = compareMath(a, b);
  if (r.verdict === 'inconclusive') return null;
  return r.verdict === 'equal' && r.domain !== 'region';
}

// ---------- Rubrics ----------

export type { RubricCriterion };

/** Keeps only well-formed criteria from AI or teacher input. */
export function sanitizeRubric(raw: unknown): RubricCriterion[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: RubricCriterion[] = [];
  for (const [i, c] of raw.slice(0, 6).entries()) {
    if (!c || typeof c !== 'object') continue;
    const r = c as Record<string, unknown>;
    const describe = String(r.describe || '').trim().slice(0, 160);
    const anyOf = (Array.isArray(r.anyOf) ? r.anyOf : [])
      .map((x) => String(x).trim().slice(0, 120))
      .filter(Boolean)
      .slice(0, 6);
    if (!describe || !anyOf.length) continue;
    const points = Math.min(5, Math.max(0.5, Number(r.points) || 1));
    out.push({ id: String(r.id || `c${i + 1}`).slice(0, 24), describe, points, anyOf });
  }
  return out.length ? out : undefined;
}

export interface RubricMark {
  points: number;
  max: number;
  met: string[];
  missed: string[];
}

// Greek and English inflections: «νόμος/νόμο/νόμου», «force/forces» share a stem.
const ENDINGS = ['ουσ', 'ους', 'εσ', 'ες', 'ων', 'ος', 'ου', 'ης', 'ας', 'οι', 'ων', 'ing', 'es', 'ed', 'ο', 'α', 'η', 'ι', 'ε', 's'];
function stem(w: string): string {
  if (w.length < 4) return w;
  for (const e of ENDINGS) if (w.endsWith(e) && w.length - e.length >= 3) return w.slice(0, -e.length);
  return w;
}

function phraseMet(answerNorm: string, phrase: string): boolean {
  const words = normalizeForMatch(phrase)
    .split(' ')
    .filter((w) => w.length > 2);
  if (!words.length) return false;
  const have = answerNorm.split(' ').map(stem);
  const hit = words.map(stem).filter((w) => have.some((h) => h === w || (w.length >= 5 && h.startsWith(w.slice(0, 5))))).length;
  return hit >= Math.max(1, Math.ceil(words.length * 0.67));
}

export function gradeWithRubric(answer: string, rubric: RubricCriterion[]): RubricMark {
  const norm = normalizeForMatch(answer || '');
  const met: string[] = [];
  const missed: string[] = [];
  let points = 0;
  let max = 0;
  for (const c of rubric) {
    max += c.points;
    if (c.anyOf.some((p) => phraseMet(norm, p) || (looksSymbolic(p) && answerHasExpression(answer, p)))) {
      met.push(c.id);
      points += c.points;
    } else missed.push(c.id);
  }
  return { points, max, met, missed };
}

/** A formula in the rubric counts when the answer contains an equivalent one. */
function answerHasExpression(answer: string, expr: string): boolean {
  const candidates = (answer.match(/[^,;\n]{1,80}=[^,;\n]{1,80}/g) || []).map((s) => s.trim());
  return candidates.some((c) => {
    const tail = c.split(/\s(?=[A-Za-zα-ω]\s*=)/).pop() || c;
    return equivalentExpressions(tail, expr) === true;
  });
}

// ---------- One entry point ----------

export type AnswerKind = 'numeric' | 'symbolic' | 'rubric' | 'text';

export interface AnswerMark {
  kind: AnswerKind;
  verdict: 'full' | 'partial' | 'none' | 'blank' | 'unchecked';
  points: number;
  /** A short reason, in English (the client translates it). */
  reason?: string;
  /** Not decided automatically: a teacher has to read it, and it does not count until then. */
  review?: true;
  rubric?: RubricMark;
  text?: ShortAnswerMark;
}

/**
 * The student's formula against the expected one. "v = 2x + 2" answers "2(x+1)", "2x + 1" answers
 * "y = 2x + 1", and in "v = at = 2t" the first and last parts are what is claimed. null: no formula in it.
 */
function compareFormula(said: string, ref: string) {
  // One letter or number («x», «|x|», «5») is a formula too when a formula is asked for.
  if (!looksSymbolic(said) && !namesFunction(said) && !/^[^\p{L}]*\p{L}?[^\p{L}]*$/u.test(said)) return null;
  const parts = said.split('=').map((x) => x.trim());
  const refParts = ref.split('=').map((x) => x.trim());
  if (refParts.length === 1) return compareMath(parts[parts.length - 1], ref);
  if (parts.length === 1 && refParts.length === 2 && /^\p{L}[\p{L}\p{N}_()'′]{0,6}$/u.test(refParts[0])) return compareMath(said, refParts[1]);
  // «a_ν = 3ν − 1» and «αν = 3ν − 1»: the same name.
  const name = (s: string) => s.replace(/[_{}\s]/g, '');
  if (parts.length > 1 && refParts.length === 2 && /^\p{L}_?\{?[\p{L}\d]{0,3}\}?$/u.test(refParts[0]) && name(refParts[0]).length > 1 && name(parts[0]) === name(refParts[0])) return compareMath(parts[parts.length - 1], refParts[1]);
  // «y' = 2x» and «f'(x) = 2x»: two names of one derivative.
  const primes = (s: string) => /^(?:\p{L}\s*(['′]*)\s*\(\s*\p{L}\s*\)|[yψ](['′]*))$/u.exec(s);
  const p = primes(parts[0]), q = refParts.length === 2 ? primes(refParts[0]) : null;
  if (parts.length > 1 && p && q && (p[1] ?? p[2]).length === (q[1] ?? q[2]).length && (q[1] ?? q[2])) return compareMath(parts[parts.length - 1], refParts[1]);
  const one = /\s(?:ή|η|or)\s|[,;±]/u.test(said) || parts.length <= 2;
  return compareMath(one ? said : `${parts[0]} = ${parts[parts.length - 1]}`, ref);
}

/**
 * Marks one answer. The reference decides how: a number (with a unit) is checked numerically,
 * a formula symbolically, a rubric criterion by criterion, anything else by its key words.
 */
export function checkAnswer(answer: unknown, reference: string, max = 1, opts: { rubric?: RubricCriterion[]; topic?: string; relTol?: number } = {}): AnswerMark {
  const typed = typeof answer === 'string' ? answer.trim() : typeof answer === 'number' ? String(answer) : '';
  // A formula, a set or a name is short. A long text is a solution: its conclusion is at the end, and only its numbers and words are read.
  const brief = typed.length <= 200;
  const text = plainAnswer(typed.slice(-1500).replace(/^\s*(?:η\s+)?(?:σωστ[ήη]\s+)?(?:απ[άα]ντηση|answer)\s*(?:ε[ίι]ναι\s*(?:το|η|ο)?)?\s*[:=]?\s+/iu, '').replace(/^\s*(?:(?:[άα]ρα|τελικ[άα]|οπ[όο]τε|επομ[έε]νως|δηλαδ[ήη]|πρ[έε]πει)\s*,?\s*)+(?:να\s+)?(?:ε[ίι]ναι\s+)?/iu, '')).trim();
  if (!typed) return { kind: 'text', verdict: 'blank', points: 0 };
  const half = Math.round((max / 2) * 10) / 10;

  if (opts.rubric?.length) {
    const r = gradeWithRubric(typed, opts.rubric);
    const points = r.max ? Math.round(((r.points / r.max) * max) * 10) / 10 : 0;
    return { kind: 'rubric', verdict: points >= max ? 'full' : points > 0 ? 'partial' : 'none', points, rubric: r };
  }

  const kind = brief ? sameKind(text, plainAnswer(reference).trim()) : null;
  if (kind === 'full') return { kind: 'text', verdict: 'full', points: max };
  if (kind === 'none') return { kind: 'text', verdict: 'none', points: 0, reason: 'The value is not right.' };
  if (kind === 'ask') return { kind: 'text', verdict: 'unchecked', points: 0, review: true };

  // «pH = 13» and «ΔΗ = −20 kJ» are asked as the number.
  const named = plainAnswer(reference).trim(), rhs = /^(?:\p{L}[\p{L}\d_{}]*(?:\([\p{L}\d]+\))?|\|[^|=]+\|)\s*=\s*([^=]+)$/u.exec(named)?.[1];
  // «4π m/s» is a number with a unit as well.
  const asked = rhs && (parseQuantity(rhs) || exactNumber(rhs)) ? rhs.trim() : named, of = exactNumber(asked);
  const ref = of?.unit ? `${of.value} ${of.unit}` : asked;
  const quantity = parseQuantity(ref);
  // «√3/2», «5/2 N», «10^5 Pa», «π/6»: one number, though not written as a decimal.
  const said1 = brief ? exactNumber(text) : null;
  if (quantity && said1) {
    const v = compareQuantities(`${said1.value} ${said1.unit}`, ref, opts.relTol).verdict;
    if (v === 'correct') return { kind: 'numeric', verdict: 'full', points: max };
    if (v === 'missing_unit') return { kind: 'numeric', verdict: 'partial', points: half, reason: 'Right number, but the unit is missing.' };
    if (v === 'wrong_unit') return { kind: 'numeric', verdict: 'partial', points: half, reason: 'The unit is not the right kind of quantity.' };
    if (v === 'wrong_value') return { kind: 'numeric', verdict: 'none', points: 0, reason: 'The value is not right.' };
  }
  // «x = 2,5» is the root itself, not a measurement.
  if (quantity && !quantity.unit && ref !== named && opts.relTol === undefined) opts = { ...opts, relTol: 0.005 };
  // «επιβράδυνση 2 m/s²» for −2 m/s², «εκλύονται 890 kJ»: the sign is said in words.
  if (quantity && quantity.value < 0 && /μ[έε]τρο|επιβρ[άα]δ|εκλ[ύυ]|ελαττ[ώω]|μει[ώω]|απορροφ|αποβ[άα]λλ/iu.test(text)) {
    const got = finalAnswer(text, quantity, (x, y) => Math.abs(x - y) <= 0.02 * Math.abs(y));
    if (got.kind === 'final' && ['correct', 'missing_unit'].includes(compareQuantities(got.claim.text, ref.replace(/^\s*[-−]\s*/, ''), opts.relTol).verdict)) return { kind: 'numeric', verdict: 'unchecked', points: 0, review: true };
  }
  // 1822 is not 1821, and 100110 is not 100101: a whole number without a unit is counted, not measured.
  if (quantity && !quantity.unit && /^[-+−]?\d+$/.test(ref) && !/\d[.,]\d/.test(text) && (opts.relTol === undefined || ref !== named)) opts = { ...opts, relTol: 0 };
  if (quantity) {
    const near = (x: number, y: number) => Math.abs(x - y) <= Math.max((opts.relTol ?? 0.02) * Math.abs(y), 1e-12);
    const said = finalAnswer(text, quantity, near);
    if (said.kind === 'contradictory') {
      const right = said.claims.some((c) => ['correct', 'missing_unit'].includes(compareQuantities(c.text, ref, opts.relTol).verdict));
      // With the right value among several, a person decides what was meant. Without it, nothing is right.
      return right
        ? { kind: 'numeric', verdict: 'unchecked', points: 0, review: true, reason: 'The answer gives different values. The teacher decides.' }
        : { kind: 'numeric', verdict: 'none', points: 0, reason: 'The value is not right.' };
    }
    if (said.kind === 'final') {
      const v = compareQuantities(said.claim.text, ref, opts.relTol).verdict;
      if (v === 'correct') return { kind: 'numeric', verdict: 'full', points: max };
      if (v === 'missing_unit') return { kind: 'numeric', verdict: 'partial', points: half, reason: 'Right number, but the unit is missing.' };
      if (v === 'wrong_unit') return { kind: 'numeric', verdict: 'partial', points: half, reason: 'The unit is not the right kind of quantity.' };
      return { kind: 'numeric', verdict: 'none', points: 0, reason: 'The value is not right.' };
    }
    if (!/\d/.test(text)) return { kind: 'numeric', verdict: 'none', points: 0, reason: 'No number was given.' };
  }

  const far = quantity || !brief ? undefined : sameInfinity(text, ref);
  if (far !== undefined) return far ? { kind: 'symbolic', verdict: 'full', points: max } : far === null ? { kind: 'symbolic', verdict: 'unchecked', points: 0, review: true, reason: 'Could not be checked automatically. The teacher decides.' } : { kind: 'symbolic', verdict: 'none', points: 0, reason: 'The value is not right.' };

  // An exact number is asked: the same number, or that number rounded to two decimals or more.
  const exact = quantity || !brief ? null : exactReference(ref);
  if (exact !== null) {
    const last = said1 ? said1.text : text.split(/[=≈≃]/).pop()!.trim();
    const q = parseQuantity(said1 ? `${said1.value} ${said1.unit}` : last);
    const turned = q?.unit && !/^rad$|^ακτ/i.test(q.unit) && q.dim.every((d) => !d) ? q.si : null;
    // 16,7 % is 1/6: as exact as its digits.
    const digits = /%/.test(q?.unit ?? '') ? 0.51 * 10 ** -((/[.,](\d+)/.exec(last)?.[1].length ?? 1) + 2) : 0;
    let same = turned !== null ? Math.abs(turned - exact) <= Math.max(digits, 1e-3 * Math.abs(exact)) : sameNumber(q && q.unit ? String(q.value) : last, exact);
    // «το όριο είναι 0,25».
    if (same === null) {
      const of = parseQuantity(exact.toFixed(12)), got = of && finalAnswer(text, of, (x, y) => Math.abs(x - y) <= 0.005 * Math.abs(y));
      if (got?.kind === 'final') same = sameNumber(got.claim.text, exact) || null;
    }
    if (same) return { kind: 'symbolic', verdict: 'full', points: max };
    if (same === false) return { kind: 'symbolic', verdict: 'none', points: 0, reason: 'The value is not right.' };
  }

  // «x > 2», «(2, +∞)», «x = 2 ή x = 3».
  const turned = quantity || !brief || exact !== null ? { asked: false, same: null } : sameTurns(text, ref);
  if (turned.asked) return turned.same ? { kind: 'symbolic', verdict: 'full', points: max } : turned.same === false ? { kind: 'symbolic', verdict: 'none', points: 0, reason: 'The value is not right.' } : { kind: 'symbolic', verdict: 'unchecked', points: 0, review: true, reason: 'Could not be checked automatically. The teacher decides.' };
  const point = quantity || !brief || exact !== null ? null : samePoint(text, ref);
  const range = quantity || !brief || exact !== null || point !== null ? { asked: false, same: null } : sameRange(text, ref);
  const list = point !== null ? point : range.asked ? range.same : quantity || !brief || exact !== null ? null : sameValues(text, ref);
  if (list !== null) return list ? { kind: 'symbolic', verdict: 'full', points: max } : { kind: 'symbolic', verdict: 'none', points: 0, reason: 'The value is not right.' };
  if (range.asked) return { kind: 'symbolic', verdict: 'unchecked', points: 0, review: true, reason: 'Could not be checked automatically. The teacher decides.' };

  if (!quantity && brief && (looksSymbolic(ref) || namesFunction(ref))) {
    // «1/x, x > 0»: where it holds, said beside it.
    const bare = text.replace(/^[^:=]*:\s*/, '').replace(/^([^<>≠≤≥]+?)(?:,|\s+(?:με|για|όπου|where|for))\s*\p{L}\s*(?:[<>≠≤≥]|>=|<=)[^=]*$/iu, '$1');
    const said = wholeAngle(inLettersOf(withPowers(bare, ref), ref));
    const formula = wholeAngle(ref);
    let r = compareFormula(said, formula);
    // 3,14r² is πr² to everybody.
    if (r?.verdict === 'different' && /π|pi/.test(ref) && /3[.,]14\d*/.test(said)) { const p = compareFormula(said.replace(/3[.,]14\d*/g, 'π'), formula); if (p?.verdict === 'equal') r = p; }
    // «e^2x» may have been meant as e^(2x): a person can tell.
    if (r?.verdict === 'different' && /\^\s*-?\d*\s*\p{L}/u.test(said)) {
      const p = compareFormula(said.replace(/\^\s*(-?\d+\s*\p{L}|-\s*\p{L})(?!\p{L})/gu, '^($1)'), formula);
      if (p?.verdict === 'equal') return { kind: 'symbolic', verdict: 'unchecked', points: 0, review: true, reason: 'Could not be checked automatically. The teacher decides.' };
    }
    if (r?.verdict === 'different') return { kind: 'symbolic', verdict: 'none', points: 0, reason: 'Not equivalent to the expected expression.' };
    if (r?.verdict === 'equal') {
      if (r.domain === 'region') return { kind: 'symbolic', verdict: 'partial', points: half, reason: 'Right only where both are defined: check the domain.' };
      return { kind: 'symbolic', verdict: 'full', points: max, ...(r.domain === 'points' ? { reason: 'Correct. Mind the values where the original is not defined.' } : {}) };
    }
    // A formula nobody could settle is for the teacher, not for key words.
    if (r) return { kind: 'symbolic', verdict: 'unchecked', points: 0, review: true, reason: 'Could not be checked automatically. The teacher decides.' };
  }

  if (brief && sameWords(typed, reference)) return { kind: 'text', verdict: 'full', points: max };
  // «mgh» and «m·g·h»: letters side by side are a product, when signs of a product are written between them.
  if (brief && /^\p{L}{2,4}$/u.test(ref) && /[·*×⋅∙/^\s]/.test(text) && looksSymbolic(text)) {
    const r = compareMath(inLettersOf(text.split('=').pop()!, ref), ref);
    if (r.verdict === 'equal') return { kind: 'symbolic', verdict: 'full', points: max };
  }
  const few = brief ? shortWords(typed, reference) : null;
  if (few === 'full') return { kind: 'text', verdict: 'full', points: max };
  if (few === 'none') return { kind: 'text', verdict: 'none', points: 0 };
  if (few === 'ask') return { kind: 'text', verdict: 'unchecked', points: 0, review: true };

  const mark = gradeShortAnswer(typed, `${reference.trim()} ${opts.topic || ''}`, max);
  // «όχι» for «ναι», «RNA» for «DNA»: too short for key words, and not nothing.
  if (mark.verdict === 'blank' && /[\p{L}\p{N}]/u.test(typed)) return { kind: 'text', verdict: 'unchecked', points: 0, review: true };
  return { kind: 'text', verdict: mark.verdict, points: mark.points, text: mark, ...(mark.verdict === 'unchecked' ? { review: true as const } : {}) };
}

/**
 * Marks a question that may carry an exact answer, a model answer and a rubric: the rubric wins,
 * then the exact answer (numbers, units, formulas), then the key words of the model answer.
 */
export function markAnswer(answer: unknown, q: { answer?: string; sampleAnswer: string; topic?: string; rubric?: RubricCriterion[] }, max = 1): AnswerMark {
  if (q.rubric?.length) return checkAnswer(answer, q.sampleAnswer, max, { rubric: q.rubric });
  if (q.answer?.trim()) {
    const exact = checkAnswer(answer, q.answer, max);
    if (exact.kind !== 'text' || exact.verdict === 'blank' || exact.verdict === 'full' || exact.review) return exact;
  }
  return checkAnswer(answer, q.sampleAnswer, max, { topic: q.topic });
}

/** What the student is shown about a mark. */
export function feedbackOf(mark: AnswerMark, max: number, rubric?: RubricCriterion[]): AnswerFeedback {
  const missed = mark.rubric?.missed.map((id) => rubric?.find((c) => c.id === id)?.describe || id);
  return { points: mark.points, max, kind: mark.kind, reason: mark.reason, ...(mark.review ? { review: true as const } : {}), ...(missed?.length ? { missed } : {}) };
}
