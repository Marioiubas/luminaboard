import React, { useEffect, useMemo, useState } from 'react';
import { RoomSummary, SessionRecap, TopicAnalyticsRecord } from '@shared/types';
import { getTeacherToken, teacherHeaders } from '../utils/aiSettingsStorage';
import {
  Archive,
  Award,
  BookOpen,
  CopyPlus,
  ExternalLink,
  Flame,
  GraduationCap,
  History,
  Layers,
  Search,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { t as tr, tn } from '../i18n';

interface ArchiveSessionsSectionProps {
  onResumeTeacher: (roomCode: string, token: string) => void;
  onReplayStudent: (roomCode: string) => void;
  onPracticeInStudyLab?: (room: RoomSummary) => void;
  recaps?: SessionRecap[];
}

type ArchiveFilter = 'all' | 'with_recaps' | 'recaps_only';

const INITIAL_VISIBLE_COUNT = 12;

function modeLabel(mode?: RoomSummary['sessionMode']): string | null {
  if (mode === 'tutoring') return '1-on-1';
  if (mode === 'online') return tr('Online');
  if (mode === 'classroom') return tr('Classroom');
  return null;
}

export const ArchiveSessionsSection: React.FC<ArchiveSessionsSectionProps> = ({
  onResumeTeacher,
  onReplayStudent,
  onPracticeInStudyLab,
  recaps: recapsProp,
}) => {
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [fetchedRecaps, setFetchedRecaps] = useState<SessionRecap[]>([]);
  const [topTopics, setTopTopics] = useState<TopicAnalyticsRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<ArchiveFilter>('all');
  const [showAllRooms, setShowAllRooms] = useState(false);
  const [confirmDeleteCode, setConfirmDeleteCode] = useState<string | null>(null);
  const [busyCode, setBusyCode] = useState<string | null>(null);

  const recaps = recapsProp ?? fetchedRecaps;

  const loadArchive = async () => {
    setLoading(true);
    setError(null);
    try {
      const roomsPromise = fetch('/api/rooms').then(async (res) => {
        if (!res.ok) throw new Error(tr('Could not load archived sessions.'));
        return (await res.json()) as {
          rooms?: RoomSummary[];
          topConfusingTopics?: TopicAnalyticsRecord[];
        };
      });

      const recapsPromise =
        recapsProp === undefined
          ? fetch('/api/recaps')
              .then((r) => (r.ok ? r.json() : null))
              .then((d) => (Array.isArray(d?.recaps) ? (d.recaps as SessionRecap[]) : []))
              .catch(() => [] as SessionRecap[])
          : Promise.resolve(null);

      const [roomsData, recapsData] = await Promise.all([roomsPromise, recapsPromise]);
      setRooms(roomsData.rooms || []);
      setTopTopics(roomsData.topConfusingTopics || []);
      if (recapsData !== null) {
        setFetchedRecaps(recapsData);
      }
    } catch {
      setError(tr('Could not load saved sessions right now. Please try refreshing.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadArchive();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const recapsByRoomCode = useMemo(() => {
    const map = new Map<string, SessionRecap[]>();
    for (const recap of recaps) {
      const key = recap.roomCode.toUpperCase();
      const existing = map.get(key);
      if (existing) {
        existing.push(recap);
      } else {
        map.set(key, [recap]);
      }
    }
    return map;
  }, [recaps]);

  const roomCodesSet = useMemo(() => new Set(rooms.map((r) => r.code.toUpperCase())), [rooms]);

  const roomsWithRecapsCount = useMemo(
    () => rooms.filter((rm) => (recapsByRoomCode.get(rm.code.toUpperCase())?.length ?? 0) > 0).length,
    [rooms, recapsByRoomCode]
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredRooms = useMemo(() => {
    return rooms.filter((rm) => {
      const linked = recapsByRoomCode.get(rm.code.toUpperCase()) || [];
      if (activeFilter === 'with_recaps' && linked.length === 0) return false;
      if (normalizedQuery) {
        const recapText = linked.map((r) => `${r.title} ${r.summary}`).join(' ');
        const hay = `${rm.code} ${rm.title} ${rm.subject} ${recapText}`.toLowerCase();
        if (!hay.includes(normalizedQuery)) return false;
      }
      return true;
    });
  }, [rooms, recapsByRoomCode, activeFilter, normalizedQuery]);

  const filteredRecaps = useMemo(() => {
    return recaps.filter((recap) => {
      if (!normalizedQuery) return true;
      const hay = `${recap.title} ${recap.subject} ${recap.roomCode} ${recap.summary}`.toLowerCase();
      return hay.includes(normalizedQuery);
    });
  }, [recaps, normalizedQuery]);

  const standaloneRecaps = useMemo(
    () => filteredRecaps.filter((recap) => !roomCodesSet.has(recap.roomCode.toUpperCase())),
    [filteredRecaps, roomCodesSet]
  );

  const visibleRooms = showAllRooms
    ? filteredRooms
    : filteredRooms.slice(0, INITIAL_VISIBLE_COUNT);

  const handleClone = async (code: string) => {
    setBusyCode(code);
    setError(null);
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(code)}/duplicate`, {
        method: 'POST',
        headers: teacherHeaders(code),
      });
      if (!res.ok) {
        setError(tr('Could not clone session {code}.', { code }));
        return;
      }
      const data = (await res.json()) as { room: { code: string }; teacherToken: string };
      onResumeTeacher(data.room.code, data.teacherToken);
    } catch {
      setError(tr('Could not clone session {code}.', { code }));
    } finally {
      setBusyCode(null);
    }
  };

  const handleDelete = async (code: string) => {
    setBusyCode(code);
    setError(null);
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(code)}`, { method: 'DELETE', headers: teacherHeaders(code) });
      if (!res.ok) {
        setError(tr('Could not delete session {code}.', { code }));
        return;
      }
      setConfirmDeleteCode(null);
      setRooms((prev) => prev.filter((r) => r.code !== code));
    } catch {
      setError(tr('Could not delete session {code}.', { code }));
    } finally {
      setBusyCode(null);
    }
  };

  return (
    <section className="space-y-4">
      {/* Header & Controls */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-surface space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {tr('Saved Sessions & Parent Recaps')}
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              {tr('Resume past boards, open student study replays, clone slide decks, or share generated recaps and homework.')}
            </p>
          </div>
          {!loading && (
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500 tabular-nums">
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-700">
                {tn(rooms.length, '{n} session', '{n} sessions')}
              </span>
              {recaps.length > 0 && (
                <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-emerald-700">
                  {recaps.length} {recaps.length === 1 ? 'recap' : 'recaps'}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Historical Confusion Topics */}
        {topTopics.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-rose-700">
              <Flame className="h-3.5 w-3.5" />
              {tr('Recurring Confusion Topics:')}
            </span>
            {topTopics.slice(0, 5).map((t) => (
              <button
                key={t.topic}
                type="button"
                onClick={() => setSearchQuery(t.topic)}
                className="h-8 rounded-full border border-rose-200 bg-white px-3 text-xs font-medium text-rose-800 hover:bg-rose-100/70 transition tabular-nums"
                title={tr('Filter sessions by {topic}', { topic: t.topic })}
              >
                {t.topic} ({t.confusionTotal})
              </button>
            ))}
          </div>
        )}

        {/* Search & Filter Row */}
        {(rooms.length > 0 || recaps.length > 0) && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative min-w-[220px] flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={tr('Search by title, subject, room code, or recap...')}
                className="h-9 w-full rounded-lg border border-slate-300 bg-slate-50 pl-9 pr-8 text-xs font-medium text-slate-900 placeholder:text-slate-500 focus:border-indigo-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label={tr('Clear search')}
                  className="absolute right-0.5 top-0.5 flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-800"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="inline-flex items-center gap-1 rounded-xl bg-slate-100 p-1">
              {[
                { id: 'all' as ArchiveFilter, label: tr('All Sessions ({roomsCount})', { roomsCount: rooms.length }) },
                { id: 'with_recaps' as ArchiveFilter, label: tr('With Recaps ({roomsWithRecapsCount})', { roomsWithRecapsCount }) },
                { id: 'recaps_only' as ArchiveFilter, label: tr('Recaps & HW ({recapsCount})', { recapsCount: recaps.length }) },
              ].map((tab) => {
                const active = activeFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveFilter(tab.id)}
                    className={`h-8 rounded-lg px-3 text-xs font-semibold transition whitespace-nowrap tabular-nums ${
                      active
                        ? 'bg-white text-slate-900 shadow-surface'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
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
              {tr('Dismiss')}
            </button>
          </div>
        )}
      </div>

      {/* Loading Skeletons */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-surface space-y-3 animate-pulse"
            >
              <div className="flex items-center justify-between">
                <div className="h-5 w-16 rounded-lg bg-slate-200" />
                <div className="h-4 w-20 rounded-lg bg-slate-100" />
              </div>
              <div className="h-4 w-3/4 rounded-lg bg-slate-200" />
              <div className="h-3 w-1/2 rounded-lg bg-slate-100" />
              <div className="flex gap-2 pt-2">
                <div className="h-8 flex-1 rounded-lg bg-slate-200" />
                <div className="h-8 w-8 rounded-lg bg-slate-100" />
              </div>
            </div>
          ))}
        </div>
      ) : rooms.length === 0 && recaps.length === 0 ? (
        /* Empty State */
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center shadow-surface">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-600">
            <Archive className="h-6 w-6" />
          </div>
          <h3 className="text-sm font-semibold text-slate-900">
            {tr('No saved sessions or recaps yet')}
          </h3>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-600">
            {tr('Every whiteboard session you launch is saved automatically so you can resume teaching, replay slides for absent students, or generate parent recaps and homework.')}
          </p>
        </div>
      ) : activeFilter === 'recaps_only' ? (
        /* Dedicated Recaps & Homework View */
        filteredRecaps.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-surface">
            <Award className="mx-auto mb-2 h-6 w-6 text-slate-500" />
            <div className="text-sm font-semibold text-slate-900">{tr('No matching recaps found')}</div>
            <p className="mt-1 text-xs text-slate-600">
              {tr('Generate a recap from inside any live classroom to share session notes and auto-graded homework.')}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {filteredRecaps.map((recap) => (
              <div
                key={recap.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-surface hover:border-slate-300 transition"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="rounded-lg border border-indigo-200 bg-indigo-50 px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-indigo-700">
                        {recap.roomCode}
                      </span>
                      <span className="truncate font-medium text-slate-600">{recap.subject}</span>
                    </div>
                    <span className="shrink-0 tabular-nums">
                      {new Date(recap.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900">{recap.title}</h3>
                  <p className="line-clamp-2 text-xs leading-relaxed text-slate-600">
                    {recap.summary}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3">
                  <a
                    href={`/?view=recap&id=${encodeURIComponent(recap.id)}`}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-xs font-semibold text-white hover:bg-indigo-700 transition"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>{tr('View Recap')}</span>
                  </a>
                  {recap.homeworkId && (
                    <a
                      href={`/?view=homework&id=${encodeURIComponent(recap.homeworkId)}`}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 transition"
                    >
                      <Layers className="h-3.5 w-3.5" />
                      <span>{tr('Open Homework')}</span>
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        /* Unified Session History Cards */
        <div className="space-y-4">
          {filteredRooms.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-surface">
              <Search className="mx-auto mb-2 h-6 w-6 text-slate-500" />
              <div className="text-sm font-semibold text-slate-900">
                {tr('No sessions match your filter')}
              </div>
              <p className="mt-1 text-xs text-slate-600">
                {tr('Try clearing your search query or switching back to All Sessions.')}
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setActiveFilter('all');
                }}
                className="mt-3 inline-flex h-8 items-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {tr('Reset filters')}
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {visibleRooms.map((rm) => {
                  const savedToken = getTeacherToken(rm.code);
                  const linkedRecaps = recapsByRoomCode.get(rm.code.toUpperCase()) || [];
                  const latestRecap = linkedRecaps[0];
                  const modeText = modeLabel(rm.sessionMode);
                  const isConfirming = confirmDeleteCode === rm.code;
                  const isBusy = busyCode === rm.code;

                  return (
                    <article
                      key={rm.code}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-surface transition hover:border-slate-300"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className="rounded-lg border border-indigo-200 bg-indigo-50 px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-indigo-700">
                              {rm.code}
                            </span>
                            {modeText && (
                              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                                {modeText}
                              </span>
                            )}
                          </div>
                          <span className="inline-flex items-center gap-1 text-xs text-slate-500 tabular-nums">
                            <History className="h-3.5 w-3.5" />
                            {new Date(rm.updatedAt).toLocaleDateString()}
                          </span>
                        </div>

                        <div>
                          <h3 className="truncate text-sm font-semibold text-slate-900">
                            {rm.title}
                          </h3>
                          <p className="mt-0.5 truncate text-xs text-slate-600 tabular-nums">
                            {tr(rm.subject)} · {tn(rm.pageCount, '{n} slide', '{n} slides')} ·{' '}
                            {tn(rm.artifactCount, '{n} AI item', '{n} AI items')}
                          </p>
                        </div>

                        {/* Unified Linked Recap & Homework Strip */}
                        {latestRecap && (
                          <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-2.5 space-y-1.5">
                            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-emerald-800">
                              <span className="inline-flex items-center gap-1">
                                <Award className="h-3.5 w-3.5 text-emerald-700" />
                                {tr('Recap Ready')}
                              </span>
                              {linkedRecaps.length > 1 && (
                                <span className="text-xs font-medium text-emerald-700 tabular-nums">
                                  +{linkedRecaps.length - 1}{' '}{tr('more')}
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <a
                                href={`/?view=recap&id=${encodeURIComponent(latestRecap.id)}`}
                                className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-200 bg-white px-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100/70 transition"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                                <span>{tr('Recap')}</span>
                              </a>
                              {latestRecap.homeworkId && (
                                <a
                                  href={`/?view=homework&id=${encodeURIComponent(latestRecap.homeworkId)}`}
                                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-indigo-200 bg-white px-2.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 transition"
                                >
                                  <Layers className="h-3.5 w-3.5" />
                                  <span>{tr('Homework')}</span>
                                </a>
                              )}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Card Action Row / Inline Delete Confirmation */}
                      <div className="border-t border-slate-200 pt-3">
                        {isConfirming ? (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-rose-700">
                              {tr('Delete session?')}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setConfirmDeleteCode(null)}
                                className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                              >
                                {tr('Cancel')}
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleDelete(rm.code)}
                                className="h-8 rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                              >
                                {isBusy ? tr('Deleting...') : tr('Delete')}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            {savedToken ? (
                              <>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => onResumeTeacher(rm.code, savedToken)}
                                  className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-xs font-semibold text-white hover:bg-indigo-700 transition disabled:opacity-50"
                                >
                                  <GraduationCap className="h-3.5 w-3.5" />
                                  <span>{tr('Resume')}</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => onReplayStudent(rm.code)}
                                  title={tr('Open student study & replay view')}
                                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
                                >
                                  <BookOpen className="h-3.5 w-3.5 text-emerald-700" />
                                  <span>{tr('Replay')}</span>
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => onReplayStudent(rm.code)}
                                className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800 transition disabled:opacity-50"
                              >
                                <BookOpen className="h-3.5 w-3.5" />
                                <span>{tr('Study / Replay')}</span>
                              </button>
                            )}

                            {onPracticeInStudyLab && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => onPracticeInStudyLab(rm)}
                                title={tr('Open personal Self-Study Whiteboard with notes & exercises from this lesson')}
                                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition disabled:opacity-50"
                              >
                                <Target className="h-3.5 w-3.5" />
                                <span>{tr('Study Lab')}</span>
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleClone(rm.code)}
                              title={tr('Clone slides & artifacts into a fresh board')}
                              aria-label={tr('Clone {title}', { title: rm.title })}
                              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition disabled:opacity-50"
                            >
                              <CopyPlus className="h-3.5 w-3.5" />
                            </button>

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmDeleteCode(rm.code)}
                              title={tr('Delete archived session')}
                              aria-label={tr('Delete {title}', { title: rm.title })}
                              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-600 transition disabled:opacity-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Explicit Pagination Footer (No Silent Cap) */}
              {filteredRooms.length > INITIAL_VISIBLE_COUNT && (
                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600 shadow-surface">
                  <span className="tabular-nums">
                    {tr('Showing')}{' '}{visibleRooms.length} of {filteredRooms.length}{' '}{tr('sessions')}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAllRooms((s) => !s)}
                    className="h-8 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                  >
                    {showAllRooms ? tr('Show fewer') : tr('Show all {filteredRoomsCount} sessions', { filteredRoomsCount: filteredRooms.length })}
                  </button>
                </div>
              )}
            </>
          )}

          {/* Standalone Recaps whose original board was deleted */}
          {activeFilter === 'all' && standaloneRecaps.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-surface space-y-3">
              <div className="flex items-center gap-2">
                <Award className="h-4 w-4 text-emerald-700" />
                <h3 className="text-sm font-semibold text-slate-900">
                  {tr('Additional Shareable Recaps & Homework')}
                </h3>
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {standaloneRecaps.map((recap) => (
                  <div
                    key={recap.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-slate-900">
                        {recap.title}
                      </div>
                      <div className="text-xs text-slate-500 tabular-nums">
                        {recap.subject}{' '}{tr('· Room')}{' '}{recap.roomCode} ·{' '}
                        {new Date(recap.createdAt).toLocaleDateString()}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <a
                        href={`/?view=recap&id=${encodeURIComponent(recap.id)}`}
                        className="inline-flex h-8 items-center gap-1 rounded-lg bg-indigo-600 px-2.5 text-xs font-semibold text-white hover:bg-indigo-700"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>{tr('Recap')}</span>
                      </a>
                      {recap.homeworkId && (
                        <a
                          href={`/?view=homework&id=${encodeURIComponent(recap.homeworkId)}`}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                        >
                          <Layers className="h-3.5 w-3.5" />
                          <span>{tr('HW')}</span>
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
