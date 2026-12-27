import { LYKEIO, bookUrl, pdfUrl, subjectTitle, type LykeioGrade } from '../books';
import { labsForChapter } from './catalog';

/** Where an experiment stands in the school books: the chapter, its own pages of exercises, and the official book of solutions. */
export interface BookPlace {
  grade: LykeioGrade;
  subject: string;
  title: string;
  url: string;
  exercises: Array<{ title: string; url: string }>;
  solutions?: { title: string; url: string };
}
const EXERCISES = /ασκησ|ερωτησ|προβλημ/;
const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ς/g, 'σ');
/** ΑΣΚΗΣΕΙΣ → Ασκήσεις: titles in capitals read as shouting among the others. */
const CALM: Record<string, string> = { ασκησεισ: 'Ασκήσεις', ερωτησεισ: 'Ερωτήσεις', προβληματα: 'Προβλήματα', 'γενικεσ ασκησεισ': 'Γενικές ασκήσεις', 'ερωτησεισ κατανοησησ': 'Ερωτήσεις κατανόησης', 'υποδειξεισ - απαντησεισ ασκησεων': 'Υποδείξεις και απαντήσεις' };
const calm = (title: string) => {
  const t = title.replace(/^[AΑBΒ]\d: /u, '');
  return CALM[fold(t)] ?? t;
};

export function bookPlaces(lab: string, most = 8): BookPlace[] {
  const out: BookPlace[] = [];
  const seen = new Set<string>();
  for (const s of LYKEIO.subjects) {
    const mains = s.books.filter((id) => LYKEIO.books[id].kind === 'main'), solved = s.books.filter((id) => LYKEIO.books[id].kind === 'solutions');
    for (const id of mains) {
      const book = LYKEIO.books[id];
      // A book of solutions goes with the book in the same place of the subject's list; with one of each, there is no doubt.
      const answers = solved.length === mains.length ? LYKEIO.books[solved[mains.indexOf(id)]] : undefined;
      const pdf = answers && pdfUrl(answers);
      for (const c of book.chapters ?? []) {
        if (!labsForChapter(s.grade, s.area, [c[0], ...(c[2] ?? []).map((x) => x[0])]).some((l) => l.id === lab)) continue;
        const url = bookUrl(book, c[1]);
        if (seen.has(url)) continue;
        seen.add(url);
        out.push({
          grade: s.grade, subject: subjectTitle(s), title: c[0], url,
          exercises: (c[2] ?? []).filter((x) => EXERCISES.test(fold(x[0])) && !fold(x[0]).startsWith('στρατηγικ')).map((x) => ({ title: calm(x[0]), url: bookUrl(book, x[1]) })),
          ...(pdf ? { solutions: { title: answers.title, url: pdf } } : {}),
        });
      }
    }
  }
  return out.slice(0, most);
}
