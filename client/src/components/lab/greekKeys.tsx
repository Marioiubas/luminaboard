import React, { useRef } from 'react';
import { flushSync } from 'react-dom';
import { GREEK_MARKS, putMark } from '@shared/lang/greekAccent';
import { t as tr } from '../../i18n';

/**
 * Breathings and accents as buttons, for the field inside `children` that was used last. A mark goes on
 * the letter before the cursor; pressed again it comes off. Phones have no key for most of them.
 */
export const GreekKeys: React.FC<{ off?: boolean; children: React.ReactNode }> = ({ off, children }) => {
  const last = useRef<HTMLInputElement | null>(null);
  const names: Record<string, string> = { smooth: tr('Smooth breathing'), rough: tr('Rough breathing'), acute: tr('Acute accent'), circ: tr('Circumflex'), iota: tr('Iota subscript'), dia: tr('Diaeresis') };
  const press = (mark: string) => {
    const box = last.current;
    if (!box?.isConnected || box.disabled) return;
    const next = putMark(box.value, box.selectionStart ?? box.value.length, mark);
    // Through the element's own setter, so React sees it as typing.
    flushSync(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(box, next.text);
      box.dispatchEvent(new Event('input', { bubbles: true }));
    });
    box.focus();
    box.setSelectionRange(next.at, next.at);
  };
  return (
    <div onFocus={(e) => { if (e.target instanceof HTMLInputElement && e.target.type === 'text') last.current = e.target; }}>
      {!off && (
        <div className="mb-2 flex flex-wrap items-center gap-1 print:hidden" role="group" aria-label={tr('Breathings and accents')} data-greek-keys>
          {GREEK_MARKS.map((k) => (
            <button key={k.id} type="button" title={names[k.id]} aria-label={names[k.id]} data-mark-key={k.id} onMouseDown={(e) => e.preventDefault()} onClick={() => press(k.mark)}
              className="h-9 min-w-[36px] rounded-lg border border-slate-200 bg-white px-2 text-lg leading-none text-slate-800 hover:bg-slate-50">{k.sign}</button>
          ))}
          <span className="ml-1 text-xs text-slate-600">{tr('They go on the letter before the cursor.')}</span>
        </div>
      )}
      {children}
    </div>
  );
};
