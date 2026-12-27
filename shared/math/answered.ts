import type { Page } from './claims';
import { variablesIn } from './equivalence';
import { clauses, close, numberIn, parse, type Say } from './lines';
import { asked, denied, formulaOf, setIn } from './stated';
import { between, half, kinds } from './extremes';
import { crossed, height, scaled, similar, sums } from './fixed';
import { WORTH } from './worth';
import { at, attempt } from './truth';

/**
 * The answer at the end, put back in the exercise. A red mark here needs the true answer to be computed and the
 * student's to be read whole; what cannot be read is left alone.
 */
const show = (v: number) => { const p = v / Math.PI * 12; return Math.abs(p - Math.round(p)) < 1e-7 && Math.abs(v) > 1e-9 ? `${+(v / Math.PI).toFixed(4)}π` : String(+v.toFixed(3)).replace('.', '{,}'); };
/** «x = −2 ή x = 3», «x = 9 και x = 3», «οι ρίζες είναι x = 1, x = 4»: all of them, or null. */
function values(t0: string): number[] | null {
  const t = t0.replace(/^[^:]*\p{L}{3,}[^:]*:\s*(?=x\s*=)/u, '').replace(/^.*\s(?:οπότε|οποτε|άρα|αρα|δηλαδή|δηλαδη)\s/iu, ' '), parts = t.replace(/^[^=]*?(?=(?<!\p{L})x(?:_?\d)?\s*=)/u, '').replace(/\s*\.\s*$/, '').split(/\s(?:ή|η|και|or|and)\s|[,;]\s*(?=x)/u), vs = parts.map((p) => { const m = /^\s*x(?:_?\d|[₁-₄])?\s*=\s*([^=<>≤≥≠±]+)$/u.exec(p); return m ? numberIn(m[1].trim()) : NaN; });
  return vs.length && vs.every(Number.isFinite) ? vs : null;
}
/** Only part of the answer is told: the greater root, one case, a value that goes. */
const PART = /μεγαλυτερ|μικροτερ|θετικ|αρνητικ|απορρ|δεκτ|περιπτωσ|(?<!\p{L})(?:αν|για|οταν|μια|αλλη|επισης|πρωτη|δευτερη|κορυφ|ακροτατ|αξονα)(?!\p{L})|ακερ|παρονομαστ|πρεπει|περιορισμ|ορι[σζ]|εξαιρ|επαληθ|δοκιμ/u;

function roots(p: Page): void {
  const a = asked(p), { lines, all, put } = p;
  if (!a || a.where.wavy) return;
  const l = [...lines.slice(1)].reverse().find((z) => (/[=∈<>≤≥]|αδυνατη|δεν\s+εχει/.test(z.b) && !/επαληθ|δοκιμ|ελεγχ/.test(z.b)));
  if (!l || PART.test(l.b) || lines.some((z) => z.i > l.i && /απορρ|δεκτ|μοναδικ|μονο(?!\p{L})|τελικα/u.test(z.b))) return;
  // «Άρα η ανίσωση είναι αδύνατη», with numbers that satisfy it.
  if (/(?<!\p{L})(?:αδυνατη|δεν\s+εχει\s+(?:καμια\s+)?(?:πραγματικ\p{L}*\s+)?(?:λυσ|ριζ)\p{L}*)/u.test(l.b) && !/[=<>≤≥]/.test(l.t)) {
    const x = [...a.where.edges, ...a.where.edges.flatMap((e) => [e - 0.5, e + 0.5]), 0.37, -2.9, 5.3].find((v) => a.where.at(v));
    if (x !== undefined && !/συστημα/.test(l.b)) put(l.i, [`Έχει λύση: για παράδειγμα το $x=${show(x)}$ την επαληθεύει.`, `It has a solution: $x=${show(x)}$, for example, satisfies it.`]);
    return;
  }
  if (!a.eq) return;
  const [L, R] = a.text.split('=').map(parse), gap = (x: number) => { const [u, v] = [L, R].map((n) => (n ? at(n, { x }) : NaN)); return Math.abs(u - v) / Math.max(1, Math.abs(u), Math.abs(v)); };
  // Very large powers are beyond the computer's numbers: a root out there is not trusted.
  const vs = values(l.t), is = a.where.edges.filter((e) => a.where.at(e) && Math.abs(e) < 60 && gap(e) < 1e-6);
  if (!vs || !is.length || a.where.at(is[0] + 0.0137)) return;
  const near = (v: number) => is.some((r) => Math.abs(r - v) < 0.006 * Math.max(1, Math.abs(r)));
  const bad = vs.find((v) => !near(v));
  if (bad !== undefined) {
    if (lines.some((z) => z.i > l.i && /(?<!\p{L})αρα(?!\p{L})|λυσ/u.test(z.b))) return;
    // «x² − 3x = 10» and «2^x = 2³» are equations still, not a value of x.
    if (gap(bad) > 0.02 && /(?<![\p{L}\d^)²³]|[·*+\-−/^]\s*)x(?:_?\d|[₁₂₃])?\s*=/u.test(l.t)) put(l.i, [`Το $x=${show(bad)}$ δεν επαληθεύει την αρχική εξίσωση. Αν έγινε αντικατάσταση με άλλο γράμμα, οι τιμές που βρέθηκαν είναι **εκείνου** του γράμματος.`, `$x=${show(bad)}$ does not satisfy the original equation. After a substitution, the values found belong to the **new** letter.`]);
    return;
  }
  const lost = is.find((r) => !vs.some((v) => Math.abs(r - v) < 0.006 * Math.max(1, Math.abs(r))));
  // Told somewhere else in the solution: summed up in two places.
  if (lost !== undefined && !lines.slice(1).some((z) => z.i !== l.i && [...z.t.matchAll(/(?<!\p{L})x(?:_?\d|[₁-₄])?\s*=\s*([^=<>≤≥,;\s]+)/gu)].some((m) => Math.abs(numberIn(m[1]) - lost) < 0.006 * Math.max(1, Math.abs(lost)))) && !/±/.test(all)) put(l.i, [`Λείπει λύση: και το $x=${show(lost)}$ επαληθεύει την αρχική εξίσωση.`, `A solution is missing: $x=${show(lost)}$ satisfies the original equation too.`]);
}

/** 2ημ2x = √3 στο [0, π]: every solution of the interval. */
function within(q: string): number[] | null {
  const D = /(?:διάστημα|διαστημα|στο|∈)\s*([[(])\s*([^,;()[\]]+)\s*[,;]\s*([^,;()[\]]+)\s*([\])])/u.exec(q), eq = clauses(q.replace(D?.[0] ?? '\u0000', ' ')).flat().map((c) => c.replace(/\s+(?:στο|για|με|όταν|οταν|x\s*∈).*$/u, '').replace(/^.*?(?:εξ[ίι]σωση|της)\s*:?\s+/iu, '')).filter((c) => /ημ|συν|εφ|sin|cos|tan/.test(c) && c.split('=').length === 2 && !/[<>≤≥±]/.test(c));
  if (!D || eq.length !== 1) return null;
  const [lo, hi] = [numberIn(D[2].trim()), numberIn(D[3].trim())], [L, R] = eq[0].split('=').map((s) => parse(s.trim()));
  if (!(hi > lo) || hi - lo > 13 || !L || !R || [...variablesIn(R, variablesIn(L))].join() !== 'x') return null;
  const g = (x: number) => at(L, { x }) - at(R, { x }), is: number[] = [], n = 3000, h = (hi - lo) / n;
  for (let k = 0; k <= n; k++) {
    let [a, b] = [lo + (k - 0.5) * h, lo + (k + 0.5) * h], [u, v] = [g(a), g(b)];
    if (!Number.isFinite(u) || !Number.isFinite(v) || Math.abs(u) + Math.abs(v) > 20) continue;
    if (u * v < 0) { for (let j = 0; j < 50; j++) { const m = (a + b) / 2, w = g(m); if (u * w <= 0) { b = m; v = w; } else { a = m; u = w; } } is.push((a + b) / 2); } else if (Math.abs(g((a + b) / 2)) < 1e-9 && Math.abs(u) < 1e-3) is.push((a + b) / 2);
  }
  return is.filter((x) => (D[1] === '[' ? x >= lo - 1e-6 : x > lo + 1e-6) && (D[4] === ']' ? x <= hi + 1e-6 : x < hi - 1e-6));
}
/** «Για κ = 0: x = π/6 (30°) και x = 5π/6 (150°)»: the line gives exactly the solutions the exercise asks for. */
export const complete = (q: string, t: string): boolean => Boolean(attempt(() => { const is = within(q), vs = values(t.replace(/\([^()]*°\s*\)/g, ' ')); return Boolean(is && vs && is.length === vs.length && is.every((r) => vs.some((v) => Math.abs(v - r) < 5e-3))); }));
function inside({ q, lines, put }: Page): void {
  const ins = within(q), l = [...lines.slice(1)].reverse().find((z) => /=/.test(z.t));
  const vs = l && !PART.test(l.b) ? values(l.t) : null;
  if (!ins || !l || !vs || ins.length < 2) return;
  const miss = ins.find((r) => !vs.some((v) => Math.abs(v - r) < 5e-3));
  if (miss !== undefined && vs.every((v) => ins.some((r) => Math.abs(v - r) < 5e-3)) && !lines.slice(1).some((z) => z.i !== l.i && [...z.t.matchAll(/=\s*([^=<>≤≥,;\s]+)/g)].some((m) => Math.abs(numberIn(m[1]) - miss) < 5e-3))) put(l.i, [`Λείπει λύση: και το $x=${show(miss)}$ είναι στο διάστημα και επαληθεύει. Θυμηθείτε: $\\sin x=\\sin θ$ δίνει $x=2κπ+θ$ **ή** $x=2κπ+π-θ$, $\\cos x=\\cos θ$ δίνει $x=2κπ\\pm θ$.`, `A solution is missing: $x=${show(miss)}$ is in the interval too, and it satisfies the equation. Remember: $\\sin x=\\sin θ$ gives $x=2kπ+θ$ **or** $x=2kπ+π-θ$, $\\cos x=\\cos θ$ gives $x=2kπ\\pm θ$.`]);
}

/** «Αν λ = −3 γίνεται 0x = 0»: (λ² − 9)x = λ − 3 at that value. */
function letters({ q, lines, put }: Page): void {
  const eq = clauses(q).flat().filter((c) => c.split('=').length === 2 && !/[<>≤≥≠]/.test(c)), [L, R] = eq.length === 1 ? eq[0].split('=').map((s) => parse(s.trim())) : [null, null];
  const v = L && R ? [...variablesIn(R, variablesIn(L))] : [], k = v.find((z) => z !== 'x');
  if (!L || !R || v.length !== 2 || !v.includes('x') || !k) return;
  for (const l of lines.slice(1)) {
    const m = [...l.t.matchAll(new RegExp(String.raw`(?<!\p{L})${k}\s*=\s*(-?\d+(?:[./]\d+)?)(?![\d./]*\s*(?:ή|και|,)\s*${k})`, 'gu'))], all = /ταυτοτητα|απειρες|αοριστη|καθε\s+(?:πραγματικ|x)/.test(l.b), none = /αδυνατη/.test(l.b);
    if (m.length !== 1 || all === none || /≠|(?<!\p{L})(?:δεν|οχι)(?!\p{L})/u.test(l.b)) continue;
    const w = numberIn(m[0][1]), f = (x: number) => at(L, { x, [k]: w }) - at(R, { x, [k]: w }), [a, b, c] = [f(0), f(1), f(3.7)];
    if (![a, b, c].every(Number.isFinite) || !close(c, a + 3.7 * (b - a), 1e-9) || Math.abs(b - a) > 1e-9) continue;
    if (all === Math.abs(a) > 1e-9) put(l.i, all ? [`Για $${k}=${w}$ το ένα μέλος γίνεται 0 και το άλλο **όχι**: βάλτε την τιμή και στα δύο μέλη. Η εξίσωση είναι αδύνατη.`, `For $${k}=${w}$ one side becomes 0 and the other does **not**: put the value in both sides. The equation has no solution.`] : [`Για $${k}=${w}$ και τα δύο μέλη γίνονται 0: η εξίσωση ισχύει για **κάθε** x.`, `For $${k}=${w}$ both sides become 0: the equation holds for **every** x.`]);
  }
}

/** Amounts and words: «2 mm/s» written as 2 cm/s, «χωρίς επανάθεση» with the same number twice, 6 λιγότερα από τα διπλάσια. */
const UNIT = String.raw`(?:mm|cm|dm|km|m|χλμ|sec|s|min|h)`;
function quantities({ q, b0, lines, put }: Page): void {
  const flat = (t: string) => t.replace(/\s+/g, ' '), own = [...flat(q).matchAll(new RegExp(String.raw`(?<![\d.,/*^\p{L}])(\d+(?:[.,]\d+)?) ?(${UNIT}(?:/${UNIT})?)(?![\p{L}\d²³^/])`, 'gu'))].map((m) => ({ n: numberIn(m[1]), u: m[2] }));
  const kind = (u: string) => u.split('/').map((z) => (/^(?:mm|cm|dm|km|m|χλμ)$/.test(z) ? 'l' : 't')).join('/'), same = (a: string, b: string) => a.replace('sec', 's').replace('χλμ', 'km') === b.replace('sec', 's').replace('χλμ', 'km');
  const row = /χωρις\s+(?:επαναθεση|επανατοποθετηση|να\s+(?:την?|τις)\s+(?:ξανα)?(?:βαλ|βαζ|επιστρ)\p{L}*)/u.test(b0), counts = [...b0.matchAll(/(?<![\d.,])(\d+)\s+\p{L}{3,}/gu)].map((m) => Number(m[1]));
  const less = /(\d+(?:[.,]\d+)?)\s+(?:\p{L}+\s+){0,2}?(λιγοτερ|περισσοτερ|μικροτερ|μεγαλυτερ)\p{L}*\s+(?:\p{L}+\s+)?απο\s+(?:το|τα|τη|την)\s+(διπλασι|τριπλασι|τετραπλασι)/u.exec(b0);
  for (const l of lines.slice(1)) {
    if (/(?<!\p{L})(?:δεν|οχι|λαθος|ατοπο)(?!\p{L})/u.test(l.b)) continue;
    const here = [...flat(l.t).matchAll(new RegExp(String.raw`(?:=|≈|ειναι|είναι) ?(\d+(?:[.,]\d+)?) ?(${UNIT}(?:/${UNIT})?)(?![\p{L}\d²³^/])`, 'gu'))];
    for (const h of here) {
      const n = numberIn(h[1]), u = h[2], g = own.filter((z) => close(z.n, n, 1e-9) && kind(z.u) === kind(u));
      if (n && g.length && !g.some((z) => same(z.u, u)) && !own.some((z) => z !== g[0] && same(z.u, u) && close(z.n, n, 1e-9)) && !/=/.test(flat(l.t).slice(0, h.index).split(/[,;]\s|\s(?:και|αρα|άρα)\s/u).pop() ?? '') && !/^\s*[=≈*·/]/.test(flat(l.t).slice(h.index + h[0].length))) put(l.i, [`Η άσκηση δίνει $${h[1]}\\text{ ${g[0].u}}$ και όχι $\\text{${u}}$: θέλει μετατροπή, δεν αλλάζει μόνο η μονάδα.`, `The exercise gives $${h[1]}\\text{ ${g[0].u}}$, not $\\text{${u}}$: it must be converted, not only renamed.`]);
    }
    // «1η: 6/10» and «2η: 6/10».
    if (row) { const one = (z: string) => /^\s*(?:(?:στη[νς]?|την|η)\s+)?([12])\s*η(?!\p{L})[^\d]*(\d+)\s*\/\s*(\d+)\s*[.;]?\s*$/iu.exec(z), now = one(l.t), was = now?.[1] === '2' ? lines.slice(1, l.i).map((z) => one(z.t)).find((z) => z?.[1] === '1') : null; if (now && was && now[3] === was[3] && now[3] !== '1') put(l.i, ['**Χωρίς** επανάθεση, μετά την πρώτη επιλογή μένει ένα λιγότερο και στο σύνολο.', '**Without** replacement there is one fewer in the whole after the first draw.']); }
    if (row && counts.length > 1) {
      const m = /(?<![\d.,/*^])(\d+)\s*[*·]\s*(\d+)(?!\s*[\d.,/*^!])/u.exec(l.t) ?? /(?<![\d.,])(\d+)\/\d+\s*[*·]\s*(\d+)\/\d+/u.exec(l.t);
      if (m && m[1] === m[2] && counts.filter((c) => c === Number(m[1])).length === 1 && Number(m[1]) > 1) put(l.i, [`**Χωρίς** επανάθεση, μετά την πρώτη επιλογή μένει ένα λιγότερο: $${m[1]}\\cdot ${Number(m[1]) - 1}$ και όχι $${m[1]}\\cdot ${m[1]}$.`, `**Without** replacement, one fewer is left after the first draw: $${m[1]}\\cdot ${Number(m[1]) - 1}$, not $${m[1]}\\cdot ${m[1]}$.`]);
    }
    if (less) {
      const k = { διπλασι: '2', τριπλασι: '3', τετραπλασι: '4' }[less[3]]!, minus = /^[λμ]ι/.test(less[2]), d = less[1].replace(',', '[.,]'), form = (sign: string) => new RegExp(String.raw`(?<![\d.,)*])${k}\s*\*?\s*\p{L}\s*[${sign}]\s*${d}(?![\d.,]*\d)`, 'u');
      if (form(minus ? '+' : '-').test(l.t) && !lines.slice(1).some((z) => form(minus ? '-' : '+').test(z.t))) put(l.i, minus ? [`«${less[1]} λιγότερα από τα …πλάσια» θέλει **αφαίρεση**: $${k}x-${less[1]}$.`, `“${less[1]} fewer than ${k} times” needs a **subtraction**: $${k}x-${less[1]}$.`] : [`«${less[1]} περισσότερα από τα …πλάσια» θέλει **πρόσθεση**: $${k}x+${less[1]}$.`, `“${less[1]} more than ${k} times” needs an **addition**: $${k}x+${less[1]}$.`]);
    }
  }
}

/** Frequencies left out of a mean; the greatest value told by its place. */
function told({ q, b0, lines, put }: Page): void {
  const lists = [...q.matchAll(/(?<![\d.,/])((?:\d+(?:\.\d+)?\s*[,;]\s*){2,}\d+(?:\.\d+)?)/g)].map((m) => m[1].split(/[,;]\s*/).map(Number)), [xs, ns] = lists;
  if (lists.length === 2 && xs.length === ns.length && /συχνοτητ/.test(b0) && !/σχετικ/.test(b0) && /μεση\s+τιμη/.test(b0) && b0.indexOf('συχνοτητ') > b0.search(/\d/)) {
    const flat = xs.reduce((s, v) => s + v, 0) / xs.length, mean = xs.reduce((s, v, i) => s + v * ns[i], 0) / ns.reduce((s, v) => s + v, 0);
    if (!close(flat, mean, 0.01)) for (const l of lines.slice(1)) { const m = /μεση\s+τιμη\s*(?:ειναι|:|x̄|=|\s)*([^\p{L}]+)/u.exec(l.b), v = m ? m[1].split('=').map((z) => numberIn(z.trim())).filter(Number.isFinite) : []; if (v.length && v.every((z) => close(z, flat, 5e-3)) && !denied(l.b)) { put(l.i, ['Κάθε τιμή μετράει όσες φορές λέει η **συχνότητά** της: $\\bar x=\\frac{\\sum x_iν_i}{ν}$.', 'Each value counts as many times as its **frequency** says: $\\bar x=\\frac{\\sum x_iν_i}{ν}$.']); break; } }
  }
  const F = ['P', 'Κ', 'K', 'f', 'E', 'Ε', 'V', 'C', 'R'].flatMap((n) => (['x', 't'] as const).map((v) => ({ v, n: formulaOf(q.replace(/\s+(?:ευρώ|ευρω|€|χιλιάδες|χιλιαδες|m|cm|m²|cm²)(?=\s*(?:$|[,.;]|\s))/gu, ' '), n, v) }))).find((z) => z.n), best = /ποι[αο]\s+(?:ειναι|ηταν)\s+(?:το|η)\s+(μεγιστ|ελαχιστ)\p{L}*\s+(\p{L}{4,})/u.exec(b0);
  if (F?.n && best) for (const l of lines.slice(1)) {
    const m = new RegExp(String.raw`(?:το|η)\s+${best[1]}\p{L}*\s+${best[2]}\s+(?:ειναι|ισουται\s+με|=)\s*(-?\d+(?:[.,]\d+)?)(?![\d.,/*^]*\d)`, 'u').exec(l.b), x = m ? numberIn(m[1]) : NaN;
    if (!Number.isFinite(x)) continue;
    const f = (v: number) => at(F.n!, { [F.v]: v }), flat = Math.abs(f(x + 1e-4) - f(x - 1e-4)) / 2e-4;
    if (flat < 1e-6 * Math.max(1, Math.abs(f(x))) && !close(f(x), x, 1e-6)) put(l.i, [`Το ${show(x)} είναι η **θέση** όπου παίρνει την τιμή αυτή. Η ίδια η τιμή είναι $${show(f(x))}$.`, `${show(x)} is **where** it happens. The value itself is $${show(f(x))}$.`]);
  }
}

/** (3x²y)³ = 9x⁶y³: the same letters and powers, another number in front. */
function powers({ lines, put }: Page): void {
  for (const l of lines.slice(1)) for (const c of l.c.flat().map((z) => z.split('='))) for (let i = 1; i < c.length; i++) {
    const [s, t] = [c[i - 1].trim(), c[i].trim()];
    if (!/^\(\s*-?\d+[^()+]*\)\s*(?:[²³]|\^\s*\(?\d+\)?)$/u.test(s) || !/^-?\d*[^()+=\-/\d][^()+=\-/]*$/u.test(t)) continue;
    const [a, b] = [parse(s), parse(t)], vs = a && b ? [...variablesIn(a)].sort() : [];
    if (!a || !b || vs.length < 2 || vs.join() !== [...variablesIn(b)].sort().join()) continue;
    const r = [1.3, 2.1, 0.7].map((z) => { const pt = Object.fromEntries(vs.map((v, k) => [v, z + 0.31 * k])); return at(a, pt) / at(b, pt); });
    if (r.every((z) => close(z, r[0], 1e-9)) && !close(r[0], 1, 1e-9)) put(l.i, ['Στη δύναμη γινομένου υψώνεται **και ο αριθμός**: $(αβ)^ν=α^νβ^ν$. Όχι $α\\cdotν$.', 'In a power of a product **the number too** is raised: $(ab)^n=a^nb^n$. Not $a\\cdot n$.'] as Say);
  }
}

/** The domain of one formula, told with «D = …»; the domain of f⁻¹ told beside its formula. */
function domain({ q, b0, lines, put }: Page): void {
  const own = ['f', 'g', 'h'].map((n) => formulaOf(q, n)).filter((n) => n), f = own.length === 1 ? own[0]! : null;
  if (!f || !/πεδιο\s+ορισμου/.test(b0) || /(?<!\p{L})x\s*[<>≤≥∈]|∘|για\s+ποι/u.test(q)) return;
  for (const l of lines.slice(1)) {
    const m = /^(?:\p{L}{3,},?\s+){0,3}(?:το\s+)?(?:D|Α|A)(?:_?\s*\(?[fgh]\)?)?\s*=\s*(.+)$/u.exec(l.t.trim()), s = m && !denied(l.b) ? setIn(m[1]) : null;
    if (!s) continue;
    const xs = [...Array(601).keys()].map((k) => -25 + k / 12).sort((a, b) => Number(!Number.isInteger(a)) - Number(!Number.isInteger(b)) || Math.abs(a) - Math.abs(b)).filter((x) => !s.edges.some((e) => Math.abs(e - x) < 0.02)), x = xs.find((v) => s.at(v) !== Number.isFinite(at(f, { x: v }))), more = xs.filter((v) => s.at(v) !== Number.isFinite(at(f, { x: v }))).length;
    if (x !== undefined && (more > 1 || s.at(x))) put(l.i, [`Το πεδίο ορισμού δεν είναι αυτό: δοκιμάστε το $${show(x)}$. Οι περιορισμοί πρέπει να ισχύουν **όλοι μαζί**: παίρνουμε τα κοινά τους σημεία.`, `This is not the domain: try $${show(x)}$. The restrictions must **all** hold together: take what they have in common.`]);
  }
}

export function answered(p: Page): void {
  for (const f of [roots, inside, letters, quantities, told, powers, domain, between, kinds, half, sums, similar, crossed, scaled, height, ...WORTH]) attempt(() => f(p));
  
}
