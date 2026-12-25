import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Circle, CircleCheck, ClipboardCheck, Copy, Lightbulb, Plus, Trash2, TriangleAlert } from 'lucide-react';
import { t as tr, tn } from '../../i18n';

type Strength = 'weak' | 'moderate' | 'strong';
type TextKey = 'claim' | 'reasoning' | 'counterclaim' | 'rebuttal';
type SectionKey = TextKey | 'evidence';

interface EvidenceItem {
  id: string;
  text: string;
  source: string;
  strength: Strength;
}

interface Selection {
  start: number;
  end: number;
}

const SECTION_ORDER: SectionKey[] = ['claim', 'evidence', 'reasoning', 'counterclaim', 'rebuttal'];

/** A beginning to write on from. */
const starter = (text: string) => `${text} `;

const SECTION_META: Record<SectionKey, { title: string; short: string; placeholder: string; starters: string[] }> = {
  claim: {
    title: tr('Claim'),
    short: tr('Claim'),
    placeholder: tr('State your position in one clear sentence.'),
    starters: [starter(tr('I believe that')), starter(tr('It is clear that')), starter(tr('The evidence shows that'))],
  },
  evidence: {
    title: tr('Evidence'),
    short: tr('Evidence'),
    placeholder: tr('A fact, quotation, statistic or example that supports the claim.'),
    starters: [starter(tr('According to')), starter(tr('The text states that')), starter(tr('The data shows that')), starter(tr('In the study,'))],
  },
  reasoning: {
    title: tr('Reasoning'),
    short: tr('Reasoning'),
    placeholder: tr('Explain how the evidence proves the claim.'),
    starters: [starter(tr('This shows that')), starter(tr('This matters because')), starter(tr('This supports the claim because')), starter(tr('As a result,'))],
  },
  counterclaim: {
    title: tr('Counterclaim'),
    short: tr('Counter'),
    placeholder: tr('What might someone who disagrees say?'),
    starters: [starter(tr('Some may argue that')), starter(tr('Critics claim that')), starter(tr('On the other hand,'))],
  },
  rebuttal: {
    title: tr('Rebuttal'),
    short: tr('Rebuttal'),
    placeholder: tr('Respond to the counterclaim and show why your claim still holds.'),
    starters: [starter(tr('However,')), starter(tr('While this may be true,')), starter(tr('This overlooks the fact that'))],
  },
};

const STRENGTH_STYLES: Record<Strength, string> = {
  weak: 'border-rose-200 bg-rose-50 text-rose-700',
  moderate: 'border-amber-200 bg-amber-50 text-amber-700',
  strong: 'border-emerald-200 bg-emerald-50 text-emerald-700',
};

const EVIDENCE_TRANSITIONS = [tr('For example,'), tr('In addition,'), tr('Furthermore,'), tr('Moreover,')];

const SKIP_PREFIX: Record<'evidence' | 'reasoning' | 'counterclaim' | 'rebuttal', string[]> = {
  evidence: ['for example', 'for instance', 'in addition', 'furthermore', 'moreover', 'additionally', 'also', 'another', 'similarly'],
  reasoning: [
    'this shows', 'this matters', 'this supports', 'this proves', 'this means', 'this suggests', 'this demonstrates',
    'this is because', 'this is important', 'as a result', 'therefore', 'thus', 'because', 'consequently', 'clearly',
  ],
  counterclaim: [
    'some may argue', 'some might argue', 'some argue', 'some people', 'some may say', 'critics', 'others', 'on the other hand',
    'opponents', 'skeptics', 'sceptics', 'it could be argued', 'one might argue', 'admittedly', 'many people believe',
  ],
  rebuttal: [
    'however', 'while', 'although', 'though', 'nevertheless', 'nonetheless', 'yet', 'but', 'this overlooks', 'despite',
    'even so', 'on the contrary', 'still', 'in fact', 'this ignores',
  ],
};
/** The same for a paragraph in Greek. */
const SKIP_GREEK: typeof SKIP_PREFIX = {
  evidence: ['για παράδειγμα', 'επιπλέον', 'επίσης', 'ακόμη', 'ακόμα', 'παράλληλα', 'σύμφωνα', 'ομοίως', 'παρόμοια', 'ένα άλλο', 'μια άλλη', 'εξάλλου', 'άλλωστε'],
  reasoning: ['αυτό', 'επομένως', 'άρα', 'συνεπώς', 'ως αποτέλεσμα', 'έτσι', 'γι’ αυτό', "γι' αυτό", 'κατά συνέπεια', 'επειδή', 'διότι', 'γιατί'],
  counterclaim: ['κάποιοι', 'κάποιος', 'ορισμένοι', 'μερικοί', 'πολλοί', 'οι επικριτές', 'άλλοι', 'από την άλλη', 'θα μπορούσε', 'βέβαια'],
  rebuttal: ['ωστόσο', 'όμως', 'αλλά', 'παρόλο', 'παρότι', 'παρά', 'αν και', 'μολονότι', 'εντούτοις', 'αντίθετα', 'αυτό παραβλέπει', 'στην πραγματικότητα'],
};

/** Common first words that can safely be lower-cased after a transition (avoids lower-casing names). */
const LOWERABLE = new Set(
  (
    'the this that these those it its in on at according data studies study research researchers a an many most some ' +
    'there when while because our we they he she people students schools if as after before during since scientists ' +
    'experts more less all every each one no not without with by for from to my your their his her both such other ' +
    'another recent new evidence results when where why how what doctors teachers children adults kids most nearly ' +
    'almost over under about around only even just studies surveys statistics sources reports ' +
    'ο η το οι τα τον την του της των τους τις στο στη στην στον στα στους στις ένας ένα μια μία αυτό αυτή αυτός αυτά αυτές αυτοί ' +
    'όταν επειδή αν σε με για από κατά κάθε όλα όλοι όλες πολλά πολλοί πολλές οι μαθητές έρευνες μελέτες δεν ότι'
  ).split(/\s+/)
);

function startsWithAny(text: string, section: keyof typeof SKIP_PREFIX): boolean {
  const t = text.trim().toLowerCase();
  return [...SKIP_PREFIX[section], ...SKIP_GREEK[section]].some((p) => t === p || t.startsWith(p + ' ') || t.startsWith(p + ','));
}

function lowerFirstIfCommon(text: string): string {
  const m = /^([\p{L}']+)/u.exec(text);
  if (!m) return text;
  const word = m[1];
  if (word.length > 1 && word === word.toUpperCase()) return text; // acronym
  return LOWERABLE.has(word.toLowerCase()) ? text[0].toLowerCase() + text.slice(1) : text;
}

function capitaliseFirst(text: string): string {
  return text ? text[0].toUpperCase() + text.slice(1) : text;
}

const ENDS_WITH_PUNCT = /[.!?;…]["'”’»)\]]*$/;

function asSentence(text: string): string {
  const t = text.replace(/\s+/g, ' ').trim();
  if (!t) return '';
  const cap = capitaliseFirst(t);
  return ENDS_WITH_PUNCT.test(cap) ? cap : `${cap}.`;
}

function withTransition(transition: string, text: string, section: keyof typeof SKIP_PREFIX): string {
  const t = text.replace(/\s+/g, ' ').trim();
  if (!t) return '';
  if (startsWithAny(t, section)) return asSentence(t);
  return asSentence(`${transition} ${lowerFirstIfCommon(t)}`);
}

function withCitation(sentence: string, source: string): string {
  const src = source.replace(/\s+/g, ' ').trim();
  if (!src || !sentence) return sentence;
  const m = /^(.*?)([.!?;])$/.exec(sentence);
  if (m) return `${m[1]} (${src})${m[2]}`;
  return `${sentence} (${src}).`;
}

function insertAt(current: string, starter: string, sel: Selection | undefined) {
  const start = sel ? Math.min(Math.max(0, sel.start), current.length) : current.length;
  const end = sel ? Math.min(Math.max(start, sel.end), current.length) : current.length;
  const before = current.slice(0, start);
  const after = current.slice(end);
  const lead = before.length > 0 && !/\s$/.test(before) ? ' ' : '';
  const insert = lead + (/^\s/.test(after) ? starter.replace(/\s+$/, '') : starter);
  return { value: before + insert + after, caret: before.length + insert.length };
}

let evidenceCounter = 0;
const newEvidence = (text = ''): EvidenceItem => {
  evidenceCounter += 1;
  return { id: `evi-${Date.now().toString(36)}-${evidenceCounter}`, text, source: '', strength: 'moderate' };
};

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Scrolls only the widget's own scroll container (never the whiteboard behind it). */
function scrollWithin(container: HTMLElement | null, el: HTMLElement | null) {
  if (!container || !el) return;
  const c = container.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  const behavior: ScrollBehavior = prefersReducedMotion() ? 'auto' : 'smooth';
  if (r.top < c.top) container.scrollBy({ top: r.top - c.top - 28, behavior });
  else if (r.bottom > c.bottom) container.scrollBy({ top: r.bottom - c.bottom + 8, behavior });
}

function legacyCopy(text: string): boolean {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    ta.style.pointerEvents = 'none';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export const ArgumentBuilderWidget: React.FC = () => {
  const uid = useId();
  const [texts, setTexts] = useState<Record<TextKey, string>>({
    claim: '',
    reasoning: '',
    counterclaim: '',
    rebuttal: '',
  });
  const [evidence, setEvidence] = useState<EvidenceItem[]>(() => [newEvidence()]);
  const [activeEvidenceId, setActiveEvidenceId] = useState<string | null>(null);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');

  const fieldRefs = useRef(new Map<string, HTMLTextAreaElement>());
  const selections = useRef(new Map<string, Selection>());
  const pendingFocus = useRef<{ key: string; caret: number } | null>(null);
  const previewRef = useRef<HTMLParagraphElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const copyTimer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(copyTimer.current), []);

  useLayoutEffect(() => {
    const p = pendingFocus.current;
    if (!p) return;
    pendingFocus.current = null;
    const el = fieldRefs.current.get(p.key);
    if (!el) return;
    el.focus({ preventScroll: true });
    el.setSelectionRange(p.caret, p.caret);
    scrollWithin(scrollRef.current, el);
    selections.current.set(p.key, { start: p.caret, end: p.caret });
  });

  const setFieldRef = (key: string) => (el: HTMLTextAreaElement | null) => {
    if (el) fieldRefs.current.set(key, el);
    else fieldRefs.current.delete(key);
  };

  const trackSelection = (key: string) => (e: React.SyntheticEvent<HTMLTextAreaElement>) => {
    const t = e.currentTarget;
    selections.current.set(key, { start: t.selectionStart, end: t.selectionEnd });
  };

  const done: Record<SectionKey, boolean> = {
    claim: texts.claim.trim().length > 0,
    evidence: evidence.some((e) => e.text.trim().length > 0),
    reasoning: texts.reasoning.trim().length > 0,
    counterclaim: texts.counterclaim.trim().length > 0,
    rebuttal: texts.rebuttal.trim().length > 0,
  };
  const doneCount = SECTION_ORDER.filter((k) => done[k]).length;

  const insertStarter = (section: SectionKey, starter: string) => {
    if (section === 'evidence') {
      const target =
        evidence.find((e) => e.id === activeEvidenceId) ?? evidence[evidence.length - 1] ?? null;
      if (!target) {
        const item = newEvidence(starter);
        setEvidence([item]);
        setActiveEvidenceId(item.id);
        pendingFocus.current = { key: `evidence:${item.id}`, caret: starter.length };
        return;
      }
      const key = `evidence:${target.id}`;
      const { value, caret } = insertAt(target.text, starter, selections.current.get(key));
      setEvidence((prev) => prev.map((e) => (e.id === target.id ? { ...e, text: value } : e)));
      setActiveEvidenceId(target.id);
      pendingFocus.current = { key, caret };
      return;
    }
    const { value, caret } = insertAt(texts[section], starter, selections.current.get(section));
    setTexts((prev) => ({ ...prev, [section]: value }));
    pendingFocus.current = { key: section, caret };
  };

  const focusSection = (section: SectionKey) => {
    const key =
      section === 'evidence'
        ? `evidence:${(evidence.find((e) => !e.text.trim()) ?? evidence[0])?.id ?? ''}`
        : section;
    const el = fieldRefs.current.get(key);
    if (el) {
      el.focus({ preventScroll: true });
      scrollWithin(scrollRef.current, el);
    } else if (section === 'evidence') {
      addEvidence();
    }
  };

  const addEvidence = () => {
    const item = newEvidence();
    setEvidence((prev) => [...prev, item]);
    setActiveEvidenceId(item.id);
    pendingFocus.current = { key: `evidence:${item.id}`, caret: 0 };
  };

  const updateEvidence = (id: string, patch: Partial<EvidenceItem>) => {
    setEvidence((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  };

  const removeEvidence = (id: string) => {
    setEvidence((prev) => prev.filter((e) => e.id !== id));
    selections.current.delete(`evidence:${id}`);
    if (activeEvidenceId === id) setActiveEvidenceId(null);
  };

  const paragraph = useMemo(() => {
    const parts: string[] = [];
    if (texts.claim.trim()) parts.push(asSentence(texts.claim));
    evidence
      .filter((e) => e.text.trim())
      .forEach((e, i) => {
        const transition = EVIDENCE_TRANSITIONS[i] ?? tr('Also,');
        parts.push(withCitation(withTransition(transition, e.text, 'evidence'), e.source));
      });
    if (texts.reasoning.trim()) parts.push(withTransition(tr('This shows that'), texts.reasoning, 'reasoning'));
    if (texts.counterclaim.trim()) {
      parts.push(withTransition(tr('Some may argue that'), texts.counterclaim, 'counterclaim'));
    }
    if (texts.rebuttal.trim()) parts.push(withTransition(tr('However,'), texts.rebuttal, 'rebuttal'));
    return parts.join(' ');
  }, [texts, evidence]);

  const filledEvidence = evidence.filter((e) => e.text.trim());
  const weakCount = filledEvidence.filter((e) => e.strength === 'weak').length;
  const unsourcedCount = filledEvidence.filter((e) => !e.source.trim()).length;

  const flashCopyState = (state: 'copied' | 'failed') => {
    setCopyState(state);
    window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopyState('idle'), state === 'copied' ? 2000 : 6000);
  };

  const selectPreview = () => {
    const el = previewRef.current;
    const sel = typeof window !== 'undefined' ? window.getSelection() : null;
    if (!el || !sel) return;
    const range = document.createRange();
    range.selectNodeContents(el);
    sel.removeAllRanges();
    sel.addRange(range);
  };

  const copyParagraph = async () => {
    if (!paragraph) return;
    try {
      if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') throw new Error('unavailable');
      await navigator.clipboard.writeText(paragraph);
      flashCopyState('copied');
    } catch {
      if (legacyCopy(paragraph)) {
        flashCopyState('copied');
      } else {
        selectPreview();
        flashCopyState('failed');
      }
    }
  };

  const textareaClass =
    'block w-full resize-y rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs leading-relaxed text-slate-900 placeholder:text-slate-500 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20';
  const inputClass =
    'h-8 min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 placeholder:text-slate-500 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20';

  const renderStarterChips = (section: SectionKey) => (
    <div role="group" aria-label={tr('Sentence starters for {title}', { title: SECTION_META[section].title })} className="mt-1.5 flex flex-wrap gap-1">
      {SECTION_META[section].starters.map((s) => (
        <button
          key={s}
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => insertStarter(section, s)}
          aria-label={tr('Insert “{v}” into {title}', { v: s.trim(), title: SECTION_META[section].title })}
          className="inline-flex h-7 items-center rounded-full border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
        >
          {s.trim().endsWith(',') ? s.trim() : `${s.trim()}…`}
        </button>
      ))}
    </div>
  );

  const renderSectionHeader = (section: SectionKey, htmlFor?: string) => {
    const label = (
      <>
        {SECTION_META[section].title}
        {done[section] && <CircleCheck aria-label={tr('complete')} className="h-3.5 w-3.5 text-emerald-700" />}
      </>
    );
    const cls = 'flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500';
    return htmlFor ? (
      <label htmlFor={htmlFor} className={`mb-1 ${cls}`}>
        {label}
      </label>
    ) : (
      <h3 className={`mb-1 ${cls}`}>{label}</h3>
    );
  };

  const renderTextSection = (key: TextKey) => {
    const id = `${uid}-${key}`;
    return (
      <section key={key} className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
        {renderSectionHeader(key, id)}
        <textarea
          id={id}
          ref={setFieldRef(key)}
          rows={2}
          value={texts[key]}
          placeholder={SECTION_META[key].placeholder}
          onChange={(e) => {
            const v = e.target.value;
            setTexts((prev) => ({ ...prev, [key]: v }));
            selections.current.set(key, { start: e.target.selectionStart, end: e.target.selectionEnd });
          }}
          onSelect={trackSelection(key)}
          onBlur={trackSelection(key)}
          maxLength={800}
          className={textareaClass}
        />
        {renderStarterChips(key)}
      </section>
    );
  };

  return (
    <div className="flex h-full flex-col gap-2.5 bg-white p-3 text-slate-900">
      {/* Completeness meter */}
      <div className="flex-shrink-0">
        <div className="flex items-center justify-between gap-2">
          <span id={`${uid}-meter`} className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            {tr('Completeness')}
          </span>
          <span className={`font-mono text-xs font-semibold tabular-nums ${doneCount === 5 ? 'text-emerald-700' : 'text-slate-600'}`}>
            {doneCount}/5
          </span>
        </div>
        <div
          role="progressbar"
          aria-labelledby={`${uid}-meter`}
          aria-valuemin={0}
          aria-valuemax={5}
          aria-valuenow={doneCount}
          aria-valuetext={tr('{n} of 5 sections complete', { n: doneCount })}
          className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-200"
        >
          <div
            className="h-full rounded-full bg-emerald-700 motion-safe:transition-[width] motion-safe:duration-300"
            style={{ width: `${(doneCount / 5) * 100}%` }}
          />
        </div>
        <div className="mt-1.5 flex flex-wrap gap-1">
          {SECTION_ORDER.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => focusSection(k)}
              aria-label={tr('{title}: {v}. Go to section.', { title: SECTION_META[k].title, v: done[k] ? tr('complete') : tr('not started') })}
              className={`inline-flex h-6 items-center gap-1 rounded-full border px-2 text-[11px] font-semibold transition-colors ${
                done[k]
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
              }`}
            >
              {done[k] ? (
                <CircleCheck aria-hidden="true" className="h-3 w-3" />
              ) : (
                <Circle aria-hidden="true" className="h-3 w-3" />
              )}
              {SECTION_META[k].short}
            </button>
          ))}
        </div>
      </div>

      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto pr-0.5 custom-scrollbar">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] items-start gap-2.5">
          <div className="min-w-0 space-y-2.5">
            {renderTextSection('claim')}

            {/* Evidence */}
            <section className="rounded-xl border border-slate-200 bg-slate-50 p-2.5" aria-labelledby={`${uid}-evidence-h`}>
              <div id={`${uid}-evidence-h`}>
                {renderSectionHeader('evidence')}
              </div>
              <ol className="space-y-1.5">
                {evidence.map((item, idx) => {
                  const key = `evidence:${item.id}`;
                  const n = idx + 1;
                  return (
                    <li key={item.id} className="rounded-lg border border-slate-200 bg-white p-2">
                      <div className="flex items-start gap-1.5">
                        <span aria-hidden="true" className="mt-1.5 w-5 flex-shrink-0 font-mono text-[11px] font-semibold tabular-nums text-slate-500">
                          E{n}
                        </span>
                        <textarea
                          ref={setFieldRef(key)}
                          rows={2}
                          value={item.text}
                          aria-label={tr('Evidence {n}', { n })}
                          placeholder={SECTION_META.evidence.placeholder}
                          onFocus={() => setActiveEvidenceId(item.id)}
                          onChange={(e) => {
                            updateEvidence(item.id, { text: e.target.value });
                            selections.current.set(key, { start: e.target.selectionStart, end: e.target.selectionEnd });
                          }}
                          onSelect={trackSelection(key)}
                          onBlur={trackSelection(key)}
                          maxLength={600}
                          className={`${textareaClass} min-w-0 flex-1`}
                        />
                        <button
                          type="button"
                          onClick={() => removeEvidence(item.id)}
                          aria-label={tr('Remove evidence {n}', { n })}
                          className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="mt-1.5 flex gap-1.5 pl-[26px]">
                        <input
                          value={item.source}
                          onChange={(e) => updateEvidence(item.id, { source: e.target.value })}
                          aria-label={tr('Source for evidence {n}', { n })}
                          placeholder={tr('Source (author, title, page)')}
                          maxLength={120}
                          className={`${inputClass} flex-1`}
                        />
                        <select
                          value={item.strength}
                          onChange={(e) => updateEvidence(item.id, { strength: e.target.value as Strength })}
                          aria-label={tr('Strength of evidence {n}', { n })}
                          className={`h-8 flex-shrink-0 rounded-lg border px-1.5 text-xs font-semibold focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20 ${STRENGTH_STYLES[item.strength]}`}
                        >
                          <option value="weak">{tr('Weak')}</option>
                          <option value="moderate">{tr('Moderate')}</option>
                          <option value="strong">{tr('Strong')}</option>
                        </select>
                      </div>
                    </li>
                  );
                })}
              </ol>
              <button
                type="button"
                onClick={addEvidence}
                className="mt-1.5 inline-flex h-8 items-center gap-1 rounded-lg border border-dashed border-slate-300 bg-white px-2.5 text-xs font-semibold text-indigo-600 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
              >
                <Plus aria-hidden="true" className="h-3.5 w-3.5" />
                {tr('Add evidence')}
              </button>
              {renderStarterChips('evidence')}
            </section>

            {renderTextSection('reasoning')}
            {renderTextSection('counterclaim')}
            {renderTextSection('rebuttal')}
          </div>

          {/* Preview */}
          <section
            aria-labelledby={`${uid}-preview-h`}
            className="sticky top-0 min-w-0 rounded-xl border border-slate-200 bg-white p-2.5"
          >
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <h3 id={`${uid}-preview-h`} className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {tr('Preview paragraph')}
              </h3>
              <button
                type="button"
                onClick={copyParagraph}
                disabled={!paragraph}
                className={`inline-flex h-8 flex-shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 ${
                  copyState === 'copied' ? 'bg-emerald-700 text-white hover:bg-emerald-800' : 'bg-indigo-600 text-white hover:bg-indigo-700'
                }`}
              >
                {copyState === 'copied' ? (
                  <ClipboardCheck aria-hidden="true" className="h-3.5 w-3.5" />
                ) : (
                  <Copy aria-hidden="true" className="h-3.5 w-3.5" />
                )}
                {copyState === 'copied' ? tr('Copied') : tr('Copy paragraph')}
              </button>
            </div>
            {paragraph ? (
              <p ref={previewRef} className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-900">
                {paragraph}
              </p>
            ) : (
              <p className="text-xs text-slate-500">{tr('Start with a claim — the paragraph assembles itself as you fill each section.')}</p>
            )}
            <div aria-live="polite" className="empty:hidden">
              {copyState === 'failed' && (
                <p className="mt-1.5 flex items-start gap-1 text-[11px] font-medium text-amber-700">
                  <TriangleAlert aria-hidden="true" className="mt-px h-3 w-3 flex-shrink-0" />
                  {tr('Copying isn’t allowed here. The paragraph is selected — press Ctrl+C (⌘C on Mac).')}
                </p>
              )}
              {copyState === 'copied' && <span className="sr-only">{tr('Paragraph copied to clipboard.')}</span>}
            </div>
            {(weakCount > 0 || unsourcedCount > 0) && (
              <ul className="mt-2 space-y-1 border-t border-slate-200 pt-1.5">
                {weakCount > 0 && (
                  <li className="flex items-start gap-1 text-[11px] text-amber-700">
                    <Lightbulb aria-hidden="true" className="mt-px h-3 w-3 flex-shrink-0" />
                    {tn(weakCount, '{n} piece of evidence is marked weak — look for a stronger source.', '{n} pieces of evidence are marked weak — look for a stronger source.')}
                  </li>
                )}
                {unsourcedCount > 0 && (
                  <li className="flex items-start gap-1 text-[11px] text-slate-600">
                    <Lightbulb aria-hidden="true" className="mt-px h-3 w-3 flex-shrink-0" />
                    {tn(unsourcedCount, '{n} piece of evidence has no source yet.', '{n} pieces of evidence have no source yet.')}
                  </li>
                )}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
