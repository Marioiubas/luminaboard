import { overheardCandidate } from '@shared/addressee';

/**
 * Finds the wake phrase ("Lumina, ...") in what speech recognition heard.
 * Recognizers often mishear the name, so close spellings count too (in Greek: «Λουμίνα»,
 * «Λούμινα», «Λου μίνα», «Λιουμίνα», «Λούμυνα», «Λουμπίνα», «Λουμίν»), but not real words such
 * as «λυμένα» or «αλουμίνιο».
 */
const HEY = String.raw`(?:(?:hey|ok|okay|hi|έι|εϊ|χέι|χεϊ|γεια σου|ε)\s+)?`;
const END = String.raw`(?:'s)?(?=$|[\s,.!?:;·»"])[\s,.!?:;·»"]*`;
const NAME_EL = String.raw`[ιηε]?λ[ιί]?[οό][υύ]\s?μπ?(?:ε[ιί]|[ιίηήεέυύ])ν[ιί]?[αάηήεέ]ς?|νουμ[ιί]να|λ[οό][υύ]μ[ιίυύ]ν(?:\s[αά])?`;
const NAME_EN = String.raw`lumina|lumena|luminah|lumi\s?na|loomina|loo\s?mina|lumino|lumine|luminar|lumia|illumina|lomina`;
const WAKE_RE = new RegExp(String.raw`(?:^|[\s,.!?;«"])${HEY}(${NAME_EN}|${NAME_EL})${END}`, 'iu');
/**
 * Other things the recognizer writes for the name, which are also real words or names: they count
 * only as the first word, with an instruction right after («Αλουμίνα, επόμενη διαφάνεια»).
 */
const MAYBE_WAKE_RE = new RegExp(
  String.raw`^\s*${HEY}(αλουμ[ιί]να|ρουμ[ιί]να|λουίνα|λαμ[ιί]να|λιμ[ιί]να|alumina|lumiere|lumière)${END}`,
  'iu'
);

function findWake(text: string): RegExpExecArray | null {
  const sure = WAKE_RE.exec(text);
  if (sure) return sure;
  const maybe = MAYBE_WAKE_RE.exec(text);
  return maybe && overheardCandidate(text.slice(maybe[0].length)).why === 'command' ? maybe : null;
}

export interface WakeSplit {
  /** Words said before the wake phrase: still lesson speech, goes to the notes. */
  before: string;
  /** Words after it: the command. Empty when the teacher only said the name so far. */
  command: string;
}

export function splitWakePhrase(text: string): WakeSplit | null {
  const m = findWake(text);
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
  return findWake(text) !== null;
}
