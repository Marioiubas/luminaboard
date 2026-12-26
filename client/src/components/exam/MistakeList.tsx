import React from 'react';
import type { CommonMistake } from '@shared/exam/mistakes';
import { t as tr } from '../../i18n';
import { RichText } from '../../utils/richMath';

/** Common mistakes on the page: more than these are not a subject for one lesson. */
const SHOWN = 8;
export const MistakeList: React.FC<{ mistakes: CommonMistake[]; plain?: boolean }> = ({ mistakes, plain }) => (
  <ul className="mt-1 divide-y divide-slate-100">
    {mistakes.slice(0, SHOWN).map((m) => (
      <li key={`${m.item} ${m.kind} ${m.ask} ${m.text}`} className="flex gap-3 py-2.5 text-sm">
        <span className="w-14 shrink-0 font-semibold tabular-nums" aria-label={tr('{n} of {of} students', { n: m.n, of: m.of })}>{m.n}/{m.of}</span>
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-xs text-slate-600">{!plain && <><b>{m.item}.</b> </>}<RichText text={m.ask} /></p>
          <p className="mt-0.5 overflow-x-auto">{m.kind === 'chose' && `${tr('They chose')}: `}{m.kind === 'line' && `${tr('They judged this wrongly')}: `}<RichText text={m.text} /></p>
        </div>
      </li>
    ))}
  </ul>
);
