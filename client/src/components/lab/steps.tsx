import React, { useContext, useEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import { Loader2 } from 'lucide-react';
import { latexToUnicode } from '@shared/latexUnicode';
import type { StepCheck } from '@shared/math/steps';
import { getLang, t as tr } from '../../i18n';
import { FitsWords } from './fitsWords';
import { StepLines, useStepCheck, verdictOf } from './stepLines';
import { outcome, worded } from '@shared/math/evidence';
import { Bench, LabButton, LabFrame, Read, TextField, useLab, type LabProps } from './kit';

const lang = getLang() === 'el' ? 'el' : 'en';

const SIGNS: Array<[string, string]> = [['√', '√()'], ['^', '^'], ['π', 'π'], ['±', '±'], ['≤', '≤'], ['≥', '≥'], ['≠', '≠'], ['∞', '∞'], ['ή', lang === 'el' ? ' ή ' : ' or '], ['∫', '∫']];

const EXAMPLE = `(x+3)^2 = x^2+15\nx^2+9 = x^2+15\n9 = 15\n${lang === 'el' ? 'αδύνατη' : 'no solution'}`;

/** `onCheck` hears each finished check, for the student's own record. */
export const StepsLab: React.FC<LabProps & { onCheck?: (c: StepCheck, text: string) => void; empty?: boolean }> = (props) => {
  const example = props.empty ? '' : EXAMPLE;
  const { v, set, locked } = useLab(props, { text: example, checked: example, hint: 0 });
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
              <p className={`text-sm font-semibold ${check.first !== null ? 'text-rose-800' : /^(?:done|one|fine)$/.test(outcome(check).is) ? 'text-emerald-800' : 'text-slate-800'}`} data-verdict>{verdictOf(check)}</p>
              {stale && <p className="text-xs text-slate-600">{tr('You changed the solution after this check. Press “Check” again.')}</p>}
              <StepLines check={check} hint={v.hint} />
              {bad && (
                <div className="flex flex-wrap gap-2">
                  {bad.slip && v.hint < 1 && <LabButton onClick={() => set({ hint: 1 })}>{tr('What went wrong?')}</LabButton>}
                  {bad.right && v.hint < 2 && <LabButton onClick={() => set({ hint: 2 })}>{tr('What should hold here?')}</LabButton>}
                </div>
              )}
              {/* A mistake in the steps comes first. */}
              {!stale && !bad && check.lines.length > 1 && (worded(check) || outcome(check).is === 'open') && <FitsWords key={v.checked} text={v.checked} />}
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
