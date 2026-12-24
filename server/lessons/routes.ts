/** For the teacher of a class: which lessons are ready to teach, and what changed during one. */
import type { Express, Request } from 'express';
import { LESSON_REF } from '../../shared/exam/review';
import type { QuizArtifact } from '../../shared/types';
import { reviewDesk } from '../exam/reviewDesk';
import type { Approval } from '../exam/reviewRoutes';
import { workSubject } from '../groups';
import { roomManager } from '../roomManager';
import { LESSONS, lessonChange, lessonInfo } from './index';

export function lessonRoutes(app: Express, o: { isRoomTeacher: (req: Request, code: string) => boolean; approved: (subjectId: string) => Promise<Map<string, Approval>>; begun: () => string[] }): void {
  app.get('/api/rooms/:code/lessons', async (req, res) => {
    if (!o.isRoomTeacher(req, String(req.params.code))) return void res.status(403).json({ error: 'Only the teacher of this classroom can do this.' });
    // Those of the classroom's own subject come first.
    const room = roomManager.getRoom(String(req.params.code)), own = room && workSubject(room);
    const here = [...LESSONS].sort((a, b) => Number(Boolean(own && b.subjectIds.includes(own))) - Number(Boolean(own && a.subjectIds.includes(own))));
    const lessons = await Promise.all(here.map(async (l) => {
      // Making a subject's list takes a moment, and there is nothing to look up before somebody has read.
      if (!l.subjectIds.some((id) => o.begun().includes(id))) return { ...lessonInfo(l), read: 0 as const };
      const [desk, ok] = await Promise.all([reviewDesk(l.subjectIds[0]), o.approved(l.subjectIds[0])]);
      const ids = desk.sections.find((s) => s.ref === LESSON_REF + l.id)?.ids ?? [];
      return { ...lessonInfo(l), read: (ids.length && ids.every((id) => ok.has(id)) ? (ids.every((id) => ok.get(id)!.people > 1) ? 2 : 1) : 0) as 0 | 1 | 2 };
    }));
    res.json({ lessons });
  });
  app.get('/api/rooms/:code/lesson-change', (req, res) => {
    const code = String(req.params.code);
    if (!o.isRoomTeacher(req, code)) return void res.status(403).json({ error: 'Only the teacher of this classroom can do this.' });
    const room = roomManager.getRoom(code);
    res.json(lessonChange(room?.lessonPlan, (id) => room?.artifacts.find((a): a is QuizArtifact => a.id === id && a.kind === 'quiz'), (id) => Object.values(roomManager.getQuizSubmissions(code, id))) ?? { ideas: [] });
  });
}
