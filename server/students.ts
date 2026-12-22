/**
 * Who is who in a class, without accounts.
 *
 * A student's device keeps a random code (shared/studentCode.ts). The server works a pseudonymous
 * id out of it and keeps only that, so two students called Μαρία are two people, one student on two
 * devices is one, and what is stored cannot be turned back into the code. Taking part in a lesson
 * or handing in homework makes someone a member of that course (or of that single lesson):
 *   course_members(scope, student_id, name, joined_at, last_seen_at, same_as)
 * A teacher can say that two entries are the same student (same_as), and take it back.
 */
import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { foldName, readStudentCode } from '../shared/studentCode';
import type { RoomState } from '../shared/types';

export const MEMBERS_SCHEMA = `
  CREATE TABLE IF NOT EXISTS course_members (
    scope TEXT NOT NULL,
    student_id TEXT NOT NULL,
    name TEXT NOT NULL,
    joined_at INTEGER NOT NULL,
    last_seen_at INTEGER NOT NULL,
    same_as TEXT,
    PRIMARY KEY (scope, student_id)
  );
`;

/** Someone sending made-up codes must not fill the database. */
const MAX_MEMBERS = 1000;
/** A visit again within this time is not written again. */
const SEEN_AGAIN_MS = 10 * 60_000;
export const PSEUDONYM = /^(?:Μαθητής|Student) (\d+)$/;

/** The id for a student's code; undefined without a valid one. */
export function studentIdFor(code: unknown): string | undefined {
  const clean = readStudentCode(code);
  return clean ? `stu-${crypto.createHash('sha256').update(`lumina-student:${clean}`).digest('hex').slice(0, 24)}` : undefined;
}

export const isStudentId = (v: unknown): v is string => typeof v === 'string' && /^stu-[0-9a-f]{24}$/.test(v);

/** Where membership counts: the course, or the lesson itself when it belongs to none. */
export function memberScope(room: { code: string; courseId?: string | null }): string {
  return room.courseId ? `course:${room.courseId}` : `room:${room.code.toUpperCase()}`;
}

export interface CourseMember {
  studentId: string;
  name: string;
  joinedAt: number;
  lastSeenAt: number;
  sameAs: string | null;
}

export class StudentStore {
  constructor(private readonly db: DatabaseSync) {}

  /** Someone took part under this id: they are a member from now on. */
  seen(scope: string, studentId: string, name: string, now = Date.now()): void {
    const clean = name.trim().slice(0, 80);
    const row = this.db.prepare('SELECT name, last_seen_at FROM course_members WHERE scope = ? AND student_id = ?').get(scope, studentId) as { name: string; last_seen_at: number } | undefined;
    if (row) {
      if (row.name === clean && now - row.last_seen_at < SEEN_AGAIN_MS) return;
      this.db.prepare('UPDATE course_members SET name = ?, last_seen_at = ? WHERE scope = ? AND student_id = ?').run(clean || row.name, now, scope, studentId);
      return;
    }
    const n = this.db.prepare('SELECT COUNT(*) AS n FROM course_members WHERE scope = ?').get(scope) as { n: number };
    if (n.n >= MAX_MEMBERS) return;
    this.db.prepare('INSERT INTO course_members (scope, student_id, name, joined_at, last_seen_at, same_as) VALUES (?, ?, ?, ?, ?, NULL)').run(scope, studentId, clean, now, now);
  }

  members(scope: string): CourseMember[] {
    return (this.db.prepare('SELECT student_id, name, joined_at, last_seen_at, same_as FROM course_members WHERE scope = ? ORDER BY joined_at, student_id').all(scope) as Array<{
      student_id: string; name: string; joined_at: number; last_seen_at: number; same_as: string | null;
    }>).map((r) => ({ studentId: r.student_id, name: r.name, joinedAt: r.joined_at, lastSeenAt: r.last_seen_at, sameAs: r.same_as }));
  }

  /** The teacher says `studentId` is the same person as `into`; null takes it back. */
  setSame(scope: string, studentId: string, into: string | null): boolean {
    const all = new Map(this.members(scope).map((m) => [m.studentId, m]));
    if (!all.has(studentId) || (into && !all.has(into))) return false;
    const root = into ? rootOf(into, all) : null;
    if (root === studentId) return false;
    const set = this.db.prepare('UPDATE course_members SET same_as = ? WHERE scope = ? AND student_id = ?');
    set.run(root, scope, studentId);
    // Whoever pointed at them follows, so there is always one step to the person.
    if (root) for (const m of all.values()) if (m.sameAs === studentId) set.run(root, scope, m.studentId);
    return true;
  }

  forget(scope: string, seenBefore = Infinity): void {
    if (seenBefore === Infinity) this.db.prepare('DELETE FROM course_members WHERE scope = ?').run(scope);
    else this.db.prepare('DELETE FROM course_members WHERE scope = ? AND last_seen_at < ?').run(scope, seenBefore);
  }
}

function rootOf(id: string, members: Map<string, { sameAs: string | null }>): string {
  let cur = id;
  for (let i = 0; i < 10; i++) {
    const next = members.get(cur)?.sameAs;
    if (!next || !members.has(next)) return cur;
    cur = next;
  }
  return cur;
}

export interface Person {
  /** Student id, or a key for someone known by name only. */
  key: string;
  /** What the teacher reads; different for every person of the class. */
  label: string;
}

/**
 * The people of a course. Records with a student id belong to that person, whatever name they
 * typed. A record with only a name (from before ids) goes to the one member with that name; when
 * several have it, nobody can tell whose it is, so it stays apart.
 */
export class Roster {
  private readonly members: Map<string, CourseMember>;
  private readonly labels = new Map<string, string>();
  private readonly byName = new Map<string, string[]>();
  private readonly manyRooms: boolean;

  constructor(members: CourseMember[], rooms: RoomState[], private readonly lang: 'en' | 'el') {
    this.manyRooms = rooms.length > 1;
    this.members = new Map(members.map((m) => [m.studentId, m]));
    for (const r of rooms) {
      for (const s of r.students) {
        if (s.studentId && !this.members.has(s.studentId)) this.members.set(s.studentId, { studentId: s.studentId, name: s.name, joinedAt: s.joinedAt, lastSeenAt: s.lastActiveAt, sameAs: null });
      }
    }
    for (const m of [...this.members.values()].sort((a, b) => a.joinedAt - b.joinedAt || (a.studentId < b.studentId ? -1 : 1))) {
      const root = rootOf(m.studentId, this.members);
      const fold = foldName(m.name);
      const same = this.byName.get(fold) ?? [];
      if (!same.includes(root)) this.byName.set(fold, [...same, root]);
    }
    const taken = new Map<string, number>();
    for (const m of [...this.members.values()].filter((x) => rootOf(x.studentId, this.members) === x.studentId).sort((a, b) => a.joinedAt - b.joinedAt || (a.studentId < b.studentId ? -1 : 1))) {
      const fold = foldName(m.name);
      const n = (taken.get(fold) ?? 0) + 1;
      taken.set(fold, n);
      this.labels.set(m.studentId, n === 1 ? m.name : `${m.name} (${n})`);
    }
  }

  who(studentId: string | undefined, name: string, room: { code: string; title: string }): Person | null {
    if (studentId) {
      const root = rootOf(studentId, this.members);
      return { key: root, label: this.labels.get(root) ?? name.trim() };
    }
    const clean = name.trim();
    if (!clean) return null;
    // «Μαθητής 1» of one cleaned lesson is not «Μαθητής 1» of another.
    if (PSEUDONYM.test(clean)) return { key: `pseudo:${room.code}:${clean}`, label: this.manyRooms ? `${clean} · ${room.title}` : clean };
    const same = this.byName.get(foldName(clean)) ?? [];
    if (same.length === 1) return { key: same[0], label: this.labels.get(same[0]) ?? clean };
    if (same.length > 1) return { key: `name:${foldName(clean)}`, label: `${clean} (${this.lang === 'en' ? 'earlier, unclear which' : 'παλαιότερα, άγνωστο ποιος'})` };
    return { key: `name:${foldName(clean)}`, label: clean };
  }

  /** Other entries the teacher has joined to this person. */
  includes(key: string): Array<{ id: string; name: string }> {
    return [...this.members.values()].filter((m) => m.studentId !== key && rootOf(m.studentId, this.members) === key).map((m) => ({ id: m.studentId, name: m.name }));
  }
}
