import React, { useMemo } from 'react';
import { BookOpen, ExternalLink } from 'lucide-react';
import { GRADE_NAMES } from '@shared/books';
import { bookPlaces } from '@shared/lab/bookLinks';
import { getLang, t as tr } from '../../i18n';

const lang = getLang() === 'el' ? 'el' : 'en';
const small = 'inline-flex min-h-[28px] items-center gap-1 rounded-md bg-slate-100 px-2 text-xs font-medium text-slate-800 hover:bg-indigo-100 hover:text-indigo-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500';

const Out: React.FC<{ href: string; className: string; children: React.ReactNode }> = ({ href, className, children }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className={className}>{children}<ExternalLink className="h-3 w-3 flex-shrink-0 text-slate-500" aria-label={tr('opens in a new tab')} /></a>
);

/** Where an experiment fits in the school books, with the books' own exercises and official solutions. */
const LabChapters: React.FC<{ lab: string; /** Inside another panel, without a frame of its own. */ inside?: boolean }> = ({ lab, inside }) => {
  const places = useMemo(() => bookPlaces(lab), [lab]);
  if (!places.length) return null;
  return (
    <section className={inside ? 'max-w-3xl' : 'rounded-2xl border border-slate-200 bg-white p-4'} data-lab-books>
      <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900"><BookOpen className="h-4 w-4 text-indigo-600" />{tr('In the school books')}</h2>
      <ul className="mt-2 divide-y divide-slate-100">
        {places.map((p) => (
          <li key={p.url} className="py-2 text-sm text-slate-800">
            <div className="flex items-baseline gap-3">
              <span className="w-[76px] flex-shrink-0 text-xs text-slate-600">{GRADE_NAMES[p.grade][lang]}</span>
              <div className="min-w-0 flex-1 space-y-1.5">
                <Out href={p.url} className="inline-flex items-center gap-1.5 hover:text-indigo-700">{p.subject}: {p.title}</Out>
                {(p.exercises.length > 0 || p.solutions) && (
                  <div className="flex flex-wrap gap-1.5">
                    {p.exercises.map((e) => <Out key={e.url} href={e.url} className={small}>{e.title}</Out>)}
                    {p.solutions && <Out href={p.solutions.url} className={small}>{tr('Official solutions (PDF)')}</Out>}
                  </div>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
};
export default LabChapters;
