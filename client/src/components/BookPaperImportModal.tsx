import React, { useState } from 'react';
import {
  AISettings,
  BoardBackground,
  BoardPage,
  ImportedSource,
  QuizArtifact,
} from '@shared/types';
import { loadAISettings } from '../utils/aiSettingsStorage';
import {
  extractPdfTextPages,
  importPdfFile,
  ImportedSlidePayload,
  inspectPdfFile,
} from '../utils/pdfImporter';
import {
  BookOpen,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  FileText,
  Globe,
  Layers,
  Loader2,
  SlidersHorizontal,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { t, tx } from '../i18n';
import { said } from '../utils/said';
import { Dialog } from './Dialog';

const PAPERS = ['cornell', 'split', 'dots', 'grid', 'white'] as const;
const paperName = (paper: BoardBackground): string =>
  ({ cornell: t('Cornell Note Layout'), split: t('Split Compare Canvas'), dots: t('Dotted Grid'), grid: t('Math Graph Paper'), white: t('Clean White') } as Partial<Record<BoardBackground, string>>)[paper] ?? paper;

export interface SmartSourceImportResult {
  source: ImportedSource;
  pages: BoardPage[];
  quizArtifact?: QuizArtifact;
}

interface BookPaperImportModalProps {
  isOpen: boolean;
  subjectDefault?: string;
  aiSettings?: AISettings;
  onClose: () => void;
  onImportImageSlides: (pages: ImportedSlidePayload[]) => void;
  onImportSmartSlides: (result: SmartSourceImportResult) => void;
}

function formatPagesToRange(pages: number[]): string {
  if (pages.length === 0) return '';
  const sorted = [...new Set(pages)].sort((a, b) => a - b);
  const ranges: string[] = [];
  let start = sorted[0];
  let prev = sorted[0];
  for (let i = 1; i < sorted.length; i += 1) {
    if (sorted[i] === prev + 1) {
      prev = sorted[i];
    } else {
      ranges.push(start === prev ? `${start}` : `${start}-${prev}`);
      start = sorted[i];
      prev = sorted[i];
    }
  }
  ranges.push(start === prev ? `${start}` : `${start}-${prev}`);
  return ranges.join(', ');
}

function parsePageRange(input: string, maxPages: number): number[] {
  const result = new Set<number>();
  const tokens = input.split(/[,;\s]+/).filter(Boolean);
  for (const token of tokens) {
    const match = /^(\d+)-(\d+)$/.exec(token);
    if (match) {
      const a = Math.max(1, Math.min(maxPages, Number(match[1])));
      const b = Math.max(1, Math.min(maxPages, Number(match[2])));
      const [lo, hi] = a <= b ? [a, b] : [b, a];
      for (let p = lo; p <= hi; p += 1) {
        result.add(p);
        if (result.size >= 24) break;
      }
    } else if (/^\d+$/.test(token)) {
      const n = Number(token);
      if (n >= 1 && n <= maxPages) result.add(n);
    }
    if (result.size >= 24) break;
  }
  return Array.from(result).sort((a, b) => a - b);
}

export const BookPaperImportModal: React.FC<BookPaperImportModalProps> = ({
  isOpen,
  subjectDefault = 'STEM / General',
  aiSettings,
  onClose,
  onImportImageSlides,
  onImportSmartSlides,
}) => {
  const [tab, setTab] = useState<'pdf' | 'url' | 'excerpt'>('pdf');
  const [background, setBackground] = useState<BoardBackground>('cornell');
  const [includeQuiz, setIncludeQuiz] = useState(true);
  const [subject, setSubject] = useState(subjectDefault);
  const [optionsExpanded, setOptionsExpanded] = useState(true);

  // PDF state
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfTitle, setPdfTitle] = useState('');
  const [pdfNumPages, setPdfNumPages] = useState(0);
  const [selectedPages, setSelectedPages] = useState<number[]>([]);
  const [pageRangeInput, setPageRangeInput] = useState('');
  const [pdfMode, setPdfMode] = useState<'smart' | 'visual'>('smart');

  // URL / arXiv state
  const [urlInput, setUrlInput] = useState('');
  const [fetchedTitle, setFetchedTitle] = useState('');
  const [fetchedAuthors, setFetchedAuthors] = useState('');
  const [fetchedText, setFetchedText] = useState('');

  // Excerpt state
  const [excerptTitle, setExcerptTitle] = useState('');
  const [excerptText, setExcerptText] = useState('');

  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const settings = aiSettings || loadAISettings();
  const isVisualPdfOnly = tab === 'pdf' && pdfMode === 'visual';

  const applySelectedPages = (pages: number[]) => {
    setSelectedPages(pages);
    setPageRangeInput(formatPagesToRange(pages));
  };

  const handleSelectPdf = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setBusy(t('Inspecting PDF pages...'));
    try {
      const info = await inspectPdfFile(file);
      setPdfFile(file);
      setPdfTitle(info.title);
      setPdfNumPages(info.numPages);
      const initialCount = Math.min(4, info.numPages);
      const initialPages = Array.from({ length: initialCount }, (_, i) => i + 1);
      applySelectedPages(initialPages);
    } catch (err) {
      setError(said(err, t('Could not read PDF file.')));
    } finally {
      setBusy(null);
    }
  };

  const togglePageNum = (num: number) => {
    const next = selectedPages.includes(num)
      ? selectedPages.filter((p) => p !== num)
      : [...selectedPages, num].sort((a, b) => a - b);
    applySelectedPages(next);
  };

  const handleRangeChange = (raw: string) => {
    setPageRangeInput(raw);
    if (pdfNumPages > 0) {
      const parsed = parsePageRange(raw, pdfNumPages);
      if (parsed.length > 0 || raw.trim() === '') {
        setSelectedPages(parsed);
      }
    }
  };

  const handleProcessPdf = async () => {
    if (!pdfFile) {
      setError(t('Please choose a PDF file first.'));
      return;
    }
    const pagesToUse = selectedPages.length > 0 ? selectedPages : [1];
    setError(null);

    if (pdfMode === 'visual') {
      setBusy(t('Rendering {pagesToUseCount} PDF page(s) to board canvas...', { pagesToUseCount: pagesToUse.length }));
      try {
        const slides = await importPdfFile(pdfFile, 12, pagesToUse);
        const bgSlides = slides.map((s) => ({ ...s, background }));
        onImportImageSlides(bgSlides);
        onClose();
      } catch (err) {
        setError(said(err, t('PDF rendering failed.')));
      } finally {
        setBusy(null);
      }
      return;
    }

    setBusy(t('Extracting text & building Smart Cornell Slides...'));
    try {
      const extracted = await extractPdfTextPages(pdfFile, pagesToUse);
      const combinedText = extracted.pageTexts
        .map((p) => `[Page ${p.pageNum}] ${p.text}`)
        .join('\n\n')
        .trim();

      if (!combinedText) {
        setError(
          t('No selectable text found on the chosen PDF pages (it may be a scanned image). Switch to "Visual PDF Pages" mode to annotate the scanned pages directly!')
        );
        setBusy(null);
        return;
      }

      const res = await fetch('/api/ai/source-to-board', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'pdf',
          title: pdfTitle || extracted.title,
          rawText: combinedText,
          pageCount: pagesToUse.length,
          subject,
          background,
          includeQuiz,
          provider: settings.provider,
          geminiKey: settings.geminiKey,
          geminiModel: settings.geminiModel,
          anthropicKey: settings.anthropicKey,
          anthropicModel: settings.anthropicModel,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t('Smart slide generation failed.'));
      onImportSmartSlides(data as SmartSourceImportResult);
      onClose();
    } catch (err) {
      setError(said(err, t('Failed to build smart slides from PDF.')));
    } finally {
      setBusy(null);
    }
  };

  const handleFetchUrl = async () => {
    if (!urlInput.trim()) {
      setError(t('Enter an https:// article, textbook chapter, or arXiv link first.'));
      return;
    }
    setError(null);
    setBusy(t('Fetching & parsing source link...'));
    try {
      const res = await fetch('/api/sources/fetch-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: urlInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t('Could not fetch URL.'));
      setFetchedTitle(data.sourceText.title || t('Web Source'));
      setFetchedAuthors(data.sourceText.authors || '');
      setFetchedText(data.sourceText.rawText || '');
    } catch (err) {
      setError(said(err, t('URL fetch failed.')));
    } finally {
      setBusy(null);
    }
  };

  const handleBuildFromText = async (kind: 'url' | 'excerpt') => {
    const title = (kind === 'url' ? fetchedTitle : excerptTitle).trim();
    const rawText = (kind === 'url' ? fetchedText : excerptText).trim();
    if (!title || !rawText) {
      setError(t('Both a title and reading text are required.'));
      return;
    }
    setError(null);
    setBusy(t('Synthesizing structured whiteboard slides + tutor context...'));
    try {
      const res = await fetch('/api/ai/source-to-board', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind,
          title,
          rawText,
          url: kind === 'url' ? urlInput.trim() : undefined,
          authors: kind === 'url' ? fetchedAuthors.trim() || undefined : undefined,
          subject,
          background,
          includeQuiz,
          provider: settings.provider,
          geminiKey: settings.geminiKey,
          geminiModel: settings.geminiModel,
          anthropicKey: settings.anthropicKey,
          anthropicModel: settings.anthropicModel,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t('Failed to build slides.'));
      onImportSmartSlides(data as SmartSourceImportResult);
      onClose();
    } catch (err) {
      setError(said(err, t('Smart slide generation failed.')));
    } finally {
      setBusy(null);
    }
  };

  const canPrimarySubmit =
    !busy &&
    ((tab === 'pdf' && Boolean(pdfFile)) ||
      (tab === 'url' && Boolean(fetchedText.trim() && fetchedTitle.trim())) ||
      (tab === 'excerpt' && Boolean(excerptTitle.trim() && excerptText.trim())));

  const primaryLabel =
    busy ||
    (tab === 'pdf'
      ? pdfMode === 'smart'
        ? t('Build Smart Slides from PDF')
        : t('Import Selected Visual Pages')
      : tab === 'url'
      ? t('Convert Link to Board Slides')
      : t('Synthesize Teaching Slides'));

  const handlePrimarySubmit = () => {
    if (tab === 'pdf') {
      void handleProcessPdf();
    } else if (tab === 'url') {
      void handleBuildFromText('url');
    } else {
      void handleBuildFromText('excerpt');
    }
  };

  return (
    <Dialog onClose={onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-modal">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-700">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {t('Import Book, PDF or Research Paper')}
              </h2>
              <p className="text-xs text-slate-600">
                {t('Turn chapters, papers, or PDFs into editable whiteboard slides, equations & AI Tutor grounding.')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
            aria-label={t('Close importer')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Source Type Tabs */}
        <div className="flex gap-1 overflow-x-auto whitespace-nowrap border-b border-slate-200 bg-slate-50 px-5 pt-2">
          {[
            { id: 'pdf' as const, label: t('PDF / Textbook'), icon: FileText },
            { id: 'url' as const, label: t('Web / arXiv Link'), icon: Globe },
            { id: 'excerpt' as const, label: t('Paste Excerpt'), icon: BookOpen },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setError(null);
                }}
                className={`inline-flex h-10 items-center gap-2 border-b-2 px-3.5 text-xs font-semibold transition ${
                  active
                    ? 'border-indigo-600 text-indigo-700'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body — Source First, Contextual Options Below */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          {tab === 'pdf' && (
            <div className="space-y-4">
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center transition hover:border-indigo-400 hover:bg-indigo-50/40">
                <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl border border-indigo-200 bg-white text-indigo-600 shadow-surface">
                  <Upload className="h-5 w-5" />
                </div>
                <span className="text-sm font-semibold text-slate-900">
                  {pdfFile ? pdfFile.name : t('Choose a Textbook Chapter or Paper PDF')}
                </span>
                <span className="mt-1 text-xs text-slate-500">
                  {t('Parsed locally in your browser — pick exact pages to synthesize or annotate')}
                </span>
                <input
                  type="file"
                  accept="application/pdf"
                  className="hidden"
                  onChange={(e) => void handleSelectPdf(e.target.files?.[0])}
                />
              </label>

              {pdfNumPages > 0 && (
                <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800">
                      {tx('Select Pages {part}', { part: <span className="font-mono tabular-nums text-slate-500">
                        ({selectedPages.length} of {pdfNumPages})
                      </span> })}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          applySelectedPages(
                            Array.from({ length: Math.min(8, pdfNumPages) }, (_, i) => i + 1)
                          )
                        }
                        className="h-7 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                      >
                        {t('First')}{' '}{Math.min(8, pdfNumPages)}
                      </button>
                      <button
                        type="button"
                        onClick={() => applySelectedPages([1])}
                        className="h-7 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                      >
                        {t('Page 1 Only')}
                      </button>
                    </div>
                  </div>

                  {/* Page Range Input for Large Textbooks */}
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="pdf-page-range"
                      className="shrink-0 text-xs font-medium text-slate-600"
                    >
                      {t('Page range:')}
                    </label>
                    <input
                      id="pdf-page-range"
                      type="text"
                      value={pageRangeInput}
                      onChange={(e) => handleRangeChange(e.target.value)}
                      placeholder={t('e.g. 1-4, 7 (max {pdfNumPages})', { pdfNumPages })}
                      className="h-8 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs text-slate-900 placeholder-slate-400 outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/15"
                    />
                  </div>

                  <div className="flex max-h-24 flex-wrap gap-1.5 overflow-y-auto custom-scrollbar">
                    {Array.from({ length: Math.min(30, pdfNumPages) }, (_, i) => i + 1).map((p) => {
                      const active = selectedPages.includes(p);
                      return (
                        <button
                          key={p}
                          type="button"
                          onClick={() => togglePageNum(p)}
                          className={`h-7 rounded-lg px-2.5 font-mono text-xs font-semibold tabular-nums transition ${
                            active
                              ? 'bg-indigo-600 text-white shadow-surface'
                              : 'border border-slate-200 bg-white text-slate-600 hover:border-indigo-300 hover:text-slate-900'
                          }`}
                        >
                          p.{p}
                        </button>
                      );
                    })}
                    {pdfNumPages > 30 && (
                      <span className="self-center text-xs text-slate-500">
                        +{pdfNumPages - 30}{' '}{t('more (use page range above)')}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => setPdfMode('smart')}
                      className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition ${
                        pdfMode === 'smart'
                          ? 'border-indigo-600 bg-indigo-50 ring-1 ring-indigo-600/20'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
                      <div>
                        <div className="text-xs font-semibold text-slate-900">
                          {t('Smart AI Cornell Slides')}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-600">
                          {t('Extracts concepts, KaTeX math & discussion prompts onto structured slides.')}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPdfMode('visual')}
                      className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition ${
                        pdfMode === 'visual'
                          ? 'border-indigo-600 bg-indigo-50 ring-1 ring-indigo-600/20'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <Layers className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                      <div>
                        <div className="text-xs font-semibold text-slate-900">{t('Visual PDF Pages')}</div>
                        <div className="mt-0.5 text-xs text-slate-600">
                          {t('Renders each selected PDF page directly on the canvas for ink annotation.')}
                        </div>
                      </div>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'url' && (
            <div className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  {t('Book Chapter, Encyclopedia Article, or arXiv Paper URL')}
                </label>
                <div className="flex gap-2">
                  <input aria-label={t('Book Chapter, Encyclopedia Article, or arXiv Paper URL')}
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    placeholder="https://arxiv.org/abs/1706.03762 or https://openstax.org/..."
                    className="h-9 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-[13px] text-slate-900 placeholder-slate-500 outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/15"
                  />
                  <button
                    type="button"
                    disabled={Boolean(busy)}
                    onClick={() => void handleFetchUrl()}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-4 text-xs font-semibold text-slate-800 transition hover:bg-slate-100 disabled:opacity-50"
                  >
                    {busy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
                    ) : (
                      <Globe className="h-3.5 w-3.5 text-indigo-600" />
                    )}
                    <span>{t('Fetch')}</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setUrlInput('https://arxiv.org/abs/1706.03762')}
                  className="mt-1.5 text-xs font-medium text-indigo-700 hover:underline"
                >
                  {t('Try sample arXiv paper (Attention Is All You Need)')}
                </button>
              </div>

              {fetchedText && (
                <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <input
                    value={fetchedTitle}
                    onChange={(e) => setFetchedTitle(e.target.value)}
                    placeholder={t('Source Title')}
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 outline-none focus:border-indigo-600"
                  />
                  {fetchedAuthors && (
                    <div className="text-xs text-slate-600">{t('Authors:')}{' '}{fetchedAuthors}</div>
                  )}
                  <textarea
                    value={fetchedText}
                    onChange={(e) => setFetchedText(e.target.value)}
                    rows={5}
                    className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-xs text-slate-800 outline-none focus:border-indigo-600"
                  />
                </div>
              )}
            </div>
          )}

          {tab === 'excerpt' && (
            <div className="space-y-3">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  {t('Book Chapter or Reading Title')}
                </label>
                <input aria-label={t('Book Chapter or Reading Title')}
                  value={excerptTitle}
                  onChange={(e) => setExcerptTitle(e.target.value)}
                  placeholder={t('e.g. Chapter 4: Newton\'s Second Law & Friction')}
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-[13px] text-slate-900 placeholder-slate-500 outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/15"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  {t('Paste Textbook Paragraphs, Problem Set, or Paper Abstract')}
                </label>
                <textarea aria-label={t('Paste Textbook Paragraphs, Problem Set, or Paper Abstract')}
                  value={excerptText}
                  onChange={(e) => setExcerptText(e.target.value)}
                  rows={6}
                  placeholder={t('Paste any passage here — equations like F = ma or v(t) = v0 + at are automatically surfaced...')}
                  className="w-full rounded-lg border border-slate-300 bg-white p-3 text-[13px] text-slate-900 placeholder-slate-500 outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/15"
                />
              </div>
            </div>
          )}

          {/* Contextual Collapsible Output Options */}
          <div className="rounded-xl border border-slate-200 bg-slate-50">
            <button
              type="button"
              onClick={() => setOptionsExpanded((v) => !v)}
              className="flex min-h-10 w-full items-center justify-between gap-3 px-4 py-2 text-left text-xs font-semibold text-slate-700 transition hover:text-slate-900"
            >
              <span className="inline-flex items-center gap-2">
                <SlidersHorizontal className="h-3.5 w-3.5 text-slate-500" />
                <span>
                  {isVisualPdfOnly ? t('Canvas Backdrop Option') : t('Slide & Quiz Output Options')}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-500">
                <span className="text-right font-normal">
                  {isVisualPdfOnly
                    ? paperName(background)
                    : [subject, paperName(background), includeQuiz ? t('with a quiz') : ''].filter(Boolean).join(' · ')}
                </span>
                {optionsExpanded ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </span>
            </button>

            {optionsExpanded && (
              <div
                className={`grid grid-cols-1 gap-3 border-t border-slate-200 p-4 ${
                  isVisualPdfOnly ? 'sm:grid-cols-1' : 'sm:grid-cols-3'
                }`}
              >
                {!isVisualPdfOnly && (
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      {t('Course Subject')}
                    </label>
                    <input aria-label={t('Course Subject')}
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      className="h-8 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 outline-none focus:border-indigo-600"
                      placeholder={t('e.g. Calculus II')}
                    />
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    {isVisualPdfOnly ? t('Visual Backdrop Paper') : t('Slide Paper Style')}
                  </label>
                  <select
                    aria-label={isVisualPdfOnly ? t('Visual Backdrop Paper') : t('Slide Paper Style')}
                    value={background}
                    onChange={(e) => setBackground(e.target.value as BoardBackground)}
                    className="h-8 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 outline-none focus:border-indigo-600"
                  >
                    {PAPERS.map((p) => <option key={p} value={p}>{paperName(p)}</option>)}
                  </select>
                </div>

                {!isVisualPdfOnly && (
                  <label className="flex h-8 cursor-pointer items-center gap-2 self-end rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800">
                    <input
                      type="checkbox"
                      checked={includeQuiz}
                      onChange={(e) => setIncludeQuiz(e.target.checked)}
                      className="h-3.5 w-3.5 rounded accent-indigo-600"
                    />
                    <span>{t('Auto-generate Quiz')}</span>
                  </label>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Sticky Contextual Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            {t('Cancel')}
          </button>
          <button
            type="button"
            disabled={!canPrimarySubmit}
            onClick={handlePrimarySubmit}
            className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-5 text-xs font-semibold text-white shadow-surface transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : tab === 'url' ? (
              <CheckSquare className="h-4 w-4" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            <span>{primaryLabel}</span>
          </button>
        </div>
      </div>
    </Dialog>
  );
};
