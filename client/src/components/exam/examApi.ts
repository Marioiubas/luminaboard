import type { Saved } from '@shared/saved';
import { t as tr } from '../../i18n';
import { follow } from '../../utils/saved';

export const BTN = 'inline-flex h-10 items-center justify-center gap-1.5 rounded-lg px-4 text-sm font-semibold disabled:opacity-60';
export const MAIN = `${BTN} bg-indigo-600 text-white hover:bg-indigo-700`;
export const SIDE = `${BTN} border border-slate-300 bg-white text-slate-800 hover:bg-slate-50`;

type Answer<T> = { ok: true; value: T } | { ok: false; status: number; error: string };
/** A write is followed until its safe copy is there. */
export async function api<T>(url: string, body?: unknown, headers: Record<string, string> = {}, method?: string, signal?: AbortSignal): Promise<Answer<T>> {
  const r = await request<T>(url, body, headers, method, signal);
  if (r.ok) follow(r.value as Partial<Saved>);
  return r;
}

/** For a page that follows what it writes itself. */
export async function request<T>(url: string, body?: unknown, headers: Record<string, string> = {}, method?: string, signal?: AbortSignal): Promise<Answer<T>> {
  try {
    const res = await fetch(url, { method: method ?? (body === undefined ? 'GET' : 'POST'), credentials: 'include', signal, headers: body === undefined ? headers : { 'Content-Type': 'application/json', ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    const data = (await res.json().catch(() => ({}))) as T & { error?: string };
    return res.ok ? { ok: true, value: data } : { ok: false, status: res.status, error: data.error || tr('Something went wrong. Try again.') };
  } catch {
    return { ok: false, status: 0, error: tr('No connection. Your answers are kept in this browser. Try again.') };
  }
}

/** Nothing is wrong with what was sent: the server is away, starting, or has too much to do. */
export { passing } from '../../utils/said';
/** Longer each time, and never the same for everybody: a class that comes back in one instant would be turned away again. */
export const waitBefore = (attempt: number): number => Math.min(20_000, 1500 * 2 ** attempt) * (0.5 + Math.random());

export const clock = (ms: number): string => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const two = (v: number) => String(v).padStart(2, '0');
  return s >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${two(Math.floor(s / 60))}:${two(s % 60)}`;
};
