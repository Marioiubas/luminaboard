import React, { useCallback, useEffect, useState } from 'react';
import { Copy } from 'lucide-react';
import { t as tr } from '../../i18n';
import { AuthModal } from '../AuthModal';
import { MAIN, SIDE } from './examApi';

export const CopyButton: React.FC<{ text: string; label: string; mark: string }> = ({ text, label, mark }) => {
  const [said, setSaid] = useState<'copied' | 'no' | null>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setSaid('copied');
    } catch {
      setSaid('no');
    }
    window.setTimeout(() => setSaid(null), 4000);
  };
  return <button type="button" data-copy={mark} onClick={() => void copy()} className={`${SIDE} !h-10`}><Copy className="h-4 w-4" /><span role="status">{said === 'copied' ? tr('Copied') : said === 'no' ? tr('It can’t be copied here. Select it by hand.') : label}</span></button>;
};

/** What only the owner of the site may read. `stopped`: what to show instead, with the way in. */
export function useOwned<T>(url: string, about?: string): { all: T | null; load: () => Promise<void>; stopped: React.ReactNode } {
  const [all, setAll] = useState<T | null>(null);
  const [stop, setStop] = useState<{ status: number; error: string } | null>(null);
  const [account, setAccount] = useState<string | null>(null);
  const [signIn, setSignIn] = useState(false);
  const load = useCallback(async () => {
    setStop(null);
    try {
      const res = await fetch(url, { credentials: 'include' });
      const data = (await res.json().catch(() => ({}))) as T & { error?: string; account?: string };
      if (res.ok) return setAll(data);
      setAccount(data.account ?? null);
      setStop({ status: res.status, error: data.error || tr('Something went wrong. Try again.') });
    } catch {
      setStop({ status: 0, error: tr('No connection. Try again.') });
    }
  }, [url]);
  useEffect(() => void load(), [load]);
  const stopped = (
    <>
      {!all && !stop && <p className="text-sm text-slate-600">{tr('Loading…')}</p>}
      {stop && (
        <div className="space-y-3 text-sm" data-stop={stop.status}>
          {about && <p className="max-w-2xl text-slate-700">{about}</p>}
          <p role="alert">{stop.error}</p>
          {stop.status === 401 && <button type="button" onClick={() => setSignIn(true)} className={MAIN}>{tr('Sign In')}</button>}
          {stop.status === 0 && <button type="button" onClick={() => void load()} className={SIDE}>{tr('Try again')}</button>}
          {account && (
            <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4" data-setup>
              <p>{tr('No account is the owner yet. If the site is yours, add this variable to the server (on Render: Environment) and open this page again:')}</p>
              <p className="flex flex-wrap items-center gap-2"><code className="break-all rounded bg-slate-100 px-2 py-1 font-mono text-[13px]">OWNER_ACCOUNT={account}</code></p>
              <CopyButton text={account} label={tr('Copy the value')} mark="account" />
            </div>
          )}
        </div>
      )}
      <AuthModal isOpen={signIn} onClose={() => setSignIn(false)} onSuccess={() => { setSignIn(false); void load(); }} />
    </>
  );
  return { all, load, stopped };
}
