import React, { useContext, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Check as Tick, CircleAlert, CircleHelp, CircleX, CornerDownRight, Dot, Loader2 } from 'lucide-react';
import { latexToUnicode } from '@shared/latexUnicode';
import type { StepCheck, StepLine } from '@shared/math/steps';
import { getLang, t as tr } from '../../i18n';
import { richTextToHtml } from '../../utils/latex';
import { Bench, LabButton, LabFrame, Read, TextField, useLab, type LabProps } from './kit';

const lang = getLang() === 'el' ? 'el' : 'en';
/** The names Greek books use. */
const greek = (s: string) => (lang === 'el' ? s.replace(/\\(sin|cos|tan)(?![a-z])/g, (_m, f: string) => `\\operatorname{${{ sin: 'ημ', cos: 'συν', tan: 'εφ' }[f]}}`) : s);
const Say: React.FC<{ text: string; className?: string }> = ({ text, className = '' }) => <p className={`overflow-x-auto overflow-y-hidden ${className}`} dangerouslySetInnerHTML={{ __html: richTextToHtml(greek(text)) }} />;

/** The check runs beside the page; one that takes too long is given up. */
function useStepCheck(text: string): { check: StepCheck | null; busy: boolean; failed: boolean } {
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
  ok: { icon: <Tick className="h-4 w-4 text-emerald-700" />, row: '', name: () => tr('Right') },
  follows: { icon: <CornerDownRight className="h-4 w-4 text-slate-500" />, row: '', name: () => tr('Follows from the line before') },
  care: { icon: <CircleAlert className="h-4 w-4 text-amber-700" />, row: 'bg-amber-50', name: () => tr('Careful') },
  wrong: { icon: <CircleX className="h-4 w-4 text-rose-700" />, row: 'bg-rose-50', name: () => tr('Mistake') },
  unsure: { icon: <CircleHelp className="h-4 w-4 text-sky-700" />, row: 'bg-sky-50', name: () => tr('Not checked') },
  note: { icon: <Dot className="h-5 w-5 text-slate-300" />, row: '', name: () => tr('Note') },
};

export const verdictOf = (c: StepCheck): string =>
  c.first !== null ? tr('First mistake: line {n}.', { n: c.first })
    : c.lines.length < 2 ? tr('Write the solution under the exercise, one step on each line.')
      : c.lines.some((l) => l.status === 'unsure') ? tr('No mistake found, but some lines could not be checked.')
        : c.end === 'done' ? tr('Every step follows from the one before.')
          : tr('Right so far. It is not finished yet.');

const SIGNS: Array<[string, string]> = [['√', '√()'], ['^', '^'], ['π', 'π'], ['±', '±'], ['≤', '≤'], ['≥', '≥'], ['≠', '≠'], ['∞', '∞'], ['ή', lang === 'el' ? ' ή ' : ' or '], ['∫', '∫']];

const EXAMPLE = `(x+3)^2 = x^2+15\nx^2+9 = x^2+15\n9 = 15\n${lang === 'el' ? 'αδύνατη' : 'no solution'}`;
export const STEPS_START = { text: EXAMPLE as string, checked: EXAMPLE as string, hint: 0 as number };

/** `onCheck` hears each finished check, for the student's own record. */
export const StepsLab: React.FC<LabProps & { onCheck?: (c: StepCheck, text: string) => void; empty?: boolean }> = (props) => {
  const { v, set, locked } = useLab(props, props.empty ? { ...STEPS_START, text: '', checked: '' } : STEPS_START);
  const { hidden } = useContext(Bench);
  const { check, busy, failed } = useStepCheck(v.checked);
  const told = useRef('');
  const hear = useRef(props.onCheck);
  hear.current = props.onCheck;
  useEffect(() => {
    if (check && told.current !== v.checked) { told.current = v.checked; hear.current?.(check, v.checked); }
  }, [check, v.checked]);
  const box = useRef<HTMLDivElement>(null);
  const put = (sign: string) => {
    const area = box.current?.querySelector('textarea');
    const at = area?.selectionStart ?? v.text.length, to = area?.selectionEnd ?? at;
    flushSync(() => set({ text: v.text.slice(0, at) + sign + v.text.slice(to) }));
    const caret = at + (sign.endsWith('()') ? sign.length - 1 : sign.length);
    area?.focus();
    area?.setSelectionRange(caret, caret);
  };
  const stale = v.text.trim() !== v.checked.trim();
  const bad = check?.lines.find((l) => l.status === 'wrong');
  const go = () => set({ checked: v.text.trim() ? v.text : '', hint: 0 });
  return (
    <LabFrame
      locked={locked}
      stage={
        <div className="space-y-2" ref={box}>
          <TextField label={tr('The exercise on the first line, then one step on each line')} value={v.text} onChange={(text) => set({ text })} mono rows={8} max={2000} placeholder={'x^2-5x+6=0\nΔ=25-24=1\nx=(5±1)/2\nx=3 ή x=2'} />
          <div className="flex flex-wrap items-center gap-1.5">
            {SIGNS.map(([name, sign]) => <button key={name} type="button" disabled={locked} onMouseDown={(e) => e.preventDefault()} onClick={() => put(sign)} className="h-9 min-w-9 rounded-lg border border-slate-200 bg-white px-2 font-mono text-sm text-slate-800 hover:bg-slate-50 disabled:opacity-50" aria-label={tr('Write {sign}', { sign: name })}>{name}</button>)}
          </div>
        </div>
      }
      work={v.checked.trim() ? (
        <div className="space-y-2" data-steps aria-live="polite">
          {busy && <p className="flex items-center gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin" />{tr('Checking…')}</p>}
          {failed && <p role="alert" className="text-sm text-rose-800">{tr('The check did not finish. Try with fewer lines.')}</p>}
          {check && hidden && <p className="text-sm text-slate-600">{tr('The results are hidden.')}</p>}
          {check && !hidden && (
            <>
              <p className={`text-sm font-semibold ${check.first !== null ? 'text-rose-800' : check.end === 'done' ? 'text-emerald-800' : 'text-slate-800'}`} data-verdict>{verdictOf(check)}</p>
              {stale && <p className="text-xs text-slate-600">{tr('You changed the solution after this check. Press “Check” again.')}</p>}
              <ol className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white" data-hint={v.hint}>
                {check.lines.map((l, i) => (
                  <li key={i} data-line={l.line} data-status={l.status} className={`flex gap-2 px-2.5 py-2 ${LOOK[l.status].row}`}>
                    <span className="w-5 flex-shrink-0 pt-0.5 text-right text-xs tabular-nums text-slate-500">{l.line}</span>
                    <span className="flex h-6 w-5 flex-shrink-0 items-center justify-center" title={LOOK[l.status].name()}>{LOOK[l.status].icon}<span className="sr-only">{LOOK[l.status].name()}</span></span>
                    <div className="min-w-0 flex-1 space-y-1 text-slate-900">
                      <p className={`break-words font-mono text-sm ${l.status === 'note' ? 'text-slate-500' : ''}`}>{l.text}</p>
                      {l.say && <Say text={l.say} className="text-[13px] leading-snug text-slate-700" />}
                      {l.status === 'wrong' && l.slip && v.hint >= 1 && <Say text={l.slip} className="text-[13px] leading-snug text-slate-900" />}
                      {l.status === 'wrong' && l.right && v.hint >= 2 && <Say text={l.right} className="text-[13px] leading-snug text-slate-900" />}
                    </div>
                  </li>
                ))}
              </ol>
              {bad && (
                <div className="flex flex-wrap gap-2">
                  {bad.slip && v.hint < 1 && <LabButton onClick={() => set({ hint: 1 })}>{tr('What went wrong?')}</LabButton>}
                  {bad.right && v.hint < 2 && <LabButton onClick={() => set({ hint: 2 })}>{tr('What should hold here?')}</LabButton>}
                </div>
              )}
            </>
          )}
        </div>
      ) : undefined}
      controls={<LabButton primary onClick={go} disabled={!v.text.trim()} className="w-full">{tr('Check')}</LabButton>}
      readouts={check ? (
        <>
          <Read k={tr('First mistake')} tone={check.first !== null ? 'rose' : 'green'}>{check.first !== null ? tr('line {n}', { n: check.first }) : tr('none')}</Read>
          {bad?.slip && v.hint >= 1 && <span className="sr-only">{latexToUnicode(bad.slip)}</span>}
        </>
      ) : undefined}
      note={tr('Equations, inequalities, simplifying, derivatives, indefinite integrals and solving a formula for a letter. Each line is compared with the one before by exact algebra, not by AI. What cannot be proved is left as “not checked”.')}
    />
  );
};
