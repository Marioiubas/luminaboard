import React from 'react';
import { WifiOff } from 'lucide-react';
import { t } from '../i18n';

/** This network already has all the connections it may have: said plainly, with a way to try again. */
export const NetworkFull: React.FC<{ onRetry: () => void; /** The class is on the screen already: a strip above it. */ strip?: boolean; onExit?: () => void }> = ({ onRetry, strip, onExit }) => {
  const again = (
    <button type="button" onClick={onRetry} className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg bg-indigo-600 px-4 text-xs font-semibold text-white hover:bg-indigo-700">
      {t('Try again now')}
    </button>
  );
  if (strip) {
    return (
      <div role="alert" className="fixed inset-x-3 top-14 z-[70] mx-auto flex max-w-xl items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-900 shadow-float">
        <WifiOff className="h-5 w-5 shrink-0" />
        <span className="min-w-0 flex-1">{t('Too many devices are connected from this network. We keep trying by ourselves.')}</span>
        {again}
      </div>
    );
  }
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <div role="alert" className="w-full max-w-md space-y-4 rounded-2xl border border-amber-200 bg-white p-6 text-center shadow-modal">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-700">
          <WifiOff className="h-6 w-6" />
        </div>
        <h2 className="text-base font-semibold text-slate-900">{t('No free place on this network')}</h2>
        <p className="text-[13px] leading-relaxed text-slate-600">{t('Too many devices from your school are connected at the same moment. You will come in by yourself as soon as one leaves. Closing tabs you do not need helps, and so does mobile data.')}</p>
        <div className="flex justify-center gap-2">
          {again}
          {onExit && (
            <button type="button" onClick={onExit} className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              {t('Back')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
