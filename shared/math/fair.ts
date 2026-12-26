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

const DOUBT = /^(?:Χάθηκε λύση: η προηγ|A solution was lost|Τα δύο μέλη δεν είναι ίσα|The two sides are not equal|Αυτή η γραμμή δεν είναι ίση με την προηγ|This line is not equal to the|Η παράγωγος δεν είναι αυτή|That is not the derivative|Αυτός ο τύπος δεν προκύπτει|This formula does not follow|Αυτές δεν είναι οι ρίζες|Οι πράξεις μέσα στη γραμμή δεν συμφωνούν μεταξύ|These are not the roots|The sums inside this line do not agree with each|Αυτή η εξίσωση δεν είναι ίδια με της προηγούμενης|This equation is not the same as|Αυτή η γραμμή δεν (?:προκύπτει από την προηγούμενη|είναι ίση με την προηγούμενη)|Χάθηκε λύση|Το πρόσημο δεν είναι αυτό|This line (?:does not follow from|is not equal to) the|A solution was lost|The sign is not)/;
const FUNCTIONS = /^(?:arcsin|arccos|arctan|sqrt|frac|sin|cos|tan|cot|συν|ημ|εφ|σφ|abs|exp|log|ln|lim|pi)$/iu;
const NAMES = /arcsin|arccos|arctan|sqrt|frac|sin|cos|tan|cot|συν|ημ|εφ|σφ|abs|exp|log|ln|lim/giu;
const near = (a: number, b: number) => Math.abs(a - b) <= 1e-7 * Math.max(1, Math.abs(a), Math.abs(b));
const parse = (s: string): Node | null => attempt(() => parseMath(s));
const NOWHERE: Where = { at: () => false, edges: [], wavy: false };
/** «x > 0 και 1 − ln x ≥ 0», «ln x = 2, x > 0». */
const BOTH = /\s+(?:και|and)\s+|,\s*(?=x\s*[<>≠])/iu;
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

export function fair(check: StepCheck, text: string, { read, tidy: tidied, lang }: Tools): StepCheck {
  if (check.first === null) return check;
  const tidy = (s: string) => tidied(plainly(s));
  const given = text.split('\n').map(tidy);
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
  /** Right, or new; null when nothing speaks for the line. */
  const speaks = (i: number): 'ok' | 'new' | 'kept' | null => {
    const l = check.lines[i], t = tidy(l.text), above = check.lines.slice(0, i), start = COND.exec(tidy(given[l.line - 1] ?? ''));
    const here = COND.exec(t) ?? start, conds = here ? holdsAt(here[1].replace(/\([^()]*\p{L}{3,}[^()]*\)/gu, '')) : [], body = t.replace(COND, '').trim();
    const pieces = body.split('⇔').map((s) => s.trim()).filter(Boolean);
    if (/^(?:Αυτές δεν είναι οι ρίζες|These are not the roots)/.test(l.say ?? '')) {
      // ω = eˣ: the roots are those of the equation in ω.
      const xs = numbers((/(?:ρίζες|ριζες|λύσεις|λυσεις|roots|solutions)\s+(?:είναι|ειναι|are)?\s*(?:τα|οι|τις)?\s*(.*?)(?:,?\s*(?:άρα|αρα|οπότε|δηλ|so)(?!\p{L}).*)?$/iu.exec(given[l.line - 1] ?? '') ?? ['', ''])[1]);
      const poly = given.slice(0, l.line).flatMap((z) => z.split(/[:⇔]|,\s/)).flatMap((z) => read(z)?.any ?? []).filter((c) => c.sides.length === 2).flatMap((c) => { const [p, q] = c.sides.map(parse), vs = p && q ? [...variablesIn(q, variablesIn(p))] : []; return vs.length === 1 ? [(v: number) => at(p!, { [vs[0]]: v }) - at(q!, { [vs[0]]: v })] : []; });
      return xs.length > 1 && poly.some((f) => xs.every((x) => Math.abs(f(x)) < 1e-7)) ? 'ok' : null;
    }
    if (/^(?:Οι πράξεις|The sums)/.test(l.say ?? '')) {
      const line = given[l.line - 1] ?? '';
      // [x² + 3x]₀^α: from 0 to a letter.
      if (/\]\s*_?\{?\s*[-\d.,]+\s*\}?\s*\^\s*\{?\s*\p{L}/u.test(line) || /\]\s*_\{?\s*\p{L}/u.test(line)) return 'new';
      // √1 = 1 > 1/2: every sign in it holds.
      const cs = body.split('⇔').flatMap((s) => read(s.replace(/^[^:=<>]*=[^:=<>]*:/u, ''))?.any ?? []);
      return cs.length && cs.every((c) => c.sides.slice(1).every((s, k) => { const [p, q] = [c.sides[k], s].map((z) => { const n = parse(z); return n && !variablesIn(n).size ? at(n, {}) : NaN; }), r = c.rels[k]; return r === '=' ? near(p, q) : r === '<' ? p < q : r === '>' ? p > q : r === '<=' ? p <= q : p >= q; })) ? 'ok' : null;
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
    const apart = (given[l.line - 1] ?? '').replace(/^\s*(?:[Άα]ρα|[Οο]π[όο]τε)\s+/u, '').split(/\s+(?:και|and)\s+|,\s+/iu);
    if (apart.length > 1 && apart.every((z) => z.includes('⇔'))) {
      const each = apart.map((z) => z.split('⇔').map((s) => setOf(s.trim())));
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
    if (v === 'kept') return { line: l.line, text: l.text, status: 'care', say: lang === 'el' ? 'Κρατήθηκαν μόνο οι τιμές που ταιριάζουν στη συνθήκη που γράψατε. Δείτε ότι τη δίνει η άσκηση.' : 'Only the values that fit your condition were kept. See that the exercise gives it.' };
    return v === 'ok' ? { line: l.line, text: l.text, status: 'ok' } : { line: l.line, text: l.text, status: 'unsure', say: lang === 'el' ? 'Εδώ αρχίζει κάτι νέο: δεν μπορώ να ελέγξω αυτή τη γραμμή με βεβαιότητα.' : 'Something new starts here: I cannot check this line with certainty.' };
  });
  if (!taken) return check;
  const first = lines.find((l) => l.status === 'wrong')?.line ?? null;
  return { ...check, lines, first, end: first === null && check.end === 'wrong' ? 'unknown' : check.end };
}
