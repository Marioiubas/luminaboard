import { overheardCandidate } from './addressee';
import { NAME_HEARD_EN, repairEnglish } from './heardEnglish';
import { nameAtStart, repairCommand, repairNouns, repairPhrases } from './heardGreek';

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
  String.raw`^\s*${HEY}(αλουμ[ιί]να|ρουμ[ιί]να|λουίνα|λαμ[ιί]να|λιμ[ιί]να|alumina|alumna|lumiere|lumière|${NAME_HEARD_EN})${END}`,
  'iu'
);

/** An instruction, or what the recogniser makes of one («γράψει τον τύπο»). */
const isCommand = (text: string) => [text, repairNouns(repairPhrases(repairCommand(text) ?? text)), repairEnglish(text) ?? text].some((t) => overheardCandidate(t).why === 'command');

/** Where the name is, and where the words after it start. */
interface Wake {
  start: number;
  end: number;
}
/** An article (or «το όνομα», or «τη» heard as «τι») right before her name: the sentence is about her. */
const ABOUT_HER_RE = /(?:^|[\s,.!?;:«"(])(?:η|τη|την|της|τι|στη|στην|μια|ότι|πως|όνομα|λέξη|the|name)\s*[«"]?$/iu;
const HEY_RE = new RegExp(String.raw`^[\s,.«"]*${HEY}`, 'iu');

function findWake(text: string): Wake | null {
  for (let from = 0; from < text.length; ) {
    const sure = WAKE_RE.exec(text.slice(from));
    if (!sure) break;
    const end = from + sure.index + sure[0].length;
    const start = end - sure[0].trimStart().length;
    // «με τη Λούμινα», «η Λούμινα θα το γράψει»: said about her, not to her.
    if (!ABOUT_HER_RE.test(text.slice(0, start))) return { start, end };
    from = end;
  }
  const maybe = MAYBE_WAKE_RE.exec(text);
  if (maybe && isCommand(text.slice(maybe[0].length))) return { start: 0, end: maybe[0].length };
  const first = misheardName(text, HEY_RE.exec(text)?.[0].length ?? 0);
  if (first) return { start: 0, end: first.end };
  // «Και πού χρησιμεύει αυτό; Λούμι να γράψε τον τύπο»: also at the start of a later sentence,
  // when what follows is an instruction.
  for (const m of text.matchAll(/[.,;!?:]\s+(?=[λΛ])/gu)) {
    const from = m.index! + m[0].length;
    const later = misheardName(text, from);
    if (later && later.off <= 0.5 && isCommand(text.slice(later.end))) return { start: from, end: later.end };
  }
  return null;
}

/**
 * «Λόμινα», «Λούμι να», «Λόγου μίνα»: her name by sound, from `from` on. The further it sounds
 * from her name, the surer the instruction after it has to be.
 */
function misheardName(text: string, from: number): { end: number; off: number } | null {
  const words = [...text.slice(from).matchAll(/\S+/g)].slice(0, 4);
  const name = nameAtStart(words.map((m) => m[0]));
  if (!name || !/[\u0370-\u03ff]/.test(words[0][0])) return null;
  const last = words[name.used - 1];
  const end = from + last.index + last[0].length;
  const rest = text.slice(end).replace(/^[\s,.!?:;·»"]+/, '');
  const asks = /^(?:π[οό]σ|ποι|τι |π[οό]τε|πού|π[ωώ]ς)/iu.test(rest);
  if ((name.off > 0.5 || (name.used > 1 && !asks)) && !isCommand(rest)) return null;
  if (name.off > 1 && name.used === 1) return null;
  if (!rest && name.used === 1 && name.off > 0) return null;
  return { end: text.length - rest.length, off: name.off };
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
  const before = text.slice(0, m.start).trim();
  const command = text.slice(m.end).trim().replace(/[.!?]+$/, '');
  if (!command && before) {
    // «Βάλε χρονόμετρο πέντε λεπτά, Λούμινα»: the name said last.
    const said = before.split(/(?<=[.!?;])\s+/).pop()!.replace(/[\s,.!?;]+$/, '');
    if (isCommand(said) || overheardCandidate(said).why === 'request') return { before: before.slice(0, before.lastIndexOf(said)).trim(), command: said };
  }
  return { before, command };
}

/** What was said, without the name in front: the screen writes the name itself. */
export function withoutName(text: string): string {
  const split = splitWakePhrase(text);
  return split && !split.before && split.command ? split.command : text;
}

export function hasWakePhrase(text: string): boolean {
  return findWake(text) !== null;
}
