/** Groups in a lesson: a proposal from the class picture, and the work each group gets. */
import crypto from 'node:crypto';
import { NATIONAL_EXAMS } from '../shared/curriculum/index';
import type { ExamPlace } from '../shared/exam/places';
import { matchConcept, topicConceptId } from '../shared/learning/concepts';
import { draftGroups, type ClassGroups, type DraftGroup, type GroupOptions, type GroupRequest, type WorkLevel } from '../shared/learning/groups';
import type { RoomState } from '../shared/types';
import type { Allowed } from './exam/allowed';
import { EXAM_BANKS, examSections, makeWork } from './exam/paper';
import type { ClassExams } from './exam/classStore';
import { classLearningReport, courseRoster } from './learningReport';
import { roomManager } from './roomManager';

export interface GroupsDraft {
  groups: DraftGroup[];
  /** Topics there is evidence about, those most students find hard first. */
  topics: Array<{ id: string; name: string; weak: number }>;
  /** Subjects with exercises the app can mark; `subject` is the lesson's own, when it is one of them. */
  subject: string | null;
  /** For each topic of a group, the section its exercises come from. */
  sections: Record<string, string>;
}

const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

/** The examined subject of a lesson. A lesson of another class has none: its exercises would be too hard. */
export function workSubject(room: Pick<RoomState, 'lesson' | 'subject'>): string | null {
  if (room.lesson) return Object.hasOwn(EXAM_BANKS, room.lesson.subjectId) ? room.lesson.subjectId : null;
  const name = fold(room.subject).slice(0, 5);
  return NATIONAL_EXAMS.subjects.flatMap((s) => (name.length === 5 && fold(s.name).startsWith(name) ? s.subjects : [])).find((id) => Object.hasOwn(EXAM_BANKS, id)) ?? null;
}

const about = (s: ExamPlace, conceptId: string) => (matchConcept(s.title)?.id ?? topicConceptId(s.title)) === conceptId ? 2 : matchConcept(s.chapterTitle)?.id === conceptId ? 1 : 0;
/** The section of a subject that a topic belongs to, or nothing. */
export function sectionFor(subjectId: string, conceptId: string): string | null {
  return examSections(subjectId).map((s) => ({ s, fit: about(s, conceptId) })).filter((x) => x.fit).sort((a, b) => b.fit - a.fit || b.s.questions - a.s.questions)[0]?.s.ref ?? null;
}

export async function proposeGroups(code: string, o: GroupOptions & { topic?: string } = {}): Promise<GroupsDraft | null> {
  const room = roomManager.getRoom(code);
  const report = await classLearningReport(code);
  if (!room || !report) return null;
  const roster = courseRoster(room);
  const conceptId = o.conceptId ?? (o.topic?.trim() ? matchConcept(o.topic)?.id ?? topicConceptId(o.topic) : undefined);
  const students = room.students.filter((s) => s.online).map((s) => {
    const label = roster.who(s.studentId, s.name, room)?.label;
    const known = report.students.find((x) => x.student === label);
    return { id: s.clientId, name: s.name, concepts: known?.concepts ?? [], overall: known?.overall ?? null };
  });
  const groups = draftGroups(students, { ...o, conceptId });
  const subject = workSubject(room);
  const sections: Record<string, string> = {};
  for (const g of groups) {
    const ref = subject && g.conceptId ? sectionFor(subject, g.conceptId) : null;
    if (ref) sections[g.conceptId!] = ref;
  }
  const topics = report.concepts.filter((c) => c.struggling.length + c.developing.length + c.secure.length).map((c) => ({ id: c.conceptId, name: c.name, weak: c.struggling.length + c.developing.length })).sort((a, b) => b.weak - a.weak);
  return { groups, topics, subject, sections };
}

const LEVELS: WorkLevel[] = ['base', 'middle', 'hard'];
const line = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** Gives the groups to the class. Null when no group has a student. A group whose exercises cannot be made has no `work`. */
export async function giveGroups(room: RoomState, raw: unknown, store: ClassExams, seed = crypto.randomInt(1, 1_000_000), allowed?: Map<string, Allowed | null>): Promise<ClassGroups | null> {
  const seen = new Set<string>();
  const el = room.language !== 'en';
  const groups: ClassGroups['groups'] = [];
  for (const g of (Array.isArray(raw) ? raw.slice(0, 20) : []) as GroupRequest[]) {
    const members = (Array.isArray(g?.members) ? g.members : []).flatMap((id) => {
      const s = room.students.find((x) => x.clientId === id);
      if (!s || seen.has(id)) return [];
      seen.add(id);
      return [{ clientId: s.clientId, name: s.name, ...(s.studentId ? { studentId: s.studentId } : {}) }];
    });
    if (!members.length) continue;
    const no = groups.length + 1;
    const note = line(g.note, 400), topic = line(g.topic, 120);
    const out: ClassGroups['groups'][number] = { no, members, ...(note ? { note } : {}), ...(topic ? { topic } : {}), ...(typeof g.level === 'string' && ['struggling', 'developing', 'secure', 'unknown', 'mixed'].includes(g.level) ? { level: g.level } : {}) };
    if (g.work && typeof g.work === 'object') {
      const made = LEVELS.includes(g.work.level) ? makeWork(String(g.work.subjectId), seed, String(g.work.ref), g.work.level, allowed?.get(String(g.work.subjectId))) : null;
      const paper = made && await store.create(room.code, made, { title: `${el ? 'Ομάδα' : 'Group'} ${no}: ${made.section}`, timed: false, markers: 1, auto: true });
      if (paper) out.work = { paperId: paper.id, shareToken: paper.shareToken, title: made.section, marks: paper.view.marks, minutes: paper.view.minutes };
    }
    groups.push(out);
  }
  return groups.length ? { id: crypto.randomUUID(), at: Date.now(), groups } : null;
}

/** Somebody who came late, or moves to another group; null takes them out. */
export function moveStudent(room: RoomState, clientId: string, no: number | null): ClassGroups | null {
  const g = room.groups;
  const s = room.students.find((x) => x.clientId === clientId);
  if (!g || !s || (no !== null && !g.groups.some((x) => x.no === no))) return null;
  const me = { clientId: s.clientId, name: s.name, ...(s.studentId ? { studentId: s.studentId } : {}) };
  return { ...g, groups: g.groups.map((x) => {
    const rest = x.members.filter((m) => m.clientId !== clientId && !(s.studentId && m.studentId === s.studentId));
    return { ...x, members: x.no === no ? [...rest, me] : rest };
  }) };
}
