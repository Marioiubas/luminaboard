import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { CloudSync } from './cloudSync';
import { homeworkPseudonyms } from './retention';
import { CLASS_EXAM_SCHEMA } from './exam/classTables';
import { REVIEW_SCHEMA } from './exam/reviewStore';
import { PILOT_SCHEMA } from './pilot/store';
import { RECEIPTS_SCHEMA } from './receipts';
import { LIBRARY_SCHEMA } from './library';
import { ORG_SCHEMA } from './orgs';
import { MEMBERS_SCHEMA, StudentStore } from './students';
import type { SchoolMemoryRow } from './schoolMemory';
import {
  AuthUser,
  CourseProfile,
  HomeworkAssignment,
  HomeworkSubmission,
  QuestionBankItem,
  QuizSubmission,
  RoomState,
  RoomSummary,
  SessionRecap,
  StudyMasteryStats,
  StudySpace,
  StudySpaceSummary,
  TopicAnalyticsRecord,
  UserRole,
} from '../shared/types';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.DATA_DIR?.trim()
  ? path.resolve(process.env.DATA_DIR.trim())
  : path.resolve(__dirname, '../data');
const DB_PATH = path.join(DATA_DIR, 'luminaboard.sqlite');

export interface PersistedRoomRow {
  code: string;
  teacherToken: string;
  ownerUserId?: string | null;
  state: RoomState;
  submissions: Record<string, Record<string, QuizSubmission>>;
  /** For each device journal, the last change of it this classroom has taken in. */
  opMarks?: OpMarks;
}

export type OpMarks = Record<string, { seq: number; at: number }>;

export interface PersistedUserRow {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  passwordHash: string;
  createdAt: number;
  emailVerified: boolean;
}

export interface ViewerScope {
  userId: string | null;
  strict: boolean;
}

class LuminaDatabase {
  private db: DatabaseSync;

  constructor() {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    this.db = new DatabaseSync(DB_PATH);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS rooms (
        code TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        subject TEXT NOT NULL,
        teacher_token TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        state_json TEXT NOT NULL,
        submissions_json TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS topic_analytics (
        topic TEXT PRIMARY KEY,
        confusion_total INTEGER NOT NULL DEFAULT 0,
        resolved_total INTEGER NOT NULL DEFAULT 0,
        sessions_seen INTEGER NOT NULL DEFAULT 1,
        last_misconception TEXT NOT NULL DEFAULT '',
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS courses (
        id TEXT PRIMARY KEY,
        permanent_code TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        subject TEXT NOT NULL,
        mode TEXT NOT NULL,
        description TEXT NOT NULL,
        roster_json TEXT NOT NULL,
        active_room_code TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS recaps (
        id TEXT PRIMARY KEY,
        room_code TEXT NOT NULL,
        course_id TEXT,
        created_at INTEGER NOT NULL,
        data_json TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS homework (
        id TEXT PRIMARY KEY,
        room_code TEXT NOT NULL,
        course_id TEXT,
        created_at INTEGER NOT NULL,
        data_json TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS homework_submissions (
        id TEXT PRIMARY KEY,
        homework_id TEXT NOT NULL,
        student_name TEXT NOT NULL,
        submitted_at INTEGER NOT NULL,
        data_json TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS study_spaces (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        subject TEXT NOT NULL,
        student_name TEXT NOT NULL,
        course_id TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        data_json TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS study_activity (
        day_key TEXT PRIMARY KEY,
        actions_count INTEGER NOT NULL DEFAULT 1,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS question_bank (
        id TEXT PRIMARY KEY,
        course_id TEXT,
        subject TEXT NOT NULL,
        topic TEXT NOT NULL,
        source_kind TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        data_json TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        role TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS auth_sessions (
        token_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        expires_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_auth_sessions_user ON auth_sessions(user_id);

      CREATE TABLE IF NOT EXISTS email_verifications (
        token_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        email TEXT NOT NULL,
        expires_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_email_verifications_user ON email_verifications(user_id);

      CREATE TABLE IF NOT EXISTS school_memory (
        id TEXT PRIMARY KEY,
        school_key TEXT NOT NULL,
        kind TEXT NOT NULL,
        subject TEXT,
        text TEXT NOT NULL,
        source TEXT NOT NULL,
        room_code TEXT,
        room_title TEXT,
        created_by TEXT,
        created_by_name TEXT,
        created_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_school_memory_school ON school_memory(school_key, created_at);

      CREATE TABLE IF NOT EXISTS teacher_prefs (
        user_id TEXT PRIMARY KEY,
        data_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS ai_usage (
        school_key TEXT NOT NULL,
        day TEXT NOT NULL,
        used INTEGER NOT NULL,
        PRIMARY KEY (school_key, day)
      );
    `);

    // Every table has to exist before the cloud copy starts: one made later is neither copied
    // nor restored, and is lost at the next restart (tests/privacyDb.test.ts watches this).
    this.db.exec(ORG_SCHEMA);
    this.db.exec(MEMBERS_SCHEMA);
    this.db.exec(CLASS_EXAM_SCHEMA);
    this.db.exec(REVIEW_SCHEMA);
    this.db.exec(PILOT_SCHEMA);
    this.db.exec(RECEIPTS_SCHEMA);
    this.db.exec(LIBRARY_SCHEMA);

    this.ensureColumn('rooms', 'owner_user_id', 'TEXT');
    this.ensureColumn('rooms', 'op_marks_json', 'TEXT');
    this.ensureColumn('courses', 'owner_user_id', 'TEXT');
    this.ensureColumn('study_spaces', 'owner_user_id', 'TEXT');
    this.ensureColumn('question_bank', 'owner_user_id', 'TEXT');
    this.ensureColumn('users', 'email_verified_at', 'INTEGER');
  }

  private ensureColumn(table: string, column: string, definition: string): void {
    const cols = this.db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
    if (!cols.some((c) => c.name === column)) {
      this.db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
  }

  private buildScopeClause(scope?: ViewerScope): {
    empty: boolean;
    clause: string;
    params: string[];
  } {
    if (!scope) {
      return { empty: false, clause: '', params: [] };
    }
    if (scope.strict) {
      if (!scope.userId) {
        return { empty: true, clause: '1 = 0', params: [] };
      }
      return { empty: false, clause: 'owner_user_id = ?', params: [scope.userId] };
    }
    if (scope.userId) {
      return {
        empty: false,
        clause: '(owner_user_id = ? OR owner_user_id IS NULL)',
        params: [scope.userId],
      };
    }
    return { empty: false, clause: 'owner_user_id IS NULL', params: [] };
  }

  saveRoom(
    state: RoomState,
    teacherToken: string,
    quizSubmissions: Map<string, Map<string, QuizSubmission>>,
    ownerUserId?: string | null,
    opMarks?: OpMarks
  ): void {
    const compactState: RoomState = {
      ...state,
      // Keep live screen frame transient so SQLite stays fast & compact
      latestScreenFrame: null,
      screenShareActive: false,
    };

    const submissionsObj: Record<string, Record<string, QuizSubmission>> = {};
    for (const [artifactId, subMap] of quizSubmissions.entries()) {
      submissionsObj[artifactId] = Object.fromEntries(subMap.entries());
    }

    const now = Date.now();
    const stmt = this.db.prepare(`
      INSERT INTO rooms (code, title, subject, teacher_token, owner_user_id, created_at, updated_at, state_json, submissions_json, op_marks_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(code) DO UPDATE SET
        title = excluded.title,
        subject = excluded.subject,
        teacher_token = excluded.teacher_token,
        owner_user_id = COALESCE(excluded.owner_user_id, rooms.owner_user_id),
        updated_at = excluded.updated_at,
        state_json = excluded.state_json,
        submissions_json = excluded.submissions_json,
        op_marks_json = excluded.op_marks_json
    `);

    stmt.run(
      state.code,
      state.title,
      state.subject,
      teacherToken,
      ownerUserId || null,
      state.createdAt,
      now,
      JSON.stringify(compactState),
      JSON.stringify(submissionsObj),
      opMarks && Object.keys(opMarks).length ? JSON.stringify(opMarks) : null
    );
  }

  /** All of them, or one. */
  loadAllRooms(code?: string): PersistedRoomRow[] {
    const rows = this.db
      .prepare(`SELECT code, teacher_token, owner_user_id, state_json, submissions_json, op_marks_json FROM rooms ${code === undefined ? '' : 'WHERE code = ? '}ORDER BY updated_at DESC`)
      .all(...(code === undefined ? [] : [code])) as Array<{
      code: string;
      teacher_token: string;
      owner_user_id: string | null;
      state_json: string;
      submissions_json: string;
      op_marks_json: string | null;
    }>;

    const out: PersistedRoomRow[] = [];
    for (const row of rows) {
      try {
        const state = JSON.parse(row.state_json) as RoomState;
        const submissions = JSON.parse(row.submissions_json) as Record<
          string,
          Record<string, QuizSubmission>
        >;
        out.push({
          code: row.code,
          teacherToken: row.teacher_token,
          ownerUserId: row.owner_user_id ?? null,
          state,
          submissions,
          opMarks: row.op_marks_json ? (JSON.parse(row.op_marks_json) as OpMarks) : {},
        });
      } catch {
        // skip corrupted row
      }
    }
    return out;
  }

  getRoomOwner(code: string): string | null {
    const row = this.db
      .prepare('SELECT owner_user_id FROM rooms WHERE code = ?')
      .get(code.trim().toUpperCase()) as { owner_user_id: string | null } | undefined;
    return row?.owner_user_id ?? null;
  }

  listRoomSummaries(scope?: ViewerScope): RoomSummary[] {
    const sc = this.buildScopeClause(scope);
    if (sc.empty) return [];
    const whereSql = sc.clause ? `WHERE ${sc.clause}` : '';
    const rows = this.db
      .prepare(
        `SELECT code, title, subject, teacher_token, owner_user_id, created_at, updated_at, state_json FROM rooms ${whereSql} ORDER BY updated_at DESC LIMIT 40`
      )
      .all(...sc.params) as Array<{
      code: string;
      title: string;
      subject: string;
      teacher_token: string;
      owner_user_id: string | null;
      created_at: number;
      updated_at: number;
      state_json: string;
    }>;

    return rows.map((row) => {
      const ownedByViewer = Boolean(scope?.userId && row.owner_user_id === scope.userId);
      try {
        const st = JSON.parse(row.state_json) as Partial<RoomState>;
        return {
          code: row.code,
          title: row.title,
          subject: row.subject,
          sessionMode: st.sessionMode || 'classroom',
          courseId: st.courseId ?? null,
          locked: Boolean(st.locked),
          ownerUserId: row.owner_user_id ?? null,
          ...(ownedByViewer ? { teacherToken: row.teacher_token } : {}),
          createdAt: row.created_at,
          updatedAt: row.updated_at,
          pageCount: st.pages?.length ?? 1,
          artifactCount: st.artifacts?.length ?? 0,
          snapshotCount: st.snapshots?.length ?? 0,
          transcriptCount: st.transcript?.length ?? 0,
          studentCount: st.students?.length ?? 0,
        };
      } catch {
        return {
          code: row.code,
          title: row.title,
          subject: row.subject,
          ownerUserId: row.owner_user_id ?? null,
          ...(ownedByViewer ? { teacherToken: row.teacher_token } : {}),
          createdAt: row.created_at,
          updatedAt: row.updated_at,
          pageCount: 1,
          artifactCount: 0,
          snapshotCount: 0,
          transcriptCount: 0,
          studentCount: 0,
        };
      }
    });
  }

  deleteRoom(code: string): boolean {
    const info = this.db.prepare('DELETE FROM rooms WHERE code = ?').run(code.trim().toUpperCase());
    return info.changes > 0;
  }

  recordTopicConfusion(topic: string, confusionDelta: number, resolvedDelta: number, misconception: string): void {
    const cleanTopic = topic.trim();
    if (!cleanTopic) return;
    const now = Date.now();
    const existing = this.db
      .prepare('SELECT confusion_total, resolved_total, sessions_seen, last_misconception FROM topic_analytics WHERE topic = ?')
      .get(cleanTopic) as
      | {
          confusion_total: number;
          resolved_total: number;
          sessions_seen: number;
          last_misconception: string;
        }
      | undefined;

    if (existing) {
      this.db
        .prepare(
          `UPDATE topic_analytics
           SET confusion_total = ?, resolved_total = ?, last_misconception = ?, updated_at = ?
           WHERE topic = ?`
        )
        .run(
          Math.max(0, existing.confusion_total + confusionDelta),
          Math.max(0, existing.resolved_total + resolvedDelta),
          misconception || existing.last_misconception,
          now,
          cleanTopic
        );
    } else {
      this.db
        .prepare(
          `INSERT INTO topic_analytics (topic, confusion_total, resolved_total, sessions_seen, last_misconception, updated_at)
           VALUES (?, ?, ?, 1, ?, ?)`
        )
        .run(
          cleanTopic,
          Math.max(0, confusionDelta),
          Math.max(0, resolvedDelta),
          misconception || '',
          now
        );
    }
  }

  getTopConfusingTopics(limit = 8): TopicAnalyticsRecord[] {
    const rows = this.db
      .prepare(
        `SELECT topic, confusion_total, resolved_total, sessions_seen, last_misconception, updated_at
         FROM topic_analytics
         ORDER BY confusion_total DESC, updated_at DESC
         LIMIT ?`
      )
      .all(limit) as Array<{
      topic: string;
      confusion_total: number;
      resolved_total: number;
      sessions_seen: number;
      last_misconception: string;
      updated_at: number;
    }>;

    return rows.map((r) => ({
      topic: r.topic,
      confusionTotal: r.confusion_total,
      resolvedTotal: r.resolved_total,
      sessionsSeen: r.sessions_seen,
      lastMisconception: r.last_misconception,
      updatedAt: r.updated_at,
    }));
  }

  saveCourse(course: CourseProfile, ownerUserId?: string | null): void {
    this.db
      .prepare(`
        INSERT INTO courses (id, permanent_code, name, subject, mode, description, roster_json, active_room_code, owner_user_id, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          permanent_code = excluded.permanent_code,
          name = excluded.name,
          subject = excluded.subject,
          mode = excluded.mode,
          description = excluded.description,
          roster_json = excluded.roster_json,
          active_room_code = excluded.active_room_code,
          owner_user_id = COALESCE(excluded.owner_user_id, courses.owner_user_id),
          updated_at = excluded.updated_at
      `)
      .run(
        course.id,
        course.permanentCode.toUpperCase(),
        course.name,
        course.subject,
        course.mode,
        course.description,
        JSON.stringify(course.studentRoster),
        course.activeRoomCode || null,
        ownerUserId ?? course.ownerUserId ?? null,
        course.createdAt,
        course.updatedAt
      );
  }

  private mapCourseRow(r: {
    id: string;
    permanent_code: string;
    name: string;
    subject: string;
    mode: string;
    description: string;
    roster_json: string;
    active_room_code: string | null;
    owner_user_id?: string | null;
    created_at: number;
    updated_at: number;
  }): CourseProfile {
    let roster: string[] = [];
    try {
      roster = JSON.parse(r.roster_json) as string[];
    } catch {
      roster = [];
    }
    return {
      id: r.id,
      permanentCode: r.permanent_code,
      name: r.name,
      subject: r.subject,
      mode: (r.mode as CourseProfile['mode']) || 'classroom',
      description: r.description,
      studentRoster: roster,
      activeRoomCode: r.active_room_code,
      ownerUserId: r.owner_user_id ?? null,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    };
  }

  getCourseOwner(id: string): string | null {
    const row = this.db
      .prepare('SELECT owner_user_id FROM courses WHERE id = ?')
      .get(id.trim()) as { owner_user_id: string | null } | undefined;
    return row?.owner_user_id ?? null;
  }

  listCourses(scope?: ViewerScope): CourseProfile[] {
    const sc = this.buildScopeClause(scope);
    if (sc.empty) return [];
    const whereSql = sc.clause ? `WHERE ${sc.clause}` : '';
    const rows = this.db
      .prepare(`SELECT * FROM courses ${whereSql} ORDER BY updated_at DESC`)
      .all(...sc.params) as Array<Parameters<LuminaDatabase['mapCourseRow']>[0]>;
    return rows.map((r) => this.mapCourseRow(r));
  }

  getCourseById(id: string): CourseProfile | undefined {
    const row = this.db
      .prepare('SELECT * FROM courses WHERE id = ?')
      .get(id) as Parameters<LuminaDatabase['mapCourseRow']>[0] | undefined;
    return row ? this.mapCourseRow(row) : undefined;
  }

  getCourseByCode(code: string): CourseProfile | undefined {
    const row = this.db
      .prepare('SELECT * FROM courses WHERE permanent_code = ?')
      .get(code.trim().toUpperCase()) as Parameters<LuminaDatabase['mapCourseRow']>[0] | undefined;
    return row ? this.mapCourseRow(row) : undefined;
  }

  deleteCourse(id: string): boolean {
    this.db.prepare('DELETE FROM course_members WHERE scope = ?').run(`course:${id}`);
    const info = this.db.prepare('DELETE FROM courses WHERE id = ?').run(id);
    return info.changes > 0;
  }

  saveRecap(recap: SessionRecap): void {
    this.db
      .prepare(`
        INSERT INTO recaps (id, room_code, course_id, created_at, data_json)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET data_json = excluded.data_json
      `)
      .run(recap.id, recap.roomCode, recap.courseId || null, recap.createdAt, JSON.stringify(recap));
  }

  getRecap(id: string): SessionRecap | undefined {
    const row = this.db.prepare('SELECT data_json FROM recaps WHERE id = ?').get(id) as
      | { data_json: string }
      | undefined;
    if (!row) return undefined;
    try {
      return JSON.parse(row.data_json) as SessionRecap;
    } catch {
      return undefined;
    }
  }

  listRecaps(roomCode?: string, limit = 30): SessionRecap[] {
    const rows = roomCode
      ? (this.db
          .prepare('SELECT data_json FROM recaps WHERE room_code = ? ORDER BY created_at DESC LIMIT ?')
          .all(roomCode.trim().toUpperCase(), limit) as Array<{ data_json: string }>)
      : (this.db
          .prepare('SELECT data_json FROM recaps ORDER BY created_at DESC LIMIT ?')
          .all(limit) as Array<{ data_json: string }>);
    const out: SessionRecap[] = [];
    for (const r of rows) {
      try {
        out.push(JSON.parse(r.data_json) as SessionRecap);
      } catch {
        // skip
      }
    }
    return out;
  }

  saveHomework(hw: HomeworkAssignment): void {
    this.db
      .prepare(`
        INSERT INTO homework (id, room_code, course_id, created_at, data_json)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET data_json = excluded.data_json
      `)
      .run(hw.id, hw.roomCode, hw.courseId || null, hw.createdAt, JSON.stringify(hw));
  }

  getHomework(id: string): HomeworkAssignment | undefined {
    const row = this.db.prepare('SELECT data_json FROM homework WHERE id = ?').get(id) as
      | { data_json: string }
      | undefined;
    if (!row) return undefined;
    try {
      return JSON.parse(row.data_json) as HomeworkAssignment;
    } catch {
      return undefined;
    }
  }

  saveHomeworkSubmission(sub: HomeworkSubmission): void {
    this.db
      .prepare(`
        INSERT INTO homework_submissions (id, homework_id, student_name, submitted_at, data_json)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET data_json = excluded.data_json
      `)
      .run(sub.id, sub.homeworkId, sub.studentName, sub.submittedAt, JSON.stringify(sub));
  }

  listHomeworkSubmissions(homeworkId: string): HomeworkSubmission[] {
    const rows = this.db
      .prepare('SELECT data_json FROM homework_submissions WHERE homework_id = ? ORDER BY submitted_at DESC')
      .all(homeworkId) as Array<{ data_json: string }>;
    const out: HomeworkSubmission[] = [];
    for (const r of rows) {
      try {
        out.push(JSON.parse(r.data_json) as HomeworkSubmission);
      } catch {
        // skip
      }
    }
    return out;
  }

  /**
   * Retention: replaces student names on a classroom's homework answers handed in before a
   * moment. `known` holds the names the classroom itself just replaced, so both stay matched.
   */
  pseudonymizeHomework(roomCode: string, before: number, language: string | undefined, known: Map<string, string>, ids: Map<string, string> = new Map()): number {
    const rows = this.db
      .prepare(
        `SELECT s.id, s.submitted_at, s.student_name, s.data_json FROM homework_submissions s
         JOIN homework h ON h.id = s.homework_id WHERE h.room_code = ? ORDER BY s.submitted_at`
      )
      .all(roomCode) as Array<{ id: string; submitted_at: number; student_name: string; data_json: string }>;
    if (!rows.length) return 0;
    const nameFor = homeworkPseudonyms(known, rows.map((r) => r.student_name), language);
    const update = this.db.prepare('UPDATE homework_submissions SET student_name = ?, data_json = ? WHERE id = ?');
    let changed = 0;
    for (const r of rows) {
      const inClassroom = known.has(r.student_name.trim());
      if (r.submitted_at >= before && !inClassroom) continue;
      try {
        const { studentId, ...sheet } = JSON.parse(r.data_json) as HomeworkSubmission;
        const next = nameFor(r.student_name, studentId, studentId ? ids.get(studentId) : undefined);
        if (next === r.student_name && !studentId) continue;
        update.run(next, JSON.stringify({ ...sheet, studentName: next }), r.id);
        changed += 1;
      } catch (err) {
        console.error('[privacy] could not clean a homework answer sheet:', err);
      }
    }
    return changed;
  }

  listHomeworkByRoomsOrCourse(
    roomCodes: string[],
    courseId?: string | null
  ): HomeworkAssignment[] {
    const cleanCodes = Array.from(
      new Set(roomCodes.map((c) => c.trim().toUpperCase()).filter(Boolean))
    );
    const results = new Map<string, HomeworkAssignment>();

    if (cleanCodes.length > 0) {
      const placeholders = cleanCodes.map(() => '?').join(',');
      const rows = this.db
        .prepare(
          `SELECT data_json FROM homework WHERE room_code IN (${placeholders}) ORDER BY created_at DESC LIMIT 60`
        )
        .all(...cleanCodes) as Array<{ data_json: string }>;
      for (const r of rows) {
        try {
          const hw = JSON.parse(r.data_json) as HomeworkAssignment;
          results.set(hw.id, hw);
        } catch {
          // skip corrupted row
        }
      }
    }

    if (courseId?.trim()) {
      const rows = this.db
        .prepare('SELECT data_json FROM homework WHERE course_id = ? ORDER BY created_at DESC LIMIT 60')
        .all(courseId.trim()) as Array<{ data_json: string }>;
      for (const r of rows) {
        try {
          const hw = JSON.parse(r.data_json) as HomeworkAssignment;
          results.set(hw.id, hw);
        } catch {
          // skip
        }
      }
    }

    return Array.from(results.values()).sort((a, b) => b.createdAt - a.createdAt);
  }

  saveStudySpace(space: StudySpace, ownerUserId?: string | null): void {
    const now = Date.now();
    const updated: StudySpace = { ...space, updatedAt: now };
    this.db
      .prepare(`
        INSERT INTO study_spaces (id, title, subject, student_name, course_id, owner_user_id, created_at, updated_at, data_json)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          title = excluded.title,
          subject = excluded.subject,
          student_name = excluded.student_name,
          course_id = excluded.course_id,
          owner_user_id = COALESCE(excluded.owner_user_id, study_spaces.owner_user_id),
          updated_at = excluded.updated_at,
          data_json = excluded.data_json
      `)
      .run(
        updated.id,
        updated.title,
        updated.subject,
        updated.studentName,
        updated.linkedCourseId || null,
        ownerUserId || null,
        updated.createdAt,
        now,
        JSON.stringify(updated)
      );
  }

  getStudySpaceOwner(id: string): string | null {
    const row = this.db
      .prepare('SELECT owner_user_id FROM study_spaces WHERE id = ?')
      .get(id.trim()) as { owner_user_id: string | null } | undefined;
    return row?.owner_user_id ?? null;
  }

  getStudySpace(id: string): StudySpace | undefined {
    const row = this.db.prepare('SELECT data_json FROM study_spaces WHERE id = ?').get(id.trim()) as
      | { data_json: string }
      | undefined;
    if (!row) return undefined;
    try {
      const parsed = JSON.parse(row.data_json) as StudySpace;
      parsed.flashcards = parsed.flashcards || [];
      return parsed;
    } catch {
      return undefined;
    }
  }

  listStudySpaces(scope?: ViewerScope): StudySpaceSummary[] {
    const sc = this.buildScopeClause(scope);
    if (sc.empty) return [];
    const whereSql = sc.clause ? `WHERE ${sc.clause}` : '';
    const rows = this.db
      .prepare(`SELECT owner_user_id, data_json FROM study_spaces ${whereSql} ORDER BY updated_at DESC LIMIT 60`)
      .all(...sc.params) as Array<{ owner_user_id: string | null; data_json: string }>;
    const now = Date.now();
    const out: StudySpaceSummary[] = [];
    for (const r of rows) {
      try {
        const sp = JSON.parse(r.data_json) as StudySpace;
        const allPcts = (sp.assessments || []).flatMap((a) =>
          (a.attempts || []).map((att) => att.percentage)
        );
        const bestScorePct = allPcts.length > 0 ? Math.max(...allPcts) : null;
        const gaps = sp.gaps || [];
        const openGapCount = gaps.filter((g) => g.status === 'open').length;
        const masteredGapCount = gaps.filter((g) => g.status === 'mastered').length;
        const totalGaps = openGapCount + masteredGapCount;
        const cards = sp.flashcards || [];
        const dueFlashcardCount = cards.filter(
          (c) => !c.nextReviewAt || c.nextReviewAt <= now
        ).length;
        const hasNotesOrSlides =
          (sp.importedNotes?.length || 0) > 0 ||
          (sp.pages || []).some((p) => (p.elements?.length || 0) > 0);
        const notesPts = hasNotesOrSlides ? 20 : 0;
        const gapPts =
          totalGaps > 0
            ? (masteredGapCount / totalGaps) * 35
            : (sp.assessments?.length || 0) > 0 || hasNotesOrSlides
            ? 25
            : 0;
        const examPts = bestScorePct !== null ? bestScorePct * 0.3 : 0;
        const masteredCards = cards.filter(
          (c) => c.confidence === 'good' || c.confidence === 'easy'
        ).length;
        const cardPts = cards.length > 0 ? (masteredCards / cards.length) * 15 : 0;
        const readinessScorePct = Math.min(
          100,
          Math.round(notesPts + gapPts + examPts + cardPts)
        );
        out.push({
          id: sp.id,
          title: sp.title,
          subject: sp.subject,
          studentName: sp.studentName,
          linkedCourseId: sp.linkedCourseId ?? null,
          ownerUserId: r.owner_user_id ?? null,
          linkedRoomCount: sp.linkedRoomCodes?.length ?? 0,
          pageCount: sp.pages?.length ?? 1,
          openGapCount,
          masteredGapCount,
          assessmentCount: sp.assessments?.length ?? 0,
          visualizationCount: sp.visualizations?.length ?? 0,
          flashcardCount: cards.length,
          dueFlashcardCount,
          readinessScorePct,
          paperBackground: sp.pages?.[0]?.background || 'dots',
          bestScorePct,
          createdAt: sp.createdAt,
          updatedAt: sp.updatedAt,
        });
      } catch {
        // skip
      }
    }
    return out;
  }

  deleteStudySpace(id: string): boolean {
    const info = this.db.prepare('DELETE FROM study_spaces WHERE id = ?').run(id.trim());
    return info.changes > 0;
  }

  recordStudyActivity(dayKey?: string): void {
    const now = Date.now();
    const key = dayKey || new Date(now).toISOString().slice(0, 10);
    this.db
      .prepare(`
        INSERT INTO study_activity (day_key, actions_count, updated_at)
        VALUES (?, 1, ?)
        ON CONFLICT(day_key) DO UPDATE SET
          actions_count = study_activity.actions_count + 1,
          updated_at = excluded.updated_at
      `)
      .run(key, now);
  }

  getStudyMasteryStats(scope?: ViewerScope): StudyMasteryStats {
    const dayRows = this.db
      .prepare('SELECT day_key FROM study_activity ORDER BY day_key DESC LIMIT 60')
      .all() as Array<{ day_key: string }>;
    const activeDates = dayRows.map((d) => d.day_key);
    const activeSet = new Set(activeDates);

    const today = new Date();
    const toKey = (d: Date) => d.toISOString().slice(0, 10);
    let streakDays = 0;
    const cursor = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
    if (!activeSet.has(toKey(cursor))) {
      cursor.setUTCDate(cursor.getUTCDate() - 1);
    }
    while (activeSet.has(toKey(cursor))) {
      streakDays += 1;
      cursor.setUTCDate(cursor.getUTCDate() - 1);
    }

    const sc = this.buildScopeClause(scope);
    const whereSql = sc.clause ? `WHERE ${sc.clause}` : '';
    const spaceRows = sc.empty
      ? []
      : (this.db
          .prepare(`SELECT data_json FROM study_spaces ${whereSql} ORDER BY updated_at DESC LIMIT 60`)
          .all(...sc.params) as Array<{ data_json: string }>);
    const now = Date.now();
    let totalReviewedCards = 0;
    let dueFlashcardCount = 0;
    let totalMasteredGaps = 0;
    const weakMap = new Map<string, { topic: string; count: number; studySpaceId: string }>();

    for (const r of spaceRows) {
      try {
        const sp = JSON.parse(r.data_json) as StudySpace;
        const cards = sp.flashcards || [];
        totalReviewedCards += cards.filter((c) => (c.reviewCount || 0) > 0).length;
        dueFlashcardCount += cards.filter(
          (c) => !c.nextReviewAt || c.nextReviewAt <= now
        ).length;
        for (const g of sp.gaps || []) {
          if (g.status === 'mastered') {
            totalMasteredGaps += 1;
          } else {
            const norm = g.topic.trim().toLowerCase();
            const existing = weakMap.get(norm);
            if (existing) {
              existing.count += 1;
            } else {
              weakMap.set(norm, { topic: g.topic, count: 1, studySpaceId: sp.id });
            }
          }
        }
      } catch {
        // skip
      }
    }

    const summaries = this.listStudySpaces(scope);
    const avgReadinessPct =
      summaries.length > 0
        ? Math.round(
            summaries.reduce((sum, s) => sum + (s.readinessScorePct || 0), 0) / summaries.length
          )
        : 0;

    return {
      streakDays,
      activeDates,
      totalReviewedCards,
      dueFlashcardCount,
      totalMasteredGaps,
      avgReadinessPct,
      weakTopics: Array.from(weakMap.values())
        .sort((a, b) => b.count - a.count)
        .slice(0, 6),
    };
  }

  saveQuestionBankItem(item: QuestionBankItem, ownerUserId?: string | null): void {
    this.db
      .prepare(`
        INSERT INTO question_bank (id, course_id, owner_user_id, subject, topic, source_kind, created_at, data_json)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          course_id = excluded.course_id,
          owner_user_id = COALESCE(excluded.owner_user_id, question_bank.owner_user_id),
          subject = excluded.subject,
          topic = excluded.topic,
          source_kind = excluded.source_kind,
          data_json = excluded.data_json
      `)
      .run(
        item.id,
        item.courseId || null,
        ownerUserId ?? item.ownerUserId ?? null,
        item.subject,
        item.topic,
        item.sourceKind,
        item.createdAt,
        JSON.stringify(item)
      );
  }

  getQuestionBankItemOwner(id: string): string | null {
    const row = this.db
      .prepare('SELECT owner_user_id FROM question_bank WHERE id = ?')
      .get(id.trim()) as { owner_user_id: string | null } | undefined;
    return row?.owner_user_id ?? null;
  }

  listQuestionBankItems(courseId?: string | null, scope?: ViewerScope): QuestionBankItem[] {
    const sc = this.buildScopeClause(scope);
    if (sc.empty) return [];

    let sql = 'SELECT owner_user_id, data_json FROM question_bank';
    const params: string[] = [];
    const conditions: string[] = [];
    if (courseId) {
      conditions.push('(course_id = ? OR course_id IS NULL)');
      params.push(courseId);
    }
    if (sc.clause) {
      conditions.push(sc.clause);
      params.push(...sc.params);
    }
    if (conditions.length > 0) {
      sql += ` WHERE ${conditions.join(' AND ')}`;
    }
    sql += ' ORDER BY created_at DESC LIMIT 80';

    const rows = this.db.prepare(sql).all(...params) as Array<{
      owner_user_id: string | null;
      data_json: string;
    }>;
    const out: QuestionBankItem[] = [];
    for (const r of rows) {
      try {
        const item = JSON.parse(r.data_json) as QuestionBankItem;
        item.ownerUserId = r.owner_user_id ?? null;
        out.push(item);
      } catch {
        // skip
      }
    }
    return out;
  }

  deleteQuestionBankItem(id: string): boolean {
    const info = this.db.prepare('DELETE FROM question_bank WHERE id = ?').run(id.trim());
    return info.changes > 0;
  }

  createUser(user: {
    id: string;
    email: string;
    name: string;
    role: UserRole;
    passwordHash: string;
  }): AuthUser {
    const now = Date.now();
    const cleanEmail = user.email.trim().toLowerCase();
    const cleanName = user.name.trim();
    this.db
      .prepare(
        `INSERT INTO users (id, email, name, role, password_hash, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(user.id, cleanEmail, cleanName, user.role, user.passwordHash, now, now);

    return {
      id: user.id,
      email: cleanEmail,
      name: cleanName,
      role: user.role,
      createdAt: now,
      emailVerified: false,
    };
  }

  findUserByEmail(email: string): PersistedUserRow | undefined {
    const row = this.db
      .prepare('SELECT id, email, name, role, password_hash, created_at, email_verified_at FROM users WHERE email = ?')
      .get(email.trim().toLowerCase()) as
      | {
          id: string;
          email: string;
          name: string;
          role: string;
          password_hash: string;
          created_at: number;
          email_verified_at: number | null;
        }
      | undefined;
    if (!row) return undefined;
    return {
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role === 'teacher' ? 'teacher' : 'student',
      passwordHash: row.password_hash,
      createdAt: row.created_at,
      emailVerified: Boolean(row.email_verified_at),
    };
  }

  findUserById(id: string): AuthUser | undefined {
    const row = this.db
      .prepare('SELECT id, email, name, role, created_at, email_verified_at FROM users WHERE id = ?')
      .get(id.trim()) as
      | {
          id: string;
          email: string;
          name: string;
          role: string;
          created_at: number;
          email_verified_at: number | null;
        }
      | undefined;
    if (!row) return undefined;
    return {
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role === 'teacher' ? 'teacher' : 'student',
      createdAt: row.created_at,
      emailVerified: Boolean(row.email_verified_at),
    };
  }

  deleteUserByEmail(email: string): boolean {
    const clean = email.trim().toLowerCase();
    const user = this.findUserByEmail(clean);
    if (!user) return false;
    this.db.prepare('DELETE FROM auth_sessions WHERE user_id = ?').run(user.id);
    this.db.prepare('DELETE FROM email_verifications WHERE user_id = ?').run(user.id);
    const info = this.db.prepare('DELETE FROM users WHERE id = ?').run(user.id);
    return info.changes > 0;
  }

  /**
   * Phase 25: everything this account owns, for "download my data". Secrets (password hash,
   * session tokens, classroom teacher tokens, share tokens) are left out.
   */
  exportUserData(userId: string): Record<string, unknown> {
    const parse = (text: string) => {
      try {
        return JSON.parse(text);
      } catch {
        return null;
      }
    };
    const user = this.findUserById(userId);
    const rooms = (this.db.prepare('SELECT code, title, subject, created_at, updated_at, state_json, submissions_json FROM rooms WHERE owner_user_id = ?').all(userId) as Array<{
      code: string; title: string; subject: string; created_at: number; updated_at: number; state_json: string; submissions_json: string;
    }>).map((r) => ({ code: r.code, title: r.title, subject: r.subject, createdAt: r.created_at, updatedAt: r.updated_at, state: parse(r.state_json), quizSubmissions: parse(r.submissions_json) }));
    const codes = rooms.map((r) => r.code);
    const inCodes = (table: string) =>
      codes.length
        ? (this.db.prepare(`SELECT data_json FROM ${table} WHERE room_code IN (${codes.map(() => '?').join(',')})`).all(...codes) as Array<{ data_json: string }>).map((r) => parse(r.data_json))
        : [];
    const homework = inCodes('homework').map((h) => {
      if (h && typeof h === 'object') delete (h as { shareToken?: string }).shareToken;
      return h;
    });
    const recaps = inCodes('recaps').map((r) => {
      if (r && typeof r === 'object') delete (r as { shareToken?: string }).shareToken;
      return r;
    });
    const hwIds = homework.map((h) => (h as { id?: string })?.id).filter((x): x is string => Boolean(x));
    const submissions = hwIds.length
      ? (this.db.prepare(`SELECT data_json FROM homework_submissions WHERE homework_id IN (${hwIds.map(() => '?').join(',')})`).all(...hwIds) as Array<{ data_json: string }>).map((r) => parse(r.data_json))
      : [];
    const owned = (table: string, col = 'data_json') =>
      (this.db.prepare(`SELECT * FROM ${table} WHERE owner_user_id = ?`).all(userId) as Array<Record<string, unknown>>).map((r) =>
        col in r ? parse(String(r[col])) ?? r : r
      );
    const courseIds = (this.db.prepare('SELECT id FROM courses WHERE owner_user_id = ?').all(userId) as Array<{ id: string }>).map((r) => r.id);
    const classMembers = [...codes.map((c) => `room:${c}`), ...courseIds.map((c) => `course:${c}`)].flatMap((scope) =>
      this.db.prepare('SELECT scope, student_id, name, joined_at, last_seen_at, same_as FROM course_members WHERE scope = ?').all(scope)
    );
    const prefs = this.getTeacherPrefs(userId);
    const memory = this.db.prepare('SELECT kind, subject, text, source, room_code, created_at FROM school_memory WHERE created_by = ?').all(userId);
    return {
      exportedAt: Date.now(),
      account: user ? { id: user.id, email: user.email, name: user.name, role: user.role, createdAt: user.createdAt, emailVerified: user.emailVerified } : null,
      rooms: rooms.map((r) => {
        const st = r.state as { pages?: unknown } | null;
        return { ...r, state: st };
      }),
      recaps,
      homework,
      homeworkSubmissions: submissions,
      classMembers,
      courses: owned('courses'),
      studySpaces: owned('study_spaces'),
      questionBank: owned('question_bank'),
      teacherPreferences: prefs,
      memoryNotesYouWrote: memory,
    };
  }

  /**
   * Phase 25: deletes an account and everything it owns. Notes it wrote into a shared school
   * memory stay (they belong to the school) but lose the author's name. Returns the room codes
   * removed so the caller can close them in memory too.
   */
  deleteUserData(userId: string): { rooms: string[] } {
    const codes = (this.db.prepare('SELECT code FROM rooms WHERE owner_user_id = ?').all(userId) as Array<{ code: string }>).map((r) => r.code);
    this.db.exec('BEGIN');
    try {
      if (codes.length) {
        const marks = codes.map(() => '?').join(',');
        const hwIds = (this.db.prepare(`SELECT id FROM homework WHERE room_code IN (${marks})`).all(...codes) as Array<{ id: string }>).map((r) => r.id);
        if (hwIds.length) this.db.prepare(`DELETE FROM homework_submissions WHERE homework_id IN (${hwIds.map(() => '?').join(',')})`).run(...hwIds);
        this.db.prepare(`DELETE FROM homework WHERE room_code IN (${marks})`).run(...codes);
        this.db.prepare(`DELETE FROM recaps WHERE room_code IN (${marks})`).run(...codes);
        this.db.prepare(`DELETE FROM rooms WHERE code IN (${marks})`).run(...codes);
      }
      const scopes = [...codes.map((c) => `room:${c}`), ...(this.db.prepare('SELECT id FROM courses WHERE owner_user_id = ?').all(userId) as Array<{ id: string }>).map((r) => `course:${r.id}`)];
      for (const scope of scopes) this.db.prepare('DELETE FROM course_members WHERE scope = ?').run(scope);
      for (const table of ['courses', 'study_spaces', 'question_bank']) this.db.prepare(`DELETE FROM ${table} WHERE owner_user_id = ?`).run(userId);
      this.db.prepare('DELETE FROM teacher_prefs WHERE user_id = ?').run(userId);
      this.db.prepare('DELETE FROM school_memory WHERE school_key = ?').run(`user:${userId}`);
      this.db.prepare("UPDATE school_memory SET created_by = NULL, created_by_name = NULL WHERE created_by = ?").run(userId);
      this.db.prepare('DELETE FROM auth_sessions WHERE user_id = ?').run(userId);
      this.db.prepare('DELETE FROM email_verifications WHERE user_id = ?').run(userId);
      this.db.prepare('DELETE FROM users WHERE id = ?').run(userId);
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
    return { rooms: codes };
  }

  /** Phase 25: last save of every room, for the retention job and the school overview. */
  roomActivity(): Array<{ code: string; ownerUserId: string | null; updatedAt: number; createdAt: number }> {
    return (this.db.prepare('SELECT code, owner_user_id, updated_at, created_at FROM rooms').all() as Array<{
      code: string; owner_user_id: string | null; updated_at: number; created_at: number;
    }>).map((r) => ({ code: r.code, ownerUserId: r.owner_user_id, updatedAt: r.updated_at, createdAt: r.created_at }));
  }

  createAuthSession(tokenHash: string, userId: string, expiresAt: number): void {
    const now = Date.now();
    this.db
      .prepare(
        `INSERT INTO auth_sessions (token_hash, user_id, expires_at, created_at)
         VALUES (?, ?, ?, ?)`
      )
      .run(tokenHash, userId, expiresAt, now);
  }

  getAuthSession(tokenHash: string): AuthUser | undefined {
    const row = this.db
      .prepare(
        `SELECT u.id, u.email, u.name, u.role, u.created_at, u.email_verified_at, s.expires_at
         FROM auth_sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ?`
      )
      .get(tokenHash) as
      | {
          id: string;
          email: string;
          name: string;
          role: string;
          created_at: number;
          email_verified_at: number | null;
          expires_at: number;
        }
      | undefined;
    if (!row) return undefined;
    if (row.expires_at <= Date.now()) {
      this.db.prepare('DELETE FROM auth_sessions WHERE token_hash = ?').run(tokenHash);
      return undefined;
    }
    return {
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role === 'teacher' ? 'teacher' : 'student',
      createdAt: row.created_at,
      emailVerified: Boolean(row.email_verified_at),
    };
  }

  /** A one-time link for `email`. Older links for the same account stop working. */
  createEmailVerification(tokenHash: string, userId: string, email: string, expiresAt: number): void {
    this.db.prepare('DELETE FROM email_verifications WHERE user_id = ?').run(userId);
    this.db
      .prepare('INSERT INTO email_verifications (token_hash, user_id, email, expires_at, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(tokenHash, userId, email, expiresAt, Date.now());
  }

  /** When the last link for this account was made (for a resend cool-down). */
  lastEmailVerificationAt(userId: string): number | null {
    const row = this.db
      .prepare('SELECT MAX(created_at) AS at FROM email_verifications WHERE user_id = ?')
      .get(userId) as { at: number | null } | undefined;
    return row?.at ?? null;
  }

  /**
   * Uses a link: marks the account verified when the link is current and the account still has the
   * address it was sent to. Returns the account id, or why not.
   */
  consumeEmailVerification(tokenHash: string): { userId: string } | { error: 'invalid' | 'expired' } {
    const row = this.db
      .prepare('SELECT user_id, email, expires_at FROM email_verifications WHERE token_hash = ?')
      .get(tokenHash) as { user_id: string; email: string; expires_at: number } | undefined;
    if (!row) return { error: 'invalid' };
    if (row.expires_at <= Date.now()) {
      this.db.prepare('DELETE FROM email_verifications WHERE token_hash = ?').run(tokenHash);
      return { error: 'expired' };
    }
    const now = Date.now();
    const info = this.db
      .prepare('UPDATE users SET email_verified_at = ?, updated_at = ? WHERE id = ? AND email = ?')
      .run(now, now, row.user_id, row.email);
    this.db.prepare('DELETE FROM email_verifications WHERE user_id = ?').run(row.user_id);
    return info.changes > 0 ? { userId: row.user_id } : { error: 'invalid' };
  }

  deleteAuthSession(tokenHash: string): void {
    this.db.prepare('DELETE FROM auth_sessions WHERE token_hash = ?').run(tokenHash);
  }

  getHealthStats(): {
    ok: boolean;
    dataDir: string;
    roomsCount: number;
    studySpacesCount: number;
    usersCount: number;
  } {
    try {
      const roomsRow = this.db.prepare('SELECT COUNT(*) AS cnt FROM rooms').get() as { cnt: number };
      const studyRow = this.db.prepare('SELECT COUNT(*) AS cnt FROM study_spaces').get() as { cnt: number };
      const usersRow = this.db.prepare('SELECT COUNT(*) AS cnt FROM users').get() as { cnt: number };
      return {
        ok: true,
        dataDir: DATA_DIR,
        roomsCount: Number(roomsRow?.cnt || 0),
        studySpacesCount: Number(studyRow?.cnt || 0),
        usersCount: Number(usersRow?.cnt || 0),
      };
    } catch {
      return {
        ok: false,
        dataDir: DATA_DIR,
        roomsCount: 0,
        studySpacesCount: 0,
        usersCount: 0,
      };
    }
  }

  close(): void {
    try {
      this.db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
    } catch {
      // ignore checkpoint failure on shutdown
    }
    try {
      this.db.close();
    } catch {
      // ignore double close
    }
  }

  /** Raw SQLite handle for the cloud sync layer. */
  // School memory ------------------------------------------------------------------------------

  listSchoolMemory(schoolKey: string): SchoolMemoryRow[] {
    return this.db
      .prepare(
        `SELECT id, school_key, kind, subject, text, source, room_code, room_title, created_by, created_by_name, created_at
         FROM school_memory WHERE school_key = ? ORDER BY created_at DESC`
      )
      .all(schoolKey) as unknown as SchoolMemoryRow[];
  }

  insertSchoolMemory(row: SchoolMemoryRow): void {
    this.db
      .prepare(
        `INSERT INTO school_memory (id, school_key, kind, subject, text, source, room_code, room_title, created_by, created_by_name, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        row.id,
        row.school_key,
        row.kind,
        row.subject ?? null,
        row.text,
        row.source,
        row.room_code ?? null,
        row.room_title ?? null,
        row.created_by ?? null,
        row.created_by_name ?? null,
        row.created_at
      );
  }

  deleteSchoolMemory(schoolKey: string, ids: string[]): number {
    let removed = 0;
    const stmt = this.db.prepare('DELETE FROM school_memory WHERE school_key = ? AND id = ?');
    for (const id of ids) removed += Number(stmt.run(schoolKey, id).changes || 0);
    return removed;
  }

  getTeacherPrefs(userId: string): Record<string, unknown> | null {
    const row = this.db.prepare('SELECT data_json FROM teacher_prefs WHERE user_id = ?').get(userId) as
      | { data_json: string }
      | undefined;
    if (!row) return null;
    try {
      return JSON.parse(row.data_json) as Record<string, unknown>;
    } catch {
      return null;
    }
  }

  saveTeacherPrefs(userId: string, prefs: Record<string, unknown>): void {
    this.db
      .prepare(
        `INSERT INTO teacher_prefs (user_id, data_json, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at`
      )
      .run(userId, JSON.stringify(prefs), Date.now());
  }

  // Daily AI allowance --------------------------------------------------------------------------

  // Several servers: each counts in rows of its own (`school\nserver`), so that none overwrites another's count.

  loadAIUsage(day: string, server: string | null = null): Record<string, number> {
    const rows = this.db.prepare('SELECT school_key, used FROM ai_usage WHERE day = ?').all(day) as Array<{
      school_key: string;
      used: number;
    }>;
    const out: Record<string, number> = {};
    for (const r of rows) {
      const [school, by] = r.school_key.split('\n');
      if (!server || by === server) out[school] = (out[school] || 0) + (Number(r.used) || 0);
    }
    return out;
  }
  aiUsageElsewhere(day: string, school: string, server: string): number {
    const row = this.db
      .prepare('SELECT SUM(used) AS n FROM ai_usage WHERE day = ? AND (school_key = ? OR (school_key > ? AND school_key < ?)) AND school_key <> ?')
      .get(day, school, `${school}\n`, `${school}\u000b`, `${school}\n${server}`) as { n: number | null };
    return Number(row.n) || 0;
  }

  saveAIUsage(day: string, used: Record<string, number>, server: string | null = null): void {
    const stmt = this.db.prepare(
      `INSERT INTO ai_usage (school_key, day, used) VALUES (?, ?, ?)
       ON CONFLICT(school_key, day) DO UPDATE SET used = excluded.used WHERE ai_usage.used <> excluded.used`
    );
    for (const [key, n] of Object.entries(used)) stmt.run(server ? `${key}\n${server}` : key, day, n);
    // Older days are no longer needed.
    this.db.prepare('DELETE FROM ai_usage WHERE day < ?').run(day);
  }

  rawHandle(): DatabaseSync {
    return this.db;
  }
}

export const luminaDb = new LuminaDatabase();
export const studentStore = new StudentStore(luminaDb.rawHandle());

// Durable cloud copy (Supabase / Postgres). Top-level await: modules that import the database
// (room manager, auth, routes) only run after an empty local copy has been restored.
export const cloudSync = new CloudSync(luminaDb.rawHandle());
/** Several servers at once (server/together.ts): this one's id. Null: it is the only one. */
export const togetherId = process.env.SEVERAL_SERVERS?.trim() === '1' && process.env.DATABASE_URL?.trim() ? crypto.randomBytes(9).toString('base64url') : null;
if (process.env.SEVERAL_SERVERS?.trim() === '1' && !togetherId) console.warn('[together] SEVERAL_SERVERS needs DATABASE_URL: this server runs alone.');
await cloudSync.start(process.env.DATABASE_URL, togetherId);
