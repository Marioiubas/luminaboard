import React, { useEffect, useRef, useState } from 'react';
import { Play, Terminal } from 'lucide-react';
import { decimal, t } from '../i18n';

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
              {decimal(rad.toFixed(3))}{' '}{t('rad')}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-2">
            <div className="text-[11px] font-medium text-slate-500">{t('sin / cos')}</div>
            <div className="font-mono text-xs font-semibold tabular-nums text-emerald-700">
              {decimal(Math.sin(rad).toFixed(2))} / {decimal(Math.cos(rad).toFixed(2))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
