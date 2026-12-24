import React, { useEffect, useState } from 'react';
import { ArrowLeft, FlaskConical, Repeat } from 'lucide-react';
import { subjectById } from '@shared/books';
import { examPaperOf } from '@shared/curriculum/index';
import { FEW, type Coverage, type CoverageRow, type CoverageSubject } from '@shared/exam/coverage';
import { t as tr, tn, getLang } from '../../i18n';
import { labTitle } from '../lab';
import { labById } from '@shared/lab/catalog';
import { api, SIDE } from './examApi';

const CHIP = 'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium';
const grade = (id: string) => ({ A: tr('Class Α'), B: tr('Class Β'), C: tr('Class Γ') })[subjectById(id)?.grade ?? 'C'];
const day = (at: number) => new Date(at).toLocaleDateString(getLang() === 'el' ? 'el-GR' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

/** What our own checks can vouch for, per subject. True or false statements and criteria are never among them. */
const checkedByUs = (id: string): string => ({
  'C-2355': tr('A second method, written apart, solves every numeric question again.'),
  'C-2358': tr('A second method, written apart, solves the exercises of parts Γ and Δ again.'),
  'C-2086': tr('A second method, written apart, solves the exercises of parts Γ and Δ again.'),
  'C-2360': tr('A second method, written apart, solves the exercises again.'),
  'C-2064': tr('A second method, written apart, solves the exercises again.'),
  'C-2079': tr('The answers about programs come from running them.'),
  'C-2073': tr('The forms come from rules and were compared with an outside Latin tool. The lessons are not shown here: students open their book.'),
  'C-2062': tr('The forms come from rules. For part of the words they were compared with an outside dictionary. The taught texts come from a scholarly edition.'),
  'C-2074': tr('The literary texts were compared with Greek Wikisource. The articles are our own.'),
  'A-2027': tr('A second method, written apart, solves the exercises again.'),
  'B-2049': tr('A second method, written apart, solves the exercises again.'),
  'B-2052': tr('A second method, written apart, solves the exercises again.'),
  'C-5308': tr('A second method, written apart, solves the exercises again.'),
  'A-2028': tr('A second method, written apart, solves the exercises again.'),
  'B-2050': tr('A second method, written apart, solves the exercises again.'),
  'A-2032': tr('A second method, written apart, solves the exercises again.'),
  'B-2056': tr('A second method, written apart, solves the exercises again.'),
  'A-2033': tr('A second method, written apart, solves the exercises again.'),
  'B-2040': tr('What comes from a graph, a table or a calculation is worked out again by a second method. The rest was compared with the school book.'),
  'A-2024': tr('The ancient texts are genuine, in our own modern Greek. The facts were compared with the school book. The questions are our own.'),
  'B-2044': tr('The historical texts are genuine, in our own modern Greek, some through an English translation. The facts were compared with the school book. The questions are our own.'),
  'C-2068': tr('The historical texts are genuine, in our own modern Greek, some through an English translation. The facts were compared with the school book. The questions are our own.'),
  'A-2029': tr('The poems were compared with a second copy. The folk song and the prose follow Greek Wikisource, and the passage of Martinengou the one copy we found. The other texts are our own, and the people in them are made up. The questions and the marking points are our own.'),
  'B-2053': tr('The literary texts were compared with Greek Wikisource and, for Cavafy, with a second edition on the web. The other texts are our own, and the people in them are made up. The questions and the marking points are our own.'),
  'B-2039': tr('The speech is read from the original, as the school book prints it. The parallel texts are put in modern Greek by us, and the unseen passages are short pieces of Attic prose. The forms come from rules. The questions are our own, and were compared with the school book.'),
  'A-2019': tr('The passages are read from the original, as the school book prints them. The forms come from rules. The translations, the renderings and the questions are our own, and were compared with the school book.'),
  'B-5302': tr('The forms come from rules. The lessons are not shown here: students open their book. What we say about them was compared with the school book. The questions are our own.'),
  'C-2069': tr('The historical texts and the numbers in the tables were compared with the school book, word for word. The questions are our own.'),
})[id] ?? '';

const Mark: React.FC<{ row: CoverageRow }> = ({ row }) => !row.questions
  ? <span className={`${CHIP} bg-slate-100 text-slate-700`} data-gap>{tr('No questions')}</span>
  : <span className={`${CHIP} ${row.questions < FEW ? 'bg-amber-50 text-amber-900' : 'bg-emerald-50 text-emerald-800'}`}>{tn(row.questions, '{n} question', '{n} questions')}</span>;

const Subject: React.FC<{ s: CoverageSubject; open: boolean; gaps: boolean }> = ({ s, open, gaps }) => {
  const national = s.exam === 'national';
  /** The exams inside the school get their questions subject by subject. */
  const counted = national || s.questions > 0;
  const parts = s.parts.map((p) => ({ ...p, rows: gaps && counted ? p.rows.filter((r) => r.questions < FEW) : p.rows })).filter((p) => p.rows.length);
  return (
    <details open={open} data-subject={s.id} className="group rounded-2xl border border-slate-200 bg-white">
      <summary className="flex cursor-pointer flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5 sm:px-5">
        <span className="min-w-0 flex-1 basis-56">
          <b className="block text-base text-slate-900">{s.name}{!national && <span className="font-normal text-slate-600"> · {grade(s.id)}</span>}</b>
          <span className="block text-sm text-slate-700" data-summary>
            {counted
              ? s.questions ? tr('{covered} of {lines} lines have questions', { covered: String(s.covered), lines: String(s.lines) }) : tr('No questions yet, {lines} lines', { lines: String(s.lines) })
              : tn(s.lines, '{n} line, no questions', '{n} lines, no questions')}
            {s.labs > 0 && ` · ${tn(s.labs, '{n} experiment', '{n} experiments')}`}
          </span>
        </span>
        {counted && (
          <span className="h-2 w-28 overflow-hidden rounded-full bg-slate-200" aria-hidden>
            <span className="block h-full bg-indigo-600" style={{ width: `${(100 * s.covered) / s.lines}%` }} />
          </span>
        )}
      </summary>
      <div className="space-y-4 border-t border-slate-100 px-4 py-4 sm:px-5">
        {counted && (
          <ul className="list-disc space-y-1 pl-5 text-sm text-slate-800">
            <li>{!s.papers.length ? tr('Practice papers: none.') : s.papers.length === examPaperOf(s.id)?.parts.length ? tr('Practice papers: whole, with parts {first} to {last}.', { first: s.papers[0], last: s.papers.at(-1)! }) : tr('Practice papers: only part {parts}. We have no questions for the others.', { parts: s.papers.join(', ') })}</li>
            {s.questions > 0 && <li>{tn(s.questions, '{n} kind of question', '{n} kinds of question')}{s.byHand > 0 && `, ${tr('{n} of them marked only by a person', { n: String(s.byHand) })}`}.</li>}
            {checkedByUs(s.id) && s.questions > 0 && <li>{checkedByUs(s.id)}</li>}
            {s.questions > 0 && (s.read
              ? <li data-checked>{s.read.ok === s.read.of ? tr('A teacher of the subject has read and approved all {of} questions, those of whole papers too. Last one: {day}.', { of: String(s.read.of), day: day(s.read.on) }) : tr('A teacher of the subject has read and approved {n} of the {of} questions, those of whole papers too. Last one: {day}. The others have not been approved by a teacher.', { n: String(s.read.ok), of: String(s.read.of), day: day(s.read.on) })} <span data-twice>{s.read.twice ? tn(s.read.twice, '{n} of them has been approved by two teachers, each on their own.', '{n} of them have been approved by two teachers, each on their own.') : tr('No question has been approved by a second teacher yet.')}</span></li>
              : <li data-unchecked><b>{tr('No teacher of the subject has read the questions yet.')}</b></li>)}
          </ul>
        )}
        {parts.map((p, i) => (
          <section key={i}>
            <h3 className="text-sm font-semibold text-slate-900">{p.heading}</h3>
            {p.labs.length > 0 && (
              <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                {p.labs.map((id) => <a key={id} href={`/?view=lab&id=${id}`} className="inline-flex items-center gap-1 text-xs font-medium text-indigo-700 hover:underline"><FlaskConical className="h-3.5 w-3.5" />{labTitle(labById(id)!)}</a>)}
              </p>
            )}
            <ul className="mt-1.5 divide-y divide-slate-100">
              {p.rows.map((r, j) => (
                <li key={j} className="flex flex-wrap items-start gap-x-3 gap-y-1 py-2" data-row>
                  <span className="min-w-0 flex-1 basis-60 whitespace-pre-line break-words text-sm text-slate-800">{r.line}</span>
                  {counted && (
                    <span className="flex flex-shrink-0 items-center gap-2">
                      <Mark row={r} />
                      {r.refs.length === 1 && <a href={`/?view=exam&id=${s.id}&p=${encodeURIComponent(r.refs[0])}`} className="inline-flex items-center gap-1 text-xs font-medium text-indigo-700 hover:underline"><Repeat className="h-3.5 w-3.5" />{tr('Practise')}</a>}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
        {!parts.length && <p className="text-sm text-slate-700">{tr('Every line has at least {n} questions.', { n: String(FEW) })}</p>}
      </div>
    </details>
  );
};

/** Public: what the app has for every line of the exam decision, who has checked it, and what is missing. */
export const CoveragePage: React.FC<{ id?: string; onBack: () => void }> = ({ id, onBack }) => {
  const [table, setTable] = useState<Coverage | null>(null);
  const [error, setError] = useState('');
  const [gaps, setGaps] = useState(false);
  const load = () => { setError(''); void api<Coverage>('/api/coverage').then((r) => (r.ok ? setTable(r.value) : setError(r.status ? r.error : tr('No connection. Try again.')))); };
  useEffect(load, []);
  const national = table?.subjects.filter((s) => s.exam === 'national') ?? [];
  const school = table?.subjects.filter((s) => s.exam === 'school') ?? [];
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white">
        <div className="mx-auto flex min-h-[52px] max-w-4xl items-center gap-3 px-3 sm:px-4">
          <button type="button" onClick={onBack} aria-label={tr('Back')} className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"><ArrowLeft className="h-4 w-4" /></button>
          <b className="text-sm">{tr('What we cover and what is missing')}</b>
        </div>
      </header>
      <main className="mx-auto max-w-4xl space-y-5 px-3 py-5 sm:px-4">
        <p className="text-sm leading-relaxed text-slate-800">{tr('Each line is from the ministry’s decision on what is examined, in its own words. The numbers are counted from the questions themselves.')}</p>
        {error && <p role="alert" className="flex flex-wrap items-center gap-3 text-sm text-red-700">{error}<button type="button" onClick={load} className={SIDE}>{tr('Try again')}</button></p>}
        {!table && !error && <p className="text-sm text-slate-600">{tr('Loading…')}</p>}
        {table && (
          <>
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-lg font-bold">{tr('National exams {year}', { year: String(table.examYear) })}</h1>
                <label className="flex items-center gap-2 text-sm text-slate-800"><input type="checkbox" data-gaps checked={gaps} onChange={(e) => setGaps(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-indigo-600" />{tr('Only lines with few or no questions')}</label>
              </div>
              {national.map((s) => <Subject key={s.id} s={s} gaps={gaps} open={s.id === id} />)}
            </section>
            <section className="space-y-3">
              <h2 className="text-lg font-bold">{tr('Exams inside the school')}</h2>
              <p className="text-sm text-slate-800">{tr('Each says whether it has questions. For the others there are the books, some experiments and the live lesson.')}</p>
              {school.map((s) => <Subject key={`${s.id}${s.name}`} s={s} gaps={gaps} open={s.id === id} />)}
            </section>
            <p className="text-sm"><a href="/?view=review" data-invite-link className="font-semibold text-indigo-700 hover:underline">{tr('For the owner of the site: invite teachers to read the questions')}</a></p>
            <p className="text-sm"><a href="/?view=pilot" data-pilot-link className="font-semibold text-indigo-700 hover:underline">{tr('For the owner of the site: trial in schools')}</a></p>
          </>
        )}
      </main>
    </div>
  );
};
