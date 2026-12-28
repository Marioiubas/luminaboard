import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlarmClock, ArrowLeft, Loader2, Send } from 'lucide-react';
import type { Saved } from '@shared/saved';
import type { MySheet } from '@shared/exam/marking';
import { sectionScores } from '@shared/exam/scores';
import { saveClassMarks } from './examStore';
import type { ExamAnswers, ExamEdits } from '@shared/exam/types';
import { t as tr } from '../../i18n';
import { studentProfile } from '../../utils/studentProfiles';
import { StudentIdentity } from '../StudentIdentity';
import { ExamSheet, answered, signsOf } from './ExamSheet';
import { isPaper } from './subjects';
import { StudentPhotos } from '../photo/SheetPhotos';
import { EssayRemarks } from './EssayText';
import { ItemResult, SectionTable, num } from './ExamMarks';
import { settled } from '../../utils/saved';
import { MAIN, SIDE, api, clock, passing, request, waitBefore } from './examApi';

interface About { /** A short test before or after the teaching. */ check?: boolean; title: string; subject: string; minutes: number | null; marks: number; open: boolean }
/** `paper`: the version this student got, when it is not the one of the link. */
interface Ticket { sheetId: string; sheetKey: string; paper?: { id: string; token: string } }
const KEEP_EVERY = 30_000;
const noSheet = () => tr('The server no longer has this sheet. Your answers are kept on this device. Tell your teacher, then open this page again and start with the same name.');
/** `pending`: when each answer the server does not have yet was written here. */
type Kept = Ticket & { name?: string; answers?: ExamAnswers; pending?: Record<string, number> };
const readKept = (key: string): Kept | null => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as Kept | null;
  } catch {
    return null; // start from the name
  }
};

const NONE: never[] = [];
const sheetUrl = (id: string, t: Ticket) => `/api/exams/${encodeURIComponent(t.paper?.id ?? id)}/mine/${t.sheetId}`;
/** A paper the teacher gave, for the student who writes it. The server keeps the answers while they write. */
export const ClassExamPage: React.FC<{ id: string; shareToken: string; onBack: () => void }> = ({ id, shareToken, onBack }) => {
  const store = `lumina-class-exam:${id}`;
  const q = `?s=${encodeURIComponent(shareToken)}`;
  const [about, setAbout] = useState<About | null>(null);
  const [name, setName] = useState(() => { try { return localStorage.getItem('luminaboard:student-name') || ''; } catch { return ''; } });
  const [sheet, setSheet] = useState<MySheet | null>(null);
  const [answers, setAnswers] = useState<ExamAnswers>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [saved, setSaved] = useState<'yes' | 'no' | 'waiting'>('yes');
  const [now, setNow] = useState(Date.now());
  const ticket = useRef<Ticket | null>(null);
  const live = useRef<ExamAnswers>({});
  const pending = useRef<Record<string, number>>({});
  const sending = useRef(false);
  /** Handing in has not worked yet and is tried again by itself. */
  const [trying, setTrying] = useState(false);
  const tries = useRef(0);
  const nextTry = useRef(0);
  /** Goes up with every hand-in: an answer to something asked before it says nothing any more. */
  const turn = useRef(0);
  /** Who writes here, and the answers of a sheet that the server no longer has. */
  const writer = useRef('');
  const left = useRef<Kept | null>(null);

  const remember = useCallback((a: ExamAnswers) => {
    try { localStorage.setItem(store, JSON.stringify({ ...ticket.current, name: writer.current, answers: a, pending: pending.current })); } catch { /* the server has them */ }
  }, [store]);
  /**
   * The server's answers, with what was written here and has not reached it yet. `safe`: handed in,
   * and also in the copy that outlives the server. Until then this page keeps what it sent.
   */
  const take = useCallback((s: MySheet, safe = false) => {
    if (safe) pending.current = {};
    const a = { ...s.answers };
    for (const id of Object.keys(pending.current)) if (id in live.current) a[id] = live.current[id];
    live.current = a;
    setAnswers(s.handedAt ? s.answers : a);
    setSheet(s);
    setNow(Date.now());
  }, []);
  const mine = useCallback(<T,>(body?: unknown) => api<T>(`${sheetUrl(id, ticket.current!)}${ticket.current!.paper ? `?s=${encodeURIComponent(ticket.current!.paper.token)}` : q}`, body, { 'x-sheet-key': ticket.current!.sheetKey }), [id, q]);

  const edits = (): ExamEdits => Object.fromEntries(Object.entries(pending.current).filter(([k]) => k in live.current).map(([k, at]) => [k, { v: live.current[k], ago: Math.max(0, Date.now() - at) }]));
  /** Written again while it was being sent: it still has to go. */
  const arrived = (sent: Record<string, number>) => { pending.current = Object.fromEntries(Object.entries(pending.current).filter(([k, at]) => sent[k] !== at)); };

  /** `quiet`: it is in already, and only the safe copy is waited for. */
  const handIn = useCallback(async (quiet = false) => {
    const of = ticket.current;
    if (!of || sending.current) return;
    window.clearTimeout(nextTry.current);
    sending.current = true;
    turn.current += 1;
    if (!quiet) {
      setBusy(true);
      setAsking(false);
      setError(null);
    }
    const r = await mine<{ sheet: MySheet; safe?: boolean }>({ handIn: true, edits: edits() });
    sending.current = false;
    setBusy(false);
    if (ticket.current !== of) return; // somebody else writes here now
    const again = (still: boolean) => { nextTry.current = window.setTimeout(() => void handIn(still), waitBefore(tries.current++)); };
    if (!r.ok) {
      setTrying(!quiet && passing(r.status));
      if (passing(r.status)) return again(quiet);
      if (!quiet) setError(r.status === 404 ? noSheet() : r.error);
      return;
    }
    setTrying(false);
    take(r.value.sheet, r.value.safe !== false);
    remember(live.current);
    if (r.value.safe === false) again(true);
    else tries.current = 0;
    if (!quiet) window.scrollTo(0, 0);
  }, [mine, take, remember]);

  useEffect(() => {
    let gone = false;
    /** Until it works, or it is clear that it won't. */
    const ask = async <T,>(what: () => ReturnType<typeof api<T>>) => {
      for (let n = 0; ; n++) {
        const r = await what();
        if (gone) return null;
        if (r.ok || !passing(r.status)) { if (n) setError(null); return r; }
        setError(r.error);
        await new Promise((go) => { window.setTimeout(go, waitBefore(n)); });
        if (gone) return null;
      }
    };
    void (async () => {
      const r = await ask(() => api<About>(`/api/exams/${encodeURIComponent(id)}/about${q}`));
      if (!r) return;
      if (!r.ok) return setError(r.status === 404 ? tr('This link no longer works. Ask your teacher for a new one.') : r.error);
      setAbout(r.value);
      const kept = readKept(store);
      if (!kept?.sheetId || !kept.sheetKey) return;
      writer.current = kept.name ?? '';
      ticket.current = { sheetId: kept.sheetId, sheetKey: kept.sheetKey, ...(kept.paper ? { paper: kept.paper } : {}) };
      live.current = kept.answers ?? {};
      // Kept by an older version of this page, which did not note what had been sent.
      pending.current = kept.pending ?? Object.fromEntries(Object.keys(live.current).map((k) => [k, Date.now()]));
      const s = await ask(() => mine<{ sheet: MySheet }>());
      if (!s) return;
      if (s.ok) {
        take(s.value.sheet);
        if (s.value.sheet.handedAt && Object.keys(pending.current).length) void handIn(true);
      } else if (s.status === 404) {
        ticket.current = null;
        left.current = kept;
      } else setError(s.error);
    })();
    return () => { gone = true; window.clearTimeout(nextTry.current); };
  }, [id, q, store, mine, take, handIn]);

  const start = async () => {
    const clean = name.trim();
    if (!clean) return setError(tr('Please enter your name before submitting.'));
    setBusy(true);
    setError(null);
    let r = await request<Ticket & Saved & { sheet: MySheet }>(`/api/exams/${encodeURIComponent(id)}/start${q}`, { name: clean, studentKey: studentProfile(clean).code });
    // A whole school may press Start in the same minute. Asking twice gives the same sheet.
    for (let n = 0; n < 5 && !r.ok && passing(r.status); n++) {
      await new Promise((go) => { window.setTimeout(go, waitBefore(n)); });
      r = await request<Ticket & Saved & { sheet: MySheet }>(`/api/exams/${encodeURIComponent(id)}/start${q}`, { name: clean, studentKey: studentProfile(clean).code });
    }
    setBusy(false);
    if (!r.ok) return setError(r.error);
    try { localStorage.setItem('luminaboard:student-name', clean); } catch { /* asked again next time */ }
    ticket.current = { sheetId: r.value.sheetId, sheetKey: r.value.sheetKey, ...(r.value.paper ? { paper: r.value.paper } : {}) };
    // The same student after their sheet was lost: what they had written comes along, unless the server has something newer.
    const had = left.current?.name === clean ? left.current : null;
    left.current = null;
    writer.current = clean;
    live.current = had?.answers ?? {};
    pending.current = Object.fromEntries(Object.keys(live.current).map((k) => [k, had?.pending?.[k] ?? 0]));
    take(r.value.sheet);
    remember(live.current);
    window.scrollTo(0, 0);
    // The sheet itself is not in the safe copy yet: the student writes, and learns at once if it was lost.
    const { receipt } = r.value;
    if (!receipt) return;
    const of = ticket.current;
    setSaved('waiting');
    const end = await settled(receipt);
    if (ticket.current !== of) return;
    if (end === 'safe') return setSaved(Object.keys(pending.current).length ? 'waiting' : 'yes');
    const s = await mine<{ sheet: MySheet }>();
    if (!s.ok && s.status === 404 && ticket.current === of) setError(noSheet());
  };

  const writing = Boolean(sheet && !sheet.handedAt);
  const over = Boolean(writing && sheet!.endsAt && now >= sheet!.endsAt);
  useEffect(() => {
    if (!writing) return;
    const tick = window.setInterval(() => setNow(Date.now()), 500);
    const keep = window.setInterval(() => {
      if (!Object.keys(pending.current).length || sending.current) return;
      const sent = { ...pending.current }, asked = turn.current;
      void mine<{ kept: boolean; sheet: MySheet }>({ edits: edits() }).then((r) => {
        if (turn.current !== asked) return;
        if (!r.ok && r.status === 404) return setError(noSheet());
        if (r.ok) {
          if (r.value.kept) arrived(sent);
          take(r.value.sheet);
          remember(live.current);
        }
        setSaved(r.ok ? (Object.keys(pending.current).length ? 'waiting' : 'yes') : 'no');
      });
    }, KEEP_EVERY);
    // Back from another tab or device: what was written there first.
    const back = () => {
      if (document.visibilityState !== 'visible' || sending.current) return;
      const asked = turn.current;
      void mine<{ sheet: MySheet }>().then((r) => { if (r.ok && turn.current === asked) { take(r.value.sheet); remember(live.current); } });
    };
    document.addEventListener('visibilitychange', back);
    return () => { window.clearInterval(tick); window.clearInterval(keep); document.removeEventListener('visibilitychange', back); };
  }, [writing, mine, take, remember]);
  useEffect(() => { if (over) void handIn(); }, [over, handIn]);

  // Pages written on paper are photographed when the pens are down: a few minutes more.
  const [shut, setShut] = useState(false);
  const until = sheet?.photosUntil;
  useEffect(() => {
    if (!until) return;
    setShut(false);
    const end = window.setTimeout(() => setShut(true), Math.max(0, until - Date.now()));
    return () => window.clearTimeout(end);
  }, [until]);
  const taking = Boolean(sheet && (!sheet.handedAt || (until && !shut)));
  const own = sheet && ticket.current ? { url: sheetUrl(id, ticket.current), headers: { 'x-sheet-key': ticket.current.sheetKey } } : null;
  const onPaper = Boolean(sheet?.view.questions.some((x) => x.items.some((i) => i.kind === 'written')));
  const count = sheet ? answered(sheet.view.questions, answers) : null;
  const rest = writing && sheet!.endsAt ? sheet!.endsAt - now : null;
  const marked = sheet?.marked;
  const byId = new Map(marked?.result.marks.map((m) => [m.id, m]));
  // The student's own page says what to go back to from these too.
  useEffect(() => {
    if (!sheet?.marked) return;
    const scores = sectionScores(sheet.view.questions, sheet.marked.result.marks, sheet.marked.marks);
    saveClassMarks({ id, subjectId: sheet.view.subjectId, at: sheet.handedAt ?? Date.now(), sections: scores });
  }, [id, sheet]);
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white">
        <div className="mx-auto flex min-h-[52px] max-w-4xl flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-1.5 sm:px-4">
          {!writing && <button type="button" onClick={onBack} aria-label={tr('Back')} className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"><ArrowLeft className="h-4 w-4" /></button>}
          <h1 className="min-w-0 flex-1 truncate text-sm font-bold">{sheet?.title ?? about?.title ?? tr('Class paper')}</h1>
          {sheet && <span className="text-sm text-slate-600" data-no>{tr('no. {n}', { n: String(sheet.no) })}</span>}
          {rest !== null && <span role="timer" data-clock className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-semibold tabular-nums ${rest < 5 * 60_000 ? 'bg-rose-100 text-rose-900' : 'bg-slate-100 text-slate-800'}`}><AlarmClock className="h-4 w-4" />{clock(rest)}</span>}
          {writing && <button type="button" disabled={busy} data-hand-in onClick={() => (over ? void handIn() : setAsking(true))} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60">{busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}{tr('Hand in')}</button>}
        </div>
        {error && <p role="alert" className="border-t border-rose-200 bg-rose-50 px-4 py-2 text-center text-xs font-medium text-rose-800">{error}</p>}
        {trying && !error && <p role="status" data-trying className="border-t border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs text-amber-900">{tr('Your paper has not reached the server yet. Your answers are kept on this device and it is being sent again: leave this page open.')}</p>}
        {writing && saved === 'no' && !error && !trying && <p role="status" className="border-t border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs text-amber-900">{tr('No connection. Keep writing: your answers are kept on this device.')}</p>}
        {asking && count && (
          <div role="dialog" aria-label={tr('Hand in')} className="border-t border-slate-200 bg-white px-4 py-3">
            <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-3 text-sm">
              <span className="min-w-0 flex-1 basis-60">{count.done < count.of ? tr('{n} of {of} questions have an answer. Hand in anyway?', { n: count.done, of: count.of }) : tr('All questions have an answer. Hand in?')} {tr('You can’t change it after.')}</span>
              <button type="button" onClick={() => setAsking(false)} className={`${SIDE} !h-9`}>{tr('Keep writing')}</button>
              <button type="button" onClick={() => void handIn()} data-confirm-hand-in className={`${MAIN} !h-9`}>{tr('Hand in')}</button>
            </div>
          </div>
        )}
      </header>
      <main className="mx-auto max-w-4xl space-y-5 px-3 py-4 sm:px-4">
        {!about && !sheet && error && (
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 text-sm">
            <p className="text-slate-700">{tr('Here a student writes the paper the teacher gave to the class. Each paper has its own link.')}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => window.location.reload()} className={MAIN}>{tr('Try again')}</button>
              <button type="button" onClick={onBack} className={SIDE}>{tr('Go to the home page')}</button>
            </div>
          </div>
        )}
        {!about && !error && <p className="flex items-center gap-2 py-8 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin" />{tr('Loading…')}</p>}
        {about && !sheet && (
          <form className="max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-5" onSubmit={(e) => { e.preventDefault(); void start(); }}>
            <p className="text-sm text-slate-700">{about.subject}, {tr('{n} marks', { n: about.marks })}. {about.minutes ? tr('You have {n} minutes from the moment you start. The clock goes on if you leave the page.', { n: about.minutes }) : tr('There is no time limit.')}</p>
            {about.check && <p className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-950" data-check-note>{tr('This shows your teacher what the class knows now. Answer what you can. Don’t guess: leave empty what you don’t know.')}</p>}
            {!about.open && <p className="text-sm font-medium text-amber-900">{tr('Your teacher has closed this paper. You can open it only if you had already started.')}</p>}
            <label className="block text-sm font-medium">{tr('Your name')}
              <input value={name} maxLength={80} autoComplete="name" data-name onChange={(e) => setName(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal" />
            </label>
            <StudentIdentity name={name} />
            <button type="submit" disabled={busy || !name.trim()} data-start className={MAIN}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}{tr('Start')}</button>
          </form>
        )}
        {sheet && writing && sheet.view.questions.some((x) => x.items.some((i) => i.kind === 'written' && !i.typed)) && (
          <p className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-950">{tr('Some questions are answered on paper. Write number {n} on it, not your name. Photograph your page under its question, or give it to your teacher.', { n: String(sheet.no) })}</p>
        )}
        {sheet?.handedAt && !marked && <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-950" data-handed>{tr('Handed in. Your marks will be here when your teacher gives them.')}</p>}
        {sheet?.handedAt && !marked && onPaper && taking && <p className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-950" data-photos-until>{tr('You can still photograph the pages you wrote on paper, under their questions, until {time}.', { time: new Date(until!).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) })}</p>}
        {sheet?.handedAt && (
          <button type="button" data-another className="text-sm font-medium text-indigo-700 hover:underline"
            onClick={() => { try { localStorage.removeItem(store); } catch { /* nothing was kept */ } window.clearTimeout(nextTry.current); ticket.current = null; left.current = null; live.current = {}; pending.current = {}; setAnswers({}); setSheet(null); setName(''); }}>{tr('Someone else will write on this device')}</button>
        )}
        {sheet && marked && (
          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5" data-result>
            <p><span className="block text-xs font-medium text-slate-500">{tr('Out of 20')}</span><b className="text-3xl tabular-nums" data-total>{num(marked.mark)}</b></p>
            <h2 className="text-sm font-bold">{tr('By section of the book')}</h2>
            <SectionTable subjectId={sheet.view.subjectId} scores={sectionScores(sheet.view.questions, marked.result.marks, marked.marks)} />
          </section>
        )}
        {sheet && (
          <ExamSheet questions={sheet.view.questions} paper={isPaper(sheet.view.scope)} answers={answers} locked={!writing || over} signs={signsOf(sheet.view.subjectId)}
            onAnswer={(item, v) => { live.current = { ...live.current, [item]: v }; setAnswers(live.current); pending.current = { ...pending.current, [item]: Date.now() }; setSaved((s) => (s === 'no' ? s : 'waiting')); remember(live.current); }}
            remarks={marked?.remarks}
            after={(item) => { const pages = own && item.kind === 'written' && <StudentPhotos key={own.url} item={item.id} photos={sheet.photos?.[item.id] ?? NONE} url={own.url} q={q} headers={own.headers} open={taking} onSheet={take} />; if (!marked) return pages; const m = byId.get(item.id); const said = answers[item.id]; return m && <>{pages}{item.typed && typeof said === 'string' && <EssayRemarks id={item.id} text={said} remarks={marked.remarks?.[item.id] ?? []} />}<ItemResult m={m} given={marked.marks[item.id]} /></>; }} />
        )}
      </main>
    </div>
  );
};
export default ClassExamPage;
