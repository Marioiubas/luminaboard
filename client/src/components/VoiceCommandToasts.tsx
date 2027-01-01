import React from 'react';
import { AlertTriangle, BookOpen, Check, Loader2, Send, Sparkles, Undo2, X } from 'lucide-react';
import { t as tr } from '../i18n';
import { latexToHtml, richTextToHtml } from '../utils/latex';
import type { VoiceAction } from '@shared/types';
import { withoutName } from '@shared/wakePhrase';

/** partial = a several-step command where only some steps were done (never shown as done). */
export type VoiceToastStatus = 'thinking' | 'done' | 'partial' | 'confirm' | 'info' | 'error';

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
  /** The question is about this slide as it was when asked: another command done since, or another slide, and it no longer stands. */
  aboutSlide?: string;
  /** The teacher said no to this one. */
  cancelled?: boolean;
  createdAt: number;
  /** One step of a several-step command: shown only when it needs an answer or went wrong. */
  step?: boolean;
  /** Heard without "Lumina": the card shows the sentence as said. */
  overheard?: boolean;
  /** What Lumina looked up first ("quiz results", "the class"), already translated. */
  looked?: string[];
}

/** Keeps the last card plus any step still waiting, before a new card is added. */
export function recentToasts(prev: VoiceToast[]): VoiceToast[] {
  const keep = new Set(prev.filter((t) => !t.step).slice(-1).map((t) => t.id));
  return prev.filter((t) => keep.has(t.id) || (t.step && (t.status === 'confirm' || t.status === 'thinking'))).slice(-8);
}

/** Card text with formulas typeset: Lumina's answers write math as $…$. */
function ToastText({ text }: { text: string }) {
  if (!text.includes('$')) return <>{text}</>;
  return <span dangerouslySetInnerHTML={{ __html: richTextToHtml(text) }} />;
}

interface Props {
  toasts: VoiceToast[];
  /** A long program goes down to the foot of the slide: the card stands at its left, over the live panel. */
  aside?: boolean;
  onUndo: (id: string) => void;
  onConfirm: (id: string) => void;
  onDismiss: (id: string) => void;
}

const ICON: Record<VoiceToastStatus, React.ReactNode> = {
  thinking: <Loader2 className="h-4 w-4 animate-spin text-violet-600" />,
  done: <Check className="h-4 w-4 text-emerald-600" />,
  partial: <AlertTriangle className="h-4 w-4 text-amber-600" />,
  confirm: <Send className="h-4 w-4 text-amber-600" />,
  info: <Sparkles className="h-4 w-4 text-violet-600" />,
  error: <X className="h-4 w-4 text-rose-600" />,
};

/** Feedback for "Lumina, ..." commands: what was heard, what happened, and Undo or Confirm. */
export const VoiceCommandToasts: React.FC<Props> = ({ toasts, aside, onUndo, onConfirm, onDismiss }) => {
  // One finished card at a time, so that they do not pile up over the slide; what waits or went wrong stays.
  const newest = toasts.filter((t) => !t.step).slice(-1)[0]?.id;
  const shown = toasts.filter((t) => (t.step ? t.status === 'confirm' || t.status === 'error' : t.id === newest || !(t.status === 'done' || t.status === 'info')));
  if (shown.length === 0) return null;
  const panel = aside ? document.querySelector('[data-live-panel]')?.getBoundingClientRect() : undefined;
  return (
    <div
      style={aside ? { bottom: panel ? window.innerHeight - panel.top + 12 : 80 } : undefined}
      aria-live="polite"
      aria-label={tr('Voice commands')}
      className={`pointer-events-none fixed z-[75] flex flex-col gap-2 ${aside ? 'left-3 w-[min(420px,29vw)]' : 'bottom-20 left-1/2 w-[min(440px,calc(100vw-32px))] -translate-x-1/2'}`}
    >
      {shown.map((t) => (
        <div
          key={t.id}
          role={t.status === 'confirm' ? 'alertdialog' : 'status'}
          aria-label={t.status === 'confirm' ? t.title : undefined}
          className={`pointer-events-auto rounded-xl border bg-white/95 px-3 py-2.5 shadow-lg backdrop-blur ${
            t.status === 'confirm' || t.status === 'partial' ? 'border-amber-300' : t.status === 'error' ? 'border-rose-200' : 'border-slate-200'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex-shrink-0">{ICON[t.status]}</span>
            <div className="min-w-0 flex-1">
              {t.heard && (
              <p className="truncate text-[11px] text-slate-500" title={t.heard}>
                {t.overheard ? tr('Heard: “{heard}”', { heard: t.heard }) : tr('“Lumina, {heard}”', { heard: withoutName(t.heard) })}
              </p>
              )}
              <p className="text-sm font-semibold leading-snug text-slate-900"><ToastText text={t.title} /></p>
              {t.detail && <p className="mt-0.5 text-xs leading-snug text-slate-600"><ToastText text={t.detail} /></p>}
              {t.looked && t.looked.length > 0 && (
                <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                  <span aria-hidden>🔎</span>
                  {tr('Looked at: {what}', { what: t.looked.join(', ') })}
                </p>
              )}
              {t.status === 'confirm' && (
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {t.overheard ? tr('Say “yes”, or just carry on.') : tr('Say “Lumina, yes” or “Lumina, cancel”.')}
                </p>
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
              {t.canUndo && (t.status === 'done' || t.status === 'partial') && (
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
                aria-label={t.status === 'confirm' ? tr('Cancel') : t.status === 'thinking' ? tr('Stop') : tr('Dismiss')}
                title={t.status === 'confirm' ? tr('Cancel') : t.status === 'thinking' ? tr('Stop') : tr('Dismiss')}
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

/**
 * Follow-along: while the teacher explains, Lumina offers the formula or graph being talked about.
 * Nothing reaches the board until the teacher places it; the card fades by itself.
 */
export const FollowAlongOffer: React.FC<{ heard: string; action: VoiceAction; onPlace: () => void; onDismiss: () => void }> = ({
  heard,
  action,
  onPlace,
  onDismiss,
}) => {
  const isFormula = action.kind === 'write_formula' && action.latex;
  const isLab = action.kind === 'open_lab';
  return (
    <div
      role="region"
      aria-label={tr('Lumina suggests')}
      className="pointer-events-auto fixed bottom-24 right-4 z-[65] w-[min(320px,calc(100vw-32px))] rounded-xl border border-violet-200 bg-white/95 px-3 py-2.5 shadow-lg backdrop-blur"
    >
      <div className="flex items-start gap-2">
        <Sparkles className="mt-0.5 h-4 w-4 flex-shrink-0 text-violet-600" />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-violet-700">{tr('Lumina suggests')}</p>
          {isFormula ? (
            <div className="mt-1 overflow-x-auto text-base text-slate-900" dangerouslySetInnerHTML={{ __html: latexToHtml(action.latex || '', { display: true }) }} />
          ) : (
            <p className="mt-0.5 text-sm font-semibold leading-snug text-slate-900">
              {isLab ? tr('Experiment: {name}', { name: action.label || '' }) : action.kind === 'draw_diagram' ? tr('Graph: {what}', { what: action.label || action.text || '' }) : action.label || action.text}
            </p>
          )}
          <p className="mt-1 truncate text-[11px] text-slate-500" title={heard}>
            {isLab ? tr('Goes with: {unit}', { unit: heard }) : tr('From: “{heard}”', { heard })}
          </p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label={tr('Dismiss')}
          className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <button
        type="button"
        onClick={onPlace}
        className="mt-2 h-8 w-full rounded-lg bg-violet-600 text-xs font-semibold text-white hover:bg-violet-700"
      >
        {tr('Place on board')}
      </button>
    </div>
  );
};

/** «Συναρτήσεις» are taught in three classes: the teacher taps the one meant, or says it («της Β»). */
export const BookChoice: React.FC<{ choices: NonNullable<VoiceAction['choices']>; onPick: (at: number) => void; onDismiss: () => void }> = ({ choices, onPick, onDismiss }) => (
  <div role="region" aria-label={tr('Which one do you mean?')} data-testid="book-choice" className="pointer-events-auto fixed bottom-24 left-1/2 z-[65] w-[min(440px,calc(100vw-32px))] -translate-x-1/2 rounded-xl border border-violet-200 bg-white/95 p-3 shadow-lg backdrop-blur">
    <div className="flex items-start gap-2">
      <BookOpen className="mt-0.5 h-4 w-4 flex-shrink-0 text-violet-600" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-slate-900">{tr('Which one do you mean?')}</p>
        <p className="text-xs text-slate-500">{tr('Tap it, or just say the class.')}</p>
      </div>
      <button type="button" onClick={onDismiss} aria-label={tr('Dismiss')} className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"><X className="h-3.5 w-3.5" /></button>
    </div>
    <div className="mt-2 flex flex-col gap-1.5">
      {choices.map((c, i) => (
        <button key={c.key} type="button" onClick={() => onPick(i)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-xs font-medium leading-snug text-slate-800 hover:border-violet-300 hover:bg-violet-50">{c.label}</button>
      ))}
    </div>
  </div>
);
