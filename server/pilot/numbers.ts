/** What a classroom knows about the lesson that has just been taught in it. */
import { CROWD, type LessonNumbers } from '../../shared/pilot';
import type { QuizArtifact, QuizSubmission, RoomState } from '../../shared/types';
import { lessonChange } from '../lessons/index';

/** A classroom is used for many lessons; what is older than this belongs to another. */
export const LESSON_SPAN = 3 * 3600_000;

export function numbersOf(room: Pick<RoomState, 'students' | 'artifacts' | 'lessonPlan'>, answersTo: (id: string) => QuizSubmission[], now: number): LessonNumbers {
  const recent = (at: number | undefined) => (at ?? 0) > now - LESSON_SPAN;
  const quizzes = room.artifacts.filter((a): a is QuizArtifact => a.kind === 'quiz');
  const who = new Set(room.students.filter((s) => s.online || recent(s.lastActiveAt)).map((s) => s.studentId ?? s.clientId));
  const asked = quizzes.filter((a) => recent(a.createdAt));
  const answered = new Set(asked.flatMap((q) => answersTo(q.id)).map((s) => s.studentId ?? s.clientId));
  for (const id of answered) who.add(id);
  const run = room.lessonPlan?.run, today = Boolean(run && recent(run.startedAt));
  const change = today ? lessonChange(room.lessonPlan, (id) => quizzes.find((q) => q.id === id), answersTo) : null;
  const ideas = (change?.ideas ?? []).filter((i) => i.students >= CROWD);
  const add = (key: 'students' | 'before' | 'after') => ideas.reduce((s, i) => s + i[key], 0);
  return {
    students: who.size,
    ...(asked.length && who.size >= CROWD ? { answered: answered.size } : {}),
    ...(today && room.lessonPlan?.ready ? { ready: room.lessonPlan.ready } : {}),
    ...(ideas.length ? { ideas: { asked: add('students'), before: add('before'), after: add('after') } } : {}),
  };
}
/** Which lesson this is: a plan that ran today, else the classroom and the day. */
export function lessonOf(room: Pick<RoomState, 'code' | 'lessonPlan'>, now: number): string {
  const run = room.lessonPlan?.run;
  return run && run.startedAt > now - LESSON_SPAN ? `${room.code}:${room.lessonPlan!.id}` : `${room.code}:${new Date(now).toISOString().slice(0, 10)}`;
}
