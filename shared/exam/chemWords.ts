/** Chemical formulas and names typed by a student: subscripts, Greek capitals that look like Latin ones, endings and articles do not count. */

const TWIN: Record<string, string> = { Α: 'A', Β: 'B', Ε: 'E', Ζ: 'Z', Η: 'H', Ι: 'I', Κ: 'K', Μ: 'M', Ν: 'N', Ο: 'O', Ρ: 'P', Τ: 'T', Υ: 'Y', Χ: 'X', α: 'a', ε: 'e', ι: 'i', κ: 'k', ο: 'o', ρ: 'p', υ: 'u' };
const isFormula = (s: string) => /^[A-Z(][A-Za-z0-9()]*$/.test(s);
/** Capital and small letters stay: Co is cobalt and CO is not. */
const bareFormula = (s: string) => s.normalize('NFKC').replace(/[Α-ω]/g, (c) => TWIN[c] ?? c).replace(/[\s_{}$]/g, '');
const SMALL = new Set(['του', 'τησ', 'το', 'τον', 'των', 'ο', 'η']);
/** «Χλωριούχος σίδηρος (III)» and «χλωριούχο σίδηρο ΙΙΙ» come out the same. */
const bareName = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ς/g, 'σ').replace(/i/g, 'ι').replace(/v/g, 'ν').replace(/[^α-ω]+/g, ' ').trim()
  .split(' ').filter((w) => !SMALL.has(w)).map((w) => w.replace(/σ$/, '')).join('');

export const sameChem = (said: string, want: string[]): boolean => want.some((w) => {
  const [a, b] = isFormula(w) ? [bareFormula(said), bareFormula(w)] : [bareName(said), bareName(w)];
  return b !== '' && a === b;
});
