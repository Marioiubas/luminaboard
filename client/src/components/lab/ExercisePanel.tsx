import React, { useMemo, useState } from 'react';
import { CheckCircle2, Dices, Eye, Lightbulb, RotateCcw, SkipForward, X, XCircle } from 'lucide-react';
import { exercise, markAnswer, markGoal, nextKey, otherNumbers, type Exercise, type Verdict } from '@shared/lab/exercises';
import type { SyncedState } from '@shared/types';
import { getLang, t as tr } from '../../i18n';
import { richTextToHtml } from '../../utils/latex';
import { LabButton, type LabProps } from './kit';

/** One exercise of an experiment: its text, a place to answer, and the solution (shared/lab/exercises.ts). */
const lang = getLang() === 'el' ? 'el' : 'en';
const spin = () => Math.floor(Math.random() * 99999);

/** What somebody wrote, kept while the experiment moves between the board and the full view. */
const drafts = new Map<string, { text: string; verdict: Verdict | null }>();

export interface ExercisePanelProps {
  lab: string;
  exKey: string;
  /** The experiment's settings now. */
  live: () => SyncedState;
  /** The teacher, or somebody alone: they choose the exercise and may look at the solution. */
  leads: boolean;
  /** The solution is shown to everyone. */
  shown: boolean;
  onShown: (on: boolean) => void;
  /** Starts an exercise: its settings, with the results hidden. */
  onStart: (key: string, v: SyncedState) => void;
  /** Sets the experiment to the solution, results in view. */
  onShow: (v: SyncedState) => void;
  onClose: () => void;
  /** Settings the student may change on their own screen, for an exercise about setting the experiment. */
  onAgain?: (v: SyncedState) => void;
  klass?: LabProps['klass'];
}

const Rich: React.FC<{ text: string }> = ({ text }) => <span dangerouslySetInnerHTML={{ __html: richTextToHtml(text) }} />;

function sentence(v: Verdict, e: Exercise): string {
  if (v.is === 'right') return tr('Correct!');
  if (v.is === 'unit') return tr('That unit is not one for the quantity asked.');
  if (v.is === 'unread') return tr('Write a number, for example 12.5.');
  if (v.is === 'moved') return tr('A setting the exercise gives was changed. Start it again.');
  return v.say ?? (e.kind === 'goal' ? tr('Not yet. Work it out on paper first, then set it.') : tr('That is not it. Check your work and try again.'));
}

const ExercisePanel: React.FC<ExercisePanelProps> = ({ lab, exKey, live, leads, shown, onShown, onStart, onShow, onClose, onAgain, klass }) => {
  const e = useMemo(() => exercise(exKey, lab, lang, live()), [exKey, lab]); // eslint-disable-line react-hooks/exhaustive-deps
  const [at, setAt] = useState(exKey);
  const [text, setText] = useState(() => drafts.get(exKey)?.text ?? '');
  const [verdict, setVerdict] = useState<Verdict | null>(() => drafts.get(exKey)?.verdict ?? null);
  if (at !== exKey) {
    setAt(exKey);
    setText(drafts.get(exKey)?.text ?? '');
    setVerdict(drafts.get(exKey)?.verdict ?? null);
  }
  const remember = (t: string, v: Verdict | null) => {
    if (drafts.size > 40) drafts.clear();
    drafts.set(exKey, { text: t, verdict: v });
    setText(t);
    setVerdict(v);
  };
  const go = (key: string | null) => {
    const next = key && exercise(key, lab, lang, live());
    if (next) onStart(next.key, next.v);
  };
  if (!e) {
    return (
      <div className="flex items-center gap-3 border-b border-slate-200 bg-slate-50 px-3 py-2" data-lab-exercise>
        <p className="flex-1 text-sm text-slate-700">{tr('This exercise is not in this experiment any more.')}</p>
        {leads && <LabButton onClick={onClose}><X className="h-3.5 w-3.5" />{tr('Close')}</LabButton>}
      </div>
    );
  }
  const check = () => {
    if (e.kind === 'goal') {
      const now = live();
      remember('', markGoal(exKey, lab, lang, now));
      klass?.send?.(exKey, { state: Object.fromEntries(Object.entries(now).filter(([k]) => k !== 'spec')) });
    } else {
      remember(text, markAnswer(exKey, lab, lang, text, live()));
      if (text.trim()) klass?.send?.(exKey, { text: text.trim() });
    }
  };
  const right = verdict?.is === 'right';
  const mayLook = leads || right || shown;
  const tally = klass?.tally?.key === exKey ? klass.tally : undefined;
  return (
    <section className="space-y-2.5 border-b border-indigo-100 bg-indigo-50/50 px-3 py-3 sm:px-4" data-lab-exercise={exKey} aria-label={tr('Exercise')}>
      <p className="max-w-3xl text-[15px] font-medium leading-relaxed text-slate-900">{e.text}</p>
      <form onSubmit={(ev) => { ev.preventDefault(); check(); }} className="flex flex-wrap items-center gap-2">
        {e.kind === 'find' && (
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <span className="sr-only">{tr('Your answer')}</span>
            <input value={text} onChange={(ev) => { setText(ev.target.value); setVerdict(null); }} maxLength={80} autoComplete="off" placeholder={tr('Your answer')} aria-label={tr('Your answer')} className="h-9 w-36 rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
            {e.unit}
          </label>
        )}
        <LabButton primary type="submit" disabled={e.kind === 'find' && !text.trim()}>{e.kind === 'goal' ? tr('Check my settings') : tr('Check')}</LabButton>
        {onAgain && e.kind === 'goal' && <LabButton onClick={() => { remember('', null); onAgain(e.v); }}><RotateCcw className="h-3.5 w-3.5" />{tr('Start again')}</LabButton>}
      </form>
      <p role="status" className={verdict ? `flex items-start gap-1.5 text-sm font-medium ${right ? 'text-emerald-800' : 'text-rose-800'}` : 'sr-only'}>
        {verdict && (right ? <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0" /> : <XCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />)}
        {verdict && <span>{sentence(verdict, e)}</span>}
      </p>
      {tally && leads && (
        <div className="text-sm text-slate-800" data-exercise-tally>
          <p><b className="tabular-nums">{tr('{right} of {tried} got it right', { right: tally.right, tried: tally.tried })}</b>{klass?.students ? <span className="text-slate-600"> · {tr('{n} in class now', { n: klass.students })}</span> : null}</p>
          {tally.slips.length > 0 && <ul className="mt-0.5 space-y-0.5 text-xs text-slate-700">{tally.slips.map((s) => <li key={s.say}><b className="tabular-nums">×{s.n}</b> {s.say}</li>)}</ul>}
        </div>
      )}
      {(shown || (right && !leads)) && (
        <div className="max-w-3xl space-y-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm leading-relaxed text-slate-900" data-exercise-solution>
          {e.how.map((line, i) => <p key={i} className="overflow-x-auto overflow-y-hidden"><Rich text={line} /></p>)}
          {e.answer && <p className="font-semibold">{tr('Answer: {x}', { x: e.answer })}</p>}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-1.5">
        {leads && <LabButton onClick={() => onShown(!shown)}><Lightbulb className="h-3.5 w-3.5" />{shown ? tr('Hide the solution') : tr('Show the solution')}</LabButton>}
        {(leads || (mayLook && onAgain)) && <LabButton onClick={() => onShow(e.solved)}><Eye className="h-3.5 w-3.5" />{tr('Show it in the experiment')}</LabButton>}
        {leads && (
          <>
            <LabButton onClick={() => go(otherNumbers(exKey, spin()))}><Dices className="h-3.5 w-3.5" />{tr('Other numbers')}</LabButton>
            <LabButton onClick={() => go(nextKey(lab, spin(), exKey, live()))}><SkipForward className="h-3.5 w-3.5" />{tr('Next exercise')}</LabButton>
            <span className="flex-1" />
            <LabButton onClick={onClose}><X className="h-3.5 w-3.5" />{tr('Close the exercise')}</LabButton>
          </>
        )}
      </div>
    </section>
  );
};
export default ExercisePanel;
