import React, { useEffect, useState } from 'react';
import { AIProviderMode, AIProviderStatus, AISettings } from '@shared/types';
import { CheckCircle2, Cpu, KeyRound, Loader2, ShieldCheck, X, XCircle } from 'lucide-react';
import { useDemoAllowed } from '../utils/serverFlags';
import { t } from '../i18n';
import { Dialog } from './Dialog';

interface AISettingsModalProps {
  settings: AISettings;
  onSave: (next: AISettings) => void;
  onClose: () => void;
}

const GEMINI_PRESETS = [
  { id: 'gemini-3.8-flash', label: t('3.8 Flash') },
  { id: 'gemini-4-hydrogen', label: t('4 Hydrogen') },
  { id: 'gemini-3.5-flash-lite', label: t('3.5 Flash-Lite') },
] as const;

const CLAUDE_PRESETS = [
  { id: 'claude-haiku-5-5', label: t('Haiku 5.5') },
  { id: 'claude-sonnet-5-5', label: t('Sonnet 5.5') },
  { id: 'claude-opus-5-5', label: t('Opus 5.5') },
] as const;

export const AISettingsModal: React.FC<AISettingsModalProps> = ({ settings, onSave, onClose }) => {
  const demoAllowed = useDemoAllowed();
  const [draft, setDraft] = useState<AISettings>(settings);
  const [envStatus, setEnvStatus] = useState<AIProviderStatus | null>(null);
  const [testing, setTesting] = useState<'gemini' | 'anthropic' | null>(null);
  const [testResult, setTestResult] = useState<{
    provider: 'gemini' | 'anthropic';
    ok: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    fetch('/api/ai/status')
      .then((r) => r.json())
      .then((data: AIProviderStatus) => setEnvStatus(data))
      .catch(() => {});
  }, []);

  const runTest = async (provider: 'gemini' | 'anthropic') => {
    setTesting(provider);
    setTestResult(null);
    try {
      const res = await fetch('/api/ai/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider,
          apiKey: provider === 'gemini' ? draft.geminiKey : draft.anthropicKey,
          model: provider === 'gemini' ? draft.geminiModel : draft.anthropicModel,
        }),
      });
      const data = (await res.json()) as { ok: boolean; message: string };
      setTestResult({ provider, ok: data.ok, message: data.message });
    } catch {
      setTestResult({ provider, ok: false, message: t('Network error testing API connection.') });
    } finally {
      setTesting(null);
    }
  };

  const providers: Array<{ id: AIProviderMode; name: string; desc: string }> = [
    {
      id: 'auto',
      name: t('Auto (Recommended)'),
      desc: demoAllowed
        ? t('Uses Gemini → Claude if keys are present, else Smart Demo Engine.')
        : t('Uses Gemini → Claude, with the school’s server key or your own.'),
    },
    { id: 'gemini', name: 'Google Gemini', desc: t('Multimodal vision + fast structured generation.') },
    { id: 'anthropic', name: 'Anthropic Claude', desc: t('High-reasoning vision + interactive HTML5 sims.') },
    ...(demoAllowed
      ? [{ id: 'demo' as AIProviderMode, name: t('Smart Demo Engine'), desc: t('Sample content for trying the app — no API key needed.') }]
      : []),
  ];

  return (
    <Dialog onClose={onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl rounded-3xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-indigo-600 text-white">
              <Cpu className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">{t('Classroom AI Engine Settings')}</h3>
              <p className="text-xs text-slate-500">
                {t('Configure Google Gemini, Anthropic Claude, or Built-in Demo mode')}
              </p>
            </div>
          </div>
          <button aria-label={t('Close')}
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-slate-400 hover:bg-slate-200 hover:text-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto custom-scrollbar">
          {/* Mode selector */}
          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {t('Active AI Provider Mode')}
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {providers.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setDraft({ ...draft, provider: p.id })}
                  className={`rounded-2xl border p-3 text-left transition-all ${
                    draft.provider === p.id
                      ? 'border-indigo-600 bg-indigo-50/70 ring-2 ring-indigo-200'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <div className="text-xs font-bold text-slate-900">{p.name}</div>
                  <div className="text-[11px] text-slate-600 mt-0.5">{p.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Google Gemini Config */}
          <div className="rounded-2xl border border-slate-200 p-4 space-y-3 bg-slate-50/50">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <KeyRound className="w-4 h-4 text-indigo-600" />
                {t('Google Gemini API')}
              </div>
              {envStatus?.geminiConfiguredInEnv && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                  <ShieldCheck className="w-3.5 h-3.5" />{' '}{t('Loaded from .env')}
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {t('API Key (stored locally in your browser)')}
                </label>
                <input aria-label={t('API Key (stored locally in your browser)')}
                  type="password"
                  value={draft.geminiKey}
                  onChange={(e) => setDraft({ ...draft, geminiKey: e.target.value })}
                  placeholder={envStatus?.geminiConfiguredInEnv ? t('Using .env key (override optional)') : t('AIza...')}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">{t('Model')}</label>
                <input aria-label={t('Model')}
                  type="text"
                  value={draft.geminiModel}
                  onChange={(e) => setDraft({ ...draft, geminiModel: e.target.value })}
                  placeholder="gemini-3.8-flash"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-mono outline-none focus:border-indigo-500"
                />
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {GEMINI_PRESETS.map((preset) => {
                    const active = draft.geminiModel.trim() === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setDraft({ ...draft, geminiModel: preset.id })}
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold border transition ${
                          active
                            ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm'
                            : 'bg-white border-slate-200 text-slate-600 hover:border-indigo-300 hover:text-indigo-700'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={testing !== null}
                onClick={() => runTest('gemini')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-3 py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-50 disabled:opacity-50"
              >
                {testing === 'gemini' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {t('Test Gemini Connection')}
              </button>
              {draft.geminiKey && (
                <button
                  type="button"
                  onClick={() => setDraft({ ...draft, geminiKey: '' })}
                  className="text-xs font-semibold text-slate-500 hover:text-rose-600"
                >
                  {t('Clear key')}
                </button>
              )}
            </div>
          </div>

          {/* Anthropic Claude Config */}
          <div className="rounded-2xl border border-slate-200 p-4 space-y-3 bg-slate-50/50">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <KeyRound className="w-4 h-4 text-violet-600" />
                {t('Anthropic Claude API')}
              </div>
              {envStatus?.anthropicConfiguredInEnv && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                  <ShieldCheck className="w-3.5 h-3.5" />{' '}{t('Loaded from .env')}
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {t('API Key (stored locally in your browser)')}
                </label>
                <input aria-label={t('API Key (stored locally in your browser)')}
                  type="password"
                  value={draft.anthropicKey}
                  onChange={(e) => setDraft({ ...draft, anthropicKey: e.target.value })}
                  placeholder={envStatus?.anthropicConfiguredInEnv ? t('Using .env key (override optional)') : 'sk-ant-...'}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">{t('Model')}</label>
                <input aria-label={t('Model')}
                  type="text"
                  value={draft.anthropicModel}
                  onChange={(e) => setDraft({ ...draft, anthropicModel: e.target.value })}
                  placeholder="claude-haiku-5-5"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-mono outline-none focus:border-indigo-500"
                />
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {CLAUDE_PRESETS.map((preset) => {
                    const active = draft.anthropicModel.trim() === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setDraft({ ...draft, anthropicModel: preset.id })}
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold border transition ${
                          active
                            ? 'bg-violet-600 border-violet-600 text-white shadow-sm'
                            : 'bg-white border-slate-200 text-slate-600 hover:border-violet-300 hover:text-violet-700'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={testing !== null}
                onClick={() => runTest('anthropic')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-violet-200 bg-white px-3 py-1.5 text-xs font-bold text-violet-700 hover:bg-violet-50 disabled:opacity-50"
              >
                {testing === 'anthropic' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {t('Test Claude Connection')}
              </button>
              {draft.anthropicKey && (
                <button
                  type="button"
                  onClick={() => setDraft({ ...draft, anthropicKey: '' })}
                  className="text-xs font-semibold text-slate-500 hover:text-rose-600"
                >
                  {t('Clear key')}
                </button>
              )}
            </div>
          </div>

          {testResult && (
            <div
              className={`flex items-center gap-2 rounded-2xl border px-4 py-3 text-xs font-semibold ${
                testResult.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
              ) : (
                <XCircle className="w-4 h-4 flex-shrink-0" />
              )}
              <span>
                {testResult.provider === 'gemini' ? t('Gemini') : t('Anthropic')}: {testResult.message}
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-slate-200 bg-slate-50">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-200"
          >
            {t('Cancel')}
          </button>
          <button
            type="button"
            onClick={() => {
              onSave(draft);
              onClose();
            }}
            className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-indigo-700"
          >
            {t('Save AI Settings')}
          </button>
        </div>
      </div>
    </Dialog>
  );
};
