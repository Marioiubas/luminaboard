import React, { useEffect, useMemo, useRef, useState } from 'react';
import katex from 'katex';
import { SupportedLanguage, TutorMessage } from '@shared/types';
import {
  BookmarkCheck,
  BookmarkPlus,
  Crop,
  Globe,
  Loader2,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { t } from '../i18n';

function renderMathText(text: string): React.ReactNode {
  const parts = text.split(/(\$\$[^$]+\$\$|\$[^$]+\$)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('$$') && part.endsWith('$$') && part.length > 4) {
      const expr = part.slice(2, -2);
      try {
        const html = katex.renderToString(expr, { throwOnError: false, displayMode: true });
        return <span key={idx} dangerouslySetInnerHTML={{ __html: html }} className="my-1 block overflow-x-auto" />;
      } catch {
        return <span key={idx}>{part}</span>;
      }
    }
    if (part.startsWith('$') && part.endsWith('$') && part.length > 2) {
      const expr = part.slice(1, -1);
      try {
        const html = katex.renderToString(expr, { throwOnError: false, displayMode: false });
        return <span key={idx} dangerouslySetInnerHTML={{ __html: html }} className="mx-0.5" />;
      } catch {
        return <span key={idx}>{part}</span>;
      }
    }
    return <span key={idx}>{part}</span>;
  });
}

function getStarterPrompts(subject?: string): string[] {
  const s = (subject || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (s.includes('phys') || s.includes('φυσικ')) {
    return [
      t('Walk me through the variables on the board'),
      t('What common mistake should I watch out for here?'),
      t('Give me a quick intuition check on this law'),
    ];
  }
  if (s.includes('math') || s.includes('calc') || s.includes('alg') || s.includes('μαθηματ') || s.includes('αλγεβρ') || s.includes('γεωμετρ') || s.includes('αναλυσ')) {
    return [
      t('Explain the step between the last two lines'),
      t('How do I know which formula applies here?'),
      t('Give me a simpler practice example first'),
    ];
  }
  if (s.includes('chem') || s.includes('bio') || s.includes('χημει') || s.includes('βιολογ')) {
    return [
      t('Break down this mechanism step by step'),
      t('How do these key terms connect together?'),
      t('Quiz me with one quick check-in question'),
    ];
  }
  return [
    t('Summarize the key idea on this slide simply'),
    t('Walk me through the hardest step here'),
    t('Give me one quick check-in question'),
  ];
}

interface StudentTutorPanelProps {
  roomCode: string;
  subject?: string;
  language?: SupportedLanguage;
  messages: TutorMessage[];
  pendingCapture?: { imageDataUrl: string; extractedText: string } | null;
  lassoActive: boolean;
  onToggleLasso: () => void;
  onClearPendingCapture: () => void;
  onAddMessage: (msg: TutorMessage) => void;
  onSaveToNotebook: (text: string) => void;
}

export const StudentTutorPanel: React.FC<StudentTutorPanelProps> = ({
  roomCode,
  subject,
  language = 'en',
  messages,
  pendingCapture,
  lassoActive,
  onToggleLasso,
  onClearPendingCapture,
  onAddMessage,
  onSaveToNotebook,
}) => {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const starterPrompts = useMemo(() => getStarterPrompts(subject), [subject]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, loading]);

  const sendQuestion = async (rawQuestion: string) => {
    const q =
      rawQuestion.trim() ||
      (pendingCapture ? t('Can you walk me through this part of the board step by step?') : '');
    if (!q || loading) return;

    const userMsg: TutorMessage = {
      id: `tm-${Math.random().toString(36).slice(2, 9)}`,
      role: 'student',
      text: q,
      createdAt: Date.now(),
      thumbnail: pendingCapture?.imageDataUrl,
    };
    onAddMessage(userMsg);
    const cap = pendingCapture;
    onClearPendingCapture();
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/ai/tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomCode,
          language,
          question: q,
          imageBase64: cap?.imageDataUrl,
          extractedText: cap?.extractedText,
          history: [...messages, userMsg].slice(-6),
        }),
      });
      const data = (await res.json()) as {
        reply?: string;
        guidingQuestion?: string;
        guardrailTriggered?: boolean;
      };
      const fullReply = [
        data.reply || t('Let’s look at the core variables on the board together.'),
        data.guidingQuestion ? `\n\nCheck-in: ${data.guidingQuestion}` : '',
      ].join('');
      onAddMessage({
        id: `tm-${Math.random().toString(36).slice(2, 9)}`,
        role: 'tutor',
        text: fullReply,
        createdAt: Date.now(),
      });
    } catch {
      onAddMessage({
        id: `tm-${Math.random().toString(36).slice(2, 9)}`,
        role: 'tutor',
        text: t('Could not reach the AI Tutor right now—try asking again in a moment.'),
        createdAt: Date.now(),
      });
    } finally {
      setLoading(false);
    }
  };

  const askTutor = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendQuestion(input);
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Compact Socratic Header */}
      <div className="shrink-0 rounded-xl border border-slate-200 bg-white p-3 space-y-2 shadow-surface">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
            <Sparkles className="h-4 w-4 text-emerald-700" />
            <span>{t('Socratic AI Tutor')}</span>
          </div>
          <div className="flex items-center gap-1.5">
            {language !== 'en' && (
              <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold uppercase text-indigo-700">
                <Globe className="h-3 w-3" />
                {language}
              </span>
            )}
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
              <ShieldCheck className="h-3 w-3" />
              {t('Private')}
            </span>
          </div>
        </div>
        <p className="text-xs leading-relaxed text-slate-600">
          {t('Step-by-step guidance without interrupting class or spoiling active quizzes.')}
        </p>
        <button
          type="button"
          onClick={onToggleLasso}
          className={`inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition ${
            lassoActive
              ? 'border-emerald-700 bg-emerald-700 text-white shadow-surface'
              : 'border-slate-300 bg-slate-50 text-slate-800 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800'
          }`}
        >
          <Crop className="h-3.5 w-3.5" />
          <span>{lassoActive ? t('Drag a box on the board...') : t('Lasso Part of Board')}</span>
        </button>
      </div>

      {/* Scrollable Chat Thread */}
      <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar space-y-2.5 py-3 pr-0.5">
        {messages.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5 shadow-surface">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              {t('Quick Starters')}
            </div>
            <div className="space-y-1.5">
              {starterPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={loading}
                  onClick={() => void sendQuestion(prompt)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs font-medium text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-900 disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-500">
              {t('Or lasso any diagram or equation on the board to ask about it directly.')}
            </p>
          </div>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className={`rounded-xl px-3 py-2.5 text-[13px] leading-relaxed space-y-2 ${
                m.role === 'student'
                  ? 'ml-5 bg-slate-900 text-white'
                  : 'mr-1 border border-slate-200 bg-white text-slate-800 shadow-surface'
              }`}
            >
              {m.thumbnail && (
                <img
                  src={m.thumbnail}
                  alt={t('Selected board snippet')}
                  className="max-h-24 w-full rounded-lg border border-slate-200 bg-white object-contain"
                />
              )}
              <div className="whitespace-pre-wrap">{renderMathText(m.text)}</div>
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    m.role === 'student' ? 'text-slate-400' : 'text-slate-500'
                  }`}
                >
                  {new Date(m.createdAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
                {m.role === 'tutor' && (
                  <button
                    type="button"
                    onClick={() => {
                      onSaveToNotebook(m.text);
                      setSavedId(m.id);
                      window.setTimeout(() => setSavedId(null), 1800);
                    }}
                    className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-50"
                  >
                    {savedId === m.id ? (
                      <>
                        <BookmarkCheck className="h-3.5 w-3.5" />
                        <span>{t('Saved to Notes')}</span>
                      </>
                    ) : (
                      <>
                        <BookmarkPlus className="h-3.5 w-3.5" />
                        <span>{t('Save to Notes')}</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          ))
        )}
        {loading && (
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 shadow-surface">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-700" />
            <span>{t('Thinking of a helpful hint...')}</span>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Pinned Bottom Composer */}
      <div className="shrink-0 border-t border-slate-200 bg-slate-50 pt-2.5 space-y-2">
        {pendingCapture && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-2">
            <img
              src={pendingCapture.imageDataUrl}
              alt={t('Captured board region')}
              className="h-10 w-16 rounded-lg border border-emerald-200 bg-white object-cover"
            />
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-semibold text-emerald-900">
                {t('Board snippet attached')}
              </div>
              <div className="text-[11px] text-emerald-700">{t('Ask a question or press Send')}</div>
            </div>
            <button
              type="button"
              onClick={onClearPendingCapture}
              aria-label={t('Remove board snippet')}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-emerald-800 transition hover:bg-emerald-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <form onSubmit={(e) => void askTutor(e)} className="flex items-center gap-1.5">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t('Ask your private AI tutor...')}
            className="h-9 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-[13px] text-slate-900 placeholder-slate-500 outline-none transition focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15"
          />
          <button
            type="submit"
            disabled={loading || (!input.trim() && !pendingCapture)}
            aria-label={t('Send message to AI tutor')}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-700 text-white shadow-surface transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
