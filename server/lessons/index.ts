/** Lessons that are ready to teach: put on the board, given part by part, and what changed from before to after. */
import type { LessonPlan, PlanPart } from '../../shared/lesson/plan';
import type { LessonChange, ReadyLessonInfo } from '../../shared/lesson/ready';
import type { BoardPage, QuizArtifact, QuizQuestion, QuizSubmission } from '../../shared/types';
import type { Allowed } from '../exam/allowed';
import { choice, idOf, Rand, type MadeQuestion } from '../exam/kit';
import { COLLISIONS } from './collisions';
import { DERIVATIVE } from './derivative';
import { EQUILIBRIUM } from './equilibrium';
import type { Lesson, LessonPart, LessonQuestion } from './types';

export const LESSONS: Lesson[] = [COLLISIONS, DERIVATIVE, EQUILIBRIUM];
export const lessonById = (id: unknown): Lesson | undefined => LESSONS.find((l) => l.id === id);
export const lessonsOf = (subjectId: string): Lesson[] => LESSONS.filter((l) => l.subjectIds.includes(subjectId));
/** A lesson's question as every other question of ours, so that a teacher can read it and hold it back. */
const makers = new Map<LessonQuestion, (r: Rand) => MadeQuestion>();
export function makeOf(q: LessonQuestion): (r: Rand) => MadeQuestion {
  let make = makers.get(q);
  if (!make) {
    make = (r) => ({ items: [choice(r, { id: q.id, at: q.at, marks: 5, ask: q.ask, options: q.options, how: q.how })] });
    makers.set(q, make);
  }
  return make;
}
export const questionsOf = (l: Lesson): LessonQuestion[] => l.parts.flatMap((p) => p.quiz?.questions ?? []);

export const lessonInfo = (l: Lesson): ReadyLessonInfo => ({
  id: l.id, title: l.title, subjectId: l.subjectIds[0], minutes: l.minutes, goals: l.goals, needs: l.needs,
  parts: l.parts.map((p) => ({ title: p.title, minutes: p.minutes, optional: p.optional, say: p.say })),
});

const partOf = (l: Lesson | undefined, key: string | undefined): LessonPart | undefined => (key ? l?.parts.find((p) => p.key === key) : undefined);
/** What a part of a ready lesson has beside its time. Always from here, never from a browser. */
export function filled(p: PlanPart, l: Lesson | undefined): PlanPart {
  const { say: _s, runs: _r, quiz: _q, ready, ...rest } = p;
  const from = partOf(l, ready);
  return from ? { ...rest, ready, say: from.say, ...(from.runs ? { runs: from.runs } : {}), ...(from.quiz ? { quiz: true } : {}) } : rest;
}

/** The pages for the board and the plan that goes with them. Pages still there from the last time are used again. */
export function openLesson(l: Lesson, id: string, before?: LessonPlan | null, onBoard: (page: string) => boolean = () => false): { pages: BoardPage[]; plan: LessonPlan } {
  const pages: BoardPage[] = [];
  const parts = l.parts.map((p, i): PlanPart => {
    const old = before?.ready === l.id ? before.parts.find((x) => x.ready === p.key)?.page : undefined;
    if (p.page && old && onBoard(old)) return filled({ id: `p${i + 1}`, kind: p.kind, title: p.title, minutes: p.minutes, optional: p.optional, ...(p.lab ? { lab: p.lab } : {}), ready: p.key, page: old }, l);
    const page = p.page && { id: `page-${id.slice(0, 8)}-${p.key}`, title: p.page.title, background: 'white' as const, elements: p.page.draw(), createdAt: Date.now() };
    if (page) pages.push(page);
    return filled({ id: `p${i + 1}`, kind: p.kind, title: p.title, minutes: p.minutes, optional: p.optional, ...(p.lab ? { lab: p.lab } : {}), ready: p.key, ...(page ? { page: page.id } : {}) }, l);
  });
  return { pages, plan: { id, title: l.title, minutes: l.minutes, ready: l.id, source: { subjectId: l.subjectIds[0], ref: l.ref }, parts } };
}

export const quizIdOf = (planId: string, key: string): string => `lesson-${idOf(planId, key)}`;
/** The questions of a part for the class. Null when there are none left to give. */
export function lessonQuiz(plan: LessonPlan, key: string, rule: Allowed | null): QuizArtifact | null {
  const l = lessonById(plan.ready), quiz = partOf(l, key)?.quiz;
  if (!l || !quiz) return null;
  const questions = quiz.questions.flatMap((q): QuizQuestion[] => {
    // The same class always gets the same order.
    const seed = [...plan.id + q.id].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 1_000_003, 7);
    const made = makeOf(q)(new Rand(seed));
    if (rule && !(rule.maker(makeOf(q)) && rule.question(makeOf(q), made))) return [];
    const { item, key: k } = made.items[0];
    return k.k === 'choice' ? [{ id: q.id, prompt: item.ask, type: 'mcq', options: item.options!, correctIndex: k.right, explanation: q.how, topic: l.topic }] : [];
  });
  return questions.length ? { id: quizIdOf(plan.id, key), kind: 'quiz', title: quiz.title, createdAt: Date.now(), providerUsed: 'lesson', liveOnStudents: true, sourceSummary: l.title, questions, revealed: false, ...(quiz.guess ? { guess: true } : {}) } : null;
}

/** For each idea asked twice: who had it before the teaching and who after, among those who answered both times. */
export function lessonChange(plan: LessonPlan | null | undefined, quizOf: (id: string) => QuizArtifact | undefined, answersTo: (id: string) => QuizSubmission[]): LessonChange | null {
  const l = lessonById(plan?.ready);
  if (!plan || !l) return null;
  const who = (s: QuizSubmission) => s.studentId ?? s.clientId;
  /** idea → student → right? */
  const read = (p: LessonPart | undefined) => {
    const out = new Map<string, Map<string, boolean>>(), quiz = p && quizOf(quizIdOf(plan.id, p.key));
    if (!p?.quiz || !quiz) return out;
    for (const q of p.quiz.questions) {
      const i = quiz.questions.findIndex((x) => x.id === q.id);
      if (i < 0) continue;
      const by = new Map<string, boolean>();
      for (const s of answersTo(quiz.id)) if (typeof s.answers[i] === 'number' && s.answers[i] >= 0) by.set(who(s), s.answers[i] === quiz.questions[i].correctIndex);
      out.set(q.pair, by);
    }
    return out;
  };
  const [first, last] = [l.parts.find((p) => p.quiz), l.parts.filter((p) => p.quiz).at(-1)].map(read);
  const ideas = [...first].flatMap(([name, before]) => {
    const after = last.get(name);
    const both = after ? [...before.keys()].filter((s) => after.has(s)) : [];
    return after ? [{ name, students: both.length, before: both.filter((s) => before.get(s)).length, after: both.filter((s) => after.get(s)).length }] : [];
  });
  return { ideas };
}
