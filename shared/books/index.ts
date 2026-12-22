import catalogJson from './lykeio.json';
import type { LessonChapter, LykeioArea, LykeioBook, LykeioCatalog, LykeioGrade, LykeioSubject, LykeioTrack } from './types';

export * from './types';

export const LYKEIO = catalogJson as unknown as LykeioCatalog;
export const BOOKS_SITE = 'https://ebooks.edu.gr';

export const GRADE_NAMES: Record<LykeioGrade, { el: string; en: string }> = {
  A: { el: 'Α΄ Λυκείου', en: 'Year 1 (Α΄)' },
  B: { el: 'Β΄ Λυκείου', en: 'Year 2 (Β΄)' },
  C: { el: 'Γ΄ Λυκείου', en: 'Year 3 (Γ΄)' },
};

/** The book's own page: a chapter's when `page` is given, else its web edition, else its PDF. */
export function bookUrl(book: LykeioBook, page?: string): string {
  const path = book.web ? book.web + (page ?? '') : book.pdf;
  return path ? `${BOOKS_SITE}/ebooks${encodeURI(path)}` : `${BOOKS_SITE}/`;
}

export const pdfUrl = (book: LykeioBook): string | null => (book.pdf ? `${BOOKS_SITE}/ebooks${encodeURI(book.pdf)}` : null);

/** The catalogue writes subjects in capitals; this is how they are written in a sentence. */
const SUBJECT_TITLES: Record<string, string> = {
  ΦΥΣΙΚΗ: 'Φυσική', ΧΗΜΕΙΑ: 'Χημεία', ΒΙΟΛΟΓΙΑ: 'Βιολογία', ΑΛΓΕΒΡΑ: 'Άλγεβρα', ΓΕΩΜΕΤΡΙΑ: 'Γεωμετρία', ΜΑΘΗΜΑΤΙΚΑ: 'Μαθηματικά',
  'ΕΦΑΡΜΟΓΕΣ ΠΛΗΡΟΦΟΡΙΚΗΣ': 'Εφαρμογές Πληροφορικής', 'ΕΙΣΑΓΩΓΗ ΣΤΙΣ ΑΡΧΕΣ ΤΗΣ ΕΠΙΣΤΗΜΗΣ ΤΩΝ Η/Υ': 'Αρχές της Επιστήμης των Η/Υ', ΠΛΗΡΟΦΟΡΙΚΗ: 'Πληροφορική',
  'ΑΡΧΑΙΑ ΕΛΛΗΝΙΚΗ ΓΛΩΣΣΑ ΚΑΙ ΓΡΑΜΜΑΤΕΙΑ': 'Αρχαία Ελληνική Γλώσσα και Γραμματεία', 'ΑΡΧΑΙΑ ΕΛΛΗΝΙΚΑ': 'Αρχαία Ελληνικά',
  'ΝΕΑ ΕΛΛΗΝΙΚΗ ΓΛΩΣΣΑ': 'Νέα Ελληνική Γλώσσα', 'ΝΕΑ ΕΛΛΗΝΙΚΗ ΛΟΓΟΤΕΧΝΙΑ': 'Νέα Ελληνική Λογοτεχνία', 'ΝΕΟΕΛΛΗΝΙΚΗ ΓΛΩΣΣΑ ΚΑΙ ΛΟΓΟΤΕΧΝΙΑ': 'Νεοελληνική Γλώσσα και Λογοτεχνία',
  ΛΑΤΙΝΙΚΑ: 'Λατινικά', ΙΣΤΟΡΙΑ: 'Ιστορία', ΘΡΗΣΚΕΥΤΙΚΑ: 'Θρησκευτικά', ΦΙΛΟΣΟΦΙΑ: 'Φιλοσοφία', 'ΠΟΛΙΤΙΚΗ ΠΑΙΔΕΙΑ': 'Πολιτική Παιδεία', ΟΙΚΟΝΟΜΙΑ: 'Οικονομία',
  ΑΓΓΛΙΚΑ: 'Αγγλικά', ΓΑΛΛΙΚΑ: 'Γαλλικά', ΓΕΡΜΑΝΙΚΑ: 'Γερμανικά',
};
export const subjectTitle = (s: LykeioSubject): string => SUBJECT_TITLES[s.name] ?? s.name;

export const TRACK_NAMES: Record<LykeioTrack, { el: string; en: string }> = {
  general: { el: 'Γενικής παιδείας', en: 'Common core' },
  humanities: { el: 'Ανθρωπιστικών σπουδών', en: 'Humanities' },
  science: { el: 'Θετικών σπουδών', en: 'Sciences' },
  health: { el: 'Σπουδών υγείας', en: 'Health sciences' },
  economics: { el: 'Οικονομίας και πληροφορικής', en: 'Economics and computing' },
};

const fold = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ς/g, 'σ').replace(/[^\p{L}\p{N}.]+/gu, ' ').trim();

export const subjectById = (id: string): LykeioSubject | undefined => LYKEIO.subjects.find((s) => s.id === id);

export function lessonChapter(subject: LykeioSubject, bookId: string, chapterIndex?: number, sectionIndex?: number): LessonChapter {
  const book = LYKEIO.books[bookId];
  const chapter = chapterIndex === undefined ? undefined : book.chapters?.[chapterIndex];
  const section = sectionIndex === undefined ? undefined : chapter?.[2]?.[sectionIndex];
  return {
    grade: subject.grade,
    subjectId: subject.id,
    subject: subjectTitle(subject),
    bookId,
    book: book.title,
    chapter: chapter?.[0],
    section: section?.[0],
    url: bookUrl(book, section?.[1] ?? chapter?.[1]),
  };
}

/** A lesson's chapter as sent by a browser: only what the catalogue really contains is accepted. */
export function sanitizeLessonChapter(raw: unknown): LessonChapter | null {
  const r = raw as Partial<LessonChapter> | null;
  const subject = r && typeof r.subjectId === 'string' ? subjectById(r.subjectId) : undefined;
  if (!r || !subject || typeof r.bookId !== 'string' || !subject.books.includes(r.bookId)) return null;
  const chapters = LYKEIO.books[r.bookId].chapters ?? [];
  const c = r.chapter ? chapters.findIndex((x) => x[0] === r.chapter) : -1;
  const s = c >= 0 && r.section ? (chapters[c][2] ?? []).findIndex((x) => x[0] === r.section) : -1;
  return lessonChapter(subject, r.bookId, c >= 0 ? c : undefined, s >= 0 ? s : undefined);
}

export interface BookHit {
  chapter: LessonChapter;
  area: LykeioArea;
  score: number;
}

/** Chapters and sections whose title contains every word searched for, best first. */
export function searchBooks(query: string, filter: { grade?: LykeioGrade; area?: LykeioArea } = {}, limit = 30): BookHit[] {
  const words = fold(query).split(' ').filter((w) => w.length > 1 || /\d/.test(w));
  if (!words.length) return [];
  // Greek endings change (κίνηση, κινήσεις): long words match on their stem.
  const stems = words.map((w) => (w.length > 5 ? w.slice(0, -2) : w));
  const hits: BookHit[] = [];
  const seen = new Set<string>();
  for (const subject of LYKEIO.subjects) {
    if ((filter.grade && subject.grade !== filter.grade) || (filter.area && subject.area !== filter.area)) continue;
    for (const bookId of subject.books) {
      LYKEIO.books[bookId].chapters?.forEach((c, ci) => {
        const consider = (title: string, page: string, si?: number) => {
          const text = ` ${fold(title)}`;
          if (!stems.every((s) => text.includes(` ${s}`)) || seen.has(`${subject.grade}${bookId}${page}`)) return;
          seen.add(`${subject.grade}${bookId}${page}`);
          hits.push({ chapter: lessonChapter(subject, bookId, ci, si), area: subject.area, score: words.join('').length / text.length + (si === undefined ? 0.1 : 0) });
        };
        consider(c[0], c[1]);
        c[2]?.forEach((s, si) => consider(s[0], s[1], si));
      });
    }
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, limit);
}
