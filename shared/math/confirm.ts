import { variablesIn, type Node } from './equivalence';
import { plainly, type Tools } from './fair';
import { bare, clauses, flat, lims, parse, spell, type World } from './lines';
import { lawsOf, worldsOf } from './rules';
import type { StepCheck, StepLine } from './steps';
import { at, attempt, differ, put, whereOf, write, type Claim, type Rel, type Where } from './truth';

/**
 * The other half of an honest answer. The checker leaves a line unjudged when it has no rule for it, and then the
 * student reads «some lines could not be checked» under work that is plainly right. Here each such line is looked at
 * once more, only to say yes: every relation in it is a sum that comes out, holds for every value of its letters, or has
 * the same solutions as a line above. A line whose words claim more than its formulas do («so f is increasing»), or a
 * new quantity whose formula nobody can vouch for («Ε = 5·4 = 20»), stays unjudged. No line is ever called wrong here.
 */
const REL = /(<=|>=|[=<>≤≥≈])/, SIGN = /[=≈<>≤≥]/;
/** Words that only join formulas. With any other word the line says something the formulas do not. */
const JOINS = new RegExp(`^(?:${[
  'αρα', 'δηλαδη', 'δηλ', 'οποτε', 'επομενως', 'συνεπως', 'ετσι', 'λοιπον', 'τοτε', 'τελικα', 'ακομη', 'επισης', 'πραγματι', 'αφου', 'επειδη', 'γιατι', 'διοτι', 'καθως', 'οπου', 'που', 'και', 'με', 'σε', 'στο', 'στη', 'στην', 'στον', 'απο', 'για', 'ως', 'οτι',
  'το', 'τα', 'τη', 'την', 'τον', 'της', 'του', 'των', 'οι', 'ο', 'η', 'ειναι', 'εχω', 'εχουμε', 'εχει', 'ισχυει', 'ισουται', 'γινεται', 'δινει', 'δινουν', 'προκυπτει', 'βγαινει', 'βρισκω', 'βρισκουμε', 'παιρνω', 'παιρνουμε', 'γραφεται', 'γραφω', 'σημαινει',
  'λυνω', 'λυνουμε', 'λυση', 'λυσεις', 'ριζα', 'ριζες', 'τιμη', 'τιμες', 'εξισωση', 'ανισωση', 'σχεση', 'πραξεις', 'κανω', 'κανουμε', 'αντικαθιστω', 'αντικατασταση', 'αναλυω', 'υπολογιζω', 'παραγοντοποιω', 'παραγοντοποιηση', 'απλοποιω', 'απλοποιηση',
  'κλασμα', 'μελη', 'μελος', 'ομως', 'αλλα', 'δηλαδή', 'περιπου', 'συνολικα', 'συνολο', 'ελεγχος', 'επαληθευση', 'ταυτοτητα', 'ευθεια', 'κυκλος', 'κυκλου', 'παραβολη', 'ζητουμενη', 'ζητουμενο', 'καθε', 'ισοδυναμα', 'μοναδες', 'τετραγωνικες', 'cm', 'km', 'kg', 'ευρω',
  'so', 'then', 'hence', 'thus', 'and', 'or', 'with', 'is', 'are', 'the', 'we', 'get', 'have', 'which', 'gives', 'solution', 'solutions', 'since', 'because', 'check', 'that', 'root', 'roots', 'for', 'from',
].join('|')})$`, 'u');
/** f(x) of a function nobody has given is not f times x. */
const CALLS = /(?<!\p{L})[fghφFGHPQRCKEVNSsvua]\s*'*\s*\(|'/u;
const FN = /^(?:arcsin|arccos|arctan|sqrt|frac|sin|cos|tan|cot|συν|ημ|εφ|σφ|abs|exp|log|ln|pi|e|π)$/iu;
const NAME = /(?<!\\)(\p{L})_?([\p{L}\d]*)(?:_([\p{L}\d]+))?/gu;
/** The letters an unknown quantity may be put for, all read as one plain letter. */
const POOL = ['x', 'y', 'z', 'k', 'm', 'n', 'p', 'q'];
const keyOf = (a: string, b?: string, c?: string) => `${a}${b ? `_${b}` : ''}${c ? `_${c}` : ''}`;
interface Rels { sides: string[]; rels: string[] }
const taken = (s: string): Rels | null => { const p = s.split(REL).map((z) => z.trim()); return p.length >= 3 && p.slice(1).every((z) => z) ? { sides: p.filter((_, i) => i % 2 === 0), rels: p.filter((_, i) => i % 2) } : null; };
/** How far a number written with so many decimals may be off; whole numbers are exact. */
const slack = (s: string, rough: boolean): number => { const m = /^\s*-?\d+(?:[.,](\d+))?\s*(%?)\s*$/.exec(s), d = m?.[1]?.length ?? 0; return m && (d > 1 || rough) ? 0.51 * 10 ** -d / (m[2] ? 100 : 1) : 0; };
const percent = (s: string) => s.replace(/(\d+(?:[.,]\d+)?)\s*%/g, '($1/100)');
/**
 * Letters are tried as numbers, and arrows and complex numbers are not numbers: (α·β)² = α²β² and |α·β| = |α||β| hold
 * for every two numbers and for hardly any two vectors. Up to the second degree and without lengths the two agree.
 */
const ARROWS = /διανυσμ|vector|\\vec|overrightarrow|μιγαδικ|complex/, LENGTH = /\|\s*\p{L}\s*\|\s*=/u, BARS = /\|[^|]*\p{L}[^|]*\|/u;
const arrows = (text: string): boolean => ARROWS.test(bare(text)) || ARROWS.test(text) || LENGTH.test(text.split('\n')[0]);
/** How fast a side grows with its letters: 2 for α² and α·β, 4 for (α·β)². */
const degree = (n: Node): number => {
  const vs = [...variablesIn(n)];
  if (!vs.length) return 0;
  const grown = (k: number) => Math.abs(at(n, Object.fromEntries(vs.map((v, i) => [v, k * (0.71 + 0.37 * i)]))));
  const d = Math.log2(grown(2e4) / grown(1e4));
  return Number.isNaN(d) ? 0 : d;
};
const everywhere: Where = { at: () => true, edges: [], wavy: false };

class Book {
  /** Values that are known: given, or proven above. */
  readonly facts: World = new Map();
  readonly made = new Map<string, Node>();
  private readonly known: Array<{ any: Rels[] }> = [];
  constructor(private readonly worlds: World[][], private readonly far: boolean) {}

  /** f(3), f'(x), P(−1): what the formula gives. */
  private called(s: string): string | null {
    let out = s;
    for (const [name, n] of this.made) for (let k = 0; k < 4; k++) {
      const next = out.replace(new RegExp(String.raw`(?<!\p{L})${name}\s*\(\s*((?:[^()]|\([^()]*\))+)\s*\)`, 'gu'), (m, a: string) => { const by = parse(a); return by ? `(${write(put(n, 'x', by))})` : m; });
      if (next === out) break;
      out = next;
    }
    return CALLS.test(out) ? null : out;
  }
  /** Every side with what is known put in, and one letter for each quantity that is not. */
  private read(all: Rels[], facts: World): { ns: Node[][]; names: string[] } | null {
    const names: string[] = [];
    let far = false;
    const ns = all.map((r) => r.sides.map((s0) => {
      const s = this.called(percent(s0));
      if (s === null) { far = true; return null; }
      return parse(s.replace(NAME, (m, a: string, b: string, c: string | undefined) => {
        if (FN.test(a + b) || /^(?:ημ|συν|εφ|σφ|ln|log|sin|cos|tan)/.test(a + b)) return m;
        const v = facts.get(keyOf(a, b, c));
        if (v !== undefined) return `(${v})`;
        const each = [...(a + b)];
        // xy, 2αβ: letters side by side; ΒΓ is one length.
        if (b && !c && !/[_\d]/.test(m) && !/^\p{Lu}+$/u.test(a + b)) return each.map((z) => { const w = facts.get(z); if (w !== undefined) return `(${w})`; if (!names.includes(z)) names.push(z); return `(${POOL[names.indexOf(z)] ?? '?'})`; }).join('*');
        const key = keyOf(a, b, c);
        if (!names.includes(key)) names.push(key);
        return `(${POOL[names.indexOf(key)] ?? '?'})`;
      }));
    }));
    if (this.far && ns.some((r) => r.some((n) => n && degree(n) > 2.05))) return null;
    return far || names.length > POOL.length || !ns.every((r) => r.every(Boolean)) ? null : { ns: ns as Node[][], names };
  }
  private holds(a: number, b: number, rel: string, s: string, t: string): boolean {
    if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
    const off = Math.abs(a - b), same = off <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b)) || (rel === '≈' || rel === '=') && off <= Math.max(slack(t, rel === '≈'), slack(s, rel === '≈'));
    return rel === '=' ? same : rel === '≈' ? same : same ? /[≤≥]|=/.test(rel) : /[<≤]/.test(rel) ? a < b : a > b;
  }
  /** A sum that comes out, or a relation that holds whatever its letters are. */
  private always(r: Rels, facts: World): boolean {
    const got = this.read([r], facts);
    if (!got) return false;
    const [ns] = got.ns, vs = [...new Set(ns.flatMap((n) => [...variablesIn(n)]))];
    if (!vs.length) return ns.slice(1).every((n, i) => this.holds(at(ns[i], {}), at(n, {}), r.rels[i], r.sides[i], r.sides[i + 1]));
    if (r.rels.every((z) => z === '=')) {
      let seen = 0;
      for (let k = 0; k < 40; k++) {
        const p = Object.fromEntries(vs.map((v, i) => [v, (k > 12 && (k >> i) & 1 ? -1 : 1) * (0.37 + ((k * 7 + i * 5 + 3) % 23) * 0.29)])), ys = ns.map((n) => at(n, p));
        if (!ys.every(Number.isFinite)) continue;
        if (ys.some((y) => Math.abs(y - ys[0]) > 1e-8 * Math.max(1, Math.abs(y), Math.abs(ys[0])))) return false;
        seen++;
      }
      return seen >= 10;
    }
    if (vs.length > 1) return false;
    const w = whereOf([this.claim(ns, r)], vs[0]);
    return Boolean(w) && !w!.wavy && differ(everywhere, w!).lost === null;
  }
  private claim(ns: Node[], r: Rels): Claim { return { sides: ns.map((n) => write(n)), rels: r.rels.map((z) => (({ '≤': '<=', '≥': '>=', '≈': '=' } as Record<string, Rel>)[z] ?? z) as Rel) }; }
  /** The same solutions as something above: in one unknown by its solutions, in more as a multiple of the same equation. */
  private again(any: Rels[]): boolean {
    for (const old of [...this.known].reverse()) {
      const both = this.read([...old.any, ...any], this.facts);
      if (!both || !both.names.length) continue;
      const a = both.ns.slice(0, old.any.length), b = both.ns.slice(old.any.length), vs = [...new Set(both.ns.flat().flatMap((n) => [...variablesIn(n)]))];
      if (vs.length === 1) {
        const [p, q] = [whereOf(a.map((n, i) => this.claim(n, old.any[i])), vs[0]), whereOf(b.map((n, i) => this.claim(n, any[i])), vs[0])];
        if (!p || !q) continue;
        const d = differ(p, q);
        if (d.lost === null && d.extra === null && differ(everywhere, p).lost !== null) return true;
      } else if (a.length === 1 && b.length === 1 && a[0].length === 2 && b[0].length === 2 && old.any[0].rels[0] === '=' && any[0].rels[0] === '=') {
        let k = NaN, seen = 0, same = true;
        for (let i = 0; i < 24 && same; i++) {
          const p = Object.fromEntries(vs.map((v, j) => [v, (i > 7 && (i >> j) & 1 ? -1 : 1) * (0.41 + ((i * 11 + j * 7 + 2) % 19) * 0.31)])), [u, v] = [a[0], b[0]].map((n) => at(n[0], p) - at(n[1], p));
          if (!Number.isFinite(u) || !Number.isFinite(v)) continue;
          if (Math.abs(u) < 1e-6 || Math.abs(v) < 1e-9) { same = Math.abs(u) < 1e-6 && Math.abs(v) < 1e-6; continue; }
          if (Number.isNaN(k)) k = v / u; else same = Math.abs(v / u - k) <= 1e-7 * Math.abs(k);
          seen++;
        }
        if (same && seen >= 10) return true;
      }
    }
    return false;
  }
  proves(any: Rels[]): boolean {
    // 3 = 3 says nothing.
    if (any.every((r) => r.sides.every((z) => z.replace(/\s/g, '') === r.sides[0].replace(/\s/g, '')))) return false;
    if (any.length === 1) {
      if (attempt(() => this.always(any[0], this.facts))) return true;
      for (const ws of this.worlds) if (ws.length && ws.every((w) => attempt(() => this.always(any[0], new Map([...this.facts, ...w]))))) return true;
    }
    return any.every((r) => !r.rels.includes('≈')) && Boolean(attempt(() => this.again(any)));
  }
  /** What a line that stands gives to the lines after it. */
  keep(any: Rels[], sure: boolean): void {
    if (any.length === 1 && any[0].rels.every((z) => z === '=' || z === '≈')) {
      const { sides } = any[0], f = /^([fghφFGHPQRCKEVNSsvu]'*)\s*\(\s*([xt])\s*\)$/u.exec(sides[0]), n = f ? parse(sides[sides.length - 1]) : null;
      if (f && n && !CALLS.test(sides[sides.length - 1]) && [...variablesIn(n)].every((v) => v === f[2])) { this.made.set(f[1], f[2] === 'x' ? n : put(n, f[2], { k: 'var', name: 'x' })); return; }
      const m = /^(\p{L})_?([\p{L}\d]*)(?:_([\p{L}\d]+))?$/u.exec(sides[0]), last = parse(percent(sides[sides.length - 1]));
      if (m && !FN.test(sides[0]) && !/^[xyzt]$/.test(sides[0])) {
        if (last && !variablesIn(last).size && Number.isFinite(at(last, {}))) { if (sure) this.facts.set(keyOf(m[1], m[2], m[3]), at(last, {})); else this.facts.delete(keyOf(m[1], m[2], m[3])); }
      }
    }
    if (sure) this.known.push({ any });
  }
  /** A name that gets a value no one can vouch for is not known any more. */
  forget(any: Rels[]): void { this.keep(any, false); }
}

/** A line taken apart: its relations, cases together; null when its words say more than its formulas. */
function parts(t: string, strict: boolean): Rels[][] | null {
  if (strict) for (const w of bare(t.replace(/\\\p{L}+/gu, ' ')).match(/\p{L}{2,}/gu) ?? []) if (/^\p{Script=Greek}{3,}$|^[a-z]{3,}$/u.test(w) && !JOINS.test(w) && !/^(?:ημ|συν|εφ|σφ|ln|log|sin|cos|tan|cot|sqrt|frac|lim)/.test(w) && !/^\p{Lu}+$/u.test(t.match(new RegExp(w, 'iu'))?.[0] ?? '')) return null;
  if (/[∫∈∉∪∩±≠∞∅[\]{}|]|LIM|(?<!\p{L})(?:δεν|οχι|αν|εστω)(?!\p{L})/u.test(strict ? t.normalize('NFD').replace(/\u0301/g, '').normalize('NFC').replace(/\|/g, '') : '')) return null;
  const out: Rels[][] = [];
  for (const c of clauses(t)) {
    const rs = c.map((s) => taken(s.replace(/^\p{L}+\)\s*/u, '').replace(/\s+(?:τ\.?\s?μ\.?|m²|cm²|cm|m|km|€|°)\s*$/u, '')));
    if (!rs.some(Boolean)) { if (strict && SIGN.test(c.join(''))) return null; continue; }
    if (!rs.every((r): r is Rels => Boolean(r))) { if (strict) return null; continue; }
    out.push(rs);
  }
  return out;
}

export function confirm(check: StepCheck, text: string, { tidy }: Tools): StepCheck {
  const open = (l: StepLine) => l.status === 'unsure' || l.status === 'note' && SIGN.test(l.text);
  if (check.first !== null || !check.lines.slice(1).some(open)) return check;
  const read = (t: string) => flat(tidy(lims(spell(plainly(t))))).replace(/_\{\s*([\p{L}\d]+)\s*\}/gu, '_$1').replace(/_\s+(?=[\p{L}\d])/gu, '_').replace(/\$/g, ' ');
  const far = arrows(text), book = new Book(worldsOf(text), far), laws = lawsOf(text);
  let last: string | null = null, taken_ = false;
  const lines = check.lines.map((l, i): StepLine => {
    const t = attempt(() => read(l.text));
    if (!t) { last = null; return l; }
    const given = i === 0 || l.line === check.lines[0].line, stands = given || l.status === 'ok' || l.status === 'start';
    const whole = far && !stands && (BARS.test(t) || BARS.test(l.text)) ? null : attempt(() => parts(t, !stands));
    const from = last;
    // «= 4/(1 + 1) = 2» goes on from the end of the line above.
    const full = (whole ?? []).map((c) => c.map((r) => (r.sides[0] === '' ? (from === null ? null : { ...r, sides: [from, ...r.sides.slice(1)] }) : r)));
    const end = [...full].pop();
    last = end?.length === 1 && end[0] && end[0].rels.every((z) => z === '=' || z === '≈') ? end[0].sides[end[0].sides.length - 1] : null;
    const all = full.filter((c): c is Rels[] => c.every(Boolean));
    if (stands) { for (const c of all) book.keep(c, true); return l; }
    if (l.status === 'care' || !open(l)) return l;
    if (laws.has(l.line - 1) && (l.status === 'note' || !l.say)) { for (const c of all) book.keep(c, true); taken_ = true; return { line: l.line, text: l.text, status: 'ok' }; }
    if (!whole?.length || all.length !== full.length) { for (const c of attempt(() => parts(t, false)) ?? []) if (c.every((r) => r.sides[0])) book.forget(c); return l; }
    // «x = 2, x = 3»: the solutions, one after the other.
    const cases = all.length > 1 && all.every((c) => c.length === 1 && c[0].sides.length === 2 && c[0].sides[0].replace(/_?\d/, '') === all[0][0].sides[0].replace(/_?\d/, '')) ? all.map((c) => ({ ...c[0], sides: [c[0].sides[0].replace(/_?\d/, ''), c[0].sides[1]] })) : null;
    if (cases && book.proves(cases)) { book.keep(cases, true); taken_ = true; return { line: l.line, text: l.text, status: 'ok' }; }
    for (const c of all) { if (book.proves(c)) { book.keep(c, true); continue; } book.forget(c); return l; }
    taken_ = true;
    return { line: l.line, text: l.text, status: 'ok' };
  });
  if (!taken_) return check;
  return { ...check, lines, end: check.end === 'unknown' && !lines.some((l) => l.status === 'unsure' || l.status === 'care') ? 'going' : check.end };
}
