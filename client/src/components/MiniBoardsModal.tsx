import React, { useEffect, useRef, useState } from 'react';
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  Point,
  RoomState,
  StrokeElement,
} from '@shared/types';
import {
  CheckCircle2,
  Eraser,
  LayoutGrid,
  Pen,
  Send,
  Sparkles,
  Trash2,
  Undo2,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { t } from '../i18n';
import { Dialog } from './Dialog';

interface TeacherMiniBoardsModalProps {
  isOpen: boolean;
  room: RoomState;
  onClose: () => void;
  onAssign: (prompt: string) => void;
  onClear: () => void;
  onSpotlight: (studentClientId: string, anonymous: boolean) => void;
}

export const TeacherMiniBoardsModal: React.FC<TeacherMiniBoardsModalProps> = ({
  isOpen,
  room,
  onClose,
  onAssign,
  onClear,
  onSpotlight,
}) => {
  const [promptInput, setPromptInput] = useState(
    room.miniBoardPrompt?.prompt || t('Solve the problem on your mini-board and submit!')
  );

  if (!isOpen) return null;

  const miniBoards = Object.values(room.miniBoards).sort((a, b) => b.updatedAt - a.updatedAt);

  return (
    <Dialog onClose={onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-modal">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-700">
              <LayoutGrid className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {t('Student Mini-Boards Grid View')}
              </h2>
              <p className="text-xs text-slate-600">
                {t('Push a quick problem to every student\'s scratchpad, monitor live sketches, and spotlight work to the main board.')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
            aria-label={t('Close mini-boards grid')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="border-b border-slate-200 bg-slate-50 px-5 py-4 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={promptInput}
              onChange={(e) => setPromptInput(e.target.value)}
              placeholder={t('Enter mini-board challenge for students...')}
              className="h-9 min-w-[260px] flex-1 rounded-lg border border-slate-300 bg-white px-3 text-[13px] text-slate-900 placeholder-slate-500 outline-none transition focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/15"
            />
            <button
              type="button"
              onClick={() => onAssign(promptInput)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-600 px-4 text-xs font-semibold text-white shadow-surface transition hover:bg-indigo-700"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{t('Push to Class')}</span>
            </button>
            {room.miniBoardPrompt && (
              <button
                type="button"
                onClick={onClear}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
              >
                <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                <span>{t('Clear Session')}</span>
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              t('Sketch the free-body diagram with labeled forces'),
              t('Solve step-by-step and circle your final answer'),
              t("Draw the derivative curve f'(x) below f(x)"),
            ].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setPromptInput(preset);
                  onAssign(preset);
                }}
                className="inline-flex h-7 items-center rounded-full border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto bg-slate-50/50 p-5">
          {miniBoards.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-700">
                <Sparkles className="h-5 w-5" />
              </div>
              <div className="text-sm font-semibold text-slate-900">
                {room.miniBoardPrompt
                  ? t('Active Prompt: "{prompt}"', { prompt: room.miniBoardPrompt.prompt })
                  : t('Push a prompt above to open every student mini-board')}
              </div>
              <p className="mt-1 text-xs text-slate-500">
                {t('As students sketch or write on their mini-board, live thumbnails stream here in real time.')}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {miniBoards.map((mb) => (
                <div
                  key={mb.clientId}
                  className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-surface"
                >
                  <div className="flex items-center justify-between border-b border-slate-200 px-3.5 py-2.5">
                    <span className="text-sm font-semibold text-slate-900">{mb.studentName}</span>
                    {mb.submitted ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                        <CheckCircle2 className="h-3 w-3" />
                        {t('Submitted')}
                      </span>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                        {t('Working...')}
                      </span>
                    )}
                  </div>
                  <div className="aspect-video bg-slate-50 p-1.5">
                    {mb.thumbnailDataUrl ? (
                      <img
                        src={mb.thumbnailDataUrl}
                        alt={t('Mini board of {name}', { name: mb.studentName })}
                        className="h-full w-full rounded-lg border border-slate-200 bg-white object-contain"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-slate-200 bg-white text-xs text-slate-500">
                        {t('Blank canvas')}
                      </div>
                    )}
                  </div>
                  {mb.noteText && (
                    <div className="border-t border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-700">
                      <span className="font-semibold text-slate-900">{t('Note:')}</span> {mb.noteText}
                    </div>
                  )}
                  <div className="flex gap-2 border-t border-slate-200 p-3">
                    <button
                      type="button"
                      onClick={() => {
                        onSpotlight(mb.clientId, true);
                        onClose();
                      }}
                      className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-2.5 text-xs font-semibold text-white transition hover:bg-indigo-700"
                    >
                      <UserX className="h-3.5 w-3.5" />
                      <span>{t('Spotlight Anon')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onSpotlight(mb.clientId, false);
                        onClose();
                      }}
                      className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      <span>{t('Show Name')}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Dialog>
  );
};

interface StudentMiniBoardModalProps {
  isOpen: boolean;
  room: RoomState;
  clientId: string;
  onClose: () => void;
  onSyncMiniBoard: (payload: {
    thumbnailDataUrl: string;
    strokes: StrokeElement[];
    noteText?: string;
    submitted?: boolean;
  }) => void;
}

const MINI_BOARD_INKS = [
  { hex: '#0f172a', label: t('Ink Black') },
  { hex: '#1d4ed8', label: t('Blue') },
  { hex: '#dc2626', label: t('Red') },
  { hex: '#047857', label: t('Emerald') },
  { hex: '#7c3aed', label: t('Violet') },
];

const MINI_BOARD_WIDTHS = [
  { value: 3, label: t('Fine'), dotClass: 'h-1.5 w-1.5' },
  { value: 5, label: t('Medium'), dotClass: 'h-2.5 w-2.5' },
  { value: 9, label: t('Bold'), dotClass: 'h-3.5 w-3.5' },
];

export const StudentMiniBoardModal: React.FC<StudentMiniBoardModalProps> = ({
  isOpen,
  room,
  clientId,
  onClose,
  onSyncMiniBoard,
}) => {
  const existing = room.miniBoards[clientId];
  const [strokes, setStrokes] = useState<StrokeElement[]>(existing?.strokes || []);
  const [noteText, setNoteText] = useState(existing?.noteText || '');
  const [color, setColor] = useState('#1d4ed8');
  const [strokeWidth, setStrokeWidth] = useState(5);
  const [isEraser, setIsEraser] = useState(false);
  const [submittedNotice, setSubmittedNotice] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeStrokeRef = useRef<StrokeElement | null>(null);
  const syncTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (isOpen && room.miniBoards[clientId]) {
      setStrokes(room.miniBoards[clientId].strokes || []);
      setNoteText(room.miniBoards[clientId].noteText || '');
    }
  }, [isOpen, clientId]);

  const redraw = (list: StrokeElement[]) => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, cv.width, cv.height);

    // Subtle academic dot grid
    ctx.fillStyle = '#cbd5e1';
    for (let x = 28; x < cv.width; x += 28) {
      for (let y = 28; y < cv.height; y += 28) {
        ctx.beginPath();
        ctx.arc(x, y, 1, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const sx = cv.width / BOARD_WIDTH;
    const sy = cv.height / BOARD_HEIGHT;

    for (const st of list) {
      if (st.points.length === 0) continue;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = st.color;
      ctx.lineWidth = Math.max(2, st.width * sx);
      ctx.beginPath();
      ctx.moveTo(st.points[0].x * sx, st.points[0].y * sy);
      for (let i = 1; i < st.points.length; i += 1) {
        ctx.lineTo(st.points[i].x * sx, st.points[i].y * sy);
      }
      ctx.stroke();
      ctx.restore();
    }
  };

  useEffect(() => {
    if (isOpen) {
      redraw(strokes);
    }
  }, [isOpen, strokes]);

  const buildThumbnail = () => {
    const cv = canvasRef.current;
    return cv ? cv.toDataURL('image/jpeg', 0.65) : '';
  };

  const scheduleSync = (nextStrokes: StrokeElement[], nextNote: string, submitted = false) => {
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
    }
    syncTimerRef.current = window.setTimeout(() => {
      onSyncMiniBoard({
        thumbnailDataUrl: buildThumbnail(),
        strokes: nextStrokes,
        noteText: nextNote,
        submitted,
      });
    }, submitted ? 10 : 350);
  };

  if (!isOpen) return null;

  const toBoardPoint = (e: React.PointerEvent<HTMLCanvasElement>): Point => {
    const cv = canvasRef.current!;
    const rect = cv.getBoundingClientRect();
    return {
      x: Math.round(((e.clientX - rect.left) / rect.width) * BOARD_WIDTH),
      y: Math.round(((e.clientY - rect.top) / rect.height) * BOARD_HEIGHT),
    };
  };

  const handleDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toBoardPoint(e);
    activeStrokeRef.current = {
      id: `mbstr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind: 'stroke',
      tool: 'pen',
      points: [pt],
      color: isEraser ? '#ffffff' : color,
      width: isEraser ? 26 : strokeWidth,
      opacity: 1,
      createdAt: Date.now(),
    };
  };

  const handleMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!activeStrokeRef.current) return;
    activeStrokeRef.current.points.push(toBoardPoint(e));
    redraw([...strokes, activeStrokeRef.current]);
  };

  const handleUp = () => {
    if (!activeStrokeRef.current) return;
    const finished = activeStrokeRef.current;
    activeStrokeRef.current = null;
    const next = [...strokes, finished];
    setStrokes(next);
    redraw(next);
    scheduleSync(next, noteText, false);
  };

  const handleUndo = () => {
    if (strokes.length === 0) return;
    const next = strokes.slice(0, -1);
    setStrokes(next);
    redraw(next);
    scheduleSync(next, noteText, false);
  };

  const handleSubmit = () => {
    redraw(strokes);
    onSyncMiniBoard({
      thumbnailDataUrl: buildThumbnail(),
      strokes,
      noteText,
      submitted: true,
    });
    setSubmittedNotice(true);
    window.setTimeout(() => setSubmittedNotice(false), 2200);
  };

  return (
    <Dialog onClose={onClose} label={t('My Mini-Board Scratchpad')} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-sm">
      <div className="flex w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-modal">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-700">
              {t('My Mini-Board Scratchpad')}
            </div>
            <div className="mt-0.5 text-base font-semibold text-slate-900">
              {room.miniBoardPrompt?.prompt || t('Work out your steps here — send to your teacher anytime.')}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
            aria-label={t('Close my mini-board')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {/* 24x24px swatch wrappers with 16px dots — #0f172a clearly visible on light surface */}
            <div className="flex items-center gap-0.5" role="group" aria-label={t('Ink color')}>
              {MINI_BOARD_INKS.map((ink) => (
                <button
                  key={ink.hex}
                  type="button"
                  onClick={() => {
                    setColor(ink.hex);
                    setIsEraser(false);
                  }}
                  aria-label={ink.label}
                  aria-pressed={!isEraser && color === ink.hex}
                  className={`inline-flex h-6 w-6 items-center justify-center rounded-full transition ${
                    !isEraser && color === ink.hex
                      ? 'ring-2 ring-indigo-600 ring-offset-1'
                      : 'hover:bg-slate-200/70'
                  }`}
                >
                  <span
                    className="h-4 w-4 rounded-full border border-black/15"
                    style={{ backgroundColor: ink.hex }}
                  />
                </button>
              ))}
            </div>

            <div className="mx-1 h-5 w-px bg-slate-200" />

            {/* Stroke Width Selector */}
            <div className="flex items-center gap-0.5" role="group" aria-label={t('Stroke width')}>
              {MINI_BOARD_WIDTHS.map((w) => (
                <button
                  key={w.value}
                  type="button"
                  onClick={() => {
                    setStrokeWidth(w.value);
                    setIsEraser(false);
                  }}
                  title={t('Line width: {width}', { width: w.label })}
                  aria-label={t('Line width: {width}', { width: w.label })}
                  aria-pressed={!isEraser && strokeWidth === w.value}
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition ${
                    !isEraser && strokeWidth === w.value
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span className={`rounded-full bg-current ${w.dotClass}`} />
                </button>
              ))}
            </div>

            <div className="mx-1 h-5 w-px bg-slate-200" />

            <button
              type="button"
              onClick={() => setIsEraser(false)}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition ${
                !isEraser
                  ? 'border-slate-900 bg-slate-900 text-white shadow-surface'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Pen className="h-3.5 w-3.5" />
              <span>{t('Pen')}</span>
            </button>
            <button
              type="button"
              onClick={() => setIsEraser(true)}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition ${
                isEraser
                  ? 'border-slate-900 bg-slate-900 text-white shadow-surface'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Eraser className="h-3.5 w-3.5" />
              <span>{t('Eraser')}</span>
            </button>
            <button
              type="button"
              disabled={strokes.length === 0}
              onClick={handleUndo}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Undo2 className="h-3.5 w-3.5" />
              <span>{t('Undo')}</span>
            </button>
            <button
              type="button"
              disabled={strokes.length === 0}
              onClick={() => {
                setStrokes([]);
                scheduleSync([], noteText, false);
              }}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-rose-700 transition hover:border-rose-200 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{t('Clear')}</span>
            </button>
          </div>

          {submittedNotice ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
              {t('Sent to Teacher Grid')}
            </span>
          ) : (
            <span className="text-xs font-medium text-slate-500">
              {existing?.submitted ? t('Submitted • live updates on') : t('Live preview auto-syncs')}
            </span>
          )}
        </div>

        <div className="bg-slate-100 p-4">
          <canvas
            ref={canvasRef}
            width={720}
            height={405}
            onPointerDown={handleDown}
            onPointerMove={handleMove}
            onPointerUp={handleUp}
            onPointerCancel={handleUp}
            className="aspect-video w-full cursor-crosshair touch-none rounded-xl border border-slate-300 bg-white shadow-surface"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 bg-white px-5 py-3.5">
          <input
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            placeholder={t('Optional final answer or note...')}
            className="h-9 min-w-[200px] flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 text-[13px] text-slate-900 placeholder-slate-500 outline-none transition focus:border-emerald-700 focus:bg-white focus:ring-2 focus:ring-emerald-700/15"
          />
          <button
            type="button"
            onClick={handleSubmit}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-700 px-4 text-xs font-semibold text-white shadow-surface transition hover:bg-emerald-800"
          >
            <Send className="h-3.5 w-3.5" />
            <span>{t('Submit Work to Teacher')}</span>
          </button>
        </div>
      </div>
    </Dialog>
  );
};
