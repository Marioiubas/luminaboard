import React, { useEffect, useState } from 'react';
import { BookOpen, CalendarDays, CheckCircle2, Layers, Loader2, PenLine } from 'lucide-react';
import type { ConceptMastery, StudyPlan, StudyTaskKind } from '@shared/learning/mastery';
import { formatDate, getLang, t } from '../i18n';

interface StudyPlanPanelProps {
  studySpaceId: string;
  /** Changes when the space changes, so the plan follows new practice results. */
  version: number;
}

const TASK_ICON: Record<StudyTaskKind, React.ComponentType<{ className?: string }>> = {
  flashcards: Layers,
  learn: BookOpen,
  practice: PenLine,
  check: CheckCircle2,
};

const LEVEL_DOT: Record<ConceptMastery['level'], string> = {
  struggling: 'bg-rose-500',
  developing: 'bg-amber-400',
  secure: 'bg-emerald-500',
  unknown: 'bg-slate-300',
};

/** Phase 24: what the student knows per topic and a day-by-day plan built from it. */
export const StudyPlanPanel: React.FC<StudyPlanPanelProps> = ({ studySpaceId, version }) => {
  const [minutes, setMinutes] = useState(30);
  const [days, setDays] = useState(7);
  const [data, setData] = useState<{ mastery: ConceptMastery[]; plan: StudyPlan } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    setLoading(true);
    const q = new URLSearchParams({ days: String(days), minutes: String(minutes), lang: getLang() });
    fetch(`/api/study-spaces/${encodeURIComponent(studySpaceId)}/plan?${q}`)
      .then(async (r) => {
        if (!r.ok) throw new Error();
        const body = (await r.json()) as { mastery: ConceptMastery[]; plan: StudyPlan };
        if (alive) {
          setData(body);
          setError('');
        }
      })
      .catch(() => alive && setError(t('Could not build your plan right now.')))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [studySpaceId, version, minutes, days]);

  return (
    <div className="flex-1 overflow-y-auto p-3.5 space-y-4" data-testid="study-plan">
      <div className="flex items-center gap-2 text-[11px]">
        <label className="flex items-center gap-1 text-slate-600">
          {t('Minutes a day')}
          <select value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} className="rounded-md border border-slate-200 px-1 py-0.5" data-testid="plan-minutes">
            {[15, 30, 45, 60].map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-1 text-slate-600">
          {t('Days')}
          <select value={days} onChange={(e) => setDays(Number(e.target.value))} className="rounded-md border border-slate-200 px-1 py-0.5">
            {[3, 7, 14].map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </label>
        {loading && <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />}
      </div>

      {error && <p className="text-xs text-rose-600">{error}</p>}

      {data && (
        <>
          <section>
            <h4 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{t('What you know')}</h4>
            {data.mastery.length === 0 ? (
              <p className="text-xs text-slate-500">{t('Do a practice test or review flashcards, and your topics will show up here.')}</p>
            ) : (
              <div className="space-y-1">
                {data.mastery.map((c) => (
                  <div key={c.conceptId} className="flex items-center gap-2 text-xs" data-testid="plan-mastery" data-level={c.level}>
                    <span className={`h-2 w-2 shrink-0 rounded-full ${LEVEL_DOT[c.level]}`} />
                    <span className="flex-1 truncate text-slate-700">{c.name}</span>
                    <span className="tabular-nums text-slate-500">{c.level === 'unknown' ? '—' : `${Math.round(c.mastery * 100)}%`}</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section>
            <h4 className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <CalendarDays className="h-3.5 w-3.5" /> {t('Your plan')}
            </h4>
            <ol className="space-y-2">
              {data.plan.days.map((d) => (
                <li key={d.day} className="rounded-xl border border-slate-200 p-2.5" data-testid="plan-day">
                  <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-slate-600">
                    <span>{d.day === 1 ? t('Today') : formatDate(new Date(`${d.date}T12:00:00`).getTime(), { weekday: 'long', day: 'numeric', month: 'short' })}</span>
                    <span className="tabular-nums text-slate-400">{t('{n} min', { n: d.minutes })}</span>
                  </div>
                  <ul className="space-y-1">
                    {d.tasks.map((task, i) => {
                      const Icon = TASK_ICON[task.kind];
                      return (
                        <li key={i} className="flex items-start gap-2 text-xs" title={task.why} data-testid="plan-task" data-kind={task.kind}>
                          <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
                          <span className="flex-1 text-slate-800">{task.title}</span>
                          <span className="shrink-0 tabular-nums text-slate-400">{task.minutes}′</span>
                        </li>
                      );
                    })}
                  </ul>
                </li>
              ))}
            </ol>
          </section>
        </>
      )}
    </div>
  );
};
