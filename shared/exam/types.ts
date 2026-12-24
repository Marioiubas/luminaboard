import type { Person } from '../lab/genes';

/**
 * Mock exams. A paper is made on the server from a subject and a number, so the same number gives
 * the same paper to a whole class. What is here is what a student may see; the answers stay on the
 * server until the paper is handed in.
 *
 * No question is written by an AI. Each one comes with an answer the app worked out itself, or, for
 * proofs and explanations, with a list of what the answer must contain for a person to mark.
 */
export type ExamItemKind =
  | 'choice' // one of the options
  | 'truth' // Σωστό or Λάθος for each statement
  | 'match' // each left line to one of the right
  | 'number'
  | 'numbers' // several numbers, e.g. what a program writes
  | 'formula'
  | 'set' // intervals
  | 'words' // one or more fields with letters: forms or a sentence
  | 'code' // a program in ΓΛΩΣΣΑ
  | 'written'; // marked by a person: on paper, or typed here

export interface ExamItem {
  id: string;
  marks: number;
  /** Where in the examined material: book and paragraph, e.g. `2433/2.6`; one for each statement in `truth`. */
  at: string | string[];
  ask: string;
  /** Said before the item, for a question made of parts that have nothing to do with each other. */
  intro?: string;
  /** Measurements that go with it: the first row is the heading. */
  table?: string[][];
  /** A family tree that goes with it. */
  family?: Person[];
  /** A graph to be read. */
  chart?: ExamChart;
  kind: ExamItemKind;
  options?: string[];
  statements?: string[];
  left?: string[];
  right?: string[];
  unit?: string;
  /** `words`: what goes in each field; one empty name for a whole sentence. The answer is one string, a line for each field. */
  fields?: string[];
  /** `words`: Ancient Greek, with breathings and accents. */
  greek?: boolean;
  /** `written`: it can be typed here. How many words it asks for, when it says. */
  typed?: { min?: number; max?: number };
  /** Written before the field: «y =». */
  label?: string;
  task?: { id: string; sample: { input: string[]; output: string[] }; starter: string };
}

/** Lines on one pair of axes. Papers are printed in black and white: the lines differ by their dashes and carry their names. */
export interface ExamChart {
  x: string;
  y: string;
  lines: Array<{ name?: string; points: Array<[number, number]> }>;
  xTicks: number[];
  /** Without them the graph shows only the shape. */
  yTicks?: number[];
  /** Moments worth a name: «ένεση». */
  marks?: Array<{ x: number; label: string }>;
}

/** A text to read, with where it comes from. Without a kind it is Ancient Greek; `prose` has paragraphs the questions name by number. */
export interface ExamReading { source: string; text: string; title?: string; kind?: 'prose' | 'verse'; /** Words and facts the reader needs, under the text. */ note?: string }

export interface ExamQuestion {
  /** «Α», «Β», … or a number in practice on one section. */
  id: string;
  marks: number;
  stem?: string;
  /** A program or a table that goes with it, in fixed-width letters. */
  code?: string;
  reading?: ExamReading;
  /** A second text to set beside it: «Κείμενο 2». */
  second?: ExamReading;
  items: ExamItem[];
}

/** full: the whole paper; Α, Β, Γ, Δ: one part; a place like `2433/2.6`: practice on that section. */
export type ExamScope = string;

export interface ExamPaperView {
  subjectId: string;
  subject: string;
  year: number;
  seed: number;
  scope: ExamScope;
  minutes: number;
  marks: number;
  questions: ExamQuestion[];
  /** Changes when the questions do: an old paper is not marked with new answers. */
  rev: string;
  /** Practice: the paper with its answers, which only the server can open. It marks a paper whose questions have changed since. */
  sealed?: string;
}

export type ExamAnswer = string | number | Array<number | null>;
export type ExamAnswers = Record<string, ExamAnswer>;
/** Answers changed on one device, and how long ago in ms. Devices' clocks differ; how long ago does not. */
export type ExamEdits = Record<string, { v: ExamAnswer; ago: number }>;

export type ItemState = 'right' | 'part' | 'wrong' | 'blank' | 'hand';
export interface ItemMark {
  id: string;
  max: number;
  /** For `hand` the marks wait for a person. */
  got: number;
  state: ItemState;
  /** The answer, and how it comes out. */
  answer: string;
  how?: string;
  /** For a person: what to look for and what each is worth. */
  criteria?: Array<{ text: string; marks: number }>;
  /** `truth` and `match`: which lines were right. */
  lines?: boolean[];
  /** `words` in Ancient Greek: which fields have the letters right and the accents wrong. They get half. */
  accents?: boolean[];
  /** Why each statement holds or not. */
  why?: string[];
  /** What probably went wrong. */
  slip?: string;
  /** A right answer that is written differently at school. */
  tip?: string;
  /** sampled: a formula that agrees with ours at every value tried, without a proof. */
  note?: 'unread' | 'syntax' | 'tests' | 'sampled';
  tests?: [passed: number, total: number];
}

export interface SectionScore {
  at: string;
  got: number;
  max: number;
  /** A person gave one mark to a part with several sections: what each got of it is worked out, not known. */
  estimated?: boolean;
}

export interface ExamResult {
  marks: ItemMark[];
  /** Checked by the app, and still waiting for a person. */
  got: number;
  max: number;
  hand: number;
}

/** Subjects with questions the app can work out (server/exam). One exam can be listed under two books. */
export const EXAM_SUBJECTS = ['C-2355', 'C-2356', 'C-2358', 'C-2357', 'C-2086', 'C-2079', 'C-2360', 'C-2359', 'C-2064', 'C-2073', 'C-2062', 'C-2074', 'C-2069', 'A-2027', 'B-2049', 'B-2052', 'C-5308', 'A-2028', 'B-2050', 'A-2032', 'B-2056', 'A-2033', 'B-2040', 'A-2024', 'B-2044', 'C-2068', 'B-5302', 'A-2019', 'B-2039', 'A-2029', 'B-2053'];
/** Where Lumina may write remarks on a typed text: Νεοελληνική Γλώσσα και Λογοτεχνία, which is marked by criteria. */
export const REMARKS_IN = ['C-2074', 'A-2029', 'B-2053'];
