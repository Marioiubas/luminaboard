import React from 'react';
import { BookOpen, FlaskConical, Repeat } from 'lucide-react';
import { LYKEIO, bookUrl, subjectById } from '@shared/books';
import { examPlace, placeName } from '@shared/exam/places';
import { WEAK } from '@shared/exam/scores';
import type { ItemMark, SectionScore } from '@shared/exam/types';
import { labsForChapter } from '@shared/lab/catalog';
import { getLang, t as tr } from '../../i18n';
import { RichText } from '../../utils/richMath';
import { labTitle } from '../lab';
import { LETTERS } from './ExamSheet';

export const num = (v: number) => v.toLocaleString(getLang() === 'el' ? 'el-GR' : 'en-GB', { maximumFractionDigits: 2 });

const LOOK: Record<ItemMark['state'], string> = {
  right: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  part: 'border-amber-300 bg-amber-50 text-amber-900',
  wrong: 'border-rose-300 bg-rose-50 text-rose-900',
  blank: 'border-slate-300 bg-slate-50 text-slate-700',
  hand: 'border-indigo-300 bg-indigo-50 text-indigo-900',
};
const stateName = (m: ItemMark): string =>
  m.state === 'right' ? tr('Right answer') : m.state === 'part' ? tr('Partly right') : m.state === 'wrong' ? tr('Wrong answer') : m.state === 'blank' ? tr('No answer') : m.note === 'unread' ? tr('The app couldn’t read it') : tr('Marked by a person');

/** The right answer and how it comes out; criteria where a person marks. `plain`: nobody answered, so no signs of right and wrong. */
export const AnswerBody: React.FC<{ m: ItemMark; plain?: boolean }> = ({ m, plain }) => (
  <>
      {m.answer && <p className="overflow-x-auto"><span className="font-medium">{tr('Answer')}:</span> <RichText text={m.answer} /></p>}
      {m.why && (
        <ul className="space-y-1 text-[13px]">
          {m.why.map((w, i) => <li key={i}><b className="font-medium">{LETTERS[i]}.</b> {plain ? null : m.accents?.[i] ? <span className="font-medium">½ </span> : m.lines && !m.lines[i] && <span className="font-medium">✗ </span>}<RichText text={w} />{m.accents?.[i] && <span> ({tr('right letters, wrong accent or breathing: half the marks')})</span>}</li>)}
        </ul>
      )}
      {m.how && <p className="overflow-x-auto whitespace-pre-line text-[13px] leading-relaxed"><RichText text={m.how} /></p>}
      {m.criteria && (
        <div>
          <p className="font-medium">{tr('What the answer must have')}</p>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-[13px]">
            {m.criteria.map((c, i) => <li key={i}><RichText text={c.text} /> <b>({c.marks})</b></li>)}
          </ul>
        </div>
      )}
  </>
);

/** `all`: a marker may change what the app gave too. */
/** Under each answer: marks, the right answer and how it comes out; criteria where a person marks. */
export const ItemResult: React.FC<{ m: ItemMark; given?: number; onGive?: (marks: number | null) => void; all?: boolean; /** Practice of one question: right or not is enough. */ noMarks?: boolean }> = ({ m, given, onGive, all, noMarks }) => {
  const shown = given ?? (m.state === 'hand' ? undefined : m.got);
  // Marks for some of the lines of a question need not be whole.
  const choices = [...new Set([...Array.from({ length: m.max + 1 }, (_, i) => i), ...(m.state === 'hand' ? [] : [m.got]), ...(given === undefined ? [] : [given])])].sort((a, b) => a - b);
  return (
    <div className={`space-y-2 rounded-lg border px-3 py-2.5 text-sm ${LOOK[m.state]}`} data-mark={m.id} data-state={m.state}>
      <p className="flex items-baseline justify-between gap-3">
        <b>{stateName(m)}</b>
        {!noMarks && <span className="font-semibold">{shown === undefined ? `– / ${m.max}` : `${num(shown)} / ${m.max}`}</span>}
      </p>
      {m.note === 'tests' && m.tests && <p>{tr('The program was right for {n} of {of} sets of values.', { n: m.tests[0], of: m.tests[1] })}</p>}
      {m.note === 'syntax' && <p>{tr('The program doesn’t run: there is a mistake in how a command is written.')}</p>}
      {m.note === 'sampled' && <p>{tr('The app compared it with its own formula at many values of the variable and they agree. It has no algebraic proof that they are the same.')}</p>}
      {m.slip && <p className="overflow-x-auto" data-slip><b className="font-semibold">{tr('Likely mistake')}:</b> <RichText text={m.slip} /></p>}
      {m.tip && <p className="overflow-x-auto" data-tip><b className="font-semibold">{tr('How it is written at school')}:</b> <RichText text={m.tip} /></p>}
      <AnswerBody m={m} />
      {(m.state === 'hand' || all) && onGive && (
        <label className="flex flex-wrap items-center gap-2 print:hidden">
          <span>{tr('Marks for this answer')}</span>
          <select value={given ?? ''} data-give={m.id} onChange={(e) => onGive(e.target.value === '' ? null : Number(e.target.value))} className="h-9 rounded-lg border border-indigo-300 bg-white px-2 text-sm text-slate-900">
            <option value="">–</option>
            {choices.map((v) => <option key={v} value={v}>{num(v)}</option>)}
          </select>
          <span className="text-xs">/ {m.max}</span>
        </label>
      )}
    </div>
  );
};

/** The section's page in the official book, and experiments that go with it. */
export function helpFor(subjectId: string, ref: string): { title: string; url: string | null; lab: ReturnType<typeof labsForChapter>[number] | null } | null {
  const place = examPlace(subjectId, ref);
  if (!place) return null;
  const book = LYKEIO.books[place.bookId];
  const chapter = book?.chapters?.find((c) => c[0] === place.chapter);
  const section = !place.section ? undefined : chapter?.[2]?.find((s) => new RegExp(`^${place.section.replace(/\./g, '\\.')}[.\\s]`).test(s[0]) || s[0].toLowerCase().includes(place.title.toLowerCase()));
  const subject = subjectById(subjectId);
  const lab = subject ? labsForChapter(subject.grade, subject.area, [place.title])[0] ?? null : null;
  return { title: /^\d+$/.test(place.section) ? `${tr(place.bookId === '5486' ? 'Unit {n}' : 'Chapter {n}', { n: place.section })} ${place.title}` : placeName(place), url: book ? bookUrl(book, section?.[1] ?? chapter?.[1]) : null, lab };
}

/** Marks for each section, the weakest first, with where to go next. */
export const SectionTable: React.FC<{ subjectId: string; scores: SectionScore[]; onPractise?: (ref: string) => void; canPractise?: (ref: string) => boolean; onlyWeak?: boolean }> = ({ subjectId, scores, onPractise, canPractise, onlyWeak }) => {
  const rows = scores.filter((s) => !onlyWeak || s.got / s.max < WEAK);
  if (!rows.length) return null;
  return (
    <>
    <ul className="divide-y divide-slate-100" data-sections>
      {rows.map((s) => {
        const help = helpFor(subjectId, s.at);
        if (!help) return null;
        const part = s.got / s.max;
        return (
          <li key={s.at} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 py-2.5 text-sm" data-section={s.at}>
            <span className="min-w-0 flex-1 basis-56">{help.title}</span>
            <span className="flex w-36 items-center gap-2" aria-label={`${tr('{n} of {of} marks', { n: num(s.got), of: num(s.max) })}${s.estimated ? `, ${tr('estimated')}` : ''}`} data-estimated={s.estimated || undefined}>
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100"><span className={`block h-full rounded-full ${part >= WEAK ? 'bg-emerald-500' : part >= 0.4 ? 'bg-amber-500' : 'bg-rose-500'}`} style={{ width: `${Math.max(3, part * 100)}%` }} /></span>
              <span className="text-xs tabular-nums text-slate-600">{s.estimated && '≈ '}{num(s.got)}/{num(s.max)}</span>
            </span>
            <span className="flex flex-wrap gap-x-3 gap-y-1 text-xs font-medium print:hidden">
              {help.url && <a href={help.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-indigo-700 hover:underline"><BookOpen className="h-3.5 w-3.5" />{tr('Book')}</a>}
              {help.lab && <a href={`/?view=lab&id=${help.lab.id}`} target="_blank" rel="noopener noreferrer" title={labTitle(help.lab)} className="inline-flex items-center gap-1 text-indigo-700 hover:underline"><FlaskConical className="h-3.5 w-3.5" />{tr('Experiment')}</a>}
              {onPractise && canPractise?.(s.at) && <button type="button" onClick={() => onPractise(s.at)} className="inline-flex items-center gap-1 text-indigo-700 hover:underline"><Repeat className="h-3.5 w-3.5" />{tr('Practise')}</button>}
            </span>
          </li>
        );
      })}
    </ul>
    {rows.some((s) => s.estimated) && <p className="pt-2 text-xs text-slate-600" data-estimate>{tr('≈ Estimated: a teacher gave one mark to a question on several sections, and the app shared it out between them.')}</p>}
    </>
  );
};
