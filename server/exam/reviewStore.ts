/**
 * Who reads our questions, and what they said.
 *
 *   review_invites(id, subject_id, created_at, data_json)
 *   review_marks(id, invite_id, subject_id, question_id, at, data_json)
 *
 * A mark's id is the invitation and the question together: each reader has one opinion of each.
 */
import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { ReviewMark, Verdict } from '../../shared/exam/review';

export const REVIEW_SCHEMA = `
  CREATE TABLE IF NOT EXISTS review_invites (
    id TEXT PRIMARY KEY,
    subject_id TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    data_json TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS review_marks (
    id TEXT PRIMARY KEY,
    invite_id TEXT NOT NULL,
    subject_id TEXT NOT NULL,
    question_id TEXT NOT NULL,
    at INTEGER NOT NULL,
    data_json TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_review_marks_invite ON review_marks(invite_id);
  CREATE INDEX IF NOT EXISTS idx_review_marks_subject ON review_marks(subject_id);
`;

export interface InviteRow { id: string; subjectId: string; who: string; token: string; open: boolean; createdAt: number }
export interface MarkRow extends ReviewMark { inviteId: string; subjectId: string; questionId: string; /** Where it was and how it began, for when it is gone. */ ref: string; about: string }
export const MAX_INVITES = 200;

export class ReviewStore {
  constructor(private readonly db: DatabaseSync, private readonly now: () => number = Date.now) {
    db.exec(REVIEW_SCHEMA);
  }

  private readonly rows = <T,>(sql: string, ...args: string[]): T[] =>
    (this.db.prepare(sql).all(...args) as Array<{ data_json: string }>).flatMap((r) => {
      try {
        return [JSON.parse(r.data_json) as T];
      } catch {
        return [];
      }
    });

  invites(): InviteRow[] { return this.rows<InviteRow>('SELECT data_json FROM review_invites ORDER BY created_at DESC'); }
  invite(id: string): InviteRow | undefined { return this.rows<InviteRow>('SELECT data_json FROM review_invites WHERE id = ?', id)[0]; }

  private save(i: InviteRow): InviteRow {
    this.db.prepare('INSERT INTO review_invites (id, subject_id, created_at, data_json) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data_json = excluded.data_json').run(i.id, i.subjectId, i.createdAt, JSON.stringify(i));
    return i;
  }
  /** Null when there are too many. */
  create(subjectId: string, who: string): InviteRow | null {
    if (this.invites().length >= MAX_INVITES) return null;
    return this.save({ id: `rev-${crypto.randomBytes(8).toString('hex')}`, subjectId, who, token: crypto.randomBytes(24).toString('base64url'), open: true, createdAt: this.now() });
  }
  /** A closed link reads and writes nothing new; what was approved with it stays. */
  setOpen(i: InviteRow, open: boolean): InviteRow { return this.save({ ...i, open }); }
  /** With everything they said. */
  remove(id: string): void {
    this.db.prepare('DELETE FROM review_marks WHERE invite_id = ?').run(id);
    this.db.prepare('DELETE FROM review_invites WHERE id = ?').run(id);
  }

  marksOf(inviteId: string): MarkRow[] { return this.rows<MarkRow>('SELECT data_json FROM review_marks WHERE invite_id = ? ORDER BY at DESC', inviteId); }
  marksOn(subjectId: string): MarkRow[] { return this.rows<MarkRow>('SELECT data_json FROM review_marks WHERE subject_id = ? ORDER BY at DESC', subjectId); }
  subjectsRead(): string[] { return (this.db.prepare('SELECT DISTINCT subject_id AS s FROM review_marks').all() as Array<{ s: string }>).map((r) => r.s); }

  /** Null takes the opinion back. */
  mark(i: InviteRow, questionId: string, what: { verdict: Verdict; note?: string; ref: string; about: string } | null): ReviewMark | null {
    const id = `${i.id}:${questionId}`;
    if (!what) {
      this.db.prepare('DELETE FROM review_marks WHERE id = ?').run(id);
      return null;
    }
    const row: MarkRow = { inviteId: i.id, subjectId: i.subjectId, questionId, at: this.now(), ...what };
    this.db.prepare('INSERT INTO review_marks (id, invite_id, subject_id, question_id, at, data_json) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET at = excluded.at, data_json = excluded.data_json').run(id, i.id, i.subjectId, questionId, row.at, JSON.stringify(row));
    return { verdict: row.verdict, ...(row.note ? { note: row.note } : {}), at: row.at };
  }
}
