import React, { Suspense, lazy, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, ChevronRight, CircleHelp, Crosshair, List, Loader2, PenLine, Send, X, ZoomIn, ZoomOut } from 'lucide-react';
import { latexToUnicode } from '@shared/latexUnicode';
import { STUDY_EXERCISES, startStudy, studySolution, studyText, type Grade } from '@shared/lab/studyBank';
import { asTyped } from '@shared/math/asTyped';
import { STUDY_START, askOf, isTask, lettersOf, type Missing, type StudySettings, type StudyTask } from '@shared/math/ask';
import { writeLetters } from '@shared/math/letters';
import { methodOf } from '@shared/math/method';
import { SHAPE, checkTry, sayTry, type Try, type TryVerdict } from '@shared/math/tries';
import { graphOf, solveMaths, type Answer, type Block, type Table } from '@shared/math/study';
import { getLang, t as tr } from '../../i18n';
import { latexToHtml, richTextToHtml } from '../../utils/latex';
import { request } from '../exam/examApi';
import PasteExercise from './PasteExercise';
import { Bench, C, Check, Choice, LabButton, LabFrame, Plot, Read, Slider, Stage, TextField, num, plotPad, useLab, type LabProps, type PlotDot, type PlotLine } from './kit';

const LabChapters = lazy(() => import('../books/LabChapters'));
const W = 640, H = 400;
const lang = getLang() === 'el' ? 'el' : 'en';
const size = (n: number) => ({ fontSize: `calc(${n}px * var(--lab-text, 1))` });
/** The names Greek books use. */
const greek = (s: string) => (lang === 'el' ? s.replace(/\\(sin|cos|tan)(?![a-z])/g, (_m, f: string) => `\\operatorname{${{ sin: 'ημ', cos: 'συν', tan: 'εφ' }[f]}}`) : s);

/** Text on the board has no small f to put under a C. */
const plainNames = (s: string) => s.replace(/C_\{?([fg])\}?/g, 'C$1');

/** A formula. What stands between the tags is the same in plain letters, for Lumina and the measurements. */
const Tex: React.FC<{ tex: string; children?: string }> = ({ tex }) => <span dangerouslySetInnerHTML={{ __html: latexToHtml(greek(tex)) }} />;
const Line: React.FC<{ text: string }> = ({ text }) => <p className="overflow-x-auto overflow-y-hidden py-0.5" dangerouslySetInnerHTML={{ __html: richTextToHtml(greek(text)) }} />;

/** ↗ ↘, bent the way the curve bends. */
const Bend: React.FC<{ kind: string }> = ({ kind }) => {
  const up = kind.startsWith('up'), cup = kind.endsWith('cup'), cap = kind.endsWith('cap');
  const [a, b] = up ? [22, 5] : [5, 22];
  const c = cup ? 24 : cap ? 3 : (a + b) / 2;
  const cx = cup ? (up ? 26 : 14) : cap ? (up ? 14 : 26) : 20;
  const name = `${up ? tr('increasing') : tr('decreasing')}${cup ? `, ${tr('convex')}` : cap ? `, ${tr('concave')}` : ''}`;
  const id = up ? 'up' : 'down';
  return (
    <svg viewBox="0 0 40 28" className="mx-auto h-7 w-10" role="img" aria-label={name}>
      <title>{name}</title>
      <defs><marker id={`solver-${id}`} markerWidth="6" markerHeight="6" refX="4.5" refY="3" orient="auto"><path d="M0 0L6 3L0 6Z" fill={up ? C.green : C.rose} /></marker></defs>
      <path d={`M3 ${a}Q${cx} ${c} 35 ${b}`} fill="none" stroke={up ? C.green : C.rose} strokeWidth={2.2} markerEnd={`url(#solver-${id})`} />
    </svg>
  );
};

const Variation: React.FC<{ table: Table; hidden: boolean }> = ({ table, hidden }) => (
  <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white" data-solver-table>
    <table className="w-full border-collapse text-center text-slate-900" style={size(13)}>
      <thead>
        <tr className="border-b border-slate-300 bg-slate-50">
          <th scope="col" className="sticky left-0 border-r border-slate-300 bg-slate-50 px-2.5 py-1.5"><Tex tex="x" /></th>
          {table.points.flatMap((p, i) => [
            <th key={`p${i}`} scope="col" className="whitespace-nowrap px-1 py-1.5 font-medium"><Tex tex={p} /></th>,
            ...(i < table.points.length - 1 ? [<th key={`g${i}`} className="min-w-[34px]"><span className="sr-only">{tr('between')}</span></th>] : []),
          ])}
        </tr>
      </thead>
      <tbody>
        {table.rows.map((r) => (
          <tr key={r.name} className="border-b border-slate-200 last:border-b-0">
            <th scope="row" className="sticky left-0 whitespace-nowrap border-r border-slate-300 bg-white px-2.5 py-1.5 font-medium"><Tex tex={r.name} /></th>
            {table.points.flatMap((_, i) => {
              const at = r.at[i], mid = r.between[i];
              return [
                <td key={`p${i}`} className="whitespace-nowrap px-1 py-1.5">{hidden ? (at ? '?' : '') : at === '||' ? <span className="font-semibold text-slate-500" aria-label={tr('not defined')}>‖</span> : at ? <Tex tex={at} /> : null}</td>,
                ...(mid === undefined ? [] : [
                  <td key={`g${i}`} className={mid === 'gap' ? 'bg-[repeating-linear-gradient(135deg,#e2e8f0_0_4px,transparent_4px_8px)]' : ''}>
                    {mid === 'gap' ? <span className="sr-only">{tr('not defined')}</span> : hidden ? '?' : mid === '+' || mid === '-' ? <span className={`font-bold ${mid === '+' ? 'text-emerald-700' : 'text-rose-700'}`} style={size(16)}>{mid === '+' ? '+' : '−'}</span> : <Bend kind={mid} />}
                  </td>,
                ]),
              ];
            })}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

/** One question of a step, answered in the reader's own words. The answer stays here. */
const Ask: React.FC<{ t: Try; letters: Record<string, number>; onRight: () => void }> = ({ t, letters, onRight }) => {
  const [text, setText] = useState('');
  const [said, setSaid] = useState<TryVerdict | null>(null);
  const right = said === 'right';
  const check = (value: string) => { const r = checkTry(t.want, value, letters); setSaid(r); if (r === 'right') onRight(); };
  return (
    <form data-try={said ?? ''} className="space-y-1.5" onSubmit={(e) => { e.preventDefault(); if (!right) check(text); }}>
      <Line text={t.q} />
      {t.want.kind === 'choice' ? (
        <div className="flex flex-wrap gap-1.5">{t.want.options.map((o, i) => <LabButton key={o} quiet disabled={right} onClick={() => check(String(i))}>{o}</LabButton>)}</div>
      ) : (
        <div className="flex gap-1.5">
          <input aria-label={tr('Your answer')} value={text} disabled={right} maxLength={160} spellCheck={false} autoCapitalize="off" placeholder={tr('e.g. {x}', { x: SHAPE[t.want.kind] })} onChange={(e) => { setText(e.target.value); setSaid(null); }} className="h-9 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-50" />
          <LabButton type="submit" disabled={right || !text.trim()}>{tr('Check')}</LabButton>
        </div>
      )}
      <p role="status" className={`font-medium ${right ? 'text-emerald-800' : 'text-amber-900'}`}>{said && (right ? tr('Right.') : sayTry(said, lang))}</p>
    </form>
  );
};

/** The method in the school book's words, and a question to Lumina about this step. */
const Guide: React.FC<{ block: Block; settings: StudySettings; step: number; trying: boolean }> = ({ block, settings, step, trying }) => {
  const m = methodOf(block.id), k = lang === 'el' ? 0 : 1;
  const [ask, setAsk] = useState('');
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState('');
  const [error, setError] = useState('');
  const leaving = useRef(new AbortController());
  useEffect(() => { const mine = (leaving.current = new AbortController()); return () => mine.abort(); }, []);
  const send = async () => {
    const { signal } = leaving.current;
    setBusy(true); setError(''); setReply('');
    const r = await request<{ reply: string }>('/api/lab/method', { settings, step, ask, trying, lang }, {}, 'POST', signal);
    if (signal.aborted) return;
    setBusy(false);
    if (r.ok) setReply(r.value.reply); else setError(r.error);
  };
  return (
    <div data-solver-guide className="mt-2 space-y-2 rounded-lg bg-indigo-50/70 px-3 py-2.5 text-slate-800">
      {m && (
        <>
          <Line text={m.why[k]} />
          <ul className="list-disc space-y-0.5 pl-4">{m.do.map((d) => <li key={d[1]}><Line text={d[k]} /></li>)}</ul>
          {m.write && <div><strong className="font-semibold">{tr('What to write')}</strong><Line text={m.write[k]} /></div>}
          <div><strong className="font-semibold">{tr('Common mistake')}</strong><Line text={m.slip[k]} /></div>
        </>
      )}
      <form className="flex gap-1.5" onSubmit={(e) => { e.preventDefault(); if (!busy && ask.trim()) void send(); }}>
        <input aria-label={tr('Ask Lumina about this step')} placeholder={tr('Ask Lumina about this step')} value={ask} maxLength={300} onChange={(e) => setAsk(e.target.value)} className="h-9 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
        <LabButton type="submit" aria-label={tr('Ask')} disabled={busy || !ask.trim()}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}</LabButton>
      </form>
      {error && <p role="alert" className="text-rose-800">{error}</p>}
      {reply && <div role="status" data-solver-reply><Line text={reply} /><p className="mt-1 text-xs text-slate-600">{tr('Written by an AI. The steps above are worked out by the app.')}</p></div>}
    </div>
  );
};

interface StepsProps {
  blocks: Block[]; open: number; hidden: boolean;
  /** You first: which steps have been answered, here in this browser. */
  mine: boolean; done: (i: number) => boolean; onDone: (i: number) => void;
  guide: number; onGuide: (i: number) => void;
  settings: StudySettings; letters: Record<string, number>;
  write?: (title: string, lines: string[]) => void;
}
const Steps: React.FC<StepsProps> = ({ blocks, open, hidden, mine, done, onDone, guide, onGuide, settings, letters, write }) => (
  <ol className="space-y-2" data-solver-steps>
    {blocks.slice(0, open || blocks.length).map((b, i) => (
      <Step key={`${b.id}${i}`} {...{ b, i, hidden, settings, letters }} asked={mine && !done(i)} onDone={() => onDone(i)} guide={guide === i} onGuide={() => onGuide(guide === i ? -1 : i)} write={write} />
    ))}
  </ol>
);

const small = 'inline-flex min-h-[30px] items-center gap-1 rounded-md px-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500';
const Step: React.FC<{ b: Block; i: number; hidden: boolean; asked: boolean; onDone: () => void; guide: boolean; onGuide: () => void } & Pick<StepsProps, 'settings' | 'letters' | 'write'>> = ({ b, i, hidden, asked, onDone, guide, onGuide, settings, letters, write }) => {
  const right = useRef(new Set<number>());
  const [wrote, setWrote] = useState(false);
  return (
    <li data-solver-block={b.id} data-ok={b.ok} data-asked={asked || undefined} className={`rounded-xl border px-3 py-2 ${b.ok ? 'border-slate-200 bg-white' : 'border-amber-300 bg-amber-50'}`} style={size(13)}>
      <div className="flex flex-wrap items-center gap-x-2">
        <h4 className="flex min-w-[55%] flex-1 items-center gap-1.5 font-semibold text-slate-900">
          <span className="text-indigo-700">{i + 1}.</span>{b.title}
          {!b.ok && <CircleHelp className="h-3.5 w-3.5 text-amber-700" aria-hidden />}
        </h4>
        {methodOf(b.id) && <button type="button" aria-expanded={guide} onClick={onGuide} className={small}><BookOpen className="h-3.5 w-3.5" />{tr('Method')}</button>}
        {write && !asked && !hidden && <button type="button" disabled={wrote} onClick={() => { write(`${i + 1}. ${b.title}`, b.lines.map(greek).map(plainNames)); setWrote(true); }} className={`${small} disabled:text-slate-600`}><PenLine className="h-3.5 w-3.5" />{wrote ? tr('On the board') : tr('Write on the board')}</button>}
      </div>
      <div className="mt-0.5 leading-relaxed text-slate-700">
        {asked ? (
          <div className="space-y-2.5">
            {b.tries!.map((t, k) => <Ask key={k} t={t} letters={letters} onRight={() => { right.current.add(k); if (right.current.size === b.tries!.length) onDone(); }} />)}
            <LabButton quiet onClick={onDone}>{tr('Show me the step')}</LabButton>
          </div>
        ) : hidden ? '?' : b.lines.map((l, k) => <Line key={k} text={l} />)}
      </div>
      {guide && <Guide block={b} settings={settings} step={i} trying={asked} />}
    </li>
  );
};

const KEYS = (lang === 'el'
  ? [['x²', '^2|'], ['√', 'sqrt(|)'], ['α/β', '(|)/()'], ['eˣ', 'e^(|)'], ['ln', 'ln(|)'], ['ημ', 'ημ(|)'], ['συν', 'συν(|)'], ['εφ', 'εφ(|)'], ['π', 'π|'], ['κ', 'κ|'], ['λ', 'λ|']]
  : [['x²', '^2|'], ['√', 'sqrt(|)'], ['a/b', '(|)/()'], ['eˣ', 'e^(|)'], ['ln', 'ln(|)'], ['sin', 'sin(|)'], ['cos', 'cos(|)'], ['tan', 'tan(|)'], ['π', 'π|'], ['k', 'k|'], ['m', 'm|']]);
const NAMES: Record<string, () => string> = { 'x²': () => tr('squared'), '√': () => tr('square root'), 'α/β': () => tr('fraction'), 'a/b': () => tr('fraction'), 'eˣ': () => tr('e to a power') };
const keys = () => KEYS.map(([show, put]) => ({ show, put, name: NAMES[show]?.() ?? show }));

/** The exercises of the studio, by class. Their words follow the settings, so any of them can be changed afterwards. */
const Exercises: React.FC<{ onPick: (v: StudySettings) => void; books: boolean }> = ({ onPick, books }) => {
  const [grade, setGrade] = useState<Grade>('C');
  return (
    <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-2" data-study-exercises>
      <Choice<Grade> label={tr('Class')} value={grade} onChange={setGrade} options={[{ id: 'A', label: lang === 'el' ? 'Α΄ Λυκείου' : 'Year 1 (Α΄)' }, { id: 'B', label: lang === 'el' ? 'Β΄ Λυκείου' : 'Year 2 (Β΄)' }, { id: 'C', label: lang === 'el' ? 'Γ΄ Λυκείου' : 'Year 3 (Γ΄)' }]} />
      <ol className="max-h-64 divide-y divide-slate-200 overflow-y-auto">
        {STUDY_EXERCISES.filter((e) => e.grade === grade).map((e) => (
          <li key={e.id}>
            <button type="button" data-study={e.id} onClick={() => onPick(startStudy(e))} className="block w-full px-2 py-1.5 text-left leading-relaxed text-slate-800 hover:bg-indigo-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500" style={size(13)}>
              {studyText(startStudy(e), lang).map((l) => <Line key={l} text={l} />)}
            </button>
          </li>
        ))}
      </ol>
      <PasteExercise lab="maths-studio" onUse={(p) => 'settings' in p && onPick(p.settings)} />
      {books && <Suspense fallback={null}><LabChapters lab="maths-studio" inside /></Suspense>}
    </div>
  );
};

const NEEDS: Record<Missing, () => string> = {
  formula: () => tr('Write a formula to begin.'),
  limit: () => tr('Where does x go?'),
  slope: () => tr('Give the slope.'),
  point: () => tr('Give the point.'),
  contact: () => tr('Give the point of contact x₀.'),
};

const NONE: Answer = { ok: false, f: '', blocks: [], dots: [], guides: [], curves: [], window: { x: [-5, 5], y: [-4, 4] } };

export const SolverLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, STUDY_START);
  const { hidden, onUse } = React.useContext(Bench);
  // The table and the steps are results too: they can be hidden.
  useEffect(() => onUse?.('readings'), [onUse]);
  const mode: StudyTask = isTask(v.mode) ? v.mode : 'study';
  const letters = lettersOf(v);
  const key = useDeferredValue(JSON.stringify({ ...v, step: false, open: 1, mine: false, task: false, guide: '', trace: false, tx: 1, zoom: 0 }));
  const { answer, missing } = useMemo(() => {
    const ask = askOf(JSON.parse(key) as StudySettings);
    return typeof ask === 'string' ? { answer: NONE, missing: NEEDS[ask]() } : { answer: solveMaths(ask, lang), missing: '' };
  }, [key]);

  const [listed, setListed] = useState(false);
  const task = v.task ? studyText(v, lang, answer) : [];
  const write = props.klass?.write;

  const colours = [C.indigo, C.amber];
  const lines: PlotLine[] = answer.curves.flatMap((src, i) => { const f = graphOf(src); return f ? [{ f, color: colours[i], width: 3, ...(answer.curves.length > 1 ? { label: i ? 'g' : 'f' } : {}) }] : []; });
  const open = v.step || v.mine ? Math.max(1, Math.min(v.open, answer.blocks.length)) : 0;
  // What was answered here, for this exercise only. A class goes on when the teacher does.
  const [did, setDid] = useState<{ key: string; steps: number[] }>({ key: '', steps: [] });
  const done = (i: number) => i < open - 1 || !answer.blocks[i]?.tries?.length || (did.key === key && did.steps.includes(i));
  const all = (!open || open >= answer.blocks.length) && (!v.mine || done(answer.blocks.length - 1));
  const [ownGuide, setOwnGuide] = useState<string | null>(null);
  const guide = locked ? ownGuide ?? v.guide : v.guide;
  const guideId = (i: number) => (i < 0 ? '' : `${answer.blocks[i]?.id}${i}`);
  // The picture gives the answer away, so its marks wait for the last step.
  const marked = all && !hidden;
  if (marked) for (const g of answer.guides) if (g.kind === 'line') lines.push({ f: (x) => g.m * x + g.b, color: g.what === 'tangent' ? C.rose : C.soft, dash: g.what === 'asymptote', width: g.what === 'tangent' ? 2.4 : 1.6 });
  const NAME: Record<string, [string, string]> = { max: [tr('max.'), C.green], min: [tr('min.'), C.green], turn: [tr('inflection'), C.amber], zero: ['', C.rose], touch: ['', C.rose] };
  const dots: PlotDot[] = marked ? answer.dots.map((d) => ({ x: d.x, y: d.y, color: NAME[d.kind][1], label: NAME[d.kind][0] })) : [];
  const fills = useMemo(() => {
    const [a, b] = answer.curves.map(graphOf);
    if (!answer.fill || !a) return [];
    const { from, to } = answer.fill, n = 160, xs = Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
    const pts = (f: ((x: number) => number) | null | undefined) => xs.map((x) => [x, f ? f(x) : 0] as [number, number]).filter((p) => Number.isFinite(p[1]));
    return [{ pts: [...pts(a), ...pts(b).reverse()], color: C.indigo }];
  }, [answer]);
  const marks = marked ? answer.guides.flatMap((g) => (g.kind === 'x' ? [{ x: g.x, color: C.soft }] : [])) : [];
  const change = (patch: Partial<typeof v>) => set({ ...patch, open: 1, guide: '' });

  // Closer and further away: around the point on the curve, when there is one.
  const main = lines[0]?.f;
  const at = (x: number) => { const y = main?.(x) ?? NaN; return Number.isFinite(y) ? y : NaN; };
  const [wx, wy] = [answer.window.x, answer.window.y];
  const tx = Math.min(wx[1], Math.max(wx[0], v.tx)), ty = at(tx), tm = (at(tx + 1e-5) - at(tx - 1e-5)) / 2e-5;
  const onCurve = v.trace && Number.isFinite(ty);
  const scale = 0.6 ** v.zoom;
  const around = ([a, b]: [number, number], c: number): [number, number] => (v.zoom ? [c - ((b - a) / 2) * scale, c + ((b - a) / 2) * scale] : [a, b]);
  const viewX = around(wx, onCurve ? tx : (wx[0] + wx[1]) / 2), viewY = around(wy, onCurve ? ty : (wy[0] + wy[1]) / 2);
  if (onCurve) {
    if (Number.isFinite(tm)) lines.push({ f: (x) => ty + tm * (x - tx), color: C.green, width: 2 });
    dots.push({ x: tx, y: ty, color: C.green, label: 'M' });
  }
  const move = (px: number, k: number) => {
    const { l, r } = plotPad(k);
    const x = viewX[0] + ((px - l) / (W - l - r)) * (viewX[1] - viewX[0]), grain = 10 ** Math.floor(Math.log10((viewX[1] - viewX[0]) / 100));
    set({ trace: true, tx: Number(Math.min(wx[1], Math.max(wx[0], Math.round(x / grain) * grain)).toFixed(4)) });
  };

  return (
    <LabFrame
      locked={locked}
      stage={
        <>
          {task.length > 0 && (
            <section aria-label={tr('Exercise')} className="space-y-1.5 rounded-xl border border-indigo-200 bg-indigo-50/60 px-3 py-2 leading-relaxed text-slate-900" style={size(14)} data-study-task>
              {task.map((l) => <Line key={l} text={l} />)}
              <div className="flex flex-wrap gap-1.5">
                {write && <LabButton onClick={() => write(tr('Exercise'), task.map(greek).map(plainNames))}><PenLine className="h-4 w-4" />{tr('Write it on the board')}</LabButton>}
                {write && all && !hidden && <LabButton onClick={() => write(tr('Full solution'), studySolution(answer).map(greek).map(plainNames))}><PenLine className="h-4 w-4" />{tr('Write the whole solution')}</LabButton>}
                {!locked && <LabButton onClick={() => set({ task: false, mine: false })}><X className="h-4 w-4" />{tr('Close the exercise')}</LabButton>}
              </div>
            </section>
          )}
          {answer.f && <div className="overflow-x-auto px-1 text-slate-900" style={size(16)} data-solver-f><Tex tex={`f(x) = ${(!Object.keys(letters).length && asTyped(v.f)) || answer.f}`} /></div>}
          <Stage w={W} h={H} label={tr('Graph of the function with what was found')} onPointer={locked || !main || v.zoom ? undefined : (px, _y, k) => move(px, k)}>
            <Plot size={[W, H - 4]} x={viewX} y={viewY} xLabel="x" yLabel="y" lines={lines} dots={dots} fills={marked ? fills : []} marks={marks} />
          </Stage>
          {main && (
            <div className="flex flex-wrap items-center gap-1.5">
              <LabButton disabled={locked} aria-pressed={onCurve} onClick={() => set({ trace: !v.trace, ...(v.trace ? {} : { tx: Number.isFinite(at(tx)) ? tx : answer.window.x[1] / 2 }) })}><Crosshair className="h-4 w-4" />{tr('Point on the curve')}</LabButton>
              <LabButton disabled={locked || v.zoom >= 6} aria-label={tr('Zoom in')} onClick={() => set({ zoom: v.zoom + 1 })}><ZoomIn className="h-4 w-4" /></LabButton>
              <LabButton disabled={locked || v.zoom <= -4} aria-label={tr('Zoom out')} onClick={() => set({ zoom: v.zoom - 1 })}><ZoomOut className="h-4 w-4" /></LabButton>
              {onCurve && <output data-solver-point className="font-mono text-slate-800" style={size(12)}>{`M(${num(tx, 3)}${lang === 'el' ? ';' : ','} ${num(ty, 3)})${Number.isFinite(tm) ? `  f′ = ${num(tm, 3)}` : ''}`}</output>}
            </div>
          )}
          {(answer.trouble || missing) && <p role="status" data-solver-trouble className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-slate-800" style={size(13)}>{answer.trouble || missing}</p>}
        </>
      }
      work={
        <>
          {answer.table && all && <Variation table={answer.table} hidden={hidden} />}
          <Steps
            key={key}
            blocks={answer.blocks} open={open} hidden={hidden} letters={letters} settings={v}
            mine={v.mine} done={done} onDone={(i) => setDid((d) => ({ key, steps: [...(d.key === key ? d.steps : []), i] }))}
            guide={answer.blocks.findIndex((_, i) => guideId(i) === guide)} onGuide={(i) => (locked ? setOwnGuide(guideId(i)) : set({ guide: guideId(i) }))}
            write={props.klass?.write}
          />
          {!locked && open > 0 && open < answer.blocks.length && (!v.mine || done(open - 1)) && <LabButton primary onClick={() => set({ open: open + 1 })}><ChevronRight className="h-4 w-4" />{tr('Next step')}</LabButton>}
        </>
      }
      controls={
        <>
          {!locked && (
            <div className="flex flex-wrap gap-1.5">
              <LabButton aria-expanded={listed} onClick={() => setListed(!listed)}><List className="h-4 w-4" />{tr('Exercises')}</LabButton>
              {!v.task && <LabButton disabled={!answer.blocks.length} onClick={() => set({ task: true, mine: true, open: 1, step: false })} title={tr('Your own function becomes an exercise: its questions and its full solution')}><PenLine className="h-4 w-4" />{tr('Make this an exercise')}</LabButton>}
            </div>
          )}
          {listed && !locked && <Exercises books={Boolean(props.klass)} onPick={(next) => { set(next); setListed(false); }} />}
          <Choice<StudyTask>
            label={tr('What to find')}
            value={mode}
            onChange={(m) => change({ mode: m })}
            options={[
              { id: 'study', label: tr('Full study') },
              { id: 'signs', label: tr('Equation, inequality') },
              { id: 'tangent', label: tr('Tangent') },
              { id: 'area', label: tr('Area') },
              { id: 'limit', label: tr('Limit') },
            ]}
          />
          <TextField label={mode === 'signs' ? tr('Equation or inequality') : 'f(x) ='} value={v.f} onChange={(f) => change({ f })} mono max={120} placeholder={mode === 'signs' ? 'x^2-3x+2 > 0' : 'x^2 ln(x)'} keys={keys()} />
          {Object.entries(letters).map(([name, value]) => <Slider key={name} label={name} value={value} min={-10} max={10} step={0.5} onChange={(n) => change({ letters: writeLetters({ ...letters, [name]: n }) })} />)}
          {mode === 'area' && <TextField label={tr('g(x) = (empty: the x axis)')} value={v.g} onChange={(g) => change({ g })} mono max={120} placeholder="x+2" />}
          {mode === 'tangent' && (
            <>
              <Choice label={tr('What is given')} value={v.how} onChange={(how) => change({ how })} options={[{ id: 'at', label: 'x₀' }, { id: 'slope', label: tr('Slope') }, { id: 'point', label: tr('A point it passes through') }]} />
              {v.how === 'at' && <TextField label="x₀ =" value={v.at} onChange={(at) => change({ at })} mono max={40} />}
              {v.how === 'slope' && <TextField label={tr('Slope')} value={v.slope} onChange={(slope) => change({ slope })} mono max={40} />}
              {v.how === 'point' && (
                <div className="grid grid-cols-2 gap-2">
                  <TextField label={tr('Point: x')} value={v.px} onChange={(px) => change({ px })} mono max={40} />
                  <TextField label={tr('Point: y')} value={v.py} onChange={(py) => change({ py })} mono max={40} />
                </div>
              )}
            </>
          )}
          {mode === 'limit' && <TextField label={tr('x tends to (∞: oo, one side: 1+)')} value={v.at} onChange={(at) => change({ at })} mono max={40} />}
          {(mode === 'area' || mode === 'study' || mode === 'signs') && (
            <div className="grid grid-cols-2 gap-2">
              <TextField label={tr('From x =')} value={v.from} onChange={(from) => change({ from })} mono max={40} placeholder={mode === 'area' ? tr('auto') : '−∞'} />
              <TextField label={tr('to x =')} value={v.to} onChange={(to) => change({ to })} mono max={40} placeholder={mode === 'area' ? tr('auto') : '+∞'} />
            </div>
          )}
          <Check label={tr('One step at a time')} value={v.step} onChange={(step) => set({ step, open: 1, mine: false })} />
          <Check label={tr('You first: answer each step')} value={v.mine} onChange={(mine) => set({ mine, open: 1, step: false })} />
        </>
      }
      readouts={answer.result && all ? <Read k={tr('Answer')} tone="indigo"><Tex tex={answer.result}>{latexToUnicode(answer.result)}</Tex></Read> : undefined}
      note={tr('Exact values, each compared with the numbers of the formula. Where no rule gives a sure answer, it says so. Powers: x^2, roots: sqrt(x), also ημx, συνx, ln x, e^x.')}
    />
  );
};
