import React, { useMemo, useState } from 'react';
import { PencilLine, Search } from 'lucide-react';
import { LABS, type LabArea, type LabInfo } from '@shared/lab/catalog';
import { LABS_WITH_EXERCISES } from '@shared/lab/exerciseLabs';
import type { LykeioGrade } from '@shared/books/types';
import { t as tr } from '../../i18n';
import { LAB_AREAS, labAbout, labTitle } from '.';

const GRADES: Array<{ id: LykeioGrade; label: string }> = [
  { id: 'A', label: tr('Year 1 (Α΄)') },
  { id: 'B', label: tr('Year 2 (Β΄)') },
  { id: 'C', label: tr('Year 3 (Γ΄)') },
];
const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ς/g, 'σ');

const chip = (on: boolean) =>
  `inline-flex h-8 flex-shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
    on ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300'
  }`;

/** All the experiments, by subject and class. The ones for the lesson's chapter come first. */
export const LabGallery: React.FC<{ onPick: (id: string) => void; suggested?: LabInfo[]; dense?: boolean }> = ({ onPick, suggested = [], dense }) => {
  const [area, setArea] = useState<LabArea | 'all'>('all');
  const [grade, setGrade] = useState<LykeioGrade | 'all'>('all');
  const [query, setQuery] = useState('');
  const [solving, setSolving] = useState(false);
  const shown = useMemo(() => {
    const words = plain(query).split(/\s+/).filter(Boolean);
    return LABS.filter(
      (l) =>
        (area === 'all' || l.area === area) &&
        (!solving || LABS_WITH_EXERCISES.has(l.id)) &&
        (grade === 'all' || l.fits.some((f) => f.grade === grade)) &&
        words.every((w) => plain(`${l.title.el} ${l.title.en} ${l.about.el} ${l.about.en}`).includes(w))
    );
  }, [area, grade, query, solving]);
  const card = (l: LabInfo) => {
    const a = LAB_AREAS.find((x) => x.id === l.area)!;
    const years = [...new Set(l.fits.map((f) => f.grade))].sort();
    return (
      <button
        key={l.id}
        type="button"
        data-lab={l.id}
        onClick={() => onPick(l.id)}
        className="flex h-full items-start gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left transition-colors hover:border-indigo-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
      >
        <span className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg ${a.soft} ${a.text}`}>{a.icon}</span>
        <span className="min-w-0">
          <span className="block text-sm font-semibold leading-snug text-slate-900">{labTitle(l)}</span>
          <span className="mt-0.5 block text-xs leading-relaxed text-slate-600">{labAbout(l)}</span>
          <span className="mt-1.5 block text-[11px] font-medium text-slate-500">{a.label} · {years.map((y) => GRADES.find((g) => g.id === y)!.label).join(', ')}{LABS_WITH_EXERCISES.has(l.id) && ` · ${tr('with exercises')}`}</span>
        </span>
      </button>
    );
  };
  const grid = `grid gap-2.5 ${dense ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-3'}`;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={tr('Subject')}>
          <button type="button" aria-pressed={area === 'all'} onClick={() => setArea('all')} className={chip(area === 'all')}>{tr('All')}</button>
          {LAB_AREAS.map((a) => (
            <button key={a.id} type="button" aria-pressed={area === a.id} onClick={() => setArea(a.id)} className={chip(area === a.id)}>{a.icon}{a.label}</button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={tr('Class')}>
          {GRADES.map((g) => (
            <button key={g.id} type="button" aria-pressed={grade === g.id} onClick={() => setGrade(grade === g.id ? 'all' : g.id)} className={chip(grade === g.id)}>{g.label}</button>
          ))}
        </div>
        <button type="button" aria-pressed={solving} onClick={() => setSolving(!solving)} className={chip(solving)}><PencilLine className="h-3.5 w-3.5" />{tr('With exercises')}</button>
        <label className="relative min-w-[180px] flex-1 sm:max-w-[260px]">
          <span className="sr-only">{tr('Search experiments')}</span>
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tr('Search experiments')} className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-8 pr-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
        </label>
      </div>
      {suggested.length > 0 && !query && !solving && area === 'all' && grade === 'all' && (
        <section>
          <h3 className="mb-2 text-xs font-semibold text-indigo-700">{tr('For this chapter')}</h3>
          <div className={grid}>{suggested.map(card)}</div>
          <h3 className="mt-4 text-xs font-semibold text-slate-600">{tr('All experiments')}</h3>
        </section>
      )}
      <div className={grid}>{shown.map(card)}</div>
      {!shown.length && <p className="rounded-xl border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-600">{tr('No experiment matches. Try another word or class.')}</p>}
    </div>
  );
};
