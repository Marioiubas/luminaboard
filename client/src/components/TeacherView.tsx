import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { OfflineChanges } from './OfflineChanges';
import { graphFromLatex } from '@shared/diagram/presets';
import { layoutDiagram } from '@shared/diagram/layout';
import { liveParamsOf, pickLiveDiagram, sweepDiagramParam, withDiagramParam } from '../utils/livingDiagram';
import { changeNames, partsOf } from '@shared/diagram/names';
import { formatParam } from '@shared/diagram/params';
import {
  AIAction,
  AIArtifact,
  AISettings,
  BoardBackground,
  BoardElement,
  BoardPage,
  BoardTool,
  CopilotResponse,
  ImageElement,
  MathElement,
  DiagramElement,
  NotesArtifact,
  PinnedWidget,
  Point,
  StickyColor,
  StrokeElement,
  SubjectWidgetKind,
  TemplateId,
  TextElement,
  QuickPoll,
  QuickTestResult,
  QuizDelivery,
  SyncedState,
  TeacherPreferences,
  TimelineSnapshot,
  VoiceCommandContext,
  VoiceAction,
  VoiceCommandResult,
  BOARD_HEIGHT,
  BOARD_WIDTH,
} from '@shared/types';
import { useClassroomSocket } from '../hooks/useClassroomSocket';
import { useDemoAllowed } from '../utils/serverFlags';
import { loadAISettings, saveAISettings } from '../utils/aiSettingsStorage';
import {
  buildSlideFromResponse,
  buildSlidesFromPlan,
  composeResponseOnBoard,
  cardBox,
  cardGrown,
  cardSized,
  cardsOnSlide,
  composeNotes,
  findOpenArea,
  nextLineSpot,
  findOpenSpot,
  responseToPlainText,
  takenSpace,
  seePanel,
} from '../utils/boardComposer';
import { SelectionRect, mathBoxSize, wrapTextToWidth } from '../utils/canvasRenderer';
import { aboutTheCard, besideACard, around, besideOrAboutIt, underColumn, roomBeside, saysBeside, sharedSpace } from '../utils/sideBySide';
import { isTypingTarget, shortcutKey } from '../utils/keyboardShortcuts';
import { importImageFile, ImportedSlidePayload, importPdfFile } from '../utils/pdfImporter';
import { AIListenerPanel, autoTagText } from './AIListenerPanel';
import { LiveLessonDock, SPEECH_LANGUAGES } from './LiveLessonDock';
import { MovablePanel } from './MovablePanel';
import { SuggestionBar } from './SuggestionBar';
import { keepSuggestions, suggestionsFor, suggestionsOn } from '../utils/suggestions';
import { useLiveSpeech } from '../hooks/useLiveSpeech';
import { useRealtimeLumina } from '../hooks/useRealtimeLumina';
import type { RealtimeServerMessage, RealtimeToolResult } from '@shared/realtime';
import { hasWakePhrase, splitWakePhrase } from '../utils/wakePhrase';
import { lessonSpeech, overheardCandidate, yesOrNo } from '@shared/addressee';
import { answersChoice } from '@shared/books/words';
import { BOOK_SIZE, bookKeyOf, bookWidget } from '@shared/books/widget';
import type { BookAsk } from './books/BookPage';
import { applyPlot, tex } from '@shared/diagram/plot';
import type { DiagramLayout, DiagramSpec } from '@shared/diagram/types';
import { asksBeside, columnBeside, columnNotes, nearSpot, sideWays, underItsFormula, withItsWords, asOneColumn, writesOnly, columnSize, drawingToCome, drawnApart, formulaRows, type Rows, leftColumn, graphFor, newNotes, placeDrawing, FLOWCHART_MOST, plotChange, redrawn, remarksBeside, setAside, type Remark, onlyNamesUnit, overWhich, besideSpot, underSpot, underWays, viewCenter, wordsFirst, writtenJustNow, writtenSize } from '../utils/voiceBoard';
import { overheardAsHeard } from '@shared/heardGreek';
import { inkKey } from '@shared/ink';
import { planVerdict, runOperation, type OperationDeps, type VoiceOutcome } from '../runtime/stepRunner';
import { formatNumber, getLang, t, tn } from '../i18n';
import { LanguageSwitcher } from './LanguageSwitcher';
import { BookChoice, FollowAlongOffer, recentToasts, VoiceCommandToasts, VoiceToast, VoiceToastStatus } from './VoiceCommandToasts';
import { VoiceCheatSheet, VoiceLogEntry } from './VoiceCheatSheet';
import { FirstRunWalkthrough, walkthroughSeen } from './FirstRunWalkthrough';
import { AILassoPopover } from './AILassoPopover';
import { CopilotPanel, CopilotPendingRequest } from './CopilotPanel';
import { GenerateButton } from './fx/GenerateButton';
import { changedNumber } from '@shared/lab/voice';
import { LABS, labById } from '@shared/lab/catalog';
import { labIdOf, labSpot, labWidget } from '@shared/lab/widget';
import { MOST_COPIES, copyNames, copyState, lookOf, slots } from '@shared/lab/look';
import { latexToUnicode } from '@shared/latexUnicode';
import { STUDY_START, studySettings } from '@shared/math/ask';
import type { HomeworkWish } from './exam/ClassExamsModal';
import { actOnLab, describeOpenLab, labHasSetting, labOf, labOnSlide, labReady, labWidgetId, measuredTable, setOnLab, startTogether, stopSweep, sweepOnLab, touchLab, type LabHandle, type LabOutcome } from './lab/remote';
import { TOOL_SCALE, openPinnedLab, shrinkPinnedLab } from './PinnedWidgetCard';
import { LessonChip, Sheet, labsForLesson } from './books/LessonChip';
import { labAbout, labTitle } from './lab';
import { LabGallery } from './lab/LabGallery';
import { getToolkit, TOOLKITS } from './toolkits/toolkitRegistry';
import { StudentPickerCard } from './StudentPickerCard';
import { AISettingsModal } from './AISettingsModal';
import { AudioRoomBar } from './AudioRoomBar';
import { BookPaperImportModal, SmartSourceImportResult } from './BookPaperImportModal';
import { FormulaDraft, FormulaEditorModal } from './FormulaEditorModal';
import { DiagramDraft, DiagramModal } from './DiagramModal';
import { SketchPanel, SketchPanelHandle } from './sketch/SketchPanel';
import { richTextToUnicode } from '../../../shared/latexUnicode';
import { ClassTimerWidget } from './ClassTimerWidget';
import { ClassroomPulsePanel } from './ClassroomPulsePanel';
import { CommandItem, CommandPaletteModal } from './CommandPaletteModal';
import { GuidedTourModal } from './GuidedTourModal';
import { HandoutModal } from './HandoutModal';
import { SchoolMemoryModal } from './SchoolMemoryModal';
import { fetchMemory, saveTeacherPrefs } from '../utils/memoryApi';
import { InsightsDigestModal } from './InsightsDigestModal';
import { ClassLearningModal } from './ClassLearningModal';
import { LessonReplayModal } from './LessonReplayModal';
import { JoinRoomModal } from './JoinRoomModal';

const ClassExamsModal = React.lazy(() => import('./exam/ClassExamsModal'));
const LessonPlanModal = React.lazy(() => import('./plan/LessonPlanModal'));
const PilotReport = React.lazy(() => import('./pilot/PilotReport'));
const GroupsModal = React.lazy(() => import('./groups/GroupsModal'));
const LibraryModal = React.lazy(() => import('./library/LibraryModal'));

/** Steps after which the open slide changes: the next step must wait until it has. */
const SWITCHES_SLIDE = new Set<string>(['new_slide', 'duplicate_slide']);
/** How a step of a several-step command really ended ("pending" = still working when we moved on). */
/** Longer than the server's own deadline, so the server always answers (or stops) first. */
/** Whether a Live lesson starts Lumina's Gemini listening by itself (on unless the teacher turned it off). */
/** The slides one command added: those that came while it was at work, and no later ones. */
interface SlideWatch {
  before: Set<string>;
  ids: Set<string>;
  until: number | null;
}
const SLIDES_TOGETHER_MS = 1200;
/** The pen has been still for this long: the handwriting is read, so that Lumina knows what it says. */
const INK_STILL_MS = 1200;
const REALTIME_AUTO_KEY = 'lumina.realtimeAuto';
/** «1 λεπτό και 30 δευτ.»: a length of time as the messages say it. */
function lengthWords(sec: number): string {
  const min = Math.floor(sec / 60), rest = sec % 60;
  const minutes = min === 1 ? t('1 min') : t('{n} min', { n: min });
  return !min ? t('{n} sec', { n: sec }) : rest ? `${minutes} ${t('{n} sec', { n: rest })}` : minutes;
}

function realtimeAutoOn(): boolean {
  try {
    return window.localStorage.getItem(REALTIME_AUTO_KEY) !== '0';
  } catch {
    return true;
  }
}
function setRealtimeAuto(on: boolean) {
  try {
    window.localStorage.setItem(REALTIME_AUTO_KEY, on ? '1' : '0');
  } catch {
    // private window: only this lesson is affected
  }
}
const VOICE_CLIENT_TIMEOUT_MS = 18000;
/** …and after this long once the server has said that it needs more time. */
const VOICE_SLOW_TIMEOUT_MS = 31000;
/** How long one step of a plan is waited for before it is reported as still working. */
const VOICE_STEP_LIMIT_MS = 90000;
/** The step limit (browser tests may shorten it to check what happens to a step that overruns). */
const voiceStepLimitMs = () => (window as unknown as { __luminaStepLimitMs?: number }).__luminaStepLimitMs || VOICE_STEP_LIMIT_MS;
/** How long an instrument Lumina drew with stays in sight. */
const INSTRUMENT_SHOWN_MS = 2500;
/** Steps that only show or say something: there is no room update to wait for. */
const NO_ROOM_ECHO = new Set<string>(['none', 'cancel', 'undo', 'help', 'zoom', 'go_to_page', 'next_page', 'prev_page', 'lesson_clock', 'poll_results', 'convert_units', 'lesson_summary', 'calc', 'run_experiment']);
import { TeacherMiniBoardsModal } from './MiniBoardsModal';
import { QuestionBankModal } from './QuestionBankModal';
import { RecapHomeworkModal } from './RecapHomeworkModal';

import { StudyPackModal } from './StudyPackModal';
import { ClusterApplyHere, StickyClusterPanel } from './StickyClusterPanel';
import { TeacherToolbar } from './TeacherToolbar';
import type { ClassTimerState } from '@shared/types';
import { NetworkFull } from './NetworkFull';
import { RaisedHands } from './RaisedHands';
import { raisedHands } from '@shared/hands';
import { CaptureResult, WhiteboardCanvas, WhiteboardCanvasHandle } from './WhiteboardCanvas';
import { ArtifactOverlayModal } from './artifacts/ArtifactOverlayModal';
import {
  FlaskConical,
  AlertTriangle,
  ArrowLeft,
  AudioLines,
  AlarmClock,
  Award,
  BarChart3,
  Bot,
  BookOpen,
  Camera,
  Cast,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock,
  Cpu,
  ExternalLink,
  FileBarChart2,
  Film,
  FileText,
  HelpCircle,
  LayoutGrid,
  ArrowDown,
  ArrowUp,
  Trophy,
  Loader2,
  Lock,
  MonitorUp,
  PanelRightClose,
  PanelRightOpen,
  PenTool,
  Pin,
  PlayCircle,
  Plus,
  QrCode,
  Radio,
  Shapes,
  PenLine,
  ShieldAlert,
  SlidersHorizontal,
  Brain,
  Sparkles,
  StopCircle,
  Unlock,
  Users,
  Sigma,
  ClipboardCheck,
  ListChecks,
} from 'lucide-react';
import { t as tr } from '../i18n';
import { connectArrow, memoryKindFor, moveToRegion, nudged, regionPoint, restyleElement, retextElement, tidyLayout, translateElement, partAt, spotInPart, splitParts, voiceColor, inARow, voiceShape } from '../utils/voiceBoardOps';
import type { ArrangeHow, InstrumentKind } from '@shared/voiceTools';
import { arrangeItems } from '../utils/arrange';
import { BoardHistory, type HistoryOps } from '../utils/boardHistory';
import { drawnWith, laidOn, newInstrument, withSettings, type Instrument } from '../utils/instruments';
import { clearOf, hull, listUnder, ticksBeside, resized, pushedDown, madeToFit, copiesOf, coverAfterFirstLine, coverFor, coversToShow, isCover, partOfSlide, sideBySide, standOut, asColumns, asStickies, coversOn, lidsMoved, lidsOf, notesInRows, notesOn, stickyText, coversOfLines, fittedText, linesBox, markWord, markedOn, marksThatFollow, isMark, throwIt, withLabel } from '../utils/boardTools';
import { isOrganised } from '@shared/diagram/organise';
import { isExact } from '@shared/diagram/exact';
import { OrganiseModal } from './OrganiseModal';
import { addMemoryNote, deleteMemoryNote } from '../utils/memoryApi';
import { lookupName } from '../utils/lookupNames';
import { putGroupsOnBoard } from './groups/board';
import { PlanStrip } from './plan/PlanStrip';
import { planByVoice } from './plan/voice';
import { pilotLink } from '../utils/pilot';
import type { GroupsWish } from './groups/GroupsModal';
import { codeSize, drawnBounds, getElementBounds, STICKY_PAPER, wordBoxes } from '../utils/canvasRenderer';
import { labForm } from '@shared/lab/program';
import { textWithWord, wordPlaces } from '@shared/boardWords';
import { arrangeLines, pointsIn, rowSaid, textToArrange, type LineAct, type NoteAct } from '@shared/textLines';
import { seenLength } from '@shared/diagram/bounds';
import { MOST_TEAMS, newTeams, oneMoreTeam, teamSaid } from '@shared/scoreboard';
import { ScoreboardWidget } from './ScoreboardWidget';
import { said } from '../utils/said';

interface TeacherViewProps {
  roomCode: string;
  clientId: string;
  teacherToken: string;
  onExit: () => void;
}

export const TeacherView: React.FC<TeacherViewProps> = ({
  roomCode,
  clientId,
  teacherToken,
  onExit,
}) => {
  const {
    roomState,
    connected,
    networkFull,
    retryNow,
    offlineChanges,
    refusedChanges,
    error,
    notice: serverNotice,
    liveStrokes,
    laser,
    quizResults,
    exerciseTallies,
    remoteCursors,
    lastRtcSignal,
    voiceResults,
    voiceProgress,
    quickTestResult,
    send,
    socketBuffered,
    beginActionAcks,
    runInOperation,
    bindOperation,
    waitForActionAcks,
    onRealtime,
  } = useClassroomSocket({
    roomCode,
    role: 'teacher',
    clientId,
    name: 'Teacher',
    teacherToken,
  });

  const canvasHandleRef = useRef<WhiteboardCanvasHandle>(null);
  /** Undo and redo, slide by slide. */
  const historyRef = useRef(new BoardHistory());
  const marksSeenRef = useRef(new Map<string, BoardElement[]>());
  const [instrument, setInstrument] = useState<Instrument | null>(null);
  /** One Lumina took out only to draw with, about to go away, and what lay there before it. */
  const lentRef = useRef<{ it: Instrument; before: Instrument | null } | null>(null);

  const [activeTool, setActiveTool] = useState<BoardTool>('pen');
  const [activeColor, setActiveColor] = useState('#0f172a');
  const [strokeWidth, setStrokeWidth] = useState(3);
  const [palmRejection, setPalmRejection] = useState(false);
  const [smartShapes, setSmartShapes] = useState(() => {
    try {
      return localStorage.getItem('luminaboard:smart-shapes') !== '0';
    } catch {
      return true;
    }
  });
  const [fillShapes, setFillShapes] = useState(false);
  const [stickyColor, setStickyColor] = useState<StickyColor>('amber');
  const [copilotPending, setCopilotPending] = useState<CopilotPendingRequest | null>(null);
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [drawOverWidgets, setDrawOverWidgets] = useState(false);

  const [storedAiSettings, setAiSettings] = useState<AISettings>(loadAISettings);
  const demoAllowed = useDemoAllowed(roomState?.demo);
  /** A saved "Smart Demo Engine" choice never applies in a real production lesson. */
  const aiSettings = useMemo<AISettings>(
    () =>
      storedAiSettings.provider === 'demo' && !demoAllowed
        ? { ...storedAiSettings, provider: 'auto' }
        : storedAiSettings,
    [storedAiSettings, demoAllowed]
  );
  const [showAISettings, setShowAISettings] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [showStudyPack, setShowStudyPack] = useState(false);
  const [showDigest, setShowDigest] = useState(false);
  const [showLearning, setShowLearning] = useState(false);
  const [showReplay, setShowReplay] = useState(false);
  /** Page the sticky-grouping panel works on (stays fixed if the teacher changes slide). */
  const [clusterPageId, setClusterPageId] = useState<string | null>(null);
  const [showHandout, setShowHandout] = useState(false);
  const [showBookImporter, setShowBookImporter] = useState(false);
  /** Formula editor: `null` closed, `'new'` for a new formula, or the math element being edited. */
  const [formulaEditing, setFormulaEditing] = useState<'new' | MathElement | null>(null);
  const [diagramEditing, setDiagramEditing] = useState<'new' | 'table' | DiagramElement | null>(null);
  /** The sketch canvas beside the board (Excalidraw). Its drawing is kept on the server. */
  const [sketchOpen, setSketchOpen] = useState(false);
  const [sketchLive, setSketchLive] = useState(true);
  /** Changes to remount the canvas with a different drawing. */
  const [sketchKey, setSketchKey] = useState(0);
  const [sketchInitial, setSketchInitial] = useState<unknown[]>([]);
  /** The picture on the board being edited, when the sketch was reopened from it. */
  const [sketchImage, setSketchImage] = useState<{ id: string; pageId: string; x: number; y: number; width: number } | null>(null);
  const sketchPanelRef = useRef<SketchPanelHandle>(null);
  const sketchElementsRef = useRef<unknown[] | null>(null);
  const sketchSendTimerRef = useRef<number | null>(null);
  const sketchRestoredRef = useRef(false);
  const [showRecapModal, setShowRecapModal] = useState(false);
  const [showExams, setShowExams] = useState(false);
  const [homework, setHomework] = useState<HomeworkWish | null>(null);
  const [showMiniBoards, setShowMiniBoards] = useState(false);
  const [openHeaderMenu, setOpenHeaderMenu] = useState<'class' | 'controls' | 'slides' | null>(null);
  const [showAudioBar, setShowAudioBar] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  // On a phone the panel covers the board, so it starts closed.
  const [sidebarOpen, setSidebarOpen] = useState(() => window.innerWidth >= 1024);
  const [showTourModal, setShowTourModal] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [showLabs, setShowLabs] = useState(false);
  const [showQuestionBank, setShowQuestionBank] = useState(false);
  const [bankPoll, setBankPoll] = useState<QuickPoll | null>(null);
  const [teachChecklistDismissed, setTeachChecklistDismissed] = useState(
    () => localStorage.getItem('luminaboard:teacher-checklist-dismissed') === '1'
  );
  const [customTimerMins, setCustomTimerMins] = useState('5');
  const [sidebarTab, setSidebarTab] = useState<'ai' | 'copilot' | 'listener' | 'pulse' | 'slides'>('ai');

  const [lassoState, setLassoState] = useState<{
    rect: SelectionRect;
    anchor: { x: number; y: number };
    capture: CaptureResult;
  } | null>(null);
  const [aiLoading, setAiLoading] = useState<AIAction | 'beautify' | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [openedArtifactId, setOpenedArtifactId] = useState<string | null>(null);
  const [importingFiles, setImportingFiles] = useState(false);

  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const [screenVideoReady, setScreenVideoReady] = useState<HTMLVideoElement | null>(null);
  const lastFrameSignatureRef = useRef<Uint8Array | null>(null);

  const currentPage = useMemo(() => {
    if (!roomState) return null;
    return (
      roomState.pages.find((p) => p.id === roomState.currentPageId) || roomState.pages[0] || null
    );
  }, [roomState]);
  /** A long program down to the foot of the slide, with the left side free: Lumina's cards stand there, not over its last lines. */
  const toastAside = useMemo(() => {
    const boxes = (currentPage?.elements ?? []).map((el) => ({ code: el.kind === 'text' && Boolean(el.code), ...getElementBounds(el) }));
    return boxes.some((b) => b.code && b.x >= 600 && b.y + b.h > BOARD_HEIGHT - 90) && boxes.every((b) => b.x >= 600) && !(roomState?.pinnedWidgets ?? []).some((w) => w.pageId === currentPage?.id);
  }, [currentPage, roomState?.pinnedWidgets]);
  const cardOnSlide = (roomState?.pinnedWidgets || []).some((w) => w.pageId === currentPage?.id);

  // ---------- Undo and redo ----------
  const [canRedo, setCanRedo] = useState(false);
  useEffect(() => {
    if (!currentPage) return;
    historyRef.current.see(currentPage.id, [...currentPage.elements, ...cardsOnSlide(roomState?.pinnedWidgets, currentPage.id)]);
    roomState?.pinnedWidgets.forEach((w) => cardsSeenRef.current.set(w.id, w));
    setCanRedo(historyRef.current.canRedo(currentPage.id));
    // An underlined word that moved takes its line with it.
    const before = marksSeenRef.current.get(currentPage.id);
    marksSeenRef.current.set(currentPage.id, currentPage.elements);
    if (!before || before === currentPage.elements) return;
    const { put, remove } = marksThatFollow(before, currentPage.elements, drawnBounds, (el, word) => (el.kind === 'text' ? wordBoxes(el, word) : []));
    remove.forEach((elementId) => send({ type: 'board:element_delete', pageId: currentPage.id, elementId }));
    put.forEach((element) => send({ type: 'board:element_add', pageId: currentPage.id, element }));
  }, [currentPage, roomState?.pinnedWidgets]);
  const slideWatchesRef = useRef<SlideWatch[]>([]);
  useEffect(() => {
    const now = Date.now(), pages = roomState?.pages ?? [];
    for (const w of slideWatchesRef.current) {
      if (w.until !== null && now > w.until) continue;
      const fresh = pages.filter((p) => !w.before.has(p.id) && !w.ids.has(p.id));
      if (!fresh.length) continue;
      fresh.forEach((p) => w.ids.add(p.id));
      w.until ??= now + SLIDES_TOGETHER_MS;
    }
  }, [roomState?.pages]);
  /** Every card seen in this lesson: the history knows it only by its id and place. */
  const cardsSeenRef = useRef(new Map<string, PinnedWidget>());
  const lastClosedRef = useRef<Array<{ widget: PinnedWidget; state?: SyncedState }>>([]);
  const applyHistory = (pageId: string, ops: HistoryOps | null) => {
    if (!ops) return false;
    ops.remove.forEach((elementId) => send(cardsSeenRef.current.has(elementId) ? { type: 'widget:unpin', widgetId: elementId } : { type: 'board:element_delete', pageId, elementId }));
    ops.put.forEach((element) => {
      const card = cardsSeenRef.current.get(element.id);
      if (card) putCard({ ...card, pageId, ...cardBox(element) });
      else send({ type: 'board:element_add', pageId, element });
    });
    setCanRedo(historyRef.current.canRedo(pageId));
    return true;
  };
  /** An experiment, a book page, a tool: back on its slide, an experiment with the settings it had. */
  const putCard = (widget: PinnedWidget, state?: SyncedState) => {
    const there = roomStateRef.current?.pinnedWidgets.some((w) => w.id === widget.id);
    const { x, y, width, height } = widget;
    if (there) return void send({ type: 'widget:update', widgetId: widget.id, patch: { x, y, width, height } });
    const had = state ?? roomStateRef.current?.artifactSyncStates[widget.artifactId];
    send({ type: 'widget:pin', widget });
    if (had && widget.artifactId.startsWith('lab:')) send({ type: 'ai:sync_state', artifactId: widget.artifactId, state: had });
  };
  /** What must be kept of some cards to bring them back as they were. */
  const keepCards = (cards: PinnedWidget[]) => cards.map((widget) => ({ widget, state: labIdOf(widget.widgetKind) ? labOf(widget.id)?.snapshot() ?? roomStateRef.current?.artifactSyncStates[widget.artifactId] : undefined }));
  /** Takes cards off the slide. Returns how to bring them back. */
  const removeCards = (cards: PinnedWidget[]): (() => void) => {
    const kept = keepCards(cards);
    if (kept.some((k) => k.state)) stopSweep();
    cards.forEach((w) => send({ type: 'widget:unpin', widgetId: w.id }));
    lastClosedRef.current = kept;
    return () => kept.forEach((k) => putCard(k.widget, k.state));
  };
  /** False: there was nothing to take back. */
  const undoBoard = (): boolean => {
    const page = roomStateRef.current?.pages.find((p) => p.id === currentPage?.id);
    if (!page) return false;
    if (applyHistory(page.id, historyRef.current.undo(page.id))) return true;
    // Nothing done since the page was opened: the last item goes, as before a reload. Redo brings it back.
    const last = page.elements[page.elements.length - 1];
    if (!last) return false;
    historyRef.current.undoing();
    send({ type: 'board:element_delete', pageId: page.id, elementId: last.id });
    return true;
  };
  const redoBoard = () => Boolean(currentPage) && applyHistory(currentPage!.id, historyRef.current.redo(currentPage!.id));

  // ---------- Live lesson: the microphone stays on for the whole lesson while enabled ----------
  const liveOn = Boolean(roomState?.liveNotes?.enabled);
  const [livePaused, setLivePaused] = useState(false);
  const [lastHeard, setLastHeard] = useState('');
  const [speechLang, setSpeechLang] = useState<string>(() => {
    try {
      const saved = window.localStorage.getItem('lumina.speechLang');
      if (saved) return saved;
    } catch {
      // storage unavailable
    }
    if (getLang() === 'el') return 'el-GR';
    const nav = typeof navigator !== 'undefined' ? navigator.language : 'en-US';
    const exact = SPEECH_LANGUAGES.find((l) => l.code.toLowerCase() === nav.toLowerCase());
    const sameLang = SPEECH_LANGUAGES.find((l) => l.code.slice(0, 2) === nav.slice(0, 2).toLowerCase());
    return exact?.code || sameLang?.code || 'en-US';
  });
  const livePageIdRef = useRef<string>('');
  livePageIdRef.current = currentPage?.id || '';
  const pushTeacherSpeech = (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    setLastHeard(clean);
    send({
      type: 'listener:transcript_add',
      segment: {
        id: `seg-${Math.random().toString(36).slice(2, 10)}`,
        timestamp: Date.now(),
        speaker: 'teacher',
        text: clean,
        pageId: livePageIdRef.current,
        tags: autoTagText('teacher', clean),
      },
    });
  };
  // ---------- Voice commands: "Lumina, next slide" ----------
  const [voiceToasts, setVoiceToasts] = useState<VoiceToast[]>([]);
  // What Lumina heard and did, kept after the toasts fade (the cheat-sheet and the Live lesson panel show it).
  const [voiceLog, setVoiceLog] = useState<VoiceLogEntry[]>([]);
  const voiceLogRef = useRef<VoiceLogEntry[]>([]);
  voiceLogRef.current = voiceLog;
  const [cheatSheetOpen, setCheatSheetOpen] = useState(false);
  const closeCheatSheet = useCallback(() => setCheatSheetOpen(false), []);
  const [showIdeas, setShowIdeas] = useState(suggestionsOn);
  const changeIdeas = (on: boolean) => {
    keepSuggestions(on);
    setShowIdeas(on);
  };
  const [walkthroughOpen, setWalkthroughOpen] = useState(false);
  const closeWalkthrough = useCallback(() => setWalkthroughOpen(false), []);
  const voiceToastsRef = useRef<VoiceToast[]>([]);
  voiceToastsRef.current = voiceToasts;
  const voiceUndoRef = useRef(new Map<string, () => void>());
  const voiceConfirmRef = useRef(new Map<string, () => void>());
  const lastVoiceUndoIdRef = useRef<string | null>(null);
  const voiceTimersRef = useRef(new Map<string, number>());
  /** Set when the teacher said only "Lumina": the next sentence is the command. */
  const [commandArmedUntil, setCommandArmedUntil] = useState(0);
  const commandArmedUntilRef = useRef(0);
  commandArmedUntilRef.current = commandArmedUntil;
  const [confirmSends, setConfirmSends] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('lumina.voiceConfirmSends') !== '0';
    } catch {
      return true;
    }
  });
  /** Phase 12: act on instructions meant for Lumina without hearing her name. On unless turned off. */
  const [listenAll, setListenAll] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('lumina.listenAll') !== '0';
    } catch {
      return true;
    }
  });
  const listenAllRef = useRef(listenAll);
  listenAllRef.current = listenAll;
  /** Offers formulas and graphs while the teacher explains. Off unless turned on. */
  const [followAlong, setFollowAlong] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('lumina.followAlong') === '1';
    } catch {
      return false;
    }
  });
  const rememberSetting = (key: string, value: boolean) => {
    try {
      window.localStorage.setItem(key, value ? '1' : '0');
    } catch {
      // storage unavailable
    }
  };
  const changeListenAll = (value: boolean) => {
    setListenAll(value);
    rememberSetting('lumina.listenAll', value);
  };
  const changeFollowAlong = (value: boolean) => {
    setFollowAlong(value);
    rememberSetting('lumina.followAlong', value);
  };
  const changeConfirmSends = (value: boolean) => {
    setConfirmSends(value);
    try {
      window.localStorage.setItem('lumina.voiceConfirmSends', value ? '1' : '0');
    } catch {
      // storage unavailable
    }
  };
  const [quizDelivery, setQuizDelivery] = useState<QuizDelivery>(() => {
    try {
      return window.localStorage.getItem('lumina.quizDelivery') === 'devices' ? 'devices' : 'screen';
    } catch {
      return 'screen';
    }
  });
  const rememberQuizDelivery = (value: QuizDelivery) => {
    setQuizDelivery(value);
    try {
      window.localStorage.setItem('lumina.quizDelivery', value);
    } catch {
      // storage unavailable
    }
  };
  /** The signed-in teacher's saved preferences (null when not signed in). */
  const [teacherPrefs, setTeacherPrefs] = useState<TeacherPreferences | null>(null);
  const [showMemory, setShowMemory] = useState(false);
  const [showLibrary, setShowLibrary] = useState(false);
  const [showPlan, setShowPlan] = useState(false);
  const [pilot] = useState(pilotLink);
  const [reporting, setReporting] = useState(false);
  const [groupsFor, setGroupsFor] = useState<GroupsWish | null>(null);
  const closeMemory = useCallback(() => setShowMemory(false), []);
  useEffect(() => {
    let cancelled = false;
    fetchMemory()
      .then((m) => {
        if (cancelled) return;
        setTeacherPrefs(m.prefs);
        rememberQuizDelivery(m.prefs.quizDelivery);
      })
      .catch(() => {
        // Not signed in or offline: local settings apply.
      });
    return () => {
      cancelled = true;
    };
  }, []);
  const applyTeacherPrefs = (prefs: TeacherPreferences) => {
    setTeacherPrefs(prefs);
    rememberQuizDelivery(prefs.quizDelivery);
  };
  const changeQuizDelivery = (value: QuizDelivery) => {
    rememberQuizDelivery(value);
    if (teacherPrefs) {
      setTeacherPrefs({ ...teacherPrefs, quizDelivery: value });
      saveTeacherPrefs({ quizDelivery: value }).catch(() => {
        // Kept locally; the server copy updates next time.
      });
    }
  };
  /** Quiz whose answer key is hidden on the teacher's (projected) screen. */
  const [hiddenKeyArtifactId, setHiddenKeyArtifactId] = useState<string | null>(null);
  /** The questions of a ready lesson were asked for: they open here when they arrive, without the answers. */
  const lessonQuizWanted = useRef(false);
  useEffect(() => {
    const id = roomState?.activeArtifactId;
    if (!lessonQuizWanted.current || !id?.startsWith('lesson-')) return;
    lessonQuizWanted.current = false;
    setOpenedArtifactId(id);
    setHiddenKeyArtifactId(id);
  }, [roomState?.activeArtifactId, roomState?.artifacts]);
  /**
   * Who is waiting for a card's real outcome (a step of a several-step command). Resolved the
   * moment the card leaves "thinking" for good, never by guessing from timers.
   */
  const voiceOutcomeWaitersRef = useRef(new Map<string, (status: VoiceOutcome, title?: string) => void>());
  /** Phase 18: who wants to know the moment a card starts waiting for the teacher's yes. */
  const voiceAskWaitersRef = useRef(new Map<string, (question: string) => void>());
  /** Phase 20: what the step runner needs from this screen (operations, receipts, outcomes). */
  const operationDeps = (): OperationDeps => ({
    beginActionAcks,
    runInOperation,
    waitForActionAcks,
    outcomeWaiters: voiceOutcomeWaitersRef.current,
    askWaiters: voiceAskWaitersRef.current,
    limitMs: voiceStepLimitMs(),
  });
  const settleVoiceOutcome = (id: string, status: VoiceOutcome, title?: string) => {
    const resolve = voiceOutcomeWaitersRef.current.get(id);
    if (!resolve) return;
    voiceOutcomeWaitersRef.current.delete(id);
    resolve(status, title);
  };
  const removeVoiceToast = useCallback((id: string) => {
    const timer = voiceTimersRef.current.get(id);
    if (timer) window.clearTimeout(timer);
    voiceTimersRef.current.delete(id);
    voiceConfirmRef.current.delete(id);
    setVoiceToasts((prev) => prev.filter((t) => t.id !== id));
    // A card that goes away before it finished (an unanswered question fading out) was not done.
    settleVoiceOutcome(id, 'cancelled');
  }, []);
  const patchVoiceToast = useCallback(
    (id: string, patch: Partial<VoiceToast>) => {
      setVoiceToasts((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
      setVoiceLog((prev) =>
        prev.map((e) =>
          e.id === id ? { ...e, status: patch.status ?? e.status, title: patch.title ?? e.title, at: Date.now() } : e
        )
      );
      const status = patch.status;
      if (!status || status === 'thinking') return;
      if (status === 'confirm') {
        const ask = voiceAskWaitersRef.current.get(id);
        voiceAskWaitersRef.current.delete(id);
        ask?.(patch.title || '');
      }
      if (status === 'done' || status === 'info' || status === 'error' || status === 'partial') settleVoiceOutcome(id, patch.cancelled ? 'cancelled' : status, patch.title);
      const old = voiceTimersRef.current.get(id);
      if (old) window.clearTimeout(old);
      // Results fade on their own; a pending confirmation waits longer, then counts as cancelled.
      const ms = status === 'confirm' ? 30000 : status === 'done' && patch.canUndo ? 10000 : 7000;
      voiceTimersRef.current.set(id, window.setTimeout(() => removeVoiceToast(id), ms));
    },
    [removeVoiceToast]
  );
  useEffect(
    () => () => {
      voiceTimersRef.current.forEach((t) => window.clearTimeout(t));
    },
    []
  );
  const roomStateRef = useRef(roomState);
  roomStateRef.current = roomState;
  /** Resolved when the next room update from the server arrives (a step's change has landed). */
  const roomEchoWaitersRef = useRef(new Set<() => void>());
  useEffect(() => {
    const waiting = [...roomEchoWaitersRef.current];
    roomEchoWaitersRef.current.clear();
    waiting.forEach((resolve) => resolve());
  }, [roomState]);
  const waitForRoomEcho = (ms: number) =>
    new Promise<void>((resolve) => {
      const done = () => {
        window.clearTimeout(timer);
        roomEchoWaitersRef.current.delete(done);
        resolve();
      };
      const timer = window.setTimeout(done, ms);
      roomEchoWaitersRef.current.add(done);
    });
  /** A slide Lumina asked for and that is not the open one yet: what is said next is meant for it. */
  const slideComingRef = useRef<{ from: string; until: number } | null>(null);
  const slideIsComing = () => {
    const c = slideComingRef.current;
    if (c && (Date.now() >= c.until || roomStateRef.current?.currentPageId !== c.from)) slideComingRef.current = null;
    return slideComingRef.current;
  };
  const slideLanded = async () => {
    for (let c = slideIsComing(); c; c = slideIsComing()) await waitForRoomEcho(Math.max(1, c.until - Date.now()));
  };
  /** Several-step commands still running, so "stop" can end them between steps. */
  const voicePlanRunsRef = useRef(new Map<string, { stopped: boolean }>());
  /**
   * Stops a command: its planning on the server (and the AI calls it started), and the rest of
   * its steps if it is already running. id "*" stops everything in flight.
   */
  const stopVoiceCommand = (id: string) => {
    const base = id === '*' ? '*' : id.split('~')[0];
    send({ type: 'live:command_cancel', id: base });
    for (const [planId, run] of voicePlanRunsRef.current) if (base === '*' || planId === base) run.stopped = true;
  };
  const openedArtifactTitleRef = useRef<string | undefined>(undefined);
  /** The item Lumina last added or changed, so "make it red" has a target. */
  const lastTouchedRef = useRef<{ id: string; at: number } | null>(null);
  /** What Lumina last wrote to a named part of a slide, so the next line for it goes underneath. */
  /** The plan whose formulas stand in rows with their words, and where each goes. */
  const rowsRef = useRef<{ steps: VoiceAction[]; pageId: string; rows: Rows | null; fresh?: VoiceAction } | null>(null);
  const wroteAtRef = useRef<{ pageId: string; position: string; ids: Set<string> } | null>(null);
  /** The steps of the command being carried out. */
  /** The lines written at the side of a drawing for the last command, so that the next one goes under them. */
  const besideRef = useRef<{ pageId: string; heard: string; ids: Set<string> } | null>(null);
  const planStepsRef = useRef<VoiceCommandResult['action'][]>([]);
  /** Where the notes and shapes of one sentence go, found for all of them at the first. */
  const inRowRef = useRef<{ steps: VoiceCommandResult['action'][]; at: Array<{ x: number; y: number }> | null } | null>(null);
  /** What Lumina wrote as separate remarks: as said, and as it stands on the board, so that one the teacher changed is left alone. */
  const remarksRef = useRef<Array<Remark & { id: string; pageId: string; wrote: string; at: number }>>([]);
  /** Items just sent, so that two things made at once do not get the same place. */
  const justAddedRef = useRef<Array<{ at: number; pageId: string; el: BoardElement }>>([]);
  // Once it is on the slide it is there: if undo or somebody takes it away a second later, its place is free.
  useEffect(() => {
    if (!justAddedRef.current.length) return;
    const there = new Set(roomState?.pages.flatMap((p) => p.elements.map((el) => el.id)));
    justAddedRef.current = justAddedRef.current.filter((j) => !there.has(j.el.id));
  }, [roomState?.pages]);
  /** …unless it is gone, or something newer was put on the slide since: then "it" is not certain. */
  const touchedId = () => {
    const last = lastTouchedRef.current;
    const page = roomStateRef.current?.pages.find((p) => p.id === roomStateRef.current?.currentPageId);
    if (last && page && roomStateRef.current?.pinnedWidgets.some((w) => w.id === last.id && w.pageId === page.id)) return page.elements.some((el) => el.createdAt > last.at) ? undefined : last.id;
    if (!last || !page?.elements.some((el) => el.id === last.id)) return undefined;
    return page.elements.some((el) => el.id !== last.id && el.createdAt > last.at) ? undefined : last.id;
  };
  /** The context every command carries; the preview sends the same so its plan can be reused. */
  const voiceCommandContext = () => {
    const pending = [...voiceToastsRef.current].reverse().find((t) => t.status === 'confirm');
    return {
      openArtifactTitle: openedArtifactTitleRef.current,
      pendingConfirmation: pending?.title,
      recent: voiceLogRef.current.filter((e) => e.status === 'done').slice(-3).map((e) => e.title),
      selectedIds: (() => {
        const sel = canvasHandleRef.current?.getSelectedIds?.() ?? [];
        return sel.length ? sel.slice(0, 40) : undefined;
      })(),
      touchedId: touchedId(),
      lab: describeOpenLab(),
    };
  };
  /**
   * «Λούμινα, …» words that held still while the teacher is still talking: the server starts
   * planning now, and the final words reuse that plan if they come out the same.
   */
  const lastPreviewRef = useRef('');
  /** The recogniser's other guesses at a command, without her name. */
  const otherCommands = (command: string, guesses?: string[]) => {
    const rest = (guesses || []).map((g) => splitWakePhrase(g)?.command ?? g).filter((g) => g && g !== command);
    return rest.length ? [...new Set(rest)].slice(0, 2) : undefined;
  };
  const previewVoiceCommand = (heard: string, guesses?: string[]) => {
    const split = splitWakePhrase(heard.trim());
    const command = split ? split.command : commandArmedUntilRef.current > Date.now() ? heard.trim() : '';
    if (!command || command.split(/\s+/).length < 2 || command === lastPreviewRef.current) return;
    // A «ναι»/«όχι» to a waiting question is answered on the spot, never planned.
    if (yesOrNo(command) && voiceToastsRef.current.some((t) => t.status === 'confirm')) return;
    lastPreviewRef.current = command;
    sendInkNow();
    send({ type: 'live:command_preview', text: command, context: { ...voiceCommandContext(), alsoHeard: otherCommands(command, guesses) } });
  };
  const sendVoiceCommand = (command: string, guesses?: string[]) => {
    const text = command.trim();
    if (!text) return;
    const id = `vc-${Math.random().toString(36).slice(2, 10)}`;
    setVoiceToasts((prev) => [...recentToasts(prev), { id, heard: text, status: 'thinking', title: tr('Working on it…'), createdAt: Date.now() }]);
    setVoiceLog((prev) => [...prev.slice(-11), { id, heard: text, status: 'thinking', title: tr('Working on it…'), at: Date.now() }]);
    lastPreviewRef.current = '';
    sendInkNow();
    send({ type: 'live:command', id, text, context: { ...voiceCommandContext(), alsoHeard: otherCommands(text, guesses) } });
    // If the answer never comes (connection dropped), don't leave a spinner forever, and tell the
    // server to stop: a plan arriving after this must not be carried out behind the teacher's back.
    waitForVoice(id, VOICE_CLIENT_TIMEOUT_MS);
  };
  const waitForVoice = (id: string, ms: number) => {
    window.clearTimeout(voiceTimersRef.current.get(id));
    voiceTimersRef.current.set(
      id,
      window.setTimeout(() => {
        const t = voiceToastsRef.current.find((x) => x.id === id);
        if (t?.status === 'thinking') {
          stopVoiceCommand(id);
          patchVoiceToast(id, { status: 'error', title: tr('No answer from Lumina'), detail: tr('Nothing was changed. Check the connection and try again.') });
        }
      }, ms)
    );
  };
  // A picture or full notes take longer: the server says so, and the wait starts again.
  const slowVoiceIdsRef = useRef(new Set<string>());
  useEffect(() => {
    for (const id of voiceProgress) {
      if (slowVoiceIdsRef.current.has(id)) continue;
      slowVoiceIdsRef.current.add(id);
      if (!voiceToastsRef.current.some((x) => x.id === id && x.status === 'thinking')) continue;
      patchVoiceToast(id, { title: tr('Preparing it…') });
      waitForVoice(id, VOICE_SLOW_TIMEOUT_MS);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voiceProgress]);
  /** The last few lesson sentences, so Lumina can tell who a sentence without her name was for. */
  const recentSpeechRef = useRef<string[]>([]);
  /** Sentences heard without "Lumina", sent to be judged: their text, to show if they are acted on. */
  const overheardRef = useRef(new Map<string, string>());
  const lastOfferAtRef = useRef(0);
  const lastFollowAskAtRef = useRef(0);
  const sendOverheard = (text: string, id = `oh-${Math.random().toString(36).slice(2, 10)}`) => {
    overheardRef.current.set(id, text);
    sendInkNow();
    // One offer at a time: a follow-along card stays up a while, so don't ask for the next one at once.
    const wantOffer = followAlong && Date.now() - lastOfferAtRef.current > 25000;
    send({
      type: 'live:command',
      id,
      text,
      overheard: true,
      followAlong: wantOffer,
      context: {
        openArtifactTitle: openedArtifactTitleRef.current,
        recent: voiceLogRef.current.filter((e) => e.status === 'done').slice(-3).map((e) => e.title),
        speech: recentSpeechRef.current.slice(-4),
        touchedId: touchedId(),
        lab: describeOpenLab(),
      },
    });
  };
  /** A plain «ναι» / «όχι» answers the question Lumina is waiting on, without her name. */
  /**
   * What was heard, kept back for a moment before it goes to the lesson notes: when Lumina acts on
   * it, it was a request and not lesson talk, so «write three integrals» is not also noted.
   */
  const heldSpeechRef = useRef<Array<{ key: string; text: string; timer: number }>>([]);
  const releaseSpeech = (key: string, acted: boolean) => {
    const held = heldSpeechRef.current.find((h) => h.key === key);
    if (!held) return;
    window.clearTimeout(held.timer);
    heldSpeechRef.current = heldSpeechRef.current.filter((h) => h !== held);
    const rest = lessonSpeech(held.text, acted, (roomStateRef.current?.students || []).map((st) => st.name));
    if (rest) pushTeacherSpeech(rest);
  };
  const holdSpeech = (key: string, text: string, ms: number) => {
    setLastHeard(text);
    heldSpeechRef.current.push({ key, text, timer: window.setTimeout(() => releaseSpeech(key, false), ms) });
  };
  const answerPendingConfirm = (clean: string): boolean => {
    const pending = [...voiceToastsRef.current].reverse().find((t) => t.status === 'confirm');
    if (!pending) return false;
    const answer = yesOrNo(clean);
    if (!answer) return false;
    setLastHeard(clean);
    if (answer === 'yes') confirmVoiceToast(pending.id);
    else cancelVoiceToast(pending.id);
    return true;
  };
  /** «της Β» / «το δεύτερο» picks one of the places of the book on the card. */
  const answerBookAsk = (clean: string): boolean => {
    const choices = bookAskRef.current?.action.choices;
    const at = choices ? answersChoice(clean, choices) : null;
    if (at === null) return false;
    setLastHeard(clean);
    pickBookPlace(at);
    return true;
  };
  /** A plain «ναι» soon after an experiment was suggested brings it; «όχι» puts the card away. */
  const answerOffer = (clean: string): boolean => {
    const offer = overheardOfferRef.current;
    if (offer?.action.kind !== 'open_lab') return false;
    const answer = Date.now() - lastOfferAtRef.current < 15000 ? yesOrNo(clean) : null;
    if (!answer) return false;
    setLastHeard(clean);
    if (answer === 'yes') placeOverheardOffer();
    else setOverheardOffer(null);
    return true;
  };
  /** A tap instead of words: something of the school book, prepared by the server like a spoken request. */
  const askBook = (book: NonNullable<VoiceCommandContext['book']>, heard: string) => {
    const id = `vc-${Math.random().toString(36).slice(2, 10)}`;
    setVoiceToasts((prev) => [...recentToasts(prev), { id, heard, status: 'thinking', title: tr('Working on it…'), createdAt: Date.now() }]);
    setVoiceLog((prev) => [...prev.slice(-11), { id, heard, status: 'thinking', title: tr('Working on it…'), at: Date.now() }]);
    send({ type: 'live:command', id, text: heard, context: { book } });
    waitForVoice(id, VOICE_CLIENT_TIMEOUT_MS);
  };
  const pickBookPlace = (at: number) => {
    const ask = bookAskRef.current;
    const choice = ask?.action.choices?.[at];
    if (!ask || !choice) return;
    setBookAsk(null);
    const { part, length, text: about } = ask.action;
    askBook({ key: choice.key, part: part && part !== 'close' ? part : 'both', length: length === 'short' ? length : undefined, about }, choice.label);
  };
  const askFromBookCard = (widgetId: string, ask: BookAsk) => {
    const card = roomStateRef.current?.pinnedWidgets.find((w) => w.id === widgetId);
    if (!card) return;
    if ('turnTo' in ask) {
      send({ type: 'widget:pin', widget: { ...card, widgetKind: `book:${ask.turnTo}` } });
      if (ask.lesson) send({ type: 'room:set_lesson', lesson: ask.lesson });
    } else if ('notes' in ask) askBook({ key: ask.notes, part: 'notes' }, tr('Notes on this'));
    else if ('lab' in ask) openLab(ask.lab);
    else runQuickCheck(ask.quiz);
  };
  /**
   * Sets an experiment that was just opened from what was said about it («γωνία 30 μοίρες, χωρίς τριβή»).
   * The server reads the words against the experiment's own settings, as if they were said now.
   */
  const labAnswersRef = useRef(new Map<string, (r: VoiceCommandResult) => void>());
  const setUpLab = async (widgetId: string, said: string): Promise<{ set: string[]; missed: string[] }> => {
    const text = said.replace(/^(?:με|with|όπου|where)\s+/i, '');
    const lab = await labReady(widgetId, 9000);
    if (!lab) return { set: [], missed: [text] };
    openedLabRef.current = null;
    touchLab(lab);
    const id = `lab-${Math.random().toString(36).slice(2, 10)}`;
    const shown = describeOpenLab(lab);
    const answer = await new Promise<VoiceCommandResult | null>((resolve) => {
      const timer = window.setTimeout(() => resolve(null), VOICE_CLIENT_TIMEOUT_MS);
      labAnswersRef.current.set(id, (r) => {
        window.clearTimeout(timer);
        resolve(r);
      });
      send({ type: 'live:command', id, text, context: { lab: shown && { ...shown, opening: true } } });
    });
    labAnswersRef.current.delete(id);
    const set: string[] = [], missed: string[] = [];
    for (const step of answer ? answer.steps ?? (answer.action ? [answer.action] : []) : []) {
      if (step.kind !== 'set_parameter' && step.kind !== 'run_experiment') {
        if (step.reply) missed.push(tr(step.reply));
        continue;
      }
      const out = step.kind === 'set_parameter' ? await setOnLab(lab, step) : await actOnLab(lab, step);
      if ('done' in out) set.push(out.done);
      else if (out.now) set.push(out.now);
      else missed.push(out.info);
    }
    // No answer at all: nothing was set. An answer with nothing in it: the words only named the experiment.
    return { set, missed: answer ? missed : [text] };
  };
  /** Every final sentence goes through here: lesson speech to the notes, "Lumina, ..." to commands. */
  const handleHeard = (text: string, guesses?: string[]) => {
    const clean = text.trim();
    if (!clean) return;
    const split = splitWakePhrase(clean);
    if (!split) {
      if (commandArmedUntilRef.current > Date.now()) {
        setCommandArmedUntil(0);
        setLastHeard(clean);
        if (!answerBookAsk(clean)) sendVoiceCommand(clean, guesses);
        return;
      }
      if (answerPendingConfirm(clean) || answerBookAsk(clean) || answerOffer(clean)) return;
      let held = false;
      if (listenAllRef.current) {
        const students = (roomStateRef.current?.students || []).map((st) => st.name);
        const offerOk = followAlong && Date.now() - lastOfferAtRef.current > 25000;
        const check = overheardAsHeard(clean, { students, followAlong: offerOk });
        // Explanations only ask for an offer now and then; instructions always go through.
        const followTooSoon = check.why === 'follow' && Date.now() - lastFollowAskAtRef.current < 10000;
        if (check.candidate && !followTooSoon) {
          if (check.why === 'follow') lastFollowAskAtRef.current = Date.now();
          const id = `oh-${Math.random().toString(36).slice(2, 10)}`;
          // It sounds like a request: noted only once Lumina says it was not one.
          held = check.why !== 'follow';
          if (held) holdSpeech(id, clean, 12_000);
          sendOverheard(clean, id);
        }
      }
      if (!held) pushTeacherSpeech(clean);
      recentSpeechRef.current = [...recentSpeechRef.current.slice(-5), clean.slice(0, 300)];
      return;
    }
    if (split.before) pushTeacherSpeech(split.before);
    if (split.command && answerBookAsk(split.command)) {
      setCommandArmedUntil(0);
      return;
    }
    if (split.command) {
      setCommandArmedUntil(0);
      setLastHeard(tr('Lumina, {command}', { command: split.command }));
      sendVoiceCommand(split.command, guesses);
    } else {
      setCommandArmedUntil(Date.now() + 8000);
    }
  };
  useEffect(() => {
    if (!commandArmedUntil) return;
    const timer = window.setTimeout(() => setCommandArmedUntil(0), Math.max(0, commandArmedUntil - Date.now()));
    return () => clearTimeout(timer);
  }, [commandArmedUntil]);
  const handledVoiceIdsRef = useRef(new Set<string>());
  /** Marks a voice toast done, remembering its undo for "Lumina, undo". */
  const completeVoiceToast = (id: string, title: string, undo?: () => void, detail?: string, touched?: string) => {
    if (touched) lastTouchedRef.current = { id: touched, at: Date.now() };
    if (undo) {
      voiceUndoRef.current.set(id, undo);
      lastVoiceUndoIdRef.current = id;
    }
    patchVoiceToast(id, { status: 'done', title, detail, canUndo: Boolean(undo) });
    // «Καθάρισε τον πίνακα», then «σχεδίασε έναν κύκλο» instead of a yes: a later yes must not take the circle too.
    dropSlideQuestions((t) => t.id.split('~')[0] !== id.split('~')[0]);
  };
  /** Questions about the slide that no longer stand: nothing is done, and "yes" does not answer them. */
  const dropSlideQuestions = (which: (t: VoiceToast) => boolean) => {
    for (const t of voiceToastsRef.current) if (t.status === 'confirm' && t.aboutSlide && which(t)) removeVoiceToast(t.id);
  };
  useEffect(() => dropSlideQuestions((t) => t.aboutSlide !== roomStateRef.current?.currentPageId), [roomState?.currentPageId]);
  const runQuickTestResultRef = useRef<((r: QuickTestResult) => void) | null>(null);
  useEffect(() => {
    if (!quickTestResult || handledVoiceIdsRef.current.has(`qt:${quickTestResult.id}`)) return;
    handledVoiceIdsRef.current.add(`qt:${quickTestResult.id}`);
    const pendingTimer = voiceTimersRef.current.get(quickTestResult.id);
    if (pendingTimer) window.clearTimeout(pendingTimer);
    runQuickTestResultRef.current?.(quickTestResult);
  }, [quickTestResult]);
  const runVoiceActionRef = useRef<((r: VoiceCommandResult) => void) | null>(null);
  /**
   * Several steps from one sentence ("write X in red, then a quiz"). Each step runs on the board as
   * it is after the step before (the server's echo is awaited), a step that needs a yes pauses the
   * plan until it is answered, and one Undo takes back the whole sentence.
   */
  const runVoicePlan = async (result: VoiceCommandResult): Promise<{ status: VoiceOutcome; title: string }> => {
    const steps = wordsFirst(result.steps || [result.action], result.heard);
    planStepsRef.current = steps;
    const id = result.id;
    const run: { stopped: boolean; waitingOn?: number } = { stopped: false };
    voicePlanRunsRef.current.set(id, run);
    patchVoiceToast(id, { status: 'thinking', title: tr('Doing {n} things…', { n: steps.length }), detail: result.say });
    const outcomes: Array<{ title: string; status: VoiceOutcome }> = [];
    const undos: Array<() => void> = [];
    for (let i = 0; i < steps.length; i++) {
      const step = steps[i];
      if (run.waitingOn) {
        // An earlier step is still running past its deadline: later steps may build on its
        // result, so they are not started (never run on a board that isn't ready).
        outcomes.push({ title: tr('Not started: step {i} is still running', { i: run.waitingOn }), status: 'cancelled' });
        continue;
      }
      if (run.stopped) {
        outcomes.push({ title: tr('Not started'), status: 'cancelled' });
        continue;
      }
      // A part the server could not plan is shown as not done, never skipped quietly.
      if (step.failed || step.kind === 'none') {
        outcomes.push({ title: step.reply ? tr(step.reply) : tr('Couldn’t do that part'), status: 'error' });
        continue;
      }
      const subId = `${id}~${i + 1}`;
      patchVoiceToast(id, { title: tr('Step {i} of {n}…', { i: i + 1, n: steps.length }) });
      setVoiceToasts((prev) => [...prev, { id: subId, heard: '', status: 'thinking', title: tr('Working on it…'), createdAt: Date.now(), step: true }]);
      // A slow step (a quiz, a simulation) is waited for: the next step may build on it. A
      // question to the teacher fades after 30 s and then counts as not done.
      await new Promise((r) => window.setTimeout(r, 0)); // let the card render before the step runs
      const before = roomStateRef.current;
      const res = await runOperation(operationDeps(), subId, () => runVoiceActionRef.current?.({ ...result, id: subId, action: step, steps: undefined }));
      let status = res.status as VoiceOutcome;
      const shownTitle0 = res.title || voiceToastsRef.current.find((x) => x.id === subId)?.title;
      let shownTitle = shownTitle0 && shownTitle0 !== tr('Working on it…') ? shownTitle0 : tr('Step {i}', { i: i + 1 });
      // "Done" on the screen is not proof: every change this step sent must be confirmed by the
      // server (applied, refused or nothing changed) before the next step builds on it.
      if (res.proof === 'failed') {
        status = 'error';
        shownTitle = tr('{title}: not confirmed ({why})', { title: shownTitle, why: tr(res.error || 'refused') });
        // Take back whatever the screen already shows of it, so screen and server agree.
        voiceUndoRef.current.get(subId)?.();
        voiceUndoRef.current.delete(subId);
        patchVoiceToast(subId, { status: 'error', title: shownTitle, canUndo: false });
      } else if (res.proof === 'unchanged') {
        status = 'info';
        shownTitle = tr('{title}: nothing changed', { title: shownTitle });
      }
      if (status === 'pending') run.waitingOn = i + 1;
      outcomes.push({ title: shownTitle, status });
      const undo = voiceUndoRef.current.get(subId);
      if (undo) undos.push(undo);
      voiceUndoRef.current.delete(subId);
      // The next step works on the board as this one left it: wait for the server's echo (for a
      // new slide, until it is the open one; it arrives in a second update).
      if (status === 'done' && !NO_ROOM_ECHO.has(step.kind) && !(step.kind === 'instrument' && !step.draw)) {
        const settledBy = Date.now() + 3000;
        const landed = () =>
          roomStateRef.current !== before &&
          !slideIsComing() &&
          (!SWITCHES_SLIDE.has(step.kind) || roomStateRef.current?.currentPageId !== before?.currentPageId);
        while (!landed() && Date.now() < settledBy && !run.stopped) await waitForRoomEcho(settledBy - Date.now());
      }
      // A "no" (or no answer) to one step stops the rest: they were meant to follow it.
      if (status === 'cancelled') run.stopped = true;
      if (status === 'error' && !step.failed) run.stopped = true;
    }
    voicePlanRunsRef.current.delete(id);
    planStepsRef.current = [];
    const verdict = planVerdict(outcomes, steps.length, run.stopped);
    const doneCount = verdict.done;
    const mark: Record<VoiceOutcome, string> = { done: '✓', partial: '◐', info: '•', error: '✗', cancelled: '⏹', pending: '…' };
    // Two steps refused for the same reason: said once.
    const detail = outcomes.map((o) => `${mark[o.status]} ${o.title}`).filter((line, i, all) => line.startsWith('✓') || all.indexOf(line) === i).join(' · ');
    const undoAll = undos.length ? () => [...undos].reverse().forEach((u) => u()) : undefined;
    let final: { status: VoiceOutcome; title: string };
    if (verdict.status === 'done') {
      completeVoiceToast(id, tr('Done: {n} steps', { n: steps.length }), undoAll, detail);
      final = { status: 'done', title: `${tr('Done: {n} steps', { n: steps.length })} — ${detail}` };
    } else if (verdict.status === 'partial') {
      if (undoAll) {
        voiceUndoRef.current.set(id, undoAll);
        lastVoiceUndoIdRef.current = id;
      }
      patchVoiceToast(id, {
        status: 'partial',
        canUndo: Boolean(undoAll),
        title: verdict.pending
          ? tr('Did {done} of {n} steps; {k} still working', { done: doneCount, n: steps.length, k: verdict.pending })
          : verdict.stoppedByTeacher
            ? tr('Stopped after {done} of {n} steps', { done: doneCount, n: steps.length })
            : tr('Did {done} of {n} steps', { done: doneCount, n: steps.length }),
        detail,
      });
      final = { status: 'partial', title: detail };
    } else {
      // "Stopped" only when the teacher (or a "no") stopped it; a failed step is an error.
      const stoppedOnly = verdict.status === 'cancelled';
      patchVoiceToast(id, { status: stoppedOnly ? 'info' : 'error', title: stoppedOnly ? tr('Stopped. Nothing was done.') : tr('Nothing was done'), detail });
      final = { status: stoppedOnly ? 'cancelled' : 'error', title: detail };
    }
    setVoiceToasts((prev) => prev.filter((x) => !(x.step && x.id.startsWith(`${id}~`) && (x.status === 'done' || x.status === 'info'))));
    return final;
  };
  /** Thresholds for a sentence heard without "Lumina": act, ask with a chip, or leave it. */
  const OVERHEARD_ACT = 0.75;
  const OVERHEARD_ASK = 0.45;
  /** A formula or graph Lumina offers while the teacher explains (follow-along); never placed by itself. */
  const [overheardOffer, setOverheardOffer] = useState<{ id: string; heard: string; action: VoiceCommandResult['action'] } | null>(null);
  const overheardOfferRef = useRef(overheardOffer);
  overheardOfferRef.current = overheardOffer;
  /** Several places of the school book fit what was said: the teacher taps one, or says its class. */
  const [bookAsk, setBookAsk] = useState<{ id: string; heard: string; action: VoiceCommandResult['action']; at: number } | null>(null);
  const bookAskRef = useRef(bookAsk);
  bookAskRef.current = bookAsk;
  useEffect(() => {
    if (!bookAsk) return;
    const timer = window.setTimeout(() => setBookAsk(null), 60000);
    return () => clearTimeout(timer);
  }, [bookAsk]);
  /** More for the live voice than the card's title says, by card. */
  const realtimeNotesRef = useRef(new Map<string, string>());
  useEffect(() => {
    if (!overheardOffer) return;
    // An experiment that goes with the unit waits longer than something said in passing.
    const timer = window.setTimeout(() => setOverheardOffer(null), overheardOffer.action.kind === 'open_lab' ? 45000 : 20000);
    return () => clearTimeout(timer);
  }, [overheardOffer]);
  const runVoiceResult = (r: VoiceCommandResult) => {
    if (r.steps && r.steps.length > 1) void runVoicePlan(r);
    else void runVoiceSingle(r.steps?.length ? { ...r, action: r.steps[0] } : r);
  };
  /** One action: runs it, then checks with the server that its changes really landed. */
  const runVoiceSingle = async (r: VoiceCommandResult): Promise<{ status: VoiceOutcome | 'confirm'; title: string }> => {
    // A step that waits for the teacher's yes is reported as such at once (the live voice
    // session asks the teacher); its own result comes when the teacher answers.
    const res = await runOperation(operationDeps(), r.id, () => runVoiceActionRef.current?.(r), { allowAsk: true });
    const status = res.status;
    const finalTitle = res.title;
    const shown = () => finalTitle || voiceToastsRef.current.find((x) => x.id === r.id)?.title || '';
    if (!res.proof) return { status, title: shown() };
    const proof = { status: res.proof, error: res.error };
    if (proof.status === 'unchanged') return { status: 'info', title: tr('{title}: nothing changed', { title: shown() || tr('That') }) };
    if (proof.status !== 'failed') return { status, title: shown() };
    const title = shown() || tr('That');
    // Take back whatever the screen already shows of it, so screen and server agree.
    voiceUndoRef.current.get(r.id)?.();
    voiceUndoRef.current.delete(r.id);
    if (lastVoiceUndoIdRef.current === r.id) lastVoiceUndoIdRef.current = null;
    const failedTitle = tr('{title}: not confirmed ({why})', { title, why: tr(proof.error || 'refused') });
    patchVoiceToast(r.id, { status: 'error', canUndo: false, title: failedTitle });
    return { status: 'error', title: failedTitle };
  };
  const placeOverheardOffer = () => {
    const offer = overheardOfferRef.current;
    if (!offer) return;
    setOverheardOffer(null);
    const id = `${offer.id}-offer`;
    setVoiceToasts((prev) => [...recentToasts(prev), { id, heard: offer.heard, status: 'thinking', title: tr('Working on it…'), createdAt: Date.now(), overheard: true }]);
    setVoiceLog((prev) => [...prev.slice(-11), { id, heard: offer.heard, status: 'thinking', title: tr('Working on it…'), at: Date.now() }]);
    window.setTimeout(() => runVoiceActionRef.current?.({ id, heard: offer.heard, action: offer.action, source: 'ai', latencyMs: 0, providerUsed: null }), 0);
  };
  /**
   * The answer for a sentence heard without Lumina's name. Only one meant for Lumina is acted on:
   * at once when the AI is sure, behind a «Να το κάνω;» chip that fades in 6 s when it is less sure.
   */
  const handleOverheardResult = (r: VoiceCommandResult) => {
    const heard = overheardRef.current.get(r.id) || r.heard;
    overheardRef.current.delete(r.id);
    if (r.offer && r.offer.kind !== 'none') {
      lastOfferAtRef.current = Date.now();
      setOverheardOffer({ id: r.id, heard, action: r.offer });
    }
    const who = r.addressee;
    const steps = r.steps?.length ? r.steps : [r.action];
    const forLumina = Boolean(who && who.for === 'lumina' && who.sure >= OVERHEARD_ASK && steps.some((st) => st.kind !== 'none'));
    releaseSpeech(r.id, forLumina);
    if (!who || !forLumina) return;
    const result: VoiceCommandResult = { ...r, heard };
    if (who.sure >= OVERHEARD_ACT) {
      setVoiceToasts((prev) => [...recentToasts(prev), { id: r.id, heard, status: 'thinking', title: tr('Working on it…'), createdAt: Date.now(), overheard: true }]);
      setVoiceLog((prev) => [...prev.slice(-11), { id: r.id, heard, status: 'thinking', title: tr('Working on it…'), at: Date.now() }]);
      window.setTimeout(() => runVoiceResult(result), 0);
      return;
    }
    voiceConfirmRef.current.set(r.id, () => runVoiceResult(result));
    setVoiceToasts((prev) => [
      ...recentToasts(prev),
      {
        id: r.id,
        heard,
        status: 'confirm',
        title: tr('Do it?'),
        detail: r.say,
        confirmLabel: tr('Yes, do it'),
        cancelNote: tr('Left it. Nothing was changed.'),
        createdAt: Date.now(),
        overheard: true,
      },
    ]);
    // Unanswered, the chip just fades: the sentence was probably not for Lumina.
    voiceTimersRef.current.set(
      r.id,
      window.setTimeout(() => {
        if (voiceToastsRef.current.find((x) => x.id === r.id)?.status === 'confirm') removeVoiceToast(r.id);
      }, 6000)
    );
  };
  useEffect(() => {
    for (const result of voiceResults) {
      if (handledVoiceIdsRef.current.has(result.id)) continue;
      handledVoiceIdsRef.current.add(result.id);
      const forLab = labAnswersRef.current.get(result.id);
      if (forLab) {
        forLab(result);
        continue;
      }
      const pendingTimer = voiceTimersRef.current.get(result.id);
      if (pendingTimer) window.clearTimeout(pendingTimer);
      // «Νέα διαφάνεια» and the next sentence at once: done on the new slide, not on the one it leaves.
      if (slideIsComing()) void slideLanded().then(() => carryOutRef.current?.(result));
      else carryOutRef.current?.(result);
    }
  }, [voiceResults]);
  const carryOutRef = useRef<((r: VoiceCommandResult) => void) | null>(null);
  carryOutRef.current = (voiceResult: VoiceCommandResult) => {
    const looked = voiceResult.looked?.length ? [...new Set(voiceResult.looked.map((k) => lookupName(k)))] : null;
    if (!voiceResult.addressee) {
      // An answer that arrives after the teacher pressed Stop, or after we gave up waiting, is
      // never carried out: the board may have moved on and nobody is expecting it any more.
      const card = voiceToastsRef.current.find((x) => x.id === voiceResult.id);
      if (card && card.status !== 'thinking') return;
      if (voiceResult.cancelled) {
        patchVoiceToast(voiceResult.id, { status: 'info', title: tr('Stopped. Nothing was changed.'), cancelled: true });
        return;
      }
      // Planned for another slide: steps that point at things on that slide would hit the wrong
      // thing (or nothing) here, so nothing is done.
      const steps = voiceResult.steps?.length ? voiceResult.steps : [voiceResult.action];
      const pointsAtElements = steps.some((st) => st.elementId || st.toElementId);
      if (voiceResult.pageId && voiceResult.pageId !== roomStateRef.current?.currentPageId && pointsAtElements) {
        patchVoiceToast(voiceResult.id, {
          status: 'error',
          title: tr('You moved to another slide while I was planning'),
          detail: tr('Nothing was changed. Say it again on this slide.'),
        });
        return;
      }
    }
    if (looked) patchVoiceToast(voiceResult.id, { looked });
    if (voiceResult.addressee) {
      handleOverheardResult(voiceResult);
      // The card for a sentence heard without the name is made just now.
      if (looked) patchVoiceToast(voiceResult.id, { looked });
      return;
    }
    if (voiceResult.steps && voiceResult.steps.length > 1) void runVoicePlan(voiceResult);
    else runVoiceActionRef.current?.(voiceResult);
  };

  /**
   * Phase 17: so Lumina can read the handwriting, a picture of the slide is sent once the pen has
   * been still for a moment (during a live lesson only, and only when the ink changed).
   */
  const inkSentRef = useRef('');
  const inkWaitingRef = useRef<(() => void) | null>(null);
  /** The teacher has begun to speak («πόσο κάνει αυτό;»): what was just written is sent at once. */
  const sendInkNow = () => inkWaitingRef.current?.();
  const openInkKey = currentPage ? inkKey(currentPage.elements) : '';
  useEffect(() => {
    if (!liveOn || !currentPage || !openInkKey) return;
    const sentFor = `${currentPage.id}|${openInkKey}`;
    if (inkSentRef.current === sentFor) return;
    const pageId = currentPage.id;
    const snap = () => {
      inkWaitingRef.current = null;
      window.clearTimeout(timer);
      const shot = canvasHandleRef.current?.captureCompositePng(undefined, 1100);
      if (!shot?.imageDataUrl) return;
      inkSentRef.current = sentFor;
      send({ type: 'live:ink_snapshot', pageId, key: openInkKey, image: shot.imageDataUrl });
    };
    const timer = window.setTimeout(snap, INK_STILL_MS);
    inkWaitingRef.current = snap;
    return () => {
      window.clearTimeout(timer);
      if (inkWaitingRef.current === snap) inkWaitingRef.current = null;
    };
  }, [liveOn, currentPage?.id, openInkKey]);

  /**
   * Phase 18: a tool call from the live voice session. It runs on the board like a spoken command
   * (same cards, same undo, same server confirmation) and Lumina is told what really happened.
   */
  const realtimeCardsRef = useRef(new Map<string, string>());
  const toRealtimeResult = (status: VoiceOutcome | 'confirm', title: string): RealtimeToolResult => {
    const map: Record<VoiceOutcome | 'confirm', RealtimeToolResult['status']> = {
      done: 'done',
      info: 'done',
      partial: 'partial',
      error: 'failed',
      cancelled: 'cancelled',
      pending: 'running',
      confirm: 'needs_confirmation',
    };
    return { status: map[status], summary: title.slice(0, 300) };
  };
  /** The card of a command that is being prepared or carried out, once. */
  const showWorking = (id: string, heard: string) => {
    setVoiceToasts((prev) => (prev.some((t) => t.id === id) ? prev : [...recentToasts(prev), { id, heard, status: 'thinking', title: tr('Working on it…'), createdAt: Date.now() }]));
    setVoiceLog((prev) => (prev.some((t) => t.id === id) ? prev : [...prev.slice(-11), { id, heard, status: 'thinking', title: tr('Working on it…'), at: Date.now() }]));
  };
  const runRealtimeToolCall = async (m: Extract<RealtimeServerMessage, { type: 'rt:tool_call' }>, heard: string) => {
    const id = `rt-${m.callId}`;
    const reply = (result: RealtimeToolResult) => send({ type: 'rt:tool_result', callId: m.callId, result });
    realtimeCardsRef.current.set(m.callId, id);
    const first = m.steps[0];
    if (!first) return reply({ status: 'failed', summary: 'Nothing to do.' });
    // «ναι» / «άκυρο» to a question Lumina asked: answer the card that is waiting.
    if (m.steps.length === 1 && (first.kind === 'confirm' || first.kind === 'cancel')) {
      const pending = [...voiceToastsRef.current].reverse().find((t) => t.status === 'confirm');
      if (!pending) {
        if (first.kind === 'cancel' && (voiceToastsRef.current.some((t) => t.status === 'thinking') || voicePlanRunsRef.current.size)) {
          cancelVoiceToast([...voiceToastsRef.current].reverse().find((t) => t.status === 'thinking')?.id || '*');
          stopVoiceCommand('*');
          return reply({ status: 'done', summary: 'Stopped what was running.' });
        }
        if (overheardOfferRef.current) {
          if (first.kind === 'cancel') {
            setOverheardOffer(null);
            return reply({ status: 'done', summary: 'Put the suggestion away.' });
          }
          const offered = overheardOfferRef.current.action;
          placeOverheardOffer();
          return reply({ status: 'done', summary: `Placed on the board: ${offered.label || offered.text || offered.kind}` });
        }
        return reply({ status: 'failed', summary: 'Nothing is waiting for an answer.' });
      }
      if (first.kind === 'cancel') {
        cancelVoiceToast(pending.id);
        return reply({ status: 'done', summary: 'Cancelled. Nothing was sent or changed.' });
      }
      const res = await runOperation(operationDeps(), pending.id, () => confirmVoiceToast(pending.id));
      let status = res.status as VoiceOutcome;
      let title = res.title;
      if (res.proof === 'failed') {
        status = 'error';
        title = tr('{title}: not confirmed ({why})', { title: title || tr('That'), why: tr(res.error || 'refused') });
        voiceUndoRef.current.get(pending.id)?.();
        voiceUndoRef.current.delete(pending.id);
        patchVoiceToast(pending.id, { status: 'error', title, canUndo: false });
      }
      return reply(toRealtimeResult(status, title || pending.title));
    }
    // «Άκυρο» while it was being prepared: nothing reaches the board.
    if (voiceToastsRef.current.some((t) => t.id === id && t.cancelled)) return reply({ status: 'cancelled', summary: 'The teacher stopped it. Nothing was changed.' });
    showWorking(id, heard);
    const result: VoiceCommandResult = { id, heard, action: first, steps: m.steps, source: 'ai', latencyMs: 0, providerUsed: 'gemini-live' };
    await new Promise((r) => window.setTimeout(r, 0)); // let the card render before the step runs
    if (slideIsComing()) await slideLanded();
    const out = m.steps.length > 1 ? await runVoicePlan(result) : await runVoiceSingle({ ...result, steps: undefined });
    const told = toRealtimeResult(out.status, out.title);
    const more = realtimeNotesRef.current.get(id);
    realtimeNotesRef.current.delete(id);
    reply(more ? { ...told, summary: `${told.summary} ${more}`.slice(0, 600) } : told);
  };
  /** The words Lumina last acted on in the live voice session. */
  const realtimeActedRef = useRef<{ at: number; heard: string } | null>(null);
  const realtime = useRealtimeLumina({
    send,
    onRealtime,
    socketBuffered,
    connected,
    paused: livePaused,
    byName: !listenAll,
    onToolCall: (m, heard) => {
      realtimeActedRef.current = { at: Date.now(), heard };
      for (const h of [...heldSpeechRef.current]) if (h.key.startsWith('rt:')) releaseSpeech(h.key, true);
      void runRealtimeToolCall(m, heard);
    },
    // Lumina dropped a call (the teacher changed their mind): stop it if it is still running.
    onWorking: (callId, command, over) => {
      const id = `rt-${callId}`;
      if (!over) return showWorking(id, command);
      setVoiceToasts((prev) => prev.filter((t) => t.id !== id));
      setVoiceLog((prev) => prev.filter((t) => t.id !== id));
    },
    onToolCancel: (ids) =>
      ids.forEach((callId) => {
        const id = realtimeCardsRef.current.get(callId);
        if (id && voiceToastsRef.current.some((t) => t.id === id && (t.status === 'thinking' || t.status === 'confirm'))) cancelVoiceToast(id);
      }),
    onHearing: () => sendInkNow(),
    // What Lumina hears goes to the lesson notes. Gemini runs the commands itself, so the words
    // spoken to Lumina stay out of the notes and are not sent anywhere a second time.
    onHeard: (text) => {
      const split = splitWakePhrase(text);
      const lessonPart = split ? split.before : text;
      if (lessonPart) {
        // The call may come before the end of the sentence is written down, or a moment after it.
        const acted = realtimeActedRef.current;
        const same = acted && Date.now() - acted.at < 15_000 && acted.heard.length > 3 && (text.includes(acted.heard.slice(-60).trim()) || acted.heard.includes(text));
        if (same) {
          const rest = lessonSpeech(lessonPart, true);
          if (rest) pushTeacherSpeech(rest);
        } else holdSpeech(`rt:${Date.now()}:${Math.random()}`, lessonPart, 2500);
        recentSpeechRef.current = [...recentSpeechRef.current.slice(-5), lessonPart.slice(0, 300)];
      }
      if (split) setLastHeard(split.command ? tr('Lumina, {command}', { command: split.command }) : text);
    },
  });
  const realtimeOn = realtime.active;
  // Lumina sees what the teacher has selected ("make this red") and the open experiment's settings.
  const rtSelectionRef = useRef('');
  useEffect(() => {
    if (!realtimeOn) return;
    const timer = window.setInterval(() => {
      const sel = (canvasHandleRef.current?.getSelectedIds?.() ?? []).slice(0, 40);
      const lab = describeOpenLab();
      const touched = touchedId();
      const now = JSON.stringify([sel, touched, lab, listenAll]);
      if (now === rtSelectionRef.current) return;
      rtSelectionRef.current = now;
      send({ type: 'rt:context', selectedIds: sel, touchedId: touched, lab, byName: !listenAll });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [realtimeOn, listenAll, send]);
  // Ending the live lesson ends the voice session too. Only on the change from live to not live:
  // the session starts with the click, before the server has confirmed the lesson is live.
  const wasLiveRef = useRef(liveOn);
  useEffect(() => {
    const was = wasLiveRef.current;
    wasLiveRef.current = liveOn;
    if (was && !liveOn && realtimeOn) realtime.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveOn]);

  const liveSpeech = useLiveSpeech({
    active: liveOn,
    // While Lumina listens herself (live voice), the browser's own recognition rests.
    paused: livePaused || realtimeOn,
    lang: speechLang,
    onFinal: handleHeard,
    onPreview: previewVoiceCommand,
    // "Lumina, ..." runs as soon as the teacher pauses; lesson speech waits for the full sentence.
    isUrgent: (text) =>
      hasWakePhrase(text) ||
      commandArmedUntilRef.current > Date.now() ||
      // Short instructions without the name ("σβήσε τον πίνακα") also run on the pause.
      (listenAllRef.current && text.length < 90 && overheardCandidate(text).why === 'command'),
  });
  const wakeInInterim = liveSpeech.interim ? splitWakePhrase(liveSpeech.interim) : null;
  const commandText: string | null = wakeInInterim
    ? wakeInInterim.command
    : commandArmedUntil > 0
      ? liveSpeech.interim
      : null;
  // First visit to a classroom on this device: show the getting-started walkthrough once.
  const walkthroughChecked = useRef(false);
  useEffect(() => {
    if (walkthroughChecked.current || !roomLoaded || !connected) return;
    walkthroughChecked.current = true;
    if (walkthroughSeen()) return;
    // Not cleared when the room state changes (it changes constantly); a late open after leaving is harmless.
    window.setTimeout(() => setWalkthroughOpen(true), 900);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomState, connected]);
  const setLiveLesson = (enabled: boolean) => {
    setLivePaused(false);
    if (!enabled) setLastHeard('');
    // Lumina listens through Gemini when the server has it: it hears Greek far better than the
    // browser's recogniser, which stays as the fallback (it takes over if Gemini is unavailable).
    // Started here, inside the click, so the browser lets the audio run.
    if (enabled && !realtimeOn && realtimeAutoOn()) void realtime.start();
    send({ type: 'live:notes_toggle', enabled });
  };
  /** Pause or resume listening. A long pause ends the live voice session: resuming starts it again. */
  const pauseListening = (pause: boolean) => {
    setLivePaused(pause);
    if (!pause && !realtimeOn && realtime.state === 'closed' && realtimeAutoOn()) void realtime.start();
  };
  const pauseListeningRef = useRef(pauseListening);
  pauseListeningRef.current = pauseListening;
  // Older classrooms have no lesson language yet: take it from the language the teacher speaks.
  const roomHasLanguage = Boolean(roomState?.language);
  const roomLoaded = Boolean(roomState);
  // The recogniser must listen in the lesson's language: Greek heard as English comes out as nonsense
  // and the wake word "Λούμινα" is never found. An old saved choice must not override the lesson.
  const roomLanguage = roomState?.language;
  useEffect(() => {
    if (!roomLanguage) return;
    const current = speechLang.toLowerCase().slice(0, 2);
    if (current === roomLanguage) return;
    if (roomLanguage === 'el') setSpeechLang('el-GR');
    else if (roomLanguage === 'en') setSpeechLang(getLang() === 'el' ? 'en-GB' : SPEECH_LANGUAGES.find((l) => l.code.startsWith('en'))?.code || 'en-US');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomLanguage]);
  useEffect(() => {
    if (!roomLoaded || roomHasLanguage || !connected) return;
    const lower = speechLang.toLowerCase();
    const lessonLang = lower.startsWith('el') ? 'el' : lower.startsWith('en') ? 'en' : null;
    if (lessonLang) send({ type: 'room:set_language', language: lessonLang });
  }, [roomLoaded, roomHasLanguage, connected, speechLang, send]);

  const changeSpeechLang = (lang: string) => {
    setSpeechLang(lang);
    // Lumina writes the notes and quick tests in the language the teacher speaks.
    const lessonLang = lang.toLowerCase().startsWith('el') ? 'el' : lang.toLowerCase().startsWith('en') ? 'en' : null;
    if (lessonLang && roomState?.language !== lessonLang && roomState) send({ type: 'room:set_language', language: lessonLang });
    try {
      window.localStorage.setItem('lumina.speechLang', lang);
    } catch {
      // storage unavailable
    }
  };

  const openedArtifact = useMemo(
    () => roomState?.artifacts.find((a) => a.id === openedArtifactId) || null,
    [roomState?.artifacts, openedArtifactId]
  );

  const createSnapshot = useCallback(
    (label: string, auto = false) => {
      if (!currentPage || !canvasHandleRef.current) return;
      const cap = canvasHandleRef.current.captureCompositePng(undefined, 640);
      const recentTranscript = roomState?.transcript?.slice(-2).map((t) => t.text).join(' ');
      const snapshot: TimelineSnapshot = {
        id: `snap-${Math.random().toString(36).slice(2, 9)}`,
        pageId: currentPage.id,
        pageTitle: currentPage.title,
        label,
        timestamp: Date.now(),
        thumbnailDataUrl: cap.imageDataUrl,
        background: currentPage.background,
        elements: JSON.parse(JSON.stringify(currentPage.elements)) as BoardElement[],
        screenFrameDataUrl: roomState?.latestScreenFrame || undefined,
        transcriptSnippet: recentTranscript ? recentTranscript.slice(0, 180) : undefined,
        auto,
      };
      send({ type: 'snapshot:create', snapshot });
    },
    [currentPage, roomState?.latestScreenFrame, roomState?.transcript, send]
  );

  const elementCount = currentPage?.elements.length ?? 0;
  const lastAutoSnapCountRef = useRef(0);
  useEffect(() => {
    if (!currentPage || elementCount === 0) return;
    if (elementCount === lastAutoSnapCountRef.current) return;
    const timer = window.setTimeout(() => {
      lastAutoSnapCountRef.current = elementCount;
      createSnapshot(`${currentPage.title} • Auto`, true);
    }, 8500);
    return () => clearTimeout(timer);
  }, [elementCount, currentPage?.id, currentPage?.title, createSnapshot]);

  const stopScreenShare = useCallback(() => {
    if (screenStream) {
      screenStream.getTracks().forEach((t) => t.stop());
    }
    setScreenStream(null);
    setScreenVideoReady(null);
    lastFrameSignatureRef.current = null;
    send({ type: 'screen:status', active: false });
  }, [screenStream, send]);

  const startScreenShare = async () => {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      alert(tr('Screen sharing is not supported in this browser.'));
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 15 },
        audio: false,
      });
      setScreenStream(stream);
      send({ type: 'screen:status', active: true });
      const track = stream.getVideoTracks()[0];
      if (track) {
        track.onended = () => stopScreenShare();
      }
    } catch {
      // cancelled
    }
  };

  useEffect(() => {
    if (!screenStream) return;
    const video = document.createElement('video');
    video.srcObject = screenStream;
    video.muted = true;
    video.playsInline = true;
    screenVideoRef.current = video;

    const handleLoaded = () => {
      video.play().catch(() => {});
      setScreenVideoReady(video);
    };
    video.addEventListener('loadedmetadata', handleLoaded);

    const outCanvas = document.createElement('canvas');
    outCanvas.width = 1280;
    outCanvas.height = 720;
    const outCtx = outCanvas.getContext('2d')!;

    const sigCanvas = document.createElement('canvas');
    sigCanvas.width = 48;
    sigCanvas.height = 27;
    const sigCtx = sigCanvas.getContext('2d', { willReadFrequently: true })!;

    const interval = window.setInterval(() => {
      if (video.readyState < 2 || video.videoWidth === 0) return;

      sigCtx.drawImage(video, 0, 0, 48, 27);
      const px = sigCtx.getImageData(0, 0, 48, 27).data;
      const sig = new Uint8Array(48 * 27);
      for (let i = 0, j = 0; i < px.length; i += 4, j++) {
        sig[j] = (px[i] * 3 + px[i + 1] * 6 + px[i + 2]) / 10;
      }

      let changed = !lastFrameSignatureRef.current;
      if (lastFrameSignatureRef.current) {
        let diffSum = 0;
        for (let k = 0; k < sig.length; k++) {
          diffSum += Math.abs(sig[k] - lastFrameSignatureRef.current[k]);
        }
        if (diffSum / sig.length > 2.2) {
          changed = true;
        }
      }

      if (changed) {
        lastFrameSignatureRef.current = sig;
        const scale = Math.min(1280 / video.videoWidth, 720 / video.videoHeight);
        const dw = video.videoWidth * scale;
        const dh = video.videoHeight * scale;
        outCtx.fillStyle = '#0f172a';
        outCtx.fillRect(0, 0, 1280, 720);
        outCtx.drawImage(video, (1280 - dw) / 2, (720 - dh) / 2, dw, dh);
        const frameDataUrl = outCanvas.toDataURL('image/jpeg', 0.65);
        send({ type: 'screen:frame', frameDataUrl });
      }
    }, 650);

    return () => {
      window.clearInterval(interval);
      video.removeEventListener('loadedmetadata', handleLoaded);
      video.srcObject = null;
    };
  }, [screenStream, send]);

  const runAIGeneration = async (
    action: AIAction,
    capture: CaptureResult,
    customPrompt = ''
  ): Promise<AIArtifact | null> => {
    setAiLoading(action);
    setAiError(null);
    try {
      const res = await fetch('/api/ai/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          imageBase64: capture.imageDataUrl,
          extractedText: capture.extractedText,
          prompt: customPrompt,
          subject: roomState?.subject,
          roomTitle: roomState?.title,
          provider: aiSettings.provider,
          geminiKey: aiSettings.geminiKey,
          geminiModel: aiSettings.geminiModel,
          anthropicKey: aiSettings.anthropicKey,
          anthropicModel: aiSettings.anthropicModel,
        }),
      });
      const data = (await res.json()) as { artifact?: AIArtifact; error?: string };
      if (!res.ok || !data.artifact) {
        throw new Error(data.error || t('Could not generate this. Try again.'));
      }
      send({ type: 'ai:publish_artifact', artifact: data.artifact });
      setLassoState(null);
      setOpenedArtifactId(data.artifact.id);
      return data.artifact;
    } catch (err) {
      setAiError(said(err, t('Could not generate this. Try again.')));
      return null;
    } finally {
      setAiLoading(null);
    }
  };

  const handleBeautifyLasso = async (customPrompt: string) => {
    if (!lassoState || !currentPage) return;
    setAiLoading('beautify');
    setAiError(null);
    try {
      const res = await fetch('/api/ai/beautify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: lassoState.capture.imageDataUrl,
          extractedText: lassoState.capture.extractedText,
          prompt: customPrompt,
          subject: roomState?.subject,
          provider: aiSettings.provider,
          geminiKey: aiSettings.geminiKey,
          geminiModel: aiSettings.geminiModel,
          anthropicKey: aiSettings.anthropicKey,
          anthropicModel: aiSettings.anthropicModel,
        }),
      });
      const data = (await res.json()) as { latex?: string; label?: string; error?: string };
      if (!res.ok || !data.latex) {
        throw new Error(data.error || t('Failed to beautify selection'));
      }
      const mathEl: MathElement = {
        id: `math-${Math.random().toString(36).slice(2, 9)}`,
        kind: 'math',
        x: Math.round(lassoState.rect.x),
        y: Math.round(lassoState.rect.y),
        latex: data.latex,
        label: data.label,
        color: activeColor,
        fontSize: 28,
        createdAt: Date.now(),
      };
      send({
        type: 'board:elements_replace_rect',
        pageId: currentPage.id,
        rect: lassoState.rect,
        replacement: mathEl,
      });
      setLassoState(null);
      setActiveTool('pen');
    } catch (err) {
      setAiError(said(err, t('Beautifier failed')));
    } finally {
      setAiLoading(null);
    }
  };

  /** Places a new formula in the middle of what the teacher sees, or updates the one being edited. */
  const saveFormula = (draft: FormulaDraft) => {
    if (!currentPage) return;
    const editing = formulaEditing && formulaEditing !== 'new' ? formulaEditing : null;
    let x = 600;
    let y = 400;
    if (!editing) {
      const view = canvasHandleRef.current?.getViewRect();
      if (view) {
        const size = mathBoxSize({ kind: 'math', id: '', x: 0, y: 0, createdAt: 0, color: '', ...draft, label: draft.label || undefined });
        x = Math.round(view.x + view.w / 2 - size.w / 2);
        y = Math.round(view.y + view.h / 2 - size.h / 2);
      }
    }
    const element: MathElement = editing
      ? { ...editing, latex: draft.latex, label: draft.label || undefined, fontSize: draft.fontSize }
      : {
          id: `math-${Math.random().toString(36).slice(2, 9)}`,
          kind: 'math',
          x,
          y,
          latex: draft.latex,
          label: draft.label || undefined,
          color: activeColor,
          fontSize: draft.fontSize,
          createdAt: Date.now(),
        };
    send({ type: 'board:element_add', pageId: currentPage.id, element });
    setFormulaEditing(null);
    // A formula that drives a graph redraws it, keeping the slider values it still uses.
    if (editing?.drives && editing.latex !== element.latex) {
      const graph = currentPage.elements.find((el): el is DiagramElement => el.id === editing.drives && el.kind === 'diagram');
      const spec = graphFromLatex(element.latex);
      if (graph && spec && spec.type === 'graph') {
        const old = graph.spec.type === 'graph' ? graph.spec.params || [] : [];
        const params = spec.params?.map((p) => old.find((o) => o.name === p.name) || p);
        const nextSpec = { ...spec, ...(params ? { params } : {}) };
        const layout = layoutDiagram(nextSpec, { lang: getLang() === 'en' ? 'en' : 'el' });
        const scale = graph.width / Math.max(1, graph.layout.width);
        send({ type: 'board:element_add', pageId: currentPage.id, element: { ...graph, spec: nextSpec, layout, width: Math.round(layout.width * scale), height: Math.round(layout.height * scale) } });
      }
    }
  };

  /** Phase 24: a quick check on a topic from the Class learning panel, through Lumina's quiz flow. */
  const runQuickCheck = (topic: string) => {
    const id = `learn-${Math.random().toString(36).slice(2, 9)}`;
    const heard = tr('Quick check on {topic}', { topic });
    setVoiceToasts((prev) => [...recentToasts(prev), { id, heard, status: 'thinking', title: tr('Working on it…'), createdAt: Date.now() }]);
    window.setTimeout(() => runVoiceActionRef.current?.({ id, heard, action: { kind: 'make_quiz', topic }, source: 'ai', latencyMs: 0, providerUsed: null }), 0);
  };

  useEffect(() => { if (serverNotice) showLocalToast(serverNotice.text); }, [serverNotice]);

  /** A short notice in the Lumina toast stack, for actions started from a button. */
  const showLocalToast = (title: string) => {
    const id = `local-${Math.random().toString(36).slice(2, 9)}`;
    setVoiceToasts((prev) => [...recentToasts(prev), { id, heard: '', status: 'info', title, createdAt: Date.now() }]);
    window.setTimeout(() => setVoiceToasts((prev) => prev.filter((x) => x.id !== id)), 5000);
  };

  /** Draws the graph of a formula on the board, beside it, and links the two. */
  const plotMath = (math: MathElement) => {
    if (!currentPage) return;
    const spec = graphFromLatex(math.latex);
    if (!spec) {
      showLocalToast(t('Only a formula like y = … or f(x) = … in x can be plotted'));
      return;
    }
    const layout = layoutDiagram(spec, { lang: getLang() === 'en' ? 'en' : 'el' });
    const box = getElementBounds(math);
    const scale = Math.min(1, 420 / Math.max(1, layout.width));
    const width = Math.round(layout.width * scale);
    const height = Math.round(layout.height * scale);
    const at = findOpenSpot(currentPage.elements, width + 28, height + 28) || { x: Math.min(BOARD_WIDTH - width - 28, box.x + box.w + 24), y: box.y };
    const diagram: DiagramElement = {
      id: `diagram-${Math.random().toString(36).slice(2, 9)}`,
      kind: 'diagram',
      x: at.x + 14,
      y: at.y + 14,
      width,
      height,
      style: 'clean',
      color: '#1e293b',
      spec,
      layout,
      request: math.latex,
      createdAt: Date.now(),
    };
    send({ type: 'board:element_add', pageId: currentPage.id, element: diagram });
    send({ type: 'board:element_add', pageId: currentPage.id, element: { ...math, drives: diagram.id } });
    showLocalToast(spec.type === 'graph' && spec.params?.length ? t('Plotted it. Select the graph to move its sliders.') : t('Plotted it. Edit the formula and the graph follows.'));
  };

  /** A diagram element from a draft: replaces `editing` in place, or goes in the middle of the view. */
  const diagramFromDraft = (draft: DiagramDraft, editing: DiagramElement | null): DiagramElement => {
    const width = Math.round(draft.layout.width * draft.scale);
    const height = Math.round(draft.layout.height * draft.scale);
    if (editing) {
      return { ...editing, spec: draft.spec, layout: draft.layout, style: draft.style, width, height, request: draft.request ?? editing.request };
    }
    let x = 600;
    let y = 300;
    const view = canvasHandleRef.current?.getViewRect();
    if (view) {
      x = Math.round(view.x + view.w / 2 - width / 2);
      y = Math.round(view.y + Math.max(24, view.h / 2 - height / 2));
    }
    return {
      id: `diagram-${Math.random().toString(36).slice(2, 9)}`,
      kind: 'diagram',
      x,
      y,
      width,
      height,
      style: draft.style,
      color: '#1e293b',
      spec: draft.spec,
      layout: draft.layout,
      request: draft.request,
      createdAt: Date.now(),
    };
  };

  const saveDiagram = (draft: DiagramDraft) => {
    if (!currentPage) return;
    const editing = diagramEditing && typeof diagramEditing === 'object' ? diagramEditing : null;
    let element = diagramFromDraft(draft, editing);
    if (!editing) {
      // Beside what is there, in the part of the slide the teacher sees; ready to be moved or opened again.
      const middle = viewCenter(canvasHandleRef.current?.getViewRect());
      const at = findOpenSpot(currentPage.elements, element.width, element.height, { x: middle.x - element.width / 2, y: middle.y - element.height / 2 });
      if (at) element = { ...element, ...at };
      setActiveTool('select');
    }
    send({ type: 'board:element_add', pageId: currentPage.id, element });
    setDiagramEditing(null);
  };

  // ---- Sketch canvas ----
  const sendSketch = (open: boolean, live: boolean, elements?: unknown[]) =>
    send({ type: 'sketch:update', open, live, ...(elements ? { elements } : {}) });
  // Reopen the sketch after a reload if it was open.
  useEffect(() => {
    if (sketchRestoredRef.current || !roomState) return;
    sketchRestoredRef.current = true;
    const saved = roomState.sketch;
    if (saved) {
      sketchElementsRef.current = saved.elements;
      setSketchLive(saved.live);
      if (saved.open) {
        setSketchInitial(saved.elements);
        setSketchKey((k) => k + 1);
        setSketchOpen(true);
      }
    }
  }, [roomState]);
  const flushSketch = () => {
    if (sketchSendTimerRef.current) {
      window.clearTimeout(sketchSendTimerRef.current);
      sketchSendTimerRef.current = null;
    }
  };
  const onSketchElements = (elements: unknown[]) => {
    sketchElementsRef.current = elements;
    if (sketchSendTimerRef.current) return;
    // At most about 7 updates a second while drawing; the last change always goes out.
    sketchSendTimerRef.current = window.setTimeout(() => {
      sketchSendTimerRef.current = null;
      sendSketch(true, sketchLiveRef.current, sketchElementsRef.current ?? []);
    }, 140);
  };
  const sketchLiveRef = useRef(sketchLive);
  sketchLiveRef.current = sketchLive;
  const openSketch = (opts: { elements?: unknown[]; image?: typeof sketchImage } = {}) => {
    const elements = opts.elements ?? sketchElementsRef.current ?? roomState?.sketch?.elements ?? [];
    sketchElementsRef.current = elements;
    setSketchImage(opts.image ?? null);
    setSketchInitial(elements);
    setSketchKey((k) => k + 1);
    setSketchOpen(true);
    sendSketch(true, sketchLive, opts.elements ? elements : undefined);
  };
  const closeSketch = () => {
    flushSketch();
    setSketchOpen(false);
    setSketchImage(null);
    sendSketch(false, sketchLive, sketchElementsRef.current ?? undefined);
  };
  const changeSketchLive = (live: boolean) => {
    setSketchLive(live);
    flushSketch();
    sendSketch(true, live, sketchElementsRef.current ?? undefined);
  };
  /** Opens a picture made in the sketch, to change it. A drawing already in the sketch is asked about first. */
  const editSketchImage = (image: ImageElement) => {
    if (!currentPage || !image.sketch) return;
    const current = sketchElementsRef.current ?? [];
    if (current.length && !window.confirm(t('Replace the drawing in the sketch with this picture’s drawing?'))) return;
    openSketch({
      elements: image.sketch.elements,
      image: { id: image.id, pageId: currentPage.id, x: image.x, y: image.y, width: image.width },
    });
  };
  const notice = (title: string, detail?: string, undo?: () => void) => {
    const id = `note-${Math.random().toString(36).slice(2, 9)}`;
    setVoiceToasts((prev) => [...recentToasts(prev), { id, heard: '', status: 'info', title, createdAt: Date.now() }]);
    if (undo) completeVoiceToast(id, title, undo, detail);
    else patchVoiceToast(id, { status: 'info', title, detail });
  };
  const placeSketch = (png: { dataUrl: string; width: number; height: number }, elements: unknown[]) => {
    if (!currentPage) return;
    const editing = sketchImage && sketchImage.pageId === currentPage.id ? sketchImage : null;
    // Fit on the slide: at most 900 × 600 board units, or the old picture's width when updating.
    const maxW = editing ? Math.max(editing.width, 200) : 900;
    // New pictures are drawn at a readable size (up to 2.5× the sketch), never past the slide.
    const scale = Math.min(maxW / png.width, 600 / png.height, editing ? 1 : 2.5);
    const w = Math.round(png.width * scale);
    const h = Math.round(png.height * scale);
    const at = editing ?? findOpenArea(currentPage.elements, w, h);
    const element: ImageElement = {
      id: editing?.id ?? `sketch-${Math.random().toString(36).slice(2, 9)}`,
      kind: 'image',
      x: Math.round(at.x),
      y: Math.round(at.y),
      width: w,
      height: h,
      dataUrl: png.dataUrl,
      label: t('Sketch'),
      sketch: { elements },
      createdAt: Date.now(),
    };
    const pageId = currentPage.id;
    const before = editing ? currentPage.elements.find((el) => el.id === editing.id) : undefined;
    send({ type: 'board:element_add', pageId, element });
    // The drawing now lives on the board; start the next sketch empty.
    flushSketch();
    sketchElementsRef.current = [];
    setSketchOpen(false);
    setSketchImage(null);
    sendSketch(false, sketchLive, []);
    notice(
      editing ? t('Updated the sketch on the board') : t('Placed the sketch on the board'),
      t('Double-click it to edit it again.'),
      () => {
        if (before) send({ type: 'board:element_add', pageId, element: before });
        else send({ type: 'board:element_delete', pageId, elementId: element.id });
      }
    );
  };

  const handleImportFiles = async (files: FileList) => {
    if (!currentPage || importingFiles) return;
    setImportingFiles(true);
    try {
      const pdfPages: Array<{
        title: string;
        background: BoardBackground;
        imageDataUrl: string;
        width: number;
        height: number;
      }> = [];

      for (const file of Array.from(files)) {
        if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
          const pages = await importPdfFile(file, 10);
          pdfPages.push(...pages);
        } else if (file.type.startsWith('image/')) {
          const slide = await importImageFile(file);
          if (files.length === 1) {
            const scale = Math.min(900 / slide.width, 600 / slide.height, 1);
            const dw = Math.round(slide.width * scale);
            const dh = Math.round(slide.height * scale);
            const imgEl: ImageElement = {
              id: `img-${Math.random().toString(36).slice(2, 9)}`,
              kind: 'image',
              x: Math.round((1600 - dw) / 2),
              y: Math.round((900 - dh) / 2),
              width: dw,
              height: dh,
              dataUrl: slide.imageDataUrl,
              label: slide.title,
              createdAt: Date.now(),
            };
            send({ type: 'board:element_add', pageId: currentPage.id, element: imgEl });
          } else {
            pdfPages.push(slide);
          }
        }
      }

      if (pdfPages.length > 0) {
        createSnapshot(t('{title} • Before import', { title: currentPage.title }), true);
        send({ type: 'board:import_pages', pages: pdfPages });
      }
    } catch (err) {
      alert(said(err, tr('Failed to import file.')));
    } finally {
      setImportingFiles(false);
    }
  };

  const triggerFullBoardAI = (action: AIAction, extraPrompt = '') => {
    if (!canvasHandleRef.current) return;
    const capture = canvasHandleRef.current.captureCompositePng(undefined, 1100);
    runAIGeneration(action, capture, extraPrompt);
  };

  const pinArtifactToBoard = (artifactId: string) => {
    if (!currentPage) return;
    const widget: PinnedWidget = {
      id: `wid-${Math.random().toString(36).slice(2, 9)}`,
      pageId: currentPage.id,
      artifactId,
      widgetKind: 'artifact',
      x: 760,
      y: 140,
      width: 780,
      height: 540,
    };
    send({ type: 'widget:pin', widget });
    setOpenedArtifactId(null);
  };

  /** An experiment just opened: the next spoken change is for it, also while it still loads. */
  const openedLabRef = useRef<string | null>(null);
  /** Puts an experiment on this slide; the class sees the teacher's settings. */
  /** `beside`: asked for next to what is here, which makes room for it when that is possible. */
  const openLab = (labId: string, syncedState?: SyncedState, beside = false): PinnedWidget | null => {
    if (!currentPage) return null;
    const there = (roomStateRef.current?.pinnedWidgets || []).filter((w) => w.pageId === currentPage.id);
    let pageId = currentPage.id;
    const live = roomStateRef.current?.pages.find((p) => p.id === pageId)?.elements ?? currentPage.elements;
    const written = [...live, ...justAddedRef.current.filter((j) => j.pageId === pageId && Date.now() - j.at < 5000 && !live.some((el) => el.id === j.el.id)).map((j) => j.el)];
    const spot = there.length ? undefined : labSpot(takenSpace(written));
    const fresh = beside && there.length + (written.length ? 1 : 0) === 1 ? { ...labWidget(labId, pageId, 0), x: BOARD_WIDTH } : null;
    const shared = fresh && sharedSpace([...there, fresh], written, getElementBounds);
    if (fresh && shared) {
      historyRef.current.batch([...shared.moved.map((el) => el.id), ...there.map((w) => w.id), fresh.id]);
      shared.moved.forEach((element) => send({ type: 'board:element_add', pageId, element }));
      shared.cards.filter((c) => c.id !== fresh.id).forEach((c) => send({ type: 'widget:update', widgetId: c.id, patch: c.box }));
      Object.assign(fresh, shared.cards.find((c) => c.id === fresh.id)!.box);
    } else if (there.some((w) => bookKeyOf(w.widgetKind)) || spot === null) {
      // Over the page of the book, or over what is written, it would hide them: it gets the next slide.
      const info = labById(labId);
      pageId = `page-${Math.random().toString(36).slice(2, 9)}`;
      createSnapshot(currentPage.title, true);
      send({ type: 'board:smart_slides_add', pages: [{ id: pageId, title: info ? labTitle(info).slice(0, 48) : '', background: currentPage.background, elements: [], createdAt: Date.now() }] });
    }
    const widget: PinnedWidget = fresh && shared ? fresh : { ...labWidget(labId, pageId, pageId === currentPage.id ? there.length : 0), ...(pageId === currentPage.id ? spot : null) };
    send({ type: 'widget:pin', widget });
    setOverheardOffer((o) => (o?.action.lab === labId ? null : o));
    // After the experiment: the server takes settings only for one it knows. Here they are kept at once.
    if (syncedState) send({ type: 'ai:sync_state', artifactId: widget.artifactId, state: syncedState });
    openedLabRef.current = widget.id;
    setShowLabs(false);
    return widget;
  };

  /** One more of an experiment beside it, with the same settings, to compare two cases. Null when there is no room for more. */
  const copyLab = (widgetId: string): { name: string; undo: () => void } | null => {
    const room = roomStateRef.current;
    const from = room?.pinnedWidgets.find((w) => w.id === widgetId);
    const info = labById(labIdOf(from?.widgetKind) || '');
    if (!room || !from || !info) return null;
    const group = room.pinnedWidgets.filter((w) => w.pageId === from.pageId && w.widgetKind === from.widgetKind);
    if (group.length >= MOST_COPIES) return null;
    const stateOf = (w: PinnedWidget): SyncedState => labOf(w.id)?.snapshot() ?? room.artifactSyncStates[w.artifactId] ?? {};
    const state = stateOf(from);
    const names = copyNames(labTitle(info), group.map((w) => lookOf(stateOf(w)).title), getLang() === 'el' ? 'el' : 'en');
    const places = slots(group.length + 1);
    const before = group.map(({ id, x, y, width, height }) => ({ id, patch: { x, y, width, height } }));
    const untitled = !lookOf(stateOf(group[0])).title;
    shrinkPinnedLab(widgetId);
    const widget: PinnedWidget = { ...labWidget(info.id, from.pageId), ...places[group.length] };
    historyRef.current.batch([...group.map((w) => w.id), widget.id]);
    group.forEach((w, i) => send({ type: 'widget:update', widgetId: w.id, patch: places[i] }));
    if (untitled) labOf(group[0].id)?.keep({ _name: names.first });
    send({ type: 'widget:pin', widget });
    send({ type: 'ai:sync_state', artifactId: widget.artifactId, state: copyState(state, names.next) });
    openedLabRef.current = widget.id;
    return {
      name: names.next,
      undo: () => {
        send({ type: 'widget:unpin', widgetId: widget.id });
        for (const b of before) send({ type: 'widget:update', widgetId: b.id, patch: b.patch });
        if (untitled) labOf(group[0].id)?.keep({ _name: '' });
      },
    };
  };

  /** Everything off the open slide: writing, drawings and the cards that lie on it. `then` gets how to bring it all back. */
  const clearSlide = (then?: (undo: () => void) => void) => {
    if (!currentPage) return;
    const pageId = currentPage.id, elements = roomStateRef.current?.pages.find((p) => p.id === pageId)?.elements ?? currentPage.elements;
    const cards = (roomStateRef.current?.pinnedWidgets ?? []).filter((w) => w.pageId === pageId), kept = keepCards(cards);
    createSnapshot(`${currentPage.title} • Pre-clear`, true);
    if (cards.length) stopSweep();
    historyRef.current.batch([...elements, ...cards].map((x) => x.id));
    send({ type: 'board:clear', pageId });
    if (cards.length) lastClosedRef.current = kept;
    then?.(() => {
      elements.forEach((element) => send({ type: 'board:element_add', pageId, element }));
      kept.forEach((k) => putCard(k.widget, k.state));
    });
  };

  const pinSubjectToolkit = (kind: SubjectWidgetKind): string | undefined => {
    if (!currentPage) return undefined;
    const usual = getToolkit(kind)?.defaultSize || { width: 620, height: 480 };
    // On a small screen the board is drawn small: a bigger card keeps the tool readable.
    const drawn = (document.querySelector('[data-board-surface]')?.getBoundingClientRect().width || 0) / BOARD_WIDTH;
    const grow = drawn > 0 ? Math.max(1, Math.min(TOOL_SCALE / drawn, 1500 / usual.width, 820 / usual.height)) : 1;
    const size = { width: Math.round(usual.width * grow), height: Math.round(usual.height * grow) };
    const otherWidgets = (roomState?.pinnedWidgets || []).filter((w) => w.pageId === currentPage.id);
    // Stagger new toolkits so they don't stack exactly on top of each other
    const offset = (otherWidgets.length % 4) * 36;
    const widget: PinnedWidget = {
      id: `wid-${Math.random().toString(36).slice(2, 9)}`,
      pageId: currentPage.id,
      artifactId: `toolkit:${kind}`,
      widgetKind: kind,
      x: Math.max(24, 1600 - size.width - 48 - offset),
      y: Math.min(900 - size.height - 24, 72 + offset),
      width: size.width,
      height: size.height,
    };
    send({ type: 'widget:pin', widget });
    setOpenHeaderMenu(null);
    return widget.id;
  };

  // Teaching Copilot → board
  const placeCopilotOnBoard = (response: CopilotResponse, anchor?: Point): 'board' | 'new-slide' | undefined => {
    if (!currentPage) return undefined;
    const { elements, fits } = composeResponseOnBoard(response, currentPage.elements, {
      color: activeColor,
      preferred: anchor,
    });
    if (!fits) {
      // The slide is too full: never cover the teacher's work, add a fresh slide instead
      addCopilotAsSlide(response);
      return 'new-slide';
    }
    elements.forEach((element) => send({ type: 'board:element_add', pageId: currentPage.id, element }));
    return 'board';
  };

  /** A step of an experiment, written beside it; the cards on the page count as taken space. */
  const writeFromLab = (title: string, lines: string[]): (() => void) | undefined => {
    if (!currentPage) return undefined;
    const response: CopilotResponse = {
      id: `lab-${Date.now()}`, mode: 'explain', title, followUps: [], providerUsed: 'lab', createdAt: Date.now(),
      blocks: lines.map((l) => { const m = /^\$([^$]+)\$$/.exec(l.trim()); return m ? { type: 'math', content: m[1] } : { type: 'text', content: l.replace(/\*\*/g, '').replace(/\$([^$]+)\$/g, (_m, x: string) => latexToUnicode(x)) }; }),
    };
    // Two steps written one after the other: the first may not be back from the server yet.
    const fresh = justAddedRef.current.filter((j) => j.pageId === currentPage.id && Date.now() - j.at < 5000 && !currentPage.elements.some((el) => el.id === j.el.id)).map((j) => j.el);
    const { elements, fits } = composeResponseOnBoard(response, [...currentPage.elements, ...fresh, ...cardsOnSlide(roomState?.pinnedWidgets, currentPage.id)], { color: activeColor, preferred: { x: 64, y: 72 } });
    if (!fits) return void addCopilotAsSlide(response);
    const pageId = currentPage.id;
    for (const element of elements) {
      justAddedRef.current.push({ at: Date.now(), pageId, el: element });
      send({ type: 'board:element_add', pageId, element });
    }
    return () => elements.forEach((el) => send({ type: 'board:element_delete', pageId, elementId: el.id }));
  };

  const addCopilotAsSlide = (response: CopilotResponse) => {
    if (!currentPage) return;
    createSnapshot(currentPage.title, true);
    send({
      type: 'board:smart_slides_add',
      pages: [buildSlideFromResponse(response, currentPage.background === 'chalkboard' ? 'white' : currentPage.background)],
    });
  };

  const buildCopilotSlides = (response: CopilotResponse) => {
    if (!currentPage || !response.slides?.length) return;
    createSnapshot(currentPage.title, true);
    send({ type: 'board:smart_slides_add', pages: buildSlidesFromPlan(response.slides, 'white') });
  };

  const quizFromCopilot = (response: CopilotResponse) => {
    setSidebarTab('ai');
    runAIGeneration(
      'quiz',
      { imageDataUrl: '', extractedText: responseToPlainText(response) },
      `Write a check-for-understanding quiz on: ${response.title}`
    );
  };

  const placeGroupsOnBoard = (groups: string[][]) => {
    if (!currentPage) return;
    const papers: StickyColor[] = ['amber', 'sky', 'emerald', 'rose', 'violet'];
    const cols = Math.min(4, groups.length);
    const rows = Math.ceil(groups.length / cols);
    const cellW = 300;
    const cellH = Math.min(230, Math.floor((900 - 80) / rows));
    const origin = findOpenArea(currentPage.elements, cols * cellW, rows * cellH);
    groups.forEach((members, i) => {
      send({
        type: 'board:element_add',
        pageId: currentPage.id,
        element: {
          id: `stk-${Math.random().toString(36).slice(2, 9)}`,
          kind: 'text',
          x: origin.x + (i % cols) * cellW,
          y: origin.y + Math.floor(i / cols) * cellH,
          text: `Group ${i + 1}\n${members.join('\n')}`,
          color: '#0f172a',
          fontSize: 20,
          fontWeight: 'normal',
          boxColor: papers[i % papers.length],
          createdAt: Date.now(),
        },
      });
    });
  };

  const openStickyGrouping = () => {
    if (!currentPage) return;
    setClusterPageId(currentPage.id);
  };

  const applyClusterHere = ({ pageId, notes, decorations }: ClusterApplyHere) => {
    if (currentPage?.id === pageId) createSnapshot(t('{title} • Before grouping', { title: currentPage.title }), true);
    decorations.forEach((element) => send({ type: 'board:element_add', pageId, element }));
    notes.forEach((element) => send({ type: 'board:element_add', pageId, element }));
  };

  const undoClusterHere = (pageId: string, originals: TextElement[], decorationIds: string[]) => {
    originals.forEach((element) => send({ type: 'board:element_add', pageId, element }));
    decorationIds.forEach((elementId) => send({ type: 'board:element_delete', pageId, elementId }));
  };

  const addClusterSlide = (page: BoardPage) => {
    if (currentPage) createSnapshot(currentPage.title, true);
    send({ type: 'board:smart_slides_add', pages: [page] });
  };

  const shareHandoutWithClass = (artifact: NotesArtifact) => {
    send({ type: 'ai:publish_artifact', artifact });
  };

  const getBoardContext = (): CaptureResult | null =>
    canvasHandleRef.current?.captureCompositePng(undefined, 1100) ?? null;

  useEffect(() => {
    try {
      localStorage.setItem('luminaboard:smart-shapes', smartShapes ? '1' : '0');
    } catch {
      // storage unavailable (private mode); the toggle still works for this session
    }
  }, [smartShapes]);

  // Close open header menus on Escape
  useEffect(() => {
    if (!openHeaderMenu) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setOpenHeaderMenu(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openHeaderMenu]);

  // Session elapsed clock
  useEffect(() => {
    const start = roomState?.sessionStartedAt || roomState?.createdAt;
    if (!start) return;
    const update = () => setElapsedSec(Math.max(0, Math.floor((Date.now() - start) / 1000)));
    update();
    const timer = window.setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [roomState?.sessionStartedAt, roomState?.createdAt]);

  // Global Teacher Studio Shortcuts & Command Palette
  useEffect(() => {
    const onShortcut = (ev: KeyboardEvent) => {
      if ((ev.metaKey || ev.ctrlKey) && shortcutKey(ev) === 'k') {
        ev.preventDefault();
        setShowCommandPalette((v) => !v);
        return;
      }
      if (isTypingTarget(ev.target)) return;
      // Keys pressed while drawing in the sketch belong to the sketch.
      if (ev.target instanceof Element && ev.target.closest('[data-testid="sketch-panel"]')) return;
      const anyModalOpen =
        showAISettings ||
        showInviteModal ||
        showStudyPack ||
        showDigest ||
        showLearning ||
        showReplay ||
        showHandout ||
        showBookImporter ||
        formulaEditing !== null ||
        diagramEditing !== null ||
        showRecapModal ||
        showExams ||
        showMiniBoards ||
        showQuestionBank ||
        showTourModal ||
        showCommandPalette ||
        Boolean(openedArtifactId);
      if (anyModalOpen) return;

      if ((ev.metaKey || ev.ctrlKey) && shortcutKey(ev) === 'z' && currentPage) {
        ev.preventDefault();
        if (ev.shiftKey) redoBoard();
        else undoBoard();
        return;
      }
      if ((ev.metaKey || ev.ctrlKey) && shortcutKey(ev) === 'y' && currentPage) {
        ev.preventDefault();
        redoBoard();
        return;
      }
      if (ev.metaKey || ev.ctrlKey || ev.altKey) return;

      const key = shortcutKey(ev);
      if (key === '?') {
        ev.preventDefault();
        setShowTourModal(true);
      } else if (key === 'm' && liveOn && !ev.repeat) {
        pauseListeningRef.current(!livePaused);
      } else if (key === 'p') {
        setActiveTool('pen');
      } else if (key === 'v') {
        setActiveTool('select');
      } else if (key === 'n') {
        setActiveTool('sticky');
      } else if (key === 'h') {
        setActiveTool('highlighter');
      } else if (key === 'l') {
        setActiveTool('ai-lasso');
      } else if (key === 't') {
        setActiveTool('text');
      } else if (key === 'e') {
        setActiveTool('eraser');
      } else if (key === 's') {
        setActiveTool('pan');
      } else if (key === '[' && roomState && currentPage) {
        const idx = roomState.pages.findIndex((p) => p.id === currentPage.id);
        if (idx > 0) send({ type: 'board:page_switch', pageId: roomState.pages[idx - 1].id });
      } else if (key === ']' && roomState && currentPage) {
        const idx = roomState.pages.findIndex((p) => p.id === currentPage.id);
        if (idx >= 0 && idx < roomState.pages.length - 1) {
          send({ type: 'board:page_switch', pageId: roomState.pages[idx + 1].id });
        }
      }
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, [
    currentPage,
    roomState,
    liveOn,
    livePaused,
    send,
    showAISettings,
    showInviteModal,
    showStudyPack,
    showDigest,
    showLearning,
    showReplay,
    showHandout,
    showBookImporter,
    formulaEditing,
    diagramEditing,
    showRecapModal,
    showExams,
    showLibrary,
    showPlan,
    groupsFor,
    showMiniBoards,
    showTourModal,
    showCommandPalette,
    openedArtifactId,
  ]);

  // Apply pending book/PDF import created from Landing Studio
  useEffect(() => {
    if (!roomState || !connected) return;
    const key = `luminaboard:pending-import:${roomState.code}`;
    const raw = sessionStorage.getItem(key);
    if (!raw) return;
    sessionStorage.removeItem(key);
    try {
      const payload = JSON.parse(raw) as
        | { mode: 'image'; pages: ImportedSlidePayload[] }
        | { mode: 'smart'; result: SmartSourceImportResult };
      if (payload.mode === 'image' && payload.pages?.length) {
        send({ type: 'board:import_pages', pages: payload.pages });
      } else if (payload.mode === 'smart' && payload.result?.pages?.length) {
        send({
          type: 'board:smart_slides_add',
          pages: payload.result.pages,
          source: payload.result.source,
          quizArtifact: payload.result.quizArtifact,
        });
      }
    } catch {
      // ignore malformed pending import
    }
  }, [roomState?.code, connected, send]);

  const formatTimer = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    const mm = String(m).padStart(2, '0');
    const ss = String(s).padStart(2, '0');
    return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
  };

  const providerLabel =
    aiSettings.provider === 'gemini'
      ? `Gemini (${aiSettings.geminiModel})`
      : aiSettings.provider === 'anthropic'
      ? `Claude (${aiSettings.anthropicModel})`
      : aiSettings.provider === 'demo'
      ? tr('Smart Demo Engine')
      : tr('Auto (Gemini / Claude / Demo)');

  const providerShortLabel =
    aiSettings.provider === 'gemini'
      ? 'Gemini'
      : aiSettings.provider === 'anthropic'
      ? 'Claude'
      : aiSettings.provider === 'demo'
      ? tr('Demo')
      : tr('Auto');

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md w-full rounded-2xl bg-white border border-rose-200 p-6 text-center space-y-4 shadow-surface">
          <AlertTriangle className="w-10 h-10 text-rose-600 mx-auto" />
          <h2 className="text-base font-semibold text-slate-900">{tr('Classroom Session Error')}</h2>
          <p className="text-sm text-slate-600">{error}</p>
          <button
            type="button"
            onClick={onExit}
            className="inline-flex h-9 items-center justify-center rounded-lg bg-slate-900 px-5 text-xs font-semibold text-white hover:bg-slate-800 transition-colors"
          >
            {tr('Back to Studio Hub')}
          </button>
        </div>
      </div>
    );
  }

  if (networkFull && !roomState) return <NetworkFull onRetry={retryNow} onExit={onExit} />;

  if (!roomState || !currentPage) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="flex items-center gap-3 text-sm font-semibold text-slate-700">
          <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
          {tr('Connecting to classroom')}{' '}{roomCode}...
        </div>
      </div>
    );
  }

  const onlineStudents = roomState.students.filter((s) => s.online);
  const hands = raisedHands(roomState.students);
  const strugglingCount = onlineStudents.filter((s) => s.pulse !== 'following').length;
  const unresolvedPins = roomState.confusionPins.filter(
    (p) => !p.resolved && p.pageId === currentPage.id
  );
  const pageWidgets = roomState.pinnedWidgets.filter((w) => w.pageId === currentPage.id);
  const chalkStudent = roomState.chalkHolderClientId
    ? roomState.students.find((s) => s.clientId === roomState.chalkHolderClientId)
    : null;
  const activeBlindSpots = roomState.intelligence.blindSpots.filter((b) => !b.dismissed).length;
  const miniBoardCount = Object.keys(roomState.miniBoards).length;
  const currentPageIndex = Math.max(
    0,
    roomState.pages.findIndex((p) => p.id === currentPage.id)
  );
  const sessionModeLabel =
    roomState.sessionMode === 'tutoring'
      ? '1-on-1 Tutoring'
      : roomState.sessionMode === 'online'
      ? t('Online Cohort')
      : t('Classroom');

  const switchToPage = (pageId: string) => {
    if (pageId !== currentPage.id) {
      createSnapshot(currentPage.title, true);
      send({ type: 'board:page_switch', pageId });
    }
    setOpenHeaderMenu(null);
  };

  const movePage = (pageId: string, toIndex: number) => send({ type: 'board:page_move', pageId, toIndex });
  const toggleScoreboard = () => send({ type: 'score:set', teams: roomState.scoreboard ? null : newTeams(roomState.groups?.groups.length ?? 2, undefined, getLang()) });

  /** Text on the board as text: on this slide where there is room, otherwise on one of its own. */
  const putText = (text: string) => {
    if (!currentPage) return;
    const wrap = (most: number) => text.split('\n').flatMap((p) => p.split(/\s+/).reduce<string[]>((out, w) => {
      const last = out[out.length - 1];
      return last !== undefined && last.length + w.length < most ? [...out.slice(0, -1), `${last} ${w}`] : [...out, w];
    }, []));
    let lines = wrap(64), fontSize = 24;
    if (lines.length > 14) { lines = wrap(110); fontSize = Math.max(9, Math.min(18, Math.floor(820 / (lines.length * 1.3)))); }
    const w = Math.max(...lines.map(seenLength)) * fontSize * 0.56 + 24, h = lines.length * fontSize * 1.3 + 24;
    const put = (pageId: string, at: { x: number; y: number }) =>
      send({ type: 'board:element_add', pageId, element: { id: `txt-${Math.random().toString(36).slice(2, 9)}`, kind: 'text', ...at, text: lines.join('\n'), color: activeColor, fontSize, fontWeight: 'normal', createdAt: Date.now() } });
    // A slide that is a picture is full, although one may write on it.
    const spot = currentPage.elements.some((el) => el.kind === 'image' && el.width * el.height > BOARD_WIDTH * BOARD_HEIGHT * 0.45) ? null : findOpenSpot(currentPage.elements, w, h);
    if (spot) return put(currentPage.id, spot);
    const before = new Set((roomStateRef.current?.pages ?? []).map((p) => p.id));
    const started = Date.now();
    send({ type: 'board:page_add', background: currentPage.background });
    const fill = () => {
      const fresh = roomStateRef.current?.pages.find((p) => !before.has(p.id));
      if (fresh) put(fresh.id, { x: 60, y: 40 });
      else if (Date.now() - started < 10_000) window.setTimeout(fill, 120);
    };
    fill();
  };
  const addNewSlide = () => {
    createSnapshot(currentPage.title, true);
    send({ type: 'board:page_add', background: currentPage.background });
    setOpenHeaderMenu(null);
  };

  // ---------- Voice commands: run what Lumina understood ----------
  openedArtifactTitleRef.current = openedArtifact?.title;

  /**
   * How to take back the slides that a command is adding now. Only those: slides the teacher adds later stay,
   * however late the undo comes.
   */
  const undoNewSlides = (beforeIds: Set<string>, returnTo: string): (() => void) => {
    const watch: SlideWatch = { before: beforeIds, ids: new Set((roomStateRef.current?.pages ?? []).filter((p) => !beforeIds.has(p.id)).map((p) => p.id)), until: null };
    if (watch.ids.size) watch.until = Date.now() + SLIDES_TOGETHER_MS;
    slideWatchesRef.current = [...slideWatchesRef.current.slice(-20), watch];
    return () => {
      const latest = roomStateRef.current;
      if (!latest) return;
      latest.pages.filter((p) => watch.ids.has(p.id)).forEach((p) => send({ type: 'board:page_delete', pageId: p.id }));
      if (latest.pages.some((p) => p.id === returnTo)) send({ type: 'board:page_switch', pageId: returnTo });
    };
  };

  const findMiniBoardStudent = (spoken: string): { clientId: string; name: string } | null => {
    const norm = (v: string) => v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/'s\b/g, '').trim();
    const target = norm(spoken);
    if (!target) return null;
    const distance = (a: string, b: string) => {
      const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
      for (let j = 1; j <= b.length; j++) dp[0][j] = j;
      for (let i = 1; i <= a.length; i++)
        for (let j = 1; j <= b.length; j++)
          dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      return dp[a.length][b.length];
    };
    let best: { clientId: string; name: string; score: number } | null = null;
    for (const [clientId, mb] of Object.entries(roomState.miniBoards)) {
      const name = norm(mb.studentName || '');
      if (!name) continue;
      const first = name.split(/\s+/)[0];
      const score =
        name === target ? 0 : first === target || name.startsWith(target) || target.startsWith(first) ? 1 : name.includes(target) ? 2 : distance(first, target.split(/\s+/)[0]) <= 2 ? 3 : 99;
      if (score < 99 && (!best || score < best.score)) best = { clientId, name: mb.studentName, score };
    }
    return best ? { clientId: best.clientId, name: best.name } : null;
  };

  runVoiceActionRef.current = (result: VoiceCommandResult) => {
    const id = result.id;
    // What is behind the live panel depends on the screen: nothing is written there.
    const slideBox = document.querySelector('[data-board-surface]')?.getBoundingClientRect(), panelBox = document.querySelector('[data-live-panel]')?.getBoundingClientRect();
    seePanel(slideBox?.width && panelBox && panelBox.left < slideBox.left + slideBox.width * 0.2 && panelBox.bottom > slideBox.bottom - 60 ? ((panelBox.top - slideBox.top) / slideBox.width) * BOARD_WIDTH : null);
    const a = result.action;
    const pageIds = roomState.pages.map((p) => p.id);
    const here = currentPage.id;
    /** The timer as it was, with its own deadline. When that has passed meanwhile, its time is up. */
    const timerBack = (was: ClassTimerState) => send({ type: 'timer:set', label: was.label, durationSeconds: was.durationSeconds, autoStart: was.running, endsAt: was.endsAt, remainingSeconds: was.remainingSeconds });
    /** `touched`: the item this step added or changed, which "it" means in the next command. */
    const done = (title: string, undo?: () => void, detail?: string, touched?: string) => completeVoiceToast(id, title, undo, detail, touched);
    const info = (title: string, detail?: string) => patchVoiceToast(id, { status: 'info', title, detail });
    /** Anything that reaches students waits for a yes when the teacher asked for that. */
    const sendingToStudents = (question: string, label: string, run: () => void) => {
      if (!confirmSends) {
        run();
        return;
      }
      voiceConfirmRef.current.set(id, run);
      patchVoiceToast(id, { status: 'confirm', title: question, confirmLabel: label });
    };
    /** Deleting or locking always waits for a yes, whatever the setting. */
    const askFirst = (question: string, label: string, run: () => void, aboutSlide?: string) => {
      // Asked again: one question waits, not two.
      if (aboutSlide) dropSlideQuestions((x) => x.id !== id);
      voiceConfirmRef.current.set(id, run);
      patchVoiceToast(id, { status: 'confirm', title: question, confirmLabel: label, cancelNote: t('Cancelled. Nothing was changed.'), aboutSlide });
    };
    /** "new": what the step before this one put on the slide. */
    const findElement = (elementId?: string) =>
      elementId === 'new' ? onSlide().find((el) => el.id === lastTouchedRef.current?.id) : currentPage.elements.find((el) => el.id === elementId) ?? cardsOnSlide(roomStateRef.current?.pinnedWidgets, here).find((el) => el.id === elementId);
    /** The cards of a slide (experiments, book pages, activities, tools), with what brings them back. */
    const cardsOf = (pageId: string) => keepCards((roomStateRef.current?.pinnedWidgets ?? []).filter((w) => w.pageId === pageId));
    const cardOf = (elementId?: string) => (roomStateRef.current?.pinnedWidgets ?? []).find((w) => w.id === elementId && w.pageId === here);
    const nameOf = (w: PinnedWidget): string => {
      const lab = labById(labIdOf(w.widgetKind) ?? '');
      return lab ? labOf(w.id)?.title ?? labTitle(lab) : bookKeyOf(w.widgetKind) ? t('Page of the book') : roomState.artifacts.find((x) => x.id === w.artifactId)?.title ?? getToolkit(w.widgetKind as SubjectWidgetKind)?.title ?? t('Card');
    };
    /** An item in its new place or size. A card is no writing: it is moved, never drawn on the board. */
    const put = (element: BoardElement) => (cardOf(element.id) ? send({ type: 'widget:update', widgetId: element.id, patch: cardBox(element) }) : send({ type: 'board:element_add', pageId: here, element }));
    /** What is on this slide now: items, pinned cards, and what was added a moment ago and is not back from the server yet. */
    const onSlide = (): BoardElement[] => {
      const live = roomStateRef.current?.pages.find((p) => p.id === here)?.elements ?? currentPage.elements;
      justAddedRef.current = justAddedRef.current.filter((j) => Date.now() - j.at < 4000);
      const waiting = justAddedRef.current.filter((j) => j.pageId === here && !live.some((el) => el.id === j.el.id)).map((j) => j.el);
      return [...live, ...waiting, ...cardsOnSlide(roomStateRef.current?.pinnedWidgets, here)];
    };
    /** Undo of an experiment that was opened, with the slide it was given when this one was full. */
    const slidesBefore = new Set(pageIds);
    const takeBack = (widget: PinnedWidget, removeOwn = undoNewSlides(slidesBefore, here)) => () => {
      send({ type: 'widget:unpin', widgetId: widget.id });
      if (widget.pageId !== here) removeOwn();
    };
    const center = viewCenter(canvasHandleRef.current?.getViewRect());
    /** Where a new item goes: near the named part of the slide, else near the middle. Never over something when there is room. */
    // «Γράψε αριστερά Υπέρ και δεξιά Κατά»: two headings, at the top of their halves, with room for a title above and for what goes under each.
    const heads = planStepsRef.current.filter((s) => s.kind === 'write_on_board');
    const asHeading = heads.length === 2 && planStepsRef.current.every((s) => s === heads[0] || s === heads[1] || s.kind === 'new_slide') && heads.includes(a) && heads.map((s) => s.position).sort().join() === 'left,right' && heads.every((s) => (s.text ?? '').split('\n')[0].length < 40);
    const region = (w: number, h: number) => (asHeading ? { x: a.position === 'left' ? 120 : BOARD_WIDTH / 2 + 80, y: 120 } : regionPoint(a.position!, w, h));
    const placeAt = (w: number, h: number) => {
      const goal = a.position ? regionPoint(a.position, w, h) : { x: center.x - w / 2, y: center.y - h / 2 };
      return findOpenSpot(onSlide(), w, h, goal, true) ?? findOpenArea(onSlide(), w, h, goal);
    };
    /** Shapes and notes asked for together: their places, side by side. Null: this one is alone, or there is no room for all. */
    const besideMates = (sizeOf: (s: typeof a) => { w: number; h: number }) => {
      const steps = planStepsRef.current, mates = steps.filter((s) => (s.kind === 'add_shape' || s.kind === 'add_sticky') && !s.position && !s.near), i = mates.indexOf(a);
      if (i < 0 || mates.length < 2) return null;
      if (inRowRef.current?.steps !== steps) inRowRef.current = { steps, at: inARow(mates.map(sizeOf), (w, h) => findOpenSpot(onSlide(), w, h, { x: center.x - w / 2, y: center.y - h / 2 }, true)) };
      return inRowRef.current.at?.[i] ?? null;
    };
    const paperOf = (s: typeof a) => (s.stickyColor && STICKY_PAPER[s.stickyColor] ? s.stickyColor : stickyColor);
    // A name on a line or an arrow is written over it.
    const overLine = (s: typeof a) => (s.label && (s.shape === 'line' || s.shape === 'arrow' || s.shape === 'double_arrow') && s.towards !== 'up' && s.towards !== 'down' ? 42 : 0);
    const itemSize = (s: typeof a) => {
      const box = s.kind === 'add_sticky' ? getElementBounds({ id: '', kind: 'text', x: 0, y: 0, text: stickyText((s.text || '').trim()), color: '#000', fontSize: 22, boxColor: paperOf(s), createdAt: 0 }) : getElementBounds(voiceShape({ shape: s.shape ?? 'rect', color: '#000', size: s.size, equal: s.equal, towards: s.towards, at: () => ({ x: 0, y: 0 }) }));
      return { w: Math.max(box.w, 24), h: Math.max(box.h, 24) + overLine(s) };
    };
    /** Where the next line of writing goes: near the named part, else under the last one. Null: the slide is full. */
    let besideNext = false;
    const divided = a.position ? partAt(onSlide(), a.position) : null;
    /** «… δίπλα στο πείραμα»: at its side, where the card gives way when it fills the slide. */
    const giveWay: Array<{ ids: string[]; at: { x: number; y: number }; go: () => void; back: () => void }> = [];
    const nearCard = a.kind === 'run_experiment' || Boolean(a.notes?.from) || (a.position ? besideACard : aboutTheCard)(result.heard || '');
    const byTheCard = (w: number, h: number): { x: number; y: number } | null => {
      const cards = nearCard ? cardsOf(here).map((k) => k.widget) : [];
      if (cards.length !== 1) return null;
      const under = underColumn(cards[0], onSlide().filter((el) => el.id !== cards[0].id), w, h, getElementBounds);
      if (under) return under;
      const free = besideSpot(onSlide(), cardsOnSlide(cards, here)[0], w, h);
      // In a column that is full, making room comes before a loose place next to it.
      if (free && under === false) return free;
      const { id: cardId, x, y, width, height } = cards[0], written = onSlide().filter((el) => el.id !== cardId), made = roomBeside(cards[0], written, w, h, getElementBounds);
      if (!made) return free;
      const move = (els: BoardElement[]) => els.forEach((element) => send({ type: 'board:element_add', pageId: here, element }));
      giveWay.push({
        ids: [cardId, ...made.moved.map((el) => el.id)],
        at: made.at,
        go: () => { send({ type: 'widget:update', widgetId: cardId, patch: made.box }); move(made.moved); },
        back: () => { send({ type: 'widget:update', widgetId: cardId, patch: { x, y, width, height } }); move(written.filter((el) => made.moved.some((m) => m.id === el.id))); },
      });
      return made.at;
    };
    /** Next to the item that was named. */
    const byNamed = (w: number, h: number) => { const item = a.near ? onSlide().find((el) => el.id === a.near) : undefined; return (item && nearSpot(onSlide(), item, a.side, w, h)) || null; };
    const lineAt = (w: number, h: number, only?: 'under' | 'beside') => {
      const item = a.near ? onSlide().find((el) => el.id === a.near) : undefined, by = item && nearSpot(onSlide(), item, a.side, w, h);
      if (by) return by;
      if (item && only) return null;
      const byCard = byTheCard(w, h);
      if (byCard) return byCard;
      const over = overWhich(result.heard || '', onSlide(), lastTouchedRef.current?.id);
      const under = over && underSpot(onSlide(), over, w, h);
      if (under && only !== 'beside') return under;
      const beside = over && only !== 'under' && besideSpot(onSlide(), over, w, h);
      if (beside) return beside;
      if (over && only) return null;
      // Lines that go with a drawing stand at its side, one under the other: said so, or drawn and written in one breath.
      const steps = planStepsRef.current, writes = steps.filter((s) => s.kind === 'write_formula' || s.kind === 'write_on_board').length;
      const saidBeside = asksBeside(result.heard || '');
      if (!over && (saidBeside || (!a.position && writes > 1 && steps.some((s) => s.kind === 'draw_diagram' || s.kind === 'plot' || s.kind === 'visualise')))) {
        const first = besideRef.current, there = first?.pageId === here && first.heard === (result.heard || '') && onSlide().some((el) => first.ids.has(el.id));
        const at = there ? nextLineSpot(onSlide(), w, h, (el) => first.ids.has(el.id)) : columnBeside(onSlide(), w, h);
        if (at) { besideNext = true; return at; }
      }
      const inPart = divided && spotInPart(divided, onSlide().map(getElementBounds), w, h);
      if (inPart) return inPart;
      if (!a.position) return nextLineSpot(onSlide(), w, h, (el) => /^v(?:tx|math)-/.test(el.id));
      // Said for the same part of the slide: under what was written there, in line with it.
      const there = wroteAtRef.current;
      if (there && there.pageId === here && there.position === a.position && onSlide().some((el) => there.ids.has(el.id))) return nextLineSpot(onSlide(), w, h, (el) => there.ids.has(el.id));
      const column = asHeading ? null : columnSize(planStepsRef.current, a.position);
      return (column && findOpenSpot(onSlide(), column.w, column.h, regionPoint(a.position, column.w, column.h), true)) || findOpenSpot(onSlide(), w, h, region(w, h), true);
    };
    /** The rows of this plan, when it started on an empty slide. */
    const inRows = (): Rows | null => {
      const steps = planStepsRef.current;
      if (rowsRef.current?.steps !== steps || rowsRef.current.pageId !== here) rowsRef.current = { steps, pageId: here, rows: steps.length > 3 && !onSlide().length ? formulaRows(steps, (s) => mathBoxSize({ id: '', kind: 'math', x: 0, y: 0, latex: (s.latex || '').trim(), label: s.label, color: '', fontSize: 36, createdAt: 0 })) : null };
      return rowsRef.current.rows;
    };
    /**
     * An exercise and its solution, when this slide has something on it already: whole beside the experiment or in a free
     * part of the slide, else whole on a new slide (`fresh` = the step that starts it). Drawings and named places keep their own ways.
     */
    const together = (): void => {
      const steps = planStepsRef.current, there = onSlide();
      if (rowsRef.current?.steps !== steps || rowsRef.current.pageId !== here || rowsRef.current.rows || rowsRef.current.fresh || steps[0] !== a) return;
      if (!there.length || !writesOnly(steps) || there.some((el) => el.kind === 'diagram') || overWhich(result.heard || '', there, lastTouchedRef.current?.id)) return;
      const formula = (s: VoiceAction, px: number) => mathBoxSize({ id: '', kind: 'math', x: 0, y: 0, latex: (s.latex || '').trim(), label: s.label, color: '', fontSize: px, createdAt: 0 });
      const columns = asOneColumn(steps, formula), byCard = nearCard && cardsOf(here).length === 1;
      if (!byCard) {
        // Line by line, as always, when each finds its place.
        const now = [...there];
        const fits = steps.every((s, i) => {
          const size = s.kind === 'write_on_board' ? writtenSize(s.text!.trim(), s.size) : formula(s, 36), at = nextLineSpot(now, size.w, size.h, (el) => /^v(?:tx|math)-/.test(el.id));
          if (at) now.push({ id: `vtx-try${i}`, kind: 'text', x: at.x, y: at.y, text: Array(Math.max(1, Math.round((size.h - 24) / 41.6))).fill('n'.repeat(Math.max(1, Math.round((size.w - 24) / 18)))).join('\n'), color: '', fontSize: 32, createdAt: Date.now() + i });
          return at;
        });
        if (fits) return;
      }
      for (const c of columns) {
        const at = byCard ? byTheCard(c.w, c.h) : findOpenSpot(there, c.w, c.h, { x: 60, y: 84 }, true);
        if (at) { rowsRef.current.rows = c.at(at); return; }
      }
      rowsRef.current.fresh = a;
    };
    const wroteAt = (elementId: string, fits: boolean) => {
      if (besideNext) {
        const same = besideRef.current?.pageId === here && besideRef.current.heard === (result.heard || '') ? besideRef.current.ids : [];
        besideRef.current = { pageId: here, heard: result.heard || '', ids: new Set([...same, elementId]) };
      }
      const same = wroteAtRef.current?.pageId === here && wroteAtRef.current.position === a.position ? wroteAtRef.current.ids : [];
      wroteAtRef.current = a.position && fits ? { pageId: here, position: a.position, ids: new Set([...same, elementId]) } : null;
    };
    /** Items that made room for what comes next. */
    const movedWith: string[] = [];
    /** Puts new items here, or on a slide of their own when this one has no room. Returns how to take them back. */
    const putNew = (elements: BoardElement[], fits: boolean, title: string): (() => void) => {
      if (fits) {
        const box = elements.length ? around(elements, getElementBounds) : null;
        const give = box && giveWay.find((g) => Math.abs(g.at.x - box.x) < 16 && Math.abs(g.at.y - box.y) < 16);
        // One step for undo, however many items it takes.
        const ids = [...elements.map((el) => el.id), ...movedWith.splice(0), ...(give?.ids ?? [])];
        if (ids.length > 1) historyRef.current.batch(ids);
        give?.go();
        for (const element of elements) {
          justAddedRef.current.push({ at: Date.now(), pageId: here, el: element });
          send({ type: 'board:element_add', pageId: here, element });
        }
        return () => {
          give?.back();
          justAddedRef.current = justAddedRef.current.filter((j) => !elements.includes(j.el));
          elements.forEach((el) => send({ type: 'board:element_delete', pageId: here, elementId: el.id }));
        };
      }
      const before = new Set(pageIds);
      createSnapshot(currentPage.title, true);
      send({ type: 'board:smart_slides_add', pages: [{ id: `page-${Math.random().toString(36).slice(2, 9)}`, title: title.slice(0, 48), background: currentPage.background, elements, createdAt: Date.now() }] });
      slideComingRef.current = { from: here, until: Date.now() + 3000 };
      return undoNewSlides(before, here);
    };
    const ON_NEW = t('This slide had no room, so it is on a new one.');
    /** Words about the drawing made a moment ago, and no room for them: it moves to the right and they stand at its left. */
    const besideDrawing = <T,>(write: (there: BoardElement[]) => T | null): { made: T; back: () => void } | null => {
      const there = onSlide(), last = there.find((el): el is DiagramElement => el.kind === 'diagram' && el.id === lastTouchedRef.current?.id && Date.now() - el.createdAt < 90_000);
      const moved = last && setAside(last, there), made = moved && write(there.map((el) => (el.id === moved.id ? moved : el)));
      if (!last || !moved || !made) return null;
      justAddedRef.current = justAddedRef.current.filter((j) => j.el.id !== last.id);
      movedWith.push(moved.id);
      send({ type: 'board:element_add', pageId: here, element: moved });
      return { made, back: () => send({ type: 'board:element_add', pageId: here, element: last }) };
    };
    /** Another remark about a drawing just made: all of them in one column at its side. */
    const amongRemarks = (next: Remark): { made: { lines: string[]; fontSize: number; at: { x: number; y: number } }; back: () => void } | null => {
      const there = onSlide(), now = Date.now();
      const said = remarksRef.current.filter((r) => r.pageId === here && now - r.at < 90_000).flatMap((r) => { const el = there.find((e): e is TextElement => e.id === r.id && e.kind === 'text' && e.text === r.wrote); return el ? [{ ...r, el }] : []; });
      const drawings = there.filter((el): el is DiagramElement => el.kind === 'diagram');
      const drawing = drawings.length === 1 && said.length && said.every((r) => r.el.createdAt >= drawings[0].createdAt) && said[0].el.createdAt - drawings[0].createdAt < 90_000 ? drawings[0] : null;
      const all = drawing && remarksBeside(drawing, said, next, there);
      if (!drawing || !all) return null;
      const was: BoardElement[] = [drawing, ...said.map((r) => r.el)], is: BoardElement[] = [all.drawing, ...all.before];
      justAddedRef.current = justAddedRef.current.filter((j) => !was.some((el) => el.id === j.el.id));
      movedWith.push(...is.map((el) => el.id));
      for (const element of is) { justAddedRef.current.push({ at: now, pageId: here, el: element }); send({ type: 'board:element_add', pageId: here, element }); }
      const keep = (els: TextElement[]) => { for (const el of els) { const r = remarksRef.current.find((x) => x.id === el.id); if (r) r.wrote = el.text; } };
      keep(all.before);
      return { made: all.next, back: () => { justAddedRef.current = justAddedRef.current.filter((j) => !is.includes(j.el)); was.forEach((element) => send({ type: 'board:element_add', pageId: here, element })); keep(said.map((r) => r.el)); } };
    };
    /** A drawing in the middle of what the teacher sees, as large as reads well. */
    const putDrawing = (spec: DiagramSpec, layout: DiagramLayout, request?: string): { element: DiagramElement; undo: () => void; fits: boolean } => {
      const style = spec.type === 'graph' || spec.type === 'scene' || isOrganised(spec) || isExact(spec) ? 'clean' : 'sketch';
      const middle = { x: BOARD_WIDTH / 2, y: BOARD_HEIGHT / 2 }, most = spec.type === 'programchart' ? FLOWCHART_MOST : undefined;
      // The table of values of a program: in the middle of the room at its side.
      const program = a.near ? onSlide().find((el) => el.id === a.near && el.kind === 'text' && el.code) : undefined, side = program && getElementBounds(program);
      const wanted = side && side.x + side.w < BOARD_WIDTH * 0.7 ? { x: (side.x + side.w + BOARD_WIDTH) / 2, y: side.y + 320 } : a.position ? (() => { const p = regionPoint(a.position, 420, 320); return { x: p.x + 210, y: p.y + 160 }; })() : center;
      const byCard = [760, 660, 560, 480].map((most) => Math.min(1.35, most / layout.width, 680 / layout.height)).filter((scale, i, all) => scale >= 0.45 && all.indexOf(scale) === i).map((scale) => ({ scale, at: byTheCard(layout.width * scale + 24, layout.height * scale + 24) })).find((s) => s.at);
      const here_ = byCard?.at ? { x: byCard.at.x + 12, y: byCard.at.y + 12, scale: byCard.scale } : placeDrawing(layout, onSlide(), wanted, most);
      const at = here_ ?? placeDrawing(layout, [], middle, most)!;
      const made = { ...diagramFromDraft({ spec, layout, style, scale: at.scale, request }, null), x: at.x, y: at.y };
      // «Χωρίς ονόματα», «με κενά»: numbers in their place.
      const blank = a.naming === 'hide' ? changeNames(made, 'hide') : null;
      const element = blank?.ok ? { ...made, names: blank.names } : made;
      return { element, undo: putNew([element], Boolean(here_), richTextToUnicode(spec.title || '') || request || t('Drawing')), fits: Boolean(here_) };
    };
    /** The graph a plot or a change is about. */
    const pointedAt = { id: a.elementId, selectedId: canvasHandleRef.current?.getSelectedId?.(), touchedId: lastTouchedRef.current?.id };
    const lang = getLang() === 'en' ? 'en' : 'el';
    /** Experiments on this slide, the newest last. */
    const labCards = (roomStateRef.current?.pinnedWidgets || []).filter((w) => w.pageId === here && labIdOf(w.widgetKind));
    /** The experiment meant: one just opened is waited for, otherwise the one last touched. */
    const withLab = async (run: (lab: LabHandle | null) => void | Promise<void>) => {
      try {
        // The live voice points at the card itself («#1»): that one, when there are several.
        const named = labCards.find((w) => w.id === a.elementId);
        if (named) {
          const lab = labOf(named.id) ?? (await labReady(named.id));
          if (lab) touchLab(lab);
          if (named.id === openedLabRef.current) openedLabRef.current = null;
          return await run(lab);
        }
        const newest = labCards[labCards.length - 1];
        const fresh = newest && newest.id === openedLabRef.current ? await labReady(newest.id) : null;
        if (fresh) {
          openedLabRef.current = null;
          touchLab(fresh);
        }
        await run(fresh || labOnSlide() || (newest ? await labReady(newest.id) : null));
      } catch {
        patchVoiceToast(id, { status: 'error', title: t('That did not work on this experiment') });
      }
    };
    /** After a unit of the book is opened: the experiment that goes with it is offered, never opened by itself. */
    const offerLab = (book: NonNullable<typeof a.book>) => {
      const there = new Set((roomStateRef.current?.pinnedWidgets || []).filter((w) => roomStateRef.current?.pages.some((p) => p.id === w.pageId)).map((w) => labIdOf(w.widgetKind)));
      const lab = book.labs.map((x) => labById(x)).find((l) => l && !there.has(l.id));
      if (!lab) return;
      const label = labTitle(lab);
      lastOfferAtRef.current = Date.now();
      setOverheardOffer({ id: `${id}-lab`, heard: book.title, action: { kind: 'open_lab', lab: lab.id, label } });
      realtimeNotesRef.current.set(id, `An experiment of the laboratory goes with this unit: ${label}. A card on the screen offers it. Ask in a few words if they want it on the board; on yes call confirm.`);
    };
    const tell = (out: LabOutcome) => ('done' in out ? done(out.done, out.undo, out.detail) : info(out.info, out.detail));
    /** A number on a live diagram: set it, or sweep it. */
    const onDiagram = () => {
      const picked = pickLiveDiagram(currentPage.elements, {
        id: a.elementId,
        selectedId: canvasHandleRef.current?.getSelectedId?.(),
        param: a.param,
      });
      if (!picked) return info(t('There is no live diagram with that number on this slide'), t('Draw a graph with a letter in it, e.g. “y = a x²”, or a projectile.'));
      const { el, name } = picked;
      const param = liveParamsOf(el).find((p) => p.name === name)!;
      const before = el;
      const restore = () => send({ type: 'board:element_add', pageId: here, element: before });
      if (a.kind === 'set_parameter') {
        // «διπλασίασέ την» comes as a change, without its number.
        const wanted = a.change ? changedNumber(param, a.change) : a.value;
        if (typeof wanted !== 'number') return info(t('What value should it take?'));
        const next = withDiagramParam(el, name, wanted);
        if (!next) return info(t('That number cannot be changed'));
        send({ type: 'board:element_add', pageId: here, element: next });
        const now = liveParamsOf(next).find((p) => p.name === name)!;
        const lang = getLang() === 'en' ? 'en' : 'el';
        // It says so when the drawing does not go that far.
        const short = Math.abs(now.value - wanted) > Math.max(0.51 * now.step, 1e-6);
        return done(t('Set {what}', { what: formatParam(now, lang) }), restore, short ? t('This drawing cannot go to {n}', { n: String(Math.round(wanted * 100) / 100).replace('.', lang === 'en' ? '.' : ',') }) : undefined);
      }
      const from = typeof a.from === 'number' ? a.from : param.min;
      const to = typeof a.to === 'number' ? a.to : param.max;
      const seconds = Math.min(20, Math.max(1, a.seconds || 5));
      sweepDiagramParam(el, name, from, to, seconds, (next) => send({ type: 'board:element_add', pageId: here, element: next }));
      return done(t('Animating {name} from {from} to {to}', { name: param.label || param.name, from: String(from).replace('.', getLang() === 'en' ? '.' : ','), to: String(to).replace('.', getLang() === 'en' ? '.' : ',') }), restore);
    };
    const slideAt = (n?: number) => (n === undefined ? currentPageIndex : n === -1 ? pageIds.length - 1 : n - 1);
    const goTo = (pageId: string, title: string) => {
      if (pageId === here) {
        info(t('Already on “{title}”', { title: roomState.pages.find((p) => p.id === pageId)?.title || t('that slide') }));
        return;
      }
      switchToPage(pageId);
      done(title, () => send({ type: 'board:page_switch', pageId: here }));
    };

    if (result.error && a.kind === 'none') {
      patchVoiceToast(id, { status: 'error', title: a.reply || t('Something went wrong'), detail: result.error });
      return;
    }

    switch (a.kind) {
      case 'next_slide': {
        if (currentPageIndex >= pageIds.length - 1) return info(t('This is the last slide'), t('Say “Lumina, new slide” to add one.'));
        return goTo(pageIds[currentPageIndex + 1], t('Slide {n}: {title}', { n: currentPageIndex + 2, title: roomState.pages[currentPageIndex + 1].title }));
      }
      case 'previous_slide': {
        if (currentPageIndex <= 0) return info(t('This is the first slide'));
        return goTo(pageIds[currentPageIndex - 1], t('Slide {n}: {title}', { n: currentPageIndex, title: roomState.pages[currentPageIndex - 1].title }));
      }
      case 'go_to_slide': {
        const n = a.slideNumber === -1 ? pageIds.length : a.slideNumber || 0;
        if (n < 1 || n > pageIds.length) return info(t('There is no slide {n}', { n }), tn(pageIds.length, 'This lesson has {n} slide.', 'This lesson has {n} slides.'));
        return goTo(pageIds[n - 1], t('Slide {n}: {title}', { n, title: roomState.pages[n - 1].title }));
      }
      case 'new_slide': {
        const before = new Set(pageIds);
        createSnapshot(currentPage.title, true);
        send({ type: 'board:page_add', title: a.title, background: a.background || currentPage.background });
        slideComingRef.current = { from: here, until: Date.now() + 3000 };
        return done(a.title ? t('Added slide “{title}”', { title: a.title }) : t('Added a new slide'), undoNewSlides(before, here));
      }
      case 'write_on_board': {
        const text = (a.text || '').trim();
        if (a.code) {
          const old = a.elementId ? findElement(a.elementId) : undefined, title = text.split('\n')[0].trim(), note = a.teacherNote ?? title;
          if (old?.kind === 'text') {
            // Changed where it stands: a little smaller when it has more lines than there is room for.
            const others = onSlide().filter((el) => el.id !== old.id).map(getElementBounds), free = (px: number) => { const s = codeSize(text, px); return old.y + s.h < BOARD_HEIGHT - 16 && old.x + s.w < BOARD_WIDTH - 16 && !others.some((b) => b.x < old.x + s.w && b.x + b.w > old.x && b.y < old.y + s.h && b.y + b.h > old.y); };
            const px = [old.fontSize, 28, 26, 24, 22, 20, 18].find((n) => n <= old.fontSize && free(n)) ?? old.fontSize;
            put({ ...old, text, code: a.code, fontSize: px });
            return done(t('Changed the program'), () => put(old), note, old.id);
          }
          const again = result.providerUsed === 'gemini-live' && writtenJustNow(onSlide(), { text });
          if (again) return done(t('It is already on the board'), undefined, undefined, again.id);
          // Its lines are never broken: the largest letters in which all of it has a place. Beside another program, no larger than that one.
          const by = a.near ? onSlide().find((el): el is TextElement => el.id === a.near && el.kind === 'text') : undefined;
          const sizes = (a.size === 'small' ? [22, 20, 18] : a.size === 'large' ? [38, 34, 30, 26, 22] : [32, 30, 28, 26, 24, 22, 20]).filter((px) => !by || px <= Math.max(20, by.fontSize));
          const place = (find: (w: number, h: number) => { x: number; y: number } | null) => { for (const px of sizes) { const s = codeSize(text, px), at = find(s.w + 24, s.h + 12); if (at) return { px, at }; } return null; };
          // Beside another program there is a clear gap between the two: «τότε Αλγόριθμος» reads as one line.
          const nextTo = (w: number, h: number) => { const at = lineAt(w + 40, h), b = by && getElementBounds(by); return at && b && at.x >= b.x + b.w ? { x: at.x + 40, y: at.y } : at; };
          // With nothing said about its place it starts at the left: its table of values and what it shows have the other half.
          const free_ = !a.near && !a.position && !labCards.length && !overWhich(result.heard || '', onSlide(), lastTouchedRef.current?.id);
          // Under an exercise, with a clear gap after its last line.
          const open_ = (w: number, h: number) => { const at = findOpenSpot(onSlide(), w, h + 24, { x: 60, y: 84 }, true); return at && at.y > 84 ? { x: at.x, y: at.y + 24 } : at; }, left_ = free_ ? place((w, h) => { const at = open_(w, h); return at && at.x < 200 ? at : null; }) : null;
          // A long one on a slide of its own: clear of the live panel, from the top of the board to its foot.
          const tall_ = () => { for (const px of [24, 22, 20, 19, 18, 17, 16, 15, 14]) { const s = codeSize(text, px); if (s.h <= BOARD_HEIGHT - 40 && s.w <= BOARD_WIDTH - 680) return { px, at: { x: 660, y: 20 } }; } return null; };
          const here_ = (left_ && left_.px >= 24 ? left_ : free_ ? place(open_) : null) ?? (by ? place(nextTo) : null) ?? place((w, h) => lineAt(w, h)) ?? (a.near ? place((w, h) => findOpenSpot(onSlide(), w, h, { x: 60, y: 84 }, true)) : null)
            // An empty slide is as good as a new one.
            ?? (!onSlide().length && !labCards.length ? tall_() : null);
          const spot = here_ ?? place((w, h) => findOpenSpot([], w, h, { x: 60, y: 84 }, true)) ?? tall_() ?? { px: 18, at: { x: 60, y: 60 } };
          const dark = currentPage?.background === 'chalkboard';
          const element: TextElement = { id: `vtx-${Math.random().toString(36).slice(2, 9)}`, kind: 'text', x: spot.at.x, y: spot.at.y, text, code: a.code, color: a.color ? voiceColor(a.color) || activeColor : dark ? '#ffffff' : '#0f172a', fontSize: spot.px, fontWeight: 'normal', createdAt: Date.now() };
          const undo = putNew([element], Boolean(here_), title);
          wroteAt(element.id, Boolean(here_));
          return done(t('Wrote the program'), undo, here_ || a.teacherNote ? note : ON_NEW, element.id);
        }
        const answer = a.teacherNote ? t('Answer (only you see this): {answer}', { answer: a.teacherNote }) : '';
        const told = answer || (text.length > 70 ? `${text.slice(0, 70)}…` : text);
        const again = result.providerUsed === 'gemini-live' && writtenJustNow(onSlide(), { text });
        if (again) return done(t('It is already on the board'), undefined, undefined, again.id);
        // The drawing it goes with comes next: the words keep to the left, on a new slide when this one has no room for both.
        if (!inRows()) together();
        const row = inRows()?.words.get(a);
        if (row) {
          const element: TextElement = { id: `vtx-${Math.random().toString(36).slice(2, 9)}`, kind: 'text', x: row.at.x, y: row.at.y, text: row.lines.join('\n'), color: voiceColor(a.color) || activeColor, fontSize: row.fontSize, fontWeight: 'normal', createdAt: Date.now() };
          return done(t('Wrote it on the board'), putNew([element], true, text), told, element.id);
        }
        const column = drawingToCome(planStepsRef.current, a) ? leftColumn(onSlide(), text, a.size) ?? leftColumn([], text, a.size) : null;
        if (column) {
          const fits = Boolean(leftColumn(onSlide(), text, a.size));
          const element: TextElement = { id: `vtx-${Math.random().toString(36).slice(2, 9)}`, kind: 'text', x: column.at.x, y: column.at.y, text: column.lines.join('\n'), color: voiceColor(a.color) || activeColor, fontSize: column.fontSize, fontWeight: 'normal', createdAt: Date.now() };
          const undo = putNew([element], fits, text);
          return done(t('Wrote it on the board'), undo, fits || answer ? told : ON_NEW, element.id);
        }
        // In longer lines, then smaller, before it goes to a slide of its own.
        const ways = [writtenSize(text, a.size), writtenSize(text, a.size, 80), writtenSize(text, a.size, 66, 24)];
        // A short column beside a drawing, for a sentence or two.
        const narrow = writtenSize(text, a.size, 26, 26);
        if (narrow.lines.length <= 4) ways.push(narrow);
        // Beside an item: lines as long as the room at its side, before anything goes elsewhere.
        const item = a.near && a.side === 'beside' ? onSlide().find((el) => el.id === a.near) : undefined;
        if (item) ways.splice(1, 0, ...sideWays(item, text, a.size));
        const heading = a.near && a.side === 'under' ? onSlide().find((el) => el.id === a.near) : undefined;
        if (heading) ways.unshift(...underWays(onSlide(), heading, text, a.size));
        // Two lists side by side: each keeps to its half, in letters of one size.
        if (asHeading && text.includes('\n')) ways.unshift(writtenSize(text, a.size, 44, a.size ? undefined : 26));
        // A list alone on its slide is read from the last desk.
        if (!a.size && !a.position && ways[0].lines.length > 4 && ways[0].lines.length < 11 && onSlide().length < 2) ways.unshift(writtenSize(text, undefined, 46, 32));
        // Beside a card, lines that leave it its width.
        if (nearCard && cardsOf(here).length === 1) ways.unshift(writtenSize(text, a.size, 30, 30), writtenSize(text, a.size, 40, 26), writtenSize(text, a.size, 46, 24));
        // In a part of a divided slide, lines as long as the part is wide.
        if (divided) ways.unshift(...[30, 26, 22].map((px) => writtenSize(text, a.size, Math.max(12, Math.floor((divided.w - 24) / (px * 0.56))), px)));
        const remark = (el: TextElement) => { if (!a.position) remarksRef.current = [...remarksRef.current.slice(-12), { text, size: a.size, id: el.id, pageId: here, wrote: el.text, at: Date.now() }]; };
        const joined = a.near || a.position || text.length < 30 || overWhich(result.heard || '', onSlide(), lastTouchedRef.current?.id) ? null : amongRemarks({ text, size: a.size });
        // What it explains was written beside the same item a moment ago: under it, not at the other side.
        const mine = item && planStepsRef.current.filter((s) => s.near === a.near && s.kind === 'write_formula').length === 1 ? onSlide().filter((el) => el.kind === 'math' && Date.now() - el.createdAt < 20_000).pop() : undefined;
        const joinsFormula = item && mine ? underItsFormula(onSlide(), item, mine, text, a.size) : null;
        const placed = joinsFormula ?? (joined || rowsRef.current?.fresh === a ? undefined : (['under', 'beside', undefined] as const).flatMap((only) => ways.map((s) => ({ ...s, at: lineAt(s.w, s.h, only) }))).find((s) => s.at));
        // No room under it or over it: at its side, before a new slide.
        const named = a.near && !placed && a.side !== 'beside' ? onSlide().find((el) => el.id === a.near) : undefined;
        const bySide = named && sideWays(named, text, a.size).map((s) => ({ ...s, at: nearSpot(onSlide(), named, 'beside', s.w, s.h) })).find((s) => s.at);
        const aside = joined ?? (placed || bySide || a.position || text.length < 30 ? null : besideDrawing((there) => leftColumn(there, text, a.size)));
        if (aside) {
          const element: TextElement = { id: `vtx-${Math.random().toString(36).slice(2, 9)}`, kind: 'text', x: aside.made.at.x, y: aside.made.at.y, text: aside.made.lines.join('\n'), color: voiceColor(a.color) || activeColor, fontSize: aside.made.fontSize, fontWeight: 'normal', createdAt: Date.now() };
          const undo = putNew([element], true, text);
          remark(element);
          return done(t('Wrote it on the board'), () => { undo(); aside.back(); }, told, element.id);
        }
        const { lines, fontSize } = placed ?? bySide ?? ways[0];
        const at = placed?.at ?? bySide?.at ?? null;
        const element: TextElement = {
          id: `vtx-${Math.random().toString(36).slice(2, 9)}`,
          kind: 'text',
          x: at?.x ?? 120,
          y: at?.y ?? 84,
          text: lines.join('\n'),
          color: voiceColor(a.color) || activeColor,
          fontSize,
          fontWeight: 'normal',
          createdAt: Date.now(),
        };
        const undo = putNew([element], Boolean(at), text);
        wroteAt(element.id, Boolean(at));
        if (at) remark(element);
        return done(t('Wrote it on the board'), undo, at || answer ? told : ON_NEW, element.id);
      }
      case 'write_formula': {
        const latex = (a.latex || '').trim();
        if (!latex) return info(t('Which formula?'), t('Say for example “Lumina, write the formula for kinetic energy”.'));
        const fontSize = 36;
        const element: MathElement = {
          id: `vmath-${Math.random().toString(36).slice(2, 9)}`,
          kind: 'math',
          x: 0,
          y: 0,
          latex,
          label: a.label,
          color: voiceColor(a.color) || activeColor,
          fontSize,
          createdAt: Date.now(),
        };
        const again = result.providerUsed === 'gemini-live' && writtenJustNow(onSlide(), { latex });
        if (again) return done(t('It is already on the board'), undefined, undefined, again.id);
        let size = mathBoxSize(element);
        while (size.w > BOARD_WIDTH - 80 && element.fontSize > 16) {
          element.fontSize -= 2;
          size = mathBoxSize(element);
        }
        // Beside an item: smaller before it goes elsewhere.
        const item = a.near && a.side === 'beside' ? onSlide().find((el) => el.id === a.near) : undefined;
        while (item && element.fontSize > 26 && !nearSpot(onSlide(), item, 'beside', size.w, size.h)) { element.fontSize -= 5; size = mathBoxSize(element); }
        if (item && !nearSpot(onSlide(), item, 'beside', size.w, size.h)) { element.fontSize = fontSize; size = mathBoxSize(element); }
        if (!inRows()) together();
        const row = inRows()?.formulas.get(a);
        if (row?.fontSize) element.fontSize = row.fontSize;
        // Its explanation comes next, at the same side: room for both.
        const mates = item ? planStepsRef.current.filter((s) => s.near === a.near && s !== a) : [], words = mates.length === 1 && mates[0].kind === 'write_on_board' ? mates[0] : undefined;
        const at = row ?? (rowsRef.current?.fresh === a ? null : (item && words?.text ? withItsWords(onSlide(), item, size.w, size.h, words.text, words.size) : null) ?? lineAt(size.w, size.h));
        element.x = at?.x ?? 120;
        element.y = at?.y ?? 84;
        const undo = putNew([element], Boolean(at), a.label || t('Formula'));
        wroteAt(element.id, Boolean(at));
        return done(
          a.label ? t('Wrote the formula: {name}', { name: a.label }) : t('Wrote the formula on the board'),
          undo,
          a.teacherNote ? t('Answer (only you see this): {answer}', { answer: a.teacherNote }) : at ? t('Double-click it to edit.') : ON_NEW,
          element.id
        );
      }
      case 'open_lab': {
        const lab = labById(a.lab || '');
        const was = cardsOf(here).map((k) => k.widget), wrote = currentPage.elements;
        // Open on this slide already, and no second one asked for: a copy would only cover it.
        const open = was.find((w) => labIdOf(w.widgetKind) === lab?.id);
        // The studio is as many experiments as it has simulations: another one of them is not open yet.
        const other = Boolean(a.simulation && open && roomStateRef.current?.artifactSyncStates?.[open.artifactId]?.spec !== a.simulation);
        if (lab && open && !other && !saysBeside(result.heard || '') && !/ακ[οό]μα|δε[υύ]τερ|[αά]λλο|ξαν[αά]|αντ[ιί]γραφο|δ[υύ]ο|\b(?:another|second|again|copy|two|new)\b/iu.test(result.heard || '')) {
          lastTouchedRef.current = { id: open.id, at: Date.now() };
          const there = t('This experiment is open already: {name}', { name: labTitle(lab) }), details = a.details?.trim();
          if (!details) return done(there, undefined, t('Say “another one next to it” for a second one.'));
          return void setUpLab(open.id, details).then(({ set, missed }) => done(set.length ? `${labTitle(lab)}: ${set.join(', ')}` : there, undefined, missed.length ? t('Not set: {what}. Change it with its sliders, or say it again.', { what: missed.join(' ') }) : undefined));
        }
        const widget = lab && openLab(lab.id, a.simulation ? { spec: a.simulation } : undefined, saysBeside(result.heard || ''));
        if (!lab || !widget) return info(t('Which experiment?'), t('Say for example “Lumina, open the collisions experiment”.'));
        const away = takeBack(widget);
        // What made room for it goes back where it was.
        const undo = () => {
          away();
          if (widget.pageId !== here || !saysBeside(result.heard || '')) return;
          was.forEach(({ id: cardId, x, y, width, height }) => send({ type: 'widget:update', widgetId: cardId, patch: { x, y, width, height } }));
          const left = roomStateRef.current?.pages.find((p) => p.id === here)?.elements ?? [];
          wrote.filter((el) => left.some((l) => l.id === el.id)).forEach((element) => send({ type: 'board:element_add', pageId: here, element }));
        };
        lastTouchedRef.current = { id: widget.id, at: Date.now() };
        // One is on the board now: the card that offers another one goes.
        setOverheardOffer((o) => (o?.id.endsWith('-lab') ? null : o));
        const opened = t('Opened the experiment: {name}', { name: (a.simulation && a.label) || labTitle(lab) });
        const details = a.details?.trim();
        if (!details) return done(opened, undo, t('The class sees your settings as you change them.'));
        // «… με γωνία 30 μοίρες και μάζα 2 κιλά»: set as soon as it is open, and told honestly.
        return void setUpLab(widget.id, details).then(({ set, missed: left }) => {
          // The unit's own name, added by the AI and never said, is nothing the teacher misses.
          const missed = onlyNamesUnit(details, result.heard || '') ? [] : left;
          done(
            set.length ? `${opened} (${set.join(', ')})` : opened,
            undo,
            missed.length ? t('Not set: {what}. Change it with its sliders, or say it again.', { what: missed.join(' ') }) : t('The class sees your settings as you change them.')
          );
        });
      }
      case 'open_book': {
        const cards = (roomStateRef.current?.pinnedWidgets || []).filter((w) => w.pageId === here && bookKeyOf(w.widgetKind));
        if (a.part === 'close') {
          if (!cards.length) return info(t('No page of the book is open on this slide'));
          return done(t('Put the book away'), removeCards(cards));
        }
        if (a.choices?.length) {
          setBookAsk({ id, heard: result.heard, action: a, at: Date.now() });
          return info(`${t('Which one do you mean?')} ${a.choices.map((c) => c.label).join(' / ')}`);
        }
        if (!a.book) return info(t('Which part of the book? Say the class and the topic.'));
        const { book } = a;
        setBookAsk(null);
        const undos: Array<() => void> = [];
        const was = roomStateRef.current?.lesson ?? null;
        if (was?.url !== book.lesson.url || was?.section !== book.lesson.section || was?.chapter !== book.lesson.chapter) {
          send({ type: 'room:set_lesson', lesson: book.lesson });
          undos.push(() => send({ type: 'room:set_lesson', lesson: was }));
        }
        const before = new Set(pageIds);
        const undoAll = () => [...undos].reverse().forEach((u) => u());
        /** A slide of its own for what has no room here. */
        const newSlide = (elements: BoardElement[]) => {
          const page = { id: `page-${Math.random().toString(36).slice(2, 9)}`, title: book.title.slice(0, 48), background: currentPage.background, elements, createdAt: Date.now() };
          createSnapshot(currentPage.title, true);
          send({ type: 'board:smart_slides_add', pages: [page] });
          undos.push(undoNewSlides(before, here));
          return page.id;
        };
        const taken = onSlide();
        if (a.part === 'notes') {
          if (!a.notes) return info(t('Notes about what?'));
          const ink = voiceColor(a.color) || activeColor;
          // Next to its page, also when the teacher moved to another slide while they were written.
          const card = (roomStateRef.current?.pinnedWidgets || []).filter((w) => bookKeyOf(w.widgetKind) === book.key).sort((x, y) => Number(y.pageId === here) - Number(x.pageId === here))[0];
          const elsewhere = card && card.pageId !== here ? roomStateRef.current?.pages.find((p) => p.id === card.pageId) : undefined;
          const there = elsewhere ? [...elsewhere.elements, ...cardsOnSlide(roomStateRef.current?.pinnedWidgets, elsewhere.id)] : taken;
          const fresh = newNotes(a.notes.blocks, there);
          const notes = { title: a.notes.title, blocks: fresh.length ? fresh : a.notes.blocks };
          const placed = (card && composeNotes(notes, there, ink, 760)) || composeNotes(notes, there, ink);
          if (placed && elsewhere) {
            placed.forEach((element) => send({ type: 'board:element_add', pageId: elsewhere.id, element }));
            undos.push(() => placed.forEach((el) => send({ type: 'board:element_delete', pageId: elsewhere.id, elementId: el.id })));
          } else if (placed) undos.push(putNew(placed, true, ''));
          else newSlide(composeNotes(notes, [], ink) ?? composeNotes({ ...notes, blocks: notes.blocks.slice(0, 14) }, [], ink) ?? []);
          if (!card) offerLab(book);
          return done(t('Wrote notes on the unit: {name}', { name: book.label }), undoAll, [placed ? '' : ON_NEW, t('The notes are Lumina’s own words, not the book’s. Read them before the class copies them.')].filter(Boolean).join(' '));
        }
        const wantsNotes = a.part === 'both';
        const open = cards[cards.length - 1];
        const full = findOpenSpot(taken, BOOK_SIZE.width, BOOK_SIZE.height);
        const small = full ? null : findOpenSpot(taken, 620, 640);
        let onNew = false;
        if (open && !(wantsNotes && taken.length > cards.length)) {
          // The book is already open here: it turns to the new page, where it stands.
          send({ type: 'widget:pin', widget: { ...open, widgetKind: `book:${book.key}` } });
          undos.push(() => send({ type: 'widget:pin', widget: open }));
        } else {
          onNew = taken.length > 0 && (wantsNotes || !(full || small));
          const draft = bookWidget(book.key, here, onNew || !taken.length ? undefined : full ?? { ...small!, width: 620, height: 640 });
          const widget = { ...draft, pageId: onNew ? newSlide([]) : here };
          send({ type: 'widget:pin', widget });
          undos.push(() => send({ type: 'widget:unpin', widgetId: widget.id }));
        }
        // The page is up at once; its notes are written beside it while the class looks at it.
        if (wantsNotes) askBook({ key: book.key, part: 'notes', length: a.length === 'short' ? 'short' : undefined, about: book.about }, t('Notes on this'));
        offerLab(book);
        return done(
          a.part === 'exercises' ? t('Brought the exercises of the book: {name}', { name: book.label }) : t('Brought the page of the book: {name}', { name: book.label }),
          undoAll,
          [onNew ? ON_NEW : '', book.exercisesAtEnd ? t('Its exercises are at the end of the chapter.') : '', wantsNotes ? t('I am writing the notes beside it.') : ''].filter(Boolean).join(' ') || undefined
        );
      }
      case 'study_function': {
        const state = studySettings(a);
        const name = (a.expr || '').replace(/\*/g, '·');
        // A studio already on this slide takes the new question, instead of a second one on top of it.
        const open = (roomStateRef.current?.pinnedWidgets || []).filter((w) => w.pageId === here && labIdOf(w.widgetKind) === 'maths-studio').at(-1);
        const before = open && roomStateRef.current?.artifactSyncStates[open.artifactId];
        const widget = open ?? openLab('maths-studio', state);
        if (!widget) return info(t('Which experiment?'));
        if (open) send({ type: 'ai:sync_state', artifactId: open.artifactId, state });
        return done(
          t('In the maths studio: {name}', { name }),
          () => (open ? send({ type: 'ai:sync_state', artifactId: open.artifactId, state: { ...STUDY_START, ...before } }) : takeBack(widget)()),
          t('Worked out exactly, step by step. Where it is not sure, it says so.')
        );
      }
      case 'build_simulation': {
        if (!a.simulation) return info(t('What should I simulate?'), t('Say for example “Lumina, build a simulation of a ball falling in oil”.'));
        const widget = openLab('studio', { spec: a.simulation, ai: true });
        if (!widget) return info(t('Couldn’t build the simulation.'));
        return done(
          t('Built the simulation: {name}', { name: a.label || '' }),
          takeBack(widget),
          t('Units and numbers are checked. Read its formulas before you rely on it.')
        );
      }
      case 'plot': {
        const target = a.fresh || sketchOpen ? null : graphFor(onSlide(), pointedAt);
        const color = voiceColor(a.color);
        const plotted = applyPlot(target?.spec ?? null, plotChange(a, color), lang);
        const asked = [a.functions?.length, a.points?.length, a.at, a.derivative, a.area, a.find?.length, a.remove?.length, a.xMin, a.xMax, a.yMin, a.yMax].some((v) => v !== undefined && v !== false && v !== 0);
        const why = plotted.trouble.map((x) => `${richTextToUnicode(x.what)}: ${t(x.why)}`).join(' ');
        const changed = JSON.stringify(plotted.spec) !== JSON.stringify(target?.spec ?? null);
        if (asked && plotted.trouble.length && !plotted.added.length && !plotted.removed) return info(t('I could not plot that'), why);
        // «x^2-5x+6» as the class writes it: x²-5x+6.
        const written = (x: string) => richTextToUnicode(/\^/.test(x) && !/[$\\]/.test(x) ? `$${tex(x)}$` : x);
        const names = plotted.added.map(written).join(', ');
        const title = names ? (target ? t('On the graph: {what}', { what: names }) : t('Plotted {what}', { what: names })) : plotted.removed ? t('Took it off the graph') : asked ? t('Changed the graph') : t('Drew the axes');
        if (target && asked) {
          if (!changed) return done(t('It is already on the graph'), undefined, why || undefined, target.id);
          const next = redrawn(target, plotted.spec, lang);
          send({ type: 'board:element_add', pageId: here, element: next });
          return done(title, () => send({ type: 'board:element_add', pageId: here, element: target }), why || undefined, target.id);
        }
        const layout = layoutDiagram(plotted.spec, { lang });
        // With the sketch open, Lumina draws there as editable parts.
        if (sketchOpen && sketchPanelRef.current?.insertDiagram(layout)) {
          return done(t('Drew it in the sketch: {name}', { name: names || t('Drawing') }), undefined, why || t('Press Ctrl+Z in the sketch to remove it.'));
        }
        const { element, undo, fits } = putDrawing(plotted.spec, layout, a.functions?.map(written).join(', '));
        return done(title, undo, [why, fits ? '' : ON_NEW].filter(Boolean).join(' ') || undefined, element.id);
      }
      case 'write_notes': {
        if (!a.notes) return info(t('Notes about what?'), t('Say for example “Lumina, write notes about derivatives”.'));
        const taken = onSlide();
        const blocks = newNotes(a.notes.blocks, taken);
        const notes = { title: a.notes.title, blocks: blocks.length && !a.notes.from ? blocks : a.notes.blocks };
        const wrote = a.notes.from ? t('Wrote it: {name}', { name: notes.title }) : t('Wrote notes: {name}', { name: notes.title });
        const care = a.notes.from === 'ai' ? t('Written by AI. Check it before the class copies it.') : a.notes.from ? t('From the experiment’s own exercises. The app worked out the answer.') : t('Written by AI. Read them before the class copies them.');
        const ink = voiceColor(a.color) || activeColor;
        // The drawing they go with comes next: one column at the left leaves it the rest of the slide.
        const beside = drawingToCome(planStepsRef.current, a), own = beside ? columnNotes(notes, [], ink) : null;
        const about = beside || !(a.notes.from || besideOrAboutIt(result.heard || '')) ? [] : cardsOf(here).map((k) => k.widget);
        // Something about it is there already: under that, in line with it, before any loose place of the slide.
        if (about.length === 1 && (currentPage.elements.length || a.notes.from)) {
          for (const [width, largest] of [[640, 24], [640, 20], [540, 20], [460, 20], [460, 18], [720, 20], [720, 18], [720, 16]]) {
            const more = columnNotes(notes, [], ink, width, largest), box = more && around(more, getElementBounds), room = box && byTheCard(box.w, box.h);
            if (!more || !box || !room) continue;
            const undo = putNew(more.map((el) => translateElement(el, room.x - box.x, room.y - box.y)), true, notes.title);
            return done(wrote, undo, care);
          }
        }
        // An exercise that has no room beside its experiment is read whole on the next slide, not half behind the panel.
        const placed = a.notes.from && about.length === 1 ? null : (own && columnNotes(notes, taken, ink)) ?? (own ? null : composeNotes(notes, taken, ink));
        const aside = placed || beside ? null : besideDrawing((there) => columnNotes(notes, there, ink));
        // «… δίπλα στο πείραμα»: the card gives them the left of the slide.
        const cards = placed || aside || a.notes.from ? [] : about;
        const column = cards.length === 1 && !currentPage.elements.length ? columnNotes(notes, [], ink) : null, shared = column && sharedSpace(cards, column, getElementBounds);
        if (column && shared) {
          const { id: cardId, x, y, width, height } = cards[0];
          movedWith.push(cardId);
          send({ type: 'widget:update', widgetId: cardId, patch: shared.cards[0].box });
          const undo = putNew(shared.moved.length ? shared.moved : column, true, notes.title);
          return done(wrote, () => { undo(); send({ type: 'widget:update', widgetId: cardId, patch: { x, y, width, height } }); }, care);
        }
        if (aside) {
          const undo = putNew(aside.made, true, notes.title);
          return done(wrote, () => { undo(); aside.back(); }, care);
        }
        const elements = placed ?? own ?? composeNotes(notes, [], ink) ?? composeNotes({ ...notes, blocks: notes.blocks.slice(0, 14) }, [], ink) ?? [];
        if (!elements.length) return info(t('Notes about what?'));
        const undo = putNew(elements, Boolean(placed), notes.title);
        return done(wrote, undo, placed ? care : `${ON_NEW} ${care}`);
      }
      case 'visualise':
      case 'organise':
      case 'draw_diagram': {
        if (!a.diagram) return info(t('What should I draw?'), t('Say for example “Lumina, draw the forces on a box on an incline”.'));
        const { spec, layout } = a.diagram;
        // With the sketch open, Lumina draws there as editable parts.
        if (sketchOpen && sketchPanelRef.current?.insertDiagram(layout)) {
          return done(
            spec.title ? t('Drew it in the sketch: {name}', { name: richTextToUnicode(spec.title) }) : t('Drew it in the sketch'),
            undefined,
            t('Press Ctrl+Z in the sketch to remove it.')
          );
        }
        const old = a.elementId ? onSlide().find((el): el is DiagramElement => el.kind === 'diagram' && el.id === a.elementId) : undefined;
        const name = spec.title ? richTextToUnicode(spec.title) : '';
        if (old) {
          send({ type: 'board:element_add', pageId: here, element: redrawn(old, spec, lang, a.text) });
          return done(name ? t('Changed the drawing: {name}', { name }) : t('Changed the drawing'), () => send({ type: 'board:element_add', pageId: here, element: old }), undefined, old.id);
        }
        const { element, undo, fits } = putDrawing(spec, layout, a.text);
        return done(name ? t('Drew it: {name}', { name }) : t('Drew the diagram on the board'), undo, fits ? (isOrganised(spec) ? t('Double-click it to change what it says.') : t('Double-click it to change it in words.')) : ON_NEW, element.id);
      }
      case 'make_quiz': {
        const count = a.questionCount || teacherPrefs?.quizLength || 5;
        const delivery: QuizDelivery = a.delivery || quizDelivery;
        // A topic the teacher names, or the lesson's chapter, is enough before anything was taught.
        const hasMaterial =
          Boolean(a.topic || roomState.lesson) ||
          (roomState.liveNotes?.doc.sections.length || 0) > 0 ||
          roomState.transcript.some((seg) => seg.speaker === 'teacher') ||
          currentPage.elements.some((el) => el.kind === 'text');
        if (!hasMaterial) {
          return info(t('Nothing to test yet'), t('Teach for a bit first. Lumina builds the test from what you said.'));
        }
        const about = a.topic || '';
        const start = () => {
          patchVoiceToast(id, {
            status: 'thinking',
            title: tr('Writing a {count}-question quick test{about}…', { count, about }),
            detail: delivery === 'devices' ? t('It goes to students’ devices when ready.') : t('It opens on your screen when ready.'),
          });
          send({ type: 'live:quick_test', id, topic: a.topic, questionCount: count, delivery });
          voiceTimersRef.current.set(
            id,
            window.setTimeout(() => {
              const t = voiceToastsRef.current.find((x) => x.id === id);
              if (t?.status === 'thinking') patchVoiceToast(id, { status: 'error', title: tr('The quick test took too long'), detail: tr('Try again in a moment.') });
            }, 45000)
          );
        };
        if (delivery === 'devices') {
          return sendingToStudents(
            about
              ? t('Send a {count}-question quick test on “{topic}” to students’ devices?', { count, topic: about })
              : t('Send a {count}-question quick test to students’ devices?', { count }),
            t('Send'),
            start
          );
        }
        return start();
      }
      case 'reveal_answers': {
        const quiz =
          (openedArtifact?.kind === 'quiz' ? openedArtifact : null) ||
          roomState.artifacts.find((art) => art.kind === 'quiz' && art.id === roomState.activeArtifactId) ||
          null;
        if (!quiz || quiz.kind !== 'quiz') return info(t('No quiz is open'), t('Open a quiz first, or say “Lumina, quick test”.'));
        const show = a.show !== false;
        if (quiz.revealed === show) return info(show ? t('The answers are already showing') : t('The answers are already hidden'));
        send({ type: 'quiz:reveal', artifactId: quiz.id, revealed: show });
        return done(show ? t('Showing the answers') : t('Hid the answers'), () =>
          send({ type: 'quiz:reveal', artifactId: quiz.id, revealed: !show })
        );
      }
      case 'group_stickies': {
        const stickies = currentPage.elements.filter((el) => el.kind === 'text' && el.boxColor).length;
        if (stickies < 2) return info(t('Not enough sticky notes on this slide'), t('Group needs at least 2 sticky notes.'));
        openStickyGrouping();
        return done(t('Grouping {n} sticky notes', { n: stickies }), () => setClusterPageId(null));
      }
      case 'lesson_handout': {
        setShowHandout(true);
        return done(t('Opened the lesson handout'), () => setShowHandout(false));
      }
      case 'start_timer': {
        const sec = a.seconds || 60;
        const prev = roomState.classTimer;
        const label = lengthWords(sec);
        send({ type: 'timer:set', label: t('{label} timer', { label }), durationSeconds: sec, autoStart: true });
        return done(t('Started a {label} timer', { label }), () => (prev ? timerBack(prev) : send({ type: 'timer:clear' })));
      }
      case 'adjust_timer': {
        const sec = a.seconds || 0, prev = roomState.classTimer;
        if (!prev) return info(t('No timer is running'));
        if (!sec) return info(t('How much time should I add?'));
        send({ type: 'timer:adjust', seconds: sec });
        const label = lengthWords(Math.abs(sec));
        return done(sec > 0 ? t('Added {label}', { label }) : t('Took off {label}', { label }), () => {
          // Paused or started meanwhile: that stays, only the time is taken back.
          if (roomStateRef.current?.classTimer?.running === prev.running) timerBack(prev);
          else send({ type: 'timer:adjust', seconds: -sec, exact: true });
        }, prev.running ? undefined : t('The timer is still paused.'));
      }
      case 'stop_timer': {
        const prev = roomState.classTimer;
        if (!prev) return info(t('No timer is running'));
        send({ type: 'timer:clear' });
        return done(t('Stopped the timer'), () => timerBack(prev));
      }
      case 'scoreboard': {
        const old = roomState.scoreboard, lang = getLang();
        const back = () => send({ type: 'score:set', teams: old?.teams ?? null });
        if (a.scoreAct === 'stop' || a.scoreAct === 'reset') {
          if (!old) return info(t('There is no scoreboard'));
          send({ type: 'score:set', teams: a.scoreAct === 'stop' ? null : old.teams.map((x) => ({ ...x, points: 0 })) });
          return done(a.scoreAct === 'stop' ? t('Closed the scoreboard') : t('All points are zero'), back, a.scoreAct === 'stop' ? old.teams.map((x) => `${x.name} ${x.points}`).join(' · ') : undefined);
        }
        if (a.scoreAct === 'join' || a.scoreAct === 'leave' || a.scoreAct === 'rename') {
          if (!old) return info(t('There is no scoreboard'));
          const at = a.scoreAct === 'join' ? -1 : teamSaid(old.teams, a.team || ''), name = a.teams?.[0]?.trim();
          if (a.scoreAct !== 'join' && at < 0) return info(t('Which team?'), old.teams.map((x) => x.name).join(', '));
          if (a.scoreAct === 'rename' && !name) return info(t('What should the team be called?'));
          if (a.scoreAct === 'leave' && old.teams.length <= 2) return info(t('A scoreboard needs at least two teams'));
          const teams = a.scoreAct === 'join' ? oneMoreTeam(old.teams, name, lang) : a.scoreAct === 'leave' ? old.teams.filter((_, i) => i !== at) : old.teams.map((x, i) => (i === at ? { ...x, name: name! } : x));
          if (!teams) return info(t('The scoreboard is full'), t('Up to {n} teams', { n: MOST_TEAMS }));
          send({ type: 'score:set', teams });
          return done(a.scoreAct === 'join' ? t('Added {team}', { team: teams[teams.length - 1].name }) : a.scoreAct === 'leave' ? t('{team} left the scoreboard', { team: old.teams[at].name }) : t('{team} is now called {name}', { team: old.teams[at].name, name: name! }), back);
        }
        if (a.scoreAct === 'add' && old && a.teams?.length && a.scores?.length === a.teams.length) {
          const given = a.teams.map((x, i) => ({ at: teamSaid(old.teams, x), points: a.scores![i] }));
          if (given.some((g) => g.at < 0)) return info(t('Which team?'), old.teams.map((x) => x.name).join(', '));
          given.forEach((g) => send({ type: 'score:add', team: g.at, points: g.points }));
          return done(given.map((g) => t('{team}: {points}', { team: old.teams[g.at].name, points: String(old.teams[g.at].points + g.points).replace('-', '−') })).join(' · '), () => given.forEach((g) => send({ type: 'score:add', team: g.at, points: -g.points })), given.map((g) => `${g.points > 0 ? '+' : '−'}${Math.abs(g.points)}`).join(' · '));
        }
        if (a.scoreAct === 'add') {
          const teams = old?.teams ?? newTeams(2, undefined, lang), at = teamSaid(teams, a.team || ''), points = a.score || 1;
          if (at < 0) return info(t('Which team?'), teams.map((x) => x.name).join(', '));
          if (old) send({ type: 'score:add', team: at, points });
          else send({ type: 'score:set', teams: teams.map((x, i) => (i === at ? { ...x, points } : x)) });
          return done(t('{team}: {points}', { team: teams[at].name, points: String(teams[at].points + points).replace('-', '−') }), () => (old ? send({ type: 'score:add', team: at, points: -points }) : back()), `${points > 0 ? '+' : '−'}${Math.abs(points)}`);
        }
        const teams = newTeams(a.count ?? roomState.groups?.groups.length ?? 2, a.teams, lang);
        if (old && old.teams.some((x) => x.points) && !a.teams && !a.count) return info(t('The scoreboard is already open'), old.teams.map((x) => `${x.name} ${x.points}`).join(' · '));
        send({ type: 'score:set', teams });
        return done(t('Started a scoreboard'), back, teams.map((x) => x.name).join(', '));
      }
      case 'spotlight_student': {
        const match = findMiniBoardStudent(a.studentName || '');
        if (!match) {
          const names = Object.values(roomState.miniBoards).map((mb) => mb.studentName).filter(Boolean);
          return info(
            t('No mini-board from “{name}”', { name: a.studentName || '' }),
            names.length ? t('Mini-boards: {names}', { names: names.slice(0, 6).join(', ') }) : t('Open Mini-boards so students can send their work.')
          );
        }
        return sendingToStudents(t('Show {name}’s work to the whole class?', { name: match.name }), t('Show'), () => {
          const before = new Set(roomStateRef.current?.pages.map((p) => p.id) || pageIds);
          createSnapshot(currentPage.title, true);
          send({ type: 'miniboard:spotlight', studentClientId: match.clientId, anonymous: false });
          done(t('Showing {name}’s work', { name: match.name }), undoNewSlides(before, here));
        });
      }
      case 'share_with_class': {
        if (!openedArtifact) return info(t('Nothing open to share'), t('Open a quiz or handout first, then say “share this”.'));
        const art = openedArtifact;
        const prevActive = roomState.activeArtifactId;
        return sendingToStudents(t('Send “{title}” to every student?', { title: art.title }), t('Send'), () => {
          send({ type: 'ai:focus_artifact', artifactId: art.id });
          done(t('Sent “{title}” to students', { title: art.title }), () => send({ type: 'ai:focus_artifact', artifactId: prevActive || null }));
        });
      }
      case 'show_notes': {
        const first = roomState.liveNotes?.pageIds.find((pid) => pageIds.includes(pid));
        if (!first) return info(t('No notes slide yet'), t('Notes appear once Lumina hears some teaching.'));
        return goTo(first, t('Showing the live notes'));
      }
      case 'close': {
        if (openedArtifactId) {
          const reopen = openedArtifactId;
          setOpenedArtifactId(null);
          return done(t('Closed it'), () => setOpenedArtifactId(reopen));
        }
        if (showHandout) {
          setShowHandout(false);
          return done(t('Closed the handout'), () => setShowHandout(true));
        }
        if (clusterPageId) {
          const reopen = clusterPageId;
          setClusterPageId(null);
          return done(t('Closed sticky grouping'), () => setClusterPageId(reopen));
        }
        return info(t('Nothing is open'));
      }
      case 'undo': {
        // «Αναίρεση» while Lumina waits for a yes: the question is what is taken back, not the action before it.
        const asked = [...voiceToastsRef.current].reverse().find((x) => x.status === 'confirm' && !x.overheard && x.id !== id);
        if (asked && (a.count ?? 1) <= 1) {
          cancelVoiceToast(asked.id);
          return done(asked.cancelNote || t('Cancelled. Nothing was sent.'));
        }
        if ((a.count ?? 1) > 1) {
          // Several steps: the slide's own history, which holds Lumina's changes and the teacher's alike.
          let back = 0;
          while (back < a.count! && historyRef.current.canUndo(currentPage?.id ?? '') && undoBoard()) back += 1;
          if (!back) return info(t('There is nothing to take back on this slide'));
          lastVoiceUndoIdRef.current = null;
          return done(tn(back, 'Took back {n} step', 'Took back {n} steps'));
        }
        const lastId = lastVoiceUndoIdRef.current;
        const undo = lastId ? voiceUndoRef.current.get(lastId) : undefined;
        if (lastId && undo) {
          historyRef.current.undoing();
          undo();
          voiceUndoRef.current.delete(lastId);
          lastVoiceUndoIdRef.current = null;
          const what = voiceToastsRef.current.find((t) => t.id === lastId)?.title;
          if (what) patchVoiceToast(lastId, { status: 'info', title: tr('Undone: {what}', { what }), canUndo: false });
          return done(what ? t('Undid “{what}”', { what }) : t('Undid the last voice action'));
        }
        return undoBoard() ? done(t('Undid the last change on this slide')) : info(t('There is nothing to take back on this slide'));
      }
      case 'redo':
        return redoBoard() ? done(t('Did it again'), () => void undoBoard()) : info(t('There is nothing to do again on this slide'));
      case 'split_board': {
        const { lines, titles } = splitParts(a.how, a.count || (a.how === 'grid' ? 4 : a.columns?.length || 2), a.columns ?? [], onSlide().map(getElementBounds), '#334155');
        const added: BoardElement[] = [...lines, ...titles];
        added.forEach((element) => send({ type: 'board:element_add', pageId: here, element }));
        return done(t('Divided the slide'), () => added.forEach((el) => send({ type: 'board:element_delete', pageId: here, elementId: el.id })), t('Say “write on the left …” to fill a part.'));
      }
      case 'arrange': {
        const all = onSlide();
        if (a.how === 'side_by_side') {
          const wanted = cardsOf(here).map((k) => k.widget).filter((w) => !a.elementIds?.length || a.elementIds.includes(w.id));
          if (!wanted.length) return info(t('It takes at least two items to line up'));
          const written = currentPage.elements, laid = sharedSpace(wanted, written, getElementBounds);
          if (wanted.length + (written.length ? 1 : 0) < 2) return info(t('It takes at least two items to line up'));
          if (!laid) return info(t('They do not all fit side by side'), t('Close one of them, or say “Lumina, put it on a new slide”.'));
          const boxes = wanted.map(({ id: cardId, x, y, width, height }) => ({ id: cardId, patch: { x, y, width, height } }));
          historyRef.current.batch([...laid.moved, ...wanted].map((x) => x.id));
          laid.moved.forEach(put);
          laid.cards.forEach((c) => send({ type: 'widget:update', widgetId: c.id, patch: c.box }));
          return done(t('Side by side: {names}', { names: wanted.map(nameOf).join(', ') }), () => {
            written.filter((el) => laid.moved.some((m) => m.id === el.id)).forEach(put);
            boxes.forEach((b) => send({ type: 'widget:update', widgetId: b.id, patch: b.patch }));
          });
        }
        const picked = a.elementIds?.length ? a.elementIds : canvasHandleRef.current?.getSelectedIds?.() ?? [];
        const some = all.filter((el) => (picked.length > 1 ? picked.includes(el.id) : el.kind !== 'stroke' && !isCover(el) && !cardOf(el.id)));
        const moved = arrangeItems(some, all, a.how as ArrangeHow, getElementBounds);
        if (some.length < 2) return info(t('It takes at least two items to line up'));
        if (!moved.length) return info(t('They are lined up already'));
        const before = all.filter((el) => moved.some((m) => m.id === el.id));
        historyRef.current.batch(moved.map((el) => el.id));
        moved.forEach(put);
        return done(t('Lined them up'), () => before.forEach(put));
      }
      case 'instrument': {
        const kind = a.tool as InstrumentKind;
        const was = instrument && lentRef.current?.it === instrument ? lentRef.current.before : instrument;
        const back = () => setInstrument(was);
        const name = kind === 'ruler' ? t('Ruler') : kind === 'compass' ? t('Compass') : t('Protractor');
        if (a.show === false) {
          if (!was) return info(t('There is no instrument on the board'));
          setInstrument(null);
          return done(t('Put away: {name}', { name: was.kind === 'ruler' ? t('Ruler') : was.kind === 'compass' ? t('Compass') : t('Protractor') }), back);
        }
        const el = a.elementId ? findElement(a.elementId) : undefined;
        if (a.elementId && !el) return info(t('That item is no longer on the slide'));
        let next = was?.kind === kind
          ? withSettings(was, { angle: a.degrees, size: a.units })
          : newInstrument(kind, center, { angle: a.degrees, size: a.units });
        let length: number | undefined;
        if (el) ({ it: next, length } = laidOn(next, el, getElementBounds(el)));
        if (el && a.degrees !== undefined && kind === 'protractor') next = withSettings(next, { angle: a.degrees });
        const num = (n: number) => String(n).replace('.', getLang() === 'en' ? '.' : ',');
        const ink = { color: voiceColor(a.color) || activeColor, width: Math.max(3, strokeWidth) };
        // One that lies on the slide draws where it lies; a new one, where there is room.
        const lent = Boolean(a.draw) && was?.kind !== kind;
        const drawn = !a.draw ? null : lent && !el ? drawnApart(next, ink, onSlide()) : { it: next, made: drawnWith(next, ink) };
        if (drawn) next = drawn.it;
        const shown = next;
        setInstrument(shown);
        if (drawn) {
          // Taken out only to draw this: it goes away by itself, unless the teacher has taken hold of it.
          if (lent) {
            lentRef.current = { it: shown, before: was };
            window.setTimeout(() => setInstrument((now) => (now === shown ? was : now)), INSTRUMENT_SHOWN_MS);
          }
          const { made } = drawn;
          historyRef.current.batch(made.map((x) => x.id));
          made.forEach((element) => send({ type: 'board:element_add', pageId: here, element }));
          const what = kind === 'compass' ? t('Circle with radius {n}', { n: num(next.size) }) : kind === 'ruler' ? t('Line with length {n}', { n: num(next.size) }) : t('Angle of {n}°', { n: next.arm });
          return done(what, () => {
            made.forEach((x) => send({ type: 'board:element_delete', pageId: here, elementId: x.id }));
            back();
          }, kind === 'protractor' ? undefined : t('One unit is one square of the grid.'), made[0].id);
        }
        if (length !== undefined) return done(t('It is {n} long', { n: num(length) }), back, t('One unit is one square of the grid.'));
        return done(name, back, kind === 'ruler' ? t('Draw along its edge with the pen for a straight line.') : t('Drag its handle, then press Draw.'));
      }
      case 'clear_board': {
        const kept = currentPage.elements, cards = cardsOf(here).map((k) => k.widget);
        if (!kept.length && !cards.length) return info(t('The board is already empty'));
        if (a.elementIds) {
          const named = new Set(a.elementIds);
          const [going, shut] = [kept, cards].map((list) => (list as Array<{ id: string }>).filter((x) => named.has(x.id) === Boolean(a.only))) as [BoardElement[], PinnedWidget[]];
          const n = going.length + shut.length;
          if (!n) return info(t('Nothing to change'));
          const remove = () => {
            createSnapshot(`${currentPage.title} • Pre-clear`, true);
            historyRef.current.batch([...going, ...shut].map((x) => x.id));
            going.forEach((el) => send({ type: 'board:element_delete', pageId: here, elementId: el.id }));
            const back = shut.length ? removeCards(shut) : () => undefined;
            done(going.length ? tn(n, 'Removed {n} item', 'Removed {n} items') : t('Closed: {name}', { name: shut.map(nameOf).join(', ') }), () => {
              going.forEach((element) => send({ type: 'board:element_add', pageId: here, element }));
              back();
            });
          };
          // Closing cards takes no writing with it, and undo brings them back as they were.
          return going.length ? askFirst(tn(n, 'Remove {n} item from this slide?', 'Remove {n} items from this slide?'), t('Remove'), remove, here) : remove();
        }
        const open = cards.map((w) => (getLang() === 'el' ? `«${nameOf(w)}»` : `“${nameOf(w)}”`)).join(', ');
        return askFirst(open ? t('Clear everything on this slide, with {names}?', { names: open }) : t('Clear everything on this slide?'), t('Clear'), () => clearSlide((undo) => done(t('Cleared the board'), undo, open ? t('Also closed: {names}', { names: open }) : undefined)), here);
      }
      // ---------- Slides ----------
      case 'rename_slide': {
        const idx = slideAt(a.slideNumber);
        const page = roomState.pages[idx];
        if (!page || !a.title) return info(t('There is no slide {n}', { n: a.slideNumber ?? '' }));
        const old = page.title;
        send({ type: 'board:page_rename', pageId: page.id, title: a.title });
        return done(t('Renamed the slide to “{title}”', { title: a.title }), () => send({ type: 'board:page_rename', pageId: page.id, title: old }));
      }
      case 'move_slide': {
        const from = slideAt(a.slideNumber), page = roomState.pages[from], last = pageIds.length - 1;
        if (!page) return info(t('There is no slide {n}', { n: a.slideNumber ?? '' }));
        const other = a.toSlide === undefined ? -1 : slideAt(a.toSlide);
        if (['before', 'after', 'at'].includes(a.place ?? '') && !roomState.pages[other]) return info(a.toSlide === undefined ? t('Next to which slide?') : t('There is no slide {n}', { n: a.toSlide }));
        if (a.place === 'swap') {
          const with2 = roomState.pages[other];
          if (!with2) return info(a.toSlide === undefined ? t('With which slide?') : t('There is no slide {n}', { n: a.toSlide }));
          if (other === from) return info(t('The slide is already there'), t('Slide {n}: {title}', { n: from + 1, title: page.title }));
          const [low, high, x, y] = from < other ? [from, other, page.id, with2.id] : [other, from, with2.id, page.id];
          const swap = (a1: string, b1: string) => { movePage(a1, high); movePage(b1, low); };
          swap(x, y);
          return done(t('Slides {a} and {b} changed places', { a: low + 1, b: high + 1 }), () => swap(y, x));
        }
        // Its own place empties first: what stands after it moves up by one.
        const beside = other - (from < other ? 1 : 0);
        const to = a.place === 'first' ? 0 : a.place === 'last' ? last : a.place === 'before' ? beside : a.place === 'after' ? (other === from ? from : beside + 1) : a.place === 'at' ? other : a.place === 'earlier' ? from - 1 : a.place === 'later' ? from + 1 : from;
        const where = Math.max(0, Math.min(last, to));
        if (where === from) return info(t('The slide is already there'), t('Slide {n}: {title}', { n: from + 1, title: page.title }));
        movePage(page.id, where);
        return done(t('“{title}” is now slide {n}', { title: page.title, n: where + 1 }), () => movePage(page.id, from));
      }
      case 'delete_slide': {
        const idx = slideAt(a.slideNumber);
        const page = roomState.pages[idx];
        if (!page) return info(t('There is no slide {n}', { n: a.slideNumber ?? '' }));
        if (pageIds.length <= 1) return info(t('A lesson needs at least one slide'));
        return askFirst(t('Delete slide {n} “{title}”?', { n: idx + 1, title: page.title }), t('Delete'), () => {
          const copy = JSON.parse(JSON.stringify(page)) as typeof page, cards = cardsOf(page.id);
          send({ type: 'board:page_delete', pageId: page.id });
          done(t('Deleted slide “{title}”', { title: page.title }), () => {
            send({ type: 'board:smart_slides_add', pages: [copy] });
            movePage(copy.id, idx);
            cards.forEach((k) => putCard(k.widget, k.state));
            if (copy.id !== here) send({ type: 'board:page_switch', pageId: here });
          });
        });
      }
      case 'set_background': {
        if (!a.background) return info(t('Which background?'));
        const prev = currentPage.background;
        if (prev === a.background) return info(t('The slide already has that background'));
        send({ type: 'board:background', pageId: here, background: a.background });
        return done(t('Changed the background'), () => send({ type: 'board:background', pageId: here, background: prev }));
      }
      case 'load_template': {
        if (!a.templateId) return info(t('Which template?'));
        const before = new Set(pageIds);
        send({ type: 'board:load_template', templateId: a.templateId });
        return done(t('Added the template slides'), undoNewSlides(before, here));
      }
      // ---------- Writing and drawing ----------
      case 'add_shape': {
        if (!a.shape) return info(t('Which shape?'));
        const drawnAt = (at: (w: number, h: number) => { x: number; y: number }) => voiceShape({ shape: a.shape!, color: voiceColor(a.color) || activeColor, size: a.size, equal: a.equal, towards: a.towards, at });
        const mine = besideMates(itemSize);
        // «… δίπλα στο πείραμα», «… δίπλα στο τρίγωνο»: at its side, and an experiment gives way.
        let atCard = false;
        const next = (w: number, h: number) => { const at = byNamed(w, h) ?? byTheCard(w, h); atCard = Boolean(at); return at ?? placeAt(w, h); };
        const first = drawnAt(mine ? () => ({ x: mine.x, y: mine.y + overLine(a) }) : next), cards = cardsOnSlide(roomStateRef.current?.pinnedWidgets, here);
        // Experiments fill the slide: behind them nobody would see it.
        const own = !atCard && cards.some((c) => { const [p, q] = [getElementBounds(first), getElementBounds(c)]; return p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h; });
        const shape = own ? drawnAt((w, h) => (a.position ? regionPoint(a.position, w, h) : { x: (BOARD_WIDTH - w) / 2, y: (BOARD_HEIGHT - h) / 2 })) : first;
        const added: BoardElement[] = [shape];
        if (a.label) {
          const fontSize = 26;
          const w = a.label.length * fontSize * 0.56;
          const box = { x: Math.min(shape.x1, shape.x2), y: Math.min(shape.y1, shape.y2), w: Math.abs(shape.x2 - shape.x1), h: Math.abs(shape.y2 - shape.y1) };
          added.push({
            id: `vtx-${Math.random().toString(36).slice(2, 9)}`,
            kind: 'text',
            x: Math.round(box.w ? box.x + box.w / 2 - w / 2 : box.x + 16),
            y: Math.round(box.h ? box.y + box.h / 2 - fontSize * 0.65 : box.y - fontSize * 1.6),
            text: a.label,
            color: shape.color,
            fontSize,
            fontWeight: 'normal',
            createdAt: Date.now(),
          });
        }
        const undo = putNew(added, !own, currentPage.title);
        return done(t('Drew the shape'), undo, own ? ON_NEW : undefined, shape.id);
      }
      case 'add_sticky': {
        const text = (a.text || '').trim();
        if (!text) return info(t('What should the note say?'));
        const paper = paperOf(a);
        // Long words, or a formula among them: broken like the notes a list becomes.
        const wrapped = stickyText(text), size = getElementBounds({ id: '', kind: 'text', x: 0, y: 0, text: wrapped, color: '#000', fontSize: 22, boxColor: paper, createdAt: 0 });
        const at = besideMates(itemSize) ?? byNamed(size.w, size.h) ?? byTheCard(size.w, size.h) ?? placeAt(size.w + 16, size.h + 16);
        const element: TextElement = {
          id: `vstk-${Math.random().toString(36).slice(2, 9)}`,
          kind: 'text',
          x: at.x,
          y: at.y,
          text: wrapped,
          color: STICKY_PAPER[paper].ink,
          fontSize: 22,
          fontWeight: 'normal',
          boxColor: paper,
          createdAt: Date.now(),
        };
        return done(t('Added a sticky note'), putNew([element], true, currentPage.title), text.length > 70 ? `${text.slice(0, 70)}…` : text, element.id);
      }
      case 'edit_element': {
        const el = findElement(a.elementId);
        if (!el) return info(t('That item is no longer on the slide'));
        const card = cardOf(el.id);
        if (card) {
          if (!a.size) return info(t('An open card can be moved, made bigger or smaller, or closed'));
          const box = cardGrown(card, cardSized(card, a.size), onSlide().filter((x) => x.id !== card.id));
          if (box.width === card.width && box.height === card.height) return info(a.size === 'smaller' || a.size === 'small' ? t('It is as small as it can be') : t('It is as big as the slide allows'), labIdOf(card.widgetKind) && a.size !== 'smaller' && a.size !== 'small' ? t('Say “Lumina, put the experiment in full screen”.') : undefined);
          const { x, y, width, height } = card;
          send({ type: 'widget:update', widgetId: card.id, patch: box });
          return done(a.size === 'smaller' || a.size === 'small' ? t('Made it smaller: {name}', { name: nameOf(card) }) : t('Made it bigger: {name}', { name: nameOf(card) }), () => send({ type: 'widget:update', widgetId: card.id, patch: { x, y, width, height } }), undefined, card.id);
        }
        let next: BoardElement = el;
        if (a.latex && next.kind === 'math') {
          next = { ...next, latex: a.latex };
        } else if (a.text) {
          const reworded = retextElement(next, a.text);
          if (!reworded) return info(t('Only text and sticky notes can be reworded'), t('Say “Lumina, delete it” and write it again.'));
          next = reworded;
        }
        if (a.color || a.size) next = restyleElement(next, getElementBounds(next), { color: voiceColor(a.color), size: a.size });
        if (next === el) return info(t('Nothing to change'));
        // Bigger, or in more lines, in a column of lines: those under it make room.
        const longer = Boolean(a.text) && next.kind === 'text' && getElementBounds(next).h > getElementBounds(el).h + 4;
        let down = (a.size || longer) && (next.kind === 'text' || next.kind === 'math') ? pushedDown(el, next, onSlide(), getElementBounds) : null;
        const fits = longer && !down && a.text ? madeToFit(el, next, a.text, onSlide(), getElementBounds) : null;
        if (fits) [next, down] = [fits.next, fits.down];
        if (down) {
          const were = onSlide().filter((x) => down.some((d) => d.id === x.id)), sized = next;
          [...down, sized].forEach(put);
          return done(t('Changed it'), () => [...were, el].forEach(put), undefined, el.id);
        }
        if (a.size || longer) next = resized(el, next, onSlide(), getElementBounds);
        if (next === el) return info(t('It is as big as the slide allows'));
        send({ type: 'board:element_add', pageId: here, element: next });
        return done(t('Changed it'), () => send({ type: 'board:element_add', pageId: here, element: el }), undefined, el.id);
      }
      case 'move_element': {
        const el = findElement(a.elementId);
        const other = a.near ? findElement(a.near) : undefined;
        if (!el || (a.near ? !other : !a.position && !a.nudge)) return info(t('That item is no longer on the slide'));
        // What is written inside a shape goes with it.
        const withAll = (e: BoardElement) => [...withLabel(e, onSlide(), getElementBounds), ...ticksBeside(e, onSlide(), getElementBounds), ...coversOn(e, onSlide())];
        const group = withAll(el), from = getElementBounds(el), rest = onSlide().filter((o) => !group.some((g) => g.id === o.id));
        const carry = (all: BoardElement[], moved: BoardElement) => {
          const [was, now] = [all[0], moved].map(getElementBounds);
          [moved, ...all.slice(1).map((g) => translateElement(g, now.x - was.x, now.y - was.y))].forEach(put);
        };
        if (other && a.swap) {
          const pair = withAll(other), there = getElementBounds(other);
          // Two headings on one line: each takes along the list under it.
          const lists = Math.abs(there.y - from.y) < 30 ? [listUnder(el, onSlide(), getElementBounds), listUnder(other, onSlide(), getElementBounds)] : [[], []];
          if (lists[0].length || lists[1].length) {
            const all = [[...group, ...lists[0]], [...pair, ...lists[1]]].map((c) => [...new Map(c.map((x) => [x.id, x])).values()]);
            all.forEach((c, i) => {
              const dx = (i ? from.x - there.x : there.x - from.x), right = Math.max(...c.map((x) => getElementBounds(x).x + getElementBounds(x).w)) + dx, fit = Math.min(0, BOARD_WIDTH - 16 - right);
              c.forEach((x) => put(translateElement(x, dx + fit, 0)));
            });
            return done(t('They changed places'), () => all.flat().forEach(put), undefined, el.id);
          }
          // One under the other: the lower one ends where it ended, so that a taller one does not lie on the next.
          const above = from.y + from.h <= there.y + 8, below = there.y + there.h <= from.y + 8, stacked = (above || below) && Math.min(from.x + from.w, there.x + there.w) > Math.max(from.x, there.x);
          if (stacked) {
            carry(group, translateElement(el, there.x - from.x, (above ? there.y + there.h - from.h : there.y) - from.y));
            carry(pair, translateElement(other, from.x - there.x, (above ? from.y : from.y + from.h - there.h) - there.y));
            return done(t('They changed places'), () => [...group, ...pair].forEach(put), undefined, el.id);
          }
          const free = rest.filter((o) => !pair.some((g) => g.id === o.id) && !((o.kind === 'shape' || o.kind === 'stroke') && o.markOf && [el.id, other.id].includes(o.markOf.id)));
          const first = clearOf(translateElement(el, there.x - from.x, there.y - from.y), el, free, getElementBounds);
          carry(group, first);
          carry(pair, clearOf(translateElement(other, from.x - there.x, from.y - there.y), other, [...free, first], getElementBounds));
          return done(t('They changed places'), () => [...group, ...pair].forEach(put), undefined, el.id);
        }
        const spot = other ? nearSpot(rest, other, a.side, Math.max(...group.map((g) => getElementBounds(g).x + getElementBounds(g).w)) - from.x, from.h) : a.nudge ? nudged(from, a.nudge, rest.filter((o) => o.kind !== 'stroke').map(getElementBounds)) : undefined;
        if (spot === null) return info(t('There is no room for it there'));
        carry(group, spot ? translateElement(el, spot.x - from.x, spot.y - from.y) : clearOf(moveToRegion(el, from, a.position!), el, rest, getElementBounds));
        return done(t('Moved it'), () => group.forEach(put), undefined, el.id);
      }
      case 'move_to_slide': {
        const el = findElement(a.elementId);
        if (!el) return info(t('That item is no longer on the slide'));
        const card = cardOf(el.id), at = a.slide === 'new' ? -1 : a.slide === 'next' ? currentPageIndex + 1 : a.slide === 'previous' ? currentPageIndex - 1 : slideAt(a.slideNumber);
        // «Στην επόμενη», from the last slide, is a new one.
        const fresh = a.slide === 'new' || (a.slide === 'next' && at >= roomState.pages.length), to = fresh ? undefined : roomState.pages[at];
        if (!fresh && !to) return info(t('There is no such slide'));
        if (to?.id === here) return info(t('It is on this slide already'));
        const group = card ? [] : [...withLabel(el, onSlide(), getElementBounds), ...currentPage.elements.filter((x) => (x.kind === 'shape' || x.kind === 'stroke') && x.markOf?.id === el.id)];
        const box = getElementBounds(el), taken = to ? [...to.elements, ...cardsOnSlide(roomStateRef.current?.pinnedWidgets, to.id)] : [];
        const same = { x: box.x, y: box.y }, open = findOpenSpot(taken, box.w, box.h, same);
        const spot = open && (open.x !== same.x || open.y !== same.y) ? findOpenSpot(taken, box.w, box.h, same, true) ?? open : same;
        const mark = Math.random().toString(36).slice(2, 7), pageId = to?.id ?? `page-${mark}${Date.now().toString(36)}`;
        const named = new Map(group.map((g) => [g.id, `${g.id}-m${mark}`]));
        const there = group.map((g) => {
          const next = { ...translateElement(g, spot.x - box.x, spot.y - box.y), id: named.get(g.id)! } as BoardElement;
          return (next.kind === 'shape' || next.kind === 'stroke') && next.markOf ? ({ ...next, markOf: { ...next.markOf, id: named.get(next.markOf.id) ?? next.markOf.id } } as BoardElement) : next;
        });
        if (fresh) send({ type: 'board:smart_slides_add', pages: [{ id: pageId, title: (card ? nameOf(card) : currentPage.title).slice(0, 48), background: currentPage.background, elements: there, createdAt: Date.now() }] });
        else there.forEach((element) => send({ type: 'board:element_add', pageId, element }));
        const back = a.copy ? () => undefined : card ? removeCards([card]) : () => group.forEach((element) => send({ type: 'board:element_add', pageId: here, element }));
        const kept = card && keepCards([card])[0];
        const placed = card && { ...card, id: `wid-${mark}`, pageId, ...spot, artifactId: a.copy && /^(?:lab|book):/.test(card.artifactId) ? `${card.artifactId}-c${mark}` : card.artifactId };
        if (placed) {
          lastClosedRef.current = [];
          putCard(placed, kept?.state);
        }
        if (!a.copy && !card) group.forEach((g) => send({ type: 'board:element_delete', pageId: here, elementId: g.id }));
        if (!fresh) send({ type: 'board:page_switch', pageId });
        const slideName = to?.title ?? '';
        return done(!to ? (a.copy ? t('Also on a new slide') : t('Moved it to a new slide')) : a.copy ? t('Also on “{title}”', { title: slideName }) : t('Moved it to “{title}”', { title: slideName }), () => {
          if (placed) send({ type: 'widget:unpin', widgetId: placed.id });
          if (fresh) send({ type: 'board:page_delete', pageId });
          else there.forEach((g) => send({ type: 'board:element_delete', pageId, elementId: g.id }));
          back();
          send({ type: 'board:page_switch', pageId: here });
        }, undefined, placed ? placed.id : there[0]?.id);
      }
      case 'delete_element': {
        const el = findElement(a.elementId);
        if (!el) return info(t('That item is no longer on the slide'));
        const card = cardOf(el.id);
        if (card) return done(t('Closed: {name}', { name: nameOf(card) }), removeCards([card]));
        send({ type: 'board:element_delete', pageId: here, elementId: el.id });
        return done(t('Removed it'), () => send({ type: 'board:element_add', pageId: here, element: el }));
      }
      case 'resolve_confusion': {
        const pins = roomState.confusionPins.filter((p) => p.pageId === here && !p.resolved).length;
        if (!pins) return info(t('No confusing spots are marked on this slide'));
        send({ type: 'heatmap:resolve', pageId: here });
        return done(tn(pins, 'Cleared {n} confusing spot', 'Cleared {n} confusing spots'));
      }
      // ---------- Running the class ----------
      case 'create_poll': {
        const question = (a.question || '').trim();
        if (!question) return info(t('What should the poll ask?'));
        const options = a.options && a.options.length >= 2 ? a.options : [t('Yes'), t('No')];
        return sendingToStudents(t('Ask the class: “{question}”?', { question }), t('Ask'), () => {
          send({ type: 'poll:create', question, options });
          done(t('Started the poll'), () => {
            const poll = roomStateRef.current?.activePoll;
            if (poll) send({ type: 'poll:close', pollId: poll.id });
          }, options.join(' · '));
        });
      }
      case 'close_poll': {
        const poll = roomState.activePoll;
        if (!poll || poll.closed) return info(t('No poll is open'));
        send({ type: 'poll:close', pollId: poll.id });
        const total = poll.options.reduce((n, o) => n + o.votes, 0);
        return done(t('Closed the poll'), undefined, poll.options.map((o) => `${o.label}: ${o.votes}`).join(' · ') + (total ? '' : ` (${t('no votes')})`));
      }
      case 'qa_pin': {
        const q = roomState.questions.find((x) => x.id === a.questionId);
        if (!q) return info(t('I couldn’t find that student question.'));
        const pin = a.show !== false;
        send({ type: 'qa:pin', questionId: q.id, pinned: pin });
        return done(pin ? t('Pinned the question') : t('Unpinned the question'), () => send({ type: 'qa:pin', questionId: q.id, pinned: !pin }), q.text);
      }
      case 'qa_answered': {
        const q = roomState.questions.find((x) => x.id === a.questionId);
        if (!q) return info(t('I couldn’t find that student question.'));
        send({ type: 'qa:answer', questionId: q.id, answered: true });
        return done(t('Marked the question as answered'), () => send({ type: 'qa:answer', questionId: q.id, answered: false }), q.text);
      }
      case 'give_chalk': {
        const who = roomState.students.find((st) => st.clientId === a.studentClientId);
        if (!who) return info(t('No student called “{name}” is connected.', { name: a.studentName || '' }));
        const prev = roomState.chalkHolderClientId;
        return sendingToStudents(t('Let {name} write on the board?', { name: who.name }), t('Give the chalk'), () => {
          send({ type: 'chalk:grant', studentClientId: who.clientId });
          done(t('{name} can write on the board', { name: who.name }), () => send({ type: 'chalk:grant', studentClientId: prev }));
        });
      }
      case 'take_chalk': {
        const prev = roomState.chalkHolderClientId;
        if (!prev) return info(t('Nobody else has the chalk'));
        send({ type: 'chalk:grant', studentClientId: null });
        return done(t('Took the chalk back'), () => send({ type: 'chalk:grant', studentClientId: prev }));
      }
      case 'set_codraw': {
        const on = a.enabled !== false;
        if (roomState.coDrawEnabled === on) return info(on ? t('Students can already draw together') : t('Drawing together is already off'));
        send({ type: 'room:codraw_toggle', enabled: on });
        return done(on ? t('Students can draw on the board together') : t('Stopped students drawing together'), () => send({ type: 'room:codraw_toggle', enabled: !on }));
      }
      case 'assign_miniboard': {
        const prompt = (a.text || '').trim();
        if (!prompt) return info(t('What should the students do?'));
        return sendingToStudents(t('Give every student this task: “{task}”?', { task: prompt }), t('Send'), () => {
          send({ type: 'miniboard:assign', prompt });
          done(t('Sent the mini-board task'), () => send({ type: 'miniboard:clear' }), prompt);
        });
      }
      case 'clear_miniboards': {
        if (!roomState.miniBoardPrompt && !Object.keys(roomState.miniBoards).length) return info(t('There is no mini-board task'));
        return askFirst(t('End the mini-board task and wipe the students’ boards?'), t('Wipe'), () => {
          send({ type: 'miniboard:clear' });
          done(t('Cleared the mini-boards'));
        });
      }
      case 'set_room_lock': {
        const on = a.enabled !== false;
        if (roomState.locked === on) return info(on ? t('The room is already locked') : t('The room is already open'));
        const run = () => {
          send({ type: 'room:lock', locked: on });
          done(on ? t('Locked the room: new students wait to be let in') : t('Unlocked the room'), () => send({ type: 'room:lock', locked: !on }));
        };
        return on ? askFirst(t('Lock the room? New students will wait to be let in.'), t('Lock'), run) : run();
      }
      case 'set_exam_lock': {
        const on = a.enabled !== false;
        if (roomState.examLockActive === on) return info(on ? t('Exam mode is already on') : t('Exam mode is already off'));
        const run = () => {
          send({ type: 'room:exam_lock', active: on });
          done(on ? t('Exam mode is on') : t('Exam mode is off'), () => send({ type: 'room:exam_lock', active: !on }));
        };
        return on ? askFirst(t('Turn on exam mode? Students lose the AI tutor and study tools.'), t('Turn on'), run) : run();
      }
      case 'admit_student': {
        const admit = a.enabled !== false;
        const waiting = a.studentName === 'all' ? roomState.waitingStudents : roomState.waitingStudents.filter((w) => w.clientId === a.studentClientId);
        if (!waiting.length) return info(t('Nobody is waiting to come in'));
        waiting.forEach((w) => send({ type: 'room:admit_student', clientId: w.clientId, admit }));
        const names = waiting.map((w) => w.name).join(', ');
        return done(admit ? t('Let in: {names}', { names }) : t('Turned away: {names}', { names }));
      }
      case 'pause_timer':
      case 'resume_timer': {
        const timer = roomState.classTimer;
        if (!timer) return info(t('No timer is running'));
        const run = a.kind === 'resume_timer';
        if (timer.running === run) return info(run ? t('The timer is already running') : t('The timer is already paused'));
        send({ type: 'timer:toggle', running: run });
        return done(run ? t('The timer is running again') : t('Paused the timer'), () => (run ? timerBack(timer) : send({ type: 'timer:toggle', running: true })));
      }
      // ---------- Lesson content ----------
      case 'make_interactive': {
        const kind = a.interactive || 'animation';
        const capture = getBoardContext();
        if (!capture) return info(t('The board isn’t ready yet'));
        patchVoiceToast(id, { status: 'thinking', title: kind === 'animation' ? t('Building the simulation…') : t('Building the dashboard…') });
        void runAIGeneration(kind, capture, a.text || '').then(bindOperation((art: Awaited<ReturnType<typeof runAIGeneration>>) => {
          if (art) done(t('Opened “{title}”', { title: art.title }), () => send({ type: 'ai:delete_artifact', artifactId: art.id }), t('Say “Lumina, share it” to send it to students.'));
          else patchVoiceToast(id, { status: 'error', title: t('Lumina couldn’t build it'), detail: t('Try again in a moment.') });
        }));
        return;
      }
      case 'open_sketch': {
        if (sketchOpen) return info(t('The sketch is already open'));
        openSketch();
        return done(t('Opened the sketch'));
      }
      // ---------- Lumina ----------
      // ---------- Phase 13 tools ----------
      case 'highlight_element': {
        if (a.style === 'none') {
          const marks = onSlide().filter(isMark), of = (el: BoardElement) => (el.kind === 'shape' || el.kind === 'stroke' ? el.markOf : undefined);
          const gone = a.elementIds ? marks.filter((m) => a.elementIds!.includes(m.id)) : a.text ? marks.filter((m) => of(m)?.word && wordPlaces(of(m)!.word!, a.text!).length > 0) : a.elementId ? marks.filter((m) => m.id === a.elementId || of(m)?.id === a.elementId) : marks;
          if (!gone.length) return info(t('There is no such mark on the slide'));
          historyRef.current.batch(gone.map((m) => m.id));
          gone.forEach((m) => send({ type: 'board:element_delete', pageId: here, elementId: m.id }));
          return done(tn(gone.length, 'Took off {n} mark', 'Took off {n} marks'), () => gone.forEach((element) => send({ type: 'board:element_add', pageId: here, element })));
        }
        const named = findElement(a.elementId), how = { marker: t('Highlighted it'), box: t('Put a frame around it'), circle: t('Circled it'), underline: t('Underlined it'), strike: t('Crossed it out') };
        if (a.text) {
          const [text] = named?.kind === 'text' ? [named] : [textWithWord(onSlide(), a.text)];
          const found = text && (wordBoxes(text, a.text)[0] ?? null), other = found ? null : textWithWord(onSlide(), a.text);
          const [on, at] = found ? [text!, found] : [other, other && wordBoxes(other, a.text)[0]];
          // Not in the words of the slide: the item it was said to be in, or nothing.
          if (on && at) {
            const mark = markedOn(markWord(at, a.style, a.color), on.id, a.style, a.text);
            send({ type: 'board:element_add', pageId: here, element: mark });
            return done(how[a.style ?? 'marker'], () => send({ type: 'board:element_delete', pageId: here, elementId: mark.id }), t('“{word}”', { word: a.text }));
          }
          if (!named || named.kind === 'text') return info(t('I can’t find “{word}” on this slide', { word: a.text }));
        }
        const el = named;
        if (!el) return info(t('That item is no longer on the slide'));
        const mark = markedOn(standOut((a.style && a.style !== 'marker' ? drawnBounds : getElementBounds)(el), a.style, a.color, el, onSlide().filter((x) => x.id !== el.id && (x.kind === 'text' || x.kind === 'math')).map(getElementBounds)), el.id, a.style);
        send({ type: 'board:element_add', pageId: here, element: mark });
        return done(how[a.style ?? 'marker'], () => send({ type: 'board:element_delete', pageId: here, elementId: mark.id }));
      }
      case 'copy_element': {
        const el = findElement(a.elementId);
        if (!el) return info(t('That item is no longer on the slide'));
        const card = cardOf(el.id);
        if (card) {
          const copy = labIdOf(card.widgetKind) ? copyLab(card.id) : null;
          return copy ? done(t('Beside it: {name}', { name: copy.name }), copy.undo, t('Change one of them and compare.')) : info(labIdOf(card.widgetKind) ? t('Four copies are the most that fit on a slide') : t('An open card can be moved, made bigger or smaller, or closed'));
        }
        const copies = copiesOf(el, onSlide(), a.count ?? 1, getElementBounds, a.position && ((w, h) => regionPoint(a.position!, w, h)));
        const [first, second] = [getElementBounds(el), getElementBounds(copies[0])];
        const onTop = first.x < second.x + second.w && second.x < first.x + first.w && first.y < second.y + second.h && second.y < first.y + first.h;
        const pair = onTop && copies.length < 3 && (a.count ?? 1) === 1 ? sideBySide(el, onSlide(), getElementBounds) : null;
        if (pair) {
          const was = onSlide().filter((x) => pair.moved.some((m) => m.id === x.id));
          historyRef.current.batch([...pair.moved, ...pair.copies].map((x) => x.id));
          pair.moved.forEach((element) => send({ type: 'board:element_add', pageId: here, element }));
          const takeBack = putNew(pair.copies, true, '');
          return done(t('Copied it'), () => {
            takeBack();
            was.forEach((element) => send({ type: 'board:element_add', pageId: here, element }));
          }, undefined, pair.copies[0].id);
        }
        // No room for the two of them: the copy stands on a slide of its own, where the first is on this one.
        const own = onTop && (a.count ?? 1) === 1 ? copies.map((c) => translateElement(c, first.x - second.x, first.y - second.y)) : null;
        const undo = putNew(own ?? copies, !own, currentPage.title);
        return done(t('Copied it'), undo, own ? ON_NEW : undefined, copies[0].id);
      }
      case 'sticky_notes': {
        const act = a.how as NoteAct, there = onSlide(), notes = notesOn(there), put = (els: BoardElement[]) => els.forEach((element) => send({ type: 'board:element_add', pageId: here, element })), drop = (els: BoardElement[]) => els.forEach((el) => send({ type: 'board:element_delete', pageId: here, elementId: el.id }));
        if (!notes.length) return info(t('There are no sticky notes on this slide'));
        const lids = notes.flatMap((n) => lidsOf(n, there));
        if (act === 'count') return info(tn(notes.length, 'There is {n} sticky note on this slide', 'There are {n} sticky notes on this slide'));
        if (act === 'cover') {
          const hide = notes.filter((n) => !lidsOf(n, there).length).map((n) => coverFor(getElementBounds(n), 4));
          if (!hide.length) return info(t('The sticky notes are covered already'));
          put(hide);
          return done(t('Covered the sticky notes'), () => drop(hide), t('Say “Lumina, show the next one”, or press Show on each cover.'));
        }
        if (act === 'show') {
          if (!lids.length) return info(t('Nothing is covered there'));
          drop(lids);
          return done(t('Uncovered it'), () => put(lids));
        }
        if (act === 'remove') { drop([...notes, ...lids]); return done(tn(notes.length, 'Took off {n} sticky note', 'Took off {n} sticky notes'), () => put([...notes, ...lids])); }
        if (act === 'color') {
          const paper = a.stickyColor && STICKY_PAPER[a.stickyColor] ? a.stickyColor : null;
          if (!paper) return info(t('Which colour?'));
          put(notes.map((n) => ({ ...n, boxColor: paper, color: STICKY_PAPER[paper].ink })));
          return done(t('Changed the colour of the sticky notes'), () => put(notes));
        }
        if (act === 'pick') {
          // One that was picked before is not picked again, until all of them have been.
          const marked = there.filter((el) => el.kind === 'shape' && el.markOf && notes.some((n) => n.id === el.markOf!.id)), left = notes.filter((n) => !marked.some((m) => m.kind === 'shape' && m.markOf!.id === n.id)), from = left.length ? left : notes;
          const one = from[Math.floor(Math.random() * from.length)], ring = markedOn(standOut(getElementBounds(one), 'box', a.color), one.id, 'box');
          if (!left.length) drop(marked);
          put([ring]);
          return done(t('Picked a sticky note'), () => { drop([ring]); if (!left.length) put(marked); }, one.text.replace(/\s*\n\s*/g, ' '), one.id);
        }
        if (act === 'list') {
          const text = notes.map((n) => `• ${n.text.replace(/\s*\n\s*/g, ' ')}`).join('\n'), rest = there.filter((el) => !lids.some((l) => l.id === el.id) && !notes.some((n) => n.id === el.id || (el.kind === 'shape' && el.markOf?.id === n.id))), top = Math.min(...notes.map((n) => getElementBounds(n).y));
          // As large as it can be clear of the live panel.
          const sizes = (notes.length > 10 ? [26, 22] : [32, 26, 22]).map((s) => writtenSize(text, undefined, 60, s)), clear = sizes.map((s) => ({ size: s, at: findOpenSpot(rest, s.w, s.h, { x: (BOARD_WIDTH - s.w) / 2, y: top }, true) })).find((o) => o.at);
          const size = clear?.size ?? sizes[0], at = clear?.at ?? findOpenArea(rest, size.w, size.h);
          const list: TextElement = { id: `vtx-${Math.random().toString(36).slice(2, 9)}`, kind: 'text', x: at.x, y: at.y, text: size.lines.join('\n'), color: activeColor, fontSize: size.fontSize, createdAt: Date.now() };
          drop([...notes, ...lids]);
          put([list]);
          return done(t('Made one list of the sticky notes'), () => { drop([list]); put([...notes, ...lids]); }, undefined, list.id);
        }
        const byName = (els: TextElement[]) => [...els].sort((x, y) => x.text.localeCompare(y.text, lang, { numeric: true, sensitivity: 'base' }));
        const mixed = (els: TextElement[]) => { const m = [...els]; for (let i = m.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [m[i], m[j]] = [m[j], m[i]]; } return m.every((n, i) => n === els[i]) ? [...m.slice(1), m[0]] : m; };
        const next = notesInRows(act === 'sort' ? byName(notes) : act === 'shuffle' ? mixed(notes) : notes, there.filter((el) => !isMark(el) && !lids.some((l) => l.id === el.id)));
        if (!next) return info(t('There is no room for the sticky notes in rows here'));
        put([...next, ...lidsMoved(notes, next, there)]);
        return done(act === 'sort' ? t('Put the sticky notes in alphabetical order') : act === 'shuffle' ? t('Mixed up the sticky notes') : t('Put the sticky notes in rows'), () => put([...notes, ...lids]));
      }
      case 'text_lines': {
        const act = a.how as LineAct, named = a.elementId ? findElement(a.elementId) : undefined;
        if (a.elementId && !named) return info(t('That item is no longer on the slide'));
        const el = named?.kind === 'text' ? named : textToArrange(onSlide(), act, [...(canvasHandleRef.current?.getSelectedIds?.() ?? []), lastTouchedRef.current?.id]);
        if (!el) return info(t('There is no text with lines on this slide'));
        if (act === 'cover' || act === 'mark' || act === 'show') {
          if (act === 'cover') {
            const covers = coversOfLines(el, a.line, a.count);
            if (!covers.length) return info(t('That text has no such line'));
            return done(covers.length > 1 ? tn(covers.length, 'Covered {n} line', 'Covered {n} lines') : t('Covered it'), putNew(covers, true, ''), covers.length > 1 ? t('Say “Lumina, show the next one”, or press Show on each cover.') : t('Say “Lumina, show it” or press Show on the cover.'));
          }
          const row = rowSaid(el.text, a.line);
          if (!row) return info(t('That text has no such line'));
          const box = linesBox(el, row.from, row.to);
          if (act === 'show') {
            // The covers of the lines above and below touch this one.
            const lids = coversToShow(onSlide(), { box: { ...box, y: box.y + box.h * 0.3, h: box.h * 0.4 } });
            if (!lids.length) return info(t('Nothing is covered there'));
            lids.forEach((c) => send({ type: 'board:element_delete', pageId: here, elementId: c.id }));
            return done(t('Uncovered it'), () => lids.forEach((element) => send({ type: 'board:element_add', pageId: here, element })));
          }
          const line = row.from === row.to ? el.text.split('\n')[row.from] : '';
          const mark = markedOn(markWord({ ...box, h: box.h - el.fontSize * 0.22 }, a.style, a.color), el.id, a.style, line && !line.includes('$') ? line : undefined);
          send({ type: 'board:element_add', pageId: here, element: mark });
          return done(t('Marked the line'), () => send({ type: 'board:element_delete', pageId: here, elementId: mark.id }), undefined, el.id);
        }
        if (act === 'columns') {
          const two = asColumns(el, onSlide());
          if (typeof two === 'string') return info(two === 'short' ? t('Two columns need four lines or more') : t('There is no room for two columns here'));
          const lids = coversOn(el, onSlide());
          lids.forEach((c) => send({ type: 'board:element_delete', pageId: here, elementId: c.id }));
          two.forEach((element) => send({ type: 'board:element_add', pageId: here, element }));
          return done(t('Put the list in two columns'), () => { lids.forEach((element) => send({ type: 'board:element_add', pageId: here, element })); send({ type: 'board:element_delete', pageId: here, elementId: two[1].id }); send({ type: 'board:element_add', pageId: here, element: el }); }, undefined, el.id);
        }
        if (act === 'stickies') {
          if (pointsIn(el.text) > 15) return info(t('Too many lines for sticky notes: 15 at the most'));
          const { head, notes } = asStickies(el, onSlide(), stickyColor), lids = coversOn(el, onSlide());
          lids.forEach((c) => send({ type: 'board:element_delete', pageId: here, elementId: c.id }));
          if (head) send({ type: 'board:element_add', pageId: here, element: head });
          else send({ type: 'board:element_delete', pageId: here, elementId: el.id });
          notes.forEach((element) => send({ type: 'board:element_add', pageId: here, element }));
          return done(tn(notes.length, 'Made {n} sticky note', 'Made {n} sticky notes'), () => { notes.forEach((n) => send({ type: 'board:element_delete', pageId: here, elementId: n.id })); [el, ...lids].forEach((element) => send({ type: 'board:element_add', pageId: here, element })); }, t('Drag them to sort or match them.'));
        }
        const text = arrangeLines(el.text, act, { line: a.line, to: a.to, text: a.text, lang });
        if (!text) return info(act === 'remove' || ((act === 'move' || act === 'swap') && a.line !== a.to) ? t('That text has no such line') : t('Nothing to change'));
        const next = clearOf(fittedText({ ...el, text }), el, onSlide(), getElementBounds);
        send({ type: 'board:element_add', pageId: here, element: next });
        const did: Partial<Record<LineAct, string>> = { number: t('Numbered the lines'), bullets: t('Put a bullet on each line'), plain: t('Took the numbers or bullets off'), sort: t('Put them in alphabetical order'), shuffle: t('Mixed up the lines'), reverse: t('Turned the order round'), add: t('Added the line'), remove: t('Removed the line'), move: t('Moved the line'), swap: t('Swapped the two lines') };
        return done(did[act] ?? t('Changed it'), () => send({ type: 'board:element_add', pageId: here, element: el }), undefined, el.id);
      }
      case 'cover': {
        const el = a.elementId ? findElement(a.elementId) : undefined;
        if (a.text) {
          const texts = onSlide(), blanks = a.text.split(/\s*,\s*/).filter(Boolean).flatMap((word) => {
            const inText = el?.kind === 'text' && wordPlaces(el.text, word).length ? el : textWithWord(texts, word);
            return inText ? wordBoxes(inText, word).map((box) => coverFor(box, 3)) : [];
          });
          if (!blanks.length) return info(t('I can’t find “{word}” on this slide', { word: a.text }));
          return done(tn(blanks.length, 'Hid {n} word', 'Hid {n} words'), putNew(blanks, true, ''), t('Say “Lumina, show the next one”, or press Show on each cover.'));
        }
        if (a.elementId && !el) return info(t('That item is no longer on the slide'));
        const solution = a.solution || /λυση|solution|answer|απαντηση/.test((result.heard || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase());
        const cover = el ? (solution && coverAfterFirstLine(el, getElementBounds(el))) || coverFor(getElementBounds(el)) : coverFor(partOfSlide(a.position), 0);
        const undo = putNew([cover], true, '');
        return done(t('Covered it'), undo, t('Say “Lumina, show it” or press Show on the cover.'));
      }
      case 'uncover': {
        const el = a.elementId ? findElement(a.elementId) : undefined;
        const covers = coversToShow(onSlide(), { id: el?.id, box: el && getElementBounds(el), which: a.which === 'all' ? 'all' : a.which === 'next' ? 'next' : undefined });
        if (!covers.length) return info(t('Nothing is covered on this slide'));
        covers.forEach((c) => send({ type: 'board:element_delete', pageId: here, elementId: c.id }));
        return done(t('Uncovered it'), () => covers.forEach((element) => send({ type: 'board:element_add', pageId: here, element })));
      }
      case 'chance': {
        const thrown = throwIt(a, {
          dice: t('Dice'),
          heads: t('Heads'),
          tails: t('Tails'),
          sum: t('Sum of the dice'),
          frequency: t('Frequency'),
          result: t('Result'),
          throws: (n) => tn(n, '{n} throw', '{n} throws'),
        });
        if (!thrown) return info(t('What should I choose from?'));
        if (thrown.spec) {
          const spec = thrown.spec;
          const { undo, element, fits } = putDrawing(spec, layoutDiagram(spec, { lang }));
          return done(t('Here is what came'), undo, fits ? thrown.said : ON_NEW, element.id);
        }
        const lines = thrown.text!.split('\n');
        const fontSize = 56;
        const w = Math.max(...lines.map((l) => l.length)) * fontSize * 0.6 + 24;
        const at = placeAt(w, lines.length * fontSize * 1.3 + 24);
        const element: TextElement = {
          id: `vtx-${Math.random().toString(36).slice(2, 9)}`,
          kind: 'text',
          x: at.x,
          y: at.y,
          text: thrown.text!,
          color: voiceColor(a.color) || activeColor,
          fontSize,
          fontWeight: 'bold',
          createdAt: Date.now(),
        };
        return done(t('Here is what came'), putNew([element], true, ''), thrown.said, element.id);
      }
      case 'open_tool': {
        const kit = getToolkit(a.tool as SubjectWidgetKind);
        if (!kit) return info(t('Which tool should I open?'));
        const there = (roomStateRef.current?.pinnedWidgets || []).filter((w) => w.pageId === here && w.widgetKind === kit.kind);
        if (a.show === false) {
          if (!there.length) return info(t('It is not open on this slide'));
          return done(t('Closed: {name}', { name: kit.title }), removeCards(there));
        }
        if (there.length) return info(t('It is already open on this slide'));
        const widgetId = pinSubjectToolkit(kit.kind);
        return done(t('Opened: {name}', { name: kit.title }), () => widgetId && send({ type: 'widget:unpin', widgetId }));
      }
      case 'connect_elements': {
        const from = findElement(a.elementId);
        const to = findElement(a.toElementId);
        if (!from || !to) return info(t('That item is no longer on the slide'));
        // From past the tick beside it, not through it.
        const end = (el: BoardElement) => hull([getElementBounds(el), ...ticksBeside(el, onSlide(), getElementBounds).map(drawnBounds)]);
        const arrow = connectArrow(end(from), end(to), voiceColor(a.color) || activeColor, `varr-${Math.random().toString(36).slice(2, 9)}`);
        if (a.shape === 'line' || a.shape === 'double_arrow') arrow.shapeType = a.shape;
        const added: BoardElement[] = [arrow];
        if (a.label) {
          const fontSize = 24;
          const words: TextElement = {
            id: `vtx-${Math.random().toString(36).slice(2, 9)}`,
            kind: 'text',
            x: Math.round((arrow.x1 + arrow.x2) / 2 + 10),
            y: Math.round((arrow.y1 + arrow.y2) / 2 - fontSize * 1.4),
            text: a.label,
            color: arrow.color,
            fontSize,
            fontWeight: 'normal',
            createdAt: Date.now(),
          };
          const size = drawnBounds(words);
          added.push({ ...words, ...nearSpot(onSlide(), arrow, 'over', size.w, size.h) });
        }
        added.forEach((element) => send({ type: 'board:element_add', pageId: here, element }));
        return done(a.shape === 'line' ? t('Connected them with a line') : t('Connected them with an arrow'), () => added.forEach((el) => send({ type: 'board:element_delete', pageId: here, elementId: el.id })), undefined, arrow.id);
      }
      case 'tidy_board': {
        const items = currentPage.elements.map((el) => ({ el, box: getElementBounds(el) })), cards = cardsOnSlide(roomStateRef.current?.pinnedWidgets, here).map(getElementBounds);
        const moved = tidyLayout(items, cards);
        if (!moved) return info(t('There is no room to tidy beside what is open on the slide'), t('Make it smaller or close it first.'));
        if (!moved.length) return info(t('The slide is already tidy'));
        const before = moved.map((m) => currentPage.elements.find((el) => el.id === m.id)!).filter(Boolean);
        moved.forEach((element) => send({ type: 'board:element_add', pageId: here, element }));
        return done(tn(moved.length, 'Tidied {n} item', 'Tidied {n} items'), () => before.forEach((element) => send({ type: 'board:element_add', pageId: here, element })));
      }
      case 'duplicate_slide': {
        const before = new Set(pageIds);
        const copyOf = currentPage;
        send({ type: 'board:page_add', title: t('{title} (copy)', { title: copyOf.title }), background: copyOf.background });
        slideComingRef.current = { from: here, until: Date.now() + 3000 };
        patchVoiceToast(id, { status: 'thinking', title: t('Copying the slide…') });
        const started = Date.now();
        const fill = () => {
          const fresh = roomStateRef.current?.pages.find((p) => !before.has(p.id));
          if (!fresh) {
            if (Date.now() - started < 4000) window.setTimeout(bindOperation(fill), 120);
            else patchVoiceToast(id, { status: 'error', title: t('Couldn’t copy the slide') });
            return;
          }
          const stamp = Math.random().toString(36).slice(2, 7);
          copyOf.elements.forEach((el) => send({ type: 'board:element_add', pageId: fresh.id, element: { ...el, id: `${el.id}-c${stamp}`, ...((el.kind === 'shape' || el.kind === 'stroke') && el.markOf ? { markOf: { ...el.markOf, id: `${el.markOf.id}-c${stamp}` } } : {}) } }));
          cardsOf(copyOf.id).forEach(({ widget, state }) => {
            // An experiment gets its own settings, so that the two slides can show two cases.
            const mark = Math.random().toString(36).slice(2, 9), own = /^(?:lab|book):/.test(widget.artifactId);
            putCard({ ...widget, id: `wid-${mark}`, pageId: fresh.id, artifactId: own ? `${widget.artifactId}-c${stamp}` : widget.artifactId }, state);
          });
          done(t('Copied the slide'), undoNewSlides(before, here));
        };
        fill();
        return;
      }
      case 'set_pen': {
        const prev = { tool: activeTool, color: activeColor, width: strokeWidth };
        const tool = a.pen || (a.color ? 'pen' : activeTool);
        setActiveTool(tool);
        if (a.color) setActiveColor(voiceColor(a.color) || activeColor);
        if (a.size) setStrokeWidth(a.size === 'large' || a.size === 'bigger' ? Math.min(16, Math.max(6, strokeWidth * 2)) : a.size === 'small' || a.size === 'smaller' ? Math.max(1, Math.round(strokeWidth / 2)) : 3);
        const names: Record<string, string> = { pen: t('Pen'), highlighter: t('Highlighter'), eraser: t('Eraser'), select: t('Select'), text: t('Text') };
        return done(t('Switched to: {tool}', { tool: names[tool] || tool }), () => {
          setActiveTool(prev.tool);
          setActiveColor(prev.color);
          setStrokeWidth(prev.width);
        });
      }
      case 'pick_student': {
        const names = a.names || [];
        if (!names.length) return info(a.reply || t('No students are connected.'));
        const text = `🎯 ${names.join(', ')}`;
        const fontSize = 34;
        const w = Math.min(900, Math.max(220, text.length * fontSize * 0.58 + 40));
        const at = placeAt(w, fontSize * 2.2);
        const element: TextElement = {
          id: `vpick-${Math.random().toString(36).slice(2, 9)}`,
          kind: 'text',
          x: at.x,
          y: at.y,
          text,
          color: STICKY_PAPER.rose.ink,
          fontSize,
          fontWeight: 'bold',
          boxColor: 'rose',
          createdAt: Date.now(),
        };
        send({ type: 'board:element_add', pageId: here, element });
        return done(tn(names.length, 'Picked {n} student', 'Picked {n} students'), () => send({ type: 'board:element_delete', pageId: here, elementId: element.id }), names.join(', '));
      }
      case 'lesson_plan': {
        const now = planByVoice(a, roomStateRef.current?.lessonPlan, send, () => setShowPlan(true));
        return now.did ? done(now.did, now.undo, now.more) : info(now.say || '');
      }
      case 'make_groups': {
        // By difficulty: the teacher looks before the class does.
        if (a.by) {
          setGroupsFor({ again: true, count: a.groupCount, topic: a.topic, mixed: a.by === 'mixed' });
          return done(t('The groups are ready to look at'), () => setGroupsFor(null), t('The class sees nothing until you give them.'));
        }
        const groups = a.groups || [];
        if (!groups.length) return info(a.reply || t('Groups need at least two students.'));
        const before = new Set(pageIds);
        patchVoiceToast(id, { status: 'thinking', title: t('Making the groups…') });
        putGroupsOnBoard(groups, send, () => roomStateRef.current?.pages, bindOperation).then((ok) =>
          ok
            ? done(tn(groups.length, 'Made {n} group', 'Made {n} groups'), undoNewSlides(before, here), t('On a new slide called “Groups”.'))
            : patchVoiceToast(id, { status: 'error', title: t('Couldn’t make the groups slide') })
        );
        return;
      }
      case 'announce': {
        const text = (a.text || '').trim();
        if (!text) return info(t('What should the message say?'));
        return sendingToStudents(t('Show “{text}” on students’ screens?', { text: text.length > 60 ? `${text.slice(0, 60)}…` : text }), t('Show it'), () => {
          send({ type: 'class:announce', text });
          done(t('Shown on students’ screens'), undefined, text);
        });
      }
      case 'mark_element': {
        const el = findElement(a.elementId);
        if (!el) return info(t('That item is no longer on the slide'));
        const box = getElementBounds(el);
        const glyphs = { tick: { text: '✓', color: '#16a34a' }, cross: { text: '✗', color: '#dc2626' }, question: { text: '?', color: '#d97706' }, star: { text: '★', color: '#eab308' } } as const;
        const g = glyphs[a.mark || 'tick'];
        const fontSize = Math.round(Math.max(40, Math.min(96, box.h * 0.9))), free = nearSpot(onSlide(), el, 'beside', Math.round(fontSize * 0.7), Math.round(fontSize * 1.3));
        const element: TextElement = {
          id: `vmark-${Math.random().toString(36).slice(2, 9)}`,
          kind: 'text',
          x: Math.round(free?.x ?? Math.min(BOARD_WIDTH - fontSize, box.x + box.w + 16)),
          y: Math.round(free?.y ?? box.y + box.h / 2 - fontSize * 0.65),
          text: g.text,
          color: g.color,
          fontSize,
          fontWeight: 'bold',
          createdAt: Date.now(),
        };
        send({ type: 'board:element_add', pageId: here, element });
        const names = { tick: t('a tick'), cross: t('a cross'), question: t('a question mark'), star: t('a star') };
        return done(t('Marked it with {mark}', { mark: names[a.mark || 'tick'] }), () => send({ type: 'board:element_delete', pageId: here, elementId: element.id }));
      }
      case 'run_experiment':
        if (a.act === 'bring_back') {
          const back = lastClosedRef.current.filter((k) => labIdOf(k.widget.widgetKind) && !cardOf(k.widget.id) && !roomStateRef.current?.pinnedWidgets.some((w) => w.id === k.widget.id));
          if (!back.length) return info(t('No experiment was closed in this lesson'), t('Say for example “Lumina, open the collisions experiment”.'));
          back.forEach((k) => putCard({ ...k.widget, pageId: here }, k.state));
          return done(t('Brought back: {name}', { name: back.map((k) => nameOf(k.widget)).join(', ') }), () => back.forEach((k) => send({ type: 'widget:unpin', widgetId: k.widget.id })), undefined, back[0].widget.id);
        }
        void withLab(async (lab) => {
          const widgetId = lab && labWidgetId(lab);
          const widget = roomStateRef.current?.pinnedWidgets.find((w) => w.id === widgetId);
          if (!lab || !widget) return info(t('No experiment is open on this slide'), t('Say for example “Lumina, open the collisions experiment”.'));
          if (a.act === 'full_screen') {
            openPinnedLab(widget.id);
            return done(t('The experiment fills the screen'), () => shrinkPinnedLab(widget.id));
          }
          if (a.act === 'small_view') {
            shrinkPinnedLab(widget.id);
            return done(t('Back to the board'), () => openPinnedLab(widget.id));
          }
          if (a.act === 'close') {
            return done(t('Closed the experiment: {name}', { name: lab.title }), removeCards([widget]));
          }
          if (a.act === 'copy_beside') {
            const copy = copyLab(widget.id);
            return copy ? done(t('Beside it: {name}', { name: copy.name }), copy.undo, t('Change one of them and compare.')) : info(t('Four copies are the most that fit on a slide'));
          }
          if (a.act === 'start_together') {
            const group = labCards.filter((w) => w.widgetKind === widget.widgetKind).map((w) => w.id);
            return (await startTogether(group)) ? done(t('Running from the beginning')) : info(t('This experiment has nothing to start'));
          }
          if (a.act === 'picture_on_board') {
            const shot = await lab.picture();
            if (!shot) return info(t('The picture could not be made.'));
            const settings = lab.summary()?.lines[0]?.slice(0, 160) ?? '';
            const make = (width: number) => {
              const height = Math.round((width * shot.height) / shot.width), lines = wrapTextToWidth(settings, 20, width);
              const image: ImageElement = { id: `vpic-${Math.random().toString(36).slice(2, 9)}`, kind: 'image', x: 0, y: 0, width, height, dataUrl: shot.dataUrl, label: lab.title, createdAt: Date.now() };
              const caption: TextElement = { id: `vtx-${Math.random().toString(36).slice(2, 9)}`, kind: 'text', x: 0, y: height + 10, text: lines, color: activeColor, fontSize: 20, createdAt: Date.now() + 1 };
              return settings ? [image, caption] : [image];
            };
            for (const width of [560, 480, 400, 320]) {
              const made = make(width), size = around(made, getElementBounds), at = byTheCard(size.w, size.h) ?? findOpenSpot(onSlide(), size.w, size.h, { x: 60, y: 84 }, true);
              if (!at) continue;
              const undo = putNew(made.map((el) => translateElement(el, at.x - size.x, at.y - size.y)), true, lab.title);
              return done(t('A picture of it is on the board'), undo, t('Change the experiment now and compare.'), made[0].id);
            }
            return done(t('A picture of it is on the board'), putNew(make(720).map((el) => translateElement(el, 120, 84)), false, lab.title), ON_NEW);
          }
          const measured = a.act === 'write_measurements' ? measuredTable(lab) : null;
          if (measured) {
            const table: MathElement = { id: `vmath-${Math.random().toString(36).slice(2, 9)}`, kind: 'math', x: 0, y: 0, latex: measured, label: t('Measurements: {name}', { name: lab.title }), color: activeColor, fontSize: 28, createdAt: Date.now() };
            const wide = () => mathBoxSize(table).w > 620;
            while (wide() && table.fontSize > 20) table.fontSize -= 2;
            // Still too wide to read beside it: the columns of the graph are enough.
            for (let most = 5; wide() && most > 1; most--) table.latex = measuredTable(lab, most) ?? table.latex;
            const size = mathBoxSize(table), at = byTheCard(size.w, size.h) ?? findOpenSpot(onSlide(), size.w, size.h, { x: 60, y: 84 }, true);
            const undo = putNew([{ ...table, x: at?.x ?? 120, y: at?.y ?? 84 }], Boolean(at), lab.title);
            return done(t('Written on the board.'), undo, at ? undefined : ON_NEW, table.id);
          }
          // Nothing was recorded: what it shows now.
          if (a.act === 'write_results' || a.act === 'write_measurements') {
            const text = lab.summary();
            if (!text) return info(t('There is nothing to write yet.'));
            const undo = writeFromLab(text.title, text.lines);
            return done(t('Written on the board.'), undo, lab.bench().hidden ? t('Only the settings: the results are hidden.') : undefined);
          }
          tell(await actOnLab(lab, a));
        });
        return;
      case 'name_parts': {
        const drawings = onSlide().filter((e): e is DiagramElement => e.kind === 'diagram' && partsOf(e.spec, e.layout).length > 1);
        const picked = findElement(a.elementId) ?? findElement(canvasHandleRef.current?.getSelectedId?.() ?? undefined);
        const el = drawings.find((e) => e.id === picked?.id) ?? [...drawings].reverse().find((e) => a.naming === 'hide' || a.naming === 'point' || e.names?.hidden.length) ?? drawings[drawings.length - 1];
        if (!el) return info(t('No drawing on this slide has names to hide'), t('Say for example “Lumina, draw the plant cell”.'));
        const out = changeNames(el, a.naming || 'hide', a.text, a.option);
        const part = out.part && `${out.part.n}: ${out.part.name}`;
        if (!out.ok) {
          if (out.why === 'wrong') return info(t('Number {n} is not that one', { n: out.part!.n }), t('Its name stays hidden: ask the class again.'));
          if (out.why === 'nothing_hidden') return info(t('That name is already showing'));
          if (out.why === 'same') return info(t('Nothing to change'));
          return info(t('That part is not on the drawing'), t('Say its name as it is written, or its number.'));
        }
        send({ type: 'board:element_add', pageId: here, element: { ...el, names: out.names } });
        const back = () => send({ type: 'board:element_add', pageId: here, element: el });
        const left = out.left === 0 ? t('Every name is showing') : out.left === 1 ? t('One more to find') : t('{n} more to find', { n: out.left });
        if (a.naming === 'hide' && !out.part) return done(t('Hid the names: ask the class what each number is'), back, t('Tap a number to show its name, or say “show number 3”.'), el.id);
        if (a.naming === 'hide') return done(t('Hid that name'), back, undefined, el.id);
        if (a.naming === 'all') return done(t('Every name is showing'), back, undefined, el.id);
        if (a.naming === 'point') return done(t('Here it is'), back, out.part && out.names?.hidden.includes(out.part.name) ? undefined : out.part?.name, el.id);
        return done(a.naming === 'check' ? t('Right! {part}', { part: part! }) : part!, back, left, el.id);
      }
      case 'set_parameter':
      case 'animate_parameter': {
        const diagram = pickLiveDiagram(currentPage.elements, { id: a.elementId, selectedId: canvasHandleRef.current?.getSelectedId?.(), param: a.param });
        // The open experiment first, unless a diagram was named or only a diagram has that number.
        const card = labCards.some((w) => w.id === a.elementId);
        if ((!a.elementId || card) && labCards.length) {
          void withLab(async (lab) => {
            if (!lab || (!card && diagram && !labHasSetting(lab, a))) return onDiagram();
            tell(a.kind === 'set_parameter' ? await setOnLab(lab, a) : sweepOnLab(lab, a));
          });
          return;
        }
        return onDiagram();
      }
      case 'zoom_view': {
        const handle = canvasHandleRef.current;
        if (!handle) return info(t('Open the board to zoom'));
        const prev = handle.getView();
        const undoView = () => canvasHandleRef.current?.setView(prev);
        if (a.zoom === 'focus') {
          const el = findElement(a.elementId);
          if (!el) return info(t('That item is no longer on the slide'));
          handle.focusBox(getElementBounds(el));
          return done(t('Zoomed in on it'), undoView);
        }
        if (a.zoom === 'fit') {
          handle.setView({ zoom: 1, pan: { x: 0, y: 0 } });
          return done(t('Showing the whole slide'), undoView);
        }
        const next = Math.max(0.5, Math.min(2.5, prev.zoom * (a.zoom === 'out' ? 1 / 1.35 : 1.35)));
        handle.setView({ zoom: next, pan: prev.pan });
        return done(a.zoom === 'out' ? t('Zoomed out') : t('Zoomed in'), undoView, `${Math.round(next * 100)}%`);
      }
      case 'message_student': {
        const text = (a.text || '').trim();
        const st = roomState.students.find((x) => x.clientId === a.studentClientId);
        if (!st) return info(a.reply || t('That student isn’t connected'));
        if (!text) return info(t('What should the message say?'));
        return sendingToStudents(t('Show “{text}” to {name} only?', { text: text.length > 60 ? `${text.slice(0, 60)}…` : text, name: st.name }), t('Send it'), () => {
          send({ type: 'class:message_student', clientId: st.clientId, text });
          done(t('Sent to {name}', { name: st.name }), undefined, text);
        });
      }
      case 'raised_hands': {
        const queue = raisedHands(roomState.students);
        if (a.studentName && !a.studentClientId) return info(a.reply || t('That student isn’t connected'));
        if (!queue.length) return info(t('No hands are up'));
        const of = a.studentClientId ? queue.filter((s) => s.clientId === a.studentClientId) : a.handAct === 'lower' ? queue : queue.slice(0, 1);
        if (!of.length) return info(t('{name} has no hand up', { name: a.studentName || '' }));
        const up = () => send({ type: 'hand:restore', hands: of.map((s) => ({ clientId: s.clientId, at: s.handAt! })) });
        if (a.handAct === 'lower') {
          send({ type: 'hand:lower', clientId: a.studentClientId ?? null });
          return done(tn(of.length, 'Lowered {n} hand', 'Lowered {n} hands'), up, of.map((s) => s.name).join(', '));
        }
        send({ type: 'hand:lower', clientId: of[0].clientId, call: true });
        const next = queue.filter((s) => s !== of[0]).slice(0, 3).map((s) => s.name);
        return done(t('{name} has the floor', { name: of[0].name }), up, next.length ? t('Then: {names}', { names: next.join(', ') }) : t('No other hands are up'));
      }
      case 'show_commands':
        setCheatSheetOpen(true);
        return done(t('Opened the list of commands'), () => setCheatSheetOpen(false));
      case 'clear_signals': {
        const lost = roomState.students.filter((x) => x.online && x.pulse !== 'following');
        if (!lost.length) return info(t('Everyone is already following'));
        send({ type: 'pulse:reset' });
        return done(t('Cleared {n} signals', { n: lost.length }), undefined, lost.map((x) => x.name).join(', '));
      }
      case 'remember': {
        const text = (a.text || '').trim();
        if (!text) return info(t('What should I remember?'));
        patchVoiceToast(id, { status: 'thinking', title: t('Saving to class memory…') });
        void addMemoryNote(memoryKindFor(text), text, roomState.subject || undefined)
          .then(({ item }) => done(t('I’ll remember that'), () => void deleteMemoryNote(item.id).catch(() => undefined), text.length > 70 ? `${text.slice(0, 70)}…` : text))
          .catch((err: unknown) => patchVoiceToast(id, { status: 'error', title: t('Couldn’t save it to memory'), detail: err instanceof Error ? err.message : undefined }));
        return;
      }
      case 'add_note': {
        const text = (a.text || '').trim();
        if (!text) return info(t('What should I add to the notes?'));
        const prevDoc = roomState.liveNotes?.doc || { title: roomState.title, sections: [] };
        const sections = prevDoc.sections.map((sec) => ({ ...sec, points: [...sec.points] }));
        if (sections.length) sections[sections.length - 1].points.push(text);
        else sections.push({ id: `n-${Math.random().toString(36).slice(2, 9)}`, heading: t('Key points'), points: [text], formulas: [] });
        send({ type: 'live:notes_set_doc', doc: { ...prevDoc, sections } });
        return done(t('Added to the notes'), () => send({ type: 'live:notes_set_doc', doc: prevDoc }), text.length > 70 ? `${text.slice(0, 70)}…` : text);
      }
      case 'answer': {
        return patchVoiceToast(id, { status: 'info', title: a.reply || t('I don’t know that yet.') });
      }
      case 'set_language': {
        const next = a.language === 'en' ? 'en-GB' : 'el-GR';
        const prev = speechLang;
        if (prev.toLowerCase().startsWith(a.language || 'el')) return info(t('Already listening in that language'));
        changeSpeechLang(next);
        return done(a.language === 'en' ? t('Switched the lesson to English') : t('Switched the lesson to Greek'), () => changeSpeechLang(prev));
      }
      case 'pause_listening': {
        setLivePaused(true);
        return done(t('Paused listening'), () => pauseListeningRef.current(false), t('Press Resume to start again.'));
      }
      case 'end_live_lesson': {
        setLiveLesson(false);
        return done(t('Ended the live lesson'), () => setLiveLesson(true), t('Your notes are kept.'));
      }
      case 'confirm':
      case 'cancel': {
        const pending = [...voiceToastsRef.current].reverse().find((t) => t.status === 'confirm' && t.id !== id);
        removeVoiceToast(id);
        if (!pending && a.kind === 'cancel' && (voiceToastsRef.current.some((t) => t.status === 'thinking' && t.id !== id) || voicePlanRunsRef.current.size)) {
          // "Stop" / «σταμάτα» with nothing to answer: stop whatever Lumina is still working on.
          stopVoiceCommand('*');
          voiceToastsRef.current
            .filter((t) => t.status === 'thinking' && t.id !== id && !voicePlanRunsRef.current.has(t.id.split('~')[0]))
            .forEach((t) => patchVoiceToast(t.id, { status: 'info', title: tr('Stopped. Nothing was changed.'), cancelled: true }));
          setVoiceToasts((prev) => [...recentToasts(prev), { id, heard: result.heard, status: 'info', title: tr('Stopped'), createdAt: Date.now() }]);
          patchVoiceToast(id, { status: 'info' });
          return;
        }
        if (!pending && overheardOfferRef.current) {
          if (a.kind === 'confirm') placeOverheardOffer();
          else setOverheardOffer(null);
          return;
        }
        if (!pending) {
          setVoiceToasts((prev) => [
            ...recentToasts(prev),
            { id, heard: result.heard, status: 'info', title: tr('Nothing is waiting for an answer'), createdAt: Date.now() },
          ]);
          patchVoiceToast(id, { status: 'info' });
          return;
        }
        if (a.kind === 'confirm') confirmVoiceToast(pending.id);
        else cancelVoiceToast(pending.id);
        return;
      }
      default:
        return info(a.reply || t('That isn’t a board command'), t('Open “Voice commands” in the Live lesson panel for ideas.'));
    }
  };

  runQuickTestResultRef.current = (r: QuickTestResult) => {
    if (r.error || !r.artifactId) {
      patchVoiceToast(r.id, { status: 'error', title: tr('Couldn’t make the quick test'), detail: r.error });
      return;
    }
    const artifactId = r.artifactId;
    setOpenedArtifactId(artifactId);
    setHiddenKeyArtifactId(artifactId);
    const took = r.latencyMs >= 1000 ? t(' in {s}s', { s: formatNumber(Number((r.latencyMs / 1000).toFixed(1))) }) : '';
    completeVoiceToast(
      r.id,
      r.delivery === 'devices'
        ? t('Sent to students: {title}', { title: r.title || '' })
        : t('On your screen: {title}', { title: r.title || '' }),
      () => {
        send({ type: 'ai:delete_artifact', artifactId });
        setOpenedArtifactId(null);
      },
      r.delivery === 'devices'
        ? tn(r.questionCount ?? 0, '{n} question{took}. Answers come in live. Say “Lumina, show the answers” when ready.', '{n} questions{took}. Answers come in live. Say “Lumina, show the answers” when ready.', { took })
        : tn(r.questionCount ?? 0, '{n} question{took}. Say “Lumina, send it to their phones” to collect answers.', '{n} questions{took}. Say “Lumina, send it to their phones” to collect answers.', { took })
    );
  };

  const confirmVoiceToast = (toastId: string) => {
    const run = voiceConfirmRef.current.get(toastId);
    voiceConfirmRef.current.delete(toastId);
    if (!run) return;
    patchVoiceToast(toastId, { status: 'thinking', title: tr('On it…') });
    run();
  };
  const cancelVoiceToast = (toastId: string) => {
    const t = voiceToastsRef.current.find((x) => x.id === toastId);
    voiceConfirmRef.current.delete(toastId);
    if (t?.status === 'confirm') patchVoiceToast(toastId, { status: 'info', title: t.cancelNote || tr('Cancelled. Nothing was sent.'), cancelled: true });
    else if (t?.status === 'thinking') {
      // "Stop" on a card still working: the server stops planning (and its AI calls); a plan
      // already running stops before its next step and then reports what it did.
      stopVoiceCommand(toastId);
      const base = toastId.split('~')[0];
      if (voicePlanRunsRef.current.has(base)) patchVoiceToast(base, { title: tr('Stopping after this step…') });
      else patchVoiceToast(toastId, { status: 'info', title: tr('Stopped. Nothing was changed.'), cancelled: true });
    } else removeVoiceToast(toastId);
  };
  const undoVoiceToast = (toastId: string) => {
    const undo = voiceUndoRef.current.get(toastId);
    if (!undo) return;
    historyRef.current.undoing();
    undo();
    voiceUndoRef.current.delete(toastId);
    if (lastVoiceUndoIdRef.current === toastId) lastVoiceUndoIdRef.current = null;
    const t = voiceToastsRef.current.find((x) => x.id === toastId);
    patchVoiceToast(toastId, { status: 'info', title: tr('Undone: {v}', { v: t?.title || 'last action' }), canUndo: false });
  };

  const toggleHeaderMenu = (menu: 'class' | 'controls' | 'slides') => {
    setOpenHeaderMenu((cur) => (cur === menu ? null : menu));
  };

  return (
    <div className="h-screen flex flex-col bg-slate-100 overflow-hidden">
      {/* Click-outside backdrop for open header popovers */}
      {openHeaderMenu && (
        <div
          aria-hidden="true"
          onClick={() => setOpenHeaderMenu(null)}
          className="fixed inset-0 z-40"
        />
      )}

      {/* Slim h-12 Single-Row Unified Studio Header */}
      <header className="relative z-50 flex-shrink-0 border-b border-slate-200 bg-white px-3 flex items-center justify-between gap-3 whitespace-nowrap max-lg:flex-wrap max-lg:gap-y-2 max-lg:py-2 lg:h-12">
        {/* Left: Back + Identity + Live Timer */}
        <div className="flex min-w-0 items-center gap-2 max-lg:flex-1 lg:max-w-[34%] lg:flex-shrink-0">
          <button
            type="button"
            onClick={onExit}
            title={tr('Back to Studio Hub')}
            aria-label={tr('Back to Studio Hub')}
            className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <span
            aria-hidden="true"
            className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-surface max-md:hidden"
          >
            <Sparkles className="w-3.5 h-3.5" />
          </span>
          <h1
            title={`${roomState.title} — ${roomState.subject} (${sessionModeLabel})`}
            className="min-w-[3.5rem] truncate text-sm font-semibold text-slate-900 lg:max-w-[6rem] min-[1400px]:max-w-[9rem] min-[1700px]:max-w-[14rem]"
          >
            {roomState.title}
          </h1>
          {roomState.demo && (
            <span
              title={tr('Demo lesson: sample content may appear when the AI can\'t answer')}
              className="inline-flex h-6 flex-shrink-0 items-center rounded-full border border-violet-200 bg-violet-50 px-2 text-xs font-semibold text-violet-700"
            >
              {tr('Demo')}
            </span>
          )}
          <LessonChip lesson={roomState.lesson} onChange={(lesson) => send({ type: 'room:set_lesson', lesson })} onOpenLab={openLab} onBoard={(part) => askBook({ part }, part === 'page' ? tr('Its page on the board') : tr('Notes on the board'))} />
          <span
            data-testid="lesson-clock"
            title={connected ? tr('Connected · {sessionModeLabel}', { sessionModeLabel }) : tr('Reconnecting')}
            className={`inline-flex h-6 flex-shrink-0 items-center gap-1.5 rounded-full border px-2 font-mono text-xs font-medium tabular-nums ${
              connected
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-amber-200 bg-amber-50 text-amber-700'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                connected ? 'bg-emerald-600 animate-pulse' : 'bg-amber-600'
              }`}
            />
            <span>{connected ? formatTimer(elapsedSec) : tr('Reconnecting')}</span>
          </span>
          <OfflineChanges waiting={offlineChanges} refused={refusedChanges} />
        </div>

        {/* Center: Docked Slide Switcher (tabs where their titles can be read, else a compact list) */}
        <div className="relative flex items-center justify-center min-w-0 max-w-[50%] lg:max-w-[38%]">
          {roomState.pages.length <= 4 && (
            <div className={`hidden ${roomState.pages.length <= 2 ? 'min-[1400px]:flex' : 'min-[1700px]:flex'} items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-0.5 max-w-full overflow-x-auto custom-scrollbar`}>
              {roomState.pages.map((p, idx) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => switchToPage(p.id)}
                  title={`${idx + 1}. ${p.title}`}
                  className={`h-7 max-w-[116px] truncate rounded-lg px-2.5 text-xs transition-all ${
                    p.id === currentPage.id
                      ? 'bg-white font-semibold text-slate-900 shadow-surface'
                      : 'font-medium text-slate-600 hover:bg-slate-200/60 hover:text-slate-900'
                  }`}
                >
                  {idx + 1}. {p.title}
                </button>
              ))}
              <button
                type="button"
                onClick={addNewSlide}
                title={tr('Add new slide')}
                className="inline-flex h-7 flex-shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{tr('Slide')}</span>
              </button>
            </div>
          )}

          <div
            className={`${
              roomState.pages.length <= 2 ? 'flex min-[1400px]:hidden' : roomState.pages.length <= 4 ? 'flex min-[1700px]:hidden' : 'flex'
            } min-w-0 items-center gap-0.5 rounded-xl border border-slate-200 bg-slate-100 p-0.5`}
          >
              <button
                type="button"
                disabled={currentPageIndex === 0}
                onClick={() => switchToPage(roomState.pages[currentPageIndex - 1].id)}
                title={tr('Previous slide')}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 hover:bg-white hover:text-slate-900 disabled:opacity-40 max-md:hidden"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => toggleHeaderMenu('slides')}
                title={currentPage.title}
                className="inline-flex h-7 min-w-0 items-center gap-1.5 rounded-lg bg-white px-2.5 text-xs font-semibold text-slate-900 shadow-surface"
              >
                <span className="font-mono tabular-nums text-indigo-600">
                  {currentPageIndex + 1}/{roomState.pages.length}
                </span>
                <span className="max-w-[110px] truncate max-md:sr-only">{currentPage.title}</span>
                <ChevronDown className="w-3 h-3 flex-shrink-0 text-slate-500" />
              </button>
              <button
                type="button"
                disabled={currentPageIndex >= roomState.pages.length - 1}
                onClick={() => switchToPage(roomState.pages[currentPageIndex + 1].id)}
                title={tr('Next slide')}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 hover:bg-white hover:text-slate-900 disabled:opacity-40 max-md:hidden"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={addNewSlide}
                title={tr('Add new slide')}
                className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-indigo-600 hover:bg-indigo-50"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>

              {openHeaderMenu === 'slides' && (
                <div className="absolute top-full left-1/2 -translate-x-1/2 max-lg:left-auto max-lg:right-0 max-lg:translate-x-0 mt-2 w-64 rounded-xl border border-slate-200 bg-white p-2 shadow-float z-50 space-y-1">
                  <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    {tr('Slides (')}{roomState.pages.length})
                  </div>
                  <div className="max-h-64 space-y-0.5 overflow-y-auto custom-scrollbar">
                    {roomState.pages.map((p, idx) => (
                      <div
                        key={p.id}
                        className={`flex h-8 items-center rounded-lg text-xs transition-colors ${
                          p.id === currentPage.id
                            ? 'bg-indigo-50 font-semibold text-indigo-700'
                            : 'font-medium text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <button type="button" onClick={() => switchToPage(p.id)} className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-lg pl-2.5 text-left">
                          <span className="font-mono tabular-nums text-slate-500">{idx + 1}.</span>
                          <span className="truncate">{p.title}</span>
                        </button>
                        {roomState.pages.length > 1 && ([[-1, ArrowUp], [1, ArrowDown]] as const).map(([by, Icon]) => (
                          <button
                            key={by}
                            type="button"
                            disabled={idx + by < 0 || idx + by >= roomState.pages.length}
                            onClick={() => movePage(p.id, idx + by)}
                            title={by < 0 ? t('Move slide {n} earlier', { n: idx + 1 }) : t('Move slide {n} later', { n: idx + 1 })}
                            aria-label={by < 0 ? t('Move slide {n} earlier', { n: idx + 1 }) : t('Move slide {n} later', { n: idx + 1 })}
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-white hover:text-slate-900 disabled:opacity-30"
                          >
                            <Icon className="h-3.5 w-3.5" />
                          </button>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              )}
          </div>
        </div>

        {/* Right: 5 Grouped Controls (Room Code, Co-Draw, Class, Controls, Studio Panel) */}
        <div className="flex items-center gap-1.5 flex-shrink-0 max-lg:w-full max-lg:justify-end max-md:justify-between max-md:gap-1">
          <LanguageSwitcher
            compact
            className="max-md:hidden"
            onChange={(next) => changeSpeechLang(next === 'el' ? 'el-GR' : 'en-GB')}
          />
          {/* 1. Room Code / Invite */}
          <button
            type="button"
            onClick={() => {
              setOpenHeaderMenu(null);
              setShowInviteModal(true);
            }}
            title={tr('Share join code & QR invite')}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 transition-colors"
          >
            <QrCode className="w-3.5 h-3.5" />
            <span className="font-mono tracking-wider tabular-nums">{roomState.code}</span>
            {roomState.locked && <Lock className="w-3 h-3 text-amber-700" />}
          </button>

          {/* Live lesson: always-on listening and live notes */}
          <button
            type="button"
            data-tour="live-lesson"
            onClick={() => setLiveLesson(!liveOn)}
            aria-pressed={liveOn}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
              liveOn
                ? 'border-rose-600 bg-rose-600 text-white hover:bg-rose-700'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
            title={
              liveOn
                ? tr('End live lesson (stop listening)')
                : tr('Live lesson: Lumina listens while you teach and writes notes on the board')
            }
          >
            {liveOn ? (
              <span className="relative flex h-2 w-2" aria-hidden="true">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-70" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
              </span>
            ) : (
              <Radio className="w-3.5 h-3.5" />
            )}
            <span className="max-[1160px]:sr-only">{liveOn ? tr('Live') : tr('Live lesson')}</span>
          </button>

          {/* 2. Co-Draw Toggle */}
          <button
            type="button"
            onClick={() => send({ type: 'room:codraw_toggle', enabled: !roomState.coDrawEnabled })}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
              roomState.coDrawEnabled
                ? 'border-emerald-700 bg-emerald-700 text-white hover:bg-emerald-800'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
            title={tr('Allow simultaneous drawing & live named cursors')}
          >
            <PenTool className="w-3.5 h-3.5" />
            <span className="max-[1160px]:sr-only">{tr('Co-Draw')}</span>
          </button>

          {/* 3. Class Activities & Exports Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => toggleHeaderMenu('class')}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                openHeaderMenu === 'class'
                  ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                  : roomState.miniBoardPrompt
                  ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
              title={tr('Mini-Boards, Books/PDF Import, Starter Decks, Recaps & Exports')}
            >
              <LayoutGrid className="w-3.5 h-3.5 text-indigo-600" />
              <span className="max-[1160px]:sr-only">{tr('Class')}</span>
              {miniBoardCount > 0 && (
                <span className="rounded-full bg-amber-700 px-1.5 text-[11px] font-mono tabular-nums text-white">
                  {miniBoardCount}
                </span>
              )}
              <ChevronDown className="w-3 h-3 text-slate-500 max-md:hidden" />
            </button>

            {openHeaderMenu === 'class' && (
              <div className="absolute right-0 mt-2 w-72 max-md:fixed max-md:inset-x-3 max-md:top-24 max-md:mt-0 max-md:w-auto max-md:max-h-[calc(100dvh-7rem)] max-md:overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 shadow-float z-50 space-y-1 text-xs whitespace-normal">
                <div className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  {tr('Activities & Content')}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setOpenHeaderMenu(null);
                    setShowMiniBoards(true);
                  }}
                  className="flex min-h-8 w-full items-center text-left justify-between rounded-lg px-2.5 font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  <span className="flex items-center gap-2">
                    <LayoutGrid className="w-4 h-4 text-amber-700" />
                    {tr('Student Mini-Boards Grid')}
                  </span>
                  {miniBoardCount > 0 && (
                    <span className="rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-700">
                      {miniBoardCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpenHeaderMenu(null);
                    setShowBookImporter(true);
                  }}
                  className="flex min-h-8 w-full items-center text-left gap-2 rounded-lg px-2.5 font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  <BookOpen className="w-4 h-4 text-indigo-600" />
                  {tr('Import Books, PDFs & arXiv')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpenHeaderMenu(null);
                    setShowQuestionBank(true);
                  }}
                  className="flex min-h-8 w-full items-center text-left gap-2 rounded-lg px-2.5 font-medium text-emerald-700 hover:bg-emerald-50 transition-colors"
                >
                  <Sparkles className="w-4 h-4 text-emerald-700" />
                  {tr('Exit Ticket & Question Bank')}
                </button>

                <div className="px-2 py-1">
                  <select
                    aria-label={tr('Load Starter Lesson Deck')}
                    value=""
                    onChange={(e) => {
                      if (!e.target.value) return;
                      createSnapshot(t('{title} • Before template', { title: currentPage.title }), true);
                      send({ type: 'board:load_template', templateId: e.target.value as TemplateId });
                      setOpenHeaderMenu(null);
                    }}
                    className="h-8 w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 outline-none focus:border-indigo-600"
                  >
                    <option value="">{tr('Load Starter Lesson Deck...')}</option>
                    <option value="physics-projectile">{tr('AP Physics: Projectile Motion')}</option>
                    <option value="math-waves">{tr('Pre-Calc: Trig Waves')}</option>
                    <option value="calc-integrals">{tr('Calculus II: Integrals')}</option>
                    <option value="biology-mitosis">{tr('AP Bio: Cell Mitosis')}</option>
                    <option value="chem-orbitals">{tr('Chemistry: Orbitals & Bonds')}</option>
                    <option value="cs-sorting">{tr('CS: Merge Sort & Big-O')}</option>
                    <option value="energy-dashboard">{tr('Env Sci: Clean Energy')}</option>
                    <option value="humanities-argument">{tr('Humanities: Cornell Essay')}</option>
                  </select>
                </div>

                <div className="border-t border-slate-200 pt-1.5 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  {tr('Recaps & Exports')}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setOpenHeaderMenu(null);
                    setShowRecapModal(true);
                  }}
                  className="flex min-h-8 w-full items-center text-left gap-2 rounded-lg px-2.5 font-medium text-emerald-700 hover:bg-emerald-50 transition-colors"
                >
                  <Award className="w-4 h-4" />
                  {tr('Parent Recap & Homework')}
                </button>
                <button
                  type="button"
                  data-open-exams
                  onClick={() => {
                    setOpenHeaderMenu(null);
                    setShowExams(true);
                  }}
                  className="flex min-h-8 w-full items-center text-left gap-2 rounded-lg px-2.5 font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  <AlarmClock className="w-4 h-4" />
                  {tr('Class papers')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpenHeaderMenu(null);
                    toggleScoreboard();
                  }}
                  className="flex min-h-8 w-full items-center text-left gap-2 rounded-lg px-2.5 font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                  data-testid="toggle-scoreboard"
                >
                  <Trophy className="w-4 h-4 text-amber-700" />
                  {roomState.scoreboard ? tr('Close the scoreboard') : tr('Team scoreboard')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpenHeaderMenu(null);
                    setShowDigest(true);
                  }}
                  className="flex min-h-8 w-full items-center text-left gap-2 rounded-lg px-2.5 font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  <FileBarChart2 className="w-4 h-4 text-indigo-600" />
                  {tr('Class Insights Digest')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpenHeaderMenu(null);
                    setShowLearning(true);
                  }}
                  className="flex min-h-8 w-full items-center text-left gap-2 rounded-lg px-2.5 font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                  data-testid="open-class-learning"
                >
                  <Brain className="w-4 h-4 text-violet-600" />
                  {tr('Class learning')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpenHeaderMenu(null);
                    setShowReplay(true);
                  }}
                  className="flex min-h-8 w-full items-center text-left gap-2 rounded-lg px-2.5 font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                  data-testid="open-lesson-replay"
                >
                  <Film className="w-4 h-4 text-sky-600" />
                  {tr('Lesson replay')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpenHeaderMenu(null);
                    setShowStudyPack(true);
                  }}
                  className="flex min-h-8 w-full items-center text-left gap-2 rounded-lg px-2.5 font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  <BookOpen className="w-4 h-4 text-emerald-700" />
                  {tr('Export Study Pack')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpenHeaderMenu(null);
                    setShowHandout(true);
                  }}
                  className="flex min-h-8 w-full items-center text-left gap-2 rounded-lg px-2.5 font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  <FileText className="w-4 h-4 text-emerald-700" />
                  {tr('Lesson Handout (Print / PDF)')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpenHeaderMenu(null);
                    setShowMemory(true);
                  }}
                  className="flex min-h-8 w-full items-center text-left gap-2 rounded-lg px-2.5 font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  <Brain className="w-4 h-4 text-indigo-600" />
                  {tr('School memory')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpenHeaderMenu(null);
                    setShowLibrary(true);
                  }}
                  className="flex min-h-8 w-full items-center text-left gap-2 rounded-lg px-2.5 font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  <FileText className="w-4 h-4 text-indigo-600" />
                  {tr('My files')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpenHeaderMenu(null);
                    setShowPlan(true);
                  }}
                  className="flex min-h-8 w-full items-center text-left gap-2 rounded-lg px-2.5 font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  <ListChecks className="w-4 h-4 text-indigo-600" />
                  {tr('Lesson plan')}
                </button>
                {pilot && (
                  <button
                    type="button"
                    data-report-lesson
                    onClick={() => {
                      setOpenHeaderMenu(null);
                      setReporting(true);
                    }}
                    className="flex min-h-8 w-full items-center text-left gap-2 rounded-lg px-2.5 font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                  >
                    <ClipboardCheck className="w-4 h-4 text-indigo-600" />
                    {tr('Report this lesson')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setOpenHeaderMenu(null);
                    setGroupsFor({});
                  }}
                  className="flex min-h-8 w-full items-center text-left gap-2 rounded-lg px-2.5 font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  <Users className="w-4 h-4 text-indigo-600" />
                  {tr('Groups')}
                </button>
              </div>
            )}
          </div>

          {/* 4. Focused Controls Popover (Security, Voice, Screen Capture, AI Config) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => toggleHeaderMenu('controls')}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                openHeaderMenu === 'controls'
                  ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                  : roomState.examLockActive || roomState.locked
                  ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
              title={tr('Room security, voice bar, screen capture & AI configuration')}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="max-[1160px]:sr-only">{tr('Controls')}</span>
              <ChevronDown className="w-3 h-3 text-slate-500 max-md:hidden" />
            </button>

            {openHeaderMenu === 'controls' && (
              <div className="absolute right-0 mt-2 w-72 max-md:fixed max-md:inset-x-3 max-md:top-24 max-md:mt-0 max-md:w-auto max-md:max-h-[calc(100dvh-7rem)] max-md:overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 shadow-float z-50 space-y-1 text-xs whitespace-normal">
                <div className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  {tr('Security & Focus')}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    send({ type: 'room:lock', locked: !roomState.locked });
                    setOpenHeaderMenu(null);
                  }}
                  className="flex min-h-8 w-full items-center text-left justify-between rounded-lg px-2.5 font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  <span className="flex items-center gap-2">
                    {roomState.locked ? (
                      <Lock className="w-4 h-4 text-amber-700" />
                    ) : (
                      <Unlock className="w-4 h-4 text-slate-500" />
                    )}
                    {tr('Room Lock (Waiting Room)')}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      roomState.locked
                        ? 'border border-amber-200 bg-amber-50 text-amber-700'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {roomState.locked ? tr('ON') : tr('OFF')}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    send({ type: 'room:exam_lock', active: !roomState.examLockActive });
                    setOpenHeaderMenu(null);
                  }}
                  className="flex min-h-8 w-full items-center text-left justify-between rounded-lg px-2.5 font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  <span className="flex items-center gap-2">
                    <ShieldAlert
                      className={`w-4 h-4 ${
                        roomState.examLockActive ? 'text-rose-600' : 'text-slate-500'
                      }`}
                    />
                    {tr('Exam Lock (No Tutor / Pack)')}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      roomState.examLockActive
                        ? 'border border-rose-200 bg-rose-50 text-rose-700'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {roomState.examLockActive ? tr('ON') : tr('OFF')}
                  </span>
                </button>

                <div className="border-t border-slate-200 pt-1.5 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  {tr('Audio, Screen & AI')}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setShowAudioBar((s) => !s);
                    setOpenHeaderMenu(null);
                  }}
                  className="flex min-h-8 w-full items-center text-left justify-between rounded-lg px-2.5 font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  <span className="flex items-center gap-2">
                    <Radio className="w-4 h-4 text-emerald-700" />
                    {tr('Voice Audio Bar')}
                  </span>
                  <span className="text-xs font-medium text-slate-500">
                    {showAudioBar ? tr('Visible') : tr('Show')}
                  </span>
                </button>

                {screenStream ? (
                  <button
                    type="button"
                    onClick={() => {
                      stopScreenShare();
                      setOpenHeaderMenu(null);
                    }}
                    className="flex min-h-8 w-full items-center text-left gap-2 rounded-lg px-2.5 font-semibold text-rose-600 hover:bg-rose-50 transition-colors"
                  >
                    <StopCircle className="w-4 h-4" />
                    {tr('Stop Screen Capture')}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      void startScreenShare();
                      setOpenHeaderMenu(null);
                    }}
                    className="flex min-h-8 w-full items-center text-left gap-2 rounded-lg px-2.5 font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                  >
                    <MonitorUp className="w-4 h-4 text-indigo-600" />
                    {tr('Capture Screen / Window')}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setOpenHeaderMenu(null);
                    setShowAISettings(true);
                  }}
                  className="flex min-h-8 w-full items-center text-left justify-between rounded-lg px-2.5 font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  <span className="flex items-center gap-2">
                    <Cpu className="w-4 h-4 text-indigo-600" />
                    {tr('AI Provider Config')}
                  </span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                    {providerShortLabel}
                  </span>
                </button>

                <div className="border-t border-slate-200 pt-1.5 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  {tr('Synced Activity Timer')}
                </div>
                <div className="grid grid-cols-3 gap-1 px-2">
                  {[
                    { label: tr('2m Warm-Up'), sec: 120 },
                    { label: tr('5m Quiz'), sec: 300 },
                    { label: tr('10m Practice'), sec: 600 },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        send({
                          type: 'timer:set',
                          label: preset.label,
                          durationSeconds: preset.sec,
                          autoStart: true,
                        });
                        setOpenHeaderMenu(null);
                      }}
                      className="h-7 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
                    >
                      {preset.label.split(' ')[0]}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5 px-2 pt-1">
                  <input
                    type="number"
                    min={1}
                    max={180}
                    value={customTimerMins}
                    onChange={(e) => setCustomTimerMins(e.target.value)}
                    aria-label={tr('Custom timer minutes')}
                    className="h-7 w-14 rounded-lg border border-slate-300 bg-white px-2 text-center font-mono text-xs text-slate-900 focus:border-indigo-600 focus:outline-none"
                  />
                  <span className="text-[11px] text-slate-500">{tr('min')}</span>
                  <button
                    type="button"
                    onClick={() => {
                      const mins = Math.max(1, Math.min(180, Math.round(Number(customTimerMins)) || 5));
                      send({
                        type: 'timer:set',
                        label: tr('{mins}m Focus Timer', { mins }),
                        durationSeconds: mins * 60,
                        autoStart: true,
                      });
                      setOpenHeaderMenu(null);
                    }}
                    className="h-7 flex-1 rounded-lg bg-indigo-600 px-2.5 text-[11px] font-semibold text-white hover:bg-indigo-700"
                  >
                    {tr('Start Synced')}
                  </button>
                </div>

                <div className="border-t border-slate-200 px-2.5 pt-2 pb-1 text-xs text-slate-500">
                  {roomState.subject} &middot; {sessionModeLabel}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowTourModal(true)}
            title={tr('Teaching Guide & Shortcuts (?)')}
            aria-label={tr('Open Teaching Guide')}
            className="flex h-8 w-8 max-md:hidden items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-indigo-700 transition-colors"
          >
            <HelpCircle className="w-4 h-4" />
          </button>

          {/* 5. Studio Sidebar Toggle (with compact presence & alert indicator) */}
          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            className={`inline-flex h-8 items-center gap-2 rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
              strugglingCount > 0 || activeBlindSpots > 0
                ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
            title={
              sidebarOpen
                ? tr('Hide Studio Sidebar ({onlineStudentsCount} students online)', { onlineStudentsCount: onlineStudents.length })
                : tr('Open Studio Sidebar ({onlineStudentsCount} students online)', { onlineStudentsCount: onlineStudents.length })
            }
          >
            <span className="inline-flex items-center gap-1 font-mono tabular-nums">
              <Users className="w-3.5 h-3.5" />
              <span>{onlineStudents.length}</span>
            </span>
            {(roomState.listenerActive || strugglingCount > 0 || activeBlindSpots > 0) && (
              <span className="h-2 w-2 rounded-full bg-rose-600 animate-pulse" />
            )}
            <span className="h-3.5 w-px bg-slate-200" />
            {sidebarOpen ? (
              <PanelRightClose className="w-4 h-4 text-slate-600" />
            ) : (
              <PanelRightOpen className="w-4 h-4 text-slate-600" />
            )}
          </button>
        </div>
      </header>

      {(showAudioBar || roomState.audioParticipants.length > 0) && (
        <AudioRoomBar
          room={roomState}
          clientId={clientId}
          role="teacher"
          lastRtcSignal={lastRtcSignal}
          send={send}
        />
      )}

      <PlanStrip
        plan={roomState.lessonPlan}
        send={send}
        onOpen={() => setShowPlan(true)}
        roomCode={roomState.code}
        onRun={(labId, v) => {
          const lab = labOnSlide(), widget = roomState.pinnedWidgets.find((w) => w.id === (lab && labWidgetId(lab)));
          if (lab && labIdOf(widget?.widgetKind) === labId && widget?.pageId === currentPage?.id) lab.restore({ ...v });
          else openLab(labId, v);
        }}
        onDo={(part) => {
          const from = roomState.lessonPlan?.source;
          if (part.quiz) { lessonQuizWanted.current = true; send({ type: 'lesson:quiz', part: part.id }); }
          else if (part.ready && part.kind === 'close' && from) { setHomework({ subject: from.subjectId, ref: from.ref, title: tr('Homework: {title}', { title: roomState.lessonPlan!.title }) }); setShowExams(true); }
          else if (part.kind === 'groups') setGroupsFor({ topic: roomState.lessonPlan?.title, ...(part.ready && from ? { subject: from.subjectId, ref: from.ref } : {}) });
          else if (part.kind === 'check') runQuickCheck(roomState.lessonPlan?.title || roomState.title);
          else if (part.lab) openLab(part.lab);
          else setShowLabs(true);
        }}
      />

      {/* Main Workspace */}
      <div className="relative flex-1 flex min-h-0 overflow-hidden">
        <div className="flex-1 relative flex flex-col min-w-0">
          {/* Lightweight Contextual Top-Left Badges (Only when Chalk or Confusion Pins exist) */}
          {networkFull && <NetworkFull strip onRetry={retryNow} />}
          {(chalkStudent || unresolvedPins.length > 0 || hands.length > 0) && (
            <div className="absolute top-3 left-3 z-30 flex items-center gap-2">
              <RaisedHands hands={hands} send={send} />
              {chalkStudent && (
                <button
                  type="button"
                  onClick={() => send({ type: 'chalk:grant', studentClientId: null })}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 text-xs font-semibold text-amber-800 shadow-float hover:bg-amber-100 transition-colors"
                  title={tr('Revoke student board chalk access')}
                >
                  <PenTool className="w-3.5 h-3.5" />
                  <span>{chalkStudent.name}{' '}{tr('Chalk · Revoke')}</span>
                </button>
              )}
              {unresolvedPins.length > 0 && (
                <button
                  type="button"
                  onClick={() => send({ type: 'heatmap:resolve', pageId: currentPage.id })}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white shadow-float hover:bg-emerald-800 transition-colors"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{tr('Clear Confusion (')}{unresolvedPins.length})</span>
                </button>
              )}
            </div>
          )}

          {/* Synced Class Activity Countdown Timer */}
          {roomState.classTimer && (
            <div className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 lg:top-3 z-30">
              <ClassTimerWidget
                timer={roomState.classTimer}
                role="teacher"
                onToggle={(running) => send({ type: 'timer:toggle', running })}
                onAddMinute={() => send({ type: 'timer:adjust', seconds: 60 })}
                onClear={() => send({ type: 'timer:clear' })}
              />
            </div>
          )}

          {roomState.scoreboard && (
            <MovablePanel storageKey="lumina.scoreboardSpot" home="right-3 top-16 lg:top-14">
              <ScoreboardWidget
                board={roomState.scoreboard}
                onPoints={(team, points) => send({ type: 'score:add', team, points })}
                onTeams={(teams) => send({ type: 'score:set', teams })}
              />
            </MovablePanel>
          )}

          {importingFiles && (
            <div className="absolute top-14 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 rounded-full bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white shadow-float">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              {tr('Importing Image / PDF slides...')}
            </div>
          )}

          {/* Waiting Room Floating Admit/Deny Toast — Positioned at top-14 right-3 (Zero Overlap with Zoom HUD) */}
          {roomState.waitingStudents.length > 0 && (
            <div className="absolute top-14 right-3 z-30 w-72 rounded-xl border border-amber-200 bg-white/95 p-3.5 shadow-float backdrop-blur-md space-y-2.5">
              <div className="flex items-center justify-between text-xs font-semibold text-amber-800">
                <span className="flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-amber-700" />
                  {tr('Waiting Room (')}{roomState.waitingStudents.length})
                </span>
              </div>
              <div className="space-y-1.5 max-h-44 overflow-y-auto custom-scrollbar">
                {roomState.waitingStudents.map((w) => (
                  <div
                    key={w.clientId}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs"
                  >
                    <span className="font-semibold text-slate-900 truncate">{w.name}</span>
                    <div className="flex gap-1 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          send({ type: 'room:admit_student', clientId: w.clientId, admit: true })
                        }
                        className="h-7 rounded-lg bg-emerald-700 px-2.5 text-xs font-semibold text-white hover:bg-emerald-800 transition-colors"
                      >
                        {tr('Admit')}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          send({ type: 'room:admit_student', clientId: w.clientId, admit: false })
                        }
                        className="h-7 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition-colors"
                      >
                        {tr('Deny')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex-1 min-h-0">
            <WhiteboardCanvas
              ref={canvasHandleRef}
              mode="teacher"
              floor={64}
              background={currentPage.background}
              elements={currentPage.elements}
              liveStrokes={liveStrokes}
              laser={laser}
              remoteCursors={Object.values(remoteCursors).filter(
                (c) => c.pageId === currentPage.id && c.clientId !== clientId
              )}
              onCursorMove={(x, y) => send({ type: 'board:cursor', pageId: currentPage.id, x, y })}
              activeTool={activeTool}
              activeColor={activeColor}
              strokeWidth={strokeWidth}
              palmRejection={palmRejection}
              smartShapes={smartShapes}
              fillShapes={fillShapes}
              stickyColor={stickyColor}
              screenVideoEl={screenVideoReady}
              pinnedWidgets={pageWidgets}
              artifacts={roomState.artifacts}
              drawOverWidgets={drawOverWidgets}
              syncMode={roomState.artifactSyncMode}
              syncStates={roomState.artifactSyncStates}
              quizResults={quizResults}
              onlineStudentCount={onlineStudents.length}
              onUpdateWidget={(widgetId, patch) =>
                send({ type: 'widget:update', widgetId, patch })
              }
              onUnpinWidget={(widgetId) => void removeCards(roomState.pinnedWidgets.filter((w) => w.id === widgetId))}
              onExpandArtifact={(artifactId) => setOpenedArtifactId(artifactId)}
              exerciseTallies={exerciseTallies}
              onWriteFromLab={writeFromLab}
              onCopyLab={(id) => void copyLab(id)}
              onBook={askFromBookCard}
              onSyncStateChange={(artifactId, state) =>
                send({ type: 'ai:sync_state', artifactId, state })
              }
              onToggleQuizReveal={(artifactId, revealed) =>
                send({ type: 'quiz:reveal', artifactId, revealed })
              }
              confusionPins={roomState.confusionPins.filter((p) => p.pageId === currentPage.id)}
              showHeatmap={showHeatmap}
              onResolveConfusionCluster={(opts) =>
                send({ type: 'heatmap:resolve', pageId: currentPage.id, ...opts })
              }
              onStrokeStart={(stroke: StrokeElement) =>
                send({ type: 'board:stroke_start', pageId: currentPage.id, stroke })
              }
              onStrokePoint={(strokeId: string, points: Point[]) =>
                send({ type: 'board:stroke_point', pageId: currentPage.id, strokeId, points })
              }
              onStrokeEnd={(stroke: StrokeElement) =>
                send({ type: 'board:stroke_end', pageId: currentPage.id, stroke })
              }
              onElementAdd={(element: BoardElement) =>
                send({ type: 'board:element_add', pageId: currentPage.id, element })
              }
              onElementDelete={(elementId: string) =>
                send({ type: 'board:element_delete', pageId: currentPage.id, elementId })
              }
              onBatch={(ids) => historyRef.current.batch(ids)}
              instrument={instrument}
              onInstrumentChange={setInstrument}
              onEditMath={(element) => setFormulaEditing(element)}
              onPlotMath={plotMath}
              onProgram={(element, how) => {
                // The same as said out loud: worked out by running it, on the server.
                if (how !== 'lab') return sendVoiceCommand(how === 'run' ? 'τρέξε το πρόγραμμα' : 'κάνε τον πίνακα τιμών');
                openLab('glossa', { task: 'own', ...labForm(element.text), ran: false, at: -1, breaks: '' }, true);
              }}
              onEditDiagram={(element) => setDiagramEditing(element)}
              onEditSketch={editSketchImage}
              onLaserMove={(point: Point | null) =>
                send({ type: 'board:laser', pageId: currentPage.id, point })
              }
              onLassoComplete={(rect: SelectionRect, anchor, capture) => {
                setAiError(null);
                setLassoState({ rect, anchor, capture });
              }}
              onDropFiles={handleImportFiles}
            />
          </div>

          {sketchOpen && (
            <SketchPanel
              key={sketchKey}
              ref={sketchPanelRef}
              lang={getLang() === 'el' ? 'el' : 'en'}
              live={sketchLive}
              initialElements={sketchInitial}
              subject={roomState.subject}
              roomCode={roomCode}
              editingImage={Boolean(sketchImage)}
              onLiveChange={changeSketchLive}
              onElementsChange={onSketchElements}
              onPlace={placeSketch}
              onClose={closeSketch}
              onNotice={(text) => notice(text)}
            />
          )}

          {liveOn && roomState.liveNotes && (
            <MovablePanel storageKey="lumina.liveDockSpot" data-tour="live-dock">
              <LiveLessonDock
                liveNotes={roomState.liveNotes}
                speechStatus={liveSpeech.status}
                interim={liveSpeech.interim}
                speechError={liveSpeech.error}
                connected={connected}
                lastHeard={lastHeard}
                paused={livePaused}
                lang={speechLang}
                onLangChange={changeSpeechLang}
                onPauseToggle={() => pauseListening(!livePaused)}
                onStop={() => setLiveLesson(false)}
                onShowNotesSlide={() => {
                  const first = roomState.liveNotes?.pageIds[0];
                  if (first && roomState.pages.some((p) => p.id === first)) switchToPage(first);
                }}
                onTypeLine={handleHeard}
                onEditDoc={(doc) => send({ type: 'live:notes_set_doc', doc })}
                onClear={() => send({ type: 'live:notes_clear' })}
                viewingNotesSlide={roomState.liveNotes.pageIds.includes(currentPage.id)}
                commandText={commandText}
                confirmSends={confirmSends}
                onConfirmSendsChange={changeConfirmSends}
                listenAll={listenAll}
                onListenAllChange={changeListenAll}
                followAlong={followAlong}
                onFollowAlongChange={changeFollowAlong}
                quizDelivery={quizDelivery}
                onQuizDeliveryChange={changeQuizDelivery}
                onOpenCheatSheet={() => setCheatSheetOpen(true)}
                lastCommand={voiceLog.length ? voiceLog[voiceLog.length - 1] : null}
                realtime={{ state: realtime.state, reason: realtime.reason, lines: realtime.lines, speaking: realtime.speaking }}
                onRealtimeToggle={() => {
                  // Remembered: a teacher who turns Lumina's live voice off keeps the browser listener.
                  setRealtimeAuto(!realtimeOn);
                  if (realtimeOn) realtime.stop();
                  else void realtime.start();
                }}
              />
            </MovablePanel>
          )}

          <FirstRunWalkthrough
            // It steps aside for a tool card that was just opened under it.
            isOpen={walkthroughOpen && !cardOnSlide}
            onClose={closeWalkthrough}
            liveOn={liveOn}
            onTurnOnLive={() => setLiveLesson(true)}
            lastCommand={voiceLog.length ? voiceLog[voiceLog.length - 1] : null}
            onTryCommand={(say) => handleHeard(say)}
            onOpenCheatSheet={() => setCheatSheetOpen(true)}
            canListen={liveSpeech.status !== 'unsupported'}
          />

          <VoiceCheatSheet
            isOpen={cheatSheetOpen}
            onClose={closeCheatSheet}
            log={voiceLog}
            canListen={liveSpeech.status !== 'unsupported'}
            onTry={(say) => handleHeard(say)}
            ideas={showIdeas}
            onIdeas={changeIdeas}
          />

          {showIdeas && !voiceToasts.length && !walkthroughOpen && !sketchOpen && !overheardOffer && (liveOn || currentPage.elements.length === 0) && !cardOnSlide && (
            <SuggestionBar
              say={suggestionsFor(currentPage.elements, roomState.subject, roomState.lesson).slice(0, liveOn ? 2 : 3)}
              besidePanel={liveOn}
              onSay={(sentence) => handleHeard(sentence)}
              onMore={() => setCheatSheetOpen(true)}
              onHide={() => changeIdeas(false)}
            />
          )}

          {overheardOffer && (
            <FollowAlongOffer
              heard={overheardOffer.heard}
              action={overheardOffer.action}
              onPlace={placeOverheardOffer}
              onDismiss={() => setOverheardOffer(null)}
            />
          )}

          {bookAsk?.action.choices && <BookChoice choices={bookAsk.action.choices} onPick={pickBookPlace} onDismiss={() => setBookAsk(null)} />}

          <VoiceCommandToasts
            aside={toastAside}
            toasts={bookAsk ? voiceToasts.filter((x) => x.id !== bookAsk.id) : voiceToasts}
            onUndo={undoVoiceToast}
            onConfirm={confirmVoiceToast}
            onDismiss={cancelVoiceToast}
          />

          <div className="pointer-events-none absolute bottom-3 inset-x-4 flex justify-center z-40">
            <TeacherToolbar
              onOpenLab={() => setShowLabs(true)}
              activeTool={activeTool}
              onSelectTool={setActiveTool}
              activeColor={activeColor}
              onSelectColor={setActiveColor}
              strokeWidth={strokeWidth}
              onChangeStrokeWidth={setStrokeWidth}
              background={currentPage.background}
              onChangeBackground={(bg: BoardBackground) =>
                send({ type: 'board:background', pageId: currentPage.id, background: bg })
              }
              palmRejection={palmRejection}
              onTogglePalmRejection={() => setPalmRejection((v) => !v)}
              smartShapes={smartShapes}
              onToggleSmartShapes={() => setSmartShapes((v) => !v)}
              fillShapes={fillShapes}
              onToggleFillShapes={() => setFillShapes((v) => !v)}
              stickyColor={stickyColor}
              onSelectStickyColor={setStickyColor}
              showHeatmap={showHeatmap}
              unresolvedPinCount={unresolvedPins.length}
              onToggleHeatmap={() => setShowHeatmap((v) => !v)}
              hasPinnedWidgets={pageWidgets.length > 0}
              drawOverWidgets={drawOverWidgets}
              onToggleDrawOverWidgets={() => setDrawOverWidgets((v) => !v)}
              onImportFiles={handleImportFiles}
              onUndo={() => void undoBoard()}
              onRedo={redoBoard}
              canRedo={canRedo}
              instrument={instrument?.kind ?? null}
              onPickInstrument={(kind) => setInstrument((now) => (now?.kind === kind ? null : newInstrument(kind, viewCenter(canvasHandleRef.current?.getViewRect()))))}
              onClear={() => clearSlide()}
              onManualSnapshot={() => createSnapshot(`${currentPage.title} • Checkpoint`, false)}
              onPinSubjectToolkit={pinSubjectToolkit}
              onOpenBookImporter={() => setShowBookImporter(true)}
              onOpenFormulaEditor={() => setFormulaEditing('new')}
              onOpenDiagram={() => setDiagramEditing('new')}
              onOpenTable={() => setDiagramEditing('table')}
              onOpenSketch={() => (sketchOpen ? undefined : openSketch())}
              onGroupStickies={openStickyGrouping}
            />
          </div>
        </div>

        {/* Right Collapsible Studio Sidebar — Capped at w-80 (320px). Kept mounted while hidden so
            the Copilot conversation survives closing and reopening the panel. */}
          <aside
            className={`w-80 max-md:absolute max-md:inset-0 max-md:z-40 max-md:w-full flex-shrink-0 border-l border-slate-200 bg-slate-50 flex-col ${
              sidebarOpen ? 'flex' : 'hidden'
            }`}
          >
            <div className="border-b border-slate-200 bg-white p-2">
              <div className="grid grid-cols-5 gap-1 rounded-xl bg-slate-100 p-1" role="tablist" aria-label={tr('Studio panels')}>
                {(
                  [
                    { id: 'ai', label: tr('AI'), icon: <Sparkles className="w-3.5 h-3.5" />, alert: false },
                    { id: 'copilot', label: tr('Copilot'), icon: <Bot className="w-3.5 h-3.5" />, alert: false },
                    {
                      id: 'listener',
                      label: tr('Listen'),
                      icon: <AudioLines className="w-3.5 h-3.5" />,
                      alert: roomState.listenerActive || activeBlindSpots > 0,
                    },
                    {
                      id: 'pulse',
                      label: tr('Pulse'),
                      icon: <Users className="w-3.5 h-3.5" />,
                      alert: strugglingCount > 0,
                    },
                    { id: 'slides', label: tr('History'), icon: <Clock className="w-3.5 h-3.5" />, alert: false },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={sidebarTab === t.id}
                    onClick={() => setSidebarTab(t.id)}
                    className={`relative flex h-11 flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                      sidebarTab === t.id
                        ? 'bg-indigo-600 text-white shadow-surface'
                        : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900'
                    }`}
                  >
                    {t.icon}
                    <span>{t.label}</span>
                    {t.alert && (
                      <span
                        className={`absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full ${
                          sidebarTab === t.id ? 'bg-amber-300' : 'bg-rose-600'
                        }`}
                      />
                    )}
                  </button>
                ))}
              </div>
            </div>

            <div className={sidebarTab === 'copilot' ? 'flex-1 min-h-0 p-3' : 'hidden'}>
              <CopilotPanel
                audience="teacher"
                subject={roomState.subject}
                roomTitle={roomState.title}
                aiSettings={aiSettings}
                providerLabel={providerLabel}
                getBoardContext={getBoardContext}
                transcriptSnippet={
                  roomState.transcript.length > 0
                    ? roomState.transcript.slice(-6).map((t) => t.text).join(' ')
                    : undefined
                }
                pendingRequest={copilotPending}
                onPlaceOnBoard={placeCopilotOnBoard}
                onAddAsSlide={addCopilotAsSlide}
                onBuildSlides={buildCopilotSlides}
                onMakeQuiz={quizFromCopilot}
                onOpenSettings={() => setShowAISettings(true)}
                onGroupStickies={openStickyGrouping}
                onMakeHandout={() => setShowHandout(true)}
              />
            </div>

            <div
              className={
                sidebarTab === 'copilot' ? 'hidden' : 'flex-1 overflow-y-auto custom-scrollbar p-4 space-y-4'
              }
            >
              {sidebarTab === 'ai' && (
                <>
                  {!teachChecklistDismissed && roomState.artifacts.length === 0 && (
                    <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 space-y-2 shadow-surface">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-indigo-950">
                          {tr('Quick-Start Teaching Guide')}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setTeachChecklistDismissed(true);
                            localStorage.setItem('luminaboard:teacher-checklist-dismissed', '1');
                          }}
                          className="text-[11px] font-semibold text-indigo-700 hover:underline"
                        >
                          {tr('Dismiss')}
                        </button>
                      </div>
                      <ul className="space-y-1.5 text-[11px] text-slate-700">
                        <li className="flex items-center gap-2">
                          <CheckCircle2
                            className={`h-3.5 w-3.5 shrink-0 ${
                              onlineStudents.length > 0 ? 'text-emerald-700' : 'text-slate-400'
                            }`}
                          />
                          <span>{tr('Share top-right join code (')}{roomState.code})</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <CheckCircle2
                            className={`h-3.5 w-3.5 shrink-0 ${
                              elementCount > 0 ? 'text-emerald-700' : 'text-slate-400'
                            }`}
                          />
                          <span>{tr('Write or import slides onto board')}</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
                          <span>
                            {tr('Press')}{' '}<kbd className="font-mono font-bold">L</kbd>{' '}{tr('to drag AI Lasso over notes')}
                          </span>
                        </li>
                        <li className="flex items-center gap-2">
                          <CheckCircle2
                            className={`h-3.5 w-3.5 shrink-0 ${
                              roomState.listenerActive ? 'text-emerald-700' : 'text-slate-400'
                            }`}
                          />
                          <span>{tr('Turn on Listen tab or Synced Timer in Controls')}</span>
                        </li>
                      </ul>
                    </div>
                  )}

                  <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 shadow-surface">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                        <Sparkles className="w-4 h-4 text-indigo-600 flex-shrink-0" />
                        <span>{tr('Board AI Studio')}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowAISettings(true)}
                        title={providerLabel}
                        className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 transition-colors"
                      >
                        {providerShortLabel}
                      </button>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-600">
                      {tr('Generate activities from this slide, or drag')}{' '}<strong className="font-semibold text-slate-900">{tr('AI Lasso')}</strong>{' '}{tr('over any region to create activities or beautify math.')}
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          { id: 'quiz', label: tr('Quiz'), tone: 'indigo', icon: <HelpCircle className="w-3.5 h-3.5" /> },
                          { id: 'dashboard', label: tr('Graph'), tone: 'emerald', icon: <BarChart3 className="w-3.5 h-3.5" /> },
                          { id: 'animation', label: tr('Animation'), tone: 'violet', icon: <PlayCircle className="w-3.5 h-3.5" /> },
                          { id: 'notes', label: tr('Notes'), tone: 'indigo', icon: <BookOpen className="w-3.5 h-3.5" /> },
                        ] as const
                      ).map((btn) => (
                        <GenerateButton
                          key={btn.id}
                          tone={btn.tone}
                          fullWidth
                          loading={aiLoading === btn.id}
                          disabled={aiLoading !== null && aiLoading !== btn.id}
                          onClick={() => triggerFullBoardAI(btn.id)}
                          icon={btn.icon}
                        >
                          {btn.label}
                        </GenerateButton>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={openStickyGrouping}
                        className="flex h-9 items-center justify-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                      >
                        <Shapes className="h-3.5 w-3.5" />
                        {tr('Group stickies')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowHandout(true)}
                        className="flex h-9 items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2 text-xs font-semibold text-emerald-900 transition-colors hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        {tr('Lesson handout')}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSidebarOpen(true);
                        setSidebarTab('copilot');
                      }}
                      className="flex w-full flex-col gap-0.5 rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-left text-xs font-semibold text-violet-800 transition-colors hover:bg-violet-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
                    >
                      <span className="flex items-center gap-1.5">
                        <Bot className="h-3.5 w-3.5" />
                        {tr('Ask the Teaching Copilot')}
                      </span>
                      <span className="pl-5 text-[11px] font-medium text-violet-700">{tr('Explain · Solve · Slides')}</span>
                    </button>
                    {aiError && !lassoState && (
                      <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                        {aiError}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      {tr('Generated Activities (')}{roomState.artifacts.length})
                    </div>
                    {roomState.artifacts.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-300 bg-white/70 p-4 text-center text-xs leading-relaxed text-slate-500">
                        {tr('No AI artifacts yet. Generate from the board above or lasso any region.')}
                      </div>
                    ) : (
                      roomState.artifacts.map((art) => {
                        const isLive = roomState.activeArtifactId === art.id;
                        const isPinned = pageWidgets.some((w) => w.artifactId === art.id);
                        return (
                          <div
                            key={art.id}
                            className={`rounded-xl border bg-white p-3.5 space-y-2.5 shadow-surface transition-all ${
                              isLive ? 'border-rose-300 ring-2 ring-rose-100' : 'border-slate-200'
                            }`}
                          >
                            <div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold uppercase text-slate-600">
                                  {art.kind}
                                </span>
                                {isLive && (
                                  <span className="rounded-full bg-rose-50 border border-rose-200 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                                    {tr('Live on Students')}
                                  </span>
                                )}
                                {isPinned && (
                                  <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                                    {tr('Pinned')}
                                  </span>
                                )}
                              </div>
                              <h4 className="mt-1.5 text-sm font-semibold text-slate-900">
                                {art.title}
                              </h4>
                            </div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <button
                                type="button"
                                onClick={() =>
                                  send({
                                    type: 'ai:focus_artifact',
                                    artifactId: isLive ? null : art.id,
                                  })
                                }
                                className={`inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                                  isLive
                                    ? 'bg-rose-600 text-white hover:bg-rose-700'
                                    : 'bg-indigo-600 text-white hover:bg-indigo-700'
                                }`}
                              >
                                <Cast className="w-3.5 h-3.5" />
                                {isLive ? tr('Stop') : tr('Push')}
                              </button>
                              <button
                                type="button"
                                onClick={() => pinArtifactToBoard(art.id)}
                                title={tr('Pin directly onto the board')}
                                className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                              >
                                <Pin className="w-3.5 h-3.5" />
                                {tr('Pin')}
                              </button>
                              <button
                                type="button"
                                onClick={() => setOpenedArtifactId(art.id)}
                                className="inline-flex h-8 items-center rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors"
                              >
                                {tr('Open')}
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {roomState.sources.length > 0 && (
                    <div className="space-y-2 border-t border-slate-200 pt-3">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        {tr('Reference Library (')}{roomState.sources.length})
                      </div>
                      {roomState.sources.map((src) => (
                        <div
                          key={src.id}
                          className="rounded-xl border border-slate-200 bg-white p-3 text-xs space-y-1 shadow-surface"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900 truncate">{src.title}</span>
                            <span className="flex-shrink-0 rounded-full bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[11px] font-semibold uppercase text-indigo-700">
                              {src.kind}
                            </span>
                          </div>
                          <p className="text-slate-600 line-clamp-2 leading-relaxed">{src.summary}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}

              {sidebarTab === 'listener' && (
                <AIListenerPanel
                  role="teacher"
                  roomCode={roomState.code}
                  subject={roomState.subject}
                  currentPageId={currentPage.id}
                  listenerActive={roomState.listenerActive}
                  transcript={roomState.transcript}
                  intelligence={roomState.intelligence}
                  aiSettings={aiSettings}
                  demoAllowed={demoAllowed}
                  onToggleListener={(active) => setLiveLesson(active)}
                  onAddTranscriptSegment={(segment) =>
                    send({ type: 'listener:transcript_add', segment })
                  }
                  onUpdateIntelligence={(intelligence) =>
                    send({ type: 'listener:intelligence_update', intelligence })
                  }
                  onDismissBlindSpot={(blindSpotId) =>
                    send({ type: 'listener:dismiss_blindspot', blindSpotId })
                  }
                  onTriggerSuggestedAI={(action, prompt) => {
                    setSidebarTab('ai');
                    triggerFullBoardAI(action, prompt);
                  }}
                />
              )}

              {sidebarTab === 'pulse' && (
                <StudentPickerCard
                  roomCode={roomState.code}
                  onlineNames={onlineStudents.map((s) => s.name)}
                  onPlaceGroups={placeGroupsOnBoard}
                />
              )}

              {sidebarTab === 'pulse' && (
                <ClassroomPulsePanel
                  role="teacher"
                  students={roomState.students}
                  activePoll={roomState.activePoll}
                  questions={roomState.questions}
                  myClientId={clientId}
                  chalkHolderClientId={roomState.chalkHolderClientId}
                  onGrantChalk={(studentClientId) =>
                    send({ type: 'chalk:grant', studentClientId })
                  }
                  onCreatePoll={(question, options) =>
                    send({ type: 'poll:create', question, options })
                  }
                  onClosePoll={(pollId) => send({ type: 'poll:close', pollId })}
                  onUpvoteQuestion={(questionId) => send({ type: 'qa:upvote', questionId })}
                  onMarkAnswered={(questionId, answered) =>
                    send({ type: 'qa:answer', questionId, answered })
                  }
                  onPinQuestion={(questionId, pinned) =>
                    send({ type: 'qa:pin', questionId, pinned })
                  }
                  onSavePollToBank={(poll) => {
                    setBankPoll(poll);
                    setShowQuestionBank(true);
                  }}
                />
              )}

              {sidebarTab === 'slides' && (
                <div className="space-y-4">
                  <button
                    type="button"
                    onClick={() => createSnapshot(`${currentPage.title} • Checkpoint`, false)}
                    className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 text-xs font-semibold text-white shadow-surface hover:bg-emerald-800 transition-colors"
                  >
                    <Camera className="w-4 h-4" />
                    {tr('Save Catch-Up Checkpoint')}
                  </button>

                  <div className="space-y-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      {tr('Captured Timeline (')}{roomState.snapshots.length})
                    </div>
                    {roomState.snapshots.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-300 bg-white/70 p-4 text-xs leading-relaxed text-slate-500">
                        {tr('Checkpoints are captured automatically as you draw, clear, or switch slides.')}
                      </div>
                    ) : (
                      [...roomState.snapshots].reverse().map((snap) => (
                        <div
                          key={snap.id}
                          className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-2.5 shadow-surface"
                        >
                          <img
                            src={snap.thumbnailDataUrl}
                            alt={snap.label}
                            className="h-11 w-20 flex-shrink-0 rounded-lg border border-slate-200 object-cover"
                          />
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold text-slate-900">
                              {snap.label}
                            </div>
                            <div className="font-mono text-[11px] tabular-nums text-slate-500">
                              {new Date(snap.timestamp).toLocaleTimeString()}
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  <a
                    href={`${window.location.origin}/?role=student&room=${encodeURIComponent(roomState.code)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-indigo-700 hover:bg-indigo-50 transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    {tr('Preview Student View in New Tab')}
                  </a>
                </div>
              )}
            </div>
          </aside>
      </div>

      {lassoState && (
        <AILassoPopover
          anchor={lassoState.anchor}
          thumbnailDataUrl={lassoState.capture.imageDataUrl}
          extractedText={lassoState.capture.extractedText}
          activeProviderLabel={providerLabel}
          loadingAction={aiLoading}
          error={aiError}
          onGenerate={(action, customPrompt) =>
            runAIGeneration(action, lassoState.capture, customPrompt)
          }
          onBeautify={handleBeautifyLasso}
          onCopilot={(mode, customPrompt) => {
            const rect = lassoState.rect;
            setCopilotPending({
              nonce: Date.now(),
              mode,
              capture: lassoState.capture,
              question: customPrompt.trim() || undefined,
              anchor: { x: rect.x + rect.w + 24, y: rect.y },
            });
            setSidebarOpen(true);
            setSidebarTab('copilot');
            setLassoState(null);
          }}
          onClose={() => setLassoState(null)}
        />
      )}

      {openedArtifact && (
        <ArtifactOverlayModal
          artifact={openedArtifact}
          role="teacher"
          isLiveActive={roomState.activeArtifactId === openedArtifact.id}
          onlineStudentCount={onlineStudents.length}
          quizResults={quizResults[openedArtifact.id]}
          syncMode={roomState.artifactSyncMode}
          syncedState={roomState.artifactSyncStates[openedArtifact.id]}
          onChangeSyncMode={(mode) => send({ type: 'ai:sync_mode', mode })}
          onSyncStateChange={(state) =>
            send({ type: 'ai:sync_state', artifactId: openedArtifact.id, state })
          }
          onPinToBoard={() => pinArtifactToBoard(openedArtifact.id)}
          onClose={() => setOpenedArtifactId(null)}
          onPushLive={() => send({ type: 'ai:focus_artifact', artifactId: openedArtifact.id })}
          onStopLive={() => send({ type: 'ai:focus_artifact', artifactId: null })}
          onDelete={() => {
            send({ type: 'ai:delete_artifact', artifactId: openedArtifact.id });
            setOpenedArtifactId(null);
          }}
          onToggleQuizReveal={(revealed) =>
            send({ type: 'quiz:reveal', artifactId: openedArtifact.id, revealed })
          }
          answerKeyHidden={hiddenKeyArtifactId === openedArtifact.id}
          onToggleAnswerKey={() =>
            setHiddenKeyArtifactId((cur) => (cur === openedArtifact.id ? null : openedArtifact.id))
          }
        />
      )}

      {showAISettings && (
        <AISettingsModal
          settings={aiSettings}
          onSave={(next) => {
            setAiSettings(next);
            saveAISettings(next);
          }}
          onClose={() => setShowAISettings(false)}
        />
      )}

      {showInviteModal && (
        <JoinRoomModal
          roomCode={roomState.code}
          roomTitle={roomState.title}
          onClose={() => setShowInviteModal(false)}
        />
      )}

      {showStudyPack && (
        <StudyPackModal
          room={roomState}
          personalNotes={[]}
          onClose={() => setShowStudyPack(false)}
        />
      )}

      {showDigest && (
        <InsightsDigestModal roomCode={roomState.code} onClose={() => setShowDigest(false)} />
      )}

      {showLearning && (
        <ClassLearningModal
          roomCode={roomState.code}
          subject={roomState.lesson?.subject ?? roomState.subject}
          onClose={() => setShowLearning(false)}
          onQuickCheck={(topic) => {
            setShowLearning(false);
            runQuickCheck(topic);
          }}
        />
      )}

      {showReplay && (
        <LessonReplayModal
          title={roomState.title}
          snapshots={roomState.snapshots}
          transcript={roomState.transcript}
          startedAt={roomState.sessionStartedAt}
          onClose={() => setShowReplay(false)}
        />
      )}

      {showPlan && (
        <React.Suspense fallback={null}>
          <LessonPlanModal room={roomState} send={send} onClose={() => setShowPlan(false)} />
        </React.Suspense>
      )}

      {reporting && pilot && (
        <React.Suspense fallback={null}>
          <PilotReport roomCode={roomCode} pilot={pilot} onClose={() => setReporting(false)} />
        </React.Suspense>
      )}

      {groupsFor && (
        <React.Suspense fallback={null}>
          <GroupsModal room={roomState} wish={groupsFor} send={send} onClose={() => setGroupsFor(null)} />
        </React.Suspense>
      )}

      {showLibrary && (
        <React.Suspense fallback={null}>
          <LibraryModal
            roomCode={roomState.code}
            onClose={() => setShowLibrary(false)}
            onPutPage={(pages) => {
              if (currentPage) createSnapshot(t('{title} • Before import', { title: currentPage.title }), true);
              send({ type: 'board:import_pages', pages });
            }}
            onPutText={putText}
          />
        </React.Suspense>
      )}

      <SchoolMemoryModal
        isOpen={showMemory}
        onClose={closeMemory}
        roomCode={roomState.demo ? undefined : roomState.code}
        roomTitle={roomState.title}
        roomSubject={roomState.subject}
        onPrefsChange={applyTeacherPrefs}
      />

      {showHandout && currentPage && (
        <HandoutModal
          pages={roomState.pages}
          currentPageId={currentPage.id}
          roomTitle={roomState.title}
          subject={roomState.subject}
          classCode={roomState.code}
          aiSettings={aiSettings}
          providerLabel={providerShortLabel}
          onShareToClass={shareHandoutWithClass}
          onClose={() => setShowHandout(false)}
        />
      )}

      {clusterPageId &&
        (() => {
          const clusterPage = roomState.pages.find((p) => p.id === clusterPageId);
          if (!clusterPage) return null;
          return (
            <StickyClusterPanel
              page={clusterPage}
              subject={roomState.subject}
              roomTitle={roomState.title}
              aiSettings={aiSettings}
              providerLabel={providerShortLabel}
              onApplyHere={applyClusterHere}
              onUndoHere={undoClusterHere}
              onAddSlide={addClusterSlide}
              onClose={() => setClusterPageId(null)}
            />
          );
        })()}

      {formulaEditing !== null && (
        <FormulaEditorModal
          initial={
            formulaEditing === 'new'
              ? undefined
              : { latex: formulaEditing.latex, label: formulaEditing.label ?? '', fontSize: formulaEditing.fontSize ?? 32 }
          }
          subject={roomState.subject}
          roomCode={roomCode}
          onSave={saveFormula}
          onClose={() => setFormulaEditing(null)}
        />
      )}

      {diagramEditing !== null && (diagramEditing === 'table' || (diagramEditing !== 'new' && isOrganised(diagramEditing.spec))) && (
        <OrganiseModal
          initial={diagramEditing === 'table' ? undefined : diagramEditing}
          subject={roomState.subject}
          roomCode={roomCode}
          onSave={saveDiagram}
          onClose={() => setDiagramEditing(null)}
        />
      )}
      {diagramEditing !== null && diagramEditing !== 'table' && (diagramEditing === 'new' || !isOrganised(diagramEditing.spec)) && (
        <DiagramModal
          initial={diagramEditing === 'new' ? undefined : diagramEditing}
          subject={roomState.subject}
          roomCode={roomCode}
          onSave={saveDiagram}
          onEditInSketch={(layout) => {
            setDiagramEditing(null);
            if (!sketchOpen) openSketch();
            // The canvas loads on first open; draw once it is ready (give up after ~6 s).
            let tries = 0;
            const tryInsert = () => {
              if (sketchPanelRef.current?.insertDiagram(layout) || ++tries > 40) return;
              window.setTimeout(tryInsert, 150);
            };
            tryInsert();
          }}
          onClose={() => setDiagramEditing(null)}
        />
      )}

      <BookPaperImportModal
        isOpen={showBookImporter}
        subjectDefault={roomState.subject}
        aiSettings={aiSettings}
        onClose={() => setShowBookImporter(false)}
        onImportImageSlides={(pages) => {
          createSnapshot(t('{title} • Before book PDF', { title: currentPage.title }), true);
          send({ type: 'board:import_pages', pages });
        }}
        onImportSmartSlides={(result) => {
          createSnapshot(t('{title} • Before smart slides', { title: currentPage.title }), true);
          send({
            type: 'board:smart_slides_add',
            pages: result.pages,
            source: result.source,
            quizArtifact: result.quizArtifact,
          });
        }}
      />

      {showExams && (
        <React.Suspense fallback={null}>
          <ClassExamsModal roomCode={roomState.code} subject={roomState.lesson?.subject ?? roomState.subject} wish={homework} onClose={() => { setShowExams(false); setHomework(null); }} />
        </React.Suspense>
      )}

      <RecapHomeworkModal
        isOpen={showRecapModal}
        room={roomState}
        aiSettings={aiSettings}
        onClose={() => setShowRecapModal(false)}
      />

      <TeacherMiniBoardsModal
        isOpen={showMiniBoards}
        room={roomState}
        onClose={() => setShowMiniBoards(false)}
        onAssign={(prompt) => send({ type: 'miniboard:assign', prompt })}
        onClear={() => send({ type: 'miniboard:clear' })}
        onSpotlight={(studentClientId, anonymous) =>
          send({ type: 'miniboard:spotlight', studentClientId, anonymous })
        }
      />

      <GuidedTourModal
        isOpen={showTourModal}
        context="teacher"
        onClose={() => setShowTourModal(false)}
        onRunAction={(actionId) => {
          if (actionId === 'open_invite') setShowInviteModal(true);
          if (actionId === 'select_lasso') setActiveTool('ai-lasso');
          if (actionId === 'open_listener') {
            setSidebarOpen(true);
            setSidebarTab('listener');
          }
        }}
      />

      <CommandPaletteModal
        isOpen={showCommandPalette}
        onClose={() => setShowCommandPalette(false)}
        placeholder={tr('Jump to a tool, slide, panel, timer, or export...')}
        commands={[
          {
            id: 't-pen',
            label: tr('Select Pen Tool'),
            group: t('Board Tools'),
            shortcut: 'P',
            icon: <PenTool className="h-3.5 w-3.5" />,
            onSelect: () => setActiveTool('pen'),
          },
          {
            id: 't-lasso',
            label: tr('Select AI Lasso Tool'),
            description: tr('Capture handwritten notes into Quiz, Graph, Animation, or Clean Math'),
            group: t('Board Tools'),
            shortcut: 'L',
            icon: <Sparkles className="h-3.5 w-3.5" />,
            onSelect: () => setActiveTool('ai-lasso'),
          },
          {
            id: 't-select',
            label: tr('Select & Move Tool'),
            description: tr('Move, duplicate, recolour or delete anything on the board'),
            group: t('Board Tools'),
            shortcut: 'V',
            icon: <PenTool className="h-3.5 w-3.5" />,
            onSelect: () => setActiveTool('select'),
          },
          {
            id: 't-sticky',
            label: tr('Sticky Note Tool'),
            group: t('Board Tools'),
            shortcut: 'N',
            icon: <PenTool className="h-3.5 w-3.5" />,
            onSelect: () => setActiveTool('sticky'),
          },
          {
            id: 't-axes',
            label: tr('Draw Coordinate Axes'),
            group: t('Board Tools'),
            icon: <PenTool className="h-3.5 w-3.5" />,
            onSelect: () => setActiveTool('axes'),
          },
          {
            id: 't-copilot',
            label: tr('Open Teaching Copilot'),
            description: tr('Explain, solve step by step, hint ladders, misconceptions, lesson slides'),
            group: 'AI Studio',
            icon: <Bot className="h-3.5 w-3.5" />,
            onSelect: () => {
              setSidebarOpen(true);
              setSidebarTab('copilot');
            },
          },
          {
            id: 't-cluster',
            label: tr('Group Sticky Notes by Theme'),
            description: tr('AI names the themes in a brainstorm and arranges the notes into labelled columns'),
            group: 'AI Studio',
            icon: <Shapes className="h-3.5 w-3.5" />,
            onSelect: openStickyGrouping,
          },
          {
            id: 't-live',
            label: liveOn ? 'End Live Lesson' : t('Start Live Lesson'),
            description: tr('Lumina listens while you teach and writes notes on the board'),
            group: 'AI Studio',
            icon: <Radio className="h-3.5 w-3.5" />,
            onSelect: () => setLiveLesson(!liveOn),
          },
          {
            id: 't-handout',
            label: tr('Make Lesson Handout'),
            description: tr('Turn the slides into printable revision notes with practice questions'),
            group: 'AI Studio',
            icon: <FileText className="h-3.5 w-3.5" />,
            onSelect: () => setShowHandout(true),
          },
          {
            id: 't-quiz',
            label: tr('Generate Live Quiz from This Slide'),
            group: 'AI Studio',
            icon: <HelpCircle className="h-3.5 w-3.5" />,
            onSelect: () => triggerFullBoardAI('quiz'),
          },
          {
            id: 't-listener',
            label: tr('Open AI Listener & Blind Spots'),
            group: t('Panels'),
            icon: <AudioLines className="h-3.5 w-3.5" />,
            onSelect: () => {
              setSidebarOpen(true);
              setSidebarTab('listener');
            },
          },
          {
            id: 't-pulse',
            label: tr('Open Student Pulse & Q&A'),
            group: t('Panels'),
            icon: <Users className="h-3.5 w-3.5" />,
            onSelect: () => {
              setSidebarOpen(true);
              setSidebarTab('pulse');
            },
          },
          {
            id: 't-timer-5',
            label: tr('Start 5-Minute Synced Class Timer'),
            description: tr('Count down live on every connected student device'),
            group: 'Controls',
            icon: <Clock className="h-3.5 w-3.5" />,
            onSelect: () =>
              send({
                type: 'timer:set',
                label: tr('5m Quiz'),
                durationSeconds: 300,
                autoStart: true,
              }),
          },
          {
            id: 't-invite',
            label: tr('Show Room Code & QR Invite'),
            group: t('Class'),
            icon: <QrCode className="h-3.5 w-3.5" />,
            onSelect: () => setShowInviteModal(true),
          },
          {
            id: 't-formula',
            label: tr('Write a formula (LaTeX)'),
            group: t('Insert'),
            icon: <Sigma className="h-3.5 w-3.5" />,
            onSelect: () => setFormulaEditing('new'),
          },
          {
            id: 't-diagram',
            label: tr('Draw a diagram (forces, graph, circuit, geometry…)'),
            group: t('Insert'),
            icon: <Shapes className="h-3.5 w-3.5" />,
            onSelect: () => setDiagramEditing('new'),
          },
          {
            id: 't-walkthrough',
            label: t('Getting started walkthrough (Live lesson and voice)'),
            group: t('Help'),
            icon: <Sparkles className="h-3.5 w-3.5" />,
            onSelect: () => setWalkthroughOpen(true),
          },
          {
            id: 't-voice-help',
            label: t('What can I say? (voice commands)'),
            group: t('Help'),
            icon: <CircleHelp className="h-3.5 w-3.5" />,
            onSelect: () => setCheatSheetOpen(true),
          },
          {
            id: 't-sketch',
            label: t('Open the sketch canvas (free drawing, live for students)'),
            group: t('Insert'),
            icon: <PenLine className="h-3.5 w-3.5" />,
            onSelect: () => (sketchOpen ? undefined : openSketch()),
          },
          {
            id: 't-import-book',
            label: tr('Import Book, PDF, or Paper'),
            group: t('Insert'),
            icon: <BookOpen className="h-3.5 w-3.5" />,
            onSelect: () => setShowBookImporter(true),
          },
          {
            id: 't-recap',
            label: tr('Generate Class Recap & Homework Link'),
            group: t('Class'),
            icon: <PlayCircle className="h-3.5 w-3.5" />,
            onSelect: () => setShowRecapModal(true),
          },
          {
            id: 't-exams',
            label: tr('Class papers (exam practice)'),
            group: t('Class'),
            icon: <AlarmClock className="h-3.5 w-3.5" />,
            onSelect: () => setShowExams(true),
          },
          { id: 't-plan', label: tr('Lesson plan'), group: t('Class'), icon: <ListChecks className="h-3.5 w-3.5" />, onSelect: () => setShowPlan(true) },
          { id: 't-groups', label: tr('Groups by what each finds hard'), group: t('Class'), icon: <Users className="h-3.5 w-3.5" />, onSelect: () => setGroupsFor({}) },
          {
            id: 't-qbank',
            label: tr('Open Exit-Ticket & Course Question Bank'),
            group: t('Class'),
            icon: <Sparkles className="h-3.5 w-3.5" />,
            onSelect: () => setShowQuestionBank(true),
          },
          {
            id: 't-tour',
            label: tr('Open Teaching Guide & Keyboard Shortcuts'),
            group: t('Help'),
            shortcut: '?',
            icon: <HelpCircle className="h-3.5 w-3.5" />,
            onSelect: () => setShowTourModal(true),
          },
          ...LABS.map(
            (l): CommandItem => ({
              id: `lab-${l.id}`,
              label: tr('Experiment: {name}', { name: labTitle(l) }),
              description: labAbout(l),
              group: tr('Laboratory'),
              icon: <FlaskConical className="h-3.5 w-3.5" />,
              onSelect: () => openLab(l.id),
            })
          ),
          ...TOOLKITS.map(
            (tk): CommandItem => ({
              id: `tk-${tk.kind}`,
              label: tr('Insert {title}', { title: tk.title }),
              description: tk.description,
              group: `${tr('Toolkits')} · ${tr(tk.category)}`,
              icon: tk.icon,
              onSelect: () => pinSubjectToolkit(tk.kind),
            })
          ),
          ...roomState.pages.map((pg, idx): CommandItem => ({
            id: `slide-${pg.id}`,
            label: tr('Jump to Slide {v}: {title}', { v: idx + 1, title: pg.title }),
            group: t('Slides'),
            icon: <Clock className="h-3.5 w-3.5" />,
            onSelect: () => switchToPage(pg.id),
          })),
        ]}
      />

      {showLabs && (
        <Sheet title={tr('Laboratory')} onClose={() => setShowLabs(false)}>
          <LabGallery dense suggested={labsForLesson(roomState.lesson)} onPick={openLab} />
        </Sheet>
      )}

      <QuestionBankModal
        isOpen={showQuestionBank}
        courseId={roomState.courseId}
        defaultSubject={roomState.subject}
        roomCode={roomState.code}
        activePoll={roomState.activePoll}
        confusionHotspotTopic={
          unresolvedPins[0]?.topic ||
          roomState.intelligence.topicConfusion[0]?.topic ||
          currentPage.title
        }
        draftPoll={bankPoll}
        onClose={() => {
          setShowQuestionBank(false);
          setBankPoll(null);
        }}
        onLaunchExitTicket={(artifact) => {
          send({ type: 'ai:publish_artifact', artifact });
          setOpenedArtifactId(artifact.id);
        }}
      />
    </div>
  );
};
