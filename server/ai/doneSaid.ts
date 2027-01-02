import { withoutName } from '../../shared/wakePhrase';
import { foldGreek } from './voiceRulesEl';

/**
 * What the last thing the teacher said has already led to. The voice model often hands over the same
 * sentence again: in the same turn, or in one it starts by itself once the tool has answered. The
 * table is then drawn twice. So a command counts as carried out until the teacher says something new.
 */

/** With nothing new heard, a call this long after the last one is taken for a repeat of it, no longer. */
const REPEAT_MS = 10_000;

export interface DoneCommand {
  command: string;
  /** It was all that the sentence asked for. */
  whole: boolean;
  /** When it ended; while it runs, never. */
  at: number;
}

/** Numbers and single letters decide («κύκλωσε το 5», «… το 8»); «το», «με» and the like do not count. */
const parts = (text: string) => {
  const words = foldGreek(text).match(/[\p{L}\p{N}]+/gu) ?? [];
  const exact = words.filter((w) => /\d/.test(w) || (w.length === 1 && !/^[ηοa]$/.test(w))).sort().join(' ');
  return { exact, words: [...new Set(words.filter((w) => w.length > 3 && !/\d/.test(w)))] };
};

/** Do these words ask for the same thing? One may leave a word out («το διάγραμμα ροής»). */
export function sameCommand(a: string, b: string): boolean {
  const [x, y] = [parts(a), parts(b)];
  if (x.exact !== y.exact) return false;
  const [few, many] = x.words.length <= y.words.length ? [x.words, y.words] : [y.words, x.words];
  return few.length ? few.filter((w) => many.includes(w)).length >= 0.8 * few.length : !many.length;
}

/** Is this command nearly all of what was heard? */
export function coversHeard(command: string, heard: string): boolean {
  const said = parts(withoutName(heard)), did = parts(command);
  return said.exact === did.exact && said.words.length > 0 && said.words.filter((w) => did.words.includes(w)).length >= 0.7 * said.words.length;
}

export class DoneSaid {
  private done: DoneCommand[] = [];

  constructor(private now: () => number = Date.now) {}

  private get left(): DoneCommand[] {
    return this.done.filter((d) => this.now() - d.at < REPEAT_MS);
  }

  begin(command: string, whole: boolean): DoneCommand {
    const entry = { command, whole, at: Infinity };
    this.done.push(entry);
    return entry;
  }

  /** It ended. After a failure the same words are a new try. */
  end(entry: DoneCommand, ok: boolean): void {
    if (ok) entry.at = this.now();
    else this.done = this.done.filter((d) => d !== entry);
  }

  get any(): boolean {
    return this.left.length > 0;
  }

  has(command: string): boolean {
    return this.left.some((d) => sameCommand(d.command, command));
  }

  /** Nothing is left of what was heard. */
  whole(heard: string): boolean {
    return this.left.some((d) => d.whole || (heard !== '' && coversHeard(d.command, heard)));
  }

  /** The turn is over, and its words with it: keep what they say about its commands. */
  turnDone(heard: string): void {
    for (const d of this.done) d.whole ||= heard !== '' && coversHeard(d.command, heard);
  }

  /** The teacher said something new. */
  newWords(): void {
    this.done = [];
  }
}
