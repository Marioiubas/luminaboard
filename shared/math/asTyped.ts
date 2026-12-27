import { parseMath, type Node } from './equivalence';

/**
 * A formula printed the way it was written: nothing is multiplied out, cancelled or put in another
 * order. The words of an exercise need this: (x²−4)/(x−2) shown as x+2 would be half the solution.
 */
const LEVEL = { sum: 1, product: 2, power: 3, atom: 4 };
const level = (n: Node): number => {
  switch (n.k) {
    case 'num': return n.n < 0n ? LEVEL.sum : n.d === 1n ? LEVEL.atom : LEVEL.power;
    case 'neg': return LEVEL.sum;
    case 'bin': return n.op === '+' || n.op === '-' ? LEVEL.sum : n.op === '*' ? LEVEL.product : n.op === '/' ? LEVEL.power : isRoot(n) ? LEVEL.atom : LEVEL.power;
    case 'fn': return n.name === 'sqrt' || n.name === 'abs' ? LEVEL.atom : LEVEL.product;
    default: return LEVEL.atom;
  }
};
/** x^(1/3) is written as a cube root. */
const isRoot = (n: Node): boolean => n.k === 'bin' && n.op === '^' && rootOf(n.b) !== null;
const rootOf = (b: Node): string | null => {
  if (b.k === 'num' && b.n === 1n && b.d > 1n && b.d < 10n) return String(b.d);
  if (b.k === 'bin' && b.op === '/' && b.a.k === 'num' && b.a.n === 1n && b.a.d === 1n && b.b.k === 'num' && b.b.d === 1n && b.b.n > 1n && b.b.n < 10n) return String(b.b.n);
  return null;
};
const wrap = (n: Node, least: number): string => (level(n) < least ? `\\left(${print(n)}\\right)` : print(n));

/** A fraction whose bottom is a power of ten was typed as a decimal. */
function number(n: bigint, d: bigint): string {
  if (d === 1n) return String(n);
  let ten = 10n, places = 1;
  while (ten % d && places < 5) { ten *= 10n; places++; }
  if (ten % d) return `${n < 0n ? '-' : ''}\\frac{${n < 0n ? -n : n}}{${d}}`;
  const v = (n * ten) / d, digits = String(v < 0n ? -v : v).padStart(places + 1, '0');
  return `${v < 0n ? '-' : ''}${digits.slice(0, -places)}{,}${digits.slice(-places)}`;
}

const LETTERS: Record<string, string> = { α: '\\alpha', β: '\\beta', γ: '\\gamma', δ: '\\delta', θ: '\\theta', κ: '\\kappa', λ: '\\lambda', μ: '\\mu', ν: '\\nu', ρ: '\\rho', τ: '\\tau', φ: '\\varphi', ω: '\\omega' };

function print(n: Node): string {
  switch (n.k) {
    case 'num': return number(n.n, n.d);
    case 'const': return n.name === 'pi' ? '\\pi' : 'e';
    case 'var': return LETTERS[n.name] ?? n.name;
    case 'neg': return `-${wrap(n.a, LEVEL.product)}`;
    case 'fn': {
      if (n.name === 'sqrt') return `\\sqrt{${print(n.a)}}`;
      if (n.name === 'abs') return `\\left|${print(n.a)}\\right|`;
      if (n.name === 'exp') return `e^{${print(n.a)}}`;
      const name = ({ asin: '\\arcsin', acos: '\\arccos', atan: '\\arctan' } as Record<string, string>)[n.name] ?? `\\${n.name}`;
      const plain = n.a.k === 'var' || n.a.k === 'const' || (n.a.k === 'num' && n.a.n >= 0n);
      return plain ? `${name} ${print(n.a)}` : `${name}\\left(${print(n.a)}\\right)`;
    }
    case 'bin': {
      if (n.op === '/') return `\\frac{${print(n.a)}}{${print(n.b)}}`;
      if (n.op === '^') {
        const root = rootOf(n.b);
        if (root) return `\\sqrt[${root}]{${print(n.a)}}`;
        // ημ²x, not (ημx)².
        if (n.a.k === 'fn' && level(n.a) !== LEVEL.atom && n.a.name !== 'exp' && n.b.k === 'num' && n.b.d === 1n && n.b.n > 1n) return print(n.a).replace(/^(\\[a-z]+)/, `$1^{${n.b.n}}`);
        return `${wrap(n.a, LEVEL.atom)}^{${print(n.b)}}`;
      }
      if (n.op === '*') {
        const a = wrap(n.a, LEVEL.product), b = wrap(n.b, LEVEL.product);
        return /^[\d-]/.test(b) || (n.a.k === 'var' && n.b.k === 'var' && a === b) || (/\d$/.test(a) && b.startsWith('\\frac')) ? `${a} \\cdot ${b}` : `${a} ${b}`;
      }
      return `${print(n.a)} ${n.op} ${wrap(n.b, n.op === '-' ? LEVEL.product : n.b.k === 'neg' || (n.b.k === 'num' && n.b.n < 0n) ? LEVEL.product : LEVEL.sum)}`;
    }
  }
}

/** The formula in LaTeX, as it was typed; null when it cannot be read. */
export function asTyped(src: string): string | null {
  try {
    return print(parseMath(src.replace(/^\s*(?:[fghy]\s*(?:\(\s*x\s*\))?|y)\s*=/i, '')));
  } catch {
    return null;
  }
}
