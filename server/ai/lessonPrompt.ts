import { GRADE_NAMES } from '../../shared/books';
import type { LessonChapter } from '../../shared/books/types';
import { SYLLABUS, syllabusAt, type SyllabusAnswer, type SyllabusDecision } from '../../shared/curriculum';

const MAX_WORDS = 1400;
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}…` : s);

const examOf = (d: SyllabusDecision) => (d.exam === 'national' ? `Πανελλαδικές εξετάσεις ${d.examYear}` : `ενδοσχολικές εξετάσεις ${d.schoolYear}`);

const STANDING = {
  in: 'all of it is examined',
  part: 'only this much is examined',
  out: 'NOT examined',
  unknown: 'not clear from the decision; these lines may be about it',
};

/** One decision's word on a place in the book, for the AI. */
export function syllabusFact(a: SyllabusAnswer): string {
  if (a.standing === 'unknown' && !a.lines.length) return `${examOf(a.decision)} (απόφαση ${a.decision.ref}): the decision does not mention this book.`;
  const words = [...a.lines, ...a.notes].map((l) => `«${l}»`).join('; ');
  return `${examOf(a.decision)} (απόφαση ${a.decision.ref}): ${STANDING[a.standing]}${words ? `: ${clip(words, MAX_WORDS)}` : '.'}`;
}

export function examInstruction(lesson: LessonChapter): string[] {
  const answers = syllabusAt(lesson);
  if (!answers.length) return ['Do not say what is or is not examinable this year: you have no official decision for this subject.'];
  return [
    'Exam material, from the official decision (the only thing you may say about what is examined; add nothing to it and always name the year):',
    ...answers.map(syllabusFact),
    'You may teach anything the teacher asks for. When you set exam practice, keep inside this; when what you write is outside it, say in a few words that it is extra («εκτός εξεταστέας ύλης»).',
  ];
}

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
    'You have only the titles above, not the book: never quote it, or name its pages, exercise numbers or figures.',
    ...examInstruction(lesson),
  ].join('\n');
}

const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ς/g, 'σ').replace(/[^\p{L}\p{N}.]+/gu, ' ').trim();

/** Look-up: what is examined in a subject, or the lines of the decisions about a topic. */
export function syllabusLookup(query: string | undefined, lesson: LessonChapter | null | undefined): string {
  const q = fold(query ?? '');
  const words = q.split(' ').filter((w) => w.length > 2 || /\d/.test(w));
  const stems = words.map((w) => (w.length > 5 ? w.slice(0, -2) : w));
  const named = SYLLABUS.entries.filter((e) => stems.some((s) => s.length > 3 && fold(e.name).includes(s)));
  const mine = lesson ? SYLLABUS.entries.filter((e) => e.subjects.includes(lesson.subjectId)) : [];
  const pool = named.length ? named : mine.length ? mine : SYLLABUS.entries;
  // Words that only name the subject or the exams say nothing about the topic.
  const topic = stems.filter((s) => !/^(υλη|εξετ|πανελ|φετο|αυτο|ειναι|μεσα|εκτο|εντο|κεφα|παραγ)/.test(s) && !named.some((e) => fold(e.name).includes(s)));
  const out: string[] = [];
  for (const e of pool) {
    const d = SYLLABUS.decisions.find((x) => x.id === e.decision)!;
    const rows = e.books.flatMap((b) => b.parts.flatMap((p) => {
      if (!topic.length) return [p.lines.length ? `${p.heading}: ${clip(p.lines.join('; '), 260)}` : `${p.heading} (whole chapter)`];
      const inHeading = topic.every((s) => fold(p.heading).includes(s));
      const hit = inHeading ? p.lines : p.lines.filter((l) => topic.some((s) => fold(l).includes(s)));
      return inHeading || hit.length ? [`${p.heading}${hit.length ? `: ${hit.join('; ')}` : ' (whole chapter)'}`] : [];
    }));
    if (rows.length) out.push(`${e.name}, ${examOf(d)} (απόφαση ${d.ref}):\n- ${rows.join('\n- ')}`);
  }
  if (!out.length) return pool.length ? `The decisions we have do not mention it in ${pool.slice(0, 3).map((e) => e.name).join(', ')}. That may mean it is not examined; say to check the decision.` : 'No official decision is stored.';
  return out.join('\n\n');
}
