import { Beyond, add, asQ, atomEl, atomOf, diff, div, fresh, fromNode, isZero, mul, num, pAtoms, poly, pow, q, qAdd, qMul, qNeg, qNum, same, sqrt, sub, valueOf, at as putIn, type El, type Q } from '../../shared/math/exact';
import { parseMath, variablesIn, type Node } from '../../shared/math/equivalence';
import { antiderivative } from '../../shared/math/integrate';
import { polyTex, productTex, tex } from '../../shared/math/print';
import { factor } from '../../shared/math/solve';
import { numberOf } from '../../shared/math/study';
import { toGreekNotation } from '../../shared/mathText';

/**
 * School exercises whose whole answer the app works out itself, with the steps a teacher writes: an equation of first,
 * second or higher degree, a 2 × 2 system, a derivative, an integral, a factorisation, an expansion, a simplified fraction.
 * Exact numbers all the way, and every answer is put back before it is shown. Anything else is null: the AI gets it.
 */
export type SolveTask = 'equation' | 'system' | 'derivative' | 'integral' | 'factor' | 'expand' | 'simplify';
export interface Solved { latex: string; label: string }

const LABEL: Record<SolveTask, [string, string]> = {
  equation: ['Λύση', 'Solution'], system: ['Λύση του συστήματος', 'Solution of the system'], derivative: ['Παράγωγος', 'Derivative'], integral: ['Ολοκλήρωμα', 'Integral'],
  factor: ['Παραγοντοποίηση', 'Factorisation'], expand: ['Ανάπτυγμα', 'Expansion'], simplify: ['Απλοποίηση', 'Simplification'],
};

const NAMES: Record<string, string> = { sin: '\\sin', cos: '\\cos', tan: '\\tan', cot: '\\cot', ln: '\\ln', log: '\\log' };
const level = (n: Node): number => (n.k === 'neg' || (n.k === 'num' && n.n < 0n) ? 1 : n.k !== 'bin' ? 4 : n.op === '+' || n.op === '-' ? 1 : n.op === '*' ? 2 : n.op === '/' ? 4 : 3);
const wrap = (s: string) => `\\left(${s}\\right)`;
const inside = (n: Node, least: number) => (level(n) < least ? wrap(written(n)) : written(n));

/** The formula as it was said, typeset. */
function written(n: Node): string {
  switch (n.k) {
    case 'num': return n.d === 1n ? String(n.n) : decimal(n.n, n.d) ?? `\\frac{${n.n}}{${n.d}}`;
    case 'const': return n.name === 'pi' ? '\\pi' : 'e';
    case 'var': return n.name;
    case 'neg': return `-${inside(n.a, 2)}`;
    case 'fn': {
      if (n.name === 'sqrt') return `\\sqrt{${written(n.a)}}`;
      if (n.name === 'exp') return `e^{${written(n.a)}}`;
      const name = Object.hasOwn(NAMES, n.name) ? NAMES[n.name] : null;
      if (!name) throw new Beyond(n.name);
      return n.a.k === 'var' ? `${name} ${n.a.name}` : `${name}${wrap(written(n.a))}`;
    }
    case 'bin': {
      const { a, b } = n;
      if (n.op === '+') return `${inside(a, 1)} + ${inside(b, 2)}`;
      if (n.op === '-') return `${inside(a, 1)} - ${inside(b, 2)}`;
      if (n.op === '/') return `\\frac{${written(a)}}{${written(b)}}`;
      if (n.op === '^') return a.k === 'fn' && Object.hasOwn(NAMES, a.name) ? `${NAMES[a.name]}^{${written(b)}} ${a.a.k === 'var' ? a.a.name : wrap(written(a.a))}` : `${a.k === 'var' || a.k === 'const' || (a.k === 'num' && a.n >= 0n && a.d === 1n) ? written(a) : wrap(written(a))}^{${written(b)}}`;
      const [l, r] = [inside(a, 2), inside(b, 2)];
      return `${l}${/^[\d-]/.test(r) || (b.k === 'bin' && b.op === '/' && /^\\frac/.test(l)) ? ' \\cdot ' : ' '}${r}`;
    }
  }
}
/** 5/2 → 2.5, as it was most likely typed; null for 1/3. */
function decimal(n: bigint, d: bigint): string | null {
  let k = d;
  while (k % 2n === 0n) k /= 2n;
  while (k % 5n === 0n) k /= 5n;
  const v = Number(n) / Number(d);
  return k === 1n && String(v).length <= 8 ? String(v) : null;
}

const lines = (rows: string[]) => (rows.length === 1 ? rows[0].replace('&', '') : `\\begin{aligned} ${rows.join(' \\\\ ')} \\end{aligned}`);
/** Every value of its letters gives the same: the exact answer against plain numbers. */
const agrees = (n: Node, e: El, xs = [0.37, 1.91, 2.63, 4.17]) => {
  let seen = 0;
  for (const x of xs) {
    const [a, b] = [numberOf(n, x), valueOf(e, x)];
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    if (Math.abs(a - b) > 1e-7 * Math.max(1, Math.abs(a))) return false;
    seen++;
  }
  return seen >= 2;
};
const readX = (src: string): Node | null => {
  try { const n = parseMath(src); return [...variablesIn(n)].every((v) => v === 'x') ? n : null; } catch { return null; }
};

// ---------------------------------------------------------------- equations

/** Coefficients of a polynomial of x with fractions only, lowest power first; null for anything else. */
function coefficients(e: El): Q[] | null {
  if (!asQ(poly(e.den))) return null;
  const under = asQ(poly(e.den))!, out: Q[] = [];
  for (const t of e.num.values()) {
    const [first, ...rest] = t.m;
    if (rest.length || (first && (first[0] !== 'x' || first[1].d !== 1n || first[1].n < 0n || first[1].n > 12n))) return null;
    out[first ? Number(first[1].n) : 0] = qMul(t.c, q(under.d, under.n));
  }
  for (let i = 0; i < out.length; i++) out[i] ??= q(0);
  return out;
}
const gcd = (a: bigint, b: bigint): bigint => (b ? gcd(b, a % b) : a < 0n ? -a : a);
const moves = (n: Node) => variablesIn(n).size > 0;
const X = () => fromNode(parseMath('x'));
const signed = (c: Q) => (c.n < 0n ? wrap(tex(num(c))) : tex(num(c)));

function rootsOf(c: Q[]): El[] {
  const [k, b, a] = [c[0], c[1], c[2] ?? q(0)];
  if (c.length === 2) return [div(num(qNeg(k)), num(b))];
  const D = qAdd(qMul(b, b), qMul(q(-4), qMul(a, k)));
  if (D.n < 0n) return [];
  if (D.n === 0n) return [div(num(qNeg(b)), num(qMul(q(2), a)))];
  const r = sqrt(num(D)), two = num(qMul(q(2), a));
  return [div(sub(num(qNeg(b)), r), two), div(add(num(qNeg(b)), r), two)].sort((x, y) => valueOf(x, 0) - valueOf(y, 0));
}

function equation(src: string, el: boolean): string | null {
  const sides = src.split('=');
  if (sides.length !== 2) return null;
  const [l, r] = sides.map(readX);
  if (!l || !r) return null;
  // «2 = x» is read from its other side.
  const h = moves(l) ? sub(fromNode(l), fromNode(r)) : sub(fromNode(r), fromNode(l)), c = coefficients(h);
  if (!c) return null;
  const or = el ? '\\ \\text{ή}\\ ' : '\\ \\text{or}\\ ', text = (g: string, e: string) => `\\text{${el ? g : e}}`;
  const first = `${written(l)} &= ${written(r)}`;
  if (c.length < 2) return isZero(h) ? lines([first, `0 &= 0,\\quad ${text('αληθεύει για κάθε x', 'true for every x')}`]) : lines([first, `${tex(num(c[0]))} &= 0,\\quad ${text('αδύνατη', 'no solution')}`]);
  const ok = (x: El) => isZero(putIn(h, x));
  if (c.length === 2) {
    const x = rootsOf(c)[0];
    if (!ok(x)) return null;
    const rows = [first];
    // Without the fractions.
    const by = num(c.reduce((k, v) => (k * v.d) / gcd(k, v.d), 1n));
    const moved = `${tex(mul(mul(num(c[1]), X()), by))} &= ${tex(mul(num(qNeg(c[0])), by))}`;
    if (moved !== first) rows.push(moved);
    const last = `x &= ${tex(x)}`;
    if (last !== rows[rows.length - 1]) rows.push(last);
    return lines(rows);
  }
  const standard = `${polyTex(h.num)} &= 0`;
  const plain = (s: string) => s.replace(/[\s{}]+/g, '');
  const square = c.length === 3 && c[1].n === 0n;
  const rows = plain(first) === plain(standard) || square ? [first] : [first, `${tex(h)} &= 0`];
  if (c.length === 3) {
    const [k, b, a] = c, xs = rootsOf(c);
    if (!xs.every(ok)) return null;
    if (b.n === 0n) {
      const v = div(num(qNeg(k)), num(a));
      if (plain(first) !== plain(`x^2 &= ${tex(v)}`)) rows.push(`x^2 &= ${tex(v)}`);
      if (!xs.length) return lines([...rows, `&\\ ${text('αδύνατη στους πραγματικούς', 'no real solution')}`]);
      return lines([...rows, k.n === 0n ? 'x &= 0' : `x &= ${tex(xs[1])}${or}x = ${tex(xs[0])}`]);
    }
    if (k.n === 0n) {
      const f = factor(h.num);
      return lines([...rows, `${productTex(f.unit, f.factors)} &= 0`, `x &= ${tex(xs[0])}${or}x = ${tex(xs[1])}`]);
    }
    const D = qAdd(qMul(b, b), qMul(q(-4), qMul(a, k)));
    rows.push(`\\Delta &= \\beta^2 - 4\\alpha\\gamma = ${signed(b)}^2 - 4 \\cdot ${signed(a)} \\cdot ${signed(k)} = ${tex(num(D))}`.replace(/\\beta\^2 - 4\\alpha\\gamma/, el ? '\\beta^2 - 4\\alpha\\gamma' : 'b^2 - 4ac'));
    if (D.n < 0n) return lines([...rows, `\\Delta &< 0,\\quad ${text('δεν έχει πραγματικές λύσεις', 'no real solutions')}`]);
    const top = tex(num(qNeg(b))), under = tex(num(qMul(q(2), a)));
    if (D.n === 0n) return lines([...rows, `x &= \\frac{${top}}{${under}} = ${tex(xs[0])}\\quad ${text('(διπλή ρίζα)', '(double root)')}`]);
    const whole = asQ(sqrt(num(D)));
    rows.push(`x_{1,2} &= \\frac{${top} \\pm \\sqrt{${tex(num(D))}}}{${under}}${whole ? ` = \\frac{${top} \\pm ${tex(num(whole))}}{${under}}` : ''}`);
    return lines([...rows, `x_1 &= ${tex(xs[0])},\\quad x_2 = ${tex(xs[1])}`]);
  }
  // Higher degree: only when it breaks into parts of first and second degree.
  const f = factor(h.num), found: El[] = [];
  if (f.factors.length === 1 && f.factors[0].k === 1) return null;
  for (const p of f.factors) {
    const part = coefficients(poly(p.p));
    if (!part || part.length > 3) return null;
    if (part.length > 1) found.push(...rootsOf(part));
  }
  if (!found.every(ok)) return null;
  const xs = found.sort((a, b) => valueOf(a, 0) - valueOf(b, 0));
  return lines([...rows, `${productTex(f.unit, f.factors)} &= 0`, xs.length ? `x &= ${xs.map(tex).join(`${or}x = `)}` : `&\\ ${text('δεν έχει πραγματικές λύσεις', 'no real solutions')}`]);
}

// ---------------------------------------------------------------- 2 × 2 systems

/** a·x + b·y + c, exactly; null for anything that is not that. */
function flat(n: Node): [Q, Q, Q] | null {
  const no = q(0);
  if (n.k === 'num') return [no, no, q(n.n, n.d)];
  if (n.k === 'var') return n.name === 'x' ? [q(1), no, no] : n.name === 'y' ? [no, q(1), no] : null;
  if (n.k === 'neg') { const a = flat(n.a); return a && (a.map(qNeg) as [Q, Q, Q]); }
  if (n.k !== 'bin') return null;
  const a = flat(n.a), b = flat(n.b);
  if (!a || !b) return null;
  const alone = (v: [Q, Q, Q]) => v[0].n === 0n && v[1].n === 0n;
  if (n.op === '+' || n.op === '-') return a.map((v, i) => qAdd(v, n.op === '+' ? b[i] : qNeg(b[i]))) as [Q, Q, Q];
  if (n.op === '*') return alone(a) ? (b.map((v) => qMul(v, a[2])) as [Q, Q, Q]) : alone(b) ? (a.map((v) => qMul(v, b[2])) as [Q, Q, Q]) : null;
  if (n.op === '/') return alone(b) && b[2].n !== 0n ? (a.map((v) => qMul(v, q(b[2].d, b[2].n))) as [Q, Q, Q]) : null;
  return null;
}

function system(parts: string[], el: boolean): string | null {
  if (parts.length !== 2) return null;
  const rows: Array<[Q, Q, Q]> = [], said: string[] = [];
  for (const p of parts) {
    const sides = p.split('=');
    if (sides.length !== 2) return null;
    let l: Node, r: Node;
    try { l = parseMath(sides[0]); r = parseMath(sides[1]); } catch { return null; }
    const [a, b] = [flat(l), flat(r)];
    if (!a || !b) return null;
    const v = a.map((x, i) => qAdd(x, qNeg(b[i])));
    rows.push([v[0], v[1], qNeg(v[2])]);
    said.push(`${written(l)} = ${written(r)}`);
  }
  if (rows.some(([a, b]) => a.n === 0n && b.n === 0n)) return null;
  const [[a, b, c], [d, e, f]] = rows;
  const det = (p: Q, s: Q, t: Q, u: Q) => qAdd(qMul(p, u), qNeg(qMul(s, t)));
  const shown = (p: Q, s: Q, t: Q, u: Q) => `\\begin{vmatrix} ${tex(num(p))} & ${tex(num(s))} \\\\ ${tex(num(t))} & ${tex(num(u))} \\end{vmatrix} = ${tex(num(det(p, s, t, u)))}`;
  const D = det(a, b, d, e), Dx = det(c, b, f, e), Dy = det(a, c, d, f);
  const out = [`&\\begin{cases} ${said.join(' \\\\ ')} \\end{cases}`, `D &= ${shown(a, b, d, e)}`];
  if (D.n === 0n) return lines([...out, Dx.n !== 0n || Dy.n !== 0n ? `D_x &= ${tex(num(Dx))},\\ D_y = ${tex(num(Dy))}` : 'D_x &= D_y = 0', `&\\text{${Dx.n !== 0n || Dy.n !== 0n ? (el ? 'Το σύστημα είναι αδύνατο' : 'No solution') : el ? 'Άπειρες λύσεις' : 'Infinitely many solutions'}}`]);
  const [x, y] = [Dx, Dy].map((v) => qMul(v, q(D.d, D.n)));
  if (!rows.every(([p, s, k]) => qNum(qAdd(qAdd(qMul(p, x), qMul(s, y)), qNeg(k))) === 0)) return null;
  const over = (v: Q) => (D.n === 1n && D.d === 1n ? '' : `\\frac{${tex(num(v))}}{${tex(num(D))}} = `);
  return lines([...out, `D_x &= ${shown(c, b, f, e)}`, `D_y &= ${shown(a, c, d, f)}`, `x &= \\frac{D_x}{D} = ${over(Dx)}${tex(num(x))},\\quad y = \\frac{D_y}{D} = ${over(Dy)}${tex(num(y))}`]);
}

// ---------------------------------------------------------------- derivatives and integrals

const prime = (n: Node) => (n.k === 'var' ? "(x)'" : `${wrap(written(n))}'`);
/** The parts of a sum with their signs. */
function termsOf(n: Node): Array<[string, Node]> {
  const terms: Array<[string, Node]> = [];
  const open = (m: Node, sign: string) => { if (m.k === 'bin' && (m.op === '+' || m.op === '-')) { open(m.a, sign); open(m.b, m.op === '+' ? sign : sign === '+' ? '-' : '+'); } else terms.push([sign, m]); };
  open(n, '+');
  return terms;
}
const isSum = (n: Node) => n.k === 'bin' && (n.op === '+' || n.op === '-');
/** What a function of something longer than x gives, before the derivative of that. */
function outer(n: Node): string {
  if (n.k === 'fn' && n.a.k !== 'var' && moves(n.a)) {
    const u = written(n.a), to: Record<string, string> = { sin: `\\cos${wrap(u)}`, cos: `-\\sin${wrap(u)}`, ln: `\\frac{1}{${u}}`, sqrt: `\\frac{1}{2\\sqrt{${u}}}`, exp: `e^{${u}}` };
    return Object.hasOwn(to, n.name) ? `${to[n.name]} \\cdot ${prime(n.a)}` : '';
  }
  if (n.k !== 'bin' || n.op !== '^') return '';
  if (n.a.k === 'const' && n.a.name === 'e' && n.b.k !== 'var') return `e^{${written(n.b)}} \\cdot ${prime(n.b)}`;
  if (n.a.k === 'var' || !moves(n.a) || n.b.k !== 'num' || n.b.d !== 1n || n.b.n < 2n) return '';
  const less = n.b.n - 1n;
  return `${n.b.n}${wrap(written(n.a))}${less === 1n ? '' : `^{${less}}`} \\cdot ${prime(n.a)}`;
}
/** The rule that is used, written out; '' when the derivative is known at once. */
function byRule(n: Node): string {
  if (n.k !== 'bin') return outer(n);
  if (isSum(n)) {
    const terms = termsOf(n);
    return terms.length > 5 ? '' : terms.map(([s, m], i) => `${i ? ` ${s} ` : s === '-' ? '-' : ''}${prime(m)}`).join('');
  }
  if (n.op === '*' && moves(n.a) && moves(n.b)) return `${prime(n.a)} \\cdot ${inside(n.b, 2)} + ${inside(n.a, 2)} \\cdot ${prime(n.b)}`;
  if (n.op === '/' && moves(n.b)) return `\\frac{${prime(n.a)} \\cdot ${inside(n.b, 2)} - ${inside(n.a, 2)} \\cdot ${prime(n.b)}}{${n.b.k === 'var' ? 'x' : wrap(written(n.b))}^2}`;
  return outer(n);
}

/** The derivative as a teacher leaves it: factored where that is shorter, no root on top, 1/cos² and not −1/(sin² − 1). */
function tidy(e: El): string {
  const root = [...tex(e).matchAll(/\\sqrt/g)].length ? pAtoms(e.num).find((id) => atomOf(id).kind === 'sqrt' && atomOf(id).x) : undefined;
  if (root) {
    const m = mul(e, atomEl(root));
    const free = ![...pAtoms(m.num), ...pAtoms(m.den)].some((id) => atomOf(id).kind === 'sqrt');
    if (free) { const cut = tex(m), f = /^(-?)\\frac\{(.*)\}\{([^{}]*)\}$/.exec(cut), r = tex(atomEl(root)); return f ? `${f[1]}\\frac{${f[2]}}{${f[3]} ${r}}` : `\\frac{${cut}}{${r}}`; }
  }
  const s = tex(e), cos = /^-\\frac\{(.+)\}\{\\sin\^\{2\} ?([a-z]|\\left\([^()]*\\right\)) - 1\}$/.exec(s);
  if (cos) return `\\frac{${cos[1]}}{\\cos^{2} ${cos[2]}}`;
  const up = factor(e.num), down = asQ(poly(e.den)) ? null : factor(e.den);
  const whole = (f: typeof up) => f.factors.reduce((v, p) => mul(v, pow(poly(p.p), p.k)), num(f.unit));
  if (!same(whole(up), poly(e.num)) || (down && !same(whole(down), poly(e.den)))) return s;
  const short = down ? `\\frac{${productTex(up.unit, up.factors)}}{${productTex(down.unit, down.factors)}}` : same(poly(e.den), num(1)) ? productTex(up.unit, up.factors) : s;
  // 3x² + 2x stays as it is; 10(2x + 1)⁴ and e^x(x − 1) are better in parts.
  const long = (t: string) => t.replace(/\\left|\\right|\s/g, '').length;
  return (!coefficients(e) || up.factors.some((p) => p.k > 2 && p.p.size > 1)) && long(short) <= long(s) && !/^\\frac\{-/.test(short) ? short : s;
}

function derivative(src: string): string | null {
  const n = readX(src);
  if (!n || !moves(n)) return null;
  const f = fromNode(n), d = diff(f);
  if (!agrees(n, f)) return null;
  // Against the slope of the plain numbers.
  const h = 1e-5;
  for (const x of [0.41, 1.3, 2.2]) {
    const slope = (numberOf(n, x + h) - numberOf(n, x - h)) / (2 * h);
    if (Number.isFinite(slope) && Math.abs(slope - valueOf(d, x)) > 1e-4 * Math.max(1, Math.abs(slope))) return null;
  }
  // With a root in it, a sum stays a sum: one fraction for all of it is not what anybody writes.
  const answer = /\\sqrt/.test(tex(d)) && isSum(n)
    ? termsOf(n).map(([s, m]) => [s, diff(fromNode(m))] as const).filter(([, v]) => !isZero(v)).map(([s, v], i) => { const t = tidy(v), minus = t.startsWith('-'); const sign = (s === '-') !== minus ? '-' : '+'; return `${i ? ` ${sign} ` : sign === '-' ? '-' : ''}${minus ? t.slice(1) : t}`; }).join('')
    : tidy(d);
  // «ln x e^x» can be read in two ways.
  if (/\\ln [a-z] (?:e|\\sqrt)/.test(answer)) return null;
  const rule = byRule(n), rows = [`f(x) &= ${written(n)}`];
  rows.push(...(rule ? [`f'(x) &= ${rule}`, `&= ${answer}`] : [`f'(x) &= ${answer}`]));
  return lines(rows);
}

/** ∫1/x is ln|x| at school: a logarithm that was not there before takes the absolute value. */
const absolute = (s: string) => s.replace(/\\ln\s*\\left\(([^()]*)\\right\)/g, (all, u: string) => (/^x\^\{2\} \+ \d+$/.test(u) ? all : `\\ln\\left|${u}\\right|`)).replace(/\\ln ([a-z])(?![a-z\\])/g, '\\ln\\left|$1\\right|');

/** x³/3 and not 1/3 x³. */
const overThree = (s: string) => s.replace(/\\frac\{(\d+)\}\{(\d+)\} (x(?:\^\{\d+\})?)(?= [+-]|$)/g, (_m, a: string, b: string, x: string) => `\\frac{${a === '1' ? '' : `${a} `}${x}}{${b}}`);

function integral(src: string, from?: string, to?: string): string | null {
  const n = readX(src);
  if (!n) return null;
  const f = fromNode(n);
  if (!agrees(n, f)) return null;
  const body = level(n) < 2 ? wrap(written(n)) : written(n);
  if (from === undefined || to === undefined) {
    const F = antiderivative(f);
    if (!F || !same(diff(F), f)) return null;
    const shown = /\\ln/.test(tex(F)) && !/\\ln/.test(tex(f)) ? absolute(tex(F)) : tex(F);
    return `\\int ${body}\\,dx = ${overThree(shown)} + c`;
  }
  const ends = [from, to].map(readX);
  if (!ends[0] || !ends[1] || moves(ends[0]) || moves(ends[1])) return null;
  const [a, b] = [fromNode(ends[0]), fromNode(ends[1])], [va, vb] = [valueOf(a, 0), valueOf(b, 0)];
  if (!Number.isFinite(va) || !Number.isFinite(vb) || Math.abs(vb - va) > 1e4) return null;
  const F = antiderivative(f, (va + vb) / 2);
  if (!F || !same(diff(F), f)) return null;
  const [Fa, Fb] = [putIn(F, a), putIn(F, b)], value = sub(Fb, Fa);
  // The area under the plain numbers: a function that is not continuous between the ends does not pass.
  const N = 4000, w = (vb - va) / N;
  let sum = 0;
  for (let i = 0; i <= N; i++) { const v = numberOf(n, va + i * w); if (!Number.isFinite(v)) return null; sum += v * (i === 0 || i === N ? 1 : i % 2 ? 4 : 2); }
  const plain = (sum * w) / 3;
  if (Math.abs(plain - valueOf(value, 0)) > 1e-4 * Math.max(1, Math.abs(plain))) return null;
  const minus = `${tex(Fb)} - ${/^-|[+-]/.test(tex(Fa).replace(/\{[^{}]*\}/g, '')) ? wrap(tex(Fa)) : tex(Fa)}`;
  return lines([`\\int_{${written(ends[0])}}^{${written(ends[1])}} ${body}\\,dx &= \\left[ ${overThree(tex(F))} \\right]_{${written(ends[0])}}^{${written(ends[1])}}`, `&= ${minus}`, `&= ${tex(value)}`]);
}

// ---------------------------------------------------------------- the same thing, written another way

function rewritten(task: 'factor' | 'expand' | 'simplify', src: string): string | null {
  const n = readX(src);
  if (!n || !moves(n)) return null;
  const e = fromNode(n), was = written(n);
  if (!agrees(n, e)) return null;
  if (task === 'expand') return asQ(poly(e.den)) && tex(e).replace(/\s/g, '') !== was.replace(/\s/g, '') ? `${was} = ${tex(e)}` : null;
  if (task === 'factor') {
    if (!coefficients(e)) return null;
    const f = factor(e.num), one = num(f.unit);
    if (f.factors.reduce((k, p) => k + p.k, 0) < 2 && (f.unit.n === 1n || f.unit.n === -1n) && f.unit.d === 1n) return null;
    if (!same(f.factors.reduce((v, p) => mul(v, pow(poly(p.p), p.k)), one), poly(e.num)) || !same(poly(e.num), e)) return null;
    return `${was} = ${productTex(f.unit, f.factors)}`;
  }
  // The values that were not allowed stay out, also when what made them so is gone.
  const out: Q[] = [];
  const under = (m: Node): boolean => {
    if (m.k === 'neg' || m.k === 'fn') return under(m.a) && (m.k === 'neg' || !moves(m));
    if (m.k !== 'bin') return true;
    if (m.op === '^' && !(m.b.k === 'num' && m.b.n > 0n)) return false;
    if (m.op === '/' && moves(m.b)) {
      for (const p of factor(fromNode(m.b).num).factors) {
        const c = coefficients(poly(p.p));
        if (!c || c.length > 3) return false;
        if (c.length < 2) continue;
        for (const r of rootsOf(c)) { const v = asQ(r); if (!v) return false; if (!out.some((o) => o.n === v.n && o.d === v.d)) out.push(v); }
      }
    }
    return under(m.a) && under(m.b);
  };
  if (!under(n) || tex(e).replace(/\s/g, '') === was.replace(/\s/g, '')) return null;
  out.sort((a, b) => qNum(a) - qNum(b));
  return `${was} = ${tex(e)}${out.length ? `,\\quad ${out.map((v) => `x \\ne ${tex(num(v))}`).join(',\\ ')}` : ''}`;
}

/** The worked answer, or null when it is not one of these or could not be proven. */
export function solveExactly(task: SolveTask, parts: string[], el: boolean, ends: [string, string] | null = null): Solved | null {
  try {
    const latex = fresh(() => {
      switch (task) {
        case 'equation': return equation(parts[0], el);
        case 'system': return system(parts, el);
        case 'derivative': return derivative(parts[0]);
        case 'integral': return integral(parts[0], ends?.[0], ends?.[1]);
        default: return rewritten(task, parts[0]);
      }
    }, 1200);
    if (!latex || latex.length > 1400) return null;
    return { latex: el ? toGreekNotation(latex).replace(/(\d)\.(?=\d)/g, '$1{,}') : latex, label: LABEL[task][el ? 0 : 1] };
  } catch { return null; }
}

/** A problem that is nothing but an equation or a system: «2x^2 - 5x + 3 = 0». */
export function solveBare(problem: string, el: boolean): Solved | null {
  const s = problem.replace(/\$/g, '').trim();
  if (!/=/.test(s) || /[^\sx\dy+\-−*·×/^()=.,;²³]|\d,\s?\d/i.test(s.replace(/(?<=\d),(?=\d)/g, '.'))) return null;
  const parts = s.replace(/(?<=\d),(?=\d)/g, '.').split(/\s*[,;]\s*|\n/).filter(Boolean);
  return parts.length === 1 ? solveExactly('equation', parts, el) : solveExactly('system', parts, el);
}
