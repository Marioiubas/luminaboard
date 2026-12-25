import { renderRichMathText } from '../utils/richMath';
import React, { useEffect, useRef, useState } from 'react';
import { latexToHtml } from '../utils/latex';
import { AISettings, BoardPage, LessonHandout, NotesArtifact } from '@shared/types';
import {
  AlertTriangle,
  Check,
  ClipboardCopy,
  Download,
  FileText,
  Printer,
  RotateCcw,
  Send,
  X,
} from 'lucide-react';
import { GenerateButton } from './fx/GenerateButton';
import { ThinkingOrb } from './fx/ThinkingOrb';
import {
  buildContactSheet,
  collectHandoutPage,
  downloadFile,
  handoutToMarkdown,
  handoutToNotesArtifact,
  openPrintableHandout,
  renderPageImage,
  slideCaption,
  slugify,
} from '../utils/handoutBuilder';
import { t as tr, tn } from '../i18n';
import { said } from '../utils/said';

interface HandoutModalProps {
  pages: BoardPage[];
  currentPageId: string;
  roomTitle: string;
  subject: string;
  classCode?: string;
  aiSettings: AISettings;
  providerLabel: string;
  /** Publishes the handout to the class as a Notes activity (students can open it and study the flashcards). */
  onShareToClass?: (artifact: NotesArtifact) => void;
  onClose: () => void;
}

type Scope = 'all' | 'current';
type Stage = 'setup' | 'loading' | 'ready';

const Toggle: React.FC<{ label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }> = ({
  label,
  hint,
  checked,
  onChange,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className="flex w-full items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
  >
    <span>
      <span className="block text-xs font-semibold text-slate-900">{label}</span>
      {hint && <span className="block text-[11px] text-slate-600">{hint}</span>}
    </span>
    <span className={`h-4 w-7 flex-shrink-0 rounded-full p-0.5 transition-colors ${checked ? 'bg-indigo-600' : 'bg-slate-300'}`}>
      <span className={`block h-3 w-3 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-3' : ''}`} />
    </span>
  </button>
);

export const HandoutModal: React.FC<HandoutModalProps> = ({
  pages,
  currentPageId,
  roomTitle,
  subject,
  classCode,
  aiSettings,
  providerLabel,
  onShareToClass,
  onClose,
}) => {
  const [scope, setScope] = useState<Scope>(pages.length > 1 ? 'all' : 'current');
  const [includePractice, setIncludePractice] = useState(true);
  const [includeAnswers, setIncludeAnswers] = useState(true);
  const [includeSnapshots, setIncludeSnapshots] = useState(true);
  const [focus, setFocus] = useState('');
  const [stage, setStage] = useState<Stage>('setup');
  const [handout, setHandout] = useState<LessonHandout | null>(null);
  const [snapshots, setSnapshots] = useState<Array<{ title: string; dataUrl: string }>>([]);
  const [error, setError] = useState<string | null>(null);
  const [shared, setShared] = useState(false);
  const [copied, setCopied] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  const selectedPages = scope === 'all' ? pages : pages.filter((p) => p.id === currentPageId);

  useEffect(() => () => abortRef.current?.abort(), []);
  useEffect(() => {
    dialogRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const generate = async () => {
    if (selectedPages.length === 0) return;
    setStage('loading');
    setError(null);
    setShared(false);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const [contactSheet, shots] = await Promise.all([
        buildContactSheet(selectedPages),
        includeSnapshots
          ? Promise.all(selectedPages.slice(0, 12).map(async (p) => ({ title: p.title, dataUrl: await renderPageImage(p, 900) })))
          : Promise.resolve([]),
      ]);
      const res = await fetch('/api/ai/handout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          pages: selectedPages.map(collectHandoutPage),
          imageBase64: contactSheet,
          includePractice,
          focus: focus.trim() || undefined,
          subject,
          roomTitle,
          provider: aiSettings.provider,
          geminiKey: aiSettings.geminiKey,
          geminiModel: aiSettings.geminiModel,
          anthropicKey: aiSettings.anthropicKey,
          anthropicModel: aiSettings.anthropicModel,
        }),
      });
      const data = (await res.json()) as { handout?: LessonHandout; error?: string };
      if (!res.ok || !data.handout) throw new Error(data.error || tr('Could not build the handout.'));
      setHandout(data.handout);
      setSnapshots(shots);
      setStage('ready');
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      setError(said(err, tr('Could not build the handout.')));
      setStage('setup');
    } finally {
      abortRef.current = null;
    }
  };

  const printOpts = () => ({
    subject,
    classCode,
    includeAnswers,
    snapshots: includeSnapshots ? snapshots : undefined,
  });

  const copyText = async () => {
    if (!handout) return;
    try {
      await navigator.clipboard.writeText(handoutToMarkdown(handout, includeAnswers));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  const share = () => {
    if (!handout || !onShareToClass) return;
    onShareToClass(handoutToNotesArtifact(handout, snapshots[0]?.dataUrl));
    setShared(true);
  };

  const secondaryBtn =
    'inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm sm:p-6">
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="handout-title"
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-modal focus:outline-none"
      >
        <header className="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800">
              <FileText className="h-[18px] w-[18px]" />
            </span>
            <div>
              <h2 id="handout-title" className="text-base font-bold text-slate-900">
                {tr('Lesson handout')}
              </h2>
              <p className="text-xs text-slate-600">
                {tr('Turns the board into revision notes students can take home ·')}{' '}{providerLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tr('Close')}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-200 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto custom-scrollbar" aria-live="polite">
          {stage !== 'ready' && (
            <div className="space-y-4 p-5">
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{tr('Slides to include')}</div>
                <div className="flex gap-1 rounded-lg bg-slate-100 p-1" role="radiogroup" aria-label={tr('Slides to include')}>
                  {(
                    [
                      { id: 'all', label: tr('All slides ({pagesCount})', { pagesCount: pages.length }) },
                      { id: 'current', label: tr('This slide only') },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={scope === opt.id}
                      disabled={stage === 'loading'}
                      onClick={() => setScope(opt.id)}
                      className={`h-8 flex-1 rounded-md px-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                        scope === opt.id ? 'bg-white text-slate-900 shadow-surface' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-2 sm:grid-cols-3">
                <Toggle label={tr('Practice questions')} hint={tr('3–5, rising difficulty')} checked={includePractice} onChange={setIncludePractice} />
                <Toggle label={tr('Answer key')} hint={tr('On its own last page')} checked={includeAnswers} onChange={setIncludeAnswers} />
                <Toggle label={tr('Board pictures')} hint={tr('Slides as an appendix')} checked={includeSnapshots} onChange={setIncludeSnapshots} />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="handout-focus" className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  {tr('Note for the AI (optional)')}
                </label>
                <input
                  id="handout-focus"
                  value={focus}
                  onChange={(e) => setFocus(e.target.value)}
                  maxLength={200}
                  disabled={stage === 'loading'}
                  placeholder={tr('e.g. for students who missed the lesson; keep it to one page')}
                  className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-sm text-slate-900 placeholder:text-slate-500 focus:border-indigo-600 focus:bg-white focus:outline-none"
                />
              </div>

              {error && (
                <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {stage === 'loading' && (
                <div className="flex items-center gap-3 rounded-xl border border-violet-200 bg-violet-50/70 px-3 py-3 text-xs font-medium text-violet-800">
                  <ThinkingOrb size={24} tone="violet" />
                  {tn(selectedPages.length, 'Reading {n} slide and writing the handout…', 'Reading {n} slides and writing the handout…')}
                </div>
              )}
            </div>
          )}

          {stage === 'ready' && handout && (
            <article className="space-y-5 bg-slate-100 p-3 sm:p-5">
              <div className="space-y-5 rounded-xl bg-white p-5 shadow-surface sm:p-7">
                <header className="border-b-2 border-slate-900 pb-3">
                  <h3 className="text-xl font-bold leading-tight text-slate-900">{handout.title}</h3>
                  <p className="mt-1 text-xs text-slate-600">
                    {[subject, new Date(handout.createdAt).toLocaleDateString()].filter(Boolean).join(' · ')}
                  </p>
                </header>
                {handout.overview && <p className="text-sm leading-relaxed text-slate-800">{renderRichMathText(handout.overview)}</p>}

                {handout.sections.map((s, i) => (
                  <section key={i} className="space-y-2">
                    <h4 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                      <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-indigo-600 text-[11px] text-white">
                        {i + 1}
                      </span>
                      {s.heading}
                    </h4>
                    {s.points.length > 0 && (
                      <ul className="list-disc space-y-1 pl-9 text-sm leading-relaxed text-slate-800">
                        {s.points.map((p, j) => (
                          <li key={j}>{renderRichMathText(p)}</li>
                        ))}
                      </ul>
                    )}
                    {s.formulas.map((f, j) => (
                      <div
                        key={j}
                        className="ml-8 overflow-x-auto rounded-md border-l-4 border-indigo-600 bg-indigo-50 px-3 py-1.5 text-indigo-950"
                        dangerouslySetInnerHTML={{ __html: latexToHtml(f, { display: true }) }}
                      />
                    ))}
                  </section>
                ))}

                {handout.keyTerms.length > 0 && (
                  <section className="rounded-lg border border-slate-200 p-3.5">
                    <h4 className="mb-2 text-sm font-bold text-slate-900">{tr('Key terms')}</h4>
                    <dl className="grid gap-x-5 gap-y-2 sm:grid-cols-2">
                      {handout.keyTerms.map((k, i) => (
                        <div key={i}>
                          <dt className="text-sm font-semibold text-slate-900">{k.term}</dt>
                          <dd className="text-xs leading-relaxed text-slate-700">{renderRichMathText(k.definition)}</dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                )}

                {handout.takeaways.length > 0 && (
                  <section className="rounded-lg border border-emerald-200 bg-emerald-50 p-3.5">
                    <h4 className="mb-1.5 text-sm font-bold text-emerald-900">{tr('Remember')}</h4>
                    <ul className="list-disc space-y-1 pl-5 text-sm text-emerald-950">
                      {handout.takeaways.map((t, i) => (
                        <li key={i}>{renderRichMathText(t)}</li>
                      ))}
                    </ul>
                  </section>
                )}

                {handout.practice.length > 0 && (
                  <section className="space-y-2">
                    <h4 className="text-sm font-bold text-slate-900">{tr('Check your understanding')}</h4>
                    <ol className="list-decimal space-y-2 pl-5 text-sm text-slate-800">
                      {handout.practice.map((p, i) => (
                        <li key={i}>
                          {renderRichMathText(p.question)}
                          {includeAnswers && <div className="mt-0.5 text-xs text-slate-600">{tr('Answer:')}{' '}{renderRichMathText(p.answer)}</div>}
                        </li>
                      ))}
                    </ol>
                  </section>
                )}

                {includeSnapshots && snapshots.length > 0 && (
                  <section className="space-y-2">
                    <h4 className="text-sm font-bold text-slate-900">{tr('From the board')}</h4>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {snapshots.map((s, i) => (
                        <figure key={i} className="overflow-hidden rounded-md border border-slate-200">
                          <img src={s.dataUrl} alt={slideCaption(i, s.title)} className="block w-full" />
                          <figcaption className="truncate px-2 py-1 text-[11px] font-medium text-slate-600">
                            {slideCaption(i, s.title)}
                          </figcaption>
                        </figure>
                      ))}
                    </div>
                  </section>
                )}
                <p className="text-[11px] text-slate-500">{tr('Written by')}{' '}{handout.providerUsed.replace(/\s*\(.+\)$/, '')}</p>
              </div>
            </article>
          )}
        </div>

        <footer className="flex flex-wrap items-center gap-2 border-t border-slate-200 bg-white px-5 py-3">
          {stage !== 'ready' ? (
            <>
              <GenerateButton
                tone="emerald"
                loading={stage === 'loading'}
                disabled={selectedPages.length === 0}
                onClick={() => void generate()}
                icon={<FileText className="h-4 w-4" />}
                className="flex-1 sm:flex-none"
              >
                {tr('Write handout')}
              </GenerateButton>
              {stage === 'loading' && (
                <button
                  type="button"
                  onClick={() => {
                    abortRef.current?.abort();
                    setStage('setup');
                  }}
                  className={secondaryBtn}
                >
                  {tr('Cancel')}
                </button>
              )}
            </>
          ) : (
            handout && (
              <>
                <GenerateButton
                  tone="emerald"
                  onClick={() => openPrintableHandout(handout, printOpts())}
                  icon={<Printer className="h-4 w-4" />}
                >
                  {tr('Print / Save PDF')}
                </GenerateButton>
                {onShareToClass && (
                  <button
                    type="button"
                    onClick={share}
                    disabled={shared}
                    className={`${secondaryBtn} ${shared ? 'border-emerald-200 text-emerald-700' : ''}`}
                    title={tr('Send to every student as Notes with flashcards')}
                  >
                    {shared ? <Check className="h-3.5 w-3.5" /> : <Send className="h-3.5 w-3.5 text-indigo-600" />}
                    {shared ? tr('Shared with class') : tr('Share with class')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    downloadFile(
                      `${slugify(handout.title)}.md`,
                      handoutToMarkdown(handout, includeAnswers),
                      'text/markdown;charset=utf-8'
                    )
                  }
                  className={secondaryBtn}
                >
                  <Download className="h-3.5 w-3.5" />
                  {tr('.md')}
                </button>
                <button type="button" onClick={() => void copyText()} className={secondaryBtn}>
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <ClipboardCopy className="h-3.5 w-3.5" />}
                  {copied ? tr('Copied') : tr('Copy')}
                </button>
                <button
                  type="button"
                  onClick={() => setStage('setup')}
                  className={`${secondaryBtn} sm:ml-auto`}
                  title={tr('Change options and write again')}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {tr('Write again')}
                </button>
              </>
            )
          )}
        </footer>
      </div>
    </div>
  );
};
