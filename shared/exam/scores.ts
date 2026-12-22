/** Marks per section of the book: what to go back to. */
import type { ExamQuestion, ItemMark, SectionScore } from './types';

const round = (v: number) => Math.round(v * 100) / 100;

/** `hand`: marks a person gave to what the app cannot mark. Items still without a mark are left out. */
export function sectionScores(questions: ExamQuestion[], marks: ItemMark[], hand: Record<string, number> = {}): SectionScore[] {
  const by = new Map(marks.map((m) => [m.id, m]));
  const out = new Map<string, SectionScore>();
  const add = (at: string, got: number, max: number) => {
    const s = out.get(at) ?? { at, got: 0, max: 0 };
    s.got += got; s.max += max;
    out.set(at, s);
  };
  for (const item of questions.flatMap((q) => q.items)) {
    const m = by.get(item.id);
    if (!m) continue;
    const got = m.state === 'hand' || item.id in hand ? hand[item.id] : m.got;
    if (got === undefined) continue;
    if (Array.isArray(item.at)) {
      const each = item.marks / item.at.length;
      item.at.forEach((at, i) => add(at, m.lines?.[i] ? each : 0, each));
    } else add(item.at, got, item.marks);
  }
  return [...out.values()].map((s) => ({ at: s.at, got: round(s.got), max: round(s.max) })).sort((a, b) => a.got / a.max - b.got / b.max || b.max - a.max);
}

/** Several papers together, the weakest first. */
export function addScores(all: SectionScore[][]): SectionScore[] {
  const out = new Map<string, SectionScore>();
  for (const s of all.flat()) {
    const t = out.get(s.at) ?? { at: s.at, got: 0, max: 0 };
    out.set(s.at, { at: s.at, got: round(t.got + s.got), max: round(t.max + s.max) });
  }
  return [...out.values()].sort((a, b) => a.got / a.max - b.got / b.max || b.max - a.max);
}

/** Below this share of the marks a section is worth another look. */
export const WEAK = 0.7;
/** All marks together, with what a person gave; `open` are the marks nobody has given yet. */
export function totals(marks: ItemMark[], hand: Record<string, number> = {}): { got: number; max: number; open: number } {
  let got = 0, max = 0, open = 0;
  for (const m of marks) {
    max += m.max;
    if (m.id in hand) got += hand[m.id];
    else if (m.state === 'hand') open += m.max;
    else got += m.got;
  }
  return { got: round(got), max, open };
}
