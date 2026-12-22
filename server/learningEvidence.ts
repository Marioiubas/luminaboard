/**
 * Phase 24: turns what the app already stores into learning evidence (see shared/learning/mastery).
 * Quiz answers, homework marks, confusion pins, practice tests, gaps and flashcards each become
 * small "this student, this topic, this well" records. Nothing new is stored.
 */
import type { HomeworkAssignment, HomeworkSubmission, QuizArtifact, QuizSubmission, RoomState, StudySpace } from '../shared/types';
import { matchConcept } from '../shared/learning/concepts';
import type { LearningEvidence } from '../shared/learning/mastery';

/** The first candidate that names a known concept, else the first non-empty one. */
export function topicFor(...candidates: Array<string | undefined | null>): string {
  const clean = candidates.map((c) => (c || '').trim()).filter(Boolean);
  return clean.find((c) => matchConcept(c)) ?? clean[0] ?? '';
}

export interface RoomEvidenceInput {
  room: RoomState;
  /** artifactId → submissions */
  quizSubmissions: Record<string, QuizSubmission[]>;
  homework: Array<{ assignment: HomeworkAssignment; submissions: HomeworkSubmission[] }>;
}

export function roomEvidence({ room, quizSubmissions, homework }: RoomEvidenceInput): LearningEvidence[] {
  const out: LearningEvidence[] = [];
  const names = new Map(room.students.map((s) => [s.clientId, s.name]));
  const ids = new Map(room.students.map((s) => [s.clientId, s.studentId]));

  for (const art of room.artifacts) {
    if (art.kind !== 'quiz') continue;
    const quiz = art as QuizArtifact;
    for (const sub of quizSubmissions[quiz.id] ?? []) {
      quiz.questions.forEach((q, i) => {
        const answer = sub.answers?.[i];
        if (answer === undefined || answer === null || answer < 0) return;
        out.push({
          student: sub.studentName || names.get(sub.clientId) || '',
          studentId: sub.studentId ?? ids.get(sub.clientId),
          topic: topicFor(q.topic, q.prompt, quiz.title, quiz.sourceSummary),
          score: answer === q.correctIndex ? 1 : 0,
          weight: 1,
          at: sub.submittedAt || quiz.createdAt,
          source: 'quiz',
        });
      });
    }
  }

  for (const { assignment, submissions } of homework) {
    for (const sub of submissions) {
      for (const q of assignment.questions) {
        const mark = sub.marks?.[q.id];
        let score: number | null = null;
        if (mark?.review) continue; // the teacher has not decided yet
        if (mark && mark.max > 0) score = mark.points / mark.max;
        else if (q.type === 'mcq' && typeof q.correctIndex === 'number' && sub.answers[q.id] !== undefined) {
          score = Number(sub.answers[q.id]) === q.correctIndex ? 1 : 0;
        }
        if (score === null) continue;
        out.push({ student: sub.studentName, studentId: sub.studentId, topic: topicFor(q.topic, q.prompt, assignment.title), score, weight: 1.5, at: sub.submittedAt, source: 'homework' });
      }
    }
  }

  const pageTitle = new Map(room.pages.map((p) => [p.id, p.title]));
  for (const pin of room.confusionPins) {
    out.push({
      student: names.get(pin.clientId) || '',
      studentId: ids.get(pin.clientId),
      topic: topicFor(pin.topic, pin.note, pageTitle.get(pin.pageId), room.title),
      score: pin.resolved ? 0.55 : 0.2,
      weight: 0.5,
      at: pin.resolvedAt || pin.createdAt,
      source: 'confusion',
    });
  }
  return out;
}

const CONFIDENCE_SCORE: Record<string, number> = { again: 0.15, hard: 0.45, good: 0.8, easy: 0.95 };

export function studySpaceEvidence(space: StudySpace): LearningEvidence[] {
  const out: LearningEvidence[] = [];
  const who = space.studentName || '';
  for (const a of space.assessments) {
    const byId = new Map(a.questions.map((q) => [q.id, q]));
    for (const att of a.attempts) {
      for (const [qid, fb] of Object.entries(att.questionFeedback || {})) {
        const q = byId.get(qid);
        if (!q || fb.review) continue;
        out.push({ student: who, topic: topicFor(q.topic, q.prompt, a.title), score: fb.correct ? 1 : 0, weight: 1, at: att.submittedAt, source: 'practice' });
      }
    }
  }
  for (const g of space.gaps) {
    out.push({
      student: who,
      topic: topicFor(g.topic, g.description),
      score: g.status === 'mastered' ? 0.9 : 0.25,
      weight: 0.6,
      at: g.masteredAt || g.createdAt,
      source: 'gap',
    });
  }
  for (const card of space.flashcards ?? []) {
    const s = CONFIDENCE_SCORE[card.confidence];
    if (s === undefined || !card.lastReviewedAt) continue;
    out.push({ student: who, topic: topicFor(card.topic, card.front), score: s, weight: 0.3, at: card.lastReviewedAt, source: 'flashcard' });
  }
  return out;
}
