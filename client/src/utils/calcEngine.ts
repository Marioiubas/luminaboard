/**
 * calcEngine — a small, safe (no eval / new Function) expression compiler used by the
 * subject toolkit widgets (graphing + scientific calculator + unit converter).
 *
 * Differences from safeMath.ts:
 *  - full double precision (no toFixed(4) rounding)
 *  - DEG / RAD angle mode for trig input and inverse-trig output
 *  - compile once, evaluate many times (fast per-pixel graph sampling)
 *  - factorial (n!), prefix √, unicode operators (× ÷ − π √ ² ³)
 *  - friendly error messages for students
 */
import { t as tr } from '../i18n';

export type AngleMode = 'rad' | 'deg';

type Token =
  | { type: 'num'; value: number }
  | { type: 'id'; value: string }
  | { type: 'op'; value: '+' | '-' | '*' | '/' | '^' | '!' | '√' }
  | { type: 'lparen' }
  | { type: 'rparen' }
  | { type: 'comma' };

type Evaluator = (scope: Readonly<Record<string, number>>) => number;

interface FnSpec {
  minArgs: number;
  maxArgs: number;
  build: (args: Evaluator[], mode: AngleMode) => Evaluator;
}

const DEG = Math.PI / 180;

/** Treat results this close to zero (from a non-tiny argument) as exactly zero, e.g. sin(π). */
function snapTrig(value: number, arg: number): number {
  return Math.abs(value) < 1e-14 && Math.abs(arg) > 1e-9 ? 0 : value;
}

function trigFn(kind: 'sin' | 'cos' | 'tan'): FnSpec {
  return {
    minArgs: 1,
    maxArgs: 1,
    build: ([a], mode) => (s) => {
      const raw = a(s);
      if (mode === 'deg') {
        const r = ((raw % 360) + 360) % 360;
        if (kind === 'tan' && (r === 90 || r === 270)) return NaN;
        if (kind === 'sin' && (r === 0 || r === 180)) return 0;
        if (kind === 'cos' && (r === 90 || r === 270)) return 0;
      }
      const rad = mode === 'deg' ? raw * DEG : raw;
      if (kind === 'tan') {
        if (Math.abs(Math.cos(rad)) < 1e-15) return NaN;
        return snapTrig(Math.tan(rad), rad);
      }
      return snapTrig(kind === 'sin' ? Math.sin(rad) : Math.cos(rad), rad);
    },
  };
}

function inverseTrigFn(fn: (v: number) => number): FnSpec {
  return {
    minArgs: 1,
    maxArgs: 1,
    build: ([a], mode) => (s) => {
      const v = fn(a(s));
      return mode === 'deg' ? v / DEG : v;
    },
  };
}

function unaryFn(fn: (v: number) => number): FnSpec {
  return { minArgs: 1, maxArgs: 1, build: ([a]) => (s) => fn(a(s)) };
}

function variadicFn(fn: (...v: number[]) => number): FnSpec {
  return {
    minArgs: 1,
    maxArgs: 16,
    build: (args) => (s) => fn(...args.map((a) => a(s))),
  };
}

const FUNCTIONS: Record<string, FnSpec> = {
  sin: trigFn('sin'),
  cos: trigFn('cos'),
  tan: trigFn('tan'),
  asin: inverseTrigFn(Math.asin),
  acos: inverseTrigFn(Math.acos),
  atan: inverseTrigFn(Math.atan),
  arcsin: inverseTrigFn(Math.asin),
  arccos: inverseTrigFn(Math.acos),
  arctan: inverseTrigFn(Math.atan),
  sinh: unaryFn(Math.sinh),
  cosh: unaryFn(Math.cosh),
  tanh: unaryFn(Math.tanh),
  abs: unaryFn(Math.abs),
  sqrt: unaryFn(Math.sqrt),
  cbrt: unaryFn(Math.cbrt),
  log: unaryFn(Math.log10),
  log10: unaryFn(Math.log10),
  log2: unaryFn(Math.log2),
  ln: unaryFn(Math.log),
  exp: unaryFn(Math.exp),
  floor: unaryFn(Math.floor),
  ceil: unaryFn(Math.ceil),
  round: unaryFn(Math.round),
  sign: unaryFn(Math.sign),
  min: variadicFn(Math.min),
  max: variadicFn(Math.max),
};

const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
  tau: Math.PI * 2,
};

export class CalcError extends Error {}

/** The names the Greek school uses, longest first: τοξημ before ημ. */
const GREEK: Array<[RegExp, string]> = [
  [/τοξ\s*ημ/gi, 'asin'], [/τοξ\s*συν/gi, 'acos'], [/τοξ\s*εφ/gi, 'atan'],
  [/ημ/gi, 'sin'], [/συν/gi, 'cos'], [/εφ/gi, 'tan'], [/[χΧ]/g, 'x'],
];

function normalize(expr: string): string {
  const latin = GREEK.reduce((s, [greek, name]) => s.replace(greek, name), expr);
  // 2,5 is a number in Greece; in min(2,5) the comma keeps two numbers apart.
  return (/\b(?:min|max)\s*\(/i.test(latin) ? latin : latin.replace(/(\d),(?=\d)/g, '$1.'))
    .replace(/[×·∙⋅]/g, '*')
    .replace(/÷/g, '/')
    .replace(/[−–—]/g, '-')
    .replace(/π/g, ' pi ')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3');
}

function tokenize(input: string): Token[] {
  const s = normalize(input);
  const tokens: Token[] = [];
  let i = 0;

  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      let dots = 0;
      while (i < s.length && /[0-9.]/.test(s[i])) {
        if (s[i] === '.') dots++;
        numStr += s[i++];
      }
      if (dots > 1) throw new CalcError(tr('“{numStr}” has more than one decimal point', { numStr }));
      if (numStr === '.') throw new CalcError(tr('A decimal point needs digits'));
      tokens.push({ type: 'num', value: Number(numStr) });
      continue;
    }

    if (/[a-zA-Z_]/.test(ch)) {
      let id = '';
      while (i < s.length && /[a-zA-Z0-9_]/.test(s[i])) id += s[i++];
      tokens.push({ type: 'id', value: id });
      continue;
    }

    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '^' || ch === '!' || ch === '√') {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }
    if (ch === '(' || ch === '[') {
      tokens.push({ type: 'lparen' });
      i++;
      continue;
    }
    if (ch === ')' || ch === ']') {
      tokens.push({ type: 'rparen' });
      i++;
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'comma' });
      i++;
      continue;
    }

    throw new CalcError(tr('Unexpected character “{ch}”', { ch }));
  }

  // Implicit multiplication: 2x, 2(x+1), (x)(y), 2π, 3sin(x), x√2, 4!2 ...
  const out: Token[] = [];
  for (const curr of tokens) {
    const prev = out[out.length - 1];
    if (prev) {
      const prevIsFn = prev.type === 'id' && prev.value.toLowerCase() in FUNCTIONS;
      const prevEndsValue =
        prev.type === 'num' ||
        prev.type === 'rparen' ||
        (prev.type === 'op' && prev.value === '!') ||
        (prev.type === 'id' && !prevIsFn);
      const currStartsValue =
        curr.type === 'num' ||
        curr.type === 'id' ||
        curr.type === 'lparen' ||
        (curr.type === 'op' && curr.value === '√');
      if (prevEndsValue && currStartsValue) out.push({ type: 'op', value: '*' });
    }
    out.push(curr);
  }
  return out;
}

function factorial(n: number): number {
  if (!Number.isInteger(n) || n < 0 || n > 170) return NaN;
  let r = 1;
  for (let k = 2; k <= n; k++) r *= k;
  return r;
}

/** Real power that also handles odd roots of negatives, e.g. (-8)^(1/3) = -2. */
function realPow(base: number, exp: number): number {
  if (base < 0 && !Number.isInteger(exp)) {
    for (const q of [3, 5, 7, 9]) {
      const p = exp * q;
      const rp = Math.round(p);
      if (Math.abs(p - rp) < 1e-9) {
        const mag = Math.pow(-base, exp);
        return Math.abs(rp) % 2 === 1 ? -mag : mag;
      }
    }
  }
  return Math.pow(base, exp);
}

class Compiler {
  private pos = 0;

  constructor(
    private readonly tokens: Token[],
    private readonly variables: Map<string, string>,
    private readonly mode: AngleMode
  ) {}

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private isOp(tok: Token | undefined, ...ops: string[]): boolean {
    return tok?.type === 'op' && ops.includes(tok.value);
  }

  compile(): Evaluator {
    const ev = this.parseAddSub();
    const tok = this.peek();
    if (tok) {
      if (tok.type === 'rparen') throw new CalcError(tr('Unexpected “)” — check your brackets'));
      if (tok.type === 'comma') throw new CalcError(tr('Unexpected comma'));
      throw new CalcError(tr('Unexpected symbol in expression'));
    }
    return ev;
  }

  private parseAddSub(): Evaluator {
    let left = this.parseMulDiv();
    for (;;) {
      const tok = this.peek();
      if (this.isOp(tok, '+', '-') && tok?.type === 'op') {
        this.pos++;
        const right = this.parseMulDiv();
        const l = left;
        left = tok.value === '+' ? (s) => l(s) + right(s) : (s) => l(s) - right(s);
      } else {
        return left;
      }
    }
  }

  private parseMulDiv(): Evaluator {
    let left = this.parseUnary();
    for (;;) {
      const tok = this.peek();
      if (this.isOp(tok, '*', '/') && tok?.type === 'op') {
        this.pos++;
        const right = this.parseUnary();
        const l = left;
        left = tok.value === '*' ? (s) => l(s) * right(s) : (s) => l(s) / right(s);
      } else {
        return left;
      }
    }
  }

  private parseUnary(): Evaluator {
    const tok = this.peek();
    if (this.isOp(tok, '-')) {
      this.pos++;
      const arg = this.parseUnary();
      return (s) => -arg(s);
    }
    if (this.isOp(tok, '+')) {
      this.pos++;
      return this.parseUnary();
    }
    if (this.isOp(tok, '√')) {
      this.pos++;
      const arg = this.parseUnary();
      return (s) => Math.sqrt(arg(s));
    }
    return this.parsePower();
  }

  private parsePower(): Evaluator {
    const base = this.parsePostfix();
    if (this.isOp(this.peek(), '^')) {
      this.pos++;
      const exponent = this.parseUnary(); // right-associative, allows 2^-3
      return (s) => realPow(base(s), exponent(s));
    }
    return base;
  }

  private parsePostfix(): Evaluator {
    let ev = this.parsePrimary();
    while (this.isOp(this.peek(), '!')) {
      this.pos++;
      const inner = ev;
      ev = (s) => factorial(inner(s));
    }
    return ev;
  }

  private parsePrimary(): Evaluator {
    const tok = this.peek();
    if (!tok) throw new CalcError(tr('Expression is incomplete'));

    if (tok.type === 'num') {
      this.pos++;
      const v = tok.value;
      return () => v;
    }

    if (tok.type === 'lparen') {
      this.pos++;
      if (this.peek()?.type === 'rparen') throw new CalcError(tr('Empty brackets “()”'));
      const inner = this.parseAddSub();
      if (this.peek()?.type !== 'rparen') throw new CalcError(tr('Missing closing bracket “)”'));
      this.pos++;
      return inner;
    }

    if (tok.type === 'id') {
      this.pos++;
      const lower = tok.value.toLowerCase();
      const fn = FUNCTIONS[lower];

      if (fn) {
        if (this.peek()?.type !== 'lparen') {
          throw new CalcError(tr('{lower} needs brackets, e.g. {lower2}(x)', { lower, lower2: lower }));
        }
        this.pos++;
        const args: Evaluator[] = [];
        if (this.peek()?.type !== 'rparen') {
          args.push(this.parseAddSub());
          while (this.peek()?.type === 'comma') {
            this.pos++;
            args.push(this.parseAddSub());
          }
        }
        if (this.peek()?.type !== 'rparen') throw new CalcError(tr('Missing “)” after {lower}(…', { lower }));
        this.pos++;
        if (args.length < fn.minArgs || args.length > fn.maxArgs) {
          throw new CalcError(
            fn.minArgs === fn.maxArgs
              ? `${lower}() takes ${fn.minArgs} value${fn.minArgs === 1 ? '' : 's'}`
              : tr('{fn}() needs at least {n} value', { fn: lower, n: fn.minArgs })
          );
        }
        return fn.build(args, this.mode);
      }

      const varName = this.variables.get(lower);
      if (varName !== undefined) {
        return (s) => {
          const v = s[varName];
          return v === undefined ? NaN : v;
        };
      }

      if (lower in CONSTANTS) {
        const c = CONSTANTS[lower];
        return () => c;
      }

      throw new CalcError(tr('Unknown name “{value}”', { value: tok.value }));
    }

    if (tok.type === 'rparen') throw new CalcError(tr('Unexpected “)” — check your brackets'));
    if (tok.type === 'comma') throw new CalcError(tr('Unexpected comma'));
    throw new CalcError(tr('Operator “{value}” is missing a value', { value: tok.value }));
  }
}

export interface CompileOptions {
  /** Variable names allowed in the expression (case-insensitive), e.g. ['x'] or ['ans']. */
  variables?: string[];
  angleMode?: AngleMode;
  /** Append any missing ")" at the end, like a handheld calculator. */
  autoCloseParens?: boolean;
}

export type CompiledExpression = (scope?: Readonly<Record<string, number>>) => number;

export type CompileResult =
  | { ok: true; evaluate: CompiledExpression }
  | { ok: false; error: string };

export function compileExpression(expr: string, options: CompileOptions = {}): CompileResult {
  try {
    if (!expr.trim()) return { ok: false, error: 'Enter an expression' };
    if (expr.length > 500) return { ok: false, error: tr('Expression is too long') };
    const tokens = tokenize(expr);

    if (options.autoCloseParens) {
      let depth = 0;
      for (const t of tokens) {
        if (t.type === 'lparen') depth++;
        else if (t.type === 'rparen') depth--;
        if (depth < 0) throw new CalcError(tr('Unexpected “)” — check your brackets'));
      }
      for (let k = 0; k < depth; k++) tokens.push({ type: 'rparen' });
    }

    const variables = new Map<string, string>();
    for (const v of options.variables ?? []) variables.set(v.toLowerCase(), v);

    const ev = new Compiler(tokens, variables, options.angleMode ?? 'rad').compile();
    const empty: Readonly<Record<string, number>> = {};
    return { ok: true, evaluate: (scope) => ev(scope ?? empty) };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof CalcError ? err.message : tr('Could not read this expression'),
    };
  }
}

export type EvalResult = { ok: true; value: number } | { ok: false; error: string };

/** Compile + evaluate once. Non-finite results (1/0, sqrt(-1), tan 90°) are reported as errors. */
export function evaluateExpression(
  expr: string,
  scope: Readonly<Record<string, number>> = {},
  options: Omit<CompileOptions, 'variables'> = {}
): EvalResult {
  const compiled = compileExpression(expr, { ...options, variables: Object.keys(scope) });
  if (!compiled.ok) return compiled;
  const value = compiled.evaluate(scope);
  if (Number.isNaN(value)) return { ok: false, error: tr('Math error — undefined result') };
  if (!Number.isFinite(value)) return { ok: false, error: tr('Math error — result is infinite') };
  return { ok: true, value: Object.is(value, -0) ? 0 : value };
}

export interface NumberParts {
  /** Plain decimal string, or the mantissa when `exponent` is set. */
  mantissa: string;
  /** Power of ten for scientific notation, or null for plain notation. */
  exponent: number | null;
}

function trimZeros(s: string): string {
  return s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s;
}

/**
 * Split a number into display parts with `sig` significant figures. Values outside
 * [minPlain, maxPlain) use scientific notation (mantissa × 10^exponent).
 */
export function toNumberParts(
  value: number,
  sig = 12,
  minPlain = 1e-6,
  maxPlain = 1e12
): NumberParts {
  if (!Number.isFinite(value)) return { mantissa: String(value), exponent: null };
  if (value === 0) return { mantissa: '0', exponent: null };
  const abs = Math.abs(value);
  const rounded = Number(value.toPrecision(sig));
  if (Math.abs(rounded) >= minPlain && Math.abs(rounded) < maxPlain && abs < 1e21) {
    const plain = String(rounded);
    if (!/e/i.test(plain)) return { mantissa: plain, exponent: null };
  }
  const [m, e] = value.toExponential(sig - 1).split('e');
  return { mantissa: trimZeros(m), exponent: Number(e) };
}

/** Compact text form: "0.3", or "1.5×10^20" for very large / small values. */
export function formatNumberText(value: number, sig = 12): string {
  const { mantissa, exponent } = toNumberParts(value, sig);
  return exponent === null ? mantissa : `${mantissa}×10^${exponent}`;
}

/** A string that can be inserted back into an expression and parsed losslessly enough. */
export function numberToExpression(value: number, sig = 12): string {
  const { mantissa, exponent } = toNumberParts(value, sig);
  if (exponent === null) return value < 0 ? `(${mantissa})` : mantissa;
  return `(${mantissa}×10^${exponent})`;
}
