import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, FlaskConical, Loader2, NotebookPen, Pencil, Sparkles, ZoomIn, ZoomOut } from 'lucide-react';
import { besideUnit, bookKey, chapterOfKey, exercisesOf } from '@shared/books/find';
import { labsForLesson } from '@shared/books/labs';
import { lessonTitle, type LessonChapter } from '@shared/books/types';
import { t } from '../../i18n';
import { labTitle } from '../lab';

/** What the teacher asks for from a page of the book. */
export type BookAsk = { turnTo: string; lesson?: LessonChapter } | { notes: string } | { lab: string } | { quiz: string };

/** The official pages are laid out for a screen about this wide. */
const PAGE_WIDTH = 1000;
const ZOOMS = [0.8, 1, 1.25, 1.5, 1.9];

/**
 * A page of the school book, shown from its official address (ebooks.edu.gr). Nothing of it is copied or
 * kept: the address comes from our own catalogue, and the frame can reach nothing of this app.
 */
export const BookPage: React.FC<{ bookKey: string; teacher: boolean; onAsk?: (ask: BookAsk) => void }> = ({ bookKey: key, teacher, onAsk }) => {
  const chapter = chapterOfKey(key);
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [zoom, setZoom] = useState(1);
  const [state, setState] = useState<'loading' | 'slow' | 'here'>('loading');
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const see = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    see();
    const watch = new ResizeObserver(see);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const url = chapter?.url;
  useEffect(() => {
    setState('loading');
    const timer = window.setTimeout(() => setState((s) => (s === 'loading' ? 'slow' : s)), 9000);
    return () => window.clearTimeout(timer);
  }, [url]);
  if (!chapter || !url) return <p className="p-4 text-sm text-slate-600">{t('This page is not in the list of school books any more.')}</p>;

  const title = lessonTitle(chapter);
  const turn = (by: 1 | -1) => {
    const next = besideUnit(chapter, by);
    return next && (() => onAsk?.({ turnTo: bookKey(next), lesson: next }));
  };
  const back = teacher && onAsk ? turn(-1) : null;
  const on = teacher && onAsk ? turn(1) : null;
  const scale = size.w ? (size.w / PAGE_WIDTH) * zoom : 0;
  const at = ZOOMS.indexOf(zoom);
  const exercises = exercisesOf(chapter);
  const small = 'inline-flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-35 disabled:hover:bg-transparent';
  const chip = 'inline-flex h-8 min-w-0 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:border-indigo-300 hover:text-indigo-800';
  return (
    <div data-testid="book-page" data-book={key} className="flex h-full flex-col">
      <div className="flex flex-shrink-0 items-center gap-1 border-b border-slate-100 px-2 py-1">
        {teacher && onAsk && (
          <button type="button" className={small} disabled={!back} onClick={back || undefined} title={t('Previous unit of the book')} aria-label={t('Previous unit of the book')}><ChevronLeft className="h-4 w-4" /></button>
        )}
        <div className="min-w-0 flex-1 px-1">
          <div className="truncate text-xs font-semibold text-slate-900" title={title}>{title}</div>
          <div className="truncate text-[11px] text-slate-500">{chapter.subject} · {{ A: t('Year 1 (Α΄)'), B: t('Year 2 (Β΄)'), C: t('Year 3 (Γ΄)') }[chapter.grade]}</div>
        </div>
        <button type="button" className={small} disabled={at <= 0} onClick={() => setZoom(ZOOMS[at - 1])} title={t('Smaller letters')} aria-label={t('Smaller letters')}><ZoomOut className="h-4 w-4" /></button>
        <button type="button" className={small} disabled={at >= ZOOMS.length - 1} onClick={() => setZoom(ZOOMS[at + 1])} title={t('Bigger letters')} aria-label={t('Bigger letters')}><ZoomIn className="h-4 w-4" /></button>
        <a href={url} target="_blank" rel="noopener noreferrer" className={small} title={t('Open it in a new tab')} aria-label={t('Open it in a new tab')}><ExternalLink className="h-4 w-4" /></a>
        {teacher && onAsk && (
          <button type="button" className={small} disabled={!on} onClick={on || undefined} title={t('Next unit of the book')} aria-label={t('Next unit of the book')}><ChevronRight className="h-4 w-4" /></button>
        )}
      </div>
      <div ref={box} className="relative min-h-0 flex-1 overflow-hidden bg-white">
        {scale > 0 && (
          <iframe
            key={url}
            src={url}
            title={t('School book: {title}', { title })}
            sandbox="allow-scripts allow-popups"
            referrerPolicy="no-referrer"
            onLoad={() => setState('here')}
            style={{ width: size.w / scale, height: size.h / scale, transform: `scale(${scale})`, transformOrigin: '0 0' }}
            className="block border-0"
          />
        )}
        {state !== 'here' && (
          <div className="pointer-events-none absolute inset-x-0 top-10 flex flex-col items-center gap-2 px-6 text-center text-xs text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" aria-label={t('Loading…')} />
            {state === 'slow' && t('The books’ site is slow to answer. You can also open the page in a new tab.')}
          </div>
        )}
      </div>
      {teacher && onAsk && (
        <div className="flex flex-shrink-0 items-center gap-1.5 overflow-x-auto border-t border-slate-100 py-1.5 pl-2 pr-7">
          <button type="button" className={`${chip} flex-shrink-0`} onClick={() => onAsk({ notes: key })}><NotebookPen className="h-3.5 w-3.5 text-indigo-600" />{t('Notes on this')}</button>
          {exercises && bookKey(exercises.chapter) !== key && (
            <button type="button" className={`${chip} flex-shrink-0`} onClick={() => onAsk({ turnTo: bookKey(exercises.chapter) })}><Pencil className="h-3.5 w-3.5 text-amber-700" />{t('Its exercises')}</button>
          )}
          <button type="button" className={`${chip} flex-shrink-0`} onClick={() => onAsk({ quiz: title })}><Sparkles className="h-3.5 w-3.5 text-violet-600" />{t('Quick check')}</button>
          {labsForLesson(chapter).slice(0, 3).map((l) => (
            <button key={l.id} type="button" className={`${chip} flex-shrink-0`} onClick={() => onAsk({ lab: l.id })}><FlaskConical className="h-3.5 w-3.5 text-emerald-700" />{labTitle(l)}</button>
          ))}
        </div>
      )}
    </div>
  );
};
export default BookPage;
