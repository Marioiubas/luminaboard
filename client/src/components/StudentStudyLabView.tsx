import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AIArtifact,
  AISettings,
  AssessmentMode,
  BoardBackground,
  BoardElement,
  BoardPage,
  BoardTool,
  DifficultyLevel,
  ExplainStyle,
  ImageElement,
  MathElement,
  PinnedWidget,
  StrokeElement,
  StepGradeResult,
  StudyAssessment,
  StudyFlashcard,
  StudyGap,
  StudyImportedNote,
  StudySpace,
  StickyColor,
  SubjectWidgetKind,
} from '@shared/types';
import { loadAISettings, saveAISettings } from '../utils/aiSettingsStorage';
import { SelectionRect } from '../utils/canvasRenderer';
import {
  downloadStudyLabMarkdown,
  printStudyLabCheatSheet,
} from '../utils/exportStudyLabSheet';
import { isTypingTarget } from '../utils/keyboardShortcuts';
import { importImageFile, importPdfFile } from '../utils/pdfImporter';
import { renderRichMathText } from '../utils/richMath';
import { AISettingsModal } from './AISettingsModal';
import { BookPaperImportModal, SmartSourceImportResult } from './BookPaperImportModal';
import { CommandPaletteModal } from './CommandPaletteModal';
import { GuidedTourModal } from './GuidedTourModal';
import { StudyAssessmentRunnerModal } from './StudyAssessmentRunnerModal';
import { StudyFlashcardTrainerModal } from './StudyFlashcardTrainerModal';
import { StudyLessonImportModal, waitingTests } from './StudyLessonImportModal';
import { TeacherToolbar } from './TeacherToolbar';
import { labWidget } from '@shared/lab/widget';
import { LessonChip, Sheet, labsForLesson } from './books/LessonChip';
import { LabGallery } from './lab/LabGallery';
import { getToolkit } from './toolkits/toolkitRegistry';
import { CaptureResult, WhiteboardCanvas, WhiteboardCanvasHandle } from './WhiteboardCanvas';
import { ArtifactOverlayModal } from './artifacts/ArtifactOverlayModal';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  BarChart3,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Download,
  FileCheck2,
  GraduationCap,
  HelpCircle,
  Layers,
  Loader2,
  MessageSquareText,
  PanelRightClose,
  PanelRightOpen,
  Pin,
  PlayCircle,
  Plus,
  Printer,
  Send,
  Sparkles,
  Target,
  Trash2,
  X,
  CalendarDays,
} from 'lucide-react';
import { studentCodeHere } from '../utils/studentProfiles';
import { t as tr, tn, tx } from '../i18n';
import { StudyPlanPanel } from './StudyPlanPanel';
import { notOk, said } from '../utils/said';
import { CheckedByApp } from './lab/stepLines';

interface StudentStudyLabViewProps {
  studySpaceId: string;
  onExit: () => void;
}

type LabTab = 'coach' | 'gaps' | 'practice' | 'visuals' | 'plan';

export const StudentStudyLabView: React.FC<StudentStudyLabViewProps> = ({
  studySpaceId,
  onExit,
}) => {
  const [space, setSpace] = useState<StudySpace | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'dirty'>('saved');

  // Canvas & Toolbar state
  const [showLabs, setShowLabs] = useState(false);
  const canvasRef = useRef<WhiteboardCanvasHandle>(null);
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
  useEffect(() => {
    try {
      localStorage.setItem('luminaboard:smart-shapes', smartShapes ? '1' : '0');
    } catch {
      // storage unavailable (private mode); the toggle still works for this session
    }
  }, [smartShapes]);
  const [drawOverWidgets, setDrawOverWidgets] = useState(false);
  const [showSlideDropdown, setShowSlideDropdown] = useState(false);

  // Modals & Popovers
  const [aiSettings, setAiSettings] = useState<AISettings>(loadAISettings);
  const [showAISettings, setShowAISettings] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [showBookModal, setShowBookModal] = useState(false);
  const [showFlashcards, setShowFlashcards] = useState(false);
  const [generatingFlashcards, setGeneratingFlashcards] = useState(false);
  const [showTourModal, setShowTourModal] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [activeAssessmentId, setActiveAssessmentId] = useState<string | null>(null);
  const [openedArtifact, setOpenedArtifact] = useState<AIArtifact | null>(null);
  const [importingFiles, setImportingFiles] = useState(false);

  // Sidebar & Action states
  // On a phone the panel covers the board, so it starts closed.
  const [sidebarOpen, setSidebarOpen] = useState(() => window.innerWidth >= 768);
  const [activeTab, setActiveTab] = useState<LabTab>('coach');
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  // Coach & Step Grader state
  const [explainStyle, setExplainStyle] = useState<ExplainStyle>('step_by_step');
  const [coachInput, setCoachInput] = useState('');
  const [coachLoading, setCoachLoading] = useState(false);
  const [pendingCapture, setPendingCapture] = useState<CaptureResult | null>(null);
  const [lastCitedNotes, setLastCitedNotes] = useState<string[]>([]);
  const [stepGradeResult, setStepGradeResult] = useState<StepGradeResult | null>(null);
  const [gradingSteps, setGradingSteps] = useState(false);
  const [showNextStepHint, setShowNextStepHint] = useState(false);
  const chatBottomRef = useRef<HTMLDivElement>(null);

  // Lasso Popover
  const [lassoState, setLassoState] = useState<{
    rect: SelectionRect;
    anchor: { x: number; y: number };
    capture: CaptureResult;
  } | null>(null);
  const [lassoBusy, setLassoBusy] = useState<string | null>(null);

  // Gaps manual add
  const [newGapTopic, setNewGapTopic] = useState('');
  const [newGapDesc, setNewGapDesc] = useState('');
  const [showMasteredGaps, setShowMasteredGaps] = useState(false);

  // Practice Generator state
  const [genMode, setGenMode] = useState<AssessmentMode>('quick_quiz');
  const [genDifficulty, setGenDifficulty] = useState<DifficultyLevel>('standard');
  const [focusOpenGapsOnly, setFocusOpenGapsOnly] = useState(true);
  const [customExamPrompt, setCustomExamPrompt] = useState('');
  const [generatingAssessment, setGeneratingAssessment] = useState(false);
  const [pullingExercises, setPullingExercises] = useState(false);

  // Visuals Generator state
  const [visualPrompt, setVisualPrompt] = useState('');
  const [generatingVisual, setGeneratingVisual] = useState<'dashboard' | 'animation' | 'notes' | null>(null);

  // Debounced Persistence (only triggers on local board/note/gap mutations)
  const dirtyCounterRef = useRef(0);
  const [dirtyTick, setDirtyTick] = useState(0);
  const spaceRef = useRef<StudySpace | null>(null);
  spaceRef.current = space;

  useEffect(() => {
    setLoading(true);
    setLoadError(null);
    fetch(`/api/study-spaces/${encodeURIComponent(studySpaceId)}`)
      .then(async (res) => {
        if (!res.ok) throw new Error(notOk(res.status, tr('Study Whiteboard not found.')));
        return res.json();
      })
      .then((data) => {
        setSpace(data.studySpace);
      })
      .catch((err) => {
        setLoadError(said(err, tr('Unable to load Study Lab.')));
      })
      .finally(() => setLoading(false));
  }, [studySpaceId]);

  const mutateSpaceLocally = (updater: (prev: StudySpace) => StudySpace) => {
    setSpace((prev) => {
      if (!prev) return prev;
      return updater(prev);
    });
    dirtyCounterRef.current += 1;
    setSaveStatus('dirty');
    setDirtyTick(dirtyCounterRef.current);
  };

  useEffect(() => {
    if (dirtyTick === 0 || !spaceRef.current) return;
    const targetSnapshot = spaceRef.current;
    const timer = window.setTimeout(async () => {
      setSaveStatus('saving');
      try {
        const res = await fetch(`/api/study-spaces/${encodeURIComponent(targetSnapshot.id)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: targetSnapshot.title,
            subject: targetSnapshot.subject,
            pages: targetSnapshot.pages,
            currentPageId: targetSnapshot.currentPageId,
            pinnedWidgets: targetSnapshot.pinnedWidgets,
            gaps: targetSnapshot.gaps,
            importedNotes: targetSnapshot.importedNotes,
            flashcards: targetSnapshot.flashcards || [],
            tutorMessages: targetSnapshot.tutorMessages,
          }),
        });
        if (res.ok) {
          setSaveStatus('saved');
        }
      } catch {
        setSaveStatus('dirty');
      }
    }, 550);
    return () => clearTimeout(timer);
  }, [dirtyTick]);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [space?.tutorMessages.length, coachLoading]);

  const currentPage = useMemo(() => {
    if (!space) return null;
    return space.pages.find((p) => p.id === space.currentPageId) || space.pages[0] || null;
  }, [space]);

  const activeAssessment: StudyAssessment | null = useMemo(() => {
    if (!space || !activeAssessmentId) return null;
    return space.assessments.find((a) => a.id === activeAssessmentId) || null;
  }, [space, activeAssessmentId]);

  const openGaps = useMemo(
    () => (space?.gaps || []).filter((g) => g.status === 'open'),
    [space?.gaps]
  );
  const masteredGaps = useMemo(
    () => (space?.gaps || []).filter((g) => g.status === 'mastered'),
    [space?.gaps]
  );
  const flashcards = useMemo(() => space?.flashcards || [], [space?.flashcards]);

  const readinessScorePct = useMemo(() => {
    if (!space) return 0;
    const totalGaps = openGaps.length + masteredGaps.length;
    const hasNotesOrSlides =
      (space.importedNotes?.length || 0) > 0 ||
      (space.pages || []).some((p) => (p.elements?.length || 0) > 0);
    const notesPts = hasNotesOrSlides ? 20 : 0;
    const gapPts =
      totalGaps > 0
        ? (masteredGaps.length / totalGaps) * 35
        : (space.assessments?.length || 0) > 0 || hasNotesOrSlides
        ? 25
        : 0;
    const allPcts = (space.assessments || []).flatMap((a) =>
      (a.attempts || []).map((att) => att.percentage)
    );
    const bestPct = allPcts.length > 0 ? Math.max(...allPcts) : null;
    const examPts = bestPct !== null ? bestPct * 0.3 : 0;
    const masteredCards = flashcards.filter(
      (c) => c.confidence === 'good' || c.confidence === 'easy'
    ).length;
    const cardPts = flashcards.length > 0 ? (masteredCards / flashcards.length) * 15 : 0;
    return Math.min(100, Math.round(notesPts + gapPts + examPts + cardPts));
  }, [space, openGaps.length, masteredGaps.length, flashcards]);

  const showToast = (msg: string) => {
    setBannerMessage(msg);
    window.setTimeout(() => {
      setBannerMessage((curr) => (curr === msg ? null : curr));
    }, 4500);
  };

  const handleGenerateFlashcards = async (focusTopic?: string) => {
    if (!space || generatingFlashcards) return;
    setGeneratingFlashcards(true);
    try {
      const res = await fetch(`/api/study-spaces/${space.id}/generate-flashcards`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          focusTopic,
          count: 6,
          provider: aiSettings.provider,
          geminiKey: aiSettings.geminiKey,
          geminiModel: aiSettings.geminiModel,
          anthropicKey: aiSettings.anthropicKey,
          anthropicModel: aiSettings.anthropicModel,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || tr('Could not generate flashcards.'));
      setSpace(data.studySpace);
      setShowFlashcards(true);
      showToast(
        tr('Added {v} active-recall flashcard(s) via {providerUsed}!', { v: data.newCards?.length || 0, providerUsed: data.providerUsed })
      );
    } catch (err) {
      showToast(said(err, tr('Flashcard generation failed.')));
    } finally {
      setGeneratingFlashcards(false);
    }
  };

  const handleGradeSteps = async (capture?: CaptureResult | null) => {
    if (!space || gradingSteps) return;
    setGradingSteps(true);
    setShowNextStepHint(false);
    setSidebarOpen(true);
    setActiveTab('coach');
    try {
      const cap = capture || canvasRef.current?.captureCompositePng(undefined, 900);
      const res = await fetch(`/api/study-spaces/${space.id}/grade-steps`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: cap?.imageDataUrl,
          extractedText: cap?.extractedText,
          problemContext: currentPage?.title,
          provider: aiSettings.provider,
          geminiKey: aiSettings.geminiKey,
          geminiModel: aiSettings.geminiModel,
          anthropicKey: aiSettings.anthropicKey,
          anthropicModel: aiSettings.anthropicModel,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || tr('Could not audit derivation steps.'));
      setStepGradeResult(data.result as StepGradeResult);
      setLassoState(null);
      showToast(tr('Step-by-step derivation audit complete!'));
    } catch (err) {
      showToast(said(err, tr('Step analysis failed.')));
    } finally {
      setGradingSteps(false);
    }
  };

  // Global Study Lab Shortcuts & Command Palette
  useEffect(() => {
    const onShortcut = (ev: KeyboardEvent) => {
      if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 'k') {
        ev.preventDefault();
        setShowCommandPalette((v) => !v);
        return;
      }
      if (isTypingTarget(ev.target)) return;
      const anyModal =
        showAISettings ||
        showImportModal ||
        showBookModal ||
        showFlashcards ||
        showTourModal ||
        showCommandPalette ||
        Boolean(activeAssessmentId) ||
        Boolean(openedArtifact);
      if (anyModal) return;

      if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 'z' && currentPage) {
        ev.preventDefault();
        if (currentPage.elements.length === 0) return;
        mutateSpaceLocally((prev) => ({
          ...prev,
          pages: prev.pages.map((p) =>
            p.id === currentPage.id ? { ...p, elements: p.elements.slice(0, -1) } : p
          ),
        }));
        return;
      }
      if (ev.metaKey || ev.ctrlKey || ev.altKey) return;

      const k = ev.key.toLowerCase();
      if (k === '?') {
        ev.preventDefault();
        setShowTourModal(true);
      } else if (k === 'p') {
        setActiveTool('pen');
      } else if (k === 'v') {
        setActiveTool('select');
      } else if (k === 'n') {
        setActiveTool('sticky');
      } else if (k === 'h') {
        setActiveTool('highlighter');
      } else if (k === 'l') {
        setActiveTool('ai-lasso');
      } else if (k === 't') {
        setActiveTool('text');
      } else if (k === 'e') {
        setActiveTool('eraser');
      } else if (k === 's') {
        setActiveTool('pan');
      } else if (k === '[' && space && currentPage) {
        const idx = space.pages.findIndex((p) => p.id === currentPage.id);
        if (idx > 0) {
          mutateSpaceLocally((prev) => ({ ...prev, currentPageId: prev.pages[idx - 1].id }));
        }
      } else if (k === ']' && space && currentPage) {
        const idx = space.pages.findIndex((p) => p.id === currentPage.id);
        if (idx >= 0 && idx < space.pages.length - 1) {
          mutateSpaceLocally((prev) => ({ ...prev, currentPageId: prev.pages[idx + 1].id }));
        }
      }
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, [
    space,
    currentPage,
    showAISettings,
    showImportModal,
    showBookModal,
    showFlashcards,
    showTourModal,
    showCommandPalette,
    activeAssessmentId,
    openedArtifact,
  ]);

  // Board actions
  // Upsert: re-adding an existing id (Select-tool moves, edits, snapped shapes) replaces it in place
  const handleAddElement = (element: BoardElement) => {
    if (!currentPage) return;
    mutateSpaceLocally((prev) => ({
      ...prev,
      pages: prev.pages.map((p) => {
        if (p.id !== currentPage.id) return p;
        const exists = p.elements.some((e) => e.id === element.id);
        return {
          ...p,
          elements: exists
            ? p.elements.map((e) => (e.id === element.id ? element : e))
            : [...p.elements, element],
        };
      }),
    }));
  };

  const handleDeleteElement = (elementId: string) => {
    if (!currentPage) return;
    mutateSpaceLocally((prev) => ({
      ...prev,
      pages: prev.pages.map((p) =>
        p.id === currentPage.id
          ? { ...p, elements: p.elements.filter((e) => e.id !== elementId) }
          : p
      ),
    }));
  };

  const handleUndo = () => {
    if (!currentPage || currentPage.elements.length === 0) return;
    mutateSpaceLocally((prev) => ({
      ...prev,
      pages: prev.pages.map((p) =>
        p.id === currentPage.id ? { ...p, elements: p.elements.slice(0, -1) } : p
      ),
    }));
  };

  const handleClearSlide = () => {
    if (!currentPage) return;
    mutateSpaceLocally((prev) => ({
      ...prev,
      pages: prev.pages.map((p) => (p.id === currentPage.id ? { ...p, elements: [] } : p)),
    }));
  };

  const handleImportFiles = async (files: FileList) => {
    if (!currentPage || importingFiles) return;
    setImportingFiles(true);
    try {
      const addedPages: BoardPage[] = [];
      for (const file of Array.from(files)) {
        if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
          const pdfSlides = await importPdfFile(file, 10);
          for (const sl of pdfSlides) {
            const imgEl: ImageElement = {
              id: `img-${Math.random().toString(36).slice(2, 9)}`,
              kind: 'image',
              x: Math.round((1600 - sl.width) / 2),
              y: Math.round((900 - sl.height) / 2),
              width: sl.width,
              height: sl.height,
              dataUrl: sl.imageDataUrl,
              label: sl.title,
              createdAt: Date.now(),
            };
            addedPages.push({
              id: `spage-${Math.random().toString(36).slice(2, 9)}`,
              title: sl.title,
              background: sl.background,
              elements: [imgEl],
              createdAt: Date.now(),
            });
          }
        } else if (file.type.startsWith('image/')) {
          const slide = await importImageFile(file);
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
          handleAddElement(imgEl);
        }
      }
      if (addedPages.length > 0) {
        mutateSpaceLocally((prev) => ({
          ...prev,
          pages: [...prev.pages, ...addedPages],
          currentPageId: addedPages[0].id,
        }));
      }
    } finally {
      setImportingFiles(false);
    }
  };

  const pinArtifactToStudyBoard = (art: AIArtifact) => {
    if (!currentPage) return;
    const widget: PinnedWidget = {
      id: `wid-${Math.random().toString(36).slice(2, 9)}`,
      pageId: currentPage.id,
      artifactId: art.id,
      widgetKind: 'artifact',
      x: 760,
      y: 120,
      width: 740,
      height: 520,
    };
    mutateSpaceLocally((prev) => ({
      ...prev,
      pinnedWidgets: [...prev.pinnedWidgets, widget],
    }));
    setOpenedArtifact(null);
    showToast(tr('Pinned "{title}" onto current study slide.', { title: art.title }));
  };

  const pinSubjectToolkit = (kind: SubjectWidgetKind) => {
    if (!currentPage) return;
    const size = getToolkit(kind)?.defaultSize || { width: 620, height: 480 };
    const offset = (space ? space.pinnedWidgets.filter((w) => w.pageId === currentPage.id).length % 4 : 0) * 36;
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
    mutateSpaceLocally((prev) => ({
      ...prev,
      pinnedWidgets: [...prev.pinnedWidgets, widget],
    }));
  };

  const openLab = (labId: string) => {
    if (!currentPage) return;
    const widget = labWidget(labId, currentPage.id, (space?.pinnedWidgets || []).filter((w) => w.pageId === currentPage.id).length);
    mutateSpaceLocally((prev) => ({ ...prev, pinnedWidgets: [...prev.pinnedWidgets, widget] }));
    setShowLabs(false);
  };

  // AI Study Lab API Calls
  const askCoach = async (
    questionText: string,
    opts?: { style?: ExplainStyle; capture?: CaptureResult | null }
  ) => {
    if (!space || !questionText.trim() || coachLoading) return;
    setCoachLoading(true);
    setSidebarOpen(true);
    setActiveTab('coach');
    try {
      const res = await fetch(`/api/study-spaces/${space.id}/explain`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: questionText.trim(),
          style: opts?.style || explainStyle,
          imageBase64: opts?.capture?.imageDataUrl ?? pendingCapture?.imageDataUrl,
          extractedText: opts?.capture?.extractedText ?? pendingCapture?.extractedText,
          provider: aiSettings.provider,
          geminiKey: aiSettings.geminiKey,
          geminiModel: aiSettings.geminiModel,
          anthropicKey: aiSettings.anthropicKey,
          anthropicModel: aiSettings.anthropicModel,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || tr('Coach could not respond.'));
      setSpace(data.studySpace);
      setLastCitedNotes(data.citedNotes || []);
      setPendingCapture(null);
      setCoachInput('');
    } catch (err) {
      showToast(said(err, tr('Explain request failed.')));
    } finally {
      setCoachLoading(false);
    }
  };

  const handleGenerateAssessment = async (opts?: {
    mode?: AssessmentMode;
    focusGapIds?: string[];
    customPrompt?: string;
    capture?: CaptureResult | null;
    autoOpen?: boolean;
  }) => {
    if (!space || generatingAssessment) return;
    const modeToUse = opts?.mode || genMode;
    setGeneratingAssessment(true);
    try {
      const gapIds =
        opts?.focusGapIds ??
        (modeToUse === 'gap_drill' || focusOpenGapsOnly ? openGaps.map((g) => g.id) : []);
      const res = await fetch(`/api/study-spaces/${space.id}/generate-assessment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: modeToUse,
          difficulty: genDifficulty,
          focusGapIds: gapIds,
          customPrompt: opts?.customPrompt ?? (customExamPrompt.trim() || undefined),
          capturedText: opts?.capture?.extractedText,
          imageBase64: opts?.capture?.imageDataUrl,
          provider: aiSettings.provider,
          geminiKey: aiSettings.geminiKey,
          geminiModel: aiSettings.geminiModel,
          anthropicKey: aiSettings.anthropicKey,
          anthropicModel: aiSettings.anthropicModel,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || tr('Assessment generation failed.'));
      setSpace(data.studySpace);
      setLassoState(null);
      if (opts?.autoOpen !== false) {
        setActiveAssessmentId(data.assessment.id);
      } else {
        setSidebarOpen(true);
        setActiveTab('practice');
      }
    } catch (err) {
      showToast(said(err, tr('Failed to generate assessment.')));
    } finally {
      setGeneratingAssessment(false);
    }
  };

  const handlePullCourseExercises = async () => {
    if (!space || pullingExercises) return;
    setPullingExercises(true);
    try {
      const res = await fetch(`/api/study-spaces/${space.id}/pull-exercises`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId: space.linkedCourseId || undefined, studentKey: studentCodeHere(space.studentName) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || tr('Failed to pull course exercises.'));
      setSpace(data.studySpace);
      showToast(
        (data.addedCount > 0
          ? tn(data.addedCount, 'Pulled {n} old quiz/homework exercise set from linked lessons & course!', 'Pulled {n} old quiz/homework exercise sets from linked lessons & course!')
          : tr('All exercises from your linked lessons & course are already in your Practice Bank.')) + (data.waiting ? ` ${waitingTests(data.waiting)}` : '')
      );
    } catch (err) {
      showToast(said(err, tr('Could not pull exercises.')));
    } finally {
      setPullingExercises(false);
    }
  };

  const handleGenerateVisual = async (
    kind: 'dashboard' | 'animation' | 'notes',
    opts?: { capture?: CaptureResult | null; customPrompt?: string }
  ) => {
    if (!space || generatingVisual) return;
    setGeneratingVisual(kind);
    try {
      const res = await fetch(`/api/study-spaces/${space.id}/generate-visual`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind,
          prompt: opts?.customPrompt ?? (visualPrompt.trim() || undefined),
          extractedText: opts?.capture?.extractedText,
          imageBase64: opts?.capture?.imageDataUrl,
          provider: aiSettings.provider,
          geminiKey: aiSettings.geminiKey,
          geminiModel: aiSettings.geminiModel,
          anthropicKey: aiSettings.anthropicKey,
          anthropicModel: aiSettings.anthropicModel,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || tr('Failed to build visualization.'));
      setSpace(data.studySpace);
      setLassoState(null);
      setOpenedArtifact(data.artifact);
    } catch (err) {
      showToast(said(err, tr('Visualization generation failed.')));
    } finally {
      setGeneratingVisual(null);
    }
  };

  const handleBeautifyLasso = async () => {
    if (!lassoState || !currentPage) return;
    setLassoBusy('beautify');
    try {
      const res = await fetch('/api/ai/beautify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: lassoState.capture.imageDataUrl,
          extractedText: lassoState.capture.extractedText,
          subject: space?.subject,
          provider: aiSettings.provider,
          geminiKey: aiSettings.geminiKey,
          geminiModel: aiSettings.geminiModel,
          anthropicKey: aiSettings.anthropicKey,
          anthropicModel: aiSettings.anthropicModel,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.latex) throw new Error(data.error || tr('Beautifier failed.'));
      const mathEl: MathElement = {
        id: `math-${Math.random().toString(36).slice(2, 9)}`,
        kind: 'math',
        x: Math.round(lassoState.rect.x),
        y: Math.round(lassoState.rect.y),
        latex: data.latex,
        label: data.label || tr('Formatted Equation'),
        color: '#312e81',
        fontSize: 28,
        createdAt: Date.now(),
      };
      const r = lassoState.rect;
      mutateSpaceLocally((prev) => ({
        ...prev,
        pages: prev.pages.map((p) => {
          if (p.id !== currentPage.id) return p;
          const remaining = p.elements.filter((el) => {
            if (el.kind === 'stroke') {
              return !el.points.some(
                (pt) => pt.x >= r.x && pt.x <= r.x + r.w && pt.y >= r.y && pt.y <= r.y + r.h
              );
            }
            return true;
          });
          return { ...p, elements: [...remaining, mathEl] };
        }),
      }));
      setLassoState(null);
      setActiveTool('pen');
    } catch (err) {
      showToast(said(err, tr('Beautify failed.')));
    } finally {
      setLassoBusy(null);
    }
  };

  const handleSavePastedNotes = async ({
    title,
    notesText,
    formulasText,
  }: {
    title: string;
    notesText: string;
    formulasText: string;
  }) => {
    const keyPoints = notesText
      .split(/\n+/)
      .map((l) => l.trim())
      .filter((l) => l.length >= 6)
      .slice(0, 12);
    const formulas = formulasText
      .split(/\n+/)
      .map((f) => f.trim())
      .filter(Boolean)
      .slice(0, 8);
    const note: StudyImportedNote = {
      id: `snote-${Math.random().toString(36).slice(2, 9)}`,
      title,
      sourceKind: 'pasted_notes',
      summary: keyPoints.slice(0, 2).join(' ') || notesText.slice(0, 220),
      keyPoints,
      formulas,
      examSignals: [],
      rawText: notesText.slice(0, 3000),
      importedAt: Date.now(),
    };
    mutateSpaceLocally((prev) => ({
      ...prev,
      importedNotes: [note, ...prev.importedNotes],
    }));
    setSidebarOpen(true);
    setActiveTab('gaps');
    showToast(tr('Saved "{title}" into your imported study notes!', { title }));
  };

  const handleSmartBookImport = (result: SmartSourceImportResult) => {
    const srcNote: StudyImportedNote = {
      id: `snote-${Math.random().toString(36).slice(2, 9)}`,
      title: result.source.title,
      sourceKind: 'pdf_or_book',
      summary: result.source.summary,
      keyPoints: result.source.keyConcepts,
      formulas: result.source.formulas,
      examSignals: [],
      rawText: result.source.rawTextSnippet,
      importedAt: Date.now(),
    };

    const pulledQuiz: StudyAssessment | null = result.quizArtifact
      ? {
          id: `sass-${Math.random().toString(36).slice(2, 9)}`,
          mode: 'quick_quiz',
          title: result.quizArtifact.title,
          difficulty: 'standard',
          timeLimitMinutes: null,
          targetGapIds: [],
          sourceOrigin: 'pulled_lesson_quiz',
          sourceLabel: `Reading:${result.source.id}`,
          providerUsed: result.quizArtifact.providerUsed,
          createdAt: Date.now(),
          attempts: [],
          questions: result.quizArtifact.questions.map((q, i) => ({
            id: `rbq-${i + 1}-${Math.random().toString(36).slice(2, 6)}`,
            topic: result.source.keyConcepts[0] || result.source.title.slice(0, 36),
            type: q.type === 'tf' ? 'tf' : 'mcq',
            prompt: q.prompt,
            options: q.options,
            correctIndex: q.correctIndex,
            sampleAnswer: q.options[q.correctIndex] || '',
            explanation: q.explanation,
            points: 2,
            difficulty: 'standard',
          })),
        }
      : null;

    mutateSpaceLocally((prev) => ({
      ...prev,
      pages: [...prev.pages, ...result.pages],
      currentPageId: result.pages[0]?.id || prev.currentPageId,
      importedNotes: [srcNote, ...prev.importedNotes],
      assessments: pulledQuiz ? [pulledQuiz, ...prev.assessments] : prev.assessments,
    }));
    showToast(
      pulledQuiz
        ? tn(result.pages.length, 'Imported “{title}” ({n} slide + notes + check quiz)!', 'Imported “{title}” ({n} slides + notes + check quiz)!', { title: result.source.title })
        : tn(result.pages.length, 'Imported “{title}” ({n} slide + notes)!', 'Imported “{title}” ({n} slides + notes)!', { title: result.source.title })
    );
  };

  if (loadError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md w-full rounded-2xl border border-rose-200 bg-white p-6 text-center space-y-4 shadow-modal">
          <AlertTriangle className="h-10 w-10 text-rose-600 mx-auto" />
          <h2 className="text-base font-semibold text-slate-900">{tr('Unable to Open Study Lab')}</h2>
          <p className="text-xs text-slate-600">{loadError}</p>
          <button
            type="button"
            onClick={onExit}
            className="h-9 rounded-lg bg-indigo-600 px-5 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            {tr('Back to LuminaBoard')}
          </button>
        </div>
      </div>
    );
  }

  if (loading || !space || !currentPage) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="flex items-center gap-3 text-sm font-medium text-slate-700">
          <Loader2 className="h-5 w-5 animate-spin text-emerald-700" />
          <span>{tr('Loading your Self-Study Whiteboard...')}</span>
        </div>
      </div>
    );
  }

  const pageWidgets = space.pinnedWidgets.filter((w) => w.pageId === currentPage.id);
  const currentIdx = Math.max(
    0,
    space.pages.findIndex((p) => p.id === currentPage.id)
  );
  const compactSlides = space.pages.length <= 4;
  const flashcardsMasteredCount = flashcards.filter(
    (c) => c.confidence === 'good' || c.confidence === 'easy'
  ).length;

  const nextStep =
    space.importedNotes.length === 0 &&
    !space.pages.some((p) => p.elements.length > 0)
      ? {
          title: tr('Step 1: Import your lesson notes or slides'),
          cta: tr('Import Notes'),
          action: () => setShowImportModal(true),
        }
      : openGaps.length > 0
      ? {
          title: tn(openGaps.length, 'Next: Close {n} open gap with a targeted drill', 'Next: Close {n} open gaps with a targeted drill'),
          cta: tr('Drill Gaps'),
          action: () =>
            void handleGenerateAssessment({
              mode: 'gap_drill',
              focusGapIds: openGaps.map((g) => g.id),
            }),
        }
      : flashcards.length === 0
      ? {
          title: tr('Next: Build active-recall flashcards from notes'),
          cta: tr('Build Cards'),
          action: () => void handleGenerateFlashcards(),
        }
      : space.assessments.length === 0
      ? {
          title: tr('Next: Take a Practice Test to test exam readiness'),
          cta: tr('Start Test'),
          action: () => {
            setSidebarOpen(true);
            setActiveTab('practice');
          },
        }
      : {
          title: tr('All set! Review flashcards or print your Cheat Sheet'),
          cta: tr('Print Sheet'),
          action: () => printStudyLabCheatSheet(space),
        };

  return (
    <div className="h-screen flex flex-col bg-slate-100 overflow-hidden">
      {/* Slim h-12 Single-Row Study Studio Header */}
      {showLabs && (
        <Sheet title={tr('Laboratory')} onClose={() => setShowLabs(false)}>
          <LabGallery dense suggested={labsForLesson(space.lesson)} onPick={openLab} />
        </Sheet>
      )}
      <header className="h-12 flex-shrink-0 bg-white border-b border-slate-200 px-3 flex items-center justify-between gap-2 z-50 whitespace-nowrap">
        {/* Left: Back + Title + Mastery + Save state */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onExit}
            title={tr('Back to LuminaBoard Studio')}
            aria-label={tr('Back to Studio')}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 flex-shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-700 text-white flex-shrink-0 max-sm:hidden">
            <GraduationCap className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex items-center gap-2">
            <input
              value={space.title}
              onChange={(e) =>
                mutateSpaceLocally((prev) => ({ ...prev, title: e.target.value }))
              }
              aria-label={tr('Study whiteboard title')}
              className="w-full min-w-0 sm:w-52 truncate rounded-md border border-transparent bg-transparent px-1.5 py-0.5 text-sm font-semibold text-slate-900 hover:border-slate-200 focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
            <LessonChip lesson={space.lesson} onOpenLab={openLab} />
            <button
              type="button"
              onClick={() => {
                setSidebarOpen(true);
                setActiveTab('gaps');
              }}
              className={`hidden md:inline-flex h-6 items-center gap-1 rounded-full border px-2 text-[11px] font-semibold tabular-nums ${
                openGaps.length > 0
                  ? 'border-rose-200 bg-rose-50 text-rose-700'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800'
              }`}
            >
              <Target className="h-3 w-3" />
              {openGaps.length}{' '}{tr('Open /')}{' '}{masteredGaps.length}{' '}{tr('Mastered')}
            </button>
            <span className="hidden 2xl:inline-block text-[11px] font-medium text-slate-500">
              {saveStatus === 'saving'
                ? tr('Saving...')
                : saveStatus === 'dirty'
                ? tr('Edited')
                : tr('Saved')}
            </span>
          </div>
        </div>

        {/* Center: Docked Slide Switcher */}
        <div className="hidden lg:flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-0.5 relative">
          {compactSlides ? (
            space.pages.map((p, idx) => (
              <button
                key={p.id}
                type="button"
                onClick={() =>
                  mutateSpaceLocally((prev) => ({ ...prev, currentPageId: p.id }))
                }
                className={`h-7 rounded-lg px-2.5 text-xs font-medium max-w-[140px] truncate transition-colors ${
                  p.id === currentPage.id
                    ? 'bg-white text-slate-900 shadow-surface font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {idx + 1}. {p.title}
              </button>
            ))
          ) : (
            <>
              <button aria-label={tr('Previous slide')}
                type="button"
                disabled={currentIdx === 0}
                onClick={() =>
                  mutateSpaceLocally((prev) => ({
                    ...prev,
                    currentPageId: prev.pages[currentIdx - 1].id,
                  }))
                }
                className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 hover:bg-white disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setShowSlideDropdown((v) => !v)}
                className="inline-flex h-7 items-center gap-1 rounded-lg bg-white px-2.5 text-xs font-semibold text-slate-900 shadow-surface"
              >
                <span className="max-w-[140px] truncate">
                  {currentIdx + 1}/{space.pages.length} · {currentPage.title}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
              </button>
              <button aria-label={tr('Next slide')}
                type="button"
                disabled={currentIdx >= space.pages.length - 1}
                onClick={() =>
                  mutateSpaceLocally((prev) => ({
                    ...prev,
                    currentPageId: prev.pages[currentIdx + 1].id,
                  }))
                }
                className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 hover:bg-white disabled:opacity-40"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
              {showSlideDropdown && (
                <div className="absolute top-full left-0 mt-1.5 w-60 rounded-xl border border-slate-200 bg-white p-1.5 shadow-float z-50 max-h-60 overflow-y-auto">
                  {space.pages.map((p, idx) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        mutateSpaceLocally((prev) => ({ ...prev, currentPageId: p.id }));
                        setShowSlideDropdown(false);
                      }}
                      className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs ${
                        p.id === currentPage.id
                          ? 'bg-indigo-50 font-semibold text-indigo-700'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span className="font-mono text-slate-400">{idx + 1}.</span>
                      <span className="truncate">{p.title}</span>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
          <button
            type="button"
            onClick={() => {
              const np: BoardPage = {
                id: `spage-${Math.random().toString(36).slice(2, 9)}`,
                title: tr('Notes Page {v}', { v: space.pages.length + 1 }),
                background: currentPage.background,
                elements: [],
                createdAt: Date.now(),
              };
              mutateSpaceLocally((prev) => ({
                ...prev,
                pages: [...prev.pages, np],
                currentPageId: np.id,
              }));
            }}
            className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-indigo-600 hover:bg-white"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{tr('Slide')}</span>
          </button>
        </div>

        {/* Right: 4 Compact Study Actions */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowImportModal(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="max-sm:sr-only">{tr('Import Notes')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSidebarOpen(true);
              setActiveTab('practice');
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800"
          >
            <FileCheck2 className="h-3.5 w-3.5" />
            <span className="max-sm:sr-only">{tr('Quiz & Exams')}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAISettings(true)}
            title={tr('AI Provider Settings')}
            aria-label={tr('AI Provider Settings')}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
          >
            <Cpu className="h-4 w-4 text-indigo-600" />
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setShowExportMenu((v) => !v)}
              title={tr('Export Study Cheat Sheet')}
              aria-label={tr('Export Study Cheat Sheet')}
              className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                showExportMenu
                  ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Printer className="h-4 w-4" />
            </button>
            {showExportMenu && (
              <div className="absolute right-0 mt-2 w-52 rounded-xl border border-slate-200 bg-white p-1.5 shadow-float z-50 space-y-1 text-xs">
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  {tr('Study Cheat Sheet')}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowExportMenu(false);
                    printStudyLabCheatSheet(space);
                  }}
                  className="flex h-8 w-full items-center gap-2 rounded-lg px-2.5 font-medium text-slate-700 hover:bg-slate-100"
                >
                  <Printer className="h-3.5 w-3.5 text-indigo-600" />
                  <span>{tr('Print / Save as PDF')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowExportMenu(false);
                    downloadStudyLabMarkdown(space);
                  }}
                  className="flex h-8 w-full items-center gap-2 rounded-lg px-2.5 font-medium text-slate-700 hover:bg-slate-100"
                >
                  <Download className="h-3.5 w-3.5 text-emerald-700" />
                  <span>{tr('Download Markdown (.md)')}</span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowTourModal(true)}
            title={tr('Study Lab Guide & Shortcuts (?)')}
            aria-label={tr('Open Study Lab Guide')}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-indigo-700"
          >
            <HelpCircle className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            title={tr('Toggle Study Coach Sidebar')}
            aria-label={tr('Toggle Study Coach Sidebar')}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
          >
            {sidebarOpen ? (
              <PanelRightClose className="h-4 w-4" />
            ) : (
              <PanelRightOpen className="h-4 w-4" />
            )}
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="relative flex-1 flex min-h-0 overflow-hidden">
        <div className="relative flex-1 flex flex-col min-w-0">
          {bannerMessage && (
            <div className="absolute top-3 left-3 z-40 flex items-center gap-2 rounded-xl border border-emerald-200 bg-white px-3.5 py-2 text-xs font-semibold text-emerald-800 shadow-float">
              <CheckCircle2 className="h-4 w-4 text-emerald-700" />
              <span>{bannerMessage}</span>
              <button aria-label={tr('Close')}
                type="button"
                onClick={() => setBannerMessage(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {importingFiles && (
            <div className="absolute top-14 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 rounded-full bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white shadow-float">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>{tr('Importing slides onto study whiteboard...')}</span>
            </div>
          )}

          <div className="flex-1 min-h-0">
            <WhiteboardCanvas
              ref={canvasRef}
              mode="teacher"
              background={currentPage.background}
              elements={currentPage.elements}
              activeTool={activeTool}
              activeColor={activeColor}
              strokeWidth={strokeWidth}
              palmRejection={palmRejection}
              smartShapes={smartShapes}
              fillShapes={fillShapes}
              stickyColor={stickyColor}
              pinnedWidgets={pageWidgets}
              artifacts={space.visualizations}
              drawOverWidgets={drawOverWidgets}
              onUpdateWidget={(widgetId, patch) => {
                mutateSpaceLocally((prev) => ({
                  ...prev,
                  pinnedWidgets: prev.pinnedWidgets.map((w) =>
                    w.id === widgetId ? { ...w, ...patch } : w
                  ),
                }));
              }}
              onUnpinWidget={(widgetId) => {
                mutateSpaceLocally((prev) => ({
                  ...prev,
                  pinnedWidgets: prev.pinnedWidgets.filter((w) => w.id !== widgetId),
                }));
              }}
              onExpandArtifact={(artifactId) => {
                const art = space.visualizations.find((v) => v.id === artifactId);
                if (art) setOpenedArtifact(art);
              }}
              onStrokeEnd={(stroke: StrokeElement) => handleAddElement(stroke)}
              onElementAdd={(element: BoardElement) => handleAddElement(element)}
              onElementDelete={(id: string) => handleDeleteElement(id)}
              onLassoComplete={(rect, anchor, capture) =>
                setLassoState({ rect, anchor, capture })
              }
              onDropFiles={(files) => void handleImportFiles(files)}
            />
          </div>

          {/* Floating Study Dock (z-40 above pinned widgets z-25) */}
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
              onChangeBackground={(bg: BoardBackground) => {
                mutateSpaceLocally((prev) => ({
                  ...prev,
                  pages: prev.pages.map((p) =>
                    p.id === currentPage.id ? { ...p, background: bg } : p
                  ),
                }));
              }}
              palmRejection={palmRejection}
              onTogglePalmRejection={() => setPalmRejection((v) => !v)}
              smartShapes={smartShapes}
              onToggleSmartShapes={() => setSmartShapes((v) => !v)}
              fillShapes={fillShapes}
              onToggleFillShapes={() => setFillShapes((v) => !v)}
              stickyColor={stickyColor}
              onSelectStickyColor={setStickyColor}
              showHeatmap={false}
              unresolvedPinCount={0}
              onToggleHeatmap={() => {}}
              hideHeatmap
              hasPinnedWidgets={pageWidgets.length > 0}
              drawOverWidgets={drawOverWidgets}
              onToggleDrawOverWidgets={() => setDrawOverWidgets((v) => !v)}
              onImportFiles={(files) => void handleImportFiles(files)}
              onPinSubjectToolkit={pinSubjectToolkit}
              onOpenBookImporter={() => setShowBookModal(true)}
              onUndo={handleUndo}
              onClear={handleClearSlide}
            />
          </div>
        </div>

        {/* Right Self-Study AI Coach Sidebar (320-352px) */}
        {sidebarOpen && (
          <aside className="w-80 xl:w-[352px] max-md:absolute max-md:inset-0 max-md:z-40 max-md:w-full flex-shrink-0 border-l border-slate-200 bg-white flex flex-col">
            {/* Exam Readiness & Next Recommended Step Guide */}
            <div className="border-b border-slate-200 bg-gradient-to-r from-emerald-50/80 via-white to-indigo-50/60 px-3.5 py-2.5 space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-slate-700">{tr('Exam Readiness')}</span>
                <span className="font-mono font-bold tabular-nums text-emerald-800">
                  {readinessScorePct}%
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-emerald-700 transition-all duration-300"
                  style={{ width: `${readinessScorePct}%` }}
                />
              </div>
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="truncate text-[11px] font-medium text-slate-600" title={nextStep.title}>
                  {nextStep.title}
                </span>
                <button
                  type="button"
                  onClick={nextStep.action}
                  className="shrink-0 rounded-md bg-slate-900 px-2 py-1 text-[10px] font-semibold text-white hover:bg-indigo-600 transition-colors"
                >
                  {nextStep.cta}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-5 border-b border-slate-200 bg-slate-50 p-1 gap-1">
              {(
                [
                  { id: 'coach' as LabTab, label: tr('Coach'), icon: MessageSquareText, badge: 0 },
                  { id: 'gaps' as LabTab, label: tr('Gaps'), icon: Target, badge: openGaps.length },
                  { id: 'practice' as LabTab, label: tr('Practice'), icon: FileCheck2, badge: 0 },
                  { id: 'visuals' as LabTab, label: tr('Visuals'), icon: BarChart3, badge: 0 },
                  { id: 'plan' as LabTab, label: tr('Plan'), icon: CalendarDays, badge: 0 },
                ] as const
              ).map((t) => {
                const Icon = t.icon;
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    data-testid={`lab-tab-${t.id}`}
                    className={`flex h-9 items-center justify-center gap-1 rounded-lg px-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-emerald-700 text-white shadow-surface'
                        : 'text-slate-600 hover:bg-white hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-3 w-3 shrink-0" />
                    <span>{t.label}</span>
                    {t.badge > 0 && (
                      <span
                        className={`rounded-full px-1 py-[1px] text-[10px] leading-tight font-bold ${
                          active ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {t.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {activeTab === 'plan' && <StudyPlanPanel studySpaceId={space.id} version={space.updatedAt} />}

            {/* TAB 1: LESSON-GROUNDED AI COACH */}
            {activeTab === 'coach' && (
              <div className="flex-1 flex flex-col min-h-0 p-3.5 gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <span>{tr('Explanation Style')}</span>
                    <button
                      type="button"
                      disabled={gradingSteps}
                      onClick={() => void handleGradeSteps()}
                      className="inline-flex h-6 items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 text-[10px] font-bold normal-case tracking-normal text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                      title={tr('Analyze derivation steps currently drawn or typed on this slide')}
                    >
                      {gradingSteps ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-3 w-3" />
                      )}
                      <span>{gradingSteps ? tr('Auditing...') : tr('Check Board Steps')}</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-4 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1">
                    {(
                      [
                        { id: 'step_by_step' as ExplainStyle, label: tr('Steps') },
                        { id: 'analogy' as ExplainStyle, label: tr('Analogy') },
                        { id: 'socratic' as ExplainStyle, label: tr('Socratic') },
                        { id: 'exam_traps' as ExplainStyle, label: tr('Traps') },
                      ] as const
                    ).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setExplainStyle(s.id)}
                        className={`h-7 rounded-lg text-[11px] font-semibold transition-colors ${
                          explainStyle === s.id
                            ? 'bg-white text-slate-900 shadow-surface'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                {stepGradeResult && (
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3 space-y-2 max-h-56 overflow-y-auto custom-scrollbar">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                          <span>{tr('Step-by-Step Audit')}</span>
                          <span
                            className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                              stepGradeResult.overallStatus === 'correct'
                                ? 'bg-emerald-100 text-emerald-800'
                                : stepGradeResult.overallStatus === 'needs_fix'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {stepGradeResult.firstDivergenceStep
                              ? tr('Check Step {firstDivergenceStep}', { firstDivergenceStep: stepGradeResult.firstDivergenceStep })
                              : stepGradeResult.overallStatus === 'needs_fix' ? tr('Needs a fix') : tr('Not finished')}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-700 leading-snug">
                          {renderRichMathText(stepGradeResult.summary)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setStepGradeResult(null)}
                        aria-label={tr('Close step audit')}
                        className="text-slate-400 hover:text-slate-700"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      {stepGradeResult.steps.map((st) => (
                        <div
                          key={st.stepNumber}
                          className={`rounded-lg border px-2.5 py-1.5 text-[11px] ${
                            st.status === 'correct'
                              ? 'border-emerald-200 bg-white'
                              : st.status === 'warning'
                              ? 'border-amber-200 bg-amber-50/70'
                              : 'border-rose-200 bg-rose-50/70'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 font-semibold text-slate-900">
                            <span className="truncate">
                              {tr('Step')}{' '}{st.stepNumber}: {st.studentWork}
                            </span>
                            <span
                              className={`shrink-0 text-[10px] uppercase ${
                                st.status === 'correct'
                                  ? 'text-emerald-700'
                                  : st.status === 'warning'
                                  ? 'text-amber-800'
                                  : 'text-rose-700'
                              }`}
                            >
                              {st.status === 'correct' ? tr('OK') : st.status === 'warning' ? tr('Careful') : tr('Mistake')}
                            </span>
                          </div>
                          <div className="mt-0.5 text-slate-600 leading-snug">
                            {renderRichMathText(st.feedback)}
                          </div>
                        </div>
                      ))}
                    </div>

                    {stepGradeResult.firstDivergenceStep !== null && <CheckedByApp />}

                    <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => setShowNextStepHint((v) => !v)}
                        className="text-[11px] font-semibold text-amber-800 hover:underline"
                      >
                        {showNextStepHint ? tr('Hide Next Hint') : tr('Reveal Next-Step Hint')}
                      </button>
                      {stepGradeResult.detectedGapTopic && (
                        <button
                          type="button"
                          onClick={() => {
                            const topic = stepGradeResult.detectedGapTopic!;
                            mutateSpaceLocally((prev) => {
                              if (
                                prev.gaps.some(
                                  (g) =>
                                    g.status === 'open' &&
                                    g.topic.toLowerCase() === topic.toLowerCase()
                                )
                              ) {
                                return prev;
                              }
                              return {
                                ...prev,
                                gaps: [
                                  {
                                    id: `gap-${Math.random().toString(36).slice(2, 9)}`,
                                    topic,
                                    description: stepGradeResult.nextHint,
                                    source: 'student_added',
                                    status: 'open',
                                    attempts: 0,
                                    createdAt: Date.now(),
                                  },
                                  ...prev.gaps,
                                ],
                              };
                            });
                            showToast(tr('Logged "{topic}" into Knowledge Gaps!', { topic }));
                          }}
                          className="rounded-md border border-rose-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-rose-700 hover:bg-rose-50"
                        >
                          {tr('+ Log Gap')}
                        </button>
                      )}
                    </div>
                    {showNextStepHint && (
                      <div className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900">
                        {renderRichMathText(stepGradeResult.nextHint)}
                      </div>
                    )}
                  </div>
                )}

                {/* Chat Transcript */}
                <div className="flex-1 min-h-0 overflow-y-auto space-y-2.5 pr-1 custom-scrollbar">
                  {space.tutorMessages.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
                      <div className="text-xs font-semibold text-slate-900">
                        {tr('Explain concepts from your imported notes')}
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {tx('Ask a question below or use {aiLasso} on any equation on your whiteboard.', { aiLasso: <strong>{tr('AI Lasso')}</strong> })}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          tr('Summarize key rules from {subject}', { subject: space.subject }),
                          openGaps[0]
                            ? tr('Explain “{topic}” simply', { topic: openGaps[0].topic })
                            : tr('What exam traps should I avoid?'),
                          tr('Walk me through the main formula step by step'),
                        ].map((chip) => (
                          <button
                            key={chip}
                            type="button"
                            onClick={() => void askCoach(chip)}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left text-[11px] font-medium text-slate-700 hover:border-emerald-300 hover:text-emerald-800"
                          >
                            {chip}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    space.tutorMessages.map((msg) => (
                      <div
                        key={msg.id}
                        className={`rounded-xl px-3 py-2.5 text-xs leading-relaxed ${
                          msg.role === 'student'
                            ? 'ml-6 bg-indigo-600 text-white'
                            : 'mr-2 border border-slate-200 bg-slate-50 text-slate-800'
                        }`}
                      >
                        {msg.thumbnail && (
                          <img
                            src={msg.thumbnail}
                            alt={tr('Captured board snippet')}
                            className="mb-2 max-h-24 rounded-lg border border-white/30 object-contain"
                          />
                        )}
                        <div className="whitespace-pre-wrap">
                          {msg.role === 'tutor' ? renderRichMathText(msg.text) : msg.text}
                        </div>
                      </div>
                    ))
                  )}
                  {lastCitedNotes.length > 0 && space.tutorMessages.length > 0 && (
                    <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-2 text-[11px] text-indigo-900">
                      <div className="font-semibold text-indigo-700">{tr('Grounded in imported notes:')}</div>
                      {lastCitedNotes.map((c, idx) => (
                        <div key={idx} className="truncate text-indigo-800">
                          • {c}
                        </div>
                      ))}
                    </div>
                  )}
                  {coachLoading && (
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-700" />
                      <span>{tr('Reviewing your notes...')}</span>
                    </div>
                  )}
                  <div ref={chatBottomRef} />
                </div>

                {/* Pending Lasso Preview + Composer Pinned at Bottom */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void askCoach(
                      coachInput.trim() ||
                        tr('Explain the highlighted section on my study board using my notes.')
                    );
                  }}
                  className="space-y-2 border-t border-slate-200 pt-2.5"
                >
                  {pendingCapture && (
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-[11px] text-indigo-800">
                      <span className="truncate font-medium">{tr('Board region attached')}</span>
                      <button aria-label={tr('Close')}
                        type="button"
                        onClick={() => setPendingCapture(null)}
                        className="text-indigo-600 hover:text-indigo-900"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                  <div className="flex gap-1.5">
                    <input
                      value={coachInput}
                      onChange={(e) => setCoachInput(e.target.value)}
                      placeholder={tr('Ask about any note, gap, or formula...')}
                      className="h-9 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-emerald-700 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={coachLoading}
                      aria-label={tr('Ask AI Coach')}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-50"
                    >
                      <Send className="h-4 w-4" />
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* TAB 2: KNOWLEDGE GAPS + IMPORTED LESSON NOTES */}
            {activeTab === 'gaps' && (
              <div className="flex-1 overflow-y-auto custom-scrollbar p-3.5 space-y-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900">
                      {tr('Open Knowledge Gaps (')}{openGaps.length})
                    </span>
                    <button
                      type="button"
                      disabled={generatingAssessment}
                      onClick={() =>
                        void handleGenerateAssessment({
                          mode: 'gap_drill',
                          focusGapIds: openGaps.map((g) => g.id),
                        })
                      }
                      className="inline-flex h-7 items-center gap-1 rounded-lg bg-rose-600 px-2.5 text-[11px] font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                    >
                      <Target className="h-3 w-3" />
                      <span>{tr('Drill All Open Gaps')}</span>
                    </button>
                  </div>

                  {/* Quick Add Gap */}
                  <div className="flex gap-1.5">
                    <input
                      value={newGapTopic}
                      onChange={(e) => setNewGapTopic(e.target.value)}
                      placeholder={tr('Log a weak topic...')}
                      className="h-8 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-600 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={!newGapTopic.trim()}
                      onClick={() => {
                        const gap: StudyGap = {
                          id: `gap-${Math.random().toString(36).slice(2, 9)}`,
                          topic: newGapTopic.trim(),
                          description:
                            newGapDesc.trim() ||
                            tr('Manually flagged for targeted AI review & drilling.'),
                          source: 'student_added',
                          status: 'open',
                          attempts: 0,
                          createdAt: Date.now(),
                        };
                        mutateSpaceLocally((prev) => ({
                          ...prev,
                          gaps: [gap, ...prev.gaps],
                        }));
                        setNewGapTopic('');
                        setNewGapDesc('');
                      }}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>{tr('Add')}</span>
                    </button>
                  </div>
                </div>

                {openGaps.length === 0 ? (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-center text-xs text-emerald-800">
                    {tr('No open gaps! Generate a Practice Test or Timed Mock Exam to verify full mastery.')}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {openGaps.map((g) => (
                      <div
                        key={g.id}
                        className="rounded-xl border border-rose-200 bg-white p-3 space-y-2 shadow-surface"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-xs font-semibold text-slate-900">{g.topic}</div>
                            <p className="mt-0.5 text-[11px] text-slate-600">{g.description}</p>
                          </div>
                          <span className="shrink-0 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                            {g.source === 'lesson_confusion'
                              ? tr('Lesson Hotspot')
                              : g.source === 'missed_question'
                              ? tr('Missed Test')
                              : tr('Flagged')}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              void askCoach(tr('Explain “{topic}” thoroughly ({description})', { topic: g.topic, description: g.description }))
                            }
                            className="h-7 rounded-lg border border-indigo-200 bg-indigo-50 px-2 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100"
                          >
                            {tr('Explain')}
                          </button>
                          <button
                            type="button"
                            disabled={generatingAssessment}
                            onClick={() =>
                              void handleGenerateAssessment({
                                mode: 'gap_drill',
                                focusGapIds: [g.id],
                              })
                            }
                            className="h-7 rounded-lg border border-rose-200 bg-rose-50 px-2 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                          >
                            {tr('Quiz Gap')}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              mutateSpaceLocally((prev) => ({
                                ...prev,
                                gaps: prev.gaps.map((item) =>
                                  item.id === g.id
                                    ? { ...item, status: 'mastered', masteredAt: Date.now() }
                                    : item
                                ),
                              }))
                            }
                            className="h-7 rounded-lg border border-emerald-200 bg-emerald-50 px-2 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                          >
                            <Check className="inline h-3 w-3 mr-0.5" />
                            {tr('Mastered')}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {masteredGaps.length > 0 && (
                  <div className="border-t border-slate-200 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowMasteredGaps((v) => !v)}
                      className="flex w-full items-center justify-between text-xs font-semibold text-emerald-800"
                    >
                      <span>{tr('Mastered Topics (')}{masteredGaps.length})</span>
                      <ChevronDown
                        className={`h-4 w-4 transition-transform ${
                          showMasteredGaps ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {showMasteredGaps && (
                      <div className="mt-2 space-y-1.5">
                        {masteredGaps.map((mg) => (
                          <div
                            key={mg.id}
                            className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50/60 px-2.5 py-1.5 text-xs"
                          >
                            <span className="font-medium text-emerald-900">{mg.topic}</span>
                            <button
                              type="button"
                              onClick={() =>
                                mutateSpaceLocally((prev) => ({
                                  ...prev,
                                  gaps: prev.gaps.map((item) =>
                                    item.id === mg.id ? { ...item, status: 'open' } : item
                                  ),
                                }))
                              }
                              className="text-[11px] font-semibold text-slate-600 hover:text-slate-900"
                            >
                              {tr('Reopen')}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Imported Lesson Notes Library */}
                <div className="space-y-2 border-t border-slate-200 pt-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      {tr('Imported Lesson Notes (')}{space.importedNotes.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowImportModal(true)}
                      className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                    >
                      {tr('+ Import')}
                    </button>
                  </div>
                  {space.importedNotes.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500">
                      {tr('Import a class lesson, PDF chapter, or pasted study notes to ground your AI Study Coach & Exam Generator.')}
                    </div>
                  ) : (
                    space.importedNotes.map((n) => (
                      <div
                        key={n.id}
                        className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900 truncate">{n.title}</span>
                          {n.roomCode && (
                            <span className="rounded bg-white border border-slate-200 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-700">
                              {n.roomCode}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-600 leading-relaxed">{n.summary}</p>
                        {n.formulas.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-0.5">
                            {n.formulas.slice(0, 3).map((f, fi) => (
                              <span
                                key={fi}
                                className="rounded-md border border-indigo-200 bg-white px-2 py-0.5 font-mono text-[10px] text-indigo-800"
                              >
                                {f}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* TAB 3: QUIZ, PRACTICE TESTS, MOCK EXAMS & OLD EXERCISES */}
            {activeTab === 'practice' && (
              <div className="flex-1 overflow-y-auto custom-scrollbar p-3.5 space-y-4">
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3 space-y-2.5">
                  <div className="text-xs font-semibold text-slate-900">
                    {tr('Generate New AI Assessment')}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: 'quick_quiz' as AssessmentMode, label: tr('Quick Quiz (4 Q)') },
                        { id: 'gap_drill' as AssessmentMode, label: tr('Gap Drill (5 Q)') },
                        { id: 'practice_test' as AssessmentMode, label: tr('Practice Test (8 Q)') },
                        { id: 'mock_exam' as AssessmentMode, label: tr('Mock Exam (12 Q)') },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setGenMode(m.id)}
                        className={`h-8 rounded-lg border px-2 text-[11px] font-semibold transition-colors ${
                          genMode === m.id
                            ? 'border-indigo-600 bg-indigo-600 text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: 'foundations' as DifficultyLevel, label: tr('Foundations') },
                        { id: 'standard' as DifficultyLevel, label: tr('Standard') },
                        { id: 'exam_challenge' as DifficultyLevel, label: tr('Challenge') },
                      ] as const
                    ).map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => setGenDifficulty(d.id)}
                        className={`h-7 rounded-lg text-[11px] font-semibold transition-colors ${
                          genDifficulty === d.id
                            ? 'bg-slate-900 text-white'
                            : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>

                  <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={focusOpenGapsOnly}
                      onChange={(e) => setFocusOpenGapsOnly(e.target.checked)}
                      className="h-3.5 w-3.5 rounded accent-indigo-600"
                    />
                    <span>{tr('Emphasize open knowledge gaps (')}{openGaps.length})</span>
                  </label>

                  <input
                    value={customExamPrompt}
                    onChange={(e) => setCustomExamPrompt(e.target.value)}
                    placeholder={tr('Optional topic focus (e.g. energy conservation graphs)')}
                    className="h-8 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-600 focus:outline-none"
                  />

                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      disabled={generatingAssessment}
                      onClick={() => void handleGenerateAssessment()}
                      className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                    >
                      {generatingAssessment ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {generatingAssessment ? tr('Building...') : tr('Generate & Launch')}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={pullingExercises}
                      onClick={() => void handlePullCourseExercises()}
                      title={tr('Pull old quizzes and homework from linked course or lessons')}
                      className="inline-flex h-9 items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 disabled:opacity-50"
                    >
                      {pullingExercises ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Download className="h-3.5 w-3.5" />
                      )}
                      <span>{tr('Pull Old')}</span>
                    </button>
                  </div>
                </div>

                {/* Active-Recall Flashcards Card */}
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                      <Layers className="h-3.5 w-3.5 text-emerald-700" />
                      <span>{tr('Active-Recall Flashcards')}</span>
                    </div>
                    <span className="font-mono text-[11px] font-semibold text-emerald-800">
                      {flashcardsMasteredCount}/{flashcards.length}{' '}{tr('mastered')}
                    </span>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowFlashcards(true)}
                      className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-2.5 text-xs font-semibold text-white hover:bg-emerald-800"
                    >
                      <Layers className="h-3.5 w-3.5" />
                      <span>
                        {flashcards.length > 0 ? tr('Flip Deck ({flashcardsCount})', { flashcardsCount: flashcards.length }) : tr('Open Studio')}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={generatingFlashcards}
                      onClick={() => void handleGenerateFlashcards()}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 disabled:opacity-50"
                    >
                      {generatingFlashcards ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      <span>{tr('AI Build')}</span>
                    </button>
                  </div>
                </div>

                {/* Practice Bank List */}
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    {tr('Practice Bank (')}{space.assessments.length})
                  </div>
                  {space.assessments.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 p-5 text-center text-xs text-slate-500">
                      {tr('Generate a Quiz / Mock Exam above or pull old exercises from your course!')}
                    </div>
                  ) : (
                    space.assessments.map((ass) => {
                      const bestPct =
                        ass.attempts.length > 0
                          ? Math.max(...ass.attempts.map((a) => a.percentage))
                          : null;
                      return (
                        <div
                          key={ass.id}
                          className="rounded-xl border border-slate-200 bg-white p-3 space-y-2 shadow-surface"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-semibold">
                                <span
                                  className={`rounded-md px-1.5 py-0.5 uppercase ${
                                    ass.sourceOrigin === 'ai_generated'
                                      ? 'bg-indigo-50 text-indigo-700'
                                      : 'bg-emerald-50 text-emerald-800'
                                  }`}
                                >
                                  {ass.sourceOrigin === 'pulled_homework'
                                    ? tr('Old Homework')
                                    : ass.sourceOrigin === 'pulled_lesson_quiz'
                                    ? tr('Lesson Quiz')
                                    : ass.mode.replace('_', ' ')}
                                </span>
                                <span className="text-slate-500">
                                  {ass.questions.length}{' '}{tr('Qs')}
                                  {ass.timeLimitMinutes ? ` · ${ass.timeLimitMinutes}m` : ''}
                                </span>
                              </div>
                              <div className="mt-1 text-xs font-semibold text-slate-900">
                                {ass.title}
                              </div>
                            </div>
                            {bestPct !== null && (
                              <span className="shrink-0 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-800">
                                <Award className="inline h-3 w-3 mr-0.5" />
                                {bestPct}%
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => setActiveAssessmentId(ass.id)}
                            className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 text-xs font-semibold text-white hover:bg-indigo-600 transition-colors"
                          >
                            <PlayCircle className="h-3.5 w-3.5" />
                            <span>
                              {ass.attempts.length > 0 ? tr('Retry Practice') : tr('Start Practice')}
                            </span>
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* TAB 4: VISUALIZATIONS, SIMULATIONS & FLASHCARDS */}
            {activeTab === 'visuals' && (
              <div className="flex-1 overflow-y-auto custom-scrollbar p-3.5 space-y-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
                  <div className="text-xs font-semibold text-slate-900">
                    {tr('Interactive Visual Practice from Lesson Notes')}
                  </div>
                  <input
                    value={visualPrompt}
                    onChange={(e) => setVisualPrompt(e.target.value)}
                    placeholder={tr('Optional focus (e.g. compare launch angle curves)')}
                    className="h-8 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-emerald-700 focus:outline-none"
                  />
                  <div className="grid grid-cols-1 gap-1.5">
                    <button
                      type="button"
                      disabled={generatingVisual !== null}
                      onClick={() => void handleGenerateVisual('dashboard')}
                      className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                    >
                      {generatingVisual === 'dashboard' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <BarChart3 className="h-3.5 w-3.5" />
                      )}
                      <span>{tr('Build Interactive Formula Graph')}</span>
                    </button>
                    <button
                      type="button"
                      disabled={generatingVisual !== null}
                      onClick={() => void handleGenerateVisual('animation')}
                      className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                    >
                      {generatingVisual === 'animation' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <PlayCircle className="h-3.5 w-3.5" />
                      )}
                      <span>{tr('Build Interactive Simulation')}</span>
                    </button>
                    <button
                      type="button"
                      disabled={generatingVisual !== null}
                      onClick={() => void handleGenerateVisual('notes')}
                      className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                    >
                      {generatingVisual === 'notes' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <BookOpen className="h-3.5 w-3.5 text-amber-700" />
                      )}
                      <span>{tr('Generate 3D Flashcards & Summary')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowFlashcards(true)}
                      className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                    >
                      <Layers className="h-3.5 w-3.5" />
                      <span>{tr('Open Flashcards Studio (')}{flashcards.length})</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    {tr('My Study Visualizations (')}{space.visualizations.length})
                  </div>
                  {space.visualizations.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 p-5 text-center text-xs text-slate-500">
                      {tr('Generate interactive graphs, physics/math simulations, or flashcards above, or lasso notes on the board!')}
                    </div>
                  ) : (
                    space.visualizations.map((art) => (
                      <div
                        key={art.id}
                        className="rounded-xl border border-slate-200 bg-white p-3 space-y-2 shadow-surface"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-700">
                            {art.kind}
                          </span>
                          <span className="text-[11px] text-slate-500 truncate">
                            {art.providerUsed}
                          </span>
                        </div>
                        <div className="text-xs font-semibold text-slate-900">{art.title}</div>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => setOpenedArtifact(art)}
                            className="h-8 flex-1 rounded-lg bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800"
                          >
                            {tr('Open')}
                          </button>
                          <button
                            type="button"
                            onClick={() => pinArtifactToStudyBoard(art)}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <Pin className="h-3 w-3" />
                            {tr('Pin')}
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Lasso Floating Action Popover */}
      {lassoState && (
        <div
          style={{
            left: Math.min(window.innerWidth - 310, Math.max(16, lassoState.anchor.x - 140)),
            top: Math.min(window.innerHeight - 280, Math.max(60, lassoState.anchor.y + 12)),
          }}
          className="fixed z-50 w-72 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-modal space-y-2.5"
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700">
              <Sparkles className="h-3.5 w-3.5" />{' '}{tr('Study Lasso Actions')}
            </span>
            <button aria-label={tr('Close')}
              type="button"
              onClick={() => setLassoState(null)}
              className="text-slate-400 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <img
            src={lassoState.capture.imageDataUrl}
            alt={tr('Captured study region')}
            className="max-h-24 w-full rounded-lg border border-slate-200 bg-slate-50 object-contain"
          />
          <div className="grid grid-cols-1 gap-1.5 text-xs">
            <button
              type="button"
              disabled={Boolean(lassoBusy)}
              onClick={() => {
                const cap = lassoState.capture;
                setPendingCapture(cap);
                setLassoState(null);
                void askCoach(
                  cap.extractedText
                    ? tr('Explain this clearly using my lesson notes: “{text}”', { text: cap.extractedText.slice(0, 140) })
                    : tr('Walk me through this highlighted region on my study whiteboard.'),
                  { capture: cap }
                );
              }}
              className="h-8 rounded-lg bg-emerald-700 px-3 font-semibold text-white hover:bg-emerald-800 text-left flex items-center gap-2"
            >
              <MessageSquareText className="h-3.5 w-3.5" />{' '}{tr('Explain Using Lesson Notes')}
            </button>
            <button
              type="button"
              disabled={Boolean(lassoBusy) || gradingSteps}
              onClick={() => void handleGradeSteps(lassoState.capture)}
              className="h-8 rounded-lg border border-indigo-200 bg-indigo-50 px-3 font-semibold text-indigo-800 hover:bg-indigo-100 text-left flex items-center gap-2"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />{' '}
              {gradingSteps ? tr('Auditing Steps...') : tr('Check My Steps (Step Grader)')}
            </button>
            <button
              type="button"
              disabled={Boolean(lassoBusy) || generatingAssessment}
              onClick={() =>
                void handleGenerateAssessment({
                  mode: 'quick_quiz',
                  capture: lassoState.capture,
                })
              }
              className="h-8 rounded-lg bg-indigo-600 px-3 font-semibold text-white hover:bg-indigo-700 text-left flex items-center gap-2"
            >
              <HelpCircle className="h-3.5 w-3.5" />{' '}{tr('Quiz Me on This Spot')}
            </button>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={Boolean(lassoBusy) || generatingVisual !== null}
                onClick={() => void handleGenerateVisual('dashboard', { capture: lassoState.capture })}
                className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
              >
                {tr('Plot Graph')}
              </button>
              <button
                type="button"
                disabled={Boolean(lassoBusy) || generatingVisual !== null}
                onClick={() => void handleGenerateVisual('animation', { capture: lassoState.capture })}
                className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
              >
                {tr('Simulate')}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const topic =
                    lassoState.capture.extractedText.slice(0, 48).trim() ||
                    `${space.subject} Spot`;
                  mutateSpaceLocally((prev) => ({
                    ...prev,
                    gaps: [
                      {
                        id: `gap-${Math.random().toString(36).slice(2, 9)}`,
                        topic,
                        description: tr('Flagged via Study Board lasso for review & drilling.'),
                        source: 'student_added',
                        status: 'open',
                        attempts: 0,
                        createdAt: Date.now(),
                      },
                      ...prev.gaps,
                    ],
                  }));
                  setLassoState(null);
                  setSidebarOpen(true);
                  setActiveTab('gaps');
                }}
                className="h-8 rounded-lg border border-rose-200 bg-rose-50 px-2 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
              >
                {tr('Flag as Gap')}
              </button>
              <button
                type="button"
                disabled={Boolean(lassoBusy)}
                onClick={() => void handleBeautifyLasso()}
                className="h-8 rounded-lg border border-indigo-200 bg-indigo-50 px-2 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100"
              >
                {lassoBusy === 'beautify' ? tr('Formatting...') : tr('Beautify Math')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      <StudyLessonImportModal
        isOpen={showImportModal}
        studySpaceId={space.id}
        linkedCourseId={space.linkedCourseId}
        studentName={space.studentName}
        onClose={() => setShowImportModal(false)}
        onUpdatedStudySpace={({ studySpace, bannerMessage: msg }) => {
          setSpace(studySpace);
          showToast(msg);
        }}
        onAddPastedNotes={handleSavePastedNotes}
        onOpenBookPdfModal={() => setShowBookModal(true)}
      />

      <BookPaperImportModal
        isOpen={showBookModal}
        subjectDefault={space.subject}
        aiSettings={aiSettings}
        onClose={() => setShowBookModal(false)}
        onImportImageSlides={(slides) => {
          const added: BoardPage[] = slides.map((sl) => ({
            id: `spage-${Math.random().toString(36).slice(2, 9)}`,
            title: sl.title,
            background: sl.background,
            elements: [
              {
                id: `img-${Math.random().toString(36).slice(2, 9)}`,
                kind: 'image',
                x: Math.round((1600 - sl.width) / 2),
                y: Math.round((900 - sl.height) / 2),
                width: sl.width,
                height: sl.height,
                dataUrl: sl.imageDataUrl,
                label: sl.title,
                createdAt: Date.now(),
              },
            ],
            createdAt: Date.now(),
          }));
          mutateSpaceLocally((prev) => ({
            ...prev,
            pages: [...prev.pages, ...added],
            currentPageId: added[0]?.id || prev.currentPageId,
          }));
        }}
        onImportSmartSlides={handleSmartBookImport}
      />

      <StudyAssessmentRunnerModal
        isOpen={Boolean(activeAssessment)}
        studySpaceId={space.id}
        assessment={activeAssessment}
        onClose={() => setActiveAssessmentId(null)}
        onGraded={({ studySpace }) => setSpace(studySpace)}
        onDrillMissedTopics={(missedTopics) => {
          setActiveAssessmentId(null);
          const matchingIds = (space.gaps || [])
            .filter((g) =>
              missedTopics.some(
                (t) =>
                  t.toLowerCase().includes(g.topic.toLowerCase()) ||
                  g.topic.toLowerCase().includes(t.toLowerCase())
              )
            )
            .map((g) => g.id);
          void handleGenerateAssessment({
            mode: 'gap_drill',
            focusGapIds: matchingIds,
            customPrompt: tr('Focus on missed concepts: {topics}', { topics: missedTopics.join(', ') }),
          });
        }}
        onExplainMissedTopic={(topic) => {
          setActiveAssessmentId(null);
          void askCoach(
            tr('I missed questions on “{topic}”. Explain why and how to avoid the mistake step by step.', { topic }),
            { style: 'step_by_step' }
          );
        }}
      />

      {openedArtifact && (
        <ArtifactOverlayModal
          artifact={openedArtifact}
          role="teacher"
          isLiveActive={false}
          onlineStudentCount={0}
          onPinToBoard={() => pinArtifactToStudyBoard(openedArtifact)}
          onDelete={() => {
            mutateSpaceLocally((prev) => ({
              ...prev,
              visualizations: prev.visualizations.filter((v) => v.id !== openedArtifact.id),
              pinnedWidgets: prev.pinnedWidgets.filter((w) => w.artifactId !== openedArtifact.id),
            }));
            setOpenedArtifact(null);
          }}
          onClose={() => setOpenedArtifact(null)}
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

      <StudyFlashcardTrainerModal
        isOpen={showFlashcards}
        space={space}
        onClose={() => setShowFlashcards(false)}
        onUpdateCards={(updatedCards: StudyFlashcard[]) =>
          mutateSpaceLocally((prev) => ({
            ...prev,
            flashcards: updatedCards,
          }))
        }
        onFlagGap={(topic, description) => {
          mutateSpaceLocally((prev) => {
            const existsOpen = prev.gaps.some(
              (g) => g.status === 'open' && g.topic.toLowerCase() === topic.toLowerCase()
            );
            if (existsOpen) return prev;
            const gap: StudyGap = {
              id: `gap-${Math.random().toString(36).slice(2, 9)}`,
              topic,
              description,
              source: 'student_added',
              status: 'open',
              attempts: 0,
              createdAt: Date.now(),
            };
            return { ...prev, gaps: [gap, ...prev.gaps] };
          });
        }}
        onGenerateMore={async () => handleGenerateFlashcards()}
        generating={generatingFlashcards}
      />

      <GuidedTourModal
        isOpen={showTourModal}
        context="study"
        onClose={() => setShowTourModal(false)}
        onRunAction={(actionId) => {
          if (actionId === 'open_import') setShowImportModal(true);
          if (actionId === 'open_flashcards') setShowFlashcards(true);
        }}
      />

      <CommandPaletteModal
        isOpen={showCommandPalette}
        onClose={() => setShowCommandPalette(false)}
        placeholder={tr('Jump to Coach, Gaps, Flashcards, Practice Exam, Visuals, or Export...')}
        commands={[
          {
            id: 'sl-coach',
            label: tr('Open AI Study Coach'),
            group: tr('Sidebar Tabs'),
            icon: <MessageSquareText className="h-3.5 w-3.5" />,
            onSelect: () => {
              setSidebarOpen(true);
              setActiveTab('coach');
            },
          },
          {
            id: 'sl-gaps',
            label: tr('Inspect Open Knowledge Gaps ({openGapsCount})', { openGapsCount: openGaps.length }),
            group: tr('Sidebar Tabs'),
            icon: <Target className="h-3.5 w-3.5" />,
            onSelect: () => {
              setSidebarOpen(true);
              setActiveTab('gaps');
            },
          },
          {
            id: 'sl-practice',
            label: tr('Open Quizzes, Practice Tests & Mock Exams'),
            group: tr('Sidebar Tabs'),
            icon: <FileCheck2 className="h-3.5 w-3.5" />,
            onSelect: () => {
              setSidebarOpen(true);
              setActiveTab('practice');
            },
          },
          {
            id: 'sl-visuals',
            label: tr('Build Visual Formula Graph or Simulation'),
            group: tr('Sidebar Tabs'),
            icon: <BarChart3 className="h-3.5 w-3.5" />,
            onSelect: () => {
              setSidebarOpen(true);
              setActiveTab('visuals');
            },
          },
          {
            id: 'sl-flashcards',
            label: tr('Open Active-Recall Flashcards ({flashcardsCount})', { flashcardsCount: flashcards.length }),
            group: tr('Active Recall'),
            icon: <Layers className="h-3.5 w-3.5" />,
            onSelect: () => setShowFlashcards(true),
          },
          {
            id: 'sl-gen-flashcards',
            label: tr('AI Generate New Lesson Flashcards'),
            group: tr('Active Recall'),
            icon: <Sparkles className="h-3.5 w-3.5" />,
            onSelect: () => void handleGenerateFlashcards(),
          },
          {
            id: 'sl-import',
            label: tr('Import Lesson Notes, Course Homework, or Paste Text'),
            group: tr('Import'),
            icon: <Download className="h-3.5 w-3.5" />,
            onSelect: () => setShowImportModal(true),
          },
          {
            id: 'sl-print',
            label: tr('Print / Save PDF Study Cheat Sheet'),
            group: tr('Export'),
            icon: <Printer className="h-3.5 w-3.5" />,
            onSelect: () => printStudyLabCheatSheet(space),
          },
          {
            id: 'sl-md',
            label: tr('Download Cheat Sheet as Markdown (.md)'),
            group: tr('Export'),
            icon: <BookOpen className="h-3.5 w-3.5" />,
            onSelect: () => downloadStudyLabMarkdown(space),
          },
          {
            id: 'sl-tour',
            label: tr('Open Study Lab Walkthrough & Shortcuts'),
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
