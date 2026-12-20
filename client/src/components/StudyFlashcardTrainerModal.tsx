import React, { useEffect, useMemo, useState } from 'react';
import { FlashcardConfidence, StudyFlashcard, StudySpace } from '@shared/types';
import { renderRichMathText } from '../utils/richMath';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Layers,
  Loader2,
  Plus,
  RotateCw,
  Sparkles,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { t, tx } from '../i18n';

interface StudyFlashcardTrainerModalProps {
  isOpen: boolean;
  space: StudySpace;
  onClose: () => void;
  onUpdateCards: (cards: StudyFlashcard[]) => void;
  onFlagGap: (topic: string, description: string) => void;
  onGenerateMore: () => Promise<void>;
  generating: boolean;
}

export const StudyFlashcardTrainerModal: React.FC<StudyFlashcardTrainerModalProps> = ({
  isOpen,
  space,
  onClose,
  onUpdateCards,
  onFlagGap,
  onGenerateMore,
  generating,
}) => {
  const allCards = space.flashcards || [];
  const [filterMode, setFilterMode] = useState<'due' | 'all' | 'review'>('all');
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newTopic, setNewTopic] = useState('');
  const [newFront, setNewFront] = useState('');
  const [newBack, setNewBack] = useState('');
  const [flaggedBanner, setFlaggedBanner] = useState<string | null>(null);

  const nowTs = Date.now();
  const isDueCard = (c: StudyFlashcard) => !c.nextReviewAt || c.nextReviewAt <= nowTs;

  const dueCount = useMemo(
    () => allCards.filter((c) => !c.nextReviewAt || c.nextReviewAt <= Date.now()).length,
    [allCards]
  );

  const visibleCards = useMemo(() => {
    const rank = (c: StudyFlashcard) => {
      if (c.confidence === 'again') return 0;
      if (c.confidence === 'new') return 1;
      if (!c.nextReviewAt || c.nextReviewAt <= Date.now()) return 2;
      if (c.confidence === 'hard') return 3;
      return 4;
    };
    const pool =
      filterMode === 'due'
        ? allCards.filter((c) => !c.nextReviewAt || c.nextReviewAt <= Date.now())
        : filterMode === 'review'
        ? allCards.filter((c) => c.confidence !== 'good' && c.confidence !== 'easy')
        : [...allCards];
    return [...pool].sort((a, b) => rank(a) - rank(b));
  }, [allCards, filterMode]);

  useEffect(() => {
    if (index >= visibleCards.length && visibleCards.length > 0) {
      setIndex(visibleCards.length - 1);
    }
  }, [visibleCards.length, index]);

  const currentCard = visibleCards[index] || null;

  const stats = useMemo(() => {
    const mastered = allCards.filter(
      (c) => c.confidence === 'good' || c.confidence === 'easy'
    ).length;
    const learning = allCards.filter((c) => c.confidence === 'hard').length;
    const review = allCards.length - mastered - learning;
    return { mastered, learning, review };
  }, [allCards]);

  const rateCard = (rating: FlashcardConfidence) => {
    if (!currentCard) return;
    const intervalMap: Record<FlashcardConfidence, number> = {
      new: 0,
      again: 0,
      hard: 10,
      good: 1440,
      easy: 5760,
    };
    const intervalMinutes = intervalMap[rating];
    const now = Date.now();
    const updated = allCards.map((c) =>
      c.id === currentCard.id
        ? {
            ...c,
            confidence: rating,
            reviewCount: (c.reviewCount || 0) + 1,
            lastReviewedAt: now,
            intervalMinutes,
            nextReviewAt: now + intervalMinutes * 60_000,
          }
        : c
    );
    onUpdateCards(updated);
    setFlipped(false);
    setShowHint(false);
    if (index < visibleCards.length - 1) {
      setIndex((i) => i + 1);
    } else {
      setIndex(0);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === ' ' && currentCard) {
        e.preventDefault();
        setFlipped((v) => !v);
      } else if (e.key === 'ArrowRight' && visibleCards.length > 1) {
        setFlipped(false);
        setShowHint(false);
        setIndex((i) => (i + 1) % visibleCards.length);
      } else if (e.key === 'ArrowLeft' && visibleCards.length > 1) {
        setFlipped(false);
        setShowHint(false);
        setIndex((i) => (i - 1 + visibleCards.length) % visibleCards.length);
      } else if (flipped && currentCard) {
        if (e.key === '1') rateCard('again');
        if (e.key === '2') rateCard('hard');
        if (e.key === '3') rateCard('good');
        if (e.key === '4') rateCard('easy');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose, currentCard, flipped, visibleCards.length]);

  if (!isOpen) return null;

  const handleAddManualCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFront.trim() || !newBack.trim()) return;
    const card: StudyFlashcard = {
      id: `fc-${Math.random().toString(36).slice(2, 9)}`,
      topic: newTopic.trim() || space.subject,
      front: newFront.trim(),
      back: newBack.trim(),
      confidence: 'new',
      reviewCount: 0,
    };
    onUpdateCards([card, ...allCards]);
    setNewTopic('');
    setNewFront('');
    setNewBack('');
    setShowAddForm(false);
    setFilterMode('all');
    setIndex(0);
    setFlipped(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="flashcard-trainer-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-modal"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-600">
              <Layers className="h-4 w-4" />
            </div>
            <div>
              <h2 id="flashcard-trainer-title" className="text-sm font-bold text-slate-900">
                {t('Active-Recall Flashcards Studio')}
              </h2>
              <p className="text-xs text-slate-600">
                {tx('{title} · Press {space} to flip · {part} to rate confidence', { title: space.title, space: <kbd className="font-mono font-semibold">Space</kbd>, part: <kbd className="font-mono font-semibold">1–4</kbd> })}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={generating}
              onClick={() => void onGenerateMore()}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {generating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              <span>{generating ? t('Generating...') : t('AI Generate Cards')}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{t('Add Card')}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('Close flashcard trainer')}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Mastery Summary Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-5 py-2.5 text-xs">
          <div className="flex items-center gap-2">
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-800">
              {stats.mastered}{' '}{t('Mastered')}
            </span>
            <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 font-semibold text-amber-800">
              {stats.learning}{' '}{t('Learning')}
            </span>
            <span className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-700">
              {stats.review}{' '}{t('Need Review')}
            </span>
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-0.5">
            <button
              type="button"
              onClick={() => {
                setFilterMode('due');
                setIndex(0);
                setFlipped(false);
              }}
              className={`h-7 rounded-md px-2.5 text-[11px] font-semibold transition ${
                filterMode === 'due' ? 'bg-white text-slate-900 shadow-surface' : 'text-slate-600'
              }`}
            >
              {t('Due Now (')}{dueCount})
            </button>
            <button
              type="button"
              onClick={() => {
                setFilterMode('all');
                setIndex(0);
                setFlipped(false);
              }}
              className={`h-7 rounded-md px-2.5 text-[11px] font-semibold transition ${
                filterMode === 'all' ? 'bg-white text-slate-900 shadow-surface' : 'text-slate-600'
              }`}
            >
              {t('All (')}{allCards.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setFilterMode('review');
                setIndex(0);
                setFlipped(false);
              }}
              className={`h-7 rounded-md px-2.5 text-[11px] font-semibold transition ${
                filterMode === 'review' ? 'bg-white text-slate-900 shadow-surface' : 'text-slate-600'
              }`}
            >
              {t('Need Review (')}{allCards.length - stats.mastered})
            </button>
          </div>
        </div>

        {/* Optional Add Card Form */}
        {showAddForm && (
          <form
            onSubmit={handleAddManualCard}
            className="border-b border-slate-200 bg-slate-50 p-4 space-y-2.5"
          >
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <input
                value={newTopic}
                onChange={(e) => setNewTopic(e.target.value)}
                placeholder={t('Topic (e.g. {subject})', { subject: space.subject })}
                className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs focus:border-indigo-600 focus:outline-none"
              />
              <input
                value={newFront}
                onChange={(e) => setNewFront(e.target.value)}
                placeholder={t('Question or prompt ($...$ math supported)')}
                required
                className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs sm:col-span-2 focus:border-indigo-600 focus:outline-none"
              />
            </div>
            <div className="flex gap-2">
              <input
                value={newBack}
                onChange={(e) => setNewBack(e.target.value)}
                placeholder={t('Answer / key equation')}
                required
                className="h-8 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs focus:border-indigo-600 focus:outline-none"
              />
              <button
                type="submit"
                className="h-8 rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                {t('Save Card')}
              </button>
            </div>
          </form>
        )}

        {/* Active Card Stage */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {flaggedBanner && (
            <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-800">
              <span>{flaggedBanner}</span>
              <button type="button" onClick={() => setFlaggedBanner(null)}>
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {visibleCards.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center space-y-3">
              <Sparkles className="mx-auto h-8 w-8 text-indigo-600" />
              <div className="text-sm font-semibold text-slate-900">
                {allCards.length === 0
                  ? t('No flashcards built yet')
                  : t('Every card in this deck is Mastered!')}
              </div>
              <p className="mx-auto max-w-md text-xs text-slate-600">
                {allCards.length === 0
                  ? t('Generate active-recall flashcards automatically from your imported lesson notes, formulas, and open knowledge gaps.')
                  : t('Switch to All Cards above to review mastered topics or generate fresh challenge cards.')}
              </p>
              <button
                type="button"
                disabled={generating}
                onClick={() => void onGenerateMore()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-600 px-4 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{t('Generate Lesson Flashcards')}</span>
              </button>
            </div>
          ) : currentCard ? (
            <>
              <div className="flex items-center justify-between text-xs text-slate-500">
                <div className="flex items-center gap-2">
                  <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 font-semibold text-indigo-700">
                    {currentCard.topic}
                  </span>
                  <span className="font-mono font-semibold tabular-nums">
                    {t('Card')}{' '}{index + 1} of {visibleCards.length}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onFlagGap(currentCard.topic, currentCard.back.slice(0, 140));
                      setFlaggedBanner(t('Added “{topic}” to your Knowledge Gaps tracker.', { topic: currentCard.topic }));
                    }}
                    className="inline-flex h-7 items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <Target className="h-3 w-3" />
                    <span>{t('Flag Gap')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateCards(allCards.filter((c) => c.id !== currentCard.id));
                      setFlipped(false);
                    }}
                    title={t('Delete card')}
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Interactive Flip Card */}
              <div
                role="button"
                tabIndex={0}
                onClick={() => setFlipped((v) => !v)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') setFlipped((v) => !v);
                }}
                className={`min-h-[220px] cursor-pointer rounded-2xl border p-6 flex flex-col justify-between transition shadow-surface ${
                  flipped
                    ? 'border-emerald-300 bg-emerald-50/40'
                    : 'border-slate-200 bg-slate-50/70 hover:border-indigo-300'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <span>{flipped ? t('Answer & Core Formula') : t('Recall Prompt')}</span>
                  <span className="inline-flex items-center gap-1 text-indigo-600">
                    <RotateCw className="h-3 w-3" />
                    <span>{t('Click or Space to flip')}</span>
                  </span>
                </div>

                <div className="my-5 text-center text-base font-medium leading-relaxed text-slate-900">
                  {renderRichMathText(flipped ? currentCard.back : currentCard.front)}
                </div>

                <div className="flex items-center justify-between text-xs">
                  {currentCard.hint && !flipped ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowHint((v) => !v);
                      }}
                      className="inline-flex items-center gap-1 font-semibold text-amber-800 hover:underline"
                    >
                      <HelpCircle className="h-3.5 w-3.5" />
                      <span>{showHint ? t('Hint: {hint}', { hint: currentCard.hint }) : t('Show Hint')}</span>
                    </button>
                  ) : (
                    <span className="text-[11px] text-slate-500">
                      {t('Reviewed')}{' '}{currentCard.reviewCount || 0}x
                    </span>
                  )}

                  <span className="rounded-full bg-white border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-600 capitalize">
                    {currentCard.confidence}
                  </span>
                </div>
              </div>

              {/* Navigation & Confidence Controls */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={visibleCards.length <= 1}
                    onClick={() => {
                      setFlipped(false);
                      setShowHint(false);
                      setIndex((i) => (i - 1 + visibleCards.length) % visibleCards.length);
                    }}
                    className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    <span>{t('Prev')}</span>
                  </button>
                  <button
                    type="button"
                    disabled={visibleCards.length <= 1}
                    onClick={() => {
                      setFlipped(false);
                      setShowHint(false);
                      setIndex((i) => (i + 1) % visibleCards.length);
                    }}
                    className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                  >
                    <span>{t('Next')}</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                {!flipped ? (
                  <button
                    type="button"
                    onClick={() => setFlipped(true)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-indigo-600"
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                    <span>{t('Reveal Answer')}</span>
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => rateCard('again')}
                      className="h-9 rounded-lg border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      {t('1 · Again (Now)')}
                    </button>
                    <button
                      type="button"
                      onClick={() => rateCard('hard')}
                      className="h-9 rounded-lg border border-amber-200 bg-amber-50 px-3 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                    >
                      {t('2 · Hard (10m)')}
                    </button>
                    <button
                      type="button"
                      onClick={() => rateCard('good')}
                      className="inline-flex h-9 items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-3 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                    >
                      <span>{t('3 · Good (1d)')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => rateCard('easy')}
                      className="inline-flex h-9 items-center gap-1 rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>{t('4 · Easy (4d)')}</span>
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};
