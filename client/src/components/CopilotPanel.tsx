import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import katex from 'katex';
import {
  AISettings,
  CopilotBlock,
  CopilotMode,
  CopilotResponse,
  Point,
} from '@shared/types';
import {
  AlertTriangle,
  BookOpenCheck,
  Check,
  ClipboardCopy,
  FilePlus2,
  FileText,
  HelpCircle,
  Layers3,
  Lightbulb,
  ListChecks,
  MessageCircleQuestion,
  PanelTop,
  PenLine,
  ScanEye,
  Send,
  Shapes,
  Sparkles,
  Trash2,
  TriangleAlert,
  Wand2,
} from 'lucide-react';
import { CaptureResult } from './WhiteboardCanvas';
import { GenerateButton } from './fx/GenerateButton';
import { LumenField } from './fx/LumenField';
import { ThinkingOrb } from './fx/ThinkingOrb';
import { responseToPlainText } from '../utils/boardComposer';
import { t as tr, tx } from '../i18n';

export interface CopilotPendingRequest {
  nonce: number;
  mode: CopilotMode;
  capture: CaptureResult;
  question?: string;
  /** Board point beside the lasso selection, used for "Place beside selection". */
  anchor?: Point;
}

interface ThreadEntry {
  id: string;
  prompt: string;
  mode: CopilotMode;
  usedBoard: boolean;
  thumbnail?: string;
  anchor?: Point;
  response?: CopilotResponse;
  error?: string;
  placed?: 'board' | 'new-slide';
}

interface CopilotPanelProps {
  audience: 'teacher' | 'student';
  subject: string;
  roomTitle: string;
  aiSettings: AISettings;
  providerLabel: string;
  getBoardContext: () => CaptureResult | null;
  transcriptSnippet?: string;
  pendingRequest?: CopilotPendingRequest | null;
  /** Returns where the answer ended up so the card can say so. */
  onPlaceOnBoard: (response: CopilotResponse, anchor?: Point) => 'board' | 'new-slide' | undefined | void;
  onAddAsSlide?: (response: CopilotResponse) => void;
  onBuildSlides?: (response: CopilotResponse) => void;
  onMakeQuiz?: (response: CopilotResponse) => void;
  onOpenSettings?: () => void;
  /** Whole-board tools: group sticky notes by theme, turn the lesson into a handout. */
  onGroupStickies?: () => void;
  onMakeHandout?: () => void;
}

const QUICK_ACTIONS: Array<{
  mode: Exclude<CopilotMode, 'chat'>;
  label: string;
  icon: React.ReactNode;
  teacherOnly?: boolean;
}> = [
  { mode: 'explain', label: tr('Explain simply'), icon: <Lightbulb className="h-3.5 w-3.5" /> },
  { mode: 'solve', label: tr('Worked solution'), icon: <ListChecks className="h-3.5 w-3.5" /> },
  { mode: 'hint', label: tr('Hint ladder'), icon: <HelpCircle className="h-3.5 w-3.5" /> },
  { mode: 'examples', label: tr('Real-world examples'), icon: <ScanEye className="h-3.5 w-3.5" /> },
  { mode: 'misconceptions', label: tr('Misconceptions'), icon: <TriangleAlert className="h-3.5 w-3.5" /> },
  { mode: 'warmup', label: tr('Warm-up questions'), icon: <MessageCircleQuestion className="h-3.5 w-3.5" /> },
  { mode: 'outline', label: tr('Lesson → slides'), icon: <Layers3 className="h-3.5 w-3.5" />, teacherOnly: true },
];

const MODE_LABEL: Record<CopilotMode, string> = {
  chat: tr('Question'),
  explain: tr('Explain simply'),
  solve: tr('Worked solution'),
  hint: tr('Hint ladder'),
  examples: 'Real-world examples',
  misconceptions: tr('Misconceptions'),
  warmup: 'Warm-up questions',
  outline: tr('Lesson outline'),
};

function renderLatex(latex: string): string {
  try {
    return katex.renderToString(latex, { throwOnError: false, displayMode: true });
  } catch {
    return latex.replace(/[<>&]/g, '');
  }
}

const BlockView: React.FC<{ block: CopilotBlock; stepIndex: number }> = ({ block, stepIndex }) => {
  if (block.type === 'math') {
    return (
      <div
        className="overflow-x-auto rounded-lg border border-indigo-100 bg-indigo-50/60 px-2.5 py-1.5 text-indigo-950"
        dangerouslySetInnerHTML={{ __html: renderLatex(block.content) }}
      />
    );
  }
  if (block.type === 'heading') {
    return <div className="pt-1 text-xs font-bold text-slate-900">{block.content}</div>;
  }
  if (block.type === 'bullet') {
    return (
      <div className="flex gap-1.5 text-xs leading-relaxed text-slate-700">
        <span aria-hidden="true" className="mt-[7px] h-1 w-1 flex-shrink-0 rounded-full bg-indigo-500" />
        <span>{block.content}</span>
      </div>
    );
  }
  if (block.type === 'step') {
    const isHint = /^hint \d+:/i.test(block.content);
    return (
      <div className="flex gap-2 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-xs leading-relaxed text-sky-950">
        {!isHint && (
          <span className="flex h-4 w-4 flex-shrink-0 items-center justify-center rounded-full bg-sky-600 font-mono text-[10px] font-bold text-white">
            {stepIndex}
          </span>
        )}
        <span>{block.content}</span>
      </div>
    );
  }
  if (block.type === 'question') {
    return (
      <div className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs leading-relaxed text-amber-950">
        <HelpCircle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-amber-700" />
        <span>{block.content}</span>
      </div>
    );
  }
  return <p className="text-xs leading-relaxed text-slate-700">{block.content}</p>;
};

const ResponseCard: React.FC<{
  entry: ThreadEntry;
  audience: 'teacher' | 'student';
  onPlace: () => void;
  onAddSlide?: () => void;
  onBuildSlides?: () => void;
  onMakeQuiz?: () => void;
  onFollowUp: (text: string) => void;
}> = ({ entry, audience, onPlace, onAddSlide, onBuildSlides, onMakeQuiz, onFollowUp }) => {
  const [copied, setCopied] = useState(false);
  const response = entry.response;
  if (!response) return null;
  let stepCounter = 0;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(responseToPlainText(response));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  const actionClass =
    'inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500';

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-surface space-y-2.5">
      <div className="flex items-start justify-between gap-2">
        <h4 className="text-sm font-semibold leading-snug text-slate-900">{response.title}</h4>
        <span className="flex-shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
          {response.providerUsed.replace(/\s*\(.+\)$/, '')}
        </span>
      </div>

      <div className="space-y-1.5">
        {response.blocks.map((block, i) => {
          if (block.type === 'step' && !/^hint \d+:/i.test(block.content)) stepCounter += 1;
          return <BlockView key={i} block={block} stepIndex={stepCounter} />;
        })}
      </div>

      {response.slides && response.slides.length > 0 && onBuildSlides && (
        <GenerateButton size="sm" tone="violet" fullWidth onClick={onBuildSlides} icon={<Layers3 className="h-3.5 w-3.5" />}>
          {tr('Build')}{' '}{response.slides.length}{' '}{tr('slides from this plan')}
        </GenerateButton>
      )}

      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" onClick={onPlace} className={`${actionClass} ${entry.placed ? 'border-emerald-200 text-emerald-700' : ''}`}>
          {entry.placed ? <Check className="h-3.5 w-3.5" /> : <PenLine className="h-3.5 w-3.5 text-indigo-600" />}
          {entry.placed === 'new-slide'
            ? tr('Added on a new slide')
            : entry.placed
            ? tr('On board')
            : entry.anchor
            ? tr('Place beside selection')
            : tr('Place on board')}
        </button>
        {onAddSlide && (
          <button type="button" onClick={onAddSlide} className={actionClass} title={tr('Add this answer as a new slide')}>
            <FilePlus2 className="h-3.5 w-3.5 text-indigo-600" />
            {tr('New slide')}
          </button>
        )}
        {audience === 'teacher' && onMakeQuiz && (
          <button type="button" onClick={onMakeQuiz} className={actionClass} title={tr('Generate a live quiz from this answer')}>
            <BookOpenCheck className="h-3.5 w-3.5 text-emerald-700" />
            {tr('Quiz it')}
          </button>
        )}
        <button type="button" onClick={copy} className={actionClass} aria-live="polite">
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <ClipboardCopy className="h-3.5 w-3.5" />}
          {copied ? tr('Copied') : tr('Copy')}
        </button>
      </div>

      {response.followUps.length > 0 && (
        <div className="flex flex-wrap gap-1 border-t border-slate-100 pt-2">
          {response.followUps.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => onFollowUp(f)}
              className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-medium text-indigo-700 transition-colors hover:bg-indigo-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              {f}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export const CopilotPanel: React.FC<CopilotPanelProps> = ({
  audience,
  subject,
  roomTitle,
  aiSettings,
  providerLabel,
  getBoardContext,
  transcriptSnippet,
  pendingRequest,
  onPlaceOnBoard,
  onAddAsSlide,
  onBuildSlides,
  onMakeQuiz,
  onOpenSettings,
  onGroupStickies,
  onMakeHandout,
}) => {
  const [thread, setThread] = useState<ThreadEntry[]>([]);
  const [input, setInput] = useState('');
  const [useBoard, setUseBoard] = useState(true);
  const [loading, setLoading] = useState(false);
  const lastPendingNonce = useRef<number | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const history = useMemo(
    () =>
      thread
        .filter((t) => t.response)
        .slice(-3)
        .flatMap((t) => [
          { role: 'user' as const, text: t.prompt },
          { role: 'assistant' as const, text: t.response ? responseToPlainText(t.response) : '' },
        ]),
    [thread]
  );

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [thread.length, loading]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const run = useCallback(
    async (mode: CopilotMode, question: string, capture: CaptureResult | null, anchor?: Point) => {
      if (loading) return;
      const entryId = `t-${Date.now()}`;
      const prompt = question.trim() || MODE_LABEL[mode];
      setThread((prev) => [
        ...prev,
        { id: entryId, prompt, mode, usedBoard: Boolean(capture), thumbnail: capture?.imageDataUrl, anchor },
      ]);
      setLoading(true);
      const controller = new AbortController();
      abortRef.current = controller;
      try {
        const res = await fetch('/api/ai/copilot', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            mode,
            question: question.trim() || undefined,
            imageBase64: capture?.imageDataUrl,
            extractedText: capture?.extractedText,
            subject,
            roomTitle,
            audience,
            transcriptSnippet,
            history,
            provider: aiSettings.provider,
            geminiKey: aiSettings.geminiKey,
            geminiModel: aiSettings.geminiModel,
            anthropicKey: aiSettings.anthropicKey,
            anthropicModel: aiSettings.anthropicModel,
          }),
        });
        const data = (await res.json()) as { response?: CopilotResponse; error?: string };
        if (!res.ok || !data.response) throw new Error(data.error || tr('Copilot could not answer.'));
        setThread((prev) => prev.map((t) => (t.id === entryId ? { ...t, response: data.response } : t)));
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setThread((prev) =>
          prev.map((t) =>
            t.id === entryId ? { ...t, error: err instanceof Error ? err.message : tr('Copilot could not answer.') } : t
          )
        );
      } finally {
        setLoading(false);
        abortRef.current = null;
      }
    },
    [loading, subject, roomTitle, audience, transcriptSnippet, history, aiSettings]
  );

  // Requests coming from the AI Lasso (Explain / Solve / Hint on a selection)
  useEffect(() => {
    if (!pendingRequest || pendingRequest.nonce === lastPendingNonce.current) return;
    lastPendingNonce.current = pendingRequest.nonce;
    void run(pendingRequest.mode, pendingRequest.question || '', pendingRequest.capture, pendingRequest.anchor);
  }, [pendingRequest, run]);

  const ask = (mode: CopilotMode, question = '') => {
    const capture = useBoard ? getBoardContext() : null;
    void run(mode, question, capture);
  };

  const submit = () => {
    const q = input.trim();
    if (!q || loading) return;
    setInput('');
    ask('chat', q);
  };

  const markPlaced = (id: string, where: 'board' | 'new-slide') =>
    setThread((prev) => prev.map((t) => (t.id === id ? { ...t, placed: where } : t)));

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      {/* Header with animated AnimatedWebs Lumen Field */}
      <div className="relative isolate overflow-hidden rounded-xl border border-indigo-200/70 shadow-surface">
        <LumenField className="absolute inset-0 -z-10" speed={0.6} />
        <div className="absolute inset-0 -z-10 bg-white/55" />
        <div className="p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/80 shadow-surface">
                {loading ? <ThinkingOrb size={22} tone="violet" /> : <Sparkles className="h-4 w-4 text-violet-600" />}
              </span>
              <div>
                <div className="text-sm font-bold text-slate-900">
                  {audience === 'teacher' ? tr('Teaching Copilot') : tr('Study Copilot')}
                </div>
                <button
                  type="button"
                  onClick={onOpenSettings}
                  disabled={!onOpenSettings}
                  className="text-[11px] font-medium text-indigo-700 hover:underline disabled:no-underline"
                  title={tr('AI provider settings')}
                >
                  {providerLabel}
                </button>
              </div>
            </div>
            {thread.length > 0 && (
              <button
                type="button"
                onClick={() => setThread([])}
                disabled={loading}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-white/70 hover:text-slate-900 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                title={tr('Clear conversation')}
                aria-label={tr('Clear conversation')}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={useBoard}
            onClick={() => setUseBoard((v) => !v)}
            className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
              useBoard ? 'border-indigo-200 bg-white/85 text-indigo-800' : 'border-slate-200 bg-white/70 text-slate-600'
            }`}
          >
            <span className="flex items-center gap-1.5">
              <PanelTop className="h-3.5 w-3.5" />
              {useBoard ? tr('Reading the current slide') : tr('Not reading the board')}
              {transcriptSnippet && useBoard ? tr(' + recent speech') : ''}
            </span>
            <span className={`h-4 w-7 rounded-full p-0.5 transition-colors ${useBoard ? 'bg-indigo-600' : 'bg-slate-300'}`}>
              <span
                className={`block h-3 w-3 rounded-full bg-white shadow transition-transform ${useBoard ? 'translate-x-3' : ''}`}
              />
            </span>
          </button>

          {/* Full grid until the conversation starts, then a compact scrollable row */}
          <div
            className={
              thread.length === 0
                ? 'grid grid-cols-2 gap-1.5'
                : '-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 custom-scrollbar'
            }
          >
            {QUICK_ACTIONS.filter((a) => audience === 'teacher' || !a.teacherOnly).map((a) => (
              <button
                key={a.mode}
                type="button"
                disabled={loading}
                onClick={() => ask(a.mode)}
                className={`flex h-8 items-center gap-1.5 rounded-lg border border-white/80 bg-white/80 px-2 text-left text-[11px] font-semibold text-slate-800 shadow-surface transition-colors hover:border-indigo-200 hover:bg-white disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                  thread.length === 0 ? '' : 'flex-shrink-0 whitespace-nowrap'
                }`}
              >
                <span className="text-indigo-600">{a.icon}</span>
                <span className={thread.length === 0 ? 'truncate' : ''}>{a.label}</span>
              </button>
            ))}
          </div>

          {(onGroupStickies || onMakeHandout) && (
            <div className="grid grid-cols-2 gap-1.5" role="group" aria-label={tr('Whole-board tools')}>
              {onGroupStickies && (
                <button
                  type="button"
                  onClick={onGroupStickies}
                  className="flex h-8 min-w-0 items-center justify-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/90 px-2 text-[11px] font-semibold text-amber-900 shadow-surface transition-colors hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  <Shapes className="h-3.5 w-3.5 flex-shrink-0" />
                  <span className="truncate">{tr('Group stickies')}</span>
                </button>
              )}
              {onMakeHandout && (
                <button
                  type="button"
                  onClick={onMakeHandout}
                  className="flex h-8 min-w-0 items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/90 px-2 text-[11px] font-semibold text-emerald-900 shadow-surface transition-colors hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  <FileText className="h-3.5 w-3.5 flex-shrink-0" />
                  <span className="truncate">{tr('Lesson handout')}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Conversation */}
      <div ref={scrollRef} className="min-h-[120px] flex-1 space-y-3 overflow-y-auto custom-scrollbar pr-0.5" aria-live="polite">
        {thread.length === 0 && !loading && (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white/70 p-4 text-xs leading-relaxed text-slate-600 space-y-2">
            <div className="flex items-center gap-1.5 font-semibold text-slate-900">
              <Wand2 className="h-3.5 w-3.5 text-violet-600" />{' '}{tr('Ask anything about this lesson')}
            </div>
            <p>
              {tx('Pick a quick action, type a question, or drag the {aiLasso} over a problem and choose Explain, Solve or Hint. Answers can be placed straight onto the board.', { aiLasso: <strong className="font-semibold text-slate-900">{tr('AI Lasso')}</strong> })}
            </p>
          </div>
        )}

        {thread.map((entry) => (
          <div key={entry.id} className="space-y-2">
            <div className="ml-6 flex items-start justify-end gap-2">
              <div className="rounded-xl rounded-tr-sm bg-slate-900 px-3 py-2 text-xs leading-relaxed text-white">
                {entry.prompt}
                {entry.usedBoard && (
                  <span className="mt-1 block text-[10px] font-medium text-slate-300">{tr('with board context')}</span>
                )}
              </div>
              {entry.thumbnail && (
                <img
                  src={entry.thumbnail}
                  alt={tr('Board region sent to the Copilot')}
                  className="h-10 w-14 flex-shrink-0 rounded-md border border-slate-200 bg-white object-cover"
                />
              )}
            </div>
            {entry.error && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
                <span>{entry.error}</span>
              </div>
            )}
            {entry.response && (
              <ResponseCard
                entry={entry}
                audience={audience}
                onPlace={() => {
                  const where = onPlaceOnBoard(entry.response!, entry.anchor);
                  markPlaced(entry.id, where === 'new-slide' ? 'new-slide' : 'board');
                }}
                onAddSlide={onAddAsSlide ? () => onAddAsSlide(entry.response!) : undefined}
                onBuildSlides={onBuildSlides ? () => onBuildSlides(entry.response!) : undefined}
                onMakeQuiz={onMakeQuiz ? () => onMakeQuiz(entry.response!) : undefined}
                onFollowUp={(text) => ask('chat', text)}
              />
            )}
            {!entry.response && !entry.error && loading && (
              <div className="flex items-center gap-2.5 rounded-xl border border-violet-200 bg-violet-50/70 px-3 py-2.5 text-xs font-medium text-violet-800">
                <ThinkingOrb size={20} tone="violet" />
                {tr('Thinking about')}{' '}{entry.usedBoard ? tr('your board') : tr('your question')}…
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="rounded-xl border border-slate-200 bg-white p-2 shadow-surface space-y-2"
      >
        <label htmlFor="copilot-input" className="sr-only">
          {tr('Ask the Copilot')}
        </label>
        <textarea
          id="copilot-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
          rows={2}
          placeholder={
            audience === 'teacher'
              ? tr('e.g. “Give me a harder version of this problem”')
              : tr('e.g. “Why does the ball keep moving sideways at the top?”')
          }
          className="w-full resize-none rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-900 placeholder:text-slate-500 focus:border-indigo-600 focus:bg-white focus:outline-none"
        />
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-slate-500">{tr('Enter to send · Shift+Enter new line')}</span>
          <GenerateButton type="submit" size="sm" loading={loading} disabled={!input.trim()} icon={<Send className="h-3.5 w-3.5" />}>
            {tr('Ask')}
          </GenerateButton>
        </div>
      </form>
    </div>
  );
};
