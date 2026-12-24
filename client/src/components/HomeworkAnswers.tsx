import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { Saved } from '@shared/saved';
import type { HomeworkAssignment, HomeworkSubmission } from '@shared/types';
import { t } from '../i18n';
import { teacherHeaders } from '../utils/aiSettingsStorage';
import { markReason } from '../utils/markReason';
import { follow } from '../utils/saved';
import { renderRichMathText } from '../utils/richMath';

interface HomeworkAnswersProps {
  roomCode: string;
  homework: HomeworkAssignment | null;
  submission: HomeworkSubmission;
  onMarked: (next: HomeworkSubmission) => void;
}

/**
 * One student's homework for the teacher: the answers, how each was marked, and the ones left for
 * a person to decide (contradictory answers, formulas that could not be checked, open questions).
 */
export const HomeworkAnswers: React.FC<HomeworkAnswersProps> = ({ roomCode, homework, submission, onMarked }) => {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const questions = homework?.questions ?? [];
  const waiting = questions.filter((q) => {
    const m = submission.marks?.[q.id];
    return m ? m.review : q.open;
  }).length;

  const mark = async (questionId: string, share: number) => {
    if (!homework) return;
    setBusy(questionId);
    setError('');
    try {
      const res = await fetch(`/api/homework/${encodeURIComponent(homework.id)}/submissions/${encodeURIComponent(submission.id)}/mark`, {
        method: 'POST',
        headers: teacherHeaders(roomCode, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ questionId, share }),
      });
      const data = (await res.json().catch(() => ({}))) as { submission?: HomeworkSubmission } & Partial<Saved>;
      if (!res.ok || !data.submission) throw new Error('mark');
      follow(data);
      // The list may show a number after the name to tell namesakes apart: keep it.
      onMarked({ ...data.submission, studentName: submission.studentName });
    } catch {
      setError(t('The mark was not saved. Please try again.'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-white text-xs shadow-surface" data-testid="hw-submission">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left">
        <span className="flex min-w-0 items-center gap-1.5 font-semibold text-slate-900">
          <ChevronDown className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform ${open ? '' : '-rotate-90'}`} />
          <span className="truncate">{submission.studentName}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          {waiting > 0 && (
            <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 font-semibold text-amber-800" data-testid="hw-waiting">
              {t('{n} to mark', { n: waiting })}
            </span>
          )}
          {submission.total > 0 && (
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-mono font-semibold tabular-nums text-emerald-800" data-testid="hw-score">
              {submission.score} / {submission.total}
            </span>
          )}
        </span>
      </button>
      {open && (
        <ol className="space-y-3 border-t border-slate-100 px-3 py-3">
          {questions.map((q, i) => {
            const m = submission.marks?.[q.id];
            const given = submission.answers[q.id];
            const said = q.type === 'mcq' ? q.options?.[Number(given)] : given;
            const undecided = m ? m.review : q.open;
            return (
              <li key={q.id} data-testid="hw-answer" data-waiting={undecided ? 'yes' : 'no'}>
                <div className="font-medium text-slate-700">
                  {i + 1}. {renderRichMathText(q.prompt)}
                </div>
                <div className="mt-1 whitespace-pre-wrap rounded-md bg-slate-50 px-2 py-1.5 text-slate-900">
                  {said === undefined || said === '' ? <span className="text-slate-400">{t('No answer')}</span> : String(said)}
                </div>
                {(q.answer || q.sampleAnswer) && (
                  <div className="mt-1 text-slate-500">
                    {t('Expected:')} {renderRichMathText(q.answer || q.sampleAnswer)}
                  </div>
                )}
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <span className={undecided ? 'font-semibold text-amber-800' : 'text-slate-600'}>
                    {undecided || !m ? t('To mark') : `${m.points} / ${m.max}`}
                    {m?.reason ? ` · ${markReason(m.reason)}` : ''}
                  </span>
                  {q.type !== 'mcq' && (
                    <span className="ml-auto flex gap-1">
                      {([[1, t('Right answer')], [0.5, t('Half')], [0, t('Wrong')]] as const).map(([share, label]) => (
                        <button
                          key={share}
                          type="button"
                          disabled={busy !== null}
                          aria-pressed={Boolean(m && !m.review && m.points === share)}
                          onClick={() => void mark(q.id, share)}
                          data-testid={`hw-give-${share * 10}`}
                          className={`h-7 rounded-md border px-2 font-semibold transition disabled:opacity-50 ${
                            m && !m.review && m.points === share ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </span>
                  )}
                </div>
              </li>
            );
          })}
          {error && <li className="text-rose-600">{error}</li>}
        </ol>
      )}
    </div>
  );
};
