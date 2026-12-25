import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, FlaskConical, Loader2, Send } from 'lucide-react';
import { MAX_ASK, finished, nextLevel, returnsOn, type Hint, type Level, type Said, type TutorAnswer, type TutorQuestion } from '@shared/exam/tutor';
import type { ExamAnswers, ItemMark } from '@shared/exam/types';
import { getLang, t as tr } from '../../i18n';
import { richTextToHtml } from '../../utils/latex';
import { ItemResult, helpFor } from '../exam/ExamMarks';
import { ExamSheet, LETTERS, answered, signsOf } from '../exam/ExamSheet';
import { MAIN, SIDE, api } from '../exam/examApi';
import { labTitle } from '../lab';
import { keepStudy, loadStudy } from './studyStore';

const LINK = 'inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-indigo-700 hover:underline';
const Rich: React.FC<{ text: string }> = ({ text }) => <span className="whitespace-pre-line" dangerouslySetInnerHTML={{ __html: richTextToHtml(text) }} />;

/** After a wrong try: where and why, not what is right. */
const HintBox: React.FC<{ h: Hint; /** The lines of a matching question have numbers, the others letters. */ numbered: boolean }> = ({ h, numbered }) => {
  const right = h.state === 'right';
  const no = (i: number) => (numbered ? String(i + 1) : LETTERS[i]);
  const wrongLines = h.lines?.flatMap((ok, i) => (ok || h.accents?.[i] ? [] : [no(i)])) ?? [], accents = h.accents?.flatMap((x, i) => (x ? [no(i)] : [])) ?? [];
  return (
    <div data-hint={h.id} data-state={h.state} className={`space-y-1 rounded-lg border px-3 py-2.5 text-sm ${right ? 'border-emerald-300 bg-emerald-50 text-emerald-950' : 'border-amber-300 bg-amber-50 text-amber-950'}`}>
      <p className="font-semibold">{right ? tr('This is right.') : h.state === 'blank' ? tr('No answer yet.') : h.state === 'hand' ? tr('The app couldn’t read this. Write it another way.') : h.state === 'part' ? tr('Not all of it is right.') : tr('This is not right yet.')}</p>
      {h.some && !right && <p>{tr('{n} of {of} are right. Look at them again one by one.', { n: h.some[0], of: h.some[1] })}</p>}
      {wrongLines.length > 0 && wrongLines.length < h.lines!.length && <p>{tr('Look again at: {list}', { list: wrongLines.join(', ') })}</p>}
      {accents.length > 0 && <p>{h.accents!.length > 1 ? tr('Right letters, wrong accents: {list}', { list: accents.join(', ') }) : tr('Right letters, wrong accents.')}</p>}
      {h.note === 'syntax' && <p>{tr('The program doesn’t run: there is a mistake in how a command is written.')}</p>}
      {h.note === 'tests' && h.tests && <p>{tr('The program was right for {n} of {of} sets of values.', { n: h.tests[0], of: h.tests[1] })}</p>}
      {h.slip && <p data-slip><b className="font-semibold">{tr('Likely mistake')}:</b> <Rich text={h.slip} /></p>}
    </div>
  );
};

/** One section, one question at a time, until it goes well. */
export const Study: React.FC<{ subjectId: string; sectionRef: string; /** It went well before, and comes back. */ back: boolean; room?: string; onLeave: () => void }> = ({ subjectId, sectionRef, back, room, onLeave }) => {
  const [q, setQ] = useState<TutorQuestion | null>(null);
  const [answers, setAnswers] = useState<ExamAnswers>({});
  const [hints, setHints] = useState<Hint[] | null>(null);
  const [unread, setUnread] = useState(false);
  const [marks, setMarks] = useState<ItemMark[] | null>(null);
  const [level, setLevel] = useState<Level>(back ? 1 : 0);
  const [rights, setRights] = useState<boolean[]>([]);
  const [over, setOver] = useState(false);
  const [said, setSaid] = useState<Said[]>([]);
  const [ask, setAsk] = useState('');
  const [busy, setBusy] = useState<'next' | 'answer' | 'talk' | null>('next');
  const [error, setError] = useState<string | null>(null);
  const [talkError, setTalkError] = useState<string | null>(null);
  const token = useRef<string | undefined>(undefined);
  const top = useRef<HTMLDivElement>(null);
  const help = helpFor(subjectId, sectionRef);

  const next = useCallback(async (at: Level) => {
    setBusy('next');
    setError(null);
    const r = await api<TutorQuestion>('/api/tutor/question', { subject: subjectId, ref: sectionRef, level: at, seed: 1 + Math.floor(Math.random() * 999_998), after: token.current });
    setBusy(null);
    if (!r.ok) return setError(r.error);
    token.current = r.value.token;
    setQ(r.value);
    setAnswers({});
    setHints(null);
    setUnread(false);
    setMarks(null);
    setSaid([]);
    setAsk('');
    setTalkError(null);
    top.current?.scrollIntoView({ block: 'start' });
  }, [subjectId, sectionRef]);
  const begun = useRef(false);
  useEffect(() => { if (!begun.current) { begun.current = true; void next(back ? 1 : 0); } }, [next, back]);

  const send = async (show = false) => {
    setBusy('answer');
    setError(null);
    const r = await api<TutorAnswer>('/api/tutor/answer', { token: token.current, answers, ...(show ? { show: true } : {}) });
    setBusy(null);
    if (!r.ok) return setError(r.error);
    token.current = r.value.token;
    if (!r.value.done) { setHints(r.value.hints); return setUnread(Boolean(r.value.unread)); }
    const all = [...rights, r.value.right], end = !over && finished(all, back);
    setMarks(r.value.marks);
    setHints(null);
    setUnread(false);
    setRights(all);
    setLevel(nextLevel(level, r.value.right));
    keepStudy({ subjectId, ref: sectionRef, at: Date.now(), right: r.value.right, ...(end ? { end: true as const } : {}) });
    if (end) setOver(true);
  };
  const leaving = useRef<AbortController | null>(null);
  useEffect(() => { const c = (leaving.current = new AbortController()); return () => c.abort(); }, []);
  const talk = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = ask.trim(), asked = token.current;
    if (!text) return;
    setBusy('talk');
    setTalkError(null);
    const r = await api<{ reply: string }>('/api/tutor/talk', { token: asked, answers, said, ask: text, ...(room ? { room } : {}) }, {}, 'POST', leaving.current?.signal);
    setBusy(null);
    if (!r.ok) return setTalkError(r.error);
    setAsk('');
    setSaid((s) => [...s, { who: 'me', text }, { who: 'tutor', text: r.value.reply }]);
  };

  const byId = new Map(marks?.map((m) => [m.id, m])), hintById = new Map(hints?.map((h) => [h.id, h]));
  const some = q ? answered(q.paper.questions, answers).done > 0 : false;
  const backOn = over ? returnsOn(loadStudy().filter((r) => r.subjectId === subjectId && r.ref === sectionRef)) : null;
  return (
    <div ref={top} className="scroll-mt-16 space-y-4" data-study={sectionRef}>
      <div className="space-y-1">
        <h2 className="text-lg font-bold">{help?.title}</h2>
        <p className="text-sm text-slate-700" data-count={rights.length}>
          {rights.length ? tr('Right at the first try: {n} of {of}.', { n: rights.filter(Boolean).length, of: rights.length }) : back ? tr('You have learned this section. Let’s see what stayed.') : tr('We begin with something easy and go on as you do well.')}
        </p>
        <div className="flex flex-wrap gap-x-5">
          {help?.url && <a className={LINK} href={help.url} target="_blank" rel="noopener noreferrer"><BookOpen className="h-4 w-4" />{tr('Read it in the book')}</a>}
          {help?.lab && <a className={LINK} href={`/?view=lab&id=${help.lab.id}`} target="_blank" rel="noopener noreferrer"><FlaskConical className="h-4 w-4" />{labTitle(help.lab)}</a>}
        </div>
      </div>
      {over && marks && (
        <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-950" data-over>
          <p className="text-base font-bold">{tr('That is enough for this section today.')}</p>
          {backOn && <p>{tr('It comes back on {day}, so that it stays.', { day: new Date(backOn).toLocaleDateString(getLang() === 'el' ? 'el-GR' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) })}</p>}
        </div>
      )}
      {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-900">{error}</p>}
      {busy === 'next' && !q && <p className="flex items-center gap-2 py-6 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin" />{tr('Loading…')}</p>}
      {q && (
        <>
          <ExamSheet alone questions={q.paper.questions} answers={answers} locked={Boolean(marks)} signs={signsOf(subjectId)} onAnswer={(id, v) => setAnswers((a) => ({ ...a, [id]: v }))}
            after={(item) => { const m = byId.get(item.id), h = hintById.get(item.id); return m ? <ItemResult m={m} noMarks /> : h ? <HintBox h={h} numbered={item.kind === 'match'} /> : null; }} />
          {unread && <p className="text-sm text-slate-700" role="status">{tr('This didn’t count as a try.')}</p>}
          <div className="flex flex-wrap gap-2">
            {!marks && <button type="button" data-check disabled={busy !== null || !some} onClick={() => void send()} className={`${MAIN} !h-11`}>{busy === 'answer' && <Loader2 className="h-4 w-4 animate-spin" />}{hints && !unread ? tr('Check it again') : tr('Check my answer')}</button>}
            {!marks && <button type="button" data-show disabled={busy !== null} onClick={() => void send(true)} className={`${SIDE} !h-11`}>{tr('Show me the solution')}</button>}
            {marks && <button type="button" data-next disabled={busy !== null} onClick={() => void next(level)} className={`${over ? SIDE : MAIN} !h-11`}>{over ? tr('One more') : tr('Next question')}</button>}
            {marks && <button type="button" data-leave onClick={onLeave} className={`${over ? MAIN : SIDE} !h-11`}>{over ? tr('Done') : tr('Stop here')}</button>}
          </div>
          <p className="text-xs text-slate-600">{tr('Questions made by the app, not official exam questions.')}</p>

          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5" data-talk>
            <h3 className="text-base font-bold">{tr('Ask Lumina about this question')}</h3>
            {said.map((s, i) => <div key={i} data-said={s.who} className={`max-w-[92%] rounded-xl px-3 py-2.5 text-sm leading-relaxed ${s.who === 'me' ? 'ml-auto bg-indigo-600 text-white' : 'bg-slate-100 text-slate-900'}`}>{s.who === 'me' ? s.text : <Rich text={s.text} />}</div>)}
            {talkError && <p role="alert" className="text-sm text-rose-800">{talkError}</p>}
            <form onSubmit={(e) => void talk(e)} className="flex items-end gap-2">
              <label className="min-w-0 flex-1 text-sm font-medium">{marks ? tr('What isn’t clear in the solution?') : tr('Where are you stuck?')}
                <textarea value={ask} rows={2} maxLength={MAX_ASK} data-ask onChange={(e) => setAsk(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (busy === null) void talk(e); } }} className="mt-1 w-full resize-y rounded-lg border border-slate-300 bg-white p-2.5 text-base font-normal sm:text-sm" />
              </label>
              <button type="submit" data-talk-send disabled={busy !== null || !ask.trim()} aria-label={tr('Send')} className={`${MAIN} !h-11`}>{busy === 'talk' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}</button>
            </form>
            <p className="text-xs leading-relaxed text-slate-600">{tr('An AI answers and can be wrong; the solution of the exercise is ours. The question and what you write go to Anthropic, without your name. Don’t write personal things.')}</p>
          </section>
        </>
      )}
    </div>
  );
};
