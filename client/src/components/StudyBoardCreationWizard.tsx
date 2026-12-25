import React, { useMemo, useState } from 'react';
import { BoardBackground, CourseProfile, RoomSummary } from '@shared/types';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  GraduationCap,
  Layers,
  Loader2,
  SkipForward,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { studentCodeHere } from '../utils/studentProfiles';
import { t } from '../i18n';
import { said } from '../utils/said';

interface StudyBoardCreationWizardProps {
  rooms: RoomSummary[];
  courses: CourseProfile[];
  onBack: () => void;
  onCreated: (studySpaceId: string) => void;
}

const SUBJECT_CHIPS = [
  t('Physics'),
  t('Calculus'),
  'Pre-Calculus',
  t('Biology'),
  t('Chemistry'),
  t('Computer Science'),
  t('Humanities'),
  t('General Study'),
];

const PAPER_SWATCHES: Array<{
  id: BoardBackground;
  label: string;
  desc: string;
  previewClass: string;
  style?: React.CSSProperties;
}> = [
  {
    id: 'dots',
    label: t('Dotted Grid'),
    desc: t('Best for equations & neat diagrams'),
    previewClass: 'bg-white border-slate-200 text-slate-800',
    style: {
      backgroundImage: 'radial-gradient(#cbd5e1 1.2px, transparent 1.2px)',
      backgroundSize: '12px 12px',
    },
  },
  {
    id: 'cornell',
    label: t('Cornell Notes'),
    desc: t('Cue column + summary layout'),
    previewClass: 'bg-white border-slate-200 text-slate-800',
  },
  {
    id: 'grid',
    label: t('Math Graph'),
    desc: t('Fine grid lines for curves & axes'),
    previewClass: 'bg-white border-slate-200 text-slate-800',
    style: {
      backgroundImage:
        'linear-gradient(to right, #e2e8f0 1px, transparent 1px), linear-gradient(to bottom, #e2e8f0 1px, transparent 1px)',
      backgroundSize: '14px 14px',
    },
  },
  {
    id: 'lined',
    label: t('Notebook Lined'),
    desc: t('Classic ruled lines for written notes'),
    previewClass: 'bg-white border-slate-200 text-slate-800',
    style: {
      backgroundImage: 'repeating-linear-gradient(to bottom, transparent 0 11px, #e2e8f0 11px 12px)',
    },
  },
  {
    id: 'split',
    label: t('Split Compare'),
    desc: t('Two columns for side-by-side problems'),
    previewClass: 'bg-white border-slate-200 text-slate-800',
  },
  {
    id: 'white',
    label: t('Clean White'),
    desc: t('Distraction-free open canvas'),
    previewClass: 'bg-white border-slate-200 text-slate-800',
  },
];

const STEP_LABELS = [t('Source'), t('Title & Subject'), t('Paper Style'), t('Profile & Create')] as const;

export const StudyBoardCreationWizard: React.FC<StudyBoardCreationWizardProps> = ({
  rooms,
  courses,
  onBack,
  onCreated,
}) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [completedSteps, setCompletedSteps] = useState<Set<number>>(() => new Set());

  const [importRoomCode, setImportRoomCode] = useState('');
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState(t('General Study'));
  const [background, setBackground] = useState<BoardBackground>('dots');
  const [studentName, setStudentName] = useState(
    () => localStorage.getItem('luminaboard:student-name') || ''
  );
  const [courseId, setCourseId] = useState('');

  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const markDoneAndGo = (doneStep: number, nextStep: 1 | 2 | 3 | 4) => {
    setCompletedSteps((prev) => {
      const next = new Set(prev);
      next.add(doneStep);
      return next;
    });
    setStep(nextStep);
  };

  const progressPct = useMemo(() => {
    const doneCount = Math.max(completedSteps.size, step - 1);
    const liveTitleBonus = step === 2 && title.trim().length > 0 ? 12 : 0;
    return Math.min(100, Math.max(12, Math.round((doneCount / 4) * 100) + liveTitleBonus));
  }, [completedSteps.size, step, title]);

  const remainingSteps = Math.max(0, 4 - (step - 1));

  const pickLessonRoom = (rm: RoomSummary) => {
    setImportRoomCode(rm.code);
    setTitle((prev) => prev.trim() || t('Study Lab: {title}', { title: rm.title }));
    setSubject(rm.subject || t('General Study'));
    if (rm.courseId) setCourseId(rm.courseId);
    markDoneAndGo(1, 2);
  };

  const handleSubmitCreate = async (skipOptionalProfile = false) => {
    setCreating(true);
    setError(null);
    const cleanName = (!skipOptionalProfile && studentName.trim()) || t('Student');
    if (!skipOptionalProfile && studentName.trim()) {
      localStorage.setItem('luminaboard:student-name', cleanName);
    }
    try {
      const res = await fetch('/api/study-spaces', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim() || undefined,
          subject: subject.trim() || undefined,
          studentName: cleanName,
          background,
          importRoomCode: importRoomCode || undefined,
          studentKey: studentCodeHere(studentName),
          courseId: !skipOptionalProfile && courseId ? courseId : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t('Failed to create Study Whiteboard.'));
      onCreated(data.studySpace.id);
    } catch (err) {
      setError(said(err, t('Unable to create Study Lab.')));
      setCreating(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white shadow-surface overflow-hidden">
      {/* Top Progress Bar Header */}
      <div className="border-b border-slate-200 bg-slate-50 px-6 py-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => (step > 1 ? setStep((s) => (s - 1) as 1 | 2 | 3 | 4) : onBack())}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{step > 1 ? t('Previous') : t('All Boards')}</span>
            </button>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {t('Create Personal Study Whiteboard')}
              </h2>
              <p className="text-[11px] text-slate-600">
                {t('Step')}{' '}{step}{' '}{t('of 4 ·')}{' '}{remainingSteps} {remainingSteps === 1 ? 'step' : 'steps'}{' '}{t('left to launch')}
              </p>
            </div>
          </div>

          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-mono text-xs font-bold tabular-nums text-emerald-800">
            {progressPct}{t('% Ready')}
          </span>
        </div>

        {/* Animated Filling Progress Bar */}
        <div className="space-y-2">
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-600 to-indigo-600 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {STEP_LABELS.map((label, idx) => {
              const stepNum = (idx + 1) as 1 | 2 | 3 | 4;
              const isCurrent = step === stepNum;
              const isDone = completedSteps.has(stepNum) || step > stepNum;
              const canJump = stepNum <= step || isDone;
              return (
                <button
                  key={label}
                  type="button"
                  disabled={!canJump}
                  onClick={() => canJump && setStep(stepNum)}
                  className={`flex items-center justify-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                    isCurrent
                      ? 'bg-emerald-700 text-white shadow-surface'
                      : isDone
                      ? 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                      : 'bg-white/70 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  {isDone && !isCurrent ? (
                    <Check className="h-3 w-3 shrink-0" />
                  ) : (
                    <span className="font-mono">{stepNum}.</span>
                  )}
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Focused Step Body */}
      <div className="p-6 space-y-5">
        {step === 1 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                  {t('Optional · Can Skip')}
                </div>
                <h3 className="mt-1.5 text-base font-bold text-slate-900">
                  {t('Import notes & confusion gaps from a live class?')}
                </h3>
                <p className="text-xs text-slate-600">
                  {t('Pick a classroom board to pull its slides, exam alerts, and missed concepts automatically — or skip to start fresh.')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setImportRoomCode('');
                  markDoneAndGo(1, 2);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <SkipForward className="h-3.5 w-3.5 text-slate-500" />
                <span>{t('Skip (Start Blank)')}</span>
              </button>
            </div>

            {rooms.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center space-y-2">
                <BookOpen className="mx-auto h-6 w-6 text-slate-400" />
                <div className="text-xs font-semibold text-slate-800">
                  {t('No saved classroom sessions found yet')}
                </div>
                <p className="text-[11px] text-slate-600">
                  {t('Start blank now and paste notes or import PDFs anytime inside the workspace.')}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 max-h-64 overflow-y-auto pr-1 custom-scrollbar">
                {rooms.slice(0, 8).map((rm) => {
                  const selected = importRoomCode === rm.code;
                  return (
                    <button
                      key={rm.code}
                      type="button"
                      onClick={() => pickLessonRoom(rm)}
                      className={`flex flex-col justify-between rounded-xl border p-3.5 text-left transition ${
                        selected
                          ? 'border-emerald-700 bg-emerald-50/70 ring-2 ring-emerald-700/20'
                          : 'border-slate-200 bg-slate-50/70 hover:border-emerald-300 hover:bg-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="truncate text-xs font-bold text-slate-900">
                          {rm.title}
                        </span>
                        <span className="shrink-0 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold text-indigo-700">
                          {rm.code}
                        </span>
                      </div>
                      <div className="mt-2 flex items-center justify-between text-[11px] text-slate-600">
                        <span className="truncate">{rm.subject}</span>
                        <span>{new Date(rm.updatedAt).toLocaleDateString()}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex items-center justify-between border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={onBack}
                className="h-9 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {t('Cancel')}
              </button>
              <button
                type="button"
                onClick={() => markDoneAndGo(1, 2)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-700 px-4 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                <span>{importRoomCode ? t('Use {importRoomCode} & Continue', { importRoomCode }) : t('Start Blank')}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              markDoneAndGo(2, 3);
            }}
            className="space-y-4"
          >
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                {t('Required Step · Quick Setup')}
              </div>
              <h3 className="mt-1.5 text-base font-bold text-slate-900">
                {t('Name your Study Whiteboard & pick the subject')}
              </h3>
              <p className="text-xs text-slate-600">
                {t('Used to tailor AI explanations, formulas, and practice exams to your topic.')}
              </p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                {t('Study Board Title')}
              </label>
              <input aria-label={t('Study Board Title')}
                autoFocus
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t('e.g. Midterm Kinematics & Energy Review')}
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/15"
              />
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700">{t('Subject Area')}</label>
              <div className="flex flex-wrap gap-1.5">
                {SUBJECT_CHIPS.map((chip) => {
                  const active = subject.trim().toLowerCase() === chip.toLowerCase();
                  return (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setSubject(chip)}
                      className={`h-8 rounded-full px-3 text-xs font-semibold transition ${
                        active
                          ? 'bg-emerald-700 text-white shadow-surface'
                          : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {chip}
                    </button>
                  );
                })}
              </div>
              <input
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder={t('Or type any custom subject...')}
                className="h-9 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-medium text-slate-900 focus:border-emerald-700 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-between border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="h-9 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {t('Back')}
              </button>
              <button
                type="submit"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-700 px-4 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                <span>{t('Continue to Paper Style')}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </form>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                  {t('Optional · Can Skip')}
                </div>
                <h3 className="mt-1.5 text-base font-bold text-slate-900">
                  {t('Choose your whiteboard scratchpad paper')}
                </h3>
                <p className="text-xs text-slate-600">
                  {t('Switch paper style anytime while solving exercises inside Study Lab.')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setBackground('dots');
                  markDoneAndGo(3, 4);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <SkipForward className="h-3.5 w-3.5 text-slate-500" />
                <span>{t('Skip (Default Paper)')}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {PAPER_SWATCHES.map((swatch) => {
                const selected = background === swatch.id;
                return (
                  <button
                    key={swatch.id}
                    type="button"
                    onClick={() => {
                      setBackground(swatch.id);
                      markDoneAndGo(3, 4);
                    }}
                    className={`group flex flex-col gap-2 rounded-xl border p-3 text-left transition ${
                      selected
                        ? 'border-emerald-700 bg-emerald-50/40 ring-2 ring-emerald-700/20'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div
                      style={swatch.style}
                      className={`relative h-14 w-full overflow-hidden rounded-lg border ${swatch.previewClass}`}
                    >
                      {swatch.id === 'cornell' && (
                        <>
                          <div className="h-3 border-b border-slate-200 bg-slate-50" />
                          <div className="absolute bottom-0 left-[28%] top-3 w-px bg-indigo-200" />
                        </>
                      )}
                      {swatch.id === 'split' && (
                        <div className="h-full w-1/2 border-r border-dashed border-slate-300 bg-slate-50/70" />
                      )}
                      {selected && (
                        <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-700 text-white">
                          <Check className="h-3 w-3" />
                        </span>
                      )}
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-slate-900">{swatch.label}</div>
                      <div className="text-[11px] text-slate-500 leading-snug">{swatch.desc}</div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="h-9 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {t('Back')}
              </button>
              <button
                type="button"
                onClick={() => markDoneAndGo(3, 4)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-700 px-4 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                <span>{t('Continue')}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                  {t('Final Step · Optional Link')}
                </div>
                <h3 className="mt-1.5 text-base font-bold text-slate-900">
                  {t('Link a course for old homework & set your name')}
                </h3>
                <p className="text-xs text-slate-600">
                  {t('Linking a course lets Study Lab pull past assignments and question-bank problems directly.')}
                </p>
              </div>
              <button
                type="button"
                disabled={creating}
                onClick={() => void handleSubmitCreate(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <SkipForward className="h-3.5 w-3.5 text-slate-500" />
                <span>{t('Skip & Create Board')}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <UserCheck className="h-3.5 w-3.5 text-emerald-700" />
                  <span>{t('Your Name')}</span>
                </label>
                <input
                  aria-label={t('Your Name')}
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  placeholder={t('Student')}
                  className="h-9 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <GraduationCap className="h-3.5 w-3.5 text-indigo-600" />
                  <span>{t('Course Profile (Optional)')}</span>
                </label>
                <select
                  aria-label={t('Course Profile (Optional)')}
                  value={courseId}
                  onChange={(e) => setCourseId(e.target.value)}
                  className="h-9 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-emerald-700 focus:outline-none"
                >
                  <option value="">{t('No course linked')}</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.permanentCode})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Summary Preview Pill Bar */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 flex flex-wrap items-center gap-2 text-xs text-slate-700">
              <Sparkles className="h-4 w-4 text-emerald-700 shrink-0" />
              <span className="font-semibold text-slate-900">
                {title.trim() || (importRoomCode ? t('Study Lab ({importRoomCode})', { importRoomCode }) : t('Personal Study Whiteboard'))}
              </span>
              <span className="rounded-full bg-white border border-slate-200 px-2 py-0.5 text-[11px]">
                {subject.trim() || t('General Study')}
              </span>
              <span className="rounded-full bg-white border border-slate-200 px-2 py-0.5 text-[11px] capitalize">
                <Layers className="inline h-3 w-3 mr-1 text-indigo-600" />
                {background}{' '}{t('paper')}
              </span>
              {importRoomCode && (
                <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2 py-0.5 font-mono text-[11px] font-semibold text-indigo-700">
                  {t('Pre-import:')}{' '}{importRoomCode}
                </span>
              )}
            </div>

            {error && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                {error}
              </div>
            )}

            <div className="flex items-center justify-between border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setStep(3)}
                className="h-9 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {t('Back')}
              </button>
              <button
                type="button"
                disabled={creating}
                onClick={() => void handleSubmitCreate(false)}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-700 px-5 text-xs font-bold text-white shadow-surface hover:bg-emerald-800 disabled:opacity-50"
              >
                {creating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Check className="h-4 w-4" />
                )}
                <span>{creating ? t('Creating Study Whiteboard...') : t('Create Study Whiteboard')}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
