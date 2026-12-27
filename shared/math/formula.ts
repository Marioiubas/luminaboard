import { flat, spell } from './lines';
import { parseUnit } from '../quantities';

/**
 * A formula of physics or chemistry as a student types it, read by the letters of one law: «½mυ²», «(1/2)·m·v^2» and
 * «mυ²/2» are the same sum of m and v. Nothing here knows any physics: laws.ts, cases.ts and matter.ts do.
 */
const LOOK: Record<string, string> = { υ: 'v', α: 'a', Α: 'A', Β: 'B', Ε: 'E', Ζ: 'Z', Η: 'H', Ι: 'I', Κ: 'K', Μ: 'M', Ν: 'N', Ο: 'O', Ρ: 'P', Τ: 'T', Χ: 'X', κ: 'k', ο: 'o' };
const WORD = /^\p{Script=Greek}[α-ωά-ώϊϋΐΰ]{2,}$/u, INDEXED = /^((?:Δ|Σ)?.)(αρχ|τελ|ολ|πρ|μετ|κ|γων|εξ|ελ|στρ|ταλ|τρ|ρ|σ|πολ|ισ|κιν|δυν|στ|ηλ|επ|υδρ)$/u;
/** «Όσον», «από»: not a letter with an index. */
const SHORT = /^(?:[οόΟΌαάΑΆ]λ|από|απο|Από|Απο|στην|κατα)/u;
/** Capitals and υ, α that look like Latin letters are read as those; ½, ², ₀ and the decimal comma are written out. */
export function level(t: string): string {
  return flat(spell(t.normalize('NFC')))
    .replace(/[⁻⁺]?[⁰¹²³⁴-⁹]+/gu, (m) => { const n = m.normalize('NFKC').replace('−', '-').replace('+', ''); return n.length > 1 ? `^(${n})` : `^${n}`; })
    .replace(/½/g, '(1/2)').replace(/¼/g, '(1/4)').replace(/¾/g, '(3/4)').replace(/⅓/g, '(1/3)').replace(/⅔/g, '(2/3)').replace(/[₀-₉]/g, (c) => c.normalize('NFKC'))
    .replace(/(?<=\d),(?=\d)/g, '.').replace(/_\{?([\p{L}\d]+)\}?/gu, '$1').replace(/συν(?!\p{Script=Greek}{2})/gu, 'cos').replace(/ημ(?!\p{Script=Greek}{2})/gu, 'sin').replace(/εφ(?!\p{Script=Greek}{2})/gu, 'tan')
    // Words stay as they are: άρα, και. υαρχ and υτελ are a letter with an index.
    .replace(/\p{L}[\p{L}\u0301]*/gu, (w) => {
      const m = INDEXED.exec(w), latin = (z: string) => z.replace(/[υαΑΒΕΖΗΙΚΜΝΟΡΤΧκο]/gu, (c) => LOOK[c]);
      return m && !SHORT.test(w) ? latin(m[1]) + m[2] : WORD.test(w) ? w : latin(w);
    }).replace(/\$/g, ' ').replace(/ρ[ίι]ζα\s*(?=[(\d])/gu, '√');
}

const FN: Record<string, (x: number) => number> = { 'sin': Math.sin, 'cos': Math.cos, 'tan': Math.tan, 'log': Math.log10, 'ln': Math.log, '√': Math.sqrt, 'sqrt': Math.sqrt };
const SUFFIX = String.raw`(?:max|min|ολ|αρχ|τελ|πρ|μετ|ορ|κ|k|c|[0-9](?!\d*[.])|[ABΓΔ](?![\p{L}]))?'*`;
type Token = { n: number } | { f: string } | { v: string } | { o: string };
/** The letters of a law in the text; null when anything else is there. `used`: which letter is written how. */
export function tokens(s: string, letters: string[]): { list: Token[]; used: Map<string, string> } | null {
  const by = [...letters].sort((a, b) => b.length - a.length), list: Token[] = [], used = new Map<string, string>();
  let i = 0;
  while (i < s.length) {
    const rest = s.slice(i);
    let m = /^\s+/.exec(rest);
    if (m) { i += m[0].length; continue; }
    if ((m = /^\d+(?:\.\d+)?/.exec(rest))) { list.push({ n: Number(m[0]) }); i += m[0].length; continue; }
    if ((m = /^(?:[-+*/^()]|°)/.exec(rest))) { list.push({ o: m[0] }); i += m[0].length; continue; }
    const name = by.find((z) => rest.startsWith(z));
    const f = /^(?:sin|cos|tan|log|ln|√|sqrt)/.exec(rest);
    if (f && !(name && name.length > f[0].length)) { list.push({ f: f[0] }); i += f[0].length; continue; }
    if (name) {
      let whole = new RegExp(`^${name}${/\d$/.test(name) ? "'*" : SUFFIX}`, 'u').exec(rest)![0];
      // DA² is D times A², where the law has an A.
      if (whole.length === name.length + 1 && /\p{L}/u.test(whole.slice(-1)) && letters.includes(whole.slice(-1))) whole = name;
      const old = used.get(name);
      if (old !== undefined && old !== whole) return null;
      used.set(name, whole); list.push({ v: name }); i += whole.length; continue;
    }
    if (rest.startsWith('π')) { list.push({ n: Math.PI }); i += 1; continue; }
    return null;
  }
  return list.length ? { list, used } : null;
}
/** The value. `tight`: mv/qB is mv/(qB); otherwise (mv/q)·B. Both are read, and only what fails both ways is wrong. */
export function value(list: Token[], env: Record<string, number>, tight: boolean): number {
  let i = 0;
  const op = (o: string) => { const t = list[i]; return t !== undefined && 'o' in t && t.o === o; };
  const starts = () => { const t = list[i]; return t !== undefined && (!('o' in t) || t.o === '('); };
  const atom = (): number => {
    const t = list[i++];
    if (!t) return NaN;
    let v = NaN;
    if ('n' in t) v = t.n; else if ('v' in t) v = env[t.v] ?? NaN;
    else if ('f' in t) {
      if (t.f !== '√' && t.f !== 'sqrt' && op('^')) { i++; const k = atom(); return FN[t.f](arg()) ** k; }
      v = FN[t.f](t.f === '√' || t.f === 'sqrt' ? atom() : arg());
    } else if (t.o === '(') { v = sum(); if (op(')')) i++; else return NaN; } else if (t.o === '-') return -power();
    else return NaN;
    if (op('°')) { i++; v *= Math.PI / 180; }
    return v;
  };
  const power = (): number => { const b = atom(); if (op('^')) { i++; const neg = op('-'); if (neg) i++; const e = atom(); return b ** (neg ? -e : e); } return b; };
  // ημ2θ, συν30°: what stands right after the name.
  const arg = (): number => { let v = power(); while (starts() && !('f' in list[i])) v *= power(); return v; };
  const run = (): number => { let v = power(); if (tight) while (starts()) v *= power(); return v; };
  const product = (): number => { let v = run(); for (;;) { if (op('*')) { i++; v *= run(); } else if (op('/')) { i++; v /= run(); } else if (starts()) v *= run(); else return v; } };
  const sum = (): number => { let v = op('-') ? (i++, -product()) : op('+') ? (i++, product()) : product(); for (;;) { if (op('+')) { i++; v += product(); } else if (op('-')) { i++; v -= product(); } else return v; } };
  const out = sum();
  return i === list.length ? out : NaN;
}

const ONE = '(?:mol|eV|Pa|Hz|Wb|cal|atm|bar|min|rad|rpm|kWh|[pnμmcdkhMG]?(?:g|m|s|A|K|N|J|W|C|V|Ω|F|T|H|L|l|M|mol|eV|Pa|Hz|Wb|cal)|h|t)(?:\\^?-?\\d|\\^\\(-?\\d\\)|[²³])?';
/** Units, as they are in the text before υ and Τ are read as v and T. */
export const UNIT = String.raw`(?:°\s?C|${ONE}(?:\s*[*/·]\s*\(?${ONE}(?:\s*[*·]\s*${ONE})*\)?)*)(?![\p{L}\d(])`;
const factorOf = (u: string): number | null => { const s = u.replace(/\s/g, '').replace(/\^\((-?\d)\)/g, '^$1').replace(/(?<=[a-zA-ZΩ])(?=-?\d)/g, '^').replace(/^atm$/, 'atm'); return /°/.test(s) ? 1 : s === 'M' ? 1 : parseUnit(s, true)?.factor ?? null; };
/** A side that is a number: 4·10⁵ N/C, 0,5·9,8·4 = 19,6 m, −6 kg·m/s. `si`: with its unit; `raw`: as it stands. */
export function numeral(s0: string, env: Record<string, number> = {}): { raw: number; si: number; unit: string; tight: number } | null {
  const s = s0.trim().replace(/\s*\((?:S\.?\s*I\.?|[^()]*\p{L}{3}[^()]*)\)\s*\.?$/u, '').replace(/[.;,!]+\s*$/, ''), m = new RegExp(String.raw`(?<=[\d)π]\s*)(${UNIT})\s*$`, 'u').exec(s), unit = m?.[1] ?? '';
  const body = (m ? s.slice(0, m.index) : s).replace(new RegExp(String.raw`(?<=\d\s*)${UNIT}`, 'gu'), ' ').replace(/%\s*$/, '/100');
  const t = tokens(body, Object.keys(env));
  if (!t) return null;
  const raw = value(t.list, env, false), tight = value(t.list, env, true), f = unit ? factorOf(unit) : 1;
  return Number.isFinite(raw) && f !== null ? { raw, tight, si: raw * f, unit } : null;
}

/** One side after another of «Q = I²Rt = 5²·20·600 = 300000 J». `name`: the last word before the first sign. */
export interface Chain { name: string; sides: string[]; rels: string[]; text: string }
const CUT = /⇔|=>|⇒|→|->|;|,\s+|(?<=\s)(?:και|άρα|αρα|οπότε|οποτε|δηλαδή|δηλαδη|δηλ\.|με|όπου|οπου|αφού|αφου|γιατί|γιατι|όταν|ή|επομένως|τότε)(?=\s)|(?<=^|\s)(?:Άρα|Αρα|Οπότε|Οποτε|Τότε|Τοτε|άρα|αρα)(?=\s)|:\s/u;
export function chains(t: string): Chain[] {
  return t.split(CUT).flatMap((part) => {
    const bits = part.split(/([=≈≃])/).map((s) => s.trim());
    if (bits.length < 3 || /[<>≤≥≠]/.test(part)) return [];
    const name = /(?:^|[\s(,])([^\s(,=]*(?:\([^()\s]*\))?'*(?:\^2)?)$/u.exec(bits[0].replace(/\s*(?=[(])/g, ''))?.[1] ?? '';
    return [{ name, sides: bits.filter((_, i) => i % 2 === 0), rels: bits.filter((_, i) => i % 2), text: part }];
  });
}

export interface Given { si: number; raw: number; unit: string; name: string; at: number; kind: string }
const KIND: ReadonlyArray<readonly [string, string]> = [['kg', 'm'], ['m', 'l'], ['s', 't'], ['m/s', 'v'], ['m/s^2', 'a'], ['N', 'F'], ['J', 'E'], ['W', 'P'], ['V', 'V'], ['A', 'I'], ['ohm', 'R'], ['C', 'q'], ['T', 'B'], ['Hz', 'f'], ['N/m', 'k'], ['mol', 'n'], ['Pa', 'p'], ['L', 'vol'], ['m^2', 'S'], ['kg/m^3', 'ρ'], ['F', 'C'], ['N/C', 'field'], ['V/m', 'field'], ['rad/s', 'ω']];
const kinds = KIND.map(([u, k]) => [parseUnit(u, true)!.dim.join(), k] as const);
/** Every quantity the exercise gives, in SI: 20cm is 0,2 with kind «l». */
export function givens(q: string): Given[] {
  const s = level(q), out: Given[] = [];
  const NUM = String.raw`(?<![\p{L}\d.^_]|\d\*)(?:(\p{L}[\p{L}\d]{0,4}'?)\s*=\s*|(?<!\())(10\^(?:\(-?\d+\)|-?\d+)|[-+]?\d+(?:\.\d+)?(?:\s*\*\s*10\^(?:\(-?\d+\)|-?\d+))?)\s*(${UNIT.replaceAll('Ω', '[ΩΩ]')})?`;
  for (const m of s.matchAll(new RegExp(NUM, 'gu'))) {
    const v = numeral(m[2]);
    if (!v) continue;
    // ημ(10t): time, and not tonnes.
    const unit = m[3]?.trim() === 't' && /^\s*[)+\-*]/.test(s.slice(m.index! + m[0].length)) ? '' : (m[3] ?? '').replace(/\s/g, '').replace(/^([^(]*)\)$/, '$1'), f = unit ? factorOf(unit) : 1, d = unit && !/°/.test(unit) && unit !== 'M' ? parseUnit(unit.replace(/\^\((-?\d)\)/g, '^$1').replace(/(?<=[a-zA-ZΩ])(?=-?\d)/g, '^'), true) : null;
    const kind = unit === 'M' || /^mol\/L$/.test(unit) ? 'c' : /°C/.test(unit) ? 'T' : unit === 'K' ? 'T' : /eV$/.test(unit) ? 'eV' : /^(?:rad|r)\/s$/.test(unit) ? 'ω' : d ? kinds.find(([z]) => z === d.dim.join())?.[1] ?? unit : '';
      out.push({ si: /°C/.test(unit) ? v.raw + 273 : /eV$/.test(unit) ? v.raw : unit === 'M' ? v.raw : v.raw * (f ?? 1), raw: v.raw, unit, name: m[1] ?? '', at: m.index!, kind });
  }
  return out;
}
