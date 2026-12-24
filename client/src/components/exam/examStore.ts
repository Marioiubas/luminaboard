/** The paper being written and past results, kept in this browser only. */
import type { PastPaper } from '@shared/exam/advice';
import type { Remark } from '@shared/exam/essay';
import type { ExamAnswers, ExamPaperView, ExamResult, SectionScore } from '@shared/exam/types';

export interface Sitting {
  paper: ExamPaperView;
  startedAt: number;
  /** When time is up; null without a clock. */
  endsAt: number | null;
  answers: ExamAnswers;
  result?: ExamResult;
  /** Marks a person gave to written answers. */
  hand?: Record<string, number>;
  /** What Lumina said about typed answers. */
  remarks?: Record<string, Remark[]>;
  handedAt?: number;
}
export interface LogRow { subjectId: string; seed: number; scope: string; at: number; got: number; max: number; sections: SectionScore[] }

const SITTING = 'lumina-exam';
const LOG = 'lumina-exam-log';
const read = <T,>(key: string): T | null => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null;
  } catch {
    return null;
  }
};
/** False when the browser keeps nothing (private window, no room left). */
const write = (key: string, v: unknown): boolean => {
  try {
    localStorage.setItem(key, JSON.stringify(v));
    return true;
  } catch {
    return false;
  }
};

export const loadSitting = (): Sitting | null => {
  const s = read<Sitting>(SITTING);
  return s && Array.isArray(s.paper?.questions) && s.answers && typeof s.answers === 'object' ? s : null;
};
export const saveSitting = (s: Sitting): boolean => write(SITTING, s);
export const dropSitting = (): void => {
  try {
    localStorage.removeItem(SITTING);
  } catch { /* nothing was kept */ }
};
export const loadLog = (): LogRow[] => {
  const rows = read<LogRow[]>(LOG);
  return Array.isArray(rows) ? rows.filter((r) => r && typeof r.subjectId === 'string' && Array.isArray(r.sections)) : [];
};
/** One row for each sitting: marking the written answers later changes the row, it does not add another. */
export const saveLog = (row: LogRow): void => {
  write(LOG, [row, ...loadLog().filter((r) => !(r.at === row.at && r.subjectId === row.subjectId))].slice(0, 60));
};
/** Marks of class papers, once the teacher has given them: they are not practice, but they say where to go back to. */
const CLASS = 'lumina-class-marks';
export const loadPast = (): PastPaper[] => {
  const rows = read<PastPaper[]>(CLASS);
  return [...loadLog(), ...(Array.isArray(rows) ? rows.filter((r) => r && typeof r.subjectId === 'string' && Array.isArray(r.sections)) : [])];
};
export const saveClassMarks = (row: PastPaper & { id: string }): void => {
  const rows = read<Array<PastPaper & { id: string }>>(CLASS);
  write(CLASS, [row, ...(Array.isArray(rows) ? rows.filter((r) => r?.id !== row.id) : [])].slice(0, 40));
};
export const clearLog = (): void => {
  try {
    localStorage.removeItem(LOG);
    localStorage.removeItem(CLASS);
  } catch { /* nothing was kept */ }
};
