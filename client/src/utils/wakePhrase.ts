/**
 * Finds the wake phrase ("Lumina, ...") in what speech recognition heard.
 * Recognizers often mishear the name, so a few close spellings count too (in Greek: «Λουμίνα»,
 * «Λούμινα», «Λου μίνα», «Λιουμίνα», «Λουμίνας»), but not real words such as «λυμένα».
 */
const WAKE_RE =
  /(?:^|[\s,.!?;«"])(?:(?:hey|ok|okay|hi|έι|εϊ|χέι|χεϊ|γεια σου|ε)\s+)?(lumina|lumena|luminah|lumi\s?na|loomina|lumino|lumia|illumina|ι?λ[ιί]?[οό][υύ]\s?μ[ιίηήεέ]ν[ιί]?[αάηή]ς?)(?:'s)?(?=$|[\s,.!?:;·»"])[\s,.!?:;·»"]*/iu;

export interface WakeSplit {
  /** Words said before the wake phrase: still lesson speech, goes to the notes. */
  before: string;
  /** Words after it: the command. Empty when the teacher only said the name so far. */
  command: string;
}

export function splitWakePhrase(text: string): WakeSplit | null {
  const m = WAKE_RE.exec(text);
  if (!m) return null;
  const lead = m[0].length - m[0].trimStart().length;
  return {
    before: text.slice(0, m.index + lead).trim(),
    command: text
      .slice(m.index + m[0].length)
      .trim()
      .replace(/[.!?]+$/, ''),
  };
}

export function hasWakePhrase(text: string): boolean {
  return WAKE_RE.test(text);
}
