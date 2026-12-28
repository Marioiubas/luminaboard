import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, Check, CircleHelp, Keyboard, Mic, PartyPopper, Undo2, X } from 'lucide-react';
import { t } from '../i18n';
import { hasSeenTour, markTourSeen } from '../utils/keyboardShortcuts';
import type { VoiceLogEntry } from './VoiceCheatSheet';

export const WALKTHROUGH_ID = 'live-walkthrough-v1';

export function walkthroughSeen(): boolean {
  return hasSeenTour(WALKTHROUGH_ID);
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  liveOn: boolean;
  onTurnOnLive: () => void;
  /** Newest voice command, to notice when the teacher's first one worked. */
  lastCommand: VoiceLogEntry | null;
  /** Runs a command as if it was said (for browsers without speech, or a shy first try). */
  onTryCommand: (say: string) => void;
  onOpenCheatSheet: () => void;
  canListen: boolean;
}

type StepId = 'live' | 'say' | 'list' | 'done';
const STEPS: StepId[] = ['live', 'say', 'list', 'done'];

/** Where each step points (a CSS selector), if anywhere. */
const ANCHOR: Record<StepId, string | null> = {
  live: '[data-tour="live-lesson"]',
  say: '[data-tour="live-dock"]',
  list: '[data-testid="open-voice-help"]',
  done: null,
};

const CARD_W = 340;
const CARD_H = 250;

/**
 * First-run walkthrough for teachers: turn on Live lesson, say "Lumina, next slide", find the list of
 * commands. Small cards beside the real buttons (nothing is blocked), shown once per device and
 * replayable from the command palette or the voice cheat-sheet.
 */
export const FirstRunWalkthrough: React.FC<Props> = ({
  isOpen,
  onClose,
  liveOn,
  onTurnOnLive,
  lastCommand,
  onTryCommand,
  onOpenCheatSheet,
  canListen,
}) => {
  const [step, setStep] = useState<StepId>('live');
  const [rect, setRect] = useState<DOMRect | null>(null);
  /** A window is open: the card waits until it closes, so that it never covers it. */
  const [waiting, setWaiting] = useState(false);
  const [success, setSuccess] = useState<VoiceLogEntry | null>(null);
  const commandAtStepStart = useRef<string | null>(null);

  const finish = useCallback(() => {
    markTourSeen(WALKTHROUGH_ID);
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;
    setStep(liveOn ? 'say' : 'live');
    setSuccess(null);
    // Opening it counts as seen: closing the tab mid-way shouldn't bring it back every time.
    markTourSeen(WALKTHROUGH_ID);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Turning on Live lesson (here or with the real button) moves on to the first command.
  useEffect(() => {
    if (isOpen && step === 'live' && liveOn) setStep('say');
  }, [isOpen, step, liveOn]);

  useEffect(() => {
    if (step === 'say') {
      commandAtStepStart.current = lastCommand?.id ?? null;
      setSuccess(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  // The first command that works while on the "say" step is celebrated.
  useEffect(() => {
    if (!isOpen || step !== 'say' || !lastCommand) return;
    if (lastCommand.id === commandAtStepStart.current) return;
    if (lastCommand.status === 'done' || lastCommand.status === 'info' || lastCommand.status === 'confirm') setSuccess(lastCommand);
  }, [isOpen, step, lastCommand]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      // With a window open on top, Escape belongs to that window.
      if (e.key === 'Escape' && !document.querySelector('[aria-modal="true"]')) finish();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, finish]);

  // Follow the anchor: it can appear late (the Live lesson panel) or move (window resize).
  useLayoutEffect(() => {
    if (!isOpen) return;
    const selector = ANCHOR[step];
    const measure = () => {
      setWaiting(Boolean(document.querySelector('[aria-modal="true"]')));
      const el = selector ? document.querySelector(selector) : null;
      const next = el ? el.getBoundingClientRect() : null;
      setRect((prev) =>
        prev && next && prev.x === next.x && prev.y === next.y && prev.width === next.width && prev.height === next.height
          ? prev
          : next
      );
    };
    measure();
    const timer = window.setInterval(measure, 400);
    window.addEventListener('resize', measure);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('resize', measure);
    };
  }, [isOpen, step]);

  if (!isOpen || waiting) return null;

  const index = STEPS.indexOf(step);
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const width = Math.min(CARD_W, vw - 24);
  let left = (vw - width) / 2;
  let top = 72;
  if (rect) {
    left = Math.min(Math.max(12, rect.left + rect.width / 2 - width / 2), vw - width - 12);
    // Beside a tall panel, below a button.
    if (rect.height > 120 && rect.right + width + 24 < vw) {
      left = rect.right + 12;
      top = Math.max(12, Math.min(rect.top, vh - CARD_H - 12));
    } else {
      // Below it; above it when it sits low on the screen.
      top = rect.bottom + 12 + CARD_H < vh ? rect.bottom + 12 : Math.max(12, rect.top - CARD_H - 12);
    }
  }

  const next = () => setStep(STEPS[Math.min(index + 1, STEPS.length - 1)]);
  const firstCommand = t('Lumina, next slide');

  return (
    <>
      {rect && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed z-[67] rounded-xl ring-4 ring-violet-500/70 transition-all duration-300"
          style={{ left: rect.left - 4, top: rect.top - 4, width: rect.width + 8, height: rect.height + 8 }}
        />
      )}
      <div
        role="dialog"
        aria-modal="false"
        aria-labelledby="walkthrough-title"
        data-testid="walkthrough"
        data-step={step}
        className="fixed z-[68] rounded-2xl border border-violet-200 bg-white p-4 shadow-modal"
        style={{ left, top, width }}
      >
        <div className="flex items-start gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-violet-700">
            {t('Getting started · {n} of {total}', { n: index + 1, total: STEPS.length })}
          </span>
          <button
            type="button"
            onClick={finish}
            aria-label={t('Close the walkthrough')}
            data-testid="walkthrough-close"
            className="ml-auto -mr-1 -mt-1 flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {step === 'live' && (
          <>
            <h2 id="walkthrough-title" className="mt-1 text-sm font-semibold text-slate-900">
              {t('Turn on Live lesson')}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              {t('Lumina listens while you teach, writes tidy notes on their own slide, and does what you ask when you start with “Lumina”. Lumina keeps no audio recordings.')}
            </p>
            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                data-testid="walkthrough-turn-on"
                onClick={onTurnOnLive}
                className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-700"
              >
                <Mic className="h-3.5 w-3.5" /> {t('Turn it on')}
              </button>
              <button type="button" onClick={finish} className="h-8 whitespace-nowrap rounded-lg px-2 text-xs font-medium text-slate-600 hover:bg-slate-100">
                {t('Not now')}
              </button>
            </div>
          </>
        )}

        {step === 'say' && (
          <>
            <h2 id="walkthrough-title" className="mt-1 text-sm font-semibold text-slate-900">
              {success ? t('Lumina heard you') : t('Try your first command')}
            </h2>
            {success ? (
              <p data-testid="walkthrough-success" className="mt-1 flex items-start gap-1.5 text-xs leading-relaxed text-slate-700">
                <Check className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-emerald-600" />
                <span>
                  {t('“Lumina, {heard}”', { heard: success.heard })} → <span className="font-semibold">{success.title}</span>
                </span>
              </p>
            ) : (
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                {canListen
                  ? t('Say it out loud: “{text}”. What Lumina hears shows in the panel, and what it did appears underneath.', { text: firstCommand })
                  : t('This browser can’t hear you, so type commands in the panel instead. Try this one:')}
              </p>
            )}
            {!success && (
              <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-slate-50 px-2.5 py-2 text-[11px] leading-snug text-slate-600">
                <Undo2 className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-slate-500" />
                {t('Every voice action can be undone: say “Lumina, undo” or press Undo on the note that appears.')}
              </p>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {success ? (
                <button
                  type="button"
                  onClick={next}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-violet-600 px-3 text-xs font-semibold text-white hover:bg-violet-700"
                >
                  {t('Next')} <ArrowRight className="h-3.5 w-3.5" />
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    data-testid="walkthrough-try"
                    onClick={() => onTryCommand(firstCommand)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-violet-200 px-3 text-xs font-semibold text-violet-700 hover:bg-violet-50"
                  >
                    <Keyboard className="h-3.5 w-3.5" /> {canListen ? t('Run it without speaking') : t('Run it for me')}
                  </button>
                  <button type="button" onClick={next} className="h-8 whitespace-nowrap rounded-lg px-2 text-xs font-medium text-slate-600 hover:bg-slate-100">
                    {t('Skip')}
                  </button>
                </>
              )}
            </div>
          </>
        )}

        {step === 'list' && (
          <>
            <h2 id="walkthrough-title" className="mt-1 text-sm font-semibold text-slate-900">
              {t('Everything you can say')}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              {t('This button lists the commands with examples, and what Lumina did with your last few. You can also just ask in your own words.')}
            </p>
            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                data-testid="walkthrough-open-list"
                onClick={() => {
                  onOpenCheatSheet();
                  next();
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-violet-600 px-3 text-xs font-semibold text-white hover:bg-violet-700"
              >
                <CircleHelp className="h-3.5 w-3.5" /> {t('Show me the list')}
              </button>
              <button type="button" onClick={next} className="h-8 whitespace-nowrap rounded-lg px-2 text-xs font-medium text-slate-600 hover:bg-slate-100">
                {t('Next')}
              </button>
            </div>
          </>
        )}

        {step === 'done' && (
          <>
            <h2 id="walkthrough-title" className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-slate-900">
              <PartyPopper className="h-4 w-4 text-violet-600" /> {t('You’re ready')}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              {t('Teach as usual. Pause listening any time with the pause button, and end Live lesson when class is over; the notes stay on their slide.')}
            </p>
            <p className="mt-1.5 text-[11px] text-slate-500">
              {t('To see this again, open the command palette (Ctrl+K) and search “walkthrough”.')}
            </p>
            <div className="mt-3">
              <button
                type="button"
                data-testid="walkthrough-finish"
                onClick={finish}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-violet-600 px-3 text-xs font-semibold text-white hover:bg-violet-700"
              >
                {t('Start teaching')}
              </button>
            </div>
          </>
        )}

        <div className="mt-3 flex gap-1" aria-hidden="true">
          {STEPS.map((s, i) => (
            <span key={s} className={`h-1 flex-1 rounded-full ${i <= index ? 'bg-violet-500' : 'bg-slate-200'}`} />
          ))}
        </div>
      </div>
    </>
  );
};
