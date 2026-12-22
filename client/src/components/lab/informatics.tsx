import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Play, SkipBack, SkipForward } from 'lucide-react';
import { runGlossa, type GlossaResult } from '@shared/lab/glossa';
import { searchSteps, sortSteps, type SortKind } from '@shared/lab/models';
import { t as tr, tn } from '../../i18n';
import { C, Choice, LabButton, LabFrame, PlayBar, Read, Slider, Stage, useClock, useLab, type LabProps, ft, Press } from './kit';

const W = 640;

/** The same mixed-up numbers for everyone who sees this lesson. */
function numbers(seed: number, n: number): number[] {
  let s = seed * 7919 + 13;
  return Array.from({ length: n }, () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return 5 + (Math.floor(s / 65536) % 95);
  });
}

const Code: React.FC<{ lines: string[]; at: number }> = ({ lines, at }) => (
  <pre className="overflow-x-auto rounded-xl border border-slate-200 bg-slate-50 py-2 text-[12px] leading-6 text-slate-800">
    {lines.map((l, i) => <div key={i} className={`px-3 ${i === at ? 'bg-amber-100 font-semibold text-slate-900' : ''}`}>{l}</div>)}
  </pre>
);

/* ---------- Sorting ---------- */

const SORT_CODE: Record<SortKind, string[]> = {
  bubble: ['ΓΙΑ i ΑΠΟ 2 ΜΕΧΡΙ Ν', '  ΓΙΑ j ΑΠΟ Ν ΜΕΧΡΙ i ΜΕ_ΒΗΜΑ -1', '    ΑΝ Α[j-1] > Α[j] ΤΟΤΕ', '      αντιμετάθεσε Α[j-1], Α[j]', '    ΤΕΛΟΣ_ΑΝ', '  ΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ', 'ΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ'],
  selection: ['ΓΙΑ i ΑΠΟ 1 ΜΕΧΡΙ Ν-1', '  θέση <- i', '  ΓΙΑ j ΑΠΟ i+1 ΜΕΧΡΙ Ν', '    ΑΝ Α[j] < Α[θέση] ΤΟΤΕ θέση <- j', '  ΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ', '  αντιμετάθεσε Α[i], Α[θέση]', 'ΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ'],
  insertion: ['ΓΙΑ i ΑΠΟ 2 ΜΕΧΡΙ Ν', '  j <- i', '  ΟΣΟ j > 1 ΚΑΙ Α[j-1] > Α[j] ΕΠΑΝΑΛΑΒΕ', '    αντιμετάθεσε Α[j-1], Α[j]', '    j <- j - 1', '  ΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ', 'ΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ'],
};

export const SortingLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { kind: 'bubble', n: 8, seed: 3, speed: 3, playing: false, t: 0 });
  const kind = v.kind as SortKind;
  const steps = useMemo(() => sortSteps(numbers(v.seed, v.n), kind), [v.seed, v.n, kind]);
  const clock = useClock(v, set, { max: steps.length - 1, speed: v.speed });
  const i = Math.min(steps.length - 1, Math.floor(clock.t + 1e-6));
  const s = steps[i];
  const end = i === steps.length - 1;
  const w = (W - 30) / v.n;
  const change = (patch: Partial<typeof v>) => set({ ...patch, playing: false, t: 0 });
  return (
    <LabFrame
      locked={locked}
      stage={
        <>
          <Stage w={W} h={250} label={tr('Array being sorted')}>
            {s.a.map((x, k) => {
              const on = s.at.includes(k);
              const done = k >= s.done[0] && k <= s.done[1];
              const h = 26 + x * 1.75;
              return (
                <g key={k} transform={`translate(${15 + k * w} 0)`}>
                  <rect x={3} y={222 - h} width={w - 6} height={h} rx={5} fill={on ? (s.swap ? C.rose : C.amber) : done ? C.green : '#a5b4fc'} />
                  <text x={w / 2} y={222 - h + 16} fontSize={Math.min(14, w * 0.42)} fontWeight={700} fill={on || done ? '#fff' : C.ink} textAnchor="middle">{x}</text>
                  <text x={w / 2} y={240} {...ft(11)} fill={C.soft} textAnchor="middle">{k + 1}</text>
                </g>
              );
            })}
          </Stage>
          <Code lines={SORT_CODE[kind]} at={end || i === 0 ? -1 : s.line} />
        </>
      }
      controls={
        <>
          <PlayBar playing={v.playing} onToggle={clock.toggle} onReset={clock.reset} />
          <div className="flex gap-1.5">
            <LabButton className="flex-1" aria-label={tr('One step back')} disabled={i === 0} onClick={() => set({ playing: false, t: i - 1 })}><SkipBack className="h-3.5 w-3.5" /></LabButton>
            <LabButton className="flex-1" aria-label={tr('One step forward')} disabled={end} onClick={() => set({ playing: false, t: i + 1 })}><SkipForward className="h-3.5 w-3.5" /></LabButton>
          </div>
          <Choice label={tr('Algorithm')} value={kind} options={[{ id: 'bubble', label: tr('Bubble') }, { id: 'selection', label: tr('Selection') }, { id: 'insertion', label: tr('Insertion') }]} onChange={(k) => change({ kind: k })} />
          <Slider label={tr('How many numbers')} value={v.n} min={4} max={16} onChange={(n) => change({ n })} />
          <Slider label={tr('Steps a second')} value={v.speed} min={1} max={20} onChange={(speed) => set({ speed })} />
          <LabButton className="w-full" onClick={() => change({ seed: (v.seed % 997) + 1 })}>{tr('Other numbers')}</LabButton>
        </>
      }
      readouts={
        <>
          <Read k={tr('Comparisons')} tone="amber">{s.compares}</Read>
          <Read k={tr('Swaps')} tone="rose">{s.moves}</Read>
          <Read k={tr('Step')}>{i} / {steps.length - 1}</Read>
        </>
      }
      note={{
        bubble: tr('Each pass carries the smallest of the rest to the front, like a bubble. It makes N(N−1)/2 comparisons.'),
        selection: tr('It finds the smallest of the rest and puts it in its place: many comparisons, few swaps.'),
        insertion: tr('It puts each number in its place among the ones already sorted. On a nearly sorted array it is very fast.'),
      }[kind]}
    />
  );
};

/* ---------- Searching ---------- */

export const SearchLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { n: 15, seed: 5, key: 0, step: 0 });
  const a = useMemo(() => [...new Set(numbers(v.seed, 60))].slice(0, v.n).sort((p, q) => p - q), [v.seed, v.n]);
  const key = v.key || a[Math.floor(a.length * 0.8)];
  const serial = useMemo(() => searchSteps(a, key, false), [a, key]);
  const binary = useMemo(() => searchSteps(a, key, true), [a, key]);
  const most = Math.max(serial.length, binary.length);
  const w = (W - 24) / a.length;
  const row = (steps: typeof serial, y: number, title: string) => {
    const k = Math.min(v.step, steps.length);
    const s = steps[k - 1];
    const over = v.step >= steps.length;
    return (
      <g>
        <text x={12} y={y - 14} {...ft(14)} fontWeight={700} fill={C.ink}>{title}</text>
        <text x={W - 12} y={y - 14} {...ft(13)} fontWeight={600} fill={over && k ? (s.found ? C.green : C.rose) : C.soft} textAnchor="end">
          {tn(k, '{n} place looked at', '{n} places looked at')}{over && k ? ` · ${s.found ? tr('found at {n}', { n: s.mid + 1 }) : tr('not there')}` : ''}
        </text>
        {a.map((x, i) => {
          const out = s ? i < s.lo || i > s.hi : false;
          const mid = s?.mid === i;
          return (
            <g key={i} transform={`translate(${12 + i * w} ${y})`} opacity={out && !mid ? 0.3 : 1}>
              <rect x={1.5} width={w - 3} height={44} rx={6} fill={mid ? (s.found ? C.green : C.amber) : '#eef2ff'} stroke={mid ? 'none' : '#c7d2fe'} />
              <text x={w / 2} y={23} fontSize={Math.min(15, w * 0.45)} fontWeight={700} fill={mid ? '#fff' : C.ink} textAnchor="middle" dominantBaseline="central">{x}</text>
              <text x={w / 2} y={60} {...ft(10.5)} fill={C.soft} textAnchor="middle">{i + 1}</text>
            </g>
          );
        })}
      </g>
    );
  };
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={250} label={tr('Two ways to search an array')}>
          {row(serial, 44, tr('Serial search'))}
          {row(binary, 164, tr('Binary search'))}
        </Stage>
      }
      controls={
        <>
          <div className="flex gap-1.5">
            <LabButton primary className="flex-1" disabled={v.step >= most} onClick={() => set({ step: v.step + 1 })}>{tr('Next step')}</LabButton>
            <LabButton disabled={v.step === 0} onClick={() => set({ step: 0 })}>{tr('Start over')}</LabButton>
          </div>
          <Slider label={tr('Number we look for')} value={key} min={1} max={99} onChange={(k) => set({ key: k, step: 0 })} />
          <Slider label={tr('Size of the array')} value={v.n} min={5} max={24} onChange={(n) => set({ n, key: 0, step: 0 })} />
          <LabButton className="w-full" onClick={() => set({ seed: (v.seed % 997) + 1, key: 0, step: 0 })}>{tr('Other numbers')}</LabButton>
        </>
      }
      readouts={
        <>
          <Read k={tr('Serial: at worst')}>{a.length}</Read>
          <Read k={tr('Binary: at worst')} tone="green">{Math.floor(Math.log2(a.length)) + 1}</Read>
        </>
      }
      note={tr('Binary search looks at the middle and throws away half the array each time, but it needs a sorted array.')}
    />
  );
};

/* ---------- Stack and queue ---------- */

export const StackLab: React.FC<LabProps> = (props) => {
  // The array, as text ("5,8,3"): the same on every screen.
  const { v, set, locked } = useLab(props, { stack: '7,4', queue: '7,4', front: 1, next: 9, out: '', said: '' });
  const SIZE = 8;
  const read = (s: string) => (s ? s.split(',').map(Number).filter(Number.isFinite) : []);
  const stack = read(v.stack).slice(0, SIZE);
  const queue = read(v.queue).slice(0, SIZE);
  const front = Math.min(SIZE + 1, Math.max(1, Math.round(v.front)));
  const rear = front - 1 + queue.length;
  const following = (v.next * 7 + 5) % 90 + 5;
  const cells = (x0: number, y: number, at: (i: number) => number | undefined, color: string) =>
    Array.from({ length: SIZE }, (_, i) => {
      const x = at(i + 1);
      return (
        <g key={i} transform={`translate(${x0 + i * 70} ${y})`}>
          <rect width={66} height={46} rx={7} fill={x === undefined ? '#f8fafc' : color} stroke={C.line} />
          {x !== undefined && <text x={33} y={24} {...ft(17)} fontWeight={700} fill={C.ink} textAnchor="middle" dominantBaseline="central">{x}</text>}
          <text x={33} y={62} {...ft(11)} fill={C.soft} textAnchor="middle">{i + 1}</text>
        </g>
      );
    });
  const pointer = (x0: number, y: number, i: number, label: string, color: string, up = false) => (
    <g transform={`translate(${x0 + (i - 1) * 70 + 33} ${y})`}>
      <path d={up ? 'M0 0L-6 10H6Z' : 'M0 0L-6 -10H6Z'} fill={color} />
      <text y={up ? 24 : -14} {...ft(13)} fontWeight={700} fill={color} textAnchor="middle">{label} = {i}</text>
    </g>
  );
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={346} label={tr('A stack and a queue in arrays')}>
          <text x={40} y={22} {...ft(14)} fontWeight={700} fill={C.indigo}>{tr('Stack: last in, first out')}</text>
          {cells(40, 72, (i) => stack[i - 1], '#e0e7ff')}
          {stack.length > 0 ? pointer(40, 68, stack.length, 'top', C.indigo) : <text x={40} y={56} {...ft(13)} fontWeight={700} fill={C.indigo}>top = 0</text>}
          <text x={40} y={186} {...ft(14)} fontWeight={700} fill={C.green}>{tr('Queue: first in, first out')}</text>
          {cells(40, 236, (i) => (i >= front && i <= rear ? queue[i - front] : undefined), '#d1fae5')}
          {queue.length > 0 ? (
            <>
              {pointer(40, 232, front, 'front', C.green)}
              {pointer(40, 306, rear, 'rear', C.amber, true)}
            </>
          ) : (
            <text x={40} y={222} {...ft(13)} fontWeight={700} fill={C.green}>{tr('empty')}</text>
          )}
        </Stage>
      }
      controls={
        <>
          <Slider label={tr('Next number')} value={v.next} min={1} max={99} onChange={(next) => set({ next })} />
          <div>
            <div className="mb-1 text-xs font-semibold text-indigo-700">{tr('Stack')}</div>
            <div className="flex gap-1.5">
              <LabButton className="flex-1" disabled={stack.length >= SIZE} onClick={() => set({ stack: [...stack, v.next].join(','), next: following, said: 'push' })}>{tr('Push (stack)')}</LabButton>
              <LabButton className="flex-1" disabled={!stack.length} onClick={() => set({ out: String(stack[stack.length - 1]), stack: stack.slice(0, -1).join(','), said: 'pop' })}>{tr('Pop')}</LabButton>
            </div>
          </div>
          <div>
            <div className="mb-1 text-xs font-semibold text-emerald-700">{tr('Queue')}</div>
            <div className="flex gap-1.5">
              <LabButton className="flex-1" disabled={rear >= SIZE} onClick={() => set({ queue: [...queue, v.next].join(','), next: following, said: 'in' })}>{tr('Enqueue')}</LabButton>
              <LabButton className="flex-1" disabled={!queue.length} onClick={() => set({ out: String(queue[0]), queue: queue.slice(1).join(','), front: queue.length === 1 ? 1 : front + 1, said: 'out' })}>{tr('Dequeue')}</LabButton>
            </div>
          </div>
          <LabButton className="w-full" onClick={() => set({ stack: '', queue: '', front: 1, out: '', said: '' })}>{tr('Empty both')}</LabButton>
        </>
      }
      readouts={<Read k={tr('Last number that came out')} tone="rose">{v.out || '—'}</Read>}
      note={
        stack.length >= SIZE
          ? tr('The stack is full: one more push would be an overflow.')
          : !stack.length
            ? tr('The stack is empty: a pop would be an underflow.')
            : rear >= SIZE
              ? tr('rear reached the end of the array: nothing more can enter, even if places at the front are free.')
              : tr('A stack needs one pointer (top). A queue needs two: front for the one that leaves, rear for the last that came.')
      }
    />
  );
};

/* ---------- ΓΛΩΣΣΑ ---------- */

const PROGRAMS: Array<{ id: string; label: string; code: string; input: string }> = [
  {
    id: 'average',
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
    id: 'max',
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
    id: 'bubble',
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
    id: 'function',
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

export const GlossaLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { code: PROGRAMS[0].code, input: PROGRAMS[0].input, runs: 0 });
  const [res, setRes] = useState<GlossaResult | null>(null);
  const [tab, setTab] = useState<'out' | 'table'>('out');
  const area = useRef<HTMLTextAreaElement>(null);
  const gutter = useRef<HTMLDivElement>(null);
  const lines = v.code.split('\n').length;
  const run = () => {
    const input = v.input.split(/\r?\n/).filter((l, i, a) => l.trim() !== '' || i < a.length - 1);
    setRes(runGlossa(v.code, input));
  };
  // A student who follows sees the result as soon as the teacher runs the program.
  const seen = useRef(v.runs);
  useEffect(() => {
    if (props.following && v.runs !== seen.current) run();
    seen.current = v.runs;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v.runs]);
  const names = useMemo(() => [...new Set((res?.trace ?? []).flatMap((r) => Object.keys(r.vars)))], [res]);
  const bad = res?.error?.line;
  return (
    <LabFrame
      locked={locked}
      stage={
        <div className="space-y-2.5">
          <div className={`flex overflow-hidden rounded-xl border bg-white ${bad ? 'border-rose-300' : 'border-slate-200'}`}>
            <div ref={gutter} aria-hidden className="max-h-[360px] select-none overflow-hidden bg-slate-50 py-2.5 text-right font-mono text-[12px] leading-5 text-slate-400">
              {Array.from({ length: lines }, (_, i) => <div key={i} className={`px-2 ${bad === i + 1 ? 'bg-rose-100 font-bold text-rose-700' : ''}`}>{i + 1}</div>)}
            </div>
            <textarea
              ref={area}
              value={v.code}
              readOnly={locked}
              onChange={(e) => {
                set({ code: e.target.value.slice(0, 5000) });
                setRes(null);
              }}
              onScroll={(e) => gutter.current && (gutter.current.scrollTop = e.currentTarget.scrollTop)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  run();
                  set({ runs: v.runs + 1 });
                }
              }}
              spellCheck={false}
              wrap="off"
              rows={Math.min(18, Math.max(10, lines))}
              aria-label={tr('Program in ΓΛΩΣΣΑ')}
              className="min-w-0 flex-1 resize-none py-2.5 pl-3 pr-2 font-mono text-[12px] leading-5 text-slate-900 focus:outline-none"
            />
          </div>
          {res?.error && <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800"><b>{tr('Line {n}:', { n: res.error.line })}</b> {res.error.message}</p>}
          {res?.needsInput && <p role="alert" className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">{tr('The program wants another value: add a line to the values it reads.')}</p>}
          {res && (
            <div className="rounded-xl border border-slate-200">
              <div className="flex gap-1 border-b border-slate-200 p-1.5" role="tablist">
                {(['out', 'table'] as const).map((x) => (
                  <Press key={x} type="button" role="tab" aria-selected={tab === x} onClick={() => setTab(x)} className={`h-8 rounded-lg px-3 text-xs font-semibold ${tab === x ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:text-slate-900'}`}>{x === 'out' ? tr('Output') : tr('Value table')}</Press>
                ))}
              </div>
              {tab === 'out' ? (
                <pre className="max-h-48 min-h-[52px] overflow-auto whitespace-pre-wrap px-3 py-2.5 font-mono text-[13px] text-slate-900" data-glossa-output>{res.output.join('\n') || (res.error || res.needsInput ? '' : tr('The program wrote nothing.'))}</pre>
              ) : (
                <div className="max-h-64 overflow-auto">
                  <table className="w-full text-center font-mono text-[12px]">
                    <thead className="sticky top-0 bg-white text-slate-600"><tr><th className="px-2 py-1.5 font-medium">{tr('line')}</th>{names.map((n) => <th key={n} className="px-2 py-1.5 font-medium">{n}</th>)}</tr></thead>
                    <tbody>{res.trace.map((r, i) => <tr key={i} className="border-t border-slate-100"><td className="px-2 py-1 text-slate-500">{r.line}</td>{names.map((n) => <td key={n} className="px-2 py-1 font-semibold text-slate-900">{r.vars[n] ?? ''}</td>)}</tr>)}</tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      }
      controls={
        <>
          <LabButton primary className="w-full" title="Ctrl+Enter" onClick={() => { run(); set({ runs: v.runs + 1 }); }}><Play className="h-3.5 w-3.5" />{tr('Run the program')}</LabButton>
          <label className="block text-xs font-medium text-slate-700">
            {tr('Values it reads (ΔΙΑΒΑΣΕ), one on each line')}
            <textarea value={v.input} readOnly={locked} onChange={(e) => set({ input: e.target.value.slice(0, 1500) })} rows={5} spellCheck={false} className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-[12px] text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
          </label>
          <Choice label={tr('Examples')} value={PROGRAMS.find((p) => p.code === v.code)?.id ?? ''} options={PROGRAMS.map((p) => ({ id: p.id, label: p.label }))} onChange={(id) => { const p = PROGRAMS.find((q) => q.id === id)!; set({ code: p.code, input: p.input }); setRes(null); }} />
        </>
      }
      readouts={res && !res.error ? <Read k={tr('Commands run')}>{res.steps}</Read> : undefined}
      note={tr('Keywords can be written with or without accents, in capitals or not. ! starts a comment.')}
    />
  );
};
