import React, { useEffect, useState } from 'react';
import { ClassTimerState } from '@shared/types';
import { Clock, Pause, Play, Plus, X } from 'lucide-react';
import { t } from '../i18n';

interface ClassTimerWidgetProps {
  timer: ClassTimerState;
  role: 'teacher' | 'student';
  onToggle?: (running: boolean) => void;
  onAddMinute?: () => void;
  onClear?: () => void;
}

export const ClassTimerWidget: React.FC<ClassTimerWidgetProps> = ({
  timer,
  role,
  onToggle,
  onAddMinute,
  onClear,
}) => {
  const computeDisplaySeconds = () => {
    if (!timer.running || !timer.endsAt) return Math.max(0, timer.remainingSeconds);
    return Math.max(0, Math.ceil((timer.endsAt - Date.now()) / 1000));
  };

  const [secondsLeft, setSecondsLeft] = useState(computeDisplaySeconds);

  useEffect(() => {
    setSecondsLeft(computeDisplaySeconds());
    if (!timer.running || !timer.endsAt) return;
    const id = window.setInterval(() => {
      setSecondsLeft(computeDisplaySeconds());
    }, 250);
    return () => window.clearInterval(id);
  }, [timer.running, timer.endsAt, timer.remainingSeconds]);

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  const formatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const pct =
    timer.durationSeconds > 0
      ? Math.max(0, Math.min(100, Math.round((secondsLeft / timer.durationSeconds) * 100)))
      : 0;

  const isExpired = secondsLeft === 0;
  const isCritical = secondsLeft > 0 && secondsLeft <= 15;
  const isWarning = secondsLeft > 15 && secondsLeft <= 30;

  const borderTone = isExpired || isCritical
    ? 'border-rose-300 ring-2 ring-rose-200/70'
    : isWarning
    ? 'border-amber-300 ring-2 ring-amber-100'
    : 'border-slate-200';

  const barTone = isExpired || isCritical
    ? 'bg-rose-600'
    : isWarning
    ? 'bg-amber-600'
    : 'bg-indigo-600';

  return (
    <div
      className={`pointer-events-auto relative overflow-hidden rounded-xl border bg-white/95 px-3 py-1.5 shadow-float backdrop-blur-md ${borderTone}`}
    >
      <div className="flex items-center gap-2.5 whitespace-nowrap">
        <span
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${
            isExpired || isCritical
              ? 'bg-rose-50 text-rose-600 animate-pulse'
              : isWarning
              ? 'bg-amber-50 text-amber-700'
              : 'bg-indigo-50 text-indigo-600'
          }`}
        >
          <Clock className="h-3.5 w-3.5" />
        </span>

        <div className="flex items-baseline gap-2">
          <span className="max-w-[130px] truncate text-[11px] font-semibold text-slate-700">
            {timer.label}
          </span>
          <span
            className={`font-mono text-sm font-bold tabular-nums ${
              isExpired || isCritical
                ? 'text-rose-700'
                : isWarning
                ? 'text-amber-800'
                : 'text-slate-900'
            }`}
          >
            {isExpired ? t('Time\'s Up!') : formatted}
          </span>
        </div>

        {role === 'teacher' && (
          <div className="flex items-center gap-1 border-l border-slate-200 pl-2">
            {!isExpired && onToggle && (
              <button
                type="button"
                onClick={() => onToggle(!timer.running)}
                title={timer.running ? t('Pause timer') : t('Resume timer')}
                className="flex h-6 w-6 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
              >
                {timer.running ? (
                  <Pause className="h-3 w-3" />
                ) : (
                  <Play className="h-3 w-3" />
                )}
              </button>
            )}
            {onAddMinute && (
              <button
                type="button"
                onClick={onAddMinute}
                title={t('Add +1 minute')}
                aria-label={t('Add +1 minute')}
                className="inline-flex h-6 items-center gap-0.5 rounded-md border border-slate-200 bg-slate-50 px-1.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-100"
              >
                <Plus className="h-2.5 w-2.5" />
                <span>1m</span>
              </button>
            )}
            {onClear && (
              <button
                type="button"
                onClick={onClear}
                title={t('Dismiss timer')}
                aria-label={t('Dismiss timer')}
                className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Slim Countdown Progress Line */}
      <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full transition-all duration-300 ${barTone}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
};
