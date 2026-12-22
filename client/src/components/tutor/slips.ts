/** The slips found in a student's own solutions, kept in this browser only. */
import type { StepCheck } from '@shared/math/steps';

export interface SlipRow { at: number; slip: string; exercise: string; line: string }
const KEY = 'lumina-slips';
export const loadSlips = (): SlipRow[] => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as SlipRow[];
    return Array.isArray(v) ? v.filter((r) => r && typeof r.slip === 'string' && typeof r.at === 'number') : [];
  } catch {
    return [];
  }
};
const save = (v: SlipRow[]) => { try { localStorage.setItem(KEY, JSON.stringify(v.slice(0, 80))); } catch { /* nothing is kept */ } };
export const clearSlips = () => save([]);

/** One row for the first mistake of a solution; checking the same solution again adds nothing. */
export function keepSlip(c: StepCheck): boolean {
  const bad = c.lines.find((l) => l.status === 'wrong' && l.slip);
  const exercise = c.lines.find((l) => l.status === 'start')?.text ?? '';
  if (!bad?.slip) return false;
  const all = loadSlips();
  if (all.some((r) => r.exercise === exercise && r.slip === bad.slip)) return false;
  save([{ at: Date.now(), slip: bad.slip, exercise, line: bad.text }, ...all]);
  return true;
}
/** The same slip in two exercises or more, the most frequent first. */
export function habits(rows: SlipRow[]): Array<{ slip: string; rows: SlipRow[] }> {
  const by = new Map<string, SlipRow[]>();
  for (const r of rows) by.set(r.slip, [...(by.get(r.slip) ?? []), r]);
  return [...by].map(([slip, list]) => ({ slip, rows: list })).filter((h) => h.rows.length > 1).sort((a, b) => b.rows.length - a.rows.length || b.rows[0].at - a.rows[0].at);
}
