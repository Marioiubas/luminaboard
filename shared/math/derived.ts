import { parseMath, variablesIn, type Node } from './equivalence';
import { near } from './facts';
import { fill } from './numbers';
import { B, D, N, ev } from './params';
import type { StepCheck, StepLine } from './steps';
import { attempt } from './truth';

/**
 * A function and its derivative typed with no exercise above them: f(x) = x² − αx + 1 and under it f'(x) = 2x − α.
 * The function says which letter is the variable, so every other letter is a fixed number, and each line is held against
 * the derivative worked out here. Only lines nobody else judged are touched, and a mismatch is «wrong» only when nothing
 * on the page (a value given to a letter, a condition, a word this file does not know) could explain it.
 */
type Lang = 'el' | 'en';
type Env = Record<string, number>;
type Verdict = 'ok' | 'wrong' | 'follows' | 'given' | null;
type Said = [string, string];

const MATHS = 'ημ|συν|εφ|σφ|ln|log|sin|cos|tan|cot|exp|sqrt|abs|pi|frac|cdot|left|right';
/** Words that only join: with any other word on the line a mismatch is not called a mistake. */
const JOINS = /^(?:άρα|οπότε|τότε|επομένως|συνεπώς|δηλαδή|έτσι|και|είναι|έχουμε|έχω|παίρνω|παίρνουμε|παραγωγίσιμη|παραγωγίζω|παραγωγίζουμε|παραγωγίζοντας|παράγωγος|παράγωγο|πρώτη|δεύτερη|τρίτη|με|για|κάθε|στο|στον|στην|της|του|την|τη|τον|το|τα|ως|προς|πεδίο|ορισμού|συνάρτηση|συνάρτησης|βρίσκω|βρίσκουμε|προκύπτει|λύση|ρίζα|ρίζες|ελάχιστο|μέγιστο|ελάχιστη|μέγιστη|ακρότατο|τοπικό|ολικό|τιμή|ύψος|μοναδική|μόνη|ή|η|minimum|maximum|value|so|then|hence|thus|and|the|is|we|get|have|for|all|every|derivative|first|second|with|or|in|of|function|differentiate|differentiating)$/u;
/** The words after which a line says what is chosen or asked, not what follows. */
const CHOSEN = /^(?:για|αν|εάν|όταν|έστω|με|θέτω|θέτουμε|δίνεται|όπου|if|when|let|for|with|where|given)$/u;
const LOST = /^(?:Χάθηκε λύση|A solution was lost)/;
const ASKS = /(?<!\p{L})(?:να|δείξ\p{L}*|αποδείξ\p{L}*|βρείτε|βρες|υπολογίστε|μελετήστε|θεώρημα|θ\.|θεωρ\p{L}*|bolzano|rolle|fermat|θμτ|υπάρχει|show|prove|find|solve|theorem|exists)(?!\p{L})/iu;
/** «στο [−1, 1]» and «x ∈ (0, +∞)» as inequalities. */
const span = (v: string, a: string, x: string, y: string, b: string) => [/∞/.test(x) ? '' : `${x.trim()} ${a === '[' ? '≤' : '<'} `, v, /∞/.test(y) ? '' : ` ${b === ']' ? '≤' : '<'} ${y.trim()}`].join('');
const word = (w: string) => w.length > 1 && !new RegExp(`^(?:${MATHS})$`).test(w) && (/[άέήίόύώΐΰ]/u.test(w) || /^(?:και|για|με|στο|στον|στην|στη|της|του|την|τη|τον|το|τα|των|τις|τους|ως|προς|αν|να|δεν|που|από|η|ο|οι|σε|so|then|hence|thus|and|the|is|we|get|have|for|all|every|derivative|first|second|with|or|in|of|function|differentiate|differentiating|if|when|let|where|given|must|want|need|find)$/u.test(w));

type Rel = '=' | '<' | '>' | '≤' | '≥' | '≠';
interface Call { name: string; k: number; arg: string }
interface Side { text: string; call: Call | null; node: Node | null }
interface Seg { join: 'line' | 'iff' | 'or' | 'word' | 'comma'; words: string[]; sides: Side[]; rels: Rel[]; text: string }
/** What is true of a function: its formulas so far, and what the solution gave for each derivative. */
interface Fn { v: string; defs: Array<{ n: Node; conds: Seg[] }>; given: Map<number, Array<{ n: Node; bad: boolean }>> }

export const clean = (t: string) => t
  .replace(/[΄´ʹ’′‘`]/gu, "'").replace(/″|"/g, "''").replace(/‴/g, "'''").replace(/[−–]/g, '-').replace(/\$/g, '')
  .replace(/\\(?:left|right)/g, '').replace(/\\cdot|\\times|⋅/g, '·').replace(/\\?ℝ|\\mathbb\{?R\}?/g, 'R')
  .replace(/\\(?:Left)?rightarrow|\\(?:iff|Leftrightarrow)|⟺|<=>|<->|↔/g, '⇔').replace(/\\Rightarrow|=>|⟹|→|->|∴/g, '⇒')
  .replace(/<=|\\leq?(?![a-z])/g, '≤').replace(/>=|\\geq?(?![a-z])/g, '≥').replace(/\\neq?(?![a-z])|!=/g, '≠').replace(/\\in(?![a-z])/g, '∈')
  .replace(/^\s*\p{L}_\{?(?:max|min)\}?\s*=\s*(?=\p{L}\s*\()/u, '').replace(/∛\s*\(([^()]*)\)/g, '($1)^(1/3)')
  // «για x < α f'(x) < 0»: two claims.
  .replace(/([<>≤≥]\s*[^\s=<>≤≥,;⇔⇒]+)\s+(?=\p{L}'+\s*\([^()]*\)\s*[<>≤≥=])/gu, '$1 , ')
  .replace(/[₀-₉]/g, (q) => q.normalize('NFKC')).replace(/\\?infty|άπειρο/g, '∞').replace(/([\p{L}])_\{?(\d)\}?/gu, '$1$2')
  .replace(/\\?d?frac\{d([a-zA-Z])\}\{d([a-zα-ω])\}|(?<!\p{L})d([a-zA-Z])\s*\/\s*d([a-zα-ω])(?!\p{L})/gu, (_z, a, b, c, d) => `${a ?? c}'(${b ?? d})`)
  // \sigma\upsilon\nu, \upsilon(t), \frac{5π}{3}.
  .replace(/\\eta\s*\\mu(?![a-z])/g, 'ημ').replace(/\\sigma\s*\\upsilon\s*\\nu(?![a-z])/g, 'συν').replace(/\\(?:var)?epsilon\s*\\(?:var)?phi(?![a-z])/g, 'εφ').replace(/\\sigma\s*\\(?:var)?phi(?![a-z])/g, 'σφ').replace(/\\[,;!:]/g, ' ')
  .replace(/\\(alpha|beta|gamma|upsilon|omega|theta|vartheta|phi|varphi|rho|lambda|mu|pi)(?![a-z])/g, (_z, w) => (({ alpha: 'α', beta: 'β', gamma: 'γ', upsilon: 'υ', omega: 'ω', theta: 'θ', vartheta: 'θ', phi: 'φ', varphi: 'φ', rho: 'ρ', lambda: 'λ', mu: 'μ', pi: 'π' }) as Record<string, string>)[w])
  .replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '(($1)/($2))')
  .replace(/^\s*(?:[α-ωa-z]|\d{1,2})\)\s+(?=\S)/u, '').replace(/\(([^()=]*[<>≤≥≠][^()=]*)\)/g, ', $1 ,')
  .replace(/(?<=(?:με|για|όπου|αν|with|for|,)\s+)(\p{L}\d?)\s*,\s*(\p{L}\d?)\s*([<>≤≥≠])\s*(-?\d+)/gu, '$1 $3 $4, $2 $3 $4')
  .replace(/\^\s*\{?\s*\\prime\s*\}?|\^\s*\{\s*('+)\s*\}/g, (_z, p) => p ?? "'").replace(/\^\s*('+)/g, '$1')
  // f²(x), f^3(x): the power of f(x).
  .replace(/(?<![\p{L}\\](?<!(?<!\p{L})x))([fghFGHφ])\s*(?:\^\s*\{?\s*([2-9])\s*\}?|([²³⁴]))\s*\(\s*([a-zα-ω])\s*\)/gu, (_z, f, k, s, v) => `(${f}(${v}))^${k ?? s.normalize('NFKC')}`);
/** d/dx (x² + 3x), d/dx[x³]: the derivative of what is in the brackets. */
const OPERATOR = /\\?d?frac\s*\{\s*d\s*\}\s*\{\s*d([a-zα-ω])\s*\}|(?<![\p{L}\d])\(?\s*d\s*\/\s*d([a-zα-ω])(?!\p{L})\s*\)?|\(\(d\)\/\(d([a-zα-ω])\)\)/gu;
export const operated = (t: string): string => {
  for (let guard = 0; guard < 4; guard++) {
    const m = [...t.matchAll(OPERATOR)].pop();
    if (!m) break;
    const from = m.index + m[0].length, rest = t.slice(from), v = m[1] ?? m[2] ?? m[3], open_ = /^\s*[([]/.exec(rest);
    if (open_) {
      const a = from + open_[0].length - 1, b = closes(t, a);
      // d/dx (x + 1)²: the power is meant too, and anything longer is left alone.
      const power = b < 0 ? null : /^\s*(?:\^\s*\{?\s*\d+\s*\}?|[²³⁴⁵⁶⁷⁸⁹])\s*(?=$|=)/.exec(t.slice(b + 1));
      if (power) { t = `${t.slice(0, m.index)}((${t.slice(a + 1, b)})${power[0].trim()})'${t.slice(b + 1 + power[0].length)}`; continue; }
      if (b < 0 || !/^\s*(?:$|[=+\-;,.<>≤≥⇔⇒])/.test(t.slice(b + 1))) break;
      t = `${t.slice(0, m.index)}(${t.slice(a + 1, b)})'${t.slice(b + 1)}`;
    } else {
      const one = /^\s*(?:(\p{L})\s*\(\s*(\p{L})\s*\)|([^=+\-<>≤≥⇔⇒,;]+?))\s*(?=$|=)/u.exec(rest);
      if (!one || one[1] && one[2] !== v) break;
      t = `${t.slice(0, m.index)}${one[1] ? `${one[1]}'(${v})` : `(${one[3].trim()})'`}${t.slice(from + one[0].length)}`;
    }
  }
  return t;
};

const closes = (s: string, i: number): number => { let d = 0; for (; i < s.length; i++) { if ('([{'.includes(s[i])) d++; if (')]}'.includes(s[i]) && --d === 0) return i; } return -1; };
const CALL = /^\s*(\p{L}\d?)\s*('*)\s*\(\s*([^()]*(?:\([^()]*\))?[^()]*)\s*\)\s*$/u;

export function derived(c: StepCheck, text: string, lang: Lang, slips: Slips): StepCheck {
  // A function nobody gave, as in g(x) = x²·f(x): what holds for two very different ones is taken to hold.
  c = relation(c, text, lang);
  const one = check(c, text, lang, slips, 0);
  if (!one.free) return one.c;
  const two = check(c, text, lang, slips, 1);
  return one.seen.join() === two.seen.join() && one.c.first === two.c.first && one.c.lines.every((l, i) => l.status === two.c.lines[i]?.status) ? one.c : c;
}
/** f'(x) = 2f(x), and under it f(x) = ce^(2x): the formula has to satisfy the relation the page starts with. */
function relation(c: StepCheck, text: string, lang: Lang): StepCheck {
  const rows = text.split('\n').slice(0, 40).map((t) => clean(t.slice(0, 300)).trim()), head = rows[0] ?? '';
  const f = /(?<!\p{L}(?<!(?<!\p{L})x))([fghy])\s*'\s*\(\s*x\s*\)/u.exec(head)?.[1];
  if (c.first !== null || !f || rows.length < 2 || rows.some((t) => ASKS.test(t) || /[;?]\s*$|[∫{}]|lim/.test(t)) || head.split('=').length !== 2 || /[<>≤≥≠⇔⇒,]/.test(head)) return c;
  const put = (t: string) => [["\\s*'", 'Ξ'], ['', 'Ψ']].reduce((q, [k, z]) => q.replace(new RegExp(`(?<!\\p{L})(x\\s*)?${f}${k}\\s*\\(\\s*x\\s*\\)`, 'gu'), (_z, x) => `${x ? 'x·' : ''}(${z})`), t), said = put(head);
  if (!/Ψ/.test(said) || /\p{L}\s*'|'/u.test(said) || /(?<!\p{L})[fghy]\s*\(/u.test(said)) return c;
  const [l, r] = said.split('=').map((t) => attempt(() => parseMath(t)));
  if (!l || !r) return c;
  const own = new RegExp(`^(?:(?:άρα|οπότε|επομένως|so|hence|⇒|⇔)\\s*)?${f}\\s*\\(\\s*x\\s*\\)\\s*=\\s*([^=<>≤≥≠⇔⇒,;]+)$`, 'iu'), verdicts = new Map<number, 'ok' | 'wrong'>();
  // A letter that takes a value, or a place where the relation holds, can explain a mismatch.
  const open_ = rows.some((t) => /(?<![\p{L}\d)])[a-zα-ω]\d?\s*[=<>≤≥≠∈]/u.test(t.replace(/^y\s*=/, '')));
  for (let i = 1; i < rows.length; i++) {
    const m = own.exec(rows[i]), g = m && !/'/.test(m[1]) && !new RegExp(`(?<!\\p{L})${f}\\s*\\(`, 'u').test(m[1]) ? attempt(() => parseMath(m[1])) : null, d = g && attempt(() => D(g));
    if (!g || !d) continue;
    const by = new Map([['Ξ', d], ['Ψ', g]]), a = fill(l, by), b = fill(r, by), names = [...new Set([...variablesIn(a), ...variablesIn(b)])].filter((v) => v !== 'x');
    let n = 0, same = 0;
    for (let e = 0; e < 6; e++) for (const x of [0.31, 0.77, 1.43, 2.19, -0.41, -1.13]) {
      const p: Env = { x, ...Object.fromEntries(names.map((v, j) => [v, (0.7 + ((e * 5 + j * 3) % 7) / 4) * (e % 2 && j % 2 === (e >> 1) % 2 ? -1 : 1)])) }, [u, w] = [ev(a, p), ev(b, p)];
      if (!Number.isFinite(u) || !Number.isFinite(w)) continue;
      n++; if (near(u, w, 1e-6) || Math.abs(u - w) < 1e-9) same++;
    }
    if (n > 8 && same === n) verdicts.set(i + 1, 'ok'); else if (n > 8 && !same && !open_) { verdicts.set(i + 1, 'wrong'); break; }
  }
  if (!verdicts.size) return c;
  const bad = [...verdicts].find(([, v]) => v === 'wrong')?.[0] ?? null;
  const say = lang === 'el' ? 'Αυτή η συνάρτηση δεν ικανοποιεί τη σχέση που δόθηκε: παραγωγίστε την και βάλτε την στη σχέση.' : 'This function does not satisfy the given relation: differentiate it and put it into the relation.';
  const lines = c.lines.map((q): StepLine => { const v = verdicts.get(q.line); return !v || !/^(?:start|note|unsure|ok)$/.test(q.status) ? q : v === 'ok' ? { line: q.line, text: q.text, status: 'ok' } : { line: q.line, text: q.text, status: 'wrong', say }; });
  return bad !== null && lines.some((q) => q.line === bad && q.status === 'wrong') ? { ...c, lines: lines.map((q) => (q.line > bad && q.status === 'ok' ? { line: q.line, text: q.text, status: 'follows' } : q)), first: bad, end: 'wrong' } : { ...c, lines };
}
type Slips = (f: Node) => Array<{ n: Node; el: string; en: string }>;
const SAMPLES = [(v: string, k: number) => `exp(0.31*${v}) + ${1.3 + k * 0.7}`, (v: string, k: number) => `${2.7 + k * 0.6} + cos(0.8*${v} + ${0.5 + k * 0.4})`];
function check(c: StepCheck, text: string, lang: Lang, slips: Slips, sample: 0 | 1): { c: StepCheck; free: boolean; seen: string[] } {
  /** Values that a mismatch rests on: they may not depend on which sample was taken. */
  const seen: string[] = [];
  const typed = text.split('\n').slice(0, 40), by_ = new Set([...text.matchAll(OPERATOR)].map((m) => m[1] ?? m[2] ?? m[3])), rows = typed.map((t) => { const q = clean(t.slice(0, 300)); return by_.size === 1 ? operated(q) : q; });
  // «Παραγωγίζω: 2αx + 1» with one function on the page is f'(x) = 2αx + 1.
  const only = [...new Set([...rows.join('\n').matchAll(/(?<!\p{L})([a-zA-Zφ])\s*'*\s*\(\s*([a-zα-ω])\s*\)\s*=/gu)].map((m) => `${m[1]}'(${m[2]})`))], renamed = new Set<number>();
  if (only.length === 1) rows.forEach((t, i) => {
    const m = i ? /^\s*(?:η\s+)?(?:παραγωγίζ\p{L}*|παράγωγος|παράγωγο|derivative)\s*(?::|είναι|is)?\s*([^=<>≤≥≠⇔⇒:]*[\p{L}\d)²³])[\s.]*$/iu.exec(t) : null;
    if (m && /^[^\p{L}]*(?:\p{L}{1,3}(?!\p{L})[^\p{L}]*|(?:ημ|συν|εφ|σφ|ln|sqrt)\p{L}?[^\p{L}]*)*$/u.test(m[1]) && attempt(() => parseMath(m[1]))) { rows[i] = `${only[0]} = ${m[1]}`; renamed.add(i + 1); }
  });
  // f(x) = { x², αν x ≤ 1 ; 3x − 2, αν x > 1 }: two formulas, each with where it holds.
  rows.forEach((t, i) => {
    const m = /^(.*?)(\p{L}\s*\(\s*[a-z]\s*\))\s*=\s*\{([^{}]*)\}(.*)$/u.exec(t), of = m && m[3].split(/;|\s·\s/).map((q) => /^(.*?)\s*,?\s*(?:αν|για|if|for|,)\s*([^,]*[<>≤≥≠=][^,]*)$/u.exec(q));
    if (m && of && of.length > 1 && of.every(Boolean)) rows[i] = `${m[1]}${of.map((q) => `${m[2]} = ${q![1]} αν ${q![2]}`).join(' και ')}${m[4]}`;
  });
  // x(t), and under it υ(t) and α(t): the velocity and the acceleration.
  const path = /(?:^|\n)[^\n=]*?(?<!\p{L})([xsy])\s*\(\s*t\s*\)\s*=/u.exec(rows.join('\n'));
  if (path) {
    const from = rows.findIndex((t) => new RegExp(`(?<!\\p{L})${path[1]}\\s*\\(\\s*t\\s*\\)\\s*=`, 'u').test(t));
    if (rows.some((t, i) => i > from && /(?<!\p{L})[υvu]\s*\(\s*t\s*\)\s*=/u.test(t)) && !rows.slice(0, from).some((t) => /[υvuαa]\s*\(/u.test(t)))
      rows.forEach((t, i) => {
        if (i <= from) return;
        rows[i] = t.replace(/(?<!\p{L})[υvu]\s*'(?=\s*\(\s*t\s*\))/gu, `${path[1]}''`).replace(/(?<!\p{L})([υvuαa])(?=\s*\(\s*[^()]+\)\s*[=<>≤≥])/gu, (_z, f) => `${path[1]}${/[αa]/.test(f) ? "''" : "'"}`);
        // υ(t) = x'(t) = …: one name for the same thing.
        for (let k = 0; k < 2; k++) rows[i] = rows[i].replace(/(\p{L}'+)\s*\(\s*t\s*\)\s*=\s*\1\s*\(\s*t\s*\)\s*=/gu, '$1(t) =');
      });
  }
  const whole = rows.join('\n');
  // An equation of x and y(x) whose terms nobody follows is not finished work.
  if (!/'/.test(whole) && /(?<!\p{L})y\s*=\s*y\s*\(\s*x\s*\)/u.test(whole)) return { c: c.first === null ? { ...c, end: 'unknown' } : c, free: false, seen };
  if (!/'/.test(whole) || /∫|\\int|lim|\{[^}]*,\s*x|\\begin|\bmod\b/.test(whole)) return { c, free: false, seen };
  /** An exercise in words above the lines: the others read it, and here only the formulas of derivatives are judged. */
  const asked = rows.some((t) => /[;?]\s*$/.test(t) || ASKS.test(t));
  const L = (a: string, b: string) => (lang === 'el' ? a : b);
  const fns = new Map<string, Fn>();
  /** A letter that itself changes: x(t), x', α'. */
  const moving = new Set([...whole.matchAll(/(?<!\p{L})([a-zα-ω])\s*(?:'|\(\s*t\s*\)\s*=)/gu)].map((m) => m[1]).filter((v) => /[a-zα-ω]/u.test(v)));
  const declared = new Set([...whole.matchAll(/(?<!\p{L})(\p{L}\d?)\s*'*\s*\(\s*(?:[a-zα-ω]\d?)\s*\)\s*=/gu)].map((m) => m[1]));
  let main = [...whole.matchAll(/(?<!\p{L})\p{L}\d?\s*'*\s*\(\s*([a-zα-ω])\s*\)\s*=/gu)][0]?.[1] ?? (/(?<!\p{L})x|x(?!\p{L})/u.test(whole) ? 'x' : /(?<!\p{L})t|t(?!\p{L})/u.test(whole) ? 't' : null);
  // (3)' = 0, (e³)' = 0: a number, with no variable at all.
  if (!main && /^\s*\((?:[\d\s.,+\-*·/^√()²³⁴]|sqrt|π|ln|e)+\)\s*'\s*=/m.test(rows.join('\n'))) main = 'x';
  if (by_.size && (by_.size > 1 || !by_.has(main ?? ''))) return { c, free: false, seen };
  if (!main) return { c, free: false, seen };
  rows.forEach((t, i) => {
    rows[i] = t.replace(new RegExp(`(?<!\\p{L})${main}\\s*∈\\s*([[(])([^,;()[\\]]+)[,;]([^,;()[\\]]+)([\\])])`, 'gu'), (_z, a, x, y, b) => (/∞/.test(x) && /∞/.test(y) ? `${main}∈R` : span(main!, a, x, y, b)))
      // (f + g)'(x), (f·g)'(x), (3f)'(x).
      .replace(/\(\s*(\p{L}|\d+)\s*([-+·*/]?)\s*(\p{L})\s*\)\s*('+)\s*\(\s*([a-zα-ω])\s*\)/gu, (z, f, op, g, k, v) => (v === main && declared.has(g) && (declared.has(f) || /\d/.test(f)) ? `(${/\d/.test(f) ? f : `${f}(${v})`}${op || '·'}${g}(${v}))${k}` : z))
      // x²(t), r³(t): the square of x(t).
      .replace(/([a-zα-ω])\s*([²³])\s*\(\s*([a-z])\s*\)/gu, (z, f, k, v) => (v === main && f !== main && main !== 'x' ? `(${f}(${v}))${k}` : z));
  });

  // «f'(x) > 0 στο (0, π)».
  rows.forEach((t, i) => { if (!/αύξουσα|φθίνουσα|κυρτή|κοίλη|increasing|decreasing/.test(t)) rows[i] = t.replace(/([<>≤≥]\s*0)\s+(?:στο|on)\s*([[(])([^,;()[\]]+)[,;]([^,;()[\]]+)([\])])/gu, (_z, a, b, x, y, d) => `${a} για ${span(main!, b, x, y, d)}`); });
  // y'' − 3y' + 2y with y = e^(κx) above.
  if (/(?:^|\n)\s*y\s*=/.test(rows.join('\n')) && !/ε\s*:|εφαπτ/u.test(whole)) rows.forEach((t, i) => { if (/y\s*'/.test(t) && /y\s*'*\s*[-+·*]|[-+·*\d]\s*y/.test(t)) rows[i] = t.replace(/(?<!\p{L})y\s*('*)(?!\p{L}|\s*[('])/gu, (_z, k) => `y${k}(${main})`); });

  /** Functions without a formula on the page: f in g(x) = x·f(x), r in V(t) = πr²(t). */
  const free = new Set<string>();
  for (const m of rows.join('\n').matchAll(/(\p{L}\d?)\s*('*)\s*\(\s*([^()]*)\)/gu)) {
    const [, f, k, arg] = m, before = rows.join('\n').slice(Math.max(0, m.index - 4), m.index);
    if (declared.has(f) || f === main || f === 'y' && /(?:^|\n)\s*y\s*=/.test(whole) || /['\\]$/.test(before) || new RegExp(`(?:${MATHS})$`).test(before + f) || /[²³^]/.test(f)) continue;
    if (k || /^[fghFGφ]$/.test(f) || arg.trim() === main && main !== 'x') free.add(f);
  }
  /** f(1) = 2 and f'(1) = 3, given: the samples take these values. */
  const pinned = new Map<string, { at: string; by: string[]; rows: Set<number> }>();
  for (const f of free) for (let i = 0; i < rows.length; i++) {
    if (/(?<!\p{L})(?:άρα|οπότε|τότε|επομένως|συνεπώς|δηλαδή|so|then|hence)(?!\p{L})/u.test(rows[i]) || i && [...rows.slice(0, i).join('\n').matchAll(/(\p{L})\s*'*\s*\(\s*-?\d+\s*\)\s*=/gu)].some((m) => !free.has(m[1]))) break;
    for (const m of rows[i].matchAll(new RegExp(`(?<!\\p{L})${f}\\s*('?)\\s*\\(\\s*(-?\\d+)\\s*\\)\\s*=\\s*(-?\\d+(?:[.,/]\\d+)?)\\s*(?=$|,|;|και|and|\\.\\s*$)`, 'gu'))) {
      const q = pinned.get(f) ?? { at: m[2], by: [], rows: new Set<number>() };
      if (q.at !== m[2] || q.by[m[1].length] !== undefined) continue;
      q.by[m[1].length] = m[3].replace(',', '.'); q.rows.add(i); pinned.set(f, q);
    }
  }
  const shape_ = (f: string, k: number) => { const q = pinned.get(f), s = SAMPLES[sample](main!, k), d = q && `(${main} - (${q.at}))`; return !q ? s : `(${q.by[0] ?? `${1.9 + k * 0.3 + sample}`}) + (${q.by[1] ?? `${0.7 + sample}`})*${d} + ${d}^2*(${s})`; };
  [...free].forEach((f, k) => { const n = attempt(() => parseMath(shape_(f, k))); if (n) fns.set(f, { v: main!, defs: [{ n, conds: [] }], given: new Map() }); });
  const unknown = (t: string) => [...free].some((f) => new RegExp(`${f}\\s*'*\\s*\\(`, 'u').test(t));

  const chosenBy = (s: Seg) => s.words.some((w) => CHOSEN.test(w));
  const born = new Map<Node, number>(), unknownIn = new Set<Node>();
  /** One side as a formula; (x²)' inside it is worked out first. A name of a function inside it is left to others. */
  const node = (s: string): Node | null => {
    const parts = new Map<string, Node>(), spare = ['Ξ', 'Ψ', 'Υ', 'Ζ', 'Θ', 'Π'];
    for (let guard = 0; guard < 4; guard++) {
      const m = /\)\s*('+)/.exec(s);
      if (!m) break;
      let i = m.index, d = 0;
      for (; i >= 0; i--) { if (s[i] === ')') d++; if (s[i] === '(' && --d === 0) break; }
      if (i < 0 || /(?:\p{L}\s*)$/u.test(s.slice(0, i)) && new RegExp(`(?:${MATHS})\\s*$`).test(s.slice(0, i))) return null;
      let n = node(s.slice(i + 1, m.index));
      if (!n || !spare.length || new RegExp(`[${[...parts.keys()].join('') || '#'}]`).test(s.slice(i, m.index))) return null;
      for (let k = 0; k < m[1].length; k++) n = attempt(() => D(turn(n!)));
      if (!n) return null;
      const z = spare.shift()!;
      parts.set(z, back(n));
      s = `${s.slice(0, i)}(${z})${s.slice(m.index + m[0].length)}`;
    }
    // −f(x), f(x)·f'(x): functions of this page, by their formulas.
    for (let guard = 0; guard < 6; guard++) {
      const m = [...s.matchAll(/(\p{L}\d?)\s*('*)\s*\(/gu)].find((q) => fns.has(q[1]) && q[1] !== main && !new RegExp(`(?:${MATHS})$`).test(s.slice(0, q.index) + q[1])), end = m ? closes(s, s.indexOf('(', m.index)) : -1;
      if (!m || end < 0 || !spare.length) break;
      const def = fns.get(m[1])!.defs, spot = node(s.slice(s.indexOf('(', m.index) + 1, end)), n = def.length === 1 && spot && derive(def[0].n, m[2].length), z = spare.shift()!;
      if (!n) return null;
      parts.set(z, fill(n, new Map([[main!, spot!]])));
      s = `${s.slice(0, m.index)}(${z})${s.slice(end + 1)}`;
    }
    if (/'/.test(s) || [...s.matchAll(/(?<!\p{L})(\p{L}\d?)\s*\(/gu)].some((m) => declared.has(m[1]) && !(m[1] === main))) return null;
    const n = attempt(() => parseMath(s.replace(/[.;,:\s]+$/, '')));
    return n && (parts.size ? fill(n, parts) : n);
  };
  const swap = (n: Node, a: string, b: string): Node => fill(n, new Map([[a, { k: 'var', name: b } as Node]]));
  /** `D` differentiates in x. */
  const turn = (n: Node) => (main === 'x' ? n : swap(swap(n, 'x', '_x'), main!, 'x')), back = (n: Node) => (main === 'x' ? n : swap(swap(n, 'x', main!), '_x', 'x'));
  const derive = (n: Node, k: number): Node | null => attempt(() => { let q = turn(n); for (let i = 0; i < k; i++) q = D(q); return back(q); });

  const done = (q: StepCheck) => ({ c: q, free: free.size > 0, seen });

  /* ---------- Reading ---------- */
  const side = (t: string, first: boolean): Side => {
    const y = /^\s*(y)\s*('*)\s*$/.exec(t);
    if (y && (y[2] || first && (!fns.size || fns.has('y') || /(?<!\p{L})y\s*'/u.test(whole)))) return { text: t, call: { name: 'y', k: y[2].length, arg: main! }, node: null };
    const m = CALL.exec(t);
    if (m && closes(t, t.indexOf('(')) === t.trimEnd().length - 1 && !new RegExp(`^(?:${MATHS})$`).test(m[1]) && (first || !free.has(m[1])) && (m[2] || (declared.has(m[1]) || free.has(m[1])) && (first || m[1] !== main))) return { text: t, call: { name: m[1], k: m[2].length, arg: m[3].trim() }, node: null };
    return { text: t, call: null, node: node(/^\s*±/.test(t) ? t.replace('±', '') : t) };
  };
  const segs = (t: string): Seg[] => {
    const out: Seg[] = [];
    let words: string[] = [], join: Seg['join'] = 'line', from = 0;
    const push = (to: number) => {
      const s = t.slice(from, to).replace(/^[\s:.·]+|[\s:.]+$/g, '');
      if (!s || !/[=<>≤≥≠∈]/.test(s)) { for (const w of s.split(/\s+/)) if (/\p{L}\S/u.test(w)) words.push(w); return; }
      const bits = s.split(/([=<>≤≥≠∈])/), sides = bits.filter((_, i) => i % 2 === 0).map((b, i) => side(b, i === 0));
      out.push({ join, words, sides, rels: bits.filter((_, i) => i % 2 === 1) as Rel[], text: s });
      words = []; join = 'comma';
    };
    for (const m of t.matchAll(/⇔|⇒|;|:(?=\s)|,(?!\d)|,(?=\d+\s*[=<>])|\.\s+(?=\p{L})|(?<![\p{L}'\\])\p{L}+(?!\p{L})/gu)) {
      const w = m[0].toLowerCase();
      if (/^\p{L}/u.test(w)) { if (!word(w) && w !== 'ή') continue; if (/^\s*[(=]/.test(t.slice(m.index + w.length)) && !/[ά-ώ]/u.test(w) && w.length < 3) continue; }
      push(m.index);
      from = m.index + m[0].length;
      if (w === '⇔' || w === '⇒') join = 'iff'; else if (w === 'ή' || w === 'or') join = 'or'; else if (/^\p{L}/u.test(w)) { if (join !== 'or' && join !== 'iff') join = 'word'; words.push(w); } else if (join !== 'line' || out.length) join = 'comma';
    }
    push(t.length);
    if (words.length && out.length) out[out.length - 1].words.push(...words);
    return out;
  };

  /* ---------- Trying numbers ---------- */
  const letters = new Set<string>(), values = new Map<string, Node>(), limits: Seg[] = [];
  let loose = false;
  const TWIN: Record<string, string> = { a: 'α', b: 'β', c: 'γ', k: 'κ', m: 'μ', n: 'ν', l: 'λ', v: 'υ', w: 'ω' };
  const envs = (put: boolean): Env[] => {
    const all = [...letters].filter((v) => v !== main), out: Env[] = [];
    for (let i = 0; i < 24; i++) {
      const e: Env = {};
      all.forEach((v, j) => { const r = ((i * 7 + j * 5 + 3) % 11) / 3 + 0.37 + j * 0.113; e[v] = i % 3 && ((i >> 1) + j * (1 + (i >> 2))) % 2 ? -r : r; });
      if (put) for (let r = 0; r < 2; r++) for (const [v, n] of values) e[v] = ev(n, e);
      if (limits.every((s) => holds(s, e) !== false)) out.push(e);
    }
    return out;
  };
  const rel = (a: number, r: Rel, b: number): boolean | null => (!Number.isFinite(a) || !Number.isFinite(b) ? null : r === '=' ? near(a, b) : r === '≠' ? !near(a, b) : near(a, b, 1e-9) ? (r === '≤' || r === '≥') : r === '<' || r === '≤' ? a < b : a > b);
  const holds = (s: Seg, e: Env): boolean | null => { let out: boolean | null = true; for (let i = 0; i < s.rels.length; i++) { const [a, b] = [s.sides[i].node, s.sides[i + 1].node]; if (!a || !b || (s.rels[i] as string) === '∈') return null; const v = rel(ev(a, e), s.rels[i], ev(b, e)); if (v === false) return false; if (v === null) out = null; } return out; };
  const XS = [0.31, 0.77, 1.43, 2.19, 3.7, 6.3, 11.9, -0.31, -0.77, -1.43, -2.19, -3.7, -6.3];
  /** Two formulas over the page: the same everywhere, the same only for some signs of the letters, or different. */
  const compare = (a: Node, b: Node, f: Node | null, conds: Seg[], put: boolean): 'same' | 'part' | 'no' | null => {
    const by = new Map<string, [number, number]>();
    let n = 0, bad = 0, slight = true;
    for (const e of envs(put)) for (const x of XS) {
      const p = { ...e, [main!]: x };
      if (f && !Number.isFinite(ev(f, p)) || conds.some((s) => holds(s, p) === false)) continue;
      const [u, v] = [ev(a, p), ev(b, p)];
      if (!Number.isFinite(u) || !Number.isFinite(v) || Math.abs(u) > 1e9) continue;
      const ok = near(u, v, 1e-6) || Math.abs(u - v) < 1e-8, key = [x, ...Object.values(e)].map((q) => (q < 0 ? '-' : '+')).join('');
      const g = by.get(key) ?? [0, 0];
      n++; g[0]++; if (!ok) { bad++; g[1]++; if (Math.abs(u - v) > 0.01 * Math.max(Math.abs(u), 0.01)) slight = false; }
      by.set(key, g);
    }
    if (n < 5) return null;
    return !bad ? 'same' : slight || [...by.values()].some(([m, w]) => m > 2 && !w) ? 'part' : 'no';
  };
  const best = (vs: Array<ReturnType<typeof compare>>) => { const v = vs.filter((q) => q !== null); return v.includes('same') ? 'same' as const : v.includes('part') ? 'part' as const : v.length ? 'no' as const : null; };
  /** Also with the values the letters were given, and α for a. */
  const against = (truths: Array<{ n: Node; f: Node; conds: Seg[] }>, s: Node, conds: Seg[]) => {
    const own = new Set(truths.flatMap((t) => [...variablesIn(t.f)])), strange = [...variablesIn(s)].filter((v) => v !== main && !own.has(v));
    for (const v of own) if (v !== main) letters.add(v);
    let q = s;
    for (const v of strange) { const w = TWIN[v] ?? Object.keys(TWIN).find((k) => TWIN[k] === v); if (w && own.has(w)) q = swap(q, v, w); else letters.add(v); }
    const v = best(truths.flatMap((t) => [false, ...(values.size ? [true] : [])].map((put) => compare(t.n, q, t.f, [...t.conds, ...conds], put))));
    return v === 'no' && [...variablesIn(q)].some((z) => z !== main && !own.has(z) && !values.has(z)) ? 'part' as const : v;
  };

  /* ---------- Line by line ---------- */
  const out = new Map<number, { v: Verdict; say?: Said; slip?: Said }>();
  let failed = false;
  /** An equation or inequality still being solved: what must be 0 (or positive), and in which letter. */
  let open: { d: Node; r: Rel; bad: boolean; f: Node | null; conds: Seg[] } | null = null;
  const NOT: Said = ['Η παράγωγος δεν είναι αυτή.', 'That is not the derivative.'], SAME: Said = ['Αυτή η μορφή της παραγώγου δεν είναι ίση με την προηγούμενη: ελέγξτε τις πράξεις.', 'This form of the derivative is not equal to the one before: check the algebra.'];
  const VALUE: Said = ['Η τιμή δεν βγαίνει έτσι: βάλτε ξανά τον αριθμό στον τύπο.', 'This is not the value: put the number into the formula again.'], ROOT: Said = ['Αυτή η τιμή δεν επαληθεύει την εξίσωση που λύνετε.', 'This value does not satisfy the equation you are solving.'], SIGN: Said = ['Αυτό δεν ισχύει για το πρόσημο της παραγώγου: δοκιμάστε μια τιμή.', 'This does not hold for the sign of the derivative: try a value.'];
  const named = (f: Node, k: number, s: Node): Said | undefined => {
    const own = [...variablesIn(f)].filter((v) => v !== main);
    const from = k > 1 ? derive(f, k - 1) : f;
    if (!from) return undefined;
    const right = derive(from, 1);
    // Every other letter taken for a variable too: (αx)' = α + x, or (α)' = 1.
    for (const v of own) for (const only of [true, false]) {
      const extra = attempt(() => { const q = swap(swap(from, 'x', '_x'), v, 'x'), d = swap(swap(D(q), 'x', v), '_x', 'x'); return only ? B('+', right!, d) : d; });
      if (extra && compare(extra, s, f, [], false) === 'same') return [`Παραγωγίζουμε ως προς $${main}$: το $${v}$ είναι σταθερός αριθμός, άρα $(${v})'=0$ και $(${v}${main})'=${v}$.`, `We differentiate in $${main}$: $${v}$ is a fixed number, so $(${v})'=0$ and $(${v}${main})'=${v}$.`];
    }
    const [e1, e2] = envs(false).slice(1, 3);
    if (!e1) return undefined;
    const at = (n: Node, e: Env) => turn(fill(n, new Map(own.map((v) => [v, N(Math.round(e[v] * 100) / 100)]))));
    const like = (e: Env) => (attempt(() => slips(at(from, e))) ?? []).slice(0, 40).filter((z) => { const g = at(s, e); let m = 0; for (const x of XS) { const [u, w] = [ev(z.n, { x }), ev(g, { x })]; if (!Number.isFinite(u) || !Number.isFinite(w)) continue; if (!near(u, w, 1e-6)) return false; m++; } return m > 3; });
    const one = like(e1), two = own.length ? new Set(like(e2 ?? e1).map((z) => z.el)) : null, hit = one.find((z) => !two || two.has(z.el));
    return hit && [hit.el, hit.en];
  };

  /** «άρα κ = 4» on this line or right under it. */
  const ahead = (i: number) => {
    const m = new Map<string, Node>();
    for (const t of rows.slice(i, i + 2)) for (const q of t.matchAll(/(?<![\p{L}\d)²³])(?<![*·/+-]\s*)([a-zα-ω]\d?)\s*=\s*(-?\s*[\d./]+)(?=\s*(?:$|[,;.]|⇒|⇔|και|ή))/gu)) if (q[1] !== main && !declared.has(q[1])) { const n = attempt(() => parseMath(q[2].replace(/\.$/, ''))); if (n) m.set(q[1], n); }
    return m;
  };
  /** «Η f είναι γνησίως αύξουσα στο [−1, 1]», «κυρτή στο (0, +∞)»: the sign of f' or f'' between the ends. */
  const bends = (t: string): { v: Verdict; say?: Said } | null => {
    const parts = [...t.matchAll(/(αύξουσα|φθίνουσα|κυρτή|κοίλη|increasing|decreasing|convex|concave)((?:(?!αύξουσα|φθίνουσα|κυρτή|κοίλη|increasing|decreasing|convex|concave).)*)/giu)];
    if (!parts.length || !work) return null;
    const who = /(?<!\p{L})(?:η|της|the)\s+([a-zA-Zφ])\s*('*)(?!\p{L})/iu.exec(t), fn = who && fns.get(who[1]) || work.fn, up = who?.[2].length ?? 0;
    if (/['=⇔⇒]|(?<!\p{L})(?:δεν|αν|όταν|όχι|not|if)(?!\p{L})/u.test(who ? t.replace(who[0], '') : t) || fn.defs.length !== 1 || unknownIn.has(fn.defs[0].n) || loose || who && !fns.has(who[1])) return { v: null };
    const f0 = fn.defs[0], vs: Verdict[] = [];
    for (const [, w, rest] of parts) {
      const sign = /αύξ|κυρτ|^incr|^convex/iu.test(w) ? 1 : -1, d = derive(f0.n, up + (/κυρ|κοίλ|conv|conc/iu.test(w) ? 2 : 1)), ends = [...rest.matchAll(/([[(])\s*([^,;()[\]]*(?:\([^()]*\))?[^,;()[\]]*?)\s*[,;]\s*([^,;()[\]]*(?:\([^()]*\))?[^,;()[\]]*?)\s*([\])])/gu)];
      const lines_: Array<[string, string]> = ends.length ? ends.map((m) => [m[2], m[3]]) : /στο\s*R(?!\p{L})/u.test(rest) ? [['-∞', '+∞']] : [];
      if (!d || !lines_.length || /∪|\\cup/.test(rest)) { vs.push(null); continue; }
      for (const [a, b] of lines_) {
        const [p, q] = [a, b].map((z) => (/∞/.test(z) ? null : node(z)));
        if (p === null && !/∞/.test(a) || q === null && !/∞/.test(b) || [p, q].some((z) => z && variablesIn(z).has(main!))) { vs.push(null); continue; }
        for (const z of [p, q]) if (z) for (const v of variablesIn(z)) letters.add(v);
        let all = 0, off = 0, gap = false;
        for (const e of envs(values.size > 0)) {
          const lo = p ? ev(p, e) : null, hi = q ? ev(q, e) : null;
          if (lo !== null && hi !== null && !(lo < hi)) continue;
          const xs = lo !== null && hi !== null ? [0.03, 0.1, 0.25, 0.4, 0.5, 0.6, 0.75, 0.9, 0.97].map((k) => lo + (hi - lo) * k) : lo !== null ? [0.02, 0.1, 0.4, 1, 2, 4, 8].map((k) => lo + k) : hi !== null ? [0.02, 0.1, 0.4, 1, 2, 4, 8].map((k) => hi - k) : XS;
          const got = xs.filter((x) => [...f0.conds, ...domain].every((s) => holds(s, { ...e, [main!]: x }) !== false)).map((x) => [ev(f0.n, { ...e, [main!]: x }), ev(d, { ...e, [main!]: x })]);
          if (!got.length || got.some((g) => !g.every(Number.isFinite))) { gap = true; continue; }
          all++;
          if (got.some((g) => g[1] * sign < -1e-7)) off++;
        }
        vs.push(gap || !all ? null : !off ? 'ok' : off === all ? 'wrong' : null);
      }
    }
    return vs.includes('wrong') ? { v: 'wrong', say: ['Δεν ισχύει σε όλο αυτό το διάστημα: ελέγξτε το πρόσημο της παραγώγου με μια τιμή από μέσα.', 'This does not hold on the whole interval: check the sign of the derivative with a value from inside it.'] } : { v: vs.length && vs.every((v) => v === 'ok') ? 'ok' : null };
  };
  /** The equations the letters have to satisfy so far, with f and f' by their formulas. */
  const system: Node[] = [];
  /** A relation given about an unknown function: a mismatch may come from it. */
  let told = false;
  /** Where the first function lives, when it is not one of several pieces: «x > 0» holds for the whole page. */
  let domain: Seg[] = [];
  /** The derivative last worked with, and the last point whose value was taken: for the discriminant, the signs and the tangent. */
  let work: { fn: Fn; k: number } | null = null, spots: Node[] = [], before: Call | null = null;
  /** Lines that give a letter its value, or a function on a part of its domain. */
  const again_ = new Set<number>(renamed);

  rows.forEach((t, i) => {
    // «= (x − α)(3x − α − 2β)» goes on with the line above.
    if (/^\s*=/.test(t) && before) { t = `${before.name}${"'".repeat(before.k)}(${before.arg}) ${t}`; again_.add(i + 1); }
    before = null;
    const cut = asked ? null : /^(.*[<>≤≥=].*?)\s*,?\s+(?:άρα|οπότε|επομένως|συνεπώς|και|so|hence)\s+((?:η\s+)?\p{L}(?:\s+είναι)?\s+(?:γν\p{L}*\.?\s+)?(?:αύξουσα|φθίνουσα|κυρτή|κοίλη).*)$/u.exec(t), half = cut && bends(cut[2]);
    if (half?.v === 'ok') t = cut![1];
    const shape = half?.v === 'ok' ? null : half ?? (asked ? null : bends(t));
    if (shape) { const bad = shape.v === 'wrong' && !failed; if (bad) failed = true; out.set(i + 1, bad ? shape : { v: shape.v === 'wrong' ? 'follows' : shape.v }); return; }
    const ss = segs(t);
    if (!ss.length) return;
    const later = ahead(i);
    const strange = ss.flatMap((s) => s.words).filter((w) => !JOINS.test(w) && !CHOSEN.test(w) && !/^[a-zA-Zη]$/.test(w) && !/^(?:R|x\s*∈.*)$/.test(w));
    if (strange.length && unknown(t) && !ss.some((s) => s.sides.some((z) => z.call && !free.has(z.call.name)))) told = true;
    const marks: Verdict[] = [];
    let say: Said | undefined, slip: Said | undefined;
    const no = (s: Said, sl?: Said) => { if (strange.length || loose) marks.push(null); else if (failed) marks.push('follows'); else { marks.push('wrong'); say ??= s; slip ??= sl; failed = true; } };
    const every_ = ss.some((q) => q.words.some((w) => /^(?:κάθε|every|all)$/.test(w))) || /κάθε|every|for all/.test(t);
    const cond = (s: Seg, m = ss.indexOf(s)) => !(every_ && m === 0 && t.indexOf(s.text) >= 0 && t.indexOf(s.text) < t.search(/κάθε|every|all/)) && s.sides.every((z) => !z.call) && (m === 0 && ss.length > 1 && t.trimStart().startsWith(s.text) && /^\s*:/.test(t.trimStart().slice(s.text.length)) || s.join === 'comma' || s.join === 'word' || ss[m + 1]?.join === 'iff' && ss[m + 1].sides.some((z) => z.call && z.call.arg === main) && s.sides[s.sides.length - 1].node !== null && !ss.slice(0, m).some((q) => q.join === 'iff' && !q.sides.some((z) => z.call))) && (s.rels as string[]).some((r) => r !== '=') && s.sides.some((z) => z.node && variablesIn(z.node).has(main!));
    /** Where the line speaks: «για x > 0», «, x ≠ −α». */
    const near_ = new Map<Seg, Seg[]>();
    ss.forEach((s, m) => {
      if (!cond(s) || (s.rels as string[]).includes('∈')) return;
      // «x < 1 ⇒ f'(x) > 0», «για x > 0: f'(x) = …», and otherwise «f'(x) = …, x > 0».
      const next = ss.slice(m + 1).find((q) => !cond(q)), prev = ss.slice(0, m).reverse().find((q) => !cond(q));
      const to = next && (ss[m + 1]?.join === 'iff' || !prev || s.words.some((w) => /^(?:για|αν|όταν|for|if|when)$/.test(w)) && prev && near_.get(prev)?.length) ? next : prev;
      if (to) near_.set(to, [...(near_.get(to) ?? []), s]);
    });
    for (let j = 0; j < ss.length; j++) {
      const s = ss[j], own_ = near_.get(s) ?? [], conds = [...own_, ...domain], call = s.sides.find((z) => z.call)?.call ?? null;
      for (const z of s.sides) if (z.node) for (const v of variablesIn(z.node)) if (v !== main) letters.add(v);
      if (!call) {
        if (cond(s)) continue;
        if (asked && !/\)\s*'/.test(s.sides[0].text)) { marks.push(null); if (s.sides.every((z) => z.node && !variablesIn(z.node).has(main!))) { loose = true; if (/^\s*\p{L}\d?\s*$/u.test(s.sides[0].text) && s.sides.length === 2 && s.rels[0] === '=') values.set(s.sides[0].text.trim(), s.sides[1].node!); } continue; }
        if ((s.rels as string[]).includes('∈')) continue;
        const inner_ = s.sides.some((z) => /(?:^|[^\p{L}])\p{L}\d?\s*'*\s*\(/u.test(z.text) && [...fns.keys()].some((f) => new RegExp(`${f}\\s*'*\\s*\\(`, 'u').test(z.text)));
        const line_ = main !== 'y' && !fns.has('y') && s.sides.some((z) => z.node && variablesIn(z.node).has('y'));
        if (inner_ && !line_ && s.sides.every((z) => z.node) && s.rels.every((r) => r === '=')) {
          // f''(x) + f(x) = 0: it holds for every x, or it is an equation.
          const size = (n: Node, p: Env): number => (n.k === 'bin' && (n.op === '+' || n.op === '-') ? size(n.a, p) + size(n.b, p) : n.k === 'neg' ? size(n.a, p) : Math.abs(ev(n, p)));
          const all_ = s.sides.slice(1).every((z, m) => { let k = 0; const a = s.sides[m].node!, b = z.node!; for (const e of envs(values.size > 0)) for (const x of XS) { const p = { ...e, [main!]: x }; if (conds.some((q) => holds(q, p) === false)) continue; const w = Math.abs(ev(a, p) - ev(b, p)); if (!Number.isFinite(w)) continue; if (w > 1e-8 * (size(a, p) + size(b, p)) + 1e-12) return false; k++; } return k > 4; });
          if (s.sides.some((z) => unknown(z.text)) && !all_) told = true;
          if (!all_) loose ||= !s.sides.some((z) => variablesIn(z.node!).has(main!));
          marks.push(all_ ? 'ok' : null);
          continue;
        }
        const label = /^\s*(?:Δ|D)\s*$/.test(s.sides[0].text);
        if (label && work && s.rels.every((r) => r === '=') && s.sides.length > 1) {
          // The discriminant of f' (or of f), when that is a trinomial.
          const forms = [work.k, 0, 1, 2].flatMap((k) => work!.fn.defs.flatMap((d) => derive(d.n, k) ?? [])), at = (n: Node, x: number) => fill(n, new Map([[main!, N(x)]]));
          const discs = forms.flatMap((n) => { const [p, q, o] = [at(n, 1), at(n, -1), at(n, 0)], a = B('-', B('/', B('+', p, q), N(2)), o), b = B('/', B('-', p, q), N(2)); const flat = compare(n, B('+', B('+', B('*', a, B('^', { k: 'var', name: main! }, N(2))), B('*', b, { k: 'var', name: main! })), o), null, [], false) === 'same' && envs(false).every((e) => Math.abs(ev(a, e)) > 1e-9); return flat ? [B('-', B('^', b, N(2)), B('*', N(4), B('*', a, o)))] : []; });
          const E = envs(values.size > 0), like = (q: Node, n: Node) => { const k = E.map((e) => ev(n, e) / ev(q, e)).filter(Number.isFinite); return k.length > 4 && k.every((w) => near(w, k[0], 1e-6)) ? k[0] : null; };
          const vs = s.sides.slice(1).map((z) => (!z.node || variablesIn(z.node).has(main!) ? null : discs.some((q) => near(like(q, z.node!) ?? 0, 1)) ? 'same' : discs.some((q) => like(q, z.node!) !== null) || !variablesIn(z.node).size && discs.some((q) => variablesIn(q).size) ? null : 'no'));
          if (!discs.length || vs.includes(null)) marks.push(null); else if (vs.includes('no')) no(['Η διακρίνουσα δεν βγαίνει έτσι: βάλτε ξανά τα $α$, $β$, $γ$ του τριωνύμου στον τύπο.', 'This is not the discriminant: put the three coefficients into the formula again.']); else marks.push('ok');
          if (s.sides[s.sides.length - 1].node) letters.delete('Δ');
          continue;
        }
        if (line_ && spots.length && work && s.sides.length === 2 && s.rels[0] === '=' && s.sides.every((z) => z.node)) {
          // The tangent at the point whose value and slope were just found.
          const d = B('-', s.sides[0].node!, s.sides[1].node!), f0 = work.fn.defs[work.fn.defs.length - 1].n, f1 = derive(f0, 1);
          const is = spots.slice(-3).map((q) => { if (!f1) return null; const by = new Map([[main!, q]]), line = B('+', fill(f0, by), B('*', fill(f1, by), B('-', { k: 'var', name: main! }, q))), on = fill(d, new Map([['y', line]])); return compare(B('+', on, N(1)), N(1), null, [], values.size > 0); });
          const straight = new Set(spots.map((q) => envs(false).slice(0, 2).map((e) => ev(q, e).toFixed(6)).join())).size === 1;
          // y − 2 = 2(x + 1) under f(1) = 2 and f'(1) = 2: the slope and one of the two coordinates are this point's.
          const form = /^\s*y\s*(?:([-+])\s*([\d.,/]+))?\s*=\s*([^x]*?)\s*[·*]?\s*\(\s*x\s*([-+])\s*([\d.,/]+)\s*\)\s*$/.exec(s.text.replace(/−/g, '-')), num = (q: string | undefined, sign: string | undefined, no_: number) => { const n = q === undefined ? null : attempt(() => parseMath(q)); return q === undefined ? no_ : n ? ev(n, {}) * (sign === '-' ? 1 : -1) : NaN; };
          const theirs = Boolean(form && f1 && [...letters].every((v) => v === 'y') && !/κάθετ|παράλληλ|normal|parallel|perpendic/iu.test(whole) && (() => { const x0 = ev(spots[spots.length - 1], {}), m = /^\s*-?\s*$/.test(form[3]) ? Number(`${form[3].trim()}1`) : ev(attempt(() => parseMath(form[3])) ?? N(NaN), {}), [a, b] = [num(form[5], form[4], 0), num(form[2], form[1], 0)]; return near(m, ev(f1, { [main!]: x0 }), 1e-6) && (near(a, x0, 1e-6) || near(b, ev(f0, { [main!]: x0 }), 1e-6)); })());
          if (is.includes('same')) marks.push('ok'); else if (theirs && straight && is.every((q) => q === 'no')) no(['Αυτή δεν είναι η εφαπτομένη στο σημείο αυτό: $y-f(x_0)=f\'(x_0)(x-x_0)$.', 'This is not the tangent at that point: $y-f(x_0)=f\'(x_0)(x-x_0)$.']); else if (straight && is.every((q) => q === 'no') && /(?:^|[^\p{L}])(?:ε|\(ε\))\s*:|εφαπτομ|tangent/iu.test(`${rows[i - 1] ?? ''} ${t}`)) no(['Αυτή δεν είναι η εφαπτομένη στο σημείο αυτό: $y-f(x_0)=f\'(x_0)(x-x_0)$.', 'This is not the tangent at that point: $y-f(x_0)=f\'(x_0)(x-x_0)$.']); else marks.push(null);
          continue;
        }
        const primed = /\)\s*'/.test(s.sides[0].text) && s.rels.every((r) => r === '=');
        const vars = new Set(s.sides.flatMap((z) => (z.node ? [...variablesIn(z.node)] : ['?'])));
        if (vars.has('?')) { marks.push(null); if (!vars.has(main!)) loose = true; continue; }
        if (primed && s.sides.length > 1) {
          // (x² − αx)' = 2x − α by itself.
          const inner = /^\s*\((.*)\)\s*'+\s*$/.exec(s.sides[0].text), f = inner && node(inner[1]);
          const vs = s.sides.slice(1).map((z) => against([{ n: s.sides[0].node!, f: f ?? s.sides[0].node!, conds: [] }], z.node!, conds));
          const k = vs.findIndex((v) => v !== 'same');
          if (k < 0) marks.push('ok');
          else if (vs[k] === 'no' && !(k > 0 && !variablesIn(s.sides[k + 1].node!).size)) no(k ? SAME : NOT, k || !f ? undefined : named(f, 1, s.sides[1].node!));
          else marks.push(null);
          continue;
        }
        if (every_ && vars.has(main!) && s.sides.length === 2 && /^[<>≤≥]$/.test(s.rels[0])) {
          // e^x ≥ x + 1 for every x.
          let n = 0, bad = 0;
          for (const e of envs(values.size > 0)) for (const x of [...XS, 0, 1, Math.E, -1, 2, 0.05, 25]) { const p = { ...e, [main!]: x }; if (conds.some((q) => holds(q, p) === false)) continue; const q = holds(s, p); if (q === null) continue; n++; if (!q && !near(ev(s.sides[0].node!, p), ev(s.sides[1].node!, p), 1e-9)) bad++; }
          marks.push(n > 9 && !bad ? 'ok' : null);
          continue;
        }
        const set = [s];
        while (ss[j + 1] && /^(?:or|comma|word)$/.test(ss[j + 1].join) && s.rels.length === 1 && s.rels[0] === '=' && (ss[j + 1].join !== 'word' || !ss[j + 1].words.some((w) => CHOSEN.test(w))) && ss[j + 1].rels.join() === '=' && ss[j + 1].sides[0].text.trim().length === 1 && s.sides[0].text.trim().length === 1 && !ss[j + 1].sides.some((z) => z.call || !z.node)) set.push(ss[++j]);
        for (const z of set) for (const q of z.sides) for (const v of variablesIn(q.node!)) if (v !== main) letters.add(v);
        // x = 0 ή αx² = 1: one equation, the product of the two.
        let or: Node | null = null;
        while (set.length === 1 && vars.has(main!) && s.rels.join() === '=' && ss[j + 1]?.join === 'or' && ss[j + 1].rels.join() === '=' && ss[j + 1].sides.every((z) => z.node && !z.call)) { const q = ss[++j]; or = B('*', or ?? B('-', s.sides[0].node!, s.sides[1].node!), B('-', q.sides[0].node!, q.sides[1].node!)); for (const z of q.sides) for (const v of variablesIn(z.node!)) if (v !== main) letters.add(v); }
        const chosen = s.words.some((w) => CHOSEN.test(w)), about = (z: Seg) => z.sides[0].text.trim();
        if (!vars.has(main!)) {
          if (/±/.test(s.text)) { loose = true; marks.push(null); continue; }
          // α = 2: given, or found from f'(1) = 0.
          if (s.rels.some((r) => r !== '=')) { limits.push(s); if (!envs(false).length) { limits.pop(); loose = true; } marks.push(/[⇔⇒]/.test(t) && !chosen ? null : 'given'); continue; }
          const E = envs(false), off = (d: Node, e: Env) => ev(d, e), eqs_ = set.map((z) => B('-', z.sides[0].node!, z.sides[1].node!));
          const found = set.every((z) => /^\p{L}\d?$/u.test(about(z)) && z.sides.length === 2 && !variablesIn(z.sides[1].node!).has(about(z)));
          let v: Verdict = 'given';
          if (open && !chosen && !variablesIn(open.d).has(main!) && open.r === '=') {
            const own = [...variablesIn(open.d)], o = open;
            if (found && set.every((z) => about(z) === about(set[0])) && own.includes(about(s))) {
              const rs = set.map((z) => envs(false).map((e) => ev(o.d, { ...e, [about(z)]: ev(z.sides[1].node!, e) })).filter(Number.isFinite));
              v = rs.every((q) => q.length && q.every((w) => Math.abs(w) < 1e-7)) ? 'ok' : own.length === 1 && rs.some((q) => q.length && q.every((w) => Math.abs(w) > 1e-6)) ? (o.bad ? 'follows' : 'wrong') : null;
            } else if (!found && own.length === 1 && s.sides.length === 2) {
              const d = B('-', s.sides[0].node!, s.sides[1].node!), z = own[0];
              const a = roots(o.d, z, {}), b = [...variablesIn(d)].join() === z ? roots(d, z, {}) : null;
              v = b && b.length && a.length === b.length && b.every((r, m) => near(r, a[m], 1e-6)) ? 'ok' : null;
              if (v === 'ok') { open = { ...o, d }; marks.push(v); continue; }
            } else v = null;
          }
          if ((v === null || v === 'given') && !chosen && system.length && s.sides.length === 2) {
            if (!found) {
              // 2α + β = 0 again, perhaps divided by a number.
              const again = (d: Node) => system.some((q) => { const k = E.map((e) => off(d, e) / off(q, e)).filter(Number.isFinite); return k.length > 5 && Math.abs(k[0]) > 1e-9 && k.every((w) => near(w, k[0], 1e-6)); });
              v = eqs_.every(again) ? 'ok' : null;
            } else if (new Set(set.map(about)).size === set.length) {
              const by = new Map(set.map((z) => [about(z), z.sides[1].node!])), whole_ = system.map((q) => fill(q, by));
              if (set.length > 1 || v === null) v = whole_.every((q) => E.every((e) => Math.abs(off(q, e)) < 1e-7)) ? 'ok' : null;
            }
          } else if (v === 'given' && !chosen && !found) v = null;
          if (!found && !chosen) for (const d of eqs_) system.push(d);
          if (found && set.length === 1) { values.set(about(s), s.sides[1].node!); if (v === 'given' && [...fns.values()].some((g) => g.defs.some((d) => variablesIn(d.n).has(about(s))))) again_.add(i + 1); } else if (found && v === 'ok') for (const z of set) values.set(about(z), z.sides[1].node!); else loose = true;
          if (v === 'wrong') no(ROOT); else marks.push(v);
          continue;
        }
        if (open && variablesIn(open.d).has(main!) && (s.sides.length === 2 || s.rels.every((r) => r !== '=') && s.sides.length === 3)) {
          const o = open;
          const es = (values.size ? envs(true) : envs(false)).slice(0, 12);
          if (s.rels[0] === '=' && o.r === '=') {
            const flat = set.flatMap((z) => { if (/±/.test(z.sides[1].text)) return ['+', '-'].flatMap((g) => node(z.sides[1].text.replace('±', g === '+' ? '' : g)) ?? []); return z.sides[1].node ? [z.sides[1].node] : []; });
            if (!or && about(s) === main && flat.length >= set.length && flat.every((n) => !variablesIn(n).has(main!))) {
              const at = flat.map((n) => es.map((e) => { const x = ev(n, e); return [ev(o.d, { ...e, [main!]: x }), x]; }).filter((q) => q.every(Number.isFinite)));
              const off = at.some((q) => q.length > 2 && q.every(([w, x]) => Math.abs(w) > 1e-6 * Math.max(1, Math.abs(x))));
              const every = at.every((q) => q.length > 2 && q.every(([w]) => Math.abs(w) < 1e-6)) && es.every((e) => roots(o.d, main!, e, o.f, [...o.conds, ...conds]).every((r) => flat.some((n) => near(ev(n, e), r, 1e-5))));
              // x = κπ with κ a whole number.
              const whole_ = es.map((e, m) => ({ ...e, ...Object.fromEntries(['κ', 'k', 'ν', 'n', 'λ', 'm'].filter((q) => q in e && !variablesIn(o.d).has(q)).map((q) => [q, (m % 7) - 3])) })), many = /∈\s*(?:\\mathbb\{)?[ZΖℤ]/u.test(t);
              if (many) { const zero = flat.map((n) => whole_.map((e) => Math.abs(ev(o.d, { ...e, [main!]: ev(n, e) })) < 1e-6)); if (zero.every((q) => q.every(Boolean))) marks.push('ok'); else if (zero.some((q) => !q.some(Boolean)) && !values.size) no(ROOT); else marks.push(null); continue; }
              if (flat.some((n) => [...variablesIn(n)].some((q) => !variablesIn(o.d).has(q)))) { marks.push(null); continue; }
              const sure = !values.size || [...variablesIn(o.d)].every((q) => q === main || values.has(q));
              const bound = letters.size > 0 || new RegExp(`(?<!\\p{L})${main}\\s*[<>≤≥∈]|[<>≤≥]\\s*${main}(?!\\p{L})|[[(][^()[\\]]*[,;][^()[\\]]*[\\])]`, 'u').test(whole);
              const lost = !every && !bound && !strange.length && s.join === 'iff' && /⇔/.test(t) && sure && at.every((q) => q.length > 2 && q.every(([w]) => Math.abs(w) < 1e-6)) && es.every((e) => roots(o.d, main!, e, o.f, [...o.conds, ...conds, ...domain]).some((r) => !flat.some((n) => near(ev(n, e), r, 1e-3))));
              if (lost) { o.bad ? marks.push('follows') : no(['Χάθηκε λύση: η εξίσωση έχει και άλλη ρίζα.', 'A solution was lost: the equation has another root.']); continue; }
              if (every) marks.push('ok'); else if (off && !chosen && sure) o.bad ? marks.push('follows') : no(ROOT); else marks.push(null);
              continue;
            }
            if (/±/.test(s.text)) { marks.push(null); continue; }
            const d = or ?? B('-', s.sides[0].node!, s.sides[1].node!);
            const eq = es.map((e) => [roots(o.d, main!, e, o.f, o.conds), roots(d, main!, e, o.f, o.conds)]);
            const same = eq.some(([a]) => a.length) && eq.every(([a, b]) => a.length === b.length && a.every((r, m) => near(r, b[m], 1e-5)));
            const off = eq.filter(([a, b]) => a.length || b.length), none = off.length > 2 && off.every(([a, b]) => b.length && !b.some((r) => a.some((z) => near(r, z, 1e-4))));
            if (same) { marks.push('ok'); open = { ...o, d }; } else if (none && s.join === 'iff' && !values.size) no(['Αυτή η εξίσωση δεν προκύπτει από την προηγούμενη.', 'This equation does not follow from the one before.']); else marks.push(null);
            continue;
          }
          if (s.rels[0] !== '=' && s.rels[0] !== '≠' && o.r !== '=' && s.join !== 'or') {
            let n = 0, bad = 0;
            for (const e of es) for (const x of XS) { const p = { ...e, [main!]: x }; if (o.f && !Number.isFinite(ev(o.f, p)) || o.conds.some((q) => holds(q, p) === false)) continue; const a = rel(ev(o.d, p), o.r, 0), b = holds(s, p); if (a === null || b === null) continue; n++; if (a !== b) bad++; }
            if (n > 10 && !bad) marks.push('ok'); else if (n > 10 && bad > n * 0.3 && !values.size && ss[j + 1]?.join !== 'or') o.bad ? marks.push('follows') : no(SIGN); else marks.push(null);
            continue;
          }
        }
        marks.push(null);
        continue;
      }

      /* A line about a function. */
      before = ss.length === 1 || j === ss.length - 1 ? call : null;
      const f = fns.get(call.name), at = s.sides.findIndex((z) => z.call && fns.has(z.call.name) && (z.call.k > 0 || z.call.arg !== main));
      const eqs = s.rels.findIndex((r) => r !== '='), upto = eqs < 0 ? s.sides.length : eqs + 1;
      if (s.sides.some((z) => z.call && free.has(z.call.name)) || free.has(call.name)) {
        if (pinned.get(call.name)?.rows.has(i) && s.sides.length === 2 && call.arg === pinned.get(call.name)!.at && call.k < 2 || call.arg === main && s.sides.length === 2 && /^[<>≤≥≠]$/.test(s.rels[0]) && /^\s*0\s*$/.test(s.sides[1].text) && !call.k && s.rels[0] !== '<' && s.rels[0] !== '≤') marks.push('given'); else { told = true; marks.push(null); }
        continue;
      }
      if (at < 0) {
        // f(x) = x² − αx + 1: a function, or the same one written again.
        const last = s.sides.slice(0, upto).filter((z) => !z.call).pop();
        if (call.k || call.arg.length !== 1 && call.name !== 'y' || eqs >= 0 || !last?.node || s.sides.some((z) => !z.call && !z.node) || [...variablesIn(last.node)].some((v) => v !== main && moving.has(v) && v !== call.name && !fns.has(v)) || call.arg !== main || call.name === 'y' && !variablesIn(last.node).has(main!)) { marks.push(null); if (!call.k && call.arg === main) fns.delete(call.name); continue; }
        const g: Fn = f ?? { v: main!, defs: [], given: new Map() };
        const twice = s.sides.filter((z) => z.node).length > 1 && !s.sides.filter((z) => z.node).every((z) => compare(z.node!, last.node!, null, conds, false) === 'same');
        let fresh = false;
        const again = g.defs.length ? compare(g.defs[g.defs.length - 1].n, last.node, null, conds, false) === 'same' : null;
        if (g.defs.length && own_.length) again_.add(i + 1);
        // Another function under the same name takes the place of the first.
        if (again === false && !own_.length && !g.defs[g.defs.length - 1].conds.length && !values.size && !g.given.size && !chosenBy(s) && !later.size && born.get(g.defs[g.defs.length - 1].n) === i - 1 && ss.length === 1 && [...variablesIn(last.node)].every((v) => v === main || variablesIn(g.defs[g.defs.length - 1].n).has(v))) {
          const was = g.defs[g.defs.length - 1].n;
          if (compare(was, last.node, null, domain, false) === 'no') { no(['Αυτός ο τύπος δεν είναι ίσος με τον προηγούμενο: ελέγξτε τις πράξεις.', 'This formula is not equal to the one before: check the algebra.']); continue; }
        }
        if (again === false && !own_.length && !values.size) { fresh = !g.given.size; g.defs = []; spots = []; }
        if (again && !own_.length) { g.defs[g.defs.length - 1] = { n: last.node, conds: g.defs[g.defs.length - 1].conds }; born.set(last.node, i); } else { g.defs.push({ n: last.node, conds: own_ }); born.set(last.node, i); }
        if (![...fns.keys()].some((q) => q !== call.name && !free.has(q)) && g.defs.length === 1) domain = own_; else if (g.defs.length > 1 && own_.length) domain = [];
        work = { fn: g, k: 0 };
        if (unknown(last.text)) unknownIn.add(last.node);
        g.given.clear();
        fns.set(call.name, g);
        marks.push(twice || fresh && !chosenBy(s) ? null : 'given');
        continue;
      }
      const z = s.sides[at].call!, fn = fns.get(z.name)!, exprs = s.sides.slice(0, upto).filter((q) => !q.call), others = s.sides.filter((q, m) => q.call && m !== at);
      if (others.some((q) => q.call!.k || q.call!.arg !== main) || exprs.some((q) => !q.node)) { marks.push(null); continue; }
      const formula = z.arg === main;
      const spot = formula ? null : node(z.arg);
      if (!formula && (asked || !spot || variablesIn(spot).has(main!))) { marks.push(null); continue; }
      if (spot) for (const v of variablesIn(spot)) letters.add(v);
      const put = (n: Node) => (spot ? fill(n, new Map([[main!, spot]])) : n);
      const truths = fn.defs.flatMap((d) => { const n = derive(d.n, z.k); return n ? [{ n: put(n), f: put(d.n), conds: d.conds }] : []; }).reverse();
      if (!truths.length) { marks.push(null); continue; }
      if (spot && fn.defs.length > 1 && fn.defs.every((d) => d.conds.length)) {
        const e = envs(values.size > 0)[0] ?? {}, x = ev(spot, e), inside = (d: { conds: Seg[] }, y: number) => d.conds.every((q) => holds(q, { ...e, [main!]: y }) === true), of = truths.filter((d) => (z.k ? inside(d, x - 1e-4) && inside(d, x + 1e-4) : inside(d, x)));
        const beside = z.k && !of.length ? truths.filter((d) => inside(d, x - 1e-4) || inside(d, x + 1e-4)) : [];
        if (beside.length === 2 && compare(beside[0].n, beside[1].n, null, [], false) === 'no' && ![...beside.flatMap((d) => [...variablesIn(d.n)])].length) { no(['Εκεί αλλάζει ο τύπος, και οι παράγωγοι από τις δύο πλευρές είναι διαφορετικές: η παράγωγος δεν υπάρχει.', 'The formula changes there, and the derivatives on the two sides are different: there is no derivative.']); continue; }
        const joined = beside.length === 2 && compare(beside[0].n, beside[1].n, null, [], false) === 'same' && compare(beside[0].f, beside[1].f, null, [], false) === 'same';
        if (!of.length && !joined) { marks.push(null); continue; }
        truths.splice(0, truths.length, ...(joined ? beside : of).map((d) => ({ ...d, conds: [] })));
      }
      // Only pieces are known, and the line does not say for which x it speaks: it has to hold on each of them.
      const pieces_ = !own_.length && fn.defs.length > 1 && fn.defs.every((d) => d.conds.length && born.get(d.n) !== i);
      work = { fn, k: z.k };
      if (spot && formula === false) spots.push(spot);
      const depends = fn.defs.some((d) => unknownIn.has(d.n)), says = (q: Side) => unknown(q.text) || !depends;
      // What was found for x > c says nothing about x < c.
      const mine = own_.length ? [] : fn.given.get(z.k) ?? [], below = fn.given.get(z.k - 1) ?? [], T = truths[0];
      let v: Verdict = 'ok', fixed = false;
      for (let m = 0; m < exprs.length; m++) {
        const n = exprs[m].node!, us = pieces_ ? truths.map((q) => against([q], n, conds)) : [against(truths, n, conds)], u_ = us.every((q) => q === us[0]) ? us[0] : 'part' as const;
        // «για κάθε x ≠ 2», with numbers only: right on one side of 2 is not enough.
        const u = u_ === 'part' && every_ && formula && !values.size && us.length === 1 && own_.every((q) => q.rels.join() === '≠') && ![n, T.n].some((q) => [...variablesIn(q)].some((v) => v !== main)) ? 'no' as const : u_;
        if (u === 'same') { if (formula) mine.push({ n, bad: false }); continue; }
        // f'(x) = 8x, so κ = 4: an equation for the letter, which its value satisfies.
        if (later.size) {
          const e2 = envs(false).map((e) => { const q = { ...e }; for (const [a, b] of later) q[a] = ev(b, e); return q; });
          const fits = e2.every((e) => XS.every((x) => { const p = { ...e, [main!]: x }, [a, b] = [ev(T.n, p), ev(n, p)]; return !Number.isFinite(a) || !Number.isFinite(b) || near(a, b, 1e-6); }));
          if (fits) { if (!formula) { open = { d: B('-', T.n, n), r: '=', bad: failed, f: T.f, conds: [...T.conds, ...conds] }; system.push(open.d); } fixed = true; continue; }
          if (formula && u === 'no' && ![...variablesIn(n)].some((q) => q !== main)) { v = null; break; }
        }
        const wide = variablesIn(T.n).size > 0, narrow = formula ? !variablesIn(n).has(main!) && variablesIn(T.n).has(main!) : ![...variablesIn(n)].some((q) => variablesIn(T.n).has(q)) && wide;
        // f'(x) = 2x − α = 0, f'(1) = 3: now it is an equation.
        // «f'(x) = 3x² − 3 και f''(x) = 6»: the second is a formula too, like the one beside it.
        const by = ss[0].sides, pair = j === 1 && ss.length === 2 && s.join !== 'iff' && s.sides.length === 2 && by.length === 2 && by[0].call?.arg === main && by[0].call.name === z.name && by[0].call.k === z.k - 1 && Boolean(by[1].node && variablesIn(by[1].node).has(main!));
        const alone = m === 0 && !mine.length && formula && !/^\s*0\s*$/.test(exprs[m].text) && (ss.length === 1 && s.join === 'line' || pair);
        if (formula && narrow && !/^\s*0\s*$/.test(exprs[m].text) && ss[j + 1]?.join !== 'iff' && rows[i + 1] === undefined && !own_.length && !every_ && u === 'no' && !alone && m === 0) { v = null; break; }
        if (depends && (told || !says(exprs[m]) && !spot)) { v = null; break; }

        const region = formula && u === 'no' && m === 0 && !values.size && (own_.length > 0 && own_.every((q) => !q.rels.includes('=')) || every_) && ss[j + 1]?.join !== 'iff';
        if (narrow && !alone && !region && m === exprs.length - 1 && u !== null) { open = { d: B('-', T.n, n), r: '=', bad: mine.some((q) => q.bad), f: T.f, conds: [...T.conds, ...conds] }; if (!formula) system.push(open.d); fixed = true; continue; }
        const heir = [...mine.filter((q) => q.bad).map((q) => q.n), ...below.filter((q) => q.bad).flatMap((q) => derive(q.n, 1) ?? [])].map(put);
        if (heir.some((q) => compare(q, n, null, conds, false) === 'same')) { v = 'follows'; if (formula) mine.push({ n, bad: true }); continue; }
        if (u !== 'no' || !formula && ([...variablesIn(spot!)].some((q) => !variablesIn(fn.defs[0].n).has(q)) || /^\s*\p{L}\d?\s*$/u.test(exprs[m].text) && wide || z.k === 0 && !wide && variablesIn(n).size > 0)) { v = null; loose ||= !formula; break; }
        v = 'wrong';
        if (depends && spot) seen.push(`${i} ${envs(false).slice(0, 3).map((e) => ev(T.n, e).toFixed(5)).join(' ')}`);
        no(!formula ? VALUE : m || mine.some((q) => !q.bad) ? SAME : NOT, !formula || m || mine.some((q) => !q.bad) ? undefined : named(fn.defs[fn.defs.length - 1].n, z.k, n));
        if (formula) mine.push({ n, bad: true });
        break;
      }
      if (!own_.length || !fn.given.has(z.k)) fn.given.set(z.k, mine);
      if (formula && v === 'ok') for (const q of others) if (!q.call!.k && !fns.has(q.call!.name)) fns.set(q.call!.name, { v: main!, defs: [{ n: T.n, conds: T.conds }], given: new Map() });
      if (v !== 'wrong') marks.push(v);
      if (eqs >= 0 && asked) { marks.push(null); continue; }
      if (eqs >= 0 && v !== null) {
        // f'(x) > 0, with where it holds beside it or after ⇔.
        const r = s.rels[eqs], b = s.sides[eqs + 1];
        if (s.sides.length !== eqs + 2 || !b.node || (r as string) === '∈') { marks.push(null); continue; }
        const d = B('-', T.n, b.node), where = [...T.conds, ...conds];
        let n = 0, bad = 0, fine = 0;
        for (const e of envs(values.size > 0)) { const was = bad; for (const x of XS) { const p = { ...e, [main!]: x }; if (!Number.isFinite(ev(T.f, p)) || where.some((q) => holds(q, p) === false)) continue; const q = rel(ev(d, p), r, 0); if (q === null) continue; n++; if (!q) bad++; } if (bad === was) fine++; }
        const always = formula && !own_.length && ss.length < 3 && ss[j + 1]?.join !== 'iff' && /(?:για\s+κάθε|for\s+(?:every|all))/u.test(t);
        if (always && n > 5 && bad) { if (!fine && !values.size) no(SIGN); else marks.push(null); continue; }
        if (n > 5 && !bad) { marks.push('ok'); if (formula) open = { d, r, bad: failed, f: T.f, conds: T.conds }; } else if (n > 5 && bad === n && conds.length && formula) no(SIGN);
        else { open = { d, r, bad: failed, f: T.f, conds: T.conds }; marks.push(ss[j + 1]?.join === 'iff' || !conds.length && ss.length === 1 && formula ? 'ok' : null); }
      } else if (!fixed && v === 'ok' && exprs.length === 0) marks.push(null);
    }
    if (!marks.length) return;
    // The derivative itself, worked out here and found equal: nobody else's comparison with the line above counts more.
    if (ss.every((s) => cond(s) || s.sides.some((z) => z.call && z.call.arg === main) && s.rels.every((q) => q === '=')) && ss.some((s) => s.sides.some((z) => z.call?.k)) && marks.every((q) => q === 'ok' || q === 'given')) again_.add(i + 1);
    const v = marks.includes('wrong') ? 'wrong' : marks.includes(null) ? null : marks.includes('follows') ? 'follows' : marks.includes('ok') ? 'ok' : 'given';
    out.set(i + 1, { v, say, slip });
  });

  function roots(d: Node, v: string, e: Env, f: Node | null = null, where: Seg[] = []): number[] {
    const at = (x: number) => ev(d, { ...e, [v]: x }), found: number[] = [];
    let a = -30.0173, fa = at(a);
    for (let b = a + 0.0937; b < 30.1; b += 0.0937) {
      const fb = at(b);
      if (Number.isFinite(fa) && Number.isFinite(fb) && fa * fb <= 0 && fa !== fb) {
        let [p, q, fp] = [a, b, fa];
        for (let k = 0; k < 60; k++) { const m = (p + q) / 2, fm = at(m); if (fp * fm <= 0) q = m; else { p = m; fp = fm; } }
        const r = (p + q) / 2, here = { ...e, [v]: r };
        if (Math.abs(at(r)) < 1e-6 && (!f || Number.isFinite(ev(f, here))) && where.every((s) => holds(s, here) !== false)) found.push(r);
      }
      a = b; fa = fb;
    }
    return found;
  }

  /* ---------- Beside what is already known ---------- */
  if (![...out.values()].some((o) => o.v === 'ok' || o.v === 'wrong')) return done(c);
  const last = new Map<number, number>();
  c.lines.forEach((l, k) => { if (/^(?:note|unsure|start)$/.test(l.status)) last.set(l.line, k); });
  // «Για α = 2», or a piece of |x − α|, compared by others with the line above as if it had to be equal to it.
  const first_ = c.lines.find((l) => l.line === c.first && l.status === 'wrong');
  if (c.first !== null && first_ && !asked && (again_.has(c.first) || out.get(c.first)?.v === 'ok' && domain.length > 0 && LOST.test(first_.say ?? '')) && /^(?:given|ok)$/.test(out.get(c.first)?.v ?? '') && /με την προηγούμενη|δεν προκύπτει|Η παράγωγος δεν|Χάθηκε λύση|solution was lost|before|does not follow|not the derivative/.test(first_.say ?? '') && (LOST.test(first_.say ?? '') || c.lines.every((l) => l.line !== c.first || l.status !== 'ok'))) {
    const from = c.first;
    c = { ...c, first: null, end: 'unknown', lines: c.lines.map((l) => (l.line >= from && /^(?:wrong|follows)$/.test(l.status) ? { line: l.line, text: l.text, status: 'unsure', say: L('Δεν μπορώ να ελέγξω αυτή τη γραμμή με βεβαιότητα.', 'I cannot check this line with certainty.') } : l)) };
    c.lines.forEach((l, k) => { if (l.line >= from && l.status === 'unsure') last.set(l.line, k); });
  }
  const last_ = new Map<number, number>(c.lines.map((l, k) => [l.line, k]));
  const settled = (l: StepLine) => c.first !== null && l.line >= c.first;
  let lines = c.lines.map((l, k): StepLine => {
    const o = out.get(l.line);
    // Others saw only that the line agrees with itself, or with the one above.
    if (o?.v === 'wrong' && !settled(l) && (l.status === 'ok' && last_.get(l.line) === k || l.status === 'care' && /^(?:Ισχύει, αλλά|It holds, but|True, but)/.test(l.say ?? ''))) return { line: l.line, text: l.text, status: 'wrong', say: L(...o.say!), ...(o.slip ? { slip: L(...o.slip) } : {}) };
    if (!o?.v || !last.has(l.line) || settled(l) || !/^(?:note|unsure|start)$/.test(l.status)) return l;
    if (o.v === 'wrong') return last.get(l.line) !== k ? l : { line: l.line, text: (typed[l.line - 1] ?? l.text).trim(), status: 'wrong', say: L(...o.say!), ...(o.slip ? { slip: L(...o.slip) } : {}) };
    return { line: l.line, text: l.text, status: o.v === 'given' ? 'start' : o.v };
  });
  const bad = lines.findIndex((l) => l.status === 'wrong');
  lines = lines.map((l, k) => (bad >= 0 && k > bad && l.status === 'ok' ? { line: l.line, text: l.text, status: 'follows' } : bad < 0 && l.status === 'follows' ? { line: l.line, text: l.text, status: 'unsure', say: L('Δεν μπορώ να ελέγξω αυτή τη γραμμή με βεβαιότητα.', 'I cannot check this line with certainty.') } : l));
  if (bad >= 0) return done({ ...c, lines, first: lines[bad].line, end: 'wrong' });
  // «Every step follows» only when nothing was passed over: a formula that others took as given, or a sentence with numbers in it.
  const left = lines.some((l, k) => l.status === 'unsure' || !out.get(l.line)?.v && l.status !== 'ok' && k > 0 && /[\d=\[(]|(?<!\p{L})(?:στο|στα)(?!\p{L})/u.test(l.text.replace(/(?<!\p{L})[fgh]\s*\(\s*x\s*\)/gu, '')));
  return done({ ...c, lines, end: left ? 'unknown' : c.end === 'going' || c.end === 'unknown' ? (/^(?:ok|note)$/.test(lines[lines.length - 1].status) ? 'done' : 'going') : c.end });
}
