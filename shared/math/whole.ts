import { compareMath, parseMath, variablesIn, type Node } from './equivalence';
import { bare, fill, plainNumber } from './numbers';
import type { StepCheck, StepLine, StepStatus } from './steps';
import { numberOf } from './study';
import { areaOf, at, attempt, differ, inside, limitOf, put, SPAN, solveAll, turnOf, whereOf, write, type Claim, type Point, type Where } from './truth';
import { over } from './exact';

/**
 * Whole solutions in mathematics, as they are written: words between the steps, «άρα» in the middle of a line, a
 * new unknown, a system, a function with its tangent, a limit, an area.
 *
 * `clean` turns such a line into lines the reader of one equation understands. The rest is judged here, by what
 * is true: a line of a system must hold for its solutions, a value must be the value of what stands before it.
 */
export interface Row { line: number; text: string; /** What is read, when it is not what is shown. */ read?: string; note?: boolean; /** One of the conditions that fix the unknown coefficients. */ given?: boolean }
export interface Said { any: Claim[]; dropped: Claim[] }
export interface Tools {
  lang: 'el' | 'en';
  /** When to give up, by the clock. */
  until: number;
  strip: (s: string) => string;
  prose: (s: string) => boolean;
  said: (s: string) => Said | 'none' | null;
  again: (text: string) => StepCheck;
  /** The derivative, by the exact algebra. */
  derive: (n: Node) => string | null;
  /** The slip in a derivative that gives exactly this. */
  slip: (f: string, given: string) => string | null;
}

const LINK = 'άρα|οπότε|επομένως|δηλαδή|δηλ\\.?|συνεπώς|so|hence|therefore|thus|then';
const REL = /<=|>=|[=<>≈]/;
const NONE = /(?<!\p{L})(?:αδ[υύ]νατ\p{L}+|δεν\s+[εέ]χει\s+(?:καμ[ιί]α\s+)?(?:πραγματικ\p{L}+\s+)?(?:λ[υύ]σ|ρ[ιί]ζ)\p{L}+|no\s+(?:real\s+)?(?:solution|root)s?|impossible)(?!\p{L})/iu;
/** Signs that are written in more than one way. */
export const even = (s: string) => s.replace(/\\text\s*\{\s*(ή|η|και|or|and|άρα|οπότε)\s*\}/gu, ' $1 ').replace(/\\Delta(?![A-Za-z])/g, 'Δ').replace(/\\pm(?![A-Za-z])/g, '±').replace(/\\(?:quad|qquad)(?![A-Za-z])/g, ' ').replace(/\\(?:displaystyle|limits)(?![A-Za-z])/g, '')
  .replace(/x_?\{?\s*1\s*,\s*2\s*\}?/g, 'x1,2').replace(/(?<![\p{L}\d])([tyωuzφ])_?\{?\s*1\s*,\s*2\s*\}?(?=\s*=)/gu, '$1').replace(/(?<![\p{L}\d])([xtyω])_?\{?([12])\}?(?=\s*=)/gu, '$1$2');

/** ημ²x = 1 − συν²x holds whatever x is. */
export const always = (c: Claim, x: string): boolean => c.sides.length === 2 && c.rels[0] === '=' && c.sides.some((s) => s.includes(x)) && attempt(() => {
  const [l, r] = c.sides.map((s) => parseMath(s)), vs = [0.37, 1.21, 2.3, 3.7, 5.9, -0.83, -2.6].map((v) => [at(l, { [x]: v }), at(r, { [x]: v })]).filter((p) => p.every(Number.isFinite));
  return vs.length > 2 && vs.every(([p, q]) => Math.abs(p - q) <= 1e-9 * (1 + Math.abs(p)));
}) === true;

/** The parts of a line, each with what is to be read of it. */
export function clean(r: Row, prose: Tools['prose']): Row[] {
  const text = even(r.text);
  if (/lim|∫|\\int|\\begin/.test(text)) return [{ ...r, read: text }];
  return text.split(new RegExp(`(?:\\s*[,;:]\\s*|\\s+)(?=(?:${LINK})(?:\\s|:))`, 'iu')).map((t) => t.trim()).filter(Boolean).map((t, _i, all): Row => {
    const row = { line: r.line, text: all.length === 1 ? r.text : t, ...(all.length === 1 && t !== r.text ? { read: t } : {}) };
    // «Ρίζες 2 και 3», «δηλαδή 1 και −3».
    const list = /^(?:(?:οι\s+)?(?:ρίζες|λύσεις|roots|solutions)\s*(?:είναι\s+|are\s+)?:?\s*|(?:δηλαδή|δηλ\.?)\s+)(?:το\s+|τα\s+)?([^\s,=<>]+)\s*(?:και|ή|,|and|or)\s*(?:το\s+)?([^\s,=<>]+)$/iu.exec(t.replace(/[.;]$/, ''));
    if (list && [list[1], list[2]].every((q) => attempt(() => plainNumber(parseMath(q))) === true)) return { ...row, read: `x = ${list[1]} ή x = ${list[2]}` };
    if (!REL.test(t)) return NONE.test(t) ? { ...row, read: 'αδύνατη' } : row;
    let s = t.replace(new RegExp(`^(?:(?:${LINK})[\\s:]+)+`, 'iu'), '');
    // «Να λυθεί η … = 0 και να βρείτε …»: the equation ends where the next thing is asked.
    s = s.replace(/^(.*[=<>].*?)\s*(?:,|\s(?:και|and))\s+(?:στη\s+συνέχεια\s+)?(?:να\s+(?:βρ|υπολ|δειχ|δείξ|αποδ|λ[υύ]|εξετ)|(?:then\s+)?(?:find|show|prove)(?!\p{L}))(?![^,]*=[^,]*$).*$/iu, '$1');
    // «1η: …», «i) …»: one case.
    s = s.replace(/^(?:\d\s*η\s*(?:περίπτωση\s*)?|\(?(?:i{1,3}|iv|v)|\(?[αβγδ])\s*[:)]\s*(?=[^=<>]*[=<>])/iu, (m, _at: number, all_: string) => (/^\(?.\s*\)\s*[=<>*/^·²³]/u.test(all_) ? m : ''));
    // «Από (5) y = 2», «(1) + (3): 2x + 3y = 8»: which equations, not factors.
    s = s.replace(/^(?:(?:από|στη[ν]?|λόγω|η|from|by|in)\s+(?:(?:τη[ν]?|τις|τον|σχέση|εξίσωση)\s+)*)\(\d\)(?:\s*(?:και|,|and)\s*\(\d\))*\s*:?\s*(?=\S)/iu, '').replace(/^\(\d\)(?:\s*[-+·,]\s*\d?\s*\(\d\))+\s*:\s*/, '');
    // Για x = 3: 2·3 + 3y = 12, and «Πολλαπλασιάζω με 6: …».
    const label = /^([^:]*\p{L}{2,}[^:]*):\s*(.*[=<>≈].*)$/u.exec(s);
    if (label && (prose(label[1]) || /\(\d\)\s*$/.test(label[1]) || /^(?:για|for|με|αν|if)\s/iu.test(label[1]))) {
      const at = /^(?:για|for)\s+x\s*=\s*([^=<>,;]+)$/iu.exec(label[1].trim()), named = /^(\p{Lu})\s*(=.*)$/u.exec(label[2]);
      s = at && named ? `${named[1]}(${at[1].trim()}) ${named[2]}` : label[2];
    }
    // «Διαιρώ με x και μένει 3x = 12».
    s = s.replace(/^\s*(?:διαιρ|πολλαπλασιάζ|προσθέτ|αφαιρ)(?:ώ|ω|ούμε|ουμε)\s+(?:με|και|το|τα|δύο|μέλη|με\s+το)?\s*[^=<>:]{0,18}?\s*(?:και|οπότε|άρα)\s+(?:μ[έε]νει|[έε]χω|[έε]χουμε|παίρνω|παίρνουμε|γίνεται)\s+(?=.*[=<>])/iu, '');
    // «x = −3 απορρίπτεται αφού −3 < −1»: the reason is no step.
    s = s.replace(/^(.*[=<>].*?)\s+(?:αφού|γιατί|διότι|επειδή|because|since)(?!\p{L}).*$/iu, '$1').replace(/^(.*[=<>].*?)\s*,?\s+(?:με\s+|όπου\s+)?[κkνnλ]\s+(?:ακ[έε]ραιο\p{L}*|integer)\s*$/iu, '$1');
    if (/^\s*(?:f|φ|ν|N|F)_?\{?\d\}?\s*%/u.test(s)) return { ...row, note: true };
    // A remark at the end, in brackets; the price in euros.
    s = s.replace(/\s*\((?!\s*(?:απορ|δεκτ|reject|accept))(?=[^()]*\p{L}{5,})[^()=<>]*\)\s*$/iu, '').replace(/(\d)\s*(?:€|ευρώ|euros?)\s*[.;]?\s*$/iu, '$1');
    s = s.replace(/\s*(?:τ\.\s?μ\.?|κ\.\s?μ\.?|τετρ\.?\s*μον\.?|sq\.?\s*units)\s*$/u, '');
    // The sign of what was found: Δ = 49 > 0, x = 42,5 > 0, δεκτή.
    s = s.replace(/,\s*(?:δεκτ[ήέό]\p{L}*|accepted)\s*\.?$/iu, '');
    s = s.replace(/^(.*=[^=<>∈]+?)\s*∈\s*[[(][^∈=]*$/, '$1');
    const sign = /^(.*=[^=<>]*[^=<>\s])\s*(?:<=|>=|<|>)\s*0$/.exec(s);
    if (sign && !/x/.test(sign[1].split('=').pop() ?? '')) s = sign[1];
    if (/^\s*Δ\s*[<>]=?\s*0\s*$/.test(s) || /^(?:το\s+)?(?:Ε\.?\s*Κ\.?\s*Π|Μ\.?\s*Κ\.?\s*Δ|L\.?C\.?[MD])\.?\s*=/iu.test(s)) return { ...row, note: true };
    // «Πρέπει x > 0»: what is allowed, and no step.
    if (/^(?:πρέπει|περιορισμο[ίύ]|με|για|αφού|επειδή|γιατί|διότι|we need|must|since|because)(?!\p{L})/iu.test(s) && !label) return { ...row, note: true };
    return s === t ? row : { ...row, read: s };
  });
}

const RANK: StepStatus[] = ['ok', 'follows', 'note', 'start', 'care', 'unsure', 'wrong'];
const letters = (...ss: string[]) => new Set(ss.flatMap((s) => [...(attempt(() => variablesIn(parseMath(s))) ?? ['?'])]));
const near = (a: number, b: number, by = 1e-7) => a === b || Number.isFinite(a - b) && Math.abs(a - b) <= by * Math.max(1, Math.abs(a), Math.abs(b));
const digits = (s: string) => { const m = /^\s*[-−]?\d+[.,](\d+)\s*$/.exec(s); return m ? 0.51 * 10 ** -m[1].length : 0; };
const free = (s: string) => attempt(() => plainNumber(parseMath(s))) === true;
/** «ω = 3, α1 = 2» is two claims, «0,5» is one number. */
const apart = (s: string) => s.split(/\s*;\s*|,\s+(?=\S)|\s+(?:και|and|&)\s+/u).filter(Boolean);

export function checkWhole(rows: Row[], tools: Tools): StepCheck | null {
  const L = (el: string, en: string) => (tools.lang === 'el' ? el : en);
  const lines: StepLine[] = [];
  const out: StepCheck = { lines, first: null, end: 'unknown', what: 'formula' };
  type V = { status: StepStatus; say?: string; slip?: string; right?: string };
  const fine = (say?: string): V => ({ status: out.first !== null ? 'follows' : 'ok', ...(say ? { say } : {}) });
  const cant: V = { status: 'unsure', say: L('Δεν μπορώ να ελέγξω αυτή τη γραμμή με βεβαιότητα.', 'I cannot check this line with certainty.') };
  const wrong = (el: string, en: string, more: Partial<V> = {}): V => ({ status: 'wrong', say: L(el, en), ...more });
  const put_ = (r: Row, v: V) => {
    if (over(tools.until)) throw new Error('late');
    if (v.status === 'ok' && out.first !== null) v = { ...v, status: 'follows' };
    lines.push({ line: r.line, text: r.text, ...v });
    if (v.status === 'wrong' && out.first === null) out.first = r.line;
  };
  const worst = (vs: V[]): V => vs.reduce((a, b) => (RANK.indexOf(b.status) > RANK.indexOf(a.status) ? b : a));
  const SUMS = () => wrong('Οι πράξεις μέσα στη γραμμή δεν συμφωνούν μεταξύ τους.', 'The sums inside this line do not agree with each other.');
  const finish = (done: boolean) => { out.end = out.first !== null ? 'wrong' : lines.some((l) => l.status === 'unsure') ? 'unknown' : done && lines.length > 1 ? 'done' : 'going'; return out; };
  const read = (r: Row) => r.read ?? r.text;

  /** Rows given to the reader of one equation, after a line that is already known. */
  const hand = (start: string, part: Row[]): StepCheck => {
    const c = tools.again([start, ...part.map((r) => (r.note ? 'σημείωση' : read(r)))].join('\n'));
    part.forEach((r, i) => {
      const mine = c.lines.filter((l) => l.line === i + 2);
      put_(r, r.note || !mine.length ? { status: 'note' } : worst(mine.map(({ status, say, slip, right }) => ({ status: status === 'start' ? 'note' : status, ...(say ? { say } : {}), ...(slip ? { slip } : {}), ...(right ? { right } : {}) }))));
    });
    return c;
  };

  return withParameters() ?? system() ?? changed() ?? functions(false) ?? unknown() ?? functions(true);

  /** P(x) = x³ + αx² + βx − 6 with P(1) = 0 and P(−2) = −12: two equations for α and β. */
  function withParameters(): StepCheck | null {
    const i = rows.findIndex((r) => /(?<!\p{L})[PQfgh]\s*\(\s*x\s*\)\s*=/u.test(read(r)));
    if (i < 0 || i > 1) return null;
    const m = /(?<!\p{L})([PQfgh])\s*\(\s*x\s*\)\s*=\s*(.+?)(?=\s*,\s|\s+(?:με|και|το|όπου|with)\s|$)/u.exec(read(rows[i]))!;
    const n = attempt(() => parseMath(m[2])), vs = n ? [...variablesIn(n)] : [];
    const free_ = vs.filter((v) => v !== 'x');
    if (!n || !vs.includes('x') || free_.length !== 2 || free_.some((v) => !/^[αβγκλμabkm]$/.test(v))) return null;
    const VAL = new RegExp(`(?<!\\p{L})${m[1]}\\s*\\(\\s*(-?[\\d./,]+)\\s*\\)`, 'gu');
    let given = 0;
    const next = rows.map((r, k): Row => {
      if (k <= i || r.note || !REL.test(read(r))) return k <= i ? { ...r, note: true } : r;
      const s = read(r);
      if (!VAL.test(s)) return r;
      VAL.lastIndex = 0;
      const t = s.replace(VAL, (_q, c: string) => write(put(n, 'x', parseMath(c.replace(/^(-.*)$/, '($1)'))))), alone = new RegExp(`^\\s*(?:${VAL.source})\\s*=\\s*-?[\\d./,]+\\s*$`, 'u').test(tools.strip(s));
      VAL.lastIndex = 0;
      if (alone && given < 2) { given++; return { ...r, read: t, given: true }; }
      return { ...r, read: t };
    });
    if (given !== 2) return null;
    const old = rows;
    rows = next;
    const c = system();
    if (!c) { rows = old; lines.length = 0; out.first = null; }
    return c;
  }

  /* ----- Two equations, two unknowns ----- */
  function system(): StepCheck | null {
    // (x + y)² = x² + 2xy + y² holds for every pair: it gives nothing.
    const sameAlways = (g: string[]) => { const ns = g.map((q) => attempt(() => parseMath(q))), vs = [...letters(...g)]; return ns.every(Boolean) && [1.37, -0.83, 2.61].every((s, k) => { const by = new Map(vs.map((v, i) => [v, { k: 'num', n: BigInt(Math.round((s + (i + 1) * (0.71 + k)) * 1000)), d: 1000n } as Node])); const [a, b] = ns.map((n) => numberOf(fill(n!, by), 0)); return near(a, b); }); };
    const cases = (s: string) => s.replace(/\\begin\s*\{(?:cases|array|aligned)\}(?:\{[^}]*\})?|\\end\s*\{(?:cases|array|aligned)\}|\\left\s*\\\{|\\right\s*\.|[{}]\s*$|^\s*\{/g, ' ').replace(/\\\\/g, ' ; ').replace(/&/g, ' ');
    const eqsOf = (s: string) => apart(tools.strip(/\\begin|\\\\/.test(s) ? cases(s) : s.replace(/^\s*\{\s*(?=[^}]*$)/, ''))).map((t) => t.split('=').map((x) => x.trim())).filter((t) => t.length === 2 && t.every(Boolean));
    const given: string[][] = [];
    let i = 0;
    const fixed = rows.filter((r) => r.given);
    if (fixed.length) { given.push(...fixed.flatMap((r) => eqsOf(read(r)))); i = 0; }
    else while (i < rows.length && given.length < Math.max(2, Math.min(3, given.length ? letters(...given[0]).size : 2))) { const e = eqsOf(read(rows[i])).filter((g) => letters(...g).size > 1 && !letters(...g).has('?') && !tools.prose(g.join(' ; ')) && !sameAlways(g)); if (e.length) given.push(...e); else if (given.length) return null; i++; if (i > 4) break; }
    if (given.length < 2 || given.length > 3) return null;
    const names = [...letters(...given.flat())].sort();
    if (!fixed.length && rows.slice(0, i).some((r) => /(?<!\p{L})[fghFPQ]\s*\(\s*x\s*\)/u.test(read(r)))) return null;
    if (names.length !== given.length || names.some((v) => !/^[xyzωαβκλ]$|^[αa]1$/.test(v)) || !given.every((g) => letters(...g).size > 1 || given.length > 2)) return null;
    const units = (t: string) => t.split(/(<=|>=|[=<>≈])/).map((q, k) => (k % 2 || !/\d\s*\p{L}/u.test(q) || [...letters(q)].every((v) => names.includes(v)) ? q : bare(q)?.s ?? q)).join('');
    const open = (r: Row) => { const s = read(r); return units(/\\begin/.test(s) ? cases(s) : s.replace(/^\s*\{\s*(?=[^}]*$)/, '')); };
    const foreign = rows.slice(i).filter((r) => { const t = tools.strip(open(r)); return REL.test(t) && !tools.prose(t) && [...letters(...apart(t).flatMap((q) => q.split(/\s+(?:ή|or)\s+/u)).flatMap((q) => q.split(REL)))].some((v) => v !== '?' && !names.includes(v) && !/^D/.test(v)); });
    if (foreign.length > (rows.length - i) / (fixed.length ? 2 : 3)) return null;
    type E = [Node, Node];
    const nodes = given.slice(0, names.length).map((g) => g.map((s) => parseMath(s)) as unknown as E);
    const sols = attempt(() => solveAll(nodes, names));
    if (!sols) return null;
    rows.slice(0, i).forEach((r, k) => put_(r, { status: k ? 'note' : 'start' }));
    /** What may be true from here on: one list, or after a mistake one for every equation it may go with. */
    let worlds: Point[][] = [sols], alone = false;
    const holds = (c: Claim, p: Point): boolean | null => {
      const vs = c.sides.map((s) => attempt(() => at(parseMath(s), p)));
      if (vs.some((v) => v === null || Number.isNaN(v))) return null;
      return c.rels.every((r, k) => { const [a, b] = [vs[k]!, vs[k + 1]!]; const eq = near(a, b, 1e-6) || Math.abs(a - b) <= digits(c.sides[k + 1]); return r === '=' ? eq : eq ? r.includes('=') : r[0] === '<' ? a < b : a > b; });
    };
    const PAIR = new RegExp(`\\(\\s*${names.join('\\s*[,;]\\s*')}\\s*\\)\\s*=\\s*(.+)$`, 'u');
    let found = false;
    for (const r of rows.slice(i)) {
      const t = tools.strip(open(r)), pair = PAIR.exec(t);
      // «για x = 2, y = 3 και για x = 3, y = 2».
      const by = t.split(/(?:^|[\s,]+)(?:και\s+|and\s+)?(?:για|όταν|αν|for|if)\s+/iu).filter((q) => REL.test(q)).map((q) => apart(q.replace(/\s+(?:τότε|είναι|έχουμε|then)\s+/giu, ' , ')).map((z) => tools.said(z)).flatMap((z) => (z && z !== 'none' && z.any.length === 1 ? z.any : [])));
      if (/(?:^|\s)(?:για|όταν|αν|for|if)\s/iu.test(t) && by.length && by.every((q) => q.length > 1) && by.flat().every((c) => [...letters(...c.sides)].every((v) => names.includes(v)))) {
        const good = by.every((q) => worlds.some((w) => w.some((p) => q.every((c) => holds(c, p) === true))));
        found = true;
        put_(r, good ? fine() : alone ? cant : wrong('Αυτό το ζεύγος δεν επαληθεύει το σύστημα.', 'This pair does not satisfy the system.'));
        continue;
      }
      if (r.given) { put_(r, { status: r === fixed[0] ? 'start' : 'note' }); continue; }
      if (r.note || foreign.includes(r) || !REL.test(t)) { put_(r, { status: 'note' }); continue; }
      // = 5·82 = 410: the sum of the line above goes on.
      const on = /^\s*=/.test(t) ? t.split('=').slice(1).map((q) => q.trim()) : [];
      if (on.length && on.every(free)) { put_(r, on.every((q, k) => !k || near(numberOf(parseMath(q), 0), numberOf(parseMath(on[k - 1]), 0)) || digits(q) > 0) ? { status: 'note' } : SUMS()); continue; }
      if (pair) {
        const ps = [...pair[1].replace(new RegExp(`\\(\\s*${names.join('\\s*[,;]\\s*')}\\s*\\)\\s*=`, 'gu'), ' ').replace(names.length === 2 ? /\(\s*(-?\d+),(-?\d+)\s*\)/g : /(?!)/g, '($1 ; $2)').matchAll(/\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g)].map((m) => m[1].split(/\s*;\s*|,\s+|(?<!\d),|,(?!\d)/).map((x) => attempt(() => numberOf(parseMath(x), 0)))).filter((p) => p.length === names.length && p.every((x) => x !== null));
        const all = worlds[0];
        if (!ps.length) { put_(r, cant); continue; }
        const good = ps.every((p) => worlds.some((w) => w.some((s) => names.every((v, k) => near(s[v], p[k]!, 1e-6)))));
        found = true;
        put_(r, !good ? wrong('Αυτό το ζεύγος δεν επαληθεύει το σύστημα.', 'This pair does not satisfy the system.') : ps.length < all.length && worlds.length === 1 ? { status: 'care', say: L('Το σύστημα έχει και άλλη λύση.', 'The system has another solution too.') } : fine());
        continue;
      }
      const s = tools.said(t);
      const cs = s && s !== 'none' ? s.any : [];
      if (!cs.length || [...letters(...cs.flatMap((c) => c.sides))].some((v) => !names.includes(v))) { put_(r, tools.prose(t) || cs.length ? { status: 'note' } : cant); continue; }
      // x = 7 − 2·2 = 3: the sums must agree first.
      const sums = cs.every((c) => c.sides.slice(1).every((x, k) => k === 0 || !free(x) || !free(c.sides[k]) || near(numberOf(parseMath(x), 0), numberOf(parseMath(c.sides[k]), 0)) || digits(x) > 0));
      const of = (w: Point[]) => w.map((p) => { const hs = cs.map((c) => holds(c, p)); return hs.some((h) => h) ? true : hs.some((h) => h === null) ? null : false; });
      const seen = worlds.map(of);
      const keep = worlds.filter((_, k) => seen[k].every((h) => h === true));
      const each = apart(t).length > 1 && cs.length > 1 && !/\s(?:ή|or)\s/u.test(t);
      const all = each ? worlds.filter((w) => w.every((p) => cs.every((c) => holds(c, p) === true))) : keep;
      if (sums && all.length) { worlds = all; alone = false; put_(r, fine()); if (cs.some((c) => c.sides.length === 2 && free(c.sides[1]) && letters(c.sides[0]).size === 1)) found = true; continue; }
      if (sums && worlds.some((w, k) => w.length > 1 && seen[k].some((h) => h === true))) { put_(r, fine(L('Μία περίπτωση τη φορά.', 'One case at a time.'))); found = true; continue; }
      if (seen.flat().some((h) => h === null)) { put_(r, cant); continue; }
      if (alone && sums) { put_(r, cant); continue; }
      put_(r, sums ? wrong('Αυτή η γραμμή δεν ισχύει για τη λύση του συστήματος, άρα δεν προκύπτει από τις προηγούμενες.', 'This line does not hold for the solution of the system, so it does not follow from the ones before.') : SUMS());
      // What the mistake gives, together with each equation of the start or a value found before.
      const bad = cs[0], mine = attempt(() => [parseMath(bad.sides[0]), parseMath(bad.sides[bad.sides.length - 1])] as E);
      const next = mine ? nodes.map((e) => attempt(() => solveAll([mine, e], names))).filter((w): w is Point[] => Boolean(w)) : [];
      if (names.length === 2 && next.length) worlds = next; else alone = true;
    }
    return finish(found);
  }

  /* ----- A new unknown: 3^x = y ----- */
  function changed(): StepCheck | null {
    const SET = /(?<!\p{L})(?:θέτω|θέτουμε|θέτοντας|έστω|αν\s+θέσ\p{L}+|let|set|put)(?!\p{L})\s*:?\s*(?:όπου\s+)?(.+)$/iu;
    const setOf = (r: Row) => SET.exec(even(r.text));
    const i = rows.findIndex((r) => setOf(r));
    if (i < 1 || i > 4) return null;
    const first = rows.slice(0, i).find((r) => !r.note && REL.test(read(r)));
    const start = first && tools.said(read(first));
    if (!start || start === 'none' || start.any.length !== 1 || (!/∫|int|lim/.test(read(first)) && always(start.any[0], 'x'))) return null;
    const m = setOf(rows[i])![1].split(/\s*:\s*|\s*[,;]\s+/), [l, r] = m[0].replace(/\s+(?:με|όπου|και|with|where|and)\s.*$/iu, '').replace(/\s*[<>]=?.*$/, '').split('=').map((s) => s.trim());
    if (!l || !r) return null;
    const one = (s: string) => /^\p{L}$/u.test(s) && s !== 'x';
    const [u, by] = one(r) ? [r, l] : one(l) ? [l, r] : ['', ''];
    const x = [...letters(by)];
    if (!u || x.length !== 1 || x[0] === '?' || x[0] === u) return null;
    const inner = parseMath(by);
    const after: Row[] = [...m.slice(1).filter((s) => /=/.test(s)).map((s): Row => ({ line: rows[i].line, text: s, read: s })), ...rows.slice(i + 1)];
    const isU = (q: Row) => { const t = tools.strip(read(q)).replace(/\((?:απορ|γιατ|αφο|δεκτ|rej)[^)]*\)?/giu, '').replace(/\s(?:ή|or|και|and)\s/gu, ' = ').replace(/±/g, '+'); if (/^Δ/.test(t) || !REL.test(t) || q.note) return null; const v = [...letters(...t.split(REL).filter((s) => s.trim()))].map((s) => s.replace(/[12]$/, '')); return v.includes(u) ? !v.includes(x[0]) : false; };
    let n = 0;
    while (n < after.length && isU(after[n]) !== false) n++;
    if (!n) return null;
    const c0 = tools.again(rows.slice(0, i).map(read).join('\n'));
    rows.slice(0, i).forEach((q, k) => { const l0 = c0.lines.filter((z) => z.line === k + 1); put_(q, l0.length ? worst(l0) : { status: 'note' }); });
    put_(rows[i], { status: 'note' });
    // «−1 ≤ ω ≤ 1» under «θέτω ω = συνx»: what the new letter can be, and no equation.
    const bound = (q: Row) => { const t = tools.strip(read(q)).replace(/\s/g, ''); return /[<>≤≥]/.test(t) && !/=(?<![<>]=)/.test(t) && !/[-+*/^²³]\p{L}|\p{L}[-+*/^²³]/u.test(t); };
    if (after.length > 1 && n > 1 && bound(after[0])) { put_(after[0], { status: 'note' }); after.shift(); n--; }
    // Is the new equation the old one?
    const eq = tools.said(read(after[0]));
    const old = whereOf(start.any, x[0]);
    const back = eq && eq !== 'none' ? eq.any.map((c) => ({ ...c, sides: c.sides.map((s) => attempt(() => write(put(parseMath(s), u, inner))) ?? '?') })) : null;
    const now = back && whereOf(back, x[0]);
    if (!old || !now) put_(after[0], cant);
    else { const d = differ(old, now); put_(after[0], d.lost === null && d.extra === null ? fine() : wrong('Η νέα εξίσωση δεν είναι η αρχική με τη νέα μεταβλητή στη θέση της.', 'The new equation is not the first one with the new letter in its place.')); }
    const mid = after.slice(1, n).map((q): Row => {
      // t = −1 is rejected because 2^x cannot be −1; it is still a solution of the equation in t.
      const s = tools.said(read(q));
      return s && s !== 'none' && s.dropped.length ? { ...q, read: [...s.any, ...s.dropped].map((c) => c.sides.join(' = ')).join(' ή ') } : q;
    });
    const was = out.first;
    const cm = hand(read(after[0]), mid);
    after.slice(1, n).forEach((q, k) => {
      const s = tools.said(read(q)), row = lines[lines.length - mid.length + k];
      if (s && s !== 'none' && s.dropped.length && row.status !== 'wrong') for (const c of s.dropped) {
        const w = whereOf([{ sides: [by, c.sides[c.sides.length - 1]], rels: ['='] }], x[0]);
        if (w && !empty(w)) { Object.assign(row, wrong('Απορρίφθηκε μια τιμή που δίνει λύση της αρχικής.', 'A value was rejected that does give a solution of the original.')); out.first ??= q.line; }
      }
    });
    const rest = after.slice(n);
    if (rest.length) {
      if (cm.first !== null || out.first !== was || !old) { const k = lines.length; hand(read(rest[0]), rest); if (lines[k]?.status !== 'wrong') lines[k] = { ...lines[k], status: 'follows' }; }
      else hand(read(first!), rest);
    }
    return finish(rest.length > 0);
  }
  function empty(w: Where) { return differ(w, { at: () => false, edges: [], wavy: false }).lost === null; }

  /* ----- One unknown the exact algebra does not solve ----- */
  function unknown(): StepCheck | null {
    const i = rows.findIndex((r) => !r.note && REL.test(read(r)));
    if (i < 0 || i > 2) return null;
    let head = read(rows[i]);
    // στο [0, 2π), στο διάστημα (0, 2π).
    const zone = /\s(?:στο|στον|in|on)\s+(?:(?:διάστημα|the|interval)\s+)?([[(]\s*[^[\]();,]+\s*[,;]\s*[^[\]();,]+\s*[\])])\s*$/u.exec(head);
    if (zone) head = head.slice(0, zone.index);
    const s = tools.said(head);
    if (!s || s === 'none' || !s.any.length) return null;
    const ls = [...letters(...s.any.flatMap((c) => c.sides))];
    if (ls.length !== 1 || !/^[xyztωθφ]$/.test(ls[0])) return null;
    const x = ls[0];
    const one = whereOf(s.any, x);
    if (!one) return null;
    const ends = zone ? zone[1].slice(1, -1).split(/[,;]/).map((q) => attempt(() => numberOf(parseMath(q), 0))) : null;
    const within = ends && ends[0] !== null && ends[1] !== null ? (v: number) => (v > ends[0]! + 1e-7 || (zone![1][0] === '[' && near(v, ends[0]!))) && (v < ends[1]! - 1e-7 || (zone![1].endsWith(']') && near(v, ends[1]!))) : null;
    rows.slice(0, i).forEach((r) => put_(r, { status: 'note' }));
    put_(rows[i], { status: 'start' });
    out.what = s.any.some((c) => c.rels.some((r) => r !== '=')) ? 'inequality' : 'equation';
    let parts: Where[] = [];
    // 1 < |x − 2| ≤ 4: each of its two conditions alone.
    const both = s.any.length === 1 && s.any[0].rels.length === 2 && !s.any[0].rels.includes('=') && !/\s(?:και|and|&)\s/iu.test(s.any[0].sides.join(' ; ')) ? s.any[0] : null;
    const halves = both ? [0, 1].map((k) => whereOf([{ sides: both.sides.slice(k, k + 2), rels: [both.rels[k]] }], x)).filter((h): h is Where => Boolean(h)) : [];
    let prev = one, origin = one, came: { line: number; at: number } | null = null, family: Claim[] | null = null, last = false;
    const rest = rows.slice(i + 1);
    let skip = 0;
    const setOf = (t: string) => setIn(t, x);
    const claimsOf = (r: Row) => { const t = tools.strip(read(r)).replace(/\s*,?\s*(?:με\s+|όπου\s+)?[κkνnλ]\s*(?:∈|\\in)\s*\S+\s*$/u, ''); const c = tools.said(t); return { t, c }; };
    const same = (a: Where, b: Where) => { const d = differ(a, b); return d.lost === null && d.extra === null; };
    rest.forEach((r, k) => {
      if (skip > 0) { skip--; put_(r, fine()); return; }
      if (r.note) return put_(r, { status: 'note' });
      const { t, c } = claimsOf(r);
      // Για κ = 1: x = π + π/3.
      const turn = /^(?:.*\s)?(?:για|for)\s+([κkνnλ])\s*=\s*(-?\d+)\s*[:,]?\s*(?:είναι|έχουμε|παίρνουμε|we get)?\s*(.*)$/iu.exec(even(r.text));
      if (turn && family) {
        const got = tools.said(turn[3]), v = Number(turn[2]);
        if (!got || got === 'none' || !got.any.length) return put_(r, { status: 'note' });
        const want = family.flatMap((f) => { const n = parseMath(f.sides[f.sides.length - 1]), q = turnOf(n); return q ? [numberOf(put(n, q, v < 0 ? { k: 'neg', a: { k: 'num', n: BigInt(-v), d: 1n } } : { k: 'num', n: BigInt(v), d: 1n }), 0)] : []; });
        const mine = got.any.map((g) => g.sides.slice(1).map((q) => attempt(() => numberOf(parseMath(q), 0))));
        if (mine.flat().some((q) => q === null)) return put_(r, cant);
        if (mine.some((g) => g.some((q) => !near(q!, g[0]!)))) return put_(r, SUMS());
        last = true;
        return put_(r, mine.every((g) => want.some((w) => near(w, g[0]!))) ? fine() : wrong('Αυτή η τιμή δεν βγαίνει από τον γενικό τύπο.', 'This value does not come from the general formula.'));
      }
      const set = setOf(t);
      const w = c === 'none' ? { at: () => false, edges: [], wavy: false } : set ?? (c && c.any.length ? whereOf(c.any, x, prev.edges) : null);
      // Plain sums, or the coefficients: nothing about the unknown.
      if (c && c !== 'none' && c.any.length && c.any.every((q) => { const v = letters(...q.sides); return !v.has(x) && !v.has('?'); }))
        return put_(r, c.any.every((q) => q.rels.some((z) => z !== '=') || q.sides.every((z, n) => !n || !free(z) || !free(q.sides[n - 1]) || near(numberOf(parseMath(z), 0), numberOf(parseMath(q.sides[n - 1]), 0)) || Math.abs(numberOf(parseMath(z), 0) - numberOf(parseMath(q.sides[n - 1]), 0)) <= digits(z))) ? { status: 'note' } : SUMS());
      if (!w) {
        if (c && c !== 'none' && !c.any.length && c.dropped.length) {
          const gone = whereOf(c.dropped, x);
          if (!gone) return put_(r, cant);
          const good = empty({ at: (v) => origin.at(v) && gone.at(v), edges: gone.edges, wavy: false });
          prev = { ...prev, at: ((p) => (v: number) => p.at(v) && !gone.at(v))(prev) };
          return put_(r, good ? fine() : wrong('Απορρίφθηκε μια τιμή που είναι λύση της αρχικής.', 'A value was rejected that does solve the original.'));
        }
        return put_(r, tools.prose(t) || !REL.test(t) ? { status: 'note' } : /^Δ/.test(t) ? { status: 'note' } : cant);
      }
      const mine = c !== 'none' && c ? c.any : [];
      // What is allowed, on the way.
      if (out.what === 'equation' && !set && mine.length && mine.every((q) => q.rels.every((z) => z !== '='))) return put_(r, differ(origin, w).lost === null ? fine() : { status: 'note' });
      if (mine.some((q) => turnOf(attempt(() => parseMath(q.sides[q.sides.length - 1])) ?? parseMath('1')))) family = mine;
      last = mine.every((q) => q.sides[0].trim() === x) || Boolean(set) || c === 'none';
      const ok = (say?: string) => { prev = w; if (came && differ(origin, w).extra === null) came = null; put_(r, fine(say)); };
      if (same(prev, w) || same(origin, w)) return ok();
      // The restrictions were worked out first: together with this line they give the answer.
      const [was, both] = [prev, { at: (z: number) => prev.at(z) && w.at(z), edges: [...prev.edges, ...w.edges], wavy: prev.wavy || w.wavy }];
      if (came && differ(origin, w).lost === null && same(both, origin) && was !== origin) return ok();
      if (within && (same(inside(origin, within), inside(w, (v) => Math.abs(v) < SPAN)) || same(inside(prev, within), w))) return ok();
      const [d, o] = [differ(prev, w), differ(origin, w)];
      // ημ²x = 1 − συν²x: a formula that is always true is no step.
      if (out.what === 'equation' && mine.length === 1 && d.extra !== null && always(mine[0], x)) return put_(r, { status: 'note' });
      if (!halves.some((p) => same(p, w)) && d.extra === null && o.lost === null) return ok();
      if (halves.some((p) => same(p, w))) return ok(L('Μία συνθήκη τη φορά: στο τέλος ισχύουν και οι δύο.', 'One condition at a time: in the end both must hold.'));
      if (parts.some((p) => same(p, w) || (within && same(inside(p, within), inside(w, within))))) return put_(r, fine());
      if (d.lost === null && o.lost === null) {
        put_(r, { status: 'care', say: L('Αυτή η γραμμή έχει περισσότερες λύσεις από την προηγούμενη: χρειάζονται οι περιορισμοί στο τέλος.', 'This line has more solutions than the one before: the restrictions are needed at the end.') });
        came ??= { line: r.line, at: lines.length - 1 };
        prev = w;
        return;
      }
      if (d.extra === null && mine.length) {
        // One case at a time, until all of them are there.
        const seen = [w], gone: Where[] = [];
        for (const [j, q] of rest.slice(k + 1, k + 9).entries()) {
          const e = claimsOf(q), out_ = e.c && e.c !== 'none' && !e.c.any.length ? e.c.dropped : [], v = e.c && e.c !== 'none' && (e.c.any.length || out_.length) ? whereOf(out_.length ? out_ : e.c.any, x) : null;
          // The value of this case is rejected at once, and rightly.
          if (v && out_.length) { if (!empty({ at: (z) => origin.at(z) && v.at(z), edges: v.edges, wavy: false })) break; gone.push(v); }
          if (!v || differ(prev, v).extra !== null || same(prev, v)) break;
          seen.push(v);
          const all: Where = { at: (z) => seen.some((p) => p.at(z)), edges: seen.flatMap((p) => p.edges), wavy: prev.wavy };
          if (same(prev, all) || (within && same(inside(prev, within), inside(all, within)))) { skip = j + 1; prev = gone.length ? { ...all, at: (z) => all.at(z) && !gone.some((p) => p.at(z)) } : all; if (came && differ(origin, prev).extra === null) came = null; parts = seen; return put_(r, fine(L('Μία περίπτωση τη φορά.', 'One case at a time.'))); }
        }
        put_(r, wrong('Χάθηκε λύση: η προηγούμενη γραμμή έχει και άλλη λύση που δεν φαίνεται εδώ.', 'A solution was lost: the line before has another solution that is missing here.'));
      } else put_(r, wrong('Αυτή η γραμμή δεν προκύπτει από την προηγούμενη: δεν έχουν τις ίδιες λύσεις.', 'This line does not follow from the one before: they do not have the same solutions.'));
      prev = origin = w; came = null;
    });
    const lost = came as { line: number; at: number } | null;
    if (lost && last && differ(origin, prev).extra !== null && out.first === null) {
      const shows = lines.map((l) => { const q = tools.said(l.text); return Boolean(q && (q === 'none' || q.any.length)); }).lastIndexOf(true);
      const end = Math.max(lost.at, shows);
      out.first = lines[end].line;
      Object.assign(lines[end], wrong(`Κάποια από αυτές τις τιμές δεν επαληθεύει την αρχική και πρέπει να απορριφθεί. Μπήκε στη γραμμή ${lost.line}.`, `One of these values does not satisfy the original and must be rejected. It came in at line ${lost.line}.`));
    }
    return finish(last);
  }

  /* ----- A function: its values, its derivative, a tangent, limits, areas ----- */
  /** `mixed`: sums with names, lines and circles, and no function given. */
  function functions(mixed: boolean): StepCheck | null {
    const src = new Map<string, Node[]>();
    // Not the end of «2xe^{−x²}f(x) = 0».
    const DEF = /(?<![\p{L}}*·⋅^\d]|[}*·⋅^]\s|x\)\s?)([fghFPQ])\s*\(\s*x\s*\)\s*=\s*(.+)$/u;
    let i = 0, x0: number | null = null;
    const define = (all: string): boolean => {
      const two = all.split(/\s*(?:,|;|και|and)\s+(?=[fghFPQ]\s*\(\s*x\s*\)\s*=)/u);
      return two.length > 1 ? two.map(one_).every(Boolean) : one_(all);
    };
    const one_ = (t: string): boolean => {
      const m = DEF.exec(t);
      if (!m) return false;
      // The formula goes on for as long as it can be read.
      const bits = m[2].split(/(\s+|(?=[;]))/);
      for (let k = bits.length; k > 0; k--) {
        const s = bits.slice(0, k).join('').replace(/[\s,.;:]+$/, '');
        const n = s ? attempt(() => parseMath(s.split('=')[0])) : null;
        if (n && !tools.prose(s) && [...variablesIn(n)].every((v) => v === 'x')) {
          // x³ + αx² + βx − 6 is not x³ and something else.
          if (/^\s*[-−–+*/·×⋅^(]/.test(bits.slice(k).join(''))) return false;
          src.set(m[1], [n]); return true;
        }
      }
      return false;
    };
    const spot = (t: string) => { const m = /x_?\{?0\}?\s*=\s*(-?[\d.,/]+|e|π)(?=$|[\s.,;])/u.exec(t) ?? /(?:στο|σημείο|at)\s+(?:σημείο\s+)?(?:της\s+)?[A-ZΑ-Ω]\s*\(\s*(-?[\d./]+)\s*[,;]/u.exec(t); if (m) x0 = attempt(() => numberOf(parseMath(m[1].replace(/[.,]$/, '')), 0)); };
    const VALUE = /lim|∫|\\int/;
    while (i < rows.length && i < 3) {
      const t = read(rows[i]);
      if (define(t)) { spot(t); i++; break; }
      if (VALUE.test(t)) break;
      if (REL.test(t) && !tools.prose(t)) break;
      i++;
    }
    const whole = rows.map(read).join('\n');
    const plainF = src.size > 0;
    if (i >= rows.length) return null;
    if (mixed === (plainF || VALUE.test(read(rows[i])))) return null;
    if (mixed) {
      if (rows.some((r) => { const q = tools.said(read(r)); return q && q !== 'none' && q.any.length === 2 && q.any.every((c) => letters(...c.sides).size === 2); })) return null;
      // Sums with names, lines and circles; an equation in one unknown has its own reader.
      const s = tools.said(read(rows[i]));
      if (!s || s === 'none' || !s.any.length) return null;
      const v = [...letters(...s.any.flatMap((c) => c.sides))];
      const two = rows.slice(i, i + 2).map((r) => tools.said(read(r))).map((q) => (q && q !== 'none' && q.any.length === 1 && letters(...q.any[0].sides).size === 2 ? q.any[0].sides.join('=') : ''));
      if (two.length === 2 && two.every(Boolean) && compareMath(two[0], two[1]).verdict !== 'equal') return null;
      if (v.length === 1 && !s.any.every((c) => c.sides.slice(1).every(free))) return null;
    }
    // An antiderivative with + c belongs to the other reader.
    if (!plainF && /∫|\\int/.test(whole) && !/(?:∫|\\int)\s*(?:[_^₀-₉₋]|-?\d\s*[⁰-⁹¹²³⁻^])/.test(whole)) return null;
    const derive = (n: Node): Node | null => { const s = tools.derive(n); return s ? attempt(() => parseMath(s)) : null; };
    const nth = (name: string, k: number): Node | null => {
      const l = src.get(name);
      if (!l) return null;
      for (let j = l.length; j <= k; j++) { const d = l[j - 1] && derive(l[j - 1]); if (!d) return null; l.push(d); }
      return l[k] ?? null;
    };
    const str = (v: number) => (Number.isInteger(v) ? `(${v})` : `(${v.toPrecision(15).replace(/e([+-]?\d+)$/, '*10^($1)').replace(/\^\(\+/, '^(')})`);
    /** The end of the bracket that opens at `from`. */
    const shutAt = (s: string, from: number) => { const o = s[from], c = o === '(' ? ')' : o === '[' ? ']' : '}'; let d = 0; for (let k = from; k < s.length; k++) { if (s[k] === o) d++; else if (s[k] === c && !--d) return k; } return -1; };
    /** f(2), (x²)', ∫, [ ] and lim, each turned into what it is worth. Null when one of them cannot be. */
    const expand = (raw: string): string | number | null => {
      let s = raw.replace(/\\left\s*/g, '').replace(/\\right\s*/g, '').replace(/[’′]/g, "'").replace(/\\,|\\;|\\!/g, ' ').replace(/\\[dt]?frac(?=\s*\d\s*\d)/g, '\\frac').trim();
      const lim = /^(-?\s*)?\\?lim\s*(?:_\s*\{\s*x\s*(?:→|⇔|\\to|\\rightarrow|->)\s*([^{}]+)\}|\(\s*x\s*(?:→|⇔|->)\s*([^()]+)\)|_?\s*x\s*(?:→|⇔|->)\s*(\S+))\s*(.+)$/u.exec(s);
      if (lim) {
        let to = (lim[2] ?? lim[3] ?? lim[4]).trim();
        const side = /\^\s*\{?\s*\+\s*\}?$|(?<=\d)\+$/.test(to) ? 1 : /\^\s*\{?\s*-\s*\}?$|(?<=\d)-$/.test(to) ? -1 : 0;
        to = to.replace(/\^?\s*\{?\s*[+-]\s*\}?$/, '');
        const inf = /∞|\\infty/.test(to) ? (/^\s*[-−]/.test(to) ? -Infinity : Infinity) : null;
        const body = expand(lim[5]), f = typeof body === 'string' ? attempt(() => parseMath(body)) : null, n = inf === null ? attempt(() => parseMath(to)) : null;
        if (!f || (inf === null && !n)) return null;
        quotient = { f, to: inf ?? numberOf(n!, 0), n, side };
        const v = limitOf(f, inf ?? numberOf(n!, 0), n, side);
        return v === null ? null : lim[1]?.trim() ? -v : v;
      }
      if (/lim/.test(s)) return null;
      if (/^[+]?\s*(?:∞|\\infty)$/.test(s)) return Infinity;
      if (/^[-−]\s*(?:∞|\\infty)$/.test(s)) return -Infinity;
      for (let guard = 0; guard < 12; guard++) {
        const m = /([fghFPQ])\s*('*)\s*\(/.exec(s);
        if (!m || (m.index > 0 && /[\p{L}\\]/u.test(s[m.index - 1])) || !src.has(m[1])) break;
        const open = m.index + m[0].length - 1, end = shutAt(s, open), n = nth(m[1], m[2].length), a = attempt(() => parseMath(s.slice(open + 1, end)));
        const t = end > 0 && n && a ? write(put(n, 'x', a)) : null;
        if (!t) return null;
        s = `${s.slice(0, m.index)}(${t})${s.slice(end + 1)}`;
      }
      for (let guard = 0; guard < 8; guard++) {
        const k = s.search(/\)\s*'/);
        if (k < 0) break;
        let d = 0, from = -1;
        for (let j = k; j >= 0; j--) { if (s[j] === ')') d++; else if (s[j] === '(' && !--d) { from = j; break; } }
        const n = from >= 0 ? attempt(() => parseMath(s.slice(from + 1, k))) : null, dn = n && derive(n), t = dn && write(dn);
        if (!t) return null;
        s = `${s.slice(0, from)}(${t})${s.slice(k).replace(/^\)\s*'/, '')}`;
      }
      const sub = (q: string) => q.replace(/[₋⁻]/g, '-').replace(/[₀-₉]/g, (c) => c.normalize('NFKC')).replace(/[⁰-⁹¹²³]/g, (c) => c.normalize('NFKC'));
      /** A bound that is a number: κ is none. */
      const bound = (q: string) => attempt(() => { const n = parseMath(sub(q).replace(/^\{|\}$/g, '')); return plainNumber(n) ? numberOf(n, 0) : null; });
      const BOUND = '(\\{[^{}]*(?:\\{[^{}]*\\}[^{}]*)*\\}|[-₋]?[\\p{L}\\d]|₋?[₀-₉]+)', TOP = '(\\{[^{}]*(?:\\{[^{}]*\\}[^{}]*)*\\}|√\\d+|-?[\\p{L}\\d]|⁻?[⁰-⁹¹²³]+)';
      for (let guard = 0; guard < 6; guard++) {
        const m = new RegExp(`(?:\\\\int|∫)\\s*_?\\s*${BOUND}\\s*\\^?\\s*${TOP}\\s*`, 'u').exec(s);
        if (!m) break;
        const tail = s.slice(m.index + m[0].length), e = /\s*(?:\\mathrm\s*\{\s*d\s*\}|d)\s*([xtuyω])(?![\p{L}])/u.exec(tail);
        if (!e) return null;
        const f = attempt(() => put(parseMath(tail.slice(0, e.index).trim() || '1'), e[1], { k: 'var', name: 'x' })), [a, b] = [m[1], m[2]].map(bound);
        const v = f && a !== null && b !== null && [...variablesIn(f)].every((q) => q === 'x') ? areaOf(f, a, b) : null;
        if (v === null) return null;
        area = { f: f!, a: a!, b: b! };
        s = `${s.slice(0, m.index)}${str(v)}${tail.slice(e.index + e[0].length)}`;
      }
      if (/∫|\\int/.test(s)) return null;
      for (let guard = 0; guard < 6; guard++) {
        let from = -1, end = -1, m: RegExpExecArray | null = null;
        for (let j = 0; j < s.length; j++) if (s[j] === '[') { const k = shutAt(s, j), q = k > 0 ? new RegExp(`^\\s*_?\\s*${BOUND}\\s*\\^?\\s*${TOP}`, 'u').exec(s.slice(k + 1)) : null; if (q) { [from, end, m] = [j, k, q]; break; } }
        if (!m) break;
        const f = attempt(() => { const n = parseMath(s.slice(from + 1, end)), v = [...variablesIn(n)]; return v.length === 1 ? put(n, v[0], { k: 'var', name: 'x' }) : n; }), [a, b] = [m[1], m[2]].map(bound);
        if (!f || a === null || b === null || [...variablesIn(f)].some((q) => q !== 'x')) return null;
        s = `${s.slice(0, from)}${str(numberOf(f, b) - numberOf(f, a))}${s.slice(end + 1 + m[0].length)}`;
      }
      return s;
    };
    const value = (t: string | number | null): number | null => { if (typeof t === 'number') return t; const n = t ? attempt(() => parseMath(t)) : null; return n && plainNumber(n) ? ((v) => (Number.isNaN(v) ? null : v))(numberOf(n, 0)) : null; };
    const agree = (a: number, b: number, text: string) => near(a, b, 1e-6) || Math.abs(a - b) <= digits(text.replace(/^\s*≈/, ''));

    rows.slice(0, i).forEach((r, k) => put_(r, { status: k === i - 1 && plainF ? 'start' : 'note' }));
    out.what = plainF ? 'function' : 'expression';
    const vals = new Map<string, number>();
    let chain: number | null = null, line: [string, string] | null = null, begun = plainF, done = false;
    let turn: { start: string; letter: string; part: Row[] } | null = null;
    /** The last integral read. */
    let area: { f: Node; a: number; b: number } | null = null;
    /** The last limit read: what it is of, and where. */
    let quotient: { f: Node; to: number; n: Node | null; side: 1 | -1 | 0 } | null = null;
    // y = 3x − 2 and a line at right angles to it, or parallel.
    const slope = (() => { for (const q of rows.slice(0, 2)) { const m = /(?<!\p{L})y\s*=\s*([^=,;]+?)(?=\s*(?:$|[,;]|\s(?:που|και|στο|με|that|and|at)\s))/u.exec(read(q)), n = m && attempt(() => parseMath(m[1].replace(/[.;,]$/, ''))); if (n && [...variablesIn(n)].every((v) => v === 'x')) { const [a, b, c] = [0, 1, 2.5].map((x) => numberOf(n, x)); if (near(a + 2.5 * (b - a), c)) return b - a; } } return null; })();
    const flush = () => { const q = turn; turn = null; if (q?.part.length) hand(q.start, q.part); };
    const NAME = /^(?:\\?(?:lambda|rho|omega|theta|Gamma)|\\(?:bar|overline)\s*\{\s*\p{L}\s*\}|(?![xy](?:$|[²^]))\p{L}[\u0304\u0305]?)(?:_?\{?[\p{L}\d]{0,4}\}?)?(?:²|\^\s*\{?2\}?)?$|^\(\s*\p{Lu}{2}\s*\)$/u;
    const POINT = /(?<![\p{L}\d'])\p{Lu}'?\s*\(\s*([^(),;]+?)\s*(?:;|,\s*)\s*([^(),;]+?)\s*\)/gu;
    const points = [...(rows[0] ? read(rows[0]) : '').matchAll(POINT)].map((m) => [m[1], m[2]].map((q) => attempt(() => numberOf(parseMath(q), 0)))).filter((p) => p.every((q) => q !== null && Number.isFinite(q))) as number[][];
    const through = /περν|διέρχ|σημεί|through|passes/iu.test(rows[0] ? read(rows[0]) : '');

    /** «f'(x) > 0 για x < −1 ή x > 2 και f'(x) < 0 για −1 < x < 2»: each sign where it is said to hold. */
    const signsOf = (t: string): V[] => t.split(/\s*(?:,|;|και|ενώ|and|while)\s+(?=[fghFPQ]\s*['’′]*\s*\()/u).map((p): V => {
      const m = /^([fghFPQ])\s*(['’′]*)\s*\(\s*x\s*\)\s*(<=|>=|<|>)\s*0\s*(?:για|στο|στα|όταν|for|when|on)\s+(?:κάθε\s+|το\s+|τα\s+|every\s+)?(.+)$/u.exec(p.trim());
      const n = m && nth(m[1], m[2].length), text = n && write(n);
      if (!m || !text) return { status: 'note' };
      const s = tools.said(m[4]), w = setIn(m[4].replace(/^(?=[[(])/, 'x ∈ '), 'x') ?? (s && s !== 'none' && s.any.length ? whereOf(s.any, 'x') : null);
      const h = whereOf([{ sides: [text, '0'], rels: [`${m[3][0]}=` as '<='] }], 'x'), dom = whereOf([{ sides: [text, text], rels: ['='] }], 'x');
      if (!w || !h || !dom) return { status: 'note' };
      const x = differ(h, w).extra;
      if (x === null) return fine();
      return Number.isFinite(numberOf(n!, x)) && Math.abs(numberOf(n!, x)) > 1e-6 ? wrong(`Το πρόσημο δεν είναι αυτό παντού: δοκιμάστε $x=${Number(x.toFixed(2))}$.`.replace('.', '{,}').replace(/\{,\}(?=\$)/, '.'), `The sign is not this everywhere: try $x=${Number(x.toFixed(2))}$.`) : { status: 'note' };
    });

    for (const r of rows.slice(i)) {
      let t = read(r).replace(/^\s*(?:[^=<>:]*\p{L}{3,}[^=<>:]*):\s*(?=.*[=<>])/u, '').replace(/^\s*(?:(?:για|αν|όταν|for|if|when)\s+)?[xyt]\s*=\s*[^=,:;]+?\s*:\s*(?=.*=)/iu, '');
      const lean = slope === null ? null : /(?<!\p{L})(κάθετ|παράλληλ|perpendicular|parallel).*?(?<!\p{L})(?:λ|\\lambda|m)_?\{?([\p{L}\d])?\}?\s*=\s*([^=,;]+)$/iu.exec(r.text.replace(/\$/g, '').replace(/[.;]\s*$/, ''));
      if (lean && !/[ε1]/.test(lean[2] ?? '')) {
        const v = attempt(() => { const n = parseMath(lean[3]); return plainNumber(n) ? numberOf(n, 0) : null; }), right = /^(?:κ|perp)/i.test(lean[1]);
        if (v !== null) { put_(r, near(right ? v * slope! : v, right ? -1 : slope!) ? fine() : right ? wrong('Οι κλίσεις δύο κάθετων ευθειών έχουν γινόμενο $-1$.', 'The slopes of two perpendicular lines multiply to $-1$.') : wrong('Οι παράλληλες ευθείες έχουν ίση κλίση.', 'Parallel lines have equal slopes.')); vals.set(lean[2] ? `λ${lean[2]}` : 'λ', v); begun = true; done = true; continue; }
      }
      // x + y = 5, and then x = 2, y = 3: one pair of its solutions, not another equation.
      const pair = line === null ? null : /^\s*(?:για\s+)?x\s*=\s*([-−\d.,/]+?)\s*(?:,|;|και|and|:)\s*y\s*=\s*([-−\d.,/]+)\s*$/iu.exec(read(r));
      if (pair) {
        const v = attempt(() => { const [l, m, x, y] = [...line!, pair[1], pair[2]].map((q) => parseMath(q)); return near(at(l, { x: numberOf(x, 0), y: numberOf(y, 0) }), at(m, { x: numberOf(x, 0), y: numberOf(y, 0) })); });
        if (v !== null) { put_(r, v ? fine() : wrong('Αυτές οι τιμές δεν επαληθεύουν την εξίσωση.', 'These values do not satisfy the equation.')); done = true; continue; }
      }
      // «β) …»: another question, and nothing of the first one's sum goes on here.
      if (/^\s*[β-ω]\s*[).]\s/u.test(r.text)) chain = null;
      if (r.note && !(turn as unknown)) { if (/^\s*(?:[α-ω]|i{1,3}|\d)\s*[).]\s.*=|=[^=]*(?:∫|\\int)/u.test(r.text)) chain = null; put_(r, { status: 'note' }); continue; }
      // «για y = 0, 3x + 2 = 0», «x = 1: y = −2»: what is set here says nothing about the values found before.
      const set = /^\s*(?:(?:για|αν|όταν|for|if|when)\s+[xyt]\s*=\s*[^=,:;]+?\s*(?:,|:|είναι|τότε|έχουμε)|[xyt]\s*=\s*[^=,:;]+?\s*:)\s*(?=.*=)/iu.exec(r.text);
      if (set) { for (const q of ['x', 'y', 't']) vals.delete(q); chain = null; }
      // De L'Hospital is for 0/0 and ∞/∞.
      const was = quotient as { f: Node; to: number; n: Node | null; side: 1 | -1 | 0 } | null;
      if (was && was.f.k === 'bin' && was.f.op === '/' && /h[oô]s?pital|λοπιτ[άα]λ|(?<!\p{L})D\.?L\.?H/iu.test(r.text)) {
        const [p, q] = [was.f.a, was.f.b].map((z) => limitOf(z, was.to, was.n, was.side));
        if (p !== null && q !== null && Number.isFinite(q) && !(near(p, 0) && near(q, 0))) { put_(r, wrong('Ο κανόνας De L’Hospital θέλει μορφή $0/0$ ή $\\infty/\\infty$, και εδώ δεν έχουμε τέτοια.', 'De L’Hospital needs the form $0/0$ or $\\infty/\\infty$, and this is neither.')); chain = null; quotient = null; continue; }
      }
      const sign = /^(.*?)\s*(?:για|στο|στα|όταν|for|when|on)\s+(.*)$/u.exec(tools.strip(t));
      if (!/^\s*=/.test(t)) t = tools.strip(t).replace(/^(?:είναι|έχουμε|ισχύει|με)\s+/u, '');
      if (!plainF || !DEF.test(t) || src.size === 0) spot(t);
      const starts = /^\s*=/.test(t);
      // Κέντρο Κ(4, −1), ακτίνα ρ = 3.
      const mid = line && /κέντρο|center|centre/iu.test(r.text) ? [...r.text.replace(/\\left|\\right|\$/g, '').matchAll(/\(\s*(-?[^(),;=]+?)\s*(?:;|,\s*)\s*(-?[^(),;=]+?)\s*\)/g)].map((m) => [m[1], m[2]].map((q) => attempt(() => plainNumber(parseMath(q)) ? numberOf(parseMath(q), 0) : null))).filter((q) => q.every((z) => z !== null)).pop() as [number, number] | undefined : undefined;
      if (mid && line) {
        const [l, m] = (line as [string, string]).map((q) => parseMath(q)), h = (x: number, y: number) => at(l, { x, y }) - at(m, { x, y });
        const even_ = [0.7, 2.3].every((u) => near(h(mid[0] + u, mid[1] + 1.1), h(mid[0] - u, mid[1] + 1.1), 1e-6) && near(h(mid[0] + 1.3, mid[1] + u), h(mid[0] + 1.3, mid[1] - u), 1e-6));
        const ray = /(?:ρ|R|r|\\rho|ακτίνα|radius)\s*=\s*([^=,;]+)$/u.exec(r.text.replace(/\$/g, '')), v = ray ? attempt(() => plainNumber(parseMath(ray[1])) ? numberOf(parseMath(ray[1]), 0) : null) : null;
        put_(r, !even_ ? wrong('Αυτό δεν είναι το κέντρο του κύκλου: δείτε τα πρόσημα.', 'This is not the centre of the circle: look at the signs.') : v !== null && Math.abs(h(mid[0] + v, mid[1])) > 1e-6 ? wrong('Η ακτίνα δεν είναι αυτή.', 'That is not the radius.') : fine());
        continue;
      }
      if (/^\(?\s*ε\p{L}?\d?\s*\)?\s*:/u.test(t)) { put_(r, { status: 'note' }); continue; }
      const parts = VALUE.test(t) || starts ? [t] : apart(t);
      const vs: V[] = [];
      let taken = false;
      // f'(x) > 0 για x < −1 ή x > 3.
      if (plainF && sign && /[<>]/.test(sign[1]) && /[<>∈]/.test(sign[2]) && !/και/u.test(sign[1]) && /^[fghFPQ]\s*['’′]*\s*\(\s*x\s*\)/u.test(sign[1])) {
        flush();
        put_(r, worst(signsOf(tools.strip(t))));
        continue;
      }
      for (const p of parts) {
        if (VALUE.test(p) && !/[=≈<>]/.test(p)) {
          const v = value(expand(p.replace(/^[^\\∫]*?(?=\\?lim|∫|\\int)/u, (words) => /[\d\s()/·*.,π+-]*$/u.exec(words)![0].replace(/^[\s.,)]+/, ''))));
          if (v !== null) { chain = v; vs.push({ status: begun ? 'note' : 'start' }); begun = true; } else vs.push(begun ? cant : { status: 'note' });
          continue;
        }
        let bits = p.split(/<=|>=|[=≈<>]/).map((q) => q.trim());
        const rels = p.match(/<=|>=|[=≈<>]/g) ?? [];
        if (!rels.length || (bits.some((q) => !q) && !starts)) { vs.push({ status: 'note' }); continue; }
        // The sign of what was found: … < 0.
        let below: string | null = null;
        if (rels.length > 1 && /[<>]/.test(rels[rels.length - 1]) && bits[bits.length - 1] === '0' && rels.slice(0, -1).every((q) => /^[=≈]$/.test(q))) { below = rels[rels.length - 1]; bits = bits.slice(0, -1); }
        else if (rels.some((q) => /[<>]/.test(q))) {
          const w = [...letters(...bits)];
          if (turn && w.length === 1 && w[0] === (turn as { letter: string }).letter) { (turn as { part: Row[] }).part.push(r); taken = true; break; }
          vs.push({ status: 'note' }); continue;
        }
        const lead = starts ? '' : bits[0], body = starts ? bits.slice(1) : bits;
        if (body.some((q) => tools.prose(q.replace(/\\\p{L}+|lim/gu, ' ')))) { vs.push({ status: 'note' }); continue; }
        const fx = /^([fghFPQ])\s*(['’′]*)\s*\(\s*([^()]*)\s*\)$/u.exec(lead);
        const name = NAME.test(lead) && !(lead.length === 1 && src.has(lead)) ? lead : null;
        // The derivative as the student gives it.
        if (fx && fx[3] === 'x' && src.has(fx[1])) {
          const k = fx[2].length, mine = nth(fx[1], k), list = body.slice(1).map((q) => expand(q));
          const last = list[list.length - 1];
          // f'(x) = 2x·(1/x) = 2 states the derivative first.
          const states = list.slice(0, -1).some((q) => typeof q !== 'string' || !mine || compareMath(write(mine), q).verdict === 'different');
          if (typeof last === 'string' && mine && free(last) && variablesIn(mine).size && !states) { flush(); turn = { start: `${write(mine)} = ${last}`, letter: 'x', part: [] }; vs.push(begun ? fine(L(`Από εδώ λύνουμε για το $${fx[1]}${"'".repeat(k)}(x)$ που βρήκατε.`, `From here we solve with the $${fx[1]}${"'".repeat(k)}(x)$ you found.`)) : { status: 'note' }); continue; }
          if (!mine || list.some((q) => typeof q !== 'string')) { vs.push(cant); continue; }
          // f(x) = g(x): where the two meet.
          if (src.size > 1 && body.length === 2 && /^[fghFPQ]\s*\(\s*x\s*\)$/u.test(body[1])) { flush(); turn = { start: `${write(mine)} = ${last}`, letter: 'x', part: [] }; vs.push({ status: 'note' }); continue; }
          let v: V = fine(), from = write(mine)!;
          for (const [j, q] of (list as string[]).entries()) {
            const c = compareMath(from, q).verdict;
            if (c === 'inconclusive') v = worst([v, cant]);
            else if (c === 'different') {
              const slip = j === 0 && k ? tools.slip(write(nth(fx[1], k - 1)!)!, q) : null;
              v = worst([v, wrong(j === 0 && k && src.get(fx[1])!.length === k + 1 && !vals.has(`${fx[1]}${k}`) ? 'Η παράγωγος δεν είναι αυτή.' : 'Αυτή η γραμμή δεν είναι ίση με την προηγούμενη.', j === 0 && k && !vals.has(`${fx[1]}${k}`) ? 'That is not the derivative.' : 'This line is not equal to the one before.', slip ? { slip } : {})]);
              from = q;
            }
          }
          vals.set(`${fx[1]}${k}`, 1);
          const kept = attempt(() => parseMath(from));
          if (kept) src.set(fx[1], [...src.get(fx[1])!.slice(0, k), kept]);
          if (below && v.status !== 'wrong') { const w = whereOf([{ sides: [from, '0'], rels: [below as '<'] }], 'x'); if (w && whereAll(from, w) === false) v = cant; }
          vs.push(v);
          continue;
        }
        const list = body.map((q) => (name && q === lead ? null : expand(q)));
        const nums = list.map((q) => value(q));
        const rest = name ? list.slice(1) : list, vals0 = name ? nums.slice(1) : nums, texts = name ? body.slice(1) : body;
        // Only numbers: they must agree, and be what this name was worth.
        if (rest.length && vals0.every((q) => q !== null)) {
          const all = vals0 as number[];
          // s² = 3,6 and then s = √3,6.
          const square = name === null ? undefined : vals.get(`${name.replace(/(?:²|\^\s*\{?2\}?)$/, '')}²`);
          // ημx = 1, and then ημx = 1/2: two cases, not one value.
          const before = name && /x/.test(name) ? null : name ? vals.get(name.replace(/\^\s*\{?2\}?$/, '²')) ?? (square !== undefined && square >= 0 && !/²$|\^/.test(name) ? Math.sqrt(square) : null) : starts ? chain : null;
          let v: V = fine();
          for (let j = 1; j < all.length; j++) if (!agree(all[j - 1], all[j], texts[j])) { v = SUMS(); break; }
          if (before !== null && before !== undefined && !agree(before, all[0], texts[0])) v = wrong('Αυτή η γραμμή δεν είναι ίση με την προηγούμενη.', 'This line is not equal to the one before.');
          const known = before !== null && before !== undefined;
          chain = all[all.length - 1];
          if (all.length > 1 && digits(texts[texts.length - 1])) chain = all[all.length - 2];
          if (name) vals.set(name.replace(/\^\s*\{?2\}?$/, '²'), chain);
          if (v.status !== 'wrong' && !known && all.length === 1 && !fx) v = { status: begun ? 'note' : 'start' };
          else if (!begun && v.status !== 'wrong') v = { status: 'start' };
          begun = true; done = known || all.length > 1;
          // An area where f changes sign.
          const zone = area as { f: Node; a: number; b: number } | null;
          area = null;
          if (zone && v.status !== 'wrong' && /εμβαδ|area/iu.test(whole) && p.split('=').every((q) => (q.match(/∫|\\int/g) ?? []).length < 2)) {
            const size = areaOf({ k: 'fn', name: 'abs', a: zone.f }, zone.a, zone.b);
            if (size !== null && Math.abs(Math.abs(areaOf(zone.f, zone.a, zone.b) ?? 0) - Math.abs(size)) > 1e-3) v = { status: 'care', say: L('Η συνάρτηση αλλάζει πρόσημο σε αυτό το διάστημα: το εμβαδόν θέλει το $|f(x)|$, δηλαδή χωριστό ολοκλήρωμα για κάθε κομμάτι.', 'The function changes sign on this interval: an area needs $|f(x)|$, that is, a separate integral for each piece.') };
          }
          vs.push(v);
          continue;
        }
        if (list.some((q, j) => q === null && !(name && j === 0))) { vs.push(begun ? cant : { status: 'note' }); continue; }
        const strs = list.map((q, j) => (q === null ? body[j] : String(q)));
        const ls = [...letters(...strs)];
        if (ls.includes('?')) { vs.push(cant); continue; }
        // A line through points of the graph.
        if (ls.includes('y') && ls.every((q) => q === 'x' || q === 'y') && strs.length === 2) {
          flush();
          const [f, d] = src.size === 1 ? [nth([...src.keys()][0], 0), nth([...src.keys()][0], 1)] : [null, null];
          const real = x0 !== null && f && d ? (() => { const [a, b] = [numberOf(f, x0!), numberOf(d, x0!)]; return Number.isFinite(a) && Number.isFinite(b) ? { a, b } : null; })() : null;
          const [l, m] = strs.map((q) => parseMath(q));
          const h = (x: number, y: number) => at(l, { x, y }) - at(m, { x, y });
          const on = real ? [0.7, -1.9, 3.3].every((x) => Math.abs(h(x, real.a + real.b * (x - x0!))) < 1e-6 * Math.max(1, Math.abs(x) * 10)) && Math.abs(h(0.7, real.a + real.b * (0.7 - x0!) + 1)) > 1e-3 : null;
          const pointed = /^y\s*[-+]/.test(strs[0]) && /\(\s*x/.test(strs[1]);
          const v = line ? compareMath(line.join('='), strs.join('=')).verdict : null;
          const kept = v === null || v === 'inconclusive' ? null : v === 'equal' ? true : pointed ? null : false;
          const misses = !real && through && points.length > 0 && !(v === 'equal') && !points.some((q) => Math.abs(h(q[0], q[1])) < 1e-6);
          line = [strs[0], strs[1]];
          done = true;
          if (misses && pointed) { vs.push(wrong('Αυτή η ευθεία δεν περνά από το σημείο της εκφώνησης.', 'This line does not pass through the given point.')); continue; }
          if (kept === null && !on && points.length && through && !misses) { vs.push(begun ? fine() : { status: 'start' }); begun = true; continue; }
          if (!begun) { begun = true; vs.push({ status: 'start' }); continue; }
          vs.push(on || kept ? fine() : kept === false ? wrong('Αυτή η εξίσωση δεν είναι ίδια με της προηγούμενης γραμμής.', 'This is not the same equation as the one before.')
            : on === false && /εφαπτ|tangent/iu.test(whole) ? wrong('Αυτή δεν είναι η εφαπτομένη σε αυτό το σημείο: δείτε το σημείο και την κλίση.', 'This is not the tangent at that point: look at the point and the slope.') : { status: 'note' });
          continue;
        }
        if (ls.length === 1 && !name) {
          if (mixed) { vs.push({ status: 'note' }); continue; }
          if (strs.length < 2) {
            // = 9 + 6h + h² − 9 − 3h goes on from the end of the line above.
            const up = starts && rows[rows.indexOf(r) - 1] ? expand(read(rows[rows.indexOf(r) - 1]).split('=').pop()!.trim()) : null, c = typeof up === 'string' && !tools.prose(up) && attempt(() => [...variablesIn(parseMath(up))].join() === ls[0]) ? compareMath(up, strs[0]).verdict : 'inconclusive';
            vs.push(c === 'equal' ? fine() : c === 'different' ? wrong('Αυτή η γραμμή δεν είναι ίση με την προηγούμενη.', 'This line is not equal to the one before.') : starts ? cant : { status: 'note' });
            continue;
          }
          const x = ls[0];
          if (turn && (turn as { letter: string }).letter === x) { (turn as { part: Row[] }).part.push(r); taken = true; break; }
          // f'(ξ) = 12/2 = 6: an equation about ξ.
          const tail = nums.slice(1);
          flush();
          let v: V = { status: 'note' };
          for (let j = 1; j < tail.length; j++) if (tail[j - 1] !== null && tail[j] !== null && !agree(tail[j - 1]!, tail[j]!, body[j + 1])) v = SUMS();
          turn = { start: `${strs[0]} = ${strs[strs.length - 1]}`, letter: x, part: [] };
          vs.push(v);
          continue;
        }
        vs.push({ status: 'note' });
      }
      if (taken) continue;
      const waiting = turn as { part: Row[] } | null;
      const v = vs.length ? worst(vs) : { status: 'note' as const };
      if (waiting && waiting.part.length) { const q = turn!; turn = null; hand(q.start, q.part); }
      // Nothing is compared with a line that could not be read.
      if (v.status === 'unsure' && VALUE.test(t)) chain = null;
      put_(r, v);
    }
    flush();
    const order = new Map(rows.map((r, k) => [`${r.line}|${r.text}`, k]));
    lines.sort((a, b) => a.line - b.line || (order.get(`${a.line}|${a.text}`) ?? 0) - (order.get(`${b.line}|${b.text}`) ?? 0));
    return finish(done);
  }
  /** x ∈ (−∞, 2] ∪ [5, +∞). */
  function setIn(t: string, x: string): Where | null {
    const m = new RegExp(`^${x}\\s*∈\\s*(.+)$`, 'u').exec(t);
    if (!m) return null;
    const ps = m[1].split(/\s*(?:∪|\\cup)\s*|(?<=[)\]])\s*(?:,|και|and|ή|or)\s*(?=[([])/).map((p) => /^([[(\]])\s*(.+?)\s*(?:;|,\s+|,(?!\d))\s*(.+?)\s*([\])[])$/.exec(p.trim()));
    if (!ps.every(Boolean)) return null;
    const far = (q: string) => (/∞|\\infty/.test(q) ? (/^[-−]/.test(q) ? -Infinity : Infinity) : attempt(() => numberOf(parseMath(q), 0)));
    const es = ps.map((p) => ({ a: far(p![2]), b: far(p![3]), l: p![1] === '[', r: p![4] === ']' }));
    if (es.some((e) => e.a === null || e.b === null)) return null;
    return { at: (v) => es.some((e) => (v > e.a! || (e.l && near(v, e.a!))) && (v < e.b! || (e.r && near(v, e.b!))) && !(near(v, e.a!) && !e.l) && !(near(v, e.b!) && !e.r)), edges: es.flatMap((e) => [e.a!, e.b!]).filter(Number.isFinite), wavy: false };
  }
  function whereAll(f: string, w: Where): boolean | null { const n = attempt(() => parseMath(f)); if (!n) return null; for (let x = -9.93; x < 10; x += 0.37) if (Number.isFinite(numberOf(n, x)) && !w.at(x)) return false; return true; }
}
