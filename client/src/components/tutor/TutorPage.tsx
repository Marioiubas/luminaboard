import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlarmClock, ArrowLeft, BookOpen, FlaskConical, Repeat } from 'lucide-react';
import { today } from '@shared/exam/tutor';
import type { StepCheck } from '@shared/math/steps';
import { getLang, t as tr, tn } from '../../i18n';
import { richTextToHtml } from '../../utils/latex';
import { MAIN, SIDE, api } from '../exam/examApi';
import { helpFor } from '../exam/ExamMarks';
import { loadPast } from '../exam/examStore';
import { examGroups, examSubjectName, onceEach } from '../exam/subjects';
import { labTitle } from '../lab';
import { Bench } from '../lab/kit';
import { StepsLab } from '../lab/steps';
import { Study } from './Study';
import { clearStudy, loadStudy } from './studyStore';
import { clearSlips, habits, keepSlip, loadSlips } from './slips';

const num = (n: number) => String(Math.round(n * 100) / 100).replace('.', getLang() === 'el' ? ',' : '.');
const day = (d: number) => new Date(d).toLocaleDateString(getLang() === 'el' ? 'el-GR' : 'en-GB', { day: 'numeric', month: 'long' });
const LINK = 'inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-indigo-700 hover:underline';
const CARD = 'rounded-2xl border border-slate-200 bg-white p-4 sm:p-5';
const greek = (s: string) => (getLang() === 'el' ? s.replace(/\\(sin|cos|tan)(?![a-z])/g, (_m, f: string) => `\\operatorname{${{ sin: 'ημ', cos: 'συν', tan: 'εφ' }[f]}}`) : s);

type Sections = Record<string, Array<{ ref: string; questions: number; guided: boolean }>>;
interface Going { subjectId: string; ref: string; back: boolean }
const SELECT = 'mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-base font-normal sm:text-sm';

/** Any section, when the student already knows what they want. */
const Choose: React.FC<{ all: Sections; onStart: (g: Going) => void }> = ({ all, onStart }) => {
  const groups = examGroups(onceEach(Object.keys(all).filter((id) => all[id].some((s) => s.guided)).map((id) => ({ id }))));
  const [subjectId, setSubject] = useState('');
  const [ref, setRef] = useState('');
  const sections = (all[subjectId] ?? []).filter((s) => s.guided);
  return (
    <form className="mt-3 flex flex-wrap items-end gap-3 border-t border-slate-100 pt-3" data-choose onSubmit={(e) => { e.preventDefault(); if (subjectId && ref) onStart({ subjectId, ref, back: false }); }}>
      <label className="min-w-0 flex-1 basis-48 text-sm font-medium">{tr('Subject')}
        <select value={subjectId} onChange={(e) => { setSubject(e.target.value); setRef(''); }} className={SELECT}>
          <option value="">{tr('Choose a subject')}</option>
          {groups.map((g) => <optgroup key={g.title} label={g.title}>{g.rows.map((s) => <option key={s.id} value={s.id}>{examSubjectName(s.id)}</option>)}</optgroup>)}
        </select>
      </label>
      <label className="min-w-0 flex-1 basis-56 text-sm font-medium">{tr('Section')}
        <select value={ref} disabled={!subjectId} onChange={(e) => setRef(e.target.value)} className={`${SELECT} disabled:bg-slate-100`}>
          <option value="">{tr('Choose a section')}</option>
          {sections.map((s) => <option key={s.ref} value={s.ref}>{helpFor(subjectId, s.ref)?.title ?? s.ref}</option>)}
        </select>
      </label>
      <button type="submit" disabled={!ref} className={`${SIDE} !h-11`}>{tr('Start')}</button>
    </form>
  );
};

/** The student's own page: what to study today and why, one question at a time, and a check of a solution line by line. */
export const TutorPage: React.FC<{ room?: string; onBack: () => void }> = ({ room, onBack }) => {
  const [slips, setSlips] = useState(loadSlips);
  const [going, setGoing] = useState<Going | null>(null);
  const [all, setAll] = useState<Sections | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cleared, setCleared] = useState(0);
  // Again when a practice ends.
  const { plan, papers, studied } = useMemo(() => {
    const past = loadPast(), rows = loadStudy();
    return { plan: today(past, rows, Date.now()), papers: past.length, studied: rows.length };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [going, cleared]);
  const now = plan.now.filter((a) => helpFor(a.subjectId, a.ref)).slice(0, 5), later = plan.later.filter((a) => helpFor(a.subjectId, a.ref)).slice(0, 5);
  const again = habits(slips);
  const load = useCallback(async () => {
    setError(null);
    const r = await api<{ subjects: Array<{ id: string; sections: Sections[string] }> }>('/api/tutor/subjects');
    if (r.ok) setAll(Object.fromEntries(r.value.subjects.map((s) => [s.id, s.sections]))); else setError(r.error);
  }, []);
  useEffect(() => { void load(); }, [load]);
  const heard = useCallback((c: StepCheck) => { if (keepSlip(c)) setSlips(loadSlips()); }, []);
  const bench = useMemo(() => ({ hidden: false, rate: 1 }), []);
  const begin = (g: Going) => { setGoing(g); window.scrollTo(0, 0); };
  const section = (subjectId: string, ref: string) => all?.[subjectId]?.find((s) => s.ref === ref);
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white">
        <div className="mx-auto flex min-h-[52px] max-w-4xl items-center gap-3 px-3 sm:px-4">
          <button type="button" onClick={going ? () => setGoing(null) : onBack} aria-label={tr('Back')} className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"><ArrowLeft className="h-4 w-4" /></button>
          <h1 className="min-w-0 truncate text-sm font-bold">{going ? examSubjectName(going.subjectId) : tr('My study')}</h1>
        </div>
      </header>
      {going ? (
        <main className="mx-auto max-w-4xl px-3 py-4 sm:px-4"><Study subjectId={going.subjectId} sectionRef={going.ref} back={going.back} room={room} onLeave={() => { setGoing(null); window.scrollTo(0, 0); }} /></main>
      ) : (
        <main className="mx-auto max-w-4xl space-y-5 px-3 py-4 sm:px-4">
          <section className={CARD} data-advice>
            <h2 className="text-base font-bold">{tr('What to study today')}</h2>
            {now.length ? (
              <ul className="mt-1 divide-y divide-slate-100">
                {now.map((a) => {
                  const help = helpFor(a.subjectId, a.ref)!, has = section(a.subjectId, a.ref);
                  return (
                    <li key={`${a.subjectId}${a.ref}`} className="flex flex-wrap items-start gap-x-4 gap-y-2 py-3" data-ref={a.ref} data-why={a.why}>
                      <div className="min-w-0 flex-1 basis-72">
                        <p className="font-semibold">{help.title} <span className="font-normal text-slate-600">{examSubjectName(a.subjectId)}</span></p>
                        <p className="text-sm text-slate-700">
                          {a.why === 'due' && tr('It went well on {day}. Time to see whether it stayed.', { day: day(a.last!) })}
                          {a.why === 'going' && tr('You began it on {day} and have not finished.', { day: day(a.last!) })}
                          {a.marks && <>{tr('You got {n} of {of} marks here', { n: num(a.marks.got), of: num(a.marks.max) })}: {a.marks.from.map((f) => tr('{n}/{of} on {day}', { n: num(f.got), of: num(f.max), day: day(f.at) })).join(', ')}.</>}
                          {a.marks?.thin && ` ${tr('That is little to go by; one more practice will show.')}`}
                        </p>
                        <div className="mt-0.5 flex flex-wrap gap-x-5">
                          {has && has.questions >= 2 && <a className={LINK} href={`/?view=exam&id=${a.subjectId}&p=${encodeURIComponent(a.ref)}`}><Repeat className="h-4 w-4" />{tr('Write a paper on it')}</a>}
                          {help.url && <a className={LINK} href={help.url} target="_blank" rel="noopener noreferrer"><BookOpen className="h-4 w-4" />{tr('Book')}</a>}
                          {help.lab && <a className={LINK} href={`/?view=lab&id=${help.lab.id}`} target="_blank" rel="noopener noreferrer"><FlaskConical className="h-4 w-4" />{labTitle(help.lab)}</a>}
                        </div>
                      </div>
                      {has?.guided && <button type="button" data-start onClick={() => begin({ subjectId: a.subjectId, ref: a.ref, back: a.why === 'due' })} className={MAIN}>{tr('Start')}</button>}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-1 text-sm text-slate-700">{papers || studied ? tr('Nothing is waiting for you today. You can choose any section.') : tr('Choose a section to begin with. When you have written a practice paper too, you will see here which sections cost you marks.')}</p>
            )}
            {error && <p role="alert" className="mt-2 text-sm text-rose-800">{error} <button type="button" onClick={() => void load()} className="font-semibold underline">{tr('Try again')}</button></p>}
            {all && <Choose all={all} onStart={begin} />}
            <a href="/?view=exam" className={`${LINK} mt-2`}><AlarmClock className="h-4 w-4" />{tr('Exam practice')}</a>
          </section>

          {later.length > 0 && (
            <section className={CARD} data-later>
              <h2 className="text-base font-bold">{tr('Learned, and coming back')}</h2>
              <ul className="divide-y divide-slate-100">
                {later.map((a) => <li key={`${a.subjectId}${a.ref}`} className="flex flex-wrap justify-between gap-x-4 py-2.5 text-sm"><span>{helpFor(a.subjectId, a.ref)!.title} <span className="text-slate-600">{examSubjectName(a.subjectId)}</span></span><span className="text-slate-600">{day(a.on)}</span></li>)}
              </ul>
            </section>
          )}

          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white" data-solution>
            <div className="px-4 pt-4 sm:px-5">
              <h2 className="text-base font-bold">{tr('Check my solution')}</h2>
              <p className="text-sm text-slate-600">{tr('Type your solution as you wrote it. You see the first line that is wrong; the reason and the right step only when you ask.')}</p>
            </div>
            <div className="px-1 pb-1 sm:px-2"><Bench.Provider value={bench}><StepsLab empty onCheck={heard} /></Bench.Provider></div>
          </section>

        {again.length > 0 && (
          <section className={CARD} data-habits>
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-base font-bold">{tr('Slips you make again')}</h2>
              <button type="button" onClick={() => { clearSlips(); setSlips([]); }} className="min-h-9 text-xs font-medium text-slate-600 hover:underline">{tr('Delete history')}</button>
            </div>
            <ul className="divide-y divide-slate-100">
              {again.slice(0, 5).map((h) => (
                <li key={h.slip} className="py-3">
                  <p className="text-sm" dangerouslySetInnerHTML={{ __html: richTextToHtml(greek(h.slip)) }} />
                  <p className="mt-1 text-sm text-slate-600">{tn(h.rows.length, '1 exercise', '{n} exercises')}: {h.rows.slice(0, 3).map((r) => <code key={r.at} className="mr-2 whitespace-nowrap rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-800">{r.exercise}</code>)}</p>
                </li>
              ))}
            </ul>
          </section>
        )}
        <p className="flex flex-wrap items-center gap-x-3 text-xs text-slate-600">{tr('Your papers, your practice and your slips are kept only in this browser.')}
          {studied > 0 && <button type="button" data-clear-study onClick={() => { clearStudy(); setCleared((n) => n + 1); }} className="min-h-9 font-medium hover:underline">{tr('Delete my practice')}</button>}
        </p>
      </main>
      )}
    </div>
  );
};
export default TutorPage;
