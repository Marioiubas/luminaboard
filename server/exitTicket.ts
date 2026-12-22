/**
 * Exit tickets: a short quiz made from questions the teacher saved in the question bank.
 *
 * Only questions with real answer choices and a known correct answer are used. Nothing is made up
 * to fill a gap: a quiz that marks students must be the teacher's own.
 */
import crypto from 'node:crypto';
import type { QuestionBankItem, QuizArtifact, QuizQuestion } from '../shared/types';

const MAX_OPTIONS = 4;

/** The question as a quiz question, or null when it has no choices or no known correct answer. */
export function exitTicketQuestion(item: QuestionBankItem): Omit<QuizQuestion, 'id'> | null {
  const options = (item.options || []).map((o) => o.trim()).filter(Boolean);
  if (options.length < 2) return null;
  const correctText = item.correctIndex !== undefined ? item.options?.[item.correctIndex]?.trim() : item.sampleAnswer?.trim();
  const correct = correctText ? options.indexOf(correctText) : -1;
  if (correct < 0) return null;
  // Keep the correct answer when a long list is cut.
  const kept = options.slice(0, MAX_OPTIONS);
  if (correct >= MAX_OPTIONS) kept[MAX_OPTIONS - 1] = options[correct];
  return {
    type: item.type === 'tf' ? 'tf' : 'mcq',
    prompt: item.prompt,
    options: kept,
    correctIndex: Math.min(correct, MAX_OPTIONS - 1),
    explanation: item.explanation,
    ...(item.topic ? { topic: item.topic } : {}),
  };
}

export function buildExitTicket(
  items: QuestionBankItem[],
  opts: { title?: string; subject: string; language?: string; now?: number }
): QuizArtifact | null {
  const questions = items
    .map(exitTicketQuestion)
    .filter((q): q is Omit<QuizQuestion, 'id'> => Boolean(q))
    .map((q, i) => ({ id: `etq-${i + 1}-${crypto.randomUUID().slice(0, 4)}`, ...q }));
  if (!questions.length) return null;
  const greek = opts.language === 'el';
  return {
    id: `art-${crypto.randomUUID().slice(0, 8)}`,
    kind: 'quiz',
    title: opts.title?.trim() || (greek ? `Ερωτήσεις εξόδου — ${opts.subject}` : `Exit Ticket — ${opts.subject}`),
    createdAt: opts.now ?? Date.now(),
    providerUsed: greek ? 'Τράπεζα ερωτήσεων' : 'Question bank',
    liveOnStudents: true,
    sourceSummary: greek
      ? `${questions.length} ${questions.length === 1 ? 'ερώτηση' : 'ερωτήσεις'} από την τράπεζα ερωτήσεων.`
      : `${questions.length} question${questions.length === 1 ? '' : 's'} from the question bank.`,
    revealed: false,
    questions,
  };
}
