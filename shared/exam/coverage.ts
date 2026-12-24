/** What the app has for each line of the exam decision, who has checked it, and what is missing. */
import type { ExamKind } from '../curriculum/index';
import type { ReadByTeacher } from './review';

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
  /** How many questions a teacher of the subject has approved; without it, none. */
  read?: ReadByTeacher;
}
export interface Coverage { examYear: number; subjects: CoverageSubject[] }

/** Fewer kinds than this repeat soon. */
export const FEW = 3;
