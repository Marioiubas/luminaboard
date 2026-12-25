import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, RotateCw, ScanText, Trash2, ZoomIn, ZoomOut } from 'lucide-react';
import { PHOTO_LIMITS, linesText, type ReadLine, type SheetPhoto } from '@shared/photos';
import { t as tr, tn } from '../../i18n';
import type { MySheet } from '@shared/exam/marking';
import { api, passing, request, waitBefore } from '../exam/examApi';
import { PHOTO_BUTTON, PhotoInput } from './FromPhoto';
import { smallPhoto } from './photo';
import { said } from '../../utils/said';

const StepDesk = React.lazy(() => import('../lab/stepLines'));
type Headers = Record<string, string>;

/** A photo is asked for with the reader's own key, so it has no address anybody else could open. */
function usePhoto(url: string, headers?: Headers): { src: string; error: string; again: () => void } {
  const [state, setState] = useState({ src: '', error: '' });
  const [n, setN] = useState(0);
  const own = useRef(headers);
  own.current = headers;
  useEffect(() => {
    let gone = false, src = '';
    void (async () => {
      try {
        const r = await fetch(url, { credentials: 'include', headers: own.current ?? {} });
        if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { error?: string }).error || tr('Something went wrong. Try again.'));
        const data = await r.blob();
        if (gone) return;
        src = URL.createObjectURL(data);
        setState({ src, error: '' });
      } catch (e) {
        if (!gone) setState({ src: '', error: said(e, tr('Something went wrong. Try again.')) });
      }
    })();
    return () => { gone = true; if (src) URL.revokeObjectURL(src); };
  }, [url, n]);
  return { ...state, again: () => { setState({ src: '', error: '' }); setN((x) => x + 1); } };
}

const Small: React.FC<{ url: string; headers?: Headers; alt: string }> = ({ url, headers, alt }) => {
  const { src, error, again } = usePhoto(url, headers);
  if (error) return <button type="button" onClick={again} className="h-32 w-28 p-2 text-xs text-rose-800">{error}</button>;
  return src ? <img src={src} alt={alt} className="h-32 w-auto" /> : <span className="flex h-32 w-24 items-center justify-center"><Loader2 className="h-4 w-4 animate-spin text-slate-500" /></span>;
};

/** The student's own photographs for one question. Each one is sent until it arrives. */
export const StudentPhotos: React.FC<{ item: string; photos: SheetPhoto[]; url: string; q: string; headers: Headers; open: boolean; onSheet: (sheet: MySheet) => void }> = ({ item, photos, url, q, headers, open, onSheet }) => {
  const [going, setGoing] = useState<Array<{ key: string; image: string; failed?: boolean }>>([]);
  const [error, setError] = useState('');
  const gone = useRef(false);
  useEffect(() => { gone.current = false; return () => { gone.current = true; }; }, []);
  // Leaving now would lose what has not arrived.
  useEffect(() => {
    if (!going.length) return;
    const stay = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', stay);
    return () => window.removeEventListener('beforeunload', stay);
  }, [going.length]);
  const send = useCallback(async (key: string, image: string) => {
    for (let n = 0; ; n++) {
      const r = await api<{ sheet: MySheet }>(`${url}/photos/${encodeURIComponent(item)}${q}`, { image, key }, headers);
      if (gone.current) return;
      if (r.ok) { onSheet(r.value.sheet); setGoing((g) => g.filter((x) => x.key !== key)); return; }
      if (!passing(r.status) || r.status === 507) { setError(r.error); setGoing((g) => g.filter((x) => x.key !== key)); return; }
      if (n >= 6) { setGoing((g) => g.map((x) => (x.key === key ? { ...x, failed: true } : x))); return; }
      await new Promise((go) => { window.setTimeout(go, waitBefore(n)); });
      if (gone.current) return;
    }
  }, [url, q, headers, item, onSheet]);
  const add = async (files: File[]) => {
    setError('');
    for (const f of files.slice(0, PHOTO_LIMITS.item)) {
      try {
        const image = await smallPhoto(f), key = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
        setGoing((g) => [...g, { key, image }]);
        await send(key, image);
      } catch (e) {
        setError(said(e, tr('This photo could not be opened. Take it again, or save it as JPEG.')));
      }
    }
  };
  const drop = async (id: string) => {
    setError('');
    const r = await api<{ sheet: MySheet }>(`${url}/photos/${id}${q}`, undefined, headers, 'DELETE');
    if (r.ok) onSheet(r.value.sheet);
    else setError(r.status === 0 ? tr('No connection to the server. Try again.') : r.error);
  };
  if (!open && !photos.length && !going.length) return null;
  return (
    <div className="space-y-2 print:hidden" data-photos={item}>
      {(photos.length > 0 || going.length > 0) && (
        <ul className="flex flex-wrap gap-2">
          {photos.map((p, i) => (
            <li key={p.id} data-sent className="relative overflow-hidden rounded-lg border border-slate-200 bg-white">
              <Small url={`${url}/photos/${p.id}${q}`} headers={headers} alt={tr('Photo {n}', { n: i + 1 })} />
              {open && <button type="button" onClick={() => void drop(p.id)} aria-label={tr('Delete photo {n}', { n: i + 1 })} className="absolute right-1 top-1 flex h-9 w-9 items-center justify-center rounded-lg bg-white/95 text-rose-700 shadow"><Trash2 className="h-4 w-4" /></button>}
            </li>
          ))}
          {going.map((g) => (
            <li key={g.key} className="relative overflow-hidden rounded-lg border border-amber-300 bg-white">
              <img src={g.image} alt="" className="h-32 w-auto opacity-50" />
              <span className="absolute inset-0 flex items-center justify-center p-1 text-center text-xs font-semibold">
                {g.failed ? <button type="button" className="min-h-9 rounded bg-white px-2 text-rose-800 shadow" onClick={() => { setGoing((all) => all.map((x) => (x.key === g.key ? { ...x, failed: false } : x))); void send(g.key, g.image); }}>{tr('Not sent. Try again')}</button>
                  : <span role="status" className="flex items-center gap-1 rounded bg-white/90 px-1.5 py-1"><Loader2 className="h-3.5 w-3.5 animate-spin" />{tr('Sending…')}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
      {open && photos.length + going.length < PHOTO_LIMITS.item && <PhotoInput id={item} many label={photos.length ? tr('Add another photo') : tr('Photograph your page')} onFiles={(f) => void add(f)} />}
    </div>
  );
};

const One: React.FC<{ photo: SheetPhoto; n: number; url: string; q: string; headers?: Headers }> = ({ photo, n, url, q, headers }) => {
  const at = `${url}/photos/${photo.id}`;
  const { src, error, again } = usePhoto(`${at}${q}`, headers);
  const [turn, setTurn] = useState(0);
  const [large, setLarge] = useState(false);
  const [lines, setLines] = useState<ReadLine[] | null>(photo.lines ?? null);
  const [text, setText] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState('');
  const box = useRef<HTMLImageElement>(null);
  const read = async () => {
    setBusy(true);
    setFailed('');
    const r = await request<{ lines: ReadLine[] }>(`${at}/read${q}`, {}, headers);
    setBusy(false);
    if (r.ok) { setLines(r.value.lines); setText(linesText(r.value.lines)); } else setFailed(r.status === 0 ? tr('No connection to the server. Try again.') : r.error);
  };
  const unsure = (lines ?? []).filter((l) => l.unsure && text?.split('\n').includes(l.text));
  // A page on its side takes the room of a page that stands.
  const side = turn % 180 !== 0;
  const ratio = box.current?.naturalWidth ? box.current.naturalWidth / box.current.naturalHeight : 1;
  return (
    <li className={text !== null && !large ? 'grid items-start gap-3 md:grid-cols-2' : 'space-y-2'} data-photo-of={photo.id}>
      <div className="space-y-2">
      <div className={`overflow-auto rounded-lg border border-slate-200 bg-slate-50 ${large ? 'max-h-[85vh]' : ''}`}>
        {error ? <p className="p-4 text-sm text-rose-800">{error} <button type="button" onClick={again} className="font-semibold underline">{tr('Try again')}</button></p>
          : !src ? <p className="flex items-center gap-2 p-6 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin" />{tr('Opening the photo…')}</p>
            : (
              <div className="mx-auto flex items-center justify-center" style={{ width: large ? '180%' : '100%', maxWidth: large ? undefined : 640, ...(side ? { aspectRatio: `${1 / ratio}` } : {}) }}>
                <img ref={box} src={src} alt={tr('Photo {n}', { n })} style={{ width: side ? `${100 * ratio}%` : '100%', maxWidth: 'none', transform: `rotate(${turn}deg)` }} />
              </div>
            )}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm print:hidden">
        <button type="button" onClick={() => setLarge((x) => !x)} disabled={!src} className={PHOTO_BUTTON}>{large ? <ZoomOut className="h-4 w-4" /> : <ZoomIn className="h-4 w-4" />}{large ? tr('Smaller') : tr('Larger')}</button>
        <button type="button" onClick={() => setTurn((x) => (x + 90) % 360)} disabled={!src} className={PHOTO_BUTTON}><RotateCw className="h-4 w-4" />{tr('Turn')}</button>
        {text === null && <button type="button" data-read disabled={busy || !src} onClick={() => (lines ? setText(linesText(lines)) : void read())} className={PHOTO_BUTTON}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ScanText className="h-4 w-4" />}{busy ? tr('Reading the photo…') : tr('Copy out the writing')}</button>}
        {photo.after !== undefined && <span className="text-xs text-amber-900">{tn(photo.after, 'Sent 1 minute after handing in', 'Sent {n} minutes after handing in')}</span>}
      </div>
      {failed && <p role="alert" className="text-sm text-rose-800">{failed}</p>}
      </div>
      {text !== null && (
        <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3 print:hidden" data-reading-of={photo.id}>
          <p className="text-sm text-slate-700">{lines?.length ? tr('This is what the app read; it may be wrong. Compare it with the photo and correct it here. It gives no marks: those are yours.') : tr('No writing was found in this photo.')}</p>
          {unsure.length > 0 && <p className="text-sm text-amber-900" data-unsure={unsure.length}><b>{tn(unsure.length, 'It is not sure about this line:', 'It is not sure about these {n} lines:')}</b> {unsure.map((l) => `«${l.text}»`).join(' · ')}</p>}
          <React.Suspense fallback={null}><StepDesk text={text} onText={setText} label={tr('What the app read in photo {n}', { n })} /></React.Suspense>
        </div>
      )}
    </li>
  );
};

/** For whoever marks: the pages themselves, and on request what the app reads in them. */
export const MarkerPhotos: React.FC<{ photos: SheetPhoto[]; url: string; q: string; headers?: Headers }> = ({ photos, url, q, headers }) =>
  <ul className="space-y-4" data-marker-photos>{photos.map((p, i) => <One key={p.id} photo={p} n={i + 1} url={url} q={q} headers={headers} />)}</ul>;
