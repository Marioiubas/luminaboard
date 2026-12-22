import React, { Suspense, lazy } from 'react';
import { Atom, Calculator, Code2, Dna, FlaskConical, Loader2 } from 'lucide-react';
import type { LabArea, LabInfo } from '@shared/lab/catalog';
import { getLang, t as tr } from '../../i18n';
import type { LabProps } from './kit';

/** Each subject's experiments load only when one of them is opened. */
const physics = () => import('./physics');
const maths = () => import('./maths');
const chemistry = () => import('./chemistry');
const biology = () => import('./biology');
const informatics = () => import('./informatics');

const one = <M,>(load: () => Promise<M>, pick: (m: M) => React.FC<LabProps>) => lazy(async () => ({ default: pick(await load()) }));

const SCREENS: Record<string, React.LazyExoticComponent<React.FC<LabProps>>> = {
  projectile: one(physics, (m) => m.ProjectileLab),
  incline: one(physics, (m) => m.InclineLab),
  circuit: one(physics, (m) => m.CircuitLab),
  gas: one(physics, (m) => m.GasLab),
  collision: one(physics, (m) => m.CollisionLab),
  oscillation: one(physics, (m) => m.OscillationLab),
  waves: one(physics, (m) => m.WavesLab),
  refraction: one(physics, (m) => m.RefractionLab),
  transform: one(maths, (m) => m.TransformLab),
  'unit-circle': one(maths, (m) => m.UnitCircleLab),
  conics: one(maths, (m) => m.ConicsLab),
  derivative: one(maths, (m) => m.DerivativeLab),
  integral: one(maths, (m) => m.IntegralLab),
  atom: one(chemistry, (m) => m.AtomLab),
  balance: one(chemistry, (m) => m.BalanceLab),
  rate: one(chemistry, (m) => m.RateLab),
  equilibrium: one(chemistry, (m) => m.EquilibriumLab),
  titration: one(chemistry, (m) => m.TitrationLab),
  enzyme: one(biology, (m) => m.EnzymeLab),
  dna: one(biology, (m) => m.DnaLab),
  culture: one(biology, (m) => m.CultureLab),
  selection: one(biology, (m) => m.SelectionLab),
  glossa: one(informatics, (m) => m.GlossaLab),
  sorting: one(informatics, (m) => m.SortingLab),
  search: one(informatics, (m) => m.SearchLab),
  stack: one(informatics, (m) => m.StackLab),
};

export const hasLabScreen = (id: string): boolean => id in SCREENS;

export const LabView: React.FC<LabProps & { id: string }> = ({ id, ...props }) => {
  const Screen = SCREENS[id];
  if (!Screen) return null;
  return (
    <Suspense fallback={<div className="flex h-40 items-center justify-center text-slate-500"><Loader2 className="h-5 w-5 animate-spin" aria-label={tr('Loading…')} /></div>}>
      <Screen {...props} />
    </Suspense>
  );
};

const lang = getLang() === 'el' ? 'el' : 'en';
export const labTitle = (l: LabInfo): string => l.title[lang];
export const labAbout = (l: LabInfo): string => l.about[lang];

export const LAB_AREAS: Array<{ id: LabArea; label: string; icon: React.ReactNode; text: string; soft: string; dot: string }> = [
  { id: 'physics', label: tr('Physics'), icon: <Atom className="h-4 w-4" />, text: 'text-indigo-700', soft: 'bg-indigo-50', dot: 'bg-indigo-600' },
  { id: 'maths', label: tr('Math'), icon: <Calculator className="h-4 w-4" />, text: 'text-violet-700', soft: 'bg-violet-50', dot: 'bg-violet-600' },
  { id: 'chemistry', label: tr('Chemistry'), icon: <FlaskConical className="h-4 w-4" />, text: 'text-emerald-700', soft: 'bg-emerald-50', dot: 'bg-emerald-700' },
  { id: 'biology', label: tr('Biology'), icon: <Dna className="h-4 w-4" />, text: 'text-rose-700', soft: 'bg-rose-50', dot: 'bg-rose-600' },
  { id: 'informatics', label: tr('Computer Science'), icon: <Code2 className="h-4 w-4" />, text: 'text-sky-700', soft: 'bg-sky-50', dot: 'bg-sky-600' },
];
