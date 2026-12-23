import React, { useEffect, useRef, useState } from 'react';
import { Check, Loader2, Plus, Sparkles, X } from 'lucide-react';
import { CRITERIA, MAX_REMARKS, factsOf, pieces, quoteAt, wordsOf, type LinkKind, type Remark, type RemarkCriterion } from '@shared/exam/essay';
import type { ExamItem } from '@shared/exam/types';
import { t as tr, tn } from '../../i18n';
import { SIDE } from './examApi';

const criterionName = (c: RemarkCriterion) => ({ quality: tr('Quality'), quantity: tr('Quantity'), relevance: tr('Relevance'), clarity: tr('Clarity') })[c];
const linkName = (k: LinkKind) => ({ adds: tr('adding'), opposes: tr('contrast'), explains: tr('reason'), concludes: tr('conclusion'), example: tr('example'), order: tr('order') })[k];
const MARK = { good: 'bg-emerald-100 text-emerald-950', fix: 'bg-amber-100 text-amber-950' };

/** Where an answer in words is typed. */
export const EssayBox: React.FC<{ item: ExamItem; value: string; onChange: (v: string) => void }> = ({ item, value, onChange }) => {
  const n = wordsOf(value).length;
  const { min, max } = item.typed!;
  const out = Boolean(n && ((max && n > max) || (min && n < min)));
  return (
    <div>
      <textarea aria-label={tr('Answer to {id}', { id: item.id })} data-answer={item.id} value={value} maxLength={6000} rows={Math.min(24, Math.max(max && max > 100 ? 10 : 5, value.split('\n').length + Math.ceil(value.length / 90) + 1))}
        onChange={(e) => onChange(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white p-3 text-[15px] leading-7 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200 print:hidden" />
      <p className="mt-1 flex flex-wrap justify-between gap-x-4 text-xs text-slate-600 print:hidden">
        <span>{tr('Type it here or write it on paper. A person marks it.')}</span>
        <span className={`tabular-nums ${out ? 'font-semibold text-amber-800' : ''}`} data-words={n}>{tn(n, '1 word', '{n} words')}{max ? ` (${min ? `${min}-` : ''}${max})` : ''}</span>
      </p>
      <div className="hidden min-h-[10rem] whitespace-pre-wrap rounded-lg border border-dashed border-slate-300 p-2 print:block">{value}</div>
    </div>
  );
};

/** What was typed, with the words the remarks are about. */
export const EssayText: React.FC<{ id: string; text: string; remarks?: Remark[] }> = ({ id, text, remarks = [] }) => {
  if (!text.trim()) return <p className="rounded-lg border border-dashed border-slate-300 px-3 py-2 text-xs text-slate-600">{tr('Nothing was typed here. The answer may be on paper.')}</p>;
  return (
    <div data-essay={id} className="whitespace-pre-wrap break-words rounded-lg border border-slate-200 bg-white p-3 text-[15px] leading-7">
      {pieces(text, remarks).map((p, i) => {
        if (!p.on.length) return <React.Fragment key={i}>{p.text}</React.Fragment>;
        return <mark key={i} className={`rounded-sm ${MARK[remarks[p.on[p.on.length - 1]].kind]}`}>{p.text}{p.ends.map((k) => <sup key={k} className="ml-0.5 select-none text-[10px] font-bold">{k + 1}</sup>)}</mark>;
      })}
    </div>
  );
};

/** Counts, not a judgement. */
const Facts: React.FC<{ text: string }> = ({ text }) => {
  const f = factsOf(text);
  const links = f.links.filter((l) => l.found.length);
  return (
    <details className="text-[13px] text-slate-700" data-facts>
      <summary className="cursor-pointer">{tn(f.words, '1 word', '{n} words')}, {tn(f.paragraphs, '1 paragraph', '{n} paragraphs')}, {tn(f.sentences, '1 sentence', '{n} sentences')}</summary>
      <ul className="mt-1.5 space-y-1 pl-4">
        <li>{tr('Longest sentence: {n} words', { n: String(f.longest) })}</li>
        <li>{tr('Linking words')}: {links.length ? links.map((l) => `${linkName(l.kind)} (${l.found.join(', ')})`).join(' · ') : tr('none found')}</li>
        {f.repeated.length > 0 && <li>{tr('Repeated')}: {f.repeated.map(([w, n]) => `${w} (${n})`).join(', ')}</li>}
      </ul>
    </details>
  );
};

/**
 * Remarks on a typed answer. With `onChange` the reader writes them: they mark words in the text and
 * write a note, or ask Lumina and keep what they agree with. Without it they are only read.
 */
export const EssayRemarks: React.FC<{ id: string; text: string; remarks: Remark[]; onChange?: (rs: Remark[]) => void; ask?: () => Promise<Remark[] | string>; askLabel?: string }> = ({ id, text, remarks, onChange, ask, askLabel }) => {
  const [chosen, setChosen] = useState('');
  const [offered, setOffered] = useState<Remark[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    if (!onChange) return;
    // Kept when the selection goes: a tap on the button takes it away on a phone.
    const read = () => {
      const s = document.getSelection();
      const box = document.querySelector(`[data-essay="${CSS.escape(id)}"]`);
      if (!s || s.isCollapsed || !box?.contains(s.anchorNode) || !box.contains(s.focusNode)) return;
      const copy = s.getRangeAt(0).cloneContents();
      // The small numbers are not the student's.
      copy.querySelectorAll('sup').forEach((x) => x.remove());
      const words = (copy.textContent ?? '').trim();
      if (words.length <= 600 && quoteAt(text, words)) setChosen(words);
    };
    document.addEventListener('selectionchange', read);
    return () => document.removeEventListener('selectionchange', read);
  }, [id, text, onChange]);
  if (!text.trim()) return null;
  const change = (i: number, r: Partial<Remark>) => onChange!(remarks.map((x, k) => (k === i ? { ...x, ...r } : x)));
  const full = remarks.length >= MAX_REMARKS;
  return (
    <section className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm" data-remarks={id}>
      <Facts text={text} />
      {remarks.length > 0 && (
        <ol className="space-y-2">
          {remarks.map((r, i) => (
            <li key={`${r.quote}-${i}`} data-remark={r.kind} className="rounded-lg border border-slate-200 bg-white p-2.5">
              <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <b className="tabular-nums">{i + 1}.</b>
                {onChange ? (
                  <>
                    <select aria-label={tr('Criterion')} value={r.criterion} onChange={(e) => change(i, { criterion: e.target.value as RemarkCriterion })} className="h-8 rounded-md border border-slate-300 bg-white px-1.5 text-xs">{CRITERIA.map((c) => <option key={c} value={c}>{criterionName(c)}</option>)}</select>
                    <select aria-label={tr('Kind of remark')} value={r.kind} onChange={(e) => change(i, { kind: e.target.value as Remark['kind'] })} className="h-8 rounded-md border border-slate-300 bg-white px-1.5 text-xs"><option value="good">{tr('Done well')}</option><option value="fix">{tr('To improve')}</option></select>
                    <button type="button" onClick={() => onChange(remarks.filter((_, k) => k !== i))} aria-label={tr('Delete remark {n}', { n: String(i + 1) })} className="ml-auto flex h-8 w-8 items-center justify-center self-center rounded-md text-slate-500 hover:bg-slate-100"><X className="h-4 w-4" /></button>
                  </>
                ) : <span className="text-xs font-medium text-slate-600">{criterionName(r.criterion)}, {r.kind === 'good' ? tr('done well') : tr('to improve')}</span>}
              </p>
              <p className="mt-1"><span className={`rounded-sm px-0.5 ${MARK[r.kind]}`}>«{r.quote}»</span></p>
              {onChange ? <textarea aria-label={tr('Remark {n}', { n: String(i + 1) })} data-note defaultValue={r.note} maxLength={400} rows={2} onBlur={(e) => { const note = e.target.value.trim(); if (note && note !== r.note) change(i, { note }); }} className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm" /> : <p className="mt-1">{r.note}</p>}
            </li>
          ))}
        </ol>
      )}
      {onChange && !full && <Own key={chosen} quote={chosen} onAdd={(r) => { onChange([...remarks, r]); setChosen(''); }} onDrop={() => setChosen('')} />}
      {offered && onChange && (
        <div className="space-y-2" data-offered>
          <p className="text-xs text-slate-600">{offered.length ? tr('Lumina’s suggestions. The student sees only what you keep.') : tr('Lumina has nothing to add here.')}</p>
          {offered.map((r, i) => (
            <div key={`${r.quote}-${i}`} className="rounded-lg border border-dashed border-indigo-300 bg-white p-2.5">
              <p className="text-xs font-medium text-slate-600">{criterionName(r.criterion)}, {r.kind === 'good' ? tr('done well') : tr('to improve')}</p>
              <p className="mt-1"><span className={`rounded-sm px-0.5 ${MARK[r.kind]}`}>«{r.quote}»</span></p>
              <p className="mt-1">{r.note}</p>
              <p className="mt-2 flex gap-2">
                <button type="button" disabled={full} data-keep onClick={() => { onChange([...remarks, r]); setOffered(offered.filter((_, k) => k !== i)); }} className={`${SIDE} !h-8 !px-3 !text-xs`}><Check className="h-3.5 w-3.5" />{tr('Keep')}</button>
                <button type="button" data-discard onClick={() => setOffered(offered.filter((_, k) => k !== i))} className={`${SIDE} !h-8 !px-3 !text-xs`}>{tr('Discard')}</button>
              </p>
            </div>
          ))}
        </div>
      )}
      {error && <p role="alert" className="text-xs text-rose-800">{error}</p>}
      {ask && !offered && (
        <div className="print:hidden">
          <button type="button" disabled={busy} data-ask-remarks className={`${SIDE} !h-9`}
            onClick={async () => {
              setBusy(true);
              setError(null);
              const got = await ask();
              if (!alive.current) return;
              setBusy(false);
              if (typeof got === 'string') setError(got); else setOffered(got);
            }}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}{askLabel}</button>
          <p className="mt-1.5 text-xs text-slate-600">{tr('The text goes to the AI service without a name. Lumina points at places in it and gives no marks.')}</p>
        </div>
      )}
      {offered && !onChange && !offered.length && <p className="text-xs text-slate-600">{tr('Lumina has nothing to add here.')}</p>}
    </section>
  );
};

/** A remark of the reader's own, on the words they have marked. */
const Own: React.FC<{ quote: string; onAdd: (r: Remark) => void; onDrop: () => void }> = ({ quote, onAdd, onDrop }) => {
  const [r, setR] = useState<Pick<Remark, 'criterion' | 'kind' | 'note'>>({ criterion: 'clarity', kind: 'fix', note: '' });
  if (!quote) return <p className="text-xs text-slate-600">{tr('To write a remark, select words in the text above.')}</p>;
  return (
    <form className="space-y-2 rounded-lg border border-indigo-300 bg-white p-2.5" data-own onSubmit={(e) => { e.preventDefault(); if (r.note.trim()) onAdd({ ...r, note: r.note.trim(), quote }); }}>
      <p><span className={`rounded-sm px-0.5 ${MARK[r.kind]}`}>«{quote}»</span></p>
      <div className="flex flex-wrap gap-2">
        <select aria-label={tr('Criterion')} value={r.criterion} onChange={(e) => setR({ ...r, criterion: e.target.value as RemarkCriterion })} className="h-8 rounded-md border border-slate-300 bg-white px-1.5 text-xs">{CRITERIA.map((c) => <option key={c} value={c}>{criterionName(c)}</option>)}</select>
        <select aria-label={tr('Kind of remark')} value={r.kind} onChange={(e) => setR({ ...r, kind: e.target.value as Remark['kind'] })} className="h-8 rounded-md border border-slate-300 bg-white px-1.5 text-xs"><option value="good">{tr('Done well')}</option><option value="fix">{tr('To improve')}</option></select>
      </div>
      <textarea aria-label={tr('Your remark')} data-own-note value={r.note} maxLength={400} rows={2} onChange={(e) => setR({ ...r, note: e.target.value })} className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm" />
      <div className="flex gap-2">
        <button type="submit" disabled={!r.note.trim()} data-own-add className={`${SIDE} !h-8 !px-3 !text-xs`}><Plus className="h-3.5 w-3.5" />{tr('Add remark')}</button>
        <button type="button" onClick={onDrop} className={`${SIDE} !h-8 !px-3 !text-xs`}>{tr('Cancel')}</button>
      </div>
    </form>
  );
};
