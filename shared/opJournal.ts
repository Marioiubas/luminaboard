/**
 * Phase 25: the operation journal, so that no board change is lost to a bad connection.
 *
 * Every board change a teacher (or a co-drawing student) makes is written to a journal on the
 * device before it is sent, and leaves the journal only when the server confirms that it is stored
 * for good. A drop at any moment, also in the middle of a replay, loses nothing: whatever was not
 * confirmed is sent again after the next connection, in order. Each change carries the journal's id
 * and its number in it; the server keeps the last number taken in, saved together with the board,
 * so a change is made once however often it arrives.
 *
 * Each open tab writes its own journal. Journals left by closed tabs of the same person are adopted
 * by the next one. If the other tab is in fact still open, both may send the same change: it still
 * counts once.
 *
 * What is NOT journaled: live pointer traffic (cursor, laser, half-drawn strokes), Lumina commands
 * (they must not run late on a board that has moved on), and anything that reaches students as an
 * event (polls, quizzes): those are refused while offline, as before.
 */

export interface JournalStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  keys(): string[];
}

export interface JournalEntry<M = unknown> {
  /** The change's number (only ever grows within the journal). */
  seq: number;
  at: number;
  msg: M;
}

/** Board edits kept until confirmed. */
export const JOURNALED_TYPES = new Set<string>([
  'board:stroke_end',
  'board:element_add',
  'board:element_delete',
  'board:elements_replace_rect',
  'board:import_pages',
  'board:undo',
  'board:clear',
  'board:background',
  'board:page_rename',
  'board:page_move',
  'board:page_add',
  'board:page_delete',
  'board:page_switch',
  'board:smart_slides_add',
  'snapshot:create',
  'listener:transcript_add',
  'live:notes_set_doc',
  'widget:update',
  'miniboard:update',
]);

/** At most this many entries; the oldest are dropped (and counted) past it. */
export const JOURNAL_MAX_ENTRIES = 2000;
/** At most this many characters in storage (localStorage is usually 5 MB). */
export const JOURNAL_MAX_CHARS = 2_500_000;
/** Entries older than this are not replayed (the lesson has moved on). */
export const JOURNAL_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export function isJournaled(type: string): boolean {
  return JOURNALED_TYPES.has(type);
}

const JOURNAL_ID = /^j-[a-z0-9]{12,40}$/;
export function isJournalId(v: unknown): v is string {
  return typeof v === 'string' && JOURNAL_ID.test(v);
}

export function newJournalId(): string {
  const bytes = new Uint8Array(12);
  globalThis.crypto.getRandomValues(bytes);
  return `j-${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

/** A message with its place in the sender's journal. */
export function withJournalTag<M extends { type: string }>(msg: M, id: string, seq: number): M {
  return { ...msg, journal: { id, seq } };
}

export function readJournalTag(msg: { type: string }): { id: string; seq: number } | undefined {
  const j = (msg as { journal?: { id?: unknown; seq?: unknown } }).journal;
  if (!j || !isJournaled(msg.type) || !isJournalId(j.id)) return undefined;
  return Number.isSafeInteger(j.seq) && (j.seq as number) > 0 ? { id: j.id, seq: j.seq as number } : undefined;
}

interface Stored<M> {
  v: 2;
  seq: number;
  dropped: number;
  entries: JournalEntry<M>[];
}

export class OpJournal<M extends { type: string } = { type: string }> {
  private state: Stored<M>;
  readonly key: string;

  /** The journal `id` of the person `owner` (see journalKey). */
  constructor(
    private readonly storage: JournalStorage | null,
    readonly owner: string,
    readonly id: string = newJournalId(),
    private readonly now: () => number = Date.now
  ) {
    this.key = `${owner}:${id}`;
    this.state = this.read(this.key) ?? { v: 2, seq: 0, dropped: 0, entries: [] };
    this.forgetOld();
  }

  /**
   * The journals this person left on the device, oldest first, without `except` (this tab's own).
   * One written before journals had ids is given one, once, so that its replay counts once too.
   */
  static leftBehind<M extends { type: string }>(storage: JournalStorage | null, owner: string, except?: string, now: () => number = Date.now): OpJournal<M>[] {
    if (!storage) return [];
    const found: OpJournal<M>[] = [];
    let keys: string[] = [];
    try {
      keys = storage.keys();
    } catch {
      return [];
    }
    for (const key of keys) {
      if (key === owner) {
        const j = new OpJournal<M>(storage, owner, newJournalId(), now);
        const old = j.read(owner);
        if (old) {
          j.state = old;
          j.save();
        }
        remove(storage, owner);
        if (j.size) found.push(j);
        continue;
      }
      const id = key.startsWith(`${owner}:`) ? key.slice(owner.length + 1) : '';
      if (!isJournalId(id) || id === except) continue;
      const j = new OpJournal<M>(storage, owner, id, now);
      if (j.size) found.push(j);
      else remove(storage, key);
    }
    return found.sort((a, b) => a.state.entries[0].at - b.state.entries[0].at);
  }

  private read(key: string): Stored<M> | null {
    try {
      const raw = this.storage?.getItem(key);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { v?: number; seq?: number; dropped?: number; entries?: JournalEntry<M>[] };
      if ((parsed?.v !== 1 && parsed?.v !== 2) || !Array.isArray(parsed.entries)) return null;
      const entries = parsed.entries.filter((e) => e && Number.isSafeInteger(e.seq) && e.msg && typeof e.msg.type === 'string');
      const last = entries.length ? entries[entries.length - 1].seq : 0;
      return { v: 2, seq: Math.max(Number(parsed.seq) || 0, last), dropped: Number(parsed.dropped) || 0, entries };
    } catch {
      return null;
    }
  }

  private save(): void {
    if (!this.storage) return;
    if (!this.state.entries.length) {
      remove(this.storage, this.key);
      return;
    }
    let kept = this.state.entries;
    for (;;) {
      try {
        const text = JSON.stringify({ ...this.state, entries: kept, dropped: this.state.dropped + this.state.entries.length - kept.length });
        if (text.length <= JOURNAL_MAX_CHARS || kept.length <= 1) {
          this.storage.setItem(this.key, text);
          return;
        }
      } catch {
        // Storage full or blocked: try with less, else the journal still works in memory for this page.
        if (kept.length <= 1) return;
      }
      // Too big for storage: only the newest are kept there. This page still has them all.
      kept = kept.slice(Math.max(1, Math.ceil(kept.length / 10)));
    }
  }

  private forgetOld(): void {
    const cutoff = this.now() - JOURNAL_MAX_AGE_MS;
    if (!this.state.entries.some((e) => e.at < cutoff)) return;
    this.state.entries = this.state.entries.filter((e) => e.at >= cutoff);
    this.save();
  }

  /** Keeps a change until it is confirmed. undefined for messages that are not journaled. */
  append(msg: M): JournalEntry<M> | undefined {
    if (!isJournaled(msg.type)) return undefined;
    const entry = { seq: ++this.state.seq, at: this.now(), msg };
    this.state.entries.push(entry);
    if (this.state.entries.length > JOURNAL_MAX_ENTRIES) {
      const extra = this.state.entries.length - JOURNAL_MAX_ENTRIES;
      this.state.entries.splice(0, extra);
      this.state.dropped += extra;
    }
    this.save();
    return entry;
  }

  get size(): number {
    return this.state.entries.length;
  }

  /** The number of the newest change. */
  get last(): number {
    return this.state.seq;
  }

  /** Changes that could not be kept (journal full). */
  get dropped(): number {
    return this.state.dropped;
  }

  /** Unconfirmed changes up to `upTo`, or older than `before`. */
  waiting(upTo: number, before = 0): number {
    return this.state.entries.filter((e) => e.seq <= upTo || e.at < before).length;
  }

  /**
   * What to send again after a connection, in order. Stale changes are forgotten, and of several
   * slide switches in a row only the last is kept.
   */
  toReplay(): JournalEntry<M>[] {
    this.forgetOld();
    const list = this.state.entries;
    const kept = list.filter((e, i) => !(e.msg.type === 'board:page_switch' && list[i + 1]?.msg.type === 'board:page_switch'));
    if (kept.length !== list.length) {
      this.state.entries = kept;
      this.save();
    }
    return [...kept];
  }

  /** The server has stored every change up to this one: only now are they forgotten. */
  confirm(upTo: number): void {
    // Another tab may have added to an adopted journal since it was read.
    const stored = this.read(this.key);
    if (stored && stored.seq > this.state.seq) this.state = stored;
    const left = this.state.entries.filter((e) => e.seq > upTo);
    if (left.length === this.state.entries.length) return;
    this.state.entries = left;
    this.save();
  }

  /** Takes out the largest change: the server closed the connection because it was too big to accept. */
  dropLargest(): JournalEntry<M> | undefined {
    let largest: JournalEntry<M> | undefined;
    let size = -1;
    for (const e of this.state.entries) {
      const n = JSON.stringify(e.msg).length;
      if (n > size) [largest, size] = [e, n];
    }
    if (largest) {
      this.state.entries = this.state.entries.filter((e) => e !== largest);
      this.save();
    }
    return largest;
  }

  /** Forgets everything (a server that does not confirm has been sent all of it). */
  clear(): void {
    this.state.entries = [];
    this.state.dropped = 0;
    this.save();
  }
}

function remove(storage: JournalStorage, key: string): void {
  try {
    storage.removeItem(key);
  } catch {
    // blocked storage
  }
}

/** Whose journals: one person in one room. */
export function journalKey(roomCode: string, clientId: string): string {
  return `luminaboard:op-journal:${roomCode.toUpperCase()}:${clientId}`;
}
