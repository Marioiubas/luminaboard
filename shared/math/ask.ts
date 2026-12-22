import type { SyncedState, VoiceAction } from '../types';
import type { Ask } from './study';

/**
 * The question behind the maths studio, in its three forms: the settings of the screen, what the
 * solver is asked, and what Lumina's tool carries.
 */
export const STUDY_TASKS = ['study', 'signs', 'tangent', 'area', 'limit'] as const;
export type StudyTask = (typeof STUDY_TASKS)[number];

export const STUDY_START = { mode: 'study' as string, f: 'x ln x', g: '', from: '', to: '', at: '1', how: 'at' as string, slope: '0', px: '0', py: '-1', step: false as boolean, open: 1 as number };
export type StudySettings = typeof STUDY_START;

export const isTask = (m: unknown): m is StudyTask => (STUDY_TASKS as readonly unknown[]).includes(m);

/** What is missing before the solver can start. */
export type Missing = 'formula' | 'limit' | 'slope' | 'point' | 'contact';

export function askOf(v: StudySettings): Ask | Missing {
  if (!v.f.trim()) return 'formula';
  const ends = v.from.trim() && v.to.trim() ? { from: v.from, to: v.to } : {};
  switch (isTask(v.mode) ? v.mode : 'study') {
    case 'area': return { what: 'area', f: v.f, g: v.g, ...ends };
    case 'limit': return v.at.trim() ? { what: 'limit', f: v.f, at: v.at } : 'limit';
    case 'tangent':
      if (v.how === 'slope') return v.slope.trim() ? { what: 'tangent', f: v.f, slope: v.slope } : 'slope';
      if (v.how === 'point') return v.px.trim() && v.py.trim() ? { what: 'tangent', f: v.f, point: [v.px, v.py] } : 'point';
      return v.at.trim() ? { what: 'tangent', f: v.f, at: v.at } : 'contact';
    case 'signs': return { what: 'signs', f: v.f, ...ends };
    default: return { what: 'study', f: v.f, ...ends };
  }
}

/** The settings for what Lumina was asked, starting from a clean studio. */
export function studySettings(a: VoiceAction): SyncedState {
  const point = a.through?.split(/[;,]\s*|\s+/).filter(Boolean) ?? [];
  const mode = isTask(a.task) ? a.task : 'study';
  return {
    ...STUDY_START,
    mode,
    f: a.expr ?? '',
    g: a.expr2 ?? '',
    from: a.start ?? '',
    to: a.end ?? '',
    at: a.at ?? '',
    ...(mode !== 'tangent' ? {} : a.slope !== undefined ? { how: 'slope', slope: a.slope } : point.length === 2 ? { how: 'point', px: point[0], py: point[1] } : {}),
  };
}
