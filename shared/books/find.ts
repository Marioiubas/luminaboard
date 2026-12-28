import { SYLLABUS } from '../curriculum';
import { findLab } from '../lab/catalog';
import { LYKEIO, lessonChapter, subjectById, subjectTitle } from './index';
import { bookWords, countWords, stemOf } from './words';
import type { LessonChapter, LykeioArea, LykeioGrade, LykeioSubject } from './types';

export { bookWords, answersChoice } from './words';

/**
 * Which part of the school books somebody means when they say it: «βασικά των συναρτήσεων της Α λυκείου»,
 * «κεφάλαιο 5 στη φυσική», "collisions". Titles come from the official catalogue, and what is inside a
 * chapter from the exam decisions, which name its sections. Nothing here is guessed by the AI.
 */
export interface BookUnit {
  chapter: LessonChapter;
  area: LykeioArea;
  /** The section meant, when the catalogue has only the chapter («2.3 Απόλυτη Τιμή Πραγματικού Αριθμού»). */
  focus?: string;
  score: number;
}

interface Unit {
  subject: LykeioSubject;
  bookId: string;
  ci: number;
  si?: number;
  words: string;
  number: string;
  lines: string[];
  back: boolean;
  /** The titles' own words, without «κεφάλαιο», numbers and the like. */
  stems: string[];
  /** This year's decisions name it: what is taught comes before what is only printed. */
  taught: boolean;
}

const LOOKALIKE: Record<string, string> = { a: 'α', b: 'β', e: 'ε', h: 'η', i: 'ι', k: 'κ', m: 'μ', n: 'ν', o: 'ο', p: 'ρ', t: 'τ', x: 'χ', y: 'υ', z: 'ζ', v: 'ν' };
/** Lower case, no accents, and Latin letters inside Greek words read as the Greek ones they look like (the catalogue has «TOΠΙΚΑ»). */
export const foldTitle = (s: string): string =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/ς/g, 'σ')
    .replace(/[\p{L}]+/gu, (w) => (/[α-ω]/.test(w) && /[a-z]/.test(w) ? w.replace(/[a-z]/g, (c) => LOOKALIKE[c] ?? c) : w))
    .replace(/(\d)-(?=\d)/g, '$1.')
    .replace(/[^\p{L}\p{N}.]+/gu, ' ')
    .replace(/\.(?!\d)/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^.*$/, (w) => countWords(`${w} `))
    .trim();

const NUMBER = /^(?:[αβab]΄? μεροσ \S+ )?(?:κεφ(?:αλαιο)? ?(\d+)|([αβab]?\d+(?:\.\d+)*))/;
const numberOf = (title: string): string => {
  const m = NUMBER.exec(foldTitle(title));
  return (m?.[1] ?? m?.[2] ?? '').replace(/^a/, 'α').replace(/^b/, 'β');
};
const BACK = /^(?:συνοψη|περιληψη|ερωτησεισ|ασκησεισ|προβληματα|επαναληπτικ|γενικεσ ασκ|λυσεισ|υποδειξεισ|λεξιλογιο|γλωσσαρι|παραρτημα|ενθετο|δραστηριοτητ|ελευθερο αναγνωσμα|συμβολα|βιβλιογραφι|εισαγωγη$|εισαγωγικο|\S+ εισαγωγη$|\S+ (?:γενικεσ )?ασκησεισ)/;

const PLAIN = /^(?:κεφαλαιο|μεροσ|αναλυση|αλγεβρα|ενοτητα|και|των|του|τησ|στο|στη|στην|στον|για|απο|με|σε|μια|μιασ|ενοσ|ο|η|το|οι|τα|τουσ|β|α|γ|κεφ|ο θεωρημα)$/;
const stemsOf = (title: string): string[] => foldTitle(title).split(' ').filter((w) => !/^[αβab]?\d/.test(w) && !PLAIN.test(w)).map(stemOf);

let every: Unit[] | null = null;
function units(): Unit[] {
  if (every) return every;
  const out: Unit[] = [];
  const seen = new Set<string>();
  for (const subject of LYKEIO.subjects) {
    const entries = SYLLABUS.entries.filter((e) => e.subjects.includes(subject.id));
    for (const bookId of subject.books) {
      const book = LYKEIO.books[bookId];
      if (book.kind !== 'main') continue;
      const parts = entries.flatMap((e) => e.books.filter((b) => b.id === bookId).flatMap((b) => b.parts));
      book.chapters?.forEach((c, ci) => {
        const mine = parts.filter((p) => p.chapter === c[0]);
        const add = (title: string, page: string, si?: number) => {
          const key = `${subject.grade}${bookId}${page}${title}`;
          if (seen.has(key)) return;
          seen.add(key);
          const number = numberOf(title) || (si === undefined ? numberOf(mine[0]?.heading ?? '') : '');
          const lines = si === undefined
            ? mine.flatMap((p) => p.lines)
            : mine.flatMap((p) => [...(p.sections ?? []).filter((s) => s[0] === title).map((s) => p.lines[s[1]]), ...(number && numberOf(p.heading) === number ? p.lines : [])]);
          out.push({ subject, bookId, ci, si, words: foldTitle(title), number, lines: [...new Set(lines)].filter(Boolean), back: BACK.test(foldTitle(title)), stems: stemsOf(title), taught: !parts.length || lines.length > 0 || mine.some((p) => p.whole) });
        };
        add(c[0], c[1]);
        c[2]?.forEach((s, si) => add(s[0], s[1], si));
      });
    }
  }
  return (every = out);
}

/** How well a word of a title is the word that was said: 1 the same, .7 one of its family («άμυνας» for «αμυντικοί»), 0 another word. */
const sameWord = (title: string, said: string): number =>
  title === said ? 1 : (title.startsWith(said) && /^(?:.{0,2}|(?:ατ|ματ)(?:ικ)?)$/.test(title.slice(said.length))) || (title.length >= 4 && said.startsWith(title) && said.length - title.length <= 4) ? 0.7 : 0;
/** How well some words fit a title, 0 when one of them is not in it. */
const fits = (stems: string[], title: string[]): number => {
  let sum = 0;
  for (const s of stems) {
    const best = Math.max(0, ...title.map((w) => sameWord(w, s)));
    if (!best) return 0;
    sum += best;
  }
  return stems.length ? sum / stems.length : 0;
};
/** In these every topic of the world has a page: they are meant only when they are named. */
const READERS = new Set<LykeioArea>(['modern-greek', 'languages', 'religion']);

const unitOf = (u: Unit, score: number, focus?: string): BookUnit => ({ chapter: lessonChapter(u.subject, u.bookId, u.ci, u.si), area: u.subject.area, score, ...(focus ? { focus } : {}) });
/** «2.3 Απόλυτη Τιμή (εκτός της απόδειξης …)» → «2.3 Απόλυτη Τιμή». */
export const plainLine = (l: string): string => l.replace(/\s*\((?:εκτός|έως|μόνο|χωρίς)[\s\S]*$/i, '').replace(/[.;]+$/, '').trim();

export interface FoundUnits {
  /** The best place, when it is clear which. */
  unit?: BookUnit;
  /** The same topic in several classes or subjects: which one is asked. */
  choices?: BookUnit[];
  /** The class or subject the words named. */
  grade?: LykeioGrade;
  subject?: string;
}

/**
 * The place in the books meant by some words. `at`: where the lesson is now, which settles the class and the
 * subject when they are not said. `room`: the subject of the classroom, in whatever words the teacher gave it.
 */
export function findUnit(said: string, o: { grade?: LykeioGrade; subject?: string; at?: LessonChapter | null; room?: string } = {}): FoundUnits {
  const heard = bookWords([said, o.subject].filter(Boolean).join(' · '));
  const grade = o.grade ?? heard.grade;
  const named = heard.subject;
  const head = { grade, subject: heard.name };
  const stems = heard.topic.map(stemOf), extra = heard.weak.map(stemOf);
  const here = o.at ? subjectById(o.at.subjectId) : undefined;
  const track = heard.track;

  const search = (keep: (u: Unit) => boolean): BookUnit[] => {
    const pool = units().filter((u) => keep(u) && (!track || u.subject.track === track));
    if (heard.number) {
      const n = heard.number;
      const byNumber = pool.filter((u) => (u.number === n || (heard.isSection === true && u.number.replace(/^[αβ]/, '') === n)) && (heard.isSection === undefined || (u.si !== undefined) === heard.isSection || n.includes('.')));
      if (byNumber.length) return byNumber.map((u) => unitOf(u, 2 - (u.back ? 1 : 0) - (u.taught ? 0 : 1) + (stems.length && fits(stems, u.stems) ? 1 : 0)));
      // «παράγραφος 2.3» of a book that is one page per chapter: its chapter, and that section is what the notes are about.
      const byLine = pool.flatMap((u) => { const l = u.si === undefined ? u.lines.find((x) => numberOf(x) === n) : undefined; return l ? [unitOf(u, 1.9, plainLine(l))] : []; });
      if (byLine.length || !stems.length) return byLine;
    }
    if (!stems.length) return [];
    const out: BookUnit[] = [];
    for (const u of pool) {
      const size = u.stems.join('').length || 1;
      const basics = extra.length && /(?:^| )(?:βασικεσ εννοιεσ|εισαγωγη|η εννοια)(?= |$)/.test(u.words) ? 0.5 : 0;
      const bonus = extra.filter((s) => fits([s], u.stems)).length * 0.25 + basics + (u.si === undefined ? 0.35 : 0) - (u.back ? 1.2 : 0) - (u.taught ? 0 : 1) - (READERS.has(u.subject.area) && !named ? 0.8 : 0);
      const fit = fits(stems, u.stems);
      if (fit) {
        out.push(unitOf(u, 1 + fit + Math.min(1, stems.join('').length / size) * 1.2 + bonus));
        continue;
      }
      const inside = u.lines.map(plainLine).filter((l) => fits(stems, stemsOf(l)));
      const line = inside[0];
      // A section of its own is closer than the whole chapter that lists it.
      if (line) out.push(unitOf(u, 1.2 + bonus + (u.si === undefined ? -0.35 : 0.15), inside.length === 1 && (u.si === undefined || u.lines.length > 1) ? line : undefined));
    }
    return out;
  };
  const rank = (hits: BookUnit[]) => hits.map((h, i) => ({ h, i })).sort((a, b) => b.h.score - a.h.score || a.i - b.i).map((x) => x.h);
  /** One answer, or one of each class (and of each subject of a class) when several are as good. */
  const settle = (hits: BookUnit[]): FoundUnits => {
    const best = rank(hits);
    const groups = new Map<string, BookUnit>();
    for (const h of best) {
      const key = `${h.chapter.grade}${h.chapter.subject}${heard.number ? h.chapter.bookId : ''}`;
      if (!groups.has(key)) groups.set(key, h);
    }
    const good = [...groups.values()].filter((h) => h.score > best[0].score - 0.8);
    if (good.length < 2) return { ...head, unit: best[0] };
    return { ...head, choices: good.sort((a, b) => a.chapter.grade.localeCompare(b.chapter.grade)).slice(0, 4) };
  };

  if (!heard.number && !stems.length) return head;
  const inGrade = (u: Unit) => !grade || u.subject.grade === grade;
  const inSubject = (u: Unit) => !named || named.test(foldTitle(subjectTitle(u.subject)));
  // The class's own book first, unless another class or subject was named.
  if (here && (!grade || grade === here.grade) && (!named || named.test(foldTitle(subjectTitle(here))))) {
    // «παράγραφος 2» in chapter 5 is the 5.2 of the book.
    const chapterNo = numberOf(o.at?.section ?? '').split('.')[0] || numberOf(o.at?.chapter ?? '');
    if (heard.number && heard.isSection && /^\d+$/.test(heard.number) && chapterNo) heard.number = `${chapterNo}.${heard.number}`;
    const mine = search((u) => u.subject.id === here.id || (u.subject.grade === here.grade && here.books.includes(u.bookId)));
    if (mine.length) return { ...head, unit: rank(mine)[0] };
    const near = search((u) => u.subject.grade === here.grade && u.subject.area === here.area);
    if (near.length) return { ...head, unit: rank(near)[0] };
    if (heard.number && !grade && !named) return head;
    // Another subject of the same class before another class.
    const wide = grade ? [] : search((u) => u.subject.grade === here.grade && inSubject(u));
    if (wide.length && rank(wide)[0].score > 1.8) return settle(wide);
  }
  const tries: Array<(u: Unit) => boolean> = [(u) => inGrade(u) && inSubject(u)];
  if (!named && o.room) {
    const room = bookWords(o.room).subject;
    if (room) tries.unshift((u) => inGrade(u) && room.test(foldTitle(subjectTitle(u.subject))));
  }
  for (const keep of tries) {
    const hits = search(keep);
    if (hits.length) return settle(hits);
  }
  // Not in any title («κεκλιμένο επίπεδο»): the experiment about it knows its chapter.
  const lab = stems.length ? findLab(heard.topic.join(' ')) : null;
  const byLab = lab
    ? units().filter((u) => u.si !== undefined || !LYKEIO.books[u.bookId].chapters?.[u.ci][2]?.length)
        .filter((u) => inGrade(u) && inSubject(u) && !u.back && lab.fits.some((f) => f.chapter && f.grade === u.subject.grade && (f.area ?? lab.area) === u.subject.area && f.chapter.test(u.words)))
    : [];
  return byLab.length ? settle(byLab.map((u) => unitOf(u, 1))) : head;
}

const order = (c: LessonChapter): { list: Array<[number, number | undefined]>; at: number; subject: LykeioSubject } | null => {
  const subject = subjectById(c.subjectId);
  const chapters = LYKEIO.books[c.bookId]?.chapters;
  if (!subject || !chapters) return null;
  // A lesson on a section goes section by section; one on a chapter goes chapter by chapter.
  const list = chapters.flatMap((x, ci): Array<[number, number | undefined]> => (c.section && x[2]?.length ? x[2].map((_, si): [number, number] => [ci, si]) : [[ci, undefined]]));
  const at = list.findIndex(([ci, si]) => chapters[ci][0] === c.chapter && (si === undefined ? !c.section : chapters[ci][2]?.[si][0] === c.section));
  return { list, at, subject };
};

/** The part of the book after this one (or before it). Null at the ends. */
export function besideUnit(c: LessonChapter, by: 1 | -1): LessonChapter | null {
  const o = order(c);
  if (!o || o.at < 0) return null;
  const next = o.list[o.at + by];
  return next ? lessonChapter(o.subject, c.bookId, next[0], next[1]) : null;
}

/** The book's own page of exercises for a unit, else the unit's page. */
export function exercisesOf(c: LessonChapter): { chapter: LessonChapter; own: boolean } {
  const subject = subjectById(c.subjectId);
  const chapters = LYKEIO.books[c.bookId]?.chapters ?? [];
  const ci = chapters.findIndex((x) => x[0] === c.chapter);
  const from = Math.max(0, (chapters[ci]?.[2] ?? []).findIndex((s) => s[0] === c.section));
  const all = (chapters[ci]?.[2] ?? []).map((s, si) => ({ si, t: foldTitle(s[0]) })).filter((x) => /(?:^| )(?:ασκησεισ|προβληματα)/.test(x.t) && !/^στρατηγικ/.test(x.t));
  const hit = all.find((x) => x.si >= from) ?? all[0];
  return subject && hit ? { chapter: lessonChapter(subject, c.bookId, ci, hit.si), own: true } : { chapter: c, own: false };
}

/** What the exam decision lists inside a unit: the names of its sections, for notes that follow the book. */
export function linesOf(c: LessonChapter): string[] {
  const u = units().find((x) => x.bookId === c.bookId && x.subject.grade === c.grade && LYKEIO.books[c.bookId].chapters?.[x.ci][0] === c.chapter && (c.section ? x.si !== undefined && LYKEIO.books[c.bookId].chapters?.[x.ci][2]?.[x.si][0] === c.section : x.si === undefined));
  const own = c.section ? [] : LYKEIO.books[c.bookId]?.chapters?.find((x) => x[0] === c.chapter)?.[2]?.map((s) => s[0]).filter((s) => !BACK.test(foldTitle(s))) ?? [];
  return (own.length ? own : (u?.lines ?? []).map(plainLine)).slice(0, 14);
}

/** A page of a book as a short key, for a card on the board; and back. Only what the catalogue has can come out. */
export function bookKey(c: LessonChapter): string {
  const chapters = LYKEIO.books[c.bookId]?.chapters ?? [];
  const ci = chapters.findIndex((x) => x[0] === c.chapter);
  const si = (chapters[ci]?.[2] ?? []).findIndex((s) => s[0] === c.section);
  return `${c.subjectId}.${c.bookId}.${ci}.${si}`;
}
export function chapterOfKey(key: string): LessonChapter | null {
  const m = /^([ABC]-\d+)\.(\d+)\.(-?\d+)\.(-?\d+)$/.exec(key);
  const subject = m && subjectById(m[1]);
  if (!m || !subject || !subject.books.includes(m[2])) return null;
  const chapters = LYKEIO.books[m[2]].chapters ?? [];
  const ci = Number(m[3]), si = Number(m[4]);
  if (ci >= chapters.length || (ci >= 0 && si >= (chapters[ci][2]?.length ?? 0) && si >= 0)) return null;
  return lessonChapter(subject, m[2], ci < 0 ? undefined : ci, ci < 0 || si < 0 ? undefined : si);
}
