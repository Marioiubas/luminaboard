import React, { useCallback, useEffect, useState } from 'react';
import { Building2, Copy, Download, Loader2, RefreshCw, ShieldCheck, Trash2, UserMinus, X } from 'lucide-react';
import type { OrgOverview, OrgRole, OrgView } from '@shared/orgPermissions';
import { RETENTION_CHOICES, can } from '@shared/orgPermissions';
import { t as tr, tn } from '../i18n';
import { Dialog } from './Dialog';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  user: { id: string; email: string; role: string };
  /** Called after the account is deleted (sign the person out). */
  onAccountDeleted: () => void;
}

type Tab = 'school' | 'privacy';

async function api<T>(url: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      credentials: 'include',
      ...init,
      headers: init.body ? { 'Content-Type': 'application/json', ...(init.headers || {}) } : init.headers,
    });
  } catch {
    throw new Error(tr('No connection to Lumina. Check your internet and try again.'));
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error || tr('Something went wrong. Try again.'));
  return data;
}

const ROLE_LABEL: Record<OrgRole, string> = {
  owner: tr('Owner'),
  admin: tr('Admin'),
  teacher: tr('Teacher'),
};

export function SchoolPrivacyModal({ isOpen, onClose, user, onAccountDeleted }: Props) {
  const isTeacher = user.role === 'teacher';
  const [tab, setTab] = useState<Tab>(isTeacher ? 'school' : 'privacy');
  const [org, setOrg] = useState<OrgView | null>(null);
  const [overview, setOverview] = useState<OrgOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [confirmEmail, setConfirmEmail] = useState('');

  const load = useCallback(async () => {
    if (!isTeacher) return;
    setLoading(true);
    setError(null);
    try {
      const data = await api<{ org: OrgView | null }>('/api/orgs/mine');
      setOrg(data.org);
      if (data.org && can(data.org.role, 'view_overview')) {
        const ov = await api<{ overview: OrgOverview }>(`/api/orgs/${data.org.id}/overview`);
        setOverview(ov.overview);
      } else {
        setOverview(null);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [isTeacher]);

  useEffect(() => {
    if (isOpen) void load();
  }, [isOpen, load]);

  const run = async (fn: () => Promise<{ org?: OrgView | null } | void>, done?: string) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const out = await fn();
      if (out && 'org' in out) setOrg(out.org ?? null);
      if (done) setNotice(done);
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (!isOpen) return null;

  const admin = org ? can(org.role, 'invite') : false;
  const owner = org?.role === 'owner';

  return (
    <Dialog onClose={onClose} className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/40 p-4" label={tr('School & privacy')} data-testid="school-privacy">
      <div className="flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-indigo-600" />
            <h2 className="text-sm font-bold text-slate-900">{tr('School & privacy')}</h2>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label={tr('Close')}>
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex gap-1 border-b border-slate-100 px-5 pt-2">
          {isTeacher && (
            <button type="button" data-testid="tab-school" onClick={() => setTab('school')} className={`rounded-t-lg px-3 py-1.5 text-xs font-semibold ${tab === 'school' ? 'bg-indigo-50 text-indigo-700' : 'text-slate-500 hover:text-slate-800'}`}>
              {tr('School')}
            </button>
          )}
          <button type="button" data-testid="tab-privacy" onClick={() => setTab('privacy')} className={`rounded-t-lg px-3 py-1.5 text-xs font-semibold ${tab === 'privacy' ? 'bg-indigo-50 text-indigo-700' : 'text-slate-500 hover:text-slate-800'}`}>
            {tr('Privacy')}
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-sm text-slate-700">
          {error && <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700" role="alert">{error}</div>}
          {notice && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">{notice}</div>}

          {tab === 'school' && isTeacher && (
            loading && !org ? (
              <div className="flex items-center gap-2 text-xs text-slate-500"><Loader2 className="h-3.5 w-3.5 animate-spin" />{tr('Loading…')}</div>
            ) : !org ? (
              <div className="space-y-4" data-testid="org-none">
                <p className="text-xs text-slate-600">
                  {tr('Teachers in one school share Lumina’s memory (terms, common mistakes) and the daily AI allowance. Admins see counts only, never students’ names or answers.')}
                </p>
                <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); void run(() => api('/api/orgs', { method: 'POST', body: JSON.stringify({ name: newName }) }), tr('School created. Share the invite code with your colleagues.')); }}>
                  <label className="block text-xs font-semibold text-slate-800">{tr('Create your school')}</label>
                  <div className="flex gap-2">
                    <input aria-label={tr('Create your school')} data-testid="org-name" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder={tr('e.g. 1st Lyceum of Athens')} className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-sm" />
                    <button type="submit" disabled={busy || newName.trim().length < 2} className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50" data-testid="org-create">{tr('Create')}</button>
                  </div>
                </form>
                <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); void run(() => api('/api/orgs/join', { method: 'POST', body: JSON.stringify({ inviteCode }) }), tr('You joined the school.')); }}>
                  <label className="block text-xs font-semibold text-slate-800">{tr('Or join with an invite code')}</label>
                  <div className="flex gap-2">
                    <input aria-label={tr('Or join with an invite code')} data-testid="org-invite-input" value={inviteCode} onChange={(e) => setInviteCode(e.target.value)} placeholder="ABCD-EFGH-JK" className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 font-mono text-sm uppercase" />
                    <button type="submit" disabled={busy || !inviteCode.trim()} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 disabled:opacity-50" data-testid="org-join">{tr('Join')}</button>
                  </div>
                </form>
              </div>
            ) : (
              <div className="space-y-4" data-testid="org-view">
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-indigo-600" />
                  <div className="font-bold text-slate-900" data-testid="org-title">{org.name}</div>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">{ROLE_LABEL[org.role]}</span>
                </div>

                {admin && org.inviteCode && (
                  <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                    <div className="flex-1">
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{tr('Invite code')}</div>
                      <div className="font-mono text-base font-bold tracking-widest text-slate-900" data-testid="org-invite-code">{org.inviteCode}</div>
                    </div>
                    <button type="button" title={tr('Copy')} onClick={() => void navigator.clipboard?.writeText(org.inviteCode || '')} className="rounded-lg p-1.5 text-slate-500 hover:bg-white"><Copy className="h-4 w-4" /></button>
                    <button type="button" title={tr('New code (the old one stops working)')} data-testid="org-rotate" disabled={busy} onClick={() => void run(() => api(`/api/orgs/${org.id}/invite/rotate`, { method: 'POST' }), tr('New invite code. The old one no longer works.'))} className="rounded-lg p-1.5 text-slate-500 hover:bg-white"><RefreshCw className="h-4 w-4" /></button>
                  </div>
                )}

                {overview && (
                  <div className="grid grid-cols-3 gap-2 text-center" data-testid="org-overview">
                    {[
                      [overview.teachers, tr('teachers')],
                      [overview.activeClassroomsLast30Days, tr('active classrooms (30 days)')],
                      [overview.lessonsLast30Days, tr('lesson recaps (30 days)')],
                    ].map(([n, label]) => (
                      <div key={String(label)} className="rounded-xl border border-slate-200 px-2 py-2">
                        <div className="text-lg font-bold text-slate-900">{n}</div>
                        <div className="text-[11px] text-slate-500">{label}</div>
                      </div>
                    ))}
                  </div>
                )}

                <div>
                  <div className="mb-1.5 text-xs font-semibold text-slate-800">{tn(org.members.length, '1 member', '{n} members')}</div>
                  <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200" data-testid="org-members">
                    {org.members.map((m) => {
                      const self = m.userId === user.id;
                      return (
                        <li key={m.userId} className="flex items-center gap-2 px-3 py-2" data-testid="org-member">
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-medium text-slate-900">{m.name}{self ? ` (${tr('you')})` : ''}</div>
                            {m.email && <div className="truncate text-[11px] text-slate-500">{m.email}</div>}
                          </div>
                          {admin && !self && (m.role !== 'owner' || owner) ? (
                            <select
                              aria-label={tr('Role')}
                              value={m.role}
                              disabled={busy}
                              onChange={(e) => void run(() => api(`/api/orgs/${org.id}/members/${m.userId}`, { method: 'PATCH', body: JSON.stringify({ role: e.target.value }) }))}
                              className="rounded-lg border border-slate-200 px-2 py-1 text-xs"
                            >
                              {(owner ? (['owner', 'admin', 'teacher'] as OrgRole[]) : (['admin', 'teacher'] as OrgRole[])).map((r) => (
                                <option key={r} value={r}>{ROLE_LABEL[r]}</option>
                              ))}
                            </select>
                          ) : (
                            <span className="text-[11px] font-semibold text-slate-500">{ROLE_LABEL[m.role]}</span>
                          )}
                          {(self || (admin && (m.role !== 'owner' || owner))) && (
                            <button
                              type="button"
                              title={self ? tr('Leave the school') : tr('Remove from the school')}
                              disabled={busy}
                              onClick={() => {
                                if (!window.confirm(self ? tr('Leave this school?') : tr('Remove {name} from the school?', { name: m.name }))) return;
                                void run(() => api(`/api/orgs/${org.id}/members/${m.userId}`, { method: 'DELETE' }));
                              }}
                              className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <UserMinus className="h-4 w-4" />
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>

                {admin && (
                  <div className="space-y-2 rounded-xl border border-slate-200 px-3 py-3">
                    <div className="text-xs font-semibold text-slate-800">{tr('Data retention')}</div>
                    <p className="text-[11px] text-slate-500">
                      {tr('After this many days without activity, a classroom keeps your slides, notes and quizzes but loses the spoken transcript, snapshots and student board copies, and student names become «Student 1», «Student 2»…')}
                    </p>
                    <select
                      data-testid="org-retention"
                      value={org.settings.retentionDays}
                      disabled={busy}
                      onChange={(e) => void run(() => api(`/api/orgs/${org.id}`, { method: 'PATCH', body: JSON.stringify({ settings: { retentionDays: Number(e.target.value) } }) }), tr('Saved.'))}
                      className="rounded-lg border border-slate-200 px-2 py-1 text-xs"
                    >
                      {RETENTION_CHOICES.map((d) => (
                        <option key={d} value={d}>{d === 0 ? tr('Keep everything') : tn(d, '1 day', '{n} days')}</option>
                      ))}
                    </select>
                    <label className="flex items-center gap-2 text-xs text-slate-700">
                      <input
                        type="checkbox"
                        checked={org.settings.sharedMemory}
                        disabled={busy}
                        onChange={(e) => void run(() => api(`/api/orgs/${org.id}`, { method: 'PATCH', body: JSON.stringify({ settings: { sharedMemory: e.target.checked } }) }), tr('Saved.'))}
                      />
                      {tr('Teachers share one Lumina memory and AI allowance')}
                    </label>
                  </div>
                )}
              </div>
            )
          )}

          {tab === 'privacy' && (
            <div className="space-y-4" data-testid="privacy-panel">
              <div className="space-y-2 rounded-xl border border-slate-200 px-3 py-3">
                <div className="text-xs font-semibold text-slate-800">{tr('Download your data')}</div>
                <p className="text-[11px] text-slate-500">{tr('One file with your account, classrooms, recaps, homework, courses and study spaces. Passwords and access links are not included.')}</p>
                <a href="/api/privacy/export" download className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50" data-testid="privacy-export">
                  <Download className="h-3.5 w-3.5" />
                  {tr('Download (JSON)')}
                </a>
              </div>
              <div className="space-y-2 rounded-xl border border-rose-200 bg-rose-50/40 px-3 py-3">
                <div className="text-xs font-semibold text-rose-800">{tr('Delete your account')}</div>
                <p className="text-[11px] text-rose-700">{tr('This deletes your account and every classroom, recap, homework, course and study space you own. It cannot be undone.')}</p>
                <input
                  data-testid="privacy-confirm-email"
                  value={confirmEmail}
                  onChange={(e) => setConfirmEmail(e.target.value)}
                  placeholder={tr('Type your email to confirm')}
                  className="w-full rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-sm"
                />
                <button
                  type="button"
                  data-testid="privacy-delete"
                  disabled={busy || confirmEmail.trim().toLowerCase() !== user.email.trim().toLowerCase()}
                  onClick={() =>
                    void (async () => {
                      setBusy(true);
                      setError(null);
                      try {
                        await api('/api/privacy/account', { method: 'DELETE', body: JSON.stringify({ confirmEmail }) });
                        onAccountDeleted();
                        onClose();
                      } catch (err) {
                        setError((err as Error).message);
                      } finally {
                        setBusy(false);
                      }
                    })()
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {tr('Delete my account')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </Dialog>
  );
}
