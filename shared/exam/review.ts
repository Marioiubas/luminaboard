/** A teacher of the subject reads our questions, by a private link, and says for each whether it is right. */
import type { ExamQuestion, ItemMark } from './types';

export type Verdict = 'ok' | 'fix';
/** What one reader said of one question. The question is known by its content: when that changes, it is unread again. */
export interface ReviewMark { verdict: Verdict; /** What is wrong, or a remark. */ note?: string; at: number }

/** A statement to be called right or wrong. */
export interface ReviewStatement { id: string; text: string; right: boolean; why: string }
/** A question, whole. Some change their numbers or words each time: then there are several examples. */
export interface ReviewQuestion { id: string; examples: number; example: ReviewExample }
export interface ReviewExample { n: number; question: ExamQuestion; answers: ItemMark[]; /** The mistakes the app recognises, by item: the answer they lead to and what it says to the student. */ mistakes?: Record<string, Array<[gives: string, say: string]>>; /** For a program: what the students' programs are compared with, by item. */ programs?: Record<string, GlossaKey> }
export interface GlossaKey { solution: string; cases: Array<{ note: { el: string; en: string }; input: string[]; output: string[] }> }

/** `ref` is a section of the decision, or `paper:Α` for what only whole papers have. */
export interface ReviewSection { ref: string; ids: string[] }
export interface ReviewDesk {
  subjectId: string;
  name: string;
  /** False when the link is closed: the reader sees what they wrote and changes nothing. */
  open: boolean;
  sections: ReviewSection[];
  mine: Record<string, ReviewMark>;
}
/** A remark on a question that has since changed or gone. */
export interface OldNote { about: string; note: string; at: number }
export interface ReviewSectionView { ref: string; statements: ReviewStatement[]; questions: ReviewQuestion[]; old: OldNote[] }

/** What the site's owner sees. */
export interface ReviewInvite { id: string; subjectId: string; who: string; token: string; open: boolean; createdAt: number; /** When they last wrote something. */ lastAt?: number; ok: number; fix: number }
export interface ReviewNote { id: string; inviteId: string; /** Not given to students because of this remark. */ held: boolean; /** When the owner chose to give it again all the same. */ cleared?: number; subjectId: string; who: string; ref: string; about: string; note: string; verdict: Verdict; at: number; /** The question has changed since, or gone. */ changed: boolean }
export interface ReviewOverview { subjects: Array<{ id: string; name: string; grade: string }>; invites: ReviewInvite[]; notes: ReviewNote[] }

/** For the public page: how many of a subject's questions a teacher has approved. */
export interface ReadByTeacher { ok: number; of: number; /** The last one, in ms. */ on: number }

export const PAPER_REF = 'paper:';
export const MAX_NOTE = 2000;
