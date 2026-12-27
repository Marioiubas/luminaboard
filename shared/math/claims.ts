import { variablesIn, type Node } from './equivalence';
import { bare, clauses, close, goes, LIMIT, numberIn, parse, type Say, type World } from './lines';
import { given } from './given';
import { habits } from './habits';
import { overlooked } from './overlooked';
import { answered } from './answered';
import { posed } from './posed';
import { recalled } from './recalled';
import { stated } from './stated';
import { missteps } from './missteps';
import { turned } from './turned';
import { areaOf, at, attempt, differ, gauss, whereOf } from './truth';

/**
 * More of what a line claims, held against the exercise: an antiderivative, an area, a division, where f goes up or
 * bends, a formula said to hold for every x, the value of συν2x when ημx is given, an inequality turned the wrong way.
 */
export interface Line { i: number; t: string; c: string[][]; b: string }
export interface Page { q: string; b0: string; all: string; lines: Line[]; /** The one formula for f. */ fx: Node | null; put: (i: number, s: Say | null | undefined) => void; topic: (T: { worlds: World[]; why: (names: string[]) => Say } | null) => void }

const onlyX = (n: Node | null): n is Node => Boolean(n) && [...variablesIn(n!)].join() === 'x';
const FN = /ημ|συν|εφ|σφ|sin|cos|tan|cot|ln|log|sqrt|√|exp/;
const splitEq = (s: string) => s.split('=').map((z) => z.trim());
/** Different wherever both exist, at the numbers given. */
function unlike(p: Node, q: Node, xs: number[], v = 'x'): boolean {
  let seen = 0, off = 0;
  for (const x of xs) { const [a, b] = [at(p, { [v]: x }), at(q, { [v]: x })]; if (!Number.isFinite(a) || !Number.isFinite(b)) continue; seen++; if (!close(a, b, 1e-6)) off++; }
  return seen >= 4 && off >= 0.75 * seen;
}
const SPREAD = [0.31, 0.77, 1.23, 1.9, 2.6, 3.7, 5.2, -0.4, -1.3, -2.2, -3.9];
const slope = (f: Node, x: number) => (at(f, { x: x + 1e-5 }) - at(f, { x: x - 1e-5 })) / 2e-5;
const bend = (f: Node, x: number) => (at(f, { x: x + 1e-3 }) + at(f, { x: x - 1e-3 }) - 2 * at(f, { x })) / 1e-6;

/* ---------- Integrals and areas ---------- */

const END = String.raw`(\{[^{}]*\}|\(\s*-?[\d./]+\s*\)|\(\s*-?[\d./π]+\s*\)|-?[\d./]*π(?:/\d+)?|-?\d+(?:[./]\d+)?|e)`, UP = String.raw`(?:\s*\^\s*${END}|([⁻⁰¹²³⁴-⁹]+))`;
const INTEGRAL = new RegExp(String.raw`∫\s*_\s*${END}${UP}\s*(.+?)\s*\*?\s*d\s*x(?!\p{L})`, 'gu'), BRACKET = new RegExp(String.raw`\[([^[\]]+)\]\s*_\s*${END}${UP}`, 'gu');
const end = (s: string | undefined, small: string | undefined): number => numberIn((s ?? small!.normalize('NFKC').replace(/−/g, '-')).replace(/[{}]/g, ' '));
export const wordy = (t: string) => t.replace(/ολοκλ[ήη]ρωμα\s*\(\s*(?:απ[όο]\s+)?(-?[\d./π]+)\s+(?:έως|εως|ως)\s+(-?[\d./π]+)\s*\)/giu, '∫_{$1}^{$2}').replace(/∫\s*\[\s*(-?[\d./πe]+)\s*[,;]\s*(-?[\d./πe]+)\s*\]/gu, '∫_{$1}^{$2}').replace(/ολοκλ[ήη]ρωμα\s+(?:απ[όο])\s+(-?[\d./π]+)\s+(?:έως|εως|ως|μέχρι)\s+(-?[\d./π]+)\s+(?:(?:του|της)\s+)?(?=[^=;]*d\s*[uωty](?!\p{L}))/giu, '∫_{$1}^{$2} ').replace(/ολοκλήρωμα\s+(?:από|απο)\s+(-?[\d./π]+)\s+(?:έως|εως|ως|μέχρι)\s+(-?[\d./π]+)\s+(?:(?:του|της)\s+)?([^=;,]+?)\s*(?:d\s*x)?(?=\s*(?:$|[=;,.⇔]))/giu, '∫_{$1}^{$2} $3 dx').replace(/ολοκληρωμα\s+απο\s+(-?[\d./π]+)\s+(?:εως|ως)\s+(-?[\d./π]+)\s+(?:(?:του|της)\s+)?([^=;,]+?)\s*(?:d\s*x)?(?=\s*(?:$|[=;,.⇔]))/giu, '∫_{$1}^{$2} $3 dx')
  .replace(/(\[[^[\]]+\])\s*(?:από|απο)\s+(-?[\d./π]+)\s+(?:έως|εως|ως|μέχρι)\s+(-?[\d./π]+)/giu, '$1_{$2}^{$3}').replace(/\s*τ\.?\s?μ\.?(?=\s|$)/gu, '');
/** The numbers at the ends of the first integral. */
const ends = (s: string) => /^\s*-?\s*∫\s*_?\s*(\S+?)\s*\^\s*(\([^()]*\)|\{[^{}]*\}|\S)/.exec(s)?.slice(1).join().replace(/[{}()\s]/g, '') ?? s;
/** ∫ and [ ] with their values in their place. Null when one cannot be worked out. */
function summed(s: string): string | null {
  let ok = true;
  const out = s.replace(INTEGRAL, (_m, a: string, b: string | undefined, c: string | undefined, f0: string) => {
    const f = parse(f0), [p, q] = [end(a, undefined), end(b, c)], v = f && [...variablesIn(f)].every((z) => z === 'x') && Number.isFinite(p) && Number.isFinite(q) ? (p <= q ? areaOf(f, p, q) : -(areaOf(f, q, p) ?? NaN)) : null;
    if (v === null || Number.isNaN(v)) ok = false;
    return `(${v})`;
  }).replace(BRACKET, (_m, f0: string, a: string, b: string | undefined, c: string | undefined) => {
    const f = parse(f0), v = onlyX(f) ? at(f, { x: end(b, c) }) - at(f, { x: end(a, undefined) }) : NaN;
    if (!Number.isFinite(v)) ok = false;
    return `(${v})`;
  });
  return ok && !/[∫[\]]/.test(out) ? out : null;
}
function integrals({ q, b0, lines, fx, put }: Page): void {
  const q1 = wordy(q), asked = [...q1.matchAll(INTEGRAL)];
  let area: number | null = null;
  if (/εμβαδ|area/.test(b0) && (b0.match(/εμβαδ/g) ?? []).length < 2 && !/εφαπτομεν|(?<!\p{L})g\s*\(|ευθεια\s+y|και\s+(?:την\s+)?(?:ευθεια\s+)?y\s*=/u.test(b0)) {
    const y = fx ?? parse(/(?<!\p{L})y\s*=\s*([^,;=]+?)(?=\s*(?:,|;|\.|$|\s\p{L}{3,}))/u.exec(q)?.[1] ?? '?'), xs = [...q.matchAll(/(?<!\p{L})x\s*=\s*(-?[\d./]+|-?π(?:\/\d+)?)(?![\d\p{L}*^(/√])/gu)].map((m) => numberIn(m[1].replace(/\.$/, '')));
    if (onlyX(y) && xs.length === 2 && xs.every(Number.isFinite)) {
      const [a, b] = xs.sort((p, r) => p - r), n = 4000, h = (b - a) / n;
      let s = 0;
      for (let k = 0; k < n; k++) s += Math.abs(at(y, { x: a + (k + 0.5) * h })) * h;
      if (Number.isFinite(s)) area = s;
    }
  }
  const curves = /εμβαδ/.test(b0) && (b0.match(/εμβαδ/g) ?? []).length < 2 && !fx ? [...q.matchAll(/(?<!\p{L})y\s*=\s*([^,;=]+?)(?=\s*(?:,|;|\.|$|\s\p{L}{2,}))/gu)].map((m) => parse(m[1])) : [];
  if (curves.length === 2 && curves.every(onlyX) && !/(?<!\p{L})x\s*=|αξον|εφαπτομεν/u.test(b0)) {
    const [f, g] = curves as Node[], d = (x: number) => at(f, { x }) - at(g, { x }), W = attempt(() => whereOf([{ sides: [`(${/y\s*=\s*([^,;=]+?)(?=\s*(?:,|;|\.|$|\s\p{L}{2,}))/u.exec(q)![1]})`, `(${[...q.matchAll(/y\s*=\s*([^,;=]+?)(?=\s*(?:,|;|\.|$|\s\p{L}{2,}))/gu)][1][1]})`], rels: ['='] }], 'x')), xs = (W?.edges ?? []).filter((x) => W!.at(x)).sort((p, r) => p - r);
    if (xs.length >= 2 && xs.length < 5) { const n = 4000; let s = 0; for (let k = 1; k < xs.length; k++) { const h = (xs[k] - xs[k - 1]) / n; for (let j = 0; j < n; j++) s += Math.abs(d(xs[k - 1] + (j + 0.5) * h)) * h; } if (Number.isFinite(s)) area = s; }
  }
  if (!asked.length && area === null) return;
  const RULE: Say = ['Αυτή η τιμή δεν είναι του ολοκληρώματος. Είναι $\\int_α^β f(x)\\,dx=F(β)-F(α)$ με $F\'=f$: παραγωγίστε την F για να δείτε αν δίνει την f, και προσέξτε τα πρόσημα.', 'This is not the value of the integral. $\\int_a^b f(x)\\,dx=F(b)-F(a)$ with $F\'=f$: differentiate F to see if it gives f, and mind the signs.'];
  const AREA: Say = ['Το εμβαδόν είναι $\\int_α^β|f(x)|\\,dx$: όπου η f είναι αρνητική, το ολοκλήρωμα παίρνεται με μείον. Εδώ δεν βγαίνει αυτή η τιμή.', 'The area is $\\int_a^b|f(x)|\\,dx$: where f is negative the integral is taken with a minus. It does not give this value here.'];
  const I = asked.length === 1 && (q.match(/∫/g) ?? []).length < 2 && !/εμβαδ/.test(b0) ? numberIn(summed(asked[0][0]) ?? '?') : NaN;
  const F = lines.slice(1).map((l) => /(?<!\p{L})F\s*\(\s*x\s*\)\s*=\s*([^=,;⇔]+?)(?=\s*(?:$|,|;|\.|\s\p{L}{2,}))/u.exec(l.t)?.[1]).find(Boolean), Fn = F ? parse(F) : null;
  type Going = { v: number; say: Say };
  // The first line goes straight on from the integral of the exercise: «= ∫ x(ημx)' dx».
  let going = Number.isFinite(I) && /^\s*=/.test(lines.slice(1).find((l) => /∫|^\s*=/.test(l.t))?.t ?? '') ? { v: I, say: RULE } as Going : null as Going | null;
  for (const l of lines.slice(1)) {
    const t = wordy(l.t).replace(/([EΕ])\s*\(\s*[^()\d]{1,2}\s*\)/gu, '$1');
    const m = /αρχικη\p{L}*\s+(?:της|του)\s+([^=;]+?)\s+(?:ειναι\s+)?(?:η|το|την)\s+(?:F\s*\(\s*x\s*\)\s*=\s*)?([^=,;]+?)(?=\s*(?:$|,|;|\.$|\s(?:και|αρα|με|οποτε|γιατι|αφου)\s))/iu.exec(bare(t));
    if (m) { const [f, g] = [parse(m[1]), parse(m[2])]; if (onlyX(g) && f && [...variablesIn(f)].every((v) => v === 'x')) { const xs = SPREAD.filter((x) => Number.isFinite(at(f, { x })) && Number.isFinite(slope(g, x))); if (xs.length >= 4 && xs.filter((x) => !close(at(f, { x }), slope(g, x), 1e-3)).length > 0.75 * xs.length) put(l.i, ['Αυτή δεν είναι αρχική συνάρτηση: η παράγωγός της δεν δίνει τη συνάρτηση που ολοκληρώνετε.', 'This is not an antiderivative: its derivative does not give the function you integrate.']); } }
    let next = null as Going | null;
    for (const part of t.split(/⇔|;|\s(?:άρα|αρα|και|με|οπότε|οποτε)\s|,\s+/u)) {
      let s = part.trim().replace(/^(?:Άρα|άρα|αρα|Αρα|Επομένως|Οπότε|Έχουμε|Είναι|Τότε)\s*:?\s+/u, '').replace(/[.,;]$/, '');
      const said = /^(?:το\s+|the\s+)?(ολοκληρωμα|εμβαδον)\s+(?:ειναι|ισουται\s+με|βγαινει)\s*(?:ισο\s+με\s*)?(.+)$/u.exec(bare(s));
      if (said) s = `${/^ο/.test(said[1]) ? 'I' : 'E'} = ${said[2]}`;
      if (Fn) s = s.replace(/(?<!\p{L})F\s*\(\s*(-?[\d./π]+)\s*\)/gu, (z, c: string) => { const v = at(Fn, { x: numberIn(c) }); return Number.isFinite(v) ? `(${v})` : z; });
      const own = /^[EΕ]\s*=/u.test(s) && area !== null ? { v: area, say: AREA } : /^I\s*=/.test(s) && Number.isFinite(I) ? { v: I, say: RULE } : /^=/.test(s) ? going : null;
      if (!s.includes('=') || /[<>≈≠±]/.test(s)) continue;
      const sides = s.split('=').map((z) => z.trim()).slice(own ? 1 : 0).filter(Boolean).map((z) => summed(z)).map((z) => (z === null ? NaN : numberIn(z)));
      const known = sides.filter(Number.isFinite), by = /\d[.,]\d/.test(s) ? 0.012 : own?.v === area && own ? 1e-4 : 1e-6;
      // F(−1) = 1/2 − 2 − 1/3, for the F of a line above.
      const of = Fn ? /^\((-?[\d.e-]+)\)\s*=/.exec(s) : null;
      if (of && /^F\s*\(/.test(part.trim().replace(/^(?:με|και)\s+/u, '')) && known.length > 1 && known.some((v) => !close(v, Number(of[1]), by))) { put(l.i, ['Η τιμή της F δεν είναι αυτή: ελέγξτε τα πρόσημα στην αντικατάσταση.', 'This is not the value of F: check the signs when putting the number in.']); continue; }
      const is = own ?? (/^-?\s*∫/.test(s) && !Number.isFinite(sides[0]) && Number.isFinite(I) && ends(s) === ends(asked[0][0]) ? { v: I, say: RULE } : null) ?? (/^-?\s*[∫[]/.test(s) && Number.isFinite(sides[0]) ? { v: sides[0], say: RULE } : null);
      if (!is) continue;
      if (known.some((v) => !close(v, is.v, by))) put(l.i, is.say);
      next = is;
    }
    going = next ?? (/∫|^\s*=/.test(l.t) ? null : going);
  }
}

/* ---------- Division of polynomials ---------- */

function coefs(n: Node | null): number[] | null {
  if (!n || [...variablesIn(n)].some((v) => v !== 'x')) return null;
  const N = 6, xs = [0, 1, -1, 2, -2, 3, -3], c = gauss(xs.map((x) => [...Array.from({ length: N + 1 }, (_z, k) => x ** k), at(n, { x })]));
  if (!c || !c.every(Number.isFinite)) return null;
  const r = c.map((v) => (Math.abs(v - Math.round(v * 5040) / 5040) < 1e-7 ? Math.round(v * 5040) / 5040 : v));
  if (![1.5, -2.5, 4].every((x) => close(r.reduce((s, v, k) => s + v * x ** k, 0), at(n, { x }), 1e-6))) return null;
  while (r.length > 1 && r[r.length - 1] === 0) r.pop();
  return r;
}
const poly = (c: number[], x: number) => c.reduce((s, v, k) => s + v * x ** k, 0);
function division({ q, lines, put }: Page): void {
  const b = bare(q);
  // P(x) = δ(x)·π(x) + υ(x)
  const m = /(?:δια\s+(?:του\s+|το\s+)?|με\s+(?:το\s+)?|το\s+)([-+*^()\dx²³⁴\s]*x[-+*^()\dx²³⁴\s]*?)\s*,?\s*(?:δινει|αφηνει|εχει)\s+(?:ως\s+)?πηλικο\s+(?:το\s+)?([-+*^()\dx²³⁴\s]+?)\s*(?:και|,)\s*υπολοιπο\s+(?:το\s+)?([-+*^()\dx²³⁴\s]+?)(?=\s*[.,;]|\s*$|\s\p{L})/u.exec(b);
  if (m) {
    const [d, p, r] = m.slice(1).map((z) => coefs(parse(z)));
    if (d && p && r) {
      let on = false;
      for (const l of lines.slice(1)) {
        const s: string = l.t.trim().replace(/[.;]$/, ''), k: string | null = /^(?:.*\s)?[PΡp]\s*\(\s*x\s*\)\s*=\s*(.+)$/u.exec(s)?.[1] ?? (on && /^=/.test(s) ? s.slice(1) : null);
        on = k !== null;
        if (k) for (const z of splitEq(k)) { const n = parse(z); if (onlyX(n) && unlike(n, parse('0')!, SPREAD) && SPREAD.every((x) => !close(at(n, { x }), poly(d, x) * poly(p, x) + poly(r, x), 1e-6))) put(l.i, ['Η ταυτότητα της διαίρεσης είναι $P(x)=δ(x)\\,π(x)+υ(x)$: διαιρέτης επί **πηλίκο**, συν υπόλοιπο.', 'The identity of the division is $P(x)=d(x)\\,q(x)+r(x)$: divisor times **quotient**, plus remainder.']); }
      }
    }
    return;
  }
  if (!/πηλικο|horner/.test(b)) return;
  const two = /\(\s*([^():]*x[^():]*)\)\s*:\s*\(\s*([^():]*x[^():]*)\)/u.exec(q) ?? /(?:[PΡ]\s*\(\s*x\s*\)\s*=\s*|του\s+|της\s+)\(?([-+*^\dx²³⁴⁵\s]*x[-+*^\dx²³⁴⁵\s]*?)\)?\s*(?:με|διά|δια)\s+(?:το\s+|του\s+)?\(?([-+*^\dx²³⁴⁵\s]*x[-+*^\dx²³⁴⁵\s]*?)\)?(?=\s*[.,;]|\s*$|\s\p{L}{2,})/u.exec(q);
  const P = two ? coefs(parse(two[1])) : null, D = two ? coefs(parse(two[2])) : null;
  if (!P || !D || D.length < 2 || P.length < D.length) return;
  const rest = [...P], quo: number[] = [];
  for (let k = P.length - D.length; k >= 0; k--) { const c = rest[k + D.length - 1] / D[D.length - 1]; quo[k] = c; D.forEach((v, j) => { rest[k + j] -= c * v; }); }
  for (const l of lines.slice(1)) {
    const list = /συντελεστ/.test(l.b) ? /((?:-?\d+(?:\/\d+)?\s*[,;]\s*){2,}-?\d+(?:\/\d+)?)/.exec(l.t)?.[1].split(/[,;]/).map(numberIn) : undefined, down = [...P].reverse();
    if (list && P.includes(0) && !/πηλικ/.test(l.b) && list.join() === down.filter((v) => v !== 0).join()) put(l.i, ['Λείπει μια δύναμη του x: στο σχήμα Horner γράφουμε **0** για τον συντελεστή της.', 'A power of x is missing: in Horner’s scheme write **0** for its coefficient.']);
    const RULE: Say = ['Αυτό δεν είναι το αποτέλεσμα της διαίρεσης: επαληθεύστε με $P(x)=δ(x)\\,π(x)+υ(x)$.', 'This is not the result of the division: check it with $P(x)=d(x)\\,q(x)+r(x)$.'];
    const v = /πηλικο\s*(?:ειναι\s*)?(?:το\s+)?(?::|=)?\s*(?:π\s*\(\s*x\s*\)\s*=\s*)?([-+*^()\dx²³⁴/\s]*x[-+*^()\dx²³⁴/\s]*?)(?=\s*(?:[.,;]|$|\s\p{L}{2,}))/u.exec(l.b), n = v ? coefs(parse(v[1])) : null;
    if (n && !SPREAD.every((x) => close(poly(n, x), poly(quo, x), 1e-6))) put(l.i, RULE);
    const u = D.length === 2 ? /υπολοιπο\s*(?:ειναι\s*)?(?:το\s+)?(?::|=)?\s*(?:υ\s*=\s*)?(-?\d+(?:\/\d+)?)(?![\d\p{L}*^(/√])/u.exec(l.b) : null;
    if (u && !/μετα|συντελεστ/.test(l.b) && !close(numberIn(u[1]), rest[0], 1e-6)) put(l.i, RULE);
  }
}

/* ---------- What f does ---------- */

const EDGE = String.raw`(?:[-+]?\s*∞|[-+]?\s*(?:√\d+|\d+(?:[./]\d+)?|e|π)(?:\s*/\s*\d+)?)`, SPAN = String.raw`[[(]\s*(${EDGE})\s*[,;]\s*(${EDGE})\s*[\])]`;
const edge = (s: string) => (/∞/.test(s) ? (/-/.test(s) ? -30 : 30) : numberIn(s));
function shape({ q, b0, lines, fx, put }: Page): void {
  if (!fx) return;
  const asked = new RegExp(SPAN, 'u').exec(q);
  for (const l of lines.slice(1)) {
    const b = l.b;
    if (!/δεν\s|οχι\s|f\s*'+\s*(?:ειναι|γν)|(?<!\p{L})[ghF]\s*(?:\(|ειναι)/u.test(b)) for (const m of b.matchAll(new RegExp(String.raw`(αυξουσα|φθινουσα|κυρτη|κοιλη)\s+(?:στο|στα|in|on)\s+(?:διαστημα\p{L}*\s+)?((?:${SPAN}[\s,∪]*(?:και\s+(?:στο\s+)?)?)+)`, 'gu'))) {
      const how = m[1] === 'αυξουσα' || m[1] === 'φθινουσα' ? slope : bend, up = m[1] === 'αυξουσα' || m[1] === 'κυρτη' ? 1 : -1;
      for (const s of m[2].matchAll(new RegExp(SPAN, 'gu'))) {
        const [a, z] = [edge(s[1]), edge(s[2])];
        let bad = 0;
        for (let k = 2; k < 199; k++) { const v = how(fx, a + (z - a) * k / 200); if (Number.isFinite(v) && v * up < -1e-2) bad++; }
        if (bad > 4) put(l.i, how === slope ? ['Σε αυτό το διάστημα η f δεν έχει αυτή τη μονοτονία: όπου $f\'(x)>0$ είναι γνησίως αύξουσα, όπου $f\'(x)<0$ γνησίως φθίνουσα.', 'On this interval f does not go this way: where $f\'(x)>0$ it is increasing, where $f\'(x)<0$ decreasing.'] : ['Σε αυτό το διάστημα η f δεν έχει αυτή την κυρτότητα: όπου $f\'\'(x)>0$ είναι κυρτή, όπου $f\'\'(x)<0$ κοίλη.', 'On this interval f does not bend this way: where $f\'\'(x)>0$ it is convex, where $f\'\'(x)<0$ concave.']);
      }
    }
    // f″(x) < 0, «άρα κυρτή».
    const signs = [...b.matchAll(/f\s*('{1,2})\s*\(\s*x\s*\)\s*(?:=[^<>]*)?([<>])=?\s*0/gu)];
    if (signs.length === 1 && !/δεν\s|οχι\s/.test(b)) {
      const [one, two] = signs[0][1].length === 1 ? [/αυξουσα/, /φθινουσα/] : [/κυρτη/, /κοιλη/], plus = signs[0][2] === '>';
      if (one.test(b) !== two.test(b) && one.test(b) !== plus) put(l.i, signs[0][1].length === 1 ? ['Το πρόσημο της παραγώγου λέει το αντίθετο: $f\'>0$ δίνει γνησίως αύξουσα, $f\'<0$ γνησίως φθίνουσα.', 'The sign of the derivative says the opposite: $f\'>0$ gives increasing, $f\'<0$ decreasing.'] : ['Το πρόσημο της δεύτερης παραγώγου λέει το αντίθετο: $f\'\'>0$ δίνει κυρτή, $f\'\'<0$ κοίλη.', 'The sign of the second derivative says the opposite: $f\'\'>0$ gives convex, $f\'\'<0$ concave.']);
    }
    const of = /ριζες?\s+(?:της|του)\s+f\s*('*)\s*(?:\(\s*x\s*\))?\s*(?:ειναι|:)\s*(.+)$/u.exec(b), ds = b.includes("f'") ? /(?<!\p{L})f\s*('{1,2})\s*(?:\(\s*x\s*\))?\s*=\s*0\s*(?:⇔|για|στα|=>)\s*(x\s*=.+)$/u.exec(b) : null, r = of ?? ds;
    if (r && !/(?<!\p{L})(?:αλλα|απορρ|δεν|κ)(?!\p{L})/u.test(b)) {
      const g = r[1].length === 0 ? (x: number) => at(fx, { x }) : r[1].length === 1 ? (x: number) => slope(fx, x) : (x: number) => bend(fx, x), xs = [...r[2].split('⇔').pop()!.matchAll(/(?<!\p{L})x(?:_?\d)?\s*=\s*(-?[\d./√]+)(?![\d\p{L}*^(/√])/gu)].map((m) => numberIn(m[1].replace(/[./]$/, ''))).filter(Number.isFinite);
      if (xs.some((x) => Number.isFinite(g(x)) && Math.abs(g(x)) > 1e-2 * Math.max(1, Math.abs(g(x + 1))))) put(l.i, r[1].length ? ['Αυτές δεν είναι οι ρίζες της παραγώγου: αντικαταστήστε τις για να το δείτε.', 'These are not the roots of the derivative: put them in to see it.'] : ['Αυτές δεν είναι οι ρίζες της f: αντικαταστήστε τις για να το δείτε.', 'These are not the roots of f: put them in to see it.']);
    }
    // f(2) = 3 and lim f = 4.
    const own = /(?<!\p{L})f\s*\(\s*(-?[\d./]+)\s*\)\s*=\s*(-?[\d./]+)(?![\d\p{L}*^(/√])/u.exec(q.replace(/[.;]\s*$/, '')), c = own ? [numberIn(own[1]), numberIn(own[2].replace(/\.$/, ''))] : [];
    if (own && /(?:αρα|οποτε|επομενως|συνεπως).*f\s+ειναι\s+συνεχης\s+(?:στο|και\s+στο)\s+(?:x_?0?\s*=?\s*)?/u.test(b) && !/(?:δεν|οχι)\s/.test(b)) {
      const v = [1e-5, -1e-5].map((h) => at(fx, { x: c[0] + h }));
      if (v.every(Number.isFinite) && v.some((z) => Math.abs(z - c[1]) > 1e-2)) put(l.i, ['Δεν είναι συνεχής εκεί: δεν αρκεί να υπάρχει το όριο, πρέπει $\\lim_{x\\to x_0}f(x)=f(x_0)$.', 'It is not continuous there: it is not enough that the limit exists, $\\lim_{x\\to x_0}f(x)=f(x_0)$ must hold.']);
    }
    if (asked && /ριζα/.test(b0) && /δεν\s+(?:εχει|υπαρχει)\s+(?:καμια\s+)?ριζα|καμια\s+ριζα/.test(b) && !new RegExp(SPAN, 'gu').test(l.t.replace(asked[0], ' ').replace(new RegExp(String.raw`[[(]\s*${asked[1].trim()}\s*[,;]\s*${asked[2].trim()}\s*[\])]`.replace(/[+]/g, '\\+'), 'gu'), ' '))) {
      const [a, z] = [edge(asked[1]), edge(asked[2])], vs = Array.from({ length: 399 }, (_x, k) => at(fx, { x: a + (z - a) * (k + 1) / 400 })).filter(Number.isFinite);
      const big = vs.filter((v) => v !== 0);
      if (big.some((v, k) => k > 0 && v * big[k - 1] < 0 && Math.abs(v - big[k - 1]) < (Math.max(...vs) - Math.min(...vs)) / 4)) put(l.i, ['Η f έχει ρίζα σε αυτό το διάστημα. Το θεώρημα Bolzano δεν λέει τίποτα όταν $f(α)f(β)>0$: τότε μπορεί να υπάρχουν ρίζες, μπορεί και όχι.', 'f does have a root in this interval. Bolzano’s theorem says nothing when $f(a)f(b)>0$: there may be roots or not.']);
    }
    if (/κατακορυφ\p{L}*\s+ασυμπτωτ/u.test(b) && !/δεν\s|πιθαν|υποψηφ|ελεγχ|αναζητ|οχι/.test(b)) for (const m of l.t.matchAll(/(?<!\p{L})x\s*=\s*(-?\d+(?:[./]\d+)?)(?![\d\p{L}*^(/√])/gu)) {
      const a = numberIn(m[1]), far = [1, -1].some((k) => { const [u, v] = [1e-3, 1e-6].map((h) => Math.abs(at(fx, { x: a + k * h }))); return !Number.isFinite(v) && Number.isFinite(u) || v > 1.5 * u && v > 5; });
      if (Number.isFinite(a) && !far) put(l.i, ['Εδώ δεν υπάρχει κατακόρυφη ασύμπτωτη: δεν αρκεί να μηδενίζεται ο παρονομαστής, πρέπει ένα πλευρικό όριο να είναι $\\pm\\infty$.', 'There is no vertical asymptote here: a zero of the denominator is not enough, a one-sided limit must be $\\pm\\infty$.']);
    }
  }
}

/* ---------- Formulas ---------- */

function formulas({ q, b0, all, lines, put }: Page): void {
  // «Από την ιδιότητα …, (lnx)² = 2lnx»: said to hold for every x.
  for (const l of lines.slice(1)) if (/ιδιοτητ|(?<!\p{L})τυπο(?:ς|υς|υ)?(?!\p{L})|ταυτοτητ|identity|formula/u.test(l.b)) for (const c of l.c) if (c.length === 1 && !/[<>≈≠±]|LIM/.test(c[0])) {
    const ns = splitEq(c[0]);
    for (let k = 1; k < ns.length; k++) {
      const [p, r] = [parse(ns[k - 1]), parse(ns[k])];
      if (!p || !r || !(FN.test(ns[k - 1]) && FN.test(ns[k]) || /ταυτοτητ/.test(l.b) && /απλοποι|παραγοντοπ|αναπτυ|παραστασ/.test(b0))) continue;
      const v = [...variablesIn(r, variablesIn(p))];
      // «Από τον τύπο … έχουμε 2ημx·συνx = √3·συνx»: the equation, rewritten with the formula, and not the formula itself.
      if (v.length === 1 && lines.slice(0, l.i).some((z) => (z.i ? z.c.flat() : clauses(z.t).flat()).some((y) => {
        const [g, h, more] = splitEq(y.replace(/^.*(?<!\p{L})(?:εξισωση|εξίσωση|να λυθεί η|λύσετε την?)\s*:?\s*/u, '')).map((w) => parse(w));
        if (!g || !h || more !== undefined) return false;
        const both = SPREAD.map((x) => [at(g, { [v[0]]: x }) - at(h, { [v[0]]: x }), at(p, { [v[0]]: x }) - at(r, { [v[0]]: x })]).filter((w) => w.every(Number.isFinite));
        return both.length > 3 && both.every(([w, u]) => close(w, u, 1e-6) || close(w, -u, 1e-6));
      }))) continue;
      if (v.length === 1 && variablesIn(p).size && variablesIn(r).size && unlike(p, r, SPREAD, v[0])) put(l.i, ['Αυτός ο τύπος δεν ισχύει: δοκιμάστε τον με έναν αριθμό στη θέση της μεταβλητής.', 'This formula does not hold: try it with a number in place of the letter.']);
    }
  }
  // √((x − 3)²) = x − 3, where the exercise says x < 3.
  const side = /(?<!\p{L})(?:αν|για|οταν|με|if|for)\s+x\s*([<>])\s*(-?\d+(?:[./]\d+)?)(?![\d\p{L}*^(/√])/u.exec(b0), xs = side ? [0.7, 1.9, 4.3].map((h) => numberIn(side[2]) + (side[1] === '<' ? -h : h)) : [];
  if (xs.length) for (const l of lines.slice(1)) if (!/(?<!\p{L})αν(?!\p{L})/u.test(l.b)) for (const c of l.c) if (c.length === 1 && /√|sqrt/.test(c[0]) && !/[<>≈≠±]|LIM/.test(c[0])) {
    const ns = splitEq(c[0]).map((z) => parse(z.replace(/^(?:αρα|οποτε|ειναι)\s+/u, '')));
    if (ns.length > 1 && ns.every(onlyX) && ns.slice(1).some((n, k) => xs.every((x) => { const [u, v] = [at(ns[k]!, { x }), at(n!, { x })]; return Number.isFinite(u) && Number.isFinite(v) && !close(u, v, 1e-6) && close(Math.abs(u), Math.abs(v), 1e-6); }))) put(l.i, ['Είναι $\\sqrt{α^2}=|α|$, όχι α. Με τη συνθήκη που δίνει η άσκηση η παράσταση μέσα στην απόλυτη τιμή είναι αρνητική, άρα αλλάζει πρόσημο.', '$\\sqrt{a^2}=|a|$, not a. Under the condition of the exercise the expression inside is negative, so its sign changes.']);
  }
  // √(4x² + 1) = x√(4 + 1/x²) for x < 0, on the way to a limit.
  const lim = LIMIT.exec(clauses(q).flat().find((s) => s.includes('LIM')) ?? ''), to = lim ? goes(lim[1].replace(/Ω/g, 'x')) ?? goes(/LIM«([^»]*)»/.exec(q)?.[1] ?? '') : null;
  if (to && (q.match(/LIM/g) ?? []).length === 1) {
    const near = Number.isFinite(to.to) ? [0.05, 0.11, 0.17, 0.23, 0.31].flatMap((h) => (to.side ? [to.to + to.side * h] : [to.to + h, to.to - h])) : [7, 11, 17, 23, 31, 47].map((x) => Math.sign(to.to) * x);
    for (const l of lines.slice(1)) {
      if (/(?<!\p{L})(?:θετω|εστω|αν)(?!\p{L})/u.test(l.b)) continue;
      for (const c of l.c) if (c.length === 1 && !/[<>≈≠±]|LIM|→/.test(c[0])) {
        const ns = splitEq(c[0]);
        for (let k = 1; k < ns.length; k++) { const [p, r] = [parse(ns[k - 1]), parse(ns[k])]; if (onlyX(p) && onlyX(r) && /[/√]|sqrt|frac/.test(ns[k - 1] + ns[k]) && unlike(p, r, near)) put(l.i, ['Εδώ οι δύο παραστάσεις δεν είναι ίσες κοντά εκεί που τείνει το x. Αν βγάζετε το x από ρίζα, είναι $\\sqrt{x^2}=|x|$, δηλαδή $-x$ για $x<0$.', 'The two expressions are not equal near the point x tends to. When taking x out of a root, $\\sqrt{x^2}=|x|$, which is $-x$ for $x<0$.']); }
      }
      // x → 3⁻ and «x − 3 > 0».
      if (to.side && !new RegExp(to.side > 0 ? '[⁻-]\\s*(?:$|[,:)}»\\s])' : '[⁺+]\\s*(?:$|[,:)}»\\s])', 'u').test(/x\s*(?:→|⇔|->)\s*\S+/u.exec(l.t)?.[0] ?? '')) for (const c of l.c) {
        const m = c.length === 1 ? /^([^<>=]+)([<>])\s*0$/.exec(c[0]) : null, n = m ? parse(m[1]) : null;
        if (m && onlyX(n)) { const v = at(n, { x: to.to + to.side * 1e-4 }); if (Number.isFinite(v) && (m[2] === '>' ? v < 0 : v > 0) && Math.abs(at(n, { x: to.to })) < 1e-9) put(l.i, ['Κοντά σε αυτό το σημείο, από την πλευρά που ζητείται, το πρόσημο είναι το αντίθετο.', 'Near this point, on the side that is asked, the sign is the opposite.']); }
      }
    }
  }
  for (const l of lines.slice(1)) if (/\(?\s*\+?\s*∞\s*\)?\s*-\s*\(?\s*\+?\s*∞\s*\)?\s*=\s*0|∞\s*\)?\s*\/\s*\(?\s*[-+]?\s*∞\s*\)?\s*=\s*[01]|(?<![\d.,])0\s*\)?\s*\*\s*\(?\s*[-+]?\s*∞\s*\)?\s*=\s*0|(?<![\d.,])0\s*\/\s*0\s*=\s*-?\d/u.test(l.t)) put(l.i, ['Αυτή είναι **απροσδιόριστη μορφή**: δεν έχει τιμή από μόνη της. Μετασχηματίστε πρώτα την παράσταση.', 'This is an **indeterminate form**: it has no value of its own. Rewrite the expression first.']);

  // «Αν ημα = 3/5 και π/2 < α < π, να βρεθεί το συν2α»: the angles are known.
  if (/ημ|συν|εφ|σφ|sin|cos|tan/.test(q) && /υπολογι|βρει|βρεθ|τιμη|find/.test(b0) && !/εξισωση|λυθ|λυσ|ανισωση|ταυτοτητα|αποδειξ/.test(b0)) {
    const known = new Map<string, number[]>();
    for (const c of clauses(q)) for (const s of c) {
      const [p, r, more] = splitEq(s), n = parse(p ?? ''), v = numberIn(r ?? '');
      if (!n || more !== undefined || n.k !== 'fn' || !/^(?:sin|cos|tan|cot)$/.test(n.name) || n.a.k !== 'var' || !Number.isFinite(v)) continue;
      const x = n.a.name, a = n.name === 'sin' ? [Math.asin(v), Math.PI - Math.asin(v)] : n.name === 'cos' ? [Math.acos(v), -Math.acos(v)] : [n.name === 'tan' ? Math.atan(v) : Math.atan(1 / v)].flatMap((z) => [z, z + Math.PI]);
      const e = String.raw`([-\dπ/*.()\s]+?)`, w = new RegExp(String.raw`${e}\s*<=?\s*${x}\s*<=?\s*${e}(?=\s*(?:$|[,;.]|\p{L}{2,}))`, 'u').exec(q.replace(/^.*?(?=[-\dπ/*.()\s]+<)/u, '')), i = new RegExp(String.raw`${x}\s*∈\s*\(\s*([^,;]+)[,;]\s*([^)]+)\)`, 'u').exec(q);
      const [lo, hi] = w ? [numberIn(w[1]), numberIn(w[2])] : i ? [numberIn(i[1]), numberIn(i[2])] : [0, 2 * Math.PI];
      if (!Number.isFinite(lo) || !Number.isFinite(hi) || known.has(x)) return;
      const full = a.flatMap((z) => [-2, -1, 0, 1, 2].map((k) => z + 2 * k * Math.PI)).filter((z) => z >= lo - 1e-9 && z <= hi + 1e-9);
      // «οξεία», «αμβλεία», «του 2ου τεταρτημορίου»: read as neither.
      if (!w && !i && /οξει|αμβλει|τεταρτημ|γωνιε?ς?\s+τριγων/.test(b0) || !full.length) return;
      known.set(x, full);
    }
    if (known.size) {
      let worlds: Array<Record<string, number>> = [{}];
      for (const [x, vs] of known) worlds = worlds.flatMap((w) => vs.map((v) => ({ ...w, [x]: v })));
      if (worlds.length <= 16) for (const l of lines.slice(1)) for (const c of l.c) {
        const holds = (w: Record<string, number>, s: string): boolean | null => {
          if (/[<>≠]|LIM/.test(s) || !/[=≈]/.test(s)) return null;
          const by = /\d[.,]\d|≈/.test(s) ? 0.012 : 1e-6;
          const vs = s.split(/=|≈/).map((z) => { const ns = (z.includes('±') ? ['+', '-'].map((g) => z.replace(/±/g, g)) : [z]).map((y) => parse(y)); return ns.every((n) => n && [...variablesIn(n)].every((v) => v in w)) ? { v: ns.map((n) => at(n!, w)), has: ns.some((n) => variablesIn(n!).size > 0) } : null; });
          if (vs.some((v) => !v) || !vs.some((v) => v!.has) || vs.some((v) => !v!.v.every(Number.isFinite))) return null;
          return vs[0]!.v.some((p) => vs.every((v) => v!.v.some((r) => close(p, r, by))));
        };
        const got = worlds.map((w) => c.map((s) => holds(w, s)));
        if (got.every((g) => g.length && g.every((z) => z === false))) put(l.i, ['Για τη γωνία της άσκησης αυτό δεν ισχύει. Δείτε ξανά τον τύπο ($\\sin2α=2\\sin α\\cos α$, $\\cos2α=2\\cos^2α-1=1-2\\sin^2α$, $\\sin^2α+\\cos^2α=1$) και το πρόσημο στο τεταρτημόριο.', 'This does not hold for the angle of the exercise. Look again at the formula ($\\sin2α=2\\sin α\\cos α$, $\\cos2α=2\\cos^2α-1=1-2\\sin^2α$, $\\sin^2α+\\cos^2α=1$) and at the sign in the quadrant.']);
      }
    }
  }

  // Divided by a negative number, or (1/2)^x: the inequality turns round.
  let last: { s: string; v: string } | null = null;
  const about = (s: string): string | null => { const m = /^([^<>=]+)[<>]=?([^<>=]+)$/.exec(s), [p, r] = m ? [parse(m[1]), parse(m[2])] : [null, null], vs = p && r ? [...variablesIn(r, variablesIn(p))] : []; return vs.length === 1 ? vs[0] : null; };
  const set = (s: string, v: string) => { const m = /^([^<>=]+)([<>]=?)([^<>=]+)$/.exec(s)!, by = new RegExp(`(?<!\\p{L})${v}(?!\\p{L})|(?<=ημ|συν|εφ|σφ|ln|log|\\d)${v}(?!\\p{L})`, 'gu'), to = (z: string) => (v === 'x' ? z : z.replace(by, 'x')); return whereOf([{ sides: [to(m[1]), to(m[3])], rels: [m[2] as '<'] }], 'x'); };
  for (const l of lines) for (const c of l.i ? l.c : clauses(l.t)) {
    const s = c.length === 1 ? c[0] : '', v = s ? about(s) : null;
    if (!v) { if (c.length > 1 || /=/.test(s) && !/[<>]/.test(s)) last = null; continue; }
    if (last && last.v === v && l.i && !new RegExp(`^${v}\\s*[<>]=?[^<>]*$`, 'u').test(last.s) && !/(?<!\p{L})(?:και|ή|αν|για|πρεπει|περιορισμ|αλλα|ομως|οταν|συναληθ|στο)(?!\p{L})/u.test(l.b) && new RegExp(`^${v}\\s*[<>]|[<>]=?\\s*${v}$`, 'u').test(s)) {
      const back = s.replace(/[<>]/, (z) => (z === '<' ? '>' : '<')), [A, B, C] = [set(last.s, v), set(s, v), set(back, v)], D = A && B ? differ(A, B) : null, E = A && C ? differ(A, C) : null;
      if (D && E && D.lost !== null && D.extra !== null && E.lost === null && E.extra === null) put(l.i, ['Η φορά της ανίσωσης αλλάζει εδώ: όταν διαιρούμε με **αρνητικό** αριθμό, και όταν η βάση της δύναμης ή του λογαρίθμου είναι μικρότερη από 1.', 'The inequality turns round here: when dividing by a **negative** number, and when the base of the power or logarithm is less than 1.']);
    }
    last = { s, v };
  }

  /** «Διαιρώ με x» in words alone: the mistake is in the relation under it. */
  const shown = (i: number) => (!/[=<>]/.test(lines[i].t) && lines[i + 1] && /[=<>]/.test(lines[i + 1].t) ? i + 1 : i);
  // 3/(x − 1) > 1, «πολλαπλασιάζω με x − 1».
  for (const l of lines.slice(1)) {
    const m = /πολλαπλασιαζ\p{L}*\s+(?:και\s+)?(?:(?:τα|κατα)\s+(?:δυο\s+)?μελη\s+)?(?:με|επι)\s+(?:το\s+|τον\s+)?([^,;:=<>⇔]+?)(?=\s*(?:$|[,;:⇔.]|\(\p{L}{3,}|\s(?:και|αρα|οποτε|:)\s))/u.exec(l.b), d = m ? parse(m[1]) : null;
    if (!onlyX(d) || !clauses(q).some((c) => c.some((s) => /[<>]/.test(s) && /x/.test(s) && /\/|frac/.test(s))) || /θετικ|προσημο|περιπτ|διακριν|>\s*0|αν\s+x/.test(lines.slice(1, l.i + 1).map((z) => z.b).join(' '))) continue;
    const v = SPREAD.map((x) => at(d, { x })).filter(Number.isFinite);
    if (v.some((z) => z > 1e-6) && v.some((z) => z < -1e-6)) put(shown(l.i), ['Δεν πολλαπλασιάζουμε ανίσωση με παράσταση που δεν ξέρουμε το πρόσημό της. Φέρτε τα όλα στο ένα μέλος και κάντε πίνακα προσήμων, ή πολλαπλασιάστε με το **τετράγωνό** της.', 'Do not multiply an inequality by an expression whose sign is unknown. Bring everything to one side and make a sign table, or multiply by its **square**.']);
  }

  // x³ = 4x, «διαιρώ με x».
  for (const l of lines.slice(1)) {
    const m = /(?:διαιρ|απλοποι)\p{L}*\s+(?:κατα\s+μελη\s+)?(?:(?:και\s+)?τα\s+(?:δυο\s+)?μελη\s+|(?:ολους\s+)?τους\s+ορους\s+|ολα\s+)?(?:με|δια)\s+(?:το\s+|του\s+)?([^,;:=⇔]+?)(?=\s*(?:$|[,;:⇔.]|\s(?:και|αρα|οποτε|:)\s))/u.exec(l.b), d = m ? parse(m[1]) : null;
    if (!onlyX(d) || /x\s*(?:≠|!=)|≠\s*0|διαφορ|x\s*=\s*0/u.test(all.replace(q, '')) || /x\s*[>≠]|≠\s*0/.test(q)) continue;
    const from = [...lines.slice(0, l.i)].reverse().flatMap((z) => (z.i ? z.c : clauses(z.t))).find((c) => c.length === 1 && splitEq(c[0]).length === 2 && !/[<>]/.test(c[0]) && splitEq(c[0]).some((z) => onlyX(parse(z))))?.[0];
    const [p, r] = from ? splitEq(from).map((z) => parse(z)) : [null, null];
    if (!p || !r || [...variablesIn(r, variablesIn(p))].join() !== 'x') continue;
    const W = whereOf([{ sides: splitEq(from!), rels: ['='] }], 'x'), z = W?.edges.find((x) => W.at(x) && Math.abs(at(d, { x })) < 1e-7);
    if (z !== undefined) put(shown(l.i), ['Εδώ χάνεται λύση: δεν διαιρούμε με παράσταση που μπορεί να είναι 0. Φέρτε όλους τους όρους στο ένα μέλος και βγάλτε κοινό παράγοντα.', 'A solution is lost here: do not divide by an expression that can be 0. Bring everything to one side and take out the common factor.']);
  }
}

/** συν(−π/3) = −1/2, log₉27 = 27/9; the period of 2ημ3x; S_ν = 2ν² − ν; numbers put between two others. */
function values({ q, b0, lines, fx, put, topic }: Page): void {
  for (const l of lines.slice(1)) if (!/(?<!\p{L})(?:ατοπο|αδυνατ\p{L}*|αν|δεν|εστω|εως|ψευδ\p{L}*)(?!\p{L})|\d,\s?\d/u.test(l.b + (lines[l.i + 1]?.b.slice(0, 40) ?? ''))) for (const c of l.c) if (c.length === 1 && !/[<>≠±≈∈'[\]]|LIM|∫|\d[.,]\d/.test(c[0]) && FN.test(c[0])) {
    // υεν2/υεν1 is a ratio of two quantities, whatever its letters spell.
    if (/(\p{L}+)_?\d\s*\/\s*\1_?\d/u.test(l.t)) continue;
    const vs = splitEq(c[0].replace(/log_\s*(\d+)\s*(\d+(?:\/\d+)?|\([^()]*\))/g, '(ln($2)/ln($1))')).map(numberIn);
    // συν150 = −συν30, with the angles in degrees.
    const deg = splitEq(c[0].replace(/(ημ|συν|εφ|σφ|sin|cos|tan)(\s*\^?\s*\{?[2²]\}?(?=\s*\())?\s*\(?\s*(\d{2,3})\s*\)?(?![\d.π/])/gu, '$1$2($3*π/180)')).map(numberIn);
    if (deg.length > 1 && deg.every((v) => close(v, deg[0], 2e-3))) continue;
    if (vs.length > 1 && vs.every(Number.isFinite) && splitEq(c[0]).every((z) => !/^[-+*/]/.test(z) || /^-/.test(z)) && vs.some((v) => !close(v, vs[0], 2e-3))) put(l.i, ['Αυτοί οι αριθμοί δεν είναι ίσοι. Δείτε ξανά τον τύπο που χρησιμοποιήσατε: $\\cos(-θ)=\\cos θ$, $\\sin(-θ)=-\\sin θ$, $\\log_α θ=\\frac{\\log θ}{\\log α}$.', 'These numbers are not equal. Look again at the formula you used: $\\cos(-θ)=\\cos θ$, $\\sin(-θ)=-\\sin θ$, $\\log_a θ=\\frac{\\log θ}{\\log a}$.']);
  }
  const wave = /περιοδο/.test(b0) ? /^[^=]*=\s*[-+\d.,/\s*]*(ημ|συν|εφ|σφ)\s*(?:²|\^2)?\s*(?:\(\s*)?(\d+(?:[.,/]\d+)?|π)?\s*\*?\s*x(?:\s*\/\s*(\d+))?/u.exec(/f\s*\(\s*x\s*\)\s*=.*/u.exec(q)?.[0] ?? '') : null;
  if (wave && (b0.match(/ημ|συν(?!\p{L})|εφ|σφ/gu) ?? []).length >= 1 && !/²|\^/.test(wave[0]) && (/f\s*\(\s*x\s*\)\s*=.*/u.exec(q)![0].match(/ημ|συν(?!α|η)|εφ|σφ/g) ?? []).length === 1) {
    const w = (wave[2] ? numberIn(wave[2]) : 1) / (wave[3] ? Number(wave[3]) : 1), T = (/εφ|σφ/.test(wave[1]) ? 1 : 2) * Math.PI / w;
    for (const l of lines.slice(1)) {
      const m = /(?:περιοδο\p{L}*\s*(?:ειναι\s*|εχει\s*)?(?:την\s*)?(?:[tτ]\s*=)?|(?<!\p{L})[tτ]\s*=)\s*([^;:,⇔]*?)(?=\s*(?:$|[;:,⇔]|\.$|\s(?:και|με|αρα|οπου|γιατι|αφου)\s))/u.exec(l.b);
      const vs = m ? m[1].split('=').map((z) => numberIn(z.replace(/(?<!\p{L})ω(?!\p{L})/gu, `(${w})`))).filter(Number.isFinite) : [];
      if (vs.some((v) => v > 0 && !close(v, T, 1e-6)) && /π/.test(m![1])) put(l.i, ['Η περίοδος της $ημ(ωx)$ και της $συν(ωx)$ είναι $T=\\frac{2π}{ω}$, της $εφ(ωx)$ είναι $\\frac{π}{ω}$.', 'The period of $\\sin(ωx)$ and $\\cos(ωx)$ is $T=\\frac{2π}{ω}$, of $\\tan(ωx)$ it is $\\frac{π}{ω}$.']);
    }
  }
  const all = lines.map((l) => l.t).join('\n'), sum = /(?<!\p{L})[SΣ]_?([νn])\s*=\s*([-+*^()\dνn²³/\s]+?)(?=\s*(?:[.,;]|$|\s\p{L}))/u.exec(q), S = sum ? parse(sum[2]) : null;
  if (sum && S && [...variablesIn(S)].join() === sum[1]) {
    const to = (n: number) => (n < 1 ? 0 : at(S, { [sum[1]]: n })), w: World = new Map();
    for (const n of new Set([...all.matchAll(/(?<!\p{L})[αaSΣ]_?(\d{1,3})(?!\d)/gu)].map((m) => Number(m[1])))) if (n > 0) for (const z of ['', '_']) { for (const a of ['α', 'a']) w.set(`${a}${z}${n}`, to(n) - to(n - 1)); for (const a of ['S', 'Σ']) w.set(`${a}${z}${n}`, to(n)); }
    topic({ worlds: [w], why: (ns) => (/^[SΣ]/.test(ns[0] ?? '') && ns.length === 1 ? ['Αυτή δεν είναι η τιμή του αθροίσματος από τον τύπο της άσκησης.', 'This is not the value of the sum from the formula of the exercise.'] : ['Ο ν-οστός όρος βγαίνει από $α_ν=S_ν-S_{ν-1}$ (και $α_1=S_1$).', 'The n-th term comes from $a_n=S_n-S_{n-1}$ (and $a_1=S_1$).']) });
  }
  const put_ = /(?:μεταξυ|αναμεσα)\s+(?:των\s+|στους\s+|τους\s+)?(?:αριθμ\p{L}*\s+)?(-?\d+(?:\/\d+)?)\s+και\s+(?:του\s+|στον\s+)?(-?\d+(?:\/\d+)?)\s.*?παρεμβ\p{L}*\s+(?:αλλους\s+)?(\d+|εναν|δυο|τρεις|τεσσερις|πεντε|εξι)\s/u.exec(b0);
  if (put_ && /αριθμητικ/.test(b0) !== /γεωμετρικ/.test(b0)) {
    const [a, b] = [numberIn(put_[1]), numberIn(put_[2])], n = Number(put_[3]) || ['εναν', 'δυο', 'τρεις', 'τεσσερις', 'πεντε', 'εξι'].indexOf(put_[3]) + 1, how = /αριθμητικ/.test(b0);
    const r = how ? (b - a) / (n + 1) : Math.abs(b / a) ** (1 / (n + 1)) * Math.sign(b / a), steps = how || n % 2 === 0 ? [r] : [r, -r];
    if (n > 0 && a && Number.isFinite(r) && (how || b / a > 0 || n % 2 === 0)) topic({ worlds: steps.map((z): World => new Map([[how ? 'ω' : 'λ', z]])), why: () => (how ? ['Με ν αριθμούς ανάμεσα στους α και β υπάρχουν ν + 1 βήματα: $ω=\\frac{β-α}{ν+1}$.', 'With n numbers between a and b there are n + 1 steps: $d=\\frac{b-a}{n+1}$.'] : ['Με ν αριθμούς ανάμεσα στους α και β υπάρχουν ν + 1 βήματα: $λ^{ν+1}=\\frac{β}{α}$.', 'With n numbers between a and b there are n + 1 steps: $r^{n+1}=\\frac{b}{a}$.']) });
  }
}

/** λ² = 9, «άρα λ = 3, μοναδική τιμή». */
function lost({ b0, all, lines, put }: Page): void {
  const free = /ολες|ολους|ολα\s|δυνατες|πλην|στο\s+(?:ℝ|r)(?!\p{L})/u.test(b0) && !/θετικ|>\s*0|αυξουσα|φθινουσα|εναλλ/.test(bare(all)), limited = /απορρ|δεκτ|(?<!\p{L})(?:αν|για)\s+[\p{L}]\s*(?:[<>≥≤]|∈)/u.test(bare(all));
  let from = null as { s: string; v: string } | null;
  for (const l of lines.slice(1)) for (const c of l.c) {
    const m = c.length === 1 ? /^([^<>=≠±]+)=([^<>=≠±]+)$/.exec(c[0]) : null, [p, r] = m ? [parse(m[1]), parse(m[2])] : [null, null], vs = p && r ? [...variablesIn(r, variablesIn(p))] : [];
    if (!m || !p || !r || vs.length !== 1) { if (c.length > 1 || /±/.test(c[0] ?? '')) from = null; continue; }
    const v = vs[0], single = m[1].trim() === v && Number.isFinite(numberIn(m[2]));
    if (single && from?.v === v && (free || /μοναδικ|μονη\s|ακριβως/.test(l.b)) && !limited && !/(?:και|ή)\s/u.test(l.b)) {
      const n = numberIn(m[2]), [a, b] = from.s.split('=').map((z) => parse(z)!), zero = (x: number) => Math.abs(at(a, { [v]: x }) - at(b, { [v]: x })) < 1e-9;
      if (n && zero(n) && zero(-n) && !lines.slice(l.i).some((z) => z.c.some((d) => d.some((s) => new RegExp(`^${v}\\s*=`, 'u').test(s) && close(numberIn(s.split('=')[1]), -n, 1e-9))))) put(l.i, ['Χάθηκε μια λύση: από $x^2=α$ με $α>0$ βγαίνουν **δύο** τιμές, $x=\\pm\\sqrt{α}$.', 'A solution was lost: $x^2=a$ with $a>0$ gives **two** values, $x=\\pm\\sqrt{a}$.']);
    }
    from = single ? null : { s: c[0], v };
  }
}

/* ---------- Rules said in words ---------- */

/** A rule told wrongly, whatever the numbers are. The words are without accents and in small letters. */
const TOLD: ReadonlyArray<readonly [RegExp, Say]> = [
  [/συνεχης.*σε\s+(?:καθε\s+)?ανοι[κχ]τ[οα]\s+διαστημα\p{L}*\s+(?:παιρνει|εχει|παρουσιαζει).*(?:μεγιστ|ελαχιστ)/u, ['Το θεώρημα μέγιστης και ελάχιστης τιμής θέλει **κλειστό** διάστημα $[α,β]$. Σε ανοικτό μπορεί να μην υπάρχει ούτε μέγιστη ούτε ελάχιστη τιμή.', 'The extreme value theorem needs a **closed** interval $[a,b]$. On an open one there may be no greatest and no least value.']],
  [/(?:\(\s*[+-]?\s*∞\s*\)|[+-]?∞)\s*[*·]\s*0\s*=\s*0|0\s*[*·]\s*(?:\(\s*[+-]?\s*∞\s*\)|∞)\s*=\s*0/u, ['Το $0\\cdot(\\pm\\infty)$ είναι απροσδιόριστη μορφή, όχι 0: γράψτε το γινόμενο ως πηλίκο ή αλλάξτε μεταβλητή.', '$0\\cdot(\\pm\\infty)$ is an indeterminate form, not 0: write the product as a quotient or change the variable.']],
  [/αριθμος\s+(?:δια|προς)\s+(?:το\s+)?(?:μηδεν|0)\s+(?:κανει|δινει|ειναι|ισουται\s+με|=)\s*[+-]?\s*(?:∞|απειρο)/u, ['Όταν μηδενίζεται μόνο ο παρονομαστής, μετράει το **πρόσημό** του κοντά στο σημείο: αν αλλάζει, τα πλευρικά όρια είναι διαφορετικά και το όριο δεν υπάρχει.', 'When only the denominator tends to zero its **sign** near the point matters: if it changes, the one-sided limits differ and the limit does not exist.']],
  [/^(?!.*παραγωγισ).*(?:rolle|μεσης\s+τιμης|θ\.?μ\.?τ).*(?:αρκ(?:ουν|ει)|χρειαζ\p{L}*\s+μονο)/u, ['Χρειάζεται και η f να είναι **παραγωγίσιμη** στο ανοικτό διάστημα. Ελέγξτε το πρώτα.', 'f must also be **differentiable** on the open interval. Check that first.']],
  [/(?<!\p{L})[αaκkcβ]\s*\/\s*0(?!\s*[.,]?\d).*(?:παντα|παντοτε).*(?:∞|απειρο)/u, ['Όταν μηδενίζεται μόνο ο παρονομαστής, μετράει το **πρόσημό** του: τα πλευρικά όρια μπορεί να είναι $+\\infty$ και $-\\infty$, και τότε το όριο δεν υπάρχει.', 'When only the denominator tends to zero its **sign** matters: the one-sided limits can be $+\\infty$ and $-\\infty$, and then the limit does not exist.']],
  [/πολλαπλασιαζ\p{L}*\s+(?:και\s+)?οι\s+βαθμοι/u, ['Στο γινόμενο πολυωνύμων οι βαθμοί **προστίθενται**, δεν πολλαπλασιάζονται.', 'In a product of polynomials the degrees are **added**, not multiplied.']],
  [/συντελεστη\p{L}*\s+διευθυνσης\s+της\s+εφαπτομενης.*(?:ειναι|ισουται|=)\s*(?:με\s+)?(?:το\s+|ισος\s+με\s+(?:το\s+)?)?f\s*\(\s*x_?0\s*\)/u, ['Ο συντελεστής διεύθυνσης της εφαπτομένης είναι η **παράγωγος** $f\'(x_0)$, όχι η τιμή $f(x_0)$.', 'The slope of the tangent is the **derivative** $f\'(x_0)$, not the value $f(x_0)$.']],
  [/τριωνυμο\s.*(?:θετικο|αρνητικο).*(?:εξω|εκτος|αναμεσα|μεταξυ|εντος).*(?:οποιο\p{L}*\s+κι?\s+αν|ανεξαρτητα|παντα|οποιο\s+και)/u, ['Το πρόσημο του τριωνύμου εξαρτάται από το α: με $Δ>0$ είναι **ομόσημο του α έξω** από τις ρίζες και **ετερόσημο του α ανάμεσα**.', 'The sign of the quadratic depends on a: with $Δ>0$ it has the **sign of a outside** the roots and the **opposite sign between** them.']],
  [/(?:μηδενιζ\p{L}*\s+(?:ο\s+)?παρονομαστης|παρονομαστης\s+(?:ειναι\s+0|μηδενιζ\p{L}*)).*(?:παντα|υποχρεωτικα|σιγουρα).*ασυμπτωτ/u, ['Δεν αρκεί να μηδενίζεται ο παρονομαστής: κατακόρυφη ασύμπτωτη υπάρχει μόνο αν ένα πλευρικό όριο είναι $\\pm\\infty$.', 'A zero of the denominator is not enough: there is a vertical asymptote only if a one-sided limit is $\\pm\\infty$.']],
  [/ακεραι\p{L}*\s+ριζ\p{L}*.*διαιρετ\p{L}*\s+(?:του\s+)?συντελεστη\s+(?:του\s+)?(?:μεγιστοβαθμιου|x)/u, ['Οι πιθανές ακέραιες ρίζες είναι οι διαιρέτες του **σταθερού όρου**, όχι του συντελεστή του μεγιστοβάθμιου.', 'The possible integer roots are the divisors of the **constant term**, not of the leading coefficient.']],
  [/καθετ\p{L}*\s+(?:ευθει\p{L}*\s+)?(?:εχουν|ειναι).*(?:αντιθετους|ισους|αντιστροφους(?!\s+και\s+αντιθ))\s+(?:τους\s+)?συντελεστες/u, ['Δύο κάθετες ευθείες έχουν $λ_1λ_2=-1$: ο ένας συντελεστής είναι ο **αντίθετος του αντίστροφου** του άλλου.', 'Two perpendicular lines have $m_1m_2=-1$: one slope is **minus the reciprocal** of the other.']],
  [/παραλληλ\p{L}*\s+(?:ευθει\p{L}*\s+)?(?:εχουν|ειναι).*(?:αντιθετους|αντιστροφους)\s+(?:τους\s+)?συντελεστες/u, ['Δύο παράλληλες ευθείες έχουν **ίσους** συντελεστές διεύθυνσης.', 'Two parallel lines have **equal** slopes.']],
  [/συνεχης.*(?:αρα|οποτε|επομενως|συνεπως)\s+(?:η\s+f\s+)?(?:ειναι\s+)?(?:και\s+)?παραγωγισιμη\s*(?:$|[.,;]|στο\s+x)|(?:αφου|επειδη|εφοσον|καθως)\s+(?:η\s+f\s+)?ειναι\s+συνεχης[^.;]{0,25}?\s(?:θα\s+)?ειναι\s+και\s+παραγωγισιμη/u, ['Η συνέχεια δεν δίνει παραγωγισιμότητα (δείτε την $|x|$ στο 0). Ισχύει μόνο το αντίστροφο.', 'Continuity does not give differentiability (see $|x|$ at 0). Only the converse holds.']],
];
function told({ q, lines, put }: Page): void {
  const base = /(?<![\d.,)])\(?\s*(?:(\d+)\s*\/\s*(\d+)|(0[.,]\d+))\s*\)?\s*\^\s*\{?\(?\s*-?\d*\s*x/.exec(q.replace(/\\frac\s*\{?(\d)\}?\s*\{?(\d+?)\}?(?=\s*\))/g, '$1/$2')), small = base ? (base[3] ? true : Number(base[1]) < Number(base[2])) : false;
  for (const l of lines.slice(1)) {
    if (/(?<!\p{L})(?:δεν|οχι)(?!\p{L})/u.test(l.b)) continue;
    for (const [say, s] of TOLD) if (say.test(l.b)) put(l.i, s);
    if (/horner/.test(bare(q)) && /κατεβαζ/.test(l.b) && /αφαιρ/.test(l.b)) put(l.i, ['Στο σχήμα Horner τα γινόμενα **προστίθενται** στους συντελεστές, δεν αφαιρούνται.', 'In Horner’s scheme the products are **added** to the coefficients, not subtracted.']);
    if (small && /εκθετικη|\^/.test(l.b) && /αυξουσα/.test(l.b) && !/\d\s*>\s*1/.test(l.b)) put(l.i, ['Εδώ η βάση είναι μικρότερη από 1, άρα η εκθετική είναι γνησίως **φθίνουσα** και η φορά της ανίσωσης αλλάζει στους εκθέτες.', 'The base here is less than 1, so the exponential is **decreasing** and the inequality turns round in the exponents.']);
  }
}

export function claims(p: Page): void {
  for (const work of [told, lost, values, integrals, division, shape, formulas, habits, overlooked, recalled, given, stated, posed, answered, turned, missteps]) attempt(() => work(p));
}
