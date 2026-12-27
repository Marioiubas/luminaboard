import { claims } from './claims';
import { variablesIn, type Node } from './equivalence';
import { bare as without, plainly, type Tools } from './fair';
import { agrees, bare, clauses, close, flat, goes, infinite, LIMIT, limitIn, lims, loose, NUM, numberIn, parse, spell, valueIn, type Say, type World } from './lines';
import { science } from './science';
import type { StepCheck, StepLine } from './steps';
import { at, attempt, differ, whereOf } from './truth';

/**
 * A rule remembered wrongly, with right sums after it: α₁₅ = α₁ + 15ω, the focus of x² = 8y on the wrong axis, a
 * remainder at P(3) for a division by x + 3. No line contradicts the one above, so each is held against what the
 * exercise itself fixes. Only what the exercise gives in full is used, and only what a line states about those names.
 */
interface Topic {
  worlds: World[];
  /** What to say when a line about this name is wrong. */
  why: (names: string[]) => Say;
}
/* ---------- Sequences ---------- */

function sequences(q: string, all: string[]): Topic | null {
  const b = bare(q), geo = /γεωμετρικ/.test(b), ari = /αριθμητικ/.test(b);
  if (geo && ari || /παρεμβ|αρμονικ|αναδρομ|_\{?ν\s*\+\s*1/.test(b)) return null;
  const list = /(-?\d+(?:[.,/]\d+)?)\s*([,+;])\s*(-?\d+(?:[.,/]\d+)?)\s*\2\s*(-?\d+(?:[.,/]\d+)?)\s*\2\s*(?:\.\.\.|…|\\l?dots|\\cdots|⋯)(?:\s*\2\s*\(?(-?\d+(?:[.,/]\d+)?))?/u.exec(q);
  if (!geo && !ari && !list) return null;
  const worlds: Array<{ a: number; s: number }> = [];
  let end = NaN, how = geo ? 'g' : 'a';
  if (list) {
    const [x, y, z] = [list[1], list[3], list[4]].map(numberIn);
    const isA = close(y - x, z - y, 1e-9), isG = x !== 0 && y !== 0 && close(y / x, z / y, 1e-9);
    if (!geo && !ari) { if (isA === isG) return null; how = isA ? 'a' : 'g'; } else if (how === 'a' ? !isA : !isG) return null;
    worlds.push({ a: x, s: how === 'a' ? y - x : y / x });
    if (list[5]) end = numberIn(list[5]);
  } else {
    const terms = new Map<number, number>(), sums = new Map<number, number>();
    for (const m of q.matchAll(new RegExp(String.raw`(?<!\p{L}|[-+*/(=]\s*)([αaSΣ])_?\s*(\d+)\s*=\s*(${NUM})(?![\d\p{L}(*^/√])`, 'gu'))) (/[αa]/.test(m[1]) ? terms : sums).set(Number(m[2]), numberIn(m[3]));
    const first = new RegExp(String.raw`(?:πρωτο\p{L}*\s+ορο\p{L}*)\s*(?:τον|το|=|ειναι|ισο\p{L}*\s+με)?\s*(?:[αa]_?1\s*=)?\s*(${NUM})(?![\d\p{L}/√])`, 'u').exec(b);
    if (first && !terms.has(1)) terms.set(1, numberIn(first[1]));
    const step = new RegExp(String.raw`(?<!\p{L})(?:${geo ? 'λ|λογο\\p{L}*' : 'ω|w|d|διαφορα\\p{L}*'})\s*(?:=|ειναι|:)?\s*(?:[λωwd]\s*=)?\s*(${NUM})(?![\d\p{L}(*^/√])`, 'u').exec(b);
    const s = step ? numberIn(step[1]) : NaN, T = [...terms], S = [...sums];
    if ([...T, ...S].some(([, v]) => !Number.isFinite(v)) || T.length + S.length + (Number.isFinite(s) ? 1 : 0) !== 2) return null;
    if (!geo) {
      const row = [...T.map(([k, v]) => [1, k - 1, v]), ...S.map(([k, v]) => [k, k * (k - 1) / 2, v]), ...(Number.isFinite(s) ? [[0, 1, s]] : [])];
      const d = row[0][0] * row[1][1] - row[1][0] * row[0][1];
      if (!d) return null;
      worlds.push({ a: (row[0][2] * row[1][1] - row[1][2] * row[0][1]) / d, s: (row[0][0] * row[1][2] - row[1][0] * row[0][2]) / d });
    } else if (Number.isFinite(s) && s !== 0) {
      const by = T.length ? s ** (T[0][0] - 1) : s === 1 ? S[0][0] : (s ** S[0][0] - 1) / (s - 1);
      if (!by) return null;
      worlds.push({ a: (T.length ? T[0][1] : S[0][1]) / by, s });
    } else if (T.length === 2) {
      const [[i, u], [j, v]] = T.sort((x, y) => x[0] - y[0]), r = v / u, n = j - i;
      if (!Number.isFinite(r) || r === 0 || r < 0 && n % 2 === 0) return null;
      const l = Math.sign(r) * Math.abs(r) ** (1 / n);
      for (const z of n % 2 ? [l] : [l, -l]) worlds.push({ a: u / z ** (i - 1), s: z });
    } else return null;
  }
  const term = (w: { a: number; s: number }, n: number) => (how === 'a' ? w.a + (n - 1) * w.s : w.a * w.s ** (n - 1));
  const sum = (w: { a: number; s: number }, n: number) => (how === 'a' ? n * w.a + n * (n - 1) / 2 * w.s : w.s === 1 ? n * w.a : w.a * (w.s ** n - 1) / (w.s - 1));
  const to = new RegExp(String.raw`[αa]_ν\s*=\s*(${NUM})(?![\d\p{L}(*^/√])`, 'u').exec(q);
  if (to) end = numberIn(to[1]);
  // «Ποιος όρος της είναι ίσος με 47;»
  const asks = /(?:ποιος|ποιοσ|ποια ταξη|ποιας ταξης)[^;]*?(?:ισο\p{L}*\s+με|ειναι(?:\s+το)?)\s*(-?\d+)\s*;/u.exec(b);
  if (asks) end = Number(asks[1]);
  const index = [...new Set(all.flatMap((t) => [...t.matchAll(/(?<!\p{L})[αaSΣ]_?(\d{1,3})(?!\d)/gu)].map((m) => Number(m[1]))))].filter((n) => n > 0 && n < 400);
  const made = worlds.map((w) => {
    const m: World = new Map([[how === 'a' ? 'ω' : 'λ', w.s], [how === 'a' ? 'w' : 'l', w.s]]);
    const add = (i: string, n: number) => { for (const z of ['α', 'a']) { m.set(`${z}_${i}`, term(w, n)); m.set(`${z}${i}`, term(w, n)); } for (const z of ['S', 'Σ']) { m.set(`${z}_${i}`, sum(w, n)); m.set(`${z}${i}`, sum(w, n)); } };
    for (const n of index) add(String(n), n);
    if (Number.isFinite(end)) {
      const n = how === 'a' ? (end - w.a) / w.s + 1 : Math.log(end / w.a) / Math.log(w.s) + 1, r = Math.round(n);
      if (r > 1 && close(n, r, 1e-7)) { m.set('ν', r); m.set('n', r); add('ν', r); add('n', r); }
    }
    return m;
  });
  const NTH: Say = how === 'a' ? ['Στην αριθμητική πρόοδο είναι $α_ν=α_1+(ν-1)ω$: ως τον ν-οστό όρο προσθέτουμε τη διαφορά ν − 1 φορές.', 'In an arithmetic sequence $a_n=a_1+(n-1)d$: the difference is added n − 1 times.'] : ['Στη γεωμετρική πρόοδο είναι $α_ν=α_1λ^{ν-1}$: ως τον ν-οστό όρο πολλαπλασιάζουμε με τον λόγο ν − 1 φορές.', 'In a geometric sequence $a_n=a_1r^{n-1}$: we multiply by the ratio n − 1 times.'];
  const SUM: Say = how === 'a' ? ['Το άθροισμα των ν πρώτων όρων είναι $S_ν=\\frac{ν}{2}(α_1+α_ν)=\\frac{ν}{2}[2α_1+(ν-1)ω]$. Εδώ δεν βγαίνει αυτή η τιμή.', 'The sum of the first n terms is $S_n=\\frac{n}{2}(a_1+a_n)=\\frac{n}{2}[2a_1+(n-1)d]$. It does not give this value here.'] : ['Το άθροισμα των ν πρώτων όρων είναι $S_ν=α_1\\frac{λ^ν-1}{λ-1}$. Εδώ δεν βγαίνει αυτή η τιμή.', 'The sum of the first n terms is $S_n=a_1\\frac{r^n-1}{r-1}$. It does not give this value here.'];
  const STEP: Say = how === 'a' ? ['Αυτή δεν είναι η διαφορά ω: κάθε όρος μείον τον **προηγούμενό** του.', 'This is not the difference: each term minus the one **before** it.'] : ['Αυτός δεν είναι ο λόγος λ: κάθε όρος διά τον **προηγούμενό** του.', 'This is not the ratio: each term divided by the one **before** it.'];
  const COUNT: Say = how === 'a' ? ['Το πλήθος των όρων δεν είναι αυτό: από $α_ν=α_1+(ν-1)ω$ βγαίνει $ν=\\frac{α_ν-α_1}{ω}+1$.', 'This is not the number of terms: $a_n=a_1+(n-1)d$ gives $n=\\frac{a_n-a_1}{d}+1$.'] : ['Το πλήθος των όρων δεν είναι αυτό: λύστε την $α_ν=α_1λ^{ν-1}$ ως προς ν.', 'This is not the number of terms: solve $a_n=a_1r^{n-1}$ for n.'];
  return { worlds: made, why: (names) => { const n = names[0] ?? ''; return /^[SΣ]/.test(n) ? SUM : /^[νn]$/.test(n) ? COUNT : /^[ωwλl]$/.test(n) ? STEP : names.some((z) => /^[SΣ]/.test(z)) ? SUM : NTH; } };
}
/** α_ν = 3ν + 2, for every ν. */
function general(s: string, w: World): boolean | null {
  const m = /^([αaSΣ])_?([νn])\s*=\s*(.+)$/u.exec(s), step = w.get('ω') ?? w.get('λ')!, first = w.get('α_1');
  if (!m || first === undefined || step === undefined) return null;
  const how = w.has('ω') ? 'a' : 'g', sides = m[3].split('=').map((z) => z.trim());
  if (!sides.every((z) => new RegExp(`${m[2]}(?!\\p{L})`, 'u').test(z.replace(/[αaSΣ]_?[νn]/gu, ' ')))) return null;
  return [2, 3, 5].every((n) => {
    const t = how === 'a' ? first + (n - 1) * step : first * step ** (n - 1), S = how === 'a' ? n * first + n * (n - 1) / 2 * step : step === 1 ? n * first : first * (step ** n - 1) / (step - 1);
    const at_: World = new Map([...w, [m[2], n], [`α_${m[2]}`, t], [`a_${m[2]}`, t], [`a${m[2]}`, t], [`S_${m[2]}`, S], [`S${m[2]}`, S]]);
    const v = sides.map((z) => valueIn(z, at_)?.v);
    if (v.some((z) => z === undefined)) throw new Error('unread');
    return v.every((z) => close(z!, /[SΣ]/.test(m[1]) ? S : t, 1e-6));
  });
}
/** «Οι 2, x, 18 είναι διαδοχικοί όροι γεωμετρικής προόδου»: x² = 2·18. */
function between(q: string): { letter: string; ok: (v: number) => boolean; mixed: (p: Node, r: Node) => boolean; say: Say } | null {
  const b = bare(q), geo = /γεωμετρικ/.test(b), ari = /αριθμητικ/.test(b);
  if (geo === ari || !/διαδοχικ/.test(b)) return null;
  const m = /(?:οι|αριθμοι|the)\s+([^,;=]+?)\s*[,;]\s+([^,;=]+?)\s*(?:[,;]\s+|\s+και\s+)([^,;=\s]+(?:\s*[-+*]\s*[^,;=\s]+)*)(?=\s|[,.;]|$)/u.exec(b);
  const ns = m ? m.slice(1, 4).map((z) => parse(z.replace(/^αριθμοι\s+/, ''))) : [];
  if (ns.length !== 3 || !ns.every(Boolean)) return null;
  const vs = [...(ns as Node[]).reduce((s, n) => variablesIn(n, s), new Set<string>())];
  if (vs.length !== 1) return null;
  return {
    letter: vs[0],
    ok: (v) => { const [x, y, z] = (ns as Node[]).map((n) => at(n, { [vs[0]]: v })); return geo ? close(y * y, x * z, 1e-6) : close(2 * y, x + z, 1e-6); },
    // 2x = 4·25, or x² = 4 + 25: the relation of the other kind of sequence, half or all of it.
    mixed: (p, r) => {
      const alike = (one: (x: number, y: number, z: number) => number, n: Node) => [1.3, 2.7, 5.1].every((v) => { const [x, y, z] = (ns as Node[]).map((k) => at(k, { [vs[0]]: v })), a = at(n, { [vs[0]]: v }); return Number.isFinite(a) && close(a, one(x, y, z), 1e-6); });
      const [twice, square, product, sum] = [(_x: number, y: number) => 2 * y, (_x: number, y: number) => y * y, (x: number, _y: number, z: number) => x * z, (x: number, _y: number, z: number) => x + z];
      return [[p, r], [r, p]].some(([u, w]) => alike(twice, u) && alike(geo ? sum : product, w) || alike(twice, u) && alike(product, w) || alike(square, u) && alike(geo ? sum : product, w));
    },
    say: geo ? ['Για τρεις διαδοχικούς όρους γεωμετρικής προόδου ισχύει $β^2=αγ$. Εδώ δεν ισχύει.', 'Three consecutive terms of a geometric sequence satisfy $b^2=ac$. Here it does not hold.'] : ['Για τρεις διαδοχικούς όρους αριθμητικής προόδου ισχύει $2β=α+γ$. Εδώ δεν ισχύει.', 'Three consecutive terms of an arithmetic sequence satisfy $2b=a+c$. Here it does not hold.'],
  };
}

/* ---------- Polynomials ---------- */

const REMAINDER: Say = ['Το υπόλοιπο της διαίρεσης του $P(x)$ με το $x-ρ$ είναι $P(ρ)$, όπου ρ ο αριθμός που **μηδενίζει** τον διαιρέτη.', 'The remainder of $P(x)$ divided by $x-r$ is $P(r)$, where r is the number that makes the divisor **zero**.'];
interface Rem { name: string; is: number; root: number; p: Node }
/** The remainder of P(x) : (x + 3) is P(−3). */
function remainder(q: string): Rem | null {
  if (!/υπολοιπο|remainder/.test(bare(q))) return null;
  const made = /(?<!\p{L})([PQfpΡ])\s*\(\s*x\s*\)\s*=\s*([-+*^()\dx²³⁴⁵⁶.,/\s]+?)(?=\s*(?:με|διά|δια|:|,\s|;|\.?$|by|\p{L}{2,}))/u.exec(q) ?? /()(?<![\p{L}\d+*^]\s*)((?:\d*\s*x[²³⁴⁵⁶\d^]*\s*[-+]\s*)(?:[-+*^\dx²³⁴⁵⁶\s]+))(?=\s*(?:με|διά|δια|:|by))/u.exec(q);
  const by = /(?:με|διά|δια|:|by)\s+(?:το\s+|την\s+)?\(?\s*(-?\d*\s*x\s*[-+]\s*\d+)\s*\)?(?![\s*]*[(\dx^²³])/u.exec(q);
  if (!made || !by || (bare(q).match(/υπολοιπο/g) ?? []).length > 1) return null;
  const p = parse(made[2]), d = parse(by[1]);
  if (!p || !d || [...variablesIn(p)].join() !== 'x') return null;
  const [d0, d1] = [at(d, { x: 0 }), at(d, { x: 1 })], root = -d0 / (d1 - d0);
  return { name: made[1], is: at(p, { x: root }), root, p };
}

/* ---------- Planes and curves ---------- */

type Pt = [number, number];
const pointsIn = (s: string): Array<{ name: string; p: Pt }> => [...s.matchAll(/(?<!\p{L})([\p{Lu}]'?(?:_?\d)?)\s*\(\s*([^(),;]+|[^(),;]*\([^()]*\)[^(),;]*)\s*[,;]\s*([^(),;]+|[^(),;]*\([^()]*\)[^(),;]*)\s*\)/gu)].flatMap((m) => { const p: Pt = [numberIn(m[2]), numberIn(m[3])]; return p.every(Number.isFinite) ? [{ name: m[1].replace('_', ''), p }] : []; });
const same = (p: Pt, q: Pt) => close(p[0], q[0], 1e-6) && close(p[1], q[1], 1e-6);
/** Αx² + Βy² + Γx + Δy + Ε, when the equation is of that kind. */
function conic(s: string): { A: number; B: number; C: number; D: number; E: number } | null {
  const [l, r, more] = s.split('=').map((z) => parse(z.trim()));
  if (!l || !r || more !== undefined || [...variablesIn(r, variablesIn(l))].sort().join() !== 'x,y') return null;
  const f = (x: number, y: number) => at(l, { x, y }) - at(r, { x, y });
  const E = f(0, 0), A = (f(1, 0) + f(-1, 0)) / 2 - E, C = (f(1, 0) - f(-1, 0)) / 2, B = (f(0, 1) + f(0, -1)) / 2 - E, D = (f(0, 1) - f(0, -1)) / 2;
  for (const [x, y] of [[2, 3], [-1.5, 4], [0.7, -2.3]]) if (!close(f(x, y), A * x * x + B * y * y + C * x + D * y + E, 1e-7)) return null;
  return { A, B, C, D, E };
}
interface Plane { points: Map<string, Pt>; circle: { k: Pt; r: number } | null; line: { a: number; b: number; c: number } | null; focus: { at: Pt; axis: 'x' | 'y'; c: number } | null; oval: { foci: Pt; a: number; b: number; c: number; kind: 'e' | 'h' } | null; text: string }
function plane(q: string): Plane | null {
  const points = new Map(pointsIn(q).map((z) => [z.name, z.p]));
  const eqs = [...q.matchAll(/[-+*^()\dxy²./,√\s|]*[xy][-+*^()\dxy²./√\s|]*=[-+*^()\dxy²./√\s|]*/gu)].flatMap((m) => { const s = m[0].trim().replace(/^[,.\s]+|[,.\s]+$/g, ''), c = attempt(() => conic(s)); return c ? [c] : []; });
  const out: Plane = { points, circle: null, line: null, focus: null, oval: null, text: bare(q) };
  const bent = eqs.filter((c) => Math.abs(c.A) + Math.abs(c.B) > 1e-9), flat = eqs.filter((c) => Math.abs(c.A) + Math.abs(c.B) <= 1e-9);
  if (flat.length === 1) out.line = { a: flat[0].C, b: flat[0].D, c: flat[0].E };
  if (bent.length === 1) {
    const { A, B, C, D, E } = bent[0];
    if (close(A, B, 1e-9)) { const k: Pt = [-C / (2 * A), -D / (2 * A)], r2 = k[0] ** 2 + k[1] ** 2 - E / A; if (r2 > 0) out.circle = { k, r: Math.sqrt(r2) }; }
    else if (!A && B && C && !D && !E) out.focus = { at: [-C / B / 4, 0], axis: 'x', c: C / B / 4 };
    else if (A && !B && D && !C && !E) out.focus = { at: [0, -D / A / 4], axis: 'y', c: D / A / 4 };
    else if (A && B && !C && !D && E) {
      const [p, r] = [-E / A, -E / B];
      if (p > 0 && r > 0) { const c = Math.sqrt(Math.abs(p - r)); out.oval = { a: Math.sqrt(Math.max(p, r)), b: Math.sqrt(Math.min(p, r)), c, foci: p > r ? [c, 0] : [0, c], kind: 'e' }; }
      else if (p > 0 || r > 0) { const c = Math.sqrt(Math.abs(p) + Math.abs(r)); out.oval = { a: Math.sqrt(p > 0 ? p : r), b: Math.sqrt(p > 0 ? -r : -p), c, foci: p > 0 ? [c, 0] : [0, c], kind: 'h' }; }
    }
  } else if (!bent.length && /κυκλο|circle/.test(out.text)) {
    const r = new RegExp(String.raw`(?:ακτινα\p{L}*|radius|ρ|(?<!\p{L})r)\s*(?:=|ειναι)?\s*(?:ρ\s*=|r\s*=)?\s*(${NUM})`, 'u').exec(out.text), k = points.size === 1 ? [...points.values()][0] : null;
    if (r && k && /κεντρο|center|centre/.test(out.text)) out.circle = { k, r: numberIn(r[1]) };
  }
  return points.size || out.circle || out.line || out.focus || out.oval ? out : null;
}

const CENTRE: Say = ['Το κέντρο δεν είναι αυτό: στην $(x-x_0)^2+(y-y_0)^2=ρ^2$ είναι $K(x_0,\\,y_0)$, με αντίθετα πρόσημα από εκείνα που φαίνονται.', 'This is not the centre: in $(x-x_0)^2+(y-y_0)^2=r^2$ it is $K(x_0,\\,y_0)$, with signs opposite to those you see.'];
function drawn(raw0: string, g: Plane): Say | null {
  const raw = raw0.replace(/^(?:\s*(?:και|με|[άα]ρα|οπ[όο]τε|επομ[έε]νως|δηλαδ[ήη]|τ[όο]τε|ε[ίι]ναι|[έε]χουμε|[έε]χω)\s+)+(?=[\p{L}|]\S{0,3}\s*[=(])/iu, '');
  const b = bare(raw), said = pointsIn(raw);
  const value = (re: string): number[] => { const m = new RegExp(re, 'u').exec(b); return m ? m[1].split('=').map((z) => numberIn(z.replace(/\s+\p{L}{3,}.*$/u, ''))).filter(Number.isFinite) : []; };
  const END = String.raw`([^;:⇔<>≈]*)`;
  const off = (vs: number[], is: number) => vs.length > 0 && vs.some((v) => !close(v, is, 1e-6));
  const names = [...g.points.keys()];
  if (g.circle && !/\b(?:εστω|αν)\b/.test(b)) {
    if (off(value(String.raw`(?:ακτινα\s*(?:ειναι\s*)?(?:(?:ρ|r)\s*=)?|(?<![\p{L}\d/*+^-]\s*)(?:ρ|r)\s*=)\s*${END}`), g.circle.r)) return ['Η ακτίνα δεν είναι αυτή: στην εξίσωση $(x-x_0)^2+(y-y_0)^2=ρ^2$ το δεύτερο μέλος είναι το **τετράγωνο** της ακτίνας.', 'This is not the radius: in $(x-x_0)^2+(y-y_0)^2=r^2$ the right-hand side is the **square** of the radius.'];
    const k = /κεντρο/.test(b) && !names.length ? said.find((z) => b.indexOf('κεντρο') < raw.indexOf(z.name)) ?? (said.length === 1 ? said[0] : undefined) : !names.length && !/(?<!\p{L})(?:διερχ\p{L}*|σημει\p{L}*)/u.test(b) ? said.find((z) => /^[KΚ]$/.test(z.name)) : undefined;
    const own = names.length && /^(?:το\s+)?κεντρο(?:\s+(?:του(?:\s+κυκλου)?|ειναι|το|εχει|c))*\s*:?\s*\p{L}'?\s*\(/u.test(b.trim()) && said.length === 1 && !names.includes(said[0].name) && !/περιγεγραμ|εγγεγραμ|συμμετρ/.test(g.text) ? said[0] : null;
    if (own && !same(own.p, g.circle.k)) return CENTRE;
    if (k && !same(k.p, g.circle.k)) return CENTRE;
  }
  if (g.focus) {
    const { at: e, axis, c } = g.focus, p = Math.abs(2 * c), f = said.find((z) => /^[EΕF]$/.test(z.name));
    const RULE: Say = axis === 'x' ? ['Η παραβολή $y^2=2px$ έχει εστία $E(\\frac{p}{2},\\,0)$ και διευθετούσα $x=-\\frac{p}{2}$. Ελέγξτε το p και τον άξονα.', 'The parabola $y^2=2px$ has focus $E(\\frac{p}{2},\\,0)$ and directrix $x=-\\frac{p}{2}$. Check p and the axis.'] : ['Η παραβολή $x^2=2py$ έχει εστία $E(0,\\,\\frac{p}{2})$ και διευθετούσα $y=-\\frac{p}{2}$. Ελέγξτε το p και τον άξονα.', 'The parabola $x^2=2py$ has focus $E(0,\\,\\frac{p}{2})$ and directrix $y=-\\frac{p}{2}$. Check p and the axis.'];
    if (f && !same(f.p, e)) return RULE;
    const d = /διευθετουσα\p{L}*\s*(?:(?:ειναι\s*)?(?:η\s*)?(?:ευθεια\s*)?(?:δ\s*)?)[:=]?\s*([xy])\s*=\s*(.+)$/u.exec(b), v = d ? d[2].split('=').map((z) => numberIn(z.replace(/[.,;]\s*$|\s+και\s.*$/g, ''))).filter(Number.isFinite) : [];
    if (d && v.length && (d[1] !== axis || !close(v[v.length - 1], c, 1e-6))) return RULE;
    const own = value(String.raw`(?<![\p{L}\d/*+^-]\s*)p\s*=\s*${END}`);
    if (off(own.map(Math.abs), p)) return RULE;
  }
  if (g.oval) {
    const { foci, a, b: b_, c, kind } = g.oval, es = said.filter((z) => /^[EΕ]'?\d?$/.test(z.name));
    const RULE: Say = kind === 'e' ? ['Στην έλλειψη είναι $γ^2=α^2-β^2$, με α το μεγαλύτερο, και οι εστίες βρίσκονται στον μεγάλο άξονα.', 'In an ellipse $c^2=a^2-b^2$, with a the greater, and the foci are on the major axis.'] : ['Στην υπερβολή είναι $γ^2=α^2+β^2$, και οι εστίες βρίσκονται στον άξονα που τέμνει η καμπύλη.', 'In a hyperbola $c^2=a^2+b^2$, and the foci are on the axis the curve crosses.'];
    if (es.some((z) => !same([Math.abs(z.p[0]), Math.abs(z.p[1])], foci))) return RULE;
    if (off(value(String.raw`(?<![\p{L}\d/*+^-]\s*)γ\s*=\s*${END}`), c)) return RULE;
    if (off(value(String.raw`(?<![\p{L}\d/*+^-]\s*)γ\s*(?:²|\^\s*\{?2\}?)\s*=\s*${END}`), c * c)) return RULE;
    if (off(value(String.raw`(?:εκκεντροτητα\s*(?:ειναι\s*)?(?:ε\s*=)?|(?<![\p{L}\d/*+^'’′΄´ʹ-]\s*)ε\s*=)\s*(?:γ\s*/\s*α\s*=\s*)?${END}`), c / a)) return ['Η εκκεντρότητα είναι $ε=\\frac{γ}{α}$.', 'The eccentricity is $e=\\frac{c}{a}$.'];
    if (off(value(String.raw`(?<![\p{L}\d/*+^-]\s*)α\s*=\s*${END}`), a) && off(value(String.raw`(?<![\p{L}\d/*+^-]\s*)α\s*=\s*${END}`), b_)) return ['Αυτό δεν είναι το α: ο παρονομαστής είναι το **τετράγωνό** του.', 'This is not a: the denominator is its **square**.'];
  }
  // λ = (y₂ − y₁)/(x₂ − x₁).
  if (g.points.size === 2 && !g.line && !/καθετ|παραλληλ|μεσο/.test(g.text) && /σημεια|ευθεια\p{L}*\s+(?:αβ|ab)|διευθυνσης/u.test(g.text)) {
    const [P, Q] = [...g.points.values()], k = (Q[1] - P[1]) / (Q[0] - P[0]), v = value(String.raw`(?<![\p{L}\d/*+^-]\s*)λ(?:_(?:αβ|ab|ε))?\s*=\s*${END}`);
    if (Number.isFinite(k) && off(v, k)) return ['Ο συντελεστής διεύθυνσης δεν είναι αυτός: $λ=\\frac{y_2-y_1}{x_2-x_1}$, με τα ίδια σημεία στην ίδια σειρά πάνω και κάτω, και με τα πρόσημά τους.', 'This is not the slope: $m=\\frac{y_2-y_1}{x_2-x_1}$, with the points in the same order above and below, and with their signs.'];
  }
  // ΑΒ = (x_B − x_A, y_B − y_A).
  for (const m of raw.matchAll(/(?<![\p{L}\d])(\d*)\s*(?:\\(?:vec|overrightarrow)\s*\{?\s*)?([\p{Lu}])([\p{Lu}])\}?\s*=\s*((?:\([^()=]*(?:\([^()]*\)[^()=]*)*\)\s*=?\s*)+)/gu)) {
    const [A, B] = [g.points.get(m[2]), g.points.get(m[3])], k = m[1] ? Number(m[1]) : 1;
    if (A && B && !/[μΜ][έεΈ]σ[οου]\p{L}*(?:\s+(?:του|της|το|τμήματος|τμηματος|ευθ\p{L}*))*\s*$/u.test(raw.slice(0, m.index))) for (const z of m[4].split('=')) { const v = /^\s*\((.*)[,;](.*)\)\s*$/.exec(z), p = v ? [numberIn(v[1]), numberIn(v[2])] : [NaN]; if (p.every(Number.isFinite) && !same(p as Pt, [k * (B[0] - A[0]), k * (B[1] - A[1])])) return ['Το διάνυσμα δεν είναι αυτό: $\\vec{ΑΒ}=(x_Β-x_Α,\\,y_Β-y_Α)$, συντεταγμένες του **τέλους** μείον της **αρχής**.', 'This is not the vector: $\\vec{AB}=(x_B-x_A,\\,y_B-y_A)$, coordinates of the **end** minus those of the **start**.']; }
  }
  if (g.oval?.kind === 'h' && /ασυμπτωτ/.test(g.text + b)) {
    const { a, b: b_, foci } = g.oval, k = foci[0] ? b_ / a : a / b_, m = /(?<!\p{L})y\s*=\s*([-+±]?[^=;,⇔]*x[^=;,⇔]*?)(?=\s*(?:$|[=;,.⇔]|\s\p{L}))/u.exec(raw.replace(/\*/g, '*'));
    const n = m ? parse(m[1].replace(/±/g, '').replace(/(?<!\p{L})[aα](?!\p{L})/gu, `(${a})`).replace(/(?<!\p{L})[bβ](?!\p{L})/gu, `(${b_})`)) : null;
    if (n && [...variablesIn(n)].join() === 'x' && close(at(n, { x: 0 }), 0, 1e-9) && !close(Math.abs(at(n, { x: 1 })), k, 1e-6)) return ['Οι ασύμπτωτες της $\\frac{x^2}{α^2}-\\frac{y^2}{β^2}=1$ είναι $y=\\pm\\frac{β}{α}x$.', 'The asymptotes of $\\frac{x^2}{a^2}-\\frac{y^2}{b^2}=1$ are $y=\\pm\\frac{b}{a}x$.'];
  }
  // The slope of the perpendicular to AB, or to the line of the exercise.
  const [A, B] = [...g.points.values()], two = g.points.size === 2 && names.join('') in { ΑΒ: 1, AB: 1, ΒΓ: 1, BC: 1, ΚΛ: 1, ΜΝ: 1, MN: 1 };
  const slope = two && /μεσοκαθετ/.test(g.text) ? (B[1] - A[1]) / (B[0] - A[0]) : !two && g.line && g.line.b && g.points.size < 2 && /καθετη/.test(g.text) && !/εφαπτ|παραλληλ/.test(g.text) ? -g.line.a / g.line.b : NaN;
  if (Number.isFinite(slope) && slope !== 0 && /(?:μεσο)?καθετ(?:η|ες|ων)/.test(b)) {
    const m = /(?:μεσο)?καθετ(?:η|ες|ων).*?(?:συντελεστη\s+διευθυνσης|κλιση|λ(?:_?[\p{L}\d]+|')?)\s*(?:λ(?:_?[\p{L}\d]+|')?)?\s*=?\s*([-+\d\s/().]+)$/u.exec(b.replace(/[.,;]\s*$/, ''));
    const v = m ? numberIn(m[1]) : NaN, by = /(?<!\p{L})λ\S*\s*[*·]\s*(\(?-?[\d./]+\)?)\s*=\s*(-?[\d./]*\d)|(\(?-?[\d./]+\)?)\s*[*·]\s*λ\S*\s*=\s*(-?[\d./]*\d)/u.exec(b), k = by ? [numberIn(by[1] ?? by[3]), numberIn(by[2] ?? by[4])] : [];
    if (Number.isFinite(v) && !close(v * slope, -1, 1e-6) || k.length && close(k[0], slope, 1e-6) && !close(k[1], -1, 1e-6)) return ['Δύο κάθετες ευθείες έχουν γινόμενο συντελεστών διεύθυνσης −1: ο ένας είναι ο **αντίθετος του αντίστροφου** του άλλου.', 'The slopes of two perpendicular lines multiply to −1: one is **minus the reciprocal** of the other.'];
  }
  if (two) {
    const mid = /μεσο/.test(b) ? said.filter((z) => !names.includes(z.name)) : [], M: Pt = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
    if (mid.length && /^(?:το\s+)?μεσο(?!καθ)/.test(b.trim().replace(/^(?:εστω|αρα)\s+/, '')) && !same(mid[mid.length - 1].p, M)) return ['Το μέσο έχει συντεταγμένες $\\left(\\frac{x_1+x_2}{2},\\,\\frac{y_1+y_2}{2}\\right)$: μισό **άθροισμα**.', 'The midpoint is $\\left(\\frac{x_1+x_2}{2},\\,\\frac{y_1+y_2}{2}\\right)$: half the **sum**.'];
    const len = value(String.raw`(?:\(\s*${bare(names.join(''))}\s*\)|\|\s*${bare(names.join(''))}\s*\|)\s*=\s*${END}`);
    if (off(len, Math.hypot(A[0] - B[0], A[1] - B[1]))) return ['Η απόσταση δύο σημείων είναι $\\sqrt{(x_2-x_1)^2+(y_2-y_1)^2}$.', 'The distance of two points is $\\sqrt{(x_2-x_1)^2+(y_2-y_1)^2}$.'];
  }
  if (g.line && (g.points.size === 1 || !g.points.size && g.circle)) {
    const P = g.points.size ? A : g.circle!.k, d = Math.abs(g.line.a * P[0] + g.line.b * P[1] + g.line.c) / Math.hypot(g.line.a, g.line.b);
    if (off(value(String.raw`(?<![\p{L}\d/*+^-]\s*)d\s*(?:\([^()]*\))?\s*=\s*${END}`), d)) return ['Η απόσταση σημείου από ευθεία είναι $\\frac{|Ax_0+By_0+Γ|}{\\sqrt{A^2+B^2}}$. Εδώ δεν βγαίνει αυτή η τιμή.', 'The distance of a point from a line is $\\frac{|Ax_0+By_0+C|}{\\sqrt{A^2+B^2}}$. It does not give this value here.'];
  }
  return null;
}

/** A zero denominator, or a tangent that is not there. */
function broken(n: Node, x: number): boolean {
  if (n.k === 'bin') return n.op === '/' && Math.abs(at(n.b, { x })) < 1e-7 || broken(n.a, x) || broken(n.b, x);
  if (n.k === 'fn') return n.name === 'tan' && Math.abs(Math.cos(at(n.a, { x }))) < 1e-7 || n.name === 'cot' && Math.abs(Math.sin(at(n.a, { x }))) < 1e-7 || broken(n.a, x);
  return n.k === 'neg' ? broken(n.a, x) : false;
}

/* ---------- The whole ---------- */

/** The values the last exercise fixes, as the rules above worked them out. */
interface Found { worlds: World[][]; good: Set<number>; taught: Map<number, Say> }
/** A solution is read several times, with a line left out: the last few readings are all kept. */
const recent = new Map<string, Found>();
let last: Found = { worlds: [], good: new Set(), taught: new Map() };
export const worldsOf = (text: string): World[][] => recent.get(text.trim())?.worlds ?? [];
/** The lines (from 0) whose formulas are laws of physics or chemistry, told rightly. */
export const lawsOf = (text: string): Set<number> => recent.get(text.trim())?.good ?? new Set();

/** What the physics and chemistry rules found, by line (from 0), also where another mark came first. */
export const faultsOf = (text: string): Map<number, Say> => recent.get(text.trim())?.taught ?? new Map();

export function quotedRules(check: StepCheck, text: string, { read, tidy, lang }: Tools): StepCheck {
  last = { worlds: [], good: new Set(), taught: new Map() };
  recent.delete(text);
  recent.set(text, last);
  if (recent.size > 12) recent.delete(recent.keys().next().value!);
  const raw = text.split('\n').slice(0, 40).map((t) => spell(plainly(t)));
  // «αν = α1 + …» in a sequence is its n-th term, and no «if».
  if (/προ[όο]δο|ακολουθ/iu.test(raw[0])) raw.forEach((t, i) => { if (i) raw[i] = t.replace(/(?<!\p{L})αν(?=\s*=[^=;,]*(?<!\p{L})ν(?!\p{L}))/gu, 'α_ν'); });
  const given = raw.map((t) => flat(tidy(lims(t))).replace(/_\{\s*([\p{L}\d]+)\s*\}/gu, '_$1').replace(/_\s+(?=[\p{L}\d])/gu, '_'));
  const q = given[0], b0 = bare(q), all = given.join('\n');
  const found = new Map<number, Say>();
  const put = (i: number, s: Say | null | undefined) => { if (s && !found.has(i)) found.set(i, s); };
  const taught = science(text.split('\n').slice(0, 40));
  last.good = taught.good;
  last.taught = taught.bad;
  for (const [i, s] of taught.bad) put(i, s);
  // Two exercises in one: whose rule it is cannot be told.
  if (/(?:^|\s)(?:α|a|i|1)\)\s/u.test(q) && /\s(?:β|b|ii|2)\)\s/u.test(q)) return verdict(check, found, lang);
  const lines = given.map((t, i) => ({ i, t, c: i ? clauses(t) : [], b: bare(t) }));
  const each = (work: (c: string[], i: number, l: (typeof lines)[number]) => Say | null | undefined) => { for (const l of lines) for (const c of l.c) put(l.i, attempt(() => work(c, l.i, l))); };

  /** Every case of the clause is false in every world. */
  const topic = (T: Topic | null, more: (s: string, w: World) => boolean | null = () => null) => {
    if (!T?.worlds.length) return;
    last.worlds.push(T.worlds);
    let worlds = T.worlds;
    each((c) => {
      const got = worlds.map((w) => c.map((s) => { const g = attempt(() => more(s, w)); if (g !== null) return { ok: g, used: [s[0]] }; return attempt(() => agrees(s, w)); }));
      if (got.some((g) => g.some((r) => r === null || r.ok))) return null;
      return T.why(got[0][0]!.used);
    });
  };

  const seq = attempt(() => sequences(q, given));
  topic(seq, general);
  const mid = seq ? null : attempt(() => between(q));
  if (mid) each((c) => {
    if (c.length === 1 && c[0].split('=').length === 2) { const [p, r] = c[0].replace(/^.*?(?:πρεπει|ισχυει|εχω|ειναι)\s+/u, '').split('=').map((s) => parse(s)); if (p && r && mid.mixed(p, r)) return mid.say; }
    const v = c.map((s) => { const m = s.split('='); return m[0].trim() === mid.letter ? numberIn(m[m.length - 1]) : NaN; }); return v.every(Number.isFinite) && !v.some(mid.ok) ? mid.say : null; });

  const rem = attempt(() => remainder(q));
  if (rem) for (const l of lines.slice(1)) {
    const named = /υπολοιπο(?!.*δεν\s).*?(?:ειναι|=|ισουται\s+με)\s*(?:το\s+|ισο\s+με\s+)?[pρ]\s*\(\s*(-?\s*[\d./]+)\s*\)/u.exec(l.b);
    if (named && !close(at(rem.p, { x: numberIn(named[1]) }), rem.is, 1e-6)) put(l.i, REMAINDER);
    const m = /υπολοιπο\p{L}*\s*(?:της\s+διαιρεσης\s*)?(?:ειναι|ισουται\s+με|βγαινει|:|=|αρα)?\s*(?:το\s+)?((?:(?:υ|u|r)(?:\s*\(\s*x\s*\))?\s*=)?[^,;⇔]*)$|(?<!\p{L})(?:υ|u)\s*=\s*([^,;⇔]*)$/u.exec(l.b.replace(/[.,;]\s*$/, ''));
    if (!m) continue;
    const w: World = new Map();
    for (const z of l.t.matchAll(/(?<!\p{L})\p{L}\s*\(\s*(-?[\d./]+)\s*\)/gu)) { const x = numberIn(z[1]); if (Number.isFinite(x)) for (const n of [rem.name, bare(rem.name), 'p', 'ρ']) w.set(`${n}(${+x.toFixed(9)})`, at(rem.p, { x })); }
    const vs = (m[1] ?? m[2]).replace(/^(?:υ|u|r)(?:\s*\(\s*x\s*\))?\s*=/u, '').split('=').map((z) => valueIn(z.trim(), w)?.v).filter((v): v is number => v !== undefined);
    if (vs.length && vs.some((v) => !close(v, rem.is, 1e-6))) put(l.i, REMAINDER);
  }

  // One formula for f, wherever it is asked.
  const made = [...all.matchAll(/(?<!\p{L})(?<![\d|]\s?|[-−+*/·]\s?)f\s*\(\s*x\s*\)\s*=\s*([^=<>⇔;:«»\n]+?)(?=\s*(?:$|\n|[.;,]\s|[.;]$|\s(?:στο|στα|με|για|και|αν|έχει|εχει|είναι|ειναι|ως|in|on|for|and|is|\[)|\s(?!(?:ημ|συν|εφ|σφ|ln|log|sin|cos|tan|sqrt)(?!\p{L}{3}))\p{L}{3,}|\s*\[))/gmu)].map((m) => m[1].trim());
  const f = made.length ? parse(made[0]) : null, fx = f && [...variablesIn(f)].join() === 'x' && !/f\s*\(\s*x\s*\)\s*=[^\n]*(?:αν\s+x(?!\s*(?:≠|!=)\s*(-?[\d./]+)\s+και\s+f\s*\(\s*\1\s*\))|,\s*x\s*[<>≠]|cases)/u.test(q) && !/f\s*\(\s*x\s*\)\s*=[^\n]*(?:για|for)\s+x\s*(?:[<>≤≥]|∈)[^\n]*(?:για|for)\s+x\s*(?:[<>≤≥]|∈)/u.test(q) ? f : null;

  if (/LIM|όρι|ορι/u.test(all)) {
    const asked = clauses(q).flatMap((c) => c).filter((s) => s.includes('LIM')), is = asked.length === 1 ? limitIn(asked[0].split('=')[0], fx) : null;
    const infinity = asked.length === 1 && /∞/.test(goes(LIMIT.exec(asked[0])?.[1].replace(/Ω/g, 'x') ?? '')?.node ? '' : LIMIT.exec(asked[0])?.[1] ?? '');
    each((c, _i, l) => {
      if (c.length !== 1 || !c[0].includes('=') || /[<>≠]/.test(c[0])) return null;
      const sides = c[0].split(/=|≈/).map((s) => s.trim());
      if (!sides.some((s) => s.startsWith('LIM')) || /(?:αν|εστω|υποθετ)/.test(l.b.slice(0, 12))) return null;
      const vs = sides.flatMap((s) => { const v = s.includes('LIM') ? limitIn(s, fx) : infinite(s) ?? (numberIn(s) || (numberIn(s) === 0 ? 0 : NaN)); return v === null || Number.isNaN(v) ? [] : [{ v, lim: s.includes('LIM') }]; });
      const L = vs.find((z) => z.lim);
      return L && vs.some((z) => (Number.isFinite(z.v) || Number.isFinite(L.v) ? !close(z.v, L.v, loose(c[0]) ? 0.012 : 1e-6) || Number.isFinite(z.v) !== Number.isFinite(L.v) : z.v !== L.v))
        ? ['Αυτό το όριο δεν έχει αυτή την τιμή. Αν βγαίνει απροσδιόριστη μορφή ($\\frac{0}{0}$, $\\frac{\\infty}{\\infty}$, $\\infty-\\infty$), χρειάζεται πρώτα μετασχηματισμός.', 'This limit does not have this value. If it is an indeterminate form ($\\frac{0}{0}$, $\\frac{\\infty}{\\infty}$, $\\infty-\\infty$), it must be rewritten first.'] : null;
    });
    // «ημx/x → 1 όταν x → +∞».
    for (const l of lines.slice(1)) {
      const m = /(?:^|[:,]\s*|\s(?:το|είναι|ειναι|ότι|οτι)\s+)([^:;,=]*x[^:;,=]*?)\s*(?:→|->)\s*(\S+)\s+(?:όταν|οταν|καθώς|καθως|για|when|as)\s+x\s*(?:→|->)\s*([-+]?(?:∞|[\d.,/]*\d))[.;,]?\s*$/u.exec(l.t), v = m ? limitIn(`LIM«${m[3]}» ${m[1]}`, fx) : null, u = m ? infinite(m[2]) ?? numberIn(m[2]) : NaN;
      if (v !== null && !Number.isNaN(u) && (Number.isFinite(v) && Number.isFinite(u) ? !close(v, u, 0.012) : v !== u)) put(l.i, ['Αυτό το όριο δεν έχει αυτή την τιμή εκεί που τείνει το x. Το $\\lim\\frac{\\sin x}{x}=1$, για παράδειγμα, ισχύει για $x\\to0$· στο άπειρο είναι 0.', 'This limit does not have this value where x tends to. $\\lim\\frac{\\sin x}{x}=1$, for example, holds for $x\\to0$; at infinity it is 0.']);
    }
    // Two limits, and no exercise that says which one is asked.
    const which = lines.filter((l) => /LIM|(?<!\p{L})lim/u.test(l.t)).length > 1 && without([lines[0].t]);
    if (is !== null && !which) for (const l of lines.slice(1)) {
      const m = /(?:το\s+(?:ζητουμενο\s+)?οριο\s+(?:ειναι|ισουται\s+με|βγαινει|κανει)|the\s+limit\s+is)\s*:?\s*([^,;:⇔]+?)\.?\s*$/u.exec(l.b), y = infinity ? /(?<!\p{L})y\s*=\s*(-?[\d./]+)\s+(?:ειναι\s+)?(?:η\s+)?οριζοντια/u.exec(l.b) : null;
      const s = (m ?? y)?.[1].split('=').map((z) => infinite(z.trim()) ?? numberIn(z)) ?? [], v = s.length ? s[s.length - 1] : NaN;
      if (!Number.isNaN(v) && (Number.isFinite(v) || Number.isFinite(is) ? !(Number.isFinite(v) && Number.isFinite(is) && close(v, is, 0.012)) : v !== is)) put(l.i, ['Το όριο που ζητά η άσκηση δεν βγαίνει τόσο. Στο ±∞ ένα πηλίκο πολυωνύμων έχει το όριο του πηλίκου των **μεγιστοβάθμιων όρων**: συγκρίνετε πρώτα τους βαθμούς.', 'The limit the exercise asks for does not come to this. At ±∞ a quotient of polynomials has the limit of the quotient of its **leading terms**: compare the degrees first.']);
    }
  }

  // Θ.Μ.Τ. and Rolle.
  const span = /\[\s*(-?[\d./πe√]+)\s*[,;]\s*(-?[\d./πe√]+)\s*\]/u.exec(q);
  if (fx && span && /θ\.?\s?μ\.?\s?τ|μεσης\s+τιμης|rolle|mean\s+value/.test(b0)) {
    const [a, z] = [numberIn(span[1]), numberIn(span[2])], fa = at(fx, { x: a }), fz = at(fx, { x: z }), k = (fz - fa) / (z - a), d = (x: number) => (at(fx, { x: x + 1e-5 }) - at(fx, { x: x - 1e-5 })) / 2e-5;
    const RULE: Say = ['Το Θ.Μ.Τ. δίνει $f\'(ξ)=\\frac{f(β)-f(α)}{β-α}$. Εδώ δεν βγαίνει αυτή η τιμή.', 'The mean value theorem gives $f\'(ξ)=\\frac{f(b)-f(a)}{b-a}$. It does not give this value here.'];
    if (Number.isFinite(k)) {
      const w: World = new Map([["f'(ξ)", k], ["f'(ξ_0)", k], ["f'(x_0)", k], ...[a, z].map((x): [string, number] => [`f(${+x.toFixed(9)})`, at(fx, { x })])]);
      topic({ worlds: [w], why: () => RULE });
      each((c, _i, l) => {
        if (/απορρ|δεκτ|δεν/.test(l.b) || lines.slice(l.i + 1).some((y) => /απορρ/.test(y.b))) return null;
        const v = c.map((s) => (/^ξ(?:_\d)?\s*=/.test(s) && !/±/.test(s) ? numberIn(s.split('=').pop()!) : NaN));
        return v.every(Number.isFinite) && v.every((x) => Number.isFinite(d(x)) && !close(d(x), k, loose(c.join()) ? 0.03 : 1e-4)) ? ['Για αυτό το ξ δεν ισχύει $f\'(ξ)=\\frac{f(β)-f(α)}{β-α}$. Λύστε ξανά την εξίσωση ως προς ξ.', 'This ξ does not satisfy $f\'(ξ)=\\frac{f(b)-f(a)}{b-a}$. Solve the equation for ξ again.'] : null;
      });
    }
  }

  // Determinants of a 2×2 system.
  if (/(?<!\p{L})D(?!\p{L})/u.test(all) && /συστημα|ορίζουσ|οριζουσ|system/.test(bare(all))) {
    const eqs: Array<[number, number, number]> = [];
    for (const c of [...clauses(q.replace(/\\begin\{cases\}|\\end\{cases\}|[{}]/g, ' | ').replace(/\\\\/g, ' | ')), ...(lines[1]?.t.includes('D') ? [] : (lines[1]?.c ?? []))]) for (const s of c) {
      const [l, r, more] = s.split('=').map((z) => parse(z.trim()));
      if (!l || !r || more !== undefined || [...variablesIn(r, variablesIn(l))].some((v) => !/^[xyψω]$/.test(v))) continue;
      const g = (x: number, y: number) => at(l, { x, y, ψ: y, ω: y }) - at(r, { x, y, ψ: y, ω: y }), o = g(0, 0), [p, u] = [g(1, 0) - o, g(0, 1) - o];
      if (close(g(2, 3), 2 * p + 3 * u + o, 1e-9)) eqs.push([p, u, -o]);
    }
    if (eqs.length === 2) {
      const [[a, b, c], [p, u, r]] = eqs, is: Record<string, number> = { D: a * u - p * b, D_x: c * u - r * b, D_y: a * r - p * c };
      each((c_) => {
        const m = c_.length === 1 ? /^D(?:_?([xyψ]))?\s*=\s*(.+)$/u.exec(c_[0]) : null, v = m ? m[2].replace(/≠.*$/, '').split('=').map(numberIn).filter(Number.isFinite) : [];
        return m && v.length && v.every(Number.isFinite) && v.some((z) => !close(Math.abs(z), Math.abs(is[m[1] ? `D_${m[1] === 'x' ? 'x' : 'y'}` : 'D']), 1e-6))
          ? ['Η ορίζουσα δεν είναι αυτή: $\\begin{vmatrix}α&β\\\\α\'&β\'\\end{vmatrix}=αβ\'-α\'β$, κάθε αριθμός με το πρόσημό του.', 'This is not the determinant: $\\begin{vmatrix}a&b\\\\a\'&b\'\\end{vmatrix}=ab\'-a\'b$, each number with its sign.'] : null;
      });
      if (is.D) {
        const [x, y] = [is.D_x / is.D, is.D_y / is.D], w: World = new Map([['x', x], ['y', y], ['ψ', y], ['D', is.D], ['D_x', is.D_x], ['Dx', is.D_x], ['D_y', is.D_y], ['Dy', is.D_y]]);
        each((c_, i) => (i && c_.length === 1 && /^[xyψ]\s*=/.test(c_[0]) && agrees(c_[0], w)?.ok === false ? ['Οι τύποι είναι $x=\\frac{D_x}{D}$ και $y=\\frac{D_y}{D}$, με την D στον **παρονομαστή**. Οι τιμές αυτές δεν επαληθεύουν το σύστημα.', 'The formulas are $x=\\frac{D_x}{D}$ and $y=\\frac{D_y}{D}$, with D in the **denominator**. These values do not satisfy the system.'] : null));
      }
    }
  }

  // x₁ + x₂ and x₁·x₂ of a quadratic.
  if (/(?<!\p{L})[xρ]_?1(?!\d)/u.test(q) && /ριζ|roots/.test(b0)) {
    const eq = clauses(q).flat().flatMap((s) => { const [l, r, more] = s.split('=').map((z) => parse(z.trim())); return l && r && more === undefined && [...variablesIn(r, variablesIn(l))].join() === 'x' ? [(x: number) => at(l, { x }) - at(r, { x })] : []; });
    if (eq.length === 1) {
      const g = eq[0], c = g(0), a = (g(1) + g(-1)) / 2 - c, b = (g(1) - g(-1)) / 2, D = b * b - 4 * a * c;
      if (a && close(g(3), 9 * a + 3 * b + c, 1e-9)) {
        const roots = D >= 0 ? [(-b - Math.sqrt(D)) / (2 * a), (-b + Math.sqrt(D)) / (2 * a)] : null;
        const w = (x: number[] | null): World => new Map([['S', -b / a], ['P', c / a], ['Ρ', c / a], ...(x ? ['x', 'ρ'].flatMap((z): Array<[string, number]> => [[`${z}_1`, x[0]], [`${z}1`, x[0]], [`${z}_2`, x[1]], [`${z}2`, x[1]]]) : [])]);
        topic({ worlds: roots ? [w(roots), w([...roots].reverse())] : [w(null)], why: (n) => (/^S/.test(n[0]) || !/^[PΡ]/.test(n[0]) && n.length === 2 ? ['Από τους τύπους Vieta είναι $S=x_1+x_2=-\\frac{β}{α}$ και $P=x_1x_2=\\frac{γ}{α}$. Αυτή η σχέση δεν ισχύει για τις ρίζες.', 'By Vieta $S=x_1+x_2=-\\frac{b}{a}$ and $P=x_1x_2=\\frac{c}{a}$. This relation does not hold for the roots.'] : ['Αυτή η σχέση δεν ισχύει για τις ρίζες της εξίσωσης: δείτε ξανά πώς γράφεται με το $S=-\\frac{β}{α}$ και το $P=\\frac{γ}{α}$.', 'This relation does not hold for the roots of the equation: look again at how it is written with $S=-\\frac{b}{a}$ and $P=\\frac{c}{a}$.']) });
      }
    }
  }

  // x = 2κπ + …: none of the equations above holds for it.
  const SOLUTIONS: Say = ['Αυτές οι τιμές δεν επαληθεύουν την εξίσωση. Θυμηθείτε: $\\sin x=\\sin θ$ δίνει $x=2κπ+θ$ ή $x=2κπ+π-θ$, $\\cos x=\\cos θ$ δίνει $x=2κπ±θ$, και $\\tan x=\\tan θ$ δίνει $x=κπ+θ$.', 'These values do not satisfy the equation. Remember: $\\sin x=\\sin θ$ gives $x=2kπ+θ$ or $x=2kπ+π-θ$, $\\cos x=\\cos θ$ gives $x=2kπ±θ$, and $\\tan x=\\tan θ$ gives $x=kπ+θ$.'];
  if (/ημ|συν|εφ|σφ|sin|cos|tan/.test(all) && !/(?:360|180)\s*\*?\s*[κkn]/.test(all)) {
    const eqs: Array<(x: number) => number> = [], own0 = clauses(q).flat().filter((z) => z.split('=').length === 2 && /ημ|συν|εφ|σφ|sin|cos|tan/.test(z)).map((z) => z.split('=').map((y) => parse(y.trim()))), first = own0.length === 1 && own0[0].every((n) => n && [...variablesIn(n)].every((v) => v === 'x')) ? (x: number) => at(own0[0][0]!, { x }) - at(own0[0][1]!, { x }) : null;
    let unread = false;
    for (const l of lines) {
      const cs = l.i ? l.c : clauses(l.t);
      for (const c of cs) for (const s of c) {
        const sides = s.split('=').map((z) => z.trim());
        const family = sides.length >= 2 && !/ημ|συν|εφ|σφ|sin|cos|tan/.test(s) && /π/.test(s) && /(?<!\p{L})[κkn](?!\p{L})|[κkn]π/u.test(s) && /x/.test(sides[0]);
        if (family && eqs.length && !unread && l.i) {
          for (const sign of /±/.test(s) ? ['+', '-'] : ['']) {
            const [p, r] = [sides[0], sides[sides.length - 1]].map((z) => parse(z.replace(/±/g, sign).replace(/[κkn](?=\s*(?:π|$|[-+*/)]))/gu, 'κ')));
            if (!p || !r || [...variablesIn(r, variablesIn(p))].some((v) => !/^[xκ]$/.test(v))) continue;
            let bad = 0, seen = 0, out = 0;
            for (let k = -4; k <= 5; k++) {
              const h = (x: number) => at(p, { x, κ: k }) - at(r, { x, κ: k }), m = h(1) - h(0), x = -h(0) / m;
              if (!Number.isFinite(x) || Math.abs(h(2.5) - (h(0) + 2.5 * m)) > 1e-9) { seen = 0; break; }
              const v = eqs.map((e) => Math.abs(e(x)));
              if (first && own0[0].some((n) => broken(n!, x))) out++;
              if (v.some((z) => !Number.isFinite(z) || z > 1e6)) continue;
              seen++;
              if (v.every((z) => z > 1e-4)) bad++;
            }
            if (seen >= 5 && bad >= 3) put(l.i, SOLUTIONS);
            else if (out === 10 && /λυσ|αρα|επομενως/.test(l.b) && !/αδυνατ|απορρ|δεκτ|περιορισμ|πρεπει/.test(lines.slice(l.i).map((z) => z.b).join(' '))) put(l.i, ['Για αυτές τις τιμές δεν ορίζεται η αρχική εξίσωση (μηδενίζεται παρονομαστής ή δεν υπάρχει η εφαπτομένη). Γράψτε πρώτα τους περιορισμούς.', 'The original equation is not defined for these values (a zero denominator, or no tangent). Write the restrictions first.']);
          }
        } else if (/ημ|συν|εφ|σφ|sin|cos|tan/.test(s) && sides.length > 1 && !/[<>≠∈]/.test(s)) {
          for (const sign of /±/.test(s) ? ['+', '-'] : ['']) {
            const ns = sides.map((z) => parse(z.replace(/±/g, sign)));
            if (!ns.every(Boolean) || ns.some((n) => [...variablesIn(n!)].some((v) => v !== 'x'))) { unread ||= /x/.test(s) && !/^[\p{L}]\s*=/u.test(s); continue; }
            if (!ns.some((n) => variablesIn(n!).size)) continue;
            for (let j = 1; j < ns.length; j++) if (variablesIn(ns[j]!, variablesIn(ns[j - 1]!)).size) eqs.push((x) => at(ns[j - 1]!, { x }) - at(ns[j]!, { x }));
          }
        } else if (/ημ|συν|εφ|σφ|sin|cos|tan/.test(s) && /[<>]/.test(s)) unread = true;
      }
    }
  }

  // «όλες οι λύσεις: x = 2κπ + π/4» for εφx = 1: half of them are missing.
  attempt(() => {
    const eq = clauses(q).filter((c) => c.length === 1 && /ημ|συν|εφ|σφ|sin|cos|tan/.test(c[0]) && c[0].split('=').length === 2 && !/[<>≠∈±]/.test(c[0])).map((c) => c[0].replace(/\(\s*$/, ''));
    const [p, r] = eq.length === 1 ? eq[0].split('=').map((z) => parse(z.trim())) : [null, null];
    if (!p || !r || [...variablesIn(r, variablesIn(p))].join() !== 'x' || /[[(]\s*-?[\dπ][^()[\]]*[,;][^()[\]]*[\])]|διαστημα|<|>|∈/u.test(q.replace(/∈\s*(?:ℝ|R)/g, ''))) return;
    const W = whereOf([{ sides: eq[0].split('=').map((z) => z.trim()), rels: ['='] }], 'x'), roots = W?.edges.filter((x) => W.at(x) && Math.abs(x) < 6.6) ?? [];
    const round = roots.filter((x) => x > 0.01).every((x) => Math.abs(at(p, { x: x - 2 * Math.PI }) - at(r, { x: x - 2 * Math.PI })) < 1e-6);
    const said = lines.slice(1).flatMap((l) => l.c.flatMap((c) => c.filter((s) => /^x\s*=/.test(s) && /π/.test(s) && /(?<!\p{L})[κkn](?!\p{L})|[κkn]π/u.test(s)).map((s) => ({ i: l.i, s }))));
    if (roots.length < 2 || !round || !said.length) return;
    const last = said[said.length - 1].i, alone = lines.slice(1).filter((l) => /(?<!\p{L})x\s*=/u.test(l.t) && !said.some((z) => z.i === l.i) && l.i > said[0].i);
    if (alone.length) return;
    const vals = said.flatMap(({ s }) => (/±/.test(s) ? ['+', '-'] : ['']).flatMap((g) => { const n = parse(s.split('=').pop()!.replace(/±/g, g).replace(/[κkn](?=\s*(?:π|$|[-+*/)]))/gu, 'κ')); if (!n || [...variablesIn(n)].join() !== 'κ') throw new Error('unread'); return Array.from({ length: 41 }, (_z, k) => at(n, { κ: k - 20 })); }));
    if (roots.some((x) => !vals.some((v) => Math.abs(v - x) < 1e-5))) put(last, ['Εδώ λείπουν λύσεις. Θυμηθείτε: $\\sin x=\\sin θ$ δίνει **δύο** οικογένειες, $\\cos x=\\cos θ$ δίνει $x=2κπ±θ$, και η εφαπτομένη έχει περίοδο **π**: $x=κπ+θ$.', 'Solutions are missing here. Remember: $\\sin x=\\sin θ$ gives **two** families, $\\cos x=\\cos θ$ gives $x=2kπ±θ$, and the tangent has period **π**: $x=kπ+θ$.']);
  });

  // y = logx, and then the equation in y.
  for (const l of lines.slice(1)) {
    const m = /(?:θετω|θετουμε|θετοντας|εστω|οπου|let|set)\s+(?:οπου\s+)?([\p{L}])\s*=\s*([^=<>⇔,;]+?)(?=\s*(?:$|[.,;⇔]|\s*[<>]|\s(?:και|με|τοτε|αρα|οποτε)\s))/u.exec(l.b), g = m && m[1] !== 'x' ? parse(m[2]) : null;
    if (!m || !g || [...variablesIn(g)].join() !== 'x') continue;
    const rel = (s: string) => s.split('=').length === 2 && !/[<>≠±]/.test(s);
    const from = [...lines.slice(0, l.i)].reverse().flatMap((z) => [...(z.i ? z.c : clauses(z.t))].reverse()).find((c) => c.length === 1 && rel(c[0]) && (() => { const [p, r] = c[0].split('=').map((z) => parse(z)); return p && r && [...variablesIn(r, variablesIn(p))].join() === 'x' && [0.37, 1.21, 2.9].some((x) => !(Math.abs(at(p, { x }) - at(r, { x })) < 1e-9)); })())?.[0];
    const next = lines.slice(l.i).flatMap((z) => z.c.map((c) => ({ i: z.i, c }))).find(({ c }) => c.length === 1 && rel(c[0]) && (() => { const [p, r] = c[0].split('=').map((z) => parse(z)); return p && r && [...variablesIn(r, variablesIn(p))].join() === m[1]; })());
    if (!from || !next) break;
    const by = new RegExp(`(?<!\\p{L})${m[1]}(?![\\p{L}_])`, 'gu'), to = (s: string) => s.replace(by, `(${m[2]})`), sidesOf = (s: string) => s.split('=').map((z) => z.trim());
    const A = whereOf([{ sides: sidesOf(from), rels: ['='] }], 'x'), B = whereOf([{ sides: sidesOf(to(next.c[0])), rels: ['='] }], 'x');
    if (!A || !B || !A.edges.length) break;
    const D = differ(A, B), v = (s: string, x: number) => { const [p, r] = sidesOf(s).map((z) => parse(z)!); return Math.abs(at(p, { x }) - at(r, { x })); };
    const real = (s: string, x: number | null) => x !== null && Number.isFinite(v(s, x)) && v(s, x) > 1e-5;
    if (real(to(next.c[0]), D.lost) || real(from, D.extra)) put(next.i, ['Με αυτή την αντικατάσταση η εξίσωση δεν γίνεται έτσι: γράψτε πρώτα κάθε όρο με τη νέα μεταβλητή, με τις ιδιότητες δυνάμεων και λογαρίθμων.', 'With this substitution the equation does not become this: first write each term in the new letter, using the rules of powers and logarithms.']);
    break;
  }

  // «f′(x) > 0 για κάθε x ∈ ℝ».
  if (fx) for (const l of lines.slice(1)) {
    const m = /f\s*('?)\s*\(\s*x\s*\)\s*(?:=[^<>]*)?([<>]=?)\s*0\s*(?:,\s*)?(?:για\s+καθε|for\s+(?:all|every)|στο|στο\s+διαστημα)\s*(?:x\s*∈\s*)?(?:(ℝ|r(?!\p{L})|\\mathbb\s*\{?r\}?)|\(\s*(-?[\d./∞]+)\s*[,;]\s*(\+?-?[\d./∞]+)\s*\))/u.exec(l.b.replace(/\\mathbb\s*\{?r\}?/g, 'ℝ'));
    if (!m) continue;
    const e = (s: string | undefined, d: number) => (s === undefined || /∞/.test(s) ? d : numberIn(s)), [a, z] = [e(m[4], -40), e(m[5], 40)];
    let bad = 0;
    for (let k = 1; k < 400; k++) { const x = a + (z - a) * k / 400, h = 1e-5, v = m[1] ? (at(fx, { x: x + h }) - at(fx, { x: x - h })) / (2 * h) : at(fx, { x }); if (Number.isFinite(v) && (m[2][0] === '>' ? v < -1e-3 : v > 1e-3)) bad++; }
    if (bad > 1) put(l.i, ['Αυτό δεν ισχύει σε όλο το διάστημα: η παράσταση αλλάζει πρόσημο. Χρειάζεται πίνακας προσήμων.', 'This does not hold on the whole interval: the expression changes sign. A sign table is needed.']);
  }

  // The definition of parallel and perpendicular, the one in the place of the other.
  for (const l of lines.slice(1)) {
    const par = /\/\/|∥|\\parallel|παραλληλ/.test(l.b), per = /⊥|\\perp|καθετ/.test(l.b);
    if (par === per || /(?:δεν|οχι)\s/.test(l.b)) continue;
    const dot = /(?<!\p{L})(?:α|a|u|\\vec\s*\{?\p{L}\}?|ᾱ)\s*\*\s*(?:β|b|v|\\vec\s*\{?\p{L}\}?)\s*=\s*0(?![.,]?\d)/u.test(l.b), det = /(?:det|οριζουσα)[^=]*=\s*0(?![.,]?\d)/u.test(l.b), prod = /λ_?\p{L}?1?\s*\*\s*λ_?\p{L}?2?\s*=\s*-\s*1/u.test(l.b), eq = /λ_?1\s*=\s*λ_?2(?!\d)/u.test(l.b);
    if (par && (dot || prod)) put(l.i, dot ? ['Το εσωτερικό γινόμενο 0 σημαίνει **κάθετα** διανύσματα. Για παράλληλα μηδενίζεται η ορίζουσά τους.', 'A dot product of 0 means **perpendicular** vectors. For parallel ones their determinant is 0.'] : ['Γινόμενο −1 σημαίνει **κάθετες** ευθείες. Οι παράλληλες έχουν ίσους συντελεστές διεύθυνσης.', 'A product of −1 means **perpendicular** lines. Parallel ones have equal slopes.']);
    if (per && (det && !dot || eq)) put(l.i, det ? ['Ορίζουσα 0 σημαίνει **παράλληλα** διανύσματα. Για κάθετα μηδενίζεται το εσωτερικό τους γινόμενο.', 'A determinant of 0 means **parallel** vectors. For perpendicular ones their dot product is 0.'] : ['Ίσοι συντελεστές διεύθυνσης σημαίνουν **παράλληλες** ευθείες. Στις κάθετες το γινόμενό τους είναι −1.', 'Equal slopes mean **parallel** lines. For perpendicular ones their product is −1.']);
  }

  const g = attempt(() => plane(q));
  if (g) for (const l of lines.slice(1)) {
    // K(−Α/2, −Β/2) = (3, −1).
    const t = l.t.replace(/([\p{Lu}]'?)\s*\((?:[^()=]|\([^()=]*\))*\)\s*=\s*\(\s*(-?[\d./]+)\s*[,;]\s*(-?[\d./]+)\s*\)/gu, '$1($2, $3)');
    // The square completed: the same centre with another radius, or a centre on the other side.
    if (g.circle && l.i && !/(?<!\p{L})(?:εστω|αν|αλλος|νεος|ζητουμενος|C_?[12])(?!\p{L})/u.test(l.b)) for (const c of l.c) if (c.length === 1 && c[0].split('=').length === 2) {
      const e = attempt(() => conic(c[0]));
      if (!e || !close(e.A, e.B, 1e-9) || Math.abs(e.A) < 1e-9) continue;
      const k: Pt = [-e.C / (2 * e.A), -e.D / (2 * e.A)], r2 = k[0] ** 2 + k[1] ** 2 - e.E / e.A, at0 = same(k, g.circle.k);
      if (at0 ? !close(r2, g.circle.r ** 2, 1e-6) : close(Math.abs(k[0]), Math.abs(g.circle.k[0]), 1e-9) && close(Math.abs(k[1]), Math.abs(g.circle.k[1]), 1e-9)) put(l.i, at0 ? ['Αυτή δεν είναι η εξίσωση του ίδιου κύκλου: όποιον αριθμό προσθέτουμε στο ένα μέλος για να συμπληρωθεί τετράγωνο, τον προσθέτουμε και στο άλλο, και ο σταθερός όρος αλλάζει πρόσημο όταν αλλάζει μέλος.', 'This is not the equation of the same circle: a number added to one side to complete a square is added to the other too, and the constant changes sign when it changes side.'] : ['Αυτή δεν είναι η εξίσωση του ίδιου κύκλου: στην $(x-x_0)^2+(y-y_0)^2=ρ^2$ είναι $K(x_0,\\,y_0)$. Ελέγξτε τα πρόσημα.', 'This is not the equation of the same circle: in $(x-x_0)^2+(y-y_0)^2=r^2$ the centre is $K(x_0,\\,y_0)$. Check the signs.']);
    }
    for (const part of t.split(/⇔|;|,\s+(?=\p{L})|\s(?:και|άρα|αρα|οπότε|με)\s/u)) put(l.i, attempt(() => drawn(part, g)));
    if (/καθετ(?:ες|ων)[\s,]/.test(l.b) || /[\p{Lu}]{2}\s*=\s*\(/u.test(l.t)) put(l.i, attempt(() => drawn(t, g)));
  }

  // The tangent of a circle at one of its points, as the answer.
  if (g?.circle && g.points.size === 1 && /εφαπτομεν/.test(b0) && lines.length > 1) {
    const [[x, y]] = [...g.points.values()], { k, r } = g.circle, l = lines[lines.length - 1], c = l.c.length === 1 && l.c[0].length === 1 ? conic(l.c[0][0]) : null;
    if (c && !c.A && !c.B && close(Math.hypot(x - k[0], y - k[1]), r, 1e-9) && (!close(c.C * x + c.D * y + c.E, 0, 1e-6) || !close(Math.abs(c.C * k[0] + c.D * k[1] + c.E) / Math.hypot(c.C, c.D), r, 1e-6)))
      put(l.i, ['Αυτή η ευθεία δεν εφάπτεται στον κύκλο σε αυτό το σημείο: η εφαπτομένη του $x^2+y^2=ρ^2$ στο $A(x_1,\\,y_1)$ είναι $xx_1+yy_1=ρ^2$, κάθετη στην ακτίνα.', 'This line does not touch the circle at that point: the tangent of $x^2+y^2=r^2$ at $A(x_1,\\,y_1)$ is $xx_1+yy_1=r^2$, perpendicular to the radius.']);
  }

  // √(5 − x) = x + 1: the values said to be its solutions do not all satisfy it.
  const own = (read(q.replace(/^.*(?:εξίσωση|εξισωση|equation)\s*:?\s*/u, ''))?.any ?? []).filter((c) => c.sides.length === 2 && c.rels[0] === '=' && /√|sqrt|ln|log|x\s*\)?\s*\/|\/\s*\(?[^)]*x/.test(c.sides.join('=')));
  if (own.length === 1 && !lines.some((l) => l.i && /απορρ|υποψηφ/.test(l.b))) {
    const [p, r] = own[0].sides.map(parse);
    if (p && r && [...variablesIn(r, variablesIn(p))].join() === 'x') for (const l of lines.slice(1)) {
      if (!/(?:εξισωση\s+εχει|δεκτες|δεκτοι|λυσεις\s+(?:της\s+εξισωσης\s+)?ειναι|εχει\s+λυσεις)/.test(l.b) || /(?:δεν|οχι|μονο|πρεπει|ελεγχ)(?!\p{L})/u.test(l.b) || lines.slice(l.i + 1).some((z) => /δεκτ|ελεγχ|επαληθ/.test(z.b))) continue;
      const xs = [...l.t.matchAll(/(?<!\p{L})x(?:_\d)?\s*=\s*(-?[\d./]+)(?![\d\p{L}(*^/])/gu)].map((m) => numberIn(m[1])).filter(Number.isFinite);
      if (xs.some((x) => { const v = at(p, { x }) - at(r, { x }); return !Number.isFinite(v) || Math.abs(v) > 1e-6 * Math.max(1, Math.abs(x)); })) put(l.i, ['Μία από αυτές τις τιμές δεν επαληθεύει την αρχική εξίσωση. Κάντε επαλήθευση και απορρίψτε όποια δεν ταιριάζει.', 'One of these values does not satisfy the original equation. Put them back into it and reject the one that does not fit.']);
    }
  }

  claims({ q, b0, all, lines, fx, put, topic });

  return verdict(check, found, lang);
}

/** The first mistake found is the first wrong line, unless there is one before it. */
function verdict(check: StepCheck, found: Map<number, Say>, lang: Tools['lang']): StepCheck {
  const line = [...found.keys()].sort((x, y) => x - y)[0];
  // Found already, and nothing said of why: then the rule is said.
  if (line !== undefined && check.first === line + 1) {
    const say = found.get(line)![lang === 'el' ? 0 : 1];
    return { ...check, lines: check.lines.map((l) => (l.status === 'wrong' && !l.slip && /δεν έχουν τις ίδιες λύσεις|Δεν έχει τις ίδιες λύσεις|do not have the same solutions|does not have the same solutions/i.test(l.say ?? '') ? { ...l, say } : l)) };
  }
  if (line === undefined || check.first !== null && check.first <= line + 1) return check;
  const k = check.lines.findIndex((l) => l.line === line + 1);
  if (k < 0) return check;
  const say = found.get(line)![lang === 'el' ? 0 : 1];
  const out = check.lines.map((l, j): StepLine => (j === k ? { line: l.line, text: l.text, status: 'wrong', say } : j > k && /^(?:ok|wrong)$/.test(l.status) ? { line: l.line, text: l.text, status: 'follows' } : l));
  return { ...check, lines: out, first: line + 1, end: 'wrong' };
}
