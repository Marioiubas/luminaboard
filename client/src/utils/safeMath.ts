import { t } from '../i18n';
type Token =
  | { type: 'num'; value: number }
  | { type: 'id'; value: string }
  | { type: 'op'; value: string }
  | { type: 'lparen' }
  | { type: 'rparen' }
  | { type: 'comma' };

const FUNCTIONS = new Set([
  'sin',
  'cos',
  'tan',
  'asin',
  'acos',
  'atan',
  'abs',
  'sqrt',
  'log',
  'ln',
  'exp',
  'floor',
  'ceil',
  'round',
  'min',
  'max',
]);

function tokenize(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const s = expr.trim();

  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      while (i < s.length && /[0-9.]/.test(s[i])) {
        numStr += s[i++];
      }
      const val = Number(numStr);
      if (!Number.isFinite(val)) throw new Error(t('Invalid number: {numStr}', { numStr }));
      tokens.push({ type: 'num', value: val });
      continue;
    }

    if (/[a-zA-Z_]/.test(ch)) {
      let id = '';
      while (i < s.length && /[a-zA-Z0-9_]/.test(s[i])) {
        id += s[i++];
      }
      tokens.push({ type: 'id', value: id });
      continue;
    }

    if ('+-*/^'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i++;
      continue;
    }

    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i++;
      continue;
    }

    if (ch === ',') {
      tokens.push({ type: 'comma' });
      i++;
      continue;
    }

    throw new Error(t('Unexpected character: {ch}', { ch }));
  }

  // Insert implicit multiplication tokens where appropriate (e.g. 2x, 2(x+1), (x)(y))
  const expanded: Token[] = [];
  for (let k = 0; k < tokens.length; k++) {
    const curr = tokens[k];
    const prev = expanded[expanded.length - 1];
    if (prev) {
      const prevIsValue =
        prev.type === 'num' ||
        prev.type === 'rparen' ||
        (prev.type === 'id' && !FUNCTIONS.has(prev.value.toLowerCase()));
      const currStartsValue = curr.type === 'id' || curr.type === 'lparen' || curr.type === 'num';
      const isFuncCall = prev.type === 'id' && FUNCTIONS.has(prev.value.toLowerCase()) && curr.type === 'lparen';
      if (prevIsValue && currStartsValue && !isFuncCall) {
        expanded.push({ type: 'op', value: '*' });
      }
    }
    expanded.push(curr);
  }

  return expanded;
}

class Parser {
  private pos = 0;

  constructor(
    private tokens: Token[],
    private scope: Record<string, number>
  ) {}

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private consume(): Token {
    return this.tokens[this.pos++];
  }

  parse(): number {
    const res = this.parseAddSub();
    if (this.pos < this.tokens.length) {
      throw new Error(t('Unexpected trailing token'));
    }
    return res;
  }

  private parseAddSub(): number {
    let left = this.parseMulDiv();
    while (true) {
      const tok = this.peek();
      if (tok?.type === 'op' && (tok.value === '+' || tok.value === '-')) {
        this.consume();
        const right = this.parseMulDiv();
        left = tok.value === '+' ? left + right : left - right;
      } else {
        break;
      }
    }
    return left;
  }

  private parseMulDiv(): number {
    let left = this.parseUnary();
    while (true) {
      const tok = this.peek();
      if (tok?.type === 'op' && (tok.value === '*' || tok.value === '/')) {
        this.consume();
        const right = this.parseUnary();
        left = tok.value === '*' ? left * right : left / right;
      } else {
        break;
      }
    }
    return left;
  }

  private parseUnary(): number {
    const tok = this.peek();
    if (tok?.type === 'op' && (tok.value === '+' || tok.value === '-')) {
      this.consume();
      const val = this.parseUnary();
      return tok.value === '-' ? -val : val;
    }
    return this.parsePower();
  }

  private parsePower(): number {
    const base = this.parsePrimary();
    const tok = this.peek();
    if (tok?.type === 'op' && tok.value === '^') {
      this.consume();
      const exp = this.parseUnary();
      return Math.pow(base, exp);
    }
    return base;
  }

  private parsePrimary(): number {
    const tok = this.peek();
    if (!tok) throw new Error(t('Unexpected end of expression'));

    if (tok.type === 'num') {
      this.consume();
      return tok.value;
    }

    if (tok.type === 'lparen') {
      this.consume();
      const val = this.parseAddSub();
      if (this.peek()?.type !== 'rparen') {
        throw new Error(t('Missing closing parenthesis'));
      }
      this.consume();
      return val;
    }

    if (tok.type === 'id') {
      this.consume();
      const name = tok.value;
      const lower = name.toLowerCase();

      if (this.peek()?.type === 'lparen') {
        this.consume();
        const args: number[] = [];
        if (this.peek()?.type !== 'rparen') {
          args.push(this.parseAddSub());
          while (this.peek()?.type === 'comma') {
            this.consume();
            args.push(this.parseAddSub());
          }
        }
        if (this.peek()?.type !== 'rparen') {
          throw new Error(t('Missing closing parenthesis after function args'));
        }
        this.consume();
        return this.evalFunc(lower, args);
      }

      if (name in this.scope) return this.scope[name];
      if (lower in this.scope) return this.scope[lower];
      if (lower === 'pi') return Math.PI;
      if (lower === 'e') return Math.E;
      if (lower === 'tau') return Math.PI * 2;
      throw new Error(t('Unknown variable: {name}', { name }));
    }

    throw new Error(t('Invalid expression token'));
  }

  private evalFunc(fn: string, args: number[]): number {
    const a = args[0] ?? NaN;
    const b = args[1] ?? NaN;
    switch (fn) {
      case 'sin':
        return Math.sin(a);
      case 'cos':
        return Math.cos(a);
      case 'tan':
        return Math.tan(a);
      case 'asin':
        return Math.asin(a);
      case 'acos':
        return Math.acos(a);
      case 'atan':
        return Math.atan(a);
      case 'abs':
        return Math.abs(a);
      case 'sqrt':
        return Math.sqrt(a);
      case 'log':
        return Math.log10(a);
      case 'ln':
        return Math.log(a);
      case 'exp':
        return Math.exp(a);
      case 'floor':
        return Math.floor(a);
      case 'ceil':
        return Math.ceil(a);
      case 'round':
        return Math.round(a);
      case 'min':
        return Math.min(...args);
      case 'max':
        return args.length >= 2 ? Math.max(a, b) : Math.max(...args);
      default:
        throw new Error(t('Unsupported function: {fn}', { fn }));
    }
  }
}

export function evaluateSafeMath(expr: string, scope: Record<string, number>): number | null {
  try {
    const tokens = tokenize(expr);
    if (tokens.length === 0) return null;
    const parser = new Parser(tokens, scope);
    const val = parser.parse();
    return Number.isFinite(val) ? Number(val.toFixed(4)) : null;
  } catch {
    return null;
  }
}
