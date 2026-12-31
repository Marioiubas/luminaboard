import type { ClassGroups } from '../shared/learning/groups';
import type { LessonPlan } from '../shared/lesson/plan';
import crypto from 'node:crypto';
import { placeElement } from '../shared/layers';
import { AIRunContext, contextForRoom } from './aiContext';
import {
  AIArtifact,
  BoardBackground,
  BoardElement,
  BoardPage,
  ClassTimerState,
  ClassroomIntelligence,
  ConfusionPin,
  ImportedSource,
  PinnedWidget,
  PulseStatus,
  QuickPoll,
  QuizAggregatedResults,
  QuizArtifact,
  QuizSubmission,
  LiveNotesState,
  RoomState,
  RoomSummary,
  SessionMode,
  StudentMiniBoard,
  StudentPresence,
  StudentQuestion,
  TemplateId,
  TimelineSnapshot,
  TopicAnalyticsRecord,
  TranscriptSegment,
  WaitingStudent,
  LessonLanguage,
  SketchState,
  SyncedState,
} from '../shared/types';
import type { LessonChapter } from '../shared/books/types';
import { labWidget } from '../shared/lab/widget';
import { exerciseResults } from './exerciseResults';
import { luminaDb, studentStore, type OpMarks, type ViewerScope } from './db';
import { memberScope } from './students';
import { buildTemplatePage } from './templates';
import { localizeTemplatePage } from './templatesEl';
import { emptyLiveNotesState } from './ai/liveNotesEngine';
import { applyRetention as applyRetentionRules } from './retention';
import { cleanTeams, type Scoreboard } from '../shared/scoreboard';

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_SNAPSHOTS = 40;
const MAX_TRANSCRIPT = 250;

export interface InternalRoom {
  state: RoomState;
  teacherToken: string;
  ownerUserId?: string | null;
  quizSubmissions: Map<string, Map<string, QuizSubmission>>; // artifactId -> (clientId -> submission)
  admittedClientIds: Set<string>;
  /** For each device journal, the last change taken in: saved with the board itself, so never apart from it. */
  opMarks?: OpMarks;
}

function generateCode(length = 6): string {
  let code = '';
  for (let i = 0; i < length; i++) {
    code += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
  }
  return code;
}

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

export function createEmptyIntelligence(): ClassroomIntelligence {
  return {
    updatedAt: 0,
    providerUsed: 'Idle',
    backgroundNotes: [],
    examSignals: [],
    spottedQuestions: [],
    blindSpots: [],
    topicConfusion: [],
    studentClarifications: [],
  };
}

function normalizeHydratedState(state: RoomState): RoomState {
  return {
    ...state,
    teacherConnected: false,
    screenShareActive: false,
    latestScreenFrame: null,
    students: (state.students || []).map((s) => ({ ...s, online: false })),
    pinnedWidgets: state.pinnedWidgets || [],
    confusionPins: state.confusionPins || [],
    chalkHolderClientId: null,
    artifactSyncMode: state.artifactSyncMode || 'follow_teacher',
    artifactSyncStates: state.artifactSyncStates || {},
    listenerActive: false,
    transcript: state.transcript || [],
    intelligence: state.intelligence || createEmptyIntelligence(),
    liveNotes: state.liveNotes
      ? { ...emptyLiveNotesState(), ...state.liveNotes, enabled: false, writing: false }
      : emptyLiveNotesState(),
    sessionMode: state.sessionMode || 'classroom',
    courseId: state.courseId ?? null,
    locked: Boolean(state.locked),
    waitingStudents: [],
    coDrawEnabled: Boolean(state.coDrawEnabled),
    examLockActive: Boolean(state.examLockActive),
    sessionStartedAt: state.sessionStartedAt || state.createdAt || Date.now(),
    sources: state.sources || [],
    miniBoardPrompt: state.miniBoardPrompt || null,
    miniBoards: state.miniBoards || {},
    audioParticipants: [],
    classTimer: state.classTimer ?? null,
    scoreboard: state.scoreboard ?? null,
  };
}

function elementIntersectsRect(
  el: BoardElement,
  rect: { x: number; y: number; w: number; h: number }
): boolean {
  const rx2 = rect.x + rect.w;
  const ry2 = rect.y + rect.h;
  if (el.kind === 'stroke') {
    return el.points.some((p) => p.x >= rect.x && p.x <= rx2 && p.y >= rect.y && p.y <= ry2);
  }
  if (el.kind === 'shape') {
    const cx = (el.x1 + el.x2) / 2;
    const cy = (el.y1 + el.y2) / 2;
    return cx >= rect.x && cx <= rx2 && cy >= rect.y && cy <= ry2;
  }
  if (el.kind === 'text' || el.kind === 'math' || el.kind === 'diagram') {
    return el.x >= rect.x && el.x <= rx2 && el.y >= rect.y && el.y <= ry2;
  }
  return false;
}

function roomFromRow(row: ReturnType<typeof luminaDb.loadAllRooms>[number]): InternalRoom {
  const subMap = new Map<string, Map<string, QuizSubmission>>();
  for (const [artId, entries] of Object.entries(row.submissions || {})) {
    subMap.set(artId, new Map(Object.entries(entries)));
  }
  return {
    state: normalizeHydratedState(row.state),
    teacherToken: row.teacherToken,
    ownerUserId: row.ownerUserId ?? null,
    quizSubmissions: subMap,
    admittedClientIds: new Set((row.state.students || []).map((s) => s.clientId)),
    opMarks: row.opMarks ?? {},
  };
}

/** A classroom is written this long after its last change… */
/** As long as the longest one a teacher can ask for. */
const TIMER_MAX_S = 3 * 3600;
/** How long a raised hand waits for a student who lost the connection. */
const HAND_KEPT_MS = 5 * 60_000;
const SAVE_DELAY_MS = 300;
/** …but never later than this after the first unsaved one, however steadily changes come. */
const SAVE_MAX_WAIT_MS = 1000;
/** When someone waits for a receipt: long enough for a step's changes to share one write. */
const SAVE_SOON_MS = 25;
const MAX_OP_MARKS = 500;
export type SaveOutcome = 'saved' | 'failed' | 'gone';

class RoomManager {
  private rooms = new Map<string, InternalRoom>();
  private saveTimers = new Map<string, NodeJS.Timeout>();
  /** Who chose what in the current poll (teacher-side only, never broadcast). */
  private pollChoices = new Map<string, { pollId: string; choices: Map<string, string> }>();
  /** How long each slide has been open in this lesson (for "how long have we spent on this?"). */
  private slideClock = new Map<string, { pageId: string; since: number; totals: Map<string, number> }>();

  constructor() {
    const saved = luminaDb.loadAllRooms();
    for (const row of saved) {
      this.rooms.set(row.code, roomFromRow(row));
    }
  }

  /** Unsaved since when, so that steady drawing cannot put a save off for ever. */
  private unsavedSince = new Map<string, number>();
  /** Saves that failed in a row; the next try waits longer each time. */
  private saveFailures = new Map<string, number>();
  private saveWaiters = new Map<string, Array<(r: SaveOutcome) => void>>();

  private scheduleSave(code: string, wait = SAVE_DELAY_MS): void {
    const key = code.trim().toUpperCase();
    this.tickSlideClock(key);
    // After a failed save the retry has its own pace.
    if (this.saveFailures.has(key) && this.saveTimers.has(key)) return;
    const now = Date.now();
    const since = this.unsavedSince.get(key) ?? now;
    this.unsavedSince.set(key, since);
    this.setSaveTimer(key, Math.max(0, Math.min(wait, since + SAVE_MAX_WAIT_MS - now)));
  }

  private setSaveTimer(key: string, wait: number): void {
    const prev = this.saveTimers.get(key);
    if (prev) clearTimeout(prev);
    this.saveTimers.set(key, setTimeout(() => this.flushSave(key), wait));
  }

  /** Writes the classroom now. A failed write is kept for another try, never lost silently. */
  private flushSave(code: string): boolean {
    const key = code.trim().toUpperCase();
    const timer = this.saveTimers.get(key);
    if (timer) clearTimeout(timer);
    this.saveTimers.delete(key);
    const internal = this.getInternalRoom(key);
    if (!internal) {
      this.settleSave(key, 'gone');
      return false;
    }
    try {
      luminaDb.saveRoom(internal.state, internal.teacherToken, internal.quizSubmissions, internal.ownerUserId, internal.opMarks);
    } catch (err) {
      const failures = (this.saveFailures.get(key) ?? 0) + 1;
      this.saveFailures.set(key, failures);
      console.error(`[rooms] saving ${key} failed (try ${failures}):`, err instanceof Error ? err.message : err);
      this.setSaveTimer(key, Math.min(30_000, 500 * 2 ** failures));
      this.settleSave(key, 'failed');
      return false;
    }
    this.saveFailures.delete(key);
    this.unsavedSince.delete(key);
    this.settleSave(key, 'saved');
    return true;
  }

  private settleSave(key: string, outcome: SaveOutcome): void {
    const waiting = this.saveWaiters.get(key);
    this.saveWaiters.delete(key);
    waiting?.forEach((fn) => fn(outcome));
  }

  /**
   * Resolves when everything changed in this classroom so far is written to the database. `soon`
   * brings the write forward (someone is waiting for a receipt). 'failed': this try did not work.
   */
  whenSaved(code: string, soon = false): Promise<SaveOutcome> {
    const key = code.trim().toUpperCase();
    if (!this.rooms.has(key)) return Promise.resolve('gone');
    if (!this.saveTimers.has(key)) return Promise.resolve('saved');
    if (soon) this.scheduleSave(key, SAVE_SOON_MS);
    return new Promise((resolve) => {
      const list = this.saveWaiters.get(key) ?? [];
      list.push(resolve);
      this.saveWaiters.set(key, list);
    });
  }

  flushAllSaves(): void {
    for (const code of [...this.saveTimers.keys()]) this.flushSave(code);
  }

  /** The last change of this device journal that the classroom has taken in (0: none). */
  opMark(code: string, journalId: string): number {
    return this.getInternalRoom(code)?.opMarks?.[journalId]?.seq ?? 0;
  }

  /** Remembers that a journal's change was taken in; saved in the same write as the change. */
  markOp(code: string, journalId: string, seq: number, now = Date.now()): void {
    const internal = this.getInternalRoom(code);
    if (!internal) return;
    const marks = (internal.opMarks ??= {});
    marks[journalId] = { seq: Math.max(seq, marks[journalId]?.seq ?? 0), at: now };
    const ids = Object.keys(marks);
    if (ids.length > MAX_OP_MARKS) {
      // Journals too old to be replayed go first, then the ones quiet for longest.
      ids.sort((a, b) => marks[a].at - marks[b].at);
      for (const id of ids.slice(0, ids.length - MAX_OP_MARKS)) delete marks[id];
    }
    this.scheduleSave(code);
  }

  createRoom(opts?: {
    title?: string;
    subject?: string;
    templateId?: TemplateId;
    sessionMode?: SessionMode;
    courseId?: string | null;
    locked?: boolean;
    coDrawEnabled?: boolean;
    background?: BoardBackground;
    ownerUserId?: string | null;
    /** "Try a demo" classroom. */
    demo?: boolean;
    /** The lesson's language; AI notes, quizzes and replies use it. */
    language?: LessonLanguage;
    /** The chapter of the school book, already checked against the catalogue. */
    lesson?: LessonChapter | null;
    /** An experiment to have on the first slide, with its settings. */
    lab?: { id: string; state?: SyncedState | null };
  }): { room: RoomState; teacherToken: string } {
    const greek = opts?.language === 'el';
    let code = generateCode();
    while (this.rooms.has(code)) {
      code = generateCode();
    }

    const now = Date.now();
    const initialPage: BoardPage = opts?.templateId
      ? localizeTemplatePage(buildTemplatePage(opts.templateId), greek ? 'el' : 'en')
      : {
          id: makeId('page'),
          title: greek ? 'Διαφάνεια 1' : 'Slide 1',
          background: opts?.background || 'dots',
          elements: [],
          createdAt: now,
        };
    if (opts?.templateId && opts?.background) {
      initialPage.background = opts.background;
    }

    const sessionMode: SessionMode = opts?.sessionMode || 'classroom';
    const coDrawEnabled =
      opts?.coDrawEnabled !== undefined ? opts.coDrawEnabled : sessionMode === 'tutoring';

    const lab = opts?.lab ? labWidget(opts.lab.id, initialPage.id) : null;
    const teacherToken = crypto.randomBytes(16).toString('hex');
    const state: RoomState = {
      code,
      lesson: opts?.lesson ?? null,
      title: opts?.title?.trim() || (greek ? 'Ζωντανό μάθημα' : 'Live Classroom Session'),
      subject: opts?.subject?.trim() || (greek ? 'Θετικές επιστήμες' : 'General STEM'),
      createdAt: now,
      teacherConnected: false,
      pages: [initialPage],
      currentPageId: initialPage.id,
      snapshots: [],
      artifacts: [],
      activeArtifactId: null,
      screenShareActive: false,
      latestScreenFrame: null,
      students: [],
      activePoll: null,
      questions: [],
      pinnedWidgets: lab ? [lab] : [],
      confusionPins: [],
      chalkHolderClientId: null,
      artifactSyncMode: 'follow_teacher',
      artifactSyncStates: lab && opts?.lab?.state ? { [lab.artifactId]: opts.lab.state } : {},
      listenerActive: false,
      transcript: [],
      intelligence: createEmptyIntelligence(),
      sessionMode,
      courseId: opts?.courseId || null,
      locked: Boolean(opts?.locked),
      waitingStudents: [],
      coDrawEnabled,
      examLockActive: false,
      sessionStartedAt: now,
      sources: [],
      miniBoardPrompt: null,
      miniBoards: {},
      audioParticipants: [],
      classTimer: null,
      ...(opts?.demo ? { demo: true } : {}),
      ...(opts?.language ? { language: opts.language } : {}),
    };

    this.rooms.set(code, {
      state,
      teacherToken,
      ownerUserId: opts?.ownerUserId ?? null,
      quizSubmissions: new Map(),
      admittedClientIds: new Set(),
    });
    this.flushSave(code);

    if (opts?.courseId) {
      const course = luminaDb.getCourseById(opts.courseId);
      if (course) {
        luminaDb.saveCourse({ ...course, activeRoomCode: code, updatedAt: now });
      }
    }

    return { room: state, teacherToken };
  }

  duplicateRoom(
    sourceCode: string,
    ownerUserId?: string | null
  ): { room: RoomState; teacherToken: string } | undefined {
    const source = this.getInternalRoom(sourceCode);
    if (!source) return undefined;

    let code = generateCode();
    while (this.rooms.has(code)) {
      code = generateCode();
    }

    const now = Date.now();
    const clonedPages = JSON.parse(JSON.stringify(source.state.pages)) as BoardPage[];
    const clonedArtifacts = JSON.parse(JSON.stringify(source.state.artifacts)) as AIArtifact[];
    clonedArtifacts.forEach((a) => {
      a.liveOnStudents = false;
      if (a.kind === 'quiz') a.revealed = false;
    });

    const teacherToken = crypto.randomBytes(16).toString('hex');
    const state: RoomState = {
      code,
      lesson: source.state.lesson ?? null,
      title: `${source.state.title} (Copy)`,
      subject: source.state.subject,
      createdAt: now,
      teacherConnected: false,
      pages: clonedPages,
      currentPageId: clonedPages[0]?.id || '',
      snapshots: [],
      artifacts: clonedArtifacts,
      activeArtifactId: null,
      screenShareActive: false,
      latestScreenFrame: null,
      students: [],
      activePoll: null,
      questions: [],
      pinnedWidgets: JSON.parse(JSON.stringify(source.state.pinnedWidgets || [])) as PinnedWidget[],
      confusionPins: [],
      chalkHolderClientId: null,
      artifactSyncMode: 'follow_teacher',
      // The experiments keep the settings they were prepared with.
      artifactSyncStates: Object.fromEntries(Object.entries(source.state.artifactSyncStates || {}).filter(([k]) => k.startsWith('lab:'))),
      listenerActive: false,
      transcript: [],
      intelligence: createEmptyIntelligence(),
      sessionMode: source.state.sessionMode || 'classroom',
      courseId: source.state.courseId ?? null,
      locked: Boolean(source.state.locked),
      waitingStudents: [],
      coDrawEnabled: Boolean(source.state.coDrawEnabled),
      examLockActive: false,
      sessionStartedAt: now,
      sources: JSON.parse(JSON.stringify(source.state.sources || [])) as ImportedSource[],
      miniBoardPrompt: null,
      miniBoards: {},
      audioParticipants: [],
      classTimer: null,
    };

    this.rooms.set(code, {
      state,
      teacherToken,
      ownerUserId: ownerUserId ?? source.ownerUserId ?? null,
      quizSubmissions: new Map(),
      admittedClientIds: new Set(),
    });
    this.flushSave(code);

    return { room: state, teacherToken };
  }

  /**
   * Rooms that arrived from the cloud after the app started: load them into memory. A room with a
   * change waiting to be saved here is newer than what arrived, so it stays as it is.
   */
  reloadRooms(codes: string[]): string[] {
    const loaded: string[] = [];
    for (const code of new Set(codes)) {
      if (this.saveTimers.has(code)) continue;
      for (const row of luminaDb.loadAllRooms(code)) {
        this.rooms.set(row.code, roomFromRow(row));
        loaded.push(row.code);
      }
    }
    return loaded;
  }

  /**
   * Several servers: the classroom is not ours any more (`gone`: another server deleted it). Nothing of
   * it is saved from here, and in memory it is as it was last saved.
   */
  letGo(code: string, gone = false): void {
    clearTimeout(this.saveTimers.get(code));
    this.saveTimers.delete(code);
    this.unsavedSince.delete(code);
    this.saveFailures.delete(code);
    this.settleSave(code, 'gone');
    this.seats.delete(code);
    this.pollChoices.delete(code);
    this.slideClock.delete(code);
    this.rooms.delete(code);
    if (!gone) this.reloadRooms([code]);
  }

  /** Phase 25: rooms with their owner and last save, for retention and the school overview. */
  roomRecords(): Array<{ code: string; ownerUserId: string | null; state: RoomState }> {
    return [...this.rooms.entries()].map(([code, r]) => ({ code, ownerUserId: r.ownerUserId ?? null, state: r.state }));
  }

  /** Phase 25: clears a finished lesson's student records (see server/retention.ts). */
  applyRetention(code: string, now: number): { names: Map<string, string>; ids: Map<string, string> } {
    const internal = this.getInternalRoom(code);
    if (!internal) return { names: new Map(), ids: new Map() };
    const result = applyRetentionRules(internal.state, internal.quizSubmissions, now);
    internal.state = result.state;
    internal.quizSubmissions = result.submissions;
    this.flushSave(code);
    studentStore.forget(`room:${internal.state.code}`);
    return { names: result.names, ids: result.ids };
  }

  /**
   * Deletes an account with everything it owns. The saved data goes first: homework and recaps
   * are found through their classroom, so the classrooms must still be there. Returns the codes.
   */
  deleteOwner(userId: string): string[] {
    this.flushAllSaves();
    const { rooms } = luminaDb.deleteUserData(userId);
    for (const code of rooms) this.deleteRoom(code);
    return rooms;
  }

  deleteRoom(code: string): boolean {
    const key = code.trim().toUpperCase();
    const timer = this.saveTimers.get(key);
    if (timer) {
      clearTimeout(timer);
      this.saveTimers.delete(key);
    }
    this.unsavedSince.delete(key);
    this.saveFailures.delete(key);
    this.settleSave(key, 'gone');
    this.rooms.delete(key);
    this.seats.delete(key);
    studentStore.forget(`room:${key}`);
    exerciseResults.forget(key);
    return luminaDb.deleteRoom(key);
  }

  listRoomSummaries(scope?: ViewerScope): RoomSummary[] {
    return luminaDb.listRoomSummaries(scope);
  }

  /** What the students of these classes marked as hard, across their lessons. */
  getTopConfusingTopics(codes: string[], limit = 8): TopicAnalyticsRecord[] {
    const topics = new Map<string, TopicAnalyticsRecord>();
    for (const code of codes) {
      const seen = new Set<string>();
      for (const pin of this.getRoom(code)?.confusionPins ?? []) {
        const topic = (pin.topic || '').trim();
        if (!topic) continue;
        const t = topics.get(topic) ?? { topic, confusionTotal: 0, resolvedTotal: 0, sessionsSeen: 0, lastMisconception: '', updatedAt: 0 };
        t.confusionTotal += 1;
        if (pin.resolved) t.resolvedTotal += 1;
        if (!seen.has(topic)) t.sessionsSeen += 1;
        seen.add(topic);
        if (pin.createdAt >= t.updatedAt) {
          t.updatedAt = pin.createdAt;
          t.lastMisconception = pin.note || t.lastMisconception;
        }
        topics.set(topic, t);
      }
    }
    return [...topics.values()].sort((a, b) => b.confusionTotal - a.confusionTotal || b.updatedAt - a.updatedAt).slice(0, limit);
  }

  getInternalRoom(code: string): InternalRoom | undefined {
    return this.rooms.get(code.trim().toUpperCase());
  }

  getRoom(code: string): RoomState | undefined {
    return this.getInternalRoom(code)?.state;
  }

  /** Other lessons of the same course with the same owner (Phase 24: learning across lessons). */
  listCourseRooms(code: string): RoomState[] {
    const me = this.getInternalRoom(code);
    if (!me) return [];
    if (!me.state.courseId) return [me.state];
    return [...this.rooms.values()]
      .filter((r) => r.state.courseId === me.state.courseId && (r.ownerUserId ?? null) === (me.ownerUserId ?? null))
      .map((r) => r.state);
  }

  /** Whose AI allowance a classroom's AI calls count against. */
  getAIContext(code: string): AIRunContext {
    const internal = this.getInternalRoom(code);
    const hint = internal ? [internal.state.title, internal.state.subject].filter(Boolean).join(' — ') : undefined;
    return contextForRoom(code, internal?.ownerUserId, Boolean(internal?.state.demo), hint, internal?.state.language, internal?.state.lesson);
  }

  getOwnerUserId(code: string): string | null {
    return this.getInternalRoom(code)?.ownerUserId ?? null;
  }

  verifyTeacherToken(code: string, token?: string): boolean {
    const internal = this.getInternalRoom(code);
    if (!internal) return false;
    return Boolean(token && internal.teacherToken === token);
  }

  setTeacherConnected(code: string, connected: boolean): RoomState | undefined {
    const internal = this.getInternalRoom(code);
    if (!internal) return undefined;
    internal.state.teacherConnected = connected;
    return internal.state;
  }

  /** Which browser holds each student's place, by room. Only in memory: after a restart the first one back holds it. */
  private seats = new Map<string, Map<string, string>>();

  /**
   * A student's client id is known to the class (it names them in presence and voice chat), so on
   * its own it must not let anyone join, vote or answer as them. The browser also sends a secret
   * of its own; once a place has one, only that browser may use it.
   */
  claimSeat(code: string, clientId: string, key: unknown): boolean {
    const room = code.trim().toUpperCase();
    const seats = this.seats.get(room) || new Map<string, string>();
    this.seats.set(room, seats);
    const given = typeof key === 'string' && key.length >= 8 && key.length <= 128 ? key : undefined;
    const held = seats.get(clientId);
    if (held) return held === given;
    if (given) seats.set(clientId, given);
    return true;
  }

  upsertStudent(code: string, clientId: string, name: string, studentId?: string): StudentPresence | undefined {
    const internal = this.getInternalRoom(code);
    if (!internal) return undefined;
    const now = Date.now();
    if (studentId) studentStore.seen(memberScope(internal.state), studentId, name, now);
    const existing = internal.state.students.find((s) => s.clientId === clientId);
    if (existing) {
      if (studentId) existing.studentId = studentId;
      // A hand stays up through a short break of the network, not until the next lesson.
      if (existing.handAt && !existing.online && now - existing.lastActiveAt > HAND_KEPT_MS) delete existing.handAt;
      existing.name = name.trim() || existing.name;
      existing.online = true;
      existing.lastActiveAt = now;
      this.scheduleSave(code);
      return existing;
    }
    const created: StudentPresence = {
      clientId,
      ...(studentId ? { studentId } : {}),
      name: name.trim() || `Student ${internal.state.students.length + 1}`,
      pulse: 'following',
      online: true,
      joinedAt: now,
      lastActiveAt: now,
    };
    internal.state.students.push(created);
    this.scheduleSave(code);
    return created;
  }

  markStudentOffline(code: string, clientId: string): StudentPresence[] | undefined {
    const internal = this.getInternalRoom(code);
    if (!internal) return undefined;
    const student = internal.state.students.find((s) => s.clientId === clientId);
    if (student) {
      student.online = false;
      student.lastActiveAt = Date.now();
    }
    if (internal.state.chalkHolderClientId === clientId) {
      internal.state.chalkHolderClientId = null;
    }
    this.scheduleSave(code);
    return internal.state.students;
  }

  /** Who chose which option of the current poll: clientId → optionId. */
  getPollChoices(code: string): Map<string, string> {
    const room = this.getRoom(code);
    const rec = this.pollChoices.get(code.trim().toUpperCase());
    return room?.activePoll && rec && rec.pollId === room.activePoll.id ? rec.choices : new Map();
  }

  private tickSlideClock(key: string): void {
    const room = this.rooms.get(key)?.state;
    if (!room?.currentPageId) return;
    const now = Date.now();
    const clock = this.slideClock.get(key);
    if (!clock) {
      this.slideClock.set(key, { pageId: room.currentPageId, since: now, totals: new Map() });
      return;
    }
    if (clock.pageId !== room.currentPageId) {
      clock.totals.set(clock.pageId, (clock.totals.get(clock.pageId) || 0) + (now - clock.since));
      clock.pageId = room.currentPageId;
      clock.since = now;
    }
  }

  /** Milliseconds each slide has been the open one in this lesson, the open slide included. */
  getSlideTimes(code: string): Map<string, number> {
    const key = code.trim().toUpperCase();
    this.tickSlideClock(key);
    const clock = this.slideClock.get(key);
    const out = new Map(clock?.totals || []);
    if (clock) out.set(clock.pageId, (out.get(clock.pageId) || 0) + (Date.now() - clock.since));
    return out;
  }

  /** Every student back to "following" (the teacher explained again). Returns who was not. */
  resetPulses(code: string): { students: StudentPresence[]; cleared: string[] } | undefined {
    const internal = this.getInternalRoom(code);
    if (!internal) return undefined;
    const cleared: string[] = [];
    for (const s of internal.state.students) {
      if (s.pulse !== 'following') {
        cleared.push(s.name);
        s.pulse = 'following';
      }
    }
    this.scheduleSave(code);
    return { students: internal.state.students, cleared };
  }

  /** The student's own hand. A second press keeps the place in the queue. */
  raiseHand(code: string, clientId: string, up: boolean): StudentPresence[] | undefined {
    const internal = this.getInternalRoom(code), student = internal?.state.students.find((s) => s.clientId === clientId);
    if (!internal || !student || Boolean(student.handAt) === up) return undefined;
    if (up) {
      // Two in the same millisecond still have an order.
      student.handAt = Math.max(Date.now(), ...internal.state.students.map((s) => (s.handAt ?? 0) + 1));
    } else delete student.handAt;
    student.lastActiveAt = Date.now();
    this.scheduleSave(code);
    return internal.state.students;
  }

  /** The teacher lowers one hand, or all (null). */
  lowerHands(code: string, clientId: string | null): StudentPresence[] | undefined {
    const internal = this.getInternalRoom(code);
    const up = internal?.state.students.filter((s) => s.handAt && (clientId === null || s.clientId === clientId));
    if (!internal || !up?.length) return undefined;
    for (const s of up) delete s.handAt;
    this.scheduleSave(code);
    return internal.state.students;
  }

  restoreHands(code: string, hands: Array<{ clientId: string; at: number }>): StudentPresence[] | undefined {
    const internal = this.getInternalRoom(code);
    if (!internal) return undefined;
    for (const { clientId, at } of hands) {
      const s = internal.state.students.find((x) => x.clientId === clientId);
      if (s && at > 0 && at <= Date.now() + 1000) s.handAt = at;
    }
    this.scheduleSave(code);
    return internal.state.students;
  }

  updateStudentPulse(code: string, clientId: string, pulse: PulseStatus): StudentPresence[] | undefined {
    const internal = this.getInternalRoom(code);
    if (!internal) return undefined;
    const student = internal.state.students.find((s) => s.clientId === clientId);
    if (student) {
      student.pulse = pulse;
      student.lastActiveAt = Date.now();
    }
    this.scheduleSave(code);
    return internal.state.students;
  }

  setChalkHolder(code: string, studentClientId: string | null): string | null | undefined {
    const room = this.getRoom(code);
    if (!room) return undefined;
    room.chalkHolderClientId = studentClientId;
    this.scheduleSave(code);
    return room.chalkHolderClientId;
  }

  getPage(code: string, pageId?: string): BoardPage | undefined {
    const room = this.getRoom(code);
    if (!room) return undefined;
    const targetId = pageId || room.currentPageId;
    return room.pages.find((p) => p.id === targetId);
  }

  addPage(code: string, title?: string, background: BoardBackground = 'dots'): BoardPage | undefined {
    const room = this.getRoom(code);
    if (!room) return undefined;
    const page: BoardPage = {
      id: makeId('page'),
      title: title?.trim() || `${room.language === 'el' ? 'Διαφάνεια' : 'Slide'} ${room.pages.length + 1}`,
      background,
      elements: [],
      createdAt: Date.now(),
    };
    room.pages.push(page);
    room.currentPageId = page.id;
    this.scheduleSave(code);
    return page;
  }

  importImagePages(
    code: string,
    pagesPayload: Array<{
      title: string;
      background: BoardBackground;
      imageDataUrl: string;
      width: number;
      height: number;
    }>
  ): BoardPage | undefined {
    const room = this.getRoom(code);
    if (!room || pagesPayload.length === 0) return undefined;
    const now = Date.now();
    let firstCreated: BoardPage | undefined;

    for (const item of pagesPayload) {
      const scale = Math.min(1520 / Math.max(1, item.width), 840 / Math.max(1, item.height));
      const dw = Math.round(item.width * scale);
      const dh = Math.round(item.height * scale);
      const page: BoardPage = {
        id: makeId('page'),
        title: item.title,
        background: item.background,
        elements: [
          {
            id: makeId('img'),
            kind: 'image',
            x: Math.round((1600 - dw) / 2),
            y: Math.round((900 - dh) / 2),
            width: dw,
            height: dh,
            dataUrl: item.imageDataUrl,
            label: item.title,
            createdAt: now,
          },
        ],
        createdAt: now,
      };
      room.pages.push(page);
      if (!firstCreated) firstCreated = page;
    }

    if (firstCreated) {
      room.currentPageId = firstCreated.id;
    }
    this.scheduleSave(code);
    return firstCreated;
  }

  /** Removes a slide (never the last one). Returns the new current slide and all slides. */
  deletePage(code: string, pageId: string): { current: BoardPage; all: BoardPage[] } | undefined {
    const room = this.getRoom(code);
    if (!room || room.pages.length <= 1 || typeof pageId !== 'string') return undefined;
    const idx = room.pages.findIndex((p) => p.id === pageId);
    if (idx < 0) return undefined;
    room.pages.splice(idx, 1);
    this.dropCards(room, pageId);
    if (room.currentPageId === pageId) {
      room.currentPageId = room.pages[Math.max(0, idx - 1)].id;
    }
    if (room.liveNotes?.pageIds.includes(pageId)) {
      room.liveNotes = { ...room.liveNotes, pageIds: room.liveNotes.pageIds.filter((id) => id !== pageId) };
    }
    this.scheduleSave(code);
    const current = room.pages.find((p) => p.id === room.currentPageId) || room.pages[0];
    return { current, all: room.pages };
  }

  /** The slide that is open stays open, wherever it goes. */
  movePage(code: string, pageId: string, toIndex: number): { current: BoardPage; all: BoardPage[] } | undefined {
    const room = this.getRoom(code);
    const from = room?.pages.findIndex((p) => p.id === pageId) ?? -1;
    if (!room || from < 0) return undefined;
    const [page] = room.pages.splice(from, 1);
    room.pages.splice(Math.max(0, Math.min(room.pages.length, Math.round(toIndex))), 0, page);
    this.scheduleSave(code);
    return { current: room.pages.find((p) => p.id === room.currentPageId) || room.pages[0], all: room.pages };
  }

  switchPage(code: string, pageId: string): BoardPage | undefined {
    const room = this.getRoom(code);
    if (!room) return undefined;
    const page = room.pages.find((p) => p.id === pageId);
    if (!page) return undefined;
    room.currentPageId = page.id;
    this.scheduleSave(code);
    return page;
  }

  loadTemplate(code: string, templateId: TemplateId): BoardPage | undefined {
    const room = this.getRoom(code);
    if (!room) return undefined;
    const page = localizeTemplatePage(buildTemplatePage(templateId), room.language);
    room.pages.push(page);
    room.currentPageId = page.id;
    this.scheduleSave(code);
    return page;
  }

  addElement(code: string, pageId: string, element: BoardElement, above?: string): BoardPage | undefined {
    const page = this.getPage(code, pageId);
    if (!page) return undefined;
    page.elements = placeElement(page.elements, element, above);
    this.scheduleSave(code);
    return page;
  }

  deleteElement(code: string, pageId: string, elementId: string): BoardPage | undefined {
    const page = this.getPage(code, pageId);
    if (!page) return undefined;
    page.elements = page.elements.filter((el) => el.id !== elementId);
    this.scheduleSave(code);
    return page;
  }

  replaceElementsInRect(
    code: string,
    pageId: string,
    rect: { x: number; y: number; w: number; h: number },
    replacement: BoardElement
  ): BoardPage | undefined {
    const page = this.getPage(code, pageId);
    if (!page) return undefined;
    page.elements = page.elements.filter((el) => !elementIntersectsRect(el, rect));
    page.elements.push(replacement);
    this.scheduleSave(code);
    return page;
  }

  undoLastElement(code: string, pageId: string): BoardPage | undefined {
    const page = this.getPage(code, pageId);
    if (!page) return undefined;
    page.elements.pop();
    this.scheduleSave(code);
    return page;
  }

  clearPage(code: string, pageId: string): BoardPage | undefined {
    const page = this.getPage(code, pageId);
    if (!page) return undefined;
    page.elements = [];
    const room = this.getRoom(code);
    if (room) this.dropCards(room, pageId);
    this.scheduleSave(code);
    return page;
  }

  /** What lies on a slide goes with it: experiments, book pages, activities, tools. */
  private dropCards(room: RoomState, pageId: string): void {
    const gone = room.pinnedWidgets.filter((w) => w.pageId === pageId);
    if (!gone.length) return;
    room.pinnedWidgets = room.pinnedWidgets.filter((w) => w.pageId !== pageId);
    for (const w of gone) if (w.artifactId.startsWith('lab:') && !room.pinnedWidgets.some((x) => x.artifactId === w.artifactId)) delete room.artifactSyncStates[w.artifactId];
  }

  renamePage(code: string, pageId: string, title: string): BoardPage | undefined {
    const page = this.getPage(code, pageId);
    const clean = title.replace(/\s+/g, ' ').trim().slice(0, 80);
    if (!page || !clean) return undefined;
    page.title = clean;
    this.scheduleSave(code);
    return page;
  }

  setBackground(code: string, pageId: string, background: BoardBackground): BoardPage | undefined {
    const page = this.getPage(code, pageId);
    if (!page) return undefined;
    page.background = background;
    this.scheduleSave(code);
    return page;
  }

  setScreenShareStatus(code: string, active: boolean): void {
    const room = this.getRoom(code);
    if (!room) return;
    room.screenShareActive = active;
    if (!active) {
      room.latestScreenFrame = null;
    }
  }

  /** Updates the teacher's sketch. elements undefined = keep the current drawing. */
  setSketch(code: string, patch: { open: boolean; live: boolean; elements?: unknown[] }): SketchState | null | undefined {
    const room = this.getRoom(code);
    if (!room) return undefined;
    const prev = room.sketch ?? null;
    room.sketch = {
      open: patch.open,
      live: patch.live,
      elements: patch.elements ?? prev?.elements ?? [],
      updatedAt: Date.now(),
    };
    this.scheduleSave(code);
    return room.sketch;
  }

  setScreenFrame(code: string, frameDataUrl: string): void {
    const room = this.getRoom(code);
    if (!room) return;
    room.latestScreenFrame = frameDataUrl;
  }

  addSnapshot(code: string, snapshot: TimelineSnapshot): TimelineSnapshot | undefined {
    const room = this.getRoom(code);
    if (!room) return undefined;
    // Attach recent transcript snippet if caller didn't specify one
    if (!snapshot.transcriptSnippet && room.transcript.length > 0) {
      const recent = room.transcript.slice(-2).map((t) => t.text).join(' ');
      if (recent) snapshot.transcriptSnippet = recent.slice(0, 180);
    }
    room.snapshots.push(snapshot);
    if (room.snapshots.length > MAX_SNAPSHOTS) {
      room.snapshots.splice(0, room.snapshots.length - MAX_SNAPSHOTS);
    }
    this.scheduleSave(code);
    return snapshot;
  }

  publishArtifact(code: string, artifact: AIArtifact): RoomState | undefined {
    const room = this.getRoom(code);
    if (!room) return undefined;
    const idx = room.artifacts.findIndex((a) => a.id === artifact.id);
    if (idx >= 0) {
      room.artifacts[idx] = artifact;
    } else {
      room.artifacts.unshift(artifact);
    }
    if (artifact.liveOnStudents) {
      room.activeArtifactId = artifact.id;
    }
    this.scheduleSave(code);
    return room;
  }

  focusArtifact(code: string, artifactId: string | null): RoomState | undefined {
    const room = this.getRoom(code);
    if (!room) return undefined;
    if (artifactId === null) {
      room.activeArtifactId = null;
      this.scheduleSave(code);
      return room;
    }
    const target = room.artifacts.find((a) => a.id === artifactId);
    if (!target) return undefined;
    target.liveOnStudents = true;
    room.activeArtifactId = target.id;
    this.scheduleSave(code);
    return room;
  }

  deleteArtifact(code: string, artifactId: string): RoomState | undefined {
    const internal = this.getInternalRoom(code);
    if (!internal) return undefined;
    internal.state.artifacts = internal.state.artifacts.filter((a) => a.id !== artifactId);
    internal.state.pinnedWidgets = internal.state.pinnedWidgets.filter(
      (w) => w.artifactId !== artifactId
    );
    internal.quizSubmissions.delete(artifactId);
    if (internal.state.activeArtifactId === artifactId) {
      internal.state.activeArtifactId = null;
    }
    this.scheduleSave(code);
    return internal.state;
  }

  setSyncMode(code: string, mode: 'follow_teacher' | 'student_sandbox'): RoomState | undefined {
    const room = this.getRoom(code);
    if (!room) return undefined;
    room.artifactSyncMode = mode;
    this.scheduleSave(code);
    return room;
  }

  setArtifactSyncState(
    code: string,
    artifactId: string,
    state: SyncedState
  ): void {
    const room = this.getRoom(code);
    if (!room) return;
    room.artifactSyncStates[artifactId] = state;
    this.scheduleSave(code);
  }

  setLesson(code: string, lesson: LessonChapter | null): boolean {
    const room = this.getRoom(code);
    if (!room) return false;
    room.lesson = lesson;
    this.scheduleSave(code);
    return true;
  }

  pinWidget(code: string, widget: PinnedWidget): PinnedWidget[] | undefined {
    const room = this.getRoom(code);
    if (!room) return undefined;
    const idx = room.pinnedWidgets.findIndex((w) => w.id === widget.id);
    if (idx >= 0) {
      room.pinnedWidgets[idx] = widget;
    } else {
      room.pinnedWidgets.push(widget);
    }
    this.scheduleSave(code);
    return room.pinnedWidgets;
  }

  updateWidget(
    code: string,
    widgetId: string,
    patch: Partial<Pick<PinnedWidget, 'x' | 'y' | 'width' | 'height'>>
  ): PinnedWidget[] | undefined {
    const room = this.getRoom(code);
    if (!room) return undefined;
    room.pinnedWidgets = room.pinnedWidgets.map((w) =>
      w.id === widgetId ? { ...w, ...patch } : w
    );
    this.scheduleSave(code);
    return room.pinnedWidgets;
  }

  unpinWidget(code: string, widgetId: string): PinnedWidget[] | undefined {
    const room = this.getRoom(code);
    if (!room) return undefined;
    const gone = room.pinnedWidgets.find((w) => w.id === widgetId);
    room.pinnedWidgets = room.pinnedWidgets.filter((w) => w.id !== widgetId);
    if (gone?.artifactId.startsWith('lab:') && !room.pinnedWidgets.some((w) => w.artifactId === gone.artifactId)) delete room.artifactSyncStates[gone.artifactId];
    this.scheduleSave(code);
    return room.pinnedWidgets;
  }

  addConfusionPin(
    code: string,
    pageId: string,
    clientId: string,
    x: number,
    y: number,
    note?: string,
    topic?: string
  ): ConfusionPin[] | undefined {
    const room = this.getRoom(code);
    if (!room) return undefined;
    const pageTitle = room.pages.find((p) => p.id === pageId)?.title || room.subject;
    const resolvedTopic = topic?.trim() || pageTitle;
    const pin: ConfusionPin = {
      id: makeId('pin'),
      pageId,
      x: Math.round(x),
      y: Math.round(y),
      clientId,
      note: note?.trim() || undefined,
      topic: resolvedTopic,
      createdAt: Date.now(),
      resolved: false,
    };
    room.confusionPins.push(pin);
    this.scheduleSave(code);
    return room.confusionPins;
  }

  resolveConfusionPins(
    code: string,
    pageId: string,
    opts: { pinIds?: string[]; x?: number; y?: number; radius?: number }
  ): RoomState | undefined {
    const room = this.getRoom(code);
    if (!room) return undefined;
    const now = Date.now();
    const radius = opts.radius ?? 180;
    const resolvedNotes: string[] = [];
    let resolvedCount = 0;

    room.confusionPins = room.confusionPins.map((pin) => {
      if (pin.resolved || pin.pageId !== pageId) return pin;
      const byId = opts.pinIds && opts.pinIds.includes(pin.id);
      const byDist =
        typeof opts.x === 'number' &&
        typeof opts.y === 'number' &&
        Math.hypot(pin.x - opts.x, pin.y - opts.y) <= radius;
      const resolveAllOnPage =
        !opts.pinIds && typeof opts.x !== 'number' && typeof opts.y !== 'number';
      if (byId || byDist || resolveAllOnPage) {
        resolvedCount += 1;
        if (pin.note) resolvedNotes.push(pin.note);
        return { ...pin, resolved: true, resolvedAt: now };
      }
      return pin;
    });

    if (resolvedCount > 0) {
      const pageTitle = room.pages.find((p) => p.id === pageId)?.title || room.subject;
      room.intelligence.studentClarifications.unshift({
        id: makeId('clar'),
        topic: pageTitle,
        beforeConfusion:
          resolvedNotes.length > 0
            ? `${resolvedCount} confusion pin(s): "${resolvedNotes.slice(0, 2).join('; ')}"`
            : `${resolvedCount} student confusion pin(s) on ${pageTitle}`,
        nowClear: 'Teacher walked through this section on the board and marked it clarified.',
        examRelevance: room.intelligence.examSignals.length > 0,
        timestamp: now,
      });
      room.intelligence.studentClarifications = room.intelligence.studentClarifications.slice(0, 12);
    }

    this.scheduleSave(code);
    return room;
  }

  setListenerActive(code: string, active: boolean): boolean | undefined {
    const room = this.getRoom(code);
    if (!room) return undefined;
    room.listenerActive = active;
    this.scheduleSave(code);
    return room.listenerActive;
  }

  getLiveNotes(code: string): LiveNotesState | undefined {
    const room = this.getRoom(code);
    if (!room) return undefined;
    if (!room.liveNotes) room.liveNotes = emptyLiveNotesState();
    return room.liveNotes;
  }

  updateLiveNotes(code: string, patch: Partial<LiveNotesState>, persist = true): LiveNotesState | undefined {
    const current = this.getLiveNotes(code);
    const room = this.getRoom(code);
    if (!current || !room) return undefined;
    room.liveNotes = { ...current, ...patch };
    if (persist) this.scheduleSave(code);
    return room.liveNotes;
  }

  /** Replaces pages by id (keeping their position) and appends new ones at the end. */
  upsertPages(code: string, pages: BoardPage[]): void {
    const room = this.getRoom(code);
    if (!room) return;
    for (const page of pages) {
      const idx = room.pages.findIndex((p) => p.id === page.id);
      if (idx >= 0) room.pages[idx] = page;
      else room.pages.push(page);
    }
    this.scheduleSave(code);
  }

  addTranscriptSegment(code: string, segment: TranscriptSegment): TranscriptSegment | undefined {
    const room = this.getRoom(code);
    if (!room) return undefined;
    room.transcript.push(segment);
    if (room.transcript.length > MAX_TRANSCRIPT) {
      room.transcript.splice(0, room.transcript.length - MAX_TRANSCRIPT);
    }
    this.scheduleSave(code);
    return segment;
  }

  updateIntelligence(code: string, next: ClassroomIntelligence): ClassroomIntelligence | undefined {
    const room = this.getRoom(code);
    if (!room) return undefined;
    // Preserve teacher-resolved board clarifications so analysis doesn't wipe them
    const existingClarifications = room.intelligence?.studentClarifications || [];
    const mergedClarifications = [...next.studentClarifications];
    for (const c of existingClarifications) {
      if (!mergedClarifications.some((m) => m.id === c.id)) {
        mergedClarifications.push(c);
      }
    }
    room.intelligence = {
      ...next,
      studentClarifications: mergedClarifications.slice(0, 12),
    };
    this.scheduleSave(code);
    return room.intelligence;
  }

  dismissBlindSpot(code: string, blindSpotId: string): ClassroomIntelligence | undefined {
    const room = this.getRoom(code);
    if (!room) return undefined;
    room.intelligence = {
      ...room.intelligence,
      blindSpots: room.intelligence.blindSpots.map((b) =>
        b.id === blindSpotId ? { ...b, dismissed: true } : b
      ),
    };
    this.scheduleSave(code);
    return room.intelligence;
  }

  toggleQuizReveal(code: string, artifactId: string, revealed: boolean): QuizArtifact | undefined {
    const room = this.getRoom(code);
    if (!room) return undefined;
    const artifact = room.artifacts.find((a) => a.id === artifactId);
    if (!artifact || artifact.kind !== 'quiz') return undefined;
    artifact.revealed = revealed;
    this.scheduleSave(code);
    return artifact;
  }

  submitQuiz(
    code: string,
    artifactId: string,
    clientId: string,
    studentName: string,
    answers: number[]
  ): { submission: QuizSubmission; results: QuizAggregatedResults } | undefined {
    const internal = this.getInternalRoom(code);
    if (!internal) return undefined;
    const artifact = internal.state.artifacts.find((a) => a.id === artifactId);
    if (!artifact || artifact.kind !== 'quiz') return undefined;

    let score = 0;
    artifact.questions.forEach((q, idx) => {
      if (answers[idx] === q.correctIndex) score += 1;
    });

    const studentId = internal.state.students.find((s) => s.clientId === clientId)?.studentId;
    const submission: QuizSubmission = {
      clientId,
      ...(studentId ? { studentId } : {}),
      studentName,
      answers,
      score,
      total: artifact.questions.length,
      submittedAt: Date.now(),
    };

    let map = internal.quizSubmissions.get(artifactId);
    if (!map) {
      map = new Map();
      internal.quizSubmissions.set(artifactId, map);
    }
    map.set(clientId, submission);
    this.scheduleSave(code);

    return {
      submission,
      results: this.computeQuizResults(code, artifactId)!,
    };
  }

  /** Who answered a quiz, by student. */
  getQuizSubmissions(code: string, artifactId: string): Record<string, QuizSubmission> {
    const internal = this.getInternalRoom(code);
    return Object.fromEntries(internal?.quizSubmissions.get(artifactId) || []);
  }

  computeQuizResults(code: string, artifactId: string): QuizAggregatedResults | undefined {
    const internal = this.getInternalRoom(code);
    if (!internal) return undefined;
    const artifact = internal.state.artifacts.find((a) => a.id === artifactId);
    if (!artifact || artifact.kind !== 'quiz') return undefined;

    const submissions = Array.from(internal.quizSubmissions.get(artifactId)?.values() || []);
    const questionStats = artifact.questions.map((q, qIdx) => {
      const counts = new Array(q.options.length).fill(0);
      for (const sub of submissions) {
        const ans = sub.answers[qIdx];
        if (typeof ans === 'number' && ans >= 0 && ans < counts.length) {
          counts[ans] += 1;
        }
      }
      return {
        questionId: q.id,
        counts,
      };
    });

    const totalResponses = submissions.length;
    const averageScore =
      totalResponses > 0
        ? Number((submissions.reduce((acc, s) => acc + s.score, 0) / totalResponses).toFixed(2))
        : 0;

    return {
      artifactId,
      totalResponses,
      averageScore,
      questionStats,
    };
  }

  getAllQuizResults(code: string): Record<string, QuizAggregatedResults> {
    const internal = this.getInternalRoom(code);
    if (!internal) return {};
    const out: Record<string, QuizAggregatedResults> = {};
    for (const art of internal.state.artifacts) {
      if (art.kind === 'quiz') {
        const res = this.computeQuizResults(code, art.id);
        if (res) out[art.id] = res;
      }
    }
    return out;
  }

  getStudentSubmissions(code: string, clientId: string): Record<string, QuizSubmission> {
    const internal = this.getInternalRoom(code);
    if (!internal) return {};
    const out: Record<string, QuizSubmission> = {};
    for (const [artifactId, subMap] of internal.quizSubmissions.entries()) {
      const sub = subMap.get(clientId);
      if (sub) out[artifactId] = sub;
    }
    return out;
  }

  createPoll(code: string, question: string, options: string[]): QuickPoll | undefined {
    const room = this.getRoom(code);
    if (!room) return undefined;
    const poll: QuickPoll = {
      id: makeId('poll'),
      question: question.trim(),
      options: options
        .map((o) => o.trim())
        .filter(Boolean)
        .map((label, idx) => ({
          id: `opt-${idx + 1}`,
          label,
          votes: 0,
        })),
      closed: false,
      createdAt: Date.now(),
      votedClientIds: [],
    };
    room.activePoll = poll;
    this.scheduleSave(code);
    return poll;
  }

  votePoll(code: string, pollId: string, optionId: string, clientId: string): QuickPoll | undefined {
    const room = this.getRoom(code);
    if (!room || !room.activePoll || room.activePoll.id !== pollId || room.activePoll.closed) {
      return room?.activePoll || undefined;
    }
    if (room.activePoll.votedClientIds.includes(clientId)) {
      return room.activePoll;
    }
    const opt = room.activePoll.options.find((o) => o.id === optionId);
    if (!opt) return room.activePoll;
    opt.votes += 1;
    room.activePoll.votedClientIds.push(clientId);
    const key = code.trim().toUpperCase();
    let rec = this.pollChoices.get(key);
    if (!rec || rec.pollId !== pollId) {
      rec = { pollId, choices: new Map() };
      this.pollChoices.set(key, rec);
    }
    rec.choices.set(clientId, optionId);
    this.scheduleSave(code);
    return room.activePoll;
  }

  closePoll(code: string, pollId: string): QuickPoll | undefined {
    const room = this.getRoom(code);
    if (!room || !room.activePoll || room.activePoll.id !== pollId) return undefined;
    room.activePoll.closed = true;
    this.scheduleSave(code);
    return room.activePoll;
  }

  addQuestion(
    code: string,
    clientId: string,
    authorName: string,
    text: string,
    anonymous: boolean
  ): StudentQuestion[] | undefined {
    const room = this.getRoom(code);
    if (!room) return undefined;
    const q: StudentQuestion = {
      id: makeId('qa'),
      clientId,
      authorName: anonymous ? 'Anonymous' : authorName,
      anonymous,
      text: text.trim(),
      upvotes: 1,
      upvotedBy: [clientId],
      answered: false,
      pinned: false,
      createdAt: Date.now(),
    };
    room.questions.unshift(q);
    this.scheduleSave(code);
    return room.questions;
  }

  upvoteQuestion(code: string, questionId: string, clientId: string): StudentQuestion[] | undefined {
    const room = this.getRoom(code);
    if (!room) return undefined;
    const q = room.questions.find((item) => item.id === questionId);
    if (!q) return room.questions;
    if (q.upvotedBy.includes(clientId)) {
      q.upvotedBy = q.upvotedBy.filter((id) => id !== clientId);
      q.upvotes = Math.max(0, q.upvotes - 1);
    } else {
      q.upvotedBy.push(clientId);
      q.upvotes += 1;
    }
    this.scheduleSave(code);
    return room.questions;
  }

  markQuestionAnswered(code: string, questionId: string, answered: boolean): StudentQuestion[] | undefined {
    const room = this.getRoom(code);
    if (!room) return undefined;
    const q = room.questions.find((item) => item.id === questionId);
    if (q) {
      q.answered = answered;
      if (answered) {
        room.intelligence.studentClarifications.unshift({
          id: makeId('clar'),
          topic: room.pages.find((p) => p.id === room.currentPageId)?.title || room.subject,
          beforeConfusion: `Student asked: "${q.text}"`,
          nowClear: 'Teacher answered this question directly during class.',
          examRelevance: true,
          timestamp: Date.now(),
        });
        room.intelligence.studentClarifications = room.intelligence.studentClarifications.slice(0, 12);
      }
    }
    this.scheduleSave(code);
    return room.questions;
  }

  pinQuestion(code: string, questionId: string, pinned: boolean): StudentQuestion[] | undefined {
    const room = this.getRoom(code);
    if (!room) return undefined;
    const q = room.questions.find((item) => item.id === questionId);
    if (q) q.pinned = pinned;
    this.scheduleSave(code);
    return room.questions;
  }

  // v3.0 methods
  setRoomLanguage(code: string, language: LessonLanguage): LessonLanguage | undefined {
    const room = this.getRoom(code);
    if (!room) return undefined;
    room.language = language;
    this.scheduleSave(code);
    return room.language;
  }

  setRoomLocked(code: string, locked: boolean): boolean | undefined {
    const room = this.getRoom(code);
    if (!room) return undefined;
    room.locked = locked;
    this.scheduleSave(code);
    return room.locked;
  }

  isStudentAdmitted(code: string, clientId: string): boolean {
    const internal = this.getInternalRoom(code);
    if (!internal) return false;
    if (!internal.state.locked) return true;
    return internal.admittedClientIds.has(clientId);
  }

  enqueueWaitingStudent(code: string, clientId: string, name: string): WaitingStudent[] | undefined {
    const internal = this.getInternalRoom(code);
    if (!internal) return undefined;
    const exists = internal.state.waitingStudents.some((w) => w.clientId === clientId);
    if (!exists) {
      internal.state.waitingStudents.push({
        clientId,
        name: name.trim() || 'Student',
        requestedAt: Date.now(),
      });
    }
    return internal.state.waitingStudents;
  }

  resolveWaitingStudent(
    code: string,
    clientId: string,
    admit: boolean
  ): { waitingStudents: WaitingStudent[]; studentName?: string } | undefined {
    const internal = this.getInternalRoom(code);
    if (!internal) return undefined;
    const target = internal.state.waitingStudents.find((w) => w.clientId === clientId);
    internal.state.waitingStudents = internal.state.waitingStudents.filter(
      (w) => w.clientId !== clientId
    );
    if (admit) {
      internal.admittedClientIds.add(clientId);
      if (target) {
        this.upsertStudent(code, clientId, target.name);
      }
    }
    return { waitingStudents: internal.state.waitingStudents, studentName: target?.name };
  }

  setCoDrawEnabled(code: string, enabled: boolean): boolean | undefined {
    const room = this.getRoom(code);
    if (!room) return undefined;
    room.coDrawEnabled = enabled;
    this.scheduleSave(code);
    return room.coDrawEnabled;
  }

  setExamLock(code: string, active: boolean): boolean | undefined {
    const room = this.getRoom(code);
    if (!room) return undefined;
    room.examLockActive = active;
    this.scheduleSave(code);
    return room.examLockActive;
  }

  addImportedSource(code: string, source: ImportedSource): ImportedSource[] | undefined {
    const room = this.getRoom(code);
    if (!room) return undefined;
    const exists = room.sources.some((s) => s.id === source.id);
    if (!exists) {
      room.sources.unshift(source);
    }
    this.scheduleSave(code);
    return room.sources;
  }

  addSmartSlides(
    code: string,
    pages: BoardPage[],
    source?: ImportedSource,
    quizArtifact?: AIArtifact
  ): { room: RoomState; currentPage: BoardPage } | undefined {
    const room = this.getRoom(code);
    if (!room || pages.length === 0) return undefined;
    room.pages.push(...pages);
    room.currentPageId = pages[0].id;
    if (source && !room.sources.some((s) => s.id === source.id)) {
      room.sources.unshift(source);
    }
    if (quizArtifact) {
      room.artifacts.unshift(quizArtifact);
    }
    this.scheduleSave(code);
    return { room, currentPage: pages[0] };
  }

  assignMiniBoard(code: string, prompt: string, pageSnapshotUrl?: string): RoomState | undefined {
    const room = this.getRoom(code);
    if (!room) return undefined;
    room.miniBoardPrompt = {
      id: makeId('mbp'),
      prompt: prompt.trim() || 'Solve the problem on your mini-board and submit!',
      pageSnapshotUrl,
      assignedAt: Date.now(),
    };
    room.miniBoards = {};
    this.scheduleSave(code);
    return room;
  }

  clearMiniBoard(code: string): RoomState | undefined {
    const room = this.getRoom(code);
    if (!room) return undefined;
    room.miniBoardPrompt = null;
    room.miniBoards = {};
    this.scheduleSave(code);
    return room;
  }

  updateStudentMiniBoard(
    code: string,
    clientId: string,
    studentName: string,
    payload: {
      thumbnailDataUrl: string;
      strokes: StudentMiniBoard['strokes'];
      noteText?: string;
      submitted?: boolean;
    }
  ): StudentMiniBoard | undefined {
    const room = this.getRoom(code);
    if (!room) return undefined;
    const prev = room.miniBoards[clientId];
    const updated: StudentMiniBoard = {
      clientId,
      studentName,
      thumbnailDataUrl: payload.thumbnailDataUrl,
      strokes: Array.isArray(payload.strokes) ? payload.strokes : [],
      noteText: payload.noteText,
      submitted: payload.submitted ?? prev?.submitted ?? false,
      updatedAt: Date.now(),
    };
    room.miniBoards[clientId] = updated;
    this.scheduleSave(code);
    return updated;
  }

  spotlightMiniBoard(code: string, studentClientId: string, anonymous: boolean): BoardPage | undefined {
    const room = this.getRoom(code);
    if (!room) return undefined;
    const mb = room.miniBoards[studentClientId];
    if (!mb) return undefined;

    const now = Date.now();
    const labelName = anonymous ? 'Student Spotlight (Anonymous)' : `Spotlight: ${mb.studentName}`;
    const elements: BoardElement[] = [
      {
        id: makeId('txt'),
        kind: 'text',
        x: 70,
        y: 52,
        text: `${labelName}${room.miniBoardPrompt ? ` — ${room.miniBoardPrompt.prompt}` : ''}`,
        color: '#312e81',
        fontSize: 28,
        fontWeight: 'bold',
        createdAt: now,
      },
      ...(mb.strokes || []).map((s) => ({ ...s, id: makeId('spotstr') })),
    ];

    if (mb.noteText?.trim()) {
      elements.push({
        id: makeId('txt'),
        kind: 'text',
        x: 70,
        y: 780,
        text: `Student Note: ${mb.noteText.trim()}`,
        color: '#0f766e',
        fontSize: 22,
        fontWeight: 'bold',
        createdAt: now,
      });
    }

    const page: BoardPage = {
      id: makeId('page'),
      title: anonymous ? 'Student Spotlight' : `${mb.studentName} Work`,
      background: 'dots',
      elements,
      createdAt: now,
    };
    room.pages.push(page);
    room.currentPageId = page.id;
    this.scheduleSave(code);
    return page;
  }

  setAudioParticipant(
    code: string,
    clientId: string,
    name: string,
    action: 'join' | 'leave' | 'mute',
    muted = false
  ): Array<{ clientId: string; name: string; muted: boolean }> | undefined {
    const room = this.getRoom(code);
    if (!room) return undefined;
    if (action === 'leave') {
      room.audioParticipants = room.audioParticipants.filter((p) => p.clientId !== clientId);
      return room.audioParticipants;
    }
    const existing = room.audioParticipants.find((p) => p.clientId === clientId);
    if (existing) {
      if (action === 'mute') existing.muted = muted;
      existing.name = name;
    } else {
      room.audioParticipants.push({ clientId, name, muted });
    }
    return room.audioParticipants;
  }

  getCourseAnalytics(courseId: string): {
    sessionsCount: number;
    rooms: RoomSummary[];
    recurringTopics: Array<{ topic: string; count: number; latestNote: string }>;
    avgQuizAccuracyPct: number | null;
  } {
    const matchingRooms = Array.from(this.rooms.values()).filter(
      (r) => r.state.courseId === courseId
    );
    const summaries = luminaDb.listRoomSummaries().filter((r) => r.courseId === courseId);

    const topicMap = new Map<string, { count: number; latestNote: string }>();
    let quizPctSum = 0;
    let quizCount = 0;

    for (const internal of matchingRooms) {
      for (const pin of internal.state.confusionPins) {
        const t = pin.topic || internal.state.subject;
        const curr = topicMap.get(t) || { count: 0, latestNote: '' };
        curr.count += 1;
        if (pin.note) curr.latestNote = pin.note;
        topicMap.set(t, curr);
      }
      for (const art of internal.state.artifacts) {
        if (art.kind === 'quiz' && art.questions.length > 0) {
          const res = this.computeQuizResults(internal.state.code, art.id);
          if (res && res.totalResponses > 0) {
            quizPctSum += (res.averageScore / art.questions.length) * 100;
            quizCount += 1;
          }
        }
      }
    }

    const recurringTopics = Array.from(topicMap.entries())
      .map(([topic, info]) => ({ topic, ...info }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    return {
      sessionsCount: summaries.length,
      rooms: summaries,
      recurringTopics,
      avgQuizAccuracyPct: quizCount > 0 ? Math.round(quizPctSum / quizCount) : null,
    };
  }

  setLessonPlan(code: string, plan: LessonPlan | null): void {
    const room = this.getRoom(code);
    if (!room) return;
    room.lessonPlan = plan;
    this.scheduleSave(code);
  }

  setGroups(code: string, groups: ClassGroups | null): void {
    const room = this.getRoom(code);
    if (!room) return;
    room.groups = groups;
    this.scheduleSave(code);
  }

  setClassTimer(
    code: string,
    label: string,
    durationSeconds: number,
    autoStart = true,
    was: { endsAt?: number | null; remainingSeconds?: number } = {}
  ): ClassTimerState | undefined {
    const room = this.getRoom(code);
    if (!room) return undefined;
    const clampedSec = Math.max(1, Math.min(TIMER_MAX_S, Math.round(durationSeconds || 60)));
    const timer: ClassTimerState = {
      label: label.trim() || 'Activity Timer',
      durationSeconds: clampedSec,
      remainingSeconds: was.remainingSeconds == null ? clampedSec : Math.max(0, Math.min(TIMER_MAX_S, Math.round(was.remainingSeconds))),
      running: autoStart,
      // Its old deadline, also when that has passed meanwhile: then the time is up.
      endsAt: !autoStart ? null : was.endsAt ? Math.min(was.endsAt, Date.now() + TIMER_MAX_S * 1000) : Date.now() + clampedSec * 1000,
    };
    room.classTimer = timer;
    this.scheduleSave(code);
    return timer;
  }

  /** More or less time on the timer that is on. It keeps its name and stays paused or running. */
  adjustClassTimer(code: string, seconds: number, exact = false): ClassTimerState | undefined {
    const room = this.getRoom(code), cur = room?.classTimer, now = Date.now();
    if (!room || !cur) return undefined;
    const by = Math.round(seconds), most = TIMER_MAX_S;
    if (cur.running && cur.endsAt) {
      // Time added after "time's up" counts from now; taking a change back lands on the old deadline.
      const from = exact || by < 0 ? cur.endsAt : Math.max(cur.endsAt, now);
      const endsAt = Math.min(from + by * 1000, now + most * 1000), left = Math.max(0, Math.ceil((endsAt - now) / 1000));
      room.classTimer = { ...cur, endsAt, remainingSeconds: left, durationSeconds: Math.max(1, left, Math.min(most, cur.durationSeconds + by)) };
    } else {
      const left = Math.max(0, Math.min(most, cur.remainingSeconds + by));
      room.classTimer = { ...cur, remainingSeconds: left, durationSeconds: Math.max(1, left, Math.min(most, cur.durationSeconds + by)) };
    }
    this.scheduleSave(code);
    return room.classTimer;
  }

  toggleClassTimer(code: string, running: boolean): ClassTimerState | null | undefined {
    const room = this.getRoom(code);
    if (!room) return undefined;
    const cur = room.classTimer;
    if (!cur) return null;
    if (running) {
      const rem = cur.remainingSeconds > 0 ? cur.remainingSeconds : cur.durationSeconds;
      room.classTimer = {
        ...cur,
        remainingSeconds: rem,
        running: true,
        endsAt: Date.now() + rem * 1000,
      };
    } else {
      const rem =
        cur.running && cur.endsAt
          ? Math.max(0, Math.ceil((cur.endsAt - Date.now()) / 1000))
          : cur.remainingSeconds;
      room.classTimer = {
        ...cur,
        remainingSeconds: rem,
        running: false,
        endsAt: null,
      };
    }
    this.scheduleSave(code);
    return room.classTimer;
  }

  setScoreboard(code: string, teams: unknown): Scoreboard | null | undefined {
    const room = this.getRoom(code), clean = teams == null ? null : cleanTeams(teams);
    if (!room || (teams != null && !clean)) return undefined;
    room.scoreboard = clean && { teams: clean };
    this.scheduleSave(code);
    return room.scoreboard;
  }

  addPoints(code: string, team: number, points: number): Scoreboard | undefined {
    const room = this.getRoom(code), at = room?.scoreboard?.teams[team];
    if (!room?.scoreboard || !at) return undefined;
    room.scoreboard = { teams: cleanTeams(room.scoreboard.teams.map((t, i) => (i === team ? { ...t, points: t.points + points } : t)))! };
    this.scheduleSave(code);
    return room.scoreboard;
  }

  clearClassTimer(code: string): boolean {
    const room = this.getRoom(code);
    if (!room) return false;
    room.classTimer = null;
    this.scheduleSave(code);
    return true;
  }
}

export const roomManager = new RoomManager();
