/**
 * Phase 24: the class learning report and a student's study plan, built from stored evidence.
 */
import type { QuizSubmission, StudySpace } from '../shared/types';
import { buildClassReport, buildStudyPlan, estimateMastery, type ClassLearningReport, type ConceptMastery, type StudyPlan } from '../shared/learning/mastery';
import { luminaDb } from './db';
import { roomEvidence, studySpaceEvidence } from './learningEvidence';
import { roomManager } from './roomManager';

/** Every lesson of the course (or just this lesson), its quizzes and its homework. */
export function classLearningReport(code: string, now = Date.now()): ClassLearningReport | null {
  const room = roomManager.getRoom(code);
  if (!room) return null;
  const rooms = roomManager.listCourseRooms(code);
  const evidence = rooms.flatMap((r) => {
    const subs: Record<string, QuizSubmission[]> = {};
    for (const art of r.artifacts) {
      if (art.kind === 'quiz') subs[art.id] = Object.values(roomManager.getQuizSubmissions(r.code, art.id));
    }
    const homework = luminaDb
      .listHomeworkByRoomsOrCourse([r.code], null)
      .map((assignment) => ({ assignment, submissions: luminaDb.listHomeworkSubmissions(assignment.id) }));
    return roomEvidence({ room: r, quizSubmissions: subs, homework });
  });
  return buildClassReport(evidence, { now, lang: room.language === 'en' ? 'en' : 'el' });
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
