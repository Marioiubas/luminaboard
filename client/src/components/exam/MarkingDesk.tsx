import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, Loader2 } from 'lucide-react';
import type { MarkingDesk as Desk, Marking, SheetToMark } from '@shared/exam/marking';
import type { Remark } from '@shared/exam/essay';
import { t as tr, tn } from '../../i18n';
import { MarkerPhotos } from '../photo/SheetPhotos';
import { EssayRemarks } from './EssayText';
import { ExamSheet } from './ExamSheet';
import { isPaper } from './subjects';
import { ItemResult, num } from './ExamMarks';
import { MAIN, api } from './examApi';
import { REMARKS_IN } from '@shared/exam/types';

const totalOf = (m: Marking) => Math.round(Object.values(m.by).reduce((a, v) => a + v, 0) * 100) / 100;

/** Sheets to mark. The teacher is the first marker; the second and third come with a link and see numbers, not names. */
export const MarkingDesk: React.FC<{ paperId: string; link?: string; headers?: Record<string, string>; onChange?: () => void }> = ({ paperId, link, headers, onChange }) => {
  const q = link ? `?s=${encodeURIComponent(link)}` : '';
  const [desk, setDesk] = useState<Desk | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const r = await api<Desk>(`/api/exams/${encodeURIComponent(paperId)}/marking${q}`, undefined, headers);
    if (r.ok) { setDesk(r.value); setError(null); } else setError(r.status === 404 && link ? tr('This link no longer works. Ask your colleague for a new one.') : r.error);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paperId, q]);
  useEffect(() => void load(), [load]);

  const set = (id: string, mine: Marking) => setDesk((d) => d && { ...d, sheets: d.sheets.map((s) => (s.id === id ? { ...s, mine } : s)) });
  // One at a time and in order: two quick changes must not pass each other on the way.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const save = (s: SheetToMark, by: Record<string, number>, done: boolean, remarks = s.mine.remarks): Promise<boolean> => {
    set(s.id, { ...s.mine, by, done, remarks });
    setBusy(true);
    const mine = queue.current.then(async () => {
      const r = await api<{ mine: Marking }>(`/api/exams/${encodeURIComponent(paperId)}/marking/${s.id}${q}`, { by, done, ...(remarks ? { remarks } : {}) }, headers);
      if (r.ok) onChange?.();
      else {
        await load();
        setError(r.status === 0 ? tr('No connection. This mark was not saved.') : r.error);
      }
      return r.ok;
    });
    queue.current = mine;
    void mine.then(() => { if (queue.current === mine) setBusy(false); });
    return mine.then((ok) => { if (ok) setError(null); return ok; });
  };

  if (!desk) return error ? <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-900">{error}</p> : <p className="flex items-center gap-2 py-8 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin" />{tr('Loading…')}</p>;
  const s = desk.sheets.find((x) => x.id === open);
  const nameOf = (x: SheetToMark) => (x.name ? `${x.name} (${x.no})` : tr('Sheet {n}', { n: String(x.no) }));
  if (!s) {
    return (
      <div className="space-y-3" data-desk={desk.marker}>
        {error && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-900">{error}</p>}
        <p className="text-sm text-slate-600">{desk.marker === 1 ? tr('The app has filled in the marks it could work out. Check them and give the rest.') : tr('Mark each sheet on your own. You see its number, not whose it is, and not the marks of others.')}</p>
        {!desk.sheets.length && <p className="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-600">{desk.marker === 3 ? tr('No sheet needs a third marker now.') : tr('Nobody has handed in yet.')}</p>}
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {desk.sheets.map((x) => (
            <li key={x.id}>
              <button type="button" data-sheet={x.no} onClick={() => setOpen(x.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm hover:bg-slate-50">
                <span className="min-w-0 flex-1 truncate font-medium">{nameOf(x)}</span>
                {x.photos && <span className="text-xs text-slate-600" data-photo-count>{tn(Object.values(x.photos).reduce((k, all) => k + all.length, 0), '1 photo', '{n} photos')}</span>}
                <span className="tabular-nums text-slate-700">{num(totalOf(x.mine))} / {desk.view.marks}</span>
                {x.mine.done ? <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800"><Check className="h-3.5 w-3.5" />{tr('Finished')}</span> : <span className="text-xs text-slate-500">{tr('Not finished')}</span>}
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  }
  const marks = new Map(s.result.marks.map((m) => [m.id, m]));
  const left = s.result.marks.filter((m) => !(m.id in s.mine.by)).length;
  const fixed = desk.released && desk.marker !== 1;
  const locked = s.mine.done || fixed;
  const ask = async (item: string): Promise<Remark[] | string> => {
    const r = await api<{ remarks: Remark[] }>(`/api/exams/${encodeURIComponent(paperId)}/marking/${s.id}/remarks${q}`, { item }, headers);
    return r.ok ? r.value.remarks : r.error;
  };
  return (
    <div className="space-y-3" data-marking={s.no}>
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2">
        <button type="button" onClick={() => setOpen(null)} aria-label={tr('All sheets')} className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"><ArrowLeft className="h-4 w-4" /></button>
        <b className="min-w-0 flex-1 truncate text-sm">{nameOf(s)}</b>
        <span className="text-sm font-semibold tabular-nums" data-sum>{num(totalOf(s.mine))} / {desk.view.marks}</span>
        {left > 0 ? <span className="text-xs text-slate-600">{tr('{n} still without a mark', { n: left })}</span> : (
          <button type="button" disabled={busy || fixed} data-finish onClick={() => void save(s, s.mine.by, !s.mine.done).then((ok) => { if (ok && !s.mine.done) setOpen(null); })} className={`${MAIN} !h-9`}>{s.mine.done ? tr('Change marks') : tr('Finished')}</button>
        )}
      </div>
      {error && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-900">{error}</p>}
      <ExamSheet signs={[]} questions={desk.view.questions} paper={isPaper(desk.view.scope)} answers={s.answers} locked onAnswer={() => undefined} remarks={s.mine.remarks}
        after={(item) => { const m = marks.get(item.id); const said = s.answers[item.id]; const taken = s.photos?.[item.id]; return m && <>{taken && <MarkerPhotos key={s.id} photos={taken} url={`/api/exams/${encodeURIComponent(paperId)}/marking/${s.id}`} q={q} headers={headers} />}{item.typed && typeof said === 'string' && <EssayRemarks id={item.id} text={said} remarks={s.mine.remarks?.[item.id] ?? []} onChange={locked ? undefined : (rs) => void save(s, s.mine.by, false, { ...s.mine.remarks, [item.id]: rs })} ask={locked || !REMARKS_IN.includes(desk.view.subjectId) ? undefined : () => ask(item.id)} askLabel={tr('Suggestions from Lumina')} />}<ItemResult m={m} all given={s.mine.by[item.id]} onGive={locked ? undefined : (v) => { const by = { ...s.mine.by }; if (v === null) delete by[item.id]; else by[item.id] = v; void save(s, by, false); }} /></>; }} />
    </div>
  );
};

/** The page behind a marker's link. */
export const MarkingPage: React.FC<{ id: string; link: string }> = ({ id, link }) => (
  <div className="min-h-screen bg-slate-50 text-slate-900">
    <header className="border-b border-slate-200 bg-white"><h1 className="mx-auto max-w-4xl px-4 py-4 text-sm font-bold">{tr('Marking a class paper')}</h1></header>
    <main className="mx-auto max-w-4xl px-3 py-4 sm:px-4"><MarkingDesk paperId={id} link={link} /></main>
  </div>
);
export default MarkingPage;
