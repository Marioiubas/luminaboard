import crypto from 'crypto';
import type { Request } from 'express';
import type { HomeworkAssignment, HomeworkQuestion } from '../shared/types';
import type { RequestWithAuth } from './security';
import { roomManager } from './roomManager';
import { isRequireAuthEnabled } from './auth';

/**
 * Phase 19: who may read a classroom's private data over HTTP.
 *
 * The teacher of a room is whoever holds its teacher token (the classroom page keeps it in the
 * tab and sends it as `x-teacher-token`) or the signed-in owner of the room. Everyone else,
 * students included, gets only what the teacher deliberately shares by link.
 */

export const TEACHER_TOKEN_HEADER = 'x-teacher-token';

/** Constant-time comparison of two secrets (no early exit that leaks how much matched). */
export function sameSecret(a: string | undefined | null, b: string | undefined | null): boolean {
  if (!a || !b) return false;
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

export function teacherTokenFrom(req: Request): string | undefined {
  const raw = req.headers[TEACHER_TOKEN_HEADER];
  const token = Array.isArray(raw) ? raw[0] : raw;
  return typeof token === 'string' && token.trim() ? token.trim() : undefined;
}

/** True when the request comes from the teacher of this room (token or signed-in owner). */
export function isRoomTeacher(req: Request, roomCode: string | undefined | null): boolean {
  if (!roomCode) return false;
  const code = roomCode.trim().toUpperCase();
  if (!roomManager.getRoom(code)) return false;
  const token = teacherTokenFrom(req);
  if (token && roomManager.verifyTeacherToken(code, token)) return true;
  const user = (req as RequestWithAuth).authUser;
  const owner = roomManager.getOwnerUserId(code);
  return Boolean(user && owner && owner === user.id);
}

/**
 * May this request delete or copy the classroom? The owner, or whoever holds its teacher token.
 * Knowing the code is not enough: every student knows it. On a server without accounts nobody can
 * prove owning an old classroom, so one with nobody in it stays open to clean up or copy.
 */
export function mayManageRoom(req: Request, roomCode: string): boolean {
  if (isRoomTeacher(req, roomCode)) return true;
  if (roomManager.getOwnerUserId(roomCode) || isRequireAuthEnabled()) return false;
  return !roomManager.getRoom(roomCode)?.students.some((s) => s.online);
}

/** Room codes the signed-in user owns, for listings across rooms. */
export function ownsRoom(req: Request, roomCode: string): boolean {
  const user = (req as RequestWithAuth).authUser;
  if (!user) return false;
  const owner = roomManager.getOwnerUserId(roomCode);
  return Boolean(owner && owner === user.id);
}

export function newShareToken(): string {
  return crypto.randomBytes(18).toString('base64url');
}

/** The share token a student's link carries (`?s=` or `shareToken` in a JSON body). */
export function shareTokenFrom(req: Request): string | undefined {
  const q = req.query.s;
  if (typeof q === 'string' && q.trim()) return q.trim();
  const body = (req.body || {}) as { shareToken?: unknown };
  return typeof body.shareToken === 'string' && body.shareToken.trim() ? body.shareToken.trim() : undefined;
}

/** A homework question as a student sees it before answering: no answer key. */
export function questionForStudent(q: HomeworkQuestion): HomeworkQuestion {
  const { correctIndex: _correct, sampleAnswer: _sample, answer: _answer, rubric: _rubric, ...rest } = q;
  return { ...rest, sampleAnswer: '' };
}

/** Homework as students get it: no answer key and no share token echo. */
export function homeworkForStudent(hw: HomeworkAssignment): HomeworkAssignment {
  const { shareToken: _token, ...rest } = hw;
  return { ...rest, questions: hw.questions.map(questionForStudent) };
}
