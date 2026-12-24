/**
 * A lesson plan that keeps time: its parts, how long each should take, and what happens to the rest
 * when one runs over. Plain arithmetic on whole minutes; the parts always add up to the lesson.
 */
import type { SyncedState } from '../types';

export type PartKind = 'recall' | 'teach' | 'lab' | 'example' | 'groups' | 'check' | 'close';
export const PART_KINDS: PartKind[] = ['recall', 'teach', 'lab', 'example', 'groups', 'check', 'close'];

export interface PlanPart {
  id: string;
  kind: PartKind;
  title: string;
  /** What the teacher wants to give it. */
  minutes: number;
  /** May be left out when time runs short. */
  optional: boolean;
  /** lab: which experiment. */
  lab?: string;
  /* From here on, only in a lesson that is ready to teach (server/lessons). */
  /** Which part of it this is. */
  ready?: string;
  /** Its slide on the board. */
  page?: string;
  /** What to say, ask and expect. */
  say?: string[];
  /** Settings of the experiment to try one after the other. */
  runs?: Array<{ name: string; v: SyncedState }>;
  /** It has questions for the class. */
  quiz?: boolean;
}
export interface PlanRun {
  /** The part being taught; parts.length when all are done. */
  at: number;
  startedAt: number;
  /** When the lesson must be over. */
  endsAt: number;
  partAt: number;
  /** Seconds each finished part took. */
  spent: Record<string, number>;
  /** Minutes each part from here on gets now. Not here: left out, no time. */
  gives: Record<string, number>;
}
export interface LessonPlan { id: string; title: string; minutes: number; parts: PlanPart[]; run?: PlanRun; /** The ready lesson it comes from, and the section of its exercises. */ ready?: string; source?: { subjectId: string; ref: string } }

export const MIN_LESSON = 10, MAX_LESSON = 120, MAX_PARTS = 12;
/** Below this a part is not worth starting. */
const LEAST: Record<PartKind, number> = { recall: 3, teach: 8, lab: 5, example: 4, groups: 7, check: 3, close: 2 };
/** What goes first when time runs short. */
const DROP: PartKind[] = ['example', 'recall', 'lab', 'groups', 'check', 'close', 'teach'];
const least = (p: PlanPart) => Math.min(p.minutes, LEAST[p.kind]);

/** Whole minutes in proportion to `weights`, each at least 1, that add up to `total` (when it reaches). */
function share(total: number, weights: number[]): number[] {
  const n = weights.length;
  if (total <= n) return weights.map(() => 1);
  const sum = weights.reduce((a, b) => a + b, 0) || 1;
  const exact = weights.map((w) => (w / sum) * (total - n));
  const out = exact.map((x) => 1 + Math.floor(x));
  let left = total - out.reduce((a, b) => a + b, 0);
  for (const i of exact.map((x, i) => [x - Math.floor(x), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map((x) => x[1])) { if (left-- <= 0) break; out[i] += 1; }
  return out;
}

/** Minutes for these parts out of `left`: as planned when they fit, else optional parts go, else everything shrinks. */
export function spread(parts: PlanPart[], left: number): Record<string, number> {
  let keep = [...parts];
  const need = () => keep.reduce((s, p) => s + least(p), 0);
  for (const kind of DROP) for (let i = keep.length - 1; i >= 0 && need() > left; i--) if (keep[i].optional && keep[i].kind === kind) keep.splice(i, 1);
  const planned = keep.reduce((s, p) => s + p.minutes, 0);
  if (planned <= left) return Object.fromEntries(keep.map((p) => [p.id, p.minutes]));
  const base = need();
  if (base > left) { const m = share(left, keep.map(least)); return Object.fromEntries(keep.map((p, i) => [p.id, m[i]])); }
  // Everyone keeps their least; what is left over goes by what was planned above it.
  const extra = keep.map((p) => p.minutes - least(p)), over = extra.reduce((a, b) => a + b, 0) || 1;
  const exact = extra.map((x) => (x / over) * (left - base));
  const more = exact.map(Math.floor);
  let rest = left - base - more.reduce((a, b) => a + b, 0);
  for (const i of exact.map((x, i) => [x - Math.floor(x), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map((x) => x[1])) { if (rest-- <= 0) break; more[i] += 1; }
  return Object.fromEntries(keep.map((p, i) => [p.id, least(p) + more[i]]));
}

export const plannedMinutes = (p: Pick<LessonPlan, 'parts'>) => p.parts.reduce((s, x) => s + x.minutes, 0);

/* ---------- A first plan ---------- */

export interface PlanWish {
  topic: string;
  minutes?: number;
  /** Something this topic needs that students find hard. */
  recall?: { name: string; students: number };
  lab?: { id: string; title: string };
  lang?: 'el' | 'en';
}
export function makePlan(w: PlanWish, id: string): LessonPlan {
  const el = w.lang !== 'en';
  const minutes = clampMinutes(w.minutes ?? 45);
  const topic = w.topic.trim() || (el ? 'Το σημερινό μάθημα' : 'Today’s lesson');
  const parts: Array<Omit<PlanPart, 'id'>> = [
    { kind: 'recall', title: w.recall ? (el ? `Επανάληψη: ${w.recall.name}` : `Revisit: ${w.recall.name}`) : el ? 'Τι θυμόμαστε από την προηγούμενη φορά' : 'What we remember from last time', minutes: 5, optional: !w.recall },
    { kind: 'teach', title: topic, minutes: 14, optional: false },
    ...(w.lab ? [{ kind: 'lab' as const, title: el ? `Πείραμα: ${w.lab.title}` : `Experiment: ${w.lab.title}`, minutes: 7, optional: true, lab: w.lab.id }] : []),
    { kind: 'example', title: el ? 'Λυμένο παράδειγμα' : 'Worked example', minutes: w.lab ? 5 : 8, optional: true },
    { kind: 'groups', title: el ? 'Ασκήσεις σε ομάδες' : 'Exercises in groups', minutes: w.lab ? 8 : 12, optional: false },
    { kind: 'check', title: el ? 'Σύντομος έλεγχος' : 'Quick check', minutes: 4, optional: false },
    { kind: 'close', title: el ? 'Σύνοψη και εργασία για το σπίτι' : 'Summary and homework', minutes: 2, optional: false },
  ];
  const all = parts.map((p, i): PlanPart => ({ ...p, id: `p${i + 1}` }));
  // Shorter lessons lose the optional parts first; longer ones grow in proportion.
  const total = all.reduce((s, p) => s + p.minutes, 0);
  const give = minutes <= total ? spread(all, minutes) : Object.fromEntries(share(minutes, all.map((p) => p.minutes)).map((m, i) => [all[i].id, m]));
  return { id, title: topic, minutes, parts: all.filter((p) => p.id in give).map((p) => ({ ...p, minutes: give[p.id] })) };
}

const clampMinutes = (n: number) => Math.max(MIN_LESSON, Math.min(MAX_LESSON, Math.round(Number.isFinite(n) ? n : 45)));

/** A plan as the teacher's screen sends it, made safe. Null when nothing is left of it. */
export function readPlan(raw: unknown, isLab: (id: string) => boolean): LessonPlan | null {
  const r = raw as Partial<LessonPlan> | null;
  if (!r || typeof r !== 'object' || !Array.isArray(r.parts)) return null;
  const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
  const parts = r.parts.slice(0, MAX_PARTS).flatMap((p): PlanPart[] => {
    if (!p || !PART_KINDS.includes(p.kind)) return [];
    const title = text(p.title, 160);
    const m = Math.round(Number(p.minutes));
    if (!title || !(m >= 1)) return [];
    return [{ id: '', kind: p.kind, title, minutes: Math.min(MAX_LESSON, m), optional: p.optional === true, ...(p.kind === 'lab' && typeof p.lab === 'string' && isLab(p.lab) ? { lab: p.lab } : {}), ...(text(p.ready, 40) ? { ready: text(p.ready, 40) } : {}), ...(text(p.page, 80) ? { page: text(p.page, 80) } : {}) }];
  });
  if (!parts.length) return null;
  parts.forEach((p, i) => { p.id = `p${i + 1}`; });
  return { id: text(r.id, 60) || 'plan', title: text(r.title, 160) || parts[0].title, minutes: clampMinutes(Number(r.minutes)), ...(text(r.ready, 40) ? { ready: text(r.ready, 40) } : {}), parts };
}

/* ---------- In the lesson ---------- */

const MIN = 60_000;
const minutesLeft = (endsAt: number, now: number) => Math.max(0, Math.round((endsAt - now) / MIN));
const given = (p: LessonPlan, at: number, endsAt: number, now: number) => spread(p.parts.slice(at), minutesLeft(endsAt, now));

export function startPlan(p: LessonPlan, now: number, endsAt = now + p.minutes * MIN): LessonPlan {
  const end = Math.max(now + MIN, Math.min(now + MAX_LESSON * MIN, endsAt));
  const gives = given(p, 0, end, now);
  const at = p.parts.findIndex((x) => x.id in gives);
  return { ...p, run: { at, startedAt: now, endsAt: end, partAt: now, spent: {}, gives } };
}
/** The next part that still has time; the minutes that are left are shared out again. */
export function nextPart(p: LessonPlan, now: number): LessonPlan {
  const r = p.run;
  const cur = r && p.parts[r.at];
  if (!r || !cur) return p;
  const spent = { ...r.spent, [cur.id]: (r.spent[cur.id] ?? 0) + Math.max(0, Math.round((now - r.partAt) / 1000)) };
  const gives = given(p, r.at + 1, r.endsAt, now);
  const next = p.parts.findIndex((x, i) => i > r.at && x.id in gives);
  return { ...p, run: { ...r, at: next < 0 ? p.parts.length : next, partAt: now, spent, gives } };
}
/** Back to a part that was taught, or to one that was left out: `id`, or simply the one before. */
export function toPart(p: LessonPlan, now: number, id?: string): LessonPlan {
  const r = p.run;
  if (!r) return p;
  let to = id ? p.parts.findIndex((x) => x.id === id) : -1;
  if (!id) for (let i = r.at - 1; i >= 0 && to < 0; i--) if (p.parts[i].id in r.spent) to = i;
  if (to < 0 || to === r.at) return p;
  const cur = p.parts[r.at];
  const spent = cur ? { ...r.spent, [cur.id]: (r.spent[cur.id] ?? 0) + Math.max(0, Math.round((now - r.partAt) / 1000)) } : r.spent;
  // The chosen part is wanted, so it is not one of those that may go.
  const parts = p.parts.slice(to).map((x, i) => (i ? x : { ...x, optional: false }));
  return { ...p, run: { ...r, at: to, partAt: now, spent, gives: spread(parts, minutesLeft(r.endsAt, now)) } };
}
/** The bell is earlier or later than thought. The part being taught keeps what it has used. */
export function moveEnd(p: LessonPlan, now: number, endsAt: number): LessonPlan {
  const r = p.run;
  if (!r) return p;
  const end = Math.max(now + MIN, Math.min(r.startedAt + MAX_LESSON * MIN, endsAt));
  const used = Math.max(0, Math.floor((now - r.partAt) / MIN));
  const [cur, ...rest] = p.parts.slice(r.at);
  if (!cur) return { ...p, run: { ...r, endsAt: end } };
  return { ...p, run: { ...r, endsAt: end, gives: spread([{ ...cur, optional: false }, ...rest], minutesLeft(end, now) + used) } };
}
export function stopPlan(p: LessonPlan): LessonPlan { const { run: _run, ...rest } = p; return rest; }

export interface PlanClock {
  part: PlanPart | null;
  next: PlanPart | null;
  /** Seconds; negative: over. */
  partLeft: number;
  lessonLeft: number;
  /** Minutes the parts still to come need more than there are, if this part stopped now. */
  short: number;
  /** Parts left out because there is no time. */
  out: PlanPart[];
}
export function planClock(p: LessonPlan, now: number): PlanClock | null {
  const r = p.run;
  if (!r) return null;
  const part = p.parts[r.at] ?? null;
  const after = p.parts.slice(r.at + 1).filter((x) => x.id in r.gives);
  const lessonLeft = Math.round((r.endsAt - now) / 1000);
  const partLeft = part ? Math.round((r.partAt + (r.gives[part.id] ?? part.minutes) * MIN - now) / 1000) : 0;
  const need = after.reduce((s, x) => s + r.gives[x.id], 0) * 60;
  return { part, next: after[0] ?? null, partLeft, lessonLeft, short: Math.max(0, Math.ceil((need - Math.max(0, lessonLeft)) / 60)), out: p.parts.slice(r.at + 1).filter((x) => !(x.id in r.gives)) };
}

const clockText = (s: number) => `${s < 0 ? '-' : ''}${Math.floor(Math.abs(s) / 60)}:${String(Math.abs(s) % 60).padStart(2, '0')}`;
/** What Lumina is told when somebody asks about the plan. */
export function describePlan(p: LessonPlan | null | undefined, now: number): string {
  if (!p) return 'There is no lesson plan. The lesson_plan tool can make one.';
  const c = planClock(p, now);
  const rows = p.parts.map((x, i) => {
    const state = !p.run ? '' : i === p.run.at ? ' <- now' : x.id in p.run.spent ? ` done in ${Math.round(p.run.spent[x.id] / 60)} min` : x.id in p.run.gives ? '' : ' left out, no time';
    return `${i + 1}. ${x.title} (${p.run?.gives[x.id] ?? x.minutes} min)${state}`;
  });
  const now_ = !c ? 'Not started.' : !c.part ? 'All parts are done.' : `Now: "${c.part.title}", ${c.partLeft < 0 ? `over by ${clockText(-c.partLeft)}` : `${clockText(c.partLeft)} left`}. ${c.next ? `Next: "${c.next.title}".` : 'It is the last part.'}${c.short ? ` The parts to come are ${c.short} min short.` : ''}`;
  return [`Lesson plan "${p.title}", ${p.minutes} min.`, now_, ...(c ? [`Lesson time left: ${clockText(c.lessonLeft)}.`] : []), ...rows].join('\n');
}
export { clockText };
