import React, { useDeferredValue, useEffect, useMemo } from 'react';
import { ChevronRight, CircleHelp } from 'lucide-react';
import { latexToUnicode } from '@shared/latexUnicode';
import { STUDY_START, askOf, isTask, type Missing, type StudySettings, type StudyTask } from '@shared/math/ask';
import { graphOf, solveMaths, type Answer, type Block, type Table } from '@shared/math/study';
import { getLang, t as tr } from '../../i18n';
import { latexToHtml, richTextToHtml } from '../../utils/latex';
import { Bench, C, Check, Choice, LabButton, LabFrame, Plot, Read, Stage, TextField, useLab, type LabProps, type PlotDot, type PlotLine } from './kit';

const W = 640, H = 400;
const lang = getLang() === 'el' ? 'el' : 'en';
const size = (n: number) => ({ fontSize: `calc(${n}px * var(--lab-text, 1))` });
/** The names Greek books use. */
const greek = (s: string) => (lang === 'el' ? s.replace(/\\(sin|cos|tan)(?![a-z])/g, (_m, f: string) => `\\operatorname{${{ sin: 'ημ', cos: 'συν', tan: 'εφ' }[f]}}`) : s);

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

const Steps: React.FC<{ blocks: Block[]; open: number; hidden: boolean }> = ({ blocks, open, hidden }) => (
  <ol className="space-y-2" data-solver-steps>
    {blocks.slice(0, open || blocks.length).map((b, i) => (
      <li key={`${b.id}${i}`} data-solver-block={b.id} data-ok={b.ok} className={`rounded-xl border px-3 py-2 ${b.ok ? 'border-slate-200 bg-white' : 'border-amber-300 bg-amber-50'}`}>
        <h4 className="flex items-center gap-1.5 font-semibold text-slate-900" style={size(13)}>
          <span className="text-indigo-700">{i + 1}.</span>{b.title}
          {!b.ok && <CircleHelp className="h-3.5 w-3.5 text-amber-700" aria-hidden />}
        </h4>
        <div className="mt-0.5 leading-relaxed text-slate-700" style={size(13)}>
          {hidden ? '?' : b.lines.map((l, k) => <Line key={k} text={l} />)}
        </div>
      </li>
    ))}
  </ol>
);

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
  const key = useDeferredValue(JSON.stringify({ ...v, step: false, open: 1 }));
  const { answer, missing } = useMemo(() => {
    const ask = askOf(JSON.parse(key) as StudySettings);
    return typeof ask === 'string' ? { answer: NONE, missing: NEEDS[ask]() } : { answer: solveMaths(ask, lang), missing: '' };
  }, [key]);

  const colours = [C.indigo, C.amber];
  const lines: PlotLine[] = answer.curves.flatMap((src, i) => { const f = graphOf(src); return f ? [{ f, color: colours[i], width: 3, ...(answer.curves.length > 1 ? { label: i ? 'g' : 'f' } : {}) }] : []; });
  const open = v.step ? Math.max(1, Math.min(v.open, answer.blocks.length)) : 0;
  const all = !open || open >= answer.blocks.length;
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
  const change = (patch: Partial<typeof v>) => set({ ...patch, open: 1 });

  return (
    <LabFrame
      locked={locked}
      stage={
        <>
          {answer.f && <div className="overflow-x-auto px-1 text-slate-900" style={size(16)} data-solver-f><Tex tex={`f(x) = ${answer.f}`} /></div>}
          <Stage w={W} h={H} label={tr('Graph of the function with what was found')}>
            <Plot size={[W, H - 4]} x={answer.window.x} y={answer.window.y} xLabel="x" yLabel="y" lines={lines} dots={dots} fills={marked ? fills : []} marks={marks} />
          </Stage>
          {(answer.trouble || missing) && <p role="status" data-solver-trouble className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-slate-800" style={size(13)}>{answer.trouble || missing}</p>}
        </>
      }
      work={
        <>
          {answer.table && all && <Variation table={answer.table} hidden={hidden} />}
          <Steps blocks={answer.blocks} open={open} hidden={hidden} />
          {!all && <LabButton primary onClick={() => set({ open: open + 1 })}><ChevronRight className="h-4 w-4" />{tr('Next step')}</LabButton>}
        </>
      }
      controls={
        <>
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
          <TextField label={mode === 'signs' ? tr('Equation or inequality') : 'f(x) ='} value={v.f} onChange={(f) => change({ f })} mono max={120} placeholder={mode === 'signs' ? 'x^2-3x+2 > 0' : 'x^2 ln(x)'} />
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
          <Check label={tr('One step at a time')} value={v.step} onChange={(step) => set({ step, open: 1 })} />
        </>
      }
      readouts={answer.result && all ? <Read k={tr('Answer')} tone="indigo"><Tex tex={answer.result}>{latexToUnicode(answer.result)}</Tex></Read> : undefined}
      note={tr('Exact values, each compared with the numbers of the formula. Where no rule gives a sure answer, it says so. Powers: x^2, roots: sqrt(x), also ημx, συνx, ln x, e^x.')}
    />
  );
};
