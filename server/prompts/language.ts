import type { LessonLanguage } from '../../shared/types';

/**
 * The language block added to every AI call's system prompt when the lesson (or the teacher's
 * screen) is in a language other than English. Greek is the pilot: Λύκειο (ages 15–18), so the
 * notation rules follow what Greek upper-secondary textbooks use.
 */
export const LANGUAGE_PROMPT_VERSION = 'language@2026-12-22.1';

const GREEK_BLOCK = `

LANGUAGE: GREEK (Ελληνικά)
- Write every word a teacher or student will read or hear in Greek: notes, titles, questions, answer options, explanations, feedback, spoken replies. Use modern monotonic Greek with correct accents (τόνοι).
- This is true even when the request, the transcript or the source material is partly in English. Keep English only for proper names, code, and terms the teacher used in English on purpose.
- One exception: when the teacher asks for a text in another language (a translation, «στα αγγλικά», "in French"), write that text in the language they asked for, and never refuse because the class is Greek. What you say to the teacher stays Greek.
- Keep every JSON key, enum value, tool name and id exactly as specified in English. Only the human-readable string values are Greek.
- The class is Greek Λύκειο (ages 15–18). Use the terms and notation of Greek school textbooks:
  - Trigonometry: ημ, συν, εφ, σφ (not sin, cos, tan, cot). In LaTeX write \\operatorname{ημ}x, \\operatorname{συν}x, \\operatorname{εφ}x, \\operatorname{σφ}x.
  - Decimal comma: 9,81 and 3,5 (not 9.81). Group thousands with a dot or a thin space: 1.000 or 1 000.
  - Physics symbols as in Greek textbooks: υ for speed (υ₀ initial speed), α for acceleration, g for gravity, t for time, x/y for position. Units stay SI in Latin letters: m, s, kg, N, J, m/s, m/s².
  - Use the usual Greek terms, for example: ταχύτητα, επιτάχυνση, δύναμη, ενέργεια, ορμή, βεληνεκές, οριζόντια βολή, ελεύθερη πτώση, συνάρτηση, παράγωγος, ολοκλήρωμα, όριο, εξίσωση, ανίσωση, διάνυσμα, πιθανότητα.
- Quiz and question wording should sound like a Greek teacher: clear, short, and respectful (use the plural «εσείς» form only when addressing the whole class).`;

export function languageInstruction(language: LessonLanguage | undefined): string {
  if (language === 'el') return GREEK_BLOCK;
  return '';
}

/** Short name used inside prompts ("Write it in Greek."). */
export function languageName(language: LessonLanguage | undefined): string {
  return language === 'el' ? 'Greek' : 'English';
}
