import React, { useMemo } from 'react';
import { plant, type Person } from '@shared/lab/genes';
import { t as tr } from '../../i18n';

/** A family tree in the usual signs: squares for men, circles for women, filled when ill. */

const STEP = 78, ROW = 104, R = 17, INK = '#0f172a';

export const FamilyTree: React.FC<{
  family: Person[];
  /** Written under each person, below the name. */
  notes?: Record<string, string>;
  marked?: string[];
  onPick?: (id: string) => void;
}> = ({ family, notes, marked = [], onPick }) => {
  const tree = useMemo(() => plant(family), [family]);
  const W = Math.max(tree.w, 2) * STEP + 34, H = ROW * (tree.h - 1) + 82;
  const X = (x: number) => 34 + STEP * (x + 0.5), Y = (y: number) => 26 + ROW * y;
  const say = (p: Person & { name: string }) => `${p.name}: ${p.sex === 'm' ? tr('man') : tr('woman')}, ${p.ill ? tr('ill') : tr('healthy')}`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto block w-full" style={{ minWidth: Math.min(W, 300), maxWidth: W * 1.25 }} role={onPick ? 'group' : 'img'} aria-label={`${tr('Family tree')}. ${tree.people.map(say).join('. ')}`} data-family-tree>
      {Array.from({ length: tree.h }, (_, y) => <text key={y} x={4} y={Y(y) + 5} fontSize={14} fontWeight={600} fill="#64748b">{['I', 'II', 'III', 'IV'][y]}</text>)}
      <g stroke={INK} strokeWidth={1.8} fill="none">
        {tree.couples.map(({ a, b, kids }) => {
          const mid = (X(a.x) + X(b.x)) / 2, bar = Y(a.y) + 60;
          const xs = kids.map((k) => X(k.x));
          return <path key={`${a.id}-${b.id}`} d={`M${X(a.x)} ${Y(a.y)}H${X(b.x)}M${mid} ${Y(a.y)}V${bar}M${Math.min(mid, ...xs)} ${bar}H${Math.max(mid, ...xs)}${kids.map((k) => `M${X(k.x)} ${bar}V${Y(k.y)}`).join('')}`} />;
        })}
      </g>
      {tree.people.map((p) => {
        const x = X(p.x), y = Y(p.y), on = marked.includes(p.id);
        const shape = { fill: p.ill ? INK : '#fff', stroke: on ? '#4338ca' : INK, strokeWidth: on ? 4 : 1.8 };
        return (
          <g
            key={p.id} data-person={p.id} data-name={p.name}
            {...(onPick ? { role: 'button', tabIndex: 0, 'aria-label': say(p), 'aria-pressed': p.ill, onClick: () => onPick(p.id), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(p.id); } }, className: 'cursor-pointer outline-none focus-visible:[&>*:first-child]:stroke-indigo-700' } : {})}
          >
            {p.sex === 'm' ? <rect x={x - R} y={y - R} width={2 * R} height={2 * R} {...shape} /> : <circle cx={x} cy={y} r={R + 1} {...shape} />}
            {/* The names stand to the right of the line that goes down. */}
            <text x={x} y={y + 33} fontSize={12.5} fontWeight={600} fill="#475569" textAnchor="middle" stroke="#fff" strokeWidth={3} paintOrder="stroke">{p.name}</text>
            {notes?.[p.id] && <text x={x} y={y + 48} fontSize={12.5} fontWeight={700} fill="#4338ca" textAnchor="middle" stroke="#fff" strokeWidth={5} paintOrder="stroke">{notes[p.id]}</text>}
          </g>
        );
      })}
    </svg>
  );
};
