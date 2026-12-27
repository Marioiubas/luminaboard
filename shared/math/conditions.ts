import { parseMath, variablesIn, type Node } from './equivalence';
import type { StepCheck, StepLine } from './steps';
import { curveOf, numberOf } from './study';
import { attempt, scan } from './truth';
import { NUM, against, agree, bend, beside, claimIn, corner, corners, formula, functionsIn, gap, goes, holds, inside, jump, near, numOf, plainFn, plainWords, points, setOf, show, spansIn, tries, turns, values, type Fn, type Seen, type Span, type Test } from './facts';

/**
 * What a theorem needs before it says anything. A sentence such as «από Θ. Bolzano υπάρχει ξ στο (−1, 1)» has no
 * formula to compare with the line above, so it was only noted. Here its conditions are tried on the function that
 * the solution itself gives:
 *
 * - a condition that is false, or a conclusion with a counterexample, is a mistake: there is a point to show for it;
 * - a condition that holds and was never mentioned is asked about, because a marker asks for it;
 * - what cannot be tried is «not checked», and never «every step follows».
 */
type Lang = 'el' | 'en';
type Pair = [string, string];
/** `true`: another reader called it a mistake, and what it says holds. */
interface Verdict { tail?: true; status: 'ok' | 'care' | 'wrong' | 'unsure' | 'true'; say?: Pair }

/* ---------- Reading a sentence ---------- */

const NOT = /(?<!\p{L})(?:δεν|μην?|ουτε|not|cannot)(?!\p{L})/u;
const MAYBE = /πιθαν|υποψηφ|κρισιμ|(?<!\p{L})(?:αν|εαν|αρκει|θα|πρεπει|ζητ\p{L}*|να|if|should|may|possible)(?!\p{L})|\?|;\s*$/u;
const ASKED = /(?<!\p{L})να (?:εφαρμο|εξετα|βρε|αποδει|δειχ|δειξ|υπολογ|λυθ|λυσ|μελετ|αιτιολογ)|(?<!\p{L})(?:εξεταστε|αποδειξτε|δειξτε|βρειτε|show that|prove that|find|examine|study)(?!\p{L})/u;
const CONT = /συνεχ|(?<!\p{L})συν\.? (?:στο|σε)(?!\p{L})|παραγωγισ|(?:ισχυουν|πληρ\p{L}+|ικανοποι\p{L}+)(?: \p{L}+)? (?:οι |τισ )?(?:προυποθεσ|προϋποθεσ|υποθεσ|συνθηκ)|ωσ πολυων|conditions (?:of|hold)|continu|differentiab/u, DIFF = /παραγωγισ|(?:ισχυουν|πληρ\p{L}+|ικανοποι\p{L}+)(?: \p{L}+)? (?:οι |τισ )?(?:προυποθεσ|προϋποθεσ|υποθεσ|συνθηκ)|ωσ πολυων|conditions (?:of|hold)|differentiab|['’′]\s*\(\s*x\s*\)\s*=/u;

/** «Περίπτωση 1:», «α)», «ii)», «•»: which case it is, and no part of the maths. */
const LABEL = /^\s*(?:(?:\d\s*η\s+)?(?:περ[ίι]πτωση|περ\.|case)\s*[\p{L}\d]{0,3}\s*[:.)]?\s*|[•·▪►◦]\s*|[-–—]\s+(?=(?:για|αν|όταν|στο|if|for|when)\s)|(?:[α-ωa-hj-w]|i{1,3}|iv|\d)\s*\)\s*)(?=\S)/iu;

/** ₀ and ² as digits. */
const plainDigits = (s: string) => s.replace(/[₋⁻]/g, '-').replace(/[₀-₉⁰¹²³⁴-⁹]/g, (c) => c.normalize('NFKC'));
export function conditions(c: StepCheck, text: string, lang: Lang, derive: (n: Node) => string | null): StepCheck {
  const raw = text.split('\n').slice(0, 60).map((t) => t.slice(0, 400)).map((t) => t.replace(/−/g, '-').replace(/\$/g, '').replace(/([∫\]])\s*(₋?[₀-₉]+)\s*(?:\^\s*\(([^()]*)\)|\^\s*(√?[\p{L}\d]+)|([⁻]?[⁰¹²³⁴-⁹]+))/gu, (_m, o: string, a: string, b1?: string, b2?: string, b3?: string) => `${o}_{${plainDigits(a)}}^{${b1 ?? b2 ?? plainDigits(b3!)}} `).replace(/ℝ/g, 'R').replace(/\\cup/g, '∪').replace(/\\infty|άπειρο|απειρο/g, '∞').replace(/([-+])\s+∞/g, '$1∞').replace(/(?<=[,;]\s*)∞/g, '+∞'));
  const labelled = new Set<number>();
  raw.forEach((t, i) => { const m = LABEL.exec(t); if (m) { labelled.add(i); raw[i] = t.slice(m[0].length); } });
  const fns = new Map<string, Fn>();
  const said: string[] = [];
  const out = new Map<number, Verdict>();
  const set = (line: number, v: Verdict) => { const was = out.get(line); const rank = { ok: 0, true: 1, unsure: 2, care: 3, wrong: 4 }; if (!was || rank[v.status] > rank[was.status]) out.set(line, v); };
  let zone: Span | null = null;
  const R: Span = { a: -Infinity, b: Infinity, ina: false, inb: false };

  const nth = (f: Fn, k: number): Fn | null => {
    let g: Fn | null = f;
    for (let i = 0; i < k && g; i++) {
      const n: Node | null = g.node, d: string | null = n ? derive(n) : null, m: Node | null = d ? attempt(() => parseMath(d)) : null;
      g = m ? plainFn(m) : null;
    }
    return g;
  };
  /** The letter to name it by. */
  const names_ = (t: string) => /(?<!\p{L})([fghφ](?:\s*['’′]+)?)/u.exec(t)?.[1].replace(/\s/g, '') ?? [...fns.keys()][0];
  /**
   * The function a sentence is about: named in it, or the only one there is. «f'(ξ) = 0» and «f''(x) < 0» are said of f;
   * f' itself is meant only where it is what has the property: «η f' είναι αύξουσα», «Rolle για την f'».
   */
  const about = (t: string): Fn | null => {
    const all = [...t.matchAll(/(?<!\p{L})([fghφ])\s*((?:['’′]\s*)*)(\(\s*[^()]*\)\s*(?:=|<|>|≤|≥|≠)?)?(?=$|[^\p{L}]|\s)/gu)].filter((m) => fns.has(m[1]));
    const whole_ = [...t.matchAll(/(?<!\p{L})(?:η|the)\s+([fghφ])\s*((?:['’′]\s*)+)\(\s*x\s*\)\s*=\s*[^,;=]*?\s(?:είναι|ειναι|is)\s+(?:γν|strictly|increas|decreas)/giu)].filter((m) => fns.has(m[1]));
    if (whole_.length) return nth(fns.get(whole_[0][1])!, whole_[0][2].replace(/\s/g, '').length);
    const own = all.filter((m) => m[2].trim() && !m[3] && /(?:η|την?|για|στην?|the|for|to)\s*$/iu.test(t.slice(0, m.index)) && !/^\s*(?:δεν )?(?:μηδεν|αλλαζ|εχει προσημο|ειναι (?:θετικ|αρνητικ)|(?:διατηρ|changes|is (?:positive|negative)))/u.test(plainWords(t.slice(m.index + m[0].length))));
    if (own.length) return nth(fns.get(own[0][1])!, own[0][2].replace(/\s/g, '').length);
    if (all.length) return fns.get((all.find((m) => !m[2].trim()) ?? all[0])[1])!;
    return fns.size === 1 ? [...fns.values()][0] : null;
  };

  raw.forEach((t, i) => {
    const line = i + 1, w = plainWords(t);
    const defined = functionsIn(t, raw.slice(i + 1, i + 3)).filter(([n]) => !fns.has(n) && !/^\s*(?:για|αν|οταν|for|if|when)\s+(?:x|[-\d.,/]+)\s*[<>≤≥=≠∈]/u.test(w));
    for (const [n, f] of defined) if (!/lim/.test(t) || f.node && variablesIn(f.node).size) fns.set(n, f);
    said.push(w);
    const before = said.join('\n'), f = about(t), spans = spansIn(t);
    const dom = /x\s*(?:>=|≥|>)\s*(-?[\d./]+)(?!\s*[<≤\d])/u.exec(t);
    const set_of = /(?<!\p{L})(?:d|a)_?\s*f?\s*=\s*$|πεδιο ορισμου[^[(]*$/u;
    if (!zone && spans.length === 1 && set_of.test(w.slice(0, spans[0].at))) zone = spans[0].s;
    if (!zone && (defined.length || i < 2)) {
      if (spans.length === 1 && /∈|στο|σε|:|=/.test(t) && !(i > 0 && CONT.test(w))) zone = spans[0].s;
      else if (defined.length && dom && defined[0][1].pieces.length === 1 && numOf(dom[1]) !== null) zone = { a: numOf(dom[1])!, b: Infinity, ina: !/>(?!=)/.test(dom[0]), inb: false };
    }
    const both = !zone && !i ? new RegExp(String.raw`(?:με|for|with|,)\s*(${NUM})\s*(≤|<=|<)\s*x\s*(≤|<=|<)\s*(${NUM})(?=$|[\s.,;])`, 'u').exec(t) : null;
    if (both && numOf(both[1]) !== null && numOf(both[4]) !== null) zone = { a: numOf(both[1])!, b: numOf(both[4])!, ina: both[2] !== '<', inb: both[3] !== '<' };
    // «Να εξετάσετε αν ισχύει το Θ. Rolle …»: the question, not a claim.
    // «Rolle για την f στο [0, 3]» at the top is the exercise, and «με Bolzano θα χρειαζόμασταν …» a thought.
    const no = NOT.test(w) || ASKED.test(w) || i === 0 && (/[;?]\s*$/.test(t) || raw.length > 1 && !/υπαρχ|αρα|επομεν|συνεπ|exist|hence/.test(w)) || /(?<!\p{L})θα (?:χρειαζ|ηθελ|επρεπε|μπορουσ)/u.test(w);

    /* Bolzano, Θ.Ε.Τ., Rolle, Θ.Μ.Τ., Θ.Μ.Ε.Τ. */
    const which = /bolzano|μπολζανο|μπολτσανο/.test(w) ? 'bolzano' : /rolle|(?<!\p{L})ρολ(?!οσ?(?!\p{L})|\p{L}{3})/u.test(w) ? 'rolle' : /(?<!\p{L})θ\.?\s*μ\.?\s*ε\.?\s*τ(?!\p{L})|μεγιστησ (?:και|-|–) ?ελαχιστησ|extreme value theorem/u.test(w) ? 'extreme' : /(?<!\p{L})θ\.?\s*μ\.?\s*τ(?!\p{L})|μεσησ τιμησ|mean value/u.test(w) ? 'mean' : /(?<!\p{L})θ\.?\s*ε\.?\s*τ(?!\p{L})|ενδιαμεσων τιμων|intermediate value/u.test(w) ? 'between' : null;
    const name: Pair = which ? { bolzano: ['Θ. Bolzano', 'Bolzano’s theorem'], rolle: ['Θ. Rolle', 'Rolle’s theorem'], mean: ['Θ.Μ.Τ.', 'the mean value theorem'], between: ['Θ. Ενδιάμεσων Τιμών', 'the intermediate value theorem'], extreme: ['Θ. Μέγιστης και Ελάχιστης Τιμής', 'the extreme value theorem'] }[which] as Pair : ['', ''];
    if (which && !no) {
      const letters = !spans.length && /[[(]\s*[^\s,;[\]()]*\p{L}[^,;[\]()]*[,;][^,;[\]()]+[\])]/u.test(t.replace(/(?<!\p{L})(?:π|e)(?!\p{L})/gu, '3'));
      const s = letters ? null : spans.length ? spans[spans.length - 1].s : [...raw.slice(0, i)].reverse().flatMap((q) => spansIn(q).reverse().map((z) => z.s)).find((z) => Number.isFinite(z.a) && Number.isFinite(z.b)) ?? null;
      if (!f || !s || !Number.isFinite(s.a) || !Number.isFinite(s.b)) {
        if (!CONT.test(before)) set(line, { status: 'care', say: [`Λείπουν οι προϋποθέσεις για το ${name[0]}: γράψτε ότι η συνάρτηση είναι συνεχής στο διάστημα και γιατί.`, `The conditions of ${name[1]} are missing: write that the function is continuous on the interval, and why.`] });
        else set(line, { status: 'unsure' });
      } else {
        const all: Span = { ...s, ina: true, inb: true }, I = `[${show(s.a)},\\,${show(s.b)}]`;
        const hole = gap(f, which === 'extreme' ? s : all), step = hole === null ? jump(f, all) : null;
        const [u, v] = [f.at(s.a), f.at(s.b)];
        const sharp = which === 'rolle' || which === 'mean' ? corner(f, all) : null;
        if (which === 'extreme' && (!s.ina || !s.inb) && spans.length) set(line, { status: 'wrong', say: [`Το ${name[0]} θέλει κλειστό διάστημα. Αυτό είναι ανοικτό στο $x=${show(s.ina ? s.b : s.a)}$.`, `${name[1]} needs a closed interval. This one is open at $x=${show(s.ina ? s.b : s.a)}$.`] });
        else if (hole !== null) set(line, { status: 'wrong', say: [`Το ${name[0]} θέλει συνεχή συνάρτηση στο $${I}$. Εδώ δεν ορίζεται στο $x=${show(hole)}$.`, `${name[1]} needs a continuous function on $${I}$. Here it is not defined at $x=${show(hole)}$.`] });
        else if (step !== null) set(line, { status: 'wrong', say: [`Το ${name[0]} θέλει συνεχή συνάρτηση στο $${I}$. Εδώ δεν είναι συνεχής στο $x=${show(step)}$.`, `${name[1]} needs a continuous function on $${I}$. Here it is not continuous at $x=${show(step)}$.`] });
        else if (sharp !== null) set(line, { status: 'wrong', say: [`Το ${name[0]} θέλει παραγωγίσιμη συνάρτηση μέσα στο διάστημα. Εδώ δεν παραγωγίζεται στο $x=${show(sharp)}$.`, `${name[1]} needs a function that can be differentiated inside the interval. Here it cannot at $x=${show(sharp)}$.`] });
        else if (which === 'bolzano' && u * v > 1e-12) set(line, { status: 'wrong', say: [`Το ${name[0]} θέλει ετερόσημες τιμές στα άκρα. Εδώ οι τιμές στο $${show(s.a)}$ και στο $${show(s.b)}$ έχουν το ίδιο πρόσημο.`, `${name[1]} needs values of opposite sign at the ends. Here the values at $${show(s.a)}$ and $${show(s.b)}$ have the same sign.`] });
        else if (which === 'rolle' && !near(u, v, 1e-7)) set(line, { status: 'wrong', say: [`Το ${name[0]} θέλει ίσες τιμές στα άκρα. Εδώ οι τιμές στο $${show(s.a)}$ και στο $${show(s.b)}$ διαφέρουν.`, `${name[1]} needs equal values at the ends. Here the values at $${show(s.a)}$ and $${show(s.b)}$ differ.`] });
        else if (!CONT.test(before)) set(line, { status: 'care', say: [`Ισχύει, αλλά λείπει μια προϋπόθεση: γράψτε ότι η συνάρτηση είναι συνεχής στο $${I}$ και γιατί.`, `It holds, but a condition is missing: write that the function is continuous on $${I}$, and why.`] });
        else if ((which === 'rolle' || which === 'mean') && !DIFF.test(before)) set(line, { status: 'care', say: [`Ισχύει, αλλά λείπει μια προϋπόθεση: γράψτε ότι η συνάρτηση είναι παραγωγίσιμη στο $(${show(s.a)},\\,${show(s.b)})$ και γιατί.`, `It holds, but a condition is missing: write that the function can be differentiated on $(${show(s.a)},\\,${show(s.b)})$, and why.`] });
        else set(line, { status: 'ok', say: [`Οι προϋποθέσεις για το ${name[0]} ισχύουν.`, `The conditions of ${name[1]} hold.`] });
      }
    }
    /* The converse: where a theorem does not apply, it says nothing. */
    if ((/bolzano|μπολζανο|rolle|(?<!\p{L})θ\.?\s*ε\.?\s*τ(?!\p{L})|ενδιαμεσων/u.test(before) || /δεν (?:υπαρχει|εχει) ριζ|καμια ριζα|no roots?(?!\p{L})/u.test(w) && !ASKED.test(w)) && !/(?:δεν (?:υπαρχει|εχει)|καμια)\s+αλλη|no other/.test(w) && /(?:δεν (?:υπαρχει|εχει)|καμια ριζα|καμια λυση|no (?:root|solution|such))/.test(w) && fns.size) {
      // «δεν υπάρχει x₀ με f(x₀) = 1,5»: that value, not 0.
      const aim = new RegExp(String.raw`[fghφ]\s*\(\s*[^()=]+\)\s*=\s*(${NUM})(?![\p{L}\d(])`, 'u').exec(t), level = aim ? numOf(aim[1]) ?? NaN : 0;
      const s = spans.length ? spans[spans.length - 1].s : zone, base = f ?? [...fns.values()][0], rolle = /['’′]\s*\(/.test(t) || (/rolle/.test(before) && !/bolzano/.test(before)), g = rolle ? nth(base, 1) : base;
      const zeros = g && s && Number.isFinite(s.a) && Number.isFinite(s.b) && gap(g, s) === null ? scan((x) => (x >= s.a && x <= s.b ? g.at(x) - level : NaN), false).zeros.filter((x) => x > s.a + 1e-9 && x < s.b - 1e-9) : [];
      if (zeros.length) set(line, { status: 'wrong', say: [`Όταν δεν ισχύουν οι προϋποθέσεις, το θεώρημα δεν λέει τίποτα: δεν λέει ότι δεν υπάρχει. Εδώ υπάρχει, κοντά στο $${show(Math.round(zeros[0] * 100) / 100)}$.`, `Where its conditions do not hold a theorem says nothing: it does not say that there is none. Here there is one, near $${show(Math.round(zeros[0] * 100) / 100)}$.`] });
    }

    /* «h(0) = 1 + 0 − 3 = −2 < 0, h(1) = e − 2 > 0»: values, worked out. */
    const told = t.replace(/[.;]\s*$/, '').split(/,\s+|\s+(?:και|and)\s+|(?:⇒|=>|(?<!\p{L})(?:άρα|οπότε|so)(?!\p{L}))/u).map((q) => q.trim()).filter(Boolean).map((q) => {
      const m = new RegExp(String.raw`^([fghφ])\s*\(\s*(${NUM})\s*\)\s*=\s*([^<>≤≥]+?)\s*(?:([<>])\s*0)?$`, 'u').exec(q), g = m ? fns.get(m[1]) : null, at = m ? numOf(m[2]) : null;
      if (!m || !g || at === null) return /^[fghφ]\s*\([^()]*\)\s*[·*]?\s*[fghφ]\s*\([^()]*\)\s*<\s*0$/u.test(q) ? 'product' : null;
      const v = g.at(at), sides = m[3].split('=').map((z) => numOf(z.trim()) ?? attempt(() => { const n = parseMath(z); return variablesIn(n).size ? NaN : numberOf(n, 0); }));
      return Number.isFinite(v) && sides.every((z) => z !== null && near(z, v, 1e-7)) && (!m[4] || (m[4] === '<' ? v < 0 : v > 0)) ? v : null;
    });
    const nums = told.filter((q): q is number => typeof q === 'number');
    if (nums.length && !told.includes(null) && (!told.includes('product') || nums.length === 2 && nums[0] * nums[1] < 0)) set(line, { status: 'true' });

    /* Fermat: only inside an interval, and only where there is a derivative */
    if (/fermat|φερμα/.test(w) && f) {
      const ends = [zone, ...raw.slice(0, i + 1).flatMap((q) => spansIn(q).map((z) => z.s))].filter((z): z is Span => Boolean(z));
      const m = new RegExp(String.raw`[fgh]\s*['’′]\s*\(\s*(${NUM})\s*\)\s*=\s*0`, 'u').exec(t), x0 = m ? numOf(m[1]) : null, d = x0 !== null ? nth(f, 1)?.at(x0) ?? NaN : NaN;
      if (Number.isFinite(d) && Math.abs(d) > 1e-6) {
        const end = ends.some((z) => near(z.a, x0!) || near(z.b, x0!));
        set(line, { status: 'wrong', say: end ? [`Το Θ. Fermat ισχύει μόνο σε εσωτερικό σημείο. Το $${show(x0!)}$ είναι άκρο του διαστήματος, και εκεί η παράγωγος είναι $${show(d)}$.`, `Fermat’s theorem holds only at an inner point. $${show(x0!)}$ is an end of the interval, and the derivative there is $${show(d)}$.`] : [`Στο $${show(x0!)}$ η παράγωγος δεν είναι $0$, είναι $${show(d)}$.`, `The derivative at $${show(x0!)}$ is not $0$, it is $${show(d)}$.`] });
      }
    }
    if (f && !/εκει(?!\p{L})(?! (?:που|οπου|μονο))|there(?!\p{L})|(?<!\p{L})(?:στο|at) (?:x_?0?\s*=\s*)?-?\d/u.test(w) && /δεν (?:εχει|υπαρχουν|παρουσιαζει) (?:τοπικ\p{L}* |ολικ\p{L}* |κανενα )?ακροτατ|no (?:local )?extrem/u.test(w)) {
      const s = zone ?? R, at = [...corners(f, s), ...(() => { const g = nth(f, 1); return g ? scan((x) => (inside(x, s) ? g.at(x) : NaN), false).zeros.filter((x) => inside(x, s)) : []; })()].find((x) => { const z = turns(f, x, true, true); return z === 1 || z === -1; });
      if (at !== undefined) set(line, { status: 'wrong', say: [`Έχει ακρότατο στο $x=${show(at)}$. Ακρότατα υπάρχουν και σε σημεία όπου η $f$ δεν παραγωγίζεται.`, `It has an extreme value at $x=${show(at)}$. There can be one also where $f$ has no derivative.`] });
    }
    // «Στο x = 1 έχει μέγιστο, άρα f'(1) = 0», where the exercise ends at 1.
    if (!f && !fns.size && /fermat|φερμα/.test(w) && zone) {
      const m = new RegExp(String.raw`[fgh]\s*['’′]\s*\(\s*(${NUM})\s*\)\s*=\s*0`, 'u').exec(t), x0 = m ? numOf(m[1]) : null;
      if (x0 !== null && (near(x0, zone.a) || near(x0, zone.b))) set(line, { status: 'wrong', say: [`Το Θ. Fermat ισχύει μόνο σε εσωτερικό σημείο. Το $${show(x0)}$ είναι άκρο του διαστήματος: εκεί η παράγωγος μπορεί να μην είναι $0$.`, `Fermat’s theorem holds only at an inner point. $${show(x0)}$ is an end of the interval: the derivative there need not be $0$.`] });
    }
    // A polynomial with letters in it, on the whole line: every point is an inner one.
    const wide = !zone && /(?<!\p{L})[fgh]\s*\(\s*x\s*\)\s*=\s*(?:[-+*·^().,/\d\s²³⁴⁵x]|(?<!\p{L})[αβγκλμabc](?=x|\s|$|[-+*·).,]))+?(?=$|[,.;]?\s+\p{L}{2,}|[,.;]\s)/u.test(raw[0]) && !/[[(]\s*-?\d+\s*[,;]\s*-?\d+\s*[\])]/.test(raw[0]);
    if (!wide && !fns.size && /fermat|φερμα/.test(w) && !/εσωτερικ|παραγωγισ|ανοικτ|interior|inner|differentiab/.test(before)) set(line, { status: 'care', say: ['Λείπουν οι προϋποθέσεις για το Θ. Fermat: γράψτε ότι το σημείο είναι εσωτερικό και ότι η συνάρτηση παραγωγίζεται εκεί.', 'The conditions of Fermat’s theorem are missing: write that the point is an inner one and that the function can be differentiated there.'] });

    /* «Συνεχής στο [0, 2]», «παραγωγίσιμη στο (0, 2)», «συνεχής στο 1», «σταθερή» */
    if (f && !no && !MAYBE.test(w)) {
      const at = (m: RegExpMatchArray, k: number, all: RegExpMatchArray[]) => { const part = t.slice(m.index!, all[k + 1]?.index ?? t.length); const z = spansIn(part).find((q) => !/[=(]\s*$/.test(part.slice(0, q.at))); const p = new RegExp(String.raw`^\S+\s+(?:στο|για|at)\s+(?:σημείο\s+)?(?:x_?0?\s*=\s*)?(${NUM})(?=$|[\s.,;])`, 'u').exec(part); return { s: z?.s ?? null, x: p ? numOf(p[1]) : null }; };
      const all = [...w.matchAll(/(?<!\p{L})(?:συνεχησ|παραγωγισιμη|continuous|differentiable)/gu)];
      all.forEach((m, k) => {
        const { s, x } = at(m, k, all), smooth = /παρ|diff/.test(m[0]), own = about(t.slice(k ? all[k - 1].index : 0, m.index)) ?? f;
        if (s) {
          const h = gap(own, s) ?? jump(own, s) ?? (smooth ? corner(own, s) : null);
          if (h !== null) set(line, { status: 'wrong', say: smooth && gap(own, s) === null ? [`Δεν είναι παραγωγίσιμη παντού εκεί: δείτε το $x=${show(h)}$.`, `It cannot be differentiated everywhere there: look at $x=${show(h)}$.`] : [`Δεν είναι συνεχής παντού εκεί: δείτε το $x=${show(h)}$.`, `It is not continuous everywhere there: look at $x=${show(h)}$.`] });
        } else if (x !== null && Number.isFinite(x) && own.joins.some((j) => near(j, x))) {
          const near_: Span = { a: x - 0.5, b: x + 0.5, ina: true, inb: true }, [l, r] = [beside(own, x, -1), beside(own, x, 1)];
          if (jump(own, near_) !== null) set(line, { status: 'wrong', say: [`Δεν είναι συνεχής στο $${show(x)}$: το όριο από αριστερά είναι $${show(l!)}$, από δεξιά $${show(r!)}$, και η τιμή $${show(own.at(x))}$.`, `It is not continuous at $${show(x)}$: the limit from the left is $${show(l!)}$, from the right $${show(r!)}$, and the value $${show(own.at(x))}$.`] });
          else if (smooth && corner(own, near_) !== null) set(line, { status: 'wrong', say: [`Δεν παραγωγίζεται στο $${show(x)}$: οι πλευρικές παράγωγοι διαφέρουν.`, `It cannot be differentiated at $${show(x)}$: the derivatives from the two sides differ.`] });
          else if (!smooth && l !== null && r !== null) {
            const sides = [/→[^)}\s]*\^?\{?-(?!\d)|αριστερ|left/, /→[^)}\s]*\^?\{?\+(?!\d|∞)|δεξι|right/].map((q) => q.test(before.replace(/[⇔]/g, '→')));
            if (sides[0] !== sides[1]) set(line, { status: 'care', say: [`Ισχύει, αλλά εξετάσατε μόνο τη μία πλευρά του $${show(x)}$. Εκεί αλλάζει ο τύπος: γράψτε και το άλλο πλευρικό όριο.`, `It holds, but only one side of $${show(x)}$ was examined. The formula changes there: write the limit from the other side too.`] });
            else set(line, { status: 'ok' });
          }
        }
      });
      if (/(?<!\p{L})σταθερη(?!\p{L})|constant/u.test(w) && /η [fgh](?!\p{L})|[fgh]\s*(?:\(\s*x\s*\)\s*)?=\s*c|συναρτηση|function/u.test(w)) {
        const s = spans.length === 1 ? spans[0].s : R, vs = points(s, 90).filter((x) => Number.isFinite(f.at(x))), p = vs.find((x) => !near(f.at(x), f.at(vs[0]), 1e-6));
        if (p !== undefined) { const [a, b] = [-1, 1].every((x) => inside(x, s) && Number.isFinite(f.at(x))) && !near(f.at(-1), f.at(1)) ? [-1, 1] : [vs[0], p]; set(line, { status: 'wrong', say: [`Δεν είναι σταθερή: $f(${show(a)})=${show(f.at(a))}$ και $f(${show(b)})=${show(f.at(b))}$. Από $f'=0$ βγαίνει σταθερή μόνο μέσα σε **ένα διάστημα**, όχι σε ένωση διαστημάτων.`, `It is not constant: $f(${show(a)})=${show(f.at(a))}$ and $f(${show(b)})=${show(f.at(b))}$. $f'=0$ gives a constant only inside **one interval**, not on several together.`] }); }
      }
    }

    /* The values a function takes */
    if (f && !no) {
      const own = [...t.matchAll(/(?<!\p{L})([fghφ])\s*\(\s*([[(][^[\]()]*[\])]|Δ|A|Α|D_?[fg]?|R)\s*\)\s*=/gu)], set_ = /συνολο τιμων|range/.exec(w);
      const claims: Array<{ g: Fn; d: Span; v: Span }> = [];
      own.forEach((m, k) => {
        const part = t.slice(m.index, own[k + 1]?.index ?? t.length).split(/\s(?:και|ενώ|and)\s|;/u)[0], last = part.split('=').pop()!, v = spansIn(last)[0], d = /^[[(]/.test(m[2]) ? spansIn(m[2])[0]?.s : zone ?? R, g = fns.get(m[1]);
        if (v && d && g) claims.push({ g, d, v: v.s });
      });
      if (!own.length && set_ && spans.length) { const after = spans.filter((z) => z.at > set_.index && !/(?:στο|στα|πανω στο|on|in)\s*(?:διαστημα\s*|the interval\s*)?$/iu.test(t.slice(0, z.at).normalize('NFD').replace(/\p{M}/gu, '')) || /=\s*$/.test(t.slice(0, z.at))); if (after.length && !/[∪]/.test(t.slice(set_.index))) claims.push({ g: f, d: after.length > 1 ? after[0].s : (() => { const own_ = spans.filter((z) => z.at < set_.index); return own_.length === 1 && /(?:στο|στα|on|in)\s*(?:διάστημα\s*|διαστημα\s*|the interval\s*)?$/iu.test(t.slice(0, own_[0].at)) ? own_[0].s : null; })() ?? zone ?? R, v: after[after.length - 1].s }); }
      for (const { g, d, v } of claims) {
        const got = values(g, d);
        if (!got) continue;
        const text_ = `${got.ina ? '[' : '('}${show(got.a)},\\,${show(got.b)}${got.inb ? ']' : ')'}`, end = (a: number, b: number) => near(a, b, 1e-6) || Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) < 6e-3 && !Number.isInteger(a);
        if (end(got.a, v.a) && end(got.b, v.b) && got.ina === v.ina && got.inb === v.inb) { set(line, { status: 'true' }); continue; }
        const over = end(got.a, v.a) && end(got.b, v.b);
        set(line, { status: 'wrong', say: over ? [`Η μία άκρη είναι μόνο όριο και δεν την παίρνει η συνάρτηση (ή το αντίστροφο): οι τιμές είναι $${text_}$.`, `One end is only a limit and the function never takes it (or the other way round): the values are $${text_}$.`] : [`Οι τιμές της συνάρτησης εκεί είναι $${text_}$. Από τις τιμές στα άκρα βγαίνει το σύνολο τιμών μόνο όπου η συνάρτηση είναι μονότονη.`, `The values of the function there are $${text_}$. The values at the ends give the range only where the function rises or falls all the way.`] });
      }
    }

    /* A greatest or least value, a point of inflection */
    if (f && !no && !MAYBE.test(w) && !/τοπικ|local/.test(w)) for (const m of w.matchAll(new RegExp(String.raw`(μεγιστη|ελαχιστη|greatest|least|maximum|minimum)\s+(?:τιμη|value)?\s*(?:τησ\s+[fgh]\s*)?(?:(?:ειναι|η|το|την|του|is|of)\s+|:\s*|=\s*)*(${NUM})(?=$|[\s.,;])`, 'gu'))) {
      const v = numOf(m[2]), got = v === null ? null : values(f, zone ?? R), top = /μεγ|great|max/.test(m[1]);
      if (v === null || !got) continue;
      const [end, on] = top ? [got.b, got.inb] : [got.a, got.ina];
      if (near(end, v, 1e-6) && on) set(line, { status: 'true' });
      else if (near(end, v, 1e-6)) set(line, { status: 'wrong', say: [`Το $${show(v)}$ είναι μόνο όριο: η συνάρτηση το πλησιάζει και δεν το παίρνει ποτέ, άρα δεν είναι ${top ? 'μέγιστη' : 'ελάχιστη'} τιμή.`, `$${show(v)}$ is only a limit: the function comes near it and never takes it, so it is not a ${top ? 'greatest' : 'least'} value.`] });
    }
    if (f && !no && !MAYBE.test(w)) {
      for (const part of w.split(/\s+(?:και|ενω|and|while)\s+|[;·]\s*|,\s+(?=(?:\p{L}+\s+)?(?:μεγιστ|ελαχιστ|τοπικ|maxim|minim))/u)) {
        const kind = /μεγιστ|maxim/.test(part) ? -1 : /ελαχιστ|minim/.test(part) ? 1 : /ακροτατ|extrem/.test(part) ? 0 : null, turn = /καμπησ|inflection/.test(part);
        if (kind === null && !turn) continue;
        const m = new RegExp(String.raw`(?<!(?:ημ|συν|εφ|σφ|ln|log|sin|cos|tan)\s*[\d.,]*\s*[*·]?\s*|[\d)])x(?:_?0|₀)?\s*=\s*(${NUM})(?![\d\p{L}]|\s*[/*·^√])`, 'u').exec(part) ?? new RegExp(String.raw`(?<!\p{L})(?:στο|στη θεση|at)\s+(?:το\s+)?(?:σημειο\s+)?(${NUM})(?![\d\p{L}(]|\s*[/*·^√])`, 'u').exec(part) ?? new RegExp(String.raw`(?:^|[^'’′\p{L}])[a-zα-ω]?\s*\(\s*(${NUM})\s*[,;]\s*(?:${NUM}|f\s*\([^)]*\))\s*\)`, 'u').exec(part) ?? new RegExp(String.raw`[fgh]\s*\(\s*(${NUM})\s*\)`, 'u').exec(part);
        const x0 = m ? numOf(m[1]) : null;
        if (x0 === null || !Number.isFinite(x0)) continue;
        if (!Number.isFinite(f.at(x0))) { set(line, { status: 'wrong', say: [`Στο $x=${show(x0)}$ η συνάρτηση δεν ορίζεται.`, `The function is not defined at $x=${show(x0)}$.`] }); continue; }
        if (turn) {
          const [l, r] = [bend(f, x0, -1), bend(f, x0, 1)];
          if (l && r && l === r) set(line, { status: 'wrong', say: [`Στο $x=${show(x0)}$ δεν αλλάζει η κυρτότητα: η $f''$ έχει το ίδιο πρόσημο και από τις δύο μεριές. Το $f''(x_0)=0$ δεν αρκεί.`, `The curve does not change its bend at $x=${show(x0)}$: $f''$ has the same sign on both sides. $f''(x_0)=0$ is not enough.`] });
          else if (l && r) set(line, /προσημ|αλλαζ|εναλλασ|κυρτ|κοιλ|θετικ|αρνητικ|sign|convex|concave|['’′]{2}[^\n]*[<>]/.test(before) ? { status: 'ok' } : { status: 'care', say: ['Ισχύει, αλλά το $f\'\'(x_0)=0$ δεν αρκεί: γράψτε ότι η $f\'\'$ αλλάζει πρόσημο εκεί.', 'It holds, but $f\'\'(x_0)=0$ is not enough: write that $f\'\'$ changes sign there.'] });
          continue;
        }
        const edge = [zone, ...raw.slice(0, i + 1).flatMap((q) => spansIn(q).map((z) => z.s))].filter((z): z is Span => Boolean(z));
        const [noLeft, noRight] = [!Number.isFinite(f.at(x0 - 1e-3)) || edge.some((z) => z.ina && near(z.a, x0)), !Number.isFinite(f.at(x0 + 1e-3)) || edge.some((z) => z.inb && near(z.b, x0))];
        const is = turns(f, x0, !noLeft, !noRight);
        if (is === null) continue;
        const wrongKind = kind !== 0 && is !== 0 && is !== kind;
        if (is === 0 && !noLeft && !noRight) {
          // The end of a piece of the study is not the end of the domain.
          const both = turns(f, x0, true, true);
          if (both === 0) set(line, { status: 'wrong', say: [`Στο $x=${show(x0)}$ δεν υπάρχει ακρότατο: η συνάρτηση ${f.at(x0 - 1e-3) < f.at(x0) ? 'ανεβαίνει' : 'κατεβαίνει'} και πριν και μετά. Το $f'(x_0)=0$ δεν αρκεί, πρέπει η $f'$ να αλλάζει πρόσημο.`, `There is no extreme value at $x=${show(x0)}$: the function ${f.at(x0 - 1e-3) < f.at(x0) ? 'rises' : 'falls'} both before and after. $f'(x_0)=0$ is not enough, $f'$ has to change sign.`] });
        } else if (wrongKind && !noLeft && !noRight) set(line, { status: 'wrong', say: is > 0 ? [`Στο $x=${show(x0)}$ η συνάρτηση έχει ελάχιστο και όχι μέγιστο.`, `At $x=${show(x0)}$ the function has a least value, not a greatest one.`] : [`Στο $x=${show(x0)}$ η συνάρτηση έχει μέγιστο και όχι ελάχιστο.`, `At $x=${show(x0)}$ the function has a greatest value, not a least one.`] });
        else if (!wrongKind) set(line, /προσημ|αλλαζ|εναλλασ|αυξουσ|φθινουσ|κυρτ|κοιλ|↑|↓|↗|↘|[<>≤≥]|τετραγων|κορυφ|sign|increas|decreas|πινακ|table|θετικ|αρνητικ|ακρα(?!\p{L})/u.test(before) || !/['’′]\s*(?:\([^)]*\)\s*)?=\s*0|μηδεν|fermat/.test(before) || /(?:μεγιστη|ελαχιστη) τιμη|ολικ/.test(w) ? { status: 'ok' } : { status: 'care', say: ['Ισχύει, αλλά το $f\'(x_0)=0$ δεν αρκεί: γράψτε το πρόσημο της $f\'$ πριν και μετά.', 'It holds, but $f\'(x_0)=0$ is not enough: write the sign of $f\'$ before and after.'] });
      }
    }

    /* Rising and falling, bending */
    if (!no && !MAYBE.test(w.replace(/(?<!\p{L})(?:θα|να)(?!\p{L})/gu, ''))) {
      const spots_ = spansIn(w).map((z) => z.at);
      const words = [...w.matchAll(/αυξουσ|φθινουσ|increasing|decreasing|↑|↓|↗|↘|κυρτη|κοιλη|convex|concave/gu)];
      words.forEach((m, k) => {
        const until = words[k + 1]?.index ?? t.length;
        // The accents that went make no difference to where a bracket is: count in the plain text.
        // f((−∞, −1]) = (−∞, 2] are values, not where it rises.
        const all = spansIn(w).filter((z) => !/[fgh]\s*\(\s*$/.test(w.slice(0, z.at)) && !/(?:=|συνολο τιμων(?:\s+(?:το|ειναι|ειναι το|της f))*)\s*$/.test(w.slice(0, z.at))), ahead = words.length > 1 && spots_.some((q) => q < words[0].index) && !spots_.some((q) => q > words[words.length - 1].index), after = ahead ? [] : all.filter((z) => z.at > m.index && z.at < until), from = words[k - 1]?.index ?? 0, use = after.length ? after : all.filter((z) => z.at < m.index && z.at >= from && !words.slice(0, k).some((q) => !ahead && q.index < z.at && k > 0 && spansIn(w.slice(q.index, z.end)).length === 1));
        const g = about(w.slice(words[k - 1] ? words[k - 1].index + words[k - 1][0].length : 0, m.index)) ?? about(t);
        if (!g) return;
        const everywhere = /(?:στο|σε ολο το|on)\s+(?:συνολο\s+)?(?:r|ir|πεδιο ορισμου|d_?f?)(?![\p{L}\d])/u.exec(w.slice(m.index, until));
        const dir = /αυξ|incr|↑|↗|κυρτ|convex/.test(m[0]) ? 1 : -1, bends = /κυρτ|κοιλ|conv|conc/.test(m[0]);
        const list = use.length ? use.map((z) => z.s) : everywhere ? [R] : [];
        if (!list.length) return;
        if (bends) {
          for (const s of list) { const p = points(s, 60); const bad = p.slice(1, -1).find((_, j) => { const d = g.at(p[j]) * (p[j + 2] - p[j + 1]) + g.at(p[j + 2]) * (p[j + 1] - p[j]) - g.at(p[j + 1]) * (p[j + 2] - p[j]); return Number.isFinite(d) && dir * d < -1e-9 * Math.max(1, Math.abs(g.at(p[j + 1]))) * (p[j + 2] - p[j]); }); if (bad !== undefined) { set(line, { status: 'wrong', say: [`Γύρω από το $x=${show(Math.round(bad * 10) / 10)}$ η καμπύλη στρέφεται ανάποδα.`, `Around $x=${show(Math.round(bad * 10) / 10)}$ the curve bends the other way.`] }); return; } }
          set(line, { status: 'ok' });
          return;
        }
        const hole = everywhere && !use.length && !/πεδιο|d_?f/.test(everywhere[0]) ? gap(g, R) : null;
        if (hole !== null && Number.isFinite(hole)) { set(line, { status: 'wrong', say: [`Η συνάρτηση δεν ορίζεται στο $x=${show(hole)}$, άρα όχι σε όλο το $\\mathbb{R}$: μελετήστε κάθε διάστημα χωριστά.`, `The function is not defined at $x=${show(hole)}$, so not on the whole of $\\mathbb{R}$: study each interval alone.`] }); return; }
        for (const s of list) {
          const bad = against(g, dir, s);
          if (bad) {
            const nice = [1, 2, 0.5, 3, 4, 5].flatMap((h) => [[0, h], [-h, 0], [h, h + 1], [-h - 1, -h]]).find(([x, y]) => inside(x, s) && inside(y, s) && dir * (g.at(y) - g.at(x)) < -1e-9), p = Math.round(bad[0] * 10) / 10;
            if (nice) { const n = names_(t); set(line, { status: 'wrong', say: [`Δεν ισχύει σε όλο αυτό το διάστημα: είναι $${show(nice[0])}<${show(nice[1])}$, αλλά $${n}(${show(nice[0])})${dir > 0 ? '>' : '<'}${n}(${show(nice[1])})$.`, `Not on the whole of this interval: $${show(nice[0])}<${show(nice[1])}$ but $${n}(${show(nice[0])})${dir > 0 ? '>' : '<'}${n}(${show(nice[1])})$.`] }); return; }
            set(line, { status: 'wrong', say: [`Δεν ισχύει σε όλο αυτό το διάστημα: κοντά στο $x=${show(p)}$ η συνάρτηση ${dir > 0 ? 'κατεβαίνει' : 'ανεβαίνει'}.`, `Not on the whole of this interval: near $x=${show(p)}$ the function ${dir > 0 ? 'falls' : 'rises'}.`] }); return;
          }
        }
        // (−∞, 0) ∪ (0, +∞): on each of them, but not on the two together.
        const united = use.some((z, j) => j > 0 && /^\s*∪\s*$/.test(w.slice(use[j - 1].end, z.at))), each = /καθεν|καθε |each/.test(w);
        if (united && !each) for (let j = 1; j < list.length; j++) {
          const bad = against(g, dir, list[j - 1], list[j]);
          if (!bad) continue;
          const [p, q] = [list[j - 1], list[j]].map((s, e) => { const z = [1, 2, 0.5, 3, 4, 0.1].map((d) => (e ? s.a + d : s.b - d)).filter((v) => inside(v, s)); return z; });
          const pair = p.flatMap((x) => q.map((y) => [x, y])).find(([x, y]) => dir * (g.at(y) - g.at(x)) < -1e-9) ?? bad;
          set(line, { status: 'wrong', say: [`Η μονοτονία ισχύει σε κάθε διάστημα χωριστά και όχι στην ένωσή τους: είναι $${show(pair[0])}<${show(pair[1])}$, αλλά $f(${show(pair[0])})${dir > 0 ? '>' : '<'}f(${show(pair[1])})$. Γράψτε «στο … και στο …».`, `It ${dir > 0 ? 'rises' : 'falls'} on each interval alone and not on the two together: $${show(pair[0])}<${show(pair[1])}$ but $f(${show(pair[0])})${dir > 0 ? '>' : '<'}f(${show(pair[1])})$. Write “on … and on …”.`] });
          return;
        }
        set(line, { status: 'ok' });
      });
    }

    /* f(x) ≥ g(x) on an interval, f''(x) < 0 for x < 0 */
    if (!no && !MAYBE.test(w.replace(/(?<!\p{L})αν(?!\p{L})/gu, ''))) {
      const says = [...t.matchAll(/(?<!\p{L})([fgh])\s*(['’′]*)\s*\(\s*x\s*\)\s*(<=|>=|[<>≤≥])\s*(?:([fgh])\s*\(\s*x\s*\)|(0)(?!\d|[,.]\d))/gu)];
      let good = says.length > 0;
      const lead = says.length > 1 && spansIn(t.slice(0, says[0].index)).length > 0 && !spansIn(t.slice(says[says.length - 1].index)).length;
      // «Για 0 < x < e f'(x) > 0, για x > e f'(x) < 0»: the condition comes first.
      const COND = /(?<!\p{L})(?:για|αν|όταν|for|when|if)\s+(?:κάθε\s+)?([^:]*?[<>≤≥∈][^:]*?)\s*(?:είναι|έχουμε|έχω|τότε|then)?\s*[:,]?\s*(?:η\s+)?$/u, early = says.length > 0 && COND.test(t.slice(0, says[0].index));
      says.forEach((m, k) => {
        const g = fns.has(m[1]) ? nth(fns.get(m[1])!, m[2].length) : null, h = m[4] ? fns.get(m[4]) ?? null : null, part = t.slice(m.index + m[0].length, says[k + 1]?.index ?? t.length), before_ = t.slice(k ? says[k - 1].index + says[k - 1][0].length : 0, m.index);
        const cond = early ? COND.exec(before_) : /^\s*(?:,\s*)?(?:για|αν|όταν|for|when|if|if and only if|⇔)\s+(?:κάθε\s+)?(.+?)\s*(?:$|[;:]|,?\s(?:και|ενώ|άρα|οπότε|and|so)\s*$|,?\s(?:άρα|οπότε|so)\s)/u.exec(part), z = lead ? spansIn(before_)[0]?.s : spansIn(part)[0]?.s ?? (says.length === 1 ? spansIn(before_)[0]?.s : undefined);
        const where: Test | null = cond ? setOf(cond[1]) : z ? (x) => inside(x, z) : null;
        if (!g || (m[4] && !h) || !where) { good = false; return; }
        const up = /[>≥]/.test(m[3]), bad = tries(text).find((x) => where(x) && (() => { const d = g.at(x) - (h ? h.at(x) : 0); return Number.isFinite(d) && (up ? d < -1e-7 : d > 1e-7); })());
        if (bad === undefined) return;
        good = false;
        set(line, { status: 'wrong', say: [`Δεν ισχύει παντού εκεί: δοκιμάστε $x=${show(Math.round(bad * 100) / 100)}$.`, `It does not hold everywhere there: try $x=${show(Math.round(bad * 100) / 100)}$.`] });
      });
      if (good) set(line, { status: 'true' });
      // «−x² + 5x − 6 > 0 για x < 2 ή x > 3».
      const m = says.length ? null : /^(.*?[<>≤≥].*?)\s+(?:για|όταν|for|when)\s+(?:κάθε\s+)?(x.*|-?[\d.,/]+\s*[<≤]\s*x.*)$/u.exec(t.replace(/[.;]\s*$/, '')), claim = m && !CASE.test(w) && !/(?<!\p{L})(?:για|αν|όταν|for|if|when)(?!\p{L})/u.test(m[1]) ? claimIn(m[1]) : null, where = m ? setOf(m[2]) : null;
      if (claim && where) {
        const bad = tries(text).find((x) => where(x) && !claim.on(x) && [1e-4, -1e-4].every((h) => !claim.on(x + h) && where(x + h)));
        if (bad !== undefined) set(line, { status: 'wrong', say: [`Δεν ισχύει παντού εκεί: δοκιμάστε $x=${show(Math.round(bad * 100) / 100)}$.`, `It does not hold everywhere there: try $x=${show(Math.round(bad * 100) / 100)}$.`] });
      }
    }

    /* Only one root */
    if (f && !no && /μοναδικ|ακριβωσ (?:μια|ενα)|το πολυ (?:μια|ενα)|μονο μια|exactly one|at most one|unique/.test(w) && !/['’′]\s*\(\s*(?:x|ξ)\s*\)\s*=/.test(w) && (/ριζ|ξ|root|x_?0/.test(w)) && /bolzano|f\s*\(\s*(?:x|ξ|x_?0)\s*\)\s*=\s*0|τησ f|η f/.test(before)) {
      const count = (z: Span) => scan((x) => (inside(x, z) ? f.at(x) : NaN), false).zeros.filter((x) => inside(x, z));
      let s = spans.length ? spans[spans.length - 1].s : zone ?? { a: -30, b: 30, ina: false, inb: false };
      // «Υπάρχει ρίζα στο (0, 1) … είναι μοναδική»: in that interval, unless the sentence is about all of ℝ.
      if (!spans.length && !zone && !/πραγματικ|εξισωσ|στο r(?!\p{L})|equation|real/u.test(w)) { const near_ = raw.slice(0, i).flatMap((q) => spansIn(q).map((z) => z.s)).filter((z) => Number.isFinite(z.a) && Number.isFinite(z.b)).pop(); if (near_ && count(near_).length < 2) s = near_; }
      const zeros = count(s);
      if (zeros.length > 1 && f.pieces.length === 1) set(line, { status: 'wrong', say: [`Δεν είναι μοναδική: ρίζες υπάρχουν κοντά στο $${show(Math.round(zeros[0] * 100) / 100)}$ και στο $${show(Math.round(zeros[1] * 100) / 100)}$.`, `It is not the only one: there are roots near $${show(Math.round(zeros[0] * 100) / 100)}$ and $${show(Math.round(zeros[1] * 100) / 100)}$.`] });
      else if (!/μονοτον|αυξουσ|φθινουσ|↑|↓|1\s*[-–]\s*1|ενα προσ ενα|rolle|ατοπ|κυρτ|['’′]\s*\(\s*x\s*\)[^\n]*[<>≠]|increas|decreas|monoton/.test(before)) set(line, { status: 'care', say: ['Ότι υπάρχει ρίζα δεν λέει ότι είναι μία: γράψτε και γιατί είναι μοναδική, π.χ. από τη μονοτονία.', 'That there is a root does not say that it is the only one: write why too, for example because the function rises.'] });
      else if (!out.has(line)) set(line, { status: 'ok' });
    }
  });

  limits(raw, fns, derive, set);
  oneSided(raw, fns, set);
  integrals(raw, fns, set);
  sums(raw, fns, set);
  // «Α(−2, 3), Β(4, −5)» and then (ΑΒ) = √((4 − 2)² + …).
  const spots = new Map<string, [number, number]>(), latin = (q: string) => q.replace(/[ΑΒΕΖΗΙΚΜΝΟΡΤΥΧ]/g, (z) => 'ABEZHIKMNOPTYX'['ΑΒΕΖΗΙΚΜΝΟΡΤΥΧ'.indexOf(z)]);
  raw.forEach((t, i) => {
    for (const m of t.matchAll(new RegExp(String.raw`(?<![\p{L}\d'’′])(\p{Lu})\s*\(\s*(${NUM})\s*[,;]\s*(${NUM})\s*\)`, 'gu'))) { const [x, y] = [numOf(m[2]), numOf(m[3])]; if (x !== null && y !== null && !spots.has(latin(m[1]))) spots.set(latin(m[1]), [x, y]); }
    const m = /^\s*(?:άρα\s+|οπότε\s+)?\(\s*(\p{Lu})(\p{Lu})\s*\)\s*=\s*(.+)$/u.exec(t), [p, q] = m ? [spots.get(latin(m[1])), spots.get(latin(m[2]))] : [];
    if (!m || !p || !q) return;
    const d = Math.hypot(p[0] - q[0], p[1] - q[1]), v = m[3].split(/[=≈]/).map((z) => numOf(z) ?? attempt(() => { const n = parseMath(z.replace(/[.;]\s*$/, '')); return variablesIn(n).size ? NaN : numberOf(n, 0); }) ?? NaN).find(Number.isFinite);
    if (v !== undefined && !near(v, d, 6e-3)) set(i + 1, { status: 'wrong', say: ['Δεν είναι αυτή η απόσταση των δύο σημείων. Ξαναδείτε τα πρόσημα στις διαφορές $x_2-x_1$ και $y_2-y_1$.', 'That is not the distance of the two points. Look again at the signs in $x_2-x_1$ and $y_2-y_1$.'] });
  });
  // «Για x < 0: √(x²(4 + 1/x²)) = |x|√(4 + 1/x²) = −x√(4 + 1/x²)».
  let side: Test | null = null;
  const lim0 = raw.length ? LIM.exec(raw[0]) : null, whole = lim0 ? formula(raw[0].slice(lim0.index + lim0[0].length).replace(/[.;]\s*$/, '')) : null;
  raw.forEach((t, i) => {
    // The fraction of the limit, as it is on that side.
    if (side && whole && !CASE.test(plainWords(t)) && !/[<>≤≥≠∈⇔⇒→]/.test(t)) {
      const on = side, ns = t.replace(/^\s*(?:\p{L}{2,}\s+)+/u, '').replace(/[.;,]\s*$/, '').split('=').filter((q) => q.trim()).map((q) => attempt(() => parseMath(q)));
      const xs = tries(text).filter((x) => on(x) && Number.isFinite(numberOf(whole, x)));
      if (ns.length && xs.length > 5 && ns.every((n) => n && [...variablesIn(n)].every((v) => v === 'x') && variablesIn(n).size && xs.every((x) => near(numberOf(n, x), numberOf(whole, x), 1e-7)))) set(i + 1, { status: 'true' });
    }
    const m = CASE.exec(plainWords(t)), one = m || labelled.has(i) ? caseIn(t.slice(m?.[0].length ?? 0), true) : null, sides = one && !/[<>≤≥≠∈⇔⇒→]/.test(one.rest) ? one.rest.replace(/[.;,]\s*$/, '').split('=') : [];
    if (one) side = one.where;
    if (!one || sides.length < 2) return;
    const ns = sides.map((q) => attempt(() => parseMath(q)));
    if (!ns.every((n): n is Node => n !== null && [...variablesIn(n)].every((v) => v === 'x'))) return;
    let seen = 0;
    for (const x of tries(text)) { if (!one.where(x)) continue; const vs = ns.map((n) => numberOf(n, x)); if (!vs.every(Number.isFinite)) continue; seen++; if (!vs.every((v) => near(v, vs[0], 1e-7))) return; }
    if (seen > 5) set(i + 1, { status: 'true' });
  });
  const solved = given(raw, text, set, zone, fns, nth, labelled);
  raw.forEach((t, i) => { if (holds(t, fns)) set(i + 1, { status: 'true' }); });
  return merge(c, out, text.split('\n'), lang, solved);
}

/* ---------- Limits ---------- */

const LIM = /\\?lim\s*(?:_?\s*\{\s*x\s*(?:→|⇔|\\to|->)\s*([^{}]+)\}|_?\s*\(\s*x\s*(?:→|⇔|->)\s*([^()]+)\)|_?\s*x\s*(?:→|⇔|->)\s*(\S+))\s*/u;
interface Lim { to: number; side: 1 | -1 | 0; body: Node }
function limits(raw: string[], fns: Map<string, Fn>, derive: (n: Node) => string | null, set: (line: number, v: Verdict) => void): void {
  let last: Lim | null = null;
  const words: string[] = [];
  raw.forEach((t, i) => {
    words.push(plainWords(t));
    for (const bit of t.split(/=(?![^(]*→)/)) {
      const m = LIM.exec(bit);
      if (!m) { if (bit.trim() && !/\p{L}{3}/u.test(bit)) last = null; continue; }
      let to = (m[1] ?? m[2] ?? m[3]).trim();
      const side = /\+\s*$/.test(to) && !/∞/.test(to) ? 1 : /-\s*$/.test(to) ? -1 : 0;
      to = to.replace(/\^?\s*[+-]\s*$/, '');
      // «lim ημx/x = 1 και lim συνx = 1»: two limits side by side, and no step from one to the other.
      if (/(?:(?<!\p{L})(?:και|κι|and)|[,;])\s*$/iu.test(bit.slice(0, m.index))) last = null;
      const at = numOf(to);
      const rest = bit.slice(m.index + m[0].length).replace(/\s*\((?=[^()]*\p{L}{3})[^()]*\)\s*$/u, '').replace(/\s*\(\s*(?:0\s*\/\s*0|[-+]?∞\s*\/\s*[-+]?∞)[^()]*\)\s*$/, '').replace(/^\s*[[{](.*)[\]}]\s*$/, '$1');
      const inner = /^\s*([fgh])\s*\(\s*x\s*\)\s*$/.exec(rest), body = inner ? fns.get(inner[1])?.node ?? null : formula(rest);
      if (at === null || !body) { last = null; continue; }
      const now: Lim = { to: at, side, body }, was: Lim | null = last;
      last = now;
      if (!was || was.to !== now.to || was.body.k !== 'bin' || was.body.op !== '/' || now.body.k !== 'bin' && !now.body) continue;
      const [u, v] = [was.body.a, was.body.b], [du, dv] = [u, v].map((n) => { const s = derive(n); return s ? attempt(() => parseMath(s)) : null; });
      if (!du || !dv || !variablesIn(v).size) continue;
      const q: Node = { k: 'bin', op: '/', a: du, b: dv };
      const same = (a: Node, b: Node) => { let seen = 0; for (const x of [0.37, 1.21, 2.3, 3.7, -0.83, -2.6, 5.9]) { const [p, r] = [numberOf(a, x), numberOf(b, x)]; if (!Number.isFinite(p) || !Number.isFinite(r)) continue; seen++; if (!near(p, r, 1e-8)) return false; } return seen > 1; };
      if (!same(q, now.body) || same(was.body, now.body)) continue;
      const [lu, lv] = [u, v].map((n) => goes(n, was!.to, was!.side)), formed = /0\s*\/\s*0|∞\s*\)?\s*\/\s*\(?\s*[-+]?∞|απροσδιορ|μορφ|\\frac\s*\{?\s*(?:0|[-+]?∞)|indeterminate|(?<!\p{L})form(?!\p{L})|→\s*[-+]?(?:0|∞)[^\n]*→\s*[-+]?(?:0|∞)|=\s*[-+]?(?:0|∞)[\s\S]*=\s*[-+]?(?:0|∞)/u.test(words.join('\n').replace(/\(\s*x\s*(?:→|⇔)[^()]*\)|_\{[^{}]*\}/g, ''));
      if (lu === null || lv === null) { set(i + 1, { status: 'unsure' }); continue; }
      const fits = (near(lu, 0) && near(lv, 0)) || (!Number.isFinite(lu) && !Number.isFinite(lv));
      if (!fits) set(i + 1, { status: 'wrong', say: [`Ο κανόνας De L’Hospital ισχύει μόνο στις μορφές $\\frac{0}{0}$ και $\\frac{\\infty}{\\infty}$. Εδώ ο αριθμητής τείνει στο $${show(lu)}$ και ο παρονομαστής στο $${show(lv)}$.`, `L’Hôpital’s rule holds only for the forms $\\frac{0}{0}$ and $\\frac{\\infty}{\\infty}$. Here the numerator tends to $${show(lu)}$ and the denominator to $${show(lv)}$.`] });
      else if (/(?<!\p{L})δεν?\s+(?:μας\s+)?(?:βοηθ|εφαρμ|μπορ|ισχ|δ[ίι]ν|χρησιμ|does not|cannot)/iu.test(t)) continue;
      else if (!formed) set(i + 1, { status: 'care', say: ['Ισχύει, αλλά λείπει η προϋπόθεση του κανόνα De L’Hospital: γράψτε ότι η μορφή είναι $\\frac{0}{0}$ ή $\\frac{\\infty}{\\infty}$.', 'It holds, but the condition of L’Hôpital’s rule is missing: write that the form is $\\frac{0}{0}$ or $\\frac{\\infty}{\\infty}$.'] });
      else set(i + 1, { status: 'ok' });
    }
  });
}

/** Every limit a line writes, with what follows its last «=». */
const limitsIn = (t: string, fns: Map<string, Fn>): Array<{ to: number; side: 1 | -1 | 0; f: Fn; says: number | 'none' | null; at: string }> => {
  const all = [...t.matchAll(new RegExp(LIM.source, 'gu'))];
  const found = all.flatMap((m, k) => {
    let to = (m[1] ?? m[2] ?? m[3]).trim();
    const side = /\+\s*$/.test(to) && !/∞/.test(to) ? 1 : /-\s*$/.test(to) ? -1 : 0;
    const at = numOf(to.replace(/\^?\s*[+-]\s*$/, ''));
    const part = t.slice(m.index + m[0].length, all[k + 1]?.index ?? t.length), [head, ...rest] = part.split('='), inner = /^\s*([fgh])\s*\(\s*x\s*\)\s*$/.exec(head), n = inner ? null : formula(head.replace(/^\s*[[{](.*)[\]}]\s*$/, '$1')), f = inner ? fns.get(inner[1]) ?? null : n ? plainFn(n) : null;
    if (at === null || !f) return [];
    const said = rest.map((q) => numOf(q.replace(/[.,;]?\s*(?:$|(?:και|ενώ|άρα|οπότε|and|so|while)(?!\p{L}).*$|[,;(].*$)/u, ''))).find((v) => v !== null) ?? null;
    return [{ to: at, side: side as 1 | -1 | 0, f, says: said, at: to, on: k + 1 < all.length && /=\s*$/.test(part) }];
  });
  // «lim f(x) = lim (3x − 1) = 2»: both of them are 2.
  for (let k = found.length - 2; k >= 0; k--) if (found[k].on && found[k].says === null) found[k].says = found[k + 1].says;
  return found;
};
function oneSided(raw: string[], fns: Map<string, Fn>, set: (line: number, v: Verdict) => void): void {
  let first: { f: Fn; to: number; side: 1 | -1 | 0 } | null = null, words = '';
  raw.forEach((t, i) => {
    const w = plainWords(t);
    words += `\n${w}`;
    const all = limitsIn(t, fns);
    first ??= all[0] ?? null;
    let good = all.length > 0 && !/→/.test(t.replace(new RegExp(LIM.source, 'gu'), ''));
    for (const { to, side, f, says } of all) {
      const from = (s: 1 | -1) => beside(f, to, s), [l, r] = Number.isFinite(to) ? [side === 1 ? null : from(-1), side === -1 ? null : from(1)] : [from(to > 0 ? -1 : 1), null];
      const inSpan = (s: 1 | -1) => f.pieces.length > 1 || [1e-3, 1e-4].every((h) => !Number.isNaN(f.at(to + s * h)));
      if (typeof says !== 'number') { good = false; continue; }
      if (Number.isFinite(to) && !side && l !== null && r !== null && !near(l, r, 1e-4) && inSpan(1) && inSpan(-1)) {
        set(i + 1, { status: 'wrong', say: [`Το όριο δεν υπάρχει: από αριστερά είναι $${show(l)}$ και από δεξιά $${show(r)}$.`, `There is no limit: from the left it is $${show(l)}$ and from the right $${show(r)}$.`] });
        good = false; continue;
      }
      const v = l ?? r;
      if (v === null || !near(v, says, 1e-4)) good = false;
    }
    if (good) set(i + 1, { status: 'true' });
    // «The limit of f'/g' does not exist, so neither does the first»: the rule says nothing then.
    if (first && /hospital|dlh/.test(words) && /δεν υπαρχει|does not exist/.test(w) && /αρα|οποτε|επομενωσ|συνεπωσ|(?<!\p{L})so(?!\p{L})|hence/u.test(w) && !all.some((q) => q.says !== null)) {
      const { f, to, side } = first, s = side || (to === Infinity ? -1 : 1), v = beside(f, to, s), o = Number.isFinite(to) && !side ? beside(f, to, -1) : v;
      if (v !== null && o !== null && near(v, o, 1e-4)) set(i + 1, { status: 'wrong', say: [`Όταν το όριο των παραγώγων δεν υπάρχει, ο κανόνας De L’Hospital δεν λέει τίποτα για το αρχικό. Εδώ το αρχικό όριο υπάρχει και είναι $${show(v)}$.`, `Where the limit of the derivatives does not exist, L’Hôpital’s rule says nothing about the first limit. Here it exists and is $${show(v)}$.`] });
    }
  });
}

/* ---------- What the exercise gives, against a case or the answer ---------- */

const CASE = /^\s*(?:\S{1,3}[).:]\s*)?(?:αν|για|οταν|εστω|if|for|when)\s+/u;
/** «x ≥ 1/2. Τότε 2x − 1 = x + 4»: where this case is, and what is done in it. */
function caseIn(rest: string, named: boolean): { where: Test; rest: string } | null {
  for (const cut of rest.matchAll(named ? /[:,]|\.\s+(?:τότε|then)\s|\s(?:τότε|είναι|έχω|έχουμε|then)\s/giu : /:/g)) {
    const head = rest.slice(0, cut.index).trim(), where = /[<>≤≥∈≠]/.test(head) ? setOf(head) : null;
    if (where) return { where, rest: rest.slice(cut.index + cut[0].length).replace(/^\s*(?:τότε|then)\s+/iu, '') };
  }
  return null;
}
/** The equation of the exercise, with every root it has: none where it cannot be listed. */
function equationIn(t: string): { on: Test; roots: number[] } | null {
  const words = t.replace(/[.;]\s+\p{L}.*$/u, '').replace(/[.;]\s*$/, '').split(/\s+/);
  for (let i = 0; i < Math.min(words.length, 14); i++) {
    const s = words.slice(i).join(' '), q = s.split('=');
    if (q.length !== 2 || /^x$/.test(q[0].trim())) continue;
    const [a, b] = q.map((z) => attempt(() => parseMath(z)));
    if (!a || !b || ![a, b].every((n) => [...variablesIn(n)].every((v) => v === 'x')) || !variablesIn(a).size && !variablesIn(b).size) continue;
    const got = scan(curveOf({ k: 'bin', op: '-', a, b }), false);
    const zeros = got.zeros.map((z) => { const r = Math.round(z * 1e6) / 1e6; return near(z, r, 1e-7) ? r : z; }).filter((z) => Number.isFinite(numberOf({ k: 'bin', op: '-', a, b }, z)));
    if (got.runs || !zeros.length || zeros.length > 4) return { on: () => false, roots: [] };
    return { on: (x) => zeros.some((z) => near(z, x, 1e-7)), roots: zeros };
  }
  return null;
}
/** «x = −1 ή x = 4», «Λύσεις: x = −1, x = 5». */
function valuesIn(t: string): { on: Test; values: number[] } | null {
  const list = /^\s*(?:άρα\s+)?(?:οι\s+)?(?:λύσεις|ρίζες|solutions|roots)\s*(?:είναι|της εξίσωσης|are)?\s*(?:οι|τις|τα|το|the)?\s*:?\s*((?:-?[\d.,/]*\d)(?:\s*(?:,|και|ή|and)\s*-?[\d.,/]*\d)*)\s*\.?\s*$/iu.exec(t), plain = list?.[1].split(/,\s+|\s*(?:και|ή|and)\s*/u).map((q) => numOf(q.trim()));
  if (plain?.length && plain.every((v): v is number => v !== null)) return { on: (x) => plain.some((v) => near(v!, x, 1e-7)), values: plain as number[] };
  const vs = [...t.matchAll(new RegExp(String.raw`(?<![\p{L}\d^{(*·/+-]|[-+*/^]\s)x(?:_?\d)?\s*=\s*(${NUM})(?=$|[\s.,;])`, 'gu'))].map((m) => numOf(m[1]));
  if (!vs.length || vs.some((v) => v === null) || /[<>≤≥≠∈]/.test(t) || (t.match(/=/g) ?? []).length !== vs.length) return null;
  return { on: (x) => vs.some((v) => near(v!, x, 1e-7)), values: [...new Set(vs as number[])] };
}
function given(raw: string[], text: string, set: (line: number, v: Verdict) => void, zone: Span | null, fns: Map<string, Fn>, nth: (f: Fn, k: number) => Fn | null, labelled: Set<number>): boolean {
  let g: { on: Test; line: number; roots: number[] | null } | null = null, here: Test | null = null, poles: Node | null = null;
  const at = tries(text), off: number[] = [], must: Test[] = [];
  let solved = false, cases = false, over = false, tried = NaN;
  raw.forEach((t, i) => {
    const w = plainWords(t);
    if (g && !CASE.test(w) && !labelled.has(i)) for (const q of t.matchAll(/x\s*≠\s*-?[\d./]+/g)) { const on = setOf(q[0]); if (on) must.push(on); }
    if (over) return;
    if (!g) {
      const c = i < 3 && !CASE.test(w) && !/^\s*(?:πρεπει|περιορισμ)/.test(w) && /[<>≤≥]/.test(t) && !/['’′]|(?<!\p{L})[fgh]\s*\(/u.test(t) ? claimIn(t.split(/\s*⇔\s*/)[0]) : null;
      if (i < 2 && /[<>≤≥][^<>≤≥]*\s(?:και|and)\s[^<>≤≥]*[<>≤≥]/u.test(t) && !/\s(?:με|για|with|for)\s/u.test(t)) { over = true; return; }
      if (c && !/^x\s*(?:∈|[<>≤≥])/.test(c.text)) { g = { on: c.on, line: i + 1, roots: null }; const q = c.text.split(/<=|>=|[<>≤≥]/).map((z) => attempt(() => parseMath(z.replace(/\s*(?:,|με|with|και|and)\s.*$/u, '')))); if (q.length >= 2 && q[0] && q[1]) poles = { k: 'bin', op: '-', a: q[0], b: q[1] };
        // x³ − 3x² + 4 ≤ 0 holds at x = 2 too, where the curve only touches 0: that point has to be tried.
        const p = poles, z = p && attempt(() => scan(curveOf(p), false).zeros); if (z && z.length < 9) at.push(...z.map((x) => { const r = Math.round(x * 5040) / 5040; return near(r, x, 1e-7) ? r : x; })); }
      const e = !g && i < 3 && !CASE.test(w) && !labelled.has(i) && !/^\s*(?:πρεπει|περιορισμ)/.test(w) && !/['’′]|(?<!\p{L})[fghφ]\s*\(|[<>≤≥∈∫]|lim/u.test(t) ? equationIn(t.split(/\s*⇔\s*/)[0]) : null;
      // The exercise is an equation that this cannot answer: the next line is not the exercise.
      if (e && !e.roots.length) { over = true; return; }
      if (e) { g = { on: e.on, line: i + 1, roots: e.roots }; at.push(...e.roots, ...e.roots.map((x) => x + 1e-3)); }
      return;
    }
    const on = g.on, last = t.split(/⇔|⇒|=>|(?<!\p{L})(?:άρα|οπότε|δηλαδή|so|hence)(?!\p{L}),?/u).map((q) => q.trim()).filter(Boolean);
    const m = CASE.exec(w);
    if (/^\s*(?:πρεπει|περιορισμ|οριζ(?:εται|ονται)|πεδιο ορισμου|we need|must|restriction|defined)/.test(w)) { for (const q of t.replace(/^[^:]*:/, '').split(/⇔|⇒|=>|\.\s+\p{L}+|,?\s*(?<!\p{L})(?:άρα|αρα|οπότε|δηλαδή|so)(?!\p{L})/u)) { const c = claimIn(q); if (c) must.push(c.on); } return; }
    // One case of the exercise: every step in it holds there exactly where the exercise does.
    const within_ = (part: string, where: Test) => {
      const steps = part.split(/⇔|⇒|=>|(?<!\p{L})(?:άρα|οπότε|δηλαδή|so|hence)(?!\p{L}),?|:|,\s+(?=[^\d])/u).map((q) => q.trim()).filter(Boolean).map((q) => (/ισχυει|παντα|true|holds/.test(plainWords(q)) && !/[<>≤≥=]/.test(q) ? ((() => true) as Test) : setOf(q) ?? setOf(q.replace(/\s*[([]?\s*(?:(?:η |οποια )?(?:είναι\s+)?δεκτ[ήό]|αδύνατ\p{L}*|που (?:είναι δεκτ|απορρ)|απορρ[ίι]πτεται).*$/iu, '')))).filter((q): q is Test => Boolean(q));
      const whole = steps.filter((q) => agree(q, on, at, where));
      return steps.length > 0 && whole.length > 0 && steps[steps.length - 1] === whole[whole.length - 1] && steps.filter((q) => !whole.includes(q)).every((q) => at.every((x) => !where(x) || q(x)));
    };
    const one = m || labelled.has(i) || /^\s*[^:=]*[<>≤≥∈][^:=]*:/.test(t) ? caseIn(t.slice(m?.[0].length ?? 0), Boolean(m) || labelled.has(i)) : null;
    if (one) { cases = true; here = one.where; if (within_(one.rest, one.where)) set(i + 1, { status: 'true' }); return; }
    if (m) { cases = true; return; }
    const ends = !g.roots && last.length ? claimIn(last[last.length - 1]) : null;
    if (ends && agree(ends.on, on, at)) { set(i + 1, { status: 'true' }); solved = true; off.length = 0; return; }
    if (here && within_(t.replace(/^\s*(?:άρα|οπότε|δηλαδή|so|hence)(?!\p{L}),?\s*/iu, ''), here)) { set(i + 1, { status: 'true' }); return; }
    // «Ρίζες −1 και 2» of (x + 1)/(x − 2) ≥ 0: where the sign can change.
    if (/^\s*(?:οι )?(?:ριζεσ|roots)/.test(w) && poles) {
      const p = poles, vs = [...t.matchAll(/-?\d+(?:[.,/]\d+)?/g)].map((q) => numOf(q[0])!);
      if (vs.length && vs.every((v) => Math.abs(numberOf(p, v)) < 1e-9 || !Number.isFinite(numberOf(p, v)))) set(i + 1, { status: 'true' });
      return;
    }
    const tail = last[last.length - 1] ?? '', roots = g.roots, s = !last.length ? null : roots ? (/δεκτ|απορρ|reject|accept/iu.test(tail) ? null : valuesIn(tail)) : { ...claimIn(tail)!, values: null };
    if (!s || !s.on) return;
    if (roots) {
      if (roots.length === s.values!.length && roots.every((x) => s.values!.some((v) => near(v, x, 1e-6)))) { set(i + 1, { status: 'true' }); solved = true; }
      return;
    }
    if (agree(s.on, on, at)) { set(i + 1, { status: 'true' }); solved = true; off.length = 0; return; }
    solved = false;
    // Not even where every restriction that was written holds: a point to show.
    const there = (x: number) => must.every((q) => q(x)), x = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, ...at].find((v) => there(v) && s.on(v) !== on(v) && [1e-3, -1e-3].every((h) => there(v + h) && s.on(v + h) === s.on(v) && on(v + h) === on(v)));
    // Right with the restrictions that were written. On the way it is a step; the answer itself has to say them.
    if (x === undefined) { if (i + 1 < raw.length && agree((v) => s.on(v) && there(v), on, at)) set(i + 1, { status: 'true' }); off.length = 0; }
    else { off.push(i + 1); tried = x; }
  });
  if (off.length > 1 && !cases && !solved) set(off[0], { status: 'wrong', say: [`Δεν έχει τις ίδιες λύσεις με την αρχική ανίσωση: δοκιμάστε $x=${show(Math.round(tried * 100) / 100)}$.`, `It does not have the same solutions as the inequality you began with: try $x=${show(Math.round(tried * 100) / 100)}$.`] });
  // With cases, what counts is the answer they end in.
  if (cases && !solved && off.includes(raw.length)) set(raw.length, { tail: true, status: 'wrong', say: [`Δεν είναι οι λύσεις της αρχικής ανίσωσης: δοκιμάστε $x=${show(Math.round(tried * 100) / 100)}$.`, `These are not the solutions of the inequality you began with: try $x=${show(Math.round(tried * 100) / 100)}$.`] });
  const eq = g as { on: Test; line: number; roots: number[] | null } | null, last = raw[raw.length - 1] ?? '', got = eq?.roots && raw.length > eq.line && !/απορρ|δεκτ|reject|accept|≈/iu.test(last) ? valuesIn(last.split(/⇔|⇒/).pop()!) : null;
  if (eq?.roots && got && !solved) {
    const extra = got.values.find((v) => !eq.roots!.some((x) => near(v, x, 2e-2))), lost = eq.roots.find((x) => !got.values.some((v) => near(v, x, 2e-2)));
    const all = raw.join('\n'), free = !/[<>≤≥∈]/.test(raw.slice(0, eq.line).join('')) && !/θετικ|αρνητικ|ακεραι|φυσικ|μικροτερ|μεγαλυτερ|positive|negative|integer|natural|smallest|largest/.test(plainWords(all)) && !/απορρ|reject/iu.test(all);
    const told = [...all.matchAll(new RegExp(NUM, 'gu'))].map((m) => numOf(m[0]));
    if (extra !== undefined && (cases || lost !== undefined && !/(?<!\p{L})(?![xΔ])\p{L}\s*=/u.test(all))) set(raw.length, { tail: true, status: 'wrong', say: [`Το $x=${show(extra)}$ δεν επαληθεύει την αρχική εξίσωση: βάλτε το στη θέση του $x$.`, `$x=${show(extra)}$ does not satisfy the equation you began with: put it in the place of $x$.`] });
    else if (lost !== undefined && free && !told.some((v) => v !== null && near(v, lost, 2e-2))) set(raw.length, { tail: true, status: 'wrong', say: [`Λείπει μία λύση της αρχικής εξίσωσης, κοντά στο $x=${show(Math.round(lost * 100) / 100)}$.`, `One solution of the equation you began with is missing, near $x=${show(Math.round(lost * 100) / 100)}$.`] });
  }
  // The zeros of f' inside the interval that the exercise gives: the others are no loss.
  if (zone) raw.forEach((t, i) => {
    const m = /(?<!\p{L})([fgh])\s*['’′]\s*\(\s*x\s*\)\s*=\s*0/u.exec(t), z = zone, f = m && fns.has(m[1]) ? nth(fns.get(m[1])!, 1) : null, vs = [...t.replace(/\([^()]*απορρ[^()]*\)/gu, '').matchAll(new RegExp(String.raw`x\s*=\s*(${NUM})(?=$|[\s.,;(])`, 'gu'))].map((q) => numOf(q[1])).filter((v): v is number => v !== null && inside(v, z));
    if (!f || !vs.length) return;
    const zeros = scan((x) => (inside(x, z) ? f.at(x) : NaN), false).zeros.filter((x) => inside(x, z));
    if (zeros.length && zeros.every((x) => vs.some((v) => near(v, x, 1e-6))) && vs.every((v) => zeros.some((x) => near(v, x, 1e-6)))) set(i + 1, { status: 'true' });
  });
  return solved && (!eq?.roots || cases);
}

/* ---------- Integrals and areas ---------- */

/** «Ζητάμε το εμβαδόν», «Ε = ∫…», «Ε(Ω) = …». */
const AREA = /εμβαδ|area|(?<![\p{L}\d])[eε]\s*(?:\(\s*ω\s*\))?\s*=/u;
const INT = new RegExp(String.raw`(-?\s*)(?:∫|\\int)\s*(?:_\s*\{?\s*(${NUM})\s*\}?\s*\^\s*\{?\s*(${NUM})\s*\}?|\(?\s*(?:από\s+)?(${NUM})\s+(?:έως|ως|εως|μέχρι|to)\s+(${NUM})\s*\)?|[[(]\s*(${NUM})\s*(?:[,;→]|->)\s*(${NUM})\s*[\])])\s*(.+?)\s*d\s*x`, 'gu');
/** What a side is worth, with its integrals and its [F(x)] worked out by number. */
function amount(side: string, fns: Map<string, Fn>): number | null {
  let bad = false;
  const fnOf = (body: string): { f: Fn; bars: boolean } | null => {
    const bars = /^\(?\s*\|\s*([fghφ])\s*\(\s*x\s*\)\s*\|\s*\)?$/u.exec(body), plain = /^\(?\s*([fghφ])\s*\(\s*x\s*\)\s*\)?$/u.exec(body), own = fns.get((bars ?? plain)?.[1] ?? ''), n = own ? null : attempt(() => parseMath(body));
    return own ? { f: own, bars: Boolean(bars) } : n && [...variablesIn(n)].every((v) => v === 'x') ? { f: plainFn(n), bars: false } : null;
  };
  const nums = side.replace(INT, (_, sign: string, a1, b1, a2, b2, a3, b3, body: string) => {
    const [a, b] = [numOf(a1 ?? a2 ?? a3), numOf(b1 ?? b2 ?? b3)], g = fnOf(body);
    if (a === null || b === null || !Number.isFinite(b - a) || !g) { bad = true; return ''; }
    let all = 0;
    for (let k = 0; k < 4000; k++) { const v = g.f.at(a + ((b - a) * (k + 0.5)) / 4000); all += g.bars ? Math.abs(v) : v; }
    if (!Number.isFinite(all)) bad = true;
    return `${sign}(${((all * (b - a)) / 4000).toFixed(9)})`;
  }).replace(ENDS_, (_, body: string, a1, b1, a2, b2) => {
    const [a, b] = [numOf(a1 ?? a2), numOf(b1 ?? b2)], g = fnOf(body), v = g && a !== null && b !== null ? g.f.at(b) - g.f.at(a) : NaN;
    if (!Number.isFinite(v)) { bad = true; return ''; }
    return `(${v.toFixed(9)})`;
  });
  if (bad || /∫|\[/.test(nums)) return null;
  const v = numOf(nums.trim()) ?? attempt(() => { const n = parseMath(nums); return variablesIn(n).size ? NaN : numberOf(n, 0); });
  return v !== null && Number.isFinite(v) ? v : null;
}
const ENDS_ = new RegExp(String.raw`\[([^[\]]*x[^[\]]*)\]\s*(?:_\s*\{?\s*(${NUM})\s*\}?\s*\^\s*\{?\s*(${NUM})\s*\}?|\s*από\s+(${NUM})\s+(?:έως|ως|εως|μέχρι)\s+(${NUM}))`, 'gu');
/** Every side of the line is worth the same, and the same as the line before where it goes on from there. */
function sums(raw: string[], fns: Map<string, Fn>, set: (line: number, v: Verdict) => void): void {
  let was: number | null = null, seen = false;
  const worth = new Map<string, number>();
  raw.forEach((t, i) => {
    seen ||= /∫/.test(t);
    if (!seen) return;
    // «x = 0 → u = 1, x = √3 → u = 4», «du = 2x dx»: said on the way, and not what the integral is equal to.
    if (!/∫|\[/.test(t) && (/[→⇔].*=|=.*[→⇔]/.test(t) || /(?<!\p{L})d\s*[utωy]\s*=/u.test(t)) && !/^\s*=/.test(t)) return;
    const sides = t.replace(/\(?\s*τ\.?\s*μ\.?\s*\)?\s*\.?\s*$/u, '').split('=').map((q) => q.trim()), on = sides[0] === '';
    const vs = sides.filter((q, k) => q && !(k === 0 && /^(?:\p{L}+\s+)?\p{Lu}(?:\s*\(\s*Ω\s*\))?$/u.test(q))).map((q) => amount(q, fns));
    const same = vs.length > 0 && vs.every((v) => v !== null && near(v, vs[0]!, 1e-5));
    if (same && (on ? was !== null && near(was, vs[0]!, 1e-5) : vs.length > 1 && /∫|\[/.test(t))) set(i + 1, { status: 'true' });
    was = vs.length ? vs[vs.length - 1] : null;
    // I = ∫… further up, and here I = something else.
    const name = /(?:^|[\s,:])([IΙJ])\s*$/u.exec(sides[0])?.[1].replace('Ι', 'I'), v = vs.find((q) => q !== null);
    // «I = J προκύπτει 2I = π/2»: 2I, and not I.
    if (/\d\s*[·*]?\s*[IΙJ]\s*$/u.test(sides[1] ?? '') || /[-+*\/·]\s*[IΙJ]\s*$/u.test(sides[0])) return;
    // Ι = ∫… and J = ∫…, both on one line.
    if (!name || v === undefined || v === null || sides.length < 2 || (t.match(/(?<!\p{L})[IΙJ]\s*=/gu) ?? []).length > 1) return;
    const old = worth.get(name);
    if (old === undefined) worth.set(name, v);
    else if (!near(old, v, 2e-2) && Math.abs(old - v) > 2e-2) set(i + 1, { status: 'wrong', say: ['Δεν είναι ίσο με το ολοκλήρωμα που γράψατε πιο πάνω: ελέγξτε τα πρόσημα.', 'It is not equal to the integral you wrote above: check the signs.'] });
  });
}
function integrals(raw: string[], fns: Map<string, Fn>, set: (line: number, v: Verdict) => void): void {
  let broken: { x: number; line: number } | null = null, words = '', split = false;
  raw.forEach((t, i) => {
    const w = plainWords(t);
    words += `\n${w}`;
    if (!i && /[;?]\s*$/.test(t)) return;
    const none = /δεν οριζ|ασυνεχ|δεν ειναι συνεχ|δεν υπαρχει|undefined|not defined/.test(words);
    if (broken && broken.line < i + 1 && !none && /\d/.test(t) && /^\s*=|\[[^\]]*x[^\]]*\]|^\s*[ΙIΕE]\s*=|^\s*[[-]/u.test(t)) {
      set(i + 1, { status: 'wrong', say: [`Η συνάρτηση δεν ορίζεται στο $x=${show(broken.x)}$, μέσα στο διάστημα της ολοκλήρωσης: το ολοκλήρωμα αυτό δεν υπολογίζεται με μια αρχική.`, `The function is not defined at $x=${show(broken.x)}$, inside the interval of integration: this integral cannot be found from an antiderivative.`] });
      broken = null;
    }
    t = t.replace(/(?<!\p{L})d\s*x\s*\/\s*(\([^()]*\)|[\p{L}\d²³⁴^]+)/gu, '1/$1 dx');
    const all = [...t.matchAll(INT)];
    for (const m of all) {
      const [a, b] = [numOf(m[2] ?? m[4] ?? m[6]), numOf(m[3] ?? m[5] ?? m[7])];
      if (a === null || b === null || !Number.isFinite(a) || !Number.isFinite(b) || a >= b) continue;
      const body = m[8].trim(), name = /^\(?\s*([fghφ])\s*\(\s*x\s*\)\s*\)?$/u.exec(body), f = name ? fns.get(name[1]) ?? null : (() => { const n = attempt(() => parseMath(body)); return n && [...variablesIn(n)].every((v) => v === 'x') ? plainFn(n) : null; })();
      if (!f) continue;
      const hole = gap(f, { a, b, ina: false, inb: false });
      if (hole !== null) {
        if (none) continue;
        const after = t.slice(m.index + m[0].length);
        if (/=\s*(?:\[|-?\d)/.test(after)) set(i + 1, { status: 'wrong', say: [`Η συνάρτηση δεν ορίζεται στο $x=${show(hole)}$, μέσα στο διάστημα της ολοκλήρωσης: το ολοκλήρωμα αυτό δεν υπολογίζεται με μια αρχική.`, `The function is not defined at $x=${show(hole)}$, inside the interval of integration: this integral cannot be found from an antiderivative.`] });
        else broken = { x: hole, line: i + 1 };
        continue;
      }
      // An area adds what is under the axis too. Once it was split, each part may have either sign.
      if (new Set(all.map((q) => [q[2] ?? q[4] ?? q[6], q[3] ?? q[5] ?? q[7]].join(' '))).size > 1 || /\|/.test(body)) split = true;
      if (split) continue;
      // Ε = ∫f(x)dx = ∫(x² − 2x)dx is one area, written twice.
      const twice = all.slice(1).every((q, k) => /^\s*=\s*$/.test(t.slice(all[k].index + all[k][0].length, q.index)));
      if (!AREA.test(words) || all.length > 1 && (!twice || m !== all[0]) || /\|/.test(body) || !/^\s*(?:[^=∫]*=)?\s*\|?\s*$/.test(t.slice(0, m.index)) && !AREA.test(w)) continue;
      const vs = Array.from({ length: 200 }, (_, k) => f.at(a + ((b - a) * (k + 0.5)) / 200)), [low, high] = [Math.min(...vs), Math.max(...vs)], minus = /-/.test(m[1]);
      if (low < -1e-9 && high > 1e-9) set(i + 1, { status: 'wrong', say: ['Για εμβαδόν ολοκληρώνουμε το $|f(x)|$. Εδώ η συνάρτηση αλλάζει πρόσημο μέσα στο διάστημα: χωρίστε το εκεί που μηδενίζεται.', 'For an area we integrate $|f(x)|$. Here the function changes sign inside the interval: split it where it is zero.'] });
      else if ((minus ? high : -low) > 1e-9 && (minus ? low : -high) > -1e-9) set(i + 1, { status: 'wrong', say: ['Για εμβαδόν ολοκληρώνουμε το $|f(x)|$. Εδώ αυτό που ολοκληρώνεται είναι αρνητικό στο διάστημα.', 'For an area we integrate $|f(x)|$. Here what is integrated is negative on the interval.'] });
    }
  });
}

/* ---------- Together with what the other readers found ---------- */

/** (λ + 1)² = 16 and «λ + 1 = 4 ή λ + 1 = −4»: the same values, found by trying. */
function sameRoots(a: string, b: string): boolean {
  const of = (t: string) => attempt(() => {
    const all = t.replace(/^\s*(?:άρα|οπότε|δηλαδή|so|hence)\s+/iu, '').split(/\s+(?:ή|or)\s+/u).map((q) => q.split('=')), names = new Set<string>();
    if (!all.every((q) => q.length === 2)) return null;
    const fs = all.map(([l, r]) => { const n: Node = { k: 'bin', op: '-', a: parseMath(l), b: parseMath(r) }; variablesIn(n, names); return n; }), [name, more] = [...names];
    if (!name || more) return null;
    const as = (n: Node): Node => (n.k === 'var' ? { ...n, name: 'x' } : n.k === 'bin' ? { ...n, a: as(n.a), b: as(n.b) } : n.k === 'neg' || n.k === 'fn' ? { ...n, a: as(n.a) } : n);
    const got = fs.map((n) => scan(curveOf(as(n)), false));
    return got.some((g) => g.runs) ? null : { name, at: [...new Set(got.flatMap((g) => g.zeros).map((x) => Math.round(x * 1e6) / 1e6))].sort((p, q) => p - q) };
  });
  const [p, q] = [of(a), of(b)];
  return Boolean(p && q && p.name === q.name && p.at.length && p.at.length === q.at.length && p.at.every((x, i) => near(x, q.at[i], 1e-5)));
}

/** The remark about restrictions that have to come back at the end. */
const ENDS = /Επιτρέπεται \(π\.χ\. ύψωση|That can happen \(squaring|χρειάζονται οι περιορισμοί στο τέλος|the restrictions are needed at the end/;
function merge(c: StepCheck, by: Map<number, Verdict>, raw: string[], lang: Lang, solved: boolean): StepCheck {
  const unsure = lang === 'el' ? 'Δεν μπορώ να ελέγξω αυτή τη γραμμή με βεβαιότητα.' : 'I cannot check this line with certainty.';
  const pick = (p?: Pair) => (p ? p[lang === 'el' ? 0 : 1] : undefined);
  const lastOf = new Map<number, number>(), many = new Set<number>();
  c.lines.forEach((l, i) => { if (lastOf.has(l.line)) many.add(l.line); lastOf.set(l.line, i); });
  const lines = c.lines.map((l, i): StepLine => {
    const v = by.get(l.line), w = plainWords(l.text);
    if (l.status === 'care' && v?.status !== 'wrong' && v?.status !== 'care' && ENDS.test(l.say ?? '')) {
      // «Πρέπει x > 0» is no step, and restrictions that were kept to the end are no question.
      if (/^\s*(?:πρεπει|περιορισμ|οριζ(?:εται|ονται)|πεδιο ορισμου|we need|must|restriction|defined)/.test(plainWords(raw[l.line - 1] ?? ''))) return { line: l.line, text: l.text, status: 'note' };
      if (solved || c.first === null && c.end === 'done') return { line: l.line, text: l.text, status: 'ok' };
    }
    // «x → 0⁺ ⇒ u → +∞» is no equation.
    if (l.status === 'wrong' && !v && /^[^=]*→[^=]*→[^=]*$/.test((raw[l.line - 1] ?? '').replace(new RegExp(LIM.source, 'gu'), ''))) return { line: l.line, text: l.text, status: 'unsure', say: unsure };
    if (l.status === 'wrong' && !v && /^\s*(?:\S{1,3}\)\s*)?(?:για|όταν|αν|when|as|for)?\s*(?:το\s+)?x\s*→/iu.test(raw[l.line - 1] ?? '')) return { line: l.line, text: l.text, status: 'unsure', say: unsure };
    // A negative number of terms, a negative length: the solution that goes, with its reason.
    if (l.status === 'wrong' && !v && /^(?:Χάθηκε λύση|A solution was lost)/.test(l.say ?? '') && /απορρ[ιί]πτ|reject/iu.test(l.text) && (/[<>]\s*0|αρνητικ|θετικ|φυσικ|ακεραι|μηκοσ|πληθοσ|negative|positive|integer|natural|length/u.test(w) || /^\s*ν\s*=/u.test(l.text))) return { line: l.line, text: l.text, status: 'unsure', say: lang === 'el' ? 'Η μία λύση απορρίφθηκε για λόγο που είναι της άσκησης: δείτε ότι ισχύει.' : 'One solution was rejected for a reason that belongs to the exercise: see that it holds.' };
    // «Συνεπώς λ = 1 ή λ = 3», after one case gave λ = 1 and the other λ = 3.
    if (l.status === 'wrong' && !v) {
      const each = l.text.replace(/^\s*(?:\p{L}+[,:]?\s+)*?(?=\p{L}\s*=)/u, '').split(/\s+(?:ή|or)\s+|,\s+/u).map((q) => /^(\p{L})\s*=\s*([^=\s]+?)[.;]?$/u.exec(q.trim())), told = c.lines.slice(0, i).map((q) => q.text.replace(/\s/g, '')).join('\n');
      if (each.length > 1 && each.every((q) => q && told.includes(`${q[1]}=${q[2]}`))) return { line: l.line, text: l.text, status: 'unsure', say: unsure };
    }
    if (l.status === 'wrong' && !v) { const above = c.lines.slice(0, i).reverse().find((q) => q.status !== 'note'); if (above && above.line !== l.line && /^(?:Αυτή η γραμμή δεν προκύπτει|This line does not follow)/.test(l.say ?? '') && sameRoots(above.text, l.text)) return { line: l.line, text: l.text, status: 'ok' }; }
    if (v?.status === 'true' && lastOf.get(l.line) !== i) return l.status === 'wrong' || l.status === 'care' || l.status === 'unsure' ? { line: l.line, text: l.text, status: 'ok' } : l;
    if (!v || lastOf.get(l.line) !== i) return l;
    const keep = { line: l.line, text: many.has(l.line) ? l.text : (raw[l.line - 1] ?? l.text).trim() };
    if (v.status === 'wrong') return l.status === 'wrong' && !/^(?:Οι πράξεις μέσα|The sums inside)/.test(l.say ?? '') && l.text.length > keep.text.length / 2 ? { ...l, slip: l.slip ?? pick(v.say) } : { ...keep, status: 'wrong', say: pick(v.say) };
    if (v.status === 'care') return l.status === 'wrong' ? l : { ...keep, status: 'care', say: pick(v.say) };
    if (v.status === 'true') return l.status === 'wrong' || l.status === 'care' || l.status === 'unsure' ? { ...keep, status: 'ok' } : l;
    if (v.status === 'unsure') return l.status === 'note' ? { ...keep, status: 'unsure', say: lang === 'el' ? 'Αυτό το συμπέρασμα δεν ελέγχθηκε: δείτε αν ισχύουν οι προϋποθέσεις του θεωρήματος.' : 'This conclusion was not checked: see whether the conditions of the theorem hold.' } : l;
    return l.status === 'note' || l.status === 'unsure' ? { ...keep, status: 'ok', ...(v.say ? { say: pick(v.say) } : {}) } : l;
  });
  const at = lines.findIndex((l) => l.status === 'wrong');
  if (at < 0 && c.first !== null) {
    // What was called a mistake holds. The lines under it were never judged.
    const left = lines.map((l): StepLine => (l.status !== 'follows' ? l : by.get(l.line)?.status === 'true' || by.get(l.line)?.status === 'ok' ? { ...l, status: 'ok' } : { line: l.line, text: l.text, status: 'unsure', say: unsure }));
    return { ...c, first: null, lines: left, end: left.some((l) => l.status === 'unsure') ? 'unknown' : 'going' };
  }
  if (at < 0) return { ...c, lines, end: c.end === 'done' && lines.some((l) => l.status === 'unsure') ? 'unknown' : c.end };
  return { ...c, first: lines[at].line, end: 'wrong', lines: lines.map((l, i) => (i > at && (l.status === 'ok' || l.status === 'wrong' && (by.get(l.line)?.tail || l.say === lines[at].say && !l.slip)) ? { line: l.line, text: l.text, status: 'follows' as const } : l)) };
}
