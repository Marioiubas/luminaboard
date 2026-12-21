/**
 * Phase 25: the offline operation journal.
 *
 * While the connection to the server is down, a teacher (or a co-drawing student) can keep working:
 * every board change is written to a journal on the device (localStorage in the browser), so it
 * survives a reload or a closed laptop lid. When the connection comes back, the journal is replayed
 * in order and cleared. Board changes are idempotent on the server (an element with the same id
 * replaces itself), so a change that did reach the server before the drop is harmless to resend.
 *
 * What is NOT journaled: live pointer traffic (cursor, laser, half-drawn strokes), Lumina commands
 * (they must not run late on a board that has moved on), and anything that reaches students as an
 * event (polls, quizzes): those are refused while offline, as before.
 */

export interface JournalStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface JournalEntry<M = unknown> {
  /** Order of writing (monotonic within the journal). */
  seq: number;
  at: number;
  msg: M;
}

/** Board edits kept while offline. */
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

interface Stored<M> {
  v: 1;
  seq: number;
  dropped: number;
  entries: JournalEntry<M>[];
}

export class OpJournal<M extends { type: string } = { type: string }> {
  private state: Stored<M>;

  constructor(
    private readonly storage: JournalStorage | null,
    readonly key: string,
    private readonly now: () => number = Date.now
  ) {
    this.state = this.load();
  }

  private load(): Stored<M> {
    const empty: Stored<M> = { v: 1, seq: 0, dropped: 0, entries: [] };
    if (!this.storage) return empty;
    try {
      const raw = this.storage.getItem(this.key);
      if (!raw) return empty;
      const parsed = JSON.parse(raw) as Stored<M>;
      if (parsed?.v !== 1 || !Array.isArray(parsed.entries)) return empty;
      return { v: 1, seq: Number(parsed.seq) || 0, dropped: Number(parsed.dropped) || 0, entries: parsed.entries.filter((e) => e && e.msg && typeof e.msg.type === 'string') };
    } catch {
      return empty;
    }
  }

  private save(): void {
    if (!this.storage) return;
    try {
      if (!this.state.entries.length && !this.state.dropped) {
        this.storage.removeItem(this.key);
        return;
      }
      let text = JSON.stringify(this.state);
      // Too big for storage: drop the oldest until it fits.
      while (text.length > JOURNAL_MAX_CHARS && this.state.entries.length > 1) {
        const cut = Math.max(1, Math.ceil(this.state.entries.length / 10));
        this.state.entries.splice(0, cut);
        this.state.dropped += cut;
        text = JSON.stringify(this.state);
      }
      this.storage.setItem(this.key, text);
    } catch {
      // Storage full or blocked: the journal still works in memory for this page.
    }
  }

  /** Keeps a message for later. Returns false for messages that are not journaled. */
  append(msg: M): boolean {
    if (!isJournaled(msg.type)) return false;
    this.state.seq += 1;
    this.state.entries.push({ seq: this.state.seq, at: this.now(), msg });
    if (this.state.entries.length > JOURNAL_MAX_ENTRIES) {
      const extra = this.state.entries.length - JOURNAL_MAX_ENTRIES;
      this.state.entries.splice(0, extra);
      this.state.dropped += extra;
    }
    this.save();
    return true;
  }

  get size(): number {
    return this.state.entries.length;
  }

  /** Changes that could not be kept (journal full). */
  get dropped(): number {
    return this.state.dropped;
  }

  /**
   * The entries to resend, in order, without stale ones. Collapses redundant work: a page switch
   * followed by another page switch keeps only the last.
   */
  pending(): M[] {
    const cutoff = this.now() - JOURNAL_MAX_AGE_MS;
    const live = this.state.entries.filter((e) => e.at >= cutoff);
    const out: M[] = [];
    for (const e of live) {
      const prev = out[out.length - 1];
      if (prev && prev.type === 'board:page_switch' && e.msg.type === 'board:page_switch') out[out.length - 1] = e.msg;
      else out.push(e.msg);
    }
    return out;
  }

  /** After a successful replay. */
  clear(): void {
    this.state = { v: 1, seq: this.state.seq, dropped: 0, entries: [] };
    this.save();
  }
}

/** The storage key for one person in one room. */
export function journalKey(roomCode: string, clientId: string): string {
  return `luminaboard:op-journal:${roomCode.toUpperCase()}:${clientId}`;
}
