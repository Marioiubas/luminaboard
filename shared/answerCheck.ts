import { compileExpression } from './diagram/expr';
import type { AnswerFeedback, RubricCriterion } from './types';
import { gradeShortAnswer, normalizeForMatch, type ShortAnswerMark } from './textGrading';

/**
 * Phase 22: educational verification. Marks an answer by what it means, not how it is spelled:
 *
 * - numbers with units: "72 km/h" equals "20 m/s"; "9,81 m/s²" equals "9.81 m/s^2"; a right number
 *   with a wrong kind of unit (m instead of m/s) is caught and named;
 * - algebra: "2(x+1)" equals "2x+2", "y = 1 + 2x" equals "y=2x+1" (checked by evaluating both at
 *   many points, never with eval);
 * - written answers: a rubric of criteria, each with ways of saying it (Greek or English, accents
 *   ignored); without one, the Phase 19 key-word marking.
 */

// ---------- Units and dimensional analysis ----------

/** Dimension exponents: length, mass, time, current, temperature, amount. */
type Dim = [number, number, number, number, number, number];
interface Unit {
  factor: number;
  dim: Dim;
}
const D = (l = 0, m = 0, t = 0, i = 0, k = 0, n = 0): Dim => [l, m, t, i, k, n];

const BASE: Record<string, Unit> = {
  m: { factor: 1, dim: D(1) },
  g: { factor: 1e-3, dim: D(0, 1) },
  s: { factor: 1, dim: D(0, 0, 1) },
  A: { factor: 1, dim: D(0, 0, 0, 1) },
  K: { factor: 1, dim: D(0, 0, 0, 0, 1) },
  mol: { factor: 1, dim: D(0, 0, 0, 0, 0, 1) },
  N: { factor: 1, dim: D(1, 1, -2) },
  J: { factor: 1, dim: D(2, 1, -2) },
  W: { factor: 1, dim: D(2, 1, -3) },
  Pa: { factor: 1, dim: D(-1, 1, -2) },
  C: { factor: 1, dim: D(0, 0, 1, 1) },
  V: { factor: 1, dim: D(2, 1, -3, -1) },
  Ω: { factor: 1, dim: D(2, 1, -3, -2) },
  ohm: { factor: 1, dim: D(2, 1, -3, -2) },
  Hz: { factor: 1, dim: D(0, 0, -1) },
  F: { factor: 1, dim: D(-2, -1, 4, 2) },
  T: { factor: 1, dim: D(0, 1, -2, -1) },
  L: { factor: 1e-3, dim: D(3) },
  l: { factor: 1e-3, dim: D(3) },
  h: { factor: 3600, dim: D(0, 0, 1) },
  min: { factor: 60, dim: D(0, 0, 1) },
  eV: { factor: 1.602176634e-19, dim: D(2, 1, -2) },
  cal: { factor: 4.184, dim: D(2, 1, -2) },
  atm: { factor: 101325, dim: D(-1, 1, -2) },
  bar: { factor: 1e5, dim: D(-1, 1, -2) },
};
/** Greek spellings seen in Λύκειο answers. */
const ALIASES: Record<string, string> = {
  μ: 'm', // a lone «μ» in a unit slot is used for metres in some notes; prefix μ is handled below
  χλμ: 'km',
  εκ: 'cm',
  χιλ: 'mm',
  δ: 's',
  sec: 's',
  ώρα: 'h',
  kgr: 'kg',
  κιλά: 'kg',
  γρ: 'g',
  ohms: 'ohm',
  '°C': 'K', // differences only: a temperature change in °C equals the same change in K
  oC: 'K',
};
const PREFIX: Record<string, number> = { G: 1e9, M: 1e6, k: 1e3, h: 1e2, c: 1e-2, m: 1e-3, μ: 1e-6, u: 1e-6, n: 1e-9, p: 1e-12 };

function lookupUnit(sym: string): Unit | null {
  const s = ALIASES[sym] ?? sym;
  if (BASE[s]) return BASE[s];
  // A prefix only on a real unit symbol: "km", "mA", "μF", "kWh" is handled as kW·h by the parser.
  for (const [p, f] of Object.entries(PREFIX)) {
    if (s.startsWith(p) && s.length > p.length && BASE[s.slice(p.length)]) {
      const u = BASE[s.slice(p.length)];
      return { factor: u.factor * f, dim: u.dim };
    }
  }
  return null;
}

/** "km/h", "m/s^2", "kg·m/s²", "N m", "m s^-1", "J/(kg·K)". null when it isn't a unit. */
export function parseUnit(raw: string): Unit | null {
  let s = raw.trim().replace(/²/g, '^2').replace(/³/g, '^3').replace(/⁻¹/g, '^-1').replace(/[·⋅*×]/g, ' ').replace(/\s*\^\s*/g, '^');
  if (!s) return { factor: 1, dim: D() };
  if (s.length > 40) return null;
  s = s.replace(/\(([^()]*)\)/g, (_m, inner: string) => inner.replace(/\s+/g, '~')); // J/(kg K): keep the group under the slash
  let factor = 1;
  const dim = D();
  const parts = s.split('/');
  for (let pi = 0; pi < parts.length; pi++) {
    const sign = pi === 0 ? 1 : -1;
    const words = parts[pi].split(/[\s~]+/).filter(Boolean);
    if (!words.length && pi > 0) return null;
    for (const w of words) {
      const m = /^([^\^\d-]+)(?:\^?(-?\d+))?$/.exec(w);
      if (!m) return null;
      const u = lookupUnit(m[1]);
      if (!u) return null;
      const p = (m[2] ? Number(m[2]) : 1) * sign;
      factor *= Math.pow(u.factor, p);
      for (let k = 0; k < 6; k++) dim[k] += u.dim[k] * p;
    }
  }
  return { factor, dim };
}

const sameDim = (a: Dim, b: Dim) => a.every((v, i) => v === b[i]);

export interface Quantity {
  value: number;
  unit: string;
  si: number;
  dim: Dim;
}

/** "9,81 m/s²", "3·10^8 m/s", "1.5e-3 A", "−4", "2,5 χλμ". null when it isn't a number (with a unit). */
export function parseQuantity(raw: string): Quantity | null {
  const s = raw
    .trim()
    .replace(/[−–]/g, '-')
    .replace(/(\d)[\s.](?=\d{3}(?!\d))/g, (m, d: string, off: number, all: string) => (/,\d/.test(all) ? d : m)) // 1.000,5 → 1000,5
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/\s*[x×·*]\s*10\s*\^\s*\(?\s*(-?\d+)\s*\)?/g, 'e$1')
    .replace(/\s*[x×·*]\s*10([⁻]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+)/g, (_m, sup: string) => `e${supToNum(sup)}`)
    .replace(/[=≈]\s*/g, '')
    .replace(/\.$/, '');
  const m = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\s*(.*)$/i.exec(s);
  if (!m) return null;
  const value = Number(m[1]);
  if (!Number.isFinite(value)) return null;
  const unitText = m[2].trim();
  const u = parseUnit(unitText);
  if (!u) return null;
  return { value, unit: unitText, si: value * u.factor, dim: u.dim };
}

function supToNum(sup: string): string {
  const map: Record<string, string> = { '⁻': '-', '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9' };
  return [...sup].map((c) => map[c] ?? '').join('');
}

export type NumericVerdict = 'correct' | 'wrong_value' | 'wrong_unit' | 'missing_unit' | 'unparsed';

/** Compares a numeric answer with the reference, converting units. Tolerance is relative (2 % by default). */
export function compareQuantities(answer: string, reference: string, relTol = 0.02): { verdict: NumericVerdict; expected?: Quantity; got?: Quantity } {
  const expected = parseQuantity(reference);
  const got = parseQuantity(answer);
  if (!expected) return { verdict: 'unparsed' };
  if (!got) return { verdict: 'unparsed', expected };
  const close = (a: number, b: number) => Math.abs(a - b) <= Math.max(relTol * Math.abs(b), 1e-12);
  const refHasUnit = expected.unit !== '';
  const gotHasUnit = got.unit !== '';
  if (refHasUnit && !gotHasUnit) return { verdict: close(got.value, expected.value) ? 'missing_unit' : 'wrong_value', expected, got };
  if (refHasUnit && !sameDim(got.dim, expected.dim)) return { verdict: 'wrong_unit', expected, got };
  return { verdict: close(got.si, expected.si) ? 'correct' : 'wrong_value', expected, got };
}

// ---------- Symbolic equivalence ----------

const KNOWN_WORDS = ['sin', 'cos', 'tan', 'ημ', 'συν', 'εφ', 'sqrt', 'abs', 'exp', 'ln', 'log', 'pi', 'π'];

/** The variables (single letters) in an expression, with function names left alone. */
function variablesOf(expr: string): string[] {
  const vars = new Set<string>();
  for (const word of expr.match(/[A-Za-zΑ-Ωα-ωάέήίόύώ]+/g) || []) {
    let rest = word.toLowerCase();
    while (rest) {
      const name = KNOWN_WORDS.find((k) => rest.startsWith(k));
      if (name) rest = rest.slice(name.length);
      else {
        if (rest[0] !== 'e') vars.add(rest[0]);
        rest = rest.slice(1);
      }
    }
  }
  return [...vars].sort();
}

/** Puts numbers in for the variables, so the one-variable evaluator can compute it. */
function substitute(expr: string, values: Record<string, number>): string {
  return expr.replace(/[A-Za-zΑ-Ωα-ωάέήίόύώ]+/g, (word) => {
    let out = '';
    let rest = word.toLowerCase();
    while (rest) {
      const name = KNOWN_WORDS.find((k) => rest.startsWith(k));
      if (name) {
        out += ` ${name} `;
        rest = rest.slice(name.length);
      } else {
        const v = rest[0];
        out += v in values ? `(${values[v]})` : v === 'e' ? ' e ' : v;
        rest = rest.slice(1);
      }
    }
    return out;
  });
}

function evaluate(expr: string, values: Record<string, number>): number {
  return compileExpression(substitute(expr, values))(0);
}

/** Looks like algebra (has an operator or a variable), not a sentence. */
export function looksSymbolic(s: string): boolean {
  const t = s.trim();
  if (!t || t.length > 120) return false;
  if (/[A-Za-zΑ-Ωα-ωά-ώ]{4,}/.test(t.replace(/sqrt|sin|cos|tan|exp|log|συν/gi, ''))) return false;
  return /[=+\-*/^()²³√]/.test(t) || /\d[a-zα-ω]/i.test(t);
}

/**
 * Whether two expressions (or two equations) mean the same thing. Equations "L = R" are compared
 * by L − R, up to a constant factor ("2y = 4x + 2" is "y = 2x + 1").
 */
export function equivalentExpressions(a: string, b: string, samples = 12): boolean | null {
  const norm = (s: string) => s.replace(/\$/g, '').replace(/\\cdot|\\times/g, '*').replace(/\\left|\\right/g, '').replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, '(($1)/($2))').replace(/\\sqrt\{([^{}]*)\}/g, 'sqrt($1)').replace(/[{}]/g, (c) => (c === '{' ? '(' : ')')).replace(/(ημ|συν|εφ|sin|cos|tan)\^(\d+)\s*([a-zα-ω]|\([^()]*\))/gi, '(($1($3))^$2)').trim();
  const A = norm(a);
  const B = norm(b);
  const split = (s: string) => {
    const parts = s.split('=');
    return parts.length === 2 ? `(${parts[0]})-(${parts[1]})` : parts.length === 1 ? s : null;
  };
  const isEq = A.includes('=') || B.includes('=');
  if (isEq && !(A.includes('=') && B.includes('='))) return false;
  const ea = split(A);
  const eb = split(B);
  if (!ea || !eb) return null;
  const vars = [...new Set([...variablesOf(ea), ...variablesOf(eb)])];
  let seed = 7;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  let ratio: number | null = null;
  let checked = 0;
  for (let i = 0; i < samples * 3 && checked < samples; i++) {
    const values = Object.fromEntries(vars.map((v) => [v, Math.round((0.3 + rand() * 2.7) * 1000) / 1000]));
    let va: number;
    let vb: number;
    try {
      va = evaluate(ea, values);
      vb = evaluate(eb, values);
    } catch {
      return null;
    }
    if (!Number.isFinite(va) || !Number.isFinite(vb)) continue;
    checked++;
    if (isEq) {
      if (Math.abs(vb) < 1e-9) {
        if (Math.abs(va) > 1e-6) return false;
        continue;
      }
      const r = va / vb;
      if (ratio === null) ratio = r;
      else if (Math.abs(r - ratio) > 1e-6 * Math.max(1, Math.abs(ratio))) return sameSolutions(ea, eb, vars);
    } else if (Math.abs(va - vb) > 1e-6 * Math.max(1, Math.abs(va), Math.abs(vb))) return false;
  }
  if (!checked) return null;
  return !isEq || (ratio !== null && Math.abs(ratio) > 1e-9);
}

/**
 * Two equations with the same solutions, rearranged ("F = ma" and "a = F/m"): points that solve
 * one (found by Newton's method on one variable) must solve the other, both ways round.
 */
function sameSolutions(fa: string, fb: string, vars: string[]): boolean {
  let seed = 11;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const f = (e: string, v: Record<string, number>) => {
    try {
      return evaluate(e, v);
    } catch {
      return Number.NaN;
    }
  };
  const confirm = (from: string, to: string): boolean => {
    let ok = 0;
    for (let tries = 0; tries < 40 && ok < 5; tries++) {
      const z = vars[tries % vars.length];
      const v = Object.fromEntries(vars.map((k) => [k, 0.3 + rand() * 2.7]));
      // Newton on z.
      let found = false;
      for (let it = 0; it < 40; it++) {
        const y = f(from, v);
        if (!Number.isFinite(y)) break;
        if (Math.abs(y) < 1e-10) {
          found = true;
          break;
        }
        const h = 1e-6 * Math.max(1, Math.abs(v[z]));
        const dy = (f(from, { ...v, [z]: v[z] + h }) - y) / h;
        if (!Number.isFinite(dy) || Math.abs(dy) < 1e-12) break;
        v[z] -= y / dy;
      }
      if (!found) continue;
      const other = f(to, v);
      if (!Number.isFinite(other)) continue;
      const scale = Math.max(1, ...vars.map((k) => Math.abs(v[k])));
      if (Math.abs(other) > 1e-6 * scale * scale) return false;
      ok++;
    }
    return ok >= 3;
  };
  return confirm(fa, fb) && confirm(fb, fa);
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
  rubric?: RubricMark;
  text?: ShortAnswerMark;
}

/**
 * Marks one answer. The reference decides how: a number (with a unit) is checked numerically,
 * a formula symbolically, a rubric criterion by criterion, anything else by its key words.
 */
export function checkAnswer(answer: unknown, reference: string, max = 1, opts: { rubric?: RubricCriterion[]; topic?: string; relTol?: number } = {}): AnswerMark {
  const text = typeof answer === 'string' ? answer.trim() : typeof answer === 'number' ? String(answer) : '';
  if (!text) return { kind: 'text', verdict: 'blank', points: 0 };
  const half = Math.round((max / 2) * 10) / 10;

  if (opts.rubric?.length) {
    const r = gradeWithRubric(text, opts.rubric);
    const points = r.max ? Math.round(((r.points / r.max) * max) * 10) / 10 : 0;
    return { kind: 'rubric', verdict: points >= max ? 'full' : points > 0 ? 'partial' : 'none', points, rubric: r };
  }

  const ref = reference.trim();
  const quantity = parseQuantity(ref);
  if (quantity) {
    // The number may sit inside a sentence: «v = 20 m/s» or «η ταχύτητα είναι 20 m/s».
    const tries = [text, ...(text.match(/[-−+]?\d[\d.,]*(?:\s*[x×·*]\s*10\s*\^?\s*-?\d+)?\s*[^\s,;]*(?:\s*\/\s*[^\s,;]+)?/g) || [])];
    let best: NumericVerdict = 'unparsed';
    for (const t of tries) {
      const v = compareQuantities(t.replace(/^.*[=≈]\s*/, ''), ref, opts.relTol).verdict;
      if (v === 'correct') return { kind: 'numeric', verdict: 'full', points: max };
      if (v === 'missing_unit' || v === 'wrong_unit') best = v;
      else if (best === 'unparsed' && v === 'wrong_value') best = v;
    }
    if (best === 'missing_unit') return { kind: 'numeric', verdict: 'partial', points: half, reason: 'Right number, but the unit is missing.' };
    if (best === 'wrong_unit') return { kind: 'numeric', verdict: 'partial', points: half, reason: 'The unit is not the right kind of quantity.' };
    if (best === 'wrong_value') return { kind: 'numeric', verdict: 'none', points: 0, reason: 'The value is not right.' };
  }

  if (!quantity && looksSymbolic(ref)) {
    // «v = 2x + 2» against the expression «2(x+1)»: compare what comes after the last «=».
    const said = text.replace(/^.*?:\s*/, '');
    const eq = equivalentExpressions(ref.includes('=') ? said : said.split('=').pop() || said, ref);
    if (eq === true) return { kind: 'symbolic', verdict: 'full', points: max };
    if (eq === false) return { kind: 'symbolic', verdict: 'none', points: 0, reason: 'Not equivalent to the expected expression.' };
  }

  const mark = gradeShortAnswer(text, `${ref} ${opts.topic || ''}`, max);
  return { kind: 'text', verdict: mark.verdict, points: mark.points, text: mark };
}

/**
 * Marks a question that may carry an exact answer, a model answer and a rubric: the rubric wins,
 * then the exact answer (numbers, units, formulas), then the key words of the model answer.
 */
export function markAnswer(answer: unknown, q: { answer?: string; sampleAnswer: string; topic?: string; rubric?: RubricCriterion[] }, max = 1): AnswerMark {
  if (q.rubric?.length) return checkAnswer(answer, q.sampleAnswer, max, { rubric: q.rubric });
  if (q.answer?.trim()) {
    const exact = checkAnswer(answer, q.answer, max);
    if (exact.kind !== 'text' || exact.verdict === 'blank') return exact;
  }
  return checkAnswer(answer, q.sampleAnswer, max, { topic: q.topic });
}

/** What the student is shown about a mark. */
export function feedbackOf(mark: AnswerMark, max: number, rubric?: RubricCriterion[]): AnswerFeedback {
  const missed = mark.rubric?.missed.map((id) => rubric?.find((c) => c.id === id)?.describe || id);
  return { points: mark.points, max, kind: mark.kind, reason: mark.reason, ...(missed?.length ? { missed } : {}) };
}
