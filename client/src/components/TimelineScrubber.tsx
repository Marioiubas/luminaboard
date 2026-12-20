import React, { useState } from 'react';
import { TimelineSnapshot } from '@shared/types';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  History,
  Radio,
} from 'lucide-react';
import { t } from '../i18n';

interface TimelineScrubberProps {
  snapshots: TimelineSnapshot[];
  selectedSnapshotId: string | null;
  onSelectSnapshot: (snapshotId: string | null) => void;
}

export const TimelineScrubber: React.FC<TimelineScrubberProps> = ({
  snapshots,
  selectedSnapshotId,
  onSelectSnapshot,
}) => {
  const [expanded, setExpanded] = useState(false);

  const isRewinding = selectedSnapshotId !== null;
  const activeIdx = isRewinding ? snapshots.findIndex((s) => s.id === selectedSnapshotId) : -1;
  const activeSnap = activeIdx >= 0 ? snapshots[activeIdx] : null;

  const canStepPrev = snapshots.length > 0 && (!isRewinding || activeIdx > 0);
  const canStepNext = isRewinding;

  const handleStepPrev = () => {
    if (snapshots.length === 0) return;
    if (!isRewinding) {
      onSelectSnapshot(snapshots[snapshots.length - 1].id);
      return;
    }
    if (activeIdx > 0) {
      onSelectSnapshot(snapshots[activeIdx - 1].id);
    }
  };

  const handleStepNext = () => {
    if (!isRewinding) return;
    if (activeIdx >= 0 && activeIdx < snapshots.length - 1) {
      onSelectSnapshot(snapshots[activeIdx + 1].id);
    } else {
      onSelectSnapshot(null);
    }
  };

  return (
    <div className="flex-shrink-0 border-t border-slate-200 bg-white">
      {/* Slim h-10 primary timeline bar */}
      <div className="flex h-10 items-center justify-between gap-2 px-3">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => onSelectSnapshot(null)}
            className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold whitespace-nowrap transition ${
              !isRewinding
                ? 'border-emerald-700 bg-emerald-700 text-white shadow-surface'
                : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
            }`}
          >
            {!isRewinding ? (
              <>
                <span className="h-2 w-2 rounded-full bg-emerald-300 animate-pulse" />
                <span>{t('Live Board')}</span>
              </>
            ) : (
              <>
                <Radio className="h-3.5 w-3.5 text-amber-700" />
                <span>{t('Jump to Live')}</span>
              </>
            )}
          </button>

          {isRewinding && activeSnap ? (
            <div className="flex min-w-0 items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs text-amber-900">
              <History className="h-3.5 w-3.5 shrink-0 text-amber-700" />
              <span className="truncate font-semibold">
                {activeSnap.label}
              </span>
              <span className="shrink-0 font-mono text-[11px] tabular-nums text-amber-700">
                {activeIdx + 1}/{snapshots.length}{' '}{t('&bull;')}{' '}
                {new Date(activeSnap.timestamp).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
              {activeSnap.transcriptSnippet && (
                <span
                  className="hidden lg:inline truncate text-[11px] italic text-amber-800 max-w-[260px]"
                  title={activeSnap.transcriptSnippet}
                >
                  &ldquo;{activeSnap.transcriptSnippet}&rdquo;
                </span>
              )}
            </div>
          ) : snapshots.length === 0 ? (
            <div className="flex min-w-0 items-center gap-1.5 text-xs text-slate-500">
              <Clock className="h-3.5 w-3.5 shrink-0 text-slate-500" />
              <span className="truncate">
                {t('Board checkpoints save automatically as slides update so you can rewind anytime.')}
              </span>
            </div>
          ) : (
            <span className="truncate text-xs font-medium text-slate-500">
              <span className="font-mono tabular-nums font-semibold text-slate-700">
                {snapshots.length}
              </span>{' '}
              {snapshots.length === 1 ? 'checkpoint' : 'checkpoints'}{' '}{t('saved')}
            </span>
          )}
        </div>

        {snapshots.length > 0 && (
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={handleStepPrev}
              disabled={!canStepPrev}
              title={t('Previous checkpoint')}
              aria-label={t('Previous checkpoint')}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleStepNext}
              disabled={!canStepNext}
              title={t('Next checkpoint or Live')}
              aria-label={t('Next checkpoint or Live')}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-expanded={expanded}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700 whitespace-nowrap transition hover:bg-slate-100"
            >
              <span>{t('History')}</span>
              <span className="rounded-full bg-white px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-slate-600 border border-slate-200">
                {snapshots.length}
              </span>
              {expanded ? (
                <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
              ) : (
                <ChevronUp className="h-3.5 w-3.5 text-slate-500" />
              )}
            </button>
          </div>
        )}
      </div>

      {/* Collapsible Thumbnail Filmstrip */}
      {expanded && snapshots.length > 0 && (
        <div className="border-t border-slate-200 bg-slate-50 px-3 py-2 space-y-1.5">
          {isRewinding && activeSnap?.transcriptSnippet && (
            <div className="lg:hidden rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs italic text-amber-900">
              {t('Teacher said: “')}{activeSnap.transcriptSnippet}&rdquo;
            </div>
          )}
          <div className="flex items-center gap-2 overflow-x-auto custom-scrollbar pb-0.5">
            {snapshots.map((snap, idx) => {
              const active = selectedSnapshotId === snap.id;
              return (
                <button
                  key={snap.id}
                  type="button"
                  onClick={() => onSelectSnapshot(snap.id)}
                  className={`flex shrink-0 items-center gap-2 rounded-xl border p-1.5 pr-3 text-left transition ${
                    active
                      ? 'border-amber-400 bg-amber-50 ring-2 ring-amber-200/70'
                      : 'border-slate-200 bg-white hover:border-indigo-300 shadow-surface'
                  }`}
                >
                  <img
                    src={snap.thumbnailDataUrl}
                    alt={snap.label}
                    className="h-9 w-16 rounded-lg border border-slate-200 bg-slate-100 object-cover"
                  />
                  <div className="min-w-0">
                    <div className="max-w-[130px] truncate text-xs font-semibold text-slate-900">
                      {snap.label}
                    </div>
                    <div className="flex items-center gap-1.5 font-mono text-[11px] tabular-nums text-slate-500">
                      <span>#{idx + 1}</span>
                      <span>{t('&bull;')}</span>
                      <span>
                        {new Date(snap.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
