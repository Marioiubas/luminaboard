import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { SchoolMemoryItem, SchoolMemoryKind, SchoolMemoryResponse, TeacherPreferences } from '@shared/types';
import {
  AlertTriangle,
  BookMarked,
  Brain,
  CheckCircle2,
  GraduationCap,
  History,
  Loader2,
  Lock,
  Plus,
  Save,
  SlidersHorizontal,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  MemorySignInRequired,
  addMemoryNote,
  clearMemoryNotes,
  deleteMemoryNote,
  fetchMemory,
  rememberLesson,
  saveTeacherPrefs,
} from '../utils/memoryApi';
import { t as tr, tn } from '../i18n';
import { EmailVerifyNotice } from './EmailVerifyNotice';
import { said } from '../utils/said';

interface SchoolMemoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** The classroom open now: enables "Save this lesson". */
  roomCode?: string;
  roomTitle?: string;
  roomSubject?: string;
  /** Lets the classroom apply new preferences (quiz length, delivery) straight away. */
  onPrefsChange?: (prefs: TeacherPreferences) => void;
}

type Tab = Exclude<SchoolMemoryKind, never>;

const TABS: Array<{ kind: Tab; label: string; icon: React.ReactNode; empty: string; placeholder?: string }> = [
  {
    kind: 'curriculum',
    label: tr('Curriculum & terms'),
    icon: <BookMarked className="h-3.5 w-3.5" />,
    empty: tr('Nothing yet. Add the terms and wording your school uses, or save a lesson and Lumina will note the terms you taught.'),
    placeholder: tr('e.g. Year 9 uses the AQA spec. Say “gradient”, not “slope”.'),
  },
  {
    kind: 'misconception',
    label: tr('Mistakes to watch'),
    icon: <AlertTriangle className="h-3.5 w-3.5" />,
    empty: tr('Nothing yet. When students get a quiz question wrong, Lumina notes the mix-up here so later quizzes and notes address it.'),
    placeholder: tr('e.g. Students think heavier objects fall faster.'),
  },
  {
    kind: 'lesson',
    label: tr('Past lessons'),
    icon: <History className="h-3.5 w-3.5" />,
    empty: tr('No lessons saved yet. Use “Save this lesson” at the end of a class, or make a recap: Lumina saves a short summary.'),
  },
  {
    kind: 'preference',
    label: tr('How I teach'),
    icon: <GraduationCap className="h-3.5 w-3.5" />,
    empty: tr('Tell Lumina how you like things done. It follows these in every AI feature.'),
    placeholder: tr('e.g. Use British spelling. Give worked examples before definitions.'),
  },
];

function sourceLabel(item: SchoolMemoryItem): string {
  if (item.source === 'quiz') return item.roomTitle ? tr('From quiz answers · {title}', { title: item.roomTitle }) : tr('From quiz answers');
  if (item.source === 'lesson') return item.roomTitle ? tr('Learned in {title}', { title: item.roomTitle }) : tr('Learned in a lesson');
  return item.createdByName ? tr('Added by {name}', { name: item.createdByName }) : tr('Added by a teacher');
}

const dateFmt = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });

export const SchoolMemoryModal: React.FC<SchoolMemoryModalProps> = ({
  isOpen,
  onClose,
  roomCode,
  roomTitle,
  roomSubject,
  onPrefsChange,
}) => {
  const [data, setData] = useState<SchoolMemoryResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signInNeeded, setSignInNeeded] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('curriculum');
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [saveResult, setSaveResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const onPrefsChangeRef = useRef(onPrefsChange);
  onPrefsChangeRef.current = onPrefsChange;

  const apply = (next: SchoolMemoryResponse) => {
    setData(next);
    onPrefsChangeRef.current?.(next.prefs);
  };

  const fail = (err: unknown) => {
    if (err instanceof MemorySignInRequired) setSignInNeeded(err.message);
    else setError(said(err, tr('Something went wrong.')));
  };

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setSaveResult(null);
    setConfirmClear(false);
    setLoading(true);
    fetchMemory()
      .then((d) => {
        setSignInNeeded(null);
        apply(d);
      })
      .catch(fail)
      .finally(() => setLoading(false));
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, onClose]);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const it of data?.items || []) c[it.kind] = (c[it.kind] || 0) + 1;
    return c;
  }, [data]);

  if (!isOpen) return null;

  const current = TABS.find((t) => t.kind === tab)!;
  const items = (data?.items || []).filter((it) => it.kind === tab);
  const maxLen = data?.limits.maxTextLength ?? 400;

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setError(null);
    try {
      await fn();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(null);
    }
  };

  const addNote = () =>
    run('add', async () => {
      const text = draft.trim();
      if (text.length < 3) return;
      const res = await addMemoryNote(tab, text, roomSubject);
      apply(res.memory);
      setDraft('');
      inputRef.current?.focus();
    });

  const updatePrefs = (patch: Partial<TeacherPreferences>) => {
    if (!data) return;
    // Show the change at once; the server's answer confirms it.
    setData({ ...data, prefs: { ...data.prefs, ...patch } });
    void run('prefs', async () => apply(await saveTeacherPrefs(patch)));
  };

  const saveLesson = () =>
    run('remember', async () => {
      if (!roomCode) return;
      setSaveResult(null);
      const res = await rememberLesson(roomCode);
      const n = res.added.length;
      const parts: string[] = [];
      const by = (k: SchoolMemoryKind) => res.added.filter((a) => a.kind === k).length;
      if (by('lesson')) parts.push('a summary');
      if (by('curriculum')) parts.push(tn(by('curriculum'), '{n} term', '{n} terms'));
      if (by('misconception')) parts.push(tn(by('misconception'), '{n} mistake to watch', '{n} mistakes to watch'));
      setSaveResult(
        n
          ? { ok: true, text: tr('Saved {items}.', { items: parts.join(', ') }) + (res.note ? ` ${res.note}` : '') }
          : { ok: false, text: res.note || tr('Nothing new to remember yet.') }
      );
      apply(await fetchMemory());
    });

  const prefs = data?.prefs;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-3 sm:p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="school-memory-title"
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-modal"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-surface">
              <Brain className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2 id="school-memory-title" className="text-base font-semibold text-slate-900">
                {tr('School memory')}
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                {tr('Lumina keeps short notes between lessons and adds the ones that fit to its AI, so quizzes and notes build on what your classes already did. Student names are never stored.')}
              </p>
              {data && (
                <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                  {data.shared ? <Users className="h-3.5 w-3.5 text-indigo-600" /> : <Lock className="h-3.5 w-3.5 text-slate-500" />}
                  {data.shared ? tr('Shared with teachers at {schoolLabel}', { schoolLabel: data.schoolLabel }) : tr('Only you can see these notes')}
                </p>
              )}
              {data?.pendingSchool && data.accountEmail && (
                <EmailVerifyNotice
                  variant="inline"
                  email={data.accountEmail}
                  schoolDomain={data.pendingSchool}
                  emailConfigured={data.emailConfigured !== false}
                />
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tr('Close school memory')}
            className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto custom-scrollbar">
          {loading && !data && (
            <div className="flex items-center justify-center gap-2 p-10 text-sm text-slate-600">
              <Loader2 className="h-4 w-4 animate-spin" />{' '}{tr('Loading what Lumina remembers…')}
            </div>
          )}

          {signInNeeded && (
            <div className="m-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <p className="font-semibold">{tr('Sign in to use school memory')}</p>
              <p className="mt-1 text-amber-800">
                {signInNeeded}{' '}{tr('Teachers who sign in with a school email share notes with colleagues at the same school.')}
              </p>
            </div>
          )}

          {error && (
            <div role="alert" className="mx-5 mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {data && prefs && (
            <>
              {/* Save this lesson */}
              {roomCode && (
                <section className="mx-5 mt-4 rounded-xl border border-indigo-200 bg-indigo-50/60 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">{tr('Save this lesson')}{roomTitle ? `: ${roomTitle}` : ''}</p>
                      <p className="text-xs text-slate-600">
                        {tr('Lumina writes a short summary, the terms you taught and the mistakes students made. Saving again updates it.')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={saveLesson}
                      disabled={busy === 'remember'}
                      className="inline-flex h-9 flex-shrink-0 items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 text-sm font-semibold text-white shadow-surface hover:bg-indigo-700 disabled:opacity-60"
                    >
                      {busy === 'remember' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                      {busy === 'remember' ? tr('Saving…') : tr('Save this lesson')}
                    </button>
                  </div>
                  {saveResult && (
                    <p
                      role="status"
                      className={`mt-2 flex items-start gap-1.5 text-xs font-medium ${saveResult.ok ? 'text-emerald-700' : 'text-amber-800'}`}
                    >
                      {saveResult.ok ? <CheckCircle2 className="mt-px h-3.5 w-3.5 flex-shrink-0" /> : <AlertTriangle className="mt-px h-3.5 w-3.5 flex-shrink-0" />}
                      {saveResult.text}
                    </p>
                  )}
                </section>
              )}

              {/* Preferences */}
              <section className="mx-5 mt-4 rounded-xl border border-slate-200 p-4">
                <h3 className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm font-semibold text-slate-900">
                  <SlidersHorizontal className="h-4 w-4 text-indigo-600" />{' '}{tr('My preferences')}
                  <span className="text-xs font-normal text-slate-500">{tr('(just for you, in every classroom)')}</span>
                </h3>
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  <label className="text-xs font-medium text-slate-700">
                    {tr('Quick test length')}
                    <select
                      value={prefs.quizLength}
                      onChange={(e) => updatePrefs({ quizLength: Number(e.target.value) })}
                      className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm text-slate-900"
                    >
                      {[3, 4, 5, 6, 7, 8, 10].map((n) => (
                        <option key={n} value={n}>
                          {n}{' '}{tr('questions')}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs font-medium text-slate-700">
                    {tr('Quick tests appear on')}
                    <select
                      value={prefs.quizDelivery}
                      onChange={(e) => updatePrefs({ quizDelivery: e.target.value === 'devices' ? 'devices' : 'screen' })}
                      className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm text-slate-900"
                    >
                      <option value="screen">{tr('My screen')}</option>
                      <option value="devices">{tr('Students’ devices')}</option>
                    </select>
                  </label>
                  <label className="text-xs font-medium text-slate-700">
                    {tr('Live notes')}
                    <select
                      value={prefs.noteStyle}
                      onChange={(e) => updatePrefs({ noteStyle: e.target.value === 'detailed' ? 'detailed' : 'concise' })}
                      className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm text-slate-900"
                    >
                      <option value="concise">{tr('Short: key points')}</option>
                      <option value="detailed">{tr('Fuller: with examples')}</option>
                    </select>
                  </label>
                </div>
                <label className="mt-3 flex cursor-pointer items-start gap-2 text-sm text-slate-800">
                  <input
                    type="checkbox"
                    checked={prefs.useMemory}
                    onChange={(e) => updatePrefs({ useMemory: e.target.checked })}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600"
                  />
                  <span>
                    {tr('Use school memory in my classrooms')}
                    <span className="block text-xs text-slate-500">
                      {tr('Turn off to have Lumina\'s AI ignore these notes. Nothing is deleted.')}
                    </span>
                  </span>
                </label>
              </section>

              {/* Notes */}
              <section className="mx-5 mb-5 mt-4">
                <div role="tablist" aria-label={tr('Kinds of notes')} className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1">
                  {TABS.map((t) => (
                    <button
                      key={t.kind}
                      role="tab"
                      type="button"
                      aria-selected={tab === t.kind}
                      onClick={() => {
                        setTab(t.kind);
                        setDraft('');
                      }}
                      className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                        tab === t.kind ? 'bg-white text-slate-900 shadow-surface' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {t.icon}
                      {t.label}
                      <span className="rounded-full bg-slate-200 px-1.5 font-mono text-[11px] tabular-nums text-slate-700">
                        {counts[t.kind] || 0}
                      </span>
                    </button>
                  ))}
                </div>

                {current.placeholder && (
                  <form
                    className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-start"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void addNote();
                    }}
                  >
                    <label className="sr-only" htmlFor="memory-draft">
                      {tr('New note')}
                    </label>
                    <textarea
                      id="memory-draft"
                      ref={inputRef}
                      value={draft}
                      maxLength={maxLen}
                      rows={2}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          void addNote();
                        }
                      }}
                      placeholder={current.placeholder}
                      className="min-h-[2.5rem] flex-1 resize-y rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                    />
                    <button
                      type="submit"
                      disabled={busy === 'add' || draft.trim().length < 3}
                      className="inline-flex h-10 flex-shrink-0 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                    >
                      {busy === 'add' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                      {tr('Add')}
                    </button>
                  </form>
                )}

                {items.length === 0 ? (
                  <p className="mt-3 rounded-xl border border-dashed border-slate-300 px-4 py-5 text-center text-sm text-slate-600">{current.empty}</p>
                ) : (
                  <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {items.map((it) => (
                      <li key={it.id} className="flex items-start gap-3 px-3.5 py-2.5">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm text-slate-900">{it.text}</p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {sourceLabel(it)}
                            {it.subject ? ` · ${it.subject}` : ''} · {dateFmt.format(it.createdAt)}
                          </p>
                        </div>
                        <button
                          type="button"
                          aria-label={tr('Delete note: {v}', { v: it.text.slice(0, 60) })}
                          title={tr('Delete this note')}
                          disabled={busy === `del:${it.id}`}
                          onClick={() => void run(`del:${it.id}`, async () => apply(await deleteMemoryNote(it.id)))}
                          className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                        >
                          {busy === `del:${it.id}` ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </>
          )}
        </div>

        {data && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3 text-xs text-slate-600">
            <span>
              {data.items.length} of {data.limits.maxItems}{' '}{tr('notes. The oldest learned notes make room for new ones.')}
            </span>
            {confirmClear ? (
              <span className="flex items-center gap-2">
                <span className="font-medium text-rose-700">
                  {tr('Delete all')}{' '}{data.items.length}{' '}{tr('notes')}{data.shared ? tr(' for everyone at {schoolLabel}', { schoolLabel: data.schoolLabel }) : ''}?
                </span>
                <button
                  type="button"
                  onClick={() => void run('clear', async () => {
                    apply(await clearMemoryNotes());
                    setConfirmClear(false);
                  })}
                  className="h-8 rounded-lg bg-rose-600 px-3 font-semibold text-white hover:bg-rose-700"
                >
                  {busy === 'clear' ? tr('Deleting…') : tr('Delete all')}
                </button>
                <button type="button" onClick={() => setConfirmClear(false)} className="h-8 rounded-lg px-2 font-semibold text-slate-700 hover:bg-slate-200">
                  {tr('Cancel')}
                </button>
              </span>
            ) : (
              <button
                type="button"
                disabled={!data.items.length}
                onClick={() => setConfirmClear(true)}
                className="h-8 rounded-lg px-2 font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-40"
              >
                {tr('Forget everything')}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
