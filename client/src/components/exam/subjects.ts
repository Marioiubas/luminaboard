import { GRADE_NAMES, subjectById, subjectTitle } from '@shared/books';
import { NATIONAL_EXAMS, examFormOf, syllabusOf } from '@shared/curriculum';
import { getLang, t as tr } from '../../i18n';

export const isNational = (id: string): boolean => examFormOf(id)?.exam === 'national';
/** A subject's name. Two classes have an «Άλγεβρα» and three subjects are «Μαθηματικά», so the exams inside the school have the name of the decision and the class. */
export const examSubjectName = (id: string): string => {
  const s = subjectById(id);
  if (!s) return id;
  return isNational(id) ? subjectTitle(s) : `${syllabusOf(id)[0]?.name ?? subjectTitle(s)}, ${GRADE_NAMES[s.grade][getLang() === 'el' ? 'el' : 'en']}`;
};
/** Two books, one national exam: it has one name for both. */
export const examOf = (id: string): string => NATIONAL_EXAMS.subjects.find((x) => x.subjects.includes(id))?.name ?? id;
export const onceEach = <T extends { id: string }>(rows: T[]): T[] => rows.filter((s, i, all) => all.findIndex((x) => examOf(x.id) === examOf(s.id)) === i);
/** The national exams first, then those inside the school. */
export const examGroups = <T extends { id: string }>(rows: T[]): Array<{ title: string; rows: T[] }> => [
  { title: tr('National exams'), rows: rows.filter((r) => isNational(r.id)) },
  { title: tr('Exams inside the school'), rows: rows.filter((r) => !isNational(r.id)) },
].filter((g) => g.rows.length);
/** The exams inside the school, class by class; there the button need not repeat the class. */
export const examRowsByClass = <T extends { id: string }>(rows: T[]): Array<{ title: string; rows: Array<T & { name: string }> }> => [
  { title: tr('National exams'), rows: rows.filter((r) => isNational(r.id)).map((r) => ({ ...r, name: examSubjectName(r.id) })) },
  ...(['A', 'B', 'C'] as const).map((grade) => {
    const name = GRADE_NAMES[grade][getLang() === 'el' ? 'el' : 'en'];
    const here = rows.filter((r) => !isNational(r.id) && subjectById(r.id)?.grade === grade);
    return { title: tr('Exams inside the school, {name}', { name }), rows: here.map((r) => ({ ...r, name: examSubjectName(r.id).replace(`, ${name}`, '') })) };
  }),
].filter((g) => g.rows.length);
/** One Θέμα of the paper, or all of it; anything else is practice on a section. */
export const isPart = (scope: string): boolean => /^[Α-Δ1-4]$/.test(scope);
export const isPaper = (scope: string): boolean => scope === 'full' || isPart(scope);
