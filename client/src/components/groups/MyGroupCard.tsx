import React, { useState } from 'react';
import { ChevronDown, ExternalLink, Users } from 'lucide-react';
import type { ClassGroups } from '@shared/learning/groups';
import { t as tr } from '../../i18n';

/** A student's group: who is in it and what they do. */
export const MyGroupCard: React.FC<{ groups?: ClassGroups | null }> = ({ groups }) => {
  const [shut, setShut] = useState<string | null>(null);
  const g = groups?.groups[0];
  if (!groups || !g) return null;
  const small = shut === groups.id;
  return (
    <section data-my-group={g.no} aria-label={tr('My group')} className="pointer-events-auto absolute left-3 top-14 z-30 w-[min(20rem,calc(100%-1.5rem))] rounded-2xl border border-slate-200 bg-white p-3 shadow-float">
      <button type="button" aria-expanded={!small} onClick={() => setShut(small ? null : groups.id)} className="flex min-h-8 w-full items-center gap-2 text-left text-sm font-bold text-slate-900">
        <Users className="h-4 w-4 text-indigo-600" />
        <span className="flex-1">{tr('You are in group {n}', { n: g.no })}</span>
        <ChevronDown className={`h-4 w-4 text-slate-500 transition-transform ${small ? '-rotate-90' : ''}`} />
      </button>
      {!small && (
        <div className="mt-1 space-y-2 text-sm text-slate-700">
          <p>{g.members.map((m) => m.name).join(', ')}</p>
          {g.note && <p className="whitespace-pre-line rounded-lg bg-slate-50 px-2.5 py-2">{g.note}</p>}
          {g.work && (
            <a href={`/?view=class-exam&id=${encodeURIComponent(g.work.paperId)}&s=${encodeURIComponent(g.work.shareToken)}`} target="_blank" rel="noopener" className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-indigo-600 px-3 font-semibold text-white hover:bg-indigo-700">
              <ExternalLink className="h-4 w-4" />{tr('Open the exercises')}
            </a>
          )}
        </div>
      )}
    </section>
  );
};
