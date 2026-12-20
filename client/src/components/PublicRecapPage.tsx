import React, { useEffect, useState } from 'react';
import katex from 'katex';
import { HomeworkAssignment, SessionRecap } from '@shared/types';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Lightbulb,
  Loader2,
  Printer,
  Sparkles,
  X,
  ZoomIn,
} from 'lucide-react';
import { t as tr } from '../i18n';

function renderMathText(text: string): React.ReactNode {
  const parts = text.split(/(\$\$[^$]+\$\$|\$[^$]+\$)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('$$') && part.endsWith('$$') && part.length > 4) {
      const expr = part.slice(2, -2);
      try {
        const html = katex.renderToString(expr, { throwOnError: false, displayMode: true });
        return <span key={idx} dangerouslySetInnerHTML={{ __html: html }} className="my-1 block overflow-x-auto" />;
      } catch {
        return <span key={idx}>{part}</span>;
      }
    }
    if (part.startsWith('$') && part.endsWith('$') && part.length > 2) {
      const expr = part.slice(1, -1);
      try {
        const html = katex.renderToString(expr, { throwOnError: false, displayMode: false });
        return <span key={idx} dangerouslySetInnerHTML={{ __html: html }} className="mx-0.5" />;
      } catch {
        return <span key={idx}>{part}</span>;
      }
    }
    return <span key={idx}>{part}</span>;
  });
}

interface PublicRecapPageProps {
  recapId: string;
  onBackHome: () => void;
  onOpenHomework: (homeworkId: string) => void;
}

export const PublicRecapPage: React.FC<PublicRecapPageProps> = ({
  recapId,
  onBackHome,
  onOpenHomework,
}) => {
  const [recap, setRecap] = useState<SessionRecap | null>(null);
  const [homework, setHomework] = useState<HomeworkAssignment | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [zoomIndex, setZoomIndex] = useState<number | null>(null);

  useEffect(() => {
    fetch(`/api/recaps/${encodeURIComponent(recapId)}`)
      .then(async (res) => {
        if (!res.ok) throw new Error(tr('Session recap not found.'));
        return res.json();
      })
      .then((data) => {
        setRecap(data.recap);
        setHomework(data.homework || null);
      })
      .catch((err) => setError(err instanceof Error ? err.message : tr('Unable to load recap.')));
  }, [recapId]);

  useEffect(() => {
    if (zoomIndex === null || !recap) return;
    const total = recap.snapshotThumbnails.length;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setZoomIndex(null);
      } else if (e.key === 'ArrowLeft') {
        setZoomIndex((prev) => (prev !== null && prev > 0 ? prev - 1 : prev));
      } else if (e.key === 'ArrowRight') {
        setZoomIndex((prev) => (prev !== null && prev < total - 1 ? prev + 1 : prev));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [zoomIndex, recap]);

  const handleOpenHomework = () => {
    if (!homework) return;
    try {
      sessionStorage.setItem(`luminaboard:recap-for-hw:${homework.id}`, recapId);
    } catch {
      // ignore storage errors
    }
    onOpenHomework(homework.id);
  };

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-6 text-center space-y-4 shadow-modal">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-600">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <h1 className="text-base font-semibold text-slate-900">{tr('Recap Unavailable')}</h1>
            <p className="text-sm text-slate-600">{error}</p>
          </div>
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex h-9 items-center justify-center rounded-lg bg-indigo-600 px-5 text-xs font-semibold text-white transition hover:bg-indigo-700"
          >
            {tr('Back to LuminaBoard')}
          </button>
        </div>
      </div>
    );
  }

  if (!recap) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3.5 text-sm font-semibold text-slate-800 shadow-surface">
          <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
          <span>{tr('Loading session recap...')}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 print:bg-white print:p-0">
      <div className="mx-auto max-w-4xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 shadow-surface transition hover:bg-slate-100"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{tr('Back to LuminaBoard')}</span>
          </button>
          <div className="flex flex-wrap items-center gap-2">
            {homework && (
              <button
                type="button"
                onClick={handleOpenHomework}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-700 px-4 text-xs font-semibold text-white shadow-surface transition hover:bg-emerald-800"
              >
                <Sparkles className="h-4 w-4" />
                <span>{tr('Start Practice Homework (')}{homework.questions.length}{' '}{tr('Qs)')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white shadow-surface transition hover:bg-slate-800"
            >
              <Printer className="h-4 w-4" />
              <span>{tr('Print / PDF')}</span>
            </button>
          </div>
        </div>

        <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-surface print:rounded-none print:border-0 print:shadow-none">
          {/* Editorial Light Academic Document Header */}
          <div className="border-b border-slate-200 bg-gradient-to-br from-indigo-50/70 via-white to-slate-50 px-7 py-6">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-indigo-700">
              <span>{tr('LuminaBoard Parent & Student Session Recap')}</span>
              <span className="text-slate-400">{tr('&bull;')}</span>
              <span className="font-mono tabular-nums text-slate-600">{tr('Room')}{' '}{recap.roomCode}</span>
            </div>
            <h1 className="mt-1.5 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              {recap.title}
            </h1>
            <div className="mt-3.5 flex flex-wrap gap-2 text-xs font-medium">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-slate-700">
                <BookOpen className="h-3.5 w-3.5 text-indigo-600" />
                {recap.subject}
              </span>
              {recap.durationMinutes ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 font-mono tabular-nums text-slate-700">
                  <Clock className="h-3.5 w-3.5 text-slate-500" />
                  {recap.durationMinutes}{' '}{tr('min')}
                </span>
              ) : null}
              {recap.quizAccuracyPct !== null && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 font-mono tabular-nums font-semibold text-emerald-800">
                  <Award className="h-3.5 w-3.5 text-emerald-700" />
                  {tr('Quiz Accuracy:')}{' '}{recap.quizAccuracyPct}%
                </span>
              )}
              <span className="inline-flex items-center rounded-full border border-slate-200 bg-white px-3 py-1 font-mono tabular-nums text-slate-600">
                {new Date(recap.createdAt).toLocaleDateString()}
              </span>
            </div>
          </div>

          <div className="space-y-6 p-7">
            <section>
              <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {tr('What We Accomplished Today')}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-800 sm:text-[15px]">
                {renderMathText(recap.summary)}
              </p>
            </section>

            <section className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-emerald-900">
                <Lightbulb className="h-4 w-4 text-emerald-700" />
                <span>{tr('Recommended Next Step')}</span>
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-emerald-900">
                {renderMathText(recap.tutorRecommendation)}
              </p>
            </section>

            {(recap.topicsCovered.length > 0 || recap.examFocus.length > 0) && (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {recap.topicsCovered.length > 0 && (
                  <section className="rounded-xl border border-slate-200 bg-white p-4">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      {tr('Topics Covered')}
                    </h3>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {recap.topicsCovered.map((t) => (
                        <span
                          key={t}
                          className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  </section>
                )}

                {recap.examFocus.length > 0 && (
                  <section className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-amber-800">
                      {tr('Exam & Test Priorities')}
                    </h3>
                    <ul className="mt-2.5 space-y-1.5 text-sm text-amber-950">
                      {recap.examFocus.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-600" />
                          <span>{renderMathText(item)}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </div>
            )}

            {recap.clarifiedMoments.length > 0 && (
              <section>
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  {tr('Questions Resolved & Clarified')}
                </h3>
                <div className="mt-3 space-y-2.5">
                  {recap.clarifiedMoments.map((cm, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm"
                    >
                      <div className="font-semibold text-slate-800">
                        {tr('Earlier sticking point:')}{' '}{renderMathText(cm.before)}
                      </div>
                      <div className="mt-1.5 flex items-start gap-1.5 font-medium text-emerald-800">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                        <span>{tr('Clarified:')}{' '}{renderMathText(cm.after)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {recap.snapshotThumbnails.length > 0 && (
              <section>
                <div className="flex items-center justify-between">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    {tr('Board Snapshots')}
                  </h3>
                  <span className="text-xs text-slate-500 print:hidden">
                    {tr('Click any snapshot to zoom')}
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {recap.snapshotThumbnails.map((src, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setZoomIndex(i)}
                      className="group relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100 text-left shadow-surface transition hover:border-indigo-400"
                    >
                      <img
                        src={src}
                        alt={tr('Board snapshot {v}', { v: i + 1 })}
                        className="aspect-video w-full object-cover"
                      />
                      <span className="absolute right-2 bottom-2 inline-flex h-7 w-7 items-center justify-center rounded-lg bg-white/90 text-slate-700 opacity-0 shadow-surface transition group-hover:opacity-100 print:hidden">
                        <ZoomIn className="h-3.5 w-3.5" />
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>
        </article>
      </div>

      {/* Snapshot Zoom Lightbox */}
      {zoomIndex !== null && recap.snapshotThumbnails[zoomIndex] && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm print:hidden"
          onClick={() => setZoomIndex(null)}
        >
          <div
            className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
              <div className="text-sm font-semibold text-slate-900">
                {tr('Board Snapshot')}{' '}
                <span className="font-mono tabular-nums text-slate-500">
                  {zoomIndex + 1} / {recap.snapshotThumbnails.length}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={zoomIndex === 0}
                  onClick={() => setZoomIndex((i) => (i !== null && i > 0 ? i - 1 : i))}
                  aria-label={tr('Previous snapshot')}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  disabled={zoomIndex >= recap.snapshotThumbnails.length - 1}
                  onClick={() =>
                    setZoomIndex((i) =>
                      i !== null && i < recap.snapshotThumbnails.length - 1 ? i + 1 : i
                    )
                  }
                  aria-label={tr('Next snapshot')}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoomIndex(null)}
                  aria-label={tr('Close snapshot preview')}
                  className="ml-1 inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <div className="flex flex-1 items-center justify-center overflow-auto bg-slate-100 p-4">
              <img
                src={recap.snapshotThumbnails[zoomIndex]}
                alt={tr('Board snapshot {v}', { v: zoomIndex + 1 })}
                className="max-h-[76vh] w-auto rounded-xl border border-slate-200 bg-white object-contain shadow-surface"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
