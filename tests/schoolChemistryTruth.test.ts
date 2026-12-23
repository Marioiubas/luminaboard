/**
 * Are the answers of the bank «Χημεία Α΄» true? The formulas and the masses are read from the question and everything is
 * counted again: atoms one by one, reactions by trying whole numbers, charges by their sum, gases from one known state
 * (1 mol, 300 K, 24,6 L, 1 atm), solutions by what is in the bottle. In the questions with a choice every option is worked out.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sameChem } from '../shared/exam/chemWords';
import { readNumber, unitsAsked } from '../shared/exam/answers';
import { Rand } from '../server/exam/kit';
import { CHEMISTRY_A, CHEMISTRY_A_REASONS } from '../server/exam/school/chemistryA';
import type { Reason } from '../server/exam/school/science';
import { math, near, nums, scan, solveAgain, type Checker } from './secondWay';

type Atoms = Record<string, number>;
/** `\mathrm{Al_{2}(SO_{4})_{3}}` → Al2(SO4)3 */
const flat = (tex: string) => tex.replace(/\\mathrm|[{}_]/g, '').replace(/\^[\d+-]+$/, '');
const formulas = (s: string) => math(s).filter((m) => /^\\mathrm\{[^ ]*$/.test(m)).map(flat);
function count(f: string): Atoms {
  const out: Atoms = {};
  // Opens the brackets first: (SO4)3 → SO4SO4SO4.
  for (let old = ''; old !== f;) { old = f; f = f.replace(/\(([^()]*)\)(\d*)/, (_m, x: string, k: string) => x.repeat(Number(k || 1))); }
  for (const [, el, k] of f.matchAll(/([A-Z][a-z]?)(\d*)/g)) out[el] = (out[el] ?? 0) + Number(k || 1);
  return out;
}
/** The A_r given in the question. */
const given = (s: string): Atoms => Object.fromEntries([...s.slice(s.indexOf('$A_r$:')).matchAll(/([A-Z][a-z]?) \$([\d{},]+)\$/g)].map((m) => [m[1], Number(m[2].replace('{,}', '.'))]));
const mass = (f: string, a: Atoms) => Object.entries(count(f)).reduce((m, [el, k]) => { assert.ok(a[el], `A_r of ${el}`); return m + a[el] * k; }, 0);
const sideOf = (s: string) => s.split(' + ').map((x) => { const m = /^(\d*)(.*)$/.exec(x.trim())!; return { k: Number(m[1] || 1), f: flat(m[2]) }; });
const eqOf = (tex: string) => tex.split(' \\rightarrow ').map(sideOf);
const equations = (s: string) => math(s).filter((m) => m.includes('\\rightarrow'));
const tally = (side: Array<{ k: number; f: string }>) => { const t: Atoms = {}; for (const { k, f } of side) for (const [el, n] of Object.entries(count(f))) t[el] = (t[el] ?? 0) + k * n; return t; };
const holds = (l: Atoms, r: Atoms) => [...new Set([...Object.keys(l), ...Object.keys(r)])].every((el) => l[el] === r[el]);
/** Tries whole numbers, the smallest sum first. */
function coefficients(tex: string): number[] {
  const [l, r] = eqOf(tex), all = [...l, ...r], n = all.length;
  const at = all.map(({ f }) => count(f)), els = [...new Set(at.flatMap((a) => Object.keys(a)))];
  const go = (k: number[], left: number): number[] | null => {
    if (k.length === n - 1) { const c = [...k, left]; return els.every((el) => c.reduce((s, v, i) => s + (i < l.length ? v : -v) * (at[i][el] ?? 0), 0) === 0) ? c : null; }
    for (let v = 1; v <= left - (n - 1 - k.length); v++) { const c = go([...k, v], left - v); if (c) return c; }
    return null;
  };
  for (let total = n; total < 30; total++) { const c = go([], total); if (c) return c; }
  throw new Error(`not balanced: ${tex}`);
}
/** Oxidation numbers of the others are known: the one that is left makes the sum. */
const FIXED: Atoms = { H: 1, O: -2, Na: 1, K: 1, Ca: 2, Mg: 2, Al: 3, Zn: 2, Ag: 1 };
const oxidation = (f: string, el: string, charge = 0) => { const a = count(f); if (Object.keys(a).length === 1) return charge / a[el]; const rest = Object.entries(a).filter(([x]) => x !== el).reduce((s, [x, k]) => { const v = FIXED[x] ?? { Cl: -1 }[x as 'Cl']; assert.ok(v, `${x} in ${f}`); return s + v! * k; }, 0); return (charge - rest) / a[el]; };

/** Fills the shells one electron at a time: no more than eight outside. */
function shells(z: number): number[] { const most = [2, 8, 8, 8], s: number[] = []; let i = 0; for (let e = 0; e < z; e++) { if ((s[i] ?? 0) === most[i]) i++; s[i] = (s[i] ?? 0) + 1; } return s; }
const noble = [2, 10, 18];
/** What an atom gives (+) or takes (−) to look like a noble gas. */
const charge = (z: number) => { const n = noble.reduce((b, x) => (Math.abs(x - z) < Math.abs(b - z) ? x : b)); return z - n; };
/** Smallest numbers of ions with sum zero. */
const joined = (zx: number, zy: number) => { for (let n = 2; n < 9; n++) for (let i = 1; i < n; i++) if (i * charge(zx) + (n - i) * charge(zy) === 0) return `X${i > 1 ? i : ''}Y${n - i > 1 ? n - i : ''}`; throw new Error(`${zx} ${zy}`); };
const isotope = (s: string) => [...s.matchAll(/\{\}\^\{(\d+)\}_\{(\d+)\}/g)].map((m) => ({ a: Number(m[1]), z: Number(m[2]) }));
/** From one known state: 1 mol at 300 K in 24,6 L has 1 atm. */
const pressure = (n: number, V: number, T: number) => (n * (24.6 / V) * T) / 300;
const molesIn = (P: number, V: number, T: number) => scan((n) => pressure(n, V, T) - P, 0, 200, 4000)[0];
const says = (...parts: string[]) => (o: string) => parts.every((p) => o.includes(p));

/* ---------- Ions and names ---------- */

const PLUS: Record<string, [number[], string]> = { Na: [[1], 'νάτρι|νατρίου'], K: [[1], 'κάλιο|καλίου'], NH4: [[1], 'αμμώνιο|αμμωνίου'], Ca: [[2], 'ασβέστιο|ασβεστίου'], Mg: [[2], 'μαγνήσιο|μαγνησίου'], Ba: [[2], 'βάριο|βαρίου'], Al: [[3], 'αργίλιο|αργιλίου'], Zn: [[2], 'ψευδάργυρο|ψευδαργύρου'], Ag: [[1], '(?<!δ)άργυρο|(?<!δ)αργύρου'], Fe: [[2, 3], 'σίδηρο|σιδήρου'], Cu: [[2], 'χαλκό|χαλκού'] };
const MINUS: Record<string, [number, string]> = { Cl: [1, 'χλωριούχ|χλωρίδιο'], Br: [1, 'βρωμιούχ|βρωμίδιο'], S: [2, 'θειούχ|σουλφίδιο'], NO3: [1, 'νιτρικ'], SO4: [2, 'θειικ'], CO3: [2, 'ανθρακικ'], PO4: [3, 'φωσφορικ'], OH: [1, 'υδροξείδιο'], O: [2, '(?<!δρ)οξείδιο'] };
const MOLECULES: Record<string, string> = { HNO3: 'νιτρικό οξύ', H2SO4: 'θειικό οξύ', H3PO4: 'φωσφορικό οξύ', HCl: 'υδροχλώριο', HBr: 'υδροβρώμιο', H2S: 'υδρόθειο', CO: 'μονοξείδιο του άνθρακα', CO2: 'διοξείδιο του άνθρακα', SO2: 'διοξείδιο του θείου', SO3: 'τριοξείδιο του θείου', N2O5: 'πεντοξείδιο του αζώτου' };
const ROMAN = ['', 'I', 'II', 'III'];
const part = (f: string, x: string) => new RegExp(`(?:\\(${x}\\)|${x})(\\d*)`).source;
/** Takes the formula apart and looks if the name says the same two ions. */
function named(f: string, name: string): boolean {
  if (MOLECULES[f]) return MOLECULES[f] === name;
  for (const [c, [qs, cn]] of Object.entries(PLUS)) for (const [a, [q, an]] of Object.entries(MINUS)) {
    const m = new RegExp(`^${part(f, c)}${part(f, a)}$`).exec(f);
    if (!m) continue;
    const [i, j] = [Number(m[1] || 1), Number(m[2] || 1)], metal = (j * q) / i;
    if (!qs.includes(metal) || (i > 1 && j > 1 && i === j)) return false;
    return new RegExp(cn).test(name) && new RegExp(an).test(name) && (qs.length > 1 || c === 'Cu' ? name.endsWith(` (${ROMAN[metal]})`) : !name.includes('('));
  }
  return false;
}
const words = (c: Checker, i: number, ok: (want: string, field: string, j: number) => boolean) => {
  const k = c.q.key[i] as { k: string; want: string[][]; chem?: boolean }, fields = c.q.item[i].fields!;
  assert.equal(k.k, 'words'); assert.ok(k.chem); assert.equal(k.want.length, fields.length);
  k.want.forEach((w, j) => w.forEach((x) => { assert.ok(ok(x, fields[j], j), `${c.why(i)}: ${fields[j]} → ${x}`); assert.ok(sameChem(x, w)); }));
  c.done.add(i);
};
const react = (c: Checker, i: number) => c.list(i, coefficients(equations(c.q.ask[i])[0]));
/** Masses, and the numbers of the text before «A_r». */
const read = (c: Checker) => { const s = c.q.stem, a = given(s), f = formulas(s); return { a, f, M: f.map((x) => mass(x, a)), n: nums(s.slice(0, s.indexOf('$A_r$:') < 0 ? undefined : s.indexOf('$A_r$:')).replace(/\$\\mathrm[^$]*\$/g, '').replace(/Δ\d/g, '')) }; };
const ask = (c: Checker, i: number) => nums(c.q.ask[i].replace(/\$\\mathrm[^$]*\$/g, '').replace(/Δ\d/g, ''));

const EXERCISES: Record<string, (c: Checker) => void> = {
  'chA-3-atom': (c) => {
    const [x, y] = isotope(c.q.stem), s = shells(y.z);
    c.list(0, [x.z, x.a - x.z, x.z]); c.list(1, s); c.list(2, [s.length, s[s.length - 1]]);
    c.choice(3, (o) => o.startsWith('ιοντική') && formulas(o)[0] === joined(x.z, y.z));
  },
  'chA-3-names': (c) => {
    words(c, 0, (w, field) => named(w, field)); words(c, 1, (w, field, j) => (j >= 0 && named(formulas(field)[0], w)) || ['υδροχλωρικό οξύ', 'χλωριούχο υδρογόνο', 'υδροβρωμικό οξύ', 'βρωμιούχο υδρογόνο', 'θειούχο υδρογόνο', 'πεντοξείδιο του διαζώτου'].includes(w));
    for (const i of [2, 3]) {
      const m = /του ([A-Z][a-z]?) στο/.exec(c.q.ask[i])!, tex = math(c.q.ask[i])[0], q = /\^\{?(\d*)([+-])\}?$/.exec(tex);
      c.num(i, oxidation(flat(tex.replace(/\^\{?\d*[+-]\}?$/, '')), m[1], q ? Number(q[1] || 1) * (q[2] === '+' ? 1 : -1) : 0));
    }
  },
  'chA-3-reactions': (c) => {
    react(c, 0); react(c, 2); react(c, 4);
    const [free, other] = formulas(c.q.ask[1]);
    c.choice(1, (o) => Object.keys(count(free)).length === 1 && Object.keys(count(other)).length > 1 && o === 'απλής αντικατάστασης');
    // The salt: the metal of the base with what is left of the acid, sum of charges zero.
    const [acid, base] = formulas(c.q.ask[3]), H = count(acid).H, rest = acid.replace(/^H\d*/, ''), metal = /^[A-Z][a-z]?/.exec(base)![0], OH = count(base).H;
    words(c, 3, (w) => { const m = new RegExp(`^${metal}(\\d*)${part(w, rest)}$`).exec(w); return !!m && Number(m[1] || 1) * OH === Number(m[2] || 1) * H && named(w, w) === false; });
  },
  'chA-3-oxides': (c) => {
    // Two units of the acid or base, without all their hydrogen as water, over the common divisor.
    words(c, 0, (w, field) => { const a = count(formulas(field)[0]), o = count(w), el = Object.keys(a).find((x) => x !== 'H' && x !== 'O')!; return !o.H && o[el] / o.O === (2 * a[el]) / (2 * a.O - a.H) && (o[el] % 2 !== 0 || o.O % 2 !== 0); });
    react(c, 1); react(c, 2); c.choice(3, (o) => o.includes('SO_{2}') && o.includes('N'));
  },
  'chA-3-mole': (c) => { const { M: [M], n: [m] } = read(c); c.num(0, M); c.num(1, m / M); c.num(2, (m / M) * 22.4); c.num(3, ask(c, 3)[0] * M); },
  'chA-3-blend': (c) => { const { M: [A, B], n: [a, b] } = read(c); c.num(0, a / A); c.num(1, b / B); c.num(2, 22.4 * (a / A + b / B)); c.num(3, (a + b) / (a / A + b / B)); },
  'chA-3-gas': (c) => {
    const { M: [M], n: [V, m, t] } = read(c), n = m / M, T = t + 273;
    c.num(0, n); c.num(1, pressure(n, V, T)); c.num(2, m / V); c.num(3, scan((x) => pressure(n, V, x) - ask(c, 3)[0], 1, 3000)[0] - 273);
  },
  'chA-3-solution': (c) => { const { M: [M], n: [m, w, d] } = read(c), V = (m + w) / d; c.num(0, (m / (m + w)) * 100); c.num(1, V); c.num(2, (m / V) * 100); c.num(3, m / M / (V / 1000)); },
  'chA-3-dilute': (c) => { const { M: [M], n: [V, m] } = read(c), n = m / M, V2 = V + ask(c, 1)[0], part2 = ask(c, 2)[0]; c.num(0, n / (V / 1000)); c.num(1, n / (V2 / 1000)); c.num(2, (n * part2) / V2 / (part2 / 1000)); c.num(3, (m * part2) / V2); },
  'chA-3-wine': (c) => { const [V, p, d] = nums(c.q.stem), a = (V * p) / 100; c.num(0, a); c.num(1, a * d); c.num(2, ((a * d) / V) * 100); c.num(3, scan((x) => (100 * a) / (V + x) - ask(c, 3)[0], 0, 9000, 9000)[0]); },
  'chA-3-soluble': (c) => { const [hot, , , cold, , , w] = nums(c.q.stem), in1 = (hot * w) / 100, in2 = (cold * w) / 100; c.num(0, in1); c.num(1, (100 * in1) / (in1 + w)); c.num(2, in1 - in2); c.choice(3, (o) => o === (in2 < in1 ? 'ακόρεστο' : 'κορεσμένο')); },
  'chA-3-natural': (c) => { const [z, a, p, b, q] = nums(c.q.stem); near(p + q, 100, c.q.stem); c.list(0, [a - z, b - z]); let s = 0; for (let i = 0; i < 100; i++) s += i < p ? a : b; c.num(1, s / 100); c.num(2, (ask(c, 2)[0] * s) / 100); c.choice(3, says('ίδια χημική')); },
  'chA-4-mix': (c) => { const { M: [M], n: [V1, c1, V2, c2] } = read(c), n = c1 * (V1 / 1000) + c2 * (V2 / 1000), V = V1 + V2; c.num(0, n); c.num(1, n / (V / 1000)); c.num(2, ((n * M) / V) * 100); c.num(3, scan((x) => (1000 * n) / (V + x) - ask(c, 3)[0], 0, 9000, 9000)[0]); },
  'chA-4-ammonia': (c) => { const { M: [M], n: k } = read(c), n = k[0] / 22.4, V = k[k.length - 1], [take, end] = ask(c, 3); c.num(0, n * M); c.num(1, n / (V / 1000)); c.num(2, ((n * M) / V) * 100); c.num(3, (n * take) / V / (end / 1000)); },
  'chA-4-unknown': (c) => { const { a, n: [m, V, t, P] } = read(c), n = molesIn(P, V, t + 273), M = m / n; c.num(0, n); c.num(1, M); c.choice(2, (o) => Math.abs(mass(formulas(o)[0], a) - M) < 1e-6); c.num(3, M / 22.4); },
  'chA-4-leak': (c) => { const { M: [M], n: [V, t, P, P2] } = read(c), T = t + 273, a = molesIn(P, V, T), b = molesIn(P2, V, T); c.num(0, a); c.num(1, b); c.num(2, (a - b) * M); c.num(3, pressure(b, V, ask(c, 3)[0] + 273)); },
  'chA-4-two-gases': (c) => { const { M: [A, B], n: [V, t, P, m] } = read(c), T = t + 273, n = molesIn(P, V, T), x = scan((y) => y * A + (n - y) * B - m, 0, n)[0]; c.num(0, n); c.num(1, x); c.num(2, (n - x) * B); c.num(3, pressure(x, V, T)); },
  'chA-4-bottle': (c) => { const { M: [M], n: [p, d] } = read(c), g1 = d * 1000 * (p / 100), k = ask(c, 3); c.num(0, d * 1000); c.num(1, g1); c.num(2, g1 / M); c.num(3, scan((v) => ((g1 / M) * v) / k[0] - k[1], 0, k[0])[0]); },
  'chA-4-evaporate': (c) => { const { M: [M], n: [V, c1, gone] } = read(c), n = (V / 1000) * c1, W = (V - gone) / 1000; c.num(0, n * M); c.num(1, n / W); c.num(2, (n * M) / (W * 10)); c.num(3, (n + ask(c, 3)[0] / M) / W); },
  'chA-4-ions': (c) => {
    const q = [...c.q.stem.matchAll(/\^\{?(\d*)([+-])\}?\$/g)].map((m) => Number(m[1] || 1)), [e, a, b] = nums(c.q.stem.replace(/\$\\mathrm[^$]*\$/g, '')), zx = e + q[0], zy = e - q[1], f = joined(zx, zy);
    c.list(0, [zx, zy]); c.list(1, shells(zx)); words(c, 2, (w) => w === f); c.num(3, ask(c, 3)[0] * mass(f, { X: a, Y: b }));
  },
  'chA-4-balloon': (c) => { const { M: [M], n: [V, P, t] } = read(c), n = molesIn(P, V, t + 273), [P2, t2] = ask(c, 2); c.num(0, n); c.num(1, n * M); const V2 = scan((v) => P2 * v - pressure(n, 1, t2 + 273), 1, 20000, 20000)[0]; c.num(2, V2); c.choice(3, (o) => o === (V2 > V ? 'μικραίνει' : 'μεγαλώνει')); },
};

/* ---------- Every option worked out ---------- */

const ACID_PLACE = ['K', 'Ca', 'Na', 'Mg', 'Al', 'Zn', 'Fe', 'Pb', 'H', 'Cu', 'Ag'];
/** Falls as a solid: by the rules of the book. */
const solid = (f: string) => /^Ag(Cl|Br|I)$|^(Ba|Ca|Pb)SO4$/.test(f) || (/OH/.test(f) && !/^(Na|K|NH4|Ca|Ba)\(?OH/.test(f)) || (/CO3|^[A-Z][a-z]?\d?S\d?$/.test(f) && !/^(Na|K|\(?NH4)/.test(f));
const ionsOf = (f: string) => { for (const c of [...Object.keys(PLUS), 'Pb', 'H']) for (const a of Object.keys(MINUS)) { const m = new RegExp(`^${part(f, c)}${part(f, a)}$`).exec(f); if (m) return { c, a, q: (Number(m[2] || 1) * MINUS[a][0]) / Number(m[1] || 1) }; } throw new Error(f); };
const salt = (c: string, q: number, a: string) => { for (let i = 1; i < 4; i++) for (let j = 1; j < 4; j++) if (i * q === j * MINUS[a][0]) { const w = (x: string, k: number) => (k === 1 ? x : count(x)[x] ? `${x}${k}` : `(${x})${k}`); return w(c, i) + w(a, j); } throw new Error(c + a); };
/** Both change partners: a solid, a gas or water must appear. */
const swaps = (f: string, g: string) => { const [x, y] = [ionsOf(f), ionsOf(g)], made = [salt(x.c, x.q, y.a), salt(y.c, y.q, x.a)]; return made.some((m) => solid(m) || ['H2S', 'H2CO3', 'NH4OH', 'HOH'].includes(m)); };
const oxAll = (f: string): Record<string, number> => { const a = count(f), els = Object.keys(a); if (els.length === 1) return { [els[0]]: 0 }; const i = f === 'H2O' ? null : ionsOf(f), out: Record<string, number> = {}; if (!i) return { H: 1, O: -2 }; for (const el of els) out[el] = el === i.c ? i.q : el === 'O' ? -2 : el === 'H' ? 1 : i.a === el ? -MINUS[i.a][0] : (2 * count(i.a).O - MINUS[i.a][0]) / count(i.a)[el]; return out; };
const changes = (tex: string) => { const [l, r] = eqOf(tex).map((s) => s.map((x) => oxAll(x.f))); return l.some((x) => Object.entries(x).some(([el, v]) => r.some((y) => el in y && y[el] !== v))); };
const share = (o: string, unit: string): number => { const t = o.replace(/\$/g, ''), m = /^\\frac\{.*\}\{(\d+)\}$/.exec(t); if (m) return 1 / Number(m[1]); assert.ok(t.endsWith(unit), t); return Number(t.slice(0, -unit.length).replace('{,}', '.') || 1); };

type Want = number | ((o: string) => boolean);
const REASONS: Record<string, (ask: string, n: number[], opts: string[]) => Want> = {
  harmful: () => says('λανθασμένος'),
  density: (_a, [k, m]) => 1 / (k / m),
  moon: (_a, [m]) => m,
  isotopes: (_a, [p1, n1, p2, n2, p3, n3]) => { const all = [['Α', p1, p1 + n1], ['Β', p2, p2 + n2], ['Γ', p3, p3 + n3]] as Array<[string, number, number]>; return (o) => { const two = all.filter(([x]) => o.includes(`το ${x}`)); return two[0][1] === two[1][1] && two[0][2] !== two[1][2]; }; },
  'ion-neutrons': (a) => { const m = /\^\{?(\d*)([+-])\}?\$/.exec(a)!, [e, A] = nums(a.replace(/\$\\mathrm[^$]*\$/, '')); return A - (e + Number(m[1] || 1) * (m[2] === '+' ? 1 : -1)); },
  saturated: (_a, [, s, , m, w]) => { const most = (s * w) / 100; return (o) => o === (m < most ? 'ακόρεστο' : m > most ? 'κορεσμένο, με στερεό που δεν διαλύθηκε' : 'κορεσμένο, χωρίς στερεό που δεν διαλύθηκε'); },
  sugar: (_a, [m, w]) => (100 * m) / (m + w),
  'which-shells': (_a, [z]) => (o) => nums(o).join() === shells(z).join(),
  outer: (_a, [k]) => { for (let z = 1; ; z++) { const s = shells(z); if (s.length === 3 && s[2] === k) return z; } },
  below: (_a, [z]) => { const s = shells(z); for (let y = z + 1; ; y++) { const t = shells(y); if (t.length === s.length + 1 && t[t.length - 1] === s[s.length - 1]) return y; } },
  alike: (_a, z) => { const last = z.map((x) => shells(x).at(-1)); return (o) => { const [i, j] = ['Α', 'Β', 'Γ'].map((x, k) => (o.includes(`το ${x}`) ? k : -1)).filter((k) => k >= 0); return last[i] === last[j]; }; },
  bond: (_a, [x, y]) => (o) => o.startsWith('ιοντική') && formulas(o)[0] === joined(x, y),
  // More shells: larger; as many shells, more protons: smaller.
  size: () => (o) => { const z = [...o.matchAll(/_\{(\d+)\}/g)].map((m) => Number(m[1])); return z.every((x, i) => i === 0 || shells(z[i - 1]).length > shells(x).length || (shells(z[i - 1]).length === shells(x).length && z[i - 1] < x)); },
  conducts: () => says('όταν έχει λιώσει, όχι όμως ως στερεό'),
  'highest-ox': (a, _n, opts) => { const el = /\(([A-Z][a-z]?)\)/.exec(a)![1], v = (o: string) => { const f = formulas(o)[0]; return oxidation(f, el); }, top = Math.max(...opts.map(v)); return (o) => v(o) === top; },
  'same-metal': (a) => { const ox = count(formulas(a)[0]), q = (2 * ox.O) / ox.M, [an, z] = a.includes('θειικό') ? ['SO4', 2] : a.includes('νιτρικό') ? ['NO3', 1] : a.includes('ανθρακικό') ? ['CO3', 2] : ['PO4', 3]; return (o) => { const m = new RegExp(`^M(\\d*)${part('', String(an))}$`).exec(formulas(o)[0])!; return Number(m[1] || 1) * q === Number(m[2] || 1) * Number(z); }; },
  anhydride: (a) => { const f = formulas(a)[0], el = Object.keys(count(f)).find((x) => x !== 'H' && x !== 'O')!; return (o) => oxidation(formulas(o)[0], el) === (2 * count(f).O - count(f).H) / count(f)[el]; },
  'oxide-with': (a) => { const base = /OH/.test(formulas(a)[0]); return (o) => { const el = Object.keys(count(formulas(o)[0])).find((x) => x !== 'O')!; return base === ['C', 'S', 'N', 'P'].includes(el); }; },
  'takes-place': () => (o) => { const [m, s] = formulas(o); return ACID_PLACE.indexOf(m) < ACID_PLACE.indexOf(/^[A-Z][a-z]?/.exec(s)![0]); },
  'no-double': () => (o) => { const [f, g2] = formulas(o); return !swaps(f, g2); },
  redox: () => (o) => { const tex = math(o)[0], [l, r] = eqOf(tex); assert.ok(holds(tally(l), tally(r)), tex); return changes(tex); },
  rain: (_a, [v]) => (o) => o.startsWith(v < 5.6 ? 'είναι όξινη' : 'δεν χαρακτηρίζεται'),
  antacid: () => (o) => 'C' in count(formulas(o)[0]),
  'most-molecules': (a, _n, opts) => { const A = given(a), m = Math.min(...opts.map((o) => mass(formulas(o)[0], A))); return (o) => mass(formulas(o)[0], A) === m; },
  'equal-volumes': (a) => { const [f, g2] = formulas(a), A = given(a), k = mass(f, A) / mass(g2, A); return (o) => (o.startsWith('ίση') ? 1 : o.startsWith('το') ? 1 / nums(o)[1] : nums(o)[0]) === k; },
  atoms: (a, [n]) => { const k = Object.values(count(formulas(a)[0])).reduce((s, x) => s + x, 0); return (o) => share(o, 'N_A') === n * k; },
  'both-change': (a) => { const t = { Δι: 2, Τρι: 3, Τετρα: 4 }[/(Δι|Τρι|Τετρα)πλασιάζουμε/.exec(a)![1] as 'Δι'], v = a.includes('υποδιπλασιάζουμε') ? 0.5 : a.includes(' τετραπλασιάζουμε') ? 4 : 2; return (o) => Math.abs(share(o, 'P') - pressure(1, 24.6 * v, 300 * t)) < 1e-9; },
  celsius: (_a, [s, t]) => says(['', '', 'διπλασ', 'τριπλασ', 'τετραπλασ'][Math.round(pressure(1, 5, t + 273) / pressure(1, 5, s + 273))]),
  'heavier-gas': (a, _n, opts) => { const A = given(a), m = Math.max(...opts.map((o) => mass(formulas(o)[0], A))); return (o) => mass(formulas(o)[0], A) === m; },
  dilute: (_a, [v, k]) => scan((x) => v / (v + x) - 1 / k, 0.1, 2000, 4000)[0],
  between: (_a, [a, b]) => (o) => nums(o)[0] > a && nums(o)[0] < b,
  'percent-to-molar': (a, [p]) => (p * 10) / mass(formulas(a)[0], given(a)),
};
const checkReason = (q: Reason) => {
  const solve = REASONS[q.id];
  assert.ok(solve, `${q.id} has no second solution`);
  for (let seed = 1; seed <= 40; seed++) {
    const w = q.make(new Rand(seed * 53)), want = solve(w.ask, nums(w.ask.replace(/\$\\mathrm[^$]*\$/g, '')), w.options), why = `${q.id} ${seed}: ${w.ask}`;
    const value = (o: string) => { const m = /^\$\\frac\{(\d+)\}\{(\d+)\}\$$/.exec(o); return m ? Number(m[1]) / Number(m[2]) : nums(o)[0]; };
    const agree = w.options.map((o) => (typeof want === 'number' ? Math.abs(value(o) - want) < 1e-6 * Math.max(1, Math.abs(want)) : want(o)));
    assert.deepEqual(agree, w.options.map((_, i) => i === 0), `${why} — ${typeof want === 'number' ? want : ''} ${w.options.join(' | ')}`);
    assert.equal(w.criteria.reduce((s, c) => s + c[1], 0), 8, why);
    for (const tex of equations(w.how)) { const [l, r] = eqOf(tex); assert.ok(holds(tally(l), tally(r)), `${why}: ${tex}`); }
  }
};

for (const m of [...CHEMISTRY_A['3'], ...CHEMISTRY_A['4']]) test(`Χημεία Α΄: ${m.id}, counted again`, () => solveAgain({ 2: [m], 3: [], 4: [] }, EXERCISES));
for (const q of CHEMISTRY_A_REASONS) test(`Χημεία Α΄: ${q.id}, every option worked out`, () => checkReason(q));

test('formulas and names as students type them', () => {
  for (const [said, want] of [['Fe2O3', 'Fe2O3'], ['Fe₂O₃', 'Fe2O3'], ['Fe_2O_3', 'Fe2O3'], ['ΝΗ4ΝΟ3', 'NH4NO3'], [' Ca(OH)2 ', 'Ca(OH)2'], ['χλωριούχος σίδηρος(ΙΙΙ)', 'χλωριούχος σίδηρος (III)'], ['Χλωριουχο νατριο', 'χλωριούχο νάτριο'], ['οξείδιο σιδήρου (iii)', 'οξείδιο του σιδήρου (III)']]) assert.ok(sameChem(said, [want]), said);
  for (const [said, want] of [['CO', 'Co'], ['Fe3O2', 'Fe2O3'], ['CaOH2', 'Ca(OH)2'], ['', 'NaCl'], ['θειούχο νάτριο', 'θειικό νάτριο'], ['χλωριούχος σίδηρος (II)', 'χλωριούχος σίδηρος (III)'], ['χλωρικό νάτριο', 'χλωριούχο νάτριο']]) assert.ok(!sameChem(said, [want]), said);
});

test('the same unit in other words', () => {
  const read = (said: string, unit: string, ask = 'Ποια είναι η συγκέντρωση;') => readNumber(said, unitsAsked({ ask, unit }));
  for (const said of ['0,5 M', '0,5M', '0,5 Μ', '0,5 mol/L', '0.5 mol/l', '0,5']) assert.equal(read(said, 'M'), 0.5, said);
  assert.equal(read('0,5 mol', 'M'), null);
  assert.equal(read('20% w/w', '%', 'Ποια είναι η περιεκτικότητα (% w/w);'), 20);
  assert.equal(read('20% w/v', '%', 'Ποια είναι η περιεκτικότητα (% w/w);'), null);
  assert.equal(read('11,2 λίτρα', 'L'), 11.2);
  assert.equal(read('40 γραμμάρια', 'g'), 40);
});
