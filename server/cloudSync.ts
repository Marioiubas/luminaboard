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
}

export interface CloudSyncOptions {
  /** Replaces the Postgres pool (tests). */
  createPool?: (connectionString: string) => pg.Pool;
  startupBudgetMs?: number;
  restoreRetryMs?: number;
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

  /** Installs change tracking, restores from Postgres when the local copy is empty, starts syncing. */
  async start(connectionString: string | undefined): Promise<void> {
    if (!connectionString?.trim()) {
      return;
    }
    this.status.enabled = true;
    this.discoverTables();
    this.installTriggers();

    this.pool = this.options.createPool
      ? this.options.createPool(connectionString.trim())
      : new pg.Pool({
          connectionString: connectionString.trim(),
          max: 3,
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
    } else if (startedEmpty) {
      this.scheduleCatchUp(Date.now() + CATCH_UP_MS);
    }

    this.timer = setInterval(() => void this.pushOnce(), PUSH_INTERVAL_MS);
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
    return new Promise((resolve) => {
      const waiter = { target, resolve };
      this.uploadWaiters.push(waiter);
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
          if (startedEmpty) this.scheduleCatchUp(Date.now() + CATCH_UP_MS);
        } catch (err) {
          this.recordError('startup', err);
          this.scheduleReconcile(startedEmpty);
        }
      })();
    }, this.options.restoreRetryMs ?? RESTORE_RETRY_MS);
    this.followUp.unref();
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
        // A row's time is when its upload began, so look back far enough for one that was still running.
        where.push(`updated_at >= $${params.length}::timestamptz - interval '30 seconds'`);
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
    const fresh = fetched.filter((r) => !this.ownRows.has(rowKey(r.tbl, r.pk)) && this.differsFromLocal(r));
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
    if (restored.length) {
      for (const fn of this.restoredListeners) {
        try {
          fn(restored);
        } catch (err) {
          console.error('[cloud-sync] A restore listener failed:', err);
        }
      }
    }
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
    const upserts: Array<{ tbl: string; pk: string; data: Buffer }> = [];
    const deletes: Array<{ tbl: string; pk: string }> = [];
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
      for (const key of unique.keys()) this.ownRows.add(key);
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
