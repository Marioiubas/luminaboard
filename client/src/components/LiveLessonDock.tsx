import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  CircleHelp,
  Eye,
  Keyboard,
  Loader2,
  Mic,
  MicOff,
  Pause,
  Play,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { LiveNotesDoc, LiveNotesState, QuizDelivery } from '../../../shared/types';
import { LiveSpeechStatus } from '../hooks/useLiveSpeech';
import { t } from '../i18n';
import type { VoiceLogEntry } from './VoiceCheatSheet';

export const SPEECH_LANGUAGES: Array<{ code: string; label: string }> = [
  { code: 'en-US', label: t('English (US)') },
  { code: 'en-GB', label: t('English (UK)') },
  { code: 'es-ES', label: t('Español') },
  { code: 'fr-FR', label: t('Français') },
  { code: 'de-DE', label: t('Deutsch') },
  { code: 'it-IT', label: t('Italiano') },
  { code: 'pt-BR', label: t('Português (BR)') },
  { code: 'ro-RO', label: t('Română') },
  { code: 'nl-NL', label: t('Nederlands') },
  { code: 'pl-PL', label: t('Polski') },
  { code: 'el-GR', label: 'Ελληνικά' },
];

interface Props {
  liveNotes: LiveNotesState;
  speechStatus: LiveSpeechStatus;
  interim: string;
  speechError: string | null;
  lastHeard: string;
  paused: boolean;
  lang: string;
  onLangChange: (lang: string) => void;
  onPauseToggle: () => void;
  onStop: () => void;
  onShowNotesSlide: () => void;
  onTypeLine: (text: string) => void;
  onEditDoc: (doc: LiveNotesDoc) => void;
  onClear: () => void;
  /** True while the teacher is looking at the Live notes slide itself. */
  viewingNotesSlide?: boolean;
  /** Words heard after "Lumina" while a command is being spoken; null when no command is in progress. */
  commandText?: string | null;
  /** Ask before anything is sent to students by voice. */
  confirmSends: boolean;
  onConfirmSendsChange: (value: boolean) => void;
  /** Act on instructions meant for Lumina even without her name. */
  listenAll?: boolean;
  onListenAllChange?: (value: boolean) => void;
  /** Offer formulas and graphs for what the teacher is explaining (never placed without a click). */
  followAlong?: boolean;
  onFollowAlongChange?: (value: boolean) => void;
  /** Where spoken quick tests go unless the teacher says otherwise. */
  quizDelivery: QuizDelivery;
  onQuizDeliveryChange: (value: QuizDelivery) => void;
  /** False while the connection to the classroom server is down. */
  connected?: boolean;
  /** Opens "What can I say?". */
  onOpenCheatSheet?: () => void;
  /** The latest "Lumina, …" command and what came of it, so teachers can see what Lumina did. */
  lastCommand?: VoiceLogEntry | null;
  /** Phase 18: talking with Lumina in one continuous voice session (she answers out loud). */
  realtime?: { state: string; reason?: string; lines: Array<{ who: 'teacher' | 'lumina'; text: string }>; speaking: boolean };
  onRealtimeToggle?: () => void;
}

function realtimeLabel(state: string, reason?: string): string {
  switch (state) {
    case 'connecting':
      return t('Connecting to Lumina…');
    case 'live':
      return t('Talking with Lumina');
    case 'reconnecting':
      return t('Reconnecting…');
    case 'unavailable':
      return reason && /allowance|όριο/i.test(reason) ? t('Today’s AI allowance is used up') : t('Live voice isn’t set up on this server');
    case 'error':
      return reason === 'mic-denied' ? t('Microphone blocked') : t('Live voice stopped. Try again.');
    default:
      return t('Talk with Lumina');
  }
}

// The examples now live with the cheat-sheet; re-exported for older imports.
export { VOICE_COMMAND_EXAMPLES } from './VoiceCheatSheet';

function statusLine(props: Props): { text: string; tone: 'live' | 'busy' | 'warn' | 'idle' } {
  const { speechStatus, liveNotes, paused } = props;
  if (props.connected === false) return { text: t('Connection lost. Reconnecting…'), tone: 'warn' };
  if (paused) return { text: t('Paused. Lumina is not listening.'), tone: 'idle' };
  if (speechStatus === 'blocked') return { text: t('Microphone blocked'), tone: 'warn' };
  if (speechStatus === 'unsupported') return { text: t('Voice needs Chrome or Edge. Type below instead.'), tone: 'warn' };
  if (speechStatus === 'starting') return { text: t('Starting the microphone…'), tone: 'busy' };
  if (liveNotes.writing) return { text: t('Writing notes…'), tone: 'busy' };
  if (liveNotes.lastError && /allowance|όριο AI/i.test(liveNotes.lastError)) {
    return { text: t('Today’s AI allowance is used up'), tone: 'warn' };
  }
  if (liveNotes.lastError) return { text: t('Couldn’t update notes. Retrying with the next sentence.'), tone: 'warn' };
  return { text: props.listenAll ? t('Always listening') : t('Listening'), tone: 'live' };
}

const OPEN_KEY = 'lumina.liveDockOpen';

export const LiveLessonDock: React.FC<Props> = (props) => {
  const {
    liveNotes,
    interim,
    speechError,
    lastHeard,
    paused,
    lang,
    onLangChange,
    onPauseToggle,
    onStop,
    onShowNotesSlide,
    onTypeLine,
    onEditDoc,
    onClear,
    speechStatus,
    viewingNotesSlide = false,
    commandText = null,
    confirmSends,
    onConfirmSendsChange,
    quizDelivery,
    onQuizDeliveryChange,
  } = props;
  // Folded at first: the board is what the class looks at. The teacher's choice is remembered.
  const [expanded, setExpanded] = useState(() => {
    try {
      return localStorage.getItem(OPEN_KEY) === '1';
    } catch {
      return false;
    }
  });
  const toggleExpanded = () => {
    try {
      localStorage.setItem(OPEN_KEY, expanded ? '0' : '1');
    } catch {
      // Private browsing: it holds until the page is closed.
    }
    setExpanded(!expanded);
  };
  const [typing, setTyping] = useState(speechStatus === 'unsupported');
  const [typed, setTyped] = useState('');
  const [editing, setEditing] = useState<{ section: number; point: number } | null>(null);
  const [editText, setEditText] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const status = statusLine(props);
  const sectionCount = liveNotes.doc.sections.length;
  const pointCount = liveNotes.doc.sections.reduce((n, s) => n + s.points.length + s.formulas.length, 0);

  useEffect(() => {
    if (speechStatus === 'unsupported') setTyping(true);
  }, [speechStatus]);

  // The notes slide already shows the notes, so fold the list away there; elsewhere it is as the teacher left it.
  useEffect(() => {
    if (!viewingNotesSlide) return;
    setExpanded(false);
    return () => {
      try {
        setExpanded(localStorage.getItem(OPEN_KEY) === '1');
      } catch {
        // Private browsing: it stays folded.
      }
    };
  }, [viewingNotesSlide]);

  // Follow the newest note unless the teacher is editing.
  useEffect(() => {
    if (editing || !listRef.current) return;
    listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [pointCount, editing]);

  const removePoint = (si: number, pi: number) => {
    const sections = liveNotes.doc.sections
      .map((s, i) => (i === si ? { ...s, points: s.points.filter((_, j) => j !== pi) } : s))
      .filter((s) => s.points.length > 0 || s.formulas.length > 0);
    onEditDoc({ ...liveNotes.doc, sections });
  };
  const removeFormula = (si: number, fi: number) => {
    const sections = liveNotes.doc.sections
      .map((s, i) => (i === si ? { ...s, formulas: s.formulas.filter((_, j) => j !== fi) } : s))
      .filter((s) => s.points.length > 0 || s.formulas.length > 0);
    onEditDoc({ ...liveNotes.doc, sections });
  };
  const removeSection = (si: number) => {
    onEditDoc({ ...liveNotes.doc, sections: liveNotes.doc.sections.filter((_, i) => i !== si) });
  };
  const saveEdit = () => {
    if (!editing) return;
    const text = editText.trim();
    if (!text) {
      removePoint(editing.section, editing.point);
    } else {
      const sections = liveNotes.doc.sections.map((s, i) =>
        i === editing.section ? { ...s, points: s.points.map((p, j) => (j === editing.point ? text : p)) } : s
      );
      onEditDoc({ ...liveNotes.doc, sections });
    }
    setEditing(null);
  };

  const toneClass =
    status.tone === 'live'
      ? 'bg-rose-600'
      : status.tone === 'busy'
        ? 'bg-indigo-600'
        : status.tone === 'warn'
          ? 'bg-amber-500'
          : 'bg-slate-400';
  const heard = interim || lastHeard;

  return (
    <section
      role="region"
      data-live-panel
      aria-label={t('Live lesson')}
      className="pointer-events-auto w-[min(420px,calc(100vw-32px))] rounded-2xl border border-slate-200 bg-white/95 shadow-float backdrop-blur"
    >
      {/* Status row */}
      <div className="flex cursor-grab touch-none items-center gap-2 px-3 pt-2.5 active:cursor-grabbing">
        <span className="relative flex h-2.5 w-2.5 flex-shrink-0" aria-hidden="true">
          {status.tone === 'live' && (
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-500 opacity-60" />
          )}
          <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${toneClass}`} />
        </span>
        <span className="sr-only">{t('Live lesson')}</span>
        <span className="min-w-0 truncate text-xs font-semibold text-slate-800" role="status" aria-live="polite" title={status.text}>
          {status.text}
          {status.tone === 'busy' && liveNotes.writing && (
            <Loader2 className="ml-1 inline h-3 w-3 animate-spin text-indigo-600" />
          )}
        </span>
        <div className="ml-auto flex items-center gap-1">
          {props.onOpenCheatSheet && (
            <button
              type="button"
              onClick={props.onOpenCheatSheet}
              data-testid="open-voice-help"
              title={t('What can I say?')}
              aria-label={t('What can I say?')}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-violet-700 hover:bg-violet-50"
            >
              <CircleHelp className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onPauseToggle}
            title={`${paused ? t('Resume listening') : t('Pause listening')} (M)`}
            aria-label={paused ? t('Resume listening') : t('Pause listening')}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
          >
            {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setTyping((v) => !v)}
            title={t('Type instead of speaking')}
            aria-label={t('Type instead of speaking')}
            aria-pressed={typing}
            className={`flex h-7 w-7 items-center justify-center rounded-lg hover:bg-slate-100 ${
              typing ? 'text-indigo-700' : 'text-slate-600'
            }`}
          >
            <Keyboard className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={toggleExpanded}
            title={expanded ? t('Hide notes') : t('Show notes')}
            aria-label={expanded ? t('Hide notes') : t('Show notes')}
            aria-expanded={expanded}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
          >
            {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={onStop}
            title={t('End live lesson')}
            aria-label={t('End live lesson')}
            className="inline-flex h-7 items-center gap-1 rounded-lg bg-slate-900 px-2 text-[11px] font-semibold text-white hover:bg-slate-700"
          >
            <Square className="h-3 w-3" />
            {t('End')}
          </button>
        </div>
      </div>

      {props.onRealtimeToggle && props.realtime && (() => {
        const rt = props.realtime;
        const on = rt.state === 'connecting' || rt.state === 'live' || rt.state === 'reconnecting';
        const last = rt.lines.slice(-2);
        // Folded, the dock must stay small: typing takes the strip's place unless a session is
        // running. Every Live lesson tries Gemini first; when it is not available
        // or fails, the browser listener takes over, and the reason shows in the opened dock.
        if (!expanded && !on && typing) return null;
        return (
          <div className="mx-3 mt-2 rounded-xl border border-violet-200 bg-violet-50/70 px-2.5 py-1.5" data-testid="realtime-strip">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={props.onRealtimeToggle}
                data-testid="realtime-toggle"
                aria-pressed={on}
                className={`inline-flex h-7 flex-shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-[11px] font-semibold ${
                  on ? 'bg-violet-700 text-white hover:bg-violet-800' : 'bg-white text-violet-800 ring-1 ring-violet-300 hover:bg-violet-100'
                }`}
              >
                {on ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                {on ? t('Stop talking') : t('Talk with Lumina')}
              </button>
              <span className="min-w-0 line-clamp-2 text-[11px] text-violet-900" role="status" aria-live="polite" data-testid="realtime-state">
                {rt.state === 'connecting' || rt.state === 'reconnecting' ? <Loader2 className="mr-1 inline h-3 w-3 animate-spin" /> : null}
                {on || rt.state === 'unavailable' || rt.state === 'error' ? on && paused ? t('Microphone off') : rt.state === 'live' && !props.listenAll ? t('Say “Lumina” first') : realtimeLabel(rt.state, rt.reason) : ''}
                {rt.speaking ? <Sparkles className="ml-1 inline h-3 w-3 animate-pulse text-violet-600" /> : null}
              </span>
            </div>
            {on && last.length > 0 && (
              <div className="mt-1 space-y-0.5" data-testid="realtime-lines">
                {last.map((l, i) => (
                  <p key={i} className={`truncate text-[11px] ${l.who === 'lumina' ? 'text-violet-800' : 'text-slate-600'}`}>
                    <span className="font-semibold">{l.who === 'lumina' ? 'Lumina' : t('You')}:</span> {l.text}
                  </p>
                ))}
              </div>
            )}
          </div>
        );
      })()}

      {/* What Lumina heard */}
      <div className="px-3 pb-2 pt-1.5">
        {/* Folded with the typing box open, the box takes this line's place to keep the dock short. */}
        {!(typing && !expanded) && !(!expanded && props.realtime?.state === 'live' && commandText === null) && (commandText !== null ? (
          <div
            role="status"
            className="flex min-h-[32px] items-start gap-2 rounded-lg bg-violet-50 px-2.5 py-1.5 text-xs ring-1 ring-violet-200"
          >
            <Sparkles className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-violet-600" />
            <span className="line-clamp-2 text-violet-900">
              <span className="font-semibold">{t('Command:')}{' '}</span>
              {commandText || t('listening…')}
            </span>
          </div>
        ) : (
        <div
          className="flex min-h-[32px] items-start gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs"
          title={t('What Lumina heard')}
        >
          {paused ? (
            <MicOff className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-slate-400" />
          ) : (
            <Mic className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-rose-600" />
          )}
          <span className={`line-clamp-2 ${interim ? 'text-slate-900' : 'text-slate-500'}`}>
            {heard
              ? heard
              : speechStatus === 'unsupported'
                ? t('This browser can’t turn speech into text. Use Chrome or Edge, or type below.')
                : t('Start teaching. Say “Lumina, …” for a command.')}
          </span>
        </div>
        ))}
        {props.lastCommand && commandText === null && !(typing && !expanded) && (
          <p
            data-testid="voice-last-result"
            className="mt-1 flex items-center gap-1.5 truncate px-1 text-[11px] text-slate-600"
            title={`${props.lastCommand.heard} → ${props.lastCommand.title}`}
          >
            <span
              className={`h-1.5 w-1.5 flex-shrink-0 rounded-full ${
                props.lastCommand.status === 'done'
                  ? 'bg-emerald-500'
                  : props.lastCommand.status === 'error'
                    ? 'bg-rose-500'
                    : props.lastCommand.status === 'confirm'
                      ? 'bg-amber-500'
                      : 'bg-violet-500'
              }`}
              aria-hidden="true"
            />
            {/* What came of it matters more than the words: those are the first to be cut short. */}
            <span className="flex min-w-0 flex-1 gap-1">
              <span className="min-w-0 truncate" title={props.lastCommand.heard || undefined}>
                <span className="text-slate-500">{t('Last command:')}</span>
                {props.lastCommand.heard ? ' ' + t('“{text}”', { text: props.lastCommand.heard }) : ''}
              </span>
              {props.lastCommand.heard ? <span aria-hidden="true">→</span> : null}
              <span className="max-w-[60%] shrink-0 truncate font-medium text-slate-800" title={props.lastCommand.title}>{props.lastCommand.title}</span>
            </span>
          </p>
        )}
        {props.connected === false && (
          <p role="status" className="mt-1.5 text-[11px] leading-snug text-amber-700">
            {t('Notes and voice commands pause until LuminaBoard reconnects. Keep teaching; what you say is caught up when it’s back.')}
          </p>
        )}
        {liveNotes.lastError && /allowance|όριο AI/i.test(liveNotes.lastError) && (
          <p role="status" className="mt-1.5 text-[11px] leading-snug text-amber-700">{liveNotes.lastError}</p>
        )}
        {speechError && speechStatus !== 'unsupported' && (
          <p className="mt-1.5 text-[11px] leading-snug text-amber-700">{speechError}</p>
        )}
        {typing && (
          <form
            className={`${typing && !expanded ? '' : 'mt-2 '}flex gap-1.5`}
            onSubmit={(e) => {
              e.preventDefault();
              const text = typed.trim();
              if (!text) return;
              onTypeLine(text);
              setTyped('');
            }}
          >
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={t('Type a sentence you said…')}
              aria-label={t('Type a sentence you said')}
              className="h-8 min-w-0 flex-1 rounded-lg border border-slate-300 px-2.5 text-xs focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
            />
            <button
              type="submit"
              className="h-8 rounded-lg bg-indigo-600 px-3 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              {t('Add')}
            </button>
          </form>
        )}
      </div>

      {expanded && (
        <div className="border-t border-slate-100">
          <div className="flex items-center gap-2 px-3 pt-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              {t('Notes')}{' '}{pointCount > 0 ? `· ${pointCount}` : ''}
            </span>
            {liveNotes.lastLatencyMs !== null && !liveNotes.lastError && (
              <span className="font-mono text-[11px] tabular-nums text-slate-500" title={t('Time from your sentence to the notes updating')}>
                {(liveNotes.lastLatencyMs / 1000).toFixed(1)}s
              </span>
            )}
            <div className="ml-auto flex items-center gap-1">
              <button
                type="button"
                onClick={onShowNotesSlide}
                className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-50"
              >
                <Eye className="h-3.5 w-3.5" />
                {t('Show on board')}
              </button>
              {sectionCount > 0 &&
                (confirmClear ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClear();
                      setConfirmClear(false);
                    }}
                    onBlur={() => setConfirmClear(false)}
                    className="h-7 rounded-lg bg-rose-600 px-2 text-[11px] font-semibold text-white hover:bg-rose-700"
                  >
                    {t('Clear all notes?')}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    title={t('Clear all notes')}
                    aria-label={t('Clear all notes')}
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                ))}
            </div>
          </div>
          <div ref={listRef} className="custom-scrollbar max-h-[34vh] overflow-y-auto px-3 pb-3 pt-1">
            {sectionCount === 0 ? (
              <p className="py-2 text-xs leading-relaxed text-slate-500">
                {t('Definitions, key facts, examples and formulas you say will be written here and on the “Live notes” slide. Click a note to fix it.')}
              </p>
            ) : (
              liveNotes.doc.sections.map((section, si) => (
                <div key={section.id} className="group/section mt-2">
                  <div className="flex items-center gap-1">
                    <h3 className="text-xs font-bold text-indigo-700">{section.heading}</h3>
                    <button
                      type="button"
                      onClick={() => removeSection(si)}
                      title={t('Delete section {heading}', { heading: section.heading })}
                      aria-label={t('Delete section {heading}', { heading: section.heading })}
                      className="ml-auto flex h-5 w-5 items-center justify-center rounded text-slate-400 opacity-0 hover:bg-rose-50 hover:text-rose-700 focus:opacity-100 group-hover/section:opacity-100"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                  <ul className="mt-1 space-y-0.5">
                    {section.points.map((point, pi) => (
                      <li key={`${section.id}-${pi}`} className="group/point flex items-start gap-1.5 text-xs leading-snug text-slate-800">
                        <span className="mt-[5px] h-1 w-1 flex-shrink-0 rounded-full bg-slate-400" aria-hidden="true" />
                        {editing && editing.section === si && editing.point === pi ? (
                          <input
                            autoFocus
                            value={editText}
                            onChange={(e) => setEditText(e.target.value)}
                            onBlur={saveEdit}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') saveEdit();
                              if (e.key === 'Escape') setEditing(null);
                            }}
                            aria-label={t('Edit note')}
                            className="h-6 min-w-0 flex-1 rounded border border-indigo-300 px-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-100"
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditing({ section: si, point: pi });
                              setEditText(point);
                            }}
                            className="flex-1 rounded px-0.5 text-left hover:bg-slate-100"
                            title={t('Click to edit')}
                          >
                            {point}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => removePoint(si, pi)}
                          title={t('Delete note')}
                          aria-label={t('Delete note: {point}', { point })}
                          className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded text-slate-400 opacity-0 hover:bg-rose-50 hover:text-rose-700 focus:opacity-100 group-hover/point:opacity-100"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </li>
                    ))}
                    {section.formulas.map((f, fi) => (
                      <li key={`${section.id}-f${fi}`} className="group/point flex items-center gap-1.5 text-xs">
                        <code className="flex-1 rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[11px] text-indigo-900">{f}</code>
                        <button
                          type="button"
                          onClick={() => removeFormula(si, fi)}
                          title={t('Delete formula')}
                          aria-label={t('Delete formula {f}', { f })}
                          className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded text-slate-400 opacity-0 hover:bg-rose-50 hover:text-rose-700 focus:opacity-100 group-hover/point:opacity-100"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))
            )}
          </div>
          <div className="flex items-center gap-2 border-t border-slate-100 px-3 py-2">
            <label htmlFor="live-lang" className="text-[11px] text-slate-500">
              {t('Language')}
            </label>
            <select
              id="live-lang"
              value={lang}
              onChange={(e) => onLangChange(e.target.value)}
              className="h-7 rounded-md border border-slate-200 bg-white px-1.5 text-[11px] text-slate-700"
            >
              {!SPEECH_LANGUAGES.some((l) => l.code === lang) && <option value={lang}>{lang}</option>}
              {SPEECH_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
            {liveNotes.providerUsed && (
              <span className="ml-auto truncate text-[11px] text-slate-500" title={liveNotes.providerUsed}>
                {liveNotes.providerUsed === 'Offline notes' ? t('Offline notes (no AI key)') : liveNotes.providerUsed}
              </span>
            )}
          </div>
          <div className="border-t border-slate-100 px-3 py-2">
            <div className="flex items-center gap-2">
              {props.onOpenCheatSheet && (
                <button
                  type="button"
                  onClick={props.onOpenCheatSheet}
                  className="inline-flex h-7 items-center gap-1 rounded-md px-1.5 text-[11px] font-semibold text-violet-700 hover:bg-violet-50"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {t('Voice commands')}
                </button>
              )}
              <label className="ml-auto inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-600">
                <input
                  type="checkbox"
                  checked={confirmSends}
                  onChange={(e) => onConfirmSendsChange(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-violet-600"
                />
                {t('Ask before sending to students')}
              </label>
            </div>
            {props.onListenAllChange && (
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                <label
                  className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-600"
                  title={t('Lumina acts on sentences meant for her without hearing her name. Talk to students and explanations are left alone.')}
                >
                  <input
                    type="checkbox"
                    checked={Boolean(props.listenAll)}
                    onChange={(e) => props.onListenAllChange?.(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-violet-600"
                  />
                  {t('Act without hearing “Lumina”')}
                </label>
                {props.onFollowAlongChange && (
                  <label
                    className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-600"
                    title={t('While you explain, Lumina offers the formula or graph. Nothing goes on the board until you place it.')}
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(props.followAlong)}
                      disabled={!props.listenAll}
                      onChange={(e) => props.onFollowAlongChange?.(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-violet-600"
                    />
                    {t('Suggest formulas and graphs')}
                  </label>
                )}
              </div>
            )}
            <div className="mt-1.5 flex items-center gap-2">
              <span id="quiz-delivery-label" className="text-[11px] text-slate-600">
                {t('Quick tests go to')}
              </span>
              <div role="radiogroup" aria-labelledby="quiz-delivery-label" className="ml-auto inline-flex rounded-lg bg-slate-100 p-0.5">
                {(
                  [
                    ['screen', t('My screen')],
                    ['devices', t('Students’ devices')],
                  ] as Array<[QuizDelivery, string]>
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={quizDelivery === value}
                    onClick={() => onQuizDeliveryChange(value)}
                    className={`h-6 rounded-md px-2 text-[11px] font-semibold ${
                      quizDelivery === value ? 'bg-white text-violet-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
