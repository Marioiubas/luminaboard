import React, { useState } from 'react';
import { ExternalLink, GraduationCap } from 'lucide-react';
import type { SyllabusAnswer, SyllabusDecision } from '@shared/curriculum';
import { t as tr } from '../../i18n';

/** "National exams 2027" / "School exams 2026-2027": which exam a mark is about, always with its year. */
export const examName = (d: SyllabusDecision): string =>
  d.exam === 'national' ? tr('National exams {year}', { year: String(d.examYear) }) : tr('School exams {year}', { year: d.schoolYear });

const LOOK = {
  in: 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100',
  part: 'bg-amber-50 text-amber-900 hover:bg-amber-100',
  out: 'bg-slate-100 text-slate-600 hover:bg-slate-200',
  unknown: 'bg-white text-slate-600 ring-1 ring-inset ring-slate-300 hover:bg-slate-50',
};

export const standingName = (a: SyllabusAnswer): string =>
  a.standing === 'in' ? tr('Examined') : a.standing === 'part' ? tr('Partly examined') : a.standing === 'out' ? tr('Not examined') : tr('Check the decision');

/** The decision a mark comes from: its title, number and address. */
export const DecisionLine: React.FC<{ d: SyllabusDecision }> = ({ d }) => (
  <a href={d.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-start gap-1 text-xs font-medium text-indigo-700 hover:underline">
    <ExternalLink className="mt-0.5 h-3 w-3 flex-shrink-0" />
    <span>{d.title} · {d.ref}</span>
  </a>
);

/** What the decision says, in its own words. */
export const SyllabusWords: React.FC<{ a: SyllabusAnswer }> = ({ a }) => (
  <div className="space-y-1.5 text-sm text-slate-700">
    <p className="font-semibold text-slate-900">{examName(a.decision)}: {standingName(a)}</p>
    {a.standing === 'out' && <p>{tr('The decision does not include it. You can still teach it as extra material.')}</p>}
    {a.standing === 'unknown' && <p>{a.lines.length ? tr('We could not tie this section to one line of the decision. These are the lines it may belong to:') : tr('The decision does not mention this book.')}</p>}
    {a.lines.length > 0 && <ul className="list-disc space-y-1 pl-5">{a.lines.map((l, i) => <li key={i} className="whitespace-pre-line">{l}</li>)}</ul>}
    {a.notes.map((n, i) => <p key={i} className="whitespace-pre-line rounded-lg bg-slate-50 px-3 py-2 text-xs">{n}</p>)}
    <DecisionLine d={a.decision} />
  </div>
);

/** A small mark beside a chapter or a section; pressing it shows the decision's own words underneath. */
export function useSyllabusMark(answers: SyllabusAnswer[]): { mark: React.ReactNode; words: React.ReactNode } {
  const [open, setOpen] = useState<string | null>(null);
  const shown = answers.find((a) => a.decision.id === open);
  return {
    mark: answers.map((a) => (
      <button
        key={a.decision.id}
        type="button"
        data-syllabus={a.standing}
        aria-expanded={open === a.decision.id}
        onClick={() => setOpen(open === a.decision.id ? null : a.decision.id)}
        title={examName(a.decision)}
        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${LOOK[a.standing]}`}
      >
        <GraduationCap className="h-3 w-3" aria-hidden />
        <span className="sr-only">{examName(a.decision)}: </span>
        {standingName(a)}
      </button>
    )),
    words: shown ? <div className="w-full rounded-xl border border-slate-200 bg-white p-3" data-syllabus-words><SyllabusWords a={shown} /></div> : null,
  };
}
