import React, { useMemo } from 'react';
import { MODES, SHAPES, bornFamily, judgeFamily, nextChild, plant, type Geno, type Mode, type Person, type Reason } from '@shared/lab/genes';
import { seeded } from '@shared/lab/models2';
import { t as tr } from '../../i18n';
import { FamilyTree } from './FamilyTree';
import { Bench, Choice, LabButton, LabFrame, Pick, Read, num, useLab, type LabProps } from './kit';

/** A family tree to fill in: which ways of inheritance does it allow, and what does it say about each person? */

const NAMES = (): Record<Mode, string> => ({ AD: tr('Autosomal dominant'), AR: tr('Autosomal recessive'), XD: tr('X-linked dominant'), XR: tr('X-linked recessive') });
const SUP: Record<string, string> = { A: 'ᴬ', a: 'ᵃ' };
const write = (mode: Mode, g: Geno) => (mode[0] === 'X' ? [...g].map((c) => (c === 'Y' ? 'Y' : `X${SUP[c]}`)).join('') : g);

/** The family as two short words: who is a man and who is ill, in the order of the shape. */
function read(shape: string, sexes: string, ills: string): Person[] {
  return SHAPES[shape].map((p, i) => ({ id: String(i + 1), sex: sexes[i] === 'm' || sexes[i] === 'f' ? sexes[i] as 'm' | 'f' : p.sex, ill: ills[i] === '1', ...(p.parents ? { mother: String(p.parents[0] + 1), father: String(p.parents[1] + 1) } : {}) }))
    .map((p, i) => (SHAPES[shape].some((q) => q.parents?.includes(i)) ? { ...p, sex: SHAPES[shape][i].sex } : p));
}

export const PedigreeLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { shape: 'a', sexes: '', ills: '000001000', mode: 'AR', couple: 0, seed: 1 });
  const { hidden } = React.useContext(Bench);
  const shape = v.shape in SHAPES ? v.shape : 'a';
  const family = useMemo(() => read(shape, v.sexes, v.ills), [shape, v.sexes, v.ills]);
  const tree = useMemo(() => plant(family), [family]);
  const all = useMemo(() => MODES.map((m) => judgeFamily(family, m)), [family]);
  const mode: Mode = (MODES as string[]).includes(v.mode) ? (v.mode as Mode) : 'AR';
  const now = all.find((x) => x.mode === mode)!;
  const names = NAMES();
  const name = (id: string) => tree.people.find((p) => p.id === id)!.name;
  const couple = tree.couples[v.couple] ?? tree.couples[0];
  const next = nextChild(now, couple.b.id, couple.a.id);
  const why = (r: { rule: Reason; child: string; mother: string; father: string }) => {
    const o = { child: name(r.child), mother: name(r.mother), father: name(r.father) };
    switch (r.rule) {
      case 'ill-from-healthy': return tr('{child} is ill but {father} and {mother} are healthy: a dominant allele would show in one of them.', o);
      case 'healthy-from-ill': return tr('{child} is healthy but {father} and {mother} are both ill: with a recessive allele all their children would be ill.', o);
      case 'father-daughter': return tr('{father} is ill and gives his X to every daughter, but {child} is healthy.', o);
      case 'son-mother': return tr('{child} is an ill son and has his X from {mother}, who is healthy.', o);
      case 'mother-son': return tr('{mother} is ill, so she gives the ill allele to every son, but {child} is healthy.', o);
      default: return tr('{child} is an ill daughter and has one X from {father}, who is healthy.', o);
    }
  };
  const flip = (id: string) => set({ ills: family.map((p) => String(Number(p.id === id ? !p.ill : p.ill))).join('') });
  const born = () => {
    // One with something to find: someone ill, someone healthy, and a way ruled out.
    const rand = seeded(v.seed * 7919);
    for (;;) {
      const made = bornFamily(shape, MODES[Math.floor(rand() * 4)], rand);
      const ill = made.filter((p) => p.ill).length, ok = MODES.filter((m) => judgeFamily(made, m).possible).length;
      if (ill < 1 || ill > made.length - 2 || ok === 4) continue;
      set({ seed: v.seed + 1, sexes: made.map((p) => p.sex).join(''), ills: made.map((p) => String(Number(p.ill))).join('') });
      return;
    }
  };
  const notes = now.possible && !hidden ? Object.fromEntries(family.map((p) => [p.id, now.genos[p.id].map((g) => write(mode, g)).join(' / ')])) : undefined;
  const pct = (p: number) => `${num(100 * p, 2)}%`;
  return (
    <LabFrame
      locked={locked}
      stage={<div className="overflow-x-auto rounded-xl border border-slate-200 bg-white p-3"><FamilyTree family={family} notes={notes} marked={[couple.a.id, couple.b.id]} onPick={locked ? undefined : flip} /></div>}
      work={
        <ul className="space-y-2" data-modes>
          {all.map((x) => (
            <li key={x.mode} data-mode={x.mode} data-possible={x.possible} className={`rounded-xl border px-3 py-2 text-sm ${hidden ? 'border-slate-200 bg-white' : x.possible ? 'border-emerald-300 bg-emerald-50' : 'border-slate-200 bg-white'}`}>
              <p className="flex flex-wrap items-baseline justify-between gap-x-3"><span className="font-semibold text-slate-900">{names[x.mode]}</span><span className={hidden ? 'text-slate-700' : x.possible ? 'font-semibold text-emerald-800' : 'text-slate-700'}>{hidden ? '?' : x.possible ? tr('possible') : tr('ruled out')}</span></p>
              {!hidden && x.why && <p className="mt-0.5 leading-relaxed text-slate-700">{why(x.why)}</p>}
            </li>
          ))}
        </ul>
      }
      controls={
        <>
          <Pick label={tr('Family')} value={shape} groups={[{ options: [{ id: 'c', label: tr('Two generations') }, { id: 'a', label: tr('Three generations') }, { id: 'b', label: tr('Three generations, two marriages') }] }]} onChange={(s) => set({ shape: s, sexes: '', ills: '0'.repeat(SHAPES[s].length), couple: 0 })} />
          <Choice label={tr('Show the genotypes for')} value={mode} options={MODES.map((m) => ({ id: m, label: names[m] }))} onChange={(m) => set({ mode: m })} />
          {tree.couples.length > 1 && <Choice label={tr('Next child of')} value={String(tree.couples.indexOf(couple))} options={tree.couples.map((c, i) => ({ id: String(i), label: `${c.a.name} × ${c.b.name}` }))} onChange={(i) => set({ couple: Number(i) })} />}
          <LabButton onClick={born} className="w-full">{tr('Another family')}</LabButton>
        </>
      }
      readouts={
        <>
          <Read k={tr('Possible ways')} tone="indigo">{all.filter((x) => x.possible).length} / 4</Read>
          <Read k={`${tr('Next child ill')} (${couple.a.name} × ${couple.b.name})`} tone="green">{next ? pct(next.ill) : now.possible ? tr('not settled') : '—'}</Read>
          {next && next.sons !== next.daughters && <Read k={tr('If a son')}>{pct(next.sons)}</Read>}
          {next && next.sons !== next.daughters && <Read k={tr('If a daughter')}>{pct(next.daughters)}</Read>}
        </>
      }
      note={tr('Press a person to make them ill or healthy. One gene with two alleles, no new mutations; A is the dominant allele.')}
    />
  );
};
