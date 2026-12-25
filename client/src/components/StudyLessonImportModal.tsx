import React, { useEffect, useState } from 'react';
import { CourseProfile, RoomSummary } from '@shared/types';
import {
  BookOpen,
  CheckCircle2,
  Download,
  FileText,
  Layers,
  Loader2,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { studentCodeHere } from '../utils/studentProfiles';
import { t, tn } from '../i18n';
import { notOk, said } from '../utils/said';
import { Dialog } from './Dialog';

interface StudyLessonImportModalProps {
  isOpen: boolean;
  studySpaceId: string;
  linkedCourseId: string | null;
  studentName: string;
  onClose: () => void;
  onUpdatedStudySpace: (data: {
    studySpace: any;
    bannerMessage: string;
  }) => void;
  onAddPastedNotes: (payload: { title: string; notesText: string; formulasText: string }) => Promise<void>;
  onOpenBookPdfModal: () => void;
}

/** Tests whose answers the class has not seen yet stay behind; the student is told, or would think that they are lost. */
export const waitingTests = (n: number): string =>
  tn(n, '{n} test stays out until your teacher shows its answers.', '{n} tests stay out until your teacher shows their answers.');

export const StudyLessonImportModal: React.FC<StudyLessonImportModalProps> = ({
  isOpen,
  studySpaceId,
  linkedCourseId,
  studentName,
  onClose,
  onUpdatedStudySpace,
  onAddPastedNotes,
  onOpenBookPdfModal,
}) => {
  const [tab, setTab] = useState<'lesson' | 'paste'>('lesson');
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [courses, setCourses] = useState<CourseProfile[]>([]);
  const [search, setSearch] = useState('');
  const [courseFilter, setCourseFilter] = useState(linkedCourseId || '');
  const [manualCode, setManualCode] = useState('');
  const [includeSlides, setIncludeSlides] = useState(true);
  const [includeExercises, setIncludeExercises] = useState(true);

  const [pasteTitle, setPasteTitle] = useState('');
  const [pasteText, setPasteText] = useState('');
  const [pasteFormulas, setPasteFormulas] = useState('');

  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** The list of lessons did not come: an empty list would say that there are none. */
  const [missing, setMissing] = useState(false);
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (!isOpen) return;
    let gone = false;
    setError(null);
    setMissing(false);
    const list = async (path: string) => {
      const res = await fetch(path);
      if (!res.ok) throw new Error(notOk(res.status, t('Could not load your class lessons.')));
      return res.json();
    };
    void Promise.allSettled([list('/api/rooms'), list('/api/courses')]).then(([r, c]) => {
      if (gone) return;
      if (r.status === 'fulfilled') setRooms(r.value.rooms || []);
      if (c.status === 'fulfilled') setCourses(c.value.courses || []);
      const bad = r.status === 'rejected' ? r : c.status === 'rejected' ? c : null;
      if (bad) setError(said(bad.reason, t('Could not load your class lessons.')));
      setMissing(r.status === 'rejected');
    });
    return () => { gone = true; };
  }, [isOpen, round]);

  if (!isOpen) return null;

  const filteredRooms = rooms.filter((r) => {
    if (courseFilter && r.courseId !== courseFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        r.title.toLowerCase().includes(q) ||
        r.subject.toLowerCase().includes(q) ||
        r.code.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleImportLesson = async (code: string) => {
    const clean = code.trim().toUpperCase();
    if (!clean) return;
    setBusy(t('Importing {clean}...', { clean }));
    setError(null);
    try {
      const res = await fetch(`/api/study-spaces/${studySpaceId}/import-lesson`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomCode: clean, includeSlides, includeExercises, studentKey: studentCodeHere(studentName) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t('Could not import lesson.'));
      const s = data.importedSummary || {};
      onUpdatedStudySpace({
        studySpace: data.studySpace,
        bannerMessage: t('Imported “{title}”: {slides} slides, {gaps} gaps, {decks} exercise decks.', { title: clean, slides: s.addedSlides || 0, gaps: s.addedGaps || 0, decks: s.addedExercises || 0 }) + (s.waiting ? ` ${waitingTests(s.waiting)}` : ''),
      });
      onClose();
    } catch (err) {
      setError(said(err, t('Lesson import failed.')));
    } finally {
      setBusy(null);
    }
  };

  const handlePullCourseExercises = async () => {
    setBusy(t('Pulling old quizzes & homework across course...'));
    setError(null);
    try {
      const res = await fetch(`/api/study-spaces/${studySpaceId}/pull-exercises`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseId: courseFilter || linkedCourseId || undefined,
          roomCode: manualCode.trim() || undefined,
          studentKey: studentCodeHere(studentName),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t('Failed to pull course exercises.'));
      onUpdatedStudySpace({
        studySpace: data.studySpace,
        bannerMessage:
          (data.addedCount > 0
            ? t('Pulled {n} existing quiz/homework sets into your Practice Bank!', { n: data.addedCount })
            : t('All matching course & lesson exercises are already in your Practice Bank.')) +
          (data.waiting ? ` ${waitingTests(data.waiting)}` : ''),
      });
      onClose();
    } catch (err) {
      setError(said(err, t('Pull exercises failed.')));
    } finally {
      setBusy(null);
    }
  };

  const handlePasteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pasteTitle.trim() || !pasteText.trim()) {
      setError(t('Note title and content are required.'));
      return;
    }
    setBusy(t('Saving notes into Study Lab...'));
    setError(null);
    try {
      await onAddPastedNotes({
        title: pasteTitle.trim(),
        notesText: pasteText.trim(),
        formulasText: pasteFormulas.trim(),
      });
      setPasteTitle('');
      setPasteText('');
      setPasteFormulas('');
      onClose();
    } catch (err) {
      setError(said(err, t('Could not save notes.')));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog
      onClose={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-sm"
      closeOnBackdrop
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-modal">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-200">
              <BookOpen className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {t('Import Lesson Notes, Slides & Old Exercises')}
              </h2>
              <p className="text-xs text-slate-600">
                {t('Ground AI Coach, gap drills & mock exams in your exact class lessons or personal notes.')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('Close import modal')}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Tabs + PDF Launcher */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-2">
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => setTab('lesson')}
              className={`h-8 rounded-lg px-3 text-xs font-semibold transition-colors ${
                tab === 'lesson'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {t('From Class Lessons / Courses')}
            </button>
            <button
              type="button"
              onClick={() => setTab('paste')}
              className={`h-8 rounded-lg px-3 text-xs font-semibold transition-colors ${
                tab === 'paste'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {t('Paste Study Notes')}
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenBookPdfModal();
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <FileText className="h-3.5 w-3.5 text-indigo-600" />
            <span>{t('Import PDF / arXiv Link')}</span>
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          {tab === 'lesson' ? (
            <div className="space-y-4">
              {/* Quick Room Code Import */}
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <input
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value.toUpperCase())}
                  placeholder={t('Enter 6-char Lesson Code (e.g. K7M9P2)')}
                  className="h-8 min-w-[200px] flex-1 rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs uppercase text-slate-900 focus:border-indigo-600 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={!manualCode.trim() || Boolean(busy)}
                  onClick={() => void handleImportLesson(manualCode)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{t('Import Code')}</span>
                </button>
                <button
                  type="button"
                  disabled={Boolean(busy)}
                  onClick={() => void handlePullCourseExercises()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{t('Pull Old Exercises Only')}</span>
                </button>
              </div>

              {/* Options */}
              <div className="flex flex-wrap gap-4 text-xs text-slate-700">
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={includeSlides}
                    onChange={(e) => setIncludeSlides(e.target.checked)}
                    className="h-4 w-4 rounded accent-indigo-600"
                  />
                  <span>{t('Clone lesson whiteboard slides onto my Study Board')}</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={includeExercises}
                    onChange={(e) => setIncludeExercises(e.target.checked)}
                    className="h-4 w-4 rounded accent-indigo-600"
                  />
                  <span>{t('Pull lesson quizzes & homework into Practice Bank')}</span>
                </label>
              </div>

              {/* Search & Course Filter */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-slate-400" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={t('Filter saved class lessons...')}
                    className="h-8 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 text-xs text-slate-900 focus:border-indigo-600 focus:outline-none"
                  />
                </div>
                <select
                  value={courseFilter}
                  onChange={(e) => setCourseFilter(e.target.value)}
                  className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-600 focus:outline-none"
                >
                  <option value="">{t('All Courses')}</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.permanentCode})
                    </option>
                  ))}
                </select>
              </div>

              {/* Lesson Picker List */}
              <div className="max-h-60 space-y-2 overflow-y-auto custom-scrollbar pr-1">
                {filteredRooms.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
                    {missing ? (
                      <button type="button" onClick={() => setRound((n) => n + 1)} className="h-8 rounded-lg border border-slate-300 bg-white px-3 font-semibold text-slate-700 hover:bg-slate-50">
                        {t('Try again')}
                      </button>
                    ) : t('No matching class lessons found. Paste personal notes or enter a room code above!')}
                  </div>
                ) : (
                  filteredRooms.map((rm) => (
                    <div
                      key={rm.code}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 hover:border-indigo-300 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-slate-700">
                            {rm.code}
                          </span>
                          <span className="truncate text-xs font-semibold text-slate-900">
                            {rm.title}
                          </span>
                        </div>
                        <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-500">
                          <span>{rm.subject}</span>
                          <span>•</span>
                          <span className="inline-flex items-center gap-1">
                            <Layers className="h-3 w-3" /> {rm.pageCount}{' '}{t('slides')}
                          </span>
                          <span>•</span>
                          <span>{rm.artifactCount}{' '}{t('AI activities')}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={Boolean(busy)}
                        onClick={() => void handleImportLesson(rm.code)}
                        className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>{t('Import')}</span>
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : (
            <form onSubmit={(e) => void handlePasteSubmit(e)} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  {t('Lesson or Chapter Title')}
                </label>
                <input aria-label={t('Lesson or Chapter Title')}
                  required
                  value={pasteTitle}
                  onChange={(e) => setPasteTitle(e.target.value)}
                  placeholder={t('e.g. Week 4 — Conservation of Momentum Notes')}
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-indigo-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  {t('Key Notes, Definitions & Concepts')}
                </label>
                <textarea aria-label={t('Key Notes, Definitions & Concepts')}
                  required
                  rows={5}
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder={t('Paste lecture bullet points, textbook definitions, or problem statements...')}
                  className="w-full rounded-lg border border-slate-300 bg-white p-3 text-xs text-slate-900 focus:border-indigo-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  {t('Key Formulas (one per line, optional)')}
                </label>
                <textarea aria-label={t('Key Formulas (one per line, optional)')}
                  rows={2}
                  value={pasteFormulas}
                  onChange={(e) => setPasteFormulas(e.target.value)}
                  placeholder={t('e.g. p = m * v\nJ = F_avg * dt = dp')}
                  className="w-full rounded-lg border border-slate-300 bg-white p-2.5 font-mono text-xs text-slate-900 focus:border-indigo-600 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={Boolean(busy)}
                className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                <span>{busy || t('Save Notes to Study Lab')}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </Dialog>
  );
};
