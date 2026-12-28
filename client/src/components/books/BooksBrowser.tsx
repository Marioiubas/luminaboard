import React, { useEffect, useMemo, useState } from 'react';
import { ChevronRight, ExternalLink, FileText, FlaskConical, Search, X } from 'lucide-react';
import {
  GRADE_NAMES, LYKEIO, TRACK_NAMES, bookUrl, lessonChapter, pdfUrl, searchBooks, subjectById, subjectTitle,
  type LessonChapter, type LykeioGrade, type LykeioSubject, type LykeioTrack,
} from '@shared/books';
import { EXAM_SUBJECTS } from '@shared/exam/types';
import { labsForChapter } from '@shared/lab/catalog';
import { NATIONAL_EXAMS, SCHOOL_EXAMS, decisionOf, schoolPaperOf, syllabusAt, syllabusOf, type SyllabusAnswer } from '@shared/curriculum';
import { getLang, t as tr } from '../../i18n';
import { labTitle } from '../lab';
import { DecisionLine, examName, useSyllabusMark } from './SyllabusMark';

const lang = getLang() === 'el' ? 'el' : 'en';
const KEY = 'luminaboard:book-subject';
const KIND: Record<string, string> = {
  main: tr('Student’s book'), workbook: tr('Workbook'), lab: tr('Lab guide'), solutions: tr('Solutions'), teacher: tr('Teacher’s book'),
};
const TRACKS: LykeioTrack[] = ['general', 'humanities', 'science', 'health', 'economics'];

function remembered(): string {
  try {
    const id = localStorage.getItem(KEY);
    if (id && subjectById(id)) return id;
  } catch {
    // Private window: start from the first subject.
  }
  return LYKEIO.subjects[0].id;
}

/** Kept in the "examined only" view: what is examined, and what we cannot tell (never hidden as if it were out). */
const examinedIn = (answers: SyllabusAnswer[]) => answers.some((a) => a.standing !== 'out');

const HitMark: React.FC<{ chapter: LessonChapter }> = ({ chapter }) => {
  const { mark, words } = useSyllabusMark(useMemo(() => syllabusAt(chapter), [chapter]));
  return <>{mark}{words && <div className="order-last basis-full">{words}</div>}</>;
};

/** The day of the national exam and how the paper is made up. */
const ExamPaperLine: React.FC<{ subjectId: string }> = ({ subjectId }) => {
  const paper = NATIONAL_EXAMS.subjects.find((s) => s.subjects.includes(subjectId));
  if (!paper) return null;
  const day = new Date(`${paper.date}T12:00:00`).toLocaleDateString(getLang() === 'el' ? 'el-GR' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return (
    <details className="text-sm text-slate-700" data-exam-paper>
      <summary className="cursor-pointer">
        {tr('{day}, {time}, {n} minutes', { day, time: NATIONAL_EXAMS.start, n: NATIONAL_EXAMS.minutes })} · {paper.parts.map((p) => `${p.id} ${p.marks}`).join(' · ')}
      </summary>
      <ul className="mt-1.5 space-y-1 text-xs">
        {paper.parts.map((p) => <li key={p.id}><b>{tr('Part {id}', { id: p.id })}</b> ({tr('{n} marks', { n: p.marks })}): {p.kind}. {tr('In recent papers: {text}', { text: p.items })}</li>)}
        {paper.notes && <li>{paper.notes}</li>}
        <li className="flex flex-wrap gap-x-3">
          {EXAM_SUBJECTS.includes(subjectId) && <a href={`/?view=exam&id=${subjectId}`} className="font-semibold text-indigo-700 hover:underline">{tr('Write a practice paper')}</a>}
          {[paper.amended, NATIONAL_EXAMS.form, NATIONAL_EXAMS.timetable].map((x) => x && <a key={x.ref} href={x.url} target="_blank" rel="noopener noreferrer" className="font-medium text-indigo-700 hover:underline">{x.ref}</a>)}
        </li>
      </ul>
    </details>
  );
};

/** How the paper of an exam inside the school is made up. The teachers of the class set the day. */
const SchoolPaperLine: React.FC<{ subjectId: string }> = ({ subjectId }) => {
  const paper = schoolPaperOf(subjectId);
  if (!paper) return null;
  return (
    <details className="text-sm text-slate-700" data-school-paper>
      <summary className="cursor-pointer">{tr('{n} minutes', { n: paper.minutes })} · {paper.parts.map((p) => `${p.id}ο: ${p.marks}`).join(' · ')}</summary>
      <ul className="mt-1.5 space-y-1 text-xs">
        {paper.parts.map((p) => <li key={p.id}><b>{tr('Part {id}', { id: p.id })}</b> ({tr('{n} marks', { n: p.marks })}): {p.kind}. {p.items}. {paper.bank.includes(p.id) ? tr('From the ministry’s question bank.') : paper.bank.some((b) => b.startsWith(p.id)) ? tr('Partly from the ministry’s question bank: {items}.', { items: paper.bank.filter((b) => b.startsWith(p.id)).join(', ') }) : tr('Set by the teachers of the class.')}</li>)}
        {paper.notes && <li>{paper.notes}</li>}
        <li className="flex flex-wrap gap-x-3">
          {EXAM_SUBJECTS.includes(subjectId) && <a href={`/?view=exam&id=${subjectId}`} className="font-semibold text-indigo-700 hover:underline">{tr('Write a practice paper')}</a>}
          {[SCHOOL_EXAMS.form, SCHOOL_EXAMS.amended, SCHOOL_EXAMS.duration, SCHOOL_EXAMS.guidance].map((x) => <a key={x.ref} href={x.url} target="_blank" rel="noopener noreferrer" className="font-medium text-indigo-700 hover:underline">{x.ref}</a>)}
        </li>
      </ul>
    </details>
  );
};

/** Which decisions a subject's marks come from, the remarks that hold for all of it, and the switch to see only what is examined. */
const ExamSummary: React.FC<{ subjectId: string; only: boolean; onOnly?: (on: boolean) => void }> = ({ subjectId, only, onOnly }) => {
  const entries = syllabusOf(subjectId);
  if (!entries.length) return null;
  return (
    <div className="space-y-2 rounded-xl border border-slate-200 px-3 py-2.5" data-exam-summary>
      {entries.map((e) => (
        <div key={e.decision}>
          <p className="text-sm font-semibold text-slate-900">{examName(decisionOf(e))}</p>
          {decisionOf(e).exam === 'national' && <ExamPaperLine subjectId={subjectId} />}
          {decisionOf(e).exam === 'school' && decisionOf(e).examYear === SCHOOL_EXAMS.examYear && <SchoolPaperLine subjectId={subjectId} />}
          <DecisionLine d={decisionOf(e)} />
          {(e.notes?.length ?? 0) > 0 && (
            <details className="mt-1 text-xs text-slate-700">
              <summary className="cursor-pointer font-medium">{tr('Remarks of the decision')}</summary>
              {e.notes!.map((n, i) => <p key={i} className="mt-1 whitespace-pre-line">{n}</p>)}
            </details>
          )}
        </div>
      ))}
      {onOnly && (
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={only} onChange={(e) => onOnly(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-indigo-600" />
          {tr('Show only what is examined')}
        </label>
      )}
    </div>
  );
};

const SectionRow: React.FC<{ title: string; url: string; answers: SyllabusAnswer[]; actions: React.ReactNode }> = ({ title, url, answers, actions }) => {
  const { mark, words } = useSyllabusMark(answers);
  return (
    <li className="flex flex-wrap items-center gap-2 py-1">
      <a href={url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 basis-56 text-sm text-slate-700 hover:text-indigo-700 hover:underline">{title}</a>
      {mark}
      {actions}
      {words}
    </li>
  );
};

const ChapterRow: React.FC<{
  title: string;
  sections: Array<[string, string]>;
  url: string;
  answers: SyllabusAnswer[];
  open: boolean;
  onToggle: () => void;
  labs: React.ReactNode;
  actions: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, sections, url, answers, open, onToggle, labs, actions, children }) => {
  const { mark, words } = useSyllabusMark(answers);
  // Some books only number their chapters: say what is inside.
  const inside = /^κεφάλαιο\s*\d+\.?$/i.test(title.trim()) ? sections.slice(0, 3).map((s) => s[0]).join(' · ') : '';
  return (
    <li>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 px-2 py-2">
        <div className="min-w-0 flex-1 basis-64">
          <button type="button" disabled={!sections.length} aria-expanded={open} onClick={onToggle} className="flex w-full items-start gap-1.5 rounded-lg px-1 py-1 text-left disabled:cursor-default">
          <ChevronRight className={`mt-0.5 h-4 w-4 flex-shrink-0 text-slate-400 transition-transform ${open ? 'rotate-90' : ''} ${sections.length ? '' : 'invisible'}`} />
          <span>
            <span className="text-sm font-medium text-slate-900">{title}</span>
            {inside && <span className="block text-xs text-slate-500">{inside}…</span>}
          </span>
        </button>
          <span className="flex flex-wrap items-center gap-1.5 pl-7 empty:hidden">{mark}{labs}</span>
        </div>
        <span className="ml-auto flex flex-shrink-0 items-center gap-1.5">
          <a href={url} target="_blank" rel="noopener noreferrer" aria-label={tr('Read “{title}” online', { title })} title={tr('Read online')} className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-indigo-700"><ExternalLink className="h-4 w-4" /></a>
          {actions}
        </span>
        {words}
      </div>
      {open && <ul className="border-t border-slate-100 bg-slate-50/60 py-1 pl-8 pr-2">{children}</ul>}
    </li>
  );
};

/**
 * The official school books: class, subject, book, chapter. The books stay on the Ministry's site;
 * here are their contents, with what can be done for each chapter.
 */
export const BooksBrowser: React.FC<{
  /** The buttons beside a chapter. */
  actions: (chapter: LessonChapter) => React.ReactNode;
  onOpenLab?: (id: string) => void;
  /** Start where the lesson is. */
  at?: LessonChapter | null;
}> = ({ actions, onOpenLab, at }) => {
  const [subjectId, setSubjectId] = useState(() => at?.subjectId ?? remembered());
  const subject = subjectById(subjectId) ?? LYKEIO.subjects[0];
  const [bookId, setBookId] = useState(() => (at && subject.books.includes(at.bookId) ? at.bookId : subject.books[0]));
  const [open, setOpen] = useState<number | null>(() => {
    const i = at?.chapter ? (LYKEIO.books[at.bookId]?.chapters ?? []).findIndex((c) => c[0] === at.chapter) : -1;
    return i >= 0 ? i : null;
  });
  const [query, setQuery] = useState('');
  const grade = subject.grade;
  const book = LYKEIO.books[bookId] ?? LYKEIO.books[subject.books[0]];
  const [onlyExam, setOnlyExam] = useState(false);
  const examined = useMemo(() => syllabusOf(subject.id).some((e) => e.books.some((b) => b.id === bookId && b.parts.some((p) => p.chapter))), [subject.id, bookId]);
  const hits = useMemo(() => (query.trim().length > 1 ? searchBooks(query) : null), [query]);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, subjectId);
    } catch {
      // Not kept in a private window.
    }
  }, [subjectId]);
  const choose = (s: LykeioSubject) => {
    setSubjectId(s.id);
    setBookId(s.books[0]);
    setOpen(null);
    setQuery('');
  };
  const chooseGrade = (g: LykeioGrade) => {
    // The same subject in the other class when it exists there.
    const same = LYKEIO.subjects.filter((s) => s.grade === g);
    choose(same.find((s) => s.area === subject.area && s.track === subject.track) ?? same.find((s) => s.area === subject.area) ?? same[0]);
  };
  const outside = 'inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-700';
  const labs = (titles: string[]) =>
    onOpenLab && labsForChapter(subject.grade, subject.area, titles).map((l) => (
      <button key={l.id} type="button" onClick={() => onOpenLab(l.id)} className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100">
        <FlaskConical className="h-3 w-3" />
        {labTitle(l)}
      </button>
    ));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-xl bg-slate-100 p-1" role="group" aria-label={tr('Class')}>
          {(['A', 'B', 'C'] as const).map((g) => (
            <button key={g} type="button" aria-pressed={grade === g} onClick={() => chooseGrade(g)} className={`h-9 rounded-lg px-3 text-xs font-semibold sm:px-4 sm:text-sm ${grade === g ? 'bg-white text-slate-900 shadow-surface' : 'text-slate-600 hover:text-slate-900'}`}>
              {GRADE_NAMES[g][lang]}
            </button>
          ))}
        </div>
        <label className="relative min-w-[200px] flex-1 sm:max-w-sm">
          <span className="sr-only">{tr('Search in all the books')}</span>
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tr('Search in all the books')} className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-9 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
          {query && <button type="button" onClick={() => setQuery('')} aria-label={tr('Clear search')} className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100"><X className="h-4 w-4" /></button>}
        </label>
      </div>

      {hits ? (
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200" data-book-hits>
          {hits.map(({ chapter: c }) => (
            <li key={`${c.subjectId}${c.url}`} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2.5">
              <div className="min-w-0 flex-1 basis-60">
                <a href={c.url} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-slate-900 hover:text-indigo-700 hover:underline">{c.section ?? c.chapter}</a>
                <div className="text-xs text-slate-500">{GRADE_NAMES[c.grade][lang]} · {c.subject}{c.section && c.chapter ? ` · ${c.chapter}` : ''}</div>
              </div>
              <HitMark chapter={c} />
              {actions(c)}
            </li>
          ))}
          {!hits.length && <li className="px-4 py-8 text-center text-sm text-slate-600">{tr('Nothing in the contents of the books. Try fewer words.')}</li>}
        </ul>
      ) : (
        <div className="grid gap-4 md:grid-cols-[230px_minmax(0,1fr)]">
          <label className="block md:hidden">
            <span className="mb-1 block text-xs font-medium text-slate-700">{tr('Subject')}</span>
            <select value={subject.id} onChange={(e) => choose(subjectById(e.target.value)!)} className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm">
              {TRACKS.map((tk) => {
                const list = LYKEIO.subjects.filter((s) => s.grade === grade && s.track === tk);
                return list.length ? <optgroup key={tk} label={TRACK_NAMES[tk][lang]}>{list.map((s) => <option key={s.id} value={s.id}>{subjectTitle(s)}</option>)}</optgroup> : null;
              })}
            </select>
          </label>
          <nav aria-label={tr('Subject')} className="hidden space-y-3 md:block">
            {TRACKS.map((tk) => {
              const list = LYKEIO.subjects.filter((s) => s.grade === grade && s.track === tk);
              return (
                list.length > 0 && (
                  <div key={tk}>
                    <h3 className="px-2.5 pb-1 text-xs font-semibold text-slate-500">{TRACK_NAMES[tk][lang]}</h3>
                    {list.map((s) => (
                      <button key={s.id} type="button" aria-current={s.id === subject.id} onClick={() => choose(s)} className={`block w-full rounded-lg px-2.5 py-1.5 text-left text-sm leading-snug ${s.id === subject.id ? 'bg-indigo-50 font-semibold text-indigo-800' : 'text-slate-700 hover:bg-slate-50'}`}>
                        {subjectTitle(s)}
                      </button>
                    ))}
                  </div>
                )
              );
            })}
          </nav>

          <div className="min-w-0 space-y-3">
            {subject.books.length > 1 && (
              <div className="flex flex-wrap gap-1.5" role="group" aria-label={tr('Book')}>
                {subject.books.map((id) => (
                  <button key={id} type="button" aria-pressed={id === bookId} onClick={() => { setBookId(id); setOpen(null); }} className={`max-w-full rounded-lg border px-2.5 py-1.5 text-left text-xs font-medium leading-snug ${id === bookId ? 'border-indigo-600 bg-indigo-50 text-indigo-800' : 'border-slate-200 text-slate-700 hover:border-indigo-300'}`}>
                    {LYKEIO.books[id].title}
                  </button>
                ))}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 px-3 py-2.5">
              <div className="min-w-0 flex-1 basis-52">
                <div className="text-sm font-semibold text-slate-900">{book.title}</div>
                <div className="text-xs text-slate-600">{KIND[book.kind]} · {GRADE_NAMES[grade][lang]}</div>
              </div>
              {book.web && <a href={bookUrl(book)} target="_blank" rel="noopener noreferrer" className={outside}><ExternalLink className="h-3.5 w-3.5" />{tr('Read online')}</a>}
              {pdfUrl(book) && <a href={pdfUrl(book)!} target="_blank" rel="noopener noreferrer" className={outside}><FileText className="h-3.5 w-3.5" />PDF</a>}
              {!book.chapters?.length && actions(lessonChapter(subject, bookId))}
            </div>
            <ExamSummary subjectId={subject.id} only={onlyExam} onOnly={book.chapters?.length && examined ? setOnlyExam : undefined} />
            {book.chapters?.length ? (
              <ol className="divide-y divide-slate-100 rounded-xl border border-slate-200" data-chapters>
                {book.chapters.map((c, ci) => {
                  const chapter = lessonChapter(subject, bookId, ci);
                  const answers = syllabusAt(chapter);
                  if (onlyExam && examined && !examinedIn(answers)) return null;
                  const isOpen = open === ci;
                  return (
                    <ChapterRow
                      key={`${bookId}${ci}`}
                      title={c[0]}
                      sections={c[2] ?? []}
                      url={bookUrl(book, c[1])}
                      answers={answers}
                      open={isOpen}
                      onToggle={() => setOpen(isOpen ? null : ci)}
                      labs={labs([c[0], ...(c[2] ?? []).map((s) => s[0])])}
                      actions={actions(chapter)}
                    >
                      {(c[2] ?? []).map((s, si) => {
                        const section = lessonChapter(subject, bookId, ci, si);
                        const said = answers.length ? syllabusAt(section) : [];
                        if (onlyExam && examined && !examinedIn(said)) return null;
                        return <SectionRow key={si} title={s[0]} url={bookUrl(book, s[1])} answers={said} actions={actions(section)} />;
                      })}
                    </ChapterRow>
                  );
                })}
              </ol>
            ) : (
              <p className="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-600">{tr('This book has no online contents, only the PDF.')}</p>
            )}
          </div>
        </div>
      )}
      <p className="text-xs text-slate-500">
        {tr('The books are on the Ministry of Education’s official site (ebooks.edu.gr) and open there. Contents as listed for {year}.', { year: LYKEIO.year })}{' '}
        {tr('What is examined is shown as the Ministry’s decision for that year words it; where there is no mark, we have no decision to show.')}
      </p>
    </div>
  );
};
