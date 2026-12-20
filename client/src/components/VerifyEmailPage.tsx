import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Loader2, TriangleAlert } from 'lucide-react';
import { confirmEmailToken } from '../utils/authApi';
import { t as tr } from '../i18n';
import { LanguageSwitcher } from './LanguageSwitcher';

/** Opened from the "confirm your email" link: /verify-email?token=… */
export function VerifyEmailPage({ token, onDone }: { token: string; onDone: () => void }) {
  const [state, setState] = useState<{ kind: 'working' } | { kind: 'ok'; domain: string | null } | { kind: 'error'; message: string }>({
    kind: 'working',
  });
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return; // a link works once, so don't send it twice (React dev double effects)
    started.current = true;
    if (!token) {
      setState({ kind: 'error', message: tr('This confirmation link isn’t valid.') });
      return;
    }
    confirmEmailToken(token)
      .then((res) => setState({ kind: 'ok', domain: res.schoolDomain }))
      .catch((err: Error) => setState({ kind: 'error', message: err.message }));
  }, [token]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4">
      <div className="absolute right-4 top-4">
        <LanguageSwitcher />
      </div>
      <div data-testid="verify-email-page" className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-surface">
        {state.kind === 'working' && (
          <p className="flex items-center justify-center gap-2 text-sm text-slate-700">
            <Loader2 className="h-4 w-4 animate-spin" /> {tr('Confirming your email…')}
          </p>
        )}
        {state.kind === 'ok' && (
          <>
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
            <h1 className="mt-3 text-lg font-semibold text-slate-900">{tr('Your email is confirmed')}</h1>
            <p className="mt-1.5 text-sm text-slate-600">
              {state.domain
                ? tr('School memory is now shared with the other teachers at {domain}.', { domain: state.domain })
                : tr('Thanks. Your account is all set.')}
            </p>
          </>
        )}
        {state.kind === 'error' && (
          <>
            <TriangleAlert className="mx-auto h-10 w-10 text-amber-500" />
            <h1 className="mt-3 text-lg font-semibold text-slate-900">{tr('We couldn’t confirm your email')}</h1>
            <p className="mt-1.5 text-sm text-slate-600">{state.message}</p>
          </>
        )}
        {state.kind !== 'working' && (
          <button
            type="button"
            data-testid="verify-email-continue"
            onClick={onDone}
            className="mt-5 inline-flex items-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            {tr('Go to Lumina')}
          </button>
        )}
      </div>
    </div>
  );
}
