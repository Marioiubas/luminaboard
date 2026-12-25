import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { decimal, t } from '../../i18n';
import { ELEMENTS, ELEMENTS_BY_SYMBOL, formatAtomicMass, type ElementInfo } from '../../utils/chemistryData';
import { configurationOf, familyOf, nameOf, placeOf, shellsOf, type Family } from '../../utils/periodicTable';

const FAMILIES: Record<Family, { name: string; tone: string }> = {
  nonmetal: { name: t('Nonmetal'), tone: 'bg-sky-50 text-sky-900 border-sky-200' },
  noble: { name: t('Noble Gas'), tone: 'bg-indigo-50 text-indigo-900 border-indigo-200' },
  alkali: { name: t('Alkali Metal'), tone: 'bg-rose-50 text-rose-900 border-rose-200' },
  alkaline: { name: t('Alkaline Earth'), tone: 'bg-amber-50 text-amber-900 border-amber-200' },
  metalloid: { name: t('Metalloid'), tone: 'bg-teal-50 text-teal-900 border-teal-200' },
  halogen: { name: t('Halogen'), tone: 'bg-emerald-50 text-emerald-900 border-emerald-200' },
  transition: { name: t('Transition Metal'), tone: 'bg-slate-100 text-slate-900 border-slate-300' },
  post: { name: t('Post-transition metal'), tone: 'bg-stone-100 text-stone-900 border-stone-300' },
  lanthanide: { name: t('Lanthanide'), tone: 'bg-violet-50 text-violet-900 border-violet-200' },
  actinide: { name: t('Actinide'), tone: 'bg-pink-50 text-pink-900 border-pink-200' },
};

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** How well an element answers what was typed: its symbol or number first, then the start of its name. */
function fits(e: ElementInfo, q: string): number {
  const name = plain(e.name);
  return e.symbol.toLowerCase() === q || String(e.z) === q ? 3 : name.startsWith(q) ? 2 : q.length > 2 && name.includes(q) ? 1 : 0;
}

export const PeriodicTableWidget: React.FC = () => {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<ElementInfo>(ELEMENTS_BY_SYMBOL.get('C')!);
  const q = plain(query.trim());
  const found = useMemo(() => new Map(ELEMENTS.map((e) => [e.z, q ? fits(e, q) : 0])), [q]);

  const type = (text: string) => {
    setQuery(text);
    const wanted = plain(text.trim());
    if (!wanted) return;
    const best = ELEMENTS.reduce((a, b) => (fits(b, wanted) > fits(a, wanted) ? b : a));
    if (fits(best, wanted)) setSelected(best);
  };

  const family = FAMILIES[familyOf(selected.z)], place = placeOf(selected.z), { core, rest } = configurationOf(selected.z);
  const nothing = q && ![...found.values()].some(Boolean);

  return (
    <div className="flex h-full flex-col gap-2 bg-white p-3 text-slate-900">
      <div aria-live="polite" className="flex flex-shrink-0 items-start justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-lg font-bold text-indigo-600">{selected.symbol}</span>
            <span className="text-sm font-semibold text-slate-900">{selected.name}</span>
            <span className="font-mono text-xs tabular-nums text-slate-600">Z = {selected.z}</span>
            {place.row <= 7 && <span className="text-xs text-slate-600">{t('period {row}, group {column}', { row: place.row, column: place.column })}</span>}
          </div>
          <div className="mt-0.5 text-xs text-slate-600">
            {t('Relative atomic mass:')} <span className="font-mono tabular-nums font-medium text-slate-800">{decimal(formatAtomicMass(selected))}</span>
          </div>
          <div className="mt-0.5 text-xs text-slate-600">
            {t('Electrons:')}{' '}
            <span data-config className="font-mono font-medium text-emerald-800">
              {core && `[${core}] `}
              {rest.map((s) => <span key={nameOf(s)} className="mr-1">{nameOf(s)}<sup>{s.electrons}</sup></span>)}
            </span>
            <span className="whitespace-nowrap">({shellsOf(selected.z).map((n, i) => `${'KLMNOPQ'[i]}: ${n}`).join(', ')})</span>
          </div>
        </div>
        <span className={`flex-shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${family.tone}`}>{family.name}</span>
      </div>

      <div className="relative flex-shrink-0">
        <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-slate-500" />
        <input
          value={query}
          onChange={(e) => type(e.target.value)}
          aria-label={t('Find an element')}
          placeholder={t('Name, symbol or atomic number…')}
          className="h-8 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-2.5 text-xs text-slate-900 placeholder:text-slate-500 focus:border-indigo-600 focus:outline-none"
        />
      </div>
      {nothing && <p role="status" className="text-xs text-rose-700">{t('No element fits this.')}</p>}

      <div className="custom-scrollbar flex-1 overflow-auto">
        <div className="grid min-w-[440px] grid-cols-[repeat(18,minmax(0,1fr))] gap-0.5" style={{ gridTemplateRows: 'repeat(7, auto) 8px repeat(2, auto)' }}>
          {ELEMENTS.map((e) => {
            const at = placeOf(e.z), on = selected.z === e.z;
            return (
              <button
                key={e.z}
                type="button"
                onClick={() => setSelected(e)}
                aria-label={`${e.name}, ${e.symbol}, ${e.z}`}
                aria-pressed={on}
                style={{ gridRow: at.row, gridColumn: at.column }}
                className={`flex h-[30px] flex-col items-center justify-center rounded border transition ${FAMILIES[familyOf(e.z)].tone} ${on ? 'relative ring-2 ring-indigo-600' : 'hover:brightness-95'} ${q && !found.get(e.z) ? 'opacity-30' : ''}`}
              >
                <span className="font-mono text-[8px] leading-none tabular-nums">{e.z}</span>
                <span className="mt-px text-[11px] font-bold leading-none">{e.symbol}</span>
              </button>
            );
          })}
          <span aria-hidden="true" style={{ gridRow: 6, gridColumn: 3 }} className="flex items-center justify-center text-[7px] text-slate-600">57–71</span>
          <span aria-hidden="true" style={{ gridRow: 7, gridColumn: 3 }} className="flex items-center justify-center text-[7px] text-slate-600">89–103</span>
        </div>
      </div>
    </div>
  );
};
