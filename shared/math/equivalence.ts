/**
 * Do two expressions (or two equations) mean the same thing?
 *
 * Three checks, strongest first:
 *  1. Exact: both sides are brought to one fraction of polynomials with exact (BigInt) coefficients.
 *     For expressions without roots, logarithms or trigonometry this settles the question either way.
 *  2. Real points: both are worked out at many points of the whole real line (negative values, zero,
 *     whole numbers where denominators vanish, very small and very large values). One point where both
 *     exist and differ is a counterexample.
 *  3. Domains: where one exists and the other does not. Single points (x²/x at 0) and whole regions
 *     (ln x² against 2 ln x) are told apart.
 *
 * When none of them settles it the answer is `inconclusive`, never a guess.
 *
 * Physical formulas (v, m, F, t…) are about positive quantities, so v = √(v²) is fine there; with
 * mathematical variables only (x, y, a, α…) √(x²) is |x|, not x.
 */

// ---------- Reading ----------

export type Node =
  | { k: 'num'; n: bigint; d: bigint }
  | { k: 'const'; name: 'pi' | 'e' }
  | { k: 'var'; name: string }
  | { k: 'bin'; op: '+' | '-' | '*' | '/' | '^'; a: Node; b: Node }
  | { k: 'neg'; a: Node }
  | { k: 'fn'; name: string; a: Node };

const FUNCTIONS: Record<string, string> = {
  arcsin: 'asin', arccos: 'acos', arctan: 'atan', sqrt: 'sqrt', sin: 'sin', cos: 'cos', tan: 'tan', cot: 'cot', ημ: 'sin', συν: 'cos', εφ: 'tan', σφ: 'cot',
  abs: 'abs', exp: 'exp', ln: 'ln', log: 'log',
};
const FUNCTION_NAMES = Object.keys(FUNCTIONS).sort((a, b) => b.length - a.length);
const SUPERSCRIPTS: Record<string, string> = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-', 'ⁿ': 'n' };

const GREEK: Record<string, string> = { alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', theta: 'θ', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', rho: 'ρ', tau: 'τ', phi: 'φ', omega: 'ω' };

const ROOT = /\\?sqrt\s*\[\s*([^[\]]{1,8}?)\s*\]\s*|[∛∜]\s*|(?<![\p{L}\d)}\]])([³⁴⁵⁶⁷⁸⁹])\s*√\s*/u;
/** \sqrt[3]{x}, ∛x and ³√x are x^(1/3), not √3·x. */
function roots(s: string): string {
  for (let guard = 0; guard < 12; guard++) {
    const m = ROOT.exec(s);
    if (!m) break;
    const from = m.index + m[0].length, n = m[1] ?? (m[2] ? SUPERSCRIPTS[m[2]] : m[0][0] === '∛' ? '3' : '4');
    let end = from;
    if (/[({]/.test(s[from] ?? '')) {
      for (let d = 0; end < s.length; end++) { if (/[({]/.test(s[end])) d++; else if (/[)}]/.test(s[end]) && !--d) { end++; break; } }
    } else end += /^(?:\d+(?:[.,]\d+)?|\p{L})/u.exec(s.slice(from))?.[0].length ?? 0;
    if (end === from) break;
    const under = s.slice(from, end).replace(/^[({]([\s\S]*)[)}]$/, '$1');
    s = `${s.slice(0, m.index)}(((${under}))^(1/(${n})))${s.slice(end)}`;
  }
  return s;
}

/** LaTeX and typed notation to one plain form. */
export function normalizeMath(src: string): string {
  let s = roots(src)
    .replace(/\$/g, '')
    // \log_28 is log₂8, and \log_{10}100 is not log of base 10100.
    .replace(/log\s*_\s*\{\s*(\d+)\s*\}|\\log\s*_\s*(\d)(?=\d)/g, (_m, p?: string, q?: string) => ` log_${p ?? q} `)
    .replace(/[½¼¾]/g, (m) => ({ '½': '(1/2)', '¼': '(1/4)' })[m] ?? '(3/4)')
    .replace(/\\(?:left|right|,|;|!|quad|displaystyle)(?![A-Za-z])/g, ' ')
    .replace(/\\(?:cdot|times)(?![A-Za-z])|[·×⋅∙]/g, '*')
    .replace(/÷/g, '/')
    .replace(/[−–]/g, '-')
    .replace(/_\{([^{}]{1,12})\}/g, (_m, sub: string) => `_${sub.replace(/[^\p{L}\p{N}]/gu, '')}`)
    .replace(/\\pm(?![A-Za-z])/g, '±')
    .replace(/\\eta\s*\\mu(?![A-Za-z])/g, ' ημ ')
    .replace(/\\sigma\s*\\upsilon\s*\\nu(?![A-Za-z])/g, ' συν ')
    .replace(/\\varepsilon\s*\\varphi(?![A-Za-z])/g, ' εφ ')
    .replace(/\\([a-z]+)/g, (m, name: string) => GREEK[name] ?? m)
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻ⁿ]+/g, (m) => `^(${[...m].map((c) => SUPERSCRIPTS[c]).join('')})`)
    // \frac12, \frac6x, \frac{x}2: a part of one sign needs no braces.
    .replace(/(\\[dt]?frac)\s*([\dα-ωπ]|(?<=\s)[a-zA-Z])(?=\s*[\d\p{L}{])/gu, '$1{$2}').replace(/(\\[dt]?frac\s*\{[^{}]*\})\s*([\d\p{L}])/gu, '$1{$2}');
  for (let i = 0; i < 6; i++) {
    const next = s
      .replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '(($1)/($2))')
      .replace(/\\sqrt\s*\{([^{}]*)\}/g, 'sqrt($1)')
      .replace(/\^\s*\{([^{}]*)\}/g, '^($1)')
      .replace(/\\(?:text|mathrm|operatorname)\s*\{([^{}]*)\}/g, '$1');
    if (next === s) break;
    s = next;
  }
  return s
    .replace(/√\s*/g, 'sqrt')
    .replace(/\\/g, ' ')
    .replace(/\{/g, '(')
    .replace(/\}/g, ')')
    .replace(/\[/g, '(')
    .replace(/\]/g, ')')
    .replace(/\*\*/g, '^')
    .replace(/(^|[^\p{L}])([fgh])\s*\(\s*x\s*\)/gu, '$1y')
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/\|([^|]+)\|/g, 'abs($1)')
    .trim();
}

type Tok = { k: 'num'; v: string } | { k: 'var'; v: string } | { k: 'const'; v: 'pi' | 'e' } | { k: 'fn'; v: string; base?: string } | { k: 'op'; v: string };

function tokenize(s: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const rest = s.slice(i);
    if (/^\s/.test(rest)) {
      i++;
      continue;
    }
    const num = /^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/.exec(rest);
    if (num) {
      out.push({ k: 'num', v: num[0] });
      i += num[0].length;
      continue;
    }
    if (/^\p{L}/u.test(rest)) {
      const lower = rest.toLowerCase();
      const fn = FUNCTION_NAMES.find((n) => lower.startsWith(n));
      if (fn) {
        // log_2(x): the base is written low.
        const low = fn === 'log' ? /^_(\d+)/.exec(rest.slice(3)) : null;
        out.push({ k: 'fn', v: FUNCTIONS[fn], ...(low && Number(low[1]) > 1 ? { base: low[1] } : {}) });
        i += fn.length + (low ? low[0].length : 0);
        continue;
      }
      if (lower.startsWith('pi') || rest[0] === 'π') {
        out.push({ k: 'const', v: 'pi' });
        i += rest[0] === 'π' ? 1 : 2;
        continue;
      }
      // One letter is one quantity; an index belongs to it (v0, v_0, m1).
      const v = /^\p{L}(?:_[\p{L}\p{N}]+|\d+)?'?/u.exec(rest)![0];
      if (v === 'e') out.push({ k: 'const', v: 'e' });
      else out.push({ k: 'var', v: v.replace('_', '') });
      i += v.length;
      continue;
    }
    if ('+-*/^()'.includes(rest[0])) {
      out.push({ k: 'op', v: rest[0] });
      i++;
      continue;
    }
    throw new Error(`Unexpected "${rest[0]}"`);
  }
  return out;
}

const int = (v: number): Node => ({ k: 'num', n: BigInt(v), d: 1n });

function numberNode(text: string): Node {
  const m = /^(\d*)\.?(\d*)(?:e([+-]?\d+))?$/.exec(text)!;
  const exp = Number(m[3] || 0) - m[2].length;
  if (Math.abs(exp) > 60) throw new Error('Number out of range');
  const digits = BigInt(`${m[1]}${m[2]}` || '0');
  return exp >= 0 ? { k: 'num', n: digits * 10n ** BigInt(exp), d: 1n } : { k: 'num', n: digits, d: 10n ** BigInt(-exp) };
}

/** Reads plain or LaTeX algebra; throws when it cannot. */
export function parseMath(src: string): Node {
  const s = normalizeMath(src);
  if (!s || s.length > 300) throw new Error('Nothing to read, or too long');
  const toks = tokenize(s);
  let p = 0;
  const op = (v: string) => toks[p]?.k === 'op' && toks[p].v === v;
  const bin = (o: '+' | '-' | '*' | '/' | '^', a: Node, b: Node): Node => ({ k: 'bin', op: o, a, b });
  const startsFactor = () => {
    const t = toks[p];
    return Boolean(t && (t.k !== 'op' || t.v === '('));
  };
  function sum(): Node {
    let left = product();
    while (op('+') || op('-')) {
      const o = toks[p++].v as '+' | '-';
      left = bin(o, left, product());
    }
    return left;
  }
  function product(): Node {
    let left = signed();
    for (;;) {
      if (op('*') || op('/')) {
        const o = toks[p++].v as '*' | '/';
        left = bin(o, left, signed());
      } else if (startsFactor()) left = bin('*', left, power());
      else return left;
    }
  }
  function signed(): Node {
    if (op('-')) {
      p++;
      return { k: 'neg', a: signed() };
    }
    if (op('+')) {
      p++;
      return signed();
    }
    return power();
  }
  function power(): Node {
    const base = atom();
    if (!op('^')) return base;
    p++;
    return bin('^', base, signed());
  }
  function atom(): Node {
    const t = toks[p++];
    if (!t) throw new Error('Unexpected end');
    if (t.k === 'num') return numberNode(t.v);
    if (t.k === 'const') return { k: 'const', name: t.v };
    if (t.k === 'var') return { k: 'var', name: t.v };
    if (t.k === 'op') {
      if (t.v !== '(') throw new Error('Unexpected sign');
      const inner = sum();
      if (!op(')')) throw new Error('Missing )');
      p++;
      return inner;
    }
    // sin^2 x is (sin x)^2.
    let exponent: Node | null = null;
    if (op('^')) {
      p++;
      exponent = atom();
    }
    let arg: Node;
    if (op('(')) arg = atom();
    else {
      // Without brackets the argument is the numbers and letters that follow: ημ2x, sin ωt, √2gh stops at the first for a root.
      if (!startsFactor()) throw new Error('A function needs an argument');
      arg = power();
      if (t.v !== 'sqrt') while (toks[p] && (toks[p].k === 'num' || toks[p].k === 'var' || toks[p].k === 'const')) arg = bin('*', arg, power());
    }
    const call: Node = t.base && t.base !== '10' ? bin('/', { k: 'fn', name: 'ln', a: arg }, { k: 'fn', name: 'ln', a: numberNode(t.base) }) : { k: 'fn', name: t.v, a: arg };
    return exponent ? bin('^', call, exponent) : call;
  }
  const out = sum();
  if (p < toks.length) throw new Error('Unexpected text at the end');
  return out;
}

export function variablesIn(n: Node, into = new Set<string>()): Set<string> {
  if (n.k === 'var') into.add(n.name);
  else if (n.k === 'bin') {
    variablesIn(n.a, into);
    variablesIn(n.b, into);
  } else if (n.k === 'neg' || n.k === 'fn') variablesIn(n.a, into);
  return into;
}

function renameVars(n: Node, names: Map<string, string>): Node {
  if (n.k === 'var') return { k: 'var', name: names.get(n.name) ?? n.name };
  if (n.k === 'bin') return { ...n, a: renameVars(n.a, names), b: renameVars(n.b, names) };
  if (n.k === 'neg' || n.k === 'fn') return { ...n, a: renameVars(n.a, names) } as Node;
  return n;
}

/** Capital and small letters are the same quantity («V», «v») unless one side uses both (M and m). */
function unifyCase(a: Node, b: Node): [Node, Node] {
  const va = variablesIn(a);
  const vb = variablesIn(b);
  const swap = (s: string) => (s[0] === s[0].toLowerCase() ? s[0].toUpperCase() : s[0].toLowerCase()) + s.slice(1);
  const both = new Set<string>();
  for (const set of [va, vb]) for (const v of set) if (swap(v) !== v && set.has(swap(v))) both.add(v.toLowerCase());
  const map = (set: Set<string>) => new Map([...set].filter((v) => !both.has(v.toLowerCase())).map((v) => [v, v[0].toLowerCase() + v.slice(1)]));
  return [renameVars(a, map(va)), renameVars(b, map(vb))];
}

// ---------- Exact form: one fraction of polynomials ----------

interface Frac {
  n: bigint;
  d: bigint;
}
type Poly = Map<string, Frac>;
interface Ratio {
  num: Poly;
  den: Poly;
  /** Only variables, numbers, π and e: a non-zero difference is a real difference. */
  pure: boolean;
}

const MAX_TERMS = 300;
const abs = (x: bigint) => (x < 0n ? -x : x);
function gcd(a: bigint, b: bigint): bigint {
  while (b) [a, b] = [b, a % b];
  return abs(a);
}
function frac(n: bigint, d: bigint): Frac {
  if (d < 0n) [n, d] = [-n, -d];
  const g = gcd(n, d) || 1n;
  return { n: n / g, d: d / g };
}
function addTo(p: Poly, key: string, c: Frac): void {
  const cur = p.get(key);
  const next = cur ? frac(cur.n * c.d + c.n * cur.d, cur.d * c.d) : c;
  if (next.n === 0n) p.delete(key);
  else p.set(key, next);
}
const constant = (n: bigint, d = 1n): Poly => (n === 0n ? new Map() : new Map([['', frac(n, d)]]));
const single = (name: string): Poly => new Map([[`${name}^1`, { n: 1n, d: 1n }]]);

function mulKey(a: string, b: string): string {
  const powers = new Map<string, number>();
  for (const part of [...a.split('\u0001'), ...b.split('\u0001')]) {
    if (!part) continue;
    const at = part.lastIndexOf('^');
    const name = part.slice(0, at);
    powers.set(name, (powers.get(name) || 0) + Number(part.slice(at + 1)));
  }
  return [...powers.entries()].sort(([x], [y]) => (x < y ? -1 : 1)).map(([n, e]) => `${n}^${e}`).join('\u0001');
}
function addPoly(a: Poly, b: Poly, sign: 1n | -1n = 1n): Poly {
  const out: Poly = new Map(a);
  for (const [k, c] of b) addTo(out, k, { n: c.n * sign, d: c.d });
  return out;
}
function mulPoly(a: Poly, b: Poly): Poly {
  if (a.size * b.size > MAX_TERMS * 20) throw new Error('Too large');
  const out: Poly = new Map();
  for (const [ka, ca] of a) for (const [kb, cb] of b) addTo(out, mulKey(ka, kb), frac(ca.n * cb.n, ca.d * cb.d));
  if (out.size > MAX_TERMS) throw new Error('Too large');
  return out;
}

const keyOf = (r: Ratio) => {
  const show = (p: Poly) => [...p.entries()].sort(([x], [y]) => (x < y ? -1 : 1)).map(([k, c]) => `${c.n}/${c.d}*${k}`).join('+');
  return `${show(r.num)}|${show(r.den)}`;
};

/** A whole-number exponent, when the node is one. */
function wholeNumber(n: Node): number | null {
  if (n.k === 'num' && n.d === 1n && n.n <= 12n) return Number(n.n);
  if (n.k === 'neg') {
    const v = wholeNumber(n.a);
    return v === null ? null : -v;
  }
  return null;
}

function toRatio(n: Node): Ratio {
  const one = constant(1n);
  switch (n.k) {
    case 'num':
      return { num: constant(n.n, n.d), den: one, pure: true };
    case 'const':
    case 'var':
      return { num: single(n.k === 'var' ? n.name : `#${n.name}`), den: one, pure: true };
    case 'neg': {
      const a = toRatio(n.a);
      return { ...a, num: mulPoly(a.num, constant(-1n)) };
    }
    case 'fn': {
      // An unknown of its own, named by what is inside it.
      return { num: single(`${n.name}(${keyOf(toRatio(n.a))})`), den: one, pure: false };
    }
    case 'bin': {
      const a = toRatio(n.a);
      if (n.op === '^') {
        const e = wholeNumber(n.b);
        if (e === null) return { num: single(`pow(${keyOf(a)};${keyOf(toRatio(n.b))})`), den: one, pure: false };
        if (e < 0 && !a.num.size) throw new Error('Division by zero');
        let num = one;
        let den = one;
        for (let i = 0; i < Math.abs(e); i++) {
          num = mulPoly(num, a.num);
          den = mulPoly(den, a.den);
        }
        return e < 0 ? { num: den, den: num, pure: a.pure } : { num, den, pure: a.pure };
      }
      const b = toRatio(n.b);
      const pure = a.pure && b.pure;
      if (n.op === '*') return { num: mulPoly(a.num, b.num), den: mulPoly(a.den, b.den), pure };
      if (n.op === '/') {
        if (!b.num.size) throw new Error('Division by zero');
        return { num: mulPoly(a.num, b.den), den: mulPoly(a.den, b.num), pure };
      }
      return { num: addPoly(mulPoly(a.num, b.den), mulPoly(b.num, a.den), n.op === '+' ? 1n : -1n), den: mulPoly(a.den, b.den), pure };
    }
  }
}

function exactly(a: Node, b: Node, equation: boolean): 'equal' | 'different' | 'unknown' {
  let ra: Ratio;
  let rb: Ratio;
  try {
    ra = toRatio(a);
    rb = toRatio(b);
    if (!equation) {
      const diff = addPoly(mulPoly(ra.num, rb.den), mulPoly(rb.num, ra.den), -1n);
      if (!diff.size) return 'equal';
      return ra.pure && rb.pure ? 'different' : 'unknown';
    }
  } catch {
    return 'unknown';
  }
  // Equations: the same up to a number factor. (Other forms with the same solutions are checked by solving.)
  if (!ra.num.size || ra.num.size !== rb.num.size) return 'unknown';
  let ratio: Frac | null = null;
  for (const [k, c] of ra.num) {
    const o = rb.num.get(k);
    if (!o) return 'unknown';
    const r = frac(c.n * o.d, c.d * o.n);
    if (!ratio) ratio = r;
    else if (ratio.n !== r.n || ratio.d !== r.d) return 'unknown';
  }
  return 'equal';
}

// ---------- Values ----------

type Point = Record<string, number>;
/** A value with the size of what was added up to get it (for a fair rounding allowance). NaN: not defined there. */
interface Val {
  v: number;
  m: number;
}
const UNDEFINED: Val = { v: Number.NaN, m: 1 };
/** Beyond what a computer number holds: says nothing about where the expression is defined. */
const TOO_LARGE: Val = { v: Number.POSITIVE_INFINITY, m: Number.POSITIVE_INFINITY };

function valueAt(n: Node, at: Point): Val {
  switch (n.k) {
    case 'num': {
      const v = Number(n.n) / Number(n.d);
      return { v, m: Math.abs(v) };
    }
    case 'const': {
      const v = n.name === 'pi' ? Math.PI : Math.E;
      return { v, m: v };
    }
    case 'var': {
      const v = at[n.name];
      return { v, m: Math.abs(v) };
    }
    case 'neg': {
      const a = valueAt(n.a, at);
      return { v: -a.v, m: a.m };
    }
    case 'fn': {
      const a = valueAt(n.a, at);
      if (Number.isNaN(a.v)) return UNDEFINED;
      if (!Number.isFinite(a.v)) return TOO_LARGE;
      const x = a.v;
      const near = a.m * 1e-12;
      const slope = (d: number, v: number): Val => ({ v, m: Math.max(Math.abs(v), Math.abs(d) * a.m) });
      switch (n.name) {
        case 'sqrt':
          if (x < -near) return UNDEFINED;
          return x <= near ? { v: 0, m: Math.max(1, Math.sqrt(a.m)) } : slope(0.5 / Math.sqrt(x), Math.sqrt(x));
        case 'ln':
        case 'log': {
          if (x <= near) return UNDEFINED;
          const v = n.name === 'ln' ? Math.log(x) : Math.log10(x);
          return slope(1 / x, v);
        }
        case 'abs':
          return { v: Math.abs(x), m: a.m };
        case 'exp':
          return slope(Math.exp(x), Math.exp(x));
        case 'sin':
          return { v: Math.sin(x), m: Math.max(1, a.m) };
        case 'cos':
          return { v: Math.cos(x), m: Math.max(1, a.m) };
        case 'tan': {
          const c = Math.cos(x);
          if (Math.abs(c) < 1e-9 * Math.max(1, a.m)) return UNDEFINED;
          return slope(1 / (c * c), Math.tan(x));
        }
        case 'cot': {
          const s = Math.sin(x);
          if (Math.abs(s) < 1e-9 * Math.max(1, a.m)) return UNDEFINED;
          return slope(1 / (s * s), Math.cos(x) / s);
        }
        case 'asin':
        case 'acos':
          if (Math.abs(x) > 1 + near) return UNDEFINED;
          return { v: n.name === 'asin' ? Math.asin(Math.max(-1, Math.min(1, x))) : Math.acos(Math.max(-1, Math.min(1, x))), m: Math.max(2, a.m) };
        default:
          return { v: Math.atan(x), m: Math.max(1, a.m) };
      }
    }
    case 'bin': {
      const a = valueAt(n.a, at);
      const b = valueAt(n.b, at);
      if (Number.isNaN(a.v) || Number.isNaN(b.v)) return UNDEFINED;
      if (!Number.isFinite(a.v) || !Number.isFinite(b.v)) return TOO_LARGE;
      switch (n.op) {
        case '+':
          return { v: a.v + b.v, m: Math.max(a.m, b.m) };
        case '-':
          return { v: a.v - b.v, m: Math.max(a.m, b.m) };
        case '*':
          return { v: a.v * b.v, m: Math.max(a.m * Math.abs(b.v), b.m * Math.abs(a.v), Math.abs(a.v * b.v)) };
        case '/': {
          if (Math.abs(b.v) <= b.m * 1e-12) return UNDEFINED;
          const v = a.v / b.v;
          return { v, m: Math.max(a.m / Math.abs(b.v), (Math.abs(v) * b.m) / Math.abs(b.v)) };
        }
        default: {
          if (a.v === 0 && b.v <= 0) return UNDEFINED;
          const v = Math.pow(a.v, b.v);
          if (Number.isNaN(v)) return UNDEFINED;
          const rel = a.v === 0 ? 1 : (Math.abs(b.v) * a.m) / Math.abs(a.v) + b.m * Math.abs(Math.log(Math.abs(a.v)));
          return { v, m: Math.abs(v) * Math.max(1, rel) };
        }
      }
    }
  }
}

function randomizer(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** Points over the whole real line, or over positive quantities. */
function samplePoints(vars: string[], positive: boolean): Point[] {
  const rand = randomizer(7);
  const out: Point[] = [];
  const pick = (f: () => number) => out.push(Object.fromEntries(vars.map((v) => [v, f()])));
  if (!vars.length) return [{}];
  if (vars.length === 1 && !positive) for (let i = -40; i <= 40; i++) out.push({ [vars[0]]: i / 4 });
  if (vars.length === 2 && !positive) for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) out.push({ [vars[0]]: i, [vars[1]]: j });
  if (vars.length > 2 && !positive) for (let i = 0; i < 60; i++) pick(() => Math.round(rand() * 6) - 3);
  for (const [lo, hi, n] of [[0.02, 1, 16], [0.3, 3, 24], [2, 40, 16], [40, 900, 6]] as const) {
    for (let i = 0; i < n; i++) {
      // The first of every four has all signs positive, so formulas with logarithms get their share.
      const signed = !positive && i % 4 !== 0;
      pick(() => (lo + rand() * (hi - lo)) * (signed && rand() < 0.5 ? -1 : 1));
    }
  }
  return out;
}

// ---------- Equations ----------

/** Do the solutions of `from` solve `to`? null when too few solutions were found to say. */
function solutionsCarryOver(from: Node, to: Node, vars: string[], positive: boolean): boolean | null {
  const rand = randomizer(11);
  let checked = 0;
  const wanted = vars.length === 1 ? 60 : 12;
  const seen = new Set<string>();
  for (let tries = 0; tries < (vars.length === 1 ? 90 : 160) && checked < wanted; tries++) {
    const z = vars[tries % vars.length];
    const size = tries % 3 === 0 ? 12 : 3;
    const at: Point = Object.fromEntries(vars.map((v) => [v, (0.2 + rand() * size) * (!positive && rand() < 0.5 ? -1 : 1)]));
    let solved = false;
    for (let it = 0; it < 80; it++) {
      const y = valueAt(from, at);
      if (!Number.isFinite(y.v)) break;
      if (Math.abs(y.v) <= 1e-15 * y.m) {
        solved = true;
        break;
      }
      const h = 1e-7 * Math.max(1e-3, Math.abs(at[z]));
      const up = valueAt(from, { ...at, [z]: at[z] + h }).v;
      const down = valueAt(from, { ...at, [z]: at[z] - h }).v;
      const slope = (up - down) / (2 * h);
      if (!Number.isFinite(slope) || slope === 0) {
        solved = Math.abs(y.v) <= 1e-13 * y.m;
        break;
      }
      const step = y.v / slope;
      at[z] -= step;
      if (!Number.isFinite(at[z]) || Math.abs(at[z]) > 1e9) break;
      if (Math.abs(step) <= 1e-12 * Math.max(1e-6, Math.abs(at[z]))) {
        solved = Math.abs(valueAt(from, at).v) <= 1e-9 * Math.max(1e-300, valueAt(from, at).m);
        break;
      }
    }
    if (!solved || (positive && at[z] <= 0)) continue;
    const other = valueAt(to, at);
    if (Number.isNaN(other.v)) continue;
    if (Math.abs(other.v) > 1e-6 * Math.max(1e-300, other.m)) return false;
    seen.add(at[z].toFixed(6));
    checked++;
  }
  return checked >= (vars.length === 1 ? 1 : 6) ? true : null;
}

// ---------- The question ----------

export type EquivalenceVerdict = 'equal' | 'different' | 'inconclusive';

export interface Equivalence {
  verdict: EquivalenceVerdict;
  /** exact: shown by algebra; sampled: agreed at every point tried on the whole range. */
  proof?: 'exact' | 'sampled';
  /** Where they are defined: everywhere alike, except at single points, or on different regions. */
  domain?: 'same' | 'points' | 'region';
  /** Values where they differ (or where only one exists). */
  example?: Point;
  assumed: 'real' | 'positive';
}

const MATH_LETTERS = new Set([...'xyzwabcdnkαβγδκλμνθφω']);

/** Several answers written together: «x = 2 ή x = -2», «x = ±2», "x=1, x=3". null when it isn't one unknown. */
function alternatives(s: string): string[] | null {
  const parts = s
    .split(/\s+(?:ή|η|or|και|and)\s+|[,;∨]\s*(?=\p{L}[^=]{0,6}=)/u)
    .map((x) => x.trim())
    .filter(Boolean)
    .flatMap((x) => (x.includes('±') ? [x.replace('±', '+'), x.replace('±', '-')] : [x]));
  if (parts.length < 2) return parts;
  const left = parts.map((x) => x.split('=')[0].replace(/\s/g, ''));
  return parts.every((x) => x.split('=').length === 2) && left.every((l) => l === left[0]) ? parts : null;
}

/** L = R as L − R; several alternatives as their product. */
function equationNode(s: string): Node {
  const parts = alternatives(s);
  if (!parts) throw new Error('A system of equations');
  const one = (x: string): Node => {
    const sides = x.split('=');
    if (sides.length !== 2) throw new Error('Not one equation');
    return { k: 'bin', op: '-', a: parseMath(sides[0]), b: parseMath(sides[1]) };
  };
  return parts.map(one).reduce((a, b) => ({ k: 'bin', op: '*', a, b }));
}

export function compareMath(a: string, b: string, opts: { assume?: 'real' | 'positive' } = {}): Equivalence {
  const A = normalizeMath(a);
  const B = normalizeMath(b);
  const equation = A.includes('=');
  let na: Node;
  let nb: Node;
  try {
    if (equation !== B.includes('=')) {
      // Both readable, but one states a relation and the other is only an expression.
      (equation ? equationNode : parseMath)(A);
      (equation ? parseMath : equationNode)(B);
      return { verdict: 'different', assumed: 'real' };
    }
    [na, nb] = unifyCase(equation ? equationNode(A) : parseMath(A), equation ? equationNode(B) : parseMath(B));
  } catch {
    return { verdict: 'inconclusive', assumed: opts.assume ?? 'real' };
  }
  const vars = [...new Set([...variablesIn(na), ...variablesIn(nb)])].sort();
  const assumed = opts.assume ?? (vars.every((v) => MATH_LETTERS.has(v[0])) ? 'real' : 'positive');
  const positive = assumed === 'positive';
  const exact = exactly(na, nb, equation);

  if (equation) {
    if (exact === 'equal') return { verdict: 'equal', proof: 'exact', assumed };
    if (!vars.length) return { verdict: 'inconclusive', assumed };
    // The same equation times a number, with roots or functions in it.
    let ratio: number | null = null;
    let agree = 0;
    for (const at of samplePoints(vars, positive)) {
      const x = valueAt(na, at);
      const y = valueAt(nb, at);
      if (!Number.isFinite(x.v) || !Number.isFinite(y.v) || Math.abs(y.v) <= 1e-9 * y.m) continue;
      const r = x.v / y.v;
      if (ratio === null) ratio = r;
      if (Math.abs(r - ratio) > 1e-8 * Math.max(Math.abs(ratio), x.m / Math.abs(y.v), (Math.abs(r) * y.m) / Math.abs(y.v))) {
        agree = -1;
        break;
      }
      agree++;
    }
    if (agree >= 12 && ratio !== null && Math.abs(ratio) > 1e-12) return { verdict: 'equal', proof: 'sampled', assumed };
    const there = solutionsCarryOver(na, nb, vars, positive);
    if (there === false) return { verdict: 'different', assumed };
    const back = solutionsCarryOver(nb, na, vars, positive);
    if (back === false) return { verdict: 'different', assumed };
    return there && back ? { verdict: 'equal', proof: 'sampled', assumed } : { verdict: 'inconclusive', assumed };
  }

  let both = 0;
  let gap: Point | undefined;
  let region: Point | undefined;
  for (const at of samplePoints(vars, positive)) {
    const x = valueAt(na, at);
    const y = valueAt(nb, at);
    const hasX = !Number.isNaN(x.v);
    const hasY = !Number.isNaN(y.v);
    if (hasX && hasY) {
      if (!Number.isFinite(x.v) || !Number.isFinite(y.v)) continue; // too large to compare here
      if (Math.abs(x.v - y.v) > 1e-9 * Math.max(x.m, y.m)) return { verdict: 'different', example: at, assumed };
      both++;
    } else if (hasX !== hasY && !region) {
      // Still so a little to either side? Then it is a region, not a single point.
      const missing = hasX ? nb : na;
      const beside = [1.003, 0.997].every((f, i) => Number.isNaN(valueAt(missing, Object.fromEntries(vars.map((v) => [v, at[v] * f + (i ? -1e-3 : 1e-3)]))).v));
      if (beside) region = at;
      else gap ??= at;
    }
  }
  if (exact === 'different') return { verdict: 'different', assumed };
  if (!vars.length) return both ? { verdict: 'equal', proof: exact === 'equal' ? 'exact' : 'sampled', domain: 'same', assumed } : { verdict: 'inconclusive', assumed };
  if (exact !== 'equal' && both < 12) return { verdict: 'inconclusive', assumed };
  if (!both) return { verdict: 'inconclusive', assumed };
  return {
    verdict: 'equal',
    proof: exact === 'equal' ? 'exact' : 'sampled',
    domain: region ? 'region' : gap ? 'points' : 'same',
    ...(region || gap ? { example: region ?? gap } : {}),
    assumed,
  };
}
