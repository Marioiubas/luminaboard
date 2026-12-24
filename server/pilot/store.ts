/**
 * The schools of the trial and what each lesson was like.
 *
 *   pilot_sites(id, created_at, data_json)
 *   pilot_reports(id, site_id, at, data_json)
 *
 * No student is in here, not even as a number of their own: only counts of a whole class.
 */
import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { Agreement, Comparison, PilotReport, PilotSite, Targets } from '../../shared/pilot';

export const PILOT_SCHEMA = `
  CREATE TABLE IF NOT EXISTS pilot_sites (
    id TEXT PRIMARY KEY,
    created_at INTEGER NOT NULL,
    data_json TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS pilot_reports (
    id TEXT PRIMARY KEY,
    site_id TEXT NOT NULL,
    at INTEGER NOT NULL,
    data_json TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_pilot_reports_site ON pilot_reports(site_id);
`;
export interface SiteRow extends PilotSite { token: string }
export const MAX_SITES = 100;
/** The code of the classroom is not kept: it opens the classroom. */
export const reportId = (siteId: string, lesson: string): string => `${siteId}:${crypto.createHash('sha256').update(`${siteId}|${lesson}`).digest('hex').slice(0, 16)}`;

export class PilotStore {
  constructor(private readonly db: DatabaseSync, private readonly now: () => number = Date.now) {
    db.exec(PILOT_SCHEMA);
  }
  private readonly rows = <T,>(sql: string, ...args: string[]): T[] =>
    (this.db.prepare(sql).all(...args) as Array<{ data_json: string }>).flatMap((r) => {
      try {
        return [JSON.parse(r.data_json) as T];
      } catch {
        return [];
      }
    });

  sites(): SiteRow[] { return this.rows<SiteRow>('SELECT data_json FROM pilot_sites ORDER BY created_at DESC, id'); }
  site(id: string): SiteRow | undefined { return this.rows<SiteRow>('SELECT data_json FROM pilot_sites WHERE id = ?', id)[0]; }
  private save(s: SiteRow): SiteRow {
    this.db.prepare('INSERT INTO pilot_sites (id, created_at, data_json) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET data_json = excluded.data_json').run(s.id, s.createdAt, JSON.stringify(s));
    return s;
  }
  /** Null when there are too many. */
  create(name: string, weeks: number, targets: Targets): SiteRow | null {
    if (this.sites().length >= MAX_SITES) return null;
    return this.save({ id: `pil-${crypto.randomBytes(8).toString('hex')}`, name, weeks, targets, token: crypto.randomBytes(24).toString('base64url'), open: true, createdAt: this.now() });
  }
  setOpen(s: SiteRow, open: boolean): SiteRow { return this.save({ ...s, open }); }
  agree(s: SiteRow, a: Omit<Agreement, 'at'>): SiteRow { return s.agreed ? s : this.save({ ...s, agreed: { ...a, at: this.now() } }); }
  setCompare(s: SiteRow, c: Omit<Comparison, 'at'>): SiteRow { return this.save({ ...s, compare: { ...c, at: this.now() } }); }
  remove(id: string): void {
    this.db.prepare('DELETE FROM pilot_reports WHERE site_id = ?').run(id);
    this.db.prepare('DELETE FROM pilot_sites WHERE id = ?').run(id);
  }

  reports(siteId: string): PilotReport[] { return this.rows<PilotReport>('SELECT data_json FROM pilot_reports WHERE site_id = ? ORDER BY at DESC, id', siteId); }
  /** One for each lesson: sent again, it takes the place of the first. */
  report(siteId: string, id: string, r: Omit<PilotReport, 'id' | 'at'>): PilotReport {
    const row: PilotReport = { id, at: this.reports(siteId).find((x) => x.id === id)?.at ?? this.now(), ...r };
    this.db.prepare('INSERT INTO pilot_reports (id, site_id, at, data_json) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data_json = excluded.data_json').run(id, siteId, row.at, JSON.stringify(row));
    return row;
  }
}
