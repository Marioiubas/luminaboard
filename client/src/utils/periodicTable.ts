/** Where each element sits in the table, its family and its electrons, worked out from Z. */

export type Family = 'nonmetal' | 'noble' | 'alkali' | 'alkaline' | 'metalloid' | 'halogen' | 'transition' | 'post' | 'lanthanide' | 'actinide';

const NOBLE = [2, 10, 18, 36, 54, 86, 118];
const NOBLE_SYMBOLS = ['He', 'Ne', 'Ar', 'Kr', 'Xe', 'Rn'];

/** Row and column (from 1). The lanthanides and actinides stand below, in rows 9 and 10. */
export function placeOf(z: number): { row: number; column: number } {
  if (z >= 57 && z <= 71) return { row: 9, column: z - 57 + 3 };
  if (z >= 89 && z <= 103) return { row: 10, column: z - 89 + 3 };
  const row = NOBLE.findIndex((n) => z <= n) + 1, end = NOBLE[row - 1], start = row === 1 ? 1 : NOBLE[row - 2] + 1;
  if (z === 1) return { row, column: 1 };
  return { row, column: z - start < 2 && row > 1 ? z - start + 1 : 18 - (end - z) };
}

export function familyOf(z: number): Family {
  if (z >= 57 && z <= 71) return 'lanthanide';
  if (z >= 89 && z <= 103) return 'actinide';
  if ([5, 14, 32, 33, 51, 52].includes(z)) return 'metalloid';
  if ([1, 6, 7, 8, 15, 16, 34].includes(z)) return 'nonmetal';
  const { column } = placeOf(z);
  return column === 18 ? 'noble' : column === 17 ? 'halogen' : column === 1 ? 'alkali' : column === 2 ? 'alkaline' : column <= 12 ? 'transition' : 'post';
}

export interface Subshell { n: number; l: 0 | 1 | 2 | 3; electrons: number }

/** The order in which subshells fill: by n + l, then by n. */
const ORDER = [[1, 0], [2, 0], [2, 1], [3, 0], [3, 1], [4, 0], [3, 2], [4, 1], [5, 0], [4, 2], [5, 1], [6, 0], [4, 3], [5, 2], [6, 1], [7, 0], [5, 3], [6, 2], [7, 1]] as const;
/** Atoms that do not follow it: how many electrons their outer subshells have in fact. */
const EXCEPTIONS: Record<number, Record<string, number>> = {
  24: { '3d': 5, '4s': 1 }, 29: { '3d': 10, '4s': 1 },
  41: { '4d': 4, '5s': 1 }, 42: { '4d': 5, '5s': 1 }, 44: { '4d': 7, '5s': 1 }, 45: { '4d': 8, '5s': 1 }, 46: { '4d': 10, '5s': 0 }, 47: { '4d': 10, '5s': 1 },
  57: { '4f': 0, '5d': 1 }, 58: { '4f': 1, '5d': 1 }, 64: { '4f': 7, '5d': 1 }, 78: { '5d': 9, '6s': 1 }, 79: { '5d': 10, '6s': 1 },
  89: { '5f': 0, '6d': 1 }, 90: { '5f': 0, '6d': 2 }, 91: { '5f': 2, '6d': 1 }, 92: { '5f': 3, '6d': 1 }, 93: { '5f': 4, '6d': 1 }, 96: { '5f': 7, '6d': 1 }, 103: { '6d': 0, '7p': 1 },
};
export const nameOf = (s: Pick<Subshell, 'n' | 'l'>): string => `${s.n}${'spdf'[s.l]}`;

export function subshellsOf(z: number): Subshell[] {
  let left = z;
  const by = new Map<string, Subshell>();
  for (const [n, l] of ORDER) {
    const electrons = Math.min(left, 4 * l + 2);
    left -= electrons;
    by.set(nameOf({ n, l }), { n, l, electrons });
  }
  for (const [name, electrons] of Object.entries(EXCEPTIONS[z] ?? {})) by.get(name)!.electrons = electrons;
  return [...by.values()].filter((s) => s.electrons).sort((a, b) => a.n - b.n || a.l - b.l);
}

/** In full up to krypton, which is as far as the school goes; from there on after the noble gas before it. */
export function configurationOf(z: number): { core: string | null; rest: Subshell[] } {
  const all = subshellsOf(z);
  if (z <= 36) return { core: null, rest: all };
  const at = NOBLE.filter((n) => n < z).length - 1, inside = new Set(subshellsOf(NOBLE[at]).map(nameOf));
  return { core: NOBLE_SYMBOLS[at], rest: all.filter((s) => !inside.has(nameOf(s))) };
}

/** Electrons in K, L, M… */
export function shellsOf(z: number): number[] {
  const out: number[] = [];
  for (const s of subshellsOf(z)) out[s.n - 1] = (out[s.n - 1] ?? 0) + s.electrons;
  return out;
}
