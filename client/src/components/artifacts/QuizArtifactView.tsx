import React, { useState } from 'react';
import { QuizAggregatedResults, QuizArtifact, QuizSubmission, UserRole } from '@shared/types';
import { CheckCircle2, Eye, EyeOff, Send, Users, XCircle } from 'lucide-react';
import { t, tx } from '../../i18n';
import { RichText } from '../../utils/richMath';

interface QuizArtifactViewProps {
  artifact: QuizArtifact;
  role: UserRole;
  onlineStudentCount: number;
  results?: QuizAggregatedResults;
  mySubmission?: QuizSubmission;
  onSubmitQuiz?: (answers: number[]) => void;
  onToggleReveal?: (revealed: boolean) => void;
  /** Teacher's screen is shown to the class: keep the answer key hidden until revealed. */
  hideAnswerKey?: boolean;
}

export const QuizArtifactView: React.FC<QuizArtifactViewProps> = ({
  artifact,
  role,
  onlineStudentCount,
  results,
  mySubmission,
  onSubmitQuiz,
  onToggleReveal,
  hideAnswerKey = false,
}) => {
  const [selected, setSelected] = useState<number[]>(() =>
    new Array(artifact.questions.length).fill(-1)
  );

  const submitted = Boolean(mySubmission);
  const allAnswered = selected.every((val) => val >= 0);
  // A student's copy has no answers until they are revealed: before that nothing can be called right or wrong.
  const showAnswers = role === 'teacher' ? !hideAnswerKey || artifact.revealed : artifact.revealed;

  return (
    <div className="space-y-5">
      {/* Header summary & Teacher controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-indigo-50/80 border border-indigo-100 p-4">
        <div>
          <p className="text-xs font-medium text-indigo-900/80">{artifact.sourceSummary}</p>
          {role === 'teacher' && (
            <div className="flex flex-wrap items-center gap-4 mt-2 text-xs font-bold text-indigo-950">
              <span className="inline-flex items-center gap-1.5">
                <Users className="w-4 h-4 text-indigo-600" />
                {t('Responses:')}{' '}{results?.totalResponses ?? 0} / {Math.max(onlineStudentCount, results?.totalResponses ?? 0)}
              </span>
              <span>
                {tx('Class Average: {part}', { part: <strong className="text-indigo-700">
                  {results && results.totalResponses > 0
                    ? `${results.averageScore} / ${artifact.questions.length}`
                    : '—'}
                </strong> })}
              </span>
            </div>
          )}
          {role === 'student' && mySubmission && (
            <div className="mt-2 inline-flex items-center gap-2 rounded-full bg-emerald-600 px-3 py-1 text-xs font-bold text-white">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {artifact.guess && !artifact.revealed ? t('Your predictions were sent') : <>{t('Your Score:')}{' '}{mySubmission.score} / {mySubmission.total}</>}
            </div>
          )}
        </div>

        {role === 'teacher' && onToggleReveal && (
          <button
            type="button"
            onClick={() => onToggleReveal(!artifact.revealed)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-all ${
              artifact.revealed
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-white text-indigo-700 border border-indigo-200 hover:bg-indigo-100'
            }`}
          >
            {artifact.revealed ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
            {artifact.revealed ? t('Answers Revealed to Class') : t('Reveal Answers & Explanations')}
          </button>
        )}
      </div>

      {/* Question Cards */}
      <div className="space-y-4">
        {artifact.questions.map((q, qIdx) => {
          const stat = results?.questionStats.find((s) => s.questionId === q.id);
          const totalVotes = stat ? stat.counts.reduce((a, b) => a + b, 0) : 0;
          const studentChoice = mySubmission ? mySubmission.answers[qIdx] : selected[qIdx];

          return (
            <div
              key={q.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3"
            >
              <div className="flex items-start gap-2.5">
                <span className="flex-shrink-0 w-6 h-6 rounded-lg bg-slate-900 text-white text-xs font-bold flex items-center justify-center mt-0.5">
                  {qIdx + 1}
                </span>
                <h4 className="text-sm font-bold text-slate-900 leading-snug"><RichText text={q.prompt} /></h4>
              </div>

              <div className="grid gap-2 pl-8">
                {q.options.map((opt, oIdx) => {
                  const isChosen = studentChoice === oIdx;
                  const isCorrect = oIdx === q.correctIndex;
                  const voteCount = stat?.counts[oIdx] ?? 0;
                  const pct = totalVotes > 0 ? Math.round((voteCount / totalVotes) * 100) : 0;

                  let cardClass =
                    'border-slate-200 bg-slate-50/70 hover:border-indigo-300 hover:bg-indigo-50/40 text-slate-800';
                  if (showAnswers) {
                    if (isCorrect) {
                      cardClass = 'border-emerald-400 bg-emerald-50 text-emerald-950 font-semibold';
                    } else if (role === 'student' && isChosen && !isCorrect) {
                      cardClass = 'border-rose-300 bg-rose-50 text-rose-900';
                    }
                  } else if (isChosen) {
                    cardClass = 'border-indigo-600 bg-indigo-50 text-indigo-950 font-semibold ring-2 ring-indigo-200';
                  }

                  return (
                    <button
                      key={oIdx}
                      type="button"
                      disabled={role === 'teacher' || submitted}
                      onClick={() => {
                        const next = [...selected];
                        next[qIdx] = oIdx;
                        setSelected(next);
                      }}
                      className={`relative overflow-hidden rounded-xl border px-3.5 py-2.5 text-left text-xs transition-all ${cardClass}`}
                    >
                      {role === 'teacher' && totalVotes > 0 && (
                        <div
                          style={{ width: `${pct}%` }}
                          className={`absolute inset-y-0 left-0 transition-all duration-500 ${
                            isCorrect && showAnswers ? 'bg-emerald-200/50' : 'bg-indigo-200/40'
                          }`}
                        />
                      )}
                      <div className="relative flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex w-5 h-5 items-center justify-center rounded-md bg-white border border-slate-200 text-[11px] font-bold text-slate-700">
                            {String.fromCharCode(65 + oIdx)}
                          </span>
                          <span><RichText text={opt} /></span>
                        </div>
                        <div className="flex items-center gap-2">
                          {role === 'teacher' && totalVotes > 0 && (
                            <span className="text-[11px] font-bold text-slate-600">
                              {voteCount} ({pct}%)
                            </span>
                          )}
                          {showAnswers && isCorrect && (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                          )}
                          {role === 'student' && showAnswers && isChosen && !isCorrect && (
                            <XCircle className="w-4 h-4 text-rose-500 flex-shrink-0" />
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {showAnswers && (
                <div className="ml-8 rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2 text-xs text-slate-700">
                  <span className="font-bold text-slate-900">{t('Explanation:')}{' '}</span>
                  <RichText text={q.explanation} />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {role === 'student' && !submitted && onSubmitQuiz && (
        <div className="flex justify-end pt-2">
          <button
            type="button"
            disabled={!allAnswered}
            onClick={() => onSubmitQuiz(selected)}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white shadow-md hover:bg-indigo-700 disabled:opacity-45 disabled:cursor-not-allowed transition-all"
          >
            <Send className="w-4 h-4" />
            {t('Submit Answers')}
          </button>
        </div>
      )}
    </div>
  );
};
