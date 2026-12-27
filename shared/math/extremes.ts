import type { Page } from './claims';
import { close, numberIn } from './lines';
import { denied, formulaOf } from './stated';
import { at } from './truth';

/** The value told at the end, against the one worked out here: ξ inside its interval, greatest or least, half of base times height. */
const show = (v: number) => String(+v.toFixed(3)).replace('.', '{,}');
const units = (q: string) => q.replace(/\s+(?:ευρώ|ευρω|€|cm²|m²|m|cm)(?=\s*(?:$|[,.;]|\s))/gu, ' ');

/** ξ = √3 και ξ = −√3 for the Mean Value Theorem on [0, 3]: ξ lies between the ends. */
export function between({ q, b0, lines, put }: Page): void {
  const PAIR = /[[(]\s*([^,;()[\]]+)\s*[,;]\s*([^,;()[\]]+)\s*[\])]/gu, all = [...q.matchAll(PAIR)], D = all.length === 1 ? all[0] : null;
  const [lo, hi] = D ? [numberIn(D[1].trim()), numberIn(D[2].trim())] : [NaN, NaN];
  if (!(hi > lo) || !/θ\.?\s*μ\.?\s*τ|μεσης\s+τιμης|rolle/u.test(b0)) return;
  const l = [...lines.slice(1)].reverse().find((z) => /ξ/.test(z.t));
  if (!l || lines.some((z) => z.i > l.i) || /απορρ|δεκτ[ηο](?!\p{L})|(?<!\p{L})(?:δεν|εκτος|μονο|αφου|επειδη|γιατι|ανηκει)(?!\p{L})|∈|∉|[<>≤≥]/u.test(l.b)) return;
  const vs = [...l.t.matchAll(/(?<!\p{L})ξ(?:_?\d|[₁-₄])?\s*=\s*(±?)\s*([^=<>≤≥,;]+?)(?=\s*(?:$|[.,;]|\s(?:και|ή|η)\s))/gu)].flatMap((m) => { const v = numberIn(m[2].trim()); return m[1] ? [v, -v] : [v]; });
  const off = vs.find((v) => v < lo - 1e-9 || v > hi + 1e-9);
  if (vs.length > 1 && vs.every(Number.isFinite) && off !== undefined) put(l.i, [`Το ξ πρέπει να είναι **μέσα** στο διάστημα $(${show(lo)},\\,${show(hi)})$. Το $${show(off)}$ δεν είναι και απορρίπτεται.`, `ξ must lie **inside** $(${show(lo)},\\,${show(hi)})$. $${show(off)}$ does not, so it is rejected.`]);
}

/** «Το μέγιστο κόστος είναι 200», where 200 is the least value there is. */
export function kinds({ q, lines, put }: Page): void {
  const own = units(q), F = [...new Set([...own.matchAll(/(?<!\p{L})([PΚKfEΕVCRg])\s*\(\s*[xt]\s*\)\s*=/gu)].map((m) => m[1]))].flatMap((n) => (['x', 't'] as const).map((v) => ({ v, n: formulaOf(own, n, v) }))).filter((z) => z.n);
  const r = /(-?[\d./]+)\s*(?:<=|<)\s*[xt]\s*(?:<=|<)\s*(-?[\d./]+)/.exec(q) ?? /(?:∈|στο)\s*[[(]\s*(-?[\d./]+)\s*[,;]\s*(-?[\d./]+)\s*[\])]/u.exec(q);
  if (F.length !== 1) return;
  const f = (x: number) => at(F[0].n!, { [F[0].v]: x }), [lo, hi] = r ? [numberIn(r[1]), numberIn(r[2])] : [-60, 60];
  if (!(hi > lo)) return;
  const ys = [...Array(4001).keys()].map((k) => f(lo + (hi - lo) * k / 4000));
  if (!ys.every(Number.isFinite)) return;
  const [low, top] = [Math.min(...ys), Math.max(...ys)], tol = 1e-3 * (top - low);
  for (const l of lines.slice(1)) {
    if (denied(l.b) || /τοπικ/.test(l.b) || /ελαχιστ/.test(l.b) === /μεγιστ/.test(l.b)) continue;
    const m = /(μεγιστ|ελαχιστ)\p{L}*(?:\s+\p{L}{3,}){0,3}\s*[=:]?\s*(-?\d+(?:[.,]\d+)?)(?![\d.,/*^]*\d)/u.exec(l.b), y = m ? numberIn(m[2]) : NaN;
    if (!m || !Number.isFinite(y) || /(?<!\p{L})(?:για|στο|θεση)(?!\p{L})/u.test(m[0])) continue;
    const up = m[1] === 'μεγιστ', other = up ? low : top, i = ys.findIndex((z) => Math.abs(z - other) <= tol);
    // Inside, where the graph turns: a value at an end may be the greatest near it.
    if (Math.abs(y - other) > tol || i < 6 || i > 3994) continue;
    put(l.i, up ? [`Το ${show(y)} είναι η **ελάχιστη** τιμή: δείτε το πρόσημο της παραγώγου πριν και μετά, ή δοκιμάστε μια άλλη τιμή.`, `${show(y)} is the **least** value: look at the sign of the derivative before and after, or try another value.`] : [`Το ${show(y)} είναι η **μέγιστη** τιμή: δείτε το πρόσημο της παραγώγου πριν και μετά, ή δοκιμάστε μια άλλη τιμή.`, `${show(y)} is the **greatest** value: look at the sign of the derivative before and after, or try another value.`]);
  }
}

/** Ε = ΒΓ·ΑΜ, with no ½: the three sides are given, and the area is half of what is told. */
export function half({ q, b0, lines, put }: Page): void {
  if (!/τριγων/.test(b0) || !/εμβαδ/.test(b0) || /παραλληλογραμμ|αβγδ|τετραγων/.test(b0)) return;
  const LOOK: Record<string, string> = { A: 'Α', B: 'Β' }, key = (s: string) => [...s].map((c) => LOOK[c] ?? c).sort().join(''), s = new Map<string, number>();
  for (const m of q.matchAll(/((?:[ΑΒΓAB]{2}\s*=\s*)+)(\d+(?:[.,]\d+)?)(?!\s*[\d*/√^])/gu)) for (const n of m[1].match(/[ΑΒΓAB]{2}/gu)!) s.set(key(n), numberIn(m[2]));
  if (s.size !== 3) return;
  const [a, b, c] = [...s.values()], p = (a + b + c) / 2, E = Math.sqrt(p * (p - a) * (p - b) * (p - c));
  if (!(E > 0)) return;
  for (const l of lines.slice(1)) {
    const m = /(?<![\p{L}\d])[ΕE](?:_?\p{L})?\s*=\s*(.+)$/u.exec(l.t) ?? /εμβαδ[όο]ν?\s+(?:είναι|ειναι|=)\s*(.+)$/u.exec(l.t);
    const v = m ? m[1].split('=').map((z) => numberIn(z.replace(/\s+\p{L}.*$/u, '').replace(/\.$/, '').trim())).filter(Number.isFinite) : [];
    if (v.length && close(v[v.length - 1], 2 * E, 1e-3)) { put(l.i, ['Λείπει το $\\frac12$: το εμβαδόν του τριγώνου είναι $\\frac12\\cdot$ βάση $\\cdot$ ύψος.', 'The $\\frac12$ is missing: the area of a triangle is $\\frac12\\cdot$ base $\\cdot$ height.']); return; }
  }
}
