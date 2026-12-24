import React from 'react';
import { Check, Minus, X } from 'lucide-react';
import { ENOUGH, RULES, type Measure, type Result } from '@shared/pilot';
import { t as tr, tn } from '../../i18n';

/** What each number is, in one line, and how it is counted. */
export const NAMES: Record<Measure, () => [string, string]> = {
  lessons: () => [tr('Lessons taught with the app'), tr('As many as were reported.')],
  clean: () => [tr('Lessons that were not stopped by a technical problem (%)'), tr('The teacher says it after each lesson.')],
  lost: () => [tr('Minutes lost to technical problems, in the middle lesson'), tr('Half of the lessons lost fewer, half more.')],
  again: () => [tr('Lessons the teacher would teach the same way again (%)'), tr('Only a plain «yes» counts, not «yes, with changes».')],
  answered: () => [tr('Students who answered in class (%)'), tr('Of the students connected, how many answered at least one question. Counted by the app.')],
  better: () => [tr('Right answers after the teaching, more than before (points out of 100)'), tr('Only in ready lessons, which ask about the same ideas at the start and at the end. Counted by the app.')],
};
const sign = (m: Measure) => (RULES[m].less ? tr('at most') : tr('at least'));
export const goal = (m: Measure, n: number) => `${sign(m)} ${String(n).replace('.', ',')}`;

export const Results: React.FC<{ rows: Result[] }> = ({ rows }) => (
  <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
    {rows.map((r) => (
      <li key={r.measure} className="flex items-start gap-3 px-4 py-3 text-sm" data-measure={r.measure} data-met={String(r.met)}>
        <span className={`mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full ${r.met === null ? 'bg-slate-200 text-slate-700' : r.met ? 'bg-emerald-700 text-white' : 'bg-amber-200 text-amber-950'}`} aria-hidden>
          {r.met === null ? <Minus className="h-3 w-3" /> : r.met ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}
        </span>
        <span className="min-w-0 flex-1">
          <b className="font-semibold">{NAMES[r.measure]()[0]}</b>
          <span className="block text-slate-700">
            {tr('Goal: {goal}.', { goal: goal(r.measure, r.target) })} {r.value === null ? tr('Nothing to count yet.') : r.met === null ? tr('Too few lessons to say: {n} of {least}.', { n: String(r.of), least: String(ENOUGH) }) : r.met ? tr('Reached.') : tr('Not reached.')}
          </span>
        </span>
        <span className="text-lg font-bold tabular-nums">{r.value === null ? '–' : String(r.value).replace('.', ',')}</span>
      </li>
    ))}
  </ul>
);

export const Reports: React.FC<{ rows: import('@shared/pilot').PilotReport[]; day: (at: number) => string; titleOf: (ready: string) => string }> = ({ rows, day, titleOf }) => (
  <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
    {rows.map((r) => (
      <li key={r.id} className="space-y-1 px-4 py-3 text-sm" data-report>
        <p><b>{day(r.at)}</b>{r.ready ? ` · ${titleOf(r.ready)}` : ''} · {tn(r.students, '{n} student', '{n} students')}{r.answered !== undefined && `, ${tr('{n} answered', { n: String(r.answered) })}`}</p>
        <p className="text-slate-700">{r.stopped ? tr('A technical problem stopped the lesson.') : tr('No technical problem stopped it.')} {tr('Minutes lost: {n}.', { n: String(r.lost) })} {r.again === 'yes' ? tr('The teacher would teach it the same way again.') : r.again === 'changes' ? tr('The teacher would teach it again with changes.') : tr('The teacher would not teach it again this way.')}</p>
        {r.note && <p className="whitespace-pre-line break-words rounded-lg bg-slate-50 px-3 py-2">{r.note}</p>}
      </li>
    ))}
  </ul>
);
