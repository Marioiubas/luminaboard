/**
 * Element table for chemistry toolkits.
 *
 * Atomic weights are the IUPAC/CIAAW abridged standard atomic weights, using the
 * conventional single values for elements whose standard weight is an interval
 * (H 1.008, Li 6.94, B 10.81, C 12.011, N 14.007, O 15.999, Mg 24.305,
 * Si 28.085, S 32.06, Cl 35.45, Ar 39.95, Br 79.904, Tl 204.38, Pb 207.2).
 *
 * Elements with no stable isotopes and no standard atomic weight carry the mass
 * number of a long-lived isotope (shown in brackets, e.g. [98] for Tc) and are
 * flagged with `massNumberOnly: true`.
 */
import { t } from '../i18n';

export interface ElementInfo {
  z: number;
  symbol: string;
  name: string;
  /** g/mol (standard atomic weight) or the mass number of a long-lived isotope. */
  mass: number;
  massNumberOnly?: boolean;
}

type Row = [number, string, string, number, boolean?];

const ROWS: Row[] = [
  [1, 'H', t('Hydrogen'), 1.008],
  [2, 'He', t('Helium'), 4.0026],
  [3, 'Li', t('Lithium'), 6.94],
  [4, 'Be', t('Beryllium'), 9.0122],
  [5, 'B', t('Boron'), 10.81],
  [6, 'C', t('Carbon'), 12.011],
  [7, 'N', t('Nitrogen'), 14.007],
  [8, 'O', t('Oxygen'), 15.999],
  [9, 'F', t('Fluorine'), 18.998],
  [10, 'Ne', t('Neon'), 20.18],
  [11, 'Na', t('Sodium'), 22.99],
  [12, 'Mg', t('Magnesium'), 24.305],
  [13, 'Al', t('Aluminium'), 26.982],
  [14, 'Si', t('Silicon'), 28.085],
  [15, 'P', t('Phosphorus'), 30.974],
  [16, 'S', t('Sulfur'), 32.06],
  [17, 'Cl', t('Chlorine'), 35.45],
  [18, 'Ar', t('Argon'), 39.95],
  [19, 'K', t('Potassium'), 39.098],
  [20, 'Ca', t('Calcium'), 40.078],
  [21, 'Sc', t('Scandium'), 44.956],
  [22, 'Ti', t('Titanium'), 47.867],
  [23, 'V', t('Vanadium'), 50.942],
  [24, 'Cr', t('Chromium'), 51.996],
  [25, 'Mn', t('Manganese'), 54.938],
  [26, 'Fe', t('Iron'), 55.845],
  [27, 'Co', t('Cobalt'), 58.933],
  [28, 'Ni', t('Nickel'), 58.693],
  [29, 'Cu', t('Copper'), 63.546],
  [30, 'Zn', t('Zinc'), 65.38],
  [31, 'Ga', t('Gallium'), 69.723],
  [32, 'Ge', t('Germanium'), 72.63],
  [33, 'As', t('Arsenic'), 74.922],
  [34, 'Se', t('Selenium'), 78.971],
  [35, 'Br', t('Bromine'), 79.904],
  [36, 'Kr', t('Krypton'), 83.798],
  [37, 'Rb', t('Rubidium'), 85.468],
  [38, 'Sr', t('Strontium'), 87.62],
  [39, 'Y', t('Yttrium'), 88.906],
  [40, 'Zr', t('Zirconium'), 91.224],
  [41, 'Nb', t('Niobium'), 92.906],
  [42, 'Mo', t('Molybdenum'), 95.95],
  [43, 'Tc', t('Technetium'), 98, true],
  [44, 'Ru', t('Ruthenium'), 101.07],
  [45, 'Rh', t('Rhodium'), 102.91],
  [46, 'Pd', t('Palladium'), 106.42],
  [47, 'Ag', t('Silver'), 107.87],
  [48, 'Cd', t('Cadmium'), 112.41],
  [49, 'In', t('Indium'), 114.82],
  [50, 'Sn', t('Tin'), 118.71],
  [51, 'Sb', t('Antimony'), 121.76],
  [52, 'Te', t('Tellurium'), 127.6],
  [53, 'I', t('Iodine'), 126.9],
  [54, 'Xe', t('Xenon'), 131.29],
  [55, 'Cs', t('Caesium'), 132.91],
  [56, 'Ba', t('Barium'), 137.33],
  [57, 'La', t('Lanthanum'), 138.91],
  [58, 'Ce', t('Cerium'), 140.12],
  [59, 'Pr', t('Praseodymium'), 140.91],
  [60, 'Nd', t('Neodymium'), 144.24],
  [61, 'Pm', t('Promethium'), 145, true],
  [62, 'Sm', t('Samarium'), 150.36],
  [63, 'Eu', t('Europium'), 151.96],
  [64, 'Gd', t('Gadolinium'), 157.25],
  [65, 'Tb', t('Terbium'), 158.93],
  [66, 'Dy', t('Dysprosium'), 162.5],
  [67, 'Ho', t('Holmium'), 164.93],
  [68, 'Er', t('Erbium'), 167.26],
  [69, 'Tm', t('Thulium'), 168.93],
  [70, 'Yb', t('Ytterbium'), 173.05],
  [71, 'Lu', t('Lutetium'), 174.97],
  [72, 'Hf', t('Hafnium'), 178.49],
  [73, 'Ta', t('Tantalum'), 180.95],
  [74, 'W', t('Tungsten'), 183.84],
  [75, 'Re', t('Rhenium'), 186.21],
  [76, 'Os', t('Osmium'), 190.23],
  [77, 'Ir', t('Iridium'), 192.22],
  [78, 'Pt', t('Platinum'), 195.08],
  [79, 'Au', t('Gold'), 196.97],
  [80, 'Hg', t('Mercury'), 200.59],
  [81, 'Tl', t('Thallium'), 204.38],
  [82, 'Pb', t('Lead'), 207.2],
  [83, 'Bi', t('Bismuth'), 208.98],
  [84, 'Po', t('Polonium'), 209, true],
  [85, 'At', t('Astatine'), 210, true],
  [86, 'Rn', t('Radon'), 222, true],
  [87, 'Fr', t('Francium'), 223, true],
  [88, 'Ra', t('Radium'), 226, true],
  [89, 'Ac', t('Actinium'), 227, true],
  [90, 'Th', t('Thorium'), 232.04],
  [91, 'Pa', t('Protactinium'), 231.04],
  [92, 'U', t('Uranium'), 238.03],
  [93, 'Np', t('Neptunium'), 237, true],
  [94, 'Pu', t('Plutonium'), 244, true],
  [95, 'Am', t('Americium'), 243, true],
  [96, 'Cm', t('Curium'), 247, true],
  [97, 'Bk', t('Berkelium'), 247, true],
  [98, 'Cf', t('Californium'), 251, true],
  [99, 'Es', t('Einsteinium'), 252, true],
  [100, 'Fm', t('Fermium'), 257, true],
  [101, 'Md', t('Mendelevium'), 258, true],
  [102, 'No', t('Nobelium'), 259, true],
  [103, 'Lr', t('Lawrencium'), 266, true],
  [104, 'Rf', t('Rutherfordium'), 267, true],
  [105, 'Db', t('Dubnium'), 268, true],
  [106, 'Sg', t('Seaborgium'), 269, true],
  [107, 'Bh', t('Bohrium'), 270, true],
  [108, 'Hs', t('Hassium'), 269, true],
  [109, 'Mt', t('Meitnerium'), 278, true],
  [110, 'Ds', t('Darmstadtium'), 281, true],
  [111, 'Rg', t('Roentgenium'), 282, true],
  [112, 'Cn', t('Copernicium'), 285, true],
  [113, 'Nh', t('Nihonium'), 286, true],
  [114, 'Fl', t('Flerovium'), 289, true],
  [115, 'Mc', t('Moscovium'), 290, true],
  [116, 'Lv', t('Livermorium'), 293, true],
  [117, 'Ts', t('Tennessine'), 294, true],
  [118, 'Og', t('Oganesson'), 294, true],
];

export const ELEMENTS: ReadonlyArray<ElementInfo> = ROWS.map(([z, symbol, name, mass, massNumberOnly]) =>
  massNumberOnly ? { z, symbol, name, mass, massNumberOnly: true } : { z, symbol, name, mass }
);

export const ELEMENTS_BY_SYMBOL: ReadonlyMap<string, ElementInfo> = new Map(
  ELEMENTS.map((el) => [el.symbol, el])
);

/** Avogadro constant (exact, SI 2019), mol^-1. */
export const AVOGADRO = 6.02214076e23;

/** Formats an element's atomic weight the way a periodic table would, e.g. "12.011" or "[98]". */
export function formatAtomicMass(el: ElementInfo): string {
  return el.massNumberOnly ? `[${el.mass}]` : String(el.mass);
}

export interface FormulaElementCount {
  element: ElementInfo;
  count: number;
}

export interface ParsedFormula {
  /** Element counts in order of first appearance. */
  counts: FormulaElementCount[];
  molarMass: number;
  /** True when any element uses a mass number rather than a standard atomic weight. */
  usesMassNumbers: boolean;
}

export class FormulaError extends Error {
  readonly token: string;
  readonly index: number;
  constructor(message: string, token: string, index: number) {
    super(message);
    this.name = 'FormulaError';
    this.token = token;
    this.index = index;
  }
}

const OPENERS: Record<string, string> = { '(': ')', '[': ']', '{': '}' };
const CLOSERS = new Set([')', ']', '}']);
const HYDRATE_DOTS = new Set(['·', '•', '⋅', '∙', '*', '.']);
const SUBSCRIPT_DIGITS = '₀₁₂₃₄₅₆₇₈₉';

/** Greek capitals that look like Latin ones: Η2Ο typed on a Greek keyboard is still water. */
const GREEK_LOOKS = 'ΑΒΕΖΗΙΚΜΝΟΡΤΥΧ', LATIN_LOOKS = 'ABEZHIKMNOPTYX';

/** Converts Unicode subscript digits and Greek look-alikes to ASCII and strips whitespace. */
export function normaliseFormulaInput(raw: string): string {
  let out = '';
  for (const ch of raw) {
    const sub = SUBSCRIPT_DIGITS.indexOf(ch), greek = GREEK_LOOKS.indexOf(ch);
    if (sub >= 0) out += String(sub);
    else if (greek >= 0) out += LATIN_LOOKS[greek];
    else if (!/\s/.test(ch)) out += ch;
  }
  return out;
}

const MAX_FORMULA_LENGTH = 160;
const MAX_MULTIPLIER = 100000;

/**
 * Parses a chemical formula such as `CuSO4·5H2O`, `Ca(OH)2`, `K4[Fe(CN)6]` or
 * `(NH4)2SO4`. Element symbols are case-sensitive. Throws `FormulaError`
 * naming the offending token on invalid input.
 */
export function parseFormula(raw: string): ParsedFormula {
  const src = normaliseFormulaInput(raw);
  if (!src) throw new FormulaError(t('Enter a chemical formula, e.g. H2O.'), '', 0);
  if (src.length > MAX_FORMULA_LENGTH) {
    throw new FormulaError(t('Formula is too long (max {MAX_FORMULA_LENGTH} characters).', { MAX_FORMULA_LENGTH }), '', 0);
  }

  let i = 0;
  const totals = new Map<string, number>();
  const order: string[] = [];

  const readInteger = (): number | null => {
    const start = i;
    while (i < src.length && src[i] >= '0' && src[i] <= '9') i += 1;
    if (i === start) return null;
    const digits = src.slice(start, i);
    const n = Number(digits);
    if (n === 0) throw new FormulaError(t('Subscript "{digits}" must be 1 or more.', { digits }), digits, start);
    if (n > MAX_MULTIPLIER) throw new FormulaError(t('Number "{digits}" is too large.', { digits }), digits, start);
    return n;
  };

  /** Coefficient after a hydrate dot; allows decimals such as 0.5 (hemihydrate). */
  const readCoefficient = (): number => {
    const start = i;
    while (i < src.length && src[i] >= '0' && src[i] <= '9') i += 1;
    if (i === start) return 1;
    if (src[i] === '.' && src[i + 1] >= '0' && src[i + 1] <= '9') {
      i += 1;
      while (i < src.length && src[i] >= '0' && src[i] <= '9') i += 1;
    }
    const text = src.slice(start, i);
    const n = Number(text);
    if (!(n > 0)) throw new FormulaError(t('Coefficient "{text}" must be greater than 0.', { text }), text, start);
    if (n > MAX_MULTIPLIER) throw new FormulaError(t('Coefficient "{text}" is too large.', { text }), text, start);
    return n;
  };

  /** Parses a sequence of groups until a closer, hydrate dot or end; returns local counts. */
  const parseSequence = (closer: string | null, openIndex: number): Map<string, number> => {
    const local = new Map<string, number>();
    const add = (sym: string, n: number) => {
      local.set(sym, (local.get(sym) ?? 0) + n);
    };
    let sawGroup = false;

    while (i < src.length) {
      const ch = src[i];

      if (CLOSERS.has(ch)) {
        if (closer === null) {
          throw new FormulaError(t('Unexpected "{ch}" with no matching opening bracket.', { ch }), ch, i);
        }
        if (ch !== closer) {
          throw new FormulaError(
            t('Mismatched bracket: "{v}" is closed by "{ch}" (expected "{closer}").', { v: src[openIndex], ch, closer }),
            ch,
            i
          );
        }
        if (!sawGroup) throw new FormulaError(t('Empty brackets "{v}{ch}".', { v: src[openIndex], ch }), ch, i);
        return local;
      }

      if (HYDRATE_DOTS.has(ch)) {
        if (closer !== null) {
          throw new FormulaError(
            t('Hydrate dot "{ch}" cannot appear inside brackets — close "{v}" first.', { ch, v: src[openIndex] }),
            ch,
            i
          );
        }
        break;
      }

      if (ch in OPENERS) {
        const open = i;
        i += 1;
        const inner = parseSequence(OPENERS[ch], open);
        if (i >= src.length) {
          throw new FormulaError(t('Unclosed "{ch}" — add a matching "{v}".', { ch, v: OPENERS[ch] }), ch, open);
        }
        i += 1; // consume closer
        const mult = readInteger() ?? 1;
        inner.forEach((n, sym) => add(sym, n * mult));
        sawGroup = true;
        continue;
      }

      if (ch >= 'A' && ch <= 'Z') {
        const start = i;
        let sym = ch;
        i += 1;
        if (i < src.length && src[i] >= 'a' && src[i] <= 'z') {
          sym += src[i];
          i += 1;
        }
        if (!ELEMENTS_BY_SYMBOL.has(sym)) {
          throw new FormulaError(t('Unknown element symbol "{sym}".', { sym }), sym, start);
        }
        add(sym, readInteger() ?? 1);
        sawGroup = true;
        continue;
      }

      if (ch >= 'a' && ch <= 'z') {
        const start = i;
        let word = ch;
        if (i + 1 < src.length && src[i + 1] >= 'a' && src[i + 1] <= 'z') word += src[i + 1];
        const capitalised = word[0].toUpperCase() + word.slice(1);
        const single = ch.toUpperCase();
        const hint = ELEMENTS_BY_SYMBOL.has(capitalised)
          ? ' ' + t('Did you mean “{symbol}”?', { symbol: capitalised })
          : ELEMENTS_BY_SYMBOL.has(single)
          ? ' ' + t('Did you mean “{symbol}”?', { symbol: single })
          : '';
        throw new FormulaError(
          t('Unknown token "{word}" — symbols are case-sensitive and start with a capital letter.{hint}', { word, hint }),
          word,
          start
        );
      }

      if (ch >= '0' && ch <= '9') {
        const start = i;
        while (i < src.length && src[i] >= '0' && src[i] <= '9') i += 1;
        const digits = src.slice(start, i);
        throw new FormulaError(
          sawGroup
            ? t('Unexpected number “{digits}”.', { digits })
            : t('Unexpected number “{digits}” — a leading coefficient is only allowed after a hydrate dot (e.g. CuSO4·5H2O).', { digits }),
          digits,
          start
        );
      }

      throw new FormulaError(t('Unexpected character "{ch}".', { ch }), ch, i);
    }

    if (closer !== null) {
      throw new FormulaError(t('Unclosed "{v}" — add a matching "{closer}".', { v: src[openIndex], closer }), src[openIndex], openIndex);
    }
    if (!sawGroup) {
      const tok = src[i] ?? '';
      throw new FormulaError(
        i >= src.length ? 'Missing formula after the hydrate dot.' : t('Missing formula before “{token}”.', { token: tok }),
        tok,
        i
      );
    }
    return local;
  };

  let partIndex = 0;
  while (i <= src.length) {
    const coefficient = partIndex === 0 ? 1 : readCoefficient();
    const part = parseSequence(null, 0);
    part.forEach((n, sym) => {
      if (!totals.has(sym)) order.push(sym);
      totals.set(sym, (totals.get(sym) ?? 0) + n * coefficient);
    });
    if (i >= src.length) break;
    // src[i] is a hydrate dot
    i += 1;
    partIndex += 1;
    if (i >= src.length) throw new FormulaError(t('Missing formula after the hydrate dot.'), src[i - 1], i - 1);
  }

  let molarMass = 0;
  let usesMassNumbers = false;
  const counts: FormulaElementCount[] = order.map((sym) => {
    const element = ELEMENTS_BY_SYMBOL.get(sym) as ElementInfo;
    const count = totals.get(sym) ?? 0;
    molarMass += element.mass * count;
    if (element.massNumberOnly) usesMassNumbers = true;
    return { element, count };
  });

  return { counts, molarMass, usesMassNumbers };
}
