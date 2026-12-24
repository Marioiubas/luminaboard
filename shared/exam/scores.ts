/** Marks per section of the book: what to go back to. */
import type { ExamQuestion, ItemMark, SectionScore } from './types';

const round = (v: number) => Math.round(v * 100) / 100;

/** The mark that counts for an item: a person's when there is one, else the app's. Undefined while it waits for a person. */
const given = (m: ItemMark, hand: Record<string, number>): number | undefined => (Object.hasOwn(hand, m.id) ? hand[m.id] : m.state === 'hand' ? undefined : m.got);

/**
 * The mark of an item with lines from different sections, line by line; it always adds up to `got`.
 * The app knows what each line earned. When a person gave another mark, nobody knows which line they
 * meant: a lower mark takes from the lines that had earned something, a higher one gives to those that had not.
 */
function spread(m: ItemMark, got: number, n: number): number[] {
  const each = m.max / n;
  const own = Array.from({ length: n }, (_, i) => (m.lines?.length === n ? (m.lines[i] ? each : m.accents?.[i] ? each / 2 : 0) : (m.got / n)));
  const sum = own.reduce((a, v) => a + v, 0);
  if (got <= sum) return own.map((v) => (sum ? (v * got) / sum : 0));
  return own.map((v) => v + ((each - v) * (got - sum)) / (m.max - sum));
}

/** Whether `spread` had to guess: some marks were given, not all, and not as the app counted them line by line. */
const guessed = (m: ItemMark, got: number, at: string[]): boolean => {
  if (new Set(at).size < 2 || got <= 0 || got >= m.max) return false;
  return m.lines?.length !== at.length || Math.abs(got - m.got) > 0.005;
};

/** `hand`: marks a person gave to what the app cannot mark. Items still without a mark are left out. */
export function sectionScores(questions: ExamQuestion[], marks: ItemMark[], hand: Record<string, number> = {}): SectionScore[] {
  const by = new Map(marks.map((m) => [m.id, m]));
  const out = new Map<string, SectionScore>();
  const add = (at: string, got: number, max: number, estimated = false) => {
    const s = out.get(at) ?? { at, got: 0, max: 0 };
    s.got += got; s.max += max;
    if (estimated) s.estimated = true;
    out.set(at, s);
  };
  for (const item of questions.flatMap((q) => q.items)) {
    const m = by.get(item.id);
    if (!m) continue;
    const got = given(m, hand);
    if (got === undefined) continue;
    if (Array.isArray(item.at)) {
      const { at } = item, unsure = guessed(m, got, at);
      spread(m, got, at.length).forEach((v, i) => add(at[i], v, m.max / at.length, unsure));
    }
    else add(item.at, got, m.max);
  }
  return [...out.values()].map((s) => ({ ...s, got: round(s.got), max: round(s.max) })).sort((a, b) => a.got / a.max - b.got / b.max || b.max - a.max);
}

/** Several papers together, the weakest first. */
export function addScores(all: SectionScore[][]): SectionScore[] {
  const out = new Map<string, SectionScore>();
  for (const s of all.flat()) {
    const t = out.get(s.at) ?? { at: s.at, got: 0, max: 0 };
    out.set(s.at, { at: s.at, got: round(t.got + s.got), max: round(t.max + s.max), ...(t.estimated || s.estimated ? { estimated: true } : {}) });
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
    const v = given(m, hand);
    if (v === undefined) open += m.max;
    else got += v;
  }
  return { got: round(got), max, open };
}
