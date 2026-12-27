/** Guided practice: what to study today, from the student's own papers and from what they practised here. */
import { adviceFrom, type Advice, type PastPaper } from './advice';
import type { ExamPaperView, ItemMark } from './types';

/** One question of guided practice. `right`: at the first try, without seeing the solution. `end`: with it the section was finished for that day. */
export interface StudyRow { subjectId: string; ref: string; at: number; right: boolean; end?: true }
export interface Today {
  subjectId: string;
  ref: string;
  /** due: learned, and it is time to see whether it stayed. going: begun and not finished. weak: papers lost marks here. */
  why: 'due' | 'going' | 'weak';
  /** due and going: when it was last practised. */
  last?: number;
  /** weak: the marks and the papers behind it. */
  marks?: Pick<Advice, 'got' | 'max' | 'from' | 'thin'>;
}

/** Days until a section comes back, after the first time it went well, the second, … */
export const RETURNS = [1, 3, 7, 21];
const DAY = 86_400_000;
/** What was left half way longer ago than this is not «going on». */
const STALE = 14 * DAY;
/** Harder as it goes well: 0 ideas, 1 a short question, 2 an exercise. */
export type Level = 0 | 1 | 2;
export const nextLevel = (level: Level, right: boolean): Level => (right ? Math.min(2, level + 1) : level) as Level;
/** Two in a row at the first try, after a few questions; when it only comes back, two are enough. */
export const finished = (right: boolean[], back: boolean): boolean => right.length >= (back ? 2 : 3) && right.slice(-2).every(Boolean);

const midnight = (at: number) => new Date(at).setHours(0, 0, 0, 0);
/** The day a finished section comes back; null when it was never finished. A mistake since then starts the days over. */
export function returnsOn(rows: StudyRow[]): number | null {
  const mine = [...rows].sort((a, b) => a.at - b.at), last = mine.filter((r) => r.end).at(-1);
  if (!last) return null;
  const wrong = mine.filter((r) => !r.right).at(-1)?.at ?? 0;
  const times = Math.max(1, mine.filter((r) => r.end && r.at > wrong).length);
  return midnight(last.at + RETURNS[Math.min(times, RETURNS.length) - 1] * DAY + DAY / 24);
}

/** What comes back first, then what was begun, then where papers lost most marks. */
export function today(papers: PastPaper[], rows: StudyRow[], now: number): { now: Today[]; later: Array<{ subjectId: string; ref: string; on: number }> } {
  const by = new Map<string, StudyRow[]>();
  for (const r of rows) by.set(`${r.subjectId}|${r.ref}`, [...(by.get(`${r.subjectId}|${r.ref}`) ?? []), r]);
  const due: Today[] = [], going: Today[] = [], later: Array<{ subjectId: string; ref: string; on: number }> = [];
  const busy = new Set<string>();
  for (const [key, mine] of by) {
    const { subjectId, ref } = mine[0], last = Math.max(...mine.map((r) => r.at)), end = Math.max(0, ...mine.filter((r) => r.end).map((r) => r.at));
    if (last > end) { if (now - last < STALE) { going.push({ subjectId, ref, why: 'going', last }); busy.add(key); } continue; }
    // A paper written since then knows better.
    if (adviceFrom(papers.filter((p) => p.at > end)).some((a) => a.subjectId === subjectId && a.ref === ref)) continue;
    busy.add(key);
    const on = returnsOn(mine)!;
    if (now >= on) due.push({ subjectId, ref, why: 'due', last }); else later.push({ subjectId, ref, on });
  }
  const weak = adviceFrom(papers).filter((a) => !busy.has(`${a.subjectId}|${a.ref}`)).map((a): Today => ({ subjectId: a.subjectId, ref: a.ref, why: 'weak', marks: { got: a.got, max: a.max, from: a.from, thin: a.thin } }));
  const old = (a: Today, b: Today) => (a.last ?? 0) - (b.last ?? 0);
  return { now: [...due.sort(old), ...going.sort((a, b) => old(b, a)), ...weak], later: later.sort((a, b) => a.on - b.on) };
}

/* ---------- One question ---------- */

/** What a wrong answer hears before the solution: whether, where and why, never what is right. */
export interface Hint { id: string; state: ItemMark['state']; note?: ItemMark['note']; tests?: ItemMark['tests']; slip?: string; lines?: boolean[]; accents?: boolean[]; /** How many lines were right, when saying which would give the answer. */ some?: [right: number, of: number] }
/** `token` holds the question with its answers and what has happened; only the server opens it. */
export interface TutorQuestion { paper: ExamPaperView; token: string }
export type TutorAnswer =
  | { done: false; token: string; hints: Hint[]; /** Nothing the app could read: it did not count as a try. */ unread?: true }
  | { done: true; token: string; marks: ItemMark[]; right: boolean };
export interface Said { who: 'me' | 'tutor'; text: string }
export const MAX_ASK = 600;

/** What an AI thinks of the lines that no program could prove: an opinion, never a proof. */
export type FitAnswer =
  | { fits: 'yes' | 'unsure' }
  /** `words`: the phrase that `line` does not fit. `own`: they are the student's, on that line, and not of the exercise. */
  | { fits: 'no'; line: number; words: string; own?: true; ask?: string };
