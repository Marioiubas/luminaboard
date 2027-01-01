import type { DiagramParam, DiagramPrim } from './types';
import { BLUE, GREEN, GREY, ORANGE, PURPLE, RED, SLATE, equals, line, number, rad, say, short, texWidth, type Label, type Lang } from './exactKit';
import { conicParams, conicTitle, describeConic, layoutConic, sanitizeConic, setConicParam, type ConicSpec } from './conics';
import { describeField, fieldParams, fieldTitle, layoutField, sanitizeField, type FieldSpec } from './fieldLines';
import { describeStats, layoutStats, sanitizeStats, setStatsParam, statsParams, statsTitle, type StatsSpec } from './stats';
import { describeNodes, layoutNodes, nodesTitle, sanitizeNodes, type NodesSpec } from './nodes';
import { describeProgramChart, layoutProgramChart, programChartTitle, sanitizeProgramChart, type ProgramChartSpec } from './programChart';
import { describeModel, layoutModel, modelParams, modelTitle, sanitizeModel, setModelParam, type ModelSpec } from './models';
import { describeFigure, figureParams, figureTitle, layoutFigure, sanitizeFigure, setFigureParam, type FigureSpec } from './figures';
import { describeRefraction, layoutRefraction, refractionParams, refractionTitle, sanitizeRefraction, type RefractionSpec } from './refraction';
import { describeMirror, layoutMirror, mirrorParams, mirrorTitle, sanitizeMirror, type MirrorSpec } from './mirror';
import { circularParams, circularTitle, describeCircular, describePulley, layoutCircular, layoutPulley, pulleyParams, pulleyTitle, sanitizeCircular, sanitizePulley, type CircularSpec, type PulleySpec } from './motions';
import { describeTriangle, layoutTriangle, sanitizeTriangle, setTriangleParam, triangleParams, triangleTitle, type TriangleSpec } from './triangleLines';
import { describeLens, layoutLens, lensParams, lensTitle, sanitizeLens, type LensSpec } from './lens';
import { describeTree, layoutTree, sanitizeTree, setTreeParam, treeParams, treeTitle, type ChanceTreeSpec } from './chanceTree';

/**
 * Drawings that have one right form, worked out here and never by the AI: an atom with its shells, a
 * molecule from its name, two vectors with their sum (or one with its components), the
 * trigonometric circle, the conics, a lens or mirror with its rays, a tree of probabilities, a triangle with its circles and lines, a body on a circle, two bodies on a pulley, light that is refracted, the field of charges, the figures of geometry, the eye, a prism, a standing wave, a market and a capacitor. What can be a number is a slider, so the class sees what follows from it.
 */

export interface AtomSpec {
  type: 'atom';
  title?: string;
  /** One to three atoms side by side; `charge` is that of an ion (Na⁺: 1, Cl⁻: −1). */
  atoms: Array<{ z: number; charge?: number }>;
}

export interface VectorsSpec {
  type: 'vectors';
  title?: string;
  /** `sum`: a and b with their resultant. `parts`: a with its two components. */
  mode: 'sum' | 'parts';
  a: number;
  b: number;
  /** Degrees between the two, or between a and the horizontal. */
  angle: number;
  /** What they are: forces (F, N), velocities (υ, m/s) or plain vectors. */
  of: 'force' | 'velocity' | 'vector';
}

export interface UnitCircleSpec {
  type: 'unitcircle';
  title?: string;
  /** Degrees, 0–360. */
  angle: number;
}

export type Bond = 1 | 2 | 3;
/** What hangs from a carbon of the chain: OH, O (double bond), Cl, or a chain of `n` carbons (CH3, CH2CH3). */
export type Group = 'OH' | 'O' | 'F' | 'Cl' | 'Br' | 'I' | 'methyl' | 'ethyl';

export interface MoleculeSpec {
  type: 'molecule';
  title?: string;
  /** A small molecule by its formula («H2O»), with the pairs of electrons… */
  small?: string;
  /** …or a chain of carbons: `bonds[i]` joins carbon i with i + 1. */
  chain?: { n: number; bonds: Bond[]; groups: Array<{ at: number; group: Group }> };
  /** Every atom and bond, not CH₃−CH₂−…. */
  full?: boolean;
}

export type ExactSpec = AtomSpec | VectorsSpec | UnitCircleSpec | MoleculeSpec | ConicSpec | LensSpec | ChanceTreeSpec | TriangleSpec | MirrorSpec | CircularSpec | PulleySpec | RefractionSpec | FieldSpec | FigureSpec | ModelSpec | StatsSpec | NodesSpec | ProgramChartSpec;
export const EXACT_TYPES = ['atom', 'vectors', 'unitcircle', 'molecule', 'conic', 'lens', 'tree', 'triangle', 'mirror', 'circular', 'pulley', 'refraction', 'field', 'figure', 'model', 'stats', 'nodes', 'programchart'] as const satisfies ReadonlyArray<ExactSpec['type']>;
export const isExact = (s: { type: string }): s is ExactSpec => (EXACT_TYPES as readonly string[]).includes(s.type);

type Obj = Record<string, unknown>;

// ---------------------------------------------------------------- elements

/** Symbol, Greek and English name, mass number of the most common isotope. Z is the place in the list. */
export const ATOMS: ReadonlyArray<readonly [string, string, string, number]> = [
  ['H', 'Υδρογόνο', 'Hydrogen', 1], ['He', 'Ήλιο', 'Helium', 4], ['Li', 'Λίθιο', 'Lithium', 7], ['Be', 'Βηρύλλιο', 'Beryllium', 9],
  ['B', 'Βόριο', 'Boron', 11], ['C', 'Άνθρακας', 'Carbon', 12], ['N', 'Άζωτο', 'Nitrogen', 14], ['O', 'Οξυγόνο', 'Oxygen', 16],
  ['F', 'Φθόριο', 'Fluorine', 19], ['Ne', 'Νέο', 'Neon', 20], ['Na', 'Νάτριο', 'Sodium', 23], ['Mg', 'Μαγνήσιο', 'Magnesium', 24],
  ['Al', 'Αργίλιο', 'Aluminium', 27], ['Si', 'Πυρίτιο', 'Silicon', 28], ['P', 'Φωσφόρος', 'Phosphorus', 31], ['S', 'Θείο', 'Sulfur', 32],
  ['Cl', 'Χλώριο', 'Chlorine', 35], ['Ar', 'Αργό', 'Argon', 40], ['K', 'Κάλιο', 'Potassium', 39], ['Ca', 'Ασβέστιο', 'Calcium', 40],
  ['Sc', 'Σκάνδιο', 'Scandium', 45], ['Ti', 'Τιτάνιο', 'Titanium', 48], ['V', 'Βανάδιο', 'Vanadium', 51], ['Cr', 'Χρώμιο', 'Chromium', 52],
  ['Mn', 'Μαγγάνιο', 'Manganese', 55], ['Fe', 'Σίδηρος', 'Iron', 56], ['Co', 'Κοβάλτιο', 'Cobalt', 59], ['Ni', 'Νικέλιο', 'Nickel', 58],
  ['Cu', 'Χαλκός', 'Copper', 63], ['Zn', 'Ψευδάργυρος', 'Zinc', 64], ['Ga', 'Γάλλιο', 'Gallium', 69], ['Ge', 'Γερμάνιο', 'Germanium', 74],
  ['As', 'Αρσενικό', 'Arsenic', 75], ['Se', 'Σελήνιο', 'Selenium', 80], ['Br', 'Βρώμιο', 'Bromine', 79], ['Kr', 'Κρυπτό', 'Krypton', 84],
];

/** Electrons in K, L, M, N of the neutral atom, for Z up to 36. */
export function shellsOf(z: number): number[] {
  if (z <= 2) return [z];
  if (z <= 10) return [2, z - 2];
  if (z <= 18) return [2, 8, z - 10];
  if (z <= 20) return [2, 8, 8, z - 18];
  if (z > 30) return [2, 8, 18, z - 28];
  // Chromium and copper keep one electron outside.
  const outer = z === 24 || z === 29 ? 1 : 2;
  return [2, 8, z - 10 - outer, outer];
}

/** The ion an element makes by itself; null where there is more than one, or none. */
export function commonCharge(z: number): number | null {
  const found: Record<number, number> = { 1: 1, 3: 1, 11: 1, 19: 1, 4: 2, 12: 2, 20: 2, 13: 3, 30: 2, 9: -1, 17: -1, 35: -1, 8: -2, 16: -2, 7: -3 };
  return found[z] ?? null;
}

/** An ion loses its outermost electrons first, and fills the shell it already has. */
export function ionShells(z: number, charge: number): number[] {
  const out = shellsOf(z);
  for (let left = charge; left > 0 && out.length; left--) {
    out[out.length - 1]--;
    if (!out[out.length - 1]) out.pop();
  }
  if (charge < 0) out[out.length - 1] -= charge;
  return out;
}

const charged = (q: number) => (q ? `^{${Math.abs(q) > 1 ? Math.abs(q) : ''}${q > 0 ? '+' : '-'}}` : '');

// ---------------------------------------------------------------- small molecules

type Lone = number;
/** Atoms at x, y in bond lengths (y up), the bonds between them, and where each pair of electrons that joins nothing stands (degrees). */
const SMALL_MOLECULES: Record<string, { el: string; en: string; atoms: Array<[string, number, number, Lone[]]>; bonds: Array<[number, number, Bond]> }> = {
  H2: { el: 'Υδρογόνο', en: 'Hydrogen', atoms: [['H', 0, 0, []], ['H', 1, 0, []]], bonds: [[0, 1, 1]] },
  O2: { el: 'Οξυγόνο', en: 'Oxygen', atoms: [['O', 0, 0, [120, 240]], ['O', 1, 0, [60, 300]]], bonds: [[0, 1, 2]] },
  N2: { el: 'Άζωτο', en: 'Nitrogen', atoms: [['N', 0, 0, [180]], ['N', 1, 0, [0]]], bonds: [[0, 1, 3]] },
  F2: { el: 'Φθόριο', en: 'Fluorine', atoms: [['F', 0, 0, [90, 180, 270]], ['F', 1, 0, [90, 0, 270]]], bonds: [[0, 1, 1]] },
  Cl2: { el: 'Χλώριο', en: 'Chlorine', atoms: [['Cl', 0, 0, [90, 180, 270]], ['Cl', 1, 0, [90, 0, 270]]], bonds: [[0, 1, 1]] },
  HCl: { el: 'Υδροχλώριο', en: 'Hydrogen chloride', atoms: [['H', 0, 0, []], ['Cl', 1, 0, [90, 0, 270]]], bonds: [[0, 1, 1]] },
  // Bent, 104,5° between the two bonds.
  H2O: { el: 'Νερό', en: 'Water', atoms: [['O', 0, 0, [50, 130]], ['H', -0.79, -0.61, []], ['H', 0.79, -0.61, []]], bonds: [[0, 1, 1], [0, 2, 1]] },
  CO2: { el: 'Διοξείδιο του άνθρακα', en: 'Carbon dioxide', atoms: [['O', -1, 0, [120, 240]], ['C', 0, 0, []], ['O', 1, 0, [60, 300]]], bonds: [[0, 1, 2], [1, 2, 2]] },
  NH3: { el: 'Αμμωνία', en: 'Ammonia', atoms: [['N', 0, 0, [90]], ['H', -0.87, -0.5, []], ['H', 0, -1, []], ['H', 0.87, -0.5, []]], bonds: [[0, 1, 1], [0, 2, 1], [0, 3, 1]] },
};
export const SMALL_FORMULAS = Object.keys(SMALL_MOLECULES);

// ---------------------------------------------------------------- names

const STEM: ReadonlyArray<readonly [string, string]> = [['μεθ', 'meth'], ['αιθ', 'eth'], ['προπ', 'prop'], ['βουτ', 'but'], ['πεντ', 'pent'], ['εξ', 'hex'], ['επτ', 'hept'], ['οκτ', 'oct']];
const PREFIX: Record<Exclude<Group, 'OH' | 'O'>, readonly [string, string]> = { methyl: ['μεθυλο', 'methyl'], ethyl: ['αιθυλο', 'ethyl'], F: ['φθορο', 'fluoro'], Cl: ['χλωρο', 'chloro'], Br: ['βρωμο', 'bromo'], I: ['ιωδο', 'iodo'] };
const TIMES: ReadonlyArray<readonly [string, string]> = [['', ''], ['δι', 'di'], ['τρι', 'tri'], ['τετρα', 'tetra']];

type Chain = NonNullable<MoleculeSpec['chain']>;

/** Which kind of compound the chain is: what stands on its last carbon decides. */
function kindOf(c: Chain): 'acid' | 'aldehyde' | 'ketone' | 'alcohol' | 'plain' {
  const on = (at: number, g: Group) => c.groups.some((x) => x.at === at && x.group === g);
  if (on(1, 'O') && on(1, 'OH')) return 'acid';
  if (on(1, 'O')) return 'aldehyde';
  if (c.groups.some((g) => g.group === 'O')) return 'ketone';
  return c.groups.some((g) => g.group === 'OH') ? 'alcohol' : 'plain';
}

/** The name the drawing goes under, with every number written out: «2-μεθυλοβουτάνιο». */
export function moleculeName(c: Chain, lang: Lang): string {
  const el = lang === 'el' ? 0 : 1;
  const kind = kindOf(c);
  const many = c.bonds.flatMap((b, i) => (b > 1 ? [{ b, at: i + 1 }] : []));
  const side = (Object.keys(PREFIX) as Array<keyof typeof PREFIX>)
    .map((g) => ({ g, at: c.groups.filter((x) => x.group === g).map((x) => x.at).sort((a, b) => a - b) }))
    .filter((x) => x.at.length)
    .map((x) => `${c.n > 2 || (c.n === 2 && c.groups.length > 1) ? `${x.at.join(',')}-` : ''}${TIMES[x.at.length - 1]?.[el] ?? ''}${PREFIX[x.g][el]}`);
  const main = c.groups.filter((g) => (kind === 'ketone' ? g.group === 'O' : kind === 'alcohol' ? g.group === 'OH' : false)).map((g) => g.at);
  const locant = main.length && c.n > 2 ? `${main.join(',')}-` : many.length && c.n > 3 ? `${many.map((m) => m.at).join(',')}-` : '';
  const diene = many.length === 2;
  const bond = diene ? ['αδιέν', 'adien'] : many[0]?.b === 2 ? ['έν', 'en'] : many[0]?.b === 3 ? ['ίν', 'yn'] : ['άν', 'an'];
  const plain = bond.map((x) => x.normalize('NFD').replace(/\u0301/g, ''));
  const end = { plain: [`${bond[0]}ιο`, `${bond[1]}e`], alcohol: [`${plain[0]}όλη`, `${bond[1]}ol`], aldehyde: [`${plain[0]}άλη`, `${bond[1]}al`], ketone: [`${plain[0]}όνη`, `${bond[1]}one`], acid: [`${plain[0]}ικό οξύ`, `${bond[1]}oic acid`] }[kind][el];
  const name = `${side.join('-')}${side.length && locant ? '-' : ''}${locant}${STEM[c.n - 1][el]}${end}`;
  const first = name.search(/\p{L}/u);
  return name.slice(0, first) + name[first].toUpperCase() + name.slice(first + 1);
}

/** Bonds each carbon already has, hydrogens apart. */
const taken = (c: Chain, at: number) => (c.bonds[at - 2] ?? 0) + (c.bonds[at - 1] ?? 0) + c.groups.filter((g) => g.at === at).reduce((n, g) => n + (g.group === 'O' ? 2 : 1), 0);
export const chainIsPossible = (c: Chain) => c.n >= 1 && c.n <= 8 && c.bonds.length === c.n - 1 && c.groups.every((g) => g.at >= 1 && g.at <= c.n) && Array.from({ length: c.n }, (_, i) => taken(c, i + 1)).every((n) => n <= 4);

/** «C4H10O», counted from the drawing. */
export function chainFormula(c: Chain): string {
  let C = c.n, H = 0, O = 0;
  const other: Record<string, number> = {};
  for (let i = 1; i <= c.n; i++) H += 4 - taken(c, i);
  for (const g of c.groups) {
    if (g.group === 'OH') { O++; H++; } else if (g.group === 'O') O++;
    else if (g.group === 'methyl') { C++; H += 3; } else if (g.group === 'ethyl') { C += 2; H += 5; } else other[g.group] = (other[g.group] ?? 0) + 1;
  }
  const n = (s: string, k: number) => (k ? `${s}${k > 1 ? `_{${k}}` : ''}` : '');
  return `${n('C', C)}${n('H', H)}${Object.entries(other).map(([s, k]) => n(s, k)).join('')}${n('O', O)}`;
}

// ---------------------------------------------------------------- checking what comes in

export function sanitizeExact(o: Obj, title?: string): ExactSpec | null {
  const named = title ? { title } : {};
  switch (o.type) {
    case 'atom': {
      const atoms = (Array.isArray(o.atoms) ? o.atoms : []).slice(0, 3).flatMap((a) => {
        const x = (a && typeof a === 'object' ? a : {}) as Obj;
        const z = Math.round(number(x.z, 0, 36, 0));
        const charge = Math.round(number(x.charge, -3, 3, 0));
        return z >= 1 && charge <= z ? [{ z, ...(charge ? { charge } : {}) }] : [];
      });
      return atoms.length ? { type: 'atom', ...named, atoms } : null;
    }
    case 'vectors':
      return {
        type: 'vectors', ...named, mode: o.mode === 'parts' ? 'parts' : 'sum',
        a: number(o.a, 0, 1000, 3), b: number(o.b, 0, 1000, 4), angle: number(o.angle, 0, o.mode === 'parts' ? 90 : 180, 60),
        of: o.of === 'force' || o.of === 'velocity' ? o.of : 'vector',
      };
    case 'unitcircle':
      return { type: 'unitcircle', ...named, angle: number(o.angle, 0, 360, 60) };
    case 'conic': return sanitizeConic(o, title);
    case 'lens': return sanitizeLens(o, title);
    case 'tree': return sanitizeTree(o, title);
    case 'triangle': return sanitizeTriangle(o, title);
    case 'mirror': return sanitizeMirror(o, title);
    case 'circular': return sanitizeCircular(o, title);
    case 'pulley': return sanitizePulley(o, title);
    case 'refraction': return sanitizeRefraction(o, title);
    case 'field': return sanitizeField(o, title);
    case 'figure': return sanitizeFigure(o, title);
    case 'model': return sanitizeModel(o, title);
    case 'stats': return sanitizeStats(o, title);
    case 'nodes': return sanitizeNodes(o, title);
    case 'programchart': return sanitizeProgramChart(o, title);
    case 'molecule': {
      const full = o.full === true ? { full: true } : {};
      if (typeof o.small === 'string' && Object.hasOwn(SMALL_MOLECULES, o.small)) return { type: 'molecule', ...named, small: o.small };
      const c = (o.chain && typeof o.chain === 'object' ? o.chain : {}) as Obj;
      const n = Math.round(number(c.n, 0, 8, 0));
      const chain: Chain = {
        n,
        bonds: (Array.isArray(c.bonds) ? c.bonds : []).slice(0, 7).map((b) => (b === 2 || b === 3 ? b : 1)),
        groups: (Array.isArray(c.groups) ? c.groups : []).slice(0, 8).flatMap((g) => {
          const x = (g && typeof g === 'object' ? g : {}) as Obj;
          return typeof x.at === 'number' && (x.group === 'OH' || x.group === 'O' || (typeof x.group === 'string' && Object.hasOwn(PREFIX, x.group))) ? [{ at: Math.round(x.at), group: x.group as Group }] : [];
        }),
      };
      return chainIsPossible(chain) ? { type: 'molecule', ...named, chain, ...full } : null;
    }
    default:
      return null;
  }
}

/** The name over the drawing: it follows the numbers, so a slider never leaves an old one there. */
export function exactTitle(spec: ExactSpec, lang: Lang): string {
  const s = (el: string, en: string) => (lang === 'el' ? el : en);
  switch (spec.type) {
    case 'atom':
      return spec.atoms.map(({ z, charge }) => {
        const [symbol, el, en] = ATOMS[z - 1];
        return charge ? `${s('Ιόν', 'Ion')} $\\mathrm{${symbol}}${charged(charge)}$` : `${s(el, en)} $_{${z}}\\mathrm{${symbol}}$`;
      }).join(', ');
    case 'vectors':
      return spec.mode === 'parts' ? s('Ανάλυση σε συνιστώσες', 'Components of a vector') : spec.of === 'force' ? s('Συνισταμένη δύο δυνάμεων', 'Resultant of two forces') : s('Άθροισμα δύο διανυσμάτων', 'Sum of two vectors');
    case 'unitcircle':
      return s('Τριγωνομετρικός κύκλος', 'Unit circle');
    case 'conic': return conicTitle(spec, lang);
    case 'lens': return lensTitle(spec, lang);
    case 'tree': return treeTitle(spec, lang);
    case 'triangle': return triangleTitle(spec, lang);
    case 'mirror': return mirrorTitle(spec, lang);
    case 'circular': return circularTitle(spec, lang);
    case 'pulley': return pulleyTitle(spec, lang);
    case 'refraction': return refractionTitle(spec, lang);
    case 'field': return fieldTitle(spec, lang);
    case 'figure': return figureTitle(spec, lang);
    case 'model': return modelTitle(spec, lang);
    case 'stats': return statsTitle(spec, lang);
    case 'nodes': return nodesTitle(spec, lang);
    case 'programchart': return programChartTitle(spec, lang);
    case 'molecule':
      return spec.small ? s(SMALL_MOLECULES[spec.small].el, SMALL_MOLECULES[spec.small].en) : moleculeName(spec.chain!, lang);
  }
}

/** The same in plain letters («Νάτριο ₁₁Na», «Ιόν Ca²⁺»), for messages and lists, where nothing typesets a formula. */
export const plainTitle = (spec: ExactSpec, lang: Lang): string => exactTitle(spec, lang)
  .replace(/_\{(\d+)\}/g, (_, n: string) => [...n].map((d) => '₀₁₂₃₄₅₆₇₈₉'[Number(d)]).join(''))
  .replace(/\^\{(\d*)([+-])\}/g, (_, n: string, sign: string) => [...n].map((d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]).join('') + (sign === '+' ? '⁺' : '⁻'))
  .replace(/\\mathrm\{(\w+)\}/g, '$1').replace(/\$/g, '');

// ---------------------------------------------------------------- sliders

export function exactParams(spec: ExactSpec): DiagramParam[] {
  if (spec.type === 'atom') return spec.atoms.length === 1 && !spec.atoms[0].charge ? [{ name: 'z', label: 'Z', value: spec.atoms[0].z, min: 1, max: 36, step: 1 }] : [];
  if (spec.type === 'unitcircle') return [{ name: 'angle', label: 'θ', value: spec.angle, min: 0, max: 360, step: 1, unit: '°' }];
  if (spec.type === 'conic') return conicParams(spec);
  if (spec.type === 'lens') return lensParams(spec);
  if (spec.type === 'tree') return treeParams(spec);
  if (spec.type === 'triangle') return triangleParams(spec);
  if (spec.type === 'mirror') return mirrorParams(spec);
  if (spec.type === 'circular') return circularParams(spec);
  if (spec.type === 'pulley') return pulleyParams(spec);
  if (spec.type === 'refraction') return refractionParams(spec);
  if (spec.type === 'field') return fieldParams(spec);
  if (spec.type === 'figure') return figureParams(spec);
  if (spec.type === 'model') return modelParams(spec);
  if (spec.type === 'stats') return statsParams(spec);
  if (spec.type === 'nodes' || spec.type === 'programchart') return [];
  if (spec.type !== 'vectors') return [];
  const unit = UNIT[spec.of] || undefined;
  const top = (n: number) => (n <= 10 ? 10 : n <= 20 ? 20 : n <= 50 ? 50 : n <= 100 ? 100 : 1000);
  const size = (name: 'a' | 'b', label: string): DiagramParam => { const max = top(Math.max(spec.a, spec.mode === 'sum' ? spec.b : 0)); return { name, label, value: spec[name], min: 0, max, step: max > 50 ? 1 : 0.5, unit }; };
  const [x, y] = spec.mode === 'parts' ? [LETTER[spec.of], ''] : spec.of === 'force' ? ['F₁', 'F₂'] : spec.of === 'velocity' ? ['υ₁', 'υ₂'] : ['α', 'β'];
  return [size('a', x), ...(spec.mode === 'sum' ? [size('b', y)] : []), { name: 'angle', label: 'φ', value: spec.angle, min: 0, max: spec.mode === 'parts' ? 90 : 180, step: 1, unit: '°' }];
}

export function setExactParam(spec: ExactSpec, name: string, value: number): ExactSpec | null {
  if (spec.type === 'atom' && name === 'z') return { ...spec, atoms: [{ z: Math.round(value) }] };
  if (spec.type === 'unitcircle' && name === 'angle') return { ...spec, angle: value };
  if (spec.type === 'conic') return setConicParam(spec, name, value);
  if (spec.type === 'lens' && (name === 'f' || name === 'p')) return { ...spec, [name]: value };
  if (spec.type === 'tree') return setTreeParam(spec, name, value);
  if (spec.type === 'triangle') return setTriangleParam(spec, name, value);
  if (spec.type === 'figure') return setFigureParam(spec, name, value);
  if (spec.type === 'model') return setModelParam(spec, name, value);
  if (spec.type === 'stats') return setStatsParam(spec, name, value);
  if (spec.type === 'nodes' || spec.type === 'programchart') return null;
  if ((spec.type === 'mirror' || spec.type === 'circular' || spec.type === 'pulley' || spec.type === 'refraction' || spec.type === 'field') && exactParams(spec).some((p) => p.name === name)) return { ...spec, [name]: value };
  if (spec.type === 'vectors' && (name === 'a' || name === 'angle' || (name === 'b' && spec.mode === 'sum'))) return { ...spec, [name]: value };
  return null;
}

/** What Lumina reads of the drawing, so that she can answer about it. */
export function describeExact(spec: ExactSpec): string {
  if (spec.type === 'atom') return spec.atoms.map(({ z, charge = 0 }) => `${ATOMS[z - 1][0]}${charge ? ` ion ${charge > 0 ? '+' : ''}${charge}` : ''}, shells ${ionShells(z, charge).join('-') || 'none'}`).join('; ');
  if (spec.type === 'vectors') {
    const v = vectorNumbers(spec);
    return spec.mode === 'parts' ? `size ${spec.a}, angle ${spec.angle}°, components ${short(v.x)} and ${short(v.y)}` : `sizes ${spec.a} and ${spec.b}, angle ${spec.angle}°, resultant ${short(v.size)}`;
  }
  if (spec.type === 'unitcircle') return `angle ${short(spec.angle)}°`;
  if (spec.type === 'conic') return describeConic(spec);
  if (spec.type === 'lens') return describeLens(spec);
  if (spec.type === 'tree') return describeTree(spec);
  if (spec.type === 'triangle') return describeTriangle(spec);
  if (spec.type === 'mirror') return describeMirror(spec);
  if (spec.type === 'circular') return describeCircular(spec);
  if (spec.type === 'pulley') return describePulley(spec);
  if (spec.type === 'refraction') return describeRefraction(spec);
  if (spec.type === 'field') return describeField(spec);
  if (spec.type === 'figure') return describeFigure(spec);
  if (spec.type === 'model') return describeModel(spec);
  if (spec.type === 'stats') return describeStats(spec);
  if (spec.type === 'nodes') return describeNodes(spec);
  if (spec.type === 'programchart') return describeProgramChart(spec);
  return spec.small ?? chainFormula(spec.chain!).replace(/[_{}]/g, '');
}

// ---------------------------------------------------------------- drawing

const LETTER = { force: 'F', velocity: 'υ', vector: 'α' } as const;
const UNIT = { force: 'N', velocity: 'm/s', vector: '' } as const;
export function layoutExact(spec: ExactSpec, lang: Lang): DiagramPrim[] {
  switch (spec.type) {
    case 'atom': return layoutAtoms(spec, lang);
    case 'vectors': return layoutVectors(spec, lang);
    case 'unitcircle': return layoutUnitCircle(spec, lang);
    case 'conic': return layoutConic(spec, lang);
    case 'lens': return layoutLens(spec, lang);
    case 'tree': return layoutTree(spec, lang);
    case 'triangle': return layoutTriangle(spec, lang);
    case 'mirror': return layoutMirror(spec, lang);
    case 'circular': return layoutCircular(spec, lang);
    case 'pulley': return layoutPulley(spec, lang);
    case 'refraction': return layoutRefraction(spec, lang);
    case 'field': return layoutField(spec, lang);
    case 'figure': return layoutFigure(spec, lang);
    case 'model': return layoutModel(spec, lang);
    case 'stats': return layoutStats(spec, lang);
    case 'nodes': return layoutNodes(spec, lang);
    case 'programchart': return layoutProgramChart(spec, lang);
    case 'molecule': return spec.small ? layoutSmall(spec.small) : layoutChain(spec.chain!, spec.full ?? spec.chain!.n === 1);
  }
}

function layoutAtoms(spec: AtomSpec, lang: Lang): DiagramPrim[] {
  const p: DiagramPrim[] = [];
  const core = 34, gap = 27;
  // As wide as the four shells of the slider's last atoms, when there is a slider: the drawing keeps its place.
  const reach = (n: number) => core + gap * Math.max(1, n) + 8;
  const all = spec.atoms.map((a) => ionShells(a.z, a.charge ?? 0));
  const deepest = Math.max(...all.map((s) => s.length));
  const cy = reach(deepest);
  let x = 0;
  spec.atoms.forEach(({ z, charge = 0 }, i) => {
    const s = all[i];
    const r = reach(Math.max(1, s.length)) + (charge ? 12 : 0);
    const cx = x + r + 6;
    s.forEach((n, k) => {
      const at = core + gap * (k + 1);
      p.push({ t: 'ellipse', cx, cy, rx: at, ry: at, sw: 1.5, c: GREY });
      const outer = k === s.length - 1;
      for (let e = 0; e < n; e++) {
        // Turned a little from shell to shell, so that the electrons do not stand in one line.
        const a = -Math.PI / 2 + (2 * Math.PI * e) / n + k * 0.35;
        p.push({ t: 'dot', x: cx + at * Math.cos(a), y: cy + at * Math.sin(a), r: 5.5, c: outer ? RED : BLUE });
      }
    });
    p.push({ t: 'ellipse', cx, cy, rx: core, ry: core, fill: '#ffedd5', c: ORANGE, sw: 2, o: 1 });
    p.push(say(cx, cy - 10, `$${z}\\,p^+$`, { size: 16, c: ORANGE }));
    if (ATOMS[z - 1][3] > z) p.push(say(cx, cy + 11, `$${ATOMS[z - 1][3] - z}\\,n^0$`, { size: 16, c: SLATE }));
    else p.push(say(cx, cy + 11, '$0\\,n^0$', { size: 16, c: SLATE }));
    if (charge) {
      const side = r - 4, tall = Math.min(cy, side) - 4;
      for (const d of [-1, 1]) p.push({ t: 'poly', pts: [[cx + d * (side - 12), cy - tall], [cx + d * side, cy - tall], [cx + d * side, cy + tall], [cx + d * (side - 12), cy + tall]], w: 2.5 });
      p.push(say(cx + side + 6, cy - tall + 6, `$${Math.abs(charge) > 1 ? Math.abs(charge) : ''}${charge > 0 ? '+' : '-'}$`, { size: 22, align: 'left' }));
    }
    const names = ['K', 'L', 'M', 'N'];
    p.push(say(cx, cy * 2 + 22, s.length ? s.map((n, k) => `$${names[k]}(${n})$`).join('  ') : lang === 'el' ? 'κανένα ηλεκτρόνιο' : 'no electrons', { size: 19 }));
    x = cx + r + (charge ? 34 : 24);
  });
  return p;
}

export function vectorNumbers(spec: VectorsSpec): { x: number; y: number; size: number; angle: number } {
  const t = rad(spec.angle);
  const [c, s] = [Math.cos(t), Math.sin(t)];
  if (spec.mode === 'parts') return { x: spec.a * c, y: spec.a * s, size: spec.a, angle: spec.angle };
  const [x, y] = [spec.a + spec.b * c, spec.b * s];
  const size = Math.hypot(x, y);
  return { x, y, size: size < 1e-9 * (spec.a + spec.b) ? 0 : size, angle: (Math.atan2(y, x) * 180) / Math.PI };
}

function layoutVectors(spec: VectorsSpec, lang: Lang): DiagramPrim[] {
  const p: DiagramPrim[] = [];
  const { x, y, size, angle } = vectorNumbers(spec);
  const unit = UNIT[spec.of] ? `\\,\\mathrm{${UNIT[spec.of]}}` : '';
  const L = LETTER[spec.of];
  const t = rad(spec.angle);
  const [c, s] = [Math.cos(t), Math.sin(t)];
  const sum = spec.mode === 'sum';
  const ends: Array<[number, number]> = sum ? [[spec.a, 0], [spec.b * c, spec.b * s], [x, y]] : [[x, y]];
  const xs = [0, ...ends.map((e) => e[0])], ys = [0, ...ends.map((e) => e[1])];
  const span = Math.max(Math.max(...xs) - Math.min(...xs), (Math.max(...ys) - Math.min(...ys)) * 1.35, 1e-6);
  const k = 400 / span;
  const at = (a: number, b: number): [number, number] => [a * k, -b * k];
  const O = at(0, 0);
  // In one line the arrows would lie on each other: the second and the sum stand a little lower.
  const flat = sum && Math.abs(s) < 0.09;
  const arrow = (to: [number, number], text: string, color: string, side: number, w = 4, drop = 0) => {
    const [tx, ty] = at(...to);
    const len = Math.hypot(tx, ty);
    if (len < 3) return;
    p.push(line(O[0], O[1] + drop, tx, ty + drop, { arrow: 'end', w, c: color }));
    // Beside the arrow, about two thirds of the way along it, or past its end: as far off as its own width and height need.
    const [nx, ny] = side ? [(-ty / len) * side, (tx / len) * side] : [tx / len, ty / len];
    const off = 9 + (texWidth(text, 19) / 2) * Math.abs(nx) + 13 * Math.abs(ny);
    const from = side ? 0.62 : 1;
    p.push(say(tx * from + nx * off, ty * from + drop + ny * off, text, { c: color, size: 19 }));
  };
  const val = (name: string, n: number, d = 2) => `$${name} ${equals(n, lang, d)}${unit}$`;
  const dash = (a: [number, number], b: [number, number]) => { const [x1, y1] = at(...a), [x2, y2] = at(...b); if (Math.hypot(x2 - x1, y2 - y1) > 6) p.push(line(x1, y1, x2, y2, { dash: true, w: 1.8, c: GREY })); };
  // φ stands in the wider gap between the arrows, further out where that is narrow; its value is under the drawing.
  const arc = (shortest: number, to: number, ...between: number[]) => {
    if (to < 4) return;
    const r = Math.min(46, Math.max(18, shortest * k * 0.6)), marks = [0, ...between, to];
    p.push({ t: 'arc', cx: 0, cy: 0, r, a0: -rad(to), a1: 0, w: 1.8, c: SLATE });
    const gaps = marks.slice(1).map((m, i) => [marks[i], m]).sort((a, b) => b[1] - b[0] - (a[1] - a[0]));
    const [from, end] = gaps[0], m = rad((from + end) / 2);
    const far = end - from >= 40 && r > 40 ? 29 : Math.min(200, Math.max(r + 14, 13 / Math.sin(rad(Math.max(end - from, 1)) / 2)));
    p.push(say(Math.cos(m) * far, -Math.sin(m) * far, '$φ$', { size: 17, c: SLATE }));
  };
  const under = () => Math.max(0, ...p.map((q) => (q.t === 'label' ? q.y + 14 : q.t === 'line' ? Math.max(q.y1, q.y2) : 0))) + 32;
  const deg = (n: number) => `${equals(n, lang, 1)}^\\circ`;
  if (sum) {
    const [n1, n2, all] = spec.of === 'vector' ? ['|\\vec{α}|', '|\\vec{β}|', '|\\vec{α}+\\vec{β}|'] : [`${L}_1`, `${L}_2`, `${L}_{${lang === 'el' ? 'ολ' : 'net'}}`];
    if (!flat) { dash([spec.a, 0], [x, y]); dash([spec.b * c, spec.b * s], [x, y]); }
    arrow([spec.a, 0], val(n1, spec.a), BLUE, flat ? -1 : 1);
    arrow([spec.b * c, spec.b * s], val(n2, spec.b), GREEN, flat ? (c > 0 ? 1 : -1) : -1, 4, flat && c > 0 ? 44 : 0);
    arrow([x, y], val(all, size), RED, flat ? (x >= 0 ? 1 : -1) : 0, 5, flat ? (c > 0 ? 92 : 56) : 0);
    if (!flat) arc(Math.min(spec.a, spec.b), spec.angle, angle);
    // What the numbers come from, under the drawing.
    const low = under();
    const mid = ((Math.min(...xs) + Math.max(...xs)) / 2) * k;
    const [A, B] = spec.of === 'vector' ? ['|\\vec{α}|', '|\\vec{β}|'] : [`${L}_1`, `${L}_2`];
    const dot = A.startsWith('|') ? '' : '\\,';
    const why = spec.angle === 0 ? `${A} + ${B}` : spec.angle === 180 ? (spec.a >= spec.b ? `${A} - ${B}` : `${B} - ${A}`)
      : spec.angle === 90 ? `\\sqrt{${A}^2 + ${B}^2}` : `\\sqrt{${A}^2 + ${B}^2 + 2${dot}${A}${B}\\,${lang === 'el' ? 'συν' : '\\cos'} φ}`;
    p.push(say(mid, low, `$${all} = ${why}$`, { size: 18, c: SLATE }));
    if (size > 0 && spec.a > 0 && spec.b > 0 && !flat) p.push(say(mid, low + 32, lang === 'el' ? `Για $φ ${deg(spec.angle)}$ η συνισταμένη σχηματίζει γωνία $θ ${deg(angle)}$ με ${spec.of === 'vector' ? 'το $\\vec{α}$' : `την $\\vec{${L}}_1$`}` : `For $φ ${deg(spec.angle)}$ the resultant makes an angle $θ ${deg(angle)}$ with $\\vec{${spec.of === 'vector' ? 'α' : L}}${spec.of === 'vector' ? '' : '_1'}$`, { size: 16, c: SLATE }));
    if (!size) p.push(say(mid, low + 32, lang === 'el' ? 'Ίσα και αντίθετα: το άθροισμα είναι μηδέν' : 'Equal and opposite: the sum is zero', { size: 16, c: SLATE }));
  } else {
    const reach = 430;
    p.push(line(-14, 0, Math.max(reach * c, 120) + 50, 0, { arrow: 'end', w: 1.6, c: GREY }), line(0, 14, 0, -Math.max(reach * s, 100) - 40, { arrow: 'end', w: 1.6, c: GREY }));
    p.push(say(Math.max(reach * c, 120) + 64, 2, '$x$', { size: 17, c: SLATE }), say(0, -Math.max(reach * s, 100) - 54, '$y$', { size: 17, c: SLATE }));
    dash([x, 0], [x, y]);
    dash([0, y], [x, y]);
    const cos = lang === 'el' ? 'συν' : '\\cos', sin = lang === 'el' ? 'ημ' : '\\sin';
    arrow([x, 0], val(`${L}_x = ${L}\\,${cos} φ`, x), BLUE, 1);
    arrow([0, y], val(`${L}_y = ${L}\\,${sin} φ`, y), GREEN, -1);
    arrow([x, y], val(L, spec.a), RED, 0, 5);
    arc(spec.a, spec.angle);
    p.push(say(Math.max(x * k, 120) / 2, under(), `$φ ${deg(spec.angle)}$`, { size: 18, c: SLATE }));
  }
  return p;
}

const EXACT_SIN: Record<number, string> = { 0: '0', 30: '\\frac{1}{2}', 45: '\\frac{\\sqrt{2}}{2}', 60: '\\frac{\\sqrt{3}}{2}', 90: '1' };
/** The exact value where school knows one, else two decimals. */
export function trigValue(of: 'sin' | 'cos' | 'tan', angle: number, lang: Lang): string {
  const a = ((angle % 360) + 360) % 360;
  if (of === 'tan') {
    if (a % 180 === 90) return lang === 'el' ? '\\text{δεν ορίζεται}' : '\\text{undefined}';
    const base = Math.min(a % 180, 180 - (a % 180));
    const known: Record<number, string> = { 0: '0', 30: '\\frac{\\sqrt{3}}{3}', 45: '1', 60: '\\sqrt{3}' };
    if (known[base] !== undefined) return `= ${base && a % 180 > 90 ? '-' : ''}${known[base]}`;
    return equals(Math.tan(rad(a)), lang);
  }
  const turned = of === 'sin' ? a : (a + 90) % 360;
  const base = turned <= 90 ? turned : turned <= 180 ? 180 - turned : turned <= 270 ? turned - 180 : 360 - turned;
  if (EXACT_SIN[base] !== undefined) return `= ${base && turned > 180 ? '-' : ''}${EXACT_SIN[base]}`;
  return equals(Math.sin(rad(turned)), lang);
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
/** 150 → «\frac{5π}{6}»; null for what is no simple part of π. */
export function inPi(angle: number): string | null {
  if (!Number.isInteger(angle)) return null;
  const g = gcd(angle, 180) || 180, [n, d] = [angle / g, 180 / g];
  if (!angle) return '0';
  if (d > 12) return null;
  const top = `${n === 1 ? '' : n}π`;
  return d === 1 ? top : `\\frac{${top}}{${d}}`;
}

function layoutUnitCircle(spec: UnitCircleSpec, lang: Lang): DiagramPrim[] {
  const R = 150, far = 196;
  const t = rad(spec.angle);
  const [c, s] = [Math.cos(t), Math.sin(t)];
  const [mx, my] = [R * c, -R * s];
  const p: DiagramPrim[] = [
    line(-far, 0, far, 0, { arrow: 'end', w: 1.6, c: SLATE }), line(0, far, 0, -far, { arrow: 'end', w: 1.6, c: SLATE }),
    { t: 'ellipse', cx: 0, cy: 0, rx: R, ry: R, sw: 2.5 },
    say(far + 14, 0, '$x$', { size: 17, c: SLATE }), say(0, -far - 14, '$y$', { size: 17, c: SLATE }),
    say(R + 12, 15, '$1$', { size: 15, c: SLATE }), say(12, -R - 14, '$1$', { size: 15, c: SLATE }),
    say(-R - 18, 15, '$-1$', { size: 15, c: SLATE }), say(18, R + 14, '$-1$', { size: 15, c: SLATE }),
  ];
  if (Math.abs(c) > 0.02) p.push(line(0, 0, mx, 0, { w: 6, c: BLUE }));
  if (Math.abs(s) > 0.02) p.push(line(mx, 0, mx, my, { w: 6, c: RED }));
  p.push(line(0, 0, mx, my, { w: 3 }), { t: 'dot', x: mx, y: my, r: 6 });
  if (spec.angle >= 4) p.push(spec.angle >= 360 ? { t: 'ellipse', cx: 0, cy: 0, rx: 34, ry: 34, sw: 2, c: PURPLE } : { t: 'arc', cx: 0, cy: 0, r: 34, a0: -t, a1: 0, w: 2, c: PURPLE });
  // The point is named outside the circle, clear of the numbers on the axes.
  const on = [c, s].some((v) => Math.abs(v) < 0.12);
  const a = on ? t + 0.17 : t;
  p.push(say(Math.cos(a) * (R + 20), -Math.sin(a) * (R + 20), '$M$', { size: 18 }));
  const [cos, sin, tan] = lang === 'el' ? ['συν', 'ημ', 'εφ'] : ['\\cos', '\\sin', '\\tan'];
  const pi = inPi(spec.angle);
  const put = (i: number, text: string, color: string) => p.push(say(far + 58, -96 + i * 58, text, { align: 'left', size: 21, c: color }));
  put(0, `$θ ${equals(spec.angle, lang, 1)}^\\circ${pi && spec.angle ? ` = ${pi}` : ''}$`, PURPLE);
  put(1, `$${cos} θ ${trigValue('cos', spec.angle, lang)}$`, BLUE);
  put(2, `$${sin} θ ${trigValue('sin', spec.angle, lang)}$`, RED);
  const tangent = trigValue('tan', spec.angle, lang);
  put(3, tangent.startsWith('\\text') ? `$${tan} θ$: ${tangent.slice(6, -1)}` : `$${tan} θ ${tangent}$`, SLATE);
  return p;
}

const ELEMENT_COLOR: Record<string, string> = { O: RED, N: BLUE, F: GREEN, Cl: GREEN, Br: ORANGE, I: PURPLE };
const colorOf = (symbol: string) => ELEMENT_COLOR[symbol.replace(/H/g, '')];

/** One, two or three lines between two atoms, short of both. */
function bondLines(a: [number, number], b: [number, number], n: Bond, from: number, to: number): DiagramPrim[] {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [ux, uy] = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  return (n === 1 ? [0] : n === 2 ? [-3.5, 3.5] : [-6, 0, 6]).map((d) => line(a[0] + ux * from - uy * d, a[1] + uy * from + ux * d, b[0] - ux * to - uy * d, b[1] - uy * to + ux * d));
}

function layoutSmall(name: string): DiagramPrim[] {
  const m = SMALL_MOLECULES[name];
  const U = 104;
  const at = m.atoms.map(([, x, y]): [number, number] => [x * U, -y * U]);
  const p: DiagramPrim[] = m.bonds.flatMap(([i, j, n]) => bondLines(at[i], at[j], n, m.atoms[i][0].length > 1 ? 24 : 19, m.atoms[j][0].length > 1 ? 24 : 19));
  m.atoms.forEach(([symbol, , , pairs], i) => {
    p.push(say(at[i][0], at[i][1], `$\\mathrm{${symbol}}$`, { size: 30, c: colorOf(symbol) }));
    for (const deg of pairs) {
      const [dx, dy] = [Math.cos(rad(deg)), -Math.sin(rad(deg))];
      const r = symbol.length > 1 && Math.abs(dx) > 0.5 ? 29 : 25;
      for (const d of [-5, 5]) p.push({ t: 'dot', x: at[i][0] + dx * r - dy * d, y: at[i][1] + dy * r + dx * d, r: 3.2, c: colorOf(symbol) });
    }
  });
  const low = Math.max(...at.map((a) => a[1])) + 62;
  const mid = (Math.min(...at.map((a) => a[0])) + Math.max(...at.map((a) => a[0]))) / 2;
  p.push(say(mid, low, `$\\mathrm{${name.replace(/(\d)/g, '_$1')}}$`, { size: 21, c: SLATE }));
  return p;
}

const withH = (n: number) => `C${n ? `H${n > 1 ? `_${n}` : ''}` : ''}`;
/** Half the width of «CH_3» as it is drawn at size 25. */
const half = (n: number) => (n === 0 ? 10 : n === 1 ? 19 : 24);

function layoutChain(c: Chain, full: boolean): DiagramPrim[] {
  const p: DiagramPrim[] = [];
  const step = full ? 92 : 96;
  // An acid, an aldehyde and an alcohol are written with that end on the right.
  const back = ['acid', 'aldehyde'].includes(kindOf(c)) || (kindOf(c) === 'alcohol' && c.groups.every((g) => g.group !== 'OH' || g.at <= c.n / 2)) || false;
  const X = (at: number) => (back ? c.n - at : at - 1) * step;
  const size = 25;
  const put = (x: number, y: number, tex: string, color?: string, more: Partial<Label> = {}) => p.push(say(x, y, `$\\mathrm{${tex}}$`, { size, c: color, ...more }));
  const free = new Map<number, Array<'out' | 'up' | 'down'>>();
  const hydrogens = (at: number) => 4 - taken(c, at);
  const inside = (at: number) => (full ? 13 : half(at === 1 && shortEnd(at) ? 0 : hydrogens(at)) + 4);
  /** The acid group and the aldehyde show their own carbon, with nothing written into it. */
  function shortEnd(at: number) { return at === 1 && ['acid', 'aldehyde'].includes(kindOf(c)); }
  const outward = (at: number) => ((back ? at === 1 : at === c.n) ? 1 : -1);
  for (let at = 1; at <= c.n; at++) {
    const ends = at === 1 || at === c.n;
    const own = c.groups.filter((g) => g.at === at);
    const open: Array<'out' | 'up' | 'down'> = ['up', 'down'];
    if (ends) open.unshift('out');
    // The only carbon has a side on the left and one on the right.
    const sides = c.n === 1 ? [1, -1] : [outward(at)];
    let used = 0;
    const next = (want?: 'out' | 'up' | 'down') => { const i = want ? open.indexOf(want) : 0; const d = open.splice(i < 0 ? 0 : i, 1)[0]; return d; };
    const hang = (dir: 'out' | 'up' | 'down', bond: Bond, tex: string, color: string | undefined, tail: string[] = []) => {
      const x = X(at), d = dir === 'up' ? -1 : 1;
      const side = dir === 'out' ? sides[used++] ?? 1 : 0;
      const reach = full ? 62 : 58;
      const to: [number, number] = side ? [x + side * (inside(at) + reach), 0] : [x, d * reach];
      p.push(...bondLines([x, 0], to, bond, side ? inside(at) : 17, 16));
      // The first letter is what the bond ends at; the rest stands beside it.
      const first = /^[A-Z][a-z]?/.exec(tex)![0];
      const rest = tex.length > first.length;
      if (side < 0 && rest) put(to[0] + 10, to[1], tex.replace(/^(O)(H)$/, 'HO'), color, { align: 'right' });
      else put(to[0] - (rest ? 10 : 0), to[1], tex, color, rest ? { align: 'left' } : {});
      let [px, py] = to;
      for (const t of tail) {
        const q: [number, number] = side ? [px + side * 58, py] : [px, py + d * 54];
        p.push(...bondLines([px, py], q, 1, 17, 16));
        const more = t.length > 1;
        put(q[0] - (more ? 10 : 0), q[1], t, colorOf(t), more ? { align: 'left' } : {});
        [px, py] = q;
      }
    };
    const wide = own.filter((g) => g.group === 'O');
    for (const g of wide) hang(next('up')!, 2, 'O', RED);
    for (const g of own.filter((x) => x.group !== 'O')) {
      // On the last carbon it goes on in the line of the chain, as a book writes it; inside, up and then down.
      const dir = next(ends && (g.group === 'OH' || c.n <= 2 || !['methyl', 'ethyl'].includes(g.group)) ? 'out' : 'up')!;
      if (g.group === 'OH') hang(dir, 1, full ? 'O' : 'OH', RED, full ? ['H'] : []);
      else if (g.group === 'methyl') hang(dir, 1, 'CH_3', undefined);
      else if (g.group === 'ethyl') hang(dir, 1, 'CH_2', undefined, ['CH_3']);
      else hang(dir, 1, g.group, colorOf(g.group));
    }
    const h = hydrogens(at);
    const drawH = full || shortEnd(at);
    if (drawH) {
      // Two hydrogens beside a double bond stand above and below, not in its line.
      const flat = ends && h === 2 && open.length === 3 && c.n > 1;
      for (let i = 0; i < h; i++) {
        const dir = flat ? next(i ? 'down' : 'up') : open.length ? next(open.includes('out') ? 'out' : 'up') : 'out';
        hang(dir!, 1, 'H', SLATE);
      }
    }
    put(X(at), 0, full || shortEnd(at) ? 'C' : withH(h));
    free.set(at, open);
    if (at < c.n) {
      const [l, r] = back ? [at + 1, at] : [at, at + 1];
      p.push(...bondLines([X(l), 0], [X(r), 0], c.bonds[at - 1], inside(l), inside(r)));
    }
  }
  // The numbers of the carbons, small, where nothing hangs below.
  const numbered = c.n > 2 && (c.groups.length > 0 || c.bonds.some((b) => b > 1));
  if (numbered) for (let at = 1; at <= c.n; at++) p.push(say(X(at) + (free.get(at)!.includes('down') && !full ? 0 : 15), free.get(at)!.includes('down') && !full ? 27 : 22, String(at), { size: 13, c: GREY }));
  const ys = p.flatMap((q) => (q.t === 'label' ? [q.y] : []));
  const xs = p.flatMap((q) => (q.t === 'label' ? [q.x] : []));
  p.push(say((Math.min(...xs) + Math.max(...xs)) / 2, Math.max(...ys) + 44, `$\\mathrm{${chainFormula(c)}}$`, { size: 21, c: SLATE }));
  return p;
}
