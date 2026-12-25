import { useEffect, useRef, useState } from 'react';
import { t } from '../i18n';

interface SpeechAlternative {
  transcript: string;
}
interface SpeechResult {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechAlternative;
}
interface SpeechResultEvent {
  resultIndex: number;
  results: { length: number; [index: number]: SpeechResult };
}
interface SpeechErrorEvent {
  error: string;
}
interface BrowserSpeechRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onresult: ((ev: SpeechResultEvent) => void) | null;
  onerror: ((ev: SpeechErrorEvent) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type SpeechCtor = new () => BrowserSpeechRecognition;

export type LiveSpeechStatus = 'off' | 'starting' | 'listening' | 'paused' | 'unsupported' | 'blocked' | 'error';

export function getSpeechRecognitionCtor(): SpeechCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

/**
 * Keeps the browser's speech recognition running for as long as `active` is true. Browsers stop
 * recognition after silence or about a minute of audio, so it restarts itself until told to stop.
 * Finished sentences go to `onFinal`; the words still being recognised are returned as `interim`.
 */
export function useLiveSpeech(opts: {
  active: boolean;
  paused?: boolean;
  lang: string;
  /** `guesses`: what else the recogniser thought these same words could be, likeliest first. */
  onFinal: (text: string, guesses?: string[]) => void;
  /**
   * Speech that should act right away (a "Lumina, ..." command) is handed to `onFinal` as soon as the
   * teacher pauses, instead of waiting for the browser to finish the sentence. Browsers can take many
   * seconds to do that, especially in Greek, and sometimes only do it when the microphone stops.
   */
  isUrgent?: (text: string) => boolean;
  /** How long the words must stay unchanged before urgent speech counts as said. */
  urgentPauseMs?: number;
  /**
   * Urgent words that have held still for a moment, before they count as said: the caller can
   * start working on them early. They are not final, and may still change.
   */
  onPreview?: (text: string, guesses?: string[]) => void;
  /** How long urgent words must hold still before `onPreview` (default 450 ms). */
  previewPauseMs?: number;
}): { status: LiveSpeechStatus; interim: string; error: string | null; supported: boolean } {
  const { active, paused = false, lang } = opts;
  const [status, setStatus] = useState<LiveSpeechStatus>('off');
  const [interim, setInterim] = useState('');
  const [error, setError] = useState<string | null>(null);
  const onFinalRef = useRef(opts.onFinal);
  onFinalRef.current = opts.onFinal;
  const isUrgentRef = useRef(opts.isUrgent);
  isUrgentRef.current = opts.isUrgent;
  const urgentPauseMs = opts.urgentPauseMs ?? 1100;
  const onPreviewRef = useRef(opts.onPreview);
  onPreviewRef.current = opts.onPreview;
  const previewPauseMs = Math.min(opts.previewPauseMs ?? 450, urgentPauseMs - 100);
  const supported = getSpeechRecognitionCtor() !== null;

  useEffect(() => {
    if (!active) {
      setStatus('off');
      setInterim('');
      setError(null);
      return;
    }
    if (paused) {
      setStatus('paused');
      setInterim('');
      return;
    }
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setStatus('unsupported');
      return;
    }

    let stopped = false;
    let rec: BrowserSpeechRecognition | null = null;
    let restartTimer: number | undefined;
    let failures = 0;
    // Per recognition session: what was already handed on early for each result, and the words
    // still being recognised. Results are numbered per session, so both reset on every restart.
    let committed = new Map<number, string>();
    let pendingByIndex = new Map<number, string>();
    let guessesByIndex = new Map<number, string[]>();
    let urgentTimer: number | undefined;
    let previewTimer: number | undefined;

    const norm = (s: string) => s.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    /** Hands on a result once, or only the words added since it was handed on early. */
    const emit = (index: number, text: string) => {
      const before = committed.get(index);
      if (before === undefined) {
        committed.set(index, text);
        onFinalRef.current(text, guessesByIndex.get(index));
        return;
      }
      const a = norm(before);
      const b = norm(text);
      committed.set(index, text);
      if (b === a || !b.startsWith(a)) return; // same words, or reworded: don't run it twice
      const extraWords = b.slice(a.length).trim().split(' ').length;
      const words = text.trim().split(/\s+/);
      const extra = words.slice(Math.max(0, words.length - extraWords)).join(' ');
      if (extra) onFinalRef.current(extra);
    };
    const flushPending = (onlyUrgent: boolean) => {
      for (const [index, text] of pendingByIndex) {
        if (onlyUrgent && !isUrgentRef.current?.(text)) continue;
        if (committed.get(index) === text) continue;
        emit(index, text);
      }
    };

    const start = () => {
      if (stopped) return;
      try {
        rec = new Ctor();
      } catch {
        setStatus('error');
        setError(t('Speech recognition could not start.'));
        return;
      }
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 3;
      committed = new Map();
      pendingByIndex = new Map();
      guessesByIndex = new Map();
      rec.lang = lang;
      rec.onstart = () => {
        setStatus('listening');
        setError(null);
      };
      rec.onresult = (ev) => {
        failures = 0;
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const result = ev.results[i];
          let text = result[0]?.transcript?.trim() || '';
          // The recogniser often mishears the name "Lumina": prefer a close alternative that has it.
          const urgent = isUrgentRef.current;
          if (urgent && text && !urgent(text)) {
            for (let a = 1; a < (result.length || 0); a++) {
              const alt = result[a]?.transcript?.trim() || '';
              if (alt && urgent(alt)) {
                text = alt;
                break;
              }
            }
          }
          if (!text) continue;
          guessesByIndex.set(
            i,
            Array.from({ length: result.length || 0 }, (_, a) => result[a]?.transcript?.trim() || '').filter((g) => g && g !== text)
          );
          if (result.isFinal) {
            pendingByIndex.delete(i);
            emit(i, text);
          } else {
            pendingByIndex.set(i, text);
          }
        }
        setInterim(
          [...pendingByIndex.entries()]
            .filter(([i, text]) => committed.get(i) !== text)
            .map(([, text]) => text)
            .join(' ')
        );
        // A command acts as soon as the teacher pauses, without waiting for the sentence to finish.
        if (urgentTimer) window.clearTimeout(urgentTimer);
        if (previewTimer) window.clearTimeout(previewTimer);
        if (pendingByIndex.size && isUrgentRef.current && onPreviewRef.current) {
          previewTimer = window.setTimeout(() => {
            previewTimer = undefined;
            for (const [index, text] of pendingByIndex) {
              if (committed.get(index) === text || !isUrgentRef.current?.(text)) continue;
              onPreviewRef.current?.(text, guessesByIndex.get(index));
            }
          }, previewPauseMs);
        }
        if (pendingByIndex.size && isUrgentRef.current) {
          urgentTimer = window.setTimeout(() => {
            urgentTimer = undefined;
            flushPending(true);
            setInterim('');
          }, urgentPauseMs);
        }
      };
      rec.onerror = (ev) => {
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          stopped = true;
          setStatus('blocked');
          setError(t('Microphone access is blocked. Allow the microphone for this site, then turn Live lesson on again.'));
          return;
        }
        if (ev.error === 'no-speech' || ev.error === 'aborted') return; // normal pauses; onend restarts
        failures += 1;
        setError(
          ev.error === 'network'
            ? t('Speech recognition lost its connection. Retrying…')
            : t('Speech recognition stopped ({error}). Retrying…', { error: ev.error })
        );
      };
      rec.onend = () => {
        if (urgentTimer) window.clearTimeout(urgentTimer);
        if (previewTimer) window.clearTimeout(previewTimer);
        urgentTimer = undefined;
        previewTimer = undefined;
        // Words the browser never finished when it stopped would otherwise be lost.
        if (!stopped) flushPending(false);
        pendingByIndex = new Map();
        setInterim('');
        if (stopped) return;
        // Restart straight away after a normal stop; back off if it keeps failing.
        const delay = failures === 0 ? 0 : Math.min(8000, 500 * 2 ** Math.min(failures, 4));
        restartTimer = window.setTimeout(start, delay);
      };
      setStatus((s) => (s === 'listening' ? s : 'starting'));
      try {
        rec.start();
      } catch {
        failures += 1;
        restartTimer = window.setTimeout(start, 1000);
      }
    };

    start();
    return () => {
      stopped = true;
      if (urgentTimer) window.clearTimeout(urgentTimer);
      if (previewTimer) window.clearTimeout(previewTimer);
      if (restartTimer) window.clearTimeout(restartTimer);
      if (rec) {
        rec.onend = null;
        try {
          rec.abort();
        } catch {
          // already stopped
        }
      }
      setInterim('');
    };
  }, [active, paused, lang, urgentPauseMs, previewPauseMs]);

  return { status, interim, error, supported };
}
