import React, { useId, useMemo, useState } from 'react';
import { CircleAlert, Dna } from 'lucide-react';
import { t as tr, tn, decimal } from '../../i18n';

type Mode = 'mono' | 'di';

interface Trait {
  dominant: string;
  recessive: string;
}

interface Preset {
  label: string;
  mode: Mode;
  p1: string;
  p2: string;
}

const PRESETS: Preset[] = [
  { label: tr('Aa × Aa'), mode: 'mono', p1: 'Aa', p2: 'Aa' },
  { label: tr('AA × aa'), mode: 'mono', p1: 'AA', p2: 'aa' },
  { label: tr('Aa × aa (test cross)'), mode: 'mono', p1: 'Aa', p2: 'aa' },
  { label: tr('AaBb × AaBb'), mode: 'di', p1: 'AaBb', p2: 'AaBb' },
];

const DEFAULT_TRAITS: Trait[] = [
  { dominant: tr('Tall'), recessive: tr('Short') },
  { dominant: tr('Yellow'), recessive: tr('Green') },
];

/** Phenotype colour classes: 0 = all dominant … 3 = all recessive. */
const PHENO_TONES = [
  { cell: 'bg-indigo-50 border-indigo-200 text-indigo-900', dot: 'bg-indigo-600' },
  { cell: 'bg-emerald-50 border-emerald-200 text-emerald-900', dot: 'bg-emerald-700' },
  { cell: 'bg-amber-50 border-amber-200 text-amber-900', dot: 'bg-amber-600' },
  { cell: 'bg-rose-50 border-rose-200 text-rose-900', dot: 'bg-rose-600' },
];

/** One gene: [allele, allele], e.g. ['A', 'a']. */
type GenePair = [string, string];

type ParseResult = { ok: true; genes: GenePair[] } | { ok: false; error: string };

/** Αα typed on a Greek keyboard: the letters that look Latin become Latin, so that they never mix with a real A. */
const GREEK = 'ΑΒΕΖΗΙΚΜΝΟΡΤΥΧαβεζηικμνορτυχ', LATIN = 'ABEZHIKMNOPTYXabezhikmnoptyx';
const latin = (s: string) => s.replace(/[Α-Ωα-ω]/g, (c) => LATIN[GREEK.indexOf(c)] ?? c);

const isUpper = (ch: string) => ch !== ch.toLowerCase();

function parseGenotype(raw: string, mode: Mode, who: string): ParseResult {
  const s = latin(raw.replace(/\s+/g, ''));
  const expected = mode === 'mono' ? 2 : 4;
  if (!s) return { ok: false, error: tr('{who}: enter a genotype, e.g. {example}.', { who, example: mode === 'mono' ? 'Aa' : 'AaBb' }) };
  if (!/^[A-Za-z]+$/.test(s)) return { ok: false, error: tr('{who}: use letters only (e.g. {example}).', { who, example: mode === 'mono' ? 'Aa' : 'AaBb' }) };
  if (s.length !== expected) {
    return {
      ok: false,
      error:
        mode === 'mono'
          ? tr('{who}: a monohybrid genotype has 2 letters for one gene (e.g. Aa), not {count}.', { who, count: s.length })
          : tr('{who}: a dihybrid genotype has 4 letters for two genes (e.g. AaBb), not {count}.', { who, count: s.length }),
    };
  }
  const genes: GenePair[] = [];
  for (let k = 0; k < s.length; k += 2) {
    const a = s[k];
    const b = s[k + 1];
    if (a.toLowerCase() !== b.toLowerCase()) {
      return {
        ok: false,
        error: tr('{who}: “{pair}” mixes two genes — both alleles of one gene use the same letter (e.g. Aa).', { who, pair: `${a}${b}` }),
      };
    }
    genes.push([a, b]);
  }
  if (genes.length === 2 && genes[0][0].toLowerCase() === genes[1][0].toLowerCase()) {
    return { ok: false, error: tr('{who}: the two genes need different letters (e.g. AaBb).', { who }) };
  }
  return { ok: true, genes };
}

/** Dominant (uppercase) allele first: "aA" -> "Aa". */
function normalisePair(a: string, b: string): string {
  if (!isUpper(a) && isUpper(b)) return b + a;
  return a + b;
}

function gametesOf(genes: GenePair[]): string[][] {
  if (genes.length === 1) return [[genes[0][0]], [genes[0][1]]];
  const out: string[][] = [];
  for (const x of genes[0]) for (const y of genes[1]) out.push([x, y]);
  return out;
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

function formatPct(count: number, total: number): string {
  const v = (count / total) * 100;
  return `${Number.isInteger(v) ? v : decimal(v.toFixed(2).replace(/0+$/, '').replace(/\.$/, ''))}%`;
}

function reducedFraction(count: number, total: number): string {
  const g = gcd(count, total);
  return `${count / g}/${total / g}`;
}

interface Offspring {
  genotype: string;
  phenoIndex: number; // 0..3 (colour / class index)
  geneRanks: number[]; // per gene: 0 homozygous dominant, 1 heterozygous, 2 homozygous recessive
}

export const PunnettSquareWidget: React.FC = () => {
  const uid = useId();
  const [mode, setMode] = useState<Mode>('mono');
  const [p1, setP1] = useState('Aa');
  const [p2, setP2] = useState('Aa');
  const [traits, setTraits] = useState<Trait[]>(DEFAULT_TRAITS);

  const switchMode = (next: Mode) => {
    if (next === mode) return;
    setMode(next);
    const g = next === 'mono' ? 'Aa' : 'AaBb';
    setP1(g);
    setP2(g);
  };

  const applyPreset = (idx: number) => {
    const p = PRESETS[idx];
    if (!p) return;
    setMode(p.mode);
    setP1(p.p1);
    setP2(p.p2);
  };

  const activePreset = PRESETS.findIndex((p) => p.mode === mode && p.p1 === p1.trim() && p.p2 === p2.trim());

  const parsed1 = useMemo(() => parseGenotype(p1, mode, tr('Parent 1')), [p1, mode]);
  const parsed2 = useMemo(() => parseGenotype(p2, mode, tr('Parent 2')), [p2, mode]);

  const cross = useMemo(() => {
    if (!parsed1.ok || !parsed2.ok) return null;
    const letters1 = parsed1.genes.map((g) => g[0].toLowerCase());
    // Re-order parent 2 genes to match parent 1 (allows "BbAa" against "AaBb").
    const genes2: GenePair[] = [];
    for (const letter of letters1) {
      const match = parsed2.genes.find((g) => g[0].toLowerCase() === letter);
      if (!match) return { ok: false as const, error: tn(letters1.length, 'Both parents must use the same gene letter ({letters}).', 'Both parents must use the same gene letters ({letters}).', { letters: letters1.map((l) => l.toUpperCase()).join(', ') }) };
      genes2.push(match);
    }
    const gametes1 = gametesOf(parsed1.genes);
    const gametes2 = gametesOf(genes2);
    const geneCount = parsed1.genes.length;

    const grid: Offspring[][] = gametes2.map((row) =>
      gametes1.map((col) => {
        let genotype = '';
        const dominant: boolean[] = [];
        const geneRanks: number[] = [];
        for (let k = 0; k < geneCount; k += 1) {
          const pair = normalisePair(col[k], row[k]);
          genotype += pair;
          const upCount = (isUpper(pair[0]) ? 1 : 0) + (isUpper(pair[1]) ? 1 : 0);
          dominant.push(upCount > 0);
          geneRanks.push(2 - upCount);
        }
        const phenoIndex =
          geneCount === 1 ? (dominant[0] ? 0 : 3) : (dominant[0] ? 0 : 2) + (dominant[1] ? 0 : 1);
        return { genotype, phenoIndex, geneRanks };
      })
    );

    const total = gametes1.length * gametes2.length;
    const genoMap = new Map<string, { count: number; o: Offspring }>();
    const phenoCounts = new Map<number, number>();
    for (const row of grid) {
      for (const o of row) {
        const g = genoMap.get(o.genotype);
        if (g) g.count += 1;
        else genoMap.set(o.genotype, { count: 1, o });
        phenoCounts.set(o.phenoIndex, (phenoCounts.get(o.phenoIndex) ?? 0) + 1);
      }
    }
    const genotypes = Array.from(genoMap.values()).sort((a, b) => {
      for (let k = 0; k < geneCount; k += 1) {
        const d = a.o.geneRanks[k] - b.o.geneRanks[k];
        if (d !== 0) return d;
      }
      return a.o.genotype.localeCompare(b.o.genotype);
    });
    const phenotypes = Array.from(phenoCounts.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([phenoIndex, count]) => ({ phenoIndex, count }));

    const ratio = (counts: number[]) => {
      const g = counts.reduce((acc, c) => gcd(acc, c), 0) || 1;
      return counts.map((c) => c / g).join(' : ');
    };

    return {
      ok: true as const,
      letters: letters1,
      gametes1,
      gametes2,
      grid,
      total,
      genotypes,
      phenotypes,
      genoRatio: ratio(genotypes.map((g) => g.count)),
      phenoRatio: ratio(phenotypes.map((p) => p.count)),
    };
  }, [parsed1, parsed2]);

  const geneLetters = useMemo(() => {
    if (cross && cross.ok) return cross.letters.map((l) => l.toUpperCase());
    if (parsed1.ok) return parsed1.genes.map((g) => g[0].toUpperCase());
    return mode === 'mono' ? ['A'] : ['A', 'B'];
  }, [cross, parsed1, mode]);

  const traitName = (gene: number, dominant: boolean) => {
    const t = traits[gene] ?? DEFAULT_TRAITS[gene];
    const name = (dominant ? t.dominant : t.recessive).trim();
    return name || (dominant ? tr('Dominant {letter}', { letter: geneLetters[gene] ?? '' }).trim() : tr('Recessive {letter}', { letter: (geneLetters[gene] ?? '').toLowerCase() }).trim());
  };

  const phenotypeLabel = (phenoIndex: number): string => {
    if (mode === 'mono') return traitName(0, phenoIndex === 0);
    const d1 = phenoIndex === 0 || phenoIndex === 1;
    const d2 = phenoIndex === 0 || phenoIndex === 2;
    return `${traitName(0, d1)}, ${traitName(1, d2)}`;
  };

  const updateTrait = (gene: number, key: keyof Trait, value: string) => {
    setTraits((prev) => prev.map((t, i) => (i === gene ? { ...t, [key]: value } : t)));
  };

  const errorMessage = !parsed1.ok ? parsed1.error : !parsed2.ok ? parsed2.error : cross && !cross.ok ? cross.error : null;
  const result = cross && cross.ok ? cross : null;

  const inputClass = (invalid: boolean) =>
    `h-8 w-full min-w-0 rounded-lg border bg-white px-2.5 font-mono text-xs text-slate-900 placeholder:font-sans placeholder:text-slate-500 focus:outline-none focus:ring-2 ${
      invalid
        ? 'border-rose-400 focus:border-rose-600 focus:ring-rose-600/20'
        : 'border-slate-300 focus:border-indigo-600 focus:ring-indigo-600/20'
    }`;

  const textInputClass =
    'h-8 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 placeholder:text-slate-500 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20';

  const errorId = `${uid}-error`;

  return (
    <div className="flex h-full flex-col gap-2.5 bg-white p-3 text-slate-900">
      {/* Mode + presets */}
      <div className="flex flex-shrink-0 flex-wrap items-center gap-2">
        <div role="group" aria-label={tr('Cross type')} className="inline-flex h-8 flex-shrink-0 rounded-lg border border-slate-300 bg-slate-50 p-0.5">
          {(['mono', 'di'] as Mode[]).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => switchMode(m)}
              className={`rounded-md px-2.5 text-xs font-semibold transition-colors ${
                mode === m ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-white hover:text-slate-900'
              }`}
            >
              {m === 'mono' ? tr('Monohybrid') : tr('Dihybrid')}
            </button>
          ))}
        </div>
        <select
          aria-label={tr('Cross preset')}
          value={activePreset >= 0 ? String(activePreset) : ''}
          onChange={(e) => applyPreset(Number(e.target.value))}
          className="h-8 min-w-[9rem] flex-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 outline-none focus:border-indigo-600"
        >
          <option value="" disabled>
            {tr('Preset cross…')}
          </option>
          {PRESETS.map((p, idx) => (
            <option key={p.label} value={idx}>
              {tr('Preset:')}{' '}{p.label}
            </option>
          ))}
        </select>
      </div>

      {/* Parent genotypes */}
      <div className="grid flex-shrink-0 grid-cols-[1fr_auto_1fr] items-end gap-2">
        <div className="min-w-0">
          <label htmlFor={`${uid}-p1`} className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            {tr('Parent 1')}
          </label>
          <input
            id={`${uid}-p1`}
            value={p1}
            onChange={(e) => setP1(e.target.value)}
            maxLength={8}
            spellCheck={false}
            autoComplete="off"
            autoCapitalize="off"
            placeholder={mode === 'mono' ? tr('e.g. Aa') : tr('e.g. AaBb')}
            aria-invalid={!parsed1.ok}
            aria-describedby={errorMessage ? errorId : undefined}
            className={inputClass(!parsed1.ok)}
          />
        </div>
        <span aria-hidden="true" className="pb-1.5 text-sm font-semibold text-slate-500">
          ×
        </span>
        <div className="min-w-0">
          <label htmlFor={`${uid}-p2`} className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            {tr('Parent 2')}
          </label>
          <input
            id={`${uid}-p2`}
            value={p2}
            onChange={(e) => setP2(e.target.value)}
            maxLength={8}
            spellCheck={false}
            autoComplete="off"
            autoCapitalize="off"
            placeholder={mode === 'mono' ? tr('e.g. aa') : tr('e.g. AaBb')}
            aria-invalid={!parsed2.ok}
            aria-describedby={errorMessage ? errorId : undefined}
            className={inputClass(!parsed2.ok)}
          />
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto pr-0.5 custom-scrollbar">
        {errorMessage && (
          <div
            id={errorId}
            role="alert"
            className="mb-2.5 flex items-start gap-1.5 rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-xs font-medium text-rose-700"
          >
            <CircleAlert aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <div className="grid grid-cols-[repeat(auto-fit,minmax(250px,1fr))] items-start gap-2.5">
          {result && (
            <section aria-label={tr('Punnett square')} className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  {mode === 'mono' ? '2 × 2' : '4 × 4'}{' '}{tr('Punnett square')}
                </span>
                <span className="font-mono text-[11px] tabular-nums text-slate-600">
                  {result.total}{' '}{tr('boxes')}
                </span>
              </div>
              <table className="w-full table-fixed border-separate border-spacing-1 text-center">
                <caption className="sr-only">
                  {tr('Offspring of')}{' '}{p1.trim()} × {p2.trim()}{tr('. Columns are parent 1 gametes, rows are parent 2 gametes.')}
                </caption>
                <thead>
                  <tr>
                    <th scope="col" className="w-10 p-0 align-bottom">
                      <span className="block text-[10px] font-medium leading-tight text-slate-500">
                        <span className="block">P1 →</span>
                        <span className="block">P2 ↓</span>
                      </span>
                    </th>
                    {result.gametes1.map((g, i) => (
                      <th
                        key={i}
                        scope="col"
                        className="rounded-md bg-white py-1 font-mono text-xs font-bold text-indigo-700 ring-1 ring-slate-200"
                      >
                        {g.join('')}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {result.grid.map((row, r) => (
                    <tr key={r}>
                      <th
                        scope="row"
                        className="rounded-md bg-white font-mono text-xs font-bold text-emerald-700 ring-1 ring-slate-200"
                      >
                        {result.gametes2[r].join('')}
                      </th>
                      {row.map((o, c) => {
                        const tone = PHENO_TONES[o.phenoIndex];
                        const label = phenotypeLabel(o.phenoIndex);
                        return (
                          <td
                            key={c}
                            title={`${o.genotype} — ${label}`}
                            className={`rounded-md border ${mode === 'mono' ? 'h-12' : 'h-9'} px-0.5 ${tone.cell}`}
                          >
                            <span className="block font-mono text-xs font-bold tracking-wide">{o.genotype}</span>
                            {mode === 'mono' ? (
                              <span className="block truncate text-[11px] font-medium">{label}</span>
                            ) : (
                              <span className="sr-only">{label}</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {result && (
            <div className="min-w-0 space-y-2.5">
              {/* Genotype ratio */}
              <section aria-label={tr('Genotype ratio')} className="rounded-xl border border-slate-200 bg-white">
                <div className="flex flex-wrap items-baseline justify-between gap-x-2 border-b border-slate-200 px-2.5 py-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{tr('Genotype ratio')}</span>
                  <span className="font-mono text-xs font-semibold tabular-nums text-indigo-600">{result.genoRatio}</span>
                </div>
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-[11px] text-slate-500">
                      <th scope="col" className="px-2.5 py-1 font-medium">{tr('Genotype')}</th>
                      <th scope="col" className="px-1 py-1 text-right font-medium">{tr('Ratio')}</th>
                      <th scope="col" className="px-1 py-1 text-right font-medium">{tr('Fraction')}</th>
                      <th scope="col" className="px-2.5 py-1 text-right font-medium">%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(() => {
                      const g = result.genotypes.reduce((acc, x) => gcd(acc, x.count), 0) || 1;
                      return result.genotypes.map(({ count, o }) => (
                        <tr key={o.genotype} className="border-t border-slate-100">
                          <th scope="row" className="px-2.5 py-1 text-left font-normal">
                            <span className="inline-flex items-center gap-1.5">
                              <span aria-hidden="true" className={`h-2 w-2 flex-shrink-0 rounded-full ${PHENO_TONES[o.phenoIndex].dot}`} />
                              <span className="font-mono font-semibold text-slate-900">{o.genotype}</span>
                            </span>
                          </th>
                          <td className="px-1 py-1 text-right font-mono tabular-nums text-slate-900">{count / g}</td>
                          <td className="px-1 py-1 text-right font-mono tabular-nums text-slate-600">
                            {reducedFraction(count, result.total)}
                          </td>
                          <td className="px-2.5 py-1 text-right font-mono tabular-nums text-slate-900">
                            {formatPct(count, result.total)}
                          </td>
                        </tr>
                      ));
                    })()}
                  </tbody>
                </table>
              </section>

              {/* Phenotype ratio */}
              <section aria-label={tr('Phenotype ratio')} className="rounded-xl border border-slate-200 bg-white">
                <div className="flex flex-wrap items-baseline justify-between gap-x-2 border-b border-slate-200 px-2.5 py-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{tr('Phenotype ratio')}</span>
                  <span className="font-mono text-xs font-semibold tabular-nums text-emerald-700">{result.phenoRatio}</span>
                </div>
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-[11px] text-slate-500">
                      <th scope="col" className="px-2.5 py-1 font-medium">{tr('Phenotype')}</th>
                      <th scope="col" className="px-1 py-1 text-right font-medium">{tr('Ratio')}</th>
                      <th scope="col" className="px-1 py-1 text-right font-medium">{tr('Fraction')}</th>
                      <th scope="col" className="px-2.5 py-1 text-right font-medium">%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(() => {
                      const g = result.phenotypes.reduce((acc, x) => gcd(acc, x.count), 0) || 1;
                      return result.phenotypes.map(({ phenoIndex, count }) => (
                        <tr key={phenoIndex} className="border-t border-slate-100">
                          <th scope="row" className="px-2.5 py-1 text-left font-normal">
                            <span className="inline-flex min-w-0 items-center gap-1.5">
                              <span
                                aria-hidden="true"
                                className={`h-3 w-3 flex-shrink-0 rounded border ${PHENO_TONES[phenoIndex].cell}`}
                              />
                              <span className="font-medium text-slate-900">{phenotypeLabel(phenoIndex)}</span>
                            </span>
                          </th>
                          <td className="px-1 py-1 text-right font-mono tabular-nums text-slate-900">{count / g}</td>
                          <td className="px-1 py-1 text-right font-mono tabular-nums text-slate-600">
                            {reducedFraction(count, result.total)}
                          </td>
                          <td className="px-2.5 py-1 text-right font-mono tabular-nums text-slate-900">
                            {formatPct(count, result.total)}
                          </td>
                        </tr>
                      ));
                    })()}
                  </tbody>
                </table>
              </section>
            </div>
          )}

          {/* Trait legend */}
          <section aria-label={tr('Trait legend')} className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <Dna aria-hidden="true" className="h-3.5 w-3.5" />
              {tr('Trait legend')}
            </div>
            <div className="space-y-1.5">
              {geneLetters.map((letter, gene) => (
                <div key={gene} className="grid grid-cols-[28px_1fr_1fr] items-center gap-1.5">
                  <span
                    className="flex h-8 items-center justify-center rounded-lg border border-slate-200 bg-white font-mono text-xs font-bold text-slate-900"
                    title={tr('Gene {letter}', { letter })}
                  >
                    {letter}
                  </span>
                  <input
                    value={traits[gene]?.dominant ?? ''}
                    onChange={(e) => updateTrait(gene, 'dominant', e.target.value)}
                    aria-label={tr('Dominant phenotype for gene {letter} ({letter2}_)', { letter, letter2: letter })}
                    placeholder={tr('Dominant ({letter}_)', { letter })}
                    maxLength={24}
                    className={textInputClass}
                  />
                  <input
                    value={traits[gene]?.recessive ?? ''}
                    onChange={(e) => updateTrait(gene, 'recessive', e.target.value)}
                    aria-label={tr('Recessive phenotype for gene {letter} ({v}{v2})', { letter, v: letter.toLowerCase(), v2: letter.toLowerCase() })}
                    placeholder={tr('Recessive ({v}{v2})', { v: letter.toLowerCase(), v2: letter.toLowerCase() })}
                    maxLength={24}
                    className={textInputClass}
                  />
                </div>
              ))}
            </div>
            <p className="mt-1.5 text-[11px] text-slate-500">
              {tr('Uppercase = dominant allele. Assumes complete dominance and independent assortment.')}
            </p>
          </section>
        </div>
      </div>
    </div>
  );
};
