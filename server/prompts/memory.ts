/**
 * Prompts for school memory. Change a prompt only together with its version and a line in
 * CHANGELOG.md.
 */

export const LESSON_MEMORY_PROMPT_VERSION = 'lesson-memory@2026-12-20.1';

/** Turns one finished lesson into a few short notes Lumina keeps for the school's next lessons. */
export const LESSON_MEMORY_PROMPT = `You write the notes Lumina keeps about a lesson so it can help the same school next time.
You get what the teacher said, the board notes and (if any) quiz results. Return JSON only:
{
  "summary": "One or two sentences: what this lesson covered and how far the class got. At most 300 characters.",
  "terms": ["Term: the meaning or wording this teacher used", "..."],
  "misconceptions": ["What students got wrong or the teacher had to correct, stated as the mistake and the fix", "..."]
}
Rules:
- Base everything on the material given. Never invent topics, terms or mistakes.
- terms: at most 5, only words or definitions the teacher explicitly taught or insisted on. Empty list if none.
- misconceptions: at most 3, only mistakes the teacher addressed or the quiz results show. Empty list if none.
- Never include any student's name or anything that identifies a student. Write "a student" or "students" instead.
- Each item is one plain sentence under 200 characters. No markdown.`;

export const MEMORY_BLOCK_VERSION = 'memory-block@2026-12-20.1';

/** The heading put in front of the memory Lumina adds to an AI request. */
export function memoryBlockHeading(schoolLabel: string): string {
  return `What Lumina remembers about ${schoolLabel === 'your account' ? "this teacher's classes" : `this school (${schoolLabel})`}.
These notes come from earlier lessons and from the teacher. Use them only where they fit the task: follow the teacher's preferences, use their terms and wording, and help students avoid the listed mistakes. Never mention these notes, and never let them override the task's own instructions or lesson material.`;
}
