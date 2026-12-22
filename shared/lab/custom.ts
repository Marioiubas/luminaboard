/** "Your own experiment": which letters of a formula become sliders, and how they are kept. */
export interface Param { name: string; value: number; min: number; max: number }

const TAKEN = ['sqrt', 'sin', 'cos', 'tan', 'abs', 'exp', 'log', 'ln', 'συν', 'ημ', 'εφ', 'pi', 'π', 'e', 'x', 't'];

/** The letters that are not a function, a constant or the variable: "a·e^(-b·t)·cos(w·t)" → a, b, w. */
export function freeLetters(text: string): string[] {
  const out: string[] = [];
  for (const [word] of text.replace(/\d(?:\.\d+)?e[+-]?\d+/gi, ' ').toLowerCase().matchAll(/[a-zα-ωάέήίόύώ]+/g)) {
    let rest = word;
    while (rest) {
      const known = TAKEN.find((n) => rest.startsWith(n));
      if (!known && !out.includes(rest[0])) out.push(rest[0]);
      rest = rest.slice(known ? known.length : 1);
    }
  }
  return out;
}

export const defaultParam = (name: string): Param => ({ name, value: 1, min: -5, max: 5 });

export function readParams(text: string): Param[] {
  return text.split(';').map((row) => row.split(',')).filter((r) => r.length === 4 && /^\p{L}$/u.test(r[0]) && r.slice(1).every((n) => n !== '' && Number.isFinite(Number(n))) && Number(r[2]) < Number(r[3]))
    .map(([name, value, min, max]) => ({ name, value: Math.min(Number(max), Math.max(Number(min), Number(value))), min: Number(min), max: Number(max) }));
}

export const writeParams = (ps: Param[]): string => ps.map((p) => [p.name, p.value, p.min, p.max].join(',')).join(';');
