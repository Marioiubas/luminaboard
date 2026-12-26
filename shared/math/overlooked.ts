import type { Page } from './claims';
import { variablesIn } from './equivalence';
import type { Tools } from './fair';
import { bare, close, numberIn, parse, type Say } from './lines';
import type { StepCheck, StepLine } from './steps';
import { at, attempt, differ, whereOf, type Where } from './truth';

/**
 * What is overlooked when every sum is right: the sign a root or an angle has where the exercise puts it, the second
 * angle with the same sine, a zero of f' where nothing turns, a value turned away for no reason, or kept for none.
 */
const NUM = String.raw`-?\d+(?:[./]\d+)?`;
const TRIG = String.raw`(ημ|συν|εφ|σφ|\\?sin|\\?cos|\\?tan|\\?cot)`;
const FN: Record<string, (x: number) => number> = { ημ: Math.sin, sin: Math.sin, συν: Math.cos, cos: Math.cos, εφ: Math.tan, tan: Math.tan, σφ: (x) => 1 / Math.tan(x), cot: (x) => 1 / Math.tan(x) };
const fn = (s: string) => FN[s.replace('\\', '')];
const roots = (s: string) => s.replace(/ρ[ίι]ζα\s*(?=[(\d])/gu, '√');
/** A bound of an angle, in radians. */
const angle = (s: string) => { const d = /^\s*(-?\d+)\s*(?:°|\^\s*\{?\\?circ\}?|μοιρ\p{L}*)\s*$/u.exec(s); return d ? Number(d[1]) * Math.PI / 180 : numberIn(s.trim()); };

/** «Αφού x < 5, είναι |x − 5| = x − 5». */
function half({ q, lines, put }: Page): void {
  const range = [...q.matchAll(new RegExp(String.raw`(${NUM})\s*(<=?|≤)\s*([a-zα-ω])\s*(<=?|≤)\s*(${NUM})`, 'gu'))];
  for (const l of lines.slice(1)) for (const m of roots(l.t).matchAll(new RegExp(String.raw`(?:αφο[ύυ]|επειδ[ήη]|για|[όο]ταν|αν|since|for|if)\s+(?:(${NUM})\s*(?:<=?|≤)\s*)?([a-zα-ω])\s*(?:(<=?|>=?|≤|≥)\s*(${NUM}))?\s*[,:]?\s*(?:ε[ίι]ναι|[έε]χουμε|τ[όο]τε|ισχ[ύυ]ει|[άα]ρα)?\s*(?:και\s+)?\|([^|]+)\|\s*=\s*([^=|⇔,;]+?)\s*(?:[.,;⇔]|$)`, 'giu'))) {
    const [a, b] = [parse(m[5]), parse(m[6])], v = m[2];
    if (!a || !b || !m[1] && !m[4] || [...variablesIn(b, variablesIn(a))].join() !== v) continue;
    const lo = m[1] ? numberIn(m[1]) : /^[>≥]/.test(m[3] ?? '') ? numberIn(m[4]) : -Infinity, hi = m[4] && /^[<≤]/.test(m[3] ?? '') ? numberIn(m[4]) : Infinity;
    const r = range.find((z) => z[3] === v), [p, s] = [Math.max(lo, r ? numberIn(r[1]) : -Infinity), Math.min(hi, r ? numberIn(r[5]) : Infinity)];
    if (!(p < s)) continue;
    const [from, to] = [Number.isFinite(p) ? p : s - 6, Number.isFinite(s) ? s : p + 6], xs = [0.07, 0.21, 0.43, 0.62, 0.81, 0.94].map((k) => from + k * (to - from));
    if (xs.every((x) => { const [u, w] = [at(a, { [v]: x }), at(b, { [v]: x })]; return Number.isFinite(u) && Number.isFinite(w) && Math.abs(u) > 1e-9 && close(u, w, 1e-9) && u < 0; })) put(l.i, [`Εδώ το $${m[5].trim()}$ είναι **αρνητικό**, άρα $|${m[5].trim()}|=-(${m[5].trim()})$: η απόλυτη τιμή δεν βγαίνει ποτέ αρνητική.`, `Here $${m[5].trim()}$ is **negative**, so $|${m[5].trim()}|=-(${m[5].trim()})$: an absolute value never comes out negative.`]);
  }
}

/** √(9x² + 1) = x√(9 + 1/x²), where x goes to −∞ or to 0 from both sides. */
function root({ q, lines, put }: Page): void {
  const to = [...q.matchAll(/LIM«\s*([^»]*)»|x\s*(?:→|->)\s*(-?\s*(?:∞|[oο]{2}|[\d./]+)[⁺⁻]?)/gu)].map((m) => (m[1] ?? m[2]).trim());
  if (to.length !== 1 || !/^-\s*(?:∞|[oο]{2})$|^0$/u.test(to[0])) return;
  let last: string | null = null;
  for (const l of lines.slice(1)) {
    const clear = /x\s*(?:<|>)\s*0|\|\s*x\s*\|/.test(l.t);
    for (const [k, part] of roots(l.t).split(/⇔|[:;]|,\s|(?<![\p{L}\\])(?!sqrt)\p{L}{4,}|\.\s*$/u).entries()) {
      const sides = part.split('=').map((s) => s.trim());
      if (!k && !sides[0] && last) sides[0] = last;
      for (let j = 1; j < sides.length; j++) {
        const [a, b] = [sides[j - 1], sides[j]].map((s) => (/√|sqrt/.test(s) && !/LIM|lim/.test(s) ? parse(s) : null));
        if (!a || !b || clear || [...variablesIn(b, variablesIn(a))].join() !== 'x') continue;
        const xs = [0.4, 1.3, 2.7, 4.9], same = (s: number, by: number) => xs.every((x) => { const [u, w] = [at(a, { x: s * x }), at(b, { x: s * x })]; return Number.isFinite(u) && Math.abs(u) > 1e-9 && close(u, by * w, 1e-9); });
        if (same(1, 1) && same(-1, -1)) put(l.i, ['Είναι $\\sqrt{x^2}=|x|$, όχι $x$. Για $x<0$ βγαίνει $-x$, και εδώ το x παίρνει αρνητικές τιμές.', '$\\sqrt{x^2}=|x|$, not $x$. For $x<0$ it is $-x$, and here x takes negative values.']);
      }
      if (sides[sides.length - 1]) last = sides[sides.length - 1];
    }
  }
}

/** π < α < 3π/2 and συνα = 12/13. */
function quarter({ q, lines, put }: Page): void {
  const s = q, E = String.raw`(-?[\d./()π\\{}a-z*]*(?:π|\d°?)[\d./(){}]*)`;
  const m = new RegExp(String.raw`${E}\s*(?:<=?|≤)\s*([αβθφωxt])\s*(?:<=?|≤)\s*${E}`, 'u').exec(s) ?? new RegExp(String.raw`([αβθφωxt])\s*∈\s*[(\[]\s*${E}\s*[,;]\s*${E}\s*[)\]]`, 'u').exec(s);
  if (!m) return;
  const end = (t: string) => angle(t.replace(/\.$/, '')), [v, lo, hi] = m[0].includes('∈') ? [m[1], end(m[2]), end(m[3])] : [m[2], end(m[1]), end(m[3])];
  if (!(lo < hi) || hi - lo > Math.PI / 2 + 1e-6) return;
  for (const l of lines.slice(1)) for (const c of l.t.split(/⇔|[;:]|,\s|(?<![\p{L}\\])(?!ημ|συν|εφ|σφ|sin|cos|tan)\p{L}{4,}|\s(?:και|and|άρα|αρα)\s/u)) {
    const g = new RegExp(String.raw`^\s*(?:(?:[ΆΑάα]ρα|[Οο]πότε|με|[Ss]o)\s+)*${TRIG}\s*\(?\s*${v}\s*\)?\s*=(.+)$`, 'u').exec(c.trim().replace(/[.,;]$/, ''));
    if (!g || /±|(?<!\p{L})ή(?!\p{L})/u.test(l.t)) continue;
    const f = fn(g[1]), signs = [0.1, 0.3, 0.5, 0.7, 0.9].map((k) => Math.sign(f(lo + k * (hi - lo)))), is = numberIn(roots(g[2].split('=').pop()!));
    if (!Number.isFinite(is) || Math.abs(is) < 1e-9 || signs.some((z) => z !== signs[0]) || Math.sign(is) === signs[0]) continue;
    const plus = signs[0] > 0;
    put(l.i, [`Στο διάστημα που δίνει η άσκηση αυτός ο αριθμός είναι **${plus ? 'θετικός' : 'αρνητικός'}**: δείτε σε ποιο τεταρτημόριο βρίσκεται η γωνία και διαλέξτε το πρόσημο της ρίζας.`, `On the interval of the exercise this number is **${plus ? 'positive' : 'negative'}**: see in which quadrant the angle lies and choose the sign of the root.`]);
  }
}

/** «Να βρείτε κ > 0 …» and the answer «κ = 2 και κ = −5». */
function kept({ q, lines, put }: Page): void {
  const m = /(?:βρε[ίι]τε|βρε[ίι]|βρεθε[ίι]|find)\s+(?:το(?:ν)?\s+|τα\s+|the\s+)?(?:πραγματικ\S+\s+|αριθμ\S+\s+)*([a-zα-ω])\s*([<>])\s*0(?![\d.,/])/iu.exec(q);
  if (!m || lines.length < 2) return;
  const l = lines[lines.length - 1], v = m[1], one = String.raw`${v}\s*=\s*(${NUM})`;
  const g = new RegExp(String.raw`(?:^|[^\p{L}\d=+*/^)-]\s*)${one}\s*(?:και|ή|η|and|or|,)\s*${one}\s*\.?\s*$`, 'u').exec(l.t.replace(/−/g, '-'));
  if (!g || /απορρ|δεκτ|δεν\s|μ[όο]νο|κρατ|reject|only|accept/iu.test(l.t)) return;
  const bad = [g[1], g[2]].map(numberIn).filter((x) => Number.isFinite(x) && (m[2] === '>' ? x <= 0 : x >= 0));
  if (bad.length === 1) put(l.i, [`Η άσκηση ζητά $${v}${m[2]}0$: η τιμή $${v}=${bad[0]}$ απορρίπτεται.`, `The exercise asks for $${v}${m[2]}0$: the value $${v}=${bad[0]}$ is rejected.`]);
}

/** ημΑ = √3/2 in a triangle, «άρα Α = 60°»: 120° as well, where all the values are asked. */
function twin({ q, b0, lines, all, put }: Page): void {
  if (!/τριγων/.test(b0) || !/δυνατ|τις\s+τιμες|ποιες/.test(b0) || /οξει|αμβλει|οξυγων|αμβλυγων|(?<!\p{L})ή(?!\p{L})/u.test(bare(q) + '\n' + bare(lines.slice(1).map((l) => l.t).join('\n')) + (/\sή\s/.test(all) ? ' ή ' : ''))) return;
  for (const l of lines.slice(1)) {
    const m = /(?<!\p{L})([ΑΒΓABC])\s*=\s*(\d+)\s*(?:°|\^)/u.exec(l.t) ?? /(?<!\p{L})([ΑΒΓABC])\s*=\s*\(\s*(\d+)\s*\*?\s*π\s*\/\s*180\s*\)/u.exec(l.t), a = m ? Number(m[2]) : NaN;
    if (!m || !(a > 0 && a < 180) || a === 90 || all.includes(String(180 - a))) continue;
    const from = lines.slice(1, l.i + 1).some((z) => new RegExp(String.raw`(?:ημ|\\?sin)\s*\(?\s*${m[1]}\s*\)?\s*=[^<>]*\d`, 'u').test(z.t)), by = lines.slice(1, l.i + 1).some((z) => new RegExp(String.raw`(?:συν|\\?cos)\s*\(?\s*${m[1]}`, 'u').test(z.t));
    if (from && !by) put(l.i, [`Σε τρίγωνο το ίδιο ημίτονο έχουν **δύο** γωνίες: $${a}°$ και $180°-${a}°=${180 - a}°$. Εξετάστε και τη δεύτερη.`, `In a triangle **two** angles have the same sine: $${a}°$ and $180°-${a}°=${180 - a}°$. Look at the second one too.`]);
  }
}

/** «Τοπικά ακρότατα στα x = 0 και x = 3», where f' keeps its sign at 0. */
function turn({ q, lines, fx, put }: Page): void {
  if (!fx || [...variablesIn(fx)].join() !== 'x' || /\|/.test(q)) return;
  const f = (x: number) => at(fx, { x }), d = (x: number) => (f(x + 1e-5) - f(x - 1e-5)) / 2e-5;
  for (const l of lines.slice(1)) {
    if (!/(?:παρουσιαζ|εχει|εχουμε|ειναι|εμφανιζ|has).*(?:ακροτατ|τοπικο\s+(?:μεγιστο|ελαχιστο)|extrem|local)/u.test(l.b) || /(?<!\p{L})(?:δεν|οχι|πιθαν\p{L}*|υποψηφι\p{L}*|αν|not|ισως|ελεγχ\p{L}*|κρισιμ\p{L}*)(?!\p{L})/u.test(l.b)) continue;
    const tail = /(?<!\p{L})(?:στο|στα|στη\s+θ[έε]ση|στις\s+θ[έε]σεις|για|at)\s+((?:x(?:_?[\d])?\s*=\s*)?-?\d.*)$/iu.exec(l.t)?.[1] ?? '';
    for (const m of tail.matchAll(new RegExp(String.raw`(?:^|και\s+|,\s*|and\s+)(?:το\s+|στο\s+)?(?:x(?:_?\d)?\s*=\s*)?(${NUM})(?![\d./*(^\p{L}])`, 'gu'))) {
      const x = numberIn(m[1]), vs = [0.03, 0.1, 0.25].flatMap((h) => [d(x - h), d(x + h)]);
      if (vs.every(Number.isFinite) && vs.every((v) => v * vs[0] > 0 && Math.abs(v) > 1e-6)) put(l.i, [`Δεν φτάνει το $f'(x_0)=0$: η $f'$ πρέπει και να **αλλάζει πρόσημο**. Στο $x=${m[1]}$ κρατά το ίδιο πρόσημο, άρα εκεί δεν υπάρχει ακρότατο.`, `$f'(x_0)=0$ is not enough: $f'$ must also **change sign**. At $x=${m[1]}$ it keeps the same sign, so there is no extremum there.`]);
    }
  }
}

/** συν(α + β) = συνα·συνβ + ημα·ημβ. */
function added({ lines, put }: Page): void {
  const L = String.raw`\(?\s*([αβθφωxyab])\s*\)?`;
  const re = new RegExp(String.raw`${TRIG}\s*\(\s*([αβθφωxyab])\s*([-+])\s*([αβθφωxyab])\s*\)\s*=\s*${TRIG}\s*${L}\s*\*?\s*${TRIG}\s*${L}\s*([-+])\s*${TRIG}\s*${L}\s*\*?\s*${TRIG}\s*${L}\s*(?=$|[.,;=⇔])`, 'u');
  for (const l of lines.slice(1)) {
    const m = re.exec(l.t);
    if (!m || /(?<!\p{L})(?:αν|εστω|δεν|οχι|if)(?!\p{L})/u.test(l.b) || ![m[6], m[8], m[11], m[13]].every((z) => z === m[2] || z === m[4])) continue;
    const off = [[0.4, 0.9], [1.1, 0.3], [2.2, 0.7]].every(([p, r]) => { const v = (z: string) => (z === m[2] ? p : r); return Math.abs(fn(m[1])(m[3] === '+' ? p + r : p - r) - (fn(m[5])(v(m[6])) * fn(m[7])(v(m[8])) + (m[9] === '+' ? 1 : -1) * fn(m[10])(v(m[11])) * fn(m[12])(v(m[13])))) > 1e-6; });
    if (off) put(l.i, ['Ο τύπος δεν είναι αυτός: $\\sin(α\\pm β)=\\sin α\\cos β\\pm\\cos α\\sin β$, ενώ στο συνημίτονο το πρόσημο αλλάζει: $\\cos(α\\pm β)=\\cos α\\cos β\\mp\\sin α\\sin β$.', 'This is not the formula: $\\sin(a\\pm b)=\\sin a\\cos b\\pm\\cos a\\sin b$, while in the cosine the sign turns: $\\cos(a\\pm b)=\\cos a\\cos b\\mp\\sin a\\sin b$.']);
  }
}

/** f'(ξ) > 0 at one point, «άρα η f είναι γνησίως αύξουσα». */
function onePoint({ lines, put }: Page): void {
  for (const l of lines.slice(1)) if (/f\s*['′’΄´]\s*\(\s*(?:ξ|x_?0)(?:_?\d)?\s*\)\s*(?:=[^<>,]*)?[<>]\s*0\s*[^<>=]*?(?:αρα|οποτε|επομενως|so)(?!\p{L})[^<>=]*(?:αυξουσα|φθινουσα|increasing|decreasing)/u.test(l.b) && !/καθε|τυχαι|δεν\s|αν\s/.test(l.b)) put(l.i, ['Το πρόσημο της $f\'$ σε **ένα** σημείο δεν δίνει μονοτονία: χρειάζεται $f\'(x)>0$ (ή $<0$) σε **κάθε** x του διαστήματος.', 'The sign of $f\'$ at **one** point gives no monotonicity: $f\'(x)>0$ (or $<0$) must hold at **every** x of the interval.']);
}

/** «Η γ = 1 απορρίπτεται, γιατί δεν ισχύει η τριγωνική ανισότητα», when it does. */
function sides({ q, lines, put }: Page): void {
  const s = roots(q), own = new Map<string, number>();
  for (const m of s.matchAll(/(?<![\p{L}\d])([αβγabc])\s*=\s*(√\s*\(?\d+\)?|\\sqrt\s*\{?\d+\}?|\d+(?:[.,/]\d+)?\s*(?:√\s*\(?\d+\)?)?)(?![\d\p{L}(])/gu)) { const v = numberIn(m[2]); if (v > 0) own.set(m[1], v); }
  if (own.size !== 2) return;
  for (const l of lines.slice(1)) {
    const m = /τριγωνικη\p{L}*\s+ανισοτητα/u.test(l.b) && /απορρ|δεν\s+(?:ισχυει|ικανοποι)/.test(l.b) ? /(?<![\p{L}\d])([αβγabc])\s*=\s*(√?\d+(?:[.,/]\d+)?)(?![\d\p{L}(^])/u.exec(l.t) : null, v = m ? numberIn(m[2]) : NaN;
    if (!m || own.has(m[1]) || !(v > 0)) continue;
    const [a, b, c] = [...own.values(), v].sort((x, y) => x - y);
    if (a + b > c + 1e-9) put(l.i, ['Η τριγωνική ανισότητα **ισχύει** και με αυτή την τιμή: δεν υπάρχει λόγος να απορριφθεί.', 'The triangle inequality **does hold** with this value too: there is no reason to reject it.']);
  }
}

/** The tangents to x² + y² = 9 from (3, 1): x = 3 is one of them, and it has no slope. */
function wall({ q, b0, all, lines, put }: Page): void {
  if (!/εφαπτομενες|tangents/.test(b0) || /κατακορυφ|vertical|οριζεται\s+(?:ο\s+)?συντελεστης/.test(bare(all))) return;
  const s = q.replace(/²/g, '^2').replace(/\s/g, ''), P = new RegExp(String.raw`(?<!\p{L})\p{Lu}\s*\(\s*(${NUM})\s*[,;]\s*(${NUM})\s*\)`, 'u').exec(q), c = /(?:x\^2|\(x([-+][\d.]+)\)\^2)\+(?:y\^2|\(y([-+][\d.]+)\)\^2)=(\d+(?:\.\d+)?)/u.exec(s);
  if (!P || !c) return;
  const [p, x0, r] = [numberIn(P[1]), -Number(c[1] ?? 0), Math.sqrt(Number(c[3]))];
  if (!close(Math.abs(p - x0), r, 1e-9) || new RegExp(String.raw`(?<!\p{L})x\s*=\s*${P[1]}(?![\d./])`, 'u').test(all)) return;
  const l = lines.slice(1).find((z) => /(?<!\p{L})[λm]\s*\*?\s*\(?\s*x|λx/u.test(z.t));
  if (l) put(l.i, [`Λείπει μία ευθεία: η μορφή $y-y_1=λ(x-x_1)$ δεν δίνει την **κατακόρυφη** $x=${P[1]}$, που δεν έχει συντελεστή διεύθυνσης. Εδώ εφάπτεται κι αυτή στον κύκλο.`, `One line is missing: $y-y_1=m(x-x_1)$ does not give the **vertical** one $x=${P[1]}$, which has no slope. Here it touches the circle too.`]);
}

/** «Στο έδαφος τις στιγμές t = 6 και t = −2», after the launch at t = 0. */
function before({ q, b0, lines, put }: Page): void {
  if (!/(?<!\p{L})t(?!\p{L})/u.test(q) || !/(?:στιγμη|χρονικη)|t\s*(?:≥|>=?)\s*0|t\s*=\s*0/.test(b0)) return;
  const l = lines[lines.length - 1];
  if (l.i && /(?<!\p{L})t(?:_?\d)?\s*=\s*-\s*\d/u.test(l.t) && !/απορρ|δεκτ|δεν\s|αρνητικ|reject|οχι\s/.test(l.b) && /στιγμ|χρον|αρα|time/.test(l.b)) put(l.i, ['Ο χρόνος μετράει από το $t=0$: η αρνητική τιμή απορρίπτεται.', 'Time is counted from $t=0$: the negative value is rejected.']);
}

/** «Είναι θετικό για κάθε x αν και μόνο αν Δ < 0», with a letter in front of x². */
function definite({ q, lines, put }: Page): void {
  const m = /([κλμαβ])\s*\)?\s*\*?\s*x\s*\^\s*\{?\(?\s*2[^<>=]*(<|>)=?\s*0/u.exec(q);
  if (!m || !/για\s+καθε|για\s+ολα/.test(bare(q)) || lines.slice(1).some((l) => /[κλμαβ][^<>=Δ]{0,8}[<>]=?\s*0/u.test(l.t.replace(/(?:Δ|\\Delta)[^<>=]*[<>]=?\s*0/g, ' ')) || /συντελεστ|προσημο|αρνητικ/.test(l.b))) return;
  const l = lines.slice(1).find((z) => /(?:Δ|\\Delta)\s*<=?\s*0/.test(z.t));
  if (l) put(l.i, [`Το $Δ<0$ δεν αρκεί: δίνει σταθερό πρόσημο, το πρόσημο του συντελεστή του $x^2$. Πρέπει και αυτός να είναι **${m[2] === '>' ? 'θετικός' : 'αρνητικός'}**.`, `$Δ<0$ is not enough: it gives a constant sign, that of the coefficient of $x^2$, which must also be **${m[2] === '>' ? 'positive' : 'negative'}**.`]);
}

/** «2x = κπ + π/4», «x = κπ + π/8»: every term is divided. */
function family({ lines, put }: Page): void {
  const value = (s: string, k: number) => numberIn(s.replace(/([κkνn])\s*\*?\s*π/gu, `(${k})*π`).replace(/\s/g, ''));
  let from: { by: number; s: string } | null = null;
  for (const l of lines.slice(1)) {
    const own = l.t.split(/,|(?<!\p{L})(?:με|όπου|οπου|where)(?!\p{L})/u)[0].replace(/^\s*(?:άρα|αρα|οπότε|δηλαδή|so)\s+/iu, ''), m = /^\s*(\d+)?\s*\*?\s*x\s*=\s*([^=±⇔]*[κkνn]\s*\*?\s*π[^=±⇔]*?)\s*\.?\s*$/u.exec(own);
    if (!m || /(?<!\p{L})ή(?!\p{L})/u.test(l.t)) { from = null; continue; }
    if (m[1]) { from = { by: Number(m[1]), s: m[2] }; continue; }
    if (from) {
      const [a, b] = [0, 1].map((k) => [value(from!.s, k) / from!.by, value(m[2], k)]);
      if ([...a, ...b].every(Number.isFinite) && (!close(a[0], a[1], 1e-9) || !close(b[0], b[1], 1e-9))) put(l.i, [`Διαιρούνται με το ${from.by} **όλοι** οι όροι, και το $κπ$.`, `**Every** term is divided by ${from.by}, $κπ$ too.`]);
    }
    from = null;
  }
}

/** Horner on 2x³ − 5x + 6 with 2, −5, 6: the 0 of x² is missing. */
function horner({ q, all, lines, put }: Page): void {
  if (!/horner|χορνερ/i.test(bare(all))) return;
  const p = /\p{Lu}\s*\(\s*x\s*\)\s*=\s*([-+\d\s.*x^{}()]+)/u.exec(q)?.[1] ?? '', n = p.trim() ? parse(p.trim()) : null;
  if (!n || /\)\s*[\d(x^]/.test(p)) return;
  const by = Math.max(0, ...[...p.matchAll(/x\s*\^\s*\{?\(?\s*(\d+)/g)].map((m) => Number(m[1])));
  for (const l of lines.slice(1)) {
    const m = /συντελεστ[^:\d]{0,40}:?\s*([-−+\d.,;|\s]+)$/u.exec(l.t), xs = m ? m[1].replace(/\.\s*$/, '').split(/\s*[,;|]\s*|\s+/).filter(Boolean) : [];
    if (by > 1 && xs.length > 1 && xs.length < by + 1 && xs.every((x) => /^[-−+]?\d+(?:\.\d+)?$/.test(x))) put(l.i, [`Ο βαθμός είναι ${by}, άρα χρειάζονται **${by + 1}** συντελεστές: για τη δύναμη που λείπει γράφουμε **0**.`, `The degree is ${by}, so **${by + 1}** coefficients are needed: a **0** stands for each missing power.`]);
  }
}

/** |α + β|² = |α|² + |β|², for vectors that are not at right angles. */
function pythagoras({ q, b0, lines, put }: Page): void {
  const flat = (s: string) => s.replace(/\\(?:vec|overrightarrow|mathbf|left|right)(?![a-z])/g, '').replace(/\\cdot/g, '*').replace(/[{}\s→]|\u20d7/gu, '').replace(/·/g, '*').replace(/²/g, '^2'), s = flat(q);
  const [, u, v] = /([a-zα-ω])\*?([a-zα-ω])=-?(?!0(?![.,\d]))[\d√(\\]/u.exec(s) ?? [];
  if (!u || u === v || /καθετ|ορθογων/.test(b0)) return;
  const wrong = new RegExp(String.raw`\|(?:${u}[-+]${v}|${v}[-+]${u})\|\^2=\|[${u}${v}]\|\^2\+\|[${u}${v}]\|\^2(?![-+*])`, 'u');
  for (const l of lines.slice(1)) if (wrong.test(flat(l.t))) put(l.i, [`Λείπει ο όρος με το εσωτερικό γινόμενο: $|\\vec ${u}\\pm\\vec ${v}|^2=|\\vec ${u}|^2\\pm2\\,\\vec ${u}\\cdot\\vec ${v}+|\\vec ${v}|^2$.`, `The term with the scalar product is missing: $|\\vec ${u}\\pm\\vec ${v}|^2=|\\vec ${u}|^2\\pm2\\,\\vec ${u}\\cdot\\vec ${v}+|\\vec ${v}|^2$.`]);
}

/** α₁₀ + … + α₂₀ = S₂₀ − S₁₀: the tenth term went too. */
function slice({ lines, put }: Page): void {
  for (const l of lines.slice(1)) {
    const m = /[αa]_?\{?(\d+)\}?\s*\+[^=]*[αa]_?\{?(\d+)\}?\s*=\s*[SΣ]_?\{?(\d+)\}?\s*[-−]\s*[SΣ]_?\{?(\d+)/u.exec(l.t);
    if (m && Number(m[1]) > 1 && m[2] === m[3] && m[1] === m[4]) put(l.i, [`Το $S_{${m[4]}}$ περιέχει και τον $α_{${m[1]}}$, που ανήκει στο άθροισμα: αφαιρούμε το $S_{${Number(m[1]) - 1}}$.`, `$S_{${m[4]}}$ holds $a_{${m[1]}}$ too, which belongs to the sum: take away $S_{${Number(m[1]) - 1}}$.`]);
  }
}

export function overlooked(p: Page): void {
  for (const f of [half, root, quarter, kept, twin, turn, added, onePoint, sides, wall, before, definite, family, horner, pythagoras, slice]) try { f(p); } catch { /* what cannot be read is not judged */ }
}

const WORD = String.raw`(?:οι\s+)?(?:(?:δεκτ[έε]ς\s+)?(?:λ[ύυ]σεις|ρ[ίι]ζες)|δ[ύυ]ο\s+λ[ύυ]σεις|solutions|roots)`;
const LIST = new RegExp(String.raw`(?<!\p{L})${WORD}(?!\p{L})`, 'iu'), VALUE = /^[-−]?\s*(?:\d*\s*π(?:\s*\/\s*\d+)?|\d+(?:[.,/]\d+)?)$/u;
/** «Οι λύσεις είναι 0, π/2 και 3π/2»: the numbers, or none when anything else is said there. */
function listed(t: string): number[] {
  const m = LIST.exec(t);
  if (!m) return [];
  const all = t.slice(m.index + m[0].length).replace(/^\s*(?:της\s+εξ[ίι]σωσης)?\s*(?:ε[ίι]ναι|are)?\s*(?:οι|τα|το)?\s*[:,]?/iu, '').replace(/\.\s*$/, '').split(/\s+(?:και|ή|or|and)\s+|,\s+|\s,/iu).map((s) => s.trim().replace(/^(?:το|η|x\s*=)\s*/iu, '')).filter(Boolean);
  return all.every((s) => VALUE.test(s)) ? all.map((s) => numberIn(s.replace(/\s/g, '').replace('−', '-').replace(',', '.'))) : [];
}
/** The answer in words, and a line that solves «x(x² − 4) = 0 → x = 0 ή x = 2» on the side: held against the equation. */
export function answers(check: StepCheck, text: string, { read, tidy, lang }: Tools): StepCheck {
  const rows = text.split('\n').map(tidy), start = check.lines.find((l) => l.status === 'start'), L = (s: Say) => s[lang === 'el' ? 0 : 1];
  const setOf = (t: string, letter = 'x'): Where | null => { const r = read(t); return r?.any.length ? attempt(() => whereOf(r.any, letter)) : null; };
  const one = (t: string): boolean => { const c = read(t)?.any ?? []; return c.length > 0 && c.every((k) => k.sides.every((s) => { const n = parse(s); return Boolean(n) && [...variablesIn(n!)].every((v) => v === 'x'); })) && c.some((k) => k.sides.some((s) => s.includes('x'))); };
  /** The exercise without «στο [0, 2π)» and «για x ≠ 0». */
  const task = (start?.text ?? '').replace(/\s*,?\s+(?:στο(?:\s+δι[άα]στημα)?\s*\$?\s*[[(]|για\s+(?:κ[άα]θε\s+)?\$?\s*x\s*(?:≠|\\ne|∈|\\in)).*$/u, '');
  let line = 0, say: Say | null = null;
  const put = (i: number, s: Say) => { if ((!say || i < line) && (check.first === null || i < check.first)) { line = i; say = s; } };
  const truth = start?.line === 1 && one(task) && (read(task)?.any ?? []).every((c) => c.rels.every((r) => r === '=')) ? setOf(task) : null;
  if (truth && rows.length > 2) {
    const k = rows.length, last = rows[k - 1], xs = listed(last);
    if (xs.length > 1 && xs.every(Number.isFinite) && !/απορρ|δεν\s|εκτ[όο]ς/iu.test(last) && xs.some((x) => truth.at(x)) && xs.some((x) => !truth.at(x))) { const bad = xs.find((x) => !truth.at(x))!, name = Math.abs(bad / Math.PI) > 1e-9 && close(bad * 12 / Math.PI, Math.round(bad * 12 / Math.PI), 1e-9) ? `${+(bad / Math.PI).toFixed(4)}π` : `${+bad.toFixed(4)}`; put(k, [`Η τιμή $x=${name}$ δεν επαληθεύει την αρχική εξίσωση και πρέπει να απορριφθεί.`, `The value $x=${name}$ does not satisfy the original equation and must be rejected.`]); }
  }
  // ln x² = 2 ln x, and the negative solution is gone.
  if (truth && !truth.wavy && truth.edges.some((x) => x < 0 && truth.at(x)) && !/x\s*>\s*0|\|\s*x\s*\|/.test(rows.join('\n'))) for (const [i, t] of rows.entries()) if (i && /(?:ln|log(?:_\{?\d+\}?)?)\s*\(?\s*x\s*(?:\^\s*\{?\s*[246]\s*\}?|²|⁴|⁶)\s*\)?\s*=\s*[246]\s*[·*]?\s*\\?(?:ln|log(?:_\{?\d+\}?)?)\s*\(?\s*x\s*\)?(?![\^²\p{L}\d])/u.test(t)) { put(i + 1, ['Για άρτιο εκθέτη είναι $\\ln x^2=2\\ln|x|$. Χωρίς την απόλυτη τιμή χάνονται οι αρνητικές λύσεις.', 'With an even power $\\ln x^2=2\\ln|x|$. Without the absolute value the negative solutions are lost.']); break; }
  // «7 − x ≥ 0 → x ≥ 7», and a root left out next to its equation.
  const whole = rows.join('\n');
  for (const [i, t] of rows.entries()) {
    if (!i || !/⇔|→/.test(t) || /lim/i.test(t)) continue;
    const segs = t.split(/⇔|→/).map((s) => s.trim()), ends = (s: string) => s.replace(/,?\s*(?:άρα|αρα|οπότε)\s.*$/u, '').split(/\s+(?:και|and)\s+|,\s+/u).map((z) => z.trim()).filter(Boolean);
    for (let j = 1; j < segs.length; j++) {
      const [a, b] = [ends(segs[j - 1]).pop() ?? '', ends(segs[j])[0] ?? ''];
      if (!one(a) || !one(b) || !/^\s*x\s*(?:[<>]=?|=)\s*[-\d]/.test(b) || /√|sqrt|ln|log|\|/.test(a)) continue;
      const [p, q] = [setOf(a), setOf(b)];
      if (!p || !q || p.wavy || q.wavy) continue;
      const linear = /[<>]/.test(a) && (read(a)?.any ?? []).length === 1 && !/x\s*(?:\^|\*?\s*x|²|\()|\)\s*\(|\//.test(a), d = differ(p, q);
      if (linear && /[<>]/.test(b) && !/^\s*x\s*[<>=]/u.test(a) && p.edges.length === 1 && q.edges.length === 1 && close(p.edges[0], q.edges[0], 1e-9) && p.at(p.edges[0] + 1) !== q.at(q.edges[0] + 1)) put(i + 1, ['Η φορά της ανίσωσης είναι ανάποδα: δοκιμάστε έναν αριθμό για να το δείτε.', 'The inequality is the wrong way round: try a number to see it.']);
      if (/=/.test(a) && !/[<>]/.test(a + b) && d.extra === null && d.lost !== null && !/[<>≤≥∈]|απορρ|δεκτ|θετικ|πλευρ|μήκ|χρόν/iu.test(whole.replace(/[fgh]\s*\([^()]*\)\s*(?:είναι|ειναι)?\s*[<>]=?\s*0|\bf\s*[<>]=?\s*0/gu, ' ')) && check.lines.some((l) => l.line === i + 1 && l.status === 'note' && tidy(l.text).includes('x'))) {
        const lost = p.edges.filter((x) => p.at(x) && !q.at(x));
        if (lost.length && q.edges.every((x) => !q.at(x) || p.at(x)) && !rows.slice(i + 1).some((r) => lost.some((x) => new RegExp(`(?<![\\d.,])${String(+x.toFixed(6)).replace(/[-.]/g, '\\$&')}(?![\\d.,]*\\d)`).test(r.replace(/−/g, '-'))))) put(i + 1, [`Χάθηκε λύση: και το $x=${+lost[0].toFixed(4)}$ μηδενίζει την παράσταση.`, `A solution was lost: $x=${+lost[0].toFixed(4)}$ is a zero of the expression too.`]);
      }
    }
  }
  if (!say) return check;
  const k = check.lines.findIndex((l) => l.line === line);
  if (k < 0) return check;
  const j = check.lines.reduce((n, l, q) => (l.line === line ? q : n), k);
  return { ...check, first: line, end: 'wrong', lines: check.lines.map((l, q): StepLine => (q === j ? { line: l.line, text: l.text, status: 'wrong', say: L(say!) } : q > j && /^(?:ok|wrong)$/.test(l.status) ? { line: l.line, text: l.text, status: 'follows' } : l)) };
}
