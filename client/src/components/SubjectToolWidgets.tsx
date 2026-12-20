import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Play, Search, Terminal } from 'lucide-react';
import { t } from '../i18n';

const CODE_PRESETS: Array<{ label: string; code: string }> = [
  {
    label: t('Projectile Range'),
    code: `const v0 = 28;\nconst g = 9.81;\nfor (const deg of [15, 30, 45, 60, 75]) {\n  const rad = (deg * Math.PI) / 180;\n  const range = (v0 * v0 * Math.sin(2 * rad)) / g;\n  console.log(\`\${deg} deg -> Range = \${range.toFixed(2)} m\`);\n}`,
  },
  {
    label: t('Recursion & Fib'),
    code: `function fib(n) {\n  if (n <= 1) return n;\n  return fib(n - 1) + fib(n - 2);\n}\nconsole.log('First 8 Fibonacci:', [0,1,2,3,4,5,6,7].map(fib));`,
  },
  {
    label: t('Quadratic Roots'),
    code: `const a = 2, b = -7, c = 3;\nconst disc = b * b - 4 * a * c;\nconst r1 = (-b + Math.sqrt(disc)) / (2 * a);\nconst r2 = (-b - Math.sqrt(disc)) / (2 * a);\nconsole.log({ discriminant: disc, roots: [r1, r2] });`,
  },
];

export const CodeSandboxWidget: React.FC = () => {
  const [presetIndex, setPresetIndex] = useState(0);
  const [code, setCode] = useState(CODE_PRESETS[0].code);
  const [logs, setLogs] = useState<string[]>([t('Click "Run JS" to execute inside the isolated sandbox.')]);
  const [runNonce, setRunNonce] = useState(0);
  const [srcDoc, setSrcDoc] = useState('');
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const activeRunRef = useRef('');

  useEffect(() => {
    const handler = (ev: MessageEvent) => {
      if (ev.source !== iframeRef.current?.contentWindow) return;
      const data = ev.data as {
        type?: string;
        runId?: string;
        logs?: string[];
        error?: string;
      } | null;
      if (!data || data.type !== 'luminaboard-sandbox-result' || data.runId !== activeRunRef.current) {
        return;
      }
      const next = [...(data.logs || [])];
      if (data.error) next.push(t('Error: {error}', { error: data.error }));
      setLogs(next.length > 0 ? next : ['(Executed cleanly with no console output)']);
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, []);

  const executeCode = () => {
    const runId = `run-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    activeRunRef.current = runId;
    const serializedCode = JSON.stringify(code);
    const serializedId = JSON.stringify(runId);

    const html = `<!doctype html><html><body><script>
      (function () {
        var logs = [];
        var fmt = function (v) {
          if (typeof v === 'string') return v;
          try { return JSON.stringify(v); } catch (_) { return String(v); }
        };
        var fakeConsole = {
          log: function () { logs.push(Array.prototype.slice.call(arguments).map(fmt).join(' ')); },
          warn: function () { logs.push('[warn] ' + Array.prototype.slice.call(arguments).map(fmt).join(' ')); },
          error: function () { logs.push('[error] ' + Array.prototype.slice.call(arguments).map(fmt).join(' ')); }
        };
        var errMsg = '';
        try {
          var fn = new Function('console', ${serializedCode});
          fn(fakeConsole);
        } catch (err) {
          errMsg = err && err.message ? err.message : String(err);
        }
        window.parent.postMessage({ type: 'luminaboard-sandbox-result', runId: ${serializedId}, logs: logs, error: errMsg }, '*');
      })();
    <\/script></body></html>`;

    setSrcDoc(html);
    setRunNonce((n) => n + 1);
  };

  return (
    <div className="flex h-full flex-col gap-2.5 bg-white p-3 text-slate-900">
      <div className="flex items-center justify-between gap-2">
        <select
          aria-label={t('Code preset')}
          value={presetIndex}
          onChange={(e) => {
            const idx = Number(e.target.value);
            setPresetIndex(idx);
            setCode(CODE_PRESETS[idx].code);
          }}
          className="h-8 min-w-0 flex-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 outline-none focus:border-indigo-600"
        >
          {CODE_PRESETS.map((p, idx) => (
            <option key={p.label} value={idx}>
              {t('Preset:')}{' '}{p.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={executeCode}
          className="inline-flex h-8 flex-shrink-0 items-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800 transition-colors"
        >
          <Play className="h-3.5 w-3.5" />
          {t('Run JS')}
        </button>
      </div>

      <textarea
        value={code}
        onChange={(e) => setCode(e.target.value)}
        spellCheck={false}
        className="min-h-[100px] flex-1 resize-none rounded-xl border border-slate-800 bg-slate-900 p-3 font-mono text-xs leading-relaxed text-emerald-300 focus:border-indigo-500 focus:outline-none custom-scrollbar-dark"
      />

      <div className="rounded-xl border border-slate-800 bg-slate-950 p-2.5 font-mono text-xs text-slate-100">
        <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          <Terminal className="h-3.5 w-3.5" />
          {t('Sandboxed Console')}
        </div>
        <div className="max-h-24 space-y-0.5 overflow-y-auto custom-scrollbar-dark text-slate-200">
          {logs.map((line, i) => (
            <div key={i} className="whitespace-pre-wrap break-words">
              &gt; {line}
            </div>
          ))}
        </div>
      </div>

      {srcDoc && (
        <iframe
          key={runNonce}
          ref={iframeRef}
          title={t('Isolated JS Sandbox')}
          sandbox="allow-scripts"
          srcDoc={srcDoc}
          className="hidden"
        />
      )}
    </div>
  );
};

interface ChemElement {
  z: number;
  sym: string;
  name: string;
  mass: string;
  group: string;
  config: string;
  tone: string;
}

const ELEMENTS: ChemElement[] = [
  { z: 1, sym: 'H', name: 'Hydrogen', mass: '1.008', group: t('Nonmetal'), config: '1s1', tone: 'bg-sky-50 text-sky-900 border-sky-200' },
  { z: 2, sym: 'He', name: 'Helium', mass: '4.0026', group: t('Noble Gas'), config: '1s2', tone: 'bg-indigo-50 text-indigo-900 border-indigo-200' },
  { z: 3, sym: 'Li', name: 'Lithium', mass: '6.94', group: t('Alkali Metal'), config: '[He] 2s1', tone: 'bg-rose-50 text-rose-900 border-rose-200' },
  { z: 4, sym: 'Be', name: 'Beryllium', mass: '9.012', group: t('Alkaline Earth'), config: '[He] 2s2', tone: 'bg-amber-50 text-amber-900 border-amber-200' },
  { z: 5, sym: 'B', name: 'Boron', mass: '10.81', group: 'Metalloid', config: '[He] 2s2 2p1', tone: 'bg-emerald-50 text-emerald-900 border-emerald-200' },
  { z: 6, sym: 'C', name: 'Carbon', mass: '12.011', group: t('Nonmetal'), config: '[He] 2s2 2p2', tone: 'bg-sky-50 text-sky-900 border-sky-200' },
  { z: 7, sym: 'N', name: 'Nitrogen', mass: '14.007', group: t('Nonmetal'), config: '[He] 2s2 2p3', tone: 'bg-sky-50 text-sky-900 border-sky-200' },
  { z: 8, sym: 'O', name: 'Oxygen', mass: '15.999', group: t('Nonmetal'), config: '[He] 2s2 2p4', tone: 'bg-sky-50 text-sky-900 border-sky-200' },
  { z: 9, sym: 'F', name: 'Fluorine', mass: '18.998', group: t('Halogen'), config: '[He] 2s2 2p5', tone: 'bg-emerald-50 text-emerald-900 border-emerald-200' },
  { z: 10, sym: 'Ne', name: 'Neon', mass: '20.180', group: t('Noble Gas'), config: '[He] 2s2 2p6', tone: 'bg-indigo-50 text-indigo-900 border-indigo-200' },
  { z: 11, sym: 'Na', name: 'Sodium', mass: '22.990', group: t('Alkali Metal'), config: '[Ne] 3s1', tone: 'bg-rose-50 text-rose-900 border-rose-200' },
  { z: 12, sym: 'Mg', name: 'Magnesium', mass: '24.305', group: t('Alkaline Earth'), config: '[Ne] 3s2', tone: 'bg-amber-50 text-amber-900 border-amber-200' },
  { z: 13, sym: 'Al', name: 'Aluminum', mass: '26.982', group: 'Post-Transition', config: '[Ne] 3s2 3p1', tone: 'bg-slate-100 text-slate-800 border-slate-300' },
  { z: 14, sym: 'Si', name: 'Silicon', mass: '28.085', group: 'Metalloid', config: '[Ne] 3s2 3p2', tone: 'bg-emerald-50 text-emerald-900 border-emerald-200' },
  { z: 15, sym: 'P', name: 'Phosphorus', mass: '30.974', group: t('Nonmetal'), config: '[Ne] 3s2 3p3', tone: 'bg-sky-50 text-sky-900 border-sky-200' },
  { z: 16, sym: 'S', name: 'Sulfur', mass: '32.06', group: t('Nonmetal'), config: '[Ne] 3s2 3p4', tone: 'bg-sky-50 text-sky-900 border-sky-200' },
  { z: 17, sym: 'Cl', name: 'Chlorine', mass: '35.45', group: t('Halogen'), config: '[Ne] 3s2 3p5', tone: 'bg-emerald-50 text-emerald-900 border-emerald-200' },
  { z: 18, sym: 'Ar', name: 'Argon', mass: '39.948', group: t('Noble Gas'), config: '[Ne] 3s2 3p6', tone: 'bg-indigo-50 text-indigo-900 border-indigo-200' },
  { z: 19, sym: 'K', name: 'Potassium', mass: '39.098', group: t('Alkali Metal'), config: '[Ar] 4s1', tone: 'bg-rose-50 text-rose-900 border-rose-200' },
  { z: 20, sym: 'Ca', name: 'Calcium', mass: '40.078', group: t('Alkaline Earth'), config: '[Ar] 4s2', tone: 'bg-amber-50 text-amber-900 border-amber-200' },
  { z: 26, sym: 'Fe', name: 'Iron', mass: '55.845', group: t('Transition Metal'), config: '[Ar] 3d6 4s2', tone: 'bg-slate-100 text-slate-900 border-slate-300' },
  { z: 29, sym: 'Cu', name: 'Copper', mass: '63.546', group: t('Transition Metal'), config: '[Ar] 3d10 4s1', tone: 'bg-slate-100 text-slate-900 border-slate-300' },
  { z: 30, sym: 'Zn', name: 'Zinc', mass: '65.38', group: t('Transition Metal'), config: '[Ar] 3d10 4s2', tone: 'bg-slate-100 text-slate-900 border-slate-300' },
  { z: 35, sym: 'Br', name: 'Bromine', mass: '79.904', group: t('Halogen'), config: '[Ar] 3d10 4s2 4p5', tone: 'bg-emerald-50 text-emerald-900 border-emerald-200' },
  { z: 47, sym: 'Ag', name: 'Silver', mass: '107.87', group: t('Transition Metal'), config: '[Kr] 4d10 5s1', tone: 'bg-slate-100 text-slate-900 border-slate-300' },
  { z: 53, sym: 'I', name: 'Iodine', mass: '126.90', group: t('Halogen'), config: '[Kr] 4d10 5s2 5p5', tone: 'bg-emerald-50 text-emerald-900 border-emerald-200' },
  { z: 79, sym: 'Au', name: 'Gold', mass: '196.97', group: t('Transition Metal'), config: '[Xe] 4f14 5d10 6s1', tone: 'bg-slate-100 text-slate-900 border-slate-300' },
  { z: 92, sym: 'U', name: 'Uranium', mass: '238.03', group: t('Actinide'), config: '[Rn] 5f3 6d1 7s2', tone: 'bg-rose-50 text-rose-900 border-rose-200' },
];

export const PeriodicTableWidget: React.FC = () => {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<ChemElement>(ELEMENTS[5]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ELEMENTS;
    return ELEMENTS.filter(
      (e) =>
        e.name.toLowerCase().includes(q) ||
        e.sym.toLowerCase().includes(q) ||
        String(e.z) === q
    );
  }, [query]);

  return (
    <div className="flex h-full flex-col gap-2.5 bg-white p-3 text-slate-900">
      <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
        <div className="min-w-0">
          <div className="flex items-baseline gap-2">
            <span className="text-lg font-bold text-indigo-600">{selected.sym}</span>
            <span className="text-sm font-semibold text-slate-900 truncate">{selected.name}</span>
            <span className="font-mono text-xs tabular-nums text-slate-500">Z = {selected.z}</span>
          </div>
          <div className="mt-0.5 text-xs text-slate-600">
            {t('Mass:')}{' '}<span className="font-mono tabular-nums font-medium text-slate-800">{selected.mass} u</span>
            {' · '}
            {t('Config:')}{' '}<code className="font-mono font-medium text-emerald-700">{selected.config}</code>
          </div>
        </div>
        <span className={`flex-shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${selected.tone}`}>
          {selected.group}
        </span>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-slate-500" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('Filter element (e.g. Carbon, C, 6)...')}
          className="h-8 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-2.5 text-xs text-slate-900 placeholder:text-slate-500 focus:border-indigo-600 focus:outline-none"
        />
      </div>

      <div className="grid flex-1 grid-cols-[repeat(auto-fill,minmax(46px,1fr))] content-start gap-1.5 overflow-y-auto custom-scrollbar pr-0.5">
        {filtered.map((el) => (
          <button
            key={el.z}
            type="button"
            onClick={() => setSelected(el)}
            className={`flex min-h-[42px] flex-col items-center justify-center rounded-lg border p-1 transition ${el.tone} ${
              selected.z === el.z
                ? 'ring-2 ring-indigo-600 ring-offset-1 font-bold'
                : 'hover:brightness-95'
            }`}
          >
            <span className="font-mono text-[11px] leading-none opacity-75 tabular-nums">{el.z}</span>
            <span className="mt-0.5 text-xs font-bold leading-none">{el.sym}</span>
          </button>
        ))}
      </div>
    </div>
  );
};

export const ProtractorWidget: React.FC = () => {
  const [angle, setAngle] = useState(45);
  const rad = (angle * Math.PI) / 180;
  const cx = 130;
  const cy = 128;
  const radius = 92;
  const tipX = cx + radius * Math.cos(-rad);
  const tipY = cy + radius * Math.sin(-rad);

  const kind =
    angle === 0 || angle === 180 || angle === 360
      ? 'Straight / Zero'
      : angle === 90
      ? t('Right')
      : angle < 90
      ? t('Acute')
      : angle < 180
      ? t('Obtuse')
      : t('Reflex');

  return (
    <div className="flex h-full flex-col justify-between gap-2 bg-white p-3 text-slate-900">
      <div className="flex min-h-0 flex-1 items-center justify-center rounded-xl border border-slate-200 bg-slate-50/70 p-2">
        <svg viewBox="0 0 260 148" className="h-full max-h-36 w-full max-w-[260px]">
          <path
            d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy} Z`}
            fill="rgba(79, 70, 229, 0.08)"
            stroke="#4f46e5"
            strokeWidth="2"
          />
          {[0, 30, 45, 60, 90, 120, 135, 150, 180].map((tick) => {
            const tr = (tick * Math.PI) / 180;
            const x1 = cx + (radius - 10) * Math.cos(-tr);
            const y1 = cy + (radius - 10) * Math.sin(-tr);
            const x2 = cx + radius * Math.cos(-tr);
            const y2 = cy + radius * Math.sin(-tr);
            return (
              <line
                key={tick}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="#64748b"
                strokeWidth="1.5"
              />
            );
          })}
          <line x1={cx} y1={cy} x2={cx + radius} y2={cy} stroke="#0f172a" strokeWidth="2.5" />
          <line x1={cx} y1={cy} x2={tipX} y2={tipY} stroke="#d97706" strokeWidth="3" />
          <circle cx={tipX} cy={tipY} r="5" fill="#d97706" />
          <circle cx={cx} cy={cy} r="4" fill="#4f46e5" />
        </svg>
      </div>

      <div className="space-y-2 flex-shrink-0">
        <input
          type="range"
          min={0}
          max={180}
          value={angle}
          onChange={(e) => setAngle(Number(e.target.value))}
          aria-label={t('Protractor angle in degrees')}
          className="w-full accent-indigo-600"
        />
        <div className="grid grid-cols-3 gap-1.5 text-center">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-2">
            <div className="text-[11px] font-medium text-slate-500">{t('Degrees')}</div>
            <div className="font-mono text-xs font-semibold tabular-nums text-amber-700">
              {angle}{'° ·'}{' '}{kind}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-2">
            <div className="text-[11px] font-medium text-slate-500">{t('Radians')}</div>
            <div className="font-mono text-xs font-semibold tabular-nums text-indigo-600">
              {rad.toFixed(3)}{' '}{t('rad')}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-2">
            <div className="text-[11px] font-medium text-slate-500">{t('sin / cos')}</div>
            <div className="font-mono text-xs font-semibold tabular-nums text-emerald-700">
              {Math.sin(rad).toFixed(2)} / {Math.cos(rad).toFixed(2)}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
