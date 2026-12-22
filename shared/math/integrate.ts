import { Beyond, ONE, ZERO, add, atomEl, atomOf, cos, diff, div, divideExactly, freeProduct, hasX, isZero, ln, mul, neg, num, pAtoms, pConst, pGcd, poly, q, qAdd, qInv, qMul, qNeg, sin, sub, valueOf, type El, type Poly, type Q } from './exact';
import { factor } from './solve';

/**
 * An antiderivative of f, or null. The candidates are the terms that could give f when differentiated,
 * with unknown numbers in front; the numbers come from an exact linear system, so F′ = f holds exactly.
 */
export function antiderivative(f: El, near = 1): El | null {
  try { return search(f, near); } catch (e) { if (e instanceof Beyond) return null; throw e; }
}

function search(f: El, near: number): El | null {
  if (isZero(f)) return ZERO;
  if (!hasX(f)) return mul(f, atomEl('x'));
  // The bottom loses one power of each factor.
  let under: El = ONE;
  const logs: El[] = [];
  for (const { p, k } of factor(f.den).factors) {
    const e = poly(p);
    if (!hasX(e)) { under = mul(under, e); continue; }
    if (e.num.size === 1 && atomOf(pAtoms(p)[0]).kind === 'exp') { under = mul(under, e); continue; }
    for (let i = 1; i < k; i++) under = mul(under, e);
    logs.push(ln(valueOf(e, near) < 0 ? neg(e) : e));
  }
  // Powers each function may have.
  const boxes: El[][] = [];
  const range = (id: string): [number, number] => { const ks = [...f.num.values()].map((t) => { const e = t.m.find(([a]) => a === id)?.[1]; return e ? Number(e.n) / Number(e.d) : 0; }); return [Math.min(...ks), Math.max(...ks)]; };
  const ids = new Set(pAtoms(f.num).filter((id) => atomOf(id).x));
  ids.add('x');
  for (const l of logs) for (const id of pAtoms(l.num)) if (atomOf(id).x && atomOf(id).kind === 'ln') ids.add(id);
  for (const id of [...ids]) {
    const a = atomOf(id);
    if (a.kind === 'sin') ids.add(pAtoms(cos(a.u!).num)[0]);
    if (a.kind === 'cos') ids.add(pAtoms(sin(a.u!).num)[0]);
  }
  const deg = (p: Poly) => Math.max(0, ...[...p.values()].map((t) => Number(t.m.find(([a]) => a === 'x')?.[1].n ?? 0n)));
  for (const id of ids) {
    const a = atomOf(id), [, hi] = range(id);
    if (a.kind === 'exp') {
      const es = new Map<string, Q>();
      for (const t of f.num.values()) { const e = t.m.find(([x]) => x === id)?.[1] ?? q(0); es.set(`${e.n}/${e.d}`, e); }
      boxes.push([...es.values()].map((e) => (e.n === 0n ? ONE : atomEl(id, e))));
    } else {
      const top = a.kind === 'x' ? hi + 1 + (f.num.size && [...ids].some((i) => atomOf(i).kind === 'sqrt') ? 2 : 0) : a.kind === 'cos' || a.kind === 'sqrt' ? 1 : hi + 1;
      const most = a.kind === 'x' ? Math.max(top, deg(under.num) + 1) : top;
      boxes.push(Array.from({ length: Math.min(most, 9) + 1 }, (_, k) => (k ? atomEl(id, q(k)) : ONE)));
    }
  }
  const constants = [...new Set([...f.num.values()].map((t) => t.m.filter(([id]) => !atomOf(id).x)).map((m) => JSON.stringify(m.map(([id, e]) => [id, String(e.n), String(e.d)]))))].map((s) => (JSON.parse(s) as Array<[string, string, string]>).reduce((e, [id, n, d]) => mul(e, atomEl(id, q(BigInt(n), BigInt(d)))), ONE));
  // ημ(πx) needs 1/π in front, 2^x needs 1/ln 2.
  for (const id of ids) {
    const u = atomOf(id).u, slope = u && diff(u);
    if (!slope || hasX(slope) || pConst(slope.num) && pConst(slope.den)) continue;
    const c = div(ONE, slope), had = [...(constants.length ? constants : [ONE])];
    for (const k of had) constants.push(mul(k, c), mul(k, mul(c, c)));
  }
  let basis: El[] = constants.length ? constants : [ONE];
  for (const b of boxes) { basis = basis.flatMap((x) => b.map((y) => mul(x, y))); if (basis.length > 400) return null; }
  basis = basis.map((b) => div(b, under)).filter(hasX);
  for (const l of logs) for (const c of constants.length ? constants : [ONE]) basis.push(mul(c, l));
  const seen = new Set<string>();
  basis = basis.filter((b) => { const k = JSON.stringify([...b.num.keys(), '/', ...b.den.keys()]); if (seen.has(k)) return false; seen.add(k); return true; });
  const slopes = basis.map(diff);
  // One bottom for all of them.
  let common: Poly = f.den;
  for (const s of slopes) common = freeProduct(common, divideExactly(s.den, pGcdSafe(common, s.den))!);
  const lift = (e: El) => freeProduct(e.num, divideExactly(common, e.den)!);
  const cols = slopes.map(lift), goal = lift(f);
  const rows = [...new Set([...goal.keys(), ...cols.flatMap((c) => [...c.keys()])])];
  const x = solveLinear(rows.map((r) => cols.map((c) => c.get(r)?.c ?? q(0))), rows.map((r) => goal.get(r)?.c ?? q(0)));
  if (!x) return null;
  const F = x.reduce((s, c, i) => (c.n ? add(s, mul(num(c), basis[i])) : s), ZERO);
  return isZero(sub(diff(F), f)) ? F : null;
}
const pGcdSafe = (a: Poly, b: Poly): Poly => {
  const frac = [a, b].some((p) => [...p.values()].some((t) => t.m.some(([, e]) => e.d !== 1n || e.n < 0n)));
  if (!frac) return pGcd(a, b);
  return divideExactly(a, b) ? b : divideExactly(b, a) ? a : num(1).num;
};

function solveLinear(A: Q[][], b: Q[]): Q[] | null {
  const n = A[0]?.length ?? 0;
  const M = A.map((r, i) => [...r, b[i]]);
  const pivots: number[] = [];
  let row = 0;
  for (let c = 0; c < n && row < M.length; c++) {
    const p = M.findIndex((r, i) => i >= row && r[c].n !== 0n);
    if (p < 0) continue;
    [M[row], M[p]] = [M[p], M[row]];
    const inv = qInv(M[row][c]);
    M[row] = M[row].map((v) => (v.n ? qMul(v, inv) : v));
    for (let i = 0; i < M.length; i++) {
      const k = M[i][c];
      if (i === row || !k.n) continue;
      M[i] = M[i].map((v, j) => (M[row][j].n ? qAdd(v, qNeg(qMul(k, M[row][j]))) : v));
    }
    pivots.push(c);
    row++;
  }
  if (M.slice(row).some((r) => r[n].n !== 0n)) return null;
  const x = Array.from({ length: n }, () => q(0));
  pivots.forEach((c, i) => { x[c] = M[i][n]; });
  return x;
}
export { pConst };
