import { Beyond, ONE, PI, X, ZERO, add, at as putIn, atomOf, diff, div, divideExactly, fresh, fromNode, hasX, isZero, late, mul, neg, num, pAtoms, poly, sub, valueOf, type El } from './exact';
import { parseMath, variablesIn, type Node } from './equivalence';
import { antiderivative } from './integrate';
import { near, polyTex, tex } from './print';
import type { Try, Want } from './tries';
import {
  Cannot, FAR, FARL, LINE, Work, about, close, cut, factor, limNum, limTex, limit, list, open, partTex, partsTex, ptOf, samples, shut, signs, where, within, zerosOf,
  type Cell, type Edge, type Lang, type Lim, type Part, type Pt,
} from './solve';

/**
 * The maths studio: a worked answer with its steps, for the exercises of Άλγεβρα and Μαθηματικά
 * Προσανατολισμού. What is said is also compared with plain numbers of the formula as typed; a part
 * that does not agree, or that no rule reaches, says so and is left out.
 */
export interface Block { id: string; title: string; ok: boolean; lines: string[]; /** What somebody can be asked before the step is shown (tries.ts). */ tries?: Try[] }
/** Signs and arrows between the points; the tex of a value, `0` or `||` at them. */
export interface Row { name: string; at: string[]; between: string[] }
export interface Table { points: string[]; rows: Row[] }
export interface Dot { x: number; y: number; kind: 'max' | 'min' | 'turn' | 'zero' | 'touch'; label: string }
export type Guide = { kind: 'x'; x: number } | { kind: 'line'; m: number; b: number; what: 'asymptote' | 'tangent' };
export interface Answer {
  ok: boolean;
  f: string;
  blocks: Block[];
  table?: Table;
  dots: Dot[];
  guides: Guide[];
  /** Shaded between the curves. */
  fill?: { from: number; to: number };
  curves: string[];
  window: { x: [number, number]; y: [number, number] };
  /** The result in one line. */
  result?: string;
  trouble?: string;
}
export interface Ask {
  what: 'study' | 'signs' | 'tangent' | 'area' | 'limit';
  f: string;
  g?: string;
  /** Interval, for functions with ημ and συν, or for the area. */
  from?: string;
  to?: string;
  /** Tangent: at x₀, with this slope, or from this point. Limit: where x goes. */
  at?: string;
  slope?: string;
  point?: [string, string];
}

/* ---------- Plain numbers ---------- */

type Curve = (x: number) => number;
/** The formula as a ready function. A part without x is worked out once: exact fractions are slow to turn into decimals. */
function ready(n: Node): { f: Curve; fixed: boolean } {
  const keep = (f: Curve, fixed: boolean) => {
    if (!fixed) return { f, fixed };
    const v = f(0);
    return { f: () => v, fixed };
  };
  switch (n.k) {
    case 'num': return keep(() => Number(n.n) / Number(n.d), true);
    case 'const': return keep(() => (n.name === 'pi' ? Math.PI : Math.E), true);
    case 'var': return { f: (x) => x, fixed: false };
    case 'neg': { const a = ready(n.a), f = a.f; return keep((x) => -f(x), a.fixed); }
    case 'fn': {
      const a = ready(n.a), u = a.f;
      switch (n.name) {
        case 'cot': return keep((x) => 1 / Math.tan(u(x)), a.fixed);
        case 'ln': return keep((x) => Math.log(u(x)), a.fixed);
        case 'log': return keep((x) => Math.log10(u(x)), a.fixed);
        default: { const g = (Math as unknown as Record<string, Curve>)[n.name]; return keep((x) => g(u(x)), a.fixed); }
      }
    }
    default: {
      const a = ready(n.a), b = ready(n.b), u = a.f, v = b.f, fixed = a.fixed && b.fixed;
      switch (n.op) {
        case '+': return keep((x) => u(x) + v(x), fixed);
        case '-': return keep((x) => u(x) - v(x), fixed);
        case '*': return keep((x) => u(x) * v(x), fixed);
        case '/': return keep((x) => u(x) / v(x), fixed);
        default: return keep((x) => u(x) ** v(x), fixed);
      }
    }
  }
}
/** The same numbers as numberOf, for a formula that is worked out at thousands of values. */
export const curveOf = (n: Node): Curve => ready(n).f;
export function numberOf(n: Node, x: number): number {
  switch (n.k) {
    case 'num': return Number(n.n) / Number(n.d);
    case 'const': return n.name === 'pi' ? Math.PI : Math.E;
    case 'var': return x;
    case 'neg': return -numberOf(n.a, x);
    case 'fn': {
      const u = numberOf(n.a, x);
      switch (n.name) {
        case 'cot': return 1 / Math.tan(u);
        case 'ln': return Math.log(u);
        case 'log': return Math.log10(u);
        default: return (Math as unknown as Record<string, (v: number) => number>)[n.name](u);
      }
    }
    default: {
      const a = numberOf(n.a, x), b = numberOf(n.b, x);
      return n.op === '+' ? a + b : n.op === '-' ? a - b : n.op === '*' ? a * b : n.op === '/' ? a / b : a ** b;
    }
  }
}
/** A function of x for the graph; null when it cannot be read. */
export function graphOf(src: string): ((x: number) => number) | null {
  try { const n = parseMath(src); return [...variablesIn(n)].every((v) => v.toLowerCase() === 'x') ? (x) => numberOf(n, x) : null; } catch { return null; }
}

/* ---------- Domain ---------- */

type Need = { e: El; op: '!=' | '>' | '>=' };
function needs(n: Node, out: Need[] = []): Need[] {
  const put = (node: Node, op: Need['op']) => {
    const e = fromNode(node);
    if (!hasX(e)) { const v = isZero(e) ? 0 : valueOf(e, 0); if (op === '!=' ? v === 0 : op === '>' ? v <= 0 : v < 0) throw new Cannot('empty domain'); return; }
    out.push({ e, op });
  };
  if (n.k === 'neg' || n.k === 'fn') needs(n.a, out);
  if (n.k === 'bin') { needs(n.a, out); needs(n.b, out); }
  if (n.k === 'fn') {
    if (n.name === 'ln' || n.name === 'log') put(n.a, '>');
    if (n.name === 'sqrt') put(n.a, '>=');
    if (n.name === 'tan') put({ k: 'fn', name: 'cos', a: n.a }, '!=');
    if (n.name === 'cot') put({ k: 'fn', name: 'sin', a: n.a }, '!=');
  }
  if (n.k === 'bin' && n.op === '/') put(n.b, '!=');
  if (n.k === 'bin' && n.op === '^') {
    const k = fromNode(n.b), v = hasX(k) ? NaN : valueOf(k, 0);
    if (Number.isNaN(v)) { if (hasX(fromNode(n.a))) put(n.a, '>'); }
    else if (!Number.isInteger(v)) put(n.a, v > 0 ? '>=' : '>');
    else if (v < 0) put(n.a, '!=');
  }
  return out;
}
const OP = { '!=': '\\ne', '>': '>', '>=': '\\ge', '<': '<', '<=': '\\le' };

export function domainOf(n: Node, start: Part[], w: Work): Part[] {
  let D = start;
  const seen = new Set<string>();
  for (const { e, op } of needs(n)) {
    const said = `${tex(e)} ${OP[op]} 0`;
    if (seen.has(said)) continue;
    seen.add(said);
    const inner = new Work(w.lang);
    D = op === '!=' ? cut(D, zerosOf(e, D, inner)) : where(e, D, op, inner);
    D = D.filter((p) => p.b.v > p.a.v || (p.a.in && p.b.in));
    w.notes.push(...inner.notes.filter((s) => !w.notes.includes(s)));
    w.say(`${w.pick('Πρέπει', 'We need')} $${said}$, ${w.pick('δηλαδή', 'so')} $x \\in ${partsTex(D)}$.`, `We need $${said}$, so $x \\in ${partsTex(D)}$.`);
    if (!D.length) throw new Cannot('empty domain');
  }
  return D;
}

/* ---------- One function, read once ---------- */

interface Fn { src: string; node: Node; f: El; D: Part[]; raw: (x: number) => number; notes: string[]; name: string; bounded: boolean }

function read(src: string, name: string, w: Work, from?: string, to?: string): Fn {
  let node: Node;
  try { node = parseMath(src.replace(/^\s*(?:[fghy]\s*(?:\(\s*x\s*\))?|y)\s*=/i, '')); } catch { throw new Cannot('read'); }
  const letters = [...variablesIn(node)].filter((v) => v.toLowerCase() !== 'x');
  if (letters.length) throw new Cannot(`letter ${letters[0]}`);
  const f = fromNode(node);
  let start: Part[] = LINE, bounded = false;
  const wavy = (e: El): boolean => [...pAtoms(e.num), ...pAtoms(e.den)].some((id) => { const a = atomOf(id); return a.x && (a.kind === 'sin' || a.kind === 'cos' || Boolean(a.u && wavy(a.u))); });
  if (from !== undefined && to !== undefined) { start = [{ a: shut(numberPt(from)), b: shut(numberPt(to)) }]; if (!(start[0].b.v > start[0].a.v)) throw new Cannot('interval'); bounded = true; }
  else if (wavy(f)) { start = [{ a: shut(ptOf(ZERO)), b: shut(ptOf(mul(num(2), PI()))) }]; bounded = true; w.say('Οι τριγωνομετρικές συναρτήσεις μελετώνται εδώ στο $[0,\\ 2\\pi]$· το διάστημα αλλάζει.', 'Trigonometric functions are studied here on $[0,\\ 2\\pi]$; the interval can be changed.'); }
  const D = domainOf(node, start, w);
  if (late()) throw new Beyond('time');
  const raw = (x: number) => numberOf(node, x);
  // The algebra must be the function that was typed, everywhere it exists.
  for (const p of D) for (const x of samples(p)) {
    const a = raw(x), b = valueOf(f, x);
    if (Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) > 1e-6 * (1 + Math.abs(a))) throw new Cannot('different');
  }
  return { src, node, f, D, raw, notes: w.notes, name, bounded };
}
export function numberPt(src: string): Pt {
  const s = src.trim().replace(/^\+/, '');
  let e: El;
  try { e = fromNode(parseMath(s)); } catch { throw new Cannot('number'); }
  if (hasX(e) || !Number.isFinite(valueOf(e, 0))) throw new Cannot('number');
  return isZero(e) ? { v: 0, el: ZERO, tex: '0' } : ptOf(e);
}
const isFar = (s: string) => /^\s*[+]?\s*(?:∞|\\infty|inf(?:inity)?|oo|άπειρο|απειρο)\s*$/i.test(s) ? 1 : /^\s*[-−]\s*(?:∞|\\infty|inf(?:inity)?|oo|άπειρο|απειρο)\s*$/i.test(s) ? -1 : 0;

/* ---------- Pieces of a study ---------- */

const value = (fn: Fn, p: Pt, w: Work): Pt => {
  if (p.el) { const e = w.try(() => putIn(fn.f, p.el!)); if (e && Number.isFinite(valueOf(e, 0))) return isZero(e) ? { v: 0, el: ZERO, tex: '0' } : ptOf(e); }
  const v = valueOf(fn.f, p.v);
  return about(Number.isFinite(v) ? v : fn.raw(p.v), w);
};
const rough = (p: Pt, w: Work, digits = 2) => (p.el && /[\\e]/.test(p.tex) ? ` ${Math.abs(p.v - Number(p.v.toFixed(digits))) < 1e-12 ? '=' : '\\approx'} ${near(p.v, w.lang === 'el', digits)}` : '');
const eq = (p: Pt) => (p.el || /sqrt/.test(p.tex) ? '=' : '\\approx');

/** Neighbouring cells with the same sign are one interval: x³ is increasing through 0. */
function joined(cells: Cell[], D: Part[]): Cell[] {
  const out: Cell[] = [];
  for (const c of cells) {
    const last = out[out.length - 1];
    const meet = last && last.sign === c.sign && close(last.part.b.v, c.part.a.v) && D.some((d) => within(c.part.a.v, d));
    if (meet) last.part = { a: last.part.a, b: c.part.b }; else out.push({ part: { ...c.part }, sign: c.sign });
  }
  // f is defined at the edge of D: the interval is closed there.
  return out.map((c) => ({ sign: c.sign, part: { a: { ...c.part.a, in: Boolean(c.part.a.pt) && D.some((d) => within(c.part.a.v, d)) }, b: { ...c.part.b, in: Boolean(c.part.b.pt) && D.some((d) => within(c.part.b.v, d)) } } }));
}
/** D without the points where a root is zero: there is no derivative there. */
function smooth(e: El, D: Part[], w: Work): Part[] {
  let out = D;
  const visit = (x: El) => { for (const id of [...pAtoms(x.num), ...pAtoms(x.den)]) { const a = atomOf(id); if (!a.x || !a.u) continue; visit(a.u); if (a.kind === 'sqrt') out = cut(out, zerosOf(a.u, out, new Work(w.lang))); } };
  visit(e);
  return out.filter((p) => p.b.v > p.a.v);
}
const inDomain = (v: number, D: Part[]) => D.some((d) => within(v, d));

function limitsAt(fn: Fn, w: Work): Array<{ edge: Edge; side: 1 | -1; l: Lim }> {
  const out: Array<{ edge: Edge; side: 1 | -1; l: Lim }> = [];
  for (const d of fn.D) for (const [edge, side] of [[d.a, 1], [d.b, -1]] as Array<[Edge, 1 | -1]>) {
    if (edge.in) continue;
    if (edge.pt && !edge.pt.el) throw new Cannot('limit');
    const inner = new Work(w.lang);
    const l = limit(fn.f, edge.pt ? edge.pt.el! : edge.v, side, inner);
    w.notes.push(...inner.notes);
    out.push({ edge, side, l });
  }
  return out;
}
const goes = (edge: Edge, side: 1 | -1, both = false) => `x \\to ${edge.pt ? `${edge.pt.tex}${both ? '' : `^{${side > 0 ? '+' : '-'}}`}` : edge.v > 0 ? '+\\infty' : '-\\infty'}`;

/** The union of intervals of values. */
function union(list: Part[]): Part[] {
  const out: Part[] = [];
  for (const p of [...list].sort((a, b) => a.a.v - b.a.v)) {
    const last = out[out.length - 1];
    if (last && (p.a.v < last.b.v && !close(p.a.v, last.b.v) || close(p.a.v, last.b.v) && (p.a.in || last.b.in))) {
      if (close(p.b.v, last.b.v)) last.b = { ...last.b, in: last.b.in || p.b.in };
      else if (p.b.v > last.b.v) last.b = p.b;
      if (close(p.a.v, last.a.v) && p.a.in) last.a = { ...last.a, in: true };
    } else out.push({ a: { ...p.a }, b: { ...p.b } });
  }
  return out;
}

const WHY: Record<string, [string, string]> = {
  read: ['Δεν μπόρεσα να διαβάσω τον τύπο. Γράψτε τον π.χ. x^2 ln(x) ή (x+1)/(x-2).', 'I couldn’t read the formula. Write it like x^2 ln(x) or (x+1)/(x-2).'],
  number: ['Δεν μπόρεσα να διαβάσω τον αριθμό.', 'I couldn’t read the number.'],
  interval: ['Το διάστημα δεν είναι σωστό: το πρώτο άκρο πρέπει να είναι μικρότερο.', 'The interval is not right: the first end must be the smaller one.'],
  time: ['Οι πράξεις πήραν πολλή ώρα σε αυτή τη συσκευή, οπότε σταμάτησα εδώ.', 'The working took too long on this device, so I stopped here.'],
  'empty domain': ['Η συνάρτηση δεν ορίζεται για κανένα x.', 'The function is not defined for any x.'],
  'absolute value': ['Οι απόλυτες τιμές δεν υποστηρίζονται ακόμη εδώ: χωρίστε σε περιπτώσεις.', 'Absolute values are not supported here yet: split into cases.'],
  'cube roots': ['Οι ρίζες τρίτης τάξης και πάνω δεν υποστηρίζονται ακόμη εδώ.', 'Cube roots and higher are not supported here yet.'],
  'not inside': ['Το σημείο δεν ανήκει στο πεδίο ορισμού, ή η συνάρτηση δεν παραγωγίζεται εκεί.', 'The point is not in the domain, or the function has no derivative there.'],
  'no area': ['Οι γραφικές παραστάσεις δεν κλείνουν χωρίο: δώστε τα άκρα.', 'The graphs do not close a region: give the ends.'],
  'no antiderivative': ['Δεν βρήκα αρχική συνάρτηση με γνωστές συναρτήσεις, οπότε δίνω μόνο προσέγγιση.', 'I found no antiderivative with known functions, so this is only an approximation.'],
  'not continuous': ['Η συνάρτηση δεν ορίζεται σε όλο το διάστημα, οπότε το εμβαδόν δεν υπολογίζεται έτσι.', 'The function is not defined on the whole interval, so the area cannot be found this way.'],
};
const CANT: [string, string] = ['Δεν μπορώ να το βρω με βεβαιότητα, οπότε δεν το απαντώ.', 'I cannot find this with certainty, so I leave it unanswered.'];
export function reason(e: unknown, lang: Lang): string {
  if (!(e instanceof Cannot) && !(e instanceof Beyond)) throw e;
  const i = lang === 'el' ? 0 : 1;
  const letter = /^letter (.+)/.exec(e.message);
  if (letter) return lang === 'el' ? `Ο τύπος έχει και το γράμμα ${letter[1]}: δώστε του μια τιμή. Οι παράμετροι δεν υποστηρίζονται ακόμη.` : `The formula also has the letter ${letter[1]}: give it a value. Parameters are not supported yet.`;
  return (WHY[e.message] ?? (late() ? WHY.time : CANT))[i];
}

/* ---------- Study ---------- */

/** A formula as what somebody has to find: its values at points of the domain. */
const asCurve = (e: El, D: Part[]): Want => {
  const xs = D.flatMap(samples).filter((x) => Number.isFinite(valueOf(e, x))).slice(0, 24);
  return { kind: 'curve', xs, ys: xs.map((x) => valueOf(e, x)) };
};
const asParts = (ps: Part[], loose = false): Want => ({ kind: 'parts', parts: ps.map((p) => [p.a.v, p.b.v, p.a.in, p.b.in]), ...(loose ? { loose: true as const } : {}) });
const asPoints = (ps: Pt[]): Want => ({ kind: 'points', at: ps.map((p) => p.v) });

class Sheet {
  blocks: Block[] = [];
  constructor(readonly lang: Lang) {}
  add<T>(id: string, el: string, en: string, work: (w: Work) => { lines: string[]; out: T; tries?: Try[] }): T | null {
    const w = new Work(this.lang), title = this.lang === 'el' ? el : en;
    try {
      const { lines, out, tries } = work(w);
      // Something in it may have been cut short ("no antiderivative" for one it had no time to find).
      if (late()) throw new Beyond('time');
      this.blocks.push({ id, title, ok: true, lines: [...w.notes, ...lines], ...(tries?.length ? { tries } : {}) });
      return out;
    } catch (e) {
      this.blocks.push({ id, title, ok: false, lines: [reason(e, this.lang)] });
      return null;
    }
  }
}

function study(ask: Ask, lang: Lang): Answer {
  const s = new Sheet(lang), g = new Work(lang);
  const fn = read(ask.f, 'f', g, ask.from, ask.to);
  const { f, D, raw } = fn;
  const L = (el: string, en: string) => g.pick(el, en);
  const dots: Dot[] = [], guides: Guide[] = [];
  s.blocks.push({ id: 'domain', title: L('Πεδίο ορισμού', 'Domain'), ok: true, lines: [...g.notes, `$D_f = ${partsTex(D)}$`], ...(fn.bounded ? {} : { tries: [{ q: L('Ποιο είναι το πεδίο ορισμού;', 'What is the domain?'), want: asParts(D) }] }) });

  s.add('symmetry', 'Συμμετρία', 'Symmetry', (w) => {
    const asked = (id: number): Try[] => [{ q: w.pick('Είναι άρτια ή περιττή;', 'Is it even or odd?'), want: { kind: 'choice', id, options: [w.pick('Τίποτα από τα δύο', 'Neither'), w.pick('Άρτια', 'Even'), w.pick('Περιττή', 'Odd')] } }];
    const even = D.every((d) => D.some((o) => close(o.a.v, -d.b.v) && close(o.b.v, -d.a.v) && o.a.in === d.b.in && o.b.in === d.a.in));
    if (!even) return { lines: [w.pick('Το πεδίο ορισμού δεν είναι συμμετρικό ως προς το 0: ούτε άρτια ούτε περιττή.', 'The domain is not symmetric about 0: neither even nor odd.')], out: 0, tries: asked(0) };
    const m = putIn(f, neg(X()));
    if (isZero(sub(m, f))) return { lines: [w.pick('$f(-x)=f(x)$: άρτια, με άξονα συμμετρίας τον $y\'y$.', '$f(-x)=f(x)$: even, symmetric about the $y$ axis.')], out: 1, tries: asked(1) };
    if (isZero(add(m, f))) return { lines: [w.pick('$f(-x)=-f(x)$: περιττή, με κέντρο συμμετρίας την αρχή των αξόνων.', '$f(-x)=-f(x)$: odd, symmetric about the origin.')], out: -1, tries: asked(2) };
    return { lines: [w.pick('Ούτε άρτια ούτε περιττή.', 'Neither even nor odd.')], out: 0, tries: asked(0) };
  });

  s.add('zeros', 'Σημεία τομής με τους άξονες και πρόσημο', 'Intercepts and sign', (w) => {
    const lines: string[] = [];
    if (!hasX(f)) return { lines: [w.pick('Σταθερή συνάρτηση.', 'A constant function.')], out: null };
    const r = signs(f, D, w);
    if (r.zeros.length) { const at = r.zeros.map((z) => `\\left(${z.tex},\\ 0\\right)`).join(',\\ '); lines.push(`${w.pick('Με τον $x\'x$', 'With the $x$ axis')}: $${at}$`); }
    else lines.push(w.pick('Δεν τέμνει τον $x\'x$.', 'It does not meet the $x$ axis.'));
    if (inDomain(0, D)) { const y = value(fn, { v: 0, el: ZERO, tex: '0' }, w); lines.push(`${w.pick('Με τον $y\'y$', 'With the $y$ axis')}: $\\left(0,\\ ${y.tex}\\right)$`); }
    for (const [k, op] of [[1, '>'], [-1, '<']] as const) {
      const ps = r.cells.filter((c) => c.sign === k).map((c) => ({ a: { ...c.part.a, in: c.part.a.in && !r.zeros.some((z) => close(z.v, c.part.a.v)) }, b: { ...c.part.b, in: c.part.b.in && !r.zeros.some((z) => close(z.v, c.part.b.v)) } }));
      if (ps.length) lines.push(`$f(x) ${op} 0$ ${w.pick('για', 'for')} $x \\in ${partsTex(ps)}$`);
    }
    for (const c of r.cells) for (const x of samples(c.part)) if (c.sign * raw(x) < -1e-9) throw new Cannot('numbers');
    for (const z of r.zeros) dots.push({ x: z.v, y: 0, kind: 'zero', label: z.tex });
    return { lines, out: r, tries: [{ q: w.pick('Για ποια x είναι $f(x)=0$;', 'For which x is $f(x)=0$?'), want: asPoints(r.zeros) }] };
  });

  // Worked out inside a section, so that when the time is over only that section goes.
  let first_: El | undefined;
  const derivative = () => (first_ ??= diff(f));
  const D1 = g.try(() => smooth(f, D, g));
  const mono = s.add('monotony', 'Μονοτονία και ακρότατα', 'Monotony and extrema', (w) => {
    if (!hasX(f)) return { lines: [w.pick('Σταθερή συνάρτηση.', 'A constant function.')], out: null };
    if (!D1) throw new Cannot('smooth');
    const lines: string[] = [], d1 = derivative();
    const first = `$f'(x) = ${pretty(d1)}$`;
    const r = signs(d1, D1, w);
    if (r.zeros.length && !w.notes[0]?.startsWith(`$${tex(d1)} = 0`)) w.notes.push(`$f'(x) = 0 \\Leftrightarrow ${list(r.zeros, w)}$`);
    w.notes.unshift(first);
    const cells = joined(r.cells, D);
    for (const c of cells) {
      const xs = samples(c.part), vs = xs.map(raw);
      const order = xs.map((x, i) => [x, vs[i]] as const).filter(([, v]) => Number.isFinite(v)).sort((a, b) => a[0] - b[0]);
      for (let i = 1; i < order.length; i++) if (c.sign * (order[i][1] - order[i - 1][1]) < -1e-9 * (1 + Math.abs(order[i][1]))) throw new Cannot('numbers');
      lines.push(`$f'(x) ${c.sign > 0 ? '>' : '<'} 0$ ${w.pick('στο εσωτερικό, άρα η $f$ είναι', 'inside, so $f$ is')} **${c.sign > 0 ? w.pick('γνησίως αύξουσα', 'strictly increasing') : w.pick('γνησίως φθίνουσα', 'strictly decreasing')}** ${w.pick('στο', 'on')} $${partTex(c.part)}$`);
    }
    // Where the monotony turns, or a closed end.
    const extrema: Array<{ p: Pt; y: Pt; max: boolean }> = [];
    cells.forEach((c, i) => {
      const next = cells[i + 1], prev = cells[i - 1];
      const joins = next && close(next.part.a.v, c.part.b.v) && c.part.b.in;
      if (joins && next.sign !== c.sign) extrema.push({ p: c.part.b.pt!, y: value(fn, c.part.b.pt!, w), max: c.sign > 0 });
      if (!joins && c.part.b.in) extrema.push({ p: c.part.b.pt!, y: value(fn, c.part.b.pt!, w), max: c.sign > 0 });
      if (c.part.a.in && !(prev && close(prev.part.b.v, c.part.a.v) && prev.part.b.in)) extrema.push({ p: c.part.a.pt!, y: value(fn, c.part.a.pt!, w), max: c.sign < 0 });
    });
    extrema.sort((a, b) => a.p.v - b.p.v);
    for (const e of extrema) {
      lines.push(`${e.max ? w.pick('Τοπικό μέγιστο', 'Local maximum') : w.pick('Τοπικό ελάχιστο', 'Local minimum')} ${w.pick('για', 'at')} $x ${eq(e.p)} ${e.p.tex}${rough(e.p, w)}$, ${w.pick('με τιμή', 'with value')} $f${e.p.el ? `\\left(${e.p.tex}\\right)` : '(x)'} ${eq(e.y)} ${e.y.tex}${rough(e.y, w)}$`);
      dots.push({ x: e.p.v, y: e.y.v, kind: e.max ? 'max' : 'min', label: `(${e.p.tex},\\ ${e.y.tex})` });
    }
    if (!extrema.length) lines.push(w.pick('Δεν έχει ακρότατα.', 'It has no extrema.'));
    const rises = cells.filter((c) => c.sign > 0).map((c) => c.part);
    return { lines, out: { r, cells, extrema }, tries: [
      { q: w.pick('Ποια είναι η $f\'(x)$;', 'What is $f\'(x)$?'), want: asCurve(d1, D1) },
      { q: w.pick('Πού μηδενίζεται η $f\'$;', 'Where is $f\'$ zero?'), want: asPoints(r.zeros) },
      { q: w.pick('Σε ποια διαστήματα είναι γνησίως αύξουσα;', 'On which intervals is it strictly increasing?'), want: asParts(rises, true) },
    ] };
  });

  const ends = s.add('limits', 'Όρια στα άκρα του πεδίου ορισμού', 'Limits at the ends of the domain', (w) => {
    const ls = limitsAt(fn, w);
    return { lines: ls.length ? ls.map((e) => `$\\lim_{${goes(e.edge, e.side)}} f(x) = ${limTex(e.l)}$`) : [w.pick('Το πεδίο ορισμού είναι κλειστό διάστημα.', 'The domain is a closed interval.')], out: ls,
      tries: ls.map((e) => ({ q: w.pick(`Πόσο είναι το $\\lim_{${goes(e.edge, e.side)}} f(x)$;`, `What is $\\lim_{${goes(e.edge, e.side)}} f(x)$?`), want: { kind: 'value' as const, v: limNum(e.l) } })) };
  });

  s.add('range', 'Σύνολο τιμών', 'Range', (w) => {
    if (!hasX(f)) return { lines: [`$f(D_f)=\\{${tex(f)}\\}$`], out: null };
    if (!mono || !ends) throw new Cannot('range');
    const images = mono.cells.map((c) => {
      const end = (e: Edge, side: 1 | -1): Edge => {
        if (e.in && e.pt) return shut(value(fn, e.pt, w));
        const l = ends.find((x) => close(x.edge.v, e.v) && x.side === side)?.l;
        if (!l) throw new Cannot('range');
        return l.k === 'inf' ? (l.s > 0 ? FAR : FARL) : open(ptOf(l.el));
      };
      const a = end(c.part.a, 1), b = end(c.part.b, -1);
      return { c, y: c.sign > 0 ? { a, b } : { a: b, b: a } };
    });
    const R = union(images.map((i) => i.y));
    for (const p of D) for (const x of samples(p)) { const v = raw(x); if (Number.isFinite(v) && !R.some((r) => v >= r.a.v - 1e-6 * (1 + Math.abs(v)) && v <= r.b.v + 1e-6 * (1 + Math.abs(v)))) throw new Cannot('numbers'); }
    const lines = images.map((i) => `$f\\left(${partTex(i.c.part)}\\right) = ${partTex(i.y)}$`);
    if (images.length > 1) lines.push(`$f(D_f) = ${partsTex(R)}$`);
    const top = R[R.length - 1].b, low = R[0].a;
    if (top.in) lines.push(`${w.pick('Ολικό μέγιστο', 'Global maximum')}: $${top.pt!.tex}$`);
    if (low.in) lines.push(`${w.pick('Ολικό ελάχιστο', 'Global minimum')}: $${low.pt!.tex}$`);
    return { lines, out: R, tries: [{ q: w.pick('Ποιο είναι το σύνολο τιμών;', 'What is the range?'), want: asParts(R) }] };
  });

  const bend = s.add('convexity', 'Κυρτότητα και σημεία καμπής', 'Convexity and inflection points', (w) => {
    if (!D1) throw new Cannot('smooth');
    const d2 = diff(derivative());
    if (isZero(d2)) return { lines: [w.pick('$f\'\'(x)=0$: η γραφική παράσταση είναι ευθεία.', '$f\'\'(x)=0$: the graph is a straight line.')], out: null };
    const r = signs(d2, D1, w);
    if (r.zeros.length && !w.notes[0]?.startsWith(`$${tex(d2)} = 0`)) w.notes.push(`$f''(x) = 0 \\Leftrightarrow ${list(r.zeros, w)}$`);
    w.notes.unshift(`$f''(x) = ${pretty(d2)}$`);
    const cells = joined(r.cells, D);
    const lines = cells.map((c) => {
      const xs = samples(c.part).sort((a, b) => a - b);
      for (let i = 1; i + 1 < xs.length; i++) {
        const [a, m, b] = [xs[i - 1], xs[i], xs[i + 1]], chord = raw(a) + ((raw(b) - raw(a)) * (m - a)) / (b - a);
        if (Number.isFinite(chord) && c.sign * (chord - raw(m)) < -1e-8 * (1 + Math.abs(chord))) throw new Cannot('numbers');
      }
      return `$f''(x) ${c.sign > 0 ? '>' : '<'} 0$ ${w.pick('στο εσωτερικό, άρα η $f$ είναι', 'inside, so $f$ is')} **${c.sign > 0 ? w.pick('κυρτή', 'convex') : w.pick('κοίλη', 'concave')}** ${w.pick('στο', 'on')} $${partTex(c.part)}$`;
    });
    const turns: Array<{ p: Pt; y: Pt }> = [];
    cells.forEach((c, i) => {
      const n = cells[i + 1];
      if (!n || n.sign === c.sign || !close(n.part.a.v, c.part.b.v) || !c.part.b.in || !inDomain(c.part.b.v, D1)) return;
      const p = c.part.b.pt!, y = value(fn, p, w);
      turns.push({ p, y });
      lines.push(`${w.pick('Σημείο καμπής', 'Inflection point')} $\\left(${p.tex},\\ ${y.tex}\\right)$${p.el && y.el ? (rough(p, w) || rough(y, w) ? ` $\\approx \\left(${near(p.v, w.lang === 'el', 2)},\\ ${near(y.v, w.lang === 'el', 2)}\\right)$` : '') : w.pick(' κατά προσέγγιση', ' approximately')}`);
      dots.push({ x: p.v, y: y.v, kind: 'turn', label: `(${p.tex},\\ ${y.tex})` });
    });
    if (!turns.length) lines.push(w.pick('Δεν έχει σημεία καμπής.', 'It has no inflection points.'));
    return { lines, out: { r, cells, turns }, tries: [
      { q: w.pick('Ποια είναι η $f\'\'(x)$;', 'What is $f\'\'(x)$?'), want: asCurve(d2, D1) },
      { q: w.pick('Για ποια x έχει σημείο καμπής;', 'At which x does it have an inflection point?'), want: asPoints(turns.map((t) => t.p)) },
    ] };
  });

  s.add('asymptotes', 'Ασύμπτωτες', 'Asymptotes', (w) => {
    if (!ends) throw new Cannot('limit');
    const lines: string[] = [];
    const walls = new Map<number, Edge>();
    for (const e of ends) if (e.edge.pt && e.l.k === 'inf') walls.set(e.edge.v, e.edge);
    for (const e of walls.values()) { lines.push(`${w.pick('Κατακόρυφη', 'Vertical')}: $x = ${e.pt!.tex}$`); guides.push({ kind: 'x', x: e.v }); }
    for (const e of ends.filter((x) => !x.edge.pt)) {
      const far = e.edge.v, where_ = far > 0 ? '+\\infty' : '-\\infty';
      if (e.l.k === 'num') { lines.push(`${w.pick('Οριζόντια στο', 'Horizontal at')} $${where_}$: $y = ${limTex(e.l)}$`); guides.push({ kind: 'line', m: 0, b: limNum(e.l), what: 'asymptote' }); continue; }
      const m = limit(div(f, X()), far, e.side, new Work(w.lang));
      const start = `$\\lim_{x \\to ${where_}} \\frac{f(x)}{x} = ${limTex(m)}$`;
      if (m.k === 'inf' || isZero(m.el)) { lines.push(`${start}: ${w.pick(`καμία πλάγια ή οριζόντια στο $${where_}$`, `no oblique or horizontal one at $${where_}$`)}`); continue; }
      const b = limit(sub(f, mul(m.el, X())), far, e.side, new Work(w.lang));
      const next = `$\\lim_{x \\to ${where_}} \\left(f(x) - ${factorTex(m.el)}x\\right) = ${limTex(b)}$`;
      if (b.k === 'inf') { lines.push(`${start}, ${next}: ${w.pick(`καμία πλάγια στο $${where_}$`, `no oblique one at $${where_}$`)}`); continue; }
      const line = add(mul(m.el, X()), b.el);
      if (isZero(sub(line, f))) { lines.push(w.pick('Η γραφική παράσταση είναι η ίδια ευθεία.', 'The graph is itself a line.')); continue; }
      lines.push(`${start}, ${next}`, `${w.pick('Πλάγια στο', 'Oblique at')} $${where_}$: $y = ${tex(line)}$`);
      guides.push({ kind: 'line', m: valueOf(m.el, 0), b: isZero(b.el) ? 0 : valueOf(b.el, 0), what: 'asymptote' });
    }
    if (!guides.length && !lines.length) lines.push(w.pick('Δεν έχει ασύμπτωτες.', 'It has no asymptotes.'));
    const all: Array<{ m: number; b: number } | { x: number }> = guides.flatMap((g): Array<{ m: number; b: number } | { x: number }> => (g.kind === 'x' ? [{ x: g.x }] : [{ m: g.m, b: g.b }]));
    return { lines, out: null, tries: [{ q: w.pick('Γράψτε μία ασύμπτωτη, αν υπάρχει.', 'Write one asymptote, if there is any.'), want: { kind: 'line', lines: all } }] };
  });

  // The table of variation.
  let table: Table | undefined;
  if (mono) {
    const pts: Edge[] = [];
    const put = (e: Edge) => { if (!pts.some((p) => close(p.v, e.v))) pts.push(e); };
    for (const d of D) { put(d.a); put(d.b); }
    for (const z of mono.r.zeros) put(shut(z));
    for (const c of mono.r.cells) { put(c.part.a); put(c.part.b); }
    if (bend) { for (const z of bend.r.zeros) if (inDomain(z.v, D)) put(shut(z)); }
    pts.sort((a, b) => a.v - b.v);
    if (pts.length <= 11) {
      const inside = (i: number) => D.some((d) => d.a.v <= pts[i].v + 1e-12 && d.b.v >= pts[i + 1].v - 1e-12);
      const cellAt = (cells: Cell[], i: number) => cells.find((c) => c.part.a.v <= pts[i].v + 1e-9 && c.part.b.v >= pts[i + 1].v - 1e-9)?.sign ?? 0;
      const mid = (cells: Cell[]) => pts.slice(1).map((_, i) => (inside(i) ? (cellAt(cells, i) > 0 ? '+' : '-') : 'gap'));
      const marks = (zeros: Pt[]) => pts.map((p) => (!p.pt ? '' : zeros.some((z) => close(z.v, p.v)) ? '0' : !D1 || !inDomain(p.v, D1) ? '||' : ''));
      const rows: Row[] = [{ name: "f'(x)", at: marks(mono.r.zeros), between: mid(mono.r.cells) }];
      if (bend) rows.push({ name: "f''(x)", at: marks(bend.r.zeros), between: mid(bend.r.cells) });
      const quiet = new Work(lang);
      rows.push({
        name: 'f(x)',
        at: pts.map((p) => {
          if (p.pt && inDomain(p.v, D)) return value(fn, p.pt, quiet).tex;
          const ls = (ends ?? []).filter((e) => close(e.edge.v, p.v));
          return ls.length ? ls.sort((a, b) => a.side - b.side).map((e) => limTex(e.l)).join('\\ \\|\\ ') : p.pt ? '||' : '';
        }),
        between: pts.slice(1).map((_, i) => (inside(i) ? `${cellAt(mono.r.cells, i) > 0 ? 'up' : 'down'}${bend ? (cellAt(bend.r.cells, i) > 0 ? '-cup' : '-cap') : ''}` : 'gap')),
      });
      table = { points: pts.map((p) => (p.pt ? p.pt.tex : p.v > 0 ? '+\\infty' : '-\\infty')), rows };
    }
  }
  return { ok: s.blocks.some((b) => b.ok && b.id !== 'domain' && b.id !== 'symmetry'), f: tex(f), blocks: s.blocks, table, dots, guides, curves: [ask.f], window: frame([raw], dots, guides, D) };
}
const factorTex = (e: El) => (same1(e) ? '' : same1(neg(e)) ? '-' : /[+-]/.test(tex(e).slice(1)) ? `\\left(${tex(e)}\\right)` : tex(e));
const same1 = (e: El) => isZero(sub(e, ONE));

/** Factored: the form a sign is read from. */
export function pretty(e: El): string {
  if (isZero(e)) return '0';
  const n = factor(e.num), d = factor(e.den);
  // √u·x/u is x/√u.
  for (const x of n.factors) {
    const a = x.p.size === 1 && x.k === 1 ? atomOf(pAtoms(x.p)[0]) : null;
    if (a?.kind !== 'sqrt' || !a.x || pAtoms(a.u!.den).length) continue;
    const rest = divideExactly(e.den, a.u!.num);
    if (!rest) continue;
    const under = factor(rest);
    n.factors = n.factors.filter((y) => y !== x);
    d.factors = [...under.factors, x];
    d.unit = under.unit;
    break;
  }
  const side = (fs: typeof n.factors) => {
    const many = fs.length > 1 || fs.some((x) => x.k > 1);
    return fs.map((x) => { const t = polyTex(x.p); const sum = x.p.size > 1; return `${sum && (many || fs.length > 1) ? `\\left(${t}\\right)` : t}${x.k > 1 ? (sum || /^[a-z]$/.test(t) ? `^{${x.k}}` : `^{${x.k}}`) : ''}`; });
  };
  const simple = (fs: typeof n.factors) => fs.every((x) => x.k === 1 || x.p.size > 1 || /^[a-z]$/.test(polyTex(x.p)));
  if (n.factors.length + d.factors.length < 2 && n.factors.every((x) => x.k === 1) && d.factors.every((x) => x.k === 1) || !simple(n.factors) || !simple(d.factors)) return tex(e);
  const c = { n: n.unit.n * d.unit.d, d: n.unit.d * d.unit.n };
  if (c.d < 0n) { c.n = -c.n; c.d = -c.d; }
  const minus = c.n < 0n, top = minus ? -c.n : c.n;
  const order = (fs: typeof n.factors) => [...fs].sort((a, b) => a.p.size - b.p.size);
  const up = [top === 1n && n.factors.length ? '' : String(top), ...side(order(n.factors))].filter(Boolean);
  const down = [c.d === 1n ? '' : String(c.d), ...side(order(d.factors))].filter(Boolean);
  const glue = (xs: string[]) => xs.reduce((s, x) => (s && /[a-zA-Z]$/.test(s) && /^\\(?:ln|sin|cos)/.test(x) ? `${s} ${x}` : s && /^\d/.test(x) ? `${s} \\cdot ${x}` : s && /\\(?:ln|sin|cos)[^)]*$/.test(s) ? `${x} ${s}` : `${s} ${x}`.trim()), '');
  const topTex = up.length === 1 && n.factors.length === 1 && n.factors[0].p.size > 1 && n.factors[0].k === 1 ? polyTex(n.factors[0].p) : glue(up);
  if (minus && up.length === 1 && n.factors.length === 1 && n.factors[0].p.size === 2 && n.factors[0].k === 1 && down.length) {
    const only = down.length === 1 && d.factors.length === 1 && d.factors[0].p.size > 1 && d.factors[0].k === 1;
    return `\\frac{${polyTex(neg(poly(n.factors[0].p)).num)}}{${only ? polyTex(d.factors[0].p) : glue(down)}}`;
  }
  const bare = up.length === 1 && n.factors.length === 1 && n.factors[0].p.size > 1 && n.factors[0].k === 1;
  if (!down.length) return `${minus ? '-' : ''}${bare && minus ? `\\left(${topTex}\\right)` : topTex}`;
  const downTex = down.length === 1 && d.factors.length === 1 && d.factors[0].p.size > 1 && d.factors[0].k === 1 ? polyTex(d.factors[0].p) : glue(down);
  return `${minus ? '-' : ''}\\frac{${topTex}}{${downTex}}`;
}

/** What part of the plane shows everything found. */
function frame(fs: Array<(x: number) => number>, dots: Dot[], guides: Guide[], D: Part[], keep?: [number, number]): Answer['window'] {
  const xs = [...dots.map((d) => d.x), ...guides.flatMap((g) => (g.kind === 'x' ? [g.x] : [])), ...D.flatMap((d) => [d.a.v, d.b.v]).filter(Number.isFinite), ...(keep ?? [])];
  const finite = D.every((d) => Number.isFinite(d.a.v) && Number.isFinite(d.b.v));
  let lo = xs.length ? Math.min(...xs) : 0, hi = xs.length ? Math.max(...xs) : 0;
  const room = finite ? (hi - lo) * 0.08 : Math.max(2.5, (hi - lo) * 0.6);
  lo -= room; hi += room;
  if (!finite) { lo = Math.min(lo, -1); hi = Math.max(hi, 1); }
  const ys: number[] = [];
  for (const f of fs) for (let i = 0; i <= 200; i++) { const x = lo + ((hi - lo) * i) / 200; if (D.some((d) => x > d.a.v && x < d.b.v)) { const y = f(x); if (Number.isFinite(y)) ys.push(y); } }
  ys.sort((a, b) => a - b);
  const q = (k: number) => (ys.length ? ys[Math.floor(k * (ys.length - 1))] : 0);
  const must = [0, ...dots.map((d) => d.y), ...guides.flatMap((g) => (g.kind === 'line' && g.m === 0 ? [g.b] : []))].filter(Number.isFinite);
  let bottom = Math.min(q(0.12), ...must), top = Math.max(q(0.88), ...must);
  // The interesting part, not where a cubic ends up.
  const [low, high] = [Math.min(...must), Math.max(...must)];
  if (high - low > 1e-6) { const more = Math.max(1.3 * (high - low), 1); bottom = Math.max(bottom, low - more); top = Math.min(top, high + more); }
  const span = Math.max(top - bottom, 0.5);
  bottom -= span * 0.18; top += span * 0.18;
  return { x: [lo, hi], y: [bottom, top] };
}

/* ---------- Signs of a product, inequalities, equations ---------- */

function signTable(ask: Ask, lang: Lang): Answer {
  const m = /^(.*?)(<=|>=|≤|≥|\\le(?:q)?(?![a-z])|\\ge(?:q)?(?![a-z])|<|>|=)(.*)$/s.exec(ask.f.replace(/^\s*(?:[fgh]\s*\(\s*x\s*\)|y)\s*=(?=.*[<>≤≥=]|.*$)/i, ''));
  const op = m ? ({ '≤': '<=', '≥': '>=' } as Record<string, string>)[m[2]] ?? m[2].replace(/^\\leq?$/, '<=').replace(/^\\geq?$/, '>=') : '';
  const src = m ? (m[3].trim() === '0' ? m[1] : `(${m[1]})-(${m[3]})`) : ask.f;
  const w = new Work(lang), s = new Sheet(lang);
  const fn = read(src, 'f', w, ask.from, ask.to);
  const { f, D, raw } = fn;
  const out: Block[] = s.blocks;
  if (fn.notes.length || D !== LINE) out.push({ id: 'domain', title: w.pick('Πού ορίζεται', 'Where it exists'), ok: true, lines: [...fn.notes, `$x \\in ${partsTex(D)}$`] });
  if (m && m[3].trim() !== '0') out.push({ id: 'move', title: w.pick('Όλα στο πρώτο μέλος', 'Everything on one side'), ok: true, lines: [`$${pretty(f)} ${op === '=' ? '=' : OP[op as '>']} 0$`] });
  let result: string | undefined, table: Table | undefined, ends: Try[] | undefined;
  const dots: Dot[] = [];
  if (!hasX(f)) {
    const v = isZero(f) ? 0 : valueOf(f, 0);
    const holds = op === '=' ? v === 0 : op === '>' ? v > 0 : op === '<' ? v < 0 : op === '>=' ? v >= 0 : v <= 0;
    result = op ? (holds ? `x \\in ${partsTex(D)}` : w.pick('\\text{αδύνατη}', '\\text{no solution}')) : tex(f);
    out.push({ id: 'result', title: w.pick('Απάντηση', 'Answer'), ok: true, lines: [`$${result}$`] });
  } else {
    const r = s.add('signs', op === '=' ? 'Λύση' : 'Ρίζες και πρόσημα', op === '=' ? 'Solution' : 'Zeros and signs', (inner) => {
      const got = signs(f, D, inner);
      for (const c of got.cells) for (const x of samples(c.part)) if (c.sign * raw(x) < -1e-9) throw new Cannot('numbers');
      const p = pretty(f);
      if (p !== tex(f)) inner.notes.unshift(`$${tex(f)} = ${p}$`);
      return { lines: got.zeros.length ? [] : [inner.pick('Δεν μηδενίζεται πουθενά.', 'It is never zero.')], out: got, tries: [{ q: op === '=' ? inner.pick('Ποιες είναι οι λύσεις;', 'What are the solutions?') : inner.pick('Για ποια x μηδενίζεται το πρώτο μέλος;', 'For which x is the left side zero?'), want: asPoints(got.zeros) }] };
    });
    if (r) {
      for (const z of r.zeros) dots.push({ x: z.v, y: 0, kind: 'zero', label: z.tex });
      if (op === '=') result = r.zeros.length ? r.zeros.map((z) => `x ${eq(z)} ${z.tex}`).join(`\\ ${w.pick('\\text{ή}', '\\text{or}')}\\ `) : w.pick('\\text{αδύνατη}', '\\text{no solution}');
      else {
        // One row for each factor.
        const pts: Edge[] = [];
        const put = (e: Edge) => { if (!pts.some((p) => close(p.v, e.v))) pts.push(e); };
        for (const d of D) { put(d.a); put(d.b); }
        for (const z of r.zeros) put(shut(z));
        pts.sort((a, b) => a.v - b.v);
        const inside = (i: number) => D.some((d) => d.a.v <= pts[i].v + 1e-12 && d.b.v >= pts[i + 1].v - 1e-12);
        const spot = (i: number) => samples({ a: pts[i], b: pts[i + 1] })[4 % samples({ a: pts[i], b: pts[i + 1] }).length];
        const row = (e: El, name: string): Row => ({ name, at: pts.map((p) => { if (!p.pt) return ''; const v = p.pt.el ? w.try(() => putIn(e, p.pt!.el!)) : null; return v ? (isZero(v) ? '0' : '') : Math.abs(valueOf(e, p.v)) < 1e-7 ? '0' : ''; }), between: pts.slice(1).map((_, i) => (inside(i) ? (valueOf(e, spot(i)) > 0 ? '+' : '-') : 'gap')) });
        const rows: Row[] = [];
        if (pts.length <= 11) {
          const n = factor(f.num), d = factor(f.den);
          const c = Number(n.unit.n) * Number(d.unit.n);
          const parts = [...n.factors, ...d.factors].filter((x) => hasX(poly(x.p)));
          if (parts.length > 1 || parts.some((x) => x.k > 1) || c < 0) {
            if (c < 0) rows.push({ name: String(tex(num({ n: n.unit.n * d.unit.d, d: n.unit.d * d.unit.n }))), at: pts.map(() => ''), between: pts.slice(1).map((_, i) => (inside(i) ? '-' : 'gap')) });
            for (const x of parts) { const base = row(poly(x.p), x.k > 1 ? `\\left(${polyTex(x.p)}\\right)^{${x.k}}` : polyTex(x.p)); rows.push(x.k % 2 ? base : { ...base, between: base.between.map((b) => (b === 'gap' ? b : '+')) }); }
          }
          const total = row(f, 'f(x)');
          rows.push({ ...total, at: pts.map((p, i) => (p.pt && !inDomain(p.v, D) ? '||' : total.at[i])) });
          table = { points: pts.map((p) => (p.pt ? p.pt.tex : p.v > 0 ? '+\\infty' : '-\\infty')), rows };
        }
        if (op) result = (() => { const S = where(f, D, op as '>', new Work(lang)); ends = [{ q: w.pick('Για ποια x αληθεύει;', 'For which x is it true?'), want: asParts(S) }]; return S.length ? `x \\in ${partsTex(S)}` : w.pick('\\text{αδύνατη}', '\\text{no solution}'); })();
      }
      if (result) out.push({ id: 'result', title: w.pick('Απάντηση', 'Answer'), ok: true, lines: [`$${result}$`], ...(ends ? { tries: ends } : {}) });
    }
  }
  return { ok: out.every((b) => b.ok), f: tex(f), blocks: out, table, dots, guides: [], curves: [src], window: frame([raw], dots, [], D), result };
}

/* ---------- Tangent ---------- */

function tangent(ask: Ask, lang: Lang): Answer {
  const w = new Work(lang), s = new Sheet(lang);
  const fn = read(ask.f, 'f', w, ask.from, ask.to);
  const { f, D, raw } = fn;
  const d1 = diff(f), D1 = smooth(f, D, w);
  s.blocks.push({ id: 'derivative', title: w.pick('Παράγωγος', 'Derivative'), ok: true, lines: [...(D === LINE ? [] : [`$D_f = ${partsTex(D)}$`]), `$f'(x) = ${pretty(d1)}$`], tries: [{ q: w.pick('Ποια είναι η $f\'(x)$;', 'What is $f\'(x)$?'), want: asCurve(d1, D1) }] });
  let where_: Pt[] = [];
  if (ask.slope !== undefined) {
    const m = numberPt(ask.slope);
    where_ = s.add('points', 'Σημεία επαφής', 'Points of contact', (i) => { const h = sub(d1, m.el!); if (isZero(h)) throw new Cannot('zero everywhere'); const z = zerosOf(h, D1, i); return { lines: [`$f'(x_0) = ${m.tex}${z.length ? ` \\Leftrightarrow ${z.map((p) => `x_0 ${eq(p)} ${p.tex}`).join(`\\ ${i.pick('\\text{ή}', '\\text{or}')}\\ `)}` : ''}$`, ...(z.length ? [] : [i.pick('Καμία εφαπτομένη με αυτή την κλίση.', 'No tangent has this slope.')])], out: z }; }) ?? [];
  } else if (ask.point) {
    const [p, y] = [numberPt(ask.point[0]), numberPt(ask.point[1])];
    where_ = s.add('points', 'Σημεία επαφής', 'Points of contact', (i) => {
      const h = sub(sub(y.el!, f), mul(d1, sub(p.el!, X())));
      if (isZero(h)) throw new Cannot('zero everywhere');
      i.say(`Η εφαπτομένη στο $x_0$ είναι $y - f(x_0) = f'(x_0)(x - x_0)$ και περνά από το $\\left(${p.tex},\\ ${y.tex}\\right)$:`, `The tangent at $x_0$ is $y - f(x_0) = f'(x_0)(x - x_0)$ and passes through $\\left(${p.tex},\\ ${y.tex}\\right)$:`);
      const z = zerosOf(h, D1, i);
      return { lines: z.length ? [`$${pretty(h).replace(/x/g, 'x_0')} = 0 \\Leftrightarrow ${list(z, i).replace(/x (?==|\\approx)/g, 'x_0 ')}$`] : [i.pick('Από αυτό το σημείο δεν περνά εφαπτομένη.', 'No tangent passes through this point.')], out: z };
    }) ?? [];
  } else {
    const p = numberPt(ask.at ?? '');
    if (!inDomain(p.v, D1)) throw new Cannot('not inside');
    where_ = [p];
  }
  const dots: Dot[] = [], guides: Guide[] = [], results: string[] = [];
  for (const p of where_) {
    s.add('tangent', 'Εξίσωση εφαπτομένης', 'Equation of the tangent', (i) => {
      const y = value(fn, p, i);
      const m = p.el ? putIn(d1, p.el) : null;
      const mv = m ? (isZero(m) ? 0 : valueOf(m, 0)) : valueOf(d1, p.v);
      // The slope against plain numbers.
      const h = 1e-5 * (1 + Math.abs(p.v)), slope = (raw(p.v + h) - raw(p.v - h)) / (2 * h);
      if (Number.isFinite(slope) && Math.abs(slope - mv) > 1e-3 * (1 + Math.abs(mv))) throw new Cannot('numbers');
      dots.push({ x: p.v, y: y.v, kind: 'touch', label: `(${p.tex},\\ ${y.tex})` });
      guides.push({ kind: 'line', m: mv, b: y.v - mv * p.v, what: 'tangent' });
      const lines = [`$x_0 ${eq(p)} ${p.tex}$, $f(x_0) ${eq(y)} ${y.tex}$, $f'(x_0) ${m ? '=' : '\\approx'} ${m ? tex(m) : near(mv, i.lang === 'el', 3)}$`];
      if (m && y.el) {
        const line = add(mul(m, sub(X(), p.el!)), y.el);
        const eqn = `y = ${tex(line)}`;
        results.push(eqn);
        lines.push(`$y - f(x_0) = f'(x_0)(x - x_0) \\Leftrightarrow ${eqn}$`);
      } else { const eqn = `y \\approx ${near(mv, i.lang === 'el', 3)}x ${y.v - mv * p.v < 0 ? '-' : '+'} ${near(Math.abs(y.v - mv * p.v), i.lang === 'el', 3)}`; results.push(eqn); lines.push(`$${eqn}$`); }
      return { lines, out: null, tries: [{ q: i.pick('Ποια είναι η εξίσωση της εφαπτομένης;', 'What is the equation of the tangent?'), want: { kind: 'line', lines: [{ m: mv, b: y.v - mv * p.v }] } }] };
    });
  }
  return { ok: s.blocks.every((b) => b.ok), f: tex(f), blocks: s.blocks, dots, guides, curves: [ask.f], window: frame([raw], dots, [], D), result: results.join(',\\quad ') || undefined };
}

/* ---------- Area ---------- */

function area(ask: Ask, lang: Lang): Answer {
  const w = new Work(lang), s = new Sheet(lang);
  const quiet = new Work(lang);
  const second = ask.g && ask.g.trim() && ask.g.trim() !== '0' ? ask.g : undefined;
  const one = read(ask.f, 'f', quiet, ask.from, ask.to), two = second ? read(second, 'g', quiet, ask.from, ask.to) : null;
  const h = two ? sub(one.f, two.f) : one.f;
  const rawH = (x: number) => one.raw(x) - (two ? two.raw(x) : 0);
  let D = one.D;
  if (two) D = one.D.flatMap((p) => two.D.map((r) => ({ a: p.a.v >= r.a.v ? (close(p.a.v, r.a.v) && !r.a.in ? r.a : p.a) : r.a, b: p.b.v <= r.b.v ? (close(p.b.v, r.b.v) && !r.b.in ? r.b : p.b) : r.b }))).filter((p) => p.b.v > p.a.v);
  const given = ask.from !== undefined && ask.to !== undefined;
  const name = two ? `${tex(one.f)} - ${/^-|[+-]/.test(tex(two.f)) ? `\\left(${tex(two.f)}\\right)` : tex(two.f)}` : tex(one.f);
  if (two) s.blocks.push({ id: 'difference', title: w.pick('Διαφορά', 'Difference'), ok: true, lines: [`$f(x) - g(x) = ${name}${tex(h) === name ? '' : ` = ${tex(h)}`}$`] });
  if (isZero(h)) throw new Cannot('no area');
  const dots: Dot[] = [];
  const r = s.add('signs', 'Πρόσημο στο διάστημα', 'Sign on the interval', (i) => {
    let zone: Part;
    if (given) {
      const [a, b] = [numberPt(ask.from!), numberPt(ask.to!)];
      zone = { a: shut(a), b: shut(b) };
      if (D.length !== 1 || !close(D[0].a.v, a.v) || !close(D[0].b.v, b.v) || !D[0].a.in || !D[0].b.in) throw new Cannot('not continuous');
    } else {
      const z = zerosOf(h, D, i);
      if (z.length < 2) throw new Cannot('no area');
      zone = { a: shut(z[0]), b: shut(z[z.length - 1]) };
      if (!D.some((d) => within(zone.a.v, d) && within(zone.b.v, d))) throw new Cannot('not continuous');
      i.say(`Τα άκρα είναι τα κοινά σημεία: $x ${eq(z[0])} ${z[0].tex}$ και $x ${eq(z[z.length - 1])} ${z[z.length - 1].tex}$.`, `The ends are the common points: $x ${eq(z[0])} ${z[0].tex}$ and $x ${eq(z[z.length - 1])} ${z[z.length - 1].tex}$.`);
    }
    const inner = given ? i : new Work(lang);
    const got = signs(h, [zone], inner);
    for (const c of got.cells) for (const x of samples(c.part)) if (c.sign * rawH(x) < -1e-9) throw new Cannot('numbers');
    const label = two ? 'f(x) - g(x)' : 'f(x)';
    return { lines: got.cells.map((c) => `$${label} ${c.sign > 0 ? '\\ge' : '\\le'} 0$ ${i.pick('στο', 'on')} $${partTex(c.part)}$`), out: { zone, cells: got.cells } };
  });
  let result: string | undefined;
  if (r) {
    const parts = r.cells;
    for (const c of parts) for (const e of [c.part.a, c.part.b]) if (!dots.some((d) => close(d.x, e.v))) dots.push({ x: e.v, y: two ? two.raw(e.v) : 0, kind: 'zero', label: e.pt!.tex });
    // Simpson, on the formula as typed.
    const simpson = (a: number, b: number) => { const n = 4000, k = (b - a) / n; let t = rawH(a) + rawH(b); for (let i = 1; i < n; i++) t += rawH(a + i * k) * (i % 2 ? 4 : 2); return (t * k) / 3; };
    const approx = parts.reduce((t, c) => t + Math.abs(simpson(c.part.a.v, c.part.b.v)), 0);
    s.add('integral', 'Ολοκλήρωμα', 'Integral', (i) => {
      const what = two ? '\\left|f(x)-g(x)\\right|' : '\\left|f(x)\\right|';
      const pieces = parts.map((c) => `${c.sign > 0 ? '' : '-'}\\int_{${c.part.a.pt!.tex}}^{${c.part.b.pt!.tex}} ${/[+-]/.test(tex(h).slice(1)) || tex(h).startsWith('-') ? `\\left(${tex(h)}\\right)` : tex(h)}\\,dx`);
      const lines = [`$E = \\int_{${r.zone.a.pt!.tex}}^{${r.zone.b.pt!.tex}} ${what}\\,dx = ${pieces.join(' ').replace(/ (?=\\int)/g, ' + ')}$`];
      const F = antiderivative(h, (r.zone.a.v + r.zone.b.v) / 2);
      if (!F || parts.some((c) => !c.part.a.pt!.el || !c.part.b.pt!.el)) {
        if (!Number.isFinite(approx)) throw new Cannot('no antiderivative');
        lines.push(F ? i.pick('Κάποιο άκρο είναι γνωστό μόνο κατά προσέγγιση.', 'An end is only known approximately.') : WHY['no antiderivative'][lang === 'el' ? 0 : 1], `$E \\approx ${near(approx, lang === 'el', 3)}$`);
        result = `E \\approx ${near(approx, lang === 'el', 3)}`;
        return { lines, out: null };
      }
      lines.push(`${i.pick('Αρχική', 'Antiderivative')}: $F(x) = ${tex(F)}$`);
      let E: El = ZERO;
      for (const c of parts) {
        const [a, b] = [putIn(F, c.part.a.pt!.el!), putIn(F, c.part.b.pt!.el!)];
        const v = sub(b, a);
        lines.push(`$F\\left(${c.part.b.pt!.tex}\\right) - F\\left(${c.part.a.pt!.tex}\\right) = ${tex(v)}$`);
        E = add(E, c.sign > 0 ? v : neg(v));
      }
      const v = valueOf(E, 0);
      if (Math.abs(v - approx) > 1e-3 * (1 + approx)) throw new Cannot('numbers');
      result = `E = ${tex(E)}`;
      lines.push(`$${result}${rough({ v, el: E, tex: tex(E) }, i, 3)}$ ${i.pick('τετραγωνικές μονάδες', 'square units')}`);
      return { lines, out: null, tries: [{ q: i.pick('Πόσο είναι το εμβαδόν;', 'How much is the area?'), want: { kind: 'value', v } }] };
    });
  }
  const raws = two ? [one.raw, two.raw] : [one.raw];
  const win = r ? frame(raws, dots, [], [{ a: r.zone.a, b: r.zone.b }]) : frame(raws, [], [], D);
  return { ok: s.blocks.every((b) => b.ok), f: tex(one.f), blocks: s.blocks, dots, guides: [], curves: second ? [ask.f, second] : [ask.f], fill: r ? { from: r.zone.a.v, to: r.zone.b.v } : undefined, window: win, result };
}

/* ---------- Limit ---------- */

function limitOf(ask: Ask, lang: Lang): Answer {
  const w = new Work(lang), s = new Sheet(lang);
  const to = (ask.at ?? '').trim(), far = isFar(to);
  const one = /^(.*?)([+-])$/.exec(to);
  const side = !far && one && one[1].trim() ? (one[2] === '+' ? 1 : -1) : 0;
  // No study interval for a limit: ημx/x at 0 or at infinity.
  const fnode = parseMathSafe(ask.f);
  const f = fromNode(fnode);
  const raw = (x: number) => numberOf(fnode, x);
  let result: string | undefined;
  const p = far ? null : numberPt(side ? one![1] : to);
  const exists = (sgn: 1 | -1) => [1e-2, 1e-3, 1e-4].every((h) => Number.isFinite(raw(p!.v + sgn * h)));
  s.add('limit', 'Όριο', 'Limit', (i) => {
    const one_ = (sgn: 1 | -1) => limit(f, far ? far * Infinity : p!.el!, sgn, i);
    const lines: string[] = [];
    let got: Lim | undefined;
    if (far) { const l = got = one_(far > 0 ? -1 : 1); result = `\\lim_{x \\to ${far > 0 ? '+' : '-'}\\infty} f(x) = ${limTex(l)}`; }
    else if (side) { if (!exists(side)) throw new Cannot('not inside'); result = `\\lim_{x \\to ${p!.tex}^{${side > 0 ? '+' : '-'}}} f(x) = ${limTex(got = one_(side))}`; }
    else {
      const sides = ([1, -1] as const).filter(exists);
      if (!sides.length) throw new Cannot('not inside');
      const ls = sides.map((x) => one_(x));
      const agree = ls.length === 1 || (ls[0].k === 'inf' ? ls[1].k === 'inf' && ls[0].s === ls[1].s : ls[1].k === 'num' && isZero(sub(ls[0].el, ls[1].el)));
      if (!agree) { sides.forEach((x, k) => lines.push(`$\\lim_{x \\to ${p!.tex}^{${x > 0 ? '+' : '-'}}} f(x) = ${limTex(ls[k])}$`)); lines.push(i.pick('Τα πλευρικά όρια διαφέρουν: το όριο δεν υπάρχει.', 'The one-sided limits differ: the limit does not exist.')); return { lines, out: null }; }
      result = `\\lim_{x \\to ${p!.tex}} f(x) = ${limTex(got = ls[0])}`;
    }
    lines.push(`$${result}$`);
    return { lines, out: null, ...(got ? { tries: [{ q: i.pick('Πόσο είναι το όριο;', 'What is the limit?'), want: { kind: 'value' as const, v: limNum(got) } }] } : {}) };
  });
  const c = p ? p.v : 0;
  const win = frame([raw], [], [], [far ? { a: far > 0 ? { v: 0.1, pt: null, in: false } : { v: -20, pt: null, in: false }, b: far > 0 ? { v: 20, pt: null, in: false } : { v: -0.1, pt: null, in: false } } : { a: { v: c - 4, pt: null, in: false }, b: { v: c + 4, pt: null, in: false } }]);
  return { ok: s.blocks.every((b) => b.ok), f: tex(f), blocks: s.blocks, dots: [], guides: [], curves: [ask.f], window: win, result };
}
function parseMathSafe(src: string): Node {
  let n: Node;
  try { n = parseMath(src.replace(/^\s*(?:[fghy]\s*(?:\(\s*x\s*\))?|y)\s*=/i, '')); } catch { throw new Cannot('read'); }
  const l = [...variablesIn(n)].find((v) => v.toLowerCase() !== 'x');
  if (l) throw new Cannot(`letter ${l}`);
  return n;
}

/** The answer, with its steps. Never throws: `trouble` says in words why there is none. */
export function solveMaths(ask: Ask, lang: Lang): Answer {
  try {
    return fresh(() => {
      const a = { study, signs: signTable, tangent, area, limit: limitOf }[ask.what](ask, lang);
      if (!late()) return a;
      // The sections that were ready in time stay. What was put together from them afterwards does not.
      const blocks = a.blocks.filter((b) => b.id !== 'result');
      if (blocks.every((b) => b.ok)) blocks.push({ id: 'time', title: lang === 'el' ? 'Συνέχεια' : 'The rest', ok: false, lines: [reason(new Beyond('time'), lang)] });
      return { ...a, ok: false, blocks, result: undefined, table: undefined };
    }, 4000, true);
  } catch (e) {
    return { ok: false, f: '', blocks: [], dots: [], guides: [], curves: [], window: { x: [-5, 5], y: [-5, 5] }, trouble: reason(e, lang) };
  }
}

const COMPARE = /<=|>=|≤|≥|<|>|=/;
const bare = (s: string) => s.replace(/^\s*(?:[fghy]\s*\(\s*x\s*\)|y)\s*=/i, '');
/** A formula of x that the studio can read; for an inequality, both its sides. */
export function readable(src: string, task: Ask['what']): boolean {
  const sides = task === 'signs' ? bare(src).split(COMPARE) : [bare(src)];
  return sides.length <= 2 && sides.every((s) => s.trim() && graphOf(s) !== null);
}
