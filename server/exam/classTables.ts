/**
 * Where class papers and their sheets are kept.
 *
 * With a cloud database they are written straight to it: what has been confirmed is there, also when
 * this server stops a moment later or another one asks. Without one (a school's own computer, tests)
 * they are in the app's own file.
 *
 * Nothing is locked while somebody writes. Every row has a version. A change is worked out from the row
 * as it is and written only if it still has that version; if not, it is worked out again from the new
 * row. So `change` may be called more than once and must only depend on the row it is given.
 */
import type { DatabaseSync } from 'node:sqlite';
import type { Direct } from '../photos';
import type { PaperRow, SheetRow } from './classStore';

export const CLASS_EXAM_SCHEMA = `
  CREATE TABLE IF NOT EXISTS exam_papers (
    id TEXT PRIMARY KEY,
    room_code TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    data_json TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_exam_papers_room ON exam_papers(room_code);
  CREATE TABLE IF NOT EXISTS exam_sheets (
    id TEXT PRIMARY KEY,
    paper_id TEXT NOT NULL,
    student_name TEXT NOT NULL,
    started_at INTEGER NOT NULL,
    data_json TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_exam_sheets_paper ON exam_sheets(paper_id);
`;

/** Who has a sheet, without what is on it. `at`: handed in, or started. */
export interface Seat { id: string; paperId: string; no: number; name: string; studentId?: string; at: number; photos: boolean }

export interface ExamTables {
  /** Newest first. */
  papers(roomCodes: string[]): Promise<PaperRow[]>;
  paper(id: string): Promise<PaperRow | undefined>;
  /** In the order in which they were started. */
  sheets(paperIds: string[]): Promise<SheetRow[]>;
  sheet(paperId: string, id: string): Promise<SheetRow | undefined>;
  seats(paperIds: string[]): Promise<Seat[]>;
  /** False: the classroom has `max` papers of this kind already. */
  addPaper(p: PaperRow, max: number): Promise<boolean>;
  /** False: the number or the student has a sheet already, or the paper is gone. */
  addSheet(s: SheetRow): Promise<boolean>;
  /** What is stored afterwards. `change` gives back the same row to leave it as it is. */
  changePaper(id: string, change: (p: PaperRow) => PaperRow): Promise<PaperRow | undefined>;
  changeSheet(paperId: string, id: string, change: (s: SheetRow) => SheetRow): Promise<SheetRow | undefined>;
  /** With its sheets. */
  dropPapers(ids: string[]): Promise<void>;
  dropSheet(paperId: string, id: string): Promise<boolean>;
}

export const seatOf = (s: SheetRow): Seat => ({
  id: s.id, paperId: s.paperId, no: s.no, name: s.name, ...(s.studentId ? { studentId: s.studentId } : {}), at: s.handedAt ?? s.startedAt, photos: Object.values(s.photos ?? {}).some((x) => x.length > 0),
});

/* ---------- In the app's own file. Nothing waits between reading and writing, so nothing comes between. ---------- */

export class LocalTables implements ExamTables {
  constructor(private readonly db: DatabaseSync) {
    db.exec(CLASS_EXAM_SCHEMA);
  }
  private rows<T>(sql: string, ...args: string[]): T[] {
    return (this.db.prepare(sql).all(...args) as Array<{ data_json: string }>).flatMap((r) => {
      try {
        return [JSON.parse(r.data_json) as T];
      } catch {
        return [];
      }
    });
  }
  private savePaper(p: PaperRow): void {
    this.db.prepare('INSERT INTO exam_papers (id, room_code, created_at, data_json) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data_json = excluded.data_json').run(p.id, p.roomCode, p.createdAt, JSON.stringify(p));
  }
  private saveSheet(s: SheetRow): void {
    this.db.prepare('INSERT INTO exam_sheets (id, paper_id, student_name, started_at, data_json) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET student_name = excluded.student_name, data_json = excluded.data_json').run(s.id, s.paperId, s.name, s.startedAt, JSON.stringify(s));
  }
  private onePaper(id: string): PaperRow | undefined {
    return this.rows<PaperRow>('SELECT data_json FROM exam_papers WHERE id = ?', id)[0];
  }
  private oneSheet(paperId: string, id: string): SheetRow | undefined {
    return this.rows<SheetRow>('SELECT data_json FROM exam_sheets WHERE id = ? AND paper_id = ?', id, paperId)[0];
  }
  private sheetsOf(paperId: string): SheetRow[] {
    return this.rows<SheetRow>('SELECT data_json FROM exam_sheets WHERE paper_id = ? ORDER BY started_at', paperId);
  }
  /** Everything there is, to be moved to the cloud database. */
  all(): { papers: PaperRow[]; sheets: SheetRow[] } {
    return { papers: this.rows('SELECT data_json FROM exam_papers'), sheets: this.rows('SELECT data_json FROM exam_sheets') };
  }

  async papers(roomCodes: string[]): Promise<PaperRow[]> {
    return roomCodes.flatMap((c) => this.rows<PaperRow>('SELECT data_json FROM exam_papers WHERE room_code = ? ORDER BY created_at DESC', c));
  }
  async paper(id: string): Promise<PaperRow | undefined> {
    return this.onePaper(id);
  }
  async sheets(paperIds: string[]): Promise<SheetRow[]> {
    return paperIds.flatMap((id) => this.sheetsOf(id));
  }
  async sheet(paperId: string, id: string): Promise<SheetRow | undefined> {
    return this.oneSheet(paperId, id);
  }
  async seats(paperIds: string[]): Promise<Seat[]> {
    return paperIds.flatMap((id) => this.sheetsOf(id)).map(seatOf);
  }
  async addPaper(p: PaperRow, max: number): Promise<boolean> {
    if (this.onePaper(p.id)) return true;
    if (this.rows<PaperRow>('SELECT data_json FROM exam_papers WHERE room_code = ?', p.roomCode).filter((x) => Boolean(x.auto) === Boolean(p.auto)).length >= max) return false;
    this.savePaper(p);
    return true;
  }
  async addSheet(s: SheetRow): Promise<boolean> {
    if (!this.onePaper(s.paperId) || this.sheetsOf(s.paperId).some((x) => x.no === s.no || (s.studentId && x.studentId === s.studentId))) return false;
    this.saveSheet(s);
    return true;
  }
  async changePaper(id: string, change: (p: PaperRow) => PaperRow): Promise<PaperRow | undefined> {
    const now = this.onePaper(id);
    if (!now) return undefined;
    const next = change(now);
    if (next !== now) this.savePaper(next);
    return next;
  }
  async changeSheet(paperId: string, id: string, change: (s: SheetRow) => SheetRow): Promise<SheetRow | undefined> {
    const now = this.oneSheet(paperId, id);
    if (!now) return undefined;
    const next = change(now);
    if (next !== now) this.saveSheet(next);
    return next;
  }
  async dropPapers(ids: string[]): Promise<void> {
    for (const id of ids) {
      this.db.prepare('DELETE FROM exam_sheets WHERE paper_id = ?').run(id);
      this.db.prepare('DELETE FROM exam_papers WHERE id = ?').run(id);
    }
  }
  async dropSheet(paperId: string, id: string): Promise<boolean> {
    return Number(this.db.prepare('DELETE FROM exam_sheets WHERE id = ? AND paper_id = ?').run(id, paperId).changes) > 0;
  }
}

/* ---------- In the cloud database ---------- */

const PAPERS = 'lumina.exam_papers', SHEETS = 'lumina.exam_sheets', ADD_PAPER = 'lumina.add_exam_paper';
/** What did not come from the statement but from the way to the database. The same statement may be sent again. */
const broken = (err: unknown): boolean => {
  const e = err as { code?: unknown; message?: unknown } | null;
  return /^(?:08|57P0|53300|XX000|E[A-Z]+$)/.test(String(e?.code ?? '')) || /connect|terminat|timeout|not connected|starting up/i.test(String(e?.message ?? ''));
};
/** The database cannot be reached. The page keeps what was written and sends it again. */
export class DatabaseAway extends Error {
  readonly status = 503;
}
const newestLast = <K, V>(map: Map<K, V>, k: K, v: V, max: number): void => {
  map.delete(k);
  map.set(k, v);
  if (map.size > max) map.delete(map.keys().next().value as K);
};

type Kept = { version: number; row: SheetRow };
type SheetData = { id: string; version: number; data: string | null };
type PaperData = { id: string; version: number; data: string; made: string | null };

export class CloudTables implements ExamTables {
  private ready: Promise<unknown> | null = null;
  /** Rows already read. Only their version is asked for again, so a page that saves every few seconds costs little. */
  private readonly kept = new Map<string, Kept>();
  /** The questions of a paper never change. */
  private readonly mades = new Map<string, PaperRow['made']>();
  /** `old`: this server's own copy, where papers were kept before. */
  constructor(private readonly ask: Direct, private readonly patience = 4000, private readonly old?: LocalTables) {}

  private async trying<T>(work: () => Promise<T>): Promise<T> {
    const until = Date.now() + this.patience;
    for (let wait = 100; ; wait = Math.min(wait * 2, 1000)) {
      try {
        return await work();
      } catch (err) {
        if (!broken(err)) throw err;
        if (Date.now() + wait > until) throw new DatabaseAway(err instanceof Error ? err.message : String(err));
        await new Promise((r) => setTimeout(r, wait));
      }
    }
  }
  private prepare(): Promise<unknown> {
    this.ready ??= (async () => {
      await this.ask(`CREATE TABLE IF NOT EXISTS ${PAPERS} (id text PRIMARY KEY, room_code text NOT NULL, created_at bigint NOT NULL, auto boolean NOT NULL, version integer NOT NULL, data text NOT NULL, made text NOT NULL)`, []);
      await this.ask(`CREATE TABLE IF NOT EXISTS ${SHEETS} (id text PRIMARY KEY, paper_id text NOT NULL REFERENCES ${PAPERS}(id) ON DELETE CASCADE, no integer, student_id text, name text NOT NULL, started_at bigint NOT NULL, at bigint NOT NULL, photos boolean NOT NULL, version integer NOT NULL, data text NOT NULL, UNIQUE (paper_id, no), UNIQUE (paper_id, student_id))`, []);
      await this.ask(`CREATE INDEX IF NOT EXISTS exam_papers_room ON ${PAPERS} (room_code)`, []);
      for (const t of [PAPERS, SHEETS]) await this.ask(`ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY`, []);
      // Counting and adding, one at a time for each classroom. In one statement the count would be of the moment
      // before the lock was given: inside the function each statement sees what others have just added.
      await this.ask(`CREATE OR REPLACE FUNCTION ${ADD_PAPER}(p_id text, p_room text, p_at bigint, p_auto boolean, p_data text, p_made text, p_max integer) RETURNS boolean LANGUAGE plpgsql SET search_path = '' AS $f$
        BEGIN
          PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('exam_papers:' || p_room, 0));
          IF EXISTS (SELECT 1 FROM ${PAPERS} WHERE id = p_id) THEN RETURN true; END IF;
          IF (SELECT count(*) FROM ${PAPERS} WHERE room_code = p_room AND auto = p_auto) >= p_max THEN RETURN false; END IF;
          INSERT INTO ${PAPERS} (id, room_code, created_at, auto, version, data, made) VALUES (p_id, p_room, p_at, p_auto, 0, p_data, p_made) ON CONFLICT DO NOTHING;
          RETURN true;
        END $f$`, []);
      await this.ask(`REVOKE ALL ON FUNCTION ${ADD_PAPER}(text, text, bigint, boolean, text, text, integer) FROM PUBLIC`, []);
    })().catch((err: unknown) => {
      this.ready = null; // asked again next time
      throw err;
    });
    return this.ready;
  }
  private query<T>(sql: string, params: unknown[]): Promise<T[]> {
    return this.trying(async () => {
      await this.prepare();
      // Postgres takes no text with this character in it. In what is stored as JSON it is written differently.
      return this.ask<T>(sql, params.map((p) => (typeof p === 'string' ? p.replaceAll('\0', '') : p)));
    });
  }

  private async readPapers(where: string, value: unknown): Promise<Array<{ version: number; row: PaperRow }>> {
    const mades = new Map(this.mades);
    const rows = await this.query<PaperData>(`SELECT id, version, data, CASE WHEN id = ANY($2::text[]) THEN NULL ELSE made END AS made FROM ${PAPERS} WHERE ${where} ORDER BY created_at DESC, id`, [value, [...mades.keys()]]);
    return rows.map((r) => {
      const made = r.made === null ? mades.get(r.id)! : (JSON.parse(r.made) as PaperRow['made']);
      newestLast(this.mades, r.id, made, 100);
      return { version: r.version, row: { ...(JSON.parse(r.data) as Omit<PaperRow, 'made'>), made } };
    });
  }
  private async readSheets(where: string, values: unknown[], known: Array<[string, Kept]>): Promise<Kept[]> {
    const had = new Map(known);
    const n = values.length;
    const rows = await this.query<SheetData>(
      `SELECT s.id, s.version, CASE WHEN s.version = k.v THEN NULL ELSE s.data END AS data FROM ${SHEETS} s LEFT JOIN unnest($${n + 1}::text[], $${n + 2}::int[]) AS k(id, v) ON k.id = s.id WHERE ${where} ORDER BY s.started_at, s.id`,
      [...values, [...had.keys()], [...had.values()].map((x) => x.version)],
    );
    return rows.map((r) => {
      const now: Kept = r.data === null ? had.get(r.id)! : { version: r.version, row: JSON.parse(r.data) as SheetRow };
      newestLast(this.kept, r.id, now, 1000);
      return now;
    });
  }
  private async oneSheet(paperId: string, id: string): Promise<Kept | undefined> {
    const had = this.kept.get(id);
    return (await this.readSheets('s.id = $1 AND s.paper_id = $2', [id, paperId], had ? [[id, had]] : []))[0];
  }

  async papers(roomCodes: string[]): Promise<PaperRow[]> {
    return (await this.readPapers('room_code = ANY($1::text[])', roomCodes)).map((x) => x.row);
  }
  async paper(id: string): Promise<PaperRow | undefined> {
    return (await this.readPapers('id = $1', id))[0]?.row;
  }
  async sheets(paperIds: string[]): Promise<SheetRow[]> {
    if (!paperIds.length) return [];
    const of = new Set(paperIds);
    return (await this.readSheets('s.paper_id = ANY($1::text[])', [paperIds], [...this.kept].filter(([, k]) => of.has(k.row.paperId)))).map((x) => x.row);
  }
  async sheet(paperId: string, id: string): Promise<SheetRow | undefined> {
    return (await this.oneSheet(paperId, id))?.row;
  }
  async seats(paperIds: string[]): Promise<Seat[]> {
    if (!paperIds.length) return [];
    const rows = await this.query<{ id: string; paper_id: string; no: number | null; student_id: string | null; name: string; at: string; photos: boolean }>(`SELECT id, paper_id, no, student_id, name, at, photos FROM ${SHEETS} WHERE paper_id = ANY($1::text[]) ORDER BY started_at, id`, [paperIds]);
    return rows.map((r) => ({ id: r.id, paperId: r.paper_id, no: r.no ?? 0, name: r.name, ...(r.student_id ? { studentId: r.student_id } : {}), at: Number(r.at), photos: r.photos }));
  }

  private readonly paperValues = ({ made, ...p }: PaperRow) => [p.id, p.roomCode, p.createdAt, p.auto === true, JSON.stringify(p), JSON.stringify(made)];
  async addPaper(p: PaperRow, max: number): Promise<boolean> {
    // An answer that was lost on the way is asked for again: a paper that is there already counts as added.
    return (await this.query<{ added: boolean }>(`SELECT ${ADD_PAPER}($1, $2, $3::bigint, $4::boolean, $5, $6, $7::int) AS added`, [...this.paperValues(p), max]))[0].added;
  }
  private readonly sheetValues = (s: SheetRow) => { const x = seatOf(s); return [s.id, s.paperId, s.no, s.studentId ?? null, s.name, s.startedAt, x.at, x.photos, JSON.stringify(s)]; };
  async addSheet(s: SheetRow): Promise<boolean> {
    await this.query(`INSERT INTO ${SHEETS} (id, paper_id, no, student_id, name, started_at, at, photos, version, data) SELECT $1, id, $3::int, $4, $5, $6::bigint, $7::bigint, $8::boolean, 0, $9 FROM ${PAPERS} WHERE id = $2 ON CONFLICT DO NOTHING`, this.sheetValues(s)).catch((err: unknown) => {
      if ((err as { code?: unknown }).code !== '23503') throw err; // the paper was deleted at this moment
    });
    return (await this.query(`SELECT 1 FROM ${SHEETS} WHERE id = $1`, [s.id])).length > 0;
  }

  /** `write` answers whether the row still had the version it was worked out from. */
  private async change<T>(read: () => Promise<{ version: number; row: T } | undefined>, change: (row: T) => T, write: (next: T, version: number, was: number) => Promise<boolean>): Promise<T | undefined> {
    for (let n = 0; n < 12; n++) {
      const now = await read();
      if (!now) return undefined;
      const next = change(now.row);
      if (next === now.row || (await write(next, now.version + 1, now.version))) return next;
      // Somebody else wrote. Not all at the same moment again.
      await new Promise((r) => setTimeout(r, Math.random() * 20 * n));
    }
    throw new DatabaseAway('A row changed too often to be written.');
  }
  changePaper(id: string, change: (p: PaperRow) => PaperRow): Promise<PaperRow | undefined> {
    return this.change(async () => (await this.readPapers('id = $1', id))[0], change, async ({ made: _made, ...p }, version, was) =>
      (await this.query(`UPDATE ${PAPERS} SET data = $2, version = $3 WHERE id = $1 AND version = $4 RETURNING id`, [id, JSON.stringify(p), version, was])).length > 0);
  }
  changeSheet(paperId: string, id: string, change: (s: SheetRow) => SheetRow): Promise<SheetRow | undefined> {
    return this.change(() => this.oneSheet(paperId, id), change, async (s, version, was) => {
      const x = seatOf(s);
      const done = (await this.query(`UPDATE ${SHEETS} SET student_id = $2, name = $3, at = $4, photos = $5, data = $6, version = $7 WHERE id = $1 AND version = $8 RETURNING id`, [id, s.studentId ?? null, s.name, x.at, x.photos, JSON.stringify(s), version, was])).length > 0;
      if (done) newestLast(this.kept, id, { version, row: s }, 1000);
      return done;
    });
  }
  async dropPapers(ids: string[]): Promise<void> {
    if (!ids.length) return;
    await this.query(`DELETE FROM ${PAPERS} WHERE id = ANY($1::text[])`, [ids]);
    await this.old?.dropPapers(ids);
  }
  async dropSheet(paperId: string, id: string): Promise<boolean> {
    const gone = (await this.query(`DELETE FROM ${SHEETS} WHERE id = $1 AND paper_id = $2 RETURNING id`, [id, paperId])).length > 0;
    await this.old?.dropSheet(paperId, id);
    return gone;
  }

  /**
   * Papers from before there was a cloud database, or from before they were written straight to it.
   * Each leaves this server's own file only when it and all its sheets are there.
   */
  async moveOld(): Promise<number> {
    const { papers, sheets } = this.old?.all() ?? { papers: [], sheets: [] };
    let n = 0;
    for (const p of papers) {
      let all = await this.addPaper(p, 1_000_000_000);
      for (const s of sheets) if (s.paperId === p.id) all = (await this.addSheet(s)) && all;
      if (!all) throw new Error(`Paper ${p.id} could not be moved whole.`);
      await this.old!.dropPapers([p.id]);
      n += 1;
    }
    return n;
  }
}
