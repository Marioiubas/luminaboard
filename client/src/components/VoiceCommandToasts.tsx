import React from 'react';
import { Check, Loader2, Send, Sparkles, Undo2, X } from 'lucide-react';
import { t as tr } from '../i18n';

export type VoiceToastStatus = 'thinking' | 'done' | 'confirm' | 'info' | 'error';

export interface VoiceToast {
  id: string;
  heard: string;
  status: VoiceToastStatus;
  /** What Lumina did, or is about to do. */
  title: string;
  detail?: string;
  canUndo?: boolean;
  /** Label for the confirm button when status is "confirm". */
  confirmLabel?: string;
  /** Shown when the teacher says no; the default says nothing was sent. */
  cancelNote?: string;
  /** The teacher said no to this one. */
  cancelled?: boolean;
  createdAt: number;
  /** One step of a several-step command: shown only when it needs an answer or went wrong. */
  step?: boolean;
}

/** Keeps the last two cards plus any step still waiting, before a new card is added. */
export function recentToasts(prev: VoiceToast[]): VoiceToast[] {
  const keep = new Set(prev.filter((t) => !t.step).slice(-2).map((t) => t.id));
  return prev.filter((t) => keep.has(t.id) || (t.step && (t.status === 'confirm' || t.status === 'thinking'))).slice(-8);
}

interface Props {
  toasts: VoiceToast[];
  onUndo: (id: string) => void;
  onConfirm: (id: string) => void;
  onDismiss: (id: string) => void;
}

const ICON: Record<VoiceToastStatus, React.ReactNode> = {
  thinking: <Loader2 className="h-4 w-4 animate-spin text-violet-600" />,
  done: <Check className="h-4 w-4 text-emerald-600" />,
  confirm: <Send className="h-4 w-4 text-amber-600" />,
  info: <Sparkles className="h-4 w-4 text-violet-600" />,
  error: <X className="h-4 w-4 text-rose-600" />,
};

/** Feedback for "Lumina, ..." commands: what was heard, what happened, and Undo or Confirm. */
export const VoiceCommandToasts: React.FC<Props> = ({ toasts, onUndo, onConfirm, onDismiss }) => {
  const shown = toasts.filter((t) => !t.step || t.status === 'confirm' || t.status === 'error');
  if (shown.length === 0) return null;
  return (
    <div
      aria-live="polite"
      aria-label={tr('Voice commands')}
      className="pointer-events-none fixed bottom-20 left-1/2 z-[70] flex w-[min(440px,calc(100vw-32px))] -translate-x-1/2 flex-col gap-2"
    >
      {shown.map((t) => (
        <div
          key={t.id}
          role={t.status === 'confirm' ? 'alertdialog' : 'status'}
          aria-label={t.status === 'confirm' ? t.title : undefined}
          className={`pointer-events-auto rounded-xl border bg-white/95 px-3 py-2.5 shadow-lg backdrop-blur ${
            t.status === 'confirm' ? 'border-amber-300' : t.status === 'error' ? 'border-rose-200' : 'border-slate-200'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex-shrink-0">{ICON[t.status]}</span>
            <div className="min-w-0 flex-1">
              {t.heard && (
              <p className="truncate text-[11px] text-slate-500" title={t.heard}>
                {tr('“Lumina, {heard}”', { heard: t.heard })}
              </p>
              )}
              <p className="text-sm font-semibold leading-snug text-slate-900">{t.title}</p>
              {t.detail && <p className="mt-0.5 text-xs leading-snug text-slate-600">{t.detail}</p>}
              {t.status === 'confirm' && (
                <p className="mt-0.5 text-[11px] text-slate-500">{tr('Say “Lumina, yes” or “Lumina, cancel”.')}</p>
              )}
            </div>
            <div className="flex flex-shrink-0 items-center gap-1">
              {t.status === 'confirm' && (
                <button
                  type="button"
                  onClick={() => onConfirm(t.id)}
                  className="h-7 rounded-lg bg-amber-500 px-2.5 text-xs font-semibold text-white hover:bg-amber-600"
                >
                  {t.confirmLabel || tr('Send')}
                </button>
              )}
              {t.canUndo && t.status === 'done' && (
                <button
                  type="button"
                  onClick={() => onUndo(t.id)}
                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 px-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                  {tr('Undo')}
                </button>
              )}
              <button
                type="button"
                onClick={() => onDismiss(t.id)}
                aria-label={t.status === 'confirm' ? tr('Cancel') : tr('Dismiss')}
                title={t.status === 'confirm' ? tr('Cancel') : tr('Dismiss')}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};
