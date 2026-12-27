import { variablesIn } from './equivalence';
import type { Page } from './claims';
import { valueOf } from './fixed';
import { close, numberIn, parse } from './lines';
import { denied, formulaOf } from './stated';
import { at } from './truth';

/**
 * Figures, chance and statistics whose answer the exercise fixes: a median, a tangent from a point, two parallel lines,
 * a sector, the die, the middle of a class, the tails of the normal curve. The right value is put in the student's own
 * equations; one that does not hold with it is wrong.
 */
const N = String.raw`(\d+(?:[.,]\d+)?(?:\s*√\s*\d+)?|√\s*\(?\d+\)?)(?![\d.,]*\d|\s*[*/^√])`;
/** A and Α, B and Β: the same point. */
const greek = (t: string) => t.replace(/[ABEHKMNOPTXZ]/g, (c) => 'ΑΒΕΗΚΜΝΟΡΤΧΖ'['ABEHKMNOPTXZ'.indexOf(c)]);
const length = (q: string, ab: string): number => numberIn(new RegExp(String.raw`(?<!\p{L})(?:${ab}|${[...ab].reverse().join('')})\s*=\s*${N}`, 'u').exec(q)?.[1] ?? '?');
/** The letters of a segment, either way round. */
const either = (ab: string) => `(?:${ab}|${[...ab].reverse().join('')})`;
/** The student's equations with the right value in the place of its name: true when one of them does not hold. */
function fails(chains: string[], name: string, v: number): boolean {
  const re = new RegExp(String.raw`(?<!\p{L})\(?${name}\)?(?!\p{L}|\s*\()`, 'gu');
  return chains.some((c) => {
    if (/[<>≤≥≠≈±]/.test(c)) return false;
    let used = false;
    const vs = c.split('=').map((s) => numberIn(s.replace(re, () => { used = true; return `(${v})`; }))).filter(Number.isFinite);
    return used && vs.length > 1 && vs.some((z) => !close(z, vs[0], /\d[.,]\d/.test(c) ? 0.01 : 1e-6));
  });
}

/** ΑΒ² + ΑΓ² = 2ΑΜ² + ΒΓ²/2. */
function median({ q, b0, lines, put }: Page): void {
  const t = greek(q), m = /διάμεσ\S*\s+(?:(?:του|της)\s+)?(?:(Α)Μ|(Β)[ΝΜΕΔ]|(Γ)[ΡΜΖΔ]|μ_?([αβγ]))(?!\p{L})/u.exec(t);
  if (!m || !/τριγων/.test(b0) || /ορθογωνι|ισοσκελ|ισοπλευρ|παραλληλογρ|τραπεζ/.test(b0)) return;
  const from = m[1] ?? m[2] ?? m[3] ?? { α: 'Α', β: 'Β', γ: 'Γ' }[m[4]]!, [p, r] = ['Α', 'Β', 'Γ'].filter((z) => z !== from);
  const side = (x: string, y: string, a: string) => { const v = length(t, x + y); return Number.isFinite(v) ? v : numberIn(new RegExp(String.raw`(?<![\p{L}_])${a}\s*=\s*${N}`, 'u').exec(q)?.[1] ?? '?'); };
  const small: Record<string, string> = { ΑΒ: 'γ', ΑΓ: 'β', ΒΓ: 'α' }, s = [[from, p], [from, r], [p, r]].map((z) => { const k = z.sort().join(''); return side(k[0], k[1], small[k]); }), v = Math.sqrt((s[0] ** 2 + s[1] ** 2) / 2 - s[2] ** 2 / 4);
  if (!(v > 0)) return;
  const name = m[4] ? `μ_?${m[4]}` : either(/διάμεσ\S*\s+(?:(?:του|της)\s+)?(\p{L}{2})/u.exec(t)![1]);
  for (const l of lines.slice(1)) if (!denied(l.b) && fails(l.c.flat().map(greek), name, v)) { put(l.i, ['Το πρώτο θεώρημα των διαμέσων είναι $ΑΒ^2+ΑΓ^2=2ΑΜ^2+\\frac{ΒΓ^2}{2}$. Ελέγξτε τους αριθμούς που βάλατε.', 'The first theorem of the medians is $ΑΒ^2+ΑΓ^2=2ΑΜ^2+\\frac{ΒΓ^2}{2}$. Check the numbers you put in.']); return; }
}

/** ΡΓ² = ΡΑ·ΡΒ, with the whole of ΡΒ. */
function power({ q, b0, lines, put }: Page): void {
  const t = greek(q), s = /τέμνουσα\s+(\p{Lu})(\p{Lu})(\p{Lu})(?!\p{L})/u.exec(t), u = /εφαπτ[όο]μεν\S*\s+(?:τμ[ήη]μα\s+)?(\p{Lu}{2})(?!\p{L})/u.exec(t);
  if (!s || !u || !u[1].includes(s[1]) || !/κυκλο/.test(b0)) return;
  const [, P, A, B] = s, a = length(t, P + A), ab = length(t, A + B), b = length(t, P + B), v = Math.sqrt(a * (Number.isFinite(b) ? b : a + ab));
  if (!(v > 0)) return;
  for (const l of lines.slice(1)) if (!denied(l.b) && fails(l.c.flat().map(greek), either(u[1]), v)) { put(l.i, [`Στη σχέση της εφαπτομένης μπαίνουν τα **ολόκληρα** τμήματα από το ${P}: $${u[1]}^2=${P}${A}\\cdot${P}${B}$.`, `The tangent rule takes the **whole** segments from ${P}: $${u[1]}^2=${P}${A}\\cdot${P}${B}$.`]); return; }
}

/** Two parallel lines: the same Α and Β in both before Γ₁ − Γ₂. */
function apart({ q, b0, lines, put }: Page): void {
  if (!/αποσταση/.test(b0) || !/παραλληλ/.test(b0)) return;
  const of = [...q.matchAll(/(-?\s*\d*\s*\*?\s*x\s*[-+]\s*\d*\s*\*?\s*y(?:\s*[-+]\s*\d+)?)\s*=\s*(-?\d+)(?![\d.,]*\d)/g)].map((m) => { const n = parse(m[1]); if (!n) return null; const f = (x: number, y: number) => at(n, { x, y }), c = f(0, 0); return [f(1, 0) - c, f(0, 1) - c, c - Number(m[2])]; });
  if (of.length !== 2 || of.some((z) => !z)) return;
  const [[a, b, c], [d, e, g]] = of as number[][], k = d / a;
  if (!Number.isFinite(k) || !close(b * k, e, 1e-9)) return;
  const v = Math.abs(c - g / k) / Math.hypot(a, b);
  for (const l of lines.slice(1)) {
    const w = valueOf(l.t, 'd(?:\\s*\\([^()]*\\))?');
    if (Number.isFinite(w) && !close(w, v, 0.01) && !denied(l.b)) { put(l.i, ['Πριν από τον τύπο $d=\\frac{|Γ_1-Γ_2|}{\\sqrt{Α^2+Β^2}}$ οι δύο εξισώσεις πρέπει να έχουν **ίδιους** συντελεστές στα x και y. Πολλαπλασιάστε ή διαιρέστε τη μία.', 'Before the formula $d=\\frac{|C_1-C_2|}{\\sqrt{A^2+B^2}}$ both equations need the **same** coefficients of x and y. Multiply or divide one of them.']); return; }
  }
}

/** πR²μ/360 is the sector, πRμ/180 is the arc. */
function sector({ b0, lines, put }: Page): void {
  if (!/τομεα|τοξου/.test(b0)) return;
  for (const l of lines.slice(1)) for (const c of l.c.flat()) {
    const s = c.replace(/\s/g, '').replace(/ρ/g, 'R'), area = /^\(?[EΕ]\)?[^=]{0,8}=(.+)$/u.exec(s), arc = /^(?:ℓ|l|s|S)[^=]{0,4}=(.+)$/.exec(s);
    if (area && /^π\*?R\*?[μφθ]\/180/.test(area[1])) put(l.i, ['Αυτό είναι το μήκος του τόξου. Το εμβαδόν του κυκλικού τομέα είναι $\\frac{πR^2μ}{360}$.', 'This is the length of the arc. The area of the sector is $\\frac{πR^2μ}{360}$.']);
    if (arc && /^π\*?R(?:²|\^2)\*?[μφθ]\/360/.test(arc[1])) put(l.i, ['Αυτό είναι το εμβαδόν του κυκλικού τομέα. Το μήκος του τόξου είναι $\\frac{πRμ}{180}$.', 'This is the area of the sector. The length of the arc is $\\frac{πRμ}{180}$.']);
  }
}

/** x² + y² = 8 has radius √8. */
function radius({ q, b0, lines, put }: Page): void {
  const m = /(?<![\p{L}\d)*]\s*)x(?:²|\^2)\s*\+\s*y(?:²|\^2)\s*=\s*(\d+(?:[.,]\d+)?)(?![\d.,]*\d|\s*[-+*/^\p{L}])/u.exec(q), c = Number(m?.[1].replace(',', '.'));
  if (!m || !(c > 0) || c === 1 || !/κυκλο/.test(b0) || (q.match(/x(?:²|\^2)/g) ?? []).length !== 1) return;
  for (const l of lines.slice(1)) {
    if (denied(l.b)) continue;
    const said = valueOf(l.t, '[ρR]'), touch = l.c.flat().some((z) => /^\s*d(?:\s*\([^()]*\))?\s*=\s*[ρR]\s*$/.test(z)), then = touch ? l.c.flat().map((z) => /\|[^|]*\p{L}[^|]*\|\s*\/\s*√[^=]*=\s*(\S+)\s*$/u.exec(z)?.[1]).map((z) => numberIn(z ?? '?')).find(Number.isFinite) : undefined;
    if (close(said, c, 1e-9) || then !== undefined && close(then, c, 1e-9)) { put(l.i, [`Η εξίσωση του κύκλου είναι $x^2+y^2=ρ^2$, οπότε $ρ^2=${m[1].replace('.', '{,}')}$ και η ακτίνα είναι η **ρίζα** του.`, `The circle is $x^2+y^2=ρ^2$, so $ρ^2=${m[1]}$ and the radius is its **root**.`]); return; }
  }
}

/** One die, two events with their numbers told: Ρ(Α∩Β) is counted, not multiplied. */
function die({ b0, lines, put }: Page): void {
  if (!/(?<!\p{L})(?:ενα\s+(?:\p{L}+\s+)?|το\s+)?ζαρι(?!\p{L})/u.test(b0) || /δυο\s|φορες|διαδοχικ|νομισμα|ζαρια/.test(b0)) return;
  const sets = new Map<string, Set<number>>();
  for (const l of lines) for (const m of greek(l.t).matchAll(/(?<![\p{L}∩∪])([ΑΒΓ])\s*=\s*\{\s*([1-6](?:\s*,\s*[1-6])*)\s*\}/gu)) { const s = new Set(m[2].split(',').map(Number)), was = sets.get(m[1]); if (was && [...was].join() !== [...s].join()) return; sets.set(m[1], s); }
  const [a, b] = [sets.get('Α'), sets.get('Β')];
  if (!a || !b) return;
  const all = [1, 2, 3, 4, 5, 6], p = (f: (x: number) => boolean) => all.filter(f).length / 6, is: [string, number][] = [['Α\\s*∩\\s*Β|Β\\s*∩\\s*Α', p((x) => a.has(x) && b.has(x))], ['Α\\s*∪\\s*Β|Β\\s*∪\\s*Α', p((x) => a.has(x) || b.has(x))], ['Α\\s*-\\s*Β', p((x) => a.has(x) && !b.has(x))], ['Β\\s*-\\s*Α', p((x) => b.has(x) && !a.has(x))], ['Α', p((x) => a.has(x))], ['Β', p((x) => b.has(x))]];
  for (const l of lines.slice(1)) for (const [e, v] of is) {
    const w = valueOf(greek(l.t).replace(/≈/g, '='), String.raw`Ρ\s*\(\s*(?:${e})\s*\)`);
    if (Number.isFinite(w) && !close(w, v, 0.01) && !denied(l.b)) { put(l.i, ['Μετρήστε τα στοιχεία: η πιθανότητα είναι το πλήθος των ευνοϊκών περιπτώσεων προς τις 6. Το $P(A\\cap B)$ δεν είναι γενικά το γινόμενο $P(A)P(B)$.', 'Count: the probability is the number of favourable results over 6. $P(A\\cap B)$ is not in general the product $P(A)P(B)$.']); return; }
  }
}

/** The middle of [10, 20) is 15. */
function centres({ q, lines, put }: Page): void {
  const of = [...q.matchAll(/\[\s*(\d+(?:\.\d+)?)\s*[,-]\s*(\d+(?:\.\d+)?)\s*[)\]]/g)].map((m) => (Number(m[1]) + Number(m[2])) / 2);
  if (of.length < 3 || of.some((v, i) => i > 0 && v <= of[i - 1])) return;
  for (const l of lines.slice(1)) {
    if (!/(?:κεντρ|μεσα)\p{L}*\s+(?:των\s+)?κλασ|κεντρικες\s+τιμες/u.test(l.b) || denied(l.b)) continue;
    const vs = [...l.t.replace(/^[^:=]*(?=[:=])/, '').matchAll(/(?<![\p{L}_\d.])x_?\d\s*=\s*(\d+(?:\.\d+)?)|(?<![\p{L}_\d.])(\d+(?:\.\d+)?)(?=\s*(?:,\s|και|$|\.$))/gu)].map((m) => Number(m[1] ?? m[2]));
    if (vs.length === of.length && vs.some((v, i) => !close(v, of[i], 1e-6))) { put(l.i, ['Το κέντρο μιας κλάσης είναι το **ημιάθροισμα** των άκρων της: για την $[α,β)$ είναι $\\frac{α+β}{2}$.', 'The middle of a class is **half the sum** of its ends: for $[a,b)$ it is $\\frac{a+b}{2}$.']); return; }
  }
}

/** 68 %, 95 %, 99,7 % about the mean; what is left is shared by the two tails. */
function normal({ q, b0, lines, put }: Page): void {
  if (!/κανονικη/.test(b0)) return;
  const x = numberIn(new RegExp(String.raw`(?:x̄|x̅|μ[έε]ση\s+τιμ[ήη](?:\s+x̄)?)\s*(?:=|[ίι]ση\s+με|ε[ίι]ναι)?\s*${N}`, 'u').exec(q)?.[1] ?? '?'), s = numberIn(new RegExp(String.raw`(?:(?<!\p{L})s|τυπικ[ήη]\s+απ[όο]κλιση(?:\s+s)?)\s*(?:=|[ίι]ση\s+με)?\s*${N}`, 'u').exec(q)?.[1] ?? '?');
  if (!Number.isFinite(x) || !(s > 0)) return;
  const below = (v: number) => { const k = (v - x) / s, i = Math.round(k); return Math.abs(k - i) > 1e-6 || Math.abs(i) > 3 ? NaN : [0.15, 2.5, 16, 50, 84, 97.5, 99.85][i + 3]; };
  for (const l of lines.slice(1)) {
    if (denied(l.b) || (l.t.match(/%/g) ?? []).length !== 1) continue;
    const p = Number(/(\d+(?:[.,]\d+)?)\s*%/.exec(l.t)![1].replace(',', '.')), m = /(κατω\s+απο|μικροτερ\p{L}*\s+(?:απο|του)|λιγοτερ\p{L}*\s+απο|το\s+πολυ|πανω\s+απο|μεγαλυτερ\p{L}*\s+(?:απο|του)|περισσοτερ\p{L}*\s+απο|τουλαχιστον)\s+(?:τα\s+|το\s+)?(\d+(?:[.,]\d+)?)(?![\d.,]*\d|\s*%)/u.exec(l.b);
    if (!m || /μεταξυ|εξω|και\s+πανω|και\s+κατω|εως/.test(l.b)) continue;
    const w = below(Number(m[2].replace(',', '.'))), v = /^(?:κατω|μικρ|λιγ|το)/.test(m[1]) ? w : 100 - w;
    if (Number.isFinite(v) && Math.abs(p - v) > 0.6) { put(l.i, ['Η κανονική καμπύλη είναι συμμετρική: ό,τι μένει έξω από το $(\\bar x-s,\\bar x+s)$, δηλαδή 32%, μοιράζεται **στα δύο** (16% και 16%). Το ίδιο και για το 5%.', 'The normal curve is symmetric: what is left outside $(\\bar x-s,\\bar x+s)$, 32%, is shared by **both** sides (16% and 16%). The same for the 5%.']); return; }
  }
}

/** A sector of the pie is 360°·f. */
function pie({ q, b0, lines, put }: Page): void {
  if (!/κυκλικ\p{L}*\s+(?:τομ|διαγραμμ)/u.test(b0)) return;
  const f = new Map<string, number>(), see = (t: string) => { for (const m of t.matchAll(/(?<!\p{L})f_?(\d)\s*(%?)\s*=\s*(\d+(?:[.,]\d+)?)\s*(%?)(?![\d.,]*\d|\s*[-+*/])/gu)) f.set(m[1], Number(m[3].replace(',', '.')) / (m[2] || m[4] ? 100 : 1)); };
  see(q);
  for (const l of lines.slice(1)) {
    for (const m of l.t.matchAll(/(?<!\p{L})[αa]_?(\d)\s*=\s*(?:[^=;]*=\s*)?\(?(\d+(?:[.,]\d+)?)(?:\*π\/180\)|°)/gu)) { const v = f.get(m[1]); if (v !== undefined && v < 1 && !close(Number(m[2].replace(',', '.')), 360 * v, 0.02) && !denied(l.b)) put(l.i, ['Η γωνία του κυκλικού τομέα είναι $α_i=360°\\cdot f_i$: το ποσοστό δεν είναι μοίρες.', 'The angle of the sector is $α_i=360°\\cdot f_i$: a percentage is not degrees.']); }
    see(l.t);
  }
}

/** det(ΑΒ, ΑΓ) from the three points of the exercise. */
function determinant({ q, b0, lines, put }: Page): void {
  if (!/εμβαδ/.test(b0) || !/τριγων/.test(b0)) return;
  const t = greek(q), pt = [...t.matchAll(/(?<!\p{L})([ΑΒΓ])\s*\(\s*(-?\d+)\s*,\s*(-?\d+)\s*\)/gu)].map((m) => [Number(m[2]), Number(m[3])]);
  if (pt.length !== 3 || new Set([...t.matchAll(/(?<!\p{L})([ΑΒΓ])\s*\(\s*-?\d/gu)].map((m) => m[1])).size !== 3) return;
  const [a, b, c] = pt, d = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  for (const l of lines.slice(1)) {
    const u = greek(l.t), v = valueOf(u, String.raw`(?:det\s*)?\(\s*(?:ΑΒ|ΑΓ|ΒΓ|ΒΑ|ΓΑ|ΓΒ)\s*,\s*(?:ΑΒ|ΑΓ|ΒΓ|ΒΑ|ΓΑ|ΓΒ)\s*\)`), w = valueOf(u, String.raw`(?:Ε|\(\s*ΑΒΓ\s*\))`);
    if (/det/.test(u) && Number.isFinite(v) && !close(Math.abs(v), d, 1e-6) || Number.isFinite(w) && !close(w, d / 2, 0.01) && !denied(l.b)) { put(l.i, ['Η ορίζουσα με αυτά τα σημεία δεν βγαίνει τόσο: $\\det(\\vec u,\\vec v)=u_1v_2-u_2v_1$. Προσέξτε τα πρόσημα.', 'The determinant with these points is not that: $\\det(\\vec u,\\vec v)=u_1v_2-u_2v_1$. Mind the signs.']); return; }
  }
}

/** The distance of Μ(x, f(x)) from a given point. */
function nearest({ q, b0, lines, fx, put }: Page): void {
  if (!/αποσταση|απεχ/.test(b0)) return;
  const f = fx ?? parse(/(?<!\p{L})y\s*=\s*([^=,;]+?)(?=\s*(?:,|;|\.|$|\s\p{L}{2,}))/u.exec(q)?.[1] ?? '?'), p = [...greek(q).matchAll(/(?<!\p{L})\p{Lu}\s*\(\s*(-?\d+)\s*,\s*(-?\d+)\s*\)/gu)];
  if (!f || [...variablesIn(f)].join() !== 'x' || p.length !== 1 || !lines.some((l) => /(?<!\p{L})[ΜM]\s*\(\s*x\s*,/u.test(l.t))) return;
  const [a, b] = [Number(p[0][1]), Number(p[0][2])], xs = [0.3, 0.8, 1.4, 2.2, 3.1, 4.7, 6.2].filter((x) => Number.isFinite(at(f, { x })));
  for (const l of lines.slice(1)) for (const c of l.c.flat()) {
    const m = /^\s*\(?\s*(?:\p{Lu}{2}|d(?:\s*\(\s*x\s*\)|\s*\([^()]*\))?)\s*\)?\s*(²|\^2)?\s*=\s*(.+)$/u.exec(c), g = m ? m[2].split('=').map((s) => parse(s)) : [];
    const off = g.find((n) => n && [...variablesIn(n)].join() === 'x' && xs.length > 3 && xs.filter((x) => { const v = (x - a) ** 2 + (at(f, { x }) - b) ** 2; return !close(at(n, { x }), m![1] ? v : Math.sqrt(v), 1e-6); }).length > 0.75 * xs.length);
    if (off && !denied(l.b)) { put(l.i, ['Η απόσταση του $Μ(x,f(x))$ από το σημείο είναι $\\sqrt{(x-x_1)^2+(f(x)-y_1)^2}$. Βάλτε ξανά τις συντεταγμένες.', 'The distance of $M(x,f(x))$ from the point is $\\sqrt{(x-x_1)^2+(f(x)-y_1)^2}$. Put the coordinates in again.']); return; }
  }
}

/** «Έστω f(x) = x³ − 3x + 1», then f(1) = 1. */
function chosen({ q, lines, fx, put }: Page): void {
  if (fx || formulaOf(q, 'f')) return;
  const said = lines.slice(1).flatMap((l) => l.c.flat().map((c) => /^(?:\p{L}{4,}\s+(?:τη\p{L}*\s+)?(?:συνάρτηση\s+)?)?([fgh])\s*\(\s*x\s*\)\s*=\s*([^=]+)$/u.exec(c.trim())).filter((m) => m).map((m) => ({ i: l.i, n: m![1], f: parse(m![2]) })));
  for (const n of ['f', 'g', 'h']) {
    const mine = said.filter((z) => z.n === n), f = mine[0]?.f;
    if (mine.length !== 1 || !f || [...variablesIn(f)].join() !== 'x') continue;
    for (const l of lines) if (l.i > mine[0].i && !denied(l.b)) for (const c of l.c.flat()) {
      const m = new RegExp(String.raw`^${n}\s*\(\s*(-?\d+(?:/\d+)?)\s*\)\s*=\s*([^<>≈≤≥]+)$`, 'u').exec(c.trim()), v = m ? at(f, { x: numberIn(m[1]) }) : NaN;
      if (m && Number.isFinite(v)) { const ws = m[2].split('=').map((s) => numberIn(s)).filter(Number.isFinite); if (ws.some((w) => !close(w, v, /\d[.,]\d/.test(c) ? 0.012 : 1e-6))) { put(l.i, [`Αυτή δεν είναι η τιμή της συνάρτησης στο $${m[1]}$. Βάλτε ξανά τον αριθμό στον τύπο.`, `This is not the value of the function at $${m[1]}$. Put the number in the formula again.`]); return; } }
    }
  }
}

/** α + β = 1 and α = 2, then β = 1. */
function together({ q, lines, put }: Page): void {
  if (/διάνυσμ|διανυσμ|γων[ίι]|τρ[ίι]γων|→/u.test(q)) return;
  for (const [a, b] of [['α', 'β'], ['κ', 'λ'], ['a', 'b']]) {
    if (!new RegExp(String.raw`(?<!\p{L})${a}(?!\p{L})[^]*(?<!\p{L})${b}(?!\p{L})`, 'u').test(q)) continue;
    const joint = lines.slice(1).flatMap((l) => l.c.filter((c) => c.length === 1).map((c) => c[0].trim()).filter((c) => /^[^=<>≠≈]+=[^=<>≠≈]+$/.test(c)).map((c) => ({ i: l.i, n: c.split('=').map((s) => parse(s)) }))).filter((z) => z.n.every(Boolean) && [...new Set(z.n.flatMap((n) => [...variablesIn(n!)]))].sort().join() === [a, b].sort().join());
    const of = (x: string) => lines.slice(1).map((l) => ({ i: l.i, v: valueOf(l.t, x), many: /\sή\s|(?<!\p{L})αν\s|§/u.test(l.t) })).filter((z) => Number.isFinite(z.v)), va = of(a), vb = of(b);
    if (!va.length || !vb.length || [...va, ...vb].some((z) => z.many) || [va, vb].some((s) => s.some((z) => !close(z.v, s[0].v, 1e-6)))) continue;
    const last = Math.max(va[0].i, vb[0].i), off = joint.find((z) => z.i < last && !close(at(z.n[0]!, { [a]: va[0].v, [b]: vb[0].v }), at(z.n[1]!, { [a]: va[0].v, [b]: vb[0].v }), 1e-6));
    if (off && !denied(lines.find((l) => l.i === off.i)?.b ?? '')) { put(last, [`Με αυτές τις τιμές δεν ισχύει η σχέση που βρήκατε πιο πάνω για τα ${a} και ${b}. Λύστε την ξανά.`, `These values do not fit the relation you found above for ${a} and ${b}. Solve it again.`]); return; }
  }
}

/** The values with their frequencies: Σx·ν over ν. */
function weighted({ q, b0, lines, put }: Page): void {
  const m = /τιμ[έε]ς\s*:?\s*((?:-?\d+(?:\.\d+)?\s*(?:,\s+|και\s+)){1,7}-?\d+(?:\.\d+)?)\s+με\s+(?:αντ[ίι]στοιχες\s+)?συχν[όο]τητες\s*:?\s*((?:\d+\s*(?:,\s*|και\s+)){1,7}\d+)(?![\d.]*\d|\s*%)/u.exec(q), of = (s: string) => s.split(/,\s*|\s*και\s+/).filter(Boolean).map(Number);
  if (!m || !/μεση\s+τιμη/.test(b0)) return;
  const x = of(m[1]), n = of(m[2]);
  if (x.length !== n.length || [...x, ...n].some((v) => !Number.isFinite(v))) return;
  const v = x.reduce((s, z, i) => s + z * n[i], 0) / n.reduce((s, z) => s + z, 0);
  for (const l of lines.slice(1)) { const w = valueOf(l.t.replace(/≈/g, '='), '(?:x̄|x̅|μ|μ[έε]ση\\s+τιμ[ήη])'); if (Number.isFinite(w) && !close(w, v, 0.01) && !denied(l.b)) { put(l.i, ['Κάθε τιμή μετρά όσες φορές εμφανίζεται: $\\bar x=\\frac{x_1ν_1+x_2ν_2+\\dots}{ν}$.', 'Each value counts as many times as it appears: $\\bar x=\\frac{x_1ν_1+x_2ν_2+\\dots}{ν}$.']); return; } }
}

/** Sides 4, 5 and 7: 7² > 4² + 5², so it is obtuse. */
function angles({ q, b0, lines, put }: Page): void {
  const m = /πλευρ[έε]ς\s*:?\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*(?:,|και)\s*(\d+(?:\.\d+)?)(?![\d.]*\d)/u.exec(q);
  if (!m || !/ειδος/.test(b0) || !/γωνι/.test(b0)) return;
  const [a, b, c] = m.slice(1).map(Number).sort((x, y) => x - y), d = c * c - a * a - b * b, is = Math.abs(d) < 1e-9 ? 'ορθογωνι' : d > 0 ? 'αμβλυγωνι' : 'οξυγωνι';
  for (const l of lines.slice(1)) { const said = l.b.match(/ορθογωνι|αμβλυγωνι|οξυγωνι/g); if (said?.length === 1 && said[0] !== is && !denied(l.b)) { put(l.i, ['Συγκρίνετε το τετράγωνο της μεγαλύτερης πλευράς με το άθροισμα των άλλων δύο: αν είναι **μεγαλύτερο**, το τρίγωνο είναι αμβλυγώνιο, αν είναι μικρότερο οξυγώνιο, αν είναι ίσο ορθογώνιο.', 'Compare the square of the longest side with the sum of the other two: **greater** means obtuse, smaller acute, equal right.']); return; } }
}

/** Ε = ½·Ρ·α of a regular polygon. */
function regular({ lines, put }: Page): void {
  for (const l of lines.slice(1)) for (const c of l.c.flat()) if (/^\s*[ΕE]_?(?:\d|ν)?\s*=\s*(?:[ΡP]_?(\d|ν)\s*\*?\s*[αa]_?\1|[αa]_?(\d|ν)\s*\*?\s*[ΡP]_?\2)\s*(?:=|$)/u.test(c)) put(l.i, ['Λείπει το $\\frac12$: το εμβαδόν κανονικού πολυγώνου είναι $Ε_ν=\\frac12Ρ_να_ν$.', 'The $\\frac12$ is missing: the area of a regular polygon is $\\frac12P_νa_ν$.']);
}

/** The outer angle at Α is 110°, so Α is 70° and Β + Γ = 110°. */
function outer({ q, b0, lines, put }: Page): void {
  const t = greek(q), e = /εξωτερικ[ήη]\s+γων[ίι]α\s+(?:της\s+(?:κορυφ[ήη]ς\s+)?|στο\s+|τ[οη]υ?\s+)?([ΑΒΓ])(?!\p{L})[^\d(]*\(?(\d+)\*π\/180/u.exec(t);
  if (!e || !/τριγων/.test(b0) || (t.match(/εξωτερικ/g) ?? []).length !== 1) return;
  const rest = [...t.replace(e[0], ' ').matchAll(/(?<!\p{L})(?:γων[ίι]α\s+)?([ΑΒΓ])(?!\p{L})\s*(?:ε[ίι]ναι|=)?\s*\(?(\d+)\*π\/180/gu)].map((m) => [m[1], Number(m[2])] as const), all: Record<string, number> = { [e[1]]: 180 - Number(e[2]) };
  if (rest.length !== 1 || rest[0][0] === e[1]) return;
  all[rest[0][0]] = rest[0][1];
  const last = ['Α', 'Β', 'Γ'].find((z) => !(z in all))!;
  all[last] = 180 - Object.values(all).reduce((s, v) => s + v, 0);
  for (const l of lines.slice(1)) for (const n of ['Α', 'Β', 'Γ']) {
    if (/εξ/.test(l.b)) continue;
    const w = valueOf(greek(l.t), `(?:γων[ίι]α\\s+)?${n}`) * 180 / Math.PI;
    if (Number.isFinite(w) && !close(w, all[n], 1e-6) && !denied(l.b)) { put(l.i, [`Η εξωτερική γωνία είναι η **παραπληρωματική** της ${e[1]}: η ${e[1]} είναι $180°-${e[2]}°$, και η εξωτερική ισούται με το άθροισμα των δύο απέναντι γωνιών.`, `The outer angle and the angle ${e[1]} make 180° **together**; the outer one is the sum of the two far angles.`]); return; }
  }
}

/** Α = √50 + √18 − √8: a line that gives it another value. */
function amount({ q, b0, lines, put }: Page): void {
  const all = [...q.matchAll(/(?<![\p{L}\d])([ΑΒΓA-CKΚ])\s*=\s*([^=;,]*√[^=;,]*?)\s*(?:[.;]?\s*$|(?=\s\p{L}{3,}))/gu)], v = numberIn(all[0]?.[2] ?? '?');
  if (all.length !== 1 || !Number.isFinite(v) || !/απλοποι|υπολογι|παραστασ|γραφ/.test(b0)) return;
  for (const l of lines.slice(1)) for (const c of l.c.flat()) { const s = c.split('='), vs = s.slice(1).map((z) => numberIn(z)).filter(Number.isFinite); if (s[0].trim() === all[0][1] && !/≈/.test(c) && vs.some((w) => !close(w, v, 1e-6)) && !denied(l.b)) { put(l.i, ['Αυτή δεν είναι η τιμή της παράστασης. Προσοχή: $\\sqrt α+\\sqrt β$ δεν είναι $\\sqrt{α+β}$. Βγάλτε πρώτα τα τετράγωνα έξω από τις ρίζες.', 'This is not the value of the expression. Mind that $\\sqrt a+\\sqrt b$ is not $\\sqrt{a+b}$. First take the squares out of the roots.']); return; } }
}

export const WORTH = [weighted, angles, regular, outer, amount, median, power, apart, sector, radius, die, centres, normal, pie, determinant, nearest, chosen, together];
