/**
 * Several servers at once.
 *
 * Everything has one owner at a time: each classroom (`room:<code>`), and all that is not in a
 * classroom together (`home`: accounts, courses, homework, the school). Only the owner changes it,
 * so the rest of the app is written as if there were one server. Who the owner is stands in
 * Postgres, for ten seconds at a time (`lumina.owners`): it says so again and again, and when it
 * has stopped, the next server that is asked takes over with what is saved there.
 *
 * Whoever receives a request for something another server has passes it on (server/gateway.ts).
 * Class papers need none of this: they are written straight to Postgres by any server.
 *
 * A server that was away for a while and still believes to be the owner cannot do harm: a
 * classroom is only saved while `lumina.owners` names nobody else (CloudSync, takenByOthers).
 */
import crypto from 'node:crypto';
import type { Direct } from './photos';

const OWNERS = 'lumina.owners', SERVERS = 'lumina.servers', SECRET = 'lumina.servers_secret';
export const HOME = 'home';
export const roomKey = (code: string) => `room:${code}`;

export interface TogetherOptions {
  /** Where the other servers reach this one: host:port. */
  address: string;
  id?: string;
  leaseMs?: number;
  /** Before something becomes ours: read what its last owner saved. Throws when it cannot be read. */
  arrive: (key: string) => Promise<void>;
  /** Nobody changes it here any more. */
  close?: (key: string) => void;
  /** It is somebody else's now, and what was not saved is lost. */
  lost: (key: string) => void;
  /** Nobody is using it here at the moment. */
  idle?: (key: string) => boolean;
  /** Before it is given back: everything saved. */
  settle?: (key: string) => Promise<void>;
  idleMs?: number;
}

export class Together {
  readonly id: string;
  secret = '';
  private readonly held = new Map<string, number>();
  private readonly taking = new Map<string, Promise<boolean>>();
  /** Where things were a moment ago, so that not every request asks. */
  private readonly places = new Map<string, { address: string; at: number }>();
  private others: { list: Array<{ id: string; address: string }>; at: number } = { list: [], at: 0 };
  private timer: NodeJS.Timeout | null = null;
  private stopped = false;
  private readonly leaseMs: number;

  constructor(private readonly ask: Direct, private readonly o: TogetherOptions) {
    this.id = o.id ?? crypto.randomBytes(9).toString('base64url');
    this.leaseMs = o.leaseMs ?? 10_000;
  }
  private get lease(): string {
    return `interval '${Math.round(this.leaseMs)} milliseconds'`;
  }

  /** Before the copy of the saved data starts: it looks into `owners`. */
  async prepare(): Promise<void> {
    await this.ask('CREATE SCHEMA IF NOT EXISTS lumina', []);
    await this.ask(`CREATE TABLE IF NOT EXISTS ${OWNERS} (key text PRIMARY KEY, server text NOT NULL, until timestamptz NOT NULL)`, []);
    await this.ask(`CREATE TABLE IF NOT EXISTS ${SERVERS} (id text PRIMARY KEY, address text NOT NULL, seen_at timestamptz NOT NULL)`, []);
    await this.ask(`CREATE TABLE IF NOT EXISTS ${SECRET} (one boolean PRIMARY KEY, secret text NOT NULL)`, []);
    for (const t of [OWNERS, SERVERS, SECRET]) await this.ask(`ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY`, []);
    await this.ask(`INSERT INTO ${SECRET} (one, secret) VALUES (true, $1) ON CONFLICT DO NOTHING`, [crypto.randomBytes(32).toString('hex')]);
    this.secret = (await this.ask<{ secret: string }>(`SELECT secret FROM ${SECRET}`, []))[0].secret;
    await this.ask(`DELETE FROM ${SERVERS} WHERE seen_at < now() - interval '1 day'`, []);
    await this.ask(`DELETE FROM ${OWNERS} WHERE until < now() - interval '1 day'`, []);
  }
  /** From here on the others send us requests. */
  async start(): Promise<void> {
    await this.present();
    const again = () => {
      this.timer = setTimeout(() => {
        void this.renew().catch((err) => console.error('[together] not renewed:', err instanceof Error ? err.message : err)).finally(() => { if (!this.stopped) again(); });
      }, this.leaseMs / 4);
      this.timer.unref();
    };
    again();
  }
  private async present(): Promise<void> {
    await this.ask(`INSERT INTO ${SERVERS} (id, address, seen_at) VALUES ($1, $2, now()) ON CONFLICT (id) DO UPDATE SET address = $2, seen_at = now()`, [this.id, this.o.address]);
  }

  holds(key: string): boolean {
    return this.held.has(key);
  }
  keys(): string[] {
    return [...this.held.keys()];
  }

  /**
   * Where a request about this belongs: an address, or null for here (then it is ours). While
   * Postgres is away nobody can take anything over, so what was true goes on being true.
   */
  async whereIs(key: string): Promise<string | null> {
    if (this.held.has(key)) {
      this.held.set(key, Date.now());
      return null;
    }
    const had = this.places.get(key);
    if (had && Date.now() - had.at < 1000) return had.address;
    let place: string | null;
    try {
      place = await this.look(key);
    } catch (err) {
      if (had) return had.address;
      throw err;
    }
    if (place === null) this.places.delete(key);
    else {
      this.places.set(key, { address: place, at: Date.now() });
      if (this.places.size > 5000) this.places.delete(this.places.keys().next().value as string);
    }
    return place;
  }
  /** It did not answer there. */
  notThere(key: string): void {
    this.places.delete(key);
    this.others.at = 0;
  }

  private async look(key: string): Promise<string | null> {
    for (let n = 0; n < 3; n++) {
      const [owner] = await this.ask<{ server: string; address: string | null }>(`SELECT o.server, s.address FROM ${OWNERS} o LEFT JOIN ${SERVERS} s ON s.id = o.server WHERE o.key = $1 AND o.until > now()`, [key]);
      if (owner && owner.server !== this.id && owner.address) return owner.address;
      const next = owner?.server === this.id ? undefined : await this.next(key);
      if (next && next.id !== this.id) return next.address;
      if (await this.take(key)) return null;
    }
    throw new Error(`Nobody has ${key}.`);
  }
  /** Nobody has it: every server works out the same one, and the classes spread over all of them. */
  private async next(key: string): Promise<{ id: string; address: string } | undefined> {
    if (Date.now() - this.others.at > 1000) {
      this.others = { list: await this.ask(`SELECT id, address FROM ${SERVERS} WHERE seen_at > now() - ${this.lease}`, []), at: Date.now() };
    }
    const rank = (id: string) => crypto.createHash('sha1').update(`${key} ${id}`).digest('hex');
    return this.others.list.map((s) => ({ s, r: rank(s.id) })).sort((a, b) => (a.r < b.r ? -1 : 1))[0]?.s;
  }

  /** Makes it ours when nobody else has it. */
  take(key: string): Promise<boolean> {
    if (this.held.has(key)) {
      this.held.set(key, Date.now());
      return Promise.resolve(true);
    }
    if (this.stopped) return Promise.resolve(false);
    let p = this.taking.get(key);
    if (!p) {
      p = (async () => {
        const got = await this.ask(
          `INSERT INTO ${OWNERS} (key, server, until) VALUES ($1, $2, now() + ${this.lease}) ON CONFLICT (key) DO UPDATE SET server = $2, until = now() + ${this.lease} WHERE ${OWNERS}.server = $2 OR ${OWNERS}.until <= now() RETURNING key`,
          [key, this.id]
        );
        if (!got.length) return false;
        await this.o.arrive(key);
        this.held.set(key, Date.now());
        this.places.delete(key);
        return true;
      })().finally(() => this.taking.delete(key));
      this.taking.set(key, p);
    }
    return p;
  }

  /** Says again what is ours, finds out what no longer is, and gives back what nobody uses. */
  async renew(): Promise<void> {
    await this.present();
    const mine = [...this.held.keys()];
    if (!mine.length) return;
    const kept = new Set((await this.ask<{ key: string }>(`UPDATE ${OWNERS} SET until = now() + ${this.lease} WHERE server = $1 AND key = ANY($2::text[]) RETURNING key`, [this.id, mine])).map((r) => r.key));
    for (const key of mine) if (!kept.has(key)) this.taken(key);
    for (const [key, used] of [...this.held]) {
      if (key === HOME || Date.now() - used < (this.o.idleMs ?? 120_000) || !this.o.idle?.(key)) continue;
      await this.o.settle?.(key);
      if (this.held.get(key) !== used || !this.o.idle?.(key)) continue; // asked for meanwhile
      await this.release(key);
    }
  }
  /** It turned out to be another server's. */
  taken(key: string): void {
    if (!this.held.delete(key)) return;
    console.warn(`[together] ${key} belongs to another server now`);
    this.o.close?.(key);
    this.o.lost(key);
  }
  /** Whoever wants it here again waits until it is really given back. */
  private async release(key: string): Promise<void> {
    this.held.delete(key);
    const done = this.ask(`DELETE FROM ${OWNERS} WHERE key = $1 AND server = $2`, [key, this.id]).then(() => false).finally(() => this.taking.delete(key));
    this.taking.set(key, done);
    await done;
  }
  /** Gives one back at once (another server asked for it). */
  async giveBack(key: string): Promise<void> {
    if (!this.held.has(key)) return;
    this.o.close?.(key);
    await this.o.settle?.(key);
    this.o.lost(key);
    await this.release(key);
  }
  /** Is the server at this address still alive, going by what it says of itself? */
  async alive(address: string): Promise<boolean> {
    return (await this.ask(`SELECT 1 FROM ${SERVERS} WHERE address = $1 AND seen_at > now() - ${this.lease}`, [address])).length > 0;
  }
  /** Where a server is; null: here, or gone. */
  async addressOf(id: string): Promise<string | null> {
    if (id === this.id) return null;
    return (await this.ask<{ address: string }>(`SELECT address FROM ${SERVERS} WHERE id = $1 AND seen_at > now() - ${this.lease}`, [id]))[0]?.address ?? null;
  }
  /** The last thing before the server stops: everything is free, and nobody waits for the lease to run out. */
  async stop(): Promise<void> {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    this.held.clear();
    await this.ask(`DELETE FROM ${OWNERS} WHERE server = $1`, [this.id]);
    await this.ask(`DELETE FROM ${SERVERS} WHERE id = $1`, [this.id]);
  }
}
