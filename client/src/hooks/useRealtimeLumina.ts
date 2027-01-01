import { AudioGate, MIC_MAX_BUFFERED_BYTES, PLAYBACK_MAX_AHEAD_S } from '@shared/audioFlow';
import { Downsampler } from '@shared/resample';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ClientWSMessage } from '@shared/types';
import { RT_INPUT_RATE, RT_OUTPUT_RATE, type RealtimeServerMessage, type RealtimeState } from '@shared/realtime';

/**
 * Phase 18: Lumina as a live voice partner. The microphone streams to the server (which holds
 * the Gemini Live session), Lumina's voice plays back as it arrives, and the teacher can talk
 * over her at any time (her audio stops at once). Tool calls are handed to the caller, which
 * runs them on the board and reports what really happened.
 */

export interface RealtimeLine {
  who: 'teacher' | 'lumina';
  text: string;
}

interface Options {
  send: (msg: ClientWSMessage) => void;
  onRealtime: (fn: (m: RealtimeServerMessage) => void) => () => void;
  onToolCall: (m: Extract<RealtimeServerMessage, { type: 'rt:tool_call' }>, heard: string) => void;
  onToolCancel?: (callIds: string[]) => void;
  /** A command takes a while to prepare; `over`: nothing came of it. */
  onWorking?: (callId: string, command: string, over: boolean) => void;
  /** The teacher's words have begun to arrive. */
  onHearing?: () => void;
  /** A finished stretch of what the teacher said (Gemini's transcript), for the lesson notes. */
  onHeard?: (text: string) => void;
  /** Phase 21: bytes waiting on the classroom socket; microphone audio is dropped while it is backed up. */
  socketBuffered?: () => number;
  /** Phase 21: whether the classroom socket is connected; after a reconnect the session is taken back. */
  connected?: boolean;
  /** The teacher paused listening: the microphone is off and nothing of the room is sent. */
  paused?: boolean;
  /** Lumina acts only on what is said with her name. */
  byName?: boolean;
}

/** The teacher's words count as one sentence once nothing new has arrived for this long. */
const HEARD_PAUSE_MS = 1200;

/** Collects microphone samples off the audio thread. */
const WORKLET = `
class LuminaMic extends AudioWorkletProcessor {
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch && ch.length) this.port.postMessage(ch.slice(0));
    return true;
  }
}
registerProcessor('lumina-mic', LuminaMic);
`;

/** 100 ms of 16 kHz audio per message. */
const CHUNK = RT_INPUT_RATE / 10;

function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

function fromBase64(b64: string): Uint8Array {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export function useRealtimeLumina({ send, onRealtime, onToolCall, onToolCancel, onWorking, onHearing, onHeard, socketBuffered, connected, paused = false, byName = false }: Options) {
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const byNameRef = useRef(byName);
  byNameRef.current = byName;
  const micGateRef = useRef(new AudioGate(MIC_MAX_BUFFERED_BYTES));
  const socketBufferedRef = useRef(socketBuffered);
  socketBufferedRef.current = socketBuffered;
  const [state, setState] = useState<RealtimeState | 'off'>('off');
  const [reason, setReason] = useState<string | undefined>();
  const [lines, setLines] = useState<RealtimeLine[]>([]);
  const [speaking, setSpeaking] = useState(false);

  const ctxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nodeRef = useRef<AudioWorkletNode | null>(null);
  const pendingRef = useRef<number[]>([]);
  const playAtRef = useRef(0);
  const sourcesRef = useRef(new Set<AudioBufferSourceNode>());
  const heardRef = useRef('');
  const onToolCallRef = useRef(onToolCall);
  onToolCallRef.current = onToolCall;
  const onToolCancelRef = useRef(onToolCancel);
  onToolCancelRef.current = onToolCancel;
  const onWorkingRef = useRef(onWorking);
  onWorkingRef.current = onWorking;
  const onHearingRef = useRef(onHearing);
  onHearingRef.current = onHearing;
  const onHeardRef = useRef(onHeard);
  onHeardRef.current = onHeard;
  const activeRef = useRef(false);
  // Gemini sends the teacher's words in small pieces: they are joined into sentences for the notes.
  const utteranceRef = useRef('');
  const utteranceTimerRef = useRef<number | undefined>(undefined);
  const flushHeard = useCallback(() => {
    if (utteranceTimerRef.current) window.clearTimeout(utteranceTimerRef.current);
    utteranceTimerRef.current = undefined;
    const text = utteranceRef.current.replace(/\s+/g, ' ').trim();
    utteranceRef.current = '';
    if (text) onHeardRef.current?.(text);
  }, []);

  const stopPlayback = useCallback(() => {
    sourcesRef.current.forEach((s) => {
      try {
        s.stop();
      } catch {
        /* already ended */
      }
    });
    sourcesRef.current.clear();
    playAtRef.current = 0;
    setSpeaking(false);
  }, []);

  const play = useCallback((b64: string) => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    const bytes = fromBase64(b64);
    const pcm = new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.length / 2));
    if (!pcm.length) return;
    const buf = ctx.createBuffer(1, pcm.length, RT_OUTPUT_RATE);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < pcm.length; i++) ch[i] = pcm[i] / 32768;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    // Far too much queued already (a stalled link delivered a burst): skip, the moment has passed.
    if (playAtRef.current - ctx.currentTime > PLAYBACK_MAX_AHEAD_S) return;
    const at = Math.max(ctx.currentTime + 0.02, playAtRef.current);
    src.start(at);
    playAtRef.current = at + buf.duration;
    sourcesRef.current.add(src);
    setSpeaking(true);
    src.onended = () => {
      sourcesRef.current.delete(src);
      if (!sourcesRef.current.size) setSpeaking(false);
    };
  }, []);

  const release = useCallback(() => {
    flushHeard();
    activeRef.current = false;
    nodeRef.current?.disconnect();
    nodeRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    stopPlayback();
    void ctxRef.current?.close().catch(() => undefined);
    ctxRef.current = null;
    pendingRef.current = [];
  }, [flushHeard, stopPlayback]);

  useEffect(
    () =>
      onRealtime((m) => {
        switch (m.type) {
          case 'rt:status':
            setState(m.state);
            setReason(m.reason);
            if (m.state === 'closed' || m.state === 'error' || m.state === 'unavailable') release();
            break;
          case 'rt:audio':
            play(m.data);
            break;
          case 'rt:interrupted':
            // The teacher talked over Lumina: she stops at once.
            stopPlayback();
            break;
          case 'rt:transcript':
            if (m.who === 'teacher') {
              onHearingRef.current?.();
              heardRef.current = `${heardRef.current}${m.text}`.slice(-400);
              utteranceRef.current = `${utteranceRef.current}${m.text}`.slice(-2000);
              if (utteranceTimerRef.current) window.clearTimeout(utteranceTimerRef.current);
              utteranceTimerRef.current = window.setTimeout(flushHeard, HEARD_PAUSE_MS);
            } else {
              flushHeard();
            }
            setLines((prev) => {
              const last = prev[prev.length - 1];
              if (last && last.who === m.who) return [...prev.slice(0, -1), { who: m.who, text: `${last.text}${m.text}`.slice(-400) }];
              return [...prev.slice(-5), { who: m.who, text: m.text }];
            });
            break;
          case 'rt:turn_done':
            flushHeard();
            heardRef.current = '';
            break;
          case 'rt:tool_call':
            onToolCallRef.current(m, heardRef.current.trim());
            break;
          case 'rt:working':
            onWorkingRef.current?.(m.callId, m.command, Boolean(m.over));
            break;
          case 'rt:tool_cancel':
            onToolCancelRef.current?.(m.callIds);
            break;
        }
      }),
    [flushHeard, onRealtime, play, release, stopPlayback]
  );

  const start = useCallback(async () => {
    if (activeRef.current) return;
    activeRef.current = true;
    setReason(undefined);
    setLines([]);
    setState('connecting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      });
      if (!activeRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      stream.getAudioTracks().forEach((t) => (t.enabled = !pausedRef.current));
      const ctx = new AudioContext();
      ctxRef.current = ctx;
      // Started outside a click the context can begin suspended: then no microphone audio flows.
      if (ctx.state === 'suspended') await ctx.resume().catch(() => undefined);
      const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }));
      await ctx.audioWorklet.addModule(url);
      URL.revokeObjectURL(url);
      const node = new AudioWorkletNode(ctx, 'lumina-mic');
      nodeRef.current = node;
      const down = new Downsampler(ctx.sampleRate, RT_INPUT_RATE);
      node.port.onmessage = (ev: MessageEvent<Float32Array>) => {
        if (pausedRef.current) return;
        const out = pendingRef.current;
        for (const v of down.push(ev.data)) out.push(v);
        while (out.length >= CHUNK) {
          const pcm = Int16Array.from(out.splice(0, CHUNK));
          // Phase 21: drop, don't queue, while the socket is backed up or down; stale audio only delays Lumina.
          if (micGateRef.current.allow(socketBufferedRef.current?.() ?? 0)) send({ type: 'rt:audio', data: toBase64(new Uint8Array(pcm.buffer)) });
        }
      };
      ctx.createMediaStreamSource(stream).connect(node);
      send({ type: 'rt:start', byName: byNameRef.current });
    } catch (err) {
      release();
      setState('error');
      setReason(err instanceof Error && err.name === 'NotAllowedError' ? 'mic-denied' : err instanceof Error ? err.message : 'error');
    }
  }, [release, send]);

  const stop = useCallback(() => {
    send({ type: 'rt:stop' });
    release();
    setState('off');
  }, [release, send]);

  useEffect(() => () => release(), [release]);

  // Paused: the microphone itself is switched off, not only what is made of it.
  useEffect(() => {
    if (!activeRef.current) return;
    streamRef.current?.getAudioTracks().forEach((t) => (t.enabled = !paused));
    pendingRef.current = [];
    if (!paused) return;
    stopPlayback();
    send({ type: 'rt:audio_end' });
  }, [paused, send, stopPlayback]);

  // Phase 21: the classroom socket came back while Lumina was listening: take the session back
  // (the server keeps it for a short while, with the same conversation).
  const wasConnectedRef = useRef(connected);
  useEffect(() => {
    const was = wasConnectedRef.current;
    wasConnectedRef.current = connected;
    if (connected && was === false && activeRef.current && streamRef.current) send({ type: 'rt:start', byName: byNameRef.current });
  }, [connected, send]);

  return { state, reason, lines, speaking, start, stop, active: state !== 'off' && state !== 'closed' && state !== 'error' && state !== 'unavailable' };
}
