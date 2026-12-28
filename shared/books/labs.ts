import { labsForChapter, type LabInfo } from '../lab/catalog';
import type { LessonChapter, LykeioArea } from './types';

const AREA: Record<string, LykeioArea> = {
  Φυσική: 'physics', Χημεία: 'chemistry', Βιολογία: 'biology', Άλγεβρα: 'maths', Γεωμετρία: 'maths', Μαθηματικά: 'maths',
  Πληροφορική: 'informatics', 'Εφαρμογές Πληροφορικής': 'informatics', 'Αρχές της Επιστήμης των Η/Υ': 'informatics', Οικονομία: 'economics', Λατινικά: 'latin',
  'Αρχαία Ελληνικά': 'ancient-greek', 'Αρχαία Ελληνική Γλώσσα και Γραμματεία': 'ancient-greek',
};

/** The experiments that go with a lesson's part of the book. */
export function labsForLesson(l: LessonChapter | null | undefined): LabInfo[] {
  const area = l && AREA[l.subject];
  return l && area ? labsForChapter(l.grade, area, [l.chapter, l.section]) : [];
}
