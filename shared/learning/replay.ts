/**
 * Phase 24: lesson replay. Lines the board snapshots and what was said up on one clock, so a teacher
 * (or a student who missed class) can watch the lesson back at any speed and jump to each moment.
 */
import type { TimelineSnapshot, TranscriptSegment } from '../types';

export interface ReplayChapter {
  at: number;
  title: string;
  snapshotId: string;
}

export interface LessonReplay {
  start: number;
  end: number;
  snapshots: TimelineSnapshot[];
  speech: TranscriptSegment[];
  chapters: ReplayChapter[];
}

export interface ReplayFrame {
  /** The board as it was at this moment (the latest snapshot so far), or null before the first. */
  snapshot: TimelineSnapshot | null;
  /** What was said in the last few seconds, oldest first. */
  captions: TranscriptSegment[];
  /** 0…1 through the lesson. */
  progress: number;
}

const CAPTION_WINDOW_MS = 12_000;

export function buildReplay(snapshots: TimelineSnapshot[], transcript: TranscriptSegment[], startedAt?: number): LessonReplay | null {
  const snaps = [...snapshots].filter((s) => Number.isFinite(s.timestamp)).sort((a, b) => a.timestamp - b.timestamp);
  const speech = [...transcript].filter((s) => Number.isFinite(s.timestamp) && s.text.trim()).sort((a, b) => a.timestamp - b.timestamp);
  const times = [...snaps.map((s) => s.timestamp), ...speech.map((s) => s.timestamp)];
  if (!times.length) return null;
  const first = Math.min(...times);
  const start = startedAt && startedAt <= first && first - startedAt < 6 * 3600_000 ? startedAt : first;
  const end = Math.max(...times, start + 1000);
  const chapters: ReplayChapter[] = [];
  for (const s of snaps) {
    const title = s.pageTitle || s.label;
    // A new chapter when the slide changes or the teacher took a named snapshot.
    if (!chapters.length || chapters[chapters.length - 1].title !== title || !s.auto) chapters.push({ at: s.timestamp, title, snapshotId: s.id });
  }
  return { start, end, snapshots: snaps, speech, chapters };
}

/** The board and captions at a moment of the lesson (absolute time). */
export function frameAt(replay: LessonReplay, at: number): ReplayFrame {
  const t = Math.min(replay.end, Math.max(replay.start, at));
  let snapshot: TimelineSnapshot | null = null;
  for (const s of replay.snapshots) {
    if (s.timestamp <= t) snapshot = s;
    else break;
  }
  const captions = replay.speech.filter((s) => s.timestamp <= t && s.timestamp > t - CAPTION_WINDOW_MS).slice(-3);
  return { snapshot, captions, progress: (t - replay.start) / (replay.end - replay.start) };
}

/** mm:ss from the start of the lesson. */
export function replayClock(replay: LessonReplay, at: number): string {
  const s = Math.max(0, Math.round((at - replay.start) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
