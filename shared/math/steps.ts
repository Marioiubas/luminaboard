import { typed } from './typed';
import { angles, sober } from './evidence';
import { again } from './again';
import { confirm } from './confirm';
import { convert } from './convert';
import { calm } from './calm';
import { meant } from './meant';
import { moments } from './moments';
import { rates } from './rates';
import { derived } from './derived';
import { fair } from './fair';
import { doubted, hurried } from './doubt';
import { exercise, quantities } from './measured';
import { quotedRules } from './rules';
import { hand } from './hand';
import { answers } from './overlooked';
import { settled } from './settled';
import { plainSlips } from './slips';
import { differ, whereOf } from './truth';
import { compareMath, parseMath, variablesIn, type Node } from './equivalence';
import { Beyond, ZERO, apart, asQ, byAtom, diff, div, fresh, fromNode, hasX, isZero, late, mul, num, over, pAtoms, atomOf, poly, stopped, sub, valueOf, type El } from './exact';
import { checkLedger, isLedger, isQuantity, REACTION } from './ledger';
import { putIn, bare, plainNumber, rounded } from './numbers';
import { tex } from './print';
import { Cannot, LINE, Work, close, ptOf, shut, where, zerosOf, type Edge, type Lang, type Part } from './solve';
import { domainOf, numberOf, numberPt, pretty } from './study';
import { explained } from './why';
import { parameters } from './params';
import { conditions } from './conditions';
import { checkKnown } from './known';
import { alone } from './alone';
import { always, checkWhole, clean, even, type Row, type Tools } from './whole';

/**
 * Reads a solution line by line and finds the first line that does not follow from the one before.
 *
 * Every verdict is a proof: two lines agree when they have the same solutions (or are the same
 * expression), found by exact algebra. A line nobody can judge is «unsure», never «wrong». The guess
 * about *what* went wrong is given only when repeating that very slip produces the student's line.
 */
export type StepStatus = 'start' | 'ok' | 'care' | 'wrong' | 'follows' | 'unsure' | 'note';
export interface StepLine {
  /** Line of the text, from 1. */
  line: number;
  text: string;
  status: StepStatus;
  /** What is the matter, without giving the answer. */
  say?: string;
  /** The slip that gives exactly this line. */
  slip?: string;
  /** What should hold here. */
  right?: string;
}
export interface StepCheck {
  lines: StepLine[];
  /** Line of the first mistake. */
  first: number | null;
  end: 'done' | 'going' | 'wrong' | 'unknown';
  what: 'equation' | 'inequality' | 'expression' | 'function' | 'integral' | 'formula' | null;
}

const MAX_LINES = 40;

/* ---------- Small tools on what was typed ---------- */

const N = (v: number): Node => (v < 0 ? { k: 'neg', a: N(-v) } : { k: 'num', n: BigInt(v), d: 1n });
const B = (op: '+' | '-' | '*' | '/' | '^', a: Node, b: Node): Node => ({ k: 'bin', op, a, b });
const F = (name: string, a: Node): Node => ({ k: 'fn', name, a });
const NEG = (a: Node): Node => ({ k: 'neg', a });
const sameNode = (a: Node, b: Node): boolean => { try { return isZero(sub(fromNode(a), fromNode(b))); } catch (e) { if (late()) throw e; return false; } };
const within = <T,>(work: () => T): T | null => {
  try { return work(); } catch (e) {
    if (e instanceof Cannot || e instanceof Beyond || e instanceof RangeError || (e instanceof Error && !(e instanceof TypeError))) return null;
    throw e;
  }
};
/**
 * Two lines about one unknown that the exact algebra cannot solve, by plain numbers: is every solution of
 * the first still one of the second? null when no solution was found to look at. Finds crossings, not touches.
 */
function keepsRoots(a: Claim[], b: Claim[], letter: string): boolean | null {
  const read = (any: Claim[]) => any.flatMap((c) => c.sides.slice(1).map((s) => { const [l, r] = [c.sides[0], s].map((q) => rename(parseMath(q), letter)); return (x: number) => numberOf(l, x) - numberOf(r, x); }));
  const next = read(b), step = 1 / 16;
  let found = 0;
  for (const h of read(a)) for (let x = -60 - step / 3; x < 60; x += step) {
    let p = x, q = x + step, u = h(p);
    if (!(u * h(q) < 0)) continue;
    for (let i = 0; i < 60; i++) { const m = (p + q) / 2, v = h(m); if (u * v <= 0) q = m; else { p = m; u = v; } }
    // A jump of 1/x is no solution.
    if (Math.abs(h(p)) > 1e-6) continue;
    found++;
    if (!next.some((f) => Math.min(Math.abs(f(p)), Math.abs(f(q)), Math.abs(f((p + q) / 2))) < 1e-5)) return false;
  }
  return found ? true : null;
}
/** The one unknown, called x from here on. */
const rename = (n: Node, from: string): Node =>
  n.k === 'var' ? (n.name === from ? { k: 'var', name: 'x' } : n)
    : n.k === 'bin' ? { ...n, a: rename(n.a, from), b: rename(n.b, from) }
      : n.k === 'neg' || n.k === 'fn' ? { ...n, a: rename(n.a, from) } : n;

type Rel = '=' | '<' | '<=' | '>' | '>=';
const FLIP: Record<Rel, Rel> = { '=': '=', '<': '>', '>': '<', '<=': '>=', '>=': '<=' };
/** One relation, a chain of them as written: 1 < x ≤ 3. */
interface Claim { sides: string[]; rels: Rel[] }
type Said =
  | { k: 'claims'; any: Claim[]; dropped: Claim[] }
  | { k: 'set'; parts: string }
  | { k: 'none' } | { k: 'all' }
  | { k: 'disc'; sides: string[] }
  | { k: 'expr'; sides: string[]; lead: boolean }
  | { k: 'note' };

const WORDS = /^(?:και\s+)?(?:άρα|αρα|οπότε|οποτε|δηλαδή|δηλαδη|επομένως|επομενως|τότε|τοτε|έτσι|ετσι|έχουμε|εχουμε|είναι|ειναι|ισχύει|ισχυει|λύση|λυση|λύσεις|so|then|hence|thus|therefore|we have|solution)\s*:?\s+/iu;
const tidy = (s: string) => s.replace(/\{,\}/g, ',').replace(/([<>])\s+=/g, '$1=')
  .replace(/\$/g, '').replace(/\\(?:Leftrightarrow|iff|Rightarrow|implies)(?![A-Za-z])/g, '⇔')
  .replace(/\\(?:le|leq|leqslant)(?![A-Za-z])|≤|=<|⩽/g, '<=').replace(/\\(?:ge|geq|geqslant)(?![A-Za-z])|≥|⩾/g, '>=').replace(/\\(?:ne|neq)(?![A-Za-z])|!=/g, '≠')
  .replace(/\\lt(?![A-Za-z])/g, '<').replace(/\\gt(?![A-Za-z])/g, '>').replace(/\\approx(?![A-Za-z])/g, '≈').replace(/\\in(?![A-Za-z])/g, '∈').replace(/\\cup(?![A-Za-z])/g, '∪').replace(/\\infty/g, '∞')
  // f(x) → +∞ when x → 1+: arrows of a limit.
  .replace(/→(?=\s*(?:[-+−]?\s*∞|\d+[-+⁺⁻]?\s*(?:$|[:,)]|(?:και|άρα|οπότε|and|so)\s)))/gu, (m, at: number, all: string) => (/=[^→⇔⇒]*$/.test(all.slice(0, at)) ? m : '↦'))
  .replace(/<=>|⟺|⇔|⟹|⇒|=>(?=\s|[a-zα-ω]\s*=)|→/g, '⇔').replace(/↦/g, '→')
  // α + β = 5 (1): the number of the equation, not a factor.
  .replace(/(?<=[=<>≈][^=<>≈]*\S)\s+\(\d\)(?=\s*(?:$|[,;.]|(?:και|and|άρα|οπότε)\s))/gu, '')
  .replace(/₀/g, '0').replace(/₁/g, '1').replace(/₂/g, '2').replace(/₃/g, '3').replace(/₄/g, '4')
  .trim();

const FN = /arcsin|arccos|arctan|sqrt|frac|sin|cos|tan|cot|συν|ημ|εφ|σφ|abs|exp|log|ln|lim/giu;
/** Words, not letters that stand for numbers. */
const isWord = (t: string) => !isQuantity(t) && /^[\p{L}΄'’]+$/u.test(t) && (/^(?:να|η|ή|το|τα|τη|την|της|των|με|σε|αν|ότι|για|από|is|if|the|an?)$/iu.test(t) ? !/^(?:η|ή|a)$/iu.test(t) : t.replace(FN, '').length >= (/[α-ωά-ώ]/iu.test(t) ? 4 : 5));
const prose = (s: string) => s.replace(/\\\p{L}+/gu, ' ').split(/[^\p{L}΄'’]+/u).some((t) => t && isWord(t));

function strip(s: string): string {
  let t = s.trim().replace(/^(?:\d{1,2}|[α-ωa-z])\)\s*(?=\S)/iu, (m) => (/[+\-*/^=<>]/.test(s.slice(m.length, m.length + 1)) || !/[(]/.test(s) ? (/[+\-*/^=<>]/.test(s.slice(m.length, m.length + 1)) ? m : '') : m));
  // «K2Cr2O7: 2 + 2x − 14 = 0»: the substance it is about.
  t = t.replace(/^[A-Z][A-Za-z\d()]{1,14}\s*:\s*(?=[^:]*=)/, '');
  for (let i = 0; i < 3; i++) t = t.replace(WORDS, '');
  // «Να λυθεί η εξίσωση x^2 = 4»: the exercise is what follows the words.
  for (;;) { const m = /^([\p{L}΄'’]+)[\s:,]+(?=\S)/u.exec(t); if (!m || !(isWord(m[1]) || (/^(?:η|την?|οι)$/iu.test(m[1]) && prose(t)))) break; t = t.slice(m[0].length).replace(/^(?:η|την|οι)\s+(?![\s=<>≈])/iu, ''); }
  return t.replace(/[.;,]+$/, '').trim();
}
const RELS = /(<=|>=|=|<|>|≈)/;
function claimOf(s: string): Claim | null {
  const bits = s.split(RELS).map((x) => x.trim());
  if (bits.length < 3 || bits.some((b, i) => i % 2 === 0 && !b)) return null;
  return { sides: bits.filter((_, i) => i % 2 === 0), rels: bits.filter((_, i) => i % 2 === 1).map((r) => (r === '≈' ? '=' : (r as Rel))) };
}
const DROP = /\(?\s*(?:απορρ[ιί]πτ\p{L}*|απορ\.|rejected|not accepted)\s*\)?/iu;
const KEEP = /\(?\s*(?:δεκτ[ήέηεόο]\p{L}*|accepted)\s*\)?/iu;

function said(raw0: string): Said {
  // «x = 2 (το −2 απορρίπτεται)», «ν = −37/3 < 0 απορρίπτεται»: the value that goes, and why.
  const raw = raw0.replace(/^(.*?)(\p{L})\s*=\s*([^=]+?)\s*\((?:το|η|ο|the)\s+([-−]?[\d.,/√]+)\s+(απορρ[ιί]πτ\p{L}*|rejected|is rejected)\)\s*$/iu, '$1$2=$3 ή $2=$4 απορρίπτεται').replace(/(=[^=<>]*?)\s*[<>]\s*0\s*,?\s*(?=\(?\s*(?:απορρ[ιί]πτ|rejected))/iu, '$1 ');
  const whole = raw.trim().replace(/[.;,]+$/, '').replace(WORDS, '');
  if (/(?:για\s+κ[αά]θε|ταυτ[οό]τητα|α[οό]ριστη|for\s+(?:all|every)|identity)/iu.test(whole) && !/[=<>]/.test(whole)) return /≠|\\ne|!=/.test(whole) ? { k: 'note' } : { k: 'all' };
  const kept = KEEP.test(raw) && !/\s(?:ή|or)\s/iu.test(raw);
  let s = strip(kept ? raw.replace(KEEP, ' ') : raw);
  if (kept) s = s.replace(/^(?:η|την?|the)\s+/iu, '');
  if (!s) return { k: 'note' };
  if (/^(?:η\s+εξ[ιί]σωση\s+|η\s+αν[ιί]σωση\s+)?(?:αδ[υύ]νατη|δεν\s+[εέ]χει\s+(?:πραγματικ\p{L}*\s+)?(?:λ[υύ]σ|ρ[ιί]ζ)\p{L}*|no\s+(?:real\s+)?(?:solution|root)s?|impossible|x\s*∈\s*∅)/iu.test(s)) return { k: 'none' };
  if (/^x\s*∈\s*(?:ℝ|R|IR|ΙR)$/i.test(s)) return { k: 'all' };
  if (/^(?:Δ|D)\s*=/.test(s)) return { k: 'disc', sides: s.split('=').slice(1).map((x) => x.trim()) };
  const set = /^(?:x|S|Λ)\s*(?:∈|=)\s*([[(\]{].*[\])}])$/iu.exec(s);
  if (set && (/∈/.test(s) || /^[SΛ]/.test(s) || /\{/.test(s))) return { k: 'set', parts: set[1] };
  // «(3x²)³/x², x ≠ 0»: an expression, and where it has a value.
  const only = /^([^=<>≠∈]*x[^=<>≠∈]*?)\s*(?:,|\sμε\s|\sγια\s|\swith\s|\sfor\s)\s*x\s*≠[^=<>∈]+$/u.exec(s);
  if (only && !prose(only[1]) && within(() => parseMath(only[1]))) return { k: 'expr', sides: [only[1].trim()], lead: false };
  if (/≠|∈/.test(s)) return { k: 'note' };
  // The value of a polynomial, not a product; f1% = 20.
  if (/(?<!\p{L})[fφνNF]_?\{?\d\}?\s*\\?%/u.test(s)) return { k: 'note' };
  if (/(?<!\p{L})[PQ]\s*\(\s*-?\d+(?:[.,/]\d+)?\s*\)/u.test(s)) return { k: 'note' };
  s = s.replace(/(\p{L})_?([1-4])(?=\s*(?:=|≈|,\s*\p{L}_?[1-4]\s*=))/gu, (m, l: string) => (/^[xtyω]$/i.test(l) ? l : m)).replace(/([xtyω])_?1\s*,\s*\1_?2(?=\s*=)/giu, '$1').replace(/(?<!\p{L})([xtyω])_?\{?1,2\}?/giu, '$1');
  // «x² = 4, x > 0», «x² = 4 (x > 0)»: the condition holds together with the equation, it is not another case.
  s = s.replace(/^([^,;<>]*=[^,;<>]*?)\s*(?:[,;]\s*(?:με\s+|για\s+|with\s+)?|\(\s*)(\p{L}\s*[<>]=?\s*-?\d+(?:[.,/]\d+)?)\s*\)?$/u, '$1 και $2');
  const both = s.split(/\s+(?:ή|η|or|∨)\s+|\s*∨\s*|[,;]\s*(?=\p{L}[^=<>]{0,12}(?:<=|>=|=|<|>|≈))/iu).flatMap((p) => {
    const parts = p.split(/\s+(?:και|and|&)\s+/iu);
    // «x = 2 και x = 3» lists two solutions; «x > 1 και x < 3» is one condition, which stays whole.
    return parts.length > 1 && parts.every((q) => /=|≈/.test(q) && !/[<>]/.test(q)) ? parts : [p];
  }).map((x) => x.trim()).filter(Boolean);
  if (both.some((b) => prose(b.replace(DROP, '').replace(KEEP, '')))) return { k: 'note' };
  if (both.some((b) => RELS.test(b))) {
    const any: Claim[] = [], dropped: Claim[] = [];
    for (const b of both) {
      const out = DROP.test(b);
      const clean = b.replace(DROP, '').replace(KEEP, '').trim();
      if (/^=/.test(clean)) return { k: 'expr', sides: clean.split('=').map((x) => x.trim()).filter(Boolean), lead: true };
      const c = claimOf(clean);
      if (!c) return { k: 'note' };
      const many = c.sides.some((x) => x.includes('±')) ? [{ ...c, sides: c.sides.map((x) => x.replace('±', '+')) }, { ...c, sides: c.sides.map((x) => x.replace('±', '-')) }] : [c];
      (out ? dropped : any).push(...many);
    }
    return { k: 'claims', any, dropped };
  }
  return { k: 'expr', sides: [s], lead: false };
}

/* ---------- Solutions ---------- */

const point = (e: Edge): Part => ({ a: { ...e, in: true }, b: { ...e, in: true } });
function union(list: Part[]): Part[] {
  const out: Part[] = [];
  for (const p of [...list].sort((x, y) => x.a.v - y.a.v || Number(y.a.in) - Number(x.a.in))) {
    const last = out[out.length - 1];
    if (last && (p.a.v < last.b.v - 1e-12 || (close(p.a.v, last.b.v) && (p.a.in || last.b.in)))) {
      if (close(p.b.v, last.b.v)) last.b = { ...last.b, in: last.b.in || p.b.in };
      else if (p.b.v > last.b.v) last.b = p.b;
    } else out.push({ a: { ...p.a }, b: { ...p.b } });
  }
  return out;
}
function meet(a: Part[], b: Part[]): Part[] {
  const out: Part[] = [];
  for (const p of a) for (const r of b) {
    const lo = close(p.a.v, r.a.v) ? { ...p.a, in: p.a.in && r.a.in } : p.a.v > r.a.v ? p.a : r.a;
    const hi = close(p.b.v, r.b.v) ? { ...p.b, in: p.b.in && r.b.in } : p.b.v < r.b.v ? p.b : r.b;
    if (lo.v < hi.v && !close(lo.v, hi.v) || (close(lo.v, hi.v) && lo.in && hi.in)) out.push({ a: lo, b: hi });
  }
  return union(out);
}
/** `slack`: how far a rounded answer may be. */
const equalSets = (a: Part[], b: Part[], slack = 0): boolean =>
  a.length === b.length && a.every((p, i) => [[p.a, b[i].a], [p.b, b[i].b]].every(([x, y]) => (x.v === y.v || close(x.v, y.v) || Math.abs(x.v - y.v) <= slack) && x.in === y.in));
const holds = (big: Part[], small: Part[], slack = 0) => {
  if (!slack) return equalSets(meet(big, small), small);
  return small.every((s) => big.some((b) => (b.a.v <= s.a.v + slack) && (b.b.v >= s.b.v - slack)));
};
const isPoints = (s: Part[]) => s.every((p) => p.a.v === p.b.v);
const minus = (a: Part[], b: Part[]): Part[] => a.filter((p) => !b.some((r) => close(r.a.v, p.a.v) && close(r.b.v, p.b.v)));

const wavy = (e: El): boolean => [...pAtoms(e.num), ...pAtoms(e.den)].some((id) => { const a = atomOf(id); return a.x && (a.kind === 'sin' || a.kind === 'cos' || Boolean(a.u && wavy(a.u))); });

/** Where a relation holds. Throws when the exact algebra cannot say. */
function solve(l: Node, rel: Rel, r: Node, w: Work): Part[] {
  const h = sub(fromNode(l), fromNode(r));
  if (wavy(h)) throw new Cannot('periodic');
  const D = domainOf(B('-', l, r), LINE, new Work(w.lang));
  if (!hasX(h)) {
    const v = isZero(h) ? 0 : valueOf(h, 0);
    return (rel === '=' ? v === 0 : rel === '<' ? v < 0 : rel === '<=' ? v <= 0 : rel === '>' ? v > 0 : v >= 0) ? D : [];
  }
  if (rel === '=') return union(zerosOf(h, D, w).map((p) => point(shut(p))));
  return union(where(h, D, rel, w));
}

interface Eq { l: Node; rel: Rel; r: Node }
/** Everything a line says about x, as solutions, and the relations it was read from. */
interface Line { sols: Part[]; eqs: Eq[]; shown: boolean; slack: number; broken?: [string, string] }

const isX = (n: Node) => n.k === 'var' && n.name === 'x';
const places = (s: string) => { const m = /\d[.,](\d+)/.exec(s); return m ? 0.51 * 10 ** -m[1].length : 0; };

function readClaims(any: Claim[], letter: string, w: Work, put?: (s: string) => Node | null): Line {
  const side = (s: string) => put?.(s) ?? rename(parseMath(s), letter);
  const eqs: Eq[] = [];
  let slack = 0, broken: [string, string] | undefined;
  const sets = any.map((c) => {
    const pieces = c.sides.length === 1 ? [] : c.sides.map((s) => s.split(/\s+(?:και|and|&)\s+/iu));
    // «x > 1 και x < 3»: every relation must hold.
    const flat: Array<{ sides: string[]; rels: Rel[] }> = [{ sides: [], rels: [] }];
    pieces.forEach((p, i) => {
      flat[flat.length - 1].sides.push(p[0]);
      if (p.length > 1) flat.push({ sides: [p[1]], rels: [] });
      if (i < c.rels.length) flat[flat.length - 1].rels.push(c.rels[i]);
    });
    let sols: Part[] | null = null;
    for (const f of flat) {
      // «2x − x =< + 1»: a relation with nothing on one side.
      if (!f.rels.length || f.sides.length !== f.rels.length + 1) throw new Cannot('broken');
      const nodes = f.sides.map(side);
      if (f.rels.every((r) => r === '=')) {
        // x = 9 − 5 = 4: one equation, and sums that must be right.
        for (let i = 2; i < nodes.length; i++) if (!sameNode(nodes[i - 1], nodes[i]) && !(places(f.sides[i]) && plainNumber(nodes[i]) && Math.abs(valueOf(sub(fromNode(nodes[i - 1]), fromNode(nodes[i])), 0)) <= places(f.sides[i]))) broken ??= [f.sides[i - 1], f.sides[i]];
        const last = broken || (isX(nodes[0]) && plainNumber(nodes[nodes.length - 1])) ? nodes[nodes.length - 1] : nodes[1];
        if (isX(nodes[0])) slack = Math.max(slack, places(f.sides[f.sides.length - 1]));
        eqs.push({ l: nodes[0], rel: '=', r: last });
        const s = solve(nodes[0], '=', last, w);
        sols = sols ? meet(sols, s) : s;
      } else {
        for (let i = 0; i < f.rels.length; i++) {
          eqs.push({ l: nodes[i], rel: f.rels[i], r: nodes[i + 1] });
          const s = solve(nodes[i], f.rels[i], nodes[i + 1], w);
          sols = sols ? meet(sols, s) : s;
        }
      }
    }
    return sols ?? [];
  });
  const shown = eqs.every((e) => (isX(e.l) && plainNumber(e.r)) || (isX(e.r) && plainNumber(e.l)));
  return { sols: union(sets.flat()), eqs, shown, slack, broken };
}

function readSet(text: string): Part[] {
  if (/^\{/.test(text)) {
    const inside = text.slice(1, -1).trim();
    return inside ? union(inside.split(/\s*;\s*|,\s+|,(?!\d)/).map((p) => point(shut(numberPt(p))))) : [];
  }
  const far = (s: string): number | null => (/^[+]?\s*∞$/.test(s) ? Infinity : /^[-−]\s*∞$/.test(s) ? -Infinity : null);
  return union(text.split(/\s*(?:∪|\s+ή\s+|\bU\b)\s*/).map((piece) => {
    const m = /^([[(\]])\s*(.+?)\s*(?:;|,\s+|,(?!\d)|,(?=[^,]*$))\s*(.+?)\s*([\])[])$/.exec(piece.trim());
    if (!m) throw new Cannot('read');
    const edge = (s: string, closed: boolean): Edge => { const f = far(s); return f !== null ? { v: f, pt: null, in: false } : { v: numberPt(s).v, pt: numberPt(s), in: closed }; };
    return { a: edge(m[2], m[1] === '['), b: edge(m[3], m[4] === ']') };
  }));
}

/* ---------- Slips: the same step with one well-known mistake ---------- */

type Slip = { n: Node; el: string; en: string };
/** Every tree that comes from this one with a single slip somewhere. */
function slips(n: Node): Slip[] {
  const out: Slip[] = [];
  const add = (m: Node, el: string, en: string) => out.push({ n: m, el, en });
  if (n.k === 'bin' && n.op === '^' && plainNumber(n.b)) {
    if (n.a.k === 'bin' && (n.a.op === '+' || n.a.op === '-') && n.b.k === 'num' && n.b.n === 2n) {
      const sq = (e: Node) => B('^', e, n.b);
      const say: [string, string] = n.a.op === '+'
        ? ['Το $(α+β)^2$ έχει και τον όρο $2αβ$: $(α+β)^2=α^2+2αβ+β^2$.', '$(a+b)^2$ also has the term $2ab$: $(a+b)^2=a^2+2ab+b^2$.']
        : ['Το $(α-β)^2$ έχει και τον όρο $-2αβ$, και το $β^2$ με συν: $(α-β)^2=α^2-2αβ+β^2$.', '$(a-b)^2$ also has the term $-2ab$, and $b^2$ with a plus: $(a-b)^2=a^2-2ab+b^2$.'];
      add(B('+', sq(n.a.a), sq(n.a.b)), ...say);
      if (n.a.op === '-') { add(B('-', sq(n.a.a), sq(n.a.b)), ...say); add(B('-', B('-', sq(n.a.a), B('*', N(2), B('*', n.a.a, n.a.b))), sq(n.a.b)), ...say); }
      add(B(n.a.op, B('+', sq(n.a.a), sq(n.a.b)), B('*', n.a.a, n.a.b)), 'Ο μεσαίος όρος της ταυτότητας είναι το διπλάσιο γινόμενο $2αβ$, όχι το $αβ$.', 'The middle term of the identity is twice the product, $2ab$, not $ab$.');
    }
    if (n.a.k === 'bin' && (n.a.op === '*' || n.a.op === '/')) {
      const say: [string, string] = ['Η δύναμη ανήκει σε όλους τους παράγοντες της παρένθεσης: $(αβ)^ν=α^ν β^ν$.', 'The power belongs to every factor in the brackets: $(ab)^n=a^n b^n$.'];
      add(B(n.a.op, n.a.a, B('^', n.a.b, n.b)), ...say);
      add(B(n.a.op, B('^', n.a.a, n.b), n.a.b), ...say);
    }
    if (n.a.k === 'neg') add(NEG(B('^', n.a.a, n.b)), 'Το μείον είναι μέσα στην παρένθεση, άρα υψώνεται κι αυτό: $(-α)^2=α^2$.', 'The minus is inside the brackets, so it is raised too: $(-a)^2=a^2$.');
  }
  if (n.k === 'bin' && n.op === '-' && n.b.k === 'bin' && (n.b.op === '+' || n.b.op === '-')) {
    add(B(n.b.op, B('-', n.a, n.b.a), n.b.b), 'Το μείον μπροστά από την παρένθεση αλλάζει το πρόσημο σε **όλους** τους όρους της.', 'A minus before the brackets changes the sign of **every** term inside.');
  }
  // −k(a+b), read as a − k·(b+c).
  if (n.k === 'bin' && n.op === '-' && n.b.k === 'bin' && n.b.op === '*') {
    for (const [k, s] of [[n.b.a, n.b.b], [n.b.b, n.b.a]] as const) if (s.k === 'bin' && (s.op === '+' || s.op === '-')) {
      add(B(s.op, B('-', n.a, B('*', k, s.a)), B('*', k, s.b)), 'Το μείον μπροστά από το γινόμενο αλλάζει το πρόσημο σε **όλους** τους όρους.', 'A minus before the product changes the sign of **every** term.');
    }
  }
  if (n.k === 'neg' && n.a.k === 'bin' && (n.a.op === '+' || n.a.op === '-')) add(B(n.a.op, NEG(n.a.a), n.a.b), 'Το μείον μπροστά από την παρένθεση αλλάζει το πρόσημο σε **όλους** τους όρους της.', 'A minus before the brackets changes the sign of **every** term inside.');
  if (n.k === 'bin' && n.op === '*') {
    for (const [k, s] of [[n.a, n.b], [n.b, n.a]] as const) if (s.k === 'bin' && (s.op === '+' || s.op === '-')) {
      const say: [string, string] = ['Στην επιμεριστική ιδιότητα πολλαπλασιάζεται **κάθε** όρος της παρένθεσης.', 'When expanding, **every** term in the brackets is multiplied.'];
      add(B(s.op, B('*', k, s.a), s.b), ...say);
      add(B(s.op, s.a, B('*', k, s.b)), ...say);
    }
    if (n.a.k === 'bin' && n.b.k === 'bin' && /[+-]/.test(n.a.op) && /[+-]/.test(n.b.op)) add(B(n.a.op === n.b.op ? '+' : '-', B('*', n.a.a, n.b.a), B('*', n.a.b, n.b.b)), 'Στο γινόμενο δύο παρενθέσεων πολλαπλασιάζεται κάθε όρος της πρώτης με **κάθε** όρο της δεύτερης: τέσσερα γινόμενα.', 'In a product of two brackets each term of the first multiplies **each** term of the second: four products.');
  }
  if (n.k === 'bin' && n.op === '/' && n.a.k === 'bin' && (n.a.op === '+' || n.a.op === '-')) {
    const say: [string, string] = ['Ο παρονομαστής διαιρεί **όλους** τους όρους του αριθμητή.', 'The denominator divides **every** term of the numerator.'];
    add(B(n.a.op, n.a.a, B('/', n.a.b, n.b)), ...say);
    add(B(n.a.op, B('/', n.a.a, n.b), n.a.b), ...say);
  }
  if (n.k === 'bin' && n.op === '+' || n.k === 'bin' && n.op === '-') {
    if (n.a.k === 'bin' && n.a.op === '/' && n.b.k === 'bin' && n.b.op === '/') add(B('/', B(n.op, n.a.a, n.b.a), B('+', n.a.b, n.b.b)), 'Τα κλάσματα προστίθενται αφού γίνουν ομώνυμα· οι παρονομαστές δεν προστίθενται.', 'Fractions are added over a common denominator; denominators are not added.');
  }
  if (n.k === 'fn' && n.a.k === 'bin' && (n.a.op === '+' || n.a.op === '-')) {
    if (n.name === 'sqrt') add(B(n.a.op, F('sqrt', n.a.a), F('sqrt', n.a.b)), 'Η ρίζα αθροίσματος **δεν** είναι το άθροισμα των ριζών: $\\sqrt{α+β}\\ne\\sqrt{α}+\\sqrt{β}$.', 'The root of a sum is **not** the sum of the roots: $\\sqrt{a+b}\\ne\\sqrt{a}+\\sqrt{b}$.');
    if (n.name === 'ln' || n.name === 'log') add(B(n.a.op, F(n.name, n.a.a), F(n.name, n.a.b)), 'Ο λογάριθμος αθροίσματος δεν «σπάει»: $\\ln α+\\ln β=\\ln(αβ)$.', 'The logarithm of a sum does not split: $\\ln a+\\ln b=\\ln(ab)$.');
    if (n.name === 'sin' || n.name === 'cos') add(B(n.a.op, F(n.name, n.a.a), F(n.name, n.a.b)), 'Το ημίτονο ή συνημίτονο αθροίσματος δεν «σπάει» σε άθροισμα.', 'The sine or cosine of a sum does not split into a sum.');
  }
  if (n.k === 'bin' && /[+-]/.test(n.op) && n.a.k === 'fn' && n.b.k === 'fn' && n.a.name === n.b.name && /^(?:ln|log)$/.test(n.a.name)) {
    add(F(n.a.name, B(n.op, n.a.a, n.b.a)), n.op === '+' ? 'Είναι $\\ln α+\\ln β=\\ln(αβ)$, όχι $\\ln(α+β)$.' : 'Είναι $\\ln α-\\ln β=\\ln\\frac{α}{β}$, όχι $\\ln(α-β)$.', n.op === '+' ? '$\\ln a+\\ln b=\\ln(ab)$, not $\\ln(a+b)$.' : '$\\ln a-\\ln b=\\ln\\frac{a}{b}$, not $\\ln(a-b)$.');
  }
  if (n.k === 'bin' && n.op === '*' && n.a.k === 'bin' && n.a.op === '^' && n.b.k === 'bin' && n.b.op === '^' && within(() => sameNode((n.a as { a: Node }).a, (n.b as { a: Node }).a))) {
    add(B('^', n.a.a, B('*', n.a.b, n.b.b)), 'Στο γινόμενο δυνάμεων με την ίδια βάση οι εκθέτες **προστίθενται**.', 'In a product of powers of the same base the exponents are **added**.');
  }
  // The same, deeper.
  if (n.k === 'neg' || n.k === 'fn') for (const s of slips(n.a)) out.push({ ...s, n: { ...n, a: s.n } });
  if (n.k === 'bin') {
    for (const s of slips(n.a)) out.push({ ...s, n: { ...n, a: s.n } });
    for (const s of slips(n.b)) out.push({ ...s, n: { ...n, b: s.n } });
  }
  return out;
}
/** The terms of a sum, with their signs. */
function terms(n: Node, sign = 1): Array<{ s: number; n: Node }> {
  if (n.k === 'bin' && (n.op === '+' || n.op === '-')) return [...terms(n.a, sign), ...terms(n.b, n.op === '+' ? sign : -sign)];
  return n.k === 'neg' ? terms(n.a, -sign) : [{ s: sign, n }];
}

/** Derivative by the rules, with the slip number `at` made once. */
function wrongDerivatives(f: Node): Slip[] {
  const out: Slip[] = [];
  let count = 0, target = -1, note: [string, string] = ['', ''];
  const slip = (el: string, en: string): boolean => { const hit = count++ === target; if (hit) note = [el, en]; return hit; };
  const D = (n: Node): Node => {
    if (!variablesIn(n).size) return slip('Η παράγωγος σταθεράς είναι 0.', 'The derivative of a constant is 0.') ? n : N(0);
    switch (n.k) {
      case 'var': return N(1);
      case 'neg': return NEG(D(n.a));
      case 'fn': {
        const u = n.a, sq = (e: Node) => B('^', e, N(2));
        let d: Node;
        switch (n.name) {
          case 'sin': d = slip('$(\\sin x)\'=\\cos x$, χωρίς μείον.', '$(\\sin x)\'=\\cos x$, with no minus.') ? NEG(F('cos', u)) : F('cos', u); break;
          case 'cos': d = slip('$(\\cos x)\'=-\\sin x$: λείπει το μείον.', '$(\\cos x)\'=-\\sin x$: the minus is missing.') ? F('sin', u) : NEG(F('sin', u)); break;
          case 'tan': d = B('/', N(1), sq(F('cos', u))); break;
          case 'cot': d = NEG(B('/', N(1), sq(F('sin', u)))); break;
          case 'ln': d = B('/', N(1), u); break;
          case 'log': d = B('/', N(1), B('*', u, F('ln', N(10)))); break;
          case 'exp': d = F('exp', u); break;
          case 'sqrt': d = slip('$(\\sqrt{x})\'=\\frac{1}{2\\sqrt{x}}$: λείπει το 2 στον παρονομαστή.', '$(\\sqrt{x})\'=\\frac{1}{2\\sqrt{x}}$: the 2 in the denominator is missing.') ? B('/', N(1), F('sqrt', u)) : B('/', N(1), B('*', N(2), F('sqrt', u))); break;
          default: throw new Beyond(n.name);
        }
        return chain(d, u);
      }
      case 'bin': {
        const { a, b } = n;
        if (n.op === '+' || n.op === '-') return B(n.op, D(a), D(b));
        if (n.op === '*') {
          if (!variablesIn(a).size) return B('*', a, D(b));
          if (!variablesIn(b).size) return B('*', D(a), b);
          if (slip('Η παράγωγος γινομένου **δεν** είναι το γινόμενο των παραγώγων: $(f g)\'=f\'g+f g\'$.', 'The derivative of a product is **not** the product of the derivatives: $(fg)\'=f\'g+fg\'$.')) return B('*', D(a), D(b));
          if (slip('Στον κανόνα του γινομένου οι δύο όροι προστίθενται: $(f g)\'=f\'g+f g\'$.', 'In the product rule the two terms are added: $(fg)\'=f\'g+fg\'$.')) return B('-', B('*', D(a), b), B('*', a, D(b)));
          return B('+', B('*', D(a), b), B('*', a, D(b)));
        }
        if (n.op === '/') {
          if (!variablesIn(b).size) return B('/', D(a), b);
          if (slip('Η παράγωγος πηλίκου **δεν** είναι το πηλίκο των παραγώγων: $\\left(\\frac{f}{g}\\right)\'=\\frac{f\'g-fg\'}{g^2}$.', 'The derivative of a quotient is **not** the quotient of the derivatives: $\\left(\\frac{f}{g}\\right)\'=\\frac{f\'g-fg\'}{g^2}$.')) return B('/', D(a), D(b));
          const p = B('*', D(a), b), r = B('*', a, D(b));
          if (slip('Στον κανόνα του πηλίκου η σειρά μετράει: πρώτα $f\'g$ και μετά $-fg\'$.', 'In the quotient rule the order matters: first $f\'g$, then $-fg\'$.')) return B('/', B('-', r, p), B('^', b, N(2)));
          if (slip('Στον αριθμητή του πηλίκου υπάρχει μείον: $f\'g-fg\'$.', 'The numerator of the quotient rule has a minus: $f\'g-fg\'$.')) return B('/', B('+', p, r), B('^', b, N(2)));
          if (slip('Ο παρονομαστής στον κανόνα του πηλίκου υψώνεται στο τετράγωνο.', 'The denominator in the quotient rule is squared.')) return B('/', B('-', p, r), b);
          return B('/', B('-', p, r), B('^', b, N(2)));
        }
        if (!variablesIn(b).size) {
          const less = B('^', a, B('-', b, N(1)));
          if (slip('$(x^ν)\'=νx^{ν-1}$: λείπει ο εκθέτης μπροστά.', '$(x^n)\'=nx^{n-1}$: the exponent in front is missing.')) return chain(less, a);
          if (slip('$(x^ν)\'=νx^{ν-1}$: ο εκθέτης μικραίνει κατά 1.', '$(x^n)\'=nx^{n-1}$: the exponent goes down by 1.')) return chain(B('*', b, n), a);
          return chain(B('*', b, less), a);
        }
        if (!variablesIn(a).size) {
          const e = a.k === 'const' && a.name === 'e';
          if (slip('Η μεταβλητή είναι στον εκθέτη, οπότε ο κανόνας των δυνάμεων δεν ισχύει: $(e^x)\'=e^x$.', 'The variable is in the exponent, so the power rule does not apply: $(e^x)\'=e^x$.')) return B('*', b, B('^', a, B('-', b, N(1))));
          if (e) return chain(n, b);
          return chain(slip('$(α^x)\'=α^x\\ln α$: λείπει το $\\ln α$.', '$(a^x)\'=a^x\\ln a$: the $\\ln a$ is missing.') ? n : B('*', n, F('ln', a)), b);
        }
        throw new Beyond('power');
      }
      default: return N(0);
    }
  };
  const chain = (outer: Node, u: Node): Node => {
    if (isX(u)) return outer;
    return slip('Σύνθετη συνάρτηση: λείπει η παράγωγος του μέσα, $\\left(f(g(x))\\right)\'=f\'(g(x))\\,g\'(x)$.', 'A composite function: the derivative of the inside is missing, $\\left(f(g(x))\\right)\'=f\'(g(x))\\,g\'(x)$.') ? outer : B('*', outer, D(u));
  };
  within(() => D(f));
  const all = count;
  for (let i = 0; i < Math.min(all, 40); i++) { count = 0; target = i; const n = within(() => D(f)); if (n && note[0]) out.push({ n, el: note[0], en: note[1] }); note = ['', '']; }
  // A constant that kept its value is the rarest reading of the same line.
  return out.sort((a, b) => Number(/σταθεράς/.test(a.el)) - Number(/σταθεράς/.test(b.el)));
}

/* ---------- The whole solution ---------- */

/** How deep a solution is inside another: a part that is given back to the reader. */
let deep = 0;
/** «- x² = 4»: a dash that begins a point of a list, and not a minus. A dash with no space after it is a minus. */
const POINT = /^(\s*)(?:[•●▪‣◦*]\s*|[-–—−]\s+)(?=\S)/u, DASH = /^\s*[-–—−]\s+\S/u;
/** A line said in words, or one that starts with f(x), Δ =, x = … as a point of a list. */
const POINT_WORD = /^\s*[-–—−]\s+(?:\p{Script=Greek}{3,}\s|[Αα]ν\s|[Γγ]ια\s|[Ηη]\s|[Τΐτ]ο\s)/u;
/** «x = 0 → u = 1, x = 2 → u = 5»: the ends of an integral with the new letter, and no step. */
const BOUNDS = /^\s*(?:(?:για|Για|όταν|Όταν|αν|Αν|for|when)\s+)?x\s*=\s*[^=,;⇔]+⇔\s*([utωy])\s*=\s*[^=,;⇔]+?(?:\s*[,;]\s*|\s+(?:και|and)\s+)(?:(?:για|όταν|αν|for|when)\s+)?x\s*=\s*[^=,;⇔]+⇔\s*\1\s*=\s*[^=,;⇔]+$/u;
/** «->» is an arrow, and next to e^x «3e-1» is 3e − 1, not 0,3. */
const keyed = (t: string): string => {
  // «x^2 = 4 -> x = 2» and not «x->0»: what stands before it is a relation.
  const s = t.replace(/<-{1,2}>/g, '⇔').split('\n').map((l) => (/lim|(?<!\p{L})[οό]ρι[οα](?!\p{L})/iu.test(l) ? l : l.replace(/[ \t]*-{1,2}>[ \t]*/g, (m, at: number) => (/[=<>≤≥][^,;]*$/.test(l.slice(0, at).replace(/-{1,2}>/g, '')) && !/(?:^|[\s,;(])[xtν]$/u.test(l.slice(0, at)) ? ' → ' : m)))).join('\n');
  return /(?<![\p{L}\d])e\s*(?:\^|[ˣ²³⁻])|(?<!\p{L})ln(?!\p{L})|\d\s*[·*]?\s*e\s*\^/u.test(s) ? s.replace(/(?<![\p{L}\d.,])(\d+)e(?=[-+−]\d)/gu, '$1e ') : s;
};
export function checkSteps(text: string, lang: Lang = 'el'): StepCheck {
  if (deep) return marked(text, lang);
  const typed = text.trim(), plain = meant(typed);
  if (plain !== typed) {
    const own = typed.split('\n'), read = plain.split('\n'), out = checked(plain, lang);
    return { ...out, lines: out.lines.map((l) => (own[l.line - 1] !== read[l.line - 1] && (l.text === read[l.line - 1]?.trim() || out.lines.filter((z) => z.line === l.line).length === 1) ? { ...l, text: own[l.line - 1].trim() } : l)) };
  }
  return checked(text, lang);
}
function checked(text: string, lang: Lang): StepCheck {
  const before = stopped(), first_ = doubted(marked(text, lang), text, (t) => marked(t, lang), lang), told = within(() => again(first_, text, (t) => marked(t, lang), lang)) ?? first_;
  const quiet = within(() => quantities(told, text)) ?? told, sober_ = within(() => calm(quiet, text)) ?? quiet;
  const out = within(() => confirm(sober_, text, { tidy, lang, read: () => null })) ?? sober_;
  return stopped() > before ? hurried(out, lang) : out;
}
function marked(text: string, lang: Lang): StepCheck {
  // «= 0,5 (50%)»: the same number, said twice.
  // log_{1/2} is −log₂.
  // «x = −1, 0, 1» is three values.
  const several = (s: string) => s.replace(/(?<![\p{L}\d^)²³]|[·*+\-−/^]\s*)([xyt]) = (-?\d+(?:\/\d+)?)((?:, -?\d+(?:\/\d+)?)+)(?=\s*$)/gmu, (_m, x: string, a: string, b: string) => [a, ...b.split(', ').slice(1)].map((v) => `${x} = ${v}`).join(' ή '));
  const usual = deep ? text : several(hand(text)).replace(/log\s*_\s*(?:\{\s*1\s*\/\s*(\d+)\s*\}|\(\s*1\s*\/\s*(\d+)\s*\))\s*(?=[(\d])/g, (_m, a?: string, b?: string) => `(-1)*log_${a ?? b}`).replace(/(=[^=()\n]*\d)\s*\(\s*(?:ή\s+|δηλ(?:αδή|\.)\s+)?\d+(?:[.,]\d+)?\s*%\s*\)/gu, '$1');
  if (usual === text) return apart(() => checkTypedOut(text, lang));
  const own = text.trim().split('\n'), read = usual.trim().split('\n'), out = apart(() => checkTypedOut(usual, lang));
  // Shown as it was written, where one line is one step.
  return { ...out, lines: out.lines.map((l) => (own[l.line - 1] !== read[l.line - 1] && out.lines.filter((z) => z.line === l.line).length === 1 ? { ...l, text: own[l.line - 1].trim() } : l)) };
}
function checkTypedOut(text: string, lang: Lang): StepCheck {
  const typed = keyed(text).trim().split('\n');
  const strip_ = (all: boolean) => typed.map((t) => (/^\s*[•●▪‣◦*]/u.test(t) || DASH.test(t) && (all || POINT_WORD.test(t)) ? t.replace(POINT, '$1') : t)).join('\n');
  const dashed = typed.map((t) => DASH.test(t)), rest = typed.flatMap((t, i) => (i && t.trim() ? [dashed[i]] : []));
  if (!dashed.some(Boolean) || deep) return checkRead(strip_(false), lang);
  const list = rest.length > 1 && rest.every(Boolean), first = checkRead(strip_(list), lang);
  if (first.first === null || !dashed.slice(0, first.first).some(Boolean)) return first;
  // It may be a minus after all, or a list with a line of its own in between: wrong only if it is wrong both ways.
  const other = checkRead(strip_(!list), lang);
  return other.first === null || other.first > first.first ? other : first;
}
function checkRead(text: string, lang: Lang): StepCheck {
  // f΄(x) with the Greek accent key in place of the prime.
  text = text.replace(/(?<=(?<!\p{L})[fghφFG][ \t]?['’′΄´ʹ]?)[΄´ʹ](?=\s*[΄´ʹ'’′(>=<≥≤])/gu, "'");
  // [eˣ]₀¹ in small digits.
  text = text.replace(/\[[^[\]\n]*\](?=\s*₋?[₀-₉]+\s*⁻?[⁰¹²³⁴-⁹])/g, (m) => m.replace(/ˣ/g, '^x'));
  text = text.replace(/\]\s*(₋?[₀-₉]+)\s*(⁻?[⁰¹²³⁴-⁹]+)/g, (_m, p: string, q: string) => `]_{${p.normalize('NFKC').replace('−', '-')}}^{${q.normalize('NFKC').replace('−', '-')}}`);
  const { text: usual, back, name } = typed(text.trim());
  const read = explained(factorAlone(checkTyped(usual, lang), usual.split('\n'), lang), lang, (s) => { const x = said(tidy(s)); return x.k === 'claims' && x.any.length ? x.any : null; });
  const plain_ = deep ? read : within(() => conditions(read, usual, lang, (n) => within(() => fresh(() => plainText(diff(fromNode(n))))))) ?? read;
  const asked = deep ? plain_ : within(() => parameters(plain_, usual, lang, read)) ?? plain_;
  const alone = deep ? asked : within(() => derived(asked, usual, lang, wrongDerivatives)) ?? asked;
  const linked = deep ? alone : within(() => rates(alone, usual, lang)) ?? alone;
  const tools = { tidy, lang, read: (s: string) => { const x = said(tidy(s)); return x.k === 'claims' ? x : null; } };
  const judged = deep ? linked : within(() => fair(linked, usual, tools)) ?? linked;
  const own = usual === text.trim() ? judged : { ...judged, lines: judged.lines.map((l) => ({ ...l, text: back(l.line, l.text), ...(name ? Object.fromEntries((['say', 'slip', 'right'] as const).filter((k) => l[k]).map((k) => [k, called(l[k]!, name)])) : {}) })) };
  // From here on in the letters of the solution: x(t) is a position, and t is time.
  const moved = deep ? own : within(() => moments(angles(own, lang), text.trim(), lang)) ?? own;
  if (deep) return moved;
  const last = within(() => convert(moved, text.trim(), lang)) ?? moved;
  const just = within(() => fair(last, text.trim(), tools)) ?? last;
  const slips = within(() => plainSlips(just, text.trim(), tools)) ?? just, plain = within(() => exercise(slips, text.trim())) ?? slips;
  const quoted = within(() => quotedRules(plain, text.trim(), tools)) ?? plain;
  const told = within(() => settled(quoted, text.trim(), tools)) ?? quoted;
  return within(() => answers(told, text.trim(), tools)) ?? told;
}
/** What is said about the unknown, by the name it has in the solution. */
const called = (s: string, name: string) => s.replace(/\$[^$]*\$/g, (m) => m.replace(/(?<![A-Za-z\\])x(?![A-Za-z])/g, { ω: '\\omega ', θ: '\\theta ', φ: '\\varphi ' }[name] ?? name));
/** «Άλλος παράγοντας: x² + x + 1»: a part of the line above, not the line above again. */
const FACTOR = /^\s*(?:\p{L}+\s+){0,3}(?:παράγοντ\p{L}*|πηλίκο|factors?|quotient)(?:\s+είναι(?:\s+[οτ][οα]?)?|\s+is)?\s*[:=]?\s*(?=[^=]*$)/iu;
function factorAlone(c: StepCheck, typed: string[], lang: Lang): StepCheck {
  if (!c.lines.some((l) => l.status === 'wrong' && !l.slip && /δεν είναι ίση με την προηγούμενη|is not equal to the one before/.test(l.say ?? '') && FACTOR.test(typed[l.line - 1] ?? ''))) return c;
  const lines = c.lines.map((l): StepLine => (l.status === 'wrong' && FACTOR.test(typed[l.line - 1] ?? '') || l.status === 'follows' ? { line: l.line, text: l.text, status: 'unsure', say: lang === 'el' ? 'Δεν μπορώ να ελέγξω αυτή τη γραμμή με βεβαιότητα.' : 'I cannot check this line with certainty.' } : l));
  const first = lines.find((l) => l.status === 'wrong')?.line ?? null;
  return { ...c, lines, first, end: first === null ? 'unknown' : c.end };
}
function checkTyped(text: string, lang: Lang): StepCheck {
  const typed = text.trim().split('\n').slice(0, MAX_LINES), until = Date.now() + 4000;
  const rows = typed.flatMap((t, i) => (REACTION.test(t.trim()) ? [t] : /lim/.test(t) ? [tidy(t.replace(/(?<!\.)\.\s*$/, '')).replace(/⇔/g, '→')] : BOUNDS.test(tidy(t)) ? [tidy(t).replace(/⇔/g, '→')] : tidy(t).split(/⇔|(?<=^[^:=]*x[^:=]*=\s*0)\s*:\s*(?=(?:Δ|D)\s*=)|(?<=⇔[^,⇔]*),\s+(?=[^,⇔∈]*x[^,⇔∈]*=[^,⇔∈]*⇔)/u).flatMap((p) => (/^\s*(?:Δ|D|\\Delta)\s*=/.test(p) ? p.split(/,\s*(?=(?:οι\s+)?(?:ρίζες|ριζες|roots)(?!\p{L}))/iu) : [p])).flatMap((p) => p.split(/,\s*(?=[A-EG-OR-ZΑ-Ω]\s*['’′]+\s*\(\s*x\s*\)\s*=)/u)).flatMap((p) => (/^[^,=]*(?<!\p{L})x[^,=]*=[^,=]*,\s*(?:με\s+)?(?:Δ|D)\s*=\s*\(?-?\d[^,;]*$/u.test(p) && !/ημ|συν|εφ|sin|cos|ln|log/.test(p) ? p.split(/,\s*(?=(?:με\s+)?(?:Δ|D)\s*=)/u) : [p]))).map((p) => p.trim()).filter(Boolean).map((p) => ({ line: i + 1, text: p })));
  // α1 + 3ω = 11 and α1 + 8ω = 31: a system.
  const terms_ = (t: string) => { const x = said(t); return x.k === 'claims' && x.any.length === 1 && x.any[0].sides.length === 2 && /^[αa]1 [ωλ]$|^[ωλ] [αa]1$/.test([...new Set(x.any[0].sides.flatMap((s) => within(() => [...variablesIn(parseMath(s))]) ?? ['?']))].sort().join(' ')); };
  const ledger = rows.filter((r) => terms_(r.text)).length < 2 && (typed.some((t) => REACTION.test(t.trim())) || isLedger(rows, { prose, strip }));
  // «α = 2, β = −7, γ = 3» under an equation in x is still an equation in x.
  const maths = (t: string) => { const x = said(t); return x.k === 'claims' && x.any.some((c) => { const v = c.sides.flatMap((s) => within(() => [...variablesIn(parseMath(s))]) ?? ['?']); return v.length > 0 && v.every((q) => /^[xy]$/.test(q)) && c.sides.some((s) => !/^\s*x\s*$|^[\d\s.,/-]+$/.test(s)); }); };
  // A line or a circle, two equations with the same two letters, or a quantity that is an expression in x.
  const both = (c: Claim) => [...new Set(c.sides.flatMap((s) => within(() => [...variablesIn(parseMath(s))]) ?? ['?']))].sort().join(' ');
  const school = (t: string) => { if (/\\begin\s*\{(?:cases|array|aligned)/.test(t)) return true; const x = said(t); if (x.k !== 'claims') return false; const v = x.any.map(both); return (v.length === 1 && (v[0] === 'x y' || v[0] === 'x y z' || /^(?:\p{Lu} x|x \p{Lu})$/u.test(v[0]) && /^\p{Lu}$/u.test(x.any[0].sides[0]) && /x.*x/.test(x.any[0].sides[1]))) || (v.length === 2 && v[0] === v[1] && v[0].split(' ').length === 2 && !v[0].includes('?')); };
  const inX = rows.slice(0, 2).some((r) => maths(even(r.text)));
  // f1% = 20: a share of the whole, and no equation.
  const plain_ = () => rows.map((r) => (/^\s*(?:f|φ|ν|N|F)_?\{?\d\}?\s*\\?%/u.test(r.text) ? { ...r, text: 'σημείωση', shown: r.text } : { ...r }));
  const said_ = (s: string) => { const x = said(s); return x.k === 'claims' ? { any: x.any, dropped: x.dropped } : x.k === 'none' ? 'none' as const : null; };
  const all = headed(rows.flatMap((r) => clean(r, prose)));
  const tools: Tools = {
    lang, until, strip, prose, said: said_, again: (t) => checkSteps(t, lang),
    derive: (n) => within(() => fresh(() => plainText(diff(fromNode(n))))),
    slip: (f, given) => within(() => fresh(() => { const mine = fromNode(parseMath(given)); for (const s of wrongDerivatives(parseMath(f)).slice(0, 80)) if (within(() => isZero(sub(fromNode(s.n), mine)))) return lang === 'el' ? s.el : s.en; return null; }, 2500)),
  };
  const known = rows.length > 1 && deep === 0 ? within(() => checkKnown(all, tools)) : null;
  if (known) return alone(under(divided(known, lang), all, lang), lang);
  if (ledger && (typed.some((t) => REACTION.test(t.trim())) || !inX && !rows.some((r) => school(even(r.text))))) return alone(under(divided(sober(checkRows(plain_(), lang), lang, true), lang), all, lang), lang);
  const one = sober(checkRows(all.map((r) => ({ line: r.line, text: r.note ? 'σημείωση' : r.read ?? r.text, shown: r.text })), lang, !ledger), lang);
  if (rows.length < 2 || deep > 2 || over(until)) return one;
  deep++;
  const whole = ((read: () => StepCheck | null) => { try { return read(); } catch { return null; } finally { deep--; } })(() => checkWhole(all, tools));
  const best = better(one, whole && sober(whole, lang));
  if (!ledger) return alone(under(divided(best, lang), all, lang), lang);
  const other = divided(sober(checkRows(plain_(), lang), lang, true), lang);
  return alone(under(divided(inX ? better(best, other) : better(other, best), lang), all, lang), lang);
}
/** «Πρέπει x > 0 και x − 3 > 0, άρα x > 3» at the top, with no exercise above it: conditions, and not what is to be solved. */
const SOLVED = /^\s*(?:(?:άρα|δηλαδή|οπότε|so|hence)\s+)?(?:(?:-?[\d.,/]+\s*(?:<=?|≤)\s*)?x\s*(?:[<>≤≥]|<=|>=|≠)\s*-?\s*[\d.,/√()]*[\d)](?:\s*,?\s*(?:και|and|&|άρα|δηλαδή|οπότε|so|hence)\s*|\s*,\s*)?)+\s*$/iu;
const HEAD = /^\s*(?:πρ[έε]πει|περιορισμ[οό][ίύςι]?\p{L}*|we need|must)(?!\p{L})/iu;
/**
 * A solution that begins with its conditions, without the exercise: the value it rejects may be one that the condition
 * rules out. The condition itself is then all there is to judge by.
 */
function under(c: StepCheck, rows: Row[], lang: Lang): StepCheck {
  if (c.first === null || !rows.length || !(HEAD.test(rows[0].text) || SOLVED.test(rows[0].text) || SETS_IN.test(rows[0].text))) return c;
  const top = rows.filter((r, i) => rows.slice(0, i + 1).every((q) => q.note || HEAD.test(q.text) || SOLVED.test(q.text) || q.line === rows[0].line)).map((r) => r.text).join(' ; ');
  const conditions = [...top.replace(HEAD, '').matchAll(/([^\s;:,<>≤≥=][^;:,<>≤≥=]*?)\s*(<=|>=|[<>≤≥])\s*(-?\s*[\d.,/√()]*\d\)?)/gu)].map((m) => `${m[1].replace(/^.*\p{L}{2,}\s+/u, '')} ${m[2]} ${m[3]}`);
  let taken = false, before: StepLine | null = null;
  const seen = (t: string) => said(rows.find((r) => r.text === t)?.read ?? t);
  const lines = c.lines.map((l) => {
    const last = before;
    const q = seen(l.text);
    if (q.k === 'claims' && l.status !== 'note') before = l;
    // «Με τον περιορισμό: 2 < x ≤ 4»: the line before, with the condition.
    if (l.status === 'wrong' && last && q.k === 'claims' && /^(?:Αυτή η γραμμή δεν προκύπτει|This line does not follow)/.test(l.say ?? '')) {
      const was = seen(last.text), all = conditions.map((t) => seen(t)).flatMap((z) => (z.k === 'claims' ? [within(() => whereOf(z.any, 'x'))] : [])).filter((z): z is NonNullable<typeof z> => Boolean(z));
      const [a, b] = was.k === 'claims' ? [within(() => whereOf(was.any, 'x')), within(() => whereOf(q.any, 'x'))] : [null, null];
      if (a && b && all.length) { const d = differ({ at: (z) => a.at(z) && all.every((h) => h.at(z)), edges: [...a.edges, ...all.flatMap((h) => h.edges)], wavy: a.wavy }, b); if (d.lost === null && d.extra === null) { taken = true; return { line: l.line, text: l.text, status: 'ok' as const }; } }
    }
    if (l.status !== 'wrong' || !/^(?:Χάθηκε λύση|Απορρίφθηκε|A solution was lost|A value was rejected)/.test(l.say ?? '') || !last || q.k !== 'claims') return l;
    const was = seen(last.text), letter = /[xytω]/.exec(last.text)?.[0] ?? 'x';
    if (was.k !== 'claims') return l;
    const [a, b, no] = [was.any, q.any, q.dropped].map((z) => (z.length ? within(() => whereOf(z, letter)) : null));
    const holds = conditions.map((t) => said(t)).flatMap((z) => (z.k === 'claims' ? [within(() => whereOf(z.any, letter))] : [])).filter((z): z is NonNullable<typeof z> => Boolean(z));
    if (!a || a.edges.length > 12) return l;
    const gone = a.edges.filter((e) => a.at(e) && (b ? !b.at(e) : no ? no.at(e) : false));
    if (/^Χάθηκε|^A sol/.test(l.say ?? '') && gone.length && c.lines.slice(0, c.lines.indexOf(l)).some((z) => z.status !== 'wrong' && /απορρ[ίι]πτ|reject/iu.test(z.text) && gone.every((e) => z.text.replace(/\s/g, '').includes(`${e}`)))) { taken = true; return { line: l.line, text: l.text, status: 'ok' as const }; }
    if (!gone.length || !holds.length || !gone.every((e) => holds.some((h) => !h.at(e)))) return l;
    taken = true;
    return { line: l.line, text: l.text, status: 'ok' as const };
  });
  if (!taken) return c;
  const first = lines.find((l) => l.status === 'wrong')?.line ?? null;
  return { ...c, first, end: first !== null ? 'wrong' : lines.some((l) => l.status === 'unsure') ? 'unknown' : 'done', lines: first === null ? lines.map((l) => (l.status === 'follows' ? { ...l, status: 'ok' as const } : l)) : lines };
}
const SETS_IN = /^\s*(?:θ[έε]τω|[έε]στω|let|put|set)(?!\p{L})/iu;
function headed(rows: Row[]): Row[] {
  let i = 0;
  // ημ²x = 1 − συν²x at the top is a formula that always holds.
  const same = (r: Row) => { const q = said(r.read ?? r.text); return q.k === 'claims' && q.any.length === 1 && q.any[0].rels.every((z) => z === '=') && q.any[0].sides.length === 2 && q.any[0].sides.every((z) => /x/.test(z) && !/∫|int|lim|['’′]|\p{L}\s*\(\s*x\s*\)/u.test(z)) && within(() => always(q.any[0], 'x')) === true; };
  if (rows.length > 2 && !rows[0].note && same(rows[0]) && rows.slice(1).some((r) => !r.note && /x.*=|=.*x/.test(r.read ?? r.text) && !same(r))) rows = rows.map((r, k) => (k ? r : { ...r, note: true }));
  while (i < rows.length && (rows[i].note || (!/[=<>≤≥≠∫]|lim/.test(rows[i].text) && prose(rows[i].text)) || HEAD.test(rows[i].text) || SOLVED.test(rows[i].read ?? rows[i].text) || (i > 0 && rows[i].line === rows[0].line && HEAD.test(rows[0].text)))) i++;
  const next = rows[i];
  if (!i || !next || rows.slice(0, i).every((r) => r.note || !/[=<>≤≥≠]/.test(r.text)) || !/x/.test(strip(next.read ?? next.text))) return rows;
  return rows.map((r, k) => (k < i ? { ...r, note: true } : r));
}
/** 2ημx·συνx = ημx is not 2συνx = 1: a factor with x can be 0. Read as a formula, that is easy to miss. */
function divided(c: StepCheck, lang: Lang): StepCheck {
  if (c.what !== 'formula' || deep > 0 || !c.lines.some((l) => /x/.test(l.text))) return c;
  const where = (t: string) => { const q = said(t); return q.k === 'claims' && q.any.every((z) => z.rels.every((r) => r === '=')) && q.any.some((z) => z.sides.some((s) => /x/.test(s))) ? within(() => whereOf(q.any, 'x')) : null; };
  let last: ReturnType<typeof where> = null;
  const lines = c.lines.map((l) => {
    const now = where(l.text), was = last;
    last = now;
    // «x = 5 δεκτή»: an answer is chosen, nothing is divided.
    if (l.status !== 'ok' || /^\s*x\s*=/.test(strip(l.text)) || !now || !was || differ(was, now).lost === null || differ(was, now).extra !== null) return l;
    return { ...l, status: 'care' as const, say: lang === 'el' ? 'Εδώ χάνονται λύσεις της προηγούμενης γραμμής. Αν διαιρέσατε με κάτι που έχει x, μπορεί να είναι και 0: βγάλτε κοινό παράγοντα, ή γράψτε γιατί δεν είναι 0.' : 'Solutions of the line before are lost here. If you divided by something with x in it, it can be 0: factor it out, or say why it is not 0.' };
  });
  return { ...c, lines };
}
/** The reading that judges more of the lines. Where one says wrong and the other can show that the line is right, that is no proof. */
function better(a: StepCheck, b: StepCheck | null): StepCheck {
  if (!b) return a;
  const worst = (c: StepCheck) => { const m = new Map<number, number>(); for (const l of c.lines) m.set(l.line, Math.max(m.get(l.line) ?? 0, l.status === 'wrong' ? 3 : l.status === 'unsure' ? 2 : /ok|follows/.test(l.status) ? 1 : 0)); return m; };
  // One line may hold two steps: «συνx = συν(π/3) ⇔ x = …». Right about the first says nothing about the second.
  const lone = (c: StepCheck, o: StepCheck) => c.lines.every((l) => l.status !== 'wrong' || !o.lines.some((z) => z.line === l.line && z.text === l.text && z.status === 'note'));
  const [p, q] = [worst(a), worst(b)];
  const score = (mine: Map<number, number>, other: Map<number, number>, by: boolean) => [...mine].reduce((n, [line, v]) => n + (v === 1 ? 1 : v === 2 ? -1 : v === 3 ? (other.get(line) === 1 && by ? -1 : 1) : 0), 0);
  const [best, rest] = score(q, p, lone(b, a)) > score(p, q, lone(a, b)) ? [b, a] : [a, b];
  // 7 + 42 = 51 is wrong whoever reads it.
  if (best.first !== null) return best;
  const sum = rest.lines.find((l) => l.status === 'wrong' && /^(?:Οι πράξεις μέσα|The sums inside)/.test(l.say ?? '') && best.lines.some((z) => z.line === l.line && z.text === l.text && z.status === 'note'));
  return sum && sum.line === rest.first ? { ...best, first: sum.line, end: 'wrong', lines: best.lines.map((z) => (z.line === sum.line && z.text === sum.text ? sum : z)) } : best;
}

function checkRows(rows: Array<{ line: number; text: string; shown?: string }>, lang: Lang, ledger = true): StepCheck {
  const L = (el: string, en: string) => (lang === 'el' ? el : en);
  const lines: StepLine[] = [];
  const out: StepCheck = { lines, first: null, end: 'unknown', what: null };
  // Words before the exercise.
  const skipped: StepLine[] = [];
  const isStart = (t: string) => { if (REACTION.test(t)) return false; const q = said(t); return (q.k !== 'note' && !(q.k === 'expr' && /^[\d\s.,]*$/.test(q.sides.join(''))) && q.k !== 'all') || /∫|\\int/.test(t); };
  while (rows.length > 1 && !isStart(rows[0].text) && rows.some((r) => isStart(r.text))) { const { line, text, shown } = rows.shift()!; skipped.push({ line, text: shown ?? text, status: 'note' }); }
  lines.push(...skipped);
  if (!rows.length) return out;
  if (ledger && isLedger([...skipped, ...rows], { prose, strip })) return checkLedger([...skipped, ...rows], {
    lang, strip, prose, again: (t) => checkSteps(t, lang),
    named: (a, b) => within(() => fresh(() => { const mine = fromNode(parseMath(b)); for (const s of slips(parseMath(a)).slice(0, 80)) if (within(() => isZero(sub(fromNode(s.n), mine)))) return L(s.el, s.en); return null; }, 1200)),
  });
  const until = Date.now() + 5000;
  const w = () => new Work(lang);
  /** Numbers have gone in, so units may follow them; some of them are not the basic ones (mA, g, km). */
  let numeric = false, scaled = false;
  const put = (r: { line: number; text: string; shown?: string }, status: StepStatus, more: Partial<StepLine> = {}) => {
    if (status === 'wrong' && numeric && scaled) { status = 'unsure'; more = { say: L('Οι μονάδες δεν είναι όλες οι βασικές του SI, και γι’ αυτό δεν μπορώ να ελέγξω τον αριθμό.', 'Not all the units are the basic SI ones, so I cannot check the number.') }; }
    lines.push({ line: r.line, text: r.shown ?? r.text, status, ...more });
    if (status === 'wrong' && out.first === null) out.first = r.line;
  };
  const wrongBefore = () => out.first !== null;
  /** After a mistake, a right step is still a right step. */
  const fine = (): StepStatus => (wrongBefore() ? 'follows' : 'ok');
  const cant = L('Δεν μπορώ να ελέγξω αυτή τη γραμμή με βεβαιότητα.', 'I cannot check this line with certainty.');

  const letters = (s: string): string[] => within(() => [...variablesIn(parseMath(s))]) ?? [];
  const names = (x: Said): string[] => [...new Set((x.k === 'claims' ? [...x.any, ...x.dropped].flatMap((c) => c.sides) : x.k === 'expr' ? x.sides : []).flatMap((s) => s.split(/\s+(?:και|and|&)\s+/iu)).flatMap(letters))];
  const setTex = (s: Part[]) => (!s.length ? L('καμία λύση', 'no solution') : isPoints(s) ? s.map((p) => `$x=${p.a.pt?.tex ?? p.a.v}$`).join(L(' ή ', ' or ')) : `$x\\in ${s.map((p) => (p.a.v === p.b.v ? `\\{${p.a.pt?.tex}\\}` : `${p.a.in ? '[' : '('}${p.a.pt?.tex ?? '-\\infty'},\\ ${p.b.pt?.tex ?? '+\\infty'}${p.b.in ? ']' : ')'}`)).join('\\cup')}$`);

  /* ----- An equation or inequality in one unknown ----- */
  /** `parts`: the cases a line was split into, when they were taken one at a time. */
  interface Going { origin: Part[]; prev: Line; came: { line: number; extra: Part[]; at: number } | null; letter: string; parts?: Part[][]; /** 1 < |x − 2| ≤ 4: each of its two conditions alone. */ halves?: Part[][] }
  let going: Going | null = null;

  let first_: Claim[] | null = null;
  const start = (l: Line, letter: string) => { going = { origin: l.sols, prev: l, came: null, letter }; };
  const readLine = (x: Said, letter: string, sub_?: (s: string) => Node | null): Line | null => within(() => fresh(() => {
    if (x.k === 'none') return { sols: [], eqs: [], shown: true, slack: 0 };
    if (x.k === 'all') return { sols: LINE, eqs: [], shown: true, slack: 0 };
    if (x.k === 'set') return { sols: readSet(x.parts), eqs: [], shown: true, slack: 0 };
    if (x.k !== 'claims') return null;
    return readClaims(x.any, letter, w(), sub_);
  }));

  /** What slip turns the line before into this one? */
  const explain = (prev: Line, cur: Line): { slip?: string; right?: string } => within(() => fresh(() => {
    if (prev.eqs.length !== 1 || !cur.eqs.length) return {};
    const p = prev.eqs[0], one = cur.eqs.length === 1 ? cur.eqs[0] : null;
    const H = (e: Eq) => sub(fromNode(e.l), fromNode(e.r));
    const mine = one ? within(() => H(one)) : null;
    const hits = (e: Eq): boolean => Boolean(within(() => {
      if (one && mine) {
        const h = H(e);
        if (isZero(h) || isZero(mine)) return false;
        const k = div(h, mine);
        if (hasX(k)) return cur.shown && equalSets(solve(e.l, e.rel, e.r, w()), cur.sols, cur.slack);
        const rel = valueOf(k, 0) > 0 ? one.rel : FLIP[one.rel];
        return rel === e.rel;
      }
      return equalSets(solve(e.l, e.rel, e.r, w()), cur.sols, cur.slack);
    }));
    const h = H(p);
    // Direction of an inequality.
    if (p.rel !== '=' && one && mine && one.rel !== '=') {
      const k = isZero(mine) ? null : div(h, mine);
      if (k && !hasX(k)) {
        const rel = valueOf(k, 0) > 0 ? one.rel : FLIP[one.rel];
        if (rel === FLIP[p.rel]) return { slip: valueOf(k, 0) < 0 ? L('Όταν πολλαπλασιάζουμε ή διαιρούμε με **αρνητικό** αριθμό, η φορά της ανίσωσης αλλάζει.', 'When we multiply or divide by a **negative** number, the inequality turns round.') : L('Η φορά της ανίσωσης άλλαξε χωρίς λόγο: αλλάζει μόνο με αρνητικό αριθμό.', 'The inequality was turned round for no reason: that happens only with a negative number.') };
        if (rel[0] === p.rel[0]) return { slip: L('Χάθηκε (ή προστέθηκε) η ισότητα: το $\\le$ και το $<$ δεν είναι το ίδιο.', 'The equality was lost (or added): $\\le$ and $<$ are not the same.') };
      }
    }
    const tries: Slip[] = [];
    for (const s of slips(p.l)) tries.push({ ...s, n: B('-', s.n, p.r) });
    for (const s of slips(p.r)) tries.push({ ...s, n: B('-', p.l, s.n) });
    const inside = (): { slip: string } | null => { for (const s of tries.slice(0, 60)) if (hits({ l: s.n, rel: p.rel, r: N(0) })) return { slip: L(s.el, s.en) }; return null; };
    // One side left alone: the slip is inside the other. Otherwise a term was carried across with its old sign.
    if (one && (sameNode(one.l, p.l) || sameNode(one.r, p.r))) { const s = inside(); if (s) return s; }
    const cross = L('Όταν ένας όρος αλλάζει μέλος, αλλάζει και πρόσημο.', 'When a term changes side, its sign changes too.');
    for (const [from, to, left] of [[p.l, p.r, true], [p.r, p.l, false]] as const) {
      const ts = terms(from);
      if (ts.length > 1) for (const t of ts) {
        const gone = B(t.s > 0 ? '-' : '+', from, t.n), grown = B(t.s > 0 ? '+' : '-', to, t.n);
        if (!isZero(fromNode(t.n)) && hits(left ? { l: gone, rel: p.rel, r: grown } : { l: grown, rel: p.rel, r: gone })) return { slip: cross };
      }
    }
    const s1 = inside();
    if (s1) return s1;
    // αx = β.
    const cs = pAtoms(h.den).length ? null : within(() => byAtom(h.num, 'x'));
    if (cs && Math.max(...cs.keys()) === 1 && p.rel === '=' && isPoints(cur.sols) && cur.sols.length === 1) {
      const a = poly(cs.get(1)!), c = poly(cs.get(0) ?? new Map()), v = cur.sols[0].a.v, A = valueOf(a, 0), Cc = isZero(c) ? 0 : valueOf(c, 0);
      if (close(v, Cc / A) && Cc) return { slip: L('Το πρόσημο: από το $αx=β$ παίρνουμε $x=\\frac{β}{α}$, μαζί με τα πρόσημα των δύο.', 'The sign: from $ax=b$ we get $x=\\frac{b}{a}$, with the signs of both.') };
      if (Cc && close(v, -A / Cc)) return { slip: L('Η διαίρεση έγινε ανάποδα: από το $αx=β$ παίρνουμε $x=\\frac{β}{α}$.', 'The division is upside down: from $ax=b$ we get $x=\\frac{b}{a}$.') };
      if (close(v, -Cc - A)) return { slip: L('Στο $αx=β$ ο συντελεστής πολλαπλασιάζει το $x$: διαιρούμε με αυτόν, δεν τον αφαιρούμε.', 'In $ax=b$ the coefficient multiplies $x$: we divide by it, we do not subtract it.') };
    }
    // One coefficient is off.
    if (one && mine && cs && !pAtoms(mine.den).length) {
      const ms = within(() => byAtom(mine.num, 'x'));
      if (ms) {
        const deg = [...new Set([...cs.keys(), ...ms.keys()])];
        const at = (m: Map<number, ReturnType<typeof poly>['num']>, k: number) => (m.has(k) ? poly(m.get(k)!) : ZERO);
        const top = Math.max(...deg);
        for (const k of [num(1), num(-1), ...(isZero(at(ms, top)) ? [] : [div(at(cs, top), at(ms, top))])]) {
          const off = deg.filter((d) => !isZero(sub(at(cs, d), mul(k, at(ms, d)))));
          if (off.length === 1 && deg.length > 1) {
            const name = off[0] === 0 ? L('ο σταθερός όρος', 'the constant term') : L(`ο συντελεστής του $x${off[0] > 1 ? `^{${off[0]}}` : ''}$`, `the coefficient of $x${off[0] > 1 ? `^{${off[0]}}` : ''}$`);
            return { slip: L(`Όλα τα άλλα συμφωνούν· μόνο ${name} βγήκε διαφορετικός. Ξανακάντε αυτή την πράξη.`, `Everything else agrees; only ${name} came out different. Do that sum again.`) };
          }
        }
      }
    }
    return {};
  }, 2500)) ?? {};

  /** A line without the unknown: plain sums, or the coefficients α, β, γ. Null when it says neither. */
  const aside = (x: { any: Claim[]; dropped: Claim[] }): { status: StepStatus; say?: string } | null => within(() => fresh(() => {
    const g = going!, cs = x.any;
    if (cs.some((c) => c.rels.some((q) => q !== '='))) return { status: 'note' };
    // x + 1 = x + 3 leaves 1 = 3, and 2x + 4 = 2(x + 2) leaves 4 = 4: that is how these equations end.
    if (!names(x as Said).length && cs.length === 1 && cs[0].sides.length === 2 && g.prev.eqs.length) {
      const [p, q] = cs[0].sides.map((s) => numberOf(parseMath(s), 0)), same = Math.abs(p - q) <= 1e-9;
      if (same ? equalSets(g.prev.sols, LINE) : !g.prev.sols.length) return { status: fine() };
    }
    if (!names(x as Said).length) return cs.every((c) => c.sides.every((s, i) => !i || Math.abs(numberOf(parseMath(s), 0) - numberOf(parseMath(c.sides[i - 1]), 0)) <= Math.max(1e-9, places(s)))) ? { status: 'note' } : { status: 'wrong', say: L('Οι πράξεις μέσα στη γραμμή δεν συμφωνούν μεταξύ τους.', 'The sums inside this line do not agree with each other.') };
    const by = new Map(cs.map((c) => [c.sides[0].trim(), c.sides[c.sides.length - 1]]));
    const mine = [['α', 'a'], ['β', 'b'], ['γ', 'c']].map(([p, q]) => by.get(p) ?? by.get(q));
    if (cs.length !== 3 || mine.some((s) => !s || !within(() => plainNumber(parseMath(s)))) || g.prev.eqs.length !== 1) return { status: 'note' };
    const h = sub(fromNode(g.prev.eqs[0].l), fromNode(g.prev.eqs[0].r));
    if (pAtoms(h.den).length) return { status: 'note' };
    const m = byAtom(h.num, 'x');
    if (Math.max(...m.keys()) !== 2) return { status: 'note' };
    const want = [2, 1, 0].map((k) => (m.has(k) ? valueOf(poly(m.get(k)!), 0) : 0)), got = mine.map((s) => numberOf(parseMath(s!), 0));
    const k = got[0] / want[0];
    return Math.abs(k) > 1e-12 && want.every((v, i) => close(v * k, got[i])) ? { status: fine() } : { status: 'wrong', say: L('Αυτοί δεν είναι οι συντελεστές της εξίσωσης: δείτε και τα πρόσημα.', 'These are not the coefficients of the equation: look at the signs too.') };
  }));

  const step = (r: { line: number; text: string }, x: Said, rest: Array<{ line: number; text: string }>): void => {
    const g = going!;
    if (x.k === 'disc') return disc(r, x.sides);
    if (x.k === 'expr' && x.lead) x = { k: 'note' };
    if (x.k === 'expr' && /[,;±]/.test(x.sides.join(''))) x = { k: 'note' };
    if (x.k === 'claims' && !names(x).includes(g.letter)) { const v = aside(x); if (v) return put(r, v.status, v.say ? { say: v.say } : {}); }
    if (x.k === 'note' || x.k === 'expr') return put(r, x.k === 'note' ? 'note' : 'unsure', x.k === 'note' ? {} : { say: L('Εδώ περίμενα εξίσωση ή ανίσωση.', 'I expected an equation or an inequality here.') });
    if (x.k === 'claims' && !x.any.length) {
      // Only «x = 1 απορρίπτεται».
      const gone = within(() => fresh(() => readClaims((x as { dropped: Claim[] }).dropped, g.letter, w())));
      if (!gone) return put(r, 'unsure', { say: cant });
      const good = meet(g.origin, gone.sols).length === 0;
      const left = minus(g.prev.sols, gone.sols);
      if (!good) { put(r, 'wrong', { say: L('Απορρίφθηκε μια τιμή που είναι λύση της αρχικής.', 'A value was rejected that does solve the original.') }); g.origin = left; } else put(r, fine());
      g.prev = { sols: left, eqs: [], shown: g.prev.shown, slack: 0 };
      if (g.came && !minus(left, g.origin).length) g.came = null;
      return;
    }
    const cur = readLine(x, g.letter);
    if (!cur) return put(r, 'unsure', { say: cant });
    if (cur.broken) {
      put(r, 'wrong', { say: L(`Οι πράξεις μέσα στη γραμμή δεν συμφωνούν: το $${show(cur.broken[0])}$ δεν είναι ίσο με $${show(cur.broken[1])}$.`, `The sums inside this line do not agree: $${show(cur.broken[0])}$ is not equal to $${show(cur.broken[1])}$.`) });
      Object.assign(g, { origin: cur.sols, prev: cur, came: null });
      return;
    }
    const A = g.prev.sols, O = g.origin, C = cur.sols, sl = cur.slack;
    const accept = (more: Partial<StepLine> = {}) => {
      put(r, fine(), more);
      g.prev = { ...cur, sols: sl ? A : C, slack: 0 };
      if (g.came && !minus(C, O).length) g.came = null;
    };
    g.halves ??= (() => {
      const one = (first_ as Claim[] | null) ?? [], c = one.length === 1 && one[0].rels.length === 2 && !one[0].rels.includes('=') && !/\s(?:και|and|&)\s/iu.test(one[0].sides.join(' ; ')) ? one[0] : null;
      if (!c) return [];
      return [0, 1].map((i) => within(() => fresh(() => readClaims([{ sides: c.sides.slice(i, i + 2), rels: [c.rels[i]] }], g.letter, w())))?.sols).filter((s): s is Part[] => Boolean(s));
    })();
    if (!equalSets(A, C, sl) && g.halves.some((h) => equalSets(h, C, sl))) return accept({ say: L('Μία συνθήκη τη φορά: στο τέλος ισχύουν και οι δύο.', 'One condition at a time: in the end both must hold.') });
    if (equalSets(A, C, sl) || equalSets(O, C, sl)) return accept(sl && !equalSets(A, C) && !equalSets(O, C) ? { say: L('Σωστό με στρογγυλοποίηση.', 'Right, rounded.') } : {});
    if (holds(C, O) && holds(A, C)) return accept();
    // «άρα x ≥ 0» in the middle of an equation: what is allowed, not its solutions.
    if (x.k === 'claims' && cur.eqs.length && cur.eqs.every((e) => e.rel !== '=') && g.prev.eqs.some((e) => e.rel === '=') && !isPoints(C)) return put(r, holds(C, O) ? fine() : 'note');
    if (g.parts?.some((p) => equalSets(p, C, sl))) return put(r, fine());
    // Inside an inequality the roots of its two sides are found on the way.
    if (x.k === 'claims' && cur.eqs.length && cur.eqs.every((e) => e.rel === '=') && g.prev.eqs.length === 1 && g.prev.eqs[0].rel !== '=') {
      const e = g.prev.eqs[0], roots = within(() => fresh(() => solve(e.l, '=', e.r, w())));
      if (!roots) return put(r, 'unsure', { say: cant });
      const all_ = equalSets(roots, C, sl);
      if (all_ || (C.length && holds(roots, C, sl))) return put(r, fine());
      if (cur.shown) return put(r, 'wrong', { say: L('Αυτές δεν είναι οι ρίζες της αντίστοιχης εξίσωσης.', 'These are not the roots of the matching equation.') });
    }
    // The restrictions were worked out first: together with this line they give the answer.
    if (g.came && !isPoints(C) && holds(C, O) && !holds(C, A) && equalSets(meet(A, C), O, sl)) { put(r, fine()); g.prev = cur; return; }
    if (x.k === 'claims' && x.any.length === 1 && cur.eqs.length && cur.eqs.every((e) => e.rel === '=') && equalSets(C, LINE)) return put(r, 'note');
    if (holds(C, A) && holds(C, O)) {
      const extra = isPoints(C) && isPoints(A) ? minus(C, A) : [];
      put(r, 'care', { say: extra.length
        ? L(`Αυτή η γραμμή έχει και τη λύση ${setTex(extra)}, που δεν έχει η προηγούμενη. Επιτρέπεται (π.χ. ύψωση στο τετράγωνο, απαλοιφή παρονομαστών ή λογαρίθμων), αλλά στο τέλος πρέπει να ελεγχθεί και να απορριφθεί.`, `This line also has the solution ${setTex(extra)}, which the one before does not. That can happen (squaring, clearing denominators or logarithms), but it must be checked and rejected at the end.`)
        : L('Αυτή η γραμμή έχει περισσότερες λύσεις από την προηγούμενη: χρειάζονται οι περιορισμοί στο τέλος.', 'This line has more solutions than the one before: the restrictions are needed at the end.') });
      g.came ??= { line: r.line, extra, at: lines.length - 1 };
      g.prev = cur;
      return;
    }
    // One case at a time: x − 2 = 0, x = 2, x − 3 = 0, x = 3.
    if (holds(A, C) && C.length && A.length > 1 && x.k === 'claims' && x.any.length === 1) {
      let all = C;
      const seen: Part[][] = [C];
      let whole = 0, gone: Part[] = [];
      for (const next of rest.slice(0, 7)) {
        const q = said(next.text), l = readLine(q.k === 'claims' && !q.any.length ? { ...q, any: q.dropped } : q, g.letter);
        if (l && q.k === 'claims' && !q.any.length) { if (meet(O, l.sols).length) break; gone = union([...gone, ...l.sols]); }
        // A line with every solution on it is the whole, not a case: the one before it did lose something.
        if (!l || !holds(A, l.sols) || equalSets(l.sols, A)) break;
        all = union([...all, ...l.sols]);
        seen.push(l.sols);
        if (equalSets(all, A) || equalSets(all, O)) whole = seen.length;
      }
      if (whole) {
        put(r, fine(), { say: L('Μία περίπτωση τη φορά.', 'One case at a time.') });
        cases = { left: seen.length - 1, all: minus(all, gone), shown: cur.shown };
        g.parts = seen;
        return;
      }
    }
    const lost = holds(A, C) && isPoints(A) && isPoints(C) ? minus(A, C) : [];
    let say: string, slip: string | undefined;
    if (lost.length && numeric && lost.every((p) => p.a.v < 0) && C.length && C.every((p) => p.a.v >= 0)) {
      put(r, 'care', { say: L('Κρατήθηκε μόνο η θετική τιμή. Σωστό, αν το μέγεθος είναι θετικό: γράψτε το.', 'Only the positive value was kept. Right, if the quantity is positive: say so.') });
      Object.assign(g, { origin: C, prev: cur, came: null });
      return;
    }
    if (lost.length) {
      say = L(`Χάθηκε λύση: η προηγούμενη γραμμή έχει και άλλη λύση που δεν φαίνεται εδώ.`, 'A solution was lost: the line before has another solution that is missing here.');
      const twin = lost.length === 1 && C.length === 1 && close(lost[0].a.v, -C[0].a.v);
      const factor = within(() => fresh(() => { const [p, q] = [g.prev.eqs, cur.eqs]; if (p.length !== 1 || q.length !== 1) return null; const k = div(sub(fromNode(p[0].l), fromNode(p[0].r)), sub(fromNode(q[0].l), fromNode(q[0].r))); return hasX(k) && !pAtoms(k.den).some((id) => id === 'x') ? pretty(k) : null; }));
      slip = twin ? L('Από το $x^2=α$ με $α>0$ παίρνουμε **δύο** λύσεις: $x=\\pm\\sqrt{α}$.', 'From $x^2=a$ with $a>0$ we get **two** solutions: $x=\\pm\\sqrt{a}$.')
        : factor && !cur.shown || factor && lost.length ? L(`Διαιρέσατε με $${factor}$, που μπορεί να είναι και 0. Βγάλτε κοινό παράγοντα αντί να διαιρέσετε.`, `You divided by $${factor}$, which can be 0. Factor it out instead of dividing.`) : undefined;
    } else {
      say = L('Αυτή η γραμμή δεν προκύπτει από την προηγούμενη: δεν έχουν τις ίδιες λύσεις.', 'This line does not follow from the one before: they do not have the same solutions.');
      slip = explain(g.prev, cur).slip;
    }
    put(r, 'wrong', { say, ...(slip ? { slip } : {}), right: L(`Εδώ οι λύσεις πρέπει να είναι: ${setTex(A)}.`, `The solutions here should be: ${setTex(A)}.`) });
    Object.assign(g, { origin: C, prev: cur, came: null });
  };
  let cases: { left: number; all: Part[]; shown: boolean } | null = null;
  const show = (s: string) => within(() => fresh(() => tex(fromNode(parseMath(s))))) ?? s;

  const disc = (r: { line: number; text: string }, sides: string[]): void => {
    const g = going;
    const verdict = within(() => fresh(() => {
      const nums = sides.map((s) => within(() => { const n = parseMath(s); return plainNumber(n) ? fromNode(n) : null; }));
      const known = nums.filter((x): x is El => Boolean(x));
      if (!known.length || !g || g.prev.eqs.length !== 1) return null;
      for (let i = 1; i < known.length; i++) if (!isZero(sub(known[i - 1], known[i]))) return 'sum';
      const e = g.prev.eqs[0], h = sub(fromNode(e.l), fromNode(e.r));
      if (pAtoms(h.den).length) return null;
      const cs = byAtom(h.num, 'x'), c = (k: number) => (cs.has(k) ? poly(cs.get(k)!) : ZERO);
      if (Math.max(...cs.keys()) !== 2) return null;
      const d = sub(mul(c(1), c(1)), mul(num(4), mul(c(2), c(0))));
      if (isZero(sub(d, known[0]))) return 'ok';
      const other = sub(mul(c(1), c(1)), mul(num(-4), mul(c(2), c(0))));
      return { d: tex(d), sign: isZero(sub(other, known[0])) };
    }));
    if (!verdict) return put(r, 'note');
    if (verdict === 'ok') return put(r, fine());
    if (verdict === 'sum') return put(r, 'wrong', { say: L('Οι πράξεις μέσα στη γραμμή δεν συμφωνούν μεταξύ τους.', 'The sums inside this line do not agree with each other.') });
    put(r, 'wrong', { say: L('Η διακρίνουσα δεν είναι αυτή.', 'That is not the discriminant.'), ...(verdict.sign ? { slip: L('Στο $Δ=β^2-4αγ$ μετράει και το πρόσημο του $α$ και του $γ$.', 'In $Δ=b^2-4ac$ the signs of $a$ and $c$ count.') } : {}), right: `$Δ=${verdict.d}$` });
  };

  /* ----- The same expression, line after line ----- */
  /** The slip that turns the one into the other. */
  const named = (a: string, b: string, how: Slip[] | null) => within(() => fresh(() => { const mine = fromNode(parseMath(b)); for (const s of (how ?? slips(parseMath(a))).slice(0, 80)) if (within(() => isZero(sub(fromNode(s.n), mine)))) return L(s.el, s.en); return null; }, 2500));
  /** What the next line is compared with: the last one read, without its units. */
  let kept = '';
  const NUMBERS = L('Εδώ μπήκαν αριθμοί στη θέση των γραμμάτων: δείτε ότι είναι οι σωστοί. Από εδώ και κάτω ελέγχονται οι πράξεις.', 'Numbers have taken the place of letters here: see that they are the right ones. From here on the sums are checked.');
  const ROUNDED = L('Σωστό με στρογγυλοποίηση.', 'Right, rounded.');
  const free = (s: string) => within(() => plainNumber(parseMath(s))) === true;
  const compare = (r: { line: number; text: string }, a: string, b: string, how: Slip[] | null): boolean => {
    let v = compareMath(a, b);
    const reads = Boolean(within(() => parseMath(b)));
    kept = reads ? b : '';
    if (v.verdict !== 'equal') {
      const u = bare(b), ua = bare(a);
      if (u?.scaled || ua?.scaled) scaled = true;
      const b1 = u && within(() => parseMath(u.s)) ? u.s : null, a1 = ua?.spaced && free(ua.s) ? ua.s : a;
      const numbers = free(a1) ? (reads && free(b) ? b : b1 && free(b1) ? b1 : null) : null;
      if (numbers) {
        const same = within(() => rounded(parseMath(a1), parseMath(numbers), numbers));
        kept = numbers;
        if (same === 'same' || same === 'rounded') { put(r, fine(), same === 'rounded' ? { say: ROUNDED } : {}); return true; }
        if (same === 'whole') { put(r, 'care', { say: L('Σωστό μόνο με στρογγυλοποίηση σε ακέραιο.', 'Right only when rounded to a whole number.') }); return true; }
        if (ua) numeric = true;
        v = { ...v, verdict: 'different' };
        b = numbers; a = a1;
      } else {
        const whole = reads ? within(() => putIn([a], [b])) : null;
        const plain = whole !== 'yes' && b1 ? within(() => putIn([a], [b1])) : null;
        if (whole === 'yes' || plain === 'yes') { kept = whole === 'yes' ? b : b1!; numeric = true; put(r, 'note', { say: NUMBERS }); return true; }
        if (whole === 'maybe' || plain === 'maybe') {
          const slip = reads ? named(a, b, how) : null;
          if (b1 && free(b1)) kept = b1;
          numeric = true;
          if (slip) put(r, 'wrong', { say: L('Αυτή η γραμμή δεν είναι ίση με την προηγούμενη.', 'This line is not equal to the one before.'), slip }); else put(r, 'unsure', { say: cant });
          return !slip;
        }
      }
    }
    if (v.verdict === 'equal') {
      const only = v.domain === 'region' && !rows.some((x) => /lim|[όο]ρι[οα](?!\p{L})/iu.test(x.text)) ? L('Οι δύο μορφές δεν ορίζονται για τις ίδιες τιμές: γράψτε για ποια $x$ ισχύει.', 'The two forms are not defined for the same values: say for which $x$ this holds.') : undefined;
      put(r, only ? 'care' : fine(), only ? { say: only } : v.domain === 'points' ? { say: L('Σωστό, εκτός από τις τιμές όπου μηδενίζεται ο παρονομαστής.', 'Right, except where the denominator is zero.') } : {});
      return true;
    }
    if (v.verdict === 'inconclusive') { put(r, 'unsure', { say: cant }); return true; }
    const slip = named(a, b, how);
    const right = within(() => fresh(() => pretty(fromNode(parseMath(a)))));
    put(r, 'wrong', { say: L('Αυτή η γραμμή δεν είναι ίση με την προηγούμενη.', 'This line is not equal to the one before.'), ...(slip ? { slip } : {}), ...(right ? { right: L(`Πρέπει να είναι ίσο με $${right}$.`, `It should be equal to $${right}$.`) } : {}) });
    return false;
  };

  /** The units go when only the unknown should be left. */
  const plain = (t: string, letter: string) => (numeric && letters(t.split(/[=<>≈]/).join('+')).every((q) => q === letter) ? t : bare(t)?.s ?? t);

  /* ----- First line: what kind of exercise? ----- */
  const first = rows[0], s0 = said(first.text);
  const integral = /^(?:([A-Za-zΙ])\s*=\s*)?(?:∫|\\int)\s*(.+?)\s*d\s*x\s*(?:=\s*(.*))?$/u.exec(strip(first.text));
  const defined = /^([fghFGHyAA-ZΑ-Ω])\s*(\(\s*x\s*\))?\s*=\s*(.+)$/u.exec(strip(first.text));
  const rest = (i: number) => rows.slice(i + 1);
  const drive = (from: number) => {
    for (let i = from; i < rows.length; i++) {
      if (over(until)) { put(rows[i], 'unsure', { say: L('Η λύση είναι πολύ μεγάλη για να ελεγχθεί ολόκληρη.', 'The solution is too long to check in full.') }); continue; }
      if (cases) {
        const c: { left: number; all: Part[]; shown: boolean } = cases;
        const l = readLine(said(rows[i].text), going!.letter);
        put(rows[i], fine());
        c.shown = Boolean(l?.shown);
        if (--c.left <= 0) { const g: Going = going!; g.prev = { sols: c.all, eqs: [], shown: c.shown, slack: 0 }; if (g.came && !minus(c.all, g.origin).length) g.came = null; cases = null; }
        continue;
      }
      step(rows[i], said(numeric ? plain(rows[i].text, going!.letter) : rows[i].text), rest(i));
    }
    const g: Going = going!;
    const extra = g.came && minus(g.prev.sols, g.origin).length ? minus(g.prev.sols, g.origin) : [];
    if (g.came && g.prev.shown && (extra.length || !equalSets(g.prev.sols, g.origin))) {
      const at = lines[g.came.at];
      const bad = extra.length && isPoints(extra) ? setTex(extra) : '';
      // Said on the last line that gives values, not on a remark under it. Squaring was allowed; keeping the value is the mistake.
      const end = Math.max(g.came.at, lines.map((l) => said(l.text).k === 'claims').lastIndexOf(true));
      if (!wrongBefore()) out.first = lines[end].line;
      lines[end] = { ...lines[end], status: 'wrong', say: bad ? L(`Η τιμή ${bad} δεν επαληθεύει την αρχική και πρέπει να απορριφθεί. Μπήκε στη γραμμή ${at.line}.`, `The value ${bad} does not satisfy the original and must be rejected. It came in at line ${at.line}.`) : L(`Λείπουν οι περιορισμοί: η απάντηση έχει τιμές που δεν επιτρέπει η αρχική. Μπήκαν στη γραμμή ${at.line}.`, `The restrictions are missing: the answer has values the original does not allow. They came in at line ${at.line}.`) };
    }
    out.end = wrongBefore() ? 'wrong' : lines.some((l) => l.status === 'unsure') && lines[lines.length - 1].status === 'unsure' ? 'unknown' : g.prev.shown && lines.length > 1 ? 'done' : 'going';
  };

  if (integral) {
    out.what = 'integral';
    put({ line: first.line, text: `∫(${integral[2].replace(/^\((.*)\)$/, (m, i: string) => (within(() => parseMath(i)) ? i : m))})dx` }, 'start');
    const f = integral[2];
    const todo = [...(integral[3] ? integral[3].split('=').map((t) => ({ line: first.line, text: t.trim() })) : []), ...rows.slice(1)];
    let last = false;
    // «η F(x) = x² + x, με F(1) = 2 και F(3) = 12»: said of F, not one more form of it.
    for (const r of todo) if (/(?<!\p{L})F\s*\(\s*-?[\dπ]/u.test(r.text)) put(r, 'note'); else for (const side of strip(r.text).split('=').map((t) => t.trim()).filter(Boolean)) {
      if (/∫|\\int/.test(side)) { put({ line: r.line, text: side }, 'note'); continue; }
      const c = /\s*\+\s*(?:c|C|σ)\s*$/u.test(side);
      const F0 = side.replace(/\s*\+\s*(?:c|C|σ)\s*$/u, '');
      const v = within(() => fresh(() => { const d = diff(fromNode(parseMath(F0))), want = fromNode(parseMath(f)); return isZero(sub(d, want)) ? { ok: true } : { ok: false, d: pretty(d) }; }));
      last = false;
      if (!v) put({ line: r.line, text: side }, 'unsure', { say: cant });
      else if (v.ok) { put({ line: r.line, text: side }, c ? fine() : 'care', c ? { say: L('Σωστό: η παράγωγός του δίνει τη συνάρτηση μέσα στο ολοκλήρωμα.', 'Right: its derivative gives the function inside the integral.') } : { say: L('Λείπει η σταθερά: $+c$.', 'The constant is missing: $+c$.') }); last = c; }
      else put({ line: r.line, text: side }, 'wrong', { say: L('Η παράγωγος αυτού που γράψατε δεν δίνει τη συνάρτηση μέσα στο ολοκλήρωμα.', 'The derivative of what you wrote does not give the function inside the integral.'), right: L(`Η παράγωγός του είναι $${v.d}$.`, `Its derivative is $${v.d}$.`) });
    }
    out.end = wrongBefore() ? 'wrong' : last ? 'done' : 'going';
    return out;
  }

  const all = names(s0);
  if (defined && !/[<>≤≥]/.test(first.text) && (defined[2] || !letters(defined[3].split('=')[0]).includes(defined[1])) && !/^x$/i.test(defined[1]) && !(s0.k === 'disc')) {
    const name = defined[1];
    const sides = defined[3].split('=').map((t) => t.trim());
    if (sides.every((t) => within(() => parseMath(t)))) {
      out.what = 'function';
      put(first, 'start');
      const forms: string[] = [sides[0]];
      for (const t of sides.slice(1)) compare(first, forms[0], t, null) && (forms[0] = kept || t);
      let formula = [name, forms[0]], line = false;
      const der = (k: number): string | null => { // kept as text so each check starts clean
        if (forms[k]) return forms[k];
        const before = der(k - 1);
        return before && within(() => fresh(() => { const d = diff(fromNode(parseMath(before))); return plainText(d); }));
      };
      let at = 0;
      const byName = new RegExp(`^${name}\\s*('{0,3}|’{0,3}|′{0,3})\\s*(?:\\(\\s*([^()]+)\\s*\\))?\\s*(<=|>=|=|<|>)\\s*(.+)$`, 'u');
      for (let i = 1; i < rows.length; i++) {
        const r = rows[i], t = strip(r.text).replace(/''/g, "''");
        const m = byName.exec(t);
        if (!m) {
          const lead = /^=/.test(t);
          const x = said(t);
          if ((lead || x.k === 'expr') && forms[at]) { for (const side of (x.k === 'expr' ? x.sides : [t])) { if (compare({ line: r.line, text: lead ? `= ${side}` : side }, forms[at], side, null) || kept) forms[at] = kept || side; } continue; }
          if (going) { step(r, numeric ? said(plain(t, (going as Going).letter)) : x, rest(i)); continue; }
          // Another line of the plane, or this one in another form.
          if (name === 'y' && x.k === 'claims' && x.any.length === 1 && x.any[0].sides.length === 2 && names(x).sort().join('') === 'xy') {
            const v = compareMath(formula.join('='), x.any[0].sides.join('=')).verdict, pointed = /^y\s*[-+]/.test(x.any[0].sides[0]) && /\(\s*x/.test(x.any[0].sides[1]);
            put(r, v === 'equal' ? fine() : v === 'different' && !pointed ? 'wrong' : v === 'different' ? 'note' : 'unsure', v === 'equal' || v === 'different' && pointed ? {} : { say: v === 'different' ? L('Αυτή η εξίσωση δεν είναι ίδια με της προηγούμενης γραμμής.', 'This is not the same equation as the one before.') : cant });
            if (v !== 'inconclusive') { formula = x.any[0].sides; line = true; }
            continue;
          }
          // The formula solved for another letter.
          if (x.k === 'claims' && x.any.length === 1 && x.any[0].sides.length === 2 && !/x/i.test(t) && names(x).some((q) => letters(formula.join('+')).includes(q))) {
            out.what = 'formula';
            const v = compareMath(formula.join('='), x.any[0].sides.join('='));
            if (v.verdict !== 'inconclusive') formula = x.any[0].sides;
            put(r, v.verdict === 'equal' ? fine() : v.verdict === 'different' ? 'wrong' : 'unsure', v.verdict === 'equal' ? {} : { say: v.verdict === 'different' ? L('Αυτός ο τύπος δεν προκύπτει από τον αρχικό.', 'This formula does not follow from the first one.') : cant });
            continue;
          }
          put(r, 'note');
          continue;
        }
        if (line && !m[1] && !m[2] && m[3] === '=') {
          const v = compareMath(formula.join('='), `y=${m[4].split('=')[0]}`).verdict;
          put(r, v === 'equal' ? fine() : v === 'different' ? 'wrong' : 'unsure', v === 'equal' ? {} : { say: v === 'different' ? L('Αυτή η εξίσωση δεν είναι ίδια με της προηγούμενης γραμμής.', 'This is not the same equation as the one before.') : cant });
          formula = ['y', m[4].split('=')[0]];
          continue;
        }
        if (going && (going as Going).letter === name) { step(r, said(plain(t, name)), rest(i)); continue; }
        const k = m[1].length, arg = m[2]?.trim(), rel = m[3] as Rel, right = m[4].split('=').map((q) => q.trim());
        const base = der(k);
        if (!base) { put(r, 'unsure', { say: cant }); continue; }
        if (arg && !/^x$/i.test(arg)) {
          const v = within(() => fresh(() => { const val = fromNode(parseMath(base), fromNode(parseMath(arg))); return right.map((q) => { const e = fromNode(parseMath(q)); return isZero(sub(val, e)) || (places(q) > 0 && Math.abs(valueOf(sub(val, e), 0)) <= places(q)); }).every(Boolean) ? { ok: true } : { ok: false, v: tex(val) }; }));
          if (!v) put(r, 'unsure', { say: cant });
          else put(r, v.ok ? fine() : 'wrong', v.ok ? {} : { say: L('Η τιμή δεν βγαίνει αυτή.', 'The value does not come out like this.'), right: `$${name}${"'".repeat(k)}(${arg})=${v.v}$` });
          continue;
        }
        // f'(x) = 0 starts an equation; f'(x) = 2x − 4 states the derivative.
        const asks = rel !== '=' || (Boolean(k || arg || defined[2]) && right.length === 1 && within(() => fresh(() => { const e = fromNode(parseMath(right[0])); return !hasX(e) && hasX(fromNode(parseMath(base))); })));
        if (asks) {
          const l = readLine({ k: 'claims', any: [{ sides: [base, right[0]], rels: [rel] }], dropped: [] }, 'x');
          put(r, l ? fine() : 'unsure', l ? { say: L(`Από εδώ λύνουμε για το $${name}${"'".repeat(k)}(x)$ που βρήκατε.`, `From here we solve with the $${name}${"'".repeat(k)}(x)$ you found.`) } : { say: cant });
          if (l) start(l, 'x');
          continue;
        }
        const had = Boolean(forms[k]);
        const prior = k && !had ? within(() => wrongDerivatives(parseMath(der(k - 1)!))) : null;
        let from = base;
        for (const side of right) {
          const good = compare({ line: r.line, text: right.length > 1 ? `${name}${"'".repeat(k)}(x) = ${side}` : r.text }, from, side, from === base ? prior : null);
          if (!good && k && !had && from === base) { const l = lines[lines.length - 1]; l.say = L('Η παράγωγος δεν είναι αυτή.', 'That is not the derivative.'); }
          if (kept) from = kept;
        }
        forms[k] = from;
        if (!k) formula = [name, from];
        at = k;
      }
      if (going) { const g: Going = going; out.end = wrongBefore() ? 'wrong' : g.prev.shown ? 'done' : 'going'; } else out.end = wrongBefore() ? 'wrong' : rows.length > 1 ? 'done' : 'going';
      return out;
    }
  }

  if (s0.k === 'claims' && all.length === 1) {
    const l = readLine(s0, all[0]);
    if (l && l.eqs.length) {
      out.what = l.eqs.some((e) => e.rel !== '=') ? 'inequality' : 'equation';
      put(first, 'start');
      first_ = s0.any;
      start({ ...l, slack: 0 }, all[0]);
      drive(1);
      return out;
    }
  }
  if (s0.k === 'claims') {
    // More letters, or beyond the exact algebra: compare each line with the first as formulas.
    out.what = 'formula';
    put(first, 'start');
    // `origin`: the exercise itself, or the last wrong line. A value may be rejected when it does not solve that.
    let base = first.text, origin = s0.any;
    for (const [i, r] of rows.slice(1).entries()) {
      if (going) { drive(i + 1); return out; }
      const x = said(r.text);
      if (x.k !== 'claims' || x.any.some((c) => c.rels.some((q) => q !== '=')) || /[<>]/.test(base)) { put(r, x.k === 'claims' ? 'unsure' : 'note', x.k === 'claims' ? { say: cant } : {}); continue; }
      let v = compareMath(strip(base), strip(r.text)).verdict;
      // General solutions (x = 2κπ + π/6) bring new letters, and one angle may be all an interval leaves.
      // E(α) = 1 − 1/α, and then E(α) = 3/4: for which α, not another formula of E.
      if (v === 'different' && /^\s*\p{L}\s*\(\s*\p{L}\s*\)\s*=/u.test(base) && base.split('=')[0].replace(/\s/g, '') === r.text.split('=')[0].replace(/\s/g, '') && /^[^=]*=[\s\d.,/√()−-]+$/u.test(r.text)) { put(r, 'note'); continue; }
      const trig = (q: string) => /ημ|συν|εφ|σφ|sin|cos|tan|cot/.test(q);
      if (v === 'different' && (names(x).some((q) => !letters(strip(base).split('=')[0]).includes(q) && !letters(strip(base).split('=')[1] ?? '').includes(q)) || (trig(base) && !trig(r.text)))) v = 'inconclusive';
      // Numbers may have taken the place of letters.
      const [old, now] = [strip(base), strip(r.text)].map((q) => q.split('=').map((p) => p.trim()));
      if (v === 'different' && old.length === 2 && now.length === 2 && within(() => putIn(old, now)) !== 'no') v = 'inconclusive';
      const kept = v === 'different' && all.length === 1 ? within(() => keepsRoots(origin, x.any, all[0])) : false;
      if (v === 'different' && all.length > 1 && all.every((q) => /^[xyzwωφ]$/.test(q))) put(r, 'unsure', { say: L('Τα συστήματα εξισώσεων δεν ελέγχονται ακόμη.', 'Systems of equations are not checked yet.') });
      else if (v === 'different' && kept !== false) {
        if (kept && within(() => keepsRoots(x.any, origin, all[0]))) put(r, fine());
        else put(r, kept ? 'care' : 'unsure', { say: kept ? L('Αυτή η γραμμή έχει περισσότερες λύσεις από την προηγούμενη: χρειάζονται οι περιορισμοί στο τέλος.', 'This line has more solutions than the one before: the restrictions are needed at the end.') : cant });
        base = r.text;
      } else if (v === 'different') { put(r, 'wrong', { say: L('Αυτή η γραμμή δεν προκύπτει από την προηγούμενη.', 'This line does not follow from the one before.') }); base = r.text; origin = x.any; }
      else if (v === 'equal') { put(r, fine()); base = r.text; } else put(r, 'unsure', { say: cant });
    }
    out.end = wrongBefore() ? 'wrong' : lines.some((l) => l.status === 'unsure') ? 'unknown' : 'going';
    return out;
  }
  if (s0.k === 'expr' && s0.sides[0] && within(() => parseMath(s0.sides[0])) && !(prose(first.text) && !/[-+*/^=·√(\\²³]/.test(s0.sides[0]))) {
    out.what = 'expression';
    put(first, 'start');
    let base = s0.sides[0];
    const called_ = new Set<string>();
    for (const r of rows.slice(1)) {
      const x = said(r.text);
      const sides = x.k === 'expr' ? x.sides : x.k === 'claims' && x.any.length === 1 && x.any[0].rels.every((q) => q === '=') ? x.any[0].sides : null;
      if (!sides) { put(r, 'note'); continue; }
      // √Δ = 11, x = (7 ± 11)/6 on the way to 3x² − 7x − 6 = 3(x − 3)(x + 2/3): the roots, not the expression again.
      if (x.k === 'claims' && sides.length > 1 && (/^(?:√|sqrt)\s*\(?\s*[ΔD]\s*\)?$/u.test(sides[0]) || /^[xyωt]$/u.test(sides[0]) && /[²2]/.test(base) && !letters(sides.slice(1).join(' ')).length)) {
        const [head, ...vs] = sides, off = vs.find((v, i) => i > 0 && !/±/.test(v + vs[i - 1]) && compareMath(vs[i - 1], v).verdict === 'different');
        if (off) put(r, 'wrong', { say: L(`Οι πράξεις δεν συμφωνούν: το $${head}$ δεν βγαίνει $${off}$.`, `The sums do not agree: $${head}$ does not come out as $${off}$.`) }); else put(r, 'note');
        continue;
      }
      // β = lim (f(x) − x) = …: a quantity with a name of its own, not the line above.
      if (x.k === 'claims' && /^(?:\p{L}{1,2}[²2]?|\p{L}_?\{?\p{L}\}?)$/u.test(sides[0]) && !called_.has(sides[0]) && !letters(base).includes(sides[0].replace(/[²2]$/, '')) && sides.length > 1) {
        called_.add(sides[0]);
        if (compareMath(base, sides[1]).verdict === 'different') { put({ line: r.line, text: `${sides[0]} = ${sides[1]}` }, 'note'); base = sides[1]; sides.splice(0, 2); } else sides.shift();
      }
      for (const side of sides) { compare({ line: r.line, text: sides.length > 1 ? `= ${side}` : r.text }, base, side, null); if (kept) base = kept; }
    }
    out.end = wrongBefore() ? 'wrong' : lines.some((l) => l.status === 'unsure') ? 'unknown' : lines.length > 1 ? 'done' : 'going';
    return out;
  }
  // A chain on one line: (x+1)^2 − x^2 = x^2 + 2x + 1 − x^2 = 2x + 1 has x on every side, and is read as an equation above.
  put(first, 'unsure', { say: L('Δεν μπόρεσα να διαβάσω την πρώτη γραμμή. Γράψτε εκεί την άσκηση, π.χ. x^2-5x+6=0.', 'I couldn’t read the first line. Write the exercise there, e.g. x^2-5x+6=0.') });
  for (const r of rows.slice(1)) put(r, 'note');
  return out;
}

/** An expression back as text the reader understands. */
export function plainText(e: El): string {
  const side = (p: El['num']): string => [...p.values()].map((t) => {
    const bits = t.m.map(([id, k]) => {
      const a = atomOf(id);
      const base = a.kind === 'x' ? 'x' : a.kind === 'pi' ? 'pi' : a.kind === 'exp' ? `exp(${plainText(a.u!)})` : `${a.kind}(${plainText(a.u!)})`;
      return k.n === 1n && k.d === 1n ? base : `(${base})^(${k.n}/${k.d})`;
    });
    return [`(${t.c.n}/${t.c.d})`, ...bits].join('*');
  }).join('+') || '0';
  const q = asQ(e);
  if (q) return q.d === 1n ? `(${q.n})` : `(${q.n}/${q.d})`;
  return `(${side(e.num)})/(${side(e.den)})`;
}
