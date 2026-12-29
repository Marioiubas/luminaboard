import React, { Suspense, lazy } from 'react';
import { Atom, Calculator, Code2, Dna, FlaskConical, Loader2, ScrollText, TrendingUp } from 'lucide-react';
import { labById, type LabArea, type LabInfo } from '@shared/lab/catalog';
import { getLang, t as tr } from '../../i18n';
import type { LabProps } from './kit';

/** Each subject's experiments load only when one of them is opened. */
const physics = () => import('./physics');
const maths = () => import('./maths');
const chemistry = () => import('./chemistry');
const biology = () => import('./biology');
const informatics = () => import('./informatics');
const glossa = () => import('./glossa');
const physics2 = () => import('./physics2');
const gravity = () => import('./gravity');
const maths2 = () => import('./maths2');
const chemistry2 = () => import('./chemistry2');
const biology2 = () => import('./biology2');
const pedigree = () => import('./pedigree');
const steps = () => import('./steps');
const informatics2 = () => import('./informatics2');
const build = () => import('./build');
const economics = () => import('./economics');
const latin = () => import('./latin');
const circular = () => import('./circular');
const greek = () => import('./greek');
const solver = () => import('./solver');
const studio = () => import('./studio');
const tables = () => import('./tables');

const one = <M,>(load: () => Promise<M>, pick: (m: M) => React.FC<LabProps>) => lazy(async () => ({ default: pick(await load()) }));

const SCREENS: Record<string, React.LazyExoticComponent<React.FC<LabProps>>> = {
  projectile: one(physics, (m) => m.ProjectileLab),
  freefall: one(gravity, (m) => m.FreeFallLab),
  pendulum: one(gravity, (m) => m.PendulumLab),
  circular: one(circular, (m) => m.CircularLab),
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
  'equilibrium-table': one(tables, (m) => m.EquilibriumTableLab),
  'acid-table': one(tables, (m) => m.AcidTableLab),
  enzyme: one(biology, (m) => m.EnzymeLab),
  dna: one(biology, (m) => m.DnaLab),
  culture: one(biology, (m) => m.CultureLab),
  selection: one(biology, (m) => m.SelectionLab),
  glossa: one(glossa, (m) => m.GlossaLab),
  sorting: one(informatics, (m) => m.SortingLab),
  search: one(informatics, (m) => m.SearchLab),
  stack: one(informatics, (m) => m.StackLab),
  motion: one(physics2, (m) => m.MotionLab),
  orbit: one(physics2, (m) => m.OrbitLab),
  charges: one(physics2, (m) => m.ChargesLab),
  magnetic: one(physics2, (m) => m.MagneticLab),
  induction: one(physics2, (m) => m.InductionLab),
  rolling: one(physics2, (m) => m.RollingLab),
  photoelectric: one(physics2, (m) => m.PhotoelectricLab),
  doppler: one(physics2, (m) => m.DopplerLab),
  carnot: one(physics2, (m) => m.CarnotLab),
  'circuit-builder': one(build, (m) => m.CircuitBuilderLab),
  custom: one(build, (m) => m.CustomLab),
  'maths-studio': one(solver, (m) => m.SolverLab),
  'solution-check': one(steps, (m) => m.StepsLab),
  quadratic: one(maths2, (m) => m.QuadraticLab),
  vectors: one(maths2, (m) => m.VectorsLab),
  'linear-system': one(maths2, (m) => m.LinearSystemLab),
  progressions: one(maths2, (m) => m.ProgressionLab),
  statistics: one(maths2, (m) => m.StatisticsLab),
  probability: one(maths2, (m) => m.ProbabilityLab),
  solution: one(chemistry2, (m) => m.SolutionLab),
  organic: one(chemistry2, (m) => m.OrganicLab),
  calorimetry: one(chemistry2, (m) => m.CalorimetryLab),
  buffer: one(chemistry2, (m) => m.BufferLab),
  genetics: one(biology2, (m) => m.GeneticsLab),
  pedigree: one(pedigree, (m) => m.PedigreeLab),
  populations: one(biology2, (m) => m.PopulationsLab),
  immunity: one(biology2, (m) => m.ImmunityLab),
  osmosis: one(biology2, (m) => m.OsmosisLab),
  logic: one(informatics2, (m) => m.LogicLab),
  binary: one(informatics2, (m) => m.BinaryLab),
  tree: one(informatics2, (m) => m.TreeLab),
  studio: one(studio, (m) => m.StudioLab),
  ppf: one(economics, (m) => m.PpfLab),
  demand: one(economics, (m) => m.DemandLab),
  elasticity: one(economics, (m) => m.ElasticityLab),
  production: one(economics, (m) => m.ProductionLab),
  costs: one(economics, (m) => m.CostsLab),
  market: one(economics, (m) => m.MarketLab),
  gdp: one(economics, (m) => m.GdpLab),
  labour: one(economics, (m) => m.LabourLab),
  'greek-words': one(greek, (m) => m.GreekWordsLab),
  'greek-verbs': one(greek, (m) => m.GreekVerbsLab),
  'greek-read': one(greek, (m) => m.GreekReadLab),
  'latin-words': one(latin, (m) => m.LatinWordsLab),
  'latin-verbs': one(latin, (m) => m.LatinVerbsLab),
  'latin-read': one(latin, (m) => m.LatinReadLab),
  'latin-turns': one(latin, (m) => m.LatinTurnsLab),
};

export const hasLabScreen = (id: string): boolean => id in SCREENS;

const LabBench = lazy(() => import('./bench').then((m) => ({ default: m.LabBench })));

export const LabView: React.FC<LabProps & { id: string }> = ({ id, ...props }) => {
  const Screen = SCREENS[id];
  const info = labById(id);
  if (!Screen || !info) return null;
  const loading = <div className="flex h-40 items-center justify-center text-slate-500"><Loader2 className="h-5 w-5 animate-spin" aria-label={tr('Loading…')} /></div>;
  return (
    <Suspense fallback={loading}>
      <LabBench {...props} id={id} title={labTitle(info)} Screen={Screen} loading={loading} />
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
  { id: 'economics', label: tr('Economics'), icon: <TrendingUp className="h-4 w-4" />, text: 'text-amber-800', soft: 'bg-amber-50', dot: 'bg-amber-600' },
  { id: 'classics', label: tr('Ancient languages'), icon: <ScrollText className="h-4 w-4" />, text: 'text-teal-800', soft: 'bg-teal-50', dot: 'bg-teal-700' },
];
