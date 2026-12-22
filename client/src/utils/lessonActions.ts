import type { LessonChapter } from '@shared/books/types';
import type { SyncedState } from '@shared/types';
import { t as tr } from '../i18n';

type Started<T> = { ok: true; value: T } | { ok: false; error: string };

async function post<T>(url: string, body: unknown, failed: string, read: (d: any) => T): Promise<Started<T>> {
  try {
    const res = await fetch(url, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!res.ok) return { ok: false, error: res.status === 401 ? tr('Sign in first, then try again.') : failed };
    return { ok: true, value: read(await res.json()) };
  } catch {
    return { ok: false, error: tr('Could not reach classroom server.') };
  }
}

/** A live lesson about a chapter and/or with an experiment already on the first slide. */
export const startLesson = (o: { title: string; subject: string; lesson?: LessonChapter; lab?: string; labState?: SyncedState }) =>
  post('/api/rooms', o, tr('Could not start the lesson.'), (d) => ({ code: d.room.code as string, token: d.teacherToken as string }));

/** A private study board about a chapter. */
export const startPractice = (o: { title: string; subject: string; lesson: LessonChapter }) =>
  post('/api/study-spaces', { ...o, studentName: localStorage.getItem('luminaboard:student-name') || undefined }, tr('Could not open the study board.'), (d) => d.studySpace.id as string);
