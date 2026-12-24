import React, { useEffect, useState } from 'react';
import { ChevronRight, ListChecks } from 'lucide-react';
import { clockText, planClock, type LessonPlan, type PlanPart } from '@shared/lesson/plan';
import type { ClientWSMessage, SyncedState } from '@shared/types';
import { t as tr } from '../../i18n';
import { PartHelp } from './ReadyLesson';

/** Seconds that pass, for whoever draws a clock. */
export function useNow(on: boolean): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!on) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [on]);
  return now;
}
export const doLabel = (p: PlanPart): string | null => (p.quiz ? tr('Give the questions') : p.ready && p.kind === 'close' ? tr('Make the homework') : p.kind === 'lab' ? tr('Open the experiment') : p.kind === 'groups' ? tr('Make the groups') : p.kind === 'check' ? tr('Quick test') : null);

/** Under the header while a planned lesson runs: the part now, its time, the time to the bell. */
export const PlanStrip: React.FC<{ plan?: LessonPlan | null; send: (m: ClientWSMessage) => void; onOpen: () => void; onDo: (p: PlanPart) => void; roomCode: string; onRun: (labId: string, v: SyncedState) => void }> = ({ plan, send, onOpen, onDo, roomCode, onRun }) => {
  const now = useNow(Boolean(plan?.run));
  const c = plan && planClock(plan, now);
  if (!plan || !c) return null;
  const late = c.partLeft < 0;
  const what = c.part && doLabel(c.part);
  return (
    <>
    <section data-plan-strip={c.part?.id ?? 'done'} aria-label={tr('Lesson plan')} className={`flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-3 py-1.5 text-sm ${late ? 'border-amber-200 bg-amber-50' : 'border-slate-200 bg-white'}`}>
      <button type="button" onClick={onOpen} className="flex min-h-8 min-w-0 flex-1 items-center gap-2 rounded-lg px-1 text-left hover:bg-slate-100">
        <ListChecks className="h-4 w-4 flex-shrink-0 text-indigo-600" />
        <span className="truncate font-semibold text-slate-900">{c.part ? c.part.title : tr('All the parts are done.')}</span>
        {c.part && <span data-part-left className={`flex-shrink-0 tabular-nums ${late ? 'font-semibold text-amber-900' : 'text-slate-700'}`}>{late ? tr('over by {time}', { time: clockText(-c.partLeft) }) : tr('{time} left', { time: clockText(c.partLeft) })}</span>}
      </button>
      {c.short > 0 && <span data-short className="text-xs font-semibold text-amber-900">{tr('{n} min short for the rest', { n: c.short })}</span>}
      <span className="text-xs tabular-nums text-slate-600">{c.lessonLeft < 0 ? tr('The lesson is over') : tr('Bell in {time}', { time: clockText(c.lessonLeft) })}</span>
      {what && c.part && <button type="button" onClick={() => onDo(c.part!)} className="min-h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50">{what}</button>}
      {c.part && (
        <button type="button" onClick={() => send({ type: 'plan:act', act: 'next' })} title={c.next?.title} className="inline-flex min-h-8 max-w-[14rem] items-center gap-1 rounded-lg bg-indigo-600 px-2.5 text-xs font-semibold text-white hover:bg-indigo-700">
          <span className="truncate">{c.next ? tr('Next: {title}', { title: c.next.title }) : tr('Finish')}</span><ChevronRight className="h-3.5 w-3.5 flex-shrink-0" />
        </button>
      )}
    </section>
    {c.part && <PartHelp part={c.part} last={Boolean(c.part.quiz) && plan.parts.filter((p) => p.quiz).at(-1)?.id === c.part.id && plan.parts.filter((p) => p.quiz).length > 1} roomCode={roomCode} onRun={onRun} />}
    </>
  );
};
