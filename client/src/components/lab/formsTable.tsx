import React, { useContext, useEffect, useState } from 'react';
import { t as tr, tn } from '../../i18n';
import { Bench, LabButton } from './kit';

/** A table of forms to read, or to fill in and have checked. `same` may answer 'letters': right but for its accents. A cell holds the accepted spellings; an empty one does not exist. */
export const FormsTable: React.FC<{
  caption: string; heads: string[]; rows: Array<{ name: string; cells: string[][] }>; fill: boolean;
  same: (said: string, want: string[]) => boolean | 'letters';
}> = ({ caption, heads, rows, fill, same }) => {
  const { hidden } = useContext(Bench);
  const key = `${caption}|${heads.join()}|${rows.map((r) => r.cells.map((c) => c[0]).join()).join(';')}`;
  const [said, setSaid] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState(false);
  useEffect(() => { setSaid({}); setChecked(false); }, [key, fill]);
  const all = rows.flatMap((r, i) => r.cells.flatMap((c, j) => (c.length ? [{ id: `${i}.${j}`, want: c }] : [])));
  const right = all.filter((c) => same(said[c.id] ?? '', c.want) === true).length;
  const near = all.filter((c) => same(said[c.id] ?? '', c.want) === 'letters').length;
  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white" data-forms-table>
        <table className="w-full border-collapse text-left text-sm text-slate-900">
          <caption className="border-b border-slate-200 px-3 py-2 text-left text-sm font-semibold">{caption}</caption>
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600"><th scope="col" className="px-3 py-2"><span className="sr-only">{tr('Form')}</span></th>{heads.map((h) => <th key={h} scope="col" className="px-2 py-2 font-medium">{h}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.name} className="border-b border-slate-100 last:border-b-0">
                <th scope="row" className="whitespace-nowrap px-3 py-1.5 text-xs font-medium text-slate-600">{r.name}</th>
                {r.cells.map((c, j) => {
                  const id = `${i}.${j}`;
                  if (!c.length) return <td key={j} className="px-2 py-1.5 text-slate-400">–</td>;
                  if (!fill) return <td key={j} className="whitespace-nowrap px-2 py-1.5">{hidden ? '?' : c.join(' / ')}</td>;
                  const how = same(said[id] ?? '', c), ok = how === true;
                  return (
                    <td key={j} className="min-w-[112px] px-1 py-1">
                      <input type="text" value={said[id] ?? ''} data-cell={id} data-how={checked ? String(how) : undefined} aria-label={`${r.name}, ${heads[j]}`} aria-invalid={checked && !ok ? true : undefined} maxLength={60} autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false}
                        onChange={(e) => { const text = e.target.value; setSaid((s) => ({ ...s, [id]: text })); setChecked(false); }}
                        className={`h-9 w-full rounded-md border px-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 ${!checked ? 'border-slate-200 bg-white' : ok ? 'border-emerald-400 bg-emerald-50' : how === 'letters' ? 'border-amber-400 bg-amber-50' : 'border-rose-400 bg-rose-50'}`} />
                      {checked && !ok && !hidden && <span className={`block px-1 pt-0.5 text-xs ${how === 'letters' ? 'text-amber-900' : 'text-rose-800'}`}>{c.join(' / ')}</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {fill && (
        <div className="flex flex-wrap items-center gap-3">
          <LabButton primary onClick={() => setChecked(true)}>{tr('Check')}</LabButton>
          {checked && <p role="status" className="text-sm font-medium text-slate-800" data-forms-score>{tr('{n} of {of} forms right', { n: right, of: all.length })}{near > 0 && `, ${tn(near, '1 more with a wrong accent or breathing', '{n} more with a wrong accent or breathing')}`}</p>}
        </div>
      )}
    </div>
  );
};
