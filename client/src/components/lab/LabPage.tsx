import React, { Suspense, lazy, useRef, useState } from 'react';
import { ArrowLeft, Check, FlaskConical, Link2, Loader2, Presentation } from 'lucide-react';
import { labById } from '@shared/lab/catalog';
import type { SyncedState } from '@shared/types';
import { t as tr } from '../../i18n';
import { startLesson } from '../../utils/lessonActions';
import { LAB_AREAS, LabView, labAbout, labTitle } from '.';
import { LabGallery } from './LabGallery';

const LabChapters = lazy(() => import('../books/LabChapters'));

/** The laboratory on its own page. No account needed, so its link can be given to a class. */
export const LabPage: React.FC<{ id?: string; onOpen: (id: string) => void; onBack: () => void; onCreatedRoom: (code: string, token: string) => void }> = ({ id, onOpen, onBack, onCreatedRoom }) => {
  const lab = id ? labById(id) : undefined;
  const state = useRef<SyncedState>({});
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const area = lab && LAB_AREAS.find((a) => a.id === lab.area);
  const start = async () => {
    if (!lab || !area) return;
    setBusy(true);
    setError(null);
    // A slider moved a moment ago is still on its way.
    await new Promise((r) => setTimeout(r, 120));
    const r = await startLesson({ title: labTitle(lab), subject: area.label, lab: lab.id, labState: state.current });
    if (r.ok) onCreatedRoom(r.value.code, r.value.token);
    else {
      setError(r.error);
      setBusy(false);
    }
  };
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 [--lab-top:52px]">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white">
        <div className="mx-auto flex min-h-[52px] max-w-6xl items-center gap-x-3 gap-y-1.5 px-3 py-1.5 sm:px-4">
          <button type="button" onClick={onBack} aria-label={tr('Back')} className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"><ArrowLeft className="h-4 w-4" /></button>
          <h1 className="min-w-0 flex-1 truncate text-sm font-bold">{lab ? labTitle(lab) : tr('Laboratory')}</h1>
          {lab && (
            <>
              <button
                type="button"
                onClick={() =>
                  void navigator.clipboard?.writeText(window.location.href).then(() => {
                    setCopied(true);
                    window.setTimeout(() => setCopied(false), 2000);
                  }, () => undefined)
                }
                aria-label={tr('Copy link')}
                title={tr('Copy link')}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Link2 className="h-3.5 w-3.5" />}
                <span className="hidden sm:inline">{copied ? tr('Copied') : tr('Copy link')}</span>
              </button>
              <button type="button" disabled={busy} onClick={() => void start()} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60">
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Presentation className="h-3.5 w-3.5" />}
                {tr('Use it in a lesson')}
              </button>
            </>
          )}
        </div>
        {error && <p role="alert" className="border-t border-rose-200 bg-rose-50 px-4 py-2 text-center text-xs font-medium text-rose-800">{error}</p>}
      </header>
      <main className="mx-auto max-w-6xl space-y-4 px-3 py-4 sm:px-4">
        {lab ? (
          <>
            <p className="max-w-3xl text-sm text-slate-600">{labAbout(lab)}</p>
            <div className="rounded-2xl border border-slate-200 bg-white shadow-surface">
              <LabView key={lab.id} id={lab.id} onState={(s) => (state.current = s)} />
            </div>
            <Suspense fallback={null}><LabChapters lab={lab} /></Suspense>
          </>
        ) : (
          <>
            {id && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">{tr('There is no such experiment. Here are all of them.')}</p>}
            <LabGallery onPick={onOpen} />
          </>
        )}
      </main>
    </div>
  );
};

/** The home page's Laboratory tab. */
export const LabTab: React.FC<{ onOpen: (id: string) => void }> = ({ onOpen }) => (
  <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-surface sm:p-6">
    <div className="flex items-start gap-3">
      <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700"><FlaskConical className="h-5 w-5" /></span>
      <div>
        <h1 className="text-lg font-bold tracking-tight text-slate-900">{tr('Laboratory')}</h1>
        <p className="text-sm text-slate-600">{tr('Experiments you change with a slider. Try them alone, or put them on the board and the whole class sees your settings.')}</p>
      </div>
    </div>
    <LabGallery onPick={onOpen} />
  </section>
);
