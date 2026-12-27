import { parseMath, variablesIn, type Node } from './equivalence';

/**
 * A formula with letters in it, such as x² − 2κx + 1: which letters there are, and the formula once
 * each has a value. The studio solves for the value a slider stands at; it does not solve for every κ.
 */
export const MOST_LETTERS = 3;
const COMPARE = /(<=|>=|≤|≥|<|>|=)/;
const NAME = /^\s*(?:[fghy]\s*\(\s*x\s*\)|y)\s*=(?=.)/i;

const read = (src: string): Node | null => { try { return parseMath(src); } catch { return null; } };
/** The parts between the signs of an equation or inequality, with the signs between them. */
const parts = (src: string, relation: boolean) => {
  const s = src.replace(NAME, '');
  return relation ? s.split(COMPARE) : [s];
};

/** The letters that are not x, in the order they are written; none when the formula cannot be read. */
export function lettersIn(src: string, relation = false): string[] {
  const out: string[] = [];
  for (const [i, p] of parts(src, relation).entries()) {
    if (i % 2 || !p.trim()) continue;
    const n = read(p);
    if (!n) return [];
    for (const v of variablesIn(n)) if (v.toLowerCase() !== 'x' && !out.includes(v)) out.push(v);
  }
  return out.slice(0, MOST_LETTERS);
}

function write(n: Node, values: Record<string, number>): string {
  switch (n.k) {
    case 'num': return n.d === 1n ? String(n.n) : `(${n.n}/${n.d})`;
    case 'const': return n.name;
    case 'var': return n.name in values ? `(${plain(values[n.name])})` : n.name;
    case 'neg': return `(-${write(n.a, values)})`;
    case 'fn': return `${n.name}(${write(n.a, values)})`;
    default: return `(${write(n.a, values)}${n.op}${write(n.b, values)})`;
  }
}
const plain = (v: number) => String(Number(v.toFixed(4)));

/** The formula with the values put in. As it was when it has no such letter or cannot be read. */
export function withLetters(src: string, values: Record<string, number>, relation = false): string {
  if (!Object.keys(values).length) return src;
  const out: string[] = [];
  for (const [i, p] of parts(src, relation).entries()) {
    const n = i % 2 || !p.trim() ? null : read(p);
    if (!(i % 2) && p.trim() && !n) return src;
    out.push(n ? write(n, values) : p);
  }
  return out.join(' ');
}

/** «κ=2;λ=-1», as it is kept with the experiment. */
export function readLetters(text: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of text.split(';')) {
    const m = /^\s*(\S{1,3})\s*=\s*(-?\d+(?:\.\d+)?)\s*$/.exec(p);
    if (m && Number.isFinite(Number(m[2]))) out[m[1]] = Math.max(-20, Math.min(20, Number(m[2])));
  }
  return out;
}
export const writeLetters = (v: Record<string, number>): string => Object.entries(v).map(([k, x]) => `${k}=${plain(x)}`).join(';');
