/**
 * How many requests somebody has made lately, counted once for all servers (server/together.ts).
 *
 * One statement in Postgres adds and answers, so two servers cannot both see the last free place. When the
 * database is slow or away, the caller goes on with this server's own count: a limit then is wider, never gone.
 * Who it is about is written as a keyed hash: no address and no account id is kept there.
 */
import crypto from 'node:crypto';
import type { Direct } from './photos';

const COUNTS = 'lumina.request_counts';
const PATIENCE = 400, PAUSE = 5000, SWEEP = 60_000;
export interface Hit { allowed: boolean; remaining: number; resetAt: number }

export class SharedCounts {
  private ready: Promise<unknown> | null = null;
  private restUntil = 0;
  private swept = Date.now();
  constructor(private readonly ask: Direct, private readonly secret: () => string, private readonly patience = PATIENCE) {}

  private name(key: string): string {
    return crypto.createHmac('sha256', this.secret()).update(key).digest('base64url');
  }
  private prepare(): Promise<unknown> {
    const make = async () => {
      await this.ask(`CREATE UNLOGGED TABLE IF NOT EXISTS ${COUNTS} (key text PRIMARY KEY, n integer NOT NULL, until timestamptz NOT NULL)`, []);
      await this.ask(`ALTER TABLE ${COUNTS} ENABLE ROW LEVEL SECURITY`, []);
    };
    // Servers that start together: Postgres refuses one of two that make the same table at once. By then it is there.
    this.ready ??= make().catch(make).catch((err: unknown) => {
      this.ready = null; // asked again next time
      throw err;
    });
    return this.ready;
  }
  /** Null: not answered in time. For a while nobody is made to wait for it again. */
  private async inTime<T>(work: () => Promise<T>): Promise<T | null> {
    if (Date.now() < this.restUntil || !this.secret()) return null;
    let timer: NodeJS.Timeout | undefined;
    try {
      return await Promise.race([
        this.prepare().then(work),
        new Promise<never>((_, no) => { timer = setTimeout(() => no(new DOMException('no answer in time', 'TimeoutError')), this.patience); }),
      ]);
    } catch (err) {
      this.restUntil = Date.now() + PAUSE;
      console.warn('[limits] each server counts on its own for a while:', err instanceof Error ? err.message : err);
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  /** One more request in this window. */
  async take(key: string, limit: number, windowMs: number): Promise<Hit | null> {
    const hit = await this.inTime(async () => {
      const [r] = await this.ask<{ n: number; ms: number }>(
        `INSERT INTO ${COUNTS} AS c (key, n, until) VALUES ($1, 1, now() + $2::int * interval '1 millisecond')
         ON CONFLICT (key) DO UPDATE SET n = CASE WHEN c.until <= now() THEN 1 ELSE least(c.n, $3::int) + 1 END, until = CASE WHEN c.until <= now() THEN excluded.until ELSE c.until END
         RETURNING n, (extract(epoch FROM until - now()) * 1000)::int AS ms`,
        [this.name(key), windowMs, limit]
      );
      return { allowed: r.n <= limit, remaining: Math.max(0, limit - r.n), resetAt: Date.now() + r.ms };
    });
    if (hit && Date.now() - this.swept > SWEEP) {
      this.swept = Date.now();
      void this.ask(`DELETE FROM ${COUNTS} WHERE until <= now()`, []).catch(() => {});
    }
    return hit;
  }
  /** How many there have been, without adding one. */
  async seen(key: string): Promise<number | null> {
    return this.inTime(async () => (await this.ask<{ n: number }>(`SELECT n FROM ${COUNTS} WHERE key = $1 AND until > now()`, [this.name(key)]))[0]?.n ?? 0);
  }
}
