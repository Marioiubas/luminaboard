/**
 * Phase 25: data retention for finished lessons.
 *
 * After N days without activity, a classroom keeps what the teacher made (pages, slides, notes,
 * quizzes, the class's aggregate results) and loses what was recorded about students: the spoken
 * transcript, timeline snapshots, screen frames, student mini-board copies, and student names,
 * which become «Μαθητής 1», «Μαθητής 2»… (consistently, so class results still add up per person).
 *
 * Pure function: no database, no clock. The periodic job in index.ts decides which rooms are due.
 */
import type { QuizSubmission, RoomState } from '../shared/types';

export interface RetentionResult {
  state: RoomState;
  submissions: Map<string, Map<string, QuizSubmission>>;
  /** Real name → replacement, for records kept elsewhere (homework). */
  names: Map<string, string>;
  /** Student id → replacement: two students with one name get two. */
  ids: Map<string, string>;
}

/** Fields that hold a person's display name somewhere in the room state. */
const NAME_KEYS = new Set(['name', 'studentName', 'authorName', 'askedBy', 'displayName', 'student', 'by', 'speaker']);

export function lastActivityAt(state: RoomState): number {
  let last = Math.max(state.createdAt || 0, state.sessionStartedAt || 0);
  for (const s of state.students || []) last = Math.max(last, s.lastActiveAt || 0, s.joinedAt || 0);
  for (const t of state.transcript || []) last = Math.max(last, Number((t as { createdAt?: number; at?: number }).createdAt || (t as { at?: number }).at || 0));
  for (const s of state.snapshots || []) last = Math.max(last, Number((s as { createdAt?: number }).createdAt || 0));
  return last;
}

export function retentionDue(state: RoomState, now: number, days: number, updatedAt?: number): boolean {
  if (!days || days <= 0) return false;
  // After a clean-up the save time no longer means activity: only a student coming back does.
  const last = Math.max(lastActivityAt(state), state.retentionAppliedAt ? 0 : updatedAt || 0);
  if (state.retentionAppliedAt && last <= state.retentionAppliedAt) return false;
  return now - last >= days * 86_400_000;
}

const PSEUDONYM = /^(?:Μαθητής|Student) (\d+)$/;

/**
 * Names for homework answers: the classroom's replacement when there is one (upper and lower case
 * don't matter, as in the gradebook), else the next free number.
 */
export function homeworkPseudonyms(known: Map<string, string>, taken: Iterable<string>, language: string | undefined): (name: string, studentId?: string, given?: string) => string {
  const byKey = new Map([...known].map(([k, v]) => [k.toLowerCase(), v]));
  let last = 0;
  for (const n of [...taken, ...known.values()]) last = Math.max(last, Number(n.match(PSEUDONYM)?.[1] || 0));
  const byId = new Map<string, string>();
  return (name, studentId, given) => {
    const clean = name.trim();
    if (!clean || PSEUDONYM.test(clean)) return clean;
    if (given) return given;
    if (studentId && !byKey.has(clean.toLowerCase())) {
      let mine = byId.get(studentId);
      if (!mine) byId.set(studentId, (mine = pseudonymFor(++last, language)));
      return mine;
    }
    const key = clean.toLowerCase();
    let out = byKey.get(key);
    if (!out) {
      last += 1;
      out = pseudonymFor(last, language);
      byKey.set(key, out);
    }
    return out;
  };
}

function pseudonymFor(index: number, language: string | undefined): string {
  return language === 'en' ? `Student ${index}` : `Μαθητής ${index}`;
}

function replaceNames(value: unknown, names: Map<string, string>, byClient: Map<string, string>, depth = 0): unknown {
  if (depth > 12 || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((v) => replaceNames(v, names, byClient, depth + 1));
  const out: Record<string, unknown> = {};
  const rec = value as Record<string, unknown>;
  const person = byClient.get(String(rec.clientId ?? rec.studentClientId ?? ''));
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (k === 'studentId') continue;
    if (NAME_KEYS.has(k) && typeof v === 'string' && names.has(v.trim())) out[k] = person ?? names.get(v.trim());
    else out[k] = replaceNames(v, names, byClient, depth + 1);
  }
  return out;
}

export function applyRetention(
  state: RoomState,
  submissions: Map<string, Map<string, QuizSubmission>>,
  now: number
): RetentionResult {
  // Every student, in the order they joined: by their id where there is one (two may share a name).
  const names = new Map<string, string>();
  const ids = new Map<string, string>();
  const byClient = new Map<string, string>();
  let count = 0;
  const add = (n: unknown, studentId?: string, clientId?: string) => {
    if (typeof n !== 'string') return;
    const clean = n.trim();
    if (!clean) return;
    let out = studentId ? ids.get(studentId) : names.get(clean);
    if (!out) out = pseudonymFor(++count, state.language);
    if (studentId) ids.set(studentId, out);
    if (!names.has(clean)) names.set(clean, out);
    if (clientId) byClient.set(clientId, out);
  };
  for (const s of [...(state.students || [])].sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0))) add(s.name, s.studentId, s.clientId);
  for (const w of state.waitingStudents || []) add((w as { name?: string }).name);
  for (const map of submissions.values()) for (const sub of map.values()) add(sub.studentName, sub.studentId, sub.clientId);
  for (const q of state.questions || []) if (!q.anonymous) add(q.authorName);

  const cleared: RoomState = {
    ...state,
    transcript: [],
    snapshots: [],
    latestScreenFrame: null,
    screenShareActive: false,
    miniBoards: {},
    miniBoardPrompt: null,
    audioParticipants: [],
    waitingStudents: [],
    groups: null,
    retentionAppliedAt: now,
  };
  const renamed = replaceNames(cleared, names, byClient) as RoomState;
  // Keep the teacher's own content untouched by name replacement (titles, pages, notes).
  renamed.pages = state.pages;
  renamed.title = state.title;
  renamed.liveNotes = state.liveNotes;

  const nextSubs = new Map<string, Map<string, QuizSubmission>>();
  for (const [artifactId, map] of submissions) {
    const m = new Map<string, QuizSubmission>();
    for (const [cid, { studentId: _id, ...sub }] of map) m.set(cid, { ...sub, studentName: byClient.get(cid) ?? names.get(sub.studentName?.trim()) ?? sub.studentName });
    nextSubs.set(artifactId, m);
  }

  return { state: renamed, submissions: nextSubs, names, ids };
}
