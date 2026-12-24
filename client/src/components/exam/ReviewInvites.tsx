import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Copy, Lock, LockOpen, Trash2 } from 'lucide-react';
import type { ReviewInvite, ReviewNote, ReviewOverview } from '@shared/exam/review';
import { t as tr, tn } from '../../i18n';
import { RichText } from '../../utils/richMath';
import { AuthModal } from '../AuthModal';
import { MAIN, SIDE, api } from './examApi';
import { sectionName } from './ReviewPage';
import { examSubjectName } from './subjects';

const FIELD = 'mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200 sm:h-10 sm:text-sm';
const linkOf = (i: ReviewInvite) => `${window.location.origin}/?view=review&s=${encodeURIComponent(i.token)}`;

const letter = (i: ReviewInvite) => tr('Hello. We would like your opinion on the questions of LuminaBoard for {subject}. For each one you answer it yourself, see our answer, and say whether it is right or what is wrong. You need no account, and you can stop and go on whenever you like, also from a phone. Your name is not shown anywhere. The link is only for you: {link}', { subject: examSubjectName(i.subjectId), link: linkOf(i) });

const CopyButton: React.FC<{ text: string; label: string; mark: string }> = ({ text, label, mark }) => {
  const [said, setSaid] = useState<'copied' | 'no' | null>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setSaid('copied');
    } catch {
      setSaid('no');
    }
    window.setTimeout(() => setSaid(null), 4000);
  };
  return <button type="button" data-copy={mark} onClick={() => void copy()} className={`${SIDE} !h-10`}><Copy className="h-4 w-4" /><span role="status">{said === 'copied' ? tr('Copied') : said === 'no' ? tr('It can’t be copied here. Select it by hand.') : label}</span></button>;
};

/** Remarks as plain text, to be sent to whoever corrects the questions. */
const asText = (notes: ReviewNote[]): string => notes.map((n) => `${examSubjectName(n.subjectId)} · ${sectionName(n.subjectId, n.ref)} · ${n.id}\n${n.about}\n→ ${n.note}`).join('\n\n');

/** The owner of the site invites teachers and sees what they said. */
export const ReviewInvites: React.FC<{ onBack: () => void; day: (at: number) => string }> = ({ onBack, day }) => {
  const [all, setAll] = useState<ReviewOverview | null>(null);
  const [stop, setStop] = useState<{ status: number; error: string } | null>(null);
  const [account, setAccount] = useState<string | null>(null);
  const [signIn, setSignIn] = useState(false);
  const [subjectId, setSubjectId] = useState('');
  const [who, setWho] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState<string | null>(null);
  const load = useCallback(async () => {
    setStop(null);
    try {
      const res = await fetch('/api/review', { credentials: 'include' });
      const data = (await res.json().catch(() => ({}))) as ReviewOverview & { error?: string; account?: string };
      if (res.ok) return setAll(data);
      setAccount(data.account ?? null);
      setStop({ status: res.status, error: data.error || tr('Something went wrong. Try again.') });
    } catch {
      setStop({ status: 0, error: tr('No connection. Try again.') });
    }
  }, []);
  useEffect(() => void load(), [load]);
  const act = async (url: string, body: unknown, method: string) => {
    setBusy(true);
    const r = await api<{ invite?: ReviewInvite }>(url, body, {}, method);
    setBusy(false);
    setError(r.ok ? null : r.status ? r.error : tr('No connection. Try again.'));
    if (r.ok) { setSure(null); await load(); }
    return r.ok;
  };
  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (await act('/api/review/invites', { subjectId, who }, 'POST')) setWho('');
  };
  const open = all?.notes.filter((n) => !n.changed) ?? [], old = all?.notes.filter((n) => n.changed) ?? [];
  const Notes: React.FC<{ rows: ReviewNote[] }> = ({ rows }) => (
    <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
      {rows.map((n) => (
        <li key={`${n.who}${n.id}`} className="space-y-1.5 px-4 py-3.5 text-sm" data-remark>
          <p className="text-xs text-slate-600">{examSubjectName(n.subjectId)} · {sectionName(n.subjectId, n.ref)} · {n.who}, {day(n.at)}</p>
          <p className="break-words text-slate-700"><RichText text={n.about} /></p>
          <p className="whitespace-pre-line break-words rounded-lg bg-amber-50 px-3 py-2 text-amber-950">{n.note}</p>
          {n.verdict === 'fix' && !n.changed && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2" data-held={n.held}>
              <span className="min-w-0 flex-1 basis-56 text-slate-800">{n.held ? tr('Students are not given this question until it is corrected.') : tr('You decided that students are given it all the same.')}</span>
              <button type="button" disabled={busy} data-clear onClick={() => void act(`/api/review/invites/${n.inviteId}/remarks/${encodeURIComponent(n.id)}`, { cleared: n.held }, 'POST')} className={`${SIDE} !h-10`}>{n.held ? tr('It is right, give it again') : tr('Hold it back')}</button>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white">
        <div className="mx-auto flex min-h-[52px] max-w-3xl items-center gap-3 px-3 sm:px-4">
          <button type="button" onClick={onBack} aria-label={tr('Back')} className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"><ArrowLeft className="h-4 w-4" /></button>
          <h1 className="text-sm font-bold">{tr('Teachers who read the questions')}</h1>
        </div>
      </header>
      <main className="mx-auto max-w-3xl space-y-6 px-3 py-5 sm:px-4">
        {!all && !stop && <p className="text-sm text-slate-600">{tr('Loading…')}</p>}
        {stop && (
          <div className="space-y-3 text-sm" data-stop={stop.status}>
            <p role="alert">{stop.error}</p>
            {stop.status === 401 && <button type="button" onClick={() => setSignIn(true)} className={MAIN}>{tr('Sign In')}</button>}
            {stop.status === 0 && <button type="button" onClick={() => void load()} className={SIDE}>{tr('Try again')}</button>}
            {account && (
              <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4" data-setup>
                <p>{tr('No account is the owner yet. If the site is yours, add this variable to the server (on Render: Environment) and open this page again:')}</p>
                <p className="flex flex-wrap items-center gap-2"><code className="break-all rounded bg-slate-100 px-2 py-1 font-mono text-[13px]">OWNER_ACCOUNT={account}</code></p>
                <CopyButton text={account} label={tr('Copy the value')} mark="account" />
              </div>
            )}
          </div>
        )}
        {all && (
          <>
            <form onSubmit={(e) => void invite(e)} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <h2 className="text-base font-bold">{tr('Invite a teacher')}</h2>
              <p className="text-sm leading-relaxed text-slate-800">{tr('The teacher needs no account, only the link. Give it to a teacher of that subject: the public page counts what they approve as approved by a teacher.')}</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-medium">{tr('Subject')}
                  <select value={subjectId} required data-invite-subject onChange={(e) => setSubjectId(e.target.value)} className={FIELD}>
                    <option value="">{tr('Choose a subject')}</option>
                    {all.subjects.map((s) => <option key={s.id} value={s.id}>{examSubjectName(s.id)}</option>)}
                  </select>
                </label>
                <label className="text-sm font-medium">{tr('Teacher’s name (only you see it)')}
                  <input value={who} required maxLength={80} data-invite-who onChange={(e) => setWho(e.target.value)} className={FIELD} />
                </label>
              </div>
              <p className="text-sm leading-relaxed text-slate-800">{tr('Two different teachers for each subject make a question count as read twice. They should not talk to each other about the questions before both have finished. Two links with the same name count as one person.')}</p>
              <button type="submit" disabled={busy || !subjectId || !who.trim()} data-invite className={`${MAIN} !h-11`}>{tr('Make a link')}</button>
              {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            </form>
            {all.counts.length > 0 && (
              <section className="space-y-2" data-counts>
                <h2 className="text-base font-bold">{tr('How far each subject is')}</h2>
                <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
                  {all.counts.map((c) => (
                    <li key={c.subjectId} className="space-y-1.5 px-4 py-3.5 text-sm" data-count={c.subjectId}>
                      <p className="flex flex-wrap items-baseline justify-between gap-x-3"><b>{examSubjectName(c.subjectId)}</b><span className="tabular-nums text-slate-700">{tr('{n} of {of} approved, {twice} by two teachers', { n: String(c.ok), of: String(c.of), twice: String(c.twice) })}</span></p>
                      <span className="flex h-2 overflow-hidden rounded-full bg-slate-200" aria-hidden><span className="bg-emerald-700" style={{ width: `${(100 * c.twice) / Math.max(1, c.of)}%` }} /><span className="bg-emerald-300" style={{ width: `${(100 * (c.ok - c.twice)) / Math.max(1, c.of)}%` }} /></span>
                      {c.split > 0 && <p className="text-amber-900" data-split>{tn(c.split, 'On {n} question the teachers do not agree: one approves it and another calls it wrong.', 'On {n} questions the teachers do not agree: one approves them and another calls them wrong.')}</p>}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {all.invites.length > 0 && (
              <section className="space-y-2">
                <h2 className="text-base font-bold">{tr('Invitations')}</h2>
                <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
                  {all.invites.map((i) => (
                    <li key={i.id} className="space-y-2.5 px-4 py-4 text-sm" data-invitation={i.subjectId}>
                      <p><b>{i.who}</b> · {examSubjectName(i.subjectId)}{!i.open && <span className="ml-2 rounded-md bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-700">{tr('Closed')}</span>}</p>
                      <p className="text-slate-700" data-progress>{i.lastAt ? `${tn(i.ok, '{n} question approved', '{n} questions approved')}, ${tn(i.fix, '{n} with a remark', '{n} with remarks')}. ${tr('Last time: {day}.', { day: day(i.lastAt) })}` : tr('Has not begun yet.')}</p>
                      {i.me && <p className="text-slate-700" data-reader>{tr('Specialty: {field}.', { field: i.me.field })} {i.solved > 0 && tr('Answered {n} before seeing our answer, {other} of them otherwise than we do.', { n: String(i.solved), other: String(i.other) })}</p>}
                      <p className="break-all rounded-lg bg-slate-50 px-2.5 py-2 font-mono text-xs text-slate-700" data-link>{linkOf(i)}</p>
                      <div className="flex flex-wrap gap-2">
                        <CopyButton text={linkOf(i)} label={tr('Copy the link')} mark="link" />
                        <CopyButton text={letter(i)} label={tr('Copy a message with the link')} mark="letter" />
                        <button type="button" disabled={busy} data-toggle onClick={() => void act(`/api/review/invites/${i.id}`, { open: !i.open }, 'PATCH')} className={SIDE}>{i.open ? <><Lock className="h-4 w-4" />{tr('Close the link')}</> : <><LockOpen className="h-4 w-4" />{tr('Open it again')}</>}</button>
                        <button type="button" disabled={busy} data-delete onClick={() => (sure === i.id ? void act(`/api/review/invites/${i.id}`, undefined, 'DELETE') : setSure(i.id))} className={`${SIDE} !text-rose-700`}><Trash2 className="h-4 w-4" />{sure === i.id ? tr('Delete it with all they said?') : tr('Delete')}</button>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <section className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold">{tr('What needs correcting')}</h2>
                {open.length > 0 && <CopyButton text={asText(open)} label={tr('Copy all remarks')} mark="remarks" />}
              </div>
              {open.length ? <Notes rows={open} /> : <p className="text-sm text-slate-700">{tr('No remarks are waiting.')}</p>}
            </section>
            {old.length > 0 && <details className="space-y-2" data-changed><summary className="cursor-pointer text-sm font-medium text-indigo-700">{tn(old.length, '{n} remark on a question that has since changed', '{n} remarks on questions that have since changed')}</summary><Notes rows={old} /></details>}
          </>
        )}
      </main>
      <AuthModal isOpen={signIn} onClose={() => setSignIn(false)} onSuccess={() => { setSignIn(false); void load(); }} />
    </div>
  );
};
