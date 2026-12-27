import React, { useEffect, useRef, useState } from 'react';
import { Check as Tick, CircleAlert, CircleHelp, CircleX, CornerDownRight, Dot } from 'lucide-react';
import type { StepCheck, StepLine } from '@shared/math/steps';
import { outcome, worded } from '@shared/math/evidence';
import { getLang, t as tr } from '../../i18n';
import { richTextToHtml } from '../../utils/latex';

const lang = getLang() === 'el' ? 'el' : 'en';
/** The names Greek books use. */
const greek = (s: string) => (lang === 'el' ? s.replace(/\\(sin|cos|tan)(?![a-z])/g, (_m, f: string) => `\\operatorname{${{ sin: 'ημ', cos: 'συν', tan: 'εφ' }[f]}}`) : s);
const Say: React.FC<{ text: string; className?: string }> = ({ text, className = '' }) => <p className={`overflow-x-auto overflow-y-hidden ${className}`} dangerouslySetInnerHTML={{ __html: richTextToHtml(greek(text)) }} />;

/** The check runs beside the page; one that takes too long is given up. */
export function useStepCheck(text: string): { check: StepCheck | null; busy: boolean; failed: boolean } {
  const [out, setOut] = useState<{ text: string; check: StepCheck | null; failed: boolean }>({ text: '', check: null, failed: false });
  useEffect(() => {
    if (!text.trim()) return;
    const w = new Worker(new URL('./steps.worker.ts', import.meta.url), { type: 'module' });
    const give = (check: StepCheck | null) => { window.clearTimeout(timer); w.terminate(); setOut({ text, check, failed: !check }); };
    const timer = window.setTimeout(() => give(null), 12_000);
    w.onmessage = (e: MessageEvent<{ check: StepCheck | null }>) => give(e.data.check);
    w.onerror = () => give(null);
    w.postMessage({ id: 1, text, lang });
    return () => { window.clearTimeout(timer); w.terminate(); };
  }, [text]);
  const mine = out.text === text;
  return { check: mine ? out.check : null, busy: Boolean(text.trim()) && !mine, failed: mine && out.failed };
}

const LOOK: Record<StepLine['status'], { icon: React.ReactNode; row: string; name: () => string }> = {
  start: { icon: <Dot className="h-5 w-5 text-slate-500" />, row: '', name: () => tr('The exercise') },
  ok: { icon: <Tick className="h-4 w-4 text-emerald-700" />, row: '', name: () => tr('Proven') },
  follows: { icon: <CornerDownRight className="h-4 w-4 text-slate-500" />, row: '', name: () => tr('Follows from the line before') },
  care: { icon: <CircleAlert className="h-4 w-4 text-amber-700" />, row: 'bg-amber-50', name: () => tr('Careful') },
  wrong: { icon: <CircleX className="h-4 w-4 text-rose-700" />, row: 'bg-rose-50', name: () => tr('Mistake') },
  unsure: { icon: <CircleHelp className="h-4 w-4 text-sky-700" />, row: 'bg-sky-50', name: () => tr('Not checked') },
  note: { icon: <Dot className="h-5 w-5 text-slate-300" />, row: '', name: () => tr('Note') },
};

export const verdictOf = (c: StepCheck): string => {
  const o = outcome(c), said = sentence(c, o);
  // Similar triangles the wrong way round: every step after that is right, and so is not a word about the start.
  return (o.is === 'done' || o.is === 'going' || o.is === 'fine') && worded(c) ? `${said} ${tr('Whether your formula fits the words of the exercise, the steps cannot show.')}` : said;
};
const sentence = (c: StepCheck, o: ReturnType<typeof outcome>): string => {
  switch (o.is) {
    case 'wrong': return tr('First mistake: line {n}.', { n: o.line! });
    case 'care': return tr('Look at line {n} again: it may be wrong.', { n: o.line! });
    case 'short': return tr('Write the solution under the exercise, one step on each line.');
    case 'one': return tr('This line is right.');
    case 'open': return tr('No mistake found, but some lines could not be checked.');
    case 'done': return tr('Every step follows from the one before.');
    case 'fine': return tr('What you wrote is right.');
    default: return tr('Right so far. It is not finished yet.');
  }
};

/** On new work about one right solution in ten has a line called a mistake (docs/tutor.md), so it is said. */
export const CheckedByApp: React.FC = () => <p data-doubt className="text-xs text-slate-600">{tr('Look at that line yourself too: this check can be mistaken.')}</p>;

/** Each line with what the check found. `hint` 1 says what went wrong, 2 also what should hold. */
export const StepLines: React.FC<{ check: StepCheck; hint: number }> = ({ check, hint }) => (
  <>
    <ol className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white" data-hint={hint}>
      {check.lines.map((l, i) => (
        <li key={i} data-line={l.line} data-status={l.status} className={`flex gap-2 px-2.5 py-2 ${LOOK[l.status].row}`}>
          <span className="w-5 flex-shrink-0 pt-0.5 text-right text-xs tabular-nums text-slate-500">{l.line}</span>
          <span className="flex h-6 w-5 flex-shrink-0 items-center justify-center" title={LOOK[l.status].name()}>{LOOK[l.status].icon}<span className="sr-only">{LOOK[l.status].name()}</span></span>
          <div className="min-w-0 flex-1 space-y-1 text-slate-900">
            <p className={`break-words font-mono text-sm ${l.status === 'note' ? 'text-slate-500' : ''}`}>{l.text}</p>
            {l.say && <Say text={l.say} className="text-[13px] leading-snug text-slate-700" />}
            {l.status === 'wrong' && l.slip && hint >= 1 && <Say text={l.slip} className="text-[13px] leading-snug text-slate-900" />}
            {l.status === 'wrong' && l.right && hint >= 2 && <Say text={l.right} className="text-[13px] leading-snug text-slate-900" />}
          </div>
        </li>
      ))}
    </ol>
    {check.first !== null && <CheckedByApp />}
  </>
);

/**
 * The text of a solution, and a check of the lines somebody chooses. Whoever reads it has to choose:
 * a page has given values, words and several parts, and only the steps of one exercise follow from
 * each other. A right line under «F = m a» would be called a mistake if the page were judged whole.
 */
export const StepDesk: React.FC<{ text: string; onText?: (text: string) => void; label: string }> = ({ text, onText, label }) => {
  const area = useRef<HTMLTextAreaElement>(null);
  const [chosen, setChosen] = useState('');
  const { check, busy, failed } = useStepCheck(chosen);
  const go = () => {
    const el = area.current!;
    const from = text.lastIndexOf('\n', el.selectionStart - 1) + 1, end = text.indexOf('\n', Math.max(el.selectionStart, el.selectionEnd - 1));
    setChosen(el.selectionStart === el.selectionEnd ? '' : text.slice(from, end < 0 ? undefined : end).trim());
    setAsked(true);
  };
  const [asked, setAsked] = useState(false);
  return (
    <div className="space-y-2">
      <textarea ref={area} value={text} readOnly={!onText} aria-label={label} spellCheck={false} onChange={(e) => { onText?.(e.target.value); setAsked(false); setChosen(''); }} rows={Math.min(18, text.split('\n').length + 1)}
        className="w-full rounded-lg border border-slate-300 p-2.5 font-mono text-[13px] leading-6 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200" />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <button type="button" data-check-lines onMouseDown={(e) => e.preventDefault()} onClick={go} className="min-h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 hover:bg-slate-50">{tr('Check the lines you select')}</button>
        <span className="min-w-0 flex-1 basis-56 text-xs text-slate-600">{tr('One equation, inequality or simplification, from its first line to its last.')}</span>
      </div>
      <div aria-live="polite" className="space-y-1.5" data-checked-steps={asked || undefined}>
        {asked && !chosen && <p className="text-sm text-slate-700">{tr('Select some lines in the text first.')}</p>}
        {busy && <p className="text-sm text-slate-600">{tr('Checking…')}</p>}
        {failed && <p className="text-sm text-rose-800">{tr('The check did not finish. Try with fewer lines.')}</p>}
        {check && chosen && (check.what && check.what !== 'formula' && check.lines.some((l) => ['ok', 'follows', 'care', 'wrong'].includes(l.status))
          ? <><p className={`text-sm font-semibold ${check.first !== null ? 'text-rose-800' : 'text-slate-800'}`}>{verdictOf(check)}</p><StepLines check={check} hint={2} /></>
          : <p className="text-sm text-slate-700">{tr('The app cannot check these lines.')}</p>)}
      </div>
    </div>
  );
};
export default StepDesk;
