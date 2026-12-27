import React, { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { FitAnswer } from '@shared/exam/tutor';
import { t as tr } from '../../i18n';
import { richTextToHtml } from '../../utils/latex';
import { request } from '../exam/examApi';
import { LabButton } from './kit';

/**
 * What the steps cannot show: whether the formula fits the words, whether the law holds here. Asked only on request,
 * because an AI reads the solution. Give it the text as `key`: an answer is about that text alone.
 */
export const FitsWords: React.FC<{ text: string }> = ({ text }) => {
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<FitAnswer | null>(null);
  const [error, setError] = useState('');
  const leaving = useRef(new AbortController());
  useEffect(() => {
    const mine = (leaving.current = new AbortController());
    return () => mine.abort();
  }, []);
  const ask = async () => {
    const { signal } = leaving.current;
    setBusy(true); setError('');
    const r = await request<FitAnswer>('/api/tutor/fit', { text }, {}, 'POST', signal);
    if (signal.aborted) return;
    setBusy(false);
    if (r.ok) setSaid(r.value); else setError(r.error);
  };
  return (
    <div data-fits={said?.fits ?? ''} className="space-y-1.5">
      {!said && !busy && <LabButton quiet onClick={() => void ask()}>{tr('Ask Lumina for a second look')}</LabButton>}
      {busy && <p className="flex items-center gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin" />{tr('Lumina is reading the exercise…')}</p>}
      {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
      {said && (
        <div className={`space-y-1 rounded-xl border px-3 py-2.5 text-sm text-slate-900 ${said.fits === 'no' ? 'border-amber-200 bg-amber-50' : 'border-slate-200 bg-white'}`}>
          {said.fits === 'yes' && <p>{tr('Lumina read your solution and found no mistake in it.')}</p>}
          {said.fits === 'unsure' && <p>{tr('Lumina is not sure. Write what each letter means, and put your result back into the words of the exercise.')}</p>}
          {said.fits === 'no' && (
            <>
              <p>{said.own ? tr('Look at line {n} again. You wrote:', { n: said.line }) : tr('Look at line {n} again. The exercise says:', { n: said.line })} <q className="font-medium" dangerouslySetInnerHTML={{ __html: richTextToHtml(said.words) }} /></p>
              {said.ask && <p dangerouslySetInnerHTML={{ __html: richTextToHtml(said.ask) }} />}
            </>
          )}
          <p className="text-xs text-slate-600">{tr('This is the opinion of an AI, not a proof. It can be wrong.')}</p>
        </div>
      )}
    </div>
  );
};
