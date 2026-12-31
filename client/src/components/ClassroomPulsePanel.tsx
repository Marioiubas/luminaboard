import { splitOptions } from '@shared/optionList';
import React, { useState } from 'react';
import { PulseStatus, QuickPoll, StudentPresence, StudentQuestion, UserRole } from '@shared/types';
import {
  AlertTriangle,
  BarChart2,
  CheckCircle2,
  HelpCircle,
  MessageSquarePlus,
  PenTool,
  Pin,
  Send,
  ThumbsUp,
  Users,
  XCircle,
} from 'lucide-react';
import { t, tn } from '../i18n';

interface ClassroomPulsePanelProps {
  role: UserRole;
  students: StudentPresence[];
  activePoll: QuickPoll | null;
  questions: StudentQuestion[];
  myClientId: string;
  myPulse?: PulseStatus;
  chalkHolderClientId?: string | null;
  onGrantChalk?: (studentClientId: string | null) => void;
  onUpdatePulse?: (pulse: PulseStatus) => void;
  /** The student's own hand: undefined when down, else the place in the queue. */
  myHand?: number;
  onRaiseHand?: (up: boolean) => void;
  onCreatePoll?: (question: string, options: string[]) => void;
  onVotePoll?: (pollId: string, optionId: string) => void;
  onClosePoll?: (pollId: string) => void;
  onAskQuestion?: (text: string, anonymous: boolean) => void;
  onUpvoteQuestion?: (questionId: string) => void;
  onMarkAnswered?: (questionId: string, answered: boolean) => void;
  onPinQuestion?: (questionId: string, pinned: boolean) => void;
  onSavePollToBank?: (poll: QuickPoll) => void;
}

export const ClassroomPulsePanel: React.FC<ClassroomPulsePanelProps> = ({
  role,
  students,
  activePoll,
  questions,
  myClientId,
  myPulse = 'following',
  chalkHolderClientId = null,
  onGrantChalk,
  onUpdatePulse,
  myHand,
  onRaiseHand,
  onCreatePoll,
  onVotePoll,
  onClosePoll,
  onAskQuestion,
  onUpvoteQuestion,
  onMarkAnswered,
  onPinQuestion,
  onSavePollToBank,
}) => {
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptionsText, setPollOptionsText] = useState(() => t('Yes,No,Need an example'));
  const [qaText, setQaText] = useState('');
  const [qaAnon, setQaAnon] = useState(false);

  const onlineStudents = students.filter((s) => s.online);
  const followingCount = onlineStudents.filter((s) => s.pulse === 'following').length;
  const slowCount = onlineStudents.filter((s) => s.pulse === 'slow_down').length;
  const lostCount = onlineStudents.filter((s) => s.pulse === 'lost').length;
  const totalOnline = onlineStudents.length;
  const confusionRatio = totalOnline > 0 ? (slowCount + lostCount) / totalOnline : 0;

  const sortedQuestions = [...questions].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    if (a.answered !== b.answered) return a.answered ? 1 : -1;
    return b.upvotes - a.upvotes || b.createdAt - a.createdAt;
  });

  const totalPollVotes = activePoll
    ? activePoll.options.reduce((sum, o) => sum + o.votes, 0)
    : 0;
  const alreadyVoted = activePoll ? activePoll.votedClientIds.includes(myClientId) : false;

  const launchPresetPoll = (question: string, options: string[]) => {
    onCreatePoll?.(question, options);
  };

  return (
    <div className="space-y-4">
      {/* Understanding Pulse */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-3 shadow-sm">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
            <Users className="w-4 h-4 text-indigo-600" />
            {t('Classroom Pulse (')}{totalOnline}{' '}{t('online)')}
          </span>
        </div>

        {role === 'teacher' ? (
          <>
            {confusionRatio >= 0.25 && totalOnline > 0 && (
              <div className="flex items-center gap-2 rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700 animate-pulse">
                <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                {slowCount + lostCount} of {totalOnline}{' '}{t('students need a slower pace or recap!')}
              </div>
            )}
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 py-2 px-1">
                <div className="text-base font-extrabold text-emerald-700">{followingCount}</div>
                <div className="text-[10px] font-bold text-emerald-800">{t('Following')}</div>
              </div>
              <div className="rounded-xl bg-amber-50 border border-amber-200 py-2 px-1">
                <div className="text-base font-extrabold text-amber-700">{slowCount}</div>
                <div className="text-[10px] font-bold text-amber-800">{t('Slow Down')}</div>
              </div>
              <div className="rounded-xl bg-rose-50 border border-rose-200 py-2 px-1">
                <div className="text-base font-extrabold text-rose-700">{lostCount}</div>
                <div className="text-[10px] font-bold text-rose-800">{t('I\'m Lost')}</div>
              </div>
            </div>

            {onGrantChalk && onlineStudents.length > 0 && (
              <div className="pt-2 border-t border-slate-100 space-y-1.5">
                <div className="text-[11px] font-bold text-slate-600 flex items-center justify-between">
                  <span>{t('Hand the Chalk (Board Collaboration)')}</span>
                </div>
                <div className="space-y-1 max-h-28 overflow-y-auto custom-scrollbar">
                  {onlineStudents.map((st) => {
                    const hasChalk = chalkHolderClientId === st.clientId;
                    return (
                      <div
                        key={st.clientId}
                        className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={`w-2 h-2 rounded-full flex-shrink-0 ${
                              st.pulse === 'following'
                                ? 'bg-emerald-500'
                                : st.pulse === 'slow_down'
                                ? 'bg-amber-500'
                                : 'bg-rose-500'
                            }`}
                          />
                          <span className="font-semibold text-slate-800 truncate">{st.name}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => onGrantChalk(hasChalk ? null : st.clientId)}
                          className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold transition-all ${
                            hasChalk
                              ? 'bg-rose-600 text-white'
                              : 'bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-50'
                          }`}
                        >
                          <PenTool className="w-3 h-3" />
                          {hasChalk ? t('Take Back') : t('Hand Chalk')}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'following', label: t('Following'), active: 'bg-emerald-600 text-white border-emerald-600' },
                { id: 'slow_down', label: t('Slow Down'), active: 'bg-amber-500 text-white border-amber-500' },
                { id: 'lost', label: t('I\'m Lost'), active: 'bg-rose-600 text-white border-rose-600' },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => onUpdatePulse?.(btn.id)}
                className={`rounded-xl border py-2 px-2 text-xs font-bold transition-all ${
                  myPulse === btn.id
                    ? btn.active + ' shadow-sm'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        )}
        {role === 'student' && onRaiseHand && (
          <button
            type="button"
            aria-pressed={Boolean(myHand)}
            onClick={() => onRaiseHand(!myHand)}
            className={`min-h-9 w-full rounded-xl border px-2 text-xs font-bold transition-all ${myHand ? 'border-sky-600 bg-sky-700 text-white' : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'}`}
          >
            <span aria-hidden>✋</span> {myHand ? t('Your hand is up (place {n}). Lower it', { n: myHand }) : t('Raise hand')}
          </button>
        )}
      </div>

      {/* Live Quick Poll */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-3 shadow-sm">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
            <BarChart2 className="w-4 h-4 text-emerald-600" />
            {t('Live Quick Poll')}
          </span>
          <div className="flex items-center gap-2">
            {role === 'teacher' && activePoll && onSavePollToBank && (
              <button
                type="button"
                onClick={() => onSavePollToBank(activePoll)}
                className="text-[11px] font-semibold text-indigo-600 hover:underline"
              >
                {t('Save to Bank')}
              </button>
            )}
            {role === 'teacher' && activePoll && !activePoll.closed && (
              <button
                type="button"
                onClick={() => onClosePoll?.(activePoll.id)}
                className="text-[11px] font-bold text-rose-600 hover:underline"
              >
                {t('Close Poll')}
              </button>
            )}
          </div>
        </div>

        {activePoll && (
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-900">{activePoll.question}</div>
              <span className="text-[10px] font-semibold text-slate-500">
                {tn(totalPollVotes, '{n} vote', '{n} votes')}
              </span>
            </div>
            <div className="space-y-1.5">
              {activePoll.options.map((opt) => {
                const pct = totalPollVotes > 0 ? Math.round((opt.votes / totalPollVotes) * 100) : 0;
                const canVote = role === 'student' && !activePoll.closed && !alreadyVoted;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={!canVote}
                    onClick={() => onVotePoll?.(activePoll.id, opt.id)}
                    className={`relative w-full overflow-hidden rounded-lg border px-2.5 py-2 text-left text-xs transition-all ${
                      canVote
                        ? 'border-indigo-200 bg-white hover:border-indigo-500 cursor-pointer'
                        : 'border-slate-200 bg-white cursor-default'
                    }`}
                  >
                    <div
                      style={{ width: `${pct}%` }}
                      className="absolute inset-y-0 left-0 bg-indigo-100/80 transition-all duration-300"
                    />
                    <div className="relative flex items-center justify-between font-semibold text-slate-800">
                      <span>{opt.label}</span>
                      <span className="text-[11px] text-indigo-700 font-bold">
                        {opt.votes} ({pct}%)
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {role === 'teacher' && (
          <div className="space-y-2 pt-1">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => launchPresetPoll(t('Did that derivation make sense?'), ['Yes, clear!', t('Almost'), t('Review again')])}
                className="rounded-lg bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1 text-[11px] font-bold text-indigo-700"
              >
                {t('+ Check Understanding')}
              </button>
              <button
                type="button"
                onClick={() => launchPresetPoll('Quick Choice (A / B / C / D)', ['A', 'B', 'C', 'D'])}
                className="rounded-lg bg-emerald-50 hover:bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-700"
              >
                + A / B / C / D
              </button>
              <button
                type="button"
                onClick={() => launchPresetPoll(t('Confidence Level (1–5)'), ['1', '2', '3', '4', '5'])}
                className="rounded-lg bg-amber-50 hover:bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-700"
              >
                {t('+ 1–5 Confidence')}
              </button>
            </div>
            <div className="space-y-1.5">
              <input
                type="text"
                value={pollQuestion}
                onChange={(e) => setPollQuestion(e.target.value)}
                placeholder={t('Custom poll question...')}
                className="w-full rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs outline-none focus:border-indigo-500"
              />
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={pollOptionsText}
                  onChange={(e) => setPollOptionsText(e.target.value)}
                  placeholder={t('Answer options, separated by commas or |')}
                  className="flex-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs outline-none focus:border-indigo-500"
                />
                <button
                  type="button"
                  disabled={!pollQuestion.trim()}
                  onClick={() => {
                    const opts = splitOptions(pollOptionsText);
                    if (pollQuestion.trim() && opts.length >= 2) {
                      onCreatePoll?.(pollQuestion.trim(), opts);
                      setPollQuestion('');
                    }
                  }}
                  className="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-40"
                >
                  {t('Launch')}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Student Questions Feed */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-3 shadow-sm">
        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
          <HelpCircle className="w-4 h-4 text-violet-600" />
          {t('Student Q&A (')}{questions.filter((q) => !q.answered).length}{' '}{t('open)')}
        </div>

        {role === 'student' && onAskQuestion && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!qaText.trim()) return;
              onAskQuestion(qaText.trim(), qaAnon);
              setQaText('');
            }}
            className="space-y-2"
          >
            <div className="flex gap-1.5">
              <input
                type="text"
                value={qaText}
                onChange={(e) => setQaText(e.target.value)}
                placeholder={t('Ask the teacher a question...')}
                className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
              />
              <button
                type="submit"
                disabled={!qaText.trim()}
                className="rounded-xl bg-indigo-600 px-3 py-2 text-white hover:bg-indigo-700 disabled:opacity-40"
                title={t('Send question')}
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>
            <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={qaAnon}
                onChange={(e) => setQaAnon(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600"
              />
              {t('Ask anonymously')}
            </label>
          </form>
        )}

        <div className="space-y-2 max-h-64 overflow-y-auto custom-scrollbar pr-0.5">
          {sortedQuestions.length === 0 ? (
            <div className="text-center py-4 text-xs text-slate-500">
              <MessageSquarePlus className="w-5 h-5 mx-auto mb-1 opacity-60" />
              {t('No questions yet.')}
            </div>
          ) : (
            sortedQuestions.map((q) => {
              const upvoted = q.upvotedBy.includes(myClientId);
              return (
                <div
                  key={q.id}
                  className={`rounded-xl border p-2.5 text-xs space-y-1.5 ${
                    q.answered
                      ? 'bg-slate-50 border-slate-200 opacity-65'
                      : q.pinned
                      ? 'bg-indigo-50/70 border-indigo-300'
                      : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-semibold text-slate-900 leading-snug">{q.text}</div>
                    <button
                      type="button"
                      onClick={() => onUpvoteQuestion?.(q.id)}
                      className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold flex-shrink-0 ${
                        upvoted
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      <ThumbsUp className="w-3 h-3" />
                      {q.upvotes}
                    </button>
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-slate-500">
                    <span>
                      {q.authorName}{' '}&bull;{' '}
                      {new Date(q.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                    {role === 'teacher' && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onPinQuestion?.(q.id, !q.pinned)}
                          className={`inline-flex items-center gap-0.5 font-bold ${
                            q.pinned ? 'text-indigo-700' : 'text-slate-500 hover:text-slate-900'
                          }`}
                        >
                          <Pin className="w-3 h-3" /> {q.pinned ? t('Pinned') : t('Pin')}
                        </button>
                        <button
                          type="button"
                          onClick={() => onMarkAnswered?.(q.id, !q.answered)}
                          className={`inline-flex items-center gap-0.5 font-bold ${
                            q.answered ? 'text-emerald-700' : 'text-slate-500 hover:text-emerald-700'
                          }`}
                        >
                          {q.answered ? (
                            <>
                              <XCircle className="w-3 h-3" />{' '}{t('Reopen')}
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="w-3 h-3" />{' '}{t('Answered')}
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
