import type {
  RememberLessonResult,
  SchoolMemoryItem,
  SchoolMemoryKind,
  SchoolMemoryResponse,
  TeacherPreferences,
} from '@shared/types';
import { t } from '../i18n';

export class MemorySignInRequired extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MemorySignInRequired';
  }
}

async function call<T>(url: string, init: RequestInit = {}, fallback = t('Lumina couldn’t reach school memory.')): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      credentials: 'include',
      ...init,
      headers: init.body ? { 'Content-Type': 'application/json', ...(init.headers || {}) } : init.headers,
    });
  } catch {
    throw new Error(t('No connection to Lumina. Check your internet and try again.'));
  }
  if (!res.ok) {
    let message = fallback;
    try {
      const data = (await res.json()) as { error?: string };
      if (data.error) message = data.error;
    } catch {
      // keep fallback
    }
    if (res.status === 401) throw new MemorySignInRequired(message);
    throw new Error(message);
  }
  return (await res.json()) as T;
}

/** Checks sign-in first, so signed-out teachers don't trigger a failed request. */
export async function fetchMemory(): Promise<SchoolMemoryResponse> {
  const me = await call<{ user: { role?: string } | null }>('/api/auth/me').catch(() => ({ user: null }));
  if (!me.user) throw new MemorySignInRequired(t('Sign in to see what Lumina remembers. Memory is kept per school account.'));
  if (me.user.role === 'student') throw new Error(t('Only teachers can see school memory.'));
  return call<SchoolMemoryResponse>('/api/memory');
}

export const addMemoryNote = (kind: SchoolMemoryKind, text: string, subject?: string) =>
  call<{ item: SchoolMemoryItem; memory: SchoolMemoryResponse }>(
    '/api/memory',
    { method: 'POST', body: JSON.stringify({ kind, text, subject }) },
    t('Lumina couldn’t save that note.')
  );

export const deleteMemoryNote = (id: string) =>
  call<SchoolMemoryResponse>(`/api/memory/${encodeURIComponent(id)}`, { method: 'DELETE' }, t('Lumina couldn’t delete that note.'));

export const clearMemoryNotes = (kind?: SchoolMemoryKind) =>
  call<SchoolMemoryResponse>(
    kind ? `/api/memory?kind=${encodeURIComponent(kind)}` : '/api/memory',
    { method: 'DELETE' },
    t('Lumina couldn’t clear school memory.')
  );

export const saveTeacherPrefs = (patch: Partial<TeacherPreferences>) =>
  call<SchoolMemoryResponse>('/api/memory/prefs', { method: 'PUT', body: JSON.stringify(patch) }, t('Lumina couldn’t save your preferences.'));

export const rememberLesson = (roomCode: string) =>
  call<RememberLessonResult>(
    `/api/rooms/${encodeURIComponent(roomCode)}/remember`,
    { method: 'POST', body: JSON.stringify({}) },
    t('Lumina couldn’t save this lesson.')
  );
