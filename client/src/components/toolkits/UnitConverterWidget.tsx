import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowUpDown } from 'lucide-react';
import { evaluateExpression, toNumberParts } from '../../utils/calcEngine';
import { t as tr, decimal, getLang } from '../../i18n';

interface UnitDef {
  id: string;
  name: string;
  symbol: string;
  toBase: (v: number) => number;
  fromBase: (v: number) => number;
  /** Multiplicative factor to the base unit (undefined for affine units such as °C). */
  factor?: number;
}

interface Category {
  id: string;
  label: string;
  units: UnitDef[];
  defaultFrom: string;
  defaultTo: string;
}

const lin = (id: string, name: string, symbol: string, factor: number): UnitDef => ({
  id,
  name,
  symbol,
  factor,
  toBase: (v) => v * factor,
  fromBase: (v) => v / factor,
});

const EV = 1.602176634e-19; // J, exact (SI 2019)
const AVOGADRO = 6.02214076e23; // 1/mol, exact (SI 2019)

const CATEGORIES: Category[] = [
  {
    id: 'length',
    label: tr('Length'),
    defaultFrom: 'km',
    defaultTo: 'm',
    units: [
      lin('m', tr('Metre'), 'm', 1),
      lin('km', tr('Kilometre'), 'km', 1e3),
      lin('cm', tr('Centimetre'), 'cm', 1e-2),
      lin('mm', tr('Millimetre'), 'mm', 1e-3),
      lin('um', tr('Micrometre'), 'µm', 1e-6),
      lin('nm', tr('Nanometre'), 'nm', 1e-9),
      lin('angstrom', 'Ångström', 'Å', 1e-10),
      lin('in', tr('Inch'), 'in', 0.0254),
      lin('ft', tr('Foot'), 'ft', 0.3048),
      lin('yd', tr('Yard'), 'yd', 0.9144),
      lin('mi', tr('Mile'), 'mi', 1609.344),
      lin('nmi', tr('Nautical mile'), 'nmi', 1852),
      lin('au', tr('Astronomical unit'), 'au', 149597870700),
      lin('ly', tr('Light-year'), 'ly', 9460730472580800),
      lin('pc', tr('Parsec'), 'pc', 3.0856775814913673e16),
    ],
  },
  {
    id: 'mass',
    label: tr('Mass'),
    defaultFrom: 'kg',
    defaultTo: 'lb',
    units: [
      lin('kg', tr('Kilogram'), 'kg', 1),
      lin('g', tr('Gram'), 'g', 1e-3),
      lin('mg', tr('Milligram'), 'mg', 1e-6),
      lin('ug', tr('Microgram'), 'µg', 1e-9),
      lin('t', tr('Tonne'), 't', 1e3),
      lin('lb', tr('Pound'), 'lb', 0.45359237),
      lin('oz', tr('Ounce'), 'oz', 0.028349523125),
      lin('st', tr('Stone'), 'st', 6.35029318),
      lin('u', tr('Atomic mass unit (dalton)'), 'u', 1.6605390666e-27),
    ],
  },
  {
    id: 'time',
    label: tr('Time'),
    defaultFrom: 'h',
    defaultTo: 's',
    units: [
      lin('s', tr('Second'), 's', 1),
      lin('ms', tr('Millisecond'), 'ms', 1e-3),
      lin('us', tr('Microsecond'), 'µs', 1e-6),
      lin('ns', tr('Nanosecond'), 'ns', 1e-9),
      lin('min', tr('Minute'), 'min', 60),
      lin('h', tr('Hour'), 'h', 3600),
      lin('d', tr('Day'), 'd', 86400),
      lin('wk', tr('Week'), 'wk', 604800),
      lin('yr', tr('Year (Julian, 365.25 d)'), 'yr', 31557600),
    ],
  },
  {
    id: 'speed',
    label: tr('Speed'),
    defaultFrom: 'kmh',
    defaultTo: 'ms',
    units: [
      lin('ms', tr('Metre per second'), 'm/s', 1),
      lin('kmh', tr('Kilometre per hour'), 'km/h', 1000 / 3600),
      lin('mph', tr('Mile per hour'), 'mph', 0.44704),
      lin('kn', tr('Knot'), 'kn', 1852 / 3600),
      lin('fts', tr('Foot per second'), 'ft/s', 0.3048),
      lin('cms', tr('Centimetre per second'), 'cm/s', 0.01),
      lin('c', tr('Speed of light'), 'c', 299792458),
    ],
  },
  {
    id: 'energy',
    label: tr('Energy'),
    defaultFrom: 'cal',
    defaultTo: 'J',
    units: [
      lin('J', tr('Joule'), 'J', 1),
      lin('kJ', tr('Kilojoule'), 'kJ', 1e3),
      lin('MJ', tr('Megajoule'), 'MJ', 1e6),
      lin('cal', tr('Calorie (thermochemical)'), 'cal', 4.184),
      lin('kcal', tr('Kilocalorie'), 'kcal', 4184),
      lin('Wh', tr('Watt-hour'), 'Wh', 3600),
      lin('kWh', tr('Kilowatt-hour'), 'kWh', 3.6e6),
      lin('eV', tr('Electronvolt'), 'eV', EV),
      lin('keV', tr('Kiloelectronvolt'), 'keV', EV * 1e3),
      lin('MeV', tr('Megaelectronvolt'), 'MeV', EV * 1e6),
      lin('erg', tr('Erg'), 'erg', 1e-7),
      lin('BTU', tr('British thermal unit (IT)'), 'BTU', 1055.05585262),
      lin('ftlbf', tr('Foot-pound force'), 'ft·lbf', 1.3558179483314004),
    ],
  },
  {
    id: 'pressure',
    label: tr('Pressure'),
    defaultFrom: 'atm',
    defaultTo: 'kPa',
    units: [
      lin('Pa', tr('Pascal'), 'Pa', 1),
      lin('hPa', tr('Hectopascal'), 'hPa', 100),
      lin('kPa', tr('Kilopascal'), 'kPa', 1e3),
      lin('MPa', tr('Megapascal'), 'MPa', 1e6),
      lin('bar', tr('Bar'), 'bar', 1e5),
      lin('mbar', tr('Millibar'), 'mbar', 100),
      lin('atm', tr('Standard atmosphere'), 'atm', 101325),
      lin('mmHg', tr('Millimetre of mercury'), 'mmHg', 133.322),
      lin('torr', tr('Torr'), tr('Torr'), 101325 / 760),
      lin('psi', tr('Pound per square inch'), 'psi', 6894.757293168361),
    ],
  },
  {
    id: 'temperature',
    label: tr('Temperature'),
    defaultFrom: 'C',
    defaultTo: 'F',
    units: [
      { id: 'C', name: tr('Celsius'), symbol: '°C', toBase: (v) => v + 273.15, fromBase: (k) => k - 273.15 },
      {
        id: 'F',
        name: tr('Fahrenheit'),
        symbol: '°F',
        toBase: (v) => ((v - 32) * 5) / 9 + 273.15,
        fromBase: (k) => ((k - 273.15) * 9) / 5 + 32,
      },
      { id: 'K', name: tr('Kelvin'), symbol: 'K', toBase: (v) => v, fromBase: (k) => k },
      { id: 'R', name: tr('Rankine'), symbol: '°R', toBase: (v) => (v * 5) / 9, fromBase: (k) => (k * 9) / 5 },
    ],
  },
  {
    id: 'amount',
    label: tr('Amount of substance'),
    defaultFrom: 'mol',
    defaultTo: 'entities',
    units: [
      lin('mol', tr('Mole'), 'mol', 1),
      lin('mmol', tr('Millimole'), 'mmol', 1e-3),
      lin('umol', tr('Micromole'), 'µmol', 1e-6),
      lin('nmol', tr('Nanomole'), 'nmol', 1e-9),
      lin('kmol', tr('Kilomole'), 'kmol', 1e3),
      lin('entities', tr('Particles (atoms / molecules)'), tr('particles'), 1 / AVOGADRO),
    ],
  },
  {
    id: 'data',
    label: tr('Data storage'),
    defaultFrom: 'GB',
    defaultTo: 'GiB',
    units: [
      lin('bit', tr('Bit'), 'bit', 1),
      lin('B', tr('Byte'), 'B', 8),
      lin('kB', tr('Kilobyte'), 'kB', 8e3),
      lin('MB', tr('Megabyte'), 'MB', 8e6),
      lin('GB', tr('Gigabyte'), 'GB', 8e9),
      lin('TB', tr('Terabyte'), 'TB', 8e12),
      lin('KiB', tr('Kibibyte'), 'KiB', 8 * 1024),
      lin('MiB', tr('Mebibyte'), 'MiB', 8 * 1024 ** 2),
      lin('GiB', tr('Gibibyte'), 'GiB', 8 * 1024 ** 3),
      lin('TiB', tr('Tebibyte'), 'TiB', 8 * 1024 ** 4),
      lin('kbit', tr('Kilobit'), 'kbit', 1e3),
      lin(tr('Mbit'), tr('Megabit'), tr('Mbit'), 1e6),
      lin(tr('Gbit'), tr('Gigabit'), tr('Gbit'), 1e9),
    ],
  },
];

const WIDE_LAYOUT_PX = 600;
const PLAIN_NUMBER = /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i;

function useElementWidth<T extends HTMLElement>(): [React.RefObject<T>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setWidth(Math.round(el.clientWidth));
    update();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', update);
      return () => window.removeEventListener('resize', update);
    }
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

function groupDigits(plain: string): string {
  const neg = plain.startsWith('-');
  const body = neg ? plain.slice(1) : plain;
  const [int, frac] = body.split('.');
  if (int.length < 5) return decimal(plain);
  // In Greek 10,000 is ten: a thin space keeps the thousands apart there.
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, getLang() === 'el' ? '\u202f' : ',');
  return `${neg ? '−' : ''}${grouped}${frac !== undefined ? decimal(`.${frac}`) : ''}`;
}

/** 6 significant figures, trailing zeros trimmed, scientific notation outside [1e-4, 1e9). */
const SigNumber: React.FC<{ value: number }> = ({ value }) => {
  const { mantissa, exponent } = toNumberParts(value, 6, 1e-4, 1e9);
  if (exponent === null) return <>{groupDigits(mantissa).replace(/^-/, '−')}</>;
  return (
    <>
      {decimal(mantissa).replace(/^-/, '−')}
      <span className="mx-0.5">×</span>10<sup className="text-[0.7em]">{String(exponent).replace('-', '−')}</sup>
    </>
  );
};

function sigText(value: number): string {
  const { mantissa, exponent } = toNumberParts(value, 6, 1e-4, 1e9);
  return exponent === null ? decimal(mantissa) : `${decimal(mantissa)} × 10^${exponent}`;
}

function parseValue(text: string): { value: number | null; error: string | null } {
  const t = text.trim();
  if (!t) return { value: null, error: tr('Enter a value') };
  if (PLAIN_NUMBER.test(t)) return { value: Number(t), error: null };
  const res = evaluateExpression(t);
  return res.ok ? { value: res.value, error: null } : { value: null, error: tr('Enter a number, e.g. 2.5 or 3*10^8') };
}

export const UnitConverterWidget: React.FC = () => {
  const ids = useId();
  const [categoryId, setCategoryId] = useState(CATEGORIES[0].id);
  const [selections, setSelections] = useState<Record<string, { from: string; to: string }>>(() =>
    Object.fromEntries(CATEGORIES.map((c) => [c.id, { from: c.defaultFrom, to: c.defaultTo }]))
  );
  const [valueText, setValueText] = useState('1');
  const [rootRef, rootWidth] = useElementWidth<HTMLDivElement>();
  const isWide = rootWidth >= WIDE_LAYOUT_PX;

  const category = CATEGORIES.find((c) => c.id === categoryId) ?? CATEGORIES[0];
  const sel = selections[category.id] ?? { from: category.defaultFrom, to: category.defaultTo };
  const from = category.units.find((u) => u.id === sel.from) ?? category.units[0];
  const to = category.units.find((u) => u.id === sel.to) ?? category.units[0];

  const parsed = useMemo(() => parseValue(valueText), [valueText]);
  const baseValue = parsed.value === null ? null : from.toBase(parsed.value);
  const result = baseValue === null ? null : to.fromBase(baseValue);
  const belowAbsoluteZero = category.id === 'temperature' && baseValue !== null && baseValue < -1e-9;

  const setUnits = (patch: Partial<{ from: string; to: string }>) =>
    setSelections((prev) => ({ ...prev, [category.id]: { ...sel, ...patch } }));

  const swap = () => setUnits({ from: sel.to, to: sel.from });

  const factorLine = (() => {
    if (from.factor !== undefined && to.factor !== undefined) {
      return (
        <>
          1 {from.symbol} = <SigNumber value={from.factor / to.factor} /> {to.symbol}
        </>
      );
    }
    // Affine (temperature): to = a·from + b
    const b = to.fromBase(from.toBase(0));
    const a = to.fromBase(from.toBase(1)) - b;
    const cleanB = Math.abs(b) < 1e-9 ? 0 : b;
    return (
      <>
        T({to.symbol}) = {Math.abs(a - 1) > 1e-9 && (
          <>
            <SigNumber value={a} /> ×{' '}
          </>
        )}
        T({from.symbol})
        {cleanB !== 0 && (
          <>
            {' '}
            {cleanB > 0 ? '+' : '−'} <SigNumber value={Math.abs(cleanB)} />
          </>
        )}
      </>
    );
  })();

  const selectClass =
    'h-8 min-w-0 rounded-lg border border-slate-300 bg-white px-2 text-xs font-medium text-slate-700 focus:border-indigo-600 focus:outline-none';
  const valueId = `${ids}-value`;
  const errorId = `${ids}-error`;

  const converter = (
    <div className="flex flex-shrink-0 flex-col gap-2">
      <div className="flex items-center gap-2">
        <label htmlFor={`${ids}-cat`} className="flex-shrink-0 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          {tr('Category')}
        </label>
        <select
          id={`${ids}-cat`}
          value={category.id}
          onChange={(e) => setCategoryId(e.target.value)}
          className="h-8 min-w-0 flex-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 focus:border-indigo-600 focus:outline-none"
        >
          {CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
        <label htmlFor={valueId} className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          {tr('From')}
        </label>
        <div className="flex items-center gap-1.5">
          <input
            id={valueId}
            value={valueText}
            onChange={(e) => setValueText(e.target.value)}
            inputMode="decimal"
            spellCheck={false}
            autoComplete="off"
            aria-invalid={parsed.error ? true : undefined}
            aria-describedby={parsed.error ? errorId : undefined}
            className={`h-8 min-w-0 flex-1 rounded-lg border bg-white px-2.5 font-mono text-sm tabular-nums text-slate-900 focus:outline-none ${
              parsed.error ? 'border-rose-600 focus:border-rose-600' : 'border-slate-300 focus:border-indigo-600'
            }`}
          />
          <select
            aria-label={tr('From unit')}
            value={from.id}
            onChange={(e) => setUnits({ from: e.target.value })}
            className={`${selectClass} w-[46%] flex-shrink-0`}
          >
            {category.units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} ({u.symbol})
              </option>
            ))}
          </select>
        </div>
        {parsed.error && (
          <p id={errorId} className="mt-1 text-[11px] font-medium text-rose-600">
            {parsed.error}
          </p>
        )}
      </div>

      <div className="flex items-center gap-2">
        <span className="h-px flex-1 bg-slate-200" />
        <button
          type="button"
          onClick={swap}
          aria-label={tr('Swap from and to units')}
          title={tr('Swap units')}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:border-indigo-600 hover:text-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
        >
          <ArrowUpDown className="h-3.5 w-3.5" />
          {tr('Swap')}
        </button>
        <span className="h-px flex-1 bg-slate-200" />
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
        <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{tr('To')}</div>
        <div className="flex items-center gap-1.5">
          <output
            htmlFor={valueId}
            aria-live="polite"
            className="flex min-h-[32px] min-w-0 flex-1 items-center overflow-x-auto rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-base font-semibold tabular-nums text-slate-900 custom-scrollbar"
          >
            {result === null ? (
              <span className="text-slate-500">—</span>
            ) : (
              <span className="whitespace-nowrap">
                <SigNumber value={result} />
                <span className="ml-1 text-xs font-medium text-slate-600">{to.symbol}</span>
              </span>
            )}
          </output>
          <select
            aria-label={tr('To unit')}
            value={to.id}
            onChange={(e) => setUnits({ to: e.target.value })}
            className={`${selectClass} w-[46%] flex-shrink-0`}
          >
            {category.units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} ({u.symbol})
              </option>
            ))}
          </select>
        </div>
        <div className="mt-1.5 font-mono text-[11px] tabular-nums text-slate-600">{factorLine}</div>
        {belowAbsoluteZero && (
          <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-amber-700">
            <AlertTriangle className="h-3.5 w-3.5 flex-shrink-0" aria-hidden="true" />
            {tr('Below absolute zero (0 K): not physically possible.')}
          </p>
        )}
      </div>
    </div>
  );

  const allUnits = (
    <div className="flex min-h-[96px] flex-1 flex-col gap-1.5">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
        {parsed.value === null ? tr('All units') : tr('{v} {symbol} in every unit', { v: sigText(parsed.value), symbol: from.symbol })}
      </div>
      <ul className="min-h-0 flex-1 overflow-y-auto rounded-xl border border-slate-200 custom-scrollbar">
        {category.units.map((u) => {
          const v = baseValue === null ? null : u.fromBase(baseValue);
          const active = u.id === to.id;
          return (
            <li key={u.id} className="border-b border-slate-100 last:border-b-0">
              <button
                type="button"
                onClick={() => setUnits({ to: u.id })}
                aria-label={v === null ? tr('Convert to {unit}', { unit: u.name }) : tr('Convert to {unit}: {value} {symbol}', { unit: u.name, value: sigText(v), symbol: u.symbol })}
                aria-pressed={active}
                className={`flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left text-xs transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-600 ${
                  active ? 'bg-indigo-50' : 'bg-white hover:bg-slate-50'
                }`}
              >
                <span className={`min-w-0 truncate ${active ? 'font-semibold text-indigo-700' : 'text-slate-600'}`}>
                  {u.name}
                </span>
                <span className="flex-shrink-0 whitespace-nowrap font-mono tabular-nums text-slate-900">
                  {v === null ? '—' : <SigNumber value={v} />}{' '}
                  <span className="text-slate-500">{u.symbol}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );

  return (
    <div ref={rootRef} className="flex h-full flex-col gap-2.5 bg-white p-3 text-slate-900">
      {isWide ? (
        <div className="flex min-h-0 flex-1 gap-2.5">
          <div className="flex w-[52%] flex-shrink-0 flex-col overflow-y-auto custom-scrollbar">{converter}</div>
          {allUnits}
        </div>
      ) : (
        <>
          {converter}
          {allUnits}
        </>
      )}
    </div>
  );
};
