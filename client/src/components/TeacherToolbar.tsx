import React, { useEffect, useRef, useState } from 'react';
import { BoardBackground, BoardTool, SubjectWidgetKind } from '@shared/types';
import {
  BookOpen,
  Camera,
  ChevronUp,
  Circle,
  Code2,
  Compass,
  Eraser,
  FileUp,
  Flame,
  FlaskConical,
  Grid3X3,
  Hand,
  Highlighter,
  Layers,
  Minus,
  MousePointer,
  MoveUpRight,
  Pen,
  Plus,
  Shield,
  Sparkles,
  Square,
  Trash2,
  Type,
  Undo2,
} from 'lucide-react';

interface TeacherToolbarProps {
  activeTool: BoardTool;
  onSelectTool: (tool: BoardTool) => void;
  activeColor: string;
  onSelectColor: (color: string) => void;
  strokeWidth: number;
  onChangeStrokeWidth: (w: number) => void;
  background: BoardBackground;
  onChangeBackground: (bg: BoardBackground) => void;
  palmRejection: boolean;
  onTogglePalmRejection: () => void;
  showHeatmap: boolean;
  unresolvedPinCount: number;
  onToggleHeatmap: () => void;
  hasPinnedWidgets: boolean;
  drawOverWidgets: boolean;
  onToggleDrawOverWidgets: () => void;
  onImportFiles: (files: FileList) => void;
  onUndo: () => void;
  onClear: () => void;
  onManualSnapshot?: () => void;
  onPinSubjectToolkit?: (kind: SubjectWidgetKind) => void;
  onOpenBookImporter?: () => void;
  hideHeatmap?: boolean;
}

type ShapeTool = 'line' | 'arrow' | 'rect' | 'ellipse';
type ToolbarPopover = 'shapes' | 'ink' | 'insert' | 'paper' | 'clear' | null;

const COLORS: Array<{ hex: string; name: string }> = [
  { hex: '#0f172a', name: 'Slate Ink' },
  { hex: '#4f46e5', name: 'Indigo' },
  { hex: '#e11d48', name: 'Crimson' },
  { hex: '#047857', name: 'Emerald' },
  { hex: '#d97706', name: 'Amber' },
  { hex: '#0284c7', name: 'Sky' },
  { hex: '#ffffff', name: 'Chalk White' },
];

const STROKE_SIZES: Array<{ value: number; label: string }> = [
  { value: 3, label: 'Fine' },
  { value: 5, label: 'Med' },
  { value: 8, label: 'Bold' },
];

const BACKGROUNDS: Array<{ id: BoardBackground; label: string }> = [
  { id: 'white', label: 'Plain' },
  { id: 'dots', label: 'Dots' },
  { id: 'grid', label: 'Grid' },
  { id: 'lined', label: 'Lined' },
  { id: 'cornell', label: 'Cornell' },
  { id: 'split', label: 'Split' },
  { id: 'chalkboard', label: 'Chalk' },
];

const SHAPE_TOOLS: Array<{ id: ShapeTool; label: string; icon: React.ReactNode }> = [
  { id: 'line', label: 'Line', icon: <Minus className="w-4 h-4" /> },
  { id: 'arrow', label: 'Arrow', icon: <MoveUpRight className="w-4 h-4" /> },
  { id: 'rect', label: 'Box', icon: <Square className="w-4 h-4" /> },
  { id: 'ellipse', label: 'Circle', icon: <Circle className="w-4 h-4" /> },
];

function isShapeTool(tool: BoardTool): tool is ShapeTool {
  return tool === 'line' || tool === 'arrow' || tool === 'rect' || tool === 'ellipse';
}

export const TeacherToolbar: React.FC<TeacherToolbarProps> = ({
  activeTool,
  onSelectTool,
  activeColor,
  onSelectColor,
  strokeWidth,
  onChangeStrokeWidth,
  background,
  onChangeBackground,
  palmRejection,
  onTogglePalmRejection,
  showHeatmap,
  unresolvedPinCount,
  onToggleHeatmap,
  hasPinnedWidgets,
  drawOverWidgets,
  onToggleDrawOverWidgets,
  onImportFiles,
  onUndo,
  onClear,
  onManualSnapshot,
  onPinSubjectToolkit,
  onOpenBookImporter,
  hideHeatmap = false,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const [openPopover, setOpenPopover] = useState<ToolbarPopover>(null);
  const [lastShape, setLastShape] = useState<ShapeTool>('rect');

  useEffect(() => {
    if (isShapeTool(activeTool)) {
      setLastShape(activeTool);
    }
  }, [activeTool]);

  useEffect(() => {
    if (!openPopover) return;
    const onPointerDown = (ev: PointerEvent) => {
      if (dockRef.current && !dockRef.current.contains(ev.target as Node)) {
        setOpenPopover(null);
      }
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setOpenPopover(null);
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openPopover]);

  const togglePopover = (pop: Exclude<ToolbarPopover, null>) => {
    setOpenPopover((cur) => (cur === pop ? null : pop));
  };

  const selectDirectTool = (tool: BoardTool) => {
    onSelectTool(tool);
    setOpenPopover(null);
  };

  const isInkApplicable =
    activeTool === 'pen' ||
    activeTool === 'highlighter' ||
    activeTool === 'text' ||
    isShapeTool(activeTool);

  const activeShapeMeta =
    SHAPE_TOOLS.find((s) => s.id === (isShapeTool(activeTool) ? activeTool : lastShape)) ||
    SHAPE_TOOLS[2];

  const activeBgLabel = BACKGROUNDS.find((b) => b.id === background)?.label || 'Plain';

  return (
    <div
      ref={dockRef}
      className="pointer-events-auto relative flex max-w-full flex-wrap justify-center xl:flex-nowrap items-center gap-1 rounded-2xl border border-slate-200 bg-white/95 px-2 py-1.5 shadow-float backdrop-blur-md"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,application/pdf"
        multiple
        onChange={(e) => {
          if (e.target.files?.length) {
            onImportFiles(e.target.files);
            e.target.value = '';
          }
        }}
        className="hidden"
      />

      {/* Group 1: Core Drawing & Navigation Tools */}
      <div className="flex items-center gap-0.5">
        {(
          [
            { id: 'pen', label: 'Pen (P)', icon: <Pen className="w-4 h-4" /> },
            { id: 'highlighter', label: 'Highlighter (H)', icon: <Highlighter className="w-4 h-4" /> },
            { id: 'eraser', label: 'Eraser (E)', icon: <Eraser className="w-4 h-4" /> },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => selectDirectTool(t.id)}
            title={t.label}
            aria-label={t.label}
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
              activeTool === t.id
                ? 'bg-slate-900 text-white shadow-surface'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {t.icon}
          </button>
        ))}

        {/* Shapes Flyout Trigger */}
        <div className="relative">
          <button
            type="button"
            onClick={() => togglePopover('shapes')}
            title={`Shapes (${activeShapeMeta.label})`}
            aria-label="Shapes"
            className={`inline-flex h-8 items-center gap-0.5 rounded-lg px-2 transition-colors ${
              isShapeTool(activeTool)
                ? 'bg-slate-900 text-white shadow-surface'
                : openPopover === 'shapes'
                ? 'bg-slate-100 text-slate-900'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {activeShapeMeta.icon}
            <ChevronUp className="w-3 h-3 opacity-75" />
          </button>

          {openPopover === 'shapes' && (
            <div className="absolute bottom-full left-0 mb-2.5 flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1.5 shadow-float z-40">
              {SHAPE_TOOLS.map((shape) => (
                <button
                  key={shape.id}
                  type="button"
                  onClick={() => {
                    setLastShape(shape.id);
                    onSelectTool(shape.id);
                    setOpenPopover(null);
                  }}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors ${
                    activeTool === shape.id
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {shape.icon}
                  <span>{shape.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {(
          [
            { id: 'text', label: 'Text (T)', icon: <Type className="w-4 h-4" /> },
            { id: 'laser', label: 'Laser Pointer', icon: <MousePointer className="w-4 h-4" /> },
            { id: 'pan', label: 'Pan Board (S)', icon: <Hand className="w-4 h-4" /> },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => selectDirectTool(t.id)}
            title={t.label}
            aria-label={t.label}
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
              activeTool === t.id
                ? 'bg-slate-900 text-white shadow-surface'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {t.icon}
          </button>
        ))}
      </div>

      <div className="mx-0.5 h-5 w-px bg-slate-200" />

      {/* Group 2: Contextual Ink Color & Stroke Style Popover */}
      <div className="relative">
        <button
          type="button"
          onClick={() => togglePopover('ink')}
          title="Ink color, stroke size & stylus palm rejection"
          className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2 text-xs font-medium transition-colors ${
            openPopover === 'ink'
              ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
          } ${isInkApplicable ? '' : 'opacity-60'}`}
        >
          <span
            style={{ backgroundColor: activeColor }}
            className={`h-4 w-4 rounded-full border ${
              activeColor === '#ffffff' ? 'border-slate-300' : 'border-slate-900/15'
            }`}
          />
          <span className="font-mono text-xs tabular-nums text-slate-600">{strokeWidth}px</span>
          {palmRejection && (
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-700" title="Palm rejection ON" />
          )}
          <ChevronUp className="w-3 h-3 text-slate-500" />
        </button>

        {openPopover === 'ink' && (
          <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2.5 w-64 rounded-xl border border-slate-200 bg-white p-3.5 shadow-float z-40 space-y-3 whitespace-normal">
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Ink Color
              </div>
              <div className="flex items-center justify-between gap-1">
                {COLORS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    onClick={() => onSelectColor(c.hex)}
                    title={c.name}
                    aria-label={c.name}
                    className={`flex h-6 w-6 items-center justify-center rounded-full transition-transform ${
                      activeColor === c.hex
                        ? 'ring-2 ring-indigo-600 ring-offset-1 scale-110'
                        : 'hover:scale-110'
                    }`}
                  >
                    <span
                      style={{ backgroundColor: c.hex }}
                      className={`h-4 w-4 rounded-full border ${
                        c.hex === '#ffffff' ? 'border-slate-300' : 'border-slate-900/15'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Stroke Width
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {STROKE_SIZES.map((s) => (
                  <button
                    key={s.value}
                    type="button"
                    onClick={() => onChangeStrokeWidth(s.value)}
                    className={`flex h-8 items-center justify-center gap-1.5 rounded-lg border text-xs font-medium transition-colors ${
                      strokeWidth === s.value
                        ? 'border-indigo-200 bg-indigo-50 text-indigo-700 font-semibold'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      style={{ width: s.value + 3, height: s.value + 3 }}
                      className="block rounded-full bg-slate-800"
                    />
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-slate-200 pt-2">
              <button
                type="button"
                onClick={onTogglePalmRejection}
                className="flex h-8 w-full items-center justify-between rounded-lg px-2 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <Shield className={`w-3.5 h-3.5 ${palmRejection ? 'text-emerald-700' : 'text-slate-500'}`} />
                  Stylus Palm Rejection
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    palmRejection
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {palmRejection ? 'ON' : 'OFF'}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Group 3: AI Lasso Hero Tool */}
      <button
        type="button"
        onClick={() => selectDirectTool('ai-lasso')}
        title="AI Lasso (L): Lasso any region for Quizzes, Graphs, Simulations, Notes, or Math Beautifier"
        className={`inline-flex h-8 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-all ${
          activeTool === 'ai-lasso'
            ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-surface ring-2 ring-indigo-200'
            : 'border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
        }`}
      >
        <Sparkles className="w-3.5 h-3.5" />
        <span>AI Lasso</span>
      </button>

      <div className="mx-0.5 h-5 w-px bg-slate-200" />

      {/* Group 4: Insert Widget / Media & Board Paper Popovers */}
      <div className="relative">
        <button
          type="button"
          onClick={() => togglePopover('insert')}
          title="Insert interactive subject toolkits, images, PDFs, or book chapters"
          className={`inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
            openPopover === 'insert'
              ? 'bg-indigo-50 text-indigo-700'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <Plus className="w-3.5 h-3.5 text-indigo-600" />
          <span>Insert</span>
        </button>

        {openPopover === 'insert' && (
          <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2.5 w-60 rounded-xl border border-slate-200 bg-white p-2 shadow-float z-40 space-y-1 whitespace-normal">
            {onPinSubjectToolkit && (
              <>
                <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Subject Toolkits
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onPinSubjectToolkit('code_sandbox');
                    setOpenPopover(null);
                  }}
                  className="flex h-8 w-full items-center gap-2 rounded-lg px-2.5 text-xs font-medium text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 transition-colors"
                >
                  <Code2 className="w-4 h-4 text-indigo-600" />
                  JS Code Runner Sandbox
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onPinSubjectToolkit('periodic_table');
                    setOpenPopover(null);
                  }}
                  className="flex h-8 w-full items-center gap-2 rounded-lg px-2.5 text-xs font-medium text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 transition-colors"
                >
                  <FlaskConical className="w-4 h-4 text-emerald-700" />
                  Interactive Periodic Table
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onPinSubjectToolkit('protractor');
                    setOpenPopover(null);
                  }}
                  className="flex h-8 w-full items-center gap-2 rounded-lg px-2.5 text-xs font-medium text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 transition-colors"
                >
                  <Compass className="w-4 h-4 text-amber-700" />
                  Angle &amp; Trig Protractor
                </button>
                <div className="my-1 border-t border-slate-200" />
              </>
            )}

            <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Media &amp; Readings
            </div>
            <button
              type="button"
              onClick={() => {
                setOpenPopover(null);
                fileInputRef.current?.click();
              }}
              className="flex h-8 w-full items-center gap-2 rounded-lg px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors"
            >
              <FileUp className="w-4 h-4 text-indigo-600" />
              Upload Image or PDF Slides
            </button>
            {onOpenBookImporter && (
              <button
                type="button"
                onClick={() => {
                  setOpenPopover(null);
                  onOpenBookImporter();
                }}
                className="flex h-8 w-full items-center gap-2 rounded-lg px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <BookOpen className="w-4 h-4 text-indigo-600" />
                Books, PDFs &amp; arXiv Papers
              </button>
            )}
          </div>
        )}
      </div>

      {/* Board Paper Popover */}
      <div className="relative">
        <button
          type="button"
          onClick={() => togglePopover('paper')}
          title="Board paper background & checkpoint"
          className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors ${
            openPopover === 'paper'
              ? 'bg-indigo-50 text-indigo-700'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <Grid3X3 className="w-3.5 h-3.5 text-slate-500" />
          <span>{activeBgLabel}</span>
          <ChevronUp className="w-3 h-3 text-slate-500" />
        </button>

        {openPopover === 'paper' && (
          <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2.5 w-56 rounded-xl border border-slate-200 bg-white p-3 shadow-float z-40 space-y-2.5 whitespace-normal">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Board Paper
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {BACKGROUNDS.map((bg) => (
                <button
                  key={bg.id}
                  type="button"
                  onClick={() => {
                    onChangeBackground(bg.id);
                    setOpenPopover(null);
                  }}
                  className={`flex h-8 items-center justify-center rounded-lg border text-xs font-medium transition-colors ${
                    background === bg.id
                      ? 'border-indigo-200 bg-indigo-50 text-indigo-700 font-semibold'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {bg.label}
                </button>
              ))}
            </div>
            {onManualSnapshot && (
              <div className="border-t border-slate-200 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    onManualSnapshot();
                    setOpenPopover(null);
                  }}
                  className="flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 transition-colors"
                >
                  <Camera className="w-3.5 h-3.5" />
                  Save Snapshot Checkpoint
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Group 5: Heatmap & Conditional Ink-Over-Widgets */}
      {!hideHeatmap && (
        <button
          type="button"
          onClick={onToggleHeatmap}
          title="Toggle Student Confusion Heatmap pins"
          aria-label="Toggle Confusion Heatmap"
          className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-xs font-semibold transition-colors ${
            showHeatmap
              ? 'border-rose-600 bg-rose-600 text-white'
              : unresolvedPinCount > 0
              ? 'border-rose-200 bg-rose-50 text-rose-700'
              : 'border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Flame className="w-4 h-4" />
          {unresolvedPinCount > 0 && <span className="font-mono tabular-nums">{unresolvedPinCount}</span>}
        </button>
      )}

      {hasPinnedWidgets && (
        <button
          type="button"
          onClick={onToggleDrawOverWidgets}
          title="Draw ink directly on top of pinned widgets"
          className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
            drawOverWidgets
              ? 'border-amber-300 bg-amber-50 text-amber-800'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Ink Over</span>
        </button>
      )}

      <div className="mx-0.5 h-5 w-px bg-slate-200" />

      {/* Group 6: Undo & Guarded Clear */}
      <button
        type="button"
        onClick={onUndo}
        title="Undo last item (Cmd/Ctrl+Z)"
        aria-label="Undo"
        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
      >
        <Undo2 className="w-4 h-4" />
      </button>

      <div className="relative">
        <button
          type="button"
          onClick={() => togglePopover('clear')}
          title="Clear current slide"
          aria-label="Clear slide"
          className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
            openPopover === 'clear'
              ? 'bg-rose-50 text-rose-700'
              : 'text-rose-600 hover:bg-rose-50'
          }`}
        >
          <Trash2 className="w-4 h-4" />
        </button>

        {openPopover === 'clear' && (
          <div className="absolute bottom-full right-0 mb-2.5 w-60 rounded-xl border border-slate-200 bg-white p-3.5 shadow-float z-40 space-y-2.5 whitespace-normal">
            <div className="text-xs font-semibold text-slate-900">Clear this slide?</div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Removes all ink and shapes on the current slide. A backup snapshot is saved first.
            </p>
            <div className="flex items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setOpenPopover(null)}
                className="h-8 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onClear();
                  setOpenPopover(null);
                }}
                className="h-8 rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-700 transition-colors"
              >
                Clear Slide
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
