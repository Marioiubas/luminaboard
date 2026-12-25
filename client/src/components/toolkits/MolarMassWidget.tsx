import React, { useId, useMemo, useState } from 'react';
import { ArrowLeftRight, CircleAlert, FlaskConical, Info, X } from 'lucide-react';
import {
  AVOGADRO,
  FormulaError,
  ParsedFormula,
  formatAtomicMass,
  normaliseFormulaInput,
  parseFormula,
} from '../../utils/chemistryData';
import { t, decimal } from '../../i18n';

const PRESETS = ['H2O', 'NaCl', 'CO2', 'C6H12O6', 'Ca(OH)2', 'H2SO4', 'CuSO4·5H2O'];

const HYDRATE_DOTS = new Set(['·', '•', '⋅', '∙', '*', '.']);

type ConvField = 'mass' | 'moles' | 'particles';

const SUPERSCRIPT_MAP: Record<string, string> = {
  '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-', '⁺': '+',
};

/** Parses "12.5", "12,5", "6.022e23", "6.022 x 10^23", "6.022×10²³". Returns null when invalid. */
function parseSciNumber(raw: string): number | null {
  let s = raw.trim().replace(/[−–]/g, '-').replace(',', '.');
  if (!s) return null;
  s = s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]+/g, (m) => '^' + Array.from(m, (c) => SUPERSCRIPT_MAP[c] ?? '').join(''));
  s = s.replace(/\s+/g, '').replace(/\^\^/g, '^');
  const match = /^([+-]?(?:\d+\.?\d*|\.\d+))(?:(?:[xX×*·]10\^?([+-]?\d+))|(?:[eE]([+-]?\d+)))?$/.exec(s);
  if (!match) return null;
  const exp = match[2] ?? match[3];
  const value = exp !== undefined ? Number(`${match[1]}e${exp}`) : Number(match[1]);
  return Number.isFinite(value) ? value : null;
}

function trimZeros(s: string): string {
  return s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s;
}

/** Plain-text number suitable for putting back into an input (re-parseable). */
function toInputString(n: number): string {
  if (!Number.isFinite(n)) return '';
  if (n === 0) return '0';
  const abs = Math.abs(n);
  if (abs >= 1e6 || abs < 1e-4) {
    const [m, e] = n.toExponential(4).split('e');
    return `${decimal(trimZeros(m))}e${Number(e)}`;
  }
  return decimal(String(Number(n.toPrecision(6))));
}

/** Pretty number with 4 significant figures and ×10ⁿ notation for very large / small values. */
const SciNumber: React.FC<{ value: number }> = ({ value }) => {
  if (!Number.isFinite(value)) return <span>—</span>;
  if (value === 0) return <span>0</span>;
  const abs = Math.abs(value);
  if (abs >= 1e6 || abs < 1e-3) {
    const [m, e] = value.toExponential(3).split('e');
    return (
      <span>
        {decimal(m)} × 10<sup className="text-[0.7em]">{Number(e)}</sup>
      </span>
    );
  }
  return <span>{decimal(value.toPrecision(4))}</span>;
};

function formatCount(c: number): string {
  return Number.isInteger(c) ? String(c) : decimal(trimZeros(c.toFixed(2)));
}

/** Renders a formula with subscripts (H2O -> H₂O) and a centred hydrate dot. */
function renderPrettyFormula(raw: string): React.ReactNode[] {
  const src = normaliseFormulaInput(raw);
  const nodes: React.ReactNode[] = [];
  let i = 0;
  let atPartStart = true;
  while (i < src.length) {
    const ch = src[i];
    if (ch >= '0' && ch <= '9') {
      let j = i;
      while (j < src.length && ((src[j] >= '0' && src[j] <= '9') || (atPartStart && src[j] === '.' && src[j + 1] >= '0' && src[j + 1] <= '9'))) j += 1;
      const digits = src.slice(i, j);
      nodes.push(atPartStart ? <span key={i}>{digits}</span> : <sub key={i}>{digits}</sub>);
      i = j;
      continue;
    }
    if (HYDRATE_DOTS.has(ch)) {
      nodes.push(
        <span key={i} className="px-0.5">
          ·
        </span>
      );
      atPartStart = true;
      i += 1;
      continue;
    }
    nodes.push(<span key={i}>{ch}</span>);
    atPartStart = false;
    i += 1;
  }
  return nodes;
}

type ParseOutcome = { ok: true; data: ParsedFormula } | { ok: false; error: FormulaError };

export const MolarMassWidget: React.FC = () => {
  const uid = useId();
  const statusId = `${uid}-status`;
  const [formula, setFormula] = useState('C6H12O6');
  const [conv, setConv] = useState<{ field: ConvField; raw: string }>({ field: 'mass', raw: '10' });

  const outcome = useMemo<ParseOutcome>(() => {
    try {
      return { ok: true, data: parseFormula(formula) };
    } catch (err) {
      if (err instanceof FormulaError) return { ok: false, error: err };
      return { ok: false, error: new FormulaError(t('Could not read that formula.'), '', 0) };
    }
  }, [formula]);

  const molarMass = outcome.ok ? outcome.data.molarMass : null;

  const conversion = useMemo(() => {
    if (molarMass === null || molarMass <= 0) return null;
    const n = parseSciNumber(conv.raw);
    if (n === null || n < 0) return { valid: false as const };
    const moles = conv.field === 'mass' ? n / molarMass : conv.field === 'moles' ? n : n / AVOGADRO;
    return { valid: true as const, moles, mass: moles * molarMass, particles: moles * AVOGADRO };
  }, [conv, molarMass]);

  const fieldValue = (field: ConvField): string => {
    if (conv.field === field) return conv.raw;
    if (!conversion || !conversion.valid) return '';
    return toInputString(conversion[field]);
  };

  const convInputClass =
    'h-8 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs tabular-nums text-slate-900 placeholder:text-slate-500 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20 disabled:cursor-not-allowed disabled:bg-slate-100';

  const convFields: Array<{ field: ConvField; label: string; unit: string; hint: string }> = [
    { field: 'mass', label: t('Mass'), unit: 'g', hint: t('e.g. {v}', { v: '10' }) },
    { field: 'moles', label: t('Amount'), unit: 'mol', hint: t('e.g. {v}', { v: decimal('0.5') }) },
    { field: 'particles', label: t('Particles'), unit: '', hint: t('e.g. {v}', { v: decimal('6.022e23') }) },
  ];

  return (
    <div className="flex h-full flex-col gap-2.5 bg-white p-3 text-slate-900">
      {/* Formula input */}
      <div className="relative flex-shrink-0">
        <FlaskConical
          aria-hidden="true"
          className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-slate-500"
        />
        <input
          value={formula}
          onChange={(e) => setFormula(e.target.value)}
          aria-label={t('Chemical formula')}
          aria-invalid={!outcome.ok}
          aria-describedby={statusId}
          placeholder={t('Formula, e.g. CuSO4·5H2O or K4[Fe(CN)6]')}
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          maxLength={160}
          className={`h-8 w-full rounded-lg border bg-white pl-8 pr-8 font-mono text-xs text-slate-900 placeholder:font-sans placeholder:text-slate-500 focus:outline-none focus:ring-2 ${
            outcome.ok
              ? 'border-slate-300 focus:border-indigo-600 focus:ring-indigo-600/20'
              : 'border-rose-400 focus:border-rose-600 focus:ring-rose-600/20'
          }`}
        />
        {formula && (
          <button
            type="button"
            onClick={() => setFormula('')}
            aria-label={t('Clear formula')}
            className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Result strip */}
      <div
        id={statusId}
        aria-live="polite"
        className={`flex flex-shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border p-2.5 ${
          outcome.ok ? 'border-slate-200 bg-slate-50' : 'border-rose-200 bg-rose-50'
        }`}
      >
        {outcome.ok ? (
          <>
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{t('Molar mass')}</div>
              <div className="truncate font-mono text-sm font-semibold text-slate-900">
                {renderPrettyFormula(formula)}
              </div>
            </div>
            <div className="font-mono text-lg font-bold tabular-nums text-indigo-600">
              {decimal(outcome.data.molarMass.toFixed(3))}
              <span className="ml-1 text-xs font-semibold text-slate-600">{t('g/mol')}</span>
            </div>
          </>
        ) : (
          <div className="flex min-w-0 items-start gap-1.5 text-xs font-medium text-rose-700">
            <CircleAlert aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
            <span className="min-w-0 break-words">{outcome.error.message}</span>
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-0.5 custom-scrollbar">
        {/* Presets */}
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t('Formula presets')}>
          {PRESETS.map((p) => {
            const active = normaliseFormulaInput(formula) === normaliseFormulaInput(p);
            return (
              <button
                key={p}
                type="button"
                onClick={() => setFormula(p)}
                aria-label={t('Load {p}', { p })}
                aria-pressed={active}
                className={`inline-flex h-7 items-center rounded-full border px-2.5 font-mono text-[11px] font-medium transition-colors ${
                  active
                    ? 'border-indigo-600 bg-indigo-600 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700'
                }`}
              >
                {renderPrettyFormula(p)}
              </button>
            );
          })}
        </div>

        {outcome.ok && (
          <div className="grid grid-cols-[repeat(auto-fit,minmax(250px,1fr))] gap-2.5">
            {/* Element breakdown */}
            <section aria-label={t('Element breakdown')} className="min-w-0 rounded-xl border border-slate-200 bg-white">
              <div className="border-b border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {t('Element breakdown')}
              </div>
              <table className="w-full table-fixed text-xs">
                <thead>
                  <tr className="text-left text-[11px] text-slate-500">
                    <th scope="col" className="w-[34%] px-2.5 py-1 font-medium">{t('Element')}</th>
                    <th scope="col" className="w-[14%] px-1 py-1 text-right font-medium">{t('Atoms')}</th>
                    <th scope="col" className="w-[24%] px-1 py-1 text-right font-medium">{t('g/mol')}</th>
                    <th scope="col" className="w-[28%] px-2.5 py-1 text-right font-medium">{t('% mass')}</th>
                  </tr>
                </thead>
                <tbody>
                  {outcome.data.counts.map(({ element, count }) => {
                    const contribution = element.mass * count;
                    const pct = outcome.data.molarMass > 0 ? (contribution / outcome.data.molarMass) * 100 : 0;
                    return (
                      <tr key={element.symbol} className="border-t border-slate-100 align-top">
                        <th scope="row" className="px-2.5 py-1.5 text-left font-normal">
                          <div className="flex min-w-0 items-baseline gap-1.5">
                            <span className="font-bold text-slate-900">{element.symbol}</span>
                            <span className="truncate text-[11px] text-slate-500">{element.name}</span>
                          </div>
                          <div className="font-mono text-[11px] tabular-nums text-slate-500">
                            {formatAtomicMass(element)}
                          </div>
                        </th>
                        <td className="px-1 py-1.5 text-right font-mono tabular-nums text-slate-900">
                          {formatCount(count)}
                        </td>
                        <td className="px-1 py-1.5 text-right font-mono tabular-nums text-slate-900">
                          {decimal(contribution.toFixed(3))}
                        </td>
                        <td className="px-2.5 py-1.5 text-right">
                          <div className="font-mono tabular-nums font-semibold text-slate-900">{decimal(pct.toFixed(2))}%</div>
                          <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
                            <div className="ml-auto h-1 rounded-full bg-indigo-600" style={{ width: `${Math.min(100, pct)}%` }} />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t border-slate-200 bg-slate-50">
                    <th scope="row" colSpan={2} className="px-2.5 py-1.5 text-left text-[11px] font-semibold text-slate-600">
                      {t('Total')}
                    </th>
                    <td className="px-1 py-1.5 text-right font-mono font-semibold tabular-nums text-indigo-600">
                      {decimal(outcome.data.molarMass.toFixed(3))}
                    </td>
                    <td className="px-2.5 py-1.5 text-right font-mono tabular-nums text-slate-600">100%</td>
                  </tr>
                </tfoot>
              </table>
              {outcome.data.usesMassNumbers && (
                <p className="flex items-start gap-1.5 border-t border-slate-200 px-2.5 py-1.5 text-[11px] text-amber-700">
                  <Info aria-hidden="true" className="mt-px h-3.5 w-3.5 flex-shrink-0" />
                  {t('Bracketed values are mass numbers of long-lived isotopes (no standard atomic weight).')}
                </p>
              )}
            </section>

            {/* Converter */}
            <section aria-label={t('Mass, moles and particles converter')} className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
              <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <ArrowLeftRight aria-hidden="true" className="h-3.5 w-3.5" />
                {t('Mass ↔ moles ↔ particles')}
              </div>
              <div className="space-y-1.5">
                {convFields.map(({ field, label, unit, hint }) => {
                  const id = `${uid}-conv-${field}`;
                  return (
                    <div key={field} className="grid grid-cols-[72px_1fr] items-center gap-2">
                      <label htmlFor={id} className="text-xs font-medium text-slate-600">
                        {label}
                        {unit && <span className="text-slate-500"> ({unit})</span>}
                      </label>
                      <input
                        id={id}
                        inputMode="decimal"
                        value={fieldValue(field)}
                        placeholder={hint}
                        onChange={(e) => setConv({ field, raw: e.target.value })}
                        className={convInputClass}
                      />
                    </div>
                  );
                })}
              </div>
              {conversion && !conversion.valid && (
                <p className="mt-1.5 text-[11px] font-medium text-rose-700">
                  {t('Enter a non-negative number (e.g. 2.5, 3e22 or 6.022×10^23).')}
                </p>
              )}
              {conversion && conversion.valid && molarMass !== null && (
                <div className="mt-2 space-y-0.5 rounded-lg border border-slate-200 bg-white px-2 py-1.5 font-mono text-[11px] leading-relaxed tabular-nums text-slate-600">
                  <div>
                    n = m ÷ M = <SciNumber value={conversion.mass} /> g ÷ {decimal(molarMass.toFixed(3))}{' '}{t('g/mol =')}{' '}
                    <span className="font-semibold text-slate-900">
                      <SciNumber value={conversion.moles} />{' '}{t('mol')}
                    </span>
                  </div>
                  <div>
                    N = n × N<sub>A</sub> ={' '}
                    <span className="font-semibold text-slate-900">
                      <SciNumber value={conversion.particles} />
                    </span>{' '}
                    {t('particles')}
                  </div>
                </div>
              )}
              <p className="mt-1.5 text-[11px] text-slate-500">
                N<sub>A</sub> = 6.02214076 × 10<sup>23</sup>{' '}{t('mol')}<sup>−1</sup>{t('. Particles = molecules or formula units.')}
              </p>
            </section>
          </div>
        )}
      </div>
    </div>
  );
};
