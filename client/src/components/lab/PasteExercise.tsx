import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ClipboardPaste } from 'lucide-react';
import { exercise } from '@shared/lab/exercises';
import { studyText } from '@shared/lab/studyBank';
import type { StudySettings } from '@shared/math/ask';
import type { SyncedState } from '@shared/types';
import { request } from '../exam/examApi';
import { getLang, t as tr } from '../../i18n';
import { richTextToHtml } from '../../utils/latex';
import { LabButton } from './kit';

const lang = getLang() === 'el' ? 'el' : 'en';
export type Pasted = { key: string; check: string[] } | { settings: StudySettings };

/** An exercise of the school book, or the teacher's own, pasted in: the app says it again in its own words, and starts it only when the teacher agrees. */
const PasteExercise: React.FC<{ lab: string; live?: () => SyncedState; onUse: (p: Pasted) => void }> = ({ lab, live, onUse }) => {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [found, setFound] = useState<Pasted | null>(null);
  const leaving = useRef(new AbortController());
  useEffect(() => { const mine = (leaving.current = new AbortController()); return () => mine.abort(); }, []);
  const read = async () => {
    const { signal } = leaving.current;
    setBusy(true); setError(''); setFound(null);
    const spec = live?.().spec;
    const r = await request<Pasted>('/api/lab/read-exercise', { lab, text, lang, ...(spec ? { state: { spec } } : {}) }, {}, 'POST', signal);
    if (signal.aborted) return;
    setBusy(false);
    if (r.ok) setFound(r.value); else setError(r.error);
  };
  const ours = found && ('key' in found ? [exercise(found.key, lab, lang, live?.())?.text ?? ''] : studyText(found.settings, lang));
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (text.trim() && !busy) void read(); }} className="max-w-3xl space-y-2 text-sm text-slate-900" data-paste-exercise>
      <label className="block">
        <span className="font-medium">{tr('An exercise from the book, or your own')}</span>
        <textarea value={text} onChange={(e) => { setText(e.target.value); setFound(null); setError(''); }} rows={3} maxLength={1500} placeholder={tr('Paste or type its text here')} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm leading-relaxed text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
      </label>
      {!found && <LabButton primary type="submit" disabled={!text.trim() || busy}><ClipboardPaste className="h-3.5 w-3.5" />{busy ? tr('Reading it…') : tr('Put it in the experiment')}</LabButton>}
      <p role="alert" className={error ? 'font-medium text-rose-800' : 'sr-only'}>{error}</p>
      <div role="status" className={found ? 'space-y-2 rounded-lg border border-indigo-200 bg-white px-3 py-2.5' : 'sr-only'} data-paste-found>
        {found && ours && (
          <>
            <p className="text-slate-700">{tr('This is how the app understood it. Is it the same exercise?')}</p>
            {ours.map((l) => <p key={l} className="font-medium leading-relaxed" dangerouslySetInnerHTML={{ __html: richTextToHtml(l) }} />)}
            {'check' in found && found.check.length > 0 && <p className="flex items-start gap-1.5 text-amber-900"><AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />{tr('These numbers are not in your text: {x}. You can change them after you start.', { x: found.check.join(' · ') })}</p>}
            <div className="flex flex-wrap gap-1.5">
              <LabButton primary onClick={() => onUse(found)}>{tr('Yes, start it')}</LabButton>
              <LabButton onClick={() => setFound(null)}>{tr('No, change the text')}</LabButton>
            </div>
          </>
        )}
      </div>
    </form>
  );
};
export default PasteExercise;
