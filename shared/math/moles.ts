import { atomsOf, balance } from '../lab/chem';
import { chains, level, numeral } from './formula';
import type { Say } from './lines';

/**
 * Exercises of chemistry solved from their data: how much there is of each substance before and after a reaction, which
 * one runs out, what is in the vessel at equilibrium, how much heat goes with it. Then every «n(…) = …», «V = …»,
 * «[…] = …» of the student is held against the values that quantity can have in this exercise. A value none of them
 * explains is wrong; which one it should be, the rule that found it says in words.
 */
const SMALL: Record<string, string> = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁺': '+', '⁻': '-' };
/** Rounded, as the exam papers give them. */
export const AR: Record<string, number> = { H: 1, He: 4, Li: 7, Be: 9, B: 11, C: 12, N: 14, O: 16, F: 19, Ne: 20, Na: 23, Mg: 24, Al: 27, Si: 28, P: 31, S: 32, Cl: 35.5, Ar: 40, K: 39, Ca: 40, Cr: 52, Mn: 55, Fe: 56, Co: 59, Ni: 58.7, Cu: 63.5, Zn: 65, Br: 80, Ag: 108, Cd: 112.4, Sn: 118.7, I: 127, Ba: 137, Pt: 195, Au: 197, Hg: 200.6, Pb: 207, A: NaN };
const LOOK: Record<string, string> = { Η: 'H', Ο: 'O', Ν: 'N', Κ: 'K', Α: 'A', Β: 'B', Ι: 'I', Ρ: 'P', Μ: 'M', Τ: 'T', Ζ: 'Z' };
/** Charges become letters of the name, so that Fe²⁺ and Fe³⁺ are two things: Feᵖᵖ, MnO4ⁿ. */
const charge = (d: string, sign: string) => (sign === '+' ? 'ᵖ' : 'ⁿ').repeat(Number(d || 1));
export const CHARGE = /[ᵖⁿ]+$/u;
const WORDS: ReadonlyArray<readonly [RegExp, string]> = ([['αιθ[εέ]ν[ιί](?:ο|ου)|αιθυλ[εέ]ν[ιί](?:ο|ου)', 'C2H4'], ['προπ[εέ]ν[ιί](?:ο|ου)', 'C3H6'], ['μεθ[αά]ν[ιί](?:ο|ου)', 'CH4'], ['αιθ[αά]ν[ιί](?:ο|ου)', 'C2H6'], ['προπ[αά]ν[ιί](?:ο|ου)', 'C3H8'], ['βουτ[αά]ν[ιί](?:ο|ου)', 'C4H10'], ['ακετυλ[εέ]ν[ιί](?:ο|ου)|αιθ[ιί]νι(?:ο|ου)', 'C2H2'], ['μεθαν[οό]λης?', 'CH3OH'], ['αιθαν[οό]λης?', 'C2H5OH'], ['γλυκ[οό]ζης?', 'C6H12O6'], ['αμμων[ιί]ας?', 'NH3'], ['υδρογ[οό]νου?', 'H2'], ['οξυγ[οό]νου?', 'O2'], ['αζ[ωώ]του?', 'N2'], ['χλωρ[ιί]ου?', 'Cl2'], ['βρωμ[ιί]ου?', 'Br2'], ['ουρ[ιί]ας?', 'CO(NH2)2'], ['ζ[αά]χαρης?', 'C12H22O11']] as const).map(([w, x]) => [new RegExp(String.raw`(?<!\p{L}|\d\s?-\s?|[όο]ξιν\p{L}*\s)(?<!(?:διοξε[ιί]δ|μονοξε[ιί]δ|υπεροξε[ιί]δ|[αά]τομα|ατ[οό]μων|ι[οό]ντ\p{L}*)\p{L}*\s(?:του\s)?)(?:${w})(?!\p{L}|\s+οξ)`, 'giu'), x] as const);
const CORE = String.raw`(?:[A-Z][a-z]?\d*|\((?:[A-Z][a-z]?\d*)+\)\d*)+`;
/** A substance or an ion. */
export const SPEC = String.raw`${CORE}[ᵖⁿ]*`;
/** The text with formulas in Latin letters and full-size digits, charges as letters. */
export function typed(t: string): string {
  let s = t.normalize('NFC');
  if (/[\\$]/.test(s)) {
    s = s.replace(/\{,\}/g, ',').replace(/\$/g, ' ').replace(/\\rightleftharpoons/g, '⇌').replace(/\\xi/g, 'ξ').replace(/\\log\s*/g, 'log').replace(/_\{([^{}]*)\}/g, '$1').replace(/_(?=[\p{L}\d])/gu, '').replace(/\^\{([^{}]*)\}/g, '^($1)');
    for (let i = 0; i < 3; i++) s = s.replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '($1)/($2)').replace(/\\sqrt\s*\{([^{}]*)\}/g, '√($1)');
  }
  s = s.replace(/log(?=10)/g, 'log ').replace(/(?<![\p{L}\d.,)])(10)([⁺⁻]?[⁰¹²³⁴-⁹]+)/gu, (_m, a: string, e: string) => `${a}^${[...e].map((c) => (c === '⁻' ? '-' : c === '⁺' ? '' : c.normalize('NFKC'))).join('')}`).replace(/[₀-₉]/g, (c) => c.normalize('NFKC')).replace(/[−–]/g, '-').replace(/[·×⋅]/g, '*').replace(/½/g, '1/2').replace(/(?<=\d),(?=\d)/g, '.');
  s = s.replace(/[ΗΟΝΚΑΒΙΡΜΤΖ](?=[A-Za-z\d()₀-₉]|$|[^\p{L}])/gu, (c) => LOOK[c]);
  const IN = String.raw`(?<=[A-Z][a-z]?\d?|\)\d?)(?<!(?<![A-Za-z])M)`;
  s = s.replace(new RegExp(String.raw`(?<=[A-Za-z)\d])([⁰¹²³⁴-⁹]?)([⁺⁻])(?![⁰¹²³⁴-⁹])`, 'gu'), (_m, d: string, z: string) => charge(SMALL[d] ?? '', SMALL[z])).replace(new RegExp(String.raw`${IN}\^\(?(\d?)([+-])\)?(?!\d)`, 'gu'), (_m, d: string, z: string) => charge(d, z)).replace(new RegExp(String.raw`${IN}\^\(?([+-])(\d)\)?(?![\d.])`, 'gu'), (_m, z: string, d: string) => charge(d, z));
  // Fe2+ and MnO4-, typed on one line: only before a blank or a bracket.
  s = s.replace(/(?<![A-Za-z]|[A-Za-z)]\d)((?:Fe|Mn|Zn|Cu|Ca|Mg|Al|Cr|Sn|Pb|Ni|Co|Ba|S|SO4|CO3|PO4|Cr2O7))(\d)([+-])(?=\s|[)\],.;]|$)/g, (_m, x: string, d: string, z: string) => `${x}${charge(d, z)}`).replace(/(?<![\p{L})]|[A-Za-z)]\d)((?:H|Na|K|Ag|Li|NH4|H3O|OH|Cl|Br|I|F|NO3|MnO4|A|HCO3|HSO4|CH3COO|HCOO|CN))([+-])(?=\s|[)\],.;]|$)/gu, (_m, x: string, z: string) => `${x}${charge('', z)}`);
  s = s.replace(/(?<=[A-Za-z)])_(?=\d)/g, '');
  for (const [re, x] of WORDS) s = s.replace(re, x);
  return s;
}
const fold = (t: string) => t.normalize('NFD').replace(/[\u0300\u0301]/g, '').normalize('NFC').toLowerCase();
export const atoms = (x: string): Record<string, number> | null => { try { const a = atomsOf(x.replace(CHARGE, '')); return Object.keys(a).every((e) => e in AR) ? a : null; } catch { return null; } };
export const near = (a: number, b: number, by = 0.03) => Math.abs(a - b) <= by * Math.max(1e-30, Math.abs(b));
export interface Term { x: string; k: number; s?: string }
export interface Reaction { left: Term[]; right: Term[]; both: boolean; at: number; end: number }
const net = (x: string) => { const m = CHARGE.exec(x)?.[0] ?? ''; return m.startsWith('ᵖ') ? m.length : -m.length; };
/** Equations that balance, atoms and charges. */
export function equations(t: string, loose = false, uneven?: Reaction[]): Reaction[] {
  const PART = String.raw`(?:\d+(?:[./]\d+)?\s*)?${SPEC}(?:\((?:s|g|l|aq)\))?`, SIDE = String.raw`${PART}(?:\s*\+\s*${PART})*`, out: Reaction[] = [];
  const side = (s: string): Term[] | null => { const all = s.split(/\s*\+\s*/).map((z) => new RegExp(String.raw`^\s*(\d+(?:[./]\d+)?)?\s*(${SPEC})(?:\((s|g|l|aq)\))?\s*$`, 'u').exec(z)); return all.every(Boolean) ? all.map((m) => ({ k: m![1] ? m![1].split('/').map(Number).reduce((a, b) => a / b) : 1, x: m![2], s: m![3] })) : null; };
  for (const m of t.matchAll(new RegExp(String.raw`(?<![\p{L}\d\[(])(${SIDE})\s*(→|⟶|->|=>|⇒|⇌|⇄|⇆|<->|<=>)\s*(${SIDE})(?![\p{Ll}\]])`, 'gu'))) {
    const [l, r] = [side(m[1]), side(m[3])], sum: Record<string, number> = {};
    if (!l || !r) continue;
    for (const [s, by] of [[l, 1], [r, -1]] as const) for (const { k, x } of s) { sum.charge = (sum.charge ?? 0) + by * k * net(x); for (const [e, n] of Object.entries(atoms(x) ?? { '?': NaN })) sum[e] = (sum[e] ?? 0) + by * k * n; }
    if (loose && Object.values(sum).some((v) => Math.abs(v) >= 1e-9)) {
      let k: number[] | null = null;
      try { k = [...l, ...r].some((z) => CHARGE.test(z.x)) ? null : balance(l.map((z) => z.x), r.map((z) => z.x)); } catch { k = null; }
      if (k) out.push({ left: l.map((z, i) => ({ ...z, k: k![i] })), right: r.map((z, i) => ({ ...z, k: k![l.length + i] })), both: !/^(?:→|⟶|->|=>|⇒)$/.test(m[2]), at: m.index!, end: m.index! + m[0].length });
    } else if (!Object.values(sum).every((v) => Math.abs(v) < 1e-9)) { if (!/^(?:=>|⇒)$/.test(m[2]) && Object.values(sum).every(Number.isFinite) && !/[+\]]\s*$/.test(t.slice(0, m.index)) && !/^\s*[+(\[]/.test(t.slice(m.index! + m[0].length))) uneven?.push({ left: l, right: r, both: false, at: m.index!, end: m.index! + m[0].length }); } else out.push({ left: l, right: r, both: !/^(?:→|⟶|->|=>|⇒)$/.test(m[2]), at: m.index!, end: m.index! + m[0].length });
  }
  return out;
}
const POLY: Record<string, number> = { HCl: 1, HBr: 1, HI: 1, HNO3: 1, HClO4: 1, H2SO4: 2, H3PO4: 3, CH3COOH: 1, HCOOH: 1, HF: 1, HCN: 1, H2S: 2 }, OHS: Record<string, number> = { NaOH: 1, KOH: 1, LiOH: 1, 'Ca(OH)2': 2, 'Ba(OH)2': 2, 'Mg(OH)2': 2, NH3: 1 };
/** C₃H₈ + 5O₂ → 3CO₂ + 4H₂O, and 2NaOH for H₂SO₄: what the words «πλήρης καύση» and «εξουδετέρωση» fix. */
function meant(q: string, b: string, xs: string[]): Reaction | null {
  const fuel = xs.filter((x) => { const a = atoms(x); return a?.C && a.H && Object.keys(a).every((e) => /^[CHO]$/.test(e)); });
  if (/καυσ|καιγ|καιετ/.test(b) && fuel.length === 1 && !/ατελη|μιγμα|μειγμα/.test(b)) { const a = atoms(fuel[0])!, o = a.C + a.H / 4 - (a.O ?? 0) / 2; return { left: [{ x: fuel[0], k: 1 }, { x: 'O2', k: o }], right: [{ x: 'CO2', k: a.C }, { x: 'H2O', k: a.H / 2 }], both: false, at: q.length, end: q.length }; }
  // Permanganate and dichromate with iron(II) in acid: the electrons fix the ratio.
  const ox = xs.find((x) => /^(?:K?MnO4|K2Cr2O7|Cr2O7)/.test(x)), iron = xs.find((x) => /^Fe(?:SO4|Cl2|ᵖᵖ)$/u.test(x));
  if (ox && iron && xs.length < 4) return { left: [{ x: ox, k: 1 }, { x: iron, k: /Mn/.test(ox) ? 5 : 6 }], right: [], both: false, at: q.length, end: q.length };
  const [a, o] = [xs.filter((x) => POLY[x]), xs.filter((x) => OHS[x])];
  if (/εξουδετερ|ογκομετρ|ισοδυναμ/.test(b) && a.length === 1 && o.length === 1 && a[0] !== 'H3PO4') { const g = POLY[a[0]] === OHS[o[0]] ? POLY[a[0]] : 1; return { left: [{ x: a[0], k: OHS[o[0]] / g }, { x: o[0], k: POLY[a[0]] / g }], right: [], both: false, at: q.length, end: q.length }; }
  return null;
}

const ANION: Record<string, number> = { Cl: 1, Br: 1, I: 1, F: 1, NO3: 1, OH: 1, MnO4: 1, HCO3: 1, HSO4: 1, ClO4: 1, CH3COO: 1, HCOO: 1, CN: 1, A: 1, SO4: 2, CO3: 2, S: 2, SO3: 2, CrO4: 2, Cr2O7: 2, PO4: 3 };
/** CaCl₂ in water: one Ca²⁺ and two Cl⁻. */
export function split(x: string): Array<[string, number]> | null {
  const m = /^(NH4|\(NH4\)|Na|K|Li|Ag|Ca|Mg|Ba|Zn|Cu|Fe|Al|Pb|Mn|Ni|H)(\d?)(?:\(([A-Z][A-Za-z\d]*)\)(\d)|(Cl|Br|I|F|NO3|OH|MnO4|HCO3|HSO4|ClO4|CN|A|SO4|CO3|SO3|S|CrO4|Cr2O7|PO4)(\d?))$/.exec(x) ?? /^()()()()(CH3COO|HCOO)(?:Na|K)$/.exec(x), an = m?.[3] ?? m?.[5];
  if (!m || !an || !(an in ANION)) return null;
  if (!m[1]) return [[/K$/.test(x) ? 'Kᵖ' : 'Naᵖ', 1], [`${an}ⁿ`, 1]];
  const nc = Number(m[2] || 1), na = Number((m[3] ? m[4] : m[6]) || 1), q = ANION[an] * na / nc;
  return Number.isInteger(q) && q > 0 && q < 4 ? [[`${m[1].replace(/[()]/g, '')}${'ᵖ'.repeat(q)}`, nc], [`${an}${'ⁿ'.repeat(ANION[an])}`, na]] : null;
}

/** One thing of the exercise with what is said of it, in mol, g, L and mol/L. */
export interface Dose { x: string; n?: number; m?: number; gas?: number; V?: number; c?: number; at: number; late: boolean }
const N = String.raw`(?<![\d.\p{L}^])(\d+(?:\.\d+)?(?:\s*\*\s*10\^\(?-?\d+\)?)?|10\^\(?-?\d+\)?)`;
const val = (s: string) => numeral(level(s.includes('(') ? s : s.replace(')', '')))?.raw ?? NaN, litres = (v: string, u: string) => val(v) * (/^m/.test(u) ? 1e-3 : 1);
export function doses(q: string): Dose[] {
  const out: Dose[] = [], b = fold(q), eq = /ισορροπι\p{L}*[^.]{0,40}(?:περιεχ|μετρηθηκ|υπαρχ|βρισκ|βρεθηκ|εχουν\s+μειν|εμειν|μεν|εχουμε|ειναι|παραγ|σχηματ)|(?:εχουν?\s+μειν|εχουν?\s+παραχθ|αποκατασταθει\s+η?\s*(?:χημικη\s+)?ισορροπ|βρισκονται\s+σε\s+ισορροπια|ισορροπουν)/u.exec(b), from = eq ? eq.index : Infinity;
  const push = (d: Omit<Dose, 'late'>) => { if (!out.some((z) => z.at === d.at)) out.push({ ...d, late: d.at >= from }); };
  const FILL = String.raw`\s*(?:(?:υδατικού\s+|υδατικου\s+)?(?:διαλύματος|διαλυματος|διάλυμα|διαλυμα|δ\/τος|του|της|αερίου|αεριου|καθαρού|καθαρου|στερεού|στερεου|στερεό|στερεο|καθαρό|καθαρο|αέριο|αεριο|ιόντων|ιοντων|μεταλλικού|μεταλλικου|υγρής|υγρης|ισχυρού|ισχυρου|οξέος|οξεος|ασθενούς|ασθενους|μονοπρωτικού|μονοπρωτικου|βάσης|βασης)\s+){0,4}`;
  // 400 mL HCl 0,5 M, 0,5 M HCl 400 mL, HCl 0,5 M όγκου 400 mL.
  for (const m of q.matchAll(new RegExp(String.raw`${N}\s*(mL|ml|L)${FILL}(${SPEC})\s*,?\s*(?:συγκέντρωσης\s+|συγκεντρωσης\s+|με\s+)?(?:c\w?\s*=\s*)?${N}\s*(?:M(?![\p{L}\d])|mol\/L)`, 'gu'))) if (atoms(m[3])) push({ x: m[3], V: litres(m[1], m[2]), c: val(m[4]), at: m.index! });
  for (const m of q.matchAll(new RegExp(String.raw`${N}\s*(mL|ml|L)${FILL}${N}\s*(?:M(?![\p{L}\d])|mol\/L)\s+(?:σε\s+)?(${SPEC})(?![\p{Ll}])`, 'gu'))) if (atoms(m[4])) push({ x: m[4], V: litres(m[1], m[2]), c: val(m[3]), at: m.index! });
  for (const m of q.matchAll(new RegExp(String.raw`(?<![\p{L}\d\[(])(${SPEC})\s*,?\s*(?:συγκέντρωσης\s+|συγκεντρωσης\s+|με\s+|έχει\s+συγκέντρωση\s+|εχει\s+συγκεντρωση\s+|με\s+συγκέντρωση\s+)?(?:c\w?\s*=\s*)?${N}\s*(?:M(?![\p{L}\d])|mol\/L)(?:\s*(?:όγκου|ογκου|,|και\s+όγκου|με\s+όγκο)\s+(?:V\w?\s*=\s*)?${N}\s*(mL|ml|L))?`, 'gu'))) if (atoms(m[1]) && !out.some((z) => m.index! > z.at && m.index! < z.at + 60 && z.x === m[1] && z.c !== undefined)) push({ x: m[1], c: val(m[2]), ...(m[3] ? { V: litres(m[3], m[4]) } : {}), at: m.index! });
  for (const m of q.matchAll(new RegExp(String.raw`${N}\s*M\s+(${SPEC})(?![\p{Ll}])`, 'gu'))) if (atoms(m[2]) && !out.some((z) => Math.abs(z.at - m.index!) < 40 && z.c !== undefined && z.x === m[2])) push({ x: m[2], c: val(m[1]), at: m.index! });
  // 13 g Zn, 0,6 mol H₂, 2,24 L CO₂.
  for (const m of q.matchAll(new RegExp(String.raw`${N}\s*(mol|kg|mg|g|L|mL|ml)${FILL}(${SPEC})(?![\p{Ll}])`, 'gu'))) {
    if (!atoms(m[3]) || out.some((z) => m.index! >= z.at && m.index! < z.at + 45 && z.x === m[3] && z.V !== undefined)) continue;
    const v = val(m[1]), u = m[2];
    push({ x: m[3], ...(u === 'mol' ? { n: v } : /g$/.test(u) ? { m: v * (u === 'kg' ? 1e3 : u === 'mg' ? 1e-3 : 1) } : /διαλύμ|διαλυμ|διάλυμ|δ\/τος/.test(m[0]) || (POLY[m[3]] || OHS[m[3]]) && !/^\s*\(?(?:σε\s+)?(?:STP|αέρι|αερι)/u.test(q.slice(m.index! + m[0].length)) && m[3] !== 'NH3' ? { V: litres(m[1], u) } : { gas: litres(m[1], u) }), at: m.index! });
  }
  for (const m of q.matchAll(new RegExp(String.raw`(?:n\s*\(\s*(${SPEC})\s*\)\s*=|(?<![\p{L}\d\[(])(${SPEC})\s*[:=])\s*${N}\s*mol(?![\/\p{L}])`, 'gu'))) { const x = m[1] ?? m[2]; if (atoms(x) && !out.some((z) => z.x === x && z.n !== undefined)) push({ x, n: val(m[3]), at: m.index! }); }
  for (const m of q.matchAll(new RegExp(String.raw`\[\s*(${SPEC})\s*\]\s*\w{0,4}\s*=\s*${N}\s*(?:M|mol\/L)`, 'gu'))) if (atoms(m[1])) push({ x: m[1], c: val(m[2]), at: m.index! });
  return out.sort((x, y) => x.at - y.at);
}

/** What a line of the student says: «n(HCl) = 0,5·0,4 = 0,2 mol», «V = 4,48 L», «0,8 mol HI», «[HI] = 0,8 M». */
export interface Said { what: 'n' | 'm' | 'V' | 'c' | 'Kc' | 'q' | 'N' | 'v'; x: string | null; v: number; si: number; sides: string[]; name: string }
export function saidIn(t: string): Said[] {
  t = t.replace(/(\d)\s*mmol(?![\p{L}\/])/gu, '$1*10^-3 mol');
  const out: Said[] = [];
  for (const c of chains(level(t.replace(/\s(?:σε|και|με|στα|στο|για|άρα|αρα|οπότε|οποτε)\s/g, ' ; ').replace(new RegExp(String.raw`(?<=\s(?:mol|g|L|mL|M|άτομα|atoms)\s)(?:${SPEC})(?=$|[\s,;.])`, 'gu'), '')).replace(/(?<=(?:mol|g|L|M))\s+(?=$|[,;.])/g, ''))) {
    const name = c.name.replace(/\s/g, ''), v = numeral(c.sides[c.sides.length - 1]);
    if (!v) continue;
    const m = new RegExp(String.raw`^(n|m|V|c|C|N)(?:\(?(${SPEC})\)?)?(?:αρχ|τελ|ολ|αντ|παρ|ισ|θεωρ|πρ|STP|\d)?'?$`, 'u').exec(name), k = new RegExp(String.raw`^\[(${SPEC})\]\p{L}{0,4}'?$`, 'u').exec(name);
    const what = k ? 'c' : /^Kc$/.test(name) ? 'Kc' : /^(?:q|Q|ΔHq)$/.test(name) ? 'q' : m ? (m[1] === 'C' ? 'c' : m[1]) as Said['what'] : null;
    if (what) out.push({ what, x: k?.[1] ?? (m?.[2] && atoms(m[2]) ? m[2] : null), v: v.raw, si: what === 'V' ? (/^m[lL]$/.test(v.unit) ? v.raw * 1e-3 : /cm/.test(v.unit) ? v.raw * 1e-3 : v.raw) : what === 'm' ? (v.unit === 'kg' ? v.raw * 1e3 : v.raw) : what === 'q' ? (v.unit === 'J' ? v.raw * 1e-3 : v.raw) : v.raw, sides: c.sides.slice(1), name });
  }
  for (const m of t.matchAll(new RegExp(String.raw`${N}\s*mol\s+(?:\p{Ll}{3,}\s+)?(${SPEC})(?![\p{Ll}\d(])`, 'gu'))) if (atoms(m[2])) out.push({ what: 'n', x: m[2], v: val(m[1]), si: val(m[1]), sides: [m[1]], name: '' });
  return out;
}

const COEFF = (a: Term, b: Term): Say => [`Η αναλογία των mol είναι όσο οι **συντελεστές** της εξίσωσης: ${+a.k.toFixed(2)} mol ${show(a.x)} για κάθε ${+b.k.toFixed(2)} mol ${show(b.x)}.`, `The moles go as the **numbers** in the equation: ${+a.k.toFixed(2)} mol ${show(a.x)} for every ${+b.k.toFixed(2)} mol ${show(b.x)}.`];
export const show = (x: string) => x.replace(CHARGE, (m) => `${m.length > 1 ? '⁰¹²³⁴⁵⁶'[m.length] : ''}${m.startsWith('ᵖ') ? '⁺' : '⁻'}`).replace(/\d/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[Number(d)]);
const RUNS: Say = ['Τα δύο αντιδρώντα δεν είναι στην αναλογία της εξίσωσης: πρώτα βρείτε ποιο **τελειώνει** και μετά υπολογίστε με αυτό τα υπόλοιπα.', 'The two reactants are not in the ratio of the equation: first find which one **runs out**, and work out the rest from it.'];
const MOLE: Say = ['Οι σχέσεις είναι $n=\\frac{m}{M_r}$, $n=\\frac{V}{22{,}4}$ (αέριο σε STP) και $c=\\frac{n}{V}$ με τον όγκο σε **λίτρα**. Με τα δεδομένα δεν βγαίνει αυτή η τιμή.', 'The relations are $n=\\frac{m}{M_r}$, $n=\\frac{V}{22.4}$ (gas at STP) and $c=\\frac{n}{V}$ with the volume in **litres**. The data do not give this value.'];
const EQUIL: Say = ['Φτιάξτε πίνακα: αρχικά, αντιδρούν/παράγονται (όσο οι **συντελεστές**) και στην ισορροπία. Στην $K_c$ μπαίνουν **συγκεντρώσεις** στην ισορροπία.', 'Make a table: at first, reacting or forming (as the **numbers** of the equation), and at equilibrium. $K_c$ takes the **concentrations** at equilibrium.'];
const HEAT: Say = ['Η ΔH που δίνεται είναι για τα mol που γράφει η **εξίσωση**: $q=\\frac{n}{\\text{συντελεστής}}|ΔH|$.', 'The given ΔH is for the moles written in the **equation**: $q=\\frac{n}{\\text{coefficient}}|ΔH|$.'];

export function moles(raw: string[]): { bad: Map<number, Say>; good: Set<number> } {
  const bad = new Map<number, Say>(), good = new Set<number>(), ts = raw.map(typed);
  // A second question that changes the solution: only what comes before it.
  const then = /[.;]\s*(?:μετ[αά]|στη\s+συν[εέ]χεια|[εέ]πειτα)\s[^.;]*αραι/iu.exec(ts[0]), q = then ? ts[0].slice(0, then.index) : ts[0], b = fold(q), put = (i: number, s: Say) => { if (!bad.has(i)) bad.set(i, s); };
  const lines = ts.map((t, i) => ({ t, i, p: fold(raw[i]) })).slice(1).filter((l) => !/(?<!\p{L})(?:αν|εστω|δεν|οχι|αντι|λαθος)(?!\p{L})/u.test(l.p));
  if (then) { const k = lines.findIndex((l) => /αραι|μετα|νεα\s/.test(l.p)); if (k >= 0) lines.splice(k); }
  const xs = [...new Set([...q.matchAll(new RegExp(String.raw`(?<![\p{L}\d\[])${SPEC}(?![\p{Ll}])`, 'gu'))].map((m) => m[0]).filter((x) => x !== 'NA' && atoms(x) && (/\d|[A-Z][a-z]?[A-Z]|[ᵖⁿ]/u.test(x) || /^(?:Zn|Fe|Cu|Mg|Al|Na|Ca|Ag|Ni|Pb|Sn|Mn|Cr|Li|Ba|Hg)$/.test(x))))];
  // «1 mol KMnO₄ οξειδώνει 5 mol Fe²⁺» tells a ratio, not how much there is.
  if (!xs.length || /(?<![\d.,])1\s*mol\s+\S+\s+(?:οξειδωνει|αναγει|αντιδρα|δινει|εξουδετερωνει|απαιτει)\s+(?:με\s+)?\d+\s*mol/u.test(b)) return { bad, good };
  const inQ = equations(q), own = lines.flatMap((l) => equations(l.t, true)), code = (r: Reaction) => JSON.stringify([r.left.map((z) => [z.x, z.k / r.left[0].k]), r.right.map((z) => [z.x, z.k / r.left[0].k])]);
  const R = inQ.length === 1 ? inQ[0] : inQ.length ? null : meant(q, b, xs) ?? (own.length && own.every((r) => code(r) === code(own[0])) ? own[0] : null);
  if (inQ.length > 1) return { bad, good };
  const mass: Record<string, number> = {};
  for (const m of q.matchAll(/(?<!\p{L})(?:Ar\s*:?\s*\(?)?([A-Z][a-z]?)\)?\s*[=:]\s*(\d+(?:\.\d+)?)(?![\d.]|\s*(?:g|m|k|M|L|J|°|\*))/gu)) mass[m[1]] = Number(m[2]);
  const said_ = new Map([...q.matchAll(new RegExp(String.raw`Mr\s*\(?\s*(${SPEC})?\s*\)?\s*=\s*(\d+(?:\.\d+)?)`, 'gu'))].map((m) => [m[1] ?? (xs.length === 1 ? xs[0] : ''), Number(m[2])]));
  const Mr = (x: string) => { if (said_.has(x)) return said_.get(x)!; const a = atoms(x); return a ? Object.entries(a).reduce((s, [e, n]) => s + n * (mass[e] ?? AR[e]), 0) : NaN; };
  const inEq = new Set(R ? [...R.left, ...R.right].map((z) => z.x) : []);
  // KMnO₄ of the exercise is the MnO₄⁻ of the equation.
  const ds = doses(q).map((d) => { if (!inEq.size || inEq.has(d.x)) return d; const ion = split(d.x)?.find(([z]) => inEq.has(z)); return ion && d.m === undefined ? { ...d, x: ion[0], salt: d.x, ...(d.n !== undefined ? { n: d.n * ion[1] } : {}), ...(d.c !== undefined ? { c: d.c * ion[1] } : {}) } : d; }), amount = (d: Dose) => d.n ?? (d.m !== undefined ? d.m / Mr(d.x) : d.gas !== undefined ? d.gas / 22.4 : d.c !== undefined && d.V !== undefined ? d.c * d.V : NaN);
  const pct = (re: RegExp) => { const m = re.exec(b); return m ? Number(m[1].replace(',', '.')) / 100 : NaN; };
  const yielded = pct(/αποδοση\p{L}*[^.;\d]{0,25}(\d+(?:[.,]\d+)?)\s*%/u), pure = pct(/(?:καθαροτητ\p{L}*|περιεκτικοτητ\p{L}*)[^.;\d]{0,25}(\d+(?:[.,]\d+)?)\s*%/u);
  // Unknown formulas, mixtures, a gas that is not at STP, several questions with changed data: not solved here.
  if (/αγνωστ|μοριακ\p{L}*\s+τυπ|μιγμα|μειγμα|κραμα|ισομοριακ|ν\s*=|cνh|cvh|\d°?\s*[cκ]\s+και\s+\d+(?:[.,]\d+)?\s*atm/u.test(b)) return { bad, good };

  const can = new Map<string, number[]>(), add = (x: string, ...v: number[]) => can.set(x, [...(can.get(x) ?? []), ...v.filter((z) => Number.isFinite(z))]);
  const vols: number[] = ds.flatMap((d) => (d.V !== undefined ? [d.V] : [])), given = [...q.matchAll(new RegExp(String.raw`${N}\s*(mL|ml|L)(?![\p{L}\d\/])`, 'gu'))].map((m) => litres(m[1], m[2]));
  const nums = [...raw[0].replace(/(?<=\d),(?=\d)/g, '.').matchAll(/\d+(?:\.\d+)?/g)].map((m) => Number(m[0]));
  let solved = false, why: Say = MOLE;
  const checkHeat = (xi: number, d: number, k: Term | null) => { for (const l of lines) for (const s of saidIn(l.t)) if (s.what === 'q' && s.v) { if (![xi, xi * 1e3].some((z) => near(Math.abs(s.v), z * Math.abs(d), 0.02)) && near(Math.abs(s.si), xi * (k?.k ?? 1) * Math.abs(d), 0.02)) put(l.i, HEAT); else if (near(Math.abs(s.si), xi * Math.abs(d), 0.02)) good.add(l.i); } };
  if (ds.some((d) => inEq.has(d.x) && (d.m !== undefined || d.gas !== undefined || d.n !== undefined) && !Number.isFinite(amount(d)))) return { bad, good };
  if (R && !R.both) {
    const have = R.left.map((z) => ({ z, d: ds.filter((d) => d.x === z.x) })), made = R.right.map((z) => ({ z, d: ds.filter((d) => d.x === z.x) }));
    const single = [...have, ...made].every((h) => h.d.length <= 1), start = have.filter((h) => h.d.length === 1 && Number.isFinite(amount(h.d[0]))).map((h) => ({ ...h.z, n: amount(h.d[0]) * (Number.isFinite(pure) && h.d[0].m !== undefined ? pure : 1) })), ends = made.filter((h) => h.d.length === 1 && Number.isFinite(amount(h.d[0]))).map((h) => ({ ...h.z, n: amount(h.d[0]) }));
    if (single && start.length + ends.length && !(start.length && ends.length && !/αποδοσ/.test(b))) {
      const xi = start.length ? Math.min(...start.map((z) => z.n / z.k)) : ends[0].n / ends[0].k, y = Number.isFinite(yielded) ? [1, yielded, 1 / yielded] : [1], rich = start.length > 1 && !near(Math.max(...start.map((z) => z.n / z.k)), xi, 0.01);
      for (const z of [...R.left, ...R.right]) for (const f of y) add(z.x, z.k * xi * f);
      for (const z of start) { add(z.x, z.n, ...(Number.isFinite(pure) ? [z.n / pure] : [])); for (const f of y) add(z.x, z.n - z.k * xi * f); for (const o of R.left) if (o.x !== z.x) add(o.x, z.n * o.k / z.k); }
      for (const z of ends) { add(z.x, z.n); }
      if (start.length && ends.length) for (const o of [...R.left, ...R.right]) add(o.x, o.k * ends[0].n / ends[0].k);
      solved = true;
      const base = start.sort((u, v) => u.n / u.k - v.n / v.k)[0] ?? ends[0], other = [...R.left, ...R.right].find((z) => z.x !== base.x && z.k !== base.k) ?? base;
      why = rich ? RUNS : COEFF(other, base);
      if (rich) for (const l of lines) if (/αντιδρουν\s+(?:και\s+τα\s+δυο\s+)?(?:πληρως|ολα)|πληρη\p{L}*\s+αντιδραση|στοιχειομετρικ\p{L}*\s+(?:αναλογ|ποσοτ)|κανενα\s+(?:αντιδρων\s+)?(?:σε\s+)?περισσ/u.test(l.p)) put(l.i, RUNS);
      // ΔH of the equation as it is written.
      const dH = /ΔH[^=\d]{0,6}=\s*([-+]?\s*\d+(?:\.\d+)?)\s*kJ(?!\s*\/\s*mol\s+[A-Z])/u.exec(q);
      if (dH && !rich && !/σχηματισμ|ΔHf/u.test(q)) checkHeat(xi, Number(dH[1].replace(/\s/g, '')), base);
    }
  } else if (!R && xs.length === 1 && ds.length <= 2 && ds.every((d) => d.x === xs[0]) && !/αραι|προσθετ|προστιθ|αναμ|εξατμ|πυκν|ka|kb|ph|αντιδρ|διαβιβ|επιδρ/.test(b)) {
    const x = xs[0], d = ds.find((z) => Number.isFinite(amount(z))), other = ds.find((z) => z !== d);
    if (d && !other) { add(x, amount(d)); solved = true; if (given.length === 1 && d.V === undefined && d.gas === undefined) vols.push(given[0]); }
  }
  // Two solutions of the same substance put together.
  if (!R && xs.length === 1 && ds.length === 2 && /αναμ|αναμιγν|προσθετ|προστιθ/.test(b) && !/νερο|αραι|εξατμ/.test(b) && ds.every((d) => d.c !== undefined && d.V !== undefined && d.x === xs[0]) && given.length === 2) {
    const [n1, n2] = ds.map(amount), V = ds[0].V! + ds[1].V!, all = (n1 + n2) / V;
    add(xs[0], n1, n2, n1 + n2); solved = true;
    for (const l of lines) for (const s of saidIn(l.t)) if (s.what === 'c' && s.v > 0 && s.sides.length > 1) { if ([all, ds[0].c!, ds[1].c!, n1 / V, n2 / V].some((v) => near(v, s.v))) good.add(l.i); else put(l.i, ['Οι συγκεντρώσεις δεν προστίθενται ούτε βγάζουμε μέσο όρο. Προστίθενται τα **mol**: $c=\\frac{c_1V_1+c_2V_2}{V_1+V_2}$.', 'Concentrations are neither added nor averaged. The **moles** are added: $c=\\frac{c_1V_1+c_2V_2}{V_1+V_2}$.']); }
  }
  if (R?.both) {
    const V = given.length === 1 ? given[0] : given.length ? NaN : 1, terms = [...R.left.map((z) => ({ ...z, s_: -1 })), ...R.right.map((z) => ({ ...z, s_: 1 }))], early = ds.filter((d) => !d.late), late = ds.filter((d) => d.late), n_ = (d: Dose) => (d.c !== undefined && d.V === undefined ? d.c * V : amount(d));
    const once = (list: Dose[]) => new Set(list.map((d) => d.x)).size === list.length && list.every((d) => terms.some((z) => z.x === d.x) && Number.isFinite(n_(d)));
    const q2 = /(?:προσθετ|προστιθ|αφαιρ|μεταβαλλ|διπλασιαζ|αυξησ|νεα\s+(?:χημικη\s+)?ισορροπ|ανοιγ|συνδε)/.test(b), of = (list: Dose[], x: string) => { const d = list.find((z) => z.x === x); return d ? n_(d) : NaN; };
    let end: Map<string, number> | null = null;
    if (!q2 && Number.isFinite(V) && once(early) && once(late)) {
      if (late.length === terms.length && !early.length) end = new Map(late.map((d) => [d.x, n_(d)]));
      else if (early.length && R.left.every((z) => early.some((d) => d.x === z.x))) {
        const first = (x: string) => of(early, x) || 0, l = late[0] ? terms.find((z) => z.x === late[0].x)! : null, most = Math.min(...R.left.map((z) => first(z.x) / z.k)), xi = l ? (n_(late[0]) - first(l.x)) / (l.s_ * l.k) : Number.isFinite(yielded) ? yielded * most : NaN;
        if (l && l.s_ > 0 && !first(l.x)) for (const u of lines) if (/θεωρητικ|πληρ|100\s*%/.test(u.p)) for (const s of saidIn(u.t)) if (s.what === 'n' && s.x === l.x && s.v > l.k * most * 1.03) put(u.i, RUNS);
        if (xi > 0 && xi <= most * 1.0001) { end = new Map(terms.map((z) => [z.x, first(z.x) + z.s_ * z.k * xi])); for (const z of terms) add(z.x, first(z.x), z.k * xi, ...(Number.isFinite(yielded) ? [z.k * most] : [])); }
      }
    }
    if (end) {
      solved = true; why = EQUIL;
      const wet = terms.filter((z) => z.s !== 's' && z.s !== 'l'), Kc = wet.reduce((s, z) => s * (end!.get(z.x)! / V) ** (z.s_ * z.k), 1), conc = new Map(terms.map((z) => [z.x, [...(can.get(z.x) ?? []), end!.get(z.x)!].map((v) => v / V)]));
      for (const z of terms) add(z.x, end.get(z.x)!);
      vols.push(V);
      for (const l of lines) for (const s of saidIn(l.t)) {
        if (s.what === 'c' && s.x && conc.has(s.x) && !conc.get(s.x)!.some((v) => near(v, s.v))) put(l.i, EQUIL);
        if (s.what === 'Kc') { const v = s.sides.map((z) => numeral(z)?.raw ?? NaN).filter(Number.isFinite); if (v.length && Kc > 0 && v.every((z) => !near(z, Kc, 0.04))) put(l.i, EQUIL); else if (v.length && v.every((z) => near(z, Kc, 0.04))) good.add(l.i); }
      }
    }
  }
  if (!solved) return { bad, good };
  const masses = [...can].flatMap(([x, v]) => v.map((n) => n * Mr(x))), ns = [...can.values()].flat(), easy = [22.4, 22.71, 1000, 100, 5, 20, 6.02, 6.022, 10, 23, 1, 2, 3, 4, 0.5];
  /** Every number of the work comes from the exercise or from what it leads to. */
  const ours = (s: Said) => s.sides.slice(0, Math.max(1, s.sides.length - 1)).flatMap((z) => [...z.matchAll(/(?<![\p{L}\d.^_(-])\d+(?:\.\d+)?/gu)].map((m) => Number(m[0]))).every((n) => [...nums, ...easy, ...ns, ...masses, ...given, ...given.map((v) => v * 1e3), ...xs.map(Mr), ...[...can.keys()].map(Mr)].some((v) => near(n, v, 0.02) || near(n, v / 1000, 0.02))) || s.sides.length === 1;
  const w = new RegExp(String.raw`(${SPEC})[^.;\d]{0,20}(\d+(?:\.\d+)?)\s*%\s*(?:w\/v|κ\/ο|β\/ο)`, 'u').exec(q), wv: [string, number] | null = w && can.has(w[1]) ? [w[1], Number(w[2])] : null;
  const ratio = /(?<!\p{L})(?:για\s+καθε|ανα|αναλογια|δινουν|δινει|αντιδρουν\s+με|αντιδρα\s+με|απαιτουν|στα\s+\d|τα\s+\d|το\s+1|1\s*mol)(?!\p{L})/u;
  for (const l of lines) {
    const all = saidIn(l.t).map((s) => { const ion = s.x && !can.has(s.x) ? split(s.x)?.find(([z, k]) => k === 1 && can.has(z)) : null; return ion ? { ...s, x: ion[0] } : s; });
    let fine = 0;
    for (const s of all) {
      if (!(s.v > 0)) continue;
      if (s.what === 'n') {
        const set = s.x ? can.get(s.x) : null;
        if (s.x && !s.name && ratio.test(l.p)) continue;
        if (set?.length) { if (set.some((v) => near(v, s.v))) fine++; else if (ours(s)) put(l.i, why === MOLE || s.sides.some((z) => /22\.4/.test(z)) ? MOLE : R?.both ? EQUIL : why); }
        else if (!s.x && ns.some((v) => near(v, s.v))) fine++;
        else if (!s.x && ns.length && can.size === 1 && ours(s)) put(l.i, MOLE);
      } else if (s.what === 'm' && s.x && can.has(s.x)) { if (can.get(s.x)!.some((n) => near(n * Mr(s.x!), s.si))) fine++; else if (ours(s) && s.sides.length > 1) put(l.i, ['Η μάζα είναι $m=n\\cdot M_r$, με το $M_r$ **όλου** του τύπου και τα mol αυτής της ουσίας.', 'The mass is $m=n\\cdot M_r$, with the $M_r$ of the **whole** formula and the moles of this substance.']); }
      else if (s.what === 'V' && !given.some((v) => near(v, s.si)) && !vols.some((v) => near(v, s.si))) {
        const cs = ds.flatMap((d) => (d.c ? [d.c] : [])), set = [...(s.x && can.has(s.x) ? can.get(s.x)! : ns).flatMap((n) => [n * 22.4, n * 22.71, n * 22.4 * 5, n * 22.4 * 1000, ...cs.map((c) => n / c), ...cs.map((c) => n / c * 1e3), ...(wv ? [n * Mr(s.x ?? wv[0]) / wv[1] * 0.1, n * Mr(s.x ?? wv[0]) / wv[1] * 100] : [])]), given.reduce((u, v) => u + v, 0)];
        if (set.some((v) => near(v, s.si))) fine++; else if (/22\.4/.test(s.sides.join(' ')) && ours(s)) put(l.i, MOLE);
      } else if (s.what === 'c' && !R?.both && !s.x && can.size === 1 && vols.length === 1) { if ([ns[0] / vols[0]].some((v) => near(v, s.v))) fine++; else if (ours(s)) put(l.i, MOLE); }
      else if (s.what === 'c' && R && !R.both && s.x && can.has(s.x)) { const Vs = [...given, given.reduce((u, v) => u + v, 0)]; if (can.get(s.x)!.some((n) => Vs.some((v) => near(n / v, s.v))) || ds.some((d) => d.c && near(d.c, s.v))) fine++; else if (ours(s)) put(l.i, why); }
    }
    // c = n/V where only one solution has no concentration of its own.
    if (R && !R.both && !bad.has(l.i)) { const blank = ds.filter((d) => d.V !== undefined && d.c === undefined && can.has(d.x)); if (blank.length === 1) for (const s of all) if (s.what === 'c' && !s.x) { if (can.get(blank[0].x)!.some((n) => near(n / blank[0].V!, s.v))) fine++; else if (!ds.some((d) => d.c && near(d.c, s.v)) && ours(s)) put(l.i, why); } }
    // Atoms in all: as many in each molecule as its small number says.
    const count = /(?:άτομα|ατομα|αριθμός\s+ατόμων|αριθμος\s+ατομων)\s+(?:του\s+)?([A-Z][a-z]?(?!\p{L})|οξυγ|υδρογ|άνθρ|ανθρ|αζ)/u.exec(l.t), el = count?.[1] ? { οξυγ: 'O', υδρογ: 'H', άνθρ: 'C', ανθρ: 'C', αζ: 'N' }[count[1]] ?? count[1] : null;
    if (count && el && xs.length === 1) { const k = atoms(xs[0])?.[el], last = [...l.t.replace(/[⁰¹²³⁴-⁹]+/g, (z) => `^${[...z].map((d) => SMALL[d]).join('')}`).matchAll(/=\s*(\d+(?:\.\d+)?)\s*\*\s*10\^\(?(\d+)/g)].pop(), v = last ? Number(last[1]) * 10 ** Number(last[2]) : 0; if (k && v) { if (ns.some((n) => near(v, n * k * 6.022e23, 0.02))) fine++; else if (ns.some((n) => near(v, n * 6.022e23, 0.02))) put(l.i, [`Κάθε μόριο ${show(xs[0])} έχει **${k}** άτομα ${el}: πολλαπλασιάστε και με το ${k}.`, `Each molecule of ${show(xs[0])} has **${k}** atoms of ${el}: multiply by ${k} too.`]); } }
    // The number in front of O₂ in a combustion.
    const o2 = R && R.at === q.length ? R.left.find((z) => z.x === 'O2') : null, k = /συντελεστ\p{L}*\s+(?:του\s+)?O2\s*(?:=|είναι|ειναι|:)\s*(\d+(?:[./]\d+)?)/u.exec(l.t);
    if (o2 && k && !near(k[1].split('/').map(Number).reduce((u, v) => u / v), o2.k, 1e-6)) put(l.i, [`Μετρήστε ξανά τα άτομα του O: κάθε CO₂ έχει **2**. Ο συντελεστής του O₂ είναι ${o2.k}.`, `Count the O atoms again: each CO₂ has **2**. The number in front of O₂ is ${o2.k}.`]);
    if (all.length && fine === all.filter((s) => s.v > 0).length && !bad.has(l.i)) good.add(l.i);
  }
  return { bad, good };
}
