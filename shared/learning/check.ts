/**
 * Before and after: did the class get better at one thing?
 *
 * Each student writes one of two versions before the teaching and the other one after it. Half begin
 * with the first version and half with the second. A version that happens to be harder then lowers the
 * «before» of one half and the «after» of the other, and the mean of the two halves is free of it.
 *
 * Only students who wrote both count. Nothing here shows why a class got better.
 */

/** One paper of a check, among the class papers. */
export interface CheckPart {
  id: string;
  round: 1 | 2;
  version: 1 | 2;
  subjectId: string;
  /** The sections it asks about. */
  refs: string[];
  /** What the teacher reads: the chapter or the section. */
  about: string;
}

/** A student who wrote both. Shares of the marks, 0 to 1. */
export interface CheckPair { student: string; first: 1 | 2; before: number; after: number }

export interface CheckChange {
  /** Students who wrote both versions. */
  n: number;
  before: number;
  after: number;
  /** after − before, the same for both versions. */
  change: number;
  /** Where the true change is, 19 times in 20. Missing with too few students. */
  low?: number;
  high?: number;
  /** few: too few to say. unclear: chance alone could give this. */
  verdict: 'up' | 'down' | 'unclear' | 'few';
  /** Students whose own mark rose, stayed or fell. */
  up: number;
  same: number;
  down: number;
}

/** Fewer in either half than this, and one student decides the result. */
export const EACH_HALF = 3;

const mean = (xs: number[]) => xs.reduce((a, x) => a + x, 0) / xs.length;
const spread = (xs: number[]) => { const m = mean(xs); return xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1); };
/** The limit of Student's t for 95%, two-sided. */
const T95 = [12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179, 2.16, 2.145, 2.131, 2.12, 2.11, 2.101, 2.093, 2.086, 2.08, 2.074, 2.069, 2.064, 2.06, 2.056, 2.052, 2.048, 2.045, 2.042];
/** Between two rows, the one that asks for more. */
const limit = (df: number): number => T95[Math.max(0, Math.floor(df) - 1)] ?? (df < 60 ? 2.042 : 2);

export function checkChange(pairs: CheckPair[]): CheckChange | null {
  if (!pairs.length) return null;
  const halves = ([1, 2] as const).map((v) => pairs.filter((p) => p.first === v));
  const near = (d: number) => Math.abs(d) < 0.005;
  const count = { up: 0, same: 0, down: 0 };
  for (const p of pairs) count[near(p.after - p.before) ? 'same' : p.after > p.before ? 'up' : 'down']++;
  if (halves.some((h) => h.length < EACH_HALF)) {
    const before = mean(pairs.map((p) => p.before)), after = mean(pairs.map((p) => p.after));
    return { n: pairs.length, before, after, change: after - before, verdict: 'few', ...count };
  }
  const before = mean(halves.map((h) => mean(h.map((p) => p.before)))), after = mean(halves.map((h) => mean(h.map((p) => p.after))));
  const change = after - before;
  const parts = halves.map((h) => spread(h.map((p) => p.after - p.before)) / h.length);
  const sum = parts[0] + parts[1];
  // Welch: the halves need not be spread alike.
  const df = sum ? sum ** 2 / parts.reduce((a, v, i) => a + v ** 2 / (halves[i].length - 1), 0) : pairs.length - 2;
  const reach = (limit(df) * Math.sqrt(sum)) / 2;
  const low = Math.max(-1, change - reach), high = Math.min(1, change + reach);
  return { n: pairs.length, before, after, change, low, high, verdict: low > 0 && !near(change) ? 'up' : high < 0 && !near(change) ? 'down' : 'unclear', ...count };
}

/** One check of a class, for its teacher. */
export interface ClassCheck {
  id: string;
  about: string;
  subjectId: string;
  title: string;
  /** The lesson each round was given in, and its papers. */
  rounds: Array<{ round: 1 | 2; roomCode: string; at: number; open: boolean; released: boolean; link: { id: string; token: string }; papers: string[]; started: number; handed: number; /** Handed in, with an answer the app could not read. */ waiting: number }>;
  change: CheckChange | null;
  pairs: Array<CheckPair & { key: string }>;
  /** Who wrote only one of the two, or the same version twice. */
  onlyBefore: string[];
  onlyAfter: string[];
}
