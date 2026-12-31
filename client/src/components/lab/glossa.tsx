import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCheck, ChevronLeft, ChevronRight, Play, SkipBack, SkipForward } from 'lucide-react';
import { foldWord, parseGlossa, runGlossa, stateAt, type GlossaEvent, type GlossaResult } from '@shared/lab/glossa';
import { lintGlossa, type GlossaWarning } from '@shared/lab/glossaLint';
import { GLOSSA_TASKS, GLOSSA_TOPICS, glossaTask, type GlossaMark, type GlossaUse } from '@shared/lab/glossaTasks';
import { getLang, t as tr, tn } from '../../i18n';
import { LabButton, LabFrame, Pick, Press, Read, useLab, type LabProps } from './kit';

/**
 * ΓΛΩΣΣΑ workbench: write a program, run it, go through it one command at a time with stops, fill
 * in its value table, and have exercises marked on values nobody sees (server/lab/glossaJudge.ts).
 */
const lang = getLang() === 'el' ? 'el' : 'en';

const PROGRAMS: Array<{ id: string; label: string; code: string; input: string }> = [
  {
    id: 'ex-average',
    label: tr('Average'),
    input: '15\n18\n12.5\n0',
    code: `ΠΡΟΓΡΑΜΜΑ Μέσος_όρος
ΜΕΤΑΒΛΗΤΕΣ
  ΑΚΕΡΑΙΕΣ: πλήθος
  ΠΡΑΓΜΑΤΙΚΕΣ: βαθμός, άθροισμα
ΑΡΧΗ
  ! Διαβάζει βαθμούς μέχρι να δοθεί 0
  άθροισμα <- 0
  πλήθος <- 0
  ΔΙΑΒΑΣΕ βαθμός
  ΟΣΟ βαθμός <> 0 ΕΠΑΝΑΛΑΒΕ
    άθροισμα <- άθροισμα + βαθμός
    πλήθος <- πλήθος + 1
    ΔΙΑΒΑΣΕ βαθμός
  ΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ
  ΑΝ πλήθος > 0 ΤΟΤΕ
    ΓΡΑΨΕ 'Μέσος όρος:', άθροισμα / πλήθος
  ΑΛΛΙΩΣ
    ΓΡΑΨΕ 'Δεν δόθηκαν βαθμοί'
  ΤΕΛΟΣ_ΑΝ
ΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ`,
  },
  {
    id: 'ex-max',
    label: tr('Maximum of an array'),
    input: '7\n3\n9\n4\n6',
    code: `ΠΡΟΓΡΑΜΜΑ Μέγιστο
ΜΕΤΑΒΛΗΤΕΣ
  ΑΚΕΡΑΙΕΣ: Α[5], i, μέγιστο, θέση
ΑΡΧΗ
  ΓΙΑ i ΑΠΟ 1 ΜΕΧΡΙ 5
    ΔΙΑΒΑΣΕ Α[i]
  ΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ
  μέγιστο <- Α[1]
  θέση <- 1
  ΓΙΑ i ΑΠΟ 2 ΜΕΧΡΙ 5
    ΑΝ Α[i] > μέγιστο ΤΟΤΕ
      μέγιστο <- Α[i]
      θέση <- i
    ΤΕΛΟΣ_ΑΝ
  ΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ
  ΓΡΑΨΕ 'Το μέγιστο είναι', μέγιστο, 'στη θέση', θέση
ΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ`,
  },
  {
    id: 'ex-bubble',
    label: tr('Bubble sort'),
    input: '5\n2\n8\n1',
    code: `ΠΡΟΓΡΑΜΜΑ Φυσαλίδα
ΣΤΑΘΕΡΕΣ
  Ν = 4
ΜΕΤΑΒΛΗΤΕΣ
  ΑΚΕΡΑΙΕΣ: Α[4], i, j, βοηθ
ΑΡΧΗ
  ΓΙΑ i ΑΠΟ 1 ΜΕΧΡΙ Ν
    ΔΙΑΒΑΣΕ Α[i]
  ΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ
  ΓΙΑ i ΑΠΟ 2 ΜΕΧΡΙ Ν
    ΓΙΑ j ΑΠΟ Ν ΜΕΧΡΙ i ΜΕ_ΒΗΜΑ -1
      ΑΝ Α[j-1] > Α[j] ΤΟΤΕ
        βοηθ <- Α[j-1]
        Α[j-1] <- Α[j]
        Α[j] <- βοηθ
      ΤΕΛΟΣ_ΑΝ
    ΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ
  ΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ
  ΓΡΑΨΕ Α[1], Α[2], Α[3], Α[4]
ΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ`,
  },
  {
    id: 'ex-function',
    label: tr('Function and procedure'),
    input: '5',
    code: `ΠΡΟΓΡΑΜΜΑ Παραγοντικά
ΜΕΤΑΒΛΗΤΕΣ
  ΑΚΕΡΑΙΕΣ: ν, i
ΑΡΧΗ
  ΔΙΑΒΑΣΕ ν
  ΓΙΑ i ΑΠΟ 1 ΜΕΧΡΙ ν
    ΚΑΛΕΣΕ Εμφάνιση(i)
  ΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ
ΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ

ΔΙΑΔΙΚΑΣΙΑ Εμφάνιση(χ)
ΜΕΤΑΒΛΗΤΕΣ
  ΑΚΕΡΑΙΕΣ: χ
ΑΡΧΗ
  ΓΡΑΨΕ χ, '! =', Παραγοντικό(χ)
ΤΕΛΟΣ_ΔΙΑΔΙΚΑΣΙΑΣ

ΣΥΝΑΡΤΗΣΗ Παραγοντικό(χ): ΑΚΕΡΑΙΑ
ΜΕΤΑΒΛΗΤΕΣ
  ΑΚΕΡΑΙΕΣ: χ, κ, γινόμενο
ΑΡΧΗ
  γινόμενο <- 1
  ΓΙΑ κ ΑΠΟ 2 ΜΕΧΡΙ χ
    γινόμενο <- γινόμενο * κ
  ΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ
  Παραγοντικό <- γινόμενο
ΤΕΛΟΣ_ΣΥΝΑΡΤΗΣΗΣ`,
  },
];

const startOf = (id: string): { code: string; input: string } => {
  const t = glossaTask(id);
  if (t) return { code: t.starter, input: t.sample.input.join('\n') };
  return PROGRAMS.find((p) => p.id === id) ?? PROGRAMS[0];
};

const inputLines = (s: string) => s.split(/\r?\n/).filter((l, i, a) => l.trim() !== '' || i < a.length - 1);
const foldValue = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase().trim();
const sameValue = (typed: string, right: string) => {
  const n = Number(typed.trim().replace(',', '.'));
  return typed.trim() !== '' && right !== '' && Number.isFinite(n) && Number.isFinite(Number(right)) ? Math.abs(n - Number(right)) < 1e-9 : foldValue(typed) === foldValue(right);
};

const USE: Record<GlossaUse, () => string> = {
  select: () => 'ΕΠΙΛΕΞΕ', while: () => 'ΟΣΟ', until: () => 'ΜΕΧΡΙΣ_ΟΤΟΥ', for: () => 'ΓΙΑ',
  array: () => tr('an array'), function: () => tr('a function'), procedure: () => tr('a procedure'),
};

/** A name the way the program writes it: the interpreter knows ΒΑΘΜΟΣ, the student typed βαθμός. */
type Spell = (name: string) => string;
const speller = (code: string): Spell => {
  const own = new Map<string, string>();
  for (const m of code.matchAll(/[\p{L}_][\p{L}\p{N}_]*/gu)) if (!own.has(foldWord(m[0]))) own.set(foldWord(m[0]), m[0]);
  return (name) => name.replace(/^[^[]+/, (x) => own.get(x) ?? x);
};

function warningText(w: GlossaWarning, spell: Spell): string {
  const name = w.kind === 'io' ? w.name : spell(w.name);
  switch (w.kind) {
    case 'undeclared': return tr('{name} is not declared.', { name });
    case 'unused': return tr('{name} is declared but never used.', { name });
    case 'constant': return tr('{name} is a constant and cannot change.', { name });
    case 'io': return tr('A function cannot contain {name}: use a procedure.', { name });
    case 'stuck': return tr('Nothing inside the loop changes {name}, so the loop may never end.', { name });
    case 'counter': return tr('{name} counts the ΓΙΑ loop: changing it inside is a mistake.', { name });
    case 'integer': return tr('{name} is ΑΚΕΡΑΙΑ, but / gives a real number: use DIV or ΠΡΑΓΜΑΤΙΚΗ.', { name });
    case 'result': return tr('The function {name} never gives a value to its name.', { name });
  }
}

function problemText(p: NonNullable<GlossaMark['problem']>): string {
  switch (p.kind) {
    case 'syntax': case 'runtime': case 'endless': return p.message ?? tr('The program stopped.');
    case 'input': return tr('It asks for more values than the exercise gives.');
    case 'wrong': return tr('It wrote something other than what was asked.');
    case 'missing': return tr('It did not write everything that was asked.');
    case 'extra': return tr('It wrote more values than were asked.');
    case 'must': return tr('The answers are right, but the exercise asks you to use {what}.', { what: USE[p.use!]() });
    case 'mustNot': return tr('The answers are right, but the exercise asks you not to use {what}.', { what: USE[p.use!]() });
  }
}

const DONE = 'lumina-glossa-done';
const readDone = (): string[] => {
  try {
    const x: unknown = JSON.parse(localStorage.getItem(DONE) ?? '[]');
    return Array.isArray(x) ? x.filter((i): i is string => typeof i === 'string') : [];
  } catch {
    return [];
  }
};

/** What one command did, in a line. */
function told(e: GlossaEvent | undefined, output: string[], spell: Spell): string {
  if (!e) return tr('Nothing has run yet.');
  if (e.enter) return tr('{name} starts, with its own variables.', { name: e.unit });
  const parts = Object.entries(e.set).slice(0, 6).map(([k, x]) => `${spell(k)} ← ${x}`);
  if (e.test !== undefined) parts.push(`${tr('condition')}: ${e.test ? 'ΑΛΗΘΗΣ' : 'ΨΕΥΔΗΣ'}`);
  return parts.join(' · ') || (e.out && output[e.out - 1] !== undefined ? tr('Written so far: {n}', { n: e.out }) : '—');
}

/** The value table, to read or to fill in as on the exam paper. */
const ValueTable: React.FC<{ res: GlossaResult; names: string[]; until: number; spell: Spell; k: number }> = ({ res, names, until, spell, k }) => {
  const [own, setOwn] = useState(false);
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState(false);
  useEffect(() => { setTyped({}); setChecked(false); }, [res]);
  const rows = own ? res.trace.slice(0, 40) : res.trace.slice(0, until);
  const cells = rows.flatMap((r, i) => names.filter((n) => r.vars[n] !== undefined).map((n) => ({ key: `${i}:${n}`, right: r.vars[n] })));
  const good = cells.filter((x) => sameValue(typed[x.key] ?? '', x.right)).length;
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 px-3 py-2">
        <LabButton onClick={() => { setOwn(!own); setTyped({}); setChecked(false); }}>{own ? tr('Show the values') : tr('Fill the table in yourself')}</LabButton>
        {own && <LabButton primary onClick={() => setChecked(true)}>{tr('Check the table')}</LabButton>}
        {own && checked && <span role="status" data-table-mark className={`text-xs font-semibold ${good === cells.length ? 'text-emerald-700' : 'text-rose-700'}`}>{tr('{n} of {total} right', { n: good, total: cells.length })}</span>}
      </div>
      <div style={{ maxHeight: 288 * k }} className="overflow-auto">
        <table style={{ fontSize: 12 * k }} className="w-full text-center font-mono" data-glossa-table>
          <thead className="sticky top-0 bg-white text-slate-600"><tr><th className="px-2 py-1.5 font-medium">{tr('line')}</th>{names.map((n) => <th key={n} className="px-2 py-1.5 font-medium">{spell(n)}</th>)}</tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className={`border-t border-slate-100 ${!own && i === until - 1 && until < res.trace.length ? 'bg-amber-50' : ''}`}>
                <td className="px-2 py-1 text-slate-500">{r.line}</td>
                {names.map((n) => {
                  const key = `${i}:${n}`;
                  if (!own || r.vars[n] === undefined) return <td key={n} className="px-2 py-1 font-semibold text-slate-900">{r.vars[n] ?? ''}</td>;
                  const ok = sameValue(typed[key] ?? '', r.vars[n]);
                  return (
                    <td key={n} className="px-1 py-0.5">
                      <input
                        value={typed[key] ?? ''}
                        onChange={(e) => { setTyped({ ...typed, [key]: e.target.value.slice(0, 40) }); setChecked(false); }}
                        aria-label={tr('{name}, row {n}', { name: spell(n), n: i + 1 })}
                        aria-invalid={checked && !ok}
                        className={`h-7 w-16 rounded border px-1 text-center focus:outline-none focus:ring-2 focus:ring-indigo-500 ${checked ? (ok ? 'border-emerald-400 bg-emerald-50 text-emerald-900' : 'border-rose-400 bg-rose-50 text-rose-900') : 'border-slate-300 bg-white text-slate-900'}`}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {own && res.trace.length > 40 && <p className="px-3 py-1.5 text-xs text-slate-600">{tr('Only the first 40 rows are asked.')}</p>}
    </div>
  );
};

const TASK_IDS = GLOSSA_TASKS.map((t) => t.id);

export const GlossaLab: React.FC<LabProps> = (props) => {
  // `at` is how many commands have run; -1 when the program ran to its end.
  const { v, set, locked } = useLab(props, { task: 'ex-average', code: '', input: '', ran: false, at: -1, breaks: '' });
  const [tab, setTab] = useState<'out' | 'table'>('out');
  const [mark, setMark] = useState<GlossaMark | null>(null);
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState('');
  const [done, setDone] = useState(readDone);
  const [scroll, setScroll] = useState(0);
  const area = useRef<HTMLTextAreaElement>(null);
  const task = glossaTask(v.task);
  // Untouched text is empty in the settings: it is the exercise's own.
  const code = v.code || startOf(v.task).code;
  const input = v.input || startOf(v.task).input;
  const res = useMemo(() => (v.ran ? runGlossa(code, inputLines(input)) : null), [v.ran, code, input]);
  const warnings = useMemo(() => {
    if (!res && !mark) return [];
    try {
      return lintGlossa(parseGlossa(code));
    } catch {
      return [];
    }
  }, [code, res, mark]);
  const spell = useMemo(() => speller(code), [code]);
  const lines = code.split('\n').length;
  const breaks = useMemo(() => new Set(v.breaks.split(',').map(Number).filter((n) => n > 0)), [v.breaks]);
  const events = res?.events ?? [];
  const stepping = Boolean(res) && v.at >= 0 && v.at < events.length;
  const passed = stepping ? v.at : events.length;
  const next = stepping ? events[v.at].line : 0;
  const now = useMemo(() => stateAt(events, passed), [events, passed]);
  const names = useMemo(() => [...new Set((res?.trace ?? []).flatMap((r) => Object.keys(r.vars)))], [res]);
  const shown = stepping ? (v.at ? events[v.at - 1].out : 0) : res?.output.length ?? 0;
  const output = (res?.output ?? []).slice(0, shown);
  // Rows of the table that belong to the commands carried out so far.
  const rows = stepping ? events.slice(0, v.at).reduce((n, e) => n + (e.depth === 1 && !e.enter ? Object.keys(e.set).length : 0), 0) : res?.trace.length ?? 0;
  const bad = stepping ? undefined : res?.error?.line ?? (mark?.problem?.kind === 'syntax' ? mark.problem.line : undefined);

  const nextBreak = (list: GlossaEvent[], from: number) => {
    const i = list.findIndex((e, k) => k >= from && breaks.has(e.line));
    return i < 0 ? -1 : i;
  };
  const run = () => {
    const list = breaks.size ? runGlossa(code, inputLines(input)).events : [];
    setMark(null);
    set({ ran: true, at: nextBreak(list, 0) });
  };
  const step = () => {
    setMark(null);
    set({ ran: true, at: 0 });
  };
  const go = (n: number) => set({ at: n >= events.length ? -1 : Math.max(0, n) });
  const edit = (patch: { code?: string; input?: string }) => {
    set({ ...patch, ran: false, at: -1 });
    setMark(null);
    setTrouble('');
  };
  const choose = (id: string) => {
    set({ task: id, code: '', input: '', ran: false, at: -1, breaks: '' });
    setMark(null);
    setTrouble('');
  };
  const check = async () => {
    if (!task || busy) return;
    setBusy(true);
    setTrouble('');
    setMark(null);
    try {
      const r = await fetch('/api/lab/glossa/check', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ task: task.id, code }) });
      if (!r.ok) throw new Error();
      const m = (await r.json()) as GlossaMark;
      setMark(m);
      if (m.ok && !done.includes(task.id)) {
        const all = [...done, task.id];
        setDone(all);
        try {
          localStorage.setItem(DONE, JSON.stringify(all));
        } catch { /* Only a convenience. */ }
      }
    } catch {
      setTrouble(tr('Couldn’t check the program. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  // The line that runs next stays in view.
  useEffect(() => {
    const el = area.current;
    if (!el || !next) return;
    const y = (next - 1) * 20;
    if (y < el.scrollTop || y > el.scrollTop + el.clientHeight - 40) el.scrollTop = Math.max(0, y - el.clientHeight / 2);
  }, [next]);

  const toggle = (n: number) => {
    const s = new Set(breaks);
    if (!s.delete(n)) s.add(n);
    set({ breaks: [...s].sort((a, b) => a - b).join(',') });
  };
  const more = !stepping || nextBreak(events, v.at + 1) >= 0;
  // On a large screen, and full size, the program is read from the back of the room.
  const stage = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(1);
  useEffect(() => {
    const el = stage.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const seen = new ResizeObserver(() => setK(Math.max(1, Math.min(1.9, Math.round(el.clientWidth / 28) / 20))));
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  const letters = { fontSize: 12 * k, lineHeight: `${20 * k}px`, fontVariantLigatures: 'none' as const };
  const small = '[@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:min-w-[44px] inline-flex h-8 min-w-[34px] items-center justify-center rounded-lg border border-slate-200 bg-white px-2 text-slate-700 hover:bg-slate-50 disabled:opacity-40';

  return (
    <LabFrame
      locked={locked}
      stage={
        <div ref={stage} className="space-y-2.5">
          {task && (
            <section className="rounded-xl border border-indigo-200 bg-indigo-50/60 px-3 py-2.5" data-glossa-task={task.id}>
              <h3 className="text-sm font-semibold text-slate-900">{task.title[lang]}</h3>
              <p className="mt-1 text-[13px] leading-relaxed text-slate-800">{task.text[lang]}</p>
              <p className="mt-1.5 text-xs text-slate-700">{tr('Example: it reads')} <code className="font-semibold">{task.sample.input.join(', ')}</code> {tr('and writes')} <code className="font-semibold">{task.sample.output.join(', ')}</code></p>
            </section>
          )}
          <div className={`flex overflow-hidden rounded-xl border bg-white ${bad ? 'border-rose-300' : 'border-slate-200'}`}>
            <div style={{ ...letters, maxHeight: 360 * k }} className="flex-shrink-0 select-none overflow-hidden bg-slate-50 text-right font-mono text-slate-500">
              <div style={{ transform: `translateY(${-scroll}px)` }} className="py-2.5">
                {Array.from({ length: lines }, (_, i) => (
                  <button
                    key={i}
                    type="button"
                    disabled={locked}
                    aria-pressed={breaks.has(i + 1)}
                    aria-label={tr('Stop at line {n}', { n: i + 1 })}
                    title={tr('Stop here')}
                    onClick={() => toggle(i + 1)}
                    style={{ height: 20 * k }}
                    className={`flex w-full items-center justify-end gap-1 pl-1.5 pr-2 hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500 ${bad === i + 1 ? 'bg-rose-100 font-bold text-rose-700' : next === i + 1 ? 'bg-amber-200 font-bold text-slate-900' : ''}`}
                  >
                    <span aria-hidden className={`h-2 w-2 rounded-full ${breaks.has(i + 1) ? 'bg-rose-600' : ''}`} />
                    {i + 1}
                  </button>
                ))}
              </div>
            </div>
            <div className="relative min-w-0 flex-1 overflow-hidden">
              {next > 0 && <div aria-hidden className="pointer-events-none absolute inset-x-0 bg-amber-100" style={{ height: 20 * k, top: 10 + (next - 1) * 20 * k - scroll }} />}
              <textarea
                ref={area}
                value={code}
                readOnly={locked}
                onChange={(e) => edit({ code: e.target.value.slice(0, 5000) || ' ' })}
                onScroll={(e) => setScroll(e.currentTarget.scrollTop)}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                    e.preventDefault();
                    if (!locked) run();
                  }
                }}
                spellCheck={false}
                wrap="off"
                rows={Math.min(17, Math.max(8, lines))}
                aria-label={tr('Program in ΓΛΩΣΣΑ')}
                style={letters}
                className="relative block w-full resize-none bg-transparent py-2.5 pl-3 pr-2 font-mono text-slate-900 focus:outline-none"
              />
            </div>
          </div>
          {res && events.length > 0 && (
            <div className="rounded-xl border border-slate-200 px-2.5 py-2" data-glossa-steps>
              <fieldset disabled={locked} className="flex flex-wrap items-center gap-1.5">
                <Press type="button" className={small} aria-label={tr('To the start')} disabled={v.at === 0} onClick={() => go(0)}><SkipBack className="h-3.5 w-3.5" /></Press>
                <Press type="button" className={small} aria-label={tr('One command back')} disabled={v.at === 0} onClick={() => go((stepping ? v.at : events.length) - 1)}><ChevronLeft className="h-4 w-4" /></Press>
                <Press type="button" className={small} aria-label={tr('Next command')} disabled={!stepping} onClick={() => go(v.at + 1)}><ChevronRight className="h-4 w-4" /></Press>
                <Press type="button" className={small} aria-label={tr('To the end')} disabled={!stepping} onClick={() => set({ at: -1 })}><SkipForward className="h-3.5 w-3.5" /></Press>
                {breaks.size > 0 && <Press type="button" className={`${small} px-2.5 text-xs font-semibold`} disabled={!stepping} onClick={() => set({ at: nextBreak(events, v.at + 1) })}>{more ? tr('To the next stop') : tr('To the end')}</Press>}
                <span className="ml-1 text-xs tabular-nums text-slate-600">{stepping ? tr('{n} of {total} commands done', { n: v.at, total: events.length }) : tr('The program has finished.')}</span>
              </fieldset>
              {stepping && <p style={{ fontSize: 12 * k }} className="mt-1.5 text-slate-800" data-glossa-told>{tr('Last command:')} <b className="font-mono">{told(events[v.at - 1], res.output, spell)}</b></p>}
              {stepping && (
                <dl className="mt-1.5 flex flex-wrap gap-1.5" data-glossa-vars>
                  {now.unit && now.unit !== events[0].unit && <div className="rounded-md bg-violet-100 px-2 py-0.5 text-xs font-semibold text-violet-900">{now.unit}</div>}
                  {now.vars.slice(0, 40).map(([name, x]) => (
                    <div key={name} style={{ fontSize: 12 * k }} className={`flex gap-1.5 rounded-md px-2 py-0.5 font-mono ${now.changed.has(name) ? 'bg-amber-200 text-slate-900' : 'bg-slate-100 text-slate-800'}`}><dt>{spell(name)}</dt><dd className="font-semibold">{x}</dd></div>
                  ))}
                </dl>
              )}
            </div>
          )}
          {res?.error && !stepping && <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800"><b>{tr('Line {n}:', { n: res.error.line })}</b> {res.error.message}</p>}
          {res?.needsInput && !stepping && <p role="alert" className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">{tr('The program wants another value: add a line to the values it reads.')}</p>}
          {trouble && <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800">{trouble}</p>}
          {mark && (
            <section role="status" data-glossa-mark={mark.ok ? 'right' : 'wrong'} className={`rounded-xl px-3 py-2.5 text-sm ${mark.ok ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900'}`}>
              <p className="font-semibold">{mark.ok ? tr('Right: it passed all {n} tests.', { n: mark.total }) : mark.cases.length ? tr('Not yet: it passed {n} of {total} tests.', { n: mark.passed, total: mark.total }) : tr('The program cannot run yet.')}</p>
              {mark.problem && (
                <div className="mt-1 space-y-1">
                  <p>{mark.problem.line ? <b>{tr('Line {n}:', { n: mark.problem.line })} </b> : null}{problemText(mark.problem)}{mark.problem.unread ? ` ${tn(mark.problem.unread, '{n} value was never read.', '{n} values were never read.')}` : ''}</p>
                  {mark.problem.expected && <p className="text-xs">{tr('It wrote:')} <code className="font-semibold">{mark.problem.wrote?.join(', ') || '—'}</code> · {tr('Asked:')} <code className="font-semibold">{mark.problem.expected.join(', ')}</code></p>}
                  {mark.problem.note && !mark.problem.expected && <p className="text-xs">{tr('Try it yourself with: {what}.', { what: mark.problem.note[lang] })}</p>}
                </div>
              )}
              {mark.cases.length > 0 && (
                <ul className="mt-2 flex flex-wrap gap-1">
                  {mark.cases.map((x, i) => <li key={i} className={`rounded-md border px-1.5 py-0.5 text-[11px] ${x.ok ? 'border-emerald-300 bg-white text-emerald-800' : 'border-rose-300 bg-white font-semibold text-rose-800'}`}><span aria-label={x.ok ? tr('right') : tr('wrong')}>{x.ok ? '✓' : '✗'}</span> {x.note[lang]}</li>)}
                </ul>
              )}
            </section>
          )}
          {warnings.length > 0 && !mark?.ok && (
            <ul data-glossa-warnings className="space-y-0.5 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-950">
              {warnings.map((w, i) => <li key={i}><b>{tr('Line {n}:', { n: w.line })}</b> {warningText(w, spell)}</li>)}
            </ul>
          )}
          {res && (
            <div className="rounded-xl border border-slate-200">
              <div className="flex gap-1 border-b border-slate-200 p-1.5" role="tablist">
                {(['out', 'table'] as const).map((x) => (
                  <Press key={x} type="button" role="tab" aria-selected={tab === x} onClick={() => setTab(x)} className={`h-8 rounded-lg px-3 text-xs font-semibold ${tab === x ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:text-slate-900'}`}>{x === 'out' ? tr('Output') : tr('Value table')}</Press>
                ))}
              </div>
              {tab === 'out'
                ? <pre style={{ fontSize: 13 * k, maxHeight: 192 * k }} className="min-h-[52px] overflow-auto whitespace-pre-wrap px-3 py-2.5 font-mono text-slate-900" data-glossa-output>{output.join('\n') || (stepping || res.error || res.needsInput ? '' : tr('The program wrote nothing.'))}</pre>
                : <ValueTable res={res} names={names} until={rows} spell={spell} k={k} />}
            </div>
          )}
        </div>
      }
      controls={
        <>
          <Pick
            label={tr('Program')}
            value={v.task}
            groups={[
              // One that came from the board has a name of its own.
              ...(v.task === 'own' ? [{ options: [{ id: 'own', label: tr('Program of the board') }] }] : []),
              { label: tr('Examples'), options: PROGRAMS.map((p) => ({ id: p.id, label: p.label })) },
              ...GLOSSA_TOPICS.map((g) => ({ label: `${tr('Exercises')} · ${g[lang]}`, options: GLOSSA_TASKS.filter((t) => t.topic === g.id).map((t) => ({ id: t.id, label: `${t.title[lang]}${done.includes(t.id) ? ' ✓' : ''}` })) })),
            ]}
            onChange={choose}
          />
          <div className="flex gap-1.5">
            <LabButton primary className="flex-1" title="Ctrl+Enter" onClick={run}><Play className="h-3.5 w-3.5" />{tr('Run the program')}</LabButton>
          </div>
          <LabButton className="w-full" onClick={step}>{tr('Step by step')}</LabButton>
          {task && <LabButton className="w-full" disabled={busy} onClick={() => void check()}><CheckCheck className="h-3.5 w-3.5" />{busy ? tr('Checking…') : tr('Check my program')}</LabButton>}
          <label className="block text-xs font-medium text-slate-700">
            {tr('Values it reads (ΔΙΑΒΑΣΕ), one on each line')}
            <textarea value={input} readOnly={locked} onChange={(e) => edit({ input: e.target.value.slice(0, 1500) || ' ' })} rows={5} spellCheck={false} className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-[12px] text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
          </label>
          {task && <p className="text-[11px] text-slate-600" data-glossa-done>{tr('Exercises solved: {n} of {total}', { n: done.filter((d) => TASK_IDS.includes(d)).length, total: TASK_IDS.length })}</p>}
        </>
      }
      readouts={res && !res.error && !stepping ? <Read k={tr('Commands run')}>{res.steps}</Read> : undefined}
      note={tr('Press a line’s number to stop there. Keywords can be written with or without accents, in capitals or not. ! starts a comment.')}
    />
  );
};
