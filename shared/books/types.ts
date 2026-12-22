/** The official books of the Γενικό Λύκειο, as listed on ebooks.edu.gr. Built by scripts/build-lykeio-books.mjs. */
export type LykeioGrade = 'A' | 'B' | 'C';
export type LykeioTrack = 'general' | 'humanities' | 'science' | 'health' | 'economics';
export type LykeioArea =
  | 'physics' | 'chemistry' | 'biology' | 'maths' | 'informatics' | 'ancient-greek' | 'modern-greek' | 'latin'
  | 'history' | 'philosophy' | 'religion' | 'economics' | 'civics' | 'languages';

/** [title, page of the web book, sections]. */
export type BookChapter = [title: string, page: string, sections?: Array<[title: string, page: string]>];

export interface LykeioBook {
  title: string;
  kind: 'main' | 'workbook' | 'lab' | 'solutions' | 'teacher';
  /** Path of the web edition on ebooks.edu.gr; the chapters' pages are inside it. */
  web?: string;
  pdf?: string;
  chapters?: BookChapter[];
}

export interface LykeioSubject {
  id: string;
  grade: LykeioGrade;
  area: LykeioArea;
  name: string;
  track: LykeioTrack;
  /** Book ids, the student's main book first. */
  books: string[];
}

export interface LykeioCatalog {
  year: string;
  subjects: LykeioSubject[];
  books: Record<string, LykeioBook>;
}

/** The part of a book a lesson is about. Kept with the classroom so Lumina knows where the class is. */
export interface LessonChapter {
  grade: LykeioGrade;
  subjectId: string;
  subject: string;
  bookId: string;
  book: string;
  chapter?: string;
  section?: string;
  /** Address of that page on ebooks.edu.gr. */
  url: string;
}

/** What to call a lesson about this chapter: its name without the number in front ("5 ΚΡΟΥΣΕΙΣ", "2.1. …"). */
export const lessonTitle = (c: LessonChapter): string => {
  const name = c.section ?? c.chapter ?? c.book;
  return name.replace(/^\d+(?:\.\d+)*[.:)]?\s+(?=\p{L}{2})/u, '');
};
