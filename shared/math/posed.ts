import type { Page } from './claims';
import { variablesIn, type Node } from './equivalence';
import { close, numberIn, parse, type Say } from './lines';
import { denied, plain } from './stated';
import { at, attempt } from './truth';

/**
 * How the words of the exercise become an equation: the side that needs no fence, the 20% that is lost and the 80%
 * that is left, «ακριβώς ένα» and «τουλάχιστον ένα», the point a line must pass through, the total that is a sum.
 */
const N = String.raw`(-?\s*√?\d+(?:[.,/]\d+)?)`;
const pointsIn = (t: string) => [...t.matchAll(new RegExp(String.raw`(?<!\p{L})([\p{Lu}])\s*\(\s*${N}\s*[,;]\s*${N}\s*\)`, 'gu'))].map((m) => ({ name: m[1], x: numberIn(m[2]), y: numberIn(m[3]) })).filter((p) => Number.isFinite(p.x + p.y));
/** A line αx + βy + γ = 0, from any form. */
export function straight(s: string): [number, number, number] | null {
  const m = /^([^=<>]+)=([^=<>]+)$/.exec(s.trim()), [l, r] = m ? [parse(m[1]), parse(m[2])] : [null, null];
  if (!l || !r || [...variablesIn(l), ...variablesIn(r)].some((v) => v !== 'x' && v !== 'y')) return null;
  const g = (x: number, y: number) => at(l, { x, y }) - at(r, { x, y }), c = g(0, 0), a = g(1, 0) - c, b = g(0, 1) - c;
  return Math.abs(a) + Math.abs(b) > 1e-9 && [[2.3, -1.7], [-4, 3.1]].every(([x, y]) => close(g(x, y), a * x + b * y + c, 1e-7)) ? [a, b, c] : null;
}
const pieces = (t: string) => t.split(/⇔|=>|⇒|;|,\s|\.\s|\s(?:και|άρα|αρα|οπότε|οποτε|δηλαδή|δηλαδη|είναι|ειναι|που|με|στο|στην|η)\s|:\s?|\.$/u).map((s) => s.trim().replace(/^(?:(?:Άρα|Αρα|άρα|αρα|Οπότε|Οποτε|οπότε|οποτε|Είναι|Ειναι|είναι|ειναι|δηλαδή|δηλαδη|Δηλαδή|Δηλαδη|και|με|ή|η)\s+)+/u, ''));

/** The tangent at Α, the line through Α: Α is on it. */
function through({ q, b0, lines, put }: Page): void {
  const ps = pointsIn(q);
  // Τέμνει τον y'y στο Γ(8, 0).
  for (const l of lines.slice(1)) for (const m of l.t.matchAll(new RegExp(String.raw`([xy])\s*'\s*\1\s+(?:\p{L}+\s+){0,3}?(?:το\s+)?(?:[\p{Lu}]\s*)?\(\s*${N}\s*[,;]\s*${N}\s*\)`, 'gu'))) if (!denied(l.b) && /τεμν|αξονα|σημει/.test(l.b) && numberIn(m[m[1] === 'x' ? 3 : 2]) !== 0) put(l.i, [`Κάθε σημείο του άξονα $${m[1]}'${m[1]}$ έχει $${m[1] === 'x' ? 'y' : 'x'}=0$. Εδώ οι συντεταγμένες μπήκαν ανάποδα.`, `Every point of the $${m[1]}$-axis has $${m[1] === 'x' ? 'y' : 'x'}=0$. The coordinates are the wrong way round here.`]);
  if (ps.length !== 1) return;
  const [A] = ps, given = pieces(q).map(straight).filter(Boolean), tangent = /εφαπτομεν/.test(b0) && /(?:στο\s+σημειο|στο)\s+(?:του\s+)?(?:\p{L}+\s+)?[\p{L}]\s*\(/u.test(b0) && !/εφαπτομενες/.test(b0), line = !tangent && /ευθει/.test(b0) && /(?:διερχ|περν)\p{L}*\s+απο/u.test(b0) && !/ευθειες|αποσταση|απεχ/.test(b0);
  if (!tangent && !line) return;
  const last = line ? [...lines.slice(1)].reverse().find((l) => pieces(l.t).some(straight)) : null;
  for (const l of tangent ? lines.slice(1).filter((z) => /εφαπτομεν/.test(z.b)) : last ? [last] : []) for (const s of pieces(l.t)) {
    const e = straight(s);
    if (e && Math.abs(e[1]) + Math.abs(e[0]) > 1e-9 && /y/.test(s) && !given.some((g) => close(g![0] * e[1], g![1] * e[0], 1e-9)) && !close(e[0] * A.x + e[1] * A.y + e[2], 0, 1e-6)) put(l.i, [`Αυτή η ευθεία δεν περνά από το ${A.name}: βάλτε τις συντεταγμένες του στην εξίσωση.${tangent ? ' Η εφαπτομένη του κύκλου $x^2+y^2=ρ^2$ είναι $xx_1+yy_1=ρ^2$.' : ''}`, `This line does not pass through ${A.name}: put its coordinates in the equation.${tangent ? ' The tangent of the circle $x^2+y^2=r^2$ is $xx_1+yy_1=r^2$.' : ''}`]);
  }
}

/** λ = (y₂ − y₁)/(x₂ − x₁), and λ·λ' = −1. */
function slopes({ q, b0, lines, put }: Page): void {
  const own = pointsIn(q), at_ = new Map(own.map((p) => [p.name, p])), only2 = own.length === 2 && /ευθει|=\s*α\s*x\s*\+\s*β/.test(b0) && /περν|διερχ|οριζ|απο\s+τα/.test(b0) && !/καθετ|παραλληλ|μεσοκαθετ|αποστασ|απεχ/.test(b0);
  const e = pieces(q).map(straight).filter((z): z is [number, number, number] => Boolean(z)), g = e.length === 1 && e[0][1] ? -e[0][0] / e[0][1] : null;
  for (const l of lines.slice(1)) {
    for (const p of pointsIn(l.t)) at_.set(p.name, p);
    if (denied(l.b.replace(/δεν\s+οριζεται/g, ''))) continue;
    const m = /(?<![\p{L}\d])(?:([λαm])(?:_?\s*(?:\(?\s*([\p{Lu}])([\p{Lu}])\s*\)?))?)\s*=\s*([^;,⇔\p{L}]+)/u.exec(l.t), v = m ? m[4].split('=').map((s) => numberIn(s.trim().replace(/\.$/, ''))).filter(Number.isFinite) : [], pair = m?.[2] ? [m[2], m[3]] : /(?:συντελεστ\p{L}*|κλ[ίι]ση)\s+(?:διε[ύυ]θυνσης\s+)?(?:της|του)\s+(?:ευθε[ίι]ας\s+)?([\p{Lu}])([\p{Lu}])(?!\p{L})/u.exec(l.t)?.slice(1, 3) ?? (only2 ? own.map((p) => p.name) : null);
    if (!m || !v.length) continue;
    const [A, B] = pair ? pair.map((z) => at_.get(z)) : [];
    if (A && B && (m[1] !== 'α' || /(?:y|f\s*\(\s*x\s*\))\s*=\s*α\s*x/u.test(q))) { const s = (B.y - A.y) / (B.x - A.x); if (!Number.isFinite(s)) put(l.i, [`Τα ${A.name} και ${B.name} έχουν την ίδια τετμημένη: η ευθεία είναι **κατακόρυφη**, $x=${A.x}$, και συντελεστής διεύθυνσης δεν ορίζεται.`, `${A.name} and ${B.name} have the same x: the line is **vertical**, $x=${A.x}$, and it has no slope.`]); else if (!v.some((z) => close(z, s, 1e-6))) put(l.i, ['Ο συντελεστής διεύθυνσης είναι $λ=\\frac{y_2-y_1}{x_2-x_1}$: η διαφορά των **y** στον αριθμητή.', 'The slope is $m=\\frac{y_2-y_1}{x_2-x_1}$: the difference of the **y** goes on top.']); continue; }
    const u = v[v.length - 1];
    if (g && /καθετ/.test(b0) && !/παραλληλ/.test(b0) && /καθετ/.test(l.b) && !/δοσμεν|(?:της|την)\s+(?:δοθεισας\s+)?ε(?!\p{L})/u.test(l.b) && !close(u, g, 1e-9) && !close(u * g, -1, 1e-6)) put(l.i, [`Για κάθετες ευθείες $λ\\cdotλ'=-1$: ο αντίστροφος **με αντίθετο πρόσημο**. Η δοσμένη έχει $λ=${String(+g.toFixed(4)).replace('.', '{,}')}$.`, `For perpendicular lines $m\\cdot m'=-1$: the reciprocal **with the opposite sign**. The given one has $m=${+g.toFixed(4)}$.`]);
  }
}

/** The values of a letter for vectors «ομόρροπα», for lines «παράλληλες». */
function letter({ q, b0, lines, put }: Page): void {
  const v = /(?<!\p{L})([λμκ])(?!\p{L})/u.exec(q)?.[1];
  if (!v) return;
  const last = [...lines.slice(1)].reverse().find((l) => /αρα|τελικα|επομενως|οποτε|συνεπως/.test(l.b) && new RegExp(String.raw`(?<!\p{L})${v}\s*=\s*-?\d`, 'u').test(l.t)), ks = last ? [...last.t.matchAll(new RegExp(String.raw`(?<!\p{L})${v}\s*=\s*${N}(?![\d*^(]|\p{L})`, 'gu'))].map((m) => numberIn(m[1])) : [];
  const both = lines.slice(1).find((l) => /για\s+(?:και\s+)?(?:τις|καθε)\s+(?:δυο\s+)?τιμ/.test(l.b) && /παραλληλ|ομορροπ|αντιρροπ/.test(l.b) && !/μονο/.test(l.b));
  if (!last || !ks.length || /απορρ|εξαιρ|εκτος|≠|δεν|αντιρροπ[^.]*ομορροπ|ομορροπ[^.]*αντιρροπ/.test(last.b)) return;
  const f = (n: Node | null, k: number, o = {}) => (n && [...variablesIn(n)].every((z) => z === v || z in o) ? at(n, { ...o, [v]: k }) : NaN);
  if (/ομορροπ|αντιρροπ/.test(b0)) {
    const vs = [...q.matchAll(/(?<!\p{L})[\p{Ll}]\s*(?:→|\u20d7)?\s*=\s*\(\s*([^(),;=]+)\s*[,;]\s*([^(),;=]+)\s*\)/gu)].map((m) => [parse(m[1]), parse(m[2])]), up = /ομορροπ/.test(b0) ? 1 : -1;
    if (vs.length !== 2) return;
    const bad = ks.find((k) => { const [[a, b], [c, d]] = vs.map((z) => z.map((n) => f(n, k))); return Number.isFinite(a + b + c + d) && (!close(a * d, b * c, 1e-7) || (a * c + b * d) * up < 0); });
    if (bad !== undefined) put(both && both.i < last.i ? both.i : last.i, [`Για $${v}=${bad}$ τα διανύσματα δεν είναι ${up > 0 ? 'ομόρροπα' : 'αντίρροπα'}. Η ορίζουσα 0 λέει μόνο ότι είναι **παράλληλα**: η φορά φαίνεται από το πρόσημο του λόγου των συντεταγμένων.`, `For $${v}=${bad}$ the vectors do not have the ${up > 0 ? 'same' : 'opposite'} direction. A zero determinant only says they are **parallel**: the direction shows in the sign of the ratio of the coordinates.`]);
  } else if (/παραλληλ/.test(b0) && /ευθει/.test(b0) && !/διανυσμ/.test(b0)) {
    const es = [...q.matchAll(/(?<!\p{L})y\s*=\s*([^=;:]+?)(?=\s*(?:$|[,;.]\s|[.;]$|\s\p{L}{2,}))/gu)].map((m) => parse(m[1]));
    if (es.length !== 2) return;
    const bad = ks.find((k) => { const [a, b] = es.map((n) => [f(n, k, { x: 0 }), f(n, k, { x: 1 })]); return close(a[0], b[0], 1e-9) && close(a[1], b[1], 1e-9); });
    if (bad !== undefined) put(both && both.i < last.i ? both.i : last.i, [`Για $${v}=${bad}$ οι δύο εξισώσεις δίνουν την **ίδια** ευθεία: ταυτίζονται, και η τιμή απορρίπτεται.`, `For $${v}=${bad}$ the two equations give the **same** line: they coincide, and the value is rejected.`]);
  }
}

/** «Ακριβώς ένα», «κανένα», among people counted or events with given probabilities. */
function groups({ q, b0, lines, put }: Page): void {
  const P = new RegExp(String.raw`[PΡ]\s*\(\s*([^()]+)\s*\)\s*=\s*(\d+(?:[.,/]\d+)?)`, 'gu'), ps = [...q.matchAll(P)].map((m) => [m[1].replace(/\s/g, ''), numberIn(m[2])] as const), one = ps.filter(([k]) => /^\p{Lu}$/u.test(k)), both = ps.find(([k]) => /^\p{Lu}∩\p{Lu}$/u.test(k)), any = ps.find(([k]) => /^\p{Lu}∪\p{Lu}$/u.test(k));
  let a = NaN, b = NaN, c = NaN;
  if (one.length === 2 && (both || any)) { a = one[0][1]; b = one[1][1]; c = both ? both[1] : a + b - any![1]; } else {
    const n = [...b0.matchAll(/(?<![\d.,])(\d+)(?!\s*%|[\d.,]*\d)/g)].map((m) => Number(m[1])), T = /(\d+)\s+(?:μαθητ|μαθητρι|ατομ|φοιτητ|υπαλλ|κατοικ|οικογ|παιδι|εργαζ)/.exec(b0);
    if (n.length !== 4 || !T || Number(T[1]) !== n[0] || !/και\s+(?:τα|τις|τους)\s+(?:δυο|δυο)|αμφοτερ/.test(b0)) return;
    [a, b, c] = n.slice(1).map((v) => v / n[0]);
    if (!(c <= Math.min(a, b)) || a + b - c > 1) return;
  }
  const ask = /ακριβως\s+(?:το\s+)?(?:ενα|ενας|μια)|μονο\s+(?:το\s+)?(?:ενα|μια)/.test(b0) ? 'one' : /(?:κανενα|κανεν|ουτε\s+)/.test(b0) ? 'none' : null, all = a + b - c, is = ask === 'one' ? all - c : 1 - all;
  if (!ask || !Number.isFinite(is) || close(is, all, 1e-9) || /τουλαχιστον/.test(b0)) return;
  const words = ask === 'one' ? /ακριβως\s+(?:το\s+)?(?:ενα|μια)[^.]*?(?:ειναι|=)\s+(?:το\s+ενδεχομενο\s+)?\(?\p{L}\s*∪\s*\p{L}(?!\s*\)?\s*-)/u : /καν\p{L}+[^.]*?(?:ειναι|=)\s+(?:το\s+ενδεχομενο\s+)?\(?\p{L}\s*∪\s*\p{L}(?!\s*\)?\s*')/u, SAY: Say = ask === 'one' ? ['Αυτή είναι η πιθανότητα για **τουλάχιστον** ένα. Για **ακριβώς** ένα αφαιρούμε και την τομή: $P(A)+P(B)-2P(A\\cap B)$.', 'This is the probability of **at least** one. For **exactly** one the common part goes out as well: $P(A)+P(B)-2P(A\\cap B)$.'] : ['Αυτή είναι η πιθανότητα για **τουλάχιστον** ένα. Για **κανένα** παίρνουμε το συμπλήρωμα: $1-P(A\\cup B)$.', 'This is the probability of **at least** one. For **none** we take the complement: $1-P(A\\cup B)$.'];
  for (const l of lines.slice(1)) {
    if (words.test(l.b)) put(l.i, SAY);
    const m = /(?:(?<!\p{L})[pρ]|πιθανοτητα[^=\d]*?(?:ειναι|=))\s*=?\s*([^;,]+)$/u.exec(l.b.replace(/\.$/, ''));
    if (!m || /∪|τουλαχιστον/.test(l.b)) continue;
    if (ask === 'one' && /^\s*[pρ]\s*\(\s*\p{L}\s*\)\s*\+\s*[pρ]\s*\(\s*\p{L}\s*\)\s*-\s*[pρ]\s*\(\s*\p{L}\s*∩\s*\p{L}\s*\)\s*$/u.test(m[1].split('=')[0])) put(l.i, SAY);
    const v = m[1].split('=').map((s) => numberIn(s.trim())).filter(Number.isFinite);
    if (v.length && close(v[v.length - 1], all, 0.006)) put(l.i, SAY);
  }
}

/** Equations taken wrongly from the words. */
function words({ q, b0, lines, put }: Page): void {
  const num = (s: string) => numberIn(s.replace(/\s/g, '')), wall = /(?:ποταμ|τοιχ|θαλασσ|κτιρι)/.test(b0) && /χωρις|δεν\s+χρειαζ|διπλα|κατα\s+μηκος|μια\s+πλευρα/.test(b0) && /συρμα|φραχτ|περιφρα|φραξ/.test(b0), len = /(\d+(?:[.,]\d+)?)\s*(?:m|μ|μετρα|μ\.)(?!\p{L}|²|\^)/u.exec(b0), per = /περιμετρο\p{L}*\s+(?:(?:ισο|ειναι|ιση|με|=)\s+)*(\d+(?:[.,]\d+)?)/u.exec(b0);
  const part = /(?:μειω|ελαττω|χα[νσθ]|επεσ|αυξη|αυξαν)\p{L}*\s+(?:\p{L}+\s+){0,2}?(?:κατα\s+)?(?:το\s+)?(\d+(?:[.,]\d+)?)\s*%/u.exec(b0), up = part && /^αυξ/.test(part[0]), kept = part ? numberIn(part[1]) / 100 : NaN;
  for (const l of lines.slice(1)) {
    const s = l.t.replace(/\s*([=+*/(),^<>-])\s*/g, '$1'), no = denied(l.b);
    if (no) continue;
    if (wall && len) { const m = /(?:^|[^\p{L}\d])2\*?x\+2\*?y=(\d+(?:[.,]\d+)?)(?![\d.,]*\d)/u.exec(s) ?? /(?:^|[^\p{L}\d])2\*?\(x\+y\)=(\d+(?:[.,]\d+)?)(?![\d.,]*\d)/u.exec(s); if (m && num(m[1]) === num(len[1])) put(l.i, ['Η μία πλευρά δεν χρειάζεται φράχτη: τρεις πλευρές φράζονται, άρα $2x+y$ και όχι $2x+2y$.', 'One side needs no fence: three sides are fenced, so $2x+y$ and not $2x+2y$.']); }
    if (per && /ορθογωνι/.test(b0) && !wall && !/τριγων/.test(b0)) { const m = /(?:^|[^\p{L}\d*])([xα])\+([yβ])=(\d+(?:[.,]\d+)?)(?![\d.,/]*\d)/u.exec(s); if (m && num(m[3]) === num(per[1])) put(l.i, ['Η περίμετρος του ορθογωνίου έχει **δύο** φορές κάθε πλευρά: $2x+2y$, άρα το $x+y$ είναι το μισό της.', 'The perimeter of a rectangle has each side **twice**: $2x+2y$, so $x+y$ is half of it.']); }
    if (part && kept !== 0.5 && !/μενει|απομεν|χαθηκ|χανετ|εχει\s+χαθ|μειωση|αυξηση/.test(l.b)) { const m = /(?<!\p{L})[QNPMCΝΡΜV](?:_?\p{L})?\(?[\p{L}\d]*\)?=(\d+(?:[.,/]\d+)?)\*?[QNPMCΝΡΜV](?:_?[\p{L}\d]|\(0\))/u.exec(s); if (m && close(num(m[1]), kept, 1e-9)) put(l.i, up ? [`Αύξηση **κατά** ${part[1]}% δίνει το ${100 + kept * 100}% της αρχικής ποσότητας.`, `A rise **by** ${part[1]}% gives ${100 + kept * 100}% of the first quantity.`] : [`Όταν χάνεται το ${part[1]}%, **μένει** το ${+(100 - kept * 100).toFixed(4)}%: η ποσότητα εκείνη τη στιγμή είναι αυτό που μένει.`, `When ${part[1]}% is lost, ${+(100 - kept * 100).toFixed(4)}% is **left**: the quantity at that moment is what is left.`]); }
    if (/δυο\s+ζαρι|2\s+ζαρι|ζαρι\p{L}*\s+(?:δυο|2)\s+φορες/u.test(b0) && /αθροισμα/.test(b0) && /ισοπιθαν/.test(l.b) && /(?<!\d)11(?!\d)/.test(l.b) || /1\/11(?!\d)/.test(s) && /δυο\s+ζαρι/.test(b0)) put(l.i, ['Τα αθροίσματα 2, 3, …, 12 **δεν** είναι ισοπίθανα. Ισοπίθανα είναι τα $6\\cdot6=36$ ζεύγη ενδείξεων.', 'The sums 2, 3, …, 12 are **not** equally likely. The $6\\cdot6=36$ pairs of faces are.']);
    if (/ομοι/.test(b0) && /λογος\s+των\s+εμβαδων\s+(?:\p{L}+\s+){1,3}(?:με\s+)?τον?\s+λογο\s+(?:της\s+)?ομοιοτητας(?!\s+(?:στο|υψωμ|εις))/u.test(l.b) && !/τετραγων/.test(l.b)) put(l.i, ['Ο λόγος των **εμβαδών** όμοιων σχημάτων είναι το **τετράγωνο** του λόγου ομοιότητας.', 'The ratio of the **areas** of similar figures is the **square** of the ratio of similarity.']);
    const tot = /(?:μαζεψει|μαζεψ\p{L}*|αποταμιευσει|συνολικα|αθροισμα)(?:(?!\s(?:και|ποι\p{L}*|ποσ\p{L}*)\s)\D)*?(\d{2,})/u.exec(b0), an = /(?<!\p{L})[αa]_?\{?[νn]\}?=(\d+)(?!\d)/u.exec(s);
    if (tot && an && /προοδ/.test(b0 + lines.map((z) => z.b).join(' ')) && an[1] === tot[1] && !/(?<!\p{L})ορος(?!\p{L})/u.test(b0)) put(l.i, ['Το ποσό αυτό είναι το **άθροισμα** των ν πρώτων όρων, $S_ν$, και όχι ο ν-οστός όρος $α_ν$.', 'This amount is the **sum** of the first n terms, $S_n$, not the n-th term $a_n$.']);
    // A moment told by its area, taken for the side.
    const ar = /(?:τη\s+στιγμη|οταν)[^.]*?(?:εμβαδο|ογκο)\p{L}*\s+(?:(?:του|της|ειναι|ισο|ισουται|με|=)\s+)*(\d+)/u.exec(b0), sd = /(?<!\p{L})([xαrρ])\(t_?[0ο]?\)=(\d+)(?!\d)/u.exec(s);
    if (ar && sd && sd[2] === ar[1] && ar[1] !== '1') put(l.i, [`Το ${ar[1]} είναι το εμβαδόν (ή ο όγκος) εκείνη τη στιγμή, όχι το μήκος: βρείτε πρώτα από αυτό το $${sd[1]}(t_0)$.`, `${ar[1]} is the area (or volume) at that moment, not the length: find $${sd[1]}(t_0)$ from it first.`]);
    // Parallel to y = 4x + 1 is about f', not f.
    const par = /παραλληλη?\p{L}*\s+(?:\p{L}+\s+){0,3}?(?:ε\s*:?\s*)?y\s*=\s*(-?\d*(?:[./]\d+)?)\s*x/u.exec(b0), f0 = /(?<!\p{L})f\(x_?[0ο]\)=(-?\d+(?:[./]\d+)?)(?![\d*^(]|\p{L})/u.exec(s);
    if (par && f0 && /εφαπτομεν/.test(b0) && /παραλληλ|πρεπει/.test(l.b) && close(num(f0[1]), par[1] === '' ? 1 : par[1] === '-' ? -1 : num(par[1]), 1e-9)) put(l.i, ['Παράλληλη εφαπτομένη σημαίνει ίση κλίση: $f\'(x_0)=λ$, όχι $f(x_0)=λ$.', 'A parallel tangent means equal slope: $f\'(x_0)=m$, not $f(x_0)=m$.']);
    // λ² = 4, «άρα λ = 2 μόνο», where every value is asked for.
    const mono = /(?<!\p{L})([λxκμ])\s*=\s*(\d+)\s+(?:μονο|μοναδικ)/u.exec(l.b);
    if (mono && /ολες|δυνατες|τιμες|πραγματικ/.test(b0) && !/>\s*0|θετικ/.test(b0 + l.b) && lines.slice(1, l.i + 1).some((z) => new RegExp(String.raw`${mono[1]}\s*(?:²|\^\s*2)\s*=\s*(?:[^=]*=\s*)?${Number(mono[2]) ** 2}(?!\d)`, 'u').test(z.t))) put(l.i, [`Η $${mono[1]}^2=${Number(mono[2]) ** 2}$ έχει **δύο** λύσεις, $\\pm${mono[2]}$. Η αρνητική ξεχάστηκε.`, `$${mono[1]}^2=${Number(mono[2]) ** 2}$ has **two** solutions, $\\pm${mono[2]}$. The negative one was forgotten.`]);
  }
  // An equation with given roots.
  const rs = /ριζες\s+(?:τους\s+)?(?:αριθμους\s+)?(-?\d+(?:[./]\d+)?)\s+και\s+(?:το\s+)?(-?\d+(?:[./]\d+)?)/u.exec(b0);
  if (rs && /εξισωση/.test(b0)) for (const l of lines.slice(1)) for (const c of pieces(l.t)) { const m = /^([^=]+)=\s*0$/.exec(c), n = m ? parse(m[1]) : null; if (n && [...variablesIn(n)].join() === 'x' && [2.7, -1.9].every((x) => at(n, { x }) !== 0) && [rs[1], rs[2]].some((r) => !close(at(n, { x: num(r) }), 0, 1e-6)) && /x\s*(?:²|\^\s*2)/.test(c) && !/αντικ|τυπο/.test(l.b)) put(l.i, ['Οι αριθμοί που δόθηκαν δεν είναι ρίζες αυτής της εξίσωσης: δοκιμάστε τους. Ο τύπος είναι $x^2-Sx+P=0$, με **μείον** στο άθροισμα.', 'The given numbers are not roots of this equation: try them. The formula is $x^2-Sx+P=0$, with a **minus** for the sum.']); }
}

/** The whole way is not the displacement; CV is s over the mean; the triangle is half the determinant. */
function amounts({ q, b0, lines, put }: Page): void {
  const mv = /(?<!\p{L})([sSx])\s*\(\s*t\s*\)\s*=\s*([^=<>;:]+?)(?=\s*(?:$|\(\s*(?:m|σε)|[,;.]\s|\s\p{L}))/u.exec(q), n = mv ? parse(mv[2]) : null, iv = /(-?[\d.]+)\s*(?:<=|≤|<)\s*t\s*(?:<=|≤|<)\s*([\d.]+)/u.exec(q) ?? /t\s*∈\s*\[\s*([\d.]+)\s*[,;]\s*([\d.]+)\s*\]/u.exec(q) ?? /()πρ[ώω]τα\s+(\d+)\s*(?:s|δευτ)/u.exec(q);
  if (n && iv && [...variablesIn(n)].join() === 't' && /διαστημα\s+που|(?:ολικο|συνολικο)\s+διαστημα/.test(b0)) {
    const [p, r] = [Number(iv[1] || 0), Number(iv[2])], f = (t: number) => at(n, { t }); let all = 0;
    for (let k = 0; k < 2000; k++) all += Math.abs(f(p + (r - p) * (k + 1) / 2000) - f(p + (r - p) * k / 2000));
    const net = Math.abs(f(r) - f(p));
    if (!close(all, net, 1e-3)) for (const l of lines.slice(1)) { const v = /διαστημα/.test(l.b) && !/στο\s+διαστημα/.test(l.b) ? l.t.replace(/\s*m\s*\.?\s*$/, '').split('=').slice(1).map((z) => numberIn(z.trim())).filter(Number.isFinite) : []; if (v.length && close(Math.abs(v[v.length - 1]), net, 1e-3)) put(l.i, ['Αυτή είναι η **μετατόπιση**. Το κινητό αλλάζει φορά, άρα το διάστημα βρίσκεται με άθροισμα απόλυτων τιμών, κομμάτι κομμάτι ανάμεσα στις στιγμές που μηδενίζεται η ταχύτητα.', 'This is the **displacement**. The body turns back, so the distance is a sum of absolute values, piece by piece between the moments when the velocity is zero.']); }
  }
  // Mean and deviation: from the list, or as given.
  const li = /(?<![\d\p{L}.,/])((?:\d+(?:\.\d+)?\s*[,;]\s*){3,}\d+(?:\.\d+)?)/u.exec(q), xs = li ? li[1].split(/[,;]\s*/).map(Number) : [], gm = /μεση\s+τιμη\s+(?:x̄?\s*=\s*)?(\d+(?:[.,]\d+)?)/.exec(b0), gs = /τυπικη\s+αποκλιση\s+(?:s\s*=\s*)?(\d+(?:[.,]\d+)?)/.exec(b0), gv = /διακυμανση\s+(?:s\s*(?:²|\^2)\s*=\s*)?(\d+(?:[.,]\d+)?)/.exec(b0);
  let [m, s] = xs.length > 3 && !/συχνοτητ|κλασ/.test(b0) ? [xs.reduce((u, v) => u + v, 0) / xs.length, 0] : [gm ? numberIn(gm[1]) : NaN, gs ? numberIn(gs[1]) : gv ? Math.sqrt(numberIn(gv[1])) : NaN];
  if (xs.length > 3) s = Math.sqrt(xs.reduce((u, v) => u + (v - m) ** 2, 0) / xs.length);
  const lin = /(?<!\p{L})y(?:_?\p{L})?\s*=\s*(-?\d*(?:[.,]\d+)?)\s*\*?\s*x(?:_?\p{L})?\s*([-+]\s*\d+(?:[.,]\d+)?)?/u.exec(b0), moved = Boolean(lin && gm && gs);
  if (moved) { const a = /^-?$/.test(lin![1]) ? Number(`${lin![1]}1`) : numberIn(lin![1]); m = a * m + (lin![2] ? numberIn(lin![2].replace(/\s/g, '').replace('+', '')) : 0); s = Math.abs(a) * s; }
  if (m > 0 && s >= 0) for (const l of lines.slice(1)) {
    if (denied(l.b) && !/ομοιογεν/.test(l.b)) continue;
    const last = (re: RegExp) => { const z = re.exec(l.b); if (!z) return NaN; const v = l.b.slice(z.index + z[0].length).split(/\s(?:και|αρα|δηλαδη|οποτε)\s|;|>|</u)[0].split(/=|≈/).map((t) => { const k = t.replace(/(?:περιπου|\.$)/g, '').trim(), w = /%$/.test(k) ? numberIn(k.slice(0, -1)) / 100 : numberIn(k); return w; }).filter(Number.isFinite); return v.length ? v[v.length - 1] : NaN; };
    const cv = last(/(?:(?<!\p{L})cv|συντελεστ\p{L}*\s+μεταβολης)[^=≈]*(?==|≈)/u);
    if (cv > 0 && !/(?<!\p{L})x[^=]*cv/u.test(l.b) && !close(cv, s / m, 0.03) && [s * s / m, m / s].some((z) => close(cv, z, 1e-2))) put(l.i, ['Ο συντελεστής μεταβολής είναι $CV=\\frac{s}{\\bar x}$, με την **τυπική απόκλιση** s και όχι τη διακύμανση $s^2$.', 'The coefficient of variation is $CV=\\frac{s}{\\bar x}$, with the **standard deviation** s and not the variance $s^2$.']);
    if (moved && /(?<!\p{L})y|νε[αω]|των\s+y/u.test(l.b)) { const d = last(/τυπικη\s+αποκλιση[^=]*(?==)/u); if (Number.isFinite(d) && !close(d, s, 1e-3)) put(l.i, ['Όταν $y=αx+β$, η τυπική απόκλιση γίνεται $|α|\\,s$: ο αριθμός που **προστίθεται** σε όλες τις τιμές δεν την αλλάζει.', 'When $y=ax+b$, the standard deviation becomes $|a|\\,s$: a number **added** to every value does not change it.']); }
    if (/(?<!\p{L})ειναι\s+(?:αρκετα\s+)?ομοιογεν/u.test(l.b) && !/δεν\s+(?:ειναι|θεωρ)|οταν|αν\s|πρεπει|μονο/.test(l.b) && s / m > 0.105) put(l.i, ['Ένα δείγμα είναι ομοιογενές όταν $CV\\le10\\%$. Εδώ είναι μεγαλύτερο, άρα **δεν** είναι ομοιογενές.', 'A sample is homogeneous when $CV\\le10\\%$. Here it is greater, so it is **not** homogeneous.']);
  }
  const V = pointsIn(q);
  if (V.length === 3 && /εμβαδ/.test(b0) && /τριγων/.test(b0)) {
    const [A, B, C] = V, area = Math.abs((B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x)) / 2;
    for (const l of lines.slice(1)) { const z = /(?:\(\s*[ΑA][ΒB][ΓC]\s*\)|(?<!\p{L})[EΕ]|[Εε]μβαδ[όο]ν?(?:\s+(?:είναι|ειναι))?)\s*=?\s*([^;]+)$/u.exec(l.t), v = z ? z[1].split('=').map((t) => numberIn(t.replace(/\s*(?:τ\.?\s*μ\.?|cm²|m²)\s*$/u, '').trim())).filter(Number.isFinite) : []; if (v.length && area > 0 && close(v[v.length - 1], 2 * area, 1e-6)) put(l.i, ['Το εμβαδόν του τριγώνου είναι το **μισό** της απόλυτης τιμής της ορίζουσας: $\\frac12|\\det(\\vec{AB},\\vec{AΓ})|$. Χωρίς το $\\frac12$ είναι του παραλληλογράμμου.', 'The area of the triangle is **half** the absolute value of the determinant: $\\frac12|\\det(\\vec{AB},\\vec{AC})|$. Without the $\\frac12$ it is that of the parallelogram.']); }
  }
  // Right angle at Α: ΑΓ² = ΒΓ² + ΑΒ².
  const right = /ορθογωνι/.test(b0) ? /(?:\(\s*|στο\s+|γωνια\s+)([αβγ])\s*(?:=\s*90|\)|,|\s|$)/u.exec(b0.replace(/ορθογωνιο\s+(?:τριγωνο\s+)?αβγ/, ''))?.[1].toUpperCase() : null, hyp = right ? ['Α', 'Β', 'Γ'].filter((z) => z !== right).join('') : '';
  if (hyp) for (const l of lines.slice(1)) for (const z of l.t.matchAll(/(?<!\p{L})([ΑΒΓ]{2})\s*(?:²|\^\s*2)\s*=\s*([ΑΒΓ]{2})\s*(?:²|\^\s*2)\s*\+\s*([ΑΒΓ]{2})\s*(?:²|\^\s*2)/gu)) { const k = (t: string) => [...t].sort().join(''); if (k(z[1]) !== k(hyp) && [z[2], z[3]].some((t) => k(t) === k(hyp))) put(l.i, [`Υποτείνουσα είναι η ${hyp}, απέναντι από την ορθή γωνία: $${hyp}^2$ είναι το άθροισμα. Για κάθετη πλευρά **αφαιρούμε**.`, `The hypotenuse is ${hyp}, opposite the right angle: $${hyp}^2$ is the sum. For a leg we **subtract**.`]); }
}

/** y − y₁ = λ(x − x₁) never gives the vertical line, which is also at the distance asked for. */
function upright({ q, b0, all, lines, put }: Page): void {
  const ps = pointsIn(q), d = /αποσταση\s+(?:ιση\s+με\s+)?(\d+(?:[.,/]\d+)?)(?!\s*\p{L}*\s*απο)/u.exec(b0) ?? /απεχ\p{L}*\s+[^.]*?(\d+(?:[.,/]\d+)?)\s*$/u.exec(b0.replace(/[.;]\s*$/, ''));
  if (ps.length !== 2 || !d || !/ευθει/.test(b0) || !/διερχ|περν/.test(b0) || !/απεχ|αποσταση/.test(b0)) return;
  const [A, O] = ps;
  if (!close(Math.abs(A.x - O.x), numberIn(d[1]), 1e-9) || new RegExp(String.raw`(?<!\p{L})x\s*=\s*${A.x}(?![\d./])|κατακορυφ|κατακόρυφ`, 'u').test(all)) return;
  const l = [...lines.slice(1)].reverse().find((z) => /[xy]/.test(z.t));
  if (l) put(l.i, [`Λείπει μία ευθεία: η **κατακόρυφη** $x=${A.x}$ περνά κι αυτή από το ${A.name} και απέχει όσο ζητά η άσκηση, αλλά δεν έχει συντελεστή διεύθυνσης.`, `One line is missing: the **vertical** one $x=${A.x}$ also passes through ${A.name} at the distance asked for, but it has no slope.`]);
}

/** συνθ = −√3/2, and then θ = 2π/3, whose cosine is −1/2. */
function angle({ lines, put }: Page): void {
  const F: Record<string, (x: number) => number> = { ημ: Math.sin, συν: Math.cos, εφ: Math.tan }, was = new Map<string, [string, number]>();
  for (const l of lines.slice(1)) {
    const parts = l.t.split(/⇔|=>|⇒|;|,\s|\s(?:και|άρα|αρα|οπότε|οποτε|δηλαδή|δηλαδη|επομένως|επομενως|με)\s|^\s*(?:Άρα|Αρα|άρα|αρα|Οπότε|Οποτε)\s/u);
    // Two values, or a whole family of them: which one it is, is another question.
    if (denied(l.b) || /(?<!\p{L})(?:ή|η|ειτε|οταν|αν|για|κ|κπ|2κπ|αναφορας|οξεια)(?!\p{L})|±|[<>≤≥≠]\s*(?:ημ|συν|εφ)|\d*κπ/u.test(l.b.replace(/(?<!\p{L})η\s+γωνια/gu, ''))) { was.clear(); continue; }
    for (const c of parts) {
      const m = /^\s*(?:[\p{L}]{2,}\s+)*(ημ|συν|εφ)\s*\(?\s*([θφωαβγΑΒΓ])\s*\)?\s*=\s*([^<>≤≥≠]+)$/u.exec(c ?? ''), v = m ? m[3].split('=').map((t) => numberIn(t.trim().replace(/[.,]$/, ''))).filter(Number.isFinite).pop() : undefined;
      if (m) { if (v !== undefined && Math.abs(v) <= (m[1] === 'εφ' ? 1e6 : 1)) was.set(m[2], [m[1], v]); else was.delete(m[2]); continue; }
      const z = /^\s*(?:[\p{L}]{2,}\s+|η\s+)*([θφωαβγΑΒΓ])\s*(?:=|είναι|ειναι)\s*([^<>≤≥≠]+)$/u.exec(c ?? ''), has = z && was.get(z[1]);
      if (!z || !has) continue;
      const w = z[2].replace(/\s+\(.*$/, '').split('=').map((t) => t.trim().replace(/[.]$/, '')).map((t) => { const d = /^(-?\s*\d+(?:[.,]\d+)?)\s*(?:°|ο|º|\^\s*[οo0]|μοιρες)$/u.exec(t); return d ? numberIn(d[1]) * Math.PI / 180 : /π/.test(t) ? numberIn(t.replace(/^\((.*)\)$/, '$1')) : NaN; }).filter(Number.isFinite);
      if (w.length && !close(F[has[0]](w[0]), has[1], 0.02)) put(l.i, [`Αυτή η γωνία δεν έχει $\\text{${has[0]}}${z[1]}$ ίσο με ό,τι βρέθηκε πριν. Κοιτάξτε ξανά τον πίνακα των γωνιών και το **πρόσημο**: $\\text{συν}(π-θ)=-\\text{συν}θ$, $\\text{ημ}(π-θ)=\\text{ημ}θ$.`, `This angle does not have the ${has[0] === 'ημ' ? 'sine' : has[0] === 'συν' ? 'cosine' : 'tangent'} found before. Look at the table of angles again, and at the **sign**: $\\cos(π-θ)=-\\cosθ$, $\\sin(π-θ)=\\sinθ$.`]);
    }
  }
}

export function posed(p: Page): void {
  for (const f of [through, slopes, letter, groups, words, amounts, upright, angle]) attempt(() => f(p));
  void plain;
}
