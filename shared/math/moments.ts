import { clean } from './derived';
import { parseMath, variablesIn, type Node } from './equivalence';
import { near } from './facts';
import { fill } from './numbers';
import { B, D, N, ev } from './params';
import { UNITS } from './rates';
import type { StepCheck, StepLine } from './steps';
import { attempt, differ as differs, SPAN, whereOf, write, type Claim, type Rel, type Where } from './truth';

/**
 * Quantities with a formula of their own: x(t) = t³ − 6t² + 9t, E(x) = x(20 − x). Everything after the formula can be
 * worked out here: the velocity and the acceleration, E'(3), when the body stops, where the maximum is, a tangent, the
 * whole distance. A line is «ok» when all it says is true, and «wrong» only when something it says is false.
 */
type Lang = 'el' | 'en';
type Said = [string, string];
type Mark = 'ok' | 'given' | 'wrong' | null;
type R = '=' | '<' | '>' | '≤' | '≥' | '≠' | '∈' | '≅';
interface Fn { v: string; n: Node }
interface Seg { join: 'line' | 'iff' | 'imp' | 'or' | 'and' | 'word'; words: string; sides: string[]; rels: R[]; text: string; raw: string; sep: string }

const MATHS = 'ημ|συν|εφ|σφ|ln|log|sin|cos|tan|cot|exp|sqrt|abs|pi';
const IS_MATHS = new RegExp(`(?:${MATHS})$`);
const W = (s: string) => new RegExp(`(?<!\\p{L})(?:${s})(?!\\p{L})`, 'iu');
/** What the line says is chosen or given, not what follows. */
const GIVEN = W('έστω|δίνεται|δίνονται|αν|εάν|θέτω|θέτουμε|θεωρ\\p{L}*|let|given|if|suppose');
const WHEN = W('για|όταν|στο|στη|στην|στον|τη|την|στιγμή|με|όπου|for|when|at|where|with');
const THUS = W('άρα|δηλ|δηλαδή|οπότε|επομένως|συνεπώς|so|hence|thus|therefore|i\\.?e');
const ASKS = /[;?]\s*$|(?<!\p{L})(?:να\s+(?:βρ|υπολογ|δείξ|αποδείξ|προσδιορ|εξετ|γρ)\p{L}*|βρείτε|υπολογίστε|find|show that|how fast)(?!\p{L})/iu;
const MOST = /(?<!\p{L})(?:μέγιστ|μεγαλύτερ|maxim|greatest|largest|max(?!\p{L}))/iu, LEAST = /(?<!\p{L})(?:ελάχιστ|μικρότερ|minim|least|smallest|min(?!\p{L}))/iu;
const TOTAL = /(?<!\p{L})(?:ολικ|συνολικ|total)\p{L}*\s+(?:\p{L}+\s+){0,2}(?:διάστημα|διαστήμα|απόσταση|απόστασ|distance|διαδρομή)|(?<!\p{L})(?:διανύ|διένυσ|διήνυσ)|το\s+διάστημα/iu;

const folds = (n: Node): boolean => (n.k === 'fn' ? n.name === 'abs' || folds(n.a) : n.k === 'bin' ? folds(n.a) || folds(n.b) : n.k === 'neg' && folds(n.a));
/** «f⁻¹(x) = x ⇔ x = f(x)»: the inverse of f is not 1/f. What is said with it is left out. */
const inverseless = (t: string) => (/(?<!\p{L})[fghφ]\s*(?:⁻¹|\^\s*\{?\(?\s*[-−]\s*1\s*\)?\}?)\s*\(/u.test(t) ? t.split(/(?=⇔|⇒|=>|\\Leftrightarrow|\\Rightarrow)/).filter((p) => !/(?<!\p{L})[fghφ]\s*(?:⁻¹|\^\s*\{?\(?\s*[-−]\s*1\s*\)?\}?)\s*\(/u.test(p)).join('') || 'σημείωση' : t);
export function moments(c: StepCheck, text: string, lang: Lang): StepCheck {
  const typed = text.split('\n').slice(0, 40);
  const rows = typed.map((t) => clean(inverseless(t.slice(0, 400))).replace(/≈|≃|\\(?:approx|simeq|cong)(?![A-Za-z])/g, '≅').replace(/\\,|\\;/g, ' ').replace(/\\pi(?![a-z])/g, 'π').replace(/\\cup/g, '∪')
    .replace(/(?<!\p{L})[sSdD]_\s*\{?\s*(?:\\text\s*\{)?\s*(?:ολ|tot|συν)\p{L}*\s*\}{0,2}/gu, 'Σ').replace(/\\text\s*\{([^{}]*)\}/g, ' $1 ').replace(/\\(?:quad|qquad)/g, ' ')
    // t = (2 ± 4)/2: the two of them.
    .replace(/((?<!\p{L})\p{L}\d?\s*=\s*)([^=⇔⇒,;±\p{L}]*)±([^=⇔⇒,;±\p{L}]*)(?=$|[,;⇔⇒]|\s\p{L})/gu, '$1$2+$3 ή $1$2-$3')
    // xlnx, xημx.
    .replace(/(?<!\p{L})([a-zα-ω])(?=(?:ημ|συν|εφ|σφ|ln)\p{L}?(?!\p{L}))/gu, '$1·')
    // Τ and T, Ε and E: one letter on a page where both are typed.
    .replace(/(?<!\p{L})[ΑΒΕΖΙΚΜΝΡΤΥΧ](?=\d?\s*(?:'|\(|=))/gu, (q) => 'ABEZIKMNPTYX'['ΑΒΕΖΙΚΜΝΡΤΥΧ'.indexOf(q)])
    // «h(t) = 2 + 15t (m)»: the unit in brackets.
    .replace(/\(\s*(?:σε\s+)?(?:km\/h|m\/s²?|cm[²³]?(?:\/s)?|m[²³]?(?:\/s)?|m\s*,\s*s|s|sec|min|h|€|ευρώ)\s*\)/gu, ' '));
  const page = rows.join('\n');
  if (/∫|\\int|(?<!\p{L})lim|\\begin|\{[^}]*,[^}]*(?:αν|if|[<>≤≥])/u.test(page)) return c;
  if (!/(?<!\p{L})\p{L}\d?\s*'*\s*\(\s*[a-zα-ω]\s*\)\s*=/u.test(page)) return c;
  const L = (s: Said) => s[lang === 'el' ? 0 : 1];

  /* ---------- Functions of the page ---------- */
  const fns = new Map<string, Fn>(), values = new Map<string, number>(), dropped = new Set<string>();
  /** E = x·y and y = 20 − x: what is known of a letter without brackets. */
  const forms = new Map<string, Node>();
  const swap = (n: Node, a: string, b: string): Node => fill(n, new Map([[a, { k: 'var', name: b } as Node]]));
  /** x^x: a power this derivative does not know. */
  const odd = (n: Node): boolean => n.k === 'bin' ? n.op === '^' && variablesIn(n.b).size > 0 && variablesIn(n.a).size > 0 || odd(n.a) || odd(n.b) : (n.k === 'neg' || n.k === 'fn') && odd(n.a);
  const derive = (n: Node, v: string, k = 1): Node | null => odd(n) ? null : attempt(() => { let q = v === 'x' ? n : swap(swap(n, 'x', '_x'), v, 'x'); for (let i = 0; i < k; i++) q = D(q); return v === 'x' ? q : swap(swap(q, 'x', v), '_x', 'x'); });
  let main = /(?<!\p{L})\p{L}\d?\s*'*\s*\(\s*t\s*\)\s*=/u.test(page) ? 't' : [...page.matchAll(/(?<!\p{L})\p{L}\d?\s*'*\s*\(\s*([a-zα-ω])\s*\)\s*=/gu)][0]?.[1] ?? 'x';
  /** υ and α of a body whose position has a formula. */
  const PATH = ['x', 's', 'S', 'y', 'h', 'H', 'd'];
  const moves = (n = '') => { const p = PATH.filter((q) => fns.get(q + n)?.v === 't'); return p.length === 1 ? p[0] + n : null; };
  const speedy = /ταχύτητ|επιτάχυν|κινητ|κινείται|σώμα|σημείο|velocity|accelerat|speed|moves/iu.test(page);
  const known = (f: string): Fn | null => {
    if (fns.has(f)) return fns.get(f)!;
    const p = speedy && !dropped.has(f) ? moves(f.slice(1)) : null;
    if (!p) return null;
    const k = /^[υvu]\d?$/.test(f) ? 1 : /^[αaγ]\d?$/.test(f) ? 2 : 0, n = k ? derive(fns.get(p)!.n, 't', k) : null;
    return n ? { v: 't', n } : null;
  };

  const close = (s: string, i: number) => { let d = 0; for (; i < s.length; i++) { if (s[i] === '(') d++; if (s[i] === ')' && --d === 0) return i; } return -1; };
  const balanced = (s: string) => { let d = 0; for (const q of s) { if (q === '(') d++; if (q === ')' && --d < 0) return false; } return d === 0; };
  let depth = 0;
  /** A side as a formula in the letters that are left, with every function of the page put in. */
  const read = (from: string): Node | null => {
    if (depth > 6) return null;
    depth++;
    try {
      let s = ` ${from.replace(/\[/g, '(').replace(/\]/g, ')')} `;
      // x²(t), ημ²(t) stays.
      s = s.replace(/(\p{L}\d?)\s*([²³]|\^\s*\d)\s*\(\s*(t\d?|[a-zα-ω]\d?)\s*\)/gu, (z, f, k, v, at: number) => (known(f) && !IS_MATHS.test(s.slice(0, at) + f) ? `(${f}(${v}))${k}` : z));
      const parts = new Map<string, Node>();
      const keep = (n: Node) => { const k = `Ж${parts.size}`; parts.set(k, n); return ` (${k}) `; };
      for (let guard = 0; guard < 14; guard++) {
        const m = [...s.matchAll(/(\p{L}\d?|\))\s*('*)\s*\(|\)\s*('+)/gu)].find((q) => {
          if (q[3]) return true;
          if (q[1] === ')') return Boolean(q[2]);
          return !IS_MATHS.test(s.slice(0, q.index) + q[1]) && (q[2] || known(q[1]) && s.slice(s.indexOf('(', q.index)).length > 0) && !(q[1] === main && !q[2] && !fns.has(main));
        });
        if (!m) break;
        if (m[3] || m[1] === ')') {
          // (2t + 1)' and (2t + 1)'(t).
          const e = m.index;
          let i = e, d = 0;
          for (; i >= 0; i--) { if (s[i] === ')') d++; if (s[i] === '(' && --d === 0) break; }
          if (i < 0 || IS_MATHS.test(s.slice(0, i).trimEnd())) return null;
          const inner = read(fromParts(s.slice(i + 1, e), parts)), one = inner && [...variablesIn(inner)];
          if (!inner || !one || one.length > 1) return null;
          const n = derive(inner, one[0] ?? main, (m[3] ?? m[2]).length);
          if (!n) return null;
          s = `${s.slice(0, i)}${keep(n)}${s.slice(e + m[0].length - (m[1] === ')' ? 1 : 0))}`;
          continue;
        }
        const o = s.indexOf('(', m.index), e = close(s, o), fn = known(m[1]);
        if (e < 0 || !fn) return null;
        const inner = read(fromParts(s.slice(o + 1, e), parts));
        if (!inner) return null;
        const v = variablesIn(inner);
        // A product: υ(3 − 1) only when υ has no formula; here it is the value there.
        let n = derive(fn.n, fn.v, m[2].length);
        if (!n) return null;
        // E(t) with E given in r, and r(t) known.
        if (fn.v !== 't' && inner.k === 'var' && inner.name === 't' && fn.v !== inner.name) {
          const r = known(fn.v), whole = r && r.v === 't' ? fill(fn.n, new Map([[fn.v, r.n]])) : null;
          n = whole && derive(whole, 't', m[2].length);
          if (!n) return null;
        } else { if (v.size > 1) return null; n = fill(n, new Map([[fn.v, inner]])); }
        s = `${s.slice(0, m.index)}${keep(n)}${s.slice(e + 1)}`;
      }
      if (/'/.test(s)) {
        // x' alone.
        s = s.replace(/(?<!\p{L})(\p{L}\d?)\s*('+)/gu, (z, f, k) => { const fn = known(f), n = fn && derive(fn.n, fn.v, k.length); return n ? keep(n) : z; });
        if (/'/.test(s)) return null;
      }
      const n = attempt(() => parseMath(s.replace(/^[\s:.,;]+|[\s:.,;]+$/g, '')));
      if (!n) return null;
      const put = new Map<string, Node>();
      for (const v of variablesIn(n)) {
        if (parts.has(v)) continue;
        if (values.has(v)) put.set(v, N(values.get(v)!));
        else if (v !== main && fns.has(v) && forms.has(v)) put.set(v, fns.get(v)!.n);
      }
      return fill(fill(n, put), parts);
    } finally { depth--; }
  };
  const fromParts = (s: string, parts: Map<string, Node>) => s.replace(/Ж\d+/g, (k) => (parts.has(k) ? `(${write(parts.get(k)!)})` : k));
  const UNIT = /(?<=[\d)π²³])\s*(?:km\/h|m\/s(?:²|\^2)?|cm²\/s|cm³\/s|cm\/s|k?m[²³]?|cm[²³]?|sec|min|s|h|€|lt|L|°C?)\s*$|(?<=\S)\s+(?:km\/h|m\/s²?|cm²\/s|cm³\/s|cm\/s|m[²³]|cm[²³]?|km|m)\s*$/u;
  /** f(1) of a function nobody gave is not f times 1. */
  const strange = (s: string) => [...s.matchAll(/(?<!\p{L})(\p{L}\d?)\s*'*\s*\(/gu)].some((m) => !known(m[1]) && (/^[fghFGPQφ]$/.test(m[1]) || dropped.has(m[1])));
  const side = (s: string) => strange(s) ? null : /[\p{L}\d)²³]\s+\S+$/u.test(s) && UNIT.test(s) && read(s.replace(UNIT, '')) || read(s) || (UNIT.test(s) ? read(s.replace(UNIT, '')) : null);

  /* ---------- Reading a line ---------- */
  const segs = (t: string): Seg[] => {
    const out: Seg[] = [], s = t.replace(/(?:^\s*|(?<=[.;:,])\s+|\s{2,})[α-εa-e]\)\s+/gu, ' ; ').replace(UNITS, ' ').replace(/([<>≤≥]\s*\(*-?[\d.,/π()]*[\dπ]\)*)\s+(?=\p{L}\d?\s*'*\s*(?:\([^()]*\))?\s*[<>≤≥=])/gu, '$1 : ').replace(/(?<=[\d)πe²³])\s*(?:€|τ\.μ\.|τμ)(?!\p{L})/gu, ' ');
    let from = 0, words = '', join: Seg['join'] = 'line';
    const push = (to: number) => {
      let raw = s.slice(from, to);
      // «t³ + 2 (S σε m)»: a remark begins here.
      for (let d = 0, z = raw.length - 1; z >= 0 && !balanced(raw); z--) { if (raw[z] === ')') d++; if (raw[z] === '(' && --d < 0) { raw = raw.slice(0, z); break; } }
      const piece = raw.replace(/^[\s:.·,)]+|[\s:.,(]+$/g, (z) => z.replace(/[()]/g, (q) => (balanced(raw) ? q : '')).replace(/^[\s:.·,]+|[\s:.,]+$/g, ''));
      if (!/[=<>≤≥≠∈≅]/.test(piece)) { words += ` ${piece}`; return; }
      const bits = piece.split(/([=<>≤≥≠∈≅])/);
      out.push({ join, words, sides: bits.filter((_, i) => i % 2 === 0).map((b) => b.trim()), rels: bits.filter((_, i) => i % 2 === 1) as R[], text: piece, raw: s, sep: s[to] ?? '' });
      words = ''; join = 'word';
    };
    for (const m of s.matchAll(/⇔|⇒|;|:(?=\s)|,(?!\d)|(?<!\d),|\.\s+(?=\p{L})|(?<![\p{L}'\\_])(?!(?:ημ|συν|εφ|σφ|ln|log|sin|cos|tan|cot|exp|sqrt|pi)(?!\p{Ll}{3}))(?:\p{L}{2,}|[ηή](?=\s))/gu)) {
      const w = m[0];
      if (m.index < from) continue;
      if (/^\p{L}/u.test(w)) {
        if (/^(?:ημ|συν|εφ|σφ|ln)\p{L}$/u.test(w)) continue;
        // xy, πr: letters side by side.
        if (w.length < 4 && !/[άέήίόύώΐΰ]/u.test(w) && !/^(?:και|για|με|στο|στη|της|του|την|τη|τον|το|τα|των|τις|ως|προς|αν|να|δεν|που|από|η|ο|οι|σε|so|and|the|is|we|for|all|or|in|of|if|at|cm|dm|km|mm|kg|min|sec|max|ελ)$/u.test(w) && ([...w].includes(main) || [...w].every((q) => /[πe]/.test(q) || q === main || fns.has(q) || forms.has(q) || new RegExp(`(?<!\\p{L})${q}\\s*(?:=|\\(|')`, 'u').test(page)))) continue;
      }
      push(m.index);
      from = m.index + w.length;
      if (w === '⇔') join = 'iff'; else if (w === '⇒') join = 'imp';
      else if (/^(?:ή|η|or|είτε)$/u.test(w)) join = 'or';
      else if (/^(?:και|κι|and)$/u.test(w)) { join = 'and'; words += ` ${w}`; }
      else if (/^\p{L}/u.test(w)) { words += ` ${w}`; if (join === 'line') join = out.length ? 'word' : 'line'; }
      else if (out.length && join !== 'iff' && join !== 'imp') join = 'and';
    }
    push(s.length);
    if (words.trim() && out.length) out[out.length - 1].raw += `\n${words}`;
    return out;
  };

  /* ---------- Trying numbers ---------- */
  /** Where the variable lives: «t ≥ 0», «0 < x < 20», «t ∈ [0, 5]». */
  let low = main === 't' ? 0 : -Infinity, high = Infinity, lowIn = true, highIn = true;
  const live = (x: number) => (x > low || lowIn && near(x, low)) && (x < high || highIn && near(x, high));
  const XS = [0.13, 0.31, 0.77, 1.43, 2.19, 3.7, 6.3, 11.9, 17.3, 41.7, 96.1, -0.31, -0.77, -1.43, -2.19, -3.7, -6.3];
  const spots = () => { const w = high - low; return Number.isFinite(w) ? [0.03, 0.11, 0.23, 0.37, 0.49, 0.58, 0.71, 0.86, 0.95].map((k) => low + k * w) : XS.map((x) => (Number.isFinite(low) ? low + Math.abs(x) : Number.isFinite(high) ? high - Math.abs(x) : x)); };
  const same = (a: Node, b: Node, v: string, slack: number): boolean | null => {
    let n = 0, bad = 0;
    for (const x of v === main ? spots() : XS) {
      const [p, q] = [ev(a, { [v]: x }), ev(b, { [v]: x })];
      if (!Number.isFinite(p) || !Number.isFinite(q) || Math.abs(p) > 1e12) continue;
      n++;
      if (!near(p, q, 1e-7) && Math.abs(p - q) > 1e-9 && Math.abs(p - q) > slack * Math.max(Math.abs(p), 1e-3)) bad++;
    }
    return n < 4 ? null : !bad;
  };
  const places = (s: string) => Math.max(0, ...[...s.matchAll(/\d[.,](\d+)/g)].map((m) => m[1].length));
  /** Two numbers: the same, the same after rounding (null: cannot be told), or different. */
  const equal = (a: Node, b: Node, text: string, rough: boolean): boolean | null => {
    const [p, q] = [ev(a, {}), ev(b, {})], d = Math.abs(p - q);
    if (!Number.isFinite(p) || !Number.isFinite(q)) return null;
    if (near(p, q, 1e-8) || d < 1e-9) return true;
    const dp = places(text);
    if (dp && d <= 0.6 * 10 ** -dp || rough && d <= Math.max(0.6 * 10 ** -dp, 0.004 * Math.abs(p))) return true;
    // 1.200 €, and numbers rounded on the way.
    if (/\d\.\d{3}(?!\d)/.test(text) || (rough || dp) && d <= 0.03 * Math.max(Math.abs(p), Math.abs(q))) return null;
    return false;
  };

  /* ---------- What a line may say ---------- */
  const DERIVATIVE: Said = ['Η παράγωγος δεν είναι αυτή.', 'That is not the derivative.'], FORM: Said = ['Αυτή η μορφή δεν είναι ίση με την προηγούμενη: ελέγξτε τις πράξεις.', 'This form is not equal to the one before it: check the algebra.'];
  const VALUE: Said = ['Η τιμή δεν βγαίνει αυτή: βάλτε ξανά τον αριθμό στον τύπο.', 'This is not the value: put the number into the formula again.'], ROOT: Said = ['Αυτή η τιμή δεν επαληθεύει την εξίσωση που λύνετε.', 'This value does not satisfy the equation you are solving.'];
  const LOSTONE: Said = ['Λείπει μια λύση της εξίσωσης.', 'A solution of the equation is missing.'], SIGNS: Said = ['Το πρόσημο δεν είναι αυτό: δοκιμάστε μια τιμή μέσα από το διάστημα.', 'The sign is not this one: try a value from inside the interval.'];
  const PUT: Said = ['Αυτό δεν προκύπτει από τις σχέσεις που γράψατε παραπάνω: λύστε και αντικαταστήστε ξανά.', 'This does not follow from the relations above: solve and substitute again.'];
  const EXTREME: Said = ['Εδώ η συνάρτηση δεν έχει τέτοιο ακρότατο: δείτε πώς αλλάζει το πρόσημο της παραγώγου.', 'The function has no such extreme value here: look at how the sign of the derivative changes.'];
  const PATHS: Said = ['Το ολικό διάστημα δεν είναι αυτό: όταν το κινητό αλλάζει φορά, προσθέτουμε τα μήκη κάθε διαδρομής με θετικό πρόσημο.', 'This is not the whole distance: when the body turns back, the lengths of all the parts are added as positive numbers.'];
  const AXIS: Said = ['Η εφαπτομένη δεν τέμνει τον άξονα εκεί: λύστε ξανά την εξίσωση.', 'The tangent does not meet the axis there: solve the equation again.'];
  let touched: { d: Node; a: string } | null = null, cut: string | null = null;
  const ROUND: Said = ['Η περίμετρος του ορθογωνίου έχει δύο φορές κάθε πλευρά: $2x+2y$.', 'The perimeter of a rectangle has each side twice: $2x+2y$.'];
  const TUBE: Said = ['Ο όγκος του κυλίνδρου είναι $πr^2h$, χωρίς το $\\frac{1}{3}$.', 'The volume of a cylinder is $πr^2h$, without $\\frac{1}{3}$.'], PEAK: Said = ['Ο όγκος του κώνου είναι $\\frac{1}{3}πr^2h$.', 'The volume of a cone is $\\frac{1}{3}πr^2h$.'];
  const NOTRATE: Said = ['Αυτή είναι η τιμή του μεγέθους εκείνη τη στιγμή. Ο ρυθμός μεταβολής είναι η παράγωγός του.', 'This is the value of the quantity at that moment. Its rate of change is the derivative.'];
  const MOMENT: Said = ['Αυτός ο αριθμός είναι η τιμή του μεγέθους και όχι η στιγμή: στην παράγωγο μπαίνει η στιγμή που βρήκατε.', 'This number is the value of the quantity, not the moment: the derivative takes the moment you found.'];
  const OUTSIDE: Said = ['Αυτή η τιμή είναι έξω από το πεδίο ορισμού του προβλήματος.', 'This value lies outside the domain of the problem.'];
  const ENDS: Said = ['Υπάρχει μεγαλύτερη ή μικρότερη τιμή αλλού στο διάστημα: συγκρίνετε και με τα άκρα του.', 'There is a greater or smaller value elsewhere in the interval: compare with its ends too.'];
  const TURNS: Said = ['Εκεί η ταχύτητα αλλάζει πρόσημο, άρα το κινητό αλλάζει φορά.', 'The velocity changes sign there, so the direction changes.'];
  const STAYS: Said = ['Η ταχύτητα μηδενίζεται αλλά δεν αλλάζει πρόσημο εκεί, άρα η φορά μένει ίδια.', 'The velocity does not change sign there, so the direction stays the same.'];
  const SPEED: Said = ['Το μέτρο της ταχύτητας μεγαλώνει μόνο όταν ταχύτητα και επιτάχυνση έχουν το ίδιο πρόσημο.', 'The speed grows only when velocity and acceleration have the same sign.'];
  const WAY: Said = ['Το πρόσημο της ταχύτητας εκείνη τη στιγμή δείχνει την αντίθετη κατεύθυνση.', 'The sign of the velocity at that moment shows the opposite direction.'];
  const WAYS: Said = ['Το πρόσημο της παραγώγου δείχνει το αντίθετο: θετική σημαίνει ότι αυξάνεται, αρνητική ότι μειώνεται.', 'The sign of the derivative says the opposite: positive means it increases, negative that it decreases.'];
  const solutions: Array<{ n: Node; is: number; at: number[] }> = [];
  let openText = '', tail = '';
  const TANGENT: Said = ['Αυτή η ευθεία δεν εφάπτεται στη γραφική παράσταση: ελέγξτε το σημείο και την κλίση.', 'This line is not tangent to the curve: check the point and the slope.'];

  const THEN: Said = ['Για την τιμή που βρήκατε βγαίνει άλλος αριθμός: βάλτε την ξανά στη σχέση που γράψατε παραπάνω.', 'The value you found gives another number: put it again into the relation above.'];
  const GROUND: Said = ['Στο έδαφος μηδενίζεται το ύψος και όχι η ταχύτητα. Η ταχύτητα μηδενίζεται στο ψηλότερο σημείο.', 'On the ground the height is zero, not the velocity. The velocity is zero at the highest point.'];
  const STOPS: Said = ['Ένα κινητό σταματά όταν μηδενίζεται η ταχύτητά του και όχι η επιτάχυνση.', 'A body stops when its velocity is zero, not its acceleration.'];
  const STEEP: Said = ['Η κλίση της εφαπτομένης είναι η παράγωγος: εδώ χρειάζεται $f\'(x_0)$ και όχι $f(x_0)$.', 'The slope of the tangent is the derivative: here $f\'(x_0)$ is needed, not $f(x_0)$.'];
  const SLOPES: Said = ['Αυτή δεν είναι η κλίση που χρειάζεται: παράλληλες ευθείες έχουν ίσες κλίσεις και κάθετες έχουν γινόμενο κλίσεων $-1$.', 'This is not the slope needed: parallel lines have equal slopes, and for perpendicular ones the product of the slopes is $-1$.'];
  const ANGLE: Said = ['Αυτή η γωνία δεν έχει τέτοια εφαπτομένη: όταν $εφω<0$, η γωνία είναι αμβλεία.', 'This angle has another tangent: when $\\tan ω<0$ the angle is obtuse.'];
  /** The one root found last, for what is worked out from it. */
  let found: number | null = null, roughly = false;

  const out = new Map<number, { v: Mark; say?: Said; sure?: boolean; chain?: boolean }>();
  let failed = false, say_: Said | null = null;
  /** The equation or inequality being solved. */
  let open: { w: Where; v: string; d: Node | null; eq: boolean } | null = null;
  /** The function whose derivative was looked at last. */
  let work: Fn | null = null;
  let ends: [number, number] | null = null;
  const relations: Array<{ n: Node; row: number }> = [];
  /** The moment named last: t₀ = 3. */
  const tangents: Node[] = [];

  /** The region of a relation in one letter, the functions written out. */
  const region = (ss: Seg[], v: string): Where | null => {
    const any: Claim[] = [];
    for (const s of ss) {
      const ns = s.sides.map(side);
      if (ns.some((n) => !n || [...variablesIn(n)].some((q) => q !== v)) || s.rels.some((r) => r === '∈' || r === '≠')) return null;
      any.push({ sides: ns.map((n) => write(n!)), rels: s.rels.map((r) => ({ '≤': '<=', '≥': '>=', '≅': '=' } as Record<string, Rel>)[r] ?? r as Rel) });
    }
    return attempt(() => whereOf(any, v));
  };
  const within = (w: Where, v = main): Where => v !== main && !(/^.\d$/.test(v) && v[0] === main) ? w : ({ ...w, at: (x) => w.at(x) && live(x), edges: [...w.edges, ...[low, high].filter(Number.isFinite)] });
  /** Far out e^(−x) is only nearly 0: nothing is decided there. */
  const FAR = /e\s*\^|exp|\d\s*\^\s*[({]?\s*-?[a-z]|[ˣ]/u.test(page) ? 25 : Infinity;
  const near_ = (w: Where): Where => (FAR === Infinity ? w : { ...w, edges: w.edges.filter((e) => Math.abs(e) <= FAR) });
  const differ = (a: Where, b: Where) => differs(near_(a), near_(b));
  /** A letter the functions of the page depend on, or a value of it (x₀): only there is it known what an equation says. */
  const ours = (v: string) => v === main || /\d$/.test(v) && v[0] === main && !fns.has(v) || [...fns.values()].some((f) => f.v === v);
  const inner = (x: number) => x > low + 1e-9 && x < high - 1e-9;

  /** «t ≥ 0», «0 < x < 20», «t ∈ [0, 5]» in a question, or next to a formula. */
  const bounds = (t: string) => {
    const v = main, NUM = String.raw`(-?\s*(?:\d+(?:[.,]\d+)?\s*[·*]?\s*)?(?:π|√\s*\d+)?(?:\s*/\s*\d+)?|\(*-?\(?[\dπ.,]+\)?/\(?\d+\)*)`;
    const val = (s: string) => { const n = /∞/.test(s) || !/[\dπ]/.test(s) ? null : attempt(() => parseMath(s.trim())); return n && !variablesIn(n).size ? ev(n, {}) : NaN; };
    for (const m of t.matchAll(new RegExp(String.raw`(?<!\p{L})${v}\s*∈\s*([[(])\s*([^,;\]()[]+)\s*[,;]\s*([^,;\])[(]+)\s*([\])])`, 'gu'))) { const [a, b] = [val(m[2]), val(m[3])]; if (Number.isFinite(a)) { low = a; lowIn = m[1] === '['; } if (Number.isFinite(b)) { high = b; highIn = m[4] === ']'; } }
    for (const m of t.matchAll(new RegExp(String.raw`(?<![\d+·*/)-]\s*|\p{L})${NUM}\s*([<≤])\s*${v}\s*([<≤])\s*${NUM}(?![\p{L}\d(]|[.,]\d|\s*[/·*+^-])`, 'gu'))) { const [a, b] = [val(m[1]), val(m[4])]; if (Number.isFinite(a) && Number.isFinite(b) && a < b) { low = a; high = b; lowIn = m[2] === '≤'; highIn = m[3] === '≤'; } }
    for (const m of t.matchAll(new RegExp(String.raw`(?<![\p{L}\d<≤+·*/-]\s*)${v}\s*([>≥])\s*0(?![\d.,])`, 'gu'))) { low = 0; lowIn = m[1] === '≥'; }
  };

  typed.forEach((_z, i) => {
    // «= 100(2συνθ − 1)(συνθ + 1)»: the line before goes on.
    const goes = /^\s*=(?![=>])/.test(rows[i]) && i > 0 && Boolean(tail);
    if (goes) rows[i] = `${tail} ${rows[i].trim()}`;
    const t = rows[i], asks = ASKS.test(t), question = i === 0 || asks && i < 3, given = question || GIVEN.test(t);
    // f([−1, 1]) = [−2, 2]: the image of an interval.
    if (/\p{L}\s*'*\s*\(\s*[[(][^()[\]]*[,;]/u.test(t)) { out.set(i, { v: null }); return; }
    // x = 2κπ + π/6: infinitely many.
    if (/(?<!\p{L})[κk]\s*[·*]?\s*π(?!\p{L})/u.test(t)) { out.set(i, { v: null }); tail = ''; return; }
    const ss = segs(t);
    const last_side = ss[ss.length - 1];
    tail = last_side && last_side.rels[last_side.rels.length - 1] === '=' ? last_side.sides[last_side.sides.length - 1] : '';
    if (!question && !fns.size && i < 4) bounds(t);
    if (question) { bounds(t); const on = low === (main === 't' ? 0 : -Infinity) && high === Infinity && /(?<!\p{L})(?:στο|on|in)\s+(?:(?:διάστημα|κλειστό|interval|the)\s+)*([[(])\s*([^,;()[\]]+)\s*[,;]\s*([^,;()[\]]+)\s*([\])])/iu.exec(t); if (on && fs1(t)) bounds(`${main} ∈ ${on[1]}${on[2]}, ${on[3]}${on[4]}`); const m = /(?:από|στο|κατά|from|between)[^.;]{0,40}?t\d?\s*=\s*(\d+(?:[.,]\d+)?)[^.;]{0,24}?(?:έως|μέχρι|ως|και|to|until|and)[^.;]{0,16}?t\d?\s*=\s*(\d+(?:[.,]\d+)?)/iu.exec(t) ?? /διάστημα\s*\[\s*(\d+(?:[.,]\d+)?)\s*[,;]\s*(\d+(?:[.,]\d+)?)\s*\]/iu.exec(t) ?? /(?:πρώτα|πρώτων|first)\s+(\d+)()\s*(?:s|sec|δευτ|min|λεπτ|ώρ)/iu.exec(t); if (m) ends = m[2] ? [Number(m[1].replace(',', '.')), Number(m[2].replace(',', '.'))] : [0, Number(m[1])]; else if (Number.isFinite(low) && Number.isFinite(high) && main === 't') ends = [low, high]; }
    // «E(θ) = 50ημθ, θ ∈ (0, π)».
    if (!question && ss.some((s) => /^\s*\p{L}\d?\s*\(\s*[a-zα-ω]\s*\)\s*$/u.test(s.sides[0]))) for (let k = ss.length; k--; ) if (ss[k].rels.length === 1 && ss[k].rels[0] === '∈' && ss[k].sides[0].trim() === main && !/^\s*(?:για|for)/iu.test(ss[k].words)) { bounds(t); ss.splice(k, 1); }
    const marks: Mark[] = [];
    let say: Said | undefined;
    const free: boolean[] = [];
    const put = (v: Mark, s?: Said, plain = false) => { if (failed) return; if (v === 'wrong' && question) v = null; free[marks.length] = plain; marks.push(v); if (v === 'wrong') { failed = true; say = s; } };
    /** «Για t = 4: …». */
    let here: number | null = null, part = false;
    for (let k = 0; k < ss.length && !failed; k++) {
      const s = ss[k];
      // The tangent at a point α, and where it meets the axes.
      const touch = touching(s, t);
      if (touch) { put(touch.v, touch.say); continue; }
      const call = /^\s*(\p{L}\d?)\s*('*)\s*\(\s*([a-zα-ω])\s*\)\s*$/u.exec(s.sides[0]), bare = /^\s*(\p{L}\d?)\s*$/u.exec(s.sides[0]);
      if (s.rels.every((r) => /[<>≤≥]/.test(r)) && s.sides.some((q) => q.replace(/[|\s]/g, '') === main) && s.sides.every((q) => q.replace(/[|\s]/g, '') === main || !/\p{L}\d?\s*'*\s*\(/u.test(q))) part = true;
      // On a part of the domain: a formula of its own.
      if (part && call && fns.has(call[1]) && (!call[2] || /\||abs/.test(write(fns.get(call[1])!.n)))) { put(null); break; }
      // A formula: x(t) = …, y = 20 − x.
      if (s.rels.every((r) => r === '=' || r === '≅') && call && !call[2] && !IS_MATHS.test(call[1]) && call[1] !== call[3] && (!fns.has(call[1]) || given) && !dropped.has(call[1])) {
        const own = !given && known(call[1]);
        if (!own) {
          const from = s.sides.slice(1).map(side), n = from.find((q) => q && [...variablesIn(q)].join() === call[3]);
          // On a part of the domain only, or twice: not one formula.
          const next = ss[k + 1];
          if (next && W('αν|εάν|if').test(next.words) || fns.has(call[1]) && given && n) { dropped.add(call[1]); fns.delete(call[1]); put(null); continue; }
          const form = forms.get(call[1]);
          if (n) {
            // The perimeter of a rectangle is 2x + 2y: a side counted once.
            const other = [...fns].filter(([k, f]) => forms.has(k) && f.v === call[3] && /^[yαβab]$/.test(k));
            if (!given && /^[ΠPL]$/.test(call[1]) && other.length === 1 && /ορθογ[ωώ]νι|rectang/iu.test(page) && /περίμετρ|perimeter/iu.test(page) && !/τρ[ιί]γων|τοίχ|ποτάμ|ημικ[υύ]κλ|κόστος|triang|wall|river/iu.test(page)) {
              const x: Node = { k: 'var', name: call[3] }, y = other[0][1].n;
              if ([[1, 1], [1, 2], [2, 1]].some(([p, q]) => same(n, B('+', B('*', N(p), x), B('*', N(q), y)), call[3], 0))) { put('wrong', ROUND); break; }
            }
            // «ο όγκος του κυλίνδρου» as ⅓πr²h, and of the cone as πr²h.
            const solid = [...page.matchAll(/(?:όγκ|volume)\p{L}*\s+(?:(?:του|of|a|the)\s+)*(κυλίνδρ|κώνου|cylinder|cone)/giu)].map((m) => /^(?:κυλ|cyl)/i.test(m[1])), tall = [...fns].filter(([k, f]) => forms.has(k) && f.v === call[3] && /^[hυy]$/.test(k));
            if (!given && call[1] === 'V' && solid.length && solid.every((q) => q === solid[0]) && tall.length === 1 && /^[rρRx]$/.test(call[3])) {
              const x: Node = { k: 'var', name: call[3] }, body = B('*', B('*', N(Math.PI), B('*', x, x)), tall[0][1].n), third = B('/', body, N(3));
              if (same(n, solid[0] ? third : body, call[3], 0)) { put('wrong', solid[0] ? TUBE : PEAK); break; }
            }
            fns.set(call[1], { v: call[3], n });
            if (!work && !/^[xy]$/.test(call[1])) work = fns.get(call[1])!;
            // E = x·y and y = 20 − x above: the same quantity.
            if (form && !given) { const f = into(form, call[3]); if (f) { const ok = same(f, n, call[3], 0); put(ok === null ? null : ok ? 'ok' : 'wrong', PUT); if (failed) break; } }
            for (let j = 1; j < from.length; j++) { const [a, b] = [from[j - 1], from[j]]; if (!a || !b) { put(null); continue; } const ok = same(a, b, call[3], 0); put(ok === null ? null : ok ? 'ok' : 'wrong', FORM); if (failed) break; }
            put('given', undefined, from.length > 1);
          } else { if (from.some((q) => q && variablesIn(q).size > 1 && !variablesIn(q).has('y'))) dropped.add(call[1]); put(null); }
          continue;
        }
      }
      const straight = bare?.[1] === 'y' && main === 'x' && !question && /εφαπτ|tangent/iu.test(page) && s.sides.length === 2 && [...variablesIn(side(s.sides[1]) ?? N(0))].join() === 'x';
      if (s.rels.length && s.rels.every((r) => r === '=') && bare && !straight && bare[1] !== main && !/^[eπ]$/.test(bare[1])) {
        const from = s.sides.slice(1).map(side), last = from[from.length - 1], v = last && [...variablesIn(last)];
        // y = 20 − x after 2x + 2y = 40.
        const last_ = relations[relations.length - 1], rel = last_ && i - last_.row < 2 && !/'/.test(rows.slice(0, i + 1).join('\n')) && (({ n }) => { const w = variablesIn(n); return w.has(bare[1]) && w.size === 2 && v?.length === 1 && w.has(v[0]); })(last_) ? last_.n : null;
        if (last && v?.length === 1 && !given && rel) {
          const q = fill(rel, new Map([[bare[1], last]])), zero = [0.7, 1.9, 3.1, 4.3].map((x) => ev(q, { [v[0]]: x })).filter(Number.isFinite);
          const ok = zero.length > 2 && zero.every((z) => Math.abs(z) < 1e-7), no = zero.length > 2 && zero.every((z) => Math.abs(z) > 1e-6);
          put(ok ? 'ok' : no ? 'wrong' : null, PUT);
          if (failed) break;
          if (ok && !fns.has(bare[1])) { const whole = v[0] === main ? last : into(last, main); if (whole) { fns.set(bare[1], { v: main, n: whole }); forms.set(bare[1], whole); } }
          continue;
        }
        // «παράλληλη στην ευθεία y = 2x + 1».
        if (bare[1] === 'y' && from.length === 1 && last && /(?<!\p{L})(?:ευθεία|ευθείας|line)(?!\p{L})/iu.test(s.words) && /εφαπτ|tangent/iu.test(page)) { put('given'); continue; }
        if (/^t\d$/.test(bare[1]) && last && !v?.length) { if (!values.has(bare[1])) values.set(bare[1], ev(last, {})); put('given'); if (WHEN.test(s.words)) here = ev(last, {}); continue; }
        if (from.every(Boolean) && v && v.length === 1 && v[0] === main && !fns.has(bare[1])) {
          for (let j = 1; j < from.length; j++) { const ok = same(from[j - 1]!, from[j]!, main, 0); if (ok === false && [...variablesIn(from[j - 1]!)].every((q) => q === main)) { put('wrong', FORM); break; } }
          if (failed) break;
          fns.set(bare[1], { v: main, n: last! }); forms.set(bare[1], last!); put('given'); continue;
        }
        // V = (4/3)πr³ where r(t) = 3 + t/2.
        if (from.length === 1 && last && v?.length === 1 && v[0] !== main && fns.get(v[0])?.v === main && !fns.has(bare[1]) && !dropped.has(bare[1])) { const n = into(last, main); if (n) { fns.set(bare[1], { v: main, n }); forms.set(bare[1], n); put('given'); continue; } }
        if (from[0] && variablesIn(from[0]).size > 1 && !forms.has(bare[1])) { forms.set(bare[1], from[0]); put('given'); if (from.length === 1) continue; }
        // The whole distance.
        if (!asks && from.length && last && !v?.length && TOTAL.test(page) && /^[sSdDΣ]$/.test(bare[1]) && !fns.has(bare[1])) {
          const p = moves(), e = ends;
          for (let j = 1; j < from.length; j++) { const [a, b] = [from[j - 1], from[j]]; if (a && b && !variablesIn(a).size) { const ok = equal(a, b, s.text, false); put(ok === null ? null : ok ? 'ok' : 'wrong', VALUE); if (failed) break; } }
          if (failed) break;
          const whole = p && e ? length(fns.get(p)!.n, e[0], e[1]) : null, got = ev(last, {});
          if (whole === null || !W('ολικ\\p{L}*|συνολικ\\p{L}*|total|S|Σ').test(t)) put(null); else put(near(whole, got, 1e-3) ? 'ok' : near(Math.abs(ev(fns.get(p!)!.n, { t: e![1] }) - ev(fns.get(p!)!.n, { t: e![0] })), Math.abs(got), 1e-6) ? 'wrong' : /(?:διάστημα|απόσταση|distance)\s*(?:είναι|is|:)?\s*[SΣsd]\s*=/u.test(t) && !places(t) && !/√|≅/.test(t) && !/στο\s+[[(]|από\s+t|για\s+\d/u.test(t) ? 'wrong' : null, PATHS);
          continue;
        }
      }
      // Δ = 9 − 8 = 1, of the equation above.
      if (bare && bare[1] === 'Δ' && !s.sides.slice(1).some((q) => { const n = side(q); return !n || variablesIn(n).size > 0; })) {
        const of = s.sides.slice(1).map((q) => side(q)!), e = open?.d, z = (x: number) => ev(e!, { [open!.v]: x });
        let ok: Mark = null;
        // Δ = 36 − 40 = −4 < 0: the last one is a comparison.
        let last = 0;
        for (let j = 1; j < of.length; j++) { const r = s.rels[j]; if (/[<>≤≥]/.test(r)) { const [p, q] = [ev(of[j - 1], {}), ev(of[j], {})]; if (r === '<' ? p >= q : r === '>' ? p <= q : r === '≤' ? p > q : p < q) ok = 'wrong'; continue; } if (equal(of[j - 1], of[j], s.text, false) === false) ok = 'wrong'; last = j; }
        if (!ok && e) { const c0 = z(0), a = (z(1) + z(-1)) / 2 - c0, b = z(1) - z(-1); if (near(z(3), 9 * a + 1.5 * b + c0, 1e-8) && Math.abs(a) > 1e-9) { const q = b * b / 4 - 4 * a * c0; if (near(q, ev(of[last], {}), 1e-8)) ok = 'ok'; } }
        put(ok, VALUE);
        continue;
      }
      const ns = s.sides.map(side), used = [...new Set(ns.flatMap((n) => (n ? [...variablesIn(n)] : ['?'])))];
      // 2x + 2y = 40.
      if (s.rels.length === 1 && s.rels[0] === '=' && used.length === 2 && !used.includes('?') && !/'/.test(s.text)) {
        const line = tangency(s, ns as Node[], t, given);
        if (line) { put(line.v, line.say); continue; }
        relations.push({ n: B('-', ns[0]!, ns[1]!), row: i }); put('given'); continue;
      }
      // «Για t = 1: υ₁ = 2 m/s».
      if (here !== null && bare && known(bare[1]) && ns.slice(1).every((n) => n && !variablesIn(n).size) && s.rels.every((r) => r === '=' || r === '≅')) {
        const at = N(ev(known(bare[1])!.n, { [main]: here }));
        for (let j = 1; j < ns.length && !failed; j++) { const ok = equal(j === 1 ? at : ns[j - 1]!, ns[j]!, s.text, s.rels[j - 1] === '≅'); put(ok === null ? null : ok ? 'ok' : 'wrong', VALUE); }
        continue;
      }
      // «Το ύψος τότε είναι h = 64/16 = 4»: h is 64/x², and x was found just above.
      if (here === null && found !== null && bare && !given && forms.has(bare[1]) && fns.get(bare[1])?.v === main && ns.slice(1).every((n) => n && !variablesIn(n).size) && s.rels.every((r) => r === '=' || r === '≅')) {
        const at = N(ev(fns.get(bare[1])!.n, { [main]: found })), rough = s.rels.includes('≅') || roughly;
        let ok: boolean | null = true;
        for (let j = 1; j < ns.length; j++) { const q = equal(j === 1 ? at : ns[j - 1]!, ns[j]!, s.text, rough); ok = q === false ? false : q && ok; if (ok === false) break; }
        put(ok === null ? null : ok ? 'ok' : MOST.test(page) || LEAST.test(page) ? 'wrong' : null, THEN);
        continue;
      }
      // 4t³ − 16t = 4t(t² − 4): the derivative above, in another form.
      if (ss.length === 1 && !given && !s.words.trim() && s.rels.length === 1 && s.rels[0] === '=' && used.join() === main && ns.every((n) => n && variablesIn(n).size) && /^[^+-]*\(.*\)[²³]?$/.test(s.sides[1]) && [...fns.values()].some((f) => { if (f.v !== main) return false; const d = derive(f.n, main), e = d && derive(d, main); return [d, e].some((n) => n && same(n, ns[0]!, main, 0)); })) {
        const ok = same(ns[0]!, ns[1]!, main, 0);
        put(ok === null ? null : ok ? 'ok' : 'wrong', FORM);
        continue;
      }
      if (used.includes('?') || used.length > 1) { put(null); continue; }
      const v = used[0] ?? main;
      if (used.length && !ours(v)) { put(null); continue; }
      // Numbers only: E'(3) = 20 − 8 = 12.
      if (!used.length) {
        const calls = /\p{L}\d?\s*'*\s*\(/u.test(s.text.replace(new RegExp(`(?:${MATHS})\\s*\\(`, 'g'), '('));
        if (!calls) { let all: boolean | null = true; for (let j = 1; j < ns.length; j++) { const r = s.rels[j - 1], ok = r === '=' ? equal(ns[j - 1]!, ns[j]!, s.text, false) : r === '≅' ? equal(ns[j - 1]!, ns[j]!, s.text, true) : null; if (!ok) all = null; } put(all ? 'ok' : null); continue; }
        const at = /^\s*(\p{L}\d?)\s*('?)\s*\(([^()]*)\)\s*$/u.exec(s.sides[0]), fn = at && fns.get(at[1]), arg = at && side(at[3]), x = arg && !variablesIn(arg).size ? ev(arg, {}) : NaN;
        if (at && fn && fn.v === main && Number.isFinite(x) && !given) {
          const d = derive(fn.n, fn.v), slope = d ? ev(d, { [fn.v]: x }) : NaN, named = new RegExp(`ρυθμ[^.;\\n]{0,40}(?<!\\p{L})${at[1]}\\s*\\(\\s*${main}|(?<!\\p{L})${at[1]}\\s*\\(\\s*${main}\\s*\\)[^.;,\\n]{0,30}ρυθμ`, 'u');
          if (!at[2] && /(?<!\p{L})ρυθμ|rate of/iu.test(ss.slice(0, k + 1).map((q) => q.words).join(' ')) && /(?<!\p{L})ρυθμ|rate/iu.test(rows.slice(0, 2).join(' ')) && !named.test(page) && Number.isFinite(slope) && !near(slope, ev(fn.n, { [fn.v]: x }), 1e-6)) { put('wrong', NOTRATE); break; }
          // «όταν το εμβαδόν είναι 21»: t² + 4t = 21 gave t = 3, and then E'(21).
          if (at[2] && Number.isFinite(slope) && solutions.some((q) => near(q.is, x, 1e-9) && !q.at.some((z) => near(z, x, 1e-6)) && same(q.n, fn.n, main, 0) && !q.at.some((z) => new RegExp(`'\\s*\\(\\s*${String(z).replace('.', '[.,]')}\\s*\\)`).test(page)))) { put('wrong', MOMENT); break; }
          if (!at[2]) { if (Number.isFinite(low) && x < low - 1e-9 || Number.isFinite(high) && x > high + 1e-9) { if ((MOST.test(t) || LEAST.test(t)) && !W('άκρ\\p{L}*|εκτός|δεν').test(t)) { put('wrong', OUTSIDE); break; } } else { extreme(s, t, x, fn); if (say_) { put('wrong', say_); say_ = null; break; } } }
        }
        for (let j = 1; j < ns.length && !failed; j++) {
          const r = s.rels[j - 1], [a, b] = [ns[j - 1]!, ns[j]!], [p, q] = [ev(a, {}), ev(b, {})];
          if (r === '=' || r === '≅') { const ok = equal(a, b, s.text, r === '≅' || s.rels.includes('≅')); put(ok === null || !ok && given ? null : ok ? 'ok' : 'wrong', VALUE); }
          else if (Number.isFinite(p) && Number.isFinite(q)) { const ok = r === '<' ? p < q : r === '>' ? p > q : r === '≤' ? p <= q + 1e-12 : r === '≥' ? p >= q - 1e-12 : r === '≠' ? !near(p, q) : null; put(ok === null || !ok && given ? null : ok ? 'ok' : 'wrong', SIGNS); } else put(null);
        }
        continue;
      }
      // A chain that starts with a function of the page: E'(t) = 2π(2t + 1)·2 = 4π(2t + 1) = 0.
      const lead = /^\s*\p{L}\d?\s*'*\s*\(\s*[a-zα-ω]\s*\)\s*$|^\s*\p{L}\d?\s*'+\s*$/u.test(s.sides[0]);
      if (s.rels[0] === '=' && lead) { const m = /^\s*(\p{L}\d?)\s*('+)/u.exec(s.sides[0]), f = m && known(m[1]); if (f) work = m![2].length > 1 ? { v: f.v, n: derive(f.n, f.v)! } : f; else { const g = known(s.sides[0].trim()[0]), p = moves(); if (g && p && /^[υvu]/.test(s.sides[0].trim())) work = fns.get(p)!; else if (g && p && /^[αa]/.test(s.sides[0].trim())) work = known('υ'); } }
      const flat = ns.map((n) => variablesIn(n!).size === 0);
      let j = 1;
      // «Για t = 4: P'(t) = 16».
      if (here !== null && lead && s.rels.every((r) => r === '=' || r === '≅') && flat.slice(1).every(Boolean)) {
        const at = (n: Node) => fill(n, new Map([[v, N(here!)]]));
        for (; j < ns.length && !failed; j++) { const ok = equal(at(ns[j - 1]!), at(ns[j]!), s.text, s.rels[j - 1] === '≅'); put(ok === null ? null : ok ? 'ok' : 'wrong', VALUE); }
        continue;
      }
      let solved = false;
      for (; j < ns.length && !failed; j++) {
        if (s.rels[j - 1] !== '=' && s.rels[j - 1] !== '≅') break;
        if (flat[j] || flat[j - 1]) {
          const ok = same(ns[j - 1]!, ns[j]!, v, 0);
          if (ok) { put('ok'); continue; }
          break;
        }
        const ok = same(ns[j - 1]!, ns[j]!, v, places(s.text) ? 0.01 : 0), two = s.sides[j].trim()[0] !== main && /^\s*\p{L}\d?\s*'*\s*\([^()]*\)\s*$/u.test(s.sides[j]) || WHEN.test(s.words) || GIVEN.test(s.words);
        if (ok) { put('ok'); continue; }
        if (ok === null || !lead && !(goes && k === 0) || j === 1 && two && !/'/.test(s.sides[0])) break;
        // A(x) = |x − 1| + |x − 4|, and then A(x) = 2x − 5 where x ≥ 4.
        if (folds(ns[j - 1]!) && !folds(ns[j]!) && Array.from({ length: 121 }, (_, q) => (q - 60) / 4 + 0.1).filter((z) => Math.abs(ev(ns[j - 1]!, { [v]: z }) - ev(ns[j]!, { [v]: z })) < 1e-7).length > 7) break;
        put('wrong', j === 1 ? (/'/.test(s.sides[0]) || /^[υvuαa]/.test(s.sides[0].trim()) && speedy ? DERIVATIVE : PUT) : FORM);
      }
      if (failed) break;
      if (j >= ns.length) { if (j > 1 && !solved) continue; }
      // What is left is something to solve: t = 1 ή t = 3, f'(x) > 0 ⇔ x < 10.
      const rest: Seg = { ...s, sides: s.sides.slice(j - 1), rels: s.rels.slice(j - 1) };
      if (rest.rels.some((r) => r === '≠' || r === '∈')) { if (rest.rels.length === 1 && rest.sides[0].trim() === v) { bounds(rest.text); put('given'); } else put(null); continue; }
      const group = [rest];
      while (ss[k + 1] && (ss[k + 1].join === 'or' || ss[k + 1].join === 'and' && /^\s*(?:και|κι|and)?\s*$/u.test(ss[k + 1].words) && rest.sides[0].trim() === v && ss[k + 1].sides[0].trim() === v && ss[k + 1].rels.every((r) => r === '=') && rest.rels.every((r) => r === '=')) && !ss[k + 1].sides.some((q) => !side(q))) group.push(ss[++k]);
      const own = group.every((g) => g.sides.some((q) => q.trim() === v) && g.sides.every((q) => { const n = side(q); return q.trim() === v || n && !variablesIn(n).size; }));
      const next = ss[k + 1];
      // «Για t = 4»: the moment the rest of the line is about. «h'(t) > 0 για t < 4»: where it holds.
      if (own && group.length === 1 && rest.rels.length === 1 && rest.rels[0] === '=' && (WHEN.test(s.words) || given) && !(open && k === 0 && !next && !WHEN.test(s.words))) { const n = rest.sides.map(side).find((q) => q && !variablesIn(q).size); if (n) here = ev(n, {});
        // «E'(x) = 0 για x = 10»: is it a root?
        if (open && k > 0 && open.eq && open.v === v && here !== null && !given && s.join === 'word' && /^\s*(?:για|όταν|for|when)\s*$/iu.test(s.words) && ss[k - 1].rels[ss[k - 1].rels.length - 1] === '=' && open.d) { const z = ev(open.d, { [v]: here }); if (Number.isFinite(z) && !places(rest.text)) { put(Math.abs(z) < 1e-7 ? 'ok' : 'wrong', ROOT); if (failed) break; continue; } }
        extreme(s, t, here); if (say_) { failed = true; say = say_; say_ = null; marks.push('wrong'); break; } put('given'); continue; }
      const defined = <T extends NonNullable<ReturnType<typeof region>>>(rs: typeof ss, where: T): T => { const all = rs.map((r) => region([{ ...r, sides: [r.sides[0], r.sides[0]], rels: ['='] }], v)); return all.every(Boolean) && all.some((z) => [-7.3, -1.1, -0.2, 0.3, 1.4, 8.7].some((x) => !z!.at(x))) ? { ...where, at: (x: number) => where.at(x) && all.every((z) => z!.at(x)), edges: [...where.edges, ...all.flatMap((z) => z!.edges)] } : where; };
      const w = region(group, v);
      if (!w) { put(null); continue; }
      if (own && group.length === 1 && rest.rels.every((r) => r !== '=') && (question || !open && !next && !WHEN.test(s.words))) { bounds(rest.text); put('given'); continue; }
      // «για x < −1 αρνητικό, στο (−1, 2) θετικό»: a table of signs in words.
      if (own && !eqOnly(group) && !next?.sides.some((q) => q.trim() !== v && variablesIn(side(q) ?? N(0)).has(v)) && /(?<!\p{L})(?:αρνητικ|θετικ|positive|negative)\p{L}*/iu.test(t) && !THUS.test(s.words)) { put(null); continue; }
      const cond = next && !/(?<!\p{L})(?:τότε|then)(?!\p{L})/iu.test(ss[k + 2]?.words ?? '') && (W('για|όταν|αν|στο|στα|for|when|if|on').test(next.words)) && next.sides.some((q) => q.trim() === v) && next.rels.every((r) => /[<>≤≥]/.test(r));
      // «για 0 < x < 6 E' < 0», «x < 2 ⇒ f''(x) > 0»: where, and then what.
      if (own && !eqOnly(group) && next && !(ss[k + 2]?.join === 'iff' && /(?:^|\s)(?:και|and)\s*$/iu.test(next.words)) && (next.join === 'imp' || next.join !== 'iff' && (s.sep === ':' || WHEN.test(s.words) || /(?<!\p{L})(?:τότε|then)(?!\p{L})/iu.test(next.words))) && next.sides.some((q) => q.trim() !== v && variablesIn(side(q) ?? N(0)).has(v)) && next.sides.every((q) => { const n = side(q); return n && [...variablesIn(n)].every((z) => z === v); }) && !next.rels.includes('=')) {
        k++;
        const that = region([next], v);
        if (!that) { put(null); continue; }
        // «για x < 1/e είναι f' < 0» of x·lnx: where it is defined, that is for x > 0.
        const there = defined([next], w);
        put(differ(within(there), within(that)).lost === null || edgeOnly(within(there), within({ ...that, at: (x) => there.at(x) && that.at(x) })) ? 'ok' : 'wrong', SIGNS);
        continue;
      }
      if (!own && cond && !/(?<!\p{L})(?:ενώ|while|whereas)(?!\p{L})/iu.test(next.words) && !(next.sep === ':' && ss[k + 2])) {
        const more = [ss[++k]];
        while (ss[k + 1]?.join === 'or' && ss[k + 1].sides.some((q) => q.trim() === v)) more.push(ss[++k]);
        const on_ = region(more, v);
        if (!on_) { put(null); continue; }
        const on = defined([s], on_);
        const q = differ(within(on), within(w));
        // «x = x² (για x ≥ 0)»: an equation to be solved there, and not one that holds there.
        if (q.lost !== null && s.rels.every((r) => r === '=') && more.some((z) => !z.rels.includes('='))) { put(null); continue; }
        put(q.lost === null || edgeOnly(within(on), within({ ...w, at: (x) => on.at(x) && w.at(x) })) ? 'ok' : 'wrong', SIGNS);
        continue;
      }
      if (own && open && open.v === v && open.eq === eqOnly(group)) {
        // t = −1 ή t = −2, where neither solves it (whatever the domain).
        if (eqOnly(group) && open.d && !given && (s.join === 'iff' || s.join === 'imp' || ss[k - group.length]?.sides[0].trim() === 'Δ') && !group.some((g) => places(g.text) || g.rels.includes('≅'))) { const z = w.edges.map((x) => ev(open!.d!, { [v]: x })); if (z.length && z.every((q) => Number.isFinite(q) && Math.abs(q) > 1e-6)) { put('wrong', ROOT); break; } }
        const [a, b] = [within(open.w, v), within(w, v)], d = differ(a, b);
        if (d.lost !== null && eqOnly(group) && !real(d.lost, open)) d.lost = null;
        // συνx = 1 touches: a root all the same.
        if (d.extra !== null && eqOnly(group) && open.d && w.edges.every((x) => Math.abs(ev(open!.d!, { [v]: x })) < 1e-7)) d.extra = null;
        if (v === main && eqOnly(group)) { const es = within(w).edges.filter((x) => live(x) && w.at(x)); found = es.length === 1 ? es[0] : null; roughly = group.some((g) => places(g.text) > 0 || g.rels.includes('≅')); }
        if (d.lost === null && d.extra === null) { put('ok'); open = { w, v, d: zero(group), eq: eqOnly(group) }; }
        else if (s.join === 'iff' || s.join === 'imp' || k === group.length - 1 || THUS.test(s.words)) {
          const eq = group.every((g) => g.rels.every((r) => r === '=' || r === '≅'));
          if (group.some((g) => places(g.text) || g.rels.includes('≅')) || !eq && ([...a.edges, ...b.edges].some((x) => Math.abs(x) > SPAN) || /[<>≤≥][^⇔⇒]*\sκαι\s[^⇔⇒]*[<>≤≥][^⇔⇒]*⇔/u.test(t))) put(null);
          // «x = 30 (x > 0)»: the condition beside it takes the other root away.
          else if (d.extra === null && eq && group.length === 1 && next && /^\s*\p{L}\d?\s*[<>≤≥]\s*0$|^\s*0\s*[<≤]/u.test(next.text) && next.sides.some((q) => q.trim() === v) && (() => { const on = region([next], v); return Boolean(on) && !on!.at(d.lost!); })()) { bounds(next.text); put('ok'); }
          // A case of its own: «x₀ = 2: f(2) = …».
          else if (d.extra === null && eq && group.length === 1 && next) { put('given'); here = ev(side(s.sides.find((q) => q.trim() !== v)!)!, {}); continue; }
          else if (d.extra !== null && d.lost === null) put(s.join === 'iff' ? 'wrong' : null, eq ? ROOT : SIGNS);
          else if (d.extra !== null) put('wrong', eq ? ROOT : SIGNS);
          else if (eq && (v === main && (near(d.lost!, low) || near(d.lost!, high) || !inner(d.lost!)) || /δεκτ|απορρ|accept|reject|επειδή|αφού|since/iu.test(t))) put('ok');
          else if (!eq && edgeOnly(a, b)) put('ok');
          else put((s.join === 'iff' || s.join === 'imp' || eq && /⇔|⇒/.test(t)) && !(eq && /π\.\s?χ\.|παράδειγμα|παραδειγμα/.test(t)) ? 'wrong' : null, eq ? LOSTONE : SIGNS);
          if (!failed) open = { w, v, d: zero(group), eq: eqOnly(group) };
        } else put(null);
        if (!failed && eqOnly(group)) extreme(s, t, null);
        continue;
      }
      // «x = 6 (x > 0)»: a condition beside the root.
      if (own && open?.eq && !eqOnly(group) && !given && /^\s*\p{L}\d?\s*[<>≤≥]\s*0$|^\s*0\s*[<≤]/u.test(rest.text)) { bounds(rest.text); put('given', undefined, true); continue; }
      // «(το x = −2 απορρίπτεται)»: a root outside the domain.
      if (own && eqOnly(group) && /(?<!\p{L})(?:απορρ|εκτός|reject)\p{L}*/iu.test(t) && w.edges.length && w.edges.every((x) => !live(x))) { put('ok'); continue; }
      if (own) { put(null); continue; }
      // «αφού e^(−t) > 0»: true everywhere.
      if (k > 0 && group.length === 1 && !eqOnly(group) && s.join !== 'iff' && s.join !== 'imp' && spots().every((x) => within(w).at(x))) { put('ok'); continue; }
      // A new equation, or the same one in another form.
      if (open && open.v === v && (s.join === 'iff' || s.join === 'imp' && (() => { const d = differ(within(open!.w), within(w)); return d.lost === null && d.extra === null; })())) {
        const d = differ(within(open.w), within(w));
        const z = zero(group), gone = s.join === 'iff' && open.eq && eqOnly(group) && d.lost !== null && inner(d.lost) && real(d.lost, open) && open.d && Math.abs(ev(open.d, { [v]: d.lost })) < 1e-8 && z && Math.abs(ev(z, { [v]: d.lost })) > 1e-3 && !places(openText + rest.text);
        put(d.lost === null && d.extra === null || edgeOnly(within(open.w), within(w)) ? 'ok' : gone && !/π\.\s?χ\./.test(t) ? 'wrong' : null, LOSTONE);
      } else {
        // f'(x₀)·(−1/3) = −1, so f'(x₀) = −3: the two have no solution in common.
        const call = (g: Seg) => /\p{L}\d?\s*'\s*\(\s*[a-zα-ω]\d?\s*\)/u.exec(g.text)?.[0].replace(/\s/g, '');
        if (open && open.v === v && open.eq && eqOnly(group) && THUS.test(s.words) && k === 0 && openText && call(rest) && openText.replace(/\s/g, '').includes(call(rest)!) && !places(rest.text)) { const d = differ(open.w, w); if (d.lost !== null && d.extra !== null) { put('wrong', ROOT); break; } }
        put('given', undefined, (s.join === 'and' && /^\s*(?:και|and)\s*$/iu.test(s.words) && marks[marks.length - 1] === 'ok' && rest.sides.length === 2) || (lead || v === main && /^\s*\|\s*\p{L}\d?\s*'*\s*\(\s*[a-zα-ω]\s*\)\s*\|\s*$/u.test(rest.sides[0]) || v === main && [...fns.values()].some((f) => f.v === v && variablesIn(side(rest.sides[0]) ?? N(0)).has(v) && same(side(rest.sides[0])!, f.n, v, 0))) && rest.sides.length === 2 && /^\s*-?\s*\d+(?:[.,]\d+)?\s*$/.test(rest.sides[1]));
      }
      openText = rest.text;
      open = { w, v, d: zero(group), eq: eqOnly(group) };
      if (group.length === 1 && rest.sides.length === 2 && eqOnly(group)) { const [a, b] = rest.sides.map(side); if (a && b && !variablesIn(b).size && variablesIn(a).has(main)) solutions.push({ n: a, is: ev(b, {}), at: within(w).edges }); }
    }
    if (!failed && !question && MOST.test(t) && /\|[^|]*\|/.test(t) && marks.includes('ok')) marks.push(null);
    if (!failed && !question) { const l = meaning(t, ss); if (l) { failed = true; say = l; marks.push('wrong'); } }
    if (!failed && !question) { const l = claims(t, here); if (l) { if (l.v === 'wrong') { failed = true; say = l.say; marks.push('wrong'); } else marks.push(l.v); } }
    if (!failed && !question) { const l = tells(t); if (l) { if (l.v === 'wrong') { failed = true; say = l.say; marks.push('wrong'); } else marks.push(l.v); } }
    if (!marks.length) return;
    if (question && !failed && marks.includes('given')) { out.set(i, { v: 'given' }); return; }
    out.set(i, { v: marks.includes('wrong') ? 'wrong' : marks.includes(null) ? null : marks.includes('ok') ? 'ok' : 'given', say, sure: marks.every((m, k) => m === 'ok' || m === 'given' && (free[k] || k === 0 && here !== null && marks.includes('ok'))), chain: marks.length > 1 && marks.every((m, k) => m === 'ok' || m === 'given' && (k === 0 || free[k])) });
  });

  /** y − α² = 2α(x − α), and then «για y = 0: x = α/2». */
  function touching(s: Seg, t: string): { v: Mark; say?: Said } | null {
    if (s.rels.length !== 1 || s.rels[0] !== '=' || !/εφαπτ|tangent/iu.test(page) || /κάθετ|normal/iu.test(t)) return null;
    const ns = s.sides.map(side);
    if (!ns[0] || !ns[1]) return null;
    const vs = new Set(ns.flatMap((n) => [...variablesIn(n!)])), at = [...vs].filter((v) => v !== 'x' && v !== 'y'), d = B('-', ns[0], ns[1]);
    const zero = s.sides[0].trim(), none = !variablesIn(ns[1]).size && ev(ns[1], {}) === 0;
    if (touched && none && /^[xy]$/.test(zero)) { cut = zero; return { v: 'given' }; }
    const P = [0.7, 1.3, 1.9, 2.6];
    if (vs.has('x') && vs.has('y') && at.length === 1) {
      const fs = [...fns].filter(([k, f]) => f.v === 'x' && !forms.has(k)).map(([, f]) => f), a = at[0];
      if (fs.length !== 1) return null;
      const f = fs[0].n, g = derive(f, 'x');
      if (!g) return null;
      let good = 0, bad = 0;
      for (const p of P) {
        const z = (x: number, y: number) => ev(d, { x, y, [a]: p }), c0 = z(0, 0), A = z(1, 0) - c0, b = z(0, 1) - c0, y0 = ev(f, { x: p }), m = ev(g, { x: p });
        if (![c0, A, b, y0, m].every(Number.isFinite)) continue;
        if (!near(z(3, 5), 3 * A + 5 * b + c0, 1e-9) || Math.abs(b) < 1e-12) return null;
        if (Math.abs(z(p, y0)) < 1e-7 * Math.max(1, Math.abs(c0)) && near(-A / b, m, 1e-7)) good++; else bad++;
      }
      if (good < 3 && bad < 3) return null;
      if (!good || bad) return good || !/y\s*-[^=]+=|ε\d?\s*:/u.test(t) ? null : { v: 'wrong', say: TANGENT };
      touched = { d, a }; cut = null;
      return { v: 'ok' };
    }
    if (!touched || !cut || at.length !== 1 || at[0] !== touched.a || vs.size !== 2 || vs.has(cut)) return null;
    const free = cut === 'y' ? 'x' : 'y';
    if (!vs.has(free)) return null;
    // Where the tangent really meets the axis, against what this line gives.
    let good = 0, bad = 0;
    for (const p of P) {
      const on = (n: Node, q: number) => ev(n, { [cut!]: 0, [free]: q, [touched!.a]: p }), root = (n: Node) => { const c = on(n, 0), m = on(n, 1) - c; return near(on(n, 3), c + 3 * m, 1e-9) && Math.abs(m) > 1e-12 ? -c / m : NaN; };
      const [u, w] = [root(touched.d), root(d)];
      if (!Number.isFinite(u) || !Number.isFinite(w)) continue;
      if (near(u, w, 1e-7) || Math.abs(u - w) < 1e-9) good++; else bad++;
    }
    return good > 2 && !bad ? { v: 'ok' } : bad > 2 && !good ? { v: 'wrong', say: AXIS } : null;
  }
  /** The line gives a formula: «της f(x) = x + 2συνx στο [0, π/2]». */
  function fs1(t: string) { return new RegExp(`\\p{L}\\s*\\(\\s*${main}\\s*\\)\\s*=`, 'u').test(t) && !/(?<!\p{L})(?:συνεχής|παραγωγίσιμ|Rolle|Bolzano|ΘΜΤ)/iu.test(t); }
  function eqOnly(g: Seg[]) { return g.every((s) => s.rels.every((r) => r === '=' || r === '≅')); }
  function zero(g: Seg[]): Node | null { const n = g.length === 1 && g[0].sides.length === 2 ? g[0].sides.map(side) : []; return n[0] && n[1] ? B('-', n[0], n[1]) : null; }
  /** A root found far out, where e^(−x) is only nearly 0, is none. */
  function real(x: number, o: { v: string; d: Node | null }): boolean { return Math.abs(x) < 1e6 && (!o.d || [-0.1, 0.1].some((g) => Math.abs(ev(o.d!, { [o.v]: x + g })) > 1e-6)); }
  /** The same but for the ends: t < 2 for t ≤ 2. */
  function edgeOnly(a: Where, b: Where): boolean {
    const es = [...a.edges, ...b.edges, low, high].filter(Number.isFinite).sort((p, q) => p - q);
    const mid = [...es.slice(1).map((e, i) => (e + es[i]) / 2).filter((m) => !es.some((e) => near(e, m))), ...(es.length ? [es[0] - 1, es[es.length - 1] + 1] : [])].filter(live);
    return mid.length > 0 && mid.every((x) => a.at(x) === b.at(x)) && mid.some((x) => a.at(x));
  }
  /** A formula in several letters as one in v alone. */
  function into(n: Node, v: string): Node | null {
    let q = n;
    for (let g = 0; g < 3; g++) { const m = new Map<string, Node>(); for (const w of variablesIn(q)) if (w !== v) { const f = fns.get(w); if (f && f.v === v) m.set(w, f.n); } if (!m.size) break; q = fill(q, m); }
    return [...variablesIn(q)].every((w) => w === v) ? q : null;
  }
  function length(n: Node, a: number, b: number): number | null {
    const d = derive(n, 't');
    if (!d) return null;
    let s = 0;
    const m = 4000, h = (b - a) / m;
    for (let i = 0; i < m; i++) { const x = ev(d, { t: a + (i + 0.5) * h }); if (!Number.isFinite(x)) return null; s += Math.abs(x) * h; }
    return s;
  }
  /** «μέγιστο για t = 4»: is it one, and is it the greatest? */
  function extreme(s: Seg, t: string, at: number | null, of?: Fn) {
    if (at === null || !of && (!work || work.v !== main)) return;
    const most = MOST.test(t), least = LEAST.test(t);
    // «σε κάποιο από τα άκρα: K(1) = 14, K(4) = 41»: values to compare, not a claim about each.
    if (new Set([...t.matchAll(/(?<!\p{L})\p{L}\d?\s*\(\s*(-?[\d.,/π√]+)\s*\)/gu)].map((m) => m[1])).size > 1 && !new RegExp(`(?:μέγιστ|ελάχιστ|maxim|minim)\\p{L}*[^,;:()=]{0,30}$`, 'iu').test(t.slice(0, Math.max(0, t.indexOf(s.text))) )) return;
    if (most === least || /(?<!\p{L})(?:δεν|όχι|not|αν|if)(?!\p{L})/iu.test(t)) return;
    const who = /(?<!\p{L})(?:η|the|της)\s+([A-Za-zα-ωΑ-Ω]\d?)(?!\p{L})/iu.exec(t), f = of ?? (who && known(who[1]) || work!);
    if (f.v !== main) return;
    const y = ev(f.n, { [main]: at }), side = [-1, 1].filter((g) => live(at + g * 1e-3)).map((g) => ev(f.n, { [main]: at + g * 1e-3 }) - y).filter(Number.isFinite);
    if (!Number.isFinite(y) || !side.length || side.some((z) => Math.abs(z) < 1e-13)) return;
    if (side.every((z) => (most ? z > 0 : z < 0))) { say_ = EXTREME; return; }
    if (side.some((z) => (most ? z > 0 : z < 0))) return;
    // The greatest of all, where the ends belong to the domain.
    if (!Number.isFinite(low) || !Number.isFinite(high) || /τοπικ|τ\.\s*[με]|local|ακρότατ|μονοτον/iu.test(rows[0] + t) || !(most ? MOST : LEAST).test(rows.slice(0, 2).join(' '))) return;
    for (let k = 0; k <= 200; k++) { const x = low + (high - low) * k / 200, z = ev(f.n, { [main]: x }); if (live(x) && Number.isFinite(z) && (most ? z - y : y - z) > 1e-6 * Math.max(1, Math.abs(y))) { say_ = ENDS; return; } }
  }
  /** «κινείται προς τη θετική κατεύθυνση στα [0, 2) και (4, +∞)». */
  /** What the condition should have been: on the ground h = 0, at rest υ = 0, a flat tangent f'(x₀) = 0. */
  function meaning(t: string, ss: Seg[]): Said | null {
    if (/(?<!\p{L})(?:δεν|δε|not|όχι)(?!\p{L})/iu.test(t)) return null;
    const p = moves(), at = (s: Seg) => { const m = /^\s*(\p{L}\d?)\s*('*)\s*\(\s*([a-zα-ω]\d?)\s*\)\s*$/u.exec(s.sides[0]), n = s.sides.length === 2 && s.rels[0] === '=' ? side(s.sides[1]) : null; return m && n && !variablesIn(n).size ? { f: m[1], k: m[2].length, is: ev(n, {}) } : null; };
    const calls = ss.map(at).filter((q): q is { f: string; k: number; is: number } => q !== null), num = String.raw`(-?\s*(?:\d+(?:[.,]\d+)?|√\s*\d+)(?:\s*/\s*(?:\d+|√\s*\d+))?)`;
    const val = (s: string) => { const n = attempt(() => parseMath(s.trim())); return n && !variablesIn(n).size ? ev(n, {}) : NaN; };
    if (p && calls.length) {
      const order = (q: { f: string; k: number }) => (q.f === p ? q.k : /^[υvu]$/.test(q.f) ? 1 + q.k : /^[αaγ]$/.test(q.f) ? 2 + q.k : -1), zero = calls.filter((q) => q.is === 0).map(order);
      const roots = (k: number) => { const d = derive(fns.get(p)!.n, 't', k), w = d && attempt(() => whereOf([{ sides: [write(d), '0'], rels: ['='] }], 't')); return w ? w.edges.filter((x) => live(x) && w.at(x)) : []; };
      const off = (k: number, j: number) => { const d = j ? derive(fns.get(p)!.n, 't', j) : fns.get(p)!.n, xs = roots(k); return Boolean(d) && xs.length > 0 && xs.every((x) => Math.abs(ev(d!, { t: x })) > 1e-6); };
      if (/^[hHy]/.test(p) && zero.length === 1 && zero[0] === 1 && /(?<!\p{L})(?:φτάν|πέφτ|πέσ|φθάν|χτυπ|κτυπ|προσγει|hits|reaches|lands)\p{L}*/iu.test(t) && /έδαφος|ground/iu.test(t) && off(1, 0)) return GROUND;
      if (zero.length === 1 && zero[0] === 2 && /(?<!\p{L})(?:σταματ|ακινητοπ|ηρεμεί|stops|at\s+rest)/iu.test(t) && off(2, 1)) return STOPS;
    }
    if (main === 'x' && /εφαπτ|tangent/iu.test(page)) {
      const must = /(?<!\p{L})(?:πρέπει|για\s+να|θέλω|θέλουμε|αρκεί|ζητ\p{L}*|must|need)(?!\p{L})/iu.test(t), turned = /παράλληλ|κάθετ|οριζόντι|parallel|perpendic|horizontal/iu.test(t);
      if (must && turned && calls.length === 1 && calls[0].k === 0 && fns.has(calls[0].f) && !/'\s*\(/.test(t)) return STEEP;
      const lines = [...page.matchAll(/(παράλληλ|κάθετ|parallel|perpendic)\p{L}*\s+(?:(?:στην|προς|με|την|to|the)\s+)*(?:ευθεία\s+|line\s+)?(?:\(?ε\d?\)?\s*:\s*)?y\s*=\s*([^,;:=⇒⇔\n]+?)(?=[,;:⇒⇔\n]|\.\s|\.$|\s+\p{L}{2,}|$)/giu)].map((m) => { const n = attempt(() => parseMath(m[2].trim())); const a = n && [...variablesIn(n)].join() === 'x' ? ev(n, { x: 1 }) - ev(n, { x: 0 }) : NaN; return { flat: /^(?:παρ|par)/i.test(m[1]), a, ok: Boolean(n) && near(ev(n!, { x: 3 }), ev(n!, { x: 0 }) + 3 * a, 1e-9) }; }).filter((q) => q.ok && Number.isFinite(q.a));
      if (lines.length && lines.every((q) => q.flat === lines[0].flat && near(q.a, lines[0].a))) {
        const { flat, a } = lines[0], want = flat ? a : -1 / a;
        const m = new RegExp(String.raw`(?:συντελεστή?ς?\s+διεύθυνσης|κλίση|slope)\s+(?:(?:είναι|ίσο|ίση|με|is|equal|to|of|λ\s*=)\s*)*${num}(?![\p{L}\d·*]|\s*[/·*+=])`, 'iu').exec(t), k = m ? val(m[1]) : NaN;
        if (Number.isFinite(k) && !near(k, want) && (flat || !near(k, a)) && !places(m![1])) return SLOPES;
        const f = calls.filter((q) => q.k === 1 && fns.has(q.f));
        if (Number.isFinite(want) && f.length === 1 && calls.length === 1 && (must || turned) && !near(f[0].is, want) && !places(t)) return SLOPES;
      }
    }
    // εφω = −1, so ω = 45°.
    const g = new RegExp(String.raw`(?:εφ|tan)\s*\(?\s*([ωθφ])\s*\)?\s*=\s*(?:[^=⇒,;]*=\s*)?${num}[^=]*?(?<!\p{L})\1\s*=\s*(\d+(?:[.,]\d+)?)\s*(?:°|μοίρες|degrees)`, 'iu').exec(t);
    if (g) { const [k, a] = [val(g[2]), val(g[3])]; if (Number.isFinite(k) && Number.isFinite(a) && Math.abs(Math.tan(a * Math.PI / 180) - k) > 0.05 * Math.max(1, Math.abs(k)) && a !== 90) return ANGLE; }
    return null;
  }
  /** What a line says in words about the moment it speaks of. */
  function claims(t: string, here: number | null): { v: Mark; say?: Said } | null {
    if (main !== 't' || /(?<!\p{L})(?:αν|εάν|if|πότε|when)(?!\p{L})/iu.test(t)) return null;
    const p = moves(), d = p && derive(fns.get(p)!.n, 't'), dd = d && derive(d, 't'), no = /(?<!\p{L})(?:δεν|δε|not|ούτε|ποτέ)(?!\p{L})/iu.test(t);
    const when = [...t.matchAll(/(?<!\p{L})t\d?\s*=\s*(\d+(?:[.,]\d+)?)(?![\d/·*√π])/gu)].map((m) => Number(m[1].replace(',', '.')));
    const now = here ?? (when.length === 1 ? when[0] : null);
    if (d && when.length && /(?<!\p{L})(?:αλλάζει|αλλαγή|changes)\s+(?:την\s+|τη\s+|its\s+)?(?:φορά|κατεύθυνση|direction)/iu.test(t)) {
      const turns = when.filter((x) => { const [a, b] = [ev(d, { t: x - 1e-3 }), ev(d, { t: x + 1e-3 })]; return a * b < 0; });
      return no ? (turns.length === when.length ? { v: 'wrong', say: TURNS } : turns.length ? null : { v: 'ok' }) : turns.length === when.length ? { v: 'ok' } : turns.length ? null : { v: 'wrong', say: STAYS };
    }
    const up = /(?<!\p{L})(?:αυξάνε|αύξανε|μεγαλώνε|increas)/iu.test(t), down = /(?<!\p{L})(?:μειώνε|ελαττώνε|μικραίνε|decreas)/iu.test(t);
    if (no) return null;
    if (d && dd && now !== null && up !== down && /(?:μέτρο\s+της\s+ταχύτητας|(?<!\p{L})speed)/iu.test(t)) { const z = ev(d, { t: now }) * ev(dd, { t: now }); return Math.abs(z) < 1e-9 || !Number.isFinite(z) ? null : z > 0 === up ? { v: 'ok' } : { v: 'wrong', say: SPEED }; }
    const way = [...t.matchAll(/(θετικ|αρνητικ|positive|negative)\p{L}*\s+(?:κατεύθυνση|φορά|direction)/giu)];
    if (d && now !== null && way.length === 1 && /κινείται|κινούνταν|moves|moving/iu.test(t) && !/[[(]\s*-?\d[^()[\]]*[,;][^()[\]]*[\])]|[<>≤≥]/.test(t)) { const z = ev(d, { t: now }); return Math.abs(z) < 1e-9 || !Number.isFinite(z) ? null : z > 0 === /^(?:θετ|pos)/i.test(way[0][1]) ? { v: 'ok' } : { v: 'wrong', say: WAY }; }
    // «αφού N''(5) < 0, ο πληθυσμός μειώνεται»: the sign of N' tells.
    const alone = [...fns.values()].filter((f) => f.v === main);
    if (up !== down && now !== null && alone.length === 1 && !/ρυθμ|ταχύτητ|παράγωγ|μέτρο|κλίση|επιτάχυν|rate|speed|velocity|slope|\d\s*%/iu.test(t) && !/[[(]\s*-?\d[^()[\]]*[,;][^()[\]]*[\])]|[<>≤≥]\s*t|t\s*[<>≤≥]/.test(t)) { const g = derive(alone[0].n, main), z = g ? ev(g, { [main]: now }) : NaN; if (Number.isFinite(z) && Math.abs(z) > 1e-9) return z > 0 === up ? { v: 'ok' } : { v: 'wrong', say: WAYS }; }
    const by = /ρυθμό\s+(?:\p{L}+\s+)?(\d+(?:[.,]\d+)?)(?![\d/·*√π])|(?<!\p{L})rate\s+(?:of\s+)?(\d+(?:[.,]\d+)?)(?![\d/·*√π])/iu.exec(t);
    if (by && up !== down && now !== null) {
      const n = Number((by[1] ?? by[2]).replace(',', '.')), tol = 0.6 * 10 ** -places(by[0]);
      const zs = [...fns.values()].filter((f) => f.v === main).map((f) => { const g = derive(f.n, main); return g ? ev(g, { [main]: now }) : NaN; }).filter((z) => Math.abs(Math.abs(z) - n) <= (Number.isInteger(n) ? 1e-9 : tol) && Math.abs(z) > 1e-9);
      if (zs.length && zs.every((z) => z > 0 === zs[0] > 0)) return zs[0] > 0 === up ? { v: 'ok' } : { v: 'wrong', say: WAYS };
    }
    return null;
  }
  function tells(t: string): { v: Mark; say?: Said } | null {
    if (say_) { const s = say_; say_ = null; return { v: 'wrong', say: s }; }
    const p = moves(), d = p && derive(fns.get(p)!.n, 't'), way = /(θετικ|αρνητικ|positive|negative)\p{L}*\s+(?:κατεύθυνση|φορά|direction)|κινείται\s+(θετικ|αρνητικ)/iu.exec(t);
    if (!d || !way || /[=<>≤≥]/.test(t)) return null;
    // «Στο [0, 1] κινείται θετικά, στο [1, 3] αρνητικά και στο [3, 4] ξανά θετικά»: each with its own word.
    const each = [...t.matchAll(/([[(])\s*(\d+(?:[.,]\d+)?)\s*[,;]\s*(\d+(?:[.,]\d+)?|\+?\s*∞)\s*([\])])/gu)], words = [...t.matchAll(/(?<!\p{L})(θετικ|αρνητικ|positive|negative)/giu)];
    if (words.length > 1) {
      if (each.length !== words.length || each.some((m, k) => (m.index! < words[k].index!) !== (each[0].index! < words[0].index!) || k > 0 && each[0].index! < words[0].index! && m.index! < words[k - 1].index!)) return null;
      const bad = each.some((m, k) => { const a = Number(m[2].replace(',', '.')), b = /∞/.test(m[3]) ? a + 40 : Number(m[3].replace(',', '.')), pos = /^(?:θετ|pos)/i.test(words[k][1]); return [0.1, 0.5, 0.9].some((q) => { const z = ev(d, { t: a + (b - a) * q }); return Math.abs(z) > 1e-9 && z > 0 !== pos; }); });
      return bad ? { v: 'wrong', say: SIGNS } : { v: 'ok' };
    }
    const spans = [...t.matchAll(/([[(])\s*(-?[\d.,/√]+?)\s*[,;]\s*([^,;()[\]]+?)\s*([\])])/gu)].map((m) => [m[2], m[3]].map((q) => { const n = /∞/.test(q) ? null : attempt(() => parseMath(q)); return /∞/.test(q) ? Infinity : n && !variablesIn(n).size ? ev(n, {}) : NaN; }));
    if (!spans.length || spans.some((q) => q.some(Number.isNaN))) return null;
    const sign = /θετ|pos/i.test(way[1] ?? way[2]) ? 1 : -1, end = Number.isFinite(high) ? high : 60, on = (x: number) => spans.some(([a, b]) => x > a && x < b);
    let bad = 0, n = 0;
    for (let i = 0; i < 400; i++) { const x = Math.max(low, 0) + (end - Math.max(low, 0)) * (i + 0.5) / 400, y = ev(d, { t: x }); if (!Number.isFinite(y) || Math.abs(y) < 1e-6) continue; n++; if (on(x) !== (y * sign > 0)) bad++; }
    return n < 50 ? null : bad < 5 ? { v: 'ok' } : { v: 'wrong', say: SIGNS };
  }
  /** y − 1 = 2(x − 1), y = 2x − 1: does it touch the curve? */
  function tangency(s: Seg, ns: Node[], t: string, given: boolean): { v: Mark; say?: Said } | null {
    const vs = new Set(ns.flatMap((n) => [...variablesIn(n)]));
    if (!vs.has('x') || !vs.has('y') || given || !/εφαπτ|tangent/iu.test(page) || /κάθετ|normal|perpendic/iu.test(t)) return null;
    const fs = [...fns].filter(([k, f]) => f.v === 'x' && !forms.has(k)).map(([, f]) => f), d = B('-', ns[0], ns[1]), z = (x: number, y: number) => ev(d, { x, y });
    const c0 = z(0, 0), a = z(1, 0) - c0, b = z(0, 1) - c0;
    if (!fs.length || !Number.isFinite(c0 + a + b) || Math.abs(b) < 1e-12 || !near(z(3, 5), 3 * a + 5 * b + c0, 1e-9)) return null;
    const m = -a / b, k = -c0 / b, touch = fs.some((f) => { const g = derive(f.n, 'x'); if (!g) return false; const w = attempt(() => whereOf([{ sides: [write(g), write(N(m))], rels: ['='] }], 'x')); return Boolean(w && w.edges.some((x) => Number.isFinite(ev(f.n, { x })) && near(ev(f.n, { x }), m * x + k, 1e-5) && Math.abs(ev(g, { x }) - m) < 1e-4 * Math.max(1, Math.abs(m)))); });
    if (touch) return { v: 'ok' };
    return places(s.text) || !/ε\d?\s*:|εφαπτ|tangent|y\s*-[^=]+=/iu.test(t) ? null : { v: 'wrong', say: TANGENT };
  }

  /* ---------- Beside what is already known ---------- */
  if (![...out.values()].some((o) => o.v === 'ok' || o.v === 'wrong' || o.v === 'given')) return c;
  const bad = [...out].filter(([, o]) => o.v === 'wrong').map(([i]) => i + 1)[0] ?? null;
  // A mistake found by the others on an earlier line stays, unless everything on that line is true.
  const at_ = c.first !== null ? out.get(c.first - 1) : undefined, there = c.lines.filter((l) => l.line === c.first);
  // «√t = 2 ⇔ t = 4 και √t = 4 ⇔ t = 16»: every step after the first equation was checked, and it was one of those steps.
  // «f'(x) = 3x² − 3 και f''(x) = 6» is no equation for x: a second derivative beside the first, found wrong.
  const pair = c.first !== null && /(?<!\p{L})(\p{L}\d?)\s*('*)\s*\(\s*([a-z])\s*\)\s*=[^=]*\3[^=]*?(?:,|\s(?:και|and)\s)\s*\1\s*\2'\s*\(\s*\3\s*\)\s*=\s*[-−]?[\d.,/√\s]+$/u.test(rows[c.first - 1] ?? '');
  // «f(−1)·f(1) < 0, άρα από Bolzano …»: the values are true, and the theorem does not apply all the same.
  const theorem = c.first !== null && /θέλει (?:συνεχή|παραγωγίσιμη|κλειστό|ίσες)|needs (?:a continuous|a function|a closed|equal)/.test(c.lines.find((l) => l.line === c.first && l.status === 'wrong')?.say ?? '');
  const cleared = !pair && !theorem && (at_?.sure === true || at_?.chain === true && there.length > 1 && there[0].status !== 'wrong');
  const first = c.first !== null && !cleared && (bad === null || c.first <= bad) ? c.first : bad;
  if (first === c.first && c.first !== null) return c;
  const merged = new Map<number, StepLine>();
  for (const l of c.lines) { const o = merged.get(l.line); if (!o || o.status !== 'wrong') merged.set(l.line, o ? { ...(l.status === 'wrong' ? l : /^(?:unsure|care)$/.test(l.status) ? l : /^(?:unsure|care)$/.test(o.status) ? o : l.status === 'note' ? l : o), text: (typed[l.line - 1] ?? l.text).trim() } : l); }
  const unsure = L(['Δεν μπορώ να ελέγξω αυτή τη γραμμή με βεβαιότητα.', 'I cannot check this line with certainty.']);
  const lines = [...merged.values()].map((l): StepLine => {
    const o = out.get(l.line - 1), base = { line: l.line, text: (typed[l.line - 1] ?? l.text).trim() };
    if (first !== null && l.line === first) return { ...base, status: 'wrong', say: L(o!.say ?? VALUE) };
    if (first !== null && l.line > first) return /[=<>≤≥]/.test(l.text) ? { ...base, status: 'follows' } : l;
    if (o?.v === 'ok') return l.status === 'care' && !(low >= 0 && /^(?:Κρατήθηκε μόνο η θετική|Only the positive)/.test(l.say ?? '')) && !(o.sure && /^(?:Η μονάδα|The unit)/.test(l.say ?? '') && /^\s*(?:για|for)(?!\p{L})|^\s*(?:\p{L}\)\s*)?t\d?\s*=[^=:]*:/iu.test(l.text)) ? l : { ...base, status: 'ok' };
    if (o?.v === 'given' && /^(?:note|unsure|wrong|follows)$/.test(l.status)) return { ...base, status: 'start' };
    return /^(?:wrong|follows)$/.test(l.status) ? { ...base, status: 'unsure', say: unsure } : l;
  });
  // What was not known before and was not looked at here either stays unknown.
  const closing = [...lines].reverse().find((l) => /[=<>≤≥]/.test(l.text)), dark = c.end === 'unknown' && closing?.status === 'note' && !out.get(closing.line - 1)?.v;
  return { ...c, lines, first, end: first !== null ? 'wrong' : dark || lines.some((l) => l.status === 'unsure') ? 'unknown' : 'done' };
}
