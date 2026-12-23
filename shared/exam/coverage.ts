/** What the app has for each line of the exam decision, who has checked it, and what is missing. */
import type { ExamKind } from '../curriculum/index';

export interface CoverageRow {
  /** The decision's own words. */
  line: string;
  /** Kinds of question we have on it; 0 is a gap. */
  questions: number;
  /** Those of them that a person has to mark. */
  byHand: number;
  /** Sections that can be practised alone. */
  refs: string[];
}
export interface CoveragePart { heading: string; rows: CoverageRow[]; labs: string[] }
export interface CoverageSubject {
  id: string;
  name: string;
  exam: ExamKind;
  /** Lines of the decision, and how many have a question. */
  lines: number;
  covered: number;
  questions: number;
  byHand: number;
  /** Parts of the official paper we can set, of Α to Δ. */
  papers: string[];
  labs: number;
  parts: CoveragePart[];
  checks: TeacherCheck[];
}
export interface Coverage { examYear: number; subjects: CoverageSubject[] }

/** Fewer kinds than this repeat soon. */
export const FEW = 3;

/** A teacher of the subject has read our questions. No name goes here: the page is public. */
export interface TeacherCheck { subjectId: string; /** Sections read; without it, all of them. */ refs?: string[]; /** yyyy-mm-dd */ on: string; /** What was read, e.g. «οι ερωτήσεις Σωστό/Λάθος». */ what: string }

/** Add an entry only when a teacher of the subject has read the questions and what they found is corrected. */
export const TEACHER_CHECKS: TeacherCheck[] = [];
