import { atomOf, asQ, contentOf, divideExactly, hasX, num, poly, q, qMul, qInv, qNum, valueOf, type Atom, type El, type Poly, type Powers, type Q, type Term } from './exact';

/** Exact expressions as LaTeX, the way a book prints them. `\sin` is shown as «ημ» by the app's own macros. */
const bracket = (s: string) => `\\left(${s}\\right)`;
const qTex = (c: Q): string => {
  const s = c.n < 0n ? '-' : '', n = c.n < 0n ? -c.n : c.n;
  return c.d === 1n ? `${s}${n}` : `${s}\\frac{${n}}{${c.d}}`;
};
const plain = (u: El) => /^[a-z]$|^\\pi$|^\d+$/.test(tex(u));
const inside = (u: El) => (plain(u) ? ` ${tex(u)}` : bracket(tex(u)));

/** How far a term goes to the front: e^x before x², x² before x. */
function weight(t: Term): number {
  let w = 0;
  for (const [id, e] of t.m) {
    const a = atomOf(id), k = qNum(e);
    if (a.kind === 'x') w += k * 10;
    else if (a.x && a.kind === 'exp') w += k * 40;
    else if (a.x) w += 3 * k;
    else w += 0.1;
  }
  return w;
}

function powers(m: Powers): string {
  let roots = 1n;
  const left: Array<[number, string]> = [];
  let up: El | null = null;
  const E = (u: El) => { up = up ? sum2(up, u) : u; };
  for (const [id, e] of m) {
    const a = atomOf(id);
    const k = Number(e.n);
    const hi = k === 1 ? '' : `^{${k}}`;
    if (a.kind === 'exp') {
      const only = [...a.u!.num.values()][0];
      const base = only && a.u!.num.size === 1 && only.m.find(([i, p]) => atomOf(i).kind === 'ln' && !atomOf(i).x && p.n === 1n);
      if (base) {
        const rest: El = { num: new Map([['r', { c: qMul(only.c, e), m: only.m.filter((t) => t !== base) }]]), den: num(1).num };
        left.push([5, `${tex(atomOf(base[0]).u!)}^{${tex(rest)}}`]);
      } else E({ num: new Map([...a.u!.num].map(([key, t]) => [key, { c: qMul(t.c, e), m: t.m }])), den: a.u!.den });
    } else if (a.kind === 'sqrt') {
      const n = asQ(a.u!);
      if (n && k === 1) roots *= n.n;
      else left.push([a.x ? 4 : 0, `\\sqrt{${tex(a.u!)}}${hi}`]);
    } else if (a.kind === 'pi') left.push([1, `\\pi${hi}`]);
    else if (a.kind === 'x') left.push([2, `x${hi}`]);
    else left.push([a.kind === 'ln' ? 4.5 : 4, `\\${a.kind}${hi}${inside(a.u!)}`]);
  }
  if (roots > 1n) left.push([-1, `\\sqrt{${roots}}`]);
  if (up) left.push([6, `e${tex(up) === '1' ? '' : `^{${tex(up)}}`}`]);
  // A function next to something else must not swallow it: x ln x, never ln x x.
  return left.sort(([a], [b]) => a - b).map(([, s]) => s).join(' ');
}
const sum2 = (a: El, b: El): El => ({ num: new Map([...a.num, ...b.num]), den: a.den });

/** The sign of the term a book writes first. */
export const leads = (p: Poly): 1 | -1 => ([...p.values()].sort((a, b) => weight(b) - weight(a))[0].c.n < 0n ? -1 : 1);

export function polyTex(p: Poly): string {
  const ts = [...p.values()].sort((a, b) => weight(b) - weight(a));
  if (!ts.length) return '0';
  // "1 − x" rather than "−x + 1" when that saves a leading minus.
  if (ts.length === 2 && ts[0].c.n < 0n && ts[1].c.n > 0n) ts.reverse();
  return ts.map((t, i) => {
    const minus = t.c.n < 0n;
    const c = minus ? { n: -t.c.n, d: t.c.d } : t.c;
    const m = powers(t.m);
    const body = !m ? qTex(c) : c.n === 1n && c.d === 1n ? m : c.d === 1n ? `${c.n} ${m}` : !t.m.some(([id]) => atomOf(id).x) ? `\\frac{${c.n === 1n ? '' : `${c.n} `}${m}}{${c.d}}` : `${qTex(c)} ${m}`;
    return `${minus ? (i ? ' - ' : '-') : i ? ' + ' : ''}${body}`;
  }).join('');
}

export function tex(e: El): string {
  if (e.den.size === 1 && e.den.has('')) return polyTex(e.num);
  // Something over e^x reads better as something times e^(−x).
  const only = e.den.size === 1 ? [...e.den.values()][0] : null;
  if (only && only.m.every(([id]) => atomOf(id).kind === 'exp' && atomOf(id).x)) {
    const under: Poly = new Map([['e', { c: qInv(only.c), m: only.m.map(([id, k]) => [id, { n: -k.n, d: k.d }] as [string, Q]) }]]);
    const first = [...e.num.values()][0];
    if (e.num.size === 1 && !first.m.some(([id]) => atomOf(id).kind === 'exp')) return polyTex(new Map([['e', { c: qMul(first.c, qInv(only.c)), m: [...first.m, ...[...under.values()][0].m] }]]));
    if (e.num.size > 1) return `${bracket(polyTex(e.num))} ${polyTex(under)}`;
  }
  // 1/√e as e^(−1/2).
  if (only && only.m.length === 1 && atomOf(only.m[0][0]).kind === 'exp' && only.m[0][1].d !== 1n && e.num.size === 1) {
    const t = [...e.num.values()][0];
    return polyTex(new Map([['e', { c: qMul(t.c, qInv(only.c)), m: [...t.m, [only.m[0][0], { n: -only.m[0][1].n, d: only.m[0][1].d }] as [string, Q]] }]]));
  }
  const c = contentOf(e.num);
  const minus = c.n < 0n;
  const top = minus ? new Map([...e.num].map(([k, t]) => [k, { c: { n: -t.c.n, d: t.c.d }, m: t.m }])) : e.num;
  // No fractions inside a fraction.
  const cs = [...top.values()].reduce((d, t) => (t.c.d > d ? t.c.d : d), 1n);
  const clear = (p: Poly): Poly => new Map([...p].map(([k, t]) => [k, { c: qMul(t.c, q(cs)), m: t.m }]));
  const whole = [...clear(top).values()].every((t) => t.c.d === 1n);
  return `${minus ? '-' : ''}\\frac{${polyTex(whole ? clear(top) : top)}}{${polyTex(whole ? clear(e.den) : e.den)}}`;
}

/** A product as it was factored: x(2 ln x + 1), with the sign and number in front. */
export function productTex(unit: Q, factors: Array<{ p: Poly; k: number }>): string {
  const many = factors.length > 1 || !(unit.n === 1n && unit.d === 1n);
  const sorted = [...factors].sort((a, b) => Number(a.p.size > 1) - Number(b.p.size > 1));
  const parts = sorted.map((f) => {
    const s = polyTex(f.p), one = f.p.size === 1;
    return f.k === 1 ? (many && !one ? bracket(s) : s) : `${/^[a-z]$/.test(s) ? s : bracket(s)}^{${f.k}}`;
  });
  const u = qTex(unit);
  if (!parts.length) return u;
  return `${u === '1' ? '' : u === '-1' ? '-' : `${u} `}${parts.join(' ')}`;
}

/** Decimals for the reader: «≈ 0,37». */
export const near = (v: number, comma: boolean, digits = 2): string => {
  const s = (Math.abs(v) < 5e-3 && v !== 0 ? v.toPrecision(2) : v.toFixed(digits)).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
  return comma ? s.replace('.', ',') : s;
};
export const isPlainNumber = (e: El) => Boolean(asQ(e)) && !hasX(e);
export { valueOf, poly, divideExactly, type Atom };
