import React, { useEffect } from 'react';
import { REACTIONS, equilibrium, phWork, quotient, type Leftover, type Pair, type Solute } from '@shared/lab/chem';
import { getLang, t as tr } from '../../i18n';
import { richTextToHtml } from '../../utils/latex';
import { Bench, C, Choice, LabButton, LabFrame, Pick, Read, Slider, Stage, ft, num, sub, useLab, type LabProps } from './kit';

/** Chemistry worked with tables, the way it is written in an exam. */

const size = (n: number) => ({ fontSize: `calc(${n}px * var(--lab-text, 1))` });
const comma = getLang() === 'el';
/** A number inside a formula: 0,00002 → 2·10^{-5}. */
const tx = (v: number, digits = 4): string => {
  if (v !== 0 && Math.abs(v) < 0.01) {
    const e = Math.floor(Math.log10(Math.abs(v)) + 1e-9), m = Number((v / 10 ** e).toFixed(2));
    return `${m === 1 ? '' : `${m === -1 ? '-' : `${tx(m, 2)} \\cdot `}`}10^{${e}}`;
  }
  const s = String(Number(v.toFixed(digits)) + 0);
  return comma ? s.replace('.', '{,}') : s;
};
const chem = (f: string) => `\\mathrm{${f.replace(/\d+/g, (d) => `_{${d}}`)}}`;

const Line: React.FC<{ text: string }> = ({ text }) => <p className="overflow-x-auto overflow-y-hidden py-0.5" dangerouslySetInnerHTML={{ __html: richTextToHtml(text) }} />;

/** Rows with a name and a cell for each substance; `null` leaves a cell empty. Results can be hidden. */
const Moles: React.FC<{ heads: string[]; arrow: number; rows: Array<{ name: string; cells: Array<string | null>; result?: boolean; strong?: boolean }>; caption: string; arrowText?: string }> = ({ heads, arrow, rows, caption, arrowText = '⇌' }) => {
  const { hidden } = React.useContext(Bench);
  const sign = (i: number) => (i === 0 ? '' : i === arrow ? arrowText : '+');
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white" data-mole-table>
      <table className="w-full border-collapse text-center text-slate-900" style={size(13)}>
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-slate-300 bg-slate-50">
            <th scope="col" className="border-r border-slate-300 w-28 px-2 py-2 text-left font-medium text-slate-600">{caption}</th>
            {heads.flatMap((h, i) => [...(i ? [<th key={`s${i}`} aria-hidden className={`px-0.5 font-medium ${i === arrow ? 'text-indigo-700' : 'text-slate-500'}`}>{sign(i)}</th>] : []), <th key={i} scope="col" className="whitespace-nowrap px-1.5 py-2 font-semibold">{h}</th>])}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.name} className={`border-b border-slate-200 last:border-b-0 ${r.strong ? 'bg-indigo-50/60 font-semibold' : ''}`}>
              <th scope="row" className="border-r border-slate-300 px-2 py-1.5 text-left font-medium text-slate-700">{r.name}</th>
              {r.cells.flatMap((c, i) => [...(i ? [<td key={`s${i}`} />] : []), <td key={i} className="whitespace-nowrap px-1.5 py-1.5 tabular-nums">{c === null ? <span className="text-slate-400">–</span> : hidden && r.result ? '?' : c}</td>])}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

const Steps: React.FC<{ items: Array<{ title: string; lines: string[]; bad?: boolean }> }> = ({ items }) => {
  const { hidden } = React.useContext(Bench);
  return (
    <ol className="space-y-2" data-lab-steps>
      {items.map((b, i) => (
        <li key={b.title} className={`rounded-xl border px-3 py-2 ${b.bad ? 'border-amber-300 bg-amber-50' : 'border-slate-200 bg-white'}`}>
          <h4 className="font-semibold text-slate-900" style={size(13)}><span className="mr-1.5 text-indigo-700">{i + 1}.</span>{b.title}</h4>
          <div className="mt-0.5 leading-relaxed text-slate-700" style={size(13)}>{hidden ? '?' : b.lines.map((l, k) => <Line key={k} text={l} />)}</div>
        </li>
      ))}
    </ol>
  );
};

/** The table and its steps are results: they can be hidden. */
const useReadings = () => { const { onUse } = React.useContext(Bench); useEffect(() => onUse?.('readings'), [onUse]); };

/* ---------- Gas equilibrium ---------- */

const KS = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 4, 9, 16, 25, 36, 49, 64, 100];

export const EquilibriumTableLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { r: 'hi', n1: 1, n2: 1, n3: 0, n4: 0, V: 10, k: 14 });
  useReadings();
  const { hidden } = React.useContext(Bench);
  const r = REACTIONS.find((x) => x.id === v.r) ?? REACTIONS[0];
  const all = [...r.left, ...r.right];
  const keys = ['n1', 'n2', 'n3', 'n4'] as const;
  const start = all.map((_, i) => Math.max(0, v[keys[i]]));
  const V = Math.max(0.1, v.V);
  const K = KS[Math.min(KS.length - 1, Math.max(0, Math.round(v.k)))];
  const q0 = quotient(r, start, V);
  // Neither side is whole: nothing can happen.
  const dead = Number.isNaN(q0);
  const e = dead ? null : equilibrium(r, start, V, K);
  const names = all.map(([, f]) => sub(f));
  const L = r.left.length;
  const x = Math.abs(e?.x ?? 0);
  const right = e?.way !== 'left';
  const term = (i: number) => { const plus = (i >= L) === right; const k = all[i][0]; return `${plus ? '+' : '−'} ${k > 1 ? k : ''}x`; };
  const inK = (i: number) => { const [k] = all[i]; const plus = (i >= L) === right; return `\\left(\\dfrac{${start[i] ? `${tx(start[i])} ${plus ? '+' : '-'} ` : ''}${k > 1 ? k : ''}x}{${tx(V)}}\\right)${k > 1 ? `^{${k}}` : ''}`; };
  const law = `K_c = \\dfrac{${r.right.map(([k, f]) => `[${chem(f)}]${k > 1 ? `^{${k}}` : ''}`).join('')}}{${r.left.map(([k, f]) => `[${chem(f)}]${k > 1 ? `^{${k}}` : ''}`).join('')}}`;
  const most = Math.max(0.1, ...start, ...(e?.end ?? []));
  const w = 560 / all.length;
  const way = !e ? '—' : e.way === 'still' ? tr('already at equilibrium') : e.way === 'right' ? tr('to the right') : tr('to the left');
  const steps = !e ? [] : [
    { title: tr('Which way it goes'), lines: [`$Q_c = ${Number.isFinite(e.q) ? tx(e.q) : '\\infty'}$, $K_c = ${tx(K)}$`, e.way === 'still' ? tr('They are equal: this is already an equilibrium.') : e.way === 'right' ? tr('Q is smaller than K: the reaction goes to the right.') : tr('Q is larger than K: the reaction goes to the left.')] },
    ...(e.way === 'still' ? [] : [
      { title: tr('The equation for x'), lines: [`$${law}$`, `$${tx(K)} = \\dfrac{${r.right.map((_, i) => inK(L + i)).join('')}}{${r.left.map((_, i) => inK(i)).join('')}}$`, `$x = ${tx(x)}$ mol`] },
      { title: tr('Check'), lines: [all.map(([, f], i) => `$[${chem(f)}] = ${tx(e.end[i] / V)}$ M`).join(', '), `$Q_c = ${tx(quotient(r, e.end, V))}$`] },
    ]),
    ...(e.yield === null ? [] : [{ title: tr('Yield'), lines: [tr('What was made, over what would be made if the reaction went to the end:'), `$\\alpha = \\dfrac{${tx(x)}}{${tx(x / e.yield)}} = ${tx(100 * e.yield, 1)}\\%$`] }]),
  ];
  const keep = () => e && set(Object.fromEntries(e.end.map((n, i) => [keys[i], Number(n.toFixed(4))])) as Partial<typeof v>);
  return (
    <LabFrame
      locked={locked}
      stage={
        <>
          <Moles
            caption="mol" arrow={L} heads={all.map(([k], i) => `${k > 1 ? k : ''}${names[i]}`)}
            rows={[
              { name: tr('Initially'), cells: start.map((n) => num(n, 4)) },
              { name: tr('Change'), cells: all.map((_, i) => (e && e.way !== 'still' ? term(i) : null)) },
              { name: tr('Equilibrium'), cells: all.map((_, i) => (e ? num(e.end[i], 4) : null)), result: true, strong: true },
              { name: tr('Equilibrium (M)'), cells: all.map((_, i) => (e ? num(e.end[i] / V, 4) : null)), result: true },
            ]}
          />
          <Stage w={640} h={210} label={tr('Moles at the start and at equilibrium')}>
            {all.map((_, i) => {
              const h = (n: number) => (n / most) * 140;
              const mid = 40 + w * (i + 0.5);
              const color = i < L ? C.sky : C.rose;
              return (
                <g key={i}>
                  <rect x={mid - 34} y={172 - h(start[i])} width={30} height={h(start[i])} rx={3} fill="#fff" stroke={color} strokeWidth={2} strokeDasharray="4 3" />
                  {e && !hidden && <rect x={mid + 4} y={172 - h(e.end[i])} width={30} height={h(e.end[i])} rx={3} fill={color} />}
                  <text x={mid} y={194} {...ft(14)} fontWeight={700} fill={C.ink} textAnchor="middle">{names[i]}</text>
                </g>
              );
            })}
            <line x1={30} x2={610} y1={172} y2={172} stroke={C.line} strokeWidth={1.5} />
          </Stage>
        </>
      }
      work={dead ? <p role="status" className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-slate-800">{tr('Put in all the substances of one side, or nothing can react.')}</p> : <Steps items={steps} />}
      controls={
        <>
          <Pick label={tr('Reaction')} value={r.id} groups={[{ options: REACTIONS.map((x) => ({ id: x.id, label: `${x.left.map(([k, f]) => `${k > 1 ? k : ''}${sub(f)}`).join(' + ')} ⇌ ${x.right.map(([k, f]) => `${k > 1 ? k : ''}${sub(f)}`).join(' + ')}` })) }]} onChange={(id) => set({ r: id })} />
          {all.map(([, f], i) => <Slider key={`${r.id}${f}`} label={`n(${sub(f)})`} value={start[i]} min={0} max={5} step={0.1} unit="mol" onChange={(n) => set({ [keys[i]]: n } as Partial<typeof v>)} />)}
          <Slider label={tr('Volume')} value={V} min={1} max={20} step={0.5} unit="L" onChange={(n) => set({ V: n })} />
          <Slider label="Kc" value={Math.round(v.k)} min={0} max={KS.length - 1} show={num(K, 2)} onChange={(k) => set({ k })} />
          <LabButton onClick={keep} disabled={!e || e.way === 'still'} className="w-full">{tr('Go on from this equilibrium')}</LabButton>
        </>
      }
      readouts={
        <>
          <Read k="Qc">{Number.isFinite(q0) ? num(q0, 4) : dead ? '—' : '∞'}</Read>
          <Read k={tr('Direction')} tone="indigo">{way}</Read>
          <Read k="x">{e ? `${num(x, 4)} mol` : '—'}</Read>
          <Read k={tr('Yield')} tone="green">{e?.yield ? `${num(100 * e.yield, 1)}%` : '—'}</Read>
        </>
      }
      note={tr('Everything is a gas and the temperature is constant. Keep an equilibrium, then change the volume or add something: a new one is worked out.')}
    />
  );
};

/* ---------- Acids and bases ---------- */

const NAMES: Record<Pair, Record<Solute, string>> = {
  acid: { acid: 'HCl', base: 'NaOH', weak: 'HA', salt: 'NaA', water: 'H2O' },
  base: { acid: 'HCl', base: 'NaOH', weak: 'B', salt: 'BHCl', water: 'H2O' },
};
const KINDS: Solute[] = ['weak', 'salt', 'acid', 'base', 'water'];
const isKind = (s: string): s is Solute => (KINDS as string[]).includes(s);
/** What reacts with what, and what comes out, in the names above. */
const REACTS = { strong: ['base', 'acid', null], 'weak-base': ['weak', 'base', 'salt'], 'salt-acid': ['salt', 'acid', 'weak'], 'weak-acid': ['weak', 'acid', 'salt'], 'salt-base': ['salt', 'base', 'weak'] } as const;

export const AcidTableLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { pair: 'acid', pk: 5, a: 'weak', ca: 0.2, va: 500, b: 'base', cb: 0.1, vb: 500 });
  useReadings();
  const pair: Pair = v.pair === 'base' ? 'base' : 'acid';
  const a = isKind(v.a) ? v.a : 'weak', b = isKind(v.b) ? v.b : 'base';
  const K = 10 ** -v.pk;
  const w = phWork(pair, K, { what: a, c: Math.max(0, v.ca), v: Math.max(1, v.va) / 1000 }, { what: b, c: Math.max(0, v.cb), v: Math.max(0, v.vb) / 1000 });
  const name = (s: Solute) => sub(NAMES[pair][s]);
  const salt = tr('salt');
  const weakK = pair === 'acid' ? 'K_a' : 'K_b', saltK = pair === 'acid' ? 'K_b' : 'K_a';
  const ion = w.ion === 'H' ? '[\\mathrm{H_3O^+}]' : '[\\mathrm{OH^-}]';
  const HA = pair === 'acid' ? 'HA' : 'B', A = pair === 'acid' ? 'A^-' : 'BH^+';
  const KIND: Record<Leftover, string> = {
    'strong-acid': tr('strong acid left over'), 'strong-base': tr('strong base left over'), weak: pair === 'acid' ? tr('weak acid') : tr('weak base'),
    salt: pair === 'acid' ? tr('salt, a basic solution') : tr('salt, an acidic solution'), buffer: tr('buffer solution'), neutral: tr('neutral'),
  };
  const R = w.reaction ? REACTS[w.reaction.of] : null;
  // One ionisation decides the pH: which, and from which concentration.
  const from = w.left === 'salt' ? w.c.salt : w.c.weak;
  const how: string[] =
    w.left === 'strong-acid' || w.left === 'strong-base'
      ? [`$${ion} = ${tx(w.conc)}$ M`, ...(w.degree !== null ? [`$\\alpha = \\dfrac{${weakK}}{${ion}} = ${tx(w.degree)}$ (${tr('common ion')})`] : [])]
      : w.left === 'buffer'
        ? [`$${ion} = ${weakK} \\cdot \\dfrac{[\\mathrm{${HA}}]}{[\\mathrm{${A}}]} = ${tx(K)} \\cdot \\dfrac{${tx(w.c.weak)}}{${tx(w.c.salt)}} = ${tx(w.conc)}$ M`]
        : w.left === 'neutral'
          ? [`$[\\mathrm{H_3O^+}] = [\\mathrm{OH^-}] = 10^{-7}$ M`]
          : [
              ...(w.left === 'salt' ? [`$${saltK} = \\dfrac{K_w}{${weakK}} = ${tx(w.k!)}$`] : []),
              `$${w.left === 'salt' ? saltK : weakK} = \\dfrac{x^2}{${tx(from)} - x} \\approx \\dfrac{x^2}{${tx(from)}}$`,
              `$x = ${ion} = \\sqrt{${tx(w.k!)} \\cdot ${tx(from)}} = ${tx(w.conc)}$ M`,
              `$\\alpha = \\dfrac{x}{${tx(from)}} = ${tx(w.degree!)}$`,
            ];
  const ionised = w.left === 'weak' || w.left === 'salt' || w.left === 'buffer';
  const main = w.left === 'salt' ? A : HA, other = w.left === 'salt' ? HA : A;
  const pretty = (s: string) => sub(s).replace(/\^-/, '⁻').replace(/\^\+/, '⁺');
  const had = w.left === 'buffer' ? w.c.salt : 0;
  const gap = Math.abs(w.pH - w.exact);
  return (
    <LabFrame
      locked={locked}
      stage={
        <>
          {w.reaction && R ? (
            <Moles
              caption="mol" arrow={2} arrowText="→"
              heads={[name(R[0]), name(R[1]), R[2] ? name(R[2]) : salt]}
              rows={[
                { name: tr('Before'), cells: [num(w.reaction.start[0], 4), num(w.reaction.start[1], 4), num(w.reaction.start[2], 4)] },
                { name: tr('Change'), cells: ['−', '−', '+'].map((s) => `${s} ${num(w.reaction!.x, 4)}`), result: true },
                { name: tr('After'), cells: w.reaction.end.map((n) => num(n, 4)), result: true, strong: true },
              ]}
            />
          ) : (
            <p className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700">{tr('These two do not react: only the volume changes.')}</p>
          )}
          {ionised && (
            <Moles
              caption="M" arrow={2} heads={[pretty(main), sub('H2O'), pretty(other), w.ion === 'H' ? 'H₃O⁺' : 'OH⁻']}
              rows={[
                { name: tr('Initially'), cells: [num(w.left === 'buffer' ? w.c.weak : from, 4), null, had ? num(had, 4) : num(0), num(0)], result: true },
                { name: tr('Change'), cells: ['− x', null, '+ x', '+ x'] },
                { name: tr('Equilibrium'), cells: [`${num(from, 4)} − x`, null, had ? `${num(had, 4)} + x` : 'x', 'x'], result: true, strong: true },
              ]}
            />
          )}
          <Stage w={640} h={92} label={tr('The pH on a scale from 0 to 14')}>
            <defs><linearGradient id="ph-scale"><stop offset="0" stopColor="#ef4444" /><stop offset=".3" stopColor="#facc15" /><stop offset=".5" stopColor="#4ade80" /><stop offset=".75" stopColor="#38bdf8" /><stop offset="1" stopColor="#6d28d9" /></linearGradient></defs>
            <rect x={30} y={42} width={580} height={14} rx={7} fill="url(#ph-scale)" />
            {Array.from({ length: 8 }, (_, i) => <text key={i} x={30 + (580 * i) / 7} y={78} {...ft(12)} fill={C.soft} textAnchor="middle">{i * 2}</text>)}
            <PhMark ph={w.pH} />
          </Stage>
        </>
      }
      work={
        <Steps
          items={[
            { title: tr('What is in the solution'), lines: [KIND[w.left], `$V = ${tx(w.V, 3)}$ L`, (['acid', 'base', 'weak', 'salt'] as const).filter((k) => w.c[k] > 0).map((k) => `$c(${chem(NAMES[pair][k])}) = ${tx(w.c[k])}$ M`).join(', ')].filter(Boolean) },
            { title: tr('Its pH'), lines: [...how, `$\\mathrm{pH} = ${w.ion === 'H' ? '' : '14 - \\mathrm{pOH} = '}${tx(w.pH, 2)}$`] },
            w.allowed
              ? { title: tr('Are the approximations allowed?'), lines: [`${tr('Yes. Without any approximation:')} $\\mathrm{pH} = ${tx(w.exact, 2)}$`] }
              : { title: tr('Are the approximations allowed?'), bad: true, lines: [gap < 0.005 ? tr('Not safely here, although the result happens to be the same.') : tr('No: too weak a solution, or too strong an acid or base for it.'), `${tr('Without any approximation:')} $\\mathrm{pH} = ${tx(w.exact, 2)}$`] },
          ]}
        />
      }
      controls={
        <>
          <Choice label={tr('Weak substance')} value={pair} onChange={(p) => set({ pair: p })} options={[{ id: 'acid', label: tr('acid HA') }, { id: 'base', label: tr('base B') }]} />
          <Slider label={pair === 'acid' ? 'pKa' : 'pKb'} value={v.pk} min={1} max={10} step={0.1} onChange={(pk) => set({ pk })} />
          <Choice label={tr('First solution')} value={a} onChange={(x) => set({ a: x })} options={KINDS.filter((k) => k !== 'water').map((id) => ({ id, label: name(id) }))} />
          <Slider label="c₁" value={v.ca} min={0.01} max={1} step={0.01} unit="M" onChange={(ca) => set({ ca })} />
          <Slider label="V₁" value={v.va} min={10} max={1000} step={10} unit="mL" onChange={(va) => set({ va })} />
          <Choice label={tr('Second solution')} value={b} onChange={(x) => set({ b: x })} options={KINDS.map((id) => ({ id, label: name(id) }))} />
          {b !== 'water' && <Slider label="c₂" value={v.cb} min={0.01} max={1} step={0.01} unit="M" onChange={(cb) => set({ cb })} />}
          <Slider label="V₂" value={v.vb} min={0} max={1000} step={10} unit="mL" onChange={(vb) => set({ vb })} />
        </>
      }
      readouts={
        <>
          <Read k="pH" tone="indigo">{num(w.pH, 2)}</Read>
          <Read k={tr('pH without approximations')}>{num(w.exact, 2)}</Read>
          <Read k={tr('The solution')}>{KIND[w.left]}</Read>
          {w.degree !== null && <Read k={tr('Degree of ionisation')} tone="green">{num(w.degree, 4)}</Read>}
        </>
      }
      note={tr('At 25 °C, Kw = 10⁻¹⁴. The volumes add up.')}
    />
  );
};

const PhMark: React.FC<{ ph: number }> = ({ ph }) => {
  const { hidden } = React.useContext(Bench);
  if (hidden) return null;
  const x = 30 + (580 * Math.min(14, Math.max(0, ph))) / 14;
  return (
    <g data-ph={ph.toFixed(2)}>
      <path d={`M${x} 40L${x - 7} 27H${x + 7}Z`} fill={C.ink} />
      <text x={Math.min(585, Math.max(55, x))} y={20} {...ft(15)} fontWeight={700} fill={C.ink} textAnchor="middle">pH {num(ph, 2)}</text>
    </g>
  );
};
