import React, { useRef, useState } from 'react';
import { Camera, Loader2 } from 'lucide-react';
import { linesText } from '@shared/photos';
import { t as tr, tn } from '../../i18n';
import { readWork, smallPhoto, type OfHomework } from './photo';
import { said } from '../../utils/said';

export const PHOTO_BUTTON = 'inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60';
/** Opens the camera or the photos of a phone, and the files of a computer. */
export const PhotoInput: React.FC<{ label: string; busy?: string; disabled?: boolean; many?: boolean; onFiles: (files: File[]) => void; id?: string }> = ({ label, busy, disabled, many, onFiles, id }) => {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" data-photo={id} disabled={disabled || Boolean(busy)} onClick={() => input.current?.click()} className={PHOTO_BUTTON}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}{busy || label}
      </button>
      <input ref={input} type="file" accept="image/*" multiple={many} hidden data-photo-input={id} onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ''; if (files.length) onFiles(files); }} />
    </>
  );
};

/**
 * Work on paper becomes the text of an answer. What the app reads goes into the student's own field,
 * next to the photo, for them to correct: nothing is handed in that they have not seen.
 */
export const FromPhoto: React.FC<{ id: string; value: string; onText: (text: string) => void; disabled?: boolean; of?: OfHomework }> = ({ id, value, onText, disabled, of }) => {
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [shots, setShots] = useState<string[]>([]);
  const [unsure, setUnsure] = useState<string[]>([]);
  const now = useRef(value);
  now.current = value;
  const read = async (files: File[]) => {
    setError('');
    for (const [i, file] of files.slice(0, 4).entries()) {
      setBusy(files.length > 1 ? tr('Reading photo {n} of {of}…', { n: i + 1, of: Math.min(4, files.length) }) : tr('Reading the photo…'));
      try {
        const image = await smallPhoto(file);
        const r = await readWork(image, of);
        if (!r.ok) { setError(r.status === 0 ? tr('No connection to the server. Try again.') : r.error); break; }
        if (!r.value.lines.length) { setError(tr('No writing was found in this photo. Take it from above, in good light.')); continue; }
        // The next photo goes under this one.
        now.current = [now.current.trimEnd(), linesText(r.value.lines)].filter(Boolean).join('\n');
        onText(now.current);
        setShots((s) => [...s, image]);
        setUnsure((u) => [...u, ...r.value.lines.filter((l) => l.unsure).map((l) => l.text)]);
      } catch (e) {
        setError(said(e, tr('This photo could not be opened. Take it again, or save it as JPEG.')));
      }
    }
    setBusy('');
  };
  // A line that was corrected no longer waits.
  const open = unsure.filter((l) => value.split('\n').includes(l));
  if (disabled) return null;
  return (
    <div className="space-y-2 print:hidden" data-from-photo={id}>
      <PhotoInput id={id} many label={shots.length ? tr('Add another photo') : tr('Photograph what you wrote on paper')} busy={busy} onFiles={(f) => void read(f)} />
      {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
      {shots.length > 0 && (
        <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950" role="status">
          <p>{tr('The app copied your page and may have read something wrong. Compare every line with the photo and correct it.')}</p>
          {open.length > 0 && <p data-unsure={open.length}><b>{tn(open.length, 'It is not sure about this line:', 'It is not sure about these {n} lines:')}</b> {open.map((l) => `«${l}»`).join(' · ')}</p>}
          <div className="flex flex-wrap gap-2">{shots.map((s, i) => <img key={i} src={s} alt={tr('Photo {n}', { n: i + 1 })} className="max-h-96 rounded border border-slate-200 bg-white" />)}</div>
        </div>
      )}
    </div>
  );
};
