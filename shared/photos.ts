/** Photographs of written work: how many, how large, and until when. */
export interface SheetPhoto {
  id: string;
  at: number;
  /** Sent so many minutes after the paper was handed in. */
  after?: number;
  /** What the app read in it. A help for the marker: it is never shown to the student and gives no marks. */
  lines?: ReadLine[];
}
/** `unsure`: the writing could not be made out with certainty. */
export interface ReadLine { text: string; unsure?: boolean }

export const PHOTO_LIMITS = {
  /** For one question, and for a whole sheet. */
  item: 4, sheet: 16,
  /** Longest side in pixels, and bytes, after the page has made it smaller. */
  side: 1600, bytes: 700_000,
  /** Pages written on paper are photographed when the pens are down. */
  minutesAfter: 10,
  /** Then they are deleted. */
  days: 90,
} as const;

/** The lines as one text, the way they are typed. */
export const linesText = (lines: ReadLine[]): string => lines.map((l) => l.text).join('\n');

/* ---------- How well something was read ---------- */

const plain = (s: string) => s.normalize('NFC').replace(/[·⋅×]/g, '*').replace(/[−–]/g, '-').replace(/²/g, '^2').replace(/³/g, '^3').replace(/\s+/g, '');
/** Letters to change, add or take away to make one text the other. */
export function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
/**
 * A reading against what is really written. `letters`: wrong letters in a hundred. `lines`: how many
 * lines came out whole. `silent`: wrong lines the reader said nothing about, the ones that do harm.
 */
export function readingScore(read: ReadLine[], truth: string[]): { letters: number; lines: number; of: number; silent: number } {
  const want = truth.map(plain).filter(Boolean), got = read.map((l) => ({ text: plain(l.text), unsure: Boolean(l.unsure) })).filter((l) => l.text);
  const whole = want.join('\n'), said = got.map((l) => l.text).join('\n');
  const left = [...want];
  let lines = 0, silent = 0;
  for (const l of got) {
    const at = left.indexOf(l.text);
    if (at >= 0) { left.splice(at, 1); lines++; } else if (!l.unsure) silent++;
  }
  return { letters: whole ? Math.round((1000 * distance(said, whole)) / whole.length) / 10 : 0, lines, of: want.length, silent };
}
