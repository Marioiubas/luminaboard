/** Where class papers may be kept: the app's own file, and a real Postgres when there is one on this machine. */
import { createRequire } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import { after } from 'node:test';
import pg from 'pg';
import { CloudTables, LocalTables, type ExamTables } from '../server/exam/classTables';
import type { Direct } from '../server/photos';

export const local = (): ExamTables => new LocalTables(new DatabaseSync(':memory:'));

const { postgres, cleanUp } = createRequire(import.meta.url)('../e2e/lib.cjs') as { cleanUp: () => Promise<void>; postgres: (port: number) => Promise<{ url: string; stop?: () => void; start?: () => void } | null> };
export interface Cloud { ask: Direct; url: string; stop: () => void; start: () => void; server: (old?: LocalTables, patience?: number) => CloudTables }
/** Null: no Postgres here. Every `server()` has its own memory, as another machine would. */
export async function cloud(port: number): Promise<Cloud | null> {
  const db = await postgres(port).catch(() => null);
  if (!db?.stop || !db.start) {
    // Left out without a word, these checks would be missed by nobody.
    if (process.env.CI) throw new Error('These checks need Postgres.');
    return null;
  }
  const pool = new pg.Pool({ connectionString: db.url, max: 8 });
  pool.on('error', () => {});
  await pool.query('CREATE SCHEMA IF NOT EXISTS lumina');
  let on = true;
  const stop = () => { if (on) db.stop!(); on = false; };
  after(async () => { await pool.end().catch(() => {}); stop(); await cleanUp(); });
  const ask: Direct = async <T>(sql: string, params: unknown[]) => (await pool.query(sql, params)).rows as T[];
  return { ask, url: db.url, stop, start: () => { db.start!(); on = true; }, server: (old, patience) => new CloudTables(ask, patience, old) };
}
