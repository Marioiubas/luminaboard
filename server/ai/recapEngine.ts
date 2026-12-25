import crypto from 'node:crypto';
import { feedbackOf, markAnswer, sanitizeRubric } from '../../shared/answerCheck';
import {
  AIProviderMode,
  HomeworkAssignment,
  HomeworkQuestion,
  HomeworkSubmission,
  NotesArtifact,
  QuizAggregatedResults,
  QuizArtifact,
  RoomState,
  SessionRecap,
  TextElement,
} from '../../shared/types';
import { luminaDb } from '../db';
import { RUBRIC_FORM, fields, list, text, whole } from './jsonSchema';
import { demoOr } from '../aiContext';
import { runConfiguredJsonAI } from './providerRunner';
import { readChoices, readPrompt } from './quizItems';

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

function demoHomeworkFromRoom(room: RoomState, focusTopics: string[]): HomeworkQuestion[] {
  const qs: HomeworkQuestion[] = [];
  const quizzes = room.artifacts.filter((a): a is QuizArtifact => a.kind === 'quiz');
  for (const qz of quizzes) {
    for (const q of qz.questions.slice(0, 2)) {
      qs.push({
        id: makeId('hwq'),
        prompt: q.prompt,
        topic: focusTopics[0] || room.subject,
        type: 'mcq',
        options: q.options,
        correctIndex: q.correctIndex,
        sampleAnswer: q.options[q.correctIndex] || '',
        // Not the quiz explanation: it usually states the answer, and hints are shown before answering.
        hint: 'Think back to this quiz from class, and rule out the options you know are wrong first.',
      });
    }
  }

  for (const pin of room.confusionPins.slice(0, 2)) {
    const topic = pin.topic || room.subject;
    qs.push({
      id: makeId('hwq'),
      prompt: pin.note
        ? `In your own words, explain the rule behind "${pin.note}" (${topic}) so you won't get stuck on it again.`
        : `Explain one core takeaway from "${topic}" covered during today's session.`,
      topic,
      type: 'short',
      open: true,
      sampleAnswer: '',
      hint: 'Check the Study Pack or Clarified Moments section in your session recap!',
    });
  }

  if (qs.length < 3) {
    qs.push({
      id: makeId('hwq'),
      prompt: `Summarize the most important concept or formula emphasized during "${room.title}".`,
      topic: focusTopics[0] || room.subject,
      type: 'short',
      open: true,
      sampleAnswer: '',
      hint: 'Look at the ⭐ Exam Focus highlights from today’s board.',
    });
  }

  return qs.slice(0, 5);
}

const FORM = fields({
  summary: text(),
  tutorRecommendation: text(),
  questions: list(fields({ id: text(), prompt: text(), topic: text(), type: text(['mcq', 'short']), options: list(text()), correctIndex: whole, sampleAnswer: text(), answer: text(), rubric: RUBRIC_FORM, hint: text() })),
});

export async function generateSessionRecapAndHomework(params: {
  room: RoomState;
  quizResults: Record<string, QuizAggregatedResults>;
  provider?: AIProviderMode;
  geminiKey?: string;
  geminiModel?: string;
  anthropicKey?: string;
  anthropicModel?: string;
}): Promise<{ recap: SessionRecap; homework: HomeworkAssignment }> {
  const { room, quizResults } = params;
  const now = Date.now();
  const durationMinutes = Math.max(
    1,
    Math.round((now - (room.sessionStartedAt || room.createdAt)) / 60000)
  );

  const topicsCovered = Array.from(
    new Set(room.pages.map((p) => p.title).filter((t) => !/^Slide \d+$/i.test(t)))
  );
  if (topicsCovered.length === 0) topicsCovered.push(room.subject);

  const examFocus = room.intelligence.examSignals.map((e) => e.concept).slice(0, 5);
  if (examFocus.length === 0) {
    const boardTexts = room.pages
      .flatMap((p) => p.elements.filter((e): e is TextElement => e.kind === 'text').map((e) => e.text))
      .filter(Boolean)
      .slice(0, 3);
    examFocus.push(...boardTexts);
  }

  const clarifiedMoments = room.intelligence.studentClarifications.map((c) => ({
    before: c.beforeConfusion,
    after: c.nowClear,
  }));

  let totalResp = 0;
  let weightedPct = 0;
  for (const art of room.artifacts) {
    if (art.kind === 'quiz' && art.questions.length > 0) {
      const res = quizResults[art.id];
      if (res && res.totalResponses > 0) {
        totalResp += res.totalResponses;
        weightedPct += (res.averageScore / art.questions.length) * 100 * res.totalResponses;
      }
    }
  }
  const quizAccuracyPct = totalResp > 0 ? Math.round(weightedPct / totalResp) : null;

  let summary = `Completed "${room.title}" covering ${topicsCovered.join(', ')}. ${
    room.confusionPins.length > 0
      ? `${room.confusionPins.filter((p) => p.resolved).length} of ${room.confusionPins.length} flagged confusion areas were walked through and clarified.`
      : 'Students followed live board notes and interactive exercises.'
  }`;
  let tutorRecommendation =
    room.confusionPins.length > 0
      ? `Spend 10 minutes practicing the targeted homework problems focused on ${
          room.confusionPins[0].topic || room.subject
        }.`
      : `Review the flashcards and complete the ${topicsCovered[0]} check-in practice before next session.`;

  let hwQuestions = demoHomeworkFromRoom(room, topicsCovered);

  try {
    const aiOut = await runConfiguredJsonAI({
      provider: params.provider,
      geminiKey: params.geminiKey,
      geminiModel: params.geminiModel,
      anthropicKey: params.anthropicKey,
      anthropicModel: params.anthropicModel,
      systemPrompt: `You are LuminaBoard's Post-Session Coach generating a warm, clear Parent/Student Recap and 3–4 targeted practice homework items.
Return ONLY valid JSON:
{
  "summary": "2-3 clear sentences summarizing what was learned",
  "tutorRecommendation": "1-2 actionable sentences for next steps",
  "questions": [
    {
      "id": "hw1",
      "prompt": "string",
      "topic": "string",
      "type": "mcq" | "short",
      "options": ["A", "B", "C", "D"],
      "correctIndex": 0,
      "sampleAnswer": "expected short answer or winning option",
      "answer": "for a short question with one exact result: just that result, a number with its unit (\"20 m/s\") or a formula (\"v = v0 + a t\"); empty otherwise",
      "rubric": [{ "describe": "what a full answer must say", "points": 1, "anyOf": ["two or three ways of saying it"] }],
      "hint": "helpful hint without giving it away"
    }
  ]
}
Give "rubric" (2-3 criteria) only for short explain-why questions that have no exact "answer"; otherwise []. "options" is [] and "correctIndex" 0 for a short question.`,
      userPrompt: `Session: ${room.title} (${room.subject}, mode=${room.sessionMode})\nTopics: ${topicsCovered.join(', ')}\nExam focus: ${examFocus.join(' | ')}\nConfusion notes: ${room.confusionPins.map((p) => p.note || p.topic).join('; ') || 'none'}\nQ&A: ${room.questions.map((q) => q.text).join('; ') || 'none'}`,
      maxTokens: 2400,
      schema: FORM,
    });

    if (!aiOut) demoOr('write the recap', () => null);
    if (aiOut) {
      if (aiOut.raw.summary) summary = String(aiOut.raw.summary);
      if (aiOut.raw.tutorRecommendation) tutorRecommendation = String(aiOut.raw.tutorRecommendation);
      if (Array.isArray(aiOut.raw.questions) && aiOut.raw.questions.length > 0) {
        const read = aiOut.raw.questions
          .filter((q): q is Record<string, unknown> => Boolean(q && typeof q === 'object'))
          .flatMap((q) => {
            const prompt = readPrompt(q);
            const choices = q.type === 'mcq' && Array.isArray(q.options) ? readChoices(q) : undefined;
            return prompt && choices !== null ? [{ q, prompt, choices }] : [];
          })
          .slice(0, 5)
          .map(({ q, prompt, choices }, idx): HomeworkQuestion => ({
            id: String(q.id || `hwq-${idx + 1}`),
            prompt,
            topic: String(q.topic || topicsCovered[0]),
            type: choices ? 'mcq' : 'short',
            ...choices,
            sampleAnswer: String(q.sampleAnswer || ''),
            ...(q.type !== 'mcq' && typeof q.answer === 'string' && q.answer.trim() ? { answer: q.answer.trim().slice(0, 120) } : {}),
            ...(q.type !== 'mcq' && sanitizeRubric(q.rubric) ? { rubric: sanitizeRubric(q.rubric) } : {}),
            hint: String(q.hint || 'Review your Study Pack notes.'),
          }))
          .map((q): HomeworkQuestion => (q.type === 'short' && !q.sampleAnswer.trim() && !q.answer && !q.rubric ? { ...q, open: true } : q));
        if (read.length) hwQuestions = read;
      }
    }
  } catch (err) {
    // Ready-made words and homework: development and demo classrooms only.
    demoOr('write the recap', () => null, err);
  }

  const homeworkId = makeId('hw');
  const homework: HomeworkAssignment = {
    id: homeworkId,
    roomCode: room.code,
    courseId: room.courseId,
    title: `${room.title} — Targeted Practice`,
    subject: room.subject,
    createdAt: now,
    focusTopics: topicsCovered,
    questions: hwQuestions,
  };

  const recap: SessionRecap = {
    id: makeId('recap'),
    roomCode: room.code,
    courseId: room.courseId,
    title: room.title,
    subject: room.subject,
    createdAt: now,
    durationMinutes,
    summary,
    topicsCovered,
    examFocus,
    clarifiedMoments,
    quizAccuracyPct,
    tutorRecommendation,
    snapshotThumbnails: room.snapshots.slice(-4).map((s) => s.thumbnailDataUrl),
    homeworkId,
  };

  luminaDb.saveHomework(homework);
  luminaDb.saveRecap(recap);

  return { recap, homework };
}

/** Marks every question that can be marked without a person. */
function markHomework(hw: HomeworkAssignment, answers: Record<string, string | number>): NonNullable<HomeworkSubmission['marks']> {
  const marks: NonNullable<HomeworkSubmission['marks']> = {};
  for (const q of hw.questions) {
    const ans = answers[q.id];
    // Open questions have no model answer to mark against: the teacher reads them.
    if (q.open) continue;
    if (q.type === 'mcq') marks[q.id] = { points: Number(ans) === q.correctIndex ? 1 : 0, max: 1, kind: 'choice' };
    // Numbers with units, formulas, rubric criteria, then the key ideas of the model answer.
    else marks[q.id] = feedbackOf(markAnswer(ans, q, 1), 1, q.rubric);
  }
  return marks;
}

/** The score over what has been decided: an answer waiting for the teacher is not a wrong answer. */
function scoreOf(marks: NonNullable<HomeworkSubmission['marks']>): { score: number; total: number } {
  const decided = Object.values(marks).filter((m) => !m.review);
  return {
    score: Math.round(decided.reduce((n, m) => n + m.points, 0) * 10) / 10,
    total: decided.reduce((n, m) => n + m.max, 0),
  };
}

export function gradeHomeworkSubmission(
  hw: HomeworkAssignment,
  studentName: string,
  answers: Record<string, string | number>,
  studentId?: string
): HomeworkSubmission {
  const marks = markHomework(hw, answers);
  const submission: HomeworkSubmission = {
    id: makeId('hwsub'),
    homeworkId: hw.id,
    ...(studentId ? { studentId } : {}),
    studentName: studentName.trim() || 'Student',
    answers,
    ...scoreOf(marks),
    submittedAt: Date.now(),
    marks,
  };
  luminaDb.saveHomeworkSubmission(submission);
  return submission;
}

/** The teacher's own mark for one answer, 0 to 1. undefined when there is no such question. */
export function teacherMarkAnswer(hw: HomeworkAssignment, submission: HomeworkSubmission, questionId: string, share: number): HomeworkSubmission | undefined {
  const q = hw.questions.find((x) => x.id === questionId);
  if (!q || !Number.isFinite(share)) return undefined;
  const marks = { ...(submission.marks ?? markHomework(hw, submission.answers)) };
  const points = Math.round(Math.min(1, Math.max(0, share)) * 10) / 10;
  marks[questionId] = { points, max: 1, kind: marks[questionId]?.kind ?? 'text', byTeacher: true };
  const next: HomeworkSubmission = { ...submission, marks, ...scoreOf(marks) };
  luminaDb.saveHomeworkSubmission(next);
  return next;
}

export function buildAnkiTsv(room: RoomState): string {
  const notesArts = room.artifacts.filter((a): a is NotesArtifact => a.kind === 'notes');
  const rows: string[] = [];
  for (const art of notesArts) {
    for (const fc of art.flashcards) {
      const f = fc.front.replace(/\t|\n/g, ' ');
      const b = fc.back.replace(/\t|\n/g, ' ');
      const tag = fc.tag.replace(/\s+/g, '_');
      rows.push(`${f}\t${b}\t${tag}`);
    }
  }
  if (rows.length === 0) {
    for (const sig of room.intelligence.examSignals) {
      rows.push(`${sig.concept.replace(/\t|\n/g, ' ')}\t${sig.quote.replace(/\t|\n/g, ' ')}\tExamSignal`);
    }
  }
  return rows.join('\n');
}

/** A CSV cell. Students choose their own names, so one starting like a formula is kept as text. */
function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildGradebookCsv(
  room: RoomState,
  quizResults: Record<string, QuizAggregatedResults>,
  hwSubmissions: HomeworkSubmission[]
): string {
  const lines: string[] = ['Student Name,Pulse Status,Homework Score,Homework Submitted At'];
  // One line per person: a student who joined from two devices is still one.
  const people = room.students.filter((st, i) => !st.studentId || room.students.findIndex((x) => x.studentId === st.studentId) === i);
  const fold = (n: string) => n.trim().toLowerCase();
  for (const st of people) {
    const namesakes = people.filter((x) => fold(x.name) === fold(st.name)).length;
    const sub =
      (st.studentId && hwSubmissions.find((s) => s.studentId === st.studentId)) ||
      // By name only when it can mean nobody else.
      (namesakes === 1 ? hwSubmissions.find((s) => (!s.studentId || !st.studentId) && fold(s.studentName) === fold(st.name)) : undefined);
    const hwScore = sub ? `${sub.score}/${sub.total}` : 'Not submitted';
    const hwAt = sub ? new Date(sub.submittedAt).toISOString() : '';
    lines.push(`${csvCell(st.name)},${st.pulse},${hwScore},${hwAt}`);
  }
  const quizzes = room.artifacts.filter((a): a is QuizArtifact => a.kind === 'quiz');
  if (quizzes.length > 0) {
    lines.push('');
    lines.push('Quiz Title,Responses,Average Score,Total Questions');
    for (const qz of quizzes) {
      const res = quizResults[qz.id];
      lines.push(
        `${csvCell(qz.title)},${res?.totalResponses ?? 0},${res?.averageScore ?? 0},${qz.questions.length}`
      );
    }
  }
  return lines.join('\n');
}
