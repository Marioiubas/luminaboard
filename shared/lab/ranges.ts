import { ECONOMICS } from '../sim/economics';

/**
 * How far each setting of an experiment goes: the ends and the step of its slider. An exercise with
 * the teacher's own numbers stays inside them, so that it can always be shown in its experiment.
 * tests/ownNumbers.test.ts keeps this table the same as the sliders on the screen.
 */
export type Range = readonly [min: number, max: number, step: number];

const LAB_RANGES: Record<string, Record<string, Range>> = {
  motion: { x0: [-50, 50, 1], v0: [-20, 20, 0.5], a: [-5, 5, 0.1], T: [2, 20, 1] },
  projectile: { v0: [1, 50, 1], angle: [0, 85, 1], h: [0, 80, 1] },
  freefall: { h: [0, 200, 1], v0: [-20, 20, 1], m: [0.5, 10, 0.5] },
  pendulum: { L: [0.2, 5, 0.1], a: [2, 80, 1], m: [0.5, 10, 0.5] },
  circular: { r: [0.5, 10, 0.5], v: [0.5, 20, 0.5], m: [0.5, 10, 0.5] },
  incline: { m: [0.5, 10, 0.5], angle: [5, 60, 1], mus: [0, 1.2, 0.05], muk: [0, 1.2, 0.05] },
  circuit: { E: [1, 24, 1], r: [0, 5, 0.5], r1: [1, 30, 1], r2: [1, 30, 1] },
  gas: { n: [0.5, 1.2, 0.1], T: [150, 600, 10], V: [8, 50, 1] },
  collision: { m1: [0.5, 10, 0.5], m2: [0.5, 10, 0.5], u1: [-20, 20, 0.5], u2: [-20, 20, 0.5] },
  oscillation: { D: [10, 200, 5], m: [0.5, 5, 0.5], b: [0, 2, 0.1], A: [0.05, 0.3, 0.05] },
  waves: { A: [0.05, 0.2, 0.01], f: [0.1, 2, 0.1], L: [1, 6, 0.5] },
  refraction: { angle: [0, 89, 1] },
  orbit: { h: [200, 36000, 100], v: [1, 12, 0.05] },
  magnetic: { q: [0.5, 10, 0.5], m: [1, 10, 0.5], v: [20, 300, 5], B: [0.1, 2, 0.05] },
  induction: { N: [10, 400, 10], B: [0.1, 1.5, 0.05], A: [50, 500, 10], f: [0.1, 3, 0.1], R: [1, 50, 1] },
  rolling: { angle: [3, 35, 1], L: [1, 10, 0.5] },
  photoelectric: { l: [150, 700, 5], I: [1, 10, 1], U: [-5, 5, 0.1] },
  doppler: { f: [100, 2000, 10], vs: [0, 300, 2], vo: [-100, 100, 2] },
  carnot: { Th: [350, 900, 10], Tc: [200, 340, 5], ratio: [1.2, 4, 0.1], n: [0.5, 3, 0.5] },
  atom: { p: [1, 20, 1], n: [0, 24, 1] },
  rate: { T: [278, 338, 5], c: [0.2, 2, 0.1] },
  titration: { ca: [0.05, 0.18, 0.01], pka: [3, 8, 0.1], vb: [0, 50, 0.1] },
  solution: { c1: [0.1, 4, 0.1], v1: [10, 400, 10], w: [0, 400, 10], c2: [0, 4, 0.1], v2: [10, 400, 10] },
  organic: { n: [1, 8, 1] },
  calorimetry: { g: [0.5, 15, 0.5], w: [50, 250, 10], T0: [5, 40, 1] },
  buffer: { acid: [0.01, 0.5, 0.01], salt: [0.01, 0.5, 0.01], V: [0.5, 5, 0.5] },
  'equilibrium-table': { n1: [0, 5, 0.1], n2: [0, 5, 0.1], n3: [0, 5, 0.1], n4: [0, 5, 0.1], V: [1, 20, 0.5] },
  'acid-table': { pk: [1, 10, 0.1], ca: [0.01, 1, 0.01], va: [10, 1000, 10], cb: [0.01, 1, 0.01], vb: [0, 1000, 10] },
  derivative: { x0: [-4, 4, 0.05], h: [-2, 2, 0.01] },
  integral: { a: [0, 6, 0.5], b: [0, 6, 0.5], n: [1, 100, 1] },
  'unit-circle': { deg: [0, 360, 1] },
  transform: { a: [-3, 3, 0.5], b: [-3, 3, 0.5], c: [-5, 5, 0.5], d: [-4, 4, 0.5] },
  conics: { a: [1, 6, 0.5], b: [1, 6, 0.5], p: [1, 8, 0.5], at: [0, 100, 1] },
  quadratic: { a: [-4, 4, 0.25], b: [-8, 8, 0.5], c: [-8, 8, 0.5] },
  vectors: { ax: [-9, 9, 0.5], ay: [-6, 6, 0.5], bx: [-9, 9, 0.5], by: [-6, 6, 0.5], k: [-3, 3, 0.5], l: [-3, 3, 0.5] },
  'linear-system': { a1: [-6, 6, 1], b1: [-6, 6, 1], c1: [-12, 12, 1], a2: [-6, 6, 1], b2: [-6, 6, 1], c2: [-12, 12, 1] },
  progressions: { a: [-10, 10, 0.5], d: [-5, 5, 0.5], l: [-2, 2, 0.1], n: [2, 20, 1] },
  statistics: { classes: [2, 12, 1], add: [-10, 10, 0.5], times: [0.5, 3, 0.1] },
  probability: { p: [0.05, 0.95, 0.05], watch: [2, 12, 1] },
  selection: { start: [0, 50, 1], dose: [10, 99, 1], gen: [0, 25, 1] },
  sorting: { n: [4, 16, 1], speed: [1, 20, 1] },
  search: { n: [5, 24, 1] },
  binary: { n: [0, 255, 1] },
  tree: { find: [1, 99, 1] },
};

/** Settings that count things. Every other one may take a value between two steps of its slider. */
const WHOLE = new Set(['atom.p', 'atom.n', 'atom.e', 'organic.n', 'induction.N', 'integral.n', 'progressions.n', 'statistics.classes', 'probability.watch', 'selection.gen', 'sorting.n', 'search.n', 'binary.n', 'tree.find',
  'linear-system.a1', 'linear-system.b1', 'linear-system.c1', 'linear-system.a2', 'linear-system.b2', 'linear-system.c2']);
export const isWhole = (lab: string, k: string): boolean => WHOLE.has(`${lab}.${k}`);

export function rangeOf(lab: string, k: string): Range | undefined {
  const p = k.startsWith('p_') ? ECONOMICS[lab]?.params.find((x) => `p_${x.id}` === k) : undefined;
  return p ? [p.min, p.max, p.step ?? (p.max - p.min) / 100] : LAB_RANGES[lab]?.[k];
}
export const rangedLabs = (): Record<string, Record<string, Range>> => LAB_RANGES;
