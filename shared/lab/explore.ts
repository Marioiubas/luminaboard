import { readQuantity } from './measure';
import { fitNumber } from './voice';

/**
 * Two ways to work with any experiment: a series of measurements the experiment takes by itself while one
 * setting changes, and a target the class has to reach by changing the settings.
 */

export const MOST_STEPS = 12;

/** Evenly spaced values of a setting, on its own steps, without doubles. */
export function seriesValues(s: { min: number; max: number; step?: number; unit?: string }, from?: number, to?: number, n = 8): number[] {
  const a = fitNumber(from ?? s.min, s), b = fitNumber(to ?? s.max, s), count = Math.min(MOST_STEPS, Math.max(3, Math.round(n)));
  const step = s.step || 1, out: number[] = [];
  for (let i = 0; i < count; i++) {
    const raw = a + ((b - a) * i) / (count - 1);
    // The ends as they were asked; in between, what the slider itself can show.
    const v = i === 0 ? a : i === count - 1 ? b : fitNumber(s.min + Math.round((raw - s.min) / step) * step, s);
    if (!out.includes(v)) out.push(v);
  }
  return out;
}

export interface Goal { name: string; text: string }
export const writeGoal = (g: Goal): string => `${g.name.replace(/\s+/g, ' ').trim().slice(0, 80)}\n${g.text.trim().slice(0, 60)}`;
export function readGoal(v: unknown): Goal | null {
  if (typeof v !== 'string' || v.length > 160) return null;
  const [name, text] = v.split('\n');
  return name && text ? { name, text } : null;
}

export type Near = 'met' | 'close' | 'more' | 'less' | 'unknown';
/** How a result stands to the target. A twentieth of it away is close; what rounds to the same, or is within 1%, is it. */
export function nearGoal(goal: Goal, text: string | undefined, comma: boolean): Near {
  const want = readQuantity(goal.text, comma), have = text ? readQuantity(text, comma) : null;
  if (!want || !have || (want.unit && have.unit && want.unit !== have.unit)) return 'unknown';
  if (text === goal.text) return 'met';
  const off = Math.abs(have.value - want.value), size = Math.max(Math.abs(want.value), 1e-12);
  return off <= size * 0.01 ? 'met' : off <= size * 0.05 ? 'close' : have.value < want.value ? 'more' : 'less';
}

export interface Try { results: Array<{ name: string; text: string }>; /** The settings, as they are written on the screen. */ settings: string[] }
/**
 * What an experiment showed at several settings, the last being where the class starts → a result that makes a
 * good target: a number that changed, is no setting repeated, is not next to nothing, and is not reached yet.
 */
export function pickGoal(tries: Try[], comma: boolean, wanted?: string, before?: string): Goal | null {
  const start = tries[tries.length - 1]?.results ?? [], way = tries.slice(0, -1), out: Goal[] = [];
  for (const { name, text: now } of start) {
    const seen = tries.map((t) => ({ text: t.results.find((x) => x.name === name)?.text ?? '', settings: t.settings }));
    if (seen.every((s) => s.settings.includes(s.text)) || new Set(seen.map((s) => s.text)).size <= tries.length / 2) continue;
    const sizes = seen.map((s) => Math.abs(readQuantity(s.text, comma)?.value ?? 0)), most = Math.max(...sizes);
    const at = way.findIndex((t, i) => sizes[i] > 0 && sizes[i] >= most * 0.1 && /^(?:more|less)$/.test(nearGoal({ name, text: t.results.find((x) => x.name === name)!.text }, now, comma)));
    if (at >= 0) out.push({ name, text: seen[at].text });
  }
  // Asked for another one: about another result, if there is one.
  return wanted ? out.find((g) => g.name === wanted) ?? null : out.find((g) => g.name !== before) ?? out[0] ?? null;
}
