import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AIArtifact,
  ExerciseTally,
  BOARD_HEIGHT,
  BOARD_WIDTH,
  PinnedWidget,
  QuizAggregatedResults,
  QuizSubmission,
  SyncedState,
  UserRole,
} from '@shared/types';
import { AnimationArtifactView } from './artifacts/AnimationArtifactView';
import { DashboardArtifactView } from './artifacts/LazyDashboard';
import { NotesArtifactView } from './artifacts/NotesArtifactView';
import { QuizArtifactView } from './artifacts/QuizArtifactView';
import { getToolkit } from './toolkits/toolkitRegistry';
import { CopyPlus, FastForward, GripHorizontal, ImageIcon, Layers, Maximize2, Minimize2, PinOff, SlidersHorizontal } from 'lucide-react';
import { MOST_COPIES, lookOf } from '@shared/lab/look';
import { labOf, startTogether } from './lab/remote';
import { bookKeyOf } from '@shared/books/widget';
import type { BookAsk } from './books/BookPage';
import { t } from '../i18n';

const BookPage = lazy(() => import('./books/BookPage'));

/** The usual size of the board on a laptop, for which the tools are laid out. */
export const TOOL_SCALE = 0.7;
/** Narrower than this (pixels), the keys and sliders of a card are too small for a finger. */
const TOUCHABLE = 240;

interface PinnedWidgetCardProps {
  widget: PinnedWidget;
  artifact?: AIArtifact;
  role: UserRole;
  scale: number;
  drawOverMode: boolean;
  syncMode: 'follow_teacher' | 'student_sandbox';
  syncedState?: SyncedState;
  quizResults?: QuizAggregatedResults;
  myQuizSubmission?: QuizSubmission;
  onlineStudentCount: number;
  onUpdateWidget?: (patch: Partial<Pick<PinnedWidget, 'x' | 'y' | 'width' | 'height'>>) => void;
  onUnpin?: () => void;
  onExpand: () => void;
  onSyncStateChange?: (state: SyncedState) => void;
  onSubmitQuiz?: (answers: number[]) => void;
  /** A student's answer to the exercise of an experiment, and how the class did for the teacher. */
  onAnswerExercise?: (key: string, answer: { text?: string; state?: SyncedState }) => void;
  exerciseTally?: ExerciseTally;
  onToggleQuizReveal?: (revealed: boolean) => void;
  /** The teacher writes a step of an experiment on the board. */
  onWriteFromLab?: (title: string, lines: string[]) => void;
  /** Cards of the same experiment on this slide, this one too, and how to add one more beside it. */
  copies?: string[];
  onCopyLab?: () => void;
  /** The teacher turns a page of the school book, or asks for something that goes with it. */
  onBook?: (ask: BookAsk) => void;
}

/** Opens a pinned experiment in full view from anywhere on the screen; the card keeps its settings. */
const OPEN_LAB = 'lumina:open-lab';
const CLOSE_LAB = 'lumina:close-lab';
export const openPinnedLab = (widgetId: string) => window.dispatchEvent(new CustomEvent(OPEN_LAB, { detail: widgetId }));
/** Back from the full view to the board. */
export const shrinkPinnedLab = (widgetId: string) => window.dispatchEvent(new CustomEvent(CLOSE_LAB, { detail: widgetId }));

export const PinnedWidgetCard: React.FC<PinnedWidgetCardProps> = ({
  widget,
  artifact,
  role,
  scale,
  drawOverMode,
  syncMode,
  syncedState,
  quizResults,
  myQuizSubmission,
  onlineStudentCount,
  onUpdateWidget,
  onUnpin,
  onExpand,
  onSyncStateChange,
  onSubmitQuiz,
  onToggleQuizReveal,
  onAnswerExercise,
  exerciseTally,
  onWriteFromLab,
  copies = [],
  onCopyLab,
  onBook,
}) => {
  const dragRef = useRef<{
    kind: 'move' | 'resize';
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  } | null>(null);

  const startDrag = (kind: 'move' | 'resize', e: React.PointerEvent) => {
    if (role !== 'teacher' || !onUpdateWidget) return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      kind,
      startX: e.clientX,
      startY: e.clientY,
      origX: widget.x,
      origY: widget.y,
      origW: widget.width,
      origH: widget.height,
    };
  };

  const onDragMove = (e: React.PointerEvent) => {
    if (!dragRef.current || !onUpdateWidget) return;
    e.stopPropagation();
    const dx = (e.clientX - dragRef.current.startX) / Math.max(0.1, scale);
    const dy = (e.clientY - dragRef.current.startY) / Math.max(0.1, scale);
    if (dragRef.current.kind === 'move') {
      onUpdateWidget({
        x: Math.max(0, Math.min(BOARD_WIDTH - widget.width, Math.round(dragRef.current.origX + dx))),
        y: Math.max(0, Math.min(BOARD_HEIGHT - widget.height, Math.round(dragRef.current.origY + dy))),
      });
    } else {
      onUpdateWidget({
        width: Math.max(360, Math.min(BOARD_WIDTH - widget.x, Math.round(dragRef.current.origW + dx))),
        height: Math.max(260, Math.min(BOARD_HEIGHT - widget.y, Math.round(dragRef.current.origH + dy))),
      });
    }
  };

  const endDrag = (e: React.PointerEvent) => {
    if (!dragRef.current) return;
    e.stopPropagation();
    dragRef.current = null;
  };

  const toolkit = widget.widgetKind && widget.widgetKind !== 'artifact' ? getToolkit(widget.widgetKind) : undefined;
  const isSubjectWidget = Boolean(toolkit);
  const ToolkitComponent = toolkit?.Component;
  const accentDotClass = toolkit?.accentDot || 'bg-indigo-600';
  const isLab = Boolean(widget.widgetKind?.startsWith('lab:'));
  const cardWidth = widget.width * scale;
  const isTool = Boolean(toolkit) && !isLab;
  // A tool drawn narrower than it was made for is shown smaller, not squeezed. On a phone the card is only a picture of it: a tap opens it.
  const toolZoom = isTool && toolkit ? Math.min(1, cardWidth / (toolkit.defaultSize.width * TOOL_SCALE)) : 1;
  const tooSmall = (isTool || isLab) && cardWidth < TOUCHABLE;
  // The tool keeps what was typed in it when it moves between the card and the full view.
  const [toolHost] = useState(() => {
    const el = document.createElement('div');
    el.className = 'h-full';
    return el;
  });
  const placeTool = useCallback((slot: HTMLDivElement | null) => void slot?.appendChild(toolHost), [toolHost]);
  // An experiment: the teacher's settings go to the class; a student follows them, or plays alone.
  const following = isLab && role === 'student' && syncMode === 'follow_teacher';
  const mine = useRef<SyncedState | undefined>(undefined);
  const [big, setBig] = useState(false);
  useEffect(() => {
    if (!isLab && !isTool) return;
    const open = (e: Event) => (e as CustomEvent<string>).detail === widget.id && setBig(true);
    const shrink = (e: Event) => (e as CustomEvent<string>).detail === widget.id && setBig(false);
    window.addEventListener(OPEN_LAB, open);
    window.addEventListener(CLOSE_LAB, shrink);
    return () => {
      window.removeEventListener(OPEN_LAB, open);
      window.removeEventListener(CLOSE_LAB, shrink);
    };
  }, [isLab, isTool, widget.id]);
  useEffect(() => {
    if (!big) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setBig(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [big]);
  const look = lookOf(isLab ? syncedState : undefined);
  const labScreen = isLab && ToolkitComponent && (
    <ToolkitComponent
      place={widget.id}
      state={following ? syncedState : mine.current ?? syncedState}
      onState={(next) => {
        mine.current = next;
        if (role === 'teacher') onSyncStateChange?.(next);
      }}
      following={following}
      klass={{ send: role === 'student' ? onAnswerExercise : undefined, tally: exerciseTally, students: onlineStudentCount, write: role === 'teacher' ? onWriteFromLab : undefined }}
    />
  );
  const book = bookKeyOf(widget.widgetKind);
  const titleText = (book && t('School book')) || look.title || toolkit?.title || artifact?.title || t('Pinned Widget');
  const headButton = 'flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 transition-colors';
  const bareLabel = look.bare ? t('Show the sliders') : t('Only the picture');
  /** Only the picture, or everything: in the header, because the tool bar goes away with the sliders. */
  const bareButton = isLab && role === 'teacher' && (
    <button type="button" aria-pressed={look.bare} onPointerDown={(e) => e.stopPropagation()} onClick={() => labOf(widget.id)?.keep({ _bare: !look.bare })} title={bareLabel} aria-label={bareLabel} className={headButton}>
      {look.bare ? <SlidersHorizontal className="h-3.5 w-3.5" /> : <ImageIcon className="h-3.5 w-3.5" />}
    </button>
  );

  return (
    <div
      data-widget-id={widget.id}
      style={{
        left: widget.x * scale,
        top: widget.y * scale,
        width: widget.width * scale,
        height: widget.height * scale,
      }}
      onPointerDown={(e) => {
        if (!drawOverMode) e.stopPropagation();
      }}
      className={`absolute flex flex-col rounded-xl bg-white shadow-float overflow-hidden transition-all ${
        drawOverMode
          ? 'z-10 pointer-events-none border-2 border-dashed border-amber-500 ring-2 ring-amber-200/70'
          : 'z-[25] pointer-events-auto border border-slate-200 ring-1 ring-slate-900/5'
      }`}
    >
      {/* Unified Light Studio Header */}
      <div
        onPointerDown={(e) => startDrag('move', e)}
        onPointerMove={onDragMove}
        onPointerUp={endDrag}
        className={`flex h-10 flex-shrink-0 items-center justify-between gap-2 border-b px-2.5 select-none ${
          drawOverMode
            ? 'border-amber-200 bg-amber-50/90 text-amber-900'
            : 'border-slate-200 bg-slate-50 text-slate-900'
        } ${role === 'teacher' ? 'cursor-grab active:cursor-grabbing' : ''}`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {role === 'teacher' && (
            <GripHorizontal className="h-4 w-4 flex-shrink-0 text-slate-500" />
          )}
          <span className={`h-2 w-2 flex-shrink-0 rounded-full ${accentDotClass}`} />
          <span className="truncate text-xs font-semibold text-slate-900">{titleText}</span>
          {drawOverMode && (
            <span className="inline-flex flex-shrink-0 items-center gap-1 rounded-full border border-amber-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-amber-700">
              <Layers className="h-3 w-3" />
              {t('Ink Over')}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 flex-shrink-0">
          {isLab && role === 'teacher' && copies.length > 1 && (
            <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={() => void startTogether(copies)} title={t('Start all together')} aria-label={t('Start all together')} className={headButton}>
              <FastForward className="h-3.5 w-3.5" />
            </button>
          )}
          {isLab && onCopyLab && copies.length < MOST_COPIES && (
            <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={onCopyLab} title={t('One more beside it, to compare')} aria-label={t('One more beside it, to compare')} className={headButton}>
              <CopyPlus className="h-3.5 w-3.5" />
            </button>
          )}
          {bareButton}
          {(isLab || isTool) && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                setBig(true);
              }}
              title={t('Open full view')}
              aria-label={t('Open full view')}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 transition-colors"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          )}
          {artifact && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onExpand();
              }}
              title={t('Open full view')}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 transition-colors"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          )}
          {role === 'teacher' && onUnpin && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onUnpin();
              }}
              title={t('Unpin from board')}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-rose-50 hover:text-rose-600 transition-colors"
            >
              <PinOff className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Body */}
      <div
        className={`flex-1 min-h-0 overflow-y-auto custom-scrollbar bg-white ${
          isSubjectWidget || book ? '' : 'p-3'
        } ${look.bare ? '[container-type:size]' : ''}`}
      >
        {book && (
          <Suspense fallback={null}>
            <BookPage bookKey={book} teacher={role === 'teacher'} onAsk={onBook} />
          </Suspense>
        )}
        {isTool && ToolkitComponent && createPortal(<ToolkitComponent />, toolHost)}
        {isTool && !big && <div ref={placeTool} className="h-full" style={{ zoom: toolZoom }} {...(tooSmall ? { inert: '' } : {})} />}
        {!big && labScreen}
        {tooSmall && !big && (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => setBig(true)}
            aria-label={t('Open {name}', { name: titleText })}
            className="absolute inset-x-0 bottom-0 top-10 flex items-end justify-center bg-white/40 p-1.5"
          >
            <span className="inline-flex max-w-full items-center gap-1 rounded-lg bg-indigo-600 px-2 py-1 text-[11px] font-semibold text-white shadow-float">
              <Maximize2 className="h-3 w-3" />
              {t('Open')}
            </span>
          </button>
        )}
        {big &&
          createPortal(
            <div role="dialog" data-widget-id={widget.id} aria-modal="true" aria-label={titleText} onPointerDown={(e) => e.stopPropagation()} className="fixed inset-0 z-[70] flex flex-col bg-white">
              <div className="flex h-12 flex-shrink-0 items-center gap-2 border-b border-slate-200 px-3">
                <span className={`h-2 w-2 flex-shrink-0 rounded-full ${accentDotClass}`} />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-900">{titleText}</span>
                {bareButton}
                <button type="button" autoFocus onClick={() => setBig(false)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                  <Minimize2 className="h-3.5 w-3.5" />
                  {t('Back to the board')}
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto">
                {isTool ? <div ref={placeTool} className="mx-auto h-full max-w-3xl" /> : <div className="mx-auto max-w-5xl">{labScreen}</div>}
              </div>
            </div>,
            document.body
          )}
        {(!widget.widgetKind || widget.widgetKind === 'artifact') && artifact?.kind === 'dashboard' && (
          <DashboardArtifactView
            artifact={artifact}
            syncMode={syncMode}
            syncedState={syncedState}
            canEditSync={role === 'teacher'}
            onSyncStateChange={onSyncStateChange}
            compact
          />
        )}
        {(!widget.widgetKind || widget.widgetKind === 'artifact') && artifact?.kind === 'animation' && (
          <AnimationArtifactView
            artifact={artifact}
            syncMode={syncMode}
            syncedState={syncedState}
            canEditSync={role === 'teacher'}
            onSyncStateChange={onSyncStateChange}
            compact
          />
        )}
        {(!widget.widgetKind || widget.widgetKind === 'artifact') && artifact?.kind === 'quiz' && (
          <QuizArtifactView
            artifact={artifact}
            role={role}
            onlineStudentCount={onlineStudentCount}
            results={quizResults}
            mySubmission={myQuizSubmission}
            onSubmitQuiz={onSubmitQuiz}
            onToggleReveal={onToggleQuizReveal}
          />
        )}
        {(!widget.widgetKind || widget.widgetKind === 'artifact') && artifact?.kind === 'notes' && (
          <NotesArtifactView artifact={artifact} />
        )}
      </div>

      {/* 24x24px Resize Handle (Teacher) */}
      {role === 'teacher' && !drawOverMode && (
        <div
          onPointerDown={(e) => startDrag('resize', e)}
          onPointerMove={onDragMove}
          onPointerUp={endDrag}
          title={t('Drag to resize widget')}
          className="absolute bottom-0 right-0 flex h-6 w-6 cursor-nwse-resize items-end justify-end rounded-tl-lg bg-white/90 p-1 text-slate-500 hover:bg-indigo-50 hover:text-indigo-600 transition-colors"
        >
          <svg viewBox="0 0 12 12" className="h-3.5 w-3.5">
            <path d="M11 2 L2 11 M11 6.5 L6.5 11" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
          </svg>
        </div>
      )}
    </div>
  );
};
