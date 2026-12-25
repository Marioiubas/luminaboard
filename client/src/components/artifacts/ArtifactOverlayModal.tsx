import React from 'react';
import {
  AIArtifact,
  QuizAggregatedResults,
  QuizSubmission,
  SyncedState,
  UserRole,
} from '@shared/types';
import { AnimationArtifactView } from './AnimationArtifactView';
import { DashboardArtifactView } from './LazyDashboard';
import { NotesArtifactView } from './NotesArtifactView';
import { QuizArtifactView } from './QuizArtifactView';
import {
  BarChart3,
  BookOpenCheck,
  Cast,
  Eye,
  EyeOff,
  HelpCircle,
  Lock,
  Pin,
  PlayCircle,
  Sparkles,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { t } from '../../i18n';
import { Dialog } from '../Dialog';

interface ArtifactOverlayModalProps {
  artifact: AIArtifact;
  role: UserRole;
  isLiveActive: boolean;
  onlineStudentCount: number;
  quizResults?: QuizAggregatedResults;
  myQuizSubmission?: QuizSubmission;
  syncMode?: 'follow_teacher' | 'student_sandbox';
  syncedState?: SyncedState;
  onChangeSyncMode?: (mode: 'follow_teacher' | 'student_sandbox') => void;
  onSyncStateChange?: (state: SyncedState) => void;
  onPinToBoard?: () => void;
  onClose: () => void;
  onPushLive?: () => void;
  onStopLive?: () => void;
  onDelete?: () => void;
  onSubmitQuiz?: (answers: number[]) => void;
  onToggleQuizReveal?: (revealed: boolean) => void;
  /** Teacher only: hide the answer key on this (possibly projected) screen. */
  answerKeyHidden?: boolean;
  onToggleAnswerKey?: () => void;
}

const KIND_META = {
  quiz: { label: t('Live Quiz'), icon: <HelpCircle className="w-4 h-4" />, badge: 'bg-indigo-100 text-indigo-700' },
  dashboard: { label: t('Interactive Graph'), icon: <BarChart3 className="w-4 h-4" />, badge: 'bg-emerald-100 text-emerald-700' },
  animation: { label: t('Interactive Simulation'), icon: <PlayCircle className="w-4 h-4" />, badge: 'bg-violet-100 text-violet-700' },
  notes: { label: t('Study Notes'), icon: <BookOpenCheck className="w-4 h-4" />, badge: 'bg-amber-100 text-amber-700' },
};

export const ArtifactOverlayModal: React.FC<ArtifactOverlayModalProps> = ({
  artifact,
  role,
  isLiveActive,
  onlineStudentCount,
  quizResults,
  myQuizSubmission,
  syncMode = 'follow_teacher',
  syncedState,
  onChangeSyncMode,
  onSyncStateChange,
  onPinToBoard,
  onClose,
  onPushLive,
  onStopLive,
  onDelete,
  onSubmitQuiz,
  onToggleQuizReveal,
  answerKeyHidden = false,
  onToggleAnswerKey,
}) => {
  const meta = KIND_META[artifact.kind];
  const supportsSync = artifact.kind === 'dashboard' || artifact.kind === 'animation';

  return (
    <Dialog onClose={onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-sm p-3 sm:p-6">
      <div className="w-full max-w-5xl max-h-[92vh] flex flex-col rounded-3xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-3">
            <span className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-bold ${meta.badge}`}>
              {meta.icon}
              {meta.label}
            </span>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 leading-tight">{artifact.title}</h3>
              <div className="flex items-center gap-2 mt-0.5 text-[11px] font-medium text-slate-500">
                <span className="inline-flex items-center gap-1 text-indigo-600 font-semibold">
                  <Sparkles className="w-3 h-3" /> {artifact.providerUsed === 'lesson' ? t('Ready lesson') : artifact.providerUsed}
                </span>
                {role === 'student' && isLiveActive && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-600 animate-pulse" />
                    {t('Pushed Live by Teacher')}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {role === 'teacher' && supportsSync && onChangeSyncMode && (
              <button
                type="button"
                onClick={() =>
                  onChangeSyncMode(
                    syncMode === 'follow_teacher' ? 'student_sandbox' : 'follow_teacher'
                  )
                }
                title={t('Choose whether students follow your slider adjustments in lockstep or explore independently')}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-all ${
                  syncMode === 'follow_teacher'
                    ? 'bg-amber-50 border-amber-200 text-amber-800'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                }`}
              >
                {syncMode === 'follow_teacher' ? (
                  <>
                    <Lock className="w-3.5 h-3.5" />{' '}{t('Follow Teacher')}
                  </>
                ) : (
                  <>
                    <Unlock className="w-3.5 h-3.5" />{' '}{t('Explore Freely')}
                  </>
                )}
              </button>
            )}

            {role === 'teacher' && artifact.kind === 'quiz' && onToggleAnswerKey && !artifact.revealed && (
              <button
                type="button"
                onClick={onToggleAnswerKey}
                aria-pressed={!answerKeyHidden}
                title={t('Your screen may be on the projector. Hide the answers here until you reveal them to the class.')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                {answerKeyHidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                {answerKeyHidden ? t('Answer key hidden') : t('Hide answer key')}
              </button>
            )}

            {role === 'teacher' && onPinToBoard && (
              <button
                type="button"
                onClick={onPinToBoard}
                title={t('Pin directly onto the whiteboard canvas so you can draw annotations around or over it')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-50"
              >
                <Pin className="w-3.5 h-3.5" />
                {t('Pin to Board')}
              </button>
            )}

            {role === 'teacher' && (
              <>
                {isLiveActive ? (
                  <button
                    type="button"
                    onClick={onStopLive}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-rose-700"
                  >
                    <Cast className="w-4 h-4" />
                    {t('Live on Student Screens (Stop)')}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onPushLive}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-indigo-700"
                  >
                    <Cast className="w-4 h-4" />
                    {t('Push Live to Students')}
                  </button>
                )}
                {onDelete && (
                  <button
                    type="button"
                    onClick={onDelete}
                    title={t('Delete artifact')}
                    className="rounded-xl p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </>
            )}

            <button
              type="button"
              onClick={onClose}
              className="rounded-xl p-2 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
              title={t('Close')}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar p-6">
          {artifact.kind === 'quiz' && (
            <QuizArtifactView
              artifact={artifact}
              role={role}
              onlineStudentCount={onlineStudentCount}
              results={quizResults}
              mySubmission={myQuizSubmission}
              onSubmitQuiz={onSubmitQuiz}
              onToggleReveal={onToggleQuizReveal}
              hideAnswerKey={answerKeyHidden}
            />
          )}
          {artifact.kind === 'dashboard' && (
            <DashboardArtifactView
              artifact={artifact}
              syncMode={syncMode}
              syncedState={syncedState}
              canEditSync={role === 'teacher'}
              onSyncStateChange={onSyncStateChange}
            />
          )}
          {artifact.kind === 'animation' && (
            <AnimationArtifactView
              artifact={artifact}
              syncMode={syncMode}
              syncedState={syncedState}
              canEditSync={role === 'teacher'}
              onSyncStateChange={onSyncStateChange}
            />
          )}
          {artifact.kind === 'notes' && <NotesArtifactView artifact={artifact} />}
        </div>
      </div>
    </Dialog>
  );
};
