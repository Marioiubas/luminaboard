import { parseMath, variablesIn, type Node } from './equivalence';
import { at, attempt, limitOf } from './truth';

/** What a line of a solution says, taken apart: its relations, the names in them, their values. */
export type Say = readonly [string, string];
/** One way the exercise can turn out: a value for each name. */
export type World = Map<string, number>;
export const parse = (s: string): Node | null => attempt(() => parseMath(s));
export const bare = (s: string) => s.normalize('NFD').replace(/[\u0300\u0301]/g, '').normalize('NFC').toLowerCase();
const LETTERS: Record<string, string> = { alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', varepsilon: 'ε', epsilon: 'ε', lambda: 'λ', kappa: 'κ', omega: 'ω', nu: 'ν', rho: 'ρ', xi: 'ξ', upsilon: 'υ', theta: 'θ', varphi: 'φ', phi: 'φ', mu: 'μ', pi: 'π' };
const FUNCTIONS = /^(?:arcsin|arccos|arctan|sqrt|frac|sin|cos|tan|cot|συν|ημ|εφ|σφ|abs|exp|log|ln|pi)$/iu;
const NAMES = /arcsin|arccos|arctan|sqrt|frac|sin|cos|tan|cot|συν|ημ|εφ|σφ|abs|exp|log|ln|pi/giu;
const SMALL = /^(?:να|το|τα|με|σε|αν|τη|της|οι|ως|or|is|of|if|the|in|at|as|και|άρα|αρα|για|από|έχω|έτσι|and|so)$/iu;

/** One spelling for what is typed in several: subscripts, letters in LaTeX, arrows, signs. */
export function spell(t: string): string {
  return t.replace(/\\(?:displaystyle|left|right|limits|quad|qquad|,|;|!)(?![A-Za-z])/g, ' ')
    .replace(/\\eta\s*\\mu(?![A-Za-z])/g, 'ημ ').replace(/\\sigma\s*\\upsilon\s*\\nu(?![A-Za-z])/g, 'συν ').replace(/\\(?:varepsilon|epsilon)\s*\\(?:varphi|phi)(?![A-Za-z])/g, 'εφ ')
    .replace(/\\(?:text|mathrm|operatorname)\s*\{([^{}]*)\}/g, ' $1 ')
    .replace(/\\int(?![A-Za-z])/g, '∫').replace(/\\([A-Za-z]+)/g, (m, n: string) => LETTERS[n] ?? m)
    .replace(/[₀-₉]+/g, (m) => `_${m.normalize('NFKC')}`).replace(/_\{\s*([\p{L}\d]+)\s*\}/gu, '_$1').replace(/ᵥ/g, '_ν')
    .replace(/(?<=(?:->|→|[-+(])\s*)[oοО]{2}(?!\p{L})/gu, '∞').replace(/(?<=[\dπκ²³)√}]\s*)\s[ηΗ]\s+(?=[\p{L}](?:_?\d)?\s*[=<>])/gu, ' ή ')
    .replace(/[−–]/g, '-').replace(/\\cdot|\\times|[·×⋅∙]/g, '*').replace(/\\pm|\+\/-/g, '±').replace(/\u0374|΄|′|’/g, "'");
}
/** \\frac{x²}{4} as (x²)/(4) and \\sqrt{3} as √(3), the way it is typed without LaTeX: what looks for one form finds both. */
export function flat(t: string): string {
  let s = t.replace(/[⁻⁺⁰¹²³⁴-⁹]*ˣ/g, (m) => (m === 'ˣ' ? '^x' : `^(${m.replace(/⁻/g, '-').replace(/⁺/g, '+').normalize('NFKC')})`)).replace(/\\ /g, ' ').replace(/\\sqrt\s*(\d)(?!\d)/g, '√$1').replace(/\^\s*\{\s*(\d+|\p{L})\s*\}(?![\d\p{L}])/gu, '^$1').replace(/\\[dtc]frac(?![A-Za-z])/g, '\\frac').replace(/\\frac\s*(\d)\s*(?=[\d\p{L}{\\])/gu, '\\frac{$1}').replace(/\\frac\s*([\p{L}])\s*(?=[\d\p{L}{])/gu, '\\frac{$1}').replace(/(\\frac\s*\{[^{}]*\})\s*([\d\p{L}])/gu, '$1{$2}');
  const one = (z: string) => (/^\s*(?:\d+|[\p{L}])\s*$/u.test(z) ? z.trim() : `(${z.trim()})`);
  for (let k = 0; k < 8; k++) {
    const n = s.replace(/\\sqrt\s*\{([^{}]*)\}/g, (_m, z: string) => `√${/^\s*\d+\s*$/.test(z) ? z.trim() : `(${z.trim()})`}`).replace(/\\frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/gu, (m, u: string, v: string, i: number, w: string) => (/(?:^|[-+=(,;:⇔<>])\s*$/.test(w.slice(0, i)) && !/^\s*[\^\p{L}\d(√\\]/u.test(w.slice(i + m.length)) ? `${one(u)}/${one(v)}` : `(${one(u)}/${one(v)})`));
    if (n === s) return s;
    s = n;
  }
  return s;
}
/** LIM(to|side): a limit, before the arrow is taken for «therefore». */
export const lims = (t: string) => t.replace(/\\?lim\s+([^=<>;→]+?)\s*,?\s*(?:όταν|οταν|καθώς|καθως)\s+(?:το\s+)?x\s*(?:→|->|τείνει\s+στο|τεινει\s+στο)\s*([-+]?\s*(?:∞|[\d.,/π]*[\dπ])[⁺⁻]?)/gu, 'lim(x→$2) $1').replace(/\\?lim\s*(?:_\s*\{\s*x\s*(?:→|\\to|\\rightarrow|->)\s*([^{}]+)\}|_?\s*\(\s*x\s*(?:→|\\to|->)\s*([^()]+)\)|_?\s*x\s*(?:→|\\to|->)\s*([-+]?(?:∞|\\infty|[\d.,/π]+)[+⁺⁻-]?))/gu, (_m, a?: string, b?: string, c?: string) => ` LIM«${(a ?? b ?? c ?? '').trim()}» `);

/** The relations of a line; «ή» between two of them leaves them together, as cases. */
export function clauses(t: string): string[][] {
  const kept = t.replace(/«[^»]*»/g, (m) => m.replace(/\p{L}/gu, 'Ω')).replace(/\\?\p{L}[\p{L}\u0300-\u036f]*/gu, (w) => (/^(?:ή|or|\\lor|\\vee)$/u.test(w) ? '§' : w.startsWith('\\') || w === 'LIM' || FUNCTIONS.test(w) || (w.replace(NAMES, '').length < 3 && !SMALL.test(w)) ? w : '¦'));
  return kept.split(/[¦⇔;&]|(?<=\s)\|(?=\s)|,\s+|,(?!(?<=\d,)\d)(?=\s*[\p{L}_\d]+\s*=)|\.\s+|:|\.$/u).map((s) => s.split('§').map((z) => z.trim().replace(/^[,.\s]+|[,.\s]+$/g, '').replace(/^(?:[ℝR]\s+)?[ηΗοΟ]\s+(?=\S)/u, '')).filter(Boolean)).filter((s) => s.length);
}

/** The names of a world put into an expression. The value, or null when a letter is left. */
export function valueIn(s: string, w: World): { v: number; used: string[] } | null {
  const used: string[] = [];
  const out = s.replace(/(?<![\p{L}\\])([\p{L}])\s*('?)\s*\(\s*([^()]+)\s*\)/gu, (m, f: string, d: string, x: string) => {
    const n = parse(x), key = n && !variablesIn(n).size ? `${f}${d}(${+at(n, {}).toFixed(9)})` : `${f}${d}(${x.trim()})`, v = w.get(key);
    if (v === undefined) return m;
    used.push(key);
    return `(${v})`;
  }).replace(/([\p{L}])_?([\p{L}\d]*)(?:_([\p{L}\d]+))?('?)/gu, (m, a: string, b: string, c: string | undefined, d: string) => {
    if (FUNCTIONS.test(a + b)) return m;
    const whole = `${a}${b ? `_${b}` : ''}${c ? `_${c}` : ''}${d}`;
    const v = w.get(whole);
    if (v !== undefined) { used.push(whole); return `(${v})`; }
    // αω, νω: two names side by side.
    const each = [...(a + b)].map((z) => w.get(z));
    if (b && !c && !d && !/_/.test(m) && each.every((z) => z !== undefined)) { used.push(...(a + b)); return each.map((z) => `(${z})`).join('*'); }
    return m;
  });
  const n = parse(out);
  if (!n || variablesIn(n).size) return null;
  const v = at(n, {});
  return Number.isFinite(v) ? { v, used } : null;
}
export const loose = (s: string) => /\d[.,]\d/.test(s);
export const close = (p: number, q: number, by: number) => Math.abs(p - q) <= by * Math.max(1, Math.abs(p), Math.abs(q));

/** α₁₅ = α₁ + 15ω: every side that can be worked out has the same value. Null when there is nothing to compare. */
export function agrees(s: string, w: World): { ok: boolean; used: string[] } | null {
  if (/[<>≠±∈]|LIM/.test(s)) return null;
  const sides = s.split(/=|≈/).map((z) => z.trim());
  if (sides.length < 2 || sides.some((z) => !z)) return null;
  const got = sides.flatMap((z) => { const v = valueIn(z, w); return v ? [{ ...v, z }] : []; });
  const used = got.flatMap((g) => g.used);
  if (got.length < 2 || !used.length) return null;
  const by = s.includes('≈') || got.some((g) => loose(g.z)) ? 0.012 : 1e-6;
  return { ok: got.every((g) => close(g.v, got[0].v, by)), used };
}

export const NUM = String.raw`-?\s*(?:\d+(?:[.,]\d+)?(?:\s*/\s*\d+)?|\(\s*-?\d+\s*/\s*\d+\s*\)|√\d+)`;
export const numberIn = (s: string): number => { const n = parse(s.trim()); return n && !variablesIn(n).size ? at(n, {}) : NaN; };


/* ---------- Limits ---------- */

export const goes = (to0: string): { to: number; node: Node | null; side: 1 | -1 | 0 } | null => {
  let to = to0.replace(/\\infty/g, '∞').trim();
  const side = /[+⁺]\s*$/.test(to) ? 1 : /[-⁻−]\s*$/.test(to) ? -1 : 0;
  to = to.replace(/\s*\^?\s*\{?\s*[+⁺⁻−-]\s*\}?$/, '');
  if (/∞/.test(to)) return { to: /^\s*[-−]/.test(to) ? -Infinity : Infinity, node: null, side: 0 };
  const n = parse(to);
  return n && !variablesIn(n).size ? { to: at(n, {}), node: n, side } : null;
};
export const LIMIT = /LIM«([^»]*)»\s*(.+)$/u;
/** A limit as it stands in a line, worked out. */
export function limitIn(s: string, f: Node | null): number | null {
  const m = LIMIT.exec(s);
  if (!m || (s.match(/LIM/g) ?? []).length !== 1 || !/^\s*LIM/.test(s) || /[[\]]/.test(s)) return null;
  const g = goes(m[1]), body = /^\s*(?:f\s*\(\s*x\s*\)|\(\s*f\s*\(\s*x\s*\)\s*\))\s*$/.test(m[2]) ? f : /[fghF]\s*'?\s*\(/.test(m[2]) ? null : parse(m[2]);
  if (!g || !body || [...variablesIn(body)].some((v) => v !== 'x')) return null;
  const v = attempt(() => limitOf(body, g.to, g.node, g.side));
  if (v === null || !Number.isFinite(g.to)) return v;
  // Held against numbers close by, so that what is said is certain.
  const near = (g.side ? [g.side] : [1, -1]).map((k) => at(body, { x: g.to + k * 1e-4 }));
  return near.every((z) => Number.isFinite(v) ? close(z, v, 0.02) : Math.abs(z) > 20 && Math.sign(z) === Math.sign(v)) ? v : null;
}
export const infinite = (s: string): number | null => (/^\(?\s*\+?\s*(?:∞|\\infty)\s*\)?$/.test(s) ? Infinity : /^\(?\s*-\s*(?:∞|\\infty)\s*\)?$/.test(s) ? -Infinity : null);
