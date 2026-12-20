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
  onFinal: (text: string) => void;
}): { status: LiveSpeechStatus; interim: string; error: string | null; supported: boolean } {
  const { active, paused = false, lang } = opts;
  const [status, setStatus] = useState<LiveSpeechStatus>('off');
  const [interim, setInterim] = useState('');
  const [error, setError] = useState<string | null>(null);
  const onFinalRef = useRef(opts.onFinal);
  onFinalRef.current = opts.onFinal;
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
      rec.maxAlternatives = 1;
      rec.lang = lang;
      rec.onstart = () => {
        setStatus('listening');
        setError(null);
      };
      rec.onresult = (ev) => {
        failures = 0;
        let pending = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const result = ev.results[i];
          const text = result[0]?.transcript?.trim() || '';
          if (!text) continue;
          if (result.isFinal) {
            onFinalRef.current(text);
          } else {
            pending = pending ? `${pending} ${text}` : text;
          }
        }
        setInterim(pending);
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
  }, [active, paused, lang]);

  return { status, interim, error, supported };
}
