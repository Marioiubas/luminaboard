import type { Page } from './claims';
import { variablesIn, type Node } from './equivalence';
import { bare, clauses, close, goes, numberIn, parse, type Say } from './lines';
import { at, attempt, limitOf, whereOf } from './truth';

/**
 * Rules recalled wrongly where the exercise gives all that is needed to see it: g(f(x)) for (f∘g)(x), 1/f for the
 * inverse, P(2) = 0 for the factor x + 2, bounds subtracted side by side, De L'Hospital where nothing is 0/0, the
 * value of λ for which the equation is no longer quadratic, the greatest value without the ends of the interval.
 */
const one = (n: Node | null, v = 'x'): n is Node => Boolean(n) && [...variablesIn(n!)].join() === v;
const parts = (s: string) => s.split('=').map((z) => z.trim());
const SPREAD = [0.31, 0.77, 1.23, 1.9, 2.6, 3.7, 5.2, -0.4, -1.3, -2.2, -3.9];
const lead = (s: string) => s.replace(/^(?:\s*(?:και|με|[άα]ρα|οπ[όο]τε|επομ[έε]νως|συνεπ[ώω]ς|δηλαδ[ήη]|τ[όο]τε|ε[ίι]ναι|[έε]χουμε|[έε]χω|so|then)\s+)+/iu, '');
const unsure = (b: string) => /(?<!\p{L})(?:δεν|οχι|αν|εστω|υποθετ\p{L}*|λαθος|ψευδ\p{L}*|ατοπο)(?!\p{L})/u.test(b.replace(/αν\s+και\s+μονο\s+αν/g, ''));
/** Unlike at every number where both exist. */
const never = (p: (x: number) => number, r: (x: number) => number, xs = SPREAD, least = 4) => { const vs = xs.map((x) => [p(x), r(x)]).filter((v) => v.every(Number.isFinite)); return vs.length >= least && vs.every(([a, b]) => !close(a, b, 1e-6)); };
const always = (p: (x: number) => number, r: (x: number) => number, xs = SPREAD, least = 4) => { const vs = xs.map((x) => [p(x), r(x)]).filter((v) => v.every(Number.isFinite)); return vs.length >= least && vs.every(([a, b]) => close(a, b, 1e-6)); };
const formula = (q: string, name: string): Node | null => {
  const all = [...q.matchAll(new RegExp(String.raw`(?<!\p{L})(?<![∘\d]\s?)${name}\s*\(\s*x\s*\)\s*=\s*([^=<>⇔;:\n]+?)(?=\s*(?:$|[.,;]\s|[.;]$|\s(?:και|με|να|στο|για|οπου|όπου|με|and|x\s*[<>≥≤∈≠])(?!\p{L})))`, 'gu'))];
  const n = all.length === 1 ? parse(all[0][1]) : null;
  return one(n) ? n : null;
};

/** (f∘g)(x) = 2f(x) − 3: that is g∘f. And f⁻¹(x) = 1/f(x). */
function composed({ q, lines, put }: Page): void {
  const [f, g] = ['f', 'g'].map((n) => formula(q, n));
  if (f && g) {
    const F = (x: number) => at(f, { x }), G = (x: number) => at(g, { x }), is: Record<string, [(x: number) => number, (x: number) => number]> = { fg: [(x) => F(G(x)), (x) => G(F(x))], gf: [(x) => G(F(x)), (x) => F(G(x))] };
    if (!always(is.fg[0], is.gf[0])) for (const l of lines.slice(1)) for (const m of l.t.matchAll(/(?<!\p{L})\(?\s*([fg])\s*(?:∘|ο|o|\\circ)\s*([fg])\s*\)?\s*\(\s*x\s*\)\s*=\s*([^;⇔]+)/gu)) {
      if (m[1] === m[2]) continue;
      const [own, other] = is[m[1] + m[2]];
      for (const z of m[3].split(/,\s|\s(?:με|για|και|όπου|οπου)\s/u)[0].split('=')) {
        const s = z.trim();
        if (new RegExp(`^${m[2]}\\s*\\(\\s*${m[1]}\\s*\\(\\s*x\\s*\\)\\s*\\)$`).test(s)) { put(l.i, TURNED); continue; }
        const n = parse(s.replace(/(?<!\p{L})([fg])\s*\(\s*x\s*\)/gu, (_z, k: string) => `(${text(k === 'f' ? f : g, q, k)})`));
        if (one(n) && never((x) => at(n, { x }), own) && always((x) => at(n, { x }), other)) put(l.i, TURNED);
      }
    }
  }
  const h = f ?? g, name = f ? 'f' : 'g';
  if (!h) return;
  for (const l of lines.slice(1)) for (const m of l.t.matchAll(new RegExp(String.raw`(?<!\p{L})${name}\s*(?:⁻¹|\^\s*[({]?\s*-\s*1\s*[)}]?)\s*\(\s*([xy])\s*\)\s*=\s*([^;⇔<>]+)`, 'gu'))) {
    // «Λύστε την f⁻¹(x) = x»: an equation, and not what f⁻¹ is.
    if (q.replace(/\s/g, '').includes(m[0].replace(/\s|[.,]$/g, '')) || new RegExp(`^\\s*${m[1]}\\s*$`).test(m[2]) && /⇔/.test(l.t)) continue;
    for (const z of m[2].split(/,\s|\s(?:με|για|και|όπου|οπου)\s/u)[0].split('=')) {
      const n = parse(z.trim().replace(/[.,]$/, '').replace(new RegExp(String.raw`(?<!\p{L})${name}\s*\(\s*${m[1]}\s*\)`, 'gu'), `(${text(h, q, name).replace(/(?<!\p{L})x(?!\p{L})/gu, m[1])})`));
      if (one(n, m[1]) && never((x) => at(n, { [m[1]]: at(h, { x }) }), (x) => x)) put(l.i, /1\s*\//.test(z) && always((x) => at(n, { [m[1]]: x }), (x) => 1 / at(h, { x }), SPREAD, 2) ? ['Η αντίστροφη συνάρτηση $f^{-1}$ δεν είναι το $\\frac{1}{f(x)}$: λύστε την $y=f(x)$ ως προς x.', 'The inverse function $f^{-1}$ is not $\\frac{1}{f(x)}$: solve $y=f(x)$ for x.'] : ['Αυτή δεν είναι η αντίστροφη: πρέπει $f^{-1}(f(x))=x$. Δοκιμάστε έναν αριθμό.', 'This is not the inverse: $f^{-1}(f(x))=x$ must hold. Try a number.']);
    }
  }
}
const TURNED: Say = ['Αυτή είναι η σύνθεση με την **ανάποδη** σειρά: $(f\\circ g)(x)=f(g(x))$, δηλαδή στον τύπο της f μπαίνει στη θέση του x το $g(x)$.', 'This is the composition in the **opposite** order: $(f\\circ g)(x)=f(g(x))$, so $g(x)$ goes in the place of x in the formula of f.'];
const text = (_n: Node, q: string, name: string) => new RegExp(String.raw`(?<!\p{L})${name}\s*\(\s*x\s*\)\s*=\s*([^=<>⇔;:\n]+?)(?=\s*(?:$|[.,;]\s|[.;]$|\s(?:και|με|να|στο|για|οπου|όπου|με|and|x\s*[<>≥≤∈≠])(?!\p{L})))`, 'u').exec(q)?.[1] ?? '?';

/** x + 2 is a factor, «άρα P(2) = 0». */
function factor({ q, b0, lines, put }: Page): void {
  if (!/παραγοντ|διαιρειται|διαιρει\s|factor|divisible/.test(b0)) return;
  const by = [...q.matchAll(/(?<![\d²³)*^]\s*)(?<![-+]\s*)\(?\s*(\d*\s*x\s*[-+]\s*\d+)\s*\)?(?=\s*(?:$|[.,;]|να\s|ε[ίι]ναι|και|τ[οα]\s|του\s|δια|παρ|\p{L}{3,}))/gu)].filter((m) => !/=/.test(q.slice(Math.max(0, m.index - 3), m.index))).map((m) => parse(m[1])).filter((n): n is Node => one(n));
  const roots = by.map((d) => { const [a, b] = [0, 1].map((x) => at(d, { x })); return -a / (b - a); });
  if (!roots.length || roots.length > 2) return;
  for (const l of lines.slice(1)) if (!unsure(l.b)) for (const c of l.c) for (const s of c) {
    const m = /^[PΡpf]\s*\(\s*(-?\s*[\d./]+)\s*\)\s*=\s*0$/u.exec(s), v = m ? numberIn(m[1]) : NaN;
    if (m && v && !roots.some((r) => close(r, v, 1e-9)) && roots.some((r) => close(-r, v, 1e-9)) && !new RegExp(String.raw`[PΡpf]\s*\(\s*${m[1].trim()}\s*\)`, 'u').test(q)) put(l.i, ['Το $x-ρ$ είναι παράγοντας όταν $P(ρ)=0$, όπου ρ ο αριθμός που **μηδενίζει** τον παράγοντα: για το $x+2$ είναι το $-2$.', '$x-r$ is a factor when $P(r)=0$, where r is the number that makes the factor **zero**: for $x+2$ it is $-2$.']);
  }
}

/** 2 < x < 5 and 1 < y < 3, «άρα 1 < x − y < 2»: what a line says about all of them is tried at some of them. */
function bounds({ q, b0, lines, put }: Page): void {
  const N = String.raw`(-?\s*√?\d+(?:[.,/]\d+)?)`, box = [...q.matchAll(new RegExp(String.raw`${N}\s*(<=?|≤)\s*([\p{L}])\s*(<=?|≤)\s*${N}(?![\d\p{L}*^(/√])`, 'gu'))].map((m) => ({ v: m[3], lo: numberIn(m[1]), hi: numberIn(m[5]) }));
  if (box.length !== 2 || box[0].v === box[1].v || box.some((z) => !(z.lo < z.hi)) || !/μεταξυ|ορια|εκτιμ|περιεχ|τιμες|ανισοτητ|δειξ|between|bounds/.test(b0)) return;
  const [p, r] = box, own = [p.v, r.v].sort().join();
  for (const l of lines.slice(1)) {
    if (unsure(l.b)) continue;
    for (const m of l.t.matchAll(/(?<![<>=≤≥]\s*)(-?[^<>=≤≥,;⇔:\p{L}]+?|√\d+)\s*(<=?|≤)\s*([^<>=≤≥,;⇔:]+?)\s*(<=?|≤)\s*([^<>=≤≥,;⇔:\p{L}]+?)(?=\s*(?:$|[,;.⇔:]|\p{L}{2,}|<=>|=>))/gu)) {
      const n = parse(m[3].trim()), [a, b] = [numberIn(m[1]), numberIn(m[5].replace(/\.$/, ''))];
      if (!n || !Number.isFinite(a) || !Number.isFinite(b)) continue;
      const vs = [...variablesIn(n)].sort().join();
      if (vs !== own && vs !== p.v && vs !== r.v) continue;
      const ks = [0.001, 0.25, 0.5, 0.75, 0.999], got = ks.flatMap((i) => ks.map((j) => at(n, { [p.v]: p.lo + i * (p.hi - p.lo), [r.v]: r.lo + j * (r.hi - r.lo) })));
      if (got.every(Number.isFinite) && got.some((v) => v < a - 0.02 || v > b + 0.02)) put(l.i, ['Αυτά τα όρια δεν ισχύουν για όλες τις τιμές: ανισότητες με την ίδια φορά **προστίθενται** κατά μέλη, δεν αφαιρούνται. Για το $x-y$ βρείτε πρώτα τα όρια του $-y$.', 'These bounds do not hold for all the values: inequalities of the same direction may be **added** side by side, not subtracted. For $x-y$ find first the bounds of $-y$.']);
    }
  }
}

/** lim (eˣ + x)/(x + 1) = lim (eˣ + 1)/1 at 0: the derivatives taken where nothing is 0/0 or ∞/∞. */
function hospital({ q, lines, put }: Page): void {
  const L = /(?:LIM«([^»]*)»|(?<!\p{L})lim(?!\p{L}))\s*([^=⇔;]+?)(?=\s*(?:=|$|⇔|;|,\s|LIM|\s\p{L}{3,}))/gu, given = [...q.matchAll(/LIM«([^»]*)»/gu)].map((m) => m[1]);
  const read = (m: RegExpMatchArray) => { const to = m[1] ?? (given.length === 1 ? given[0] : null), g = to === null ? null : goes(to), n = parse(m[2].trim().replace(/[.]$/, '')); return g && n && [...variablesIn(n)].every((z) => z === 'x') ? { g, n } : null; };
  let last = [...q.matchAll(L)].map(read).pop() ?? null;
  for (const l of lines.slice(1)) for (const m of l.t.matchAll(L)) {
    const now = read(m), was = last;
    last = now;
    if (!was || !now || was.n.k !== 'bin' || was.n.op !== '/' || !one(was.n.b) || was.g.to !== now.g.to || unsure(l.b)) continue;
    const { a, b } = was.n, d = (n: Node, x: number) => (at(n, { x: x + 1e-5 }) - at(n, { x: x - 1e-5 })) / 2e-5, near = Number.isFinite(was.g.to) ? [0.11, 0.23, 0.37, -0.13, -0.29].map((h) => was.g.to + h) : [3, 5, 8, 11, 14].map((x) => x * Math.sign(was.g.to));
    const vs = near.map((x) => [d(a, x) / d(b, x), at(now.n, { x }), at(was.n, { x })]).filter((v) => v.every(Number.isFinite));
    if (vs.length < 2 || !vs.every(([p, r]) => close(p, r, 1e-4)) || vs.every(([p, , r]) => close(p, r, 1e-4))) continue;
    const [u, v] = [a, b].map((z) => (variablesIn(z).size ? attempt(() => limitOf(z, was.g.to, was.g.node, was.g.side)) : at(z, {})));
    if (u !== null && v !== null && Number.isFinite(u) && Number.isFinite(v) && !(close(u, 0, 1e-9) && close(v, 0, 1e-9))) put(l.i, ['Ο κανόνας De L\'Hospital χρειάζεται μορφή $\\frac{0}{0}$ ή $\\frac{\\pm\\infty}{\\pm\\infty}$. Εδώ ο αριθμητής και ο παρονομαστής δεν έχουν αυτά τα όρια: βρείτε το όριο απευθείας.', 'De L\'Hospital\'s rule needs the form $\\frac{0}{0}$ or $\\frac{\\pm\\infty}{\\pm\\infty}$. Here the numerator and the denominator do not have such limits: find the limit directly.']);
  }
}

/** The greatest value of x³ − 3x on [−2, 3], from the zeros of f' alone. */
function ends({ q, b0, lines, fx, put }: Page): void {
  const span = /\[\s*(-?[\d./πe√]+)\s*[,;]\s*(-?[\d./πe√]+)\s*\]/u.exec(q);
  if (!one(fx) || !span || (q.match(/\[/g) ?? []).length > 1 || !/(?:μεγιστη|ελαχιστη)|ολικ\p{L}*\s+(?:ακροτατ|μεγιστ|ελαχιστ)|(?<!\p{L})ακροτατ|συνολο\s+τιμων/u.test(b0)) return;
  const [a, b] = [numberIn(span[1]), numberIn(span[2])], vs = Array.from({ length: 4001 }, (_x, k) => at(fx, { x: a + (b - a) * k / 4000 }));
  if (!(a < b) || !vs.every(Number.isFinite)) return;
  const [lo, hi] = [Math.min(...vs), Math.max(...vs)];
  for (const l of lines.slice(1)) {
    if (/(?<!\p{L})(?:τοπικ\p{L}*|υποψηφ\p{L}*|δεν|αν)(?!\p{L})/u.test(l.b)) continue;
    for (const m of l.b.matchAll(/(μεγιστ|ελαχιστ)(?:η|ο)\s+(?:τιμη\s+)?(?:της\s+f\s+)?(?:στο\s+\[[^\]]*\]\s+)?(?:ειναι\s+|εχει\s+|=\s*|:\s*)?(?:το\s+|την?\s+|ιση?\s+με\s+)?(?:f\s*\(\s*-?[\d./π√]+\s*\)\s*=\s*)?(-?\s*[\d./√πe]*\d)(?![\d\p{L}*^(+/-]|\s*[-+*/])/gu)) {
      const v = numberIn(m[2]);
      if (/x\s*=\s*$|στο\s*$/.test(l.b.slice(0, m.index + m[0].lastIndexOf(m[2]))) || !Number.isFinite(v)) continue;
      if (m[1] === 'μεγιστ' ? v < hi - 1e-3 * Math.max(1, Math.abs(hi)) && v > lo - 1e-9 : v > lo + 1e-3 * Math.max(1, Math.abs(lo)) && v < hi + 1e-9) put(l.i, ['Σε κλειστό διάστημα συγκρίνουμε και τις τιμές στα **άκρα** του: κάπου εκεί η f παίρνει τιμή πέρα από αυτήν.', 'On a closed interval the values at its **ends** are compared too: somewhere there f goes beyond this value.']);
    }
  }
}

/** f'(x) = −1/x² for x ≠ 0, and one constant for both sides of 0. */
function constant({ q, b0, lines, put }: Page): void {
  if (!/f\s*'\s*\(\s*x\s*\)/.test(q) || !/≠\s*0|ℝ\s*\*|r\s*\*|ℝ\s*-\s*\{|\\neq?\s*0|\(\s*-\s*∞\s*,\s*0\s*\)\s*∪/u.test(b0)) return;
  const at0 = [...q.matchAll(/(?<!\p{L})f\s*\(\s*(-?[\d./]+)\s*\)\s*=/gu)].map((m) => numberIn(m[1]));
  if (!at0.some((x) => x > 0) || !at0.some((x) => x < 0) || lines.slice(1).some((l) => /[cκ]_?[12]|x\s*[<>]\s*0/u.test(l.b))) return;
  const l = lines.slice(1).find((z) => /f\s*\(\s*x\s*\)\s*=[^=]*\+\s*[cκ](?!\p{L})/u.test(z.b));
  if (l) put(l.i, ['Το $\\mathbb{R}^*$ δεν είναι διάστημα: στο $(-\\infty,0)$ και στο $(0,+\\infty)$ η σταθερά μπορεί να είναι **διαφορετική**. Χρειάζονται $c_1$ και $c_2$.', '$\\mathbb{R}^*$ is not an interval: on $(-\\infty,0)$ and on $(0,+\\infty)$ the constant may be **different**. Use $c_1$ and $c_2$.']);
}

/** x² ≤ 16 ⇔ x ≤ 4. */
function square({ q, lines, put }: Page): void {
  if (/x\s*(?:>=?|≥)\s*0|θετικ|πλευρ|μηκο/u.test(bare(q))) return;
  for (const l of lines.slice(1)) {
    if (/x\s*(?:>=?|≥)\s*0|\||θετικ|επειδη|αφου/u.test(l.b)) continue;
    const ps = l.t.split(/⇔|=>|⇒|(?<!\p{L})(?:άρα|αρα|οπότε|οποτε|δηλαδή|δηλαδη)(?!\p{L})/u).map((s) => s.replace(/^[^:]*:/, '').trim().replace(/[.,]$/, ''));
    for (let k = 1; k < ps.length; k++) {
      const [a, b] = [ps[k - 1], ps[k]].map((s) => /^([^<>=≤≥]+)(<=?|>=?|≤|≥)([^<>=≤≥]+)$/u.exec(s));
      if (!a || !b || !/^\s*\(?\s*x\s*(?:[-+]\s*\d+\s*)?\)?\s*(?:²|\^\s*2)\s*$/.test(a[1]) || !(numberIn(a[3]) > 0) || !/^\s*x\s*(?:[-+]\s*\d+\s*)?$/.test(b[1]) || !Number.isFinite(numberIn(b[3])) || lines.slice(l.i + 1).some((z) => new RegExp(String.raw`x\s*(?:>=?|<=?|≥|≤)\s*-`, 'u').test(z.t))) continue;
      put(l.i, ['Εδώ χάνεται η μισή ανίσωση: $x^2\\le α^2\\Leftrightarrow|x|\\le α\\Leftrightarrow-α\\le x\\le α$, ενώ $x^2\\ge α^2\\Leftrightarrow x\\le-α$ ή $x\\ge α$.', 'Half of the inequality is lost here: $x^2\\le a^2\\Leftrightarrow|x|\\le a\\Leftrightarrow-a\\le x\\le a$, while $x^2\\ge a^2\\Leftrightarrow x\\le-a$ or $x\\ge a$.']);
    }
  }
}

/** V(t) = α³(t), V'(t) = 3α²(t): how fast α grows is missing. */
function chained({ q, lines, put }: Page): void {
  if (/ρυθμο\p{L}*\s+(?:ισο\s+με\s+)?1(?![\d.,/])/u.test(bare(q))) return;
  const drop = (s: string) => s.replace(/([\p{L}])\s*(\^\s*\d|[²³⁴])?\s*\(\s*t\s*\)/gu, (_m, v: string, p: string | undefined) => `${v}${p ?? ''}`), of = new Map<string, { v: string; n: Node }>();
  for (const l of lines) for (const s of l.t.split(/⇔|;|,\s|\s(?:και|με|άρα|αρα|οπότε|οποτε|τότε)\s/u)) {
    const m = /(?:^|[\s:])([\p{L}])\s*('?)\s*\(\s*t\s*\)\s*=\s*([^=<>]+)/u.exec(s);
    if (!m || !/\(\s*t\s*\)/.test(m[3])) continue;
    const n = parse(drop(m[3].replace(/\s(?:το|ο|η)\s.*$/u, '').replace(/\.\s*$/, '').trim())), v = n ? [...variablesIn(n)] : [];
    if (!n || v.length !== 1 || v[0] === 't' || /'/.test(m[3])) continue;
    if (!m[2]) { of.set(m[1], { v: v[0], n }); continue; }
    const from = of.get(m[1]);
    if (!from || from.v !== v[0]) continue;
    const xs = [0.7, 1.3, 2.1, 3.4, 4.6], d = (x: number) => (at(from.n, { [v[0]]: x + 1e-5 }) - at(from.n, { [v[0]]: x - 1e-5 })) / 2e-5;
    if (xs.every((x) => close(d(x), at(n, { [v[0]]: x }), 1e-5)) && Math.abs(d(1.3) - d(3.4)) > 1e-6) put(l.i, [`Λείπει ο παράγοντας $${v[0]}'(t)$: το ${v[0]} είναι συνάρτηση του χρόνου, άρα παραγωγίζεται κι αυτό (κανόνας της αλυσίδας).`, `The factor $${v[0]}'(t)$ is missing: ${v[0]} is a function of time, so it is differentiated too (chain rule).`]);
  }
}

/** (x − 1)²(x − 3) ≤ 0, «για x < 1 γίνεται θετικό»: the sign of the exercise's own expression. */
function sign({ q, lines, put }: Page): void {
  const own = clauses(q).filter((c) => c.length === 1 && /[<>]/.test(c[0]) && /x/.test(c[0])), m = own.length === 1 ? /^(.+?)[<>]=?\s*0$/.exec(own[0][0].replace(/^.*(?:ανίσωση|ανισωση)\s*:?\s*/u, '')) : null, e = m ? parse(m[1]) : null;
  if (!one(e)) return;
  for (const l of lines.slice(1)) {
    if (/παραγοντα?ς|παρονομαστ|αριθμητ|(?<!\p{L})δεν(?!\p{L})|(?:θετικ|αρνητικ)\p{L}*\s+επι\s|και\s+(?:τα|οι)\s+δυο/u.test(l.b) || !/γινομεν|παραστασ|μελο|προσημο|πηλικ|κλασμα|τριωνυμ|πολυωνυμ/.test(l.b)) continue;
    let way = 0;
    for (const s of l.b.split(/,\s|;|\.\s|\s(?=για\s)|\s(?:ενω|και)\s(?=για|αν|οταν|στο)/u).reverse()) {
      const r = /(?:για|οταν|αν|στο)\s+(?:(-?[\d./]+)\s*<=?\s*)?x\s*(?:([<>])=?\s*(-?[\d./]+))?/u.exec(s) ?? /(?:στο|στα)()()()/.exec(s), w = /θετικ|(?:γινομενο|παρασταση|πηλικο|κλασμα)\s*>\s*0/.test(s) ? 1 : /αρνητικ|(?:γινομενο|παρασταση|πηλικο|κλασμα)\s*<\s*0/.test(s) ? -1 : 0;
      if (w) way = /θετικ.*αρνητικ|αρνητικ.*θετικ/.test(s) ? 0 : w;
      if (!r || !w || !way) continue;
      const i = /[(\[]\s*(-?\s*(?:∞|[\d./]+))\s*[,;]\s*(\+?-?\s*(?:∞|[\d./]+))\s*[)\]]/u.exec(s), num = (z: string) => (/∞/.test(z) ? (/-/.test(z) ? -Infinity : Infinity) : numberIn(z));
      let [a, b] = r[3] || r[1] ? [r[1] ? numberIn(r[1]) : r[2] === '>' ? numberIn(r[3]) : -Infinity, r[2] === '<' ? numberIn(r[3]) : r[1] && !r[3] ? NaN : Infinity] : i ? [num(i[1]), num(i[2])] : [NaN, NaN];
      if (r[1] && r[2] === '>') [a, b] = [NaN, NaN];
      if (!(a < b)) continue;
      const [lo, hi] = [Number.isFinite(a) ? a : (Number.isFinite(b) ? b : 0) - 9, Number.isFinite(b) ? b : (Number.isFinite(a) ? a : 0) + 9], vs = [0.04, 0.21, 0.5, 0.79, 0.96].map((k) => at(e, { x: lo + k * (hi - lo) }));
      if (vs.every((v) => Number.isFinite(v) && v * w < 0)) put(l.i, ['Σε αυτό το διάστημα το πρόσημο δεν είναι αυτό: δοκιμάστε έναν αριθμό του. Σε **διπλή** ρίζα το πρόσημο δεν αλλάζει.', 'The sign is not this one on this interval: try a number from it. At a **double** root the sign does not change.']);
    }
  }
}

/** x → −∞, «επειδή |x| = x». */
function modulus({ q, lines, put }: Page): void {
  const to = [...q.matchAll(/LIM«\s*([^»]*)»/gu)].map((m) => m[1].trim());
  if (to.length !== 1 || !/^-\s*∞$/.test(to[0])) return;
  for (const l of lines.slice(1)) if (/\|\s*x\s*\|\s*=\s*x(?![\p{L}\d*^(²³])/u.test(l.t) && !/x\s*>\s*0/.test(l.t)) put(l.i, ['Όταν $x\\to-\\infty$ είναι $x<0$, άρα $|x|=-x$.', 'When $x\\to-\\infty$ it is $x<0$, so $|x|=-x$.']);
}

/** √((x − 3)²) = x − 3, and with it a solution is gone. */
function under({ q, b0, all, lines, put }: Page): void {
  if (!/εξισωση|ανισωση|λυθ|λυσ|solve/.test(b0) || /ln|log|x\s*[<>]\s*-?\d/.test(all)) return;
  for (const l of lines.slice(1)) for (const c of l.c) if (c.length === 1 && /√|sqrt/.test(c[0]) && !/[<>≠±|]/.test(c[0])) {
    const s = parts(c[0]);
    for (let k = 1; k < s.length; k++) {
      const [p, r] = [parse(s[k - 1]), parse(s[k])];
      if (!one(p) || !one(r) || !/^√\s*\(|^\\?sqrt/.test(s[k - 1]) || /√|sqrt|\//.test(s[k]) || q.includes(s[k - 1]) && q.includes(s[k])) continue;
      const vs = SPREAD.concat(7.3, -8.1).map((x) => [at(p, { x }), at(r, { x })]);
      if (vs.every(([a, b]) => Number.isFinite(a) && close(a, Math.abs(b), 1e-6)) && vs.some(([, b]) => b < 0) && vs.some(([, b]) => b > 0)) put(l.i, ['Είναι $\\sqrt{A^2}=|A|$, όχι A: για τις τιμές όπου το A είναι αρνητικό βγαίνει $-A$, και έτσι χάνεται λύση.', '$\\sqrt{A^2}=|A|$, not A: where A is negative it gives $-A$, and a solution is lost this way.']);
    }
  }
}

/** y = 2x + 1, «στη γενική μορφή 2x + y + 1 = 0». */
function general({ q, lines, put }: Page): void {
  const line = (s: string) => { const z = parts(s), [l, r] = z.map(parse); if (z.length !== 2 || !l || !r || [...variablesIn(r, variablesIn(l))].sort().join() !== 'x,y') return null; const f = (x: number, y: number) => at(l, { x, y }) - at(r, { x, y }), e = f(0, 0), a = f(1, 0) - e, b = f(0, 1) - e; return [[2, 3], [-1.7, 4.1]].every(([x, y]) => close(f(x, y), a * x + b * y + e, 1e-7)) ? [a, b, e] : null; };
  const own = clauses(q).flatMap((c) => c).map((s) => attempt(() => line(s.replace(/^[ΕE]?\s*[\p{L}]?\s*:\s*/u, '')))).filter((z): z is number[] => Boolean(z));
  if (own.length !== 1) return;
  const [a, b, e] = own[0];
  for (const l of lines.slice(1)) {
    if (!/(?:γραφ\p{L}*|μορφη|φερν\p{L}*|δηλαδη|ισοδυναμ\p{L}*)/u.test(l.b) || !/μορφη|γραφ|φερν/.test(l.b) || unsure(l.b) || /εφαπτ|παραλλ|καθετ|ζητουμ|(?<!\p{L})ab|(?<!\p{L})αβ/u.test(l.b)) continue;
    const said = l.c.flatMap((c) => (c.length === 1 ? [attempt(() => line(c[0]))] : [])).filter((z): z is number[] => Boolean(z)), z = said[said.length - 1];
    if (z && [a, b].every((v, k) => close(Math.abs(v), Math.abs(z[k]), 1e-9)) && close(Math.abs(e), Math.abs(z[2]), 1e-9) && (!close(a * z[1], b * z[0], 1e-9) || !close(a * z[2], e * z[0], 1e-9) || !close(b * z[2], e * z[1], 1e-9))) put(l.i, ['Δεν είναι η ίδια ευθεία: όταν ένας όρος αλλάζει μέλος, αλλάζει και πρόσημο.', 'This is not the same line: a term that changes side changes sign too.']);
  }
}

/** υ = √(3α²/4) = 3α/2: with one letter in both, they are equal for every α or for none. */
function rooted({ lines, put }: Page): void {
  for (const l of lines.slice(1)) for (const c of l.c) if (c.length === 1 && /√|sqrt/.test(c[0]) && !/[<>≈≠±|]|LIM|∫/.test(c[0])) {
    const s = parts(lead(c[0]));
    if (s.length < 3 || !/^[\p{L}]\S{0,2}$/u.test(s[0])) continue;
    for (let k = 2; k < s.length; k++) {
      const [p, r] = [parse(s[k - 1]), parse(s[k])], v = p ? [...variablesIn(p)] : [];
      if (!p || !r || v.length !== 1 || [...variablesIn(r)].join() !== v[0] || v[0] === s[0]) continue;
      if (never((x) => at(p, { [v[0]]: x }), (x) => at(r, { [v[0]]: x }), [0.7, 1.3, 2.4, 3.9, 6.2]) && never((x) => at(p, { [v[0]]: x }), (x) => -at(r, { [v[0]]: x }), [0.7, 1.3, 2.4, 3.9, 6.2])) put(l.i, ['Αυτές οι δύο παραστάσεις δεν είναι ίσες: δοκιμάστε έναν αριθμό στη θέση του γράμματος. Στη ρίζα μπαίνει κάθε παράγοντας, και οι αριθμοί.', 'These two expressions are not equal: try a number in the place of the letter. The root applies to every factor, the numbers too.']);
    }
  }
}

/** x³ − 7x + 6 = (x − 1)(x² − 6): the exercise's polynomial, and a product that is not it. */
function product({ q, lines, put }: Page): void {
  const E = clauses(q).flatMap((c) => c).flatMap((s) => { const z = parts(s.replace(/^.*(?:εξίσωση|εξισωση|ανίσωση|ανισωση)\s*:?\s*/u, '')), n = parse(z[z.length - 1] === '0' ? z[0] : z.length === 2 && /^[PΡpfQ]\s*\(\s*x\s*\)$/u.test(z[0]) ? z[1] : '?'); return one(n) && !/ημ|συν|εφ|ln|log|√|\/|\^\s*\(?-?x|e\s*\^/.test(s) ? [n] : []; });
  if (E.length !== 1) return;
  for (const l of lines.slice(1)) if (!unsure(l.b)) for (const c of l.c) if (c.length === 1 && !/[<>≈≠]/.test(c[0])) {
    const s = parts(lead(c[0])), ns = s.map((z) => parse(z));
    for (let k = 1; k < s.length; k++) {
      const [p, r] = [ns[k - 1], ns[k]];
      if (one(p) && one(r) && /\)\s*\*?\s*\(|x\s*\*?\s*\(/.test(s[k]) && always((x) => at(p, { x }), (x) => at(E[0], { x })) && never((x) => at(p, { x }), (x) => at(r, { x }), SPREAD.filter((x) => Math.abs(at(p, { x }) - at(r, { x })) > 1e-9), 8)) put(l.i, ['Το γινόμενο δεν δίνει αυτό το πολυώνυμο: κάντε τις πράξεις για έλεγχο. Στο σχήμα Horner η δύναμη που λείπει θέλει 0.', 'The product does not give this polynomial: multiply it out to check. In Horner\'s scheme a missing power needs a 0.']);
    }
  }
}

/** The value of λ that must be left out: no quadratic, the same line, the same direction. */
function excluded({ q, b0, lines, put }: Page): void {
  const v = /(?<!\p{L})([λμκακ])(?!\p{L})/u.exec(q.replace(/\p{L}{3,}/gu, ' '))?.[1];
  if (!v) return;
  const zeros = (f: (k: number) => number) => { const out: number[] = []; for (let k = -240; k <= 240; k++) { const x = k / 12; if (Math.abs(f(x)) < 1e-9) out.push(x); } return out; };
  let bad: number[] = [], say: Say | null = null;
  const eq = clauses(q).flat().flatMap((s) => { const z = parts(s.replace(/^.*(?:εξίσωση|εξισωση|τριώνυμο|τριωνυμο)\s*:?\s*/u, '')), [l, r] = z.map(parse); return z.length === 2 && l && r && [...variablesIn(r, variablesIn(l))].sort().join() === ['x', v].sort().join() ? [(x: number, k: number) => at(l, { x, [v]: k }) - at(r, { x, [v]: k })] : []; });
  if (eq.length === 1 && /(?:δυο|2)\s+(?:πραγματικες\s+)?(?:και\s+)?(?:ανισες|διαφορετικες|ριζες|λυσεις|διακεκριμενες)/.test(b0)) {
    const g = eq[0], A = (k: number) => (g(1, k) + g(-1, k)) / 2 - g(0, k), B = (k: number) => (g(1, k) - g(-1, k)) / 2;
    if (Math.abs(A(1.37)) + Math.abs(A(-2.71)) > 1e-9 && [0.7, 2.9].every((k) => close(g(3, k), 9 * A(k) + 3 * B(k) + g(0, k), 1e-7))) { bad = zeros(A).filter((k) => B(k) ** 2 - 4 * A(k) * g(0, k) > 1e-9); say = [`Πρέπει και ο συντελεστής του $x^2$ να **μην είναι 0**: για $${v}=§$ η εξίσωση γίνεται πρώτου βαθμού και δεν έχει δύο ρίζες. Αυτή η τιμή εξαιρείται.`, `The coefficient of $x^2$ must **not be 0** either: for $${v}=§$ the equation is of the first degree and has no two roots. This value is left out.`]; }
  } else if (/οξεια|αμβλεια/.test(b0) && /διανυσμ/.test(b0)) {
    const vs = [...q.matchAll(/(?<!\p{L})[\p{Ll}]\s*(?:→|\u20d7)?\s*=\s*\(\s*([^(),;=]+)\s*[,;]\s*([^(),;=]+)\s*\)/gu)].map((m) => [parse(m[1]), parse(m[2])]);
    if (vs.length === 2 && vs.flat().every((n) => n && [...variablesIn(n)].every((z) => z === v))) { const w = (k: number) => vs.map(([x, y]) => [at(x!, { [v]: k }), at(y!, { [v]: k })]), s = /οξεια/.test(b0) ? 1 : -1; bad = zeros((k) => { const [a, b] = w(k); return a[0] * b[1] - a[1] * b[0]; }).filter((k) => { const [a, b] = w(k); return (a[0] * b[0] + a[1] * b[1]) * s > 1e-9; }); say = s > 0 ? [`Για $${v}=§$ τα διανύσματα είναι ομόρροπα και η γωνία είναι $0$, όχι οξεία: αυτή η τιμή εξαιρείται.`, `For $${v}=§$ the vectors have the same direction and the angle is $0$, not acute: this value is left out.`] : [`Για $${v}=§$ τα διανύσματα είναι αντίρροπα και η γωνία είναι $180°$, όχι αμβλεία: αυτή η τιμή εξαιρείται.`, `For $${v}=§$ the vectors have opposite directions and the angle is $180°$, not obtuse: this value is left out.`]; }
  } else if (/παραλληλ/.test(b0) && /ευθει/.test(b0) && !/διανυσμ/.test(b0)) {
    const ls = [...q.matchAll(/(?<!\p{L})y\s*=\s*([^=,;:]+?)(?=\s*(?:$|[,;.]|\s\p{L}{2,}))/gu)].map((m) => parse(m[1]));
    if (ls.length === 2 && ls.every((n) => n && [...variablesIn(n)].every((z) => z === v || z === 'x'))) { const f = (n: Node, x: number, k: number) => at(n, { x, [v]: k }), d = (x: number) => (k: number) => f(ls[0]!, x, k) - f(ls[1]!, x, k); bad = zeros((k) => Math.abs(d(1)(k) - d(0)(k)) + Math.abs(d(0)(k))); say = [`Για $${v}=§$ οι δύο εξισώσεις δίνουν την **ίδια** ευθεία: οι ευθείες ταυτίζονται και η τιμή απορρίπτεται.`, `For $${v}=§$ the two equations give the **same** line: the lines coincide and the value is rejected.`]; }
  }
  if (bad.length !== 1 || !say) return;
  const k = bad[0], w = String(+k.toFixed(6)), rest = lines.slice(1).map((l) => l.b).join('\n');
  if (/≠|\\neq?|!=|πρωτοβαθμι|πρωτου\s+βαθμου|εξαιρ|ταυτιζ|ομορροπ|αντιρροπ|απορρ|διαφορετικ\p{L}*\s+(?:του|απο)|εκτος|∪|-\s*\{/u.test(rest) && !/β\s*≠\s*0/.test(rest)) return;
  const L = String.raw`(?<!\p{L})${v}`, last = [...lines.slice(1)].reverse().find((l) => {
    if (!/αρα|επομενως|τελικα|συνεπως|οποτε|λοιπον|για\s+καθε|∈|ζητουμεν/.test(l.b)) return false;
    const vals = [...l.t.matchAll(new RegExp(String.raw`${L}\s*=\s*(-?[\d./]+)(?![\d\p{L}*^(/√])`, 'gu'))].map((m) => numberIn(m[1]));
    if (vals.length) return vals.some((z) => close(z, k, 1e-9));
    const i = new RegExp(String.raw`${L}\s*∈\s*[(\[]\s*(-\s*∞|-?[\d./]+)\s*[,;]\s*(\+?\s*∞|-?[\d./]+)\s*[)\]]`, 'u').exec(l.t), r = new RegExp(String.raw`(?:(-?[\d./]+)\s*<=?\s*)?${L}\s*(?:([<>])=?\s*(-?[\d./]+))?(?![\d\p{L}*^(/√])`, 'u').exec(l.t);
    if (i) return (/∞/.test(i[1]) || numberIn(i[1]) < k) && (/∞/.test(i[2]) || numberIn(i[2]) > k);
    return Boolean(r && (r[1] || r[3])) && (!r![1] || numberIn(r![1]) < k) && (!r![3] || (r![2] === '<' ? k < numberIn(r![3]) : k > numberIn(r![3])));
  });
  if (last) put(last.i, say.map((s) => s.replace('§', w)) as unknown as Say);
}

/** γ = −λ, and Δ = 16 − 4λ. */
function discriminant({ q, lines, put }: Page): void {
  const v = /(?<!\p{L})([λμκα])(?!\p{L})/u.exec(q.replace(/\p{L}{3,}/gu, ' '))?.[1];
  if (!v) return;
  const eqs = [q, ...lines.slice(1).map((l) => l.t)].flatMap((t) => clauses(t).flat()).flatMap((s) => { const z = parts(s.replace(/^.*(?:εξίσωση|εξισωση|τριώνυμο|τριωνυμο)\s*:?\s*/u, '')), [l, r] = z.map(parse); return z.length === 2 && l && r && [...variablesIn(r, variablesIn(l))].sort().join() === ['x', v].sort().join() ? [(x: number, k: number) => at(l, { x, [v]: k }) - at(r, { x, [v]: k })] : []; });
  const D = eqs.slice(0, 1).map((g) => { const A = (k: number) => (g(1, k) + g(-1, k)) / 2 - g(0, k), B = (k: number) => (g(1, k) - g(-1, k)) / 2; return [0.7, 2.9].every((k) => close(g(3, k), 9 * A(k) + 3 * B(k) + g(0, k), 1e-7)) ? (k: number) => B(k) ** 2 - 4 * A(k) * g(0, k) : null; })[0];
  if (!D || eqs.length > 1 || /ανισωση/.test(bare(q))) return;
  for (const l of lines.slice(1)) for (const c of l.c) if (c.length === 1 && /^(?:Δ|\\Delta)(?:_x)?\s*=/.test(c[0]) && !/[<>≠]/.test(c[0])) {
    for (const s of parts(c[0]).slice(1)) {
      const n = parse(s);
      if (!one(n, v)) continue;
      const vs = [0.7, 1.9, -1.3, 3.1, -2.6].map((k) => [at(n, { [v]: k }), D(k)]), r = vs[0][0] / vs[0][1];
      if (vs.every((z) => z.every(Number.isFinite)) && !(r > 0 && vs.every(([a, b]) => close(a, r * b, 1e-6)))) put(l.i, ['Η διακρίνουσα δεν είναι αυτή: $Δ=β^2-4αγ$, με τους συντελεστές **μαζί με τα πρόσημά τους**.', 'The discriminant is not this: $Δ=b^2-4ac$, with the coefficients **together with their signs**.']);
    }
  }
}

export function recalled(p: Page): void {
  for (const f of [composed, factor, bounds, hospital, ends, constant, square, chained, sign, modulus, under, general, rooted, product, excluded, discriminant]) try { f(p); } catch { /* what cannot be read is not judged */ }
}
