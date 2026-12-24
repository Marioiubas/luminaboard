/** A first lesson plan from what is known: the chapter, the class's gaps, and our experiments. */
import crypto from 'node:crypto';
import { subjectById } from '../shared/books/index';
import { lessonTitle } from '../shared/books/types';
import { findLab, labById, labsForChapter } from '../shared/lab/catalog';
import { CONCEPT_BY_ID, matchConcept, prerequisiteChain } from '../shared/learning/concepts';
import { makePlan, moveEnd, nextPart, readPlan, startPlan, stopPlan, toPart, type LessonPlan } from '../shared/lesson/plan';
import type { RoomState } from '../shared/types';
import { filled, lessonById } from './lessons';
import { classLearningReport } from './learningReport';

export async function draftPlan(room: RoomState, o: { topic?: string; minutes?: number } = {}): Promise<LessonPlan> {
  const lang = room.language === 'en' ? 'en' : 'el';
  const topic = o.topic?.trim() || (room.lesson ? lessonTitle(room.lesson) : room.title);
  // What this topic stands on and most students still find hard.
  const report = await classLearningReport(room.code);
  const concept = matchConcept(topic);
  const weak = concept
    ? prerequisiteChain(concept.id).flatMap((id) => { const c = report?.concepts.find((x) => x.conceptId === id); return c ? [{ id, n: c.struggling.length + c.developing.length, known: c.secure.length }] : []; }).filter((x) => x.n > 0 && x.n >= x.known).sort((a, b) => b.n - a.n)[0]
    : undefined;
  const area = room.lesson && !o.topic ? subjectById(room.lesson.subjectId)?.area : undefined;
  const lab = findLab(topic) ?? (room.lesson && area ? labsForChapter(room.lesson.grade, area, [room.lesson.section, room.lesson.chapter])[0] : undefined);
  const c = weak && CONCEPT_BY_ID.get(weak.id);
  return makePlan({ topic, minutes: o.minutes, lang, ...(c ? { recall: { name: c.name[lang], students: weak!.n } } : {}), ...(lab ? { lab: { id: lab.id, title: lab.title[lang] } } : {}) }, crypto.randomUUID());
}

export type PlanAct = 'start' | 'next' | 'back' | 'part' | 'end' | 'stop' | 'clear';
/** What the teacher does with the plan; undefined when it changes nothing. */
export function actOnPlan(plan: LessonPlan | null | undefined, m: { act: PlanAct; endsAt?: number; part?: string }, now = Date.now()): LessonPlan | null | undefined {
  if (!plan) return undefined;
  const endsAt = Number.isFinite(m.endsAt) ? Number(m.endsAt) : undefined;
  const next = m.act === 'start' ? startPlan(plan, now, endsAt)
    : m.act === 'next' ? nextPart(plan, now)
    : m.act === 'back' ? toPart(plan, now)
    : m.act === 'part' && m.part ? toPart(plan, now, m.part)
    : m.act === 'end' && endsAt ? moveEnd(plan, now, endsAt)
    : m.act === 'stop' ? stopPlan(plan)
    : m.act === 'clear' ? null : plan;
  return next === plan ? undefined : next;
}
export function cleanPlan(raw: unknown): LessonPlan | null {
  const plan = readPlan(raw, (id) => Boolean(labById(id)));
  if (!plan?.ready) return plan;
  const { ready, ...rest } = plan, lesson = lessonById(ready);
  return { ...rest, ...(lesson ? { ready, source: { subjectId: lesson.subjectIds[0], ref: lesson.ref } } : {}), parts: plan.parts.map((p) => filled(p, lesson)) };
}
