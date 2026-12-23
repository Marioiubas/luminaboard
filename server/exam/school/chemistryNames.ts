/** Masses, shells, formulas and names, worked out by rules. For the chemistry of Α΄ Λυκείου. */
import { atomsOf } from '../../../shared/lab/chem';
import { gcd, nt } from '../kit';

const A_R: Record<string, number> = { H: 1, He: 4, C: 12, N: 14, O: 16, Na: 23, Mg: 24, Al: 27, P: 31, S: 32, Cl: 35.5, K: 39, Ca: 40 };
export const MM = (f: string): number => Object.entries(atomsOf(f)).reduce((m, [el, k]) => m + A_R[el] * k, 0);
/** «Δίνονται A_r: H 1, O 16.» for the elements of some formulas. */
export const ar = (...fs: string[]): string => `$A_r$: ${[...new Set(fs.flatMap((f) => Object.keys(atomsOf(f))))].map((el) => `${el} $${nt(A_R[el])}$`).join(', ')}`;

/** Electrons in each shell, for the first twenty elements. */
export const shells = (z: number): number[] => {
  const out: number[] = [];
  for (const most of [2, 8, 8, 8]) if (z > 0) { out.push(Math.min(most, z)); z -= most; }
  return out;
};

/** `adj`: with its ending -ο or -ος; `alt`: the other name, before a genitive. */
export interface Anion { f: string; q: number; adj?: [string, string]; alt?: string }
export interface Cation { f: string; q: number; name: string; of: string; male?: boolean; roman?: string }
export const CATIONS: Cation[] = [
  { f: 'Na', q: 1, name: 'νάτριο', of: 'νατρίου' }, { f: 'K', q: 1, name: 'κάλιο', of: 'καλίου' }, { f: 'NH4', q: 1, name: 'αμμώνιο', of: 'αμμωνίου' },
  { f: 'Ca', q: 2, name: 'ασβέστιο', of: 'ασβεστίου' }, { f: 'Mg', q: 2, name: 'μαγνήσιο', of: 'μαγνησίου' }, { f: 'Ba', q: 2, name: 'βάριο', of: 'βαρίου' },
  { f: 'Al', q: 3, name: 'αργίλιο', of: 'αργιλίου' }, { f: 'Zn', q: 2, name: 'ψευδάργυρος', of: 'ψευδαργύρου', male: true }, { f: 'Ag', q: 1, name: 'άργυρος', of: 'αργύρου', male: true },
  { f: 'Fe', q: 2, name: 'σίδηρος', of: 'σιδήρου', male: true, roman: 'II' }, { f: 'Fe', q: 3, name: 'σίδηρος', of: 'σιδήρου', male: true, roman: 'III' }, { f: 'Cu', q: 2, name: 'χαλκός', of: 'χαλκού', male: true, roman: 'II' },
];
export const ANIONS: Anion[] = [
  { f: 'Cl', q: 1, adj: ['χλωριούχο', 'χλωριούχος'], alt: 'χλωρίδιο' }, { f: 'Br', q: 1, adj: ['βρωμιούχο', 'βρωμιούχος'], alt: 'βρωμίδιο' }, { f: 'S', q: 2, adj: ['θειούχο', 'θειούχος'], alt: 'σουλφίδιο' },
  { f: 'NO3', q: 1, adj: ['νιτρικό', 'νιτρικός'] }, { f: 'SO4', q: 2, adj: ['θειικό', 'θειικός'] }, { f: 'CO3', q: 2, adj: ['ανθρακικό', 'ανθρακικός'] }, { f: 'PO4', q: 3, adj: ['φωσφορικό', 'φωσφορικός'] },
  { f: 'OH', q: 1, alt: 'υδροξείδιο' }, { f: 'O', q: 2, alt: 'οξείδιο' },
];
/** Pairs that do not make a compound one can put in a bottle. */
const NO = new Set(['Al CO3', 'Al S', 'Fe3 CO3', 'Fe3 S', 'Cu CO3', 'Ag OH', 'NH4 OH', 'NH4 O']);
export const exists = (c: Cation, a: Anion): boolean => !NO.has(`${c.f} ${a.f}`) && !NO.has(`${c.f}${c.q} ${a.f}`);

const many = (f: string, k: number) => (k === 1 ? f : `${/[A-Z].*[A-Z]|\d/.test(f) ? `(${f})` : f}${k}`);
export const formulaOf = (c: Cation, a: Anion): string => { const g = gcd(c.q, a.q); return many(c.f, a.q / g) + many(a.f, c.q / g); };
/** The name of the book first, then what else is right. */
export const nameOf = (c: Cation, a: Anion): string[] => {
  const n = c.roman ? ` (${c.roman})` : '';
  return [...(a.adj ? [`${a.adj[c.male ? 1 : 0]} ${c.name}${n}`] : []), ...(a.alt ? [`${a.alt} του ${c.of}${n}`] : [])];
};
/** Acids and oxides of non-metals. */
export const OTHER_NAMES: Array<[string, string[]]> = [
  ['HNO3', ['νιτρικό οξύ']], ['H2SO4', ['θειικό οξύ']], ['H3PO4', ['φωσφορικό οξύ']], ['HCl', ['υδροχλώριο', 'υδροχλωρικό οξύ', 'χλωριούχο υδρογόνο']], ['HBr', ['υδροβρώμιο', 'υδροβρωμικό οξύ', 'βρωμιούχο υδρογόνο']], ['H2S', ['υδρόθειο', 'θειούχο υδρογόνο']],
  ['CO', ['μονοξείδιο του άνθρακα']], ['CO2', ['διοξείδιο του άνθρακα']], ['SO2', ['διοξείδιο του θείου']], ['SO3', ['τριοξείδιο του θείου']], ['N2O5', ['πεντοξείδιο του αζώτου', 'πεντοξείδιο του διαζώτου']],
];
