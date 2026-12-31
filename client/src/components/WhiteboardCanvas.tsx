import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { shortcutKey } from '../utils/keyboardShortcuts';
import { latexToHtml } from '../utils/latex';
import {
  AIArtifact,
  BOARD_HEIGHT,
  BOARD_WIDTH,
  BoardBackground,
  BoardElement,
  BoardTool,
  ConfusionPin,
  CursorPresence,
  MathElement,
  DiagramElement,
  ImageElement,
  PinnedWidget,
  Point,
  PrivateStickyNote,
  QuizAggregatedResults,
  QuizSubmission,
  ExerciseTally,
  ShapeElement,
  StickyColor,
  StrokeElement,
  SyncedState,
  TextElement,
} from '@shared/types';
import {
  STICKY_PAPER,
  SelectionRect,
  drawBoardBackground,
  drawBoardElement,
  drawMediaUnderlay,
  extractTextInRect,
  getElementBounds,
  hitTestElement,
  translateElement,
} from '../utils/canvasRenderer';
import { RecognizedInk, recognizeInkShape } from '../utils/inkRecognizer';
import { LiveLaserState } from '../hooks/useClassroomSocket';
import type { BookAsk } from './books/BookPage';
import { PinnedWidgetCard } from './PinnedWidgetCard';
import {
  Eye,
  EyeOff,
  ArrowUpToLine,
  CheckCircle2,
  Copy,
  Flame,
  Maximize2,
  FlaskConical,
  Paintbrush,
  Pencil,
  Play,
  Table2,
  List as ListIcon,
  ListOrdered,
  Pin,
  Trash2,
  ZoomIn,
  ZoomOut,
  LineChart,
  AlignStartVertical,
  AlignCenterVertical,
  AlignEndVertical,
  AlignCenterHorizontal,
  AlignHorizontalSpaceAround,
  AlignVerticalSpaceAround,
} from 'lucide-react';
import { isProgram, tidyProgram, type ProgramLang } from '@shared/lab/program';
import { t, tn } from '../i18n';
import type { ArrangeHow } from '@shared/voiceTools';
import { COVER_FILL, coverFor, coversOfLines, fittedText, isCover, withLabel } from '../utils/boardTools';
import { arrangeLines, pointsIn } from '@shared/textLines';
import { arrangeItems, insideFrame } from '../utils/arrange';
import { onEdge, type Instrument } from '../utils/instruments';
import { InstrumentLayer } from './InstrumentLayer';
import { chipAt, changeNames } from '@shared/diagram/names';
import { PANEL_RIGHT, UNDER_PANEL } from '../utils/boardComposer';
import { controlsHeight, controlsPlace, LiveDiagramControls } from './LiveDiagramControls';
import { diagramScale } from '../utils/diagramRenderer';

const SHAPE_TOOL_IDS = new Set<string>([
  'line',
  'arrow',
  'double_arrow',
  'rect',
  'ellipse',
  'triangle',
  'diamond',
  'axes',
  'cover',
]);
const FILLABLE_SHAPES = new Set<string>(['rect', 'ellipse', 'triangle', 'diamond']);
/** A touch that has moved less than this (board units) only rests on the board. */
const RESTING = 14;
/** Right after a pen was near the board, a touch is the hand that holds it. */
const HAND_AFTER_PEN_MS = 700;
const SNAP_HOLD_MS = 480;
/** What was copied with Ctrl/Cmd+C, to be pasted on any slide of this lesson. */
let clipboard: BoardElement[] = [];
const ARRANGE_BUTTONS: Array<{ how: ArrangeHow; label: string; Icon: typeof AlignStartVertical }> = [
  { how: 'left', label: t('Line up on the left'), Icon: AlignStartVertical },
  { how: 'center', label: t('Line up in the middle, one under the other'), Icon: AlignCenterVertical },
  { how: 'right', label: t('Line up on the right'), Icon: AlignEndVertical },
  { how: 'middle', label: t('Line up side by side'), Icon: AlignCenterHorizontal },
  { how: 'row', label: t('Even spaces, in a row'), Icon: AlignHorizontalSpaceAround },
  { how: 'column', label: t('Even spaces, in a column'), Icon: AlignVerticalSpaceAround },
];

function makeElementId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

function hexToRgba(hex: string, alpha: number): string {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  if (!m) return `rgba(79, 70, 229, ${alpha})`;
  return `rgba(${parseInt(m[1], 16)}, ${parseInt(m[2], 16)}, ${parseInt(m[3], 16)}, ${alpha})`;
}

function isVeryLight(hex: string): boolean {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  if (!m) return false;
  const [r, g, b] = [m[1], m[2], m[3]].map((v) => parseInt(v, 16));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 200;
}

interface TextDraft {
  x: number;
  y: number;
  value: string;
  editingId?: string;
  sticky?: StickyColor;
  code?: ProgramLang;
  fontSize?: number;
}

export interface CaptureResult {
  imageDataUrl: string;
  extractedText: string;
}

export interface WhiteboardCanvasHandle {
  /** The element the teacher has selected, if any ("Lumina, make this red"). */
  getSelectedId: () => string | null;
  /** Everything selected: one item or several. */
  getSelectedIds: () => string[];
  captureCompositePng: (rect?: SelectionRect, maxWidth?: number) => CaptureResult;
  /** The part of the board the teacher can see, in board coordinates. */
  getViewRect: () => SelectionRect;
  /** The teacher's zoom and pan, to put back later (voice undo). */
  getView: () => { zoom: number; pan: Point };
  setView: (view: { zoom: number; pan: Point }) => void;
  /** Zoom and pan so a board rectangle fills most of the view. */
  focusBox: (box: { x: number; y: number; w: number; h: number }) => void;
}

export type CanvasActiveTool =
  | BoardTool
  | 'student-pen'
  | 'student-highlighter'
  | 'student-sticky'
  | 'student-eraser'
  | 'student-lost-pin'
  | 'student-tutor-lasso'
  | 'chalk-pen'
  | 'chalk-highlighter'
  | 'chalk-eraser'
  | 'chalk-sticky'
  | 'view';

interface WhiteboardCanvasProps {
  mode: 'teacher' | 'student';
  /** Height kept free under the slide for the toolbar (screen pixels). */
  floor?: number;
  background: BoardBackground;
  elements: BoardElement[];
  liveStrokes?: Record<string, StrokeElement>;
  laser?: LiveLaserState | null;
  activeTool: CanvasActiveTool;
  activeColor: string;
  strokeWidth: number;
  palmRejection?: boolean;
  /** Hold the pen still at the end of a stroke to snap it into a clean line/shape. */
  smartShapes?: boolean;
  /** Fill closed shapes with a translucent tint of the ink colour. */
  fillShapes?: boolean;
  stickyColor?: StickyColor;
  screenVideoEl?: HTMLVideoElement | null;
  screenFrameDataUrl?: string | null;
  // Pinned interactive widgets
  pinnedWidgets?: PinnedWidget[];
  artifacts?: AIArtifact[];
  drawOverWidgets?: boolean;
  syncMode?: 'follow_teacher' | 'student_sandbox';
  syncStates?: Record<string, SyncedState>;
  quizResults?: Record<string, QuizAggregatedResults>;
  myQuizSubmissions?: Record<string, QuizSubmission>;
  onlineStudentCount?: number;
  onUpdateWidget?: (widgetId: string, patch: Partial<Pick<PinnedWidget, 'x' | 'y' | 'width' | 'height'>>) => void;
  onUnpinWidget?: (widgetId: string) => void;
  onExpandArtifact?: (artifactId: string) => void;
  onSyncStateChange?: (artifactId: string, state: SyncedState) => void;
  onAnswerExercise?: (artifactId: string, key: string, answer: { text?: string; state?: SyncedState }) => void;
  exerciseTallies?: Record<string, ExerciseTally>;
  onWriteFromLab?: (title: string, lines: string[]) => void;
  /** The teacher puts one more of an experiment beside it. */
  onCopyLab?: (widgetId: string) => void;
  onBook?: (widgetId: string, ask: BookAsk) => void;
  onSubmitQuiz?: (artifactId: string, answers: number[]) => void;
  onToggleQuizReveal?: (artifactId: string, revealed: boolean) => void;
  // Confusion Heatmap
  confusionPins?: ConfusionPin[];
  showHeatmap?: boolean;
  onAddConfusionPin?: (x: number, y: number, note?: string) => void;
  onResolveConfusionCluster?: (opts: { pinIds?: string[]; x?: number; y?: number; radius?: number }) => void;
  // Drawing & AI Lasso callbacks
  onStrokeStart?: (stroke: StrokeElement) => void;
  onStrokePoint?: (strokeId: string, points: Point[]) => void;
  onStrokeEnd?: (stroke: StrokeElement) => void;
  onElementAdd?: (element: BoardElement) => void;
  onElementDelete?: (elementId: string) => void;
  /** Several items are about to change together: one undo takes them all back. */
  onBatch?: (elementIds: string[]) => void;
  /** Ruler, protractor or compass on top of the teacher's board. */
  instrument?: Instrument | null;
  onInstrumentChange?: (next: Instrument | null) => void;
  /** Double-clicking a formula with the Select tool opens it in the formula editor. */
  onEditMath?: (element: MathElement) => void;
  /** Draw the graph of a selected «y = …» formula, linked to it. */
  onPlotMath?: (element: MathElement) => void;
  /** A program on the board: run it, its table of values, or open it in the laboratory. */
  onProgram?: (element: TextElement, how: 'run' | 'table' | 'lab') => void;
  /** Double-click a diagram with the Select tool: change it in words. */
  onEditDiagram?: (element: DiagramElement) => void;
  /** Double-click on an image made in the sketch canvas reopens it there. */
  onEditSketch?: (element: ImageElement) => void;
  onLaserMove?: (point: Point | null) => void;
  onLassoComplete?: (rect: SelectionRect, screenAnchor: { x: number; y: number }, capture: CaptureResult) => void;
  onDropFiles?: (files: FileList) => void;
  // Remote live co-draw cursors
  remoteCursors?: CursorPresence[];
  onCursorMove?: (x: number, y: number) => void;
  // Student private layer
  privateStrokes?: StrokeElement[];
  privateStickies?: PrivateStickyNote[];
  onPrivateStrokeAdd?: (stroke: StrokeElement) => void;
  onPrivateStrokeDelete?: (strokeId: string) => void;
  onPrivateStickyAdd?: (sticky: PrivateStickyNote) => void;
  onPrivateStickyUpdate?: (stickyId: string, patch: Partial<PrivateStickyNote>) => void;
  onPrivateStickyDelete?: (stickyId: string) => void;
}

const STICKY_STYLES: Record<StickyColor, string> = {
  amber: 'bg-amber-100 border-amber-300 text-amber-950',
  sky: 'bg-sky-100 border-sky-300 text-sky-950',
  emerald: 'bg-emerald-100 border-emerald-300 text-emerald-950',
  rose: 'bg-rose-100 border-rose-300 text-rose-950',
  violet: 'bg-violet-100 border-violet-300 text-violet-950',
};

const MathOverlayNode: React.FC<{ el: MathElement; scale: number }> = ({ el, scale }) => {
  const html = useMemo(() => {
    try {
      return latexToHtml(el.latex, { display: true });
    } catch {
      return el.latex;
    }
  }, [el.latex]);
  // The frame and the name shrink with a small board (a phone): at their full size one formula covered the next.
  const k = Math.min(1, scale / 0.7);

  return (
    <div
      style={{
        left: el.x * scale,
        top: el.y * scale,
        color: el.color || '#1e1b4b',
        // As large as the layout counts on (mathBoxSize): a higher floor pushed small formulas over what stands next to them.
        fontSize: Math.max(5, el.fontSize * scale * 0.72),
        padding: `${8 * k}px ${14 * k}px`,
      }}
      className="pointer-events-none absolute z-[15] rounded-xl border border-indigo-200 bg-white/95 shadow-surface w-max [&_.katex-display]:my-0"
    >
      {el.label && (
        <div className="whitespace-nowrap font-semibold tracking-wide text-indigo-600" style={{ fontSize: Math.max(5, 11 * k), lineHeight: 1.5, marginBottom: 2 * k }}>
          {el.label}
        </div>
      )}
      <div dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
};

export const WhiteboardCanvas = forwardRef<WhiteboardCanvasHandle, WhiteboardCanvasProps>(
  function WhiteboardCanvas(props, ref) {
    const {
      mode,
      floor = 0,
      background,
      elements,
      liveStrokes = {},
      laser,
      activeTool,
      activeColor,
      strokeWidth,
      palmRejection = false,
      smartShapes = false,
      fillShapes = false,
      stickyColor = 'amber',
      screenVideoEl,
      screenFrameDataUrl,
      pinnedWidgets = [],
      artifacts = [],
      drawOverWidgets = false,
      syncMode = 'follow_teacher',
      syncStates = {},
      quizResults = {},
      myQuizSubmissions = {},
      onlineStudentCount = 0,
      onUpdateWidget,
      onUnpinWidget,
      onExpandArtifact,
      onSyncStateChange,
      onAnswerExercise,
      exerciseTallies,
      onWriteFromLab,
      onCopyLab,
      onBook,
      onSubmitQuiz,
      onToggleQuizReveal,
      confusionPins = [],
      showHeatmap = false,
      onAddConfusionPin,
      onResolveConfusionCluster,
      onStrokeStart,
      onStrokePoint,
      onStrokeEnd,
      onElementAdd,
      onElementDelete,
      onBatch,
      instrument,
      onInstrumentChange,
      onEditMath,
      onEditDiagram,
      onPlotMath,
      onProgram,
      onEditSketch,
      onLaserMove,
      onLassoComplete,
      onDropFiles,
      remoteCursors = [],
      onCursorMove,
      privateStrokes = [],
      privateStickies = [],
      onPrivateStrokeAdd,
      onPrivateStrokeDelete,
      onPrivateStickyAdd,
      onPrivateStickyUpdate,
      onPrivateStickyDelete,
    } = props;

    const containerRef = useRef<HTMLDivElement>(null);
    const bgCanvasRef = useRef<HTMLCanvasElement>(null);
    const inkCanvasRef = useRef<HTMLCanvasElement>(null);
    const screenImgRef = useRef<HTMLImageElement | null>(null);
    const [boxSize, setBoxSize] = useState({ width: 960, height: 540 });

    // Zoom & Pan state
    const [zoom, setZoom] = useState(1);
    const [pan, setPan] = useState<Point>({ x: 0, y: 0 });
    const [spaceDown, setSpaceDown] = useState(false);
    const panDragRef = useRef<{ startX: number; startY: number; origPan: Point } | null>(null);

    // Active drawing refs
    const drawingStrokeRef = useRef<StrokeElement | null>(null);
    /** The finger, pen or mouse at work now, the other touches that wait, and when a pen was last near the board. */
    const gestureRef = useRef<{ id: number; type: string } | null>(null);
    const waitingRef = useRef(new Map<number, Point>());
    const penSeenRef = useRef(-Infinity);
    const pendingPointsRef = useRef<Point[]>([]);
    const lastPointFlushRef = useRef(0);
    const lastCursorEmitRef = useRef(0);
    const drawingShapeRef = useRef<ShapeElement | null>(null);
    const lassoStartRef = useRef<Point | null>(null);
    const [lassoRect, setLassoRect] = useState<SelectionRect | null>(null);

    // Hold-to-snap smart shapes
    const lastInkMoveRef = useRef(0);
    const snapTimerRef = useRef<number | null>(null);
    const snappedInkRef = useRef<RecognizedInk | null>(null);

    // Drag-to-erase (ids already sent for deletion during this gesture)
    const erasedIdsRef = useRef<Set<string>>(new Set());
    const erasingRef = useRef(false);

    // Select & move tool
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const selectedId = selectedIds.length === 1 ? selectedIds[0] : null;
    const setSelectedId = useCallback((id: string | null) => setSelectedIds(id ? [id] : []), []);
    const [movePreview, setMovePreview] = useState<{ ids: string[]; dx: number; dy: number } | null>(null);
    const moveDragRef = useRef<{ ids: string[]; start: Point } | null>(null);
    /** The frame drawn on an empty part of the board to select what it touches. */
    const frameStartRef = useRef<Point | null>(null);
    const [frame, setFrame] = useState<SelectionRect | null>(null);
    /** The pen follows the ruler's edge during this stroke. */
    const rulerStrokeRef = useRef(false);

    // Inline text / sticky-note editor
    const [textDraft, setTextDraft] = useState<TextDraft | null>(null);
    const textAreaRef = useRef<HTMLTextAreaElement>(null);

    // Confusion pin draft prompt (Student) & selected hotspot popup (Teacher)
    const [pinDraft, setPinDraft] = useState<{ x: number; y: number; note: string } | null>(null);
    const [activePinId, setActivePinId] = useState<string | null>(null);

    // Sticky note interaction
    const [editingStickyId, setEditingStickyId] = useState<string | null>(null);
    const [draggingSticky, setDraggingSticky] = useState<{
      id: string;
      offsetX: number;
      offsetY: number;
    } | null>(null);

    // Drag & Drop highlight
    const [fileDragOver, setFileDragOver] = useState(false);

    // Keyboard space-pan support
    useEffect(() => {
      const onKeyDown = (e: KeyboardEvent) => {
        if (
          e.code === 'Space' &&
          !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)
        ) {
          setSpaceDown(true);
        }
      };
      const onKeyUp = (e: KeyboardEvent) => {
        if (e.code === 'Space') setSpaceDown(false);
      };
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      return () => {
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
      };
    }, []);

    // Observe container dimensions
    useEffect(() => {
      const el = containerRef.current;
      if (!el) return;
      const obs = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const { width, height } = entry.contentRect;
          if (width > 10 && height > 10) {
            setBoxSize({ width, height });
          }
        }
      });
      obs.observe(el);
      return () => obs.disconnect();
    }, []);

    const fitScale = Math.min(boxSize.width / BOARD_WIDTH, Math.max(120, boxSize.height - floor) / BOARD_HEIGHT);
    const effectiveScale = fitScale * zoom;
    const drawW = BOARD_WIDTH * effectiveScale;
    const drawH = BOARD_HEIGHT * effectiveScale;
    const baseOffsetX = (boxSize.width - BOARD_WIDTH * fitScale) / 2;
    const spareY = boxSize.height - floor - BOARD_HEIGHT * fitScale;
    // With a toolbar below, the slide sits high (just under the zoom buttons): what opens below it then hides less.
    const baseOffsetY = floor ? Math.max(0, Math.min(56, spareY / 2)) : spareY / 2;
    const stageLeft = baseOffsetX + pan.x;
    const stageTop = baseOffsetY + pan.y;

    const toBoardPoint = useCallback(
      (clientX: number, clientY: number): Point => {
        const rect = containerRef.current?.getBoundingClientRect();
        if (!rect) return { x: 0, y: 0 };
        const px = clientX - rect.left - stageLeft;
        const py = clientY - rect.top - stageTop;
        return {
          x: Math.max(0, Math.min(BOARD_WIDTH, px / effectiveScale)),
          y: Math.max(0, Math.min(BOARD_HEIGHT, py / effectiveScale)),
        };
      },
      [effectiveScale, stageLeft, stageTop]
    );

    // Elements as currently displayed (includes an in-progress Select-tool drag)
    const editingTextId = textDraft?.editingId;
    const renderElements = useMemo(() => {
      let list = elements;
      if (editingTextId) list = list.filter((el) => el.id !== editingTextId);
      if (!movePreview) return list;
      return list.map((el) =>
        movePreview.ids.includes(el.id) ? translateElement(el, movePreview.dx, movePreview.dy) : el
      );
    }, [elements, movePreview, editingTextId]);

    const drawNow = useCallback(() => {
      const bgCanvas = bgCanvasRef.current;
      const inkCanvas = inkCanvasRef.current;
      if (!bgCanvas || !inkCanvas) return;

      const dpr = window.devicePixelRatio || 1;
      const targetW = Math.max(1, Math.round(drawW * dpr));
      const targetH = Math.max(1, Math.round(drawH * dpr));

      if (bgCanvas.width !== targetW || bgCanvas.height !== targetH) {
        bgCanvas.width = targetW;
        bgCanvas.height = targetH;
      }
      if (inkCanvas.width !== targetW || inkCanvas.height !== targetH) {
        inkCanvas.width = targetW;
        inkCanvas.height = targetH;
      }

      const bgCtx = bgCanvas.getContext('2d');
      const inkCtx = inkCanvas.getContext('2d');
      if (!bgCtx || !inkCtx) return;

      // Layer 0: Background + Screen Share + Imported Images
      bgCtx.setTransform(dpr * effectiveScale, 0, 0, dpr * effectiveScale, 0, 0);
      drawBoardBackground(bgCtx, background);
      drawMediaUnderlay(bgCtx, screenVideoEl || screenImgRef.current);
      for (const el of renderElements) {
        if (el.kind === 'image') {
          drawBoardElement(bgCtx, el, { onImageLoad: drawNow });
        }
      }

      // Layer 2: Transparent Ink Layer (renders OVER pinned widgets!)
      inkCtx.setTransform(1, 0, 0, 1, 0, 0);
      inkCtx.clearRect(0, 0, targetW, targetH);
      inkCtx.setTransform(dpr * effectiveScale, 0, 0, dpr * effectiveScale, 0, 0);

      for (const el of renderElements) {
        if (el.kind !== 'image' && el.kind !== 'math') {
          drawBoardElement(inkCtx, el, { onImageLoad: drawNow });
        }
      }

      for (const st of Object.values(liveStrokes)) {
        drawBoardElement(inkCtx, st);
      }

      if (snappedInkRef.current) {
        drawBoardElement(inkCtx, snappedInkRef.current.element);
      } else if (drawingStrokeRef.current) {
        drawBoardElement(inkCtx, drawingStrokeRef.current);
      }
      if (drawingShapeRef.current) {
        drawBoardElement(inkCtx, drawingShapeRef.current);
      }

      if (mode === 'student') {
        for (const pst of privateStrokes) {
          drawBoardElement(inkCtx, pst);
        }
      }

      if (laser?.point && Date.now() - laser.updatedAt < 1800) {
        inkCtx.save();
        inkCtx.fillStyle = 'rgba(244, 63, 94, 0.25)';
        inkCtx.beginPath();
        inkCtx.arc(laser.point.x, laser.point.y, 18, 0, Math.PI * 2);
        inkCtx.fill();
        inkCtx.fillStyle = '#e11d48';
        inkCtx.beginPath();
        inkCtx.arc(laser.point.x, laser.point.y, 6, 0, Math.PI * 2);
        inkCtx.fill();
        inkCtx.restore();
      }
    }, [
      background,
      renderElements,
      liveStrokes,
      laser,
      privateStrokes,
      mode,
      drawW,
      drawH,
      effectiveScale,
      screenVideoEl,
    ]);

    useEffect(() => {
      if (!screenFrameDataUrl) {
        screenImgRef.current = null;
        drawNow();
        return;
      }
      const img = new Image();
      img.onload = () => {
        screenImgRef.current = img;
        drawNow();
      };
      img.src = screenFrameDataUrl;
    }, [screenFrameDataUrl, drawNow]);

    const captureCompositePng = useCallback(
      (rect?: SelectionRect, maxWidth = 1280): CaptureResult => {
        const full = document.createElement('canvas');
        full.width = BOARD_WIDTH;
        full.height = BOARD_HEIGHT;
        const fctx = full.getContext('2d')!;
        drawBoardBackground(fctx, background);
        drawMediaUnderlay(fctx, screenVideoEl || screenImgRef.current);
        elements.forEach((el) => drawBoardElement(fctx, el));

        const sx = rect ? Math.max(0, Math.round(rect.x)) : 0;
        const sy = rect ? Math.max(0, Math.round(rect.y)) : 0;
        const sw = rect ? Math.max(40, Math.min(BOARD_WIDTH - sx, Math.round(rect.w))) : BOARD_WIDTH;
        const sh = rect ? Math.max(40, Math.min(BOARD_HEIGHT - sy, Math.round(rect.h))) : BOARD_HEIGHT;

        const scaleDown = Math.min(1, maxWidth / sw);
        const out = document.createElement('canvas');
        out.width = Math.max(1, Math.round(sw * scaleDown));
        out.height = Math.max(1, Math.round(sh * scaleDown));
        const octx = out.getContext('2d')!;
        octx.drawImage(full, sx, sy, sw, sh, 0, 0, out.width, out.height);

        return {
          imageDataUrl: out.toDataURL('image/png'),
          extractedText: extractTextInRect(elements, rect),
        };
      },
      [background, elements, screenVideoEl]
    );

    const getViewRect = useCallback((): SelectionRect => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0, w: BOARD_WIDTH, h: BOARD_HEIGHT };
      const a = toBoardPoint(rect.left, rect.top);
      const b = toBoardPoint(rect.right, rect.bottom);
      return { x: a.x, y: a.y, w: Math.max(1, b.x - a.x), h: Math.max(1, b.y - a.y) };
    }, [toBoardPoint]);

    useImperativeHandle(
      ref,
      () => ({
        captureCompositePng,
        getViewRect,
        getView: () => ({ zoom, pan }),
        getSelectedId: () => selectedId,
        getSelectedIds: () => selectedIds,
        setView: (view: { zoom: number; pan: Point }) => {
          setZoom(Math.max(0.5, Math.min(2.5, view.zoom)));
          setPan(view.pan);
        },
        focusBox: (box: { x: number; y: number; w: number; h: number }) => {
          const pad = 60;
          const z = Math.max(0.5, Math.min(2.5, Math.min(BOARD_WIDTH / (box.w + pad * 2), BOARD_HEIGHT / (box.h + pad * 2))));
          const cx = box.x + box.w / 2;
          const cy = box.y + box.h / 2;
          setZoom(z);
          setPan({
            x: boxSize.width / 2 - baseOffsetX - cx * fitScale * z,
            y: boxSize.height / 2 - baseOffsetY - cy * fitScale * z,
          });
        },
      }),
      [captureCompositePng, getViewRect, zoom, pan, boxSize, baseOffsetX, baseOffsetY, fitScale, selectedId, selectedIds]
    );

    useEffect(() => {
      let rafId = 0;
      const loop = () => {
        drawNow();
        if (screenVideoEl) {
          rafId = requestAnimationFrame(loop);
        }
      };
      loop();
      return () => {
        if (rafId) cancelAnimationFrame(rafId);
      };
    }, [drawNow, screenVideoEl, screenFrameDataUrl]);

    const commitTextDraft = useCallback(() => {
      if (!textDraft) return;
      const trimmed = textDraft.value.replace(/\s+$/g, '').replace(/^\n+/, '');

      if (textDraft.editingId) {
        const original = elements.find((el) => el.id === textDraft.editingId);
        if (original && original.kind === 'text') {
          if (!trimmed.trim()) {
            onElementDelete?.(original.id);
            setSelectedId(null);
          } else if (trimmed !== original.text || textDraft.sticky !== original.boxColor) {
            onElementAdd?.({ ...original, text: original.code ? tidyProgram(trimmed, original.code) : trimmed, boxColor: textDraft.sticky ?? original.boxColor });
          }
        }
        setTextDraft(null);
        return;
      }

      if (trimmed.trim() && onElementAdd) {
        const el: TextElement = textDraft.sticky
          ? {
              id: makeElementId('stk'),
              kind: 'text',
              x: textDraft.x,
              y: textDraft.y,
              text: trimmed,
              color: isVeryLight(activeColor) ? STICKY_PAPER[textDraft.sticky].ink : activeColor,
              fontSize: 22,
              fontWeight: 'normal',
              boxColor: textDraft.sticky,
              createdAt: Date.now(),
            }
          : {
              id: makeElementId('txt'),
              kind: 'text',
              x: textDraft.x,
              y: textDraft.y,
              text: trimmed,
              color: activeColor,
              fontSize: Math.max(18, strokeWidth * 5),
              fontWeight: 'bold',
              createdAt: Date.now(),
            };
        onElementAdd(el);
      }
      setTextDraft(null);
    }, [textDraft, elements, onElementAdd, onElementDelete, activeColor, strokeWidth]);

    // Clear selection when switching tools or slides
    useEffect(() => {
      if (activeTool !== 'select') {
        setSelectedId(null);
        setMovePreview(null);
        moveDragRef.current = null;
        frameStartRef.current = null;
        setFrame(null);
      }
    }, [activeTool, setSelectedId]);

    useEffect(() => {
      const there = selectedIds.filter((id) => elements.some((el) => el.id === id));
      if (there.length !== selectedIds.length) setSelectedIds(there);
    }, [elements, selectedIds]);

    const selectedElement = useMemo(
      () => (selectedId ? renderElements.find((el) => el.id === selectedId) || null : null),
      [renderElements, selectedId]
    );

    const chosen = useMemo(() => renderElements.filter((el) => selectedIds.includes(el.id)), [renderElements, selectedIds]);
    /** These items, with the words written inside the shapes among them. */
    const withWords = useCallback(
      (ids: string[]) => [...new Set(elements.filter((el) => ids.includes(el.id)).flatMap((el) => withLabel(el, elements, getElementBounds).map((x) => x.id)))],
      [elements]
    );
    /** Puts several changed or new items on the board as one step. */
    const putAll = useCallback(
      (items: BoardElement[]) => {
        if (!items.length || !onElementAdd) return;
        onBatch?.(items.map((el) => el.id));
        items.forEach((el) => onElementAdd(el));
      },
      [onElementAdd, onBatch]
    );
    const placeCopies = useCallback(
      (items: BoardElement[]) => {
        const now = Date.now();
        const copies = items.map((el, i) => ({ ...translateElement(el, 28, 28), id: makeElementId(el.kind.slice(0, 3)), createdAt: now + i }));
        putAll(copies);
        setSelectedIds(copies.map((el) => el.id));
        return copies;
      },
      [putAll]
    );
    const duplicateSelected = useCallback(() => {
      placeCopies(elements.filter((el) => withWords(selectedIds).includes(el.id)));
    }, [placeCopies, elements, withWords, selectedIds]);

    const deleteSelected = useCallback(() => {
      if (!selectedIds.length) return;
      onBatch?.(selectedIds);
      selectedIds.forEach((id) => onElementDelete?.(id));
      setSelectedIds([]);
    }, [selectedIds, onElementDelete, onBatch]);

    const recolorSelected = useCallback(() => {
      putAll(chosen.flatMap((el) => (el.kind === 'image' || isCover(el) ? [] : [{ ...el, color: activeColor }])));
    }, [chosen, putAll, activeColor]);

    const arrangeSelected = (how: ArrangeHow) => putAll(arrangeItems(chosen, elements, how, getElementBounds));

    const bringSelectedToFront = useCallback(() => {
      if (!selectedElement || !onElementAdd || !onElementDelete) return;
      onElementDelete(selectedElement.id);
      onElementAdd({ ...selectedElement });
    }, [selectedElement, onElementAdd, onElementDelete]);

    const openTextEditor = useCallback((el: BoardElement) => {
      if (el.kind !== 'text') return;
      setTextDraft({ x: el.x, y: el.y, value: el.text, editingId: el.id, sticky: el.boxColor, code: el.code, fontSize: el.fontSize });
    }, []);

    // Keyboard control of the selected element (Delete, Cmd/Ctrl+D, arrows, Enter, Escape)
    useEffect(() => {
      if (mode !== 'teacher' || activeTool !== 'select') return;
      const onKey = (ev: KeyboardEvent) => {
        const target = ev.target as HTMLElement | null;
        if (
          target &&
          (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
        ) {
          return;
        }
        // A window over the board has the keys to itself.
        if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
        if (ev.metaKey || ev.ctrlKey) {
          const key = shortcutKey(ev);
          if (key === 'a' && elements.length) {
            ev.preventDefault();
            setSelectedIds(elements.map((el) => el.id));
            return;
          }
          if (key === 'c' && chosen.length && !window.getSelection()?.toString()) {
            clipboard = elements.filter((el) => withWords(selectedIds).includes(el.id));
            return;
          }
          if (key === 'v' && clipboard.length) {
            ev.preventDefault();
            clipboard = placeCopies(clipboard);
            return;
          }
        }
        if (!chosen.length) return;
        if (ev.key === 'Delete' || ev.key === 'Backspace') {
          ev.preventDefault();
          deleteSelected();
        } else if ((ev.metaKey || ev.ctrlKey) && shortcutKey(ev) === 'd') {
          ev.preventDefault();
          duplicateSelected();
        } else if (ev.key === 'Escape') {
          setSelectedId(null);
        } else if (ev.key === 'Enter' && selectedElement?.kind === 'text') {
          ev.preventDefault();
          openTextEditor(selectedElement);
        } else if (ev.key.startsWith('Arrow') && onElementAdd) {
          ev.preventDefault();
          const step = ev.shiftKey ? 16 : 3;
          const dx = ev.key === 'ArrowLeft' ? -step : ev.key === 'ArrowRight' ? step : 0;
          const dy = ev.key === 'ArrowUp' ? -step : ev.key === 'ArrowDown' ? step : 0;
          const moving = withWords(selectedIds);
          putAll(elements.filter((el) => moving.includes(el.id)).map((el) => translateElement(el, dx, dy)));
        }
      };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    }, [
      mode,
      activeTool,
      selectedElement,
      deleteSelected,
      duplicateSelected,
      openTextEditor,
      onElementAdd,
      chosen,
      elements,
      placeCopies,
      putAll,
      selectedIds,
      setSelectedId,
      withWords,
    ]);

    const clearSnapTimer = () => {
      if (snapTimerRef.current) {
        window.clearTimeout(snapTimerRef.current);
        snapTimerRef.current = null;
      }
    };

    // Erase every element under the pointer during a drag (each id only once per gesture)
    const eraseAt = (pt: Point) => {
      if (activeTool === 'student-eraser') {
        const hit = [...privateStrokes].reverse().find((s) => hitTestElement(s, pt));
        if (hit && !erasedIdsRef.current.has(hit.id)) {
          erasedIdsRef.current.add(hit.id);
          onPrivateStrokeDelete?.(hit.id);
        }
        return;
      }
      // Imported slide images are skipped so erasing ink never wipes the slide underneath;
      // use Select + Delete to remove an image deliberately.
      const hit = [...elements]
        .reverse()
        .find(
          (el) => el.kind !== 'image' && !erasedIdsRef.current.has(el.id) && hitTestElement(el, pt)
        );
      if (hit) {
        erasedIdsRef.current.add(hit.id);
        onElementDelete?.(hit.id);
      }
    };

    const textDraftOpenKey = textDraft ? `${textDraft.editingId || 'new'}:${textDraft.x}:${textDraft.y}` : '';
    useEffect(() => {
      const ta = textAreaRef.current;
      if (!textDraftOpenKey || !ta) return;
      ta.focus();
      // When editing existing text, start with the caret at the end of the note
      const len = ta.value.length;
      ta.setSelectionRange(len, len);
    }, [textDraftOpenKey]);

    const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const delta = e.deltaY > 0 ? -0.12 : 0.12;
        setZoom((z) => Math.max(0.5, Math.min(2.5, Number((z + delta).toFixed(2)))));
      }
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button === 1 || activeTool === 'pan' || spaceDown) {
        e.currentTarget.setPointerCapture(e.pointerId);
        panDragRef.current = {
          startX: e.clientX,
          startY: e.clientY,
          origPan: { ...pan },
        };
        return;
      }

      if (e.button !== 0) return;
      if (textDraft) {
        commitTextDraft();
        return;
      }

      // Stylus-only palm rejection (ignore touch drawing when enabled)
      if (palmRejection && e.pointerType === 'touch') {
        return;
      }

      const pt = toBoardPoint(e.clientX, e.clientY);
      const pressure = e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.5;

      // Student shared sticky note (Co-Draw): posts to the shared board for everyone
      if (mode === 'student' && activeTool === 'chalk-sticky') {
        e.preventDefault();
        setTextDraft({
          x: Math.max(8, Math.min(BOARD_WIDTH - 260, pt.x)),
          y: Math.max(8, Math.min(BOARD_HEIGHT - 120, pt.y)),
          value: '',
          sticky: stickyColor,
        });
        return;
      }

      // Student shared-chalk drawing tools
      if (
        mode === 'student' &&
        (activeTool === 'chalk-pen' || activeTool === 'chalk-highlighter' || activeTool === 'chalk-eraser')
      ) {
        if (activeTool === 'chalk-eraser') {
          e.currentTarget.setPointerCapture(e.pointerId);
          erasedIdsRef.current = new Set();
          erasingRef.current = true;
          eraseAt(pt);
          return;
        }
        e.currentTarget.setPointerCapture(e.pointerId);
        const isHl = activeTool === 'chalk-highlighter';
        const stroke: StrokeElement = {
          id: `cstr-${Math.random().toString(36).slice(2, 9)}`,
          kind: 'stroke',
          tool: isHl ? 'highlighter' : 'pen',
          points: [pt],
          pressures: [pressure],
          color: activeColor,
          width: isHl ? Math.max(20, strokeWidth * 5) : strokeWidth,
          opacity: isHl ? 0.38 : 1,
          createdAt: Date.now(),
        };
        drawingStrokeRef.current = stroke;
        pendingPointsRef.current = [];
        lastPointFlushRef.current = performance.now();
        drawNow();
        onStrokeStart?.(stroke);
        return;
      }

      if (mode === 'student') {
        if (activeTool === 'view') return;
        if (activeTool === 'student-lost-pin') {
          setPinDraft({ x: pt.x, y: pt.y, note: '' });
          return;
        }
        if (activeTool === 'student-tutor-lasso') {
          e.currentTarget.setPointerCapture(e.pointerId);
          lassoStartRef.current = pt;
          setLassoRect({ x: pt.x, y: pt.y, w: 0, h: 0 });
          return;
        }
        if (activeTool === 'student-sticky') {
          const sticky: PrivateStickyNote = {
            id: `stk-${Math.random().toString(36).slice(2, 9)}`,
            pageId: '',
            x: Math.max(20, Math.min(BOARD_WIDTH - 240, pt.x - 100)),
            y: Math.max(20, Math.min(BOARD_HEIGHT - 160, pt.y - 40)),
            text: t('My note...'),
            color: 'amber',
            createdAt: Date.now(),
          };
          onPrivateStickyAdd?.(sticky);
          setEditingStickyId(sticky.id);
          return;
        }
        if (activeTool === 'student-eraser') {
          e.currentTarget.setPointerCapture(e.pointerId);
          erasedIdsRef.current = new Set();
          erasingRef.current = true;
          eraseAt(pt);
          return;
        }
        if (activeTool === 'student-pen' || activeTool === 'student-highlighter') {
          e.currentTarget.setPointerCapture(e.pointerId);
          const isHl = activeTool === 'student-highlighter';
          drawingStrokeRef.current = {
            id: `pstr-${Math.random().toString(36).slice(2, 9)}`,
            kind: 'stroke',
            tool: isHl ? 'highlighter' : 'pen',
            points: [pt],
            pressures: [pressure],
            color: activeColor,
            width: isHl ? Math.max(18, strokeWidth * 4) : strokeWidth,
            opacity: isHl ? 0.42 : 0.95,
            createdAt: Date.now(),
          };
          drawNow();
        }
        return;
      }

      // Teacher mode
      if (activeTool === 'select') {
        // Prefer ink/text/shapes over a full-slide background image underneath them
        const reversed = [...elements].reverse();
        const hit =
          reversed.find((el) => el.kind !== 'image' && hitTestElement(el, pt, 10)) ||
          reversed.find((el) => el.kind === 'image' && hitTestElement(el, pt, 0));
        const more = e.shiftKey || e.ctrlKey || e.metaKey;
        // A tap on the number of a hidden name shows the name.
        if (hit?.kind === 'diagram' && hit.names?.hidden.length && !more && onElementAdd) {
          const s = diagramScale(hit), part = chipAt(hit, (pt.x - hit.x) / s, (pt.y - hit.y) / s);
          const out = part && changeNames(hit, 'reveal', String(part.n));
          if (out && out.ok) {
            onElementAdd({ ...hit, names: out.names });
            return;
          }
        }
        e.currentTarget.setPointerCapture(e.pointerId);
        if (!hit) {
          if (!more) setSelectedId(null);
          frameStartRef.current = pt;
          return;
        }
        if (more) {
          setSelectedIds((ids) => (ids.includes(hit.id) ? ids.filter((id) => id !== hit.id) : [...ids, hit.id]));
          return;
        }
        // Dragging one of several selected items takes them all along.
        const going = selectedIds.includes(hit.id) ? selectedIds : [hit.id];
        setSelectedIds(going);
        const ids = withWords(going);
        moveDragRef.current = { ids, start: pt };
        setMovePreview({ ids, dx: 0, dy: 0 });
        return;
      }

      if (activeTool === 'text') {
        // Stop the follow-up mousedown from moving focus to <body>, which would blur
        // (and immediately commit) the editor we are about to open.
        e.preventDefault();
        setTextDraft({ x: pt.x, y: pt.y, value: '' });
        return;
      }

      if (activeTool === 'sticky') {
        e.preventDefault();
        setTextDraft({
          x: Math.max(8, Math.min(BOARD_WIDTH - 260, pt.x)),
          y: Math.max(8, Math.min(BOARD_HEIGHT - 120, pt.y)),
          value: '',
          sticky: stickyColor,
        });
        return;
      }

      if (activeTool === 'eraser') {
        e.currentTarget.setPointerCapture(e.pointerId);
        erasedIdsRef.current = new Set();
        erasingRef.current = true;
        eraseAt(pt);
        return;
      }

      if (activeTool === 'laser') {
        e.currentTarget.setPointerCapture(e.pointerId);
        onLaserMove?.(pt);
        return;
      }

      if (activeTool === 'ai-lasso') {
        e.currentTarget.setPointerCapture(e.pointerId);
        lassoStartRef.current = pt;
        setLassoRect({ x: pt.x, y: pt.y, w: 0, h: 0 });
        return;
      }

      beginInk(e, pt);
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
      if (panDragRef.current) {
        const dx = e.clientX - panDragRef.current.startX;
        const dy = e.clientY - panDragRef.current.startY;
        setPan({
          x: panDragRef.current.origPan.x + dx,
          y: panDragRef.current.origPan.y + dy,
        });
        return;
      }

      const pt = toBoardPoint(e.clientX, e.clientY);

      if (onCursorMove) {
        const nowCursor = performance.now();
        if (nowCursor - lastCursorEmitRef.current >= 55) {
          lastCursorEmitRef.current = nowCursor;
          onCursorMove(pt.x, pt.y);
        }
      }

      if (draggingSticky && mode === 'student') {
        const nx = Math.max(10, Math.min(BOARD_WIDTH - 220, pt.x - draggingSticky.offsetX));
        const ny = Math.max(10, Math.min(BOARD_HEIGHT - 120, pt.y - draggingSticky.offsetY));
        onPrivateStickyUpdate?.(draggingSticky.id, { x: nx, y: ny });
        return;
      }

      if (mode === 'teacher' && activeTool === 'laser' && e.buttons > 0) {
        onLaserMove?.(pt);
        return;
      }

      if (moveDragRef.current) {
        const { ids, start } = moveDragRef.current;
        setMovePreview({ ids, dx: pt.x - start.x, dy: pt.y - start.y });
        return;
      }

      if (frameStartRef.current) {
        const s = frameStartRef.current;
        setFrame({ x: Math.min(s.x, pt.x), y: Math.min(s.y, pt.y), w: Math.abs(pt.x - s.x), h: Math.abs(pt.y - s.y) });
        return;
      }

      if (erasingRef.current && e.buttons > 0) {
        eraseAt(pt);
        return;
      }

      if (
        (activeTool === 'ai-lasso' || activeTool === 'student-tutor-lasso') &&
        lassoStartRef.current
      ) {
        const s = lassoStartRef.current;
        setLassoRect({
          x: Math.min(s.x, pt.x),
          y: Math.min(s.y, pt.y),
          w: Math.abs(pt.x - s.x),
          h: Math.abs(pt.y - s.y),
        });
        return;
      }

      if (drawingStrokeRef.current && rulerStrokeRef.current) {
        // Along the ruler: one straight line from where it began to where the pen is now.
        const on = onEdge(instrument, pt, true) ?? pt;
        const stroke = drawingStrokeRef.current;
        stroke.points = [stroke.points[0], on];
        stroke.pressures = [0.5, 0.5];
        drawNow();
        return;
      }

      if (drawingStrokeRef.current) {
        const pts = drawingStrokeRef.current.points;
        const last = pts[pts.length - 1];
        if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 2.2) {
          const pressure = e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.5;
          pts.push(pt);
          drawingStrokeRef.current.pressures?.push(pressure);

          // Hold-to-snap: moving again cancels a snap; pausing schedules recognition
          if (smartShapes && mode === 'teacher' && activeTool === 'pen') {
            lastInkMoveRef.current = performance.now();
            snappedInkRef.current = null;
            clearSnapTimer();
            snapTimerRef.current = window.setTimeout(() => {
              snapTimerRef.current = null;
              const stroke = drawingStrokeRef.current;
              if (!stroke) return;
              const recognized = recognizeInkShape(stroke);
              if (recognized) {
                snappedInkRef.current = recognized;
                drawNow();
              }
            }, SNAP_HOLD_MS);
          }
          drawNow();

          const isSharedStroke =
            mode === 'teacher' ||
            activeTool === 'chalk-pen' ||
            activeTool === 'chalk-highlighter';
          if (isSharedStroke) {
            pendingPointsRef.current.push(pt);
            const now = performance.now();
            if (now - lastPointFlushRef.current >= 28) {
              onStrokePoint?.(drawingStrokeRef.current.id, pendingPointsRef.current);
              pendingPointsRef.current = [];
              lastPointFlushRef.current = now;
            }
          }
        }
        return;
      }

      if (drawingShapeRef.current) {
        drawingShapeRef.current = {
          ...drawingShapeRef.current,
          x2: pt.x,
          y2: pt.y,
        };
        drawNow();
      }
    };

    const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
      if (panDragRef.current) {
        panDragRef.current = null;
        return;
      }

      if (draggingSticky) {
        setDraggingSticky(null);
        return;
      }

      if (mode === 'teacher' && activeTool === 'laser') {
        onLaserMove?.(null);
        return;
      }

      if (moveDragRef.current) {
        const { ids, start } = moveDragRef.current;
        moveDragRef.current = null;
        const end = toBoardPoint(e.clientX, e.clientY);
        const dx = end.x - start.x;
        const dy = end.y - start.y;
        if (Math.hypot(dx, dy) > 1.5) {
          putAll(elements.filter((el) => ids.includes(el.id)).map((el) => translateElement(el, Math.round(dx), Math.round(dy))));
        }
        setMovePreview(null);
        return;
      }

      if (frameStartRef.current) {
        frameStartRef.current = null;
        if (frame && (frame.w > 6 || frame.h > 6)) {
          const inFrame = insideFrame(elements, frame, getElementBounds);
          setSelectedIds((ids) => (e.shiftKey ? [...new Set([...ids, ...inFrame])] : inFrame));
        }
        setFrame(null);
        return;
      }

      if (erasingRef.current) {
        erasingRef.current = false;
        erasedIdsRef.current = new Set();
        return;
      }

      if (
        (activeTool === 'ai-lasso' || activeTool === 'student-tutor-lasso') &&
        lassoStartRef.current
      ) {
        const start = lassoStartRef.current;
        const end = toBoardPoint(e.clientX, e.clientY);
        lassoStartRef.current = null;
        let rect: SelectionRect = {
          x: Math.min(start.x, end.x),
          y: Math.min(start.y, end.y),
          w: Math.abs(end.x - start.x),
          h: Math.abs(end.y - start.y),
        };
        if (rect.w < 35 || rect.h < 35) {
          rect = {
            x: Math.max(0, Math.min(BOARD_WIDTH - 520, end.x - 260)),
            y: Math.max(0, Math.min(BOARD_HEIGHT - 340, end.y - 170)),
            w: 520,
            h: 340,
          };
        }
        setLassoRect(rect);
        const containerRect = containerRef.current?.getBoundingClientRect();
        const anchorX = containerRect
          ? containerRect.left + stageLeft + (rect.x + rect.w) * effectiveScale
          : e.clientX;
        const anchorY = containerRect
          ? containerRect.top + stageTop + rect.y * effectiveScale
          : e.clientY;
        const capture = captureCompositePng(rect, 1100);
        onLassoComplete?.(rect, { x: anchorX, y: anchorY }, capture);
        window.setTimeout(() => setLassoRect(null), 350);
        return;
      }

      if (drawingStrokeRef.current) {
        const finished = drawingStrokeRef.current;
        drawingStrokeRef.current = null;
        clearSnapTimer();
        const snapped = snappedInkRef.current;
        snappedInkRef.current = null;
        // Flush any points still buffered so remote previews end in the right place
        if (pendingPointsRef.current.length > 0 && !activeTool.startsWith('student-')) {
          onStrokePoint?.(finished.id, pendingPointsRef.current);
        }
        pendingPointsRef.current = [];
        rulerStrokeRef.current = false;
        const isPrivate = activeTool === 'student-pen' || activeTool === 'student-highlighter';
        if (isPrivate) {
          onPrivateStrokeAdd?.(finished);
        } else if (snapped?.kind === 'polygon') {
          onStrokeEnd?.(snapped.element);
        } else if (snapped?.kind === 'shape') {
          onElementAdd?.({
            ...snapped.element,
            fillColor:
              fillShapes && FILLABLE_SHAPES.has(snapped.element.shapeType)
                ? hexToRgba(snapped.element.color, 0.16)
                : undefined,
          });
        } else {
          onStrokeEnd?.(finished);
        }
        drawNow();
        return;
      }

      if (drawingShapeRef.current) {
        const finished = drawingShapeRef.current;
        drawingShapeRef.current = null;
        if (Math.hypot(finished.x2 - finished.x1, finished.y2 - finished.y1) > 4) {
          onElementAdd?.(finished);
        }
        drawNow();
      }
    };

    /** The teacher's pen, highlighter or shape starts at `pt`. */
    const beginInk = (e: React.PointerEvent<HTMLDivElement>, pt: Point) => {
      const pressure = e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.5;
      if (activeTool === 'pen' || activeTool === 'highlighter') {
        e.currentTarget.setPointerCapture(e.pointerId);
        const isHl = activeTool === 'highlighter';
        const edge = onEdge(instrument, pt);
        rulerStrokeRef.current = Boolean(edge);
        const stroke: StrokeElement = {
          id: `str-${Math.random().toString(36).slice(2, 9)}`,
          kind: 'stroke',
          tool: isHl ? 'highlighter' : 'pen',
          points: [edge ?? pt],
          pressures: [pressure],
          color: activeColor,
          width: isHl ? Math.max(20, strokeWidth * 5) : strokeWidth,
          opacity: isHl ? 0.38 : 1,
          createdAt: Date.now(),
        };
        drawingStrokeRef.current = stroke;
        pendingPointsRef.current = [];
        lastPointFlushRef.current = performance.now();
        lastInkMoveRef.current = performance.now();
        snappedInkRef.current = null;
        clearSnapTimer();
        drawNow();
        onStrokeStart?.(stroke);
        return;
      }

      if (SHAPE_TOOL_IDS.has(activeTool)) {
        e.currentTarget.setPointerCapture(e.pointerId);
        const cover = activeTool === 'cover';
        const shapeType = cover ? 'rect' : (activeTool as ShapeElement['shapeType']);
        drawingShapeRef.current = {
          id: makeElementId('shp'),
          kind: 'shape',
          shapeType,
          x1: pt.x,
          y1: pt.y,
          x2: pt.x,
          y2: pt.y,
          color: activeColor,
          width: strokeWidth,
          fillColor: fillShapes && FILLABLE_SHAPES.has(shapeType) ? hexToRgba(activeColor, 0.16) : undefined,
          createdAt: Date.now(),
          ...(cover ? { ...coverFor({ x: pt.x, y: pt.y, w: 0, h: 0 }, 0), id: makeElementId('cover') } : {}),
        };
        drawNow();
      }
    };

    /** Is a finger, pen or mouse in the middle of something on the board? */
    const busy = () =>
      Boolean(panDragRef.current || moveDragRef.current || frameStartRef.current || erasingRef.current || lassoStartRef.current || drawingStrokeRef.current || drawingShapeRef.current);
    /** What it was doing is forgotten, as if it had not touched the board. */
    const dropGesture = () => {
      const inkId = drawingStrokeRef.current?.id;
      drawingStrokeRef.current = null;
      drawingShapeRef.current = null;
      pendingPointsRef.current = [];
      snappedInkRef.current = null;
      rulerStrokeRef.current = false;
      clearSnapTimer();
      panDragRef.current = null;
      moveDragRef.current = null;
      frameStartRef.current = null;
      lassoStartRef.current = null;
      erasingRef.current = false;
      setMovePreview(null);
      setFrame(null);
      setLassoRect(null);
      drawNow();
      // The class was already shown the start of the line.
      if (inkId && !inkId.startsWith('pstr-')) onElementDelete?.(inkId);
    };
    /** A hand that only rests on the board: its mark has not gone anywhere. */
    const resting = () => {
      const ink = drawingStrokeRef.current;
      const shape = drawingShapeRef.current;
      if (ink) return ink.points.every((p) => Math.hypot(p.x - ink.points[0].x, p.y - ink.points[0].y) < RESTING);
      return shape ? Math.hypot(shape.x2 - shape.x1, shape.y2 - shape.y1) < RESTING : false;
    };

    /**
     * One finger, pen or mouse works at a time. The hand that rests on the board while writing must neither bend the
     * line nor stop it: the pen always comes before a finger, and of two touches the one that moves is the one that writes.
     */
    const handleDown = (e: React.PointerEvent<HTMLDivElement>) => {
      const now = performance.now();
      if (e.pointerType === 'pen') penSeenRef.current = now;
      const held = gestureRef.current;
      if (held && held.id !== e.pointerId && busy()) {
        if (e.pointerType !== 'pen' || held.type !== 'touch') {
          if (e.pointerType === 'touch') waitingRef.current.set(e.pointerId, toBoardPoint(e.clientX, e.clientY));
          return;
        }
        dropGesture();
      } else if (e.pointerType === 'touch' && now - penSeenRef.current < HAND_AFTER_PEN_MS) return;
      gestureRef.current = null;
      handlePointerDown(e);
      if (busy()) gestureRef.current = { id: e.pointerId, type: e.pointerType };
    };

    const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === 'pen') penSeenRef.current = performance.now();
      const held = gestureRef.current;
      if (held && held.id !== e.pointerId && busy()) {
        const from = waitingRef.current.get(e.pointerId);
        const pt = toBoardPoint(e.clientX, e.clientY);
        if (!from || mode !== 'teacher' || held.type !== 'touch' || !resting() || Math.hypot(pt.x - from.x, pt.y - from.y) < RESTING) return;
        waitingRef.current.delete(e.pointerId);
        dropGesture();
        beginInk(e, from);
        gestureRef.current = { id: e.pointerId, type: e.pointerType };
      }
      handlePointerMove(e);
    };

    const handleUp = (e: React.PointerEvent<HTMLDivElement>) => {
      waitingRef.current.delete(e.pointerId);
      const held = gestureRef.current;
      if (held && held.id !== e.pointerId && busy()) return;
      gestureRef.current = null;
      handlePointerUp(e);
    };

    /** The system took the touch back (a swipe from the edge, a notification). It says nothing of where it was: what is written stays, a move is not made. */
    const handleCancel = (e: React.PointerEvent<HTMLDivElement>) => {
      waitingRef.current.delete(e.pointerId);
      if (gestureRef.current?.id !== e.pointerId || !busy()) return;
      gestureRef.current = null;
      if ((drawingStrokeRef.current || drawingShapeRef.current) && !resting()) handlePointerUp(e);
      else dropGesture();
    };

    const mathElements = useMemo(
      () => renderElements.filter((el): el is MathElement => el.kind === 'math'),
      [renderElements]
    );

    // Cancel any pending hold-to-snap timer on unmount
    useEffect(() => {
      return () => clearSnapTimer();
    }, []);

    const unresolvedPins = useMemo(
      () => confusionPins.filter((p) => !p.resolved),
      [confusionPins]
    );

    const cursorClass =
      activeTool === 'pan' || spaceDown
        ? 'cursor-grab active:cursor-grabbing'
        : activeTool === 'view'
        ? 'cursor-default'
        : activeTool === 'select'
        ? movePreview
          ? 'cursor-grabbing'
          : 'cursor-default'
        : activeTool === 'text' || activeTool === 'sticky' || activeTool === 'chalk-sticky'
        ? 'cursor-text'
        : activeTool === 'eraser' || activeTool === 'student-eraser' || activeTool === 'chalk-eraser'
        ? 'cursor-cell'
        : 'cursor-crosshair';

    return (
      <div
        ref={containerRef}
        onWheel={handleWheel}
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={handleUp}
        onPointerCancel={handleCancel}
        onLostPointerCapture={(e) => {
          // Taking a touch over from the picture under it also says "lost": only the board's own hold counts.
          if (e.target === e.currentTarget && !e.currentTarget.hasPointerCapture(e.pointerId)) handleCancel(e);
        }}
        onDoubleClick={(e) => {
          // Select tool: double-click a text or sticky note to edit it in place
          if (mode !== 'teacher' || activeTool !== 'select') return;
          const pt = toBoardPoint(e.clientX, e.clientY);
          const hit = [...elements].reverse().find((el) => (el.kind === 'text' || el.kind === 'math' || el.kind === 'diagram' || (el.kind === 'image' && Boolean(el.sketch))) && hitTestElement(el, pt, 6));
          if (hit?.kind === 'text') {
            setSelectedId(hit.id);
            openTextEditor(hit);
          } else if (hit?.kind === 'math' && onEditMath) {
            setSelectedId(hit.id);
            onEditMath(hit);
          } else if (hit?.kind === 'diagram' && onEditDiagram) {
            setSelectedId(hit.id);
            onEditDiagram(hit);
          } else if (hit?.kind === 'image' && onEditSketch) {
            setSelectedId(hit.id);
            onEditSketch(hit);
          }
        }}
        onDragOver={(e) => {
          if (mode === 'teacher' && onDropFiles) {
            e.preventDefault();
            setFileDragOver(true);
          }
        }}
        onDragLeave={() => setFileDragOver(false)}
        onDrop={(e) => {
          setFileDragOver(false);
          if (mode === 'teacher' && onDropFiles && e.dataTransfer.files?.length) {
            e.preventDefault();
            onDropFiles(e.dataTransfer.files);
          }
        }}
        className={`relative w-full h-full overflow-hidden select-none touch-none bg-slate-100 ${cursorClass}`}
      >
        <div
          data-board-surface
          style={{
            position: 'absolute',
            left: stageLeft,
            top: stageTop,
            width: drawW,
            height: drawH,
          }}
          className="rounded-xl overflow-hidden shadow-surface ring-1 ring-slate-200 bg-white"
        >
          {/* Layer 0: Background + Media + Images */}
          <canvas
            ref={bgCanvasRef}
            style={{ width: drawW, height: drawH }}
            className="block"
          />

          {/* Layer 1: Pinned Live Interactive AI Widgets */}
          {pinnedWidgets.map((widget) => {
            const art = artifacts.find((a) => a.id === widget.artifactId);
            const isSubjectTool = widget.widgetKind && widget.widgetKind !== 'artifact';
            if (!art && !isSubjectTool) return null;
            return (
              <PinnedWidgetCard
                key={widget.id}
                widget={widget}
                artifact={art}
                role={mode}
                scale={effectiveScale}
                drawOverMode={drawOverWidgets}
                syncMode={syncMode}
                syncedState={syncStates[widget.artifactId]}
                quizResults={art ? quizResults[art.id] : undefined}
                myQuizSubmission={art ? myQuizSubmissions[art.id] : undefined}
                onlineStudentCount={onlineStudentCount}
                onUpdateWidget={(patch) => onUpdateWidget?.(widget.id, patch)}
                onUnpin={() => onUnpinWidget?.(widget.id)}
                onExpand={() => art && onExpandArtifact?.(art.id)}
                onSyncStateChange={(st) => onSyncStateChange?.(widget.artifactId, st)}
                onAnswerExercise={(key, answer) => onAnswerExercise?.(widget.artifactId, key, answer)}
                exerciseTally={exerciseTallies?.[widget.artifactId]}
                onWriteFromLab={onWriteFromLab}
                copies={widget.widgetKind?.startsWith('lab:') ? pinnedWidgets.filter((w) => w.widgetKind === widget.widgetKind).map((w) => w.id) : undefined}
                onCopyLab={onCopyLab && (() => onCopyLab(widget.id))}
                onBook={onBook && ((ask) => onBook(widget.id, ask))}
                onSubmitQuiz={(ans) => art && onSubmitQuiz?.(art.id, ans)}
                onToggleQuizReveal={(rev) => art && onToggleQuizReveal?.(art.id, rev)}
              />
            );
          })}

          {/* Layer 1.5: Beautified KaTeX Math Elements */}
          {mathElements.map((m) => (
            <MathOverlayNode key={m.id} el={m} scale={effectiveScale} />
          ))}

          {/* Layer 2: Transparent Live Ink Canvas (renders above widgets!) */}
          <canvas
            ref={inkCanvasRef}
            style={{ width: drawW, height: drawH }}
            className="pointer-events-none absolute inset-0 z-20 block"
          />

          {/* Covers: above formulas, cards and ink. Only the teacher can lift one. */}
          {elements.filter(isCover).map((c) => {
            if (selectedElement?.id === c.id && movePreview) return null;
            const width = Math.abs(c.x2 - c.x1) * effectiveScale;
            const height = Math.abs(c.y2 - c.y1) * effectiveScale;
            return (
              <div
                key={c.id}
                data-testid="cover"
                style={{
                  left: Math.min(c.x1, c.x2) * effectiveScale,
                  top: Math.min(c.y1, c.y2) * effectiveScale,
                  width,
                  height,
                  backgroundColor: COVER_FILL,
                  backgroundImage: 'repeating-linear-gradient(135deg, rgba(100,116,139,.14) 0 10px, transparent 10px 22px)',
                }}
                className="pointer-events-none absolute z-[25] flex items-center justify-center rounded-lg border border-slate-400"
              >
                {mode === 'teacher' && onElementDelete ? (
                  <button
                    type="button"
                    onPointerDown={(ev) => ev.stopPropagation()}
                    onClick={() => onElementDelete(c.id)}
                    title={t('Show what is under it')}
                    style={height < 38 ? { height: Math.max(16, height - 6), paddingTop: 0, paddingBottom: 0, fontSize: 11, lineHeight: 1 } : undefined}
                    aria-label={t('Show what is under it')}
                    className="pointer-events-auto inline-flex h-8 max-w-full items-center gap-1.5 overflow-hidden rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 shadow-surface hover:bg-indigo-50 hover:text-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                  >
                    <Eye className="h-3.5 w-3.5 shrink-0" />
                    {width > 90 && t('Show')}
                  </button>
                ) : (
                  <EyeOff className="h-5 w-5 text-slate-500" aria-label={t('Covered by the teacher')} />
                )}
              </div>
            );
          })}

          {/* Remote Co-Draw Live Named Cursors */}
          {remoteCursors.map((cursor) => (
            <div
              key={cursor.clientId}
              style={{
                left: cursor.x * effectiveScale,
                top: cursor.y * effectiveScale,
              }}
              className="pointer-events-none absolute z-30 -translate-x-1 -translate-y-1 transition-all duration-75"
            >
              <svg width="16" height="16" viewBox="0 0 16 16" className="drop-shadow">
                <path
                  d="M1 1 L6 14 L8.5 8.5 L14 6 Z"
                  fill={cursor.color}
                  stroke="#ffffff"
                  strokeWidth="1.5"
                />
              </svg>
              <span
                style={{ backgroundColor: cursor.color }}
                className="ml-3 -mt-1 inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold text-white shadow-surface"
              >
                {cursor.name}
              </span>
            </div>
          ))}

          {/* Confusion Heatmap Overlay (Teacher when enabled, or Student's own pins) */}
          {(showHeatmap || mode === 'student') &&
            unresolvedPins.map((pin) => {
              const isSelected = activePinId === pin.id;
              return (
                <div
                  key={pin.id}
                  style={{
                    left: pin.x * effectiveScale,
                    top: pin.y * effectiveScale,
                  }}
                  onPointerDown={(e) => e.stopPropagation()}
                  className="absolute z-30 -translate-x-1/2 -translate-y-1/2"
                >
                  {showHeatmap && (
                    <div
                      className="pointer-events-none absolute -inset-12 rounded-full"
                      style={{
                        background:
                          'radial-gradient(circle, rgba(244,63,94,0.42) 0%, rgba(251,146,60,0.2) 50%, rgba(251,146,60,0) 75%)',
                      }}
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => setActivePinId(isSelected ? null : pin.id)}
                    title={pin.note || t('Student tapped here as confusing')}
                    className={`relative flex h-7 w-7 items-center justify-center rounded-full border-2 border-white text-white shadow-float transition-transform hover:scale-110 ${
                      mode === 'teacher' ? 'bg-rose-600' : 'bg-amber-600'
                    }`}
                  >
                    <Flame className="w-3.5 h-3.5" />
                  </button>

                  {isSelected && (
                    <div className="mt-1.5 w-56 rounded-xl border border-rose-200 bg-white p-3 shadow-float text-xs space-y-2">
                      <div className="font-semibold text-rose-700">{t('Confusion Pin')}</div>
                      <p className="text-slate-600 leading-relaxed">
                        {pin.note || t('Student flagged this exact region as confusing.')}
                      </p>
                      {mode === 'teacher' && onResolveConfusionCluster && (
                        <button
                          type="button"
                          onClick={() => {
                            onResolveConfusionCluster({ x: pin.x, y: pin.y, radius: 220 });
                            setActivePinId(null);
                          }}
                          className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-700 text-xs font-semibold text-white hover:bg-emerald-800 transition-colors"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {t('Mark Area Clarified')}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

          {/* Student Confusion Pin Prompt */}
          {pinDraft && mode === 'student' && (
            <div
              style={{
                left: Math.min(drawW - 230, Math.max(12, pinDraft.x * effectiveScale)),
                top: Math.min(drawH - 120, Math.max(12, pinDraft.y * effectiveScale)),
              }}
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute z-40 w-60 rounded-xl border border-rose-200 bg-white p-3.5 shadow-float space-y-2.5"
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-700">
                <Flame className="w-3.5 h-3.5" />{' '}{t('Flag Confusing Spot')}
              </div>
              <input
                autoFocus
                type="text"
                value={pinDraft.note}
                onChange={(e) => setPinDraft({ ...pinDraft, note: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    onAddConfusionPin?.(pinDraft.x, pinDraft.y, pinDraft.note);
                    setPinDraft(null);
                  } else if (e.key === 'Escape') {
                    setPinDraft(null);
                  }
                }}
                placeholder={t('Optional: what confused you?')}
                className="h-8 w-full rounded-lg border border-slate-300 px-2.5 text-xs text-slate-900 placeholder:text-slate-500 outline-none focus:border-rose-600"
              />
              <div className="flex justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setPinDraft(null)}
                  className="h-8 rounded-lg px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onAddConfusionPin?.(pinDraft.x, pinDraft.y, pinDraft.note);
                    setPinDraft(null);
                  }}
                  className="h-8 rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-700 transition-colors"
                >
                  {t('Pin Spot')}
                </button>
              </div>
            </div>
          )}

          {/* AI Lasso Marquee Overlay */}
          {lassoRect && lassoRect.w > 4 && (
            <svg
              viewBox={`0 0 ${BOARD_WIDTH} ${BOARD_HEIGHT}`}
              className="absolute inset-0 w-full h-full pointer-events-none z-30"
            >
              <rect
                x={lassoRect.x}
                y={lassoRect.y}
                width={lassoRect.w}
                height={lassoRect.h}
                rx={10}
                fill={
                  activeTool === 'student-tutor-lasso'
                    ? 'rgba(16, 185, 129, 0.14)'
                    : 'rgba(99, 102, 241, 0.12)'
                }
                stroke={activeTool === 'student-tutor-lasso' ? '#059669' : '#4f46e5'}
                strokeWidth={4}
                strokeDasharray="10 6"
                className="animate-lasso-dash"
              />
            </svg>
          )}

          {/* Select tool: selection frame + quick actions */}
          {mode === 'teacher' && activeTool === 'select' && selectedElement && !textDraft && (() => {
            const b = getElementBounds(selectedElement);
            const left = (b.x - 6) * effectiveScale;
            const top = (b.y - 6) * effectiveScale;
            const width = (b.w + 12) * effectiveScale;
            const height = (b.h + 12) * effectiveScale;
            // Buttons for a finger are larger, on a touch board.
            const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false, bar = coarse ? 56 : 42;
            const program = selectedElement.kind === 'text' && Boolean(onProgram) && selectedElement.code !== 'python' && isProgram(selectedElement.text);
            const barWide = (coarse ? 270 : 190) + (program ? (coarse ? 400 : 300) : 0);
            const barTop = top > bar + 4 ? top - bar : top + height + bar + 8 < drawH ? top + height + 8 : 4;
            const actionBtn =
              'flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 transition-colors [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500';
            return (
              <>
                <div
                  style={{ left, top, width, height }}
                  className="pointer-events-none absolute z-30 rounded-lg border-2 border-dashed border-indigo-500 bg-indigo-500/5"
                >
                  {[
                    'left-0 top-0 -translate-x-1/2 -translate-y-1/2',
                    'right-0 top-0 translate-x-1/2 -translate-y-1/2',
                    'left-0 bottom-0 -translate-x-1/2 translate-y-1/2',
                    'right-0 bottom-0 translate-x-1/2 translate-y-1/2',
                  ].map((pos) => (
                    <span
                      key={pos}
                      className={`absolute h-2.5 w-2.5 rounded-full border-2 border-indigo-600 bg-white ${pos}`}
                    />
                  ))}
                </div>
                {!movePreview?.dx && !movePreview?.dy && (
                  <div
                    style={{ left: Math.max(4, Math.min(drawW - barWide, left)), top: Math.max(4, barTop) }}
                    onPointerDown={(ev) => ev.stopPropagation()}
                    role="toolbar"
                    aria-label={t('Selected item actions')}
                    className="absolute z-40 flex items-center gap-0.5 rounded-xl border border-slate-200 bg-white/95 p-1 shadow-float backdrop-blur-md"
                  >
                    <button type="button" onClick={duplicateSelected} className={actionBtn} title={t('Duplicate (Ctrl/Cmd+D)')} aria-label={t('Duplicate')}>
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    {selectedElement.kind !== 'image' && (
                      <button type="button" onClick={recolorSelected} className={actionBtn} title={t('Apply current ink colour')} aria-label={t('Apply current ink colour')}>
                        <Paintbrush className="h-3.5 w-3.5" style={{ color: activeColor === '#ffffff' ? undefined : activeColor }} />
                      </button>
                    )}
                    {selectedElement.kind === 'text' && onElementAdd && (
                      <button type="button" data-testid="edit-text" onClick={() => openTextEditor(selectedElement)} className={actionBtn} title={t('Edit the text')} aria-label={t('Edit the text')}>
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {program && onProgram && selectedElement.kind === 'text' && ([['run', Play, t('Run')], ['table', Table2, t('Table of values')], ['lab', FlaskConical, t('Laboratory')]] as const).map(([how, Icon, label]) => (
                      <button key={how} type="button" data-testid={`program-${how}`} onClick={() => onProgram(selectedElement, how)} className="flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-xs font-semibold text-indigo-700 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:px-3 [@media(pointer:coarse)]:text-sm transition-colors hover:bg-indigo-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
                        <Icon className="h-3.5 w-3.5" /> {label}
                      </button>
                    ))}
                    {selectedElement.kind === 'text' && !selectedElement.code && onElementAdd && pointsIn(selectedElement.text) > 1 && ([['number', ListOrdered, t('Number the lines')], ['bullets', ListIcon, t('Bullets')]] as const).map(([how, Icon, label]) => {
                      // Pressed again, the numbers go.
                      const next = arrangeLines(selectedElement.text, how) ?? arrangeLines(selectedElement.text, 'plain');
                      return next && (
                        <button key={how} type="button" data-testid={`lines-${how}`} onClick={() => onElementAdd(fittedText({ ...selectedElement, text: next }))} className={actionBtn} title={label} aria-label={label}>
                          <Icon className="h-4 w-4" />
                        </button>
                      );
                    })}
                    {selectedElement.kind === 'text' && !selectedElement.code && onElementAdd && pointsIn(selectedElement.text) > 1 && (
                      <button type="button" data-testid="lines-cover" onClick={() => { coversOfLines(selectedElement).forEach((c) => onElementAdd(c)); setSelectedIds([]); }} className={actionBtn} title={t('Cover the lines, to show them one by one')} aria-label={t('Cover the lines, to show them one by one')}>
                        <EyeOff className="h-4 w-4" />
                      </button>
                    )}
                    {selectedElement.kind === 'math' && onPlotMath && /^\s*(y|f\s*\(\s*x\s*\))\s*=/.test(selectedElement.latex) && (
                      <button type="button" data-testid="plot-math" onClick={() => onPlotMath(selectedElement)} className={actionBtn} title={t('Plot this formula')} aria-label={t('Plot this formula')}>
                        <LineChart className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button type="button" onClick={bringSelectedToFront} className={actionBtn} title={t('Bring to front')} aria-label={t('Bring to front')}>
                      <ArrowUpToLine className="h-3.5 w-3.5" />
                    </button>
                    <span className="mx-0.5 h-5 w-px bg-slate-200" />
                    <button
                      type="button"
                      onClick={deleteSelected}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-rose-600 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11 transition-colors hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                      title={t('Delete (Del)')}
                      aria-label={t('Delete')}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
                {selectedElement.kind === 'diagram' && onElementAdd && controlsHeight(selectedElement) > 0 && !movePreview?.dx && !movePreview?.dy && (
                  <div
                    style={controlsPlace(selectedElement, { x: left, y: top, w: width, h: height }, { w: drawW, h: drawH }, [
                      { x: left, y: barTop, w: 200, h: 42 },
                      // The live lesson's own panel, at the bottom left.
                      { x: 0, y: UNDER_PANEL.y * effectiveScale, w: PANEL_RIGHT * effectiveScale, h: UNDER_PANEL.h * effectiveScale },
                    ])}
                    className="absolute z-40"
                  >
                    <LiveDiagramControls element={selectedElement} onChange={(next) => onElementAdd(next)} />
                  </div>
                )}
              </>
            );
          })()}

          {/* Several items selected: a frame round each, and what can be done with all of them */}
          {mode === 'teacher' && activeTool === 'select' && chosen.length > 1 && !textDraft && (() => {
            const boxes = chosen.map((el) => ({ id: el.id, ...getElementBounds(el) }));
            const left = Math.min(...boxes.map((b) => b.x)) * effectiveScale;
            const top = Math.min(...boxes.map((b) => b.y)) * effectiveScale;
            const bottom = Math.max(...boxes.map((b) => b.y + b.h)) * effectiveScale;
            const moving = Boolean(movePreview?.dx || movePreview?.dy);
            const btn = 'flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 transition-colors [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500';
            return (
              <>
                {boxes.map((b) => (
                  <div
                    key={b.id}
                    data-testid="chosen"
                    style={{ left: (b.x - 5) * effectiveScale, top: (b.y - 5) * effectiveScale, width: (b.w + 10) * effectiveScale, height: (b.h + 10) * effectiveScale }}
                    className="pointer-events-none absolute z-30 rounded-lg border-2 border-dashed border-indigo-500 bg-indigo-500/5"
                  />
                ))}
                {!moving && (
                  <div
                    style={{ left: Math.max(4, Math.min(drawW - 420, left)), top: Math.max(4, top > 52 ? top - 50 : Math.min(drawH - 44, bottom + 10)) }}
                    onPointerDown={(ev) => ev.stopPropagation()}
                    role="toolbar"
                    aria-label={t('Selected items actions')}
                    className="absolute z-40 flex items-center gap-0.5 rounded-xl border border-slate-200 bg-white/95 p-1 shadow-float backdrop-blur-md"
                  >
                    <span className="whitespace-nowrap px-1.5 text-xs font-semibold text-slate-700">{tn(chosen.length, '{n} item', '{n} items')}</span>
                    <button type="button" onClick={duplicateSelected} className={btn} title={t('Duplicate (Ctrl/Cmd+D)')} aria-label={t('Duplicate')}>
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" onClick={recolorSelected} className={btn} title={t('Apply current ink colour')} aria-label={t('Apply current ink colour')}>
                      <Paintbrush className="h-3.5 w-3.5" style={{ color: activeColor === '#ffffff' ? undefined : activeColor }} />
                    </button>
                    <span className="mx-0.5 h-5 w-px bg-slate-200" />
                    {ARRANGE_BUTTONS.map(({ how, label, Icon }) => (
                      <button key={how} type="button" onClick={() => arrangeSelected(how)} className={btn} title={label} aria-label={label}>
                        <Icon className="h-4 w-4" />
                      </button>
                    ))}
                    <span className="mx-0.5 h-5 w-px bg-slate-200" />
                    <button type="button" onClick={deleteSelected} className="flex h-8 w-8 items-center justify-center rounded-lg text-rose-600 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11 transition-colors hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500" title={t('Delete (Del)')} aria-label={t('Delete')}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </>
            );
          })()}
          {frame && (
            <div
              data-testid="select-frame"
              style={{ left: frame.x * effectiveScale, top: frame.y * effectiveScale, width: frame.w * effectiveScale, height: frame.h * effectiveScale }}
              className="pointer-events-none absolute z-30 border-2 border-indigo-500 bg-indigo-500/10"
            />
          )}

          {mode === 'teacher' && instrument && onInstrumentChange && (
            <InstrumentLayer
              instrument={instrument}
              scale={effectiveScale}
              ink={{ color: activeColor, width: strokeWidth }}
              toBoard={toBoardPoint}
              onChange={onInstrumentChange}
              onDraw={putAll}
            />
          )}

          {/* Inline Text Box & Sticky Note editor */}
          {textDraft && (
            <div
              style={{
                left: textDraft.x * effectiveScale,
                top: textDraft.y * effectiveScale,
              }}
              onPointerDown={(ev) => ev.stopPropagation()}
              className="absolute z-30"
            >
              <textarea
                ref={textAreaRef}
                value={textDraft.value}
                onChange={(ev) => setTextDraft({ ...textDraft, value: ev.target.value })}
                onKeyDown={(ev) => {
                  if (ev.key === 'Tab' && textDraft.code) {
                    // Set in, as in any editor; not out of the box.
                    ev.preventDefault();
                    const { selectionStart: at, selectionEnd: to } = ev.currentTarget, step = textDraft.code === 'python' ? '    ' : '   ';
                    const box = ev.currentTarget;
                    setTextDraft({ ...textDraft, value: textDraft.value.slice(0, at) + step + textDraft.value.slice(to) });
                    requestAnimationFrame(() => box.setSelectionRange(at + step.length, at + step.length));
                  } else if (ev.key === 'Enter' && (textDraft.code ? ev.ctrlKey || ev.metaKey : !ev.shiftKey)) {
                    ev.preventDefault();
                    commitTextDraft();
                  } else if (ev.key === 'Escape') {
                    setTextDraft(null);
                  }
                }}
                onBlur={commitTextDraft}
                aria-label={textDraft.sticky ? t('Sticky note text') : t('Board text')}
                placeholder={
                  textDraft.sticky ? t('Sticky note… (Shift+Enter for a new line)') : t('Type note & press Enter...')
                }
                rows={textDraft.code ? textDraft.value.split('\n').length + 1 : textDraft.sticky ? 3 : 2}
                cols={textDraft.code ? Math.max(24, ...textDraft.value.split('\n').map((l) => l.length + 2)) : undefined}
                spellCheck={textDraft.code ? false : undefined}
                wrap={textDraft.code ? 'off' : undefined}
                style={
                  textDraft.code
                    ? { fontVariantLigatures: 'none', fontSize: Math.max(13, (textDraft.fontSize ?? 24) * effectiveScale), lineHeight: 1.32 }
                    : textDraft.sticky
                    ? {
                        backgroundColor: STICKY_PAPER[textDraft.sticky].fill,
                        borderColor: STICKY_PAPER[textDraft.sticky].border,
                        color: STICKY_PAPER[textDraft.sticky].ink,
                      }
                    : undefined
                }
                className={`min-w-[240px] rounded-xl border-2 px-3 py-2 text-sm shadow-lg outline-none ${
                  textDraft.sticky
                    ? 'font-medium'
                    : textDraft.code
                    ? 'border-indigo-500 bg-white font-mono text-slate-900'
                    : 'border-indigo-500 bg-white/95 font-semibold text-slate-900'
                }`}
              />
              <div className="mt-1 text-[11px] font-medium text-slate-500">
                {textDraft.code ? t('Tap outside to keep it · Esc to cancel') : t('Enter to place · Shift+Enter new line · Esc to cancel')}
              </div>
            </div>
          )}

          {/* Student Private Sticky Notes Overlay */}
          {mode === 'student' &&
            privateStickies.map((sticky) => (
              <div
                key={sticky.id}
                style={{
                  left: sticky.x * effectiveScale,
                  top: sticky.y * effectiveScale,
                  width: Math.max(150, 210 * effectiveScale),
                }}
                onPointerDown={(ev) => {
                  ev.stopPropagation();
                  const pt = toBoardPoint(ev.clientX, ev.clientY);
                  setDraggingSticky({
                    id: sticky.id,
                    offsetX: pt.x - sticky.x,
                    offsetY: pt.y - sticky.y,
                  });
                }}
                className={`absolute z-30 rounded-xl border p-2.5 shadow-md transition-shadow hover:shadow-lg ${
                  STICKY_STYLES[sticky.color]
                }`}
              >
                <div className="flex items-center justify-between gap-1 mb-1 cursor-grab active:cursor-grabbing">
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider opacity-75">
                    <Pin className="w-3 h-3" />{' '}{t('Personal Note')}
                  </span>
                  <div className="flex items-center gap-1">
                    {(['amber', 'sky', 'emerald', 'rose'] as StickyColor[]).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={(ev) => {
                          ev.stopPropagation();
                          onPrivateStickyUpdate?.(sticky.id, { color: c });
                        }}
                        className={`w-2.5 h-2.5 rounded-full border border-black/20 ${
                          c === 'amber'
                            ? 'bg-amber-300'
                            : c === 'sky'
                            ? 'bg-sky-300'
                            : c === 'emerald'
                            ? 'bg-emerald-300'
                            : 'bg-rose-300'
                        }`}
                        title={t('Change sticky color')}
                      />
                    ))}
                    <button
                      type="button"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        onPrivateStickyDelete?.(sticky.id);
                      }}
                      className="p-0.5 rounded hover:bg-black/10"
                      title={t('Delete sticky note')}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                {editingStickyId === sticky.id ? (
                  <textarea
                    autoFocus
                    value={sticky.text}
                    onPointerDown={(ev) => ev.stopPropagation()}
                    onChange={(ev) => onPrivateStickyUpdate?.(sticky.id, { text: ev.target.value })}
                    onBlur={() => setEditingStickyId(null)}
                    rows={3}
                    className="w-full bg-white/70 rounded p-1 text-xs font-medium outline-none resize-none"
                  />
                ) : (
                  <p
                    onDoubleClick={(ev) => {
                      ev.stopPropagation();
                      setEditingStickyId(sticky.id);
                    }}
                    onClick={(ev) => {
                      ev.stopPropagation();
                      setEditingStickyId(sticky.id);
                    }}
                    className="text-xs font-medium whitespace-pre-wrap cursor-text min-h-[34px]"
                  >
                    {sticky.text || t('Click to write...')}
                  </p>
                )}
              </div>
            ))}
        </div>

        {/* Zoom & Fit HUD */}
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute top-3 right-3 z-30 flex items-center gap-0.5 rounded-xl border border-slate-200 bg-white/95 p-1 text-xs font-medium text-slate-700 shadow-float backdrop-blur-md"
        >
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
            title={t('Zoom out')}
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="px-1.5 font-mono text-xs font-semibold tabular-nums text-slate-800">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.15).toFixed(2))))}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
            title={t('Zoom in')}
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          {(zoom !== 1 || pan.x !== 0 || pan.y !== 0) && (
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-indigo-600 hover:bg-indigo-50 transition-colors"
              title={t('Reset zoom & pan')}
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Helpful Hints */}
        {mode === 'teacher' && activeTool === 'ai-lasso' && (
          <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-30 whitespace-nowrap rounded-full bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white shadow-float">
            {t('Drag around any equation, diagram, or region for Classroom AI or Math Beautify')}
          </div>
        )}
        {mode === 'teacher' && activeTool === 'select' && !selectedIds.length && !frame && (
          <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-30 whitespace-nowrap rounded-full bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white shadow-float">
            {t('Click an item to move it, or draw a frame round several · Double-click to edit · Del removes')}
          </div>
        )}
        {mode === 'teacher' && activeTool === 'sticky' && !textDraft && (
          <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-30 whitespace-nowrap rounded-full bg-amber-700 px-4 py-1.5 text-xs font-semibold text-white shadow-float">
            {t('Click the board to place a sticky note everyone can see')}
          </div>
        )}
        {mode === 'student' && activeTool === 'chalk-sticky' && !textDraft && (
          <div className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 z-30 whitespace-nowrap rounded-full bg-amber-700 px-4 py-1.5 text-xs font-semibold text-white shadow-float">
            {t('Tap the board to post a sticky note the whole class can see')}
          </div>
        )}
        {mode === 'student' && activeTool === 'student-lost-pin' && (
          <div className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 z-30 whitespace-nowrap rounded-full bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white shadow-float">
            {t('Tap anywhere on the board that confused you to alert the teacher anonymously')}
          </div>
        )}
        {mode === 'student' && activeTool === 'student-tutor-lasso' && (
          <div className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 z-30 whitespace-nowrap rounded-full bg-emerald-700 px-4 py-1.5 text-xs font-semibold text-white shadow-float">
            {t('Drag a box over any part of the board to ask your Private AI Tutor')}
          </div>
        )}
        {fileDragOver && (
          <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center border-4 border-dashed border-indigo-600 bg-indigo-600/10">
            <div className="rounded-2xl border border-indigo-200 bg-white px-6 py-4 text-sm font-semibold text-indigo-700 shadow-modal">
              {t('Drop Image or PDF to import onto Whiteboard Slides')}
            </div>
          </div>
        )}
      </div>
    );
  }
);
