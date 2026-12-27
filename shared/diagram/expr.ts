/**
 * A small, safe math expression evaluator for graph curves ("2x+1", "10 - 5*t^2", "ημ(x)").
 * No eval: the text is tokenized and parsed into a closure. Supports + - * / ^, brackets,
 * implicit multiplication (2x, 3(x+1), x sin x), the variable x (t is accepted too), pi/π, e,
 * |x|, and sin cos tan cot sqrt cbrt abs exp ln log arcsin arccos arctan (also ημ συν εφ σφ). A
 * decimal comma between digits is a point.
 */

type Fn = (x: number) => number;

const FUNCS: Record<string, (v: number) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  ημ: Math.sin,
  συν: Math.cos,
  εφ: Math.tan,
  cot: (v) => 1 / Math.tan(v),
  σφ: (v) => 1 / Math.tan(v),
  arcsin: Math.asin,
  arccos: Math.acos,
  arctan: Math.atan,
  cbrt: Math.cbrt,
  sqrt: Math.sqrt,
  abs: Math.abs,
  exp: Math.exp,
  ln: Math.log,
  log: Math.log10,
};
const CONSTS: Record<string, number> = { pi: Math.PI, π: Math.PI, e: Math.E };

type Tok = { k: 'num'; v: number } | { k: 'id'; v: string } | { k: 'op'; v: string };

function tokenize(src: string, extra: Record<string, number> = {}): Tok[] {
  const s = src
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/[·×]/g, '*')
    .replace(/[−–]/g, '-')
    .replace(/√/g, 'sqrt')
    .replace(/∛/g, 'cbrt')
    .replace(/⁻?[⁰¹²³⁴-⁹]+/g, (sup) => `^(${[...sup].map((c) => (c === '⁻' ? '-' : '⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c))).join('')})`)
    .replace(/\*\*/g, '^');
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    const num = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(s.slice(i));
    if (num && /[\d.]/.test(ch)) {
      out.push({ k: 'num', v: Number(num[0]) });
      i += num[0].length;
      continue;
    }
    const id = /^[A-Za-zΑ-Ωα-ωάέήίόύώ]+/.exec(s.slice(i));
    if (id) {
      out.push(...splitIdentifier(id[0].toLowerCase(), extra));
      i += id[0].length;
      continue;
    }
    if ('+-*/^()|'.includes(ch)) {
      out.push({ k: 'op', v: ch });
      i++;
      continue;
    }
    throw new Error(`Unexpected "${ch}"`);
  }
  return out;
}

/** "xsinx" → x, sin, x; "2pi" stays; unknown letters fail. */
function splitIdentifier(word: string, extra: Record<string, number> = {}): Tok[] {
  const out: Tok[] = [];
  let rest = word;
  const names = [...Object.keys(FUNCS), ...Object.keys(CONSTS), ...Object.keys(extra), 'x', 't'].sort((a, b) => b.length - a.length);
  while (rest) {
    const name = names.find((n) => rest.startsWith(n));
    if (!name) throw new Error(`Unknown name "${rest}"`);
    out.push({ k: 'id', v: name });
    rest = rest.slice(name.length);
  }
  return out;
}

/**
 * `params` are named numbers the expression may use besides x ("a*x^2 + b" with a, b set by
 * sliders on the board). They are read on every call, so an equation in x and y is worked out by
 * changing `params.y` between calls.
 */
export function compileExpression(src: string, params: Record<string, number> = {}): Fn {
  if (src.length > 200) throw new Error('Expression too long');
  const toks = tokenize(src, params);
  let pos = 0;
  /** Inside |…|, the next bar closes it. */
  let bars = 0;
  const peek = () => toks[pos];
  const isOp = (v: string) => peek()?.k === 'op' && peek()!.v === v;
  const startsFactor = () => {
    const t = peek();
    return !!t && (t.k === 'num' || t.k === 'id' || (t.k === 'op' && (t.v === '(' || (t.v === '|' && !bars))));
  };

  // expr := term (('+'|'-') term)*
  function expr(): Fn {
    let left = term();
    while (isOp('+') || isOp('-')) {
      const op = toks[pos++].v;
      const a = left;
      const b = term();
      left = op === '+' ? (x) => a(x) + b(x) : (x) => a(x) - b(x);
    }
    return left;
  }
  // term := unary (('*'|'/'|implicit) unary)*
  function term(): Fn {
    let left = unary();
    for (;;) {
      if (isOp('*') || isOp('/')) {
        const op = toks[pos++].v;
        const a = left;
        const b = unary();
        left = op === '*' ? (x) => a(x) * b(x) : (x) => a(x) / b(x);
      } else if (startsFactor()) {
        const a = left;
        const b = power();
        left = (x) => a(x) * b(x);
      } else return left;
    }
  }
  function unary(): Fn {
    if (isOp('-')) {
      pos++;
      const a = unary();
      return (x) => -a(x);
    }
    if (isOp('+')) {
      pos++;
      return unary();
    }
    return power();
  }
  // power := atom ('^' unary)?   (right-associative; -x^2 = -(x^2))
  function power(): Fn {
    const base = atom();
    if (isOp('^')) {
      pos++;
      const exp = unary();
      return (x) => Math.pow(base(x), exp(x));
    }
    return base;
  }
  function atom(): Fn {
    const t = toks[pos++];
    if (!t) throw new Error('Unexpected end');
    if (t.k === 'num') return () => t.v;
    if (t.k === 'op' && t.v === '|' && !bars) {
      bars++;
      const inner = expr();
      if (!isOp('|')) throw new Error('Missing |');
      pos++;
      bars--;
      return (x) => Math.abs(inner(x));
    }
    if (t.k === 'op' && t.v === '(') {
      const outside = bars;
      bars = 0;
      const inner = expr();
      bars = outside;
      if (!isOp(')')) throw new Error('Missing )');
      pos++;
      return inner;
    }
    if (t.k === 'id') {
      if (t.v === 'x' || t.v === 't') return (x) => x;
      if (Object.prototype.hasOwnProperty.call(params, t.v)) {
        const name = t.v;
        return () => params[name];
      }
      if (t.v in CONSTS) {
        const c = CONSTS[t.v];
        return () => c;
      }
      const f = FUNCS[t.v];
      if (f) {
        // sin(x), sin x, sin 2x
        const arg = isOp('(') ? atom() : power();
        if (isOp('^')) {
          // sin(x)^2
          pos++;
          const e = unary();
          return (x) => Math.pow(f(arg(x)), e(x));
        }
        return (x) => f(arg(x));
      }
    }
    throw new Error('Unexpected token');
  }

  const fn = expr();
  if (pos < toks.length) throw new Error('Unexpected text at the end');
  return fn;
}
