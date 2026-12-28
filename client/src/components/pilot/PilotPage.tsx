import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Lock, LockOpen, Trash2 } from 'lucide-react';
import { LESSON_TITLES } from '@shared/lesson/ready';
import { MEASURES, RULES, difference, type Comparison, type PilotDesk, type PilotOverview, type Targets } from '@shared/pilot';
import { getLang, t as tr, tn } from '../../i18n';
import { rememberPilot } from '../../utils/pilot';
import { MAIN, SIDE, api } from '../exam/examApi';
import { CopyButton, useOwned } from '../exam/ownerPage';
import { NAMES, Reports, Results, goal } from './measures';
import { Sheet } from './Sheet';

const FIELD = 'mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200 sm:h-10 sm:text-sm';
const CARD = 'space-y-3 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5';
const day = (at: number) => new Date(at).toLocaleDateString(getLang() === 'el' ? 'el-GR' : 'en-GB', { day: 'numeric', month: 'long' });
const failed = (r: { status: number; error: string }) => (r.status ? r.error : tr('No connection. Try again.'));
const titleOf = (id: string) => LESSON_TITLES[id] ?? id;
const linkOf = (token: string) => `${window.location.origin}/?view=pilot&s=${encodeURIComponent(token)}`;
/** «7,5» and «7.5» are the same number; an empty field is none. */
const numberIn = (v: string): number => (v.trim() ? Number(v.replace(',', '.')) : NaN);
const points = (n: number) => String(Math.abs(n)).replace('.', ',');

const Page: React.FC<{ title: string; onBack: () => void; children: React.ReactNode }> = ({ title, onBack, children }) => (
  <div className="min-h-screen bg-slate-50 text-slate-900 print:min-h-0 print:bg-white">
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white print:hidden">
      <div className="mx-auto flex min-h-[52px] max-w-3xl items-center gap-3 px-3 sm:px-4">
        <button type="button" onClick={onBack} aria-label={tr('Back')} className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"><ArrowLeft className="h-4 w-4" /></button>
        <h1 className="min-w-0 truncate text-sm font-bold">{title}</h1>
      </div>
    </header>
    <main className="mx-auto max-w-3xl space-y-6 px-3 py-5 sm:px-4 print:max-w-none print:p-0">{children}</main>
  </div>
);

const Compared: React.FC<{ c: Comparison }> = ({ c }) => {
  const d = difference(c), row = (name: string, x: Comparison['with']) => <tr><th scope="row" className="py-1.5 pr-3 text-left font-medium">{name}</th><td className="px-2 text-right tabular-nums">{x.n}</td><td className="px-2 text-right tabular-nums">{String(x.before).replace('.', ',')}</td><td className="px-2 text-right tabular-nums">{String(x.after).replace('.', ',')}</td></tr>;
  return (
    <div className="space-y-2 text-sm" data-compared={d}>
      <table className="w-full">
        <thead><tr className="border-b border-slate-200 text-xs text-slate-600"><th /><th className="px-2 text-right font-medium">{tr('Students')}</th><th className="px-2 text-right font-medium">{tr('Before')}</th><th className="px-2 text-right font-medium">{tr('After')}</th></tr></thead>
        <tbody>{row(tr('With the app'), c.with)}{row(tr('Without the app'), c.without)}</tbody>
      </table>
      <p><b>{d > 0 ? tr('The class with the app went up {n} points more than the other.', { n: points(d) }) : d < 0 ? tr('The class with the app went up {n} points less than the other.', { n: points(d) }) : tr('The two classes went up the same.')}</b> {tr('Two classes differ in many ways, so this is a sign and not proof.')} {!c.sameTeacher && tr('They also had different teachers.')}</p>
    </div>
  );
};

/** The same test in two classes, before and after. */
const Compare: React.FC<{ link: string; desk: PilotDesk; onDesk: (d: PilotDesk) => void }> = ({ link, desk, onDesk }) => {
  const old = desk.site.compare;
  const [v, setV] = useState<Record<string, string>>(() => Object.fromEntries((['with', 'without'] as const).flatMap((k) => (['n', 'before', 'after'] as const).map((f) => [`${k}.${f}`, old ? String(old[k][f]).replace('.', ',') : '']))));
  const [same, setSame] = useState(old?.sameTeacher ?? false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const of = (k: string) => ({ n: numberIn(v[`${k}.n`]), before: numberIn(v[`${k}.before`]), after: numberIn(v[`${k}.after`]) });
    setBusy(true);
    const r = await api<{ desk: PilotDesk }>(`/api/pilot/desk/compare?s=${encodeURIComponent(link)}`, { with: of('with'), without: of('without'), sameTeacher: same });
    setBusy(false);
    setError(r.ok ? null : failed(r));
    if (r.ok) onDesk(r.value.desk);
  };
  return (
    <section className={CARD}>
      <h2 className="text-base font-bold">{tr('A class without the app, to compare')}</h2>
      <p className="text-sm leading-relaxed text-slate-800">{tr('If you have two classes that are alike, teach one with the app and one without. Give both the same test before you begin and the same second test at the end, and write the class means here, out of 100. Choose the two classes before the first lesson.')}</p>
      <form onSubmit={(e) => void save(e)} className="space-y-3">
        {(['with', 'without'] as const).map((k) => (
          <fieldset key={k} disabled={!desk.site.open} className="grid grid-cols-3 gap-2">
            <legend className="mb-1 text-sm font-semibold">{k === 'with' ? tr('With the app') : tr('Without the app')}</legend>
            {(['n', 'before', 'after'] as const).map((f) => (
              <label key={f} className="text-sm">{f === 'n' ? tr('Students') : f === 'before' ? tr('Before') : tr('After')}
                <input value={v[`${k}.${f}`]} inputMode="decimal" data-compare={`${k}.${f}`} onChange={(e) => setV({ ...v, [`${k}.${f}`]: e.target.value })} className={FIELD} />
              </label>
            ))}
          </fieldset>
        ))}
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={same} disabled={!desk.site.open} data-same onChange={(e) => setSame(e.target.checked)} className="h-5 w-5 rounded border-slate-300" />{tr('Both classes have the same teacher')}</label>
        <button type="submit" disabled={busy || !desk.site.open} data-save-compare className={`${SIDE} !h-11`}>{tr('Save the means')}</button>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      </form>
      {old && <Compared c={old} />}
    </section>
  );
};

/** What the school sees with its link. */
const School: React.FC<{ link: string; onBack: () => void }> = ({ link, onBack }) => {
  const [desk, setDesk] = useState<PilotDesk | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stop, setStop] = useState<string | null>(null);
  const [who, setWho] = useState('');
  const [role, setRole] = useState('');
  const [informed, setInformed] = useState(false);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const r = await api<PilotDesk>(`/api/pilot/desk?s=${encodeURIComponent(link)}`);
    if (r.ok) setDesk(r.value); else setStop(failed(r));
  }, [link]);
  useEffect(() => void load(), [load]);
  const live = Boolean(desk?.site.open && desk.site.agreed);
  // From now on a classroom opened in this browser can report its lessons.
  useEffect(() => { if (desk) rememberPilot(live ? link : null); }, [desk, live, link]);
  const agree = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const r = await api<{ desk: PilotDesk }>(`/api/pilot/desk/agree?s=${encodeURIComponent(link)}`, { who, role, informed });
    setBusy(false);
    setError(r.ok ? null : failed(r));
    if (r.ok) setDesk(r.value.desk);
  };
  const site = desk?.site;
  return (
    <Page title={site ? tr('Trial of LuminaBoard: {name}', { name: site.name }) : tr('Trial of LuminaBoard')} onBack={onBack}>
      {!desk && !stop && <p className="text-sm text-slate-600">{tr('Loading…')}</p>}
      {stop && <p role="alert" className="text-sm">{stop}</p>}
      {desk && site && (
        <>
          <div className="space-y-6 print:hidden" data-pilot={site.agreed ? 'agreed' : 'new'}>
            {!site.open && <p className="rounded-xl bg-slate-200 px-4 py-3 text-sm font-medium">{tr('The trial of this school has ended.')}</p>}
            {site.agreed ? (
              <>
                <section className="space-y-2">
                  <h2 className="text-base font-bold">{tr('So far')}</h2>
                  <p className="text-sm text-slate-700">{tn(site.weeks, 'Trial of {n} week.', 'Trial of {n} weeks.')} {tr('{who} ({role}) agreed to the goals on {day}. They don’t change.', { who: site.agreed.who, role: site.agreed.role, day: day(site.agreed.at) })}</p>
                  <Results rows={desk.results} />
                </section>
                {site.open && (
                  <section className={CARD}>
                    <h2 className="text-base font-bold">{tr('After each lesson')}</h2>
                    <p className="text-sm leading-relaxed text-slate-800">{tr('Before you leave the classroom, open the menu «Class» and choose «Report this lesson». Three questions, half a minute. Report also the lessons that went badly: those are the ones we need.')}</p>
                    <p className="text-sm leading-relaxed text-slate-800">{tr('It works in this browser. If you teach from another computer, open this link there once.')}</p>
                  </section>
                )}
                <Compare link={link} desk={desk} onDesk={setDesk} />
                {desk.reports.length > 0 && <section className="space-y-2"><h2 className="text-base font-bold">{tr('Lessons reported')}</h2><Reports rows={desk.reports} day={day} titleOf={titleOf} /></section>}
              </>
            ) : (
              <>
                <section className="space-y-2">
                  <h2 className="text-base font-bold">{tr('What we agree to measure')}</h2>
                  <p className="text-sm leading-relaxed text-slate-800">{tn(site.weeks, 'The trial lasts {n} week. We write down now what would count as success, so that nobody changes it when the results are in.', 'The trial lasts {n} weeks. We write down now what would count as success, so that nobody changes it when the results are in.')}</p>
                  <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
                    {MEASURES.map((m) => <li key={m} className="flex items-start justify-between gap-4 px-4 py-3 text-sm" data-goal={m}><span><b className="font-semibold">{NAMES[m]()[0]}</b><span className="block text-slate-700">{NAMES[m]()[1]}</span></span><span className="whitespace-nowrap font-bold tabular-nums">{goal(m, site.targets[m])}</span></li>)}
                  </ul>
                </section>
                <form onSubmit={(e) => void agree(e)} className={CARD}>
                  <h2 className="text-base font-bold">{tr('Agree and begin')}</h2>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="text-sm font-medium">{tr('Your name')}<input value={who} maxLength={80} data-who onChange={(e) => setWho(e.target.value)} className={FIELD} /></label>
                    <label className="text-sm font-medium">{tr('What you do at the school')}<input value={role} maxLength={80} data-role onChange={(e) => setRole(e.target.value)} className={FIELD} /></label>
                  </div>
                  <label className="flex items-start gap-2.5 text-sm leading-relaxed"><input type="checkbox" checked={informed} data-informed onChange={(e) => setInformed(e.target.checked)} className="mt-0.5 h-5 w-5 flex-shrink-0 rounded border-slate-300" />{tr('Students and parents have been told what is tried and what data is used, and the school has what the law asks for.')}</label>
                  <button type="submit" disabled={busy || !site.open || !who.trim() || !role.trim() || !informed} data-agree className={`${MAIN} !h-11`}>{tr('I agree to these goals')}</button>
                  {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
                </form>
              </>
            )}
          </div>
          <Sheet school={site.name} weeks={site.weeks} />
        </>
      )}
    </Page>
  );
};

/** The owner of the site: the schools, and what came out of each. */
const Owner: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const { all, load, stopped } = useOwned<PilotOverview>('/api/pilot', tr('This page is for whoever runs the site. Add the schools that try it, set what counts as a good result, and see how each trial goes: only counts, never names of students.'));
  const [name, setName] = useState('');
  const [weeks, setWeeks] = useState('4');
  const [goals, setGoals] = useState<Record<string, string>>(() => Object.fromEntries(MEASURES.map((m) => [m, String(RULES[m].target)])));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState<string | null>(null);
  const act = async (url: string, body: unknown, method: string) => {
    setBusy(true);
    const r = await api(url, body, {}, method);
    setBusy(false);
    setError(r.ok ? null : failed(r));
    if (r.ok) { setSure(null); await load(); }
    return r.ok;
  };
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    const targets = Object.fromEntries(MEASURES.map((m) => [m, numberIn(goals[m])])) as Targets;
    if (await act('/api/pilot/sites', { name, weeks: numberIn(weeks), targets }, 'POST')) setName('');
  };
  return (
    <Page title={tr('Trial in schools')} onBack={onBack}>
      {stopped}
      {all && (
        <>
          <form onSubmit={(e) => void add(e)} className={CARD}>
            <h2 className="text-base font-bold">{tr('Add a school')}</h2>
            <p className="text-sm leading-relaxed text-slate-800">{tr('You write the goals, the school reads them and agrees, and then the lessons begin. After you make the link the goals can’t change; to change them, delete the school and add it again.')}</p>
            <div className="grid gap-3 sm:grid-cols-[1fr_9rem]">
              <label className="text-sm font-medium">{tr('Name of the school')}<input value={name} required maxLength={100} data-school onChange={(e) => setName(e.target.value)} className={FIELD} /></label>
              <label className="text-sm font-medium">{tr('Weeks')}<input value={weeks} inputMode="numeric" data-weeks onChange={(e) => setWeeks(e.target.value)} className={FIELD} /></label>
            </div>
            <fieldset className="space-y-2">
              <legend className="text-sm font-semibold">{tr('Goals')}</legend>
              {MEASURES.map((m) => (
                <label key={m} className="flex items-center justify-between gap-3 text-sm">
                  <span>{NAMES[m]()[0]} <span className="text-slate-600">({RULES[m].less ? tr('at most') : tr('at least')})</span></span>
                  <input value={goals[m]} inputMode="decimal" data-target={m} onChange={(e) => setGoals({ ...goals, [m]: e.target.value })} className={`${FIELD} !mt-0 !w-20 flex-shrink-0 text-right tabular-nums`} />
                </label>
              ))}
            </fieldset>
            <button type="submit" disabled={busy || !name.trim()} data-add className={`${MAIN} !h-11`}>{tr('Make a link')}</button>
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          </form>
          {all.sites.length > 1 && <section className="space-y-2" data-together><h2 className="text-base font-bold">{tr('All the schools together')}</h2><p className="text-sm text-slate-700">{tr('Against the goals this page proposes, not those of each school.')}</p><Results rows={all.all} /></section>}
          {all.sites.map(({ site, results, reports, token }) => (
            <section key={site.id} className={CARD} data-site={site.name}>
              <h2 className="text-base font-bold">{site.name}{!site.open && <span className="ml-2 rounded-md bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-700">{tr('Ended')}</span>}</h2>
              <p className="text-sm text-slate-700">{site.agreed ? tr('{who} ({role}) agreed to the goals on {day}. They don’t change.', { who: site.agreed.who, role: site.agreed.role, day: day(site.agreed.at) }) : tr('Has not agreed yet. Send the link.')}</p>
              <p className="break-all rounded-lg bg-slate-50 px-2.5 py-2 font-mono text-xs text-slate-700" data-link>{linkOf(token)}</p>
              <div className="flex flex-wrap gap-2">
                <CopyButton text={linkOf(token)} label={tr('Copy the link')} mark="link" />
                <button type="button" disabled={busy} data-toggle onClick={() => void act(`/api/pilot/sites/${site.id}`, { open: !site.open }, 'PATCH')} className={SIDE}>{site.open ? <><Lock className="h-4 w-4" />{tr('End the trial')}</> : <><LockOpen className="h-4 w-4" />{tr('Open it again')}</>}</button>
                <button type="button" disabled={busy} data-delete onClick={() => (sure === site.id ? void act(`/api/pilot/sites/${site.id}`, undefined, 'DELETE') : setSure(site.id))} className={`${SIDE} !text-rose-700`}><Trash2 className="h-4 w-4" />{sure === site.id ? tr('Delete it with all its reports?') : tr('Delete')}</button>
              </div>
              {site.agreed && <Results rows={results} />}
              {site.compare && <Compared c={site.compare} />}
              {reports.length > 0 && <details className="space-y-2"><summary className="cursor-pointer text-sm font-medium text-indigo-700">{tn(reports.length, '{n} lesson reported', '{n} lessons reported')}</summary><Reports rows={reports} day={day} titleOf={titleOf} /></details>}
            </section>
          ))}
        </>
      )}
    </Page>
  );
};

export const PilotPage: React.FC<{ link?: string; onBack: () => void }> = ({ link, onBack }) => (link ? <School link={link} onBack={onBack} /> : <Owner onBack={onBack} />);
