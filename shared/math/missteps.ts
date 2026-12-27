import type { Page } from './claims';
import { variablesIn } from './equivalence';
import { close, numberIn, parse } from './lines';
import { denied, formulaOf } from './stated';
import { at, attempt } from './truth';

/**
 * Steps whose right value the exercise itself fixes: the slope through two points, the mean of marks that several
 * students got, the vertex of a parabola, whether f is even. The number of the student is compared with it, and a
 * remark is made only when the wrong number is the one that a known slip gives.
 */
const D = String.raw`[-−]?\d+(?:[.,]\d+)?`, F = String.raw`[-−]?\d+(?:[.,/]\d+)?`;
const tight = (t: string) => t.replace(/\$|\\,|\\;/g, '').replace(/−/g, '-').replace(/\\d?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '($1)/($2)').replace(/\\cdot/g, '·').replace(/²/g, '^2').replace(/³/g, '^3').replace(/\s+/g, '').replace(/₀|₁|₂|₃|₄|₅|₆|₇|₈|₉/g, (c) => c.normalize('NFKC')).replace(/_\{?(\p{L}|\d)\}?/gu, '$1');
const greek = (t: string) => t.replace(/[A-Z]/g, (c) => 'ΑΒCDEFGHΙJΚLΜΝΟΡQRSΤUVWΧΥΖ'['ABCDEFGHIJKLMNOPQRSTUVWXYZ'.indexOf(c)]);
/** The value at the end of the first chain of a line: «λ = (4−1)/(8−2) = 1/2» is 0,5. */
const ends = (s: string): number => { const m = [...s.matchAll(/=([^=;,⇒⇔→<>≠]+|[^=;⇒⇔→<>≠]*\d,\d[^=;⇒⇔→<>≠]*)(?=$|[=;⇒⇔→,])/gu)].map((z) => { const n = attempt(() => parse(z[1])); return n && !variablesIn(n).size ? at(n, {}) : NaN; }).filter(Number.isFinite); return m.length ? m[m.length - 1] : NaN; };

/** Two points: the slope, and the two ways it is turned round. */
function slopes({ q, b0, lines, put }: Page): void {
  const ps = [...q.replace(/−/g, '-').matchAll(new RegExp(String.raw`(?<![\p{L}])\p{Lu}\s*\(\s*(${F})\s*[,;]\s*(${F})\s*\)`, 'gu'))].map((m) => [numberIn(m[1]), numberIn(m[2])]);
  if (ps.length === 2 && /ευθεια|κλισ|συντελεστ/.test(b0) && !/μεσοκαθετ|καθετ|υψος|υψη/.test(b0)) {
    const [[a, b], [c, d]] = ps, m = (d - b) / (c - a);
    if (Number.isFinite(m) && Math.abs(m) > 1e-9 && !close(m, 1 / m, 1e-9)) for (const l of lines.slice(1)) if (/(?<!\p{L})(?:λ|λ?ΑΒ|a|α|κλίση\p{L}*)=/u.test(tight(l.t)) && /\//.test(l.t) && close(ends(tight(l.t)), 1 / m, 1e-9)) put(l.i, ['Ο συντελεστής διεύθυνσης έχει τα **y πάνω** και τα x κάτω: $λ=\\frac{y_2-y_1}{x_2-x_1}$.', 'The slope has the **y above** and the x below: $m=\\frac{y_2-y_1}{x_2-x_1}$.']);
  }
  const line = new RegExp(String.raw`(?<!\p{L})y\s*=\s*(${F})?\s*[·*]?\s*x(?!\p{L}|\s*\^|²)`, 'u').exec(q.replace(/−/g, '-').replace(/\$/g, '')), k = line ? (line[1] ? numberIn(line[1]) : 1) : NaN;
  if (Number.isFinite(k) && k && /καθετ/.test(b0) && !/παραλληλ|f\s*\(/.test(b0)) for (const l of lines.slice(1)) {
    if (!/καθετ/.test(l.b) || denied(l.b)) continue;
    const m = new RegExp(String.raw`(?<!\p{L})λ\p{L}*\d?'?=(${F})(?![\d.,/·*]*[·*]λ)`, 'u').exec(tight(l.t)), v = m ? numberIn(m[1]) : NaN;
    if (m && !close(v, -1 / k, 1e-9) && [-k, 1 / k, k].some((z) => close(v, z, 1e-9)) && !/λ1|λε|·/.test(tight(l.t))) put(l.i, ['Για κάθετες ευθείες ισχύει $λ_1\\cdot λ_2=-1$, άρα $λ_2=-\\frac{1}{λ_1}$: **αντίστροφος και αντίθετος**.', 'For perpendicular lines $m_1\\cdot m_2=-1$, so $m_2=-\\frac{1}{m_1}$: **turned over and of the other sign**.']);
  }
}

/** Two vectors with a letter: at right angles, or parallel. */
function vectors({ q, b0, lines, put }: Page): void {
  const vs = [...tight(q).replace(/\\vec\{?(\p{L})\}?/gu, '$1').matchAll(/(?<!\p{L})\p{L}=\(([^(),;]+)[,;]([^(),;]+)\)/gu)].map((m) => [m[1], m[2]].map((s) => attempt(() => parse(s)))), right = /καθετ/.test(b0), par = /παραλληλ|συγγραμμικ/.test(b0);
  if (vs.length !== 2 || right === par || vs.flat().some((n) => !n)) return;
  const [[a, b], [c, d]] = vs, names = [...new Set(vs.flat().flatMap((n) => [...variablesIn(n!)]))];
  if (names.length !== 1) return;
  const x = names[0], pts = [-2.3, 0.7, 1.9, 4.1], go = (n: ReturnType<typeof parse>, v: number) => at(n!, { [x]: v });
  const dot = pts.map((v) => go(a!, v) * go(c!, v) + go(b!, v) * go(d!, v)), det = pts.map((v) => go(a!, v) * go(d!, v) - go(b!, v) * go(c!, v)), like = (p: number[], r: number[]) => { const k = p[0] / r[0]; return Number.isFinite(k) && k !== 0 && p.every((z, i) => close(z, k * r[i], 1e-7)); };
  if (like(dot, det)) return;
  for (const l of lines.slice(1)) {
    const m = /^(?:.*(?:\p{L}{3,}:?|=0⇔|⇔|⇒))?([^=:]*)=([^=;,⇒⇔]+)$/u.exec(tight(l.t).split(/⇔|⇒/)[0]), [l0, r0] = m ? [attempt(() => parse(m[1])), attempt(() => parse(m[2]))] : [null, null];
    if (!l0 || !r0 || [...variablesIn(l0), ...variablesIn(r0)].some((z) => z !== x)) continue;
    const e = pts.map((v) => go(l0, v) - go(r0, v));
    if (right && like(e, det)) put(l.i, ['Αυτή είναι η συνθήκη **παραλληλίας**. Για κάθετα διανύσματα το εσωτερικό γινόμενο είναι μηδέν: $x_1x_2+y_1y_2=0$.', 'This is the condition for **parallel** vectors. At right angles the scalar product is zero: $x_1x_2+y_1y_2=0$.']);
    if (par && like(e, dot)) put(l.i, ['Αυτή είναι η συνθήκη **καθετότητας**. Για παράλληλα διανύσματα η ορίζουσα είναι μηδέν: $x_1y_2-x_2y_1=0$.', 'This is the condition for a **right angle**. For parallel vectors the determinant is zero: $x_1y_2-x_2y_1=0$.']);
  }
}

/** Marks that several students got, and Y = αX + β. */
function averages({ q, b0, lines, put }: Page): void {
  const many = [...b0.replace(/(\d),(\d)/g, '$1.$2').matchAll(/(\d+)\s+(?:μαθητ\p{L}*|φορες|ατομα|παιδια|υπαλληλ\p{L}*|εργαζομεν\p{L}*|οικογενει\p{L}*|τιμες|κομματια|κιβωτια)\s+(?:πηραν|εγραψαν|εχουν|ειχαν|με|των|βαθμολογηθηκαν\s+με|ζυγιζουν|κοστιζουν)\s+(?:βαθμο\s+|απο\s+|το\s+)?(\d+(?:\.\d+)?)/gu)].map((m) => [Number(m[1]), Number(m[2])]);
  if (many.length > 1 && /μεσ(?:ος|ο|η|ου|ης)\s+(?:ορο|τιμη|βαθμο|ορου)/.test(b0)) {
    const all = many.reduce((s, [n]) => s + n, 0), right = many.reduce((s, [n, v]) => s + n * v, 0) / all, plain = many.reduce((s, [, v]) => s + v, 0) / many.length;
    if (!close(right, plain, 1e-9)) for (const l of lines.slice(1)) if (close(ends(tight(l.t)), plain, 1e-6) && /\//.test(l.t) && /\+/.test(l.t)) put(l.i, ['Κάθε τιμή μετράει **όσες φορές εμφανίζεται**: $\\bar{x}=\\frac{ν_1x_1+ν_2x_2+\\dots}{ν}$.', 'Each value counts **as often as it appears**: $\\bar{x}=\\frac{n_1x_1+n_2x_2+\\dots}{n}$.']);
  }
  const y = new RegExp(String.raw`(?<!\p{L})[YΥyψ]=(${F})?·?[XΧxχ]\p{L}?([+-]\d+(?:[.,]\d+)?)`, 'u').exec(tight(q)), s = /(?:τυπικη\s+αποκλιση|(?<!\p{L})s\s*=)\s*(?:s\s*)?(?:=|ιση\s+με|ειναι)?\s*(\d+(?:[.,]\d+)?)/u.exec(b0);
  if (y && s) { const k = y[1] ? numberIn(y[1]) : 1, c = numberIn(y[2]), dev = numberIn(s[1]); for (const l of lines.slice(1)) if (/(?<!\p{L})s\p{L}*\d?'?=/u.test(tight(l.t)) && close(ends(tight(l.t)), k * dev + c, 1e-9) && !close(k * dev + c, Math.abs(k) * dev, 1e-9)) put(l.i, ['Ο σταθερός αριθμός που προστίθεται μετακινεί τις τιμές και **δεν αλλάζει** την τυπική απόκλιση: $s_y=|α|\\,s_x$.', 'A constant that is added shifts the values and **does not change** the standard deviation: $s_y=|a|\\,s_x$.']); }
}

/** f of the exercise: even or odd, the vertex of the parabola, the ends of an integral. */
function shapes({ q, b0, lines, put }: Page): void {
  const f = formulaOf(q, 'f') ?? formulaOf(q, 'g');
  if (!f) return;
  const xs = [0.4, 0.9, 1.7, 2.6], v = (x: number) => at(f, { x }), known = [...variablesIn(f)].every((z) => z === 'x');
  if (!known) return;
  const three = [0, 1, -1].map(v), c = three[0], a = (three[1] + three[2]) / 2 - c, b = (three[1] - three[2]) / 2, quad = Math.abs(a) > 1e-9 && [2.3, -3.1, 5.7].every((x) => close(v(x), a * x * x + b * x + c, 1e-7));
  const ab = /∫\s*(?:_|απο\s+|από\s+)?\s*\{?([-−]?\d+)\}?\s*(?:\^|εως|έως|μέχρι|to)\s*\{?([-−]?\d+)\}?/u.exec(q.replace(/[₀-₉]/g, (z) => `_${z.normalize('NFKC')}`).replace(/[⁰¹²³⁴-⁹]/g, (z, at0: number, all: string) => (/∫[^x]*$/.test(all.slice(0, at0)) ? `^${z.normalize('NFKC')}` : z)));
  for (const l of lines.slice(1)) {
    if (denied(l.b)) continue;
    const t = tight(l.t);
    if (/αρτι|περιττ/.test(b0)) {
      const odd = xs.map((x) => [v(-x), v(x)]).filter((z) => z.every(Number.isFinite));
      if (odd.length > 2) for (const [r, sign] of [[/[fg]\(-x\)=-[fg]\(x\)(?![\p{L}\d+·*/-])/u, -1], [/[fg]\(-x\)=[fg]\(x\)(?![\p{L}\d+·*/-])/u, 1]] as const) if (r.test(t) && !/πρεπει|ισχυει\s+οταν|ορισμ|αν\s/.test(l.b) && odd.some(([m, p]) => !close(m, sign * p, 1e-7))) put(l.i, sign < 0 ? ['Το $-f(x)$ αλλάζει το πρόσημο σε **όλους** τους όρους, και στον σταθερό. Συγκρίνετέ το πάλι με το $f(-x)$.', '$-f(x)$ changes the sign of **every** term, the constant too. Compare it with $f(-x)$ again.'] : ['Το $f(-x)$ δεν είναι ίδιο με το $f(x)$: συγκρίνετε έναν έναν τους όρους.', '$f(-x)$ is not the same as $f(x)$: compare them term by term.']);
    }
    if (quad && Math.abs(b) > 1e-9) { const top = -b / (2 * a), m = /(?<!\p{L})x\p{L}*0?=(?:-?[βb]\/\(?2[αa]\)?=)?([^=;,⇒]*\/[^=;,⇒]*(?:=[^=;,⇒]+)*)$/u.exec(t), w = m ? ends(`=${m[1]}`) : NaN; if (m && close(w, -top, 1e-9) && !close(v(w), 0, 1e-9)) put(l.i, ['Η κορυφή είναι στο $x=-\\frac{β}{2α}$: προσέξτε το πρόσημο του β.', 'The vertex is at $x=-\\frac{b}{2a}$: mind the sign of b.']); }
    if (ab) { const [p, r] = [numberIn(ab[1]), numberIn(ab[2])], m = new RegExp(String.raw`(?<!\p{L})F\((${F})\)-F\((${F})\)`, 'u').exec(t); if (m && p !== r && close(numberIn(m[1]), p, 1e-9) && close(numberIn(m[2]), r, 1e-9) && !/=-\[?\(?F/.test(t)) put(l.i, ['Πρώτα η τιμή στο **πάνω** άκρο: $\\int_α^β f(x)dx=F(β)-F(α)$.', 'First the value at the **upper** end: $\\int_a^b f(x)dx=F(b)-F(a)$.']); }
  }
}

/** Sums of progressions in letters, tan's period, reciprocals and squares of an inequality, a diameter that became a radius. */
function rules({ q, b0, lines, put }: Page): void {
  const T = tight(q);
  for (const [n, l] of lines.entries()) {
    if (!n || denied(l.b)) continue;
    const t = tight(l.t), say = (el: string, en: string) => put(l.i, [el, en]), was = tight(lines[n - 1].t);
    if (/προοδο|σειρ/.test(b0 + l.b)) {
      if (/S\p{L}?\d*=(?:ν|n|\d+)·?[[(]2·?[αa]1\+\((?:ν|n|\d+)-1\)·?ω[\])](?!\/2|·1\/2|·\(1\/2)/u.test(t) || /S\p{L}?\d*=(?:ν|n|\d+)·?\([αa]1\+[αa](?:ν|n|\d+)\)(?!\/2|·1\/2)/u.test(t)) say('Στο άθροισμα της αριθμητικής προόδου λείπει το ½: $S_ν=\\frac{ν}{2}[2α_1+(ν-1)ω]$.', 'The ½ is missing from the sum: $S_n=\\frac{n}{2}[2a_1+(n-1)d]$.');
      if (/S\p{L}?\d*=.*\(?λ\^?\{?(?:ν|n|\d+)\}?[-+]1\)?\)?\/\(?λ\+1|S\p{L}?\d*=.*\(?λ\^?\{?(?:ν|n|\d+)\}?\+1\)?\/\(?λ-1/u.test(t)) say('Για το άθροισμα της γεωμετρικής προόδου: $S_ν=α_1\\frac{λ^{ν}-1}{λ-1}$.', 'The sum of a geometric progression: $S_n=a_1\\frac{r^{n}-1}{r-1}$.');
    }
    // εφx = εφα has period π.
    if (/(?:εφ|tan|σφ|cot)\(?x/u.test(T) && /(?:εφ|tan|σφ|cot)/u.test(was + t) && !/(?:ημ|συν|sin|cos)\(?x/u.test(T + was) && /(?<!\p{L})x=2·?[κk]·?π[+-]/u.test(t)) say('Η εφαπτομένη έχει περίοδο **π**: $εφx=εφα\\Leftrightarrow x=κπ+α$. Με το 2κπ χάνονται οι μισές λύσεις.', 'The tangent has period **π**: $\\tan x=\\tan α\\Leftrightarrow x=kπ+α$. With 2kπ half of the solutions are lost.');
    // 0 < α < β and 1/α < 1/β.
    const lt = /(?<![\p{L}\d+*/·-])0<(\p{L})<(\p{L})(?![\p{L}\d])/u.exec(T), up = lt ? new RegExp(String.raw`(?<![-\d·*])1/${lt[1]}<1/${lt[2]}(?![\p{L}\d])|(?<![-\d·*])1/${lt[2]}>1/${lt[1]}(?![\p{L}\d])`, 'u') : null;
    if (up?.test(t)) say('Στους θετικούς αριθμούς ο μεγαλύτερος έχει τον **μικρότερο** αντίστροφο: $α<β\\Rightarrow\\frac1α>\\frac1β$.', 'Of two positive numbers the greater has the **smaller** reciprocal: $a<b\\Rightarrow\\frac1a>\\frac1b$.');
    const sq = /(?<![\p{L}\d+*/·-])(\p{L})<(\p{L})(?![\p{L}\d^])/u.exec(T);
    if (sq && !/θετικ|>\s*0|0\s*</.test(b0) && new RegExp(String.raw`(?<![-\d·*])${sq[1]}\^2<${sq[2]}\^2`, 'u').test(t) && /τετραγων/.test(l.b) && !/ψευδ|λαθος|αντιπαραδειγμ/.test(l.b)) say('Υψώνουμε μια ανισότητα στο τετράγωνο μόνο όταν και τα δύο μέλη είναι **θετικά**. Δοκιμάστε με αρνητικούς.', 'An inequality may be squared only when both sides are **positive**. Try negative numbers.');
    // The diameter taken as the radius.
    const dia = /διαμετρο/.test(b0) && /(?<!\p{L})(?:ρ|R|r)=(\d+(?:[.,]\d+)?)$/u.exec(t);
    if (dia && !/ακτιν/.test(b0) && new RegExp(String.raw`\((?:ΑΒ|AB|ΓΔ|ΒΓ)\)=(?:.*=)?${dia[1].replace(/[.,]/, '[.,]')}$`, 'u').test(was)) say('Αυτό είναι το μήκος της **διαμέτρου**. Η ακτίνα είναι η μισή.', 'This is the length of the **diameter**. The radius is half of it.');
    // ν > 24,75 and then ν = 24.
    const above = /(?<!\p{L})(\p{L})(>|≥|<|≤)([-]?\d+(?:[.,]\d+)?)$/u.exec(was), whole = above ? new RegExp(String.raw`(?<!\p{L})${above[1]}=(-?\d+)(?![\d.,/]|\p{L})`, 'u').exec(t) : null;
    if (above && whole && /μικροτερ|μεγαλυτερ|πρωτο|φυσικ|ακεραι|τουλαχιστον|ελαχιστ|μεγιστ/.test(l.b)) { const [k, lim] = [Number(whole[1]), numberIn(above[3])], ok = above[2] === '>' ? k > lim : above[2] === '≥' ? k >= lim : above[2] === '<' ? k < lim : k <= lim; if (!ok && Math.abs(k - lim) < 1.01) say(`Το ${k} δεν ικανοποιεί την ανίσωση $${above[1]}${above[2]}${above[3].replace(',', '{,}')}$ της προηγούμενης γραμμής.`, `${k} does not satisfy $${above[1]}${above[2]}${above[3]}$ of the line before.`); }
    // d² and d.
    if (/αποσταση/.test(b0) && /αποσταση/.test(l.b)) { const m = new RegExp(String.raw`αποσταση\s*(?:ειναι|=|d\s*=|ισουται\s+με)\s*(?:η\s+)?(\d+(?:[.,/]\d+)?)(?![\d√])`, 'u').exec(l.b), sq2 = lines.slice(1, n).find((z) => /d\^?2|αποστασ\p{L}*[^.;]*τετραγων|τετραγων\p{L}*[^.;]*αποστασ|\(ΑΜ\)\^2|\(AM\)\^2|ΑΜ\^2|AM\^2/u.test(tight(z.t) + z.b)); if (m && sq2 && close(ends(was), numberIn(m[1]), 1e-9) && !close(numberIn(m[1]), 1, 1e-9)) say('Αυτή είναι η τιμή του **τετραγώνου** της απόστασης. Χρειάζεται ακόμη η τετραγωνική ρίζα.', 'This is the value of the **square** of the distance. The square root is still needed.'); }
    // Two events with something in common, told in words.
    const common = /(?:και\s+τα\s+δυο|και\s+τις\s+δυο|και\s+οι\s+δυο|και\s+στα\s+δυο)[^.;\d]*(\d+[.,]\d+|\d+\s*%)/.exec(b0);
    if (common && /πιθανοτητα/.test(b0) && /Ρ\((.)∪(.)\)=Ρ\((?:\1|\2)\)\+Ρ\((?:\1|\2)\)(?![-+])/u.test(greek(t).replace(/[UV]/g, '∪'))) say('Τα δύο ενδεχόμενα έχουν κοινά αποτελέσματα, και στο άθροισμα μετρήθηκαν δύο φορές: $P(A\\cup B)=P(A)+P(B)-P(A\\cap B)$.', 'The two events have outcomes in common, and the sum counts them twice: $P(A\\cup B)=P(A)+P(B)-P(A\\cap B)$.');
    // Two secants from a point outside.
    if (/τεμνουσ/.test(b0) && /(?<!\p{L})ΡΑ·ΑΒ=ΡΓ·ΓΔ/u.test(greek(t))) say('Στο θεώρημα των τεμνουσών μετρούν **ολόκληρα** τα τμήματα από το Ρ: $ΡΑ\\cdot ΡΒ=ΡΓ\\cdot ΡΔ$.', 'The theorem takes the **whole** segments from P: $PA\\cdot PB=PC\\cdot PD$.');
    // The domain of the composition is found from both functions.
    if (/συνθεσ|∘|fog|gof/.test(b0 + q) && /πολυωνυμικη/.test(l.b) && /ολο\s+το\s+r|(?<!\p{L})r(?!\p{L})|ℝ/u.test(l.b) && /√|ln|log|\/|sqrt/.test(q)) say('Το πεδίο ορισμού της σύνθεσης βρίσκεται **πριν** από τις πράξεις: $x\\in D_g$ και $g(x)\\in D_f$. Ο τελικός τύπος δεν το δείχνει.', 'The domain of the composition is found **before** the simplification: $x\\in D_g$ and $g(x)\\in D_f$. The final formula does not show it.');
  }
}

/** ln(x−1) < ln5 and «x στο (−∞, 6)»: the last line forgets where the logarithm lives. */
function domain({ q, b0, lines, put }: Page): void {
  if (!/ανισωσ/.test(b0)) return;
  const l = lines[lines.length - 1], m = /\(-∞,(-?\d+(?:[.,/]\d+)?)[)\]]$/u.exec(tight(l.t).replace(/[.;]+$/, '')), inner = [...tight(q).matchAll(/(?:ln|log)\(([^()]*x[^()]*)\)/gu)].map((z) => attempt(() => parse(z[1])));
  if (!m || !inner.length || denied(l.b) || lines.slice(1).some((z) => /περιορισμ|πρεπει|οριζεται/.test(z.b))) return;
  const top = numberIn(m[1]);
  if (inner.some((n) => n && [1, 10, 100, 1000].some((k) => at(n, { x: top - k }) <= 0))) put(l.i, ['Ο λογάριθμος υπάρχει μόνο για **θετικό** αριθμό. Κρατήστε τις λύσεις που ανήκουν και στο πεδίο ορισμού.', 'A logarithm exists only of a **positive** number. Keep the solutions that are also in the domain.']);
}

export function missteps(p: Page): void {
  for (const rule of [slopes, vectors, averages, shapes, rules, domain]) attempt(() => rule(p));
}
