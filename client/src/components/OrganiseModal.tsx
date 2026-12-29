import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, BarChart3, CalendarDays, Circle, LineChart, Loader2, Network, PieChart, Plus, Sparkles, Table2, X } from 'lucide-react';
import { getLang, t } from '../i18n';
import type { DiagramElement, DiagramLayout, DiagramSpec } from '@shared/types';
import { layoutDiagram } from '@shared/diagram/layout';
import { isOrganised, MOST_COLUMNS, MOST_ROWS, organise, tintWithout, plainForm, readInterval, readNumber, type LayoutName, type PlainForm } from '@shared/diagram/organise';
import { DiagramPreview, type DiagramDraft } from './DiagramModal';
import { said } from '../utils/said';

interface Props {
  /** Set when changing one already on the board. */
  initial?: DiagramElement;
  subject?: string;
  roomCode?: string;
  onSave: (draft: DiagramDraft) => void;
  onClose: () => void;
}

const KINDS: Array<{ id: LayoutName; name: string; icon: React.ReactNode }> = [
  { id: 'table', name: t('Table'), icon: <Table2 className="h-4 w-4" /> },
  { id: 'bar_chart', name: t('Bars'), icon: <BarChart3 className="h-4 w-4" /> },
  { id: 'line_chart', name: t('Lines'), icon: <LineChart className="h-4 w-4" /> },
  { id: 'pie_chart', name: t('Pie'), icon: <PieChart className="h-4 w-4" /> },
  { id: 'number_line', name: t('Number line'), icon: <ArrowLeftRight className="h-4 w-4" /> },
  { id: 'timeline', name: t('Timeline'), icon: <CalendarDays className="h-4 w-4" /> },
  { id: 'concept_map', name: t('Concept map'), icon: <Network className="h-4 w-4" /> },
  { id: 'venn', name: t('Sets (Venn)'), icon: <Circle className="h-4 w-4" /> },
];

/** What each window starts with: something that shows how it is filled in. */
const START: Record<LayoutName, () => PlainForm> = {
  table: () => ({ layout: 'table', title: '', columns: [t('Given'), t('Wanted')], rows: [['$m = 2\\,\\text{kg}$', '$a = ?$'], ['$F = 10\\,\\text{N}$', '$\\upsilon = ?$']] }),
  bar_chart: () => ({ layout: 'bar_chart', title: '', columns: ['', ''], rows: [['A', '12'], ['B', '18'], ['C', '7']] }),
  line_chart: () => ({ layout: 'line_chart', title: '', columns: ['', ''], rows: [['1', '4'], ['2', '9'], ['3', '6'], ['4', '12']] }),
  pie_chart: () => ({ layout: 'pie_chart', title: '', columns: ['', ''], rows: [['A', '50'], ['B', '30'], ['C', '20']], unit: '%' }),
  number_line: () => ({ layout: 'number_line', title: '', columns: [], rows: [['(-2, 3]', 'A'], ['5', '']] }),
  timeline: () => ({ layout: 'timeline', title: '', columns: [], rows: [['1821', t('The Revolution begins')], ['1830', t('Independence')], ['1864', t('New Constitution')]] }),
  concept_map: () => ({ layout: 'concept_map', title: t('Main idea'), columns: [], rows: [[t('Branch'), t('Detail'), ''], [t('Branch'), t('Detail'), '']] }),
  venn: () => ({ layout: 'venn', title: '', columns: [], rows: [['A', '2, 4, 6, 8'], ['B', '3, 6, 9']] }),
};

/** What the cells of a row mean, for the layouts without column names of their own. */
const HEADS: Partial<Record<LayoutName, string[]>> = {
  number_line: [t('Point or interval'), t('Name')],
  timeline: [t('When'), t('What happened')],
  concept_map: [t('Branch'), t('Detail'), t('Detail')],
  venn: [t('Set'), t('Elements, with commas')],
};

const widthOf = (f: PlainForm) => Math.max(HEADS[f.layout]?.length ?? 2, f.columns.length, ...f.rows.map((r) => r.length));
/** Every row as wide as the widest, so that each cell has a box to type in. */
const square = (f: PlainForm): PlainForm => {
  const w = Math.min(MOST_COLUMNS, widthOf(f));
  const fill = (r: string[]) => Array.from({ length: w }, (_, i) => r[i] ?? '');
  return { ...f, columns: HEADS[f.layout] ? [] : fill(f.columns), rows: f.rows.slice(0, MOST_ROWS).map(fill) };
};

/** One that is on the board, as its boxes are named here: the centre as the title, the interval before its name, decimal commas in Greek. */
const toEdit = (f: PlainForm, lang: 'el' | 'en'): PlainForm =>
  square({
    ...f,
    title: f.layout === 'concept_map' ? f.columns[0] || f.title : f.title,
    rows: f.rows.map((r) => {
      if (f.layout === 'number_line' && r.length === 2 && (readInterval(r[1]) || readNumber(r[1]) !== null)) return [r[1], r[0]];
      return lang === 'el' && f.layout.endsWith('_chart') ? [r[0], ...r.slice(1).map((c) => c.replace('.', ','))] : r;
    }),
  });

/** Tables, charts, number lines, timelines, concept maps and Venn diagrams, filled in like a small spreadsheet. */
export function OrganiseModal({ initial, subject, roomCode, onSave, onClose }: Props) {
  const lang = getLang() === 'el' ? 'el' : 'en';
  const [form, setForm] = useState<PlainForm>(() => (initial && isOrganised(initial.spec) ? toEdit(plainForm(initial.spec), lang) : square(START.table())));
  const [touched, setTouched] = useState(Boolean(initial));
  const [ask, setAsk] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const grid = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const drawn = useMemo<{ spec: DiagramSpec; layout: DiagramLayout } | null>(() => {
    const spec = organise({ ...form, rows: form.rows.filter((r) => r.some((c) => c.trim())) });
    return spec && { spec, layout: layoutDiagram(spec, { lang }) };
  }, [form, lang]);
  const scale = initial ? initial.width / Math.max(1, initial.layout.width) : drawn ? Math.min(1.2, 1100 / drawn.layout.width, 560 / drawn.layout.height) : 1;
  const draft: DiagramDraft | null = drawn && { ...drawn, style: initial?.style ?? 'clean', scale };

  const change = (next: Partial<PlainForm>) => {
    setTouched(true);
    setForm((f) => ({ ...f, ...next }));
  };
  const setCell = (r: number, c: number, value: string) =>
    r < 0 ? change({ columns: form.columns.map((x, i) => (i === c ? value : x)) }) : change({ rows: form.rows.map((row, i) => (i === r ? row.map((x, k) => (k === c ? value : x)) : row)) });
  const pickKind = (layout: LayoutName) => {
    if (layout === form.layout) return;
    // Rows typed by the teacher are kept; the sample ones make way for the new layout's own.
    setForm((f) => square(touched ? { ...f, layout } : START[layout]()));
    setNote(null);
  };
  const cols = widthOf(form);
  const addRow = () => form.rows.length < MOST_ROWS && change({ rows: [...form.rows, Array.from({ length: cols }, () => '')] });
  const addColumn = () => cols < MOST_COLUMNS && change({ columns: HEADS[form.layout] ? [] : [...form.columns, ''], rows: form.rows.map((r) => [...r, '']) });
  const dropColumn = (c: number) => change({ columns: form.columns.filter((_, i) => i !== c), rows: form.rows.map((r) => r.filter((_, i) => i !== c)), tint: tintWithout(form.tint, 'col', c) });
  const dropRow = (r: number) => change({ rows: form.rows.filter((_, i) => i !== r), tint: tintWithout(form.tint, 'row', r + (form.columns.some((c) => c.trim()) ? 1 : 0)) });

  /** Cells copied from a spreadsheet land in as many cells here. */
  const paste = (e: React.ClipboardEvent, r: number, c: number) => {
    const text = e.clipboardData.getData('text/plain');
    if (!/[\t\n]/.test(text.trim())) return;
    e.preventDefault();
    const cells = text.replace(/\r/g, '').replace(/\n+$/, '').split('\n').map((l) => l.split('\t').map((x) => x.trim()));
    const all = [...(HEADS[form.layout] ? [] : [form.columns]), ...form.rows].map((x) => [...x]);
    const top = HEADS[form.layout] ? r : r + 1;
    cells.forEach((line, i) => {
      if (top + i >= MOST_ROWS + 1) return;
      all[top + i] ??= [];
      line.forEach((v, k) => {
        if (c + k < MOST_COLUMNS) all[top + i][c + k] = v;
      });
    });
    const clean = all.map((x) => Array.from(x, (v) => v ?? ''));
    setTouched(true);
    setForm(square({ ...form, columns: HEADS[form.layout] ? [] : clean[0], rows: HEADS[form.layout] ? clean : clean.slice(1) }));
  };

  const move = (e: React.KeyboardEvent, r: number, c: number) => {
    const go = (row: number) => grid.current?.querySelector<HTMLInputElement>(`[data-cell="${row}-${c}"]`)?.focus();
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      if (r === form.rows.length - 1 && e.key === 'Enter') {
        addRow();
        window.setTimeout(() => go(r + 1), 0);
      } else go(r + 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      go(r - 1);
    }
  };

  const askLumina = async () => {
    const request = ask.trim();
    if (!request || busy) return;
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch('/api/ai/diagram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ request, subject, roomCode, previous: touched ? drawn?.spec : undefined }),
      });
      const data = (await res.json().catch(() => ({}))) as { spec?: DiagramSpec | null; reply?: string; error?: string };
      if (!res.ok) throw new Error(data.error || t('Lumina couldn’t fill it in.'));
      if (data.spec && isOrganised(data.spec)) {
        setForm(toEdit(plainForm(data.spec), lang));
        setTouched(true);
        setAsk('');
      } else setNote(data.reply || t('Lumina couldn’t fill it in.'));
    } catch (e) {
      setNote(said(e, t('Lumina couldn’t fill it in.')));
    } finally {
      setBusy(false);
    }
  };

  const box = 'h-9 w-full min-w-[88px] rounded-md border border-slate-200 bg-white px-2 text-sm text-slate-900 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100';
  const heads = HEADS[form.layout];
  const isChart = form.layout.endsWith('_chart');

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-sm" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('Table or chart')}
        className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-modal"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-3">
          <Table2 className="h-4 w-4 text-indigo-600" />
          <h2 className="text-sm font-bold text-slate-900">{t('Table or chart')}</h2>
          <button type="button" onClick={onClose} aria-label={t('Close')} className="ml-auto rounded-lg p-1.5 text-slate-500 hover:bg-slate-100">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 overflow-y-auto px-5 py-4">
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={t('Kind')}>
            {KINDS.map((k) => (
              <button
                key={k.id}
                type="button"
                role="radio"
                aria-checked={form.layout === k.id}
                data-testid={`kind-${k.id}`}
                onClick={() => pickKind(k.id)}
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold ${form.layout === k.id ? 'border-indigo-300 bg-indigo-50 text-indigo-700' : 'border-slate-200 text-slate-700 hover:bg-slate-50'}`}
              >
                {k.icon}
                {k.name}
              </button>
            ))}
          </div>

          <div className="flex gap-2">
            <input
              value={ask}
              onChange={(e) => setAsk(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void askLumina();
                }
              }}
              placeholder={touched ? t('Ask Lumina to change it: “add a row for photosynthesis”') : t('Or ask Lumina: “compare mitosis and meiosis”')}
              aria-label={t('Ask Lumina to fill it in')}
              className="h-9 flex-1 rounded-lg border border-slate-200 px-3 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
            />
            <button
              type="button"
              onClick={() => void askLumina()}
              disabled={!ask.trim() || busy}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-50 px-3 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              {touched ? t('Change it') : t('Fill it in')}
            </button>
          </div>
          {note && (
            <p role="status" className="text-xs text-amber-700">
              {note}
            </p>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="min-w-0 space-y-2">
              <div className="flex gap-2">
                <input
                  value={form.title ?? ''}
                  onChange={(e) => change({ title: e.target.value })}
                  placeholder={form.layout === 'concept_map' ? t('The idea in the middle') : t('Title (optional)')}
                  aria-label={form.layout === 'concept_map' ? t('The idea in the middle') : t('Title (optional)')}
                  className={`${box} font-semibold`}
                />
                {isChart && (
                  <input
                    value={form.unit ?? ''}
                    onChange={(e) => change({ unit: e.target.value })}
                    placeholder={t('Unit')}
                    aria-label={t('Unit')}
                    className={`${box} max-w-[90px]`}
                  />
                )}
              </div>
              <div ref={grid} className="overflow-x-auto rounded-xl border border-slate-200 bg-slate-50 p-2">
                <table className="w-full border-separate border-spacing-1">
                  <thead>
                    <tr>
                      {Array.from({ length: cols }, (_, c) => (
                        <th key={c} className="p-0 text-left align-bottom">
                          {heads ? (
                            <span className="px-1 text-[11px] font-semibold text-slate-600">{heads[c] ?? heads[heads.length - 1]}</span>
                          ) : (
                            <span className="relative block">
                              <input
                                data-cell={`-1-${c}`}
                                value={form.columns[c] ?? ''}
                                onChange={(e) => setCell(-1, c, e.target.value)}
                                onPaste={(e) => paste(e, -1, c)}
                                onKeyDown={(e) => move(e, -1, c)}
                                placeholder={isChart ? (c ? t('Series {n}', { n: c }) : t('Label')) : t('Column {n}', { n: c + 1 })}
                                aria-label={t('Name of column {n}', { n: c + 1 })}
                                className={`${box} bg-indigo-50 pr-6 font-semibold`}
                              />
                              {cols > 2 && (
                                <button type="button" onClick={() => dropColumn(c)} aria-label={t('Remove column {n}', { n: c + 1 })} className="absolute right-1 top-2 rounded p-0.5 text-slate-500 hover:bg-white">
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </span>
                          )}
                        </th>
                      ))}
                      <th className="w-7" />
                    </tr>
                  </thead>
                  <tbody>
                    {form.rows.map((row, r) => (
                      <tr key={r}>
                        {Array.from({ length: cols }, (_, c) => (
                          <td key={c} className="p-0">
                            <input
                              data-cell={`${r}-${c}`}
                              value={row[c] ?? ''}
                              onChange={(e) => setCell(r, c, e.target.value)}
                              onPaste={(e) => paste(e, r, c)}
                              onKeyDown={(e) => move(e, r, c)}
                              aria-label={t('Row {r}, column {c}', { r: r + 1, c: c + 1 })}
                              className={box}
                            />
                          </td>
                        ))}
                        <td className="w-7 p-0 text-center">
                          {form.rows.length > 1 && (
                            <button type="button" onClick={() => dropRow(r)} aria-label={t('Remove row {n}', { n: r + 1 })} className="rounded p-1 text-slate-500 hover:bg-white">
                              <X className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="mt-1 flex gap-1.5 px-1">
                  <button type="button" onClick={addRow} disabled={form.rows.length >= MOST_ROWS} className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-semibold text-indigo-700 hover:bg-white disabled:opacity-40">
                    <Plus className="h-3.5 w-3.5" />
                    {t('Row')}
                  </button>
                  {(!heads || form.layout === 'concept_map') && (
                    <button type="button" onClick={addColumn} disabled={cols >= MOST_COLUMNS} className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-semibold text-indigo-700 hover:bg-white disabled:opacity-40">
                      <Plus className="h-3.5 w-3.5" />
                      {t('Column')}
                    </button>
                  )}
                </div>
              </div>
              <p className="text-xs text-slate-500">
                {form.layout === 'number_line'
                  ? t('A point like 3 or −1/2, or an interval like (−2, 3] or x > 2.')
                  : t('Enter goes down a row. Cells can be pasted from Excel. Formulas go between $ signs.')}
              </p>
            </div>
            <div aria-label={t('Preview')} className="flex min-h-[240px] items-center justify-center overflow-hidden rounded-xl border border-indigo-100 bg-white p-3">
              {draft ? <DiagramPreview draft={draft} /> : <span className="text-sm text-slate-500">{isChart ? t('A chart needs a number next to every label.') : t('Fill in a row to see it here.')}</span>}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-3">
          <button type="button" onClick={onClose} className="h-9 rounded-lg px-3 text-sm font-semibold text-slate-600 hover:bg-slate-100">
            {t('Cancel')}
          </button>
          <button
            type="button"
            onClick={() => draft && onSave(draft)}
            disabled={!draft}
            className="h-9 rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {initial ? t('Update') : t('Add to board')}
          </button>
        </div>
      </div>
    </div>
  );
}
