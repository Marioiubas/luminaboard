import React, { useState } from 'react';
import { AlarmClock, ArrowRight, BookOpen, Loader2, Presentation, Target, ListChecks } from 'lucide-react';
import { lessonTitle, type LessonChapter } from '@shared/books/types';
import { t as tr } from '../../i18n';
import { startLesson, startPractice } from '../../utils/lessonActions';
import { BooksBrowser } from './BooksBrowser';

/** The home page's Books tab: from a chapter straight into a lesson or practice. */
const BooksTab: React.FC<{ onCreatedRoom: (code: string, token: string) => void; onOpenStudySpace: (id: string) => void; onOpenLab: (id: string) => void }> = ({ onCreatedRoom, onOpenStudySpace, onOpenLab }) => {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const go = async (kind: 'teach' | 'study', c: LessonChapter) => {
    const title = lessonTitle(c);
    setBusy(`${kind}${c.subjectId}${c.url}`);
    setError(null);
    if (kind === 'teach') {
      const r = await startLesson({ title, subject: c.subject, lesson: c });
      if (r.ok) return onCreatedRoom(r.value.code, r.value.token);
      setError(r.error);
    } else {
      const r = await startPractice({ title, subject: c.subject, lesson: c });
      if (r.ok) return onOpenStudySpace(r.value);
      setError(r.error);
    }
    setBusy(null);
  };
  const button = (kind: 'teach' | 'study', c: LessonChapter) => {
    const mine = busy === `${kind}${c.subjectId}${c.url}`;
    const Icon = mine ? Loader2 : kind === 'teach' ? Presentation : Target;
    return (
      <button
        type="button"
        disabled={busy !== null}
        data-start={kind}
        onClick={() => void go(kind, c)}
        className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold disabled:opacity-60 ${kind === 'teach' ? 'bg-indigo-600 text-white hover:bg-indigo-700' : 'border border-slate-200 bg-white text-slate-700 hover:border-indigo-300'}`}
      >
        <Icon className={`h-3.5 w-3.5 ${mine ? 'animate-spin' : ''}`} />
        {kind === 'teach' ? tr('Teach') : tr('Practise')}
      </button>
    );
  };
  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-surface sm:p-6">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700"><BookOpen className="h-5 w-5" /></span>
        <div>
          <h1 className="text-lg font-bold tracking-tight text-slate-900">{tr('School books')}</h1>
          <p className="text-sm text-slate-600">{tr('Every book of the General Lykeio. Pick a chapter and teach it live or practise it; Lumina then keeps to that class and chapter.')}</p>
        </div>
      </div>
      <a href="/?view=exam" data-exam-link className="flex items-center gap-3 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 hover:border-indigo-400">
        <AlarmClock className="h-5 w-5 flex-shrink-0 text-indigo-700" />
        <span className="min-w-0 flex-1"><b className="block text-sm text-slate-900">{tr('Exam practice')}</b><span className="block text-xs text-slate-700">{tr('Timed papers in the form of the official exams, marked at once, with your weak sections.')}</span></span>
        <ArrowRight className="h-4 w-4 flex-shrink-0 text-indigo-700" />
      </a>
      <a href="/?view=tutor" data-tutor-link className="flex items-center gap-3 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 hover:border-indigo-400">
        <ListChecks className="h-5 w-5 flex-shrink-0 text-indigo-700" />
        <span className="min-w-0 flex-1"><b className="block text-sm text-slate-900">{tr('My study')}</b><span className="block text-xs text-slate-700">{tr('Find the first wrong step in a solution, and see what to go back to and why.')}</span></span>
        <ArrowRight className="h-4 w-4 flex-shrink-0 text-indigo-700" />
      </a>
      <p className="text-sm"><a href="/?view=coverage" data-coverage-link className="font-semibold text-indigo-700 hover:underline">{tr('What we cover and what is missing')}</a></p>
      {error && <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-medium text-rose-800">{error}</p>}
      <BooksBrowser onOpenLab={onOpenLab} actions={(c) => <span className="flex gap-1.5">{button('teach', c)}{button('study', c)}</span>} />
    </section>
  );
};
export default BooksTab;
