/**
 * Photographs of written work. They do not go with the other tables, which are read whole into this
 * server at every start: a photograph is written straight to the cloud database and read from there
 * when somebody opens it. Without one (a school's own computer, tests) they are in a table here.
 */
import type { DatabaseSync } from 'node:sqlite';
import { LOCAL_PHOTOS, REMOTE_PHOTOS } from './cloudSync';

export interface PhotoStore {
  /** Resolves when it is safe. False: there is no room for more. */
  put(id: string, owner: string, data: Buffer): Promise<boolean>;
  get(id: string): Promise<Buffer | null>;
  drop(ids: string[]): Promise<void>;
  /** All of a class paper. */
  dropOwners(owners: string[]): Promise<void>;
  /** Those older than a moment. */
  sweep(before: number): Promise<number>;
}
export type Direct = <T>(sql: string, params: unknown[]) => Promise<T[]>;

/** The free database holds 500 MB in all, and the lessons come first. */
export const photoRoom = (): number => Math.max(1, Number(process.env.PHOTO_STORE_MB) || 200) * 1_000_000;

export class CloudPhotos implements PhotoStore {
  private ready: Promise<unknown> | null = null;
  private readonly table = REMOTE_PHOTOS;
  constructor(private readonly ask: Direct, private readonly room: () => number = photoRoom) {}

  private async query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
    this.ready ??= (async () => {
      await this.ask(`CREATE TABLE IF NOT EXISTS ${this.table} (id text PRIMARY KEY, owner text NOT NULL, size integer NOT NULL, at timestamptz NOT NULL DEFAULT now(), data bytea NOT NULL)`, []);
      await this.ask(`ALTER TABLE ${this.table} ENABLE ROW LEVEL SECURITY`, []);
      await this.ask(`CREATE INDEX IF NOT EXISTS photos_owner ON ${this.table} (owner)`, []);
    })();
    try {
      await this.ready;
    } catch (err) {
      this.ready = null; // asked again next time
      throw err;
    }
    return this.ask<T>(sql, params);
  }
  async put(id: string, owner: string, data: Buffer): Promise<boolean> {
    const rows = await this.query(`INSERT INTO ${this.table} (id, owner, size, data) SELECT $1, $2, $3, $4 WHERE (SELECT coalesce(sum(size), 0) FROM ${this.table}) + $3::int <= $5::bigint ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, size = EXCLUDED.size RETURNING id`, [id, owner, data.length, data, this.room()]);
    return rows.length > 0;
  }
  async get(id: string): Promise<Buffer | null> {
    return (await this.query<{ data: Buffer }>(`SELECT data FROM ${this.table} WHERE id = $1`, [id]))[0]?.data ?? null;
  }
  async drop(ids: string[]): Promise<void> {
    if (ids.length) await this.query(`DELETE FROM ${this.table} WHERE id = ANY($1::text[])`, [ids]);
  }
  async dropOwners(owners: string[]): Promise<void> {
    if (owners.length) await this.query(`DELETE FROM ${this.table} WHERE owner = ANY($1::text[])`, [owners]);
  }
  async sweep(before: number): Promise<number> {
    return (await this.query(`DELETE FROM ${this.table} WHERE at < $1 RETURNING id`, [new Date(before)])).length;
  }
}

export class LocalPhotos implements PhotoStore {
  constructor(private readonly db: DatabaseSync, private readonly now: () => number = Date.now, private readonly room: () => number = photoRoom) {
    db.exec(`CREATE TABLE IF NOT EXISTS ${LOCAL_PHOTOS} (id TEXT PRIMARY KEY, owner TEXT NOT NULL, size INTEGER NOT NULL, at INTEGER NOT NULL, data BLOB NOT NULL); CREATE INDEX IF NOT EXISTS idx_${LOCAL_PHOTOS}_owner ON ${LOCAL_PHOTOS}(owner);`);
  }
  async put(id: string, owner: string, data: Buffer): Promise<boolean> {
    const { n } = this.db.prepare(`SELECT coalesce(sum(size), 0) AS n FROM ${LOCAL_PHOTOS}`).get() as { n: number };
    if (Number(n) + data.length > this.room()) return false;
    this.db.prepare(`INSERT INTO ${LOCAL_PHOTOS} (id, owner, size, at, data) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, size = excluded.size`).run(id, owner, data.length, this.now(), data);
    return true;
  }
  async get(id: string): Promise<Buffer | null> {
    const r = this.db.prepare(`SELECT data FROM ${LOCAL_PHOTOS} WHERE id = ?`).get(id) as { data: Uint8Array } | undefined;
    return r ? Buffer.from(r.data) : null;
  }
  async drop(ids: string[]): Promise<void> {
    for (const id of ids) this.db.prepare(`DELETE FROM ${LOCAL_PHOTOS} WHERE id = ?`).run(id);
  }
  async dropOwners(owners: string[]): Promise<void> {
    for (const o of owners) this.db.prepare(`DELETE FROM ${LOCAL_PHOTOS} WHERE owner = ?`).run(o);
  }
  async sweep(before: number): Promise<number> {
    return Number(this.db.prepare(`DELETE FROM ${LOCAL_PHOTOS} WHERE at < ?`).run(before).changes);
  }
}
