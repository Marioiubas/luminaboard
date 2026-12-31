import { OfflineChanges } from './OfflineChanges';
import { lessonTitle } from '@shared/books/types';
import { labIdOf } from '@shared/lab/widget';
import { openPinnedLab } from './PinnedWidgetCard';
import { getToolkit } from './toolkits/toolkitRegistry';
import { LessonChip } from './books/LessonChip';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BoardElement,
  ClassroomIntelligence,
  Point,
  PrivateLayerState,
  PrivateStickyNote,
  PulseStatus,
  StrokeElement,
  SupportedLanguage,
  TutorMessage,
} from '@shared/types';
import { useClassroomSocket } from '../hooks/useClassroomSocket';
import { SelectionRect } from '../utils/canvasRenderer';
import { isTypingTarget, shortcutKey } from '../utils/keyboardShortcuts';
import { AIListenerPanel } from './AIListenerPanel';
import { AudioConsentBanner, AudioRoomBar } from './AudioRoomBar';
import { NetworkFull } from './NetworkFull';
import { ClassTimerWidget } from './ClassTimerWidget';
import { ScoreboardWidget } from './ScoreboardWidget';
import { ClassroomPulsePanel } from './ClassroomPulsePanel';
import { CommandPaletteModal } from './CommandPaletteModal';
import { GuidedTourModal } from './GuidedTourModal';
import { StudentMiniBoardModal } from './MiniBoardsModal';
import { MyGroupCard } from './groups/MyGroupCard';
import { StudentTutorPanel } from './StudentTutorPanel';
import { StudyPackModal } from './StudyPackModal';
import { TimelineScrubber } from './TimelineScrubber';
import { CanvasActiveTool, CaptureResult, WhiteboardCanvas } from './WhiteboardCanvas';
import { ArtifactOverlayModal } from './artifacts/ArtifactOverlayModal';
import {
  FlaskConical,
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Crop,
  Eraser,
  Eye,
  Flame,
  Globe,
  HelpCircle,
  Highlighter,
  History,
  LayoutGrid,
  Loader2,
  Lock,
  MessageSquare,
  NotebookPen,
  PanelRightClose,
  PanelRightOpen,
  Pen,
  PenTool,
  Radio,
  ShieldAlert,
  Sparkles,
  StickyNote,
  Target,
  Type,
  Users,
  X,
} from 'lucide-react';
import { studentCodeHere } from '../utils/studentProfiles';
import { getLang, hasChosenLang, setLang, t as tr, tn, tx } from '../i18n';
import { LanguageSwitcher } from './LanguageSwitcher';
import { StudentSketchView } from './sketch/StudentSketchView';
import { notOk, said } from '../utils/said';

interface StudentViewProps {
  roomCode: string;
  clientId: string;
  studentName: string;
  onOpenStudySpace?: (studySpaceId: string) => void;
  onExit: () => void;
}

type PrivateTool = 'student-pen' | 'student-highlighter' | 'student-sticky' | 'student-eraser';

const PRIVATE_INK_COLORS = [
  { hex: '#d97706', label: tr('Amber') },
  { hex: '#047857', label: tr('Emerald') },
  { hex: '#db2777', label: tr('Rose') },
  { hex: '#2563eb', label: tr('Blue') },
];

export const StudentView: React.FC<StudentViewProps> = ({
  roomCode,
  clientId,
  studentName,
  onOpenStudySpace,
  onExit,
}) => {
  const {
    roomState,
    connected,
    networkFull,
    retryNow,
    error,
    liveStrokes,
    laser,
    quizResults,
    myQuizSubmissions,
    waitingStatus,
    remoteCursors,
    lastRtcSignal,
    announcement,
    send,
    offlineChanges,
    refusedChanges,
  } = useClassroomSocket({
    roomCode,
    role: 'student',
    clientId,
    name: studentName,
  });

  const [studentTool, setStudentTool] = useState<CanvasActiveTool>('view');
  const [lastPrivateTool, setLastPrivateTool] = useState<PrivateTool>('student-pen');
  const [privateColor, setPrivateColor] = useState('#d97706');
  const [selectedSnapshotId, setSelectedSnapshotId] = useState<string | null>(null);
  // On a phone the panel would cover the board: it opens from the bar at the bottom.
  const [sidebarOpen, setSidebarOpen] = useState(() => window.innerWidth >= 768);
  const [sidebarTab, setSidebarTab] = useState<
    'activities' | 'intel' | 'tutor' | 'notebook' | 'pulse'
  >('activities');
  const [seenActivities, setSeenActivities] = useState<string[]>([]);
  const activitiesShown = sidebarOpen && sidebarTab === 'activities';
  const activityIds = [...(roomState?.artifacts ?? []), ...(roomState?.pinnedWidgets ?? [])].map((a) => a.id).join(' ');
  useEffect(() => { if (activitiesShown) setSeenActivities(activityIds.split(' ')); }, [activitiesShown, activityIds]);
  const [notesUnreadCount, setNotesUnreadCount] = useState(0);
  const [showStudyPack, setShowStudyPack] = useState(false);
  const [showMiniBoard, setShowMiniBoard] = useState(false);
  const [showAudioBar, setShowAudioBar] = useState(false);
  const [consentDismissed, setConsentDismissed] = useState(false);
  const [highContrastMode, setHighContrastMode] = useState(false);
  const [language, setLanguage] = useState<SupportedLanguage | ''>(''); // '': as the class has it
  const [translatedIntel, setTranslatedIntel] = useState<ClassroomIntelligence | null>(null);
  const [translatingIntel, setTranslatingIntel] = useState(false);
  const [translationFailed, setTranslationFailed] = useState(false);
  const [showTourModal, setShowTourModal] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [creatingStudySpace, setCreatingStudySpace] = useState(false);
  const [studentTipDismissed, setStudentTipDismissed] = useState(
    () => localStorage.getItem('luminaboard:student-tip-dismissed') === '1'
  );

  // Socratic AI Tutor state
  const [tutorMessages, setTutorMessages] = useState<TutorMessage[]>([]);
  const [tutorPendingCapture, setTutorPendingCapture] = useState<CaptureResult | null>(null);

  const [openedArtifactId, setOpenedArtifactId] = useState<string | null>(null);
  const [dismissedLiveId, setDismissedLiveId] = useState<string | null>(null);

  // A student who never picked a language sees the app in the lesson's language.
  const roomLanguage = roomState?.language;
  useEffect(() => {
    if (roomLanguage && !hasChosenLang()) setLang(roomLanguage);
  }, [roomLanguage]);

  const hasChalk = roomState?.chalkHolderClientId === clientId;
  const canDrawShared = hasChalk || Boolean(roomState?.coDrawEnabled);

  const isChalkTool =
    studentTool === 'chalk-pen' ||
    studentTool === 'chalk-highlighter' ||
    studentTool === 'chalk-eraser' ||
    studentTool === 'chalk-sticky';

  const isPrivateTool =
    studentTool === 'student-pen' ||
    studentTool === 'student-highlighter' ||
    studentTool === 'student-sticky' ||
    studentTool === 'student-eraser';

  const selectPrivateTool = (tool: PrivateTool) => {
    setLastPrivateTool(tool);
    setStudentTool(tool);
  };

  // Automatically switch to chalk pen when granted chalk, and back when shared drawing is revoked
  useEffect(() => {
    if (hasChalk) {
      setStudentTool('chalk-pen');
    } else if (!canDrawShared && isChalkTool) {
      setStudentTool('view');
    }
  }, [hasChalk, canDrawShared]);

  // Translate classroom intelligence when the student chose another language than the class's
  useEffect(() => {
    setTranslationFailed(false);
    if (!roomState || !language) {
      setTranslatedIntel(null);
      return;
    }
    let cancelled = false;
    setTranslatingIntel(true);
    fetch('/api/ai/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomCode: roomState.code, language }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        setTranslatedIntel((data?.intelligence as ClassroomIntelligence | undefined) ?? null);
        setTranslationFailed(!data?.intelligence);
      })
      .catch(() => {
        if (cancelled) return;
        setTranslatedIntel(null);
        setTranslationFailed(true);
      })
      .finally(() => {
        if (!cancelled) setTranslatingIntel(false);
      });
    return () => {
      cancelled = true;
    };
  }, [language, roomState?.code, roomState?.intelligence]);

  useEffect(() => {
    const activeId = roomState?.activeArtifactId || null;
    if (activeId && activeId !== dismissedLiveId) {
      setOpenedArtifactId(activeId);
    }
    if (!activeId) {
      setDismissedLiveId(null);
    }
  }, [roomState?.activeArtifactId, dismissedLiveId]);

  // A message from the teacher (sent by Lumina) stays up for 12 seconds, or until closed.
  const [shownAnnouncement, setShownAnnouncement] = useState<{ text: string; at: number; private?: boolean } | null>(null);
  useEffect(() => {
    if (!announcement) return;
    setShownAnnouncement(announcement);
    const timer = window.setTimeout(() => setShownAnnouncement((cur) => (cur?.at === announcement.at ? null : cur)), 12000);
    return () => window.clearTimeout(timer);
  }, [announcement]);

  const currentPage = useMemo(() => {
    if (!roomState) return null;
    return (
      roomState.pages.find((p) => p.id === roomState.currentPageId) || roomState.pages[0] || null
    );
  }, [roomState]);

  const activeSnapshot = useMemo(
    () => roomState?.snapshots.find((s) => s.id === selectedSnapshotId) || null,
    [roomState?.snapshots, selectedSnapshotId]
  );

  const activeBoardPageId = activeSnapshot?.pageId || currentPage?.id || 'default';
  const privateStorageKey = `luminaboard:private:${roomCode}:${activeBoardPageId}`;
  const notebookStorageKey = `luminaboard:notebook:${roomCode}`;

  const [privateLayer, setPrivateLayer] = useState<PrivateLayerState>({
    strokes: [],
    stickies: [],
  });
  const [freeformNotebook, setFreeformNotebook] = useState('');

  useEffect(() => {
    try {
      const raw = localStorage.getItem(privateStorageKey);
      setPrivateLayer(raw ? (JSON.parse(raw) as PrivateLayerState) : { strokes: [], stickies: [] });
    } catch {
      setPrivateLayer({ strokes: [], stickies: [] });
    }
  }, [privateStorageKey]);

  useEffect(() => {
    try {
      setFreeformNotebook(localStorage.getItem(notebookStorageKey) || '');
    } catch {
      setFreeformNotebook('');
    }
  }, [notebookStorageKey]);

  const savePrivateLayer = (updater: (prev: PrivateLayerState) => PrivateLayerState) => {
    setPrivateLayer((prev) => {
      const next = updater(prev);
      try {
        localStorage.setItem(privateStorageKey, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
      return next;
    });
  };

  const handleNotebookChange = (val: string) => {
    setFreeformNotebook(val);
    try {
      localStorage.setItem(notebookStorageKey, val);
    } catch {
      // ignore
    }
  };

  const openedArtifact = useMemo(
    () => roomState?.artifacts.find((a) => a.id === openedArtifactId) || null,
    [roomState?.artifacts, openedArtifactId]
  );

  const livePushedArtifact = useMemo(
    () => roomState?.artifacts.find((a) => a.id === roomState.activeArtifactId) || null,
    [roomState?.artifacts, roomState?.activeArtifactId]
  );

  // A quiz the teacher just sent to devices opens by itself, so nobody misses a quick test.
  const lastPushedRef = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (!roomState) return;
    const activeId = roomState.activeArtifactId ?? null;
    if (lastPushedRef.current === undefined) {
      lastPushedRef.current = activeId; // don't pop up what was already live when joining
      return;
    }
    if (activeId === lastPushedRef.current) return;
    const before = lastPushedRef.current;
    lastPushedRef.current = activeId;
    // The ready lesson went on to its next part: its questions leave the board free. They stay among the activities.
    if (!activeId && before?.startsWith('lesson-')) setOpenedArtifactId((open) => (open === before ? null : open));
    if (livePushedArtifact?.kind === 'quiz' && !myQuizSubmissions[livePushedArtifact.id]) {
      setOpenedArtifactId(livePushedArtifact.id);
    }
  }, [roomState, livePushedArtifact, myQuizSubmissions]);

  const myHand = roomState?.students.find((s) => s.clientId === clientId)?.handPlace;
  const raiseHand = (up: boolean) => send({ type: 'hand:raise', up });
  const handButton = (where: string) => (
    <button
      type="button"
      aria-pressed={Boolean(myHand)}
      onClick={() => raiseHand(!myHand)}
      title={myHand ? tr('Your hand is up (place {n}). Lower it', { n: myHand }) : tr('Raise hand')}
      className={`inline-flex h-8 max-sm:h-10 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition ${where} ${
        myHand ? 'border-sky-600 bg-sky-700 text-white hover:bg-sky-800' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
      }`}
    >
      <span aria-hidden>✋</span>
      {myHand ? <span className="tabular-nums">{myHand}</span> : null}
      <span className={myHand ? 'sr-only' : 'max-lg:sr-only'}>{myHand ? tr('Lower my hand') : tr('Raise hand')}</span>
    </button>
  );
  const myPulse: PulseStatus = useMemo(() => {
    const me = roomState?.students.find((s) => s.clientId === clientId);
    return me?.pulse || 'following';
  }, [roomState?.students, clientId]);

  useEffect(() => {
    const onShortcut = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && shortcutKey(e) === 'k') {
        e.preventDefault();
        setShowCommandPalette((v) => !v);
        return;
      }
      if (isTypingTarget(e.target)) return;
      if (e.key === '?' && !showStudyPack && !showMiniBoard && !showTourModal && !openedArtifactId) {
        e.preventDefault();
        setShowTourModal(true);
      }
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, [showStudyPack, showMiniBoard, showTourModal, openedArtifactId]);

  const handleContinueInStudyLab = async () => {
    if (!roomState || creatingStudySpace) return;
    setCreatingStudySpace(true);
    try {
      const res = await fetch('/api/study-spaces', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: tr('Study Lab: {title}', { title: roomState.title }),
          subject: roomState.subject,
          studentName: studentName.trim() || 'Student',
          importRoomCode: roomState.code,
          studentKey: studentCodeHere(studentName),
          courseId: roomState.courseId || undefined,
          extraNote: {
            title: tr('My Live Notes ({code})', { code: roomState.code }),
            content: freeformNotebook,
            stickies: privateLayer.stickies.map((s) => s.text),
          },
        }),
      });
      if (!res.ok) return void alert(notOk(res.status, tr('Unable to create Study Lab.')));
      const data = await res.json();
      if (data.studySpace?.id) {
        setShowStudyPack(false);
        onOpenStudySpace?.(data.studySpace.id);
      }
    } catch (err) {
      alert(said(err, tr('Unable to create Study Lab.')));
    } finally {
      setCreatingStudySpace(false);
    }
  };

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-6 text-center space-y-4 shadow-modal">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-600">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900">{tr('Unable to Join Classroom')}</h2>
            <p className="text-sm text-slate-600">{error}</p>
          </div>
          <button
            type="button"
            onClick={onExit}
            className="inline-flex h-9 items-center justify-center rounded-lg bg-slate-900 px-5 text-xs font-semibold text-white transition hover:bg-slate-800"
          >
            {tr('Return to Join Screen')}
          </button>
        </div>
      </div>
    );
  }

  if (waitingStatus === 'waiting') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center space-y-4 shadow-modal">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-700">
            <Lock className="h-6 w-6 animate-pulse" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-base font-semibold text-slate-900">{tr('Classroom Waiting Room')}</h2>
            <p className="text-[13px] leading-relaxed text-slate-600">
              {tx('Room {part} is locked by your teacher. You joined as {part2} — stay on this page to enter automatically once admitted.', { part: <strong className="font-mono text-slate-900">{roomCode}</strong>, part2: <strong className="text-slate-900">{studentName}</strong> })}
            </p>
          </div>
          <div className="inline-flex items-center justify-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-700" />
            <span>{tr('Waiting for teacher approval...')}</span>
          </div>
          <div>
            <button
              type="button"
              onClick={onExit}
              className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-300 bg-white px-5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              {tr('Leave Waiting Room')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (waitingStatus === 'denied') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-6 text-center space-y-4 shadow-modal">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-600">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900">{tr('Entry Declined')}</h2>
            <p className="text-[13px] text-slate-600">
              {tr('The teacher did not admit this request for room')}{' '}
              <span className="font-mono font-semibold text-slate-900">{roomCode}</span>.
            </p>
          </div>
          <button
            type="button"
            onClick={onExit}
            className="inline-flex h-9 items-center justify-center rounded-lg bg-indigo-600 px-5 text-xs font-semibold text-white transition hover:bg-indigo-700"
          >
            {tr('Return to Home')}
          </button>
        </div>
      </div>
    );
  }

  if (networkFull && !roomState) return <NetworkFull onRetry={retryNow} onExit={onExit} />;

  if (!roomState || !currentPage) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3.5 text-sm font-semibold text-slate-800 shadow-surface">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-700" />
          <span>
            {tr('Syncing live whiteboard')}{' '}
            <span className="font-mono text-slate-900">{roomCode}</span>...
          </span>
        </div>
      </div>
    );
  }

  const displayedBackground = activeSnapshot ? activeSnapshot.background : currentPage.background;
  const displayedElements = activeSnapshot ? activeSnapshot.elements : currentPage.elements;
  const displayedLiveStrokes = activeSnapshot ? {} : liveStrokes;
  const displayedScreenFrame = activeSnapshot
    ? activeSnapshot.screenFrameDataUrl || null
    : roomState.latestScreenFrame;

  const pageWidgets = activeSnapshot
    ? []
    : roomState.pinnedWidgets.filter((w) => w.pageId === currentPage.id);

  // On a phone the activities are behind a button, so what is new there is announced over the board.
  const activities = [...roomState.artifacts.map((a) => ({ id: a.id, title: a.title })), ...pageWidgets.filter((w) => labIdOf(w.widgetKind)).map((w) => ({ id: w.id, title: getToolkit(w.widgetKind)?.title ?? '' }))];
  const newActivities = activitiesShown ? [] : activities.filter((a) => !seenActivities.includes(a.id));
  const openActivities = () => { setSidebarOpen(true); setSidebarTab('activities'); };

  const myUnresolvedPins = roomState.confusionPins.filter(
    (p) => !p.resolved && p.pageId === currentPage.id && p.clientId === clientId
  );

  const examSignalCount = roomState.intelligence.examSignals.length;
  const activeIntelligence = translatedIntel || roomState.intelligence;

  // Correctly isolate private ink color from shared Co-Draw / Chalk color
  const activeCanvasColor = isChalkTool ? '#4f46e5' : privateColor;

  const currentMode: 'watch' | 'notes' | 'codraw' = isChalkTool
    ? 'codraw'
    : isPrivateTool
    ? 'notes'
    : 'watch';

  return (
    <div
      className={`flex h-screen flex-col overflow-hidden bg-slate-100 ${
        highContrastMode ? 'contrast-125 tracking-wide leading-relaxed' : ''
      }`}
    >
      {networkFull && <NetworkFull strip onRetry={retryNow} />}
      {shownAnnouncement && (
        <div
          role="status"
          aria-live="assertive"
          className="fixed left-1/2 top-16 z-[75] flex w-[min(92vw,640px)] -translate-x-1/2 items-start gap-3 rounded-2xl border border-indigo-200 bg-indigo-600 px-5 py-4 text-white shadow-2xl"
        >
          <span className="mt-0.5 text-xl" aria-hidden>{shownAnnouncement.private ? '✉️' : '📣'}</span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-indigo-100">
              {shownAnnouncement.private ? tr('From your teacher, just for you') : tr('From your teacher')}
            </p>
            <p className="mt-0.5 break-words text-lg font-semibold leading-snug">{shownAnnouncement.text}</p>
          </div>
          <button
            type="button"
            onClick={() => setShownAnnouncement(null)}
            className="rounded-lg px-2 py-1 text-sm font-medium text-indigo-100 hover:bg-indigo-500"
            aria-label={tr('Close')}
          >
            ✕
          </button>
        </div>
      )}
      {/* Slim h-12 Single-Row Student Header */}
      <header className="z-50 flex h-12 flex-shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 whitespace-nowrap">
        {/* Left: Exit + Room Identity */}
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={onExit}
            title={tr('Leave class')}
            aria-label={tr('Leave class')}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>

          <div className="flex min-w-0 items-center gap-2">
            <h1 className="truncate text-sm font-semibold text-slate-900 max-sm:sr-only sm:max-w-[200px] lg:max-w-[240px]">
              {roomState.title}
            </h1>
            <span className="hidden sm:block"><LessonChip lesson={roomState.lesson} /></span>
            <span
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                connected && roomState.teacherConnected
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-amber-200 bg-amber-50 text-amber-800'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  connected && roomState.teacherConnected
                    ? 'bg-emerald-600 animate-pulse'
                    : 'bg-amber-600'
                }`}
              />
              <span className="max-sm:sr-only">{roomState.teacherConnected ? tr('Live') : tr('Offline')}</span>
            </span>
            <OfflineChanges waiting={offlineChanges} refused={refusedChanges} />
            <span
              className="hidden xl:inline-flex items-center gap-1.5 text-xs text-slate-500"
              title={tr('Joined as {studentName} in room {code}', { studentName, code: roomState.code })}
            >
              <span className="font-mono tabular-nums font-medium text-slate-600">
                {roomState.code}
              </span>
              <span>&bull;</span>
              <span className="max-w-[100px] truncate">{studentName}</span>
            </span>
          </div>
        </div>

        {/* Center: Clean 3-Way Mode Switch (Watch / My Notes / Co-Draw) */}
        <div
          role="group"
          aria-label={tr('Board interaction mode')}
          className="hidden md:flex shrink-0 items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-100 p-0.5"
        >
          <button
            type="button"
            onClick={() => setStudentTool('view')}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition ${
              currentMode === 'watch'
                ? 'bg-slate-900 text-white shadow-surface'
                : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            <span>{tr('Watch')}</span>
          </button>

          <button
            type="button"
            onClick={() => setStudentTool(lastPrivateTool)}
            className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 max-sm:gap-1 max-sm:px-1.5 text-xs font-semibold transition ${
              currentMode === 'notes'
                ? 'bg-slate-900 text-white shadow-surface'
                : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'
            }`}
          >
            <Pen className="h-3.5 w-3.5" />
            <span>{tr('My Notes')}</span>
          </button>

          {canDrawShared && (
            <button
              type="button"
              onClick={() => setStudentTool('chalk-pen')}
              className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 max-sm:gap-1 max-sm:px-1.5 text-xs font-semibold transition ${
                currentMode === 'codraw'
                  ? hasChalk
                    ? 'bg-amber-700 text-white shadow-surface'
                    : 'bg-indigo-600 text-white shadow-surface'
                  : hasChalk
                  ? 'bg-amber-50 text-amber-800 hover:bg-amber-100'
                  : 'text-indigo-700 hover:bg-indigo-50'
              }`}
              title={tr('Draw directly onto the shared classroom whiteboard')}
            >
              <PenTool className="h-3.5 w-3.5" />
              <span>{hasChalk ? tr('Live Chalk') : tr('Co-Draw')}</span>
            </button>
          )}
        </div>

        {/* Right: Compact Classroom Utilities */}
        <div className="flex shrink-0 items-center gap-1.5">
          <LanguageSwitcher compact />
          {livePushedArtifact && openedArtifactId !== livePushedArtifact.id && (
            <button
              type="button"
              onClick={() => setOpenedArtifactId(livePushedArtifact.id)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-indigo-600 px-2.5 text-xs font-semibold text-white shadow-surface transition hover:bg-indigo-700"
            >
              <Radio className="h-3.5 w-3.5 animate-pulse" />
              <span className="max-w-[120px] truncate">{livePushedArtifact.title}</span>
            </button>
          )}

          {roomState.examLockActive && (
            <span className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs font-semibold text-rose-700">
              <ShieldAlert className="h-3.5 w-3.5" />
              <span className="max-lg:sr-only">{tr('Exam Lock')}</span>
            </span>
          )}

          {handButton('max-sm:hidden')}

          <button
            type="button"
            onClick={() => setShowMiniBoard(true)}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition ${
              roomState.miniBoardPrompt
                ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
            title={tr('Open My Mini-Board Scratchpad')}
          >
            <LayoutGrid className="h-3.5 w-3.5 text-amber-700" />
            <span className="max-lg:sr-only">{tr('Mini-Board')}</span>
          </button>

          <button
            type="button"
            disabled={roomState.examLockActive}
            onClick={() => setShowStudyPack(true)}
            title={roomState.examLockActive ? tr('Disabled during Exam Lock') : tr('Open Study Pack')}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span className="max-sm:sr-only">{tr('Study Pack')}</span>
          </button>

          <div className="h-5 w-px bg-slate-200 mx-0.5" />

          <button
            type="button"
            onClick={() => setShowAudioBar((s) => !s)}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition ${
              showAudioBar || roomState.audioParticipants.length > 0
                ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
            title={tr('Toggle Live Voice Audio Bar')}
            aria-label={tr('Toggle Live Voice Audio Bar')}
          >
            <Radio className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setHighContrastMode((v) => !v)}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition ${
              highContrastMode
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
            title={tr('High-Contrast & Wide-Spacing Legibility Mode')}
            aria-label={tr('Toggle High-Contrast Legibility Mode')}
            aria-pressed={highContrastMode}
          >
            <Type className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setShowTourModal(true)}
            title={tr('Student Companion Guide (?)')}
            aria-label={tr('Open Student Companion Guide')}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 hover:text-indigo-700"
          >
            <HelpCircle className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            title={sidebarOpen ? tr('Hide companion sidebar') : tr('Show companion sidebar')}
            aria-label={sidebarOpen ? tr('Hide companion sidebar') : tr('Show companion sidebar')}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
          >
            {sidebarOpen ? (
              <PanelRightClose className="h-4 w-4" />
            ) : (
              <PanelRightOpen className="h-4 w-4" />
            )}
          </button>
        </div>
      </header>

      <AudioConsentBanner
        visible={roomState.listenerActive && !consentDismissed}
        onDismiss={() => setConsentDismissed(true)}
      />

      {(showAudioBar || roomState.audioParticipants.length > 0) && (
        <AudioRoomBar
          room={roomState}
          clientId={clientId}
          role="student"
          lastRtcSignal={lastRtcSignal}
          send={send}
        />
      )}

      {/* Main Workspace */}
      <div className="relative flex flex-1 min-h-0 overflow-hidden">
        <div className="flex flex-1 min-w-0 flex-col">
          <div className="relative flex-1 min-h-0">
            {/* Synced Class Activity Countdown Timer */}
            {roomState.classTimer && (
              <div className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 lg:top-3 z-30">
                <ClassTimerWidget timer={roomState.classTimer} role="student" />
              </div>
            )}

            <MyGroupCard groups={roomState.groups} />

            {roomState.scoreboard && (
              <div className="pointer-events-none absolute right-3 top-14 z-30">
                <ScoreboardWidget board={roomState.scoreboard} />
              </div>
            )}

            {/* Non-Intrusive First-Visit Guidance Pill */}
            {!studentTipDismissed && !roomState.classTimer && !roomState.groups && (
              <div className="pointer-events-auto absolute top-3 right-36 z-30 hidden max-w-[calc(100%-20rem)] lg:flex items-center gap-2 rounded-xl border border-indigo-200 bg-white/95 px-3 py-1.5 text-[11px] text-slate-700 shadow-float backdrop-blur-md">
                <Sparkles className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
                <span>
                  {tx('Use {myNotes} to annotate privately or {tapLost} if stuck.', { myNotes: <strong>{tr('My Notes')}</strong>, tapLost: <strong>{tr('Tap Lost')}</strong> })}
                </span>
                <button
                  type="button"
                  onClick={() => setShowTourModal(true)}
                  className="font-semibold text-indigo-700 hover:underline"
                >
                  {tr('Guide')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStudentTipDismissed(true);
                    localStorage.setItem('luminaboard:student-tip-dismissed', '1');
                  }}
                  aria-label={tr('Dismiss tip')}
                  className="text-slate-400 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
            {/* The header of a phone is full. */}
            {handButton('absolute left-3 top-14 z-30 shadow-surface sm:hidden')}
            {/* Top-left Slide & Mode Indicator Pill */}
            <div className="pointer-events-none absolute top-3 left-3 z-30 flex items-center gap-2 rounded-xl border border-slate-200 bg-white/95 px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-surface backdrop-blur-md">
              <span>{activeSnapshot ? activeSnapshot.pageTitle : currentPage.title}</span>
              {activeSnapshot ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                  <History className="h-3 w-3" />
                  {tr('Past Checkpoint')}
                </span>
              ) : isChalkTool ? (
                <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                  {hasChalk ? tr('Live Chalk — Shared Board') : tr('Co-Drawing on Shared Board')}
                </span>
              ) : studentTool === 'student-lost-pin' ? (
                <span className="rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                  {tr('Tap Where You Are Stuck')}
                </span>
              ) : studentTool === 'student-tutor-lasso' ? (
                <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                  {tr('Drag Box to Ask AI Tutor')}
                </span>
              ) : isPrivateTool ? (
                <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                  {tr('Private Notes Layer')}
                </span>
              ) : null}
            </div>

            {!activeSnapshot && roomState.sketch?.open && roomState.sketch.live && (
              <StudentSketchView sketch={roomState.sketch} lang={getLang() === 'el' ? 'el' : 'en'} />
            )}

            <WhiteboardCanvas
              mode="student"
              background={displayedBackground}
              elements={displayedElements}
              liveStrokes={displayedLiveStrokes}
              laser={activeSnapshot ? null : laser}
              activeTool={studentTool}
              activeColor={activeCanvasColor}
              strokeWidth={4}
              screenFrameDataUrl={displayedScreenFrame}
              pinnedWidgets={pageWidgets}
              artifacts={roomState.artifacts}
              syncMode={roomState.artifactSyncMode}
              syncStates={roomState.artifactSyncStates}
              quizResults={quizResults}
              myQuizSubmissions={myQuizSubmissions}
              onlineStudentCount={roomState.students.filter((s) => s.online).length}
              remoteCursors={Object.values(remoteCursors).filter(
                (c) => c.pageId === currentPage.id && c.clientId !== clientId
              )}
              onCursorMove={
                canDrawShared
                  ? (x, y) => send({ type: 'board:cursor', pageId: currentPage.id, x, y })
                  : undefined
              }
              onExpandArtifact={(artifactId) => setOpenedArtifactId(artifactId)}
              onAnswerExercise={(artifactId, key, answer) => send({ type: 'exercise:answer', artifactId, key, ...answer })}
              onSyncStateChange={(artifactId, state) =>
                send({ type: 'ai:sync_state', artifactId, state })
              }
              onSubmitQuiz={(artifactId, answers) =>
                send({ type: 'quiz:submit', artifactId, answers })
              }
              confusionPins={myUnresolvedPins}
              onAddConfusionPin={(x, y, note) => {
                send({
                  type: 'heatmap:pin',
                  pageId: currentPage.id,
                  x,
                  y,
                  note,
                  topic: currentPage.title,
                });
                setStudentTool('view');
              }}
              onStrokeStart={(stroke: StrokeElement) => {
                if (canDrawShared) send({ type: 'board:stroke_start', pageId: currentPage.id, stroke });
              }}
              onStrokePoint={(strokeId: string, points: Point[]) => {
                if (canDrawShared) send({ type: 'board:stroke_point', pageId: currentPage.id, strokeId, points });
              }}
              onStrokeEnd={(stroke: StrokeElement) => {
                if (canDrawShared) send({ type: 'board:stroke_end', pageId: currentPage.id, stroke });
              }}
              onElementAdd={(element: BoardElement) => {
                if (canDrawShared) send({ type: 'board:element_add', pageId: currentPage.id, element });
              }}
              onElementDelete={(elementId: string) => {
                if (canDrawShared) send({ type: 'board:element_delete', pageId: currentPage.id, elementId });
              }}
              onLassoComplete={(_rect: SelectionRect, _anchor, capture) => {
                setTutorPendingCapture(capture);
                setStudentTool('view');
                setSidebarOpen(true);
                setSidebarTab('tutor');
              }}
              privateStrokes={privateLayer.strokes}
              privateStickies={privateLayer.stickies}
              onPrivateStrokeAdd={(stroke: StrokeElement) =>
                savePrivateLayer((prev) => ({ ...prev, strokes: [...prev.strokes, stroke] }))
              }
              onPrivateStrokeDelete={(strokeId: string) =>
                savePrivateLayer((prev) => ({
                  ...prev,
                  strokes: prev.strokes.filter((s) => s.id !== strokeId),
                }))
              }
              onPrivateStickyAdd={(sticky: PrivateStickyNote) =>
                savePrivateLayer((prev) => ({
                  ...prev,
                  stickies: [...prev.stickies, { ...sticky, pageId: activeBoardPageId }],
                }))
              }
              onPrivateStickyUpdate={(stickyId, patch) =>
                savePrivateLayer((prev) => ({
                  ...prev,
                  stickies: prev.stickies.map((s) => (s.id === stickyId ? { ...s, ...patch } : s)),
                }))
              }
              onPrivateStickyDelete={(stickyId) =>
                savePrivateLayer((prev) => ({
                  ...prev,
                  stickies: prev.stickies.filter((s) => s.id !== stickyId),
                }))
              }
            />

            {/* Floating Bottom-Center Student Tool Dock */}
            <div className="pointer-events-none absolute bottom-3 left-1/2 z-40 flex max-w-[calc(100%-24px)] -translate-x-1/2 justify-center">
              <div className="pointer-events-auto flex items-center gap-1 overflow-x-auto rounded-2xl border border-slate-200 bg-white/95 px-2 py-1.5 shadow-float backdrop-blur-md whitespace-nowrap">
                {isChalkTool ? (
                  <>
                    {(
                      [
                        { id: 'chalk-pen', label: tr('Draw'), icon: Pen },
                        { id: 'chalk-highlighter', label: tr('Highlight'), icon: Highlighter },
                        { id: 'chalk-sticky', label: tr('Sticky'), icon: StickyNote },
                        { id: 'chalk-eraser', label: tr('Erase'), icon: Eraser },
                      ] as const
                    ).map((t) => {
                      const Icon = t.icon;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setStudentTool(t.id)}
                          className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 max-sm:gap-1 max-sm:px-1.5 text-xs font-semibold transition ${
                            studentTool === t.id
                              ? 'bg-slate-900 text-white shadow-surface'
                              : 'text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          <span>{t.label}</span>
                        </button>
                      );
                    })}
                    <div className="mx-1 h-5 w-px bg-slate-200 max-sm:hidden" />
                  </>
                ) : isPrivateTool ? (
                  <>
                    {(
                      [
                        { id: 'student-pen', label: tr('Pen'), icon: Pen },
                        { id: 'student-highlighter', label: tr('Highlight'), icon: Highlighter },
                        { id: 'student-sticky', label: tr('Sticky'), icon: StickyNote },
                        { id: 'student-eraser', label: tr('Erase'), icon: Eraser },
                      ] as const
                    ).map((t) => {
                      const Icon = t.icon;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => selectPrivateTool(t.id)}
                          className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 max-sm:gap-1 max-sm:px-1.5 text-xs font-semibold transition ${
                            studentTool === t.id
                              ? 'bg-slate-900 text-white shadow-surface'
                              : 'text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          <span>{t.label}</span>
                        </button>
                      );
                    })}

                    {(studentTool === 'student-pen' || studentTool === 'student-highlighter') && (
                      <>
                        <div className="mx-1 h-5 w-px bg-slate-200 max-sm:hidden" />
                        <div className="flex items-center gap-0.5" role="group" aria-label={tr('Private ink color')}>
                          {PRIVATE_INK_COLORS.map((c) => (
                            <button
                              key={c.hex}
                              type="button"
                              onClick={() => setPrivateColor(c.hex)}
                              aria-label={tr('{label} private ink', { label: c.label })}
                              aria-pressed={privateColor === c.hex}
                              className={`inline-flex h-6 w-6 items-center justify-center rounded-full transition ${
                                privateColor === c.hex
                                  ? 'ring-2 ring-slate-900 ring-offset-1'
                                  : 'hover:bg-slate-100'
                              }`}
                            >
                              <span
                                className="h-4 w-4 rounded-full border border-black/15"
                                style={{ backgroundColor: c.hex }}
                              />
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                    <div className="mx-1 h-5 w-px bg-slate-200 max-sm:hidden" />
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setStudentTool(lastPrivateTool)}
                      className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 max-sm:gap-1 max-sm:px-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                    >
                      <Pen className="h-3.5 w-3.5 text-slate-600" />
                      <span>{tr('Take Notes')}</span>
                    </button>
                    {canDrawShared && (
                      <button
                        type="button"
                        onClick={() => setStudentTool('chalk-pen')}
                        className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 max-sm:gap-1 max-sm:px-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50"
                      >
                        <PenTool className="h-3.5 w-3.5" />
                        <span>{hasChalk ? tr('Live Chalk') : tr('Co-Draw')}</span>
                      </button>
                    )}
                    <div className="mx-1 h-5 w-px bg-slate-200 max-sm:hidden" />
                  </>
                )}

                {/* One-Shot Classroom Actions */}
                <button
                  type="button"
                  onClick={() =>
                    setStudentTool(
                      studentTool === 'student-lost-pin' ? 'view' : 'student-lost-pin'
                    )
                  }
                  className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 max-sm:gap-1 max-sm:px-1.5 text-xs font-semibold transition ${
                    studentTool === 'student-lost-pin'
                      ? 'bg-rose-600 text-white shadow-surface'
                      : 'text-rose-700 hover:bg-rose-50'
                  }`}
                >
                  <Flame className="h-3.5 w-3.5" />
                  <span>{tr('Tap Lost')}</span>
                </button>

                <button
                  type="button"
                  disabled={roomState.examLockActive}
                  onClick={() =>
                    setStudentTool(
                      studentTool === 'student-tutor-lasso' ? 'view' : 'student-tutor-lasso'
                    )
                  }
                  title={
                    roomState.examLockActive
                      ? tr('AI Tutor disabled during Exam Lock')
                      : tr('Lasso any part of the board to ask the Socratic AI Tutor')
                  }
                  className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 max-sm:gap-1 max-sm:px-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 ${
                    studentTool === 'student-tutor-lasso'
                      ? 'bg-emerald-700 text-white shadow-surface'
                      : 'text-emerald-800 hover:bg-emerald-50'
                  }`}
                >
                  <Crop className="h-3.5 w-3.5" />
                  <span>{tr('Ask Tutor')}</span>
                </button>
              </div>
            </div>
          </div>

          <TimelineScrubber
            snapshots={roomState.snapshots}
            selectedSnapshotId={selectedSnapshotId}
            onSelectSnapshot={setSelectedSnapshotId}
          />
        </div>

        {/* Right Companion Sidebar (capped at w-80 for max canvas coverage) */}
        {sidebarOpen && (
          <aside className="flex w-80 max-md:absolute max-md:inset-0 max-md:z-40 max-md:w-full flex-shrink-0 flex-col border-l border-slate-200 bg-slate-50">
            <div className="grid grid-cols-5 gap-1 border-b border-slate-200 bg-white p-1.5">
              {(
                [
                  {
                    id: 'activities',
                    label: tr('AI'),
                    icon: Sparkles,
                    count: roomState.artifacts.length,
                  },
                  {
                    id: 'intel',
                    label: tr('Intel'),
                    icon: Radio,
                    count: examSignalCount,
                  },
                  {
                    id: 'tutor',
                    label: tr('Tutor'),
                    icon: MessageSquare,
                    count: 0,
                  },
                  {
                    id: 'notebook',
                    label: tr('Notes'),
                    icon: NotebookPen,
                    count: notesUnreadCount,
                  },
                  {
                    id: 'pulse',
                    label: tr('Pulse'),
                    icon: Users,
                    count: 0,
                  },
                ] as const
              ).map((t) => {
                const Icon = t.icon;
                const active = sidebarTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setSidebarTab(t.id);
                      if (t.id === 'notebook') setNotesUnreadCount(0);
                    }}
                    className={`relative flex flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 px-1 text-xs font-semibold transition ${
                      active
                        ? 'bg-emerald-700 text-white shadow-surface'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span className="text-[11px] leading-none">{t.label}</span>
                    {t.count > 0 && (
                      <span
                        className={`absolute top-0.5 right-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 font-mono text-[10px] font-bold tabular-nums ${
                          active
                            ? 'bg-white/20 text-white'
                            : t.id === 'notebook'
                            ? 'bg-emerald-700 text-white'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {t.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {sidebarTab === 'tutor' && !roomState.examLockActive ? (
              <div className="flex flex-1 min-h-0 flex-col p-3">
                <StudentTutorPanel
                  roomCode={roomState.code}
                  subject={roomState.subject}
                  language={language || undefined}
                  messages={tutorMessages}
                  pendingCapture={tutorPendingCapture}
                  lassoActive={studentTool === 'student-tutor-lasso'}
                  onToggleLasso={() =>
                    setStudentTool(
                      studentTool === 'student-tutor-lasso' ? 'view' : 'student-tutor-lasso'
                    )
                  }
                  onClearPendingCapture={() => setTutorPendingCapture(null)}
                  onAddMessage={(msg) => setTutorMessages((prev) => [...prev, msg])}
                  onSaveToNotebook={(txt) => {
                    handleNotebookChange(
                      freeformNotebook
                        ? `${freeformNotebook}\n\n[AI Tutor]\n${txt}`
                        : `[AI Tutor]\n${txt}`
                    );
                    setNotesUnreadCount((n) => n + 1);
                  }}
                />
              </div>
            ) : (
              <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-3.5 space-y-3.5">
                {sidebarTab === 'activities' && (
                  <div className="space-y-2.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      {tr('Interactive Classroom Activities')}
                    </div>
                    {pageWidgets.filter((w) => labIdOf(w.widgetKind)).map((w) => (
                      <button key={w.id} type="button" data-testid="open-class-lab" onClick={() => openPinnedLab(w.id)} className="flex w-full items-center gap-3 rounded-xl border border-indigo-200 bg-indigo-50/60 p-3 text-left hover:border-indigo-400">
                        <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white"><FlaskConical className="h-4 w-4" /></span>
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold text-slate-900">{getToolkit(w.widgetKind)?.title}</span>
                          <span className="block text-xs text-slate-600">{tr('Experiment on the board. Open it large.')}</span>
                        </span>
                      </button>
                    ))}
                    {roomState.lesson && (
                      <a href={roomState.lesson.url} target="_blank" rel="noopener noreferrer" className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 hover:border-indigo-300">
                        <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700"><BookOpen className="h-4 w-4" /></span>
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold text-slate-900">{lessonTitle(roomState.lesson)}</span>
                          <span className="block text-xs text-slate-600">{tr('Open it in the school book')}</span>
                        </span>
                      </a>
                    )}
                    {roomState.artifacts.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-5 text-center text-xs leading-relaxed text-slate-500">
                        {tr('Quizzes, interactive graphs, animations, and study notes generated by your teacher will appear here in real time.')}
                      </div>
                    ) : (
                      roomState.artifacts.map((art) => {
                        const isLive = roomState.activeArtifactId === art.id;
                        const submitted = art.kind === 'quiz' ? myQuizSubmissions[art.id] : undefined;
                        return (
                          <button
                            key={art.id}
                            type="button"
                            onClick={() => setOpenedArtifactId(art.id)}
                            className={`w-full rounded-xl border bg-white p-3.5 text-left space-y-1.5 shadow-surface transition hover:border-indigo-300 ${
                              isLive ? 'border-indigo-500 ring-2 ring-indigo-100' : 'border-slate-200'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold uppercase text-indigo-700">
                                {art.kind}
                              </span>
                              {isLive && (
                                <span className="text-[11px] font-semibold text-rose-600">
                                  {'• ' + tr('Live Now')}
                                </span>
                              )}
                            </div>
                            <div className="text-sm font-semibold text-slate-900">{art.title}</div>
                            {submitted && (
                              <div className="font-mono text-xs font-semibold tabular-nums text-emerald-700">
                                {tr('Completed') + ' • ' + tr('Score:')}{' '}{submitted.score}/{submitted.total}
                              </div>
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                )}

                {sidebarTab === 'intel' && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-surface">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                        <Globe className="h-3.5 w-3.5 text-indigo-600" />
                        <span>{tr('Language')}</span>
                      </span>
                      <div className="flex items-center gap-1.5">
                        {translatingIntel && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
                        )}
                        <select
                          value={language}
                          onChange={(e) => setLanguage(e.target.value as SupportedLanguage | '')}
                          aria-label={tr('Select translation language')}
                          className="h-8 rounded-lg border border-slate-300 bg-slate-50 px-2 text-xs font-medium text-slate-800 outline-none focus:border-indigo-600"
                        >
                          <option value="">{tr('As taught in class')}</option>
                          {roomLanguage === 'el' ? <option value="en">{tr('English')}</option> : <option value="el">{tr('Ελληνικά (Greek)')}</option>}
                          <option value="es">{tr('Español (Spanish)')}</option>
                          <option value="fr">{tr('Français (French)')}</option>
                          <option value="de">{tr('Deutsch (German)')}</option>
                          <option value="ar">{tr('العربية (Arabic)')}</option>
                          <option value="zh">{tr('中文 (Chinese)')}</option>
                          <option value="hi">{tr('हिन्दी (Hindi)')}</option>
                        </select>
                      </div>
                    </div>
                    {translationFailed && (
                      <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                        {tr('The translation couldn’t be made, so you see the text as it was taught.')}
                      </p>
                    )}
                    <AIListenerPanel
                      role="student"
                      roomCode={roomState.code}
                      subject={roomState.subject}
                      currentPageId={currentPage.id}
                      listenerActive={roomState.listenerActive}
                      transcript={roomState.transcript}
                      intelligence={activeIntelligence}
                    />
                  </div>
                )}

                {sidebarTab === 'tutor' && roomState.examLockActive && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-center space-y-2">
                    <ShieldAlert className="mx-auto h-8 w-8 text-rose-600" />
                    <div className="text-sm font-semibold text-rose-900">
                      {tr('Exam Lock Mode Active')}
                    </div>
                    <p className="text-xs leading-relaxed text-rose-700">
                      {tr('Your teacher has temporarily paused AI Socratic Tutor hints and Study Pack exports during this assessment.')}
                    </p>
                  </div>
                )}

                {sidebarTab === 'notebook' && (
                  <div className="space-y-3">
                    {onOpenStudySpace && !roomState.examLockActive && (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 space-y-2 shadow-surface">
                        <div className="text-xs font-bold text-emerald-950">
                          {tr('Turn Today\'s Class into Self-Study Practice')}
                        </div>
                        <p className="text-[11px] leading-relaxed text-emerald-800">
                          {tn(privateLayer.stickies.length, 'Carry slides, your personal notebook, and {n} sticky note into Study Lab for flashcards & mock exams.', 'Carry slides, your personal notebook, and {n} sticky notes into Study Lab for flashcards & mock exams.')}
                        </p>
                        <button
                          type="button"
                          disabled={creatingStudySpace}
                          onClick={() => void handleContinueInStudyLab()}
                          className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                        >
                          {creatingStudySpace ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Target className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {creatingStudySpace ? tr('Creating Study Lab...') : tr('Continue in Study Lab')}
                          </span>
                        </button>
                      </div>
                    )}

                    <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2 shadow-surface">
                      <div className="text-sm font-semibold text-slate-900">
                        {tr('Personal Class Notebook')}
                      </div>
                      <p className="text-xs text-slate-500">
                        {tr('Saved privately on your device and included when you export your Study Pack.')}
                      </p>
                      <textarea
                        value={freeformNotebook}
                        onChange={(e) => handleNotebookChange(e.target.value)}
                        rows={8}
                        placeholder={tr('Jot down questions, key reminders, or formulas in your own words...')}
                        className="w-full rounded-lg border border-slate-300 bg-slate-50 p-2.5 text-[13px] text-slate-800 placeholder-slate-500 outline-none focus:border-emerald-700 focus:bg-white"
                      />
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2 shadow-surface">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-slate-900">
                          {tr('Pinned Board Stickies')}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-slate-600">
                          {privateLayer.stickies.length}
                        </span>
                      </div>
                      {privateLayer.stickies.length === 0 ? (
                        <p className="text-xs text-slate-500">
                          {tx('Switch to {myNotes} and choose {sticky} in the bottom dock to pin a personal note on the board.', { myNotes: <strong className="text-slate-700">{tr('My Notes')}</strong>, sticky: <strong className="text-slate-700">{tr('Sticky')}</strong> })}
                        </p>
                      ) : (
                        <ul className="space-y-1.5 text-xs text-slate-800">
                          {privateLayer.stickies.map((s) => (
                            <li
                              key={s.id}
                              className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2"
                            >
                              {s.text}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                )}

                {sidebarTab === 'pulse' && (
                  <ClassroomPulsePanel
                    role="student"
                    students={roomState.students}
                    activePoll={roomState.activePoll}
                    questions={roomState.questions}
                    myClientId={clientId}
                    myPulse={myPulse}
                    myHand={myHand}
                    onRaiseHand={raiseHand}
                    onUpdatePulse={(pulse) => send({ type: 'pulse:update', pulse })}
                    onVotePoll={(pollId, optionId) =>
                      send({ type: 'poll:vote', pollId, optionId })
                    }
                    onAskQuestion={(text, anonymous) =>
                      send({ type: 'qa:ask', text, anonymous })
                    }
                    onUpvoteQuestion={(questionId) => send({ type: 'qa:upvote', questionId })}
                  />
                )}
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Compact Mobile Student Bottom Action Bar */}
      {newActivities.length > 0 && (
        <button type="button" role="status" data-new-activity onClick={openActivities} className="flex min-h-10 items-center gap-2 bg-indigo-600 px-4 text-left text-sm font-semibold text-white md:hidden">
          <Sparkles className="h-4 w-4 flex-shrink-0" />
          <span className="min-w-0 flex-1 truncate">{tr('New: {title}', { title: newActivities[newActivities.length - 1].title })}</span>
          <span className="flex-shrink-0 underline">{tr('Open')}</span>
        </button>
      )}
      <nav className="grid grid-cols-6 gap-1 border-t border-slate-200 bg-white px-2 py-1.5 md:hidden">
        <button type="button" onClick={() => (activitiesShown ? setSidebarOpen(false) : openActivities())} aria-pressed={activitiesShown} className={`flex min-w-0 flex-col items-center gap-0.5 rounded-lg py-1.5 text-xs font-semibold ${activitiesShown ? 'bg-indigo-600 text-white' : 'text-indigo-700'}`}>
          <Sparkles className="h-4 w-4" />
          <span className="text-[11px]">{tr('Class')}{activities.length > 0 && ` · ${activities.length}`}</span>
        </button>
        <button
          type="button"
          onClick={() =>
            setStudentTool(isPrivateTool ? 'view' : lastPrivateTool)
          }
          className={`flex flex-col items-center gap-0.5 rounded-lg py-1.5 text-xs font-semibold ${
            isPrivateTool ? 'bg-slate-900 text-white' : 'text-slate-700'
          }`}
        >
          <Pen className="h-4 w-4" />
          <span className="text-[11px]">{tr('Notes')}</span>
        </button>
        <button
          type="button"
          onClick={() =>
            setStudentTool(studentTool === 'student-lost-pin' ? 'view' : 'student-lost-pin')
          }
          className={`flex flex-col items-center gap-0.5 rounded-lg py-1.5 text-xs font-semibold ${
            studentTool === 'student-lost-pin' ? 'bg-rose-600 text-white' : 'text-rose-700'
          }`}
        >
          <Flame className="h-4 w-4" />
          <span className="text-[11px]">{tr('Lost')}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setSidebarOpen(true);
            setSidebarTab('tutor');
          }}
          className="flex flex-col items-center gap-0.5 rounded-lg py-1.5 text-xs font-semibold text-emerald-800"
        >
          <MessageSquare className="h-4 w-4" />
          <span className="text-[11px]">{tr('Tutor')}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setSidebarOpen(true);
            setSidebarTab('pulse');
          }}
          className="flex flex-col items-center gap-0.5 rounded-lg py-1.5 text-xs font-semibold text-indigo-700"
        >
          <Users className="h-4 w-4" />
          <span className="text-[11px]">{tr('Pulse')}</span>
        </button>
        <button
          type="button"
          disabled={roomState.examLockActive}
          onClick={() => setShowStudyPack(true)}
          className="flex flex-col items-center gap-0.5 rounded-lg py-1.5 text-xs font-semibold text-slate-700 disabled:opacity-40"
        >
          <BookOpen className="h-4 w-4" />
          <span className="text-[11px]">{tr('Pack')}</span>
        </button>
      </nav>

      {openedArtifact && (
        <ArtifactOverlayModal
          artifact={openedArtifact}
          role="student"
          isLiveActive={roomState.activeArtifactId === openedArtifact.id}
          onlineStudentCount={roomState.students.filter((s) => s.online).length}
          quizResults={quizResults[openedArtifact.id]}
          myQuizSubmission={myQuizSubmissions[openedArtifact.id]}
          syncMode={roomState.artifactSyncMode}
          syncedState={roomState.artifactSyncStates[openedArtifact.id]}
          onClose={() => {
            if (roomState.activeArtifactId === openedArtifact.id) {
              setDismissedLiveId(openedArtifact.id);
            }
            setOpenedArtifactId(null);
          }}
          onSubmitQuiz={(answers) =>
            send({ type: 'quiz:submit', artifactId: openedArtifact.id, answers })
          }
        />
      )}

      {showStudyPack && !roomState.examLockActive && (
        <StudyPackModal
          room={roomState}
          personalNotes={privateLayer.stickies}
          personalFreeformText={freeformNotebook}
          onContinueInStudyLab={onOpenStudySpace ? () => void handleContinueInStudyLab() : undefined}
          onClose={() => setShowStudyPack(false)}
        />
      )}

      <StudentMiniBoardModal
        isOpen={showMiniBoard}
        room={roomState}
        clientId={clientId}
        onClose={() => setShowMiniBoard(false)}
        onSyncMiniBoard={(payload) => send({ type: 'miniboard:update', ...payload })}
      />

      <GuidedTourModal
        isOpen={showTourModal}
        context="student"
        onClose={() => setShowTourModal(false)}
        onRunAction={(actionId) => {
          if (actionId === 'mode_notes') setStudentTool(lastPrivateTool);
          if (actionId === 'mode_lost') setStudentTool('student-lost-pin');
          if (actionId === 'continue_study') void handleContinueInStudyLab();
        }}
      />

      <CommandPaletteModal
        isOpen={showCommandPalette}
        onClose={() => setShowCommandPalette(false)}
        placeholder={tr('Jump to Watch/Notes, AI Tutor, Study Pack, or Study Lab...')}
        commands={[
          {
            id: 'st-watch',
            label: tr('Switch to Watch Mode (Read-Only Live View)'),
            group: tr('Board Mode'),
            icon: <Eye className="h-3.5 w-3.5" />,
            onSelect: () => setStudentTool('view'),
          },
          {
            id: 'st-notes',
            label: tr('Switch to My Private Notes Layer'),
            description: tr('Draw private ink & pin sticky notes only you see'),
            group: tr('Board Mode'),
            icon: <Pen className="h-3.5 w-3.5" />,
            onSelect: () => setStudentTool(lastPrivateTool),
          },
          {
            id: 'st-lost',
            label: tr('Tap Lost on Board (Anonymous Signal)'),
            group: tr('Live Interaction'),
            icon: <Flame className="h-3.5 w-3.5" />,
            onSelect: () => setStudentTool('student-lost-pin'),
          },
          {
            id: 'st-tutor',
            label: tr('Ask Socratic AI Tutor (Lasso Board Region)'),
            group: 'AI Support',
            icon: <Crop className="h-3.5 w-3.5" />,
            onSelect: () => {
              if (!roomState.examLockActive) {
                setStudentTool('student-tutor-lasso');
              }
            },
          },
          {
            id: 'st-intel',
            label: tr('View Translated Classroom Intelligence & Exam Signals'),
            group: tr('Sidebar'),
            icon: <Radio className="h-3.5 w-3.5" />,
            onSelect: () => {
              setSidebarOpen(true);
              setSidebarTab('intel');
            },
          },
          {
            id: 'st-pack',
            label: tr('Open Study Pack (Export Notes / PDF)'),
            group: tr('Export & Study'),
            icon: <BookOpen className="h-3.5 w-3.5" />,
            onSelect: () => {
              if (!roomState.examLockActive) setShowStudyPack(true);
            },
          },
          ...(onOpenStudySpace && !roomState.examLockActive
            ? [
                {
                  id: 'st-study-lab',
                  label: tr('Continue Lesson in Personal Study Lab'),
                  description: tr('Carry today’s board slides & your private stickies into Self-Study'),
                  group: tr('Export & Study'),
                  icon: <Target className="h-3.5 w-3.5" />,
                  onSelect: () => void handleContinueInStudyLab(),
                },
              ]
            : []),
          {
            id: 'st-tour',
            label: tr('Open Student Companion Walkthrough'),
            group: tr('Help'),
            shortcut: '?',
            icon: <HelpCircle className="h-3.5 w-3.5" />,
            onSelect: () => setShowTourModal(true),
          },
        ]}
      />
    </div>
  );
};
