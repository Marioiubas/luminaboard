import React, { Suspense, lazy, useState } from 'react';
import { BookOpen, ExternalLink, FlaskConical, Pencil, X } from 'lucide-react';
import type { LessonChapter, LykeioArea } from '@shared/books/types';
import { labsForChapter, type LabInfo } from '@shared/lab/catalog';
import { t as tr } from '../../i18n';
import { labTitle } from '../lab';

const LessonSyllabus = lazy(() => import('./LessonSyllabus'));
const BooksBrowser = lazy(() => import('./BooksBrowser').then((m) => ({ default: m.BooksBrowser })));

const AREA: Record<string, LykeioArea> = {
  Φυσική: 'physics', Χημεία: 'chemistry', Βιολογία: 'biology', Άλγεβρα: 'maths', Γεωμετρία: 'maths', Μαθηματικά: 'maths',
  Πληροφορική: 'informatics', 'Εφαρμογές Πληροφορικής': 'informatics', 'Αρχές της Επιστήμης των Η/Υ': 'informatics', Οικονομία: 'economics', Λατινικά: 'latin', 'Αρχαία Ελληνικά': 'ancient-greek', 'Αρχαία Ελληνική Γλώσσα και Γραμματεία': 'ancient-greek',
};
/** The experiments that go with a lesson's chapter. */
export function labsForLesson(l: LessonChapter | null | undefined): LabInfo[] {
  const area = l && AREA[l.subject];
  return l && area ? labsForChapter(l.grade, area, [l.chapter, l.section]) : [];
}

export const Sheet: React.FC<{ title: string; onClose: () => void; children: React.ReactNode }> = ({ title, onClose, children }) => {
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/40 p-3 sm:p-6" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className="flex max-h-full w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-modal">
        <div className="flex h-12 flex-shrink-0 items-center gap-2 border-b border-slate-200 pl-4 pr-2">
          <h2 className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-900">{title}</h2>
          <button type="button" autoFocus onClick={onClose} aria-label={tr('Close')} className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"><X className="h-4 w-4" /></button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto whitespace-normal p-4">{children}</div>
      </div>
    </div>
  );
};

/** In a lesson's header: the chapter of the book, its page on the official site, and its experiments. */
export const LessonChip: React.FC<{ lesson?: LessonChapter | null; onChange?: (l: LessonChapter | null) => void; onOpenLab?: (id: string) => void }> = ({ lesson, onChange, onOpenLab }) => {
  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  if (!lesson && !onChange) return null;
  const labs = onOpenLab ? labsForLesson(lesson) : [];
  const name = lesson ? lesson.section ?? lesson.chapter ?? lesson.book : tr('Chapter');
  const row = 'flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50';
  return (
    <div className="relative flex-shrink-0">
      <button
        type="button"
        data-testid="lesson-chip"
        aria-expanded={open}
        onClick={() => (lesson ? setOpen((o) => !o) : setPicking(true))}
        title={lesson ? `${lesson.subject}: ${name}` : tr('Choose the chapter of the school book')}
        className={`inline-flex h-7 max-w-[180px] items-center gap-1.5 rounded-full border px-2 text-xs font-medium ${lesson ? 'border-indigo-200 bg-indigo-50 text-indigo-800' : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900'}`}
      >
        <BookOpen className="h-3.5 w-3.5 flex-shrink-0" />
        <span className="hidden truncate 2xl:inline">{name}</span>
      </button>
      {open && lesson && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute left-0 top-full z-50 mt-2 w-[290px] whitespace-normal rounded-2xl border border-slate-200 bg-white p-2 shadow-modal">
            <div className="px-2.5 pb-2 pt-1.5">
              <div className="text-xs text-slate-500">{lesson.subject} · {{ A: tr('Year 1 (Α΄)'), B: tr('Year 2 (Β΄)'), C: tr('Year 3 (Γ΄)') }[lesson.grade]}</div>
              <div className="text-sm font-semibold text-slate-900">{name}</div>
            </div>
            <Suspense fallback={null}><LessonSyllabus lesson={lesson} /></Suspense>
            <a href={lesson.url} target="_blank" rel="noopener noreferrer" className={row}><ExternalLink className="h-3.5 w-3.5 text-indigo-600" />{tr('Open it in the school book')}</a>
            {labs.map((l) => (
              <button key={l.id} type="button" className={row} onClick={() => { setOpen(false); onOpenLab?.(l.id); }}><FlaskConical className="h-3.5 w-3.5 text-emerald-700" />{tr('Experiment: {name}', { name: labTitle(l) })}</button>
            ))}
            {onChange && (
              <>
                <button type="button" className={row} onClick={() => { setOpen(false); setPicking(true); }}><Pencil className="h-3.5 w-3.5 text-slate-500" />{tr('Change chapter')}</button>
                <button type="button" className={row} onClick={() => { setOpen(false); onChange(null); }}><X className="h-3.5 w-3.5 text-slate-500" />{tr('No chapter')}</button>
              </>
            )}
          </div>
        </>
      )}
      {picking && onChange && (
        <Sheet title={tr('Which chapter is this lesson about?')} onClose={() => setPicking(false)}>
          <Suspense fallback={<p className="py-10 text-center text-sm text-slate-500">{tr('Loading…')}</p>}>
            <BooksBrowser
              at={lesson}
              actions={(c) => (
                <button type="button" data-choose-chapter onClick={() => { onChange(c); setPicking(false); }} className="inline-flex h-8 items-center rounded-lg bg-indigo-600 px-3 text-xs font-semibold text-white hover:bg-indigo-700">{tr('Choose')}</button>
              )}
            />
          </Suspense>
        </Sheet>
      )}
    </div>
  );
};
