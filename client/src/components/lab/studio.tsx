import React, { useMemo, useRef, useState } from 'react';
import { Loader2, Sparkles, Undo2 } from 'lucide-react';
import { SIM_EXAMPLES } from '@shared/sim/examples';
import { buildSim, type SimModel } from '@shared/sim/model';
import type { SimSpec } from '@shared/sim/spec';
import { t as tr } from '../../i18n';
import { LabButton, useLab, type LabProps } from './kit';
import { SimScreen } from './sim';

/**
 * The simulation studio: describe a phenomenon in words and Lumina writes it down as quantities and
 * formulas. What comes back is checked twice, on the server and here, before anything is drawn.
 */
const FIRST = JSON.stringify(SIM_EXAMPLES.damped);

const open = (json: string): SimModel | null => {
  try {
    const built = buildSim(JSON.parse(json));
    return built.ok ? built.model : null;
  } catch {
    return null;
  }
};
/** «k=20;m=1»: the sliders of a simulation whose names are not known beforehand. */
const readValues = (model: SimModel, text: string): Record<string, number> => {
  const said = new Map(text.split(';').map((p) => p.split('=') as [string, string]));
  return Object.fromEntries(model.spec.params.map((p) => {
    const n = Number(said.get(p.id) ?? NaN);
    return [p.id, Number.isFinite(n) ? Math.min(p.max, Math.max(p.min, n)) : p.value];
  }));
};

export const StudioLab: React.FC<LabProps> = (props) => {
  const { v, set, locked } = useLab(props, { spec: FIRST, vals: '', ai: false, playing: false, t: 0 });
  const model = useMemo(() => open(v.spec), [v.spec]);
  const [ask, setAsk] = useState('');
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState<string | null>(null);
  const before = useRef<{ spec: string; vals: string; ai: boolean } | null>(null);
  const values = model ? readValues(model, v.vals) : {};

  const build = async (change: boolean) => {
    const request = ask.trim();
    if (!request || busy) return;
    setBusy(true);
    setTrouble(null);
    try {
      const res = await fetch('/api/ai/simulation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ request, previous: change && model ? model.spec : undefined }),
      });
      const data = (await res.json().catch(() => ({}))) as { spec?: SimSpec | null; reply?: string; error?: string };
      const json = data.spec ? JSON.stringify(data.spec) : '';
      if (!res.ok || !open(json)) throw new Error(data.error || data.reply || tr('Couldn’t build the simulation.'));
      before.current = { spec: v.spec, vals: v.vals, ai: v.ai };
      set({ spec: json, vals: '', ai: true, playing: false, t: 0 });
      setAsk('');
    } catch (err) {
      setTrouble(err instanceof Error && err.message ? err.message : tr('Couldn’t build the simulation.'));
    } finally {
      setBusy(false);
    }
  };

  const panel = !locked && (
    <div className="space-y-2 rounded-xl border border-indigo-100 bg-indigo-50/50 p-2.5" data-studio>
      <label className="block text-xs font-semibold text-slate-900">
        {tr('Describe a phenomenon')}
        <textarea
          value={ask} rows={3} maxLength={500} disabled={busy}
          onChange={(e) => setAsk(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void build(false); } }}
          placeholder={tr('e.g. a ball falling in oil, with resistance in proportion to its speed')}
          className="mt-1 w-full resize-none rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-normal text-slate-900 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
        />
      </label>
      <div className="flex flex-wrap gap-1.5">
        <LabButton quiet primary disabled={busy || !ask.trim()} onClick={() => void build(false)}>{busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}{busy ? tr('Building and checking…') : tr('Build it')}</LabButton>
        <LabButton quiet disabled={busy || !ask.trim() || !model} onClick={() => void build(true)}>{tr('Change this one')}</LabButton>
        {before.current && !busy && <LabButton quiet onClick={() => { const b = before.current!; before.current = null; set({ ...b, playing: false, t: 0 }); }}><Undo2 className="h-3.5 w-3.5" />{tr('Back to the last one')}</LabButton>}
      </div>
      {trouble && <p role="alert" className="text-xs leading-relaxed text-rose-700">{trouble}</p>}
      {v.ai && !trouble && <p className="text-[11px] leading-relaxed text-slate-700">{tr('Lumina wrote this one. Units and numbers are checked; read the formulas under the picture before class.')}</p>}
    </div>
  );
  if (!model) return <div className="space-y-3 p-3"><p className="text-sm text-slate-700">{tr('This simulation cannot be opened.')}</p>{panel}</div>;
  return (
    <SimScreen
      key={v.spec} model={model} values={values} locked={locked} title clock={v} setClock={set}
      onValue={(id, n) => set({ vals: Object.entries({ ...values, [id]: n }).map(([k, x]) => `${k}=${x}`).join(';') })}
    >
      {panel}
    </SimScreen>
  );
};
