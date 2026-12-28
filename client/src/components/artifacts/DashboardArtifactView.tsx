import React, { useEffect, useMemo, useState } from 'react';
import { DashboardArtifact, DashboardChart, SyncedState } from '@shared/types';
import { evaluateSafeMath } from '../../utils/safeMath';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Lightbulb, Lock, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { t } from '../../i18n';

/** The names in a legend are written in ink; the mark beside each carries the colour. */
const inInk = (name: React.ReactNode) => <span className="text-slate-700">{name}</span>;

interface DashboardArtifactViewProps {
  artifact: DashboardArtifact;
  syncMode?: 'follow_teacher' | 'student_sandbox';
  syncedState?: SyncedState;
  canEditSync?: boolean;
  onSyncStateChange?: (next: SyncedState) => void;
  compact?: boolean;
}

const KPI_TONES = {
  indigo: 'bg-indigo-50 border-indigo-200/80 text-indigo-950',
  emerald: 'bg-emerald-50 border-emerald-200/80 text-emerald-950',
  amber: 'bg-amber-50 border-amber-200/80 text-amber-950',
  rose: 'bg-rose-50 border-rose-200/80 text-rose-950',
};

const PIE_COLORS = ['#4f46e5', '#10b981', '#f59e0b', '#e11d48', '#0ea5e9', '#8b5cf6'];

function renderDynamicChart(chart: DashboardChart) {
  if (chart.chartType === 'bar') {
    return (
      <BarChart data={chart.data}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
        <XAxis dataKey={chart.xKey} tick={{ fontSize: 11, fill: '#475569' }} />
        <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
        <Tooltip />
        <Legend wrapperStyle={{ fontSize: 12 }} formatter={inInk} />
        {chart.series.map((s) => (
          <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} radius={[6, 6, 0, 0]} />
        ))}
      </BarChart>
    );
  }

  if (chart.chartType === 'area') {
    return (
      <AreaChart data={chart.data}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
        <XAxis dataKey={chart.xKey} tick={{ fontSize: 11, fill: '#475569' }} />
        <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
        <Tooltip />
        <Legend wrapperStyle={{ fontSize: 12 }} formatter={inInk} />
        {chart.series.map((s) => (
          <Area
            key={s.key}
            type="monotone"
            dataKey={s.key}
            name={s.label}
            stroke={s.color}
            fill={s.color}
            fillOpacity={0.2}
            strokeWidth={2.5}
          />
        ))}
      </AreaChart>
    );
  }

  if (chart.chartType === 'scatter') {
    const yKey = chart.series[0]?.key || 'y';
    return (
      <ScatterChart>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
        <XAxis type="number" dataKey={chart.xKey} name={chart.xKey} tick={{ fontSize: 11 }} />
        <YAxis type="number" dataKey={yKey} name={yKey} tick={{ fontSize: 11 }} />
        <Tooltip cursor={{ strokeDasharray: '3 3' }} />
        <Scatter
          name={chart.series[0]?.label || t('Points')}
          data={chart.data}
          fill={chart.series[0]?.color || '#4f46e5'}
        />
      </ScatterChart>
    );
  }

  if (chart.chartType === 'pie') {
    const valKey = chart.series[0]?.key || 'value';
    return (
      <PieChart>
        <Tooltip />
        <Legend wrapperStyle={{ fontSize: 12 }} formatter={inInk} />
        <Pie
          data={chart.data}
          dataKey={valKey}
          nameKey={chart.xKey}
          cx="50%"
          cy="50%"
          outerRadius={85}
          label
        >
          {chart.data.map((_, idx) => (
            <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
          ))}
        </Pie>
      </PieChart>
    );
  }

  return (
    <LineChart data={chart.data}>
      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
      <XAxis dataKey={chart.xKey} tick={{ fontSize: 11, fill: '#475569' }} />
      <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
      <Tooltip />
      <Legend wrapperStyle={{ fontSize: 12 }} formatter={inInk} />
      {chart.series.map((s) => (
        <Line
          key={s.key}
          type="monotone"
          dataKey={s.key}
          name={s.label}
          stroke={s.color}
          strokeWidth={2.8}
          dot={{ r: 3 }}
        />
      ))}
    </LineChart>
  );
}

export const DashboardArtifactView: React.FC<DashboardArtifactViewProps> = ({
  artifact,
  syncMode = 'follow_teacher',
  syncedState,
  canEditSync = true,
  onSyncStateChange,
  compact = false,
}) => {
  const initialSliders = useMemo(() => {
    const out: Record<string, number> = {};
    artifact.formulaPlot?.sliders.forEach((sl) => {
      out[sl.name] = sl.defaultValue;
    });
    return out;
  }, [artifact.formulaPlot]);

  const [sliderValues, setSliderValues] = useState<Record<string, number>>(initialSliders);

  useEffect(() => {
    if (syncMode === 'follow_teacher' && syncedState) {
      const numericPatch: Record<string, number> = {};
      for (const [k, v] of Object.entries(syncedState)) {
        if (typeof v === 'number') numericPatch[k] = v;
      }
      if (Object.keys(numericPatch).length > 0) {
        setSliderValues((prev) => ({ ...prev, ...numericPatch }));
      }
    }
  }, [syncMode, syncedState]);

  const isLockedToTeacher = !canEditSync && syncMode === 'follow_teacher';

  const updateSlider = (name: string, value: number) => {
    const next = { ...sliderValues, [name]: value };
    setSliderValues(next);
    if (canEditSync && syncMode === 'follow_teacher') {
      onSyncStateChange?.(next);
    }
  };

  const formulaData = useMemo(() => {
    const fp = artifact.formulaPlot;
    if (!fp) return [];
    const steps = 64;
    const pts: Array<Record<string, number | null>> = [];
    for (let i = 0; i <= steps; i++) {
      const x = fp.xMin + ((fp.xMax - fp.xMin) * i) / steps;
      const row: Record<string, number | null> = { x: Number(x.toFixed(2)) };
      fp.equations.forEach((eq, idx) => {
        const y = evaluateSafeMath(eq.expr, { ...sliderValues, x });
        row[`eq_${idx}`] = y;
      });
      pts.push(row);
    }
    return pts;
  }, [artifact.formulaPlot, sliderValues]);

  return (
    <div className={compact ? 'space-y-3' : 'space-y-5'}>
      {!compact && <p className="text-xs font-medium text-slate-600">{artifact.subtitle}</p>}

      {artifact.kpis.length > 0 && !compact && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {artifact.kpis.map((kpi, idx) => (
            <div key={idx} className={`rounded-2xl border p-3.5 ${KPI_TONES[kpi.tone || 'indigo']}`}>
              <div className="text-[11px] font-semibold uppercase tracking-wide opacity-75">
                {kpi.label}
              </div>
              <div className="text-xl font-extrabold mt-0.5 tabular-nums">{kpi.value}</div>
              {kpi.delta && <div className="text-[11px] font-medium opacity-80 mt-0.5">{kpi.delta}</div>}
            </div>
          ))}
        </div>
      )}

      {artifact.formulaPlot && (
        <div className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50/60 to-white p-3.5 space-y-3 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-indigo-600 text-white">
                <SlidersHorizontal className="w-3.5 h-3.5" />
              </span>
              <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                {artifact.formulaPlot.title}
              </h4>
            </div>
            <div className="flex items-center gap-2">
              {isLockedToTeacher ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2.5 py-0.5 text-[10px] font-bold text-indigo-800">
                  <Lock className="w-3 h-3" />{' '}{t('Follow Teacher')}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setSliderValues(initialSliders);
                    if (canEditSync && syncMode === 'follow_teacher') {
                      onSyncStateChange?.(initialSliders);
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {t('Reset')}
                </button>
              )}
            </div>
          </div>

          {artifact.formulaPlot.sliders.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-white rounded-xl border border-slate-200/80 p-2.5">
              {artifact.formulaPlot.sliders.map((sl) => {
                const val = sliderValues[sl.name] ?? sl.defaultValue;
                return (
                  <div key={sl.name} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-700">{sl.label}</span>
                      <span className="font-mono font-bold text-indigo-700">
                        {val}
                        {sl.unit ? ` ${sl.unit}` : ''}
                      </span>
                    </div>
                    <input
                      type="range"
                      disabled={isLockedToTeacher}
                      min={sl.min}
                      max={sl.max}
                      step={sl.step}
                      value={val}
                      onChange={(e) => updateSlider(sl.name, Number(e.target.value))}
                      className="w-full accent-indigo-600 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                    />
                  </div>
                );
              })}
            </div>
          )}

          <div className={`${compact ? 'h-48' : 'h-64'} w-full bg-white rounded-xl border border-slate-200/80 p-2`}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={formulaData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="x"
                  tick={{ fontSize: 11, fill: '#475569' }}
                  label={{
                    value: artifact.formulaPlot.xLabel,
                    position: 'insideBottomRight',
                    offset: -4,
                    fontSize: 11,
                  }}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#475569' }}
                  label={{
                    value: artifact.formulaPlot.yLabel,
                    angle: -90,
                    position: 'insideLeft',
                    fontSize: 11,
                  }}
                />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} formatter={inInk} />
                {artifact.formulaPlot.equations.map((eq, idx) => (
                  <Line
                    key={idx}
                    type="monotone"
                    dataKey={`eq_${idx}`}
                    name={eq.label}
                    stroke={eq.color}
                    strokeWidth={3}
                    dot={false}
                    connectNulls={false}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {artifact.charts.length > 0 && (!compact || !artifact.formulaPlot) && (
        <div
          className={`grid gap-4 ${
            !compact && artifact.charts.length > 1 ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'
          }`}
        >
          {(compact ? artifact.charts.slice(0, 1) : artifact.charts).map((chart) => (
            <div key={chart.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <h4 className="text-xs font-bold text-slate-900 mb-3">{chart.title}</h4>
              <div className={`${compact ? 'h-48' : 'h-60'} w-full`}>
                <ResponsiveContainer width="100%" height="100%">
                  {renderDynamicChart(chart)}
                </ResponsiveContainer>
              </div>
            </div>
          ))}
        </div>
      )}

      {artifact.insights.length > 0 && !compact && (
        <div className="rounded-2xl bg-amber-50/70 border border-amber-200/80 p-4 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
            <Lightbulb className="w-4 h-4 text-amber-600" />
            {t('Classroom Insights')}
          </div>
          <ul className="space-y-1 text-xs text-amber-950/90 list-disc pl-5">
            {artifact.insights.map((ins, i) => (
              <li key={i}>{ins}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
