import React, { useState } from 'react';
import { AIAction } from '@shared/types';
import {
  BarChart3,
  BookOpenCheck,
  HelpCircle,
  Lightbulb,
  ListChecks,
  PlayCircle,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { ThinkingOrb } from './fx/ThinkingOrb';
import { t } from '../i18n';

export type LassoCopilotMode = 'explain' | 'solve' | 'hint';

interface AILassoPopoverProps {
  anchor: { x: number; y: number };
  thumbnailDataUrl: string;
  extractedText: string;
  activeProviderLabel: string;
  loadingAction: AIAction | 'beautify' | null;
  error: string | null;
  onGenerate: (action: AIAction, customPrompt: string) => void;
  onBeautify: (customPrompt: string) => void;
  /** Sends the selection to the Teaching Copilot (answer opens in the Copilot panel). */
  onCopilot?: (mode: LassoCopilotMode, customPrompt: string) => void;
  onClose: () => void;
}

export const AILassoPopover: React.FC<AILassoPopoverProps> = ({
  anchor,
  thumbnailDataUrl,
  extractedText,
  activeProviderLabel,
  loadingAction,
  error,
  onGenerate,
  onBeautify,
  onCopilot,
  onClose,
}) => {
  const [customPrompt, setCustomPrompt] = useState('');

  const width = 350;
  const estHeight = onCopilot ? 520 : 450;
  const left = Math.max(16, Math.min(window.innerWidth - width - 16, anchor.x - width / 2));
  const top = Math.max(68, Math.min(window.innerHeight - estHeight - 16, anchor.y + 8));

  const actions: Array<{
    id: AIAction;
    label: string;
    sub: string;
    icon: React.ReactNode;
    accent: string;
  }> = [
    {
      id: 'quiz',
      label: t('Live Quiz'),
      sub: 'Instant MCQ & T/F check',
      icon: <HelpCircle className="w-4 h-4" />,
      accent: 'text-indigo-700 bg-indigo-50 border-indigo-200 hover:bg-indigo-100',
    },
    {
      id: 'dashboard',
      label: t('Interactive Graph'),
      sub: t('Charts & live sliders'),
      icon: <BarChart3 className="w-4 h-4" />,
      accent: 'text-emerald-700 bg-emerald-50 border-emerald-200 hover:bg-emerald-100',
    },
    {
      id: 'animation',
      label: t('Live Animation'),
      sub: 'Interactive HTML5 sim',
      icon: <PlayCircle className="w-4 h-4" />,
      accent: 'text-violet-700 bg-violet-50 border-violet-200 hover:bg-violet-100',
    },
    {
      id: 'notes',
      label: t('Clean Notes'),
      sub: t('Summary & flashcards'),
      icon: <BookOpenCheck className="w-4 h-4" />,
      accent: 'text-amber-700 bg-amber-50 border-amber-200 hover:bg-amber-100',
    },
  ];

  return (
    <div
      style={{ left, top, width }}
      className="fixed z-50 rounded-2xl bg-white/98 backdrop-blur-lg shadow-2xl border border-indigo-200/80 p-3.5"
    >
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-1.5">
          <span className="p-1.5 rounded-lg bg-gradient-to-br from-indigo-600 to-violet-600 text-white">
            <Sparkles className="w-3.5 h-3.5" />
          </span>
          <div>
            <h4 className="text-xs font-bold text-slate-900 leading-tight">{t('Classroom AI Studio')}</h4>
            <p className="text-[10px] font-medium text-indigo-600">{activeProviderLabel}</p>
          </div>
        </div>
        <button aria-label={t('Close')}
          type="button"
          onClick={onClose}
          className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {thumbnailDataUrl && (
        <div className="mb-2.5 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 max-h-24 flex items-center justify-center">
          <img
            src={thumbnailDataUrl}
            alt={t('Lasso capture')}
            className="max-h-24 w-full object-contain"
          />
        </div>
      )}

      {extractedText && (
        <div className="mb-2.5 rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-1.5 text-[11px] text-slate-600 line-clamp-2">
          <span className="font-semibold text-slate-800">{t('Detected:')}</span> {extractedText}
        </div>
      )}

      <input
        type="text"
        value={customPrompt}
        onChange={(e) => setCustomPrompt(e.target.value)}
        placeholder={t('Optional guidance (e.g. \'Focus on 9th grade\' or \'Add friction\')')}
        className="w-full mb-3 rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none"
      />

      {error && (
        <div className="mb-2.5 rounded-xl bg-rose-50 border border-rose-200 px-2.5 py-2 text-[11px] font-medium text-rose-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 mb-2">
        {actions.map((act) => {
          const isBusy = loadingAction === act.id;
          return (
            <button
              key={act.id}
              type="button"
              disabled={loadingAction !== null}
              onClick={() => onGenerate(act.id, customPrompt)}
              className={`flex flex-col items-start gap-1 rounded-xl border p-2.5 text-left transition-all disabled:opacity-60 ${act.accent}`}
            >
              <div className="flex items-center justify-between w-full">
                {isBusy ? <ThinkingOrb size={18} tone="indigo" /> : act.icon}
                <span className="text-[10px] font-bold uppercase tracking-wider opacity-75">
                  {isBusy ? t('Working...') : t('Create')}
                </span>
              </div>
              <div className="text-xs font-bold leading-tight">{act.label}</div>
              <div className="text-[10px] opacity-80 leading-tight">{act.sub}</div>
            </button>
          );
        })}
      </div>

      {onCopilot && (
        <div className="mb-2 rounded-xl border border-violet-200 bg-violet-50/60 p-2">
          <div className="mb-1.5 flex items-center gap-1.5 px-0.5 text-[10px] font-bold uppercase tracking-wider text-violet-700">
            <Sparkles className="h-3 w-3" />{' '}{t('Ask Copilot about this selection')}
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { mode: 'explain', label: t('Explain'), icon: <Lightbulb className="h-3.5 w-3.5" /> },
                { mode: 'solve', label: t('Solve'), icon: <ListChecks className="h-3.5 w-3.5" /> },
                { mode: 'hint', label: t('Hints'), icon: <HelpCircle className="h-3.5 w-3.5" /> },
              ] as const
            ).map((c) => (
              <button
                key={c.mode}
                type="button"
                disabled={loadingAction !== null}
                onClick={() => onCopilot(c.mode, customPrompt)}
                className="flex h-8 items-center justify-center gap-1 rounded-lg border border-violet-200 bg-white text-[11px] font-semibold text-violet-800 transition-colors hover:bg-violet-100 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
              >
                {c.icon}
                {c.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Handwriting Beautifier */}
      <button
        type="button"
        disabled={loadingAction !== null}
        onClick={() => onBeautify(customPrompt)}
        className="w-full flex items-center justify-between rounded-xl border border-slate-200 bg-slate-900 hover:bg-slate-800 px-3 py-2 text-xs font-bold text-white transition-all disabled:opacity-60"
      >
        <span className="inline-flex items-center gap-2">
          {loadingAction === 'beautify' ? (
            <ThinkingOrb size={16} tone="amber" />
          ) : (
            <Wand2 className="w-4 h-4 text-amber-300" />
          )}
          {t('Beautify Handwriting → Clean KaTeX Math')}
        </span>
        <span className="text-[10px] opacity-75">{t('Stamp')}</span>
      </button>
    </div>
  );
};
