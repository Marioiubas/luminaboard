import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BoardBackground,
  BoardTool,
  ShapeType,
  StickyColor,
  SubjectWidgetKind,
} from '@shared/types';
import {
  FlaskConical,
  BookOpen,
  EyeOff,
  Sigma,
  Table2,
  Camera,
  ChevronUp,
  Circle,
  Diamond,
  Eraser,
  FileUp,
  Flame,
  Grid3X3,
  Hand,
  Highlighter,
  Layers,
  LayoutGrid,
  Minus,
  MousePointer2,
  MoveHorizontal,
  MoveUpRight,
  Pen,
  PenLine,
  PaintBucket,
  Plus,
  Shapes,
  Shield,
  Sparkles,
  Square,
  StickyNote,
  Trash2,
  Triangle,
  Type,
  Undo2,
  Redo2,
  Ruler,
  DraftingCompass,
  Wand2,
  Crosshair,
} from 'lucide-react';
import { PrismCard } from './fx/PrismCard';
import { STICKY_PAPER } from '../utils/canvasRenderer';
import { TOOLKIT_CATEGORIES, TOOLKITS, ToolkitCategory } from './toolkits/toolkitRegistry';
import { t as tr } from '../i18n';
import type { InstrumentKind } from '@shared/voiceTools';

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
  smartShapes?: boolean;
  onToggleSmartShapes?: () => void;
  fillShapes?: boolean;
  onToggleFillShapes?: () => void;
  stickyColor?: StickyColor;
  onSelectStickyColor?: (color: StickyColor) => void;
  showHeatmap: boolean;
  unresolvedPinCount: number;
  onToggleHeatmap: () => void;
  hasPinnedWidgets: boolean;
  drawOverWidgets: boolean;
  onToggleDrawOverWidgets: () => void;
  onImportFiles: (files: FileList) => void;
  onUndo: () => void;
  onRedo?: () => void;
  canRedo?: boolean;
  /** The ruler, protractor or compass that is out, and picking one (again: put away). */
  instrument?: InstrumentKind | null;
  onPickInstrument?: (kind: InstrumentKind) => void;
  onClear: () => void;
  onManualSnapshot?: () => void;
  onPinSubjectToolkit?: (kind: SubjectWidgetKind) => void;
  /** Opens the laboratory's experiments. */
  onOpenLab?: () => void;
  onOpenBookImporter?: () => void;
  /** Opens the LaTeX formula editor. */
  onOpenFormulaEditor?: () => void;
  onOpenDiagram?: () => void;
  /** Opens the window for tables, charts, number lines, timelines… */
  onOpenTable?: () => void;
  /** Opens the free-form sketch canvas beside the board. */
  onOpenSketch?: () => void;
  /** Opens AI theme grouping for the sticky notes on this slide. */
  onGroupStickies?: () => void;
  hideHeatmap?: boolean;
}

type ToolbarPopover = 'shapes' | 'ink' | 'insert' | 'paper' | 'clear' | 'sticky' | null;

const COLORS: Array<{ hex: string; name: string }> = [
  { hex: '#0f172a', name: 'Slate Ink' },
  { hex: '#4f46e5', name: 'Indigo' },
  { hex: '#7c3aed', name: 'Violet' },
  { hex: '#e11d48', name: 'Crimson' },
  { hex: '#047857', name: 'Emerald' },
  { hex: '#d97706', name: 'Amber' },
  { hex: '#0284c7', name: 'Sky' },
  { hex: '#ffffff', name: 'Chalk White' },
];

const STROKE_SIZES: Array<{ value: number; label: string }> = [
  { value: 3, label: tr('Fine') },
  { value: 5, label: tr('Med') },
  { value: 8, label: tr('Bold') },
  { value: 14, label: tr('XL') },
];

const BACKGROUNDS: Array<{ id: BoardBackground; label: string }> = [
  { id: 'white', label: tr('Plain') },
  { id: 'dots', label: tr('Dots') },
  { id: 'grid', label: tr('Grid') },
  { id: 'lined', label: tr('Lined') },
  { id: 'cornell', label: tr('Cornell') },
  { id: 'split', label: tr('Split') },
  { id: 'chalkboard', label: tr('Chalk') },
];

const AxesIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className={className} aria-hidden="true">
    <path d="M4 20V4M4 20h16M4 4l-2 3M4 4l2 3M20 20l-3-2M20 20l-3 2" />
    <path d="M7 15c2-6 5-8 10-9" strokeDasharray="2 2.5" />
  </svg>
);

const SHAPE_TOOLS: Array<{ id: ShapeType | 'cover'; label: string; icon: React.ReactNode }> = [
  { id: 'line', label: tr('Line'), icon: <Minus className="w-4 h-4" /> },
  { id: 'arrow', label: tr('Arrow'), icon: <MoveUpRight className="w-4 h-4" /> },
  { id: 'double_arrow', label: tr('Both ways'), icon: <MoveHorizontal className="w-4 h-4" /> },
  { id: 'axes', label: tr('Axes'), icon: <AxesIcon className="w-4 h-4" /> },
  { id: 'rect', label: tr('Box'), icon: <Square className="w-4 h-4" /> },
  { id: 'ellipse', label: tr('Circle'), icon: <Circle className="w-4 h-4" /> },
  { id: 'triangle', label: tr('Triangle'), icon: <Triangle className="w-4 h-4" /> },
  { id: 'diamond', label: tr('Decision'), icon: <Diamond className="w-4 h-4" /> },
  { id: 'cover', label: tr('Cover'), icon: <EyeOff className="w-4 h-4" /> },
];

const ProtractorIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M2 18a10 10 0 0 1 20 0z" />
    <path d="M12 18l5-6M12 8v2M5.5 12l1.4 1.2" />
  </svg>
);
const INSTRUMENT_BUTTONS: Array<{ kind: InstrumentKind; label: string; icon: React.ReactNode }> = [
  { kind: 'ruler', label: tr('Ruler'), icon: <Ruler className="h-4 w-4" /> },
  { kind: 'protractor', label: tr('Protractor'), icon: <ProtractorIcon className="h-4 w-4" /> },
  { kind: 'compass', label: tr('Compass'), icon: <DraftingCompass className="h-4 w-4" /> },
];

const STICKY_COLORS: Array<{ id: StickyColor; label: string }> = [
  { id: 'amber', label: tr('Yellow') },
  { id: 'sky', label: tr('Blue') },
  { id: 'emerald', label: tr('Green') },
  { id: 'rose', label: tr('Pink') },
  { id: 'violet', label: tr('Lilac') },
];

const SHAPE_IDS = new Set<string>(SHAPE_TOOLS.map((s) => s.id));

function isShapeTool(tool: BoardTool): tool is ShapeType | 'cover' {
  return SHAPE_IDS.has(tool);
}

const toolBtnClass = (active: boolean) =>
  `flex h-8 w-8 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
    active ? 'bg-slate-900 text-white shadow-surface' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
  }`;

const sectionLabel = 'text-[11px] font-semibold uppercase tracking-wider text-slate-500';

const ToggleRow: React.FC<{
  icon: React.ReactNode;
  label: string;
  hint?: string;
  on: boolean;
  onToggle: () => void;
}> = ({ icon, label, hint, on, onToggle }) => (
  <button
    type="button"
    role="switch"
    aria-checked={on}
    onClick={onToggle}
    className="flex min-h-8 w-full items-center justify-between gap-2 rounded-lg px-2 py-1 text-left text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
  >
    <span className="flex items-center gap-2">
      {icon}
      <span>
        <span className="block">{label}</span>
        {hint && <span className="block text-[11px] font-normal text-slate-500">{hint}</span>}
      </span>
    </span>
    <span
      className={`flex-shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
        on ? 'border border-emerald-200 bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
      }`}
    >
      {on ? tr('ON') : tr('OFF')}
    </span>
  </button>
);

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
  smartShapes = false,
  onToggleSmartShapes,
  fillShapes = false,
  onToggleFillShapes,
  stickyColor = 'amber',
  onSelectStickyColor,
  showHeatmap,
  unresolvedPinCount,
  onToggleHeatmap,
  hasPinnedWidgets,
  drawOverWidgets,
  onToggleDrawOverWidgets,
  onImportFiles,
  onUndo,
  onRedo,
  canRedo,
  instrument,
  onPickInstrument,
  onClear,
  onManualSnapshot,
  onPinSubjectToolkit,
  onOpenLab,
  onOpenBookImporter,
  onOpenFormulaEditor,
  onOpenDiagram,
  onOpenTable,
  onOpenSketch,
  onGroupStickies,
  hideHeatmap = false,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const [openPopover, setOpenPopover] = useState<ToolbarPopover>(null);
  const [lastShape, setLastShape] = useState<ShapeType | 'cover'>('rect');
  const [toolkitFilter, setToolkitFilter] = useState<ToolkitCategory | 'All'>('All');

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
    activeTool === 'sticky' ||
    isShapeTool(activeTool);

  const activeShapeMeta =
    SHAPE_TOOLS.find((s) => s.id === (isShapeTool(activeTool) ? activeTool : lastShape)) ||
    SHAPE_TOOLS[4];

  const activeBgLabel = BACKGROUNDS.find((b) => b.id === background)?.label || tr('Plain');
  const isCustomColor = !COLORS.some((c) => c.hex.toLowerCase() === activeColor.toLowerCase());

  const visibleToolkits = useMemo(
    () => (toolkitFilter === 'All' ? TOOLKITS : TOOLKITS.filter((t) => t.category === toolkitFilter)),
    [toolkitFilter]
  );

  return (
    <div
      ref={dockRef}
      role="toolbar"
      aria-label={tr('Whiteboard tools')}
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
            { id: 'select', label: tr('Select & move (V)'), icon: <MousePointer2 className="w-4 h-4" /> },
            { id: 'pen', label: tr('Pen (P) — hold still to snap shapes'), icon: <Pen className="w-4 h-4" /> },
            { id: 'highlighter', label: tr('Highlighter (H)'), icon: <Highlighter className="w-4 h-4" /> },
            { id: 'eraser', label: tr('Eraser (E) — drag across ink'), icon: <Eraser className="w-4 h-4" /> },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => selectDirectTool(t.id)}
            title={t.label}
            aria-label={t.label}
            aria-pressed={activeTool === t.id}
            className={toolBtnClass(activeTool === t.id)}
          >
            {t.icon}
          </button>
        ))}

        {/* Shapes Flyout Trigger */}
        <div className="md:relative">
          <button
            type="button"
            onClick={() => togglePopover('shapes')}
            title={tr('Shapes ({label})', { label: activeShapeMeta.label })}
            aria-label={tr('Shapes')}
            aria-expanded={openPopover === 'shapes'}
            className={`inline-flex h-8 items-center gap-0.5 rounded-lg px-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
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
            <div className="absolute bottom-full left-0 mb-2.5 max-md:inset-x-0 max-md:mx-auto max-md:max-w-full max-md:translate-x-0 max-md:max-h-[60dvh] max-md:overflow-y-auto w-72 rounded-xl border border-slate-200 bg-white p-2.5 shadow-float z-40 space-y-2 whitespace-normal">
              <div className={`${sectionLabel} flex items-center gap-1.5 px-0.5`}>
                <Shapes className="h-3.5 w-3.5" />{' '}{tr('Shapes & diagrams')}
              </div>
              <div className="grid grid-cols-4 gap-1">
                {SHAPE_TOOLS.map((shape) => (
                  <button
                    key={shape.id}
                    type="button"
                    onClick={() => {
                      setLastShape(shape.id);
                      onSelectTool(shape.id);
                      setOpenPopover(null);
                    }}
                    aria-pressed={activeTool === shape.id}
                    className={`flex h-14 flex-col items-center justify-center gap-1 rounded-lg text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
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
              {onPickInstrument && <>
              <div className={`${sectionLabel} flex items-center gap-1.5 border-t border-slate-200 px-0.5 pt-2`}>
                <Ruler className="h-3.5 w-3.5" />{' '}{tr('Measure and draw')}
              </div>
              <div className="grid grid-cols-3 gap-1">
                {INSTRUMENT_BUTTONS.map(({ kind, label, icon }) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => {
                      onPickInstrument(kind);
                      setOpenPopover(null);
                    }}
                    aria-pressed={instrument === kind}
                    className={`flex h-14 flex-col items-center justify-center gap-1 rounded-lg text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                      instrument === kind ? 'bg-indigo-600 text-white' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {icon}
                    <span>{label}</span>
                  </button>
                ))}
              </div>
              </>}
              {onToggleFillShapes && (
                <div className="border-t border-slate-200 pt-1.5">
                  <ToggleRow
                    icon={<PaintBucket className={`h-3.5 w-3.5 ${fillShapes ? 'text-indigo-600' : 'text-slate-500'}`} />}
                    label={tr('Fill closed shapes')}
                    hint={tr('Soft tint of the ink colour')}
                    on={fillShapes}
                    onToggle={onToggleFillShapes}
                  />
                </div>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => selectDirectTool('text')}
          title={tr('Text (T)')}
          aria-label={tr('Text (T)')}
          aria-pressed={activeTool === 'text'}
          className={toolBtnClass(activeTool === 'text')}
        >
          <Type className="w-4 h-4" />
        </button>

        {/* Sticky note tool with paper colour picker */}
        <div className="md:relative">
          <button
            type="button"
            onClick={() => {
              if (activeTool === 'sticky') {
                togglePopover('sticky');
              } else {
                selectDirectTool('sticky');
              }
            }}
            title={tr('Sticky note (N) — click again to change colour')}
            aria-label={tr('Sticky note (N)')}
            aria-pressed={activeTool === 'sticky'}
            className={`relative ${toolBtnClass(activeTool === 'sticky')}`}
          >
            <StickyNote className="w-4 h-4" />
            <span
              aria-hidden="true"
              style={{ backgroundColor: STICKY_PAPER[stickyColor].border }}
              className="absolute bottom-1 right-1 h-1.5 w-1.5 rounded-full ring-1 ring-white"
            />
          </button>
          {openPopover === 'sticky' && (
            <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2.5 max-md:inset-x-0 max-md:mx-auto max-md:w-fit max-md:max-w-full max-md:translate-x-0 rounded-xl border border-slate-200 bg-white p-2 shadow-float z-40">
              <div className={`${sectionLabel} mb-1.5 px-0.5`}>{tr('Note colour')}</div>
              <div className="flex items-center gap-1.5">
                {STICKY_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    title={c.label}
                    aria-label={tr('{label} sticky note', { label: c.label })}
                    aria-pressed={stickyColor === c.id}
                    onClick={() => {
                      onSelectStickyColor?.(c.id);
                      onSelectTool('sticky');
                      setOpenPopover(null);
                    }}
                    style={{ backgroundColor: STICKY_PAPER[c.id].fill, borderColor: STICKY_PAPER[c.id].border }}
                    className={`h-7 w-7 rounded-lg border-2 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                      stickyColor === c.id ? 'scale-110 ring-2 ring-indigo-600 ring-offset-1' : 'hover:scale-105'
                    }`}
                  />
                ))}
              </div>
              {onGroupStickies && (
                <button
                  type="button"
                  onClick={() => {
                    setOpenPopover(null);
                    onGroupStickies();
                  }}
                  className="mt-2 flex h-8 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-amber-50 px-2.5 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  <Shapes className="h-3.5 w-3.5" />
                  {tr('Group notes by theme')}
                </button>
              )}
            </div>
          )}
        </div>

        {(
          [
            { id: 'laser', label: tr('Laser Pointer'), icon: <Crosshair className="w-4 h-4" /> },
            { id: 'pan', label: tr('Pan Board (S)'), icon: <Hand className="w-4 h-4" /> },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => selectDirectTool(t.id)}
            title={t.label}
            aria-label={t.label}
            aria-pressed={activeTool === t.id}
            className={toolBtnClass(activeTool === t.id)}
          >
            {t.icon}
          </button>
        ))}
      </div>

      <div className="mx-0.5 h-5 w-px bg-slate-200" />

      {/* Group 2: Contextual Ink Color & Stroke Style Popover */}
      <div className="md:relative">
        <button
          type="button"
          onClick={() => togglePopover('ink')}
          title={tr('Ink colour, stroke size, smart shapes & palm rejection')}
          aria-expanded={openPopover === 'ink'}
          className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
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
          {smartShapes && (
            <Wand2 className="h-3 w-3 text-indigo-600" aria-label={tr('Smart shapes on')} />
          )}
          {palmRejection && (
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-700" title={tr('Palm rejection ON')} />
          )}
          <ChevronUp className="w-3 h-3 text-slate-500" />
        </button>

        {openPopover === 'ink' && (
          <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2.5 max-md:inset-x-0 max-md:mx-auto max-md:max-w-full max-md:translate-x-0 max-md:max-h-[60dvh] max-md:overflow-y-auto w-72 rounded-xl border border-slate-200 bg-white p-3.5 shadow-float z-40 space-y-3 whitespace-normal">
            <div className="space-y-1.5">
              <div className={sectionLabel}>{tr('Ink Colour')}</div>
              <div className="flex flex-wrap items-center gap-1">
                {COLORS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    onClick={() => onSelectColor(c.hex)}
                    title={c.name}
                    aria-label={c.name}
                    aria-pressed={activeColor === c.hex}
                    className={`flex h-7 w-7 items-center justify-center rounded-full transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                      activeColor === c.hex
                        ? 'ring-2 ring-indigo-600 ring-offset-1 scale-110'
                        : 'hover:scale-110'
                    }`}
                  >
                    <span
                      style={{ backgroundColor: c.hex }}
                      className={`h-5 w-5 rounded-full border ${
                        c.hex === '#ffffff' ? 'border-slate-300' : 'border-slate-900/15'
                      }`}
                    />
                  </button>
                ))}
                <label
                  title={tr('Custom colour')}
                  className={`relative flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition-transform focus-within:ring-2 focus-within:ring-indigo-500 ${
                    isCustomColor ? 'ring-2 ring-indigo-600 ring-offset-1 scale-110' : 'hover:scale-110'
                  }`}
                >
                  <span
                    className="h-5 w-5 rounded-full border border-slate-900/15"
                    style={{
                      background: isCustomColor
                        ? activeColor
                        : 'conic-gradient(#e11d48, #d97706, #047857, #0284c7, #4f46e5, #7c3aed, #e11d48)',
                    }}
                  />
                  <input
                    type="color"
                    aria-label={tr('Pick a custom ink colour')}
                    value={/^#[0-9a-f]{6}$/i.test(activeColor) ? activeColor : '#4f46e5'}
                    onChange={(e) => onSelectColor(e.target.value)}
                    className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                  />
                </label>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className={sectionLabel}>{tr('Stroke Width')}</div>
              <div className="grid grid-cols-4 gap-1.5">
                {STROKE_SIZES.map((s) => (
                  <button
                    key={s.value}
                    type="button"
                    onClick={() => onChangeStrokeWidth(s.value)}
                    aria-pressed={strokeWidth === s.value}
                    className={`flex h-8 items-center justify-center gap-1 rounded-lg border text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                      strokeWidth === s.value
                        ? 'border-indigo-200 bg-indigo-50 text-indigo-700 font-semibold'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      style={{ width: Math.min(12, s.value + 2), height: Math.min(12, s.value + 2) }}
                      className="block rounded-full bg-slate-800"
                    />
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-slate-200 pt-1.5 space-y-0.5">
              {onToggleSmartShapes && (
                <ToggleRow
                  icon={<Wand2 className={`w-3.5 h-3.5 ${smartShapes ? 'text-indigo-600' : 'text-slate-500'}`} />}
                  label={tr('Smart shapes')}
                  hint={tr('Hold the pen still to snap lines, circles & polygons')}
                  on={smartShapes}
                  onToggle={onToggleSmartShapes}
                />
              )}
              <ToggleRow
                icon={<Shield className={`w-3.5 h-3.5 ${palmRejection ? 'text-emerald-700' : 'text-slate-500'}`} />}
                label={tr('Stylus palm rejection')}
                hint={tr('Ignore touch while drawing with a pen')}
                on={palmRejection}
                onToggle={onTogglePalmRejection}
              />
            </div>
          </div>
        )}
      </div>

      {/* Group 3: AI Lasso Hero Tool */}
      <button
        type="button"
        onClick={() => selectDirectTool('ai-lasso')}
        title={tr('AI Lasso (L): Lasso any region for quizzes, graphs, simulations, notes, explanations or worked solutions')}
        aria-pressed={activeTool === 'ai-lasso'}
        className={`inline-flex h-8 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
          activeTool === 'ai-lasso'
            ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-surface ring-2 ring-indigo-200'
            : 'border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
        }`}
      >
        <Sparkles className="w-3.5 h-3.5" />
        <span>{tr('AI Lasso')}</span>
      </button>

      <div className="mx-0.5 h-5 w-px bg-slate-200" />

      {/* Group 4: Toolkit Gallery / Media & Board Paper Popovers */}
      <div className="md:relative">
        <button
          type="button"
          onClick={() => togglePopover('insert')}
          title={tr('Insert subject toolkits, images, PDFs, or book chapters')}
          aria-expanded={openPopover === 'insert'}
          className={`inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
            openPopover === 'insert'
              ? 'bg-indigo-50 text-indigo-700'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <Plus className="w-3.5 h-3.5 text-indigo-600" />
          <span>{tr('Insert')}</span>
        </button>

        {openPopover === 'insert' && (
          <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2.5 max-md:inset-x-0 max-md:mx-auto max-md:max-w-full max-md:translate-x-0 max-md:max-h-[60dvh] max-md:overflow-y-auto w-[min(460px,calc(100vw-2rem))] rounded-2xl border border-slate-200 bg-white p-3 shadow-modal z-40 space-y-2.5 whitespace-normal">
            {onOpenLab && (
              <button
                type="button"
                data-testid="open-lab"
                onClick={() => {
                  setOpenPopover(null);
                  onOpenLab();
                }}
                className="flex w-full items-center gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50/70 p-2.5 text-left transition-colors hover:border-indigo-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white"><FlaskConical className="h-4 w-4" /></span>
                <span>
                  <span className="block text-xs font-semibold text-slate-900">{tr('Laboratory experiment')}</span>
                  <span className="block text-[11px] text-slate-600">{tr('Physics, maths, chemistry, biology, computer science')}</span>
                </span>
              </button>
            )}
            {onPinSubjectToolkit && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className={`${sectionLabel} flex items-center gap-1.5`}>
                    <LayoutGrid className="h-3.5 w-3.5" />{' '}{tr('Lesson Toolkits')}
                  </div>
                  <div className="flex max-w-full items-center gap-0.5 overflow-x-auto rounded-lg bg-slate-100 p-0.5" role="tablist" aria-label={tr('Toolkit subject')}>
                    {(['All', ...TOOLKIT_CATEGORIES] as const).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        role="tab"
                        aria-selected={toolkitFilter === cat}
                        onClick={() => setToolkitFilter(cat)}
                        className={`h-6 shrink-0 whitespace-nowrap rounded-md px-2 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                          toolkitFilter === cat ? 'bg-white text-slate-900 shadow-surface' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {tr(cat)}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid max-h-[min(340px,50vh)] grid-cols-2 gap-1.5 overflow-y-auto custom-scrollbar pr-0.5">
                  {visibleToolkits.map((tk) => (
                    <PrismCard key={tk.kind} tiltMax={4} className="rounded-xl">
                      <button
                        type="button"
                        onClick={() => {
                          onPinSubjectToolkit(tk.kind);
                          setOpenPopover(null);
                        }}
                        className="flex h-full w-full items-start gap-2 rounded-xl border border-slate-200 bg-white/80 p-2.5 text-left transition-colors hover:border-indigo-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                      >
                        <span className={`flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg ${tk.accentSoft} ${tk.accentText}`}>
                          {tk.icon}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-xs font-semibold text-slate-900">{tk.title}</span>
                          <span className="mt-0.5 block text-[11px] leading-snug text-slate-600">{tk.description}</span>
                        </span>
                      </button>
                    </PrismCard>
                  ))}
                </div>
                <div className="border-t border-slate-200" />
              </>
            )}

            <div className={`${sectionLabel} px-0.5`}>{tr('Media & Readings')}</div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setOpenPopover(null);
                  fileInputRef.current?.click();
                }}
                className="flex h-9 w-full items-center gap-2 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                <FileUp className="w-4 h-4 text-indigo-600" />
                {tr('Image or PDF slides')}
              </button>
              {onOpenBookImporter && (
                <button
                  type="button"
                  onClick={() => {
                    setOpenPopover(null);
                    onOpenBookImporter();
                  }}
                  className="flex h-9 w-full items-center gap-2 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  <BookOpen className="w-4 h-4 text-indigo-600" />
                  {tr('Books, PDFs & arXiv')}
                </button>
              )}
              {onOpenFormulaEditor && (
                <button
                  type="button"
                  onClick={() => {
                    setOpenPopover(null);
                    onOpenFormulaEditor();
                  }}
                  className="flex h-9 w-full items-center gap-2 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  <Sigma className="w-4 h-4 text-indigo-600" />
                  {tr('Formula')}
                </button>
              )}
              {onOpenDiagram && (
                <button
                  type="button"
                  onClick={() => {
                    setOpenPopover(null);
                    onOpenDiagram();
                  }}
                  className="flex h-9 w-full items-center gap-2 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  <Shapes className="w-4 h-4 text-indigo-600" />
                  {tr('Diagram')}
                </button>
              )}
              {onOpenTable && (
                <button
                  type="button"
                  onClick={() => {
                    setOpenPopover(null);
                    onOpenTable();
                  }}
                  data-testid="open-table"
                  className="flex h-9 w-full items-center gap-2 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  <Table2 className="w-4 h-4 text-indigo-600" />
                  {tr('Table or chart')}
                </button>
              )}
              {onOpenSketch && (
                <button
                  type="button"
                  onClick={() => {
                    setOpenPopover(null);
                    onOpenSketch();
                  }}
                  data-testid="open-sketch"
                  className="flex h-9 w-full items-center gap-2 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  <PenLine className="w-4 h-4 text-indigo-600" />
                  {tr('Sketch canvas')}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Board Paper Popover */}
      <div className="md:relative">
        <button
          type="button"
          onClick={() => togglePopover('paper')}
          title={tr('Board paper background & checkpoint')}
          aria-expanded={openPopover === 'paper'}
          className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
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
          <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2.5 max-md:inset-x-0 max-md:mx-auto max-md:max-w-full max-md:translate-x-0 max-md:max-h-[60dvh] max-md:overflow-y-auto w-56 rounded-xl border border-slate-200 bg-white p-3 shadow-float z-40 space-y-2.5 whitespace-normal">
            <div className={sectionLabel}>{tr('Board Paper')}</div>
            <div className="grid grid-cols-2 gap-1.5">
              {BACKGROUNDS.map((bg) => (
                <button
                  key={bg.id}
                  type="button"
                  onClick={() => {
                    onChangeBackground(bg.id);
                    setOpenPopover(null);
                  }}
                  aria-pressed={background === bg.id}
                  className={`flex h-8 items-center justify-center rounded-lg border text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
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
                  {tr('Save Snapshot Checkpoint')}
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
          title={tr('Toggle Student Confusion Heatmap pins')}
          aria-label={tr('Toggle Confusion Heatmap')}
          aria-pressed={showHeatmap}
          className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
            showHeatmap
              ? unresolvedPinCount > 0
                ? 'border-rose-600 bg-rose-600 text-white'
                : 'border-rose-200 bg-rose-50 text-rose-700'
              : unresolvedPinCount > 0
              ? 'border-rose-200 bg-white text-rose-700'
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
          title={tr('Draw ink directly on top of pinned widgets')}
          aria-label={tr('Ink Over')}
          aria-pressed={drawOverWidgets}
          className={`inline-flex h-8 flex-shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
            drawOverWidgets
              ? 'border-amber-300 bg-amber-50 text-amber-800'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span className="hidden whitespace-nowrap 2xl:inline">{tr('Ink Over')}</span>
        </button>
      )}

      <div className="mx-0.5 h-5 w-px bg-slate-200" />

      {/* Group 6: Undo & Guarded Clear */}
      <button
        type="button"
        onClick={onUndo}
        title={tr('Undo last change (Cmd/Ctrl+Z)')}
        aria-label={tr('Undo')}
        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
      >
        <Undo2 className="w-4 h-4" />
      </button>
      {onRedo && <button
        type="button"
        onClick={onRedo}
        disabled={!canRedo}
        title={tr('Redo (Cmd/Ctrl+Shift+Z)')}
        aria-label={tr('Redo')}
        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:pointer-events-none disabled:opacity-35"
      >
        <Redo2 className="w-4 h-4" />
      </button>}

      <div className="md:relative">
        <button
          type="button"
          onClick={() => togglePopover('clear')}
          title={tr('Clear current slide')}
          aria-label={tr('Clear slide')}
          aria-expanded={openPopover === 'clear'}
          className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 ${
            openPopover === 'clear'
              ? 'bg-rose-50 text-rose-700'
              : 'text-rose-600 hover:bg-rose-50'
          }`}
        >
          <Trash2 className="w-4 h-4" />
        </button>

        {openPopover === 'clear' && (
          <div className="absolute bottom-full right-0 mb-2.5 max-md:inset-x-0 max-md:mx-auto max-md:max-w-full max-md:translate-x-0 max-md:max-h-[60dvh] max-md:overflow-y-auto w-60 rounded-xl border border-slate-200 bg-white p-3.5 shadow-float z-40 space-y-2.5 whitespace-normal">
            <div className="text-xs font-semibold text-slate-900">{tr('Clear this slide?')}</div>
            <p className="text-xs text-slate-600 leading-relaxed">
              {tr('Removes all ink and shapes on the current slide. A backup snapshot is saved first.')}
            </p>
            <div className="flex items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setOpenPopover(null)}
                className="h-8 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {tr('Cancel')}
              </button>
              <button
                type="button"
                onClick={() => {
                  onClear();
                  setOpenPopover(null);
                }}
                className="h-8 rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-700 transition-colors"
              >
                {tr('Clear Slide')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
