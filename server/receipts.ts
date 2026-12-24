/**
 * What «saved» means. A write is in this server's own database at once, and in the cloud copy, which
 * outlives the server, a couple of seconds later. Until then the page gets a receipt and asks with it:
 *
 *   safe      it is in the copy too
 *   waiting   not yet
 *   unknown   another server gave the receipt, and it stopped without saying that its copy was complete
 *
 * The copy goes in order, so a receipt need not say what was written: everything before it is covered.
 * A server that stops in order leaves a last row, `server_ends`, after everything else has been copied.
 */
import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { Express } from 'express';
import type { Saved, SavedState } from '../shared/saved';

export interface CloudCopy {
  whenUploaded: (limitMs?: number) => Promise<boolean>;
  latest: (table: string, ...pk: string[]) => Promise<void>;
  /** The server before this one may still be writing. */
  takingOver: () => boolean;
}
export const RECEIPTS_SCHEMA = `CREATE TABLE IF NOT EXISTS server_ends (id TEXT PRIMARY KEY, at INTEGER NOT NULL);`;
/** How long an answer waits for the copy when somebody must not go on without it. */
export const SAFE_WITHIN = 6000;

export class Receipts {
  constructor(private readonly cloud: CloudCopy, private readonly db: DatabaseSync, private readonly server = crypto.randomBytes(9).toString('base64url')) {
    db.exec(RECEIPTS_SCHEMA);
  }

  /** Goes into the answer to a write. By default it does not wait: the page follows the receipt while its user works on. */
  async saved(waitMs = 0): Promise<Saved> {
    return (await this.cloud.whenUploaded(waitMs)) ? { safe: true } : { safe: false, receipt: this.server };
  }
  async state(receipt: string, waitMs = SAFE_WITHIN): Promise<SavedState> {
    if (receipt !== this.server) {
      await this.cloud.latest('server_ends', receipt);
      if (this.db.prepare('SELECT 1 FROM server_ends WHERE id = ?').get(receipt)) return 'safe';
      if (!this.cloud.takingOver()) return 'unknown';
      await new Promise((go) => { setTimeout(go, Math.min(waitMs, 1500)); });
      return 'waiting';
    }
    return (await this.cloud.whenUploaded(waitMs)) ? 'safe' : 'waiting';
  }
  /** The last thing a server writes. False when something is still not in the copy: then nothing is said. */
  async end(): Promise<boolean> {
    if (!(await this.cloud.whenUploaded(50))) return false;
    this.db.prepare('DELETE FROM server_ends WHERE at < ?').run(Date.now() - 86_400_000);
    this.db.prepare('INSERT OR REPLACE INTO server_ends (id, at) VALUES (?, ?)').run(this.server, Date.now());
    return true;
  }

  /** Before changing a row the server we replaced may have written last. */
  latest(table: string, ...pk: string[]): Promise<void> { return this.cloud.latest(table, ...pk); }
}

export function receiptRoutes(app: Express, receipts: Receipts): void {
  app.get('/api/saved/:receipt', async (req, res) => {
    res.set('Cache-Control', 'no-store').json({ state: await receipts.state(String(req.params.receipt)) });
  });
}
