import React from 'react';
import type { ExamChart } from '@shared/exam/types';

const W = 560, H = 290, LEFT = 58, RIGHT = 60, TOP = 34, BOTTOM = 46;
const INK = '#0f172a', SOFT = '#475569', GRID = '#e2e8f0';
const DASHES = [undefined, '7 5', '2 4'];
const written = (v: number) => String(v).replace('.', ',');

/** A graph of an exam question. One ink, so that it reads the same on paper: lines differ by their dashes and end with their name. */
export const LineChart: React.FC<{ chart: ExamChart }> = ({ chart }) => {
  const xs = [...chart.xTicks, ...chart.lines.flatMap((l) => l.points.map((p) => p[0]))];
  const ys = [0, ...(chart.yTicks ?? []), ...chart.lines.flatMap((l) => l.points.map((p) => p[1]))];
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y1 = Math.max(...ys) * (chart.yTicks ? 1 : 1.08);
  const X = (v: number) => LEFT + ((v - x0) / (x1 - x0)) * (W - LEFT - RIGHT);
  const Y = (v: number) => H - BOTTOM - (v / y1) * (H - TOP - BOTTOM);
  // Names at the ends of the lines, pushed apart when the lines finish close together.
  const names = chart.lines.map((l, i) => ({ i, name: l.name, y: Y(l.points[l.points.length - 1][1]) })).filter((n) => n.name).sort((a, b) => a.y - b.y);
  names.forEach((n, i) => { if (i && n.y - names[i - 1].y < 17) n.y = names[i - 1].y + 17; });
  const over = (names[names.length - 1]?.y ?? 0) - (H - BOTTOM - 4);
  if (over > 0) names.forEach((n) => { n.y -= over; });
  const title = `${chart.y} – ${chart.x}${names.length > 1 ? `: ${chart.lines.map((l) => l.name).join(', ')}` : ''}`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title} className="h-auto w-full" lang="el" fontFamily="inherit">
      {chart.yTicks?.map((v) => (
        <g key={v}>
          <line x1={LEFT} x2={W - RIGHT} y1={Y(v)} y2={Y(v)} stroke={GRID} />
          <text x={LEFT - 8} y={Y(v) + 4} textAnchor="end" fontSize="12" fill={SOFT}>{written(v)}</text>
        </g>
      ))}
      {chart.xTicks.map((v) => (
        <g key={v}>
          <line x1={X(v)} x2={X(v)} y1={H - BOTTOM} y2={H - BOTTOM + 5} stroke={SOFT} />
          <text x={X(v)} y={H - BOTTOM + 18} textAnchor="middle" fontSize="12" fill={SOFT}>{written(v)}</text>
        </g>
      ))}
      {chart.marks?.map((m) => (
        <g key={m.x}>
          <line x1={X(m.x)} x2={X(m.x)} y1={TOP} y2={H - BOTTOM} stroke={SOFT} strokeWidth="1" />
          <text x={X(m.x) + (X(m.x) > W * 0.6 ? 4 : -4)} y={TOP - 6} textAnchor={X(m.x) > W * 0.6 ? 'end' : 'start'} fontSize="12" fill={INK}>{m.label}</text>
        </g>
      ))}
      <path d={`M${LEFT} ${TOP - 4}V${H - BOTTOM}H${W - RIGHT + 4}`} fill="none" stroke={SOFT} strokeWidth="1.5" />
      <text x={(LEFT + W - RIGHT) / 2} y={H - 8} textAnchor="middle" fontSize="12.5" fill={INK}>{chart.x}</text>
      <text transform={`translate(14 ${(TOP + H - BOTTOM) / 2}) rotate(-90)`} textAnchor="middle" fontSize="12.5" fill={INK}>{chart.y}</text>
      {chart.lines.map((l, i) => (
        <polyline key={i} points={l.points.map(([x, y]) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join(' ')} fill="none" stroke={INK} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" strokeDasharray={DASHES[i % DASHES.length]} />
      ))}
      {names.map((n) => <text key={n.i} x={W - RIGHT + 8} y={n.y + 4} fontSize="14" fontWeight="600" fill={INK}>{n.name}</text>)}
    </svg>
  );
};
