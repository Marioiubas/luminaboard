/**
 * Durable cloud storage for LuminaBoard (Supabase / any Postgres).
 *
 * The server keeps using its fast, synchronous SQLite file as a local working copy, while
 * Postgres is the durable source of truth:
 *
 *  - SQLite triggers record every inserted, updated or deleted row in `_sync_log`.
 *  - A background loop uploads changed rows to Postgres every couple of seconds
 *    (gzip-compressed, one row per SQLite row) and on shutdown.
 *  - On boot, an empty local database (fresh container, e.g. Render's free plan with no disk)
 *    is rebuilt from Postgres before the app starts serving. If Postgres can't be reached then,
 *    the restore is retried in the background until it works, and nothing is uploaded before it.
 *  - During a deploy the old server may still be saving while the new one restores, so for the
 *    first minutes the new one also takes rows that were saved after its restore.
 *  - Several servers at once (`together`, see server/together.ts): each follows what the others
 *    save for as long as it runs, deletions too, and what somebody is told is saved has been
 *    uploaded. A classroom is saved only by the server that has it.
 *
 * Without DATABASE_URL nothing changes: the app runs on local SQLite only.
 */
import type { DatabaseSync } from 'node:sqlite';
import zlib from 'node:zlib';
import pg from 'pg';

const REMOTE_SCHEMA = 'lumina';
const REMOTE_TABLE = `${REMOTE_SCHEMA}.sync_rows`;
const LOG_TABLE = '_sync_log';
/** Photographs, when there is no cloud database. Never copied: with one they are written straight to it. */
export const LOCAL_PHOTOS = '_photos';
export const REMOTE_PHOTOS = `${REMOTE_SCHEMA}.photos`;
const PUSH_INTERVAL_MS = Number(process.env.SYNC_INTERVAL_MS) || 2000;
const PUSH_BATCH = 400;
const STARTUP_BUDGET_MS = 20_000;
const RESTORE_RETRY_MS = 5_000;
/** How long, and how often, a restored server looks for rows the server it replaced saved late. */
const CATCH_UP_MS = 90_000;
const CATCH_UP_INTERVAL_MS = 1_000;
const REMOTE_GONE = `${REMOTE_SCHEMA}.sync_gone`;
export const REMOTE_OWNERS = `${REMOTE_SCHEMA}.owners`;
/** Several servers: how often the others are asked, and how often for classrooms that they have. */
const FOLLOW_EVERY_MS = 500;
const FOLLOW_ROOMS_EVERY_MS = 10_000;
/** A row's time is when its upload began, so look back far enough for one that was still running. */
const LOOK_BACK_S = 30;
/** How long an answer waits for its change to be uploaded when other servers must see it. */
export const SEEN_WITHIN_MS = 4_000;
const FRESH_WITHIN_MS = 2_500;
const ROOMS = 'rooms';

type SqlValue = string | number | bigint | null | Uint8Array;
type SqlRow = Record<string, SqlValue>;

interface TableInfo {
  name: string;
  columns: string[];
  pkColumns: string[];
}

export interface CloudSyncStatus {
  enabled: boolean;
  connected: boolean;
  /** The local copy started empty and the cloud copy has not been restored yet. */
  restorePending: boolean;
  hydratedRows: number;
  pendingChanges: number;
  lastPushAt: number | null;
  lastError: string | null;
}

function quoteIdent(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
}

function rowKey(tbl: string, pk: string): string {
  return `${tbl}\u0000${pk}`;
}

function encodeRow(row: SqlRow): Buffer {
  // BigInt and binary columns are not used by LuminaBoard, but keep them round-trippable
  const json = JSON.stringify(row, (_k, v) =>
    typeof v === 'bigint' ? Number(v) : v instanceof Uint8Array ? { $b64: Buffer.from(v).toString('base64') } : v
  );
  return zlib.gzipSync(json, { level: 6 });
}

function decodeRow(data: Buffer): SqlRow {
  return JSON.parse(zlib.gunzipSync(data).toString('utf8'), (_k, v) =>
    v && typeof v === 'object' && typeof v.$b64 === 'string' ? Buffer.from(v.$b64, 'base64') : v
  ) as SqlRow;
}

interface RemoteRow {
  tbl: string;
  pk: string;
  data: Buffer;
}

export interface RestoredRow {
  table: string;
  /** Primary key values, in key order. */
  pk: SqlValue[];
  /** Another server deleted it. */
  gone?: boolean;
}

export interface CloudSyncOptions {
  /** Replaces the Postgres pool (tests). */
  createPool?: (connectionString: string) => pg.Pool;
  startupBudgetMs?: number;
  restoreRetryMs?: number;
  followMs?: number;
}

export class CloudSync {
  private pool: pg.Pool | null = null;
  private tables = new Map<string, TableInfo>();
  private timer: NodeJS.Timeout | null = null;
  private pushing: Promise<void> | null = null;
  /** Background work after boot: a restore that is still owed, then catching up. */
  private followUp: NodeJS.Timeout | null = null;
  private stopped = false;
  /** Rows this server has uploaded: its copy is newer than what a replaced server saved. */
  private ownRows = new Set<string>();
  /** Cloud clock of the newest row seen, to ask only for later ones. */
  private seenUntil: string | null = null;
  private restoredListeners = new Set<(rows: RestoredRow[]) => void>();
  private status: CloudSyncStatus = {
    enabled: false,
    connected: false,
    restorePending: false,
    hydratedRows: 0,
    pendingChanges: 0,
    lastPushAt: null,
    lastError: null,
  };
  private lastErrorLoggedAt = 0;
  /** Who waits for their change to be in the cloud: the last log entry each one needs uploaded. */
  private uploadWaiters: Array<{ target: number; resolve: (uploaded: boolean) => void }> = [];
  /** Until then the server we replaced may still have saved something we lack. */
  private takingOverUntil = 0;
  /** Several servers: this one's id. */
  private together: string | null = null;
  /** The time of the rows lately seen or uploaded, so that they are not read again. */
  private known = new Map<string, string>();
  /** Classrooms that another server has changed. They are read when somebody needs them, or now and then. */
  private behind = new Map<string, { tbl: string; pk: string; at: string }>();
  private followedRoomsAt = 0;
  /** Several servers: is this classroom ours? Then what we have is newer than any copy. */
  keeps: (code: string) => boolean = () => false;
  /** Several servers: a classroom of ours was not saved, because another server has it. */
  onTaken: (code: string) => void = () => {};
  private pulling: Promise<void> | null = null;
  private nextPull: Promise<void> | null = null;
  /** The cloud did not answer a moment ago: requests do not wait for it one after the other. */
  private awayUntil = 0;

  constructor(
    private readonly db: DatabaseSync,
    private readonly options: CloudSyncOptions = {}
  ) {}

  /** Called when rows arrive from the cloud after the app started (memory copies need a reload). */
  onRowsRestored(fn: (rows: RestoredRow[]) => void): () => void {
    this.restoredListeners.add(fn);
    return () => this.restoredListeners.delete(fn);
  }

  /** True while the app runs on an empty copy and the real data is still in the cloud. */
  get restorePending(): boolean {
    return this.status.restorePending;
  }

  getStatus(): CloudSyncStatus {
    try {
      const row = this.db.prepare(`SELECT COUNT(*) AS cnt FROM ${LOG_TABLE}`).get() as { cnt: number } | undefined;
      this.status.pendingChanges = Number(row?.cnt || 0);
    } catch {
      // log table missing when sync is disabled
    }
    return { ...this.status };
  }

  /**
   * Installs change tracking, restores from Postgres when the local copy is empty, starts syncing.
   * `together`: this server's id, when several run at once.
   */
  async start(connectionString: string | undefined, together: string | null = null): Promise<void> {
    if (!connectionString?.trim()) {
      return;
    }
    this.status.enabled = true;
    this.discoverTables();
    this.installTriggers();
    this.together = together;
    // Two copies that each believe to be the right one cannot follow each other.
    if (together && this.localRowCount()) throw new Error('A server that runs together with others must start without saved data of its own: everything is in the cloud database. Empty its data folder.');

    this.pool = this.options.createPool
      ? this.options.createPool(connectionString.trim())
      : new pg.Pool({
          connectionString: connectionString.trim(),
          max: together ? 6 : 3,
          idleTimeoutMillis: 30_000,
          connectionTimeoutMillis: 6_000,
          // Supabase requires TLS; its pooler certificate chain isn't in Node's default store
          ssl: /localhost|127\.0\.0\.1/.test(connectionString) ? undefined : { rejectUnauthorized: false },
        });
    this.pool.on('error', (err) => this.recordError('pool', err));

    // Retry briefly (a cold database can take a moment), but never hold startup for more than
    // ~20s: the platform's health check needs the server listening.
    const startedEmpty = this.localRowCount() === 0;
    const deadline = Date.now() + (this.options.startupBudgetMs ?? STARTUP_BUDGET_MS);
    let lastErr: unknown = null;
    for (let attempt = 1; ; attempt++) {
      try {
        await this.ensureRemoteSchema();
        await this.reconcileOnBoot();
        this.status.connected = true;
        lastErr = null;
        break;
      } catch (err) {
        lastErr = err;
        const remaining = deadline - Date.now();
        if (remaining <= 0) break;
        await new Promise((r) => setTimeout(r, Math.min(1500 * attempt, remaining)));
      }
    }
    if (lastErr) {
      this.recordError('startup', lastErr);
      this.status.restorePending = startedEmpty;
      console.error(
        startedEmpty
          ? '[cloud-sync] Could not reach the cloud database at startup, so the saved data is not here yet. Retrying; nothing is uploaded until it is restored.'
          : '[cloud-sync] Could not reach the cloud database at startup. Local changes are queued and will upload once it is reachable.'
      );
      this.scheduleReconcile(startedEmpty);
    } else if (together) {
      this.scheduleFollow();
    } else if (startedEmpty) {
      this.scheduleCatchUp(Date.now() + CATCH_UP_MS);
    }

    this.timer = setInterval(() => void this.pushOnce(), together ? Math.min(PUSH_INTERVAL_MS, 500) : PUSH_INTERVAL_MS);
    this.timer.unref();
  }

  /** Uploads everything still pending (used on shutdown). */
  async flush(timeoutMs = 8000): Promise<void> {
    if (!this.pool || this.status.restorePending) return;
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      await this.pushOnce();
      if (this.getStatus().pendingChanges === 0) return;
      if (this.status.lastError && !this.status.connected) return;
    }
  }

  /**
   * Resolves once everything written so far is in the cloud copy too (at once when there is none).
   * It waits for the regular upload rather than forcing one. False: the server is stopping, or
   * `limitMs` passed (the cloud is slow or away).
   */
  whenUploaded(limitMs?: number): Promise<boolean> {
    if (!this.status.enabled) return Promise.resolve(true);
    if (this.stopped) return Promise.resolve(false);
    const target = this.newestChange();
    if (!target) return Promise.resolve(true);
    // The next request may be another server's: nobody is told before it can see this.
    if (this.together && limitMs !== undefined) limitMs = Math.max(limitMs, SEEN_WITHIN_MS);
    return new Promise((resolve) => {
      const waiter = { target, resolve };
      this.uploadWaiters.push(waiter);
      if (this.together) void this.pushFor(waiter);
      if (limitMs === undefined) return;
      const late = setTimeout(() => {
        this.uploadWaiters = this.uploadWaiters.filter((w) => w !== waiter);
        resolve(false);
      }, limitMs);
      waiter.resolve = (uploaded) => {
        clearTimeout(late);
        resolve(uploaded);
      };
    });
  }

  /**
   * Call before changing one saved row. Just after a deploy the server we replaced may have saved it
   * later than our restore, and writing over it would undo what that server confirmed. After that it
   * costs nothing.
   */
  async latest(table: string, ...pk: SqlValue[]): Promise<void> {
    if (this.together) return this.fresh();
    if (!this.pool || this.status.restorePending || Date.now() > this.takingOverUntil) return;
    const key = JSON.stringify(pk);
    if (this.ownRows.has(rowKey(table, key)) || this.changedHere(table, key)) return;
    try {
      const { rows } = await this.pool.query<RemoteRow>(`SELECT tbl, pk, data FROM ${REMOTE_TABLE} WHERE tbl = $1 AND pk = $2`, [table, key]);
      this.take(rows);
    } catch (err) {
      this.recordError('latest', err); // the regular catch-up comes a second later
    }
  }

  /** The server we replaced may still be running, or its last rows on their way. */
  takingOver(): boolean {
    return Boolean(this.pool) && Date.now() <= this.takingOverUntil;
  }

  /** For what is too large to be copied here: asked of the cloud database itself. */
  get direct(): (<T>(sql: string, params: unknown[]) => Promise<T[]>) | null {
    if (!this.status.enabled) return null;
    return async <T>(sql: string, params: unknown[]) => {
      if (!this.pool) throw new Error('The cloud database is not connected.');
      return (await this.pool.query(sql, params)).rows as T[];
    };
  }

  private newestChange(): number {
    const row = this.db.prepare(`SELECT MAX(id) AS id FROM ${LOG_TABLE}`).get() as { id: number | null } | undefined;
    return Number(row?.id || 0);
  }

  private settleUploads(uploadedTo: number): void {
    const done = this.uploadWaiters.filter((w) => w.target <= uploadedTo);
    if (!done.length) return;
    this.uploadWaiters = this.uploadWaiters.filter((w) => w.target > uploadedTo);
    for (const w of done) w.resolve(true);
  }

  async stop(): Promise<void> {
    this.stopped = true;
    for (const w of this.uploadWaiters.splice(0)) w.resolve(false);
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (this.followUp) clearTimeout(this.followUp);
    this.followUp = null;
    if (this.pool) {
      await this.pool.end().catch(() => {});
      this.pool = null;
    }
  }

  // ---------------------------------------------------------------------------

  private discoverTables(): void {
    const tables = this.db
      .prepare(
        `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT IN ('${LOG_TABLE}', '${LOCAL_PHOTOS}')`
      )
      .all() as Array<{ name: string }>;
    this.tables.clear();
    for (const { name } of tables) {
      const cols = this.db.prepare(`PRAGMA table_info(${quoteIdent(name)})`).all() as Array<{
        name: string;
        pk: number;
      }>;
      const pkColumns = cols
        .filter((c) => c.pk > 0)
        .sort((a, b) => a.pk - b.pk)
        .map((c) => c.name);
      if (pkColumns.length === 0) continue; // every LuminaBoard table has a primary key
      this.tables.set(name, { name, columns: cols.map((c) => c.name), pkColumns });
    }
  }

  private installTriggers(): void {
    this.db.exec(
      `CREATE TABLE IF NOT EXISTS ${LOG_TABLE} (id INTEGER PRIMARY KEY AUTOINCREMENT, tbl TEXT NOT NULL, pk TEXT NOT NULL)`
    );
    for (const t of this.tables.values()) {
      const pkExpr = (prefix: 'NEW' | 'OLD') =>
        `json_array(${t.pkColumns.map((c) => `${prefix}.${quoteIdent(c)}`).join(', ')})`;
      const tbl = t.name.replace(/'/g, "''");
      const q = quoteIdent(t.name);
      this.db.exec(`
        CREATE TRIGGER IF NOT EXISTS ${quoteIdent(`_sync_${t.name}_ins`)} AFTER INSERT ON ${q}
        BEGIN INSERT INTO ${LOG_TABLE} (tbl, pk) VALUES ('${tbl}', ${pkExpr('NEW')}); END;
        CREATE TRIGGER IF NOT EXISTS ${quoteIdent(`_sync_${t.name}_upd`)} AFTER UPDATE ON ${q}
        BEGIN
          INSERT INTO ${LOG_TABLE} (tbl, pk) VALUES ('${tbl}', ${pkExpr('NEW')});
          INSERT INTO ${LOG_TABLE} (tbl, pk) SELECT '${tbl}', ${pkExpr('OLD')} WHERE ${pkExpr('OLD')} <> ${pkExpr('NEW')};
        END;
        CREATE TRIGGER IF NOT EXISTS ${quoteIdent(`_sync_${t.name}_del`)} AFTER DELETE ON ${q}
        BEGIN INSERT INTO ${LOG_TABLE} (tbl, pk) VALUES ('${tbl}', ${pkExpr('OLD')}); END;
      `);
    }
  }

  private async ensureRemoteSchema(): Promise<void> {
    const client = await this.pool!.connect();
    try {
      await client.query(`CREATE SCHEMA IF NOT EXISTS ${REMOTE_SCHEMA}`);
      await client.query(`
        CREATE TABLE IF NOT EXISTS ${REMOTE_TABLE} (
          tbl text NOT NULL,
          pk text NOT NULL,
          data bytea NOT NULL,
          updated_at timestamptz NOT NULL DEFAULT now(),
          PRIMARY KEY (tbl, pk)
        )`);
      // Defense in depth: the schema isn't exposed by Supabase's Data API, and RLS with no
      // policies blocks the anon/authenticated roles even if it ever were.
      await client.query(`ALTER TABLE ${REMOTE_TABLE} ENABLE ROW LEVEL SECURITY`);
      if (this.together) {
        await client.query(`CREATE TABLE IF NOT EXISTS ${REMOTE_OWNERS} (key text PRIMARY KEY, server text NOT NULL, until timestamptz NOT NULL)`);
        await client.query(`CREATE INDEX IF NOT EXISTS sync_rows_updated ON ${REMOTE_TABLE} (updated_at)`);
        await client.query(`CREATE TABLE IF NOT EXISTS ${REMOTE_GONE} (tbl text NOT NULL, pk text NOT NULL, at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (tbl, pk))`);
        await client.query(`CREATE INDEX IF NOT EXISTS sync_gone_at ON ${REMOTE_GONE} (at)`);
        await client.query(`ALTER TABLE ${REMOTE_GONE} ENABLE ROW LEVEL SECURITY`);
        await client.query(`DELETE FROM ${REMOTE_GONE} WHERE at < now() - interval '7 days'`);
      }
    } finally {
      client.release();
    }
  }

  private localRowCount(): number {
    let total = 0;
    for (const t of this.tables.values()) {
      const row = this.db.prepare(`SELECT COUNT(*) AS cnt FROM ${quoteIdent(t.name)}`).get() as { cnt: number };
      total += Number(row.cnt);
    }
    return total;
  }

  private async reconcileOnBoot(): Promise<void> {
    // Taken before reading, so a row saved while we read is picked up by the catch-up.
    this.seenUntil = await this.remoteClock();
    const localRows = this.localRowCount();
    const { rows: countRows } = await this.pool!.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM ${REMOTE_TABLE}`
    );
    const remoteRows = Number(countRows[0]?.cnt || 0);

    if (localRows === 0 && remoteRows > 0) {
      await this.hydrateFromRemote();
    } else if (localRows > 0 && remoteRows === 0) {
      // First connection of an existing install: upload everything
      this.markAllRowsDirty();
      console.log(`[cloud-sync] Uploading ${localRows} existing local row(s) to the cloud database.`);
    }
    // Both populated: a persistent local disk is authoritative; normal syncing continues.
  }

  private async hydrateFromRemote(): Promise<void> {
    let restored = 0;
    let lastKey: { tbl: string; pk: string } | null = null;
    this.db.exec('BEGIN');
    try {
      for (;;) {
        const params: string[] = lastKey ? [lastKey.tbl, lastKey.pk] : [];
        const result: pg.QueryResult<{ tbl: string; pk: string; data: Buffer }> = await this.pool!.query(
          `SELECT tbl, pk, data FROM ${REMOTE_TABLE}
           ${lastKey ? 'WHERE (tbl, pk) > ($1, $2)' : ''}
           ORDER BY tbl, pk LIMIT 200`,
          params
        );
        const rows = result.rows;
        if (rows.length === 0) break;
        for (const r of rows) {
          if (this.writeLocalRow(r)) restored += 1;
        }
        const last: { tbl: string; pk: string } = rows[rows.length - 1];
        lastKey = { tbl: last.tbl, pk: last.pk };
      }
      // Restored rows are already in the cloud: don't upload them again
      this.db.exec(`DELETE FROM ${LOG_TABLE}`);
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
    this.status.hydratedRows = restored;
    console.log(`[cloud-sync] Restored ${restored} row(s) from the cloud database.`);
  }

  /** Writes one cloud row into SQLite. False when this version has no such table. */
  private writeLocalRow(r: RemoteRow): boolean {
    const table = this.tables.get(r.tbl);
    if (!table) return false; // table no longer exists locally
    const row = decodeRow(r.data);
    const cols = table.columns.filter((c) => c in row);
    if (cols.length === 0) return false;
    this.db
      .prepare(
        `INSERT OR REPLACE INTO ${quoteIdent(table.name)} (${cols.map(quoteIdent).join(', ')})
         VALUES (${cols.map(() => '?').join(', ')})`
      )
      .run(...cols.map((c) => row[c] as SqlValue));
    return true;
  }

  private async remoteClock(): Promise<string | null> {
    const { rows } = await this.pool!.query<{ now: string }>('SELECT now()::text AS now');
    return rows[0]?.now ?? null;
  }

  /** Keeps trying the first exchange with the cloud when it failed at startup. */
  private scheduleReconcile(startedEmpty: boolean): void {
    if (this.stopped) return;
    this.followUp = setTimeout(() => {
      void (async () => {
        try {
          await this.ensureRemoteSchema();
          if (startedEmpty) {
            this.seenUntil = await this.remoteClock();
            const count = await this.pullRows(null);
            this.status.hydratedRows += count;
            this.status.restorePending = false;
            console.log(`[cloud-sync] Restored ${count} row(s) from the cloud database after a late connection.`);
          } else {
            await this.reconcileOnBoot();
          }
          this.status.connected = true;
          this.status.lastError = null;
          if (this.together) this.scheduleFollow();
          else if (startedEmpty) this.scheduleCatchUp(Date.now() + CATCH_UP_MS);
        } catch (err) {
          this.recordError('startup', err);
          this.scheduleReconcile(startedEmpty);
        }
      })();
    }, this.options.restoreRetryMs ?? RESTORE_RETRY_MS);
    this.followUp.unref();
  }

  /* ---------- Several servers ---------- */

  private scheduleFollow(): void {
    if (this.stopped) return;
    this.followUp = setTimeout(() => void this.fresh().finally(() => this.scheduleFollow()), this.options.followMs ?? FOLLOW_EVERY_MS);
    this.followUp.unref();
  }

  /**
   * Several servers: after this, everything that the others had uploaded before it was called is here.
   * Whoever asks while one is running shares the next. When the cloud is away we go on with what we have.
   */
  async fresh(): Promise<void> {
    if (!this.together || this.status.restorePending || Date.now() < this.awayUntil) return;
    const pulled = this.pull().catch((err) => {
      this.awayUntil = Date.now() + 1500;
      this.recordError('follow', err);
    });
    let late: NodeJS.Timeout | undefined;
    await Promise.race([pulled, new Promise((go) => { late = setTimeout(go, FRESH_WITHIN_MS); })]);
    clearTimeout(late);
  }

  private pull(): Promise<void> {
    this.nextPull ??= (this.pulling ?? Promise.resolve()).catch(() => {}).then(() => {
      this.nextPull = null;
      this.pulling = this.follow().finally(() => {
        this.pulling = null;
      });
      return this.pulling;
    });
    return this.nextPull;
  }

  /** Several servers: the classroom as the server that had it left it. Throws when that cannot be known. */
  async takeRoom(code: string): Promise<void> {
    if (!this.together) return;
    await this.pull();
    const pk = JSON.stringify([code]);
    if (this.behind.has(rowKey(ROOMS, pk))) await this.read([{ tbl: ROOMS, pk }]);
  }
  /** Like `fresh`, for who must not go on without it. */
  async caughtUp(): Promise<void> {
    if (this.together) await this.pull();
  }

  /** Several servers: also the classrooms that other servers have changed since we last read them. */
  async freshRooms(): Promise<void> {
    if (!this.together) return;
    await this.fresh();
    if (this.behind.size) await this.read([...this.behind.values()]).catch((err) => this.recordError('follow', err));
  }

  private async follow(): Promise<void> {
    if (!this.pool || !this.seenUntil || this.stopped) return;
    const { rows } = await this.pool.query<{ tbl: string; pk: string; at: string; gone: boolean }>(
      `SELECT tbl, pk, updated_at::text AS at, false AS gone FROM ${REMOTE_TABLE} WHERE updated_at >= $1::timestamptz - interval '${LOOK_BACK_S} seconds'
       UNION ALL SELECT tbl, pk, at::text AS at, true AS gone FROM ${REMOTE_GONE} WHERE at >= $1::timestamptz - interval '${LOOK_BACK_S} seconds'`,
      [this.seenUntil]
    );
    const inWindow = new Set<string>();
    const wanted: Array<{ tbl: string; pk: string; at: string }> = [];
    const gone: Array<{ tbl: string; pk: string }> = [];
    let newest = this.seenUntil;
    for (const r of rows) {
      const key = rowKey(r.tbl, r.pk);
      inWindow.add(key);
      if (r.at > newest) newest = r.at;
      if (this.known.get(key) === r.at) continue;
      this.known.set(key, r.at);
      if (r.tbl === ROOMS && this.keeps((JSON.parse(r.pk) as string[])[0])) continue;
      if (r.gone) {
        this.behind.delete(key);
        gone.push(r);
      } else if (r.tbl === ROOMS && this.has(r.tbl, r.pk)) this.behind.set(key, r);
      else wanted.push(r);
    }
    for (const key of this.known.keys()) if (!inWindow.has(key)) this.known.delete(key);
    try {
      if (wanted.length) await this.read(wanted);
    } catch (err) {
      for (const w of wanted) this.known.delete(rowKey(w.tbl, w.pk)); // read again next time
      throw err;
    }
    this.seenUntil = newest;
    this.forget(gone);
    if (Date.now() - this.followedRoomsAt > FOLLOW_ROOMS_EVERY_MS) {
      this.followedRoomsAt = Date.now();
      if (this.behind.size) await this.read([...this.behind.values()]);
    }
    this.status.connected = true;
  }

  private async read(rows: Array<{ tbl: string; pk: string }>): Promise<void> {
    for (let i = 0; i < rows.length; i += 100) {
      const part = rows.slice(i, i + 100);
      const had = part.map((r) => this.behind.get(rowKey(r.tbl, r.pk)));
      const knew = new Map(part.map((r) => [rowKey(r.tbl, r.pk), this.known.get(rowKey(r.tbl, r.pk))]));
      const got = await this.pool!.query<RemoteRow>(
        `SELECT r.tbl, r.pk, r.data FROM ${REMOTE_TABLE} r JOIN unnest($1::text[], $2::text[]) AS w(tbl, pk) ON r.tbl = w.tbl AND r.pk = w.pk`,
        [part.map((r) => r.tbl), part.map((r) => r.pk)]
      );
      // Uploaded from here while we read: what we read is older than ours.
      this.take(got.rows.filter((r) => this.known.get(rowKey(r.tbl, r.pk)) === knew.get(rowKey(r.tbl, r.pk))));
      // Changed once more while we read it: it stays behind.
      part.forEach((r, j) => {
        const key = rowKey(r.tbl, r.pk);
        if (this.behind.get(key) === had[j]) this.behind.delete(key);
      });
    }
  }

  private has(tbl: string, pk: string): boolean {
    const table = this.tables.get(tbl);
    return Boolean(table && this.readRow(table, pk));
  }

  /** Deleted by another server. */
  private forget(rows: Array<{ tbl: string; pk: string }>): void {
    const gone: RestoredRow[] = [];
    for (const r of rows) {
      const table = this.tables.get(r.tbl);
      if (!table || this.changedHere(r.tbl, r.pk) || !this.has(r.tbl, r.pk)) continue;
      const pk = JSON.parse(r.pk) as SqlValue[];
      const before = this.newestChange();
      this.db.prepare(`DELETE FROM ${quoteIdent(table.name)} WHERE ${table.pkColumns.map((c) => `${quoteIdent(c)} IS ?`).join(' AND ')}`).run(...pk);
      this.db.prepare(`DELETE FROM ${LOG_TABLE} WHERE id > ?`).run(before);
      gone.push({ table: r.tbl, pk, gone: true });
    }
    this.tell(gone);
  }

  private tell(rows: RestoredRow[]): void {
    if (!rows.length) return;
    for (const fn of this.restoredListeners) {
      try {
        fn(rows);
      } catch (err) {
        console.error('[cloud-sync] A restore listener failed:', err);
      }
    }
  }

  /** Uploads until this waiter has its answer, or an upload fails (the regular one goes on trying). */
  private async pushFor(waiter: { target: number }): Promise<void> {
    for (let i = 0; i < 10 && this.uploadWaiters.some((w) => w.target <= waiter.target); i++) {
      await this.pushOnce();
      if (this.status.lastError?.startsWith('push') || this.status.lastError?.startsWith('connect')) return;
    }
  }

  /** Classrooms among these that another server has now. The answer holds until this transaction ends. */
  private async takenByOthers(client: pg.PoolClient, rows: Array<{ tbl: string; pk: string }>): Promise<Set<string>> {
    const rooms = new Map(rows.filter((r) => r.tbl === ROOMS).map((r) => [`room:${(JSON.parse(r.pk) as string[])[0]}`, rowKey(r.tbl, r.pk)]));
    if (!rooms.size) return new Set();
    // Ours are locked too: whoever wants to take one over waits for this and then reads it.
    const { rows: owners } = await client.query<{ key: string; server: string; live: boolean }>(`SELECT key, server, until > now() AS live FROM ${REMOTE_OWNERS} WHERE key = ANY($1::text[]) ORDER BY key FOR SHARE`, [[...rooms.keys()]]);
    return new Set(owners.filter((o) => o.live && o.server !== this.together).map((o) => rooms.get(o.key)!));
  }

  private scheduleCatchUp(until: number): void {
    this.takingOverUntil = until;
    if (this.stopped || Date.now() > until) return;
    this.followUp = setTimeout(() => {
      void this.catchUp()
        .catch((err) => this.recordError('catch-up', err))
        .finally(() => this.scheduleCatchUp(until));
    }, CATCH_UP_INTERVAL_MS);
    this.followUp.unref();
  }

  /** Takes rows the server we replaced saved after our restore. Returns how many. */
  async catchUp(): Promise<number> {
    if (!this.pool || !this.seenUntil) return 0;
    const count = await this.pullRows(this.seenUntil);
    if (count) console.log(`[cloud-sync] Took ${count} row(s) saved by the previous server.`);
    return count;
  }

  /**
   * Reads cloud rows (all, or those saved since a moment) and writes the ones this server has not
   * changed itself. Everything is read first: the app is running, so no SQLite transaction may
   * stay open while we wait for the network.
   */
  private async pullRows(since: string | null): Promise<number> {
    const fetched: RemoteRow[] = [];
    let newest: string | null = null;
    let lastKey: { tbl: string; pk: string } | null = null;
    for (;;) {
      const params: string[] = [];
      const where: string[] = [];
      if (since) {
        params.push(since);
        where.push(`updated_at >= $${params.length}::timestamptz - interval '${LOOK_BACK_S} seconds'`);
      }
      if (lastKey) {
        params.push(lastKey.tbl, lastKey.pk);
        where.push(`(tbl, pk) > ($${params.length - 1}, $${params.length})`);
      }
      const result: pg.QueryResult<RemoteRow & { at: string }> = await this.pool!.query(
        `SELECT tbl, pk, data, updated_at::text AS at FROM ${REMOTE_TABLE}
         ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
         ORDER BY tbl, pk LIMIT 200`,
        params
      );
      for (const r of result.rows) {
        fetched.push({ tbl: r.tbl, pk: r.pk, data: r.data });
        if (!newest || r.at > newest) newest = r.at;
      }
      if (result.rows.length < 200) break;
      const last: { tbl: string; pk: string } = result.rows[result.rows.length - 1];
      lastKey = { tbl: last.tbl, pk: last.pk };
    }
    if (since && newest && newest > this.seenUntil!) this.seenUntil = newest;
    return this.take(fetched);
  }

  /** Changed on this server and not uploaded yet. */
  private changedHere(tbl: string, pk: string): boolean {
    return Boolean(this.db.prepare(`SELECT 1 FROM ${LOG_TABLE} WHERE tbl = ? AND pk = ? LIMIT 1`).get(tbl, pk));
  }

  /** Writes cloud rows here, except those this server has changed itself. Returns how many. */
  private take(fetched: RemoteRow[]): number {
    // The look-back returns rows we already have: only different ones count.
    const fresh = fetched.filter((r) => (this.together || !this.ownRows.has(rowKey(r.tbl, r.pk))) && this.differsFromLocal(r));
    if (!fresh.length) return 0;

    const restored: RestoredRow[] = [];
    this.db.exec('BEGIN');
    try {
      const before = Number((this.db.prepare(`SELECT COALESCE(MAX(id), 0) AS id FROM ${LOG_TABLE}`).get() as { id: number }).id);
      for (const r of fresh) {
        if (this.changedHere(r.tbl, r.pk)) continue; // changed here meanwhile: ours is newer
        if (this.writeLocalRow(r)) restored.push({ table: r.tbl, pk: JSON.parse(r.pk) as SqlValue[] });
      }
      // These rows came from the cloud: don't upload them again.
      this.db.prepare(`DELETE FROM ${LOG_TABLE} WHERE id > ?`).run(before);
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
    this.tell(restored);
    return restored.length;
  }

  private differsFromLocal(r: RemoteRow): boolean {
    const table = this.tables.get(r.tbl);
    if (!table) return false;
    const local = this.readRow(table, r.pk);
    if (!local) return true;
    const remote = decodeRow(r.data);
    return table.columns.some((c) => c in remote && JSON.stringify(remote[c]) !== JSON.stringify(local[c]));
  }

  private markAllRowsDirty(): void {
    for (const t of this.tables.values()) {
      const pkExpr = `json_array(${t.pkColumns.map(quoteIdent).join(', ')})`;
      this.db.exec(
        `INSERT INTO ${LOG_TABLE} (tbl, pk) SELECT '${t.name.replace(/'/g, "''")}', ${pkExpr} FROM ${quoteIdent(t.name)}`
      );
    }
  }

  private readRow(table: TableInfo, pkJson: string): SqlRow | undefined {
    let pkValues: SqlValue[];
    try {
      pkValues = JSON.parse(pkJson) as SqlValue[];
    } catch {
      return undefined;
    }
    const where = table.pkColumns.map((c) => `${quoteIdent(c)} IS ?`).join(' AND ');
    return this.db.prepare(`SELECT * FROM ${quoteIdent(table.name)} WHERE ${where}`).get(...pkValues) as
      | SqlRow
      | undefined;
  }

  private pushOnce(): Promise<void> {
    // Nothing goes up before an owed restore: this copy is not the real one yet.
    if (!this.pool || this.status.restorePending) return Promise.resolve();
    if (this.pushing) return this.pushing;
    this.pushing = this.doPush().finally(() => {
      this.pushing = null;
    });
    return this.pushing;
  }

  private async doPush(): Promise<void> {
    const entries = this.db
      .prepare(`SELECT id, tbl, pk FROM ${LOG_TABLE} ORDER BY id LIMIT ${PUSH_BATCH}`)
      .all() as Array<{ id: number; tbl: string; pk: string }>;
    if (entries.length === 0) return;
    const maxId = Number(entries[entries.length - 1].id);

    // Coalesce repeated edits of the same row; read the row's latest state now
    const unique = new Map<string, { tbl: string; pk: string }>();
    for (const e of entries) unique.set(rowKey(e.tbl, e.pk), { tbl: e.tbl, pk: e.pk });
    let upserts: Array<{ tbl: string; pk: string; data: Buffer }> = [];
    let deletes: Array<{ tbl: string; pk: string }> = [];
    for (const { tbl, pk } of unique.values()) {
      const table = this.tables.get(tbl);
      if (!table) continue;
      const row = this.readRow(table, pk);
      if (row) upserts.push({ tbl, pk, data: encodeRow(row) });
      else deletes.push({ tbl, pk });
    }

    const client = await this.pool!.connect().catch((err) => {
      this.recordError('connect', err);
      return null;
    });
    if (!client) return;
    try {
      await client.query('BEGIN');
      let refused = new Set<string>();
      let at = '';
      if (this.together) {
        refused = await this.takenByOthers(client, [...unique.values()]);
        upserts = upserts.filter((u) => !refused.has(rowKey(u.tbl, u.pk)));
        deletes = deletes.filter((d) => !refused.has(rowKey(d.tbl, d.pk)));
        at = (await client.query<{ now: string }>('SELECT now()::text AS now')).rows[0].now;
        const back = [upserts.map((u) => u.tbl), upserts.map((u) => u.pk)];
        if (upserts.length) await client.query(`DELETE FROM ${REMOTE_GONE} g USING unnest($1::text[], $2::text[]) AS w(tbl, pk) WHERE g.tbl = w.tbl AND g.pk = w.pk`, back);
        const out = [deletes.map((d) => d.tbl), deletes.map((d) => d.pk)];
        if (deletes.length) await client.query(`INSERT INTO ${REMOTE_GONE} (tbl, pk, at) SELECT w.tbl, w.pk, now() FROM unnest($1::text[], $2::text[]) AS w(tbl, pk) ON CONFLICT (tbl, pk) DO UPDATE SET at = now()`, out);
      }
      for (let i = 0; i < upserts.length; i += 100) {
        const chunk = upserts.slice(i, i + 100);
        const values: unknown[] = [];
        const tuples = chunk.map((u, j) => {
          values.push(u.tbl, u.pk, u.data);
          return `($${j * 3 + 1}, $${j * 3 + 2}, $${j * 3 + 3}, now())`;
        });
        await client.query(
          `INSERT INTO ${REMOTE_TABLE} (tbl, pk, data, updated_at) VALUES ${tuples.join(', ')}
           ON CONFLICT (tbl, pk) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
          values
        );
      }
      for (const d of deletes) {
        await client.query(`DELETE FROM ${REMOTE_TABLE} WHERE tbl = $1 AND pk = $2`, [d.tbl, d.pk]);
      }
      await client.query('COMMIT');
      if (this.together) {
        for (const r of [...upserts, ...deletes]) {
          this.known.set(rowKey(r.tbl, r.pk), at);
          this.behind.delete(rowKey(r.tbl, r.pk));
        }
        for (const key of refused) {
          const [tbl, pk] = key.split('\u0000');
          console.warn(`[cloud-sync] ${pk} belongs to another server now: what was changed here is not saved.`);
          this.behind.set(key, { tbl, pk, at: '' });
          this.onTaken((JSON.parse(pk) as string[])[0]); // before anybody is told that it is saved
        }
      } else for (const key of unique.keys()) this.ownRows.add(key);
      this.db.prepare(`DELETE FROM ${LOG_TABLE} WHERE id <= ?`).run(maxId);
      this.settleUploads(maxId);
      this.status.connected = true;
      this.status.lastPushAt = Date.now();
      this.status.lastError = null;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      this.recordError('push', err);
    } finally {
      client.release();
    }
  }

  private recordError(stage: string, err: unknown): void {
    const message = err instanceof Error ? err.message : String(err);
    this.status.lastError = `${stage}: ${message}`;
    if (stage !== 'pool') this.status.connected = false;
    // Avoid flooding logs while the database is unreachable
    if (Date.now() - this.lastErrorLoggedAt > 60_000) {
      this.lastErrorLoggedAt = Date.now();
      console.error(`[cloud-sync] ${stage} failed: ${message}`);
    }
  }
}
