/**
 * How students type an answer: «20 Νιούτον», «50 τοις εκατό», «3 τ.εκ.», «√3/2», «x₁ = 2, x₂ = 3», «(2, +∞)», χ for x
 * and υ for v. Brought to one plain form here, so that answerCheck compares what is meant and not how it is spelled.
 */
import { readNumber, readSet, sameNumber, sameSet } from './exam/answers';
import { parseMath, variablesIn } from './math/equivalence';
import { numberOf } from './math/study';
import { parseQuantity } from './quantities';

/** LaTeX signs and units in words to the plain signs. Letters of names and formulas stay as they are. */
export function plainAnswer(src: string): string {
  return src.normalize('NFC')
    .replace(/\\ /g, ' ').replace(/\\eta\s*\\mu(?![a-z])/g, 'ημ').replace(/\\sigma\s*\\upsilon\s*\\nu(?![a-z])/g, 'συν')
    .replace(/\\(mu|Omega|Delta|Phi|Sigma|Theta|lambda|nu|kappa|theta|rho|alpha|beta|upsilon|omega|varphi|phi)(?![a-z])\s*/g, (_m, n: string) => ({ mu: 'μ', Omega: 'Ω', Delta: 'Δ', Phi: 'Φ', Sigma: 'Σ', Theta: 'Θ', lambda: 'λ', nu: 'ν', kappa: 'κ', theta: 'θ', rho: 'ρ', alpha: 'α', beta: 'β', upsilon: 'υ', omega: 'ω', varphi: 'φ', phi: 'φ' })[n]!)
    .replace(/\\(?:vec|overline|bar)\s*\{?\s*(\p{L})\s*\}?/gu, '$1')
    .replace(/(?:τετραγωνικ[ήη]\s+)?ρ[ίι]ζα\s*(?:του\s+)?(?=[\d(\p{L}])/giu, '√').replace(/τετραγωνικ\p{L}*\s+μον[άα]δ\p{L}*/giu, 'τ.μ')
    .replace(/\$/g, '').replace(/(\d)\{,\}(?=\d)/g, '$1,').replace(/\\(?:cdot|times)(?![A-Za-z])/g, '·').replace(/\^\s*\{\s*([-−]?\d+)\s*\}/g, '^$1')
    .replace(/\s*\(\s*S\.?\s*I\.?\s*\)|\s+S\.I\.?\s*$/g, '')
    .replace(/\\(?:left|right|,|;|!|quad|displaystyle)(?![A-Za-z])/g, '')
    .replace(/\\(leq?|geq?|neq?|in|infty|cup|pm|lt|gt|mathbb\s*\{?R\}?)(?![A-Za-z])/g, (_m, n: string) => ({ le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠', in: '∈', infty: '∞', cup: '∪', pm: '±', lt: '<', gt: '>' })[n] ?? 'ℝ')
    .replace(/\\?\bmathrm\s*\{([^{}]*)\}|\\text\s*\{([^{}]*)\}/g, (_m, a?: string, b?: string) => a ?? b ?? '')
    .replace(/\^\s*\{?\s*\\circ\s*\}?/g, '°').replace(/\\%/g, '%')
    .replace(/([Rℝ])\s*\\(?:setminus\s*)?\\?\{/g, '$1-{').replace(/\\([{}])/g, '$1')
    // 1.000.000 is a million, €12 is 12 €, and 5x10-2 is 5·10⁻².
    .replace(/(?<![\d.,])[1-9]\d{0,2}(?:\.\d{3}){2,}(?![\d.])/g, (m) => m.replaceAll('.', ''))
    .replace(/(\d)\s*(δισεκατομμ[ύυ]ρι\p{L}*|εκατομμ[ύυ]ρι\p{L}*|χιλι[άα]δες|billions?|millions?|thousands?)(?!\p{L})/giu, (_m, d: string, w: string) => `${d}·10^${/^(?:δ|b)/i.test(w) ? 9 : /^(?:ε|m)/i.test(w) ? 6 : 3}`)
    .replace(/€\s*(\d+(?:[.,]\d+)*)/g, '$1 €')
    .replace(/(\d\s*[x×χ]\s*10)\s*([-−]\d{1,2})(?!\d)/g, '$1^$2')
    .replace(/\u00b5/g, 'μ').replace(/ˣ/g, '^x')
    .replace(/\s*(?:τοις\s+(?:εκατ[όο]ν?|100)|percent|per\s+cent)(?!\p{L})/giu, '%')
    .replace(/(?:βαθμο[ίι]|βαθμο[ύυ]ς)\s+(?:κελσ[ίι]ου|c)(?!\p{L})/giu, '°C')
    .replace(/(?<!\p{L})(τετραγωνικ|κυβικ)\p{L}*\s+((?:μ[έε]τρ|εκατοστ|χιλι|δεκατ|δευτ)\p{L}*|[kcdm]?m|s|sec)(?!\p{L})/giu, (_m, k: string, u: string) => `${u}${/^τ/i.test(k) ? '²' : '³'}`)
    .replace(/(?<!\p{L})αν[ήη]κει(?:\s+στο)?(?!\p{L})/giu, '∈')
    .replace(/(?<=[\p{L}\d)])\s+δι[άα]\s+(?=[\p{L}\d(√])/giu, '/')
    .replace(/(?<=[-+−(,;→]\s*)[oοOΟ]{2}(?=\s*(?:[),;]|$))/g, '∞')
    // «x = - 3»: a sign with room after it.
    .replace(/(^|[=(:≈])(\s*)[-−–]\s+(?=[\d√.])/g, '$1$2-');
}

/** Units are only looked for in what stands after a number, so «M» there is mol/L and never a mass. */
const unitTail = (s: string): string | null => (s ? parseQuantity(`1 ${s}`)?.unit ?? null : '');

/**
 * «x = √3/2», «F = 5/2 N», «10^5 Pa», «π/6»: one number written as a sum of its parts, with its unit. Null for plain
 * decimals (they are read elsewhere, with the words around them) and for anything that is not one number.
 */
export function exactNumber(src: string): { value: number; unit: string; text: string } | null {
  const whole = src.trim().replace(/[.;]$/, '');
  if (/[;\n<>≤≥≠∈±]|,\s|\s(?:ή|η|και|or|and)\s/iu.test(whole)) return null;
  const s = whole.split(/[=≈≃]/).pop()!.trim();
  if (!s || !/[√∛∜½¼¾⅓⅔πe^/⁰¹²³⁴-⁹*·×:]|\\|sqrt|ρίζα|ριζα|pi|ln|log|ημ|συν|εφ|σφ|sin|cos|tan/iu.test(s)) return null;
  for (let i = s.length; i > 0; i--) {
    const tail = s.slice(i).trim(), unit = unitTail(tail);
    if (unit === null) continue;
    const text = s.slice(0, i).replace(/[\s·⋅*]+$/, ''), value = readNumber(text);
    if (value !== null && Number.isFinite(value)) return /^[-+−]?[\d.,\s]+$/.test(text) ? null : { value, unit, text };
  }
  return null;
}

/** The number a reference stands for when it is written exactly: √2, 2/3, π/2, ln2. */
export function exactReference(ref: string): number | null {
  const r = exactNumber(ref);
  return r && !r.unit ? r.value : null;
}

/** «+∞», «−∞»: a limit. Undefined when the reference is not one of them, null when the answer cannot be read. */
export function sameInfinity(said: string, ref: string): boolean | null | undefined {
  const want = readNumber(ref);
  if (want !== Infinity && want !== -Infinity) return undefined;
  const got = readNumber(said.split('=').pop()!.trim().replace(/^(?:συν|plus)\s+/iu, '+').replace(/^(?:πλην|μείον|μειον|minus)\s+/iu, '-'));
  return got === null ? null : got === want;
}

/** «(3, −1)», «Α(3, −1)», «(x, y) = (3, −1)»: its numbers, in order. */
function tuple(src: string): number[] | null {
  const m = /^(?:\(\s*\p{L}\s*[,;]\s*\p{L}\s*(?:[,;]\s*\p{L}\s*)?\)\s*=\s*|\p{L}\s*=?\s*)?\(([^()]*(?:\([^()]*\)[^()]*)*)\)$/u.exec(src.trim().replace(/[.;]$/, ''));
  if (!m) return null;
  const parts = m[1].split(m[1].includes(';') ? ';' : /,\s/.test(m[1]) ? /,\s+/ : ',').map((p) => readNumber(p));
  return parts.length > 1 && parts.length < 4 && parts.every((p) => p !== null && Number.isFinite(p)) ? (parts as number[]) : null;
}
/** A point or a solution of a system, against another way of writing it. Null when either is something else. */
export function samePoint(said: string, ref: string): boolean | null {
  const named = (s: string) => { const v = values(s.replace(/(?<!\p{L})[χψ](?=\s*=)/gu, (c) => (c === 'χ' ? 'x' : 'y'))); return v && v.length > 1 && new Set(v.map((x) => x.name)).size === v.length && v.every((x) => x.name) ? v.sort((a, b) => a.name.localeCompare(b.name)).map((x) => x.value) : null; };
  const a = tuple(said), b = tuple(ref);
  if (!a && !b) return null;
  const got = a ?? named(said), want = b ?? named(ref);
  if (!got || !want) return null;
  return got.length === want.length && got.every((g, i) => Math.abs(g - want[i]) <= 6e-3 * Math.max(Math.abs(want[i]), 1e-6));
}

/** Letters that look or sound the same on a Greek and a Latin keyboard. */
const TWINS = ['xχ', 'vυνu', 'aα', 'kκ', 'tτ', 'pρ', 'bβ', 'eε', 'rρ', 'wω', 'yυψ', 'oο', 'nν', 'AΑ', 'BΒ', 'EΕ', 'ZΖ', 'HΗ', 'IΙ', 'KΚ', 'MΜ', 'NΝ', 'OΟ', 'PΡ', 'TΤ', 'YΥ', 'XΧ', 'xX', 'χX', 'cC', 'lℓ', 'φϕ', 'εϵ', 'θϑ', 'λl', 'βb', 'γg', 'Δδ'];
const NAME = /\\[a-z]+|(?:arcsin|arccos|arctan|τοξημ|τοξσυν|sqrt|frac|sin|cos|tan|cot|συν|ημ|εφ|σφ|abs|exp|ln|log|pi)|\p{L}/giu;
const letters = (s: string) => new Set([...s.matchAll(NAME)].map((m) => m[0]).filter((w) => [...w].length === 1));
/** What was typed, in the letters of the reference: a letter the reference has not, when it has one that looks or sounds the same. */
export function inLettersOf(said: string, ref: string): string {
  const have = letters(said), want = letters(ref), to = new Map<string, string>();
  for (const w of have) {
    if (want.has(w)) continue;
    const twin = [...want].filter((r) => !have.has(r) && ![...to.values()].includes(r) && TWINS.some((t) => t.includes(w) && t.includes(r)));
    if (twin.length === 1) to.set(w, twin[0]);
  }
  // «x² + k» for «x² + c»: a constant of integration has any name.
  const free = /\+\s*([cC])\s*$/.exec(ref)?.[1];
  const odd = [...have].filter((w) => !want.has(w) && !to.has(w));
  if (free && !have.has(free) && odd.length === 1 && new RegExp(`\\+\\s*${odd[0]}\\s*$`, 'u').test(said)) to.set(odd[0], free);
  return to.size ? said.replace(NAME, (w) => to.get(w) ?? w) : said;
}

/** «x2 + y2 = 25» for x² + y² = 25, when the reference has powers and no x₂. */
export function withPowers(said: string, ref: string): string {
  const r = ref.normalize('NFC');
  if (!/[²³⁴]|\^/.test(r) || /\p{L}_?\{?[2-9₂-₉]/u.test(r.replace(/\\[a-z]+/g, ' '))) return said;
  return said.replace(/(?<![\p{L}\\])(\p{L}|(?:ημ|συν|εφ|σφ|sin|cos)(?=[2-4]\p{L}))([2-9])(?!\d)/gu, '$1^$2');
}
/** «ημ 2π(5t − x)»: the sine of the whole product, brackets and all. */
export const wholeAngle = (s: string): string => s.replace(/((?:\\?eta\s*\\?mu|\\?sigma\s*\\?upsilon\s*\\?nu|ημ|συν|\\?sin|\\?cos)\s*)(\d*\s*(?:π|\\pi)\s*)(\([^()]*\))/gu, '$1($2$3)');

/** «x = 2κπ ± π/3»: every value for a whole κ. */
function turns(src: string): Array<(k: number) => number> | null {
  const s = src.replace(/[,\s]*(?:\b|(?<!\p{L}))[kκνn]\s*(?:∈|ακ[έε]ρ).*$/iu, '').replace(/[,\s]*ακ[έε]ρ.*$/iu, '');
  const out: Array<(k: number) => number> = [];
  for (const part of s.split(/\s+(?:ή|η|or|και)\s+|;|,\s+/iu)) {
    const m = /^\s*(?:\p{L}\s*=\s*)?(.+)$/u.exec(part);
    if (!m) return null;
    for (const t of m[1].includes('±') ? [m[1].replace('±', '+'), m[1].replace('±', '-')] : [m[1]]) {
      try { const n = parseMath(t), vs = [...variablesIn(n)]; if (vs.length !== 1 || !/^[kκνnλ]$/.test(vs[0])) return null; out.push((k) => numberOf(n, k)); } catch { return null; }
    }
  }
  return out.length ? out : null;
}
export function sameTurns(said: string, ref: string): { asked: boolean; same: boolean | null } {
  const want = turns(ref);
  if (!want) return { asked: false, same: null };
  const got = turns(said);
  if (!got) return { asked: true, same: null };
  const all = (fs: Array<(k: number) => number>) => fs.flatMap((f) => Array.from({ length: 81 }, (_, i) => f(i - 40))).filter((v) => Math.abs(v) < 20);
  const a = all(got), b = all(want), has = (l: number[], v: number) => l.some((w) => Math.abs(w - v) < 1e-9);
  return { asked: true, same: a.every((v) => has(b, v)) && b.every((v) => has(a, v)) };
}

/** «ημx», «2ημx·συνx», «lnx», «e^x», «xe^x», «συν²x»: a formula with a function in it, and no word of the language. */
export function namesFunction(s: string): boolean {
  if (/[άέήίόύώϊϋΐΰ]/iu.test(s)) return false;
  const bare = s.replace(/\\[a-z]+/g, ' ').replace(/(?:arcsin|arccos|arctan|sin|cos|tan|cot|συν|ημ|εφ|σφ|ln|log)(?=\s*(?:[²³^_(|\d]|\p{L}(?!\p{L})|\p{L}(?=ημ|συν|εφ|σφ|sin|cos|e\^)))/gu, '¦');
  if (!/¦/.test(bare) && !/e\s*(?:\^|ˣ)/.test(bare) || /\p{L}{3,}/u.test(bare)) return false;
  try { parseMath(s); return true; } catch { return false; }
}

/** One typed value against one wanted: the same, or the same rounded to two decimals. */
const sameValue = (text: string, want: number) => sameNumber(text, want) === true;

interface Named { name: string; text: string; value: number }
/** «x = 2 ή x = 3», «x₁ = 2, x₂ = 3», «±2», «2 και 3», «x = 1 και y = 2». Null when it is not a list of values. */
function values(src: string): Named[] | null {
  const s = src.trim().replace(/[.;]$/, '').replace(/^\{(.*)\}$/, '$1');
  if (/[<>≤≥≠∈∪[\]]/.test(s)) return null;
  const parts = s.split(/\s*;\s*|\s*,\s+|\s+(?=\p{L}[₀-₉_\d]*\s*=)|,(?=\s*\p{L}[₀-₉_\d]*\s*=)|,(?=[-−]\d)|\s+(?:ή|η|και|or|and)\s+|\\(?:lor|land|vee)\b/iu).map((p) => p.trim().replace(/^(?:ή|η|και|or|and)\s+/iu, '')).filter(Boolean);
  const out: Named[] = [];
  let name = '';
  for (const p of parts) {
    const m = /^(?:(\p{L})[₀-₉_\d]*\s*=\s*)?(±|\+-|\+\/-)?\s*(.+)$/u.exec(p);
    if (!m) return null;
    name = m[1] ?? name;
    const value = readNumber(m[3]);
    if (value === null || !Number.isFinite(value)) return null;
    out.push({ name, text: m[3], value });
    if (m[2]) out.push({ name, text: `-(${m[3]})`, value: -value });
  }
  return out;
}
/** Several values against several. Null: there is nothing like it in the reference, or nobody can tell from the answer. */
export function sameValues(said: string, ref: string): boolean | null {
  const want = values(ref);
  if (!want || want.length < 2) return null;
  const got = values(said);
  if (!got) return null;
  const fits = (g: Named, w: Named) => sameValue(g.text, w.value) || Math.abs(g.value - w.value) <= 1e-9 * Math.max(1, Math.abs(w.value));
  // «x = 1 και y = 2»: each value belongs to its letter.
  if (new Set(want.map((w) => w.name)).size > 1) {
    const inOrder = got.length === want.length && got.every((g, i) => fits(g, want[i]));
    if (!got.some((g) => g.name)) return inOrder ? true : null;
    return want.every((w) => got.some((g) => g.name === w.name && fits(g, w))) && got.every((g) => want.some((w) => g.name === w.name && fits(g, w)));
  }
  return want.every((w) => got.some((g) => fits(g, w))) && got.every((g) => want.some((w) => fits(g, w)));
}

/** «x > 2», «(2, +∞)», «−1 < x < 3», «x ∈ (−∞, 1] ∪ [3, +∞)». `asked`: the reference is a set of this kind. */
export function sameRange(said: string, ref: string): { asked: boolean; same: boolean | null } {
  const looks = /[<>≤≥≠∪∞]|∈|[Rℝ]\s*[-*]|^\s*[([].*[,;].*[)\]]\s*$/u.test(ref);
  const want = looks ? readSet(ref) : null;
  if (!want) return { asked: false, same: null };
  return { asked: true, same: sameSet(said, want, false) };
}

const FILLER = new Set(['ο', 'η', 'το', 'οι', 'τα', 'του', 'τησ', 'των', 'τον', 'την', 'τη', 'στο', 'στη', 'στην', 'στον', 'στα', 'ειναι', 'και', 'απο', 'με', 'σε', 'για', 'ενα', 'μια', 'ενασ', 'the', 'a', 'an', 'of', 'is', 'and', 'in', 'to']);
/** Words that only say what kind of thing it is: «φαινόμενο Doppler», «Συνθήκη των Σεβρών». */
const KIND = /^(?:φαινομεν|συνθηκ|κινησ|δεσμ|νομ|θεωρημ|αρχη|μαχη|πολεμ|συναρτησ|μεθοδ|κανον|law|effect|treaty|theorem|principle)/;
/** «Αιμοσφερίνη»: a spelling mistake that sounds the same is still the answer. */
const sound = (w: string) => w.replace(/αι/g, 'ε').replace(/ει|οι|υι|η|(?<![αε])υ/g, 'ι').replace(/ω/g, 'ο').replace(/([β-ψ])\1/g, '$1');
/**
 * A short answer in words against a short reference. «full»: each of its words is there, in this or another ending;
 * «ask»: some of them, or others beside them; «none»: none that matters. Null: the reference is a sentence.
 */
export function shortWords(said: string, ref: string): 'full' | 'ask' | 'none' | null {
  const split = (s: string) => (s.normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase().replace(/ς/g, 'σ').match(/[\p{L}\d]+\.?/gu) ?? []).filter((w) => !FILLER.has(w.replace('.', '')));
  const want = split(ref).map((w) => w.replace('.', '')), got = split(said);
  if (!want.some((w) => /\p{L}{2}/u.test(w)) || want.length > 3 || ref.length > 60 || got.length > 12 || /[=<>^\\√∫]/.test(ref)) return null;
  const like = (g: string, w: string): boolean => {
    const word = g.replace('.', '');
    if (word === w || word.length > 4 && sound(word) === sound(w)) return true;
    if (g.endsWith('.') && word.length > 1 && w.startsWith(word)) return true;
    // Greek endings change with the sentence; in Latin the ending is the answer.
    if (!/^[α-ω]{5,}$/.test(w) || !/^[α-ω]+$/.test(word)) return false;
    let n = 0;
    while (n < Math.min(w.length, word.length) && w[n] === word[n]) n++;
    return n >= 4 && w.length - n <= 3 && word.length - n <= 3;
  };
  const found = want.filter((w) => got.some((g) => like(g, w))), names = want.filter((w) => !KIND.test(w));
  const must = names.length ? names : want, hit = must.filter((w) => found.includes(w));
  // «ντόπλερ» for Doppler: the same sound in other letters, or something else.
  // «συγκλίνοντας» for «συγκλίνων»: the same root, so a person looks.
  const kin = (g: string, w: string) => /^[α-ω]{6,}$/.test(w) && g.length > 5 && g.slice(0, 6) === w.slice(0, 6);
  if (!hit.length && want.length === 1 && got.some((g) => kin(g, want[0]))) return 'ask';
  if (!hit.length) return must.some((w) => /^[a-z]+$/.test(w)) && got.some((g) => /^[α-ω]{4,}$/.test(g) && !KIND.test(g)) ? 'ask' : 'none';
  if (hit.length < must.length) return 'ask';
  const extra = got.filter((g) => g.length > 3 && !KIND.test(g) && !want.some((w) => like(g, w)));
  return want.length > 1 && extra.length || /(?:^|\s)(?:δεν|οχι|not?)\s/iu.test(` ${said.normalize('NFD').replace(/\p{M}+/gu, '')} `) ? 'ask' : 'full';
}

/** Short names and words: «DNA», «ναι», «Fe». The same letters, spaces and a full stop aside. */
export function sameWords(said: string, ref: string): boolean {
  const bare = (s: string) => s.normalize('NFKC').replace(/[\s.;!]+$/u, '').replace(/^([^()]*)\)$/, '$1').replace(/\s+/g, ' ').trim();
  const low = (s: string) => bare(s).normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase();
  if (!bare(ref)) return false;
  if (bare(said) === bare(ref)) return true;
  if (/^\p{Lu}{3,}$/u.test(bare(ref)) && low(said) === low(ref)) return true;
  // Capitals matter in Co and CO, not in «Ναι» and «ναι».
  return /\p{Ll}{2}|\p{Script=Greek}/u.test(ref) && low(said) === low(ref);
}
