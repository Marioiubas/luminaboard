import React, { useEffect, useMemo, useState } from 'react';
import { renderRichMathText } from '../utils/richMath';
import { HomeworkAssignment, HomeworkSubmission } from '@shared/types';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  BookOpen,
  CheckCircle2,
  HelpCircle,
  Loader2,
  Send,
  XCircle,
} from 'lucide-react';
import { t } from '../i18n';
import { markReason } from '../utils/markReason';
import { settled } from '../utils/saved';
import { studentProfile } from '../utils/studentProfiles';
import { FromPhoto } from './photo/FromPhoto';
import { StudentIdentity } from './StudentIdentity';
import { notOk, said } from '../utils/said';

interface PublicHomeworkPageProps {
  homeworkId: string;
  /** From the teacher's share link. */
  shareToken?: string;
  onBackHome: () => void;
}

export const PublicHomeworkPage: React.FC<PublicHomeworkPageProps> = ({
  homeworkId,
  shareToken,
  onBackHome,
}) => {
  const [homework, setHomework] = useState<HomeworkAssignment | null>(null);
  const [linkedRecapId, setLinkedRecapId] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(`luminaboard:recap-for-hw:${homeworkId}`);
    } catch {
      return null;
    }
  });
  const [studentName, setStudentName] = useState(
    () => localStorage.getItem('luminaboard:student-name') || ''
  );
  const [answers, setAnswers] = useState<Record<string, string | number>>({});
  const [openHints, setOpenHints] = useState<Record<string, boolean>>({});
  const [submission, setSubmission] = useState<HomeworkSubmission | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [copying, setCopying] = useState(false);
  const [confirmIncomplete, setConfirmIncomplete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/homework/${encodeURIComponent(homeworkId)}${shareToken ? `?s=${encodeURIComponent(shareToken)}` : ''}`)
      .then(async (res) => {
        if (!res.ok) throw new Error(notOk(res.status, t('Homework assignment not found.')));
        return res.json();
      })
      .then((data) => {
        const hw = data.homework as HomeworkAssignment;
        setHomework(hw);
        // The recap shared with the same link, when there is one.
        if (typeof data.recapId === 'string' && data.recapId) setLinkedRecapId(data.recapId);
      })
      .catch((err) => setError(said(err, t('Unable to load homework.'))));
  }, [homeworkId, shareToken]);

  const answeredCount = useMemo(() => {
    if (!homework) return 0;
    return homework.questions.filter((q) => {
      const val = answers[q.id];
      if (q.type === 'mcq') return typeof val === 'number';
      return typeof val === 'string' && val.trim().length > 0;
    }).length;
  }, [homework, answers]);

  const totalQuestions = homework?.questions.length || 0;
  const progressPct = totalQuestions > 0 ? Math.round((answeredCount / totalQuestions) * 100) : 0;

  /** Handed in, but the copy that outlives the server is late: when the server stops first, the answers go again by themselves. */
  const makeSure = async (first: string, id: string, send: (again: string) => Promise<Response>) => {
    setCopying(true);
    let receipt: string | undefined = first, last = id;
    while (receipt) {
      if ((await settled(receipt)) === 'safe') break;
      for (let n = 0; ; n++) {
        const res = await send(last).catch(() => null);
        const data = res?.ok ? await res.json().catch(() => null) : null;
        if (data?.submission) {
          last = data.submission.id;
          setSubmission(data.submission);
          receipt = data.receipt;
          break;
        }
        // The homework is gone: there is nowhere to send them.
        if (res && res.status >= 400 && res.status < 500 && res.status !== 429) return void setCopying(false);
        await new Promise((go) => { window.setTimeout(go, Math.min(20_000, 1500 * 2 ** n) * (0.5 + Math.random())); });
      }
    }
    setCopying(false);
  };

  const submitAnswers = async () => {
    if (!homework || !studentName.trim()) {
      setError(t('Please enter your name before submitting.'));
      return;
    }
    setSubmitting(true);
    setConfirmIncomplete(false);
    setError(null);
    try {
      localStorage.setItem('luminaboard:student-name', studentName.trim());
      const send = (again?: string) => fetch(`/api/homework/${homework.id}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentName: studentName.trim(), studentKey: studentProfile(studentName).code, answers, shareToken, ...(again ? { again } : {}) }),
      });
      const res = await send();
      // A server that is just starting answers with a page, not with data.
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.submission) throw new Error(data.error || t('Failed to submit homework.'));
      setSubmission(data.submission);
      // Handed in: the answer key arrives now, for the student's own review.
      if (Array.isArray(data.answerKey)) setHomework((hw) => (hw ? { ...hw, questions: data.answerKey } : hw));
      if (data.receipt) void makeSure(data.receipt, data.submission.id, send);
    } catch (err) {
      setError(err instanceof TypeError ? t('No connection. Your answers are still on this page. Try again in a moment.') : said(err, t('Submission error.')));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!homework || !studentName.trim()) {
      setError(t('Please enter your name before submitting.'));
      return;
    }
    if (answeredCount < totalQuestions && !confirmIncomplete) {
      setConfirmIncomplete(true);
      return;
    }
    await submitAnswers();
  };

  const handleOpenRecap = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!linkedRecapId) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const targetUrl = `/?view=recap&id=${encodeURIComponent(linkedRecapId)}${shareToken ? `&s=${encodeURIComponent(shareToken)}` : ''}`;
    window.history.pushState({}, '', targetUrl);
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  if (error && !homework) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-6 text-center space-y-4 shadow-modal">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-600">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <h1 className="text-base font-semibold text-slate-900">{t('Assignment Unavailable')}</h1>
            <p className="text-sm text-slate-600">{error}</p>
          </div>
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex h-9 items-center justify-center rounded-lg bg-indigo-600 px-5 text-xs font-semibold text-white transition hover:bg-indigo-700"
          >
            {t('Back to LuminaBoard')}
          </button>
        </div>
      </div>
    );
  }

  if (!homework) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3.5 text-sm font-semibold text-slate-800 shadow-surface">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-700" />
          <span>{t('Loading practice assignment...')}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900">
      <div className="mx-auto max-w-3xl space-y-5">
        {/* Top Navigation Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 shadow-surface transition hover:bg-slate-100"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{t('Back to LuminaBoard')}</span>
          </button>

          {linkedRecapId && (
            <a
              href={`/?view=recap&id=${encodeURIComponent(linkedRecapId)}${shareToken ? `&s=${encodeURIComponent(shareToken)}` : ''}`}
              onClick={handleOpenRecap}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
            >
              <BookOpen className="h-4 w-4" />
              <span>{t('View Session Recap')}</span>
            </a>
          )}
        </div>

        {/* Main Academic Assignment Card */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-surface">
          <div className="border-b border-slate-200 bg-gradient-to-br from-emerald-50/70 via-white to-slate-50 px-6 py-6">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
              <span>{t('Targeted Post-Class Practice')}</span>
              <span className="text-slate-400">&bull;</span>
              <span className="font-mono tabular-nums text-slate-600">
                {t('Room')}{' '}{homework.roomCode}
              </span>
            </div>
            <h1 className="mt-1.5 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              {homework.title}
            </h1>
            {homework.focusTopics.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {homework.focusTopics.map((topic) => (
                  <span
                    key={topic}
                    className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700"
                  >
                    {topic}
                  </span>
                ))}
              </div>
            )}

            {/* Live Progress Bar */}
            {!submission && totalQuestions > 0 && (
              <div className="mt-4 space-y-1.5">
                <div className="flex items-center justify-between text-xs font-medium text-slate-600">
                  <span>{t('Progress')}</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-800">
                    {answeredCount} / {totalQuestions}{' '}{t('answered (')}{progressPct}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-emerald-700 transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="p-6">
            {submission && copying && (
              <p role="status" data-copying className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">{t('Your answers have reached the server, but their safe copy is not ready yet. Keep this page open until this message goes away.')}</p>
            )}
            {submission && (
              <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-emerald-700 border border-emerald-200 shadow-surface">
                    <Award className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-emerald-950">
                      {t('Submitted by')}{' '}{submission.studentName}
                    </div>
                    <div className="text-xs text-emerald-800">
                      {submission.total > 0
                        ? t('Your score has been recorded for your teacher. Review feedback below.')
                        : t('Your answers were sent to your teacher, who will mark them.')}
                    </div>
                  </div>
                </div>
                {submission.total > 0 && (
                  <div className="rounded-xl bg-emerald-700 px-4 py-2 font-mono text-lg font-bold tabular-nums text-white shadow-surface">
                    {submission.score} / {submission.total}
                  </div>
                )}
              </div>
            )}

            {error && (
              <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
                {error}
              </div>
            )}

            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
              <div>
                <label
                  htmlFor="homework-student-name"
                  className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-500"
                >
                  {t('Your Full Name')}
                </label>
                <input
                  id="homework-student-name"
                  required
                  disabled={Boolean(submission)}
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  placeholder={t('Enter your full name')}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 text-sm text-slate-900 placeholder-slate-500 outline-none transition focus:border-indigo-600 focus:bg-white focus:ring-2 focus:ring-indigo-600/15 disabled:opacity-60"
                />
                {!submission && <StudentIdentity name={studentName} />}
              </div>

              {homework.questions.map((q, idx) => {
                const userAns = answers[q.id];
                const isMcqCorrect =
                  submission && q.type === 'mcq' && Number(userAns) === q.correctIndex;
                return (
                  <div
                    key={q.id}
                    className="rounded-xl border border-slate-200 bg-white p-5 shadow-surface"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold tabular-nums text-indigo-700">
                            {t('Question')}{' '}{idx + 1}
                          </span>
                          <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                            {q.topic}
                          </span>
                        </div>
                        <p className="text-sm font-semibold leading-relaxed text-slate-900">
                          {renderRichMathText(q.prompt)}
                        </p>
                      </div>
                      {q.hint && (
                        <button
                          type="button"
                          onClick={() =>
                            setOpenHints((prev) => ({ ...prev, [q.id]: !prev[q.id] }))
                          }
                          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 text-xs font-semibold text-amber-800 transition hover:bg-amber-100"
                        >
                          <HelpCircle className="h-3.5 w-3.5" />
                          <span>{openHints[q.id] ? t('Hide Hint') : t('Hint')}</span>
                        </button>
                      )}
                    </div>

                    {openHints[q.id] && q.hint && (
                      <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900">
                        <strong className="font-semibold">{t('Hint:')}</strong> {renderRichMathText(q.hint)}
                      </div>
                    )}

                    {q.type === 'mcq' && q.options ? (
                      <div className="mt-3.5 space-y-2">
                        {q.options.map((opt, optIdx) => {
                          const selected = typeof userAns === 'number' && userAns === optIdx;
                          const showCorrect = submission && optIdx === q.correctIndex;
                          const showWrong =
                            submission && selected && optIdx !== q.correctIndex;
                          return (
                            <label
                              key={optIdx}
                              className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-[13px] transition ${
                                showCorrect
                                  ? 'border-emerald-600 bg-emerald-50 text-emerald-950 font-medium'
                                  : showWrong
                                  ? 'border-rose-500 bg-rose-50 text-rose-950 font-medium'
                                  : selected
                                  ? 'border-indigo-600 bg-indigo-50 text-slate-900 font-medium ring-1 ring-indigo-600/20'
                                  : 'border-slate-200 bg-slate-50/50 text-slate-800 hover:border-indigo-300 hover:bg-white'
                              }`}
                            >
                              <input
                                type="radio"
                                name={q.id}
                                disabled={Boolean(submission)}
                                checked={selected}
                                onChange={() => {
                                  setConfirmIncomplete(false);
                                  setAnswers((prev) => ({ ...prev, [q.id]: optIdx }));
                                }}
                                className="h-4 w-4 accent-indigo-600"
                              />
                              <span className="flex-1 leading-snug">{renderRichMathText(opt)}</span>
                              {showCorrect && (
                                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                              )}
                              {showWrong && (
                                <XCircle className="h-4 w-4 shrink-0 text-rose-600" />
                              )}
                            </label>
                          );
                        })}
                        {submission && !isMcqCorrect && q.sampleAnswer && (
                          <div className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                            <strong className="font-semibold">{t('Correct answer:')}</strong>{' '}
                            {renderRichMathText(q.sampleAnswer)}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="mt-3.5 space-y-2">
                        <textarea
                          rows={3}
                          disabled={Boolean(submission)}
                          value={typeof userAns === 'string' ? userAns : ''}
                          onChange={(e) => {
                            setConfirmIncomplete(false);
                            setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }));
                          }}
                          placeholder={t('Write your clear explanation or worked steps...')}
                          className="w-full rounded-lg border border-slate-300 bg-slate-50 p-3 text-[13px] text-slate-900 placeholder-slate-500 outline-none transition focus:border-indigo-600 focus:bg-white focus:ring-2 focus:ring-indigo-600/15 disabled:opacity-60"
                        />
                        <FromPhoto id={q.id} of={{ homework: homework.id, shareToken }} disabled={Boolean(submission)} value={typeof userAns === 'string' ? userAns : ''} onText={(text) => { setConfirmIncomplete(false); setAnswers((prev) => ({ ...prev, [q.id]: text })); }} />
                        {submission?.marks?.[q.id] && (() => {
                          const m = submission.marks[q.id];
                          const full = m.points >= m.max;
                          return (
                            <div
                              data-testid="hw-mark"
                              className={`rounded-lg border px-3 py-2 text-xs leading-relaxed ${
                                m.review
                                  ? 'border-amber-200 bg-amber-50 text-amber-900'
                                  : full
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                                  : m.points > 0
                                  ? 'border-amber-200 bg-amber-50 text-amber-900'
                                  : 'border-rose-200 bg-rose-50 text-rose-900'
                              }`}
                            >
                              <strong className="font-semibold tabular-nums">
                                {m.review ? t('To mark') : `${m.points} / ${m.max}`}
                              </strong>
                              {m.reason && <span>{' · '}{markReason(m.reason)}</span>}
                              {m.missed && m.missed.length > 0 && (
                                <span>
                                  {' · '}{t('Still missing:')}{' '}{m.missed.join('; ')}
                                </span>
                              )}
                            </div>
                          );
                        })()}
                        {submission && (q.answer || q.sampleAnswer) && (
                          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs leading-relaxed text-emerald-900">
                            <strong className="font-semibold">{t('Model Guidance:')}</strong>{' '}
                            {renderRichMathText(q.answer && q.answer !== q.sampleAnswer ? `${q.answer}${q.sampleAnswer ? ` — ${q.sampleAnswer}` : ''}` : q.sampleAnswer)}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {!submission && confirmIncomplete && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                  <div className="flex items-center gap-2 font-medium">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
                    <span>
                      {totalQuestions - answeredCount === 1
                        ? t('One question has no answer. Submit anyway?')
                        : t('{n} questions have no answer. Submit anyway?', { n: totalQuestions - answeredCount })}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmIncomplete(false)}
                      className="inline-flex h-8 items-center rounded-lg border border-amber-300 bg-white px-3 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                    >
                      {t('Keep Working')}
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void submitAnswers()}
                      className="inline-flex h-8 items-center rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                    >
                      {t('Submit Anyway')}
                    </button>
                  </div>
                </div>
              )}

              {!submission && (
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-5 text-sm font-semibold text-white shadow-surface transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  <span>{t('Submit Practice & See Instant Score')}</span>
                </button>
              )}
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
