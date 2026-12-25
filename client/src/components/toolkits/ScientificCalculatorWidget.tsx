import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CornerDownLeft, Delete, History, Trash2 } from 'lucide-react';
import {
  evaluateExpression,
  numberToExpression,
  toNumberParts,
  type AngleMode,
} from '../../utils/calcEngine';
import { t, decimal } from '../../i18n';

type KeyKind = 'digit' | 'op' | 'fn' | 'action' | 'danger' | 'equals';

interface KeyDef {
  label: React.ReactNode;
  aria: string;
  kind: KeyKind;
  onPress: () => void;
}

interface HistoryEntry {
  id: number;
  expr: string;
  value: number;
  mode: AngleMode;
}

type Committed = { kind: 'value'; value: number } | { kind: 'error'; message: string } | null;

const MAX_HISTORY = 6;
const WIDE_LAYOUT_PX = 520;
const OPERATOR_CHARS = new Set(['+', '-', '*', '/', '^', '!', '×', '÷', '−']);
const TOKEN_BEFORE_CARET = /(?:asin\(|acos\(|atan\(|sin\(|cos\(|tan\(|ln\(|log\(|sqrt\(|√\(|ans)$/i;
const SIGN_WRAPPED = /\(-(\d+\.?\d*|\.\d+|π|(?<![a-z])(?:ans|e))\)$/i;
const TRAILING_OPERAND = /(\d+\.?\d*|\.\d+|π|(?<![a-z])(?:ans|e))$/i;

const KEY_STYLES: Record<KeyKind, string> = {
  digit: 'border-slate-200 bg-white text-sm font-semibold text-slate-900 hover:bg-slate-50',
  op: 'border-indigo-100 bg-indigo-50 text-sm font-semibold text-indigo-700 hover:bg-indigo-100',
  fn: 'border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 hover:bg-slate-100',
  action: 'border-slate-200 bg-slate-100 text-xs font-semibold text-slate-700 hover:bg-slate-200',
  danger: 'border-rose-200 bg-rose-50 text-xs font-bold text-rose-700 hover:bg-rose-100',
  equals: 'border-indigo-600 bg-indigo-600 text-base font-bold text-white hover:bg-indigo-700',
};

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

const NumberView: React.FC<{ value: number; className?: string }> = ({ value, className }) => {
  const { mantissa, exponent } = toNumberParts(value, 12);
  return (
    <span className={className}>
      {decimal(mantissa)}
      {exponent !== null && (
        <>
          <span className="mx-0.5 text-slate-500">×</span>10
          <sup className="text-[0.65em]">{exponent}</sup>
        </>
      )}
    </span>
  );
};

const plainNumber = (value: number) => {
  const { mantissa, exponent } = toNumberParts(value, 12);
  return exponent === null ? decimal(mantissa) : t('{mantissa} times 10 to the power {exponent}', { mantissa: decimal(mantissa), exponent });
};

export const ScientificCalculatorWidget: React.FC = () => {
  const inputId = useId();
  const [expr, setExpr] = useState('');
  const [angleMode, setAngleMode] = useState<AngleMode>('deg');
  const [ans, setAns] = useState(0);
  const [committed, setCommitted] = useState<Committed>(null);
  const [justEvaluated, setJustEvaluated] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [announcement, setAnnouncement] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const pendingCaret = useRef<number | null>(null);
  const historyId = useRef(1);
  const [rootRef, rootWidth] = useElementWidth<HTMLDivElement>();
  const isWide = rootWidth >= WIDE_LAYOUT_PX;

  useLayoutEffect(() => {
    const pos = pendingCaret.current;
    const input = inputRef.current;
    if (pos === null || !input) return;
    pendingCaret.current = null;
    try {
      input.setSelectionRange(pos, pos);
    } catch {
      // ignore: some input types do not support selection
    }
  }, [expr]);

  const preview = useMemo(() => {
    if (justEvaluated || !expr.trim()) return null;
    const res = evaluateExpression(expr, { ans }, { angleMode, autoCloseParens: true });
    return res.ok ? res.value : null;
  }, [expr, ans, angleMode, justEvaluated]);

  const caret = () => {
    const input = inputRef.current;
    const start = input?.selectionStart ?? expr.length;
    const end = input?.selectionEnd ?? start;
    return { start: Math.min(start, expr.length), end: Math.min(end, expr.length) };
  };

  const setExpression = (next: string, caretPos: number) => {
    pendingCaret.current = caretPos;
    setExpr(next);
    setJustEvaluated(false);
    setCommitted((c) => (c?.kind === 'error' ? null : c));
  };

  /** Insert text at the caret. After "=", values start a new expression and operators continue from ANS. */
  const insert = (text: string, kind: 'value' | 'operator') => {
    if (justEvaluated) {
      const base = kind === 'operator' ? 'ANS' : '';
      setExpression(base + text, base.length + text.length);
      return;
    }
    const { start, end } = caret();
    setExpression(expr.slice(0, start) + text + expr.slice(end), start + text.length);
  };

  const clearAll = () => {
    setExpression('', 0);
    setCommitted(null);
  };

  const deleteBack = () => {
    if (justEvaluated) {
      setJustEvaluated(false);
      setCommitted(null);
    }
    const { start, end } = caret();
    if (start !== end) {
      setExpression(expr.slice(0, start) + expr.slice(end), start);
      return;
    }
    if (start === 0) return;
    const before = expr.slice(0, start);
    const token = before.match(TOKEN_BEFORE_CARET);
    const cut = token ? token[0].length : 1;
    setExpression(before.slice(0, -cut) + expr.slice(start), start - cut);
  };

  const toggleSign = () => {
    const base = justEvaluated ? 'ANS' : expr;
    const pos = justEvaluated ? 3 : caret().start;
    const before = base.slice(0, pos);
    const after = base.slice(pos);
    let nextBefore: string;
    const wrapped = before.match(SIGN_WRAPPED);
    const operand = before.match(TRAILING_OPERAND);
    if (wrapped) {
      nextBefore = before.slice(0, -wrapped[0].length) + wrapped[1];
    } else if (operand) {
      nextBefore = `${before.slice(0, -operand[0].length)}(-${operand[0]})`;
    } else {
      nextBefore = `${before}-`;
    }
    setExpression(nextBefore + after, nextBefore.length);
  };

  const evaluate = () => {
    if (!expr.trim()) return;
    const res = evaluateExpression(expr, { ans }, { angleMode, autoCloseParens: true });
    if (res.ok) {
      setAns(res.value);
      setCommitted({ kind: 'value', value: res.value });
      setJustEvaluated(true);
      setHistory((h) =>
        [{ id: historyId.current++, expr, value: res.value, mode: angleMode }, ...h].slice(0, MAX_HISTORY)
      );
      setAnnouncement(t('Result {v}', { v: plainNumber(res.value) }));
    } else {
      setCommitted({ kind: 'error', message: res.error });
      setJustEvaluated(false);
      setAnnouncement(t('Error: {error}', { error: res.error }));
    }
  };

  const changeMode = (mode: AngleMode) => {
    if (mode === angleMode) return;
    setAngleMode(mode);
    setCommitted(null);
    setJustEvaluated(false);
  };

  const onInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      evaluate();
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      clearAll();
      return;
    }
    if (!justEvaluated) return;
    if (['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Backspace', 'Delete'].includes(e.key)) {
      setJustEvaluated(false);
      return;
    }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      insert(e.key, OPERATOR_CHARS.has(e.key) ? 'operator' : 'value');
    }
  };

  const keys: KeyDef[] = [
    { label: 'sin', aria: t('Sine'), kind: 'fn', onPress: () => insert('sin(', 'value') },
    { label: 'cos', aria: t('Cosine'), kind: 'fn', onPress: () => insert('cos(', 'value') },
    { label: 'tan', aria: t('Tangent'), kind: 'fn', onPress: () => insert('tan(', 'value') },
    { label: <>{t('sin')}<sup>−1</sup></>, aria: t('Inverse sine'), kind: 'fn', onPress: () => insert('asin(', 'value') },
    { label: <>{t('cos')}<sup>−1</sup></>, aria: t('Inverse cosine'), kind: 'fn', onPress: () => insert('acos(', 'value') },
    { label: <>{t('tan')}<sup>−1</sup></>, aria: t('Inverse tangent'), kind: 'fn', onPress: () => insert('atan(', 'value') },

    { label: 'ln', aria: t('Natural logarithm'), kind: 'fn', onPress: () => insert('ln(', 'value') },
    { label: 'log', aria: t('Logarithm base 10'), kind: 'fn', onPress: () => insert('log(', 'value') },
    { label: '√', aria: t('Square root'), kind: 'fn', onPress: () => insert('√(', 'value') },
    { label: <>x<sup>y</sup></>, aria: t('Power'), kind: 'fn', onPress: () => insert('^', 'operator') },
    { label: '(', aria: t('Open bracket'), kind: 'fn', onPress: () => insert('(', 'value') },
    { label: ')', aria: t('Close bracket'), kind: 'fn', onPress: () => insert(')', 'operator') },

    { label: '7', aria: '7', kind: 'digit', onPress: () => insert('7', 'value') },
    { label: '8', aria: '8', kind: 'digit', onPress: () => insert('8', 'value') },
    { label: '9', aria: '9', kind: 'digit', onPress: () => insert('9', 'value') },
    { label: 'π', aria: t('Pi'), kind: 'fn', onPress: () => insert('π', 'value') },
    {
      label: <Delete className="mx-auto h-4 w-4" aria-hidden="true" />,
      aria: t('Delete'),
      kind: 'action',
      onPress: deleteBack,
    },
    { label: t('AC'), aria: t('All clear'), kind: 'danger', onPress: clearAll },

    { label: '4', aria: '4', kind: 'digit', onPress: () => insert('4', 'value') },
    { label: '5', aria: '5', kind: 'digit', onPress: () => insert('5', 'value') },
    { label: '6', aria: '6', kind: 'digit', onPress: () => insert('6', 'value') },
    { label: 'e', aria: t("Euler's number e"), kind: 'fn', onPress: () => insert('e', 'value') },
    { label: '×', aria: t('Multiply'), kind: 'op', onPress: () => insert('×', 'operator') },
    { label: '÷', aria: t('Divide'), kind: 'op', onPress: () => insert('÷', 'operator') },

    { label: '1', aria: '1', kind: 'digit', onPress: () => insert('1', 'value') },
    { label: '2', aria: '2', kind: 'digit', onPress: () => insert('2', 'value') },
    { label: '3', aria: '3', kind: 'digit', onPress: () => insert('3', 'value') },
    { label: <>x<sup>2</sup></>, aria: t('Square'), kind: 'fn', onPress: () => insert('^2', 'operator') },
    { label: '+', aria: t('Plus'), kind: 'op', onPress: () => insert('+', 'operator') },
    { label: '−', aria: t('Minus'), kind: 'op', onPress: () => insert('−', 'operator') },

    { label: '0', aria: '0', kind: 'digit', onPress: () => insert('0', 'value') },
    { label: '.', aria: t('Decimal point'), kind: 'digit', onPress: () => insert('.', 'value') },
    { label: '±', aria: t('Toggle sign'), kind: 'fn', onPress: toggleSign },
    { label: 'n!', aria: t('Factorial'), kind: 'fn', onPress: () => insert('!', 'operator') },
    { label: t('ANS'), aria: t('Previous answer'), kind: 'fn', onPress: () => insert('ANS', 'value') },
    { label: '=', aria: t('Equals'), kind: 'equals', onPress: evaluate },
  ];

  const reuseHistory = (entry: HistoryEntry) => insert(numberToExpression(entry.value), 'value');

  const resultLine = (() => {
    if (committed?.kind === 'error') {
      return (
        <div className="flex min-w-0 flex-wrap items-baseline justify-end gap-x-2">
          <span className="text-right text-[11px] font-medium leading-tight text-rose-600">{committed.message}</span>
          <span className="font-mono text-xl font-bold text-rose-600">{t('Error')}</span>
        </div>
      );
    }
    if (justEvaluated && committed?.kind === 'value') {
      return (
        <div className="flex min-w-0 items-baseline justify-end gap-1 font-mono text-xl font-bold tabular-nums text-slate-900">
          <span className="text-slate-500">=</span>
          <NumberView value={committed.value} className="truncate" />
        </div>
      );
    }
    if (preview !== null) {
      return (
        <div className="flex min-w-0 items-baseline justify-end gap-1 font-mono text-lg font-semibold tabular-nums text-slate-500">
          <span>=</span>
          <NumberView value={preview} className="truncate" />
        </div>
      );
    }
    return <div className="text-right font-mono text-lg font-semibold text-slate-300" aria-hidden="true">0</div>;
  })();

  const clearHistoryButton = (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => setHistory([])}
      aria-label={t('Clear history')}
      title={t('Clear history')}
      className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
    >
      <Trash2 className="h-3.5 w-3.5" />
    </button>
  );

  const historyButton = (h: HistoryEntry, compact: boolean) => (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => reuseHistory(h)}
      aria-label={t('Reuse {v} from {expr}', { v: plainNumber(h.value), expr: h.expr })}
      title={`${h.expr} (${h.mode.toUpperCase()})`}
      className={`rounded-lg border border-slate-200 bg-white text-left transition-colors hover:border-indigo-600 hover:bg-indigo-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
        compact ? 'flex h-7 max-w-[132px] items-center px-2' : 'flex w-full flex-col px-2 py-1'
      }`}
    >
      {!compact && <span className="w-full truncate font-mono text-[11px] text-slate-500">{h.expr}</span>}
      <NumberView
        value={h.value}
        className="w-full truncate font-mono text-xs font-semibold tabular-nums text-slate-900"
      />
    </button>
  );

  const historyPanel = (
    <div className="flex min-h-0 flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          <History className="h-3.5 w-3.5" aria-hidden="true" />
          {t('History')}
        </div>
        {history.length > 0 && clearHistoryButton}
      </div>
      {history.length === 0 ? (
        <p className="text-[11px] text-slate-500">{t('Results appear here. Click one to reuse it.')}</p>
      ) : (
        <ul className="flex min-h-0 flex-col gap-1 overflow-y-auto custom-scrollbar pr-0.5" aria-label={t('History')}>
          {history.map((h) => (
            <li key={h.id}>{historyButton(h, false)}</li>
          ))}
        </ul>
      )}
    </div>
  );

  const historyStrip = (
    <div className="flex flex-shrink-0 items-center gap-1.5">
      <History className="h-3.5 w-3.5 flex-shrink-0 text-slate-500" aria-hidden="true" />
      <ul className="flex min-w-0 flex-1 gap-1 overflow-x-auto custom-scrollbar" aria-label={t('History')}>
        {history.map((h) => (
          <li key={h.id} className="flex-shrink-0">
            {historyButton(h, true)}
          </li>
        ))}
      </ul>
      {clearHistoryButton}
    </div>
  );

  return (
    <div ref={rootRef} className="flex h-full flex-col gap-2.5 bg-white p-3 text-slate-900">
      <div className="flex flex-shrink-0 items-center justify-between gap-2">
        <div role="group" aria-label={t('Angle mode')} className="inline-flex h-8 rounded-lg border border-slate-200 bg-slate-50 p-0.5">
          {(['deg', 'rad'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => changeMode(mode)}
              aria-pressed={angleMode === mode}
              title={mode === 'deg' ? t('Degrees: trig input and inverse-trig output in °') : t('Radians')}
              className={`rounded-md px-2.5 text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                angleMode === mode ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {mode.toUpperCase()}
            </button>
          ))}
        </div>
        <div className="min-w-0 truncate font-mono text-[11px] tabular-nums text-slate-500" title={t('Previous answer (ANS)')}>
          {t('ANS =')}{' '}<NumberView value={ans} className="text-slate-700" />
        </div>
      </div>

      <div className="flex-shrink-0 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
        <label htmlFor={inputId} className="sr-only">
          {t('Calculator expression. Press Enter to evaluate, Escape to clear.')}
        </label>
        <div className="relative">
          <input
            id={inputId}
            ref={inputRef}
            value={expr}
            onChange={(e) => {
              setExpr(e.target.value);
              setJustEvaluated(false);
              setCommitted((c) => (c?.kind === 'error' ? null : c));
            }}
            onKeyDown={onInputKeyDown}
            onClick={() => setJustEvaluated(false)}
            placeholder={t('Type or tap, e.g. 2sin(30) + √2')}
            spellCheck={false}
            autoComplete="off"
            autoCapitalize="off"
            aria-invalid={committed?.kind === 'error' ? true : undefined}
            className={`h-9 w-full rounded-lg border bg-white pl-2.5 pr-9 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-500 focus:outline-none ${
              committed?.kind === 'error'
                ? 'border-rose-600 focus:border-rose-600'
                : 'border-slate-300 focus:border-indigo-600'
            }`}
          />
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={evaluate}
            aria-label={t('Evaluate')}
            title={t('Evaluate (Enter)')}
            className="absolute right-1 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-indigo-50 hover:text-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
          >
            <CornerDownLeft className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="mt-1.5 min-h-[28px]">{resultLine}</div>
        <span className="sr-only" aria-live="polite">
          {announcement}
        </span>
      </div>

      <div className={`flex min-h-0 flex-1 gap-2.5 ${isWide ? 'flex-row' : 'flex-col'}`}>
        {!isWide && history.length > 0 && historyStrip}
        <div className="grid min-h-[198px] flex-1 grid-cols-6 grid-rows-6 gap-1.5" role="group" aria-label={t('Keypad')}>
          {keys.map((k, i) => (
            <button
              key={i}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={k.onPress}
              aria-label={k.aria}
              className={`flex h-full min-h-[28px] w-full select-none items-center justify-center rounded-lg border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-1 ${KEY_STYLES[k.kind]}`}
            >
              {k.label}
            </button>
          ))}
        </div>
        {isWide && (
          <div className="flex w-44 flex-shrink-0 flex-col rounded-xl border border-slate-200 bg-slate-50 p-2.5">
            {historyPanel}
          </div>
        )}
      </div>
    </div>
  );
};
