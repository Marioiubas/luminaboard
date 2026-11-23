import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import katex from 'katex';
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
  PinnedWidget,
  Point,
  PrivateStickyNote,
  QuizAggregatedResults,
  QuizSubmission,
  ShapeElement,
  StickyColor,
  StrokeElement,
  TextElement,
} from '@shared/types';
import {
  SelectionRect,
  drawBoardBackground,
  drawBoardElement,
  drawMediaUnderlay,
  extractTextInRect,
  hitTestElement,
} from '../utils/canvasRenderer';
import { LiveLaserState } from '../hooks/useClassroomSocket';
import { PinnedWidgetCard } from './PinnedWidgetCard';
import {
  CheckCircle2,
  Flame,
  Maximize2,
  Pin,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

export interface CaptureResult {
  imageDataUrl: string;
  extractedText: string;
}

export interface WhiteboardCanvasHandle {
  captureCompositePng: (rect?: SelectionRect, maxWidth?: number) => CaptureResult;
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
  | 'view';

interface WhiteboardCanvasProps {
  mode: 'teacher' | 'student';
  background: BoardBackground;
  elements: BoardElement[];
  liveStrokes?: Record<string, StrokeElement>;
  laser?: LiveLaserState | null;
  activeTool: CanvasActiveTool;
  activeColor: string;
  strokeWidth: number;
  palmRejection?: boolean;
  screenVideoEl?: HTMLVideoElement | null;
  screenFrameDataUrl?: string | null;
  // Pinned interactive widgets
  pinnedWidgets?: PinnedWidget[];
  artifacts?: AIArtifact[];
  drawOverWidgets?: boolean;
  syncMode?: 'follow_teacher' | 'student_sandbox';
  syncStates?: Record<string, Record<string, number | boolean>>;
  quizResults?: Record<string, QuizAggregatedResults>;
  myQuizSubmissions?: Record<string, QuizSubmission>;
  onlineStudentCount?: number;
  onUpdateWidget?: (widgetId: string, patch: Partial<Pick<PinnedWidget, 'x' | 'y' | 'width' | 'height'>>) => void;
  onUnpinWidget?: (widgetId: string) => void;
  onExpandArtifact?: (artifactId: string) => void;
  onSyncStateChange?: (artifactId: string, state: Record<string, number | boolean>) => void;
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
      return katex.renderToString(el.latex, {
        throwOnError: false,
        displayMode: true,
      });
    } catch {
      return el.latex;
    }
  }, [el.latex]);

  return (
    <div
      style={{
        left: el.x * scale,
        top: el.y * scale,
        color: el.color || '#1e1b4b',
        fontSize: Math.max(12, el.fontSize * scale * 0.72),
      }}
      className="pointer-events-none absolute z-[15] rounded-xl border border-indigo-200 bg-white/95 px-3.5 py-2 shadow-surface"
    >
      {el.label && (
        <div className="mb-0.5 text-[11px] font-semibold uppercase tracking-wider text-indigo-600">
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
      background,
      elements,
      liveStrokes = {},
      laser,
      activeTool,
      activeColor,
      strokeWidth,
      palmRejection = false,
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
    const pendingPointsRef = useRef<Point[]>([]);
    const lastPointFlushRef = useRef(0);
    const lastCursorEmitRef = useRef(0);
    const drawingShapeRef = useRef<ShapeElement | null>(null);
    const lassoStartRef = useRef<Point | null>(null);
    const [lassoRect, setLassoRect] = useState<SelectionRect | null>(null);

    // Inline text editor
    const [textDraft, setTextDraft] = useState<{ x: number; y: number; value: string } | null>(null);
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

    const fitScale = Math.min(boxSize.width / BOARD_WIDTH, boxSize.height / BOARD_HEIGHT);
    const effectiveScale = fitScale * zoom;
    const drawW = BOARD_WIDTH * effectiveScale;
    const drawH = BOARD_HEIGHT * effectiveScale;
    const baseOffsetX = (boxSize.width - BOARD_WIDTH * fitScale) / 2;
    const baseOffsetY = (boxSize.height - BOARD_HEIGHT * fitScale) / 2;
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
      for (const el of elements) {
        if (el.kind === 'image') {
          drawBoardElement(bgCtx, el, { onImageLoad: drawNow });
        }
      }

      // Layer 2: Transparent Ink Layer (renders OVER pinned widgets!)
      inkCtx.setTransform(1, 0, 0, 1, 0, 0);
      inkCtx.clearRect(0, 0, targetW, targetH);
      inkCtx.setTransform(dpr * effectiveScale, 0, 0, dpr * effectiveScale, 0, 0);

      for (const el of elements) {
        if (el.kind !== 'image' && el.kind !== 'math') {
          drawBoardElement(inkCtx, el);
        }
      }

      for (const st of Object.values(liveStrokes)) {
        drawBoardElement(inkCtx, st);
      }

      if (drawingStrokeRef.current) {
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
      elements,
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

    useImperativeHandle(
      ref,
      () => ({ captureCompositePng }),
      [captureCompositePng]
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
      const trimmed = textDraft.value.trim();
      if (trimmed && onElementAdd) {
        const el: TextElement = {
          id: `txt-${Math.random().toString(36).slice(2, 9)}`,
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
    }, [textDraft, onElementAdd, activeColor, strokeWidth]);

    useEffect(() => {
      if (textDraft && textAreaRef.current) {
        textAreaRef.current.focus();
      }
    }, [textDraft]);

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

      // Student shared-chalk drawing tools
      if (
        mode === 'student' &&
        (activeTool === 'chalk-pen' || activeTool === 'chalk-highlighter' || activeTool === 'chalk-eraser')
      ) {
        if (activeTool === 'chalk-eraser') {
          const hit = [...elements].reverse().find((el) => hitTestElement(el, pt));
          if (hit) onElementDelete?.(hit.id);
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
            text: 'My note...',
            color: 'amber',
            createdAt: Date.now(),
          };
          onPrivateStickyAdd?.(sticky);
          setEditingStickyId(sticky.id);
          return;
        }
        if (activeTool === 'student-eraser') {
          const hit = [...privateStrokes].reverse().find((s) => hitTestElement(s, pt));
          if (hit) onPrivateStrokeDelete?.(hit.id);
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
      if (activeTool === 'text') {
        setTextDraft({ x: pt.x, y: pt.y, value: '' });
        return;
      }

      if (activeTool === 'eraser') {
        const hit = [...elements].reverse().find((el) => hitTestElement(el, pt));
        if (hit) onElementDelete?.(hit.id);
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

      if (activeTool === 'pen' || activeTool === 'highlighter') {
        e.currentTarget.setPointerCapture(e.pointerId);
        const isHl = activeTool === 'highlighter';
        const stroke: StrokeElement = {
          id: `str-${Math.random().toString(36).slice(2, 9)}`,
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

      if (
        activeTool === 'line' ||
        activeTool === 'arrow' ||
        activeTool === 'rect' ||
        activeTool === 'ellipse'
      ) {
        e.currentTarget.setPointerCapture(e.pointerId);
        drawingShapeRef.current = {
          id: `shp-${Math.random().toString(36).slice(2, 9)}`,
          kind: 'shape',
          shapeType: activeTool,
          x1: pt.x,
          y1: pt.y,
          x2: pt.x,
          y2: pt.y,
          color: activeColor,
          width: strokeWidth,
          createdAt: Date.now(),
        };
        drawNow();
      }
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

      if (drawingStrokeRef.current) {
        const pts = drawingStrokeRef.current.points;
        const last = pts[pts.length - 1];
        if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 2.2) {
          const pressure = e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.5;
          pts.push(pt);
          drawingStrokeRef.current.pressures?.push(pressure);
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
        pendingPointsRef.current = [];
        const isPrivate = activeTool === 'student-pen' || activeTool === 'student-highlighter';
        if (isPrivate) {
          onPrivateStrokeAdd?.(finished);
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

    const mathElements = useMemo(
      () => elements.filter((el): el is MathElement => el.kind === 'math'),
      [elements]
    );

    const unresolvedPins = useMemo(
      () => confusionPins.filter((p) => !p.resolved),
      [confusionPins]
    );

    const cursorClass =
      activeTool === 'pan' || spaceDown
        ? 'cursor-grab active:cursor-grabbing'
        : activeTool === 'view'
        ? 'cursor-default'
        : activeTool === 'text'
        ? 'cursor-text'
        : activeTool === 'eraser' || activeTool === 'student-eraser' || activeTool === 'chalk-eraser'
        ? 'cursor-cell'
        : 'cursor-crosshair';

    return (
      <div
        ref={containerRef}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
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
                syncedState={art ? syncStates[art.id] : undefined}
                quizResults={art ? quizResults[art.id] : undefined}
                myQuizSubmission={art ? myQuizSubmissions[art.id] : undefined}
                onlineStudentCount={onlineStudentCount}
                onUpdateWidget={(patch) => onUpdateWidget?.(widget.id, patch)}
                onUnpin={() => onUnpinWidget?.(widget.id)}
                onExpand={() => art && onExpandArtifact?.(art.id)}
                onSyncStateChange={(st) => art && onSyncStateChange?.(art.id, st)}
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
                    title={pin.note || 'Student tapped here as confusing'}
                    className={`relative flex h-7 w-7 items-center justify-center rounded-full border-2 border-white text-white shadow-float transition-transform hover:scale-110 ${
                      mode === 'teacher' ? 'bg-rose-600' : 'bg-amber-600'
                    }`}
                  >
                    <Flame className="w-3.5 h-3.5" />
                  </button>

                  {isSelected && (
                    <div className="mt-1.5 w-56 rounded-xl border border-rose-200 bg-white p-3 shadow-float text-xs space-y-2">
                      <div className="font-semibold text-rose-700">Confusion Pin</div>
                      <p className="text-slate-600 leading-relaxed">
                        {pin.note || 'Student flagged this exact region as confusing.'}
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
                          Mark Area Clarified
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
                <Flame className="w-3.5 h-3.5" /> Flag Confusing Spot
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
                placeholder="Optional: what confused you?"
                className="h-8 w-full rounded-lg border border-slate-300 px-2.5 text-xs text-slate-900 placeholder:text-slate-500 outline-none focus:border-rose-600"
              />
              <div className="flex justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setPinDraft(null)}
                  className="h-8 rounded-lg px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onAddConfusionPin?.(pinDraft.x, pinDraft.y, pinDraft.note);
                    setPinDraft(null);
                  }}
                  className="h-8 rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-700 transition-colors"
                >
                  Pin Spot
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

          {/* Teacher Inline Text Box */}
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
                  if (ev.key === 'Enter' && !ev.shiftKey) {
                    ev.preventDefault();
                    commitTextDraft();
                  } else if (ev.key === 'Escape') {
                    setTextDraft(null);
                  }
                }}
                onBlur={commitTextDraft}
                placeholder="Type note & press Enter..."
                rows={2}
                className="min-w-[220px] rounded-lg border-2 border-indigo-500 bg-white/95 px-2.5 py-1.5 text-sm font-semibold text-slate-900 shadow-lg outline-none"
              />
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
                    <Pin className="w-3 h-3" /> Personal Note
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
                        title="Change sticky color"
                      />
                    ))}
                    <button
                      type="button"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        onPrivateStickyDelete?.(sticky.id);
                      }}
                      className="p-0.5 rounded hover:bg-black/10"
                      title="Delete sticky note"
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
                    {sticky.text || 'Click to write...'}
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
            title="Zoom out"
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
            title="Zoom in"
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
              title="Reset zoom & pan"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Helpful Hints */}
        {mode === 'teacher' && activeTool === 'ai-lasso' && (
          <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-30 whitespace-nowrap rounded-full bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white shadow-float">
            Drag around any equation, diagram, or region for Classroom AI or Math Beautify
          </div>
        )}
        {mode === 'student' && activeTool === 'student-lost-pin' && (
          <div className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 z-30 whitespace-nowrap rounded-full bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white shadow-float">
            Tap anywhere on the board that confused you to alert the teacher anonymously
          </div>
        )}
        {mode === 'student' && activeTool === 'student-tutor-lasso' && (
          <div className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 z-30 whitespace-nowrap rounded-full bg-emerald-700 px-4 py-1.5 text-xs font-semibold text-white shadow-float">
            Drag a box over any part of the board to ask your Private AI Tutor
          </div>
        )}
        {fileDragOver && (
          <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center border-4 border-dashed border-indigo-600 bg-indigo-600/10">
            <div className="rounded-2xl border border-indigo-200 bg-white px-6 py-4 text-sm font-semibold text-indigo-700 shadow-modal">
              Drop Image or PDF to import onto Whiteboard Slides
            </div>
          </div>
        )}
      </div>
    );
  }
);
