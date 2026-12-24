/** A trial with a few φροντιστήρια. What counts as success is written down and agreed before the first lesson, and cannot be changed after. */
export const MEASURES = ['lessons', 'clean', 'lost', 'again', 'answered', 'better'] as const;
export type Measure = (typeof MEASURES)[number];
export type Targets = Record<Measure, number>;
/** What we ask of ourselves unless the owner writes something else. `less`: the smaller the better. */
export const RULES: Record<Measure, { target: number; min: number; max: number; less?: true }> = {
  lessons: { target: 8, min: 1, max: 60 },
  clean: { target: 90, min: 1, max: 100 },
  lost: { target: 3, min: 0, max: 20, less: true },
  again: { target: 75, min: 1, max: 100 },
  answered: { target: 80, min: 1, max: 100 },
  better: { target: 15, min: 1, max: 100 },
};
/** Fewer lessons than this say nothing. */
export const ENOUGH = 3;
/** Numbers about fewer students than this are not kept: somebody could tell who they are. */
export const CROWD = 5;
export const MAX_SAY = 600;

export type Again = 'yes' | 'changes' | 'no';
/** What the classroom itself knows about the lesson. Counts only. */
export interface LessonNumbers {
  students: number;
  /** Of those, how many answered some question. Not there when nothing was asked. */
  answered?: number;
  /** The ready lesson that was taught. */
  ready?: string;
  /** Right answers before and after, over the ideas asked twice. */
  ideas?: { asked: number; before: number; after: number };
}
export interface PilotReport extends LessonNumbers { id: string; at: number; stopped: boolean; lost: number; again: Again; note?: string }
/** The same test in two classes, one with the app and one without. Means out of 100. */
export interface Comparison { with: { n: number; before: number; after: number }; without: { n: number; before: number; after: number }; sameTeacher: boolean; at: number }
export interface Agreement { who: string; role: string; at: number }
export interface PilotSite { id: string; name: string; weeks: number; targets: Targets; open: boolean; createdAt: number; agreed?: Agreement; compare?: Comparison }
export interface Result { measure: Measure; target: number; /** Null: nothing to count yet. */ value: number | null; /** Lessons it comes from. */ of: number; /** Null: too few lessons to say. */ met: boolean | null }

export interface PilotDesk { site: PilotSite; results: Result[]; reports: PilotReport[] }
export interface PilotOverview { sites: Array<PilotDesk & { token: string }>; /** Of all the schools together, against our own targets. */ all: Result[] }

const median = (v: number[]): number => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const share = (n: number, of: number): number => Math.round((100 * n) / of);
const sum = <T,>(rows: T[], of: (r: T) => number): number => rows.reduce((s, r) => s + of(r), 0);

export function resultsOf(reports: PilotReport[], targets: Targets): Result[] {
  const asked = reports.filter((r) => r.answered !== undefined && r.students > 0), twice = reports.filter((r) => r.ideas?.asked);
  const right = (key: 'before' | 'after') => (100 * sum(twice, (r) => r.ideas![key])) / sum(twice, (r) => r.ideas!.asked);
  const of: Record<Measure, [PilotReport[], () => number]> = {
    lessons: [reports, () => reports.length],
    clean: [reports, () => share(reports.filter((r) => !r.stopped).length, reports.length)],
    lost: [reports, () => median(reports.map((r) => r.lost))],
    again: [reports, () => share(reports.filter((r) => r.again === 'yes').length, reports.length)],
    answered: [asked, () => share(sum(asked, (r) => Math.min(r.answered!, r.students)), sum(asked, (r) => r.students))],
    better: [twice, () => Math.round(right('after') - right('before'))],
  };
  return MEASURES.map((measure) => {
    const [rows, count] = of[measure], target = targets[measure], value = rows.length ? count() : null;
    const enough = measure === 'lessons' ? value !== null : rows.length >= ENOUGH;
    return { measure, target, value, of: rows.length, met: value === null || !enough ? null : RULES[measure].less ? value <= target : value >= target };
  });
}
/** How much more the class with the app went up than the other, in points out of 100. */
export const difference = (c: Comparison): number => Math.round((c.with.after - c.with.before - (c.without.after - c.without.before)) * 10) / 10;
