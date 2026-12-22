import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlarmClock, ArrowLeft, BookOpen, FlaskConical, Repeat } from 'lucide-react';
import { subjectById, subjectTitle } from '@shared/books';
import { adviceFrom } from '@shared/exam/advice';
import type { StepCheck } from '@shared/math/steps';
import { getLang, t as tr, tn } from '../../i18n';
import { richTextToHtml } from '../../utils/latex';
import { api } from '../exam/examApi';
import { helpFor } from '../exam/ExamMarks';
import { loadLog } from '../exam/examStore';
import { labTitle } from '../lab';
import { Bench } from '../lab/kit';
import { StepsLab } from '../lab/steps';
import { clearSlips, habits, keepSlip, loadSlips } from './slips';

const num = (n: number) => String(Math.round(n * 100) / 100).replace('.', getLang() === 'el' ? ',' : '.');
const day = (d: number) => new Date(d).toLocaleDateString(getLang() === 'el' ? 'el-GR' : 'en-GB', { day: 'numeric', month: 'long' });
const LINK = 'inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-indigo-700 hover:underline';
const CARD = 'rounded-2xl border border-slate-200 bg-white p-4 sm:p-5';
const greek = (s: string) => (getLang() === 'el' ? s.replace(/\\(sin|cos|tan)(?![a-z])/g, (_m, f: string) => `\\operatorname{${{ sin: 'ημ', cos: 'συν', tan: 'εφ' }[f]}}`) : s);

/** The student's own page: what to go back to and why, and a check of a solution line by line. */
export const TutorPage: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const [slips, setSlips] = useState(loadSlips);
  const advice = useMemo(() => adviceFrom(loadLog()).map((a) => ({ ...a, help: helpFor(a.subjectId, a.ref) })).filter((a) => a.help).slice(0, 5), []);
  const papers = useMemo(() => loadLog().length, []);
  const again = habits(slips);
  const [asked, setAsked] = useState<Record<string, string[]>>({});
  useEffect(() => {
    if (!advice.length) return;
    // Which sections have enough questions for practice of their own.
    void api<{ subjects: Array<{ id: string; sections: Array<{ ref: string; questions: number }> }> }>('/api/exam/subjects').then((r) => r.ok && setAsked(Object.fromEntries(r.value.subjects.map((s) => [s.id, s.sections.filter((x) => x.questions >= 2).map((x) => x.ref)]))));
  }, [advice]);
  const heard = useCallback((c: StepCheck) => { if (keepSlip(c)) setSlips(loadSlips()); }, []);
  const bench = useMemo(() => ({ hidden: false, rate: 1 }), []);
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white">
        <div className="mx-auto flex min-h-[52px] max-w-4xl items-center gap-3 px-3 sm:px-4">
          <button type="button" onClick={onBack} aria-label={tr('Back')} className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"><ArrowLeft className="h-4 w-4" /></button>
          <h1 className="text-sm font-bold">{tr('My study')}</h1>
        </div>
      </header>
      <main className="mx-auto max-w-4xl space-y-5 px-3 py-4 sm:px-4">
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white" data-solution>
          <div className="px-4 pt-4 sm:px-5">
            <h2 className="text-base font-bold">{tr('Check my solution')}</h2>
            <p className="text-sm text-slate-600">{tr('Type your solution as you wrote it. You see the first line that is wrong; the reason and the right step only when you ask.')}</p>
          </div>
          <div className="px-1 pb-1 sm:px-2"><Bench.Provider value={bench}><StepsLab empty onCheck={heard} /></Bench.Provider></div>
        </section>

        <section className={CARD} data-advice>
          <h2 className="text-base font-bold">{tr('What to go back to')}</h2>
          {advice.length ? (
            <ul className="mt-1 divide-y divide-slate-100">
              {advice.map((a) => (
                <li key={`${a.subjectId}${a.ref}`} className="py-3" data-ref={a.ref}>
                  <p className="font-semibold">{a.help!.title} <span className="font-normal text-slate-500">{subjectById(a.subjectId) ? subjectTitle(subjectById(a.subjectId)!) : ''}</span></p>
                  <p className="text-sm text-slate-700">
                    {tr('You got {n} of {of} marks here', { n: num(a.got), of: num(a.max) })}: {a.from.map((f) => tr('{n}/{of} on {day}', { n: num(f.got), of: num(f.max), day: day(f.at) })).join(', ')}.
                    {a.thin && ` ${tr('That is little to go by; one more practice will show.')}`}
                  </p>
                  <div className="mt-0.5 flex flex-wrap gap-x-5">
                    {asked[a.subjectId]?.includes(a.ref) && <a className={LINK} href={`/?view=exam&id=${a.subjectId}&p=${encodeURIComponent(a.ref)}`}><Repeat className="h-4 w-4" />{tr('Practise')}</a>}
                    {a.help!.url && <a className={LINK} href={a.help!.url} target="_blank" rel="noopener noreferrer"><BookOpen className="h-4 w-4" />{tr('Book')}</a>}
                    {a.help!.lab && <a className={LINK} href={`/?view=lab&id=${a.help!.lab.id}`} target="_blank" rel="noopener noreferrer"><FlaskConical className="h-4 w-4" />{labTitle(a.help!.lab)}</a>}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-sm text-slate-700">{papers ? tr('Nothing stands out in your last papers.') : tr('Write a practice paper first. Then you will see here which sections cost you marks, and in which paper.')}</p>
          )}
          <a href="/?view=exam" className={`${LINK} mt-1`}><AlarmClock className="h-4 w-4" />{tr('Exam practice')}</a>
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
        <p className="text-xs text-slate-500">{tr('Your papers and slips are kept only in this browser.')}</p>
      </main>
    </div>
  );
};
export default TutorPage;
