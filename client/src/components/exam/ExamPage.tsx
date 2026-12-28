import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlarmClock, ArrowLeft, Loader2, Printer, Send } from 'lucide-react';
import { NATIONAL_EXAMS, SCHOOL_EXAMS, examFormOf, schoolPaperOf } from '@shared/curriculum';
import { placeName, type ExamPlace } from '@shared/exam/places';
import { addScores, sectionScores, totals } from '@shared/exam/scores';
import type { Remark } from '@shared/exam/essay';
import { REMARKS_IN, type ExamPaperView, type ExamResult } from '@shared/exam/types';
import { getLang, t as tr } from '../../i18n';
import { ExamSheet, answered, signsOf } from './ExamSheet';
import { EssayRemarks } from './EssayText';
import { ItemResult, SectionTable, num } from './ExamMarks';
import { ScopeOptions, firstScope, hasWhole, partMarks } from './ScopeOptions';
import { MAIN, SIDE, api, clock } from './examApi';
import { examOf, examRowsByClass, examSubjectName as subjectName, isPaper, isPart, onceEach } from './subjects';
import { clearLog, dropSitting, loadLog, loadSitting, saveLog, saveSitting, type Sitting } from './examStore';

type Section = ExamPlace & { questions: number };
interface SubjectRow { id: string; parts: string[]; sections: Section[] }
/** A section with only a line or two about it makes no exercise of its own. */
const ENOUGH = 2;
const scopeName = (p: Pick<ExamPaperView, 'scope'>, sections?: Section[]): string => {
  if (p.scope === 'full') return tr('Whole paper');
  if (isPart(p.scope)) return tr('Part {id}', { id: p.scope });
  const s = sections?.find((x) => x.ref === p.scope);
  return s ? placeName(s) : tr('One section');
};
const address = (subject?: string, seed?: number, scope?: string) => `/?view=exam${subject ? `&id=${subject}` : ''}${seed ? `&n=${seed}` : ''}${scope && scope !== 'full' ? `&p=${encodeURIComponent(scope)}` : ''}`;

/* ---------- Choosing ---------- */

const Setup: React.FC<{ rows: SubjectRow[]; subject: string; onSubject: (id: string) => void; busy: boolean; onStart: (o: { seed: number; scope: string; timed: boolean }) => void; given: { seed?: number; scope?: string } }> = ({ rows, subject, onSubject, busy, onStart, given }) => {
  const [scope, setScope] = useState(given.scope ?? 'full');
  const [timed, setTimed] = useState(true);
  const [seed, setSeed] = useState(given.seed ? String(given.seed) : '');
  const row = rows.find((r) => r.id === subject) ?? rows[0];
  const sections = row.sections.filter((s) => s.questions >= ENOUGH);
  const form = examFormOf(row.id);
  const national = NATIONAL_EXAMS.subjects.find((s) => s.subjects.includes(row.id)), school = national ? undefined : schoolPaperOf(row.id);
  const known = (scope === 'full' ? hasWhole(row) : row.parts.includes(scope) || sections.some((s) => s.ref === scope)) ? scope : firstScope(row);
  const marks = known === 'full' ? 100 : isPart(known) ? partMarks(row.id, known) : 0;
  const minutes = Math.round((marks * (form?.minutes ?? 180)) / 100);
  const log = loadLog().filter((r) => r.subjectId === row.id);
  const [, again] = useState(0);
  const weak = addScores(log.slice(0, 10).map((r) => r.sections));
  const day = (d: number | string) => new Date(d).toLocaleDateString(getLang() === 'el' ? 'el-GR' : 'en-GB', { day: 'numeric', month: 'long' });
  return (
    <div className="space-y-5">
      <div>
        <p className="max-w-3xl text-sm text-slate-600">{tr('Papers in the form of the official exam, with new numbers each time. The app has worked out every answer it marks. Proofs and explanations are marked by a person, with criteria.')}</p>
        {getLang() !== 'el' && <p className="mt-1 text-sm text-slate-600">{tr('The questions are in Greek, as in the exam.')}</p>}
      </div>
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="space-y-3" role="radiogroup" aria-label={tr('Subject')}>
          {examRowsByClass(rows).map((g) => (
            <div key={g.title} role="group" aria-label={g.title}>
              <p className="mb-1.5 text-xs font-medium text-slate-600">{g.title}</p>
              <div className="flex flex-wrap gap-2">
                {g.rows.map((r) => (
                  <button key={r.id} type="button" role="radio" aria-checked={r.id === row.id} data-subject={r.id} onClick={() => { onSubject(r.id); setScope(firstScope(r)); }}
                    className={`min-h-10 rounded-lg border px-3.5 py-1.5 text-left text-sm font-medium leading-snug ${r.id === row.id ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}>{r.name}</button>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium">{tr('What to write')}
            <select value={known} onChange={(e) => setScope(e.target.value)} data-scope className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal">
              <ScopeOptions row={row} />
              <optgroup label={tr('Practice on one section')}>
                {sections.map((s) => <option key={s.ref} value={s.ref}>{placeName(s)}</option>)}
              </optgroup>
            </select>
          </label>
          <label className="text-sm font-medium">{tr('Paper number')}
            <input type="text" inputMode="numeric" value={seed} data-seed maxLength={6} placeholder={tr('new each time')} onChange={(e) => setSeed(e.target.value.replace(/\D/g, ''))} className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal" />
            <span className="mt-1 block text-xs font-normal text-slate-500">{tr('The same number gives everyone the same paper.')}</span>
          </label>
        </div>
        {!hasWhole(row) && <p className="text-sm text-slate-600" data-missing-parts>{tr('Only parts {parts}. The app has no questions for the others.', { parts: row.parts.join(', ') })}</p>}
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={timed} onChange={(e) => setTimed(e.target.checked)} data-timed className="h-4 w-4 rounded border-slate-300 text-indigo-600" />
          {minutes ? tr('With a clock: {n} minutes', { n: minutes }) : tr('With a clock')}
        </label>
        <button type="button" disabled={busy} data-start onClick={() => onStart({ seed: Number(seed) || 1 + Math.floor(Math.random() * 999_998), scope: known, timed })} className={MAIN}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}{tr('Start')}
        </button>
        {national && <p className="text-xs text-slate-500">{tr('National exam {year}: {day}, {time}.', { year: String(NATIONAL_EXAMS.examYear), day: day(`${national.date}T12:00:00`), time: NATIONAL_EXAMS.start })} {national.notes ?? ''}</p>}
        {school && (
          <p className="text-xs text-slate-600" data-school-form>
            {tr('Exam inside the school, {n} minutes. The ministry’s question bank gives parts {bank}; the teachers of the class set the rest.', { n: String(school.minutes), bank: school.bank.join(', ') })} {school.notes ?? ''}{' '}
            <a href={SCHOOL_EXAMS.form.url} target="_blank" rel="noopener noreferrer" className="font-medium text-indigo-700 hover:underline">{SCHOOL_EXAMS.form.ref}</a>
          </p>
        )}
      </section>
      {log.length > 0 && (
        <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5" data-history>
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-sm font-bold">{tr('Your papers in {subject}', { subject: subjectName(row.id) })}</h2>
            <button type="button" onClick={() => { clearLog(); again((n) => n + 1); }} className="text-xs font-medium text-slate-600 hover:underline">{tr('Delete history')}</button>
          </div>
          <ul className="space-y-1 text-sm">
            {log.slice(0, 5).map((r) => <li key={r.at} className="flex flex-wrap gap-x-3"><span className="text-slate-500">{day(r.at)}</span><span className="min-w-0 flex-1">{scopeName(r, row.sections)}, {tr('no. {n}', { n: String(r.seed) })}</span><b className="tabular-nums">{num(r.got)} / {num(r.max)}</b></li>)}
          </ul>
          {weak.some((s) => s.got / s.max < 0.7) && (
            <div>
              <h3 className="text-sm font-semibold">{tr('Go back to')}</h3>
              <SectionTable subjectId={row.id} scores={weak} onlyWeak canPractise={(ref) => sections.some((s) => s.ref === ref)} onPractise={(ref) => onStart({ seed: 1 + Math.floor(Math.random() * 999_998), scope: ref, timed: false })} />
            </div>
          )}
          <p className="text-xs text-slate-500">{tr('Kept only in this browser.')}</p>
        </section>
      )}
      <p className="text-sm"><a href="/?view=coverage" className="font-semibold text-indigo-700 hover:underline">{tr('What we cover and what is missing')}</a></p>
    </div>
  );
};

/* ---------- The page ---------- */

export const ExamPage: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const asked = useMemo(() => { const q = new URLSearchParams(window.location.search); return { subject: q.get('id') ?? '', seed: Number(q.get('n')) || undefined, scope: q.get('p') ?? undefined }; }, []);
  const [rows, setRows] = useState<SubjectRow[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [subject, setSubject] = useState(asked.subject);
  const [sitting, setSitting] = useState<Sitting | null>(null);
  // A paper left half way is offered again, unless the link asks for another.
  const [left, setLeft] = useState<Sitting | null>(loadSitting);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [kept, setKept] = useState(true);
  const [now, setNow] = useState(Date.now());
  const live = useRef<Sitting | null>(null);
  live.current = sitting;
  const sending = useRef(false);

  const load = useCallback(async () => {
    setFailed(null);
    const r = await api<{ subjects: SubjectRow[] }>('/api/exam/subjects');
    if (!r.ok) return setFailed(r.error);
    // Two books, one exam: the subject is listed once, and a link to either book finds it.
    const once = onceEach(r.value.subjects);
    setSubject((id) => once.find((s) => examOf(s.id) === examOf(id))?.id ?? once[0]?.id ?? '');
    setRows(once);
  }, []);
  useEffect(() => void load(), [load]);

  const update = useCallback((next: Sitting) => {
    live.current = next;
    setSitting(next);
    setKept(saveSitting(next));
  }, []);

  const start = async ({ seed, scope, timed }: { seed: number; scope: string; timed: boolean }) => {
    setBusy(true);
    setError(null);
    const id = subject;
    const r = await api<ExamPaperView>(`/api/exam/paper?subject=${id}&seed=${seed}&scope=${encodeURIComponent(scope)}`);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    const at = Date.now();
    setNow(at);
    setLeft(null);
    update({ paper: r.value, startedAt: at, endsAt: timed ? at + r.value.minutes * 60_000 : null, answers: {} });
    window.history.replaceState({}, '', address(id, r.value.seed, r.value.scope));
    window.scrollTo(0, 0);
  };

  const handIn = useCallback(async () => {
    const s = live.current;
    if (!s || s.result || sending.current) return;
    sending.current = true;
    setBusy(true);
    setError(null);
    setAsking(false);
    const p = s.paper;
    const r = await api<ExamResult>('/api/exam/mark', { subject: p.subjectId, seed: p.seed, scope: p.scope, rev: p.rev, sealed: p.sealed, answers: s.answers });
    sending.current = false;
    setBusy(false);
    if (!r.ok) return setError(r.error);
    const handedAt = Date.now();
    update({ ...live.current!, result: r.value, hand: {}, handedAt });
    window.scrollTo(0, 0);
  }, [update]);

  const over = Boolean(sitting && !sitting.result && sitting.endsAt && now >= sitting.endsAt);
  useEffect(() => {
    if (!sitting || sitting.result || !sitting.endsAt) return;
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [sitting]);
  // Time is up: it is handed in as it stands. If the network fails, the button stays.
  useEffect(() => { if (over) void handIn(); }, [over, handIn]);

  const done = sitting?.result;
  const hand = sitting?.hand ?? {};
  const sum = done ? totals(done.marks, hand) : null;
  const scores = useMemo(() => (sitting?.result ? sectionScores(sitting.paper.questions, sitting.result.marks, sitting.hand) : []), [sitting]);
  useEffect(() => {
    if (!sitting?.result || !sum) return;
    saveLog({ subjectId: sitting.paper.subjectId, seed: sitting.paper.seed, scope: sitting.paper.scope, at: sitting.handedAt!, got: sum.got, max: sum.max - sum.open, sections: scores });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scores]);

  const leave = () => {
    if (!sitting) return onBack();
    if (done) dropSitting(); else setLeft(sitting);
    setSitting(null);
    setError(null);
    setAsking(false);
    setSubject(sitting.paper.subjectId);
    window.history.replaceState({}, '', address(sitting.paper.subjectId));
  };
  const remarks = sitting?.remarks ?? {};
  const askRemarks = async (item: string, answer: string): Promise<Remark[] | string> => {
    const p = sitting!.paper;
    const r = await api<{ remarks: Remark[] }>('/api/exam/remarks', { subject: p.subjectId, seed: p.seed, scope: p.scope, rev: p.rev, sealed: p.sealed, item, answer });
    if (!r.ok) return r.error;
    // Another paper may have been opened while Lumina was reading.
    const s = live.current;
    if (s && s.startedAt === sitting!.startedAt && r.value.remarks.length) update({ ...s, remarks: { ...s.remarks, [item]: r.value.remarks } });
    return r.value.remarks;
  };
  const count = sitting ? answered(sitting.paper.questions, sitting.answers) : null;
  const rest = sitting?.endsAt ? sitting.endsAt - now : null;
  const sections = rows?.find((r) => r.id === sitting?.paper.subjectId)?.sections;
  const byId = new Map(done?.marks.map((m) => [m.id, m]));

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 print:bg-white">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white print:static print:border-0">
        <div className="mx-auto flex min-h-[52px] max-w-4xl flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-1.5 sm:px-4">
          <button type="button" onClick={leave} aria-label={tr('Back')} className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 print:hidden"><ArrowLeft className="h-4 w-4" /></button>
          <h1 className="min-w-0 flex-1 truncate text-sm font-bold">
            {sitting ? `${subjectName(sitting.paper.subjectId)} · ${scopeName(sitting.paper, sections)}` : tr('Exam practice')}
            {sitting && <span className="ml-2 font-normal text-slate-500">{tr('no. {n}', { n: String(sitting.paper.seed) })}</span>}
          </h1>
          {sitting && !done && (
            <div className="flex items-center gap-2 print:hidden">
              {rest !== null && (
                <span role="timer" data-clock className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-semibold tabular-nums ${rest < 5 * 60_000 ? 'bg-rose-100 text-rose-900' : 'bg-slate-100 text-slate-800'}`}><AlarmClock className="h-4 w-4" />{clock(rest)}</span>
              )}
              <button type="button" onClick={() => (over ? void handIn() : setAsking(true))} disabled={busy} data-hand-in className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60">
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}{tr('Hand in')}
              </button>
            </div>
          )}
        </div>
        {error && <p role="alert" className="border-t border-rose-200 bg-rose-50 px-4 py-2 text-center text-xs font-medium text-rose-800">{error}</p>}
        {!kept && sitting && !done && <p role="status" className="border-t border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs text-amber-900">{tr('This browser doesn’t keep your answers. Don’t close or reload the page.')}</p>}
        {asking && count && (
          <div role="dialog" aria-label={tr('Hand in')} className="border-t border-slate-200 bg-white px-4 py-3">
            <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-3 text-sm">
              <span className="min-w-0 flex-1 basis-60">{count.done < count.of ? tr('{n} of {of} questions have an answer. Hand in anyway?', { n: count.done, of: count.of }) : tr('All questions have an answer. Hand in?')}</span>
              <button type="button" onClick={() => setAsking(false)} className={`${SIDE} !h-9`}>{tr('Keep writing')}</button>
              <button type="button" onClick={() => void handIn()} data-confirm-hand-in className={`${MAIN} !h-9`}>{tr('Hand in')}</button>
            </div>
          </div>
        )}
      </header>
      <main className="mx-auto max-w-4xl space-y-5 px-3 py-4 sm:px-4 print:max-w-none print:p-0">
        {!sitting && failed && <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900" role="alert">{failed} <button type="button" onClick={() => void load()} className="font-semibold underline">{tr('Try again')}</button></div>}
        {!sitting && !rows && !failed && <p className="flex items-center gap-2 py-8 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin" />{tr('Loading…')}</p>}
        {!sitting && left && (
          <section className="flex flex-wrap items-center gap-3 rounded-2xl border border-indigo-200 bg-indigo-50 p-4 text-sm" data-left>
            <p className="min-w-0 flex-1 basis-60">
              <b>{subjectName(left.paper.subjectId)} · {scopeName(left.paper, rows?.find((r) => r.id === left.paper.subjectId)?.sections)}</b>, {tr('no. {n}', { n: String(left.paper.seed) })}
              <span className="block text-indigo-900">{left.result ? tr('Handed in. You can see your marks again.') : left.endsAt && left.endsAt <= Date.now() ? tr('Time is up. Open it to hand it in.') : left.endsAt ? tr('You left it unfinished. The clock is still running: {time}', { time: clock(left.endsAt - Date.now()) }) : tr('You left it unfinished.')}</span>
            </p>
            <button type="button" onClick={() => { dropSitting(); setLeft(null); }} className={`${SIDE} !h-9`}>{tr('Discard')}</button>
            <button type="button" data-continue onClick={() => { setNow(Date.now()); update(left); setLeft(null); window.history.replaceState({}, '', address(left.paper.subjectId, left.paper.seed, left.paper.scope)); }} className={`${MAIN} !h-9`}>{tr('Open')}</button>
          </section>
        )}
        {!sitting && rows && rows.length > 0 && <Setup key={rows.length} rows={rows} subject={subject} onSubject={setSubject} busy={busy} onStart={(o) => void start(o)} given={asked} />}

        {sitting && done && sum && (
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5" data-result>
            <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
              <p><span className="block text-xs font-medium text-slate-500">{tr('Marks')}</span><b className="text-3xl tabular-nums" data-total>{num(sum.got)}</b> <span className="text-slate-600">/ {sum.max}</span></p>
              {sitting.paper.scope === 'full' && !sum.open && <p><span className="block text-xs font-medium text-slate-500">{tr('Out of 20')}</span><b className="text-3xl tabular-nums">{num(sum.got / 5)}</b></p>}
              {sum.open > 0 && <p className="min-w-0 flex-1 basis-64 text-sm text-slate-700" data-open>{tr('{n} marks are still open: they are for answers a person marks, or for ones the app couldn’t read. Give them below with the criteria, better with your teacher.', { n: num(sum.open) })}</p>}
            </div>
            {scores.length > 0 && (
              <div>
                <h2 className="text-sm font-bold">{tr('By section of the book')}</h2>
                <SectionTable subjectId={sitting.paper.subjectId} scores={scores} canPractise={(ref) => Boolean(sections?.some((s) => s.ref === ref && s.questions >= ENOUGH))} onPractise={(ref) => { setSubject(sitting.paper.subjectId); void start({ seed: 1 + Math.floor(Math.random() * 999_998), scope: ref, timed: false }); }} />
              </div>
            )}
            <div className="flex flex-wrap gap-2 print:hidden">
              <button type="button" onClick={leave} className={MAIN}>{tr('Another paper')}</button>
              <button type="button" onClick={() => window.print()} className={SIDE}><Printer className="h-4 w-4" />{tr('Print')}</button>
            </div>
          </section>
        )}
        {sitting && !done && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-slate-600 print:hidden">
            <span>{tr('{n} of {of} answered', { n: count!.done, of: count!.of })}</span>
            {sitting.paper.questions.length > 1 && <nav className="flex gap-1.5">{sitting.paper.questions.map((q) => <a key={q.id} href={`#thema-${q.id}`} onClick={(e) => { e.preventDefault(); document.getElementById(`thema-${q.id}`)?.scrollIntoView({ behavior: 'smooth' }); }} className="flex h-8 min-w-[32px] items-center justify-center rounded-lg border border-slate-200 bg-white px-2 font-medium text-slate-700 hover:bg-slate-50">{q.id}</a>)}</nav>}
            <button type="button" onClick={() => window.print()} className="ml-auto inline-flex items-center gap-1.5 font-medium text-indigo-700 hover:underline"><Printer className="h-4 w-4" />{tr('Print')}</button>
          </div>
        )}
        {sitting && <p className="text-xs text-slate-500">{tr('Questions made by the app, not official exam questions.')}</p>}
        {sitting && (
          <ExamSheet
            questions={sitting.paper.questions} paper={isPaper(sitting.paper.scope)} answers={sitting.answers} locked={Boolean(done) || over} signs={signsOf(sitting.paper.subjectId)}
            onAnswer={(id, v) => { const s = live.current!; if (!s.result) update({ ...s, answers: { ...s.answers, [id]: v } }); }}
            remarks={remarks} read
            after={done ? (item) => { const m = byId.get(item.id); const said = sitting.answers[item.id]; return m && <>{item.typed && typeof said === 'string' && <EssayRemarks id={item.id} text={said} remarks={remarks[item.id] ?? []} ask={REMARKS_IN.includes(sitting.paper.subjectId) && !remarks[item.id] ? () => askRemarks(item.id, said) : undefined} askLabel={tr('Remarks from Lumina')} />}<ItemResult m={m} given={hand[item.id]} onGive={(v) => { const s = live.current!; const next = { ...s.hand }; if (v === null) delete next[item.id]; else next[item.id] = v; update({ ...s, hand: next }); }} /></>; } : undefined}
          />
        )}
        {sitting && !done && <button type="button" onClick={() => (over ? void handIn() : (setAsking(true), window.scrollTo({ top: 0, behavior: 'smooth' })))} disabled={busy} className={`${MAIN} w-full sm:w-auto print:hidden`}><Send className="h-4 w-4" />{tr('Hand in')}</button>}
      </main>
    </div>
  );
};
export default ExamPage;
