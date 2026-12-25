import React from 'react';
import { SubjectWidgetKind } from '@shared/types';
import {
  Atom,
  Calculator,
  Code2,
  Compass,
  Dices,
  Dna,
  FlaskConical,
  History,
  LineChart,
  MessageSquareQuote,
  Scale,
} from 'lucide-react';
import { CodeSandboxWidget, ProtractorWidget } from '../SubjectToolWidgets';
import { ArgumentBuilderWidget } from './ArgumentBuilderWidget';
import { GraphingCalculatorWidget } from './GraphingCalculatorWidget';
import { MolarMassWidget } from './MolarMassWidget';
import { PeriodicTableWidget } from './PeriodicTableWidget';
import { ProbabilityLabWidget } from './ProbabilityLabWidget';
import { PunnettSquareWidget } from './PunnettSquareWidget';
import { ScientificCalculatorWidget } from './ScientificCalculatorWidget';
import { TimelineWidget } from './TimelineWidget';
import { UnitConverterWidget } from './UnitConverterWidget';
import { labById } from '@shared/lab/catalog';
import { LAB_SIZE, labIdOf } from '@shared/lab/widget';
import { LAB_AREAS, LabView, labAbout, labTitle } from '../lab';
import type { LabProps } from '../lab/kit';
import { t as tr } from '../../i18n';

export type ToolkitCategory = 'Math' | 'Science' | 'Computing' | 'Humanities';

export interface ToolkitDefinition {
  kind: SubjectWidgetKind;
  title: string;
  description: string;
  category: ToolkitCategory;
  /** Tailwind text colour for the icon and accent dot. */
  accentText: string;
  /** Tailwind background colour for the header dot. */
  accentDot: string;
  /** Soft tint used behind the icon in the gallery. */
  accentSoft: string;
  icon: React.ReactNode;
  defaultSize: { width: number; height: number };
  Component: React.FC<LabProps>;
}

export const TOOLKIT_CATEGORIES: ToolkitCategory[] = ['Math', 'Science', 'Computing', 'Humanities'];

export const TOOLKITS: ToolkitDefinition[] = [
  {
    kind: 'graphing_calculator',
    title: tr('Graphing Calculator'),
    description: tr('Plot up to 4 functions, pan, zoom and trace values.'),
    category: 'Math',
    accentText: 'text-indigo-600',
    accentDot: 'bg-indigo-600',
    accentSoft: 'bg-indigo-50',
    icon: <LineChart className="h-4 w-4" />,
    defaultSize: { width: 720, height: 520 },
    Component: GraphingCalculatorWidget,
  },
  {
    kind: 'scientific_calculator',
    title: tr('Scientific Calculator'),
    description: tr('Trig, logs, powers, DEG/RAD and history.'),
    category: 'Math',
    accentText: 'text-indigo-600',
    accentDot: 'bg-indigo-600',
    accentSoft: 'bg-indigo-50',
    icon: <Calculator className="h-4 w-4" />,
    defaultSize: { width: 460, height: 560 },
    Component: ScientificCalculatorWidget,
  },
  {
    kind: 'probability_lab',
    title: tr('Probability Lab'),
    description: tr('Coins, dice and spinners vs theory, live.'),
    category: 'Math',
    accentText: 'text-violet-700',
    accentDot: 'bg-violet-600',
    accentSoft: 'bg-violet-50',
    icon: <Dices className="h-4 w-4" />,
    defaultSize: { width: 680, height: 520 },
    Component: ProbabilityLabWidget,
  },
  {
    kind: 'protractor',
    title: tr('Angle & Trig Protractor'),
    description: tr('Drag an angle; read degrees, radians, sin/cos.'),
    category: 'Math',
    accentText: 'text-amber-700',
    accentDot: 'bg-amber-600',
    accentSoft: 'bg-amber-50',
    icon: <Compass className="h-4 w-4" />,
    defaultSize: { width: 560, height: 420 },
    Component: ProtractorWidget,
  },
  {
    kind: 'periodic_table',
    title: tr('Periodic Table'),
    description: tr('All 118 elements: masses, families, electrons.'),
    category: 'Science',
    accentText: 'text-emerald-700',
    accentDot: 'bg-emerald-700',
    accentSoft: 'bg-emerald-50',
    icon: <FlaskConical className="h-4 w-4" />,
    defaultSize: { width: 760, height: 720 },
    Component: PeriodicTableWidget,
  },
  {
    kind: 'molar_mass',
    title: tr('Molar Mass Calculator'),
    description: tr('Parse formulas, % composition, mass ↔ moles.'),
    category: 'Science',
    accentText: 'text-emerald-700',
    accentDot: 'bg-emerald-700',
    accentSoft: 'bg-emerald-50',
    icon: <Atom className="h-4 w-4" />,
    defaultSize: { width: 640, height: 520 },
    Component: MolarMassWidget,
  },
  {
    kind: 'unit_converter',
    title: tr('Unit Converter'),
    description: tr('SI conversions for length, energy, pressure…'),
    category: 'Science',
    accentText: 'text-sky-700',
    accentDot: 'bg-sky-600',
    accentSoft: 'bg-sky-50',
    icon: <Scale className="h-4 w-4" />,
    defaultSize: { width: 520, height: 440 },
    Component: UnitConverterWidget,
  },
  {
    kind: 'punnett_square',
    title: tr('Punnett Square'),
    description: tr('Mono/dihybrid crosses with phenotype ratios.'),
    category: 'Science',
    accentText: 'text-rose-700',
    accentDot: 'bg-rose-600',
    accentSoft: 'bg-rose-50',
    icon: <Dna className="h-4 w-4" />,
    defaultSize: { width: 680, height: 560 },
    Component: PunnettSquareWidget,
  },
  {
    kind: 'code_sandbox',
    title: tr('JS Code Runner'),
    description: tr('Run JavaScript safely with a live console.'),
    category: 'Computing',
    accentText: 'text-indigo-600',
    accentDot: 'bg-indigo-600',
    accentSoft: 'bg-indigo-50',
    icon: <Code2 className="h-4 w-4" />,
    defaultSize: { width: 620, height: 480 },
    Component: CodeSandboxWidget,
  },
  {
    kind: 'timeline',
    title: tr('Timeline Builder'),
    description: tr('Proportional timelines with BCE/CE dates.'),
    category: 'Humanities',
    accentText: 'text-amber-700',
    accentDot: 'bg-amber-600',
    accentSoft: 'bg-amber-50',
    icon: <History className="h-4 w-4" />,
    defaultSize: { width: 760, height: 480 },
    Component: TimelineWidget,
  },
  {
    kind: 'argument_builder',
    title: tr('Argument Builder'),
    description: tr('Claim, evidence, reasoning & rebuttal.'),
    category: 'Humanities',
    accentText: 'text-violet-700',
    accentDot: 'bg-violet-600',
    accentSoft: 'bg-violet-50',
    icon: <MessageSquareQuote className="h-4 w-4" />,
    defaultSize: { width: 680, height: 560 },
    Component: ArgumentBuilderWidget,
  },
];

const BY_KIND = new Map<SubjectWidgetKind, ToolkitDefinition>(TOOLKITS.map((t) => [t.kind, t]));

/** The laboratory's experiments are pinned like the toolkits, under `lab:<id>`. */
const labToolkits = new Map<string, ToolkitDefinition>();
function labToolkit(id: string): ToolkitDefinition | undefined {
  const known = labToolkits.get(id);
  const info = labById(id);
  if (known || !info) return known;
  const area = LAB_AREAS.find((a) => a.id === info.area)!;
  const made: ToolkitDefinition = {
    kind: `lab:${id}`,
    title: labTitle(info),
    description: labAbout(info),
    category: info.area === 'maths' ? 'Math' : info.area === 'informatics' ? 'Computing' : 'Science',
    accentText: area.text,
    accentDot: area.dot,
    accentSoft: area.soft,
    icon: area.icon,
    defaultSize: LAB_SIZE,
    Component: (props) => <LabView id={id} {...props} />,
  };
  labToolkits.set(id, made);
  return made;
}

export function getToolkit(kind: string | undefined): ToolkitDefinition | undefined {
  if (!kind) return undefined;
  const lab = labIdOf(kind);
  if (lab) return labToolkit(lab);
  return BY_KIND.get(kind as SubjectWidgetKind);
}
