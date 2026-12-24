import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Loader2, PenLine } from 'lucide-react';
import { LESSON_TITLES } from '@shared/lesson/ready';
import { LESSON_REF, MAX_FIELD, MAX_NOTE, PAPER_REF, type GlossaKey, type ReviewDesk, type ReviewExample, type ReviewMark, type ReviewQuestion, type ReviewReader, type ReviewSectionView, type ReviewStatement, type Verdict } from '@shared/exam/review';
import type { ExamAnswers, ItemMark } from '@shared/exam/types';
import { getLang, t as tr, tn } from '../../i18n';
import { RichText } from '../../utils/richMath';
import { AnswerBody, helpFor } from './ExamMarks';
import { ExamSheet, signsOf } from './ExamSheet';
import { ReviewInvites } from './ReviewInvites';
import { MAIN, SIDE, api } from './examApi';
import { examSubjectName } from './subjects';

export const sectionName = (subjectId: string, ref: string): string =>
  ref.startsWith(LESSON_REF) ? tr('In the ready lesson: {title}', { title: LESSON_TITLES[ref.slice(LESSON_REF.length)] ?? ref }) :
  ref.startsWith(PAPER_REF) ? tr('Only in whole papers: Θέμα {part}', { part: ref.slice(PAPER_REF.length) }) : helpFor(subjectId, ref)?.title ?? ref;
const day = (at: number) => new Date(at).toLocaleDateString(getLang() === 'el' ? 'el-GR' : 'en-GB', { day: 'numeric', month: 'long' });
const failed = (r: { status: number; error: string }) => (r.status ? r.error : tr('No connection. Try again.'));

/** Which example was on the page, and what they had answered before they saw our answer. */
interface With { n?: number; no?: number; said?: ExamAnswers | boolean }
type Say = (id: string, verdict: Verdict | null, note: string, more?: With) => Promise<string | null>;

const FIRST = 'lumina.review.first';
const solvesFirst = (): boolean => { try { return localStorage.getItem(FIRST) !== 'no'; } catch { return true; } };

/** Whether the two answers agree, said in words. */
const Agrees: React.FC<{ solved: 'same' | 'other' }> = ({ solved }) => (
  <p role="status" data-agrees={solved} className={`rounded-lg px-3 py-2 text-sm font-medium ${solved === 'same' ? 'bg-emerald-50 text-emerald-950' : 'bg-amber-100 text-amber-950'}`}>
    {solved === 'same' ? tr('Your answer is the same as ours.') : tr('Your answer is not the same as ours. If ours is wrong, or both can be right, please write it.')}
  </p>
);

/** Right, or what is wrong with it. */
const Opinion: React.FC<{ id: string; mark?: ReviewMark; open: boolean; more?: With; say: Say }> = ({ id, mark, open, more, say }) => {
  const [writing, setWriting] = useState(false);
  const [note, setNote] = useState(mark?.note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const send = async (verdict: Verdict | null, text: string) => {
    setBusy(true);
    const problem = await say(id, verdict, text, more);
    setBusy(false);
    setError(problem);
    if (!problem) setWriting(false);
  };
  const small = '!h-11 !px-3.5 sm:!h-10';
  return (
    <div className="space-y-2" data-opinion={mark?.verdict ?? 'none'}>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={!open || busy} aria-pressed={mark?.verdict === 'ok'} data-ok onClick={() => void send(mark?.verdict === 'ok' ? null : 'ok', '')}
          className={`${SIDE} ${small} ${mark?.verdict === 'ok' ? '!border-emerald-700 !bg-emerald-700 !text-white' : ''}`}><Check className="h-4 w-4" />{tr('It is right')}</button>
        <button type="button" disabled={!open || busy} aria-pressed={mark?.verdict === 'fix'} aria-expanded={writing} data-fix onClick={() => { setNote(mark?.note ?? ''); setWriting(!writing); }}
          className={`${SIDE} ${small} ${mark?.verdict === 'fix' ? '!border-amber-600 !bg-amber-100 !text-amber-950' : ''}`}><PenLine className="h-4 w-4" />{mark?.verdict === 'fix' ? tr('Change the remark') : tr('Something is wrong')}</button>
        {busy && <Loader2 className="h-4 w-4 animate-spin text-slate-500" aria-label={tr('Saving…')} />}
      </div>
      {mark?.note && !writing && <p className="whitespace-pre-line rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-950" data-my-note>{mark.note}</p>}
      {writing && (
        <div className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3">
          <label className="block text-sm font-medium text-slate-900">{tr('What is wrong, and how should it be?')}
            <textarea value={note} maxLength={MAX_NOTE} rows={3} autoFocus data-note onChange={(e) => setNote(e.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-base font-normal focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200 sm:text-sm" />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy || !note.trim()} data-send onClick={() => void send('fix', note)} className={`${MAIN} ${small}`}>{tr('Save the remark')}</button>
            {mark?.verdict === 'fix' && <button type="button" disabled={busy} data-take-back onClick={() => void send(null, '')} className={`${SIDE} ${small}`}>{tr('Take it back')}</button>}
            <button type="button" onClick={() => setWriting(false)} className={`${SIDE} ${small}`}>{tr('Cancel')}</button>
          </div>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </div>
  );
};

const Statement: React.FC<{ s: ReviewStatement; mark?: ReviewMark; open: boolean; first: boolean; say: Say }> = ({ s, mark, open, first, say }) => {
  const [said, setSaid] = useState<boolean | undefined>();
  /** Once they have given an opinion it stays in view, also when they take it back. */
  const [seen, setSeen] = useState(Boolean(mark));
  const hidden = open && first && !mark && !seen;
  return (
    <li className="space-y-2.5 px-4 py-4 sm:px-5" data-statement={s.id}>
      <p className="text-sm leading-relaxed"><RichText text={s.text} /></p>
      {hidden ? (
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label={tr('What do you answer?')}>
          {[true, false].map((v) => <button key={String(v)} type="button" data-say={v} onClick={() => { setSaid(v); setSeen(true); }} className={`${SIDE} !h-11 !px-3.5 sm:!h-10`}>{v ? 'Σωστό' : 'Λάθος'}</button>)}
        </div>
      ) : (
        <>
          {said !== undefined && <Agrees solved={said === s.right ? 'same' : 'other'} />}
          <p className="text-sm leading-relaxed text-slate-700"><b className={`mr-2 rounded-md px-1.5 py-0.5 text-xs font-semibold ${s.right ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900'}`}>{s.right ? 'Σωστό' : 'Λάθος'}</b><RichText text={s.why} /></p>
          <Opinion id={s.id} mark={mark} open={open} more={{ said }} say={say} />
        </>
      )}
    </li>
  );
};

const Program: React.FC<{ k: GlossaKey }> = ({ k }) => (
  <div className="space-y-2" data-program>
    <p>{tr('Our solution. A student’s program is compared with it, on these values and some more by chance.')}</p>
    <pre className="overflow-x-auto rounded-lg border border-slate-200 bg-white p-3 font-mono text-[13px] leading-5">{k.solution}</pre>
    <ul className="space-y-1.5">
      {k.cases.map((c, i) => <li key={i} className="break-words"><b className="font-medium">{getLang() === 'el' ? c.note.el : c.note.en}</b>: {tr('reads {input}, writes {output}', { input: c.input.join(', '), output: c.output.join(' · ') })}</li>)}
    </ul>
  </div>
);

/** What the app tells a student who gives one of these answers. */
const Mistakes: React.FC<{ all: Array<[string, string]> }> = ({ all }) => (
  <div data-mistakes>
    <p className="font-medium">{tr('What a student sees after a usual mistake')}</p>
    <ul className="mt-1 space-y-1 text-[13px]">{all.map(([gives, say], i) => <li key={i} className="overflow-x-auto"><RichText text={gives} />: <RichText text={say} /></li>)}</ul>
  </div>
);

const Question: React.FC<{ q: ReviewQuestion; no: number; link: string; signs: string[]; mark?: ReviewMark; open: boolean; first: boolean; say: Say }> = ({ q, no, link, signs, mark, open, first, say }) => {
  const [said, setSaid] = useState<ExamAnswers>({});
  /** Our answer is on the page; with `result`, compared with theirs. */
  const [seen, setSeen] = useState(Boolean(mark));
  const [result, setResult] = useState<{ marks: ItemMark[]; solved: 'same' | 'other' } | null>(null);
  const hidden = open && first && !mark && !seen;
  const [shown, setShown] = useState<ReviewExample>(q.example);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const next = async () => {
    setBusy(true);
    const r = await api<{ example: ReviewExample }>(`/api/review/desk/questions/${q.id}?s=${encodeURIComponent(link)}&n=${(shown.n % q.examples) + 1}&no=${no}`);
    setBusy(false);
    if (r.ok) { setShown(r.value.example); setError(null); setSaid({}); setResult(null); setSeen(false); } else setError(failed(r));
  };
  const compare = async () => {
    setBusy(true);
    const r = await api<{ marks: ItemMark[]; solved: 'same' | 'other' }>(`/api/review/desk/questions/${q.id}/try?s=${encodeURIComponent(link)}`, { n: shown.n, no, said });
    setBusy(false);
    if (r.ok) { setResult(r.value); setSeen(true); setError(null); } else setError(failed(r));
  };
  const answers = new Map(shown.answers.map((m) => [m.id, m]));
  return (
    <div className="space-y-3" data-review-question={q.id}>
      <ExamSheet questions={[shown.question]} answers={said} locked={!hidden} signs={signs} onAnswer={(id, v) => setSaid((a) => ({ ...a, [id]: v }))}
        after={(item) => { const m = answers.get(item.id), mine = result?.marks.find((x) => x.id === item.id); return !hidden && m && <div className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2.5 text-sm text-slate-900" data-key>{mine && (mine.state === 'right' || mine.state === 'wrong' || mine.state === 'part') && <p className="font-medium">{mine.state === 'right' ? tr('Same as yours.') : tr('Not the same as yours.')}</p>}{!m.answer && !m.criteria && <b>{tr('Answer')}</b>}<AnswerBody m={m} plain />{shown.mistakes?.[item.id] && <Mistakes all={shown.mistakes[item.id]} />}{shown.programs?.[item.id] && <Program k={shown.programs[item.id]} />}</div>; }} />
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white px-4 py-3.5 sm:px-5">
        {q.examples > 1 && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-slate-800">
            <span className="min-w-0 flex-1 basis-60">{tr('This question changes each time. You see example {n} of {of}: look at a few before you decide.', { n: String(shown.n), of: String(q.examples) })}</span>
            <button type="button" disabled={busy} data-next-example onClick={() => void next()} className={`${SIDE} !h-11 sm:!h-10`}>{tr('Next example')}</button>
          </div>
        )}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        {hidden ? (
          <div className="flex flex-wrap gap-2">
            {shown.question.items.some((i) => i.kind !== 'written') && <button type="button" disabled={busy} data-compare onClick={() => void compare()} className={`${MAIN} !h-11 sm:!h-10`}>{tr('Compare with our answer')}</button>}
            <button type="button" data-show onClick={() => setSeen(true)} className={`${SIDE} !h-11 sm:!h-10`}>{tr('Show our answer')}</button>
          </div>
        ) : (
          <>
            {result && <Agrees solved={result.solved} />}
            <Opinion id={q.id} mark={mark} open={open} more={{ n: shown.n, no, ...(result ? { said } : {}) }} say={say} />
          </>
        )}
      </div>
    </div>
  );
};

/** One section: its statements, then its questions. */
const Section: React.FC<{ desk: ReviewDesk; at: string; link: string; say: Say; onLeave: (ref: string | null) => void }> = ({ desk, at, link, say, onLeave }) => {
  const [view, setView] = useState<ReviewSectionView | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** What had an opinion when the section was opened: a question does not vanish the moment it gets one. */
  const [before, setBefore] = useState<Set<string>>(new Set());
  const [unread, setUnread] = useState(false);
  const [first, setFirst] = useState(solvesFirst);
  const solve = (on: boolean) => { setFirst(on); try { localStorage.setItem(FIRST, on ? 'yes' : 'no'); } catch { /* only for this visit */ } };
  const mine = useRef(desk.mine);
  mine.current = desk.mine;
  const load = useCallback(async () => {
    setError(null);
    const r = await api<ReviewSectionView>(`/api/review/desk/section?s=${encodeURIComponent(link)}&ref=${encodeURIComponent(at)}`);
    if (r.ok) { setBefore(new Set(Object.keys(mine.current))); setView(r.value); } else setError(failed(r));
  }, [link, at]);
  useEffect(() => { setView(null); window.scrollTo(0, 0); void load(); }, [load]);
  const here = desk.sections.findIndex((s) => s.ref === at);
  const done = (ids: string[]) => ids.filter((id) => desk.mine[id]).length;
  const ids = desk.sections[here]?.ids ?? [];
  const next = [...desk.sections.slice(here + 1), ...desk.sections.slice(0, here)].find((s) => done(s.ids) < s.ids.length);
  const show = (id: string) => !unread || !before.has(id);
  const statements = view?.statements.filter((s) => show(s.id)) ?? [];
  const questions = view?.questions.map((q, i) => ({ q, no: i + 1 })).filter(({ q }) => show(q.id)) ?? [];
  return (
    <div className="space-y-4" data-review-section={at}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="min-w-0 flex-1 basis-60 text-lg font-bold">{sectionName(desk.subjectId, at)}</h1>
        <span className="text-sm tabular-nums text-slate-700" data-section-done>{tr('{n} of {of} read', { n: String(done(ids)), of: String(ids.length) })}</span>
      </div>
      {error && <p role="alert" className="flex flex-wrap items-center gap-3 text-sm text-red-700">{error}<button type="button" onClick={() => void load()} className={SIDE}>{tr('Try again')}</button></p>}
      {!view && !error && <p className="flex items-center gap-2 py-6 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin" />{tr('Loading…')}</p>}
      {view && (
        <>
          {desk.open && <label className="flex min-h-[44px] items-start gap-2 text-sm text-slate-800"><input type="checkbox" data-first checked={first} onChange={(e) => solve(e.target.checked)} className="mt-0.5 h-5 w-5 flex-shrink-0 rounded border-slate-300 text-indigo-600" /><span>{tr('I answer first, and then see your answer')}<span className="block text-xs text-slate-600">{tr('A mistake is easier to miss when the answer is already there.')}</span></span></label>}
          {before.size > 0 && ids.some((id) => before.has(id)) && <label className="flex min-h-[44px] items-center gap-2 text-sm text-slate-800"><input type="checkbox" data-unread checked={unread} onChange={(e) => setUnread(e.target.checked)} className="h-5 w-5 rounded border-slate-300 text-indigo-600" />{tr('Only what I have not read')}</label>}
          {view.old.length > 0 && (
            <details className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm" data-old>
              <summary className="cursor-pointer font-medium text-indigo-700">{tn(view.old.length, 'Your remark on a question that has since changed', 'Your {n} remarks on questions that have since changed')}</summary>
              <ul className="mt-2 space-y-3">{view.old.map((o, i) => <li key={i}><p className="text-slate-700"><RichText text={o.about} /></p><p className="mt-1 whitespace-pre-line rounded-lg bg-amber-50 px-3 py-2 text-amber-950">{o.note}</p></li>)}</ul>
            </details>
          )}
          {statements.length > 0 && (
            <section>
              <h2 className="mb-2 text-sm font-semibold text-slate-900">{first ? tr('Statements: true or false?') : tr('Statements: is each one rightly called true or false?')}</h2>
              <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">{statements.map((s) => <Statement key={s.id} s={s} mark={desk.mine[s.id]} open={desk.open} first={first} say={say} />)}</ul>
            </section>
          )}
          {questions.length > 0 && (
            <section className="space-y-6">
              <h2 className="text-sm font-semibold text-slate-900">{first ? tr('Questions') : tr('Questions, with the answer the app gives')}</h2>
              {questions.map(({ q, no }) => <Question key={q.id} q={q} no={no} link={link} signs={signsOf(desk.subjectId)} mark={desk.mine[q.id]} open={desk.open} first={first} say={say} />)}
            </section>
          )}
          {!statements.length && !questions.length && <p className="text-sm text-slate-700">{tr('You have read everything here.')}</p>}
        </>
      )}
      <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-4">
        {next && <button type="button" data-next-section onClick={() => onLeave(next.ref)} className={`${MAIN} !h-11`}>{tr('Next section')}<ArrowRight className="h-4 w-4" /></button>}
        <button type="button" onClick={() => onLeave(null)} className={`${SIDE} !h-11`}>{tr('All sections')}</button>
      </div>
    </div>
  );
};

/** Before the first question: who reads. Only what is needed to tell two teachers apart from one. */
const AboutYou: React.FC<{ link: string; onDone: (me: ReviewReader) => void }> = ({ link, onDone }) => {
  const [field, setField] = useState('');
  const [teaches, setTeaches] = useState(false);
  const [apart, setApart] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const r = await api<{ me: ReviewReader }>(`/api/review/desk/me?s=${encodeURIComponent(link)}`, { field, teaches, apart });
    setBusy(false);
    if (r.ok) onDone(r.value.me); else setError(failed(r));
  };
  const box = 'mt-0.5 h-5 w-5 flex-shrink-0 rounded border-slate-300 text-indigo-600';
  return (
    <form onSubmit={(e) => void send(e)} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5" data-about-you>
      <h2 className="text-base font-bold">{tr('Before you begin')}</h2>
      <label className="block text-sm font-medium">{tr('Your specialty')}
        <input value={field} required maxLength={MAX_FIELD} placeholder="π.χ. ΠΕ04.01" data-field onChange={(e) => setField(e.target.value)} className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base font-normal focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200 sm:text-sm" />
      </label>
      <label className="flex min-h-[44px] items-start gap-2 text-sm"><input type="checkbox" checked={teaches} data-teaches onChange={(e) => setTeaches(e.target.checked)} className={box} />{tr('I teach this subject, or have taught it.')}</label>
      <label className="flex min-h-[44px] items-start gap-2 text-sm"><input type="checkbox" checked={apart} data-apart onChange={(e) => setApart(e.target.checked)} className={box} />{tr('I did not write these questions, and I give my own opinion without asking another reader.')}</label>
      <button type="submit" disabled={busy || !field.trim() || !teaches || !apart} data-begin className={`${MAIN} !h-11`}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}{tr('Begin')}</button>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </form>
  );
};

/** What a teacher sees who came with a link: the questions of one subject, to call each right or wrong. */
const Reader: React.FC<{ link: string }> = ({ link }) => {
  const [desk, setDesk] = useState<ReviewDesk | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [at, setAt] = useState<string | null>(null);
  const load = useCallback(async () => {
    setError(null);
    const r = await api<ReviewDesk>(`/api/review/desk?s=${encodeURIComponent(link)}`);
    if (r.ok) setDesk(r.value); else setError(failed(r));
  }, [link]);
  useEffect(() => void load(), [load]);
  const say: Say = async (id, verdict, note, { n = 1, no = 1, said } = {}) => {
    const r = await api<{ mark: ReviewMark | null }>(`/api/review/desk/questions/${id}?s=${encodeURIComponent(link)}`, { verdict, note, n, no, said });
    if (!r.ok) return r.status ? r.error : tr('No connection. This was not saved. Try again.');
    setDesk((d) => {
      if (!d) return d;
      const mine = { ...d.mine };
      if (r.value.mark) mine[id] = r.value.mark; else delete mine[id];
      return { ...d, mine };
    });
    return null;
  };
  const all = desk?.sections.flatMap((s) => s.ids) ?? [];
  const read = all.filter((id) => desk!.mine[id]).length, wrong = all.filter((id) => desk!.mine[id]?.verdict === 'fix').length;
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white">
        <div className="mx-auto flex min-h-[52px] max-w-3xl items-center gap-3 px-3 sm:px-4">
          {at && <button type="button" onClick={() => setAt(null)} aria-label={tr('All sections')} className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"><ArrowLeft className="h-4 w-4" /></button>}
          <b className="min-w-0 flex-1 truncate text-sm">{desk ? examSubjectName(desk.subjectId) : tr('Reading the questions')}</b>
          {desk && <span className="flex-shrink-0 text-xs tabular-nums text-slate-700" data-read>{read} / {all.length}</span>}
        </div>
        {desk && <div className="h-1 bg-slate-200" aria-hidden><div className="h-full bg-emerald-600" style={{ width: `${(100 * read) / Math.max(1, all.length)}%` }} /></div>}
      </header>
      <main className="mx-auto max-w-3xl space-y-5 px-3 py-5 sm:px-4">
        {error && <p role="alert" className="flex flex-wrap items-center gap-3 text-sm text-red-700">{error}<button type="button" onClick={() => void load()} className={SIDE}>{tr('Try again')}</button></p>}
        {!desk && !error && <p className="text-sm text-slate-600">{tr('Loading…')}</p>}
        {desk && !desk.open && <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-950" data-closed>{tr('This link has been closed. You can see what you wrote, but not change it.')}</p>}
        {desk && at && <Section key={at} desk={desk} at={at} link={link} say={say} onLeave={setAt} />}
        {desk && !at && (
          <>
            <div className="space-y-2">
              <h1 className="text-lg font-bold">{tr('Thank you for reading our questions')}</h1>
              <p className="text-sm leading-relaxed text-slate-800">{tr('For each one say whether it is right, or write what is wrong. Everything is saved at once, so you can stop and go on another day with the same link. When a question is corrected, it comes back to you as unread.')} {tr('A question you call wrong is not given to students until then.')}</p>
              <p className="text-sm leading-relaxed text-slate-800">{tr('The public page of the site says how many questions a teacher has approved. It does not say your name.')}</p>
              {wrong > 0 && <p className="text-sm text-slate-800" data-wrong>{tn(wrong, 'You have written a remark on {n} question.', 'You have written a remark on {n} questions.')}</p>}
              {read === all.length && <p className="flex items-center gap-2 text-sm font-semibold text-emerald-800" data-all-read><CheckCircle2 className="h-5 w-5" />{tr('You have read them all.')}</p>}
            </div>
            {desk.open && !desk.me ? <AboutYou link={link} onDone={(me) => setDesk((d) => d && { ...d, me })} /> : <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
              {desk.sections.map((s) => {
                const n = s.ids.filter((id) => desk.mine[id]).length;
                return (
                  <li key={s.ref}>
                    <button type="button" data-open-section={s.ref} onClick={() => setAt(s.ref)} className="flex min-h-[52px] w-full items-center gap-3 px-4 py-3 text-left text-sm hover:bg-slate-50">
                      <span className="min-w-0 flex-1">{sectionName(desk.subjectId, s.ref)}</span>
                      {n === s.ids.length ? <span className="inline-flex flex-shrink-0 items-center gap-1 text-xs font-semibold text-emerald-800"><Check className="h-4 w-4" />{s.ids.length}</span> : <span className="flex-shrink-0 text-xs tabular-nums text-slate-700">{n} / {s.ids.length}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>}
          </>
        )}
      </main>
    </div>
  );
};

export const ReviewPage: React.FC<{ link?: string; onBack: () => void }> = ({ link, onBack }) => (link ? <Reader link={link} /> : <ReviewInvites onBack={onBack} day={day} />);
