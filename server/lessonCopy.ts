import type { Request } from 'express';
import type { HomeworkAssignment, RoomState } from '../shared/types';
import { isRoomTeacher } from './access';
import { luminaDb, studentStore } from './db';
import { memberScope, studentIdFor } from './students';
import { roomForStudents } from './studentView';

/**
 * What someone may take from a class into their own study space. Its teacher takes everything. A
 * student takes what the class was shown: a test comes only once its answers were revealed, and
 * homework only after they handed it in (that is when they get the answer key anyway).
 */

/** Closed to who asks: the class lets students in one by one, and this one has not been let in. */
export function closedTo(req: Request, room: RoomState, studentKey: unknown): boolean {
  if (!room.locked || isRoomTeacher(req, room.code)) return false;
  const me = studentIdFor(studentKey);
  return !me || !studentStore.members(memberScope(room)).some((m) => m.studentId === me);
}

export function lessonToCopy(req: Request, room: RoomState, studentKey: unknown): { room: RoomState; waiting: number } {
  if (isRoomTeacher(req, room.code)) return { room, waiting: 0 };
  const me = studentIdFor(studentKey);
  const mine = new Set(me ? room.students.filter((s) => s.studentId === me).map((s) => s.clientId) : []);
  const shown = roomForStudents(room);
  const open = shown.artifacts.filter((a) => a.kind !== 'quiz' || a.revealed);
  return {
    room: { ...shown, artifacts: open, confusionPins: room.confusionPins.filter((p) => mine.has(p.clientId)) },
    waiting: shown.artifacts.length - open.length,
  };
}

export function homeworkToCopy(req: Request, homeworks: HomeworkAssignment[], studentKey: unknown): HomeworkAssignment[] {
  const me = studentIdFor(studentKey);
  return homeworks.filter(
    (hw) => isRoomTeacher(req, hw.roomCode) || Boolean(me && luminaDb.listHomeworkSubmissions(hw.id).some((s) => s.studentId === me))
  );
}
