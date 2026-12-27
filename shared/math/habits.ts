import { wordy, type Page } from './claims';
import { variablesIn } from './equivalence';
import { bare, close, numberIn, parse, type Say } from './lines';
import { at, limitOf } from './truth';

/**
 * Habits that give a wrong answer with every sum right: 24 terms where there are 25, f going down on two pieces taken
 * as one, f''(x₀) = 0 taken as a bend, the ends of an integral left as they were when the letter changed, the line
 * with no slope forgotten.
 */
const NUM = String.raw`-?\d+(?:[./]\d+)?`;
const first = <T,>(xs: Array<T | null | undefined>): T | null => (xs.find((x) => x !== null && x !== undefined) ?? null) as T | null;
const slope = (f: (x: number) => number, x: number, h = 1e-4) => (f(x + h) - f(x - h)) / (2 * h);

/** ν = (α_ν − α₁)/ω, without the 1. */
function count({ lines, put }: Page): void {
  const upTo = (i: number, re: RegExp) => { const m = first(lines.slice(0, i + 1).map((l) => re.exec(l.b)).reverse()); return m ? numberIn(m[1]) : NaN; };
  for (const l of lines.slice(1)) {
    const m = /πληθος|(?<!\p{L})οροι(?!\p{L})|οροι\s+ειναι/u.test(l.b) ? new RegExp(String.raw`(?<!\p{L})ν\s*=\s*([^,;:⇔]*?=\s*)?(\d+)(?![\d/(*^]|\.\d|\s*[*/+^-])`, 'u').exec(l.b) : null;
    if (!m) continue;
    const [a, w, z] = [upTo(l.i, new RegExp(String.raw`(?<!\p{L})[aα](?:_?1|₁)\s*=\s*(${NUM})(?![\d/*(]|\.\d)`, 'u')), upTo(l.i, new RegExp(String.raw`(?<!\p{L})ω\s*=\s*(${NUM})(?![\d/*(]|\.\d)`, 'u')), upTo(l.i, new RegExp(String.raw`(?<!\p{L})[aα]_?\{?ν\}?\s*=\s*(${NUM})(?![\d/*(]|\.\d|\s*[*+-])`, 'u'))];
    if ([a, w, z].every(Number.isFinite) && w !== 0 && close(Number(m[2]), (z - a) / w, 1e-9)) put(l.i, ['Λείπει ένας όρος: από το $α_ν=α_1+(ν-1)ω$ είναι $ν=\\frac{α_ν-α_1}{ω}+1$. Μετράμε και τον πρώτο και τον τελευταίο.', 'One term is missing: from $a_n=a_1+(n-1)d$ we get $n=\\frac{a_n-a_1}{d}+1$. Both the first and the last are counted.']);
  }
}

/** «Η f είναι γνησίως φθίνουσα στο (−∞, 1) ∪ (1, +∞)», when f(0) < f(2). */
function union({ lines, fx, put }: Page): void {
  if (!fx || [...variablesIn(fx)].join() !== 'x') return;
  const f = (x: number) => at(fx, { x });
  for (const l of lines.slice(1)) {
    const way = /γνησιως\s+φθινουσα/.test(l.b) ? -1 : /γνησιως\s+αυξουσα/.test(l.b) ? 1 : 0;
    if (!way || /γνησιως.*γνησιως|καθενα|καθε\s+(?:ενα|διαστημα)|χωριστα|οχι\s|δεν\s/.test(l.b)) continue;
    const m = /γνησ[ίι]ως\s+(?:φθ[ίι]νουσα|α[ύυ]ξουσα)\s+στο\s+(?:[^\s()]+\s*=\s*)?([(\[][^()[\]]*[)\]])\s*∪\s*([(\[][^()[\]]*[)\]])/iu.exec(l.t);
    if (!m) continue;
    const [p, q] = [m[1], m[2]].map((s) => { const e = s.slice(1, -1).split(/[,;]/).map((z) => (/∞/.test(z) ? (/-|−/.test(z) ? -Infinity : Infinity) : numberIn(z.trim()))); return e.length === 2 && !e.some(Number.isNaN) ? (e as [number, number]) : null; });
    if (!p || !q) continue;
    const some = ([a, b]: [number, number]) => [0.02, 0.2, 0.5, 0.8, 0.98].map((k) => (Number.isFinite(a) && Number.isFinite(b) ? a + k * (b - a) : Number.isFinite(b) ? b - k / (1 - k) : a + k / (1 - k)));
    const bad = some(p).flatMap((x) => some(q).map((y) => [x, y])).find(([x, y]) => way * (f(y) - f(x)) < -1e-6);
    if (bad) put(l.i, ['Σε κάθε διάστημα χωριστά ναι, στην **ένωσή** τους όχι: αν πάρετε έναν αριθμό από το ένα και έναν από το άλλο, η ανισότητα μπορεί να βγει ανάποδα. Γράψτε «στο … και στο …».', 'On each interval by itself, yes; on their **union**, no: with one number from each, the inequality can come out the other way round. Write “on … and on …”.']);
  }
}

/** f''(x₀) = 0, and nothing changes there. */
function bend({ lines, fx, put }: Page): void {
  if (!fx || [...variablesIn(fx)].join() !== 'x') return;
  const f = (x: number) => at(fx, { x }), second = (x: number) => slope((z) => slope(f, z, 1e-3), x, 1e-3);
  for (const l of lines.slice(1)) {
    if (!/σημει\p{L}*\s+καμπης|inflection/u.test(l.b) || /(?<!\p{L})(?:δεν|οχι|πιθαν\p{L}*|υποψηφι\p{L}*|αν|not|ισως|ελεγχ\p{L}*)(?!\p{L})/u.test(l.b)) continue;
    const m = new RegExp(String.raw`(?<!\p{L})[a-zα-ω]?\s*\(\s*(${NUM})\s*,\s*(?:f\s*\(|-?[\d./√]+\s*\))`, 'iu').exec(l.t) ?? new RegExp(String.raw`(?:στο|για|at)\s+(?:x(?:_0|0)?\s*=\s*)(${NUM})(?![\d./*(^])`, 'iu').exec(l.t) ?? new RegExp(String.raw`(?:το|τα)\s+x(?:_0|0)?\s*=\s*(${NUM})\s+(?:ε[ίι]ναι|δ[ίι]νει)`, 'iu').exec(l.t), x = m ? numberIn(m[1]) : NaN;
    if (!Number.isFinite(x)) continue;
    const vs = [0.05, 0.12, 0.3].flatMap((h) => [second(x - h), second(x + h)]);
    if (vs.every(Number.isFinite) && vs.every((v) => v * vs[0] > 0 && Math.abs(v) > 1e-4)) put(l.i, ['Δεν φτάνει το $f\'\'(x_0)=0$: η $f\'\'$ πρέπει και να **αλλάζει πρόσημο** εκατέρωθεν του $x_0$. Εδώ κρατά το ίδιο πρόσημο, άρα δεν είναι σημείο καμπής.', '$f\'\'(x_0)=0$ is not enough: $f\'\'$ must also **change sign** at $x_0$. Here it keeps the same sign, so this is no inflection point.']);
  }
}

/** «Κάθε ευθεία που περνά από το A(2, 5) έχει εξίσωση y − 5 = λ(x − 2)»: all but one. */
function upright({ q, b0, all, lines, put }: Page): void {
  if (!/(?:ολες|καθε|τις|τισ|ποιες)\s+(?:οι\s+|τις\s+|τισ\s+)?(?:ευθει|εφαπτομεν)/.test(b0) || /κατακορυφ|vertical|δεν\s+ειναι\s+(?:παραλληλ|καθετ)|οριζεται\s+συντελεστης/.test(lines.map((l) => l.b).join('\n'))) return;
  const P = new RegExp(String.raw`(?<!\p{L})\p{Lu}\s*\(\s*(${NUM})\s*[,;]\s*(${NUM})\s*\)`, 'u').exec(q);
  if (!P || new RegExp(String.raw`(?<!\p{L})x\s*=\s*${P[1]}(?![\d./])`, 'u').test(all)) return;
  // Only where the forgotten one is an answer: the distance that is asked.
  const d = /αποσταση\p{L}*(?:\s+\p{L}+)*?\s*(?:ιση\s+με\s+|=\s*)?(\d+(?:[./]\d+)?)|απεχουν\D*?(\d+(?:[./]\d+)?)/u.exec(b0.replace(/[(][^()]*[)]/g, ' ')), from = /αρχη\p{L}*\s+των\s+αξονων/u.test(b0);
  if (!d || !from || !close(Math.abs(numberIn(P[1])), numberIn(d[1] ?? d[2]), 1e-9)) return;
  const l = lines.slice(1).find((z) => /(?<!\p{L})λ\s*\*?\s*\(?\s*x|λx/u.test(z.t));
  if (l) put(l.i, [`Λείπει μία ευθεία: η μορφή $y-y_1=λ(x-x_1)$ δεν δίνει την **κατακόρυφη** $x=${P[1]}$, που δεν έχει συντελεστή διεύθυνσης. Εξετάστε την χωριστά: εδώ είναι κι αυτή λύση.`, `One line is missing: $y-y_1=m(x-x_1)$ does not give the **vertical** one $x=${P[1]}$, which has no slope. Check it by itself: here it is a solution too.`]);
}

/** «ημ4x/x → 1»: the limit of a part, where the x of the exercise goes. */
function parts({ q, b0, lines, put }: Page): void {
  const m = /LIM«\s*(-?\d+(?:[./]\d+)?)\s*»/u.exec(q) ?? (/οριο|ορια|limit/.test(b0) ? /(?<!\p{L})x_?0\s*=\s*(-?\d+(?:[./]\d+)?)(?![\d/])/u.exec(q) : null), to = m ? parse(m[1]) : null;
  if (!to || (q.match(/LIM/g) ?? []).length > 1) return;
  for (const l of lines.slice(1)) for (const z of l.t.split(/,\s+|;\s*|\s(?:και|and)\s/u)) {
    const p = /^\s*(?:(?:το|αρα|άρα|όμως|ομως|γνωρίζουμε\s+ότι|γνωριζουμε\s+οτι|ξέρουμε\s+ότι|επειδή)\s+)?([^=<>→⇔:]*x[^=<>→⇔:]*?)\s*(?:→|->|⇔)\s*(-?\d+(?:[./]\d+)?)\s*(?:\([^()]*\p{L}{3,}[^()]*\)|(?:όταν|οταν|για|καθώς|when|as)\s+(?:το\s+)?x\s*(?:→|->|⇔)\s*-?[\d./]*\d)?\s*[.;]?\s*$/u.exec(bare(z)), f = p ? parse(p[1].trim()) : null;
    if (!p || !f || /^x$/.test(p[1].trim()) || [...variablesIn(f)].join() !== 'x' || !/[/(]|ημ|συν|εφ|ln|√/.test(p[1])) continue;
    const is = limitOf(f, at(to, {}), to, 0), v = numberIn(p[2]);
    if (is !== null && Number.isFinite(is) && Number.isFinite(v) && !close(is, v, 0.012)) put(l.i, ['Αυτό το όριο δεν έχει αυτή την τιμή. Το $\\lim_{x\\to0}\\frac{\\sin x}{x}=1$ θέλει **το ίδιο** πάνω και κάτω: $\\frac{\\sin αx}{x}=α\\cdot\\frac{\\sin αx}{αx}\\to α$.', 'This limit does not have this value. $\\lim_{x\\to0}\\frac{\\sin x}{x}=1$ needs **the same thing** above and below: $\\frac{\\sin ax}{x}=a\\cdot\\frac{\\sin ax}{ax}\\to a$.']);
  }
}

/** f(0)·f(2) > 0, «άρα δεν έχει ρίζα»: the theorem turned round. */
function converse({ lines, fx, put }: Page): void {
  if (!fx) return;
  for (const l of lines.slice(1)) {
    if (!/bolzano|μπολζανο|f\s*\([^()]*\)\s*[·*]?\s*f\s*\([^()]*\)\s*(?:=[\s\d.,*·()-]+)?>\s*0/.test(l.b) || !/δεν\s+(?:μηδενιζεται|εχει\s+(?:καμια\s+)?ριζα|υπαρχει\s+(?:καμια\s+)?ριζα)/.test(l.b)) continue;
    const m = new RegExp(String.raw`[(\[]\s*(${NUM})\s*[,;]\s*(${NUM})\s*[)\]]`).exec(l.t), [a, b] = m ? [numberIn(m[1]), numberIn(m[2])] : [NaN, NaN];
    if (!(a < b)) continue;
    const v = Array.from({ length: 199 }, (_x, k) => at(fx, { x: a + (b - a) * (k + 1) / 200 }));
    if (v.every(Number.isFinite) && v.some((z, k) => k > 0 && z * v[k - 1] < 0)) put(l.i, ['Το θεώρημα Bolzano δεν αντιστρέφεται: όταν $f(α)f(β)>0$ δεν λέει τίποτα, και μπορεί να υπάρχουν ρίζες. Εδώ υπάρχουν.', 'Bolzano’s theorem does not work backwards: when $f(a)f(b)>0$ it says nothing, and there may be roots. Here there are.']);
  }
}

/** ∫₀² x·e^(x²) dx, u = x², and still from 0 to 2. */
function ends({ q: q0, lines: lines0, put }: Page): void {
  const q = wordy(q0), lines = lines0.map((l) => ({ ...l, t: wordy(l.t) }));
  const E = String.raw`(\{[^{}]*\}|\([^()]*\)|-?\d+(?:[./]\d+)?|e|π)`, I = (v: string) => new RegExp(String.raw`∫\s*_\s*${E}\s*(?:\^\s*${E}|([⁻⁰¹²³⁴-⁹]+))([^∫=]*?)d\s*${v}(?!\p{L})`, 'u');
  const num = (s: string) => numberIn(s.normalize('NFKC').replace(/−/g, '-').replace(/[{}()]/g, ' ').trim()), old = I('x').exec(q);
  if (!old || (q.match(/∫/g) ?? []).length > 1) return;
  const [a, b] = [num(old[1]), num(old[2] ?? old[3])];
  let put_: { v: string; g: NonNullable<ReturnType<typeof parse>> } | null = null;
  for (const l of lines.slice(1)) {
    const m = /(?:θετ|εστω|let|put)\p{L}*\s+([uωty])\s*=\s*([^,;=]+?)(?=\s*(?:$|[,;.]|\s(?:οποτε|αρα|τοτε|και|με|so)))/u.exec(l.b), g = m ? parse(m[2]) : null;
    if (m && g && [...variablesIn(g)].join() === 'x') put_ = { v: m[1], g };
    const n = put_ ? I(put_.v).exec(l.t) : null;
    if (!put_ || !n) continue;
    const [p, r] = [num(n[1]), num(n[2] ?? n[3])], [is, to] = [a, b].map((x) => at(put_!.g, { x }));
    if ([a, b, p, r, is, to].every(Number.isFinite) && close(p, a, 1e-9) && close(r, b, 1e-9) && !(close(is, a, 1e-9) && close(to, b, 1e-9)) && !(close(is, b, 1e-9) && close(to, a, 1e-9))) put(l.i, [`Άλλαξε η μεταβλητή αλλά όχι τα **άκρα**: όταν $x=${old[1].replace(/[{}()]/g, '')}$ και $x=${(old[2] ?? old[3].normalize('NFKC')).replace(/[{}()]/g, '')}$, το $${put_.v}$ παίρνει άλλες τιμές. Βάλτε εκείνες.`, `The letter changed but not the **ends**: at $x=${old[1].replace(/[{}()]/g, '')}$ and $x=${(old[2] ?? old[3].normalize('NFKC')).replace(/[{}()]/g, '')}$, $${put_.v}$ has other values. Use those.`] as Say);
    return;
  }
}

/** Divided by 2x + 1, the remainder is P(−1/2). */
function rest({ q, b0, lines, put }: Page): void {
  if (!/υπολοιπο|διαιρεση|παραγοντ|remainder|factor/.test(b0)) return;
  const by = [...q.matchAll(/(?<!\p{L})(?:με|διά|by|παράγοντα|παραγοντα|factor)\s+(?:το\s+)?\(?\s*(-?\d*\s*x\s*[-+]\s*\d+)\s*\)?(?![\s*]*[(\dx^²³])/gu)], d = by.length === 1 ? parse(by[0][1]) : null;
  if (!d) return;
  const [d0, d1] = [0, 1].map((x) => at(d, { x })), root = -d0 / (d1 - d0);
  for (const l of lines.slice(1)) {
    const m = /υπολοιπο(?!.*δεν\s).*?(?<!\p{L})(?:ειναι|ισουται\s+με|ισο\s+με)\s*(?:το\s+|ο\s+αριθμος\s+)?p\s*\(\s*(-?\s*[\d./]+)\s*\)/u.exec(l.b), f = !m && /παραγοντ|factor/.test(b0 + l.b) ? /(?:αν\s+και\s+μονο\s+αν|πρεπει(?:\s+να\s+ειναι)?|αρα|οποτε|if\s+and\s+only\s+if)\s*:?\s*p\s*\(\s*(-?\s*[\d./]+)\s*\)\s*=\s*0(?![.,]\d)/u.exec(l.b) : null, v = m || f ? numberIn((m ?? f)![1]) : NaN;
    if (Number.isFinite(v) && !close(v, root, 1e-9)) put(l.i, ['Το υπόλοιπο της διαίρεσης είναι η τιμή του πολυωνύμου στον αριθμό που **μηδενίζει** τον διαιρέτη: λύστε πρώτα «διαιρέτης = 0» και προσέξτε το πρόσημο.', 'The remainder is the value of the polynomial at the number that makes the divisor **zero**: solve “divisor = 0” first, and mind the sign.']);
  }
}

/** συνx = −1/2 = −συν(π/3) = συν(−π/3): the numbers of the chain are not one number. */
function chain({ lines, put }: Page): void {
  for (const l of lines.slice(1)) for (const c of l.c) if (c.length === 1 && !/[<>≈≠±→]|LIM|∫|\[/.test(c[0]) && /(?:ημ|συν|εφ|σφ|sin|cos|tan)\s*\(?\s*-?\s*\(?\s*[\dπ]/u.test(c[0])) {
    const vs = c[0].split('=').map((z) => numberIn(z.trim())).filter(Number.isFinite);
    // συν60 where the exercise speaks of 60°.
    const by = c[0].replace(/(ημ|συν|εφ|σφ|sin|cos|tan)\s*\(?\s*(\d{2,3})\s*\)?(?![\d.π/])/gu, '$1($2*π/180)').split('=').map((z) => numberIn(z.trim())).filter(Number.isFinite);
    if (by.length === vs.length && by.every((v) => close(v, by[0], 1e-6))) continue;
    if (vs.length > 1 && !/\d[.,]\d/.test(c[0]) && vs.some((v) => !close(v, vs[0], 1e-6))) put(l.i, ['Αυτοί οι αριθμοί δεν είναι ίσοι μεταξύ τους. Θυμηθείτε: $\\sin(-θ)=-\\sin θ$, $\\cos(-θ)=\\cos θ$, και $-\\cos θ=\\cos(π-θ)$.', 'These numbers are not equal to each other. Remember: $\\sin(-θ)=-\\sin θ$, $\\cos(-θ)=\\cos θ$, and $-\\cos θ=\\cos(π-θ)$.']);
  }
}

/** (x + 1)/(x − 2) at 2: +∞ on one side and −∞ on the other, and «το όριο είναι +∞». */
function sides({ q, lines, fx, put }: Page): void {
  const m = /LIM«\s*(-?\d+(?:[./]\d+)?)\s*»\s*(.+)$/u.exec(q), f = m ? parse(m[2].replace(/[.;]\s*$/, '').trim()) ?? fx : null, x0 = m ? numberIn(m[1]) : NaN;
  if (!f || (q.match(/LIM/g) ?? []).length > 1 || [...variablesIn(f)].join() !== 'x') return;
  const [a, b] = [x0 - 1e-6, x0 + 1e-6].map((x) => at(f, { x }));
  if (!(a * b < 0 && Math.abs(a) > 1e3 && Math.abs(b) > 1e3)) return;
  for (const l of lines.slice(1)) if (/(?:οριο|limit)\s+(?:ειναι|ισουται\s+με|is|=)\s*(?:ισο\s+με\s+)?[-+]?\s*∞/.test(l.b) && !/πλευρικ|αριστερ|δεξι|(?<!\p{L})(?:δεν|αν)(?!\p{L})|x\s*[<>]|[⁺⁻]|left|right/u.test(l.b)) put(l.i, ['Ο παρονομαστής αλλάζει πρόσημο εδώ: το ένα πλευρικό όριο είναι $+\\infty$ και το άλλο $-\\infty$, άρα το όριο δεν υπάρχει. Εξετάστε χωριστά τα πλευρικά.', 'The denominator changes sign here: one one-sided limit is $+\\infty$ and the other $-\\infty$, so there is no limit. Look at each side by itself.']);
}

export function habits(p: Page): void {
  for (const f of [count, union, bend, upright, parts, converse, ends, rest, chain, sides]) try { f(p); } catch { /* what cannot be read is not judged */ }
}
