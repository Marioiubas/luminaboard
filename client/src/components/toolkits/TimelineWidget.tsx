import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CalendarRange, CircleAlert, Plus, Trash2 } from 'lucide-react';
import { t as tr, tn, locale } from '../../i18n';

type ColorKey = 'indigo' | 'emerald' | 'amber' | 'rose' | 'sky' | 'slate';

interface TimelineEvent {
  id: string;
  year: number; // negative = BCE (there is no year 0)
  label: string;
  note: string;
  color: ColorKey;
}

const COLOR_ORDER: ColorKey[] = ['indigo', 'emerald', 'amber', 'rose', 'sky', 'slate'];

const COLORS: Record<ColorKey, { name: string; dot: string; text: string; ring: string; line: string }> = {
  indigo: { name: tr('Indigo'), dot: 'bg-indigo-600', text: 'text-indigo-700', ring: 'ring-indigo-600', line: 'bg-indigo-300' },
  emerald: { name: tr('Emerald'), dot: 'bg-emerald-700', text: 'text-emerald-700', ring: 'ring-emerald-700', line: 'bg-emerald-300' },
  amber: { name: tr('Amber'), dot: 'bg-amber-600', text: 'text-amber-700', ring: 'ring-amber-600', line: 'bg-amber-300' },
  rose: { name: tr('Rose'), dot: 'bg-rose-600', text: 'text-rose-700', ring: 'ring-rose-600', line: 'bg-rose-300' },
  sky: { name: tr('Sky'), dot: 'bg-sky-600', text: 'text-sky-700', ring: 'ring-sky-600', line: 'bg-sky-300' },
  slate: { name: tr('Slate'), dot: 'bg-slate-600', text: 'text-slate-700', ring: 'ring-slate-600', line: 'bg-slate-300' },
};

type PresetEvent = [number, string, string, ColorKey];

const PRESETS: Array<{ name: string; events: PresetEvent[] }> = [
  {
    name: tr('Scientific Revolution'),
    events: [
      [1543, tr('Copernicus: De revolutionibus'), tr('Sun-centred model of the planets'), 'indigo'],
      [1609, tr('Kepler: Astronomia nova'), tr('Planets move in elliptical orbits'), 'emerald'],
      [1610, tr('Galileo: Sidereus Nuncius'), tr('Telescope reveals four moons of Jupiter'), 'amber'],
      [1628, tr('Harvey: circulation of the blood'), tr('Published in De Motu Cordis'), 'rose'],
      [1687, tr('Newton: Principia'), tr('Laws of motion and universal gravitation'), 'sky'],
    ],
  },
  {
    name: tr('Space Race'),
    events: [
      [1957, tr('Sputnik 1 launched'), tr('First artificial satellite (USSR), 4 October'), 'rose'],
      [1961, tr('Gagarin: first human in space'), tr('Vostok 1, 12 April'), 'rose'],
      [1962, tr('John Glenn orbits Earth'), tr('First American in orbit, Friendship 7'), 'indigo'],
      [1963, tr('Tereshkova: first woman in space'), tr('Vostok 6, June'), 'rose'],
      [1969, tr('Apollo 11 Moon landing'), tr('Armstrong and Aldrin walk on the Moon, 20 July'), 'indigo'],
      [1975, tr('Apollo–Soyuz'), tr('First joint US–Soviet crewed mission'), 'emerald'],
    ],
  },
  {
    name: tr('Ancient World'),
    events: [
      [-776, tr('First recorded Olympic Games'), tr('Olympia, Greece (traditional date)'), 'amber'],
      [-753, tr('Founding of Rome'), tr('Traditional (legendary) date'), 'rose'],
      [-509, tr('Roman Republic founded'), tr('Traditional date: last king expelled'), 'rose'],
      [-323, tr('Death of Alexander the Great'), tr('Died in Babylon'), 'amber'],
      [-44, tr('Julius Caesar assassinated'), tr('Ides of March (15 March)'), 'indigo'],
      [-27, tr('Augustus becomes emperor'), tr('Octavian receives the title Augustus'), 'indigo'],
      [476, tr('Fall of the Western Roman Empire'), tr('Odoacer deposes Romulus Augustulus'), 'slate'],
    ],
  },
  { name: tr('Blank timeline'), events: [] },
];

function formatYear(year: number, showCE: boolean): string {
  const abs = Math.abs(year);
  const n = abs >= 10000 ? abs.toLocaleString(locale()) : String(abs);
  if (year < 0) return tr('{n} BCE', { n });
  return showCE ? tr('{n} CE', { n }) : n;
}

/** Accepts "1969", "-300", "300 BCE", "300 BC", "BC 300", "300 B.C.E.", "AD 476", "476 CE", «300 π.Χ.», «476 μ.Χ.». */
function parseYear(raw: string): { ok: true; year: number } | { ok: false; error: string } {
  const t = raw
    .trim()
    .replace(/[−–]/g, '-')
    .replace(/([πμ])\.?\s?[ΧχXx]\.?/gi, (_, c: string) => (c.toLowerCase() === 'π' ? 'BCE' : 'CE'))
    .replace(/([A-Za-z])\./g, '$1')
    .replace(/[,.](?=\d{3})/g, '')
    .replace(/\s+/g, ' ');
  if (!t) return { ok: false, error: tr('Enter a year, e.g. 1969 or 300 BCE.') };
  const m = /^(?:(BCE|BC|AD|CE)\s?)?(-)?\s?(\d{1,7})\s?(BCE|BC|CE|AD)?$/i.exec(t);
  if (!m) return { ok: false, error: tr('“{value}” is not a whole year. Try 1969, -300 or 300 BCE.', { value: raw.trim() }) };
  const n = Number(m[3]);
  if (n === 0) return { ok: false, error: tr('There is no year 0 — 1 BCE is followed by 1 CE.') };
  if (m[1] && m[4]) return { ok: false, error: tr('Write the era once, e.g. 300 BCE.') };
  const era = m[1] ?? m[4] ?? '';
  const eraBCE = /^BC/i.test(era);
  if (m[2] && era && !eraBCE) return { ok: false, error: tr('Use either a minus sign or BCE, not CE.') };
  const negative = !!m[2] || eraBCE;
  return { ok: true, year: negative ? -n : n };
}

/** Years elapsed between two dates, accounting for the missing year 0. */
function yearsBetween(a: number, b: number): number {
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  return hi - lo - (lo < 0 && hi > 0 ? 1 : 0);
}

function niceTicks(min: number, max: number, target: number): { d0: number; d1: number; ticks: number[] } {
  let lo = min;
  let hi = max;
  if (lo === hi) {
    lo -= 1;
    hi += 1;
  }
  const rawStep = (hi - lo) / Math.max(1, target);
  const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / mag;
  let step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * mag;
  step = Math.max(1, Math.round(step));
  const d0 = Math.floor(lo / step) * step;
  const d1 = Math.ceil(hi / step) * step;
  const ticks: number[] = [];
  for (let t = d0; t <= d1 + step / 2 && ticks.length < 50; t += step) ticks.push(t);
  return { d0, d1: d1 === d0 ? d0 + step : d1, ticks };
}

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Scrolls only our own scroll container (never ancestors such as the whiteboard). */
function scrollWithin(container: HTMLElement | null, el: HTMLElement | null) {
  if (!container || !el) return;
  const c = container.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  const behavior: ScrollBehavior = prefersReducedMotion() ? 'auto' : 'smooth';
  if (r.top < c.top) container.scrollBy({ top: r.top - c.top - 6, behavior });
  else if (r.bottom > c.bottom) container.scrollBy({ top: r.bottom - c.bottom + 6, behavior });
}

const LANE_H = 32;
const LABEL_H = 28;
const PAD_X = 14;
const MAX_LEVELS = 3;

interface TrackProps {
  events: TimelineEvent[];
  showCE: boolean;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

const TimelineTrack: React.FC<TrackProps> = ({ events, showCE, selectedId, onSelect }) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(320);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth || 320);
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w) setWidth((prev) => (Math.abs(prev - w) > 0.5 ? w : prev));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const layout = useMemo(() => {
    if (events.length === 0) return null;
    const years = events.map((e) => e.year);
    const min = Math.min(...years);
    const max = Math.max(...years);
    const target = Math.max(2, Math.min(7, Math.floor(width / 90)));
    const { d0, d1, ticks } = niceTicks(min, max, target);
    const usable = Math.max(40, width - PAD_X * 2);
    const xOf = (y: number) => PAD_X + ((y - d0) / (d1 - d0)) * usable;
    const maxLabelW = Math.max(90, Math.min(160, width * 0.42));

    // Greedy lane assignment: alternate above / below, stack further out on overlap.
    const laneRight: Record<string, number> = {};
    const placed = events.map((ev, i) => {
      const x = xOf(ev.year);
      const yearText = formatYear(ev.year, showCE);
      const textW = Math.max(yearText.length * 6.8, (ev.label || tr('Untitled')).length * 6.1) + 10;
      const w = Math.min(maxLabelW, Math.max(44, textW));
      const left = Math.max(0, Math.min(width - w, x - w / 2));
      const prefer: Array<'above' | 'below'> = i % 2 === 0 ? ['above', 'below'] : ['below', 'above'];
      let chosen: { side: 'above' | 'below'; level: number } | null = null;
      for (let level = 0; level < MAX_LEVELS && !chosen; level += 1) {
        for (const side of prefer) {
          const key = `${side}${level}`;
          if ((laneRight[key] ?? -Infinity) + 6 <= left) {
            chosen = { side, level };
            break;
          }
        }
      }
      if (!chosen) {
        // Fall back to the lane whose last label ends earliest.
        let best = { side: prefer[0], level: 0, right: Infinity };
        for (let level = 0; level < MAX_LEVELS; level += 1) {
          for (const side of prefer) {
            const r = laneRight[`${side}${level}`] ?? -Infinity;
            if (r < best.right) best = { side, level, right: r };
          }
        }
        chosen = { side: best.side, level: best.level };
      }
      laneRight[`${chosen.side}${chosen.level}`] = left + w;
      return { ev, x, left, w, yearText, ...chosen };
    });

    const levelsAbove = Math.max(1, ...placed.filter((p) => p.side === 'above').map((p) => p.level + 1));
    const levelsBelow = Math.max(0, ...placed.filter((p) => p.side === 'below').map((p) => p.level + 1));
    const aboveH = levelsAbove * LANE_H;
    const axisY = aboveH + 8;
    const belowStart = axisY + 26;
    const height = belowStart + levelsBelow * LANE_H + 2;
    return { placed, ticks, xOf, axisY, aboveH, belowStart, height, d0, d1 };
  }, [events, width, showCE]);

  return (
    <div ref={ref} className="relative w-full select-none" style={{ height: layout ? layout.height : 64 }}>
      {!layout ? (
        <div className="flex h-full items-center justify-center text-xs text-slate-500">
          {tr('Add an event below to start the timeline.')}
        </div>
      ) : (
        <>
          {/* Axis */}
          <div
            aria-hidden="true"
            className="absolute h-0.5 rounded-full bg-slate-300"
            style={{ left: PAD_X, right: PAD_X, top: layout.axisY - 1 }}
          />
          {/* Era divider */}
          {layout.d0 < 0 && layout.d1 > 0 && (
            <div aria-hidden="true">
              <div
                className="absolute border-l border-dashed border-slate-400"
                style={{ left: layout.xOf(0), top: layout.axisY - 10, height: 20 }}
              />
              <span
                className="absolute -translate-x-1/2 whitespace-nowrap text-[10px] font-semibold tracking-wide text-slate-600"
                style={{ left: layout.xOf(0), top: layout.axisY + 6 }}
              >
                {tr('BCE | CE')}
              </span>
            </div>
          )}
          {/* Ticks */}
          {layout.ticks.map((t) => {
            const x = layout.xOf(t);
            return (
              <div key={t} aria-hidden="true">
                <div className="absolute w-px bg-slate-400" style={{ left: x, top: layout.axisY - 4, height: 8 }} />
                {t !== 0 && (
                  <span
                    className="absolute -translate-x-1/2 whitespace-nowrap font-mono text-[10px] tabular-nums text-slate-500"
                    style={{ left: Math.max(18, Math.min(width - 18, x)), top: layout.axisY + 6 }}
                  >
                    {formatYear(t, showCE)}
                  </span>
                )}
              </div>
            );
          })}
          {/* Leader lines + labels (all lines first so labels always sit on top of them) */}
          {(() => {
            const items = layout.placed.map((p) => {
              const labelTop =
                p.side === 'above' ? layout.aboveH - (p.level + 1) * LANE_H + 2 : layout.belowStart + p.level * LANE_H;
              const lineTop = p.side === 'above' ? labelTop + LABEL_H : layout.axisY;
              const lineH = p.side === 'above' ? layout.axisY - lineTop : labelTop - layout.axisY;
              return { p, labelTop, lineTop, lineH, tone: COLORS[p.ev.color], selected: p.ev.id === selectedId };
            });
            return (
              <>
                {items.map(({ p, lineTop, lineH, tone, selected }) => (
                  <div
                    key={`line-${p.ev.id}`}
                    aria-hidden="true"
                    className={`absolute w-px ${selected ? tone.dot : tone.line}`}
                    style={{ left: p.x, top: lineTop, height: Math.max(0, lineH) }}
                  />
                ))}
                {items.map(({ p, labelTop, tone, selected }) => (
                  <div
                    key={`label-${p.ev.id}`}
                    aria-hidden="true"
                    onClick={() => onSelect(p.ev.id)}
                    title={`${p.yearText} — ${p.ev.label}${p.ev.note ? ` (${p.ev.note})` : ''}`}
                    className={`absolute cursor-pointer overflow-hidden rounded-md border px-1.5 py-0.5 leading-tight shadow-sm ${
                      selected ? 'z-[1] border-indigo-300 bg-indigo-50' : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                    style={{ left: p.left, top: labelTop, width: p.w, height: LABEL_H }}
                  >
                    <div className={`truncate font-mono text-[10px] font-bold tabular-nums ${tone.text}`}>{p.yearText}</div>
                    <div className={`truncate text-[11px] ${selected ? 'font-semibold text-slate-900' : 'text-slate-700'}`}>
                      {p.ev.label || tr('Untitled')}
                    </div>
                  </div>
                ))}
              </>
            );
          })()}
          {/* Markers (accessible controls) */}
          {layout.placed.map((p) => {
            const tone = COLORS[p.ev.color];
            const selected = p.ev.id === selectedId;
            return (
              <button
                key={p.ev.id}
                type="button"
                onClick={() => onSelect(p.ev.id)}
                aria-pressed={selected}
                aria-label={`${p.yearText}: ${p.ev.label || tr('Untitled')}`}
                className={`absolute z-[2] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow motion-safe:transition-transform ${tone.dot} ${
                  selected ? `h-4 w-4 scale-110 ring-2 ring-offset-1 ${tone.ring}` : 'h-3.5 w-3.5 hover:scale-110'
                }`}
                style={{ left: p.x, top: layout.axisY }}
              />
            );
          })}
        </>
      )}
    </div>
  );
};

function withoutKey<T>(obj: Record<string, T>, key: string): Record<string, T> {
  if (!(key in obj)) return obj;
  const next = { ...obj };
  delete next[key];
  return next;
}

let idCounter = 0;
const newId = () => {
  idCounter += 1;
  return `ev-${Date.now().toString(36)}-${idCounter}`;
};

const fromPreset = (idx: number): TimelineEvent[] =>
  (PRESETS[idx]?.events ?? []).map(([year, label, note, color]) => ({ id: newId(), year, label, note, color }));

export const TimelineWidget: React.FC = () => {
  const uid = useId();
  const [presetIdx, setPresetIdx] = useState(0);
  const [events, setEvents] = useState<TimelineEvent[]>(() => fromPreset(0));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [yearDrafts, setYearDrafts] = useState<Record<string, string>>({});
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [newYear, setNewYear] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [addError, setAddError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const rowRefs = useRef(new Map<string, HTMLLIElement>());
  const pendingScrollId = useRef<string | null>(null);

  const sorted = useMemo(
    () =>
      events
        .map((e, i) => ({ e, i }))
        .sort((a, b) => a.e.year - b.e.year || a.i - b.i)
        .map((x) => x.e),
    [events]
  );
  const showCE = events.some((e) => e.year < 0);

  const spanText = useMemo(() => {
    if (sorted.length < 2) return null;
    const first = sorted[0].year;
    const last = sorted[sorted.length - 1].year;
    const span = yearsBetween(first, last);
    return `${formatYear(first, showCE)} – ${formatYear(last, showCE)} · ${tn(span, '{n} year', '{n} years')}`;
  }, [sorted, showCE]);

  useEffect(() => {
    if (!pendingScrollId.current) return;
    const id = pendingScrollId.current;
    pendingScrollId.current = null;
    scrollWithin(scrollRef.current, rowRefs.current.get(id) ?? null);
  });

  const selectFromTimeline = (id: string) => {
    setSelectedId(id);
    pendingScrollId.current = id;
  };

  const loadPreset = (idx: number) => {
    if (
      dirty &&
      events.length > 0 &&
      typeof window !== 'undefined' &&
      !window.confirm(tr('Replace your current events with this preset?'))
    ) {
      return;
    }
    setDirty(false);
    setPresetIdx(idx);
    setEvents(fromPreset(idx));
    setSelectedId(null);
    setYearDrafts({});
    setRowErrors({});
  };

  const updateEvent = (id: string, patch: Partial<TimelineEvent>) => {
    setDirty(true);
    setEvents((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  };

  const removeEvent = (id: string) => {
    setDirty(true);
    setEvents((prev) => prev.filter((e) => e.id !== id));
    if (selectedId === id) setSelectedId(null);
    setYearDrafts((prev) => withoutKey(prev, id));
    setRowErrors((prev) => withoutKey(prev, id));
  };

  const commitYear = (id: string) => {
    const draft = yearDrafts[id];
    if (draft === undefined) return;
    const parsed = parseYear(draft);
    if (!parsed.ok) {
      setRowErrors((prev) => ({ ...prev, [id]: parsed.error }));
      return;
    }
    updateEvent(id, { year: parsed.year });
    setYearDrafts((prev) => withoutKey(prev, id));
    setRowErrors((prev) => withoutKey(prev, id));
    pendingScrollId.current = id;
  };

  const revertYear = (id: string) => {
    setYearDrafts((prev) => withoutKey(prev, id));
    setRowErrors((prev) => withoutKey(prev, id));
  };

  const addEvent = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseYear(newYear);
    if (!parsed.ok) {
      setAddError(parsed.error);
      return;
    }
    const label = newLabel.trim();
    if (!label) {
      setAddError(tr('Give the event a short label.'));
      return;
    }
    const ev: TimelineEvent = {
      id: newId(),
      year: parsed.year,
      label,
      note: '',
      color: COLOR_ORDER[events.length % COLOR_ORDER.length],
    };
    setDirty(true);
    setEvents((prev) => [...prev, ev]);
    setSelectedId(ev.id);
    pendingScrollId.current = ev.id;
    setNewYear('');
    setNewLabel('');
    setAddError(null);
  };

  const cycleColor = (ev: TimelineEvent) => {
    const next = COLOR_ORDER[(COLOR_ORDER.indexOf(ev.color) + 1) % COLOR_ORDER.length];
    updateEvent(ev.id, { color: next });
  };

  const inputBase =
    'h-8 min-w-0 rounded-lg border bg-white px-2.5 text-xs text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2';
  const inputOk = 'border-slate-300 focus:border-indigo-600 focus:ring-indigo-600/20';
  const inputBad = 'border-rose-400 focus:border-rose-600 focus:ring-rose-600/20';

  return (
    <div className="flex h-full flex-col gap-2.5 bg-white p-3 text-slate-900">
      <div className="flex flex-shrink-0 items-center gap-2">
        <select
          aria-label={tr('Timeline preset')}
          value={presetIdx}
          onChange={(e) => loadPreset(Number(e.target.value))}
          className="h-8 min-w-0 flex-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 outline-none focus:border-indigo-600"
        >
          {PRESETS.map((p, idx) => (
            <option key={p.name} value={idx}>
              {tr('Preset:')}{' '}{p.name}
            </option>
          ))}
        </select>
        <span className="flex-shrink-0 font-mono text-[11px] tabular-nums text-slate-500">
          {tn(events.length, '{n} event', '{n} events')}
        </span>
      </div>

      <div ref={scrollRef} className="min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-0.5 custom-scrollbar">
        {/* Proportional timeline */}
        <section aria-label={tr('Timeline')} className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <CalendarRange aria-hidden="true" className="h-3.5 w-3.5" />
              {tr('Timeline')}
            </span>
            {spanText && <span className="font-mono text-[11px] tabular-nums text-slate-600">{spanText}</span>}
          </div>
          <TimelineTrack events={sorted} showCE={showCE} selectedId={selectedId} onSelect={selectFromTimeline} />
        </section>

        {/* Add form */}
        <form onSubmit={addEvent} className="rounded-xl border border-slate-200 bg-white p-2" aria-label={tr('Add event')}>
          <div className="flex items-center gap-1.5">
            <input
              value={newYear}
              onChange={(e) => {
                setNewYear(e.target.value);
                if (addError) setAddError(null);
              }}
              aria-label={tr('New event year (e.g. 1969, -300 or 300 BCE)')}
              placeholder={tr('Year')}
              className={`${inputBase} ${addError && !parseYear(newYear).ok ? inputBad : inputOk} w-[5.75rem] flex-shrink-0 font-mono tabular-nums`}
            />
            <input
              value={newLabel}
              onChange={(e) => {
                setNewLabel(e.target.value);
                if (addError) setAddError(null);
              }}
              aria-label={tr('New event label')}
              placeholder={tr('Event label')}
              maxLength={80}
              className={`${inputBase} ${inputOk} flex-1`}
            />
            <button
              type="submit"
              className="inline-flex h-8 flex-shrink-0 items-center gap-1 rounded-lg bg-indigo-600 px-2.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-700"
            >
              <Plus aria-hidden="true" className="h-3.5 w-3.5" />
              {tr('Add')}
            </button>
          </div>
          {addError ? (
            <p role="alert" className="mt-1 flex items-start gap-1 text-[11px] font-medium text-rose-700">
              <CircleAlert aria-hidden="true" className="mt-px h-3 w-3 flex-shrink-0" />
              {addError}
            </p>
          ) : (
            <p className="mt-1 text-[11px] text-slate-500">{tr('Use a minus sign or “BCE” for years before 1 CE (e.g. −300 = 300 BCE).')}</p>
          )}
        </form>

        {/* Event list */}
        <ol aria-label={tr('Events in chronological order')} className="space-y-1.5">
          {sorted.map((ev) => {
            const tone = COLORS[ev.color];
            const selected = ev.id === selectedId;
            const draft = yearDrafts[ev.id];
            const err = rowErrors[ev.id];
            const nextColor = COLORS[COLOR_ORDER[(COLOR_ORDER.indexOf(ev.color) + 1) % COLOR_ORDER.length]].name;
            const errId = `${uid}-${ev.id}-err`;
            return (
              <li
                key={ev.id}
                ref={(el) => {
                  if (el) rowRefs.current.set(ev.id, el);
                  else rowRefs.current.delete(ev.id);
                }}
                onFocusCapture={() => setSelectedId(ev.id)}
                onClick={() => setSelectedId(ev.id)}
                className={`rounded-lg border p-1.5 motion-safe:transition-colors ${
                  selected ? 'border-indigo-300 bg-indigo-50/70 ring-1 ring-indigo-200' : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => cycleColor(ev)}
                    aria-label={tr('Colour tag {name}. Change to {nextColor}.', { name: tone.name, nextColor })}
                    title={tr('Colour: {name} (click to change)', { name: tone.name })}
                    className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50"
                  >
                    <span className={`h-3.5 w-3.5 rounded-full ${tone.dot}`} />
                  </button>
                  <input
                    value={draft ?? formatYear(ev.year, showCE)}
                    onChange={(e) => setYearDrafts((prev) => ({ ...prev, [ev.id]: e.target.value }))}
                    onBlur={() => commitYear(ev.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        commitYear(ev.id);
                      } else if (e.key === 'Escape') {
                        revertYear(ev.id);
                      }
                    }}
                    aria-label={tr('Year for {v}', { v: ev.label || tr('event') })}
                    aria-invalid={!!err}
                    aria-describedby={err ? errId : undefined}
                    className={`${inputBase} ${err ? inputBad : inputOk} w-[5.75rem] flex-shrink-0 font-mono font-semibold tabular-nums ${tone.text}`}
                  />
                  <input
                    value={ev.label}
                    onChange={(e) => updateEvent(ev.id, { label: e.target.value })}
                    aria-label={tr('Label for event in {v}', { v: formatYear(ev.year, showCE) })}
                    placeholder={tr('Event label')}
                    maxLength={80}
                    className={`${inputBase} ${inputOk} flex-1 font-medium`}
                  />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeEvent(ev.id);
                    }}
                    aria-label={tr('Remove {v} ({v2})', { v: ev.label || tr('event'), v2: formatYear(ev.year, showCE) })}
                    className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <input
                  value={ev.note}
                  onChange={(e) => updateEvent(ev.id, { note: e.target.value })}
                  aria-label={tr('Note for {v} (optional)', { v: ev.label || tr('event') })}
                  placeholder={tr('Short note (optional)')}
                  maxLength={120}
                  className={`${inputBase} ${inputOk} mt-1 h-7 w-full text-[11px] text-slate-600`}
                />
                {err && (
                  <p id={errId} role="alert" className="mt-1 flex items-start gap-1 text-[11px] font-medium text-rose-700">
                    <CircleAlert aria-hidden="true" className="mt-px h-3 w-3 flex-shrink-0" />
                    {err}{' '}{tr('Press Esc to undo.')}
                  </p>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
};
