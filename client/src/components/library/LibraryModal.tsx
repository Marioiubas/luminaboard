import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, FileSearch, FileText, Loader2, Plus, Presentation, Search, Trash2, X } from 'lucide-react';
import { t as tr, tn } from '../../i18n';
import { importPdfFile, type ImportedSlidePayload } from '../../utils/pdfImporter';
import { call, dropOriginal, heldHere, keepOriginal, original, readPages, type LibraryHit, type LibraryView } from './files';

const BTN = 'inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold disabled:opacity-50';
const place = (h: Pick<LibraryHit, 'kind' | 'page'>) => (h.kind === 'pdf' ? tr('p. {n}', { n: h.page }) : tr('part {n}', { n: h.page }));

/** The teacher's own files: add, search by page, open at the page, let the students' tutor use them. */
export const LibraryModal: React.FC<{ roomCode?: string; onClose: () => void; onPutPage?: (pages: ImportedSlidePayload[]) => void }> = ({ roomCode, onClose, onPutPage }) => {
  const [data, setData] = useState<LibraryView | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [here, setHere] = useState<Set<string>>(new Set());
  const [q, setQ] = useState('');
  const [found, setFound] = useState<{ q: string; hits: LibraryHit[] } | null>(null);
  const [whole, setWhole] = useState<{ key: string; text: string } | null>(null);
  const [sure, setSure] = useState('');
  const [sheet, setSheet] = useState<{ fileId: string; title: string; kind: LibraryHit['kind']; page: number; of: number; src: string } | null>(null);
  const pick = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void call<LibraryView>('', roomCode).then((r) => (r.ok ? setData(r.value) : setError(r.error)));
    void heldHere().then(setHere);
    box.current?.focus();
  }, [roomCode]);

  const add = useCallback(async (files: File[]) => {
    setError('');
    const failed: string[] = [];
    for (const file of files) {
      try {
        setBusy(tr('Reading {name}…', { name: file.name }));
        const read = await readPages(file, (n, of) => setBusy(tr('Reading {name}: page {n} of {of}', { name: file.name, n, of })));
        const r = await call<{ file: { id: string }; library: LibraryView }>('', roomCode, { method: 'POST', body: { ...read, name: file.name, title: file.name.replace(/\.[^.]+$/, '') } });
        if (!r.ok) { failed.push(`${file.name}: ${r.error}`); continue; }
        await keepOriginal(r.value.file.id, file);
        setData(r.value.library);
      } catch (e) {
        failed.push(`${file.name}: ${e instanceof Error && /^[Α-Ωα-ωΆ-ώA-Z]/.test(e.message) && !/Exception|PDF/.test(e.name) ? e.message : tr('This file could not be read.')}`);
      }
    }
    setHere(await heldHere());
    setBusy('');
    setError(failed.join('\n'));
  }, [roomCode]);

  const search = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!q.trim()) return setFound(null);
    setBusy(tr('Searching…'));
    const r = await call<{ hits: LibraryHit[] }>('/search', roomCode, { method: 'POST', body: { q } });
    setBusy('');
    setWhole(null);
    if (r.ok) setFound({ q: q.trim(), hits: r.value.hits });
    else setError(r.error);
  };
  /** The original page as a picture, here: a PDF in a new tab does not open at a page everywhere. */
  const show = async (h: Pick<LibraryHit, 'fileId' | 'title' | 'kind'>, page: number) => {
    const file = await original(h.fileId);
    if (!file) return;
    setBusy(tr('Opening the page…'));
    try {
      const [slide] = await importPdfFile(new File([file], `${h.title}.pdf`), 1, [page]);
      setSheet({ ...h, page, of: data?.files.find((f) => f.id === h.fileId)?.pages ?? page, src: slide.imageDataUrl });
    } catch {
      setError(tr('This file could not be read.'));
    } finally {
      setBusy('');
    }
  };
  const put = async (h: Pick<LibraryHit, 'fileId' | 'title' | 'page'>) => {
    const file = await original(h.fileId);
    if (!file || !onPutPage) return;
    setBusy(tr('Putting the page on the board…'));
    try {
      onPutPage(await importPdfFile(new File([file], `${h.title}.pdf`), 1, [h.page]));
      onClose();
    } catch {
      setError(tr('This file could not be read.'));
    } finally {
      setBusy('');
    }
  };
  const change = async (id: string, method: 'PATCH' | 'DELETE', body?: unknown) => {
    const before = data;
    // The tick shows at once; it goes back if the server refuses.
    if (method === 'PATCH') setData((d) => d && { ...d, files: d.files.map((f) => (f.id === id ? { ...f, ...(body as object) } : f)) });
    const r = await call<LibraryView>(`/${id}`, roomCode, { method, body });
    if (!r.ok) { setData(before); return setError(r.error); }
    setData(r.value);
    setSure('');
    if (method === 'DELETE') {
      setFound((f) => f && { ...f, hits: f.hits.filter((h) => h.fileId !== id) });
      await dropOriginal(id);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/40 p-2 sm:p-4" onClick={onClose}>
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby="library-title" tabIndex={-1} data-library
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-modal outline-none"
        onClick={(e) => e.stopPropagation()} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') onClose(); }}>
        <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3 sm:px-5">
          <h2 id="library-title" className="flex-1 text-base font-bold">{tr('My files')}</h2>
          <button type="button" disabled={Boolean(busy) || !data} onClick={() => pick.current?.click()} className={`${BTN} bg-indigo-600 text-white hover:bg-indigo-700`}><Plus className="h-4 w-4" />{tr('Add files')}</button>
          <input ref={pick} type="file" multiple hidden accept=".pdf,.txt,.md,application/pdf,text/plain" onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ''; if (files.length) void add(files); }} />
          <button type="button" onClick={onClose} aria-label={tr('Close')} className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"><X className="h-4 w-4" /></button>
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
          {error && <p role="alert" className="whitespace-pre-line rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p>}
          <p role="status" className={busy ? 'flex items-center gap-2 text-sm text-slate-600' : 'sr-only'}>{busy && <Loader2 className="h-4 w-4 flex-shrink-0 animate-spin" />}{busy}</p>
          {sheet && (
            <section data-sheet={sheet.page}>
              <div className="mb-2 flex flex-wrap items-center gap-1">
                <button type="button" onClick={() => setSheet(null)} className={`${BTN} text-indigo-700 hover:bg-indigo-50`}><ArrowLeft className="h-4 w-4" />{tr('Back to the files')}</button>
                <span className="min-w-0 flex-1 truncate text-center text-sm font-semibold">{sheet.title}, {tr('page {n} of {of}', { n: sheet.page, of: sheet.of })}</span>
                <button type="button" aria-label={tr('Previous page')} disabled={Boolean(busy) || sheet.page <= 1} onClick={() => void show(sheet, sheet.page - 1)} className={`${BTN} hover:bg-slate-100`}><ChevronLeft className="h-4 w-4" /></button>
                <button type="button" aria-label={tr('Next page')} disabled={Boolean(busy) || sheet.page >= sheet.of} onClick={() => void show(sheet, sheet.page + 1)} className={`${BTN} hover:bg-slate-100`}><ChevronRight className="h-4 w-4" /></button>
                {onPutPage && <button type="button" disabled={Boolean(busy)} onClick={() => void put(sheet)} className={`${BTN} text-indigo-700 hover:bg-indigo-50`}><Presentation className="h-3.5 w-3.5" />{tr('Put the page on the board')}</button>}
              </div>
              <img src={sheet.src} alt={tr('{title}, page {n}', { title: sheet.title, n: sheet.page })} className="mx-auto w-full rounded-lg border border-slate-200" />
            </section>
          )}
          {!sheet && data && data.files.length > 0 && (
            <form onSubmit={search} className="flex gap-2" role="search">
              <input value={q} onChange={(e) => setQ(e.target.value)} maxLength={300} aria-label={tr('Search in my files')} placeholder={tr('Search in my files')} className="h-10 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500" />
              <button type="submit" className={`${BTN} border border-slate-300 hover:bg-slate-50`}><Search className="h-4 w-4" />{tr('Search')}</button>
            </form>
          )}
          {!sheet && found && (
            <section data-hits aria-live="polite">
              {found.hits.length === 0 ? <p className="text-sm text-slate-700">{tr('Nothing about “{q}” in your files.', { q: found.q })}</p> : (
                <ol className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {found.hits.map((h) => {
                    const key = `${h.fileId}-${h.page}`;
                    const paper = h.kind === 'pdf' && here.has(h.fileId);
                    return (
                      <li key={key} className="px-3 py-2.5" data-hit={h.page}>
                        <p className="text-sm font-semibold">{h.title}, {place(h)}</p>
                        <p className="mt-0.5 whitespace-pre-line text-sm leading-relaxed text-slate-700">{whole?.key === key ? whole.text : h.text}</p>
                        <div className="mt-1 flex flex-wrap gap-1 text-indigo-700">
                          {paper && <button type="button" disabled={Boolean(busy)} onClick={() => void show(h, h.page)} className={`${BTN} hover:bg-indigo-50`}><FileSearch className="h-3.5 w-3.5" />{tr('Show the page')}</button>}
                          {paper && onPutPage && <button type="button" disabled={Boolean(busy)} onClick={() => void put(h)} className={`${BTN} hover:bg-indigo-50`}><Presentation className="h-3.5 w-3.5" />{tr('Put the page on the board')}</button>}
                          {whole?.key !== key && h.text.includes('…') && <button type="button" onClick={() => void call<{ text: string }>(`/${h.fileId}/pages/${h.page}`, roomCode).then((r) => r.ok && setWhole({ key, text: r.value.text }))} className={`${BTN} hover:bg-indigo-50`}><FileText className="h-3.5 w-3.5" />{tr('All the text of the page')}</button>}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </section>
          )}
          {!sheet && data && (data.files.length ? (
            <ul className="divide-y divide-slate-100" data-files>
              {data.files.map((f) => (
                <li key={f.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5" data-file={f.title}>
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="truncate text-sm font-semibold">{f.title}</p>
                    <p className="text-xs text-slate-600">
                      {f.kind === 'pdf' ? tn(f.pages, '1 page', '{n} pages') : tn(f.pages, '1 part', '{n} parts')}
                      {f.silent > 0 && ` · ${tn(f.silent, '1 has no text and cannot be searched', '{n} have no text and cannot be searched')}`}
                      {f.kind === 'pdf' && !here.has(f.id) && ` · ${tr('the original is on another device')}`}
                    </p>
                  </div>
                  <label className="flex min-h-9 items-center gap-2 text-xs text-slate-700">
                    <input type="checkbox" checked={f.students} onChange={(e) => void change(f.id, 'PATCH', { students: e.target.checked })} className="h-4 w-4 accent-indigo-600" />
                    {tr('The students’ tutor may quote it')}
                  </label>
                  {sure === f.id
                    ? <button type="button" autoFocus onClick={() => void change(f.id, 'DELETE')} onBlur={() => setSure('')} className={`${BTN} bg-rose-600 text-white`}>{tr('Delete for good')}</button>
                    : <button type="button" onClick={() => setSure(f.id)} aria-label={tr('Delete {name}', { name: f.title })} className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"><Trash2 className="h-4 w-4" /></button>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-700">{tr('Add your notes, exercises or handouts as PDF or text. Then you can search them by page, and Lumina answers from them and names the page: “Lumina, what do my notes say about…”.')}</p>
          ))}
          {!sheet && data && (
            <p className="text-xs leading-relaxed text-slate-500">
              {tr('Only the text is kept on the server; the original stays in this browser.')} {data.account ? tr('Only you see these files.') : tr('Without an account the files belong to this classroom and are deleted with it.')} {tr('Add only files you may use with your class. The school books are linked on the Books page and need no copy here.')}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
export default LibraryModal;
