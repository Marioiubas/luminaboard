import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Copy, Loader2, Plus, X } from 'lucide-react';
import type { ClassPaper, FinalMark } from '@shared/exam/marking';
import { itemMarks } from '@shared/exam/marking';
import { commonMistakes, type CommonMistake } from '@shared/exam/mistakes';
import { addScores, sectionScores } from '@shared/exam/scores';
import { placeName, type ExamPlace } from '@shared/exam/places';
import type { ExamResult } from '@shared/exam/types';
import type { MarkingDesk as Desk } from '@shared/exam/marking';
import { t as tr, tn } from '../../i18n';
import { RichText } from '../../utils/richMath';
import { teacherHeaders } from '../../utils/aiSettingsStorage';
import { SectionTable, num } from './ExamMarks';
import { MarkingDesk } from './MarkingDesk';
import { ScopeOptions, firstScope } from './ScopeOptions';
import { MAIN, SIDE, api } from './examApi';
import { examGroups, examSubjectName as nameOf, onceEach } from './subjects';
import { Dialog } from '../Dialog';

interface SubjectRow { id: string; parts: string[]; sections: Array<ExamPlace & { questions: number }> }
/** Common mistakes on the page: more than these are not a subject for one lesson. */
const SHOWN = 8;
const LINK = 'text-xs font-semibold text-indigo-700 hover:underline';
const FIELD = 'mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal';

const CopyLink: React.FC<{ url: string; label: string; id: string }> = ({ url, label, id }) => {
  const [done, setDone] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  return (
    <div>
      <span className="text-xs font-medium text-slate-600">{label}</span>
      <div className="mt-1 flex gap-2">
        <input ref={field} readOnly value={url} data-link={id} aria-label={label} onFocus={(e) => e.target.select()} className="h-9 min-w-0 flex-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs" />
        <button type="button" className={`${SIDE} !h-9 !px-3 !text-xs`} onClick={() => { void navigator.clipboard?.writeText(url).then(() => setDone(true), () => field.current?.select()); }}><Copy className="h-3.5 w-3.5" />{done ? tr('Copied') : tr('Copy')}</button>
      </div>
    </div>
  );
};

const FinalCell: React.FC<{ f: FinalMark }> = ({ f }) =>
  f.state === 'done' ? <b className="tabular-nums">{num(f.mark!)} / 20</b> : <span className={`text-xs ${f.state === 'third' ? 'font-semibold text-amber-900' : 'text-slate-500'}`}>{f.state === 'third' ? tr('Needs a third marker') : tr('Being marked')}</span>;

/** Papers for this class: give one, follow who writes, mark, give the marks. */
export interface HomeworkWish { subject: string; ref: string; title: string }
export const ClassExamsModal: React.FC<{ roomCode: string; subject?: string; wish?: HomeworkWish | null; onClose: () => void }> = ({ roomCode, subject, wish, onClose }) => {
  const headers = useMemo(() => teacherHeaders(roomCode), [roomCode]);
  const base = `/api/rooms/${encodeURIComponent(roomCode)}/exams`;
  const [papers, setPapers] = useState<ClassPaper[] | null>(null);
  const [rows, setRows] = useState<SubjectRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [view, setView] = useState<'list' | 'new' | 'marking'>(wish ? 'new' : 'list');
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState<string | null>(null);
  const [scores, setScores] = useState<ReturnType<typeof sectionScores>>([]);
  const [mistakes, setMistakes] = useState<CommonMistake[]>([]);
  const [form, setForm] = useState({ subject: wish?.subject ?? '', scope: wish?.ref ?? 'full', title: wish?.title ?? '', timed: !wish, two: false, approved: false, twice: false });

  const load = useCallback(async () => {
    const r = await api<{ papers: ClassPaper[] }>(base, undefined, headers);
    if (r.ok) { setPapers(r.value.papers); setError(null); } else setError(r.error);
  }, [base, headers]);
  useEffect(() => {
    void load();
    void api<{ subjects: SubjectRow[] }>('/api/exam/subjects').then((r) => {
      if (!r.ok) return;
      const once = onceEach(r.value.subjects);
      setRows(once);
      const like = once.find((s) => subject && nameOf(s.id).slice(0, 5).toLowerCase() === subject.slice(0, 5).toLowerCase());
      setForm((f) => (f.subject ? f : { ...f, subject: (like ?? once[0])?.id || '', scope: firstScope(like ?? once[0]) }));
    });
  }, [load, subject]);
  // Who has started and who has handed in changes while the class writes.
  useEffect(() => { const t = window.setInterval(() => { if (!document.hidden) void load(); }, 10_000); return () => window.clearInterval(t); }, [load]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);

  const paper = papers?.find((p) => p.id === openId);
  const finished = paper?.sheets.filter((s) => s.final.state === 'done').length ?? 0;
  const handed = paper?.sheets.filter((s) => s.handedAt).length ?? 0;
  // The mistakes several students made, from every sheet handed in. Marks by section, from the sheets whose marks are final.
  useEffect(() => {
    if (!paper || !handed || view !== 'list') { setScores([]); setMistakes([]); return; }
    let on = true;
    void api<Desk>(`/api/exams/${paper.id}/marking`, undefined, headers).then((r) => {
      if (!on || !r.ok) return;
      setMistakes(commonMistakes(paper.view.questions, r.value.sheets));
      const results = new Map<string, ExamResult>(r.value.sheets.map((s) => [s.id, s.result]));
      setScores(addScores(paper.sheets.filter((s) => s.final.state === 'done' && results.has(s.id)).map((s) => sectionScores(paper.view.questions, results.get(s.id)!.marks, itemMarks(s.markings, s.final.used)))));
    });
    return () => { on = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paper?.id, handed, finished, view]);

  const put = (p: ClassPaper) => setPapers((all) => all && (all.some((x) => x.id === p.id) ? all.map((x) => (x.id === p.id ? p : x)) : [p, ...all]));
  const act = async (url: string, body: unknown, method: string) => {
    setBusy(true);
    const r = await api<{ paper?: ClassPaper }>(url, body, headers, method);
    setBusy(false);
    setSure(null);
    if (!r.ok) return setError(r.error);
    setError(null);
    if (r.value.paper) put(r.value.paper);
    return r.value;
  };
  const create = async () => {
    const r = await act(base, { subject: form.subject, scope: form.scope, title: form.title || nameOf(form.subject), timed: form.timed, markers: form.two ? 2 : 1, approved: form.approved && (form.twice ? 'two' : true), seed: 1 + Math.floor(Math.random() * 999_998) }, 'POST');
    if (r?.paper) { setOpenId(r.paper.id); setView('list'); }
  };
  const link = (viewName: string, p: ClassPaper, token: string) => `${window.location.origin}/?view=${viewName}&id=${p.id}&s=${token}`;
  const sections = rows.find((r) => r.id === form.subject)?.sections.filter((s) => s.questions >= 2) ?? [];
  const back = view !== 'list' ? () => setView('list') : openId ? () => setOpenId(null) : null;
  const unfinished = paper?.sheets.filter((s) => s.handedAt && s.final.state !== 'done').length ?? 0;

  return (
    <Dialog onClose={onClose} className="fixed inset-0 z-[80] flex items-stretch justify-center bg-slate-900/50 sm:p-4" label={tr('Class papers')} data-class-exams>
      <div className="flex w-full max-w-4xl flex-col overflow-hidden bg-slate-50 text-slate-900 sm:rounded-2xl">
        <header className="flex min-h-[56px] items-center gap-3 border-b border-slate-200 bg-white px-4">
          {back && <button type="button" onClick={back} aria-label={tr('Back')} className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"><ArrowLeft className="h-4 w-4" /></button>}
          <h2 className="min-w-0 flex-1 truncate text-base font-bold">{view === 'new' ? tr('New paper') : paper?.title ?? tr('Class papers')}</h2>
          <button type="button" onClick={onClose} aria-label={tr('Close')} className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </header>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
          {error && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-900">{error}</p>}
          {view === 'new' && (
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-sm font-medium">{tr('Subject')}
                  <select value={form.subject} data-new-subject onChange={(e) => setForm({ ...form, subject: e.target.value, scope: firstScope(rows.find((r) => r.id === e.target.value)) })} className={FIELD}>{examGroups(rows).map((g) => <optgroup key={g.title} label={g.title}>{g.rows.map((r) => <option key={r.id} value={r.id}>{nameOf(r.id)}</option>)}</optgroup>)}</select>
                </label>
                <label className="text-sm font-medium">{tr('What to write')}
                  <select value={form.scope} data-new-scope onChange={(e) => setForm({ ...form, scope: e.target.value })} className={FIELD}>
                    <ScopeOptions row={rows.find((r) => r.id === form.subject)} />
                    <optgroup label={tr('Practice on one section')}>{sections.map((s) => <option key={s.ref} value={s.ref}>{placeName(s)}</option>)}</optgroup>
                  </select>
                </label>
                <label className="text-sm font-medium sm:col-span-2">{tr('Title')}
                  <input value={form.title} maxLength={120} data-new-title placeholder={form.subject ? nameOf(form.subject) : ''} onChange={(e) => setForm({ ...form, title: e.target.value })} className={FIELD} />
                </label>
              </div>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.timed} data-new-timed onChange={(e) => setForm({ ...form, timed: e.target.checked })} className="h-4 w-4 rounded border-slate-300 text-indigo-600" />{tr('With a clock, from the moment each student starts')}</label>
              <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={form.two} data-new-two onChange={(e) => setForm({ ...form, two: e.target.checked })} className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600" /><span>{tr('Two markers, as in the national exams')}<span className="block text-xs text-slate-600">{tr('A colleague marks with a link, without names. If the two are more than 12 of 100 marks apart, a third marks too and the two highest count.')}</span></span></label>
              <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={form.approved} data-new-approved onChange={(e) => setForm({ ...form, approved: e.target.checked })} className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600" /><span>{tr('Only questions a teacher of the subject has read and approved')} <a href="/?view=coverage" target="_blank" rel="noopener noreferrer" className="font-medium text-indigo-700 hover:underline">{tr('How many there are')}</a></span></label>
              {form.approved && <label className="ml-6 flex items-start gap-2 text-sm"><input type="checkbox" checked={form.twice} data-new-twice onChange={(e) => setForm({ ...form, twice: e.target.checked })} className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600" />{tr('Approved by two teachers, each on their own')}</label>}
              <button type="button" disabled={busy || !form.subject} data-create onClick={() => void create()} className={MAIN}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}{tr('Make the paper')}</button>
            </div>
          )}
          {view === 'marking' && paper && <MarkingDesk paperId={paper.id} headers={headers} onChange={() => void load()} />}
          {view === 'list' && !paper && (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <p className="min-w-0 flex-1 basis-60 text-sm text-slate-600">{tr('Give the class a paper in the form of the official exam. The app marks what it can work out; you mark the rest.')}</p>
                <button type="button" data-new onClick={() => setView('new')} className={MAIN}><Plus className="h-4 w-4" />{tr('New paper')}</button>
              </div>
              {!papers && !error && <p className="flex items-center gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin" />{tr('Loading…')}</p>}
              {papers && !papers.length && <p className="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-600">{tr('No papers yet.')}</p>}
              <ul className="space-y-2">
                {papers?.map((p) => (
                  <li key={p.id}><button type="button" data-paper={p.id} onClick={() => setOpenId(p.id)} className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-slate-200 bg-white px-4 py-3 text-left text-sm hover:border-indigo-300">
                    <b className="min-w-0 flex-1 basis-48 truncate">{p.title}</b>
                    <span className="text-slate-600">{tr('{n} of {of} handed in', { n: p.sheets.filter((s) => s.handedAt).length, of: p.sheets.length })}</span>
                    <span className="text-xs text-slate-500">{p.auto ? tr('Group work') : p.released ? tr('Marks given') : p.open ? tr('Open') : tr('Closed')}</span>
                  </button></li>
                ))}
              </ul>
            </>
          )}
          {view === 'list' && paper && (
            <>
              <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
                <p className="text-sm text-slate-600">{paper.view.subject}, {tr('{n} marks', { n: paper.view.marks })}{paper.timed ? `, ${tr('{n} minutes', { n: paper.view.minutes })}` : ''}</p>
                <CopyLink id="students" label={tr('Link for the students')} url={link('class-exam', paper, paper.shareToken)} />
                {paper.markers === 2 && <CopyLink id="second" label={tr('Link for the second marker')} url={link('marking', paper, paper.markerTokens[2])} />}
                {paper.sheets.some((s) => s.final.state === 'third' || s.markings[3]) && <CopyLink id="third" label={tr('Link for the third marker')} url={link('marking', paper, paper.markerTokens[3])} />}
                <div className="flex flex-wrap gap-2">
                  <button type="button" data-mark-sheets onClick={() => setView('marking')} className={MAIN}>{tr('Mark the sheets')}</button>
                  <button type="button" disabled={busy} data-toggle-open onClick={() => void act(`/api/exams/${paper.id}`, { open: !paper.open }, 'PATCH')} className={SIDE}>{paper.open ? tr('Close to new students') : tr('Open again')}</button>
                  <button type="button" disabled={busy || !finished} data-release onClick={() => void act(`/api/exams/${paper.id}`, { released: !paper.released }, 'PATCH')} className={SIDE}>{paper.released ? tr('Take the marks back') : tr('Give the marks to the students')}</button>
                </div>
                {!paper.released && finished > 0 && unfinished > 0 && <p className="text-xs text-slate-600">{tn(unfinished, 'One sheet is not finished. Its student will see the marks when it is.', '{n} sheets are not finished. Their students will see the marks when they are.')}</p>}
              </section>
              {scores.length > 0 && (
                <section className="rounded-2xl border border-slate-200 bg-white p-4"><h3 className="text-sm font-bold">{tr('The class by section of the book')}</h3><SectionTable subjectId={paper.view.subjectId} scores={scores} /></section>
              )}
              {mistakes.length > 0 && (
                <section className="rounded-2xl border border-slate-200 bg-white p-4" data-common-mistakes>
                  <h3 className="text-sm font-bold">{tr('Mistakes several students made')}</h3>
                  <ul className="mt-1 divide-y divide-slate-100">
                    {mistakes.slice(0, SHOWN).map((m) => (
                      <li key={`${m.item} ${m.kind} ${m.text}`} className="flex gap-3 py-2.5 text-sm">
                        <span className="w-14 shrink-0 font-semibold tabular-nums" aria-label={tr('{n} of {of} students', { n: m.n, of: m.of })}>{m.n}/{m.of}</span>
                        <div className="min-w-0 flex-1">
                          <p className="line-clamp-2 text-xs text-slate-600"><b>{m.item}.</b> <RichText text={m.ask} /></p>
                          <p className="mt-0.5 overflow-x-auto">{m.kind === 'chose' && `${tr('They chose')}: `}{m.kind === 'line' && `${tr('They judged this wrongly')}: `}<RichText text={m.text} /></p>
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              <section className="rounded-2xl border border-slate-200 bg-white p-4">
                <h3 className="text-sm font-bold">{tr('Students')}</h3>
                {!paper.sheets.length && <p className="mt-2 text-sm text-slate-600">{tr('Nobody has started yet.')}</p>}
                <ul className="mt-1 divide-y divide-slate-100" data-sheets>
                  {paper.sheets.map((s) => (
                    <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5 text-sm" data-student={s.name}>
                      <span className="min-w-0 flex-1 basis-40 truncate font-medium">{s.name} <span className="font-normal text-slate-500">({s.no})</span></span>
                      {paper.markers === 2 && s.handedAt && <span className="text-xs tabular-nums text-slate-600">{([1, 2, 3] as const).filter((m) => m < 3 || s.markings[3]).map((m) => `${tr('Marker {n}', { n: m })}: ${s.markings[m]?.done ? num(Object.values(s.markings[m]!.by).reduce((a, v) => a + v, 0)) : '–'}`).join(' · ')}</span>}
                      {s.lateBy ? <span className="text-xs font-medium text-amber-900">{tr('{n} minutes late', { n: s.lateBy })}</span> : null}
                      {s.handedAt ? <FinalCell f={s.final} /> : <span className="text-xs text-slate-500">{tr('Writing')}</span>}
                      {!s.handedAt && <button type="button" disabled={busy} data-collect className={LINK} onClick={() => void act(`/api/exams/${paper.id}/sheets/${s.id}/collect`, {}, 'POST')}>{tr('Take it in now')}</button>}
                      {sure === s.id
                        ? <button type="button" disabled={busy} className="text-xs font-semibold text-rose-800 hover:underline" onClick={() => void act(`/api/exams/${paper.id}/sheets/${s.id}`, undefined, 'DELETE')}>{tr('Delete it for good')}</button>
                        : <button type="button" className="text-xs text-slate-600 hover:underline" onClick={() => setSure(s.id)}>{tr('Delete')}</button>}
                    </li>
                  ))}
                </ul>
              </section>
              <div className="text-right">
                {sure === paper.id
                  ? <button type="button" disabled={busy} data-delete-sure className="text-sm font-semibold text-rose-800 hover:underline" onClick={() => void act(`/api/exams/${paper.id}`, undefined, 'DELETE').then((r) => { if (r) { setPapers((all) => all!.filter((x) => x.id !== paper.id)); setOpenId(null); } })}>{tr('Delete the paper, its answers and its marks for good')}</button>
                  : <button type="button" data-delete className="text-sm text-slate-600 hover:underline" onClick={() => setSure(paper.id)}>{tr('Delete this paper')}</button>}
              </div>
            </>
          )}
        </div>
      </div>
    </Dialog>
  );
};
export default ClassExamsModal;
