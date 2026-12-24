import React from 'react';
import { t as tr } from '../i18n';
import { showSaved, useSaved } from '../utils/saved';

/** Only when a safe copy is late, or a server stopped before it could say that one was made. */
export const SavedNotice: React.FC = () => {
  const state = useSaved();
  if (!state) return null;
  return (
    <div role="status" data-saved={state} className="fixed inset-x-3 bottom-3 z-[120] mx-auto flex max-w-lg flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 shadow-lg print:hidden">
      <p className="min-w-0 flex-1 basis-56">{state === 'late' ? tr('Your last changes are not in the safe copy yet. Keep this page open.') : tr('The server restarted before it could confirm your last changes. Load the page again and check that they are there.')}</p>
      {state === 'check' && (
        <span className="flex gap-2">
          <button type="button" onClick={() => showSaved(null)} className="h-9 rounded-lg px-3 font-semibold hover:bg-amber-100">{tr('Close')}</button>
          <button type="button" onClick={() => window.location.reload()} className="h-9 rounded-lg bg-amber-900 px-3 font-semibold text-white hover:bg-amber-950">{tr('Load again')}</button>
        </span>
      )}
    </div>
  );
};
