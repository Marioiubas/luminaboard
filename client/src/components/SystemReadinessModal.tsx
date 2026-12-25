import React, { useEffect, useState } from 'react';
import { SystemReadinessStatus } from '@shared/types';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Database,
  Globe,
  Loader2,
  Radio,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { fetchSystemReadiness } from '../utils/authApi';
import { t, tx } from '../i18n';
import { said } from '../utils/said';

interface SystemReadinessModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenAISettings: () => void;
}

export const SystemReadinessModal: React.FC<SystemReadinessModalProps> = ({
  isOpen,
  onClose,
  onOpenAISettings,
}) => {
  const [status, setStatus] = useState<SystemReadinessStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadStatus = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchSystemReadiness();
      setStatus(data);
    } catch (err) {
      setError(said(err, t('Could not fetch server readiness.')));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    void loadStatus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const secureContext = typeof window !== 'undefined' ? window.isSecureContext : true;
  const quotaPct =
    status && status.ai.dailyQuotaLimit > 0
      ? Math.min(100, Math.round((status.ai.dailyQuotaUsed / status.ai.dailyQuotaLimit) * 100))
      : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ship-readiness-title"
        className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white shadow-modal overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-surface">
              <ShieldCheck className="h-4 w-4" />
            </span>
            <div>
              <h2 id="ship-readiness-title" className="text-sm font-bold text-slate-900">
                {t('System & Ship Readiness')}
              </h2>
              <p className="text-xs text-slate-500">
                {t('Live AI keys, daily spend quota, TLS mic status, WebRTC TURN, and SQLite health')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void loadStatus()}
              disabled={loading}
              title={t('Refresh checks')}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('Close readiness dialog')}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="max-h-[75vh] overflow-y-auto p-5 space-y-4 custom-scrollbar">
          {loading && !status && (
            <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
              <span>{t('Checking server environment...')}</span>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          {status && (
            <>
              {/* Row 1: AI Providers & Quota */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                    <Cpu className="h-4 w-4 text-indigo-600" />
                    <span>{t('AI Engines & Server Quota')}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAISettings();
                    }}
                    className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-50"
                  >
                    {t('Configure Keys / Models')}
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="rounded-lg border border-slate-200 bg-white p-3">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-900">
                      <span>{t('Google Gemini')}</span>
                      {status.ai.geminiConfiguredInEnv ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                          <CheckCircle2 className="h-3 w-3" />{' '}{t('.env active')}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                          {t('Demo / Browser key')}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-slate-500">
                      {t('Model:')}{' '}{status.ai.defaultGeminiModel}
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-white p-3">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-900">
                      <span>{t('Anthropic Claude')}</span>
                      {status.ai.anthropicKeyRejected ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800">
                          {t('Key not accepted')}
                        </span>
                      ) : status.ai.anthropicConfiguredInEnv ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                          <CheckCircle2 className="h-3 w-3" />{' '}{t('.env active')}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                          {t('Optional fallback')}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-slate-500">
                      {t('Model:')}{' '}{status.ai.defaultAnthropicModel}
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-slate-600">
                    <span>
                      {t('Daily Server AI Quota (')}{status.ai.dailyQuotaUsed} / {status.ai.dailyQuotaLimit}{' '}{t('used)')}
                    </span>
                    <span className="font-semibold text-slate-800">
                      {status.ai.dailyQuotaRemaining}{' '}{t('remaining today')}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-indigo-600 transition-all"
                      style={{ width: `${quotaPct}%` }}
                    />
                  </div>
                </div>

                {status.ai.schoolUsage && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-slate-600">
                      <span>
                        {t('AI allowance for')}{' '}{status.ai.schoolUsage.schoolLabel} ({status.ai.schoolUsage.used} /{' '}
                        {status.ai.schoolUsage.limit}{' '}{t('units today)')}
                      </span>
                      <span className="font-semibold text-slate-800">
                        {status.ai.schoolUsage.remaining}{' '}{t('left · resets at midnight UTC')}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full rounded-full bg-emerald-600 transition-all"
                        style={{
                          width: `${Math.min(100, Math.round((status.ai.schoolUsage.used / Math.max(1, status.ai.schoolUsage.limit)) * 100))}%`,
                        }}
                      />
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {t('Live notes and voice commands use 1 unit each; full AI generations use 3.')}
                    </p>
                  </div>
                )}
              </div>

              {/* Row 2: 2x2 Infrastructure Checklist */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
                      <Globe className="h-3.5 w-3.5 text-emerald-700" />
                      {t('Browser Context & Mic')}
                    </span>
                    {secureContext ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-amber-600" />
                    )}
                  </div>
                  <p className="text-[11px] text-slate-600">
                    {secureContext
                      ? t('Secure context active — microphone WebRTC voice & AI Listener supported.')
                      : t('Non-HTTPS remote origin — deploy behind HTTPS for mic & speech recognition.')}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
                      <Radio className="h-3.5 w-3.5 text-indigo-600" />
                      {t('WebRTC Audio Relay (TURN)')}
                    </span>
                    {status.webrtc.turnConfigured ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-amber-600" />
                    )}
                  </div>
                  <p className="text-[11px] text-slate-600">
                    {status.webrtc.turnConfigured
                      ? t('STUN + TURN credentials configured for restrictive school NATs.')
                      : t('STUN only — add WEBRTC_TURN_URLS in .env for strict campus firewalls.')}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
                      <ShieldCheck className="h-3.5 w-3.5 text-indigo-600" />
                      {t('Accounts & Security')}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                      {status.security.corsMode}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600">
                    {tx('Auth mode: {part} · Session secret: {part2} · Limits: {ratelimitpermin}/min ({airatelimitpermin} AI/min)', { part: <strong>{status.auth.requireAuth ? t('Required') : t('Optional')}</strong>, part2: <strong>{status.auth.sessionSecretConfigured ? t('Set') : t('Dev ephemeral')}</strong>, ratelimitpermin: status.security.rateLimitPerMin, airatelimitpermin: status.security.aiRateLimitPerMin })}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
                      <Database className="h-3.5 w-3.5 text-emerald-700" />
                      {t('SQLite Persistence')}
                    </span>
                    {status.db.ok ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-rose-600" />
                    )}
                  </div>
                  <p className="text-[11px] text-slate-600">
                    {status.db.roomsCount}{' '}{t('classrooms ·')}{' '}{status.db.studySpacesCount}{' '}{t('Study Labs ·')}{' '}
                    {status.db.usersCount}{' '}{t('users')}
                  </p>
                  <div className="truncate font-mono text-[10px] text-slate-400" title={status.db.dataDir}>
                    {status.db.dataDir}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-3">
          <span className="text-[11px] text-slate-500">
            {tx('Env: {part}', { part: <strong className="font-mono text-slate-700">{status?.nodeEnv || '...'}</strong> })}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="h-8 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800"
          >
            {t('Done')}
          </button>
        </div>
      </div>
    </div>
  );
};
