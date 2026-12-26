import React, { useRef, useState } from 'react';
import { Copy } from 'lucide-react';
import { t as tr } from '../../i18n';
import { SIDE } from './examApi';

export const CopyLink: React.FC<{ url: string; label: string; id: string }> = ({ url, label, id }) => {
  const [done, setDone] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  return (
    <div>
      <span className="text-xs font-medium text-slate-600">{label}</span>
      <div className="mt-1 flex gap-2">
        <input ref={field} readOnly value={url} data-link={id} aria-label={label} onFocus={(e) => e.target.select()} className="h-9 min-w-0 flex-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs" />
        <button type="button" className={`${SIDE} !h-9 !px-3 !text-xs`} onClick={() => { void navigator.clipboard?.writeText(url).then(() => setDone(true), () => field.current?.select()); }}><Copy className="h-3.5 w-3.5" />{done ? tr('Copied') : tr('Copy')}</button>
      </div>
    </div>
  );
};
