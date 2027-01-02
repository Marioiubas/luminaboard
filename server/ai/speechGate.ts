import { overheardCandidate, yesOrNo } from '../../shared/addressee';
import { splitWakePhrase } from '../../shared/wakePhrase';

/**
 * Lumina hears the whole lesson, and the voice model sometimes answers sentences that were meant
 * for the class («Σωστά, η ορμή διατηρείται»), whatever its instructions say. So her voice is held
 * here until it is clear that she was spoken to, or that she is reporting something she did.
 */

/** A pause this long between the teacher's words starts a new sentence. */
const NEW_SENTENCE_MS = 2500;
/** After she asks something, or is only called by name, the next words are for her for this long. */
const WAITING_MS = 15_000;
/** A tool's result is reported within this long, or not at all. */
const REPORT_MS = 20_000;
/** With "only by name", what she does within this long of hearing her name was asked for. */
const NAMED_MS = 12_000;
/** A question of hers before something reaches the class may be answered this long. */
const ANSWER_MS = 30_000;
/** Pieces of a reply kept at most: far more than a sentence. */
const MAX_HELD = 2000;
/** The teacher's words can arrive a little after her reply to them has begun. */
const LATE_WORDS_MS = 2000;

/** Was this sentence said to Lumina? Her name, or an instruction about the board without it. */
export function spokenToLumina(text: string, students: string[] = []): boolean {
  if (splitWakePhrase(text)) return true;
  const last = text.trim().split(/(?<=[.!?;·])\s+/).pop() || '';
  return [text, last].some((t) => {
    const { why } = overheardCandidate(t, { students });
    return why === 'command' || why === 'request' || yesOrNo(t) === 'no';
  });
}

export type Reply = { kind: 'audio'; data: string } | { kind: 'words'; text: string };

export class SpeechGate {
  /** The sentence being said, and when its last piece came. */
  private words = '';
  private wordsAt = 0;
  /** What was said since she began to talk: when it stops her, it is a new sentence. */
  private overHer = '';
  /** Has the teacher said anything since her last turn ended? */
  private wordsThisTurn = false;
  private open = false;
  /** Nothing more of this reply is for the class. */
  private muted = false;
  private talking = false;
  private held: Reply[] = [];
  private heldAt = 0;
  /** Her reply began before any of the words it answers were recognised. */
  private heldBlind = false;
  private said = '';
  /** A tool finished at this time: she may say what came of it. */
  private reportFrom = 0;
  /** She asked something, or was only called by name: the next words are for her. */
  private waitingFrom = 0;
  /** Her name was heard at this time. */
  private namedAt = -Infinity;
  /** She was waiting for a yes or no at this time. */
  private askedAt = -Infinity;
  /** Replies kept from the class because nobody had spoken to her. */
  silenced = 0;
  /** In a full class: only what is said with her name is for her. */
  byName = false;

  constructor(
    private out: (r: Reply) => void,
    private students: () => string[] = () => [],
    private now: () => number = Date.now
  ) {}

  /** The teacher's words, in pieces as they are recognised. */
  heard(piece: string): void {
    const at = this.now();
    if (!this.wordsThisTurn || at - this.wordsAt > NEW_SENTENCE_MS) {
      const late = this.held.length > 0 && this.heldBlind && at - this.heldAt < LATE_WORDS_MS;
      if (!late) this.dropHeld();
      this.words = '';
      this.open = false;
    }
    this.words += piece;
    this.overHer += piece;
    this.wordsAt = at;
    this.wordsThisTurn = true;
    const waiting = this.waitingFrom > 0 && at - this.waitingFrom < WAITING_MS;
    const named = splitWakePhrase(this.words);
    if (named) this.namedAt = at;
    if (named?.command === '') this.waitingFrom = at;
    if (waiting || this.forHer(this.words)) this.letThrough();
  }

  /** Something Lumina says: passed on, or kept until it is clear that it should be heard. */
  reply(r: Reply): void {
    if (this.muted) return;
    if (!this.talking) {
      this.talking = true;
      this.overHer = '';
    }
    if (this.open || (this.reportFrom > 0 && this.now() - this.reportFrom < REPORT_MS)) return this.pass(r);
    if (!this.held.length) {
      this.heldAt = this.now();
      this.heldBlind = !this.wordsThisTurn;
    }
    if (this.held.length < MAX_HELD) this.held.push(r);
  }

  /** What was said in this turn, as far as it is written down, and how long ago its last piece came. Null: nothing yet. */
  saidNow(): { words: string; quietFor: number } | null {
    return this.wordsThisTurn && this.words.trim() ? { words: this.words, quietFor: this.now() - this.wordsAt } : null;
  }

  /** Was she called by name just now, or does she wait for an answer to her own question? */
  called(): boolean {
    const at = this.now();
    return at - this.namedAt < NAMED_MS || at - this.askedAt < ANSWER_MS || (this.waitingFrom > 0 && at - this.waitingFrom < WAITING_MS);
  }

  private forHer(text: string): boolean {
    return this.byName ? Boolean(splitWakePhrase(text)) : spokenToLumina(text, this.students());
  }

  /** She used a board tool: the words were for her, and she may say so. */
  acted(): void {
    this.letThrough();
  }

  /** A tool's result went back to her: her next words are the report, even in a later turn. */
  reported(asksTeacher = false): void {
    this.reportFrom = this.now();
    if (asksTeacher) this.waitingFrom = this.askedAt = this.now();
  }

  /** She is reading out something that is not for the class: the rest of this reply is dropped. */
  mute(): void {
    this.dropHeld();
    this.muted = true;
  }

  interrupted(): void {
    this.muted = false;
    this.dropHeld();
    this.said = '';
    if (!this.talking) return;
    // The teacher went on with the lesson, or told her something new: judged on those words alone.
    this.talking = false;
    this.words = this.overHer;
    this.wordsThisTurn = this.words !== '';
    this.open = this.wordsThisTurn && this.forHer(this.words);
  }

  turnDone(): void {
    this.muted = false;
    if (this.said) {
      this.reportFrom = 0;
      this.waitingFrom = /[;?\u037e]\s*$/.test(this.said) ? this.now() : 0;
    }
    this.said = '';
    this.open = false;
    this.talking = false;
    this.wordsThisTurn = false;
    // What was held for words that did come is not for the class; the rest waits a moment for them.
    if (!this.heldBlind) this.dropHeld();
  }

  private letThrough(): void {
    this.open = true;
    for (const r of this.held.splice(0)) this.pass(r);
  }

  private pass(r: Reply): void {
    if (r.kind === 'words') this.said += r.text;
    this.out(r);
  }

  private dropHeld(): void {
    if (this.held.length) this.silenced++;
    this.held = [];
  }
}
