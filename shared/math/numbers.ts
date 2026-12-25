import { normalizeMath, parseMath, variablesIn, type Node } from './equivalence';
import { numberOf } from './study';

/* ---------- Numbers in the place of letters: R = V/I, R = 12/3 ---------- */

export const fill = (n: Node, by: Map<string, Node>): Node =>
  n.k === 'var' ? by.get(n.name) ?? n
    : n.k === 'bin' ? { ...n, a: fill(n.a, by), b: fill(n.b, by) }
      : n.k === 'neg' || n.k === 'fn' ? { ...n, a: fill(n.a, by) } : n;
export const near = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b));
export const plainNumber = (n: Node) => variablesIn(n).size === 0;
/** Every number written in it, and every sum of numbers alone. */
export function numbersIn(n: Node, into: Node[] = []): Node[] {
  if (plainNumber(n)) into.push(n);
  if (n.k === 'bin') { numbersIn(n.a, into); numbersIn(n.b, into); } else if (n.k === 'neg' || n.k === 'fn') numbersIn(n.a, into);
  return into;
}
/**
 * The same formula with numbers for some of its letters? «yes» when numbers of the new line, put in for the
 * letters that are gone, give exactly this line; «maybe» when it cannot be ruled out (v² may have become 9);
 * «no» when no letter is gone, or the formula does not depend on those that are.
 */
export function putIn(old: string[], next: string[]): 'yes' | 'maybe' | 'no' {
  const was = old.map((s) => parseMath(s)), now = next.map((s) => parseMath(s));
  const of = (ns: Node[]) => new Set(ns.flatMap((n) => [...variablesIn(n)]));
  const had = of(was), has = of(now);
  const gone = [...had].filter((v) => !has.has(v));
  if (!gone.length) return 'no';
  const others = [...new Set([...had, ...has])].filter((v) => !gone.includes(v));
  // What stays a letter gets a value of its own, two times.
  const at = [[1.37, 0.61], [2.83, 1.19]].map(([a, d]) => new Map(others.map((v, i) => [v, { k: 'num', n: BigInt(Math.round((a + i * d) * 100)), d: 100n } as Node])));
  const value = (n: Node, by: Map<string, Node>) => numberOf(fill(n, by), 0);
  const trial = (k: number) => new Map([...at[0], ...gone.map((v, i): [string, Node] => [v, { k: 'num', n: BigInt(k + 7 * i), d: 5n }])]);
  if (was.every((n) => { const [p, q] = [value(n, trial(9)), value(n, trial(23))]; return near(p, q) || Math.abs(p) + Math.abs(q) < 1e-12; })) return 'no';
  const maybe = gone.some((v) => !/^x$/i.test(v)) ? 'maybe' : 'no';
  if ([...has].some((v) => !had.has(v)) || now.every((n) => n.k !== 'bin')) return maybe;
  const seen = new Set<number>();
  // 3·10^8 is one number, also in the middle of a product.
  const powers = next.flatMap((s) => [...normalizeMath(s).matchAll(/\d+(?:[.,]\d+)?\s*\*\s*10\s*\^\s*(?:\(\s*-?\d+\s*\)|-?\d+)/g)].map((m) => parseMath(m[0])));
  const numbers = [...now.flatMap((n) => numbersIn(n)), ...powers].filter((n) => { const v = numberOf(n, 0); return Number.isFinite(v) && !seen.has(v) && Boolean(seen.add(v)); });
  if (numbers.length ** gone.length > 20000) return maybe;
  const want = at.map((by) => now.map((n) => value(n, by)));
  const pick = (i: number, by: Array<[string, Node]>): boolean => {
    if (i < gone.length) return numbers.some((n) => pick(i + 1, [...by, [gone[i], n]]));
    return at.every((m, j) => { const got = was.map((n) => value(n, new Map([...m, ...by]))); return got.every((g, q) => near(g, want[j][q])) || (got.length === 2 && near(got[0], want[j][1]) && near(got[1], want[j][0])); });
  };
  return pick(0, []) ? 'yes' : maybe;
}

const SI = 'kg|mol|rad|Hz|Wb|Pa|[msNJWVAΩ\u2126KCFTHLM]';
/** Not the unit itself: 3 mA is not 3, so what follows may differ by a power of ten. */
const SCALED = 'km|cm|dm|mm|nm|μm|µm|mg|g|mA|μA|µA|kΩ|k\u2126|MΩ|mV|kV|kJ|MJ|kW|MW|kWh|kPa|atm|bar|mL|ml|min|h|mT|μF|µF|nF|mH|kHz|MHz|kN|μC|µC|nC|MeV|keV|eV';
const UNIT = `(?:${SCALED}|${SI})(?![\\p{L}])(?:\\s*\\^?\\{?-?\\d\\}?(?![\\d.,])|[²³])?`;
const UNITS = new RegExp(`((?:(?<![\\p{L}_]\\d*)\\d|\\d\\})\\)?)(\\s*)(${UNIT}(?:\\s*[*/·]\\s*\\(?${UNIT}(?:\\s*[*·]?\\s*${UNIT}\\))?)*)`, 'gu');
const plainUnits = (s: string) => s.replace(/\\(?:text|mathrm|rm|textrm)\s*\{\s*([^{}]*?)\s*\}/g, ' $1').replace(/\\[,;: ]|~/g, ' ').replace(/\\(?:Omega|Ω)(?![A-Za-z])/g, 'Ω').replace(/\\cdot(?![A-Za-z])/g, '·');
/** Without the units after its numbers; null when it has none. */
export function bare(s: string): { s: string; scaled: boolean; spaced: boolean } | null {
  let scaled = false, spaced = true, any = false;
  const flat = plainUnits(s);
  const t = flat.replace(UNITS, (_, n: string, gap: string, u: string) => {
    any = true;
    if (!gap) spaced = false;
    if (new RegExp(`(?<!\\p{L})(?:${SCALED})(?!\\p{L})`, 'u').test(u)) scaled = true;
    return `${n} `;
  });
  return any ? { s: t.trim(), scaled, spaced } : null;
}
const FACTOR: Record<string, number> = {
  km: 3, cm: -2, dm: -1, mm: -3, nm: -9, μm: -6, µm: -6, g: -3, mg: -6, mA: -3, μA: -6, µA: -6, kΩ: 3, 'k\u2126': 3, MΩ: 6, mV: -3, kV: 3, kJ: 3, MJ: 6, kW: 3, MW: 6, kPa: 3,
  mL: -3, ml: -3, mT: -3, μF: -6, µF: -6, nF: -9, mH: -3, kHz: 3, MHz: 6, kN: 3, μC: -6, µC: -6, nC: -9, MeV: 6, keV: 3,
};
/** 3 mA as 3·10^-3: every unit after a number turned into the basic one. */
export function inSI(s: string): string {
  return plainUnits(s).replace(UNITS, (_, n: string, _gap: string, u: string) => {
    let down = false;
    const factors = [...u.matchAll(/([/(*·])|(\p{L}+)(?:\s*\^?\{?(-?\d)\}?|([²³]))?/gu)].flatMap((m) => {
      if (m[1]) { if (m[1] === '/') down = true; return []; }
      const p = Number(m[3] ?? (m[4] === '²' ? 2 : m[4] === '³' ? 3 : 1)) * (down ? -1 : 1);
      return m[2] === 'min' ? [`60^(${p})`] : m[2] === 'h' ? [`3600^(${p})`] : m[2] === 'kWh' ? [`3600000^(${p})`] : FACTOR[m[2]] ? [`10^(${FACTOR[m[2]] * p})`] : [];
    });
    return `${n}${factors.map((f) => `¤${f}`).join('')} `;
  }).replace(/(\d+(?:[.,]\d+)?)((?:¤\d+\^\([^)]*\))+)/g, (_, n: string, f: string) => `(${n}${f.replace(/¤/g, '*')})`).replace(/¤/g, '*').trim();
}
/** Is b the number a, as far as b is written out? 1.71 for 12/7, 3.98·10^-19. */
export function rounded(a: Node, b: Node, text: string): 'same' | 'rounded' | 'whole' | 'no' {
  const p = numberOf(a, 0), q = numberOf(b, 0);
  if (near(p, q)) return 'same';
  const m = /^[-+]?\d+(?:[.,](\d+))?\s*(?:(?:\*|·|×|\\cdot|\\times)\s*10\s*\^\s*[({]?\s*(-?\d+)\s*[)}]?)?$/.exec(text.trim());
  if (!m || !Number.isFinite(p)) return 'no';
  if (Math.abs(p - q) > 0.51 * 10 ** (Number(m[2] ?? 0) - (m[1]?.length ?? 0))) return 'no';
  return m[1] ? 'rounded' : Math.abs(q) >= 10 && !m[2] ? 'whole' : 'no';
}
