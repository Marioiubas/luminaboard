import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Film, Pause, Play, SkipBack, SkipForward, X } from 'lucide-react';
import type { TimelineSnapshot, TranscriptSegment } from '@shared/types';
import { buildReplay, frameAt, replayClock } from '@shared/learning/replay';
import { t } from '../i18n';
import { Dialog } from './Dialog';

interface LessonReplayModalProps {
  title: string;
  snapshots: TimelineSnapshot[];
  transcript: TranscriptSegment[];
  startedAt?: number;
  onClose: () => void;
}

const SPEEDS = [10, 30, 60, 120];

export const LessonReplayModal: React.FC<LessonReplayModalProps> = ({ title, snapshots, transcript, startedAt, onClose }) => {
  const replay = useMemo(() => buildReplay(snapshots, transcript, startedAt), [snapshots, transcript, startedAt]);
  const [at, setAt] = useState(() => replay?.start ?? 0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(30);
  const last = useRef<number | null>(null);

  useEffect(() => {
    if (!playing || !replay) return;
    let raf = 0;
    const tick = (now: number) => {
      const dt = last.current === null ? 0 : now - last.current;
      last.current = now;
      setAt((prev) => {
        const next = prev + dt * speed;
        if (next >= replay.end) {
          setPlaying(false);
          return replay.end;
        }
        return next;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      last.current = null;
    };
  }, [playing, speed, replay]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === ' ' && replay) {
        e.preventDefault();
        setPlaying((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, replay]);

  const frame = replay ? frameAt(replay, at) : null;
  const chapterIdx = replay ? replay.chapters.reduce((idx, c, i) => (c.at <= at ? i : idx), -1) : -1;
  const jump = (dir: 1 | -1) => {
    if (!replay) return;
    const list = replay.chapters;
    const target = dir === 1 ? list.find((c) => c.at > at + 500) : [...list].reverse().find((c) => c.at < at - 2000);
    if (target) setAt(target.at);
    else if (dir === -1) setAt(replay.start);
  };

  return (
    <Dialog onClose={onClose} className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/60 p-4" label={t('Lesson replay')}>
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl" data-testid="lesson-replay">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
          <h2 className="flex min-w-0 items-center gap-2 text-lg font-bold text-slate-900">
            <Film className="h-5 w-5 shrink-0 text-sky-600" />
            <span className="truncate">{t('Lesson replay')} · {title}</span>
          </h2>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label={t('Close')}>
            <X className="h-5 w-5" />
          </button>
        </div>

        {!replay ? (
          <p className="p-8 text-center text-sm text-slate-500" data-testid="replay-empty">
            {t('Nothing to replay yet. Board snapshots and what you say during the lesson appear here.')}
          </p>
        ) : (
          <>
            <div className="relative flex min-h-[280px] flex-1 items-center justify-center bg-slate-100">
              {frame?.snapshot?.thumbnailDataUrl ? (
                <img src={frame.snapshot.thumbnailDataUrl} alt={frame.snapshot.pageTitle} className="max-h-[52vh] w-auto rounded-lg bg-white shadow" data-testid="replay-frame" data-snapshot={frame.snapshot.id} />
              ) : (
                <div className="text-sm text-slate-500" data-testid="replay-frame" data-snapshot={frame?.snapshot?.id ?? ''}>
                  {frame?.snapshot ? frame.snapshot.pageTitle : t('The lesson is starting…')}
                </div>
              )}
              {frame?.snapshot && (
                <div className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-xs font-semibold text-slate-700 shadow">{frame.snapshot.pageTitle}</div>
              )}
              {frame && frame.captions.length > 0 && (
                <div className="absolute inset-x-6 bottom-4 rounded-xl bg-slate-900/80 px-4 py-2 text-center text-sm text-white" data-testid="replay-captions">
                  {frame.captions.map((c) => c.text).join(' ')}
                </div>
              )}
            </div>

            <div className="border-t border-slate-200 px-5 py-3">
              <div className="flex items-center gap-3">
                <button type="button" onClick={() => jump(-1)} className="rounded-lg p-1.5 hover:bg-slate-100" aria-label={t('Previous moment')}>
                  <SkipBack className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (at >= replay.end) setAt(replay.start);
                    setPlaying((p) => !p);
                  }}
                  className="rounded-full bg-sky-600 p-2 text-white hover:bg-sky-700"
                  aria-label={playing ? t('Pause') : t('Play')}
                  data-testid="replay-play"
                >
                  {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                </button>
                <button type="button" onClick={() => jump(1)} className="rounded-lg p-1.5 hover:bg-slate-100" aria-label={t('Next moment')} data-testid="replay-next">
                  <SkipForward className="h-4 w-4" />
                </button>
                <div className="w-24 text-xs tabular-nums text-slate-600" data-testid="replay-clock">
                  {replayClock(replay, at)} / {replayClock(replay, replay.end)}
                </div>
                <div className="relative flex-1">
                  <input
                    type="range"
                    min={replay.start}
                    max={replay.end}
                    step={1000}
                    value={at}
                    onChange={(e) => setAt(Number(e.target.value))}
                    className="w-full accent-sky-600"
                    aria-label={t('Lesson time')}
                    data-testid="replay-seek"
                  />
                </div>
                <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))} className="rounded-lg border border-slate-200 px-1.5 py-1 text-xs" aria-label={t('Speed')}>
                  {SPEEDS.map((s) => (
                    <option key={s} value={s}>
                      {s}×
                    </option>
                  ))}
                </select>
              </div>
              {replay.chapters.length > 0 && (
                <div className="mt-2 flex gap-1.5 overflow-x-auto pb-1">
                  {replay.chapters.map((c, i) => (
                    <button
                      key={c.snapshotId}
                      type="button"
                      onClick={() => setAt(c.at)}
                      className={`shrink-0 rounded-full border px-2.5 py-1 text-xs ${i === chapterIdx ? 'border-sky-500 bg-sky-50 text-sky-700' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}
                      data-testid="replay-chapter"
                    >
                      {replayClock(replay, c.at)} · {c.title}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </Dialog>
  );
};
