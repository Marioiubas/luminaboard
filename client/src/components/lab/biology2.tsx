import React, { useMemo } from 'react';
import { antibodies, cellVolume, cross, ecosystem, seeded } from '@shared/lab/models2';
import { t as tr } from '../../i18n';
import { Ans, C, Choice, LabButton, LabFrame, Pick, PlayBar, Plot, Read, Slider, Stage, ft, num, useClock, useLab, type LabProps } from './kit';

const W = 640;

/* ---------- Crosses ---------- */

type Mode = 'mono' | 'codominant' | 'blood' | 'lethal' | 'di' | 'x' | 'ax';
const GENOTYPES: Record<Mode, string[]> = { mono: ['AA', 'Aa', 'aa'], codominant: ['AA', 'Aa', 'aa'], di: ['AABB', 'AaBB', 'AABb', 'AaBb', 'aaBb', 'Aabb', 'aabb'], x: ['AA', 'Aa', 'aa'], blood: ['AA', 'Ai', 'BB', 'Bi', 'AB', 'ii'], lethal: ['Aa', 'aa'], ax: ['AaDD', 'AaDd', 'Aadd', 'aaDd', 'AADd'] };
const START: Record<Mode, [string, string]> = { mono: ['Aa', 'Aa'], codominant: ['Aa', 'Aa'], di: ['AaBb', 'AaBb'], x: ['Aa', 'AY'], blood: ['Ai', 'Bi'], lethal: ['Aa', 'Aa'], ax: ['AaDd', 'AaDY'] };
const SMALL: Record<string, string> = { A: 'Xᴬ', a: 'Xᵃ', D: 'Xᴰ', d: 'Xᵈ', Y: 'Y' };
const FILL = { A: '#c4b5fd', mid: '#fbcfe8', a: '#f8fafc', AB: '#a5b4fc', Ab: '#fcd34d', aB: '#6ee7b7', ab: '#f8fafc' };

export const GeneticsLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { mode: 'mono', m: 'Aa', f: 'Aa', born: 0, seed: 1 });
  const mode = (v.mode in GENOTYPES ? v.mode : 'mono') as Mode;
  const fathers = mode === 'x' ? ['AY', 'aY'] : mode === 'ax' ? ['AaDY', 'AadY', 'aaDY', 'aadY', 'AADY'] : GENOTYPES[mode];
  const mother = GENOTYPES[mode].includes(v.m) ? v.m : START[mode][0];
  const father = fathers.includes(v.f) ? v.f : START[mode][1];
  const x = useMemo(() => cross(mother, father), [mother, father]);
  /** How a genotype is written: Xᴬ Xᵃ, or simply Aa. */
  const write = (g: string) => (mode === 'x' ? [...g].map((ch) => SMALL[ch]).join('')
    : mode === 'ax' ? [...g].map((ch, i) => (i < g.length / 2 ? ch : SMALL[ch])).join('')
    : mode === 'blood' ? [...g].map((ch) => ({ A: 'Iᴬ', B: 'Iᴮ' })[ch] ?? ch).join('') : mode === 'codominant' ? g.replace(/A/g, 'Κ¹').replace(/a/g, 'Κ²') : g);
  const look = (g: string): { name: string; fill: string } => {
    if (mode === 'di') {
      const A = g.includes('A'), B = g.includes('B');
      return { name: A ? (B ? 'A_B_' : 'A_bb') : B ? 'aaB_' : 'aabb', fill: A ? (B ? FILL.AB : FILL.Ab) : B ? FILL.aB : FILL.ab };
    }
    if (mode === 'blood') {
      const A = g.includes('A'), B = g.includes('B');
      return { name: tr('group {name}', { name: A ? (B ? 'AB' : 'A') : B ? 'B' : 'O' }), fill: A ? (B ? FILL.AB : FILL.Ab) : B ? FILL.aB : FILL.ab };
    }
    if (mode === 'ax') {
      const one = g.slice(0, 2) === 'aa', two = !g.includes('D');
      return { name: one ? (two ? tr('both illnesses') : tr('only the autosomal one')) : two ? tr('only the X-linked one') : tr('neither illness'), fill: one ? (two ? '#fda4af' : FILL.Ab) : two ? FILL.AB : FILL.ab };
    }
    if (mode === 'codominant') return g === 'AA' ? { name: tr('red'), fill: '#fda4af' } : g === 'aa' ? { name: tr('white'), fill: '#fff' } : { name: tr('pink'), fill: FILL.mid };
    if (mode === 'x') {
      const boy = g.includes('Y'), ill = !g.includes('A');
      return { name: boy ? (ill ? tr('ill son') : tr('healthy son')) : ill ? tr('ill daughter') : tr('healthy daughter'), fill: ill ? (boy ? '#fda4af' : '#fecdd3') : boy ? '#bae6fd' : '#ddd6fe' };
    }
    return g.includes('A') ? { name: tr('dominant'), fill: FILL.A } : { name: tr('recessive'), fill: FILL.a };
  };
  // Children with a Y keep it last, whatever the order of the letters was.
  const tidy = (g: string) => g.match(/../g)!.map((p) => (p[0] === 'Y' || p === 'BA' ? p[1] + p[0] : p)).join('');
  const dead = (g: string) => mode === 'lethal' && g === 'AA';
  const cells = x.grid.map((row) => row.map(tidy));
  const alive = cells.flat().filter((g) => !dead(g));
  const genotypes = new Map<string, number>();
  for (const g of alive) genotypes.set(g, (genotypes.get(g) ?? 0) + 1);
  const looks = new Map<string, { n: number; fill: string }>();
  for (const g of alive) {
    const l = look(g);
    looks.set(l.name, { n: (looks.get(l.name)?.n ?? 0) + 1, fill: l.fill });
  }
  const born = useMemo(() => {
    const rand = seeded(v.seed);
    const count = new Map<string, number>();
    const all = alive;
    for (let i = 0; i < v.born; i++) {
      const l = look(all[Math.floor(rand() * all.length)]).name;
      count.set(l, (count.get(l) ?? 0) + 1);
    }
    return count;
  }, [v.born, v.seed, mother, father, mode]); // eslint-disable-line react-hooks/exhaustive-deps
  const n = x.mothers.length;
  const size = 300 / n;
  const ox = 84, oy = 84;
  const top = Math.max(...[...looks.values()].map((l) => l.n / alive.length), ...[...looks.keys()].map((l) => (v.born ? (born.get(l) ?? 0) / v.born : 0)));
  const change = (patch: Partial<typeof v>) => set({ ...patch, born: 0 });
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
  const g0 = [...looks.values()].reduce((a, l) => gcd(a, l.n), 0);
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={410} label={tr('Punnett square of the cross')}>
          <text x={ox + 150} y={22} {...ft(14)} fontWeight={700} fill={C.sky} textAnchor="middle">♂ {write(father)}</text>
          <text x={20} y={oy + 150} {...ft(14)} fontWeight={700} fill={C.rose} textAnchor="middle" transform={`rotate(-90 20 ${oy + 150})`}>♀ {write(mother)}</text>
          {x.fathers.map((g, k) => <text key={k} x={ox + size * (k + 0.5)} y={oy - 14} {...ft(n > 2 ? 14 : 18)} fontWeight={700} fill={C.sky} textAnchor="middle">{write(g)}</text>)}
          {x.mothers.map((g, k) => <text key={k} x={ox - 12} y={oy + size * (k + 0.5) + 5} {...ft(n > 2 ? 14 : 18)} fontWeight={700} fill={C.rose} textAnchor="end">{write(g)}</text>)}
          {cells.map((row, i) => row.map((g, k) => (
            <g key={`${i}-${k}`}>
              <rect x={ox + k * size + 2} y={oy + i * size + 2} width={size - 4} height={size - 4} rx={8} fill={dead(g) ? '#e2e8f0' : look(g).fill} stroke={C.line} strokeWidth={1.5} />
              {dead(g) && <text x={ox + (k + 0.5) * size} y={oy + (i + 0.5) * size + 32} {...ft(12)} fill={C.ink} textAnchor="middle">{tr('is not born')}</text>}
              <text x={ox + (k + 0.5) * size} y={oy + (i + 0.5) * size + 1} {...ft(n > 2 ? 15 : 24)} fontWeight={700} fill={C.ink} textAnchor="middle" dominantBaseline="central">{write(g)}</text>
            </g>
          )))}
          <g transform="translate(420 84)">
            {[...looks].map(([name, l], i) => {
              const f = v.born ? (born.get(name) ?? 0) / v.born : 0;
              return (
                <g key={name} transform={`translate(0 ${i * 74})`}>
                  <rect width={16} height={16} rx={4} fill={l.fill} stroke={C.soft} />
                  <text x={24} y={13} {...ft(13)} fontWeight={700} fill={C.ink}>{name}</text>
                  <text x={208} y={33} {...ft(12)} fontWeight={700} fill={C.ink} textAnchor="end" stroke="#fff" strokeWidth={4} paintOrder="stroke"><Ans>{num((l.n / alive.length) * 100, 1)}%</Ans></text>
                  <rect y={24} width={(l.n / alive.length / top) * 150} height={9} rx={3} fill={C.indigo} />
                  <rect y={36} width={(f / top) * 150} height={9} rx={3} fill={C.amber} />
                  {v.born > 0 && <text x={(f / top) * 150 + 5} y={45} {...ft(11)} fill={C.ink}>{born.get(name) ?? 0}</text>}
                </g>
              );
            })}
          </g>
        </Stage>
      }
      controls={
        <>
          <Pick label={tr('Kind of cross')} value={mode} groups={[{ options: [{ id: 'mono', label: tr('One pair, dominant – recessive') }, { id: 'codominant', label: tr('Incomplete dominance') }, { id: 'blood', label: tr('Blood groups, three alleles') }, { id: 'lethal', label: tr('Lethal allele') }, { id: 'di', label: tr('Two pairs') }, { id: 'x', label: tr('Recessive on the X chromosome') }, { id: 'ax', label: tr('One autosomal and one X-linked') }] }]} onChange={(id) => change({ mode: id, m: START[id as Mode][0], f: START[id as Mode][1] })} />
          <Choice label={tr('Mother ♀')} value={mother} options={GENOTYPES[mode].map((g) => ({ id: g, label: write(g) }))} onChange={(m) => change({ m })} />
          <Choice label={tr('Father ♂')} value={father} options={fathers.map((g) => ({ id: g, label: write(g) }))} onChange={(f) => change({ f })} />
          <div className="grid grid-cols-3 gap-1.5">
            {[4, 100].map((k) => <LabButton key={k} disabled={v.born >= 5000} onClick={() => set({ born: v.born + k })}>+{k}</LabButton>)}
            <LabButton onClick={() => set({ born: 0, seed: (v.seed % 9999) + 1 })}>{tr('Again')}</LabButton>
          </div>
          <p className="text-[11px] text-slate-600">{tr('The buttons add descendants at random.')}</p>
        </>
      }
      readouts={
        <>
          <Read k={tr('Genotypes')}>{[...genotypes].map(([g, k]) => `${k} ${write(g)}`).slice(0, 4).join(' : ')}{genotypes.size > 4 ? '…' : ''}</Read>
          <Read k={tr('Ratio of appearances')} tone="indigo">{[...looks.values()].map((l) => l.n / g0).join(' : ')}</Read>
          <Read k={tr('Descendants born')} tone="amber">{num(v.born)}</Read>
        </>
      }
      note={tr('Blue bars show what is expected, orange what was born. A family of four rarely fits the ratio: it is a probability for every birth, and shows only in large numbers.')}
    />
  );
};

/* ---------- Prey and predators ---------- */

export const PopulationsLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { prey: 200, hunters: 20, birth: 0.8, hunt: 2, death: 0.5, room: 0, playing: false, t: 0 });
  const end = 40;
  const pts = useMemo(() => ecosystem({ prey: v.prey, hunters: v.hunters, birth: v.birth, hunt: v.hunt / 100, death: v.death, food: 0.2, room: v.room ? 1000 : 1e12 }, end), [v.prey, v.hunters, v.birth, v.hunt, v.death, v.room]);
  const clock = useClock(v, set, { max: end, speed: 3 });
  const i = Math.min(pts.length - 1, Math.round(clock.t * 10));
  const [, x, y] = pts[i];
  const seen = clock.t > 0 ? pts.slice(0, i + 1) : pts;
  const topX = Math.max(10, ...pts.map((p) => p[1])) * 1.1, topY = Math.max(5, ...pts.map((p) => p[2])) * 1.1;
  const change = (patch: Partial<typeof v>) => set({ ...patch, playing: false, t: 0 });
  const gone = pts.find((p) => p[1] === 0 || p[2] === 0);
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={410} label={tr('Numbers of prey and predators over time')}>
          <Plot size={[W, 215]} x={[0, end]} y={[0, topX]} xLabel={tr('years')} yLabel={tr('hares')} lines={[{ pts: seen.map((p) => [p[0], p[1]]), color: C.green, width: 3 }]} dots={[{ x: pts[i][0], y: x, color: C.green }]} />
          <Plot at={[0, 210]} size={[380, 198]} x={[0, end]} y={[0, topY]} xLabel={tr('years')} yLabel={tr('foxes')} lines={[{ pts: seen.map((p) => [p[0], p[2]]), color: C.rose, width: 3 }]} dots={[{ x: pts[i][0], y, color: C.rose }]} />
          <Plot at={[385, 210]} size={[255, 198]} x={[0, topX]} y={[0, topY]} xLabel={tr('hares')} yLabel={tr('foxes')} lines={[{ pts: seen.map((p) => [p[1], p[2]]), color: C.indigo, width: 2 }]} dots={[{ x, y, color: C.indigo }]} />
        </Stage>
      }
      controls={
        <>
          <PlayBar playing={v.playing} onToggle={clock.toggle} onReset={clock.reset} />
          <Slider label={tr('Hares at the start')} value={v.prey} min={0} max={600} step={10} onChange={(prey) => change({ prey })} />
          <Slider label={tr('Foxes at the start')} value={v.hunters} min={0} max={100} step={1} onChange={(hunters) => change({ hunters })} />
          <Slider label={tr('How fast hares multiply')} value={v.birth} min={0.1} max={1.5} step={0.05} onChange={(birth) => change({ birth })} />
          <Slider label={tr('How well foxes hunt')} value={v.hunt} min={0.5} max={5} step={0.1} onChange={(hunt) => change({ hunt })} />
          <Slider label={tr('How fast foxes die')} value={v.death} min={0.1} max={1.5} step={0.05} onChange={(death) => change({ death })} />
          <Choice label={tr('Food for the hares')} value={v.room ? '1' : '0'} options={[{ id: '0', label: tr('Unlimited') }, { id: '1', label: tr('For 1000 at most') }]} onChange={(r) => change({ room: Number(r) })} />
        </>
      }
      readouts={
        <>
          <Read k={tr('Year')}>{num(pts[i][0], 1)}</Read>
          <Read k={tr('Hares')} tone="green">{num(x, 0)}</Read>
          <Read k={tr('Foxes')} tone="rose">{num(y, 0)}</Read>
        </>
      }
      note={
        gone && v.prey > 0 && v.hunters > 0
          ? tr('One of the two species disappears around year {t}. Real ecosystems with few species are just as fragile.', { t: num(gone[0], 0) })
          : v.hunters === 0
            ? v.room ? tr('Without foxes the hares grow until their food runs short, and level off.') : tr('Without foxes and with unlimited food the hares multiply without end, which cannot happen in nature.')
            : tr('More hares feed more foxes, more foxes leave fewer hares, and so on. The foxes always follow a little later.')
      }
    />
  );
};

/* ---------- Immunity ---------- */

export const ImmunityLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { how: 'vaccine', second: 40, playing: false, t: 0 });
  const serum = v.how === 'serum';
  const o = { second: v.second, serum };
  const end = 90;
  const clock = useClock(v, set, { max: end, speed: 9 });
  const day = clock.t;
  const now = antibodies(day, o);
  const shown = clock.t > 0 ? day : end;
  const first = v.how === 'vaccine' ? tr('vaccine') : v.how === 'illness' ? tr('first infection') : tr('serum');
  const ill = !serum && v.how === 'illness' && day > 3 && day < 16;
  const n = Math.min(60, Math.round(now * 0.6));
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={400} label={tr('Antibodies in the blood over the days')}>
          <Plot size={[W, 290]} x={[0, end]} y={[0, 115]} xLabel={tr('days')} yLabel={tr('antibodies')} lines={[{ f: (q) => antibodies(q, o), color: '#c7d2fe', width: 2 }, { f: (q) => antibodies(q, o), to: shown, color: C.indigo, width: 3.2 }]} marks={[{ x: 0.3, color: C.amber, label: first }, { x: v.second, color: C.rose, label: serum ? tr('the microbe') : tr('the same microbe again') }]} dots={[{ x: day, y: now, color: C.indigo }]} />
          <rect x={40} y={312} width={586} height={62} rx={31} fill="#fee2e2" stroke="#fecaca" strokeWidth={2} />
          {Array.from({ length: n }, (_, i) => (
            <path key={i} d="M0 6V0L-5 -6M0 0L5 -6" stroke={C.indigo} strokeWidth={2.4} strokeLinecap="round" fill="none" transform={`translate(${62 + ((i * 97.3) % 545)} ${326 + ((i * 0.618) % 1) * 34}) rotate(${(i * 71) % 360})`} />
          ))}
          <text x={46} y={394} {...ft(12)} fill={C.soft}>{tr('blood')}{ill ? ` · ${tr('ill at the moment')}` : ''}</text>
        </Stage>
      }
      controls={
        <>
          <PlayBar playing={v.playing} onToggle={clock.toggle} onReset={clock.reset} />
          <Choice label={tr('Day 0')} value={v.how as 'vaccine' | 'illness' | 'serum'} options={[{ id: 'vaccine', label: tr('Vaccine') }, { id: 'illness', label: tr('First infection') }, { id: 'serum', label: tr('Serum with ready antibodies') }]} onChange={(how) => set({ how, playing: false, t: 0 })} />
          <Slider label={tr('The microbe comes on day')} value={v.second} min={15} max={75} onChange={(second) => set({ second, playing: false, t: 0 })} />
        </>
      }
      readouts={
        <>
          <Read k={tr('Day')}>{num(day, 0)}</Read>
          <Read k={tr('Antibodies (relative)')} tone="indigo">{num(now, 1)}</Read>
          <Read k={tr('Memory cells')} tone={serum ? 'rose' : 'green'}>{serum ? tr('no') : day > 8 ? tr('yes') : tr('not yet')}</Read>
          <Read k={tr('Kind of immunity')}>{serum ? tr('artificial passive') : v.how === 'vaccine' ? tr('artificial active') : tr('natural active')}</Read>
        </>
      }
      note={serum ? tr('Serum protects at once, but only for a few weeks: the body made nothing itself, so there are no memory cells. The curve shows the usual shape, not measurements.') : tr('The first time it takes about a week or two. The second time memory cells answer sooner and with many more antibodies. The curve shows the usual shape, not measurements.')}
    />
  );
};

/* ---------- Osmosis ---------- */

export const OsmosisLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { c: 0.9, plant: false, playing: false, t: 0 });
  const out = v.c * (300 / 0.9);
  const clock = useClock(v, set, { max: 12 });
  const vol = cellVolume(out, clock.t), last = cellVolume(out, 1e3);
  const burst = !v.plant && vol > 1.55;
  const s = Math.cbrt(vol);
  const flow = (last - vol) * 60;
  const kind = Math.abs(v.c - 0.9) < 0.03 ? 'same' : v.c < 0.9 ? 'hypo' : 'hyper';
  const cx = 200, cy = 190;
  const water = Array.from({ length: 34 }, (_, i) => [((i * 83.1) % 370) + 14, ((i * 0.618) % 1) * 330 + 20] as const);
  const salts = Array.from({ length: Math.round(v.c * 24) }, (_, i) => [((i * 61.7 + 9) % 372) + 14, ((i * 0.7548) % 1) * 332 + 20] as const);
  const r = 88 * s;
  const inside = (x: number, y: number) => (v.plant ? Math.abs(x - cx) < 118 && Math.abs(y - cy) < 98 : Math.hypot(x - cx, y - cy) < (burst ? 0 : r + 8));
  const arrows = Math.abs(flow) > 0.6 && !burst;
  const says = { same: tr('Isotonic solution: as much water goes in as comes out.'), hypo: v.plant ? tr('Hypotonic solution: water goes in, the cell presses against its wall and becomes firm. The wall keeps it from bursting.') : tr('Hypotonic solution: water goes in and the cell swells. A red blood cell has no wall and can burst (haemolysis).'), hyper: v.plant ? tr('Hypertonic solution: water leaves and the membrane comes away from the wall (plasmolysis).') : tr('Hypertonic solution: water leaves and the cell shrinks.') };
  const change = (patch: Partial<typeof v>) => set({ ...patch, playing: false, t: 0 });
  return (
    <LabFrame
      locked={locked}
      stage={
        <Stage w={W} h={380} label={tr('A cell in a salt solution')}>
          <rect x={6} y={8} width={388} height={364} rx={14} fill="#e0f2fe" />
          {water.filter(([x, y]) => !inside(x, y)).map(([x, y], i) => <circle key={i} cx={x} cy={y} r={3} fill="#7dd3fc" />)}
          {salts.filter(([x, y]) => !inside(x, y)).map(([x, y], i) => <circle key={i} cx={x} cy={y} r={4.5} fill={C.amber} />)}
          {v.plant && <rect x={cx - 112} y={cy - 92} width={224} height={184} rx={12} fill="none" stroke={C.green} strokeWidth={9} />}
          {burst ? (
            <path d={Array.from({ length: 11 }, (_, i) => `M${cx + Math.cos(i * 0.57) * 96} ${cy + Math.sin(i * 0.57) * 96}l${Math.cos(i * 0.57 + 1) * 26} ${Math.sin(i * 0.57 + 1) * 26}`).join('')} stroke={C.rose} strokeWidth={5} strokeLinecap="round" />
          ) : v.plant ? (
            <rect x={cx - Math.min(106, 106 * s)} y={cy - Math.min(86, 86 * s)} width={2 * Math.min(106, 106 * s)} height={2 * Math.min(86, 86 * s)} rx={10 + (s < 1 ? (1 - s) * 260 : 0)} fill="#bbf7d0" stroke="#16a34a" strokeWidth={3} />
          ) : (
            <circle cx={cx} cy={cy} r={r} fill="#fda4af" stroke={C.rose} strokeWidth={3} strokeDasharray={s < 0.92 ? '10 4' : undefined} />
          )}
          {arrows && [0, 90, 180, 270].map((a) => (
            <g key={a} transform={`translate(${cx} ${cy}) rotate(${a}) translate(${v.plant ? 104 : r} 0) ${flow > 0 ? 'rotate(180)' : ''}`}>
              <path d={`M${-10 - Math.min(20, Math.abs(flow))} 0H${10}M2 -8L12 0L2 8`} fill="none" stroke={C.sky} strokeWidth={4} strokeLinecap="round" />
            </g>
          ))}
          <Plot at={[405, 0]} size={[235, 376]} x={[0, 12]} y={[0, 200]} xLabel={tr('minutes')} yLabel={tr('volume %')} lines={[{ f: (t) => cellVolume(out, t) * 100, color: '#c7d2fe', width: 2 }, { f: (t) => cellVolume(out, t) * 100, to: clock.t || 0.001, color: C.indigo, width: 3 }]} dots={[{ x: clock.t, y: vol * 100, color: C.indigo }]} />
        </Stage>
      }
      controls={
        <>
          <PlayBar playing={v.playing} onToggle={clock.toggle} onReset={clock.reset} />
          <Choice label={tr('Cell')} value={v.plant ? 'p' : 'b'} options={[{ id: 'b', label: tr('Red blood cell') }, { id: 'p', label: tr('Plant cell') }]} onChange={(x) => change({ plant: x === 'p' })} />
          <Slider label={tr('Salt in the solution')} value={v.c} min={0.2} max={3} step={0.1} unit="% NaCl" onChange={(c) => change({ c })} />
          <LabButton className="w-full" onClick={() => change({ c: 0.9 })}>{tr('Saline (0.9%)')}</LabButton>
        </>
      }
      readouts={
        <>
          <Read k={tr('Volume of the cell')} tone="indigo">{burst ? tr('burst') : `${num(vol * 100, 0)}%`}</Read>
          <Read k={tr('Solution')}>{kind === 'same' ? tr('isotonic') : kind === 'hypo' ? tr('hypotonic') : tr('hypertonic')}</Read>
          <Read k={tr('Water moves')} tone="sky">{Math.abs(flow) < 0.6 || burst ? '—' : flow > 0 ? tr('into the cell') : tr('out of the cell')}</Read>
        </>
      }
      note={burst ? tr('The red blood cell burst: haemolysis. That is why injections are given in saline and not in plain water.') : says[kind]}
    />
  );
};
