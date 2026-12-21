import React, { useEffect, useState } from 'react';
import {
  AISettings,
  HomeworkAssignment,
  HomeworkSubmission,
  RoomState,
  SessionRecap,
} from '@shared/types';
import { loadAISettings, teacherHeaders } from '../utils/aiSettingsStorage';
import {
  Award,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import { t, tx } from '../i18n';

interface RecapHomeworkModalProps {
  isOpen: boolean;
  room: RoomState;
  aiSettings?: AISettings;
  onClose: () => void;
}

export const RecapHomeworkModal: React.FC<RecapHomeworkModalProps> = ({
  isOpen,
  room,
  aiSettings,
  onClose,
}) => {
  const [recap, setRecap] = useState<SessionRecap | null>(null);
  const [homework, setHomework] = useState<HomeworkAssignment | null>(null);
  const [submissions, setSubmissions] = useState<HomeworkSubmission[]>([]);
  const [loading, setLoading] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sharingBusy, setSharingBusy] = useState(false);

  const settings = aiSettings || loadAISettings();

  const loadExisting = async () => {
    try {
      const res = await fetch(`/api/recaps?roomCode=${encodeURIComponent(room.code)}`, { headers: teacherHeaders(room.code) });
      if (!res.ok) return;
      const data = await res.json();
      const latest = (data.recaps || [])[0] as SessionRecap | undefined;
      if (latest) {
        setRecap(latest);
        if (latest.homeworkId) {
          const hwRes = await fetch(`/api/homework/${latest.homeworkId}`, { headers: teacherHeaders(room.code) });
          if (hwRes.ok) {
            const hwData = await hwRes.json();
            setHomework(hwData.homework || null);
            setSubmissions(hwData.submissions || []);
          }
        }
      }
    } catch {
      // ignore initial fetch errors
    }
  };

  useEffect(() => {
    if (isOpen) {
      void loadExisting();
    }
  }, [isOpen, room.code]);

  if (!isOpen) return null;

  const generateNew = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/rooms/${room.code}/recap`, {
        method: 'POST',
        headers: teacherHeaders(room.code, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          provider: settings.provider,
          geminiKey: settings.geminiKey,
          geminiModel: settings.geminiModel,
          anthropicKey: settings.anthropicKey,
          anthropicModel: settings.anthropicModel,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t('Failed to generate recap.'));
      setRecap(data.recap);
      setHomework(data.homework);
      setSubmissions([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Recap generation failed.'));
    } finally {
      setLoading(false);
    }
  };

  const copyUrl = async (key: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // ignore
    }
  };

  // Links work only while the recap is shared: they carry its share token.
  const shareQs = recap?.shareToken ? `&s=${encodeURIComponent(recap.shareToken)}` : '';
  const recapUrl = recap ? `${window.location.origin}/?view=recap&id=${recap.id}${shareQs}` : '';
  const hwUrl = recap?.homeworkId
    ? `${window.location.origin}/?view=homework&id=${recap.homeworkId}${shareQs}`
    : '';

  const setSharing = async (enabled: boolean) => {
    if (!recap) return;
    setSharingBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/recaps/${encodeURIComponent(recap.id)}/share`, {
        method: 'POST',
        headers: teacherHeaders(room.code, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ enabled }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t('Could not change sharing.'));
      setRecap(data.recap as SessionRecap);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Could not change sharing.'));
    } finally {
      setSharingBusy(false);
    }
  };

  /** Exports are teacher-only, so they are fetched with the teacher's token and saved from memory. */
  const downloadExport = async (kind: 'anki' | 'csv' | 'moodle') => {
    setError(null);
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(room.code)}/export-${kind}`, { headers: teacherHeaders(room.code) });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || t('Download failed.'));
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download =
        kind === 'anki' ? `${room.code}-flashcards.tsv` : kind === 'moodle' ? `${room.code}-moodle.xml` : `${room.code}-gradebook.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Download failed.'));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-modal">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700">
              <Award className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {t('Parent Recap & AI Homework')}
              </h2>
              <p className="text-xs text-slate-600">
                {t('Shareable session report, auto-graded targeted practice, Anki deck & CSV gradebook.')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
            aria-label={t('Close recap modal')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Action Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <button
              type="button"
              disabled={loading}
              onClick={() => void generateNew()}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-emerald-700 px-4 text-xs font-semibold text-white shadow-surface transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              <span>
                {recap ? t('Regenerate Recap & Homework') : t('Generate Parent Recap & AI Homework')}
              </span>
            </button>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => void downloadExport('anki')}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
              >
                <Download className="h-3.5 w-3.5 text-indigo-600" />
                <span>{t('Anki (.tsv)')}</span>
              </button>

              <button
                type="button"
                onClick={() => void downloadExport('csv')}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
                <span>{t('Gradebook (.csv)')}</span>
              </button>

              <button
                type="button"
                data-testid="export-moodle"
                title={t('Quizzes and homework as a Moodle question bank (also imports into other LMSs that read Moodle XML).')}
                onClick={() => void downloadExport('moodle')}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
              >
                <Download className="h-3.5 w-3.5 text-amber-600" />
                <span>{t('Moodle (.xml)')}</span>
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          {recap ? (
            <div className="space-y-4">
              {/* Sharing: private until the teacher makes a link, which can be stopped again. */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3" data-testid="recap-sharing">
                <div className="min-w-0 text-xs text-slate-600">
                  {recap.shareToken
                    ? t('Shared by link: anyone with the link can see the recap and do the homework.')
                    : t('Private: only you can see this recap. Make a link to share it with students and parents.')}
                </div>
                <button
                  type="button"
                  disabled={sharingBusy}
                  onClick={() => void setSharing(!recap.shareToken)}
                  data-testid="recap-share-toggle"
                  className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition disabled:opacity-50 ${
                    recap.shareToken
                      ? 'border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                      : 'bg-indigo-700 text-white hover:bg-indigo-800'
                  }`}
                >
                  {sharingBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                  <span>{recap.shareToken ? t('Stop sharing') : t('Make share link')}</span>
                </button>
              </div>

              {/* Shareable Links */}
              {recap.shareToken && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-700">
                    {t('Shareable Parent / Student Recap')}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div
                      title={recapUrl}
                      className="flex h-8 min-w-0 flex-1 items-center truncate rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs text-slate-600"
                    >
                      <span className="truncate">{recapUrl}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void copyUrl('recap', recapUrl)}
                      className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                      title={t('Copy recap URL')}
                    >
                      {copiedKey === 'recap' ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-700" />
                          <span className="text-emerald-700">{t('Copied')}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>{t('Copy')}</span>
                        </>
                      )}
                    </button>
                    <a
                      href={recapUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700 transition hover:bg-indigo-100"
                      title={t('Open recap page')}
                      aria-label={t('Open recap page')}
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>

                {hwUrl && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                      {t('Targeted Homework (')}{homework?.questions.length || 0}{' '}{t('Qs)')}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div
                        title={hwUrl}
                        className="flex h-8 min-w-0 flex-1 items-center truncate rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs text-slate-600"
                      >
                        <span className="truncate">{hwUrl}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void copyUrl('hw', hwUrl)}
                        className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                        title={t('Copy homework URL')}
                      >
                        {copiedKey === 'hw' ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-700" />
                            <span className="text-emerald-700">{t('Copied')}</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>{t('Copy')}</span>
                          </>
                        )}
                      </button>
                      <a
                        href={hwUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 transition hover:bg-emerald-100"
                        title={t('Open homework page')}
                        aria-label={t('Open homework page')}
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </div>
                )}
              </div>
              )}

              {/* Session Summary */}
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-surface space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  {t('Session Summary')}{' '}
                  {recap.durationMinutes ? (
                    <span className="font-mono tabular-nums">({recap.durationMinutes}{' '}{t('min)')}</span>
                  ) : null}
                </div>
                <p className="text-sm leading-relaxed text-slate-800">{recap.summary}</p>
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                  <strong className="font-semibold">{t('Next Step:')}</strong> {recap.tutorRecommendation}
                </div>
              </div>

              {recap.examFocus.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-800">
                    {t('Exam Focus Highlights')}
                  </div>
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-amber-950">
                    {recap.examFocus.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Submissions */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800">
                    {tx('Homework Submissions {part}', { part: <span className="font-mono tabular-nums text-slate-500">
                      ({submissions.length})
                    </span> })}
                  </span>
                  <button
                    type="button"
                    onClick={() => void loadExisting()}
                    className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>{t('Refresh')}</span>
                  </button>
                </div>
                {submissions.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">
                    {t('Share the homework link above — student scores appear here as soon as they submit.')}
                  </p>
                ) : (
                  <div className="mt-2.5 space-y-1.5">
                    {submissions.map((sub) => (
                      <div
                        key={sub.id}
                        className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-surface"
                      >
                        <span className="font-semibold text-slate-900">{sub.studentName}</span>
                        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-mono font-semibold tabular-nums text-emerald-800">
                          {sub.total > 0 ? `${sub.score} / ${sub.total}` : t('To mark')}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-xs leading-relaxed text-slate-600">
              {tx('Click {generateParentRecap} to synthesize today\'s board slides, AI listener insights, confusion hotspots, and quiz analytics into shareable links.', { generateParentRecap: <strong className="text-slate-900">{t('Generate Parent Recap & AI Homework')}</strong> })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
