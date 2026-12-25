import React, { useEffect, useMemo, useState } from 'react';
import { CourseProfile, SessionMode } from '@shared/types';
import { QuestionBankModal } from './QuestionBankModal';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Copy,
  GraduationCap,
  Layers,
  Play,
  Plus,
  Search,
  Trash2,
  Users,
  Video,
  X,
} from 'lucide-react';
import { t } from '../i18n';
import { Dialog } from './Dialog';

interface CourseAnalytics {
  sessionsCount: number;
  recurringTopics: Array<{ topic: string; count: number; latestNote: string }>;
  avgQuizAccuracyPct: number | null;
}

interface CourseWithAnalytics extends CourseProfile {
  analytics: CourseAnalytics;
}

interface CoursesManagerViewProps {
  onLaunchCourseSession: (course: CourseProfile) => void;
  onJoinRoom: (roomCode: string) => void;
}

type CourseFilter = 'all' | 'live' | SessionMode;

const MODE_OPTIONS: Array<{ id: SessionMode; label: string; hint: string }> = [
  { id: 'tutoring', label: t('1-on-1 Tutoring'), hint: t('Auto Co-Draw cursors + voice') },
  { id: 'classroom', label: t('Classroom'), hint: t('Teacher-led board + heatmaps') },
  { id: 'online', label: t('Online Cohort'), hint: t('Waiting Room + Mini-Boards') },
];

export const CoursesManagerView: React.FC<CoursesManagerViewProps> = ({
  onLaunchCourseSession,
  onJoinRoom,
}) => {
  const [courses, setCourses] = useState<CourseWithAnalytics[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [modeFilter, setModeFilter] = useState<CourseFilter>('all');

  // Form State
  const [name, setName] = useState('');
  const [subject, setSubject] = useState(t('Physics & Calculus'));
  const [mode, setMode] = useState<SessionMode>('tutoring');
  const [description, setDescription] = useState('');
  const [rosterInput, setRosterInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Per-card UI state
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [fallbackLinkBanner, setFallbackLinkBanner] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [bankCourse, setBankCourse] = useState<CourseProfile | null>(null);

  const fetchCourses = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/courses');
      if (!res.ok) {
        throw new Error(t('Could not load courses.'));
      }
      const data = await res.json();
      setCourses(data.courses || []);
    } catch {
      setError(t('Could not load courses right now. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchCourses();
  }, []);

  useEffect(() => {
    if (!showCreateModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowCreateModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showCreateModal]);

  const liveCount = useMemo(
    () => courses.filter((c) => Boolean(c.activeRoomCode)).length,
    [courses]
  );

  const filteredCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return courses.filter((c) => {
      if (modeFilter === 'live' && !c.activeRoomCode) return false;
      if (modeFilter !== 'all' && modeFilter !== 'live' && c.mode !== modeFilter) return false;
      if (q) {
        const hay = `${c.name} ${c.subject} ${c.permanentCode} ${c.description} ${c.studentRoster.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [courses, searchQuery, modeFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setFormError(null);
    try {
      const res = await fetch('/api/courses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          subject: subject.trim() || 'General',
          mode,
          description: description.trim(),
          studentRoster: rosterInput
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        }),
      });
      if (!res.ok) {
        setFormError(t('Could not save course profile. Please check your inputs and try again.'));
        return;
      }
      setName('');
      setDescription('');
      setRosterInput('');
      setShowCreateModal(false);
      await fetchCourses();
    } catch {
      setFormError(t('Network error while saving course profile.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    setError(null);
    try {
      const res = await fetch(`/api/courses/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (!res.ok) {
        setError(t('Could not delete course profile.'));
        return;
      }
      setConfirmDeleteId(null);
      setCourses((prev) => prev.filter((c) => c.id !== id));
    } catch {
      setError(t('Could not delete course profile.'));
    } finally {
      setDeletingId(null);
    }
  };

  const copyCourseLink = async (course: CourseProfile) => {
    const url = `${window.location.origin}/?course=${course.permanentCode}`;
    setFallbackLinkBanner(null);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(course.id);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setFallbackLinkBanner(t('Share this permanent link: {url}', { url }));
    }
  };

  const modeBadge = (m: SessionMode) => {
    if (m === 'tutoring') return t('1-on-1 Tutoring');
    if (m === 'online') return t('Online Cohort');
    return t('Classroom');
  };

  return (
    <div className="space-y-4">
      {/* Header + Filters Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-surface space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {t('Courses & 1-on-1 Tutoring Profiles')}
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              {t('Share one permanent course link so students always join the right live session while you track recurring struggles across lessons.')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setShowCreateModal(true);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 text-xs font-semibold text-white shadow-surface hover:bg-indigo-700 transition"
          >
            <Plus className="h-4 w-4" />
            <span>{t('New Course / Student')}</span>
          </button>
        </div>

        {courses.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative min-w-[220px] flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('Search courses, students, subjects, or codes...')}
                className="h-9 w-full rounded-lg border border-slate-300 bg-slate-50 pl-9 pr-9 text-xs font-medium text-slate-900 placeholder:text-slate-500 focus:border-indigo-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label={t('Clear course search')}
                  className="absolute right-0.5 top-0.5 flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-800"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1">
              {[
                { id: 'all' as CourseFilter, label: t('All ({coursesCount})', { coursesCount: courses.length }) },
                ...(liveCount > 0
                  ? [{ id: 'live' as CourseFilter, label: t('Live Now ({liveCount})', { liveCount }) }]
                  : []),
                { id: 'classroom' as CourseFilter, label: t('Classroom') },
                { id: 'tutoring' as CourseFilter, label: t('1-on-1') },
                { id: 'online' as CourseFilter, label: t('Online') },
              ].map((pill) => {
                const active = modeFilter === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setModeFilter(pill.id)}
                    className={`h-8 rounded-lg px-3 text-xs font-semibold transition whitespace-nowrap tabular-nums ${
                      active
                        ? 'bg-white text-slate-900 shadow-surface'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {error && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              className="h-8 rounded-lg px-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              {t('Dismiss')}
            </button>
          </div>
        )}

        {fallbackLinkBanner && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2.5 text-xs font-medium text-indigo-800">
            <span className="break-all font-mono">{fallbackLinkBanner}</span>
            <button
              type="button"
              onClick={() => setFallbackLinkBanner(null)}
              className="h-8 shrink-0 rounded-lg px-2.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
            >
              {t('Close')}
            </button>
          </div>
        )}
      </div>

      {/* Course Grid / Loading / Empty */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[0, 1].map((i) => (
            <div
              key={i}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-surface space-y-3 animate-pulse"
            >
              <div className="flex gap-2">
                <div className="h-5 w-24 rounded-full bg-slate-200" />
                <div className="h-5 w-16 rounded-lg bg-slate-100" />
              </div>
              <div className="h-4 w-2/3 rounded-lg bg-slate-200" />
              <div className="h-3 w-1/3 rounded-lg bg-slate-100" />
              <div className="flex gap-2 pt-3">
                <div className="h-9 flex-1 rounded-lg bg-slate-200" />
                <div className="h-9 w-24 rounded-lg bg-slate-100" />
              </div>
            </div>
          ))}
        </div>
      ) : courses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center shadow-surface">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
            <GraduationCap className="h-6 w-6" />
          </div>
          <h3 className="text-sm font-semibold text-slate-900">
            {t('No permanent courses created yet')}
          </h3>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-600">
            {t('Create a recurring Classroom Cohort or 1-on-1 Tutoring student profile so students and parents always join via one bookmarked course link.')}
          </p>
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setShowCreateModal(true);
            }}
            className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-600 px-4 text-xs font-semibold text-white hover:bg-indigo-700 transition"
          >
            <Plus className="h-4 w-4" />
            <span>{t('Create Your First Course')}</span>
          </button>
        </div>
      ) : filteredCourses.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-surface">
          <Search className="mx-auto mb-2 h-6 w-6 text-slate-500" />
          <div className="text-sm font-semibold text-slate-900">{t('No courses match your filter')}</div>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setModeFilter('all');
            }}
            className="mt-3 inline-flex h-8 items-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            {t('Reset filters')}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredCourses.map((c) => {
            const isLive = Boolean(c.activeRoomCode);
            const isConfirmingDelete = confirmDeleteId === c.id;
            const isDeleting = deletingId === c.id;

            return (
              <article
                key={c.id}
                className={`flex flex-col justify-between gap-4 rounded-xl border bg-white p-4 shadow-surface transition ${
                  isLive
                    ? 'border-emerald-300 ring-1 ring-emerald-200/70'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="space-y-3">
                  {/* Top Badges & Delete Trigger */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {isLive && (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 tabular-nums">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-700 animate-pulse" />
                            {t('Live ·')}{' '}{c.activeRoomCode}
                          </span>
                        )}
                        <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
                          {modeBadge(c.mode)}
                        </span>
                        <span className="rounded-lg border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-slate-700">
                          {c.permanentCode}
                        </span>
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900">{c.name}</h3>
                      <div className="text-xs font-medium text-slate-600">{c.subject}</div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(isConfirmingDelete ? null : c.id)}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-600 transition"
                      title={t('Delete course')}
                      aria-label={t('Delete {name}', { name: c.name })}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  {c.description && (
                    <p className="text-xs leading-relaxed text-slate-600">{c.description}</p>
                  )}

                  {/* Metrics Pills */}
                  <div className="flex flex-wrap gap-2 text-xs tabular-nums">
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-medium text-slate-700">
                      <Layers className="h-3.5 w-3.5 text-indigo-600" />
                      {c.analytics.sessionsCount}{' '}
                      {c.analytics.sessionsCount === 1 ? 'session' : 'sessions'}
                    </span>
                    {c.analytics.avgQuizAccuracyPct !== null && (
                      <span className="inline-flex items-center rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-medium text-emerald-700">
                        {t('Avg Quiz:')}{' '}{c.analytics.avgQuizAccuracyPct}%
                      </span>
                    )}
                    {c.studentRoster.length > 0 && (
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-medium text-slate-700">
                        <Users className="h-3.5 w-3.5 text-slate-500" />
                        {c.studentRoster.length}{' '}{t('roster')}
                      </span>
                    )}
                  </div>

                  {/* Recurring Struggles */}
                  {c.analytics.recurringTopics.length > 0 && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-1.5">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                        <AlertTriangle className="h-3.5 w-3.5 text-amber-700" />
                        <span>{t('Recurring Struggles Across Sessions')}</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {c.analytics.recurringTopics.slice(0, 3).map((rt) => (
                          <span
                            key={rt.topic}
                            className="rounded-full border border-amber-200 bg-white px-2.5 py-0.5 text-xs font-medium text-amber-800 tabular-nums"
                          >
                            {rt.topic} ({rt.count})
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Card Footer / Safe Delete Confirmation */}
                <div className="border-t border-slate-200 pt-3">
                  {isConfirmingDelete ? (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-medium text-rose-700">
                        {t('Delete this course profile?')}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => setConfirmDeleteId(null)}
                          className="h-8 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          {t('Cancel')}
                        </button>
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => void handleDelete(c.id)}
                          className="h-8 rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                        >
                          {isDeleting ? t('Deleting...') : t('Delete Course')}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onLaunchCourseSession(c)}
                        className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-xs font-semibold text-white hover:bg-indigo-700 transition whitespace-nowrap"
                      >
                        <Play className="h-3.5 w-3.5" />
                        <span>{isLive ? t('Launch New Board') : t('Launch as Teacher')}</span>
                      </button>

                      {c.activeRoomCode && (
                        <button
                          type="button"
                          onClick={() => onJoinRoom(c.activeRoomCode!)}
                          title={t('Open active room {activeRoomCode} as a student', { activeRoomCode: c.activeRoomCode })}
                          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 transition whitespace-nowrap"
                        >
                          <Video className="h-3.5 w-3.5" />
                          <span>{t('Student View')}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setBankCourse(c)}
                        title={t('Manage reusable course question bank')}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 transition whitespace-nowrap"
                      >
                        <BookOpen className="h-3.5 w-3.5 text-indigo-600" />
                        <span>{t('Bank')}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void copyCourseLink(c)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 transition whitespace-nowrap"
                      >
                        {copiedId === c.id ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-700" />
                            <span className="text-emerald-700 font-semibold">{t('Copied')}</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5 text-slate-500" />
                            <span>{t('Copy Link')}</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Clean Light Studio Create Course Modal */}
      {showCreateModal && (
        <Dialog
          onClose={() => setShowCreateModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-sm"
          closeOnBackdrop
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-modal space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="create-course-title" className="text-base font-semibold text-slate-900">
                  {t('New Course or Tutoring Profile')}
                </h3>
                <p className="mt-0.5 text-xs text-slate-600">
                  {t('Generates a permanent course code so students always join the right board.')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                aria-label={t('Close modal')}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleCreate(e)} className="space-y-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    {t('Course or Student Name *')}
                  </label>
                  <input aria-label={t('Course or Student Name *')}
                    required
                    autoFocus
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={t('e.g. AP Physics — Section 10B')}
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-500 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    {t('Subject')}
                  </label>
                  <input aria-label={t('Subject')}
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder={t('e.g. Calculus & Mechanics')}
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-500 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  {t('Default Delivery Mode')}
                </label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {MODE_OPTIONS.map((opt) => {
                    const active = mode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setMode(opt.id)}
                        className={`rounded-xl border p-2.5 text-left transition ${
                          active
                            ? 'border-indigo-600 bg-indigo-50/70 ring-1 ring-indigo-600/20'
                            : 'border-slate-200 bg-slate-50 hover:border-slate-300 hover:bg-white'
                        }`}
                      >
                        <div className="text-xs font-semibold text-slate-900">{opt.label}</div>
                        <div className="mt-0.5 text-xs text-slate-600">{opt.hint}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  {t('Roster Names (optional)')}
                </label>
                <input aria-label={t('Roster Names (optional)')}
                  value={rosterInput}
                  onChange={(e) => setRosterInput(e.target.value)}
                  placeholder={t('Alex, Elena, Jordan (comma-separated)')}
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-500 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  {t('Goals / Curriculum Notes (optional)')}
                </label>
                <input aria-label={t('Goals / Curriculum Notes (optional)')}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={t('Exam prep schedule, recurring goals, textbook chapters...')}
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-500 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
                />
              </div>

              {formError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {formError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  disabled={saving || !name.trim()}
                  className="h-9 rounded-lg bg-indigo-600 px-4 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {saving ? t('Saving...') : t('Save Course Profile')}
                </button>
              </div>
            </form>
          </div>
        </Dialog>
      )}

      {bankCourse && (
        <QuestionBankModal
          isOpen
          courseId={bankCourse.id}
          defaultSubject={bankCourse.subject}
          onClose={() => setBankCourse(null)}
        />
      )}
    </div>
  );
};
