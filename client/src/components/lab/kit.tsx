import React, { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { RESULT } from '@shared/lab/look';
import { fitNumber } from '@shared/lab/voice';
import type { ExerciseTally, SyncedState } from '@shared/types';
import { getLang, t as tr } from '../../i18n';
import { formatNumber as num } from './numbers';
import type { LabControl, LabDesk } from './remote';

/**
 * What every experiment is built from: its settings (kept in step with the class when it is on a
 * live board), a clock, sliders, read-outs and a graph.
 */
export interface LabProps {
  /** Settings shared with the class, when the experiment is on a live board. */
  state?: SyncedState;
  onState?: (next: SyncedState) => void;
  /** A student who follows the teacher's settings. */
  following?: boolean;
  /** Which card on the board this is: two of the same experiment keep apart. */
  place?: string;
  /** On a live board: where a student's answer to an exercise goes, and how the class did for the teacher. */
  klass?: { send?: (key: string, answer: { text?: string; state?: SyncedState }) => void; tally?: ExerciseTally; students?: number; /** The teacher's: puts lines of the experiment on the board. */ write?: (title: string, lines: string[]) => void };
}

export type Values = Record<string, number | boolean | string>;

/** What the tool bar around an experiment sets for everything inside it (see bench.tsx). */
export const Bench = createContext<{ hidden: boolean; rate: number; onUse?: (what: 'time' | 'readings' | 'sliders') => void; desk?: LabDesk; /** Only the picture. */ bare?: boolean; /** What the teacher left out of the panel, by name. */ less?: ReadonlySet<string> }>({ hidden: false, rate: 1 });

/** Where the start button goes when only the picture shows. */
const PlaySlot = createContext<HTMLElement | null>(null);

/** A row of choices without a name goes by its choices. */
export const nameOf = (c: { name: string; options?: string[] }): string => (c.name || (c.options ?? []).join(' / ')).replace(/\s+/g, ' ').trim();
const useLeftOut = (name: string, options?: string[]) => Boolean(useContext(Bench).less?.has(nameOf({ name, options })));

/** Signs a control up so that Lumina can work it by voice (see remote.ts). */
function useVoice(control: LabControl) {
  const { desk } = useContext(Bench);
  const id = useId();
  const now = useRef(control);
  now.current = control;
  useEffect(() => {
    desk?.controls.set(id, now);
    return () => void desk?.controls.delete(id);
  }, [desk, id]);
}

/** Words of what React is given to show, for whoever cannot look at the page. */
export function plainText(n: React.ReactNode): string {
  if (n === null || n === undefined || typeof n === 'boolean') return '';
  if (typeof n === 'string' || typeof n === 'number') return String(n);
  if (Array.isArray(n)) return n.map(plainText).join('');
  return React.isValidElement(n) ? plainText((n.props as { children?: React.ReactNode }).children) : '';
}

/** Signs up a button of the experiment, so that it can be pressed by name. */
export function useLabButton(b: { name: string; off?: boolean; press: () => void } | null) {
  const { desk } = useContext(Bench);
  const id = useId();
  const on = Boolean(b);
  const now = useRef({ name: '', off: true, press: () => {} });
  if (b) now.current = { name: b.name.replace(/\s+/g, ' ').trim(), off: Boolean(b.off), press: b.press };
  useEffect(() => {
    if (!on) return;
    desk?.buttons.set(id, now);
    return () => void desk?.buttons.delete(id);
  }, [desk, id, on]);
}

/** Where an experiment with weights takes place, with the school's g. */
export const PLANETS = [
  { id: 'earth', g: 10, label: tr('Earth') },
  { id: 'moon', g: 1.6, label: tr('Moon') },
  { id: 'mars', g: 3.7, label: tr('Mars') },
] as const;
export type Planet = (typeof PLANETS)[number]['id'];

export const C = {
  indigo: '#4f46e5',
  rose: '#e11d48',
  green: '#047857',
  amber: '#d97706',
  sky: '#0284c7',
  violet: '#7c3aed',
  ink: '#0f172a',
  soft: '#475569',
  line: '#cbd5e1',
  grid: '#e2e8f0',
  paper: '#f8fafc',
};

/** Greek school books write speed as υ. */
export const V = getLang() === 'el' ? 'υ' : 'v';

export { formatNumber as num, sup } from './numbers';
export const sub = (s: string): string => s.replace(/\d/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[Number(d)]);

type Wide<D> = { [K in keyof D]: D[K] extends boolean ? boolean : D[K] extends number ? number : string };

/** The experiment's settings and how to change them. */
export function useLab<D extends Values>(props: LabProps, start: D): { v: Wide<D>; set: (patch: Partial<Wide<D>>) => void; locked: boolean } {
  type T = Wide<D>;
  const defaults = start as unknown as T;
  const [own, setOwn] = useState<Partial<T>>(() => ({ ...props.state }) as Partial<T>);
  const following = Boolean(props.following);
  const latest = useRef(own);
  latest.current = own;
  const send = useRef(props.onState);
  send.current = props.onState;
  const timer = useRef<number | null>(null);
  useEffect(() => () => {
    // Leaving with a change not sent yet: the class still gets the last setting.
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      send.current?.(latest.current as SyncedState);
    }
  }, []);
  const { desk } = useContext(Bench);
  const shown = useRef(defaults);
  useEffect(() => {
    if (!desk) return;
    const read = () => latest.current as SyncedState;
    desk.settings = read;
    const all = () => ({ ...shown.current }) as SyncedState;
    desk.all = all;
    return () => {
      if (desk.settings === read) desk.settings = undefined;
      if (desk.all === all) desk.all = undefined;
    };
  }, [desk]);
  const teachers = useRef(props.state);
  teachers.current = props.state;
  const was = useRef(following);
  useEffect(() => {
    // Free to play alone now: go on from where the teacher was.
    if (was.current && !following) {
      latest.current = { ...teachers.current } as Partial<T>;
      setOwn(latest.current);
    }
    was.current = following;
  }, [following]);
  const set = useCallback(
    (patch: Partial<T>) => {
      if (following) return;
      latest.current = { ...latest.current, ...patch };
      setOwn(latest.current);
      if (send.current && timer.current === null) {
        timer.current = window.setTimeout(() => {
          timer.current = null;
          send.current?.(latest.current as SyncedState);
        }, 90);
      }
    },
    [following]
  );
  const source = following ? (props.state as Partial<T> | undefined) : own;
  const v = useMemo(() => {
    const out = { ...defaults };
    // Only settings this experiment knows, of the kind it expects.
    for (const k of Object.keys(defaults) as Array<keyof T>) {
      const x = source?.[k];
      if (typeof x === typeof defaults[k] && (typeof x !== 'number' || Number.isFinite(x))) out[k] = x as T[keyof T];
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source]);
  shown.current = v;
  return { v, set, locked: following };
}

export interface ClockValues extends Values { playing: boolean; t: number }

/** Seconds since the start, running while `playing`. Stops at `max`. */
export function useClock(v: ClockValues, set: (p: { playing?: boolean; t?: number }) => void, opts: { max?: number; speed?: number; /** Nothing moves: no speed to set. */ still?: boolean } = {}) {
  const [t, setT] = useState(v.t);
  const now = useRef(v.t);
  const { max = Infinity, speed = 1, still } = opts;
  const { rate, onUse } = useContext(Bench);
  useEffect(() => { if (!still) onUse?.('time'); }, [onUse, still]);
  const lim = useRef({ max, speed: speed * rate });
  lim.current = { max, speed: speed * rate };
  const setRef = useRef(set);
  setRef.current = set;
  useEffect(() => {
    now.current = v.t;
    setT(v.t);
    if (!v.playing) return;
    let last = performance.now();
    let raf = requestAnimationFrame(function step(at) {
      now.current = Math.min(lim.current.max, now.current + (Math.min(100, at - last) / 1000) * lim.current.speed);
      last = at;
      setT(now.current);
      if (now.current >= lim.current.max) setRef.current({ playing: false, t: now.current });
      else raf = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(raf);
  }, [v.playing, v.t]);
  return {
    // Standing still, the time is the one that was set, at once: waiting for the effect above, a second key would start from the old time.
    t: Math.min(v.playing ? t : v.t, max),
    toggle: () => (v.playing ? set({ playing: false, t: now.current }) : set({ playing: true, t: now.current >= max ? 0 : now.current })),
    reset: () => set({ playing: false, t: 0 }),
  };
}

/** Runs `step` every frame while mounted and visible. */
export function useFrames(step: (dt: number) => void, on = true) {
  const { rate, onUse } = useContext(Bench);
  useEffect(() => onUse?.('time'), [onUse]);
  const f = useRef(step);
  f.current = (dt) => step(dt * rate);
  useEffect(() => {
    if (!on) return;
    let last = performance.now();
    let raf = requestAnimationFrame(function tick(at) {
      f.current(Math.min(50, at - last) / 1000);
      last = at;
      raf = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(raf);
  }, [on]);
}

/* ---------- Layout ---------- */

/** How much larger letters must be drawn because the picture is shown small (a phone, a small card). */
export const TextScale = createContext(1);

/** Results written inside a drawing: "?" while the teacher hides them. */
export function useAnswer(): (text: string) => string {
  const { hidden } = useContext(Bench);
  return (text) => (hidden ? '?' : text);
}
export const Ans: React.FC<{ children: React.ReactNode }> = ({ children }) => <>{useContext(Bench).hidden ? '?' : children}</>;
/** A letter size inside a Stage, in its own units; it grows as the picture shrinks. */
export const ft = (n: number) => ({ style: { fontSize: `calc(${n}px * var(--lab-text, 1))` } });
export const plotPad = (k: number) => ({ l: 40 * (1 + (k - 1) * 0.8), r: 14, t: 14 * (1 + (k - 1) * 0.4), b: 28 * k });

export const LabFrame: React.FC<{ stage: React.ReactNode; controls: React.ReactNode; readouts?: React.ReactNode; locked?: boolean; note?: React.ReactNode; /** Long text that goes under the picture; on a phone, under the controls. */ work?: React.ReactNode }> = ({ stage, controls, readouts, locked, note, work }) => {
  const { hidden, bare } = useContext(Bench);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const picture = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(true);
  // On a phone the picture stays in view while its sliders are moved, unless it is too tall for that.
  const [pin, setPin] = useState(false);
  useEffect(() => {
    if (!box.current) return;
    const ro = new ResizeObserver(() => {
      setWide((box.current?.clientWidth ?? 0) >= 540);
      setPin((picture.current?.offsetHeight ?? Infinity) < window.innerHeight * 0.45);
    });
    ro.observe(box.current);
    if (picture.current) ro.observe(picture.current);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={box} className={`flex min-h-full ${bare ? 'justify-center gap-0 p-2' : 'gap-3 p-3'} ${wide ? 'flex-row' : 'flex-col'}`} data-lab-frame={bare ? 'picture' : ''}>
      <div className={wide ? 'sticky top-[calc(var(--lab-top,0px)+12px)] min-w-0 flex-1 space-y-2.5 self-start' : 'contents'}>
        <div ref={picture} className={wide ? 'space-y-2.5' : `space-y-2.5 ${pin ? 'sticky top-[var(--lab-top,0px)] z-10 -mx-3 -mt-3 bg-white px-3 pb-1 pt-3' : ''}`}>{stage}{bare && !locked && <div ref={setSlot} className="mx-auto w-full max-w-xs" />}</div>
        {work && !bare && <div className={`space-y-2.5 ${wide ? '' : 'order-last'}`}>{work}</div>}
        {note && !hidden && !bare && <p className="text-xs leading-relaxed text-slate-600">{note}</p>}
      </div>
      {/* Out of sight, the controls are still there for Lumina and for the start button. */}
      <div hidden={bare} className={bare ? '' : `flex-shrink-0 space-y-3 ${wide ? 'w-[200px] lg:w-[230px]' : 'w-full'}`}>
        {locked && <p className="rounded-lg bg-indigo-50 px-2.5 py-1.5 text-[11px] font-medium text-indigo-800">{tr('You are following your teacher’s settings.')}</p>}
        <PlaySlot.Provider value={bare ? slot : null}><fieldset disabled={locked} className="space-y-3 disabled:opacity-80">{controls}</fieldset></PlaySlot.Provider>
        {readouts && <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1" data-lab-readouts>{readouts}</dl>}
      </div>
    </div>
  );
};

export const Stage: React.FC<{ w: number; h: number; label: string; children: React.ReactNode; className?: string; onPointer?: (x: number, y: number, k: number) => void }> = ({ w, h, label, children, className = '', onPointer }) => {
  const svg = useRef<SVGSVGElement>(null);
  const { bare } = useContext(Bench);
  const [k, setK] = useState(1);
  useEffect(() => {
    if (!svg.current) return;
    // Held to the height of its card the picture may be narrower than its box.
    const ro = new ResizeObserver(([e]) => e.contentRect.width > 0 && setK(Math.round(Math.min(1.7, Math.max(1, (w * 0.83) / Math.min(e.contentRect.width, (e.contentRect.height || Infinity) * (w / h)))) * 20) / 20));
    ro.observe(svg.current);
    return () => ro.disconnect();
  }, [w, h]);
  const at = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!onPointer || !(e.buttons & 1)) return;
    const m = e.currentTarget.getScreenCTM()?.inverse();
    if (!m) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
    onPointer(p.x, p.y, k);
  };
  return (
    <svg
      ref={svg}
      viewBox={`0 0 ${w} ${h}`}
      role="img"
      aria-label={label}
      onPointerDown={at}
      onPointerMove={at}
      className={`block w-full rounded-xl border border-slate-200 bg-white ${onPointer ? 'cursor-crosshair touch-pan-y' : ''} ${className}`}
      style={{ fontFamily: 'inherit', ['--lab-text' as string]: k, maxHeight: bare ? 'calc(100cqh - 60px)' : undefined }}
    >
      <TextScale.Provider value={k}>{children}</TextScale.Provider>
    </svg>
  );
};

/* ---------- Controls ---------- */

/** The slider's number, which can also be typed. It is kept inside the slider's limits. */
const Exact: React.FC<{ label: string; text: string; min: number; max: number; step: number; unit?: string; onChange: (n: number) => void }> = ({ label, text, min, max, step, unit, onChange }) => {
  const [draft, setDraft] = useState<string | null>(null);
  const done = () => {
    if (draft === null) return;
    const n = Number(draft.trim().replace(/\s/g, '').replace('−', '-').replace(',', '.'));
    setDraft(null);
    if (!draft.trim() || !Number.isFinite(n)) return;
    onChange(fitNumber(n, { min, max, step, unit }));
  };
  return (
    <span className="flex items-baseline whitespace-nowrap font-mono text-xs font-semibold tabular-nums text-slate-900">
      <input
        value={draft ?? text}
        onChange={(e) => setDraft(e.target.value)}
        onFocus={(e) => e.target.select()}
        onBlur={done}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          if (e.key === 'Escape') {
            setDraft(null);
            e.stopPropagation();
          }
        }}
        inputMode={min < 0 ? 'text' : 'decimal'}
        aria-label={tr('{name}: type a number', { name: label })}
        title={tr('Type a number from {a} to {b}', { a: num(min, 3), b: num(max, 3) })}
        style={{ width: `${Math.max(2, (draft ?? text).length) + 1}ch` }}
        className="h-6 rounded border border-transparent bg-transparent px-0.5 text-right hover:border-slate-300 focus:border-indigo-500 focus:bg-white focus:outline-none disabled:hover:border-transparent"
      />
      {unit && <span className="ml-1">{unit}</span>}
    </span>
  );
};

export const Slider: React.FC<{ label: string; value: number; min: number; max: number; step?: number; unit?: string; digits?: number; onChange: (n: number) => void; show?: string }> = ({ label, value, min, max, step = 1, unit, digits, onChange, show }) => {
  const id = useId();
  const places = digits ?? (step < 0.01 ? 3 : step < 0.1 ? 2 : step < 1 ? 1 : 0);
  const { onUse } = useContext(Bench);
  useEffect(() => onUse?.('sliders'), [onUse]);
  useVoice({ name: label, kind: 'number', value, min, max, step, unit, shown: show ?? `${num(value, Math.max(places, 3))}${unit ? ` ${unit}` : ''}`, set: onChange });
  if (useLeftOut(label)) return null;
  return (
    <div data-setting={label} data-value={show ?? num(value, Math.max(places, 3))} data-unit={show === undefined ? unit : undefined}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-xs font-medium text-slate-700">{label}</label>
        {show !== undefined ? (
          <output htmlFor={id} className="whitespace-nowrap font-mono text-xs font-semibold tabular-nums text-slate-900">{show}</output>
        ) : (
          <Exact label={label} text={num(value, Math.max(places, Math.min(3, (String(Number(value.toFixed(3))).split('.')[1] ?? '').length)))} min={min} max={max} step={step} unit={unit} onChange={onChange} />
        )}
      </div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="mt-1 h-5 w-full cursor-pointer accent-indigo-600 disabled:cursor-default" />
    </div>
  );
};

export function Choice<T extends string>({ label, value, options, onChange }: { label?: string; value: T; options: Array<{ id: T; label: string }>; onChange: (v: T) => void }) {
  useVoice({
    name: label ?? '',
    kind: 'choice',
    value: options.find((o) => o.id === value)?.label ?? '',
    options: options.map((o) => o.label),
    set: (said: string) => {
      const o = options.find((x) => x.label === said);
      if (o) onChange(o.id);
    },
  });
  if (useLeftOut(label ?? '', options.map((o) => o.label))) return null;
  return (
    <div>
      {label && <div className="mb-1 text-xs font-medium text-slate-700">{label}</div>}
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1">
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={value === o.id}
            onClick={() => onChange(o.id)}
            className={`min-h-[30px] rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
              value === o.id ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300'
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export const Check: React.FC<{ label: string; value: boolean; onChange: (b: boolean) => void }> = ({ label, value, onChange }) => {
  useVoice({ name: label, kind: 'switch', value, set: onChange });
  if (useLeftOut(label)) return null;
  return (
    <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
      <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 rounded border-slate-300 accent-indigo-600" />
      {label}
    </label>
  );
};

export const LabButton: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement> & { primary?: boolean; /** Not one of the experiment's own actions. */ quiet?: boolean }> = ({ primary, quiet, className = '', ...rest }) => {
  const ref = useRef<HTMLButtonElement>(null);
  useLabButton(quiet || rest.type === 'submit' ? null : { name: rest['aria-label'] ?? plainText(rest.children), off: rest.disabled, press: () => ref.current?.click() });
  return (
    <button
      ref={ref}
      type="button"
      {...rest}
      className={`inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 ${
        primary ? 'bg-indigo-600 text-white hover:bg-indigo-700' : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
      } ${className}`}
    />
  );
};

/** One of many: a list that opens, for more options than fit in a row. */
export function Pick<T extends string>({ label, value, groups, onChange }: { label: string; value: T; groups: Array<{ label?: string; options: Array<{ id: T; label: string }> }>; onChange: (v: T) => void }) {
  const all = groups.flatMap((g) => g.options);
  useVoice({
    name: label,
    kind: 'choice',
    value: all.find((o) => o.id === value)?.label ?? '',
    options: all.map((o) => o.label),
    set: (said: string) => {
      const o = all.find((x) => x.label === said);
      if (o) onChange(o.id);
    },
  });
  const out = useLeftOut(label);
  if (out) return null;
  const line = (o: { id: T; label: string }) => <option key={o.id} value={o.id}>{o.label}</option>;
  return (
    <label className="block text-xs font-medium text-slate-700">
      {label}
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as T)} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500">
        {groups.map((g, i) => (g.label ? <optgroup key={i} label={g.label}>{g.options.map(line)}</optgroup> : g.options.map(line)))}
      </select>
    </label>
  );
}

/** A button of an experiment with a look of its own. */
export const Press: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement>> = (props) => {
  const ref = useRef<HTMLButtonElement>(null);
  useLabButton({ name: props['aria-label'] ?? plainText(props.children), off: props.disabled, press: () => ref.current?.click() });
  return <button ref={ref} type="button" {...props} />;
};

export const PlayBar: React.FC<{ playing: boolean; onToggle: () => void; onReset: () => void; t?: number; unit?: string; children?: React.ReactNode }> = ({ playing, onToggle, onReset, t, unit = 's', children }) => {
  const { desk } = useContext(Bench);
  const slot = useContext(PlaySlot);
  const at = t === undefined ? undefined : `${num(t, 2)} ${unit}`;
  const play = useRef({ playing, toggle: onToggle, reset: onReset, at });
  play.current = { playing, toggle: onToggle, reset: onReset, at };
  useEffect(() => {
    if (!desk) return;
    const mine = { get playing() { return play.current.playing; }, get at() { return play.current.at; }, toggle: () => play.current.toggle(), reset: () => play.current.reset() };
    desk.play.current = mine;
    return () => {
      if (desk.play.current === mine) desk.play.current = null;
    };
  }, [desk]);
  const bar = (
    <div className="flex items-center gap-1.5" data-lab-play>
      <LabButton quiet primary onClick={onToggle} className="flex-1">
        {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
        {playing ? tr('Pause') : tr('Start')}
      </LabButton>
      <LabButton quiet onClick={onReset} aria-label={tr('Start over')} title={tr('Start over')} className="w-9 px-0">
        <RotateCcw className="h-3.5 w-3.5" />
      </LabButton>
      {children}
      {t !== undefined && <span data-setting="t" data-value={num(t, 2)} data-unit={unit} className="min-w-[56px] text-right font-mono text-xs tabular-nums text-slate-600">{num(t, 1)} {unit}</span>}
    </div>
  );
  return slot ? createPortal(bar, slot) : bar;
};

export const Read: React.FC<{ k: string; children: React.ReactNode; tone?: keyof typeof C }> = ({ k, children, tone }) => {
  const { hidden, onUse, desk, less } = useContext(Bench);
  useEffect(() => onUse?.('readings'), [onUse]);
  const id = useId();
  const now = useRef({ name: k, text: '' });
  now.current = { name: k, text: plainText(children).replace(/\s+/g, ' ').trim() };
  useEffect(() => {
    desk?.readings.set(id, now);
    return () => void desk?.readings.delete(id);
  }, [desk, id]);
  if (less?.has(RESULT + nameOf({ name: k }))) return null;
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5" data-reading={k}>
      <dt className="text-[11px] leading-tight text-slate-600">{k}</dt>
      <dd className="text-right font-mono text-xs font-semibold tabular-nums" style={{ color: hidden ? C.soft : tone ? C[tone] : C.ink }}>{hidden ? '?' : children}</dd>
    </div>
  );
};

/* ---------- Drawing ---------- */

export const Arrow: React.FC<{ x: number; y: number; dx: number; dy: number; color: string; label?: string; width?: number; dash?: boolean; shift?: [number, number] }> = ({ x, y, dx, dy, color, label, width = 2.5, dash, shift }) => {
  const len = Math.hypot(dx, dy);
  if (len < 3) return null;
  const ux = dx / len;
  const uy = dy / len;
  const head = Math.min(9, len * 0.45);
  const ex = x + dx;
  const ey = y + dy;
  const bx = ex - ux * head;
  const by = ey - uy * head;
  const [sx, sy] = shift ?? [ux * 12 - uy * 4, uy * 12 + ux * 4];
  return (
    <g>
      <line x1={x} y1={y} x2={bx} y2={by} stroke={color} strokeWidth={width} strokeDasharray={dash ? '5 4' : undefined} strokeLinecap="round" />
      <path d={`M${ex} ${ey}L${bx - uy * head * 0.5} ${by + ux * head * 0.5}L${bx + uy * head * 0.5} ${by - ux * head * 0.5}Z`} fill={color} />
      {label && <text x={ex + sx} y={ey + sy} fill={color} {...ft(14)} fontWeight={700} textAnchor="middle" dominantBaseline="central" stroke="#fff" strokeWidth={4} paintOrder="stroke">{label}</text>}
    </g>
  );
};

function ticks(lo: number, hi: number, want: number): number[] {
  const raw = (hi - lo) / want;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-6; v += step) out.push(Math.abs(v) < step * 1e-6 ? 0 : v);
  return out;
}

export interface PlotLine { f?: (x: number) => number; pts?: Array<[number, number]>; color: string; dash?: boolean; width?: number; from?: number; to?: number; label?: string }
export interface PlotDot { x: number; y: number; color: string; label?: string; drop?: boolean; hollow?: boolean; /** It can be moved by hand: gets where to, in the units of the graph. */ drag?: { label: string; to: (x: number, y: number) => void; /** How far an arrow key moves it. */ step?: number } }

/** A graph inside a Stage. Curves that leave the frame or jump are cut, not joined. */
export const Plot: React.FC<{
  at?: [number, number];
  size: [number, number];
  x: [number, number];
  y: [number, number];
  xLabel?: string;
  yLabel?: string;
  lines?: PlotLine[];
  dots?: PlotDot[];
  area?: { f: (x: number) => number; from: number; to: number; color: string };
  bars?: Array<{ x: number; w: number; h: number; color: string }>;
  /** Closed shapes, e.g. what lies between two curves. */
  fills?: Array<{ pts: Array<[number, number]>; color: string; label?: string }>;
  marks?: Array<{ x?: number; left?: boolean; y?: number; color: string; label?: string }>;
  /** An axis without numbers, when only the shape matters. */
  bareX?: boolean;
}> = ({ at = [0, 0], size: [w, h], x, y, xLabel, yLabel, lines = [], dots = [], area, bars = [], fills = [], marks = [], bareX }) => {
  const k = useContext(TextScale);
  const id = useId().replace(/:/g, '');
  const pad = plotPad(k);
  const iw = w - pad.l - pad.r;
  const ih = h - pad.t - pad.b;
  const X = (v: number) => pad.l + ((v - x[0]) / (x[1] - x[0])) * iw;
  const Y = (v: number) => pad.t + ih - ((v - y[0]) / (y[1] - y[0])) * ih;
  /** A name that would run into the next dot's name goes to the left of its own dot. */
  const leftward = (p: PlotDot) => {
    const long = (p.label?.length ?? 0) * 7.5 * k;
    return X(p.x) - 9 - long > pad.l && dots.some((q) => q !== p && q.label && X(q.x) > X(p.x) && X(q.x) - X(p.x) < long && Math.abs(Y(q.y) - Y(p.y)) < 14 * k);
  };
  const span = y[1] - y[0];
  const path = (l: PlotLine): string => {
    let d = '';
    let up = true;
    let prev = NaN;
    const point = (px: number, py: number) => {
      if (!Number.isFinite(py) || Math.abs(py - (y[0] + y[1]) / 2) > span * 3 || (l.f && Math.abs(py - prev) > span * 1.2)) {
        up = true;
        prev = Number.isFinite(py) && Math.abs(py) < 1e9 ? py : NaN;
        return;
      }
      d += `${up ? 'M' : 'L'}${X(px).toFixed(1)} ${Y(py).toFixed(1)}`;
      up = false;
      prev = py;
    };
    if (l.pts) l.pts.forEach(([a, b]) => point(a, b));
    else if (l.f) {
      const a = Math.max(x[0], l.from ?? x[0]);
      const b = Math.min(x[1], l.to ?? x[1]);
      for (let i = 0; i <= 400; i++) {
        const px = a + ((b - a) * i) / 400;
        point(px, l.f(px));
      }
    }
    return d;
  };
  const shade = () => {
    if (!area) return '';
    const n = 160;
    let d = `M${X(area.from)} ${Y(0)}`;
    for (let i = 0; i <= n; i++) {
      const px = area.from + ((area.to - area.from) * i) / n;
      const py = area.f(px);
      d += `L${X(px).toFixed(1)} ${Y(Number.isFinite(py) ? py : 0).toFixed(1)}`;
    }
    return `${d}L${X(area.to)} ${Y(0)}Z`;
  };
  const x0 = Math.min(Math.max(0, x[0]), x[1]);
  const y0 = Math.min(Math.max(0, y[0]), y[1]);
  return (
    <g transform={`translate(${at[0]} ${at[1]})`}>
      <defs><clipPath id={id}><rect x={pad.l} y={pad.t} width={iw} height={ih} /></clipPath></defs>
      {ticks(x[0], x[1], Math.max(2, Math.round(iw / (60 * k)))).map((v) => (
        <g key={`x${v}`}>
          <line x1={X(v)} x2={X(v)} y1={pad.t} y2={pad.t + ih} stroke={C.grid} />
          {!bareX && <text x={X(v)} y={h - 14 * k} {...ft(11)} fill={C.soft} textAnchor="middle">{num(v, 3)}</text>}
        </g>
      ))}
      {ticks(y[0], y[1], Math.max(2, Math.round(ih / (42 * k)))).map((v) => (
        <g key={`y${v}`}>
          <line x1={pad.l} x2={pad.l + iw} y1={Y(v)} y2={Y(v)} stroke={C.grid} />
          <text x={pad.l - 6} y={Y(v)} {...ft(11)} fill={C.soft} textAnchor="end" dominantBaseline="central">{num(v, 3)}</text>
        </g>
      ))}
      <line x1={X(x0)} x2={X(x0)} y1={pad.t} y2={pad.t + ih} stroke="#94a3b8" strokeWidth={1.3} />
      <line x1={pad.l} x2={pad.l + iw} y1={Y(y0)} y2={Y(y0)} stroke="#94a3b8" strokeWidth={1.3} />
      <g clipPath={`url(#${id})`}>
        {bars.map((b, i) => <rect key={i} x={X(Math.min(b.x, b.x + b.w))} width={Math.max(0.5, Math.abs(X(b.x + b.w) - X(b.x)))} y={Math.min(Y(b.h), Y(0))} height={Math.abs(Y(b.h) - Y(0))} fill={b.color} fillOpacity={0.22} stroke={b.color} strokeWidth={0.8} />)}
        {fills.map((f, i) => f.pts.length > 2 && (
          <g key={`f${i}`}>
            <path d={`M${f.pts.map(([a, b]) => `${X(a).toFixed(1)} ${Y(b).toFixed(1)}`).join('L')}Z`} fill={f.color} fillOpacity={0.16} />
            {f.label && <text x={f.pts.reduce((n, q) => n + X(q[0]), 0) / f.pts.length} y={f.pts.reduce((n, q) => n + Y(q[1]), 0) / f.pts.length} {...ft(11)} fontWeight={600} textAnchor="middle" dominantBaseline="central" fill={f.color} stroke="#fff" strokeWidth={3} paintOrder="stroke">{f.label}</text>}
          </g>
        ))}
        {area && <path d={shade()} fill={area.color} fillOpacity={0.15} />}
        {marks.map((m, i) => (
          <g key={i}>
            {m.x !== undefined && <line x1={X(m.x)} x2={X(m.x)} y1={pad.t} y2={pad.t + ih} stroke={m.color} strokeDasharray="4 4" strokeWidth={1.4} />}
            {m.y !== undefined && <line x1={pad.l} x2={pad.l + iw} y1={Y(m.y)} y2={Y(m.y)} stroke={m.color} strokeDasharray="4 4" strokeWidth={1.4} />}
            {m.label && <text x={m.x !== undefined ? X(m.x) + (m.left ? -5 : 5) : pad.l + iw - 6} y={m.y !== undefined ? Y(m.y) - 6 : pad.t + (yLabel && X(m.x!) < pad.l + 100 * k ? 26 : 12) * k} textAnchor={m.x !== undefined && !m.left ? 'start' : 'end'} {...ft(11)} fontWeight={600} fill={m.color} stroke="#fff" strokeWidth={3} paintOrder="stroke">{m.label}</text>}
          </g>
        ))}
        {lines.map((l, i) => <path key={i} d={path(l)} fill="none" stroke={l.color} strokeWidth={l.width ?? 2.5} strokeDasharray={l.dash ? '6 5' : undefined} strokeLinejoin="round" strokeLinecap="round" />)}
        {dots.map((p, i) => Number.isFinite(p.y) && (
          <g key={i}>
            {p.drop && <path d={`M${X(p.x)} ${Y(y0)}V${Y(p.y)}H${X(x0)}`} fill="none" stroke={p.color} strokeWidth={1.2} strokeDasharray="4 4" />}
            {p.drag ? (
              <Drag x={X(p.x)} y={Y(p.y)} step={((p.drag.step ?? 0.5) / (x[1] - x[0])) * iw} stepY={((p.drag.step ?? 0.5) / (y[1] - y[0])) * ih} label={p.drag.label} onMove={(px, py) => p.drag!.to(x[0] + ((px - pad.l) / iw) * (x[1] - x[0]), y[0] + ((pad.t + ih - py) / ih) * (y[1] - y[0]))}>
                <Grip x={X(p.x)} y={Y(p.y)} color={p.color} hollow={p.hollow} />
              </Drag>
            ) : (
              <circle cx={X(p.x)} cy={Y(p.y)} r={5.5} fill={p.hollow ? '#fff' : p.color} stroke={p.hollow ? p.color : '#fff'} strokeWidth={2} />
            )}
            {p.label && <text x={X(p.x) + (leftward(p) ? -9 : 9)} y={Y(p.y) - 10} textAnchor={leftward(p) ? 'end' : undefined} {...ft(12)} fontWeight={700} fill={p.color} stroke="#fff" strokeWidth={4} paintOrder="stroke">{p.label}</text>}
          </g>
        ))}
      </g>
      {xLabel && <text x={pad.l + iw} y={h - 2} {...ft(11.5)} fontWeight={600} fill={C.ink} textAnchor="end">{xLabel}</text>}
      {yLabel && <text x={pad.l + 6} y={pad.t + 10 * k} {...ft(11.5)} fontWeight={600} fill={C.ink} stroke="#fff" strokeWidth={3} paintOrder="stroke">{yLabel}</text>}
      {lines.some((l) => l.label) && (
        <g transform={`translate(${pad.l + iw - 4} ${pad.t + 12 * k})`}>
          {lines.filter((l) => l.label).map((l, i) => (
            <text key={i} y={i * 15 * k} {...ft(12)} fontWeight={700} textAnchor="end" fill={l.color} stroke="#fff" strokeWidth={4} paintOrder="stroke">{l.label}</text>
          ))}
        </g>
      )}
    </g>
  );
};

/** Bars that compare a few quantities, e.g. energies. */
export const Bars: React.FC<{ at: [number, number]; size: [number, number]; max: number; items: Array<{ label: string; value: number; color: string; text?: string }> }> = ({ at, size: [w, h], max, items }) => {
  const k = useContext(TextScale);
  const step = w / items.length;
  // Hidden results: empty bars, all alike. Their heights and direction would tell the answer.
  const { hidden } = useContext(Bench);
  const signed = !hidden && items.some((i) => i.value < 0);
  const zero = signed ? h / 2 : h;
  const scale = (signed ? h / 2 : h) / Math.max(1e-9, max);
  return (
    <g transform={`translate(${at[0]} ${at[1]})`}>
      <line x1={0} x2={w} y1={zero} y2={zero} stroke="#94a3b8" />
      {items.map((real, i) => {
        const it = hidden ? { ...real, value: max / 2 } : real;
        const len = Math.min(signed ? h / 2 : h, Math.abs(it.value) * scale);
        return (
          <g key={i} transform={`translate(${i * step + step / 2} 0)`}>
            <rect x={-Math.min(22, step * 0.32)} width={Math.min(44, step * 0.64)} y={it.value >= 0 ? zero - len : zero} height={len} rx={3} {...(hidden ? { fill: '#f1f5f9', stroke: '#94a3b8', strokeDasharray: '4 3' } : { fill: it.color })} />
            <text y={it.value >= 0 ? zero - len - 6 : zero + len + 13} {...ft(11)} fontWeight={700} fill={C.ink} textAnchor="middle"><Ans>{it.text ?? num(it.value, 1)}</Ans></text>
            <text y={h + 16 * (1 + (k - 1) * 0.5)} {...ft(11.5)} fill={C.ink} textAnchor="middle">
              {it.label.split(', ').map((part, n) => <tspan key={n} x={0} dy={n ? 13 * k : 0}>{part}</tspan>)}
            </text>
          </g>
        );
      })}
    </g>
  );
};

/** Function names as the class writes them: ημ, συν, εφ in Greek. */
export const FN = getLang() === 'el' ? { sin: 'ημ', cos: 'συν', tan: 'εφ' } : { sin: 'sin', cos: 'cos', tan: 'tan' };

/** What a hand can take hold of: a point with a ring around it, and room for a finger. */
export const Grip: React.FC<{ x: number; y: number; color: string; hollow?: boolean }> = ({ x, y, color, hollow }) => (
  <g data-grip>
    <circle cx={x} cy={y} r={20} fill="transparent" />
    <circle cx={x} cy={y} r={11} fill={color} fillOpacity={0.16} stroke={color} strokeOpacity={0.55} strokeWidth={1.5} />
    <circle cx={x} cy={y} r={5.5} fill={hollow ? '#fff' : color} stroke={hollow ? color : '#fff'} strokeWidth={2} />
  </g>
);

/** A number given by hand, kept to the steps and limits of its slider. */
export const snap = (n: number, min: number, max: number, step = 1): number => Math.min(max, Math.max(min, Number((Math.round(n / step) * step).toFixed(6))));

/**
 * For a picture that fits itself to its numbers: while something in it is held it keeps the size it
 * had, or what is held would run away from the hand.
 */
export function useHeld<T>(now: T): { now: T; hold: () => void; drop: () => void; held: boolean } {
  const [kept, setKept] = useState<{ v: T } | null>(null);
  return { now: kept ? kept.v : now, hold: () => setKept((k) => k ?? { v: now }), drop: () => setKept(null), held: Boolean(kept) };
}

/** Something inside a Stage that is moved by hand, or with the arrow keys once focused. */
export const Drag: React.FC<{ x: number; y: number; step?: number; stepY?: number; label: string; off?: boolean; onMove: (x: number, y: number) => void; onPick?: () => void; onDrop?: () => void; children: React.ReactNode }> = ({ x, y, step = 10, stepY = step, label, off, onMove, onPick, onDrop, children }) => {
  const held = useRef(false);
  const to = (e: React.PointerEvent<SVGGElement>) => {
    // Its own frame: a graph inside the picture has its own corner.
    const m = e.currentTarget.getScreenCTM()?.inverse();
    if (!m) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
    onMove(p.x, p.y);
  };
  const drop = () => {
    if (!held.current) return;
    held.current = false;
    onDrop?.();
  };
  return (
    <g
      tabIndex={off ? undefined : 0}
      role={off ? undefined : 'button'}
      aria-label={label}
      onPointerDown={(e) => {
        if (off) return;
        e.stopPropagation();
        held.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        onPick?.();
      }}
      onPointerMove={(e) => {
        if (!held.current) return;
        // The picture under it may follow the hand too.
        e.stopPropagation();
        to(e);
      }}
      onPointerUp={drop}
      onPointerCancel={drop}
      onLostPointerCapture={drop}
      onKeyDown={(e) => {
        const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
        if (off || !d) return;
        e.preventDefault();
        e.stopPropagation();
        onPick?.();
        onMove(x + d[0] * step, y + d[1] * stepY);
        onDrop?.();
      }}
      className={off ? undefined : 'cursor-grab touch-none focus:outline-none focus-visible:[filter:drop-shadow(0_0_3px_#4f46e5)]'}
    >
      {children}
    </g>
  );
};

export const TextField: React.FC<{ label: string; value: string; onChange: (s: string) => void; ok?: boolean; error?: string; mono?: boolean; rows?: number; max?: number; placeholder?: string; /** Buttons that write what a keyboard has no key for. «|» is where the cursor goes, or what was selected. */ keys?: Array<{ show: string; put: string; name: string }> }> = ({ label, value, onChange, ok = true, error, mono, rows, max = 80, placeholder, keys }) => {
  const box = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);
  const press = (put: string) => {
    const el = box.current;
    if (!el) return;
    const [a, b] = [el.selectionStart ?? value.length, el.selectionEnd ?? value.length];
    const [before, after = ''] = put.split('|');
    const next = value.slice(0, a) + before + value.slice(a, b) + after + value.slice(b);
    if (next.length > max) return;
    caret.current = a + before.length + (b - a);
    el.focus();
    onChange(next);
  };
  // With the text, not a frame later: what is typed next must land inside the brackets.
  useLayoutEffect(() => {
    if (caret.current === null) return;
    box.current?.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  }, [value]);
  useVoice({ name: label, kind: 'text', value, bad: !ok, set: (said: string) => onChange(said.slice(0, max)) });
  if (useLeftOut(label)) return null;
  const look = `mt-1 w-full rounded-lg border bg-white px-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 ${mono ? 'font-mono' : ''} ${ok ? 'border-slate-200' : 'border-rose-400'}`;
  return (
    <div>
      <label className="block text-xs font-medium text-slate-700">
        {label}
        {rows ? (
          <textarea rows={rows} value={value} maxLength={max} placeholder={placeholder} spellCheck={false} aria-invalid={!ok} onChange={(e) => onChange(e.target.value)} className={`${look} py-2`} />
        ) : (
          <input ref={box} type="text" value={value} maxLength={max} placeholder={placeholder} spellCheck={false} autoCapitalize="off" aria-invalid={!ok} onChange={(e) => onChange(e.target.value)} className={`${look} h-9`} />
        )}
      </label>
      {keys && (
        <div role="group" aria-label={tr('Write a symbol')} className="mt-1 flex flex-wrap gap-1">
          {keys.map((k) => (
            <button key={k.show} type="button" title={k.name} aria-label={k.name} onPointerDown={(e) => e.preventDefault()} onClick={() => press(k.put)} className="h-8 min-w-[34px] rounded-md border border-slate-200 bg-white px-1.5 font-mono text-xs text-slate-800 hover:border-indigo-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">{k.show}</button>
          ))}
        </div>
      )}
      {!ok && error && <p className="mt-1 text-[11px] text-rose-700">{error}</p>}
    </div>
  );
};
