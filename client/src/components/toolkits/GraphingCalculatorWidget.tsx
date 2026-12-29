import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Eye, EyeOff, Minus, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { compileExpression, type CompiledExpression } from '../../utils/calcEngine';
import { getLang, t, decimal } from '../../i18n';

interface FunctionRow {
  id: number;
  expr: string;
  color: string;
  visible: boolean;
}

interface View {
  /** World coordinates at the centre of the plot. */
  cx: number;
  cy: number;
  /** World units per CSS pixel on each axis. */
  sx: number;
  sy: number;
}

interface Size {
  width: number;
  height: number;
}

interface CompiledRow {
  fn: CompiledExpression | null;
  error: string | null;
}

const CURVE_COLORS = ['#4f46e5', '#e11d48', '#047857', '#d97706'];
const MAX_FUNCTIONS = 4;
const MIN_SCALE = 1e-7;
const MAX_SCALE = 1e7;
const WIDE_LAYOUT_PX = 600;

/** An expression with the names the class uses: ημ(x) in Greek. */
const named = (expr: string) => (getLang() === 'el' ? expr.replace(/sin\(/g, 'ημ(').replace(/cos\(/g, 'συν(').replace(/tan\(/g, 'εφ(') : expr);

const PRESETS: Array<{ label: string; exprs: string[]; range?: [number, number, number, number] }> = [
  { label: t('Sine wave: sin(x)'), exprs: ['sin(x)'] },
  { label: t('Parabola: x^2 - 4'), exprs: ['x^2 - 4'] },
  {
    label: t('Damped oscillation: exp(-x/3)*cos(2*x)'),
    exprs: ['exp(-x/3)*cos(2*x)', 'exp(-x/3)', '-exp(-x/3)'],
    range: [-1, 12, -1.4, 1.4],
  },
  { label: t('Projectile: -4.9*x^2 + 15*x'), exprs: ['-4.9*x^2 + 15*x'], range: [-0.5, 3.6, -2, 13] },
  { label: t('Trig family: sin, cos, tan'), exprs: ['sin(x)', 'cos(x)', 'tan(x)'], range: [-7, 7, -3, 3] },
  { label: t('Asymptote: 1/(x - 2)'), exprs: ['1/(x - 2)'] },
  { label: t('Exponential vs log'), exprs: ['exp(x)', 'ln(x)', 'x'], range: [-4, 6, -4, 6] },
  { label: t('Straight lines: y = mx + c'), exprs: ['2*x + 1', '-0.5*x + 3'] },
  { label: t('Cube root: x^(1/3)'), exprs: ['x^(1/3)'], range: [-10, 10, -3, 3] },
];

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function useElementSize<T extends HTMLElement>(): [React.RefObject<T>, Size] {
  const ref = useRef<T>(null);
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const width = Math.round(el.clientWidth);
      const height = Math.round(el.clientHeight);
      setSize((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
    };
    update();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', update);
      return () => window.removeEventListener('resize', update);
    }
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size];
}

function defaultView(size: Size): View {
  const s = 20 / Math.max(1, size.width);
  return { cx: 0, cy: 0, sx: s, sy: s };
}

function viewFromRange(range: [number, number, number, number], size: Size): View {
  const [x0, x1, y0, y1] = range;
  return {
    cx: (x0 + x1) / 2,
    cy: (y0 + y1) / 2,
    sx: (x1 - x0) / Math.max(1, size.width),
    sy: (y1 - y0) / Math.max(1, size.height),
  };
}

function zoomView(v: View, factor: number, px: number, py: number, size: Size): View {
  const wx = v.cx + (px - size.width / 2) * v.sx;
  const wy = v.cy - (py - size.height / 2) * v.sy;
  const sx = clamp(v.sx * factor, MIN_SCALE, MAX_SCALE);
  const sy = clamp(v.sy * factor, MIN_SCALE, MAX_SCALE);
  return { sx, sy, cx: wx - (px - size.width / 2) * sx, cy: wy + (py - size.height / 2) * sy };
}

function niceStep(raw: number): { step: number; minorDiv: number } {
  const exp = Math.floor(Math.log10(raw));
  const base = raw / 10 ** exp;
  if (base < 1.5) return { step: 10 ** exp, minorDiv: 5 };
  if (base < 3.5) return { step: 2 * 10 ** exp, minorDiv: 4 };
  if (base < 7.5) return { step: 5 * 10 ** exp, minorDiv: 5 };
  return { step: 10 ** (exp + 1), minorDiv: 5 };
}

function tickValues(min: number, max: number, step: number, limit = 400): number[] {
  const k0 = Math.ceil(min / step);
  const k1 = Math.floor(max / step);
  const out: number[] = [];
  for (let k = k0; k <= k1 && out.length < limit; k++) out.push(k === 0 ? 0 : k * step);
  return out;
}

function trimZeros(s: string): string {
  return s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s;
}

function formatTick(v: number, step: number): string {
  if (v === 0) return '0';
  if (step >= 1e5 || step < 1e-4) {
    const [m, e] = v.toExponential(2).split('e');
    return decimal(`${trimZeros(m)}e${Number(e)}`).replace(/-/g, '−');
  }
  const decimals = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
  return decimal(String(Number(v.toFixed(decimals)))).replace(/-/g, '−');
}

function formatReadout(v: number, unitsPerPx: number): string {
  const abs = Math.abs(v);
  if (abs !== 0 && (abs >= 1e6 || abs < 1e-4)) return decimal(v.toExponential(3));
  const decimals = clamp(Math.ceil(-Math.log10(unitsPerPx)) + 1, 0, 8);
  const s = v.toFixed(decimals);
  return Number(s) === 0 ? '0' : decimal(String(Number(s)));
}

/** Sample one curve per pixel column, breaking the path at gaps and asymptotes. */
function buildCurvePath(fn: CompiledExpression, view: View, size: Size): string {
  const { width: w, height: h } = size;
  if (w <= 0 || h <= 0) return '';
  const xMin = view.cx - (view.sx * w) / 2;
  const yTop = view.cy + (view.sy * h) / 2;
  const limit = h * 4;
  const evalAt = (x: number): number | null => {
    const y = fn({ x });
    return Number.isFinite(y) ? y : null;
  };

  let d = '';
  let prev: { py: number; y: number } | null = null;
  for (let px = 0; px <= w; px++) {
    const x = xMin + px * view.sx;
    const y = evalAt(x);
    if (y === null) {
      prev = null;
      continue;
    }
    const py = (yTop - y) / view.sy;
    let connect = prev !== null;
    if (prev && Math.abs(py - prev.py) > h) {
      // Big jump: only join if the midpoint lies between the neighbours (steep but continuous).
      const ym = evalAt(x - view.sx / 2);
      if (ym === null || ym > Math.max(prev.y, y) || ym < Math.min(prev.y, y)) connect = false;
    }
    const cpy = clamp(py, -limit, h + limit).toFixed(1);
    d += `${connect ? 'L' : 'M'}${px} ${cpy}`;
    prev = { py, y };
  }
  return d;
}

export const GraphingCalculatorWidget: React.FC = () => {
  const baseId = useId();
  const nextIdRef = useRef(2);
  const [rows, setRows] = useState<FunctionRow[]>([
    { id: 1, expr: named('sin(x)'), color: CURVE_COLORS[0], visible: true },
  ]);
  const [viewState, setViewState] = useState<View | null>(null);
  const [hoverPx, setHoverPx] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const [presetValue, setPresetValue] = useState('');

  const [rootRef, rootSize] = useElementSize<HTMLDivElement>();
  const [plotRef, size] = useElementSize<HTMLDivElement>();
  const sizeRef = useRef(size);
  sizeRef.current = size;

  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    ratioX: number;
    ratioY: number;
    view: View;
  } | null>(null);

  const view = viewState ?? defaultView(size);
  const isWide = rootSize.width >= WIDE_LAYOUT_PX;
  const compactControls = size.width > 0 && size.width < 420;

  const compiled: CompiledRow[] = useMemo(
    () =>
      rows.map((r) => {
        if (!r.expr.trim()) return { fn: null, error: null };
        const res = compileExpression(r.expr, { variables: ['x'] });
        return res.ok ? { fn: res.evaluate, error: null } : { fn: null, error: res.error };
      }),
    [rows]
  );

  const paths = useMemo(
    () =>
      compiled.map((c, i) =>
        c.fn && rows[i].visible
          ? buildCurvePath(c.fn, { cx: view.cx, cy: view.cy, sx: view.sx, sy: view.sy }, size)
          : ''
      ),
    [compiled, rows, view.cx, view.cy, view.sx, view.sy, size]
  );

  const grid = useMemo(() => {
    const { width: w, height: h } = size;
    if (w <= 0 || h <= 0) return null;
    const xMin = view.cx - (view.sx * w) / 2;
    const xMax = view.cx + (view.sx * w) / 2;
    const yMin = view.cy - (view.sy * h) / 2;
    const yMax = view.cy + (view.sy * h) / 2;
    const xs = niceStep((xMax - xMin) / Math.max(2, w / 80));
    const ys = niceStep((yMax - yMin) / Math.max(2, h / 56));
    const toPx = (x: number) => (x - xMin) / view.sx;
    const toPy = (y: number) => (yMax - y) / view.sy;
    return {
      xMajor: tickValues(xMin, xMax, xs.step),
      yMajor: tickValues(yMin, yMax, ys.step),
      xMinor: tickValues(xMin, xMax, xs.step / xs.minorDiv),
      yMinor: tickValues(yMin, yMax, ys.step / ys.minorDiv),
      xStep: xs.step,
      yStep: ys.step,
      toPx,
      toPy,
      px0: toPx(0),
      py0: toPy(0),
    };
  }, [size, view.cx, view.cy, view.sx, view.sy]);

  const zoomAt = useCallback((factor: number, px?: number, py?: number) => {
    const s = sizeRef.current;
    if (s.width <= 0 || s.height <= 0) return;
    setViewState((prev) =>
      zoomView(prev ?? defaultView(s), factor, px ?? s.width / 2, py ?? s.height / 2, s)
    );
  }, []);

  const panBy = useCallback((fx: number, fy: number) => {
    const s = sizeRef.current;
    setViewState((prev) => {
      const v = prev ?? defaultView(s);
      return { ...v, cx: v.cx + fx * v.sx * s.width, cy: v.cy + fy * v.sy * s.height };
    });
  }, []);

  // Non-passive native wheel listener so the board does not scroll/zoom while over the plot.
  useEffect(() => {
    const el = plotRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const rect = el.getBoundingClientRect();
      const s = sizeRef.current;
      if (rect.width <= 0 || rect.height <= 0) return;
      const px = (e.clientX - rect.left) * (s.width / rect.width);
      const py = (e.clientY - rect.top) * (s.height / rect.height);
      const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      zoomAt(Math.exp(clamp(delta, -240, 240) * 0.0015), px, py);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [plotRef, zoomAt]);

  const localPoint = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratioX = rect.width > 0 ? size.width / rect.width : 1;
    const ratioY = rect.height > 0 ? size.height / rect.height : 1;
    return {
      px: (e.clientX - rect.left) * ratioX,
      py: (e.clientY - rect.top) * ratioY,
      ratioX,
      ratioY,
    };
  };

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const { px, ratioX, ratioY } = localPoint(e);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      ratioX,
      ratioY,
      view,
    };
    setDragging(true);
    setHoverPx(px);
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (drag && drag.pointerId === e.pointerId) {
      e.stopPropagation();
      const dx = (e.clientX - drag.startX) * drag.ratioX;
      const dy = (e.clientY - drag.startY) * drag.ratioY;
      setViewState({
        ...drag.view,
        cx: drag.view.cx - dx * drag.view.sx,
        cy: drag.view.cy + dy * drag.view.sy,
      });
      setHoverPx(null);
      return;
    }
    const { px } = localPoint(e);
    setHoverPx(clamp(px, 0, size.width));
  };

  const endDrag = (e: React.PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    e.stopPropagation();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragRef.current = null;
    setDragging(false);
  };

  const onPlotKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    let handled = true;
    switch (e.key) {
      case 'ArrowLeft':
        panBy(-0.1, 0);
        break;
      case 'ArrowRight':
        panBy(0.1, 0);
        break;
      case 'ArrowUp':
        panBy(0, 0.1);
        break;
      case 'ArrowDown':
        panBy(0, -0.1);
        break;
      case '+':
      case '=':
        zoomAt(0.8);
        break;
      case '-':
      case '_':
        zoomAt(1.25);
        break;
      case '0':
        setViewState(null);
        break;
      default:
        handled = false;
    }
    if (handled) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  const updateRow = (id: number, patch: Partial<FunctionRow>) =>
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  const addRow = () =>
    setRows((prev) => {
      if (prev.length >= MAX_FUNCTIONS) return prev;
      const used = new Set(prev.map((r) => r.color));
      const color = CURVE_COLORS.find((c) => !used.has(c)) ?? CURVE_COLORS[0];
      return [...prev, { id: nextIdRef.current++, expr: '', color, visible: true }];
    });

  const removeRow = (id: number) =>
    setRows((prev) => (prev.length <= 1 ? prev : prev.filter((r) => r.id !== id)));

  const applyPreset = (index: number) => {
    const preset = PRESETS[index];
    if (!preset) return;
    setRows(
      preset.exprs.slice(0, MAX_FUNCTIONS).map((expr, i) => ({
        id: nextIdRef.current++,
        expr: named(expr),
        color: CURVE_COLORS[i],
        visible: true,
      }))
    );
    const s = sizeRef.current;
    setViewState(preset.range && s.width > 0 && s.height > 0 ? viewFromRange(preset.range, s) : null);
  };

  // Hover trace values
  const trace = useMemo(() => {
    if (hoverPx === null || !grid) return null;
    const x = view.cx + (hoverPx - size.width / 2) * view.sx;
    const values = rows.map((r, i) => {
      const fn = compiled[i].fn;
      if (!fn || !r.visible) return null;
      const y = fn({ x });
      return Number.isFinite(y) ? y : null;
    });
    return { x, values };
  }, [hoverPx, grid, view.cx, view.sx, size.width, rows, compiled]);

  const w = size.width;
  const h = size.height;
  const tickFont = 'ui-monospace, SFMono-Regular, Menlo, monospace';

  const xLabelY = grid ? clamp(grid.py0 + 13, 12, h - 4) : 0;
  const yLabelOnRight = grid ? grid.px0 < 30 : false;
  const yLabelX = grid ? (yLabelOnRight ? clamp(grid.px0 + 4, 4, w - 4) : clamp(grid.px0 - 4, 4, w - 4)) : 0;

  const functionList = (
    <div className="flex min-h-0 flex-col gap-1.5">
      {isWide && (
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{t('Functions')}</div>
      )}
      <div className="flex min-h-0 flex-col gap-1.5 overflow-y-auto custom-scrollbar pr-0.5">
        {rows.map((row, idx) => {
          const label = `f${idx + 1}`;
          const error = compiled[idx]?.error ?? null;
          const inputId = `${baseId}-fn-${row.id}`;
          const errorId = `${inputId}-error`;
          return (
            <div key={row.id} className="flex flex-col gap-1">
              <div className="flex items-center gap-1.5">
                <span
                  className="inline-flex h-8 w-10 flex-shrink-0 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-50 font-mono text-[11px] font-semibold text-slate-700"
                  title={t('Colour of {label}', { label })}
                >
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: row.color, opacity: row.visible ? 1 : 0.35 }}
                  />
                  {label}
                </span>
                <div className="relative min-w-0 flex-1">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 font-mono text-xs text-slate-500"
                  >
                    y =
                  </span>
                  <input
                    id={inputId}
                    value={row.expr}
                    onChange={(e) => updateRow(row.id, { expr: e.target.value })}
                    placeholder="e.g. x^2 - 4"
                    spellCheck={false}
                    autoComplete="off"
                    aria-label={t('{label}: y equals', { label })}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? errorId : undefined}
                    className={`h-8 w-full rounded-lg border bg-white pl-9 pr-2 font-mono text-xs text-slate-900 placeholder:text-slate-500 focus:outline-none ${
                      error
                        ? 'border-rose-600 focus:border-rose-600'
                        : 'border-slate-300 focus:border-indigo-600'
                    }`}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => updateRow(row.id, { visible: !row.visible })}
                  aria-label={row.visible ? t('Hide {label}', { label }) : t('Show {label}', { label })}
                  aria-pressed={row.visible}
                  title={row.visible ? t('Hide {label}', { label }) : t('Show {label}', { label })}
                  className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                >
                  {row.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => removeRow(row.id)}
                  disabled={rows.length <= 1}
                  aria-label={t('Remove {label}', { label })}
                  title={t('Remove {label}', { label })}
                  className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-rose-50 hover:text-rose-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-white disabled:hover:text-slate-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
              {error && (
                <p id={errorId} role="status" className="pl-[46px] text-[11px] font-medium leading-tight text-rose-600">
                  {error}
                </p>
              )}
            </div>
          );
        })}
      </div>
      <div className="flex flex-shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={addRow}
          disabled={rows.length >= MAX_FUNCTIONS}
          className="inline-flex h-8 flex-shrink-0 items-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-white px-2.5 text-xs font-semibold text-indigo-700 transition-colors hover:border-indigo-600 hover:bg-indigo-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-slate-300 disabled:hover:bg-white"
        >
          <Plus className="h-3.5 w-3.5" />
          {t('Add function')}
        </button>
        <select
          aria-label={t('Load a function preset')}
          value={presetValue}
          onChange={(e) => {
            const v = e.target.value;
            setPresetValue('');
            if (v !== '') applyPreset(Number(v));
          }}
          className="h-8 min-w-0 flex-1 rounded-lg border border-slate-300 bg-slate-50 px-2 text-xs font-medium text-slate-700 focus:border-indigo-600 focus:outline-none"
        >
          <option value="">{t('Load preset…')}</option>
          {PRESETS.map((p, i) => (
            <option key={p.label} value={i}>
              {p.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );

  return (
    <div ref={rootRef} className="flex h-full flex-col gap-2.5 bg-white p-3 text-slate-900">
      <div className={`flex min-h-0 flex-1 gap-2.5 ${isWide ? 'flex-row' : 'flex-col'}`}>
        <div
          className={
            isWide
              ? 'flex w-64 flex-shrink-0 flex-col'
              : 'flex max-h-[45%] min-h-[88px] flex-shrink-0 flex-col'
          }
        >
          {functionList}
        </div>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-1.5">
          <div
            ref={plotRef}
            tabIndex={0}
            role="group"
            aria-label={t('Graph plot. Drag or use arrow keys to pan; scroll, plus or minus to zoom; 0 resets the view.')}
            onKeyDown={onPlotKeyDown}
            className="relative min-h-[140px] flex-1 overflow-hidden rounded-xl border border-slate-200 bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
          >
            <svg
              viewBox={`0 0 ${Math.max(1, w)} ${Math.max(1, h)}`}
              preserveAspectRatio="none"
              aria-hidden="true"
              className={`absolute inset-0 h-full w-full touch-none select-none ${
                dragging ? 'cursor-grabbing' : 'cursor-crosshair'
              }`}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onPointerLeave={() => {
                if (!dragRef.current) setHoverPx(null);
              }}
            >
              {grid && (
                <>
                  <g shapeRendering="crispEdges">
                    {grid.xMinor.map((v) => (
                      <line key={`xm${v}`} x1={grid.toPx(v)} x2={grid.toPx(v)} y1={0} y2={h} stroke="#f1f5f9" />
                    ))}
                    {grid.yMinor.map((v) => (
                      <line key={`ym${v}`} x1={0} x2={w} y1={grid.toPy(v)} y2={grid.toPy(v)} stroke="#f1f5f9" />
                    ))}
                    {grid.xMajor.map((v) => (
                      <line key={`xM${v}`} x1={grid.toPx(v)} x2={grid.toPx(v)} y1={0} y2={h} stroke="#e2e8f0" />
                    ))}
                    {grid.yMajor.map((v) => (
                      <line key={`yM${v}`} x1={0} x2={w} y1={grid.toPy(v)} y2={grid.toPy(v)} stroke="#e2e8f0" />
                    ))}
                    {grid.py0 >= 0 && grid.py0 <= h && (
                      <line x1={0} x2={w} y1={grid.py0} y2={grid.py0} stroke="#475569" strokeWidth={1.25} />
                    )}
                    {grid.px0 >= 0 && grid.px0 <= w && (
                      <line x1={grid.px0} x2={grid.px0} y1={0} y2={h} stroke="#475569" strokeWidth={1.25} />
                    )}
                  </g>

                  <g
                    fontFamily={tickFont}
                    fontSize={10}
                    fill="#475569"
                    stroke="#ffffff"
                    strokeWidth={3}
                    paintOrder="stroke"
                    strokeLinejoin="round"
                  >
                    {grid.xMajor
                      .filter((v) => v !== 0)
                      .map((v) => {
                        const x = grid.toPx(v);
                        if (x < 10 || x > w - 10) return null;
                        return (
                          <text key={`xt${v}`} x={x} y={xLabelY} textAnchor="middle">
                            {formatTick(v, grid.xStep)}
                          </text>
                        );
                      })}
                    {grid.yMajor
                      .filter((v) => v !== 0)
                      .map((v) => {
                        const y = grid.toPy(v);
                        if (y < 8 || y > h - 6) return null;
                        return (
                          <text
                            key={`yt${v}`}
                            x={yLabelX}
                            y={y + 3.5}
                            textAnchor={yLabelOnRight ? 'start' : 'end'}
                          >
                            {formatTick(v, grid.yStep)}
                          </text>
                        );
                      })}
                    {grid.px0 >= 0 && grid.px0 <= w && grid.py0 >= 0 && grid.py0 <= h && (
                      <text x={grid.px0 - 4} y={grid.py0 + 13} textAnchor="end">
                        0
                      </text>
                    )}
                    {grid.py0 >= 0 && grid.py0 <= h && (
                      <text x={w - 6} y={grid.py0 - 6} textAnchor="end" fontStyle="italic" fontWeight={600}>
                        x
                      </text>
                    )}
                    {grid.px0 >= 0 && grid.px0 <= w && (
                      <text x={grid.px0 + 6} y={12} fontStyle="italic" fontWeight={600}>
                        y
                      </text>
                    )}
                  </g>
                </>
              )}

              {paths.map((d, i) =>
                d ? (
                  <path
                    key={rows[i].id}
                    d={d}
                    fill="none"
                    stroke={rows[i].color}
                    strokeWidth={2.25}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                ) : null
              )}

              {trace && hoverPx !== null && (
                <g pointerEvents="none">
                  <line
                    x1={hoverPx}
                    x2={hoverPx}
                    y1={0}
                    y2={h}
                    stroke="#64748b"
                    strokeWidth={1}
                    strokeDasharray="4 3"
                  />
                  {trace.values.map((y, i) => {
                    if (y === null) return null;
                    const py = (view.cy + (view.sy * h) / 2 - y) / view.sy;
                    if (py < -4 || py > h + 4) return null;
                    return (
                      <circle
                        key={rows[i].id}
                        cx={hoverPx}
                        cy={py}
                        r={4}
                        fill={rows[i].color}
                        stroke="#ffffff"
                        strokeWidth={1.5}
                      />
                    );
                  })}
                </g>
              )}
            </svg>

            <div className="absolute right-1.5 top-1.5 flex items-center gap-1">
              <button
                type="button"
                onClick={() => zoomAt(1.25)}
                aria-label={t('Zoom out')}
                title={t('Zoom out')}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white/95 text-slate-700 shadow-sm transition-colors hover:bg-slate-50 hover:text-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => zoomAt(0.8)}
                aria-label={t('Zoom in')}
                title={t('Zoom in')}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white/95 text-slate-700 shadow-sm transition-colors hover:bg-slate-50 hover:text-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewState(null)}
                aria-label={t('Reset view')}
                title={t('Reset view')}
                className={`inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white/95 text-xs font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50 hover:text-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                  compactControls ? 'w-8' : 'px-2'
                }`}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {!compactControls && t('Reset view')}
              </button>
            </div>
          </div>

          <div
            className="flex min-h-[20px] flex-shrink-0 flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[11px] tabular-nums text-slate-700"
            aria-live="off"
          >
            {trace ? (
              <>
                <span className="font-semibold text-slate-900">x = {formatReadout(trace.x, view.sx)}</span>
                {trace.values.map((y, i) =>
                  compiled[i].fn && rows[i].visible ? (
                    <span key={rows[i].id} className="inline-flex items-center gap-1">
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: rows[i].color }}
                      />
                      f{i + 1} = {y === null ? t('not defined') : formatReadout(y, view.sy)}
                    </span>
                  ) : null
                )}
              </>
            ) : (
              <span className="font-sans text-slate-500">
                {t('Hover to trace · drag to pan · scroll or ± to zoom')}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
