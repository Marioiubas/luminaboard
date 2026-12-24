/**
 * What is examined, and who says so. Each layer is one official decision for one school year:
 * the national exams and the schools' own exams are different layers and are never mixed.
 *
 * The lines are the decision's own words, exclusions included. Nothing here is worked out by the
 * AI, and what no decision covers is "unknown", not "out".
 */
export type ExamKind = 'national' | 'school';

export interface SyllabusDecision {
  id: string;
  exam: ExamKind;
  /** The year of the exams, e.g. 2027. */
  examYear: number;
  /** The school year it is taught in, as the book catalogue writes it. */
  schoolYear: string;
  title: string;
  /** Protocol number and date, with the gazette issue when there is one. */
  ref: string;
  url: string;
}

/** A section of the book that a line of the decision covers. `part`: with exceptions or up to a point. */
export type SectionLink = [section: string, line: number, part?: 1];

export interface SyllabusPart {
  /** The chapter's title in our book catalogue; missing when the catalogue has no chapters for that book. */
  chapter?: string;
  /** The heading as the decision writes it. */
  heading: string;
  /** What is examined from it, word for word. Empty when the whole chapter is, with nothing more said. */
  lines: string[];
  /** Remarks of the decision that belong to this chapter. */
  notes?: string[];
  /** The whole chapter is examined. */
  whole?: 1;
  sections?: SectionLink[];
}

export interface SyllabusEntry {
  decision: string;
  /** Subject as the decision names it. */
  name: string;
  /** The catalogue's subjects it is about. */
  subjects: string[];
  books: Array<{ id: string; parts: SyllabusPart[] }>;
  /** Remarks about the whole subject, word for word. */
  notes?: string[];
}

export interface Syllabus {
  decisions: SyllabusDecision[];
  entries: SyllabusEntry[];
}

/** in: all of it; part: some of it; out: the decision does not include it; unknown: no decision tells. */
export type Standing = 'in' | 'part' | 'out' | 'unknown';

export interface SyllabusAnswer {
  standing: Standing;
  decision: SyllabusDecision;
  subject: string;
  /** The decision's words about this place in the book. */
  lines: string[];
  notes: string[];
}

interface Source {
  ref: string;
  url: string;
}
/** One subject's paper: what each part asks and what it is worth, out of 100. */
export interface ExamPaper {
  name: string;
  subjects: string[];
  /** `items` is how recent papers split the part; the law does not fix it. */
  parts: Array<{ id: string; marks: number; kind: string; items: string }>;
  notes?: string;
  amended?: Source;
}
export interface NationalPaper extends ExamPaper {
  /** ISO day. */
  date: string;
}
export interface NationalExams {
  examYear: number;
  checkedOn: string;
  minutes: number;
  start: string;
  form: Source;
  timetable: Source;
  marking: Source & { thirdMarkerOver: number };
  fields: Array<{ n: number; title: string; subjects: string[] }>;
  subjects: NationalPaper[];
}

/** A paper of the exams inside the school. The teachers of the class set it on the day; there is no common date. */
export interface SchoolPaper extends ExamPaper {
  minutes: number;
  /** Parts drawn from the ministry's question bank (Τράπεζα Θεμάτων), or questions of a part, as «1iv». The teachers set the rest. */
  bank: string[];
}
export interface SchoolExams {
  examYear: number;
  schoolYear: string;
  checkedOn: string;
  form: Source;
  amended: Source;
  duration: Source;
  guidance: Source;
  subjects: SchoolPaper[];
}
/** What a practice paper of a subject follows. */
export interface ExamForm {
  exam: ExamKind;
  examYear: number;
  minutes: number;
  paper: ExamPaper;
}
