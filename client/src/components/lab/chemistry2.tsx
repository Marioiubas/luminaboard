import React from 'react';
import { FAMILIES, SOLUTES, buffer, calorimeter, dilute, mix, organic, organicName, type Family } from '@shared/lab/models2';
import { getLang, t as tr } from '../../i18n';
import { Ans, useAnswer, C, Choice, LabButton, LabFrame, Plot, Read, Slider, Stage, ft, num, sub, useLab, type LabProps } from './kit';

const W = 640;
const lang = getLang() === 'el' ? 'el' : 'en';

/** A beaker of `ml` out of `most`, its colour as strong as the solution. */
const Beaker: React.FC<{ x: number; y: number; w: number; h: number; full: number; color: string; dots?: number; label?: string; below?: string }> = ({ x, y, w, h, full, color, dots = 0, label, below }) => {
  const level = Math.min(1, full) * (h - 14);
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x={3} y={h - level - 2} width={w - 6} height={level} fill={color} />
      <path d={`M-5 0Q0 0 0 6V${h - 8}Q0 ${h} 8 ${h}H${w - 8}Q${w} ${h} ${w} ${h - 8}V6Q${w} 0 ${w + 5} 0`} fill="none" stroke={C.soft} strokeWidth={3} />
      {Array.from({ length: dots }, (_, i) => <circle key={i} cx={10 + ((0.5 + i * 0.7548777) % 1) * (w - 20)} cy={h - 9 - ((0.5 + i * 0.5698403) % 1) * Math.max(4, level - 14)} r={3} fill={C.violet} />)}
      {label && <text x={w / 2} y={-12} {...ft(13)} fontWeight={700} fill={C.ink} textAnchor="middle">{label}</text>}
      {below && <text x={w / 2} y={h + 21} {...ft(13)} fontWeight={600} fill={C.ink} textAnchor="middle">{below}</text>}
    </g>
  );
};
const tint = (c: number) => `rgba(124,58,237,${Math.min(0.75, 0.06 + c * 0.17).toFixed(3)})`;

/* ---------- Solutions ---------- */

export const SolutionLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { mode: 'dilute', c1: 2, v1: 100, w: 100, c2: 0.5, v2: 200 });
  const d = dilute(v.c1, v.v1, v.w), m = mix(v.c1, v.v1, v.c2, v.v2);
  const mixing = v.mode === 'mix';
  const c = mixing ? m.c : d.c2, total = mixing ? m.v : d.v2, n = mixing ? m.n : d.n;
  const answer = useAnswer();
  // One dot for so many particles that a full beaker is not a blur.
  const dots = (mol: number) => Math.round(mol * 80);
  const M = (x: number) => `${num(x)} M`;
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={370} label={mixing ? tr('Two solutions are mixed') : tr('Water is added to a solution')}>
          <Beaker x={26} y={90} w={130} h={200} full={v.v1 / 420} color={tint(v.c1)} dots={dots((v.c1 * v.v1) / 1000)} label={M(v.c1)} below={`${num(v.v1)} mL`} />
          <text x={187} y={205} {...ft(30)} fontWeight={700} fill={C.soft} textAnchor="middle">+</text>
          <Beaker x={218} y={90} w={130} h={200} full={(mixing ? v.v2 : v.w) / 420} color={mixing ? tint(v.c2) : 'rgba(56,189,248,0.16)'} dots={mixing ? dots((v.c2 * v.v2) / 1000) : 0} label={mixing ? M(v.c2) : tr('water')} below={`${num(mixing ? v.v2 : v.w)} mL`} />
          <text x={380} y={205} {...ft(30)} fontWeight={700} fill={C.soft} textAnchor="middle">→</text>
          <Beaker x={414} y={50} w={196} h={240} full={total / 840} color={tint(c)} dots={dots(n)} label={answer(M(c))} below={`${num(total)} mL`} />
        </Stage>
      }
      controls={
        <>
          <Choice value={v.mode as 'dilute' | 'mix'} options={[{ id: 'dilute', label: tr('Dilution') }, { id: 'mix', label: tr('Mixing') }]} onChange={(mode) => set({ mode })} />
          <Slider label={tr('Concentration c₁')} value={v.c1} min={0.1} max={4} step={0.1} unit="M" onChange={(c1) => set({ c1 })} />
          <Slider label={tr('Volume V₁')} value={v.v1} min={10} max={400} step={10} unit="mL" onChange={(v1) => set({ v1 })} />
          {mixing ? (
            <>
              <Slider label={tr('Concentration c₂')} value={v.c2} min={0} max={4} step={0.1} unit="M" onChange={(c2) => set({ c2 })} />
              <Slider label={tr('Volume V₂')} value={v.v2} min={10} max={400} step={10} unit="mL" onChange={(v2) => set({ v2 })} />
            </>
          ) : <Slider label={tr('Water added')} value={v.w} min={0} max={400} step={10} unit="mL" onChange={(w) => set({ w })} />}
        </>
      }
      readouts={
        <>
          <Read k={tr('Dissolved substance n')} tone="violet">{num(n, 3)} mol</Read>
          <Read k={tr('Final volume')}>{num(total)} mL</Read>
          <Read k={tr('Final concentration')} tone="indigo">{num(c, 3)} M</Read>
        </>
      }
      note={mixing ? tr('Of the same substance, the moles add up: c₁V₁ + c₂V₂ = c·V. The result is always between the two concentrations.') : tr('Water changes the volume, not the amount of dissolved substance: c₁V₁ = c₂V₂. The dots are as many before and after.')}
    />
  );
};

/* ---------- Organic compounds ---------- */

const FAMILY_NAMES: Record<Family, string> = { alkane: tr('Alkanes'), alkene: tr('Alkenes'), alkyne: tr('Alkynes'), alcohol: tr('Alcohols'), aldehyde: tr('Aldehydes'), acid: tr('Carboxylic acids') };
const GENERAL: Record<Family, string> = { alkane: 'CᵥH₂ᵥ₊₂', alkene: 'CᵥH₂ᵥ', alkyne: 'CᵥH₂ᵥ₋₂', alcohol: 'CᵥH₂ᵥ₊₁OH', aldehyde: 'CᵥH₂ᵥO', acid: 'CᵥH₂ᵥO₂' };
const GROUPS: Record<Family, string> = { alkane: '—', alkene: 'C=C', alkyne: 'C≡C', alcohol: '−OH', aldehyde: '−CHO', acid: '−COOH' };

export const OrganicLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { family: 'alcohol', n: 2 });
  const f = (v.family in FAMILIES ? v.family : 'alkane') as Family;
  const n = Math.max(FAMILIES[f].min, v.n);
  const answer = useAnswer();
  const o = organic(f, n);
  const [k, o2, co2, w] = o.burn;
  const gap = Math.min(76, 540 / (n + 1.6));
  const end = f === 'alcohol' || f === 'aldehyde' || f === 'acid';
  const x0 = W / 2 - ((n - 1 + (end ? 0.8 : 0)) * gap) / 2;
  const y = 165;
  const R = Math.min(17, gap * 0.25), r = R * 0.72;
  type Atom = { x: number; y: number; el: 'C' | 'H' | 'O' };
  const atoms: Atom[] = [], bonds: Array<[number, number, number, number, number]> = [];
  const bond = (a: [number, number], b: [number, number], times = 1) => bonds.push([...a, ...b, times]);
  const chain = f === 'alkene' ? 2 : f === 'alkyne' ? 3 : 1;
  for (let i = 0; i < n; i++) {
    const x = x0 + i * gap;
    atoms.push({ x, y, el: 'C' });
    if (i) bond([x - gap, y], [x, y], i === 1 ? chain : 1);
    const last = i === n - 1;
    let free = 4 - (i ? (i === 1 ? chain : 1) : 0) - (last ? 0 : i === 0 ? chain : 1);
    if (last && f === 'alcohol') {
      atoms.push({ x: x + gap, y, el: 'O' }, { x: x + gap * 1.62, y, el: 'H' });
      bond([x, y], [x + gap, y]);
      bond([x + gap, y], [x + gap * 1.62, y]);
      free -= 1;
    }
    if (last && (f === 'aldehyde' || f === 'acid')) {
      const up: [number, number] = [x + gap * 0.72, y - gap * 0.78], down: [number, number] = [x + gap * 0.72, y + gap * 0.78];
      atoms.push({ x: up[0], y: up[1], el: 'O' }, { x: down[0], y: down[1], el: f === 'acid' ? 'O' : 'H' });
      bond([x, y], up, 2);
      bond([x, y], down);
      free -= 3;
      if (f === 'acid') {
        atoms.push({ x: down[0] + gap * 0.62, y: down[1], el: 'H' });
        bond(down, [down[0] + gap * 0.62, down[1]]);
      }
    }
    const reach = gap * 0.8;
    const spots: Array<[number, number]> = [[x, y - reach], [x, y + reach]];
    if (i === 0) spots.push([x - reach, y]);
    if (last && !end) spots.push([x + reach, y]);
    // A lone hydrogen stands straight out where there is room for it.
    if (free === 1 && f === 'alkyne' && !(i > 0 && !last)) spots.reverse();
    for (const s of spots.slice(0, free)) {
      atoms.push({ x: s[0], y: s[1], el: 'H' });
      bond([x, y], s);
    }
  }
  const paint = { C: C.ink, H: '#e2e8f0', O: C.rose };
  const name = organicName(f, n, lang);
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={360} label={tr('Structure of {name}', { name: answer(name) })}>
          {bonds.map(([x1, y1, x2, y2, times], i) => {
            const len = Math.hypot(x2 - x1, y2 - y1), nx = -(y2 - y1) / len, ny = (x2 - x1) / len;
            return Array.from({ length: times }, (_, t) => {
              const s = (t - (times - 1) / 2) * Math.max(5, R * 0.5);
              return <line key={`${i}-${t}`} x1={x1 + nx * s} y1={y1 + ny * s} x2={x2 + nx * s} y2={y2 + ny * s} stroke={C.soft} strokeWidth={3} />;
            });
          })}
          {atoms.map((a, i) => (
            <g key={i}>
              <circle cx={a.x} cy={a.y} r={a.el === 'H' ? r : R} fill={paint[a.el]} stroke="#fff" strokeWidth={1.5} />
              <text x={a.x} y={a.y + 0.5} fontSize={a.el === 'H' ? r * 1.15 : R * 1.05} fontWeight={700} fill={a.el === 'H' ? C.ink : '#fff'} textAnchor="middle" dominantBaseline="central">{a.el}</text>
            </g>
          ))}
          <text x={W / 2} y={34} {...ft(22)} fontWeight={800} fill={C.indigo} textAnchor="middle"><Ans>{name}</Ans></text>
          <text x={W / 2} y={318} {...ft(15)} fontWeight={600} fill={C.ink} textAnchor="middle"><Ans>{`${k > 1 ? k : ''}${sub(o.formula)} + ${o2 > 1 ? o2 : ''}O₂ → ${co2 > 1 ? co2 : ''}CO₂ + ${w > 1 ? w : ''}H₂O`}</Ans></text>
          <text x={W / 2} y={341} {...ft(12)} fill={C.soft} textAnchor="middle">{tr('complete combustion')}</text>
        </Stage>
      }
      controls={
        <>
          <Choice label={tr('Family')} value={f} options={(Object.keys(FAMILIES) as Family[]).map((id) => ({ id, label: FAMILY_NAMES[id] }))} onChange={(family) => set({ family, n: Math.max(FAMILIES[family].min, v.n) })} />
          <Slider label={tr('Carbon atoms')} value={n} min={FAMILIES[f].min} max={8} onChange={(x) => set({ n: x })} />
        </>
      }
      readouts={
        <>
          <Read k={tr('Name')} tone="indigo">{name}</Read>
          <Read k={tr('Molecular formula')}>{sub(o.formula)}</Read>
          <Read k={tr('General formula')}>{GENERAL[f]}</Read>
          <Read k={tr('Characteristic group')} tone="rose">{GROUPS[f]}</Read>
          <Read k={tr('Relative molecular mass')}>{num(o.mass)}</Read>
        </>
      }
      note={tr('The first part of the name counts the carbon atoms, the second says whether they are joined by single, double or triple bonds, and the ending gives the family.')}
    />
  );
};

/* ---------- Calorimeter ---------- */

export const CalorimetryLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { salt: 'naoh', g: 4, w: 100, T0: 20 });
  const s = SOLUTES.find((x) => x.id === v.salt) ?? SOLUTES[0];
  const r = calorimeter(s.dH, s.M, v.g, v.w, v.T0);
  const top = 90, low = -15;
  const Y = (T: number) => 280 - ((Math.max(low, Math.min(top, T)) - low) / (top - low)) * 220;
  const warm = r.dT > 0;
  const stop = r.T > 100 || r.T < 0;
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={370} label={tr('A solid dissolves in water inside a calorimeter')}>
          <rect x={48} y={90} width={190} height={210} rx={14} fill="#f1f5f9" stroke={C.soft} strokeWidth={3} />
          <rect x={66} y={108} width={154} height={176} rx={8} fill="#fff" stroke={C.line} strokeWidth={2} />
          <rect x={68} y={282 - v.w * 0.68} width={150} height={v.w * 0.68} rx={6} fill={warm ? `rgba(225,29,72,${Math.min(0.45, 0.08 + r.dT / 90).toFixed(2)})` : `rgba(2,132,199,${Math.min(0.5, 0.12 - r.dT / 40).toFixed(2)})`} />
          <rect x={40} y={78} width={206} height={16} rx={6} fill={C.soft} />
          {Array.from({ length: Math.round(v.g * 1.6) }, (_, i) => <circle key={i} cx={78 + ((i * 47.3) % 130)} cy={274 - ((i * 0.618) % 1) * Math.max(8, v.w * 0.6 - 10)} r={2.6} fill={C.violet} />)}
          <text x={143} y={327} {...ft(14)} fontWeight={700} fill={C.ink} textAnchor="middle">{sub(s.formula)} · {num(v.g, 1)} g</text>
          <rect x={184} y={40} width={12} height={226} rx={6} fill="#fff" stroke={C.soft} strokeWidth={2} />
          <rect x={187} y={Y(r.T)} width={6} height={262 - Y(r.T)} fill={C.rose} />
          <circle cx={190} cy={262} r={10} fill={C.rose} />
          <Plot at={[290, 0]} size={[350, 366]} x={[0, 10]} y={[low, top]} bareX xLabel={tr('time')} yLabel="θ (°C)" lines={[{ f: (t) => (t < 2 ? v.T0 : v.T0 + r.dT * (1 - Math.exp(-(t - 2) * 1.6))), color: warm ? C.rose : C.sky, width: 3 }, { f: () => v.T0, color: '#94a3b8', dash: true, width: 1.5 }]} />
        </Stage>
      }
      controls={
        <>
          <Choice label={tr('Substance')} value={v.salt} options={SOLUTES.map((x) => ({ id: x.id as string, label: sub(x.formula) }))} onChange={(salt) => set({ salt })} />
          <Slider label={tr('Mass of the solid')} value={v.g} min={0.5} max={15} step={0.5} unit="g" onChange={(g) => set({ g })} />
          <Slider label={tr('Water')} value={v.w} min={50} max={250} step={10} unit="g" onChange={(w) => set({ w })} />
          <Slider label={tr('Starting temperature')} value={v.T0} min={5} max={40} unit="°C" onChange={(T0) => set({ T0 })} />
        </>
      }
      readouts={
        <>
          <Read k={tr('Amount n')}>{num(r.n, 3)} mol</Read>
          <Read k={tr('Change of temperature Δθ')} tone={warm ? 'rose' : 'sky'}>{num(r.dT, 1)} °C</Read>
          <Read k={tr('Final temperature')}>{num(r.T, 1)} °C</Read>
          <Read k={tr('Heat to the solution q')}>{num(r.q)} kJ</Read>
          <Read k={tr('Enthalpy of solution ΔH')} tone="indigo">{num(s.dH, 1)} kJ/mol</Read>
        </>
      }
      note={stop ? tr('In reality the water would boil or freeze before this: use less solid or more water.') : warm ? tr('It gives out heat (exothermic, ΔH < 0): the solution warms up. q = m·c·Δθ with c = 4.18 J/(g·°C).') : tr('It takes in heat (endothermic, ΔH > 0): the solution cools down. Instant cold packs work like this.')}
    />
  );
};

/* ---------- Buffer ---------- */

export const BufferLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { acid: 0.1, salt: 0.1, V: 1, add: 0 });
  // `add` in mmol: negative is HCl, positive NaOH.
  const now = buffer(v.acid, v.salt, v.V, v.add / 1000);
  const start = buffer(v.acid, v.salt, v.V, 0);
  const most = 150;
  const add = (d: number) => set({ add: Math.max(-most, Math.min(most, v.add + d)) });
  const cup = (x: number, label: string, pH: number, color: string) => (
    <g>
      <Beaker x={x} y={60} w={120} h={130} full={0.75} color={`hsl(${Math.round(Math.max(0, Math.min(280, pH * 20)))} 75% 62% / .55)`} label={label} />
      <text x={x + 60} y={150} {...ft(22)} fontWeight={800} fill={C.ink} textAnchor="middle"><Ans>{num(pH, 2)}</Ans></text>
      <text x={x + 60} y={212} {...ft(12.5)} fontWeight={600} fill={color} textAnchor="middle"><Ans>{tr('change {d}', { d: `${pH - (x < 100 ? start.pH : 7) >= 0 ? '+' : ''}${num(pH - (x < 100 ? start.pH : 7), 2)}` })}</Ans></text>
    </g>
  );
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={400} label={tr('The same acid or base in a buffer and in plain water')}>
          {cup(24, tr('Buffer'), now.pH, C.indigo)}
          {cup(172, tr('Water'), now.water, C.rose)}
          <g transform="translate(24 260)">
            {([['CH₃COOH', now.acid, C.rose], ['CH₃COONa', now.salt, C.sky]] as const).map(([name, n, color], i) => (
              <g key={name} transform={`translate(0 ${i * 48})`}>
                <text {...ft(12.5)} fontWeight={600} fill={C.ink}>{name}: {num(n, 3)} mol</text>
                <rect y={8} width={268} height={14} rx={4} fill="#f1f5f9" />
                <rect y={8} width={Math.min(268, (n / Math.max(0.05, v.acid + v.salt)) * 268)} height={14} rx={4} fill={color} />
              </g>
            ))}
          </g>
          <Plot at={[320, 0]} size={[320, 398]} x={[-most, most]} y={[0, 14]} xLabel="← HCl · NaOH → (mmol)" yLabel="pH" lines={[{ f: (x) => buffer(v.acid, v.salt, v.V, x / 1000).water, color: '#fda4af', width: 2 }, { f: (x) => buffer(v.acid, v.salt, v.V, x / 1000).pH, color: C.indigo, width: 3 }]} dots={[{ x: v.add, y: now.pH, color: C.indigo }, { x: v.add, y: now.water, color: C.rose }]} />
        </Stage>
      }
      controls={
        <>
          <div className="grid grid-cols-2 gap-1.5">
            <LabButton disabled={v.add <= -most} onClick={() => add(-10)}>+10 mmol HCl</LabButton>
            <LabButton disabled={v.add >= most} onClick={() => add(10)}>+10 mmol NaOH</LabButton>
          </div>
          <Slider label={tr('Added: HCl (−) or NaOH (+)')} value={v.add} min={-most} max={most} step={5} unit="mmol" onChange={(x) => set({ add: x })} />
          <Slider label={tr('Acid CH₃COOH')} value={v.acid} min={0.01} max={0.5} step={0.01} unit="mol" onChange={(acid) => set({ acid })} />
          <Slider label={tr('Salt CH₃COONa')} value={v.salt} min={0.01} max={0.5} step={0.01} unit="mol" onChange={(salt) => set({ salt })} />
          <Slider label={tr('Volume')} value={v.V} min={0.5} max={5} step={0.5} unit="L" onChange={(x) => set({ V: x })} />
        </>
      }
      readouts={
        <>
          <Read k={tr('pH of the buffer')} tone="indigo">{num(now.pH)}</Read>
          <Read k={tr('pH of the water')} tone="rose">{num(now.water)}</Read>
          <Read k={tr('Salt / acid ratio')}>{now.acid > 0 ? num(now.salt / now.acid) : '—'}</Read>
          <Read k="pKa">{num(4.76)}</Read>
        </>
      }
      note={now.holds ? tr('The acid takes care of added base, the salt of added acid, so the pH hardly moves: pH = pKa + log(c salt / c acid).') : tr('One of the two has run out: the buffer no longer works and the pH jumps.')}
    />
  );
};
