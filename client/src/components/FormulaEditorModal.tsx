import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Sigma, Sparkles, X } from 'lucide-react';
import { getLang, t } from '../i18n';
import { latexError, latexToHtml } from '../utils/latex';
import { plainToLatex } from '@shared/mathText';

export interface FormulaDraft {
  latex: string;
  label: string;
  fontSize: number;
}

interface Props {
  /** Set when editing a formula already on the board. */
  initial?: FormulaDraft;
  subject?: string;
  roomCode?: string;
  onSave: (draft: FormulaDraft) => void;
  onClose: () => void;
}

type Item = { show: string; insert: string; title?: string };

const SIZES: Array<{ label: string; value: number }> = [
  { label: 'S', value: 24 },
  { label: 'M', value: 32 },
  { label: 'L', value: 44 },
];

/** Buttons that insert LaTeX at the cursor; the cursor lands in the first empty {}. */
function palette(greek: boolean): Array<{ name: string; items: Item[] }> {
  return [
    {
      name: t('Basics'),
      items: [
        { show: '\\frac{a}{b}', insert: '\\frac{}{}', title: t('Fraction') },
        { show: '\\sqrt{x}', insert: '\\sqrt{}', title: t('Square root') },
        { show: '\\sqrt[n]{x}', insert: '\\sqrt[]{}', title: t('nth root') },
        { show: 'x^{2}', insert: '^{}', title: t('Power') },
        { show: 'x_{0}', insert: '_{}', title: t('Index') },
        { show: '\\cdot', insert: '\\cdot ' },
        { show: '\\times', insert: '\\times ' },
        { show: '\\pm', insert: '\\pm ' },
        { show: '\\ne', insert: '\\ne ' },
        { show: '\\le', insert: '\\le ' },
        { show: '\\ge', insert: '\\ge ' },
        { show: '\\approx', insert: '\\approx ' },
        { show: '\\to', insert: '\\to ' },
        { show: '\\infty', insert: '\\infty ' },
        { show: '|x|', insert: '\\left|  \\right|', title: t('Absolute value') },
        { show: '(\\,)', insert: '\\left(  \\right)', title: t('Brackets that grow') },
      ],
    },
    {
      name: t('Greek letters'),
      items: ['α', 'β', 'γ', 'δ', 'Δ', 'ε', 'θ', 'λ', 'μ', 'π', 'ρ', 'σ', 'Σ', 'τ', 'υ', 'φ', 'ω', 'Ω'].map((g) => ({
        show: g,
        insert: g,
      })),
    },
    {
      name: t('Functions'),
      items: [
        ...(greek
          ? ['ημ', 'συν', 'εφ', 'σφ'].map((f) => ({ show: `\\operatorname{${f}}x`, insert: `\\${f} ` }))
          : ['sin', 'cos', 'tan', 'cot'].map((f) => ({ show: `\\${f} x`, insert: `\\${f} ` }))),
        { show: '\\log', insert: '\\log ' },
        { show: '\\ln', insert: '\\ln ' },
        { show: 'e^{x}', insert: 'e^{}' },
        { show: '\\lim_{x\\to a}', insert: '\\lim_{x \\to } ' },
        { show: '\\sum_{i=1}^{n}', insert: '\\sum_{i=1}^{n} ' },
        { show: '\\int_a^b', insert: '\\int_{}^{} \\, dx' },
        { show: "f'(x)", insert: "f'(x)" },
        { show: '\\vec{v}', insert: '\\vec{}', title: t('Vector') },
        { show: '\\overline{AB}', insert: '\\overline{}', title: t('Segment') },
        { show: '\\widehat{ABC}', insert: '\\widehat{}', title: t('Angle') },
        { show: '30^{\\circ}', insert: '^{\\circ}', title: t('Degrees') },
        { show: '\\text{m/s}', insert: '\\,\\text{}', title: t('Unit or words') },
      ],
    },
  ];
}

function templates(greek: boolean): Array<{ name: string; latex: string }> {
  return greek
    ? [
        { name: t('Uniform motion'), latex: 'x = υ\\cdot t' },
        { name: t('Constant acceleration'), latex: '\\begin{aligned} υ &= υ_0 + α t \\\\ x &= υ_0 t + \\tfrac{1}{2} α t^2 \\end{aligned}' },
        { name: t('Newton’s second law'), latex: '\\Sigma \\vec{F} = m\\vec{α}' },
        { name: t('Kinetic energy'), latex: 'K = \\tfrac{1}{2} m υ^2' },
        { name: t('Momentum'), latex: '\\vec{p} = m\\vec{υ}' },
        { name: t('Range of a horizontal launch'), latex: 'R = υ_0\\sqrt{\\frac{2h}{g}}' },
        { name: t('Coulomb’s law'), latex: 'F = k\\frac{|q_1 q_2|}{r^2}' },
        { name: t('Ohm’s law'), latex: 'I = \\frac{V}{R}' },
        { name: t('Quadratic formula'), latex: 'x_{1,2} = \\frac{-β \\pm \\sqrt{Δ}}{2α}, \\quad Δ = β^2 - 4αγ' },
        { name: t('Pythagorean theorem'), latex: 'α^2 = β^2 + γ^2' },
        { name: t('Trigonometric identity'), latex: '\\ημ^2 x + \\συν^2 x = 1' },
        { name: t('Derivative'), latex: "f'(x) = \\lim_{h \\to 0}\\frac{f(x+h) - f(x)}{h}" },
      ]
    : [
        { name: t('Uniform motion'), latex: 'x = v\\cdot t' },
        { name: t('Constant acceleration'), latex: '\\begin{aligned} v &= v_0 + a t \\\\ x &= v_0 t + \\tfrac{1}{2} a t^2 \\end{aligned}' },
        { name: t('Newton’s second law'), latex: '\\Sigma \\vec{F} = m\\vec{a}' },
        { name: t('Kinetic energy'), latex: 'E_k = \\tfrac{1}{2} m v^2' },
        { name: t('Momentum'), latex: '\\vec{p} = m\\vec{v}' },
        { name: t('Range of a horizontal launch'), latex: 'R = v_0\\sqrt{\\frac{2h}{g}}' },
        { name: t('Coulomb’s law'), latex: 'F = k\\frac{|q_1 q_2|}{r^2}' },
        { name: t('Ohm’s law'), latex: 'I = \\frac{V}{R}' },
        { name: t('Quadratic formula'), latex: 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}' },
        { name: t('Pythagorean theorem'), latex: 'a^2 + b^2 = c^2' },
        { name: t('Trigonometric identity'), latex: '\\sin^2 x + \\cos^2 x = 1' },
        { name: t('Derivative'), latex: "f'(x) = \\lim_{h \\to 0}\\frac{f(x+h) - f(x)}{h}" },
      ];
}

export const FormulaEditorModal: React.FC<Props> = ({ initial, subject, roomCode, onSave, onClose }) => {
  const greek = getLang() === 'el';
  const [latex, setLatex] = useState(initial?.latex ?? '');
  const [label, setLabel] = useState(initial?.label ?? '');
  const [fontSize, setFontSize] = useState(initial?.fontSize ?? 32);
  const [tab, setTab] = useState(0);
  const [describe, setDescribe] = useState('');
  const [busy, setBusy] = useState(false);
  const [aiNote, setAiNote] = useState<string | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  /** Caret position to restore after a palette insert re-renders the textarea. */
  const pendingCaret = useRef<number | null>(null);
  const groups = useMemo(() => palette(greek), [greek]);
  const tpl = useMemo(() => templates(greek), [greek]);
  // Loosely typed math ("t = sqrt(2h/g)") is turned into LaTeX for the preview and on save.
  const finalLatex = useMemo(() => plainToLatex(latex), [latex]);
  const error = useMemo(() => (finalLatex ? latexError(finalLatex) : null), [finalLatex]);
  const preview = useMemo(() => (finalLatex ? latexToHtml(finalLatex, { display: true }) : ''), [finalLatex]);

  useEffect(() => {
    area.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const insertAtCursor = (snippet: string) => {
    const el = area.current;
    const start = el?.selectionStart ?? latex.length;
    const end = el?.selectionEnd ?? latex.length;
    const selected = latex.slice(start, end);
    // Wrap a selection in the first {} (select "2h", click √ → \sqrt{2h}).
    const firstBraces = snippet.indexOf('{}');
    const filled = selected && firstBraces >= 0 ? snippet.slice(0, firstBraces + 1) + selected + snippet.slice(firstBraces + 1) : snippet;
    const next = latex.slice(0, start) + filled + latex.slice(end);
    const caret =
      selected && firstBraces >= 0
        ? start + filled.length
        : firstBraces >= 0
          ? start + firstBraces + 1
          : start + filled.length;
    pendingCaret.current = caret;
    setLatex(next);
  };

  useLayoutEffect(() => {
    const caret = pendingCaret.current;
    if (caret === null || !area.current) return;
    pendingCaret.current = null;
    area.current.focus();
    area.current.setSelectionRange(caret, caret);
  }, [latex]);

  const askAI = async () => {
    const request = describe.trim();
    if (!request || busy) return;
    setBusy(true);
    setAiNote(null);
    try {
      const res = await fetch('/api/ai/formula', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ request, subject, roomCode }),
      });
      const data = (await res.json().catch(() => ({}))) as { latex?: string; label?: string; reply?: string; error?: string };
      if (!res.ok) throw new Error(data.error || t('Couldn’t write the formula.'));
      if (data.latex) {
        setLatex(data.latex);
        if (data.label && !label.trim()) setLabel(data.label);
      } else {
        setAiNote(data.reply || t('Couldn’t write the formula.'));
      }
    } catch (e) {
      setAiNote(e instanceof Error ? e.message : t('Couldn’t write the formula.'));
    } finally {
      setBusy(false);
    }
  };

  const canSave = Boolean(finalLatex) && !error;
  const save = () => {
    if (!canSave) return;
    onSave({ latex: finalLatex, label: label.trim(), fontSize });
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-sm" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('Formula')}
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-modal"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-3">
          <Sigma className="h-4 w-4 text-indigo-600" />
          <h2 className="text-sm font-bold text-slate-900">{initial ? t('Edit formula') : t('Formula')}</h2>
          <span className="text-xs text-slate-500">{t('LaTeX, with a live preview')}</span>
          <button type="button" onClick={onClose} aria-label={t('Close')} className="ml-auto rounded-lg p-1.5 text-slate-500 hover:bg-slate-100">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 overflow-y-auto px-5 py-4">
          <div className="flex gap-2">
            <input
              value={describe}
              onChange={(e) => setDescribe(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void askAI();
                }
              }}
              placeholder={t('Describe it: “the range of a horizontal launch”')}
              aria-label={t('Describe the formula')}
              className="h-9 flex-1 rounded-lg border border-slate-200 px-3 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
            />
            <button
              type="button"
              onClick={() => void askAI()}
              disabled={!describe.trim() || busy}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-50 px-3 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              {t('Write it')}
            </button>
          </div>
          {aiNote && <p className="text-xs text-amber-700">{aiNote}</p>}

          <div
            aria-label={t('Preview')}
            className="flex min-h-[96px] items-center justify-center overflow-x-auto rounded-xl border border-indigo-100 bg-indigo-50/40 px-4 py-3 text-[1.35rem] text-indigo-950"
          >
            {preview ? (
              <div className="w-full">
                {label.trim() && <div className="mb-1 text-center text-[11px] font-semibold uppercase tracking-wider text-indigo-600">{label}</div>}
                <div dangerouslySetInnerHTML={{ __html: preview }} />
              </div>
            ) : (
              <span className="text-sm text-slate-400">{t('The formula appears here as you type.')}</span>
            )}
          </div>

          <div>
            <textarea
              ref={area}
              value={latex}
              onChange={(e) => setLatex(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault();
                  save();
                }
              }}
              rows={2}
              spellCheck={false}
              aria-label={t('LaTeX')}
              placeholder={greek ? 'R = υ_0\\sqrt{\\frac{2h}{g}}' : 'R = v_0\\sqrt{\\frac{2h}{g}}'}
              className="w-full resize-y rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
            />
            {error && (
              <p role="alert" className="mt-1 text-xs text-rose-700">
                {t('Not quite LaTeX yet: {error}', { error })}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder={t('Label (optional)')}
              aria-label={t('Label')}
              className="h-8 min-w-[12rem] flex-1 rounded-lg border border-slate-200 px-3 text-xs focus:border-indigo-400 focus:outline-none"
            />
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5" role="radiogroup" aria-label={t('Size')}>
              {SIZES.map((s) => (
                <button
                  key={s.value}
                  type="button"
                  role="radio"
                  aria-checked={fontSize === s.value}
                  onClick={() => setFontSize(s.value)}
                  className={`h-7 w-8 rounded-md text-xs font-semibold ${fontSize === s.value ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600'}`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200">
            <div className="flex gap-1 border-b border-slate-100 p-1.5" role="tablist">
              {[...groups.map((g) => g.name), t('Common formulas')].map((name, i) => (
                <button
                  key={name}
                  type="button"
                  role="tab"
                  aria-selected={tab === i}
                  onClick={() => setTab(i)}
                  className={`h-7 rounded-md px-2.5 text-xs font-semibold ${tab === i ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-50'}`}
                >
                  {name}
                </button>
              ))}
            </div>
            {tab < groups.length ? (
              <div className="grid grid-cols-6 gap-1 p-2 sm:grid-cols-8">
                {groups[tab].items.map((it) => (
                  <button
                    key={it.insert + it.show}
                    type="button"
                    title={it.title || it.insert.trim()}
                    aria-label={it.title || it.insert.trim()}
                    // Keep focus (and the selection) in the LaTeX box.
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => insertAtCursor(it.insert)}
                    className="flex h-10 items-center justify-center overflow-hidden rounded-lg border border-slate-100 text-sm text-slate-800 hover:border-indigo-200 hover:bg-indigo-50"
                    dangerouslySetInnerHTML={{ __html: latexToHtml(it.show) }}
                  />
                ))}
              </div>
            ) : (
              <div className="grid gap-1 p-2 sm:grid-cols-2">
                {tpl.map((f) => (
                  <button
                    key={f.name}
                    type="button"
                    onClick={() => {
                      setLatex(f.latex);
                      setLabel(f.name);
                    }}
                    className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 px-3 py-2 text-left hover:border-indigo-200 hover:bg-indigo-50"
                  >
                    <span className="text-xs font-semibold text-slate-700">{f.name}</span>
                    <span className="truncate text-sm text-slate-900" dangerouslySetInnerHTML={{ __html: latexToHtml(f.latex) }} />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-3">
          <span className="mr-auto text-[11px] text-slate-400">{t('Ctrl+Enter to place it')}</span>
          <button type="button" onClick={onClose} className="h-9 rounded-lg px-3 text-xs font-semibold text-slate-600 hover:bg-slate-100">
            {t('Cancel')}
          </button>
          <button
            type="button"
            onClick={save}
            disabled={!canSave}
            className="h-9 rounded-lg bg-indigo-600 px-4 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {initial ? t('Save formula') : t('Place on board')}
          </button>
        </div>
      </div>
    </div>
  );
};
