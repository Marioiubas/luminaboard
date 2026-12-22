/** What to go back to, from past papers, with the papers that say so. */
import type { SectionScore } from './types';
import { WEAK } from './scores';

export interface PastPaper { subjectId: string; at: number; sections: SectionScore[] }
export interface Advice {
  subjectId: string;
  /** Section of the book, as in the decision: `2433/2.6`. */
  ref: string;
  got: number;
  max: number;
  /** Newest first. */
  from: Array<{ at: number; got: number; max: number }>;
  /** Too few marks to be sure. */
  thin: boolean;
}
/** Fewer marks than this say little about a section. */
const ENOUGH = 6;
const NEWEST = 4;

/**
 * Only the last papers that asked about a section count, so an old weakness that was mended goes away.
 * The most marks lost comes first: that is where a student gains most.
 */
export function adviceFrom(papers: PastPaper[]): Advice[] {
  const by = new Map<string, Advice>();
  for (const p of [...papers].sort((a, b) => b.at - a.at)) for (const s of p.sections) {
    if (!(s.max > 0)) continue;
    const key = `${p.subjectId}|${s.at}`;
    const a = by.get(key) ?? { subjectId: p.subjectId, ref: s.at, got: 0, max: 0, from: [], thin: false };
    if (a.from.length >= NEWEST) continue;
    a.from.push({ at: p.at, got: s.got, max: s.max });
    by.set(key, a);
  }
  const out: Advice[] = [];
  for (const a of by.values()) {
    a.got = Math.round(a.from.reduce((n, f) => n + f.got, 0) * 100) / 100;
    a.max = Math.round(a.from.reduce((n, f) => n + f.max, 0) * 100) / 100;
    const last = a.from[0];
    if (a.got / a.max >= WEAK || (last.max >= ENOUGH && last.got / last.max >= 0.85)) continue;
    out.push({ ...a, thin: a.max < ENOUGH });
  }
  return out.sort((a, b) => Number(a.thin) - Number(b.thin) || b.max - b.got - (a.max - a.got) || a.got / a.max - b.got / b.max);
}
