import type { LessonChapter } from '../books/types';
import examsJson from './exams.json';
import schoolExamsJson from './schoolExams.json';
import syllabusJson from './syllabus.json';
import type { ExamForm, ExamPaper, NationalExams, SchoolExams, SchoolPaper, Standing, Syllabus, SyllabusAnswer, SyllabusDecision, SyllabusEntry, SyllabusPart } from './types';

export * from './types';

export const SYLLABUS = syllabusJson as unknown as Syllabus;

const decisionOf = (e: SyllabusEntry) => SYLLABUS.decisions.find((d) => d.id === e.decision)!;

type Place = Pick<LessonChapter, 'subjectId' | 'bookId' | 'chapter' | 'section'>;

function answer(entry: SyllabusEntry, standing: Standing, lines: string[], notes: string[] = []): SyllabusAnswer {
  return { standing, decision: decisionOf(entry), subject: entry.name, lines, notes };
}

/** Summaries, questions and exercises at the end of a chapter: the decisions speak of the theory's sections, not of these. */
const BACK_MATTER = /^(?:σ[υύ]νοψη|περ[ιί]ληψη|ερωτ[ηή]σεις|ασκ[ηή]σεις|προβλ[ηή]ματα|επαναληπτικ|γενικ[εέ]ς ασκ|λ[υύ]σεις|λεξιλ[οό]γιο)/i;
const ACTIVITIES = /^(?:δραστηρι[οό]τητ|[εέ]νθετ|πρ[οό]σθετο υλικ)/i;

const said = (p: SyllabusPart): string[] => (p.lines.length ? p.lines : [p.heading]);

function placeIn(entry: SyllabusEntry, place: Place): SyllabusAnswer {
  const book = entry.books.find((b) => b.id === place.bookId);
  // Solutions, grammars and lab guides are seldom named: silence about a book is not a "no".
  if (!book) return answer(entry, 'unknown', []);
  // A book whose chapters we do not have: the decision's list is all that can be told.
  if (!place.chapter) return answer(entry, 'part', book.parts.map((p) => p.heading));
  const parts = book.parts.filter((p) => p.chapter === place.chapter);
  const unplaced = book.parts.filter((p) => !p.chapter);
  if (!parts.length) return unplaced.length ? answer(entry, 'unknown', unplaced.map((p) => p.heading)) : answer(entry, 'out', []);
  const notes = parts.flatMap((p) => p.notes ?? []);
  if (!place.section) return answer(entry, parts.some((p) => p.whole) ? 'in' : 'part', parts.flatMap(said), notes);
  const links = parts.flatMap((p) => (p.sections ?? []).filter((s) => s[0] === place.section).map((s) => ({ line: p.lines[s[1]], part: s[2] === 1 })));
  if (links.length) return answer(entry, links.some((l) => l.part) ? 'part' : 'in', links.map((l) => l.line), notes);
  if (parts.some((p) => p.whole)) return answer(entry, 'in', parts.flatMap(said), notes);
  if (ACTIVITIES.test(place.section)) {
    const ruled = (entry.notes ?? []).filter((n) => /δραστηριότητες[^.]*δεν/i.test(n));
    return ruled.length ? answer(entry, 'out', [], ruled) : answer(entry, 'part', parts.flatMap(said), notes);
  }
  if (BACK_MATTER.test(place.section)) return answer(entry, 'part', parts.flatMap(said), notes);
  // Out only when every line of the decision has found its section; otherwise this one may be meant by another.
  const loose = parts.flatMap((p) => p.lines.filter((_, i) => !(p.sections ?? []).some((s) => s[1] === i)));
  return loose.length ? answer(entry, 'unknown', loose, notes) : answer(entry, 'out', [], notes);
}

/** What each decision says about a place in a school book, the national exams first. Empty when no decision covers the subject. */
export function syllabusAt(place: Place): SyllabusAnswer[] {
  return SYLLABUS.entries
    .filter((e) => e.subjects.includes(place.subjectId))
    .map((e) => placeIn(e, place))
    .sort((a, b) => Number(a.decision.exam === 'school') - Number(b.decision.exam === 'school'));
}

/** All that a subject's exam covers, per book. */
export const syllabusOf = (subjectId: string): SyllabusEntry[] => SYLLABUS.entries.filter((e) => e.subjects.includes(subjectId));
export { decisionOf };

/** Form, dates and fields of the national exams of one year. */
export const NATIONAL_EXAMS = examsJson as unknown as NationalExams;
/** Form of the exams inside the school. Subjects whose form is not written down yet are missing. */
export const SCHOOL_EXAMS = schoolExamsJson as unknown as SchoolExams;
export const schoolPaperOf = (subjectId: string): SchoolPaper | undefined => SCHOOL_EXAMS.subjects.find((s) => s.subjects.includes(subjectId));
/** The form of a subject's exam: the national one when it has one, else the school's. */
export function examFormOf(subjectId: string): ExamForm | undefined {
  const national = NATIONAL_EXAMS.subjects.find((s) => s.subjects.includes(subjectId));
  if (national) return { exam: 'national', examYear: NATIONAL_EXAMS.examYear, minutes: NATIONAL_EXAMS.minutes, paper: national };
  const school = schoolPaperOf(subjectId);
  return school && { exam: 'school', examYear: SCHOOL_EXAMS.examYear, minutes: school.minutes, paper: school };
}
export const examPaperOf = (subjectId: string): ExamPaper | undefined => examFormOf(subjectId)?.paper;
/** The decision that says what a practice paper of a subject may ask: of the same exam and year as its form. */
export function examDecisionOf(subjectId: string): SyllabusDecision | undefined {
  const form = examFormOf(subjectId);
  return form && SYLLABUS.decisions.find((d) => d.exam === form.exam && d.examYear === form.examYear);
}
/** The final mark out of 20 from the markers' marks out of 100; null while a third marker is needed. */
export function nationalMark(a: number, b: number, third?: number): number | null {
  // Marks for lines are thirds and fifths: a rounding error is not a difference.
  if (Math.abs(a - b) <= NATIONAL_EXAMS.marking.thirdMarkerOver + 1e-9) return (a + b) / 10;
  if (third === undefined) return null;
  const [x, y] = [a, b, third].sort((p, q) => q - p);
  return (x + y) / 10;
}
