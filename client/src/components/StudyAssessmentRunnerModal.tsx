import React, { useEffect, useState } from 'react';
import {
  StudyAssessment,
  StudyAssessmentAttempt,
  StudyGap,
} from '@shared/types';
import { renderRichMathText } from '../utils/richMath';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  HelpCircle,
  Loader2,
  RotateCcw,
  Sparkles,
  Target,
  X,
  XCircle,
} from 'lucide-react';
import { t } from '../i18n';
import { said } from '../utils/said';

interface StudyAssessmentRunnerModalProps {
  isOpen: boolean;
  studySpaceId: string;
  assessment: StudyAssessment | null;
  onClose: () => void;
  onGraded: (payload: {
    studySpace: any;
    attempt: StudyAssessmentAttempt;
    addedGaps: StudyGap[];
    masteredGapIds: string[];
  }) => void;
  onDrillMissedTopics: (topics: string[]) => void;
  onExplainMissedTopic: (topic: string) => void;
}

export const StudyAssessmentRunnerModal: React.FC<StudyAssessmentRunnerModalProps> = ({
  isOpen,
  studySpaceId,
  assessment,
  onClose,
  onGraded,
  onDrillMissedTopics,
  onExplainMissedTopic,
}) => {
  const [answers, setAnswers] = useState<Record<string, string | number>>({});
  const [openHints, setOpenHints] = useState<Record<string, boolean>>({});
  const [activeIndex, setActiveIndex] = useState(0);
  const [startedAt, setStartedAt] = useState(Date.now());
  const [remainingSec, setRemainingSec] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [savedBankIds, setSavedBankIds] = useState<Record<string, boolean>>({});
  const [result, setResult] = useState<{
    attempt: StudyAssessmentAttempt;
    addedGaps: StudyGap[];
    masteredGapIds: string[];
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !assessment) return;
    setAnswers({});
    setOpenHints({});
    setActiveIndex(0);
    setResult(null);
    setError(null);
    setStartedAt(Date.now());
    setRemainingSec(assessment.timeLimitMinutes ? assessment.timeLimitMinutes * 60 : null);
  }, [isOpen, assessment?.id]);

  useEffect(() => {
    if (!isOpen || remainingSec === null || result) return;
    const timer = window.setInterval(() => {
      setRemainingSec((prev) => (prev !== null && prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [isOpen, remainingSec !== null, Boolean(result)]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen || !assessment) return null;

  const isMockExam = assessment.mode === 'mock_exam';
  const questions = assessment.questions;
  const answeredCount = questions.filter((q) => {
    const val = answers[q.id];
    return typeof val === 'number' || (typeof val === 'string' && val.trim().length > 0);
  }).length;

  const handleSubmit = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const durationSeconds = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
      const res = await fetch(
        `/api/study-spaces/${studySpaceId}/assessments/${assessment.id}/grade`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ answers, durationSeconds }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t('Grading failed.'));
      setResult({
        attempt: data.attempt,
        addedGaps: data.addedGaps || [],
        masteredGapIds: data.masteredGapIds || [],
      });
      onGraded(data);
    } catch (err) {
      setError(said(err, t('Unable to grade submission.')));
    } finally {
      setSubmitting(false);
    }
  };

  const formatClock = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const modeLabel =
    assessment.mode === 'mock_exam'
      ? t('Timed Mock Exam')
      : assessment.mode === 'practice_test'
      ? t('Practice Test')
      : assessment.mode === 'gap_drill'
      ? 'Gap-Closing Drill'
      : t('Quick Quiz');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-3 sm:p-5 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-modal">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
              <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-indigo-700">
                {modeLabel}
              </span>
              <span className="rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 uppercase text-slate-600">
                {assessment.difficulty.replace('_', ' ')}
              </span>
              <span className="text-slate-500">{assessment.providerUsed}</span>
            </div>
            <h2 className="mt-1 text-base font-semibold text-slate-900">{assessment.title}</h2>
          </div>

          <div className="flex items-center gap-2.5">
            {remainingSec !== null && !result && (
              <span
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-xs font-bold tabular-nums ${
                  remainingSec < 120
                    ? 'border-rose-200 bg-rose-50 text-rose-700'
                    : 'border-slate-200 bg-white text-slate-800'
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                {formatClock(remainingSec)}
              </span>
            )}
            <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs font-semibold tabular-nums text-slate-700">
              {answeredCount}/{questions.length}{' '}{t('Answered')}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('Close assessment runner')}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Question Jump Strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-200 bg-white px-5 py-2">
          {questions.map((q, idx) => {
            const val = answers[q.id];
            const isAns =
              typeof val === 'number' || (typeof val === 'string' && val.trim().length > 0);
            const fb = result?.attempt.questionFeedback[q.id];
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => {
                  setActiveIndex(idx);
                  document.getElementById(`study-q-${q.id}`)?.scrollIntoView({
                    behavior: 'smooth',
                    block: 'center',
                  });
                }}
                className={`h-7 min-w-[28px] rounded-lg px-2 font-mono text-xs font-bold transition-colors ${
                  fb
                    ? fb.review
                      ? 'bg-amber-500 text-white'
                      : fb.correct
                      ? 'bg-emerald-700 text-white'
                      : 'bg-rose-600 text-white'
                    : idx === activeIndex
                    ? 'bg-indigo-600 text-white'
                    : isAns
                    ? 'border border-emerald-300 bg-emerald-50 text-emerald-800'
                    : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>

        {/* Questions + Diagnostic Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5 custom-scrollbar">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          {result && (
            <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-700 text-white">
                    <Award className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-slate-900">
                      {t('Diagnostic Complete —')}{' '}{result.attempt.score} / {result.attempt.maxScore}{' '}{t('pts (')}
                      {result.attempt.percentage}%)
                    </div>
                    <div className="text-xs text-slate-600">
                      {t('Completed in')}{' '}{formatClock(result.attempt.durationSeconds)}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {result.attempt.missedTopics.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onDrillMissedTopics(result.attempt.missedTopics)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-700"
                    >
                      <Target className="h-3.5 w-3.5" />
                      <span>{t('Drill Missed Topics (')}{result.attempt.missedTopics.length})</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setResult(null);
                      setAnswers({});
                      setStartedAt(Date.now());
                      setRemainingSec(
                        assessment.timeLimitMinutes ? assessment.timeLimitMinutes * 60 : null
                      );
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{t('Retry')}</span>
                  </button>
                </div>
              </div>

              {(result.addedGaps.length > 0 || result.masteredGapIds.length > 0) && (
                <div className="flex flex-wrap gap-2 pt-1 text-xs">
                  {result.addedGaps.map((g) => (
                    <span
                      key={g.id}
                      className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-white px-2.5 py-0.5 font-semibold text-rose-700"
                    >
                      <AlertTriangle className="h-3 w-3" />
                      {t('New Open Gap:')}{' '}{g.topic}
                    </span>
                  ))}
                  {result.masteredGapIds.length > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-white px-2.5 py-0.5 font-semibold text-emerald-800">
                      <CheckCircle2 className="h-3 w-3" />
                      {result.masteredGapIds.length}{' '}{t('Gap(s) Mastered!')}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {questions.map((q, idx) => {
            const userAns = answers[q.id];
            const fb = result?.attempt.questionFeedback[q.id];
            return (
              <div
                key={q.id}
                id={`study-q-${q.id}`}
                onClick={() => setActiveIndex(idx)}
                className={`space-y-3 rounded-xl border p-4 transition-colors ${
                  fb
                    ? fb.review
                      ? 'border-amber-200 bg-amber-50/30'
                      : fb.correct
                      ? 'border-emerald-200 bg-emerald-50/30'
                      : 'border-rose-200 bg-rose-50/30'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                      <span className="text-indigo-600">
                        {t('Question')}{' '}{idx + 1} of {questions.length}
                      </span>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-700">
                        {q.topic}
                      </span>
                      <span className="font-mono text-slate-500">{q.points}{' '}{t('pts')}</span>
                    </div>
                    <div className="text-sm font-medium leading-relaxed text-slate-900">
                      {renderRichMathText(q.prompt)}
                    </div>
                  </div>

                  {!isMockExam && q.hint && !result && (
                    <button
                      type="button"
                      onClick={() => setOpenHints((prev) => ({ ...prev, [q.id]: !prev[q.id] }))}
                      className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                    >
                      <HelpCircle className="h-3.5 w-3.5" />
                      <span>{t('Hint')}</span>
                    </button>
                  )}
                </div>

                {openHints[q.id] && q.hint && !result && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    <strong>{t('Hint:')}</strong> {renderRichMathText(q.hint)}
                  </div>
                )}

                {q.type !== 'short' && q.options ? (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {q.options.map((opt, optIdx) => {
                      const selected = Number(userAns) === optIdx && userAns !== undefined;
                      const showCorrect = Boolean(result) && optIdx === q.correctIndex;
                      const showWrong = Boolean(result) && selected && optIdx !== q.correctIndex;
                      return (
                        <label
                          key={optIdx}
                          className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-xs transition-colors ${
                            showCorrect
                              ? 'border-emerald-400 bg-emerald-50 font-semibold text-emerald-900'
                              : showWrong
                              ? 'border-rose-400 bg-rose-50 text-rose-900'
                              : selected
                              ? 'border-indigo-600 bg-indigo-50/70 font-semibold text-indigo-950'
                              : 'border-slate-200 bg-slate-50/60 text-slate-800 hover:bg-slate-100'
                          }`}
                        >
                          <input
                            type="radio"
                            name={`q-${q.id}`}
                            disabled={Boolean(result)}
                            checked={selected}
                            onChange={() => setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                            className="h-4 w-4 accent-indigo-600"
                          />
                          <span className="flex-1">{renderRichMathText(opt)}</span>
                          {showCorrect && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />}
                          {showWrong && <XCircle className="h-4 w-4 shrink-0 text-rose-600" />}
                        </label>
                      );
                    })}
                  </div>
                ) : (
                  <textarea
                    rows={3}
                    disabled={Boolean(result)}
                    value={typeof userAns === 'string' ? userAns : ''}
                    onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                    placeholder={t('Write out your reasoning, steps, and final expression...')}
                    className="w-full rounded-lg border border-slate-300 bg-white p-3 text-xs text-slate-900 focus:border-indigo-600 focus:outline-none disabled:bg-slate-50"
                  />
                )}

                {fb && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
                    <div className="flex-1 text-slate-700">{renderRichMathText(fb.feedback)}</div>
                    {!fb.correct && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={Boolean(savedBankIds[q.id])}
                          onClick={async () => {
                            await fetch('/api/question-bank', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({
                                subject: assessment.title,
                                topic: q.topic,
                                prompt: q.prompt,
                                type: q.type,
                                options: q.options,
                                correctIndex: q.correctIndex,
                                sampleAnswer: q.sampleAnswer,
                                explanation: q.explanation,
                                sourceKind: 'study_gap',
                              }),
                            });
                            setSavedBankIds((prev) => ({ ...prev, [q.id]: true }));
                          }}
                          className={`inline-flex h-7 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold ${
                            savedBankIds[q.id]
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <span>{savedBankIds[q.id] ? t('Saved ✓') : t('Save to Bank')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onExplainMissedTopic(q.topic)}
                          className="inline-flex h-7 items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100"
                        >
                          <Sparkles className="h-3 w-3" />
                          <span>{t('Explain Concept')}</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Sticky Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <span className="text-xs text-slate-600">
            {result
              ? t('Diagnostic recorded under {title}.', { title: assessment.title })
              : isMockExam
              ? t('Timed Mock Exam mode — hints stay locked until you submit.')
              : t('Missed concepts automatically become Open Knowledge Gaps so you can drill them next.')}
          </span>
          {!result && (
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleSubmit()}
              className="inline-flex h-9 items-center gap-2 rounded-xl bg-emerald-700 px-5 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              <span>{submitting ? t('Grading...') : t('Submit & Grade Diagnostic')}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
