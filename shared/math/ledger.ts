import { compareMath, normalizeMath, parseMath, variablesIn, type Node } from './equivalence';
import { bare, fill, inSI, near, numbersIn, plainNumber, putIn, rounded } from './numbers';
import type { StepCheck, StepLine, StepStatus } from './steps';
import { numberOf } from './study';
import { unitDoubt } from './unitCheck';
import { over } from './exact';

/**
 * Reads the solution of a physics or chemistry exercise: several formulas side by side, not one that is
 * transformed from the first line to the last. Every formula and every value found so far is kept, and a
 * line is compared with the one it comes from. A formula seen for the first time is said to be new, not wrong.
 *
 * «Wrong» needs evidence: sums that do not come out, a value that does not satisfy the line it comes from, or
 * the same letters put together in another way. Where a line has two readings (PV/RT), both must be wrong.
 */

export interface Tools {
  lang: 'el' | 'en';
  /** The words before the mathematics go. */
  strip: (s: string) => string;
  prose: (s: string) => boolean;
  /** The slip that turns the first expression into the second. */
  named: (a: string, b: string) => string | null;
  /** The same check for one unknown, called x. */
  again: (text: string) => StepCheck;
}
interface Row { line: number; text: string }
/** l = r, with its names. `v`: the value, when it says what one letter is. */
interface Rel { l: string; r: string; names: Set<string>; row: number }

const safe = <T,>(work: () => T): T | null => { try { return work(); } catch (e) { if (e instanceof TypeError) throw e; return null; } };
const num = (v: number): Node => { const s = BigInt(Math.round(v * 1e6)); return { k: 'num', n: s, d: 1000000n }; };

/* ---------- Names ---------- */

const CAPS: Record<string, string> = { Delta: 'Δ', Sigma: 'Σ', Omega: 'Ω', Phi: 'Φ', Theta: 'Θ', Lambda: 'Λ', Pi: 'Π', sum: 'Σ', upsilon: 'υ', eta: 'η', varphi: 'φ', epsilon: 'ε', varepsilon: 'ε', sigma: 'σ', chi: 'χ', zeta: 'ζ', xi: 'ξ', psi: 'ψ', vartheta: 'θ', varrho: 'ρ', max: 'max', min: 'min', ell: 'l' };
const FN = /^(?:arcsin|arccos|arctan|sqrt|sin|cos|tan|cot|ημ|συν|εφ|σφ|abs|exp|ln|log)/i;
const INDEX = /^[A-Zα-ωa-z](?:ολ|ολικ\p{L}*|αρχ|αρχικ\p{L}*|τελ|τελικ\p{L}*|ελ|εν|εξ|επ|κιν|δυν|μηχ|θερμ|βαρ|τρ|τριβ|αντ|αντιδρ\p{L}*|πρ|προ[ιϊ]\p{L}*|γων|στ|στρ|στροφ|μετ|μεταφ|κεντρ?|ηλ|μαγ|επαν|απ|υπ|ισοδ|δεξ|αρ|max|min|cm|κ)$/u;
/** vA, mB: the body A, not an area or a field. */
const BODY = /^(?:[mvυfTtxFQqpaα][ABΑΒΓ]|fs|ρν|[vυ][xy])$/u;
const CHEM = /^(?:pH|pOH|pK[abw]|Mr|Ar|K[abwcp]|Vm|Ea|W[A-ZΑ-Ω]\p{L}?)$/u;
/** Kαρχ, ΔHαντ: letters that look like a word. */
export const isQuantity = (t: string) => INDEX.test(t) || /^[A-Za-z][α-ωά-ώ]{3,}$/u.test(t) || /^[ΔΣ]{1,2}[A-Z]\p{L}{0,6}$/u.test(t);
/** Two quantities side by side, also when they are alone on their side. */
const PRODUCT = /^(?:m[aαgυvc]|mg[hHRlLsdx]|m[υv][Rrl]|[PpΡ]V|nR[TΤ]|n?RT|[IΙ]R|[PpFVυvIΙλωαag]t|F[sdxRrlL]|[kDK][xΑA]|q[VEυv]|q[υv]B|B[υv][lLd]|BI[lLd]|I[lL]|λf|ω[RrAt]|[cC]V|I[ωα]|ρg[hH]?|ρV|mc|h[fν]|TR|[2-9])$/u;

/** A chemical equation: C + O2 → CO2. It is no step. */
const SUBSTANCE = '(?:\\d+(?:\\/\\d+)?|½)?\\s*(?:\\\\(?:text|mathrm|ce)\\s*\\{)?[A-ZΑ-Ω][A-Za-zΑ-Ω\\d₀-₉()_{}^]*[⁰-⁹¹²³⁺⁻+-]*\\}?(?:\\s*\\((?:s|g|l|aq)\\))?';
const SIDE = `${SUBSTANCE}(?:\\s*\\+\\s*(?:${SUBSTANCE}|e⁻|e\\^-|θερμότητα))*`;
export const REACTION = new RegExp(`^(?:[^:=]{0,40}:\\s*)?${SIDE}\\s*(?:→|⟶|⇌|⇄|⇆|<?-+>|\\\\(?:long)?rightarrow|\\\\rightleftharpoons|\\\\to(?![a-z]))\\s*${SIDE}(?=\\s*(?:$|[,;.(]))`, 'u');

/** One letter with an index for every quantity, so that Rολ, ΔH, pH and [H3O+] are not products of letters. */
class Names {
  private known = new Map<string, string>();
  readonly shown = new Map<string, string>();
  readonly alone = new Set<string>();
  alias(key: string, shown = key): string {
    let a = this.known.get(key);
    if (!a) { a = `${/^\p{L}/u.test(key) ? key[0] : 'c'}_n${this.known.size + 1}`; this.known.set(key, a); this.shown.set(a.replace('_', ''), shown); }
    return a;
  }
  /** Rolls the names in a text that has no LaTeX left. */
  put(s: string): string {
    return s.replace(/(\p{L}_n\d+)|(\p{L}+)(_[\p{L}\p{N}]+|\d+)?/gu, (_m, done: string | undefined, run: string, at: string | undefined, from: number, all: string) => {
      if (done) return done;
      // m1υ1 is m1 times υ1.
      const gap = at && /\p{L}/u.test(all[from + run.length + at.length] ?? '') ? ' ' : '';
      let out = '', rest = run;
      const index = at?.replace('_', '') ?? '';
      while (rest) {
        const fn = FN.exec(rest);
        // log_3(8): the base stays low.
        if (fn && fn[0] === 'log' && fn[0] === rest && /^_\d+$/.test(at ?? '')) return `${out} log${at} `;
        if (fn) { out += ` ${fn[0]}`; rest = rest.slice(fn[0].length); if (rest || index) out += ' '; continue; }
        // ΑΔ is a side of a figure, not Α and a change.
        const inner = /^[Α-Ω]Δ$/u.test(rest) ? -1 : /(?<=.)(?:ημ|συν|εφ|Σ|(?<!Σ)Δ)/u.exec(rest)?.index ?? -1;
        const piece = inner > 0 ? rest.slice(0, inner) : rest, last = piece.length === rest.length;
        const key = last ? piece + index : piece;
        if (/^[ΔΣ]\p{L}/u.test(piece) || /^[Α-Ω]Δ$/u.test(piece) || INDEX.test(piece) || CHEM.test(piece) || BODY.test(piece) || /^[A-Za-z][α-ωά-ώ]{4,}$/u.test(piece) || (piece.length > 1 && this.alone.has(piece + (last ? index : '')))) out += this.alias(key);
        else {
          const ls = [...piece];
          out += ls.map((c, i) => (i === ls.length - 1 && last && index ? this.alias(c + index) : c === 'x' ? this.alias('x') : c)).join('');
        }
        rest = rest.slice(piece.length);
        if (!rest) return out + gap;
      }
      return out + (index && !out.endsWith(index) ? index : '') + gap;
    }).replace(/(?<![\p{L}_])e(?![\p{L}_^]|\s*\^)/gu, () => this.alias('e'));
  }
}
/** The sine of one letter. */
const ANGLE = /(sin|cos|tan|cot|ημ|συν|εφ|σφ)\s*(?:\(\s*(\p{L}(?:_n\d+|\d+)?)\s*\)|(\p{L}(?:_n\d+|\d+)?)(?![\p{L}\p{N}_]))/gu;
const SPECIES = /(Δ\s*)?\[\s*([A-ZΑ-Ω][\p{L}\d]*(?:\([\p{L}\d]+\)\d*)?\d*[+-]?)\s*\](_?0|_?[1-4](?![\d.,]))?/gu;
/** n(H2), V(HCl), n(γλυκ): the amount of one substance. */
const AMOUNT = /(?<![\p{L}\d])([nmVcCMN])_?\s*\(\s*((?:(?:H|He|Li|C|N|O|F|Na|Mg|Al|Si|P|S|Cl|K|Ca|Cr|Mn|Fe|Ni|Cu|Zn|Br|Ag|Sn|I|Ba|Hg|Pb|A|B|X|R|Γ|Δ|Α|Β)[a-z]?\d*|\(|\)\d*){1,14}[⁰-⁹¹²³⁺⁻+-]*|\p{Ll}{3,}\.?)\s*\)(?:_?\{?(αρχ|τελ|αντ|αντιδρ|παρ|ολ|περ|κορ|XI|ΧΙ)\p{Ll}*\.?\}?)?/gu;
function latex(s: string): string {
  return s.replace(/\\ /g, ' ').replace(/€|(?<!\p{L})(?:ευρώ|euros?)(?!\p{L})/gu, ' ').replace(/(^|[=(])\s*\+(?=\s*[\d\p{L}])/gu, '$1').replace(/\\(?:text|mathrm|rm|operatorname)\s*\{\s*([^{}]*?)\s*\}/g, (m, t: string, at: number) => (/\d\s*(?:\\[,;: ])?\s*$/.test(s.slice(0, at)) ? m : t))
    .replace(/\\([A-Za-z]+)/g, (m, n: string) => CAPS[n] ?? m).replace(/\^\s*\{?\s*(?:\\circ|°|ο(?=[\s)}]|$))\s*\}?|°/g, ' ')
    .replace(/\[([^[\]]{1,24})\]/g, (m, t: string) => (!/[A-ZΑ-Ω]/.test(t) ? m : `[${t.replace(/[_^{}\s]/g, '').replace(/⁺/g, '+').replace(/⁻/g, '-').replace(/[₀-₉⁰-⁹¹²³]/g, (d) => d.normalize('NFKC'))}]`));
}

/* ---------- Values ---------- */

/** ημ30 means degrees; ημ(π/6) does not. */
const degrees = (n: Node): Node => {
  if (n.k === 'bin') return { ...n, a: degrees(n.a), b: degrees(n.b) };
  if (n.k === 'neg') return { ...n, a: degrees(n.a) };
  if (n.k !== 'fn') return n;
  const has = (q: Node): boolean => q.k === 'const' || (q.k === 'bin' ? has(q.a) || has(q.b) : q.k === 'neg' || q.k === 'fn' ? has(q.a) : false);
  return /^(?:sin|cos|tan|cot)$/.test(n.name) && plainNumber(n.a) && !has(n.a) ? { ...n, a: { k: 'bin', op: '/', a: { k: 'bin', op: '*', a: n.a, b: { k: 'const', name: 'pi' } }, b: { k: 'num', n: 180n, d: 1n } } } : { ...n, a: degrees(n.a) };
};
const readings = (s: string): Node[] => { const n = safe(() => parseMath(s)); if (!n) return []; const d = degrees(n); return JSON.stringify(d, big) === JSON.stringify(n, big) ? [n] : [d, n]; };
const big = (_k: string, v: unknown) => (typeof v === 'bigint' ? String(v) : v);
type Same = 'same' | 'rounded' | 'whole' | 'no' | 'unsure';
const GOOD = new Set<Same>(['same', 'rounded', 'whole']);

/** A thousand, 3.6 or 60: what a change of units can put between two numbers. */
const byUnits = (k: number): boolean => k > 0 && [1, 3.6, 60, 3600, 1.6].some((f) => [k * f, k / f].some((q) => Math.abs(Math.log10(q) - Math.round(Math.log10(q))) < 0.01 && (f > 1 || Math.abs(Math.log10(q)) > 0.5)));
/** One side as written: without its units, and with them turned into the basic ones. */
interface Side { s: string; si: string; units: boolean; scaled: boolean; unit?: string }
function sameNumber(a: Side, b: Side, about: boolean): Same {
  let best: Same = 'no';
  const rank: Same[] = ['no', 'unsure', 'whole', 'rounded', 'same'];
  const see = (x: Same) => { if (rank.indexOf(x) > rank.indexOf(best)) best = x; };
  const one = (p: string, q: string, text: string): Same => {
    let r: Same = 'no';
    for (const x of readings(p)) for (const y of readings(q)) {
      const k = rounded(x, y, text), [u, v] = [numberOf(x, 0), numberOf(y, 0)];
      if (k !== 'no') r = k === 'same' || r === 'no' ? k : r;
      // A rounded number inside the sums, or «about».
      else if (r === 'no' && Math.abs(u - v) <= (about ? 0.05 : /[.,]\d/.test(q) && !/^[\d.]+$/.test(q.trim()) ? 0.006 : 0) * Math.max(Math.abs(u), Math.abs(v))) r = 'rounded';
      if (!Number.isFinite(u) || !Number.isFinite(v)) see('unsure');
    }
    return r;
  };
  const plain = one(a.s, b.s, b.s);
  if (!a.scaled && !b.scaled) { see(plain); return best; }
  // 3,98·10^-3 kg against g: the digits of the rounded number are those before the unit.
  const [u, v] = [safe(() => numberOf(parseMath(a.si), 0)), safe(() => numberOf(parseMath(b.si), 0))];
  if (u !== null && v !== null && near(u, v)) return 'same';
  // 30000 W = 3 kW: both units are written, so nothing explains the difference.
  if (u && v && a.unit && a.unit === b.unit && Math.abs(u - v) > 0.05 * Math.abs(u)) return 'no';
  if (GOOD.has(plain) && !(a.units && b.units)) return plain;
  if (u !== null && v !== null && Math.abs(u - v) <= 0.006 * Math.max(Math.abs(u), Math.abs(v))) return 'rounded';
  const [x, y] = [a.s, b.s].map((s) => safe(() => numberOf(degrees(parseMath(s)), 0)));
  return GOOD.has(plain) || x === null || y === null || !x || !y || byUnits(x / y) ? 'unsure' : 'no';
}

/** How large the terms of the two sides are, so that 0 = 20 − 5t has a measure. */
/** The size of (x − 1)(2x² − x − 1) by what its factors are made of, not by a value that is 0 at a root. */
const sized = (n: Node, x: number): number => {
  if (n.k === 'neg') return sized(n.a, x);
  if (n.k === 'bin' && n.op === '*') return sized(n.a, x) * sized(n.b, x);
  if (n.k === 'bin' && (n.op === '+' || n.op === '-')) return Math.max(sized(n.a, x), sized(n.b, x));
  return Math.abs(numberOf(n, x));
};
const scale = (l: Node, r: Node) => { const ts = [...terms(l), ...terms(r)]; return (x: number) => Math.max(...ts.map((t) => sized(t.n, x)), 1e-300); };
/** Where l = r holds for the only letter in it, from very small to very large numbers. */
function rootsOf(r: { l: string; r: string }): number[] {
  const [l, m] = [r.l, r.r].map((s) => degrees(parseMath(s)));
  const h = (x: number) => numberOf(l, x) - numberOf(m, x), out: number[] = [];
  const size = scale(l, m);
  const add = (x: number) => { if (!out.some((q) => near(q, x))) out.push(x); };
  if (h(0) === 0) add(0);
  for (const s of [1, -1]) for (let k = -160; k < 160; k++) {
    let [p, q] = [s * 10 ** (k / 8) * 1.013, s * 10 ** ((k + 1) / 8) * 1.013], u = h(p);
    if (!(u * h(q) <= 0)) continue;
    for (let i = 0; i < 80; i++) { const c = (p + q) / 2, v = h(c); if (u * v <= 0) q = c; else { p = c; u = v; } }
    if (Math.abs(h(p)) <= 1e-7 * size(p)) add(p);
  }
  // A root close to another one, or to a value that is not allowed: 8 = 2x/(1 − x).
  for (const s of [1, -1]) for (let k = -96; k < 144; k++) {
    let [p, q] = [s * 10 ** (k / 48) * 1.0131, s * 10 ** ((k + 1) / 48) * 1.0131], u = h(p);
    if (!(u * h(q) <= 0) || out.some((x) => x >= Math.min(p, q) && x <= Math.max(p, q))) continue;
    for (let i = 0; i < 60; i++) { const c = (p + q) / 2, v = h(c); if (u * v <= 0) q = c; else { p = c; u = v; } }
    if (Math.abs(h(p)) <= 1e-7 * size(p)) add(p);
  }
  return out;
}
const residual = (r: { l: string; r: string }, x: number): number => { const [l, m] = [r.l, r.r].map((s) => degrees(parseMath(s))); return Math.abs(numberOf(l, x) - numberOf(m, x)) / scale(l, m)(x); };

/* ---------- The same letters, put together in another way ---------- */

const B = (op: '+' | '-' | '*' | '/' | '^', a: Node, b: Node): Node => ({ k: 'bin', op, a, b });
const at = (n: Node, by: Map<string, number>): number => numberOf(fill(n, new Map([...by].map(([k, v]) => [k, num(v)]))), 0);
const POINTS = [[1.31, 0.47], [2.17, 0.83], [3.7, 0.29]] as const;
const point = (names: string[], i: number) => new Map(names.map((v, j) => [v, POINTS[i][0] + ((j * 7) % 5) * POINTS[i][1] + j * 0.113]));

/** Powers and factor of l = r when it is a product: 1 = c · Π xᵢ^eᵢ. */
function product(l: Node, r: Node, names: string[]): { e: number[]; c: number } | null {
  const g = (by: Map<string, number>) => { const [a, b] = [at(l, by), at(r, by)]; return Math.log(Math.abs(a)) - Math.log(Math.abs(b)); };
  const [p, q] = [point(names, 0), point(names, 1)];
  const slope = (by: Map<string, number>, v: string, k: number) => (g(new Map([...by, [v, by.get(v)! * k]])) - g(by)) / Math.log(k);
  const e = names.map((v) => slope(p, v, 2));
  if (!e.every((x, i) => Number.isFinite(x) && Math.abs(x - slope(q, names[i], 3)) < 1e-6)) return null;
  return { e, c: g(p) - names.reduce((s, v, i) => s + e[i] * Math.log(p.get(v)!), 0) };
}
function terms(n: Node, sign = 1): Array<{ s: number; n: Node }> {
  if (n.k === 'bin' && (n.op === '+' || n.op === '-')) return [...terms(n.a, sign), ...terms(n.b, n.op === '+' ? sign : -sign)];
  return n.k === 'neg' ? terms(n.a, -sign) : [{ s: sign, n }];
}
/** Every tree where one sum has lost one of its two terms: c − x → c. */
function lighter(n: Node): Node[] {
  if (n.k === 'neg' || n.k === 'fn') return lighter(n.a).map((a) => ({ ...n, a }));
  if (n.k !== 'bin') return [];
  return [...(n.op === '+' || n.op === '-' ? [n.a] : []), ...lighter(n.a).map((a) => ({ ...n, a })), ...lighter(n.b).map((b) => ({ ...n, b }))];
}
/** l − r as a sum of products of letters, times one product: which are on the left, and what is in front of each. */
function sums(l: Node, r: Node): { left: Set<string>; whole: Map<string, number> } {
  type P = Map<string, { c: number; m: Map<string, number> }>;
  const key = (m: Map<string, number>) => [...m].filter(([, e]) => e).sort(([a], [b]) => (a < b ? -1 : 1)).map(([v, e]) => `${v}^${e}`).join('*');
  const of = (ts: Array<{ c: number; m: Map<string, number> }>): P => { const p: P = new Map(); for (const t of ts) { const k = key(t.m), c = (p.get(k)?.c ?? 0) + t.c; if (Math.abs(c) < 1e-12) p.delete(k); else p.set(k, { c, m: t.m }); } if (p.size > 40) throw new Error('size'); return p; };
  const times = (a: P, b: P, s = 1): P => of([...a.values()].flatMap((x) => [...b.values()].map((y) => { const m = new Map(x.m); for (const [v, e] of y.m) m.set(v, (m.get(v) ?? 0) + s * e); return { c: s > 0 ? x.c * y.c : x.c / y.c, m }; })));
  const go = (n: Node): P => {
    if (plainNumber(n)) return of([{ c: numberOf(n, 0), m: new Map() }]);
    if (n.k === 'var') return of([{ c: 1, m: new Map([[n.name, 1]]) }]);
    if (n.k === 'neg') return of([...go(n.a).values()].map((t) => ({ ...t, c: -t.c })));
    if (n.k !== 'bin') throw new Error('kind');
    const a = go(n.a), b = go(n.b);
    if (n.op === '+' || n.op === '-') return of([...a.values(), ...[...b.values()].map((t) => ({ ...t, c: n.op === '+' ? t.c : -t.c }))]);
    if (n.op === '*') return times(a, b);
    if (n.op === '/') { if (b.size !== 1) throw new Error('sum below'); return times(a, b, -1); }
    const k = plainNumber(n.b) ? numberOf(n.b, 0) : NaN;
    if (!Number.isInteger(k) || k < 0 || k > 4) throw new Error('power');
    let out = of([{ c: 1, m: new Map() }]);
    for (let i = 0; i < k; i++) out = times(out, a);
    return out;
  };
  const [a, b] = [go(l), go(r)], all = [...a.values(), ...[...b.values()].map((t) => ({ ...t, c: -t.c }))];
  const least = new Map<string, number>();
  for (const v of new Set(all.flatMap((t) => [...t.m.keys()]))) least.set(v, Math.min(...all.map((t) => t.m.get(v) ?? 0)));
  const bare = (m: Map<string, number>) => new Map([...least].map(([v, e]) => [v, (m.get(v) ?? 0) - e]));
  return { left: new Set([...a.values()].map((t) => key(bare(t.m)))), whole: new Map([...of(all.map((t) => ({ c: t.c, m: bare(t.m) }))).entries()].map(([k, t]) => [k, t.c])) };
}
const agree = (a: Node, b: Node, names: string[]) => POINTS.every((_, i) => near(at(a, point(names, i)), at(b, point(names, i))));

/** l = r and p = q say the same: the differences of their sides are the same, up to the sign. */
const compareRel = (l: Node, r: Node, p: Node, q: Node, all: string[]) => { const names = [...new Set(all)], [a, b] = [B('-', l, r), B('-', p, q)]; return POINTS.some((_, i) => Math.abs(at(a, point(names, i))) > 1e-6) && (agree(a, b, names) || agree(a, { k: 'neg', a: b }, names)); };

/* ---------- The solution ---------- */

export function checkLedger(given: Row[], tools: Tools): StepCheck {
  // R = V/I = 12/3 = 4, alone: every part of it is a step.
  const parts = given.length === 1 && !/[,;:]\s/.test(given[0].text) ? given[0].text.split('=') : [];
  const rows = parts.length > 2 && parts.every((p) => p.trim()) ? [{ ...given[0], text: `${parts[0].trim()} = ${parts[1].trim()}` }, ...parts.slice(2).map((p) => ({ ...given[0], text: `= ${p.trim()}` }))] : given;
  const L = (el: string, en: string) => (tools.lang === 'el' ? el : en);
  const lines: StepLine[] = [];
  const out: StepCheck = { lines, first: null, end: 'unknown', what: 'formula' };
  const until = Date.now() + 5000;
  const SAY = {
    numbers: L('Εδώ μπήκαν αριθμοί στη θέση των γραμμάτων: δείτε ότι είναι οι σωστοί. Από εδώ και κάτω ελέγχονται οι πράξεις.', 'Numbers have taken the place of letters here: see that they are the right ones. From here on the sums are checked.'),
    head: L('Μπήκαν αριθμοί και μαζί έγιναν πράξεις από μνήμης, οπότε δεν μπορώ να ελέγξω αυτή τη γραμμή με βεβαιότητα.', 'Numbers were put in and sums were done in the head at once, so I cannot check this line with certainty.'),
    fresh: L('Νέος τύπος: δεν προκύπτει από τους προηγούμενους. Δείτε ότι είναι ο σωστός για την άσκηση.', 'A new formula: it does not come from the ones before. See that it is the right one for the exercise.'),
    rounded: L('Σωστό με στρογγυλοποίηση.', 'Right, rounded.'),
    whole: L('Σωστό μόνο με στρογγυλοποίηση σε ακέραιο.', 'Right only when rounded to a whole number.'),
    cant: L('Δεν μπορώ να ελέγξω αυτή τη γραμμή με βεβαιότητα.', 'I cannot check this line with certainty.'),
    units: L('Οι μονάδες δεν είναι όλες οι βασικές του SI, και γι’ αυτό δεν μπορώ να ελέγξω τον αριθμό.', 'Not all the units are the basic SI ones, so I cannot check the number.'),
    sums: L('Οι πράξεις μέσα στη γραμμή δεν συμφωνούν μεταξύ τους.', 'The sums inside this line do not agree with each other.'),
    unequal: L('Αυτή η γραμμή δεν είναι ίση με την προηγούμενη.', 'This line is not equal to the one before.'),
    carried: (name: string, was: string) => L(`Πιο πάνω βρήκατε $${name}=${was}$. Εδώ μπήκε άλλος αριθμός: δείτε ποιος είναι ο σωστός.`, `Above you found $${name}=${was}$. Another number was put in here: see which one is right.`),
    unit: (name: string, unit: string, right?: string) => L(`Η μονάδα ${unit} δεν ταιριάζει στο $${name}$${right ? `, που μετριέται σε ${right}` : ''}. Δείτε τη μονάδα και τον τύπο.`, `The unit ${unit} does not suit $${name}$${right ? `, which is measured in ${right}` : ''}. Look at the unit and the formula.`),
    follows: L('Αυτός ο τύπος δεν προκύπτει από τον αρχικό.', 'This formula does not follow from the first one.'),
    turned: L('Άλλαξε το πρόσημο ενός όρου. Σωστό, αν τώρα γράφετε μέτρα και το μέγεθος έχει αντίθετη φορά: γράψτε το.', 'The sign of a term changed. Right, if you now write sizes and the quantity points the other way: say so.'),
    moved: L('Όταν ένας όρος αλλάζει μέλος, αλλάζει πρόσημο.', 'A term that goes to the other side changes its sign.'),
    front: L('Τα γράμματα ταιριάζουν με τους προηγούμενους τύπους, αλλά ο αριθμός μπροστά βγαίνει διαφορετικός. Ξαναδείτε τον.', 'The letters fit the formulas before, but the number in front comes out different. Look at it again.'),
    positive: L('Κρατήθηκε μόνο η θετική τιμή. Σωστό, αν το μέγεθος είναι θετικό: γράψτε το.', 'Only the positive value was kept. Right, if the quantity is positive: say so.'),
  };
  type Verdict = { status: StepStatus; say?: string; slip?: string; right?: string };
  const names = new Names();
  /** `pm`: written with ±. */
  type Found = Rel & { side: [Side, Side]; value: boolean; pm: boolean };
  const past: Found[] = [];
  const fine = (say?: string): Verdict => ({ status: out.first !== null ? 'follows' : 'ok', ...(say ? { say } : {}) });
  const put = (r: Row, v: Verdict) => {
    lines.push({ ...r, ...Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined)) } as StepLine);
    if (v.status === 'wrong' && out.first === null) out.first = r.line;
  };

  /* ----- Reading ----- */
  const shape = (raw: string) => latex(raw).replace(SPECIES, (_m, d: string | undefined, x: string, i: string | undefined) => ` ${names.alias(`${d ? 'Δ' : ''}[${x}]${i ?? ''}`)} `).replace(AMOUNT, (m, q: string, x: string, i: string | undefined) => (/^[A-Z]$/.test(x) && !/[ABX]/.test(x) ? m : ` ${names.alias(`${q}(${x})${i ?? ''}`)} `)).replace(/(\d+(?:[.,]\d+)?)\s*\\?%/g, '($1/100)');
  /** «Κόστος = 2,2 · 0,15»: the word is the name of a quantity. */
  const named = (t: string) => t.replace(/^((?:[\p{L}]+\s+)*?)(\p{L}{4,})\s*(?=[=≈])/u, (m, before: string, w: string) => (!tools.prose(w) || /^(?:οπότε|δηλαδή|επομένως|συνεπώς|λοιπόν|ισχύει|έχουμε|τελικά|άρα|hence|therefore|thus|then|finally)$/iu.test(w) ? m : `${before}${names.alias(w)} `));
  /** v = 4 ή v = −4: the values of one letter. */
  const either: boolean[] = [];
  /** x = 1, x = 2, x = −3: a list of values. */
  const listed: boolean[] = [];
  const claims = rows.map((r) => {
    let t = tools.strip(named(r.text.replace(/(?<![\p{L}\d])(\p{L})_?\{?1\s*,\s*2\}?(?=\s*=)/gu, '$1').replace(REACTION, '').replace(/^\s*[,;.]\s*/, '')).replace(/\s+\(\s*\d\s*\)\s*$/, '')).replace(/\((?=[^()]*[≈=])[^()]*\)\s*$/, '');
    const after = t.lastIndexOf(':');
    if (after >= 0 && /=/.test(t.slice(after))) t = t.slice(after + 1).trim();
    const parts = t.split(/\s*;\s*|,\s+(?=\S)|\s+(?:και|and|&|ή|or|∨|άρα|οπότε|so|hence)\s+/u).filter(Boolean);
    either.push(/\s(?:ή|or|∨)\s/u.test(t));
    listed.push(parts.length > 1 && !/\s(?:άρα|οπότε|so|hence)\s/u.test(t) && parts.every((p) => /^\s*(?:\p{L}{2,}\s+)*\p{L}\s*=\s*[-−]?\s*[\d.,/√()]+\s*$/u.test(p)) && new Set(parts.map((p) => /(\p{L})\s*=/u.exec(p)?.[1])).size === 1);
    return (parts.every((p) => /=|≈/.test(p)) ? parts : [t]).map((p) => shape(p));
  });
  const free = (s: string) => { const n = safe(() => parseMath(s)); return Boolean(n && plainNumber(n)); };
  const COMPOUND = /\d\s?(?:[kcm]?m\/(?:s|h|min)|[kmJ]?[gJ]\/(?:mol|L|s|K|kg|C|m)|[mM]\/(?:s|min|L)|[NV]\/(?:m|C|kg|A)|[LC]\/(?:s|min)|[NVJA]\s*[*·]\s*(?:m|s)|W\/m|K\/s)(?!\p{L})/u;
  const side = (t: string, row = ''): Side => {
    // 8·10^-4 m³/s = 0,8 L/s.
    if (/m(?:\s*\^\s*\{?3|³)/.test(row)) t = t.replace(/(?<!\p{L})mL(?!\p{L})/gu, 'cm^3').replace(/(?<=\d\s*)L(?!\p{L})/gu, 'dm^3');
    t = t.replace(/((?:π|\\pi)(?:²|\s*\^\s*(?:2|\{2\}))?)\s*(?:\\[,;: ]\s*)*(?:\\text\s*\{[^{}]*\}|(?:rad|cm|ms|Hz|[smNJVAWT])(?:\/s(?:\^?\{?2\}?|²)?)?)\s*$/u, '$1');
    let u = bare(t);
    // (m1 + m2) V: a velocity, not volts.
    if (u && /[)}]\s*\p{L}[^)}]*$/u.test(t) && !/\\text\s*\{[^{}]*\}[^{}]*$/.test(t) && !free(names.put(normalizeMath(u.s)))) u = null;
    // √(2h/g), 2K/m: letters, not hours or kelvins.
    if (u && /\d(?:s|m|h|g|K|V|A|L|T|N|J|W|C|F|H|M)(?:\s*[/*·]\s*\(?\s*\p{L}|\s+\p{L})/u.test(t) && !COMPOUND.test(t)) u = null;
    const si = u?.scaled ? inSI(t) : null;
    const plain = (s: string) => normalizeMath(s).replace(/\s+/g, ' ').trim();
    const unit = u ? /\d\s*(?:\\[,;: ]|~|\\text\s*\{|\s)*[kMmcdnμµ]?(W|J|V|A|N|Pa|m|g|L|Hz|F|C|Ω)\s*\}?\s*$/u.exec(t)?.[1] : undefined;
    return { unit, s: plain(u?.s ?? t), si: plain(si ?? u?.s ?? t), units: Boolean(u), scaled: u?.scaled ?? false };
  };
  // What stands alone on its side is one quantity: Vπ, FL, WF.
  for (const c of claims.flat()) for (const s of c.split(/[=≈]/)) {
    const m = /^(\p{L}{2,5}?|[A-Za-z][α-ωά-ώ]{3,11})(?:_?(\d{1,2}))?'?$/u.exec(normalizeMath(s).replace(/_(?=\p{L})/gu, ''));
    if (m && !PRODUCT.test(m[1]) && !FN.test(m[1]) && !tools.prose(m[1])) names.alone.add(m[1] + (m[2] ?? ''));
  }
  const TIGHT = /(\d?)\s?\/\s?(?!sqrt|sin|cos|tan|cot|log|ln|exp|abs|ημ|συν|εφ|σφ)((?:\d+(?:\.\d+)?)?(?:\p{L}(?:_[\p{L}\p{N}]+|\d+)?'?(?:\^(?:\([^()]*\)|\d+))?){2,})/gu;
  /** PV/RT is written for PV/(RT). */
  const tight = (s: string) => s.replace(TIGHT, (m, d: string, g: string) => (d && /^\d/.test(g) && !/[πε]/.test(g) ? m : `${d}/(${g})`));
  /** Products found so far, as powers of their letters: E = hf and υ = λf give E = hυ/λ. */
  const spans = (now: Rel): 'yes' | 'front' | 'no' => {
    const mine = past.filter((e) => e.names.size && !e.side.some((s) => s.scaled)).slice(-12);
    const all = [...new Set([...mine, now].flatMap((e) => [...e.names]))];
    const row = (e: Rel) => { const p = safe(() => product(parseMath(e.l), parseMath(e.r), [...e.names])); return p && p.e.some((x) => Math.abs(x) > 1e-9) && Number.isFinite(p.c) ? [...all.map((v) => { const i = [...e.names].indexOf(v); return i < 0 ? 0 : p.e[i]; }), p.c] : null; };
    const want = row(now);
    if (!want) return 'no';
    const basis: Array<{ v: number[]; at: number }> = [];
    const reduce = (v: number[]) => basis.reduce((q, b) => q.map((x, i) => x - (q[b.at] / b.v[b.at]) * b.v[i]), v);
    for (const e of mine) {
      const q = row(e), v = q && reduce(q);
      const at = v ? v.slice(0, -1).findIndex((x) => Math.abs(x) > 1e-6) : -1;
      if (v && at >= 0) basis.push({ v, at });
    }
    const left = reduce(want);
    return left.slice(0, -1).some((x) => Math.abs(x) > 1e-5) || !basis.length ? 'no' : Math.abs(left[left.length - 1]) < 1e-5 ? 'yes' : 'front';
  };
  const letters = (...s: string[]) => new Set(s.flatMap((q) => [...(safe(() => variablesIn(parseMath(q))) ?? [])]));
  const single = (s: string) => /^\p{L}(?:_[\p{L}\p{N}]+|\d+)?'?$/u.test(s.trim()) && !/^(?:e|π)$/.test(s.trim());

  /* ----- One relation against what was found so far ----- */
  const equal = (a: Rel, b: Rel): boolean | null => { const v = compareMath(`${a.l}=${a.r}`, `${b.l}=${b.r}`, { assume: 'positive' }).verdict; return v === 'equal' ? true : v === 'different' ? false : null; };

  /** Did numbers (from the line, or found above) take the place of letters? */
  const placed = (e: Rel, now: Rel): 'yes' | 'maybe' | 'no' => {
    const gone = [...e.names].filter((v) => !now.names.has(v));
    if (!gone.length) return 'no';
    const first = safe(() => putIn([e.l, e.r], [now.l, now.r])) ?? 'maybe';
    if (first === 'yes') return 'yes';
    if (gone.length === 1 && [...now.names].every((v) => e.names.has(v))) {
      const pool = [...new Set([...`${now.l} ${now.r}`.matchAll(/\d+(?:\.\d+)?/g)].map((m) => m[0]))].slice(0, 6);
      const swap = (s: string, by: string) => s.replace(/\p{L}(?:_[\p{L}\p{N}]+|\d+)?'?/gu, (m) => (m.replace('_', '') === gone[0] ? `(${by})` : m));
      if (pool.some((n) => safe(() => compareMath(`${swap(e.l, n)}=${swap(e.r, n)}`, `${now.l}=${now.r}`, { assume: 'positive' }).verdict) === 'equal')) return 'yes';
    }
    const value = single(now.l) && !letters(now.r).has([...letters(now.l)][0]) ? now : single(now.r) && !letters(now.l).has([...letters(now.r)][0]) ? { ...now, l: now.r, r: now.l } : null;
    if (!value || [...now.names].some((v) => !e.names.has(v))) return first;
    const name = [...letters(value.l)][0];
    if (!e.names.has(name)) return first;
    const [l, r, v] = [e.l, e.r, value.r].map((s) => parseMath(s));
    const rest = [...now.names].filter((q) => q !== name);
    const holds = (by: Map<string, Node>) => [0, 1].every((i) => {
      const p = new Map<string, Node>([...point(rest, i)].map(([k, q]) => [k, num(q)]));
      const x = numberOf(degrees(fill(v, p)), 0);
      if (!Number.isFinite(x)) return false;
      // The value itself is put in through x, so that very small numbers stay exact.
      const full = new Map<string, Node>([...p, ...by, [name, { k: 'var', name: 'x' }]]);
      const [a, b] = [l, r].map((n) => numberOf(degrees(fill(n, full)), x));
      return Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b)) || (rest.length === 0 && /[.,]\d/.test(value.r) && Math.abs(a - b) <= 0.006 * Math.max(Math.abs(a), Math.abs(b)));
    });
    const known = gone.map((g): [string, Node] | null => { const k = [...past].reverse().find((q) => q.value && q.names.size === 1 && q.names.has(g)); return k ? [g, parseMath(free(k.r) ? k.r : k.l)] : null; });
    if (known.every((k): k is [string, Node] => Boolean(k)) && safe(() => holds(new Map(known)))) return 'yes';
    if (v.k !== 'bin' && v.k !== 'fn' && v.k !== 'neg') return first === 'no' && gone.every((g) => g === names.alias('x').replace('_', '')) ? 'maybe' : first;
    const powers = [...value.r.matchAll(/\d+(?:\.\d+)?\s*\*\s*10\s*\^\s*(?:\(\s*-?\d+\s*\)|-?\d+)/g)].map((m) => parseMath(m[0]));
    const once = (ns: Node[]) => { const seen = new Set<number>(); return ns.filter((n) => { const q = numberOf(n, 0); return Number.isFinite(q) && !seen.has(q) && Boolean(seen.add(q)); }); };
    const written = [...value.r.replace(/\*\s*10\s*\^\s*(?:\(\s*-?\d+\s*\)|-?\d+)|\^\s*(?:\(\s*-?\d+\s*\)|\d+)/g, (m) => (m[0] === '*' ? '#' : '')).matchAll(/\d+(?:\.\d+)?(?!\s*#|[\d.])/g)].map((m) => parseMath(m[0]));
    // First the numbers as they are written, then also every sum of them.
    const opposite = (ns: Node[]) => ns.flatMap((n): Node[] => [n, { k: 'neg', a: n }]);
    for (const pool of [once([...powers, ...written]), once(opposite([...powers, ...written])), once(opposite([...numbersIn(v), ...powers])), once([...powers, ...written, num(1)])]) {
      if (pool.length ** gone.length > 5000) continue;
      const pick = (i: number, by: Map<string, Node>): boolean => (i === gone.length ? holds(by) : pool.some((n) => pick(i + 1, new Map([...by, [gone[i], n]]))));
      if (safe(() => pick(0, new Map()))) return 'yes';
    }
    return first;
  };

  const show = (v: string) => { const t = v.replace(/'$/, ''); return `${names.shown.get(t) ?? t}${t === v ? '' : "'"}`; };
  /** The value a letter has above; null when it has none, or more than one. */
  const valueAbove = (name: string): { v: number; text: string; scaled: boolean } | null => {
    const vs = past.filter((q) => q.value && !q.pm && q.names.size === 1 && q.names.has(name)).map((q) => { const s = free(q.r) ? q.side[1] : q.side[0]; return { v: safe(() => numberOf(degrees(parseMath(s.s)), 0)) ?? NaN, text: s.s, scaled: s.scaled }; });
    const last = vs[vs.length - 1];
    return last && Number.isFinite(last.v) && last.v !== 0 && vs.every((x) => Math.abs(x.v - last.v) <= 0.03 * Math.abs(last.v)) ? last : null;
  };
  /** Numbers took the place of the letters of `from`. Is one of them not the value found above? */
  const carried = (from: string, to: Side): Verdict | null => safe((): Verdict | null => {
    if (to.scaled || !free(to.s) || single(to.s)) return null;
    const n = parseMath(from), want = numberOf(degrees(parseMath(to.s)), 0), own = [...variablesIn(n)];
    if (!own.length || own.length > 5) return null;
    const above = own.map((v) => valueAbove(v));
    if (!above.some(Boolean)) return null;
    const pool = [...new Set([...to.s.replace(/\^\s*\(?\s*-?\d+\)?/g, (m, i: number) => (/10\s*$/.test(to.s.slice(0, i)) ? m : ' ')).matchAll(/\d+(?:\.\d+)?(?:\s*\*\s*10\s*\^\s*(?:\(\s*-?\d+\s*\)|-?\d+)|(?<=(?<![\d.])10)\s*\^\s*(?:\(\s*-?\d+\s*\)|-?\d+))?/g)].map((m) => numberOf(parseMath(m[0]), 0)))].slice(0, 7);
    const fits = (open: number): boolean => {
      const pick = (i: number, by: Map<string, number>): boolean => {
        if (i === own.length) { const x = at(degrees(n), by); return Math.abs(x - want) <= 0.012 * Math.abs(want); }
        const a = above[i];
        // 15 g may have become 0,015 kg.
        return a && i !== open ? [a.v, ...(a.scaled ? pool.filter((x) => byUnits(x / a.v)) : [])].some((x) => pick(i + 1, new Map([...by, [own[i], x]]))) : pool.some((x) => pick(i + 1, new Map([...by, [own[i], x]])));
      };
      return pick(0, new Map());
    };
    if (fits(-1)) return null;
    const i = own.findIndex((_, k) => above[k] && fits(k));
    return i < 0 ? null : { status: 'care', say: SAY.carried(show(own[i]), above[i]!.text.replace(/\*\s*10\s*\^\s*\(?\s*(-?\d+)\)?/, '\\cdot 10^{$1}').replace('.', tools.lang === 'el' ? '{,}' : '.')) };
  });
  /** Is it the formula `e` with a mistake in it? */
  const accuse = (e: Rel, now: Rel, next: boolean): Verdict | null => {
    const same0 = equal(e, now);
    if (same0) return null;
    const own = single(e.l) && e.l === now.l;
    if (same0 === false && own && [...now.names].every((v) => e.names.has(v))) {
      const slip = tools.named(e.r, now.r);
      if (slip) return { status: 'wrong', say: SAY.unequal, slip };
    }
    // n1·ημθ1 = n2·ημθ2: the sine of an angle is one number.
    const flat = (s: string) => s.replace(ANGLE, (_m, f: string, x: string, y: string | undefined) => ` ${names.alias(`${f}${names.shown.get((x ?? y ?? '').replace('_', '')) ?? x ?? y}`)} `).trim();
    const [fl, fr, fp, fq] = [e.l, e.r, now.l, now.r].map(flat);
    if (fl !== e.l || fr !== e.r || fp !== now.l || fq !== now.r) {
      const [a, b] = [{ ...e, l: fl, r: fr, names: letters(fl, fr) }, { ...now, l: fp, r: fq, names: letters(fp, fq) }];
      const angles = [...e.names, ...now.names].filter((v) => !a.names.has(v) && !b.names.has(v));
      if (angles.length && [...b.names].every((v) => a.names.has(v)) && [...a.names, ...b.names].every((v) => !angles.includes(v)) && !/(?:sin|cos|tan|cot|ημ|συν|εφ|σφ)(?!\p{L}*_)/u.test(fl + fr + fp + fq)) return accuse(a, b, next);
    }
    // m·g·h = ½·m·v²: m is written and does not matter.
    const [l, r, p, q] = [e.l, e.r, now.l, now.r].map((s) => parseMath(s));
    // «συνθ = α·β/(|α||β|)» and then «συνθ = 3/6»: two vectors do not cancel with their lengths, and here the numbers have been put in.
    if (/\||abs/.test(e.r) && e.l.replace(/\s/g, '') === now.l.replace(/\s/g, '') && !variablesIn(q).size && variablesIn(r).size) return null;
    const lost = [...e.names].filter((v) => !now.names.has(v));
    const whole = lost.length ? safe(() => product(l, r, [...e.names])) : null;
    const all = [...e.names].filter((v) => now.names.has(v));
    const same = all.length === now.names.size && lost.every((v) => whole && Math.abs(whole.e[[...e.names].indexOf(v)]) < 1e-6);
    if (same0 === null && !same) return null;
    if (!same) {
      // a(b + c) − ab − ac is 0, whatever the letters are.
      const vs = own && free(now.r) ? POINTS.map((_, i) => safe(() => at(r, point([...e.names], i))) ?? NaN) : [];
      return vs.length && vs.every((x) => Math.abs(x - vs[0]) < 1e-9) && Math.abs(vs[0] - numberOf(q, 0)) > 1e-6 ? { status: 'wrong', say: SAY.unequal } : null;
    }
    // x is very small next to c.
    if (same0 === false) for (const [x, y] of [...lighter(l).map((n) => [n, r]), ...lighter(r).map((n) => [l, n])]) {
      if (all.every((v) => new Set([...variablesIn(x), ...variablesIn(y)]).has(v)) && safe(() => implied(x, y, p, q, all))) return { status: 'care', say: L('Σωστό μόνο κατά προσέγγιση: παραλείφθηκε ένας όρος. Γράψτε γιατί είναι αμελητέος.', 'Right only as an approximation: a term was left out. Say why it is negligible.') };
    }
    const [a, b] = [whole ? { c: whole.c, e: all.map((v) => whole.e[[...e.names].indexOf(v)]) } : safe(() => product(l, r, all)), safe(() => product(p, q, all))];
    if (a && b) {
      if (all.length < 3 && !next) return null;
      // α1·λ = 6 and α1·λ⁴ = 48 are two things that are given; neither comes from the other.
      const alone = [[l, r], [p, q]].map(([x, y]) => (plainNumber(x) ? numberOf(x, 0) : plainNumber(y) ? numberOf(y, 0) : null));
      if (alone[0] !== null && alone[1] !== null && Math.abs(alone[0] - alone[1]) > 1e-9 && all.length > 1 && all.some((_, i) => Math.abs(b.e[i] / a.e[i] - b.e[0] / a.e[0]) > 1e-6)) return null;
      const ks = all.map((_, i) => b.e[i] / a.e[i]);
      const k = ks.find((x) => ks.filter((y) => Math.abs(x - y) < 1e-6).length * 2 > ks.length) ?? ks[0];
      const off = all.filter((_, i) => Math.abs(ks[i] - k) > 1e-6);
      if (off.length) {
        const n = off.map((v) => `$${show(v)}$`).join(', ');
        return { status: 'wrong', say: SAY.follows, slip: off.length < all.length / 2 ? L(`Κοιτάξτε το ${n}: ό,τι πολλαπλασιάζει στο ένα μέλος, περνάει στο άλλο ως διαιρέτης, με την ίδια δύναμη.`, `Look at ${n}: what multiplies one side goes to the other as a divisor, with the same power.`) : L('Ό,τι πολλαπλασιάζει στο ένα μέλος, περνάει στο άλλο ως διαιρέτης.', 'What multiplies one side goes to the other as a divisor.') };
      }
      return next && Math.abs(b.c - k * a.c) > 1e-6 ? { status: 'wrong', say: SAY.follows, slip: L('Τα γράμματα είναι στη θέση τους· ο αριθμός μπροστά βγήκε διαφορετικός.', 'The letters are in their places; the number in front came out different.') } : null;
    }
    if (same0 === null) return null;
    if (next) {
    // The same terms on the same sides, with another sign: the student may have turned a vector into its size.
    const flat2 = all.every((v) => /^[xy]$/.test(names.shown.get(v) ?? v));
    const [was, is] = [[terms(l).map((t) => ({ ...t, at: 0 })), terms(r).map((t) => ({ ...t, at: 1 }))].flat(), [terms(p).map((t) => ({ ...t, at: 0 })), terms(q).map((t) => ({ ...t, at: 1 }))].flat()];
    const twin = is.map((t) => was.findIndex((o) => safe(() => agree(o.n, t.n, all))));
    if (was.length > 2 && twin.length === was.length && twin.every((i) => i >= 0) && new Set(twin).size === twin.length) {
      if (is.every((t, i) => was[twin[i]].at === t.at) && !flat2) return { status: 'care', say: SAY.turned };
      return { status: 'wrong', say: SAY.follows, slip: SAY.moved };
    }
    }
    // The same products of letters, moved about.
    const [was2, is2] = all.every((v) => /^[xyzwνλ]$/.test(v)) ? [null, null] : [safe(() => sums(l, r)), safe(() => sums(p, q))];
    if (was2 && is2) {
      const ks = [...was2.whole.keys()], ratio = ks.map((k) => (is2.whole.get(k) ?? 0) / was2.whole.get(k)!);
      if (ks.length > 1 && is2.whole.size === ks.length && ratio.every((x) => x)) {
        const size = ratio.every((x) => Math.abs(Math.abs(x) - Math.abs(ratio[0])) < 1e-9);
        const stay = ks.every((k) => was2.left.has(k) === is2.left.has(k));
        if (size && !all.every((v) => /^[xy]$/.test(names.shown.get(v) ?? v)) && (ks.length < 3 || stay || !was2.left.size || was2.left.size === ks.length)) return { status: 'care', say: SAY.turned };
        // One number is off; when all are, these are two different equations.
        if (!size && !ratio.some((x, i) => ratio.some((y, j) => i < j && Math.abs(x - y) < 1e-9))) return null;
        if (!next) return { status: 'care', say: SAY.turned };
        return { status: 'wrong', say: SAY.follows, slip: size ? SAY.moved : L('Τα γράμματα είναι στη θέση τους· κάποιος αριθμός μπροστά βγήκε διαφορετικός.', 'The letters are in their places; a number in front came out different.') };
      }
    }
    if (!next) return null;
    if (!own && !(all.length > 2 && (single(now.l) || single(now.r)))) return null;
    // v − v0/a, written for (v − v0)/a.
    const last = q.k === 'bin' && /[+-]/.test(q.op) && q.b.k === 'bin' && q.b.op === '/' ? B('/', B(q.op, q.a, q.b.a), q.b.b) : null;
    const slip = last && safe(() => implied(l, r, p, last, all)) ? L('Λείπουν οι παρενθέσεις: ο παρονομαστής διαιρεί όλο τον αριθμητή, όχι μόνο τον τελευταίο όρο.', 'The brackets are missing: the denominator divides the whole numerator, not only the last term.') : undefined;
    return { status: 'wrong', say: own ? SAY.unequal : SAY.follows, slip };
  };
  /** p = q, with one letter alone, is what l = r gives. */
  const implied = (l: Node, r: Node, p: Node, q: Node, all: string[], within = 1e-4): boolean => {
    const [one, other] = p.k === 'var' && !variablesIn(q).has(p.name) ? [p.name, q] : q.k === 'var' && !variablesIn(p).has(q.name) ? [q.name, p] : [null, q];
    if (!one) return (agree(l, p, all) && agree(r, q, all)) || (agree(l, q, all) && agree(r, p, all));
    return POINTS.every((_, i) => { const by = point(all.filter((v) => v !== one), i), x = at(other, by), off = (v: number) => { by.set(one, v); return Math.abs(at(l, by) - at(r, by)); }; const d = off(x), size = Math.abs(at(l, by)); return Number.isFinite(x) && d <= within * size && off(x * 1.1) > 1e-3 * size; });
  };

  /** A line about one letter, after another about the same letter. */
  const solved = (e: Found, now: Rel, sides: [Side, Side], value: boolean, about: boolean): Verdict | null => {
    const name = [...now.names][0];
    const shown = names.shown.get(name) ?? name;
    // λ = 4 ή λ = −4: two values in one line, not one that changed.
    if (e.value && value && e.row === (now as Found).row && either[e.row] && !e.pm) return { status: 'note' };
    if (e.value && value) {
      const [a, b] = [free(e.l) ? e.side[0] : e.side[1], free(now.l) ? sides[0] : sides[1]];
      const minus = e.pm ? { ...a, s: `-(${a.s})`, si: `-(${a.si})` } : a, first = sameNumber(a, b, about);
      const k = first === 'no' ? sameNumber(minus, b, about) : first;
      // x = 2 ή x = −3 above, and here x = 1, x = 2, x = −3: all of them together.
      const at_ = (now as Found).row, worth = (t: string) => safe(() => numberOf(parseMath(t), 0));
      if (k === 'no' && e.row !== at_ && listed[at_] && claims[at_].some((q) => { const [u, v] = [worth(q.split('=')[1] ?? ''), worth(free(e.r) ? e.r : e.l)]; return u !== null && v !== null && Math.abs(u - v) < 1e-9; })) return { status: 'note' };
      // a = (−1,1), b = (2,2) και a = (−2,1), b = (1,2): two answers side by side.
      if (k === 'no' && e.row === (now as Found).row && (listed[e.row] || claims[e.row].length > 3)) return { status: 'note' };
      return k === 'no' ? { status: 'wrong', say: SAY.unequal } : k === 'unsure' ? { status: 'unsure', say: SAY.units } : k === 'whole' ? { status: 'care', say: SAY.whole } : fine(k === 'rounded' ? SAY.rounded : undefined);
    }
    const roots = safe(() => rootsOf(e));
    if (!roots?.length) return { status: 'unsure', say: SAY.cant };
    const scaled = [...e.side, ...sides].some((s) => s.scaled);
    if (value) {
      const b = free(now.l) ? sides[0] : sides[1];
      const ks = roots.map((x) => sameNumber({ s: x.toExponential(12).replace('e', '*10^(') + ')', si: '', units: false, scaled: false }, { ...b, scaled: false }, about));
      const hit = ks.findIndex((k) => GOOD.has(k));
      if (hit < 0 && scaled && [b.s, b.si].some((s) => { const x = safe(() => numberOf(degrees(parseMath(s)), 0)); return x !== null && (safe(() => residual({ l: e.side[0].si, r: e.side[1].si }, x)) ?? 1) < 1e-6; })) return fine();
      const v = safe(() => numberOf(degrees(parseMath(b.s)), 0));
      // εφθ = 1, θ = 45°.
      if (hit < 0 && v !== null && [v, (v * Math.PI) / 180].some((x) => residual(e, x) < 1e-7)) return fine();
      if (hit < 0 && v !== null && /(?:sin|cos|tan|cot|ημ|συν|εφ|σφ)/.test(e.l + e.r) && residual(e, (v * Math.PI) / 180) < 0.02) return fine(SAY.rounded);
      if (hit >= 0) {
        if (ks[hit] === 'whole') return { status: 'care', say: SAY.whole };
        const minus = roots.some((x) => x < 0 && !near(x, roots[hit]));
        if (roots[hit] > 0 && minus) return { status: 'care', say: SAY.positive };
        return fine(ks[hit] === 'rounded' ? SAY.rounded : undefined);
      }
    } else {
      const off = roots.map((x) => residual(now, x));
      if (off.some((d) => d < 1e-6)) return fine();
      if (off.some((d) => d < 0.006) && /[.,]\d/.test(now.l + now.r)) return fine(SAY.rounded);
    }
    if (scaled && (!value || roots.some((r) => byUnits(Math.abs(r / (safe(() => numberOf(degrees(parseMath((free(now.l) ? sides[0] : sides[1]).s)), 0)) || NaN)))))) return { status: 'unsure', say: SAY.units };
    const x = (s: string) => s.replace(/\p{L}(?:_[\p{L}\p{N}]+|\d+)?'?/gu, (m) => (m.replace('_', '') === name ? '(x)' : m));
    const more = safe(() => tools.again(`${x(e.l)}=${x(e.r)}\n${x(now.l)}=${x(now.r)}`).lines[1]);
    const tex = roots.slice(0, 2).map((v) => `$${shown}=${Number(v.toPrecision(4))}$`.replace('.', tools.lang === 'el' ? '{,}' : '.')).join(L(' ή ', ' or '));
    return { status: 'wrong', say: L('Αυτή η γραμμή δεν προκύπτει από την προηγούμενη: δεν έχουν τις ίδιες λύσεις.', 'This line does not follow from the one before: they do not have the same solutions.'), slip: more?.status === 'wrong' ? more.slip : undefined, right: L(`Από την προηγούμενη γραμμή βγαίνει ${tex}.`, `The line before gives ${tex}.`) };
  };

  /** What cannot be worked out is never called wrong, and never stops the rest. */
  const judge = (...line: Parameters<typeof weigh>): Verdict => safe(() => weigh(...line)) ?? { status: 'unsure', say: SAY.cant };
  const weigh = (now: Rel, sides: [Side, Side], value: boolean, about: boolean, row: number): Verdict => {
    if (!now.names.size) {
      const k = sameNumber(sides[0], sides[1], about);
      return k === 'no' ? { status: 'wrong', say: SAY.sums } : k === 'unsure' ? { status: 'unsure', say: SAY.units } : fine();
    }
    const back = [...past].reverse(), before = back[0];
    /** The line just before this one. */
    const next = (e: Rel) => e.row === before?.row && row - e.row <= 1;
    const inside = (e: Rel) => [...now.names].every((v) => e.names.has(v));
    let doubt: Verdict | null = null;
    const one = now.names.size === 1;
    if (one) {
      const e = back.find((q) => q.names.size === 1 && inside(q));
      let v = e ? solved(e, now, sides, value, about) : null;
      // t = 4 and, on the next line, the other solution t = −6.
      const both = v?.status === 'wrong' && value && e?.value ? back.find((q) => q.names.size === 1 && inside(q) && !q.value) : null;
      if (both && /^(?:ok|follows|care)$/.test(solved(both, now, sides, value, about)?.status ?? '')) v = fine();
      if (v && e && (v.status === 'ok' || v.status === 'follows' || v.status === 'care' || next(e))) return v;
      // The same letter for something else, further down.
      if (v) doubt = { status: 'unsure', say: SAY.cant };
    }
    for (const e of back) if (e.names.size > 1 && inside(e) && equal(e, now)) return fine();
    // Other ways to come from what is above: the letters replaced by what they are equal to, a letter that cancels out, two equations added.
    const all = [...now.names].map((v) => valueAbove(v));
    if (!value && all.every(Boolean) && !sides.some((s) => s.scaled) && !all.some((a) => a?.scaled)) {
      const by = new Map([...now.names].map((v, i) => [v, all[i]!.v])), [x, y] = [now.l, now.r].map((s) => safe(() => at(degrees(parseMath(s)), by)) ?? NaN);
      if (Math.abs(x - y) <= 0.003 * Math.max(Math.abs(x), Math.abs(y))) return fine();
    }
    if ((!one || !value) && past.length) {
      const [p, q] = [now.l, now.r].map((s) => parseMath(s));
      const holds = (l: Node, r: Node) => { const all = [...variablesIn(r, variablesIn(l))]; return [...now.names].every((x) => all.includes(x)) && Boolean(safe(() => implied(l, r, p, q, all, 1e-9))); };
      const means = new Map<string, Node>();
      for (const e of past) if (single(e.l) && !free(e.r) && !letters(e.r).has([...letters(e.l)][0]) && !(single(e.r) && means.has([...letters(e.l)][0]))) means.set([...letters(e.l)][0], parseMath(e.r));
      const eqs = back.filter((e) => e.names.size > 1).slice(0, 8).map((e) => ({ name: single(e.l) ? [...letters(e.l)][0] : '', l: parseMath(e.l), r: parseMath(e.r) }));
      for (const e of eqs) {
        let { l, r } = e;
        for (let i = 0; i < 4; i++) {
          if (holds(l, r) || (i > 0 && safe(() => agree(l, p, [...now.names]) && agree(r, q, [...now.names]) && [...variablesIn(r, variablesIn(l))].every((x) => now.names.has(x))))) return fine();
          const by = new Map([...means].filter(([k]) => k !== e.name && !now.names.has(k)));
          [l, r] = [fill(l, by), fill(r, by)];
        }
      }
      for (const [i, a] of eqs.slice(0, 4).entries()) for (const b of eqs.slice(i + 1, 5)) for (const op of ['+', '-'] as const) {
        const [l, r] = [B(op, a.l, b.l), B(op, a.r, b.r)];
        if (holds(l, r) || safe(() => compareRel(l, r, p, q, [...variablesIn(r, variablesIn(l)), ...now.names]))) return fine();
      }
    }
    const span = one ? 'no' : spans(now);
    if (span === 'yes') return fine();
    let maybe: Rel | null = null;
    for (const e of back.slice(0, 14)) if (e.names.size > now.names.size && inside(e)) {
      const k = safe(() => placed(e, now)) ?? 'maybe';
      if (k === 'yes') return (single(e.l) && e.l === now.l ? carried(e.r, sides[1]) : null) ?? { status: 'note', say: SAY.numbers };
      if (k === 'maybe') maybe ??= e;
    }
    for (const e of back) {
      if (e.names.size < 2) continue;
      // «Αν λ = −1: −x + y = 2 και x − y = 2»: two equations of one system, or of a new case.
      if ([...e.names].every((q) => /^[xy]$/.test(names.shown.get(q) ?? q)) && (e.row === row || /^\s*(?:για|αν|όταν|for|if|when)(?!\p{L})/iu.test(rows[row].text))) continue;
      const v = accuse(e, now, next(e));
      if (v) return v;
    }
    if (doubt) return doubt;
    // α·β = |α||β|·συνθ holds for two vectors, and is no formula of numbers.
    if (span === 'front' && /\|\s*\\?(?:vec\s*\{?)?\p{L}+\}?\s*\|/u.test(rows[0]?.text ?? '') && /γων|\(\s*\p{L}\s*,\s*\p{L}\s*\)|°|angle/u.test(rows[0]?.text ?? '')) return { status: 'unsure', say: SAY.fresh };
    if (span === 'front') return { status: 'care', say: SAY.front };
    // r = 30 cm, T = 27 + 273: what the exercise gives, for a letter of the formula.
    const given = free(now.r) ? now.r : now.l;
    if (maybe && value && !(single(maybe.l) && [...letters(maybe.l)][0] === [...now.names][0]) && (/^-?\s*[\d.]+(?:\s*\*\s*10\s*\^\s*\(?\s*-?\d+\s*\)?)?$/.test(given) || /^-?\d+(?:\.\d+)?\s*[+-]\s*273(?:\.\d+)?$/.test(given))) return { status: 'note' };
    if (!value && single(now.l) && single(now.r)) return { status: 'note', say: SAY.fresh };
    if (maybe) return { status: 'unsure', say: value || one ? SAY.head : SAY.cant };
    const met = new Set(past.flatMap((e) => [...e.names]));
    if ([...now.names].some((v) => !met.has(v))) return { status: 'note', say: value ? undefined : SAY.fresh };
    return { status: 'unsure', say: value ? SAY.cant : SAY.fresh };
  };

  /* ----- Line by line ----- */
  const RANK: StepStatus[] = ['ok', 'follows', 'note', 'start', 'care', 'unsure', 'wrong'];
  let head = '', leader = '', begun = false;
  /** Lines with cubic metres: a litre there is a cubic decimetre. */
  const near3 = new Set(rows.filter((r) => /m(?:\s*\^\s*\{?3|³)/.test(r.text)).map((r) => r.line));
  rows.forEach((r, row) => {
    if (over(until)) return put(r, { status: 'unsure', say: L('Η λύση είναι πολύ μεγάλη για να ελεγχθεί ολόκληρη.', 'The solution is too long to check in full.') });
    const said: Verdict[] = [];
    // «x = 1: y = −2» after «x = 3: y = 0»: another case, with values of its own.
    if (/^\s*(?:(?:άρα|οπότε|και|so)\s+)?(?:(?:για|αν|όταν|for|if|when)\s+)?[xyt]\s*=\s*[^=,:;]+?\s*[:,]\s*(?=.*=)/iu.test(r.text)) for (let i = past.length - 1; i >= 0; i--) if (past[i].value && [...past[i].names].every((q) => /^[xyt]$/.test(names.shown.get(q) ?? q))) past.splice(i, 1);
    for (const text of claims[row]) {
      const about = /≈/.test(text);
      const bits = text.split(/[=≈]/).map((t) => t.trim());
      if (/[<>≤≥≠]/.test(text) || bits.length < 2 || tools.prose(names.put(normalizeMath(text)))) { said.push({ status: 'note' }); continue; }
      if (!bits[0] && head) bits[0] = head;
      const pm = either[row] || bits.some((b) => b.includes('±'));
      if (bits.some((b) => !b)) { said.push({ status: 'note' }); continue; }
      const raw = bits.map((b) => b.replace('±', '+'));
      // 2C = 2·0,05: twice the concentration, not two coulombs.
      const known = new Set(past.flatMap((e) => [...e.names]));
      const twice = (b: string, i: number) => {
        // 3g/L, about g and L that were named above.
        if (i > 0 && i < raw.length - 1 && /\d\p{L}/u.test(b)) { const all = letters(names.put(normalizeMath(b))); if (all.size && [...all].every((v) => known.has(v)) && !/\d\s+\p{L}/u.test(b)) return b.replace(/(?<=\d)(?=\p{L})/gu, '*'); }
        const m = /^(\d+)(\p{L})$/u.exec(b); return m && i > 0 && new RegExp(`^${m[1]}\\s*(?:[·*(]|\\\\cdot)`).test(raw[i + 1] ?? '') ? `${m[1]}*${m[2]}` : b; };
      const sides = raw.map((b, i) => { const s = side(twice(b, i), near3.has(r.line) ? 'm³' : text); return { ...s, s: names.put(s.s), si: names.put(s.si) }; });
      // A unit that is written once holds for the whole line.
      if (sides.some((s) => s.scaled)) for (const s of sides) if (free(s.s)) s.scaled = true;
      // 20 = 5 V, about a voltage already named: V is no unit here.
      const met = new Set(past.flatMap((e) => [...e.names]));
      const whole = raw.map((b) => names.put(normalizeMath(b)));
      const written = sides.some((s) => s.units) && [...letters(...whole)].every((v) => met.has(v)) ? whole.map((s): Side => ({ s, si: s, units: false, scaled: false })) : null;
      if (written && sides.every((s) => free(s.s))) sides.splice(0, sides.length, ...written);
      if (sides.some((s) => !safe(() => parseMath(s.s)) || !safe(() => parseMath(s.si)))) { said.push({ status: begun ? 'unsure' : 'note', ...(begun ? { say: SAY.cant } : {}) }); continue; }
      head = bits[0];
      const make = (a: Side, b: Side): Rel & { side: [Side, Side]; value: boolean; pm: boolean } => ({ l: a.s, r: b.s, names: letters(a.s, b.s), row, side: [a, b], value: (single(a.s) && free(b.s)) || (single(b.s) && free(a.s)), pm: false });
      const versions = (a: Side, b: Side) => { const t = [a, b].map((q) => ({ ...q, s: tight(q.s), si: tight(q.si) })); return t[0].s === a.s && t[1].s === b.s ? [make(a, b)] : [make(a, b), make(t[0], t[1])]; };
      let chosen = versions(sides[0], sides[1]);
      const letter = written && begun ? make(written[0], written[1]) : null;
      let v: Verdict = { status: 'start' };
      if (begun) {
        const vs = chosen.map((c) => judge(c, c.side, c.value, about, row));
        const good = vs.findIndex((x) => x.status === 'ok' || x.status === 'follows'), calm = vs.findIndex((x) => x.status !== 'wrong');
        const i = good >= 0 ? good : calm >= 0 ? calm : 0;
        v = vs[i];
        chosen = [chosen[i]];
        // F = 5 m may be a length of 5 metres, or five times the mass.
        const other = letter && good < 0 && v.status !== 'care' ? judge(letter, letter.side, false, about, row) : null;
        if (letter && other && (other.status === 'ok' || other.status === 'follows' || (v.status === 'unsure' && other.say === SAY.numbers))) { v = other; chosen = [letter]; }
        if (pm && v.status === 'care') v = fine();
      }
      // The rest of the line: the numbers in it must agree with each other.
      for (let i = 1; i < sides.length - 1; i++) {
        const [a, b] = [sides[i], sides[i + 1]];
        if (!free(a.s) && free(b.s) && v.status !== 'wrong') v = carried(tight(a.s), b) ?? v;
        if (!free(a.s) || !free(b.s)) { if (!free(a.s) && !free(b.s) && v.status === 'ok' && compareMath(a.s, b.s, { assume: 'positive' }).verdict !== 'equal') v = { status: 'note', say: SAY.fresh }; continue; }
        const k = sameNumber(a, b, about);
        if (k === 'no') v = { status: 'wrong', say: SAY.sums };
        else if (k === 'whole' && v.status !== 'wrong') v = { status: 'care', say: SAY.whole };
        else if (k === 'unsure' && v.status !== 'wrong') v = { status: 'unsure', say: SAY.units };
      }
      begun = true;
      past.push(...chosen.map((c) => ({ ...c, pm: bits.some((b) => b.includes('±')) })));
      for (const s of sides.slice(2)) past.push(...versions(sides[0], s));
      said.push(v);
    }
    const verdict = said.reduce((a, b) => (RANK.indexOf(b.status) > RANK.indexOf(a.status) ? b : a), said[0] ?? { status: 'note' });
    const odd = verdict.status === 'wrong' ? null : safe(() => unitDoubt(r.text.replace(/^\s*(?:για\s+)?t\d?\s*=\s*[\d.,/]+\s*(?:s|sec|min|h)?\s*:\s*/u, ''), leader, new Set(past.flatMap((e) => [...e.names].flatMap((v) => [...show(v)].slice(0, 1))))));
    // x' = 3 cm/min: a rate has a unit of its own. In «t = 1: V' = 27 cm³/s» the unit is that of V'.
    put(r, odd && !/ρυθμ/iu.test(odd.name) && !(/'$/.test(odd.name) && /\/\s*(?:s|sec|min|h)$/.test(odd.unit)) ? { status: 'care', say: SAY.unit(odd.name, odd.unit, odd.right) } : verdict);
    const named = /^([^=≈]*\p{L}[^=≈]*)[=≈]/u.exec(r.text)?.[1];
    if (named) leader = named;
  });
  const lastLine = past[past.length - 1];
  out.end = out.first !== null ? 'wrong' : lines.some((l) => l.status === 'unsure') ? 'unknown' : lines.length > 1 && lastLine?.value ? 'done' : 'going';
  return out;
}

/** Is this the solution of an exercise with formulas, and not algebra about x? */
const DROPPED = /\(?\s*(?:απορρ|απορ\.|δεκτ|rejected|not accepted|accepted)[^)]*\)?/giu;
export function isLedger(rows: Row[], { prose, strip }: Pick<Tools, 'prose' | 'strip'>): boolean {
  if (rows.some((r) => /∫|\\int|lim|[∈∪]|\\in(?![a-z])|(?<!\p{L})[fghFGHy]\s*['’′]*\s*\(\s*x|['’′]\s*\(\s*x\s*\)|^\s*\p{L}\s*\(\s*x\s*\)\s*=/u.test(r.text))) return false;
  const names = new Names();
  const met = new Set<string>();
  let many = false, first = true;
  let reaction = false;
  for (const r of rows) {
    if (REACTION.test(r.text)) { reaction = true; continue; }
    // What must hold for a quantity (T ≥ 0) is no step.
    if (/[<>≤≥≠]/.test(r.text)) { if (first || /(?<!\p{L})[xyzw]\s*[<>≤≥≠]|[<>≤≥≠]=?\s*[xyzw](?!\p{L})/u.test(r.text)) return false; continue; }
    if (!/=|≈/.test(r.text)) { if (first && !prose(r.text) && !/^\s*[\p{L}\d()]+\s*:\s*\d/u.test(r.text)) return false; continue; }
    const label = r.text.lastIndexOf(':');
    const text = latex(strip(label >= 0 && /=/.test(r.text.slice(label)) ? r.text.slice(label + 1) : r.text)).replace(SPECIES, (_m, _d, x: string) => ` ${names.alias(`[${x}]`)} `).replace(AMOUNT, (_m, q: string, x: string) => ` ${names.alias(`${q}(${x})`)} `).replace(/\s(?:ή|η|or|∨|και|and)\s/gu, ' = ').replace(DROPPED, '');
    const u = bare(text);
    const all = new Set((u?.s ?? text).split(/[=≈,;]\s/u).flatMap((s) => s.split(/[=≈]/)).flatMap((s) => [...(safe(() => variablesIn(parseMath(normalizeMath(s.replace('±', '+'))))) ?? [])]));
    all.forEach((v) => met.add(v));
    // The discriminant.
    if (/^\s*(?:Δ|D)\s*=\s*[\d(+-]/.test(r.text) && first) return false;
    // One unknown called x, or a system of x and y, is not this.
    if (all.size > 1 && ![...all].every((v) => /^[xyzwφθκνλ]\d?$/.test(v)) || (u && all.size > 0) || /\d\s*\\?%/.test(text)) many = true;
    first = false;
  }
  // Z = 20 and then N = 40 − 20: values of different quantities, not an unknown and what replaces it.
  return many || reaction || [...met].some((v) => CHEM.test(v) || INDEX.test(v)) || (met.size > 1 && ![...met].some((v) => /^[xyzwtuωΔD]\d?$/.test(v)));
}
