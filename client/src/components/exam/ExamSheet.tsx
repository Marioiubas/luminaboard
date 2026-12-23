import React, { useState } from 'react';
import { flushSync } from 'react-dom';
import { readNumber, readNumbers, readSet } from '@shared/exam/answers';
import type { ExamAnswer, ExamAnswers, ExamItem, ExamQuestion } from '@shared/exam/types';
import { parseMath } from '@shared/math/equivalence';
import { t as tr, tn } from '../../i18n';
import { RichText } from '../../utils/richMath';
import { FamilyTree } from '../lab/FamilyTree';
import { GreekKeys } from '../lab/greekKeys';

/** Signs the answers of a subject need and a keyboard hides. */
export const signsOf = (subjectId: string): string[] =>
  ['C-2086', 'C-2079', 'C-2064', 'C-2073', 'C-2062'].includes(subjectId) ? [] : ['C-2360', 'C-2359'].includes(subjectId) ? ['·10^', '-'] : ['√', 'π', '^', 'e'];
export const LETTERS = 'αβγδεζηθικλμ';
const marksName = (n: number) => tn(n, '1 mark', '{n} marks');
const TEXT = 'h-10 w-full max-w-xs rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200 disabled:bg-slate-50';

const isEmpty = (a: ExamAnswer | undefined) => a === undefined || (typeof a === 'string' && !a.trim()) || (Array.isArray(a) && a.every((x) => x === null || x === undefined));
/** Items that can be answered here and have an answer. */
export function answered(questions: ExamQuestion[], answers: ExamAnswers): { done: number; of: number } {
  const items = questions.flatMap((q) => q.items).filter((i) => i.kind !== 'written');
  return { done: items.filter((i) => !isEmpty(answers[i.id]) && !(i.kind === 'code' && answers[i.id] === i.task?.starter)).length, of: items.length };
}

/** Can the app read what was typed? Said before the paper is handed in, not after. */
function unreadable(item: ExamItem, text: string): string | null {
  if (!text.trim()) return null;
  if (item.kind === 'number' && readNumber(text, item.unit) === null) return tr('This doesn’t read as a number. Write e.g. 3/2, -0.5, √3, e^2 or 2π.');
  if (item.kind === 'numbers' && !readNumbers(text)) return tr('Write only numbers, with spaces between them.');
  if (item.kind === 'set' && !readSet(text)) return tr('This doesn’t read as an interval. Write e.g. (-∞, 1] ∪ [3, +∞) or x > 2.');
  if (item.kind === 'formula') {
    try {
      parseMath(text.split('=').pop()!);
    } catch {
      return tr('This doesn’t read as a formula. Write e.g. 2x - 1, (x^2 - 3)e^x or (4e^x - 2)/(e^x + 1).');
    }
  }
  return null;
}

const Label: React.FC<{ tex?: string }> = ({ tex }) => (tex ? <span className="flex-shrink-0 text-sm text-slate-700"><RichText text={`$${tex}$`} /></span> : null);

const Typed: React.FC<{ item: ExamItem; value: string; onChange: (v: string) => void; locked: boolean; signs: string[] }> = ({ item, value, onChange, locked, signs }) => {
  const [left, setLeft] = useState(false);
  const bad = left && !locked ? unreadable(item, value) : null;
  const add = item.kind === 'set' ? ['∞', '∪', '[', ']'] : item.kind === 'numbers' ? [] : signs;
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <Label tex={item.label} />
        <input
          type="text" inputMode="text" autoComplete="off" autoCapitalize="off" spellCheck={false}
          aria-label={tr('Answer to {id}', { id: item.id })} aria-invalid={bad ? true : undefined} data-answer={item.id}
          value={value} disabled={locked} maxLength={300}
          onChange={(e) => onChange(e.target.value)} onBlur={() => setLeft(true)} onFocus={() => setLeft(false)}
          className={`${TEXT} ${bad ? '!border-amber-400' : ''}`}
        />
        {item.unit && <span className="text-sm text-slate-600">{item.unit}</span>}
        {!locked && add.length > 0 && (
          <span className="flex gap-1 print:hidden">
            {add.map((c) => (
              // Keeps the field in focus, so the sign goes where the student is writing.
              <button key={c} type="button" onMouseDown={(e) => e.preventDefault()} aria-label={tr('Write {sign}', { sign: c })}
                onClick={(e) => {
                  const box = e.currentTarget.parentElement!.parentElement!.querySelector('input')!;
                  const at = document.activeElement === box ? box.selectionStart ?? value.length : value.length;
                  // Written before the cursor moves, or the next key lands in front of the sign.
                  flushSync(() => onChange(value.slice(0, at) + c + value.slice(at)));
                  box.focus();
                  box.setSelectionRange(at + c.length, at + c.length);
                }}
                className="h-9 min-w-[36px] rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-700 hover:bg-slate-50">{c}</button>
            ))}
          </span>
        )}
      </div>
      {bad && <p className="mt-1 text-xs text-amber-800" role="status">{bad}</p>}
    </div>
  );
};

const listOf = (v: ExamAnswer | undefined, n: number): Array<number | null> => Array.from({ length: n }, (_, i) => (Array.isArray(v) ? v[i] ?? null : null));

export const ItemAnswer: React.FC<{ item: ExamItem; value: ExamAnswer | undefined; onChange: (v: ExamAnswer) => void; locked: boolean; signs: string[] }> = ({ item, value, onChange, locked, signs }) => {
  if (item.kind === 'choice')
    return (
      <fieldset className="space-y-1.5" disabled={locked}>
        <legend className="sr-only">{tr('Answer to {id}', { id: item.id })}</legend>
        {item.options!.map((o, i) => (
          <label key={i} className={`flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2 text-sm ${value === i ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 bg-white hover:border-slate-300'}`}>
            <input type="radio" name={`x-${item.id}`} data-answer={item.id} checked={value === i} onChange={() => onChange(i)} className="mt-0.5 h-4 w-4 text-indigo-600" />
            <span className="font-medium text-slate-500">{LETTERS[i]}.</span>
            <span className="min-w-0 flex-1"><RichText text={o} /></span>
          </label>
        ))}
      </fieldset>
    );
  if (item.kind === 'truth') {
    const said = listOf(value, item.statements!.length);
    return (
      <ol className="divide-y divide-slate-100">
        {item.statements!.map((s, i) => (
          <li key={i} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 py-2.5">
            <span className="min-w-0 flex-1 basis-64 text-sm"><b className="mr-1.5 font-medium text-slate-500">{LETTERS[i]}.</b><RichText text={s} /></span>
            <span className="flex gap-1.5" role="radiogroup" aria-label={tr('Answer to {id}', { id: `${item.id} ${LETTERS[i]}` })}>
              {[1, 0].map((v) => (
                <button key={v} type="button" role="radio" aria-checked={said[i] === v} disabled={locked} data-answer={item.id}
                  onClick={() => onChange(said.map((x, j) => (j === i ? v : x)))}
                  className={`h-9 rounded-lg border px-3 text-sm font-medium ${said[i] === v ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}>{v ? 'Σωστό' : 'Λάθος'}</button>
              ))}
            </span>
          </li>
        ))}
      </ol>
    );
  }
  if (item.kind === 'match') {
    const said = listOf(value, item.left!.length);
    return (
      <div className="grid gap-4 sm:grid-cols-2">
        <ol className="space-y-2">
          {item.left!.map((l, i) => (
            <li key={i} className="flex items-center gap-2 text-sm">
              <span className="min-w-0 flex-1"><b className="mr-1.5 font-medium text-slate-500">{i + 1}.</b><RichText text={l} /></span>
              <select aria-label={tr('Answer to {id}', { id: `${item.id} ${i + 1}` })} data-answer={item.id} disabled={locked} value={said[i] ?? ''}
                onChange={(e) => onChange(said.map((x, j) => (j === i ? (e.target.value === '' ? null : Number(e.target.value)) : x)))}
                className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-sm">
                <option value="">–</option>
                {item.right!.map((_, k) => <option key={k} value={k}>{LETTERS[k]}</option>)}
              </select>
            </li>
          ))}
        </ol>
        <ul className="space-y-2 text-sm">
          {item.right!.map((x, i) => <li key={i}><b className="mr-1.5 font-medium text-slate-500">{LETTERS[i]}.</b><RichText text={x} /></li>)}
        </ul>
      </div>
    );
  }
  if (item.kind === 'written')
    return <p className="rounded-lg border border-dashed border-slate-300 px-3 py-2 text-xs text-slate-600 print:h-40">{tr('Write this one on paper. It is marked by a person, with the criteria you see after handing in.')}</p>;
  if (item.kind === 'words') {
    // One line for each field, so a paper keeps a plain string.
    const said = (typeof value === 'string' ? value : '').split('\n');
    const names = item.fields!;
    const list = (
      <ol className={names.length > 1 ? 'grid gap-x-6 gap-y-3 sm:grid-cols-2' : ''}>
        {names.map((name, i) => (
          <li key={i}>
            <label className="block text-sm">
              {name ? <span className="mb-1 block"><b className="mr-1.5 font-medium text-slate-500">{LETTERS[i]}.</b>{name}</span> : <span className="sr-only">{tr('Answer to {id}', { id: item.id })}</span>}
              <input type="text" autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} data-answer={item.id} value={said[i] ?? ''} disabled={locked} maxLength={200}
                onChange={(e) => onChange(names.map((_, k) => (k === i ? e.target.value.replace(/\n/g, ' ') : said[k] ?? '')).join('\n'))}
                className={`${TEXT} ${name ? '' : '!max-w-xl'}`} />
            </label>
          </li>
        ))}
      </ol>
    );
    return item.greek ? <GreekKeys off={locked}>{list}</GreekKeys> : list;
  }
  if (item.kind === 'code') {
    const text = typeof value === 'string' ? value : item.task!.starter;
    return (
      <div className="space-y-2">
        <p className="text-xs text-slate-600">{tr('Example')}: {tr('reads {input}, writes {output}', { input: item.task!.sample.input.join(', '), output: item.task!.sample.output.join(' · ') })}</p>
        <textarea aria-label={tr('Answer to {id}', { id: item.id })} data-answer={item.id} value={text} disabled={locked} maxLength={5000} spellCheck={false} autoCapitalize="off"
          rows={Math.min(26, Math.max(10, text.split('\n').length + 2))} onChange={(e) => onChange(e.target.value)}
          className="w-full rounded-lg border border-slate-300 bg-white p-3 font-mono text-[13px] leading-5 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200 disabled:bg-slate-50" />
      </div>
    );
  }
  return <Typed item={item} value={typeof value === 'string' ? value : ''} onChange={onChange} locked={locked} signs={signs} />;
};

/** The questions, with a place under each for its answer (and later for its marks). */
export const ExamSheet: React.FC<{
  questions: ExamQuestion[];
  answers: ExamAnswers;
  onAnswer: (id: string, v: ExamAnswer) => void;
  locked: boolean;
  /** Buttons that write a sign, from `signsOf`. */
  signs: string[];
  after?: (item: ExamItem) => React.ReactNode;
}> = ({ questions, answers, onAnswer, locked, signs, after }) => (
  <div className="space-y-5">
    {questions.map((q) => (
      <section key={q.id} id={`thema-${q.id}`} data-question={q.id} className="scroll-mt-20 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 print:break-inside-auto print:border-0 print:p-0">
        <h2 className="flex items-baseline justify-between gap-3 border-b border-slate-100 pb-2">
          <span className="text-base font-bold">{/\d/.test(q.id) ? tr('Question {id}', { id: q.id }) : `ΘΕΜΑ ${q.id}`}</span>
          <span className="text-xs font-medium text-slate-500">{marksName(q.marks)}</span>
        </h2>
        {q.stem && <p className="mt-3 text-sm leading-relaxed"><RichText text={q.stem} /></p>}
        {q.reading && (
          <figure className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 print:bg-transparent" data-reading>
            <blockquote lang="grc" className="font-serif text-[17px] leading-8 text-slate-900">{q.reading.text}</blockquote>
            <figcaption className="mt-2 text-right text-xs text-slate-600">{q.reading.source}</figcaption>
          </figure>
        )}
        {q.code && <pre className="mt-3 overflow-x-auto rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-[13px] leading-5">{q.code}</pre>}
        <ol className="mt-1 divide-y divide-slate-100">
          {q.items.map((item) => (
            <li key={item.id} data-item={item.id} className="space-y-2.5 py-4 print:break-inside-avoid">
              {item.intro && <p className="rounded-lg bg-slate-50 px-3 py-2.5 text-sm leading-relaxed print:bg-transparent print:px-0"><RichText text={item.intro} /></p>}
              {item.family && <div className="max-w-xl overflow-x-auto rounded-lg border border-slate-200 bg-white p-2 print:border-0"><FamilyTree family={item.family} /></div>}
              {item.table && (
                <div className="overflow-x-auto">
                  <table className="text-sm">
                    <thead><tr>{item.table[0].map((h) => <th key={h} scope="col" className="border border-slate-200 bg-slate-50 px-3 py-1.5 text-left font-medium">{h}</th>)}</tr></thead>
                    <tbody>{item.table.slice(1).map((row, i) => <tr key={i}>{row.map((x, j) => <td key={j} className="border border-slate-200 px-3 py-1.5 tabular-nums">{x}</td>)}</tr>)}</tbody>
                  </table>
                </div>
              )}
              <p className="text-sm leading-relaxed">
                <b className="mr-2">{item.id}.</b><RichText text={item.ask} /> <span className="whitespace-nowrap text-xs text-slate-500">({marksName(item.marks)})</span>
              </p>
              <ItemAnswer item={item} value={answers[item.id]} onChange={(v) => onAnswer(item.id, v)} locked={locked} signs={signs} />
              {after?.(item)}
            </li>
          ))}
        </ol>
      </section>
    ))}
  </div>
);
