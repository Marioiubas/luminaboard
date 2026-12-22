import { isJournaled, OpJournal, withJournalTag, type JournalEntry, type JournalStorage } from './opJournal';

/** A change unconfirmed for this long shows as waiting, also while connected. */
export const SLOW_CONFIRM_MS = 20_000;

/**
 * One tab's journals and its connection: what is sent now, what is kept, what is sent again after
 * a drop, and what the person sees as still waiting. The connection itself is the caller's.
 */
export class JournalLink<M extends { type: string } = { type: string }> {
  private readonly own: OpJournal<M>;
  /** Left on this device by closed tabs of the same person. */
  private adopted: OpJournal<M>[] = [];
  private send: ((msg: M) => void) | null = null;
  /** This server confirms what it stored (one from before an update does not). */
  private confirms = false;
  /** For each journal, the last change that was replayed on this connection. */
  private replayedTo = new Map<string, number>();

  constructor(
    private readonly storage: JournalStorage | null,
    readonly owner: string,
    private readonly now: () => number = Date.now
  ) {
    this.own = new OpJournal<M>(storage, owner, undefined, now);
    this.adopt();
  }

  private adopt(): void {
    this.adopted = OpJournal.leftBehind<M>(this.storage, this.owner, this.own.id, this.now);
  }

  private get all(): OpJournal<M>[] {
    return [...this.adopted, this.own];
  }

  /** The journals to ask the server about when joining. */
  ids(): string[] {
    this.adopt();
    return this.all.filter((j) => j.size).map((j) => j.id);
  }

  /**
   * In the class (again): sends everything unconfirmed, in order. Returns the changes the server
   * did not have yet, so the screen can keep showing them until they come back from it.
   */
  joined(send: (msg: M) => void, opMarks: Record<string, number> | undefined): M[] {
    this.send = send;
    this.confirms = Boolean(opMarks);
    this.replayedTo.clear();
    const missing: M[] = [];
    for (const j of this.all) {
      const entries = j.toReplay();
      for (const e of entries) {
        if (e.seq > (opMarks?.[j.id] ?? 0)) missing.push(e.msg);
        send(this.confirms ? withJournalTag(e.msg, j.id, e.seq) : e.msg);
      }
      this.replayedTo.set(j.id, j.last);
      if (!this.confirms) j.clear();
    }
    return missing;
  }

  /** The connection is gone, or can no longer be trusted. */
  lost(): void {
    this.send = null;
  }

  get live(): boolean {
    return this.send !== null;
  }

  /** Sends a board change and keeps it until confirmed. false: not a kind of change that is kept. */
  push(msg: M): boolean {
    if (!isJournaled(msg.type)) return false;
    if (this.send && !this.confirms) {
      this.send(msg);
      return true;
    }
    const entry = this.own.append(msg) as JournalEntry<M>;
    this.send?.(withJournalTag(msg, this.own.id, entry.seq));
    return true;
  }

  /** The server stored everything of this journal up to `upTo`. */
  saved(journalId: string, upTo: number): void {
    this.all.find((j) => j.id === journalId)?.confirm(upTo);
    this.adopted = this.adopted.filter((j) => j.size);
  }

  /** The server hung up because a message was too big: sending it again would never end. */
  tooBig(): boolean {
    const sizes = this.all.filter((j) => j.size);
    return Boolean(sizes.length && sizes[sizes.length - 1].dropLargest());
  }

  /** Changes still waiting: all of them without a connection, else those from before it or slow to be confirmed. */
  waiting(): number {
    if (!this.live) return this.all.reduce((n, j) => n + j.size, 0);
    const slow = this.now() - SLOW_CONFIRM_MS;
    return this.all.reduce((n, j) => n + j.waiting(this.replayedTo.get(j.id) ?? 0, slow), 0);
  }
}
