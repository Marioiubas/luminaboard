import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { LESSON_TITLES } from '@shared/lesson/ready';
import { MAX_SAY, type Again, type LessonNumbers, type PilotReport as Report } from '@shared/pilot';
import { t as tr } from '../../i18n';
import { teacherHeaders } from '../../utils/aiSettingsStorage';
import { MAIN, SIDE, api } from '../exam/examApi';

interface Look { numbers: LessonNumbers; school: string; sent?: Report }

/** At the end of a lesson of the trial: three questions, and the numbers the classroom already has. */
const PilotReport: React.FC<{ roomCode: string; pilot: string; onClose: () => void }> = ({ roomCode, pilot, onClose }) => {
  const headers = useMemo(() => teacherHeaders(roomCode), [roomCode]);
  const url = `/api/rooms/${encodeURIComponent(roomCode)}/pilot-report`;
  const [look, setLook] = useState<Look | null>(null);
  const [stopped, setStopped] = useState<boolean | null>(null);
  const [lost, setLost] = useState('');
  const [again, setAgain] = useState<Again | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.focus(); }, []);
  useEffect(() => {
    void api<Look>(url, { pilot, look: true }, headers).then((r) => {
      if (!r.ok) return setError(r.error);
      setLook(r.value);
      const s = r.value.sent;
      if (s) { setStopped(s.stopped); setLost(String(s.lost)); setAgain(s.again); setNote(s.note ?? ''); }
    });
  }, [url, pilot, headers]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const r = await api(url, { pilot, stopped, lost: Number(lost), again, note }, headers);
    setBusy(false);
    setError(r.ok ? null : r.error);
    if (r.ok) setDone(true);
  };
  const pick = (on: boolean) => `min-h-[44px] flex-1 rounded-lg border px-3 text-sm font-medium ${on ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'}`;
  const n = look?.numbers;
  return (
    <div className="fixed inset-0 z-[80] flex items-stretch justify-center bg-slate-900/50 sm:items-center sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={tr('Report this lesson')} data-pilot-report className="flex w-full max-w-lg flex-col overflow-y-auto bg-white text-slate-900 outline-none sm:max-h-[90vh] sm:rounded-2xl">
        <header className="flex items-center gap-3 border-b border-slate-200 px-4 py-3 sm:px-5">
          <h2 className="flex-1 text-lg font-bold">{tr('Report this lesson')}</h2>
          <button type="button" onClick={onClose} aria-label={tr('Close')} className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"><X className="h-4 w-4" /></button>
        </header>
        {done ? (
          <div className="space-y-4 p-4 sm:p-5" data-reported>
            <p role="status">{tr('Thank you. The report has been sent.')}</p>
            <button type="button" onClick={onClose} className={MAIN}>{tr('Close')}</button>
          </div>
        ) : (
          <form onSubmit={(e) => void send(e)} className="space-y-5 p-4 text-sm sm:p-5">
            {look?.sent && <p className="rounded-lg bg-indigo-50 px-3 py-2 text-indigo-950">{tr('You have already reported this lesson. What you send now takes its place.')}</p>}
            <fieldset className="space-y-2">
              <legend className="font-semibold">{tr('Did a technical problem stop the lesson?')}</legend>
              <div className="flex gap-2"><button type="button" aria-pressed={stopped === false} data-stopped="no" onClick={() => setStopped(false)} className={pick(stopped === false)}>{tr('No')}</button><button type="button" aria-pressed={stopped === true} data-stopped="yes" onClick={() => setStopped(true)} className={pick(stopped === true)}>{tr('Yes')}</button></div>
            </fieldset>
            <label className="block font-semibold">{tr('About how many minutes were lost to technical problems?')}
              <input value={lost} inputMode="numeric" data-lost onChange={(e) => setLost(e.target.value.replace(/\D/g, '').slice(0, 3))} className="mt-1.5 block h-11 w-24 rounded-lg border border-slate-300 px-3 text-base font-normal" />
            </label>
            <fieldset className="space-y-2">
              <legend className="font-semibold">{tr('Would you teach this lesson the same way again?')}</legend>
              <div className="flex flex-wrap gap-2">{([['yes', tr('Yes')], ['changes', tr('Yes, with changes')], ['no', tr('No')]] as Array<[Again, string]>).map(([k, name]) => <button key={k} type="button" aria-pressed={again === k} data-again={k} onClick={() => setAgain(k)} className={pick(again === k)}>{name}</button>)}</div>
            </fieldset>
            <label className="block font-semibold">{tr('What went wrong, or what was missing? (if anything)')}
              <textarea value={note} maxLength={MAX_SAY} rows={3} data-note onChange={(e) => setNote(e.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 p-2.5 text-base font-normal" />
              <span className="font-normal text-slate-600">{tr('Please don’t write students’ names.')}</span>
            </label>
            {n && look && (
              <p className="rounded-lg bg-slate-50 px-3 py-2.5 leading-relaxed text-slate-800" data-numbers>
                {tr('Also sent to {school} and to the owner of LuminaBoard, without names:', { school: look.school })} {tr('students connected: {n}', { n: String(n.students) })}{n.answered !== undefined && `, ${tr('{n} answered', { n: String(n.answered) })}`}{n.ready && `, ${tr('ready lesson «{title}»', { title: LESSON_TITLES[n.ready] ?? n.ready })}`}{n.ideas && `, ${tr('right answers before {before} and after {after} of {asked}', { before: String(n.ideas.before), after: String(n.ideas.after), asked: String(n.ideas.asked) })}`}.
              </p>
            )}
            {error && <p role="alert" className="text-red-700">{error}</p>}
            <div className="flex gap-2">
              <button type="submit" disabled={busy || !look || stopped === null || !lost || !again} data-send className={`${MAIN} !h-11`}>{tr('Send the report')}</button>
              <button type="button" onClick={onClose} className={`${SIDE} !h-11`}>{tr('Cancel')}</button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
export default PilotReport;
