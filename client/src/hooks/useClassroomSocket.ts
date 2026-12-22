import { KeepAlive } from '@shared/keepAlive';
import { useCallback, useEffect, useRef, useState } from 'react';
import { getLang } from '../i18n';
import {
  BoardElement,
  ClientWSMessage,
  CursorPresence,
  Point,
  QuizAggregatedResults,
  QuizSubmission,
  RoomState,
  ServerWSMessage,
  StrokeElement,
  QuickTestResult,
  UserRole,
  VoiceCommandResult,
} from '@shared/types';
import { ACK_WAIT_MS, type ActionAckResult } from '@shared/actionAck';
import { OperationTracker } from '../runtime/operations';
import { getOrCreateTabClientKey } from '../utils/aiSettingsStorage';
import type { RealtimeServerMessage } from '@shared/realtime';
import { OpJournal, journalKey } from '@shared/opJournal';
import { applyPagesLite } from '@shared/pageSync';

function upsertElementInRoom(
  prev: RoomState | null,
  pageId: string,
  element: BoardElement
): RoomState | null {
  if (!prev) return prev;
  return {
    ...prev,
    pages: prev.pages.map((p) => {
      if (p.id !== pageId) return p;
      const exists = p.elements.some((e) => e.id === element.id);
      return {
        ...p,
        elements: exists
          ? p.elements.map((e) => (e.id === element.id ? element : e))
          : [...p.elements, element],
      };
    }),
  };
}

/**
 * WebSocket endpoint. When the static site is hosted separately from the API (e.g. Vercel
 * frontend + Render backend), `VITE_BACKEND_URL` is set at build time and live sync connects
 * straight to the backend; otherwise it stays same-origin (local dev, single-host deploys).
 */
function resolveSocketUrl(): string {
  const backend = (import.meta.env.VITE_BACKEND_URL as string | undefined)?.trim();
  if (backend) {
    try {
      const url = new URL(backend);
      url.protocol = url.protocol === 'http:' ? 'ws:' : 'wss:';
      url.pathname = `${url.pathname.replace(/\/+$/, '')}/ws`;
      url.search = '';
      url.hash = '';
      return url.toString();
    } catch {
      // fall through to same-origin
    }
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}

export interface LiveLaserState {
  pageId: string;
  point: Point | null;
  updatedAt: number;
}

interface UseClassroomSocketOptions {
  roomCode: string;
  role: UserRole;
  clientId: string;
  name: string;
  teacherToken?: string;
}

export function useClassroomSocket({
  roomCode,
  role,
  clientId,
  name,
  teacherToken,
}: UseClassroomSocketOptions) {
  const [roomState, setRoomState] = useState<RoomState | null>(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [liveStrokes, setLiveStrokes] = useState<Record<string, StrokeElement>>({});
  const [laser, setLaser] = useState<LiveLaserState | null>(null);
  const [quizResults, setQuizResults] = useState<Record<string, QuizAggregatedResults>>({});
  const [myQuizSubmissions, setMyQuizSubmissions] = useState<Record<string, QuizSubmission>>({});
  const [waitingStatus, setWaitingStatus] = useState<'none' | 'waiting' | 'admitted' | 'denied'>('none');
  const [remoteCursors, setRemoteCursors] = useState<Record<string, CursorPresence>>({});
  const [lastRtcSignal, setLastRtcSignal] = useState<{
    fromClientId: string;
    fromName: string;
    data: unknown;
    ts: number;
  } | null>(null);

  /** Latest answer to a "Lumina, ..." voice command (teacher only). */
  const [voiceResult, setVoiceResult] = useState<VoiceCommandResult | null>(null);
  const [quickTestResult, setQuickTestResult] = useState<QuickTestResult | null>(null);
  const [announcement, setAnnouncement] = useState<{ text: string; at: number; private?: boolean } | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  /** Phase 18: whoever listens to the live voice session (audio, transcripts, tool calls). */
  const realtimeListenersRef = useRef(new Set<(m: RealtimeServerMessage) => void>());
  const onRealtime = useCallback((fn: (m: RealtimeServerMessage) => void) => {
    realtimeListenersRef.current.add(fn);
    return () => {
      realtimeListenersRef.current.delete(fn);
    };
  }, []);
  /**
   * Phase 25: board changes (and what the teacher said) while the connection is down, kept on the
   * device so they survive a reload, and replayed in order once the server has us back in the room.
   */
  const journalRef = useRef<OpJournal<ClientWSMessage> | null>(null);
  const [offlineChanges, setOfflineChanges] = useState(0);
  const journal = () => {
    // Keyed by who is drawing, not by browser tab: a closed tab's changes are found by the next one.
    const key = journalKey(roomCode, role === 'teacher' ? 'teacher' : `student:${name.trim().toLowerCase()}`);
    if (!journalRef.current || journalRef.current.key !== key) {
      let storage: Storage | null = null;
      try {
        storage = window.localStorage;
      } catch {
        storage = null;
      }
      journalRef.current = new OpJournal<ClientWSMessage>(storage, key);
    }
    return journalRef.current;
  };
  useEffect(() => {
    // Changes left from before a reload show as waiting until the connection takes them.
    setOfflineChanges(journal().size);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomCode, role, name]);
  const reconnectTimerRef = useRef<number | null>(null);
  const keepAliveRef = useRef(new KeepAlive());
  const unmountedRef = useRef(false);

  /**
   * Phase 20: Lumina operations. A change carries an ack id (and its operation id) only when the
   * operation's own code sends it, so a manual edit made meanwhile never counts as Lumina's.
   */
  const opsRef = useRef(new OperationTracker());
  const ackResultsRef = useRef(new Map<string, ActionAckResult>());
  const ackWaitersRef = useRef(new Map<string, () => void>());
  const settleAck = (ackId: string, result: ActionAckResult) => {
    ackResultsRef.current.set(ackId, result);
    // Answers are kept briefly only; a long lesson must not grow this map.
    if (ackResultsRef.current.size > 500) ackResultsRef.current.delete(ackResultsRef.current.keys().next().value as string);
    ackWaitersRef.current.get(ackId)?.();
  };
  /** Opens an operation; the returned function closes it and gives the ack ids its code sent. */
  const beginActionAcks = useCallback((operationId: string) => opsRef.current.begin(operationId), []);
  /** Runs an operation's code so that what it sends is tagged with it. */
  const runInOperation = useCallback(<T,>(operationId: string, fn: () => T): T => opsRef.current.run(operationId, fn), []);
  /** Keeps a later callback (timer, promise) inside the operation running now. */
  const bindOperation = useCallback(<A extends unknown[], R>(fn: (...args: A) => R) => opsRef.current.bind(fn), []);
  /** The server's answer for each ack id (undefined: none arrived in time). */
  const waitForActionAcks = useCallback(
    (ids: string[], ms = ACK_WAIT_MS) =>
      Promise.all(
        ids.map(
          (id) =>
            new Promise<ActionAckResult | undefined>((resolve) => {
              const have = ackResultsRef.current.get(id);
              if (have) return resolve(have);
              const timer = window.setTimeout(() => {
                ackWaitersRef.current.delete(id);
                resolve(undefined);
              }, ms);
              ackWaitersRef.current.set(id, () => {
                window.clearTimeout(timer);
                ackWaitersRef.current.delete(id);
                resolve(ackResultsRef.current.get(id));
              });
            })
        )
      ),
    []
  );

  /** Phase 21: bytes waiting to go out on the socket (for audio backpressure); Infinity when not open. */
  const socketBuffered = useCallback(() => {
    const ws = wsRef.current;
    return ws && ws.readyState === WebSocket.OPEN ? ws.bufferedAmount : Number.POSITIVE_INFINITY;
  }, []);
  /**
   * Phase 25: can a message go out now? A socket can look open for a while after the network
   * dropped (Wi-Fi off, laptop lid), so the browser's own offline signal counts too.
   */
  const socketUsable = () => {
    const ws = wsRef.current;
    return Boolean(ws && ws.readyState === WebSocket.OPEN && (typeof navigator === 'undefined' || navigator.onLine !== false));
  };
  const send = useCallback((msg: ClientWSMessage) => {
    keepAliveRef.current.used();
    const tag = opsRef.current.tag(msg.type);
    const ackId = tag?.ackId;
    if (msg.type === 'board:stroke_end') {
      setRoomState((prev) => upsertElementInRoom(prev, msg.pageId, msg.stroke));
    } else if (msg.type === 'board:element_add') {
      setRoomState((prev) => upsertElementInRoom(prev, msg.pageId, msg.element));
    } else if (msg.type === 'board:element_delete' && !socketUsable()) {
      // Offline: show the deletion now; the server confirms it when the journal is replayed.
      setRoomState((prev) =>
        prev ? { ...prev, pages: prev.pages.map((p) => (p.id === msg.pageId ? { ...p, elements: p.elements.filter((e) => e.id !== msg.elementId) } : p)) } : prev
      );
    } else if (msg.type === 'ai:sync_state') {
      setRoomState((prev) =>
        prev
          ? {
              ...prev,
              artifactSyncStates: {
                ...prev.artifactSyncStates,
                [msg.artifactId]: msg.state,
              },
            }
          : prev
      );
    }

    const ws = wsRef.current;
    if (ws && socketUsable()) {
      ws.send(JSON.stringify(tag ? { ...msg, ackId: tag.ackId, operationId: tag.operationId } : msg));
    } else if (ackId) {
      // Not sent at all: the step must not count as done.
      settleAck(ackId, { ok: false, applied: false, error: 'offline' });
    } else if (journal().append(msg)) {
      setOfflineChanges(journal().size);
    }
  }, [roomCode, role, name]);

  useEffect(() => {
    unmountedRef.current = false;
    let attempt = 0;
    /** The tab rests in the background: connect again when someone looks at it. */
    let resting = false;
    const keepAlive = keepAliveRef.current;

    function connect() {
      if (unmountedRef.current) return;
      resting = false;
      const ws = new WebSocket(resolveSocketUrl());
      wsRef.current = ws;

      ws.onopen = () => {
        attempt = 0;
        keepAlive.opened();
        setConnected(true);
        setError(null);
        ws.send(
          JSON.stringify({
            type: 'room:join',
            roomCode,
            role,
            clientId,
            name,
            teacherToken,
            ...(role === 'student' ? { clientKey: getOrCreateTabClientKey() } : {}),
            litePages: true,
            lang: getLang(),
          } satisfies ClientWSMessage)
        );
      };

      ws.onmessage = (ev) => {
        let msg: ServerWSMessage;
        try {
          msg = JSON.parse(ev.data as string);
        } catch {
          return;
        }

        keepAlive.heard(msg.type);
        if (msg.type === 'pong') return;
        if (msg.type.startsWith('rt:')) {
          realtimeListenersRef.current.forEach((fn) => fn(msg as RealtimeServerMessage));
          return;
        }

        switch (msg.type) {
          case 'action:ack':
            settleAck(msg.ackId, { ok: msg.ok, applied: msg.applied, error: msg.error, affected: msg.affected });
            break;

          case 'room:state': {
            setRoomState(msg.room);
            setQuizResults(msg.quizResults || {});
            setMyQuizSubmissions(msg.myQuizSubmissions || {});
            setWaitingStatus('none');
            setError(null);
            // Back in the room: send what was done offline, oldest first, then forget it.
            const j = journal();
            const pendingOps = j.pending();
            if (pendingOps.length && ws.readyState === WebSocket.OPEN) {
              for (const m of pendingOps) ws.send(JSON.stringify(m));
              j.clear();
              setOfflineChanges(0);
            } else if (j.size) {
              j.clear();
              setOfflineChanges(0);
            }
            break;
          }

          case 'room:error':
            setError(msg.message);
            break;

          case 'presence:update':
            setRoomState((prev) =>
              prev
                ? {
                    ...prev,
                    teacherConnected: msg.teacherConnected,
                    students: msg.students,
                    chalkHolderClientId: msg.chalkHolderClientId,
                  }
                : prev
            );
            break;

          case 'board:stroke_start':
            setLiveStrokes((prev) => ({
              ...prev,
              [msg.stroke.id]: msg.stroke,
            }));
            break;

          case 'board:stroke_point':
            setLiveStrokes((prev) => {
              const existing = prev[msg.strokeId];
              if (!existing) return prev;
              return {
                ...prev,
                [msg.strokeId]: {
                  ...existing,
                  points: [...existing.points, ...msg.points],
                },
              };
            });
            break;

          case 'board:stroke_end':
            setLiveStrokes((prev) => {
              const next = { ...prev };
              delete next[msg.stroke.id];
              return next;
            });
            setRoomState((prev) => upsertElementInRoom(prev, msg.pageId, msg.stroke));
            break;

          case 'board:element_add':
            // A stroke can be replaced by a recognised shape under the same id ("hold to snap"),
            // so clear any live preview that shares the id.
            setLiveStrokes((prev) => {
              if (!prev[msg.element.id]) return prev;
              const next = { ...prev };
              delete next[msg.element.id];
              return next;
            });
            setRoomState((prev) => upsertElementInRoom(prev, msg.pageId, msg.element));
            break;

          case 'board:page_sync':
            setLiveStrokes({});
            setRoomState((prev) =>
              prev
                ? {
                    ...prev,
                    pages: msg.pages,
                    currentPageId: msg.currentPageId,
                  }
                : prev
            );
            break;

          case 'board:pages_lite': {
            setLiveStrokes({});
            let missing = false;
            setRoomState((prev) => {
              if (!prev) return prev;
              const pages = applyPagesLite(prev.pages, msg);
              if (!pages) {
                // Something it names never got here: ask once for the whole classroom.
                if (!missing) setTimeout(() => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify({ type: 'room:resync' } satisfies ClientWSMessage)), 0);
                missing = true;
                return prev;
              }
              return { ...prev, pages, currentPageId: msg.currentPageId };
            });
            break;
          }

          case 'board:laser':
            setLaser({
              pageId: msg.pageId,
              point: msg.point,
              updatedAt: Date.now(),
            });
            break;

          case 'screen:status':
            setRoomState((prev) =>
              prev
                ? {
                    ...prev,
                    screenShareActive: msg.active,
                    latestScreenFrame: msg.active ? prev.latestScreenFrame : null,
                  }
                : prev
            );
            break;

          case 'sketch:updated':
            setRoomState((prev) => (prev ? { ...prev, sketch: msg.sketch } : prev));
            break;

          case 'screen:frame':
            setRoomState((prev) =>
              prev ? { ...prev, latestScreenFrame: msg.frameDataUrl } : prev
            );
            break;

          case 'snapshot:added':
            setRoomState((prev) => {
              if (!prev) return prev;
              const nextSnaps = [...prev.snapshots, msg.snapshot].slice(-40);
              return { ...prev, snapshots: nextSnaps };
            });
            break;

          case 'ai:artifact_published':
            setRoomState((prev) => {
              if (!prev) return prev;
              const exists = prev.artifacts.some((a) => a.id === msg.artifact.id);
              const artifacts = exists
                ? prev.artifacts.map((a) => (a.id === msg.artifact.id ? msg.artifact : a))
                : [msg.artifact, ...prev.artifacts];
              return {
                ...prev,
                artifacts,
                activeArtifactId: msg.activeArtifactId,
              };
            });
            break;

          case 'ai:artifact_focused':
            setRoomState((prev) => {
              if (!prev) return prev;
              return {
                ...prev,
                activeArtifactId: msg.activeArtifactId,
                artifacts: prev.artifacts.map((a) =>
                  a.id === msg.activeArtifactId ? { ...a, liveOnStudents: true } : a
                ),
              };
            });
            break;

          case 'ai:artifact_deleted':
            setRoomState((prev) =>
              prev
                ? {
                    ...prev,
                    artifacts: prev.artifacts.filter((a) => a.id !== msg.artifactId),
                    activeArtifactId: msg.activeArtifactId,
                    pinnedWidgets: msg.pinnedWidgets,
                  }
                : prev
            );
            break;

          case 'ai:sync_mode_updated':
            setRoomState((prev) => (prev ? { ...prev, artifactSyncMode: msg.mode } : prev));
            break;

          case 'ai:sync_state_updated':
            setRoomState((prev) =>
              prev
                ? {
                    ...prev,
                    artifactSyncStates: {
                      ...prev.artifactSyncStates,
                      [msg.artifactId]: msg.state,
                    },
                  }
                : prev
            );
            break;

          case 'quiz:revealed':
            setRoomState((prev) =>
              prev
                ? {
                    ...prev,
                    artifacts: prev.artifacts.map((a) =>
                      a.id === msg.artifactId && a.kind === 'quiz'
                        ? { ...a, revealed: msg.revealed, ...(msg.questions ? { questions: msg.questions } : {}) }
                        : a
                    ),
                  }
                : prev
            );
            break;

          case 'quiz:results':
            setQuizResults((prev) => ({
              ...prev,
              [msg.results.artifactId]: msg.results,
            }));
            if (msg.mySubmission) {
              setMyQuizSubmissions((prev) => ({
                ...prev,
                [msg.results.artifactId]: msg.mySubmission!,
              }));
            }
            break;

          case 'poll:updated':
            setRoomState((prev) => (prev ? { ...prev, activePoll: msg.poll } : prev));
            break;

          case 'qa:updated':
            setRoomState((prev) => (prev ? { ...prev, questions: msg.questions } : prev));
            break;

          case 'chalk:updated':
            setRoomState((prev) =>
              prev ? { ...prev, chalkHolderClientId: msg.chalkHolderClientId } : prev
            );
            break;

          case 'heatmap:updated':
            setRoomState((prev) =>
              prev ? { ...prev, confusionPins: msg.confusionPins } : prev
            );
            break;

          case 'widget:updated':
            setRoomState((prev) =>
              prev ? { ...prev, pinnedWidgets: msg.pinnedWidgets } : prev
            );
            break;

          case 'board:page_upsert':
            setRoomState((prev) => {
              if (!prev) return prev;
              const idx = prev.pages.findIndex((p) => p.id === msg.page.id);
              const pages =
                idx >= 0
                  ? prev.pages.map((p, i) => (i === idx ? msg.page : p))
                  : [...prev.pages, msg.page];
              return { ...prev, pages };
            });
            break;

          case 'live:notes_updated':
            setRoomState((prev) => (prev ? { ...prev, liveNotes: msg.liveNotes } : prev));
            break;

          case 'live:command_result':
            setVoiceResult(msg.result);
            break;

          case 'live:quick_test_result':
            setQuickTestResult(msg.result);
            break;

          case 'listener:status_updated':
            setRoomState((prev) => (prev ? { ...prev, listenerActive: msg.active } : prev));
            break;

          case 'listener:transcript_added':
            setRoomState((prev) => {
              if (!prev) return prev;
              const exists = prev.transcript.some((t) => t.id === msg.segment.id);
              if (exists) return prev;
              return {
                ...prev,
                transcript: [...prev.transcript, msg.segment].slice(-250),
              };
            });
            break;

          case 'listener:intelligence_updated':
            setRoomState((prev) => (prev ? { ...prev, intelligence: msg.intelligence } : prev));
            break;

          case 'room:lock_updated':
            setRoomState((prev) => (prev ? { ...prev, locked: msg.locked } : prev));
            break;

          case 'room:lesson_updated':
            setRoomState((prev) => (prev ? { ...prev, lesson: msg.lesson } : prev));
            break;

          case 'room:language_updated':
            setRoomState((prev) => (prev ? { ...prev, language: msg.language } : prev));
            break;

          case 'room:waiting_status':
            setWaitingStatus(msg.status);
            if (msg.status === 'admitted' && ws.readyState === WebSocket.OPEN) {
              ws.send(
                JSON.stringify({
                  type: 'room:join',
                  roomCode,
                  role,
                  clientId,
                  name,
                  teacherToken,
                  lang: getLang(),
                } satisfies ClientWSMessage)
              );
            }
            break;

          case 'room:waiting_updated':
            setRoomState((prev) =>
              prev ? { ...prev, waitingStudents: msg.waitingStudents } : prev
            );
            break;

          case 'room:codraw_updated':
            setRoomState((prev) => (prev ? { ...prev, coDrawEnabled: msg.enabled } : prev));
            break;

          case 'room:exam_lock_updated':
            setRoomState((prev) => (prev ? { ...prev, examLockActive: msg.active } : prev));
            break;

          case 'board:cursor':
            setRemoteCursors((prev) => ({
              ...prev,
              [msg.cursor.clientId]: msg.cursor,
            }));
            break;

          case 'source:updated':
            setRoomState((prev) => (prev ? { ...prev, sources: msg.sources } : prev));
            break;

          case 'miniboard:prompt_updated':
            setRoomState((prev) =>
              prev
                ? {
                    ...prev,
                    miniBoardPrompt: msg.miniBoardPrompt,
                    miniBoards: msg.miniBoards,
                  }
                : prev
            );
            break;

          case 'miniboard:student_updated':
            setRoomState((prev) =>
              prev
                ? {
                    ...prev,
                    miniBoards: {
                      ...prev.miniBoards,
                      [msg.miniBoard.clientId]: msg.miniBoard,
                    },
                  }
                : prev
            );
            break;

          case 'rtc:participants':
            setRoomState((prev) =>
              prev ? { ...prev, audioParticipants: msg.audioParticipants } : prev
            );
            break;

          case 'rtc:signal':
            setLastRtcSignal({
              fromClientId: msg.fromClientId,
              fromName: msg.fromName,
              data: msg.data,
              ts: Date.now(),
            });
            break;

          case 'timer:updated':
            setRoomState((prev) => (prev ? { ...prev, classTimer: msg.classTimer } : prev));
            break;

          case 'class:announcement':
            setAnnouncement({ text: msg.text, at: msg.at, private: msg.private === true });
            break;
        }
      };

      ws.onclose = (ev) => {
        // A socket closed after a newer one replaced it (back online): nothing to do.
        if (wsRef.current !== ws) return;
        setConnected(false);
        // The live voice session lives on this connection: it ended with it.
        realtimeListenersRef.current.forEach((fn) => fn({ type: 'rt:status', state: 'closed', reason: 'offline' }));
        if (unmountedRef.current) return;
        if (keepAlive.resting(document.hidden)) {
          resting = true;
          return;
        }
        // 1012: the server is being replaced. Give the new one a moment to take the last changes.
        const delay = ev.code === 1012 ? 2500 : Math.min(4000, 600 + attempt * 500);
        attempt += 1;
        reconnectTimerRef.current = window.setTimeout(connect, delay);
      };
    }

    connect();

    // Phase 25: when the browser says the network is gone, stop trusting the socket at once:
    // board changes go to the offline journal, and a fresh connection is made when it returns.
    const onOffline = () => {
      setConnected(false);
      const ws = wsRef.current;
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) ws.close();
    };
    const onOnline = () => {
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) return;
      if (reconnectTimerRef.current !== null) clearTimeout(reconnectTimerRef.current);
      attempt = 0;
      reconnectTimerRef.current = window.setTimeout(connect, 150);
    };
    /** Drops a socket that no longer answers; onclose for it may take minutes, so don't wait. */
    const replaceDeadSocket = (ws: WebSocket) => {
      ws.onclose = null;
      ws.close();
      setConnected(false);
      realtimeListenersRef.current.forEach((fn) => fn({ type: 'rt:status', state: 'closed', reason: 'offline' }));
      connect();
    };
    const beat = window.setInterval(() => {
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      const step = keepAlive.step(document.hidden);
      if (step === 'ping') ws.send(JSON.stringify({ type: 'ping' } satisfies ClientWSMessage));
      else if (step === 'dead') replaceDeadSocket(ws);
    }, 5000);
    const onVisible = () => {
      if (document.hidden) return;
      keepAlive.used();
      if (resting) connect();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);

    return () => {
      window.clearInterval(beat);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
      unmountedRef.current = true;
      if (reconnectTimerRef.current !== null) {
        clearTimeout(reconnectTimerRef.current);
      }
      wsRef.current?.close();
    };
  }, [roomCode, role, clientId, name, teacherToken]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const cutoff = Date.now() - 4000;
      setRemoteCursors((prev) => {
        const entries = Object.entries(prev).filter(([, c]) => c.updatedAt > cutoff);
        if (entries.length === Object.keys(prev).length) return prev;
        return Object.fromEntries(entries);
      });
    }, 2000);
    return () => clearInterval(timer);
  }, []);

  return {
    roomState,
    connected,
    /** Phase 25: changes made offline that are waiting to be sent. */
    offlineChanges,
    error,
    liveStrokes,
    laser,
    quizResults,
    myQuizSubmissions,
    waitingStatus,
    remoteCursors,
    lastRtcSignal,
    voiceResult,
    quickTestResult,
    announcement,
    send,
    socketBuffered,
    beginActionAcks,
    runInOperation,
    bindOperation,
    waitForActionAcks,
    onRealtime,
  };
}
