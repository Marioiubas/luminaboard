import React, { useState } from 'react';
import type { ClientWSMessage, StudentPresence } from '@shared/types';
import { t, tn } from '../i18n';

/** The queue of raised hands over the board, for the teacher: who is first, give the floor, lower them all. */
export const RaisedHands: React.FC<{ hands: StudentPresence[]; send: (msg: ClientWSMessage) => void }> = ({ hands, send }) => {
  const [open, setOpen] = useState(false);
  if (!hands.length) return null;
  const many = tn(hands.length, '{n} hand up', '{n} hands up');
  return (
    <div className="relative">
      <span role="status" className="sr-only">{many}</span>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={many}
        className="inline-flex h-8 max-w-[240px] items-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-3 text-xs font-semibold text-sky-900 shadow-float hover:bg-sky-100 transition-colors"
      >
        <span aria-hidden>✋</span>
        <span className="truncate">{hands.length === 1 ? hands[0].name : many}</span>
      </button>
      {open && (
        <div className="absolute left-0 top-10 w-64 rounded-xl border border-slate-200 bg-white p-2 shadow-float">
          <ol className="custom-scrollbar max-h-60 space-y-1 overflow-y-auto" aria-label={many}>
            {hands.map((s, i) => (
              <li key={s.clientId} className="flex items-center gap-2 rounded-lg bg-slate-50 px-2 py-1.5 text-xs">
                <span className="w-4 text-right font-semibold tabular-nums text-slate-500">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate font-semibold text-slate-800">{s.name}</span>
                <button
                  type="button"
                  onClick={() => send({ type: 'hand:lower', clientId: s.clientId, call: true })}
                  className="min-h-7 rounded-md bg-indigo-600 px-2 text-[11px] font-semibold text-white hover:bg-indigo-700"
                >
                  {t('Give the floor')}
                </button>
              </li>
            ))}
          </ol>
          <button
            type="button"
            onClick={() => { send({ type: 'hand:lower', clientId: null }); setOpen(false); }}
            className="mt-2 h-8 w-full rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            {t('Lower all hands')}
          </button>
        </div>
      )}
    </div>
  );
};
