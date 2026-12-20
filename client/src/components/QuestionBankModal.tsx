import { renderRichMathText } from '../utils/richMath';
import React, { useEffect, useState } from 'react';
import { QuestionBankItem, QuickPoll, QuizArtifact } from '@shared/types';
import {
  CheckSquare,
  Flame,
  Loader2,
  Plus,
  Rocket,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { t } from '../i18n';

interface QuestionBankModalProps {
  isOpen: boolean;
  courseId?: string | null;
  defaultSubject?: string;
  roomCode?: string;
  activePoll?: QuickPoll | null;
  confusionHotspotTopic?: string;
  onClose: () => void;
  onLaunchExitTicket?: (artifact: QuizArtifact) => void;
}

export const QuestionBankModal: React.FC<QuestionBankModalProps> = ({
  isOpen,
  courseId = null,
  defaultSubject = t('General STEM'),
  roomCode,
  activePoll,
  confusionHotspotTopic,
  onClose,
  onLaunchExitTicket,
}) => {
  const [items, setItems] = useState<QuestionBankItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [launching, setLaunching] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const [prompt, setPrompt] = useState('');
  const [topic, setTopic] = useState(defaultSubject);
  const [optText, setOptText] = useState(t('Option A,Option B,Option C,Option D'));
  const [correctIndex, setCorrectIndex] = useState(0);
  const [explanation, setExplanation] = useState('');
  const [saving, setSaving] = useState(false);

  const loadItems = async () => {
    setLoading(true);
    try {
      const qs = courseId ? `?courseId=${encodeURIComponent(courseId)}` : '';
      const res = await fetch(`/api/question-bank${qs}`);
      if (res.ok) {
        const d = await res.json();
        setItems(d.items || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setTopic(defaultSubject);
    void loadItems();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, courseId, defaultSubject, onClose]);

  if (!isOpen) return null;

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSaveManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || saving) return;
    setSaving(true);
    try {
      const opts = optText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch('/api/question-bank', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseId,
          subject: defaultSubject,
          topic: topic.trim() || defaultSubject,
          prompt: prompt.trim(),
          type: opts.length >= 2 ? 'mcq' : 'short',
          options: opts.length >= 2 ? opts : undefined,
          correctIndex: opts.length >= 2 ? Math.min(correctIndex, opts.length - 1) : undefined,
          sampleAnswer: opts[correctIndex] || 'Key derivation step verified.',
          explanation: explanation.trim() || 'Grounded in live classroom instruction.',
          sourceKind: 'manual',
        }),
      });
      if (res.ok) {
        setPrompt('');
        setExplanation('');
        setBanner(t('Saved question to Course Question Bank!'));
        await loadItems();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleCapturePoll = async () => {
    if (!activePoll) return;
    const res = await fetch('/api/question-bank', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        courseId,
        subject: defaultSubject,
        topic: `${defaultSubject} Poll`,
        prompt: activePoll.question,
        type: 'mcq',
        options: activePoll.options.map((o) => o.label),
        correctIndex: 0,
        sampleAnswer: activePoll.options[0]?.label || '',
        explanation: 'Captured directly from classroom quick poll.',
        sourceKind: 'poll',
      }),
    });
    if (res.ok) {
      setBanner(t('Captured live poll into Question Bank!'));
      await loadItems();
    }
  };

  const handleCaptureHotspot = async () => {
    if (!confusionHotspotTopic) return;
    const res = await fetch('/api/question-bank', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        courseId,
        subject: defaultSubject,
        topic: confusionHotspotTopic,
        prompt: `Exit Check (${confusionHotspotTopic}): Which common mistake should you check first when solving "${confusionHotspotTopic}"?`,
        type: 'mcq',
        options: [
          'Sign convention & independent axis decomposition',
          'Skip units during intermediate algebra',
          'Treat instantaneous apex speed as zero overall',
          'Ignore boundary conditions given in the stem',
        ],
        correctIndex: 0,
        sampleAnswer: 'Sign convention & independent axis decomposition',
        explanation: `Targeted check generated from classroom confusion pins on "${confusionHotspotTopic}".`,
        sourceKind: 'hotspot',
      }),
    });
    if (res.ok) {
      setBanner(t('Generated exit question for hotspot "{confusionHotspotTopic}"!', { confusionHotspotTopic }));
      await loadItems();
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/question-bank/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      await loadItems();
    }
  };

  const handleLaunchTicket = async () => {
    if (!roomCode || !onLaunchExitTicket || launching) return;
    setLaunching(true);
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(roomCode)}/launch-exit-ticket`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          itemIds: Array.from(selectedIds),
          title: t('Live Exit Ticket — {defaultSubject}', { defaultSubject }),
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.artifact) {
          onLaunchExitTicket(data.artifact);
          onClose();
        }
      }
    } finally {
      setLaunching(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="question-bank-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-modal"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
          <div>
            <h2 id="question-bank-title" className="text-sm font-bold text-slate-900">
              {t('Exit-Ticket & Course Question Bank (')}{items.length})
            </h2>
            <p className="text-xs text-slate-600">
              {t('Save polls, confusion hotspot checks, or custom problems for live Exit Tickets & Study Lab pulls.')}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {roomCode && onLaunchExitTicket && (
              <button
                type="button"
                disabled={launching}
                onClick={() => void handleLaunchTicket()}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                {launching ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Rocket className="h-3.5 w-3.5" />
                )}
                <span>
                  {selectedIds.size > 0
                    ? t('Launch Exit Ticket ({size})', { size: selectedIds.size })
                    : t('Launch Exit Ticket')}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={t('Close question bank')}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 custom-scrollbar">
          {banner && (
            <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800">
              <span>{banner}</span>
              <button type="button" onClick={() => setBanner(null)}>
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Quick 1-Click Capture Pills */}
          {(activePoll || confusionHotspotTopic) && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50/60 p-3">
              <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-700">
                {t('1-Click Capture:')}
              </span>
              {activePoll && (
                <button
                  type="button"
                  onClick={() => void handleCapturePoll()}
                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-indigo-200 bg-white px-2.5 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>{t('Save Active Poll')}</span>
                </button>
              )}
              {confusionHotspotTopic && (
                <button
                  type="button"
                  onClick={() => void handleCaptureHotspot()}
                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-50"
                >
                  <Flame className="h-3 w-3" />
                  <span>{t('Turn Hotspot "')}{confusionHotspotTopic}{t('" into Check')}</span>
                </button>
              )}
            </div>
          )}

          {/* Add Question Form */}
          <form
            onSubmit={(e) => void handleSaveManual(e)}
            className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5"
          >
            <div className="text-xs font-semibold text-slate-900">{t('Add Bank Question')}</div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <input
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder={t('Topic tag')}
                className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs focus:border-indigo-600 focus:outline-none"
              />
              <input
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={t('Enter question stem...')}
                required
                className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs sm:col-span-2 focus:border-indigo-600 focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <input
                value={optText}
                onChange={(e) => setOptText(e.target.value)}
                placeholder={t('Comma-separated MCQ options')}
                className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs sm:col-span-2 focus:border-indigo-600 focus:outline-none"
              />
              <select
                value={correctIndex}
                onChange={(e) => setCorrectIndex(Number(e.target.value))}
                className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs focus:border-indigo-600 focus:outline-none"
              >
                <option value={0}>{t('Correct: Option 1')}</option>
                <option value={1}>{t('Correct: Option 2')}</option>
                <option value={2}>{t('Correct: Option 3')}</option>
                <option value={3}>{t('Correct: Option 4')}</option>
              </select>
            </div>
            <div className="flex gap-2">
              <input
                value={explanation}
                onChange={(e) => setExplanation(e.target.value)}
                placeholder={t('Optional short explanation shown after grading')}
                className="h-8 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs focus:border-indigo-600 focus:outline-none"
              />
              <button
                type="submit"
                disabled={saving || !prompt.trim()}
                className="inline-flex h-8 items-center gap-1 rounded-lg bg-indigo-600 px-3 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{t('Save to Bank')}</span>
              </button>
            </div>
          </form>

          {/* Saved Items List */}
          {loading ? (
            <div className="flex items-center justify-center py-8 text-xs text-slate-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-indigo-600" />
              {t('Loading question bank...')}
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500">
              {t('No banked questions yet. Save a live poll, confusion hotspot, missed Study Lab question, or add one above!')}
            </div>
          ) : (
            <div className="space-y-2">
              {items.map((item) => {
                const picked = selectedIds.has(item.id);
                return (
                  <div
                    key={item.id}
                    className={`flex items-start gap-2.5 rounded-xl border p-3 transition ${
                      picked ? 'border-emerald-300 bg-emerald-50/40' : 'border-slate-200 bg-white'
                    }`}
                  >
                    {roomCode && (
                      <button
                        type="button"
                        onClick={() => toggleSelect(item.id)}
                        className="mt-0.5 text-emerald-700"
                        aria-label={t('Select {prompt}', { prompt: item.prompt })}
                      >
                        {picked ? (
                          <CheckSquare className="h-4 w-4" />
                        ) : (
                          <Square className="h-4 w-4 text-slate-400" />
                        )}
                      </button>
                    )}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-semibold">
                        <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-indigo-700 uppercase">
                          {item.sourceKind.replace('_', ' ')}
                        </span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-700">
                          {item.topic}
                        </span>
                      </div>
                      <div className="text-xs font-semibold text-slate-900">{item.prompt}</div>
                      {item.options && item.options.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {item.options.map((opt, oi) => (
                            <span
                              key={oi}
                              className={`rounded-md border px-2 py-0.5 text-[10px] ${
                                item.correctIndex === oi
                                  ? 'border-emerald-200 bg-emerald-50 font-semibold text-emerald-800'
                                  : 'border-slate-200 bg-slate-50 text-slate-600'
                              }`}
                            >
                              {renderRichMathText(opt)}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDelete(item.id)}
                      title={t('Remove from Question Bank')}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
