import { GRADE_NAMES } from '../../shared/books';
import type { LessonChapter } from '../../shared/books/types';

/**
 * Where the class is in its school book, for every AI call of the lesson. The titles come from the
 * official catalogue (never from what a browser typed), so they are safe inside the prompt.
 */
export function lessonInstruction(lesson: LessonChapter | null | undefined): string {
  if (!lesson) return '';
  const at = [lesson.chapter && `chapter «${lesson.chapter}»`, lesson.section && `section «${lesson.section}»`].filter(Boolean).join(', ');
  return [
    '\n\nThis lesson',
    `Class: ${GRADE_NAMES[lesson.grade].el}, Γενικό Λύκειο (Greek upper secondary school). Subject: ${lesson.subject}. School book: «${lesson.book}»${at ? `, ${at}` : ''}.`,
    'Keep to what this class knows at this point: its terms, symbols and methods, and the kinds of question Greek schools ask (Σωστό–Λάθος with a reason, multiple choice, matching, problems with parts α, β, γ). Use nothing from later classes unless asked.',
    'You have only the titles above, not the book: never quote it, or name its pages, exercise numbers or figures. Do not say what is or is not examinable this year.',
  ].join('\n');
}
