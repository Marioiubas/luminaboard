import { parseMath, variablesIn, type Node } from './equivalence';
import type { StepCheck, StepLine } from './steps';
import { at, attempt, differ, inside, limitOf, whereOf, type Claim, type Where } from './truth';

/**
 * A second look at every mistake that rests on «not the same as the line above». A line may be right for another
 * reason: it holds by itself, it equals something written earlier, it is the limit that was asked, it takes the cases
 * one at a time, or it keeps to a condition that was stated. Each is worked out with numbers; what is only new (other
 * letters, another function) is left unchecked.
 */
type Lang = 'el' | 'en';
/** What is said of a line: its claims, and the lone expression when there is none. */
export interface Read { any: Claim[]; dropped: Claim[] }
export interface Tools { read: (s: string) => Read | null; tidy: (s: string) => string; lang: Lang }

const DOUBT = /^(?:Κάποια από αυτές τις τιμές δεν επαληθεύει|Some of these values do not satisfy|Απορρίφθηκε μια τιμή|A value was rejected|Η τιμή .{1,40} δεν επαληθεύει την αρχική|The value .{1,40} does not satisfy|Για εμβαδόν ολοκληρώνουμε το|For an area we integrate|Δεν έχει τις ίδιες λύσεις με την αρχική|It does not have the same solutions|Λείπει μια λύση της εξ|A solution of the equation is missing|Λείπουν οι περιορισμοί|Αυτός ο τύπος δεν είναι ίσος με τον προηγ|This formula is not equal to|Αυτή η μορφή της παραγώγου δεν|Η παράγωγος δεν βγαίνει έτσι|Χάθηκε λύση: η προηγ|A solution was lost|Τα δύο μέλη δεν είναι ίσα|The two sides are not equal|Αυτή η γραμμή δεν είναι ίση με την προηγ|This line is not equal to the|Η παράγωγος δεν είναι αυτή|That is not the derivative|Αυτός ο τύπος δεν προκύπτει|This formula does not follow|Αυτές δεν είναι οι ρίζες|Οι πράξεις μέσα στη γραμμή δεν συμφωνούν μεταξύ|These are not the roots|The sums inside this line do not agree with each|Αυτή η εξίσωση δεν είναι ίδια με της προηγούμενης|This equation is not the same as|Αυτή η γραμμή δεν (?:προκύπτει από την προηγούμενη|είναι ίση με την προηγούμενη)|Χάθηκε λύση|Το πρόσημο δεν είναι αυτό|This line (?:does not follow from|is not equal to) the|A solution was lost|The sign is not)/;
const FUNCTIONS = /^(?:arcsin|arccos|arctan|sqrt|frac|sin|cos|tan|cot|συν|ημ|εφ|σφ|abs|exp|log|ln|lim|pi)$/iu;
const NAMES = /arcsin|arccos|arctan|sqrt|frac|sin|cos|tan|cot|συν|ημ|εφ|σφ|abs|exp|log|ln|lim/giu;
const near = (a: number, b: number) => Math.abs(a - b) <= 1e-7 * Math.max(1, Math.abs(a), Math.abs(b));
const parse = (s: string): Node | null => attempt(() => parseMath(s));
const NOWHERE: Where = { at: () => false, edges: [], wavy: false };
/** «x > 0 και 1 − ln x ≥ 0», «ln x = 2, x > 0». */
const BOTH = /\s+(?:και|κι|and)\s+|,\s*(?=x\s*[<>≠])/iu;
/** «…, αφού η ln είναι 1-1»: the reason, after what it is the reason of. */
const WHY = /(?<=\S)\s*,?\s(?:αφού|αφου|επειδή|επειδη|γιατί|γιατι|διότι|διοτι|since|because)(?!\p{L}).*$/iu;
const COND = /^\s*(?:αν|για|όταν|οταν|αφού|αφου|επειδή|επειδη|if|for|when|since)\s+(?:το\s+)?([^:,]*?[<>=≤≥][^:,]*?)\s*(?::|,|\s(?:είναι|έχουμε|τότε|ισχύει)\s)\s*(?=\S)/iu;

/** Every expression that stands in a line, words left out. */
function expressions(t: string): Node[] {
  return t.split(/[=⇔:;≈]|<=?|>=?|→/).flatMap((part) => {
    const kept = part.replace(/\\?\p{L}[\p{L}\u0300-\u036f'’΄]*/gu, (w) => (w.startsWith('\\') || FUNCTIONS.test(w) || w.replace(NAMES, '').length < 3 && !/^(?:να|το|τα|με|σε|αν|τη|or|is|of|if|the|η|ή)$/iu.test(w) ? w : ' ¦ '));
    return kept.split('¦').flatMap((s) => { const e = /[-+*/^√(]/.test(s) ? parse(s.trim().replace(/^[=,.\s]+|[,.\s]+$/g, '')) : null; return e && variablesIn(e).size ? [e] : []; });
  });
}
/** The same number wherever both exist. `only`: where the line itself says that it holds. */
export function alike(ns: Node[], only: (p: Record<string, number>) => boolean = () => true): boolean {
  const vs = [...ns.reduce((s, n) => variablesIn(n, s), new Set<string>())];
  if (!vs.length || vs.length > 5) return false;
  let seen = 0;
  for (let i = 0; i < 60 && seen < 14; i++) {
    const p = Object.fromEntries(vs.map((v, k) => [v, ((i * 0.734 + k * 1.913 + 0.317) % 7.3) * (((i >> (k % 3)) & 1) && i > 5 ? -1 : 1)]));
    if (!only(p)) continue;
    const v = ns.map((n) => at(n, p));
    if (!v.every(Number.isFinite)) { if (v.some(Number.isFinite) && v.length > 1 && i > 40 && !seen) return false; continue; }
    if (!v.every((z) => near(z, v[0]))) return false;
    seen++;
  }
  return seen >= 5;
}

/** The one letter that `now` no longer has stands for a number: 2x − 2α is 2x − 6 for α = 3. */
function found(was: Node, now: Node): boolean {
  const [a, b] = [variablesIn(was), variablesIn(now)], gone = [...a].filter((v) => !b.has(v));
  if (gone.length !== 1 || [...b].some((v) => !a.has(v)) || !b.size) return false;
  const v = gone[0], pts = [0.7, 1.9, 2.6].map((z, j) => Object.fromEntries([...b].map((q, k) => [q, z + k * 0.83 + j * 0.11]))), h = (p: Record<string, number>, z: number) => at(was, { ...p, [v]: z }) - at(now, p);
  // It has to be in there in the first power: then one point gives the number, and the others confirm it.
  const [p] = pts, [h0, h1] = [h(p, 0), h(p, 1)], z = h0 / (h0 - h1);
  return Number.isFinite(z) && pts.every((q) => near(h(q, z), 0) || Math.abs(h(q, z)) < 1e-7);
}
/** A solution pasted without its exercise: no question, and no sentence to begin with. What the exercise says is then unknown. */
export const bare = (rows: string[]): boolean => !rows.slice(0, 3).some((r) => /[;?]\s*$|(?<!\p{L})(?:να\s+\p{L}{3,}|βρείτε|βρειτε|υπολογίστε|λύστε|find|solve|show that)(?!\p{L})/iu.test(r)) && ((rows[0] ?? '').replace(/\\[a-z]+/gi, ' ').match(/(?<!\p{L})\p{L}{4,}/gu) ?? []).length < 4;
/** An answer, and not something still to be solved: «1 ≤ x ≤ 4», «x = 3 ή x = −2», «κ < 5». */
const ANSWER = /^\s*(?:(?:άρα|αρα|δηλ\p{L}*\.?|οπότε|οποτε|με|για|πεδίο ορισμού:?|πεδιο ορισμου:?|πρέπει|πρεπει|ορίζεται(?:\s+για)?|so|hence)\s+)*(?:(?:-?[\d.,/√π]+\s*<=?\s*)?[xωtyκλαβμ]\s*(?:[<>]=?|=|≠)\s*-?\s*[\d.,/√()π]+\s*(?:,|ή|η|και|or|and)?\s*)+[.,;]?\s*(?:\([^()]*\)|,?\s*δεκτ\p{L}*)?\.?\s*$/iu;

/** What the exercise asks the limit of, and where. */
export function limitAsked(texts: string[]): number | null {
  for (const t of texts) {
    const m = /\\?lim\s*(?:_\s*\{\s*x\s*(?:→|⇔|\\to|->)\s*([^{}]+)\}|\(\s*x\s*(?:→|⇔|->)\s*([^()]+)\)|_?\s*x\s*(?:→|⇔|->)\s*(\S+))\s*(.+)$/u.exec(t);
    const w = m ? null : /[οό]ριο\p{L}*\s*:?\s+(.*?)\s*,?\s*(?:στο|στη θέση|όταν\s+(?:το\s+)?x\s*(?:→|⇔|->|τείνει στο))\s*(?:x\s*=\s*)?([-+]?\s*(?:∞|[\d./,√()π]+))/iu.exec(t);
    if (!m && !w) continue;
    let to = (m ? m[1] ?? m[2] ?? m[3] : w![2]).trim();
    const side = /[+⁺]\s*$/.test(to) ? 1 : /[-⁻−]\s*$/.test(to) ? -1 : 0;
    to = to.replace(/\s*\^?\s*[+⁺⁻−-]\s*$/, '');
    const n = /∞/.test(to) ? null : parse(to), f = parse((m ? m[4] : w![1]).split('=')[0].trim());
    if (!f || !/∞/.test(to) && !n) continue;
    const v = attempt(() => limitOf(f, n ? at(n, {}) : /[-−]/.test(to) ? -Infinity : Infinity, n, side as 1 | -1 | 0));
    if (v !== null) return v;
  }
  return null;
}

/** log₂x is the logarithm to base 2, and 45° an angle: said before the small digits and the sign ° are lost. */
export const plainly = (t: string): string => t.replace(/log\s*([₂-₉])/g, (_m, d: string) => `log_${d.normalize('NFKC')} `)
  .replace(/(\d+(?:[.,]\d+)?)\s*(?:\^\s*\{?\s*\\circ(?![a-z])\s*\}?|\\degree(?![a-z])|°)/g, '($1*π/180)');

/**
 * «y = x/2 και y = −x/2, δηλαδή x − 2y = 0 και x + 3y = 0». Taken together the two lines meet at one point, and every
 * line through it «follows». They were given as two lines, so each of the new ones has to be one of them.
 */
function twoLines(check: StepCheck, text: string, tidy: (s: string) => string, lang: Lang): StepCheck {
  if (!check.lines.some((l) => l.status === 'ok' && l.line > 1)) return check;
  const rows = text.split('\n'), spots = [{ x: 1.37, y: 0.61 }, { x: -2.11, y: 3.3 }, { x: 0.43, y: -1.9 }];
  const of = (row = '') => tidy(row).replace(/^\s*(?:άρα|αρα|δηλαδή|δηλαδη|οπότε|so)\s+/iu, '').split(/\s+(?:και|κι|and)\s+(?:η\s+)?|,\s+/u).map((w) => {
    const m = /^\s*([^=]*)=([^=]*?)[.;]?\s*$/u.exec(w), a = m && parse(m[1]), b = m && parse(m[2]);
    if (!m || !a || !b || [...variablesIn(a), ...variablesIn(b)].some((v) => v !== 'x' && v !== 'y')) return null;
    return { text: w.trim(), off: spots.map((p) => at(a, p) - at(b, p)), solved: m[1].trim() === 'y' && !variablesIn(b).has('y') };
  });
  const lines = check.lines.map((l): StepLine => {
    if (l.status !== 'ok' || l.line < 2) return l;
    const was = of(rows[l.line - 2]), now = of(rows[l.line - 1]);
    if (was.length !== 2 || now.length !== 2 || !was.every((w) => w?.solved) || !now.every((w) => w && !w.solved && /x/.test(w.text) && /y/.test(w.text))) return l;
    const one = (a: number[], b: number[]) => a.every((v, i) => Number.isFinite(v / b[i]) && near(v / b[i], a[0] / b[0]));
    const odd = now.find((w) => !was.some((b) => one(w!.off, b!.off)));
    if (!odd) return l;
    return { line: l.line, text: l.text, status: 'care', say: lang === 'el' ? `Η $${odd.text}$ δεν είναι καμία από τις δύο ευθείες της προηγούμενης γραμμής. Ξαναδείτε την.` : `$${odd.text}$ is neither of the two lines above. Look at it again.` };
  });
  return lines.some((l, i) => l !== check.lines[i]) ? { ...check, lines, end: check.first === null ? 'unknown' : check.end } : check;
}

export function fair(before: StepCheck, text: string, { read, tidy: tidied, lang }: Tools): StepCheck {
  const check = twoLines(before, text, (s) => tidied(plainly(s)), lang);
  if (check.first === null) return check;
  const tidy = (s: string) => tidied(plainly(s));
  const given = text.split('\n').map((t) => tidy(t).replace(/(?<!\\eta\s?)\\(?:lambda|kappa|mu|alpha|beta|omega)(?![a-z])/g, (m) => ({ l: 'λ', k: 'κ', m: 'μ', a: 'α', b: 'β', o: 'ω' })[m[1]]!));
  /** Where a condition holds; every part of «x > 0 και x ≠ 1» that can be read. */
  const holdsAt = (t: string): Where[] => t.split(/\s+(?:και|and)\s+|,\s+|&/iu).flatMap((s) => { const r = read(s), w = r?.any.length ? attempt(() => whereOf(r.any, 'x')) : null; return w ? [w] : []; });
  const setOf = (t0: string): Where | null => {
    const t = t0.replace(/\s*\(\s*(x\s*[<>]=?\s*-?\d+(?:[.,/]\d+)?)\s*\)\s*$/u, ', $1');
    // «x > 0 και 1 − ln x ≥ 0»: both.
    if (BOTH.test(t)) { const all = holdsAt(t); return all.length > 1 && all.length === t.split(BOTH).length ? { at: (x) => all.every((w) => w.at(x)), edges: all.flatMap((w) => w.edges), wavy: all.some((w) => w.wavy) } : null; }
    const r = read(t);
    return r?.any.length ? attempt(() => whereOf(r.any, 'x')) : null;
  };
  const kept = (w: Where, by: Where[]) => (by.length ? { ...inside(w, (x) => by.every((b) => b.at(x))), edges: [...w.edges, ...by.flatMap((b) => b.edges)] } : w);
  const same = (a: Where, b: Where) => { const d = differ(a, b); return d.lost === null && d.extra === null; };
  /** What a line comes to: its last part that can be read. */
  const comesTo = (t: string): Where | null => { for (const s of t.replace(/,?\s*(?:όπου\s+)?[κkνnλ]\s*∈.*$/u, '').replace(WHY, '').split('⇔').reverse()) { const w = setOf(s.replace(COND, '').trim()); if (w) return w; } return null; };
  const names = (t: string): string[] => [...new Set((read(t)?.any ?? []).flatMap((c) => c.sides).flatMap((s) => { const n = parse(s); return n ? [...variablesIn(n)] : []; }))];

  /** The numbers of «οι ρίζες είναι 1 και 4». */
  const numbers = (t: string): number[] => (t.match(/(?<![\p{L}\d_^])-?\s*\d+(?:[.,/]\d+)?(?![\p{L}\d(^])/gu) ?? []).flatMap((s) => { const n = parse(s); return n ? [at(n, {})] : []; });
  const alone = bare(given);
  /** f'(x), E(x), υ(x) in the place of its formula, the last one written above. */
  const filled = (t: string, i: number): string => t.replace(/(?<!\p{L})(\p{L})\s*(['’′΄´]{0,3})\s*\(\s*x\s*\)/gu, (m, f: string, d: string) => {
    for (let k = i; k--;) {
      const own = new RegExp(`(?<![\\p{L}(])${f}\\s*(['’′΄´]{0,3})\\s*\\(\\s*x\\s*\\)\\s*=([^<>⇔:;]+)`, 'u').exec(tidy(check.lines[k].text));
      if (!own || own[1].length !== d.length) continue;
      const e = own[2].split('=').pop()!.replace(/,.*$/u, '').trim(), n = parse(e);
      if (n && [...variablesIn(n)].every((v) => v === 'x')) return `(${e})`;
    }
    return m;
  });
  /** «Α ⇔ Β ⇔ x = 2», where every step has the same solutions, in the one letter it is about. */
  const holds = (t: string, i: number): boolean => {
    const ps = t.replace(/^[^⇔]*(?<![\p{L}\\])\p{L}{4,}[^=<>⇔]*(?:[=<>]+\s*-?\d+)?\s*,\s*(?=(?:άρα|αρα|οπότε|οποτε)\s)/iu, '').split(/⇔|,?\s*(?<!\p{L})(?:άρα|αρα|οπότε|οποτε|δηλαδή|δηλαδη|δηλ\.)(?!\p{L})/u).map((s) => s.replace(/^.*:\s*/u, '').replace(/[.;]\s*.*$/u, '').replace(/,\s*(?:που|το οποίο|η οποία|ο οποίος|which)(?!\p{L}).*$/iu, '').replace(/,?\s*(?:δεκτ|απορρ)\p{L}*.*$/iu, '').trim()).filter((s) => /[=<>≠]/.test(s) && !/^\s*[\p{Lu}Δ]\s*(?:[<>]=?|=|≠)\s*0\s*$/u.test(s)).map((s) => filled(s, i));
    // What is said after the answer («άρα πρέπει λ ≠ 2») is not a step of the same chain.
    const done = ps.findIndex((s, k) => k > 0 && ANSWER.test(s));
    if (done > 0) ps.length = done + 1;
    if (ps.length < 2 || ANSWER.test(ps[0])) return false;
    const rs = ps.map((s) => read(s)?.any ?? []), ls = [...new Set(rs.flat().flatMap((c) => c.sides).flatMap((s) => { const n = parse(s); return n ? [...variablesIn(n)] : ['?', '!']; }))];
    if (ls.length !== 1 || !rs.every((r) => r.length)) return false;
    const ws = rs.map((r) => attempt(() => whereOf(r, ls[0])));
    return ws.every(Boolean) && ws.every((w) => same(w!, ws[0]!)) && differ(ws[0]!, NOWHERE).lost !== null;
  };
  /** «V'(4) = π(80 − 48) = 32π και V'(8) = −32π»: numbers only, and each of them comes out. */
  const values = (t: string): boolean => {
    const ps = t.replace(/\\pi(?![a-z])/g, 'π').replace(WHY, '').split(/\s+(?:και|κι|and)\s+|,\s+|;\s*|(?<!\p{L})(?:άρα|αρα|οπότε|οποτε)(?!\p{L})/iu).map((z) => z.trim().replace(/[.;]$/, '').replace(/(?<=[\d)π])\s+[a-zA-Zμ][a-zA-Zμ²³/·^\d]*$/u, '')).filter(Boolean);
    let n = 0;
    return ps.length > 1 && ps.every((z) => {
      const own = /^(?:\p{L}{2,}\s+)*(\p{L})\s*(['’′΄´]*)\s*\(\s*([^()=]+)\s*\)\s*=(.+)$/u.exec(z);
      if (!own) return false;
      const rest = own[4].split('='), vs = rest.map((q) => parse(q.trim()));
      if (/^\s*[xt]\s*$/.test(own[3]) || rest.length === 1 && /^\s*\p{L}\s*\(/u.test(rest[0])) return true;
      const ks = vs.map((q) => (q && !variablesIn(q).size ? at(q, {}) : NaN));
      n++;
      return ks.every((v) => Number.isFinite(v) && Math.abs(v - ks[0]) < 6e-3 * Math.max(1, Math.abs(v)));
    }) && n > 0;
  };
  /** Right, or new; null when nothing speaks for the line. */
  const speaks = (i: number): 'ok' | 'new' | 'kept' | 'positive' | null => {
    const l = check.lines[i], t = tidy(l.text), above = check.lines.slice(0, i), start = COND.exec(tidy(given[l.line - 1] ?? ''));
    const here = COND.exec(t) ?? start, conds = here ? holdsAt(here[1].replace(/\([^()]*\p{L}{3,}[^()]*\)/gu, '')) : [], body = t.replace(COND, '').trim();
    const pieces = body.split('⇔').map((s) => s.trim()).filter(Boolean);
    // «Στην πρώτη x = 4», «στη δεύτερη x = −2»: the two equations of the line above, one by one.
    if (/^\s*(?:(?:σ|από\s+τ|απο\s+τ|η\s+)(?:την?|ην?)?\s*)(?:πρώτη|πρωτη|δεύτερη|δευτερη)(?:\s+(?:εξίσωση|εξισωση|δίνει|δινει|έχουμε|εχουμε))*\s*[,:]?\s*(?=[xtωκλμ]\s*=)/iu.test(given[l.line - 1] ?? '') && i) return 'new';
    if (/^(?:Αυτές δεν είναι οι ρίζες|These are not the roots)/.test(l.say ?? '')) {
      // ω = eˣ: the roots are those of the equation in ω.
      const xs = numbers((/(?:ρίζες|ριζες|λύσεις|λυσεις|roots|solutions)\s+(?:είναι|ειναι|are)?\s*(?:τα|οι|τις)?\s*(.*?)(?:,?\s*(?:άρα|αρα|οπότε|δηλ|so)(?!\p{L}).*)?$/iu.exec(given[l.line - 1] ?? '') ?? ['', ''])[1]);
      const poly = given.slice(0, l.line).flatMap((z) => z.split(/[:⇔]|,\s/)).flatMap((z) => read(z)?.any ?? []).filter((c) => c.sides.length === 2).flatMap((c) => { const [p, q] = c.sides.map(parse), vs = p && q ? [...variablesIn(q, variablesIn(p))] : []; return vs.length === 1 ? [(v: number) => at(p!, { [vs[0]]: v }) - at(q!, { [vs[0]]: v })] : []; });
      return xs.length > 1 && poly.some((f) => xs.every((x) => Math.abs(f(x)) < 1e-7)) ? 'ok' : null;
    }
    if (/^(?:Οι πράξεις|The sums)/.test(l.say ?? '')) {
      const line = given[l.line - 1] ?? '';
      // π(x) = αx³ − x² − x − 1: here π is a polynomial, and π(1) its value.
      if (/(?:π|\\pi)\s*\(\s*-?[\d./]+\s*\)/u.test(line) && /(?:π|\\pi)\s*\(\s*x\s*\)\s*=/u.test(given.slice(0, l.line).join('\n'))) return 'new';
      // [x² + 3x]₀^α: from 0 to a letter.
      if (/\]\s*_?\{?\s*[-\d.,]+\s*\}?\s*\^\s*\{?\s*\p{L}/u.test(line) || /\]\s*_\{?\s*\p{L}/u.test(line)) return 'new';
      // «ημ(π/2) = 1, συν(π/2) = 0 οπότε υ = −5π/2», «u = (1 + 5)/2 = 3 ή u = (1 − 5)/2 = −2»: several sums on one line.
      const sums = line.replace(/^[^:]*:\s*/u, (m) => (/\p{L}{3,}|\p{L}\s*=/u.test(m) ? '' : m)).split(/,\s+|\s+(?:ή|η|και|or|and|οπότε|οποτε|άρα|αρα|δηλαδή|so)\s+|;\s*/iu).map((z) => z.trim().replace(/[.;]$/, '')).filter(Boolean);
      const nums_ = sums.map((z) => z.split('=').filter((q, k) => k || !/^\s*[\p{L}\\]+\d?\s*$/u.test(q)).map((q) => { const n = parse(q.replace(/(?<=[\d)π}])\s+[a-zA-Zμ][a-zA-Zμ²³/·^\d]*\s*$/u, '')); return n && !variablesIn(n).size ? at(n, {}) : NaN; }));
      if (sums.length > 1 && nums_.some((v) => v.length > 1) && nums_.every((v) => v.length && v.every((q) => Number.isFinite(q) && Math.abs(q - v[0]) < 1e-7 * Math.max(1, Math.abs(q))))) return 'ok';
      // √1 = 1 > 1/2: every sign in it holds.
      const cs = body.split('⇔').flatMap((s) => read(s.replace(/^[^:=<>]*=[^:=<>]*:/u, ''))?.any ?? []);
      return cs.length && cs.every((c) => c.sides.slice(1).every((s, k) => { const [p, q] = [c.sides[k], s].map((z) => { const n = parse(z); return n && !variablesIn(n).size ? at(n, {}) : NaN; }), r = c.rels[k]; return r === '=' ? near(p, q) : r === '<' ? p < q : r === '>' ? p > q : r === '<=' ? p <= q : p >= q; })) ? 'ok' : null;
    }
    const say = l.say ?? '', full_ = given[l.line - 1] ?? '', guessed = !l.slip || /^(?:Όλα τα άλλα συμφωνούν|Everything else agrees)/.test(l.slip), kind = /ίδιες λύσεις|same solutions|^Αυτή η γραμμή δεν (?:προκύπτει|είναι ίση)|^This line (?:does not follow|is not equal)|^Χάθηκε λύση|^A solution was lost/.test(say);
    // The value that does not fit is turned away further down: «το 2 απορρίπτεται, γιατί 2 < 5».
    if (/^(?:Η τιμή|The value)/.test(say)) {
      const v = /x=\s*([-−]?[\d.,{}/]+)/.exec(say)?.[1].replace(/\{,\}/g, ',').replace('−', '-');
      const from = Number(/(?:Μπήκε στη γραμμή|came in at line|line)\s+(\d+)/.exec(say)?.[1] ?? l.line);
      return v && given.slice(Math.min(from, l.line) - 1).some((z) => /απορρ[ίι]πτ|δεν\s+(?:είναι|ειναι)\s+δεκτ|μη\s+δεκτ|(?<!\p{L})όχι\s+δεκτ|reject/iu.test(z) && new RegExp(`(?<![\\d.,/])${v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\d.,/]*\\d)`, 'u').test(z.replace(/−/g, '-'))) ? 'ok' : null;
    }
    // «x = 3 ή x = −1», and further down «το −1 απορρίπτεται».
    if (/^(?:Κάποια από αυτές|Some of these)/.test(say)) {
      const out = given.slice(l.line).filter((z) => /απορρ[ίι]πτ|reject|(?<!\p{L})(?:δεν|μη|όχι|οχι)\s+(?:είναι\s+|ειναι\s+)?δεκτ/iu.test(z)).flatMap((z) => numbers(z.replace(/−/g, '-').replace(/\([^()]*\)|(?<!\p{L})(?:γιατί|γιατι|διότι|διοτι|επειδή|επειδη|αφού|αφου|because|since)(?!\p{L}).*$/giu, ' '))), last = setOf(body), eq = setOf(given[0].replace(/^.*(?:εξίσωση|εξισωση|equation|λύσετε την|λυθεί η|λυστε την|λύστε την|λύστε τη|λυστε τη)\s*:?\s*/iu, ''));
      const bad = last && eq ? last.edges.filter((x) => last.at(x) && !eq.at(x)) : [];
      return bad.length && bad.every((x) => out.some((z) => near(z, x))) ? 'ok' : null;
    }
    // «g(x) = … = x + 3 → 6», where x goes to the 3 of the exercise.
    if (/δεν είναι ίση με την προηγούμενη|is not equal to the one before/.test(say) && /^\s*[-−]?\s*[\d.,/]+\s*\.?\s*$/.test(l.text)) {
      const m = /=\s*([^=<>⇔→]*x[^=<>⇔→]*?)\s*(?:⇔|→)\s*([-−]?\s*[\d.,/]*\d)\s*\.?\s*$/u.exec(full_), to = /(?:→|lim[^\d]*?|x_?0\s*=)\s*(-?[\d.,/]*\d)/u.exec(given[0].replace(/−/g, '-')), n = m ? parse(m[1]) : null, is = m ? parse(m[2]) : null, x = to ? parse(to[1]) : null;
      return n && is && x && near(at(n, { x: at(x, {}) }), at(is, {})) ? 'ok' : null;
    }
    // «Αν 1 ≤ x ≤ 5: A(x) = 4», «Αν x > 5: A(x) = …»: another case, not the next step.
    if (/δεν είναι ίση με την προηγούμενη|is not equal to the one before/.test(say) && l.line > 1 && check.lines[i - 1]?.line !== l.line) {
      const on = (z = '') => /^\s*(?:\S{1,2}\))?\s*(?:αν|για|όταν|οταν|if|for|when)\s+((?:[^:=,]|(?<=[<>])=)*x(?:[^:=,]|(?<=[<>])=)*?)\s*[:,]/iu.exec(tidy(z))?.[1], [p, q] = [on(given[l.line - 2]), on(given[l.line - 1])].map((z) => (z && /[<>≤≥]/.test(z) ? setOf(z) : null));
      if (p && q && !p.edges.concat(q.edges, [-1e3, 1e3]).some((e) => [e - 1e-3, e, e + 1e-3].some((x) => p.at(x) && q.at(x)))) {
        // What the line says after its own first sign must still agree with itself.
        const own = tidy(given[l.line - 1]).replace(/^.*?[<>≤≥]=?[^:,]*[:,]/u, '').split('=').slice(1).map((z) => parse(z.trim().replace(/[.;,]$/, '')));
        return own.every((n) => n && [0.37, 2.9, 7.3].every((x) => near(at(n, { x }), at(own[0]!, { x })))) ? 'new' : null;
      }
    }
    // ΜΑ = 2ΜΒ ⇔ ΜΑ² = 4ΜΒ²: two letters are one length.
    if (/^(?:Αυτός ο τύπος δεν προκύπτει|This formula does not follow)/.test(say)) {
      // «y = x/2 και y = −x/2, δηλαδή x − 2y = 0 και x + 2y = 0»: each of them is one of the line before.
      const eqs = (z = '') => tidy(z).replace(/^\s*(?:άρα|αρα|δηλαδή|δηλαδη|οπότε|so)\s+/iu, '').split(/\s+(?:και|κι|ή|and|or)\s+|,\s+/u).map((w) => /^([^=]*)=([^=]*)$/u.exec(w.trim().replace(/^.*\p{L}{4,}\s+/u, ''))).map((m) => (m ? [parse(m[1]), parse(m[2])] : null));
      const mine = eqs(given[l.line - 1]), theirs = eqs(given[l.line - 2]).filter((w) => w?.[0] && w[1]), spots = [{ x: 1.37, y: 0.61 }, { x: -2.11, y: 3.3 }, { x: 0.43, y: -1.9 }];
      const ratio = (a: (typeof mine)[number], b: (typeof mine)[number]) => { const ks = spots.map((p) => (at(a![0]!, p) - at(a![1]!, p)) / (at(b![0]!, p) - at(b![1]!, p))); return ks.every((k) => Number.isFinite(k) && k !== 0 && near(k, ks[0])); };
      if (mine.length > 1 && theirs.length >= mine.length && mine.every((a) => a?.[0] && a[1] && theirs.some((b) => ratio(a, b)))) return 'ok';
      const sq = /^\s*(\d*)\s*(\p{Lu}{2})\s*(?:²|\^\s*2)\s*=\s*(\d*)\s*(\p{Lu}{2})\s*(?:²|\^\s*2)\s*$/u.exec(l.text), was = above.map((z) => /^\s*(\d*)\s*(\p{Lu}{2})\s*=\s*(\d*)\s*(\p{Lu}{2})\s*$/u.exec(z.text)).filter(Boolean).pop();
      if (sq && was && sq[2] === was[2] && sq[4] === was[4]) { const [a, b, c, d] = [sq[1], sq[3], was[1], was[3]].map((z) => Number(z || 1)); if (near(a / b, (c / d) ** 2)) return 'ok'; }
    }
    // «Η x = −1 απορρίπτεται, γιατί δεν ικανοποιεί τη x ≥ 1», with that condition further up.
    if (/^(?:Απορρίφθηκε|A value was rejected)/.test(say)) {
      const said = full_.replace(/−/g, '-'), v = /(?<!\p{L})x\s*=\s*(-?[\d.,/]*\d)/u.exec(said)?.[1], x = v ? at(parse(v)!, {}) : NaN, c = /(?<!\p{L})x\s*([<>]=?)\s*(-?[\d.,/]*\d)(?![\d\p{L}(^*/])/gu;
      const why = [...said.matchAll(c)].map((m) => m[0].replace(/\s/g, '')), before = given.slice(0, l.line - 1).flatMap((z) => [...z.replace(/−/g, '-').matchAll(c)].map((m) => m[0].replace(/\s/g, '')));
      return Number.isFinite(x) && why.some((z) => before.includes(z) && setOf(z)?.at(x) === false) ? 'ok' : null;
    }
    // «Στο (0, 6) είναι 12 − 2x > 0, άρα V'(x) = 0 μόνο για x = 2»: the zero itself comes out.
    const zero = /(?<!\p{L})(\p{L}\s*['’′΄´]+\s*\(\s*x\s*\))\s*=\s*0\s+(?:μόνο\s+|μονο\s+|ακριβώς\s+)?(?:για|όταν|οταν|στο|for|at)\s+x\s*=\s*(-?[\d.,/]*\d)/u.exec(full_.replace(/−/g, '-'));
    if (zero && /δεν είναι ίση|δεν προκύπτει|is not equal|does not follow/.test(say)) { const f = filled(zero[1], i), n = f === zero[1] ? null : parse(f), x = parse(zero[2]); if (n && x && near(at(n, { x: at(x, {}) }), 0)) return 'ok'; }
    // «Οι τιμές x = 2κπ + π απορρίπτονται»: they are not the solutions, and the line says so.
    if (kind && /απορρ[ίι]πτ|reject/iu.test(full_) && /[κkνn]\s*π|π\s*[κkνn]/u.test(full_)) {
      const w = setOf(full_.replace(/\s*(?:απορρ|reject).*$/iu, '').replace(/^.*?(?=x\s*=)/u, '').replace(/\s+(?:και|and)\s+/gu, ' ή ')), eq = setOf(given[0]);
      if (w && eq && w.edges.filter((e) => w.at(e)).length > 1 && w.edges.every((e) => !w.at(e) || !eq.at(e))) return 'ok';
    }
    // «Αν x > 0, αυτό σημαίνει 1 < x < 2, ενώ αν x < 0, σημαίνει −2 < x < −1»: the cases of one line, together.
    const cases = full_.replace(/−/g, '-').split(/(?<!\p{L})(?:αν|για|όταν|οταν|if|for)\s+(?=(?:[-\d.,/]+\s*<=?\s*)?x\s*[<>])/iu).slice(1);
    if (kind && cases.length > 1) {
      const ws = cases.map((z) => {
        const m = /^((?:[-\d.,/]+\s*<=?\s*)?x\s*[<>]=?\s*-?[\d.,/]*\d)\s*[,:]?\s*(.*)$/su.exec(z), on = m ? setOf(m[1]) : null, last = m ? m[2].split(/⇔|(?<!\p{L})(?:άρα|αρα|οπότε|δηλαδή)(?!\p{L})/u).pop()!.replace(/,?\s*(?:ενώ|ενω|και|while|and)?\s*[.;,]?\s*$/u, '') : '';
        const w = on ? comesTo(last.replace(/^.*\p{L}{3,}\s+(?=[-\dx])/u, '')) : null;
        return on && w ? kept(w, [on]) : null;
      });
      if (ws.every(Boolean)) {
        const all: Where = { at: (x) => ws.some((w) => w!.at(x)), edges: ws.flatMap((w) => w!.edges), wavy: false };
        if (above.some((z) => { const w = comesTo(tidy(z.text)); return w && same(w, all); })) return 'ok';
      }
    }
    // P(x) = (x − 1)(x² − x − 6), then «x² − x − 6 = 0 ⇔ …» alone, and all the roots in the answer.
    if (/^(?:Χάθηκε λύση|A solution was lost)/.test(say) && l.text.split('=').length === 2 && !/(?<!\p{L})(?:ή|or)(?!\p{L})/u.test(l.text)) {
      const mine = setOf(l.text), left = l.text.split('=')[0].replace(/\s/g, ''), eq = setOf(given[0].replace(/^.*?(?:(?:εξίσωση|εξισωση|equation|λυθεί|λυθει|λύστε|λυστε|λύσετε|λυσετε)\s*(?:η|την?|το)?\s*:?\s*)/iu, ''));
      if (mine && eq && given.slice(0, l.line - 1).some((z) => new RegExp(`\\)\\*?\\(${left.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\)|\\(${left.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\)\\*?\\(`).test(z.replace(/\s/g, ''))) && mine.edges.every((x) => !mine.at(x) || eq.at(x))) {
        const lost = eq.edges.filter((x) => eq.at(x) && !mine.at(x)), after = given.slice(l.line).flatMap((z) => numbers(z.replace(/−/g, '-')));
        if (lost.length && lost.every((x) => after.some((z) => near(z, x)))) return 'new';
      }
    }
    if (kind && guessed) {
      // «Για 0 ≤ x < 1: 2x − 1 = 0 ⇔ …» and then «Για 1 ≤ x ≤ 2: x + 3 = 0 ⇔ …»: each piece has an equation of its own.
      if (COND.test(full_) && above.some((z) => COND.test(given[z.line - 1] ?? '')) && holds(full_.replace(COND, ''), i)) return 'new';
      // «1 ≤ x ≤ 4», and under it a second inequality with its own solution.
      const ends_ = given.slice(Math.max(0, l.line - 4), l.line - 1).map((z) => z.split(/⇔|:/).pop()!.replace(/^.*?(?:\)|(?<!\p{L})(?:άρα|αρα|δηλαδή|δηλαδη|οπότε|οποτε))\s*(?=[-\dxωtκλ])/u, ''));
      if (above.length && ends_.some((z) => ANSWER.test(z)) && holds(full_, i)) return 'new';
      // «Κοινές λύσεις: 2 < x ≤ 4», of the two above it.
      if (/κοιν|συναλήθ|συναληθ|ταυτόχρ|συγχρόνως|common|both/iu.test(full_)) {
        const mine = comesTo(full_.replace(/^.*(?:κοιν|συναλ|ταυτ|συγχρ|common|both)\p{L}*(?:\s+\p{L}+)*\s*:?\s*/iu, '')), two = ends_.map((z) => (ANSWER.test(z) ? setOf(z.replace(/^\s*(?:άρα|αρα|δηλαδή)\s*/iu, '')) : null)).filter((z): z is Where => Boolean(z)).slice(-2);
        if (mine && two.length === 2 && same(mine, kept(two[0], [two[1]]))) return 'ok';
      }
      // 2x = κ + x and then x = κ: the same equation, a number of times over.
      const eq = (t: string) => { const c = read(t)?.any ?? []; const q = c.length === 1 && c[0].sides.length === 2 && c[0].rels[0] === '=' ? c[0].sides.map(parse) : []; return q[0] && q[1] ? { p: q[0], q: q[1], v: variablesIn(q[1], variablesIn(q[0])) } : null; };
      const [e1, e2] = [above.length ? eq(tidy(above[i - 1].text)) : null, eq(body)];
      if (e1 && e2 && e1.v.size > 1 && e1.v.size === e2.v.size && [...e1.v].every((v) => e2.v.has(v))) {
        const k = Array.from({ length: 8 }, (_x, j) => { const p = Object.fromEntries([...e1.v].map((q, m) => [q, 0.37 + j * 0.91 + m * 1.3 * (j % 2 ? 1 : -1)])); return (at(e1.p, p) - at(e1.q, p)) / (at(e2.p, p) - at(e2.q, p)); });
        if (k.every((z) => Number.isFinite(z) && Math.abs(z) > 1e-9 && near(z, k[0]))) return 'ok';
      }
      // «E'(x) = 0 ⇔ x = 5», with the E'(x) of a line above.
      if (/['’′΄´]\s*\(\s*x\s*\)/u.test(full_) && holds(full_, i)) return 'ok';
      if (values(full_)) return 'new';
      if (/(?<!\p{L})(?:υπάρχει|υπαρχει|there is|Bolzano)(?!\p{L})/iu.test(full_)) return 'new';
      // u = lnx: «x = 1 → u = 0, x = e → u = 1».
      const ends = [...full_.matchAll(/(?<!\p{L})x\s*=\s*([^,;:⇔=→]+?)\s*(?:⇔|→|:|,?\s*(?:τότε|τοτε|άρα|είναι|έχουμε))\s*(?:το\s+)?([uωyt])\s*=\s*([^,;:⇔→]+?)(?=\s*(?:$|[,;.]|και\s))/gu)];
      const by = ends.length ? given.slice(0, l.line).map((z) => new RegExp(`(?<!\\p{L})${ends[0][2]}\\s*=\\s*([^,;=]*x[^,;=]*)`, 'u').exec(z)?.[1]).filter(Boolean).pop() : undefined, g = by ? parse(by.replace(/\s*(?:άρα|αρα|οπότε|τότε).*$/u, '')) : null;
      if (g && ends.every((e) => { const [a, b] = [parse(e[1]), parse(e[3].split('=').pop()!)]; return a && b && near(at(g, { x: at(a, {}) }), at(b, {})); })) return 'ok';
    }
    // Only the exercise could say that nothing else is meant: t ≥ 0, x in [0, 2π], x > 0.
    if (/^(?:Χάθηκε λύση|Λείπει μια λύση|A solution)/.test(say) || kind && /ίδιες|same sol/.test(say)) {
      const t0 = text.split('\n')[l.line - 1] ?? '';
      if (alone && /(?<!\p{L})t(?!\p{L})/u.test(t0) && !/(?<!\p{L})x(?!\p{L}|\s*['’′΄(])/u.test(t0)) {
        const [a, b] = [i ? above[i - 1].text : '', l.text].map((z) => comesTo(tidy(z).replace(/(?<![^\P{L}π])t(?!\p{L}|\s*['’′΄(])/gu, 'x')));
        if (/^(?:Χάθηκε|Λείπει|A sol)/.test(say) || a && b && differ(a, b).extra === null) return 'kept';
      }
      const was = above.length ? comesTo(tidy(above[i - 1].text)) : null, now = comesTo(body);
      if (alone && guessed && was?.wavy && now && !now.wavy && differ(was, now).extra === null) {
        const mine = now.edges.filter((e) => now.at(e)), all = was.edges.filter((e) => was.at(e));
        if (mine.length > 1 && all.every((e) => e < Math.min(...mine) - 1e-6 || e > Math.max(...mine) + 1e-6 || mine.some((m) => Math.abs(m - e) < 1e-6))) return 'kept';
      }
    }
    // ∫ f = −2, and then E = |−2| or 2 − (−2): the integral itself is right.
    if (/^(?:Για εμβαδόν|For an area)/.test(say)) {
      const own = /(?:=|είναι|is)\s*([-−]?[^=]*)$/u.exec(full_.replace(/[.;]\s*$/, '')), n = own ? parse(own[1].trim()) : null, neg = Boolean(n) && !variablesIn(n!).size && at(n!, {}) < 0;
      return !/^\s*(?:[Άα]ρα\s+)?[ΕE]\s*(?:\([^()]*\))?\s*=/u.test(full_) && neg && given.slice(l.line).some((z) => { const e = /(?<!\p{L})[ΕE]\d?\s*(?:\([^()]*\))?\s*=(.*)$/u.exec(z), v = e ? parse(e[1].split(/[=≈]/).pop()!.replace(/\s*(?:τ\.\s*μ\.?|τμ|cm²|m²).*$/u, '').replace(/[.;]\s*$/, '').trim()) : null; return Boolean(v) && !variablesIn(v!).size && at(v!, {}) > 0; }) ? 'ok' : null;
    }
    // «Αν υ < 30 τότε K'(υ) < 0, αν υ > 30 τότε K'(υ) > 0», of a speed: nobody means −40.
    if (/^(?:Το πρόσημο|The sign)/.test(say)) {
      const raw_ = text.split('\n'), here_ = raw_[l.line - 1] ?? '', cs = [...here_.matchAll(/(?<![<>≤≥\d]\s*)(?<!\p{L})(\p{L})\s*([<>])\s*(\d+(?:[.,/]\d+)?)[^<>=;]*?(\p{L})\s*(['’′΄´]+)\s*\(\s*\1\s*\)\s*([<>])\s*0/gu)], v = cs[0]?.[1];
            const all_ = Boolean(v) && cs.length === (here_.match(/['’′΄´]\s*\(/gu) ?? []).length, stated = all_ && raw_.slice(0, l.line).some((z) => new RegExp(`(?<!\\p{L})${v}\\s*>\\s*0(?![.,\\d])|(?<!\\p{L}|\\d)0\\s*<\\s*${v}(?!\\p{L})`, 'u').test(z));
      const right = all_ && (stated || v !== 'x') && cs.every((c) => {
        const f = raw_.slice(0, l.line - 1).map((z) => new RegExp(`(?<!\\p{L})${c[4]}\\s*['’′΄´]{${c[5].length}}\\s*\\(\\s*${v}\\s*\\)\\s*=([^<>⇔⇒]+)`, 'u').exec(z)?.[1]).filter((z) => z?.includes(v)).pop(), n = f ? parse(tidy(f).split('=').pop()!.replace(/[.,;]$/, '').trim()) : null, a = parse(c[3]);
        if (!n || !a || [...variablesIn(n)].some((q) => q !== v)) return false;
        const e = at(a, {});
        return [0.02, 0.2, 0.5, 0.8, 0.98].every((k) => { const y = at(n, { [v]: c[2] === '<' ? e * k : e / k }); return c[6] === '<' ? y < 0 : y > 0; });
      });
      if (right) return stated ? 'ok' : 'positive';
    }
    if (/^Λείπουν οι περιορισμοί/.test(say)) return alone && /^\s*(?:πρέπει|πρεπει|ορίζεται|οριζεται|περιορισμ)/iu.test(given[0]) ? 'new' : null;
    // f'(x) = 2x − 2α and then f'(x) = 2x − 6: α was found somewhere we cannot see.
    if (/^(?:Αυτός ο τύπος δεν είναι ίσος|This formula is not equal|Αυτή η μορφή της παραγώγου|Η παράγωγος δεν βγαίνει έτσι)/.test(say)) {
      const mine = parse(body.split('=').pop()!.replace(/[.,;]$/, '').trim()), head = body.split('=')[0].replace(/^.*(?<!\p{L})(?:άρα|αρα|οπότε|είναι|so)\s+/iu, '').replace(/\s/g, ''), old = above.map((z) => tidy(z.text)).filter((z) => z.replace(/\s/g, '').includes(`${head}=`)).flatMap((z) => { const n = parse(z.split('=').pop()!.replace(/[.,;]$/, '').trim()); return n ? [n] : []; }).pop();
      return mine && old && found(old, mine) ? 'new' : null;
    }
    // «για x = 0: 1 + (y − 3)² = 13»: a number put into an equation written above.
    const put = /(?<!\p{L})(\p{L})\s*=\s*(-?[\d.,/]+)\s*:\s*(.+)$/u.exec(given[l.line - 1] ?? '');
    if (put) {
      const v = put[1], n = parse(put[2]), to = n ? at(n, {}) : NaN, eq = read(put[3].split(/⇔|,\s/)[0])?.any ?? [];
      const f = eq.length === 1 && eq[0].sides.length === 2 && eq[0].rels[0] === '=' ? eq[0].sides.map(parse) : [];
      const own = f[0] && f[1] ? variablesIn(f[1], variablesIn(f[0])) : new Set<string>();
      if (Number.isFinite(to) && own.size && !own.has(v)) for (const o of above.flatMap((z) => read(tidy(z.text))?.any ?? [])) {
        const g = o.sides.length === 2 && o.rels[0] === '=' ? o.sides.map(parse) : [];
        const vs = g[0] && g[1] ? variablesIn(g[1], variablesIn(g[0])) : new Set<string>();
        if (!vs.has(v) || vs.size < 2) continue;
        const k = Array.from({ length: 9 }, (_x, j) => {
          const p = { ...Object.fromEntries([...vs, ...own].map((q, m) => [q, 0.37 + j * 0.91 + m * 1.3])), [v]: to };
          return (at(f[0]!, p) - at(f[1]!, p)) / (at(g[0]!, p) - at(g[1]!, p));
        });
        if (k.every((z) => Number.isFinite(z) && Math.abs(z) > 1e-9 && near(z, k[0]))) return 'ok';
      }
    }
    if (/^=/.test(body) || !/[=<>]/.test(body)) {
      const e = expressions(body)[0], old = above.flatMap((z) => expressions(tidy(z.text)));
      if (e && old.some((o) => alike([o, e]))) return 'ok';
    }
    // «Αν x < 1: f(x) = −1/(x + 1)», under the line of x > 1: compared with the formula of the exercise, where this case holds.
    if (conds.length && !/[<>]|['’′]/.test(body)) {
      // Every side has to be read whole: a letter left out would make «3βx²» look like something else.
      const sides = body.replace(/→.*$/u, '').split(/[=≈]/).map((z) => z.trim()).filter((z) => z && !/^[fghφF]\s*\(\s*x\s*\)$/u.test(z)).map((z) => parse(z.replace(/[.,;]$/, ''))), old = expressions(given[0]).filter((n) => n.k === 'bin' || n.k === 'fn');
      if (sides.length && sides.every((e) => e && old.some((o) => alike([o, e], (p) => p.x !== undefined && conds.every((w) => w.at(p.x)))))) return 'ok';
    }
    if (/^(?:Χάθηκε λύση|A solution|A root)/.test(l.say ?? '')) {
      const line = text.split('\n')[l.line - 1] ?? '', nums = numbers(body);
      // x = (5 ± 1)/2, δηλ. 3 ή 2.
      const pm = /=\s*([^=:;]*±[^=:;,]*?)\s*,?\s*(?:δηλ(?:αδή)?\.?|άρα|οπότε|ή|=)\s*[^=]*$/u.exec(line), two = pm ? ['+', '-'].map((s) => { const n = parse(tidy(pm[1].replace('±', s))); return n && !variablesIn(n).size ? at(n, {}) : NaN; }) : [];
      if (two.length && !/[=<>]/.test(body) && nums.length === 2 && two.every((v) => nums.some((n) => near(n, v)))) return 'ok';
      // «Η πρώτη δίνει x = 4. Η δεύτερη: 3x = 2, άρα x = 2/3»: every case of the line above, one after the other.
      if (/πρώτη|πρωτη|first/iu.test(line) && /δεύτερη|δευτερη|second/iu.test(line)) {
        const each = [...line.matchAll(/(?<![\p{L}\d)])x\s*=\s*(-?[\d./]*\d)(?![\d\p{L}(^])/gu)].map((m) => `x = ${m[1]}`), all = each.length > 1 ? setOf(each.join(' ή ')) : null;
        if (all && above.some((z) => { const w = comesTo(tidy(z.text)); return w && same(w, all); })) return 'ok';
      }
    }
    // After «λ² − 4 = (λ − 2)(λ + 2)», which always holds, an equation is a new one.
    if (/ίδιες λύσεις|same solutions/.test(l.say ?? '') && !l.slip && above.length) {
      const c = read(tidy(above[i - 1].text))?.any ?? [], s = c.length === 1 && c[0].rels.every((r) => r === '=') ? c[0].sides.map(parse) : [];
      if (s.length === 2 && s.every(Boolean) && s.some((n) => variablesIn(n!).size) && alike(s as Node[])) return 'new';
    }
    // f given in pieces: which formula f(1) takes is not read here.
    if (/^(?:Τα δύο μέλη δεν|The two sides are not)/.test(l.say ?? '') && /(?<!\p{L})([fgh])\s*\(\s*x\s*\)\s*=.*(?<!\p{L})\1\s*\(\s*x\s*\)\s*=/u.test(given[0]) && /(?<!\p{L})[fgh]\s*\(\s*-?[\d./]+\s*\)/u.test(given[l.line - 1] ?? '')) return 'new';
    // |f(x)| = √(x² + 4), and f(x) < 0 was shown: −f(x) = √(x² + 4).
    const sized = /\|\s*([fgh])\s*\(\s*x\s*\)\s*\|/u.exec(given.slice(0, l.line).join('\n'))?.[1], sign = sized ? new RegExp(`(?<!\\p{L}|\\|)${sized}\\s*\\(\\s*x\\s*\\)\\s*([<>])\\s*0`, 'u').exec(given.slice(0, l.line).join('\n'))?.[1] : undefined;
    if (sign && new RegExp(`^\\s*${sign === '<' ? '[-−]' : ''}\\s*${sized}\\s*\\(\\s*x\\s*\\)\\s*=`, 'u').test(body.split(/δηλαδή|δηλ\.?|άρα|αρα|οπότε/u).pop()!)) return 'new';
    // √(x² + 6x) = x√(1 + 6/x) for x > 0: true by itself. A chain is judged side by side, so the whole line is read.
    const full = (given[l.line - 1] ?? '').replace(COND, '').trim();
    if (!/^=/.test(full) && /[=<>]/.test(full)) {
      const chain = full.split('⇔').map((s) => s.trim()).filter(Boolean).map((s) => read(s)?.any ?? []);
      const true_ = (c: Claim) => { const ns = c.rels.every((r) => r === '=') ? c.sides.map(parse) : []; return ns.length > 1 && ns.every(Boolean) && alike(ns as Node[], (p) => p.x === undefined || conds.every((w) => w.at(p.x))); };
      if (chain.length && chain.every((c) => c.length === 1 && true_(c[0]))) return 'ok';
    }
    // The limit that was asked, after a line of algebra without «lim».
    const said = pieces.length ? pieces[pieces.length - 1].split(/[=≈]/).pop()! : '', value = /[<>]/.test(body) ? null : parse(said.replace(/^.*(?<!\p{L})(?:είναι|κάνει|ισούται με|βγαίνει|is)\s+/iu, ''));
    if (value && !variablesIn(value).size) { const v = limitAsked(given.slice(0, 3)); if (v !== null && near(v, at(value, {}))) return 'ok'; }

    const mine = comesTo(body);
    if (mine) {
      const stated = above.filter((z) => /πρέπει|περιορισμ|ορίζεται|πεδίο|πεδιο|must|domain|(?<!\p{L})με(?!\p{L})/iu.test(z.text)).flatMap((z) => holdsAt(tidy(z.text).replace(/^.*?(?:πρέπει|περιορισμ\p{L}*\s*:?|ορίζεται\s+(?:για|όταν|αν)|must have|must)\s*(?:να\s+(?:είναι|ισχύει)\s+)?:?/iu, '')).filter((w) => { const d = differ(w, NOWHERE); return d.lost !== null; }));
      const by = [...conds, ...stated.filter((w) => !w.wavy)];
      const olds = above.flatMap((z) => tidy(z.text).split(/⇔|:\s|,?\s*(?<!\p{L})(?:δηλ(?:αδή|αδη)?|άρα|αρα|οπότε|οποτε)(?!\p{L})\.?/u)).flatMap((s) => { const w = setOf(s.replace(COND, '')); return w ? [w] : []; });
      if (by.length && olds.some((w) => same(kept(w, by), kept(mine, by)) && differ(kept(w, by), NOWHERE).lost !== null)) return 'ok';
      // «x = 3 (x > 0)»: a condition of the student's own, which the exercise may or may not give.
      const own = /(?:[,;]\s*(?:με\s+|για\s+)?|\(\s*)(x\s*[<>]=?\s*-?\d+(?:[.,/]\d+)?)\s*\)?\s*$/u.exec(given[l.line - 1] ?? ''), only = own ? setOf(own[1]) : null;
      if (only && differ(mine, NOWHERE).lost !== null && olds.some((w) => same(kept(w, [only]), kept(mine, [only])) && differ(kept(w, [only]), NOWHERE).lost !== null)) return 'kept';
      // The same solutions as an earlier line, after something else in between.
      if (olds.some((w) => same(w, mine) && differ(w, NOWHERE).lost !== null)) return 'ok';
      // One case at a time, with a change of unknown or a remark in between.
      let all: Where = mine;
      const next = check.lines.slice(i + 1).filter((z) => z.line - l.line <= 4);
      for (const z of [null, ...next]) {
        const w = z ? comesTo(tidy(z.text)) : null;
        if (z && !w) continue;
        if (w) { const a = all; all = { at: (x) => a.at(x) || w.at(x), edges: [...a.edges, ...w.edges], wavy: a.wavy || w.wavy }; }
        if (w && olds.some((o) => same(o, w))) break;
        if (w && olds.some((o) => same(o, all))) return 'ok';
      }
      // The cases before it, on the same line or just above: 2ˣ = 2 ⇒ x = 1, 2ˣ = ¼ ⇒ x = −2.
      all = mine;
      for (let j = i - 1; j >= 0 && l.line - check.lines[j].line <= 3; j--) {
        const w = comesTo(tidy(check.lines[j].text));
        if (!w) continue;
        // A line that already has everything is the whole, not a case.
        if (olds.some((o) => same(o, w)) && differ(mine, w).lost === null && differ(w, mine).lost !== null) break;
        const a = all;
        all = { at: (x) => a.at(x) || w.at(x), edges: [...a.edges, ...w.edges], wavy: a.wavy || w.wavy };
        if (!same(w, all) && olds.some((o) => same(o, all))) return 'ok';
      }
    }
    // π(x) = …, υ(x) = …: functions nobody had named.
    const called = [...body.matchAll(/(?<!\p{L})([\p{L}])\s*\(\s*x\s*\)\s*=/gu)].map((m) => m[1]);
    if (called.length && called.every((f) => !above.some((z) => new RegExp(`(?<!\\p{L})${f}\\s*\\(`, 'u').test(z.text)))) return 'new';
    const [now, before] = [names(body), above.flatMap((z) => names(tidy(z.text)))];
    if (/ίδιες λύσεις|same solutions/.test(l.say ?? '') && !l.slip && now.length && now.every((v) => !before.includes(v))) return 'new';
    // h(u) = √u: a derivative written with u inside it.
    if (/^(?:Η παράγωγος δεν|That is not the derivative)/.test(l.say ?? '')) return /(?<!\p{L})([uω])\s*['’′]/u.test(given[l.line - 1] ?? '') && /(?<!\p{L})[uω]\s*=[^=]*x/u.test(given.slice(0, l.line).join('\n')) ? 'new' : null;
    // «x³ = 1 ⇔ x = 1 και x³ = 8 ⇔ x = 2»: two cases, each worked out on its own.
    const apart = (given[l.line - 1] ?? '').replace(/^\s*(?:[Άα]ρα|[Οο]π[όο]τε)\s+/u, '').replace(/,\s+[^=<>]*$/u, '').split(/\s+(?:και|and)\s+|,\s+/iu);
    if (apart.length > 1 && apart.every((z) => z.includes('⇔'))) {
      const each = apart.map((z) => z.split('⇔').map((s) => { const c = read(s.trim())?.any ?? [], ls = [...new Set(c.flatMap((q) => q.sides).flatMap((q) => { const n = parse(q); return n ? [...variablesIn(n)] : []; }))]; return c.length && ls.length === 1 ? attempt(() => whereOf(c, ls[0])) : null; }));
      if (each.every((ws) => ws.every(Boolean) && ws.every((w) => same(w!, ws[0]!)))) return 'new';
    }
    // «λ = 6 ή λ = −2», and then x = −λ/2: a letter that nothing since the start speaks of.
    const since = check.lines.slice(Math.max(0, check.lines.slice(0, i).map((z) => z.status).lastIndexOf('start')), i), told = /(?:^|\s)(\p{L})(?:_?\d)?\s*=/u.exec(body)?.[1];
    if (/ίδιες λύσεις|same solutions/.test(l.say ?? '') && !l.slip && told && now.length > 1 && since.length && !since.some((z) => names(tidy(z.text)).includes(told))) return 'new';
    // y = 2x + β, and then «d(Ο, ε) = ρ»: a condition on β alone.
    if (/^(?:Αυτός ο τύπος δεν προκύπτει|This formula does not follow)/.test(l.say ?? '') && new Set(body.replace(/^.*:/u, '').split('=').flatMap((e) => { const n = parse(e.trim()); return n ? [...variablesIn(n)] : ['', '?']; })).size === 1 && /πρ[έε]πει|[Αα]πόσταση|αποσταση|(?<!\p{L})d\s*\(|must/u.test(given[l.line - 1] ?? '') && since.some((z) => names(tidy(z.text)).length > 2)) return 'new';
    return null;
  };

  let taken = false, wrong = false;
  const lines = check.lines.map((l, i): StepLine => {
    if (l.status !== 'wrong') return l.status === 'follows' && taken && !wrong ? { ...l, status: 'ok' } : l;
    const v = wrong || !DOUBT.test(l.say ?? '') ? null : attempt(() => speaks(i));
    if (!v) { wrong = true; return l; }
    taken = true;
    if (v === 'positive') return { line: l.line, text: l.text, status: 'care', say: lang === 'el' ? 'Σωστό για θετικές τιμές. Δείτε ότι το λέει η άσκηση, ή γράψτε το.' : 'Right for positive values. See that the exercise says so, or write it.' };
    if (v === 'kept') return { line: l.line, text: l.text, status: 'care', say: lang === 'el' ? 'Κρατήθηκαν μόνο οι τιμές που ταιριάζουν στη συνθήκη που γράψατε. Δείτε ότι τη δίνει η άσκηση.' : 'Only the values that fit your condition were kept. See that the exercise gives it.' };
    return v === 'ok' ? { line: l.line, text: l.text, status: 'ok' } : { line: l.line, text: l.text, status: 'unsure', say: lang === 'el' ? 'Εδώ αρχίζει κάτι νέο: δεν μπορώ να ελέγξω αυτή τη γραμμή με βεβαιότητα.' : 'Something new starts here: I cannot check this line with certainty.' };
  });
  if (!taken) return check;
  const first = lines.find((l) => l.status === 'wrong')?.line ?? null;
  return { ...check, lines, first, end: first === null && check.end === 'wrong' ? 'unknown' : check.end };
}
