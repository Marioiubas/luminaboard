/** What was practised here, kept in this browser only. */
import type { StudyRow } from '@shared/exam/tutor';

const KEY = 'lumina-study';
export const loadStudy = (): StudyRow[] => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as StudyRow[];
    return Array.isArray(v) ? v.filter((r) => r && typeof r.subjectId === 'string' && typeof r.ref === 'string' && typeof r.at === 'number') : [];
  } catch {
    return [];
  }
};
export const keepStudy = (row: StudyRow): void => { try { localStorage.setItem(KEY, JSON.stringify([row, ...loadStudy()].slice(0, 600))); } catch { /* nothing is kept */ } };
export const clearStudy = (): void => { try { localStorage.removeItem(KEY); } catch { /* nothing was kept */ } };
