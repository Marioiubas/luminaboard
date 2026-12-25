import { AISettings } from '@shared/types';

const STORAGE_KEY = 'luminaboard:ai-settings:v1';

export const DEFAULT_AI_SETTINGS: AISettings = {
  provider: 'auto',
  geminiKey: '',
  geminiModel: 'gemini-3.8-flash',
  anthropicKey: '',
  anthropicModel: 'claude-haiku-5-5',
};

export function loadAISettings(): AISettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_AI_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AISettings>;
    const merged: AISettings = {
      ...DEFAULT_AI_SETTINGS,
      ...parsed,
    };
    if (merged.geminiModel === 'gemini-2.5-flash') {
      merged.geminiModel = DEFAULT_AI_SETTINGS.geminiModel;
    }
    if (merged.anthropicModel === 'claude-sonnet-4-20250514') {
      merged.anthropicModel = DEFAULT_AI_SETTINGS.anthropicModel;
    }
    return merged;
  } catch {
    return DEFAULT_AI_SETTINGS;
  }
}

export function saveAISettings(settings: AISettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

export function getOrCreateTabClientId(): string {
  const key = 'luminaboard:tab-client-id';
  let id = sessionStorage.getItem(key);
  if (!id) {
    id = `cli-${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(key, id);
  }
  return id;
}

/** This tab's secret: proves to the server that the client id above is ours. */
export function getOrCreateTabClientKey(): string {
  const storageKey = 'luminaboard:tab-client-key';
  let key = sessionStorage.getItem(storageKey);
  if (!key) {
    key = Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => b.toString(16).padStart(2, '0')).join('');
    sessionStorage.setItem(storageKey, key);
  }
  return key;
}

export function getTeacherToken(roomCode: string): string | undefined {
  return sessionStorage.getItem(`luminaboard:teacher-token:${roomCode.toUpperCase()}`) || undefined;
}

/** Headers that prove this tab is the classroom's teacher (for the teacher-only HTTP endpoints). */
export function teacherHeaders(roomCode: string, extra?: Record<string, string>): Record<string, string> {
  const token = getTeacherToken(roomCode);
  return { ...(extra || {}), ...(token ? { 'x-teacher-token': token } : {}) };
}

export function setTeacherToken(roomCode: string, token: string): void {
  sessionStorage.setItem(`luminaboard:teacher-token:${roomCode.toUpperCase()}`, token);
}

/** The keys to the classes this tab has taught, dropped when the teacher signs out. */
export function forgetTeacherTokens(): void {
  for (const key of Object.keys(sessionStorage)) if (key.startsWith('luminaboard:teacher-token:')) sessionStorage.removeItem(key);
}
