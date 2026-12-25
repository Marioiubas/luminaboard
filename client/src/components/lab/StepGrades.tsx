import React from 'react';
import { X } from 'lucide-react';
import type { StepGradeItem, StepGradeResult } from '../../../../shared/types';
import { t as tr } from '../../i18n';
import { renderRichMathText } from '../../utils/richMath';
import { CheckedByApp } from './stepLines';

const GOOD = ['border-emerald-200 bg-white', 'text-emerald-700'], LOOK = ['border-amber-200 bg-amber-50/70', 'text-amber-800'];
const OPEN = ['border-sky-200 bg-sky-50/70', 'text-sky-800'], PLAIN = ['border-slate-200 bg-white', 'text-slate-600'];
/** «Proven» is said only of what exact algebra shows. What the AI thinks has other words and another colour. */
const shown = (s: StepGradeItem): { name: string; look: string[] } => {
  if (s.doubt) return { name: tr('Look again'), look: LOOK };
  switch (s.verdict) {
    case 'proven': return { name: tr('Proven'), look: GOOD };
    case 'likely': return { name: tr('Probably right'), look: OPEN };
    case 'wrong': return { name: tr('Mistake'), look: ['border-rose-200 bg-rose-50/70', 'text-rose-700'] };
    case 'given': return { name: tr('The exercise'), look: PLAIN };
    case 'follows': return { name: tr('After the mistake'), look: PLAIN };
    default: return { name: tr('Not checked'), look: OPEN };
  }
};

const Badge: React.FC<{ r: StepGradeResult }> = ({ r }) => {
  const step = r.firstWrongStep ?? r.firstDoubtStep;
  const [text, look] = step !== null ? [tr('Check Step {firstDivergenceStep}', { firstDivergenceStep: step }), r.firstWrongStep !== null ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800']
    : !r.finished ? [tr('Not finished'), 'bg-amber-100 text-amber-800']
      : r.verdict === 'proven' ? [tr('Proven'), 'bg-emerald-100 text-emerald-800']
        : [r.verdict === 'likely' ? tr('Probably right') : tr('Not checked'), 'bg-sky-100 text-sky-800'];
  return <span data-verdict={r.verdict} className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${look}`}>{text}</span>;
};

/** What was found in a photographed or typed solution of the study space. */
export const StepGrades: React.FC<{ result: StepGradeResult; onClose: () => void; children?: React.ReactNode }> = ({ result, onClose, children }) => (
  <div data-step-grades className="custom-scrollbar max-h-56 space-y-2 overflow-y-auto rounded-xl border border-indigo-200 bg-indigo-50/40 p-3">
    <div className="flex items-start justify-between gap-2">
      <div>
        <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-slate-900">
          <span>{tr('Step-by-Step Audit')}</span>
          <Badge r={result} />
        </div>
        <p className="mt-0.5 text-[11px] leading-snug text-slate-700">{renderRichMathText(result.summary)}</p>
      </div>
      <button type="button" onClick={onClose} aria-label={tr('Close step audit')} className="text-slate-500 hover:text-slate-700"><X className="h-3.5 w-3.5" /></button>
    </div>
    <div className="space-y-1.5">
      {result.steps.map((s) => {
        const { name, look } = shown(s);
        return (
          <div key={s.stepNumber} data-step={s.verdict} data-doubt={s.doubt} className={`rounded-lg border px-2.5 py-1.5 text-[11px] ${look[0]}`}>
            <div className="flex items-start justify-between gap-2 font-semibold text-slate-900">
              <span className="min-w-0 break-words">{tr('Step')} {s.stepNumber}: {renderRichMathText(s.studentWork)}</span>
              <span className={`shrink-0 text-[10px] ${look[1]}`}>{name}</span>
            </div>
            {s.feedback && <div className="mt-0.5 leading-snug text-slate-600">{renderRichMathText(s.feedback)}</div>}
          </div>
        );
      })}
    </div>
    {result.steps.length > 0 && <p className="text-[11px] leading-snug text-slate-600">{tr('This is about the steps as they are written here. See whether your handwriting was read correctly.')}</p>}
    {result.firstWrongStep !== null && <CheckedByApp />}
    {children}
  </div>
);
