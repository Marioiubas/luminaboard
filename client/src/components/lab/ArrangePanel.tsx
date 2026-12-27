import React from 'react';
import { Check as CheckIcon } from 'lucide-react';
import { RESULT, TITLE_MOST, writeLess, type LabLook } from '@shared/lab/look';
import type { SyncedState } from '@shared/types';
import { t as tr } from '../../i18n';
import { LabButton } from './kit';

/** The teacher makes the experiment theirs: its title, what it shows, and who works it. */
export const ArrangePanel: React.FC<{
  look: LabLook;
  title: string;
  /** Names of what the panel of the experiment has now. */
  settings: string[];
  results: string[];
  /** On a live board there is a class. */
  klass: boolean;
  onChange: (patch: SyncedState) => void;
  onDone: () => void;
}> = ({ look, title, settings, results, klass, onChange, onDone }) => {
  const left = new Set(look.less);
  const flip = (name: string) => {
    const next = writeLess(left.has(name) ? look.less.filter((n) => n !== name) : [...look.less, name]);
    if (next !== null) onChange({ _less: next });
  };
  // What was left out is gone from the experiment too: it is listed so that it can come back.
  const all = (now: string[], mark: string) => [...new Set([...now, ...look.less.filter((n) => n.startsWith(RESULT) === Boolean(mark)).map((n) => n.slice(mark.length))])];
  const list = (names: string[], mark: string) => (
    <div className="flex flex-wrap gap-1.5">
      {all(names, mark).map((n) => {
        const on = !left.has(mark + n);
        return (
          <button key={n} type="button" aria-pressed={on} onClick={() => flip(mark + n)} className={`inline-flex min-h-[32px] max-w-full items-center gap-1.5 rounded-lg border px-2.5 text-left text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${on ? 'border-indigo-300 bg-indigo-50 text-indigo-900' : 'border-dashed border-slate-300 bg-white text-slate-500 hover:border-slate-400'}`}>
            <CheckIcon className={`h-3.5 w-3.5 flex-shrink-0 ${on ? '' : 'invisible'}`} />
            <span className="min-w-0 truncate">{n}</span>
          </button>
        );
      })}
    </div>
  );
  const tick = (label: string, help: string, on: boolean, set: (b: boolean) => void) => (
    <label className="flex cursor-pointer items-start gap-2 text-xs text-slate-700">
      <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} className="mt-0.5 h-4 w-4 flex-shrink-0 accent-indigo-600" />
      <span><span className="font-semibold text-slate-900">{label}</span><span className="block leading-snug text-slate-600">{help}</span></span>
    </label>
  );
  return (
    <form onSubmit={(e) => { e.preventDefault(); onDone(); }} className="space-y-3 border-b border-slate-200 bg-slate-50 p-3" data-lab-arrange>
      <div className="flex items-end gap-2">
        <label className="min-w-0 flex-1 text-xs font-medium text-slate-700">
          {tr('Title')}
          <input value={look.title} maxLength={TITLE_MOST} placeholder={title} onChange={(e) => onChange({ _name: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
        </label>
        <LabButton primary quiet type="submit"><CheckIcon className="h-3.5 w-3.5" />{tr('Done')}</LabButton>
      </div>
      {all(settings, '').length > 0 && <section><h4 className="mb-1.5 text-xs font-medium text-slate-700">{tr('Settings that show')}</h4>{list(settings, '')}</section>}
      {all(results, RESULT).length > 0 && <section><h4 className="mb-1.5 text-xs font-medium text-slate-700">{tr('Results that show')}</h4>{list(results, RESULT)}</section>}
      <div className="grid gap-2 sm:grid-cols-2">
        {tick(tr('Only the picture'), tr('No sliders or results: what you drag in the picture still moves.'), look.bare, (b) => onChange({ _bare: b }))}
        {klass && tick(tr('Each student on their own'), tr('They change their own copy. Turn it off and they follow you again.'), look.free, (b) => onChange({ _free: b }))}
      </div>
    </form>
  );
};
