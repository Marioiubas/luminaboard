import React, { useEffect, useMemo, useState } from 'react';
import {
  BoardBackground,
  CourseProfile,
  RoomSummary,
  StudyMasteryStats,
  StudySpaceSummary,
} from '@shared/types';
import { notOk, said } from '../utils/said';
import { StudyBoardCreationWizard } from './StudyBoardCreationWizard';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Flame,
  Layers,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { t, tn } from '../i18n';

interface StudyLabHubViewProps {
  onOpenStudySpace: (id: string) => void;
}

function getPaperMiniStyle(bg: BoardBackground | undefined): React.CSSProperties {
  if (bg === 'dots') {
    return {
      backgroundImage: 'radial-gradient(#cbd5e1 1.1px, transparent 1.1px)',
      backgroundSize: '10px 10px',
    };
  }
  if (bg === 'grid') {
    return {
      backgroundImage:
        'linear-gradient(to right, #e2e8f0 1px, transparent 1px), linear-gradient(to bottom, #e2e8f0 1px, transparent 1px)',
      backgroundSize: '12px 12px',
    };
  }
  if (bg === 'lined') {
    return {
      backgroundImage: 'repeating-linear-gradient(to bottom, transparent 0 11px, #e2e8f0 11px 12px)',
    };
  }
  return {};
}

export const StudyLabHubView: React.FC<StudyLabHubViewProps> = ({ onOpenStudySpace }) => {
  const [viewMode, setViewMode] = useState<'gallery' | 'wizard'>('gallery');
  const [spaces, setSpaces] = useState<StudySpaceSummary[]>([]);
  const [masteryStats, setMasteryStats] = useState<StudyMasteryStats | null>(null);
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [courses, setCourses] = useState<CourseProfile[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('All');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [spRes, rmRes, crRes] = await Promise.all([
        fetch('/api/study-spaces'),
        fetch('/api/rooms'),
        fetch('/api/courses'),
      ]);
      // An empty list would look as if the student's boards were gone.
      if (!spRes.ok) setError(notOk(spRes.status, t('Your study boards could not be loaded. Try again.')));
      if (spRes.ok) {
        const d = await spRes.json();
        setSpaces(d.studySpaces || []);
        setMasteryStats(d.masteryStats || null);
      }
      if (rmRes.ok) {
        const d = await rmRes.json();
        setRooms(d.rooms || []);
      }
      if (crRes.ok) {
        const d = await crRes.json();
        setCourses(d.courses || []);
      }
    } catch (err) {
      setError(said(err, t('Your study boards could not be loaded. Try again.')));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const subjectOptions = useMemo(
    () => ['All', ...Array.from(new Set(spaces.map((s) => s.subject).filter(Boolean)))],
    [spaces]
  );

  const filteredSpaces = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return spaces.filter((sp) => {
      if (subjectFilter !== 'All' && sp.subject !== subjectFilter) return false;
      if (!q) return true;
      return `${sp.title} ${sp.subject} ${sp.studentName}`.toLowerCase().includes(q);
    });
  }, [spaces, searchQuery, subjectFilter]);

  const handleDelete = async (id: string) => {
    const failed = t('This was not deleted. Try again.');
    try {
      const res = await fetch(`/api/study-spaces/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (!res.ok && res.status !== 404) return setError(notOk(res.status, failed));
    } catch (err) {
      return setError(said(err, failed));
    }
    setConfirmDeleteId(null);
    await loadData();
  };

  if (viewMode === 'wizard') {
    return (
      <div className="space-y-4">
        <StudyBoardCreationWizard
          rooms={rooms}
          courses={courses}
          onBack={() => setViewMode('gallery')}
          onCreated={(newId) => onOpenStudySpace(newId)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Study Streak & Mastery Telemetry Ribbon */}
      {masteryStats && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-surface space-y-3">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-800">
                <Flame className="h-4 w-4" />
              </span>
              <div>
                <div className="text-base font-bold leading-tight tabular-nums text-slate-900">
                  {tn(masteryStats.streakDays, '{n} day in a row', '{n} days in a row')}
                </div>
                <div className="text-[11px] font-medium text-amber-900">{t('Daily active recall')}</div>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-indigo-700">
                <Layers className="h-4 w-4" />
              </span>
              <div>
                <div className="text-base font-bold leading-tight tabular-nums text-slate-900">
                  {masteryStats.dueFlashcardCount}
                </div>
                <div className="text-[11px] font-medium text-indigo-800">
                  {t('Flashcards ready to flip')}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-800">
                <CheckCircle2 className="h-4 w-4" />
              </span>
              <div>
                <div className="text-base font-bold leading-tight tabular-nums text-slate-900">
                  {masteryStats.totalMasteredGaps}
                </div>
                <div className="text-[11px] font-medium text-emerald-800">{t('Gaps mastered')}</div>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white border border-slate-200 text-slate-700">
                <Award className="h-4 w-4 text-emerald-700" />
              </span>
              <div>
                <div className="text-base font-bold leading-tight tabular-nums text-slate-900">
                  {masteryStats.avgReadinessPct}%
                </div>
                <div className="text-[11px] font-medium text-slate-600">{t('Exam readiness')}</div>
              </div>
            </div>
          </div>

          {masteryStats.weakTopics.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-200 pt-2.5 text-xs">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mr-1">
                {t('Weakest Topics to Drill:')}
              </span>
              {masteryStats.weakTopics.map((wt) => (
                <button
                  key={`${wt.studySpaceId}-${wt.topic}`}
                  type="button"
                  onClick={() => onOpenStudySpace(wt.studySpaceId)}
                  className="inline-flex h-7 items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 text-[11px] font-semibold text-rose-800 hover:bg-rose-100 transition"
                >
                  <Target className="h-3 w-3 text-rose-600" />
                  <span>{wt.topic}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tile-First Self-Study Whiteboards Header & Filters */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-surface space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900">
              {t('My Self-Study Whiteboards (')}{spaces.length})
            </h1>
            <p className="text-xs text-slate-600">
              {t('Pick an existing study whiteboard to resume your notes and drills, or start a new one step by step.')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-48 sm:w-56">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('Search study boards...')}
                className="h-9 w-full rounded-xl border border-slate-300 bg-slate-50 pl-8 pr-7 text-xs font-medium text-slate-900 focus:border-emerald-700 focus:bg-white focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label={t('Clear search')}
                  className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setViewMode('wizard')}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-700 px-4 text-xs font-bold text-white shadow-surface hover:bg-emerald-800 transition whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>{t('New Study Whiteboard')}</span>
            </button>
          </div>
        </div>

        {subjectOptions.length > 2 && (
          <div className="flex flex-wrap gap-1.5">
            {subjectOptions.map((subj) => (
              <button
                key={subj}
                type="button"
                onClick={() => setSubjectFilter(subj)}
                className={`h-7 rounded-full px-3 text-[11px] font-semibold transition ${
                  subjectFilter === subj
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {subj}
              </button>
            ))}
          </div>
        )}

        {error && (
          <div role="alert" data-testid="hub-error" className="flex flex-wrap items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
            <span>{error}</span>
            <button type="button" onClick={() => void loadData()} className="h-7 rounded-lg border border-rose-300 bg-white px-2.5 font-semibold hover:bg-rose-100">{t('Try again')}</button>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-12 text-xs font-medium text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-emerald-700" />
            {t('Loading your Study Whiteboards...')}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {/* Interactive Hero Creation Tile */}
            <button
              type="button"
              onClick={() => setViewMode('wizard')}
              className="group flex min-h-[210px] flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-emerald-300 bg-emerald-50/40 p-6 text-center transition hover:border-emerald-600 hover:bg-emerald-50/80"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-700 text-white shadow-surface transition group-hover:scale-105">
                <Plus className="h-5 w-5" />
              </span>
              <div className="space-y-1">
                <div className="text-sm font-bold text-slate-900">{t('New Study Whiteboard')}</div>
                <p className="mx-auto max-w-[230px] text-xs leading-relaxed text-slate-600">
                  {t('Step-by-step setup with optional lesson import & skip controls.')}
                </p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-white border border-emerald-200 px-3 py-1 text-[11px] font-semibold text-emerald-800">
                <span>{t('Start Guided Builder')}</span>
                <ArrowRight className="h-3 w-3" />
              </span>
            </button>

            {/* Existing Study Whiteboard Tiles */}
            {filteredSpaces.map((sp) => {
              const totalGaps = sp.openGapCount + sp.masteredGapCount;
              const masteryPct =
                totalGaps > 0 ? Math.round((sp.masteredGapCount / totalGaps) * 100) : 100;
              const isDarkPaper = sp.paperBackground === 'chalkboard';

              return (
                <article
                  key={sp.id}
                  className="flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white transition hover:border-emerald-300 shadow-surface"
                >
                  <div>
                    {/* Mini Live Paper Thumbnail Banner */}
                    <div
                      style={getPaperMiniStyle(sp.paperBackground)}
                      className={`relative h-14 border-b px-3.5 py-2 flex items-start justify-between ${
                        isDarkPaper
                          ? 'border-slate-700 bg-slate-800'
                          : 'border-slate-200 bg-slate-50/60'
                      }`}
                    >
                      <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                        {sp.subject}
                      </span>

                      <div className="flex items-center gap-1">
                        {typeof sp.readinessScorePct === 'number' && (
                          <span
                            className={`rounded-full border px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                              sp.readinessScorePct >= 75
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                : sp.readinessScorePct >= 40
                                ? 'border-amber-200 bg-amber-50 text-amber-800'
                                : 'border-slate-200 bg-white text-slate-700'
                            }`}
                          >
                            {sp.readinessScorePct}{t('% Ready')}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="line-clamp-1 text-sm font-bold text-slate-900">
                          {sp.title}
                        </h3>
                        {sp.bestScorePct !== null && (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-indigo-50 border border-indigo-200 px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-indigo-700">
                            <Award className="h-3 w-3" />
                            {sp.bestScorePct}%
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-1.5 text-[11px] text-slate-600">
                        <span className="inline-flex items-center gap-1 rounded-lg bg-slate-50 border border-slate-200 px-2 py-0.5">
                          <Layers className="h-3 w-3 text-indigo-600" />
                          {tn(sp.pageCount, '{n} slide', '{n} slides')}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-lg bg-slate-50 border border-slate-200 px-2 py-0.5">
                          <Target className="h-3 w-3 text-rose-600" />
                          {tn(sp.openGapCount, '{n} open gap', '{n} open gaps')}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-lg bg-slate-50 border border-slate-200 px-2 py-0.5">
                          <CheckCircle2 className="h-3 w-3 text-emerald-700" />
                          {tn(sp.assessmentCount, '{n} test', '{n} tests')}
                        </span>
                        {(sp.dueFlashcardCount ?? 0) > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 border border-amber-200 px-2 py-0.5 font-semibold text-amber-800">
                            <Sparkles className="h-3 w-3 text-amber-700" />
                            {tn(sp.dueFlashcardCount ?? 0, '{n} due card', '{n} due cards')}
                          </span>
                        )}
                      </div>

                      {totalGaps > 0 && (
                        <div>
                          <div className="mb-1 flex items-center justify-between text-[11px] text-slate-600">
                            <span>{t('Gap Mastery')}</span>
                            <span className="font-mono font-semibold tabular-nums">
                              {sp.masteredGapCount}/{totalGaps} ({masteryPct}%)
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                            <div
                              className="h-full rounded-full bg-emerald-700 transition-all"
                              style={{ width: `${masteryPct}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 border-t border-slate-200 bg-slate-50/70 px-4 py-3">
                    <button
                      type="button"
                      onClick={() => onOpenStudySpace(sp.id)}
                      className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800 transition-colors"
                    >
                      <span>{t('Open Study Lab')}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>

                    {confirmDeleteId === sp.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleDelete(sp.id)}
                          className="h-8 rounded-lg bg-rose-600 px-2.5 text-xs font-semibold text-white hover:bg-rose-700"
                        >
                          {t('Confirm')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-600"
                        >
                          {t('No')}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(sp.id)}
                        title={t('Delete study board')}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
