/**
 * Phase 24: the class learning report and a student's study plan, built from stored evidence.
 */
import type { QuizSubmission, RoomState, StudySpace } from '../shared/types';
import { buildClassReport, buildStudyPlan, estimateMastery, type ClassLearningReport, type ConceptMastery, type LearningEvidence, type StudyPlan } from '../shared/learning/mastery';
import { matchConcept } from '../shared/learning/concepts';
import { luminaDb, studentStore } from './db';
import { isStudentId, memberScope, Roster } from './students';
import { roomEvidence, studySpaceEvidence } from './learningEvidence';
import { roomManager } from './roomManager';
import { checksFrom } from './exam/checks';
import { classExams } from './exam/store';
import type { ClassCheck } from '../shared/learning/check';
import { examPlace } from '../shared/exam/places';

/** The people of this lesson's course, each under one name. */
export const courseRoster = (room: RoomState): Roster => new Roster(studentStore.members(memberScope(room)), roomManager.listCourseRooms(room.code), room.language === 'en' ? 'en' : 'el');

/** Class papers and group work: the marks of each section of the book. */
export async function paperEvidence(code: string): Promise<LearningEvidence[]> {
  return (await classExams.sectionsOf(code)).flatMap(({ subjectId, name, studentId, at, sections }) =>
    sections.flatMap((s) => {
      const place = examPlace(subjectId, s.at);
      // A one-mark statement says less than a six-mark exercise.
      return place && s.max > 0 ? [{ student: name, studentId, topic: matchConcept(place.title) ? place.title : matchConcept(place.chapterTitle) ? place.chapterTitle : place.title, score: s.got / s.max, weight: Math.min(3, Math.max(0.5, s.max / 4)), at, source: 'paper' as const }] : [];
    })
  );
}

/** The tests before and after the teaching, of every lesson of the course. */
export async function classChecks(code: string): Promise<ClassCheck[]> {
  const room = roomManager.getRoom(code);
  if (!room) return [];
  const rooms = roomManager.listCourseRooms(code);
  return checksFrom(await classExams.checkPapers(rooms.map((r) => r.code)), courseRoster(room), rooms);
}

/** Every lesson of the course (or just this lesson): its quizzes, its homework and its papers. */
export async function classLearningReport(code: string, now = Date.now()): Promise<ClassLearningReport | null> {
  const room = roomManager.getRoom(code);
  if (!room) return null;
  const rooms = roomManager.listCourseRooms(code);
  const lang = room.language === 'en' ? 'en' : 'el';
  const roster = courseRoster(room);
  const ids = new Map<string, string>();
  const papers = new Map(await Promise.all(rooms.map(async (r) => [r.code, await paperEvidence(r.code)] as const)));
  const evidence = rooms.flatMap((r) => {
    const subs: Record<string, QuizSubmission[]> = {};
    for (const art of r.artifacts) {
      if (art.kind === 'quiz') subs[art.id] = Object.values(roomManager.getQuizSubmissions(r.code, art.id));
    }
    const homework = luminaDb
      .listHomeworkByRoomsOrCourse([r.code], null)
      .map((assignment) => ({ assignment, submissions: luminaDb.listHomeworkSubmissions(assignment.id) }));
    return [...roomEvidence({ room: r, quizSubmissions: subs, homework }), ...papers.get(r.code)!].map((e) => {
      const who = roster.who(e.studentId, e.student, r);
      if (who && isStudentId(who.key)) ids.set(who.label, who.key);
      return { ...e, student: who?.label ?? '' };
    });
  });
  const report = buildClassReport(evidence, { now, lang });
  for (const s of report.students) {
    s.id = ids.get(s.student);
    const includes = s.id ? roster.includes(s.id) : [];
    if (includes.length) s.includes = includes;
  }
  return report;
}

export interface StudyPlanResponse {
  mastery: ConceptMastery[];
  plan: StudyPlan;
}

export function studySpacePlan(space: StudySpace, opts: { days?: number; minutesPerDay?: number; lang?: 'en' | 'el'; now?: number } = {}): StudyPlanResponse {
  const now = opts.now ?? Date.now();
  const lang = opts.lang ?? 'el';
  const mastery = estimateMastery(studySpaceEvidence(space), now, lang);
  const due = (space.flashcards ?? []).filter((c) => !c.nextReviewAt || c.nextReviewAt <= now).length;
  return { mastery, plan: buildStudyPlan(mastery, { days: opts.days, minutesPerDay: opts.minutesPerDay, dueFlashcards: due, now, lang }) };
}

/** A short text version for Lumina's look-up. */
export function describeClassLearning(report: ClassLearningReport | null): string {
  if (!report || !report.evidenceCount) return 'No quiz answers, homework or confusion signals from this class yet, so mastery is unknown.';
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const lines: string[] = [];
  const concepts = report.concepts.filter((c) => c.level !== 'unknown');
  lines.push(`Concepts (weakest first): ${concepts.slice(0, 8).map((c) => `${c.name} ${pct(c.mastery)} ${c.level}${c.struggling.length ? ` (struggling: ${c.struggling.slice(0, 6).join(', ')})` : ''}`).join('; ') || 'not enough evidence yet'}`);
  const weakest = report.students.filter((s) => s.overall !== null).sort((a, b) => (a.overall ?? 0) - (b.overall ?? 0)).slice(0, 5);
  if (weakest.length) lines.push(`Students who need most help: ${weakest.map((s) => `${s.student} ${pct(s.overall ?? 0)} (weakest: ${s.concepts.find((c) => c.level !== 'unknown')?.name ?? '—'})`).join('; ')}`);
  if (report.moves.length) lines.push(`Suggested next: ${report.moves.slice(0, 3).map((m) => m.reason).join(' ')}`);
  return lines.join('\n');
}
