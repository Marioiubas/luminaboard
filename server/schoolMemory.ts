/**
 * School memory: short notes Lumina keeps for a school (teachers sharing an email domain) or for
 * one teacher's account, and adds to AI requests so lessons build on each other.
 *
 *  - curriculum: curriculum points and the terms and wording to use (typed by a teacher, or learned)
 *  - lesson: a summary of each past lesson
 *  - misconception: what students got wrong (from quiz answers and the lesson itself)
 *  - preference: how a teacher likes things done, plus structured preferences per teacher
 *
 * Notes live in the server database, which is copied to the cloud database, so they survive
 * restarts. They are cached in memory and only the notes that fit the current task are sent.
 * This module never imports the database: the server plugs in its store at start-up.
 */
import { randomUUID } from 'node:crypto';
import {
  DEFAULT_TEACHER_PREFERENCES,
  type QuizAggregatedResults,
  type RememberLessonResult,
  type RoomState,
  type SchoolMemoryItem,
  type SchoolMemoryKind,
  type TeacherPreferences,
} from '../shared/types';
import type { AIRunContext } from './aiContext';
import { memoryBlockHeading } from './prompts/memory';

export interface SchoolMemoryRow {
  id: string;
  school_key: string;
  kind: string;
  subject: string | null;
  text: string;
  source: string;
  room_code: string | null;
  room_title: string | null;
  created_by: string | null;
  created_by_name: string | null;
  created_at: number;
}

export interface MemoryStore {
  list(schoolKey: string): SchoolMemoryRow[];
  insert(row: SchoolMemoryRow): void;
  remove(schoolKey: string, ids: string[]): number;
  getPrefs(userId: string): Record<string, unknown> | null;
  savePrefs(userId: string, prefs: Record<string, unknown>): void;
}

export const MEMORY_LIMITS = {
  maxItems: 300,
  maxTextLength: 400,
  /** Characters of memory added to one AI request. */
  maxBlockChars: 1800,
} as const;

const KINDS: SchoolMemoryKind[] = ['curriculum', 'lesson', 'misconception', 'preference'];
const SOURCES = ['teacher', 'lesson', 'quiz'] as const;

function memoryStoreMissing(): MemoryStore {
  const rows: SchoolMemoryRow[] = [];
  const prefs = new Map<string, Record<string, unknown>>();
  return {
    list: (key) => rows.filter((r) => r.school_key === key).sort((a, b) => b.created_at - a.created_at),
    insert: (row) => void rows.push(row),
    remove: (key, ids) => {
      let n = 0;
      for (let i = rows.length - 1; i >= 0; i--) {
        if (rows[i].school_key === key && ids.includes(rows[i].id)) {
          rows.splice(i, 1);
          n++;
        }
      }
      return n;
    },
    getPrefs: (id) => prefs.get(id) ?? null,
    savePrefs: (id, p) => void prefs.set(id, p),
  };
}

/** In-memory store until the server plugs in its database (and in tests). */
let store: MemoryStore = memoryStoreMissing();

export function setMemoryStore(next: MemoryStore): void {
  store = next;
  itemCache.clear();
  blockCache.clear();
  prefsCache.clear();
}

/** Accounts that can't keep memory: visitors and classrooms without a signed-in owner. */
export function memoryAvailableFor(schoolKey: string | undefined): boolean {
  return Boolean(schoolKey && (schoolKey.startsWith('school:') || schoolKey.startsWith('user:')));
}

// ---------------------------------------------------------------------------------------------
// Cache: each school's notes for a minute, and each lesson's chosen memory for five minutes, so
// live notes and voice commands (several calls a minute) don't rebuild it every time.
// ---------------------------------------------------------------------------------------------

const ITEM_TTL_MS = 60_000;
const BLOCK_TTL_MS = 5 * 60_000;
const itemCache = new Map<string, { items: SchoolMemoryItem[]; at: number }>();
const blockCache = new Map<string, { block: string; at: number }>();
const prefsCache = new Map<string, { prefs: TeacherPreferences; at: number }>();
const schoolVersion = new Map<string, number>();

function invalidate(schoolKey: string): void {
  itemCache.delete(schoolKey);
  schoolVersion.set(schoolKey, (schoolVersion.get(schoolKey) || 0) + 1);
}

function toItem(row: SchoolMemoryRow): SchoolMemoryItem {
  return {
    id: row.id,
    kind: (KINDS as string[]).includes(row.kind) ? (row.kind as SchoolMemoryKind) : 'curriculum',
    text: row.text,
    ...(row.subject ? { subject: row.subject } : {}),
    source: (SOURCES as readonly string[]).includes(row.source) ? (row.source as SchoolMemoryItem['source']) : 'teacher',
    ...(row.room_code ? { roomCode: row.room_code } : {}),
    ...(row.room_title ? { roomTitle: row.room_title } : {}),
    createdAt: Number(row.created_at) || 0,
    ...(row.created_by_name ? { createdByName: row.created_by_name } : {}),
  };
}

export function listMemory(schoolKey: string): SchoolMemoryItem[] {
  const hit = itemCache.get(schoolKey);
  if (hit && Date.now() - hit.at < ITEM_TTL_MS) return hit.items;
  const items = store.list(schoolKey).map(toItem);
  itemCache.set(schoolKey, { items, at: Date.now() });
  return items;
}

export function cleanMemoryText(text: unknown, max: number = MEMORY_LIMITS.maxTextLength): string {
  if (typeof text !== 'string') return '';
  const clean = text
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

const normalize = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export interface AddMemoryInput {
  kind: SchoolMemoryKind;
  text: string;
  subject?: string;
  source: SchoolMemoryItem['source'];
  roomCode?: string;
  roomTitle?: string;
  createdBy?: string | null;
  createdByName?: string | null;
}

/** Adds a note. Returns the existing note instead when the same one is already stored. */
export function addMemory(schoolKey: string, input: AddMemoryInput): SchoolMemoryItem | null {
  if (!memoryAvailableFor(schoolKey)) return null;
  const text = cleanMemoryText(input.text);
  if (text.length < 3 || !KINDS.includes(input.kind)) return null;
  const existing = listMemory(schoolKey);
  const same = existing.find((it) => it.kind === input.kind && normalize(it.text) === normalize(text));
  if (same) return same;

  // Keep the store bounded: drop the oldest learned notes first, never a teacher's own.
  const overflow = existing.length + 1 - MEMORY_LIMITS.maxItems;
  if (overflow > 0) {
    const learned = existing.filter((it) => it.source !== 'teacher').sort((a, b) => a.createdAt - b.createdAt);
    const drop = (learned.length >= overflow ? learned : [...existing].sort((a, b) => a.createdAt - b.createdAt)).slice(
      0,
      overflow
    );
    store.remove(
      schoolKey,
      drop.map((d) => d.id)
    );
  }

  const row: SchoolMemoryRow = {
    id: randomUUID(),
    school_key: schoolKey,
    kind: input.kind,
    subject: cleanMemoryText(input.subject, 80) || null,
    text,
    source: input.source,
    room_code: input.roomCode ?? null,
    room_title: cleanMemoryText(input.roomTitle, 120) || null,
    created_by: input.createdBy ?? null,
    created_by_name: cleanMemoryText(input.createdByName, 80) || null,
    created_at: Date.now(),
  };
  store.insert(row);
  invalidate(schoolKey);
  return toItem(row);
}

export function deleteMemory(schoolKey: string, ids: string[]): number {
  if (!ids.length) return 0;
  const n = store.remove(schoolKey, ids);
  invalidate(schoolKey);
  return n;
}

/** Deletes every note of one kind, or everything. */
export function clearMemory(schoolKey: string, kind?: SchoolMemoryKind): number {
  const ids = listMemory(schoolKey)
    .filter((it) => !kind || it.kind === kind)
    .map((it) => it.id);
  return deleteMemory(schoolKey, ids);
}

// ---------------------------------------------------------------------------------------------
// Teacher preferences
// ---------------------------------------------------------------------------------------------

export function normalizePrefs(raw: unknown, base: TeacherPreferences = DEFAULT_TEACHER_PREFERENCES): TeacherPreferences {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const n = typeof r.quizLength === 'number' || (typeof r.quizLength === 'string' && r.quizLength.trim()) ? Number(r.quizLength) : NaN;
  return {
    quizLength: Number.isFinite(n) ? Math.max(3, Math.min(10, Math.round(n))) : base.quizLength,
    quizDelivery: r.quizDelivery === 'devices' || r.quizDelivery === 'screen' ? r.quizDelivery : base.quizDelivery,
    noteStyle: r.noteStyle === 'detailed' || r.noteStyle === 'concise' ? r.noteStyle : base.noteStyle,
    useMemory: typeof r.useMemory === 'boolean' ? r.useMemory : base.useMemory,
  };
}

export function getTeacherPrefs(userId: string | null | undefined): TeacherPreferences {
  if (!userId) return { ...DEFAULT_TEACHER_PREFERENCES };
  const hit = prefsCache.get(userId);
  if (hit && Date.now() - hit.at < ITEM_TTL_MS) return hit.prefs;
  let prefs = { ...DEFAULT_TEACHER_PREFERENCES };
  try {
    prefs = normalizePrefs(store.getPrefs(userId));
  } catch (err) {
    console.warn('[memory] could not read preferences:', err instanceof Error ? err.message : err);
  }
  prefsCache.set(userId, { prefs, at: Date.now() });
  return prefs;
}

export function saveTeacherPrefs(userId: string, patch: unknown): TeacherPreferences {
  const next = normalizePrefs(patch, getTeacherPrefs(userId));
  store.savePrefs(userId, { ...next });
  prefsCache.set(userId, { prefs: next, at: Date.now() });
  // The preferences are part of every lesson's memory block.
  blockCache.clear();
  return next;
}

// ---------------------------------------------------------------------------------------------
// Choosing the memory for one AI request
// ---------------------------------------------------------------------------------------------

const STOPWORDS = new Set(
  (
    'the and for that this with from what when where which while your about into have has had will would could should ' +
    'they them their there then than these those were been being some more most very just only also over under such ' +
    'each other after before because does done make made like lesson class students student teacher today said says ' +
    'return json only string notes note slide board question questions answer answers quiz test write must never always'
  ).split(' ')
);

export function keywords(text: string, max = 400): Set<string> {
  const out = new Set<string>();
  for (const w of normalize(text).split(' ')) {
    if (w.length >= 4 && !STOPWORDS.has(w) && !/^\d+$/.test(w)) {
      out.add(w.length > 6 ? w.slice(0, 6) : w); // crude stemming: "photosynthesis" ~ "photosynthetic"
      if (out.size >= max) break;
    }
  }
  return out;
}

function score(item: SchoolMemoryItem, words: Set<string>, subjectWords: Set<string>): number {
  let s = 0;
  for (const w of keywords(`${item.text} ${item.roomTitle || ''}`, 60)) if (words.has(w)) s += 1;
  if (item.subject) for (const w of keywords(item.subject, 6)) if (subjectWords.has(w)) s += 2;
  return s;
}

function fmtDate(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * The memory to add to an AI request, or '' when there is none, the account can't keep memory, or
 * the teacher turned it off. `query` is the request itself; the lesson's title and subject come
 * from the context.
 */
export function memoryBlockFor(ctx: AIRunContext | undefined, query: string): string {
  if (!ctx || ctx.demo || !memoryAvailableFor(ctx.schoolKey)) return '';
  const prefs = getTeacherPrefs(ctx.teacherUserId);
  if (!prefs.useMemory) return '';

  const hint = ctx.memoryHint || '';
  const words = keywords(`${hint} ${query.slice(0, 6000)}`);
  const signature = [...words].sort().slice(0, 40).join(',');
  const cacheKey = `${ctx.schoolKey}|${ctx.teacherUserId || ''}|${schoolVersion.get(ctx.schoolKey) || 0}|${hint}|${signature}`;
  const hit = blockCache.get(cacheKey);
  if (hit && Date.now() - hit.at < BLOCK_TTL_MS) return hit.block;

  const items = listMemory(ctx.schoolKey);
  const subjectWords = keywords(hint, 12);
  const ranked = (kind: SchoolMemoryKind, needScore: boolean, max: number) =>
    items
      .filter((it) => it.kind === kind)
      .map((it) => ({ it, s: score(it, words, subjectWords) }))
      .filter(({ s, it }) => !needScore || s > 0 || (!it.subject && kind === 'curriculum' && items.length < 15))
      .sort((a, b) => b.s - a.s || b.it.createdAt - a.it.createdAt)
      .slice(0, max)
      .map(({ it }) => it);

  const sections: Array<[string, string[]]> = [];
  // Quiz length and note style are applied directly by those features; only the teacher's own
  // written preferences go here.
  const prefLines = ranked('preference', false, 6).map((it) => it.text);
  if (prefLines.length) sections.push(["The teacher's preferences", prefLines]);
  const curriculum = ranked('curriculum', true, 8);
  if (curriculum.length) sections.push(['Curriculum and terms this school uses', curriculum.map((it) => it.text)]);
  const mistakes = ranked('misconception', true, 5);
  if (mistakes.length) sections.push(['Mistakes students made before', mistakes.map((it) => it.text)]);
  const lessons = ranked('lesson', true, 3);
  if (lessons.length) {
    sections.push([
      'Earlier related lessons',
      lessons.map((it) => `${fmtDate(it.createdAt)}${it.roomTitle ? ` (${it.roomTitle})` : ''}: ${it.text}`),
    ]);
  }

  if (!sections.length) {
    blockCache.set(cacheKey, { block: '', at: Date.now() });
    return '';
  }
  let body = '';
  for (const [title, lines] of sections) {
    const part = `\n${title}:\n${lines.map((l) => `- ${l}`).join('\n')}`;
    if (body.length + part.length > MEMORY_LIMITS.maxBlockChars) {
      // Fit what we can of this section, line by line.
      let partial = `\n${title}:`;
      for (const l of lines) {
        const line = `\n- ${l}`;
        if (body.length + partial.length + line.length > MEMORY_LIMITS.maxBlockChars) break;
        partial += line;
      }
      if (partial.includes('\n- ')) body += partial;
      break;
    }
    body += part;
  }
  const block = `\n\n${memoryBlockHeading(ctx.schoolLabel)}${body}`;
  if (blockCache.size > 500) blockCache.clear();
  blockCache.set(cacheKey, { block, at: Date.now() });
  return block;
}

// ---------------------------------------------------------------------------------------------
// Learning from a lesson
// ---------------------------------------------------------------------------------------------

/** Replaces students' names with "a student" so memory never identifies a child. */
export function removeStudentNames(text: string, names: string[]): string {
  let out = text;
  const parts = new Set<string>();
  // Names match as written or capitalised, never case-insensitively: a student called "Will" must
  // not change the word "will".
  const add = (p: string) => {
    parts.add(p);
    parts.add(p.charAt(0).toUpperCase() + p.slice(1));
  };
  for (const n of names) {
    const clean = n.trim();
    if (clean.length >= 2) add(clean);
    for (const p of clean.split(/\s+/)) if (p.length >= 3) add(p);
  }
  for (const p of [...parts].sort((a, b) => b.length - a.length)) {
    const esc = p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp(`(?<![\\p{L}\\p{N}])${esc}(?![\\p{L}\\p{N}])`, 'gu'), 'a student');
  }
  return out.replace(/\ba student(?:\s+a student)+/gi, 'a student');
}

/** Mistakes many students made in this lesson's quizzes. Needs at least 3 answers per quiz. */
export function misconceptionsFromQuizzes(room: RoomState, results: Record<string, QuizAggregatedResults>): string[] {
  const out: string[] = [];
  for (const art of room.artifacts) {
    if (art.kind !== 'quiz') continue;
    const res = results[art.id];
    if (!res || res.totalResponses < 3) continue;
    art.questions.forEach((q, i) => {
      const counts = res.questionStats[i]?.counts || [];
      const total = counts.reduce((a, b) => a + b, 0);
      if (total < 3) return;
      const right = counts[q.correctIndex] || 0;
      let wrongIdx = -1;
      counts.forEach((c, idx) => {
        if (idx !== q.correctIndex && (wrongIdx < 0 || c > counts[wrongIdx])) wrongIdx = idx;
      });
      if (wrongIdx < 0) return;
      const wrongShare = counts[wrongIdx] / total;
      if (right / total < 0.6 && wrongShare >= 0.3) {
        out.push(
          cleanMemoryText(
            `Asked "${q.prompt}", ${Math.round(wrongShare * 100)}% of students chose "${q.options[wrongIdx]}" instead of "${q.options[q.correctIndex]}".`
          )
        );
      }
    });
  }
  return out.slice(0, 6);
}

export interface LessonDigest {
  transcript: string;
  notes: string;
}

/** What the teacher said and what the board notes hold, trimmed for one AI call. */
export function digestLesson(room: RoomState): LessonDigest {
  let transcript = room.transcript
    .filter((seg) => seg.speaker === 'teacher')
    .map((seg) => seg.text)
    .join(' ');
  if (transcript.length > 9000) transcript = `${transcript.slice(0, 3000)} … ${transcript.slice(-6000)}`;
  const doc = room.liveNotes?.doc;
  const notes = doc
    ? doc.sections
        .map((sec) => [sec.heading, ...sec.points.map((pt) => `- ${pt}`), ...sec.formulas.map((f) => `- ${f}`)].join('\n'))
        .join('\n\n')
        .slice(0, 4000)
    : '';
  return { transcript, notes };
}

export interface LearnedLesson {
  summary?: string;
  terms: string[];
  misconceptions: string[];
}

/**
 * Saves what this lesson taught Lumina. Running it again for the same classroom replaces the
 * notes it learned last time, so a teacher can save at the end without creating duplicates.
 * `learn` is the AI step; when it is missing or fails, quiz-based notes are still saved.
 */
export async function rememberLesson(params: {
  schoolKey: string;
  room: RoomState;
  quizResults: Record<string, QuizAggregatedResults>;
  createdBy?: string | null;
  createdByName?: string | null;
  learn: (digest: LessonDigest) => Promise<LearnedLesson | null>;
}): Promise<RememberLessonResult> {
  const { schoolKey, room } = params;
  if (!memoryAvailableFor(schoolKey)) {
    return { added: [], note: 'Sign in to keep school memory. Classrooms without an account don’t keep notes.' };
  }
  const names = room.students.map((s) => s.name);
  const digest = digestLesson(room);
  const quizMistakes = misconceptionsFromQuizzes(room, params.quizResults);

  let learned: LearnedLesson | null = null;
  let note: string | undefined;
  if (digest.transcript.length + digest.notes.length < 200) {
    note = 'This lesson is too short to summarise yet. Talk through more of it with live notes on, then save again.';
  } else {
    try {
      learned = await params.learn({
        transcript: removeStudentNames(digest.transcript, names),
        notes: removeStudentNames(digest.notes, names),
      });
      if (!learned) note = 'Lumina’s AI isn’t available right now, so only quiz results were saved.';
    } catch (err) {
      note =
        err instanceof Error && /allowance/i.test(err.message)
          ? err.message
          : 'Lumina’s AI isn’t available right now, so only quiz results were saved.';
    }
  }

  // Replace what an earlier save learned from this classroom.
  const previous = listMemory(schoolKey).filter((it) => it.roomCode === room.code && it.source !== 'teacher');
  const keepPrevious = !learned && previous.some((it) => it.source === 'lesson');
  const toDrop = previous.filter((it) => it.source === 'quiz' || (!keepPrevious && it.source === 'lesson'));
  deleteMemory(
    schoolKey,
    toDrop.map((it) => it.id)
  );

  const base = {
    subject: room.subject,
    roomCode: room.code,
    roomTitle: room.title,
    createdBy: params.createdBy ?? null,
    createdByName: params.createdByName ?? null,
  };
  const added: SchoolMemoryItem[] = [];
  const push = (it: SchoolMemoryItem | null) => {
    if (it && !added.some((a) => a.id === it.id)) added.push(it);
  };
  const scrub = (t: string) => removeStudentNames(t, names);

  if (learned?.summary) push(addMemory(schoolKey, { ...base, kind: 'lesson', source: 'lesson', text: scrub(learned.summary) }));
  for (const t of learned?.terms.slice(0, 5) || []) {
    push(addMemory(schoolKey, { ...base, kind: 'curriculum', source: 'lesson', text: scrub(t) }));
  }
  for (const t of learned?.misconceptions.slice(0, 3) || []) {
    push(addMemory(schoolKey, { ...base, kind: 'misconception', source: 'lesson', text: scrub(t) }));
  }
  for (const t of quizMistakes) {
    push(addMemory(schoolKey, { ...base, kind: 'misconception', source: 'quiz', text: scrub(t) }));
  }
  if (!added.length && !note) note = 'Nothing new to remember from this lesson.';
  return note ? { added, note } : { added };
}

/** Reads the AI's answer for rememberLesson. */
export function parseLearnedLesson(raw: Record<string, unknown>): LearnedLesson {
  const list = (v: unknown, max: number) =>
    Array.isArray(v)
      ? v
          .filter((x): x is string => typeof x === 'string')
          .map((x) => cleanMemoryText(x, 240))
          .filter((x) => x.length >= 3)
          .slice(0, max)
      : [];
  const summary = cleanMemoryText(raw.summary, 320);
  return {
    ...(summary.length >= 10 ? { summary } : {}),
    terms: list(raw.terms, 5),
    misconceptions: list(raw.misconceptions, 3),
  };
}
