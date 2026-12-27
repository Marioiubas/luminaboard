import React, { useMemo, useState } from 'react';
import { AMINO, ENZYMES, culture, enzymeRate, express, mutationKind, select, type EnzymeId } from '@shared/lab/models';
import { getLang, t as tr } from '../../i18n';
import { C, Check, Choice, LabButton, LabFrame, PlayBar, Plot, Read, Slider, Stage, num, snap, useClock, useLab, type LabProps, ft, Press } from './kit';

const W = 640;

/* ---------- Enzymes ---------- */

export const EnzymeLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { id: 'amylase', T: 37, ph: 7, s: 6, axis: 'T' });
  const id = (v.id in ENZYMES ? v.id : 'amylase') as EnzymeId;
  const e = ENZYMES[id];
  const now = enzymeRate(id, v.T, v.ph, v.s) * 100;
  const axis = v.axis as 'T' | 'ph' | 's';
  const f = { T: (x: number) => enzymeRate(id, x, v.ph, v.s), ph: (x: number) => enzymeRate(id, v.T, x, v.s), s: (x: number) => enzymeRate(id, v.T, v.ph, x) }[axis];
  const range: Record<typeof axis, [number, number]> = { T: [0, 70], ph: [0, 14], s: [0, 20] };
  const denatured = v.T > e.bestT + 10;
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={370} label={tr('Speed of an enzyme')}>
          <Plot
            size={[W, 366]}
            x={range[axis]}
            y={[0, 105]}
            xLabel={{ T: tr('temperature (°C)'), ph: 'pH', s: tr('substrate (mmol/L)') }[axis]}
            yLabel={tr('speed (% of the greatest)')}
            lines={[{ f: (x) => f(x) * 100, color: C.indigo, width: 3.2 }]}
            dots={[{ x: { T: v.T, ph: v.ph, s: v.s }[axis], y: now, color: C.rose, drop: true, label: `${num(now, 0)}%`, drag: locked ? undefined : { label: tr('The point on the curve: move it'), step: axis === 'T' ? 1 : 0.5, to: (x) => set({ [axis]: snap(x, ...range[axis], axis === 'T' ? 1 : 0.5) }) } }]}
          />
        </Stage>
      }
      controls={
        <>
          <Choice label={tr('Enzyme')} value={id} options={[{ id: 'amylase', label: tr('Salivary amylase') }, { id: 'pepsin', label: tr('Pepsin') }, { id: 'trypsin', label: tr('Trypsin') }]} onChange={(x) => set({ id: x })} />
          <Choice label={tr('Graph against')} value={axis} options={[{ id: 'T', label: tr('Temperature') }, { id: 'ph', label: 'pH' }, { id: 's', label: tr('Substrate') }]} onChange={(x) => set({ axis: x })} />
          <Slider label={tr('Temperature')} value={v.T} min={0} max={70} unit="°C" onChange={(T) => set({ T })} />
          <Slider label="pH" value={v.ph} min={0} max={14} step={0.5} onChange={(ph) => set({ ph })} />
          <Slider label={tr('Substrate')} value={v.s} min={0} max={20} step={0.5} unit="mmol/L" onChange={(s) => set({ s })} />
        </>
      }
      readouts={
        <>
          <Read k={tr('Speed now')} tone="rose">{num(now, 0)}%</Read>
          <Read k={tr('Works best at')} tone="indigo">{e.bestT} °C · pH {num(e.bestPh, 1)}</Read>
        </>
      }
      note={denatured ? tr('Too hot: the enzyme loses its shape (denatures) and stops working. Cooling does not bring it back.') : axis === 's' ? tr('With plenty of substrate every enzyme molecule is busy, so more substrate no longer helps.') : tr('Pepsin works in the acid of the stomach, trypsin in the small intestine. The curves are typical, not measurements.')}
    />
  );
};

/* ---------- DNA → protein ---------- */

const GENE = 'CCATGGAACTTTGGAAAGGCTAACG';
const BASE_FILL: Record<string, string> = { A: '#fde68a', T: '#fecdd3', U: '#fecdd3', G: '#bbf7d0', C: '#bfdbfe' };
const el = getLang() === 'el';

export const DnaLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { gene: GENE, was: GENE });
  const [at, setAt] = useState<number | null>(null);
  const gene = /^[ACGT]{12,30}$/.test(v.gene) ? v.gene : GENE;
  const was = v.was.length === gene.length && /^[ACGT]+$/.test(v.was) ? v.was : gene;
  const x = useMemo(() => express(gene), [gene]);
  const kind = mutationKind(was, gene);
  const changed = [...gene].map((b, i) => b !== was[i]);
  const cell = Math.min(24, (W - 52) / gene.length);
  const X = (i: number) => 26 + i * cell;
  const strand = (s: string, y: number, ends: [string, string], click?: boolean) => (
    <g>
      <text x={X(0) - 8} y={y + 5} {...ft(11)} fill={C.soft} textAnchor="end">{ends[0]}</text>
      <text x={X(s.length) + 2} y={y + 5} {...ft(11)} fill={C.soft}>{ends[1]}</text>
      {[...s].map((b, i) => (
        <g
          key={i}
          onClick={click && !locked ? () => setAt(i === at ? null : i) : undefined}
          style={click && !locked ? { cursor: 'pointer' } : undefined}
          data-base={click ? i : undefined}
        >
          <rect x={X(i)} y={y - 13} width={cell - 2} height={26} rx={4} fill={BASE_FILL[b]} stroke={click && i === at ? C.indigo : changed[i] ? C.rose : 'transparent'} strokeWidth={2.5} />
          <text x={X(i) + (cell - 2) / 2} y={y + 1} {...ft(13)} fontWeight={700} fill={C.ink} textAnchor="middle" dominantBaseline="central">{b}</text>
        </g>
      ))}
    </g>
  );
  const says: Record<typeof kind, string> = {
    none: tr('Tap a base of the coding strand to change it and see what the mutation does.'),
    silent: tr('Silent mutation: the new codon stands for the same amino acid, so the peptide is the same.'),
    missense: tr('One amino acid changed. The protein may work worse, or not at all.'),
    nonsense: tr('A stop codon appeared early: the peptide is cut short.'),
    longer: tr('The stop codon is gone: translation runs past the end.'),
    'no-start': tr('The start codon AUG changed: translation starts elsewhere or not at all.'),
    outside: tr('The base is outside the part that is translated: the peptide is the same.'),
  };
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={330} label={tr('DNA, mRNA and the peptide')}>
          <text x={X(0)} y={24} {...ft(12)} fontWeight={600} fill={C.soft}>DNA · {tr('coding strand')}</text>
          {strand(gene, 48, ['5′', '3′'], true)}
          {[...gene].map((_, i) => <line key={i} x1={X(i) + cell / 2 - 1} x2={X(i) + cell / 2 - 1} y1={62} y2={74} stroke={C.line} strokeWidth={2} />)}
          {strand(x.template, 88, ['3′', '5′'])}
          <text x={X(gene.length)} y={122} {...ft(12)} fontWeight={600} fill={C.soft} textAnchor="end">{tr('template strand')}</text>
          <g transform="translate(0 8)">
          <text x={X(0)} y={134} {...ft(12)} fontWeight={600} fill={C.soft}>↓ {tr('transcription')} · mRNA</text>
          {strand(x.mrna, 160, ['5′', '3′'])}
          <text x={X(0)} y={206} {...ft(12)} fontWeight={600} fill={C.soft}>↓ {tr('translation')}</text>
          {x.peptide.map((p, i) => {
            const w = cell * 3 - 6;
            const left = X(p.at) + 2;
            const stop = p.amino === '*';
            const before = express(was).peptide[i]?.amino;
            const other = before !== p.amino;
            return (
              <g key={i}>
                <path d={`M${X(p.at)} 176V182H${X(p.at + 3) - 2}V176`} fill="none" stroke={C.soft} strokeWidth={1.5} />
                {!stop && i > 0 && <line x1={left - 10} x2={left} y1={242} y2={242} stroke={C.ink} strokeWidth={3} />}
                <rect x={left} y={224} width={w} height={36} rx={stop ? 4 : 18} fill={stop ? '#fee2e2' : other ? '#ffe4e6' : '#e0e7ff'} stroke={stop || other ? C.rose : C.indigo} strokeWidth={2} />
                <text x={left + w / 2} y={243} {...ft(14)} fontWeight={700} fill={stop || other ? C.rose : C.indigo} textAnchor="middle" dominantBaseline="central">{stop ? tr('stop') : AMINO[p.amino].code}</text>
                <text x={left + w / 2} y={278 + (i % 2) * 16} {...ft(11)} fill={C.soft} textAnchor="middle">{stop ? '' : AMINO[p.amino][el ? 'el' : 'en']}</text>
              </g>
            );
          })}
          {!x.peptide.length && <text x={W / 2} y={246} {...ft(14)} fontWeight={600} fill={C.rose} textAnchor="middle">{tr('No AUG: nothing is translated.')}</text>}
          </g>
        </Stage>
      }
      controls={
        <>
          <div>
            <div className="mb-1 text-xs font-medium text-slate-700">{at === null ? tr('Choose a base on the picture') : tr('Base {n}: change it to', { n: at + 1 })}</div>
            <div className="flex gap-1.5">
              {['A', 'T', 'G', 'C'].map((b) => (
                <Press key={b} type="button" disabled={at === null || gene[at] === b} onClick={() => at !== null && set({ gene: gene.slice(0, at) + b + gene.slice(at + 1), was })} className="h-10 flex-1 rounded-lg border border-slate-200 text-sm font-bold text-slate-900 disabled:opacity-40" style={{ background: BASE_FILL[b] }}>{b}</Press>
              ))}
            </div>
          </div>
          <LabButton className="w-full" disabled={gene === was} onClick={() => set({ gene: was })}>{tr('Undo the mutation')}</LabButton>
          <LabButton
            className="w-full"
            onClick={() => {
              const codons = ['GAA', 'CTT', 'TGG', 'AAA', 'GGC', 'TCA', 'GAC', 'CCG', 'TAC', 'CAT', 'GTT', 'AGA'];
              const mid = Array.from({ length: 5 }, () => codons[Math.floor(Math.random() * codons.length)]).join('');
              const g = `CCATG${mid}TAACG`;
              setAt(null);
              set({ gene: g, was: g });
            }}
          >
            {tr('Another gene')}
          </LabButton>
        </>
      }
      readouts={
        <>
          <Read k={tr('Amino acids')} tone="indigo">{x.peptide.filter((p) => p.amino !== '*').length}</Read>
          <Read k={tr('Mutation')} tone={kind === 'none' ? 'ink' : 'rose'}>{{ none: tr('none'), silent: tr('silent'), missense: tr('other amino acid'), nonsense: tr('early stop'), longer: tr('stop lost'), 'no-start': tr('start lost'), outside: tr('not translated') }[kind]}</Read>
        </>
      }
      note={says[kind]}
    />
  );
};

/* ---------- Culture ---------- */

export const CultureLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { mode: 'closed', T: 37, ph: 7, food: 5, playing: false, t: 0 });
  const suits = Math.max(0, Math.exp(-(((v.T - 37) / 9) ** 2)) * Math.exp(-(((v.ph - 7) / 1.5) ** 2)));
  const c = { doubling: 0.5, lag: 2, capacity: v.food * 2e8, start: 1e4, continuous: v.mode === 'open', suits };
  const clock = useClock(v, set, { max: 48, speed: 4 });
  const log = (t: number) => Math.log10(Math.max(1, culture(c, t)));
  const n = culture(c, clock.t);
  const rate = (culture(c, clock.t + 0.05) - n) / Math.max(1, n) / 0.05;
  const phase = suits <= 0.02 ? tr('no growth') : rate < -0.02 ? tr('death phase') : clock.t < c.lag / Math.sqrt(suits) ? tr('lag phase') : rate > 0.12 ? tr('exponential phase') : tr('stationary phase');
  const change = (patch: Partial<typeof v>) => set({ ...patch, playing: false, t: 0 });
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={360} label={tr('Growth curve of a culture')}>
          <Plot size={[W, 356]} x={[0, 48]} y={[0, 10]} xLabel={tr('time (hours)')} yLabel={tr('log₁₀ of the living cells')} lines={[{ f: log, color: '#c7d2fe', width: 2 }, { f: log, to: clock.t, color: C.indigo, width: 3.4 }]} dots={[{ x: clock.t, y: log(clock.t), color: C.rose, label: phase }]} />
        </Stage>
      }
      controls={
        <>
          <PlayBar playing={v.playing} onToggle={clock.toggle} onReset={clock.reset} t={clock.t} unit={tr('h')} />
          <Choice label={tr('Culture')} value={v.mode as 'closed' | 'open'} options={[{ id: 'closed', label: tr('Batch') }, { id: 'open', label: tr('Continuous') }]} onChange={(mode) => change({ mode })} />
          <Slider label={tr('Temperature')} value={v.T} min={5} max={60} unit="°C" onChange={(T) => change({ T })} />
          <Slider label="pH" value={v.ph} min={3} max={11} step={0.5} onChange={(ph) => change({ ph })} />
          <Slider label={tr('Nutrients')} value={v.food} min={1} max={10} onChange={(food) => change({ food })} />
        </>
      }
      readouts={
        <>
          <Read k={tr('Living cells')} tone="indigo">{num(n, 0)}</Read>
          <Read k={tr('Phase')} tone="rose">{phase}</Read>
          <Read k={tr('Doubling time')}>{suits <= 0.02 ? '—' : `${num((c.doubling / suits) * 60, 0)} ${tr('min')}`}</Read>
        </>
      }
      note={v.mode === 'open' ? tr('In a continuous culture fresh nutrients come in and waste goes out, so the cells keep growing at the same rate as they leave.') : tr('In a closed culture nutrients run out and waste builds up: growth stops, then cells die.')}
    />
  );
};

/* ---------- Natural selection ---------- */

export const SelectionLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { start: 2, drug: true, dose: 60, gen: 0 });
  const path = useMemo(() => {
    const out = [v.start / 100];
    for (let i = 0; i < 25; i++) out.push(v.drug ? select(out[i], 1, 1 - v.dose / 100) : select(out[i], 0.95, 1));
    return out;
  }, [v.start, v.drug, v.dose]);
  const now = path[v.gen];
  const COLS = 20;
  const total = 200;
  const resistant = Math.round(now * total);
  // A fixed mixing order, so a colony keeps its place from one generation to the next.
  const order = useMemo(() => {
    const a = Array.from({ length: total }, (_, i) => i);
    let s = 7;
    for (let i = total - 1; i > 0; i--) {
      s = (s * 1103515245 + 12345) % 2147483648;
      const j = s % (i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    const rank = new Array<number>(total);
    a.forEach((spot, i) => (rank[spot] = i));
    return rank;
  }, []);
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={360} label={tr('Population of bacteria, generation by generation')}>
          <rect x={14} y={14} width={272} height={332} rx={16} fill={v.drug ? '#fef9c3' : '#f8fafc'} stroke={C.line} />
          {order.map((rank, i) => (
            <ellipse key={i} cx={30 + (i % COLS) * 12.6} cy={42 + Math.floor(i / COLS) * 30} rx={4.6} ry={8.5} fill={rank < resistant ? C.rose : C.sky} transform={`rotate(${(i * 47) % 90 - 45} ${30 + (i % COLS) * 12.6} ${42 + Math.floor(i / COLS) * 30})`} />
          ))}
          <Plot at={[296, 6]} size={[342, 346]} x={[0, 25]} y={[0, 105]} xLabel={tr('generation')} yLabel={tr('resistant (%)')} lines={[{ pts: path.map((p, i): [number, number] => [i, p * 100]), color: '#fecdd3', width: 2 }, { pts: path.slice(0, v.gen + 1).map((p, i): [number, number] => [i, p * 100]), color: C.rose, width: 3.2 }]} dots={[{ x: v.gen, y: now * 100, color: C.rose }]} />
        </Stage>
      }
      controls={
        <>
          <div className="flex gap-1.5">
            <LabButton primary className="flex-1" disabled={v.gen >= 25} onClick={() => set({ gen: v.gen + 1 })}>{tr('Next generation')}</LabButton>
            <LabButton onClick={() => set({ gen: 0 })} disabled={v.gen === 0}>{tr('Start over')}</LabButton>
          </div>
          <Slider label={tr('Generation')} value={v.gen} min={0} max={25} onChange={(gen) => set({ gen })} />
          <Check label={tr('There is an antibiotic')} value={v.drug} onChange={(drug) => set({ drug, gen: 0 })} />
          {v.drug && <Slider label={tr('It kills this share of the ordinary ones')} value={v.dose} min={10} max={99} unit="%" onChange={(dose) => set({ dose, gen: 0 })} />}
          <Slider label={tr('Resistant at the start')} value={v.start} min={0} max={50} unit="%" onChange={(start) => set({ start, gen: 0 })} />
        </>
      }
      readouts={
        <>
          <Read k={tr('Resistant')} tone="rose">{num(now * 100, 1)}%</Read>
          <Read k={tr('Ordinary')} tone="sky">{num((1 - now) * 100, 1)}%</Read>
        </>
      }
      note={
        v.start === 0
          ? tr('No resistant bacteria at the start: the antibiotic does not create them, so nothing changes. Selection needs variety.')
          : v.drug
            ? tr('The antibiotic does not make bacteria resistant. It removes the others, and the resistant ones leave more descendants.')
            : tr('Without the antibiotic resistance is a small burden, so the resistant ones slowly become fewer.')
      }
    />
  );
};
