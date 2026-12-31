import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { t } from '../i18n';
import { serverAnswered } from '../utils/serverFlags';

/** A server nobody used for a while needs up to a minute to start. Without a word, the page looks broken. */
const SLOW_MS = 4000;

export const ServerWaking: React.FC = () => {
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    let alive = true;
    const slow = window.setTimeout(() => setWaiting(true), SLOW_MS);
    void serverAnswered().then(() => {
      window.clearTimeout(slow);
      if (alive) setWaiting(false);
    });
    return () => {
      alive = false;
      window.clearTimeout(slow);
    };
  }, []);
  if (!waiting) return null;
  return (
    <div role="status" className="fixed inset-x-3 bottom-4 z-[90] mx-auto flex w-fit max-w-lg items-center gap-3 rounded-xl border border-indigo-200 bg-white px-4 py-3 text-sm font-medium text-slate-800 shadow-float">
      <Loader2 className="h-4 w-4 shrink-0 animate-spin text-indigo-600" />
      <span>{t('The server is starting after a quiet time. It can take up to a minute; there is no need to reload.')}</span>
    </div>
  );
};
