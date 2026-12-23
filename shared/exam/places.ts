/** Finds a place such as `2433/2.6` in the decision that sets what is examined this year. */
import { SYLLABUS } from '../curriculum/index';

export interface ExamPlace { ref: string; bookId: string; section: string; title: string; chapter: string | null; chapterTitle: string }

const EXAM_DECISION = SYLLABUS.decisions.filter((d) => d.exam === 'national').sort((a, b) => b.examYear - a.examYear)[0];
const clean = (s: string) => s.replace(/^(?:Παρ\.|Κεφάλαιο)\s*/i, '').replace(/^[\d.]+[.:]?\s*/, '').replace(/\s*\((?:χωρίς|εκτός|έως|μόνο|θα |Από )[\s\S]*$/i, '').replace(/[.\s]+$/, '');

/** Null when the decision does not name the place: it is then not examined, and nothing is asked about it. */
export function examPlace(subjectId: string, ref: string): ExamPlace | null {
  const [bookId, section] = ref.split('/');
  if (!section || !/^[\p{L}\d.]+$/u.test(section)) return null;
  const starts = new RegExp(`^(?:(?:Παρ\\.|Κεφάλαιο)\\s*)?${section.replace(/\./g, '\\.')}(?:[.:]\\s|\\s)`);
  for (const e of SYLLABUS.entries) {
    if (e.decision !== EXAM_DECISION?.id || !e.subjects.includes(subjectId)) continue;
    for (const p of e.books.find((b) => b.id === bookId)?.parts ?? []) {
      const line = section.includes('.') ? p.lines.find((l) => starts.test(l)) : starts.test(p.heading) ? p.heading : undefined;
      if (line) return { ref, bookId, section, title: clean(line), chapter: p.chapter ?? null, chapterTitle: p.heading };
    }
  }
  return null;
}
