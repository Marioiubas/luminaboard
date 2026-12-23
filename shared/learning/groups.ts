/**
 * Groups from what each student finds hard. Plain arithmetic on the class picture (mastery.ts).
 * What nobody knows about a student is said to be unknown; it is never taken for weakness.
 */
import type { ConceptMastery, MasteryLevel } from './mastery';

export interface GroupStudent { id: string; name: string; concepts: ConceptMastery[]; overall: number | null }
export interface DraftGroup {
  /** What the group's work should suit. mixed: strong and weak together on purpose. */
  level: MasteryLevel | 'mixed';
  /** What they have in common, when they do. */
  conceptId?: string;
  topic?: string;
  students: Array<{ id: string; name: string }>;
}
export interface GroupOptions {
  /** One topic: groups by how well they know it. Without it: by what each student finds hardest. */
  conceptId?: string;
  count?: number;
  mixed?: boolean;
  random?: () => number;
}

const ORDER: MasteryLevel[] = ['struggling', 'developing', 'unknown', 'secure'];
/** More than this do not work together without an explicit number. */
const MOST = 5;
const weak = (c: ConceptMastery) => c.level === 'struggling' || c.level === 'developing';

interface Pile { level: MasteryLevel; conceptId?: string; topic?: string; of: GroupStudent[] }

export function draftGroups(students: GroupStudent[], o: GroupOptions = {}): DraftGroup[] {
  if (!students.length) return [];
  const random = o.random ?? Math.random;
  const mix = <T,>(xs: T[]): T[] => {
    const a = [...xs];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
  const about = (s: GroupStudent) => s.concepts.find((c) => c.conceptId === o.conceptId);
  const known = (s: GroupStudent): number | null => { const c = about(s); return o.conceptId ? (c && c.level !== 'unknown' ? c.mastery : null) : s.overall; };
  const out = (p: Pile): DraftGroup => ({ level: p.level, ...(p.conceptId ? { conceptId: p.conceptId, topic: p.topic } : {}), students: mix(p.of).map(({ id, name }) => ({ id, name })) });
  const want = o.count ? Math.max(1, Math.min(o.count, students.length)) : 0;

  if (o.mixed) {
    // Strongest first, dealt out there and back, so every group has somebody who knows it.
    const n = want || Math.max(1, Math.round(students.length / 4));
    const line = mix(students).sort((a, b) => (known(b) ?? 0.5) - (known(a) ?? 0.5));
    const piles: GroupStudent[][] = Array.from({ length: n }, () => []);
    line.forEach((s, i) => { const k = i % (2 * n); piles[k < n ? k : 2 * n - 1 - k].push(s); });
    const topic = students.map(about).find(Boolean)?.name;
    return mix(piles).map((of) => ({ level: 'mixed' as const, ...(o.conceptId ? { conceptId: o.conceptId, topic } : {}), students: mix(of).map(({ id, name }) => ({ id, name })) }));
  }

  let piles: Pile[] = [];
  if (o.conceptId) {
    const topic = students.map(about).find(Boolean)?.name;
    const by = mix(students).sort((a, b) => (known(a) ?? 0) - (known(b) ?? 0));
    piles = ORDER.map((level) => ({ level, conceptId: o.conceptId, topic, of: by.filter((s) => (about(s)?.level ?? 'unknown') === level) })).filter((p) => p.of.length);
  } else {
    let rest = mix(students.filter((s) => s.concepts.some(weak)));
    while (rest.length) {
      // The topic that most of them find hard; between equals the hardest.
      const tally = new Map<string, { name: string; who: GroupStudent[]; sum: number }>();
      for (const s of rest) for (const c of s.concepts.filter(weak)) {
        const t = tally.get(c.conceptId) ?? { name: c.name, who: [], sum: 0 };
        t.who.push(s); t.sum += c.mastery;
        tally.set(c.conceptId, t);
      }
      const [id, t] = [...tally].sort((a, b) => b[1].who.length - a[1].who.length || a[1].sum / a[1].who.length - b[1].sum / b[1].who.length)[0];
      piles.push({ level: t.sum / t.who.length < 0.5 ? 'struggling' : 'developing', conceptId: id, topic: t.name, of: t.who });
      rest = rest.filter((s) => !t.who.includes(s));
    }
    const fine = students.filter((s) => !s.concepts.some(weak));
    piles.push({ level: 'unknown', of: fine.filter((s) => s.overall === null) }, { level: 'secure', of: fine.filter((s) => s.overall !== null) });
    piles = piles.filter((p) => p.of.length);
  }

  // Too many: the smallest joins the others, each student where they fit best.
  while (want && piles.length > want) {
    const i = piles.reduce((m, p, j) => (p.of.length < piles[m].of.length ? j : m), 0);
    const [gone] = piles.splice(i, 1);
    if (o.conceptId) {
      const next = piles[Math.min(i, piles.length - 1)], before = piles[Math.max(0, i - 1)];
      const to = next.of.length < before.of.length ? next : before;
      to.level = ORDER[Math.min(ORDER.indexOf(to.level), ORDER.indexOf(gone.level))];
      to.of.push(...gone.of);
    } else {
      for (const s of gone.of) {
        const fit = piles.map((p) => ({ p, c: s.concepts.find((c) => c.conceptId === p.conceptId && weak(c)) })).filter((x) => x.c).sort((a, b) => a.c!.mastery - b.c!.mastery)[0]?.p;
        (fit ?? piles.reduce((m, p) => (p.of.length < m.of.length ? p : m))).of.push(s);
      }
    }
  }
  // Too few, or too big to work together: the biggest is cut in two.
  while (true) {
    const i = piles.reduce((m, p, j) => (p.of.length > piles[m].of.length ? j : m), 0);
    const p = piles[i];
    if (want ? piles.length >= want || p.of.length < 2 : p.of.length <= MOST) break;
    const half = Math.ceil(p.of.length / 2);
    piles.splice(i, 1, { ...p, of: p.of.slice(0, half) }, { ...p, of: p.of.slice(half) });
  }
  // The number of a group says nothing about its students.
  return mix(piles).map(out);
}

/* ---------- In the lesson ---------- */

/** base: the ideas and one-step questions. middle: one of each. hard: the exercises. */
export type WorkLevel = 'base' | 'middle' | 'hard';
export const workLevelFor = (l: DraftGroup['level']): WorkLevel => (l === 'struggling' ? 'base' : l === 'secure' ? 'hard' : 'middle');

export interface GroupWork { paperId: string; shareToken: string; title: string; marks: number; minutes: number }
export interface ClassGroup {
  no: number;
  members: Array<{ clientId: string; name: string; studentId?: string }>;
  /** What the teacher wrote for them. */
  note?: string;
  work?: GroupWork;
  /** For the teacher only. */
  level?: DraftGroup['level'];
  topic?: string;
}
export interface ClassGroups { id: string; at: number; groups: ClassGroup[] }
/** What the teacher's screen sends. */
export interface GroupRequest { members: string[]; note?: string; level?: DraftGroup['level']; topic?: string; work?: { subjectId: string; ref: string; level: WorkLevel } }

/** A student gets their own group, and nothing about why it is one. */
export function groupsForStudent(g: ClassGroups | null | undefined, clientId: string, studentId?: string): ClassGroups | null {
  const mine = g?.groups.find((x) => x.members.some((m) => m.clientId === clientId || (studentId && m.studentId === studentId)));
  if (!g || !mine) return null;
  return { id: g.id, at: g.at, groups: [{ no: mine.no, members: mine.members.map((m) => ({ clientId: '', name: m.name })), ...(mine.note ? { note: mine.note } : {}), ...(mine.work ? { work: mine.work } : {}) }] };
}
