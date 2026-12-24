import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, NotebookPen } from 'lucide-react';
import type { LessonPlan, PlanPart } from '@shared/lesson/plan';
import type { LessonChange, ReadyLessonInfo } from '@shared/lesson/ready';
import type { ClientWSMessage, SyncedState } from '@shared/types';
import { t as tr } from '../../i18n';
import { teacherHeaders } from '../../utils/aiSettingsStorage';
import { RichText } from '../../utils/richMath';
import { SIDE, api } from '../exam/examApi';
import { examSubjectName } from '../exam/subjects';

const Notes: React.FC<{ say: string[] }> = ({ say }) => (
  <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed text-slate-800">{say.map((s) => <li key={s}><RichText text={s} /></li>)}</ul>
);

/** Lessons that are ready to teach, to read before the class and put on the board. */
export const ReadyLessons: React.FC<{ roomCode: string; plan: LessonPlan | null; send: (m: ClientWSMessage) => void }> = ({ roomCode, plan, send }) => {
  const headers = useMemo(() => teacherHeaders(roomCode), [roomCode]);
  const [lessons, setLessons] = useState<ReadyLessonInfo[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    void api<{ lessons: ReadyLessonInfo[] }>(`/api/rooms/${encodeURIComponent(roomCode)}/lessons`, undefined, headers).then((r) => { if (r.ok) setLessons(r.value.lessons); else setError(r.error); });
  }, [roomCode, headers]);
  if (error) return <p role="alert" className="text-sm text-rose-800">{error}</p>;
  if (!lessons.length) return null;
  return (
    <section aria-label={tr('Ready lessons')} className="space-y-2">
      <h3 className="text-sm font-bold">{tr('Ready lessons')}</h3>
      {lessons.map((l) => {
        const on = plan?.ready === l.id;
        return (
          <article key={l.id} data-ready-lesson={l.id} className="space-y-2 rounded-xl border border-slate-200 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <BookOpen className="h-4 w-4 flex-shrink-0 text-indigo-600" />
              <p className="min-w-0 flex-1 text-sm"><b>{l.title}</b> · {examSubjectName(l.subjectId)} · {tr('{n} minutes', { n: l.minutes })}</p>
              <button type="button" data-open-lesson onClick={() => send({ type: 'lesson:open', id: l.id })} className={SIDE}>{on ? tr('Start it afresh') : tr('Put it on the board')}</button>
            </div>
            <p className="text-xs text-slate-600">{tr('Slides, predictions, experiment, example, exercises for groups and homework. It works without artificial intelligence.')}</p>
            <p data-lesson-read={l.read ?? 0} className={`text-xs ${l.read ? 'text-emerald-800' : 'font-semibold text-amber-900'}`}>{l.read === 2 ? tr('Its questions were approved by two teachers of the subject, each on their own.') : l.read ? tr('A teacher of the subject has approved its questions.') : tr('No teacher of the subject has approved its questions yet. Read it before you teach it.')}</p>
            <details className="text-sm">
              <summary className="cursor-pointer font-semibold text-indigo-700">{tr('Read the whole lesson')}</summary>
              <div className="mt-2 space-y-3">
                <div><h4 className="text-xs font-bold">{tr('By the end, students')}</h4><Notes say={l.goals} /></div>
                <div><h4 className="text-xs font-bold">{tr('They need to know')}</h4><Notes say={l.needs} /></div>
                {l.parts.map((p) => <div key={p.title}><h4 className="text-xs font-bold">{p.title} · {tr('{n} min', { n: p.minutes })}{p.optional ? ` · ${tr('if there is time')}` : ''}</h4><Notes say={p.say} /></div>)}
              </div>
            </details>
          </article>
        );
      })}
    </section>
  );
};

/** What changed from the predictions to the last questions, while answers come in. */
const Change: React.FC<{ roomCode: string }> = ({ roomCode }) => {
  const headers = useMemo(() => teacherHeaders(roomCode), [roomCode]);
  const [change, setChange] = useState<LessonChange | null>(null);
  useEffect(() => {
    let on = true;
    const load = () => { if (!document.hidden) void api<LessonChange>(`/api/rooms/${encodeURIComponent(roomCode)}/lesson-change`, undefined, headers).then((r) => { if (on && r.ok) setChange(r.value); }); };
    load();
    const id = window.setInterval(load, 5000);
    return () => { on = false; window.clearInterval(id); };
  }, [roomCode, headers]);
  const ideas = change?.ideas.filter((i) => i.students) ?? [];
  if (!ideas.length) return <p className="text-xs text-slate-600">{tr('Here you will see how many were right before and after, once students have answered both times.')}</p>;
  return (
    <div data-lesson-change>
      <table className="text-sm">
        <thead><tr className="text-left text-xs text-slate-600"><th className="pr-4 font-semibold">{tr('Idea')}</th><th className="pr-4 font-semibold">{tr('Right before')}</th><th className="pr-4 font-semibold">{tr('Right after')}</th><th className="font-semibold">{tr('Answered both')}</th></tr></thead>
        <tbody>{ideas.map((i) => <tr key={i.name} data-idea><td className="pr-4">{i.name}</td><td className="pr-4 tabular-nums">{i.before}</td><td className="pr-4 font-bold tabular-nums">{i.after}</td><td className="tabular-nums">{i.students}</td></tr>)}</tbody>
      </table>
      <p className="mt-1 text-xs text-slate-600">{tr('One question for each idea, a few minutes apart: a sign of what to go over again, not proof of what they learned.')}</p>
    </div>
  );
};

/** Under the strip, in a part of a ready lesson: the settings to try, and the teacher's notes when they ask for them. */
export const PartHelp: React.FC<{ part: PlanPart; last: boolean; roomCode: string; onRun: (labId: string, v: SyncedState) => void }> = ({ part, last, roomCode, onRun }) => {
  // The teacher's screen is often on the projector: closed until asked for, in every part.
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [part.id]);
  if (!part.say) return null;
  return (
    <div data-part-help className="border-b border-slate-200 bg-slate-50 px-3 py-1.5">
      <div className="flex flex-wrap items-center gap-2">
        {part.lab && part.runs?.map((r) => <button key={r.name} type="button" data-run onClick={() => onRun(part.lab!, r.v)} className="min-h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-100">{r.name}</button>)}
        <button type="button" data-notes aria-expanded={open} onClick={() => setOpen(!open)} className="inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"><NotebookPen className="h-3.5 w-3.5" />{open ? tr('Hide my notes') : last ? tr('My notes and what changed') : tr('My notes')}</button>
      </div>
      {open && (
        <div className="max-h-[40vh] space-y-2 overflow-y-auto pb-2 pt-1">
          <Notes say={part.say} />
          {last && <Change roomCode={roomCode} />}
          <p className="text-xs text-slate-600">{tr('Students do not get these notes. If your screen is on the projector, they can read them there.')}</p>
        </div>
      )}
    </div>
  );
};
