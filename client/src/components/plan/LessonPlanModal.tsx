import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Play, Plus, RotateCcw, Square, Trash2, X } from 'lucide-react';
import { lessonTitle } from '@shared/books/types';
import { labById } from '@shared/lab/catalog';
import { MAX_LESSON, MAX_PARTS, MIN_LESSON, PART_KINDS, clockText, planClock, plannedMinutes, type LessonPlan, type PartKind, type PlanPart } from '@shared/lesson/plan';
import type { ClientWSMessage, RoomState } from '@shared/types';
import { t as tr, tn } from '../../i18n';
import { MAIN, SIDE } from '../exam/examApi';
import { useNow } from './PlanStrip';
import { ReadyLessons } from './ReadyLesson';

const FIELD = 'h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-sm';
const ICON = 'flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-30';
const KIND: Record<PartKind, () => string> = {
  recall: () => tr('Recall'), teach: () => tr('Teaching'), lab: () => tr('Experiment'), example: () => tr('Example'), groups: () => tr('Groups'), check: () => tr('Check'), close: () => tr('Closing'),
};
const hhmm = (at: number) => new Date(at).toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit', hour12: false });

/** The lesson's plan: propose, change, start; while it runs, where we are and what there is time for. */
export const LessonPlanModal: React.FC<{ room: RoomState; send: (m: ClientWSMessage) => void; onClose: () => void }> = ({ room, send, onClose }) => {
  const saved = room.lessonPlan ?? null;
  const [plan, setPlan] = useState<LessonPlan | null>(saved);
  const [topic, setTopic] = useState(saved?.title ?? (room.lesson ? lessonTitle(room.lesson) : room.title));
  const [minutes, setMinutes] = useState(String(saved?.minutes ?? 45));
  const [bell, setBell] = useState('');
  const now = useNow(Boolean(saved?.run));
  const box = useRef<HTMLDivElement>(null);
  const run = saved?.run;
  const c = saved && planClock(saved, now);

  // A new plan, or one changed on another screen.
  useEffect(() => { setPlan(saved); if (saved) { setTopic(saved.title); setMinutes(String(saved.minutes)); } }, [saved]);
  useEffect(() => { box.current?.focus(); }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);

  const save = (next: LessonPlan) => { setPlan(next); send({ type: 'plan:set', plan: next }); };
  const edit = (i: number, o: Partial<PlanPart>, now_ = true) => { if (!plan) return; const next = { ...plan, parts: plan.parts.map((p, k) => (k === i ? { ...p, ...o } : p)) }; if (now_) save(next); else setPlan(next); };
  const swap = (i: number, j: number) => { if (!plan) return; const parts = [...plan.parts]; [parts[i], parts[j]] = [parts[j], parts[i]]; save({ ...plan, parts }); };
  const make = () => send({ type: 'plan:make', topic, minutes: Number(minutes) || 45 });
  const sum = plan ? plannedMinutes(plan) : 0;
  const off = plan ? plan.minutes - sum : 0;
  /** The time on the clock as a moment: today, or after midnight for a late lesson. */
  const bellAt = (v: string): number | undefined => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(v);
    if (!m) return undefined;
    const d = new Date(); d.setHours(Number(m[1]), Number(m[2]), 0, 0);
    return d.getTime() < Date.now() - 12 * 3_600_000 ? d.getTime() + 86_400_000 : d.getTime();
  };
  const at = bellAt(bell);
  const badBell = Boolean(bell) && (!at || at < Date.now() + 60_000 || at > Date.now() + MAX_LESSON * 60_000);

  return (
    <div className="fixed inset-0 z-[80] flex items-stretch justify-center bg-slate-900/50 sm:items-center sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={tr('Lesson plan')} data-plan={run ? 'running' : plan ? 'draft' : 'none'} className="flex w-full max-w-3xl flex-col bg-white text-slate-900 outline-none sm:max-h-[90vh] sm:rounded-2xl sm:shadow-2xl">
        <header className="flex items-center gap-3 border-b border-slate-200 px-4 py-3 sm:px-5">
          <h2 className="flex-1 text-lg font-bold">{tr('Lesson plan')}</h2>
          <button type="button" onClick={onClose} aria-label={tr('Close')} className={ICON}><X className="h-4 w-4" /></button>
        </header>
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
          {!run && (
            <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); make(); }}>
              <label className="min-w-[12rem] flex-1 text-xs font-semibold text-slate-700">{tr('Topic')}
                <input value={topic} maxLength={160} onChange={(e) => setTopic(e.target.value)} className={`${FIELD} mt-1 w-full font-normal`} />
              </label>
              <label className="text-xs font-semibold text-slate-700">{tr('Minutes')}
                <input type="number" min={MIN_LESSON} max={MAX_LESSON} value={minutes} onChange={(e) => setMinutes(e.target.value)} onBlur={() => { const n = Math.round(Number(minutes)); if (plan && n >= MIN_LESSON && n <= MAX_LESSON && n !== plan.minutes) save({ ...plan, minutes: n }); }} className={`${FIELD} mt-1 block w-24 font-normal`} />
              </label>
              <button type="submit" className={plan ? SIDE : MAIN}>{plan ? <RotateCcw className="h-4 w-4" /> : <Plus className="h-4 w-4" />}{plan ? tr('Propose again') : tr('Propose a plan')}</button>
            </form>
          )}
          {!run && <ReadyLessons roomCode={room.code} plan={saved} send={send} />}
          {!plan && <p className="text-sm text-slate-700">{tr('The proposal starts from what this class finds hard and the experiments we have for the topic. You change whatever you like.')}</p>}

          {plan && !run && (
            <>
              <ol className="space-y-2">
                {plan.parts.map((p, i) => (
                  <li key={p.id} data-part={p.kind} className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 p-2">
                    <select aria-label={tr('Kind of part {n}', { n: i + 1 })} value={p.kind} onChange={(e) => edit(i, { kind: e.target.value as PartKind, lab: undefined, ready: undefined })} className={`${FIELD} w-32`}>
                      {PART_KINDS.map((k) => <option key={k} value={k}>{KIND[k]()}</option>)}
                    </select>
                    <input aria-label={tr('Title of part {n}', { n: i + 1 })} value={p.title} maxLength={160} onChange={(e) => edit(i, { title: e.target.value }, false)} onBlur={() => { if (p.title.trim()) save(plan); else setPlan(saved); }} className={`${FIELD} min-w-[10rem] flex-1`} />
                    <label className="flex items-center gap-1.5 text-xs text-slate-700">
                      <input type="number" min={1} max={MAX_LESSON} aria-label={tr('Minutes of part {n}', { n: i + 1 })} value={p.minutes} onChange={(e) => { const m = Math.round(Number(e.target.value)); if (m >= 1 && m <= MAX_LESSON) edit(i, { minutes: m }); }} className={`${FIELD} w-16`} />{tr('min')}
                    </label>
                    <label className="flex min-h-9 items-center gap-1.5 text-xs text-slate-700"><input type="checkbox" checked={p.optional} onChange={(e) => edit(i, { optional: e.target.checked })} />{tr('if there is time')}</label>
                    <span className="flex">
                      <button type="button" disabled={!i} onClick={() => swap(i, i - 1)} aria-label={tr('Move part {n} up', { n: i + 1 })} className={ICON}><ArrowUp className="h-4 w-4" /></button>
                      <button type="button" disabled={i === plan.parts.length - 1} onClick={() => swap(i, i + 1)} aria-label={tr('Move part {n} down', { n: i + 1 })} className={ICON}><ArrowDown className="h-4 w-4" /></button>
                      <button type="button" disabled={plan.parts.length === 1} onClick={() => save({ ...plan, parts: plan.parts.filter((_, k) => k !== i) })} aria-label={tr('Remove part {n}', { n: i + 1 })} className={ICON}><Trash2 className="h-4 w-4" /></button>
                    </span>
                    {p.lab && labById(p.lab) && <p className="w-full px-1 text-xs text-slate-600">{tr('From our laboratory. It opens on the board with one press when its time comes.')}</p>}
                  </li>
                ))}
              </ol>
              <div className="flex flex-wrap items-center gap-3">
                <button type="button" disabled={plan.parts.length >= MAX_PARTS} onClick={() => save({ ...plan, parts: [...plan.parts, { id: `n${plan.parts.length + 1}`, kind: 'teach', title: tr('New part'), minutes: Math.max(1, off || 5), optional: false }] })} className={SIDE}><Plus className="h-4 w-4" />{tr('Add a part')}</button>
                <p data-sum className={`text-sm ${off ? 'font-semibold text-amber-900' : 'text-slate-700'}`}>
                  {tr('{sum} of {all} minutes', { sum, all: plan.minutes })}{off > 0 ? ` · ${tr('{n} to spare', { n: off })}` : off < 0 ? ` · ${tr('{n} too many', { n: -off })}` : ''}
                </p>
              </div>
            </>
          )}

          {run && saved && c && (
            <>
              <p data-lesson-left className="text-sm text-slate-700">
                {c.lessonLeft < 0 ? tr('The lesson is over') : tr('Bell in {time}', { time: clockText(c.lessonLeft) })} ({hhmm(run.endsAt)}){c.short > 0 && <b className="ml-2 text-amber-900">{tr('{n} min short for the rest', { n: c.short })}</b>}
              </p>
              <ol className="space-y-1.5">
                {saved.parts.map((p, i) => {
                  const here = i === run.at, taught = !here && p.id in run.spent, out = !here && !taught && !(p.id in run.gives);
                  return (
                    <li key={p.id} data-part={p.kind} data-state={here ? 'now' : taught ? 'done' : out ? 'out' : 'next'} aria-current={here ? 'step' : undefined} className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border px-3 py-2 text-sm ${here ? 'border-indigo-300 bg-indigo-50' : 'border-slate-200'}`}>
                      <span className={`min-w-0 flex-1 ${here ? 'font-bold' : ''} ${taught ? 'text-slate-600' : ''} ${out ? 'text-slate-600 line-through' : ''}`}>{p.title}</span>
                      <span className="text-xs tabular-nums text-slate-700">
                        {here ? (c.partLeft < 0 ? tr('over by {time}', { time: clockText(-c.partLeft) }) : tr('{time} left', { time: clockText(c.partLeft) })) : taught ? tr('took {time}', { time: clockText(run.spent[p.id]) }) : out ? tr('no time for it') : p.id in run.gives && run.gives[p.id] !== p.minutes ? tn(run.gives[p.id], '{n} minute instead of {planned}', '{n} min instead of {planned}', { planned: p.minutes }) : tr('{n} min', { n: p.minutes })}
                      </span>
                      {!here && <button type="button" onClick={() => send({ type: 'plan:act', act: 'part', part: p.id })} className="min-h-8 rounded-lg px-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-50">{tr('Go here')}</button>}
                    </li>
                  );
                })}
              </ol>
            </>
          )}
          {plan && (
            <div className="flex flex-wrap items-end gap-2">
              <label className="text-xs font-semibold text-slate-700">{run ? tr('Move the bell to') : tr('The bell rings at (optional)')}
                <input type="text" inputMode="numeric" placeholder="09:05" value={bell} onChange={(e) => setBell(e.target.value.trim())} className={`${FIELD} mt-1 block w-28 font-normal`} />
              </label>
              {run && <button type="button" disabled={!bell || badBell} onClick={() => { send({ type: 'plan:act', act: 'end', endsAt: at }); setBell(''); }} className={SIDE}>{tr('Change the time')}</button>}
              {badBell && <p role="alert" className="pb-2 text-xs text-rose-800">{tr('Write a time within the next two hours, like 09:05.')}</p>}
            </div>
          )}
          <p className="text-xs leading-relaxed text-slate-600">{tr('When a part runs over, the rest share the minutes that are left; parts marked “if there is time” go first. Students never see the plan.')}</p>
        </div>
        {plan && (
          <footer className="flex flex-wrap justify-end gap-2 border-t border-slate-200 px-4 py-3 sm:px-5">
            {run ? (
              <>
                <button type="button" onClick={() => send({ type: 'plan:act', act: 'stop' })} className={SIDE}><Square className="h-4 w-4" />{tr('Stop the clock')}</button>
                {c?.part && <button type="button" onClick={() => send({ type: 'plan:act', act: 'next' })} className={MAIN}>{c.next ? tr('Next: {title}', { title: c.next.title }) : tr('Finish')}</button>}
              </>
            ) : (
              <>
                <button type="button" onClick={() => send({ type: 'plan:act', act: 'clear' })} className={SIDE}>{tr('Delete the plan')}</button>
                <button type="button" disabled={badBell} onClick={() => { send({ type: 'plan:act', act: 'start', ...(at ? { endsAt: at } : {}) }); onClose(); }} className={MAIN}><Play className="h-4 w-4" />{tr('Start the lesson')}</button>
              </>
            )}
          </footer>
        )}
      </div>
    </div>
  );
};
export default LessonPlanModal;
