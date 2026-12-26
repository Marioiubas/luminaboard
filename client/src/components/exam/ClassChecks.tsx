import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Loader2, Plus } from 'lucide-react';
import type { MarkingDesk as Desk } from '@shared/exam/marking';
import { commonMistakes, type CommonMistake } from '@shared/exam/mistakes';
import type { CheckChange, ClassCheck } from '@shared/learning/check';
import { getLang, t as tr } from '../../i18n';
import { teacherHeaders } from '../../utils/aiSettingsStorage';
import { CopyLink } from './CopyLink';
import { ExamSheet } from './ExamSheet';
import { MarkingDesk } from './MarkingDesk';
import { MistakeList } from './MistakeList';
import { MAIN, SIDE, api } from './examApi';
import { examGroups, examSubjectName as nameOf, onceEach } from './subjects';

interface Known { chapters: Array<{ ref: string; title: string; sections: number }>; sections: Array<{ ref: string; title: string }> }
const FIELD = 'mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal';
const LINK = 'text-xs font-semibold text-indigo-700 hover:underline disabled:opacity-60';
const of100 = (v: number) => Math.round(v * 100);
/** «+8» and «−3», so that a loss is not read as a rise. */
const signed = (v: number) => `${of100(v) > 0 ? '+' : of100(v) < 0 ? '−' : ''}${Math.abs(of100(v))}`;
const day = (at: number) => new Date(at).toLocaleDateString(getLang() === 'el' ? 'el-GR' : 'en-GB', { day: 'numeric', month: 'long' });

/** What the numbers allow to be said, and nothing more. */
function verdict(c: CheckChange): string {
  const range = { low: signed(c.low ?? 0), high: signed(c.high ?? 0) };
  switch (c.verdict) {
    case 'up': return tr('The class got better. The true change is most likely between {low} and {high} points.', range);
    case 'down': return tr('The class did worse. The true change is most likely between {low} and {high} points.', range);
    case 'unclear': return tr('No clear change. It could be anything from {low} to {high} points: with this many students only big changes stand out.', range);
    case 'few': return tr('Too few students wrote both times to say. At least three are needed in each half of the class.');
  }
}

/** Where each student was and where they are now, on one line from 0 to 100. */
const Move: React.FC<{ before: number; after: number; bold?: boolean }> = ({ before, after, bold }) => {
  const at = (v: number) => `${Math.min(100, Math.max(0, v * 100))}%`;
  return (
    <span className="relative block h-4 flex-1" aria-hidden>
      <span className="absolute inset-x-0 top-1/2 h-px bg-slate-200" />
      <span className={`absolute top-1/2 -translate-y-1/2 rounded-full ${bold ? 'h-1' : 'h-0.5'} ${after >= before ? 'bg-indigo-300' : 'bg-slate-400'}`} style={{ left: at(Math.min(before, after)), width: at(Math.abs(after - before)) }} />
      <span className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-slate-500 bg-white" style={{ left: at(before) }} />
      <span className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-indigo-600 ring-2 ring-white" style={{ left: at(after) }} />
    </span>
  );
};

const Result: React.FC<{ check: ClassCheck; change: CheckChange }> = ({ check, change: c }) => {
  const [all, setAll] = useState(false);
  return (
    <div className="space-y-3 rounded-xl bg-slate-50 p-3" data-change={c.verdict}>
      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
        <p><span className="block text-xs text-slate-600">{tr('Before')}</span><b className="text-2xl tabular-nums" data-before>{of100(c.before)}</b></p>
        <p><span className="block text-xs text-slate-600">{tr('After')}</span><b className="text-2xl tabular-nums" data-after>{of100(c.after)}</b></p>
        <p className="text-xs text-slate-600">{tr('out of 100, mean of {n} students who wrote both times', { n: c.n })}</p>
      </div>
      <p className="text-sm font-medium" data-verdict>{verdict(c)}</p>
      <p className="text-sm text-slate-700">{tr('Rose: {up}. Stayed the same: {same}. Fell: {down}.', { up: c.up, same: c.same, down: c.down })}</p>
      <button type="button" aria-expanded={all} data-students onClick={() => setAll(!all)} className={LINK}>{all ? tr('Hide the students') : tr('Show each student')}</button>
      {all && (
        <div>
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full border-2 border-slate-500 bg-white" />{tr('Before')}</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-indigo-600" />{tr('After')}</span>
            <span>{tr('For one student a few questions say little: talk with them before you decide anything.')}</span>
          </p>
          <ul className="mt-2 divide-y divide-slate-200">
            {[...check.pairs].sort((a, b) => a.after - b.after).map((p) => (
              <li key={p.key} className="flex items-center gap-3 py-1.5 text-sm" data-pair>
                <span className="w-28 shrink-0 truncate sm:w-44" title={p.student}>{p.student}</span>
                <Move before={p.before} after={p.after} />
                <span className="w-20 shrink-0 text-right tabular-nums">{of100(p.before)} → {of100(p.after)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {check.onlyBefore.length + check.onlyAfter.length > 0 && (
        <p className="text-xs text-slate-600">
          {tr('Not counted, because they wrote only one of the two:')} {[...check.onlyBefore, ...check.onlyAfter].join(', ')}
        </p>
      )}
      <p className="text-xs text-slate-600">{tr('This shows whether the class changed, not why: homework, extra lessons and the test itself play a part too.')}</p>
    </div>
  );
};

/** A short test before the teaching and another after it, for the class's own teacher. */
export const ClassChecks: React.FC<{ roomCode: string; subject?: string }> = ({ roomCode, subject }) => {
  const headers = useMemo(() => teacherHeaders(roomCode), [roomCode]);
  const base = `/api/rooms/${encodeURIComponent(roomCode)}/checks`;
  const [checks, setChecks] = useState<ClassCheck[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [making, setMaking] = useState(false);
  const [sure, setSure] = useState<string | null>(null);
  const [marking, setMarking] = useState<string | null>(null);
  const [rows, setRows] = useState<Array<{ id: string }>>([]);
  const [picked, setPicked] = useState('');
  const [known, setKnown] = useState<Known | null>(null);
  const [about, setAbout] = useState('');
  const [seen, setSeen] = useState<{ desks: Desk[]; at: number } | null>(null);
  const [mistakes, setMistakes] = useState<{ of: string; list: CommonMistake[] } | null>(null);

  const load = useCallback(async () => {
    const r = await api<{ checks: ClassCheck[] }>(base, undefined, headers);
    if (r.ok) { setChecks(r.value.checks); setError(null); } else setError(r.error);
  }, [base, headers]);
  useEffect(() => {
    void load();
    const t = window.setInterval(() => { if (!document.hidden) void load(); }, 10_000);
    return () => window.clearInterval(t);
  }, [load]);
  useEffect(() => {
    if (!making || rows.length) return;
    void api<{ subjects: Array<{ id: string }> }>('/api/exam/subjects').then((r) => {
      if (!r.ok) return setError(r.error);
      const once = onceEach(r.value.subjects);
      setRows(once);
      setPicked((once.find((s) => subject && nameOf(s.id).slice(0, 5).toLowerCase() === subject.slice(0, 5).toLowerCase()) ?? once[0])?.id ?? '');
    });
  }, [making, rows.length, subject]);
  useEffect(() => {
    if (!picked) return;
    let on = true;
    setKnown(null);
    void api<Known>(`/api/exam/pairs?subject=${encodeURIComponent(picked)}`).then((r) => {
      if (!on) return;
      if (!r.ok) return setError(r.error);
      setKnown(r.value);
      setAbout(r.value.chapters[0] ? `*${r.value.chapters[0].ref}` : r.value.sections[0]?.ref ?? '');
    });
    return () => { on = false; };
  }, [picked]);

  const act = async (url: string, body: unknown, method: string) => {
    setBusy(true);
    const r = await api<{ checks: ClassCheck[] }>(url, body, headers, method);
    setBusy(false);
    setSure(null);
    if (!r.ok) { setError(r.error); return false; }
    setError(null);
    setChecks(r.value.checks);
    return true;
  };
  const create = async () => {
    if (await act(base, { subject: picked, ref: about.replace('*', ''), whole: about.startsWith('*'), seed: 1 + Math.floor(Math.random() * 999_990) }, 'POST')) setMaking(false);
  };
  /** Both versions of the last time, as they were given. */
  const desksOf = async (c: ClassCheck) => {
    const desks = await Promise.all(c.rounds[c.rounds.length - 1].papers.map((id) => api<Desk>(`/api/exams/${id}/marking`, undefined, headers)));
    const bad = desks.find((d) => !d.ok);
    setError(bad && !bad.ok ? bad.error : null);
    return bad ? null : desks.flatMap((d) => (d.ok ? [d.value] : []));
  };
  const showMistakes = async (c: ClassCheck) => {
    if (mistakes?.of === c.id) return setMistakes(null);
    const desks = await desksOf(c);
    if (desks) setMistakes({ of: c.id, list: desks.flatMap((d) => commonMistakes(d.view.questions, d.sheets)).sort((a, b) => b.n / b.of - a.n / a.of) });
  };

  if (marking) {
    return (
      <div className="space-y-3">
        <button type="button" onClick={() => { setMarking(null); void load(); }} className={SIDE}><ArrowLeft className="h-4 w-4" />{tr('Back')}</button>
        <MarkingDesk paperId={marking} headers={headers} onChange={() => void load()} />
      </div>
    );
  }
  if (seen) {
    return (
      <div className="space-y-5" data-check-questions>
        <button type="button" onClick={() => setSeen(null)} className={SIDE}><ArrowLeft className="h-4 w-4" />{tr('Back')}</button>
        <div className="flex flex-wrap items-center gap-2">
          {seen.desks.map((d, i) => <button key={i} type="button" aria-pressed={i === seen.at} data-version={i + 1} onClick={() => setSeen({ ...seen, at: i })} className={i === seen.at ? MAIN : SIDE}>{tr('Version {n}', { n: i + 1 })}</button>)}
          <span className="text-sm text-slate-600">{tr('{n} minutes', { n: seen.desks[seen.at].view.minutes })}</span>
        </div>
        <ExamSheet questions={seen.desks[seen.at].view.questions} answers={{}} locked signs={[]} onAnswer={() => undefined} />
      </div>
    );
  }
  return (
    <div className="space-y-4" data-class-checks>
      {error && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-900">{error}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <p className="min-w-0 flex-1 basis-60 text-sm text-slate-600">{tr('A short test before you teach something and one after, marked by the app. There are two versions: half the class starts with each and they change over, so a harder version can’t look like progress.')}</p>
        {!making && <button type="button" data-new-check onClick={() => setMaking(true)} className={MAIN}><Plus className="h-4 w-4" />{tr('New test')}</button>}
      </div>
      {making && (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium">{tr('Subject')}
              <select value={picked} data-check-subject onChange={(e) => setPicked(e.target.value)} className={FIELD}>{examGroups(rows).map((g) => <optgroup key={g.title} label={g.title}>{g.rows.map((r) => <option key={r.id} value={r.id}>{nameOf(r.id)}</option>)}</optgroup>)}</select>
            </label>
            <label className="text-sm font-medium">{tr('What you will teach')}
              <select value={about} data-check-about disabled={!known} onChange={(e) => setAbout(e.target.value)} className={FIELD}>
                {known && known.chapters.length > 0 && <optgroup label={tr('A whole chapter')}>{known.chapters.map((c) => <option key={c.ref} value={`*${c.ref}`}>{c.title}</option>)}</optgroup>}
                {known && known.sections.length > 0 && <optgroup label={tr('One section')}>{known.sections.map((s) => <option key={s.ref} value={s.ref}>{s.title}</option>)}</optgroup>}
              </select>
            </label>
          </div>
          {known && !about && <p className="text-sm text-slate-600">{tr('There are not enough questions in this subject that the app can mark by itself.')}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy || !about} data-make-check onClick={() => void create()} className={MAIN}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}{tr('Make the test')}</button>
            <button type="button" onClick={() => setMaking(false)} className={SIDE}>{tr('Cancel')}</button>
          </div>
        </div>
      )}
      {!checks && !error && <p className="flex items-center gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin" />{tr('Loading…')}</p>}
      {checks && !checks.length && !making && <p className="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-600">{tr('No tests yet.')}</p>}
      {checks?.map((c) => {
        const last = c.rounds[c.rounds.length - 1], url = `${base}/${c.id}`;
        return (
          <section key={c.id} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4" data-check={c.id}>
            <div>
              <h3 className="text-sm font-bold">{c.title}</h3>
              <p className="text-xs text-slate-600">{nameOf(c.subjectId)}</p>
            </div>
            <ol className="space-y-1 text-sm">
              {c.rounds.map((r) => (
                <li key={r.round} data-round={r.round}><b>{r.round === 1 ? tr('Before') : tr('After')}</b> ({day(r.at)}): {tr('{n} of {of} handed in', { n: r.handed, of: r.started })}
                  {r.waiting > 0 && r.papers.map((id, i) => <button key={id} type="button" onClick={() => setMarking(id)} className={`${LINK} ml-3`}>{tr('Version {n}: mark what the app couldn’t read', { n: i + 1 })}</button>)}
                </li>
              ))}
            </ol>
            {last.open && <CopyLink id={`check-${last.round}`} label={last.round === 1 ? tr('Link for the students, before the teaching') : tr('Link for the students, after the teaching')} url={`${window.location.origin}/?view=class-exam&id=${last.link.id}&s=${last.link.token}`} />}
            {c.change && c.rounds.length > 1 && <Result check={c} change={c.change} />}
            {last.round === 1 && <p className="text-xs text-slate-600">{tr('The students don’t see their results yet: each will write later what a classmate wrote now.')}</p>}
            <div className="flex flex-wrap gap-2">
              {last.round === 1 && <button type="button" disabled={busy || !last.handed} data-give-after onClick={() => void act(`${url}/after`, {}, 'POST')} className={MAIN}>{tr('I taught it: give the test after')}</button>}
              <button type="button" data-check-see onClick={() => void desksOf(c).then((desks) => desks?.length && setSeen({ desks, at: 0 }))} className={SIDE}>{tr('See the questions')}</button>
              {last.handed > 1 && <button type="button" aria-expanded={mistakes?.of === c.id} data-check-mistakes onClick={() => void showMistakes(c)} className={SIDE}>{tr('Mistakes several students made')}</button>}
              <button type="button" disabled={busy} data-check-open onClick={() => void act(url, { open: !last.open }, 'PATCH')} className={SIDE}>{last.open ? tr('Close to new students') : tr('Open again')}</button>
              {last.round === 2 && <button type="button" disabled={busy || !last.handed} data-check-release onClick={() => void act(url, { released: !last.released }, 'PATCH')} className={SIDE}>{last.released ? tr('Take the marks back') : tr('Give the marks to the students')}</button>}
            </div>
            {mistakes?.of === c.id && (mistakes.list.length ? <MistakeList mistakes={mistakes.list} plain /> : <p className="text-sm text-slate-600">{tr('No mistake was made by several students.')}</p>)}
            <div className="text-right">
              {sure === c.id
                ? <button type="button" disabled={busy} data-check-delete-sure className="text-sm font-semibold text-rose-800 hover:underline" onClick={() => void act(url, undefined, 'DELETE')}>{tr('Delete it for good, with the students’ answers')}</button>
                : <button type="button" data-check-delete className="text-sm text-slate-600 hover:underline" onClick={() => setSure(c.id)}>{tr('Delete')}</button>}
            </div>
          </section>
        );
      })}
    </div>
  );
};
