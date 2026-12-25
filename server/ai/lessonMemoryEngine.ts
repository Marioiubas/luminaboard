import { fields, list, text } from './jsonSchema';
import { runConfiguredJsonAI } from './providerRunner';
import { LESSON_MEMORY_PROMPT } from '../prompts/memory';
import { parseLearnedLesson, type LearnedLesson, type LessonDigest } from '../schoolMemory';

/** Asks the fast model what a finished lesson should teach Lumina. Null when no AI is configured. */
export async function learnFromLesson(
  digest: LessonDigest,
  info: { title?: string; subject?: string; quizMistakes?: string[] }
): Promise<LearnedLesson | null> {
  const userPrompt = [
    info.subject ? `Subject: ${info.subject}` : '',
    info.title ? `Lesson: ${info.title}` : '',
    '',
    digest.notes ? `Board notes:\n${digest.notes}` : 'Board notes: (none)',
    '',
    digest.transcript ? `What the teacher said:\n"${digest.transcript}"` : '',
    info.quizMistakes?.length ? `\nQuiz results showed:\n${info.quizMistakes.map((m) => `- ${m}`).join('\n')}` : '',
  ]
    .filter((line, i, arr) => line !== '' || arr[i - 1] !== '')
    .join('\n');

  const ai = await runConfiguredJsonAI({
    systemPrompt: LESSON_MEMORY_PROMPT,
    userPrompt,
    maxTokens: 700,
    schema: fields({ summary: text(), terms: list(text()), misconceptions: list(text()) }),
    fast: true,
    timeoutMs: 25_000,
    memory: false, // summarise this lesson on its own terms
  });
  return ai ? parseLearnedLesson(ai.raw) : null;
}
