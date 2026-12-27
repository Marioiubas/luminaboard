import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Dices, Eye, Lightbulb, List, PenLine, RotateCcw, SkipForward, SlidersHorizontal, X, XCircle } from 'lucide-react';
import { exercise, markAnswer, markGoal, nextKey, otherNumbers, type Exercise, type Verdict } from '@shared/lab/exercises';
import { allOf, changeNumber, numbersFrom, piecesOf, type Changed, type Piece } from '@shared/lab/ownNumbers';
import type { SyncedState } from '@shared/types';
import { getLang, t as tr } from '../../i18n';
import { richTextToHtml } from '../../utils/latex';
import { LabButton, type LabProps } from './kit';
import PasteExercise from './PasteExercise';

const LabChapters = lazy(() => import('../books/LabChapters'));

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
  /** The settings the experiment had before the exercise. */
  before?: () => SyncedState | null;
}

const Rich: React.FC<{ text: string }> = ({ text }) => <span dangerouslySetInnerHTML={{ __html: richTextToHtml(text) }} />;

function sentence(v: Verdict, e: Exercise): string {
  if (v.is === 'right') return tr('Correct!');
  if (v.is === 'unit') return tr('That unit is not one for the quantity asked.');
  if (v.is === 'unread') return tr('Write a number, for example 12.5.');
  if (v.is === 'moved') return tr('A setting the exercise gives was changed. Start it again.');
  return v.say ?? (e.kind === 'goal' ? tr('Not yet. Work it out on paper first, then set it.') : tr('That is not it. Check your work and try again.'));
}

/** The text of an exercise with its numbers to be written anew: a click on one opens it for typing. */
const OwnText: React.FC<{ pieces: Piece[]; onChange: (k: string, typed: string) => boolean }> = ({ pieces, onChange }) => {
  const [open, setOpen] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const back = useRef<string | null>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  useEffect(() => {
    if (open || !back.current) return;
    buttons.current.get(back.current)?.focus();
    back.current = null;
  });
  const done = (k: string, was: string, keyboard: boolean) => {
    if (open !== k) return;
    if (typed.trim() && typed.trim() !== was && !onChange(k, typed) && keyboard) return;
    if (keyboard) back.current = k;
    setOpen(null);
  };
  return (
    <p className="max-w-3xl text-[15px] font-medium leading-relaxed text-slate-900">
      {pieces.map((p, i) => !p.k ? <React.Fragment key={i}>{p.text}</React.Fragment> : open === p.k ? (
        <input
          key={p.k}
          autoFocus
          value={typed}
          maxLength={200}
          inputMode={p.words ? 'text' : 'decimal'}
          autoComplete="off"
          aria-label={tr('Your own value instead of {x}', { x: p.text })}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setTyped(e.target.value)}
          onBlur={() => done(p.k!, p.text, false)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') { e.preventDefault(); done(p.k!, p.text, true); }
            if (e.key === 'Escape') { e.stopPropagation(); back.current = p.k!; setOpen(null); }
          }}
          style={{ width: `${Math.min(34, Math.max(4, typed.length + 2))}ch` }}
          className="mx-0.5 max-w-full rounded border border-indigo-500 bg-white px-1 font-mono text-[15px] text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
      ) : (
        <button
          key={p.k}
          ref={(b) => { if (b) buttons.current.set(p.k!, b); else buttons.current.delete(p.k!); }}
          type="button"
          data-own={p.k}
          title={tr('Click to write your own')}
          aria-label={tr('{x}: write your own', { x: p.text })}
          onClick={() => { setTyped(p.text); setOpen(p.k!); }}
          className="inline cursor-text rounded border-b-2 border-dashed border-indigo-400 bg-white/70 px-0.5 text-left font-semibold text-indigo-900 hover:bg-indigo-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >{p.text}</button>
      ))}
    </p>
  );
};

const ExercisePanel: React.FC<ExercisePanelProps> = ({ lab, exKey, live, leads, shown, onShown, onStart, onShow, onClose, onAgain, klass, before }) => {
  const e = useMemo(() => exercise(exKey, lab, lang, live()), [exKey, lab]); // eslint-disable-line react-hooks/exhaustive-deps
  const pieces = useMemo(() => (leads && e ? piecesOf(exKey, lab, lang, live()) : []), [exKey, lab, leads]); // eslint-disable-line react-hooks/exhaustive-deps
  const [refused, setRefused] = useState('');
  const [list, setList] = useState<Exercise[] | null>(null);
  const [at, setAt] = useState(exKey);
  const [text, setText] = useState(() => drafts.get(exKey)?.text ?? '');
  const [verdict, setVerdict] = useState<Verdict | null>(() => drafts.get(exKey)?.verdict ?? null);
  if (at !== exKey) {
    setAt(exKey);
    setText(drafts.get(exKey)?.text ?? '');
    setVerdict(drafts.get(exKey)?.verdict ?? null);
    setRefused('');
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
    setList(null);
  };
  /** Starts the exercise with the teacher's own numbers, or says why it cannot be. */
  const own = (c: Changed): boolean => {
    if ('say' in c) {
      setRefused(c.say);
      return false;
    }
    setRefused('');
    if (c.key !== exKey) go(c.key);
    return true;
  };
  const fromExperiment = () => {
    const now = live(), moved = e && Object.entries(e.v).some(([k, x]) => k !== 't' && k !== 'playing' && k in now && now[k] !== x);
    const from = moved ? now : before?.();
    if (from) own(numbersFrom({ ...now, ...from }, exKey, lab, lang));
    else setRefused(tr('Set the experiment first: its sliders give the numbers.'));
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
      {pieces.length ? <OwnText key={exKey.split(':')[0]} pieces={pieces} onChange={(k, typed) => own(changeNumber(exKey, lab, lang, k, typed, live()))} /> : <p className="max-w-3xl text-[15px] font-medium leading-relaxed text-slate-900">{e.text}</p>}
      {leads && <p role="alert" className={refused ? 'text-sm font-medium text-rose-800' : 'sr-only'} data-own-refused>{refused}</p>}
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
            <LabButton onClick={fromExperiment} title={tr('The exercise takes the numbers the experiment has now')}><SlidersHorizontal className="h-3.5 w-3.5" />{tr('Numbers from the experiment')}</LabButton>
            <LabButton onClick={() => go(nextKey(lab, spin(), exKey, live()))}><SkipForward className="h-3.5 w-3.5" />{tr('Next exercise')}</LabButton>
            <LabButton onClick={() => setList(list ? null : allOf(lab, lang, spin(), live()))} aria-expanded={Boolean(list)}><List className="h-3.5 w-3.5" />{tr('All exercises')}</LabButton>
            {klass?.write && <LabButton onClick={() => klass.write!(tr('Exercise'), [e.text, ...(shown ? [...e.how, ...(e.answer ? [tr('Answer: {x}', { x: e.answer })] : [])] : [])])}><PenLine className="h-3.5 w-3.5" />{shown ? tr('Write it on the board with its solution') : tr('Write it on the board')}</LabButton>}
            <span className="flex-1" />
            <LabButton onClick={onClose}><X className="h-3.5 w-3.5" />{tr('Close the exercise')}</LabButton>
          </>
        )}
      </div>
      {leads && list && (
        <ol className="max-h-72 max-w-3xl divide-y divide-slate-200 overflow-y-auto rounded-lg border border-slate-200 bg-white" data-exercise-list>
          {list.map((x) => (
            <li key={x.key}>
              <button type="button" onClick={() => go(x.key)} className="block w-full px-3 py-2 text-left text-sm leading-relaxed text-slate-800 hover:bg-indigo-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500">{x.text}</button>
            </li>
          ))}
        </ol>
      )}
      {leads && list && <PasteExercise lab={lab} live={live} onUse={(p) => 'key' in p && own(p)} />}
      {/* In the laboratory they are under the experiment already. */}
      {leads && list && klass && <Suspense fallback={null}><LabChapters lab={lab} inside /></Suspense>}
    </section>
  );
};
export default ExercisePanel;
