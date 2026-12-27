import type { Page } from './claims';
import { variablesIn, type Node } from './equivalence';
import { clauses, close, goes, numberIn, parse, type Say } from './lines';
import { areaOf, at, attempt, below, differ, limitOf, scan, whereOf, type Rel, type Where } from './truth';

/**
 * What a line says in words about the exercise's own function, inequality or integral («είναι συνεχής στο [0, 2]»,
 * «έχει ακριβώς μία ρίζα», «το τριώνυμο είναι θετικό έξω από τις ρίζες», «πεδίο ορισμού το R»), held against the numbers.
 */
export const only = (n: Node | null | undefined, v = 'x'): n is Node => Boolean(n) && [...variablesIn(n!)].join() === v;
export const plain = (n: Node | null | undefined): n is Node => Boolean(n) && !variablesIn(n!).size;
export const denied = (b: string) => /(?<!\p{L})(?:δεν|οχι|αν(?!\s*=)|εστω|υποθετ\p{L}*|υποθεσ\p{L}*|λαθος|ψευδ\p{L}*|ατοπο|αδυνατ\p{L}*|ουτε|λεγανε|θα\s+επρεπε)(?!\p{L})/u.test(b.replace(/αν\s+και\s+μονο\s+αν/g, ''));
const SPREAD = [0.31, 0.77, 1.23, 1.9, 2.6, 3.7, 5.2, 8.3, -0.4, -1.3, -2.2, -3.9, -7.1];
const slope = (f: (x: number) => number, x: number) => (f(x + 1e-5) - f(x - 1e-5)) / 2e-5;
const END = String.raw`(?=\s*(?:$|[.,;]\s|[.;]$|\s(?:και|με|να|στο|για|οπου|όπου|αν|όταν|οταν|ειναι|είναι|τεμνει|τέμνει|and|x\s*[<>≥≤∈≠])(?!\p{L})))`;
/** The one formula the exercise gives for a name. */
export const formulaOf = (q: string, name: string, v = 'x'): Node | null => { const all = [...q.matchAll(new RegExp(String.raw`(?<!\p{L})(?<!∘\s?)${name}\s*\(\s*${v}\s*\)\s*=\s*([^=<>⇔;:\n]+?)${END}`, 'gu'))], n = all.length === 1 ? parse(all[0][1]) : null; return only(n, v) ? n : null; };

/* ---------- Sets of numbers ---------- */

const EDGE = String.raw`(?:[-+]?\s*∞|-?\s*(?:[\d.]+|√?\(?\d+\)?|[eπ])(?:\s*[/*]?\s*(?:\d+|π|e))?(?:\s*\^\s*\(?-?\d+\)?)?|\(\s*-?\d+\s*/\s*\d+\s*\))`;
const GAP = String.raw`([\[(])\s*(${EDGE})\s*[,;]\s*(${EDGE})\s*([\])])`;
const edge = (s: string) => (/∞/.test(s) ? (/-/.test(s) ? -Infinity : Infinity) : numberIn(s));
/** (−∞, 2] ∪ (3, 5), ℝ, ℝ − {1}. Null when no set is written. */
export function setIn(t0: string): Where | null {
  const t = t0.replace(/(?<=[-+,;]\s*)[oοО]{2}(?!\p{L})/gu, '∞');
  const minus = /[-−\\]\s*\{\s*([^{}]*)\}/u.exec(t), out = minus ? minus[1].split(/[,;]\s*/).map((z) => numberIn(z)) : [];
  const rest = minus ? t.replace(minus[0], ' ') : t, side = String.raw`((?:[^()[\]{},;∪∈=<>≤≥]|\([^()[\]{},;]*\))+)`;
  const gaps = [...rest.matchAll(new RegExp(String.raw`([\[(])\s*${side}\s*[,;]\s*${side}\s*([\])])`, 'gu'))].map((m) => ({ lo: edge(m[2]), hi: edge(m[3]), l: m[1] === '[', h: m[4] === ']' }));
  // (−∞, −5] ∪ {−2} ∪ [3, +∞): a point of its own.
  const points = [...rest.matchAll(/\{\s*([^{}]*)\}/gu)].flatMap((m) => m[1].split(/[,;]\s*/).map((z) => numberIn(z)));
  const joins = (rest.match(/∪|(?<!\p{L})U(?!\p{L})|\sή\s/gu) ?? []).length, whole = /(?<![\p{L}\d])[RℝΡ](?![\p{L}\d*₊₋+^'])/u.test(rest);
  if ([...out, ...points].some((v) => !Number.isFinite(v)) || gaps.some((g) => Number.isNaN(g.lo) || Number.isNaN(g.hi) || g.lo > g.hi)) return null;
  // Every piece is read, or the set is not judged.
  if (joins !== Math.max(0, gaps.length + (points.length ? (rest.match(/\{/g) ?? []).length : 0) - 1)) return null;
  if (!gaps.length) { if (points.length || !whole) return null; gaps.push({ lo: -Infinity, hi: Infinity, l: false, h: false }); }
  const on = (a: number, b: number) => a === b || Number.isFinite(b) && close(a, b, 1e-9);
  return { at: (x) => !out.some((v) => on(v, x)) && (points.some((v) => on(v, x)) || gaps.some((g) => (on(x, g.lo) ? g.l : x > g.lo) && (on(x, g.hi) ? g.h : x < g.hi))), edges: [...out, ...points, ...gaps.flatMap((g) => [g.lo, g.hi])].filter(Number.isFinite), wavy: false };
}
const REL = /<=|>=|≤|≥|<|>|=/g;
const claim = (s: string) => { const rels = (s.match(REL) ?? []).map((r) => ({ '≤': '<=', '≥': '>=' } as Record<string, Rel>)[r] ?? r as Rel); return { sides: s.split(REL).map((z) => z.trim()), rels }; };
/** What the exercise asks to be solved: one relation in x, over all the numbers. */
export function asked({ q, b0 }: Page): { where: Where; eq: boolean; text: string } | null {
  if (!/λυθ|λυσ|για\s+ποι|τιμες\s+του\s+x|solve/.test(b0) || /ακερ|φυσικ|κοιν|συναληθ|συστημα|∈|διαστημα|παραμετρ|(?:θετικ|αρνητικ)\p{L}*\s+(?:λυσ|ριζ)/u.test(b0)) return null;
  const all = clauses(q.replace(/^.*?(?:αν[ίι]σωση|εξ[ίι]σωση|ισχ[ύυ]ει)\s*:?\s*/iu, '')).filter((c) => c.some((s) => /[=<>≤≥]/.test(s)));
  if (all.length !== 1 || all[0].length !== 1 || /±|lim|LIM|∫/.test(all[0][0])) return null;
  const c = claim(all[0][0]), ns = c.sides.map(parse);
  if (c.rels.length !== 1 || ns.some((n) => !n || [...variablesIn(n)].some((v) => v !== 'x'))) return null;
  const where = attempt(() => whereOf([c], 'x'));
  return where ? { where, eq: c.rels[0] === '=', text: all[0][0] } : null;
}
/** The set the solution ends with is not the set of the solutions. */
function solved(p: Page): void {
  const a = asked(p);
  if (!a) return;
  const { lines, put } = p, l = [...lines.slice(1)].reverse().find((z) => /[∈=<>≤≥]|[([].*[,;].*[\])]/.test(z.t));
  if (!l || !/(?<!\p{L})(?:αρα|λυσ\p{L}*|τελικα|επομενως|συνεπως|οποτε|δηλαδη|ωστε|τοτε|συνολο|αληθευει|ισχυει)(?!\p{L})|∈/u.test(l.b) || /ανηκει|περιορισμ|πρεπει|απορρ|δεκτ|εξαιρ|κοιν|συναληθ|εκτος|προσημ|παραγοντ|γινομεν|μηδενιζ/.test(l.b)) return;
  // «1 ≤ x ≤ 5 και x ≠ 1, άρα x ∈ (1, 5]»: what comes last is the answer.
  const end = l.t.split(/(?<!\p{L})(?:άρα|αρα|δηλαδή|δηλαδη|οπότε|οποτε|επομένως|επομενως)(?!\p{L})|⇔/u).filter((z) => /[∈=<>≤≥]|[([].*[,;].*[\])]/.test(z)).pop() ?? l.t;
  if (/≠|!=/.test(end)) return;
  const t = end.replace(/,?\s*(?:[κkνn](?:\s*,\s*[κkνn])*)\s*∈\s*[ZℤΖ]/gu, ''), said = /[([][^()[\]]*[,;][^()[\]]*[\])]|[RℝΡ](?!\p{L})/u.test(t) && !/x\s*[<>=≤≥]|[<>≤≥]\s*x/.test(t) ? setIn(t) : (() => { const cs = clauses(t).filter((c) => c.some((s) => /[=<>≤≥]/.test(s))); return cs.length === 1 && cs[0].every((s) => /^[^=<>≤≥]*(?:[=<>≤≥]+)?\s*x\s*(?:[=<>≤≥]|$)/u.test(s) && !/f\s*\(/.test(s)) ? attempt(() => whereOf(cs[0].map(claim), 'x')) : null; })();
  if (!said) return;
  // 2^512 is no number here, and that is the computer's trouble.
  const e = differ(a.where, said), far = (v: number | null) => (v !== null && Math.abs(v) > 60 && attempt(() => claim(a.text).sides.some((s) => !Number.isFinite(at(parse(s)!, { x: v })))) ? null : v), d = { lost: far(e.lost), extra: far(e.extra) }, hole = d.extra !== null && !a.where.at(d.extra) ? attempt(() => { const c = claim(a.text); return c.sides.some((s) => !Number.isFinite(at(parse(s)!, { x: d.extra! })) || below(parse(s)!).some((n) => Math.abs(at(n, { x: d.extra! })) < 1e-9)); }) : false;
  const show = (v: number) => (Math.abs(v / Math.PI * 12 - Math.round(v / Math.PI * 12)) < 1e-7 && Math.abs(v) > 1e-9 ? `${+(v / Math.PI).toFixed(4)}π` : String(+v.toFixed(3)).replace('.', '{,}'));
  if (hole) put(l.i, [`Το $x=${show(d.extra!)}$ είναι μέσα στην απάντηση, όμως εκεί η αρχική παράσταση **δεν ορίζεται**: μηδενίζει παρονομαστή ή βγαίνει από το πεδίο ορισμού. Πρέπει να εξαιρεθεί.`, `$x=${show(d.extra!)}$ is in the answer, but there the original expression is **not defined**: it makes a denominator zero or leaves the domain. It must be left out.`]);
  else if (!a.eq && d.extra !== null) put(l.i, [`Δοκιμάστε $x=${show(d.extra)}$: είναι μέσα στην απάντηση, αλλά δεν επαληθεύει την αρχική ανίσωση.`, `Try $x=${show(d.extra)}$: it is in the answer, but it does not satisfy the original inequality.`]);
  else if (!a.eq && d.lost !== null) put(l.i, [`Δοκιμάστε $x=${show(d.lost)}$: επαληθεύει την αρχική ανίσωση, αλλά λείπει από την απάντηση.`, `Try $x=${show(d.lost)}$: it satisfies the original inequality, but it is missing from the answer.`]);
}

/** «Το τριώνυμο είναι θετικό έξω από τις ρίζες», for −x² + 5x − 6; P(x) > 0 στο (−∞, 1), for (x − 1)²(x − 3). */
function between({ q, lines, put }: Page): void {
  const own = clauses(q).flat().flatMap((s) => { const m = /^([^=<>≤≥]+?)\s*(?:<=|>=|[<>≤≥])\s*0$/.exec(s), n = m ? parse(m[1]) : null; return only(n) ? [n] : []; }), named = formulaOf(q, '[fPΡ]');
  const E = own.length === 1 ? own[0] : named;
  if (!E) return;
  const g = (x: number) => at(E, { x }), c = g(0), a = (g(1) + g(-1)) / 2 - c, quad = [2.3, -3.7, 5].every((x) => close(g(x), a * x * x + (g(1) - g(-1)) / 2 * x + c, 1e-9)) && Math.abs(a) > 1e-9 && ((g(1) - g(-1)) / 2) ** 2 > 4 * a * c;
  for (const l of lines.slice(1)) {
    if (denied(l.b)) continue;
    const m = quad ? /(θετικ|αρνητικ)\p{L}*\s+(?:μονο\s+)?(εξω\s+απο|εκτος|αναμεσα|μεταξυ|εντος|μεσα)\s+(?:(?:απο|σε?|στις|τις|των|στα)\s+)*(?:δυο\s+)?ριζ/u.exec(l.b) : null;
    if (m && !/ετεροσημ|ομοσημ/.test(l.b)) { const out = /εξω|εκτος/.test(m[2]), pos = m[1] === 'θετικ'; if (pos !== (a > 0 === out)) put(l.i, ['Το τριώνυμο έχει το πρόσημο του α **έξω** από τις ρίζες και το αντίθετο ανάμεσά τους. Εδώ δείτε το πρόσημο του συντελεστή του $x^2$.', 'A quadratic has the sign of a **outside** its roots and the opposite between them. Look at the sign of the coefficient of $x^2$ here.']); }
    for (const z of l.t.matchAll(new RegExp(String.raw`(?<!\p{L})[PΡfΠ]\s*\(\s*x\s*\)\s*([<>])\s*0\s+(?:στο|για\s+x\s*∈|όταν\s+x\s*∈|οταν\s+x\s*∈)\s*(?:διάστημα\s+|διαστημα\s+)?(${GAP})`, 'gu'))) {
      const s = setIn(z[2]), xs = [...Array(400).keys()].map((k) => -20.013 + k / 10).filter((x) => s?.at(x)), vs = xs.map(g).filter(Number.isFinite), up = z[1] === '>' ? 1 : -1;
      if (vs.length > 3 && vs.filter((v) => v * up < 0).length > 0.2 * vs.length && (!named || own.length)) put(l.i, ['Σε αυτό το διάστημα το πρόσημο είναι το αντίθετο. Δοκιμάστε έναν αριθμό του. Σε **διπλή** ρίζα το πρόσημο δεν αλλάζει.', 'On this interval the sign is the opposite. Try one of its numbers. At a **double** root the sign does not change.']);
    }
  }
}

/* ---------- Functions ---------- */

/** «f(x) = x² + 1 για x ≤ 1 και f(x) = 2x + 3 για x > 1», or a single formula. */
export function functionOf(q: string, fx: Node | null): { f: (x: number) => number; pieces: boolean } | null {
  const at_ = String.raw`\s*,?\s*(?:για|αν|όταν|οταν|if|for)?\s*(?:κάθε\s+|καθε\s+)?x\s*(<=|>=|≤|≥|<|>|=|≠)\s*(-?[\d./]+)`, ps = [...q.matchAll(new RegExp(String.raw`(?:f\s*\(\s*x\s*\)\s*=\s*\{?|[,;{]\s*|\s(?:και|ενώ|ενω)\s+)\s*([^=<>≤≥;{}]*?x?[^=<>≤≥;{}]*?)${at_}`, 'gu'))].map((m) => ({ n: parse(m[1].replace(/^(?:και|f\s*\(\s*x\s*\)\s*=)\s*/u, '').trim()), r: m[2], v: numberIn(m[3]) }));
  if (ps.length === 2 && ps.every((p) => p.n && [...variablesIn(p.n)].every((v) => v === 'x') && Number.isFinite(p.v)) && ps[0].v === ps[1].v && !ps.some((p) => p.r === '≠') === !ps.some((p) => p.r === '=')) {
    const on = (r: string, x: number, v: number) => (r === '=' ? x === v : r === '≠' ? x !== v : /=|≤|≥/.test(r) && x === v || (/<|≤/.test(r) ? x < v : x > v));
    return { f: (x) => { const p = ps.find((z) => on(z.r, x, z.v)); return p ? at(p.n!, { x }) : NaN; }, pieces: true };
  }
  if (!only(fx)) return null;
  const no = below(fx);
  return { f: (x) => (no.some((n) => Math.abs(at(n, { x })) < 1e-12) ? NaN : at(fx, { x })), pieces: false };
}
const narrowed = (q: string) => /∈|(?<!\p{L})x\s*(?:<|>|≤|≥|≠)|(?:<|>|≤|≥)=?\s*x(?!\p{L})|[[(]\s*-?[\d./π∞]+\s*[,;]\s*\+?[\d./π∞]+\s*[\])]/u.test(q);

function told({ q, b0, lines, fx, put }: Page): void {
  const F = functionOf(q, fx);
  if (!F) return;
  const { f } = F, whole = !F.pieces && !narrowed(q);
  for (const l of lines.slice(1)) {
    const no = denied(l.b), say = (g: string, e: string) => put(l.i, [g, e]);
    // −x ∈ Α, where 1 is out and −1 is in.
    if (!no && whole && /-\s*x\s*∈|(?:πεδιο|συνολο)\p{L}*\s+(?:ορισμου\s+)?(?:\p{L}\s+)?ειναι\s+συμμετρικο/u.test(l.b)) { const x = [...Array(121).keys()].map((k) => k / 6).find((v) => Number.isFinite(f(v)) !== Number.isFinite(f(-v))); if (x !== undefined) say(`Το πεδίο ορισμού δεν είναι συμμετρικό ως προς το 0: από τα $${+x.toFixed(2)}$ και $-${+x.toFixed(2)}$ μόνο το ένα ανήκει σε αυτό. Άρα η f δεν είναι ούτε άρτια ούτε περιττή.`, `The domain is not symmetric about 0: of $${+x.toFixed(2)}$ and $-${+x.toFixed(2)}$ only one is in it. So f is neither even nor odd.`); }
    // «f παραγωγίσιμη στο 2», «συνεχής στο 1».
    const m = /(?<!\p{L})(παραγωγισιμη|συνεχης)\s+(?:και\s+\p{L}+\s+)?στο\s+(?:σημειο\s+)?(?:x(?:_?0|ο)?\s*=\s*)?(-?\d+(?:[.,/]\d+)?)(?![\d,.]*\d|\s*[*^/])/u.exec(l.b), a = m ? numberIn(m[2]) : NaN;
    if (m && !no && !/[;?](?:\s|$)|⇔/.test(l.t.slice(l.t.search(/συνεχ|παραγωγ/iu))) && !/ποι[αοεη]|ωστε|προσδιορ/.test(b0) && !(!F.pieces && new RegExp(String.raw`f\s*\(\s*${m[2]}\s*\)\s*=`, 'u').test(q))) {
      const [v, r, s] = [f(a), f(a + 1e-7), f(a - 1e-7)], jump = !Number.isFinite(v) || Number.isFinite(r) && Number.isFinite(s) && Math.max(Math.abs(r - v), Math.abs(s - v)) > 1e-3;
      if (jump && Number.isFinite(r + s)) say(m[1] === 'συνεχης' ? `Η f δεν είναι συνεχής στο ${m[2]}: τα πλευρικά όρια και η τιμή $f(${m[2]})$ δεν είναι όλα ίσα.` : `Η f δεν είναι συνεχής στο ${m[2]}, άρα δεν είναι ούτε παραγωγίσιμη εκεί. Ελέγξτε πρώτα τη συνέχεια: τα πλευρικά όρια της $f'$ δεν αρκούν.`, m[1] === 'συνεχης' ? `f is not continuous at ${m[2]}: the one-sided limits and the value $f(${m[2]})$ are not all equal.` : `f is not continuous at ${m[2]}, so it is not differentiable there either. Check continuity first: the one-sided limits of $f'$ are not enough.`);
      else if (m[1] === 'παραγωγισιμη' && !jump) { const [p, w] = [(f(a + 1e-6) - v) / 1e-6, (v - f(a - 1e-6)) / 1e-6]; if (Number.isFinite(p + w) && Math.abs(p - w) > 0.01 * Math.max(1, Math.abs(p)) && Math.abs(p) < 1e3) say(`Τα πλευρικά όρια του λόγου $\\frac{f(x)-f(${m[2]})}{x-${m[2]}}$ είναι διαφορετικά, άρα η f **δεν** είναι παραγωγίσιμη στο ${m[2]}. Δεν αρκεί να είναι πραγματικοί αριθμοί: πρέπει να είναι ίσα.`, `The one-sided limits of $\\frac{f(x)-f(${m[2]})}{x-${m[2]}}$ are different, so f is **not** differentiable at ${m[2]}. Being real numbers is not enough: they must be equal.`); }
    }
    // Continuous, or Bolzano, on an interval where f is not everywhere defined.
    const g = !no && /συνεχης|bolzano|μπολζανο/.test(l.b) ? new RegExp(String.raw`στο\s+(?:διάστημα\s+|διαστημα\s+)?\[\s*(-?[\d./]+)\s*[,;]\s*(-?[\d./]+)\s*\]`, 'u').exec(l.t) : null;
    if (g && !F.pieces) { const [lo, hi] = [numberIn(g[1]), numberIn(g[2])], bad = [...Array(841).keys()].map((k) => lo + (hi - lo) * k / 840).find((x) => !Number.isFinite(f(+x.toFixed(9)))); if (bad !== undefined) say(`Η f δεν ορίζεται σε όλο το $[${g[1]},\\,${g[2]}]$: λείπει το $${+bad.toFixed(3)}$. Άρα δεν είναι συνεχής εκεί και το θεώρημα δεν εφαρμόζεται.`, `f is not defined on all of $[${g[1]},\\,${g[2]}]$: $${+bad.toFixed(3)}$ is missing. So it is not continuous there and the theorem does not apply.`); }
    // «κυρτή, άρα κάτω από την εφαπτομένη».
    if (!no && /(?<!\p{L})κυρτη(?!\p{L})[^.]*κατω\s+απο\s+(?:την|καθε)\s+εφαπτομεν/u.test(l.b) || !no && /(?<!\p{L})κοιλη(?!\p{L})[^.]*πανω\s+απο\s+(?:την|καθε)\s+εφαπτομεν/u.test(l.b)) say('Είναι το αντίθετο: η γραφική παράσταση μιας **κυρτής** συνάρτησης είναι **πάνω** από κάθε εφαπτομένη της, και μιας κοίλης κάτω (εκτός από το σημείο επαφής).', 'It is the opposite: the graph of a **convex** function lies **above** each of its tangents, and of a concave one below (except at the point of contact).');
    // The greatest and the least value of a wave.
    if (only(fx) && whole && /ημ|συν|sin|cos/.test(q)) {
      const xs = (k: number) => [...Array(4001).keys()].map((j) => f((j / 4000 - 0.5) * k * Math.PI)), [p, r] = [xs(24), xs(96)], ends = [Math.max(...p), Math.min(...p)];
      if (p.every(Number.isFinite) && close(ends[0], Math.max(...r), 1e-3) && close(ends[1], Math.min(...r), 1e-3)) for (const [re, v, w, e] of [[/μεγιστ\p{L}*|(?<!\p{L})max/u, ends[0], 'μέγιστη', 'greatest'], [/ελαχιστ\p{L}*|(?<!\p{L})min/u, ends[1], 'ελάχιστη', 'least']] as const) {
        const z = no ? null : new RegExp(String.raw`(?:${re.source})\s*(?:(?:τιμη|της|f|η|το|ειναι|ισουται|με|=|:)\s*)*(-?\s*\d+(?:[.,/]\d+)?)(?!\s*[\d*/^(πp]|\p{L})`, 'u').exec(l.b);
        if (z && !close(numberIn(z[1]), v, 5e-3) && !/οταν|για\s+x/.test(l.b.slice(z.index, z.index + z[0].length))) say(`Η ${w} τιμή δεν είναι αυτή: από το $-1\\le$ ημ, συν $\\le1$ βγάλτε τα όρια **όλης** της παράστασης, μαζί με τον σταθερό όρο.`, `This is not the ${e} value: from $-1\\le$ sin, cos $\\le1$ work out the bounds of the **whole** expression, with the constant term.`);
      }
    }
    if (only(fx) && !F.pieces && /περιοδ|(?<!\p{L})τ\s*=/u.test(l.b) && !no) { const z = /(?<!\p{L})[TΤ]\s*=\s*(?:[^=]*=\s*)*([^=;,]+?)(?:\s+(?:και|sec|s)(?!\p{L}).*|[.,;].*)?$/u.exec(l.t), T = z ? numberIn(z[1]) : NaN; if (T > 0 && !/ημ[^x]*x[^x]*x/.test('') && SPREAD.map((x) => [f(x), f(x + T)]).filter((v) => v.every(Number.isFinite)).some(([u, w]) => !close(u, w, 1e-6)) && /ημ|συν|εφ|sin|cos|tan/.test(q)) say('Αυτός ο αριθμός δεν είναι περίοδος: η $ημ(ωx)$ και η $συν(ωx)$ έχουν περίοδο $T=\\frac{2π}{ω}$. Εδώ δείτε τι πολλαπλασιάζει το x.', 'This number is not a period: $\\sin(ωx)$ and $\\cos(ωx)$ have period $T=\\frac{2π}{ω}$. See what multiplies x here.'); }
    // An antiderivative whose derivative is not f.
    if (only(fx) && /αρχικη|παραγουσα/.test(l.b) && !no) for (const z of l.t.matchAll(/(?<!\p{L})F\s*\(\s*x\s*\)\s*=\s*([^=,;<>]+)/gu)) { const n = parse(z[1].replace(/\+\s*[cC]\s*$/, '').replace(/\.\s*$/, '')); if (only(n)) { const vs = SPREAD.map((x) => [slope((y) => at(n, { x: y }), x), f(x)]).filter((v) => v.every(Number.isFinite)); if (vs.length > 3 && vs.some(([u, v]) => !close(u, v, 1e-4))) say('Παραγωγίστε την: η $F\'(x)$ δεν είναι η $f(x)$, άρα αυτή δεν είναι αρχική της f.', 'Differentiate it: $F\'(x)$ is not $f(x)$, so this is not an antiderivative of f.'); } }
  }
}

/** «Έχει ακριβώς μία πραγματική ρίζα»: they are counted. */
function counted(p: Page): void {
  const { q, lines, put } = p, es = clauses(q).flat().flatMap((s) => { const m = /^([^=<>≤≥]+)=([^=<>≤≥]+)$/.exec(s), [l, r] = m ? [parse(m[1]), parse(m[2])] : [null, null]; return l && r && [...variablesIn(l), ...variablesIn(r)].every((v) => v === 'x') && variablesIn(l).size + variablesIn(r).size ? [(x: number) => at(l, { x }) - at(r, { x })] : []; });
  if (es.length !== 1 || narrowed(q) || /ημ|συν|εφ|sin|cos|tan|f\s*\(/.test(q)) return;
  const s = scan(es[0], false), n = s.zeros.length;
  if (s.runs || s.ends.length) return;
  for (const l of lines.slice(1)) {
    const m = denied(l.b) ? null : /ακριβως\s+(μια|ενα|δυο|τρεις|τεσσερις|\d)\s+(?:(?:πραγματικ\p{L}*|διαφορετικ\p{L}*)\s+)*(?:ριζ\p{L}*|λυσ\p{L}*)(?!\s+(?:στο|στα|σε|για|μεσα|μεταξυ|καθε|θετικ|αρνητικ))/u.exec(l.b), k = m ? ({ μια: 1, ενα: 1, δυο: 2, τρεις: 3, τεσσερις: 4 } as Record<string, number>)[m[1]] ?? Number(m[1]) : n;
    if (k !== n && !/(?:στο|σε\s+καθενα|σε\s+καθε)(?!\s+(?:r|συνολο|ir)(?![\p{L}\d]))[^.]*ακριβως|ακριβως[^.,]*στο\s*[\[(]/u.test(l.b)) put(l.i, [`Η εξίσωση δεν έχει ακριβώς ${k} ${k === 1 ? 'ρίζα' : 'ρίζες'} στο $\\mathbb R$. Εξετάστε **κάθε** διάστημα μονοτονίας με το σύνολο τιμών του. Το θεώρημα Bolzano δίνει ρίζα στο διάστημά του και δεν λέει τίποτε για τα υπόλοιπα.`, `The equation does not have exactly ${k} root${k === 1 ? '' : 's'} in $\\mathbb R$. Examine **every** interval of monotonicity with its set of values. Bolzano's theorem gives a root in its own interval and says nothing about the rest.`]);
  }
}

/** The domain a line gives, for f, for g∘f, for f⁻¹. */
function domains({ q, b0, lines, fx, put }: Page): void {
  const [f, g] = ['f', 'g'].map((n) => formulaOf(q, n));
  const F = f ? functionOf(q, f)!.f : null, G = g ? functionOf(q, g)!.f : null, grid = [...Array(1201).keys()].map((k) => -25 + k / 24), wide = [...grid, ...[60, 300, 2e3, 1e5].flatMap((v) => [v, -v])];
  const from = /(?<!\p{L})x\s*(<=|>=|≤|≥|<|>)\s*(-?[\d./]+)/u.exec(q), within = (x: number) => !from || (/=|≤|≥/.test(from[1]) && x === numberIn(from[2])) || (/<|≤/.test(from[1]) ? x < numberIn(from[2]) : x > numberIn(from[2]));
  const wrong = (s: Where, is: (x: number) => boolean) => [...grid, ...s.edges.flatMap((e) => [e, e - 0.01, e + 0.01])].find((x) => s.at(x) !== is(x));
  for (const l of lines.slice(1)) {
    if (denied(l.b.replace(/αν\s+f/g, ''))) continue;
    const m = /πεδιο\s+ορισμου/.exec(l.b) ?? (/f\s*(?:⁻¹|\^\s*\(?\s*-\s*1\s*\)?)\s*\(\s*x\s*\)\s*=/u.test(l.t) ? /(?<!\p{L})(?:με|για|,)\s*x\s*∈/u.exec(l.t) : null), tail = m ? l.t.slice(Math.max(0, m.index)) : '';
    if (f && g && /ιδιο\s+πεδιο\s+ορισμου/.test(l.b) && !narrowed(q)) { const x = grid.find((v) => Number.isFinite(F!(v)) !== Number.isFinite(G!(v))); if (x !== undefined) put(l.i, [`Τα πεδία ορισμού είναι διαφορετικά: για παράδειγμα στο $x=${+x.toFixed(2)}$ ορίζεται μόνο η μία. Άρα $f\\ne g$, ακόμη κι αν οι τύποι συμφωνούν όπου ορίζονται και οι δύο.`, `The domains are different: at $x=${+x.toFixed(2)}$, for example, only one is defined. So $f\\ne g$, even if the formulas agree where both exist.`]); }
    if (!m) continue;
    const s = setIn(tail), c = /([fg])\s*(?:∘|ο|o)\s*([fg])/u.exec(l.t), inv = /(?:⁻¹|\^\s*\(?\s*-\s*1\s*\)?|αντιστροφ)/u.test(l.t);
    if (!s || /περιορι/.test(l.b)) continue;
    const SAY = (x: number, w: string, e: string) => put(l.i, [`Το πεδίο ορισμού δεν είναι αυτό: ελέγξτε το $${+x.toFixed(2)}$. ${w}`, `This is not the domain: check $${+x.toFixed(2)}$. ${e}`]);
    if (c && f && g && c[1] !== c[2]) { const [A, B] = c[2] === 'f' ? [F!, G!] : [G!, F!], x = from ? undefined : wrong(s, (v) => Number.isFinite(A(v)) && Number.isFinite(B(A(v)))); if (x !== undefined) SAY(x, 'Το πεδίο ορισμού της $g\\circ f$ είναι τα x του πεδίου της f με $f(x)$ στο πεδίο της g, όχι όπου έχει νόημα ο τελικός τύπος.', 'The domain of $g\\circ f$ is the x in the domain of f with $f(x)$ in the domain of g, not wherever the final formula makes sense.'); continue; }
    if (inv && f) {
      const xs = wide.sort((a, b) => a - b).filter((x) => within(x) && Number.isFinite(F!(x))), ys = xs.map(F!), up = ys.every((y, i) => !i || y >= ys[i - 1]), down = ys.every((y, i) => !i || y <= ys[i - 1]);
      if (ys.length < 20 || up === down || below(f).length) continue;
      // What f comes to at each end of its domain: a value, or without end (ln x at 0, x² far away).
      const end = (x: number, far: number): number => {
        let [a, b] = [x, far];
        if (Math.abs(x) >= 1e5) { const [p, q] = [F!(x * 1e3), F!(x * 1e6)]; return !Number.isFinite(p) || !Number.isFinite(q) ? NaN : Math.abs(p - q) < 0.01 ? q : (q > p ? 1 : -1) * Infinity; }
        for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (within(m) && Number.isFinite(F!(m))) a = m; else b = m; }
        const [p, q] = [F!(a + (x - a) * 1e-6), F!(a + (x - a) * 1e-10)];
        return !Number.isFinite(p) || !Number.isFinite(q) ? NaN : Math.abs(p - q) < 0.01 ? q : (q > p ? 1 : -1) * Infinity;
      };
      const [L, R] = [end(xs[0], xs[0] - 300), end(xs[xs.length - 1], xs[xs.length - 1] + 300)], [lo, hi] = [Math.min(L, R), Math.max(L, R)];
      if (Number.isNaN(lo) || Number.isNaN(hi)) continue;
      const x = [...grid].sort((a, b) => Number(Number.isInteger(b)) - Number(Number.isInteger(a))).find((y) => Math.min(Math.abs(y - lo), Math.abs(y - hi)) > 0.1 && s.at(y) !== (y >= lo && y <= hi));
      if (x !== undefined) SAY(x, 'Το πεδίο ορισμού της $f^{-1}$ είναι το **σύνολο τιμών** της f.', 'The domain of $f^{-1}$ is the **set of values** of f.');
      continue;
    }
    if (f && !g && only(fx) && !narrowed(q) && !c && /πεδιο\s+ορισμου/.test(b0) && !/f\s*'|παραγωγ/.test(l.t)) { const x = wrong(s, (v) => Number.isFinite(F!(v))); if (x !== undefined && !below(f).some((n) => Math.abs(at(n, { x })) < 0.02)) SAY(x, 'Δοκιμάστε το στον τύπο της f.', 'Try it in the formula of f.'); }
  }
}

/** f(x) − x = (x² + 3x − x² − x)/(x − 1) = 2x/(x − 1): a chain of three is an identity. */
function chains({ q, lines, fx, put }: Page): void {
  const F = only(fx) ? /f\s*\(\s*x\s*\)\s*=\s*([^=<>⇔;:\n]+?)(?=\s*(?:$|[.,;]\s|[.;]$|\s\p{L}{2,}))/u.exec(q)?.[1] : null;
  if (!F || /lim|LIM|g\s*\(/.test(F)) return;
  for (const l of lines.slice(1)) for (const c of l.t.split(/⇔|=>|⇒|;|,\s|\s(?:και|άρα|αρα|οπότε|οποτε|με|για|είναι|ειναι)\s|:\s/u)) {
    if (/lim|LIM|∫|[<>≤≥≠±]|→|'/.test(c) || !/f\s*\(/.test(c)) continue;
    const ns = c.split('=').map((s) => parse(s.trim().replace(/[.,]$/, '').replace(/(?<!\p{L})f\s*\(\s*(-?\s*x)\s*\)/gu, (_m, z: string) => `(${F.replace(/(?<!\p{L})x(?!\p{L})/gu, `(${z})`)})`)));
    if (ns.length < 3 || !ns.every((n, i) => only(n) || i > 1 && n && !variablesIn(n).size)) continue;
    if (ns.slice(1).some((n) => { const vs = SPREAD.map((x) => [at(n!, { x }), at(ns[0]!, { x })]).filter((v) => v.every(Number.isFinite)); return vs.length > 4 && vs.filter(([a, b]) => !close(a, b, 1e-6)).length > 0.7 * vs.length; })) put(l.i, ['Οι παραστάσεις σε αυτή τη γραμμή δεν είναι ίσες: δοκιμάστε έναν αριθμό στη θέση του x. Συχνά φταίει ένα πρόσημο μπροστά από παρένθεση.', 'The expressions in this line are not equal: try a number in the place of x. Often it is a sign in front of a bracket.']);
  }
}

/* ---------- Limits and integrals ---------- */

/** Where a line says a limit is, or a chain of limits. */
function limits({ q, lines, fx, put }: Page): void {
  const L = /LIM«([^»]*)»|(?<!\p{L})lim(?!\p{L})/gu, tos = new Set([...q.matchAll(/LIM«([^»]*)»/gu)].map((m) => m[1]));
  let to = tos.size === 1 ? [...tos][0] : null, before: string | null = null;
  const letters = 'αβγκλμν', value = (s0: string, by: number, dir: string | null): { v: number; free: string } | null => {
    let s = s0.trim().replace(/\[/g, '(').replace(/\]/g, ')'), lim = false;
    s = s.replace(L, () => { lim = true; return ''; }).trim();
    if (only(fx)) s = s.replace(/(?<!\p{L})f\s*\(\s*x\s*\)/gu, `(${/f\s*\(\s*x\s*\)\s*=\s*([^=<>⇔;:\n]+?)(?=\s*(?:$|[.,;]\s|[.;]$|\s\p{L}{2,}))/u.exec(q)?.[1] ?? '?'})`);
    const n = parse(s), vs = n ? [...variablesIn(n)] : [];
    if (!n || vs.some((v) => v !== 'x' && !letters.includes(v)) || n.k === 'var') return null;
    const free = vs.filter((v) => v !== 'x').sort().join(''), o = Object.fromEntries([...free].map((v, i) => [v, by + i * 0.37]));
    if (!lim) return vs.includes('x') ? null : { v: at(n, o), free };
    const g = dir ? goes(dir) : null;
    if (!g) return null;
    const put_ = (m: Node): Node => (m.k === 'var' && m.name in o ? parse(`(${o[m.name]})`)! : m.k === 'neg' || m.k === 'fn' ? { ...m, a: put_(m.a) } : m.k === 'bin' ? { ...m, a: put_(m.a), b: put_(m.b) } : m), body = put_(n), v = plain(body) ? at(body, {}) : attempt(() => limitOf(body, g.to, g.node, g.side));
    return v === null || !Number.isFinite(v) || Number.isFinite(g.to) && (g.side ? [g.side] : [1, -1]).some((k) => !close(at(body, { x: g.to + k * 1e-4 }), v, 0.02)) ? null : { v, free };
  };
  const main = clauses(q).flat().find((s) => /^LIM/.test(s)) ?? /LIM«[^»]*»\s*\[[^\]]*\]/u.exec(q)?.[0], is = main && tos.size === 1 && !/=/.test(main) ? value(main, 1.3, to) : null;
  lines.slice(1).forEach((l, j) => {
    for (const m of l.t.matchAll(/LIM«([^»]*)»/gu)) to = m[1];
    if (!L.test(l.t) && !/→|->/.test(l.t)) { L.lastIndex = 0; before = null; } else {
      L.lastIndex = 0;
      for (const c of l.t.split(/⇔|=>|⇒|;|,\s|\s(?:και|άρα|αρα|οπότε|οποτε|δηλαδή|δηλαδη|επειδή|επειδη|αφού|αφου|γιατί|γιατι|είναι|ειναι|ε[ίι]ναι)\s|:\s|\.$/u)) {
        if (!/lim|LIM/.test(c) || /[<>≠±]/.test(c)) continue;
        const sides = c.split('=').map((s) => s.replace(/^[\s.,]+|[\s.,]+$/g, '')).filter(Boolean);
        if (/^\s*=/.test(l.t) && c === l.t.split(/⇔|=>|⇒|;|,\s/u)[0] && before) sides.unshift(before);
        const [u, w] = [1.3, 2.9].map((by) => sides.map((s) => value(s, by, to)));
        const first = u.find(Boolean), k = first ? u.findIndex((v, i) => v && v.free === first.free && !close(v.v, first.v, loose(sides[i]) ? 0.02 : 1e-5) && w[i] && !close(w[i]!.v, w[u.indexOf(first)]!.v, 1e-5)) : -1;
        if (k > 0 && first) put(l.i, ['Αυτά τα δύο όρια δεν είναι ίσα: κάποια πράξη ή απλοποίηση ανάμεσά τους δεν στέκει. Ξανακάντε τις πράξεις στον αριθμητή, προσέχοντας τα πρόσημα στις παρενθέσεις.', 'These two limits are not equal: some step between them does not hold. Redo the algebra in the numerator, minding the signs in the brackets.']);
        before = [...sides].reverse().find((s) => /lim|LIM/.test(s)) ?? null;
      }
      // x·ημ(1/x) → 0
      if (to) for (const m of l.t.matchAll(/(?:^|[\s,;:])([^\s,;:=][^,;:=→⇔]*?)\s*(?:→|->)\s*(-?\s*\d+(?:[.,/]\d+)?|[+-]?\s*∞)(?![\d/*^(])/gu)) {
        const s = m[1].replace(/^(?:(?:\p{L}{3,}|και|το|η|ο|άρα)\s+)+/u, '').trim();
        if (/^x$|t|LIM|lim/.test(s) || denied(l.b)) continue;
        const v = value(`lim ${s}`, 1.3, /x\s*→/.test(l.t) ? null : to), r = /∞/.test(m[2]) ? null : numberIn(m[2]);
        if (v && !v.free && r !== null && !close(v.v, r, 1e-4)) put(l.i, ['Αυτό το όριο δεν είναι αυτό. Αν βγαίνει $0\\cdot\\infty$, $\\frac00$ ή $\\infty-\\infty$, η μορφή είναι **απροσδιόριστη**: πρέπει πρώτα να μετασχηματιστεί, για παράδειγμα $x\\,ημ\\frac1x=\\frac{ημ(1/x)}{1/x}$.', 'This limit is not that. If it gives $0\\cdot\\infty$, $\\frac00$ or $\\infty-\\infty$, the form is **indeterminate**: it must be rewritten first, for example $x\\sin\\frac1x=\\frac{\\sin(1/x)}{1/x}$.']);
      }
    }
    if (!is || is.free) return;
    if (/(?:δεν|ουτε)\s+(?:το\s+)?(?:υπαρχει|LIM|lim)/iu.test(l.b) && (/ουτε/.test(l.b) || j === lines.length - 2) && !/f'|παραγωγ|εφαρμοζ/.test(l.t)) put(l.i, ['Το ζητούμενο όριο **υπάρχει**. Όταν το όριο του $\\frac{f\'}{g\'}$ δεν υπάρχει, ο κανόνας De L\'Hospital απλώς δεν δίνει πληροφορία: χρειάζεται άλλος τρόπος, όπως διαίρεση ή κριτήριο παρεμβολής.', 'The limit asked for **does exist**. When the limit of $\\frac{f\'}{g\'}$ does not, De L\'Hospital\'s rule simply gives no information: another way is needed, such as dividing or squeezing.']);
    else if (j === lines.length - 2) { const m = /(?:ζητουμενο|το)\s+οριο\s+(?:ειναι|ισουται\s+με|=)\s*([^\p{L}]+)$/u.exec(l.b.replace(/\.$/, '')), vs = m ? m[1].split('=').map(numberIn).filter(Number.isFinite) : []; if (vs.length && !close(vs[vs.length - 1], is.v, 0.01)) put(l.i, ['Το ζητούμενο όριο δεν είναι αυτό. Δοκιμάστε στον τύπο έναν αριθμό πολύ κοντά (ή πολύ μεγάλο).', 'This is not the limit asked for. Try in the formula a number very close (or very large).']); }
  });
}
const loose = (s: string) => /\d[.,]\d/.test(s);

/** Definite integrals as they stand in a line: ∫|f| is not |∫f|, ∫fg is not ∫f·∫g. */
function wholes({ q, lines, fx, put }: Page): void {
  if (!/∫/.test(q)) return;
  const B = String.raw`(\([^()]*(?:\([^()]*\))?[^()]*\)|-?\s*√?[\d.]+(?:/\d+)?|-?[eπ](?:/\d+)?)`, I = new RegExp(String.raw`∫\s*_\s*\{?\s*${B}\s*\}?\s*\^\s*\{?\s*${B}\s*\}?\s*((?:(?!∫|=).)*?)\s*d\s*([xtuyωw])(?!\p{L})`, 'gu'), F = only(fx) ? /f\s*\(\s*x\s*\)\s*=\s*([^=<>⇔;:\n]+?)(?=\s*(?:$|[.,;]\s|[.;]$|\s\p{L}{2,}))/u.exec(q)?.[1] ?? null : null;
  const value = (s0: string): { v: number; int: boolean } | null => {
    let int = false, bad = false;
    const s = s0.replace(I, (_m, a: string, b: string, body: string, v: string) => {
      const n = parse((F ? body.replace(/(?<!\p{L})f\s*\(\s*x\s*\)/gu, `(${F})`) : body).trim() || '1'), [p, r] = [numberIn(a), numberIn(b)];
      if (!n || [...variablesIn(n)].some((z) => z !== v) || !Number.isFinite(p + r)) { bad = true; return '?'; }
      const g = plain(n) ? at(n, {}) * (r - p) : ((): number | null => { const k = /\|/.test(body) ? scan((x) => at(n, { [v]: x }), false).zeros.filter((z) => z > p && z < r).sort((x, y) => x - y) : [], cuts = [p, ...k, r]; let t = 0; for (let i = 1; i < cuts.length; i++) { const z = attempt(() => areaOf(v === 'x' ? n : parse(body.replace(new RegExp(String.raw`(?<!\p{L})${v}(?!\p{L})`, 'gu'), 'x'))!, cuts[i - 1], cuts[i])); if (z === null) return null; t += z; } return t; })();
      if (g === null || !Number.isFinite(g)) { bad = true; return '?'; }
      int = true;
      return `(${g.toFixed(12)})`;
    });
    if (bad || /[∫[\]]/.test(s)) return null;
    const v = numberIn(s);
    return Number.isFinite(v) ? { v, int } : null;
  };
  const own = new Map([...q.matchAll(/(?<!\p{L})([IΙJ])\s*=\s*(∫[^=;]*?d\s*[xt])(?!\p{L})/gu)].map((m) => [m[1], m[2]]));
  for (const l of lines.slice(1)) for (const c of l.t.split(/⇔|=>|⇒|;|,\s|\s(?:και|άρα|αρα|οπότε|οποτε|δηλαδή|δηλαδη|είναι|ειναι|αφού|αφου)\s|:\s/u)) {
    if (!/∫/.test(c) || /[<>≤≥≠]/.test(c)) continue;
    const vs = c.replace(/^\s*(?:Άρα|Αρα|άρα|αρα|Οπότε|Οποτε|Είναι|Ειναι)\s+/u, '').split(/=|≈/).map((s) => value(own.get(s.trim()) ?? s.replace(/[.,\s]+$/, '')));
    const got = vs.filter((v): v is { v: number; int: boolean } => v !== null);
    if (got.length > 1 && got.filter((v) => v.int).length > 1 && got.some((v) => !close(v.v, got[0].v, 1e-5))) put(l.i, ['Τα δύο μέλη δεν έχουν την ίδια τιμή. Το ολοκλήρωμα γινομένου **δεν** είναι το γινόμενο των ολοκληρωμάτων, και η απόλυτη τιμή δεν βγαίνει έξω: χωρίστε εκεί όπου αλλάζει πρόσημο.', 'The two sides do not have the same value. The integral of a product is **not** the product of the integrals, and the absolute value does not come out: split where the sign changes.']);
  }
}

/** f given by a value or by its derivative: the formula found must agree. */
function found({ q, lines, fx, put }: Page): void {
  if (fx || /f\s*\(\s*x\s*\)\s*=(?!=)[^=]*x/.test(q) || /(?:για|αν|όταν)\s+x\s*[<>≤≥]/u.test(q)) return;
  const v = [...q.matchAll(/(?<!\p{L})f\s*\(\s*(-?[\d./]+)\s*\)\s*=\s*(-?\s*[\d./]+)(?![\d*^(]|\s*\p{L}?\()/gu)].map((m) => [numberIn(m[1]), numberIn(m[2])]), dm = new RegExp(String.raw`(?<!\p{L})f\s*'\s*\(\s*x\s*\)\s*=\s*([^=<>⇔;:\n]+?)${END}`, 'u').exec(q), d0 = dm ? parse(dm[1]) : null, d = d0 && [...variablesIn(d0)].every((z) => z === 'x') ? d0 : null;
  if (!v.length && !d) return;
  // f(0) = −2, «η f είναι θετική».
  for (const l of lines.slice(1)) { const m = denied(l.b) ? null : /(?<!\p{L})(?:η\s+)?f\s+(?:\p{L}+\s+)?ειναι\s+(?:\p{L}+\s+)?(θετικη|αρνητικη)(?!\s+(?:στο\s*[\[(]|για\s+x))/u.exec(l.b), z = m && v.find(([, y]) => (m[1] === 'θετικη' ? y < 0 : y > 0)); if (z) put(l.i, [`Η άσκηση δίνει $f(${z[0]})=${z[1]}$: το σταθερό πρόσημο της f είναι το πρόσημο αυτής της τιμής.`, `The exercise gives $f(${z[0]})=${z[1]}$: the constant sign of f is the sign of this value.`]); }
  for (const l of lines.slice(1)) for (const m of l.t.matchAll(/(?<!\p{L})f\s*\(\s*x\s*\)\s*=\s*([^=<>⇔;]+?)(?=\s*(?:$|[,;.]\s|\.$|=|<|>|⇔|\s(?:για|και|με|άρα|αρα|οπότε|οποτε|στο|όπου|οπου|x)(?!\p{L})))/gu)) {
    const c = /[+-]\s*(?:c|C|κ|k)(?:_?\d)?\s*$/.test(m[1]), n = parse(m[1].replace(/[+-]\s*(?:c|C|κ|k)(?:_?\d)?\s*$/, ''));
    if (!only(n) || denied(l.b) || /(?:εξισωση|λυν)/.test(l.b)) continue;
    const xs = SPREAD.map((x) => [slope((y) => at(n, { x: y }), x), d ? at(d, { x }) : NaN]).filter((z) => z.every(Number.isFinite));
    if (d && xs.length > 3 && xs.filter(([a, b]) => !close(a, b, 1e-4)).length > xs.length / 2) put(l.i, ['Παραγωγίστε αυτόν τον τύπο: δεν βγαίνει η $f\'(x)$ της άσκησης. Δείτε ξανά τους συντελεστές: $\\int x^ν dx=\\frac{x^{ν+1}}{ν+1}+c$.', 'Differentiate this formula: it does not give the $f\'(x)$ of the exercise. Check the coefficients again: $\\int x^n dx=\\frac{x^{n+1}}{n+1}+c$.']);
    else if (!c && v.some(([a, b]) => { const w = at(n, { x: a }); return Number.isFinite(w) && !close(w, b, 1e-6); }) && /αρα|τελικα|οποτε|επομενως|συνεπως|∈|καθε|τυπος|δηλαδη|^\s*(?:=>\s*)?f/.test(l.b)) { const [a, b] = v.find(([x, y]) => !close(at(n, { x }), y, 1e-6))!; put(l.i, [`Ο τύπος αυτός δίνει $f(${a})=${+at(n, { x: a }).toFixed(4)}$, ενώ η άσκηση λέει $f(${a})=${b}$. Ελέγξτε το πρόσημο ή τη σταθερά.`, `This formula gives $f(${a})=${+at(n, { x: a }).toFixed(4)}$, while the exercise says $f(${a})=${b}$. Check the sign or the constant.`]); }
  }
}

/** f decreasing, or a base below 1: f(A) < f(B) turns into A > B. */
function flips({ q, b0, lines, put }: Page): void {
  const down = /φθινουσα/.test(b0) && !/αυξουσα/.test(b0) ? 'f' : null, same = (a: string, b: string) => { const [x, y] = [a, b].map((s) => parse(s.trim().replace(/^\(([^()]*)\)$/, '$1'))); return only(x) && only(y) && SPREAD.every((v) => { const [p, r] = [at(x, { x: v }), at(y, { x: v })]; return !Number.isFinite(p) && !Number.isFinite(r) || close(p, r, 1e-9); }); };
  let last: { a: string; b: string; r: string; by: number } | null = null;
  const E = String.raw`\(((?:[^()]|\([^()]*\))+)\)`, R = String.raw`(<=|>=|≤|≥|<|>)`, G = [new RegExp(String.raw`(?<!\p{L})f\s*${E}\s*${R}\s*f\s*${E}`, 'u'), new RegExp(String.raw`(\(\s*\d+\s*/\s*\d+\s*\)|0[.,]\d+)\s*\^\s*(?:${E}|(x))\s*${R}\s*\1\s*\^\s*(?:${E}|(x))`, 'u')];
  const read = (t: string) => { const m = down ? G[0].exec(t) : null, z = m ? null : G[1].exec(t); return m ? { a: m[1], b: m[3], r: m[2], by: 0, end: m.index + m[0].length } : z && numberIn(z[1]) > 0 && numberIn(z[1]) < 1 ? { a: z[2] ?? z[3], b: z[5] ?? z[6], r: z[4], by: 1, end: z.index + z[0].length } : null; };
  last = read(q);
  for (const l of lines.slice(1)) {
    const here = read(l.t);
    if (here) last = here;
    if (!last) continue;
    for (const c of l.t.slice(here ? here.end : 0).split(/⇔|=>|⇒|;|,\s|\s(?:και|άρα|αρα|οπότε|οποτε|δηλαδή|δηλαδη)\s/u)) {
      const m = /^\s*(?:(?:άρα|αρα|οπότε|οποτε)\s+)?([^<>=≤≥]+?)\s*(<=|>=|≤|≥|<|>)\s*([^<>=≤≥]+?)\s*[.,]?\s*$/iu.exec(c);
      if (!m) continue;
      const kept = same(m[1], last.a) && same(m[3], last.b) ? m[2][0] : same(m[1], last.b) && same(m[3], last.a) ? ({ '<': '>', '>': '<', '≤': '≥', '≥': '≤' } as Record<string, string>)[m[2][0]] : null;
      const dir = (r: string) => (/^[<≤]/.test(r) ? '<' : '>');
      if (kept && dir(kept) === dir(last.r)) put(l.i, last.by ? ['Η βάση είναι ανάμεσα στο 0 και στο 1, άρα η εκθετική είναι γνησίως **φθίνουσα**: η φορά της ανίσωσης αλλάζει όταν περνάμε στους εκθέτες.', 'The base is between 0 and 1, so the exponential is strictly **decreasing**: the inequality turns round when we pass to the exponents.'] : ['Η f είναι γνησίως **φθίνουσα**: από το $f(α)<f(β)$ βγαίνει $α>β$. Η φορά της ανίσωσης αλλάζει.', 'f is strictly **decreasing**: $f(a)<f(b)$ gives $a>b$. The inequality turns round.']);
    }
  }
}

/** «lnx = −1 αδύνατη», «α < ξ < β ⇒ 1/α < 1/ξ < 1/β», √((x − 5)²) = x − 5 for x < 5. */
function slips({ q, b0, lines, put }: Page): void {
  const cond = /(?<!\p{L})(?:αν|για|όταν|οταν)\s+(-?[\d./]+\s*(?:<|≤|<=)\s*)?x\s*(<=|>=|≤|≥|<|>)\s*(-?[\d./]+)/iu.exec(q), named = /(?<!\p{L})([ΑABΒKΚ])\s*=\s*([^=<>⇔;:\n]+?)(?=\s*(?:$|[.,;]\s|[.;]$|\s\p{L}{2,}))/u.exec(q), E = named ? parse(named[2]) : null;
  const xs = cond ? [...Array(400).keys()].map((k) => -19.93 + k / 10).filter((x) => (/<|≤/.test(cond[2]) ? x < numberIn(cond[3]) : x > numberIn(cond[3])) && (!cond[1] || x > numberIn(cond[1].replace(/[<≤=]/g, '')))) : [];
  lines.slice(1).forEach((l, j) => {
    const z = /(?:^|[\s,;:])((?:ln|log|ημ|συν|sin|cos)\s*\(?\s*x\s*\)?)\s*=\s*(-?\s*[\d./]+)\s*,?\s*(?:(?:που|η\s+οποια|ειναι|ητοι)\s+)*(?:αδυνατη|αδυνατο|απορριπτεται)/u.exec(l.b);
    if (z && (/^l/.test(z[1]) || numberIn(z[2])) && !/∈|\[/.test(q) && !/>\s*[\d]|<\s*\d/.test(q) && (/^l/.test(z[1]) || Math.abs(numberIn(z[2])) <= 1)) put(l.i, /^l/.test(z[1]) ? ['Η εξίσωση αυτή **έχει** λύση: ο λογάριθμος παίρνει και αρνητικές τιμές (όταν $0<x<1$). Θετικός πρέπει να είναι ο αριθμός μέσα στον λογάριθμο, όχι η τιμή του.', 'This equation **has** a solution: a logarithm takes negative values too (when $0<x<1$). It is the number inside the logarithm that must be positive, not its value.'] : ['Η εξίσωση αυτή έχει λύσεις: το ημίτονο και το συνημίτονο παίρνουν κάθε τιμή από το $-1$ ως το $1$.', 'This equation has solutions: sine and cosine take every value from $-1$ to $1$.']);
    const r = /(?<!\p{L}|\/\s?)(\p{L})\s*<\s*(\p{L})\s*<\s*(\p{L})(?!\p{L})/u.exec(l.t), s = r && new RegExp(String.raw`1\s*/\s*${r[1]}\s*<\s*1\s*/\s*${r[2]}\s*<\s*1\s*/\s*${r[3]}(?!\p{L})`, 'u').test(l.t);
    if (s) put(l.i, ['Για θετικούς αριθμούς η αντιστροφή **αλλάζει** τη φορά: από $α<ξ<β$ βγαίνει $\\frac1β<\\frac1ξ<\\frac1α$.', 'For positive numbers taking reciprocals **turns** the inequality round: $a<ξ<b$ gives $\\frac1b<\\frac1ξ<\\frac1a$.']);
    if (named && only(E) && xs.length > 5) for (const m of l.t.matchAll(new RegExp(String.raw`(?<!\p{L})${named[1]}\s*=\s*([^<>⇔;]+)`, 'gu'))) for (const side of m[1].split('=')) { const n = parse(side.trim().replace(/[.,]$/, '')), vs = n ? xs.map((x) => [at(n, { x }), at(E, { x })]).filter((v) => v.every(Number.isFinite)) : []; if (vs.length > 5 && vs.every(([a, b]) => !close(a, b, 1e-6))) { put(l.i, ['Για αυτά τα x η παράσταση δεν γίνεται αυτή. Προσοχή: $\\sqrt{α^2}=|α|$, και όταν το α είναι αρνητικό $|α|=-α$.', 'For these x the expression does not become this. Mind: $\\sqrt{a^2}=|a|$, and when a is negative $|a|=-a$.']); break; } }
    // ξ outside the interval asked for.
    const w = /ξ\s*∈\s*\(\s*(-?[\d./]+)\s*[,;]\s*(-?[\d./]+)\s*\)/u.exec(q);
    if (w && j === lines.length - 2 && /(?<!\p{L})(?:αρα|τελικα|υπαρχουν|δεκτ)/u.test(l.b) && !/απορρ|εκτος|∉|μονο|δεν/.test(l.b) && /ξ/.test(l.t)) { const bad = [...l.t.replace(/ξ\s*∈.*$/u, '').matchAll(/(?<![\p{L}\d.,/(])(-?\s*√?\d+(?:[./]\d+)?)(?![\d.,/]*\d|\p{L}|\s*\))/gu)].map((m) => numberIn(m[1])).find((v) => Number.isFinite(v) && (v <= numberIn(w[1]) || v >= numberIn(w[2]))); if (bad !== undefined) put(l.i, [`Το ξ πρέπει να ανήκει στο $(${w[1]},\\,${w[2]})$: η τιμή που είναι έξω από το διάστημα απορρίπτεται.`, `ξ must be in $(${w[1]},\\,${w[2]})$: a value outside the interval is rejected.`]); }
  });
  void b0;
}

export function stated(p0: Page): void {
  const p = { ...p0, fx: p0.fx ?? (/(?:αν|για|όταν|οταν|,)\s+x\s*(?:<|>|≤|≥|=)|cases/u.test(p0.q) ? null : formulaOf(p0.q, 'f')) };
  for (const f of [told, between, counted, domains, chains, limits, wholes, found, flips, slips, solved]) attempt(() => f(p));
}
