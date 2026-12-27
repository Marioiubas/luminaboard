import React, { useEffect, useMemo, useRef, useState } from 'react';
import { REACTIONS, balanceOf, equivalenceVolume, nitrogenEquilibrium, nitrogenQ, reactionRate, shells, titrationPh, type Titration } from '@shared/lab/models';
import { t as tr } from '../../i18n';
import { ELEMENTS } from '../../utils/chemistryData';
import { C, Check, Choice, LabButton, LabFrame, PlayBar, Plot, Read, Slider, Stage, num, snap, sub, sup, useClock, useFrames, useLab, type LabProps, ft, Press } from './kit';

const W = 640;

/* ---------- Atom ---------- */

export const AtomLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { p: 11, n: 12, e: 11 });
  const el = ELEMENTS[v.p - 1];
  const s = shells(v.e);
  const charge = v.p - v.e;
  const H = 400;
  const cx = 230;
  const cy = 200;
  const R = [62, 102, 142, 182];
  const neutral = shells(v.p);
  const outer = neutral[neutral.length - 1];
  const group = v.p === 2 ? 18 : neutral.length === 1 ? 1 : outer <= 2 ? outer : outer + 10;
  const stable = v.e === 2 || s[s.length - 1] === 8;
  const [spin, setSpin] = useState(0);
  useFrames((dt) => setSpin((x) => (x + dt * 12) % 360));
  const mark = charge === 0 ? '' : `${Math.abs(charge) > 1 ? sup(Math.abs(charge)) : ''}${charge > 0 ? '⁺' : '⁻'}`;
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={H} label={tr('Model of an atom with its shells')}>
          {s.map((count, i) => (
            <g key={i}>
              <circle cx={cx} cy={cy} r={R[i]} fill="none" stroke="#cbd5e1" strokeWidth={1.6} />
              <text x={cx} y={cy - R[i] - 5} {...ft(11)} fontWeight={700} fill={C.soft} textAnchor="middle" stroke="#fff" strokeWidth={4} paintOrder="stroke">{'KLMN'[i]}: {count}</text>
              {Array.from({ length: count }, (_, k) => {
                const a = ((k / count) * 360 + spin * (i % 2 ? -1 : 1) + 20) * (Math.PI / 180);
                return <circle key={k} cx={cx + R[i] * Math.cos(a)} cy={cy + R[i] * Math.sin(a)} r={6.5} fill={C.sky} stroke="#fff" strokeWidth={1.5} />;
              })}
            </g>
          ))}
          <circle cx={cx} cy={cy} r={40} fill="#ffe4e6" stroke={C.rose} strokeWidth={2} />
          <text x={cx} y={cy - 8} {...ft(13)} fontWeight={700} fill={C.rose} textAnchor="middle">{v.p} p⁺</text>
          <text x={cx} y={cy + 13} {...ft(13)} fontWeight={700} fill={C.soft} textAnchor="middle">{v.n} n⁰</text>
          <g transform="translate(462 74)">
            <rect width={150} height={168} rx={14} fill={C.paper} stroke={C.line} />
            <text x={10} y={30} {...ft(15)} fontWeight={600} fill={C.soft}>{v.p + v.n}</text>
            <text x={10} y={96} {...ft(15)} fontWeight={600} fill={C.soft}>{v.p}</text>
            <text x={86} y={84} fontSize={50} fontWeight={800} fill={C.ink} textAnchor="middle">{el.symbol}<tspan fontSize={26} dy={-22} fill={C.rose}>{mark}</tspan></text>
            <text x={75} y={126} {...ft(15)} fontWeight={700} fill={C.ink} textAnchor="middle">{el.name}</text>
            <text x={75} y={149} {...ft(12)} fill={C.soft} textAnchor="middle">{charge === 0 ? tr('neutral atom') : charge > 0 ? tr('cation') : tr('anion')}</text>
          </g>
        </Stage>
      }
      controls={
        <>
          <Slider label={tr('Protons (atomic number)')} value={v.p} min={1} max={20} onChange={(p) => set({ p, n: Math.round(ELEMENTS[p - 1].mass) - p, e: p })} />
          <Slider label={tr('Neutrons')} value={v.n} min={0} max={24} onChange={(n) => set({ n })} />
          <Slider label={tr('Electrons')} value={v.e} min={Math.max(0, v.p - 3)} max={Math.min(20, v.p + 3)} onChange={(e) => set({ e })} />
          <LabButton onClick={() => set({ e: v.p })} disabled={charge === 0} className="w-full">{tr('Make it neutral')}</LabButton>
        </>
      }
      readouts={
        <>
          <Read k={tr('Mass number A = Z + N')}>{v.p + v.n}</Read>
          <Read k={tr('Shells')} tone="sky">{s.join(', ') || '—'}</Read>
          <Read k={tr('Charge')} tone="rose">{charge > 0 ? `+${charge}` : charge}</Read>
          <Read k={tr('Period')}>{neutral.length}</Read>
          <Read k={tr('Group')}>{group}</Read>
        </>
      }
      note={stable ? tr('The outer shell is full, as in the noble gases: this is a stable arrangement.') : outer <= 3 && v.p > 2 ? tr('Few electrons in the outer shell: this atom easily gives them away and becomes a cation.') : outer >= 5 ? tr('The outer shell is nearly full: this atom easily takes electrons and becomes an anion.') : tr('Change the protons and it becomes another element. Change the neutrons and it is an isotope. Change the electrons and it is an ion.')}
    />
  );
};

/* ---------- Balancing ---------- */

export const BalanceLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { r: 0, a: 1, b: 1, c: 1, d: 1 });
  const r = REACTIONS[v.r] ?? REACTIONS[0];
  const formulas = [...r.left, ...r.right];
  const keys = ['a', 'b', 'c', 'd'] as const;
  const coeff = formulas.map((_, i) => v[keys[i]]);
  const s = balanceOf(r, coeff);
  const show = (f: string) => sub(f);
  const pickCoeff = (i: number, d: number) => set({ [keys[i]]: Math.min(12, Math.max(1, coeff[i] + d)) });
  const cell = (f: string, i: number) => (
    <div key={i} className="flex flex-col items-center gap-1.5">
      <Press type="button" disabled={locked} onClick={() => pickCoeff(i, 1)} aria-label={tr('More {what}', { what: f })} className="flex h-9 w-12 items-center justify-center rounded-lg border border-slate-200 bg-white text-lg font-bold text-indigo-700 hover:bg-indigo-50 disabled:opacity-50">+</Press>
      <div className="whitespace-nowrap text-xl font-bold text-slate-900"><span className="text-indigo-700" data-coefficient>{coeff[i]}</span> {show(f)}</div>
      <Press type="button" disabled={locked} onClick={() => pickCoeff(i, -1)} aria-label={tr('Less {what}', { what: f })} className="flex h-9 w-12 items-center justify-center rounded-lg border border-slate-200 bg-white text-lg font-bold text-indigo-700 hover:bg-indigo-50 disabled:opacity-50">−</Press>
    </div>
  );
  const join = (items: React.ReactNode[]) => items.flatMap((x, i) => (i ? [<span key={`p${i}`} className="text-xl font-bold text-slate-400">+</span>, x] : [x]));
  return (
    <LabFrame
      locked={locked}
      stage={
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-3 rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-5">
            {join(r.left.map((f, i) => cell(f, i)))}
            <span className="text-2xl font-bold text-slate-500">→</span>
            {join(r.right.map((f, i) => cell(f, r.left.length + i)))}
          </div>
          <table className="w-full text-sm">
            <thead><tr className="text-xs text-slate-600"><th className="py-1 text-left font-medium">{tr('Atoms')}</th><th className="font-medium">{tr('Reactants')}</th><th className="font-medium">{tr('Products')}</th><th /></tr></thead>
            <tbody>
              {Object.keys(s.left).map((el) => {
                const ok = s.left[el] === s.right[el];
                return (
                  <tr key={el} className="border-t border-slate-100 text-center">
                    <td className="py-1.5 text-left font-bold text-slate-900">{el}</td>
                    <td className="font-mono font-semibold">{s.left[el]}</td>
                    <td className="font-mono font-semibold">{s.right[el]}</td>
                    <td className={ok ? 'font-semibold text-emerald-700' : 'text-rose-700'}>{ok ? tr('equal') : tr('differ')}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p role="status" className={`rounded-xl px-3 py-2.5 text-sm font-semibold ${s.smallest ? 'bg-emerald-50 text-emerald-800' : s.balanced ? 'bg-amber-50 text-amber-800' : 'bg-slate-50 text-slate-600'}`}>
            {s.smallest ? tr('Balanced! As many atoms go in as come out.') : s.balanced ? tr('The atoms are equal, but the coefficients can be divided by the same number.') : tr('Not balanced yet: atoms cannot appear or vanish.')}
          </p>
        </div>
      }
      controls={
        <>
          <Choice label={tr('Reaction')} value={String(v.r)} options={REACTIONS.map((q, i) => ({ id: String(i), label: `${q.left.map(show).join(' + ')} → …` }))} onChange={(i) => set({ r: Number(i), a: 1, b: 1, c: 1, d: 1 })} />
          <LabButton className="w-full" onClick={() => set(Object.fromEntries(r.answer.map((n, i) => [keys[i], n])))}>{tr('Show the answer')}</LabButton>
        </>
      }
    />
  );
};

/* ---------- Reaction rate ---------- */

export const RateLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { T: 298, c: 1, cat: false, playing: false, t: 0 });
  const Ea = v.cat ? 52 : 60;
  const r = useMemo(() => reactionRate(v.c, v.T, Ea), [v.c, v.T, Ea]);
  const plain = reactionRate(v.c, v.T, 60);
  const clock = useClock(v, set, { max: 60, speed: 6 });
  const change = (patch: Partial<typeof v>) => set({ ...patch, playing: false, t: 0 });
  const hill = (peak: number) => (x: number) => {
    // Energy along the reaction: reactants at 0, products at −30.
    const base = -30 / (1 + Math.exp(-(x - 5) * 1.6));
    return base + (peak + 15) * Math.exp(-((x - 5) ** 2) / 2.4);
  };
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={380} label={tr('Concentration against time and the energy of the reaction')}>
          <Plot
            size={[W, 214]}
            x={[0, 60]}
            y={[0, 2.1]}
            xLabel="t (s)"
            yLabel={tr('concentration (mol/L)')}
            lines={[
              ...(v.cat ? [{ f: plain.a, color: '#cbd5e1', dash: true, width: 2 }] : []),
              { f: r.a, color: '#c7d2fe', width: 2 },
              { f: r.a, to: clock.t, color: C.indigo, width: 3, label: 'A' },
              { f: (t) => v.c - r.a(t), to: clock.t, color: C.green, width: 3, label: 'B' },
            ]}
            dots={[{ x: clock.t, y: r.a(clock.t), color: C.indigo }, { x: clock.t, y: v.c - r.a(clock.t), color: C.green }]}
          />
          <Plot
            at={[0, 216]}
            size={[W, 164]}
            x={[0, 10]}
            y={[-40, 75]}
            bareX
            xLabel={tr('course of the reaction')}
            yLabel="E (kJ/mol)"
            lines={[...(v.cat ? [{ f: hill(60), color: '#cbd5e1', dash: true, width: 2 }] : []), { f: hill(v.cat ? 38 : 60), color: C.rose, width: 3, label: v.cat ? tr('with catalyst') : tr('without catalyst') }]}
          />
        </Stage>
      }
      controls={
        <>
          <PlayBar playing={v.playing} onToggle={clock.toggle} onReset={clock.reset} t={clock.t} />
          <Slider label={tr('Temperature')} value={v.T} min={278} max={338} step={5} unit="K" onChange={(T) => change({ T })} />
          <Slider label={tr('Starting concentration of A')} value={v.c} min={0.2} max={2} step={0.1} unit="mol/L" onChange={(c) => change({ c })} />
          <Check label={tr('Add a catalyst')} value={v.cat} onChange={(cat) => change({ cat })} />
        </>
      }
      readouts={
        <>
          <Read k={tr('Rate now')} tone="indigo">{num(r.rate(clock.t), 4)} mol/(L·s)</Read>
          <Read k={tr('Starting rate')}>{num(r.rate(0), 4)} mol/(L·s)</Read>
          <Read k={tr('Half is gone after')}>{num(r.half, 1)} s</Read>
          <Read k={tr('Activation energy')} tone="rose">{v.cat ? tr('lower') : tr('high')}</Read>
        </>
      }
      note={tr('A → B. The rate falls as A is used up. Heat and catalysts speed it up; a catalyst lowers the activation energy and does not change what is made.')}
    />
  );
};

/* ---------- Equilibrium ---------- */

export const EquilibriumLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { T: 320, V: 10, total: 2 });
  // The mixture moves towards the equilibrium of the present conditions; the graph keeps its past.
  const mix = useRef(nitrogenEquilibrium(1, 0, 10, 320));
  // It has been at rest for a while before anything changes.
  const past = useRef<Array<{ a: number; b: number }>>(Array.from({ length: 200 }, () => ({ a: mix.current.n2o4 / 10, b: mix.current.no2 / 10 })));
  const [, draw] = useState(0);
  const eq = nitrogenEquilibrium(v.total / 2, 0, v.V, v.T);
  const target = useRef(eq);
  target.current = eq;
  const vol = useRef(v.V);
  vol.current = v.V;
  const totalNow = useRef(v.total);
  useEffect(() => {
    // Added or removed NO₂: it enters the mixture at once.
    const d = v.total - totalNow.current;
    totalNow.current = v.total;
    mix.current = { ...mix.current, no2: Math.max(0.001, mix.current.no2 + d) };
  }, [v.total]);
  const last = useRef(0);
  useFrames((dt) => {
    const m = mix.current;
    const k = 1 - Math.exp(-dt * 0.9);
    mix.current = { no2: m.no2 + (target.current.no2 - m.no2) * k, n2o4: m.n2o4 + (target.current.n2o4 - m.n2o4) * k, k: target.current.k };
    last.current += dt;
    if (last.current > 0.1) {
      last.current = 0;
      past.current.push({ a: mix.current.n2o4 / vol.current, b: mix.current.no2 / vol.current });
      if (past.current.length > 200) past.current.shift();
    }
    draw((n) => n + 1);
  });
  const m = mix.current;
  const Q = nitrogenQ(m.n2o4, m.no2, v.V);
  const settled = Math.abs(m.no2 - eq.no2) < 0.004 * Math.max(0.2, eq.no2);
  const brown = Math.min(0.85, (m.no2 / v.V) * 5);
  const pts = (key: 'a' | 'b'): Array<[number, number]> => past.current.map((q, i) => [(i - past.current.length) / 10, q[key]]);
  const top = Math.max(0.12, ...past.current.map((q) => Math.max(q.a, q.b))) * 1.2;
  const height = 40 + v.V * 11;
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={350} label={tr('Mixture of N₂O₄ and NO₂ coming to equilibrium')}>
          <rect x={36} y={318 - height} width={150} height={height} fill="#fff7ed" />
          <rect x={36} y={318 - height} width={150} height={height} fill="#9a3412" fillOpacity={brown} />
          <path d="M36 40V318H186V40" fill="none" stroke={C.ink} strokeWidth={4} strokeLinejoin="round" />
          <rect x={39} y={306 - height} width={144} height={12} fill={C.soft} />
          <rect x={105} y={30} width={12} height={Math.max(0, 276 - height)} fill="#94a3b8" />
          <text x={34} y={341} {...ft(12)} fontWeight={600} fill={C.ink}>{tr('NO₂ is brown, N₂O₄ colourless')}</text>
          <Plot at={[206, 0]} size={[430, 322]} x={[-20, 0]} y={[0, top]} xLabel={tr('time (s)')} yLabel="mol/L" lines={[{ pts: pts('a'), color: C.sky, width: 3, label: 'N₂O₄' }, { pts: pts('b'), color: '#9a3412', width: 3, label: 'NO₂' }]} />
        </Stage>
      }
      controls={
        <>
          <Slider label={tr('Volume')} value={v.V} min={2} max={24} unit="L" onChange={(x) => set({ V: x })} />
          <Slider label={tr('Temperature')} value={v.T} min={280} max={380} step={5} unit="K" onChange={(T) => set({ T })} />
          <div className="flex gap-1.5">
            <LabButton className="flex-1" disabled={v.total >= 6} onClick={() => set({ total: v.total + 0.5 })}>{tr('Add NO₂')}</LabButton>
            <LabButton className="flex-1" disabled={v.total <= 1} onClick={() => set({ total: v.total - 0.5 })}>{tr('Remove NO₂')}</LabButton>
          </div>
        </>
      }
      readouts={
        <>
          <Read k={tr('Quotient Q')}>{num(Q, 4)}</Read>
          <Read k="Kc" tone="indigo">{num(eq.k, 4)}</Read>
          <Read k={tr('Direction')} tone={settled ? 'green' : 'amber'}>{settled ? tr('equilibrium') : m.no2 < eq.no2 ? `→ NO₂` : `← N₂O₄`}</Read>
          <Read k="NO₂">{num(m.no2, 2)} mol</Read>
          <Read k="N₂O₄">{num(m.n2o4, 2)} mol</Read>
        </>
      }
      note={tr('N₂O₄(g) ⇌ 2NO₂(g), ΔH > 0. Heat and a bigger volume favour NO₂; a smaller volume favours N₂O₄, which has fewer molecules. Only the temperature changes Kc.')}
    />
  );
};

/* ---------- Titration ---------- */

const INDICATORS = [
  { id: 'ph', label: tr('Phenolphthalein'), from: 8.3, to: 10, a: [255, 255, 255], b: [236, 72, 153] },
  { id: 'btb', label: tr('Bromothymol blue'), from: 6, to: 7.6, a: [250, 204, 21], b: [37, 99, 235] },
  { id: 'mo', label: tr('Methyl orange'), from: 3.1, to: 4.4, a: [239, 68, 68], b: [250, 204, 21] },
] as const;

export const TitrationLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { acid: 'weak', ca: 0.1, va: 25, pka: 4.8, ind: 'ph', vb: 0 });
  const T: Titration = { acid: v.acid === 'strong' ? 'strong' : 'weak', ca: v.ca, va: v.va, cb: 0.1, ka: 10 ** -v.pka };
  const ph = titrationPh(T, v.vb);
  const ve = equivalenceVolume(T);
  const phe = titrationPh(T, ve);
  const ind = INDICATORS.find((q) => q.id === v.ind) ?? INDICATORS[0];
  const mix = Math.min(1, Math.max(0, (ph - ind.from) / (ind.to - ind.from)));
  const col = ind.a.map((x, i) => Math.round(x + (ind.b[i] - x) * mix));
  const colour = `rgb(${col.join(',')})`;
  const clear = ind.id === 'ph' && mix < 0.05;
  const good = titrationPh(T, ve - 0.15) <= ind.to && titrationPh(T, ve + 0.15) >= ind.from;
  const add = (d: number) => set({ vb: Math.round(Math.min(50, Math.max(0, v.vb + d)) * 100) / 100 });
  const change = (patch: Partial<typeof v>) => set({ ...patch, vb: 0 });
  const curve = useMemo(() => Array.from({ length: 501 }, (_, i): [number, number] => [i / 10, titrationPh(T, i / 10)]), [T.acid, T.ca, T.va, T.ka]); // eslint-disable-line react-hooks/exhaustive-deps
  const level = 40 + (v.vb / 50) * 190;
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={390} label={tr('Burette, flask and the pH curve')}>
          <rect x={86} y={20} width={24} height={226} rx={3} fill="#fff" stroke={C.ink} strokeWidth={2} />
          <rect x={88} y={level} width={20} height={Math.max(0, 244 - level)} fill="#bae6fd" />
          {Array.from({ length: 6 }, (_, i) => (
            <g key={i}>
              <line x1={76} x2={86} y1={40 + i * 38} y2={40 + i * 38} stroke={C.ink} />
              <text x={72} y={44 + i * 38} {...ft(11)} fill={C.soft} textAnchor="end">{i * 10}</text>
            </g>
          ))}
          <path d="M94 246H102V262H94Z" fill={C.ink} />
          <text x={122} y={36} {...ft(12)} fontWeight={600} fill={C.ink}>NaOH {num(0.1)} M</text>
          <path d="M86 268V292L38 366A8 8 0 0 0 46 378H150A8 8 0 0 0 158 366L110 292V268" fill="#fff" stroke={C.ink} strokeWidth={2.5} strokeLinejoin="round" />
          <path d="M66 322L40 363A8 8 0 0 0 47 375H149A8 8 0 0 0 156 363L130 322Z" fill={clear ? '#f1f5f9' : colour} fillOpacity={clear ? 0.9 : 0.75} data-flask={colour} />
          <Plot
            at={[176, 6]}
            size={[460, 378]}
            x={[0, 50]}
            y={[0, 14]}
            xLabel={tr('volume of NaOH (mL)')}
            yLabel="pH"
            lines={[{ pts: curve, color: '#c7d2fe', width: 2 }, { pts: curve.filter((q) => q[0] <= v.vb), color: C.indigo, width: 3.2 }]}
            marks={[{ y: ind.from, color: '#cbd5e1' }, { y: ind.to, color: '#cbd5e1', label: ind.label }, ...(v.vb >= ve - 0.01 ? [{ x: ve, color: C.green, label: tr('equivalence point') }] : [])]}
            dots={[{ x: v.vb, y: ph, color: C.rose, drag: locked ? undefined : { label: tr('Volume added: move the point'), step: 1, to: (x) => set({ vb: snap(x, 0, 50, 0.1) }) } }]}
          />
        </Stage>
      }
      controls={
        <>
          <div>
            <div className="mb-1 text-xs font-medium text-slate-700">{tr('Add NaOH')}</div>
            <div className="flex gap-1.5">
              <LabButton primary className="flex-1" onClick={() => add(5)}>5 mL</LabButton>
              <LabButton primary className="flex-1" onClick={() => add(1)}>1 mL</LabButton>
              <LabButton primary className="flex-1" onClick={() => add(0.1)}>{tr('drop')}</LabButton>
            </div>
          </div>
          <Slider label={tr('Volume added')} value={v.vb} min={0} max={50} step={0.1} unit="mL" onChange={(vb) => set({ vb })} />
          <Choice label={tr('Acid')} value={v.acid as 'strong' | 'weak'} options={[{ id: 'strong', label: tr('Strong (HCl)') }, { id: 'weak', label: tr('Weak (HA)') }]} onChange={(acid) => change({ acid })} />
          <Slider label={tr('Concentration of the acid')} value={v.ca} min={0.05} max={0.18} step={0.01} unit="mol/L" onChange={(ca) => change({ ca })} />
          {v.acid === 'weak' && <Slider label="pKa" value={v.pka} min={3} max={8} step={0.1} onChange={(pka) => change({ pka })} />}
          <Choice label={tr('Indicator')} value={v.ind as (typeof INDICATORS)[number]['id']} options={INDICATORS.map((q) => ({ id: q.id, label: q.label }))} onChange={(x) => set({ ind: x })} />
        </>
      }
      readouts={
        <>
          <Read k="pH" tone="rose">{num(ph)}</Read>
          <Read k={tr('Equivalence at')} tone="green">{num(ve, 1)} mL · pH {num(phe, 1)}</Read>
          <Read k={tr('Right indicator?')} tone={good ? 'green' : 'amber'}>{good ? tr('yes') : tr('no')}</Read>
        </>
      }
      note={good ? tr('The indicator changes colour on the steep part of the curve, so its end point is the equivalence point.') : tr('This indicator changes colour away from the equivalence point: the result would be wrong.')}
    />
  );
};

