/**
 * A teacher's own files, searched page by page. Only their text is kept here; the file itself stays
 * in the teacher's browser. Plain tables, because every table is copied to the cloud database.
 *
 *   library_files(id, owner_key, created_at, data_json)
 *   library_pages(file_id, page, text)
 *
 * The owner is the teacher's account (`user:…`), or the classroom (`room:…`) without an account.
 */
import crypto from 'node:crypto';
import { pictureIn, readingOf } from './photoRoutes';
import type { DatabaseSync } from 'node:sqlite';
import type { Express, NextFunction, Request, Response } from 'express';
import { linesText } from '../shared/photos';
import { keysOf, LIBRARY_LIMITS, readableText, tidyPage, type LibraryFile, type LibraryHit, type LibraryView } from '../shared/library';

export const LIBRARY_SCHEMA = `
  CREATE TABLE IF NOT EXISTS library_files (
    id TEXT PRIMARY KEY,
    owner_key TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    data_json TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_library_files_owner ON library_files(owner_key);
  CREATE TABLE IF NOT EXISTS library_pages (
    file_id TEXT NOT NULL,
    page INTEGER NOT NULL,
    text TEXT NOT NULL,
    PRIMARY KEY (file_id, page)
  );
`;

type Row = Omit<LibraryFile, 'id' | 'createdAt'> & { chars: number };
interface PageIndex { file: LibraryFile; page: number; text: string; counts: Map<string, number>; length: number }
interface Index { stamp: string; pages: PageIndex[]; seen: Map<string, number>; mean: number }

const KEPT_INDEXES = 6;
const SNIPPET = 420;

export class Library {
  /** The most recently searched libraries, ready in memory. */
  private indexes = new Map<string, Index>();

  constructor(private db: DatabaseSync, private now: () => number = Date.now) {
    db.exec(LIBRARY_SCHEMA);
  }

  private rows(owner: string): Array<LibraryFile & { chars: number }> {
    return (this.db.prepare('SELECT id, created_at, data_json FROM library_files WHERE owner_key = ? ORDER BY created_at DESC, id').all(owner) as Array<{ id: string; created_at: number; data_json: string }>)
      .map((r) => ({ ...(JSON.parse(r.data_json) as Row), id: r.id, createdAt: r.created_at }));
  }
  list(owner: string): LibraryFile[] {
    return this.rows(owner).map(({ chars: _chars, ...f }) => f);
  }
  used(owner: string): number {
    return this.rows(owner).reduce((n, f) => n + f.chars, 0);
  }

  /** The new file, or why it was not kept. */
  add(owner: string, input: { title: string; name: string; kind: LibraryFile['kind']; total: number; pages: Array<{ page: number; text: string }>; /** Kept although nothing can be read in it yet. */ scan?: boolean }): LibraryFile | 'full' | 'big' | 'silent' {
    if (this.rows(owner).length >= LIBRARY_LIMITS.files) return 'full';
    if (input.total > LIBRARY_LIMITS.pages) return 'big';
    const pages = new Map<number, string>();
    for (const p of input.pages) {
      if (!Number.isInteger(p.page) || p.page < 1 || p.page > input.total) continue;
      const text = tidyPage(p.text);
      if (readableText(text)) pages.set(p.page, text);
    }
    if (!pages.size && (!input.scan || input.kind === 'text')) return 'silent';
    const chars = [...pages.values()].reduce((n, t) => n + t.length, 0);
    if (this.used(owner) + chars > LIBRARY_LIMITS.chars) return 'full';
    const id = crypto.randomUUID();
    const row: Row = { title: input.title, name: input.name, kind: input.kind, pages: input.total, silent: input.total - pages.size, students: false, chars };
    this.db.exec('BEGIN');
    try {
      this.db.prepare('INSERT INTO library_files (id, owner_key, created_at, data_json) VALUES (?, ?, ?, ?)').run(id, owner, this.now(), JSON.stringify(row));
      const put = this.db.prepare('INSERT INTO library_pages (file_id, page, text) VALUES (?, ?, ?)');
      for (const [page, text] of pages) put.run(id, page, text);
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
    this.indexes.delete(owner);
    return this.list(owner).find((f) => f.id === id)!;
  }

  change(owner: string, id: string, to: { title?: string; students?: boolean }): LibraryFile | null {
    const old = this.rows(owner).find((f) => f.id === id);
    if (!old) return null;
    const { id: _id, createdAt: _at, ...row } = old;
    this.db.prepare('UPDATE library_files SET data_json = ? WHERE id = ?').run(JSON.stringify({ ...row, ...(to.title ? { title: to.title } : {}), ...(to.students === undefined ? {} : { students: to.students }) }), id);
    this.indexes.delete(owner);
    return this.list(owner).find((f) => f.id === id) ?? null;
  }

  /** Pages with no text: in a PDF or a photograph they can be read by the app. */
  silentPages(owner: string, id: string): number[] {
    const f = this.rows(owner).find((x) => x.id === id);
    if (!f || f.kind === 'text') return [];
    const have = new Set((this.db.prepare('SELECT page FROM library_pages WHERE file_id = ?').all(id) as Array<{ page: number }>).map((r) => r.page));
    return Array.from({ length: f.pages }, (_, i) => i + 1).filter((n) => !have.has(n) && !f.scan?.[n]);
  }
  /**
   * The text of a page that is a picture: what the app read, or what the teacher made of it. A page
   * that came with text of its own is not touched. `null`: there is no such page.
   */
  setPage(owner: string, id: string, page: number, said: string, state: 'read' | 'checked'): LibraryFile | 'full' | null {
    const old = this.rows(owner).find((f) => f.id === id);
    if (!old || old.kind === 'text' || !Number.isInteger(page) || page < 1 || page > old.pages) return null;
    const had = this.page(owner, id, page);
    if (had !== null && !old.scan?.[page]) return null;
    // What the teacher has compared is not written over by another reading.
    if (state === 'read' && old.scan?.[page] === 'checked') return this.list(owner).find((f) => f.id === id)!;
    const text = tidyPage(said), more = text.length - (had?.length ?? 0);
    if (this.used(owner) + more > LIBRARY_LIMITS.chars) return 'full';
    const { id: _id, createdAt: _at, ...row } = old;
    const next: Row = { ...row, chars: old.chars + more, silent: old.silent - (had === null && !old.scan?.[page] ? 1 : 0), scan: { ...old.scan, [page]: state } };
    this.db.exec('BEGIN');
    try {
      if (text) this.db.prepare('INSERT INTO library_pages (file_id, page, text) VALUES (?, ?, ?) ON CONFLICT(file_id, page) DO UPDATE SET text = excluded.text').run(id, page, text);
      else this.db.prepare('DELETE FROM library_pages WHERE file_id = ? AND page = ?').run(id, page);
      this.db.prepare('UPDATE library_files SET data_json = ? WHERE id = ?').run(JSON.stringify(next), id);
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
    this.indexes.delete(owner);
    return this.list(owner).find((f) => f.id === id)!;
  }

  remove(owner: string, ids: string[]): number {
    const mine = new Set(this.rows(owner).map((f) => f.id));
    const gone = ids.filter((id) => mine.has(id));
    for (const id of gone) {
      this.db.prepare('DELETE FROM library_pages WHERE file_id = ?').run(id);
      this.db.prepare('DELETE FROM library_files WHERE id = ?').run(id);
    }
    this.indexes.delete(owner);
    return gone.length;
  }
  removeOwners(owners: string[]): void {
    for (const o of owners) this.remove(o, this.rows(o).map((f) => f.id));
  }
  /** What a teacher gets with "download my data". */
  export(owners: string[]): Array<LibraryFile & { text: Array<{ page: number; text: string }> }> {
    return owners.flatMap((o) => this.list(o)).map((f) => ({ ...f, text: this.db.prepare('SELECT page, text FROM library_pages WHERE file_id = ? ORDER BY page').all(f.id) as unknown as Array<{ page: number; text: string }> }));
  }

  page(owner: string, id: string, page: number): string | null {
    if (!this.rows(owner).some((f) => f.id === id)) return null;
    return (this.db.prepare('SELECT text FROM library_pages WHERE file_id = ? AND page = ?').get(id, page) as { text: string } | undefined)?.text ?? null;
  }

  private index(owner: string): Index {
    // Pages may also arrive from the cloud copy, just after a restart.
    const count = this.db.prepare('SELECT COUNT(*) AS n FROM library_pages WHERE file_id IN (SELECT id FROM library_files WHERE owner_key = ?)').get(owner) as { n: number };
    const stamp = String(count.n);
    const had = this.indexes.get(owner);
    if (had?.stamp === stamp) {
      this.indexes.delete(owner);
      this.indexes.set(owner, had);
      return had;
    }
    const pages: PageIndex[] = [];
    const seen = new Map<string, number>();
    const get = this.db.prepare('SELECT page, text FROM library_pages WHERE file_id = ? ORDER BY page');
    for (const file of this.list(owner)) for (const p of get.all(file.id) as unknown as Array<{ page: number; text: string }>) {
      const counts = new Map<string, number>();
      const keys = keysOf(p.text);
      for (const k of keys) counts.set(k, (counts.get(k) ?? 0) + 1);
      for (const k of counts.keys()) seen.set(k, (seen.get(k) ?? 0) + 1);
      pages.push({ file, page: p.page, text: p.text, counts, length: keys.length });
    }
    const made: Index = { stamp, pages, seen, mean: pages.reduce((n, p) => n + p.length, 0) / Math.max(1, pages.length) };
    this.indexes.set(owner, made);
    while (this.indexes.size > KEPT_INDEXES) this.indexes.delete(this.indexes.keys().next().value!);
    return made;
  }

  /**
   * The pages that say most about the question (BM25). A page has to hold a good part of what was
   * asked, counted by how rare each word is: one common word in common is not an answer.
   */
  search(owner: string, query: string, { limit = 5, students = false } = {}): LibraryHit[] {
    const asked = [...new Set(keysOf(query.slice(0, 600)))].slice(0, 24);
    if (!asked.length) return [];
    const { pages, seen, mean } = this.index(owner);
    const weight = new Map(asked.map((k) => [k, Math.log(1 + (pages.length - (seen.get(k) ?? 0) + 0.5) / ((seen.get(k) ?? 0) + 0.5))]));
    // Words found nowhere count for less: a long question holds words no book would use.
    const all = asked.reduce((n, k) => n + weight.get(k)! * (seen.has(k) ? 1 : 0.35), 0);
    const hits = pages
      // Students are not told what nobody has checked.
      .filter((p) => !students || (p.file.students && p.file.scan?.[p.page] !== 'read'))
      .map((p) => {
        let score = 0, held = 0;
        for (const k of asked) {
          const n = p.counts.get(k);
          if (!n) continue;
          held += weight.get(k)!;
          score += (weight.get(k)! * n * 2.2) / (n + 1.2 * (0.25 + (0.75 * p.length) / mean));
        }
        return { p, score, held };
      })
      .filter((h) => h.held > 0 && h.held >= all * (asked.length > 4 ? 0.34 : 0.5))
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
    return hits.map(({ p }) => ({ fileId: p.file.id, title: p.file.title, kind: p.file.kind, page: p.page, text: snippet(p.text, new Set(asked), weight), ...(p.file.scan?.[p.page] === 'read' ? { unchecked: true as const } : {}) }));
  }
}

/** The part of the page with most of what was asked, from the start of a sentence where there is one. */
function snippet(text: string, asked: Set<string>, weight: Map<string, number>): string {
  if (text.length <= SNIPPET * 1.3) return text;
  const at = [...text.matchAll(/[\p{L}\p{N}]+/gu)].map((m) => ({ i: m.index, k: keysOf(m[0])[0] })).filter((w) => w.k && asked.has(w.k));
  let best = 0, most = -1;
  for (const { i } of at) {
    const inside = new Set(at.filter((w) => w.i >= i && w.i < i + SNIPPET * 0.8).map((w) => w.k));
    const sum = [...inside].reduce((n, k) => n + (weight.get(k) ?? 0), 0);
    if (sum > most) { most = sum; best = i; }
  }
  const before = text.slice(Math.max(0, best - 160), best);
  const start = Math.max(before.lastIndexOf('. '), before.lastIndexOf('\n'), before.lastIndexOf('· '), before.lastIndexOf('; '));
  const from = best <= 160 && start < 0 ? 0 : start >= 0 ? best - before.length + start + 1 : text.lastIndexOf(' ', best - 40) + 1;
  const cut = text.slice(from, from + SNIPPET);
  const end = from + cut.length >= text.length ? cut.length : Math.max(cut.lastIndexOf(' '), SNIPPET - 40);
  return `${from > 0 ? '… ' : ''}${cut.slice(0, end).trim()}${from + end < text.length ? ' …' : ''}`;
}

/** Whose files belong to a classroom: its owner's, or its own when nobody signed in. */
export const libraryKey = (roomCode: string, ownerUserId: string | null | undefined): string => (ownerUserId ? `user:${ownerUserId}` : `room:${roomCode.trim().toUpperCase()}`);

/** What Lumina reads: each passage with the place it has to name. */
export function libraryForAI(hits: LibraryHit[], limit = 1500): string {
  let left = limit;
  const out: string[] = [];
  for (const [i, h] of hits.entries()) {
    // A cut passage says little; a whole short one (a formula) may say it all.
    if (left < 60) break;
    const line = `[${i + 1}] «${h.title}», ${h.kind !== 'text' ? `σελ. ${h.page}` : `μέρος ${h.page}`}${h.unchecked ? ' (διαβάστηκε από σάρωση, δεν έχει ελεγχθεί)' : ''}: ${h.text.replace(/\s+/g, ' ')}`.slice(0, left);
    out.push(line);
    left -= line.length;
  }
  return out.join('\n');
}

interface Deps {
  library: Library;
  /** Whose files a request may see: its teacher's account, or the classroom it teaches. */
  ownerOf: (req: Request) => string | null;
  /** Counts what is asked of the AI. */
  aiLimit: (req: Request, res: Response, next: NextFunction) => void;
}
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

export function libraryRoutes(app: Express, { library, ownerOf, aiLimit }: Deps): void {
  const owner = (req: Request, res: Response) => {
    const key = ownerOf(req);
    if (!key) res.status(401).json({ error: 'Sign in, or open this from your classroom, to see your files.' });
    return key;
  };
  const view = (key: string): LibraryView => ({ files: library.list(key), limits: LIBRARY_LIMITS, used: library.used(key), account: key.startsWith('user:') });
  const REFUSED = {
    full: 'Your files have reached the limit. Delete one you do not need.',
    big: 'This file has too many pages. Split it into parts.',
    silent: 'No text could be read in this file. It is probably a scan, or its fonts cannot be read.',
  };
  app.get('/api/library', (req, res) => {
    const key = owner(req, res);
    if (key) res.json(view(key));
  });
  app.post('/api/library', (req, res) => {
    const key = owner(req, res);
    if (!key) return;
    const b = (req.body || {}) as Record<string, unknown>;
    const pages = Array.isArray(b.pages) ? b.pages.slice(0, LIBRARY_LIMITS.pages).flatMap((p: unknown) => (p && typeof p === 'object' && typeof (p as { text?: unknown }).text === 'string' ? [{ page: Number((p as { page?: unknown }).page), text: ((p as { text: string }).text).slice(0, LIBRARY_LIMITS.pageChars * 2) }] : [])) : [];
    const name = text(b.name, 160), total = Math.round(Number(b.total));
    const scan = b.scan === true;
    if (!name || (!pages.length && !scan) || !(total > 0)) return void res.status(400).json({ error: REFUSED.silent });
    const file = library.add(key, { title: text(b.title, 90) || name, name, kind: b.kind === 'text' || b.kind === 'image' ? b.kind : 'pdf', total, pages, scan });
    if (typeof file === 'string') return void res.status(file === 'silent' ? 422 : 413).json({ error: REFUSED[file] });
    res.status(201).json({ file, library: view(key) });
  });
  app.patch('/api/library/:id', (req, res) => {
    const key = owner(req, res);
    if (!key) return;
    const b = (req.body || {}) as Record<string, unknown>;
    if (!library.change(key, String(req.params.id), { title: text(b.title, 90) || undefined, students: typeof b.students === 'boolean' ? b.students : undefined })) return void res.status(404).json({ error: 'There is no such file.' });
    res.json(view(key));
  });
  app.delete('/api/library/:id', (req, res) => {
    const key = owner(req, res);
    if (!key) return;
    if (!library.remove(key, [String(req.params.id)])) return void res.status(404).json({ error: 'There is no such file.' });
    res.json(view(key));
  });
  app.post('/api/library/search', (req, res) => {
    const key = owner(req, res);
    if (key) res.json({ hits: library.search(key, text((req.body || {}).q, 600), { limit: 8 }) });
  });
  /* Pages that are pictures. The picture is read and not kept. */
  app.get('/api/library/:id/silent', (req, res) => {
    const key = owner(req, res);
    if (key) res.json({ pages: library.silentPages(key, String(req.params.id)) });
  });
  app.post('/api/library/:id/pages/:page/read', (req, res, next) => { if (owner(req, res)) next(); }, aiLimit, async (req, res) => {
    const key = ownerOf(req)!, id = String(req.params.id), page = Number(req.params.page);
    if (!library.silentPages(key, id).includes(page)) return void res.status(409).json({ error: 'This page has text already.' });
    const jpeg = pictureIn(req, res);
    const lines = jpeg && (await readingOf(res, jpeg, 'page'));
    if (!lines) return;
    // A page with nothing on it is not asked about again.
    const file = library.setPage(key, id, page, linesText(lines), lines.length ? 'read' : 'checked');
    if (!file || file === 'full') return void res.status(file ? 413 : 404).json({ error: file ? REFUSED.full : 'There is no such file.' });
    res.json({ library: view(key) });
  });
  app.put('/api/library/:id/pages/:page', (req, res) => {
    const key = owner(req, res);
    if (!key) return;
    const said = (req.body as { text?: unknown } | undefined)?.text;
    const file = typeof said === 'string' ? library.setPage(key, String(req.params.id), Number(req.params.page), said, 'checked') : null;
    if (!file || file === 'full') return void res.status(file ? 413 : 404).json({ error: file ? REFUSED.full : 'There is no such file.' });
    res.json({ library: view(key) });
  });
  app.get('/api/library/:id/pages/:page', (req, res) => {
    const key = owner(req, res);
    if (!key) return;
    const found = library.page(key, String(req.params.id), Number(req.params.page));
    if (found === null) return void res.status(404).json({ error: 'This page has no text.' });
    res.json({ text: found });
  });
}
