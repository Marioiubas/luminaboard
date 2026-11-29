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
 *    is rebuilt from Postgres before the app starts serving.
 *
 * Without DATABASE_URL nothing changes: the app runs on local SQLite only.
 */
import type { DatabaseSync } from 'node:sqlite';
import zlib from 'node:zlib';
import pg from 'pg';

const REMOTE_SCHEMA = 'lumina';
const REMOTE_TABLE = `${REMOTE_SCHEMA}.sync_rows`;
const LOG_TABLE = '_sync_log';
const PUSH_INTERVAL_MS = Number(process.env.SYNC_INTERVAL_MS) || 2000;
const PUSH_BATCH = 400;
const STARTUP_BUDGET_MS = 20_000;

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
  hydratedRows: number;
  pendingChanges: number;
  lastPushAt: number | null;
  lastError: string | null;
}

function quoteIdent(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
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

export class CloudSync {
  private pool: pg.Pool | null = null;
  private tables = new Map<string, TableInfo>();
  private timer: NodeJS.Timeout | null = null;
  private pushing: Promise<void> | null = null;
  private status: CloudSyncStatus = {
    enabled: false,
    connected: false,
    hydratedRows: 0,
    pendingChanges: 0,
    lastPushAt: null,
    lastError: null,
  };
  private lastErrorLoggedAt = 0;

  constructor(private readonly db: DatabaseSync) {}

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

    this.pool = new pg.Pool({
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
    const deadline = Date.now() + STARTUP_BUDGET_MS;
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
      console.error(
        '[cloud-sync] Could not reach the cloud database at startup. Local changes are queued and will upload once it is reachable.'
      );
    }

    this.timer = setInterval(() => void this.pushOnce(), PUSH_INTERVAL_MS);
    this.timer.unref();
  }

  /** Uploads everything still pending (used on shutdown). */
  async flush(timeoutMs = 8000): Promise<void> {
    if (!this.pool) return;
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      await this.pushOnce();
      if (this.getStatus().pendingChanges === 0) return;
      if (this.status.lastError && !this.status.connected) return;
    }
  }

  async stop(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (this.pool) {
      await this.pool.end().catch(() => {});
      this.pool = null;
    }
  }

  // ---------------------------------------------------------------------------

  private discoverTables(): void {
    const tables = this.db
      .prepare(
        `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name <> '${LOG_TABLE}'`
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
          const table = this.tables.get(r.tbl);
          if (!table) continue; // table no longer exists locally
          const row = decodeRow(r.data);
          const cols = table.columns.filter((c) => c in row);
          if (cols.length === 0) continue;
          this.db
            .prepare(
              `INSERT OR REPLACE INTO ${quoteIdent(table.name)} (${cols.map(quoteIdent).join(', ')})
               VALUES (${cols.map(() => '?').join(', ')})`
            )
            .run(...cols.map((c) => row[c] as SqlValue));
          restored += 1;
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
    if (!this.pool) return Promise.resolve();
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
    for (const e of entries) unique.set(`${e.tbl}\u0000${e.pk}`, { tbl: e.tbl, pk: e.pk });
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
      this.db.prepare(`DELETE FROM ${LOG_TABLE} WHERE id <= ?`).run(maxId);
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
