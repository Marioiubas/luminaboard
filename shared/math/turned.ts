import type { Page } from './claims';
import { variablesIn } from './equivalence';
import { agrees, close, numberIn, parse, valueIn, type World } from './lines';
import { denied, formulaOf } from './stated';
import { at, attempt, limitOf } from './truth';

/**
 * Rules that are known by heart and written down turned round: P(A∪B) without what is common, half a triangle taken
 * whole, one family of angles where there are two, a square that is positive and so its root is «positive». The words
 * of the exercise say which rule it is, and the line is read whole.
 */
const NUM = String.raw`-?\d+(?:[.,/]\d+)?`;
const nums = (s: string) => [...s.matchAll(/(?<![\p{L}\d.,])-?\d+(?:[.,]\d+)?(?![\d]|[.,]\d)/gu)].map((m) => Number(m[0].replace(',', '.')));
const squeeze = (t: string) => t.replace(/\s+/g, '').replace(/\\sin|sin/g, 'ημ').replace(/\\cos|cos/g, 'συν').replace(/²/g, '^2');

/** P(A∪B) = P(A) + P(B), though P(A∩B) is given. */
function chance({ q, b0, lines, put }: Page): void {
  if (!/πιθανοτητ|ενδεχομεν|p\s*\(|ρ\s*\(/.test(b0)) return;
  const greek = (t: string) => t.replace(/[A-Z]/g, (c) => 'ΑΒCDEFGHΙJΚLΜΝΟΡQRSΤUVWΧΥΖ'['ABCDEFGHIJKLMNOPQRSTUVWXYZ'.indexOf(c)]).replace(/\s+/g, ''), both = /Ρ\((.)[∩](.)\)=(\d+(?:[.,/]\d+)?)/u.exec(greek(q)), v = both ? numberIn(both[3]) : NaN;
  if (!both || !(v > 0)) return;
  for (const l of lines.slice(1)) {
    const t = greek(l.t.replace(/(?<=[ΑΒAB]\s*)[UV∪](?=\s*[ΑΒAB])/gu, '∪'));
    if (!denied(l.b) && !/ασυμβιβαστ|ξεν[αω]/.test(l.b) && /Ρ\((.)∪(.)\)=Ρ\((?:\1|\2)\)\+Ρ\((?:\1|\2)\)(?![-+−])/u.test(t) && !/Ρ\(.∩.\)=0(?![.,/])/.test(t)) put(l.i, ['Τα δύο ενδεχόμενα έχουν κοινά αποτελέσματα, και στο άθροισμα μετρήθηκαν δύο φορές: $P(A\\cup B)=P(A)+P(B)-P(A\\cap B)$.', 'The two events have outcomes in common, and the sum counts them twice: $P(A\\cup B)=P(A)+P(B)-P(A\\cap B)$.']);
  }
}

/** E = βγ·ημΑ, and 1/2·β·γ·συνΑ. */
function triangle({ b0, lines, put }: Page): void {
  if (!/τριγων/.test(b0) || /παραλληλογραμμ|ρομβ/.test(b0)) return;
  for (const l of lines.slice(1)) {
    if (denied(l.b)) continue;
    const s = squeeze(l.t).replace(/[·⋅×]/g, '*'), m = /(?:^|[^\p{L}])(?:[EΕ]|\([^()]{3}\)|[EΕ]_?\{?[Α-ΩA-Z]{3}\}?|[EΕ]\([Α-ΩA-Z]{3}\))=(?!2)([αβγabc]\*?[αβγabc]\*?(ημ|συν)|(?:½|1\/2|\(1\/2\)|\(1\)\/\(2\))\*?[αβγabc]\*?[αβγabc]\*?(συν))/u.exec(s);
    if (m?.[2] === 'ημ' && !/\/2/.test(s.slice(m.index).split('=')[1])) put(l.i, ['Το εμβαδόν του τριγώνου είναι $E=\\frac12βγ\\,ημΑ$: λείπει το ½.', 'The area of the triangle is $E=\\frac12bc\\sin A$: the ½ is missing.']);
    else if (m) put(l.i, ['Στο εμβαδόν μπαίνει το **ημίτονο** της γωνίας: $E=\\frac12βγ\\,ημΑ$. Το συνημίτονο είναι στον νόμο των συνημιτόνων.', 'The area takes the **sine** of the angle: $E=\\frac12bc\\sin A$. The cosine belongs to the law of cosines.']);
  }
}

/** ημx = ημ(π/6), «x = 2κπ + π/6», and nothing about π − π/6. */
function families({ lines, put }: Page): void {
  let last: { f: string; arg: string; v: number; i: number } | null = null;
  for (const l of lines.slice(1)) {
    const s = squeeze(l.t), said = /(ημ|συν)\(?([^=()]*x[^=()]*)\)?=(?:[^=]*=)?-?(ημ|συν)\(?(-?[\dπ./*]*π?[\d./]*)\)?(?:$|[,.;⇔⇒]|(?:ή|και)?$)/u.exec(s);
    if (last && /[κkν]π/.test(s) && !/±/.test(s)) {
      const all = lines.slice(l.i).map((z) => squeeze(z.t)).join(' ; ').match(/=(?:[^=;,]*)[κkν]\*?π/gu) ?? [];
      const one = new RegExp(String.raw`^(?:[^=]*?[^\p{L}=])?${last.arg.replace(/[.*+?^$()[\]{}|\\/]/g, '\\$&')}=([^=,;ή]*?2\*?[κkν]\*?π[^=,;ή]*?)(?:,[κkν]∈.*|\.|,?όπου.*|με[κkν].*)?$`, 'u').exec(s);
      // The two are one when the angle is 0, π, or π/2 for the sine.
      const single = last.f === 'ημ' ? close(Math.abs(Math.sin(last.v)), 1, 1e-9) : close(Math.abs(Math.cos(last.v)), 1, 1e-9);
      if (one && all.length === 1 && !single && !denied(l.b)) put(l.i, [last.f === 'ημ' ? 'Λείπει η δεύτερη οικογένεια: $ημω=ημθ$ δίνει $ω=2κπ+θ$ **ή** $ω=2κπ+π-θ$.' : 'Λείπει η δεύτερη οικογένεια: $συνω=συνθ$ δίνει $ω=2κπ+θ$ **ή** $ω=2κπ-θ$.', last.f === 'ημ' ? 'The second family is missing: $\\sin ω=\\sin θ$ gives $ω=2kπ+θ$ **or** $ω=2kπ+π-θ$.' : 'The second family is missing: $\\cos ω=\\cos θ$ gives $ω=2kπ+θ$ **or** $ω=2kπ-θ$.']);
      last = null;
    }
    if (said && said[1] === said[3]) { const v = numberIn(said[4]); last = Number.isFinite(v) ? { f: said[1], arg: said[2], v, i: l.i } : null; }
  }
}

/** ημ2x = 2ημx, συν2x = 2συνx, ln(y − 3) = lny − ln3. */
function doubles({ lines, put }: Page): void {
  for (const l of lines.slice(1)) {
    if (denied(l.b)) continue;
    const s = squeeze(l.t);
    if (/(?:^|[^\p{L}\d*)])(ημ|συν)\(?2([xθωαφt])\)?=2\*?\1\(?\2\)?(?:$|[,.;⇔⇒]|[^\p{L}\d*(^+\-/])/u.test(s.replace(/[·⋅]/g, '*')) && !/λυ|εξισ/.test(l.b)) put(l.i, ['Το 2 της γωνίας δεν βγαίνει έξω: $ημ2x=2ημx\\,συνx$ και $συν2x=2συν^2x-1$.', 'The 2 of the angle does not come out: $\\sin2x=2\\sin x\\cos x$ and $\\cos2x=2\\cos^2x-1$.']);
    const m = /(?:^|[^\p{L}])(ln|log)\(([^()]+)([-+])([^()+-]+)\)=\1\(?([^()+-]+)\)?([-+*])\1\(?([^()+-]+)\)?(?:$|[,.;⇔⇒])/u.exec(s);
    if (m && m[2] === m[5] && m[4] === m[7]) put(l.i, ['Ο λογάριθμος αθροίσματος ή διαφοράς **δεν** χωρίζεται. Χωρίζεται μόνο το γινόμενο και το πηλίκο: $\\ln(αβ)=\\lnα+\\lnβ$, $\\ln\\frac{α}{β}=\\lnα-\\lnβ$.', 'The logarithm of a sum or a difference does **not** split. Only a product or a quotient does: $\\ln(ab)=\\ln a+\\ln b$, $\\ln\\frac ab=\\ln a-\\ln b$.']);
  }
}

/** F(1) = 4, F(−1) = −4, «F(1) − F(−1) = 4 − 4 = 0»: values found above, put in with another sign. */
function carried({ lines, put }: Page): void {
  const w: World = new Map(), lost = new Set<string>();
  for (const l of lines.slice(1)) {
    if (w.size > 1 && !denied(l.b)) for (const c of l.c) for (const s of c) {
      const left = s.split('=').map((z) => z.trim()).filter((z) => /^[^=]*\p{L}'?\s*\([^()]+\)\s*[-+*/]\s*[^=]*\p{L}'?\s*\([^()]+\)[^=]*$/u.test(z)), r = left.length ? attempt(() => agrees(s, w)) : null;
      if (r && !r.ok && new Set(r.used).size > 1 && !/π/.test(s)) put(l.i, ['Οι τιμές που βρέθηκαν πιο πάνω μπήκαν αλλιώς εδώ. Προσέξτε το μείον μπροστά από **αρνητικό** αριθμό: $4-(-4)=4+4$.', 'The values found above went in differently here. Mind the minus in front of a **negative** number: $4-(-4)=4+4$.']);
    }
    for (const m of l.t.matchAll(/(?<![\p{L}'])([\p{L}]'?)\s*\(\s*([^()=]+)\s*\)\s*=\s*([^=;⇔⇒≠<>]*(?:=[^=;⇔⇒≠<>]*)*?)(?=$|[;⇔⇒]|,\s|\s(?:και|άρα|αρα|ενώ|οπότε)(?!\p{L}))/gu)) {
      const x = numberIn(m[2]), v = numberIn((m[3].split('=').pop() ?? '').replace(/[.,]\s*$/, '')), key = `${m[1]}(${+x.toFixed(9)})`;
      if (!Number.isFinite(x) || !Number.isFinite(v) || /[Ρρp]/u.test(m[1])) continue;
      if (w.has(key) && !close(w.get(key)!, v, 1e-6)) lost.add(key);
      if (lost.has(key)) w.delete(key); else w.set(key, v);
    }
  }
}

/** Functions: the extremum given, the sign carried from a square, the branch of an inverse, a point outside [α, β]. */
function curves({ q, b0, all, lines, put }: Page): void {
  const peak = /ακροτατο\s+(?:στο|στη\s+θεση|για)\s+(?:x_?0?\s*=\s*)?(-?\d+)\s*,?\s*(?:ισο\s+με\s+|με\s+τιμη\s+|το\s+)(-?\d+)(?![\d.,]*\d)/u.exec(b0);
  const known = [...q.matchAll(new RegExp(String.raw`(?<!\p{L})f\s*\(\s*(${NUM})\s*\)\s*=\s*(${NUM})(?![\d.,/*^x])`, 'gu'))].map((m) => [numberIn(m[1]), numberIn(m[2])]);
  const from = /(?<!\p{L})x\s*(≥|>=|≤|<=|>|<)\s*(-?\d+)/u.exec(q), D = /\[\s*(-?\d+(?:[./]\d+)?)\s*[,;]\s*(-?\d+(?:[./]\d+)?)\s*\]/.exec(q), f = formulaOf(q, 'f');
  for (const l of lines.slice(1)) {
    const say = (a: string, b: string) => put(l.i, [a, b]);
    if (peak && peak[1] !== peak[2]) { const s = l.t.replace(/\s+/g, ''), [x, v] = [peak[1], peak[2]]; if (new RegExp(String.raw`f\(${x}\)=0(?![\d.,])`).test(s) && v !== '0' && !/=0/.test(s.replace(/f\(-?\d+\)=0/g, '')) || new RegExp(String.raw`f'\(${x}\)=${v}(?![\d.,])`).test(s) && v !== '0') say(`Ακρότατο στο ${x} με τιμή ${v} σημαίνει $f(${x})=${v}$ και $f'(${x})=0$ (Fermat).`, `An extremum at ${x} with value ${v} means $f(${x})=${v}$ and $f'(${x})=0$ (Fermat).`); }
    // f²(x) > 0 says nothing about the sign of f.
    if (/(?:f\s*(?:\^\s*2|²)\s*\(\s*x\s*\)|\[?f\s*\(\s*x\s*\)\]?\s*(?:\^\s*2|²))\s*(?:>|≠)\s*0/.test(l.t) && known.some((k) => k[1] !== 0)) { const s = Math.sign(known.find((k) => k[1] !== 0)![1]), m = /(?<!\p{L})f\s*(?:\(\s*x\s*\)\s*)?(?:ειναι\s+)?(?:παντα\s+)?(θετικη|αρνητικη)/u.exec(l.b); if (m && (m[1] === 'θετικη') !== s > 0) say('Το $f^2(x)>0$ λέει μόνο ότι η f δεν μηδενίζεται. Το πρόσημό της το δείχνει η τιμή που δίνεται.', '$f^2(x)>0$ only says that f is never zero. Its sign is told by the value that is given.'); }
    // x ≥ 2 and x − 2 = −√…
    if (from && /αντιστρ|αντιστροφ|f\s*\^?\s*\(?\s*[-⁻]\s*[1¹]/.test(b0) && !/±|απορρ|δεκτ/.test(all.normalize('NFD').replace(/[\u0300\u0301]/g, ''))) { const m = /(?<!\p{L})x\s*(?:([-+])\s*(\d+))?\s*=\s*(-?\d+\s*)?([-+])?\s*√/u.exec(l.t), up = /[≥>]/.test(from[1]), a = Number(from[2]); if (m && (m[4] ?? '+') === (up ? '-' : '+')) { const c = (m[2] ? (m[1] === '-' ? 1 : -1) * Number(m[2]) : 0) + (m[3] ? Number(m[3].replace(/\s/g, '')) : 0); if (c === a) say(`Από την υπόθεση είναι $x${up ? '\\ge' : '\\le'}${a}$, άρα $x-${a}${up ? '\\ge' : '\\le'}0$: κρατάμε το **${up ? '+' : '−'}** μπροστά από τη ρίζα.`, `The exercise says $x${up ? '\\ge' : '\\le'}${a}$, so $x-${a}${up ? '\\ge' : '\\le'}0$: keep the **${up ? '+' : '−'}** in front of the root.`); } }
    // The values that are compared are those of [α, β].
    if (D && f && /μεγιστ|ελαχιστ|συνολο\s+τιμων/.test(b0) && !/απορρ|δεν\s+ανηκ|∉|εκτος/.test(l.b + lines[l.i - 1].b)) { const [a, b] = [numberIn(D[1]), numberIn(D[2])], out = [...l.t.matchAll(new RegExp(String.raw`(?<!\p{L})f\s*\(\s*(-?\d+(?:[./]\d+)?)\s*\)\s*=`, 'gu'))].map((m) => numberIn(m[1])).find((x) => x < a - 1e-9 || x > b + 1e-9); if (out !== undefined && a < b) say(`Το ${out} δεν ανήκει στο $[${D[1]},${D[2]}]$. Συγκρίνουμε τις τιμές στα άκρα και στα κρίσιμα σημεία **μέσα** στο διάστημα.`, `${out} is not in $[${D[1]},${D[2]}]$. Compare the values at the ends and at the critical points **inside** the interval.`); }
    if (/hospital|λοπιταλ|dlh|d\.?l\.?h/i.test(l.b) && /\(\s*\(?.+\/.+\)?\s*\)\s*'/.test(l.t) && !/\)\s*'\s*\)?\s*\/\s*\(/.test(l.t)) say('Στον κανόνα De L’Hospital παραγωγίζουμε **χωριστά** αριθμητή και παρονομαστή: $\\frac{f\'}{g\'}$, όχι το πηλίκο.', 'De L’Hospital’s rule differentiates top and bottom **separately**: $\\frac{f\'}{g\'}$, not the quotient.');
  }
}

/** Limits: ημ5x/x → 1 with no arrow under it, and lim(x + 1 + α) = 1 + α at 1. */
function limits({ q, lines, put }: Page): void {
  const to = new Set([...q.matchAll(/LIM«\s*([^»]+?)\s*»/gu)].map((m) => m[1])).size === 1 ? numberIn(/LIM«\s*([^»]+?)\s*»/u.exec(q)![1]) : /(?:οταν|όταν)\s+(?:το\s+)?x\s*(?:→|->|⇔|τείνει\s+στο)\s*(-?\d+)/u.exec(q) ? numberIn(/x\s*(?:→|->|⇔|τείνει\s+στο)\s*(-?\d+)/u.exec(q)![1]) : NaN;
  if (!Number.isFinite(to)) return;
  for (const l of lines.slice(1)) if (!denied(l.b)) for (const m of l.t.matchAll(/(?:LIM«\s*([^»]+?)\s*»|(?<!\p{L})\\?lim(?!\p{L}))\s*([^=≠<>;⇔]*x[^=≠<>;⇔]*)\s*=\s*([^=≠<>;⇔]+?)(?=\s*(?:$|[.,;=⇔]|\(\s*\p{L}{3,}|\s(?:και|άρα|αρα|οπότε)\s))/gu)) {
    const there = m[1] ? numberIn(m[1]) : to, [f, g] = [parse(m[2]), parse(m[3])];
    if (!f || !g || !close(there, to, 1e-9) || /LIM|lim|\p{L}\s*'?\s*\(\s*x/u.test(m[2].replace(/ημ|συν|εφ|ln|log|sin|cos|tan/g, '#') + m[3]) || /[-+*/)\d]\s*$/.test(l.t.slice(0, m.index))) continue;
    const names = [...variablesIn(g, variablesIn(f))].filter((z) => z !== 'x');
    if (variablesIn(g).has('x') || names.length > 2) continue;
    if (names.length) {
      // A polynomial with letters: its limit is its value.
      if (/[/√^]|ln|log|ημ|συν|εφ|sin|cos|e/.test(m[2]) || /=/.test(l.t.slice(m.index + m[0].length, m.index + m[0].length + 3)) && !variablesIn(g).size) continue;
      const vs = [[1.3, 2.7], [-2.1, 0.6], [3.9, -1.7]].map(([a, b]) => { const e = { x: there, [names[0]]: a, ...(names[1] ? { [names[1]]: b } : {}) }; return [at(f, e), at(g, e)]; });
      if (vs.flat().every(Number.isFinite) && vs.every(([a, b]) => !close(a, b, 1e-6))) put(l.i, [`Στο όριο βάζουμε όπου x το ${there} σε **κάθε** x της παράστασης, και κρατάμε ό,τι δεν έχει x.`, `In the limit put ${there} for **every** x, and keep what has no x.`]);
      continue;
    }
    const v = at(g, {}), is = [...variablesIn(f)].join() === 'x' ? attempt(() => limitOf(f, there, parse(String(there)), 0)) : null;
    if (is !== null && Number.isFinite(is) && Number.isFinite(v) && !close(is, v, 0.012) && [1e-4, -1e-4].every((h) => close(at(f, { x: there + h }), is, 0.02))) put(l.i, ['Αυτό το όριο δεν έχει αυτή την τιμή. Το $\\lim_{x\\to0}\\frac{ημx}{x}=1$ θέλει **το ίδιο** πάνω και κάτω: $\\frac{ημαx}{x}=α\\cdot\\frac{ημαx}{αx}\\to α$.', 'This limit does not have this value. $\\lim_{x\\to0}\\frac{\\sin x}{x}=1$ needs **the same** above and below: $\\frac{\\sin ax}{x}=a\\cdot\\frac{\\sin ax}{ax}\\to a$.']);
  }
}

/** ∫x·e^(2x) dx = ∫x·(2e^(2x))' dx: what is under the sign is another function. */
function primed({ lines, put }: Page): void {
  const I = /∫\s*(?:_?\s*(?:\{[^{}]*\}|\([^()]*\)|-?[\d./πe]+)\s*(?:\^\s*(?:\{[^{}]*\}|\([^()]*\)|-?[\d./πe]+)|[⁻⁰¹²³⁴-⁹]+))?\s*([^∫=]+?)\s*d\s*x(?!\p{L})/gu;
  let was: string | null = null;
  for (const l of lines) for (const side of l.t.split('=')) {
    const all = [...side.matchAll(I)];
    if (all.length !== 1) { if (all.length) was = null; continue; }
    const body = all[0][1], front = side.slice(0, all[0].index).trim(), d = /^(.*?)\(([^()]*(?:\([^()]*\)[^()]*)*)\)\s*'\s*(.*)$/.exec(body);
    if (was && d && l.i && /^(?:[^\d]*)$/.test(front) && !denied(l.b)) {
      const [f, u, w, r] = [parse(was), parse(d[1].trim().replace(/[·*]\s*$/, '') || '1'), parse(d[2]), parse(d[3].replace(/^[·*]/, '').trim() || '1')];
      if (f && u && w && r && [f, u, w, r].every((n) => [...variablesIn(n)].every((z) => z === 'x'))) {
        const vs = [0.4, 0.9, 1.7, 2.3].map((x) => [at(f, { x }), at(u, { x }) * at(r, { x }) * (at(w, { x: x + 1e-5 }) - at(w, { x: x - 1e-5 })) / 2e-5]).filter((v) => v.every(Number.isFinite));
        if (vs.length > 2 && vs.every(([a, b]) => !close(a, b, 1e-3))) put(l.i, ['Η παράγωγος που γράψατε μέσα στο ολοκλήρωμα δεν δίνει τη συνάρτηση που υπήρχε. Παραγωγίστε την για έλεγχο: $(\\frac12e^{2x})\'=e^{2x}$.', 'The derivative written inside the integral does not give the function that was there. Differentiate it to check: $(\\frac12e^{2x})\'=e^{2x}$.']);
      }
    }
    if (!d) was = body;
  }
}

/** Counting and the rest: the middle of unordered numbers, S₁₂ − S₅, Horner without a zero, Δ = 0 and «no roots», the circle with ≥. */
function counted({ q, b0, all, lines, put }: Page): void {
  const list = /(?:ειναι|παρατηρησεις|βαθμοι|τιμες|δεδομενα)[^:.;]*?:?\s*((?:-?\d+(?:[.]\d+)?\s*(?:,|και|;)\s*){4,}-?\d+(?:[.]\d+)?)/u.exec(b0), data = list ? nums(list[1].replace(/,(?=\S)/g, ', ')) : [];
  const from = /[αaΑA]_?\{?(\d+)\}?\s*\+\s*[αaΑA]_?\{?(\d+)\}?\s*\+\s*(?:\.\.\.|…|⋯|\\[lc]?dots)\s*\+\s*[αaΑA]_?\{?(\d+)\}?/u.exec(q);
  for (const l of lines.slice(1)) {
    const say = (a: string, b: string) => put(l.i, [a, b]);
    if (data.length > 4 && /διαμεσ/.test(b0) && data.length % 2 === 0) { const m = /μεσαι\p{L}*\s+(?:παρατηρησ\p{L}*\s+|τιμ\p{L}*\s+)?(?:ειναι|:)\s*(?:οι\s+|το\s+)?(-?\d+(?:[.,]\d+)?)\s*(?:και|,)\s*(?:το\s+)?(-?\d+(?:[.,]\d+)?)/u.exec(l.b), s = [...data].sort((x, y) => x - y), h = s.length / 2; if (m && [m[1], m[2]].map((z) => Number(z.replace(',', '.'))).sort((x, y) => x - y).join() !== [s[h - 1], s[h]].join()) say('Πριν από τη διάμεσο οι παρατηρήσεις μπαίνουν σε **αύξουσα σειρά**. Μετά παίρνουμε τις μεσαίες.', 'Before the median the data go in **increasing order**. Then take the middle ones.'); }
    if (from && Number(from[2]) === Number(from[1]) + 1) { const s = l.t.replace(/\s+/g, '').replace(/[_{}]/g, ''), m = /(?<!\p{L})[SΣ](\d+)-[SΣ](\d+)/u.exec(s); if (m && m[1] === from[3] && m[2] === from[1]) say(`Ο όρος $α_{${from[1]}}$ είναι μέσα στο άθροισμα, άρα αφαιρούμε τους ${Number(from[1]) - 1} πρώτους: $S_{${from[3]}}-S_{${Number(from[1]) - 1}}$.`, `The term $a_{${from[1]}}$ is in the sum, so take away the first ${Number(from[1]) - 1}: $S_{${from[3]}}-S_{${Number(from[1]) - 1}}$.`); }
    // Horner: a place for every power.
    const co = /συντελεστ\p{L}*[^:]*:\s*((?:-?\d+(?:[/]\d+)?\s*(?:,|;|\s)\s*)+-?\d+)/u.exec(l.b);
    if (co && /διαιρεσ|horner/.test(b0 + l.b)) { const P = /=\s*(-?\s*\d*\s*\*?\s*x\s*(?:\^\s*\d|[²³⁴⁵])[^=,;]*?)(?=\s+(?:με|δια|από|απο|και)\s|$|[,;.])/u.exec(q)?.[1], n = P ? parse(P) : null, deg = Math.max(0, ...[...(P ?? '').matchAll(/x\s*(?:\^\s*(\d)|([²³⁴⁵]))/g)].map((m) => Number((m[1] ?? m[2]).normalize('NFKC')))), had = nums(co[1].replace(/,(?=\S)/g, ', ')); if (n && deg > 1 && had.length && had.length < deg + 1 && !had.includes(0)) say('Λείπει μία δύναμη του x: στο σχήμα Horner γράφουμε **0** για κάθε όρο που δεν υπάρχει.', 'A power of x is missing: in Horner’s scheme write **0** for each term that is not there.'); }
    if (/δ\s*=\s*0(?![.,]\d)/.test(l.b) && /δεν\s+εχει\s+(?:καμια\s+)?(?:πραγματικ\p{L}*\s+)?(?:ριζ|λυσ)|αδυνατη/u.test(l.b) && !/δ\s*<\s*0/.test(l.b)) say('Όταν $Δ=0$ η εξίσωση έχει **μία διπλή** ρίζα, $x=-\\frac{β}{2α}$. Χωρίς ρίζες είναι όταν $Δ<0$.', 'When $Δ=0$ the equation has **one double** root, $x=-\\frac{b}{2a}$. It has none when $Δ<0$.');
    if (/κυκλο/.test(b0 + l.b) && /[AΑ]\s*(?:\^\s*2|²)\s*\+\s*[BΒ]\s*(?:\^\s*2|²)\s*-\s*4\s*[·*]?\s*Γ\s*(?:>=|≥)\s*0/u.test(l.t) && !denied(l.b.replace(/για\s+να/g, ''))) say('Για κύκλο χρειάζεται **αυστηρά** $Α^2+Β^2-4Γ>0$. Με μηδέν είναι ένα μόνο σημείο.', 'A circle needs $A^2+B^2-4C>0$ **strictly**. With zero it is a single point.');
    if (/ln|log/.test(q) && /πεδιο\s+ορισμου/.test(b0) && /ενωση/.test(l.b) && !denied(l.b) && /πρεπει|>\s*0/.test(all.normalize('NFD').replace(/[\u0300\u0301]/g, '').toLowerCase()) && (q.match(/ln|log/g) ?? []).length > 1) say('Οι περιορισμοί πρέπει να ισχύουν **όλοι μαζί**: παίρνουμε την τομή τους, όχι την ένωση.', 'The conditions must hold **all together**: take their intersection, not the union.');
    // The first term and the ratio: which of the two roots.
    const sgn = /(?<!\p{L})[αa]_?\{?(\d)\}?\s*([<>])\s*0/u.exec(q), one = /[αa]_?\{?1\}?\s*=\s*(-?\d+)/u.exec(q), keep = /(?:κραταμε|δεχομαστε|δεκτο|επιλεγουμε|παιρνουμε)\s+(?:μονο\s+)?(?:το\s+|τη\s+|την\s+)?λ\s*=\s*(-?\d+)/u.exec(l.b);
    if (/γεωμετρικ/.test(b0) && sgn && one && keep && Math.sign(Number(one[1]) * Number(keep[1]) ** (Number(sgn[1]) - 1)) !== (sgn[2] === '>' ? 1 : -1)) say(`Με αυτό το λ ο $α_${sgn[1]}$ βγαίνει με λάθος πρόσημο: η άσκηση λέει $α_${sgn[1]}${sgn[2]}0$.`, `With this ratio $a_${sgn[1]}$ has the wrong sign: the exercise says $a_${sgn[1]}${sgn[2]}0$.`);
    // x² = 9, οπότε x = 3.
    for (const m of l.t.matchAll(/(?<![\p{L}\d*+\-/^]\s*)x\s*(?:\^\s*2|²)\s*=\s*(\d+)(?![\d.,/*]*[\d\p{L}])([^±]*)$/gu)) { const r = Math.sqrt(Number(m[1])), xs = [...m[2].matchAll(/(?<![\p{L}\d*^])x\s*=\s*(-?\s*(?:\d+(?:[./]\d+)?|√\s*\(?\d+\)?))/gu)].map((z) => numberIn(z[1])); if (r > 0 && /εξισωση/.test(b0) && xs.length && xs.some((x) => close(x, r, 1e-9)) && !xs.some((x) => close(x, -r, 1e-9)) && !/[<>≥≤]|θετικ|(?<!\p{L})(?:μηκος|αποσταση|πλευρα|αφου|επειδη|γιατι|στο|με)(?!\p{L})/u.test(l.b) && !/(?:[>≥]\s*0|θετικ|μηκος|πλευρ|ακτιν|αποσταση|\(0|\[0|[<>≤≥])/.test(b0)) say(`Από το $x^2=${m[1]}$ βγαίνουν **δύο** τιμές, $x=\\pm${Number.isInteger(r) ? r : `\\sqrt{${m[1]}}`}$. Λείπει η αρνητική.`, `$x^2=${m[1]}$ gives **two** values, $x=\\pm${Number.isInteger(r) ? r : `\\sqrt{${m[1]}}`}$. The negative one is missing.`); }
    // The common factor thrown away, and the root with it.
    const cut = /(?:διωχν|απλοποι|διαιρ|διαγραφ|φευγει)\p{L}*[^=]*?\(?\s*x\s*([-+])\s*(\d+)\s*\)?/u.exec(l.b);
    if (cut && /=/.test(q) && !/[<>≤≥]/.test(q) && !/≠/.test(l.t) && /εξισωση|λυ[σθν]/.test(b0) && !/≠/.test(lines[l.i - 1].t) && !/ριζα|λυση|χωριστα|περιπτωσ/.test(l.b)) { const r = (cut[1] === '-' ? 1 : -1) * Number(cut[2]), eq = /([^=:;]+)=([^=:;]+)$/.exec(q.replace(/^.*?(?:εξ[ίι]σωση|εξισωση)\s*:?/iu, '').replace(/[.;]\s*$/, '')), [L, R] = eq ? [parse(eq[1].trim()), parse(eq[2].trim())] : [null, null]; if (L && R && !/\//.test(eq![0]) && close(at(L, { x: r }), at(R, { x: r }), 1e-9)) say(`Διαιρώντας με το $x${cut[1]}${cut[2]}$ χάνεται η λύση $x=${r}$. Φέρτε τα όλα σε ένα μέλος και βγάλτε κοινό παράγοντα.`, `Dividing by $x${cut[1]}${cut[2]}$ loses the solution $x=${r}$. Bring everything to one side and take out the common factor.`); }
    // = 36 + 100 + 8 = 146 > 0: plain sums.
    for (const part of l.t.split(/[;⇔⇒]|,\s|\s(?:και|άρα|αρα|με)\s/u)) { const m = /=\s*([-\d.,\s+*()]+[-+*][-\d.,\s+*()]+)=\s*(-?\d+(?:[.,]\d+)?)\s*[<>≤≥]\s*0/u.exec(part), v = m ? numberIn(m[1].trim()) : NaN; if (m && Number.isFinite(v) && !close(v, numberIn(m[2]), 0.004)) say('Οι πράξεις εδώ δεν δίνουν αυτόν τον αριθμό. Κάντε τις ξανά.', 'The sum does not give this number. Work it out again.'); }
  }
}

export function turned(p: Page): void {
  for (const work of [chance, triangle, families, doubles, carried, curves, limits, primed, counted]) attempt(() => work(p));
}
