/** The teacher's files: read here, their text sent to be searched, the originals kept in this browser. */
import type { LibraryFile, LibraryHit, LibraryView } from '@shared/library';
import { LIBRARY_LIMITS, partsOfText } from '@shared/library';
import { t } from '../../i18n';
import { teacherHeaders } from '../../utils/aiSettingsStorage';
import { importPdfFile, loadPdfjs, importImageFile, type ImportedSlidePayload } from '../../utils/pdfImporter';
import { smallPhoto } from '../photo/photo';

const LONGEST = 1600;
type Answer<T> = { ok: true; value: T } | { ok: false; error: string };
export async function call<T>(path: string, room: string | undefined, init?: { method: string; body?: unknown }): Promise<Answer<T>> {
  try {
    const r = await fetch(`/api/library${path}${room ? `?room=${encodeURIComponent(room)}` : ''}`, {
      method: init?.method ?? 'GET',
      headers: room ? teacherHeaders(room, { 'Content-Type': 'application/json' }) : { 'Content-Type': 'application/json' },
      body: init?.body === undefined ? undefined : JSON.stringify(init.body),
    });
    const value = await r.json().catch(() => null) as (T & { error?: string }) | null;
    return r.ok && value ? { ok: true, value } : { ok: false, error: value?.error ?? t('Something went wrong.') };
  } catch {
    return { ok: false, error: t('No connection to the server. Try again.') };
  }
}

/** The text of each page. `onPage` hears how far it is. */
export async function readPages(file: File, onPage: (n: number, of: number) => void): Promise<{ kind: LibraryFile['kind']; total: number; pages: Array<{ page: number; text: string }> }> {
  if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
    const parts = partsOfText(await file.text());
    return { kind: 'text', total: parts.length, pages: parts.map((text, i) => ({ page: i + 1, text })) };
  }
  const pdf = await (await loadPdfjs()).getDocument({ data: await file.arrayBuffer() }).promise;
  try {
    if (pdf.numPages > LIBRARY_LIMITS.pages) throw new Error(t('This file has {n} pages; up to {max} fit. Split it into parts.', { n: pdf.numPages, max: LIBRARY_LIMITS.pages }));
    const pages: Array<{ page: number; text: string }> = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      onPage(n, pdf.numPages);
      const page = await pdf.getPage(n);
      const content = await page.getTextContent();
      pages.push({ page: n, text: content.items.map((it) => ('str' in it ? it.str + (it.hasEOL ? '\n' : '') : '')).join('') });
      page.cleanup();
    }
    return { kind: 'pdf', total: pdf.numPages, pages };
  } finally {
    void pdf.loadingTask.destroy();
  }
}

/** Photographs chosen together are the pages of one file, in the order of their names. */
export const isPicture = (f: File) => f.type.startsWith('image/') || /\.(?:jpe?g|png|webp|heic)$/i.test(f.name);
export const inOrder = (files: File[]) => [...files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

/** One page as a picture large enough to be read. */
export async function pagePicture(held: Blob | Blob[], page: number): Promise<string> {
  if (Array.isArray(held)) return smallPhoto(held[page - 1]);
  const pdf = await (await loadPdfjs()).getDocument({ data: await held.arrayBuffer() }).promise;
  try {
    const p = await pdf.getPage(page);
    const { width, height } = p.getViewport({ scale: 1 });
    const viewport = p.getViewport({ scale: LONGEST / Math.max(width, height) });
    const c = document.createElement('canvas');
    c.width = Math.round(viewport.width);
    c.height = Math.round(viewport.height);
    const x = c.getContext('2d')!;
    x.fillStyle = '#fff';
    x.fillRect(0, 0, c.width, c.height);
    await p.render({ canvas: c, canvasContext: x, viewport }).promise;
    return await smallPhoto(await new Promise<Blob>((ok, no) => { c.toBlob((b) => (b ? ok(b) : no(new Error('empty'))), 'image/jpeg', 0.95); }));
  } finally {
    void pdf.loadingTask.destroy();
  }
}
/** The same as a slide for the board. */
export async function pageSlide(held: Blob | Blob[], title: string, page: number, text?: string): Promise<ImportedSlidePayload> {
  const slide = Array.isArray(held) ? await importImageFile(new File([held[page - 1]], `${title}.jpg`)) : (await importPdfFile(new File([held], `${title}.pdf`), 1, [page]))[0];
  return { ...slide, ...(Array.isArray(held) ? { title: `${title.slice(0, 18)} ${t('p. {n}', { n: String(page) })}` } : {}), ...(text ? { extractedText: text } : {}) };
}

/* The originals, by the file's id. A browser that refuses storage only loses "open at the page". */
const db = () => new Promise<IDBDatabase>((resolve, reject) => {
  const open = indexedDB.open('lumina-library', 1);
  open.onupgradeneeded = () => open.result.createObjectStore('files');
  open.onsuccess = () => resolve(open.result);
  open.onerror = () => reject(open.error);
});
async function originals<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  try {
    const d = await db();
    try {
      return await new Promise<T>((resolve, reject) => {
        const tx = d.transaction('files', mode);
        const req = run(tx.objectStore('files'));
        tx.oncomplete = () => resolve(req.result);
        tx.onerror = tx.onabort = () => reject(tx.error);
      });
    } finally {
      d.close();
    }
  } catch {
    return null;
  }
}
export const keepOriginal = (id: string, file: Blob | Blob[]) => originals('readwrite', (s) => s.put(file, id));
export const original = (id: string) => originals<Blob | Blob[] | undefined>('readonly', (s) => s.get(id));
export const dropOriginal = (id: string) => originals('readwrite', (s) => s.delete(id));
export const heldHere = async (): Promise<Set<string>> => new Set(((await originals('readonly', (s) => s.getAllKeys())) ?? []).map(String));

export type { LibraryFile, LibraryHit, LibraryView };
