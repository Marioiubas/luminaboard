import React, { useEffect, useState } from 'react';
import { teacherHeaders } from '../utils/aiSettingsStorage';
import { ClassDigestReport } from '@shared/types';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Download,
  Flame,
  Loader2,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { t } from '../i18n';
import { Dialog } from './Dialog';

interface InsightsDigestModalProps {
  roomCode: string;
  onClose: () => void;
}

export const InsightsDigestModal: React.FC<InsightsDigestModalProps> = ({ roomCode, onClose }) => {
  const [digest, setDigest] = useState<ClassDigestReport | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/rooms/${encodeURIComponent(roomCode)}/digest`, { headers: teacherHeaders(roomCode) })
      .then((r) => r.json())
      .then((data: { digest?: ClassDigestReport }) => {
        if (data.digest) setDigest(data.digest);
      })
      .finally(() => setLoading(false));
  }, [roomCode]);

  const downloadDigestMd = () => {
    if (!digest) return;
    const lines = [
      `# Class Insights Digest — ${digest.title}`,
      `**Subject:** ${digest.subject} | **Room:** ${digest.roomCode}`,
      '',
      '## Key Metrics',
      `- Students Joined: ${digest.metrics.studentsJoined}`,
      `- Quiz Responses: ${digest.metrics.quizParticipation} (Avg Accuracy: ${
        digest.metrics.averageQuizAccuracyPct !== null ? `${digest.metrics.averageQuizAccuracyPct}%` : 'N/A'
      })`,
      `- Confusion Pins: ${digest.metrics.totalConfusionPins} (${digest.metrics.resolvedConfusionPins} clarified)`,
      `- Q&A: ${digest.metrics.answeredQuestions} answered / ${digest.metrics.openQuestions} open`,
      '',
      '## Recommended Next-Class Warm-Ups',
      ...digest.nextClassWarmups.map((w) => `- ${w}`),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${digest.roomCode}-class-insights.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Dialog onClose={onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-3 sm:p-6">
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-3xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="relative flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 py-4 pl-6 pr-16">
          <div className="flex min-w-0 flex-1 basis-72 items-center gap-3">
            <span className="p-2.5 rounded-2xl bg-indigo-600 text-white">
              <BarChart3 className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">{t('End-of-Class Teacher Insights Digest')}</h3>
              <p className="text-xs text-slate-500">
                {t('Synthesizing quizzes, confusion heatmap, Q&A, and Classroom AI Listener')}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {digest && (
              <button
                type="button"
                onClick={downloadDigestMd}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                <Download className="w-4 h-4" />
                {t('Export Digest (.md)')}
              </button>
            )}
            <button aria-label={t('Close')}
              type="button"
              onClick={onClose}
              className="absolute right-4 top-4 rounded-xl p-2 text-slate-500 hover:bg-slate-200 hover:text-slate-800"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div tabIndex={0} className="flex-1 overflow-y-auto custom-scrollbar p-6 space-y-5 outline-none">
          {loading || !digest ? (
            <div className="flex items-center justify-center py-16 gap-2 text-sm font-bold text-slate-600">
              <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
              {t('Compiling classroom insights...')}
            </div>
          ) : (
            <>
              {/* Metrics Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-3.5">
                  <div className="text-[11px] font-bold uppercase text-indigo-800">{t('Students')}</div>
                  <div className="text-2xl font-extrabold text-indigo-950 mt-0.5">
                    {digest.metrics.studentsJoined}
                  </div>
                </div>
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5">
                  <div className="text-[11px] font-bold uppercase text-emerald-800">{t('Quiz Accuracy')}</div>
                  <div className="text-2xl font-extrabold text-emerald-950 mt-0.5">
                    {digest.metrics.averageQuizAccuracyPct !== null
                      ? `${digest.metrics.averageQuizAccuracyPct}%`
                      : '—'}
                  </div>
                </div>
                <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-3.5">
                  <div className="text-[11px] font-bold uppercase text-rose-800">{t('Confusion Pins')}</div>
                  <div className="text-2xl font-extrabold text-rose-950 mt-0.5">
                    {digest.metrics.resolvedConfusionPins}/{digest.metrics.totalConfusionPins}{' '}
                    <span className="text-xs font-semibold">{t('cleared')}</span>
                  </div>
                </div>
                <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5">
                  <div className="text-[11px] font-bold uppercase text-amber-800">{t('Audio Segments')}</div>
                  <div className="text-2xl font-extrabold text-amber-950 mt-0.5">
                    {digest.metrics.transcriptSegments}
                  </div>
                </div>
              </div>

              {/* Quiz Mastery Breakdown */}
              {digest.quizBreakdown.length > 0 && (
                <div className="rounded-2xl border border-slate-200 p-4 space-y-3">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                    {t('Quiz Performance Breakdown')}
                  </h4>
                  <div className="space-y-2.5">
                    {digest.quizBreakdown.map((qz) => (
                      <div key={qz.artifactId} className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
                        <div className="flex items-center justify-between font-bold text-slate-900">
                          <span>{qz.title}</span>
                          <span className="text-indigo-700">
                            {t('Avg')}{' '}{qz.averageScore}/{qz.totalQuestions} ({qz.responses}{' '}{t('responses)')}
                          </span>
                        </div>
                        {qz.hardestQuestion && (
                          <div className="text-rose-700 font-medium">
                            {t('Hardest prompt (')}{qz.hardestQuestion.accuracyPct}{t('% correct):')}{' '}{qz.hardestQuestion.prompt}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Confusion Hotspots & Blind Spots */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-slate-200 p-4 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-rose-800">
                    <Flame className="w-4 h-4 text-rose-600" />
                    {t('Slide Confusion Hotspots')}
                  </div>
                  {digest.confusionHotspots.length === 0 ? (
                    <p className="text-xs text-slate-500">{t('No board confusion pins dropped this session.')}</p>
                  ) : (
                    digest.confusionHotspots.map((hs, i) => (
                      <div key={i} className="rounded-xl bg-rose-50/70 border border-rose-100 p-2.5 text-xs">
                        <div className="font-bold text-slate-900">
                          {hs.pageTitle} ({hs.count}{' '}{t('pins,')}{' '}{hs.resolvedCount}{' '}{t('clarified)')}
                        </div>
                        {hs.sampleNotes.length > 0 && (
                          <div className="text-[11px] text-slate-600 mt-0.5">
                            {t('Notes:')}{' '}{hs.sampleNotes.join(' • ')}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>

                <div className="rounded-2xl border border-slate-200 p-4 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-800">
                    <Star className="w-4 h-4 text-amber-500 fill-amber-400" />
                    {t('Emphasized Concepts & Blind Spots')}
                  </div>
                  {!digest.intelligence.blindSpots.length && !digest.intelligence.examSignals.length && (
                    <p className="text-xs text-slate-500">{t('Nothing stood out in what was said. Turn on Listening to hear more next time.')}</p>
                  )}
                  {digest.intelligence.blindSpots.map((bs) => (
                    <div key={bs.id} className="rounded-xl bg-amber-50/70 border border-amber-100 p-2.5 text-xs">
                      <div className="font-bold text-slate-900 flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                        {bs.title}
                      </div>
                      <div className="text-[11px] text-slate-700 mt-0.5">{bs.detail}</div>
                    </div>
                  ))}
                  {digest.intelligence.examSignals.slice(0, 3).map((sig) => (
                    <div key={sig.id} className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 text-xs">
                      <span className="font-bold text-amber-700">{t('[Exam Signal]')}{' '}</span>
                      {sig.concept}
                    </div>
                  ))}
                </div>
              </div>

              {/* Next-Class Warm-Up Recommendations */}
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-950">
                  <Sparkles className="w-4 h-4 text-emerald-600" />
                  {t('Suggested Next-Class Warm-Ups')}
                </div>
                <ul className="space-y-1.5 text-xs text-emerald-950">
                  {digest.nextClassWarmups.map((w, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                      <span>{w}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}
        </div>
      </div>
    </Dialog>
  );
};
