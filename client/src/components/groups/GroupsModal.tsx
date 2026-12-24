import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Presentation, Send, X } from 'lucide-react';
import type { ClassPaper } from '@shared/exam/marking';
import { placeName, type ExamPlace } from '@shared/exam/places';
import { workLevelFor, type DraftGroup, type WorkLevel } from '@shared/learning/groups';
import type { ClientWSMessage, RoomState } from '@shared/types';
import { t as tr, tn } from '../../i18n';
import { teacherHeaders } from '../../utils/aiSettingsStorage';
import { MAIN, SIDE, api } from '../exam/examApi';
import { num } from '../exam/ExamMarks';
import { examSubjectName as nameOf } from '../exam/subjects';
import { putGroupsOnBoard } from './board';

export interface GroupsWish { /** Propose new ones even when groups are working. */ again?: boolean; count?: number; topic?: string; mixed?: boolean; /** Exercises from here when a group has none of its own. */ subject?: string; ref?: string }
interface Draft { groups: DraftGroup[]; topics: Array<{ id: string; name: string; weak: number }>; subject: string | null; sections: Record<string, string> }
interface Row extends DraftGroup { note: string; ref: string; work: WorkLevel }
interface SubjectRow { id: string; sections: Array<ExamPlace & { questions: number }> }

const FIELD = 'h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm';
/** Why these students are together. The teacher's screen only. */
const why = (g: DraftGroup): string => {
  if (g.level === 'mixed') return tr('Mixed: strong and weak together');
  if (g.level === 'unknown') return tr('Nothing known about them yet');
  if (!g.topic) return tr('Nothing they find hard so far');
  return g.level === 'struggling' ? tr('Find it hard: {topic}', { topic: g.topic }) : g.level === 'developing' ? tr('Getting there: {topic}', { topic: g.topic }) : tr('Know it well: {topic}', { topic: g.topic });
};

/** Groups by what each student finds hard: propose, change, give out with exercises, follow. */
export const GroupsModal: React.FC<{ room: RoomState; wish: GroupsWish; send: (m: ClientWSMessage) => void; onClose: () => void }> = ({ room, wish, send, onClose }) => {
  const headers = useMemo(() => teacherHeaders(room.code), [room.code]);
  const base = `/api/rooms/${encodeURIComponent(room.code)}`;
  const [by, setBy] = useState<{ count: string; concept: string; topic: string; mixed: boolean }>({ count: wish.count ? String(wish.count) : '', concept: '', topic: wish.topic ?? '', mixed: Boolean(wish.mixed) });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [subjects, setSubjects] = useState<SubjectRow[]>([]);
  const [subject, setSubject] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [fresh, setFresh] = useState(!room.groups || Boolean(wish.again));
  const [papers, setPapers] = useState<ClassPaper[]>([]);
  const [note, setNote] = useState('');
  const pages = useRef(room.pages);
  pages.current = room.pages;
  const box = useRef<HTMLDivElement>(null);
  const given = !fresh && room.groups ? room.groups : null;
  const here = room.students.filter((s) => s.online);

  const propose = useCallback(async (o: typeof by) => {
    setBusy(true);
    const q = new URLSearchParams({ ...(o.count ? { count: o.count } : {}), ...(o.concept ? { concept: o.concept } : o.topic ? { topic: o.topic } : {}), ...(o.mixed ? { mixed: '1' } : {}) });
    const r = await api<Draft>(`${base}/groups/draft?${q}`, undefined, headers);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setError('');
    setDraft(r.value);
    setSubject((s) => s ?? wish.subject ?? r.value.subject ?? '');
    setRows(r.value.groups.map((g) => ({ ...g, note: '', ref: wish.ref ?? ((g.conceptId && r.value.sections[g.conceptId]) || ''), work: workLevelFor(g.level) })));
  }, [base, headers, wish.subject, wish.ref]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (fresh) void propose(by); }, [fresh, propose]);
  useEffect(() => {
    box.current?.focus();
    void api<{ subjects: SubjectRow[] }>('/api/exam/subjects').then((r) => { if (r.ok) setSubjects(r.value.subjects); });
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);
  const following = Boolean(given?.groups.some((g) => g.work));
  useEffect(() => {
    if (!following) return;
    const load = () => { if (!document.hidden) void api<{ papers: ClassPaper[] }>(`${base}/exams`, undefined, headers).then((r) => { if (r.ok) setPapers(r.value.papers); }); };
    load();
    const t = window.setInterval(load, 8000);
    return () => window.clearInterval(t);
  }, [following, base, headers]);

  const again = (o: Partial<typeof by>) => { const next = { ...by, ...o }; setBy(next); void propose(next); };
  const change = (i: number, o: Partial<Row>) => setRows((all) => all.map((r, k) => (k === i ? { ...r, ...o } : r)));
  const move = (id: string, to: number) => setRows((all) => {
    const s = all.flatMap((r) => r.students).find((x) => x.id === id);
    return s ? all.map((r, k) => ({ ...r, students: [...r.students.filter((x) => x.id !== id), ...(k === to ? [s] : [])] })) : all;
  });
  const sections = subjects.find((s) => s.id === subject)?.sections ?? [];
  const give = () => {
    send({ type: 'groups:give', groups: rows.filter((r) => r.students.length).map((r) => ({ members: r.students.map((s) => s.id), level: r.level, ...(r.topic ? { topic: r.topic } : {}), ...(r.note.trim() ? { note: r.note } : {}), ...(subject && r.ref ? { work: { subjectId: subject, ref: r.ref, level: r.work } } : {}) })) });
    setFresh(false);
  };
  const post = (groups: string[][]) => void putGroupsOnBoard(groups, send, () => pages.current).then((ok) => setNote(ok ? tr('The groups are on a new slide.') : tr('Couldn’t make the groups slide')));
  const outside = given ? here.filter((s) => !given.groups.some((g) => g.members.some((m) => m.clientId === s.clientId || (s.studentId && m.studentId === s.studentId)))) : [];

  return (
    <div className="fixed inset-0 z-[80] flex items-stretch justify-center bg-slate-900/50 sm:items-center sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={tr('Groups')} data-groups={given ? 'given' : 'draft'} className="flex w-full max-w-4xl flex-col bg-white text-slate-900 outline-none sm:max-h-[90vh] sm:rounded-2xl sm:shadow-2xl">
        <header className="flex items-center gap-3 border-b border-slate-200 px-4 py-3 sm:px-5">
          <h2 className="flex-1 text-lg font-bold">{tr('Groups')}</h2>
          {given && <button type="button" onClick={() => setFresh(true)} className={SIDE}>{tr('New groups')}</button>}
          <button type="button" onClick={onClose} aria-label={tr('Close')} className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"><X className="h-4 w-4" /></button>
        </header>
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
          {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p>}
          {!given && (
            <>
              <div className="grid gap-3 sm:grid-cols-4">
                <label className="text-xs font-semibold text-slate-700 sm:col-span-2">{tr('By')}
                  <select className={`${FIELD} mt-1 font-normal`} value={by.concept} onChange={(e) => again({ concept: e.target.value, topic: '' })}>
                    <option value="">{by.topic || tr('What each one finds hardest')}</option>
                    {draft?.topics.map((t) => <option key={t.id} value={t.id}>{t.name}{t.weak ? ` (${t.weak})` : ''}</option>)}
                  </select>
                </label>
                <label className="text-xs font-semibold text-slate-700">{tr('How many groups')}
                  <select className={`${FIELD} mt-1 font-normal`} value={by.count} onChange={(e) => again({ count: e.target.value })}>
                    <option value="">{tr('As needed')}</option>
                    {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </label>
                <label className="text-xs font-semibold text-slate-700">{tr('Together')}
                  <select className={`${FIELD} mt-1 font-normal`} value={by.mixed ? 'mixed' : ''} onChange={(e) => again({ mixed: e.target.value === 'mixed' })}>
                    <option value="">{tr('Same difficulty')}</option>
                    <option value="mixed">{tr('Mixed')}</option>
                  </select>
                </label>
              </div>
              {draft && !draft.topics.length && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{tr('There are no quiz answers, homework or papers from this class yet, so these groups are random.')}</p>}
              {busy && !draft && <Loader2 className="mx-auto h-6 w-6 animate-spin text-slate-400" />}
              {draft && !rows.length && <p className="text-sm text-slate-700">{tr('No students are connected.')}</p>}
              {rows.length > 0 && (
                <label className="block text-xs font-semibold text-slate-700 sm:w-1/2">{tr('Exercises from')}
                  <select className={`${FIELD} mt-1 font-normal`} value={subject ?? ''} onChange={(e) => { setSubject(e.target.value); setRows((all) => all.map((r) => ({ ...r, ref: '' }))); }}>
                    <option value="">{tr('No exercises')}</option>
                    {subjects.map((s) => <option key={s.id} value={s.id}>{nameOf(s.id)}</option>)}
                  </select>
                </label>
              )}
              <div className="grid gap-3 md:grid-cols-2">
                {rows.map((g, i) => (
                  <section key={i} data-group={i + 1} data-level={g.level} className="space-y-2 rounded-xl border border-slate-200 p-3">
                    <h3 className="text-sm font-bold">{tr('Group {n}', { n: i + 1 })}</h3>
                    <p className="text-xs text-slate-600">{why(g)}</p>
                    <ul className="space-y-1">
                      {g.students.map((s) => (
                        <li key={s.id} className="flex items-center gap-2 text-sm">
                          <span className="min-w-0 flex-1 truncate">{s.name}</span>
                          <select aria-label={tr('Group of {name}', { name: s.name })} value={i} onChange={(e) => move(s.id, Number(e.target.value))} className="h-8 rounded-lg border border-slate-300 bg-white px-1.5 text-xs">
                            {rows.map((_, k) => <option key={k} value={k}>{tr('Group {n}', { n: k + 1 })}</option>)}
                          </select>
                        </li>
                      ))}
                    </ul>
                    {subject && (
                      <div className="flex gap-2">
                        <select aria-label={tr('Section for group {n}', { n: i + 1 })} value={g.ref} onChange={(e) => change(i, { ref: e.target.value })} className={`${FIELD} min-w-0 flex-1`}>
                          <option value="">{tr('No exercises')}</option>
                          {sections.map((s) => <option key={s.ref} value={s.ref}>{placeName(s)}</option>)}
                        </select>
                        <select aria-label={tr('Level for group {n}', { n: i + 1 })} value={g.work} disabled={!g.ref} onChange={(e) => change(i, { work: e.target.value as WorkLevel })} className={`${FIELD} !w-32 disabled:opacity-50`}>
                          <option value="base">{tr('Basics')}</option>
                          <option value="middle">{tr('Middle')}</option>
                          <option value="hard">{tr('Harder')}</option>
                        </select>
                      </div>
                    )}
                    <textarea aria-label={tr('Note for group {n}', { n: i + 1 })} placeholder={tr('Something for them to do (optional)')} value={g.note} maxLength={400} rows={2} onChange={(e) => change(i, { note: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm" />
                  </section>
                ))}
              </div>
            </>
          )}
          {given && (
            <>
              {note && <p role="status" className="text-sm text-slate-700">{note}</p>}
              <div className="grid gap-3 md:grid-cols-2">
                {given.groups.map((g) => {
                  const paper = papers.find((p) => p.id === g.work?.paperId);
                  const done = paper?.sheets.filter((s) => s.handedAt) ?? [];
                  return (
                    <section key={g.no} data-group={g.no} className="space-y-1.5 rounded-xl border border-slate-200 p-3">
                      <h3 className="text-sm font-bold">{tr('Group {n}', { n: g.no })}</h3>
                      <ul className="space-y-1 text-sm">
                        {g.members.map((m) => {
                          const s = paper?.sheets.find((x) => x.name === m.name);
                          return (
                            <li key={m.clientId} className="flex justify-between gap-2">
                              <span className="truncate">{m.name}</span>
                              {g.work && <span className="flex-shrink-0 text-xs text-slate-600">{!s ? tr('not started') : !s.handedAt ? tr('working') : s.final.state === 'done' ? `${num(s.final.mark!)} / 20` : tr('needs your mark')}</span>}
                            </li>
                          );
                        })}
                      </ul>
                      {g.note && <p className="whitespace-pre-line text-sm text-slate-700">{g.note}</p>}
                      {g.work && <p className="text-xs text-slate-600">{g.work.title} · {tr('about {n} minutes', { n: g.work.minutes })} · {tn(done.length, '1 handed in', '{n} handed in')}</p>}
                      {!g.work && !g.note && <p className="text-xs text-slate-600">{tr('No exercises')}</p>}
                    </section>
                  );
                })}
              </div>
              {outside.length > 0 && (
                <section data-outside className="rounded-xl bg-amber-50 p-3">
                  <h3 className="text-sm font-bold text-amber-950">{tr('Not in a group yet')}</h3>
                  {outside.map((s) => (
                    <label key={s.clientId} className="mt-1 flex items-center gap-2 text-sm">
                      <span className="min-w-0 flex-1 truncate">{s.name}</span>
                      <select aria-label={tr('Group of {name}', { name: s.name })} value="" onChange={(e) => send({ type: 'groups:move', clientId: s.clientId, no: Number(e.target.value) })} className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs">
                        <option value="">{tr('Put in…')}</option>
                        {given.groups.map((g) => <option key={g.no} value={g.no}>{tr('Group {n}', { n: g.no })}</option>)}
                      </select>
                    </label>
                  ))}
                </section>
              )}
            </>
          )}
          <p className="text-xs leading-relaxed text-slate-600">{tr('Each student sees only their own group, their partners and what they have to do. The reason stays on this screen.')}</p>
        </div>
        <footer className="flex flex-wrap justify-end gap-2 border-t border-slate-200 px-4 py-3 sm:px-5">
          {given ? (
            <>
              <button type="button" onClick={() => { send({ type: 'groups:end' }); setFresh(true); }} className={SIDE}>{tr('End the groups')}</button>
              <button type="button" onClick={() => post(given.groups.map((g) => g.members.map((m) => m.name)))} className={MAIN}><Presentation className="h-4 w-4" />{tr('Put the groups on the board')}</button>
            </>
          ) : (
            <button type="button" disabled={busy || !rows.some((r) => r.students.length)} onClick={give} className={MAIN}><Send className="h-4 w-4" />{tr('Give to the class')}</button>
          )}
        </footer>
      </div>
    </div>
  );
};
export default GroupsModal;
