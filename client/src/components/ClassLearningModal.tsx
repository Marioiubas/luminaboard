import React, { useEffect, useMemo, useState } from 'react';
import { Brain, GraduationCap, Loader2, Sparkles, TrendingUp, Users, X, Zap } from 'lucide-react';
import type { ClassLearningReport, MasteryLevel, TeachingMoveKind } from '@shared/learning/mastery';
import { teacherHeaders } from '../utils/aiSettingsStorage';
import { t, tn } from '../i18n';
import { Dialog } from './Dialog';
import { ClassChecks } from './exam/ClassChecks';

interface ClassLearningModalProps {
  roomCode: string;
  /** The class's subject, chosen already for a new test. */
  subject?: string;
  onClose: () => void;
  /** Start a quick check on a topic (goes through Lumina's usual quiz flow). */
  onQuickCheck: (topic: string) => void;
}

const LEVEL_STYLE: Record<MasteryLevel, string> = {
  struggling: 'bg-rose-500',
  developing: 'bg-amber-400',
  secure: 'bg-emerald-500',
  unknown: 'bg-slate-300',
};

const levelLabel = (l: MasteryLevel) =>
  ({
    struggling: t('Struggling'),
    developing: t('Getting there'),
    secure: t('Secure'),
    unknown: t('Not enough evidence'),
  })[l];

const moveLabel = (k: TeachingMoveKind) =>
  ({
    prerequisite: t('Fix the foundation'),
    reteach: t('Re-teach'),
    small_group: t('Small group'),
    practice: t('Practice'),
    stretch: t('Move on'),
  })[k];

const pct = (v: number) => `${Math.round(v * 100)}%`;

export const ClassLearningModal: React.FC<ClassLearningModalProps> = ({ roomCode, subject, onClose, onQuickCheck }) => {
  const [report, setReport] = useState<ClassLearningReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [student, setStudent] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch(`/api/rooms/${encodeURIComponent(roomCode)}/learning`, { headers: teacherHeaders(roomCode) })
      .then(async (r) => {
        const data = (await r.json().catch(() => ({}))) as { report?: ClassLearningReport; error?: string };
        if (!alive) return;
        if (!r.ok || !data.report) setError(data.error || t('Could not load the class picture.'));
        else setReport(data.report);
      })
      .catch(() => alive && setError(t('Could not load the class picture.')))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [roomCode]);

  /** Says that two entries are one student, or takes it back; the picture comes back worked out again. */
  const setSame = async (studentId: string, into: string | null, show: string) => {
    setJoining(true);
    setError('');
    try {
      const r = await fetch(`/api/rooms/${encodeURIComponent(roomCode)}/students/same`, {
        method: 'POST',
        headers: teacherHeaders(roomCode, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ studentId, into }),
      });
      const data = (await r.json().catch(() => ({}))) as { report?: ClassLearningReport };
      if (!r.ok || !data.report) throw new Error('same');
      setReport(data.report);
      setStudent(data.report.students.find((s) => s.id === show)?.student ?? null);
    } catch {
      setError(t('Could not change this. Please try again.'));
    } finally {
      setJoining(false);
    }
  };

  const known = useMemo(() => report?.concepts.filter((c) => c.level !== 'unknown') ?? [], [report]);
  const picked = report?.students.find((s) => s.student === student) ?? null;

  return (
    <Dialog onClose={onClose} className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/40 p-4" label={t('Class learning')}>
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl" data-testid="class-learning">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
              <Brain className="h-5 w-5 text-violet-600" /> {t('Class learning')}
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">{t('From quiz answers, homework and confusion signals across this course’s lessons.')}</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label={t('Close')}>
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {loading && (
            <div className="flex items-center gap-2 py-10 text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" /> {t('Loading…')}
            </div>
          )}
          {!loading && error && <p className={`${report ? 'pb-3' : 'py-6'} text-sm text-rose-600`}>{error}</p>}
          <section className="pb-6" data-testid="before-after">
            <h3 className="mb-2 flex items-center gap-1.5 text-sm font-bold uppercase tracking-wider text-slate-500">
              <TrendingUp className="h-4 w-4 text-violet-500" /> {t('Did they get better?')}
            </h3>
            <ClassChecks roomCode={roomCode} subject={subject} />
          </section>
          {!loading && report && !report.evidenceCount && (
            <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600" data-testid="learning-empty">
              <GraduationCap className="mx-auto mb-2 h-8 w-8 text-slate-400" />
              {t('No evidence yet. Run a quick test or set homework, and Lumina will track what each student has mastered.')}
            </div>
          )}

          {!loading && report && report.evidenceCount > 0 && (
            <div className="space-y-6">
              <section>
                <h3 className="mb-2 flex items-center gap-1.5 text-sm font-bold uppercase tracking-wider text-slate-500">
                  <Sparkles className="h-4 w-4 text-violet-500" /> {t('What to do next')}
                </h3>
                {report.moves.length === 0 && <p className="text-sm text-slate-500">{t('Nothing urgent: the class is on track.')}</p>}
                <div className="grid gap-2 sm:grid-cols-2">
                  {report.moves.map((m) => (
                    <div key={`${m.kind}-${m.conceptId}`} className="rounded-xl border border-slate-200 p-3" data-testid="teaching-move" data-kind={m.kind}>
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-violet-600">{moveLabel(m.kind)}</div>
                      <div className="mt-0.5 font-semibold text-slate-900">{m.title}</div>
                      <p className="mt-1 text-sm text-slate-600">{m.reason}</p>
                      {m.students.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {m.students.slice(0, 8).map((s) => (
                            <span key={s} className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
                              {s}
                            </span>
                          ))}
                        </div>
                      )}
                      {m.kind !== 'stretch' && (
                      <button
                        type="button"
                        onClick={() => onQuickCheck(m.topic)}
                        className="mt-2 inline-flex items-center gap-1 rounded-lg bg-violet-50 px-2 py-1 text-xs font-semibold text-violet-700 hover:bg-violet-100"
                        data-testid="move-quick-check"
                      >
                        <Zap className="h-3.5 w-3.5" /> {t('Quick check on this')}
                      </button>
                      )}
                    </div>
                  ))}
                </div>
              </section>

              <section>
                <h3 className="mb-2 text-sm font-bold uppercase tracking-wider text-slate-500">{t('Concepts')}</h3>
                <div className="space-y-1.5">
                  {known.map((c) => (
                    <div key={c.conceptId} className="flex items-center gap-3 text-sm" data-testid="concept-row" data-level={c.level}>
                      <div className="w-44 shrink-0 truncate font-medium text-slate-800" title={c.name}>
                        {c.name}
                      </div>
                      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                        <div className={`h-full ${LEVEL_STYLE[c.level]}`} style={{ width: pct(c.mastery) }} />
                      </div>
                      <div className="w-12 text-right tabular-nums text-slate-600">{pct(c.mastery)}</div>
                      <div className="hidden w-28 truncate text-xs text-slate-500 sm:block">
                        {c.struggling.length ? tn(c.struggling.length, '1 struggling', '{n} struggling') : levelLabel(c.level)}
                      </div>
                    </div>
                  ))}
                  {!known.length && <p className="text-sm text-slate-500">{t('Not enough evidence yet for any concept.')}</p>}
                </div>
              </section>

              {report.students.length > 0 && (
                <section>
                  <h3 className="mb-2 flex items-center gap-1.5 text-sm font-bold uppercase tracking-wider text-slate-500">
                    <Users className="h-4 w-4" /> {t('Students')}
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {report.students.map((s) => (
                      <button
                        key={s.student}
                        type="button"
                        onClick={() => setStudent(s.student === student ? null : s.student)}
                        className={`rounded-full border px-2.5 py-1 text-xs font-medium ${s.student === student ? 'border-violet-500 bg-violet-50 text-violet-700' : 'border-slate-200 text-slate-700 hover:bg-slate-50'}`}
                        data-testid="learning-student"
                      >
                        {s.student} {s.overall !== null ? `· ${pct(s.overall)}` : ''}
                      </button>
                    ))}
                  </div>
                  {picked && (
                    <div className="mt-3 rounded-xl bg-slate-50 p-3" data-testid="student-mastery">
                      <div className="mb-1.5 text-sm font-semibold text-slate-800">{picked.student}</div>
                      {picked.concepts.map((c) => (
                        <div key={c.conceptId} className="flex items-center gap-2 text-xs text-slate-700">
                          <span className={`h-2 w-2 shrink-0 rounded-full ${LEVEL_STYLE[c.level]}`} />
                          <span className="flex-1 truncate">{c.name}</span>
                          <span className="tabular-nums">{c.level === 'unknown' ? '—' : pct(c.mastery)}</span>
                        </div>
                      ))}
                      {picked.id && (
                        <div className="mt-2 space-y-1.5 border-t border-slate-200 pt-2 text-xs text-slate-600">
                          {picked.includes?.map((x) => (
                            <div key={x.id} className="flex items-center gap-2" data-testid="same-student">
                              <span className="flex-1 truncate">{t('Also counted here: {name}', { name: x.name })}</span>
                              <button type="button" disabled={joining} onClick={() => void setSame(x.id, null, picked.id as string)} className="font-semibold text-violet-700 hover:underline disabled:opacity-50">
                                {t('Separate')}
                              </button>
                            </div>
                          ))}
                          {report.students.some((s) => s.id && s.id !== picked.id) && (
                            <label className="flex flex-wrap items-center gap-2">
                              {t('Same student as')}
                              <select
                                value=""
                                disabled={joining}
                                onChange={(e) => e.target.value && void setSame(picked.id as string, e.target.value, e.target.value)}
                                className="h-7 min-w-0 rounded-md border border-slate-300 bg-white px-1.5"
                                data-testid="same-student-as"
                              >
                                <option value="">{t('Choose a student')}</option>
                                {report.students.filter((s) => s.id && s.id !== picked.id).map((s) => (
                                  <option key={s.id} value={s.id}>
                                    {s.student}
                                  </option>
                                ))}
                              </select>
                            </label>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </section>
              )}
              <p className="text-xs text-slate-400">{t('Based on {n} answers and signals. Older evidence counts less.', { n: report.evidenceCount })}</p>
            </div>
          )}
        </div>
      </div>
    </Dialog>
  );
};
